import { test, expect } from '@playwright/test'
import {
  button,
  click,
  createParty,
  gather,
  joinByCode,
  launch,
  leave,
  party,
  play,
  setup,
  stepOut,
  tab,
} from './hub'

test('profile, friends, party codes, rejoining and blocking', async ({ browser, baseURL }) => {
  const a = await browser.newPage({ baseURL }),
    b = await browser.newPage({ baseURL })
  try {
    await Promise.all([a.goto('/'), b.goto('/')])
    await a.locator('.identity').click()
    const id = (await a.locator('.dialog .soft').first().innerText()).trim().slice(1)
    await a.getByLabel('Nickname').fill('Maia')
    await click(a, 'Save profile')
    await click(a, 'Add to favorites · Studio 16')
    await click(a, 'Favorites')
    await expect(a.locator('article')).toHaveCount(1)
    await click(b, 'Friends')
    await b.getByLabel('Friend ID').fill(id)
    await click(b, 'Add')
    await expect(b.getByText('Request sent', { exact: true })).toBeVisible()
    await click(b, 'Close')
    await click(a, 'Notifications')
    await click(a, 'Accept')
    await click(a, 'Close')
    await expect(b.locator('.onlineStrip')).toContainText('Maia')
    await a.locator('.identity').click()
    await click(a, 'Save my account')
    await a.getByLabel('Password').fill('password-for-local-tests-' + id)
    await click(a, 'Create account')
    await expect(a.locator('.identity')).toContainText('Maia')
    await expect(button(a, 'Remove from favorites · Studio 16')).toBeVisible()
    const expired = await createParty(a)
    await click(a, 'New code')
    await expect(a.getByTestId('invite-code')).not.toHaveText(expired)
    const code = await a.getByTestId('invite-code').innerText()
    await joinByCode(b, expired)
    await expect(b.getByRole('dialog').getByRole('status')).toContainText('revoked')
    await b.getByLabel('Invite code').fill(code)
    await click(b, 'Join')
    await expect(b.getByRole('dialog')).toHaveCount(0)
    await party(a, 2)
    await a.locator('[data-pick=studio16]').click()
    await a.getByLabel('Who can join').selectOption('friends')
    await expect(a.locator('.table').getByRole('status')).toHaveText('0 of 1 ready')
    await click(b, 'I’m ready')
    await expect(a.locator('.table').getByRole('status')).toHaveText('1 of 1 ready')
    await click(a, 'Start game')
    await expect(b.locator('.s16')).toBeVisible()
    await stepOut(b)
    await expect(b.locator('.liveGame')).toContainText('Studio 16 is on now with 1 player')
    await click(b, 'Join the game')
    await expect(b.locator('.s16')).toBeVisible()
    await stepOut(b)
    await click(b, 'Leave party')
    await tab(b, 'Games')
    await b.locator('.onlineStrip').getByRole('button', { name: 'Join', exact: true }).click()
    await expect(b.locator('.s16')).toBeVisible()
    await stepOut(b)
    await click(b, 'Leave party')
    await click(b, 'Friends')
    // Friends have a tab of their own, next to the one that adds new ones.
    const people = b.getByRole('tabpanel', { name: 'My friends (1)' })
    await expect(people.getByRole('region', { name: 'Playing now' })).toContainText('Maia')
    await expect(b.getByLabel('Friend ID')).toHaveCount(0)
    await b.getByRole('tab', { name: 'Add friends' }).click()
    await expect(b.getByLabel('Friend ID')).toBeVisible()
    await b.getByRole('tab', { name: 'My friends (1)' }).click()
    if (process.env.SHOT) await b.screenshot({ path: process.env.SHOT })
    await click(b, 'Profile of Maia')
    await click(b, 'Block')
    await tab(b, 'Games')
    await expect(b.locator('.onlineStrip')).toHaveCount(0)
    await expect(a.locator('.gamebar')).toContainText('1/6')
  } finally {
    await a.close()
    await b.close()
  }
})

