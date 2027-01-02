import { expect, test, type WebSocketRoute } from '@playwright/test'
import { leave, play, setup } from './hub'

test('GalaxyKeepers stays playable without a hub connection in local solo', async ({ page, context }) => {
  const sent: string[] = []
  let socket: WebSocketRoute | undefined
  await page.routeWebSocket('**/ws', (ws) => {
    socket = ws
    const upstream = ws.connectToServer()
    ws.onMessage((data) => {
      sent.push(JSON.parse(data.toString()).type)
      upstream.send(data)
    })
  })
  await page.goto('/')
  const dialog = await setup(page, 'galaxykeepers')
  await dialog.getByText('Connection', { exact: true }).click()
  await expect(page.getByRole('combobox', { name: 'Where the game runs' })).toHaveValue('local')
  await dialog.getByRole('button', { name: 'Play', exact: true }).click()
  await expect(page.locator('.gamebar')).toContainText('Solo · local')
  await expect(page.locator('.gk-card.is-on')).toContainText('Tech', { timeout: 30000 })
  await context.setOffline(true)
  await socket!.close({ code: 1011 })
  await page.getByRole('button', { name: /Join the crew/ }).click()
  await expect(page.locator('.gk-arm')).toContainText('Unarmed')
  await expect(page.locator('.reconnect')).toHaveCount(0)
  expect(sent).not.toContain('create')
  expect(sent).not.toContain('game')
  await leave(page)
  await context.setOffline(false)
  await expect(page.locator('.reconnect')).toHaveCount(0)
})

test('letting friends join always opens a party that they can reach', async ({ page }) => {
  await page.goto('/')
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  const dialog = await setup(page, 'galaxykeepers')
  await dialog.getByRole('radio', { name: /^Friends can join/ }).click()
  await dialog.getByText('Connection', { exact: true }).click()
  const host = page.getByRole('combobox', { name: 'Where the game runs' })
  await expect(host).toHaveValue('online')
  await expect(host.locator('option')).toHaveText(['In my browser', 'On the Ronda server'])
  await dialog.getByRole('button', { name: 'Play', exact: true }).click()
  await expect(page.locator('.gk-card.is-on')).toBeVisible({ timeout: 30000 })
  await expect(page.locator('.gamebar')).not.toContainText('Solo · local')
  await button('Invite').click()
  await expect(page.getByTestId('invite-code')).toHaveText(/^[A-Z0-9]{6}$/)
})

test('Beyonders launches a pilot in local solo', async ({ page }) => {
  test.setTimeout(90000)
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('/')
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  await play(page, 'beyonders')
  await expect(page.locator('.gamebar')).toContainText('Solo · local')
  await page.getByRole('button', { name: /^Continue as / }).click({ timeout: 45000 })
  await button('Enter the galaxy').click()
  await expect(page.locator('.by-purse')).toContainText('Recruit', { timeout: 15000 })
  expect(errors).toEqual([])
})

test('Hollowdeep and Poor Norbert run in local solo', async ({ page }) => {
  test.setTimeout(90000)
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('/')
  await play(page, 'cavern')
  await expect(page.locator('.gamebar')).toContainText('Solo · local')
  await expect(page.locator('.cv-metres')).toContainText('m deep', { timeout: 30000 })
  await expect(page.locator('.cv-load')).toHaveCount(0, { timeout: 30000 })
  await page.keyboard.press('Tab')
  await expect(page.getByRole('heading', { name: 'Your pack' })).toBeVisible()
  await page.getByRole('button', { name: 'Rope', exact: true }).click()
  await expect(page.locator('.cv-pack aside')).toContainText('Not tested')
  // Any item can hang on the belt, and the choice is remembered.
  await page.getByRole('button', { name: /^Place 1:/ }).click()
  await expect(page.getByRole('button', { name: 'Place 1: Rope' })).toBeVisible()
  await page
    .getByRole('button', { name: 'Glowstick', exact: true })
    .dragTo(page.getByRole('button', { name: /^Place 5:/ }))
  await expect(page.getByRole('button', { name: 'Place 5: Glowstick' })).toBeVisible()
  // The trip ends with dynamite, then the results show the depth.
  await page.getByRole('button', { name: 'End the trip' }).click()
  await page.getByRole('button', { name: 'Light it' }).click()
  await expect(page.locator('.cv-end')).toContainText('You', { timeout: 15000 })
  // The results give the mouse back, so Leave can be clicked.
  await expect.poll(() => page.evaluate(() => document.pointerLockElement === null)).toBe(true)
  await leave(page)
  await play(page, 'buddy')
  await expect(page.locator('.gamebar')).toContainText('Solo · local')
  await expect(page.getByText('Fully stuffed')).toBeVisible({ timeout: 30000 })
  await leave(page)
  expect(errors).toEqual([])
})
