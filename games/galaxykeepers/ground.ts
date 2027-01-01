// Static collision for the ship, planet surfaces and generated interiors. Used by both sides of the connection.
import { rng } from '../common/net'
import { place as findPlace, type Biome, type CacheKind, type Place } from './data'

export type V = { x: number; y: number; z: number }
export type Box = V & { w: number; h: number; d: number; door?: number; look?: string }
export type Slope = { x0: number; x1: number; z0: number; z1: number; y0: number; y1: number }
export type Pool = { x: number; z: number; r: number }
export type Prop = V & { kind: string; yaw: number; s: number; n: number }
export type Room = {
  i: number
  j: number
  x: number
  y: number
  z: number
  level: number
  chamber: number // adjacent cells in a large chamber share an open floor and ceiling
  type:
    | 'hall'
    | 'open'
    | 'pillars'
    | 'storage'
    | 'machine'
    | 'nest'
    | 'ward'
    | 'tanks'
    | 'hooks'
    | 'vault'
    | 'start'
    | 'stairs'
  tall: number
  light: 'on' | 'flicker' | 'red' | 'off'
  tone: number // 0 warm, 1 cool, 2 the biome's own lamps
  depth: number
}
export type Gate = { out: V & { yaw: number }; in: V & { yaw: number }; name: string }
export type Door = V & { box: number; along: 'x' | 'z'; room: number }
export type Spot = V & { id: string; label: string; hold?: number }

export type Cache = V & { kind: CacheKind; yaw: number; room: number; deep: number } // front faces +z turned by yaw
export const deck = 1.2 // ship floor height above the landing pad
export const inside = 400 // interiors sit far to the side of the surface
export const cell = 12
export const chasmHalf = 1 // metres either side of the centre, across the entire room
export const wide = 11 // columns of a facility
export const span = 5 // rows per floor, the last one holds the stairs
export const indoorReach = { x: 68, z: 156 }
export const pad = { x: -2.55, y: deck, z: -4.75 } // the teleporter plate
const step = 0.55
export const isInside = (x: number) => x > 220
export const inShip = (p: V) =>
  Math.abs(p.x) < 3.6 && p.z > -9.4 && p.z < 7.6 && p.y > deck - 0.35 && p.y < deck + 4

export class Ground {
  boxes: Box[] = []
  slopes: Slope[] = []
  pools: Pool[] = []
  open: boolean[] = [] // per door index
  rampOpen = false
  descents: number[] = [] // z centres of stairs between successive, offset floors
  chasms: Room[] = []
  limit = 0 // walkable radius of the surface, 0 in space
  private cells = new Map<number, number[]>()
  constructor(public height: (x: number, z: number) => number = () => -60) {}
  private key = (i: number, j: number) => (i + 500) * 4096 + j + 500
  add(b: Box) {
    const n = this.boxes.push(b) - 1,
      pad = 1.2
    for (let i = Math.floor((b.x - b.w / 2 - pad) / 4); i <= Math.floor((b.x + b.w / 2 + pad) / 4); i++)
      for (let j = Math.floor((b.z - b.d / 2 - pad) / 4); j <= Math.floor((b.z + b.d / 2 + pad) / 4); j++) {
        const k = this.key(i, j),
          list = this.cells.get(k)
        if (list) list.push(n)
        else this.cells.set(k, [n])
      }
    return n
  }
  near(x: number, z: number) {
    return this.cells.get(this.key(Math.floor(x / 4), Math.floor(z / 4)))
  }
  solid(b: Box) {
    if (b.look === 'ramp') return !this.rampOpen
    return b.door === undefined || !this.open[b.door]
  }
  // Feet and wheels ride a continuous grade under the individual stair treads.
  elevation(x: number, z: number) {
    if (!isInside(x)) return this.height(x, z)
    let y = 0
    for (const mid of this.descents) y -= Math.max(0, Math.min(4, (z - mid + 4) / 2))
    return y
  }
  chasmAt(x: number, z: number, margin = 0) {
    for (const q of this.chasms)
      if (Math.abs(x - q.x) < chasmHalf + margin && Math.abs(z - q.z) < cell / 2) return q
  }
  // Allow the last fraction of a landing, but never a whole step up from below the lip.
  missedLanding(p: V) {
    const gap = this.chasmAt(p.x, p.z)
    return gap !== undefined && p.y < gap.y - 0.12
  }
  // Creatures bound across the shaft. Pathfinding treats it as a level crossing.
  stride(x: number, z: number, top: number, r: number) {
    const q = this.chasmAt(x, z)
    return q ? q.y + 0.7 * (1 - ((x - q.x) / chasmHalf) ** 2) : this.floor(x, z, top, r)
  }
  // Highest surface below `top` under a round footprint.
  floor(x: number, z: number, top: number, r = 0.2) {
    if (this.chasmAt(x, z, -r * 0.7)) return -60
    let y = this.elevation(x, z)
    for (const s of this.slopes)
      if (this.rampOpen && x > s.x0 && x < s.x1 && z > s.z0 - 0.1 && z < s.z1) {
        const h = s.y0 + ((z - s.z0) / (s.z1 - s.z0)) * (s.y1 - s.y0)
        if (h <= top + 0.4) y = Math.max(y, h)
      }
    for (const n of this.near(x, z) ?? []) {
      const b = this.boxes[n],
        h = b.y + b.h / 2
      if (h <= y || h > top || !this.solid(b)) continue
      if (Math.abs(x - b.x) < b.w / 2 + r * 0.7 && Math.abs(z - b.z) < b.d / 2 + r * 0.7) y = h
    }
    return y
  }
  // First box touching an upright body. `lift` ignores low edges that can be stepped on.
  hit(x: number, y: number, z: number, r: number, h: number, lift = step) {
    for (const n of this.near(x, z) ?? []) {
      const b = this.boxes[n]
      if (Math.abs(x - b.x) >= b.w / 2 + r || Math.abs(z - b.z) >= b.d / 2 + r) continue
      if (b.y + b.h / 2 <= y + lift || b.y - b.h / 2 >= y + h || !this.solid(b)) continue
      return b
    }
  }
  // Distance along a ray to the first solid surface.
  cast(o: V, d: V, max: number) {
    let best = max
    const seen = new Set<number>()
    // Walk the hash cells under the ray.
    const far = Math.hypot(d.x, d.z) * max
    const steps = Math.ceil(far / 2) + 1
    for (let i = 0; i <= steps; i++) {
      const t = (i / steps) * max
      if (t > best + 4) break
      for (const n of this.near(o.x + d.x * t, o.z + d.z * t) ?? []) {
        if (seen.has(n)) continue
        seen.add(n)
        const b = this.boxes[n]
        if (!this.solid(b)) continue
        let lo = 0,
          hi = best
        for (const [p, v, c, s] of [
          [o.x, d.x, b.x, b.w],
          [o.y, d.y, b.y, b.h],
          [o.z, d.z, b.z, b.d],
        ]) {
          if (Math.abs(v) < 1e-7) {
            if (Math.abs(p - c) > s / 2) hi = -1
            continue
          }
          const a = (c - s / 2 - p) / v,
            e = (c + s / 2 - p) / v
          lo = Math.max(lo, Math.min(a, e))
          hi = Math.min(hi, Math.max(a, e))
        }
        if (lo <= hi && lo < best) best = lo
      }
    }
    if (!isInside(o.x)) {
      for (let t = 0.5; t < best; t += 0.8)
        if (o.y + d.y * t < this.height(o.x + d.x * t, o.z + d.z * t)) {
          best = t
          break
        }
    } else {
      // Intersect each flat floor or sloping stair segment exactly.
      let t = 0,
        above = o.y - this.elevation(o.x, o.z)
      while (t < best) {
        let next = best
        if (d.z)
          for (const mid of this.descents)
            for (const dz of [-4, 4]) {
              const edge = (mid + dz - o.z) / d.z
              if (edge > t && edge < next) next = edge
            }
        const end = o.y + d.y * next - this.elevation(o.x, o.z + d.z * next)
        if (end < 0) {
          const hit = t + ((next - t) * Math.max(0, above)) / (Math.max(0, above) - end)
          const q = this.chasmAt(o.x + hit * d.x, o.z + hit * d.z)
          if (!q) return hit
          // A beam entering a shaft stops at its far wall, not an invisible floor.
          return Math.min(
            best,
            d.x ? (q.x + Math.sign(d.x) * chasmHalf - o.x) / d.x : Infinity,
            d.z ? (q.z + (Math.sign(d.z) * cell) / 2 - o.z) / d.z : Infinity,
          )
        }
        above = end
        t = next
      }
    }
    return best
  }
  sees(a: V, b: V) {
    if (isInside(a.x) !== isInside(b.x)) return false
    const x = b.x - a.x,
      y = b.y - a.y,
      z = b.z - a.z,
      l = Math.hypot(x, y, z)
    return l < 0.1 || this.cast(a, { x: x / l, y: y / l, z: z / l }, l) >= l - 0.05
  }
  pool(x: number, z: number) {
    return !isInside(x) && this.pools.some((p) => (p.x - x) ** 2 + (p.z - z) ** 2 < p.r * p.r)
  }
}