test('owner and members see their own party, and latecomers play or watch', async ({ browser, baseURL }) => {
  const pages = await Promise.all([0, 1, 2].map(() => browser.newPage({ baseURL })))
  const [owner, member, late] = pages
  const errors: string[] = []
  pages.forEach((p) => p.on('pageerror', (e) => errors.push(e.message)))
  try {
    await Promise.all(pages.map((p) => p.goto('/')))
    const code = await createParty(owner, 'costa')
    // Create party on a game puts that game on the table.
    await expect(owner.getByRole('region', { name: 'Picked game' })).toContainText('Coast Rush')
    await joinByCode(member, code, 'Milo')
    await expect(member.locator('.party')).toHaveAttribute('data-view', 'member')
    await expect(member.getByRole('region', { name: 'Picked game' })).toContainText('Coast Rush')
    await expect(button(member, 'Start game')).toHaveCount(0)
    await expect(member.getByLabel('Who can join')).toHaveCount(0)
    await expect(member.locator('.tableSetup select')).toHaveCount(0)
    // Settings reach the members at once.
    await owner.getByLabel('Circuit').selectOption({ index: 1 })
    const circuit = (await owner.getByLabel('Circuit').locator('option').nth(1).innerText()).trim()
    await expect(member.locator('.tableSetup')).toContainText('Circuit ' + circuit)
    await member.locator('[data-pick=studio16]').click()
    await expect(owner.locator('[data-pick=studio16] .fans')).toBeVisible()
    await click(owner, 'Start game')
    for (const p of [owner, member]) await expect(p.locator('.tach')).toBeVisible({ timeout: 30000 })
    // A race has a fixed grid. The newcomer watches until the next one.
    await joinByCode(late, code)
    const watching = late.locator('.spectating')
    await expect(watching).toContainText('You play from the next round')
    await expect(late.locator('.tach')).toBeVisible({ timeout: 30000 })
    await expect(watching.locator('b')).toHaveText('Neko')
    await click(late, 'Next player')
    await expect(watching.locator('b')).toHaveText('Milo')
    await expect(button(late, 'Change game')).toHaveCount(0)
    await click(owner, 'Change game')
    await click(owner, 'Back to the party with everyone')
    for (const p of pages) await expect(p.locator('.party')).toBeVisible()
    await party(owner, 3)
    await expect(owner.locator('.toast')).toHaveCount(0)
    await click(owner, 'Start game')
    await expect(late.locator('.tach')).toBeVisible({ timeout: 30000 })
    await expect(watching).toHaveCount(0)
    await gather(owner)
    // A studio session is open to everyone at any moment.
    await click(late, 'Leave party')
    await launch(owner, 'studio16')
    await expect(member.locator('.s16')).toBeVisible()
    await late.goto('/#/join/' + code + '/party')
    await late.reload()
    await click(late, 'Join')
    await expect(late.locator('.s16')).toBeVisible()
    await expect(watching).toHaveCount(0)
    await expect(owner.locator('.gamebar')).toContainText('3/6')
    expect(errors).toEqual([])
  } finally {
    await Promise.all(pages.map((p) => p.close()))
  }
})

test('the owner can hand the party over and step out of a game alone', async ({ browser, baseURL }) => {
  const a = await browser.newPage({ baseURL }),
    b = await browser.newPage({ baseURL })
  try {
    await Promise.all([a.goto('/'), b.goto('/')])
    await joinByCode(b, await createParty(a, 'studio16'))
    await party(a, 2)
    await click(a, 'Start game')
    for (const p of [a, b]) await expect(p.locator('.s16')).toBeVisible()
    await click(a, 'Leave')
    await click(a, 'Leave alone')
    await expect(a.locator('.liveGame')).toContainText('Studio 16 is on now with 1 player')
    await expect(button(a, 'Start game')).toBeDisabled()
    await expect(b.locator('.s16')).toBeVisible()
    await click(a, 'Join the game')
    await expect(a.locator('.s16')).toBeVisible()
    await gather(a)
    await expect(b.locator('.party')).toBeVisible()
    await a.getByRole('button', { name: /^Make .* the owner$/ }).click()
    await expect(a.locator('.party')).toHaveAttribute('data-view', 'member')
    await expect(b.locator('.party')).toHaveAttribute('data-view', 'owner')
    await launch(b, 'studio16')
    for (const p of [a, b]) await expect(p.locator('.s16')).toBeVisible()
  } finally {
    await Promise.all([a.close(), b.close()])
  }
})

