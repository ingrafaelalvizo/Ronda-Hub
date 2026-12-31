// Compiles a list of pieces into a drivable course: route, checkpoints, terrain and solid scenery.
import { clamp } from './car'
import {
  cell,
  cellsOf,
  decorKinds,
  ease,
  exitOf,
  fx,
  fz,
  grid,
  hitOf,
  inside,
  kinds,
  locate,
  maxPieces,
  overlap,
  place,
  rise,
  size,
  spot,
  themes,
  world,
  type Decor,
  type Hit,
  type Piece,
  type Placed,
  type Spot,
  type Theme,
  type TrackData,
} from './track'

export type Joint = { x: number; z: number; y: number; d: number } // next cell and direction
const jointKey = (j: Joint) => {
  // Both sides of a joint share the midpoint of the cell edge.
  const hx = 2 * j.x - fx[j.d],
    hz = 2 * j.z - fz[j.d]
  return (hx + 4) * 4096 + (hz + 4) * 16 + j.y
}
export const entryOf = (p: Piece): Joint => ({ x: p.x - fx[p.d], z: p.z - fz[p.d], y: p.y, d: (p.d + 2) % 4 })
// Position a piece so that one of its ends meets the joint.
export function attach(k: number, m: number, s: number, j: Joint, back = false): Piece {
  if (!back) return { k, x: j.x, z: j.z, y: j.y, d: j.d, m, s }
  const e = exitOf({ k, x: 0, z: 0, y: 0, d: 0, m, s }),
    d = (j.d + 2 - e.d + 8) % 4,
    q = exitOf({ k, x: 0, z: 0, y: 0, d, m, s })
  return { k, x: j.x - fx[j.d] - q.x, z: j.z - fz[j.d] - q.z, y: j.y - q.y, d, m, s }
}

export const landStep = 4
export const landSize = (size * cell) / landStep + 1
const reach = (size * cell) / 2
export const water = -2.4
type Relief = { high: number; scale: number; lift: number; seed: number }
// Post positions on a bumper piece: metres along and across.
export const bumpers = [
  [5, -4],
  [12, 4],
  [20, 0],
  [28, -4],
  [35, 4],
]
const relief: Record<Theme, Relief> = {
  meadow: { high: 9, scale: 105, lift: -0.6, seed: 3 },
  canyon: { high: 15, scale: 86, lift: 0.6, seed: 11 },
  alpine: { high: 15, scale: 120, lift: 0.4, seed: 23 },
  coast: { high: 8, scale: 92, lift: -1.6, seed: 37 },
  autumn: { high: 10, scale: 98, lift: -0.4, seed: 51 },
}
const hash = (x: number, z: number, seed: number) => {
  let h = Math.imul(x + 1013, 374761393) ^ Math.imul(z + 2027, 668265263) ^ Math.imul(seed, 1442695041)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}
