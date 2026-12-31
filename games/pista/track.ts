// Modular track. Pieces snap to a grid and every joint is level, straight and equally wide, so any two fit.
// `locate` maps a point to a piece and `spot` maps a piece to a point. Physics, meshes and the editor share both.
import { clamp } from './car'

export const cell = 20
export const rise = 5 // metres per height level
export const size = 36 // cells per side
export const top = 8 // highest level
export const maxPieces = 220
export const half = 6 // default half width
export const themes = ['meadow', 'canyon', 'alpine', 'coast', 'autumn'] as const
export type Theme = (typeof themes)[number]
export type Hazard = 'hammer' | 'spinner' | 'slider' | 'bumper'
export type Piece = {
  k: number // kind
  x: number
  z: number
  y: number // level
  d: number // 0 north, 1 west, 2 south, 3 east
  m: number // 1 mirrored, or downhill
  s: number // surface
  by?: string // builder in party mode
}
export type Decor = { k: number; x: number; z: number; r: number } // half-cell grid position and quarter turns
export type TrackData = { v: 1; id: string; name: string; theme: Theme; pieces: Piece[]; decor: Decor[] }

type Lift = (f: number, l: number) => number
export type Kind = {
  id: string
  name: string
  group: 'road' | 'curve' | 'height' | 'stunt' | 'hazard'
  long?: number // cells forward
  arc?: number // radius in cells
  side?: number // cells moved sideways
  up?: number // levels gained
  bank?: number // slope across the road
  half?: number
  narrow?: number // half width at the middle
  lift?: Lift // extra height in metres
  gap?: [number, number] // metres without road
  tall?: number // extra levels occupied
  rail?: boolean
  boost?: boolean
  hazard?: Hazard
  split?: number // branch offset in metres
  loop?: number // radius in metres
  cross?: boolean
  start?: boolean
}
export const ease = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t))
// Launch ramp, gap and landing ramp. Heights stay below what a mid-speed car clears.
const leap =
  (high: number, a: number, b: number, lead: number): Lift =>
  (f, l) =>
    f <= a
      ? high * clamp((f - lead) / (a - lead), 0, 1) ** 1.7
      : f >= b
        ? high * 0.88 * (1 - ease((f - b) / (l - b - 2)))
        : 0
