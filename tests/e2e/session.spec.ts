import { test, expect, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'
const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
const click = (p: Page, name: string) => button(p, name).click()
async function photo(p: Page, id: string) {
  await p.evaluate(async () => {
    await Promise.all([...document.images].map((img) => img.decode()))
    await document.fonts.ready
  })
  await p.screenshot({ path: '.tmp/flow/' + id + '.jpg', quality: 91 })
}
async function join(p: Page, name: string, avatar: number, code?: string) {
  if (code) {
    await p.goto('/')
    await click(p, 'Join with code')
    await p.getByLabel('Invite code').fill(code)
    await p.getByLabel('Also join the room').check()
  }
  await p.getByLabel('Your nickname').fill(name)
  await click(p, 'Avatar ' + avatar)
  await click(p, 'Join')
  await expect(p.locator('.s16')).toBeVisible()
}
async function propose(p: Page, b: Page, game: string) {
  await click(p, 'Switch game')
  await p.getByRole('dialog').getByText(game, { exact: true }).click()
  await click(p, 'Suggest to party')
  await click(b, 'Yes')
}
test('three guests record, export, reconnect and switch games together', async ({ browser, baseURL }) => {
  const pages = await Promise.all(
    [1, 2, 3].map(async () =>
      browser.newPage({
        baseURL,
        viewport: { width: 1366, height: 768 },
        permissions: ['clipboard-write', 'clipboard-read'],
      }),
    ),
  )
  const errors: string[] = []
  pages.forEach((p) => p.on('pageerror', (e) => errors.push(e.message)))
  const [a, b, c] = pages
  try {
    await a.goto('/')
    await a.locator('[data-game=studio16]').getByText('Play', { exact: true }).click()
    await click(a, 'Start game')
    await expect(a.locator('.s16')).toBeVisible()
    await click(a, 'Invite')
    await a.getByLabel('Include party invite').check()
    const code = await a.getByTestId('invite-code').innerText()
    await click(a, 'Copy link')
    const url = await a.evaluate(() => navigator.clipboard.readText())
    expect(url).toBe(baseURL + '/#/join/' + code + '/party')
    await click(a, 'Close')
    await b.goto(url)
    await join(b, 'Luna', 2)
    await join(c, 'River', 3, code)
    for (const p of pages) await expect(p.locator('.gamebar')).toContainText('3/6')
    console.log('Three profiles connected by link and code')
    await Promise.all(pages.map((p, i) => click(p, ['Piano', 'Bass', 'Guitar'][i])))
    await Promise.all([a, b].map((p) => click(p, 'Record')))
    await Promise.all([a, b].map((p) => expect(button(p, 'Finish take')).toBeVisible()))
    await a.waitForTimeout(450)
    for (const key of ['a', 's', 'd', 'f']) {
      await Promise.all([a, b].map((p) => p.keyboard.down(key)))
      await a.waitForTimeout(135)
      if (key === 'd') await photo(a, 'studio')
      await Promise.all([a, b].map((p) => p.keyboard.up(key)))
    }
    await Promise.all([a, b].map((p) => click(p, 'Finish take')))
    await expect(a.locator('.s16-dot')).toHaveCount(0)
    await click(a, 'Stop')
    await click(a, 'Save')
    await c.reload()
    await click(c, 'Edit')
    await expect(c.locator('.s16-lanes button i')).toHaveCount(8)
    await photo(c, 'editor')
    await click(b, 'Export')
    await b.getByLabel('Let the party export').click()
    await expect(b.getByLabel('Let the party export')).toBeChecked()
    await click(a, 'Export')
    await expect(a.locator('.s16-panel')).toContainText('Allowed')
    const file = a.waitForEvent('download')
    await click(a, 'Stereo WAV mix')
    const buffer = await readFile(await (await file).path())
    expect(buffer.toString('ascii', 0, 4)).toBe('RIFF')
    expect(buffer.readUInt16LE(22)).toBe(2)
    const seconds = (buffer.length - 44) / buffer.readUInt32LE(28)
    expect(seconds).toBeGreaterThan(17)
    const pcm = new Int16Array(buffer.buffer, buffer.byteOffset + 44, (buffer.length - 44) / 2)
    expect(pcm.some((n) => Math.abs(n) > 400)).toBe(true)
    console.log('Eight notes, stereo mix, seconds', seconds)
    await propose(a, b, 'Fifth Line')
    for (const p of pages) await expect(p.locator('.qc-ammo b')).toHaveText('5')
    await a.bringToFront()
    await click(a, 'Click to play')
    await a.waitForTimeout(350)
    await a.mouse.click(683, 394)
    await expect(a.locator('.qc-ammo b')).toHaveText('4')
    await a.keyboard.down('e')
    await a.waitForTimeout(350)
    await photo(a, 'arena')
    await a.keyboard.up('e')
    await a.evaluate(() => document.exitPointerLock())
    console.log('Took shot in multiplayer')
    if (process.env.LONG_MATCH) {
      await expect(a.getByText('Round complete')).toBeVisible({ timeout: 198000 })
    } else {
      await click(a, 'Leave')
      await click(a, 'End round for everyone')
    }
    await expect(button(a, 'Rematch')).toBeVisible()
    await photo(a, 'results')
    await propose(a, b, 'Studio 16')
    for (const p of pages) {
      await expect(p.locator('.s16')).toBeVisible()
      await click(p, 'Edit')
      await expect(p.locator('.s16-lanes button i')).toHaveCount(8)
      expect(await p.evaluate(() => document.pointerLockElement === null)).toBe(true)
      await click(p, 'Leave')
      await click(p, 'Leave for home')
    }
    await expect(a.locator('.group')).toContainText('3')
    await a.locator('[data-game=studio16]').getByText('Play', { exact: true }).click()
    await click(a, 'Start game')
    await click(a, 'Edit')
    await expect(a.locator('.s16-lanes button i')).toHaveCount(8)
    expect(errors).toEqual([])
  } catch (error) {
    console.error('page errors', errors)
    await Promise.all(
      pages.map(async (p, i) => {
        await photo(p, 'problem-' + i)
        console.log((await p.locator('body').innerText()).slice(0, 360))
      }),
    )
    throw error
  } finally {
    await Promise.all(pages.map((p) => p.close()))
  }
})
