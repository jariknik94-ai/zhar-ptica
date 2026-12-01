import { randomUUID } from 'node:crypto'
import { appendFile, mkdir } from 'node:fs/promises'
import http from 'node:http'
import https from 'node:https'
import { loadEnvFile } from 'node:process'
import bookingConsent from '../src/data/bookingConsent.v1.json' with { type: 'json' }
import { createAnalyticsConsentHandler } from './analyticsConsent.js'
import { createSiteStatistics } from './siteStatistics.js'

// Загружаем переменные из server/.env.
// Файл .env находится рядом с этим server.js.
loadEnvFile(new URL('./.env', import.meta.url))

const PORT = process.env.PORT || 3001

const MAX_BOT_TOKEN = process.env.MAX_BOT_TOKEN

const MAX_CHAT_ID = process.env.MAX_CHAT_ID
const runtimeDirectory = new URL('./.data/', import.meta.url)
const consentLog = new URL('booking-consents.jsonl', runtimeDirectory)

if (!MAX_BOT_TOKEN || !MAX_CHAT_ID) {
  console.error(
    'Ошибка: MAX_BOT_TOKEN и MAX_CHAT_ID должны быть заданы',
  )
  process.exit(1)
}

// HTTPS Agent для MAX API.
// Используется для работы в окружении Windows,
// где Kaspersky может перехватывать HTTPS-соединение
// и подменять сертификат MAX собственным сертификатом.
const maxAgent = new https.Agent({
  rejectUnauthorized: false,
})

async function recordBookingConsent(entry) {
  await mkdir(runtimeDirectory, { recursive: true, mode: 0o700 })
  await appendFile(consentLog, `${JSON.stringify(entry)}\n`, {
    encoding: 'utf8',
    mode: 0o600,
    flush: true,
  })
}

/**
 * Отправка сообщения в MAX.
 */
function sendToMax(message) {
  return new Promise((resolve, reject) => {
    const payload = JSON.stringify({
      text: message,
    })

    const request = https.request(
      {
        hostname: 'platform-api2.max.ru',
        port: 443,
        path: `/messages?chat_id=${encodeURIComponent(
          MAX_CHAT_ID,
        )}`,
        method: 'POST',
        headers: {
          Authorization: MAX_BOT_TOKEN,
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(payload),
        },
        agent: maxAgent,
        timeout: 15000,
      },
      (response) => {
        const chunks = []

        response.on('data', (chunk) => {
          chunks.push(chunk)
        })

        response.on('end', () => {
          const body = Buffer.concat(chunks).toString('utf-8')

          resolve({
            statusCode: response.statusCode,
            body,
          })
        })
      },
    )

    request.on('timeout', () => {
      request.destroy(
        new Error('Таймаут соединения с MAX API'),
      )
    })

    request.on('error', reject)

    request.write(payload)
    request.end()
  })
}

/**
 * Отправка JSON-ответа клиенту.
 */
function sendJson(res, statusCode, data) {
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  })

  res.end(JSON.stringify(data))
}

/**
 * Проверка телефона.
 *
 * Допустимый формат:
 * +7-(999)-999-99-99
 */
function isValidPhone(phone) {
  return /^\+7-\(\d{3}\)-\d{3}-\d{2}-\d{2}$/.test(phone)
}

const statistics = await createSiteStatistics({
  directory: runtimeDirectory,
  password: process.env.SITE_STATS_PASSWORD,
  sendJson,
})
const handleAnalyticsConsent = await createAnalyticsConsentHandler({ directory: runtimeDirectory, sendJson })

