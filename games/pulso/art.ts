// Procedural pixel sprites for belts, machines and parcels. Everything is drawn once and cached.
import { Px, type Sheet, ramp, sheet } from '../common/pixel'
import {
  JUNK,
  K,
  type Kind,
  STAMP,
  WRAP,
  colour,
  face,
  heavy,
  inside,
  isBox,
  kinds,
  notes,
  ops,
} from './parts'

export const T = 20 // tile size
export const INK = '#1a1024'
type R = readonly string[]
export const kraft: R = ['#3d2430', '#6b4237', '#96643f', '#c08d56', '#dfb57c', '#f7dcae']
export const blue: R = ['#151c48', '#22367e', '#2f5cc0', '#4b8de6', '#86c0f7', '#d4edff']
export const lemon: R = ['#4d2c1c', '#8a5a1e', '#c9931f', '#f2c52e', '#ffe45c', '#fff9c4']
export const sludge: R = ['#1d1b2c', '#37304a', '#54485e', '#7a7a55', '#a5b04c', '#dbe867']
export const enamel: R = ['#123038', '#1d5058', '#2c7a78', '#4aa896', '#8ad6b4', '#d8f7d4']
export const cream: R = ['#4d3a4a', '#85686a', '#b8967f', '#e2c9a0', '#f7ebc9', '#fffdf0']
export const ramps: R[] = [kraft, ramp.red, blue, lemon, ramp.leaf, sludge]
export const crewRamps: R[] = [
  ['#4a1f24', '#8c3a2c', '#c95f34', '#ee8b42', '#ffba63', '#ffe3a1'],
  ['#0e2c3b', '#13535a', '#1c8377', '#36b58f', '#76e0a5', '#cbfbc8'],
  ['#1f1445', '#3a2273', '#5e3aa3', '#8a5fce', '#b993ea', '#e6cbf9'],
  ['#3a164a', '#6f2467', '#ae3c82', '#e0629a', '#f79ab5', '#ffd4d6'],
]
const { steel, gold, paper, red, pink, mint } = ramp
const cache = new Map<string, Sheet>()
const keep = (key: string, make: () => Sheet) => {
  let s = cache.get(key)
  if (!s) cache.set(key, (s = make()))
  return s
}
// Tiny digits, three by five.
const glyphs: Record<string, number[]> = {
  '0': [7, 5, 5, 5, 7],
  '1': [2, 6, 2, 2, 7],
  '2': [7, 1, 7, 4, 7],
  '3': [7, 1, 3, 1, 7],
  '4': [5, 5, 7, 1, 1],
  '5': [7, 4, 7, 1, 7],
  '6': [7, 4, 7, 5, 7],
  '7': [7, 1, 2, 2, 2],
  '8': [7, 5, 7, 5, 7],
  '9': [7, 5, 7, 1, 7],
  '≥': [4, 2, 4, 0, 7],
  '<': [1, 2, 4, 2, 1],
  '=': [0, 7, 0, 7, 0],
  '-': [0, 0, 7, 0, 0],
  ' ': [0, 0, 0, 0, 0],
  A: [2, 5, 7, 5, 5],
  B: [6, 5, 6, 5, 6],
  C: [3, 4, 4, 4, 3],
  D: [6, 5, 5, 5, 6],
  E: [7, 4, 6, 4, 7],
  F: [7, 4, 6, 4, 4],
  G: [3, 4, 5, 5, 3],
  x: [0, 5, 2, 5, 0],
  '✓': [0, 1, 1, 6, 2],
  '!': [2, 2, 2, 0, 2],
}
export function tiny(p: Px, text: string, x: number, y: number, color: string) {
  for (const c of text) {
    glyphs[c]?.forEach((bits, j) => {
      for (let i = 0; i < 3; i++) if (bits & (4 >> i)) p.dot(x + i, y + j, color)
    })
    x += 4
  }
  return x
}

