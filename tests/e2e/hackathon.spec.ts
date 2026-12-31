import { expect, test, type Page } from '@playwright/test'

const play = (page: Page) => page.locator('[data-game=hackathon]').getByText('Play', { exact: true }).click()
const node = (page: Page, name: string) => page.locator('.hk-node[aria-label^="' + name + ',"]')
// Solve whatever lock is on screen by reading only what a player can see.
async function unlock(page: Page) {
  for (let tries = 0; tries < 8; tries++) {
    const lock = page.locator('.hk-lock[data-live=true]')
    const found = await lock.waitFor({ timeout: 2500 }).then(
      () => true,
      () => false,
    )
    if (!found) return
    await page.evaluate(async () => {
      const box = document.querySelector<HTMLElement>('.hk-lock')!,
        tiles = () => [...box.querySelectorAll<HTMLButtonElement>('.grid button')],
        frame = () => new Promise((r) => requestAnimationFrame(r)),
        press = async (b?: HTMLElement) => {
          b?.click()
          await new Promise((r) => setTimeout(r, 60))
        },
        label = (b: Element) => b.getAttribute('aria-label')!
      const kind = box.dataset.puzzle
      if (kind === 'twin') {
        const all = tiles().map(label)
        for (const b of tiles().filter((b) => all.filter((x) => x === label(b)).length === 2)) await press(b)
      } else if (kind === 'stack') {
        for (const b of tiles().sort((a, b) => +label(a) - +label(b))) await press(b)
      } else if (kind === 'spell') {
        const used = new Set<Element>()
        for (const c of box.querySelector('.word')!.textContent!) {
          const b = tiles().find((b) => label(b) === c && !used.has(b))!
          used.add(b)
          await press(b)
        }
      } else if (kind === 'trail') {
        const steps = label(box.querySelector('.arrows')!).split(', ')
        let at = tiles().findIndex((b) => b.classList.contains('start'))
        for (const s of steps) at += { right: 1, left: -1, down: 3, up: -3 }[s]!
        await press(tiles()[at])
      } else if (kind === 'orbit') {
        const ring = box.querySelector<HTMLElement>('.orbit')!
        while (box.isConnected && ring.dataset.hot === 'true') await frame()
        while (box.isConnected && ring.dataset.hot !== 'true') await frame()
        for (let i = 0; i < 4; i++) await frame()
        await press(ring.querySelector('button')!)
      } else {
        const seen: number[] = []
        let last = -1
        while (box.isConnected && box.querySelector('.watch')) {
          const lit = tiles().findIndex((b) => b.dataset.lit === 'true')
          if (lit >= 0 && lit !== last) seen.push(lit)
          last = lit
          await frame()
        }
        for (const i of seen) await press(tiles()[i])
      }
    })
    await page.waitForTimeout(300)
  }
}

test('one person sets up, breaks in, steals a file and can come back after a reload', async ({ page }) => {
  await page.goto('/')
  await play(page)
  await expect(page.getByLabel('Game mode')).toHaveCount(0)
  await page.getByLabel('Bot skill').selectOption('chill')
  await page.getByRole('button', { name: 'Start game', exact: true }).click()
  await expect(page.locator('.hk-cam')).toHaveCount(3)
  await expect(page.locator('.hk-todo')).toHaveText('Hide your files, then press Ready')
  // Move a file. Ready waits until every file has a place.
  const ready = page.locator('.hk-setup .hk-big')
  await page.getByRole('button', { name: 'Take a file from PC 1' }).click()
  await expect(ready).toBeDisabled()
  await page.getByRole('button', { name: 'Add a file to PC 3' }).click()
  await expect(node(page, 'PC 3')).toHaveAccessibleName('PC 3, 2 files')
  // Move the trap to another machine.
  await page.locator('.hk-card.trap').click()
  await node(page, 'Server 4').click()
  await expect(page.locator('.hk-card.trap')).toContainText('Server 4')
  await ready.click()
  await expect(page.locator('.hk')).toHaveAttribute('data-phase', 'play')
  // Only the router can be opened at first, and the rest stays hidden.
  await expect(page.locator('.hk-node.fog')).toHaveCount(8)
  await node(page, 'Router').click()
  const lead = page.locator('.hk-cam.on .who')
  await expect(lead).not.toHaveText('You')
  const stolen = page.locator('.hk-toasts .good').filter({ hasText: '+1 file' })
  let got = false
  for (let step = 0; step < 30 && !got; step++) {
    await page.locator('.hk-stun').waitFor({ state: 'hidden' })
    if (await page.locator('.hk-popups').count())
      for (const b of await page.getByRole('button', { name: 'Close ad' }).all())
        await b.click().catch(() => {})
    if (await page.locator('.hk-lock').count()) await unlock(page)
    else if (await page.locator('.hk-steal').count()) {
      for (let k = 0; k < 12; k++) {
        await page.keyboard.press('Space')
        await page.waitForTimeout(110)
      }
      got = await stolen
        .first()
        .waitFor({ timeout: 4000 })
        .then(
          () => true,
          () => false,
        )
    } else {
      await page.waitForTimeout(700)
      await page.keyboard.press('Space')
      await page.waitForTimeout(300)
    }
  }
  expect(got).toBe(true)
  await page.reload()
  await expect(page.locator('.hk')).toHaveAttribute('data-phase', 'play')
  await expect(page.locator('.hk-cam')).toHaveCount(3)
  await expect(page.locator('.hk-cam.me')).toBeVisible()
})

