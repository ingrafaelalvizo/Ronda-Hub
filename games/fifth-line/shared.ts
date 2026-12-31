/** Coordinates in metres. Player origin is at the feet. Y up, yaw 0 north (-Z). */
export type Vec = { x: number; y: number; z: number }
export const v = (x = 0, y = 0, z = 0): Vec => ({ x, y, z })
export const sub = (a: Vec, b: Vec) => v(a.x - b.x, a.y - b.y, a.z - b.z)
export const len = (a: Vec) => Math.hypot(a.x, a.y, a.z)
export const dot = (a: Vec, b: Vec) => a.x * b.x + a.y * b.y + a.z * b.z
export const add = (a: Vec, b: Vec, s = 1) => v(a.x + b.x * s, a.y + b.y * s, a.z + b.z * s)
export const scale = (a: Vec, s: number) => v(a.x * s, a.y * s, a.z * s)
export const unit = (a: Vec) => scale(a, 1 / (len(a) || 1))
export const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x))
export const direction = (yaw: number, pitch: number) =>
  v(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch))
export const LIMIT = {
  gravity: 24,
  speed: 7.4,
  accel: 72,
  air: 14,
  jump: 10.2,
  rope: 84,
  boost: 3.1,
  max: 32,
  edge: 164,
  turn: Math.PI * 6,
}
export const FRAME = 1 / 30 // 30 input frames per second, two physics substeps each
export const GUNS = [
  { name: 'Sirocco', kick: 360, cycle: 560, zoom: 0.33, reload: 1800 },
  { name: 'Spark', kick: 180, cycle: 280, zoom: 0.68, reload: 1300 },
]
export const K = {
  fwd: 1,
  back: 2,
  left: 4,
  right: 8,
  jump: 16,
  slide: 32,
  rope: 64,
  shot: 128,
  reload: 256,
  change: 512,
  cock: 1024,
  second: 2048,
  thrust: 4096,
  race: 8192,
  free: 16384,
  aim: 32768,
  dash: 65536,
  drill: 131072,
  duel: 262144,
  manual: 524288,
}
export type Input = { seq: number; life: number; keys: number; yaw: number; pitch: number; time: number }
export type Arena = 'patio' | 'puentes' | 'luna'
export const arenas = { patio: 'Courtyard', puentes: 'The Bridges', luna: 'Moonlit bazaar' }
export const arenaName = (name: unknown): Arena => (name === 'puentes' || name === 'luna' ? name : 'patio')
export const pilots = ['Brass', 'Marlin', 'Vega']
export const pilotId = (i: number) => 'pilot-' + i
export const medal = (ms: number) => (ms <= 12000 ? 'Gold' : ms <= 21000 ? 'Silver' : 'Bronze')
export const drillMedal = (hits: number) =>
  hits >= 8 ? 'Gold' : hits >= 5 ? 'Silver' : hits >= 2 ? 'Bronze' : 'Keep practising'
