import { chromium } from '@playwright/test'
import { mkdir } from 'node:fs/promises'
const browser = await chromium.launch({
  channel: process.env.BROWSER_CHANNEL || 'chrome',
  args: ['--enable-unsafe-swiftshader'],
})
const out = process.env.REVIEW_DIR || '.tmp/shots'
await mkdir(out, { recursive: true })
try {
  const page = await browser.newPage()
  page.on('pageerror', (e) => console.error(e))
  page.on('console', (m) => {
    if (m.type() === 'error') console.error(m.text())
  })
  await page.goto(process.env.BASE_URL || 'http://127.0.0.1:5173')
  await page.locator('[data-game]').first().waitFor()
  await page.evaluate(async () => {
    await document.fonts.ready
    await Promise.all(
      [...document.images].map((image) => {
        image.loading = 'eager'
        return image.decode()
      }),
    )
  })
  console.log((await page.locator('body').innerText()).slice(0, 500))
  for (const [width, height] of [
    [1366, 768],
    [390, 844],
    [1280, 720],
    [1920, 1080],
    [1440, 900],
  ]) {
    await page.setViewportSize({ width, height })
    await page.evaluate(() => document.fonts.ready)
    await page.waitForTimeout(150)
    console.log(width, await page.evaluate(() => [document.body.scrollWidth, document.body.scrollHeight]))
    await page.screenshot({ path: out + '/hub-' + width + '.jpg', quality: 92, fullPage: true })
  }
} finally {
  await browser.close()
}
