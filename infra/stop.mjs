import { writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { setTimeout as pause } from 'node:timers/promises'
import { data, readPid, running } from './process.mjs'

async function stop() {
  const pid = readPid()
  if (!running(pid)) {
    console.log('Ronda is already closed.')
    return
  }
  writeFileSync(resolve(data, 'stop'), String(pid))
  const deadline = Date.now() + 30_000
  while (Date.now() < deadline) {
    if (!running(pid) || (readPid() !== pid && readPid('db.pid') !== pid)) {
      console.log('Ronda stopped.')
      return
    }
    await pause(250)
  }
  throw new Error('The server is still saving. Check server.log before trying again.')
}
stop().catch((error) => {
  console.error(error.message)
  process.exitCode = 1
})
