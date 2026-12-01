import { randomUUID } from 'node:crypto'
import consentText from '../src/data/analyticsConsent.v1.json' with { type: 'json' }
import { openRuntimeDatabase } from './runtimeDatabase.js'

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/

async function openConsentLog(directory) {
  const database = await openRuntimeDatabase(directory, 'analytics-consents.sqlite')
  try {
    database.exec(`
      CREATE TABLE IF NOT EXISTS analytics_consents (
        receipt TEXT PRIMARY KEY NOT NULL,
        request_id TEXT UNIQUE NOT NULL,
        version INTEGER NOT NULL,
        accepted_at TEXT NOT NULL,
        revoked_at TEXT
      );
    `)

    const accept = database.prepare(`
      INSERT INTO analytics_consents (receipt, request_id, version, accepted_at) VALUES (?, ?, ?, ?)
      ON CONFLICT (request_id) DO NOTHING
    `)
    const byRequest = database.prepare('SELECT receipt, version, revoked_at FROM analytics_consents WHERE request_id = ?')
    const active = database.prepare('SELECT 1 FROM analytics_consents WHERE receipt = ? AND version = ? AND revoked_at IS NULL')
    const revoke = database.prepare('UPDATE analytics_consents SET revoked_at = ? WHERE receipt = ? AND revoked_at IS NULL')

    return { accept, byRequest, active, revoke }
  } catch (error) {
    database.close()
    throw error
  }
}

export async function createAnalyticsConsentHandler({ directory, sendJson }) {
  let log
  try {
    log = await openConsentLog(directory)
  } catch (error) {
    console.error('Журнал согласий на аналитику недоступен:', error.message)
  }

  return async function handleAnalyticsConsent(req, res) {
    if (req.method !== 'POST') {
      res.writeHead(405, { Allow: 'POST', 'Cache-Control': 'no-store' }).end()
      return
    }

    if (req.headers['sec-fetch-site'] !== 'same-origin' || req.headers['content-type'] !== 'application/json') {
      sendJson(res, 403, { message: 'Запрос должен быть отправлен с сайта' })
      return
    }

    if (!log) {
      sendJson(res, 503, { message: 'Журнал согласий временно недоступен' })
      return
    }

    let raw = ''
    for await (const chunk of req.iterator({ destroyOnReturn: false })) {
      raw += chunk.toString('utf8')
      if (raw.length > 512) {
        res.writeHead(413, { Connection: 'close', 'Cache-Control': 'no-store' }).end()
        return
      }
    }

    let body
    try {
      body = JSON.parse(raw)
    } catch {
      sendJson(res, 400, { message: 'Некорректный запрос' })
      return
    }

    if (body?.action === 'accept' && typeof body.requestId === 'string' && uuid.test(body.requestId)) {
      if (body.version !== consentText.version) {
        sendJson(res, 409, { message: 'Обновите страницу, чтобы прочитать действующие условия' })
        return
      }

      log.accept.run(randomUUID(), body.requestId, consentText.version, new Date().toISOString())
      const saved = log.byRequest.get(body.requestId)
      if (saved.revoked_at || saved.version !== consentText.version) {
        sendJson(res, 409, { message: 'Для нового согласия подтвердите выбор ещё раз' })
        return
      }

      sendJson(res, 200, { receipt: saved.receipt, version: saved.version })
      return
    }

    if (typeof body?.receipt === 'string' && uuid.test(body.receipt)) {
      if (body.action === 'check') {
        const active = body.version === consentText.version && log.active.get(body.receipt, consentText.version)
        res.writeHead(active ? 204 : 404, { 'Cache-Control': 'no-store' }).end()
        return
      }

      if (body.action === 'revoke') {
        log.revoke.run(new Date().toISOString(), body.receipt)
        res.writeHead(204, { 'Cache-Control': 'no-store' }).end()
        return
      }
    }

    sendJson(res, 400, { message: 'Некорректный запрос' })
  }
}
