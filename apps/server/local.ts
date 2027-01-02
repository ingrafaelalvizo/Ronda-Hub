import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { Store } from './store'

// PGlite is embedded. One local process per data directory, including CLI maintenance.
export function localStore(directory = process.env.DATA_DIR || 'data') {
  const dir = resolve(directory)
  mkdirSync(dir, { recursive: true })
  const file = resolve(dir, 'db.pid')
  if (existsSync(file)) {
    const prior = Number(readFileSync(file, 'utf8'))
    if (!Number.isSafeInteger(prior) || prior < 1) throw Error('Check data/db.pid before opening the database.')
    // A fresh container hands out the same process numbers again, so an old file there says nothing.
    const reused = prior === process.pid || process.env.RONDA_SINGLE_HOST === '1'
    try {
      if (!reused) {
        process.kill(prior, 0)
        throw Error('Stop the server before continuing.')
      }
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== 'ESRCH') throw e
    }
    rmSync(file)
  }
  writeFileSync(file, String(process.pid), { flag: 'wx' })
  process.once('exit', () => {
    if (existsSync(file) && readFileSync(file, 'utf8') === String(process.pid)) rmSync(file)
  })
  return new Store(dir)
}
