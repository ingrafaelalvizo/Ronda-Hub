import { expect, test, type Page } from '@playwright/test'
import { spawn, type ChildProcess } from 'node:child_process'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { fakeFirebase } from '../fake-firebase'

// Its own server and a fake Firebase on this computer. Nothing here can reach the real project.
const port = Number(process.env.E2E_PORT || 3458) + 1000,
  url = 'http://127.0.0.1:' + port
const site = resolve(process.env.E2E_SITE || '.')
const data = 'e2e-accounts-' + port + '-' + Date.now()
let fake: Awaited<ReturnType<typeof fakeFirebase>>, server: ChildProcess
async function start() {
  server = spawn(
    process.execPath,
    [
      '--import',
      pathToFileURL(resolve('node_modules/tsx/dist/loader.mjs')).href,
      resolve('apps/server/index.ts'),
    ],
    {
      cwd: site,
      windowsHide: true,
      stdio: 'ignore',
      env: {
        ...process.env,
        HOST: '127.0.0.1',
        PORT: String(port),
        DATA_DIR: resolve('.tmp', data),
        APP_ORIGIN: url,
        RONDA_FIREBASE_ENABLED: '1',
        RONDA_FIREBASE_API_KEY: 'fake-key',
        RONDA_FIREBASE_TEST_URL: fake.url,
        RONDA_TEST_EMAILS: '',
      },
    },
  )
  await expect
    .poll(
      () =>
        fetch(url + '/health').then(
          (r) => r.ok,
          () => false,
        ),
      { timeout: 60_000 },
    )
    .toBe(true)
}
async function stop() {
  const closed = new Promise((done) => server.once('exit', done))
  server.kill()
  await closed
}
test.describe.configure({ mode: 'serial' })
test.beforeAll(async () => {
  fake = await fakeFirebase()
  await start()
})
test.afterAll(async () => {
  await stop()
  await fake.close()
})
const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
const photo = (p: Page, name: string) => p.screenshot({ path: '.tmp/accounts/' + name + '.png' })
const docOf = (uid: string) => fake.docs.get(uid)?.fields
const identity = (p: Page) => p.locator('.identity')
const animal = {
  kind: 'fish',
  coat: 3,
  growth: 4200,
  zone: 'open',
  start: 0,
  visited: 0,
  stops: 0,
  meals: 0,
  offDiet: 0,
  prime: false,
}

test('sites without accounts look as they always did', async ({ page }) => {
  await page.goto('/')
  await expect(identity(page)).toBeVisible()
  await expect(button(page, 'Create account')).toHaveCount(0)
  await identity(page).click()
  await expect(button(page, 'Save my account')).toBeVisible()
  await expect(page.getByTestId('sync')).toContainText('Only on this device')
})

