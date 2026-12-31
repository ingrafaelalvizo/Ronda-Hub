import { chromium } from '@playwright/test'
import { createServer } from 'vite'
import { writeFile, mkdir } from 'node:fs/promises'
import assert from 'node:assert/strict'
const vite = await createServer({
  configFile: false,
  appType: 'custom',
  server: { host: '127.0.0.1', port: 4381, hmr: false, watch: null },
})
vite.middlewares.use('/loop', (_, res) => {
  res.setHeader('Content-Type', 'text/html')
  res.end('<!doctype html><title>Prueba de reloj</title>')
})
let browser
try {
  await vite.listen()
  const args = ['--autoplay-policy=no-user-gesture-required', '--disable-background-timer-throttling']
  browser = await chromium.launch({ channel: 'chrome', args }).catch(() => chromium.launch({ args }))
  const p = await browser.newPage()
  await p.goto(new URL('/loop', vite.resolvedUrls.local[0]).href)
  p.on('console', (m) => console.log(m.text()))
  const result = await p.evaluate(
    async (seconds) => {
      const { MixGraph, Scheduler } = await import('/games/studio16/audio.ts')
      const { project } = await import('/games/studio16/shared.ts')
      const c = new AudioContext({ sampleRate: 48000 })
      await c.resume()
      const rate = c.sampleRate
      const signal = c.createBuffer(1, 4800, rate)
      signal.getChannelData(0)[480] = 0.9
      const graph = new MixGraph(c, new Map([['pulse', signal]])),
        clock = new Scheduler(graph)
      const doc = project(8)
      doc.bpm = 120
      for (let t = 6; t < 8; t++) {
        Object.assign(doc.tracks[t], {
          clips: [{ blob: 'pulse', at: 480, offset: 0, length: 0.1, fade: 0.003 }],
          reverb: 0,
          pan: t === 6 ? -1 : 1,
        })
      }
      graph.configure(doc)
      graph.output.disconnect()
      const code =
        'class Monitor extends AudioWorkletProcessor{process(i){for(const [n,x] of i[0].entries()){for(let j=0;j<x.length;j++)if(Math.abs(x[j])>.1)this.port.postMessage([n,currentFrame+j])}return true}}registerProcessor("meter",Monitor)'
      await c.audioWorklet.addModule(URL.createObjectURL(new Blob([code], { type: 'text/javascript' })))
      const meter = new AudioWorkletNode(c, 'meter', { channelCount: 2, channelCountMode: 'explicit' })
      graph.output.connect(meter).connect(c.destination)
      const hits = [[], []]
      const samples = [0, 0]
      meter.port.onmessage = ({ data: [channel, frame] }) => {
        const previous = hits[channel].at(-1)
        samples[channel]++
        // A fractional start can spread a single-sample pulse over two adjacent frames.
        if (previous === undefined || frame - previous > 1) hits[channel].push(frame)
      }
      const start = performance.now() + 120
      const session = {
        project: doc,
        transport: { generation: 1, start, playing: true, loop: true, tick: 0 },
      }
      const drift = []
      let count = 0
      const timer = setInterval(() => {
        clock.update(session, performance.now(), false)
        drift.push(Math.abs(clock.drift))
        if (hits[0].length > count) {
          count++
          console.log('pulse', count, clock.drift)
        }
      }, 28)
      await new Promise((r) => setTimeout(r, seconds * 1000 + 120))
      clearInterval(timer)
      await c.close()
      function summary(values) {
        const v = values.sort((a, b) => a - b)
        return {
          count: v.length,
          p50: v[Math.floor(v.length * 0.5)],
          p95: v[Math.floor(v.length * 0.95)],
          max: v.at(-1),
        }
      }
      const stereo = hits[0].map((frame, i) => (Math.abs(frame - hits[1][i]) * 1000) / rate)
      const cycle = hits[0].map((frame, i) => Math.abs((frame - hits[0][0]) / rate - 16 * i) * 1000)
      return {
        rate,
        seconds,
        samples,
        frames: hits,
        expected: Math.ceil((seconds - 0.51) / 16),
        L: hits[0].length,
        R: hits[1].length,
        stereo: summary(stereo),
        cycle: summary(cycle),
        scheduler: summary(drift),
      }
    },
    Number(process.env.DURATION || 600),
  )
  console.log(JSON.stringify(result))
  await mkdir('.tmp', { recursive: true })
  await writeFile('.tmp/realtime-' + result.seconds + '.json', JSON.stringify(result, null, 2))
  assert.equal(result.L, result.expected)
  assert.equal(result.R, result.expected)
  assert.ok(result.stereo.max <= 20)
} finally {
  await browser?.close()
  await vite.close()
}
