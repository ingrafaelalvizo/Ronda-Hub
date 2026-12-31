// Fast playtest bench. Runs one game on an isolated hub with real browsers and WebSockets.
//
//   node --import tsx tests/lab.mjs <game> [--players 2] [--opts '{"mode":"coop"}'] [--script file.mjs]
//        [--out .tmp/lab/<game>] [--size 1366x768] [--secs 4] [--quality high] [--limit 75]
//
// A script exports `default async (t) => {}` and gets the helpers built in `bench` below:
//   t.shot('name', i)     screenshot of player i (JPEG in --out)
//   t.hold(['KeyW'], ms)  hold keys for ms. t.tap('KeyE') presses once
//   t.click(x, y)         mouse click in page pixels. t.drag([x1,y1],[x2,y2],ms)
//   t.view(i)             authoritative snapshot for player i, t.send(data, i) sends a game action
//   t.warp(seconds)       run the simulation faster than real time without rendering
//   t.fps(ms, i)          average, p95 and worst frame time while playing
//   t.api                 the live GameServer
// It exits with code 1 when a page or the server throws.
import { chromium } from '@playwright/test'
import { PGlite } from '@electric-sql/pglite'
import { mkdir, open, rm, stat } from 'node:fs/promises'
import { once } from 'node:events'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { parseArgs } from 'node:util'
import { createServer } from 'vite'
import { Store } from '../apps/server/store.ts'
import { service } from '../apps/server/service.ts'
import { getGame } from '../packages/contracts/catalog.ts'

const { values: arg, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    players: { type: 'string', default: '1' },
    opts: { type: 'string', default: '{}' },
    script: { type: 'string' },
    out: { type: 'string' },
    size: { type: 'string', default: '1366x768' },
    secs: { type: 'string', default: '4' },
    quality: { type: 'string', default: 'high' },
    limit: { type: 'string', default: '75' },
    uncapped: { type: 'boolean', default: false }, // ignore vsync to expose the real frame cost
  },
})
const id = positionals[0]
const game = getGame(id)
if (!game) throw Error('Unknown game ' + id)
const out = resolve(arg.out || '.tmp/lab/' + id)
const [width, height] = arg.size.split('x').map(Number)
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
await mkdir(out, { recursive: true })
await mkdir('.tmp/lab/slots', { recursive: true })

// Two benches may render at once. More would distort timings and starve the desktop.
let slot
for (const start = Date.now(); !slot; ) {
  for (const n of [0, 1]) {
    const path = '.tmp/lab/slots/' + n
    const old = await stat(path).catch(() => undefined)
    if (old && Date.now() - old.mtimeMs > 180_000) await rm(path, { force: true })
    const file = await open(path, 'wx').catch(() => undefined)
    if (file) {
      await file.close()
      slot = path
      break
    }
  }
  if (!slot) {
    if (Date.now() - start > 240_000) throw Error('No free bench slot.')
    await sleep(500)
  }
}
const began = Date.now(),
  laps = []