export function noise(x: number, z: number, seed: number) {
  const a = Math.floor(x),
    b = Math.floor(z),
    u = ease(x - a),
    v = ease(z - b)
  return (
    (hash(a, b, seed) * (1 - u) + hash(a + 1, b, seed) * u) * (1 - v) +
    (hash(a, b + 1, seed) * (1 - u) + hash(a + 1, b + 1, seed) * u) * v
  )
}
const bases = new Map<Theme, Float32Array>()
// Rolling land that falls to the sea outside the building area.
function baseLand(theme: Theme) {
  let land = bases.get(theme)
  if (land) return land
  const o = relief[theme]
  land = new Float32Array(landSize * landSize)
  for (let j = 0; j < landSize; j++)
    for (let i = 0; i < landSize; i++) {
      const x = i * landStep - reach,
        z = j * landStep - reach
      let n =
        noise(x / o.scale, z / o.scale, o.seed) * 0.62 +
        noise(x / o.scale / 0.46, z / o.scale / 0.46, o.seed + 7) * 0.28 +
        noise(x / 17, z / 17, o.seed + 9) * 0.1
      if (theme === 'canyon')
        n = n < 0.52 ? n * 0.62 : 0.32 + ease((n - 0.52) / 0.1) * 0.55 + (n - 0.52) * 0.4
      const edge = Math.hypot(x, z) / reach + (noise(x / 60, z / 60, o.seed + 4) - 0.5) * 0.16
      const y = (n - 0.4) * o.high * 1.9 + o.lift
      land[j * landSize + i] = y + (-9 - y) * ease((edge - 0.86) / 0.16)
    }
  bases.set(theme, land)
  return land
}
export type Post = {
  x: number
  z: number
  r: number
  lo: number
  hi: number
  bounce: number
  kind: 'pillar' | 'tree' | 'decor' | 'bumper'
}
export type Tree = { x: number; y: number; z: number; size: number; turn: number; kind: number }
export type Way = Spot & { s: number; piece: number; at: number; bend: number } // sample of the route
export type Gate = {
  at: number
  x: number
  y: number
  z: number
  tx: number
  ty: number
  tz: number
  rx: number
  rz: number
  half: number
  s: number
  rush: number
} // rush: speed after a respawn
export type Issue = { text: string; x?: number; z?: number; y?: number }
export type Course = {
  data: TrackData
  pieces: Placed[]
  cells: number[][]
  land: Float32Array
  posts: Post[]
  postCells: number[][]
  trees: Tree[]
  way: Way[]
  gates: Gate[]
  length: number
  closed: boolean
  issues: Issue[]
  open: Joint[]
  low: number
}
export const wayStep = 2
// Pillars are solid only up to here below the road, so cars on a slope never catch on their own support.
export const pillarGap = 1.6
const cellIndex = (x: number, z: number) => {
  const a = grid(x),
    b = grid(z)
  return a < 0 || b < 0 || a >= size || b >= size ? -1 : b * size + a
}
export function compile(data: TrackData): Course {
  const pieces = data.pieces.map(place),
    own = pieces.length,
    twins = data.pieces.filter((p) => kinds[p.k].cross).map((p) => place({ ...p, d: (p.d + 1) % 4 }))
  // A crossing carries a second road at right angles.
  pieces.push(...twins)
  const cells = spread(pieces)
  const ends = new Map<number, { piece: number; exit: boolean }[]>()
  const join = (j: Joint, piece: number, exit: boolean) => {
    const key = jointKey(j)
    if (!ends.has(key)) ends.set(key, [])
    ends.get(key)!.push({ piece, exit })
  }
  pieces.forEach((p, i) => {
    join(entryOf(p), i, false)
    join(exitOf(p), i, true)
  })
  // Follow the road from the start line.
  const first = pieces.findIndex((p) => p.kind.start),
    route: number[] = [],
    issues: Issue[] = [],
    open: Joint[] = []
  const mark = (text: string, j?: Joint) =>
    issues.push(j ? { text, x: world(j.x), z: world(j.z), y: j.y * rise } : { text })
  let closed = false
  if (first < 0) mark('Add a start line.')
  else {
    let at = { piece: first, exit: true }
    for (let n = 0; n <= pieces.length; n++) {
      const p = pieces[at.piece]
      route.push(at.piece)
      p.linked = true
      p.back = !at.exit
      const j = at.exit ? exitOf(p) : entryOf(p),
        next = ends.get(jointKey(j))!.find((e) => e.piece !== at.piece)
      if (!next) {
        open.push(j)
        mark('The road ends here. Connect it back to the start.', j)
        break
      }
      if (next.piece === first) {
        closed = !next.exit
        if (!closed) mark('The road returns to the start backwards.', j)
        break
      }
      at = { piece: next.piece, exit: !next.exit }
    }
    if (!closed) open.push(entryOf(pieces[first]))
    let twin = own
    const loose = pieces.slice(0, own).filter((p) => !(p.linked || (p.kind.cross && pieces[twin++].linked)))
    if (loose.length) {
      mark(
        loose.length === 1 ? 'One piece is not connected.' : loose.length + ' pieces are not connected.',
        entryOf(loose[0]),
      )
      for (const p of loose)
        for (const j of [exitOf(p), entryOf(p)]) if (ends.get(jointKey(j))!.length < 2) open.push(j)
    }
  }
  // Sample the centre line, beginning at the finish stripe.
  const way: Way[] = []
  let length = 0
  for (const n of route) {
    const p = pieces[n],
      count = Math.max(2, Math.round(p.length / wayStep))
    for (let i = 0; i < count; i++) {
      const s = ((p.back ? count - i : i) / count) * p.length,
        o = spot(p, s, 0)
      if (p.back) for (const k of ['tx', 'ty', 'tz', 'rx', 'ry', 'rz'] as const) o[k] *= -1
      way.push({ ...o, s: length + (i / count) * p.length, piece: n, at: s, bend: 0 })
    }
    length += p.length
  }
  const line = 34 / wayStep
  if (closed) way.push(...way.splice(0, line))
  const base = way[0]?.s ?? 0
  for (const w of way) w.s = (w.s - base + length) % Math.max(1, length)
  for (let i = 0; i < way.length; i++) {
    const a = way[(i + way.length - 1) % way.length],
      b = way[(i + 1) % way.length]
    // Positive to the right.
    way[i].bend = Math.atan2(a.tx * b.tz - a.tz * b.tx, a.tx * b.tx + a.tz * b.tz) / (2 * wayStep)
  }
  const gates: Gate[] = []
  if (closed) {
    let last = -1e9
    for (let i = 0; i < way.length; i++) {
      const w = way[i],
        k = pieces[w.piece].kind,
        edge = i === 0 || way[i - 1].piece !== w.piece
      if (i && !edge) continue
      // Gaps and loops get a checkpoint right at their entry with the speed that clears them.
      const stunt = !!i && !!(k.gap || k.loop) && w.s > 30
      if (stunt) {
        if (gates.length > 1 && w.s - last < 50) gates.pop()
      } else if (i && (w.s - last < 75 || length - w.s < 45 || k.gap || k.loop || k.hazard || k.lift))
        continue
      last = w.s
      const rush = !stunt ? (pieces[w.piece].s === 2 ? 6 : 12) : k.loop ? 30 : k.id === 'leap' ? 39 : 28
      gates.push({
        at: i,
        x: w.x,
        y: w.y,
        z: w.z,
        tx: w.tx,
        ty: w.ty,
        tz: w.tz,
        rx: w.rx,
        rz: w.rz,
        half: w.half,
        s: w.s,
        rush,
      })
    }
  }
  const course: Course = {
    data,
    pieces,
    cells,
    way,
    gates,
    length,
    closed,
    issues,
    open,
    land: Float32Array.from(baseLand(data.theme)),
    posts: [],
    postCells: Array.from({ length: size * size }, () => []),
    trees: [],
    low: water,
  }
  if (closed && length < 260) issues.push({ text: 'The lap is very short. Add a few more pieces.' })
  sculpt(course)
  scenery(course)
  return course
}
const spread = (pieces: Placed[]) => {
  const cells: number[][] = Array.from({ length: size * size }, () => [])
  pieces.forEach((p, i) =>
    cellsOf(p).forEach(
      (c) => c.x >= 0 && c.z >= 0 && c.x < size && c.z < size && cells[c.z * size + c.x].push(i),
    ),
  )
  return cells
}
const props: Record<Theme, string[]> = {
  meadow: [
    'balloon',
    'balloon',
    'balloon',
    'windmill',
    'windmill',
    'house',
    'house',
    'grove',
    'grove',
    'duck',
  ],
  canyon: ['balloon', 'balloon', 'rocks', 'rocks', 'rocks', 'rocks', 'rocks', 'house', 'windmill'],
  alpine: ['house', 'house', 'house', 'house', 'rocks', 'rocks', 'grove', 'grove', 'balloon'],
  coast: ['tower', 'tower', 'duck', 'house', 'house', 'house', 'balloon', 'rocks', 'rocks'],
  autumn: ['house', 'house', 'house', 'windmill', 'windmill', 'balloon', 'balloon', 'grove', 'grove'],
}
// Fills the surroundings of a road: grandstands where the action is, landmarks where there is room.
export function dress(theme: Theme, list: Piece[], seed = 1): Decor[] {
  const pieces = list.map(place),
    c = { pieces, cells: spread(pieces) },
    out: Decor[] = [],
    id = (name: string) => decorKinds.findIndex((k) => k.id === name),
    half2 = size * 2
  const free = (x: number, z: number, margin: number, apart: number) =>
    x > 3 &&
    z > 3 &&
    x < half2 - 4 &&
    z < half2 - 4 &&
    clear(c, (x - size + 0.5) * 10, (z - size + 0.5) * 10, margin) &&
    out.every((o) => Math.hypot(o.x - x, o.z - z) >= apart)
  const o = spot(pieces[0], 0, 0)
  const stand = (p: Placed, s: number) => {
    spot(p, s, 0, o)
    for (const side of [1, -1])
      for (const far of [18, 23]) {
        const x = Math.floor((o.x + o.rx * side * far) / 10 + size),
          z = Math.floor((o.z + o.rz * side * far) / 10 + size)
        if (Math.abs(o.rx) + Math.abs(o.rz) > 1.2 || !free(x, z, 7.5, 2.4)) continue
        const lx = -o.rx * side,
          lz = -o.rz * side
        out.push({ k: id('stand'), x, z, r: Math.abs(lz) > Math.abs(lx) ? (lz < 0 ? 0 : 2) : lx < 0 ? 1 : 3 })
        return
      }
  }
  for (const p of pieces) if (p.kind.start) [12, 34].forEach((s) => stand(p, s))
  for (const p of pieces)
    if (out.length < 9 && (p.kind.gap || p.kind.loop || p.kind.hazard || p.kind.id === 'boost'))
      stand(p, p.length / 2)
  props[theme].forEach((name, i) => {
    for (let n = 0; n < 60; n++) {
      const x = Math.floor(hash(i, n, seed + 71) * half2),
        z = Math.floor(hash(n, i, seed + 83) * half2)
      const edge = Math.hypot(x - size, z - size) / size
      if (edge > 0.78 || !free(x, z, name === 'balloon' ? 10 : 8, 5)) continue
      out.push({ k: id(name), x, z, r: Math.floor(hash(n, i, 5) * 4) })
      break
    }
  })
  return out
}
const nearest = { d: 0, y: 0 }
// Horizontal distance from the road edge, and the road height there.
function reachOf(p: Placed, x: number, z: number) {
  const k = p.kind,
    dx = x - p.ox,
    dz = z - p.oz,
    f = dx * fx[p.d] + dz * fz[p.d],
    r = (dx * -fz[p.d] + dz * fx[p.d]) * p.flip
  const y = (s: number, q = 0) => {
    const h = p.gain * ease(s / p.length) + (k.lift ? k.lift(s, p.length) : 0)
    return p.oy + h + q
  }
  if (k.arc) {
    const R = k.arc * cell,
      a = clamp(Math.atan2(f, R - r), 0, Math.PI / 2),
      px = R * Math.sin(a),
      pr = R - R * Math.cos(a)
    nearest.d = Math.hypot(f - px, r - pr) - p.half
    nearest.y = y((a / (Math.PI / 2)) * p.length)
  } else {
    const l = k.long! * cell,
      s = clamp(f, 0, l)
    let side = 0,
      h = p.half
    if (k.side) side = k.side * cell * ease(s / l)
    if (k.split) {
      side = 0
      h = 5 + k.split * ease(Math.min(s, l - s) / 30)
    }
    if (k.loop) {
      side = cell / 2
      h = cell / 2 + p.half
    }
    nearest.d = Math.hypot(Math.max(0, Math.abs(r - side) - h), f - s) || Math.abs(r - side) - h
    nearest.y = y(s)
    if (k.gap && s > k.gap[0] - 2 && s < k.gap[1] + 2) nearest.y = p.oy
  }
  return nearest
}
// Cut the land under low roads and raise embankments up to roads slightly above it.
function sculpt(c: Course) {
  const { land } = c,
    fill = new Float32Array(land.length).fill(-1e9),
    cut = new Float32Array(land.length).fill(1e9)
  for (const p of c.pieces) {
    let x0 = 1e9,
      x1 = -1e9,
      z0 = 1e9,
      z1 = -1e9
    for (const q of cellsOf(p)) {
      x0 = Math.min(x0, q.x)
      x1 = Math.max(x1, q.x)
      z0 = Math.min(z0, q.z)
      z1 = Math.max(z1, q.z)
    }
    const margin = 6,
      at = (v: number, add: number) => clamp(Math.round((world(v) + reach + add) / landStep), 0, landSize - 1)
    for (let j = at(z0, -10 - margin * 4); j <= at(z1, 10 + margin * 4); j++)
      for (let i = at(x0, -10 - margin * 4); i <= at(x1, 10 + margin * 4); i++) {
        const { d, y } = reachOf(p, i * landStep - reach, j * landStep - reach),
          n = j * landSize + i,
          low = y - 0.3 + Math.max(0, d - 5.2) * 0.62,
          high = y - 0.3 - Math.max(0, d - 2.4) * 0.72
        if (low < cut[n]) cut[n] = low
        if (y - land[n] < 3.7 && high > fill[n]) fill[n] = high
      }
  }
  for (let n = 0; n < land.length; n++) land[n] = Math.min(Math.max(land[n], fill[n]), cut[n])
}
export function landAt(c: Course, x: number, z: number, o?: Hit) {
  const u = clamp((x + reach) / landStep, 0, landSize - 1.001),
    v = clamp((z + reach) / landStep, 0, landSize - 1.001),
    i = Math.floor(u),
    j = Math.floor(v),
    a = u - i,
    b = v - j,
    n = j * landSize + i,
    { land } = c
  // Same diagonal as the rendered mesh.
  let gx: number, gz: number, y: number
  if (a + b < 1) {
    gx = land[n + 1] - land[n]
    gz = land[n + landSize] - land[n]
    y = land[n] + gx * a + gz * b
  } else {
    gx = land[n + landSize + 1] - land[n + landSize]
    gz = land[n + landSize + 1] - land[n + 1]
    y = land[n + landSize + 1] - gx * (1 - a) - gz * (1 - b)
  }
  if (o) {
    const l = 1 / Math.hypot(gx / landStep, 1, gz / landStep)
    o.nx = (-gx / landStep) * l
    o.ny = l
    o.nz = (-gz / landStep) * l
  }
  return y
}
const trial = hitOf()
const copy = (from: Hit, to: Hit) => Object.assign(to, from)
// Closest surface below or slightly above a point. Roads win over land when both are near.
export function probe(c: Course, x: number, y: number, z: number, o: Hit, lift = 0.9): Hit {
  o.ok = true
  o.piece = -1
  o.surface = 3
  o.rail = o.boost = false
  o.dist = y - landAt(c, x, z, o)
  o.dist *= o.ny
  o.q = 0
  o.half = 1e3
  const i = cellIndex(x, z)
  if (i < 0) return o
  for (const n of c.cells[i]) {
    const p = c.pieces[n]
    if (!locate(p, x, y, z, trial) || trial.hole || Math.abs(trial.q) > trial.half) continue
    if (trial.dist > -lift && trial.dist < o.dist + 0.02) {
      copy(trial, o)
      o.ok = true
      o.piece = n
      o.surface = p.s
      o.rail = p.rail
      o.boost = !!p.kind.boost && Math.abs(Math.abs(o.q) - 3) < 1.8
    }
  }
  return o
}
// The rail that a point touches or has passed, or undefined.
export function fence(c: Course, x: number, y: number, z: number, o: Hit): number {
  const i = cellIndex(x, z)
  if (i < 0) return 0
  for (const n of c.cells[i]) {
    const p = c.pieces[n]
    if (!p.rail || !locate(p, x, y, z, o) || o.hole) continue
    const over = Math.abs(o.q) - (o.half - 0.25)
    if (over > 0 && over < 1.7 && o.dist > -0.7 && o.dist < 1.5 && !crossed(c, p, x, y, z)) return over
  }
  return 0
}
const other = hitOf()
// Rails stop where another road surface continues, for example at a joint or a merging lane.
function crossed(c: Course, self: Placed, x: number, y: number, z: number) {
  const i = cellIndex(x, z)
  for (const n of c.cells[i]) {
    const p = c.pieces[n]
    if (
      p !== self &&
      locate(p, x, y, z, other) &&
      !other.hole &&
      Math.abs(other.q) < other.half - 0.3 &&
      Math.abs(other.dist) < 1
    )
      return true
  }
  return false
}
function scenery(c: Course) {
  const { posts, trees, data } = c,
    seed = relief[data.theme].seed
  const add = (p: Post) => {
    const x0 = grid(p.x - p.r - 1.2),
      x1 = grid(p.x + p.r + 1.2),
      z0 = grid(p.z - p.r - 1.2),
      z1 = grid(p.z + p.r + 1.2)
    for (let x = x0; x <= x1; x++)
      for (let z = z0; z <= z1; z++)
        if (x >= 0 && z >= 0 && x < size && z < size) c.postCells[z * size + x].push(posts.length)
    posts.push(p)
  }
  // Raised roads receive rails and pillars.
  const o = spot(c.pieces[0] ?? place({ k: 1, x: 5, z: 5, y: 0, d: 0, m: 0, s: 0 }), 0, 0)
  c.pieces.forEach((p, n) => {
    let gap = 0
    const count = Math.max(1, Math.round(p.length / 20))
    for (let i = 0; i <= count * 2; i++) {
      const s = (p.length * i) / count / 2
      if (p.kind.loop && s > 28 && s < p.length - 28) continue
      spot(p, s, 0, o)
      gap = Math.max(gap, o.y - landAt(c, o.x, o.z))
      // One pillar per cell, away from joints so neighbours never double them.
      if (i % 2 === 0 || o.hole || p.kind.split) continue
      const ground = landAt(c, o.x, o.z)
      if (o.y - ground < 1.6) continue
      const blocked = c.pieces.some(
        (q, m) =>
          m !== n && Math.abs(q.ox - o.x) < 90 && Math.abs(q.oz - o.z) < 90 && under(q, o.x, o.y - 2.5, o.z),
      )
      if (!blocked)
        add({
          x: o.x,
          z: o.z,
          r: 0.85,
          lo: ground - 1,
          hi: o.y - 0.5 - pillarGap,
          bounce: 0.25,
          kind: 'pillar',
        })
    }
    if (gap > 1.3 && !p.kind.cross) p.rail = true
  })
  for (const p of c.pieces)
    if (p.kind.hazard === 'bumper')
      for (const [s, q] of bumpers) {
        spot(p, s, q, o)
        add({ x: o.x, z: o.z, r: 0.75, lo: o.y - 0.5, hi: o.y + 1.5, bounce: 1.15, kind: 'bumper' })
      }
  for (const d of data.decor) {
    const k = decorKinds[d.k],
      x = (d.x - size + 0.5) * (cell / 2),
      z = (d.z - size + 0.5) * (cell / 2)
    if (k.r) add({ x, z, r: k.r, lo: -10, hi: landAt(c, x, z) + 6, bounce: 0.2, kind: 'decor' })
  }
  // Woods gather in clumps, away from the road and the water.
  const many = { meadow: 620, canyon: 260, alpine: 680, coast: 420, autumn: 720 }[data.theme]
  for (let i = 0; i < 2600 && trees.length < many; i++) {
    const x = (hash(i, 1, seed) - 0.5) * reach * 1.86,
      z = (hash(i, 2, seed) - 0.5) * reach * 1.86
    if (noise(x / 46, z / 46, seed + 2) + hash(i, 3, seed) * 0.3 < 0.62) continue
    const y = landAt(c, x, z)
    if (y < water + 1.1) continue
    if (!clear(c, x, z, 4.4)) continue
    if (data.decor.some((d) => Math.hypot((d.x - size + 0.5) * 10 - x, (d.z - size + 0.5) * 10 - z) < 12))
      continue
    const scale = 0.8 + hash(i, 4, seed) * 0.65
    trees.push({
      x,
      y,
      z,
      size: scale,
      turn: hash(i, 5, seed) * 6.28,
      kind: Math.floor(hash(i, 6, seed) * 3),
    })
    add({ x, z, r: 0.42 * scale, lo: y - 1, hi: y + 4, bounce: 0.15, kind: 'tree' })
  }
}
// Distance to every road piece near a point.
export function clear(c: Pick<Course, 'cells' | 'pieces'>, x: number, z: number, margin: number) {
  const a = grid(x),
    b = grid(z)
  for (let i = a - 1; i <= a + 1; i++)
    for (let j = b - 1; j <= b + 1; j++) {
      if (i < 0 || j < 0 || i >= size || j >= size) continue
      for (const n of c.cells[j * size + i]) if (reachOf(c.pieces[n], x, z).d < margin) return false
    }
  return true
}
function under(p: Placed, x: number, y: number, z: number) {
  const r = reachOf(p, x, z)
  return r.d < 1.6 && r.y < y + 0.5
}
export function validData(raw: unknown, strict = true): TrackData | undefined {
  if (!raw || typeof raw !== 'object') return
  const d = raw as Record<string, unknown>
  if (!Array.isArray(d.pieces) || d.pieces.length > maxPieces) return
  const int = (v: unknown, lo: number, hi: number) =>
    typeof v === 'number' && Number.isInteger(v) && v >= lo && v <= hi
  const pieces: Piece[] = []
  for (const q of d.pieces as Record<string, unknown>[]) {
    const p = validPiece(q)
    if (
      p &&
      !pieces.some((o) => overlap(o, p)) &&
      !(kinds[p.k].start && pieces.some((o) => kinds[o.k].start))
    )
      pieces.push(p)
    else if (strict) return
  }
  const decor = (Array.isArray(d.decor) ? d.decor : [])
    .slice(0, 60)
    .filter(
      (q) =>
        q &&
        int(q.k, 0, decorKinds.length - 1) &&
        int(q.x, 0, size * 2 - 1) &&
        int(q.z, 0, size * 2 - 1) &&
        int(q.r, 0, 3),
    )
    .map(({ k, x, z, r }) => ({ k, x, z, r }))
  return {
    v: 1,
    id: typeof d.id === 'string' ? d.id.slice(0, 24) : 'custom',
    name:
      (typeof d.name === 'string'
        ? d.name
            .replace(/[\p{Cc}\p{Cf}]/gu, '')
            .trim()
            .slice(0, 24)
        : '') || 'New track',
    theme: themes.find((t) => t === d.theme) ?? 'meadow',
    pieces,
    decor,
  }
}
export function validPiece(q: Record<string, unknown> | undefined): Piece | undefined {
  const int = (v: unknown, lo: number, hi: number) =>
    typeof v === 'number' && Number.isInteger(v) && v >= lo && v <= hi
  if (
    !q ||
    typeof q !== 'object' ||
    !int(q.k, 0, kinds.length - 1) ||
    !int(q.x, 0, size - 1) ||
    !int(q.z, 0, size - 1) ||
    !int(q.y, 0, 8) ||
    !int(q.d, 0, 3) ||
    !int(q.m, 0, 1) ||
    !int(q.s, 0, 2)
  )
    return
  const { k, x, z, y, d, m, s } = q as unknown as Piece,
    p: Piece = { k, x, z, y, d, m, s }
  if (typeof q.by === 'string') p.by = q.by.slice(0, 64)
  return inside(p) ? p : undefined
}
