import { expect, test, type WebSocketRoute } from '@playwright/test'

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
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  await page.locator('[data-game=galaxykeepers]').getByText('Play', { exact: true }).click()
  await expect(page.getByRole('combobox', { name: 'Connection' })).toHaveValue('local')
  await button('Start game').click()
  await expect(page.locator('.gamebar')).toContainText('Solo · local')
  await expect(page.locator('.gk-card.is-on')).toContainText('Tech', { timeout: 30000 })
  await context.setOffline(true)
  await socket!.close({ code: 1011 })
  await page.getByRole('button', { name: /Join the crew/ }).click()
  await expect(page.locator('.gk-arm')).toContainText('Unarmed')
  await expect(page.locator('.reconnect')).toHaveCount(0)
  expect(sent).not.toContain('create')
  expect(sent).not.toContain('game')
  await button('Leave').click()
  await button('Leave for home').click()
  await expect(page.locator('.home')).toBeVisible()
  await context.setOffline(false)
  await expect(page.locator('.reconnect')).toHaveCount(0)
})

test('creating an invitation always uses an online room', async ({ page }) => {
  await page.goto('/')
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  await page.locator('[data-game=galaxykeepers]').getByText('Play', { exact: true }).click()
  await button('Create room and invite friends').click()
  await expect(page.getByRole('combobox', { name: 'Connection' })).toHaveCount(0)
  await page.getByRole('dialog').getByRole('button', { name: 'Create room', exact: true }).click()
  await expect(button('Invite friends')).toBeVisible()
  await expect(button('Start game')).toBeEnabled()
})

test('Beyonders launches a pilot in local solo', async ({ page }) => {
  test.setTimeout(90000)
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('/')
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  await page.locator('[data-game=beyonders]').getByText('Play', { exact: true }).click()
  await expect(page.getByRole('combobox', { name: 'Connection' })).toHaveValue('local')
  await button('Start game').click()
  await expect(page.locator('.gamebar')).toContainText('Solo · local')
  await page.getByRole('button', { name: /^Continue as / }).click({ timeout: 45000 })
  await button('Enter the galaxy').click()
  await expect(page.locator('.by-purse')).toContainText('Recruit', { timeout: 15000 })
  expect(errors).toEqual([])
})
