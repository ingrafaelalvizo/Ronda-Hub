import { test, expect, type Page } from '@playwright/test'
import { color } from '../../games/roulette/rules'

const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
async function play(p: Page, id: string, rounds: string) {
  await p.goto('/')
  await button(p, 'Gambling').click()
  await p
    .locator('[data-game=' + id + ']')
    .getByText('Play', { exact: true })
    .click()
  await p.getByRole('dialog').getByLabel('Match').selectOption(rounds)
  await button(p, 'Practice solo').click()
  await expect(p.locator('.cs-game')).toBeVisible()
}
test('Roulette accepts chip drags, outside bets and a wheel flick, then pays the matching pocket', async ({
  page,
}) => {
  await play(page, 'roulette', '3')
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
test('Plinko launches two bursts, settles all eight balls and returns scores', async ({ page }) => {
  await play(page, 'plinko', '8')
  await button(page, 'Wild').click()
  await button(page, 'Left lane').click()
  await button(page, '5').click()
  await button(page, 'Drop 5 · $250').click()
  await expect(page.locator('.pl-record>div')).toHaveCount(5)
  await button(page, 'Steady').click()
  await button(page, '3').click()
  await button(page, 'Drop 3 · $150').click()
  await button(page, 'Final scores').click()
  await expect(page.locator('.lobbyPanel')).toContainText('play money')
})
test('Poker keeps private cards hidden and deals a full heads-up showdown', async ({ browser, baseURL }) => {
  const a = await browser.newPage({ baseURL }),
    b = await browser.newPage({ baseURL })
  try {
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
  } finally {
    await a.close()
    await b.close()
  }
})
