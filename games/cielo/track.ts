import { clamp, rng } from '../common/net'

export type { Jet } from './jet'
export type Point = { x: number; y: number; z: number }
export type Gate = Point & { r: number }
export type Kind = 'hills' | 'spires' | 'mesa' | 'atoll' | 'cone' | 'ridge' | 'rim'
export type Island = {
  kind: Kind
  seed: number
  x: number
  z: number
  size: number
  peak: number
  angle: number
  rocks: { x: number; z: number; height: number; r: number }[]
}
export const LIMIT = 1800
export const CEILING = 640
export const aircraft = [
  {
    code: 'JX-4',
    name: 'Kestrel',
    role: 'Agile',
    special: 'Swarm',
    hue: 0xe74721,
    note: 'Turns inside anyone. Six small missiles for a crowd.',
    speed: 84,
    turn: 1.3,
    roll: 4.6,
    corner: 62,
    armor: 1,
    gun: 6,
  },
  {
    code: 'S-9',
    name: 'Vapor',
    role: 'Fast',
    special: 'Rail lance',
    hue: 0x1b83d6,
    note: 'Fastest jet up here. One piercing shot across the map.',
    speed: 104,
    turn: 1.02,
    roll: 3.8,
    corner: 78,
    armor: 0.94,
    gun: 6,
  },
  {
    code: 'G-12',
    name: 'Kodiak',
    role: 'Armored',
    special: 'Flak burst',
    hue: 0xd9a21f,
    note: 'Heavy cannon and thick skin. Flak clears jets and missiles.',
    speed: 78,
    turn: 1.06,
    roll: 3.1,
    corner: 56,
    armor: 0.68,
    gun: 9,
  },
]

// The first eight gates of the course.
export const ring = (i: number) => ({
  x: 112 * Math.sin(i * 0.72),
  y: 83 - 24 * Math.sin(i * 0.54),
  z: 330 - (i % 8) * 88,
})

const hash = (x: number, z: number, s: number) => {
  let h = Math.imul(x, 374761393) ^ Math.imul(z, 668265263) ^ Math.imul(s + 1, 1274126177)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}
export function noise(x: number, z: number, s = 0) {
  const i = Math.floor(x),
    j = Math.floor(z),
    u = x - i,
    v = z - j,
    a = u * u * (3 - 2 * u),
    b = v * v * (3 - 2 * v)
  const n0 = hash(i, j, s) * (1 - a) + hash(i + 1, j, s) * a,
    n1 = hash(i, j + 1, s) * (1 - a) + hash(i + 1, j + 1, s) * a
  return n0 * (1 - b) + n1 * b
}
const fbm = (x: number, z: number, s: number) =>
  noise(x, z, s) * 0.53 + noise(x * 2.1, z * 2.1, s + 7) * 0.29 + noise(x * 4.3, z * 4.3, s + 13) * 0.18
const smooth = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a), 0, 1)
  return t * t * (3 - 2 * t)
}

