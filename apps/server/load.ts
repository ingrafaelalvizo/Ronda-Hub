// Loopback only. Child process isolates CPU/RSS from the synthetic clients.
import { fork } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { once } from 'node:events'
import { tmpdir, cpus } from 'node:os'
import { join } from 'node:path'
import { setTimeout as pause } from 'node:timers/promises'
import type { AddressInfo } from 'node:net'
import { WebSocket } from 'ws'
import type { HubState, ClientMessage, ServerMessage } from '../../packages/contracts'

async function localServer() {
  const { Store } = await import('./store')
  const { service } = await import('./service')
  const dir = mkdtempSync(join(tmpdir(), 'ronda-bench-'))
  const store = new Store(dir)
  await store.init()
  const { server, stop } = service(store)
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  process.send!((server.address() as AddressInfo).port)
  process.once('disconnect', async () => {
    await stop()
    if (dir.startsWith(join(tmpdir(), 'ronda-bench-'))) rmSync(dir, { recursive: true, force: true })
  })
}
async function experiment() {
  const backend = fork(new URL(import.meta.url), ['--server'], {
    execArgv: ['--import', 'tsx'],
    env: { ...process.env, APP_ORIGIN: '' },
  })
  const clientSockets: WebSocket[] = []
  try {
    const [port] = await Promise.race([
      once(backend, 'message'),
      once(backend, 'exit').then(() => {
        throw new Error('Could not start local test')
      }),
    ])
    const origin = 'http://127.0.0.1:' + port
    const read = async () => await (await fetch(origin + '/api/metrics')).json()
    let delay = 0,
      errors = 0,
      events = 0,
      frames = 0,
      pings: number[] = [],
      sequence = 0,
      bytes = 0
    let seed = 1138
    function inject(callback: () => void) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
      if (delay) setTimeout(callback, delay / 2 + (seed / 2 ** 32 - 0.5) * 20)
      else callback()
    }
    async function guest(index: number) {
      const res = await fetch(origin + '/api/guest', {
        method: 'POST',
        headers: { origin, 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'Synthetic ' + index, avatar: index % 8 }),
      })
      const cookie = res.headers.get('set-cookie')!.split(';')[0]
      const ws = new WebSocket(origin.replace('http', 'ws') + '/ws', { origin, headers: { cookie } })
      clientSockets.push(ws)
      let state: HubState
      const ready = once(ws, 'message')
      ws.on('message', (raw) =>
        inject(() => {
          const m: ServerMessage = JSON.parse(raw.toString())
          bytes += Buffer.byteLength(raw.toString())
          if (m.type === 'state') state = m.state
          if (m.type === 'pong') pings.push(performance.now() - m.time)
          if (m.type === 'error') errors++
          if (m.type === 'game') {
            if ((m.data as { type: string })?.type === 'frame') frames++
            if ((m.data as { type: string })?.type === 'key') events++
          }
        }),
      )
      await ready
      return {
        get state() {
          return state
        },
        send(m: ClientMessage) {
          inject(() => ws.send(JSON.stringify(m)))
        },
      }
    }
    const users = await Promise.all(Array.from({ length: 14 }, (_, i) => guest(i)))
    for (const [i, size] of [
      [0, 6],
      [6, 8],
    ]) {
      users[i].send({ type: 'create', game: i ? 'fifth-line' : 'studio16' })
      await pause(250)
      const code = users[i].state.room!.code
      for (let j = 1; j < size; j++) users[i + j].send({ type: 'join', code })
      await pause(250)
      users[i].send({ type: 'start' })
    }
    await pause(500)
    if (users.some((u) => !u.state.room?.matchId)) throw Error('Incomplete room')
    console.log(JSON.stringify({ node: process.version, cpu: cpus()[0].model, logical: cpus().length }))
    for (delay of [0, 30, 80, 150]) {
      const before = await read(),
        start = performance.now()
      frames = events = bytes = 0
      pings = []
      const task = setInterval(() => {
        sequence++
        for (const [i, u] of users.entries()) {
          if (sequence % 6 === 0) u.send({ type: 'ping', time: performance.now() })
          let data
          if (i < 6) {
            if (sequence % 4 === 0)
              data = {
                type: 'key',
                when: Date.now(),
                seq: sequence,
                index: i,
                pitch: 48 + i,
                velocity: sequence % 8 === 0 ? 0.7 : 0,
              }
          } else
            data = { seq: sequence, life: 1, keys: 0, time: Date.now(), yaw: sequence * 0.01, pitch: -0.1 }
          if (data) u.send({ type: 'game', matchId: u.state.room!.matchId!, data })
        }
      }, 1000 / 30)
      await pause(6000)
      clearInterval(task)
      await pause(500)
      const after = await read()
      const dt = performance.now() - start
      const cpu = after.cpu.system + after.cpu.user - before.cpu.system - before.cpu.user
      pings.sort((a, b) => a - b)
      console.log(
        JSON.stringify({
          rttAdded: delay,
          ms: Math.round(dt),
          clients: after.clients,
          rooms: after.rooms,
          cpuPercentOfOneCore: +(cpu / dt / 10).toFixed(2),
          rssMiB: +(after.memory / 1024 / 1024).toFixed(1),
          frames,
          events,
          bytes,
          errors: errors + after.errors + after.gameErrors,
          pings: pings.length,
          p50: +pings[Math.floor(pings.length * 0.5)].toFixed(2),
          p95: +pings[Math.floor(pings.length * 0.95)].toFixed(2),
          tickMs: after.tickTiming,
          meanTickMs: (after.tickMs - before.tickMs) / (after.ticks - before.ticks),
        }),
      )
      if (errors || after.errors || after.gameErrors || !frames || !events || after.clients !== users.length)
        throw Error('Load errors')
    }
  } finally {
    for (const ws of clientSockets) ws.close()
    if (backend.connected) backend.disconnect()
  }
}
if (process.argv.includes('--server')) await localServer()
else await experiment()
