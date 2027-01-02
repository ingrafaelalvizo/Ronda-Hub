// The cave. An endless graph of chambers and passages turned into a distance field.
// The server collides with the field, the client meshes it. Nothing here is random except the seed,
// so both sides always agree without sending any terrain.
import { clamp } from '../common/net'
import {
  mineralIds,
  minerals,
  sights,
  type Biome,
  type Find,
  type Item,
  type Mineral,
  type Sight,
} from './data'

export type V = [number, number, number]
export type RoomKind =
  | 'start'
  | 'room'
  | 'hall'
  | 'lake'
  | 'chasm'
  | 'crystal'
  | 'camp'
  | 'nest'
  | 'falls'
  | 'works'
  | 'icehall'
  | 'garden'
export type LinkKind = 'walk' | 'crawl' | 'shaft' | 'ladder' | 'sump' | 'slide'
export type Pool = { x: number; z: number; r: number; d: number; level: number }
export type Room = {
  id: number
  s: number // stratum
  kind: RoomKind
  x: number
  y: number
  z: number
  rx: number
  ry: number
  rz: number
  floor: number
  rough: number
  biome: Biome
  pool?: Pool
  gas?: boolean
  side?: boolean // off the main way down
}
export type Link = {
  id: number
  s: number
  kind: LinkKind
  from: number
  to: number
  path: V[]
  r: number[]
  biome: Biome
  level?: number // water surface of a flooded passage
  swarm?: boolean
  stream?: boolean
  alt?: boolean
}
type Tube = {
  a: V
  b: V
  ra: number
  rb: number
  flat: number
  rough: number
  square: boolean
  steep: boolean
  link: number
  s: number
}
// Upright rock: columns, ledges and mesas.
type Pillar = {
  x: number
  z: number
  y0: number
  y1: number
  r0: number
  r1: number
  waist: number
  rough: number
  s: number
}
export type Bridge = {
  id: number
  s: number
  a: V
  b: V
  planks: number
  sag: number
  rot: number // 0 is sound, 1 snaps under a running caver
  gap?: [number, number] // missing span, as a share of the length
  room: number
}
// A place to hang a rope, or a ladder that is already there.
export type Drop = {
  id: number
  s: number
  x: number
  z: number
  top: number
  bottom: number
  lip: V // where you step off at the top
  fixed?: 'ladder' | 'old' // old ropes were left by someone else
  link: number
}
// Frozen water, or a crust of snow over a crevasse. It carries a caver until it does not.
export type Sheet = {
  id: number
  s: number
  kind: 'lake' | 'crust'
  x: number
  z: number
  y: number
  r: number
  thick: number
  room: number
}
export type PropKind =
  | 'ore'
  | 'loot'
  | 'skeleton'
  | 'page'
  | 'relic'
  | 'sight' // can be used
  | 'tite'
  | 'mite'
  | 'icicle'
  | 'mushroom'
  | 'web'
  | 'boulder'
  | 'frame'
  | 'rail'
  | 'cart'
  | 'lantern'
  | 'crate'
  | 'tent'
  | 'fire'
  | 'bones'
  | 'egg'
  | 'root'
  | 'helmet'
  | 'glowworm'
  | 'shard'
export type Prop = {
  id: number
  s: number
  kind: PropKind
  x: number
  y: number
  z: number
  n: V
  size: number
  turn: number
  seed: number
  mineral?: Mineral
  item?: Item
  block?: boolean // a skeleton that fills the passage
  sight?: Sight // a fossil, a painting or an animal worth a closer look
  link?: number
}
export type Haunt = {
  id: number
  s: number
  kind: 'spider' | 'matriarch' | 'centipede' | 'cricket' | 'bats' | 'olm'
  room: number
  x: number
  y: number
  z: number
  size: number
}
export type Stratum = {
  n: number
  biome: Biome
  rooms: Room[]
  links: Link[]
  bridges: Bridge[]
  drops: Drop[]
  sheets: Sheet[]
  last: Room
  tubes: number[]
}
export type Dress = { props: Prop[]; haunts: Haunt[] }
export type Crater = { x: number; y: number; z: number; r: number }

// ---------------------------------------------------------------- numbers
export function dice(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
export const mix = (a: number, b: number) => {
  let h = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b ^ 0xc2b2ae35, 0x27d4eb2f)
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d)
  return (h ^ (h >>> 13)) >>> 0
}
const lattice = new Float32Array(4096)
{
  const r = dice(1977)
  for (let i = 0; i < 4096; i++) lattice[i] = r() * 2 - 1
}
const cell = (x: number, y: number, z: number) =>
  lattice[(Math.imul(x, 1619) ^ Math.imul(y, 31337) ^ Math.imul(z, 6971)) & 4095]
export function noise(x: number, y: number, z: number) {
  const ix = Math.floor(x),
    iy = Math.floor(y),
    iz = Math.floor(z)
  let u = x - ix,
    v = y - iy,
    w = z - iz
  u = u * u * (3 - 2 * u)
  v = v * v * (3 - 2 * v)
  w = w * w * (3 - 2 * w)
  const a = cell(ix, iy, iz),
    b = cell(ix + 1, iy, iz),
    c = cell(ix, iy + 1, iz),
    d = cell(ix + 1, iy + 1, iz),
    e = cell(ix, iy, iz + 1),
    f = cell(ix + 1, iy, iz + 1),
    g = cell(ix, iy + 1, iz + 1),
    h = cell(ix + 1, iy + 1, iz + 1)
  const p = a + (b - a) * u,
    q = c + (d - c) * u,
    r = e + (f - e) * u,
    s = g + (h - g) * u
  const m = p + (q - p) * v,
    o = r + (s - r) * v
  return m + (o - m) * w
}
const smax = (a: number, b: number, k: number) => {
  const h = k - Math.abs(a - b)
  return (a > b ? a : b) + (h > 0 ? (h * h) / (k * 4) : 0)
}
const smin = (a: number, b: number, k: number) => {
  const h = k - Math.abs(a - b)
  return (a < b ? a : b) - (h > 0 ? (h * h) / (k * 4) : 0)
}
const smooth = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a), 0, 1)
  return t * t * (3 - 2 * t)
}

const G = 10 // metres per index cell
const key = (x: number, y: number, z: number) => ((x + 2048) * 4096 + (z + 2048)) * 8192 + (y + 8000)
const outside = -4 // value deep inside the rock
const stride = 1000 // ids per stratum

// Distance to a passage's first stretch, seen from above.
const beside = (a: V, b: V, x: number, z: number) => {
  const dx = b[0] - a[0],
    dz = b[2] - a[2],
    u = clamp(((x - a[0]) * dx + (z - a[2]) * dz) / (dx * dx + dz * dz || 1), 0, 1)
  return Math.hypot(x - a[0] - dx * u, z - a[2] - dz * u)
}
export class Cave {
  strata: Stratum[] = []
  rooms = new Map<number, Room>()
  links = new Map<number, Link>()
  bridges = new Map<number, Bridge>()
  drops = new Map<number, Drop>()
  sheets = new Map<number, Sheet>()
  low = 0 // strata above this one fell in and are solid rock again
  craters: Crater[] = []
  private tubes: Tube[] = []
  private pillars: Pillar[] = []
  private roomList: Room[] = []
  private near = new Map<number, { rooms: Room[]; tubes: Tube[]; pillars: Pillar[] }>()
  private studs = new Map<number, Pillar[]>()
  private dug = new Map<number, Crater[]>()
  private dressed = new Map<number, Dress>()
  constructor(readonly seed: number) {
    this.ensure(2)
  }

