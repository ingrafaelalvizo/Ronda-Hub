import { test, expect, type Page, type WebSocketRoute } from '@playwright/test'
import { button, createParty, gather, joinByCode, party, runs, setup } from './hub'

async function openRoom(host: Page, friend: Page) {
  await host.goto('/')
  const code = await createParty(host, 'galaxykeepers')
  await runs(host, 'browser')
  await friend.goto('/#/join/' + code)
  await button(friend, 'Join').click()
  await party(host, 2)
  await button(host, 'Start game').click()
  await expect(host.getByTestId('peer-route')).toHaveText('Hosting')
  await expect(friend.getByTestId('peer-route')).toHaveAttribute('data-route', 'relay')
  await expect(button(friend, 'Connect directly')).toBeVisible()
}

async function play(host: Page, friend: Page) {
  for (const p of [host, friend]) {
    await expect(p.locator('.gk-card.is-on')).toBeVisible({ timeout: 35000 })
    await p.getByRole('button', { name: /Join the crew/ }).click()
  }
  for (const p of [host, friend])
    await expect(p.locator('.gk-arm')).toContainText('Unarmed', { timeout: 20000 })
  await toggleLight(host, friend)
}

async function toggleLight(host: Page, friend: Page) {
  const id = await friend.evaluate(() => (window as any).__gk.me.id)
  const light = () =>
    host.evaluate((id) => (window as any).__gk.v.crew.find((c: any) => c.id === id).light, id)
  const initial = await light()
  await friend.keyboard.press('f')
  await expect.poll(light).toBe(!initial)
}

for (const direct of [true, false])
  test(
    'browser host runs a private game over ' + (direct ? 'WebRTC' : 'the relay with WebRTC blocked'),
    async ({ browser, baseURL }) => {
      test.setTimeout(100000)
      const host = await browser.newPage({ baseURL })
      const friend = await browser.newPage({ baseURL })
      const errors: string[] = [],
        packets: string[] = []
      try {
        for (const p of [host, friend]) {
          p.on('pageerror', (error) => errors.push(error.message))
          p.on('websocket', (socket) =>
            socket.on('framesent', (frame) => {
              const m = JSON.parse(frame.payload.toString())
              if (m.type === 'peer') packets.push(JSON.parse(m.data).kind)
              if (m.type === 'game') packets.push('server-game')
            }),
          )
          if (!direct)
            await p.addInitScript(() =>
              Object.defineProperty(window, 'RTCPeerConnection', { value: undefined }),
            )
        }
        await openRoom(host, friend)
        expect(packets).not.toContain('signal')
        await button(friend, 'Connect directly').click()
        if (direct) {
          await expect(friend.getByTestId('peer-route')).toHaveAttribute('data-route', 'direct', {
            timeout: 20000,
          })
          await host.getByTestId('peer-route').click()
          await expect(host.getByRole('dialog').getByText('Direct', { exact: true })).toBeVisible()
          await button(host, 'Close').click()
        } else await expect(button(friend, 'Connect directly')).toHaveCount(0)
        packets.length = 0
        await play(host, friend)
        expect(packets).not.toContain('server-game')
        if (direct) {
          expect(packets).not.toContain('input')
          expect(packets).not.toContain('view')
          await friend.getByTestId('peer-route').click()
          await button(friend, 'Use relay').click()
          await expect(friend.getByTestId('peer-route')).toHaveAttribute('data-route', 'relay')
        } else {
          await expect(friend.getByTestId('peer-route')).toHaveAttribute('data-route', 'relay')
          expect(packets).toContain('view')
          expect(packets).toContain('input')
        }
        await gather(host)
        await expect(friend.locator('.party')).toBeVisible()
        expect(errors).toEqual([])
      } finally {
        await Promise.all([host.close(), friend.close()])
      }
    },
  )

test('direct players can finish playing if the website loses the lobby', async ({ browser, baseURL }) => {
  test.setTimeout(100000)
  const host = await browser.newPage({ baseURL }),
    friend = await browser.newPage({ baseURL })
  const sockets: WebSocketRoute[] = []
  try {
    for (const page of [host, friend]) {
      let initial: string | undefined
      await page.routeWebSocket('**/ws', (socket) => {
        if (initial) {
          // A replacement instance can restore the account but have no copy of this room.
          socket.send(initial)
          socket.onMessage(() => {})
          return
        }
        const backend = socket.connectToServer()
        sockets.push(socket)
        backend.onMessage((raw) => {
          if (!initial && JSON.parse(raw.toString()).type === 'state') initial = raw.toString()
          socket.send(raw)
        })
      })
    }
    await openRoom(host, friend)
    await button(friend, 'Connect directly').click()
    await expect(friend.getByTestId('peer-route')).toHaveAttribute('data-route', 'direct', { timeout: 20000 })
    await play(host, friend)
    await Promise.all(sockets.map((s) => s.close({ code: 1012 })))
    for (const p of [host, friend]) await expect(p.getByTestId('peer-route')).toHaveText('Direct only')
    await toggleLight(host, friend)
    await button(host, 'Leave').click()
    await expect(button(host, 'Back to the party with everyone')).toHaveCount(0)
    await host
      .getByRole('dialog')
      .getByRole('button', { name: /^(Back to the party|Leave game)$/ })
      .click()
    await expect(friend.locator('.home')).toBeVisible({ timeout: 22000 })
  } finally {
    await Promise.all([host.close(), friend.close()])
  }
})