// --- belts ---
// The belt surface as a function of path position, so straights and bends share one look.
const sides = [
  [1, 0],
  [0, 1],
  [-1, 0],
  [0, -1],
]
const straight = (d: number) => (x: number, y: number) => ({ u: [x, y, 19 - x, 19 - y][d], v: d % 2 ? x : y })
const bend = (a: number, b: number) => (x: number, y: number) => {
  // Pivot on the corner between the edge where parcels enter and the edge where they leave.
  const dx = x - 9.5 - 10 * (sides[b][0] - sides[a][0]),
    dy = y - 9.5 - 10 * (sides[b][1] - sides[a][1])
  const along = dx * sides[a][0] + dy * sides[a][1],
    back = -dx * sides[b][0] - dy * sides[b][1]
  return { u: (Math.atan2(along, back) / (Math.PI / 2)) * 20, v: Math.hypot(dx, dy) - 0.5 }
}
// Tiny text as one ready sprite, for displays drawn every frame.
export function say(g: CanvasRenderingContext2D, text: string, x: number, y: number, color: string) {
  const s = keep(text + color, () => sheet(text.length * 4, 5, 1, (p) => tiny(p, text, 0, 0, color)))
  g.drawImage(s.image, Math.round(x), Math.round(y))
}
export function belt(from: number, to: number) {
  return keep(`belt${from}${to}`, () =>
    sheet(T, T + 4, 10, (p, f) => {
      const at = from === to ? straight(to) : bend(from, to)
      p.box(0, T, T, 4, '#1c1830').box(0, T, T, 1, steel[1])
      for (let i = 2; i < T; i += 6) p.box(i, T + 1, 2, 3, steel[1])
      for (let y = 0; y < T; y++)
        for (let x = 0; x < T; x++) {
          const { u, v } = at(x, y),
            w = Math.abs(v - 9.5)
          let c: string
          if (v < -0.4 || v > 19.6) continue
          if (w > 8.6) c = '#171327'
          else if (w > 7.6) c = v < 9.5 ? steel[4] : steel[3]
          else if (w > 6.6) c = steel[1]
          else {
            const q = (((u + w * 0.55 - f) % 10) + 10) % 10
            c = q < 1.5 && w < 5 ? '#d98a45' : q >= 5 && q < 6.2 ? '#2e2a48' : w > 5.6 ? '#2a2540' : '#3b3658'
            if (q >= 1.5 && q < 2.6 && w < 5) c = '#262139'
          }
          p.dot(x, y, c)
        }
    }),
  )
}

// --- parcels ---
const star = ['..#..', '#####', '.###.', '.#.#.']
export function parcel(look: number): Sheet {
  const big = heavy(look) && !isBox(look),
    key = face(look) | (big ? 1 << 30 : 0)
  return keep('p' + key, () =>
    sheet(
      20,
      21,
      1,
      (p) => {
        if (!isBox(look) && colour(look) === JUNK) {
          const s = sludge
          p.oval(10, 13, 6, 5, s[2])
            .oval(9, 12, 5, 4, s[3])
            .box(8, 5, 3, 4, s[2])
            .box(7, 4, 2, 2, s[3])
            .box(11, 4, 2, 2, s[1])
          p.box(6, 10, 3, 2, s[4])
            .dot(7, 9, s[5])
            .box(11, 13, 2, 2, s[4])
            .dot(12, 13, s[5])
            .box(5, 16, 2, 3, s[4])
            .dot(5, 18, s[5])
          p.box(8, 15, 1, 1, INK).box(12, 11, 1, 1, INK).box(9, 17, 5, 1, s[1])
          return
        }
        const box = isBox(look),
          r = ramps[colour(look)],
          w = box || big ? 15 : 13,
          h = box || big ? 15 : 13,
          x = Math.floor((20 - w) / 2),
          y = 19 - h,
          t = 5 // depth of the lid
        p.box(x, y, w, t, r[4])
          .box(x, y, w, 1, r[5])
          .box(x, y + t, w, h - t, r[3])
        p.box(x + w - 2, y + t, 2, h - t, r[2])
          .box(x, y + h - 2, w, 2, r[2])
          .box(x, y + t, w, 1, r[5])
        p.dither(x + w - 5, y + t + 2, 3, h - t - 4, r[2])
        const mid = x + (w >> 1)
        if (look & WRAP) {
          // Paper, ribbon and bow.
          for (let i = 0; i < 4; i++) p.dot(x + 2 + i * 3 + (i > 1 ? 1 : 0), y + t + 2 + (i % 2) * 3, r[5])
          p.box(mid - 1, y, 3, h, pink[4])
            .box(mid + 1, y, 1, h, pink[3])
            .box(x, y + t + 3, w, 2, pink[4])
            .box(x, y + t + 4, w, 1, pink[3])
          p.box(mid - 4, y - 2, 3, 3, pink[5])
            .box(mid + 2, y - 2, 3, 3, pink[4])
            .box(mid - 1, y - 1, 3, 2, pink[2])
          p.dot(mid - 3, y - 1, pink[2]).dot(mid + 3, y - 1, pink[2])
        } else {
          p.box(mid - 1, y, 3, t, r[5]).box(mid - 1, y + t, 3, 2, r[4])
          if (big)
            p.box(x + 2, y, 2, h, INK)
              .box(x + w - 4, y, 2, h, INK)
              .box(x + 2, y + 1, 1, h - 2, steel[3])
              .box(x + w - 4, y + 1, 1, h - 2, steel[3])
        }
        if (box) {
          const list = inside(look).flatMap((n, c) => Array<number>(n).fill(c)),
            cols = list.length > 4 ? 3 : 2,
            left = mid - cols * 2 + 1
          if (!(look & WRAP)) p.box(left - 2, y + t + 1, cols * 4 + 1, 9, paper[4])
          list.forEach((c, i) => {
            const bx = look & WRAP ? x + 1 + (i % 2) * (w - 5) : left - 1 + (i % cols) * 4,
              by = look & WRAP ? y + t + 1 + Math.floor(i / 2) * 3 : y + t + 2 + Math.floor(i / cols) * 4
            p.box(bx, by, 3, 3, ramps[c][3]).box(bx, by, 3, 1, ramps[c][4])
          })
        } else if (!(look & WRAP) && !(look & STAMP) && colour(look)) {
          // A shape per colour, for players who cannot tell the colours apart.
          const c = colour(look),
            m = r[5]
          if (c === 1)
            p.box(mid - 1, y + 8, 3, 3, m)
              .dot(mid - 1, y + 8, r[3])
              .dot(mid + 1, y + 8, r[3])
          if (c === 2) p.box(mid - 2, y + 8, 5, 1, m).box(mid - 2, y + 10, 5, 1, m)
          if (c === 3)
            p.dot(mid, y + 8, m)
              .box(mid - 1, y + 9, 3, 1, m)
              .box(mid - 2, y + 10, 5, 1, m)
          if (c === 4)
            p.dot(mid, y + 7, m)
              .box(mid - 1, y + 8, 3, 2, m)
              .dot(mid, y + 10, m)
        }
        if (look & STAMP) {
          const sx = x + w - 7,
            sy = y + h - 7
          p.box(sx - 1, sy, 8, 6, INK)
            .box(sx, sy - 1, 6, 8, INK)
            .box(sx, sy, 6, 6, paper[5])
          p.map(sx + 0.5, sy + 1, star, { '#': red[3] })
        }
      },
      INK,
    ),
  )
}

