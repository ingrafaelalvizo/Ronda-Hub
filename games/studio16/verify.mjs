// Run from the workspace root. Use installed Chrome or Playwright Chromium.
import assert from 'node:assert/strict'
import { createServer } from 'vite'
import { chromium } from '@playwright/test'

const server = await createServer({
  configFile: false,
  appType: 'custom',
  publicDir: 'apps/web/public',
  cacheDir: 'node_modules/.vite-studio',
  server: { host: '127.0.0.1', port: 4599 },
})
server.middlewares.use('/verify', (_, res) => {
  res.setHeader('Content-Type', 'text/html')
  res.end('<!doctype html><html lang="en"><title>Studio 16</title>')
})
let browser
try {
  await server.listen()
  const args = [
    '--use-fake-device-for-media-stream',
    '--use-fake-ui-for-media-stream',
    '--autoplay-policy=no-user-gesture-required',
  ]
  browser = await chromium.launch({ channel: 'chrome', args }).catch(() => chromium.launch({ args }))
  const page = await browser.newPage()
  page.on('pageerror', console.error)
  await page.goto(new URL('/verify', server.resolvedUrls.local[0]).href)
  const report = await page.evaluate(async () => {
    const { render, loadBank, MixGraph } = await import('/games/studio16/audio.ts')
    const { Mic } = await import('/games/studio16/capture.ts')
    const { project, tickRate, loopSize } = await import('/games/studio16/shared.ts')
    const { wav } = await import('/games/studio16/format.ts')
    const bank = new Map(),
      ac = new AudioContext({ sampleRate: 44100 })
    await ac.resume()
    if (!(await loadBank(ac, bank, () => {}, new AbortController().signal)))
      throw new Error('Incomplete bank')
    const count = bank.size
    const mic = new Mic(ac, () => {})
    await mic.open('')
    mic.start()
    const start = ac.currentTime
    await new Promise((r) => setTimeout(r, 1350))
    const input = await ac.decodeAudioData(await mic.stop(start, 1.3))
    mic.close()
    function peak(b, c = 0, until = b.length) {
      const pcm = b.getChannelData(c)
      let max = 0
      for (let i = 0; i < until; i++) max = Math.max(max, Math.abs(pcm[i]))
      return max
    }
    const p = project(8)
    p.bpm = 120
    for (let i = 0; i < 5; i++)
      p.tracks[i].notes.push({
        pitch: [60, 36, 48, 40, 72][i],
        velocity: 0.8,
        at: 480 + i * 240,
        duration: 200,
      })
    p.tracks[2].pan = -0.25
    p.tracks[0].delay = 0.2
    const mix = await ac.decodeAudioData(wav(await render(p, bank)))
    const stems = []
    for (let i = 0; i < 5; i++) stems.push(peak(await render(p, bank, i)))
    const impulse = ac.createBuffer(1, 44100, 44100)
    impulse.getChannelData(0)[441] = 0.9
    bank.set('impulse', impulse)
    const test = project(8)
    test.bpm = 120
    const clip = { blob: 'impulse', at: 240, offset: 0, fade: 0.003, length: 0.1 }
    test.tracks[6].clips = [clip]
    test.tracks[6].pan = -1
    test.tracks[6].reverb = 0
    test.tracks[7].clips = [{ ...clip, at: 480 }]
    test.tracks[7].pan = 1
    test.tracks[7].reverb = 0
    // Render ten minutes in the browser at the normal WAV output rate.
    const offline = new OfflineAudioContext(2, 44100 * 600, 44100)
    const graph = new MixGraph(offline, bank)
    graph.configure(test)
    graph.schedule(test, 0, 600 * tickRate(test), 0, true, false)
    const result = await offline.startRendering()
    const errors = []
    for (let j = 0; j < 2; j++) {
      const data = result.getChannelData(j)
      for (let round = 0; round * 16 < 600; round++) {
        const expected = 441 + Math.round(((round * loopSize(test) + (j + 1) * 240) / tickRate(test)) * 44100)
        let peakIndex = expected - 2000
        for (let i = expected - 2000; i < expected + 2000; i++)
          if (Math.abs(data[i]) > Math.abs(data[peakIndex])) peakIndex = i
        if (Math.abs(data[peakIndex]) < 0.1) throw new Error('Missing impulse ' + round)
        errors.push((Math.abs(peakIndex - expected) * 1000) / 44100)
      }
    }
    errors.sort((a, b) => a - b)
    await ac.close()
    return {
      count,
      virtualInput: peak(input),
      channels: mix.numberOfChannels,
      duration: mix.duration,
      peak: [peak(mix), peak(mix, 1)],
      silence: peak(mix, 0, 22000),
      stems,
      impulses: errors.length,
      p50: errors[Math.floor(errors.length * 0.5)],
      p95: errors[Math.floor(errors.length * 0.95)],
      max: errors.at(-1),
    }
  })
  console.log(browser.version(), JSON.stringify(report))
  assert.equal(report.count, 49)
  assert.equal(report.channels, 2)
  assert.equal(report.duration, 18.5)
  assert.equal(report.silence, 0)
  assert.ok(report.peak.every((v) => v > 0.01 && v < 1))
  assert.ok(report.stems.every((v) => v > 0.01))
  assert.ok(report.virtualInput > 0.001)
  assert.ok(report.max <= 20)
} finally {
  await browser?.close()
  await server.close()
}