// Four winding canyons cut the caldera rim.
const cuts = [0.9, 2.5, 4.1, 5.6]
export function cutPoint(k: number, r: number, y = 42): Point {
  const a = cuts[k] + 0.09 * Math.sin((r - 620) / 62)
  return { x: Math.sin(a) * r, y, z: Math.cos(a) * r }
}
function island(kind: Kind, x: number, z: number, size: number, peak: number, angle = 0, spots = 6): Island {
  const seed = Math.round(Math.abs(x * 3 + z * 7)) % 997,
    random = rng(seed + 5)
  const rocks = Array.from({ length: spots }, (_, i) => {
    if (kind === 'rim') {
      const a = cuts[i % 4] + 0.8
      return { x: Math.sin(a) * 620, z: Math.cos(a) * 620, height: peak, r: 80 }
    }
    const a = i * 2.4 + random(),
      d = i ? (0.22 + 0.5 * Math.sqrt(random())) * size : 0
    return {
      x: x + Math.sin(a) * d,
      z: z + Math.cos(a) * d,
      height: peak * (i ? 0.42 + random() * 0.5 : 1),
      r: size * (0.11 + random() * 0.08),
    }
  })
  return { kind, seed, x, z, size, peak, angle, rocks }
}
const lagoon = [
  island('spires', 400, -150, 190, 138, 0, 9),
  island('hills', -440, 120, 235, 150, 0.4),
  island('mesa', 380, 370, 165, 98),
  island('atoll', 10, 40, 145, 9),
  island('cone', -330, -590, 235, 205),
  island('spires', -80, -790, 130, 120, 0, 6),
  island('mesa', 640, -660, 140, 74),
  island('ridge', -800, -190, 210, 128, 1.1),
  island('hills', 250, 800, 140, 56, 1),
  island('atoll', -440, 660, 125, 8),
  island('ridge', 930, 130, 200, 160, 0.2),
  island('spires', 720, 700, 120, 96, 0, 7),
  island('hills', -790, 470, 150, 84, 2),
  // An outer island chain gives fast jets room to disengage and re-enter through cover.
  island('atoll', -1220, -740, 244, 13),
  island('spires', -1410, -210, 160, 163, 0, 10),
  island('ridge', -1410, 400, 232, 184, 0.42),
  island('mesa', -980, 1090, 178, 98),
  island('cone', -275, 1430, 238, 205),
  island('hills', 360, 1450, 205, 107, 0.2),
  island('ridge', 1160, 920, 266, 157, -0.8),
  island('spires', 1390, 120, 184, 189, 0, 8),
  island('atoll', 1380, -540, 221, 11),
  island('ridge', 865, -1230, 240, 169, 1.21),
  island('spires', -165, -1435, 208, 151, 0, 12),
  island('hills', -620, -1370, 148, 90),
]
const ember = [
  island('rim', 0, 0, 800, 178, 0, 8),
  island('cone', -310, 60, 165, 146),
  island('spires', 290, -70, 125, 118, 0, 7),
  island('mesa', 930, 320, 130, 88),
  island('ridge', -980, -250, 170, 120, 0.3),
  island('spires', 180, -1000, 130, 104, 0, 7),
  island('hills', -330, 1010, 140, 60),
  // Broken volcanic ridges outside the four canyon exits.
  island('cone', 1420, 0, 264, 225),
  island('ridge', 1320, 640, 248, 172, 0.87),
  island('ridge', 930, 1090, 273, 199, 0.87),
  island('spires', 325, 1530, 186, 150, 0, 9),
  island('mesa', -525, 1480, 179, 106),
  island('ridge', -1020, 1070, 290, 167, 0.55),
  island('spires', -1470, 465, 165, 135),
  island('cone', -1450, -170, 249, 218),
  island('ridge', -1025, -990, 270, 182, 1.23),
  island('ridge', -570, -1450, 198, 133, 1.23),
  island('mesa', 315, -1470, 195, 109),
  island('spires', 1090, -1010, 217, 174, 0, 11),
]
export const archipelago = (sunset: boolean) => (sunset ? ember : lagoon)