const lap = (name) => laps.push(name + ' ' + ((Date.now() - began) / 1000).toFixed(1))
const errors = []
let store, stop, vite, browser, watchdog
async function close() {
  clearTimeout(watchdog)
  await browser?.close().catch(() => {})
  await vite?.close().catch(() => {})
  await stop?.().catch(() => {})
  await rm(slot, { force: true })
  if (store) await rm(store.dir, { recursive: true, force: true }).catch(() => {})
}
watchdog = setTimeout(async () => {
  console.error('Bench stopped after ' + arg.limit + ' s.')
  await close()
  process.exit(2)
}, +arg.limit * 1000)
try {
  store = new Store('.tmp/lab/db-' + process.pid, new PGlite('memory://'))
  await store.init()
  const running = service(store)
  stop = running.stop
  const { server, hub } = running
  lap('db')
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const target = 'http://127.0.0.1:' + server.address().port
  vite = await createServer({
    logLevel: 'error',
    cacheDir: resolve('.tmp/lab/vite'),
    // Listing everything up front keeps the shared cache stable while several benches run.
    optimizeDeps: {
      include: [
        'react',
        'react-dom/client',
        'react/jsx-runtime',
        'react/jsx-dev-runtime',
        'three',
        'three/examples/jsm/utils/BufferGeometryUtils.js',
        'lucide-react',
        'zod',
      ],
    },
    server: {
      host: '127.0.0.1',
      port: 20000 + (process.pid % 20000),
      hmr: false,
      watch: null,
      proxy: { '/api': { target }, '/ws': { target: target.replace('http', 'ws'), ws: true } },
    },
  })
  await vite.listen()
  const url = vite.resolvedUrls.local[0]
  lap('vite')
  browser = await chromium.launch({
    channel: 'chrome',
    args: [
      ...(arg.uncapped ? ['--disable-gpu-vsync', '--disable-frame-rate-limit'] : []),
      '--use-angle=d3d11',
      '--enable-gpu',
      '--ignore-gpu-blocklist',
      '--autoplay-policy=no-user-gesture-required',
      '--use-fake-device-for-media-stream',
      '--use-fake-ui-for-media-stream',
    ],
  })
  lap('chrome')
  const names = ['Neko', 'Milo', 'Juno', 'Pixel', 'Bruno', 'Suki', 'Otto', 'Luna']
  const pages = [],
    ids = []
  for (let i = 0; i < +arg.players; i++) {
    const context = await browser.newContext({ viewport: { width, height } })
    await context.addInitScript((q) => localStorage.setItem('ronda-quality', q), arg.quality)
    const page = await context.newPage()
    const note = (kind, text) => {
      if (errors.length < 12) errors.push(`[${names[i]}] ${kind} ${text}`)
    }
    page.on('pageerror', (e) => note('error', e.stack?.slice(0, 900) || String(e)))
    page.on('console', (m) => {
      if (m.type() === 'error' && !/favicon|404/.test(m.text())) note('console', m.text().slice(0, 600))
    })
    await context.request.post(url + 'api/guest', {
      data: { name: names[i], avatar: i % 8 },
      headers: { origin: new URL(url).origin },
    })
    const { me } = await (await context.request.get(url + 'api/me')).json()
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60_000 })
    await page.locator('.home').waitFor()
    pages.push(page)
    ids.push(me.id)
  }
  lap('home')
  const options = { ...game.defaults, ...JSON.parse(arg.opts) }
  hub.action(ids[0], { type: 'create', game: id, options, privacy: 'private' })
  const room = [...hub.rooms.values()].find((r) => r.owner === ids[0])
  for (const uid of ids.slice(1)) hub.action(uid, { type: 'join', code: room.code })
  hub.action(ids[0], { type: 'start' })
  const mark = room.current?.matchId
  if (!mark) throw Error('The match did not start.')
  for (const p of pages) await p.locator('.active > :nth-child(2):not(.loading)').waitFor({ timeout: 45_000 })
  await sleep(700)
  const errs = () => hub.metrics.gameErrors
  const bench = {
    pages,
    ids,
    page: pages[0],
    hub,
    room,
    out,
    sleep,
    get api() {
      return room.current?.api
    },
    view: (i = 0) => structuredClone(room.current?.api.view(ids[i])),
    send: (data, i = 0) => hub.play(ids[i], room.current.matchId, data),
    async shot(name, i = 0) {
      const path = resolve(out, name + '.jpg')
      await pages[i].screenshot({ path, quality: 88, type: 'jpeg' })
      console.log('shot ' + path)
      return path
    },
    async hold(keys, ms, i = 0) {
      const list = [keys].flat()
      for (const k of list) await pages[i].keyboard.down(k)
      await sleep(ms)
      for (const k of list) await pages[i].keyboard.up(k)
    },
    tap: (key, i = 0) => pages[i].keyboard.press(key, { delay: 45 }),
    click: (x, y, i = 0, options) => pages[i].mouse.click(x, y, options),
    async drag(from, to, ms = 300, i = 0) {
      const m = pages[i].mouse
      await m.move(...from)
      await m.down()
      const steps = Math.max(3, Math.round(ms / 16))
      for (let n = 1; n <= steps; n++) {
        await m.move(from[0] + ((to[0] - from[0]) * n) / steps, from[1] + ((to[1] - from[1]) * n) / steps)
        await sleep(ms / steps)
      }
      await m.up()
    },
    warp(seconds) {
      for (let n = 0; n < seconds * 60 && room.current; n++) room.current.api.tick?.(1 / 60)
      hub.flush()
    },
    fps: (ms = 2500, i = 0) =>
      pages[i].evaluate(
        (ms) =>
          new Promise((done) => {
            const list = []
            let last = performance.now()
            const end = last + ms
            const loop = (t) => {
              list.push(t - last)
              last = t
              if (t < end) requestAnimationFrame(loop)
              else {
                const s = list.slice(1).sort((a, b) => a - b)
                const avg = s.reduce((a, b) => a + b, 0) / s.length
                done({
                  fps: Math.round(1000 / avg),
                  p95: +s[Math.floor(s.length * 0.95)].toFixed(1),
                  worst: +s.at(-1).toFixed(1),
                  ...(window.__stats ? { gl: window.__stats() } : {}),
                })
              }
            }
            requestAnimationFrame(loop)
          }),
        ms,
      ),
  }
  lap('game')
  console.log('ready · ' + laps.join(' · ') + ' s')
  if (arg.script) await (await import(pathToFileURL(resolve(arg.script)).href)).default(bench)
  else {
    await sleep(+arg.secs * 1000)
    for (let i = 0; i < pages.length; i++) await bench.shot('p' + i, i)
    console.log('frames', JSON.stringify(await bench.fps(1500)))
  }
  if (errs()) errors.push('[server] ' + errs() + ' game errors')
} catch (e) {
  errors.push('[bench] ' + (e.stack || e))
} finally {
  await close()
}
console.log('done in ' + ((Date.now() - began) / 1000).toFixed(1) + ' s')
if (errors.length) {
  console.error(errors.join('\n'))
  process.exit(1)
}
process.exit(0)
