// Use a local API server with an isolated development database. COMPAT_DEV adds a temporary Vite client.
import { existsSync } from 'node:fs'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { strict as assert } from 'node:assert'
const local = resolve('.tmp/browsers')
if (existsSync(local)) process.env.PLAYWRIGHT_BROWSERS_PATH ??= local
const { firefox, webkit, expect } = await import('@playwright/test')
let baseURL = process.env.COMPAT_URL || 'http://127.0.0.1:3210'
let dev
if (process.env.COMPAT_DEV === '1') {
  const { createServer } = await import('vite')
  dev = await createServer({ server: { host: '127.0.0.1', port: 5337, hmr: false, watch: null } })
  await dev.listen()
  baseURL = dev.resolvedUrls.local[0]
  console.log('Local client using the API proxy', baseURL)
}
try {
  const out = resolve('.tmp/compat')
  await mkdir(out, { recursive: true })
  const button = (page, name) => page.getByRole('button', { name, exact: true })
  const click = (p, n) => button(p, n).click()
  const checks = {}
  const requested = process.argv.slice(2)
  for (const engine of [firefox, webkit]) {
    const id = engine.name()
    if (requested.length && !requested.includes(id)) continue
    let browser
    const result = (checks[id] = { pageErrors: [], stage: 'launch' })
    const save = async (p, slug) => {
      await p.screenshot({ path: resolve(out, id + '-' + slug + '.jpg'), quality: 86, timeout: 9000 })
    }
    let page
    try {
      browser = await engine.launch({ headless: true, timeout: 18000 })
      result.version = browser.version()
      console.log(id, result.version)
      const context = await browser.newContext({
        baseURL,
        viewport: { width: 1366, height: 768 },
        acceptDownloads: true,
      })
      page = await context.newPage()
      page.setDefaultTimeout(11000)
      page.on('pageerror', (e) => result.pageErrors.push(e.message.slice(0, 150)))
      page.on('console', (msg) => {
        if (msg.type() === 'error') console.log(id, 'console', msg.text().slice(0, 125))
      })
      result.stage = 'hub'
      await page.goto('/')
      await expect(page.locator('.featured article')).toHaveCount(2, { timeout: 25000 })
      await button(page, 'Invite').waitFor()
      await page.evaluate(async () => {
        await document.fonts.ready
        await Promise.all(
          [...document.images].map((image) => {
            image.loading = 'eager'
            return image.decode()
          }),
        )
      })
      result.hub = true
      result.features = await page.evaluate(() => ({
        WebAudio: !!window.AudioContext,
        OfflineAudio: !!window.OfflineAudioContext,
        pointerLock: 'requestPointerLock' in HTMLCanvasElement.prototype,
        WebGL2: !!document.createElement('canvas').getContext('webgl2'),
      }))
      await save(page, 'hub')
      result.stage = 'studio'
      await page.locator('[data-game=studio16]').getByText('Play', { exact: true }).click()
      if (!result.features.WebAudio || !result.features.OfflineAudio) {
        await page.getByText('Web Audio is unavailable in this browser', { exact: true }).waitFor()
        result.studio = 'Web Audio unavailable'
        await save(page, 'audio-unavailable')
        await click(page, 'Leave room')
        await click(page, 'Leave for home')
        result.studioExit = true
      } else {
        await page.locator('.s16').waitFor()
        await click(page, 'Piano')
        await click(page, 'Record')
        await button(page, 'Finish take').waitFor()
        await page.waitForTimeout(540)
        for (const key of ['a', 's', 'd']) {
          await page.keyboard.down(key)
          await expect(page.locator('.s16-keys .pressed')).toHaveCount(1)
          await page.waitForTimeout(145)
          if (key === 'd') await save(page, 'keyboard')
          await page.keyboard.up(key)
          await expect(page.locator('.s16-keys .pressed')).toHaveCount(0)
        }
        await click(page, 'Finish take')
        await expect(page.locator('.s16-dot')).toHaveCount(0)
        await click(page, 'Stop')
        await click(page, 'Save')
        await click(page, 'Edit')
        await expect(page.locator('.s16-lanes button i')).toHaveCount(3)
        result.notes = 3
        console.log(id, 'Recorded three notes')
        await save(page, 'notes')
        result.stage = 'wav'
        try {
          await click(page, 'Export')
          const [file] = await Promise.all([
            page.waitForEvent('download', { timeout: 14000 }),
            click(page, 'Stereo WAV mix'),
          ])
          const buf = await readFile(await file.path())
          assert.equal(buf.toString('ascii', 0, 4), 'RIFF')
          assert.equal(buf.readUInt16LE(22), 2)
          const pcm = new Int16Array(buf.buffer, buf.byteOffset + 44, (buf.length - 44) / 2)
          let peak = 0
          for (const n of pcm) peak = Math.max(peak, Math.abs(n))
          assert(peak > 400)
          result.wav = { channels: 2, peak, seconds: +((buf.length - 44) / buf.readUInt32LE(28)).toFixed(3) }
          console.log(id, result.wav)
        } catch (error) {
          result.wavError = error.message.split('\n')[0]
          await save(page, 'wav-error')
        }
        await click(page, 'Leave')
        await click(page, 'Leave for home')
      }
      await page.locator('.home').waitFor()
      result.stage = 'arena'
      await page.locator('[data-game=fifth-line]').getByText('Play', { exact: true }).click()
      await click(page, 'Practice solo')
      await page.locator('.qc-ammo b,.qc-error b').first().waitFor({ timeout: 18000 })
      if (await page.locator('.qc-error b').isVisible()) {
        result.arena = await page.locator('.qc-error b').innerText()
        await save(page, 'webgl-unavailable')
        if (result.features.WebGL2) throw new Error('Unexpected WebGL2 initialization failure')
      } else {
        await expect(page.locator('.qc-ammo b')).toHaveText('5')
        await click(page, 'Click to play')
        await page.waitForTimeout(500)
        if (!result.features.WebAudio) {
          await expect(page.locator('.qc-mode')).toContainText('No audio')
          result.silentNotice = true
        }
        result.locked = await page.evaluate(() => Boolean(document.pointerLockElement))
        await page.mouse.click(683, 394)
        await expect(page.locator('.qc-ammo b')).toHaveText('4')
        result.arena = '5 → 4'
        await save(page, 'arena')
        await page.evaluate(() => {
          if (document.pointerLockElement) document.exitPointerLock()
        })
        await page.keyboard.press('Escape')
      }
      await page.locator('.gamebar').getByRole('button', { name: 'Leave', exact: true }).click()
      await click(page, 'Leave for home')
      await page.locator('.home').waitFor()
      await expect(page.locator('canvas')).toHaveCount(0)
      result.stage = 'done'
      if (result.pageErrors.length || result.wavError) process.exitCode = 1
    } catch (error) {
      process.exitCode = 1
      result.failure = error.message.split('\n')[0].slice(0, 260)
      if (page) await save(page, 'failure').catch(() => {})
    } finally {
      await browser?.close()
      await writeFile(resolve(out, id + '.json'), JSON.stringify(result, null, 2))
      console.log(id, result)
    }
  }
  assert(Object.keys(checks).length, 'Expected firefox and/or webkit')
} finally {
  await dev?.close()
}
