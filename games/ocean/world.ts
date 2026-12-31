// The map. A pure function of position, so the server and every browser agree without sending terrain.
import { clamp, rng } from '../common/net'
import { type Food, type Zone } from './data'
export const half = 900
export const edge = 868 // currents turn everybody around here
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
export type Isle = { x: number; z: number; r: number; top: number }
export const isles: Isle[] = [
  { x: -640, z: 470, r: 105, top: 9 },
  { x: -420, z: 300, r: 52, top: 5 },
  { x: -470, z: 640, r: 60, top: 6 },
  { x: -760, z: 250, r: 46, top: 5 },
  { x: -300, z: 500, r: 30, top: 3.2 },
  { x: 330, z: 590, r: 34, top: 3 }, // sanctuary
  { x: 850, z: -60, r: 90, top: 5 }, // harbour
]
export const safe = { x: 330, z: 590, r: 215 }
const cold = (x: number, z: number) => smooth(-350, -500, z + Math.sin(x * 0.011) * 32)
const warm = (x: number, z: number) => 1 - smooth(0.82, 1.12, Math.hypot((x + 560) / 370, (z - 460) / 370))
const trade = (x: number, z: number) => 1 - smooth(0.82, 1.12, Math.hypot((x - 640) / 310, (z + 40) / 310))
const calm = (x: number, z: number) =>
  1 - smooth(safe.r - 30, safe.r + 60, Math.hypot(x - safe.x, z - safe.z))
export function zoneAt(x: number, z: number): Zone {
  if (Math.hypot(x - safe.x, z - safe.z) < safe.r) return 'sanctuary'
  if (cold(x, z) > 0.5) return 'antarctica'
  if (warm(x, z) > 0.5) return 'tropics'
  if (trade(x, z) > 0.5) return 'fishing'
  return 'open'
}
export const snowLine = (x: number) =>
  -735 + (noise(x * 0.012, 3) - 0.5) * 90 + (noise(x * 0.05, 8) - 0.5) * 22
// Height of the ground. The sea surface is y = 0.
export function floor(x: number, z: number) {
  const c = cold(x, z),
    w = warm(x, z),
    f = trade(x, z),
    s = calm(x, z)
  let y = -88
  y += (-40 - y) * c
  y += (-19 - y) * w
  y += (-27 - y) * f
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
    y =
      d < 0
        ? Math.max(y, y + (0 - y) * smooth(-1, 0, d) ** 1.5)
        : Math.min(9, d * 5) + noise(x * 0.04, z * 0.04) * 1.6 * Math.min(1, d * 2)
  }
  for (const i of isles) {
    const dx = x - i.x,
      dz = z - i.z,
      near = Math.hypot(dx, dz)
    if (near > i.r * 2.4) continue
    const a = Math.atan2(dz, dx),
      r = i.r * (1 + Math.sin(a * 3 + i.x) * 0.1 + Math.sin(a * 5 + i.z) * 0.06),
      d = near / r
    // A dry crown, a beach through the water line at d = 1, and a wide shallow skirt.
    if (d < 1) y = Math.max(y, i.top * (1 - d ** 1.6) ** 1.15)
    else {
      const skirt = -((d - 1) ** 0.86) * i.r * 0.2 - Math.max(0, d - 1.6) * i.r * 0.75
      y = Math.max(y, skirt + (noise(x * 0.12, z * 0.12) - 0.5) * 0.9 * Math.min(1, (d - 1) * 4))
    }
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
// Round solids with a flat top: ice floes, icebergs, sea stacks and the pier.
export type Block = {
  id: number
  kind: 'floe' | 'berg' | 'rock' | 'pier'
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
export type Bed = { x: number; z: number; r: number; kind: 'grass' | 'kelp' | 'coral' }
export type Patch = { x: number; z: number; food: Food; n: number }
const seeded = rng(90210)
const pick = (zone: Zone, ok: (y: number) => boolean, from: () => number = seeded) => {
  for (let k = 0; k < 400; k++) {
    const x = (from() * 2 - 1) * edge,
      z = (from() * 2 - 1) * edge
    if (zoneAt(x, z) === zone && ok(floor(x, z))) return { x, z }
  }
  return { x: 0, z: 0 }
}
export const spot = pick
export const blocks: Block[] = []
{
  const free = (x: number, z: number, r: number) =>
    blocks.every((b) => Math.hypot(b.x - x, b.z - z) > b.r + r + 7)
  for (let k = 0; k < 400 && blocks.length < 46; k++) {
    const p = pick('antarctica', (y) => y < -9),
      big = blocks.length % 5 === 0,
      r = big ? 13 + seeded() * 9 : 4 + seeded() * 8
    if (p.z < -745 || !free(p.x, p.z, r)) continue
    blocks.push({
      id: blocks.length,
      kind: big ? 'berg' : 'floe',
      ...p,
      r,
      top: big ? 7 + seeded() * 9 : 0.7 + seeded() * 0.5,
      low: big ? -13 - seeded() * 8 : -1.4 - seeded(),
    })
  }
  // Resting rocks across the open water.
  const stacks = [
    [-120, -230],
    [60, -60],
    [-60, 170],
    [150, 260],
    [260, 60],
    [-250, -60],
    [90, 720],
    [-110, 760],
    [370, 330],
    [-420, -170],
    [520, 420],
    [250, -270],
    [700, 640],
    [-680, -120],
    [560, -330],
  ]
  for (const [x, z] of stacks) {
    const r = 3.4 + seeded() * 3
    blocks.push({ id: blocks.length, kind: 'rock', x, z, r, top: 1.5 + seeded() * 2.2, low: -200 })
  }
  for (let i = 0; i < 5; i++)
    blocks.push({ id: blocks.length, kind: 'pier', x: 752 - i * 9, z: -60, r: 5.4, top: 1.5, low: 0.4 })
}
export const beds: Bed[] = []
{
  const add = (zone: Zone, kind: Bed['kind'], n: number, lo: number, hi: number, r: number) => {
    for (let i = 0; i < n; i++)
      beds.push({ ...pick(zone, (y) => y > lo && y < hi), r: r * (0.7 + seeded() * 0.7), kind })
  }
  add('tropics', 'grass', 26, -15, -2, 11)
  add('tropics', 'coral', 34, -21, -3, 12)
  add('fishing', 'grass', 22, -34, -6, 12)
  add('fishing', 'kelp', 12, -36, -12, 10)
  add('sanctuary', 'grass', 12, -16, -3, 10)
  add('sanctuary', 'coral', 14, -16, -3, 11)
  add('antarctica', 'kelp', 14, -48, -18, 9)
  // Keep the original seeded wreck and den locations intact.
  const meadow = rng(2073)
  for (let i = 0; i < 54; i++) {
    const p = pick('tropics', (y) => y > -21 && y < -5, meadow)
    beds.push({ ...p, r: 13 + meadow() * 6, kind: 'coral' })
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
  add('tropics', 70, -26)
  add('fishing', 40, -40)
  add('sanctuary', 24, -20)
  add('open', 26, -120)
  add('antarctica', 16, -50)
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
  const a = i * 2.399 + s.id,
    r =
      (s.food === 'krill' ? 0.5 + ((i * 37) % 11) / 5 : 0.9 + ((i * 29) % 13) / 5.2) *
      s.size *
      (1 + s.panic * 1.5),
    w = (s.food === 'krill' ? 0.35 : 0.85) * (i % 3 === 0 ? 0.8 : 1)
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
