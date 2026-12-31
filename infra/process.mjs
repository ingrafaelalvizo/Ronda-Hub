import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

export const root = fileURLToPath(new URL('..', import.meta.url))
process.chdir(root)
export const data = resolve(process.env.DATA_DIR || 'data')

export function readPid(file = 'server.pid') {
  try {
    const value = Number(readFileSync(resolve(data, file), 'utf8').trim())
    if (Number.isSafeInteger(value) && value > 0) return value
  } catch (error) {
    if (error.code !== 'ENOENT') throw error
  }
}

export function running(pid) {
  if (!pid) return false
  try {
    process.kill(pid, 0)
    return true
  } catch (error) {
    if (error.code === 'ESRCH') return false
    throw error
  }
}
