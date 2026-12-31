import { test, expect, type Page } from '@playwright/test'
const click = (p: Page, name: string) => p.getByRole('button', { name, exact: true }).click()
test('three musicians compare a remix and recover a saved project', async ({ browser, baseURL }) => {
  const pages = await Promise.all(
    [0, 1, 2].map(() => browser.newPage({ baseURL, viewport: { width: 1366, height: 768 } })),
  )
  const [a, b, c] = pages
  try {
    await a.goto('/')
    await a.locator('[data-game=studio16]').getByText('Play', { exact: true }).click()
    await click(a, 'Start game')
    await click(a, 'Invite')
    const code = await a.getByTestId('invite-code').innerText()
    await click(a, 'Close')
    for (const [i, p] of [b, c].entries()) {
      await p.goto('/#/unirse/' + code)
      await p.getByLabel('Your nickname').fill(i ? 'G' : 'Mina')
      await click(p, 'Join')
      await p.locator('.s16').waitFor()
    }
    await expect(a.getByTitle('Relay challenge')).toHaveCount(0)
    await click(a, 'Input 1')
    await click(a, 'Record')
    await expect(a.locator('.s16-dot')).toHaveCount(1)
    await a.waitForTimeout(2000)
    await click(a, 'Finish take')
    await expect(a.locator('.s16-dot')).toHaveCount(0)
    await click(b, 'Drums')
    await click(b, 'Record')
    await expect(b.locator('.s16-dot')).toHaveCount(1)
    await b.waitForTimeout(450)
    await b.keyboard.press('a', { delay: 170 })
    await b.keyboard.press('f', { delay: 170 })
    await click(b, 'Finish take')
    await expect(b.locator('.s16-dot')).toHaveCount(0)
    await click(c, 'Piano')
    await click(c, 'Record')
    await c.waitForTimeout(450)
    await c.keyboard.press('f', { delay: 170 })
    await click(c, 'Finish take')
    await expect(c.locator('.s16-dot')).toHaveCount(0)
    await click(b, 'Input 1')
    await click(b, 'Mixer')
    await click(b, 'Solo')
    await expect(b.getByRole('button', { name: 'Solo', exact: true })).toHaveAttribute('aria-pressed', 'true')
    await click(a, 'Mixer')
    await expect(a.getByRole('button', { name: 'Solo', exact: true })).toHaveAttribute('aria-pressed', 'true')
    await click(b, 'Solo')
    await expect(a.getByRole('button', { name: 'Solo', exact: true })).toHaveAttribute(
      'aria-pressed',
      'false',
    )
    await b.screenshot({ path: '.tmp/flow/remix.jpg', quality: 90 })
    await a.locator('.s16-panel').getByTitle('Close').click()
    await click(a, 'Stop')
    await expect(a.locator('.s16-footer')).toContainText('8 bars')
    await a.getByTitle('Project details').click()
    await a.getByLabel('Project name').fill('Última versión')
    await click(a, 'Save project')
    await expect(a.locator('.s16-footer')).toContainText('Última versión')
    for (const p of [c, b, a]) {
      await click(p, 'Leave')
      await click(p, 'Leave for home')
      await p.locator('.home').waitFor()
    }
    await click(a, 'Details for Studio 16')
    await click(a, 'Saved versions')
    await expect(a.locator('dialog')).toContainText('Última versión')
    await a.getByRole('button', { name: 'Restore', exact: true }).last().click()
    await click(a, 'Restore version')
    await expect(a.getByRole('dialog')).toHaveCount(0)
    await a.locator('[data-game=studio16]').getByText('Play', { exact: true }).click()
    await click(a, 'Start game')
    await expect(a.locator('.s16-footer')).toContainText('Session 01')
  } finally {
    await Promise.all(pages.map((p) => p.close()))
  }
})