export const kinds: Kind[] = [
  { id: 'start', name: 'Start line', group: 'road', long: 2, start: true },
  { id: 'short', name: 'Straight', group: 'road', long: 1 },
  { id: 'long', name: 'Long straight', group: 'road', long: 3 },
  { id: 'hairpin', name: 'Tight curve', group: 'curve', arc: 0.5 },
  { id: 'curve', name: 'Curve', group: 'curve', arc: 1.5 },
  { id: 'sweeper', name: 'Wide curve', group: 'curve', arc: 2.5 },
  { id: 'giant', name: 'Giant curve', group: 'curve', arc: 3.5 },
  { id: 'banked', name: 'Banked curve', group: 'curve', arc: 1.5, bank: 0.42, tall: 1, rail: true },
  { id: 'bowl', name: 'Wide banked curve', group: 'curve', arc: 2.5, bank: 0.36, tall: 1, rail: true },
  { id: 'wall', name: 'Wall ride', group: 'curve', arc: 2.5, bank: 1.15, half: 6.5, tall: 3, rail: true },
  { id: 'bend', name: 'S-bend', group: 'road', long: 2, side: 1 },
  { id: 'hill', name: 'Slope', group: 'height', long: 2, up: 1 },
  { id: 'steep', name: 'Big slope', group: 'height', long: 3, up: 2 },
  { id: 'spiral', name: 'Climbing curve', group: 'height', arc: 1.5, up: 1, rail: true },
  {
    id: 'hump',
    name: 'Hump',
    group: 'height',
    long: 2,
    tall: 0.5,
    lift: (f, l) => 2.3 * Math.sin((Math.PI * f) / l) ** 2,
  },
  {
    id: 'waves',
    name: 'Washboard',
    group: 'height',
    long: 2,
    lift: (f, l) => 0.27 * (1 - Math.cos((f * Math.PI * 2 * 4) / l)) * ease(Math.min(f, l - f) / 5),
  },
  { id: 'jump', name: 'Jump', group: 'stunt', long: 3, tall: 0.6, gap: [22, 34], lift: leap(2.3, 22, 34, 4) },
  {
    id: 'leap',
    name: 'Canyon leap',
    group: 'stunt',
    long: 5,
    tall: 1,
    gap: [34, 58],
    lift: leap(4.4, 34, 58, 8),
  },
  { id: 'loop', name: 'Loop', group: 'stunt', long: 3, side: 1, loop: 10, half: 4.6, tall: 4.4, rail: true },
  { id: 'boost', name: 'Booster', group: 'stunt', long: 1, boost: true },
  { id: 'narrow', name: 'Narrow', group: 'road', long: 2, narrow: 3 },
  { id: 'split', name: 'Split path', group: 'road', long: 4, split: 12 },
  { id: 'cross', name: 'Crossing', group: 'road', long: 1, cross: true },
  { id: 'hammer', name: 'Swinging hammers', group: 'hazard', long: 2, tall: 2, hazard: 'hammer' },
  { id: 'spinner', name: 'Spinning arm', group: 'hazard', long: 2, hazard: 'spinner' },
  { id: 'slider', name: 'Sliding blocks', group: 'hazard', long: 2, hazard: 'slider' },
  { id: 'bumper', name: 'Pinball bumpers', group: 'hazard', long: 2, hazard: 'bumper' },
]
export const kindAt = Object.fromEntries(kinds.map((k, i) => [k.id, i])) as Record<string, number>
export const decorKinds = [
  { id: 'stand', name: 'Grandstand', r: 0 },
  { id: 'balloon', name: 'Balloon', r: 0 },
  { id: 'windmill', name: 'Windmill', r: 3.4 },
  { id: 'arch', name: 'Finish arch', r: 0 },
  { id: 'grove', name: 'Tree grove', r: 0 },
  { id: 'house', name: 'Cottages', r: 5 },
  { id: 'tower', name: 'Lighthouse', r: 3 },
  { id: 'duck', name: 'Giant duck', r: 4 },
  { id: 'rocks', name: 'Boulders', r: 4 },
  { id: 'flags', name: 'Flags', r: 0 },
] as const

export const fx = [0, -1, 0, 1]
export const fz = [-1, 0, 1, 0]
export const heading = (d: number) => (d * Math.PI) / 2
export const world = (c: number) => (c - size / 2 + 0.5) * cell
export const grid = (v: number) => Math.floor(v / cell + size / 2)

