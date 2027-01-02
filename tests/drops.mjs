// pnpm build, then node --import tsx tests/drops.mjs. Loopback only, about a minute.
// Two browsers play one match through a stand-in for Vercel: two instances that share nothing, a new
// connection lands on either one, every connection is cut after a while, and in the end one instance dies.
import assert from 'node:assert/strict'
import { createServer, request } from 'node:http'
import { once } from 'node:events'
import { readFile } from 'node:fs/promises'
import { extname, join, resolve } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { PGlite } from '@electric-sql/pglite'
import { chromium } from '@playwright/test'
import { WebSocket, WebSocketServer } from 'ws'

process.env.RONDA_GUEST_SECRET = 'e'.repeat(64)
process.env.RONDA_FIREBASE_ENABLED = '0'
delete process.env.APP_ORIGIN
const { Store } = await import('../apps/server/store.ts')
const { service } = await import('../apps/server/service.ts')
const dist = resolve(process.env.DIST || 'dist')
const limit = 30_000 // when the platform cuts a connection
const warning = 8_000 // when the server asks for the next one

const t0 = Date.now()
const log = (...a) => console.log(((Date.now() - t0) / 1000).toFixed(1).padStart(5) + 's', ...a)
const instances = await Promise.all(
  [0, 1].map(async (i) => {
    const store = new Store('.tmp/drops-' + i, new PGlite())
    await store.init()
    const site = service(store, undefined, { hosted: true, renewAfter: warning })
    site.server.listen(0, '127.0.0.1')
    await once(site.server, 'listening')
    return { ...site, i, port: site.server.address().port, alive: true }
  }),
)
// Everybody starts on the first instance. Later connections go anywhere.
let scatter = false
const pick = () => {
  const up = instances.filter((s) => s.alive)
  return scatter ? up[Math.floor(Math.random() * up.length)] : up[0]
}
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.wasm': 'application/wasm', '.json': 'application/json', '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp' }
const edge = createServer(async (req, res) => {
  const path = new URL(req.url, 'http://x').pathname
  if (path.startsWith('/api/')) {
    const { port } = pick()
    const forward = request({ port, host: '127.0.0.1', path: req.url, method: req.method, headers: { ...req.headers, ...(req.headers.origin && { origin: 'https://' + req.headers.host }) } }, (r) => {
      res.writeHead(r.statusCode, r.headers)
      r.pipe(res)
    })
    forward.on('error', () => res.destroy())
    req.pipe(forward)
    return
  }
  const file = join(dist, path === '/' ? 'index.html' : decodeURIComponent(path))
  const body = await readFile(file).catch(() => undefined)
  res.writeHead(body ? 200 : 404, { 'content-type': types[extname(file)] || 'application/octet-stream' })
  res.end(body)
})
// 150 ms there and back, up to 60 ms of it uneven, in order like TCP.
function pipe(from, to) {
  const queue = []
  let due = 0
  from.on('message', (raw, binary) => {
    due = Math.max(due, performance.now() + 45 + Math.random() * 60)
    queue.push([raw, binary])
    // Timers can fire out of order, so each one sends whatever is first in line.
    setTimeout(() => {
      const [first, binary] = queue.shift()
      if (to.readyState === WebSocket.OPEN) to.send(first, { binary })
    }, due - performance.now())
  })
}
let friendCookie = ''
let cuts = 0,
  opened = 0
