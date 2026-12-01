import { readFileSync } from 'node:fs'
import { Agent, request as httpsRequest } from 'node:https'

export function createMaxClient({ token, chatId, certificateFile }) {
  const agent = new Agent({
    ca: certificateFile ? readFileSync(certificateFile) : undefined,
    rejectUnauthorized: true,
  })

  function request(method, path, body) {
    return new Promise((resolve, reject) => {
      const payload = body === undefined ? null : JSON.stringify(body)
      const headers = { Authorization: token }
      if (payload !== null) {
        headers['Content-Type'] = 'application/json'
        headers['Content-Length'] = Buffer.byteLength(payload)
      }

      const req = httpsRequest({
        hostname: 'platform-api2.max.ru',
        port: 443,
        path,
        method,
        headers,
        agent,
        timeout: 15_000,
      }, response => {
        const chunks = []
        response.on('data', chunk => chunks.push(chunk))
        response.on('end', () => resolve({
          statusCode: response.statusCode,
          body: Buffer.concat(chunks).toString('utf8'),
        }))
        response.on('error', reject)
      })

      req.on('timeout', () => req.destroy(new Error('Таймаут соединения с MAX API')))
      req.on('error', reject)
      req.end(payload)
    })
  }

  return {
    sendMessage(text) {
      return request('POST', `/messages?chat_id=${encodeURIComponent(chatId)}`, { text })
    },

    async deleteMessage(messageId) {
      const response = await request('DELETE', `/messages?message_id=${encodeURIComponent(messageId)}`)
      const result = JSON.parse(response.body)
      if (response.statusCode === 200 && result?.success === true) return
      if ((response.statusCode === 200 || response.statusCode === 404) && result?.code === 'not.found') return
      throw new Error(`MAX не подтвердил удаление (HTTP ${response.statusCode})`)
    },
  }
}
