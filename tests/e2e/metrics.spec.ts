import { test, expect } from '@playwright/test'
import { writeFile, mkdir } from 'node:fs/promises'
test('load, cache and repeated game transitions', async ({ page: p }) => {
  const cdp = await p.context().newCDPSession(p)
  await cdp.send('Network.enable')
  await cdp.send('WebAudio.enable')
  await cdp.send('Performance.enable')
  let bytes = 0
  const sockets = new Set<string>()
  cdp.on('Network.loadingFinished', (ev) => (bytes += ev.encodedDataLength))
  cdp.on('Network.webSocketCreated', (e) => sockets.add(e.requestId))
  cdp.on('Network.webSocketClosed', (e) => sockets.delete(e.requestId))
  async function resources(type: 'AudioContext' | 'WebGL2RenderingContext') {
    const group = 'resources'
    const { result } = await cdp.send('Runtime.evaluate', {
      expression: type + '.prototype',
      objectGroup: group,
    })
    const { objects } = await cdp.send('Runtime.queryObjects', {
      prototypeObjectId: result.objectId!,
      objectGroup: group,
    })
    try {
      const { result: states } = await cdp.send('Runtime.callFunctionOn', {
        objectId: objects.objectId!,
        returnByValue: true,
        functionDeclaration:
          type === 'AudioContext'
            ? 'function(){return this.map(c=>c.state)}'
            : 'function(){return this.map(c=>c.isContextLost())}',
      })
      return states.value as (boolean | string)[]
    } finally {
      await cdp.send('Runtime.releaseObjectGroup', { objectGroup: group })
    }
  }
  const button = (name: string) => p.getByRole('button', { name, exact: true })
  const readings: object[] = []
  await cdp.send('Network.emulateNetworkConditions', {
    offline: false,
    latency: 50,
    downloadThroughput: 2500000,
    uploadThroughput: 2500000,
  })
  for (const mode of ['cold', 'warm']) {
    sockets.clear()
    bytes = 0
    const begin = performance.now()
    await p.goto('/')
    await button('Invite').waitFor()
    const interactive = performance.now() - begin
    await p.evaluate(async () => {
      await document.fonts.ready
      await Promise.all(
        [...document.images].map((img) => {
          img.loading = 'eager'
          return img.decode()
        }),
      )
    })
    readings.push({
      mode,
      interactive: Math.round(interactive),
      paint: Math.round(performance.now() - begin),
      bytes,
    })
  }
  await p.locator('.sectionTitle').first().click()
  await button('Create party').click()
  await p.getByTestId('invite-code').waitFor()
  await button('Close').click()
  const launches = process.env.EXTENDED_METRICS ? 20 : 10
  for (let i = 0; i < launches; i++) {
    const fps = i % 2 === 1
    bytes = 0
    const begin = performance.now()
    await p
      .locator(fps ? '[data-game=fifth-line]' : '[data-game=studio16]')
      .getByText('Play', { exact: true })
      .click()
    await button(fps ? 'Practice solo' : 'Start game').click()
    await p.locator(fps ? '.qc-ammo' : '.s16-room').waitFor()
    const interactive = performance.now() - begin
    if (!fps) {
      await button('Piano').click()
      await p.getByText('Play the marked keys to start').waitFor()
      await p.keyboard.press('a')
    }
    await p.waitForTimeout(500)
    const playBytes = bytes
    await button('Leave').click()
    await button('Leave for home').click()
    await p.locator('.home').waitFor()
    await p.waitForTimeout(260)
    await cdp.send('HeapProfiler.collectGarbage')
    const m = Object.fromEntries(
      (await cdp.send('Performance.getMetrics')).metrics.map(({ name, value }) => [name, value]),
    )
    const { clients } = await (await p.request.get('/api/metrics')).json()
    const audio = await resources('AudioContext'),
      gl = await resources('WebGL2RenderingContext')
    readings.push({
      i,
      game: fps ? 'fifth-line' : 'studio16',
      interactive: Math.round(interactive),
      bytes: playBytes,
      heap: m.JSHeapUsedSize,
      listeners: m.JSEventListeners,
      nodes: m.Nodes,
      audio,
      gl,
      sockets: sockets.size,
      clients,
    })
    expect(audio.filter((s) => s !== 'closed')).toEqual([])
    expect(gl.filter((lost) => !lost)).toEqual([])
    expect(clients).toBe(1)
    expect(sockets.size).toBe(1)
    await expect(p.locator('canvas')).toHaveCount(0)
  }
  await p.waitForTimeout(4500)
  await cdp.send('HeapProfiler.collectGarbage')
  const idle = Object.fromEntries(
    (await cdp.send('Performance.getMetrics')).metrics.map(({ name, value }) => [name, value]),
  )
  readings.push({
    mode: 'idle',
    heap: idle.JSHeapUsedSize,
    listeners: idle.JSEventListeners,
    nodes: idle.Nodes,
  })
  console.log(JSON.stringify(readings))
  await mkdir('.tmp', { recursive: true })
  await writeFile('.tmp/measurements.json', JSON.stringify(readings, null, 2))
})
