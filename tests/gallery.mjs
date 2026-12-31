// Run with node --import tsx tests/gallery.mjs, using a fresh local database.
import { chromium } from '@playwright/test'
import { Store } from '../apps/server/store.ts'
import { service } from '../apps/server/service.ts'
import { games } from '../packages/contracts/catalog.ts'
import { once } from 'node:events'
import { createServer } from 'vite'
import { mkdir } from 'node:fs/promises'
import sharp from 'sharp'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { Card, Chip, Felt } from '../games/blackjack/cards.tsx'
const out = process.env.GALLERY || '.tmp/gallery'
await mkdir(out, { recursive: true })
const store = new Store('.tmp/shot-db-' + Date.now())
await store.init()
const { server, stop } = service(store)
server.listen(0, '127.0.0.1')
await once(server, 'listening')
const target = 'http://127.0.0.1:' + server.address().port
const vite = await createServer({
  server: {
    host: '127.0.0.1',
    port: 3644,
    hmr: false,
    watch: null,
    proxy: { '/api': { target }, '/ws': { target: target.replace('http', 'ws'), ws: true } },
  },
})
await vite.listen()
const url = vite.resolvedUrls.local[0]
const browser = await chromium
  .launch({
    channel: 'chrome',
    args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'],
  })
  .catch(() => chromium.launch())
