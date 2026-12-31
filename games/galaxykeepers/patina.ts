// One repeating, mipmapped surface for the whole expedition. The four
// channels hold mottling, paint loss, vertical stains and scored metal.
import * as T from 'three'
import { rng } from '../common/net'

let shared: T.DataTexture | undefined
export function patina() {
  if (shared) return shared
  const size = 256
  const pixels = new Uint8Array(size * size * 4)
  const rand = rng(31921)
  const field = new Float32Array(size * size)
  for (let i = 0; i < field.length; i++) field[i] = rand()
  const at = (x: number, y: number) => field[(y & 255) * size + (x & 255)]
  const smooth = (u: number) => u * u * (3 - 2 * u)
  const layer = (x: number, y: number, period: number, fall = period) => {
    const sx = x / period,
      sy = y / fall,
      ix = Math.floor(sx),
      iy = Math.floor(sy)
    const u = smooth(sx - ix),
      v = smooth(sy - iy)
    const nextX = ix + 1 === size / period ? 0 : ix + 1
    const nextY = iy + 1 === size / fall ? 0 : iy + 1
    return (
      (1 - v) * ((1 - u) * at(ix, iy) + u * at(nextX, iy)) +
      v * ((1 - u) * at(ix, nextY) + u * at(nextX, nextY))
    )
  }
  const byte = (k: number) => Math.round(255 * Math.min(1, Math.max(0, k)))
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4
      const stain = layer(x, y, 64) * 0.55 + layer(x, y, 16) * 0.45
      const grain = at(x, y)
      const chip = layer(x, y, 8) * 0.55 + layer(x, y, 4) * 0.25 + grain * 0.2
      pixels[i] = byte(stain * 0.56 + chip * 0.24 + grain * 0.2)
      pixels[i + 1] = byte(stain * 0.38 + chip * 0.62)
      pixels[i + 2] = byte(layer(x, y, 4, 64) * 0.52 + layer(x, y, 2, 32) * 0.36 + grain * 0.12)
    }
  for (let i = 0; i < 94; i++) {
    const x = rand() * size,
      y = rand() * size,
      length = 2 + rand() * 20
    const slope = (rand() - 0.5) * 0.75
    for (let j = 0; j < length; j++)
      pixels[(((y + j * slope) & 255) * size + ((x + j) & 255)) * 4 + 3] = byte(rand() * 0.75 + 0.25)
  }
  shared = new T.DataTexture(pixels, size, size)
  shared.name = 'GK worn paint'
  shared.wrapS = shared.wrapT = T.RepeatWrapping
  shared.magFilter = T.LinearFilter
  shared.minFilter = T.LinearMipmapLinearFilter
  shared.generateMipmaps = true
  shared.needsUpdate = true
  return shared
}