function shape(o: Island, x: number, z: number) {
  const dx = x - o.x,
    dz = z - o.z,
    far = Math.hypot(dx, dz)
  if (far > o.size * 1.25) return -14
  const s = o.seed,
    warp = 0.82 + 0.4 * fbm(x / (o.size * 0.42), z / (o.size * 0.42), s),
    d = far / (o.size * warp),
    grain = fbm(x / 34, z / 34, s + 3)
  if (o.kind === 'rim') {
    let h = -14 + (o.peak + 14) * smooth(1, 0.12, Math.abs(far - 625) / (150 * (0.8 + 0.4 * warp)))
    h *= 0.72 + 0.5 * grain
    h -= 16 * Math.abs(Math.sin(h * 0.09)) * 0.4
    for (let k = 0; k < 4; k++) {
      const p = cutPoint(k, far),
        off = Math.hypot(p.x - x, p.z - z)
      if (Math.abs(far - 625) < 190) h = Math.min(h, 7 + 185 * smooth(38, 88, off + grain * 9))
    }
    return h
  }
  const shore = 16 * (1 - d) - 1
  let h = Math.min(shore, 5) + (d > 1 ? -8 * (d - 1) * 4 : 0)
  if (o.kind === 'atoll') {
    const band = Math.abs(d - 0.74)
    return -5 + (o.peak + 5) * smooth(0.24, 0.05, band) * (0.65 + 0.6 * grain) + (d > 1 ? -9 : 0)
  }
  if (o.kind === 'hills') {
    h += o.peak * smooth(0.92, 0.05, d) ** 1.35 * (0.55 + 0.75 * fbm(x / 95, z / 95, s))
    for (const q of o.rocks)
      h = Math.max(
        h,
        q.height * 0.8 * smooth(2.6, 0, Math.hypot(x - q.x, z - q.z) / q.r) * (0.75 + 0.4 * grain),
      )
  } else if (o.kind === 'mesa') {
    const step = smooth(0.8, 0.7, d) * 0.55 + smooth(0.55, 0.46, d) * 0.45
    h += o.peak * step * (0.86 + 0.2 * grain)
  } else if (o.kind === 'cone') {
    const body = smooth(1, 0.02, d) ** 1.7
    h +=
      o.peak *
      body *
      (0.86 + 0.24 * grain) *
      (1 - 0.13 * Math.abs(Math.sin(Math.atan2(dx, dz) * 7 + grain * 3)))
    h -= o.peak * 0.36 * smooth(0.17, 0.05, d)
  } else if (o.kind === 'ridge') {
    const c = Math.cos(o.angle),
      n = Math.sin(o.angle),
      along = (dx * n + dz * c) / o.size,
      across = (dx * c - dz * n + 30 * Math.sin(along * 5)) / o.size
    const crest = Math.max(0, 1 - Math.abs(across) * 2.6) * smooth(0.95, 0.35, Math.abs(along))
    h += o.peak * crest * (0.62 + 0.6 * fbm(x / 60, z / 60, s))
  } else {
    for (const q of o.rocks) {
      const e = Math.hypot(x - q.x, z - q.z) / (q.r * (0.8 + 0.5 * grain))
      h = Math.max(h, q.height * (0.9 + 0.14 * grain) * smooth(1.25, 0.72, e))
    }
  }
  return h
}
// Keep the original six-metre sampling grid aligned with world zero so the
// mission gates, cargo flight paths and spawn clearances stay unchanged.
const CELL = 6,
  HALF = LIMIT + 120,
  N = (HALF * 2) / CELL + 1
export const grid = { half: HALF, n: N, cell: CELL }
const fields = new Map<Island[], Float32Array>()
// One height field serves collisions, the visible mesh and the shallow water.
export function heights(land: Island[]) {
  let field = fields.get(land)
  if (field) return field
  field = new Float32Array(N * N).fill(-14)
  for (const o of land) {
    const reach = o.size * 1.25,
      i0 = Math.max(0, Math.floor((o.x - reach + HALF) / CELL)),
      i1 = Math.min(N - 1, Math.ceil((o.x + reach + HALF) / CELL)),
      j0 = Math.max(0, Math.floor((o.z - reach + HALF) / CELL)),
      j1 = Math.min(N - 1, Math.ceil((o.z + reach + HALF) / CELL))
    for (let j = j0; j <= j1; j++)
      for (let i = i0; i <= i1; i++) {
        const x = i * CELL - HALF,
          z = j * CELL - HALF
        let h = shape(o, x, z)
        // The gate course stays open.
        const edge = Math.max(Math.abs(x) - 160, z - 445, -340 - z)
        if (edge < 70) h = Math.min(h, 26 + Math.max(0, edge) * 2.4)
        if (h > field[j * N + i]) field[j * N + i] = h
      }
  }
  fields.set(land, field)
  return field
}
export function heightAt(land: Island[], x: number, z: number) {
  const u = (x + HALF) / CELL,
    v = (z + HALF) / CELL
  if (!(u >= 0 && v >= 0 && u < N - 1 && v < N - 1)) return -14
  const f = heights(land),
    i = Math.floor(u),
    j = Math.floor(v),
    a = u - i,
    b = v - j,
    k = j * N + i
  return (f[k] * (1 - a) + f[k + 1] * a) * (1 - b) + (f[k + N] * (1 - a) + f[k + N + 1] * a) * b
}
export function terrainHit(land: Island[], p: Point) {
  if (p.y > 260) return false
  const h = heightAt(land, p.x, p.z)
  return h > 0.5 && p.y < h + 1
}

