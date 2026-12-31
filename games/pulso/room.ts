// The building around the floor: walls, windows, yard and light through the day.
import { Px, ramp } from '../common/pixel'
import { INK, T, blue, cream, kraft, lemon } from './art'
import type { Level } from './levels'

const { brick, steel, wood, leaf, gold, paper, red, mint } = ramp
export const WALL = 58 // height of the back wall
const pad = 380 // painted ground around the building
export type Pane = { x: number; y: number; w: number; h: number }
export type Room = {
  image: HTMLCanvasElement
  x: number
  y: number
  panes: Pane[]
  lamps: { x: number; y: number }[]
  bells: number[]
}
const noise = (x: number, y: number) => {
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263)
  n = Math.imul(n ^ (n >>> 13), 1274126177)
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296
}
const speckle = (p: Px, x: number, y: number, w: number, h: number, colors: string[], rate: number) => {
  for (let i = 0; i < w * h * rate; i++) {
    const a = noise(i, x + y * 3),
      b = noise(i + 9999, x * 5 + y)
    p.dot(x + Math.floor(a * w), y + Math.floor(b * h), colors[i % colors.length])
  }
}
function ground(p: Px, W: number, H: number, yardRight: boolean, yardLeft: boolean) {
  const x0 = -pad,
    y0 = -pad,
    w = W + pad * 2,
    h = H + pad * 2
  p.box(x0, y0, w, h, '#4d7a45')
  for (let y = y0; y < y0 + h; y += 10)
    for (let x = x0; x < x0 + w; x += 10) {
      const n = noise(x, y)
      if (n < 0.4)
        p.box(x + n * 12, y + ((n * 97) % 8), 3, 1, '#5d8f4c').box(
          x + n * 12 + 1,
          y + ((n * 97) % 8) - 1,
          1,
          1,
          '#79a955',
        )
      else if (n < 0.62) p.box(x + ((n * 31) % 8), y + ((n * 53) % 8), 4, 2, '#436c42')
      else if (n > 0.965)
        p.box(x + 3, y + 3, 2, 2, [paper[5], '#f7b7d2', lemon[4]][Math.floor(n * 1000) % 3]).dot(
          x + 3,
          y + 5,
          leaf[2],
        )
    }
  const asphalt = (x: number, wide: number) => {
    p.box(x, y0, wide, h, '#4a4658')
    speckle(p, x, y0, wide, h, ['#56526a', '#403c50', '#5f5b72'], 0.02)
    p.box(x, y0, 2, h, '#6b6780')
  }
  if (yardRight) asphalt(W + 10, pad - 10)
  if (yardLeft) asphalt(-pad, pad - 10)
  // Pavement along the front, with hedges.
  p.box(-30, H + 12, W + 60, 16, '#8d8391')
    .box(-30, H + 12, W + 60, 1, '#a79dab')
    .box(-30, H + 27, W + 60, 2, '#5d5568')
  for (let x = -30; x < W + 30; x += 16) p.box(x, H + 13, 1, 14, '#766c7d')
  for (let x = -24; x < W + 24; x += 38) {
    const n = noise(x, 3)
    p.box(x, H + 32, 30, 12, leaf[1]).box(x + 1, H + 30, 28, 11, leaf[2])
    for (let i = 0; i < 16; i++)
      p.box(x + 1 + noise(i, x) * 26, H + 30 + noise(x, i) * 9, 2, 1, i % 3 ? leaf[3] : leaf[4])
    if (n > 0.5) p.box(x + 8, H + 32, 2, 2, red[4]).box(x + 19, H + 35, 2, 2, ramp.pink[4])
  }
}
function wall(p: Px, W: number, panes: Pane[], bells: number[], id: string) {
  p.box(-12, -WALL - 8, W + 24, 10, '#2b2136')
    .box(-12, -WALL - 8, W + 24, 2, '#4a3b58')
    .box(-12, -WALL + 1, W + 24, 1, INK)
  // Plaster above, bricks showing through, wood below.
  p.box(0, -WALL + 2, W, WALL - 2, '#c98f6a')
  for (let y = -WALL + 2; y < -16; y += 5)
    for (let x = -(((y + WALL) / 5) % 2) * 6; x < W; x += 12) {
      const n = noise(x + 7, y)
      const r = n < 0.12 ? brick[4] : n < 0.7 ? '#a8624f' : '#9c5749'
      p.box(Math.max(0, x), y, Math.min(11, W - x, 11 + Math.min(0, x)), 4, r)
      if (n > 0.3) p.box(Math.max(0, x), y, Math.min(11, W - x, 11 + Math.min(0, x)), 1, '#b97259')
    }
  p.box(0, -WALL + 2, W, 4, '#7c4541')
  p.box(0, -18, W, 18, wood[2])
    .box(0, -18, W, 2, wood[4])
    .box(0, -16, W, 1, wood[1])
    .box(0, -3, W, 3, wood[1])
  for (let x = 6; x < W; x += 12) p.box(x, -15, 1, 12, wood[1]).box(x + 1, -15, 1, 12, wood[3])
  for (const { x, y, w, h } of panes) {
    // Opening is cut later so the sky can move behind it.
    p.box(x - 4, y - 3, w + 8, h + 8, INK)
      .box(x - 3, y - 2, w + 6, h + 5, cream[3])
      .box(x - 3, y - 2, w + 6, 1, cream[5])
      .box(x - 5, y + h + 2, w + 10, 4, INK)
      .box(x - 4, y + h + 2, w + 8, 2, cream[4])
  }
  // Something different between every pair of windows.
  const spots = panes.slice(0, -1).map((a, i) => (a.x + a.w + panes[i + 1].x) / 2)
  spots.forEach((x, i) => {
    if (bells.some((b) => Math.abs(b - x) < 22)) return
    const n = Math.floor(noise(i + 3, id.length + id.charCodeAt(0)) * 5)
    if (n === 0) {
      p.box(x - 8, -46, 16, 16, INK)
        .box(x - 7, -45, 14, 14, paper[4])
        .box(x - 1, -43, 1, 6, INK)
        .box(x, -38, 4, 1, red[3])
      for (const [a, b] of [
        [-1, -45],
        [-1, -33],
        [-6, -39],
        [5, -39],
      ])
        p.box(x + a, b, 2, 2, wood[2])
    } else if (n === 1) {
      p.box(x - 9, -47, 18, 24, INK)
        .box(x - 8, -46, 16, 22, blue[2])
        .box(x - 8, -46, 16, 1, blue[4])
        .box(x - 5, -41, 10, 7, kraft[4])
        .box(x - 5, -41, 10, 2, kraft[5])
        .box(x - 1, -41, 2, 7, red[3])
        .box(x - 6, -31, 12, 1, paper[4])
        .box(x - 4, -29, 8, 1, paper[4])
    } else if (n === 2) {
      p.box(x - 11, -30, 22, 3, wood[4])
        .box(x - 11, -27, 22, 1, wood[1])
        .box(x - 9, -37, 7, 7, kraft[3])
        .box(x - 9, -37, 7, 2, kraft[4])
        .box(x - 1, -35, 5, 5, red[3])
        .box(x - 1, -35, 5, 1, red[4])
        .box(x + 5, -38, 5, 8, mint[2])
        .box(x + 5, -38, 5, 1, mint[4])
    } else if (n === 3) {
      p.box(x - 7, -46, 14, 22, INK)
        .box(x - 6, -45, 12, 20, steel[2])
        .box(x - 6, -45, 12, 1, steel[4])
        .box(x - 4, -42, 3, 3, red[3])
        .box(x + 1, -42, 3, 3, leaf[4])
        .box(x - 4, -36, 8, 1, steel[1])
        .box(x - 4, -33, 8, 1, steel[1])
        .box(x - 1, -24, 2, 7, steel[1])
    } else {
      p.box(x - 3, -WALL + 6, 7, WALL - 24, steel[1])
        .box(x - 2, -WALL + 6, 2, WALL - 24, steel[4])
        .box(x, -WALL + 6, 3, WALL - 24, steel[2])
      for (const y of [-46, -30]) p.box(x - 4, y, 9, 3, steel[1]).box(x - 4, y, 9, 1, steel[4])
      p.oval(x + 0.5, -38, 5, 5, INK)
        .oval(x + 0.5, -38, 4, 4, red[3])
        .oval(x + 0.5, -38, 1, 1, red[1])
    }
  })
  for (const b of bells) p.box(b - 9, -47, 18, 3, wood[4]).box(b - 9, -44, 18, 1, wood[1])
  // String lights are wires here. The bulbs glow at night.
  for (let x = 0; x < W; x += 1)
    p.dot(x, -WALL + 8 + Math.round(Math.sin(((x % 40) / 40) * Math.PI) * 5), '#3a2738')
}
function floor(p: Px, W: number, H: number) {
  for (let y = 0; y < H; y += T)
    for (let x = 0; x < W; x += T) {
      const n = noise(x + 1, y + 5),
        odd = (x / T + y / T) % 2
      p.box(x, y, T, T, odd ? '#6d5a68' : '#665461')
        .box(x, y, T, 1, '#7b6775')
        .box(x, y, 1, T, '#756170')
        .box(x, y + T - 1, T, 1, '#54434f')
        .box(x + T - 1, y, 1, T, '#54434f')
      if (n < 0.18) p.box(x + 4 + n * 40, y + 6, 4, 1, '#5a4855').box(x + 7 + n * 40, y + 7, 1, 4, '#5a4855')
      else if (n > 0.86) p.dither(x + 3, y + 3, 14, 13, '#5f4d5a', 1)
      p.dot(x + 2, y + 2, '#897484')
    }
  p.dither(0, 0, W, 5, '#33263a', 3).dither(0, 5, W, 5, '#33263a', 1)
}
export function buildRoom(level: Level, mode: string): Room {
  const W = level.w * T,
    H = level.h * T,
    at = [...level.docks]
  const c = document.createElement('canvas')
  c.width = W + pad * 2
  c.height = H + pad * 2
  const g = c.getContext('2d')!,
    p = new Px(g)
  g.translate(pad, pad)
  const right = at.some((d) => d.x > 0),
    left = at.some((d) => d.x === 0)
  ground(p, W, H, right, left)
  p.box(-4, H + 8, W + 14, 5, '#0000003a')
  const bells = mode === 'vs' ? [W * 0.25, W * 0.75] : [W / 2]
  // Windows keep clear of the bells.
  const panes: Pane[] = []
  const n = Math.max(2, Math.round(W / 74)),
    gap = W / n
  for (let i = 0; i < n; i++) {
    const x = Math.round(gap * (i + 0.5) - 19)
    if (!bells.some((b) => Math.abs(b - x - 19) < 32)) panes.push({ x, y: -WALL + 12, w: 38, h: 24 })
  }
  wall(p, W, panes, bells, level.id)
  floor(p, W, H)
  // Side walls seen from above, open at the docks and chutes.
  const open = (x: number, y: number) =>
    level.docks.some((d) => d.x === x && d.y === y) || level.chutes.some((d) => d.x === x && d.y === y)
  for (const [x, col] of [
    [-12, 0],
    [W, level.w - 1],
  ] as const) {
    for (let row = -3; row <= level.h; row++) {
      const y = row * T,
        gapped = row >= 0 && row < level.h && open(col, row)
      if (gapped)
        p.box(x, y, 12, T, '#1c1628')
          .box(x, y, 12, 2, gold[3])
          .box(x, y + T - 2, 12, 2, gold[3])
      else
        p.box(x, y, 12, row === level.h ? 8 : T, '#3a2c46')
          .box(x + (x < 0 ? 10 : 0), y, 2, row === level.h ? 8 : T, '#5b4766')
          .box(x + (x < 0 ? 0 : 10), y, 2, row === level.h ? 8 : T, '#241a30')
    }
  }
  p.box(-12, H, W + 24, 8, '#3a2c46')
    .box(-12, H, W + 24, 2, '#5b4766')
    .box(-12, H + 7, W + 24, 1, '#1c1428')
  // Ducts feed the chutes from outside.
  for (const d of level.chutes)
    if (d.x === 0) {
      const y = d.y * T
      p.box(-70, y - 9, 60, 24, INK)
        .box(-70, y - 8, 60, 22, steel[2])
        .box(-70, y - 8, 60, 4, steel[4])
        .box(-70, y - 8, 60, 1, steel[5])
        .box(-70, y + 9, 60, 5, steel[1])
      for (let x = -66; x < -12; x += 14) p.box(x, y - 9, 3, 24, steel[1]).box(x, y - 9, 1, 24, steel[4])
      p.box(-110, y - 40, 42, 64, INK)
        .box(-109, y - 39, 40, 62, brick[3])
        .box(-109, y - 39, 40, 10, brick[4])
        .box(-109, y - 39, 40, 1, brick[5])
        .box(-100, y - 22, 22, 12, INK)
        .box(-99, y - 21, 20, 10, lemon[4])
      for (let k = 0; k < 5; k++) p.box(-109, y - 5 + k * 6, 40, 1, brick[2])
    }
  for (const d of level.docks) {
    const y = d.y * T,
      out = d.x > 0 ? W + 12 : -100
    p.box(out, y - 12, 88, 1, '#d8c36a').box(out, y + 32, 88, 1, '#d8c36a')
    p.box(d.x > 0 ? W + 104 : -106, y - 8, 3, 36, '#d8c36a')
  }
  for (const { x, y, w, h } of panes) g.clearRect(x, y, w, h)
  const lamps = []
  const cols = Math.max(1, Math.round(W / 120)),
    rows = Math.max(1, Math.round(H / 110))
  for (let i = 0; i < cols; i++)
    for (let j = 0; j < rows; j++) lamps.push({ x: ((i + 0.5) * W) / cols, y: ((j + 0.5) * H) / rows })
  return { image: c, x: -pad, y: -pad, panes, lamps, bells }
}