// --- machines ---
// Canvas is 24 by 40 with the tile at (2, 18), which leaves room for height.
export const MX = 2,
  MY = 18
const posts = (p: Px, top: number, c: R = steel) => {
  for (const x of [1, 17])
    p.box(x, top, 2, 17 - top, c[2])
      .box(x, top, 1, 17 - top, c[4])
      .box(x, 16, 2, 1, c[0])
}
function hood(p: Px, r: R, top = -15, h = 12) {
  posts(p, top + h - 2)
  p.block(0, top, 20, h, r, 3)
  p.box(1, top + 1, 18, 3, r[4])
    .box(2, top + 1, 16, 1, r[5])
    .box(0, top + h - 3, 20, 3, r[1])
    .box(1, top + h - 3, 18, 1, r[2])
  p.dither(12, top + 5, 7, h - 8, r[2])
}
const arrow = (p: Px, d: number, x: number, y: number, c: string) => {
  for (let i = 0; i < 3; i++) {
    const n = 5 - i * 2
    if (d === 0) p.box(x + i, y - (n >> 1), 1, n, c)
    if (d === 2) p.box(x - i, y - (n >> 1), 1, n, c)
    if (d === 1) p.box(x - (n >> 1), y + i, n, 1, c)
    if (d === 3) p.box(x - (n >> 1), y - i, n, 1, c)
  }
}
// What a filter looks for, drawn in seven pixels.
export function mark(p: Px, filter: number, x: number, y: number) {
  if (filter === 0)
    p.box(x + 1, y, 5, 7, paper[4])
      .box(x, y + 1, 7, 5, paper[4])
      .box(x + 2, y + 2, 3, 3, INK)
      .dot(x + 3, y + 3, mint[4])
  else if (filter <= 6) {
    const r = ramps[filter - 1]
    p.box(x, y + 1, 7, 6, r[3])
      .box(x, y, 7, 2, r[4])
      .box(x, y + 6, 7, 1, r[2])
      .box(x + 3, y, 1, 3, r[5])
  } else if (filter === 7) p.box(x, y, 7, 7, paper[5]).map(x + 1, y + 1, star, { '#': red[3] })
  else if (filter === 8)
    p.box(x, y + 1, 7, 6, pink[3])
      .box(x + 3, y, 1, 7, paper[5])
      .box(x, y + 3, 7, 1, paper[5])
  else if (filter === 9)
    p.box(x, y, 7, 7, kraft[3])
      .box(x + 1, y + 2, 2, 2, red[3])
      .box(x + 4, y + 2, 2, 2, blue[3])
      .box(x + 1, y + 5, 2, 1, lemon[3])
  else
    p.box(x + 1, y + 2, 5, 5, steel[1])
      .box(x + 2, y, 3, 1, steel[3])
      .box(x + 2, y + 1, 1, 1, steel[3])
      .box(x + 4, y + 1, 1, 1, steel[3])
      .box(x + 2, y + 3, 2, 1, steel[4])
}
const chip = (p: Px, r: R) => {
  // Socket with brass legs.
  for (const x of [3, 7, 11, 15])
    p.box(x, 3, 2, 15, gold[3]).box(x, 16, 2, 2, gold[1]).box(x, 3, 1, 2, gold[5])
  p.box(1, 4, 18, 11, r[1])
    .box(1, 3, 18, 10, r[3])
    .box(1, 3, 18, 1, r[5])
    .box(18, 4, 1, 9, r[2])
    .box(1, 12, 18, 3, r[1])
  p.box(3, 5, 14, 7, '#171327')
}
type Draw = (p: Px, f: number, r: number, v: number) => void
type Look = { n?: number; under?: Draw; over?: Draw }
const looks: Partial<Record<Kind, Look>> = {
  splitter: {
    n: 8,
    under: (p, f, r) => {
      p.box(0, -3, 20, 20, INK)
        .box(1, -2, 18, 18, steel[2])
        .box(1, -2, 18, 1, steel[4])
        .box(0, 17, 20, 3, steel[0])
      p.oval(10, 7, 8, 8, steel[0]).oval(10, 7, 7, 7, enamel[3]).oval(9, 6, 5, 5, enamel[4])
      const a = (f / 8) * Math.PI
      for (const d of [0, Math.PI / 2, Math.PI, Math.PI * 1.5])
        p.line(10, 7, 10 + Math.cos(a + d) * 6, 7 + Math.sin(a + d) * 6, enamel[1], 1)
      p.oval(10, 7, 2, 2, gold[3]).dot(9, 6, gold[5])
      for (const d of [r, (r + 1) % 4, (r + 3) % 4])
        arrow(p, d, 10 + sides[d][0] * 7, 7 + sides[d][1] * 7, gold[4])
    },
  },
  merger: {
    n: 2,
    over: (p, f, r) => {
      const [x, y] = sides[r]
      p.box(4, -5, 12, 9, INK).box(5, -4, 10, 6, blue[3]).box(5, -4, 10, 1, blue[5]).box(5, 2, 10, 1, blue[1])
      arrow(p, r, 10 - x, -1 - y, f ? gold[5] : blue[5])
      for (const d of [(r + 1) % 4, (r + 3) % 4])
        p.box(10 + sides[d][0] * 9 - 1, 5 + sides[d][1] * 8, 2, 3, gold[3])
    },
  },
  sorter: {
    n: 4,
    over: (p, f, r, v) => {
      // A signal mast with the chosen colour and a paddle that swings across the belt.
      p.box(0, -13, 4, 29, INK).box(1, -12, 2, 27, steel[3]).box(1, -12, 1, 27, steel[5])
      p.box(-1, -17, 13, 12, INK)
        .box(0, -16, 11, 10, cream[4])
        .box(0, -16, 11, 1, cream[5])
        .box(0, -7, 11, 1, cream[2])
      mark(p, v % 100, 2, -15)
      const flip = v >= 100,
        side = sides[(r + (flip ? 3 : 1)) % 4],
        [ax, ay] = sides[r],
        k = f / 3
      const x = 10 - side[0] * 8 + ax * 6,
        y = 7 - side[1] * 8 + ay * 6
      p.line(
        x,
        y,
        x + (ax * -4 * (1 - k) + side[0] * 13 * k) * 0.9 - ax * 8 * k,
        y + (ay * -4 * (1 - k) + side[1] * 13 * k) * 0.9 - ay * 8 * k,
        INK,
        3,
      )
      p.line(
        x,
        y,
        x + (ax * -4 * (1 - k) + side[0] * 13 * k) * 0.9 - ax * 8 * k,
        y + (ay * -4 * (1 - k) + side[1] * 13 * k) * 0.9 - ay * 8 * k,
        gold[4],
        2,
      )
      arrow(p, (r + (flip ? 3 : 1)) % 4, 10 + side[0] * 6, 7 + side[1] * 6, f ? gold[5] : gold[2])
    },
  },
  buffer: {
    over: (p) => {
      p.box(0, -17, 20, 33, INK)
        .box(1, -16, 18, 31, enamel[2])
        .box(1, -16, 18, 2, enamel[4])
        .box(1, -16, 1, 31, enamel[4])
        .box(17, -14, 2, 28, enamel[1])
      p.box(3, -13, 14, 23, '#141127')
      for (let i = 1; i < 4; i++) p.box(3, -13 + i * 6 - 1, 14, 1, enamel[1])
      p.box(2, 11, 16, 3, enamel[1]).box(3, 12, 14, 1, gold[3])
    },
  },
  bin: {
    n: 4,
    over: (p, f) => {
      const g = ramp.leaf
      p.box(1, -6, 18, 22, INK)
        .box(2, -5, 16, 20, g[2])
        .box(2, -5, 16, 2, g[4])
        .box(2, -3, 2, 17, g[3])
        .box(15, -3, 3, 17, g[1])
        .box(4, -4, 12, 5, '#120e20')
      const o = f === 1 || f === 3 ? 1 : f === 2 ? 2 : 0
      for (let i = 0; i < 6; i++)
        p.box(4 + i * 2, -4 + (i % 2 ? 0 : o), 2, 2, steel[4]).box(
          4 + i * 2,
          0 - (i % 2 ? o : 0),
          2,
          1,
          steel[3],
        )
      for (const [x, y, w, h] of [
        [7, 4, 6, 1],
        [12, 5, 1, 4],
        [6, 6, 1, 4],
        [7, 10, 6, 1],
        [5, 6, 3, 1],
        [11, 9, 3, 1],
      ])
        p.box(x, y, w, h, g[5])
    },
  },
  stamper: {
    n: 5,
    over: (p, f) => {
      const d = [0, 3, 7, 5, 2][f]
      p.box(7, -5, 6, 3 + d, INK)
        .box(8, -5, 4, 2 + d, steel[4])
        .box(8, -5, 1, 2 + d, steel[5])
      p.box(3, -3 + d, 14, 4, INK)
        .box(4, -3 + d, 12, 2, gold[4])
        .box(4, -1 + d, 12, 1, gold[2])
      hood(p, ramp.red)
      p.box(6, -13, 8, 7, INK).box(7, -12, 6, 5, red[1]).map(7.4, -12, star, { '#': gold[4] })
      p.box(2, -10, 2, 2, f ? '#fff3a8' : red[1]).box(16, -10, 2, 2, f ? '#fff3a8' : red[1])
    },
  },
  painter: {
    n: 4,
    over: (p, f, _r, v) => {
      const c = ramps[v]
      p.box(8, -5, 4, 4, INK).box(9, -4, 2, 3, steel[4])
      if (f) {
        p.dither(6 - f, -1, 8 + f * 2, 4, c[4], 2).dither(5 - f, 3, 10 + f * 2, 6, c[3], f === 2 ? 2 : 1)
        p.box(9, -1, 2, 4, c[5])
      }
      hood(p, cream, -11, 8)
      // Glass vat with paint sloshing inside.
      p.box(3, -18, 14, 10, INK)
        .box(4, -17, 12, 8, '#cfe9ee')
        .box(4, -14 + (f % 2), 12, 5 - (f % 2), c[3])
        .box(4, -14 + (f % 2), 12, 1, c[5])
        .box(5, -17, 1, 7, '#ffffff')
        .box(14, -13, 2, 4, c[2])
      p.box(6, -19, 8, 2, steel[3]).box(6, -19, 8, 1, steel[5])
    },
  },
  wrapper: {
    n: 6,
    over: (p, f) => {
      hood(p, ramp.purple, -11, 8)
      p.oval(10, -13, 6, 5, INK).oval(10, -13, 5, 4, pink[3]).oval(9, -14, 3, 2, pink[4])
      const a = (f / 6) * Math.PI
      p.line(
        10 - Math.cos(a) * 4,
        -13 - Math.sin(a) * 3,
        10 + Math.cos(a) * 4,
        -13 + Math.sin(a) * 3,
        pink[1],
      ).box(9, -14, 2, 2, paper[5])
      if (f)
        p.line(5 + (f % 3) * 4, -4, 4 + (f % 4) * 4, 8, pink[5]).line(
          15 - (f % 3) * 4,
          -4,
          16 - (f % 4) * 4,
          8,
          pink[4],
        )
    },
  },
  packer: {
    n: 4,
    over: (p, f) => {
      // An open carton between two arms. Contents are drawn by the scene.
      for (const x of [-1, 17])
        p.box(x, -10, 4, 26, INK)
          .box(x + 1, -9, 2, 24, gold[3])
          .box(x + 1, -9, 1, 24, gold[5])
      p.box(-1, -13, 22, 5, INK).box(0, -12, 20, 3, gold[4]).box(0, -10, 20, 1, gold[2])
      p.box(2, -1, 16, 16, INK)
        .box(3, 3, 14, 11, kraft[3])
        .box(3, 0, 14, 4, kraft[1])
        .box(3, 12, 14, 2, kraft[2])
        .box(3, 4, 14, 1, kraft[4])
      if (f === 0) p.box(0, 1, 3, 5, kraft[4]).box(17, 1, 3, 5, kraft[4])
      else if (f === 1) p.box(3, -1, 4, 4, kraft[4]).box(13, -1, 4, 4, kraft[4])
      else p.box(3, 0, 14, 4, kraft[4]).box(9, 0, 2, 7, paper[4]).box(3, 0, 14, 1, kraft[5])
      p.box(7, 7, 6, 5, paper[4]).box(8, 8, 4, 1, steel[2]).box(8, 10, 3, 1, steel[2])
    },
  },
  scanner: {
    n: 2,
    over: (p, f, _r, v) => {
      posts(p, -10, enamel)
      p.box(-1, -16, 22, 9, INK)
        .box(0, -15, 20, 7, enamel[3])
        .box(0, -15, 20, 1, enamel[5])
        .box(0, -9, 20, 1, enamel[1])
      p.box(5, -17, 11, 11, INK).box(6, -16, 9, 9, '#171327')
      mark(p, v, 7, -15)
      p.box(1, -13, 3, 3, f ? '#aaffb0' : '#23483f').box(17, -13, 2, 3, enamel[1])
    },
  },
  scale: {
    n: 2,
    under: (p) => {
      p.box(1, -1, 18, 15, INK)
        .box(2, 0, 16, 13, steel[3])
        .box(2, 0, 16, 1, steel[5])
        .dither(3, 2, 14, 10, steel[2])
        .box(2, 12, 16, 1, steel[1])
    },
    over: (p, f) => {
      p.box(3, 11, 14, 9, INK)
        .box(4, 12, 12, 7, cream[4])
        .box(4, 12, 12, 1, cream[5])
        .box(5, 13, 10, 5, '#171327')
      if (!f) p.box(7, 15, 2, 1, enamel[2]).box(11, 15, 2, 1, enamel[2])
    },
  },
  button: {
    n: 2,
    over: (p, f) => {
      p.box(2, 0, 16, 16, INK).box(3, 1, 14, 12, gold[4]).box(3, 1, 14, 1, gold[5]).box(3, 13, 14, 2, gold[2])
      for (let i = 0; i < 4; i++) p.box(3 + i * 4, 11, 2, 2, INK)
      const d = f ? 3 : 0
      p.oval(10, 6, 5, 4, INK)
        .box(5, 2 + d, 11, 5 - d, INK)
        .box(6, 3 + d, 9, 4 - d, red[2])
        .oval(10, 2 + d, 4, 3, red[3])
        .box(8, 1 + d, 3, 1, red[5])
    },
  },
  lever: {
    n: 2,
    over: (p, f) => {
      p.box(3, 4, 14, 12, INK)
        .box(4, 5, 12, 8, steel[3])
        .box(4, 5, 12, 1, steel[5])
        .box(4, 13, 12, 2, steel[1])
        .box(6, 7, 8, 4, '#171327')
      p.box(5, 7, 1, 4, f ? steel[1] : red[3]).box(14, 7, 1, 4, f ? mint[4] : steel[1])
      const x = f ? 16 : 4
      p.line(10, 8, x, -5, INK, 4)
        .line(11, 8, x + 1, -4, steel[4], 2)
        .oval(x + 1, -6, 3, 3, INK)
        .oval(x + 1, -6, 2, 2, f ? mint[4] : red[3])
        .dot(x, -7, paper[5])
    },
  },
  lamp: {
    n: 2,
    over: (p, f, _r, v) => {
      const c = v ? ramps[v] : paper
      p.box(6, 11, 8, 5, INK).box(7, 12, 6, 3, steel[2]).box(9, 2, 3, 10, INK).box(10, 2, 1, 10, steel[4])
      p.oval(10, -4, 6, 6, INK)
        .oval(10, -4, 5, 5, f ? c[4] : c[1])
        .oval(9, -5, 2, 2, f ? '#ffffff' : c[2])
        .box(7, 1, 7, 2, INK)
        .box(8, 1, 5, 1, gold[3])
    },
  },
  buzzer: {
    n: 2,
    over: (p, f, _r, v) => {
      p.box(3, 3, 14, 13, INK)
        .box(4, 4, 12, 9, ramp.purple[3])
        .box(4, 4, 12, 1, ramp.purple[5])
        .box(4, 13, 12, 2, ramp.purple[1])
      tiny(p, notes[v], 7, 7, paper[5])
      p.oval(10, -3, 7, 5, INK)
        .oval(10, -3, 6, 4, f ? gold[5] : gold[3])
        .oval(10, -3, 3, 2, gold[1])
        .box(9, -4, 2, 2, INK)
        .box(5, -6, 5, 1, gold[5])
    },
  },
}
const symbols: Partial<Record<Kind, Draw>> = {
  and: (p, f) =>
    p
      .box(6, 6, 5, 5, f ? mint[4] : steel[3])
      .box(11, 7, 2, 3, f ? mint[4] : steel[3])
      .box(4, 7, 2, 1, gold[4])
      .box(4, 9, 2, 1, gold[4])
      .box(13, 8, 3, 1, gold[4]),
  or: (p, f) => {
    const c = f ? mint[4] : steel[3]
    p.box(6, 6, 4, 1, c)
      .box(7, 7, 5, 1, c)
      .box(8, 8, 6, 1, c)
      .box(7, 9, 5, 1, c)
      .box(6, 10, 4, 1, c)
      .box(4, 7, 2, 1, gold[4])
      .box(4, 9, 2, 1, gold[4])
      .box(14, 8, 2, 1, gold[4])
  },
  not: (p, f) => {
    const c = f ? mint[4] : steel[3]
    p.box(6, 6, 1, 5, c)
      .box(7, 7, 2, 3, c)
      .box(9, 8, 2, 1, c)
      .box(12, 7, 2, 3, c)
      .box(4, 8, 2, 1, gold[4])
      .box(15, 8, 1, 1, gold[4])
  },
  xor: (p, f) => {
    const c = f ? mint[4] : steel[3]
    p.box(7, 6, 4, 1, c)
      .box(8, 7, 5, 1, c)
      .box(9, 8, 5, 1, c)
      .box(8, 9, 5, 1, c)
      .box(7, 10, 4, 1, c)
      .box(4, 6, 1, 1, c)
      .box(5, 7, 1, 3, c)
      .box(4, 10, 1, 1, c)
  },
  latch: (p, f) => {
    const c = f ? mint[4] : steel[3]
    p.box(7, 8, 6, 3, c)
      .box(8, 6, 1, 2, c)
      .box(8, 5, 4, 1, c)
      .box(11, 6, 1, f ? 2 : 1, c)
      .box(9, 9, 2, 1, INK)
  },
}
for (const kind of ['and', 'or', 'not', 'xor', 'latch', 'counter', 'timer', 'compare'] as const) {
  const r = {
    and: enamel,
    or: blue,
    not: red,
    xor: ramp.purple,
    latch: pink,
    counter: gold,
    timer: ramp.leaf,
    compare: cream,
  }[kind]
  looks[kind] = {
    n: 2,
    over: (p, f, _r, v) => {
      chip(p, r)
      symbols[kind]?.(p, f, _r, v)
      if (kind === 'compare')
        tiny(p, ops[Math.floor(v / 100)] + (v % 100), v % 100 > 9 ? 4 : 6, 6, f ? mint[4] : gold[4])
      if (kind === 'timer')
        p.box(4, 6, 1, 5, gold[4])
          .box(8, 6, 1, 5, gold[4])
          .box(5, 7, 3, 1, gold[4])
          .box(6, 8, 1, 1, gold[4])
          .box(5, 9, 3, 1, gold[4])
      p.box(16, 1, 2, 2, f ? '#aaffb0' : '#2b4a44')
    },
  }
}
function tunnelLook(p: Px, r: number, out: boolean) {
  // A brick mouth. The open side faces the belt it connects to.
  const open = out ? r : (r + 2) % 4,
    b = ramp.brick
  p.box(0, -12, 20, 28, INK)
  if (open === 1) {
    p.box(1, -11, 18, 26, b[3]).box(1, -11, 18, 3, b[5]).box(1, -8, 18, 1, b[1])
    for (let y = -6; y < 15; y += 3) p.box(1, y, 18, 1, b[2]).box(3 + ((y + 6) % 2) * 5, y - 2, 1, 2, b[2])
    p.box(3, -2, 14, 18, INK)
      .box(4, -4, 12, 3, INK)
      .box(4, -1, 12, 17, '#120d1e')
      .dither(4, 6, 12, 9, '#2c2743')
    p.box(3, -3, 14, 1, gold[4])
  } else if (open === 3) {
    p.box(0, -12, 20, 8, '#0000').box(1, -8, 18, 9, b[5]).box(1, 1, 18, 14, b[3]).box(1, 1, 18, 1, b[1])
    for (let y = 4; y < 15; y += 3) p.box(1, y, 18, 1, b[2]).box(3 + (y % 2) * 6, y - 2, 1, 2, b[2])
    p.box(6, 5, 8, 6, INK).box(7, 6, 6, 4, gold[3])
    arrow(p, 3, 10, 9, INK)
  } else {
    const x = open === 0 ? 1 : 5
    p.box(1, -11, 18, 9, b[5]).box(1, -3, 18, 1, b[1]).box(1, -2, 18, 17, b[3])
    for (let y = 1; y < 15; y += 3) p.box(1, y, 18, 1, b[2]).box(4 + (y % 2) * 6, y - 2, 1, 2, b[2])
    p.box(open === 0 ? 14 : 0, -5, 6, 19, INK)
      .box(open === 0 ? 15 : 0, -4, 5, 17, '#120d1e')
      .box(open === 0 ? 13 : 6, -5, 1, 18, gold[4])
    p.box(x + 1, 4, 9, 7, INK).box(x + 2, 5, 7, 5, gold[3])
    arrow(p, r, x + (r ? 7 : 4), 7, INK)
  }
}
function pusherLook(p: Px, f: number, r: number) {
  const [dx, dy] = sides[r],
    reach = [0, 5, 11, 6][f]
  const body = () =>
    p
      .box(2, -7, 16, 23, INK)
      .box(3, -6, 14, 9, ramp.brick[4])
      .box(3, -6, 14, 1, ramp.brick[5])
      .box(3, 3, 14, 12, ramp.brick[3])
      .box(3, 13, 14, 2, ramp.brick[1])
      .box(5, 6, 10, 5, '#171327')
      .box(6, 7, 3, 3, f ? '#ffe9a0' : gold[1])
      .box(11, 7, 3, 3, f ? '#ffe9a0' : gold[1])
  const plate = () => {
    if (dx) {
      const x = dx > 0 ? 16 + reach : 2 - reach
      p.box(dx > 0 ? 12 : x, 3, 6 + reach, 4, INK).box(dx > 0 ? 12 : x, 4, 6 + reach, 2, steel[5])
      p.box(x, -4, 4, 17, INK)
        .box(x + 1, -3, 2, 15, gold[4])
        .box(x + 1, -3, 1, 15, gold[5])
    } else {
      const y = dy > 0 ? 12 + reach : -8 - reach
      p.box(8, dy > 0 ? 8 : y, 4, 6 + reach, INK).box(9, dy > 0 ? 8 : y, 2, 6 + reach, steel[5])
      p.box(1, y, 18, 5, INK)
        .box(2, y + 1, 16, 3, gold[4])
        .box(2, y + 1, 16, 1, gold[5])
    }
  }
  if (r === 3) {
    plate()
    body()
  } else {
    body()
    plate()
  }
}
const chuteLook = (p: Px, r: number) => {
  const open = r === 2 ? 0 : 1
  p.box(-1, -17, 22, 33, INK)
    .box(0, -16, 20, 12, steel[3])
    .box(0, -16, 20, 2, steel[5])
    .box(0, -4, 20, 19, steel[2])
    .dither(0, -12, 20, 6, steel[2])
  p.box(0, -7, 20, 3, gold[4])
  for (let i = 0; i < 5; i++) p.box(i * 4 + 1, -7, 2, 3, INK)
  if (r % 2 === 0) {
    p.box(open ? 5 : 0, -3, 15, 16, '#0f0b1c')
    for (let i = 0; i < 4; i++)
      p.box((open ? 16 : 0) + (i % 2), -3 + i * 4, 3, 4, i % 2 ? '#c9574a' : '#a83e44')
  } else p.box(3, -3, 14, 16, '#0f0b1c')
}
export type Machine = { under?: Sheet; over?: Sheet; belt: boolean }
// Tunnels pass `v` 1 for the way out. Sorters pass their filter plus 100 when mirrored.
export function machine(kind: number, r: number, v: number): Machine {
  const name = kinds[kind],
    l = looks[name],
    size = [24, 40] as const
  const make = (part: string, n: number, draw: (p: Px, f: number) => void) =>
    keep(`${name}${part}${r}.${v}`, () =>
      sheet(size[0], size[1], n, (p, f) => {
        p.g.translate(MX, MY)
        draw(p, f)
      }),
    )
  if (name === 'tunnel') return { over: make('o', 1, (p) => tunnelLook(p, r, v === 1)), belt: true }
  if (name === 'chute') return { over: make('o', 1, (p) => chuteLook(p, r)), belt: true }
  if (name === 'pusher')
    return {
      over: keep(`pusher${r}`, () =>
        sheet(56, 64, 4, (p, f) => {
          p.g.translate(18, 30)
          pusherLook(p, f, r)
        }),
      ),
      belt: false,
    }
  if (!l) return { belt: name === 'belt' }
  return {
    under: l.under && make('u', l.n ?? 1, (p, f) => l.under!(p, f, r, v)),
    over: l.over && make('o', l.n ?? 1, (p, f) => l.over!(p, f, r, v)),
    belt: ['merger', 'sorter', 'stamper', 'painter', 'wrapper', 'scanner', 'scale'].includes(name),
  }
}
export const variant = (kind: number, v: number, m: number) =>
  kind === K.sorter ? v + m * 100 : [K.scanner, K.painter, K.lamp, K.buzzer, K.compare].includes(kind) ? v : 0