// Where a piece ends, relative to its entry cell and direction.
export function exitOf(p: Piece) {
  const k = kinds[p.k],
    flip = p.m ? -1 : 1
  let f: number,
    r: number,
    turn = 0
  if (k.arc) {
    // The exit joint sits on the side edge of the last cell. The next cell lies beyond it.
    f = k.arc - 0.5
    r = (k.arc + 0.5) * flip
    turn = -flip
  } else {
    f = k.long!
    r = (k.side ?? 0) * flip
  }
  const rx = -fz[p.d],
    rz = fx[p.d]
  return {
    x: p.x + fx[p.d] * f + rx * r,
    z: p.z + fz[p.d] * f + rz * r,
    d: (p.d + turn + 4) % 4,
    y: p.y + (k.up ?? 0) * (k.arc || !p.m ? 1 : -1),
  }
}
// Occupied cells with their height range in levels.
export function cellsOf(p: Piece) {
  const k = kinds[p.k],
    flip = p.m ? -1 : 1,
    out: { x: number; z: number; lo: number; hi: number }[] = []
  const rx = -fz[p.d],
    rz = fx[p.d]
  const gain = (k.up ?? 0) * (k.arc || !p.m ? 1 : -1)
  const add = (f: number, r: number, lo = Math.min(0, gain), hi = Math.max(0, gain) + (k.tall ?? 0)) =>
    out.push({
      x: p.x + fx[p.d] * f + rx * r * flip,
      z: p.z + fz[p.d] * f + rz * r * flip,
      lo: p.y + lo,
      hi: p.y + hi,
    })
  if (k.arc) {
    const n = k.arc + 0.5,
      radius = k.arc,
      reach = (k.half ?? half) / cell + 0.08
    for (let f = 0; f < n; f++)
      for (let r = 0; r < n; r++) {
        // Keep only the cells that the ribbon actually touches.
        const near = Math.hypot(Math.max(0, n - 0.5 - (r + 0.5)), f),
          far = Math.hypot(n - 0.5 - (r - 0.5), f + 1)
        if (near < radius + reach && far > radius - reach) add(f, r)
      }
  } else
    for (let f = 0; f < k.long!; f++) {
      if (k.split) for (const r of [-1, 0, 1]) add(f, r)
      else if (k.side) {
        if (k.loop) for (const r of [0, 1]) add(f, r, 0, f === 1 ? k.tall : 0)
        else {
          add(f, 0)
          add(f, 1)
        }
      } else if (k.up)
        add(
          f,
          0,
          Math.min((gain * f) / k.long!, (gain * (f + 1)) / k.long!),
          Math.max((gain * f) / k.long!, (gain * (f + 1)) / k.long!),
        )
      else add(f, 0)
    }
  return out
}
export const inside = (p: Piece) =>
  cellsOf(p).every(
    (c) => c.x >= 1 && c.z >= 1 && c.x < size - 1 && c.z < size - 1 && c.lo >= 0 && c.hi <= top + 4,
  ) &&
  exitOf(p).y >= 0 &&
  exitOf(p).y <= top
export function overlap(a: Piece, b: Piece) {
  const list = cellsOf(b)
  return cellsOf(a).some((p) =>
    list.some((q) => p.x === q.x && p.z === q.z && p.lo < q.hi + 0.8 && q.lo < p.hi + 0.8),
  )
}

