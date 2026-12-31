import type { Destination } from './plans'
import { latitude } from './plans'

// Both the relief chart and the scenery sample this same terrain in route coordinates.
function hash(a: number, b: number) {
  let h = Math.imul(a, 374761393) + Math.imul(b, 668265263)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}
function wave(a: number, b: number) {
  const x = Math.floor(a),
    z = Math.floor(b),
    f = a - x,
    g = b - z
  const s = f * f * (3 - 2 * f),
    t = g * g * (3 - 2 * g)
  return (
    (1 - t) * ((1 - s) * hash(x, z) + s * hash(x + 1, z)) +
    t * ((1 - s) * hash(x, z + 1) + s * hash(x + 1, z + 1))
  )
}
export function elevation(dest: Destination, x: number, d: number) {
  const dx = Math.abs(x),
    alpine = dest === 'alpine',
    port = dest === 'harbor'
  if (dx < 535) return -24
  const ridge = wave(x / 1490, d / 1320)
  const detail = wave(x / 306, d / 424) * 0.22 + wave(x / 125, d / 155) * 0.085 + wave(x / 54, d / 54) * 0.036
  const field = wave(x / 621, d / 825) * 0.43 + ridge * 0.38 + detail
  const step = latitude((dx - 540) / (620 + 310 * ridge))
  const isle = step * field - (alpine ? 0.315 : port ? 0.394 : 0.464)
  const spine = Math.pow(Math.max(0, 1 - Math.abs(ridge - 0.64) * 2.1), 2)
  return Math.max(
    -34,
    isle < 0 ? isle * 96 : 4 + isle * (alpine ? 1150 : port ? 340 : 690) * (1 + spine * 1.2),
  )
}