  // -------------------------------------------------------------- field
  // Distance to the closest rock. Positive in the open. Close to exact near walls.
  field(x: number, y: number, z: number) {
    const c = this.near.get(key(Math.floor(x / G), Math.floor(y / G), Math.floor(z / G)))
    let open = outside
    if (c) {
      const n1 = noise(x * 0.31, y * 0.37, z * 0.31),
        n2 = noise(x * 0.93 + 7, y * 1.05, z * 0.93),
        shelf = noise(x * 0.09, y * 1.15, z * 0.09)
      const wall = n1 * 0.62 + n2 * 0.27 + shelf * 0.34,
        ground = n2 * 0.5 + n1 * 0.5
      for (const r of c.rooms) {
        const px = (x - r.x) / r.rx,
          py = (y - r.y) / r.ry,
          pz = (z - r.z) / r.rz
        const k0 = Math.sqrt(px * px + py * py + pz * pz)
        if (k0 > 1.9) continue
        const qx = px / r.rx,
          qy = py / r.ry,
          qz = pz / r.rz,
          k1 = Math.sqrt(qx * qx + qy * qy + qz * qz)
        let d = k0 < 0.02 ? Math.min(r.rx, r.ry, r.rz) : (-k0 * (k0 - 1)) / k1
        d += wall * r.rough
        let f = r.floor + ground * Math.min(0.42, r.rough * 0.34)
        if (r.pool) {
          const e = Math.hypot(x - r.pool.x, z - r.pool.z)
          f -= (r.pool.d + 0.3) * (1 - smooth(r.pool.r * 0.2, r.pool.r, e))
        }
        d = smin(d, y - f, 0.9)
        open = smax(open, d, 1.1)
      }
      for (const t of c.tubes) {
        const ax = t.b[0] - t.a[0],
          ay = t.b[1] - t.a[1],
          az = t.b[2] - t.a[2]
        const u = clamp(
          ((x - t.a[0]) * ax + (y - t.a[1]) * ay + (z - t.a[2]) * az) / (ax * ax + ay * ay + az * az),
          0,
          1,
        )
        const dx = x - t.a[0] - ax * u,
          dy = y - t.a[1] - ay * u,
          dz = z - t.a[2] - az * u,
          r = t.ra + (t.rb - t.ra) * u
        let e: number
        if (t.square) {
          const l = dx * dx + dz * dz,
            v = dy * dy
          e = Math.sqrt(Math.sqrt(l * l + v * v))
        } else e = Math.sqrt(dx * dx + dy * dy + dz * dz)
        let d = r - e + wall * t.rough
        if (!t.steep) d = smin(d, dy + r * t.flat + ground * t.rough * 0.3, Math.min(0.5, r * 0.5))
        open = smax(open, d, Math.min(0.9, r * 0.55))
      }
      if (open > -2)
        for (const p of c.pillars) {
          const e = Math.hypot(x - p.x, z - p.z),
            u = clamp((y - p.y0) / (p.y1 - p.y0), 0, 1)
          const r = p.r0 + (p.r1 - p.r0) * u - p.waist * Math.sin(u * Math.PI)
          const side = e - r - wall * p.rough * 1.1
          const cap = Math.max(y - p.y1 - n2 * 0.1, p.y0 - y)
          open = smin(open, smax(side, cap, 0.35), 0.45)
        }
    }
    const dug = this.dug.get(key(Math.floor(x / G), Math.floor(y / G), Math.floor(z / G)))
    if (dug)
      for (const k of dug)
        open = smax(
          open,
          k.r - Math.hypot(x - k.x, y - k.y, z - k.z) + noise(x * 1.7, y * 1.7, z * 1.7) * 0.35,
          0.4,
        )
    return open
  }
  // The field plus stalagmites, posts and boulders.
  solid(x: number, y: number, z: number) {
    let d = this.field(x, y, z)
    const list = this.studs.get(key(Math.floor(x / G), Math.floor(y / G), Math.floor(z / G)))
    if (list)
      for (const p of list) {
        const u = clamp((y - p.y0) / (p.y1 - p.y0), 0, 1),
          side = Math.hypot(x - p.x, z - p.z) - (p.r0 + (p.r1 - p.r0) * u),
          cap = Math.max(y - p.y1, p.y0 - y)
        const e = side > 0 && cap > 0 ? Math.hypot(side, cap) : Math.max(side, cap)
        if (e < d) d = e
      }
    return d
  }
  normal(x: number, y: number, z: number, out: V = [0, 0, 0], e = 0.12, full = true): V {
    const f = (a: number, b: number, c: number) => (full ? this.solid(a, b, c) : this.field(a, b, c))
    const nx = f(x + e, y, z) - f(x - e, y, z),
      ny = f(x, y + e, z) - f(x, y - e, z),
      nz = f(x, y, z + e) - f(x, y, z - e)
    const l = Math.hypot(nx, ny, nz) || 1
    out[0] = nx / l
    out[1] = ny / l
    out[2] = nz / l
    return out
  }
  // Grow the cave until it is known well below this height. Someone who joins late starts far down.
  reach(y: number) {
    for (let i = 0; i < 400; i++) {
      const n = this.stratumAt(y)
      if (this.strata.length > n + 4) return n
      this.ensure(n + 4)
    }
    return this.stratumAt(y)
  }
  // False when a box can only hold solid rock.
  hollow(x0: number, y0: number, z0: number, size: number) {
    for (let x = Math.floor(x0 / G); x <= Math.floor((x0 + size) / G); x++)
      for (let z = Math.floor(z0 / G); z <= Math.floor((z0 + size) / G); z++)
        for (let y = Math.floor(y0 / G); y <= Math.floor((y0 + size) / G); y++)
          if (this.near.has(key(x, y, z)) || this.dug.has(key(x, y, z))) return true
    return false
  }
  // Walk a ray through open air until it meets rock.
  ray(x: number, y: number, z: number, dx: number, dy: number, dz: number, far: number, full = false) {
    let t = 0
    for (let i = 0; i < 120 && t < far; i++) {
      const d = full
        ? this.solid(x + dx * t, y + dy * t, z + dz * t)
        : this.field(x + dx * t, y + dy * t, z + dz * t)
      if (d < 0.03) return t
      t += Math.max(0.04, d * 0.72)
    }
    return t >= far ? Infinity : t
  }
  floorBelow(x: number, y: number, z: number, far = 30) {
    const t = this.ray(x, y, z, 0, -1, 0, far)
    return t === Infinity ? undefined : y - t
  }
  // Water surface above this point, or undefined when it is dry.
  water(x: number, y: number, z: number) {
    const c = this.near.get(key(Math.floor(x / G), Math.floor(y / G), Math.floor(z / G)))
    if (!c) return
    for (const r of c.rooms) {
      const p = r.pool
      if (
        p &&
        y < p.level &&
        y > p.level - p.d - 3 &&
        Math.hypot(x - p.x, z - p.z) < p.r * (y > p.level - 0.7 ? 1.25 : 1.06)
      )
        return p.level
    }
    for (const t of c.tubes) {
      const l = this.links.get(t.link)
      if (l?.level === undefined || y > l.level) continue
      if (this.along(t, x, y, z) < Math.max(t.ra, t.rb) + 0.8) return l.level
    }
  }
  private along(t: Tube, x: number, y: number, z: number) {
    const ax = t.b[0] - t.a[0],
      ay = t.b[1] - t.a[1],
      az = t.b[2] - t.a[2]
    const u = clamp(
      ((x - t.a[0]) * ax + (y - t.a[1]) * ay + (z - t.a[2]) * az) / (ax * ax + ay * ay + az * az),
      0,
      1,
    )
    return Math.hypot(x - t.a[0] - ax * u, y - t.a[1] - ay * u, z - t.a[2] - az * u)
  }
  // The passage or chamber around a point.
  where(x: number, y: number, z: number): { room?: Room; link?: Link } {
    const c = this.near.get(key(Math.floor(x / G), Math.floor(y / G), Math.floor(z / G)))
    if (!c) return {}
    let room: Room | undefined,
      link: Link | undefined,
      best = 1.08
    for (const r of c.rooms) {
      const k = Math.hypot((x - r.x) / r.rx, (y - r.y) / r.ry, (z - r.z) / r.rz)
      if (k < best) {
        best = k
        room = r
      }
    }
    if (room) return { room }
    let close = 0.7
    for (const t of c.tubes) {
      const d = this.along(t, x, y, z) - Math.max(t.ra, t.rb)
      if (d < close) {
        close = d
        link = this.links.get(t.link)
      }
    }
    return { link }
  }
  // Direction of running water under a caver's feet.
  current(x: number, y: number, z: number): V | undefined {
    const c = this.near.get(key(Math.floor(x / G), Math.floor(y / G), Math.floor(z / G)))
    if (!c) return
    for (const t of c.tubes) {
      if (!this.links.get(t.link)?.stream || this.along(t, x, y, z) > t.ra) continue
      const l = Math.hypot(t.b[0] - t.a[0], t.b[1] - t.a[1], t.b[2] - t.a[2])
      return [(t.b[0] - t.a[0]) / l, (t.b[1] - t.a[1]) / l, (t.b[2] - t.a[2]) / l]
    }
  }
  dig(c: Crater) {
    // Props keep the places they had before the blast.
    const s = this.stratumAt(c.y)
    for (let i = Math.max(this.low, s - 1); i <= s + 1; i++) this.dress(i)
    this.craters.push(c)
    const m = c.r + 1.2
    this.each(c.x - m, c.y - m, c.z - m, c.x + m, c.y + m, c.z + m, (k) => {
      const l = this.dug.get(k)
      if (l) l.push(c)
      else this.dug.set(k, [c])
    })
  }

