import { test, expect, type Page } from '@playwright/test'
import { mkdir, writeFile } from 'node:fs/promises'
import { games } from '../../packages/contracts/catalog'
import { click, createParty, gather, joinByCode, launch, leave, party, setup } from './hub'
// Optional diagnostic. Sample browser frame pacing on both clients without changing game code.
async function cadence(p: Page) {
  return p.evaluate(
    () =>
      new Promise<{ frames: number; seconds: number; p50: number; p95: number; over50: number }>(
        (resolve) => {
          const intervals: number[] = []
          requestAnimationFrame((start) => {
            let last = start
            function measure(t: number) {
              intervals.push(t - last)
              last = t
              if (t - start < 4000) return void requestAnimationFrame(measure)
              intervals.sort((a, b) => a - b)
              const pct = (q: number) => +intervals[Math.floor(q * intervals.length)].toFixed(1)
              resolve({
                frames: intervals.length,
                seconds: +((t - start) / 1000).toFixed(3),
                p50: pct(0.5),
                p95: pct(0.95),
                over50: intervals.filter((ms) => ms > 50).length,
              })
            }
            requestAnimationFrame(measure)
          })
        },
      ),
  )
}
test('the featured game stays until midnight and then changes on a visible page', async ({ page }) => {
  await page.clock.setFixedTime(new Date(2026, 11, 29, 12))
  await page.goto('/')
  const featured = page.locator('.featured article')
  const read = () => featured.evaluateAll((items) => items.map((item) => item.getAttribute('data-game')))
  await expect(featured).toHaveCount(1)
  const previous = await read()
  await page.reload()
  await expect(featured).toHaveCount(1)
  expect(await read()).toEqual(previous)
  await page.clock.setFixedTime(new Date(2026, 11, 30, 12))
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
  await expect.poll(read).not.toEqual(previous)
  await expect(page.locator('article')).toHaveCount(games.length)
})
test('search, filter and inspect every game and its local art', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('[data-game]')).toHaveCount(games.length)
  await click(page, 'Engineering')
  await expect(page.locator('article')).toHaveCount(3)
  await click(page, 'Art')
  await expect(page.locator('article')).toHaveCount(3)
  for (const name of ['Horror', 'Openworld', 'Roleplay', 'War']) {
    await click(page, name)
    await expect(page.locator('article').first()).toBeVisible()
  }
  await click(page, 'Gambling')
  await expect(page.locator('article')).toHaveCount(4)
  for (const name of ['blackjack', 'poker', 'roulette', 'plinko'])
    await expect(page.locator('[data-game=' + name + ']')).toBeVisible()
  await click(page, 'All')
  await page.getByLabel('Search games').fill('circuit works')
  await expect(page.locator('article')).toHaveCount(1)
  await expect(page.locator('article')).toContainText('Circuit Works')
  await click(page, 'Clear search')
  for (const g of games) {
    const tile = page.locator('[data-game="' + g.id + '"]')
    await tile.scrollIntoViewIfNeeded()
    await expect
      .poll(() => tile.locator('img').evaluate((el: HTMLImageElement) => el.naturalWidth))
      .toBeGreaterThan(100)
    await click(page, 'Details for ' + g.name)
    await expect
      .poll(() => page.locator('.preview').evaluate((el: HTMLImageElement) => el.naturalWidth))
      .toBeGreaterThan(100)
    await click(page, 'Close')
    const dialog = await setup(page, g.id)
    await expect(dialog).toHaveAccessibleName(g.name)
    await dialog.getByRole('radio', { name: /^Friends can join/ }).click()
    await expect(dialog.locator('.guideIntro b')).not.toBeEmpty()
    await expect(dialog.locator('select').first()).toBeVisible()
    await dialog.locator('.gameGuide summary').click()
    await expect(dialog.locator('.guideMedal')).toHaveCount(g.id === 'ocean' ? 4 : 3)
    await expect(dialog.locator('.guideKeys kbd').first()).toBeVisible()
    await expect(page.locator('.active')).toHaveCount(0)
    await click(page, 'Close')
  }
})
// apps/server/saved-car.test.ts covers players who do have a car from the retired Track Workshop.
test('players without a saved car see no workshop build in Coast Rush', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('[data-game=pista]')).toHaveCount(0)
  for (const garage of ['stock', 'open']) {
    const dialog = await setup(page, 'costa')
    await expect(dialog.getByRole('radio', { name: /^Just me/ })).toHaveAttribute('aria-checked', 'true')
    await dialog.getByLabel('Garage').selectOption(garage)
    await page.getByRole('dialog').getByRole('button', { name: 'Play', exact: true }).click()
    await expect(page.locator('.tach')).toBeVisible()
    await expect(page.getByRole('button', { name: 'My workshop build' })).toHaveCount(0)
    await leave(page)
  }
})
test('two friends visit the full catalog without losing their party', async ({ browser, baseURL }) => {
  const profiles = await Promise.all(
    [0, 1].map(() => browser.newPage({ baseURL, viewport: { width: 1366, height: 768 } })),
  )
  const [a, b] = profiles,
    errors: string[] = []
  const samples = []
  for (const p of profiles) {
    p.on('pageerror', (e) => errors.push(e.message))
    // A brand new browser compiles each game's shaders once. Leaving a 3D game half a second after it opens
    // makes the next one wait for that work.
    p.setDefaultTimeout(35000)
  }
  try {
    await Promise.all(profiles.map((p) => p.goto('/')))
    await joinByCode(b, await createParty(a))
    await party(a, 2)
    for (const [index, g] of games.entries()) {
      if (index) {
        await click(a, 'Change game')
        await click(a, 'Back to the party with everyone')
        for (const p of profiles) await expect(p.locator('.party')).toBeVisible()
      }
      await launch(a, g.id)
      for (const p of profiles) {
        await expect(p.locator('.gamebar strong')).toHaveText(g.name)
        await expect(p.locator('.goalBar')).toBeVisible()
        await expect(p.locator('.active > :nth-child(2):not(.loading)')).toBeVisible({ timeout: 35000 })
        await expect(p.locator('.active')).not.toContainText('Game could not load')
        await expect(p.locator('.gamebar')).toContainText('2/')
      }
      await a.waitForTimeout(410)
      if (g.id === 'vuelo') {
        await a.keyboard.press('t')
        await a.locator('.cl-tab').click()
        await a.getByRole('button', { name: /Hand over to/ }).click()
        await b.getByRole('button', { name: /Take control from/ }).click()
        await expect(b.locator('.cl-tab')).toContainText('Captain')
      }
      if (g.id === 'mareas') {
        await Promise.all(profiles.map((p) => click(p, 'Putt')))
        await expect(a.locator('.links .info')).toContainText('1 / 9')
      }
      if (g.id === 'costa') {
        await a.keyboard.down('w')
        await expect(a.locator('.tach .bignum')).not.toHaveText('0')
        await a.keyboard.up('w')
      }
      if (g.id === 'borough') {
        await a.locator('.hh-dice button').first().click()
        await a.getByRole('button', { name: /^Buy / }).click()
        await click(a, 'End turn')
        await expect(b.locator('.hh-dice')).toBeVisible()
      }
      if (g.id === 'spectrum') {
        await expect(a.locator('.cc-cue')).toContainText('Your turn')
        await expect(a.locator('.cc-self .cc-count b')).toHaveText('7')
        await a.locator('.cc-deck').click()
        await expect(b.locator('.cc-deck')).toBeEnabled()
        await expect(b.locator('.cc-cue')).toContainText('Your turn')
        await expect(a.locator('.cc-cue')).toHaveCount(0)
        await expect(b.locator('.cc-friends .cc-count b')).toHaveText('8')
      }
      if (g.id === 'blackjack') {
        await click(a, 'Add $100')
        await click(a, 'Deal $150')
        await expect(b.locator('.bj-seat')).toContainText('Bet $150')
        await click(b, 'Deal $50')
        await expect(a.locator('.bj-me .bj-card')).toHaveCount(2)
        await expect(b.locator('.bj-me .bj-card')).toHaveCount(2)
      }
      if (g.id === 'distrito') {
        const rounds = a.locator('.port-ammo strong')
        await expect(rounds).toHaveText('24 / 24')
        await a.mouse.move(640, 380)
        await a.mouse.click(640, 380)
        await a.mouse.down()
        try {
          await expect(rounds).toHaveText(/^(?:[01]?\d|2[0-3])\s*\/\s*24$/)
        } finally {
          await a.mouse.up()
        }
        // Same as Esc: give the mouse back before using the top bar.
        await a.evaluate(() => document.exitPointerLock())
        await expect(a.getByText('Click to engage')).toBeVisible()
      }
      if (process.env.CATALOG_PERF) {
        const controls: Record<string, string> = {
          cielo: 'w',
          costa: 'w',
          distrito: 'd',
          aleta: 'd',
        }
        const key = controls[g.id]
        if (key) await a.keyboard.down(key)
        const clients = await Promise.all(profiles.map(cadence))
        if (key) await a.keyboard.up(key)
        samples.push({ game: g.id, clients })
        console.log(g.id, clients)
      } else console.log(g.id, 'opened by both players')
      expect(errors).toEqual([])
    }
    await gather(a)
    for (const p of profiles) await party(p, 2)
    expect(errors).toEqual([])
    if (samples.length) {
      await mkdir('.tmp', { recursive: true })
      await writeFile('.tmp/cadence.json', JSON.stringify({ browser: browser.version(), samples }, null, 2))
    }
  } catch (err) {
    console.log(errors)
    await Promise.all(profiles.map((p, i) => p.screenshot({ path: '.tmp/expanded-failure-' + i + '.jpg' })))
    throw err
  } finally {
    await Promise.all(profiles.map((p) => p.close()))
  }
})