export type Placed = Piece & {
  kind: Kind
  ox: number // entry point
  oz: number
  oy: number
  length: number // metres along the centre line
  half: number
  flip: number
  gain: number // metres
  rail: boolean
  linked: boolean
  back: boolean // driven from exit to entry
}
export function place(p: Piece): Placed {
  const kind = kinds[p.k]
  return {
    ...p,
    kind,
    ox: world(p.x) - fx[p.d] * cell * 0.5,
    oz: world(p.z) - fz[p.d] * cell * 0.5,
    oy: p.y * rise,
    length: kind.arc
      ? (kind.arc * cell * Math.PI) / 2
      : kind.loop
        ? kind.long! * cell + 2 * Math.PI * kind.loop
        : kind.long! * cell,
    half: kind.half ?? half,
    flip: p.m ? -1 : 1,
    gain: (kind.up ?? 0) * rise * (kind.arc || !p.m ? 1 : -1),
    rail: !!kind.rail,
    linked: false,
    back: false,
  }
}
export type Spot = {
  x: number
  y: number
  z: number
  // unit vectors: driving direction, right-hand side and surface normal
  tx: number
  ty: number
  tz: number
  rx: number
  ry: number
  rz: number
  nx: number
  ny: number
  nz: number
  half: number
  hole: boolean
}
const spotOf = (): Spot => ({
  x: 0,
  y: 0,
  z: 0,
  tx: 0,
  ty: 0,
  tz: 0,
  rx: 0,
  ry: 0,
  rz: 0,
  nx: 0,
  ny: 1,
  nz: 0,
  half: 6,
  hole: false,
})
const bankAt = (k: Kind, t: number) => (k.bank ?? 0) * ease(Math.min(t, 1 - t) / 0.24)
const slack = 0.05
const lane = (p: Placed, f: number, branch: number) => {
  const k = p.kind
  if (k.split) return branch * k.split * ease(Math.min(f, k.long! * cell - f) / 30)
  if (k.side && !k.loop) return k.side * cell * ease(f / (k.long! * cell))
  return 0
}
const widthAt = (p: Placed, f: number, branch: number) => {
  const k = p.kind,
    l = k.long! * cell
  if (k.narrow) return p.half + (k.narrow - p.half) * ease(Math.min(f, l - f) / 11)
  if (k.split) return p.half + ((branch < 0 ? 3.6 : 5) - p.half) * ease(Math.min(f, l - f) / 24)
  return p.half
}
const heightAt = (p: Placed, f: number) => {
  const l = p.kind.arc ? p.length : p.kind.long! * cell
  return p.gain * ease(f / l) + (p.kind.lift ? p.kind.lift(f, l) : 0)
}
// Loop: the approach drifts sideways, then one full turn moves across to the exit lane.
const loopIn = 2.4
const loopSide = (turn: number) => loopIn + (cell - 2 * loopIn) * ease(turn)
const loopFlat = (p: Placed, f: number) => {
  const mid = (p.kind.long! * cell) / 2
  return f < mid ? loopIn * ease(f / mid) : cell - loopIn * (1 - ease((f - mid) / mid))
}
// Forward mapping. `s` runs along the piece, `q` to the right of its centre, in metres.
export function spot(p: Placed, s: number, q: number, out: Spot = spotOf(), branch = 1): Spot {
  const k = p.kind
  let f = s,
    r = 0,
    y = 0,
    tf = 1,
    tr = 0,
    ty = 0,
    rf = 0,
    rr = 1,
    ry = 0
  out.hole = false
  out.half = p.half
  if (k.arc) {
    const R = k.arc * cell,
      t = s / p.length,
      a = s / R,
      c = Math.cos(a),
      n = Math.sin(a),
      b = bankAt(k, t)
    // Mirrored curves turn left, so the inner edge changes side.
    const inner = q * p.flip
    f = (R - inner) * n
    r = R - (R - inner) * c
    y = heightAt(p, s) + (p.half - inner) * b
    const e = 0.4
    ty =
      (heightAt(p, s + e) - heightAt(p, s - e)) / (2 * e) +
      ((p.half - inner) * (bankAt(k, (s + e) / p.length) - bankAt(k, (s - e) / p.length))) / (2 * e)
    ty *= R / (R - inner)
    tf = c
    tr = n
    // Right-hand vector in local axes before mirroring.
    rf = -n * p.flip
    rr = c * p.flip
    ry = -b * p.flip
  } else if (k.loop) {
    const mid = (k.long! * cell) / 2,
      R = k.loop,
      around = 2 * Math.PI * R
    let c0: number
    const e = 0.3
    if (s > mid && s < mid + around) {
      const a = (s - mid) / R,
        turn = (s - mid) / around
      f = mid + R * Math.sin(a)
      y = R - R * Math.cos(a)
      c0 = loopSide(turn)
      tr = (loopSide(turn + e / around) - loopSide(turn - e / around)) / (2 * e)
      tf = Math.cos(a)
      ty = Math.sin(a)
    } else {
      f = s <= mid ? s : s - around
      c0 = loopFlat(p, f)
      tr = (loopFlat(p, f + e) - loopFlat(p, f - e)) / (2 * e)
    }
    r = c0 + q * p.flip
    rr = p.flip
  } else {
    const e = 0.3,
      c0 = lane(p, s, branch),
      dc = (lane(p, s + e, branch) - lane(p, s - e, branch)) / (2 * e),
      n = Math.hypot(1, dc)
    out.half = widthAt(p, s, branch)
    const inner = q * p.flip
    f = s - (inner * dc) / n
    r = c0 + inner / n
    y = heightAt(p, clamp(f, 0, p.length))
    ty = (heightAt(p, s + e) - heightAt(p, s - e)) / (2 * e)
    if (k.gap) {
      if (Math.abs(s - k.gap[0]) < e) ty = (heightAt(p, s - 0.01) - heightAt(p, s - e)) / (e - 0.01)
      if (Math.abs(s - k.gap[1]) < e) ty = (heightAt(p, s + e) - heightAt(p, s + 0.01)) / (e - 0.01)
      out.hole = s > k.gap[0] && s < k.gap[1]
    }
    tr = dc
    rf = (-dc / n) * p.flip
    rr = p.flip / n
  }
  const X = -fz[p.d] * p.flip,
    Z = fx[p.d] * p.flip // local right axis in the world
  out.x = p.ox + fx[p.d] * f + X * r
  out.z = p.oz + fz[p.d] * f + Z * r
  out.y = p.oy + y
  let l = Math.hypot(tf, tr, ty) || 1
  out.tx = (fx[p.d] * tf + X * tr) / l
  out.tz = (fz[p.d] * tf + Z * tr) / l
  out.ty = ty / l
  l = Math.hypot(rf, rr, ry) || 1
  out.rx = (fx[p.d] * rf + X * rr) / l
  out.rz = (fz[p.d] * rf + Z * rr) / l
  out.ry = ry / l
  // normal = right × forward
  out.nx = out.ry * out.tz - out.rz * out.ty
  out.ny = out.rz * out.tx - out.rx * out.tz
  out.nz = out.rx * out.ty - out.ry * out.tx
  l = Math.hypot(out.nx, out.ny, out.nz) || 1
  out.nx /= l
  out.ny /= l
  out.nz /= l
  return out
}