  // -------------------------------------------------------------- index
  private each(
    x0: number,
    y0: number,
    z0: number,
    x1: number,
    y1: number,
    z1: number,
    f: (k: number) => void,
  ) {
    for (let x = Math.floor(x0 / G); x <= Math.floor(x1 / G); x++)
      for (let z = Math.floor(z0 / G); z <= Math.floor(z1 / G); z++)
        for (let y = Math.floor(y0 / G); y <= Math.floor(y1 / G); y++) f(key(x, y, z))
  }
  private bin(k: number) {
    let b = this.near.get(k)
    if (!b) this.near.set(k, (b = { rooms: [], tubes: [], pillars: [] }))
    return b
  }
  private addRoom(r: Room) {
    this.rooms.set(r.id, r)
    this.roomList.push(r)
    const m = 3,
      deep = r.pool ? r.pool.d : 0
    this.each(
      r.x - r.rx - m,
      Math.min(r.y - r.ry, r.floor - deep) - m,
      r.z - r.rz - m,
      r.x + r.rx + m,
      r.y + r.ry + m,
      r.z + r.rz + m,
      (k) => this.bin(k).rooms.push(r),
    )
  }
  private addPillar(p: Pillar) {
    this.pillars.push(p)
    const r = Math.max(p.r0, p.r1) + 2
    this.each(p.x - r, p.y0 - 2, p.z - r, p.x + r, p.y1 + 2, p.z + r, (k) => this.bin(k).pillars.push(p))
  }
  private addStud(p: Pillar) {
    const r = Math.max(p.r0, p.r1) + 1
    this.each(p.x - r, p.y0 - 1, p.z - r, p.x + r, p.y1 + 1, p.z + r, (k) => {
      const l = this.studs.get(k)
      if (l) l.push(p)
      else this.studs.set(k, [p])
    })
  }
  private addLink(l: Link, s: Stratum) {
    this.links.set(l.id, l)
    s.links.push(l)
    const mine = l.biome === 'mine'
    for (let i = 1; i < l.path.length; i++) {
      const a = l.path[i - 1],
        b = l.path[i],
        ra = l.r[i - 1],
        rb = l.r[i]
      const run = Math.hypot(b[0] - a[0], b[2] - a[2]),
        steep = Math.abs(b[1] - a[1]) > run * 1.6
      const t: Tube = {
        a,
        b,
        ra,
        rb,
        flat: l.kind === 'sump' ? 1 : l.kind === 'crawl' ? 0.72 : 0.66,
        rough: l.kind === 'crawl' ? 0.14 : Math.min(mine ? 0.28 : 0.6, ra * (mine ? 0.16 : 0.3)),
        square: mine && !steep && l.kind === 'walk',
        steep: steep || l.kind === 'sump',
        link: l.id,
        s: s.n,
      }
      this.addTube(t)
    }
  }
  private addTube(t: Tube, plan = true) {
    const { a, b } = t,
      m = Math.max(t.ra, t.rb) + 2.4
    if (plan) this.tubes.push(t) // other passages keep away from it
    this.each(
      Math.min(a[0], b[0]) - m,
      Math.min(a[1], b[1]) - m,
      Math.min(a[2], b[2]) - m,
      Math.max(a[0], b[0]) + m,
      Math.max(a[1], b[1]) + m,
      Math.max(a[2], b[2]) + m,
      (k) => this.bin(k).tubes.push(t),
    )
  }
  // The roof comes down above stratum n. Everything up there turns back into solid rock on every computer at once,
  // and its memory is free again. What is left of the passages up ends in rubble.
  forget(n: number) {
    if (n <= this.low) return
    this.ensure(n + 5)
    // Props were placed while the rock above was still open, and must be placed the same way everywhere.
    this.dress(n)
    const cut = new Set(this.strata[n].links.filter((l) => stratumOf(l.from) < n).map((l) => l.id)),
      ends = (t: Tube) =>
        cut.has(t.link) &&
        !t.steep &&
        stratumOf(this.links.get(t.link)!.from) < n &&
        t.a === this.links.get(t.link)!.path[0]
    for (const [k, c] of this.near) {
      c.rooms = c.rooms.filter((r) => r.s >= n)
      c.tubes = c.tubes.filter((t) => t.s >= n && !ends(t))
      c.pillars = c.pillars.filter((p) => p.s >= n)
      if (!c.rooms.length && !c.tubes.length) this.near.delete(k)
    }
    for (const [k, l] of this.studs) {
      const left = l.filter((p) => p.s >= n)
      if (left.length) this.studs.set(k, left)
      else this.studs.delete(k)
    }
    for (const [id, d] of this.drops) if (d.s < n || (d.s === n && cut.has(d.link))) this.drops.delete(id)
    this.strata[n].drops = this.strata[n].drops.filter((d) => this.drops.has(d.id))
    for (const map of [this.bridges, this.sheets] as Map<number, { s: number }>[])
      for (const [id, o] of map) if (o.s < n) map.delete(id)
    for (let i = this.low; i < n; i++) {
      this.dressed.delete(i)
      this.plugs.delete(i)
    }
    // Growth looks back at the last few strata, so those lists keep a margin.
    const old = n - 9
    this.roomList = this.roomList.filter((r) => r.s >= old)
    this.tubes = this.tubes.filter((t) => t.s >= old)
    this.pillars = this.pillars.filter((p) => p.s >= old)
    for (const map of [this.rooms, this.links] as Map<number, { s: number }>[])
      for (const [id, o] of map) if (o.s < old) map.delete(id)
    for (let i = 0; i < old; i++)
      Object.assign(this.strata[i], { rooms: [], links: [], bridges: [], drops: [], sheets: [] })
    this.low = n
    this.rubble = [...cut].map((id) => {
      const l = this.links.get(id)!
      return l.kind === 'shaft' || l.kind === 'ladder'
        ? { at: l.path[0], r: l.r[0], up: true }
        : { at: l.path[1], r: l.r[1], up: false }
    })
  }
  rubble: { at: V; r: number; up: boolean }[] = []

