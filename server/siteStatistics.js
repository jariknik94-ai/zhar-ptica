import { createHash, timingSafeEqual } from 'node:crypto'
import events from '../src/data/siteStatisticsEvents.json' with { type: 'json' }
import { openRuntimeDatabase } from './runtimeDatabase.js'

const publicEvents = { ...events.pages, ...events.actions }
const metrics = [...Object.keys(publicEvents), 'delivered', 'deliveryErrors']
const chartMetrics = ['delivered', ...Object.keys(events.pages)]
const periods = { day: 1, week: 7, month: 30, year: 365 }
const moscowDate = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Moscow', dateStyle: 'short' })
const dayMs = 86_400_000

function digest(value) {
  return createHash('sha256').update(value).digest()
}

function parseDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value ?? '')) return null
  const date = new Date(`${value}T00:00:00Z`)
  return date.getUTCFullYear() > 0 && dateKey(date) === value ? date.getTime() : null
}

function dateKey(date) {
  return new Date(date).toISOString().slice(0, 10)
}

function chartIntervals(from, to) {
  const length = (to - from) / dayMs + 1
  const unit = length <= 7 ? 'day' : length <= 56 ? 'week' : 'month'
  const start = new Date(from)
  const end = new Date(to)
  const months = (end.getUTCFullYear() - start.getUTCFullYear()) * 12 + end.getUTCMonth() - start.getUTCMonth() + 1
  const monthStep = Math.ceil(months / 8)
  const buckets = []

  for (let cursor = from; cursor <= to;) {
    let next = cursor + dayMs * (unit === 'day' ? 1 : 7)
    if (unit === 'month') {
      const month = new Date(cursor)
      month.setUTCDate(1)
      next = month.setUTCMonth(month.getUTCMonth() + monthStep)
    }

    buckets.push({ from: dateKey(cursor), to: dateKey(Math.min(to, next - dayMs)) })
    cursor = next
  }

  return { unit, monthStep, buckets }
}

async function openCounters(directory) {
  const database = await openRuntimeDatabase(directory, 'site-statistics.sqlite')
  database.exec(`
    CREATE TABLE IF NOT EXISTS daily_counters (
      day TEXT NOT NULL,
      metric TEXT NOT NULL,
      total INTEGER NOT NULL,
      PRIMARY KEY (day, metric)
    );
  `)

  const increment = database.prepare(`
    INSERT INTO daily_counters (day, metric, total) VALUES (?, ?, 1)
    ON CONFLICT (day, metric) DO UPDATE SET total = total + 1
  `)
  const totalsBetween = database.prepare(`
    SELECT metric, SUM(total) AS total FROM daily_counters WHERE day BETWEEN ? AND ? GROUP BY metric
  `)

  function readCounts(start, end, expectedMetrics) {
    const counts = Object.fromEntries(expectedMetrics.map(metric => [metric, 0]))
    for (const { metric, total } of totalsBetween.all(start, end)) {
      if (Object.hasOwn(counts, metric)) counts[metric] = total
    }
    return counts
  }

  return {
    record(metric) {
      increment.run(moscowDate.format(Date.now()), metric)
    },
    report(from, to, today) {
      const start = dateKey(from)
      const end = dateKey(to)
      const { unit, monthStep, buckets } = chartIntervals(from, to)

      database.exec('BEGIN')
      try {
        return {
          from: start,
          to: end,
          today: dateKey(today),
          totals: readCounts(start, end, metrics),
          chart: {
            unit,
            monthStep,
            buckets: buckets.map(bucket => {
              const { delivered, ...pageViews } = readCounts(bucket.from, bucket.to, chartMetrics)
              return { ...bucket, delivered, pageViews }
            }),
          },
        }
      } finally {
        database.exec('ROLLBACK')
      }
    },
  }
}

export async function createSiteStatistics({ directory, password, sendJson }) {
  const passwordHash = password && /^[\x21-\x7e]{20,}$/.test(password) ? digest(password) : null
  let counters

  if (passwordHash) {
    try {
      counters = await openCounters(directory)
    } catch (error) {
      console.error('Статистика сайта недоступна:', error.message)
    }
  } else if (password) {
    console.error('Для статистики задайте SITE_STATS_PASSWORD из 20 или более символов ASCII без пробелов')
  }

  function record(metric) {
    try {
      counters?.record(metric)
      return Boolean(counters)
    } catch (error) {
      console.error('Не удалось записать показатель сайта:', error.message)
      return false
    }
  }

  async function handle(req, res) {
    const url = new URL(req.url, 'http://localhost')

    if (url.pathname === '/api/site-statistics/events') {
      if (req.method !== 'POST') {
        res.writeHead(405, { Allow: 'POST' }).end()
        return true
      }

      if (req.headers['sec-fetch-site'] !== 'same-origin' || req.headers['content-type'] !== 'application/json') {
        res.writeHead(403).end()
        return true
      }

      let rawEvent = ''
      for await (const chunk of req.iterator({ destroyOnReturn: false })) {
        rawEvent += chunk.toString('utf8')
        if (rawEvent.length > 64) {
          res.writeHead(413, { Connection: 'close' }).end()
          return true
        }
      }

      let event
      try {
        event = JSON.parse(rawEvent)
      } catch {
        res.writeHead(400).end()
        return true
      }

      if (typeof event !== 'string' || !Object.hasOwn(publicEvents, event)) {
        res.writeHead(400).end()
        return true
      }

      res.writeHead(record(event) ? 204 : 503, { 'Cache-Control': 'no-store' }).end()
      return true
    }

    if (url.pathname !== '/api/site-statistics') return false

    res.setHeader('X-Robots-Tag', 'noindex, nofollow')
    if (req.method !== 'GET') {
      res.writeHead(405, { Allow: 'GET', 'Cache-Control': 'no-store' }).end()
      return true
    }

    if (!counters) {
      sendJson(res, 503, { message: 'Статистика сайта пока недоступна' })
      return true
    }

    const authorization = req.headers.authorization || ''
    if (!authorization.startsWith('Bearer ') || !timingSafeEqual(digest(authorization.slice(7)), passwordHash)) {
      sendJson(res, 401, { message: 'Введите пароль доступа к статистике' })
      return true
    }

    const period = url.searchParams.get('period') || 'week'
    if (period !== 'custom' && !Object.hasOwn(periods, period)) {
      sendJson(res, 400, { message: 'Выберите период отчёта' })
      return true
    }

    const today = parseDate(moscowDate.format(Date.now()))
    const from = period === 'custom' ? parseDate(url.searchParams.get('from')) : today - (periods[period] - 1) * dayMs
    const to = period === 'custom' ? parseDate(url.searchParams.get('to')) : today
    if (from === null || to === null || from > to || to > today) {
      sendJson(res, 400, { message: 'Укажите действительные даты. Начало должно быть не позже конца, а конец — не позже сегодняшнего дня.' })
      return true
    }

    try {
      sendJson(res, 200, counters.report(from, to, today))
    } catch (error) {
      console.error('Не удалось получить статистику сайта:', error.message)
      sendJson(res, 503, { message: 'Не удалось загрузить статистику' })
    }
    return true
  }

  return { handle, record }
}
