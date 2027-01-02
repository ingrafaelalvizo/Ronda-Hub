import { expect, test, type Page } from '@playwright/test'
import { button, createParty, joinByCode, party, play, setup } from './hub'

async function start(page: Page, id: string) {
  await page.goto('/')
  await play(page, id)
}

test('Ocean tracking stays on after releasing Q and using free look and the map', async ({ page }) => {
  await start(page, 'ocean')
  await page.getByRole('button', { name: 'Whale shark', exact: true }).click()
  await expect(page.locator('.oc-about')).toContainText('krill')
  const palette = page.locator('.oc-coat')
  for (const name of ['Shale', 'Marbling']) {
    const choice = palette.getByRole('button', { name, exact: true })
    await choice.click()
    await expect(choice).toHaveAttribute('aria-pressed', 'true')
  }
  await page.getByRole('button', { name: /Hatch as a whale shark/i }).click()
  const look = page.getByRole('button', { name: 'Toggle free look' })
  await expect(look).toHaveAttribute('aria-pressed', 'false')
  await expect(page.locator('.oc-vitals [role="meter"]')).toHaveCount(3)
  await page.keyboard.press('Tab')
  const specimen = page.locator('.oc-specimen')
  await expect(specimen).toContainText('Prime')
  await expect(specimen).toContainText('Bite force')
  await page.keyboard.press('Tab')
  await expect(specimen).toBeHidden()
  await page.keyboard.press('q')
  const track = page.locator('.oc-trail span')
  await expect(track).toBeVisible()
  await page.keyboard.press('v')
  await expect(look).toHaveAttribute('aria-pressed', 'true')
  await page.keyboard.press('m')
  await expect(page.locator('.oc-atlas')).toContainText('growth per second')
  await expect(page.locator('.oc-atlas')).toContainText('tail damage')
  await page.keyboard.press('m')
  await expect(page.locator('.oc-atlas')).toBeHidden()
  await expect(track).toBeVisible()
  await look.click()
  await expect(look).toHaveAttribute('aria-pressed', 'false')
  await page.keyboard.press('q')
  await expect(track).toBeHidden()
})

test('Ocean investigators board with a camera, a harpoon and a journal', async ({ page }) => {
  await start(page, 'ocean')
  await page.getByRole('button', { name: 'Human', exact: true }).click()
  await expect(page.locator('.oc-coat')).toHaveCount(0)
  await page.getByRole('button', { name: 'Board research boat' }).click()
  await expect(page.locator('.oc-depth')).toContainText('On deck')
  await expect(page.locator('.oc-viewfinder')).toBeVisible()
  await page.keyboard.press('f')
  await expect(page.locator('.oc-kit')).toContainText('Harpoon')
  await page.keyboard.press('f')
  await expect(page.locator('.oc-kit')).toContainText('Camera')
  await page.keyboard.press('Tab')
  await expect(page.locator('.oc-journal')).toBeVisible()
})

test('GalaxyKeepers starts unarmed and sells weapons at the ship bench', async ({ page }) => {
  await start(page, 'galaxykeepers')
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  // Allow for first-time GPU setup before checking roster transitions.
  await expect(page.locator('.gk-card.is-on')).toContainText('Tech', { timeout: 30000 })
  await button('Star crew · Free DLC').click()
  await expect(page.locator('.gk-card.is-on')).toContainText('CaptainQuiller')
  await button('Lab crew').click()
  await expect(page.locator('.gk-card.is-on')).toContainText('Tech')
  await button('Customize').click()
  await button('Lagoon').click()
  await expect(button('Lagoon')).toHaveAttribute('aria-pressed', 'true')
  await button('Visor').click()
  await expect(button('Visor')).toHaveAttribute('aria-pressed', 'true')
  await button('Done').click()
  await button('Customize').click()
  await expect(button('Lagoon')).toHaveAttribute('aria-pressed', 'true')
  await expect(button('Visor')).toHaveAttribute('aria-pressed', 'true')
  await button('Done').click()
  await page.getByRole('button', { name: /Join the crew/ }).click()
  await expect(page.locator('.gk-arm')).toContainText('Unarmed')
  await page.locator('.gk canvas.arc-scene').click()
  // Turn left and slightly down toward the bench at spawn.
  const canvas = page.locator('.gk canvas.arc-scene')
  await page.waitForFunction(() => document.pointerLockElement !== null)
  await canvas.dispatchEvent('pointermove', { movementX: -1042, movementY: 157 })
  await expect(page.getByText('Weapon bench · Guns and ammo', { exact: true })).toBeVisible()
  await page.keyboard.press('e')
  await button('Buy Twin knives').click()
  await expect(button('Equipped Twin knives')).toBeVisible()
  await expect(page.locator('.gk-stock')).toContainText('6 crew credits')
  await page.locator('.gk').getByRole('button', { name: 'Close', exact: true }).click()
  await expect(page.locator('.gk-arm')).toContainText('Twin knives')
  await page.keyboard.press('q')
  await expect(page.locator('.gk-arm')).toContainText('Holstered')
})