const sockets = new WebSocketServer({ noServer: true })
edge.on('upgrade', (req, socket, head) => {
  const site = pick()
  const back = new WebSocket('ws://127.0.0.1:' + site.port + '/ws', { origin: 'https://' + req.headers.host, headers: { cookie: req.headers.cookie, host: req.headers.host } })
  back.on('error', () => socket.destroy())
  const early = []
  const hold = (raw) => early.push(raw)
  back.on('message', hold)
  back.once('open', () =>
    sockets.handleUpgrade(req, socket, head, (front) => {
      opened++
      const who = (/ronda=(\w{4})/.exec(req.headers.cookie) ?? [])[1]
      if (process.env.TRACE) {
        log('open', who, 'on', site.i)
        front.on('close', (c) => log('close', who, 'on', site.i, c))
      }
      front.site = site
      front.who = /ronda=([^;]+)/.exec(req.headers.cookie)?.[1] === friendCookie ? 'friend' : ''
      back.off('message', hold)
      pipe(back, front)
      for (const raw of early) back.emit('message', raw, false)
      pipe(front, back)
      const timer = setTimeout(() => {
        if (front.readyState !== WebSocket.OPEN) return
        cuts++
        front.terminate()
        back.terminate()
      }, limit)
      front.on('close', () => (clearTimeout(timer), back.terminate()))
      back.on('close', (code) => front.close(code >= 4000 ? code : 1000))
    }),
  )
})
edge.listen(0, '127.0.0.1')
await once(edge, 'listening')
const base = 'http://127.0.0.1:' + edge.address().port