  // -------------------------------------------------------------- growth
  // Terrain of stratum n is final once n + 2 exists.
  ensure(n: number) {
    while (this.strata.length <= n) this.grow(this.strata.length)
  }
  stratumAt(y: number) {
    // Strata overlap a little. Find the one with the closest chamber.
    let best = this.low,
      d = Infinity
    for (let i = this.strata.length - 1; i >= this.low; i--) {
      const s = this.strata[i]
      for (const r of s.rooms) {
        const e = Math.abs(r.y - y)
        if (e < d) {
          d = e
          best = i
        }
      }
      if (d < 4) break
    }
    return best
  }
  biome(n: number): Biome {
    if (n < 2) return 'rock'
    let last: Biome = 'rock',
      at = 2
    for (let g = 1; ; g++) {
      const r = dice(mix(this.seed, 9000 + g)),
        others = (['mine', 'ice', 'rock'] as Biome[]).filter((b) => b !== last)
      last = others[Math.floor(r() * (g === 1 ? 2 : others.length))]
      at += 2 + Math.floor(r() * 2)
      if (n < at) return last
    }
  }
  private free(x: number, y: number, z: number, rx: number, ry: number, skip?: number) {
    for (let i = this.roomList.length - 1; i >= 0 && i > this.roomList.length - 26; i--) {
      const o = this.roomList[i]
      if (o.id === skip) continue
      if (Math.abs(o.y - y) < o.ry + ry + 2.5 && Math.hypot(o.x - x, o.z - z) < o.rx + rx + 3) return false
    }
    for (let i = this.tubes.length - 1; i >= 0 && i > this.tubes.length - 160; i--) {
      const t = this.tubes[i]
      for (const u of [0, 0.5, 1]) {
        const px = t.a[0] + (t.b[0] - t.a[0]) * u,
          py = t.a[1] + (t.b[1] - t.a[1]) * u,
          pz = t.a[2] + (t.b[2] - t.a[2]) * u
        if (Math.abs(py - y) < ry + t.ra + 1.5 && Math.hypot(px - x, pz - z) < rx + t.ra + 1.5) return false
      }
    }
    return true
  }
  private clear(path: V[], r: number, a: number, b: number) {
    for (let i = 1; i < path.length; i++)
      for (let k = 0; k <= 4; k++) {
        const u = k / 4,
          x = path[i - 1][0] + (path[i][0] - path[i - 1][0]) * u,
          y = path[i - 1][1] + (path[i][1] - path[i - 1][1]) * u,
          z = path[i - 1][2] + (path[i][2] - path[i - 1][2]) * u
        for (let j = this.roomList.length - 1; j >= 0 && j > this.roomList.length - 26; j--) {
          const o = this.roomList[j]
          if (o.id === a || o.id === b) continue
          if (
            Math.hypot((x - o.x) / (o.rx + r + 1), (y - o.y) / (o.ry + r + 1), (z - o.z) / (o.rz + r + 1)) < 1
          )
            return false
        }
        for (let j = this.tubes.length - 1; j >= 0 && j > this.tubes.length - 160; j--) {
          const t = this.tubes[j],
            o = this.links.get(t.link)
          // Passages that share a chamber meet there anyway
          if (o && [o.from, o.to].some((e) => e === a || e === b) && (i === 1 || i === path.length - 1))
            continue
          if (this.along(t, x, y, z) < r + t.ra + 0.8) return false
        }
      }
    return true
  }
  // A shaft must not open right where people walk in.
  private doorway(room: Room, x: number, z: number, r: number) {
    for (const l of this.links.values()) {
      if ((l.from !== room.id && l.to !== room.id) || l.kind === 'shaft' || l.kind === 'ladder') continue
      const [a, b] =
        l.from === room.id ? [l.path[0], l.path[1]] : [l.path[l.path.length - 1], l.path[l.path.length - 2]]
      if (beside(a, b, x, z) < r + 1.5) return true
    }
    return false
  }
  private shape(kind: RoomKind, r: () => number, biome: Biome) {
    const span = (a: number, b: number) => a + r() * (b - a)
    const big: Partial<Record<RoomKind, [number, number, number, number]>> = {
      hall: [14, 21, 8, 13],
      icehall: [13, 20, 8, 13],
      lake: [9, 14, 5, 8],
      chasm: [13, 17, 15, 21],
      crystal: [5, 7.5, 3.6, 5],
      camp: [6.5, 8.5, 3.4, 4.2],
      nest: [9, 12, 6, 8],
      falls: [8, 11, 7, 11],
      works: [8, 12, 3.8, 5],
      garden: [7, 10, 4, 6],
      room: [4.5, 8, 2.9, 4.6],
      start: [8.5, 8.5, 6, 6],
    }
    const [a, b, c, d] = big[kind]!
    const rx = span(a, b)
    return {
      rx,
      rz: rx * span(0.82, 1.12),
      ry: span(c, d),
      rough: biome === 'mine' && kind === 'works' ? 0.45 : Math.min(1.5, rx * 0.13),
    }
  }
  private pickKind(n: number, biome: Biome, r: () => number, side: boolean, used: Set<RoomKind>): RoomKind {
    const deep = n
    const odds: [RoomKind, number][] = side
      ? [
          ['crystal', 2 + deep * 0.1],
          ['camp', 1.6],
          ['nest', deep > 4 ? 1.6 : 0],
          ['garden', 1.2],
          ['room', 2],
          ['lake', 1],
        ]
      : [
          ['room', 3],
          ['hall', 1.7],
          ['lake', 1.3],
          ['chasm', n > 0 ? 1.8 : 0],
          ['falls', 1.1],
          ['garden', 0.5],
          ['nest', deep > 5 ? 0.7 : 0],
          ['works', biome === 'mine' ? 3.4 : 0],
          ['icehall', biome === 'ice' ? 2.6 : 0],
        ]
    const list = odds.filter(([k]) => k === 'room' || !used.has(k))
    let t = r() * list.reduce((s, o) => s + o[1], 0)
    for (const [k, w] of list) if ((t -= w) < 0) return k
    return 'room'
  }
  // Curved path between two chambers that leaves each of them on the level.
  private route(
    a: Room,
    b: Room,
    r: number,
    flat: number,
    bend: number,
    rand: () => number,
    ya = a.floor,
    yb = b.floor,
  ): V[] {
    const ax = b.x - a.x,
      az = b.z - a.z,
      l = Math.hypot(ax, az) || 1,
      dx = ax / l,
      dz = az / l
    // Chamber radius along this heading
    const reach = (o: Room) => 1 / Math.hypot(dx / o.rx, dz / o.rz)
    const ra = reach(a),
      rb = reach(b),
      lift = r * flat
    const start: V[] = [
      [a.x + dx * ra * 0.5, ya + lift, a.z + dz * ra * 0.5],
      [a.x + dx * (ra + 1.2), ya + lift, a.z + dz * (ra + 1.2)],
    ]
    const end: V[] = [
      [b.x - dx * (rb + 1.2), yb + lift, b.z - dz * (rb + 1.2)],
      [b.x - dx * rb * 0.5, yb + lift, b.z - dz * rb * 0.5],
    ]
    const p = start[1],
      q = end[0],
      n = Math.max(1, Math.round(Math.hypot(q[0] - p[0], q[2] - p[2]) / 6))
    const mid: V[] = []
    for (let i = 1; i < n; i++) {
      const u = i / n,
        s = Math.sin(u * Math.PI) * bend * (rand() * 2 - 1)
      mid.push([
        p[0] + (q[0] - p[0]) * u - dz * s,
        p[1] + (q[1] - p[1]) * u + (rand() - 0.5) * 0.5,
        p[2] + (q[2] - p[2]) * u + dx * s,
      ])
    }
    return [...start, ...mid, ...end]
  }
  private room(
    s: Stratum,
    kind: RoomKind,
    x: number,
    floor: number,
    z: number,
    form: ReturnType<Cave['shape']>,
    rand: () => number,
    side = false,
  ): Room {
    const sink = kind === 'chasm' ? 0.8 : 0.52
    const r: Room = {
      id: s.n * stride + s.rooms.length,
      s: s.n,
      kind,
      x,
      z,
      ...form,
      floor,
      y: floor + form.ry * sink,
      biome: s.biome,
      side,
      gas: s.n > 3 && kind !== 'camp' && kind !== 'start' && rand() < 0.16,
    }
    if (
      kind === 'lake' ||
      kind === 'falls' ||
      (kind === 'icehall' && rand() < 0.5) ||
      (kind === 'garden' && rand() < 0.5)
    ) {
      const a = rand() * 6.28,
        o = r.rx * 0.22
      const pr = r.rx * (kind === 'lake' ? 0.68 : 0.46)
      r.pool = {
        x: x + Math.cos(a) * o,
        z: z + Math.sin(a) * o,
        r: pr,
        d: kind === 'lake' ? Math.min(3.6, pr * 0.46) : Math.min(2.2, pr * 0.5),
        level: floor - 0.32,
      }
    }
    if (kind === 'chasm') {
      // The bottom may hold deep water. Nobody can tell from above.
      if (rand() < 0.45) r.pool = { x, z, r: r.rx * 0.6, d: 4.5, level: floor - 0.3 }
    }
    s.rooms.push(r)
    this.addRoom(r)
    const pillars =
      kind === 'hall'
        ? 3 + Math.floor(rand() * 5)
        : kind === 'icehall'
          ? 2 + Math.floor(rand() * 3)
          : kind === 'nest'
            ? 2
            : 0
    for (let i = 0; i < pillars; i++) {
      const a = (i / pillars) * 6.28 + rand(),
        d = r.rx * (0.42 + rand() * 0.28),
        w = 0.6 + rand() * 1.3
      const px = x + Math.cos(a) * d,
        pz = z + Math.sin(a) * d * (r.rz / r.rx)
      if (r.pool && Math.hypot(px - r.pool.x, pz - r.pool.z) < r.pool.r + w) continue
      const broken = rand() < 0.3
      this.later.push({
        s: s.n,
        x: px,
        z: pz,
        y0: floor - 2,
        y1: broken ? floor + 1 + rand() * 3 : r.y + r.ry + 2,
        r0: w * 1.7,
        r1: broken ? w * 0.5 : w * 1.5,
        waist: broken ? 0 : w * 0.85,
        rough: 0.3,
      })
    }
    return r
  }
  private sheet(s: Stratum, room: Room, o: Omit<Sheet, 'id' | 's' | 'room'>) {
    const e: Sheet = { ...o, id: s.n * stride + 850 + s.sheets.length, s: s.n, room: room.id }
    s.sheets.push(e)
    this.sheets.set(e.id, e)
  }
  // Snow hides a crevasse in wide frozen chambers, with a ramp at its far end to climb out.
  private freeze(s: Stratum, r: Room, rand: () => number) {
    if (r.kind === 'chasm' || r.kind === 'start' || r.rx < 6.5) return
    const count = r.kind === 'icehall' || r.kind === 'hall' ? 3 : 1
    for (
      let i = 0;
      i < count * 4 && s.sheets.filter((e) => e.room === r.id && e.kind === 'crust').length < count;
      i++
    ) {
      const a = rand() * 6.28,
        d = r.rx * (0.15 + rand() * 0.45),
        x = r.x + Math.cos(a) * d,
        z = r.z + Math.sin(a) * d * (r.rz / r.rx),
        w = 1.1 + rand() * 0.45,
        deep = 3 + rand() * 1.4,
        // The ramp runs towards the middle of the chamber.
        t = a + Math.PI + (rand() - 0.5) * 1.2,
        run = deep * 1.9 + 1.5,
        ex = x + Math.cos(t) * run,
        ez = z + Math.sin(t) * run
      if (Math.hypot((ex - r.x) / r.rx, (ez - r.z) / r.rz) > 0.72) continue
      const wet = r.pool
      if (wet && beside([x, 0, z], [ex, 0, ez], wet.x, wet.z) < wet.r * 1.25 + w + 0.5) continue
      if (this.pillars.some((p) => p.s === s.n && beside([x, 0, z], [ex, 0, ez], p.x, p.z) < p.r0 + w + 0.8))
        continue
      // Doors and shafts stay clear.
      if (
        [0, 0.33, 0.66, 1].some((u) =>
          [0, -deep].some((v) =>
            this.tubes.some(
              (q) =>
                Math.abs(q.a[1] - r.floor) < 30 &&
                this.along(q, x + (ex - x) * u, r.floor + v, z + (ez - z) * u) < q.ra + w + 1,
            ),
          ),
        )
      )
        continue
      if (s.sheets.some((e) => e.room === r.id && beside([x, 0, z], [ex, 0, ez], e.x, e.z) < e.r + w + 1.2))
        continue
      const tube = (p: V, q: V, ra: number, steep: boolean) =>
        this.addTube(
          { a: p, b: q, ra, rb: ra, flat: 0.72, rough: 0.14, square: false, steep, link: 0, s: s.n },
          false,
        )
      tube([x, r.floor + 0.2, z], [x, r.floor - deep + 0.8, z], w, true)
      tube([x, r.floor - deep + 0.72, z], [ex, r.floor + 0.9, ez], 0.95, false)
      this.sheet(s, r, { kind: 'crust', x, z, y: r.floor + 0.16, r: w + 0.75, thick: 0.2 + rand() * 0.4 })
    }
  }
  // Columns wait until every passage of their chamber is known, so they never block a door.
  private later: Pillar[] = []
  private settle(n: number) {
    for (const p of this.later.filter((o) => o.s <= n)) {
      const w = Math.max(p.r0, p.r1) + 1.7
      if (
        this.tubes.some(
          (t) =>
            Math.abs(t.a[1] - p.y0) < 24 && this.along(t, p.x, clamp(t.a[1], p.y0, p.y1), p.z) < t.ra + w,
        )
      )
        continue
      this.addPillar(p)
    }
    this.later = this.later.filter((o) => o.s > n)
    if (this.strata[n]?.biome === 'ice')
      for (const r of this.strata[n].rooms)
        this.freeze(this.strata[n], r, dice(mix(this.seed, r.id + 70_000)))
  }
  private grow(n: number) {
    const rand = dice(mix(this.seed, n + 1)),
      span = (a: number, b: number) => a + rand() * (b - a)
    const biome = this.biome(n)
    const s = {
      n,
      biome,
      rooms: [],
      links: [],
      bridges: [],
      drops: [],
      sheets: [],
      tubes: [],
    } as unknown as Stratum
    this.strata.push(s)
    const used = new Set<RoomKind>()
    const prev = this.strata[n - 1]
    let here: Room, heading: number
    const linkId = () => n * stride + 500 + s.links.length
    if (!prev) {
      here = this.room(s, 'start', 0, -7, 0, this.shape('start', rand, biome), rand)
      // The hole we came through
      this.addLink(
        {
          id: linkId(),
          s: n,
          kind: 'shaft',
          from: here.id,
          to: here.id,
          path: [
            [2, here.y, 1],
            [2, 8, 1],
          ],
          r: [1.5, 2.3],
          biome,
        },
        s,
      )
      heading = rand() * 6.28
    } else {
      // The way down from the last chamber of the stratum above
      const from = prev.last,
        roll = rand()
      const kind: LinkKind =
        biome === 'ice' && roll < 0.5
          ? 'slide'
          : biome === 'mine' && roll < 0.55
            ? 'ladder'
            : roll < (n === 1 ? 1 : 0.62)
              ? 'shaft'
              : 'walk'
      const type = this.pickKind(n, biome, rand, false, used)
      const first = type === 'chasm' || type === 'lake' || type === 'falls' ? 'room' : type
      used.add(first)
      const form = this.shape(first, rand, biome)
      heading = rand() * 6.28
      if (kind === 'shaft' || kind === 'ladder') {
        here = this.sink(s, from, kind, first, form, rand, linkId)
      } else {
        const fall = kind === 'slide' ? span(11, 17) : span(5, 9)
        here = this.beside(s, from, first, form, kind, fall, heading, rand, linkId)
      }
      heading = Math.atan2(here.z - from.z, here.x - from.x) + span(-1, 1)
    }
    const main: Room[] = [here]
    const more = prev ? 2 + Math.floor(rand() * 2) : 2
    for (let i = 0; i < more; i++) {
      const at = main[main.length - 1]
      const type = this.pickKind(n, biome, rand, false, used)
      used.add(type)
      const roll = rand()
      // Pools on both ends turn a passage into a dive.
      const dive =
        type === 'lake' && at.kind !== 'chasm' && !at.pool && at.kind !== 'start' && roll < 0.75 && n > 0
      const kind: LinkKind = dive
        ? 'sump'
        : type !== 'chasm' && at.kind !== 'chasm' && roll > 0.68
          ? 'crawl'
          : 'walk'
      const next = this.beside(
        s,
        at,
        type,
        this.shape(type, rand, biome),
        kind,
        dive ? 0 : span(1.5, 5.5),
        heading,
        rand,
        linkId,
      )
      heading = Math.atan2(next.z - at.z, next.x - at.x) + span(-0.9, 0.9)
      main.push(next)
    }
    s.last = main[main.length - 1]
    // Side chambers hold better finds
    const sides = n === 0 ? 1 : 1 + Math.floor(rand() * 2)
    for (let i = 0; i < sides; i++) {
      const options = main.filter((r) => r.kind !== 'chasm')
      const at = options[Math.floor(rand() * options.length)] ?? main[0]
      const type = n % 4 === 3 && i === 0 ? 'camp' : this.pickKind(n, biome, rand, true, used)
      used.add(type)
      this.beside(
        s,
        at,
        type,
        this.shape(type, rand, biome),
        rand() < 0.55 ? 'crawl' : 'walk',
        span(-2, 3),
        rand() * 6.28,
        rand,
        linkId,
        true,
      )
    }
    if (prev) this.second(s, prev, rand, linkId)
    this.settle(n - 1)
  }
  // Straight down through the floor.
  private sink(
    s: Stratum,
    from: Room,
    kind: 'shaft' | 'ladder',
    type: RoomKind,
    form: ReturnType<Cave['shape']>,
    rand: () => number,
    linkId: () => number,
  ) {
    const r = kind === 'ladder' ? 1.35 : 1.5 + rand() * 1
    let x = from.x,
      z = from.z,
      a = 0
    for (let i = 0; i < 40; i++) {
      a = rand() * 6.28
      const d = from.rx * (from.kind === 'chasm' ? 0.3 : 0.5 + (i % 4) * 0.06)
      x = from.x + Math.cos(a) * d
      z = from.z + Math.sin(a) * d * (from.rz / from.rx)
      const p = from.pool
      // The mouth and the ledge beside it stay dry.
      if (p && Math.hypot(x - p.x, z - p.z) < p.r * 1.25 + r + 0.3) continue
      if (i < 32 && this.doorway(from, x, z, r)) continue
      if (
        i < 30 &&
        !this.clear(
          [
            [x, from.floor - r - 1, z],
            [x, from.floor - 9, z],
          ],
          r,
          from.id,
          -1,
        )
      )
        continue
      break
    }
    const pool = from.pool
    if (pool) {
      const room = (Math.hypot(x - pool.x, z - pool.z) - r - 0.3) / 1.25
      if (room < 1.6) {
        from.pool = undefined
        if (from.kind === 'lake' || from.kind === 'falls') from.kind = 'room'
      } else pool.r = Math.min(pool.r, room)
    }
    const fall = Math.min(kind === 'ladder' ? 16 : 24, 9 + rand() * (6 + s.n * 1.2))
    let bx = x,
      bz = z,
      floor = from.floor - fall - form.ry * 1.5
    for (let i = 0; i < 24; i++) {
      const o = form.rx * 0.45 * Math.sqrt(rand()),
        t = rand() * 6.28
      bx = x + Math.cos(t) * o
      bz = z + Math.sin(t) * o
      if (this.free(bx, floor + form.ry * 0.52, bz, form.rx, form.ry)) break
      if (i > 8) floor -= 1.2
    }
    const room = this.room(s, type, bx, floor, bz, form, rand)
    const link: Link = {
      id: linkId(),
      s: s.n,
      kind,
      from: from.id,
      to: room.id,
      path: [
        [x, from.floor + 1, z],
        [x, room.y, z],
      ],
      r: [r, r],
      biome: s.biome,
    }
    this.addLink(link, s)
    this.hang(s, link, from, room.floor, a, kind === 'ladder' ? 'ladder' : undefined)
    return room
  }
  private hang(s: Stratum, l: Link, from: Room, bottom: number, a: number, fixed?: Drop['fixed']) {
    const [x, , z] = l.path[0],
      r = l.r[0],
      p = from.pool
    let dx = -Math.cos(a),
      dz = -Math.sin(a)
    if (p && Math.hypot(x + dx * (r + 0.9) - p.x, z + dz * (r + 0.9) - p.z) < p.r * 1.2) {
      // Step off beside the water instead of from it.
      const k = (dx * (p.z - z) - dz * (p.x - x) > 0 ? -1 : 1) * 1.45,
        c = Math.cos(k),
        q = Math.sin(k)
      ;[dx, dz] = [dx * c - dz * q, dx * q + dz * c]
    }
    const d: Drop = {
      id: s.n * stride + 700 + s.drops.length,
      s: s.n,
      x: x + dx * r * 0.5,
      z: z + dz * r * 0.5,
      top: from.floor + 0.2,
      bottom,
      lip: [x + dx * (r + 0.9), from.floor + 0.4, z + dz * (r + 0.9)],
      link: l.id,
      fixed,
    }
    s.drops.push(d)
    this.drops.set(d.id, d)
  }
  // A chamber next to another one, with a passage between them.
  private beside(
    s: Stratum,
    from: Room,
    type: RoomKind,
    form: ReturnType<Cave['shape']>,
    kind: LinkKind,
    fall: number,
    heading: number,
    rand: () => number,
    linkId: () => number,
    side = false,
  ) {
    const chasm = from.kind === 'chasm'
    const crawl = kind === 'crawl',
      r = crawl
        ? 0.72 + rand() * 0.14
        : kind === 'sump'
          ? 1.35
          : kind === 'slide'
            ? 1.5
            : s.biome === 'mine'
              ? 1.55
              : 1.35 + rand() * 1.1
    const flat = crawl ? 0.72 : 0.66
    // Passages reach the void halfway up, where the bridge is.
    const out = chasm ? from.floor + from.ry * 0.86 : from.floor
    const into = type === 'chasm' ? form.ry * 0.86 : 0
    let best: { x: number; z: number; floor: number } | undefined
    for (let i = 0; i < 36; i++) {
      const a = heading + (rand() - 0.5) * Math.min(6.28, 0.7 + i * 0.28)
      const gap =
        (kind === 'slide' ? fall * 1.05 : crawl ? 7 + rand() * 7 : 7 + rand() * 10) +
        Math.max(0, fall * 1.9 - 9) * (kind === 'slide' ? 0 : 1) +
        i * 0.35
      const d = from.rx + form.rx + gap + 2.4
      const x = from.x + Math.cos(a) * d,
        z = from.z + Math.sin(a) * d,
        floor = out - fall - into
      const spot = { x, z, floor }
      best ??= spot
      if (this.free(x, floor + form.ry * 0.5, z, form.rx, form.ry, from.id)) {
        best = spot
        const probe = { ...form, x, z, floor } as Room
        if (
          this.clear(
            this.route(from, probe, r, flat, 0, () => 0.5, out, floor + into),
            r,
            from.id,
            -1,
          )
        )
          break
      }
    }
    const room = this.room(s, type, best!.x, best!.floor, best!.z, form, rand, side)
    let path: V[]
    if (kind === 'sump') {
      const a = (from.pool ??= {
          x: from.x,
          z: from.z,
          r: Math.min(from.rx, from.rz) * 0.5,
          d: 3,
          level: from.floor - 0.32,
        }),
        b = room.pool!
      room.floor = from.floor
      b.level = a.level
      // `from` was indexed before it had a pool. Add the cells below it.
      this.each(
        from.x - from.rx,
        from.floor - 7,
        from.z - from.rz,
        from.x + from.rx,
        from.floor,
        from.z + from.rz,
        (k) => {
          const c = this.bin(k)
          if (!c.rooms.includes(from)) c.rooms.push(from)
        },
      )
      const low = a.level - a.d - 1.4 - rand() * 2.5
      path = [
        [a.x, a.level - a.d, a.z],
        [a.x + (b.x - a.x) * 0.3, low, a.z + (b.z - a.z) * 0.3],
        [a.x + (b.x - a.x) * 0.7, low - 0.4, a.z + (b.z - a.z) * 0.7],
        [b.x, b.level - b.d, b.z],
      ]
    } else
      path = this.route(
        from,
        room,
        r,
        flat,
        kind === 'slide' ? 1.5 : crawl ? 2.2 : 3.4,
        rand,
        out,
        room.floor + into,
      )
    const link: Link = {
      id: linkId(),
      s: s.n,
      kind,
      from: from.id,
      to: room.id,
      path,
      r: path.map((_, i) => (i === 0 || i === path.length - 1 || crawl ? r : r * (0.85 + rand() * 0.4))),
      biome: s.biome,
    }
    if (kind === 'sump') link.level = from.pool!.level
    if (crawl) link.swarm = rand() < (s.n < 1 ? 0 : 0.55)
    if (kind === 'walk' && fall > 2 && s.biome !== 'mine' && rand() < 0.35) link.stream = true
    this.addLink(link, s)
    if (type === 'chasm') this.ledge(room, path[path.length - 2], room.floor + into)
    if (chasm) this.span(s, from, path[1], out, rand)
    return room
  }
  private ledges = new Map<number, V>()
  // A shelf to stand on, where a passage meets the void.
  private ledge(room: Room, door: V, y: number) {
    const dx = door[0] - room.x,
      dz = door[2] - room.z,
      l = Math.hypot(dx, dz) || 1,
      reach = 1 / Math.hypot(dx / l / room.rx, dz / l / room.rz)
    const x = room.x + (dx / l) * (reach - 1.2),
      z = room.z + (dz / l) * (reach - 1.2)
    this.addPillar({ x, z, y0: room.floor - 6, y1: y, r0: 2.2, r1: 3.6, waist: 0.5, rough: 0.35, s: room.s })
    const tip: V = [room.x + (dx / l) * (reach - 4.3), y, room.z + (dz / l) * (reach - 4.3)]
    if (!this.ledges.has(room.id)) {
      this.ledges.set(room.id, tip)
      // A place to hang a rope into the void, beside the bridge
      const s = this.strata[room.s],
        t = Math.atan2(-dz, -dx) + 0.95
      const d: Drop = {
        id: s.n * stride + 700 + s.drops.length,
        s: s.n,
        x: x + Math.cos(t) * 4.5,
        z: z + Math.sin(t) * 4.5,
        top: y + 0.2,
        bottom: room.floor,
        lip: [x + Math.cos(t) * 2.5, y + 0.3, z + Math.sin(t) * 2.5],
        link: 0,
      }
      s.drops.push(d)
      this.drops.set(d.id, d)
    }
    return tip
  }
  private span(s: Stratum, room: Room, door: V, y: number, rand: () => number) {
    const a = this.ledges.get(room.id),
      b = this.ledge(room, door, y)
    if (!a) return
    const l = Math.hypot(a[0] - b[0], a[2] - b[2])
    if (l < 4) return
    const gapAt = 0.3 + rand() * 0.4,
      broken = rand() < 0.3
    const w = Math.min(0.22, 1.35 / l)
    const e: Bridge = {
      id: s.n * stride + 800 + s.bridges.length,
      s: s.n,
      a: [a[0], a[1] + 0.06, a[2]],
      b: [b[0], b[1] + 0.06, b[2]],
      planks: Math.round(l / 0.42),
      sag: Math.min(1.1, l * 0.055),
      rot: rand(),
      room: room.id,
      gap: broken ? [gapAt - w, gapAt + w] : undefined,
    }
    s.bridges.push(e)
    this.bridges.set(e.id, e)
  }
  // Another way down, so nobody gets stuck without a rope.
  private second(s: Stratum, prev: Stratum, rand: () => number, linkId: () => number) {
    const main = s.links[0]
    const pairs: [Room, Room, number][] = []
    for (const a of prev.rooms)
      for (const b of s.rooms) {
        if (a.id === main.from && b.id === main.to) continue
        if (a.kind === 'chasm' || b.kind === 'chasm') continue
        const d = Math.hypot(a.x - b.x, a.z - b.z) - a.rx - b.rx,
          fall = a.floor - b.floor
        if (d < 6 || d > 48 || fall < 3 || fall > d * 1.05) continue
        pairs.push([a, b, d + Math.abs(fall - d * 0.5)])
      }
    pairs.sort((p, q) => p[2] - q[2])
    for (const [a, b] of pairs.slice(0, 10)) {
      const d = Math.hypot(a.x - b.x, a.z - b.z) - a.rx - b.rx,
        slope = (a.floor - b.floor) / Math.max(1, d - 2)
      const kind: LinkKind = slope > 0.62 ? 'slide' : rand() < 0.45 ? 'crawl' : 'walk'
      const r = kind === 'crawl' ? 0.78 : 1.4,
        path = this.route(a, b, r, kind === 'crawl' ? 0.72 : 0.66, 1.5, rand)
      if (!this.clear(path, r, a.id, b.id)) continue
      if (s.drops.some((o) => beside(path[0], path[1], o.x, o.z) < 3.4)) continue
      this.addLink(
        {
          id: linkId(),
          s: s.n,
          kind,
          from: a.id,
          to: b.id,
          path,
          r: path.map(() => r),
          biome: s.biome,
          alt: true,
          swarm: kind === 'crawl' && rand() < 0.5,
        },
        s,
      )
      return
    }
    // No room for a passage. Someone left a rope in the shaft.
    const d = s.drops.find((o) => o.link === main.id)
    if (d && !d.fixed) d.fixed = 'old'
  }