// --- daylight ---
export type Tone = { a: [number, number, number]; top: string; low: string; sun: number }
const day: [hour: number, tone: Tone][] = [
  [0, { a: [0.3, 0.32, 0.58], top: '#10143a', low: '#2a2f66', sun: 0 }],
  [5, { a: [0.36, 0.36, 0.6], top: '#1f2456', low: '#6a4a86', sun: 0 }],
  [6.5, { a: [0.78, 0.66, 0.7], top: '#5a6fc0', low: '#ffb59a', sun: 0.45 }],
  [9, { a: [0.98, 0.95, 0.9], top: '#5fa8e0', low: '#cfeefa', sun: 0.9 }],
  [15, { a: [1, 0.96, 0.9], top: '#5a9fdc', low: '#d5effa', sun: 1 }],
  [17.5, { a: [0.94, 0.78, 0.7], top: '#6a7fcf', low: '#ffca8a', sun: 0.95 }],
  [19, { a: [0.66, 0.5, 0.62], top: '#4a3f86', low: '#f77f5e', sun: 0.4 }],
  [21, { a: [0.36, 0.35, 0.6], top: '#171a48', low: '#3c3a7a', sun: 0 }],
  [24, { a: [0.3, 0.32, 0.58], top: '#10143a', low: '#2a2f66', sun: 0 }],
]
const mix = (a: string, b: string, f: number) => {
  const p = parseInt(a.slice(1), 16),
    q = parseInt(b.slice(1), 16)
  const m = (s: number) => Math.round(((p >> s) & 255) * (1 - f) + ((q >> s) & 255) * f)
  return '#' + ((m(16) << 16) | (m(8) << 8) | m(0)).toString(16).padStart(6, '0')
}
export function daylight(hour: number, rain: number): Tone {
  const h = ((hour % 24) + 24) % 24
  const i = Math.max(
    0,
    day.findIndex(([at], n) => h >= at && h < (day[n + 1]?.[0] ?? 25)),
  )
  const [h0, p] = day[i],
    [h1, q] = day[Math.min(day.length - 1, i + 1)]
  const f = h1 > h0 ? (h - h0) / (h1 - h0) : 0,
    n = (k: 0 | 1 | 2) => (p.a[k] + (q.a[k] - p.a[k]) * f) * (1 - rain * [0.24, 0.17, 0.06][k])
  return {
    a: [n(0), n(1), n(2)],
    top: mix(mix(p.top, q.top, f), '#3a4058', rain * 0.6),
    low: mix(mix(p.low, q.low, f), '#6d7488', rain * 0.6),
    sun: (p.sun + (q.sun - p.sun) * f) * (1 - rain * 0.75),
  }
}
// Sky, skyline and rain behind one window.
export function sky(g: CanvasRenderingContext2D, { x, y, w, h }: Pane, tone: Tone, t: number, rain: number) {
  for (let j = 0; j < h; j += 3) {
    g.fillStyle = mix(tone.top, tone.low, j / h)
    g.fillRect(x, y + j, w, 3)
  }
  const dark = tone.sun < 0.25
  if (dark && rain < 0.5) {
    g.fillStyle = '#fff6d8'
    for (let i = 0; i < 6; i++)
      if ((t * 0.7 + i * 1.7) % 6 > 0.5) g.fillRect(x + ((i * 23 + x) % w), y + ((i * 7) % 12), 1, 1)
  }
  g.save()
  g.beginPath()
  g.rect(x, y, w, h)
  g.clip()
  g.fillStyle = dark ? '#4a4f86' : rain > 0.3 ? '#a4adba' : '#ffffff'
  for (let i = 0; i < 3; i++) {
    const cx = x + ((t * (2 + i) + i * 61 + x * 3) % (w + 40)) - 30,
      cy = y + 3 + i * 5
    g.fillRect(cx, cy, 18, 3)
    g.fillRect(cx + 4, cy - 2, 9, 2)
  }
  g.fillStyle = dark ? '#1b1d44' : '#7f9cb8'
  for (let i = 0; i < 7; i++) {
    const bx = x + i * 6 - 1,
      tall = 5 + (((x + i * 13) * 7) % 9)
    g.fillRect(bx, y + h - tall, 5, tall)
    if (!dark) continue
    g.fillStyle = '#ffd98a'
    if ((x + i) % 3) g.fillRect(bx + 1, y + h - tall + 2, 1, 1)
    if ((x + i) % 2) g.fillRect(bx + 3, y + h - tall + 4, 1, 1)
    g.fillStyle = '#1b1d44'
  }
  if (rain) {
    g.fillStyle = '#d5e6ff'
    g.globalAlpha = 0.55
    for (let i = 0; i < 16 * rain; i++)
      g.fillRect(x + ((i * 17 + Math.floor(t * 9) * 5) % w), y + ((i * 11 + t * 90) % h), 1, 4)
    g.globalAlpha = 1
  }
  g.fillStyle = cream[3]
  g.fillRect(x + (w >> 1) - 1, y, 2, h)
  g.fillRect(x, y + (h >> 1) - 1, w, 2)
  g.restore()
}
