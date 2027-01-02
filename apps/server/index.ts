import { readFileSync, writeFileSync, rmSync, existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { localStore } from './local'
import { service } from './service'
import { firebaseProfiles } from './firebase'
import { loadEnvFiles } from './env'
import type { Kept } from './hub'

loadEnvFiles()
const store = localStore()
await store.init()
if (process.argv.includes('--migrate')) {
  await store.close()
  console.log('Local database ready.')
} else {
  const { server, hub, stop } = service(store, await firebaseProfiles())
  // Players come back to the party they were in before the restart.
  for (const doc of await store.together<Kept>(30 * 60_000)) hub.revive(doc)
  const port = Number(process.env.PORT || 3210),
    host = process.env.HOST || '127.0.0.1'
  const pid = String(process.pid)
  const pidFile = resolve(store.dir, 'server.pid'),
    stopFile = resolve(store.dir, 'stop')
  const owns = (path: string) => {
    try {
      return existsSync(path) && readFileSync(path, 'utf8').trim() === pid
    } catch {
      return false
    }
  }
  let exiting = false
  const shutdown = async () => {
    if (exiting) return
    exiting = true
    clearInterval(timer)
    await stop()
    if (owns(stopFile)) rmSync(stopFile, { force: true })
    if (owns(pidFile)) rmSync(pidFile, { force: true })
  }
  const timer = setInterval(() => {
    if (owns(stopFile)) void shutdown()
  }, 500)
  process.once('SIGINT', shutdown)
  process.once('SIGTERM', shutdown)
  server.once('error', (err) => {
    console.error('Could not open port.', err.message)
    process.exitCode = 1
    void shutdown()
  })
  server.listen(port, host, () => {
    writeFileSync(pidFile, pid)
    console.log(`Ronda at http://${host}:${port}`)
  })
}