export type Arch = { x: number; z: number; yaw: number; r: number; tube: number; base: number }
export type Solid = { a: Point; b: Point; r: number }
type Bound = Solid & { x: number; z: number; reach: number }
export type Depot = Point & { r: number; yaw: number; kind: 'carrier' | 'airship' }
export type Cloud = Point & { r: number; storm: boolean; seed: number }
type Site = {
  arches: Arch[]
  depots: Depot[]
  turbines: { x: number; z: number; h: number }[]
  clouds: Cloud[]
  storm: Point | null
  solids: Solid[]
  course: Gate[]
  low: Gate[]
}
function arch(x: number, z: number, yaw: number, r = 34, tube = 9, base = -4): Arch {
  return { x, z, yaw, r, tube, base }
}
const over = (a: Arch, y = 17): Gate => ({ x: a.x, y: a.base + 4 + y, z: a.z, r: 23 })
const at = (x: number, y: number, z: number, r = 24): Gate => ({ x, y, z, r })
function site(sunset: boolean): Site {
  const arches = sunset
    ? [
        ...[0, 1, 2, 3].map((k) => {
          const p = cutPoint(k, 625),
            q = cutPoint(k, 645)
          return arch(p.x, p.z, Math.atan2(q.x - p.x, q.z - p.z), 44, 10, 4)
        }),
        arch(190, 190, 0.6, 38, 10),
        arch(1145, 862, 0.87, 49, 10),
        arch(-890, -1240, 1.23, 47, 11),
      ]
    : [
        arch(-215, -70, 0),
        arch(-60, -525, 2.55),
        arch(655, -40, 0),
        arch(450, 610, Math.PI / 2),
        arch(-610, 330, 0.9, 40, 11),
        arch(1390, -230, 0, 48, 11),
        arch(-1390, 72, 0, 45, 10),
        arch(47, 1440, Math.PI / 2, 43, 9),
      ]
  const depots: Depot[] = sunset
    ? [
        { x: 270, y: 236, z: 560, r: 74, yaw: 1.1, kind: 'airship' },
        { x: -270, y: 236, z: -560, r: 74, yaw: 1.1, kind: 'airship' },
        { x: 900, y: 175, z: -1020, r: 75, yaw: -0.6, kind: 'airship' },
        { x: -900, y: 175, z: 1020, r: 75, yaw: -0.6, kind: 'airship' },
      ]
    : [
        { x: 280, y: 40, z: -500, r: 66, yaw: Math.PI / 2, kind: 'carrier' },
        { x: -190, y: 40, z: 520, r: 66, yaw: Math.PI / 2, kind: 'carrier' },
        { x: 630, y: 40, z: -1280, r: 66, yaw: 0.1, kind: 'carrier' },
        { x: -630, y: 40, z: 1280, r: 66, yaw: 0.1, kind: 'carrier' },
      ]
  const turbines = sunset
    ? []
    : Array.from({ length: 9 }, (_, i) => ({
        x: -150 + (i % 3) * 88 + (Math.floor(i / 3) % 2) * 34,
        z: 640 + Math.floor(i / 3) * 84,
        h: 58 + ((i * 5) % 7) * 2,
      }))
  const random = rng(sunset ? 91 : 17),
    clouds: Cloud[] = []
  const add = (x: number, y: number, z: number, r: number, storm = false) =>
    clouds.push({ x, y, z, r, storm, seed: clouds.length })
  for (let i = 0; i < 34; i++) {
    const a = i * 2.399,
      d = 130 + 1050 * Math.sqrt((i + 0.5) / 34)
    add(
      Math.sin(a) * d,
      (sunset ? 262 : 165) + random() * (sunset ? 110 : 130) + (i % 5 === 0 ? 70 : 0),
      Math.cos(a) * d,
      58 + random() * 62,
    )
  }
  const storm = sunset ? null : { x: -760, y: 230, z: -800 }
  if (storm)
    for (let i = 0; i < 9; i++)
      add(
        storm.x + Math.sin(i * 2.4) * (i ? 135 : 0),
        150 + i * 24,
        storm.z + Math.cos(i * 2.4) * (i ? 135 : 0),
        120 + random() * 30,
        true,
      )
  for (let i = 0; i < 20; i++) {
    const a = i * 2.399,
      d = 1270 + random() * 380
    add(Math.sin(a) * d, (sunset ? 270 : 225) + random() * 170, Math.cos(a) * d, 90 + random() * 48)
  }
  const solids: Solid[] = []
  for (const a of arches) {
    const point = (k: number) => {
      const t = (k / 10) * Math.PI
      return {
        x: a.x + Math.cos(a.yaw) * Math.cos(t) * a.r,
        y: a.base + Math.sin(t) * a.r * 1.15,
        z: a.z - Math.sin(a.yaw) * Math.cos(t) * a.r,
      }
    }
    for (let k = 0; k < 10; k++) solids.push({ a: point(k), b: point(k + 1), r: a.tube })
  }
  for (const d of depots) {
    const x = Math.sin(d.yaw),
      z = Math.cos(d.yaw)
    if (d.kind === 'carrier') {
      solids.push({ a: at(d.x - x * 72, 4, d.z - z * 72), b: at(d.x + x * 72, 4, d.z + z * 72), r: 13 })
      solids.push({
        a: at(d.x + x * 8 + z * 14, 12, d.z + z * 8 - x * 14),
        b: at(d.x + x * 8 + z * 14, 34, d.z + z * 8 - x * 14),
        r: 5,
      })
    } else
      solids.push({
        a: at(d.x - x * 34, d.y + 34, d.z - z * 34),
        b: at(d.x + x * 34, d.y + 34, d.z + z * 34),
        r: 16,
      })
  }
  for (const t of turbines) solids.push({ a: at(t.x, 0, t.z), b: at(t.x, t.h, t.z), r: 2.4 })
  const first = Array.from({ length: 8 }, (_, i) => ({ ...ring(i), r: 22 }))
  const cut = (k: number, r: number, y = 42): Gate => ({ ...cutPoint(k, r, y), r: 25 })
  return {
    arches,
    depots,
    turbines,
    clouds,
    storm,
    solids,
    course: sunset
      ? [
          ...first,
          cut(2, 490, 62),
          cut(2, 640, 34),
          cut(2, 800),
          at(-760, 70, 60),
          at(-700, 66, 440),
          cut(3, 800, 46),
          cut(3, 635, 34),
          at(-40, 80, 400),
        ]
      : [
          ...first,
          at(100, 76, -400),
          at(280, 62, -560),
          at(560, 60, -380),
          over(arches[2]),
          at(665, 60, 240),
          at(640, 48, 500),
          over(arches[3]),
          at(90, 80, 520),
        ],
    low: sunset
      ? [
          cut(0, 480),
          cut(0, 630, 32),
          cut(0, 800),
          at(800, 40, 120),
          at(780, 40, -340),
          cut(1, 800),
          cut(1, 630, 32),
          cut(1, 480),
          at(60, 40, -200),
        ]
      : [
          at(-120, 34, 230),
          over(arches[0]),
          at(-170, 28, -330),
          over(arches[1]),
          at(100, 28, -650),
          at(420, 28, -640),
          at(620, 32, -330),
          over(arches[2]),
          at(660, 34, 210),
        ],
  }
}
const sites = [site(false), site(true)]
const bounds: Bound[][] = sites.map((s) =>
  s.solids.map((o) => ({
    ...o,
    x: (o.a.x + o.b.x) / 2,
    z: (o.a.z + o.b.z) / 2,
    reach: Math.hypot(o.a.x - o.b.x, o.a.z - o.b.z) / 2 + o.r,
  })),
)
export const theatre = (sunset: boolean) => sites[+sunset]

