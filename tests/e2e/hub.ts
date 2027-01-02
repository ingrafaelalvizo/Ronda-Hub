import { expect, type Page } from '@playwright/test'

// The steps that every spec shares: get into a game alone, or through a party.
export const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
export const click = (p: Page, name: string) => button(p, name).click()
export const poster = (p: Page, game: string) => p.locator('article[data-game="' + game + '"]')
export const tab = (p: Page, name: 'Games' | 'Party') =>
  p.getByRole('navigation').getByRole('button', { name }).click()
const dialog = (p: Page) => p.getByRole('dialog')

// Opens the play dialog of a game on the home page.
export async function setup(p: Page, game: string) {
  await poster(p, game).getByText('Play', { exact: true }).click()
  await expect(dialog(p).getByRole('radiogroup', { name: 'Who is playing?' })).toBeVisible()
  return dialog(p)
}
export async function play(p: Page, game: string, company: 'alone' | 'friends' = 'alone') {
  const d = await setup(p, game)
  await d.getByRole('radio', { name: company === 'alone' ? /^Just me/ : /^Friends can join/ }).click()
  await d.getByRole('button', { name: 'Play', exact: true }).click()
}
// Where a supported game runs, in the play dialog or on the party table.
export async function runs(p: Page, where: 'browser' | 'online') {
  await p.getByText('Connection', { exact: true }).click()
  await p.getByRole('combobox', { name: 'Where the game runs' }).selectOption(where)
}
export async function createParty(p: Page, game?: string) {
  if (game) await poster(p, game).getByText('Create party', { exact: true }).click()
  else {
    await tab(p, 'Party')
    await click(p, 'Create party')
  }
  await expect(p.locator('.party')).toHaveAttribute('data-view', 'owner')
  return p.getByTestId('invite-code').innerText()
}
export async function joinByCode(p: Page, code: string, name?: string) {
  await p.getByRole('banner').getByRole('button', { name: 'Join with code' }).click()
  await p.getByLabel('Invite code').fill(code)
  if (name) await p.getByLabel('Your nickname').fill(name)
  await click(p, 'Join')
}
export const party = (p: Page, size: number) => expect(p.getByTestId('party-size')).toHaveText(String(size))
// The owner puts a game on the table and starts it for everyone.
export async function launch(p: Page, game: string) {
  await p.locator('[data-pick="' + game + '"]').click()
  await expect(p.locator('[data-pick="' + game + '"]')).toHaveAttribute('aria-pressed', 'true')
  await click(p, 'Start game')
}
// The owner ends the current game and everyone returns to the party.
export async function gather(p: Page) {
  await click(p, 'Leave')
  await click(p, 'Back to the party with everyone')
  await expect(p.locator('.party')).toBeVisible()
}
export async function leave(p: Page) {
  await click(p, 'Leave')
  await click(p, 'Leave game')
  await expect(p.locator('.home')).toBeVisible()
}
export async function stepOut(p: Page) {
  await click(p, 'Leave')
  await click(p, 'Back to the party')
  await expect(p.locator('.party')).toBeVisible()
}