test('a friend breaks in, the owner sees it and throws them out', async ({ browser, baseURL }) => {
  const a = await browser.newPage({ baseURL }),
    b = await browser.newPage({ baseURL })
  await a.goto('/')
  await a.locator('[data-game=hackathon]').getByText('Create room').click()
  await a.getByLabel('Players, with bots filling in').selectOption('2')
  await a.getByRole('dialog').getByText('Create room', { exact: true }).last().click()
  await a.getByRole('button', { name: 'Invite', exact: true }).click()
  const code = await a.getByTestId('invite-code').innerText()
  await a.getByRole('button', { name: 'Close', exact: true }).click()
  await b.goto('/#/join/' + code)
  await b.getByRole('button', { name: 'Join', exact: true }).click()
  await b.getByText('Ready up', { exact: true }).click()
  await a.getByRole('button', { name: 'Start game', exact: true }).click()
  for (const p of [a, b]) await p.locator('.hk-setup .hk-big').click()
  for (const p of [a, b]) await expect(p.locator('.hk')).toHaveAttribute('data-phase', 'play')
  await expect(a.locator('.hk-cam')).toHaveCount(2)
  for (const name of ['Router', 'Switch A', 'Server 2']) {
    // The suggested machine is already selected. Clicking it again breaks in.
    if ((await node(b, name).getAttribute('aria-pressed')) !== 'true') await node(b, name).click()
    await b.getByRole('button', { name: /^Break in/ }).click()
    await unlock(b)
    await expect(node(b, name)).toHaveClass(/open/)
    await b.waitForTimeout(400)
  }
  const alert = a.locator('.hk-alert')
  await expect(alert).toContainText('your Server 2')
  await alert.click()
  for (let i = 0; i < 3; i++) {
    await a.locator('.hk-whack .paw').click()
    await a.waitForTimeout(150)
  }
  await expect(b.locator('.hk-stun')).toContainText('Kicked out!')
  await expect(node(b, 'Server 2')).not.toHaveClass(/open/)
  await expect(alert).toHaveCount(0)
  // Leaving hands the network to a bot, so the match goes on.
  await b.context().close()
  await expect(a.locator('.hk-cam em')).toHaveText('bot', { timeout: 40_000 })
  await a.context().close()
})

test('machine tools keep the interactive locks and synchronize with the map', async ({ page }) => {
  await page.goto('/')
  await play(page)
  await page.getByLabel('Bot skill').selectOption('chill')
  await page.getByRole('button', { name: 'Start game', exact: true }).click()
  await page.locator('.hk-dock').getByText('Terminal').click()
  const input = page.getByLabel('Terminal command')
  const enter = async (line: string) => {
    await input.fill(line)
    await input.press('Enter')
  }
  await enter('take')
  await expect(page.locator('.hk-setup .hk-big')).toBeDisabled()
  await enter('cd PC3')
  await expect(page.getByLabel('Current machine')).toHaveValue('5')
  await enter('put')
  await expect(page.locator('.hk-setup .hk-big')).toBeEnabled()
  await enter('open firewall')
  await page.locator('.hk-browser button').first().click()
  await expect(page.locator('.hk-card.firewall').first()).toContainText('PC 3')
  await page.locator('.hk-dock').getByText('Files').click()
  await expect(page.locator('.hk-browser details')).toHaveCount(2)
  await page.locator('.hk-setup .hk-big').click()
  await expect(page.locator('.hk')).toHaveAttribute('data-phase', 'play')
  await page.keyboard.press('t')
  await enter('unlock')
  await expect(page.locator('.hk-lock')).toBeVisible()
  await unlock(page)
  await expect(page.locator('.hk-lock')).toHaveCount(0)
  await enter('ls')
  await expect(page.getByRole('log')).toContainText('Switch A')
  await input.press('Escape')
  await expect(node(page, 'Router')).toHaveClass(/open/)
})
