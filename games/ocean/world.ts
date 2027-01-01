// The map. A pure function of position, so the server and every browser agree without sending terrain.
import { clamp, rng } from '../common/net'
import { type Food, type Zone } from './data'
export const half = 1300
export const edge = 1256 // currents turn everybody around here
const hash = (x: number, z: number) => {
  const h = Math.imul(x | 0, 374761393) + Math.imul(z | 0, 668265263),
    k = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((k ^ (k >>> 16)) >>> 0) / 4294967296
}
export function noise(x: number, z: number) {
  const i = Math.floor(x),
    j = Math.floor(z),
    u = x - i,
    v = z - j,
    a = u * u * (3 - 2 * u),
    b = v * v * (3 - 2 * v)
  const top = hash(i, j) + (hash(i + 1, j) - hash(i, j)) * a,
    low = hash(i, j + 1) + (hash(i + 1, j + 1) - hash(i, j + 1)) * a
  return top + (low - top) * b
}
const smooth = (a: number, b: number, v: number) => {
  const f = clamp((v - a) / (b - a), 0, 1)
  return f * f * (3 - 2 * f)
}
// `look` decides what grows and stands on an island.
export type Isle = {
  x: number
  z: number
  r: number
  top: number
  look: 'reef' | 'cay' | 'harbour' | 'village' | 'jungle' | 'mangrove' | 'volcano' | 'snow'
}
// The order matters: 0 to 3 have seal beaches and bathers, 4 is the waiting spot, 5 the sanctuary, 6 the harbour.
export const isles: Isle[] = [
  { x: -925, z: 680, r: 168, top: 17, look: 'reef' },
  { x: -605, z: 435, r: 88, top: 10, look: 'reef' },
  { x: -680, z: 925, r: 98, top: 12, look: 'reef' },
  { x: -1095, z: 362, r: 80, top: 9, look: 'reef' },
  { x: -434, z: 722, r: 54, top: 6, look: 'cay' },
  { x: 300, z: 860, r: 62, top: 7, look: 'reef' },
  { x: 1215, z: -87, r: 150, top: 10, look: 'harbour' },
  { x: 985, z: 815, r: 210, top: 20, look: 'jungle' },
  { x: 770, z: 590, r: 46, top: 2.6, look: 'mangrove' },
  { x: 812, z: 1075, r: 50, top: 2.8, look: 'mangrove' },
  { x: 1180, z: 560, r: 62, top: 11, look: 'jungle' },
  { x: 170, z: 330, r: 72, top: 30, look: 'volcano' },
  { x: -560, z: -330, r: 60, top: 15, look: 'volcano' },
  { x: 760, z: 318, r: 66, top: 8, look: 'village' },
  { x: -930, z: 1085, r: 50, top: 5, look: 'cay' },
  { x: -1130, z: 900, r: 56, top: 7, look: 'cay' },
  { x: -400, z: 905, r: 44, top: 5, look: 'cay' },
  { x: -700, z: -740, r: 42, top: 9, look: 'snow' },
  { x: 545, z: -765, r: 50, top: 12, look: 'snow' },
  { x: 960, z: -790, r: 60, top: 10, look: 'snow' },
]
export const safe = { x: 300, z: 860, r: 300 }
// The floating research station, moored inside the sanctuary.
export const station = { x: 462, z: 790 }
export const jungle = { x: 985, z: 815, r: 340 }
// The jungle river: in from the north-west shore, through a lake and out to the south.
export const river = [
  [806, 640],
  [872, 690],
  [918, 760],
  [985, 800],
  [1022, 868],
  [1000, 940],
  [1046, 1020],
  [1060, 1080],
] as const
export const lake = { x: 985, z: 812, r: 40 }
function bank(x: number, z: number) {
  let best = Math.hypot(x - lake.x, z - lake.z) - lake.r + 11
  for (let i = 1; i < river.length; i++) {
    const [ax, az] = river[i - 1],
      dx = river[i][0] - ax,
      dz = river[i][1] - az,
      f = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), 0, 1)
    best = Math.min(best, Math.hypot(x - ax - dx * f, z - az - dz * f))
  }
  return best
}
const cold = (x: number, z: number) => smooth(-500, -690, z + Math.sin(x * 0.0085) * 44)
const ring = (x: number, z: number, cx: number, cz: number, r: number) =>
  1 - smooth(0.82, 1.12, Math.hypot(x - cx, z - cz) / r)