export type Hit = {
  ok: boolean
  piece: number // -1 for terrain
  dist: number // signed distance above the surface
  s: number
  q: number
  half: number
  hole: boolean
  nx: number
  ny: number
  nz: number
  // horizontal unit vector to the right-hand side of the road
  rx: number
  ry: number
  rz: number
  tx: number
  ty: number
  tz: number
  surface: number
  rail: boolean
  boost: boolean
}
export const hitOf = (): Hit => ({
  ok: false,
  piece: -1,
  dist: 0,
  s: 0,
  q: 0,
  half: 0,
  hole: false,
  nx: 0,
  ny: 1,
  nz: 0,
  rx: 1,
  ry: 0,
  rz: 0,
  tx: 0,
  ty: 0,
  tz: -1,
  surface: 3,
  rail: false,
  boost: false,
})
// Inverse mapping. Returns false when the point is beyond either end of the piece.
export function locate(p: Placed, x: number, y: number, z: number, o: Hit): boolean {
  const k = p.kind,
    dx = x - p.ox,
    dz = z - p.oz
  const f = dx * fx[p.d] + dz * fz[p.d],
    X = -fz[p.d] * p.flip,
    Z = fx[p.d] * p.flip,
    r = dx * X + dz * Z
  let sf: number, sr: number, h: number // gradient of the height along both local axes
  o.hole = false
  o.half = p.half
  if (k.arc) {
    const R = k.arc * cell,
      a = Math.atan2(f, R - r)
    if (a < -slack / R || a > Math.PI / 2 + slack / R) return false
    const radius = Math.hypot(f, R - r),
      inner = R - radius,
      t = clamp(a / (Math.PI / 2), 0, 1),
      s = t * p.length,
      b = bankAt(k, t)
    if (Math.abs(inner) > p.half + 3) return false
    const e = 0.4,
      along =
        ((heightAt(p, s + e) - heightAt(p, s - e)) / (2 * e) +
          ((p.half - inner) * (bankAt(k, t + e / p.length) - bankAt(k, t - e / p.length))) / (2 * e)) *
        (R / Math.max(2, radius))
    h = heightAt(p, s) + (p.half - inner) * b
    const c = Math.cos(a),
      n = Math.sin(a)
    // Unit vectors: along (c, n) and inward (-n, c) in (forward, right).
    sf = along * c + b * n
    sr = along * n - b * c
    o.s = s
    o.q = inner * p.flip
    o.tx = fx[p.d] * c + X * n
    o.tz = fz[p.d] * c + Z * n
  } else if (k.loop) {
    const l = k.long! * cell,
      mid = l / 2,
      R = k.loop
    if (f < -slack || f > l + slack) return false
    const up = y - p.oy,
      radius = Math.hypot(f - mid, up - R)
    let turn = Math.atan2(f - mid, R - up) / (2 * Math.PI)
    if (turn < 0) turn += 1
    const c0 = loopSide(turn),
      onRing = Math.abs(radius - R) < 3.2 && Math.abs(r - c0) < p.half + 1.6
    const flat = loopFlat(p, f)
    // Near the ground the approach and exit strips take over from the ring.
    const strip =
      up < 3 &&
      Math.abs(r - flat) < p.half + 1.6 &&
      !(turn > 0.02 && turn < 0.98 && Math.abs(r - c0) < Math.abs(r - flat) - 1)
    if (onRing && !(strip && (turn > 0.5 ? r > cell / 2 && f > mid : r < cell / 2 && f < mid))) {
      if (radius > R + 0.4 && up > 0.6) return false
      const a = turn * 2 * Math.PI,
        ca = Math.cos(a),
        sa = Math.sin(a)
      o.dist = R - radius
      o.nx = -fx[p.d] * sa
      o.nz = -fz[p.d] * sa
      o.ny = ca
      const e = 0.01,
        drift = (loopSide(turn + e) - loopSide(turn - e)) / (2 * e * 2 * Math.PI * R),
        n = Math.hypot(1, drift)
      o.tx = (fx[p.d] * ca + X * drift) / n
      o.tz = (fz[p.d] * ca + Z * drift) / n
      o.ty = sa / n
      o.rx = X * p.flip
      o.rz = Z * p.flip
      o.ry = 0
      o.q = (r - c0) * p.flip
      o.s = mid + turn * 2 * Math.PI * R
      return true
    }
    if (!strip) return false
    h = 0
    sf = sr = 0
    const e = 0.3,
      dc = (loopFlat(p, f + e) - loopFlat(p, f - e)) / (2 * e),
      n = Math.hypot(1, dc)
    o.q = ((r - flat) / n) * p.flip
    o.s = f < mid ? f : f + 2 * Math.PI * R
    o.tx = (fx[p.d] + X * dc) / n
    o.tz = (fz[p.d] + Z * dc) / n
  } else {
    if (f < -slack || f > p.length + slack) return false
    const g = clamp(f, 0, p.length),
      e = 0.3
    let branch = 1,
      c0 = lane(p, g, 1)
    if (k.split && r < 0) c0 = lane(p, g, (branch = -1))
    const dc = (lane(p, g + e, branch) - lane(p, g - e, branch)) / (2 * e),
      n = Math.hypot(1, dc),
      inner = (r - c0) / n
    o.half = widthAt(p, g, branch)
    if (Math.abs(inner) > o.half + 3) return false
    if (k.gap && g > k.gap[0] && g < k.gap[1]) o.hole = true
    h = heightAt(p, g)
    const lo = k.gap && g - e < k.gap[1] && g >= k.gap[1] ? g : Math.max(0, g - e),
      hi = k.gap && g + e > k.gap[0] && g <= k.gap[0] ? g : Math.min(p.length, g + e)
    sf = (heightAt(p, hi) - heightAt(p, lo)) / Math.max(0.05, hi - lo)
    sr = 0
    o.s = g
    o.q = inner * p.flip
    o.tx = (fx[p.d] + X * dc) / n
    o.tz = (fz[p.d] + Z * dc) / n
  }
  const l = 1 / Math.sqrt(1 + sf * sf + sr * sr)
  o.nx = -(fx[p.d] * sf + X * sr) * l
  o.nz = -(fz[p.d] * sf + Z * sr) * l
  o.ny = l
  o.dist = (y - p.oy - h) * l
  o.ty = 0
  o.rx = -o.tz
  o.rz = o.tx
  o.ry = 0
  // Tilt both axes into the surface.
  const a = o.tx * o.nx + o.tz * o.nz
  o.ty = -a / o.ny
  const m = 1 / Math.hypot(1, o.ty)
  o.tx *= m
  o.ty *= m
  o.tz *= m
  const b = o.rx * o.nx + o.rz * o.nz
  o.ry = -b / o.ny
  const w = 1 / Math.hypot(1, o.ry)
  o.rx *= w
  o.ry *= w
  o.rz *= w
  return true
}