export function solidHit(sunset: boolean, p: Point, pad = 2) {
  if (p.y > 300) return false
  for (const s of bounds[+sunset]) {
    if (Math.abs(p.x - s.x) > s.reach + pad || Math.abs(p.z - s.z) > s.reach + pad) continue
    const { a, b } = s,
      ux = b.x - a.x,
      uy = b.y - a.y,
      uz = b.z - a.z
    const t = clamp(
      ((p.x - a.x) * ux + (p.y - a.y) * uy + (p.z - a.z) * uz) / (ux * ux + uy * uy + uz * uz),
      0,
      1,
    )
    if ((p.x - a.x - ux * t) ** 2 + (p.y - a.y - uy * t) ** 2 + (p.z - a.z - uz * t) ** 2 < (s.r + pad) ** 2)
      return true
  }
  return false
}
export function inCloud(sunset: boolean, p: Point) {
  if (p.y < 90) return false
  for (const c of sites[+sunset].clouds)
    if (
      ((p.x - c.x) / c.r) ** 2 +
        ((p.z - c.z) / c.r) ** 2 +
        ((p.y - c.y) / (c.r * (c.storm ? 0.8 : 0.42))) ** 2 <
      0.8
    )
      return true
  return false
}
// The transport flies a wide loop around the theater.
export function cargoAt(t: number, sunset: boolean) {
  const a = 1.9 + t * (27 / 540)
  return {
    x: Math.sin(a) * 540,
    y: (sunset ? 246 : 214) + Math.sin(t * 0.21) * 7,
    z: Math.cos(a) * 540,
    heading: Math.PI / 2 - a,
  }
}
// Heading-up display. Contacts beyond 500 m stay pinned at the rim.
export function radarPoint(me: { x: number; z: number; heading: number }, p: { x: number; z: number }) {
  const dx = p.x - me.x,
    dz = p.z - me.z
  const distance = Math.hypot(dx, dz)
  const bearing = Math.atan2(dx, -dz) - me.heading
  const radius = Math.min(72, distance * 0.144)
  return { x: 86 + Math.sin(bearing) * radius, y: 86 - Math.cos(bearing) * radius, distance }
}