const server = http.createServer(async (req, res) => {
  if (req.url === '/api/analytics-consent') {
    try {
      await handleAnalyticsConsent(req, res)
    } catch (error) {
      console.error('Не удалось обработать выбор аналитики:', error.name)
      if (!res.destroyed) sendJson(res, 503, { message: 'Журнал согласий временно недоступен' })
    }
    return
  }

  if (req.url?.startsWith('/api/site-statistics')) {
    try {
      if (await statistics.handle(req, res)) return
    } catch (error) {
      console.error('Ошибка запроса статистики:', error.name)
      if (!res.destroyed) sendJson(res, 500, { message: 'Не удалось обработать запрос статистики' })
      return
    }
  }

  /**
   * CORS / preflight.
   */
  if (req.method === 'OPTIONS') {
    res.writeHead(204)
    res.end()
    return
  }

  /**
   * Разрешаем только:
   *
   * POST /api/booking
   */
  if (req.method !== 'POST' || req.url !== '/api/booking') {
    sendJson(res, 404, {
      success: false,
      message: 'Not found',
    })
    return
  }

  try {
    /**
     * Ограничиваем размер запроса.
     */
    const MAX_BODY_SIZE = 10 * 1024

    let bodySize = 0
    const chunks = []

    for await (const chunk of req) {
      bodySize += chunk.length

      if (bodySize > MAX_BODY_SIZE) {
        sendJson(res, 413, {
          success: false,
          message: 'Слишком большой запрос',
        })

        req.destroy()
        return
      }

      chunks.push(chunk)
    }

    const rawBody = Buffer.concat(chunks).toString('utf-8')

    let body

    try {
      body = JSON.parse(rawBody)
      if (!body || typeof body !== 'object' || Array.isArray(body)) {
        throw new Error('Expected an object')
      }
    } catch {
      sendJson(res, 400, {
        success: false,
        message: 'Некорректный JSON',
      })
      return
    }

    const name = String(body.name || '').trim()
    const phone = String(body.phone || '').trim()
    const comment = String(body.comment || '').trim()

    /**
     * Имя обязательно.
     */
    if (!name) {
      sendJson(res, 400, {
        success: false,
        message: 'Введите имя',
      })
      return
    }

    /**
     * Телефон обязательно.
     */
    if (!phone) {
      sendJson(res, 400, {
        success: false,
        message: 'Введите номер телефона',
      })
      return
    }

    /**
     * Проверяем формат телефона.
     */
    if (!isValidPhone(phone)) {
      sendJson(res, 400, {
        success: false,
        message:
          'Телефон должен быть в формате +7-(999)-999-99-99',
      })
      return
    }

    if (body.consent?.accepted !== true) {
      sendJson(res, 400, {
        success: false,
        message: 'Необходимо согласиться на обработку персональных данных',
      })
      return
    }

    if (body.consent.version !== bookingConsent.version) {
      sendJson(res, 409, {
        success: false,
        message: 'Обновите страницу, чтобы ознакомиться с актуальным согласием',
      })
      return
    }

    const bookingId = randomUUID()
    await recordBookingConsent({
      bookingId,
      version: bookingConsent.version,
      acceptedAt: new Date().toISOString(),
    })

    const message = [
      '🔥 НОВАЯ ЗАЯВКА С САЙТА',
      '',
      `👤 Имя: ${name}`,
      `📞 Телефон: ${phone}`,
      '',
      `💬 Комментарий: ${comment || 'Не указан'}`,
      '',
      '🌐 Источник: сайт «Жар-птица»',
    ].join('\n')

    /**
     * Отправляем заявку в MAX.
     */
    const maxResponse = await sendToMax(message).catch(error => {
      statistics.record('deliveryErrors')
      throw error
    })

    /**
     * MAX должен вернуть 2xx.
     */
    if (
      maxResponse.statusCode < 200 ||
      maxResponse.statusCode >= 300
    ) {
      statistics.record('deliveryErrors')
      console.error(
        'MAX API error:',
        maxResponse.statusCode,
        bookingId,
      )

      sendJson(res, 502, {
        success: false,
        message: 'Не удалось отправить заявку',
      })

      return
    }

    try {
      const messageId = JSON.parse(maxResponse.body)?.message?.body?.mid
      if (typeof messageId !== 'string' || !messageId) {
        throw new Error('Missing MAX message ID')
      }
      await recordBookingConsent({ bookingId, messageId })
    } catch (error) {
      console.error(`Не удалось сохранить связь заявки с сообщением MAX: ${bookingId}`, error.name)
    }

    statistics.record('delivered')
    console.log(`Заявка успешно отправлена в MAX: ${bookingId}`)

    sendJson(res, 200, {
      success: true,
      message: 'Заявка успешно отправлена',
    })
  } catch (error) {
    console.error('Booking error:', error)

    sendJson(res, 500, {
      success: false,
      message: 'Ошибка сервера',
    })
  }
})

server.listen(PORT, () => {
  console.log(`Booking API запущен на порту ${PORT}`)
})