export type Mode = 'practice' | 'ffa' | 'teams'
export type Block = Vec & {
  kind: 'tower' | 'paving' | 'bridge' | 'awning' | 'mast' | 'beam'
  w: number
  h: number
  d: number
  paint: number
}
export type MapData = { name: Arena; solids: Block[]; spawn: Vec[]; rails: Vec[] }
export function mapData(name: Arena): MapData {
  const solids: Block[] = [],
    spawn: Vec[] = []
  const block = (
    kind: Block['kind'],
    x: number,
    top: number,
    z: number,
    w: number,
    h: number,
    d: number,
    paint = 0,
  ) => solids.push({ kind, x, y: top - h / 2, z, w, h, d, paint })
  const patio = name === 'patio'
  // Low recovery alleys and central courtyard, or suspended thoroughfares.
  if (patio) block('paving', 0, 0, 0, LIMIT.edge * 2, 4, LIMIT.edge * 2)
  for (let i = 0; i < 4; i++) {
    const quarter = (x: number, y: number, z: number) =>
      [v(x, y, z), v(z, y, -x), v(-x, y, -z), v(-z, y, x)][i]
    const put = (
      kind: Block['kind'],
      x: number,
      top: number,
      z: number,
      w: number,
      h: number,
      d: number,
      paint = 0,
    ) => {
      const c = quarter(x, top, z)
      block(kind, c.x, top, c.z, i % 2 ? d : w, h, i % 2 ? w : d, paint)
    }
    put('tower', -25, 6, 25, 14, 20, 14, i)
    put('tower', -19, 12, 29, 5, 12, 5, (i + 2) % 4)
    put('tower', 0, 6, 26, 36, 20, 12, i + 1)
    put('tower', 14, 9, 27, 7, 8, 10, (i + 3) % 4)
    put('tower', -10, patio ? 8 : 12, 13, 7, 19, 8, i)
    put('awning', 10, 4, 18, 9, 0.32, 4, i)
    put('tower', 3, 2, 16, 5, 16, 5, i + 2)
    put('mast', -6, 18, 20.8, 1, 13, 1, i)
    put('beam', -6, 18.5, 17, 1.2, 1, 10, i)
    if (!patio) {
      put('bridge', 2, 6, 14, 4, 0.7, 12, i)
      put('bridge', 0, 6, 7, 18, 0.7, 4, i)
      put('bridge', 12, 3, 1, 16, 0.7, 4, i)
    }
    // Outer district. A low wind corridor separates the original courtyard from
    // the skyline. Towers alternate sides and heights between the two circuits.
    const roof = patio ? [17, 13, 21, 10][i] : [13, 22, 12, 20][i]
    const spire = patio ? [27, 32, 22, 35][i] : [40, 26, 35, 25][i]
    put('tower', -40, roof, 25, 12, roof + 14, 14, (i + 3) % 5)
    put('tower', -40, roof + 4, 29, 8, 6, 6, (i + 1) % 5)
    put('tower', -43, 7, 43, 22, 21, 18, i + 2)
    put('tower', -48, 16, 45, 10, 10, 11, i)
    put('tower', -23, 11, 44, 14, 25, 17, i + 4)
    put('tower', -14, 5, 39, 4, 19, 7, i)
    put('tower', -16, 15, 56, 8, 29, 13, i + 2)
    put('tower', -1, spire, 54, 13, spire + 14, 17, i)
    put('tower', -1, spire + 4, 57, 9, 5, 9, i + 1)
    put('tower', 14, roof + 1, 48, 13, roof + 15, 15, i + 3)
    put('tower', 17, roof + 7, 50, 6, 7, 8, i)
    put('tower', 28, 7, 55, 12, 21, 12, i + 1)
    put('tower', 42, 12, 58, 15, 26, 10, i + 2)
    put('bridge', -28, 11, 34, 4, 0.7, 6, i)
    put('bridge', -1, 6, 39, 5, 0.8, 14, i)
    put('bridge', -36, 7, 49, 15, 0.8, 4, i)
    put('awning', 27, 5, 39, 9, 0.34, 4, i)
    put('awning', -13, 8, 46, 6, 0.34, 7, i)
    put('mast', -23, 27, 43, 1, 16, 1, i)
    put('beam', -23, 27, 39, 1.2, 1, 10, i)
    // Bell gantries and high cable traverses in the outer circuit.
    put('mast', -47, 31, 45, 1, 15, 1, i)
    put('beam', -43, 31.5, 45, 11, 1, 1.2, i)
    if (name === 'luna') {
      put('tower', 31, 23, 38, 7, 37, 6, i)
      put('bridge', 19, 23, 38, 18, 0.8, 3, i)
      put('awning', 37, 12, 34, 7, 0.35, 5, i)
      put('mast', 31, 39, 38, 1, 16, 1, i)
      put('beam', 31, 39.5, 34, 1.2, 1, 11, i)
    }
    if (!patio) {
      put('bridge', -27, 19, 50, 30, 0.8, 3, i)
      put('bridge', -53, 15, 34, 3, 0.8, 20, i)
      put('bridge', 24, 4, 41, 8, 0.8, 20, i)
    } else {
      put('tower', -38, 3, 8, 6, 6, 8, i)
      put('tower', 3, 3, 43, 5, 6, 4, i)
    }
    // The outer viaduct connects the four station roofs. Its two tiers let
    // players flank under a cable duel or spring up to the corner cranes.
    const corner = name === 'luna' ? 29 : patio ? 18 : 23
    put('tower', -75, corner, 75, 20, corner + 14, 20, i + 3)
    put('tower', -78, corner + 6, 79, 8, 6, 8, i + 1)
    put('mast', -69, corner + 17, 72, 1, 17, 1, i)
    put('beam', -65, corner + 17.5, 72, 12, 1, 1.2, i)
    put('tower', -35, 6, 76, 18, 20, 14, i)
    put('tower', -41, 10, 78, 5, 5, 6, i + 4)
    put('tower', -4, 12, 80, 20, 26, 16, i + 2)
    put('tower', 38, 18, 74, 18, 32, 14, i + 1)
    put('tower', 41, 23, 77, 6, 6, 5, i + 4)
    put('bridge', -54.5, 6, 75, 21, 0.8, 4, i)
    put('bridge', -20, 6, 76, 12, 0.8, 4, i)
    put('bridge', 17.5, 12, 76, 23, 0.8, 4, i)
    put('bridge', 56, 18, 74, 18, 0.8, 4, i)
    put('bridge', -35, 6, 60.5, 5, 0.7, 17, i)
    put('awning', -16, 10, 68, 9, 0.34, 5, i)
    put('awning', 21, 9, 67, 10, 0.34, 4, i + 1)
    put('mast', -7, 39, 80, 1, 27, 1, i)
    put('beam', -7, 39.5, 76, 1.2, 1, 12, i)
    if (name === 'puentes') {
      put('bridge', 36, 12, 65, 4, 0.8, 8, i)
      put('bridge', -56, 15, 58, 4, 0.8, 34, i)
    } else if (name === 'luna') {
      put('bridge', -54.5, 29, 80, 21, 0.75, 3, i)
      put('awning', 56, 15, 66, 8, 0.34, 4, i)
    } else {
      put('tower', 12, 3, 63, 9, 6, 6, i)
      put('awning', -53, 3, 62, 10, 0.34, 5, i)
    }
    // The elevated lighthouse walk. Two staggered tiers and low recovery
    // platforms let a missed swing turn into a new approach to the viaduct.
    const lighthouse = patio ? 30 : name === 'luna' ? 40 : 36
    put('bridge', -35, 6, 94, 6, 0.8, 22, i)
    put('bridge', 38, 18, 94, 5, 0.8, 26, i)
    put('awning', 0, 4, 97, 17, 0.4, 6, i)
    put('tower', -35, 6, 114, 22, 20, 18, i)
    put('tower', -42, 15, 116, 7, 9, 8, i + 2)
    put('tower', 38, 18, 114, 21, 32, 16, i + 3)
    put('tower', 43, 27, 118, 8, 9, 8, i)
    put('tower', 0, lighthouse, 123, 21, lighthouse + 14, 19, i + 3)
    put('tower', 0, lighthouse + 6, 126, 10, 6, 10, i + 2)
    put('mast', 0, lighthouse + 18, 124, 1.6, 12, 1.6, i)
    put('beam', 0, lighthouse + 18, 116, 1.2, 1, 18, i)
    put('bridge', -18, 6, 118, 16, 0.8, 5, i)
    put('bridge', 20, 18, 118, 19, 0.8, 5, i)
    put('mast', -32, 32, 112, 1, 26, 1, i)
    put('beam', -32, 32, 103, 1.2, 1, 19, i)
    put('tower', -74, corner, 112, 20, corner + 14, 20, i + 3)
    put('bridge', -74, corner, 94, 6, 0.8, 18, i)
    put('bridge', -55, 6, 114, 18, 0.8, 6, i)
    put('tower', 76, 10, 114, 18, 24, 18, i + 1)
    put('bridge', 58, 10, 114, 19, 0.8, 6, i)
    put('awning', 75, 8, 96, 11, 0.4, 6, i)
    put('tower', -115, 12, 113, 20, 26, 22, i)
    put('tower', -119, 24, 117, 8, 12, 8, i + 1)
    put('mast', -111, 43, 112, 1.5, 31, 1.5, i)
    put('beam', -108, 43, 112, 16, 1, 1.3, i)
    put('bridge', -94, 12, 113, 22, 0.8, 6, i)
    put('bridge', -113, 10, 95, 6, 0.8, 22, i)
    put('tower', -132, 6, 138, 27, 20, 18, i + 2)
    put('bridge', -118, 6, 127, 7, 0.8, 8, i)
    put('tower', -77, 13, 145, 22, 27, 18, i + 4)
    put('tower', -14, 9, 145, 28, 23, 17, i + 1)
    put('tower', 47, 16, 144, 23, 30, 18, i + 2)
    put('tower', 110, 11, 144, 18, 25, 17, i + 3)
    for (const x of [-105, -47, 18, 78]) {
      put('bridge', x, 6, 143, 42, 0.8, 5, i)
      put('awning', x, 4, 131, 8, 0.35, 6, i)
    }
    put('mast', 50, 40, 144, 1.4, 24, 1.4, i)
    put('beam', 50, 40, 138, 1.3, 1, 14, i)
    if (!patio) put('bridge', 38, 16, 129, 5, 0.8, 15, i)
    if (name === 'luna') put('bridge', -12, 9, 135, 4, 0.7, 9, i)
    spawn.push(quarter(0, 6, 23), quarter(-25, 6, 25))
  }
  const rails = patio
    ? [v(0, 0, 0), v(0, 0, 7), v(-5, 6, -24), v(13, 8, 10)]
    : [v(0, 6, 7), v(0, 6, -7), v(-5, 6, -24), v(12, 3, 1)]
  spawn.push(v(-35, 6, 73), v(73, 6, 35), v(35, 6, -73), v(-73, 6, -35))
  spawn.push(v(-35, 6, 111), v(111, 6, 35), v(35, 6, -111), v(-111, 6, -35))
  rails.push(v(-9.8, patio ? 8 : 12, 13), v(6.8, 6, -22), v(-2, 12, 74), v(8, 6, 0))
  return { name, solids, spawn, rails }
}
/** Slab test, including rays parallel to a plane. */
export function boxRay(p: Vec, n: Vec, b: Vec, w: number, h: number, d: number) {
  let t = 0,
    end = Infinity
  function axis(origin: number, speed: number, half: number) {
    if (Math.abs(speed) < 1e-7) return Math.abs(origin) <= half
    const a = (-half - origin) / speed,
      z = (half - origin) / speed
    t = Math.max(t, Math.min(a, z))
    end = Math.min(end, Math.max(a, z))
    return end >= t
  }
  return axis(p.x - b.x, n.x, w / 2) && axis(p.y - b.y, n.y, h / 2) && axis(p.z - b.z, n.z, d / 2)
    ? t
    : Infinity
}
export function surface(map: MapData, p: Vec, n: Vec) {
  let t = Infinity
  // Slab distances share the same direction for the entire skyline.
  const ix = 1 / (n.x || 1e-15),
    iy = 1 / (n.y || 1e-15),
    iz = 1 / (n.z || 1e-15)
  for (const b of map.solids) {
    const x = (b.x - p.x) * ix,
      wx = b.w * 0.5 * Math.abs(ix)
    if (x + wx < 0 || x - wx > t) continue
    const z = (b.z - p.z) * iz,
      wz = b.d * 0.5 * Math.abs(iz)
    const near = Math.max(0, x - wx, z - wz),
      far = Math.min(x + wx, z + wz)
    if (near > far || near >= t) continue
    const y = (b.y - p.y) * iy,
      wy = b.h * 0.5 * Math.abs(iy)
    const hit = Math.max(near, y - wy)
    if (hit <= Math.min(far, y + wy) && hit < t) t = hit
  }
  return t
}
export type Pose = {
  p: Vec
  vel: Vec
  yaw: number
  pitch: number
  grounded: boolean
  sliding: boolean
  anchor: Vec | null
  length: number
  anchor2: Vec | null
  tail: Vec | null
  tail2: Vec | null
  length2: number
  charge: number
  boosting: boolean
  throttle: number
  run: number
  runTime: number
  floorTime: number
  pad: number
  airtime: number
  spin: number
  wall: number
  release: number
  roll: number
  dash: number
  wrap: number
  jumpBuffer: number
  cast: number
  cast2: number
  last: number
}
export function spawnPose(p: Vec): Pose {
  return {
    p: { ...p },
    vel: v(),
    yaw: Math.atan2(p.x, p.z),
    pitch: -0.2,
    grounded: true,
    sliding: false,
    anchor: null,
    length: 0,
    anchor2: null,
    tail: null,
    tail2: null,
    length2: 0,
    charge: 1,
    boosting: false,
    throttle: 0,
    run: 0,
    runTime: 0,
    floorTime: 0,
    pad: 10,
    airtime: 0,
    spin: 0,
    wall: 10,
    release: 10,
    roll: 10,
    dash: 10,
    wrap: 10,
    jumpBuffer: 0,
    cast: 0,
    cast2: 0,
    last: 0,
  }
}
export const eye = (a: Pick<Pose, 'p' | 'sliding'>) => add(a.p, v(0, a.sliding ? 1 : 1.62))
// Trace the reticle first. When it points to open sky, fan out to nearby
// rooftops. An independent second cast searches to the other side first.
export const hook = (map: MapData, a: Pose, secondary = false) => {
  const start = eye(a),
    other = secondary ? a.anchor : a.anchor2
  const direct = direction(a.yaw, a.pitch)
  const t = surface(map, start, direct)
  function point(n: Vec, d: number) {
    if (d > LIMIT.rope || d < 1.4) return null
    const p = add(start, n, d)
    return other && len(sub(p, other)) < 2.3 ? null : p
  }
  const aim = point(direct, t)
  if (aim) return { t, point: aim }
  const sign = secondary ? -1 : 1
  for (const [side, up] of [
    [0.19, 0.09],
    [0.34, 0.2],
    [0, 0.15],
    [0, -0.16],
    [-0.19, 0.1],
    [-0.36, 0.28],
    [0, -0.34],
    // Fine, low-angle casts catch narrow gantries between the wider rays.
    [0.064, 0.028],
    [-0.064, 0.028],
    [0, -0.07],
  ]) {
    const n = direction(a.yaw + sign * side, clamp(a.pitch + up, -1.52, 1.52))
    const d = surface(map, start, n),
      candidate = point(n, d)
    if (candidate) return { t: d, point: candidate }
  }
  return { t, point: aim }
}
export const wired = (a: Pose) => !!(a.anchor || a.anchor2)
function sideCollision(map: MapData, a: Pose, axis: 'x' | 'z', offset: number) {
  const p = a.p
  if (!offset) return 0
  const cross = axis === 'x' ? 'z' : 'x'
  const sign = Math.sign(offset)
  const from = p[axis]
  let to = clamp(from + offset, -LIMIT.edge + 0.35, LIMIT.edge - 0.35)
  // Only a face actually crossed by this substep can block that axis.
  // Selecting the first overlapping box used to eject a sliding player
  // through an entire adjacent roof when their standing height returned.
  for (const b of map.solids) {
    if (p.y >= b.y + b.h / 2 - 0.0001 || p.y + (a.sliding ? 1.25 : 1.9) <= b.y - b.h / 2 + 0.0001) continue
    if (Math.abs(p[cross] - b[cross]) >= (cross === 'x' ? b.w : b.d) / 2 + 0.3499) continue
    const face = b[axis] - sign * ((axis === 'x' ? b.w : b.d) / 2 + 0.35)
    if ((face - from) * sign >= -0.0001 && (to - face) * sign > 0) to = face
  }
  p[axis] = to
  if (to === from + offset) return 0
  a.vel[axis] = 0
  return -sign
}
function clearLine(map: MapData, from: Vec, to: Vec) {
  const d = sub(to, from)
  return surface(map, from, unit(d)) >= len(d) - 0.045
}
// A single corner can redirect each cable. Find the shortest visible edge
// on the obstructing solid and subtract the fixed segment from the spool.
function bend(map: MapData, from: Vec, to: Vec, hit: Vec) {
  const axes = ['x', 'y', 'z'] as const
  const block = map.solids.find(
    (b) =>
      Math.abs(hit.x - b.x) <= b.w / 2 + 0.001 &&
      Math.abs(hit.y - b.y) <= b.h / 2 + 0.001 &&
      Math.abs(hit.z - b.z) <= b.d / 2 + 0.001,
  )
  if (!block) return null
  const half = v(block.w / 2 + 0.035, block.h / 2 + 0.035, block.d / 2 + 0.035)
  let best: Vec | null = null,
    cost = LIMIT.rope + 2
  for (let i = 0; i < 3; i++) {
    const axis = axes[i],
      u = axes[(i + 1) % 3],
      w = axes[(i + 2) % 3]
    for (const su of [-1, 1])
      for (const sw of [-1, 1]) {
        const p = v()
        p[u] = block[u] + su * half[u]
        p[w] = block[w] + sw * half[w]
        const a = Math.hypot(from[u] - p[u], from[w] - p[w])
        const b = Math.hypot(to[u] - p[u], to[w] - p[w])
        p[axis] = clamp(
          from[axis] + ((to[axis] - from[axis]) * a) / Math.max(a + b, 0.001),
          block[axis] - half[axis],
          block[axis] + half[axis],
        )
        const path = len(sub(p, from)) + len(sub(p, to))
        if (path < cost && clearLine(map, from, p) && clearLine(map, p, to)) {
          best = p
          cost = path
        }
      }
  }
  return best
}
function swing(a: Pose, map: MapData, secondary: boolean) {
  const socket = secondary ? 'anchor2' : 'anchor',
    tail = secondary ? 'tail2' : 'tail',
    length = secondary ? 'length2' : 'length'
  let anchor = a[socket]
  if (!anchor) {
    a[tail] = null
    return
  }
  const origin = eye(a),
    end = a[tail]
  if (end && clearLine(map, origin, end)) {
    a[length] += len(sub(end, anchor))
    anchor = a[socket] = end
    a[tail] = null
    a.wrap = 0
  }
  const delta = sub(anchor, origin),
    distance = len(delta),
    radial = unit(delta)
  if (distance < 1.35 || distance > LIMIT.rope + 2) {
    a[tail] = null
    a[socket] = null
    return
  }
  const obstacle = surface(map, origin, radial)
  if (obstacle < distance - 0.13) {
    const pivot = !a[tail] ? bend(map, origin, anchor, add(origin, radial, obstacle)) : null
    if (pivot) {
      a[tail] = anchor
      a[socket] = pivot
      a[length] = Math.max(1.6, a[length] - len(sub(anchor, pivot)))
      a.wrap = 0
    } else {
      a[socket] = null
      a[tail] = null
    }
    return
  }
  // The spool has a fixed length. Cancel outward motion only at full reach.
  // Steering and gravity build tangential speed without a powered winch.
  const stretch = distance - a[length]
  if (stretch >= 0) a.vel = add(a.vel, radial, Math.max(0, Math.min(stretch * 18, 4) - dot(a.vel, radial)))
}
function substep(map: MapData, a: Pose, keys: number, dt: number) {
  const pressed = keys & ~a.last
  a.last = keys
  a.release += dt
  a.roll += dt
  a.dash += dt
  a.wrap += dt
  a.wall += dt
  a.pad += dt
  a.floorTime = a.grounded ? 0 : a.floorTime + dt
  const f = direction(a.yaw, 0),
    r = v(-f.z, 0, f.x)
  const forward = Number(!!(keys & K.fwd)) - Number(!!(keys & K.back))
  const side = Number(!!(keys & K.right)) - Number(!!(keys & K.left))
  const wish = unit(add(scale(f, forward), r, side))
  const speed = Math.hypot(a.vel.x, a.vel.z)
  const tethered = wired(a)
  // A press just before a roof comes into view can still catch it. Only
  // retry an initial miss, so a cable that breaks never re-hooks on its own.
  for (const secondary of [false, true]) {
    const bit = secondary ? K.second : K.rope
    const socket = secondary ? 'anchor2' : 'anchor'
    const cast = secondary ? 'cast2' : 'cast'
    const length = secondary ? 'length2' : 'length'
    if (!(keys & bit)) {
      a[socket] = null
      a[cast] = 0
    } else if (!a[socket] && (pressed & bit || a[cast] > 0)) {
      if (pressed & bit) a[cast] = 0.135
      const point = hook(map, a, secondary).point
      if (point) {
        a[socket] = point
        a[length] = len(sub(point, eye(a)))
        a[cast] = 0
      } else a[cast] = Math.max(0, a[cast] - dt)
    }
  }
  if (wired(a) && !tethered) {
    if (a.grounded) a.vel.y = LIMIT.jump
  }
  if (!wired(a) && tethered) {
    a.release = 0
    a.vel = add(a.vel, unit(a.vel), LIMIT.boost + (a.wrap < 0.75 ? 5 : 0))
    a.vel.y += 1.4
  }
  if (pressed & K.dash && !a.grounded && a.charge >= 0.25 && a.dash > 0.52) {
    a.vel = add(a.vel, side || forward ? wish : direction(a.yaw, a.pitch), 16)
    a.vel.y = Math.max(2, a.vel.y)
    a.dash = 0
    a.charge -= 0.25
    a.throttle = 0.54
  }
  const boostHeld = !!(keys & K.thrust) && (wired(a) || !a.grounded)
  const active = boostHeld && a.charge > (a.boosting ? 0.0001 : 0.085)
  if (active) {
    const thrustDir = unit(add(direction(a.yaw, Math.max(a.pitch, -0.65)), v(0, 0.27)))
    if (!a.boosting) {
      a.vel = add(a.vel, thrustDir, 6)
      a.charge -= 0.075
    }
    a.vel = add(a.vel, thrustDir, dt * 29)
    a.charge = Math.max(0, a.charge - dt * 0.49)
    a.throttle = 0.54
  } else {
    a.throttle = Math.max(0, a.throttle - dt)
    if (!a.throttle && !boostHeld) a.charge = Math.min(1, a.charge + dt * (a.grounded ? 0.58 : 0.24))
  }
  a.boosting = active
  const priorSlide = a.sliding
  const blocked =
    priorSlide &&
    map.solids.some(
      (b) =>
        Math.abs(a.p.x - b.x) < b.w / 2 + 0.3499 &&
        Math.abs(a.p.z - b.z) < b.d / 2 + 0.3499 &&
        a.p.y + 1.9 > b.y - b.h / 2 + 0.0001 &&
        a.p.y < b.y + b.h / 2 - 0.0001,
    )
  a.sliding = blocked || (!!(keys & K.slide) && a.grounded && !wired(a))
  if (a.sliding && !priorSlide && speed > 5) a.vel = add(a.vel, unit(a.vel), 4.5)
  if (a.grounded && !a.sliding && !wired(a)) {
    const accel = (dt * LIMIT.accel) / 9
    a.vel.x += (wish.x * LIMIT.speed - a.vel.x) * accel
    a.vel.z += (wish.z * LIMIT.speed - a.vel.z) * accel
  } else {
    if (a.sliding) {
      a.vel.x *= 0.988
      a.vel.z *= 0.988
    }
    const steering = wired(a) ? 2.15 : a.sliding ? 0.6 : 1
    const steer = wired(a) && forward < 0 ? scale(r, side) : wish
    const gain = Math.min(LIMIT.air * dt * steering, Math.max(0, LIMIT.speed * steering - dot(a.vel, steer)))
    a.vel = add(a.vel, steer, gain)
  }
  a.vel.y -= LIMIT.gravity * dt
  swing(a, map, false)
  swing(a, map, true)
  if (len(a.vel) > LIMIT.max) a.vel = scale(unit(a.vel), LIMIT.max)
  const wx = sideCollision(map, a, 'x', a.vel.x * dt),
    wz = sideCollision(map, a, 'z', a.vel.z * dt)
  const normal = unit(v(wx, 0, wz))
  const parallel = dot(normal, r)
  const canRun =
    !a.grounded &&
    (wx || wz) &&
    a.wall > 0.18 &&
    a.runTime < 1.15 &&
    speed > 5 &&
    forward > 0 &&
    Math.abs(parallel) > 0.45
  a.run = canRun ? Math.sign(-parallel) : 0
  if (a.run) {
    a.runTime += dt
    a.vel.y = Math.max(-1.4, a.vel.y + 0.2)
    a.vel = add(a.vel, normal, -0.55)
    const tangent = unit(add(f, normal, -dot(f, normal)))
    a.vel = add(a.vel, tangent, clamp(15 - dot(a.vel, tangent), 0, 26 * dt))
  } else if (!wx && !wz) a.runTime = Math.max(0, a.runTime - dt * 0.6)
  a.jumpBuffer = pressed & K.jump ? 0.11 : Math.max(0, a.jumpBuffer - dt)
  if (a.jumpBuffer) {
    if (a.grounded || a.floorTime < 0.095) {
      a.vel.y = LIMIT.jump
      a.floorTime = 1
      a.jumpBuffer = 0
    } else if ((wx || wz) && a.wall > 0.17) {
      a.vel.y = LIMIT.jump + 1.4
      a.vel = add(a.vel, normal, 11)
      a.wall = 0
      a.run = 0
      a.runTime = 0
      a.jumpBuffer = 0
    }
  }
  const p = a.p,
    old = p.y,
    h = a.sliding ? 1.25 : 1.9
  p.y += a.vel.y * dt
  a.grounded = false
  for (const b of map.solids) {
    if (Math.abs(p.x - b.x) >= b.w / 2 + 0.3499 || Math.abs(p.z - b.z) >= b.d / 2 + 0.3499) continue
    const top = b.y + b.h / 2,
      low = b.y - b.h / 2
    if (p.y <= top && old >= top - 0.0001) {
      p.y = top
      if (keys & K.slide && a.vel.y < -9 && !wired(a)) {
        a.roll = 0
        a.vel = add(a.vel, speed > 2 ? unit(v(a.vel.x, 0, a.vel.z)) : f, Math.min(8, -a.vel.y * 0.32))
        a.sliding = true
      }
      a.vel.y = 0
      a.grounded = true
      if (b.kind === 'awning' && a.pad > 0.5 && !(keys & K.slide)) {
        a.vel.y = 22
        a.pad = 0
        a.grounded = false
      }
    } else if (p.y + h > low && old + h <= low + 0.0001) {
      p.y = low - h
      a.vel.y = 0
    }
  }
  if (a.grounded) {
    a.airtime = 0
    a.spin = 0
    a.runTime = 0
    a.run = 0
  } else a.airtime += dt
  if (len(a.vel) > LIMIT.max) a.vel = scale(unit(a.vel), LIMIT.max)
}
export function move(map: MapData, a: Pose, input: Input) {
  const angle = Math.abs(a.yaw - input.yaw)
  if (!a.grounded) a.spin += Math.min(angle, LIMIT.turn * FRAME)
  a.yaw = input.yaw
  a.pitch = input.pitch
  substep(map, a, input.keys, FRAME / 2)
  substep(map, a, input.keys, FRAME / 2)
}
// Horizontal gate normals keep the rings vertical. Intersect the entire swept
// segment with the gate plane so a boost can never skip a checkpoint.
export const course = [
  { p: v(0, 11, 7), normal: v(0, 0, -1) },
  { p: v(0, 12, -16), normal: v(0, 0, -1) },
  { p: v(20, 15, -27), normal: v(1) },
  { p: v(35, 15, 0), normal: v(0, 0, 1) },
  { p: v(24, 13, 24), normal: unit(v(-1, 0, 1)) },
  { p: v(0, 12, 26), normal: v(-1) },
]
export const RADIUS = 5.5
export function through(i: number, from: Vec, to: Vec) {
  const { normal, p } = course[i],
    a = dot(sub(from, p), normal),
    b = dot(sub(to, p), normal)
  if (a < 0 === b < 0) return false
  const cross = add(from, sub(to, from), a / (a - b))
  return len(sub(p, cross)) <= RADIUS
}
export type Actor = Pose & {
  trial?: { start: number; gate: number; finish?: number }
  drill?: { end: number; hits: number; attempts: number }
  duelling?: boolean
  peak: number
  headshots: number
  flights: number
  skin: number
  id: string
  team: number
  seq: number
  life: number
  gun: number
  hp: number
  ammo: number
  streak: number
  chain: number
  lastKill: number
  kills: number
  deaths: number
  style: number
  readyAt: number
  reloadAt: number
  respawnAt: number
  needsBolt: boolean
  bot: boolean
}
export type Shot = {
  n: number
  at: number
  type: 'fire' | 'bolt' | 'reload' | 'fall' | 'refill'
  who: string
  end?: Vec
  start?: Vec
  hit?: string
  assisted?: boolean
  head?: boolean
  kill?: boolean
  streak?: number
  distance?: number
  combo?: number
  seq?: number
  style?: number
  trick?: string
}
export type Replay = {
  shooter: string
  target: string
  targetPose: Pick<Actor, 'yaw' | 'grounded' | 'sliding' | 'team' | 'bot' | 'skin'>
  gun: number
  impact: Vec
  frames: { a: Vec; b: Vec }[]
  style: number
  trick: string
}
export type Snapshot = {
  arena: Arena
  mode: Mode
  end: number
  now: number
  actors: Actor[]
  events: Shot[]
  replay?: Replay
  final?: Replay
  bounty?: string
  warmup: number
}