test('a guest creates an account, keeps their progress and comes back after a server restart', async ({
  page,
}) => {
  test.setTimeout(150_000)
  const scripts: string[] = [],
    sent: string[] = [],
    errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('request', (r) => {
    if (r.resourceType() === 'script') scripts.push(r.url())
    if (r.url().startsWith(url)) sent.push(r.postData() ?? '')
  })
  await page.goto(url)
  await identity(page).click()
  await expect(page.getByTestId('sync')).toContainText('Only on this device')
  await page.getByLabel('Nickname').fill('Coral')
  await button(page, 'Save profile').click()
  await expect(identity(page)).toContainText('Coral')
  await page.getByRole('button', { name: /^Add to favorites · OceanSurvival/ }).click()
  const guest = (await (await page.request.get(url + '/api/me')).json()).me.id
  // A solo game saved by an older release.
  await page.evaluate(
    ([id, save]) => localStorage.setItem('ronda-solo/' + id + '/ocean', save),
    [guest, JSON.stringify(animal)],
  )
  expect(scripts.filter((s) => s.includes('firebase'))).toEqual([])

  await button(page, 'Create account').click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByLabel('Email')).toBeFocused()
  await dialog.getByLabel('Email').fill('coral@example.com')
  await dialog.getByLabel('Password', { exact: true }).fill('short')
  await photo(page, 'create')
  await dialog.getByRole('button', { name: 'Create my account' }).click()
  expect(fake.accounts.size).toBe(0)
  const secret = 'reef-and-tide-42'
  await dialog.getByLabel('Password', { exact: true }).fill(secret)
  await dialog.getByRole('button', { name: 'Show' }).click()
  await expect(dialog.getByLabel('Password', { exact: true })).toHaveAttribute('type', 'text')
  await dialog.getByLabel('Password', { exact: true }).press('Enter')

  await expect(button(page, 'Create account')).toHaveCount(0, { timeout: 20_000 })
  await expect(identity(page)).toContainText('Coral')
  await identity(page).click()
  await expect(page.getByTestId('sync')).toContainText('not confirmed yet')
  await expect(page.getByTestId('sync').getByRole('status')).toHaveText('Saved', { timeout: 40_000 })
  await photo(page, 'profile')
  await button(page, 'Close').click()
  const { uid } = fake.accounts.get('coral@example.com')!
  await expect
    .poll(() => docOf(uid)?.saves.mapValue.fields.ocean?.stringValue, { timeout: 40_000 })
    .toContain('4200')
  expect(docOf(uid)!.favorites.stringValue).toBe('ocean')
  expect(sent.join()).not.toContain(secret)
  const me = async () => (await (await page.request.get(url + '/api/me')).json()).me
  expect((await me()).id).toBe(guest)

  // The account outlives a restart without typing anything.
  await stop()
  await start()
  await page.reload()
  await expect(identity(page)).toContainText('Coral', { timeout: 20_000 })
  expect(await me()).toMatchObject({ id: guest, cloud: true })

  await identity(page).click()
  await button(page, 'Sign out').click()
  await expect(button(page, 'Create account')).toBeVisible({ timeout: 20_000 })
  await expect(identity(page)).not.toContainText('Coral')
  await page.reload()
  await expect(button(page, 'Create account')).toBeVisible()
  expect(errors).toEqual([])
})

test('a second computer signs in with clear errors and decides about its guest games', async ({
  browser,
}) => {
  test.setTimeout(120_000)
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } })
  await page.goto(url)
  await expect(button(page, 'Sign in')).toBeVisible()
  const guest = (await (await page.request.get(url + '/api/me')).json()).me.id
  await page.evaluate(
    ([id, save]) => localStorage.setItem('ronda-solo/' + id + '/ocean', save),
    [guest, JSON.stringify({ ...animal, growth: 6100 })],
  )
  await photo(page, 'phone-home')
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await button(page, 'Sign in').click()
  const dialog = page.getByRole('dialog')
  const tab = (name: string) => dialog.getByRole('tab', { name })
  await expect(tab('Sign in')).toHaveAttribute('aria-selected', 'true')
  await tab('Sign in').focus()
  await page.keyboard.press('ArrowLeft')
  await expect(tab('Create account')).toBeFocused()
  await photo(page, 'phone-create')
  await dialog.getByLabel('Email').fill('coral@example.com')
  await dialog.getByLabel('Password', { exact: true }).fill('anotherpassword')
  await dialog.getByRole('button', { name: 'Create my account' }).click()
  await expect(dialog.getByRole('alert')).toContainText('already has an account')
  await tab('Sign in').click()
  await expect(dialog.getByRole('alert')).toHaveCount(0)
  const submit = dialog.locator('form').getByRole('button', { name: 'Sign in', exact: true })
  await submit.click()
  await expect(dialog.getByRole('alert')).toContainText('not right')
  await photo(page, 'phone-error')
  await dialog.getByRole('button', { name: 'Forgot password?' }).click()
  await expect(dialog.getByText(/reset link is on its way/)).toBeVisible()
  expect(fake.log.at(-1)).toMatchObject({ kind: 'mail', uid: 'PASSWORD_RESET' })
  await photo(page, 'phone-reset')
  await dialog.getByLabel('Password', { exact: true }).fill('reef-and-tide-42')
  await submit.click()
  await expect(dialog.getByRole('heading', { name: 'Your guest games' })).toBeVisible({ timeout: 20_000 })
  await photo(page, 'phone-carry')
  await button(page, 'Add this device’s progress').click()
  const { uid } = fake.accounts.get('coral@example.com')!
  await expect
    .poll(() => docOf(uid)?.saves.mapValue.fields.ocean?.stringValue, { timeout: 40_000 })
    .toContain('6100')
  await page.close()
})

