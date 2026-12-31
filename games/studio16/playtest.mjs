// With pnpm dev running, use a new profile, a synthetic Chrome microphone and the real hub.
import { chromium, expect } from '@playwright/test'
import { mkdir } from 'node:fs/promises'
import assert from 'node:assert/strict'
const args = ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream']
const browser = await chromium.launch({ channel: 'chrome', args }).catch(() => chromium.launch({ args }))
const page = await browser.newPage({ viewport: { width: 1366, height: 768 } })
page.setDefaultTimeout(6500)
const base = process.env.STUDIO_URL || 'http://127.0.0.1:5173'
const fragments = []
page.on('pageerror', (err) => console.log('ERROR', err.message))
page.on('console', (e) => {
  if (e.type() === 'error') console.log('CONSOLE', e.text().slice(0, 240))
})
page.on('response', (r) => {
  if (r.url().includes('/api/audio') && r.request().headers()['content-range'] && r.ok())
    fragments.push(r.request().headers()['content-range'])
  if (r.status() >= 400 || r.url().includes('/api/audio'))
    console.log(r.status(), r.url().split('/').slice(0, 5).join('/'))
})
let state
page.on('websocket', (ws) =>
  ws.on('framereceived', ({ payload }) => {
    const m = JSON.parse(payload.toString())
    if (m.type === 'view') state = m.state
    if ((m.type === 'game' && m.data.type === 'warn') || m.type === 'error')
      console.log('WARN', m.data?.msg || m.message)
  }),
)
const dir = 'docs/studio-checks/'
await mkdir(dir, { recursive: true })
const capture = async (name) => page.screenshot({ path: dir + name + '.jpg', quality: 91 })
const button = (name) => page.locator('.s16').getByRole('button', { name, exact: true })
const wait = async (fn) => expect.poll(fn, { timeout: 5000 }).toBeTruthy()
try {
  await page.goto(base)
  await page.locator('[data-game="studio16"]').getByRole('button', { name: 'Play', exact: true }).click({ timeout: 16000 })
  await button('Record').waitFor({ timeout: 16000 })
  await page.waitForTimeout(1300)
  await capture('01-room')
  let player, editor
  if (process.env.STUDIO_TRIO === '1') {
    await page.getByRole('button', { name: 'Invite', exact: true }).click()
    const code = await page.getByTestId('invite-code').textContent()
    await page.keyboard.press('Escape')
    const join = async (name, instrument) => {
      const guest = await browser.newPage()
      await guest.goto(base + '/#/unirse/' + code)
      await guest.getByLabel('Your nickname').fill(name)
      await guest.locator('dialog').getByRole('button', { name: 'Join', exact: true }).click()
      await guest.locator('.s16').getByRole('button', { name: instrument, exact: true }).click()
      return guest
    }
    player = await join('Luna', 'Drums')
    editor = await join('Milo', 'Guitar')
    await page.bringToFront()
    await page.waitForTimeout(1400)
  }
  await button('Piano').click()
  await button('Record').click()
  await page.mouse.click(535, 179)
  await page.waitForTimeout(400)
  for (const k of ['a', 's', 'd', 'f']) await page.keyboard.press(k, { delay: 100 })
  await page.keyboard.down('g')
  await page.keyboard.down('j')
  if (player) await player.keyboard.down('a')
  await page.mouse.move(1150, 142)
  await page.waitForTimeout(100)
  await capture('02-playing')
  if (player) await player.keyboard.up('a')
  await page.keyboard.up('g')
  await page.keyboard.up('j')
  await button('Finish take').click()
  await wait(() => state?.project.tracks[0].notes.length === 6)
  await button('Stop').click()
  await button('Input 1').click()
  await button('Test input').click()
  await button('Disconnect').waitFor()
  if (editor) {
    await editor.locator('.s16').getByRole('button', { name: 'Piano', exact: true }).click()
    await editor.locator('.s16').getByRole('button', { name: 'Edit', exact: true }).click()
    await editor.getByTitle('Zoom in').click()
  }
  await button('Record').click()
  const recordingStart = Date.now()
  if (player) {
    const peer = (name) => player.locator('.s16').getByRole('button', { name, exact: true })
    await peer('Record').click()
    await player.waitForTimeout(260)
    await player.keyboard.press('a', { delay: 125 })
    const first = await editor.locator('.s16-grid i').first().boundingBox()
    const before = state.project.tracks[0].notes[0].at
    await editor.mouse.move(first.x + 2, first.y + 5)
    await editor.mouse.down()
    await editor.mouse.move(first.x + 44, first.y + 5, { steps: 4 })
    await editor.mouse.up()
    await wait(() => state?.project.tracks[0].notes[0].at !== before)
    await player.keyboard.press('s', { delay: 125 })
    await peer('Finish take').click()
    await wait(() => state?.project.tracks[3].notes.length === 2)
    await peer('Export').click()
    const consent = player.getByLabel('Let the party export my takes')
    await consent.click()
    await expect(consent).toBeChecked()
    await peer('Close').click()
  }
  await page.waitForTimeout(Math.max(0, 5300 - (Date.now() - recordingStart)))
  await button('Finish take').click()
  await wait(() => state?.project.tracks[6].clips.length === 1)
  console.log('Upload ranges', fragments)
  assert.ok(fragments.some((x) => x.startsWith('bytes 0-196607/')))
  assert.ok(fragments.some((x) => x.startsWith('bytes 196608-')))
  await button('Stop').click()
  const original = state.project.tracks[6].clips[0].blob
  await page.getByTitle('Record mode').selectOption('new')
  await button('Record').click()
  await page.waitForTimeout(1000)
  await button('Finish take').click()
  await wait(() => state?.project.tracks[6].takes[0]?.clips[0]?.blob === original)
  await button('Stop').click()
  await page.getByTitle('Restore take').selectOption('0')
  await wait(() => state?.project.tracks[6].clips[0].blob === original)
  await button('Disconnect').click()
  await button('Edit').click()
  await page.waitForTimeout(300)
  await capture('03-voice')
  await button('Split at cursor').click()
  await wait(() => state?.project.tracks[6].clips.length === 2)
  await button('Undo').click()
  await wait(() => state?.project.tracks[6].clips.length === 1)
  await button('Piano').click()
  const box = await page.locator('.s16-roll-window').boundingBox()
  await page.mouse.click(box.x + 350, box.y + 75)
  await wait(() => state?.project.tracks[0].notes.length === 7)
  await button('Duplicate selection').click()
  await wait(() => state?.project.tracks[0].notes.length === 8)
  await button('Delete selection').click()
  await wait(() => state?.project.tracks[0].notes.length === 7)
  await button('Zoom in').click()
  const fresh = page.locator('.s16-grid i').last()
  const bounds = await fresh.boundingBox()
  await page.mouse.move(bounds.x + 3, bounds.y + 5)
  await page.mouse.down()
  await page.mouse.move(bounds.x + 45, bounds.y - 11, { steps: 5 })
  const beforeMove = state.project.tracks[0].notes.at(-1).at
  await page.mouse.up()
  await wait(() => state?.project.tracks[0].notes.at(-1).at !== beforeMove)
  await button('Zoom out').click()
  await button('Play').click()
  await page.waitForTimeout(670)
  await capture('04-editor')
  await button('Stop').click()
  await button('Save').click()
  await wait(() => state?.project.saved > 0)
  await button('Export').click()
  const download = page.waitForEvent('download')
  await button('Stereo WAV mix').click()
  const file = await download
  assert.ok(file.suggestedFilename().endsWith('.wav'))
  const stream = await file.createReadStream()
  let bytes = 0
  for await (const chunk of stream) bytes += chunk.length
  assert.ok(bytes > 3000000)
  await button('Close').click()
  await button('Studio').click()
  await page.setViewportSize({ width: 1280, height: 720 })
  await page.waitForTimeout(2100)
  await page.mouse.move(1180, 143)
  await capture('05-compact')
  if (player) {
    const peer = (name) => player.locator('.s16').getByRole('button', { name, exact: true })
    await button('Live audio').click()
    await peer('Live audio').click()
    await button('Join to listen').click()
    await peer('Join to listen').click()
    await player.locator('.s16-voice[data-state=connected]').waitFor({ timeout: 12000 })
    await button('Broadcast mic').click()
    await player
      .locator('.s16-voice')
      .getByText(/· Live$/)
      .waitFor()
    const signal = await player.evaluate(async () => {
      let max = 0
      for (let i = 0; i < 80; i++) {
        max = Math.max(max, parseFloat(document.querySelector('.s16-voice i')?.style.width) || 0)
        await new Promise((r) => setTimeout(r, 30))
      }
      return max
    })
    console.log('WebRTC remote amplitude meter %', signal)
    assert.ok(signal > 0)
    await capture('06-live')
    await button('Mute mic').click()
    await player
      .locator('.s16-voice')
      .getByText(/· Muted$/)
      .waitFor()
    await button('Unmute mic').click()
    await peer('Mute').click()
    await peer('Listen').click()
    await button('Stop broadcast').click()
    await player
      .locator('.s16-voice')
      .getByText(/· Listening$/)
      .waitFor()
    await button('Leave channel').click()
    await player.locator('.s16-voice').waitFor({ state: 'detached' })
    await peer('Leave channel').click()
  }
  console.log(
    JSON.stringify({
      browser: browser.version(),
      notes: state.project.tracks[0].notes.length,
      voice: state.project.tracks[6].clips[0].length,
      bytes,
    }),
  )
} catch (e) {
  await capture('error')
  console.log((await page.locator('body').innerText()).slice(0, 1500))
  throw e
} finally {
  await browser.close()
}