  // -------------------------------------------------------------- contents
  // Everything that stands, hangs or lies in a stratum. Studs join the collision field when it is built.
  dress(n: number): Dress {
    const known = this.dressed.get(n)
    if (known) return known
    this.ensure(n + 2)
    const s = this.strata[n],
      rand = dice(mix(this.seed, 50_000 + n)),
      span = (a: number, b: number) => a + rand() * (b - a)
    const props: Prop[] = [],
      haunts: Haunt[] = []
    const depth = -s.rooms[0].floor
    if (s.biome === 'ice')
      for (const r of s.rooms)
        if (r.pool && r.kind !== 'falls' && r.kind !== 'chasm')
          this.sheet(s, r, {
            kind: 'lake',
            x: r.pool.x,
            z: r.pool.z,
            y: r.pool.level + 0.04,
            r: r.pool.r * 1.2,
            thick: 0.35 + rand() * 0.5,
          })
    const add = (kind: PropKind, at: V, normal: V, size: number, more: Partial<Prop> = {}) => {
      const p: Prop = {
        id: n * stride + props.length,
        s: n,
        kind,
        x: at[0],
        y: at[1],
        z: at[2],
        n: normal,
        size,
        turn: rand() * 6.28,
        seed: rand(),
        ...more,
      }
      if (props.length < 480) props.push(p)
      return p
    }
    // Shoot a ray from the middle of a chamber and stand something where it lands.
    const spot = (r: Room, up: number, spreadUp: number, dry = true): { at: V; n: V } | undefined => {
      for (let i = 0; i < 7; i++) {
        const a = rand() * 6.28,
          d = Math.sqrt(rand()) * 0.82
        const x = r.x + Math.cos(a) * d * r.rx * (up ? 1 : 0.5),
          z = r.z + Math.sin(a) * d * r.rz * (up ? 1 : 0.5),
          y = r.y
        if (this.field(x, y, z) < 0.3) continue
        let dir: V = [0, up, 0]
        if (!up) {
          const t = rand() * 6.28,
            e = (rand() - 0.5) * spreadUp
          dir = [Math.cos(t), e, Math.sin(t)]
          const l = Math.hypot(...dir)
          dir = [dir[0] / l, dir[1] / l, dir[2] / l]
        }
        const t = this.ray(x, y, z, ...dir, 60)
        if (t === Infinity) continue
        const at: V = [x + dir[0] * t, y + dir[1] * t, z + dir[2] * t]
        if (dry && this.water(at[0], at[1] + 0.05, at[2]) !== undefined) continue
        return { at, n: this.normal(...at, [0, 0, 0], 0.2, false) }
      }
    }
    const inLink = (l: Link, u: number): { at: V; r: number; dir: V } => {
      const f = u * (l.path.length - 1),
        i = Math.min(l.path.length - 2, Math.floor(f)),
        k = f - i,
        a = l.path[i],
        b = l.path[i + 1],
        d = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) || 1
      return {
        at: [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k],
        r: l.r[i] + (l.r[i + 1] - l.r[i]) * k,
        dir: [(b[0] - a[0]) / d, (b[1] - a[1]) / d, (b[2] - a[2]) / d],
      }
    }
    const mineral = (luck = 0): Mineral => {
      const list = mineralIds.filter((m) => minerals[m].from <= depth + luck * 60)
      // Common stone thins out with depth
      const w = (m: Mineral) =>
        minerals[m].odds * (minerals[m].value < 40 ? Math.max(0.25, 1 - depth / 260) : 1 + depth / 260 + luck)
      let t = rand() * list.reduce((k, m) => k + w(m), 0)
      for (const m of list) if ((t -= w(m)) < 0) return m
      return 'quartz'
    }
    const loot = (): Item => {
      const list: [Item, number][] = [
        ['battery', 3],
        ['rope', 2.6],
        ['glow', 2],
        ['flare', 2],
        ['medkit', 1.7],
        ['ration', 2.2],
        ['filter', depth > 60 ? 3 : 0.8],
        ['mask', depth > 40 ? 0.9 : 0.3],
        ['tank', 1],
        ['dynamite', 1.1],
        ['knife', 0.3],
        ['pick', 0.5],
      ]
      let t = rand() * list.reduce((k, m) => k + m[1], 0)
      for (const [i, w] of list) if ((t -= w) < 0) return i
      return 'battery'
    }
    // Stand something on the floor at a point.
    const ground = (x: number, y: number, z: number): V | undefined => {
      const f = this.floorBelow(x, y, z, 12)
      return f === undefined || this.water(x, f + 0.05, z) !== undefined ? undefined : [x, f, z]
    }

