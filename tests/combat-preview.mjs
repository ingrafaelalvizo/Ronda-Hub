// Local-only review with real client, game input, audio and match simulation.
import { createServer } from 'vite'
import { chromium } from '@playwright/test'
import { resolve } from 'node:path'
import { mkdir } from 'node:fs/promises'
import sharp from 'sharp'
const id = process.argv[2]
if (!['distrito', 'cielo'].includes(id)) throw Error('Expected distrito or cielo')
const out = 'docs/art/combat/',
  prefix = out + id + '-'
await mkdir(out, { recursive: true })
const entry = resolve('games', id, 'development-preview.js').replaceAll('\\', '/')
const mod = '/@fs/' + resolve('games', id).replaceAll('\\', '/')
const source = `
import React from 'react'
import {createRoot} from 'react-dom/client'
import Game from '${mod}/client.tsx'
import create from '${mod}/server.ts'
import '@fontsource-variable/space-grotesk'
const root=createRoot(document.body)
const arena=location.search.slice(1)
const me={id:'a',name:'Morgan',avatar:1,handle:'morgan'}
const options={arena,mode:'practice'}
let listeners=[],dirty=true
const sim=create({now:Date.now,options,emit:(e,id)=>{if(!id||id==='a')listeners.forEach(f=>f(e))},changed:()=>dirty=true,finish:()=>{}})
sim.join(me)
window.sim=sim
window.current=()=>sim.view('a')
const props={me,players:[me],options,volume:.2,now:Date.now,ping:0,matchId:'practice',send:o=>sim.action('a',o),subscribe:f=>{listeners.push(f);return ()=>listeners=listeners.filter(k=>k!==f)}}
const render=()=>root.render(React.createElement(Game,{...props,state:structuredClone(window.current())}))
render()
setInterval(()=>{sim.tick(1/60);if(dirty)render();dirty=false},1000/60)
`
const vite = await createServer({
  server: { host: '127.0.0.1', port: 5367, hmr: false, watch: null },
  plugins: [
    {
      name: 'combat-proof',
      resolveId(id) {
        if (id === '/preview.js') return entry
      },
      load(id) {
        if (id === entry) return source
      },
      configureServer(server) {
        server.middlewares.use((req, res, next) => {
          if (!req.url.startsWith('/?')) return next()
          res.setHeader('Content-Type', 'text/html')
          server
            .transformIndexHtml(
              '/',
              '<html><link rel="icon" href="data:,"><meta charset="utf-8"><style>body{margin:0;color:white;font:600 15px "Space Grotesk Variable";height:100vh}*{box-sizing:border-box}body>div{width:100%;height:100%}</style><body><script type=module src="/preview.js"></script></body></html>',
            )
            .then((s) => res.end(s))
        })
      },
    },
  ],
})
await vite.listen()
const browser = await chromium.launch({ channel: 'chrome', headless: true })
try {
  const p = await browser.newPage({ viewport: { width: 1366, height: 716 } })
  p.on('console', (m) => {
    if (m.type() === 'error') console.log(m.text().slice(-1200))
  })
  p.on('pageerror', (e) => console.log(e.stack))
  const wait = (n) => p.waitForTimeout(n)
  const key = (k) => p.keyboard.press(k)
  const snap = async (name) => {
    const coverOnly = process.argv.includes('--cover-only')
    if (!coverOnly) await p.screenshot({ path: prefix + name + '.jpg', quality: 94 })
    console.log(name, (await p.locator('.arc').innerText()).slice(0, 95))
    if (process.argv.includes('--' + name)) {
      const image = await p.screenshot({
        style: '.arc * { visibility:hidden !important } .arc canvas { visibility:visible !important }',
      })
      await sharp(image)
        .resize(704, 464, { fit: 'cover' })
        .webp({ quality: 92 })
        .toFile('apps/web/public/covers/' + id + '.webp')
      if (!coverOnly)
        await sharp(prefix + name + '.jpg')
          .jpeg({ quality: 90 })
          .toFile('apps/web/public/' + id + '.jpg')
    }
  }
  await p.goto(vite.resolvedUrls.local[0] + '?' + (process.argv[3] || (id === 'distrito' ? 'port' : 'lagoon')))
  await p.locator('canvas').first().waitFor({ timeout: 16000 })
  await wait(1000)
  await snap('start')
  if (id === 'distrito') {
    await key('1')
    await p.keyboard.down('w')
    await wait(560)
    await p.keyboard.down('Control')
    await wait(144)
    await snap('slide')
    await p.keyboard.up('Control')
    await p.keyboard.down('Space')
    await wait(410)
    await p.keyboard.up('Space')
    await p.keyboard.down('f')
    await wait(118)
    await snap('jump')
    await p.keyboard.up('f')
    await p.keyboard.up('w')
    await p.keyboard.down('e')
    await wait(197)
    await snap('hook')
    await p.keyboard.up('e')
    await key('g')
    await wait(1150)
    await snap('street')
    await p.evaluate(() =>
      Object.assign(window.current().a[0], {
        x: 31,
        z: 8,
        y: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        hp: 100,
        respawn: 0,
        protect: 50,
      }),
    )
    await wait(520)
    await snap('atrium')
    await p.keyboard.down('Space')
    await wait(530)
    await p.keyboard.up('Space')
    await snap('breach')
    console.log('broken', await p.evaluate(() => window.current().broken))
  } else {
    await key('1')
    await p.keyboard.down('Shift')
    await wait(615)
    await snap('boost')
    await p.keyboard.down('ArrowLeft')
    await wait(380)
    await snap('turn')
    await p.keyboard.up('ArrowLeft')
    await p.keyboard.up('Shift')
    await key('v')
    await wait(440)
    await snap('cockpit')
  }
} finally {
  await browser.close()
  await vite.close()
}