test('starting from Play can launch a browser-hosted game without a lobby', async ({ page }) => {
  await page.goto('/')
  const dialog = await setup(page, 'galaxykeepers')
  await dialog.getByRole('radio', { name: /^Friends can join/ }).click()
  await runs(page, 'browser')
  await dialog.getByRole('button', { name: 'Play', exact: true }).click()
  await expect(page.getByTestId('peer-route')).toHaveText('Hosting')
  await expect(page.locator('.gk-card.is-on')).toBeVisible({ timeout: 35000 })
  await button(page, 'Invite').click()
  await expect(page.getByTestId('invite-code')).toHaveText(/^[A-Z0-9]{6}$/)
})

test('a latecomer watches a browser-hosted round and plays the next one', async ({ browser, baseURL }) => {
  test.setTimeout(120000)
  const pages = await Promise.all([0, 1, 2].map(() => browser.newPage({ baseURL })))
  const [host, friend, late] = pages
  const errors: string[] = []
  pages.forEach((p) => p.on('pageerror', (e) => errors.push(e.message)))
  try {
    await Promise.all(pages.map((p) => p.goto('/')))
    const code = await createParty(host, 'mareas')
    await runs(host, 'browser')
    await joinByCode(friend, code, 'Milo')
    await party(host, 2)
    await button(host, 'Start game').click()
    await button(friend, 'Use relay').click()
    await expect(friend.locator('.links .info')).toBeVisible({ timeout: 30000 })
    await joinByCode(late, code)
    await button(late, 'Use relay').click()
    await expect(late.locator('.spectating')).toContainText('You play from the next round')
    await button(friend, 'Putt').click()
    await expect(friend.locator('.links .info')).toContainText('1 / 9')
    await button(late, 'Next player').click()
    await expect(late.locator('.spectating b')).toHaveText('Milo')
    await expect(late.locator('.links .info')).toContainText('1 / 9')
    await gather(host)
    for (const p of pages) await expect(p.locator('.party')).toBeVisible()
    await button(host, 'Start game').click()
    await button(late, 'Use relay').click()
    await expect(late.locator('.links .info')).toBeVisible({ timeout: 30000 })
    await expect(late.locator('.spectating')).toHaveCount(0)
    await button(late, 'Putt').click()
    await expect(late.locator('.links .info')).toContainText('1 / 9')
    expect(errors).toEqual([])
  } finally {
    await Promise.all(pages.map((p) => p.close()))
  }
})

test('a friend joins a cave that runs in the host’s browser', async ({ browser, baseURL }) => {
  test.setTimeout(100000)
  const host = await browser.newPage({ baseURL }),
    friend = await browser.newPage({ baseURL }),
    errors: string[] = []
  for (const p of [host, friend]) p.on('pageerror', (e) => errors.push(e.message))
  await host.goto('/')
  const code = await createParty(host, 'cavern')
  await runs(host, 'browser')
  await friend.goto('/#/join/' + code)
  await button(friend, 'Join').click()
  await party(host, 2)
  await button(host, 'Start game').click()
  for (const p of [host, friend]) {
    await expect(p.locator('.cv-metres')).toContainText('m deep', { timeout: 40000 })
    await expect(p.locator('.cv-load')).toHaveCount(0, { timeout: 40000 })
    await expect(p.locator('.cv-team')).toBeVisible()
    if (p === friend) await button(p, 'Use relay').click()
    // The cave itself has to be on screen, not just the interface.
    const lit = async () => {
      const shot = (await p.screenshot({ type: 'png', clip: { x: 240, y: 180, width: 800, height: 400 } })).toString('base64')
      return p.evaluate(async (png) => {
        const image = new Image()
        image.src = 'data:image/png;base64,' + png
        await image.decode()
        const canvas = new OffscreenCanvas(80, 40),
          pen = canvas.getContext('2d')!
        pen.drawImage(image, 0, 0, 80, 40)
        const d = pen.getImageData(0, 0, 80, 40).data
        let bright = 0
        for (let i = 0; i < d.length; i += 4) if (d[i] + d[i + 1] + d[i + 2] > 90) bright++
        return bright / (d.length / 4)
      }, shot)
    }
    await expect.poll(lit, { timeout: 15000 }).toBeGreaterThan(0.1)
    await p.screenshot({ path: '.tmp/cave-hosted-' + (p === host ? 'host' : 'friend') + '.png' })
  }
  await gather(host)
  await expect(friend.locator('.party')).toBeVisible()
  expect(errors).toEqual([])
})