test('a five-person party can access invitations on narrow screens', async ({ browser, baseURL }) => {
  const pages = await Promise.all(Array.from({ length: 5 }, () => browser.newPage({ baseURL })))
  const [a, ...others] = pages
  try {
    await Promise.all(pages.map((p) => p.goto('/')))
    const code = await createParty(a, 'ocean')
    await Promise.all(others.map((p) => joinByCode(p, code)))
    await party(a, 5)
    await expect(a.locator('.roster li')).toHaveCount(5)
    for (const width of [1366, 1024, 390]) {
      await a.setViewportSize({ width, height: 844 })
      await expect(button(a, 'Copy invite link')).toBeVisible()
      await expect(button(a, 'Start game')).toBeVisible()
      const layout = await a.evaluate(() => ({
        scroll: document.documentElement.scrollWidth,
        gaps: [...document.querySelectorAll('.roster li')].map(
          (e) =>
            e.lastElementChild!.getBoundingClientRect().left -
            e.firstElementChild!.getBoundingClientRect().right,
        ),
      }))
      expect(layout.scroll).toBeLessThanOrEqual(width)
      for (const gap of layout.gaps) expect(gap).toBeGreaterThanOrEqual(0)
    }
    await tab(a, 'Games')
    await expect(a.locator('.partyBar')).toContainText('Up next: OceanSurvival')
    await a.locator('.partyBar').click()
    await expect(a.locator('.party')).toBeVisible()
  } finally {
    await Promise.all(pages.map((p) => p.close()))
  }
})

test('Play asks who is playing: alone nobody can join, with friends there is a code', async ({
  browser,
  baseURL,
}) => {
  const a = await browser.newPage({ baseURL }),
    b = await browser.newPage({ baseURL })
  try {
    await Promise.all([a.goto('/'), b.goto('/')])
    const dialog = await setup(a, 'studio16')
    await expect(dialog.getByRole('radio', { name: /^Just me/ })).toHaveAttribute('aria-checked', 'true')
    await expect(dialog.getByLabel('Who can join')).toHaveCount(0)
    await click(a, 'Close')
    await play(a, 'studio16')
    await expect(a.locator('.s16')).toBeVisible()
    await expect(button(a, 'Change game')).toHaveCount(0)
    await leave(a)
    await expect(a.getByTestId('party-size')).toHaveCount(0)
    await play(a, 'studio16', 'friends')
    await expect(a.locator('.s16')).toBeVisible()
    await click(a, 'Invite')
    const code = await a.getByTestId('invite-code').innerText()
    await click(a, 'Close')
    await joinByCode(b, code)
    await expect(b.locator('.s16')).toBeVisible()
    await gather(a)
    await party(b, 2)
  } finally {
    await Promise.all([a.close(), b.close()])
  }
})

test('practice starts solo and returns to the hub', async ({ page: p }) => {
  await p.goto('/')
  await play(p, 'fifth-line')
  await expect(p.locator('.qc-ammo b')).toHaveText('5')
  await click(p, 'Click to play')
  await p.keyboard.press('t')
  await expect(p.locator('.qc-gate b')).toHaveText('1 / 6')
  await p.keyboard.press('x')
  await expect(p.locator('.qc-racing.invite')).toBeVisible()
  await p.evaluate(() => document.exitPointerLock?.())
  await p.keyboard.press('Escape')
  await leave(p)
  await expect(p.locator('canvas')).toHaveCount(0)
})