export const shipSpots: Spot[] = [
  { id: 'helm', x: 0, y: deck + 0.9, z: -7, label: 'Take the helm' },
  { id: 'map', x: 0, y: deck + 0.9, z: -3.4, label: 'Star map' },
  { id: 'bench', x: -2.9, y: deck + 0.9, z: 1.2, label: 'Weapon bench · Buy equipment' },
  { id: 'comms', x: 2.9, y: deck + 1, z: -1.2, label: 'Comms map' },
  { id: 'cargo', x: 2.7, y: deck + 0.6, z: 3.8, label: 'Stow your loot' },
  { id: 'tele', x: pad.x - 0.55, y: deck + 1.15, z: pad.z, label: 'Teleporter' },
  { id: 'deck', x: 3, y: deck + 1.1, z: -4.8, label: 'Play the mixtape' },
  { id: 'lever', x: -1.95, y: deck + 1.2, z: 6.7, label: 'Close the ship door' },
  { id: 'release', x: -1.95, y: 1.55, z: 7.95, label: 'Open the ship door' },
  { id: 'gun1', x: -2.95, y: deck + 0.9, z: -1.2, label: 'Man the dorsal turret' },
  { id: 'gun2', x: 2.95, y: deck + 0.9, z: 0.95, label: 'Man the belly turret' },
  { id: 'relay', x: 2.35, y: deck + 1.35, z: 7.05, label: 'Reroute power to the shields', hold: 1.6 },
]
function ship(g: Ground, closed: boolean) {
  const f = deck
  const add = (x: number, y: number, z: number, w: number, h: number, d: number) =>
    g.add({ x, y, z, w, h, d, look: 'ship' })
  add(0, f / 2 - 0.2, -1, 7.8, f + 0.4, 17)
  for (const s of [-1, 1]) {
    add(s * 3.75, f + 1.7, -1, 0.4, 3.4, 17)
    add(s * 2.65, f + 1.7, 7.35, 2.4, 3.4, 0.4)
  }
  add(0, f + 3.6, -1, 7.8, 0.4, 17)
  add(0, f + 1.7, -9.3, 7.8, 3.4, 0.4)
  add(0, f + 3.2, 7.35, 3.4, 0.5, 0.4)
  g.rampOpen = !closed
  g.add({ x: 0, y: f + 1.6, z: 7.45, w: 3.2, h: 3.2, d: 0.3, look: 'ramp' })
  add(0, f + 0.45, -8.5, 4.6, 0.9, 1.1) // console
  add(0, f + 0.42, -3.4, 1.7, 0.84, 1.7) // star map
  add(-3.1, f + 0.47, 1.2, 0.9, 0.94, 2.4) // bench
  add(3.15, f + 0.6, -1.2, 0.8, 1.2, 1.9) // comms
  add(-3, f + 1.2, 4.4, 1.1, 2.4, 1.5) // clone pod
  add(3.25, f + 0.5, -4.8, 0.6, 1, 0.9) // tape deck
  add(-3.45, f + 1.1, pad.z, 0.24, 2.2, 1.5) // teleporter coil
  add(-3.25, f + 0.55, -1.2, 0.6, 1.1, 0.9) // gunner stations
  add(3.25, f + 0.55, 0.95, 0.6, 1.1, 0.9)
  if (!closed) g.slopes.push({ x0: -1.7, x1: 1.7, z0: 7.45, z1: 11.4, y0: f, y1: 0 })
}
const smooth = (a: number, b: number, v: number) => {
  const t = Math.max(0, Math.min(1, (v - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
export type Level = {
  place?: Place
  biome: Biome
  seed: number
  ground: Ground
  rooms: Room[]
  doors: Door[]
  gates: Gate[]
  props: Prop[]
  spots: Spot[]
  loot: (V & { deep: number })[] // candidate positions, best rooms last
  nodes: (V & { crystal: boolean })[]
  vault: V // bounty position
  caches: Cache[]
  breaker?: V & { yaw: number; room: number }
  links: Map<number, number[]>
}
const blank = (seed: number, biome: Biome, g: Ground): Level => ({
  biome,
  seed,
  ground: g,
  rooms: [],
  doors: [],
  gates: [],
  props: [],
  spots: [...shipSpots],
  loot: [],
  nodes: [],
  vault: { x: 0, y: 0, z: 0 },
  caches: [],
  links: new Map(),
})
export function space(): Level {
  const g = new Ground()
  ship(g, true)
  return blank(0, 'market', g)
}
export function generate(id: string, seed: number, crew = 4): Level {
  const p = findPlace(id)
  if (!p || p.kind === 'fuel') return space()
  const r = rng((seed * 7919 + 13) >>> 0)
  for (let i = 0; i < 5; i++) r()
  const lv =
    p.kind === 'market' ? market(p, seed) : p.kind === 'mine' ? mine(p, seed, r) : danger(p, seed, r, crew)
  lv.place = p
  return lv
}
function market(p: Place, seed: number) {
  // A floating platform. The walkable strip leads from the ramp to three counters.
  const g = new Ground((x, z) => (Math.abs(x) < 17 && z > -13 && z < 41 ? 0 : -40))
  g.limit = 60
  ship(g, false)
  const lv = blank(seed, p.biome, g)
  const wall = (x: number, z: number, w: number, d: number, h = 3) =>
    g.add({ x, y: h / 2, z, w, h, d, look: 'none' })
  wall(-17, 14, 0.5, 56)
  wall(17, 14, 0.5, 56)
  wall(0, 41, 34, 0.5)
  wall(0, -13, 34, 0.5)
  wall(-10, 24, 2, 7, 1.15)
  wall(10, 24, 2, 7, 1.15)
  wall(0, 34, 9, 2, 1.15)
  lv.spots.push(
    { id: 'sell', x: 0, y: 1, z: 32.6, label: 'Sell cargo to the Appraiser' },
    { id: 'yard', x: -8.6, y: 1, z: 24, label: 'Shipyard · Change ship or upgrade' },
    { id: 'store', x: 8.6, y: 1, z: 24, label: 'Buy supplies' },
  )
  for (const [x, z, n] of [
    [-13, 17, 0],
    [13.5, 15, 1],
    [-12.5, 34, 2],
    [12.5, 35, 3],
    [6, 37.5, 4],
    [-6.5, 38, 5],
  ])
    lv.props.push({ kind: 'alien', x, y: 0, z, yaw: Math.atan2(-x, -(18 - z)), s: 0.9 + n * 0.06, n })
  return lv
}
function mine(p: Place, seed: number, r: () => number) {
  const bump = (x: number, z: number) => Math.sin(x * 0.21 + seed) * Math.cos(z * 0.19) * 0.5
  const R = 34,
    cx = 0,
    cz = 20
  const g = new Ground((x, z) => {
    const d = Math.hypot(x - cx, z - cz)
    return bump(x, z) * smooth(13, 20, Math.hypot(x, z - 1)) + smooth(R - 2, R + 12, d) * 13
  })
  g.limit = R + 2
  ship(g, false)
  const lv = blank(seed, p.biome, g)
  for (let tries = 0; lv.nodes.length < 14 && tries < 400; tries++) {
    const a = r() * 6.283,
      q = Math.sqrt(r()) * (R - 5),
      x = cx + Math.cos(a) * q,
      z = cz + Math.sin(a) * q
    if (Math.hypot(x, z - 1) < 15 || lv.nodes.some((n) => Math.hypot(n.x - x, n.z - z) < 4.5)) continue
    lv.nodes.push({ x, y: g.height(x, z), z, crystal: lv.nodes.length % 3 === 2 })
  }
  scatter(lv, r, 26, R - 1, cx, cz, 3)
  return lv
}
// Rocks, trees and crystals. Colliders are plain boxes matched to the visible trunk.
function scatter(
  lv: Level,
  r: () => number,
  count: number,
  R: number,
  cx: number,
  cz: number,
  clear: number,
) {
  const g = lv.ground
  for (let tries = 0; lv.props.length < count && tries < count * 14; tries++) {
    const a = r() * 6.283,
      q = Math.sqrt(r()) * R,
      x = cx + Math.cos(a) * q,
      z = cz + Math.sin(a) * q
    if (Math.abs(x) < 9 && z > -16 && z < (lv.gates.length ? 27 : 19)) continue
    if (lv.gates.some((t) => Math.hypot(t.out.x - x, t.out.z - z) < 10)) continue
    if (lv.nodes.some((t) => Math.hypot(t.x - x, t.z - z) < 3)) continue
    if (g.pool(x, z) || lv.props.some((t) => Math.hypot(t.x - x, t.z - z) < clear)) continue
    const roll = r(),
      woods = ['jungle', 'frost', 'pines'].includes(lv.biome),
      kind = roll < (woods ? 0.74 : 0.47) ? 'tree' : roll < 0.88 ? 'rock' : 'relic',
      s = kind === 'tree' && lv.gates.length ? 0.95 + r() ** 2 * (woods ? 2.65 : 1.6) : 0.75 + r() * 0.9,
      y = g.height(x, z)
    lv.props.push({ kind, x, y, z, yaw: r() * 6.283, s, n: Math.floor(r() * 4) })
    const w = kind === 'tree' ? 0.7 * s : kind === 'rock' ? 2.1 * s : 1.5 * s,
      h = kind === 'tree' ? 6 * s : kind === 'rock' ? 1.7 * s : 2.6 * s
    g.add({ x, y: y + h / 2 - 0.3, z, w, h, d: w, look: 'none' })
  }
}
function danger(p: Place, seed: number, r: () => number, crew: number) {
  // Keep the orbital reach and fuel costs unchanged. A landing zone is its own scale.
  const R = 114 + Math.round((p.size - 74) * 1.25),
    a0 = r() * 6.283
  // Front door ahead of the ramp, service door off to one side.
  const front = Math.PI / 2 + (r() - 0.5) * 1.1,
    turn = r() < 0.5 ? -1 : 1,
    back = front + turn * (1.5 + r() * 0.5)
  const ring = (a: number, d: number) => ({ x: Math.cos(a) * d, z: Math.sin(a) * d })
  const doors = [ring(front, R * 0.83), ring(back, R * 0.79)]
  const rough =
    ({ frost: 1.1, storm: 1.2, cinder: 1.9, void: 2, rust: 1.8 } as Record<string, number>)[p.biome] ?? 1.6
  const pools: Pool[] = []
  for (let tries = 0; pools.length < 9 && tries < 80; tries++) {
    const q = ring(r() * 6.283, 20 + r() * (R - 26)),
      size = 3 + r() * 3.6
    if (
      doors.some((d) => Math.hypot(d.x - q.x, d.z - q.z) < 14 + size) ||
      Math.hypot(q.x, q.z - 6) < 18 + size
    )
      continue
    if (pools.some((o) => Math.hypot(o.x - q.x, o.z - q.z) < size + o.r + 3)) continue
    pools.push({ ...q, r: size })
  }
  const g = new Ground((x, z) => {
    let flat = smooth(13, 24, Math.hypot(x, z - 2))
    for (const d of doors) {
      const dx = x - d.x,
        dz = z - d.z
      if (Math.abs(dx) < 16 && Math.abs(dz) < 16) flat *= smooth(8, 16, Math.sqrt(dx * dx + dz * dz))
    }
    let y =
      (Math.sin(x * 0.083 + a0) * Math.cos(z * 0.071 - a0) + Math.sin((x + z) * 0.041 + a0 * 2) * 0.8) *
        rough *
        flat +
      Math.sin(x * 0.31 + z * 0.23) * 0.14 * flat
    for (const o of pools) {
      const dx = x - o.x,
        dz = z - o.z
      if (Math.abs(dx) >= o.r + 2.5 || Math.abs(dz) >= o.r + 2.5) continue
      const d = Math.sqrt(dx * dx + dz * dz)
      if (d < o.r + 2.5) y -= 0.55 * (1 - smooth(o.r * 0.6, o.r + 2.5, d))
    }
    const edge = Math.hypot(x, z)
    return y + smooth(R - 3, R + 16, edge) * 22
  })
  g.pools = pools
  g.limit = R + 1
  ship(g, false)
  const lv = blank(seed, p.biome, g)
  interior(lv, p, r, crew)
  // Bunkers around both doors. Each faces the ship.
  doors.forEach((d, i) => {
    const far = Math.hypot(d.x, d.z),
      dx = -d.x / far,
      dz = -d.z / far
    // Snap the facade to an axis so its collider stays a box.
    const alongX = Math.abs(dx) > Math.abs(dz),
      nx = alongX ? Math.sign(dx) : 0,
      nz = alongX ? 0 : Math.sign(dz),
      w = i ? 5 : 11,
      h = i ? 3.6 : 6
    const y = g.height(d.x, d.z)
    const cx = d.x - nx * 3.4,
      cz = d.z - nz * 3.4
    g.add({ x: cx, y: y + h / 2 - 0.5, z: cz, w: alongX ? 5 : w, h: h + 1, d: alongX ? w : 5, look: 'none' })
    lv.props.push({ kind: i ? 'hatch' : 'gate', x: cx, y, z: cz, yaw: Math.atan2(nx, nz), s: 1, n: i })
    const gate = lv.gates[i]
    gate.out = { x: d.x + nx * 0.6, y, z: d.z + nz * 0.6, yaw: Math.atan2(-nx, -nz) }
  })
  for (let tries = 0; lv.nodes.length < 5 && tries < 200; tries++) {
    const q = ring(r() * 6.283, 22 + r() * (R - 28))
    if (g.pool(q.x, q.z) || doors.some((d) => Math.hypot(d.x - q.x, d.z - q.z) < 9)) continue
    if (lv.nodes.some((n) => Math.hypot(n.x - q.x, n.z - q.z) < 9)) continue
    lv.nodes.push({
      ...q,
      y: g.height(q.x, q.z),
      crystal: p.biome === 'violet' || p.biome === 'void' ? true : lv.nodes.length % 3 === 2,
    })
  }
  scatter(
    lv,
    r,
    Math.round((R * R) / (p.biome === 'jungle' ? 35 : p.biome === 'pines' ? 31 : 51)),
    R - 2,
    0,
    0,
    4.2,
  )
  // Crashed pods far from the ship, and one spot for loot in the open.
  for (let tries = 0, n = 0; n < 4 && tries < 160; tries++) {
    const q = ring(r() * 6.283, 26 + r() * (R - 34)),
      y = g.height(q.x, q.z)
    if (g.pool(q.x, q.z) || g.hit(q.x, y, q.z, 1.7, 2)) continue
    if (
      doors.some((d) => Math.hypot(d.x - q.x, d.z - q.z) < 12) ||
      lv.caches.some((c) => Math.hypot(c.x - q.x, c.z - q.z) < 26)
    )
      continue
    n++
    if (n > 3) lv.loot.unshift({ ...q, y, deep: 0 })
    else {
      // The hatch faces the ship. The hull lies along an axis so its collider stays a box.
      const along = Math.abs(q.x) > Math.abs(q.z),
        yaw = along ? (q.x > 0 ? -Math.PI / 2 : Math.PI / 2) : q.z > 0 ? Math.PI : 0
      lv.caches.push({ ...q, y, kind: 'wreck', yaw, room: -1, deep: 2 })
      g.add({ ...q, y: y + 0.7, w: along ? 1.5 : 2.8, h: 1.6, d: along ? 2.8 : 1.5, look: 'none' })
    }
  }
  for (const [i, t] of lv.gates.entries()) {
    lv.spots.push({
      id: 'in' + i,
      x: t.out.x,
      y: t.out.y + 1.2,
      z: t.out.z,
      label: i ? 'Enter the service hatch' : 'Enter the facility',
    })
    lv.spots.push({
      id: 'out' + i,
      x: t.in.x,
      y: t.in.y + 1.2,
      z: t.in.z,
      label: i ? 'Leave by the service hatch' : 'Leave the facility',
    })
  }
  return lv
}
const sides = [
  [1, 0],
  [0, 1],
  [-1, 0],
  [0, -1],
]
// A winding spine guarantees a route down. Each floor has two independently sized
// wings, a few service rooms and crawl spaces. The vault is always a dead end.
function interior(lv: Level, p: Place, r: () => number, crew: number) {
  const g = lv.ground,
    at = new Map<number, number>(),
    rooms = lv.rooms,
    key = (i: number, j: number) => i * 64 + j,
    floors = [3, 3, r() < 0.4 ? 4 : 3, 4, 5][p.tier],
    centre = (wide - 1) / 2,
    row = (j: number) => (j - Math.floor((floors * span) / 2)) * cell
  for (let f = 1; f < floors; f++) g.descents.push(row(f * span - 1))
  const link = (a: number, b: number) => {
    lv.links.get(a)!.push(b)
    lv.links.get(b)!.push(a)
  }
  const types: Room['type'][] = [
    'open',
    'pillars',
    'storage',
    'machine',
    'nest',
    'ward',
    'tanks',
    'hooks',
    'storage',
  ]
  const draw = () => types[Math.floor(r() * types.length)]
  const put = (i: number, j: number, from: number, type: Room['type'], chamber = rooms.length) => {
    const n = rooms.length,
      x = inside + (i - centre) * cell,
      z = row(j)
    at.set(key(i, j), rooms.length)
    rooms.push({
      i,
      j,
      x,
      z,
      y: g.elevation(x, z),
      level: Math.floor(j / span) + 1,
      chamber,
      type,
      tall: 3.8,
      light: 'on',
      tone: 0,
      depth: from < 0 ? 0 : rooms[from].depth + 1,
    })
    lv.links.set(n, [])
    if (from >= 0) link(from, n)
    return n
  }
  let col = centre,
    tail = -1,
    deepest = -1
  const spared = new Set<number>()
  const atrium = Math.floor(r() * floors)
  for (let f = 0; f < floors; f++) {
    const j = f * span,
      last = f === floors - 1
    tail = put(col, j, tail, f ? 'hall' : 'start')
    const target = centre - 2 + Math.floor(r() * 5)
    while (col !== target) {
      col += Math.sign(target - col)
      tail = put(col, j, tail, 'hall')
    }
    const mid = put(col, j + 1, tail, 'hall'),
      end = put(col, j + 2, mid, r() < 0.6 ? 'hall' : 'open'),
      foot = put(col, j + 3, end, r() < 0.7 ? 'hall' : 'pillars'),
      side = r() < 0.5 ? -1 : 1
    // 12x24 galleries or 24x24 atria on one side, labs and vaults on the other.
    const broad = f === atrium || (floors > 2 && f !== (atrium + 1) % floors && r() < 0.5)
    const entry = r() < 0.5 ? mid : end,
      z = rooms[entry].j,
      other = z === j + 1 ? j + 2 : j + 1
    const a = put(col + side, z, entry, draw()),
      b = put(col + side * 2, z, a, draw(), a)
    if (broad) {
      const c = put(col + side, other, a, draw(), a),
        d = put(col + side * 2, other, b, draw(), a)
      link(c, d)
    } else if (r() < 0.55) {
      put(col + side, other, a, draw())
    }
    const turn = r() < 0.5 ? mid : end,
      lab = put(col - side, rooms[turn].j, turn, draw())
    const branch = put(col - side * 2, rooms[turn].j, lab, last ? 'vault' : draw())
    if (last) deepest = branch
    if (r() < 0.3 + Math.min(crew, 6) * 0.07) {
      const spur = turn === mid ? end : mid
      put(col - side, rooms[spur].j, spur, draw())
    }
    // Another side passage farther down. End it before the stairs to keep
    // the vault a dead end and leave each return route passable.
    if (f > 0) {
      const dir = at.has(key(col + 1, j)) ? -1 : at.has(key(col - 1, j)) ? 1 : side
      const shoulder = put(col + dir, j, tail, 'hall')
      put(col + dir * 2, j, shoulder, draw())
    }
    // One long straight corridor per floor. Its middle may lose its floor later.
    for (let tries = 0; tries < 60; tries++) {
      const from = Math.floor(r() * rooms.length),
        a = rooms[from],
        dx = r() < 0.5 ? -1 : 1,
        free = [1, 2, 3].every(
          (k) => a.i + dx * k >= 0 && a.i + dx * k < wide && !at.has(key(a.i + dx * k, a.j)),
        )
      if (a.level !== f + 1 || a.type === 'stairs' || !from || from === deepest || a.depth < 1 || !free)
        continue
      const near = put(a.i + dx, a.j, from, 'hall'),
        gap = put(a.i + dx * 2, a.j, near, 'hall')
      put(a.i + dx * 3, a.j, gap, draw())
      spared.add(gap)
      break
    }
    // Everything past the guaranteed route grows at random, so wings twist back on
    // themselves and some corridors lead nowhere.
    const want = 2 + p.tier + Math.floor(f / 2) + Math.round(Math.min(crew, 8) * 0.25)
    for (let made = 0, tries = 0; made < want && tries < 140; tries++) {
      const from = Math.floor(r() * rooms.length),
        a = rooms[from],
        [dx, dz] = sides[Math.floor(r() * 4)]
      if (a.level !== f + 1 || a.type === 'stairs' || !from || from === deepest || spared.has(from)) continue
      let i = a.i + dx,
        q = a.j + dz
      const ok = () => i >= 0 && i < wide && q >= j + (f ? 0 : 1) && q < j + span - 1 && !at.has(key(i, q))
      if (!ok()) continue
      made++
      let n = put(i, q, from, r() < 0.45 ? 'hall' : draw())
      // A corridor keeps going the same way and ends in a room.
      while (rooms[n].type === 'hall') {
        i += dx
        q += dz
        if (!ok()) break
        n = put(i, q, n, r() < 0.4 ? 'hall' : draw())
      }
    }
    if (!last) tail = put(col, j + 4, foot, 'stairs')
  }
  // The bounty room stays a dead end behind a lock.
  const vents = new Set<string>()
  const pair = (a: number, b: number) => Math.min(a, b) + '-' + Math.max(a, b)
  rooms.forEach((a, n) => {
    for (const [dx, dz] of sides.slice(0, 2)) {
      const m = at.get(key(a.i + dx, a.j + dz))
      if (m === undefined || lv.links.get(n)!.includes(m) || n === 0 || m === 0) continue
      if (spared.has(n) || spared.has(m)) continue
      if (n === deepest || m === deepest || a.type === 'stairs' || rooms[m].type === 'stairs') continue
      const roll = r()
      if (roll < 0.18) link(n, m)
      else if (roll < 0.63) vents.add(pair(n, m))
    }
  })
  rooms.forEach((q, n) => {
    if (!n) return
    if (q.type === 'stairs') {
      q.tall = 5.6
      q.tone = 1
      return
    }
    q.tall =
      q.type === 'hall'
        ? 3.2
        : q.type === 'machine' ||
            q.type === 'vault' ||
            rooms.some((o, i) => i !== n && o.chamber === q.chamber)
          ? 5.6
          : r() < 0.35
            ? 5.2
            : 3.8
    // Few rooms are well lit. The deeper, the darker.
    const k = r() + 0.095 * (q.level - 1) + Math.min(0.12, q.depth * 0.02)
    q.light =
      n === deepest
        ? 'off'
        : k < 0.34 - p.tier * 0.03
          ? 'on'
          : k < 0.48
            ? 'flicker'
            : k < 0.62
              ? 'red'
              : 'off'
    q.tone = r() < 0.45 ? 0 : r() < 0.6 ? 1 : 2
  })
  // Somewhere near the entrance is always bright and somewhere else always black.
  if (!rooms.some((q, n) => n && q.light === 'on')) rooms[1].light = 'on'
  if (rooms.filter((q) => q.light === 'off').length < 3) for (const q of rooms.slice(-3)) q.light = 'off'
  // Service hatch returns to the surface from the far wing of the entry floor.
  const far = rooms
    .map((q, n) => ({ n, q, s: q.depth + r() }))
    .filter(
      ({ q }) =>
        q.level === 1 && q.type !== 'stairs' && sides.some(([dx, dz]) => !at.has(key(q.i + dx, q.j + dz))),
    )
    .sort((a, b) => b.s - a.s)[0].n
  lv.gates.push(
    {
      name: 'Main entrance',
      out: { x: 0, y: 0, z: 0, yaw: 0 },
      in: { x: rooms[0].x, y: 0, z: rooms[0].z - cell / 2 + 1, yaw: Math.PI },
    },
    { name: 'Service hatch', out: { x: 0, y: 0, z: 0, yaw: 0 }, in: gateIn(rooms[far], at) },
  )
  function gateIn(q: Room, taken: Map<number, number>) {
    const [dx, dz] = sides.find(([x, z]) => !taken.has(key(q.i + x, q.j + z))) ?? [0, 1]
    return { x: q.x + dx * (cell / 2 - 1), y: q.y, z: q.z + dz * (cell / 2 - 1), yaw: Math.atan2(dx, dz) }
  }
  const T = 0.5,
    H = 6.4
  const box = (
    x: number,
    y0: number,
    y1: number,
    z: number,
    w: number,
    d: number,
    look = 'wall',
    door?: number,
  ) => g.add({ x, y: g.elevation(x, z) + (y0 + y1) / 2, z, w, h: y1 - y0, d, look, door })
  // Shared walls. `along` is the direction the wall runs.
  const wall = (x: number, z: number, along: 'x' | 'z', gap: number, top: number) => {
    const half = cell / 2,
      side = (half + T / 2 - gap / 2) / 1
    for (const s of gap ? [-1, 1] : [0]) {
      const len = gap ? side : cell + T,
        off = gap ? s * (gap / 2 + side / 2) : 0
      box(
        along === 'x' ? x + off : x,
        0,
        H,
        along === 'x' ? z : z + off,
        along === 'x' ? len : T,
        along === 'x' ? T : len,
      )
    }
    if (gap) box(x, top, H, z, along === 'x' ? gap : T, along === 'x' ? T : gap)
  }
  let locks = 0
  rooms.forEach((a, n) => {
    sides.forEach(([dx, dz], k) => {
      const m = at.get(key(a.i + dx, a.j + dz)),
        x = a.x + (dx * cell) / 2,
        z = a.z + (dz * cell) / 2,
        along = dx ? 'z' : 'x'
      if (m !== undefined && k > 1) return // built once from the other side
      if (m === undefined) return wall(x, z, along, 0, 0)
      if (rooms[m].chamber === a.chamber) return
      const y = g.elevation(x, z)
      const linked = lv.links.get(n)!.includes(m)
      if (!linked) {
        if (!vents.has(pair(n, m))) return wall(x, z, along, 0, 0)
        wall(x, z, along, 1.2, 1.12)
        lv.props.push({ kind: 'vent', x, y, z, yaw: dx ? Math.PI / 2 : 0, s: 1, n: 0 })
        return
      }
      const vault = n === deepest || m === deepest,
        stairs = a.type === 'stairs' || rooms[m].type === 'stairs',
        wide = !vault && !stairs && a.type !== 'hall' && rooms[m].type !== 'hall' && n && m && r() < 0.3
      wall(x, z, along, wide ? 6 : 2.4, wide ? 3.6 : 2.7)
      const lock = vault || (!wide && !stairs && n > 0 && m > 0 && locks < p.tier + 1 && r() < 0.16)
      if (lock) {
        if (!vault) locks++
        const door = lv.doors.length
        g.open[door] = false
        lv.doors.push({
          box: box(x, 0, 2.75, z, along === 'x' ? 2.5 : 0.34, along === 'x' ? 0.34 : 2.5, 'door', door),
          x,
          y,
          z,
          along,
          room: rooms[n].depth > rooms[m].depth ? n : m,
        })
      } else if (!wide) lv.props.push({ kind: 'frame', x, y, z, yaw: dx ? Math.PI / 2 : 0, s: 1, n: 0 })
    })
    // Ceiling and furniture.
    box(a.x, a.tall, a.tall + 0.4, a.z, cell, cell, 'ceiling')
    const u = (v: number) => (r() - 0.5) * v
    if (a.type === 'stairs') {
      for (const sx of [-1, 1]) box(a.x + sx * 2, -2, H, a.z, 0.45, cell, 'wall')
      return
    } else if (a.type === 'hall') {
      // Fill the corners. The cross-shaped corridor stays 4 metres wide.
      for (const sx of [-1, 1])
        for (const sz of [-1, 1]) box(a.x + sx * 4, 0, H, a.z + sz * 4, 3.9, 3.9, 'block')
    } else if (a.type === 'pillars') {
      for (const sx of [-1, 1])
        for (const sz of [-1, 1]) box(a.x + sx * 2.8, 0, H, a.z + sz * 2.8, 1, 1, 'pillar')
    } else if (a.type === 'storage') {
      for (const s of [-1, 1]) {
        box(a.x + s * 3.3, 0, 2.3, a.z - 3.4, 3, 1, 'shelf')
        box(a.x + s * 3.3, 0, 2.3, a.z + 3.4, 3, 1, 'shelf')
      }
      box(a.x + 4.7, 0, 1.1, a.z + 4.95, 1.3, 1.2, 'crate')
      box(a.x - 4.6, 0, 1.3, a.z - 4.95, 1.5, 1.2, 'crate')
    } else if (a.type === 'machine') {
      box(a.x, 0, 3.4, a.z, 3.2, 3.2, 'machine')
    } else if (a.type === 'ward') {
      for (const s of [-1, 1])
        for (const k of [-1, 1]) box(a.x + s * 2.6, 0, 0.62, a.z + k * 2.5, 2.1, 0.95, 'bed')
    } else if (a.type === 'tanks') {
      for (const s of [-1, 1])
        for (const k of [-1, 1]) box(a.x + s * 2.7, 0, 3, a.z + k * 2.7, 1.3, 1.3, 'tank')
    } else if (a.type === 'nest') {
      box(a.x + 3.7, 0, 0.9, a.z + 3.7, 2, 2, 'nest')
      box(a.x - 3.7, 0, 0.9, a.z - 3.7, 2, 2, 'nest')
    } else if (a.type === 'open') {
      box(a.x + (r() < 0.5 ? -1 : 1) * 3.8, 0, 1.05, a.z + (r() < 0.5 ? -1 : 1) * 3.8, 1.9, 1.2, 'crate')
    } else if (a.type === 'vault') {
      box(a.x, 0, 0.5, a.z, 2.6, 2.6, 'altar')
    }
    if (!n) return
    // Loot positions on the floor, away from walls and furniture.
    for (let tries = 0, k = 0; k < 4 && tries < 40; tries++) {
      const x = a.x + u(cell - 2.6),
        z = a.z + u(cell - 2.6)
      if (g.hit(x, a.y, z, 0.55, 1, 0.1)) continue
      lv.loot.push({ x, y: a.y, z, deep: a.depth })
      k++
    }
  })
  const last = rooms[deepest]
  lv.vault = { x: last.x, y: last.y + 0.5, z: last.z }
  furnish(lv, rng((lv.seed * 2713 + 77) >>> 0), deepest)
  // Cut only straight crossings with two clear run-ups. Keep the seeded layout,
  // room contents, stairs, gates, side passages and crawl vents intact.
  for (let level = 1; level <= floors; level++) {
    const options = rooms.filter((a, n) => {
      if (a.level !== level || a.depth < 2 || n === far || a.type === 'stairs' || a.type === 'machine')
        return false
      const links = lv.links.get(n)!
      if (links.length !== 2 || links.some((m) => rooms[m].j !== a.j)) return false
      if (rooms.some((q) => q !== a && q.chamber === a.chamber)) return false
      if (
        lv.breaker?.room === n ||
        lv.caches.some((q) => q.room === n && Math.abs(q.x - a.x) < chasmHalf + 0.65)
      )
        return false
      return [-1, 1].every((dz) => {
        const m = at.get(key(a.i, a.j + dz))
        return m === undefined || !vents.has(pair(n, m))
      })
    })
    if (!options.length || r() > 0.62) continue
    g.chasms.push(options[Math.floor(r() * options.length)])
    if (g.chasms.length === floors) break
  }
  lv.loot = lv.loot.filter((q) => !g.chasmAt(q.x, q.z, 0.7))
}
const depthOf: Record<CacheKind, number> = {
  locker: 0.56,
  drawer: 0.6,
  crate: 0.8,
  body: 0.7,
  vent: 0.1,
  panel: 0.1,
  wreck: 1.5,
}
// Floor that a crew member can reach from the entrance once every door is open.
function walkable(lv: Level) {
  const g = lv.ground,
    shut = g.open.slice(),
    seen = new Set<number>(),
    id = (x: number, z: number) => (x - inside + indoorReach.x) * 400 + z + indoorReach.z,
    list = [[Math.round(lv.gates[0].in.x), Math.round(lv.gates[0].in.z)]]
  g.open.fill(true)
  for (const [x, z] of list)
    for (const [dx, dz] of sides) {
      const a = x + dx,
        b = z + dz
      if (
        seen.has(id(a, b)) ||
        Math.abs(a - inside) > indoorReach.x ||
        Math.abs(b) > indoorReach.z ||
        g.hit(a, g.elevation(a, b), b, 0.52, 1.5)
      )
        continue
      seen.add(id(a, b))
      list.push([a, b])
    }
  shut.forEach((o, n) => (g.open[n] = o))
  return (x: number, z: number) => seen.has(id(Math.round(x), Math.round(z)))
}
// Searchable furniture against free stretches of wall, plus one breaker box.
function furnish(lv: Level, r: () => number, vault: number) {
  const g = lv.ground
  for (let i = 0; i < 5; i++) r()
  const wallAt = (x: number, z: number) => {
    const b = g.hit(x, g.elevation(x, z) + 0.6, z, 0.02, 0.4, 0.1)
    return !!b && (b.look === 'wall' || b.look === 'block')
  }
  lv.rooms.forEach((a, n) => {
    if (!n || a.type === 'stairs') return
    const slots: { side: readonly number[]; u: number }[] = []
    for (const side of sides)
      for (const u of a.type === 'hall' ? [-0.95, 0.95] : [-4.3, -3, -1.6, 0, 1.6, 3, 4.3])
        slots.push({ side, u: u + (a.type === 'hall' ? 0 : (r() - 0.5) * 0.4) })
    // Shuffle so every room looks different.
    for (let i = slots.length - 1; i > 0; i--) {
      const j = Math.floor(r() * (i + 1))
      ;[slots[i], slots[j]] = [slots[j], slots[i]]
    }
    const pool: CacheKind[] =
      a.type === 'storage'
        ? ['crate', 'locker', 'crate', 'drawer']
        : a.type === 'nest'
          ? ['body', 'body', 'vent', 'panel']
          : a.type === 'hall'
            ? ['vent', 'locker', 'panel', 'body']
            : a.type === 'vault'
              ? ['crate', 'panel', 'locker']
              : ['locker', 'drawer', 'drawer', 'panel', 'vent', 'body', 'crate']
    const want = a.type === 'hall' ? 2 : n === vault ? 3 : 2 + (r() < 0.6 ? 1 : 0)
    let made = 0
    for (const { side, u } of slots) {
      if (made >= want) break
      const [dx, dz] = side,
        kind = pool[Math.floor(r() * pool.length)],
        thick = depthOf[kind],
        d = cell / 2 - 0.27 - thick / 2
      const x = a.x + dx * d + (dx ? 0 : u),
        z = a.z + dz * d + (dz ? 0 : u),
        fx = x - dx * (thick / 2 + 0.75),
        fz = z - dz * (thick / 2 + 0.75)
      const back = (k: number) =>
        wallAt(a.x + dx * (cell / 2) + (dx ? 0 : u + k), a.z + dz * (cell / 2) + (dz ? 0 : u + k))
      if (
        !back(-0.66) ||
        !back(0.66) ||
        g.hit(x + dx * (cell / 2 - 0.85 - d), a.y, z + dz * (cell / 2 - 0.85 - d), 0.55, 1.8, 0.02) ||
        g.hit(fx, a.y, fz, 0.56, 1.8, 0.02) ||
        g.hit(fx - dx * 1.1, a.y, fz - dz * 1.1, 0.5, 1.8, 0.02)
      )
        continue
      if (
        lv.caches.some((c) => Math.hypot(c.x - x, c.z - z) < 1.9) ||
        lv.props.some((v) => v.kind === 'vent' && Math.hypot(v.x - x, v.z - z) < 2.6) ||
        lv.gates.some((t) => Math.hypot(t.in.x - x, t.in.z - z) < 2.6)
      )
        continue
      // The first good wall of a middle room holds the breaker.
      if (
        !lv.breaker &&
        n !== vault &&
        a.depth >= 2 &&
        a.type !== 'hall' &&
        (a.type === 'machine' || n > lv.rooms.length / 2)
      ) {
        lv.breaker = {
          x: a.x + dx * (cell / 2 - 0.4) + (dx ? 0 : u),
          y: a.y + 1.35,
          z: a.z + dz * (cell / 2 - 0.4) + (dz ? 0 : u),
          yaw: Math.atan2(-dx, -dz),
          room: n,
        }
        lv.spots.push({
          id: 'breaker',
          x: lv.breaker.x,
          y: lv.breaker.y,
          z: lv.breaker.z,
          label: 'Reset the breaker',
          hold: 3,
        })
        continue
      }
      lv.caches.push({ x, y: a.y, z, kind, yaw: Math.atan2(-dx, -dz), room: n, deep: a.depth })
      if (thick > 0.2 && kind !== 'body') {
        const w = kind === 'locker' ? 1 : kind === 'crate' ? 1.15 : 1.3,
          h = kind === 'locker' ? 2.05 : kind === 'crate' ? 0.85 : 1
        g.add({ x, y: a.y + h / 2, z, w: dx ? thick : w, h, d: dx ? w : thick, look: 'none' })
      }
      made++
    }
  })
  const near = walkable(lv)
  lv.loot = lv.loot.filter((q) => !q.deep || near(q.x, q.z))
}
// Free floor position inside a room.
export function roomPoint(lv: Level, n: number, r: () => number, radius = 0.6) {
  const a = lv.rooms[n]
  for (let k = 0; k < 24; k++) {
    const x = a.x + (r() - 0.5) * (cell - 2.4),
      z = a.z + (r() - 0.5) * (cell - 2.4)
    const y = lv.ground.elevation(x, z)
    if (!lv.ground.chasmAt(x, z, radius + 0.4) && !lv.ground.hit(x, y, z, radius, 1.6, 0.1))
      return { x, y, z }
  }
  return { x: a.x + (a.type === 'stairs' ? 0 : 1.9), y: a.y, z: a.z }
}
// Where to stand while searching.
export const frontOf = (c: Cache) => ({
  x: c.x + Math.sin(c.yaw) * (depthOf[c.kind] / 2 + 0.62),
  y: c.y,
  z: c.z + Math.cos(c.yaw) * (depthOf[c.kind] / 2 + 0.62),
})
export const roomAt = (lv: Level, x: number, z: number) =>
  lv.rooms.findIndex((q) => Math.abs(q.x - x) <= cell / 2 && Math.abs(q.z - z) <= cell / 2)