export type Mission = {
  name: string
  brief: string
  tip: string
  medals: [number, number, number]
  unit: 's' | '%'
  more?: boolean
}
// Medal limits run gold, silver, bronze. `more` marks missions where a higher number wins.
export const missions: Mission[] = [
  {
    name: 'Gate run',
    brief: 'Fly every gate as fast as you can.',
    tip: 'Brake before tight gates, burn on the straights.',
    medals: [47, 60, 85],
    unit: 's',
  },
  {
    name: 'Wolf pack',
    brief: 'Shoot down six raiders.',
    tip: 'Aim at the lead circle, not at the jet.',
    medals: [75, 115, 170],
    unit: 's',
  },
  {
    name: 'Heavy lift',
    brief: 'Keep the transport alive for 90 seconds.',
    tip: 'Fly close to the transport to get repairs.',
    medals: [75, 45, 1],
    unit: '%',
    more: true,
  },
  {
    name: 'Under the radar',
    brief: 'Follow the low route. Stay below 60 m or missile sites open fire.',
    tip: 'Skimming the water makes you faster.',
    medals: [32, 42, 60],
    unit: 's',
  },
  {
    name: 'Missile weather',
    brief: 'Survive 60 seconds of missile fire.',
    tip: 'Flares fool heat seekers. A roll at the last moment beats both.',
    medals: [80, 45, 1],
    unit: '%',
    more: true,
  },
  {
    name: 'The ace',
    brief: 'Beat Baroness in a duel.',
    tip: 'Brake in a hard turn to swing your nose around.',
    medals: [35, 65, 130],
    unit: 's',
  },
]
export function medal(n: number, value: number) {
  const m = missions[n]
  if (!m) return 0
  const at = m.medals.findIndex((v) => (m.more ? value >= v : value <= v))
  return at < 0 ? 0 : 3 - at
}
