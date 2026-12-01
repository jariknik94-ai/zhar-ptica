import { useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { FiLock } from 'react-icons/fi'
import SEO from '../../components/SEO/SEO'
import events from '../../data/siteStatisticsEvents.json'
import type { StatisticsReport, StatisticsSelection } from '../../data/siteStatistics'
import './StatisticsPage.scss'

const periods = [
  { value: 'day', label: 'День' },
  { value: 'week', label: 'Неделя' },
  { value: 'month', label: 'Месяц' },
  { value: 'year', label: 'Год' },
] as const
const channels = ['phoneClicks', 'maxClicks', 'telegramClicks', 'whatsappClicks'] as const
const numbers = new Intl.NumberFormat('ru-RU')
const longDates = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })
const shortDates = new Intl.DateTimeFormat('ru-RU', { day: '2-digit', month: '2-digit', timeZone: 'UTC' })
const shortMonths = new Intl.DateTimeFormat('ru-RU', { month: '2-digit', year: '2-digit', timeZone: 'UTC' })

function dateValue(value: string) {
  return new Date(`${value}T00:00:00Z`)
}

function DeliveryChart({ report }: { report: StatisticsReport }) {
  const isDay = report.from === report.to
  const { unit, monthStep, buckets } = report.chart
  const grouping = unit === 'day' ? 'По дням' : unit === 'week' ? 'По неделям' : 'По месяцам'
  const formatter = unit === 'month' ? shortMonths : shortDates
  const bars = isDay ? [
    { label: 'Доставлены', detail: 'Доставлены', count: report.totals.delivered },
    { label: 'Ошибки', detail: 'Ошибки', count: report.totals.deliveryErrors },
  ] : buckets.map(({ from, to, delivered }) => {
    const start = dateValue(from)
    const end = dateValue(to)
    const first = formatter.format(start)
    const last = formatter.format(end)
    return {
      label: first === last ? first : `${first}–${last}`,
      detail: longDates.formatRange(start, end),
      count: delivered,
    }
  })

  const max = Math.max(...bars.map(bar => bar.count), 1)

  return (
    <figure className='statistics-chart' aria-labelledby='statistics-delivery'>
      <figcaption className='statistics-panel-heading'>
        <h2 id='statistics-delivery'>{isDay ? 'Доставка заявок' : 'Доставленные заявки'}</h2>
        {!isDay && <span>{unit === 'month' && monthStep > 1 ? `Интервалы по ${monthStep} мес.` : grouping}</span>}
      </figcaption>
      <ul className='statistics-chart__columns'>
        {bars.map(({ label, detail, count }) => (
          <li key={detail} aria-label={`${detail} — ${numbers.format(count)}`} title={`${detail} — ${numbers.format(count)}`}>
            <div className='statistics-chart__plot' aria-hidden='true'>
              <span className='statistics-chart__bar' style={{ height: `${100 * count / max}%` }}>
                <span className='statistics-chart__value'>{numbers.format(count)}</span>
              </span>
            </div>
            <span className='statistics-chart__label' aria-hidden='true'>{label}</span>
          </li>
        ))}
      </ul>
    </figure>
  )
}

