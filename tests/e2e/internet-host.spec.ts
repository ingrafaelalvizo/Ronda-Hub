import { test, expect, type Page, type WebSocketRoute } from '@playwright/test'

const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
async function openRoom(host: Page, friend: Page) {
  await host.goto('/')
  await host.locator('[data-game="galaxykeepers"]').getByText('Create room', { exact: true }).click()
  const setup = host.getByRole('dialog')
  await expect(setup.getByRole('combobox', { name: 'Room host' })).toHaveValue('browser')
  await setup.getByRole('button', { name: 'Create room', exact: true }).click()
  await expect(host.getByTestId('peer-route')).toHaveText('Hosting')
  await button(host, 'Invite friends').click()
  const code = await host.getByTestId('invite-code').innerText()
  await button(host, 'Close').click()
  await friend.goto('/#/join/' + code)
  await button(friend, 'Join').click()
  await expect(friend.getByTestId('peer-route')).toHaveAttribute('data-route', 'relay')
  await expect(button(friend, 'Connect directly')).toBeVisible()
}

async function play(host: Page, friend: Page) {
  await button(host, 'Start game').click()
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
          await expect(host.locator('.lobbyPanel')).toContainText('Direct')
        }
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
        await button(host, 'Leave').click()
        await button(host, 'Leave for home').click()
        await expect(friend.locator('.home')).toBeVisible()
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
    await button(host, 'Leave for home').click()
    await expect(friend.locator('.home')).toBeVisible({ timeout: 22000 })
  } finally {
    await Promise.all([host.close(), friend.close()])
  }
})

test('starting from Play can launch a browser-hosted game without a lobby', async ({ page }) => {
  await page.goto('/')
  await page.locator('[data-game=galaxykeepers]').getByText('Play', { exact: true }).click()
  await page.getByRole('combobox', { name: 'Connection' }).selectOption('browser')
  await button(page, 'Start game').click()
  await expect(page.getByTestId('peer-route')).toHaveText('Hosting')
  await expect(page.locator('.gk-card.is-on')).toBeVisible({ timeout: 35000 })
  await button(page, 'Invite').click()
  await expect(page.getByTestId('invite-code')).toHaveText(/^[A-Z0-9]{6}$/)
})
