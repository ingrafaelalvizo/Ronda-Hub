// pnpm build, then node --import tsx tests/latency.mjs. Loopback only.
import { createServer, request } from 'node:http'
import { once } from 'node:events'
import { mkdir, writeFile } from 'node:fs/promises'
import { setTimeout as wait } from 'node:timers/promises'
import { chromium } from '@playwright/test'
import { WebSocketServer, WebSocket } from 'ws'
import { Store } from '../apps/server/store.ts'
import { service } from '../apps/server/service.ts'
import assert from 'node:assert/strict'

const listen = async (server) => {
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  return 'http://127.0.0.1:' + server.address().port
}
const store = new Store('.tmp/timing-' + Date.now())
await store.init()
const { server, stop } = service(store)
const target = await listen(server)
let rtt = 0,
  seed = 841
function connection(from, to) {
  let next = 0
  from.on('message', (raw) => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    const now = performance.now()
    next = Math.max(next, now + rtt / 2 + (rtt ? 10 * (seed / 2 ** 32 - 0.5) : 0))
    setTimeout(() => {
      if (to.readyState === WebSocket.OPEN) to.send(raw.toString())
    }, next - now)
  })
  from.on('close', () => to.close())
  from.on('error', () => to.close())
}
const proxy = createServer((req, res) => {
  const forward = request(target + req.url, { method: req.method, headers: req.headers }, (r) => {
    res.writeHead(r.statusCode, r.headers)
    r.pipe(res)
  })
  forward.on('error', () => res.end())
  req.pipe(forward)
})
const origin = await listen(proxy)
const relay = new WebSocketServer({ noServer: true })
proxy.on('upgrade', (req, socket, head) => {
  const remote = new WebSocket(target.replace('http:', 'ws:') + '/ws', {
    origin: target,
    headers: { cookie: req.headers.cookie },
  })
  remote.once('open', () =>
    relay.handleUpgrade(req, socket, head, (local) => {
      connection(local, remote)
      connection(remote, local)
    }),
  )
  remote.on('error', () => socket.destroy())
})
const button = (p, name) => p.getByRole('button', { name, exact: true })
const click = (p, name) => button(p, name).click()
function stats(values) {
  const v = [...values].sort((a, b) => a - b)
  const a = (n) => Math.round(n * 100) / 100
  return {
    count: v.length,
    p50: a(v[Math.floor(v.length * 0.5)]),
    p95: a(v[Math.floor(v.length * 0.95)]),
    max: a(v.at(-1)),
  }
}
const browser = await chromium.launch({ channel: 'chrome' }).catch(() => chromium.launch())
try {
  const profiles = await Promise.all(
    [0, 1].map(async (i) => {
      const page = await browser.newPage({ viewport: { width: 1366, height: 768 } })
      const cdp = await page.context().newCDPSession(page)
      await cdp.send('WebAudio.enable')
      const signals = { page, sources: [], events: [], doc: null }
      cdp.on('WebAudio.audioNodeCreated', ({ node }) => {
        if (node.nodeType.includes('BufferSource')) signals.sources.push(performance.now())
      })
      page.on('websocket', (ws) =>
        ws.on('framereceived', ({ payload }) => {
          const m = JSON.parse(payload.toString())
          if (m.type === 'game' && m.data.type === 'key' && m.data.velocity > 0)
            signals.events.push(performance.now())
          if (m.type === 'view') signals.doc = m.state.project
        }),
      )
      return signals
    }),
  )
  const [local, remote] = profiles
  const [a, b] = profiles.map((q) => q.page)
  await a.goto(origin)
  await a.locator('[data-game=studio16]').getByText('Play', { exact: true }).click()
  await click(a, 'Invite')
  const code = await a.getByTestId('invite-code').innerText()
  await click(a, 'Close')
  await b.goto(origin + '/#/unirse/' + code)
  await click(b, 'Join')
  await Promise.all(
    profiles.map(async ({ page }, i) => {
      await click(page, i ? 'Bass' : 'Piano')
      await page.getByText('Play the marked keys to start').waitFor()
    }),
  )
  const summary = []
  for (rtt of [30, 80, 150]) {
    await wait(500)
    const localDelay = [],
      arrival = [],
      otherDelay = []
    for (let i = 0; i < 18; i++) {
      for (const q of profiles) {
        q.sources.length = 0
        q.events.length = 0
      }
      const start = performance.now()
      await a.keyboard.press('a', { delay: 50 })
      await wait(rtt + 125)
      if (!local.sources.length || !remote.events.length || !remote.sources.length)
        throw Error(
          'Missing notification ' + [local.sources.length, remote.events.length, remote.sources.length],
        )
      localDelay.push(local.sources[0] - start)
      arrival.push(remote.events[0] - start)
      otherDelay.push(remote.sources[0] - start)
    }
    const jitter = arrival.slice(1).map((v, i) => Math.abs(v - arrival[i]))
    await Promise.all(profiles.map((q) => click(q.page, 'Record')))
    await Promise.all(profiles.map((q) => button(q.page, 'Finish take').waitFor()))
    await wait(400)
    for (let i = 0; i < 12; i++) {
      await Promise.all(profiles.map((q) => q.page.keyboard.press('d', { delay: 75 })))
      await wait(110)
    }
    await Promise.all(profiles.map((q) => click(q.page, 'Finish take')))
    await wait(rtt + 250)
    await click(a, 'Stop')
    await wait(rtt + 220)
    const [x, y] = local.doc.tracks.map((t) => t.notes.slice(-12))
    assert.equal(x.length, 12)
    assert.equal(y.length, 12)
    assert.deepEqual(local.doc.tracks[0].notes, remote.doc.tracks[0].notes)
    assert.deepEqual(local.doc.tracks[1].notes, remote.doc.tracks[1].notes)
    const separation = x.map((note, i) => (Math.abs(note.at - y[i].at) * 60000) / (local.doc.bpm * 480))
    const row = {
      rtt,
      localSource: stats(localDelay),
      arrival: stats(arrival),
      variation: stats(jitter),
      remoteSource: stats(otherDelay),
      trackDifference: stats(separation),
    }
    console.log(row)
    summary.push(row)
  }
  await mkdir('.tmp', { recursive: true })
  await writeFile('.tmp/latency.json', JSON.stringify(summary, null, 2))
} finally {
  await browser.close()
  relay.close()
  proxy.close()
  await stop()
}