const ids = process.argv.slice(2)
const click = (p, name) => p.getByRole('button', { name, exact: true }).click()
let failed = false
try {
  for (const id of ids.length
    ? ids
    : [
        'vuelo',
        'cielo',
        'distrito',
        'aleta',
        'costa',
        'mareas',
        'spectrum',
        'borough',
        'blackjack',
        'pacto',
      ]) {
    const p = await browser.newPage({ viewport: { width: 1366, height: 768 } })
    p.setDefaultTimeout(12000)
    const errs = []
    p.on('pageerror', (e) => {
      if (errs.length < 3) errs.push(e.stack)
    })
    try {
      const game = games.find((g) => g.id === id)
      await p.goto(url)
      await p
        .locator('[data-game="' + id + '"]')
        .getByText('Play', { exact: true })
        .click()
      if (game.practice) await click(p, 'Practice solo')
      const target = p
        .locator(
          ['borough', 'spectrum', 'blackjack', 'poker', 'plinko', 'roulette'].includes(id)
            ? '.active > :nth-child(2):not(.loading)'
            : '.active canvas',
        )
        .first()
      await target.waitFor()
      await p.waitForTimeout(750)
      const body = p.locator('.active > :nth-child(2)').first()
      await body.screenshot({ path: out + '/' + id + '-start.jpg', quality: 92 })
      if (id === 'fifth-line') {
        await click(p, 'Click to play')
        await p.waitForTimeout(500)
        await p.evaluate(() => document.exitPointerLock?.())
      }
      if (id === 'vuelo') {
        await p.keyboard.press('t')
        await p.waitForTimeout(5600)
      }
      if (id === 'spectrum' && (await p.locator('.cc-hand button:enabled').count()))
        await p.locator('.cc-hand button:enabled').first().click()
      if (id === 'blackjack') {
        await p.locator('.bj-deal').click()
        await p.waitForTimeout(1300)
      }
      if (id === 'roulette') {
        for (const bet of ['Red', '29', '12', '27', '2nd 12']) await click(p, 'Bet ' + bet)
        await p.mouse.move(200, 120)
        await p.locator('.rl-space i').nth(4).waitFor()
      }
      if (id === 'plinko') {
        await click(p, '5')
        await click(p, 'Drop 5 · $250')
        await p.waitForTimeout(1800)
      }
      if (id === 'poker') {
        await p.locator('.pk-actions .gold').click()
        await p.waitForTimeout(480)
      }
      if (id === 'cielo') {
        await p.keyboard.down('ArrowRight')
        await p.waitForTimeout(240)
      }
      if (id === 'aleta') {
        await p.waitForTimeout(2100)
        await p.keyboard.down('d')
        await p.waitForTimeout(618)
        await p.keyboard.up('d')
        await p.keyboard.down('e')
        await p.waitForTimeout(400)
      }
      if (id === 'costa') {
        await p.keyboard.down('w')
        await p.waitForTimeout(5580)
      }
      if (id === 'distrito') {
        await p.keyboard.down('w')
        await p.waitForTimeout(1060)
        await p.keyboard.up('w')
        await p.keyboard.down('Space')
        await p.waitForTimeout(310)
      }
      if (id === 'mareas') {
        await p.keyboard.press('v')
        await p.waitForTimeout(600)
      }
      await body.screenshot({ path: out + '/' + id + '.jpg', quality: 92 })
      // Use the same card faces and harbor SVG for the posters, without the surrounding controls.
      const poster = ['borough', 'spectrum', 'blackjack', 'poker', 'roulette', 'plinko'].includes(id)
      if (id === 'poker' || id === 'blackjack') {
        const cards = id === 'poker' ? [9, 10, 11, 12, 0] : [-1, -1, 25, 0]
        const faces = cards.map((card) => renderToStaticMarkup(createElement(Card, { card })))
        const stacks = [10, 100, 50].map((amount) => renderToStaticMarkup(createElement(Chip, { amount })))
        const felt = renderToStaticMarkup(createElement(Felt))
        await p.evaluate(
          ({ faces, stacks, felt, id }) => {
            const stage = document.createElement('div')
            stage.id = 'poster-art'
            stage.className = 'bj-table still'
            stage.style.cssText =
              'position:fixed;inset:0 auto auto 0;z-index:10000;width:916px;height:640px;--width:314px'
            stage.innerHTML = felt + faces.join('')
            if (id === 'poker') {
              stage.style.background = 'radial-gradient(ellipse at 55% 35%,#308d86,#083243)'
              stage.style.setProperty('--width', '265px')
            }
            stage.querySelectorAll('.bj-card').forEach((el, i) => {
              if (id === 'poker') {
                el.style.cssText =
                  'position:absolute;left:325px;top:61px;margin:0;animation:none;transform-origin:50% 160%;transform:rotate(' +
                  (i * 14 - 28) +
                  'deg)'
                return
              }
              const [x, y, r] = [
                [137, 114, -25],
                [492, 97, 26],
                [188, 75, -13],
                [389, 79, 9],
              ][i]
              el.style.cssText =
                'position:absolute;left:' + x + 'px;top:' + y + 'px;rotate:' + r + 'deg;margin:0'
            })
            stacks.forEach((chip, i) => {
              const [x, y, n] = [
                [625, 485, 6],
                [729, 407, 4],
                [526, 464, 3],
              ][i]
              for (let j = 0; j < n; j++) {
                const token = document.createElement('div')
                token.style.cssText =
                  'position:absolute;left:' +
                  x +
                  'px;top:' +
                  (y - j * 9) +
                  'px;width:146px;font-size:43px;transform:scaleY(.79)'
                token.innerHTML = chip
                stage.append(token)
              }
            })
            document.body.append(stage)
          },
          { faces, stacks, felt, id },
        )
      } else if (id === 'roulette' || id === 'plinko') {
        await p.evaluate((id) => {
          const board = document.querySelector(id === 'roulette' ? '.rl-stage' : '.pl-field')
          board.id = 'poster-art'
          board.style.cssText =
            'position:fixed;top:0;left:0;z-index:1000;width:916px;height:640px;overflow:hidden;display:block;background:' +
            (id === 'roulette' ? 'radial-gradient(#248364,#07392f)' : 'radial-gradient(#53298f,#15123f)')
          board.querySelector('canvas').style.cssText =
            id === 'roulette'
              ? 'width:920px;height:794px;transform:rotate(-18deg);position:absolute;top:-40px'
              : 'width:1090px;position:absolute;top:-88px;left:-87px'
          document.querySelector('.gamebar').style.visibility = 'hidden'
          board.querySelector('.rl-headline')?.remove()
        }, id)
        await p.waitForTimeout(180)
      } else if (poster) {
        await p.evaluate((id) => {
          const stage = document.createElement('div')
          stage.id = 'poster-art'
          stage.style.cssText =
            'position:fixed;inset:0 auto auto 0;z-index:10000;isolation:isolate;overflow:hidden;width:916px;height:640px;background:repeating-radial-gradient(ellipse at 48% 53%,#8494de28 0 3px,transparent 4px 44px),radial-gradient(ellipse at 52% 28%,#6e54af,#1c1744 80%)'
          if (id === 'borough') {
            const harbor = document.querySelector('.hh-port').cloneNode(true)
            harbor.setAttribute('viewBox', '15 65 463 295')
            harbor.setAttribute('preserveAspectRatio', 'xMidYMid slice')
            harbor.style.cssText = 'inset:0;width:100%;height:100%;background:#197789'
            stage.append(harbor)
          } else {
            const modes = [
              ['#ff6654', '◆', '3', 'Coral'],
              ['#3d96fd', '●', '9', 'Azure'],
              ['#ffbf32', '▲', '7', 'Gold'],
              ['#2ac799', '✚', '2', 'Mint'],
            ]
            modes.forEach(([color, icon, rank, hue], i) => {
              const face = document.querySelector('.cc-face:not(.wild)').cloneNode(true)
              face.style.cssText =
                'position:absolute;left:323px;top:108px;padding:18px;width:310px;--suit:' +
                color +
                ';border-width:9px;transform-origin:50% 137%;transform:rotate(' +
                (i * 17 - 25) +
                'deg);container-type:inline-size;animation:none'
              face.querySelector('b').textContent = rank
              face.querySelector('b').className = ''
              face.querySelector('span').textContent = icon + ' ' + rank
              face.querySelector('i').textContent = icon
              face.querySelector('small').textContent = hue
              stage.append(face)
            })
          }
          document.body.append(stage)
        }, id)
      }
      const canvas = await (poster ? p.locator('#poster-art') : target).screenshot({
        path: out + '/' + id + '-scene.png',
      })
      if (poster) await p.locator('#poster-art').evaluate((el) => el.remove())
      await p.locator('.gamebar').evaluate((el) => (el.style.visibility = ''))
      await sharp(canvas)
        .resize({ width: 458 })
        .jpeg()
        .toFile(out + '/' + id + '-thumb.jpg')
      console.log(id, JSON.stringify((await body.innerText()).slice(0, 115)), errs)
      if (errs.length) failed = true
      await click(p, 'Leave')
      await click(p, 'Leave for home')
      await p.locator('.home').waitFor()
    } catch (e) {
      failed = true
      console.error(id, String(e).slice(0, 450), errs)
      await p.screenshot({ path: out + '/' + id + '-fail.jpg' })
    } finally {
      await p.close()
    }
  }
} finally {
  await browser.close()
  await vite.close()
  await stop()
}
if (failed) process.exitCode = 1
