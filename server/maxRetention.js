import { setTimeout as sleep } from 'node:timers/promises'
import { openRuntimeDatabase } from './runtimeDatabase.js'

const minute = 60_000
export const maxMessageLifetime = 30 * 24 * 60 * minute

export async function createMaxRetention({ directory, deleteMessage, now = Date.now }) {
  const database = await openRuntimeDatabase(directory, 'max-retention.sqlite')
  database.exec(`
    CREATE TABLE IF NOT EXISTS max_retention (
      message_id TEXT PRIMARY KEY NOT NULL,
      delete_at INTEGER NOT NULL,
      retry_at INTEGER NOT NULL,
      attempts INTEGER NOT NULL DEFAULT 0
    );
    CREATE INDEX IF NOT EXISTS max_retention_retry ON max_retention (retry_at);
  `)

  const enqueue = database.prepare(`
    INSERT INTO max_retention (message_id, delete_at, retry_at) VALUES (?, ?, ?)
    ON CONFLICT (message_id) DO NOTHING
  `)
  const due = database.prepare(`
    SELECT message_id, attempts FROM max_retention WHERE retry_at <= ? ORDER BY retry_at LIMIT 20
  `)
  const claim = database.prepare('UPDATE max_retention SET retry_at = ? WHERE message_id = ? AND retry_at <= ?')
  const retry = database.prepare('UPDATE max_retention SET retry_at = ?, attempts = ? WHERE message_id = ?')
  const finish = database.prepare('DELETE FROM max_retention WHERE message_id = ?')

  let running = false

  return {
    schedule(messageId, receivedAt) {
      if (typeof messageId !== 'string' || !messageId) throw new Error('В ответе MAX отсутствует номер сообщения')
      const clock = now()
      const received = Number.isSafeInteger(receivedAt) && receivedAt > 0 && receivedAt <= clock + minute
        ? receivedAt
        : clock
      const deleteAt = received + maxMessageLifetime
      enqueue.run(messageId, deleteAt, deleteAt)
    },

    async processDue() {
      if (running) return
      running = true
      try {
        for (const { message_id, attempts } of due.all(now())) {
          const current = now()
          if (!claim.run(current + minute, message_id, current).changes) continue

          try {
            await deleteMessage(message_id)
            finish.run(message_id)
          } catch (error) {
            const delay = Math.min(60, 2 ** Math.min(attempts, 6)) * minute
            retry.run(now() + delay, attempts + 1, message_id)
            console.error('MAX: удаление заявки будет повторено', error.message)
          }

          // MAX ограничивает удаление двумя сообщениями в секунду в одном чате.
          await sleep(600)
        }
      } finally {
        running = false
      }
    },
  }
}
