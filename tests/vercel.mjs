// Run after the Vercel build. No external requests, accounts or persistent databases.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { once } from 'node:events'
import { randomBytes } from 'node:crypto'
import { readFileSync, realpathSync, statSync } from 'node:fs'
import { join, matchesGlob } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { WebSocket } from 'ws'

// A local build can succeed even if Vercel would reject files below a symlink.
const config = JSON.parse(readFileSync('vercel.json', 'utf8'))
const pattern = config.functions['api/ronda.mjs'].includeFiles
for (const name of ['pglite.data', 'pglite.wasm']) {
  const asset = '.ronda-server/' + name
  assert.ok(matchesGlob(asset, pattern), 'Missing from the function package: ' + name)
  assert.equal(realpathSync(asset), join(realpathSync('.'), asset), 'Linked package path: ' + name)
  assert.ok(statSync(asset).size > 0)
}

// Vercel's loader refuses require() of an ES module, which Node allows. Accounts must load without it.
const strict = spawnSync(
  process.execPath,
  [
    '--no-experimental-require-module',
    '--input-type=module',
    '-e',
    "await import('firebase-admin/app'); await import('firebase-admin/auth')",
  ],
  { encoding: 'utf8' },
)
assert.equal(strict.status, 0, 'Accounts cannot start on Vercel: ' + strict.stderr)

process.env.RONDA_FIREBASE_ENABLED = '0'
process.env.RONDA_GUEST_SECRET = randomBytes(32).toString('hex')
delete process.env.APP_ORIGIN
const { default: server } = await import('../api/ronda.mjs')
server.listen(0, '127.0.0.1')
await once(server, 'listening')
const base = 'http://127.0.0.1:' + server.address().port
const origin = base.replace('http:', 'https:')
const sockets = []
const post = (path, from = origin) =>
  fetch(base + path, {
    method: 'POST',
    headers: { origin: from, 'content-type': 'application/json' },
    body: JSON.stringify({ name: 'Reef', avatar: 2 }),
  })

async function guest(path, socketPath, worker = base) {
  const response = await fetch(worker + path, {
    method: 'POST',
    headers: { origin: worker.replace('http:', 'https:'), 'content-type': 'application/json' },
    body: JSON.stringify({ name: 'Reef', avatar: 2 }),
  })
  assert.equal(response.status, 200)
  const cookies = response.headers.getSetCookie()
  assert.equal(cookies.length, 2)
  for (const header of cookies) assert.match(header, /; HttpOnly; Secure/)
  const cookie = cookies.map((header) => header.split(';')[0]).join('; ')
  if (worker !== base) {
    const wrong = new WebSocket(base.replace('http:', 'ws:') + socketPath, {
      origin,
      headers: { cookie: cookie.replace(/.$/, 'x') },
    })
    const [, rejection] = await once(wrong, 'unexpected-response', { signal: AbortSignal.timeout(6000) })
    assert.equal(rejection.statusCode, 403)
    rejection.resume()
  }
  const ws = new WebSocket(base.replace('http:', 'ws:') + socketPath, {
    origin,
    headers: { cookie },
  })
  sockets.push(ws)
  let state
  ws.on('message', (raw) => {
    const m = JSON.parse(raw.toString())
    if (m.type === 'state') state = m.state
  })
  for (let i = 0; i < 120 && !state; i++) await sleep(50)
  assert.ok(state, 'The hub never answered')
  assert.equal(state.googleSignIn, false)
  assert.equal(state.temporary, true)
  assert.equal(state.me.registered, false)
  return {
    send: (message) => ws.send(JSON.stringify(message)),
    async until(predicate) {
      for (let i = 0; i < 100; i++) {
        if (predicate(state)) return state
        await sleep(50)
      }
      throw Error('Room update timed out.')
    },
  }
}
const { default: other } = await import('../.ronda-server/server.mjs?worker=other')
other.listen(0, '127.0.0.1')
await once(other, 'listening')
try {
  for (const path of ['/health', '/api/health', '/api/ronda?rondaPath=health']) {
    const r = await fetch(base + path)
    assert.equal((await r.json()).service, 'ronda')
  }
  assert.equal((await fetch(base + '/api/metrics')).status, 403)
  assert.equal((await post('/api/guest', 'https://other.example')).status, 403)
  assert.equal((await post('/api/firebase')).status, 404)
  const a = await guest('/api/guest', '/ws')
  const b = await guest(
    '/api/ronda?rondaPath=guest',
    '/api/ronda',
    'http://127.0.0.1:' + other.address().port,
  )
  a.send({ type: 'create', game: 'ocean', max: 3 })
  const { room } = await a.until((s) => s.room?.code)
  b.send({ type: 'join', code: room.code })
  await a.until((s) => s.room?.members.length === 2)
  b.send({ type: 'ready', value: true })
  await a.until((s) => s.room?.members.every((member) => member.ready))
  a.send({ type: 'start' })
  const [first, second] = await Promise.all([a, b].map((player) => player.until((s) => s.room?.matchId)))
  assert.equal(first.room.matchId, second.room.matchId)
  console.log('Vercel bundle passed. Two guests joined the same OceanSurvival match.')
} finally {
  sockets.forEach((ws) => ws.terminate())
  server.close()
  server.closeAllConnections()
  other.close()
  other.closeAllConnections()
}
process.exit(0)