test('Code Blue shows a pointer in the ward and an aim marker during mouse look', async ({ page }) => {
  await start(page, 'hospital')
  await page.getByRole('button', { name: 'Nurse', exact: true }).click({ timeout: 35000 })
  const canvas = page.locator('.cb canvas.arc-scene')
  const marker = page.locator('.cb-focus')
  await expect(canvas).toHaveCSS('cursor', 'default')
  await expect(page.locator('.cb-bar')).toBeVisible()
  await canvas.click()
  await expect(marker).toBeVisible()
  await page.evaluate(() => document.exitPointerLock())
  await expect(marker).toBeHidden()
  await expect(canvas).toHaveCSS('cursor', 'default')
})

test('the owner changes bot policy while friends wait in the party', async ({ browser, baseURL }) => {
  const host = await browser.newPage({ baseURL }),
    friend = await browser.newPage({ baseURL })
  try {
    await Promise.all([host.goto('/'), friend.goto('/')])
    for (const [game, label, value, mode] of [
      ['distrito', 'Players', '6', 'Fill to 6 with bots'],
      ['hackathon', 'Players, with bots filling in', '4', 'Fill to 4 with bots'],
      ['hospital', 'AI nurses', '2', 'Two nurse bots'],
    ]) {
      const code = await createParty(host, game)
      const bots = host.locator('.tableSetup').getByRole('combobox', { name: label, exact: true })
      await bots.selectOption('0')
      const status = host.locator('.table').getByRole('status')
      if (game !== 'hospital') {
        await expect(status).toContainText('Needs 1 more player')
        await expect(button(host, 'Start game')).toBeDisabled()
      }
      await joinByCode(friend, code)
      await party(host, 2)
      const shown = friend.locator('.tableSetup')
      await expect(shown).toContainText(label + ' Players only')
      await expect(shown.locator('select')).toHaveCount(0)
      await expect(button(host, 'Start game')).toBeEnabled()
      await bots.selectOption(value)
      await expect(shown).toContainText(mode)
      for (const p of [friend, host]) {
        await button(p, 'Leave party').click()
        await p.getByRole('navigation').getByRole('button', { name: 'Games' }).click()
      }
    }
  } finally {
    await Promise.all([friend.close(), host.close()])
  }
})

test('Very hard concert uses a pointer chart on a filtered song', async ({ page }) => {
  await page.goto('/')
  const dialog = await setup(page, 'studio16')
  await dialog
    .locator('select')
    .filter({ has: page.locator('option[value=concert]') })
    .selectOption('concert')
  await dialog.getByRole('button', { name: 'Play', exact: true }).click()
  await button(page, 'Very hard').click()
  await page.getByLabel('Filter by genre').selectOption('Hip-hop')
  await page.locator('.lc-vote').filter({ hasText: 'Stairwell Cipher' }).last().click()
  await button(page, 'Start Stairwell Cipher').click()
  await expect(page.locator('.lc-orbit')).toBeVisible()
  await expect(page.locator('.lc-target').first()).toBeVisible()
})
test('a friend joining a fixed-roster round watches it and sees who plays', async ({ browser, baseURL }) => {
  const host = await browser.newPage({ baseURL }),
    guest = await browser.newPage({ baseURL })
  try {
    await Promise.all([host.goto('/'), guest.goto('/')])
    const code = await createParty(host, 'costa')
    await button(host, 'Start game').click()
    await joinByCode(guest, code)
    await expect(guest.locator('.spectating')).toContainText('You play from the next round')
    await expect(guest.locator('.tach')).toBeVisible({ timeout: 30000 })
    await expect(button(guest, 'I’m ready')).toHaveCount(0)
    await guest.locator('.gamebar').getByRole('button', { name: '2/8' }).click()
    await expect(guest.getByRole('dialog').getByText('Watching', { exact: true })).toHaveCount(1)
  } finally {
    await Promise.all([guest.close(), host.close()])
  }
})
