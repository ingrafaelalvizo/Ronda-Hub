// Bakes the tileable rock surfaces in ../art. Run: node --import tsx games/cavern/bake/textures.ts
// Red and green hold the slope, blue holds the height. Every surface is described in metres, so the slopes are real ones.
import { mkdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'
import { dice } from '../cave'

const S = 1024
const wrap = (n: number, m: number) => ((n % m) + m) % m
const fade = (t: number) => t * t * t * (t * (t * 6 - 15) + 10)
const step = (a: number, b: number, v: number) => {
  const t = Math.max(0, Math.min(1, (v - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
// Gradient noise that repeats after fx by fy cells. Coordinates run from 0 to 1.
function grain(fx: number, fy: number, seed: number) {
  const r = dice(seed * 7919 + fx * 31 + fy),
    g = new Float32Array(fx * fy * 2)
  for (let i = 0; i < fx * fy; i++) {
    const a = r() * Math.PI * 2
    g[i * 2] = Math.cos(a)
    g[i * 2 + 1] = Math.sin(a)
  }
  return (u: number, v: number) => {
    const x = u * fx,
      y = v * fy,
      ix = Math.floor(x),
      iy = Math.floor(y),
      dx = x - ix,
      dy = y - iy
    const at = (a: number, b: number) => {
      const i = (wrap(iy + b, fy) * fx + wrap(ix + a, fx)) * 2
      return g[i] * (dx - a) + g[i + 1] * (dy - b)
    }
    const s = fade(dx),
      t = fade(dy),
      p = at(0, 0) + (at(1, 0) - at(0, 0)) * s,
      q = at(0, 1) + (at(1, 1) - at(0, 1)) * s
    return (p + (q - p) * t) * 1.5
  }
}
const layers = (f: number, n: number, seed: number, gain = 0.5) => {
  const l = Array.from({ length: n }, (_, i) => grain(f << i, f << i, seed + i))
  return (u: number, v: number) => {
    let s = 0,
      a = 1
    for (const o of l) {
      s += o(u, v) * a
      a *= gain
    }
    return s
  }
}
// Distance to the two closest of n by n scattered points, in tiles, plus a number for the closest.
function cells(n: number, seed: number, jitter = 0.9) {
  const r = dice(seed * 104729 + n),
    px = new Float32Array(n * n),
    py = new Float32Array(n * n),
    id = new Float32Array(n * n)
  for (let i = 0; i < n * n; i++) {
    px[i] = 0.5 + (r() - 0.5) * jitter
    py[i] = 0.5 + (r() - 0.5) * jitter
    id[i] = r()
  }
  const out = { a: 0, b: 0, id: 0, dx: 0, dy: 0 }
  return (u: number, v: number) => {
    const x = u * n,
      y = v * n,
      ix = Math.floor(x),
      iy = Math.floor(y)
    let a = 9,
      b = 9
    for (let j = -1; j <= 1; j++)
      for (let i = -1; i <= 1; i++) {
        const k = wrap(iy + j, n) * n + wrap(ix + i, n),
          dx = ix + i + px[k] - x,
          dy = iy + j + py[k] - y,
          d = Math.hypot(dx, dy)
        if (d < a) {
          b = a
          a = d
          out.id = id[k]
          out.dx = -dx
          out.dy = -dy
        } else if (d < b) b = d
      }
    out.a = a / n
    out.b = b / n
    return out
  }
}
type Height = (u: number, v: number) => number

// Running water eats spoon shaped hollows into limestone, with sharp crests between them.
function limestone(L: number): Height {
  const bend = layers(3, 4, 1),
    bend2 = layers(3, 4, 11),
    swell = layers(2, 4, 21, 0.55),
    where = layers(2, 2, 31),
    cup = cells(11, 1),
    small = cells(27, 2),
    crack = cells(3, 3),
    hair = cells(6, 4),
    pit = cells(44, 5),
    dust = layers(40, 4, 41, 0.62)
  return (u, v) => {
    const x = u + bend(u, v) * 0.045,
      y = v + bend2(u, v) * 0.045,
      w = step(-0.35, 0.3, where(u, v))
    let h = swell(u, v) * 0.13
    const c = cup(x, y)
    h += Math.min(1.3, ((c.a * L) / 0.2) ** 2) * 0.052 * (0.35 + 0.65 * w)
    const s = small(x + 0.3, y)
    h += Math.min(1.2, ((s.a * L) / 0.085) ** 2) * 0.011 * (1.15 - w)
    const k = crack(u + bend(u + 0.5, v) * 0.05, v + bend2(u, v + 0.5) * 0.05)
    h -= 0.06 * Math.exp(-((((k.b - k.a) * L) / 0.02) ** 2)) * step(0.1, 0.5, where(u + 0.4, v + 0.2))
    const q = hair(u + bend(u, v + 0.3) * 0.07, v + bend2(u + 0.3, v) * 0.07)
    h -= 0.012 * Math.exp(-((((q.b - q.a) * L) / 0.008) ** 2)) * step(0, 0.4, where(u, v + 0.6))
    const p = pit(x, y)
    if (p.id < 0.2) h -= 0.03 * Math.max(0, 1 - ((p.a * L) / (0.018 + p.id * 0.1)) ** 2)
    return h + dust(u, v) * 0.0055
  }
}
// Calcite that ran down a wall and froze there: curtains, ribs and tiny steps.
function flowstone(L: number): Height {
  const lean = layers(2, 3, 51),
    fold = grain(7, 1, 52),
    rib = grain(17, 2, 53),
    fine = grain(46, 3, 54),
    bulge = layers(4, 3, 55),
    lap = layers(3, 3, 56),
    knob = cells(34, 7),
    dust = layers(48, 3, 57, 0.6)
  return (u, v) => {
    const x = u + lean(u, v) * 0.055
    const r = (f: Height, k: number) => (1 - Math.min(1, Math.abs(f(x, v)) * k)) ** 1.6
    const calm = 0.35 + 0.65 * step(-0.3, 0.3, bulge(u + 0.2, v + 0.1))
    let h = r(fold, 2.1) * 0.13 + r(rib, 1.9) * 0.05 * calm + r(fine, 1.7) * 0.011 * calm
    h += bulge(u, v) * 0.07
    // Steps of a centimetre or two where each film of water stopped
    const t = v * L * 19 + lap(u, v) * 5 + h * 26
    h += wrap(t, 1) ** 2 * 0.0042
    const k = knob(x, v)
    h += Math.max(0, 1 - ((k.a * L) / 0.03) ** 2) * 0.009 * step(0.1, 0.5, bulge(u + 0.3, v + 0.6))
    return h + dust(u, v) * 0.002
  }
}
// Silt with stones in it.
function mud(L: number): Height {
  const swell = layers(2, 5, 61, 0.48),
    where = layers(3, 3, 62),
    dust = layers(64, 3, 63, 0.6),
    sizes = [
      [15, 0.075, 0.45, 8],
      [30, 0.036, 0.5, 9],
      [58, 0.02, 0.62, 10],
      [104, 0.0105, 0.7, 11],
    ] as const,
    stones = sizes.map(([n, , , s]) => cells(n, s, 0.8)),
    chip = layers(24, 3, 64)
  return (u, v) => {
    const base = swell(u, v) * 0.05 + dust(u, v) * 0.0035
    let h = base
    const w = where(u, v)
    stones.forEach((f, i) => {
      const [, r, many] = sizes[i],
        c = f(u, v)
      if (c.id > many * (0.5 + step(-0.3, 0.45, w))) return
      const turn = c.id * 40,
        dx = (c.dx / [15, 30, 58, 104][i]) * L,
        dy = (c.dy / [15, 30, 58, 104][i]) * L,
        a = dx * Math.cos(turn) + dy * Math.sin(turn),
        b = -dx * Math.sin(turn) + dy * Math.cos(turn),
        size = r * (0.55 + ((c.id * 977) % 1) * 0.5),
        d = Math.sqrt((a / size) ** 2 + (b / size / 0.72) ** 2) + chip(u, v) * 0.12
      if (d < 1) h = Math.max(h, base + size * (Math.sqrt(1 - d * d) * 0.72 - 0.16))
    })
    return h
  }
}
function ice(L: number): Height {
  const bend = layers(3, 3, 71),
    bend2 = layers(3, 3, 72),
    swell = layers(2, 4, 73, 0.45),
    cup = cells(7, 12),
    crack = cells(4, 13),
    dust = layers(36, 3, 74, 0.5),
    bead = cells(60, 14)
  return (u, v) => {
    const c = cup(u + bend(u, v) * 0.05, v + bend2(u, v) * 0.05)
    let h = swell(u, v) * 0.12 - Math.exp(-(((c.a * L) / 0.24) ** 2)) * 0.06
    const k = crack(u + bend2(u, v) * 0.09, v + bend(u, v) * 0.09)
    h -= 0.014 * Math.exp(-((((k.b - k.a) * L) / 0.009) ** 2)) * step(0, 0.4, bend(u + 0.5, v + 0.2))
    const b = bead(u, v)
    if (b.id < 0.12) h -= 0.006 * Math.max(0, 1 - ((b.a * L) / 0.016) ** 2)
    return h + dust(u, v) * 0.0025
  }
}
// Rock that picks and powder broke: flat faces with hard edges.
function slate(L: number): Height {
  const bend = layers(4, 4, 81),
    make = (n: number, s: number, lean: number) => {
      const c = cells(n, s),
        r = dice(s + 400),
        tilt = Array.from({ length: 997 }, () => [(r() - 0.5) * lean, (r() - 0.5) * lean, r()])
      return (u: number, v: number) => {
        const o = c(u, v),
          t = tilt[Math.floor(o.id * 996)],
          edge = ((o.b - o.a) * L) / 0.011
        return (
          ((o.dx / n) * t[0] + (o.dy / n) * t[1]) * L + t[2] * lean * 0.05 - Math.exp(-edge * edge) * 0.0035
        )
      }
    },
    big = make(6, 15, 1.15),
    mid = make(15, 16, 1),
    low = make(38, 17, 0.9),
    dust = layers(40, 4, 82, 0.62),
    swell = layers(2, 3, 83)
  return (u, v) => {
    const x = u + bend(u, v) * 0.02,
      y = v + bend(u + 0.5, v) * 0.02
    return swell(u, v) * 0.09 + big(x, y) * 0.9 + mid(x, y) * 0.42 + low(x, y) * 0.16 + dust(u, v) * 0.006
  }
}

// The size in metres is how much wall one tile covers. rock.ts uses the same numbers.
const all: [string, number, (L: number) => Height][] = [
  ['lime', 3.6, limestone],
  ['flow', 3, flowstone],
  ['mud', 2.6, mud],
  ['ice', 4, ice],
  ['slate', 3.2, slate],
]
const only = process.argv[2],
  art = fileURLToPath(new URL('../art/', import.meta.url))
mkdirSync(art, { recursive: true })
for (const [name, L, make] of all) {
  if (only && only !== name) continue
  const f = make(L),
    h = new Float32Array(S * S)
  let low = 1e9,
    high = -1e9
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const v = f((x + 0.5) / S, (y + 0.5) / S)
      h[y * S + x] = v
      low = Math.min(low, v)
      high = Math.max(high, v)
    }
  const data = Buffer.alloc(S * S * 3),
    k = S / (2 * L),
    clip = (n: number) => Math.max(0, Math.min(255, Math.round(n)))
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const at = (a: number, b: number) => h[wrap(b, S) * S + wrap(a, S)],
        i = (y * S + x) * 3,
        // A soft limit keeps the steep crests from clipping.
        soft = (s: number) => s / Math.sqrt(1 + s * s * 0.25)
      data[i] = clip(127.5 + soft((at(x - 1, y) - at(x + 1, y)) * k) * 63.75)
      data[i + 1] = clip(127.5 + soft((at(x, y - 1) - at(x, y + 1)) * k) * 63.75)
      data[i + 2] = clip(((h[y * S + x] - low) / (high - low)) * 255)
    }
  const o = await sharp(data, { raw: { width: S, height: S, channels: 3 } })
    .avif({ quality: 62, chromaSubsampling: '4:4:4', effort: 4 })
    .toFile(art + name + '.avif')
  console.log(name, (o.size / 1024).toFixed(0) + ' KB', 'height', (high - low).toFixed(3) + ' m')
  if (process.env.PREVIEW) {
    // Lit from the upper left, two tiles wide, to check the seams.
    const p = Buffer.alloc(S * S)
    for (let y = 0; y < S; y++)
      for (let x = 0; x < S; x++) {
        const i = (wrap(y * 2, S) * S + wrap(x * 2, S)) * 3,
          nx = (data[i] - 127.5) / 63.75,
          ny = (data[i + 1] - 127.5) / 63.75,
          l = Math.hypot(nx, ny, 1)
        p[y * S + x] = clip(
          (Math.max(0, (nx * -0.5 - ny * 0.5 + 0.7) / l) * 0.85 + 0.1) * 255 * (0.5 + data[i + 2] / 510),
        )
      }
    await sharp(p, { raw: { width: S, height: S, channels: 1 } })
      .jpeg({ quality: 88 })
      .toFile(process.env.PREVIEW + '/tex-' + name + '.jpg')
  }
}
