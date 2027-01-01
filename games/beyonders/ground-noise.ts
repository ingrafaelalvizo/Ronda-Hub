// Table based value noise. Fast enough to fill a 2.5 km height grid in a fraction of a second.
import { rng } from '../common/net'

export const smooth = (a: number, b: number, v: number) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
export const mix = (a: number, b: number, t: number) => a + (b - a) * t
export class Noise {
  private table = new Float32Array(65536)
  constructor(seed: number) {
    const r = rng(seed * 7919 + 13)
    for (let i = 0; i < 50; i++) r()
    for (let i = 0; i < 65536; i++) this.table[i] = r() * 2 - 1
  }
  // -1 to 1
  at(x: number, z: number) {
    const ix = Math.floor(x),
      iz = Math.floor(z),
      t = this.table
    let u = x - ix,
      v = z - iz
    u = u * u * (3 - 2 * u)
    v = v * v * (3 - 2 * v)
    const a = (ix & 255) | ((iz & 255) << 8),
      b = ((ix + 1) & 255) | ((iz & 255) << 8),
      c = (ix & 255) | (((iz + 1) & 255) << 8),
      d = ((ix + 1) & 255) | (((iz + 1) & 255) << 8)
    const top = t[a] + (t[b] - t[a]) * u,
      low = t[c] + (t[d] - t[c]) * u
    return top + (low - top) * v
  }
  fbm(x: number, z: number, octaves: number) {
    let sum = 0,
      amp = 0.5
    for (let i = 0; i < octaves; i++) {
      sum += amp * this.at(x, z)
      const nx = 1.62 * x + 1.18 * z + 17.3
      z = -1.18 * x + 1.62 * z + 9.1
      x = nx
      amp *= 0.5
    }
    return sum
  }
  ridge(x: number, z: number, octaves: number) {
    let sum = 0,
      amp = 0.5
    for (let i = 0; i < octaves; i++) {
      const n = 1 - Math.abs(this.at(x, z))
      sum += amp * n * n
      const nx = 1.62 * x + 1.18 * z + 5.7
      z = -1.18 * x + 1.62 * z + 31.3
      x = nx
      amp *= 0.5
    }
    return sum
  }
}
