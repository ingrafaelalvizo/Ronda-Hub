import { expect, it } from 'vitest'
import { bank, names, render, space } from './synth'

it('renders every cave sound cleanly: audible, finite, never clipped, loops without a seam', () => {
  for (const name of names) {
    const { data } = render(name, 0)
    for (const d of data) {
      let peak = 0,
        sum = 0,
        jump = 0
      for (let i = 1; i < d.length; i++) {
        peak = Math.max(peak, Math.abs(d[i]))
        sum += d[i] * d[i]
        jump = Math.max(jump, Math.abs(d[i] - d[i - 1]))
      }
      expect(Number.isFinite(sum), name).toBe(true)
      expect(peak, name).toBeLessThanOrEqual(0.901)
      expect(Math.sqrt(sum / d.length), name).toBeGreaterThan(0.03)
      if ('loop' in bank[name]) expect(Math.abs(d[0] - d[d.length - 1]), name).toBeLessThanOrEqual(jump)
      else expect(Math.abs(d[d.length - 1]), name).toBeLessThan(0.02)
    }
  }
}, 60_000)
it('has one short echo and one long one', () => {
  const energy = (d: Float32Array, from: number, to: number) =>
    d.slice(from, to).reduce((a, v) => a + v * v, 0) / (to - from)
  const [small] = space(16000, false),
    [big] = space(16000, true)
  expect(energy(small, 8000, 9000) / energy(small, 200, 1200)).toBeLessThan(1e-4)
  expect(energy(big, 40000, 41000) / energy(big, 800, 1800)).toBeGreaterThan(1e-3)
})