function StatisticsPage() {
  const [data, setData] = useState<{ period: StatisticsSelection['period']; report: StatisticsReport } | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [rangeOpen, setRangeOpen] = useState(false)
  const password = useRef('')

  async function loadReport(selection: StatisticsSelection, secret: string) {
    setBusy(true)
    setError('')

    try {
      const query = new URLSearchParams(selection)
      const response = await fetch(`/api/site-statistics?${query}`, {
        headers: { Authorization: `Bearer ${secret}` },
        cache: 'no-store',
        credentials: 'omit',
        signal: AbortSignal.timeout(10_000),
      })

      if (response.status === 401) {
        password.current = ''
        setData(null)
        setRangeOpen(false)
        setError('Пароль не подошёл.')
        return
      }

      if (response.status === 400) {
        const { message } = await response.json()
        setError(message || 'Укажите действительный период.')
        return
      }

      if (!response.ok) throw new Error('Статистика сейчас недоступна.')

      const report: StatisticsReport = await response.json()
      if (!report.from || !report.to || !report.today || !report.chart?.buckets.length || !report.totals) {
        throw new Error('Статистика сейчас недоступна.')
      }

      password.current = secret
      setData({ period: selection.period, report })
      setRangeOpen(false)
    } catch {
      setError('Статистика сейчас недоступна. Попробуйте ещё раз.')
    } finally {
      setBusy(false)
    }
  }

  function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return

    const secret = new FormData(event.currentTarget).get('password')
    if (typeof secret === 'string') void loadReport({ period: 'week' }, secret.trim())
  }

  function applyDateRange(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return

    const form = new FormData(event.currentTarget)
    const from = String(form.get('from') ?? '')
    const to = String(form.get('to') ?? '')
    if (from > to) {
      setError('Дата начала должна быть не позже даты окончания.')
      return
    }

    void loadReport({ period: 'custom', from, to }, password.current)
  }

  function signOut() {
    password.current = ''
    setData(null)
    setRangeOpen(false)
    setError('')
  }

  const totals = data?.report.totals
  const contacts = totals ? channels.reduce((sum, channel) => sum + totals[channel], 0) : 0

  return (
    <main className='statistics-page' data-theme='dark'>
      <SEO title='Статистика сайта | Жар птица' description='Статистика сайта ателье «Жар птица».' canonical='/stats' robots='noindex,nofollow' />
      <header className='statistics-header'>
        <div className='container statistics-header__inner'>
          <Link className='statistics-brand' to='/'>
            <img src='/favicon.png' width='38' height='38' alt='' />
            Ателье «Жар птица»
          </Link>
          {data && <button className='statistics-exit' type='button' onClick={signOut} disabled={busy}>Выйти</button>}
        </div>
      </header>

      <div className='container statistics-body'>
        <h1>Статистика сайта</h1>

        {data && totals ? (
          <>
            <div className='statistics-controls'>
              <p className='statistics-date'>
                {longDates.formatRange(dateValue(data.report.from), dateValue(data.report.to))}
              </p>
              <div className='statistics-periods' role='group' aria-label='Период отчёта' aria-busy={busy}>
                {periods.map(({ value, label }) => (
                  <button
                    key={value}
                    type='button'
                    aria-pressed={data.period === value}
                    disabled={busy}
                    onClick={() => {
                      if (data.period !== value) void loadReport({ period: value }, password.current)
                      else setRangeOpen(false)
                    }}
                  >{label}</button>
                ))}
                <button
                  type='button'
                  aria-expanded={rangeOpen}
                  aria-controls={rangeOpen ? 'statistics-date-range' : undefined}
                  data-active={data.period === 'custom' || rangeOpen}
                  onClick={() => setRangeOpen(!rangeOpen)}
                  disabled={busy}
                >Период</button>
              </div>
            </div>

            {rangeOpen && (
              <form id='statistics-date-range' className='statistics-range' onSubmit={applyDateRange} aria-label='Выбор дат отчёта'>
                <label>
                  <span>С</span>
                  <input type='date' name='from' defaultValue={data.report.from} max={data.report.today} required disabled={busy} />
                </label>
                <label>
                  <span>По</span>
                  <input type='date' name='to' defaultValue={data.report.to} max={data.report.today} required disabled={busy} />
                </label>
                <button type='submit' disabled={busy}>{busy ? 'Загрузка…' : 'Показать'}</button>
              </form>
            )}

            {error && <p className='statistics-error' role='alert'>{error}</p>}

            <dl className='statistics-totals' aria-label='Итоги за период' aria-live='polite'>
              <div className='statistics-panel'>
                <dt>Просмотры прайса</dt>
                <dd>{numbers.format(totals.priceViews)}</dd>
                <dt className='statistics-totals__secondary'>Главная</dt>
                <dd className='statistics-totals__secondary'>{numbers.format(totals.homeViews)}</dd>
              </div>
              <div className='statistics-panel'>
                <dt>Нажатия на контакты</dt>
                <dd>{numbers.format(contacts)}</dd>
              </div>
              <div className='statistics-panel'>
                <dt>Заявки доставлены в MAX</dt>
                <dd className='statistics-totals__accent'>{numbers.format(totals.delivered)}</dd>
                <dt className='statistics-totals__secondary'>Ошибки доставки</dt>
                <dd className='statistics-totals__secondary'>{numbers.format(totals.deliveryErrors)}</dd>
              </div>
            </dl>

            <div className='statistics-details'>
              <section className='statistics-panel'>
                <DeliveryChart report={data.report} />
                <div className='statistics-form-opens'>
                  <h3>Открытия формы</h3>
                  <dl>
                    <div><dt>По кнопке</dt><dd>{numbers.format(totals.manualOpens)}</dd></div>
                    <div><dt>Автоматически</dt><dd>{numbers.format(totals.automaticOpens)}</dd></div>
                  </dl>
                </div>
              </section>

              <section className='statistics-panel'>
                <header className='statistics-panel-heading'>
                  <h2>Контакты</h2>
                  <span>Нажатия</span>
                </header>
                <dl className='statistics-channels'>
                  {channels.map(channel => (
                    <div key={channel}>
                      <dt>{events[channel]}</dt>
                      <dd>{numbers.format(totals[channel])}</dd>
                      <dd className='statistics-channels__track' aria-hidden='true'>
                        <span style={{ width: `${contacts ? 100 * totals[channel] / contacts : 0}%` }} />
                      </dd>
                    </div>
                  ))}
                </dl>
              </section>
            </div>
          </>
        ) : (
          <form className='statistics-panel statistics-login' method='post' onSubmit={signIn}>
            <FiLock className='statistics-login__icon' aria-hidden='true' />
            <h2>Вход в статистику</h2>
            <label htmlFor='statistics-password'>Пароль доступа</label>
            <input id='statistics-password' type='password' name='password' autoComplete='current-password' required disabled={busy} />
            {error && <p className='statistics-error' role='alert'>{error}</p>}
            <button type='submit' disabled={busy}>{busy ? 'Вход…' : 'Войти'}</button>
          </form>
        )}
      </div>
    </main>
  )
}

export default StatisticsPage
