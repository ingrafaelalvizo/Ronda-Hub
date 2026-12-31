import { test, expect, type Page } from '@playwright/test'
import { color } from '../../games/roulette/rules'

const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
async function play(p: Page, id: string) {
  await p.goto('/')
  await button(p, 'Gambling').click()
  await p
    .locator('[data-game=' + id + ']')
    .getByText('Play', { exact: true })
    .click()
  await expect(p.getByRole('dialog').getByLabel('Match')).toHaveCount(0)
  await button(p, 'Practice solo').click()
  await expect(p.locator('.cs-game, .bj-table')).toBeVisible()
}
test('Roulette accepts chip drags, outside bets and a wheel flick, then pays the matching pocket', async ({
  page,
}) => {
  await play(page, 'roulette')
  await button(page, 'Select $100').dragTo(button(page, 'Bet Red'))
  await expect(page.locator('.rl-stake b')).toHaveText('$100')
  await button(page, 'Bet 2nd 12').click()
  await expect(page.locator('.rl-stake b')).toHaveText('$200')
  await button(page, 'Bet 2nd 12').click({ button: 'right' })
  await expect(page.locator('.rl-stake b')).toHaveText('$100')
  const rect = (await page.locator('.rl-wheel').boundingBox())!
  await page.mouse.move(rect.x + rect.width * 0.25, rect.y + rect.height * 0.55)
  await page.mouse.down()
  await page.mouse.move(rect.x + rect.width * 0.75, rect.y + rect.height * 0.55, { steps: 12 })
  await page.mouse.up()
  await expect(page.locator('.rl-room')).toHaveAttribute('data-phase', 'spin')
  await expect(page.locator('.rl-room')).toHaveAttribute('data-phase', 'result')
  const n = Number(await page.locator('.rl-headline b').innerText())
  await expect(page.locator('.rl-headline')).toContainText(color(n))
  await expect(page.locator('.cs-bank strong')).toHaveText(color(n) === 'red' ? '$1,100' : '$900')
  await expect(button(page, 'Bet ' + n)).toHaveAttribute('data-hit', 'true')
  await button(page, 'Next spin').click()
  await button(page, 'Rebet').click()
  await expect(page.locator('.rl-stake b')).toHaveText('$100')
})
test('Plinko settles two bursts and accepts more drops at the same table', async ({ page }) => {
  await play(page, 'plinko')
  await button(page, 'Wild').click()
  await button(page, 'Left lane').click()
  await button(page, '5').click()
  await button(page, 'Drop 5 · $250').click()
  await expect(page.locator('.pl-record>div')).toHaveCount(5)
  await button(page, 'Steady').click()
  await button(page, '3').click()
  await button(page, 'Drop 3 · $150').click()
  await expect(page.locator('.pl-info')).toContainText('8 balls dropped')
  await expect(page.locator('.pl-info')).toContainText('0 / 10 in play')
  await button(page, 'Drop 3 · $150').click()
  await expect(page.locator('.pl-info')).toContainText('11 balls dropped')
  await page.screenshot({ path: test.info().outputPath('plinko.png') })
  await button(page, 'Leave').click()
  await expect(button(page, 'End round for everyone')).toHaveCount(0)
  await button(page, 'Leave for home').click()
  await expect(page.locator('.home')).toBeVisible()
})
test('Blackjack offers another deal and only the player leaves the table', async ({ page }) => {
  await play(page, 'blackjack')
  await button(page, 'Deal $50').click()
  const table = page.locator('.bj-table')
  await expect(table).toHaveAttribute('data-phase', /play|dealer|result/)
  if ((await table.getAttribute('data-phase')) === 'play')
    await table.locator('.bj-controls button').filter({ hasText: 'Stand' }).click()
  await button(page, 'Next deal').click()
  await expect(page.locator('.bj-meta')).toContainText('Deal 2')
  await expect(button(page, 'Deal $50')).toBeEnabled()
  await button(page, 'Leave').click()
  await expect(button(page, 'End round for everyone')).toHaveCount(0)
  await button(page, 'Leave for home').click()
  await expect(page.locator('.home')).toBeVisible()
})
async function startPoker(a: Page, b: Page) {
  await a.goto('/')
  await button(a, 'Invite').click()
  const code = await a.getByTestId('invite-code').innerText()
  await button(a, 'Close').click()
  await b.goto('/#/join/' + code + '/party')
  await button(b, 'Join').click()
  await expect(a.locator('.group .sectionTitle b')).toHaveText('2')
  await a.locator('[data-game=poker]').getByText('Play', { exact: true }).click()
  await button(a, 'Start game').click()
  for (const p of [a, b]) await expect(p.locator('.pk-seat .bj-back')).toHaveCount(2)
}
test('an all-in settles before the next hand revives a busted player automatically', async ({
  browser,
  baseURL,
}) => {
  const a = await browser.newPage({ baseURL }),
    b = await browser.newPage({ baseURL })
  try {
    await startPoker(a, b)
    await button(a, 'All in').click()
    await button(a, 'All in $1,000').click()
    await button(b, 'Call all in $980').click()
    for (const p of [a, b]) await expect(button(p, 'Next hand')).toBeVisible()
    const banks = await Promise.all([a, b].map((p) => p.locator('.cs-bank strong').innerText()))
    const lost = banks.indexOf('$0')
    if (lost !== -1) {
      expect(banks[1 - lost]).toBe('$2,000')
      await expect([a, b][lost].locator('.pk-dock')).toContainText('Revive with $1,000 next hand')
      const player = [a, b][lost]
      await player.screenshot({ path: test.info().outputPath('revive.png') })
      await player.setViewportSize({ width: 390, height: 844 })
      await player.screenshot({ path: test.info().outputPath('revive-phone.png') })
      await player.setViewportSize({ width: 1366, height: 768 })
    } else expect(banks).toEqual(['$1,000', '$1,000'])
    await expect(a.locator('.pk-top')).toContainText('Hand 2', { timeout: 18000 })
    if (lost !== -1) await expect([a, b][lost].locator('.toast')).toContainText('Revived with $1,000')
    await expect(a.locator('.cs-bank strong')).toHaveText(banks[0] === '$2,000' ? '$1,980' : '$980')
    await expect(b.locator('.cs-bank strong')).toHaveText(banks[1] === '$2,000' ? '$1,990' : '$990')
    await expect(button(b, 'Call $10')).toBeEnabled()
  } finally {
    await Promise.all([a.close(), b.close()])
  }
})
test('Poker keeps private cards hidden and deals a full heads-up showdown', async ({ browser, baseURL }) => {
  const a = await browser.newPage({ baseURL }),
    b = await browser.newPage({ baseURL })
  try {
    await startPoker(a, b)
    await button(a, 'Raise to $40').click()
    await button(b, 'Call $20').click()
    for (const n of [3, 4, 5]) {
      await expect(a.locator('.pk-community .bj-card')).toHaveCount(n)
      await button(b, 'Check').click()
      await button(a, 'Check').click()
    }
    for (const p of [a, b]) {
      await expect(p.locator('.pk-seat .bj-back')).toHaveCount(0)
      await button(p, 'Next hand').click()
    }
    await expect(b.locator('.pk-top')).toContainText('Hand 2')
    await button(b, 'Fold').click()
    await expect(a.locator('.pk-street')).toContainText('You')
    await button(a, 'Switch game').click()
    await a.getByRole('dialog').getByText('Plinko', { exact: true }).click()
    await button(a, 'Suggest to party').click()
    await button(b, 'Yes').click()
    for (const p of [a, b]) await expect(p.locator('.pl-room')).toBeVisible()
    await button(a, 'Leave').click()
    await button(a, 'Leave for home').click()
    await button(b, 'Drop 1 · $50').click()
    await expect(b.locator('.pl-info')).toContainText('1 ball dropped')
  } finally {
    await a.close()
    await b.close()
  }
})
test('a late poker guest joins next hand and plays on with bots when the host leaves', async ({
  browser,
  baseURL,
}) => {
  const a = await browser.newPage({ baseURL }),
    b = await browser.newPage({ baseURL })
  try {
    await Promise.all([a.goto('/'), b.goto('/')])
    await a.locator('[data-game=poker]').getByText('Create room', { exact: true }).click()
    await a.getByRole('dialog').getByRole('button', { name: 'Create room', exact: true }).click()
    await button(a, 'Invite friends').click()
    const code = await a.getByTestId('invite-code').innerText()
    await button(a, 'Close').click()
    await button(a, 'Start game').click()
    await expect(a.locator('.pk-actions')).toBeVisible()
    await button(b, 'Join with code').click()
    await b.getByLabel('Invite code').fill(code)
    await button(b, 'Join').click()
    await expect(b.locator('.pk-name')).toContainText('Joining next hand')
    await expect(b.locator('.pk-self .bj-card')).toHaveCount(0)
    await button(a, 'Fold').click()
    await expect(button(a, 'Next hand')).toBeVisible({ timeout: 45000 })
    await button(a, 'Next hand').click()
    await expect(b.locator('.pk-self .bj-card')).toHaveCount(2)
    await expect(b.locator('.pk-seat')).toHaveCount(1)
    await button(a, 'Leave').click()
    await expect(button(a, 'End round for everyone')).toHaveCount(0)
    await button(a, 'Leave for home').click()
    await button(b, 'Next hand').click()
    await expect(b.locator('.pk-seat')).toHaveCount(3)
    await expect(b.locator('.pk-top')).toContainText('Hand 3')
  } finally {
    await Promise.all([a.close(), b.close()])
  }
})