const warm = (x: number, z: number) => ring(x, z, -809, 664, 534)
const trade = (x: number, z: number) => ring(x, z, 924, -58, 448)
const wood = (x: number, z: number) => ring(x, z, jungle.x, jungle.z, jungle.r)
const calm = (x: number, z: number) =>
  1 - smooth(safe.r - 36, safe.r + 70, Math.hypot(x - safe.x, z - safe.z))
export function zoneAt(x: number, z: number): Zone {
  if (Math.hypot(x - safe.x, z - safe.z) < safe.r) return 'sanctuary'
  if (cold(x, z) > 0.5) return 'antarctica'
  if (warm(x, z) > 0.5) return 'tropics'
  if (wood(x, z) > 0.5) return 'jungle'
  if (trade(x, z) > 0.5) return 'fishing'
  return 'open'
}
export const snowLine = (x: number) =>
  -985 + (noise(x * 0.009, 3) - 0.5) * 130 + (noise(x * 0.05, 8) - 0.5) * 24
// Height of the ground. The sea surface is y = 0.
export function floor(x: number, z: number) {
  const c = cold(x, z),
    w = warm(x, z),
    f = trade(x, z),
    s = calm(x, z),
    g = wood(x, z)
  let y = -88
  y += (-44 - y) * c
  y += (-19 - y) * w
  y += (-27 - y) * f
  y += (-15 - y) * g
  y += (-13 - y) * s
  const rough = clamp(-y / 34, 0.35, 1.7)
  y += ((noise(x * 0.016, z * 0.016) - 0.5) * 13 + (noise(x * 0.055 + 40, z * 0.055) - 0.5) * 4.4) * rough
  y += (noise(x * 0.21, z * 0.21 + 9) - 0.5) * 0.7
  y = Math.min(y, -5)
  // Reef ring around the sanctuary, with four gates.
  if (s > 0.02) {
    const d = Math.hypot(x - safe.x, z - safe.z),
      a = Math.atan2(z - safe.z, x - safe.x)
    const gate = smooth(0.25, 0.6, Math.abs(Math.sin(a * 2)))
    y += Math.exp(-(((d - safe.r + 8) / 13) ** 2)) * 8 * gate
    y = Math.min(y, -1.6)
  }
  // Snow land in the far south of this ocean, which sits at the top of the map.
  const shore = snowLine(x)
  if (z < shore + 46) {
    const d = (shore - z) / 46 // -1 at the shelf foot, 0 at the water line
    if (d < 0) y = Math.max(y, y + (0 - y) * smooth(-1, 0, d) ** 1.5)
    else {
      y = Math.min(9, d * 5) + noise(x * 0.04, z * 0.04) * 1.6 * Math.min(1, d * 2)
      // Mountains behind the coastal plain.
      const inland = smooth(85, 250, shore - z)
      if (inland > 0) y += inland * (6 + noise(x * 0.012, z * 0.012) ** 1.6 * 62 + noise(x * 0.05, z * 0.05) * 7)
    }
  }
  for (const i of isles) {
    const dx = x - i.x,
      dz = z - i.z,
      wide = i.r * 2.4
    if (dx > wide || dx < -wide || dz > wide || dz < -wide) continue
    const near = Math.hypot(dx, dz)
    if (near > wide) continue
    const a = Math.atan2(dz, dx),
      r = i.r * (1 + Math.sin(a * 3 + i.x) * 0.1 + Math.sin(a * 5 + i.z) * 0.06),
      d = near / r
    // A dry crown, a beach through the water line at d = 1, and a wide shallow skirt.
    if (d < 1) {
      let h = i.top * (1 - d ** 1.6) ** 1.15
      if (i.look === 'volcano') {
        // A steep cone with a sunken crater.
        h = i.top * (0.16 * (1 - d ** 1.6) + 0.84 * Math.max(0, 1 - d * 1.35) ** 1.25)
        h -= (1 - smooth(0.02, 0.17, d)) * i.top * 0.3
      } else if (i.r > 40)
        // Hills and hollows inland. The beach stays smooth.
        h += (noise(x * 0.03 + 7, z * 0.03) - 0.42) * i.top * 0.75 * smooth(0, 0.45, 1 - d)
      y = Math.max(y, Math.max(h, Math.min(0.25, (1 - d) * 4)))
    } else {
      const skirt = -((d - 1) ** 0.86) * i.r * 0.2 - Math.max(0, d - 1.6) * i.r * 0.75
      y = Math.max(y, skirt + (noise(x * 0.12, z * 0.12) - 0.5) * 0.9 * Math.min(1, (d - 1) * 4))
    }
  }
  if (g > 0.5 && y > -4.6) {
    const d = bank(x, z)
    if (d < 23) y = Math.min(y, -4.6 + (y + 4.6) * smooth(6, 23, d))
  }
  return y
}
export const slope = (x: number, z: number) => {
  const e = 0.8
  return {
    x: (floor(x + e, z) - floor(x - e, z)) / (2 * e),
    z: (floor(x, z + e) - floor(x, z - e)) / (2 * e),
  }
}
// Pick level stretches of seafloor so a long skeleton won't float over a trench.
export function whaleFallSite(x0: number, z0: number, span: number) {
  const r = rng((Math.imul(x0, 3631) ^ Math.imul(z0, 8167) ^ 977959) >>> 0)
  if (r() > 0.42) return
  const size = 1.25 + r() * 1.04
  for (let j = 0; j < 7; j++) {
    const x = x0 + span * (0.24 + 0.52 * r()),
      z = z0 + span * (0.24 + 0.52 * r()),
      y = floor(x, z)
    if (y > -57) continue
    const yaw = r() * Math.PI * 2
    let ok = true
    for (const d of [-6, -3, 3, 6, 8]) {
      const h = floor(x + Math.sin(yaw) * d * size, z + Math.cos(yaw) * d * size)
      if (Math.abs(h - y) > size * 0.65) {
        ok = false
        break
      }
    }
    if (ok) return { x, y, z, yaw, size }
  }
}
// Round solids with a flat top: ice floes, icebergs, sea stacks, piers and the decks of the research station.
export type Block = {
  id: number
  kind: 'floe' | 'berg' | 'rock' | 'pier' | 'deck'
  use?: 'hub' | 'lab' | 'pad' | 'farm' | 'dock' | 'walk' // what stands on a deck
  x: number
  z: number
  r: number
  top: number
  low: number
}
export type Den = {
  id: number
  kind: 'bottle' | 'crate' | 'jar' | 'shell' | 'barrel' | 'tire' | 'chest' | 'boot'
  x: number
  y: number
  z: number
  yaw: number
  size: number
}
export type Bed = { x: number; z: number; r: number; kind: 'grass' | 'kelp' | 'coral' | 'mangrove' }
export type Patch = { x: number; z: number; food: Food; n: number }
const seeded = rng(90210)
// Search boxes: [x from, x to, z from, z to].
const area: Record<Zone, [number, number, number, number]> = {
  antarctica: [-edge, edge, -1060, -560],
  tropics: [-edge, -285, 140, 1190],
  open: [-edge, edge, -660, edge],
  fishing: [480, edge, -500, 385],
  sanctuary: [0, 600, 560, 1160],
  jungle: [650, edge, 480, 1150],
}
const pick = (zone: Zone, ok: (y: number) => boolean, from: () => number = seeded) => {
  const [x0, x1, z0, z1] = area[zone]
  let near = { x: (x0 + x1) / 2, z: (z0 + z1) / 2 }
  for (let k = 0; k < 400; k++) {
    const x = x0 + from() * (x1 - x0),
      z = z0 + from() * (z1 - z0)
    if (zoneAt(x, z) !== zone) continue
    const y = floor(x, z)
    if (ok(y)) return { x, z }
    if (y < -6) near = { x, z }
  }
  return near
}
export const spot = pick
export const blocks: Block[] = []
{
  const free = (x: number, z: number, r: number) =>
    blocks.every((b) => Math.hypot(b.x - x, b.z - z) > b.r + r + 7)
  for (let k = 0; k < 900 && blocks.length < 92; k++) {
    const p = pick('antarctica', (y) => y < -9),
      big = blocks.length % 5 === 0,
      r = big ? 14 + seeded() * 17 : 4 + seeded() * 10
    if (p.z < -950 || !free(p.x, p.z, r)) continue
    blocks.push({
      id: blocks.length,
      kind: big ? 'berg' : 'floe',
      ...p,
      r,
      top: big ? 7 + seeded() * 15 : 0.7 + seeded() * 0.5,
      low: big ? -13 - seeded() * 10 : -1.4 - seeded(),
    })
  }
  // Resting rocks across the open water.
  const stacks = [
    [-173, -332],
    [87, -87],
    [-87, 246],
    [330, 470],
    [376, 87],
    [-361, -87],
    [40, 1180],
    [-159, 1098],
    [480, 400],
    [-607, -110],
    [650, 480],
    [361, -390],
    [690, 1190],
    [-982, -173],
    [809, -520],
    [-1120, -420],
    [-80, 560],
    [1170, 430],
    [-310, 420],
    [120, -250],
    [-860, -60],
    [1190, -470],
  ]
  for (const [x, z] of stacks) {
    const r = 3.4 + seeded() * 3.6
    blocks.push({ id: blocks.length, kind: 'rock', x, z, r, top: 1.5 + seeded() * 3.4, low: -200 })
  }
  const pier = (x: number, z: number, n: number) => {
    for (let i = 0; i < n; i++)
      blocks.push({ id: blocks.length, kind: 'pier', x: x - i * 9, z, r: 5.4, top: 1.5, low: 0.4 })
  }
  pier(1066, -87, 8)
  pier(694, 318, 5)
  // Station decks: a hub, four working decks and the walkways between them.
  const deck = (use: NonNullable<Block['use']>, dx: number, dz: number, r: number, top = 1.5) =>
    blocks.push({ id: blocks.length, kind: 'deck', use, x: station.x + dx, z: station.z + dz, r, top, low: -1.7 })
  deck('hub', 0, 0, 13)
  for (const [use, a, r] of [
    ['lab', 0, 10],
    ['pad', Math.PI / 2, 11],
    ['farm', Math.PI, 10],
    ['lab', -Math.PI / 2, 9],
  ] as const) {
    for (const d of [16, 20.5]) deck('walk', Math.cos(a) * d, Math.sin(a) * d, 2.7)
    deck(use, Math.cos(a) * 32, Math.sin(a) * 32, r)
  }
  deck('dock', 17, 17, 5, 0.7)
  deck('dock', -17, -17, 5, 0.7)
}
export const beds: Bed[] = []
{
  const add = (zone: Zone, kind: Bed['kind'], n: number, lo: number, hi: number, r: number) => {
    for (let i = 0; i < n; i++)
      beds.push({ ...pick(zone, (y) => y > lo && y < hi), r: r * (0.7 + seeded() * 0.7), kind })
  }
  add('tropics', 'grass', 46, -15, -2, 12)
  add('tropics', 'coral', 62, -21, -3, 13)
  add('fishing', 'grass', 34, -34, -6, 13)
  add('fishing', 'kelp', 24, -36, -12, 12)
  add('sanctuary', 'grass', 20, -16, -3, 11)
  add('sanctuary', 'coral', 26, -16, -3, 12)
  add('antarctica', 'kelp', 26, -48, -18, 10)
  add('jungle', 'grass', 20, -14, -3, 11)
  add('jungle', 'mangrove', 46, -3.2, -0.9, 9)
  const meadow = rng(2073)
  for (let i = 0; i < 92; i++) {
    const p = pick('tropics', (y) => y > -21 && y < -5, meadow)
    beds.push({ ...p, r: 13 + meadow() * 7, kind: 'coral' })
    const angle = meadow() * 6.28
    const x = p.x + 17 * Math.cos(angle),
      z = p.z + 17 * Math.sin(angle)
    if (zoneAt(x, z) === 'tropics' && floor(x, z) < -2)
      beds.push({ x, z, r: 14 + meadow() * 5, kind: 'grass' })
  }
}
export const dens: Den[] = []
{
  const type = ['bottle', 'crate', 'jar', 'shell', 'barrel', 'tire', 'chest', 'boot'] as const
  const add = (zone: Zone, n: number, lo: number) => {
    for (let i = 0; i < n; i++) {
      const p = pick(zone, (y) => y > lo && y < -1.8)
      dens.push({
        id: dens.length,
        kind: type[Math.floor(seeded() * type.length)],
        ...p,
        y: floor(p.x, p.z),
        yaw: seeded() * 6.28,
        size: 2.1 + seeded() * 0.5,
      })
    }
  }
  add('tropics', 104, -26)
  add('fishing', 56, -40)
  add('sanctuary', 32, -20)
  add('open', 40, -120)
  add('antarctica', 24, -54)
  add('jungle', 30, -22)
}
// Lookup by cell so collision checks stay cheap.
const cell = 60,
  grid = new Map<string, Block[]>()
