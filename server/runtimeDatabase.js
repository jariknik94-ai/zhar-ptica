import { mkdir, open } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

export async function openRuntimeDatabase(directory, filename) {
  const { DatabaseSync } = await import('node:sqlite')
  await mkdir(directory, { recursive: true, mode: 0o700 })
  const file = new URL(filename, directory)
  const handle = await open(file, 'a', 0o600)
  await handle.close()

  const database = new DatabaseSync(fileURLToPath(file))
  try {
    database.exec('PRAGMA busy_timeout = 5000; PRAGMA journal_mode = WAL;')
    return database
  } catch (error) {
    database.close()
    throw error
  }
}