const icons = new Map<string, string>()
// Data URL of a part, for buttons.
export function icon(kind: number, v: number, r = 0) {
  const key = kind + '.' + v + '.' + r
  if (!icons.has(key)) {
    const c = document.createElement('canvas')
    c.width = 26
    c.height = 40
    const g = c.getContext('2d')!,
      m = machine(kind, r, variant(kind, v, 0))
    if (m.belt) g.drawImage(belt(r, r).image, 0, 0, T, T + 4, 3, 15, T, T + 4)
    if (kind === K.dock)
      new Px(g)
        .box(3, 15, 20, 21, INK)
        .box(4, 16, 18, 19, ramp.steel[2])
        .box(4, 16, 18, 3, ramp.gold[4])
        .box(4, 32, 18, 3, ramp.gold[4])
        .box(9, 21, 8, 2, ramp.gold[3])
        .box(11, 23, 4, 2, ramp.gold[3])
        .box(7, 27, 12, 4, INK)
    for (const s of [m.under, m.over])
      if (s)
        g.drawImage(s.image, kind === K.pusher ? 16 : 0, kind === K.pusher ? 12 : 0, 24, 40, 1, 0, 24, 40)
    icons.set(key, c.toDataURL())
  }
  return icons.get(key)!
}
export function parcelIcon(look: number) {
  const key = 'p' + look
  if (!icons.has(key)) icons.set(key, parcel(look).image.toDataURL())
  return icons.get(key)!
}
