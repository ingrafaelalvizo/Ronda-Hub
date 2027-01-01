// Small tiling textures made once in code and shared by every planet.
import * as T from 'three'
import { rng } from '../common/net'

const size = 256
function pack(height: Float32Array, tone: Float32Array, strength: number) {
  const px = new Uint8Array(size * size * 4),
    at = (x: number, y: number) => height[((y + size) % size) * size + ((x + size) % size)],
    byte = (v: number) => Math.round(255 * Math.min(1, Math.max(0, v)))
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4,
        dx = (at(x - 1, y) - at(x + 1, y)) * strength,
        dy = (at(x, y - 1) - at(x, y + 1)) * strength,
        l = Math.hypot(dx, dy, 1)
      px[i] = byte((dx / l) * 0.5 + 0.5)
      px[i + 1] = byte((dy / l) * 0.5 + 0.5)
      px[i + 2] = byte(at(x, y))
      px[i + 3] = byte(tone[y * size + x])
    }
  const t = new T.DataTexture(px, size, size)
  t.wrapS = t.wrapT = T.RepeatWrapping
  t.magFilter = T.LinearFilter
  t.minFilter = T.LinearMipmapLinearFilter
  t.generateMipmaps = true
  t.anisotropy = 4
  t.needsUpdate = true
  return t
}
function noiseField(seed: number) {
  const r = rng(seed),
    f = new Float32Array(size * size)
  for (let i = 0; i < f.length; i++) f[i] = r()
  const at = (x: number, y: number) => f[(y & 255) * size + (x & 255)],
    s = (u: number) => u * u * (3 - 2 * u)
  return (x: number, y: number, period: number) => {
    const n = size / period,
      fx = x / period,
      fy = y / period,
      ix = Math.floor(fx),
      iy = Math.floor(fy),
      u = s(fx - ix),
      v = s(fy - iy),
      a = at(ix % n, iy % n),
      b = at((ix + 1) % n, iy % n),
      c = at(ix % n, (iy + 1) % n),
      d = at((ix + 1) % n, (iy + 1) % n)
    return (a + (b - a) * u) * (1 - v) + (c + (d - c) * u) * v
  }
}
let shared: { soft: T.DataTexture; rock: T.DataTexture } | undefined
// soft: soil and grass clumps. rock: broken faces with cracks. Channels: normal x, normal y, height, tone.
export function groundTextures() {
  if (shared) return shared
  const n = noiseField(91),
    h = new Float32Array(size * size),
    tone = new Float32Array(size * size)
  for (let y = 0, i = 0; y < size; y++)
    for (let x = 0; x < size; x++, i++) {
      const big = n(x, y, 64) * 0.4 + n(x, y, 32) * 0.3,
        mid = n(x, y, 16) * 0.2 + n(x, y, 8) * 0.16,
        fine = n(x, y, 4) * 0.12 + n(x, y, 2) * 0.1
      h[i] = big * 0.55 + mid + fine * 1.3
      tone[i] = big * 0.8 + mid * 0.7 + fine * 0.6
    }
  const soft = pack(h, tone, 5)
  // Cells with their nearest and second nearest points give flat facets and dark cracks.
  const r = rng(417),
    count = 12,
    pts = Array.from({ length: count * count }, () => [r(), r(), r(), r() - 0.5, r() - 0.5])
  for (let y = 0, i = 0; y < size; y++)
    for (let x = 0; x < size; x++, i++) {
      const wx = x + (n(x, y, 32) - 0.5) * 16,
        wy = y + (n(x + 77, y + 31, 32) - 0.5) * 16,
        gx = (wx / size) * count,
        gy = (wy / size) * count,
        cx = Math.floor(gx),
        cy = Math.floor(gy)
      let a = 9,
        b = 9,
        own = pts[0],
        ox = 0,
        oy = 0
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const p = pts[((cy + dy + count) % count) * count + ((cx + dx + count) % count)],
            ex = cx + dx + p[0] - gx,
            ey = cy + dy + p[1] - gy,
            d = Math.hypot(ex, ey)
          if (d < a) {
            b = a
            a = d
            own = p
            ox = ex
            oy = ey
          } else if (d < b) b = d
        }
      const crack = Math.min(1, (b - a) * 7)
      h[i] =
        own[2] * 0.35 +
        (ox * own[3] + oy * own[4]) * 0.5 +
        crack * 0.3 +
        n(x, y, 8) * 0.13 +
        n(x, y, 4) * 0.1 +
        n(x, y, 2) * 0.05
      tone[i] = own[2] * 0.4 + crack * 0.35 + n(x, y, 16) * 0.3
    }
  shared = { soft, rock: pack(h, tone, 4) }
  return shared
}
let atlas: T.CanvasTexture | undefined
// Four foliage cells: broad leaves, needles, a frond and ivy. White on transparent, tinted by vertex color.
export function leafAtlas() {
  if (atlas) return atlas
  const c = document.createElement('canvas')
  c.width = c.height = 512
  const g = c.getContext('2d')!,
    r = rng(77)
  const shade = (v: number) => `rgb(${v},${v},${v})`
  const leaf = (x: number, y: number, a: number, l: number, w: number, v: number) => {
    g.save()
    g.translate(x, y)
    g.rotate(a)
    g.fillStyle = shade(v)
    g.beginPath()
    g.moveTo(0, 0)
    g.quadraticCurveTo(l * 0.45, -w, l, 0)
    g.quadraticCurveTo(l * 0.45, w, 0, 0)
    g.fill()
    g.strokeStyle = shade(Math.min(255, v + 34))
    g.lineWidth = 1
    g.beginPath()
    g.moveTo(0, 0)
    g.lineTo(l * 0.9, 0)
    g.stroke()
    g.restore()
  }
  const cell = (cx: number, cy: number, draw: () => void) => {
    g.save()
    g.beginPath()
    g.rect(cx * 256 + 1, cy * 256 + 1, 254, 254)
    g.clip()
    g.translate(cx * 256 + 128, cy * 256 + 128)
    draw()
    g.restore()
  }
  cell(0, 0, () => {
    for (let i = 0; i < 190; i++) {
      const a = r() * 6.28,
        d = Math.sqrt(r()) * 98
      leaf(
        Math.cos(a) * d,
        Math.sin(a) * d,
        a + (r() - 0.5) * 2,
        20 + r() * 12,
        7 + r() * 4,
        120 + (i / 190) * 110 + r() * 25,
      )
    }
  })
  cell(1, 0, () => {
    for (let b = 0; b < 9; b++) {
      const y = 112 - b * 25,
        w = 112 - Math.abs(b - 3) * 8 - b * 4
      for (const s of [-1, 1]) {
        g.strokeStyle = shade(90)
        g.lineWidth = 3
        g.beginPath()
        g.moveTo(0, y)
        g.lineTo(s * w, y + 16)
        g.stroke()
        for (let i = 0; i < 34; i++) {
          const t = i / 34
          g.strokeStyle = shade(120 + r() * 110)
          g.lineWidth = 2.6
          g.beginPath()
          g.moveTo(s * w * t, y + 16 * t)
          g.lineTo(s * (w * t + 13), y + 16 * t + (i % 2 ? -17 : 19))
          g.stroke()
        }
      }
    }
  })
  cell(0, 1, () => {
    // A frond along x: stem at the left edge, tip at the right.
    for (let i = 0; i < 34; i++) {
      const t = i / 34,
        x = -124 + t * 236,
        l = 112 * Math.sin(Math.PI * (0.16 + t * 0.8)) ** 0.7
      for (const s of [-1, 1]) leaf(x, s * 2, s * (1.15 - t * 0.55), l, 5, 130 + r() * 100)
    }
    g.fillStyle = shade(205)
    g.fillRect(-126, -3, 240, 6)
  })
  cell(1, 1, () => {
    for (let i = 0; i < 80; i++) {
      const a = r() * 6.28,
        d = Math.sqrt(r()) * 104,
        v = 130 + r() * 110
      for (let k = 0; k < 3; k++) leaf(Math.cos(a) * d, Math.sin(a) * d, a + k * 2.1, 17, 8, v)
    }
  })
  atlas = new T.CanvasTexture(c)
  atlas.colorSpace = T.SRGBColorSpace
  atlas.anisotropy = 4
  atlas.generateMipmaps = true
  return atlas
}
