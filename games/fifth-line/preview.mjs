// Development art harness. Run with node games/fifth-line/preview.mjs.
import { strict as assert } from 'node:assert'
import { createServer } from 'vite'
import { chromium } from '@playwright/test'
import { resolve } from 'node:path'
import { mkdir, writeFile } from 'node:fs/promises'
import { cpus } from 'node:os'
const assets = 'docs/art/fifth-line'
await mkdir(assets, { recursive: true })
const path = '/@fs/' + resolve('games/fifth-line').replaceAll('\\', '/')
const entry = resolve('games/fifth-line/preview.js').replaceAll('\\', '/')
const moduleBody = `
import React from 'react'
import {createRoot} from 'react-dom/client'
import Game from '${path}/client.tsx'
import { Match } from '${path}/server.ts'
import '@fontsource-variable/outfit'
const me={id:'a',name:'Cruce',avatar:0,handle:'cruce'}
const options={arena:location.search.slice(1)||'patio',duration:3,mode:'practice'}
let listeners=[]
const emit=msg=>listeners.forEach(f=>f(structuredClone(msg)))
const match=new Match({now:Date.now,options,emit,finish:()=>{}})
match.join(me)
window.sim=match
const props={me,players:[me],options,matchId:'demo',send:action=>match.action('a',action),volume:.3,ping:0,
  now:Date.now,state:structuredClone(match.view()),notify:console.log,subscribe:f=>{listeners.push(f);return ()=>listeners=listeners.filter(l=>l!==f)}}
setInterval(()=>match.tick(1/60),1000/60)
createRoot(document.body).render(React.createElement(Game,props))
`
const vite = await createServer({
  server: { hmr: false, watch: null, host: '127.0.0.1', port: 5327 },
  plugins: [
    {
      name: 'test-frame',
      resolveId(id) {
        if (id === '/preview.js') return entry
      },
      load(id) {
        if (id === entry) return moduleBody
      },
      configureServer(server) {
        server.middlewares.use((req, res, next) => {
          if (!req.url.startsWith('/?')) return next()
          res.setHeader('Content-Type', 'text/html')
          server
            .transformIndexHtml(
              '/',
              '<html><head><link rel="icon" href="data:,"/></head><body style="margin:0;height:100vh"><script type="module" src="/preview.js"></script></body></html>',
            )
            .then((s) => res.end(s))
        })
      },
    },
  ],
})
await vite.listen()
const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--enable-unsafe-swiftshader'],
})
try {
  const page = await browser.newPage({ viewport: { width: 1366, height: 720 } })
  page.on('response', (r) => {
    if (r.status() === 404) console.log('Missing URL', r.url())
  })
  page.on('pageerror', (e) => console.log(e.message))
  page.on('console', (e) => console.log(e.text().slice(0, 500)))
  if (process.argv.includes('--flight')) {
    await page.goto(vite.resolvedUrls.local[0] + '?patio')
    const photo = async (name) =>
      page.screenshot({
        path: assets + (process.argv.includes('--verify') ? '/proof-' : '/flight-') + name + '.jpg',
        quality: 94,
      })
    await page.getByText('Click to play').waitFor({ timeout: 17000 })
    await page.waitForTimeout(470)
    await photo('lobby')
    await page.getByText('Click to play').click()
    const orient = (yaw, pitch) =>
      page.evaluate(
        ([yaw, pitch]) => {
          const p = window.sim.actors.get('a')
          window.dispatchEvent(
            new MouseEvent('mousemove', {
              movementX: Math.round((p.yaw - yaw) / 0.0021),
              movementY: Math.round((p.pitch - pitch) / 0.0021),
            }),
          )
        },
        [yaw, pitch],
      )
    await page.waitForTimeout(1100)
    for (let j = 0; j < 3; j++) {
      if (j) {
        await page.waitForTimeout(395)
        await page.keyboard.press('f')
        await page.waitForFunction(
          () => {
            const a = window.sim.actors.get('a')
            return !a.needsBolt && a.readyAt <= Date.now()
          },
          null,
          { timeout: 2400 },
        )
      }
      const idx = [0, 1, 0][j]
      // Dispatch aim and trigger in one browser turn. A separate host round
      // trip can otherwise move a running target beyond the 57 cm hitbox.
      await page.evaluate((idx) => {
        const id = 'kite-' + idx,
          t = Date.now() - 90,
          history = window.sim.history
        const index = history.findIndex((h) => h.at >= t)
        const b = history[index],
          a = history[index - 1]
        const q = a.poses.get(id).p,
          r = b.poses.get(id).p
        const x = q.x + ((r.x - q.x) * (t - a.at)) / (b.at - a.at)
        const yaw = Math.atan2(-x, 23 - q.z),
          pitch = Math.atan2(q.y - 5.96, Math.hypot(x, 23 - q.z))
        const p = window.sim.actors.get('a')
        window.dispatchEvent(
          new MouseEvent('mousemove', {
            movementX: Math.round((p.yaw - yaw) / 0.0021),
            movementY: Math.round((p.pitch - pitch) / 0.0021),
          }),
        )
        document.querySelector('canvas').dispatchEvent(new MouseEvent('mousedown', { button: 0 }))
        window.dispatchEvent(new MouseEvent('mouseup', { button: 0 }))
      }, idx)
      await page.waitForFunction((n) => window.sim.actors.get('a').kills >= n, j + 1, { timeout: 1800 })
      await page.waitForTimeout(147)
      await photo('kill' + (j + 1))
      console.log('Hit', await page.locator('.qc-kill').innerText())
      await page.waitForTimeout(163)
    }
    await page.keyboard.press('f')
    await page.waitForTimeout(470)
    await orient(0.785, 0.884)
    await page.waitForTimeout(130)
    await page.keyboard.down('e')
    await page.waitForTimeout(100)
    await orient(-0.785, 0.41)
    await page.keyboard.down('c')
    await page.waitForTimeout(100)
    await orient(-0.26, -0.1)
    await page.keyboard.down('Shift')
    await page.waitForTimeout(142)
    const present = () =>
      page.evaluate(() => {
        const { p, vel, anchor, anchor2, charge, boosting } = window.sim.actors.get('a')
        return { p, vel, anchor, anchor2, charge, boosting }
      })
    const active = await present()
    console.log('Twin winches', active)
    await photo('cables')
    assert(active.anchor && active.anchor2 && active.boosting && active.charge < 1)
    await page.keyboard.up('e')
    await page.waitForTimeout(140)
    const single = await present()
    console.log('Right winch', single)
    assert(!single.anchor && single.anchor2)
    await page.keyboard.up('c')
    await page.waitForTimeout(148)
    await photo('boost')
    await page.keyboard.up('Shift')
    await page.waitForTimeout(390)
    await photo('district')
    console.log('Release', await present())
    await page.keyboard.press('t')
    await page.locator('.qc-gate').waitFor({ timeout: 2000 })
    await photo('circuit')
    await page.keyboard.down('w')
    await page.keyboard.down('Space')
    await page.keyboard.down('Shift')
    await page.waitForFunction(() => window.sim.actors.get('a').trial?.gate > 0, null, { timeout: 2000 })
    await page.waitForTimeout(90)
    await photo('gate')
    await page.keyboard.up('Shift')
    await page.keyboard.up('Space')
    await page.keyboard.up('w')
    await page.keyboard.press('t')
    await page.waitForFunction(() => window.sim.actors.get('a').trial?.gate === 0, null, { timeout: 1500 })
    await page.keyboard.press('x')
    await page.waitForFunction(() => !window.sim.actors.get('a').trial, null, { timeout: 1500 })
    await page.evaluate(() => (window.sim.end = Date.now() + 380))
    await page.waitForTimeout(3420)
    await photo('replay')
    await page.waitForTimeout(235)
    await photo('replay-hit')
    assert.equal(await page.locator('.qc-replay').count(), 1)
  } else if (process.argv.includes('--cap')) {
    await page.setViewportSize({ width: 1920, height: 1080 })
    // Count browser animation frames that actually draw the scene. Three also
    // clears the color buffer when applying a scene background in the same frame.
    await page.addInitScript(() => {
      window.draws = []
      const proto = WebGL2RenderingContext.prototype,
        clear = proto.clear
      proto.clear = function (mask) {
        const frame = document.timeline.currentTime
        if (mask & this.COLOR_BUFFER_BIT && frame !== window.draws.at(-1)) window.draws.push(frame)
        return clear.call(this, mask)
      }
    })
    await page.goto(vite.resolvedUrls.local[0] + '?patio')
    const play = page.getByText('Click to play')
    const settings = page.getByRole('button', { name: 'Controls and settings' })
    const close = page.getByRole('button', { name: 'Close settings' })
    const cap = page.getByLabel('Cap at 30 FPS')
    await settings.click({ timeout: 18000 })
    assert.equal(await cap.isChecked(), false)
    await close.click()
    async function sample(ms) {
      await play.click()
      await page.waitForTimeout(400)
      return page.evaluate(async (duration) => {
        const actor = window.sim.actors.get('a')
        const seq = actor.seq
        const tick = window.sim.step
        const start = performance.now()
        window.draws = []
        while (performance.now() - start < duration) {
          await new Promise((resolve) => requestAnimationFrame(resolve))
          const pan = Math.round(4 * Math.sin((performance.now() - start) / 500))
          window.dispatchEvent(new MouseEvent('mousemove', { movementX: pan }))
        }
        const elapsed = (performance.now() - start) / 1000
        const a = window.draws
        const d = a
          .slice(1)
          .map((t, i) => t - a[i])
          .sort((x, y) => x - y)
        const round = (x) => Number(x.toFixed(2))
        return {
          frames: a.length,
          seconds: round(elapsed),
          fps: round(a.length / elapsed),
          p50: round(d[Math.floor(d.length * 0.5)]),
          p95: round(d[Math.floor(d.length * 0.95)]),
          inputsPerSecond: round((actor.seq - seq) / elapsed),
          simulationFramesPerSecond: round((window.sim.step - tick) / elapsed),
        }
      }, ms)
    }
    const initial = await sample(36000)
    await page.evaluate(() => document.exitPointerLock())
    await settings.click()
    await cap.check()
    await close.click()
    const limited = await sample(18000)
    await page.mouse.down()
    await page.mouse.up()
    await page.waitForFunction(() => document.querySelector('.qc-ammo b')?.textContent === '4', null, {
      timeout: 5000,
    })
    console.log('Practice at 1080p, default and 30 Hz cap', initial, limited)
    assert(limited.fps <= 30.5)
    if (initial.fps > 45) assert(limited.fps >= 28)
    assert(limited.inputsPerSecond > 25)
    assert(limited.simulationFramesPerSecond > 25)
    await page.evaluate(() => document.exitPointerLock())
    await settings.click()
    assert(await cap.isChecked())
    await cap.uncheck()
    await close.click()
    const restored = await sample(1500)
    console.log('After disabling cap', restored)
    if (initial.fps > 45) assert(restored.fps > 35)
  } else if (process.argv.includes('--bench')) {
    await page.setViewportSize({ width: 1920, height: 1080 })
    await page.goto(vite.resolvedUrls.local[0] + '?patio')
    await page.getByText('Click to play').click({ timeout: 18000 })
    await page.waitForTimeout(300)
    console.log(
      'Hardware',
      browser.version(),
      cpus()[0].model,
      await page.evaluate(() => {
        const gl = document.querySelector('canvas').getContext('webgl2')
        return gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL)
      }),
    )
    console.log(
      'Frame times 1080p ms',
      await page.evaluate(async () => {
        const times = []
        let last = performance.now(),
          start = last
        return await new Promise((resolve) => {
          function measure(t) {
            if (t > last) times.push(t - last)
            const pan = Math.sin((t - start) / 530) * 5
            window.dispatchEvent(new MouseEvent('mousemove', { movementX: Math.round(pan) }))
            last = t
            if (t - start < 5200) requestAnimationFrame(measure)
            else {
              times.sort((a, b) => a - b)
              resolve({
                n: times.length,
                p50: times[Math.floor(0.5 * times.length)],
                p95: times[Math.floor(0.95 * times.length)],
              })
            }
          }
          requestAnimationFrame(measure)
        })
      }),
    )
    await page.setViewportSize({ width: 1366, height: 720 })
    await page.reload()
    await page.getByText('Click to play').click()
    await page.evaluate(() => {
      const chunks = [],
        recorder = new MediaRecorder(document.querySelector('canvas').captureStream(30), {
          mimeType: 'video/webm;codecs=vp8',
          videoBitsPerSecond: 2000000,
        })
      window.clip = new Promise((resolve) => {
        recorder.ondataavailable = (e) => chunks.push(e.data)
        recorder.onstop = () => {
          const reader = new FileReader()
          reader.onload = () => resolve(reader.result.split(',')[1])
          reader.readAsDataURL(new Blob(chunks))
        }
      })
      recorder.start()
      setTimeout(() => recorder.stop(), 15500)
    })
    async function aim(yaw, pitch) {
      await page.evaluate(
        ([yaw, pitch]) => {
          const p = window.sim.actors.get('a')
          window.dispatchEvent(
            new MouseEvent('mousemove', {
              movementX: Math.round((p.yaw - yaw) / 0.0021),
              movementY: Math.round((p.pitch - pitch) / 0.0021),
            }),
          )
        },
        [yaw, pitch],
      )
    }
    await page.waitForTimeout(1600)
    const target = await page.evaluate(() => window.sim.history.at(-3).poses.get('kite-0').p)
    await aim(-Math.atan2(target.x, 23), -Math.atan2(6, 23))
    await page.mouse.down()
    await page.mouse.up()
    await page.waitForTimeout(420)
    console.log('First shot', await page.locator('.qc-score').innerText())
    await page.screenshot({ path: assets + '/headshot.jpg', quality: 92 })
    await page.keyboard.press('f')
    await page.waitForTimeout(590)
    await aim(0.785, 0.884)
    await page.waitForTimeout(370)
    await page.keyboard.down('e')
    await page.keyboard.down('d')
    await page.waitForTimeout(300)
    await aim(-0.2, -0.25)
    await page.waitForTimeout(270)
    await page.keyboard.up('e')
    await page.keyboard.up('d')
    await page.waitForTimeout(740)
    await page.keyboard.press('q')
    await page.waitForTimeout(600)
    await aim(-1.2, 0.08)
    await page.mouse.down()
    await page.mouse.up()
    await page.waitForTimeout(460)
    await page.keyboard.press('r')
    await page.waitForTimeout(1900)
    await page.keyboard.down('w')
    await page.waitForTimeout(400)
    await page.keyboard.press('Space')
    await page.waitForTimeout(1000)
    await page.keyboard.up('w')
    await aim(1.4, 0.16)
    await page.waitForTimeout(2600)
    // Compress the idle part of the round only in the test harness.
    await page.evaluate(() => {
      window.sim.end = Date.now() + 460
    })
    await page.waitForTimeout(1300)
    await page.screenshot({ path: assets + '/highlight.jpg', quality: 93 })
    const data = await page.evaluate(() => window.clip)
    await writeFile(assets + '/review.webm', Buffer.from(data, 'base64'))
    console.log('Replay', await page.locator('.qc-replay').count())
  } else
    for (const arena of ['patio', 'puentes']) {
      await page.goto(vite.resolvedUrls.local[0] + '?' + arena)
      await page.getByText('Click to play').waitFor({ timeout: 18000 })
      await page.waitForTimeout(180)
      const dest = assets + '/' + arena + (process.argv[2] || '')
      await page.screenshot({ path: dest + '-start.jpg', quality: 92 })
      await page.getByText('Click to play').click({ timeout: 8000 })
      const look = (dx, dy) =>
        page.evaluate(
          ([movementX, movementY]) =>
            window.dispatchEvent(new MouseEvent('mousemove', { movementX, movementY })),
          [dx, dy],
        )
      const pose = () =>
        page.evaluate(() => {
          const { yaw, pitch, p, anchor } = window.sim.actors.get('a')
          return { yaw, pitch, p, anchor }
        })
      const aim = async (yaw, pitch) => {
        const player = await pose()
        await look(Math.round((player.yaw - yaw) / 0.0021), Math.round((player.pitch - pitch) / 0.0021))
      }
      await aim(-0.22, -0.125)
      await page.waitForTimeout(500)
      await page.screenshot({ path: dest + '-action.jpg', quality: 92 })
      await page.mouse.down()
      await page.mouse.up()
      await page.waitForTimeout(600)
      console.log('After fire', await page.locator('.qc-ammo').innerText())
      await page.keyboard.press('f')
      await aim(0.785, 0.884)
      await page.waitForTimeout(230)
      await page.keyboard.down('e')
      await page.keyboard.down('d')
      await page.waitForTimeout(200)
      await aim(-0.25, -0.21)
      await page.waitForTimeout(180)
      console.log('Hook', await pose())
      await page.screenshot({ path: dest + '-hook.jpg', quality: 92 })
      await page.keyboard.up('e')
      await page.keyboard.up('d')
      await page.waitForTimeout(245)
      await page.screenshot({ path: dest + '-air.jpg', quality: 92 })
      await page.keyboard.press('q')
      await page.waitForTimeout(570)
      await page.keyboard.down('Tab')
      await page.waitForTimeout(180)
      await page.screenshot({ path: dest + '-score.jpg', quality: 90 })
      await page.keyboard.up('Tab')
      if (arena === 'patio') {
        await page.mouse.down({ button: 'right' })
        await page.waitForTimeout(310)
        await page.mouse.up({ button: 'right' })
        await page.keyboard.press('r')
        await page.waitForTimeout(1500)
        console.log('After reload', await page.locator('.qc-ammo').innerText())
        await page.evaluate(() => document.exitPointerLock())
        await page.getByRole('button', { name: 'Controls and settings' }).click()
        await page.screenshot({ path: dest + '-settings.jpg', quality: 90 })
        await page.getByRole('button', { name: 'Close settings' }).click()
        await page.getByText('Click to play').click()
        await page.evaluate(() => {
          const time = []
          let t0 = performance.now()
          function clock(t) {
            if (t > t0) time.push(t - t0)
            t0 = t
            requestAnimationFrame(clock)
          }
          requestAnimationFrame(clock)
          window.frameTimes = time
        })
        await page.waitForTimeout(2800)
        console.log(
          'Frame times ms',
          await page.evaluate(() => {
            const times = window.frameTimes.sort((a, b) => a - b)
            return {
              n: times.length,
              p50: times[Math.floor(0.5 * times.length)],
              p95: times[Math.floor(0.95 * times.length)],
            }
          }),
        )
      }
    }
  if (!process.argv.includes('--cap') && !process.argv.includes('--flight')) {
    console.log('Simulating missing WebGL 2. A WebGLRenderer error is expected for this case.')
    await page.addInitScript(() => {
      HTMLCanvasElement.prototype.getContext = () => null
    })
    await page.goto(vite.resolvedUrls.local[0] + '?patio')
    await page.getByText(/Could not start WebGL/).waitFor()
    await page.screenshot({ path: assets + '/unsupported-webgl.jpg', quality: 90 })
  }
} finally {
  await browser.close()
  await vite.close()
}
