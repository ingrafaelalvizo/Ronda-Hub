// Local UI exercise. Uses in-process game servers with public props; no credentials or live users.
import { chromium, expect } from '@playwright/test'
import { createServer } from 'vite'
import { mkdir } from 'node:fs/promises'
import { make } from './testkit.ts'
import { example } from './postal.mjs'
import sharp from 'sharp'
const server = await createServer({
  configFile: false,
  esbuild: { jsx: 'automatic' },
  appType: 'custom',
  cacheDir: 'node_modules/.vite-arts-check',
  server: { host: '127.0.0.1', port: 4547, watch: null, hmr: false },
  plugins: [
    {
      name: 'arts-entry',
      resolveId(id) {
        if (id === '/games/arts/__test-entry.js') return id
      },
      load(id) {
        if (id === '/games/arts/__test-entry.js') return entryCode
      },
    },
  ],
  optimizeDeps: {
    noDiscovery: true,
    include: ['react', 'react-dom/client', 'lucide-react', 'react/jsx-runtime', 'react/jsx-dev-runtime'],
  },
})
const requested = process.argv.slice(2)
const ids = ['tinta', 'cabina'].filter((id) => !requested.length || requested.includes(id))
server.middlewares.use('/preview', (_, res) => {
  res.setHeader('Content-Type', 'text/html')
  res.end(`<html><head><meta charset="utf-8"><link rel="icon" href="data:,"></head><body><div id="root" style="height:100vh"></div>
 <script type="module" src="/games/arts/__test-entry.js"></script></body></html>`)
})
const entryCode = `import React from 'react'
import {createRoot} from 'react-dom/client'
import '@fontsource-variable/outfit'
import '/apps/web/style.css'
const node=createRoot(document.getElementById('root'))
const key=location.hash.slice(1)
const Client=(await import(/* @vite-ignore */ '/games/'+key+'/client.tsx')).default
const callbacks=new Set()
const subscribe=f=>{callbacks.add(f);return()=>callbacks.delete(f)}
const start=performance.now()
const now=()=>performance.now()-start+10000
const send=async data=>{
 const r=await window.action(data)
 update(r.view)
 for(const e of r.events)callbacks.forEach(cb=>cb(e.data))
}
const update=state=>node.render(React.createElement(Client,{...window.initial,matchId:'m1',state,now,subscribe,send,notify:console.info,volume:.2,paused:false,reducedMotion:false}))
update(window.initial.state)`
const args = ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream']
let browser
const folder = 'tmp/arts/'
const publish = process.env.ARTS_COVERS === '1'
async function cover(page, id, selector) {
  if (process.env.ARTS_PREVIEWS === '1') {
    await sharp(await page.screenshot())
      .resize({ width: 1440 })
      .jpeg({ quality: 91 })
      .toFile('apps/web/public/' + id + '.jpg')
    return
  }
  const dir = publish ? 'apps/web/public/covers/' : folder
  await mkdir(dir, { recursive: true })
  await sharp(await page.screenshot())
    .resize({ width: 1440 })
    .jpeg({ quality: 90 })
    .toFile(dir + (publish ? '../' : '') + id + '.jpg')
  if (id === 'cabina') await page.getByLabel('Show captions').uncheck()
  const frame = await page.locator(selector).screenshot()
  const art = sharp(frame)
  const { width, height } = await art.metadata()
  if (id === 'tinta') art.extract({ left: 1, top: 9, width: width - 2, height: height - 16 })
  await art
    .resize(930, 600, { position: 'centre' })
    .webp({ quality: 91 })
    .toFile(dir + id + '.webp')
  if (id === 'cabina') await page.getByLabel('Show captions').check()
}
try {
  await mkdir(folder, { recursive: true })
  await server.listen()
  browser = await chromium.launch({ channel: 'chrome', args }).catch(() => chromium.launch({ args }))
  for (const id of ids) {
    const conf = (await import('../' + id + '/manifest.ts')).default
    const factory = (await import('../' + id + '/server.ts')).default
    for (const count of id === 'tinta' ? [3, 2] : [1]) {
      const opts = conf.defaults
      const game = make(factory, count, opts)
      if (id === 'tinta' && count === 3) {
        game.ids.forEach((uid, i) =>
          game.go(i, {
            type: 'send',
            round: 0,
            text: i === 2 ? 'A cat delivers pizza on the moon.' : 'The cloud fell asleep.',
          }),
        )
        game.go(0, { type: 'draft', round: 1, strokes: example() })
        if (game.view().task.draft?.strokes?.length !== example().length) throw Error('Draft rejected')
      }
      const page = await browser.newPage({ viewport: { width: 1280, height: 668 }, deviceScaleFactor: 1.6 })
      page.setDefaultTimeout(9500)
      page.on('console', (e) => {
        if (e.type() === 'error') console.log(e.text().slice(0, 500))
      })
      page.on('pageerror', (e) => console.log('ERROR', e.message))
      const players = game.ctx.players()
      await page.addInitScript((initial) => (window.initial = initial), {
        state: game.view(),
        options: opts,
        players,
        me: players[0],
      })
      await page.exposeFunction('action', (data) => {
        game.go(0, data)
        return { view: game.view(), events: game.events.splice(0) }
      })
      await page.goto(server.resolvedUrls.local[0] + 'preview#' + id)
      await page.locator('#root>section').waitFor()
      await page.evaluate(() => document.fonts.ready)
      const button = (name) => page.getByRole('button', { name, exact: true })
      if (id === 'tinta' && count === 2) {
        await button('Ink 4').click()
        const box = await page.locator('.ti-page canvas').boundingBox()
        const point = async (x, y) =>
          page.mouse.move(box.x + x * box.width, box.y + y * box.height, { steps: 3 })
        await point(0.3, 0.6)
        await page.mouse.down()
        for (let i = 0; i < 100; i++) {
          const a = i / 8,
            r = 0.18 + 0.08 * Math.cos(i * 0.4)
          await point(0.5 + r * Math.cos(a), 0.5 + r * Math.sin(a))
        }
        await page.mouse.up()
        await button('Undo').click()
        await button('Redo').click()
        await expect(button('Send page')).toBeEnabled()
      }
      const check = async (suffix) => {
        await page.waitForTimeout(260)
        console.log(
          id,
          count,
          suffix,
          await page
            .locator('#root>section')
            .evaluate((e) => [e.clientHeight, e.scrollHeight, e.clientWidth, e.scrollWidth]),
        )
        await page.screenshot({ path: folder + id + count + suffix + '.png' })
      }
      await check('')
      if (id === 'tinta' && count === 3) await cover(page, id, '.ti-page')
      if (id === 'cabina') await cover(page, id, '.cb-screen')
      if (id === 'cabina') {
        await button('Record 3 seconds').click()
        await button('Share with room').click()
        await expect(button('Withdraw audio')).toBeVisible()
        await check('-take')
      }
      await page.close()
    }
  }
} finally {
  await browser?.close()
  await server.close()
}