    for (const r of s.rooms) {
      const area = (r.rx * r.rz) / 30
      const ice = s.biome === 'ice'
      // Ceiling and floor spikes
      const spikes =
        r.kind === 'works' || r.kind === 'camp'
          ? 3
          : Math.min(34, Math.round(area * (r.kind === 'hall' ? 2 : 3)))
      for (let i = 0; i < spikes; i++) {
        const c = spot(r, 1, 0)
        if (!c || c.n[1] > -0.5) continue
        const size = span(0.3, 1) ** 1.6 * Math.min(4.2, r.ry * 0.55)
        add(ice ? 'icicle' : 'tite', c.at, c.n, size)
        if (rand() < 0.5 && r.kind !== 'chasm') {
          const f = ground(c.at[0], c.at[1] - 0.3 - size, c.at[2])
          if (f && c.at[1] - f[1] > size * 1.6 + 1.8) {
            const h = size * span(0.3, 0.75)
            add('mite', f, [0, 1, 0], h)
            if (h > 0.35)
              this.addStud({
                x: f[0],
                z: f[2],
                y0: f[1] - 0.3,
                y1: f[1] + h * 0.85,
                r0: h * 0.2 + 0.08,
                r1: 0.05,
                waist: 0,
                rough: 0,
                s: n,
              })
          }
        }
      }
      // Rubble
      for (let i = 0; i < Math.min(12, area * 1.5); i++) {
        const c = spot(r, -1, 0)
        if (!c || c.n[1] < 0.6) continue
        const size = span(0.18, 1) ** 2 * 1.5 + 0.12
        add('boulder', c.at, c.n, size)
        if (size > 0.4)
          this.addStud({
            x: c.at[0],
            z: c.at[2],
            y0: c.at[1] - 0.5,
            y1: c.at[1] + size * 0.55,
            r0: size * 0.62,
            r1: size * 0.38,
            waist: 0,
            rough: 0,
            s: n,
          })
      }
      // Ore in the walls
      const veins = r.kind === 'crystal' ? 15 : r.kind === 'start' ? 3 : Math.round(span(2, 4) + area * 0.35)
      for (let i = 0; i < veins; i++) {
        const c = spot(r, 0, r.kind === 'crystal' ? 1.4 : 0.9, false)
        if (!c || c.at[1] > r.floor + 3.4 + (r.kind === 'crystal' ? 1 : 0)) continue
        if (
          props.some((p) => p.kind === 'ore' && Math.hypot(p.x - c.at[0], p.y - c.at[1], p.z - c.at[2]) < 1.1)
        )
          continue
        const m =
          r.kind === 'crystal'
            ? (['diamond', 'amethyst', 'diamond', 'emerald', 'amethyst'] as Mineral[])[Math.floor(rand() * 5)]
            : mineral(r.side ? 1 : 0)
        add('ore', c.at, c.n, span(0.8, 1.25), { mineral: m })
      }
      if (r.kind === 'crystal')
        for (let i = 0; i < 26; i++) {
          const c = spot(r, rand() < 0.5 ? 1 : rand() < 0.5 ? -1 : 0, 1.4, false)
          if (c) add('shard', c.at, c.n, span(0.4, 1.6))
        }
      // Things left behind
      const crates =
        r.kind === 'camp'
          ? 5
          : r.kind === 'works'
            ? 4
            : r.kind === 'start'
              ? 0
              : r.side
                ? 2
                : rand() < 0.6
                  ? 1
                  : 0
      for (let i = 0; i < crates; i++) {
        const c = spot(r, -1, 0)
        if (c && c.n[1] > 0.6) add('loot', c.at, c.n, 1, { item: loot() })
      }
      if (r.kind === 'camp' || r.kind === 'works')
        for (let i = 0; i < 4; i++) {
          const c = spot(r, -1, 0)
          if (!c || c.n[1] < 0.7) continue
          const kind = (
            r.kind === 'camp' ? ['tent', 'crate', 'crate', 'helmet'] : ['cart', 'crate', 'crate', 'helmet']
          )[i] as PropKind
          add(kind, c.at, c.n, 1)
          if (kind === 'crate')
            this.addStud({
              x: c.at[0],
              z: c.at[2],
              y0: c.at[1] - 0.2,
              y1: c.at[1] + 0.6,
              r0: 0.45,
              r1: 0.45,
              waist: 0,
              rough: 0,
              s: n,
            })
          if (kind === 'cart')
            this.addStud({
              x: c.at[0],
              z: c.at[2],
              y0: c.at[1] - 0.2,
              y1: c.at[1] + 1,
              r0: 0.75,
              r1: 0.75,
              waist: 0,
              rough: 0,
              s: n,
            })
        }
      if (r.kind === 'camp') {
        const f = ground(r.x, r.y, r.z)
        if (f) add('fire', f, [0, 1, 0], 1)
      }
      if (r.kind === 'works' || r.kind === 'camp' || (s.biome === 'mine' && rand() < 0.6))
        for (let i = 0; i < 3; i++) {
          const c = spot(r, -1, 0)
          if (c && c.n[1] > 0.6) add('lantern', c.at, c.n, 1)
        }
      if (r.kind === 'garden' || rand() < 0.16)
        for (let i = 0; i < (r.kind === 'garden' ? 26 : 7); i++) {
          const c = spot(r, rand() < 0.7 ? -1 : 0, 0.9)
          if (c) add('mushroom', c.at, c.n, span(0.25, 1))
        }
      if (r.kind === 'lake' || r.kind === 'hall' || r.kind === 'icehall')
        for (let i = 0; i < 20; i++) {
          const c = spot(r, 1, 0)
          if (c && s.biome !== 'mine') add('glowworm', c.at, c.n, span(0.4, 1))
        }
      if (r.kind === 'nest')
        for (let i = 0; i < 22; i++) {
          const c = spot(r, rand() < 0.5 ? 0 : rand() < 0.4 ? -1 : 1, 1.2)
          if (c) add(c.n[1] > 0.6 && rand() < 0.6 ? 'egg' : 'web', c.at, c.n, span(0.6, 1.5))
        }
      if (s.biome === 'rock' && n < 3)
        for (let i = 0; i < 6; i++) {
          const c = spot(r, 1, 0)
          if (c) add('root', c.at, c.n, span(0.5, 1.6))
        }
      // The dead
      if (r.kind !== 'start' && rand() < (r.kind === 'camp' || r.kind === 'nest' ? 0.9 : 0.3)) {
        const c = spot(r, -1, 0)
        if (c && c.n[1] > 0.6) add('skeleton', c.at, c.n, 1, { item: rand() < 0.75 ? loot() : undefined })
      }
      if (rand() < 0.2 || r.kind === 'camp') {
        const c = spot(r, -1, 0)
        if (c && c.n[1] > 0.6) add('page', c.at, c.n, 1)
      }
      if (n > 1 && rand() < (r.side ? 0.35 : 0.08)) {
        const c = spot(r, -1, 0)
        if (c && c.n[1] > 0.6) add('relic', c.at, c.n, 1)
      }
      // Worth a closer look: fossils, old paintings and small animals
      const look = (kinds: Sight[]) => {
        const list = kinds.filter((k) => {
          const o = sights[k]
          return o.from <= depth && (!o.in || o.in.includes(s.biome)) && r.rx >= (o.room ?? 0)
        })
        let t = rand() * list.reduce((q, k) => q + sights[k].odds, 0)
        const k = list.find((q) => (t -= sights[q].odds) < 0)
        if (!k) return
        const o = sights[k]
        for (let i = 0; i < 5; i++) {
          const c = spot(r, o.on === 'floor' ? -1 : o.on === 'roof' ? 1 : 0, 0.5)
          if (
            !c ||
            (o.on === 'floor' && c.n[1] < 0.75) ||
            (o.on === 'wall' &&
              (Math.abs(c.n[1]) > 0.5 || c.at[1] > r.floor + 2.6 || c.at[1] < r.floor + 0.5))
          )
            continue
          if (
            props.some(
              (p) => p.kind === 'sight' && Math.hypot(p.x - c.at[0], p.y - c.at[1], p.z - c.at[2]) < 2.5,
            )
          )
            continue
          add('sight', c.at, c.n, span(0.85, 1.15), { sight: k })
          return
        }
      }
      if (r.kind !== 'start' || n > 0) {
        if (rand() < (r.side ? 0.85 : 0.5)) look(stones)
        if (rand() < 0.7) look(critters)
        if (r.rx > 9 && rand() < 0.6) look(critters)
      }
      // The living
      const put = (kind: Haunt['kind'], size: number) =>
        haunts.push({
          id: n * stride + 900 + haunts.length,
          s: n,
          kind,
          room: r.id,
          x: r.x,
          y: r.y + r.ry * 0.4,
          z: r.z,
          size,
        })
      if (r.kind === 'nest') put(depth > 170 && rand() < 0.5 ? 'matriarch' : 'spider', span(1, 1.35))
      else if (
        (r.kind === 'hall' || r.kind === 'chasm' || r.kind === 'icehall' || r.kind === 'works') &&
        depth > 65 &&
        rand() < Math.min(0.7, 0.2 + depth / 500)
      )
        put(rand() < 0.35 ? 'centipede' : 'spider', span(0.8, 1.1) + Math.min(0.6, depth / 600))
      if (r.kind === 'lake') put('olm', 1)
      if ((r.kind === 'room' || r.kind === 'garden') && rand() < 0.45) put('cricket', span(0.7, 1.3))
      if ((r.kind === 'hall' || r.kind === 'chasm') && rand() < 0.5) put('bats', 1)
    }
    for (const l of s.links) {
      if (l.kind === 'crawl') {
        // Somebody got stuck in the narrowest part.
        if (rand() < (n === 0 ? 1 : 0.5)) {
          const c = inLink(l, span(0.4, 0.6)),
            f = ground(...c.at)
          if (f)
            add('skeleton', [c.at[0], f[1], c.at[2]], [0, 1, 0], 1, {
              block: true,
              link: l.id,
              turn: Math.atan2(c.dir[0], c.dir[2]),
              item: loot(),
            })
        }
        if (l.swarm)
          for (let i = 0; i < 8; i++) {
            const c = inLink(l, span(0.2, 0.8)),
              a = rand() * 6.28,
              t = this.ray(...c.at, Math.cos(a) * c.dir[2], Math.sin(a), -Math.cos(a) * c.dir[0], 3)
            if (t !== Infinity) {
              const at: V = [
                c.at[0] + Math.cos(a) * c.dir[2] * t,
                c.at[1] + Math.sin(a) * t,
                c.at[2] - Math.cos(a) * c.dir[0] * t,
              ]
              add('web', at, this.normal(...at, [0, 0, 0], 0.15, false), span(0.25, 0.6))
            }
          }
      }
      if (l.kind === 'walk') {
        const long = l.path.reduce(
          (k, p, i) => (i ? k + Math.hypot(p[0] - l.path[i - 1][0], p[2] - l.path[i - 1][2]) : 0),
          0,
        )
        if (s.biome === 'mine') {
          const count = Math.floor(long / 3.2)
          for (let i = 1; i < count; i++) {
            const c = inLink(l, i / count),
              f = ground(...c.at)
            if (!f) continue
            const turn = Math.atan2(c.dir[0], c.dir[2])
            add('frame', f, [0, 1, 0], c.r, { turn })
            add('rail', f, [c.dir[0], c.dir[1], c.dir[2]], 3.2, { turn })
            if (rand() < 0.22)
              add(
                'lantern',
                [f[0] + Math.cos(turn) * c.r * 0.7, f[1], f[2] - Math.sin(turn) * c.r * 0.7],
                [0, 1, 0],
                1,
              )
          }
        } else
          for (let i = 0; i < long / 4; i++) {
            const c = inLink(l, rand()),
              t = this.ray(...c.at, 0, 1, 0, 8)
            if (t !== Infinity && t > 0.9)
              add(
                s.biome === 'ice' ? 'icicle' : 'tite',
                [c.at[0], c.at[1] + t, c.at[2]],
                [0, -1, 0],
                span(0.15, 0.45) * t,
              )
          }
        if (rand() < 0.6) {
          const c = inLink(l, rand()),
            a = rand() * 6.28,
            d: V = [Math.cos(a), 0.1, Math.sin(a)],
            t = this.ray(...c.at, ...d, 6)
          if (t !== Infinity) {
            const at: V = [c.at[0] + d[0] * t, c.at[1] + d[1] * t, c.at[2] + d[2] * t]
            add('ore', at, this.normal(...at, [0, 0, 0], 0.2, false), 1, { mineral: mineral() })
          }
        }
      }
    }
    const out = { props, haunts }
    this.dressed.set(n, out)
    return out
  }
  // Skeletons that fill a passage until somebody pulls them out.
  blocks(n: number) {
    let l = this.plugs.get(n)
    if (!l) this.plugs.set(n, (l = this.dress(n).props.filter((p) => p.block)))
    return l
  }
  private plugs = new Map<number, Prop[]>()
  prop(id: number) {
    return this.dressed.get(Math.floor(id / stride))?.props[id % stride]
  }
}
// Height of a bridge deck at t, 0..1, and whether a plank is missing there.
export const deck = (b: Bridge, t: number) => b.a[1] + (b.b[1] - b.a[1]) * t - b.sag * 4 * t * (1 - t)
const sightIds = Object.keys(sights) as Sight[],
  stones = sightIds.filter((k) => !sights[k].alive),
  critters = sightIds.filter((k) => sights[k].alive)
export const stratumOf = (id: number) => Math.floor(id / stride)
export const roomFind: Partial<Record<RoomKind, Find>> = {
  start: 'daylight',
  lake: 'lake',
  hall: 'hall',
  chasm: 'chasm',
  crystal: 'crystal',
  camp: 'camp',
  falls: 'falls',
  works: 'mine',
  icehall: 'icehall',
  nest: 'nest',
  garden: 'mushrooms',
}