for (const b of blocks)
  for (let i = Math.floor((b.x - b.r - 12) / cell); i <= Math.floor((b.x + b.r + 12) / cell); i++)
    for (let j = Math.floor((b.z - b.r - 12) / cell); j <= Math.floor((b.z + b.r + 12) / cell); j++) {
      const k = i + ',' + j
      grid.set(k, [...(grid.get(k) ?? []), b])
    }
const none: Block[] = []
export const blocksAt = (x: number, z: number) =>
  grid.get(Math.floor(x / cell) + ',' + Math.floor(z / cell)) ?? none
export const inBed = (x: number, z: number) =>
  beds.some((b) => Math.abs(b.x - x) < b.r && Math.abs(b.z - z) < b.r && Math.hypot(b.x - x, b.z - z) < b.r)

// Moving food. A member's place follows from the time, so only the school itself is sent.
export type School = {
  id: number
  food: Food
  x: number
  y: number
  z: number
  n: number
  mask: number
  panic: number
  size: number
}
export function member(s: School, i: number, t: number, out = { x: 0, y: 0, z: 0 }) {
  // Small fish pack into a thick ring. Every member also carries a clump of smaller companions.
  const a = i * 2.399 + s.id,
    r =
      (s.food === 'krill' ? 0.5 + ((i * 37) % 11) / 5 : 0.35 + ((i * 29) % 13) / 7.5) *
      s.size *
      (1 + s.panic * 0.9),
    w = (s.food === 'krill' ? 0.35 : 0.7) * (i % 3 === 0 ? 0.8 : 1)
  out.x = s.x + Math.cos(a + t * w) * r
  // Panicked shoals fan out below the surface, including in wave troughs.
  const rise = Math.sin(i * 1.7 + t * 0.7) * r * 0.42
  // Each krill member has three extra visual particles up to 0.7 m above its centre.
  const ceiling = s.food === 'krill' ? -1.25 : -0.55
  out.y = ceiling - Math.abs(s.y + rise - ceiling)
  out.z = s.z + Math.sin(a + t * w) * r
  return out
}
export const alive = (s: School, i: number) => !(s.mask & (1 << i))
export const depleted = (s: School) => s.mask === (1 << s.n) - 1