test('Google on 127.0.0.1 explains itself and offers localhost', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 })
  await page.route(/\/assets\/firebase-[^/]+\.js$/, (route) =>
    route.fulfill({
      contentType: 'text/javascript',
      body: `export const google = async () => { throw Object.assign(Error('no'), { code: 'auth/unauthorized-domain' }) }
        export const localhostAddress = async () => 'http://localhost:${port}'`,
    }),
  )
  await page.goto(url + '/#/sign-in')
  await button(page, 'Continue with Google').click()
  await expect(page.getByRole('link', { name: 'Continue on localhost' })).toHaveAttribute(
    'href',
    'http://localhost:' + port + '/#/sign-in',
  )
  await photo(page, 'google')
  await button(page, 'Keep playing as a guest').click()
  await expect(page.locator('.home')).toBeVisible()
  await photo(page, 'home')
})

test('in a browser-hosted room every player keeps their own animal', async ({ browser }) => {
  test.setTimeout(200_000)
  const people: Page[] = []
  const errors: string[] = []
  const save = (uid: string) => {
    const text = docOf(uid)?.saves.mapValue.fields.ocean?.stringValue
    return text ? JSON.parse(text).data : undefined
  }
  const uids = ['host', 'friend'].map((name) => fake.add(name + '@example.com').uid)
  for (const name of ['host', 'friend']) {
    const page = await browser.newPage({ baseURL: url })
    page.on('pageerror', (e) => errors.push(e.message))
    await page.goto('/#/sign-in')
    const dialog = page.getByRole('dialog')
    await dialog.getByLabel('Email').fill(name + '@example.com')
    await dialog.getByLabel('Password', { exact: true }).fill('password1')
    await dialog.getByLabel('Password', { exact: true }).press('Enter')
    await expect(button(page, 'Create account')).toHaveCount(0, { timeout: 20_000 })
    await expect(identity(page)).toBeVisible()
    people.push(page)
  }
  const [host, friend] = people
  // The friend already has an animal in the account.
  const stored = { ...animal, growth: 5200 }
  const reply = await friend.evaluate(
    (data) =>
      fetch('/api/progress/ocean', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ data }),
      }).then((r) => r.status),
    stored,
  )
  expect(reply).toBe(200)
  await host.locator('[data-game="ocean"]').getByText('Create room', { exact: true }).first().click()
  const setup = host.getByRole('dialog')
  await setup.getByRole('combobox', { name: 'Room host' }).selectOption('browser')
  await setup.getByRole('button', { name: 'Create room', exact: true }).click()
  await expect(host.getByTestId('peer-route')).toHaveText('Hosting')
  await button(host, 'Invite friends').click()
  const code = await host.getByTestId('invite-code').innerText()
  await button(host, 'Close').click()
  await friend.goto('/#/join/' + code)
  await friend.reload()
  await button(friend, 'Join').click()
  await expect(friend.getByTestId('peer-route')).toBeVisible()
  await button(friend, 'Use relay').click()
  await button(host, 'Start game').click()
  await expect(friend.getByRole('button', { name: /Resume .*52%/ })).toBeVisible({ timeout: 40_000 })
  await expect(host.getByRole('button', { name: /Hatch as/ })).toBeVisible({ timeout: 40_000 })
  await expect(host.getByRole('button', { name: /Resume/ })).toHaveCount(0)
  await friend.getByRole('button', { name: /Resume .*52%/ }).click()
  await host.getByRole('button', { name: /Hatch as/ }).click()
  await host.waitForTimeout(3000)
  for (const page of [friend, host]) {
    await button(page, 'Leave').click()
    await button(page, 'Leave for home').click()
    await expect(page.locator('.home')).toBeVisible()
  }
  await expect.poll(() => save(uids[0]), { timeout: 45_000 }).toBeTruthy()
  await expect.poll(() => save(uids[1])?.growth, { timeout: 45_000 }).toBeGreaterThanOrEqual(5200)
  expect(save(uids[0]).growth).toBeLessThan(5200)
  expect(errors).toEqual([])
  for (const page of people) await page.close()
})