// The profiles stay between runs, so that only the first run has to compile every shader.
const open = (n) => {
  const view = { viewport: { width: 900, height: 560 } },
    profile = resolve('.tmp/drops-profile-' + n)
  return chromium
    .launchPersistentContext(profile, { ...view, channel: 'chrome', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] })
    .catch(() => chromium.launchPersistentContext(profile, { ...view, args: ['--enable-unsafe-swiftshader'] }))
}
const browsers = await Promise.all([open(0), open(1)])
const errors = []
try {
  const [host, friend] = await Promise.all(
    browsers.map(async (browser) => {
      await browser.clearCookies()
      const page = await browser.newPage()
      page.setDefaultTimeout(30_000)
      await page.addInitScript(() => localStorage.setItem('ronda-quality', 'low'))
      page.on('pageerror', (e) => errors.push(e.message))
      await page.goto(base)
      return page
    }),
  )
  const button = (p, name) => p.getByRole('button', { name, exact: true })
  await host.getByRole('navigation').getByRole('button', { name: 'Party' }).click()
  await button(host, 'Create party').click()
  const code = await host.getByTestId('invite-code').innerText()
  await friend.goto(base + '/#/join/' + code)
  await button(friend, 'Join').click()
  await host.locator('.roster li').nth(1).waitFor()
  await host.locator('[data-pick="galaxykeepers"]').click()
  await button(host, 'Start game').click()
  const relay = button(friend, 'Use relay')
  await relay.click({ timeout: 8000 }).catch(() => {})
  for (const p of [host, friend]) {
    await p.locator('.gk-card.is-on').waitFor()
    await p.getByRole('button', { name: /Join the crew/ }).click()
  }
  for (const p of [host, friend]) await p.locator('.gk-arm', { hasText: 'Unarmed' }).waitFor({ state: 'attached' })
  log('both in the match, party', code)
  friendCookie = (await friend.context().cookies()).find((c) => c.name === 'ronda').value

  // Everything a player would notice, sampled in the page.
  for (const p of [host, friend])
    await p.evaluate(() => {
      // `frozen` is this test computer being too slow to draw, which has nothing to do with the connection.
      const w = (window.__watch = { overlay: 0, longest: 0, frames: 0, frozen: 0 })
      let beat = performance.now(),
        last = performance.now(),
        view = window.__gk.v
      setInterval(() => {
        const now = performance.now()
        if (now - beat > 400) {
          w.frozen = Math.max(w.frozen, now - beat)
          last += now - beat
        }
        beat = now
        if (/Reconnecting|Waiting for the host/.test(document.body.innerText)) w.overlay += 50
        if (window.__gk?.v !== view) {
          view = window.__gk?.v
          w.longest = Math.max(w.longest, now - last)
          w.frames++
          last = now
        }
      }, 50)
    })
  const light = async () => {
    const id = await friend.evaluate(() => window.__gk.me.id)
    const read = () => host.evaluate((id) => window.__gk.v.crew.find((c) => c.id === id)?.light, id)
    const was = await read(),
      from = Date.now()
    assert.notEqual(was, undefined, 'The friend is gone from the match')
    await friend.keyboard.press('f')
    for (let i = 0; i < 60; i++) {
      if ((await read()) === !was) return log('friend’s action reached the host in', Date.now() - from, 'ms')
      await sleep(100)
    }
    for (const s of instances)
      log('instance', s.i, JSON.stringify([...s.hub.rooms.values()].map((r) => ({ rev: r.rev, match: r.current?.matchId.slice(0, 4), members: r.members.map((m) => m.slice(0, 4) + (s.hub.online.has(m) ? '+' : '-')) }))))
    for (const p of [host, friend]) log(await p.evaluate(() => ({ route: document.querySelector('[data-testid=peer-route]')?.textContent, toast: document.querySelector('.toast')?.textContent, watch: window.__watch, me: window.__gk?.me.id.slice(0, 4), crew: window.__gk?.v.crew.map((c) => c.id.slice(0, 4) + c.light) })))
    throw Error('The host never saw what the friend did')
  }
  // A new browser profile compiles every shader first and stands still meanwhile. Measure after that.
  for (let calm = 0, n = 0; calm < 8 && n < 45; n++) {
    await sleep(500)
    const froze = await Promise.all(
      [host, friend].map((p) => p.evaluate(() => [window.__watch.frozen, (window.__watch.frozen = 0)][0])),
    )
    calm = froze.some(Boolean) ? 0 : calm + 1
  }
  await light()
  for (const p of [host, friend]) await p.evaluate(() => (window.__watch.longest = window.__watch.overlay = 0))
  log('warmed up')
  scatter = true
  const until = Date.now() + 26_000
  while (Date.now() < until) {
    await sleep(5000)
    await light()
  }
  log('26 s of random instances:', opened, 'connections,', cuts, 'hard cuts')
  const calm = await Promise.all([host, friend].map((p) => p.evaluate(() => ({ ...window.__watch }))))
  log('longest wait for an update:', calm.map((c) => Math.round(c.longest) + ' ms').join(' / '), '· overlay', calm.map((c) => c.overlay + ' ms').join(' / '), '· page itself froze', calm.map((c) => Math.round(c.frozen) + ' ms').join(' / '))

  // Only the friend loses the connection, and may come back on the instance where nobody is.
  for (const s of sockets.clients) if (s.who === 'friend') s.terminate()
  const cut = Date.now()
  await friend.evaluate(async () => {
    for (let fresh = 0, view = window.__gk.v, n = 0; fresh < 10 && n < 400; n++) {
      await new Promise((r) => setTimeout(r, 50))
      if (window.__gk.v !== view) fresh++
      view = window.__gk.v
    }
  })
  log('friend alone was cut, playing again after', Date.now() - cut, 'ms')
  await light()

  // The instance with the match disappears with everything in its memory.
  const doomed = [...sockets.clients].find((s) => s.readyState === WebSocket.OPEN).site
  doomed.alive = false
  for (const s of sockets.clients) if (s.site === doomed) s.terminate()
  const died = Date.now()
  log('instance', doomed.i, 'died')
  await light()
  log('playing again after', Date.now() - died, 'ms')
  await sleep(3000)
  await light()
  const after = await Promise.all([host, friend].map((p) => p.evaluate(() => ({ ...window.__watch }))))
  log('overlay in total', after.map((c) => c.overlay + ' ms').join(' / '))
  await button(host, 'Leave').click()
  await button(host, 'Back to the party with everyone').click()
  for (const p of [host, friend]) {
    assert.equal(await p.getByTestId('invite-code').innerText(), code)
    await p.locator('.roster li').nth(1).waitFor()
  }
  assert.deepEqual(errors, [])
  for (const c of calm) assert.ok(c.longest < 3000, 'A gap of ' + Math.round(c.longest) + ' ms')
  log('Passed. Same party, same code', code)
} finally {
  if (errors.length) console.log('page errors', errors.slice(0, 5))
  await Promise.all(browsers.map((b) => b.close()))
  edge.close()
  edge.closeAllConnections()
  setTimeout(() => process.exit(process.exitCode), 500)
}
