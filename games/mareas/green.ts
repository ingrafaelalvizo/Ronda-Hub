// Deterministic ball physics. The server and every browser run this exact code.
import { plans, type Box, type Mover, type Plan, type Pt, type Zone } from './course'
export const radius = 0.16
export const cupRadius = 0.36
export const G = 18
export const topSpeed = 13
export const limit = 9
export const sea = -0.75
export const tee = { x: 0, z: -1.7 }
export const railTop = 0.34
const grips = { grass: 2.6, sand: 9, slick: 0.85, boost: 1, belt: 2.6, deck: 2.6 }
export type Seg = { ax: number; az: number; bx: number; bz: number; ay: number; by: number }
export type Sample = { x: number; y: number; z: number; tx: number; ty: number; tz: number }
export type Rail3 = { plan: NonNullable<Plan['tracks']>[number]; pts: Sample[]; gap: number; length: number }
export type Hole = Omit<Plan, 'tracks' | 'cup' | 'pearl' | 'rise'> & {
  x: number
  z: number
  y: number
  pearl: { x: number; z: number }
  edge: Pt[][]
  rails: Seg[]
  height: (x: number, z: number) => number
  tracks: Rail3[]
  cells: Map<number, { segs: Seg[]; near: boolean; inside: boolean }>
  zones: Zone[]
  blocks: Box[]
  posts: NonNullable<Plan['posts']>
  movers: Mover[]
}
export type Ball = {
  id: string
  x: number
  y: number
  z: number
  vx: number
  vy: number
  vz: number
  wx: number
  wy: number
  wz: number
  sx: number
  sz: number
  shots: number
  points: number
  sunk: boolean
  still: boolean
  water: number
  roll: number
  track: number
  s: number
  sv: number
  ox: number
  oz: number
  mag: boolean
  big: boolean
}
export type Bump = {
  k: 'rail' | 'stone' | 'kick' | 'land' | 'rim' | 'cup' | 'splash' | 'tube' | 'jet' | 'ball'
  v: number
  b: Ball
}
export type Hear = (e: Bump) => void

// Rounds each corner, then splits long edges so rails can follow the ground.
function outline(pts: Pt[]) {
  const soft: Pt[] = []
  pts.forEach((p, i) => {
    const a = pts[(i + pts.length - 1) % pts.length],
      b = pts[(i + 1) % pts.length],
      want = p[2] ?? 0.9
    const la = Math.hypot(a[0] - p[0], a[1] - p[1]),
      lb = Math.hypot(b[0] - p[0], b[1] - p[1]),
      r = Math.min(want, la * 0.49, lb * 0.49)
    if (r < 0.05) return soft.push([p[0], p[1]])
    const n = Math.max(3, Math.ceil(r * 5))
    const ax = p[0] + ((a[0] - p[0]) / la) * r,
      az = p[1] + ((a[1] - p[1]) / la) * r,
      bx = p[0] + ((b[0] - p[0]) / lb) * r,
      bz = p[1] + ((b[1] - p[1]) / lb) * r
    // Rational quadratic, a true arc on right angles
    for (let k = 0; k <= n; k++) {
      const f = k / n,
        w = Math.SQRT1_2,
        q = (1 - f) ** 2 + 2 * w * f * (1 - f) + f * f
      soft.push([
        ((1 - f) ** 2 * ax + 2 * w * f * (1 - f) * p[0] + f * f * bx) / q,
        ((1 - f) ** 2 * az + 2 * w * f * (1 - f) * p[1] + f * f * bz) / q,
      ])
    }
  })
  return soft.flatMap((p, i) => {
    const b = soft[(i + 1) % soft.length],
      n = Math.max(1, Math.ceil(Math.hypot(b[0] - p[0], b[1] - p[1]) / 0.6))
    return Array.from({ length: n }, (_, k): Pt => [
      p[0] + ((b[0] - p[0]) * k) / n,
      p[1] + ((b[1] - p[1]) * k) / n,
    ])
  })
}
export const inBox = (b: Box, x: number, z: number, grow = 0) => {
  let dx = x - b[0],
    dz = z - b[1]
  if (b[4]) {
    const c = Math.cos(b[4]),
      s = Math.sin(b[4])
    ;[dx, dz] = [dx * c - dz * s, dx * s + dz * c]
  }
  return Math.abs(dx) <= b[2] / 2 + grow && Math.abs(dz) <= b[3] / 2 + grow
}
export const inZone = (q: Zone, x: number, z: number) =>
  q.disc ? (x - q.disc[0]) ** 2 + (z - q.disc[1]) ** 2 < q.disc[2] ** 2 : !!q.box && inBox(q.box, x, z)
const smooth = (v: number) => (v <= 0 ? 0 : v >= 1 ? 1 : v * v * (3 - 2 * v))
const key = (x: number, z: number) => (Math.floor(x) + 64) * 128 + Math.floor(z) + 64
const poly = (p: Pt[], x: number, z: number) => {
  let hit = false
  for (let i = 0, j = p.length - 1; i < p.length; j = i++)
    if (
      p[i][1] > z !== p[j][1] > z &&
      x < ((p[j][0] - p[i][0]) * (z - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]
    )
      hit = !hit
  return hit
}
function sampleTube(pts: [number, number, number][]) {
  const at = (i: number) => pts[Math.max(0, Math.min(pts.length - 1, i))],
    list: number[][] = []
  for (let i = 0; i < pts.length - 1; i++)
    for (let k = 0; k < 24; k++) {
      const f = k / 24
      list.push(
        [0, 1, 2].map((c) => {
          const [a, b, d, e] = [at(i - 1)[c], at(i)[c], at(i + 1)[c], at(i + 2)[c]]
          return (
            0.5 *
            (2 * b + (d - a) * f + (2 * a - 5 * b + 4 * d - e) * f * f + (3 * b - a - 3 * d + e) * f ** 3)
          )
        }),
      )
    }
  list.push([...pts.at(-1)!])
  return list
}
function rail3(plan: NonNullable<Plan['tracks']>[number], height: (x: number, z: number) => number): Rail3 {
  let raw: number[][]
  if (plan.k === 'tube') raw = sampleTube(plan.pts)
  else {
    const [x, z] = plan.at,
      y = height(x, z) + radius,
      r = plan.r - radius
    raw = Array.from({ length: 121 }, (_, i) => {
      const a = (i / 120) * Math.PI * 2,
        f = i / 120
      return [x + plan.shift * smooth(f), y + (1 - Math.cos(a)) * r, z - Math.sin(a) * r - plan.run * f]
    })
  }
  // Uniform spacing keeps lookups trivial
  const gap = 0.08,
    pts: Sample[] = []
  let carry = 0
  for (let i = 0; i < raw.length - 1; i++) {
    const [a, b] = [raw[i], raw[i + 1]],
      d = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2])
    if (!d) continue
    for (; carry < d; carry += gap) {
      const f = carry / d
      pts.push({
        x: a[0] + (b[0] - a[0]) * f,
        y: a[1] + (b[1] - a[1]) * f,
        z: a[2] + (b[2] - a[2]) * f,
        tx: (b[0] - a[0]) / d,
        ty: (b[1] - a[1]) / d,
        tz: (b[2] - a[2]) / d,
      })
    }
    carry -= d
  }
  return { plan, pts, gap, length: (pts.length - 1) * gap }
}
function compile(p: Plan): Hole {
  const [cx, cz] = p.cup,
    rise = p.rise ?? (() => 0),
    top = rise(cx, cz)
  const height = p.rise
    ? (x: number, z: number) => {
        const y = rise(x, z),
          c = Math.hypot(x - cx, z - cz)
        return c < 1.3 ? top + (y - top) * smooth((c - 0.5) / 0.8) : y
      }
    : rise
  const edge = p.out.map(outline),
    rails: Seg[] = [],
    cells: Hole['cells'] = new Map()
  for (const ring of edge)
    ring.forEach((a, i) => {
      const b = ring[(i + 1) % ring.length],
        mx = (a[0] + b[0]) / 2,
        mz = (a[1] + b[1]) / 2
      if (p.open?.some((o) => inBox(o, mx, mz))) return
      // Sample just inside so a drop outside the edge never lowers the rail
      rails.push({ ax: a[0], az: a[1], bx: b[0], bz: b[1], ay: height(a[0], a[1]), by: height(b[0], b[1]) })
    })
  for (let x = -14; x < 14; x++)
    for (let z = -32; z < 4; z++) {
      const close = (ax: number, az: number, bx: number, bz: number) =>
        Math.max(ax, bx) > x - 0.7 &&
        Math.min(ax, bx) < x + 1.7 &&
        Math.max(az, bz) > z - 0.7 &&
        Math.min(az, bz) < z + 1.7
      const near = edge.some((r) =>
        r.some((a, i) => close(a[0], a[1], r[(i + 1) % r.length][0], r[(i + 1) % r.length][1])),
      )
      const inside = edge.some((r) => poly(r, x + 0.5, z + 0.5))
      if (near || inside)
        cells.set(key(x, z), { near, inside, segs: rails.filter((s) => close(s.ax, s.az, s.bx, s.bz)) })
    }
  return {
    ...p,
    x: cx,
    z: cz,
    y: top,
    pearl: { x: p.pearl[0], z: p.pearl[1] },
    edge,
    rails,
    cells,
    height,
    tracks: (p.tracks ?? []).map((t) => rail3(t, height)),
    zones: p.zones ?? [],
    blocks: p.blocks ?? [],
    posts: p.posts ?? [],
    movers: p.movers ?? [],
  }
}
export const holes = plans.map(compile)

export type Pose = { x: number; z: number; y: number; a: number; on: boolean }
export function pose(m: Mover, t: number, o: Pose = { x: 0, z: 0, y: 0, a: 0, on: true }) {
  const [x, z] = m.at,
    phase = 'phase' in m ? (m.phase ?? 0) : 0,
    u = t * m.speed + phase
  o.x = x
  o.z = z
  o.y = o.a = 0
  o.on = true
  if (m.k === 'slide' || m.k === 'ferry' || m.k === 'swing') {
    const f = Math.sin(u)
    o.x += m.by[0] * f
    o.z += m.by[1] * f
    if (m.k === 'swing') o.y = 1.5 * f * f
  } else if (m.k === 'clam') {
    o.y = Math.max(0, Math.min(1, Math.sin(u) * 2.5 + 0.2)) // 1 is shut
    o.on = o.y > 0.35
  } else {
    o.a = u
    if (m.k === 'blade') o.on = Math.abs((((u % 1.5708) + 2.3562) % 1.5708) - 0.7854) < 0.3
  }
  return o
}
export const inside = (h: Hole, x: number, z: number) => {
  const c = h.cells.get(key(x, z))
  return !!c && (c.near ? h.edge.some((r) => poly(r, x, z)) : c.inside)
}
// Air vents run on a shared clock
export const venting = (t: number) => t % 2.4 < 0.8

const F = { y: 0, vx: 0, vz: 0, flat: false, grip: grips.grass, ride: false },
  P: Pose = { x: 0, z: 0, y: 0, a: 0, on: true },
  Q: Pose = { x: 0, z: 0, y: 0, a: 0, on: true }
// Fills F with the surface under a point. False means open air.
export function floor(h: Hole, x: number, z: number, t: number, y = 0) {
  F.vx = F.vz = 0
  F.flat = F.ride = false
  F.grip = grips.grass
  if (!inside(h, x, z)) return false
  for (const b of h.blocks)
    if (inBox(b, x, z)) {
      F.y = h.height(b[0], b[1]) + 0.75
      if (y > F.y - 0.1) {
        F.flat = true
        F.grip = grips.deck
        return true
      }
    }
  F.y = h.height(x, z)
  let open = false
  for (const q of h.zones) {
    if (q.k === 'wind' || q.k === 'jet' || !inZone(q, x, z)) continue
    if (q.k === 'void') open = true
    else {
      F.grip = grips[q.k]
      if (q.k === 'belt') {
        F.vx = q.dir![0]
        F.vz = q.dir![1]
      }
    }
  }
  for (const m of h.movers) {
    if (m.k === 'ferry') {
      if (!open) continue
      pose(m, t, P)
      if (Math.abs(x - P.x) < m.w / 2 && Math.abs(z - P.z) < m.d / 2) {
        const f = Math.cos(t * m.speed + (m.phase ?? 0)) * m.speed
        F.vx = m.by[0] * f
        F.vz = m.by[1] * f
        F.y = 0
        F.flat = F.ride = true
        F.grip = grips.deck
        return true
      }
    } else if (m.k === 'disc') {
      const dx = x - m.at[0],
        dz = z - m.at[1],
        d = Math.hypot(dx, dz)
      if (d < m.r && Math.hypot(x - h.x, z - h.z) > 0.8) {
        F.vx = dz * m.speed
        F.vz = -dx * m.speed
        F.ride = true
        F.grip = grips.deck
      }
    }
  }
  return !open
}
export const surface = F
export const ball = (id: string, points = 0): Ball => ({
  id,
  x: tee.x,
  y: radius,
  z: tee.z,
  vx: 0,
  vy: 0,
  vz: 0,
  wx: 0,
  wy: 0,
  wz: 0,
  sx: tee.x,
  sz: tee.z,
  shots: 0,
  points,
  sunk: false,
  still: true,
  water: 0,
  roll: 0,
  track: -1,
  s: 0,
  sv: 0,
  ox: 0,
  oz: 0,
  mag: false,
  big: false,
})
export const size = (b: Ball) => (b.big ? 0.3 : radius)
export const idle = (b: Ball) => b.still && !b.water && !b.sunk
export function shoot(b: Ball, angle: number, power: number, riding = false) {
  if (!idle(b) || b.shots >= limit || !(power >= 0.035 && power <= 1) || !Number.isFinite(angle)) return false
  if (!riding) {
    b.sx = b.x
    b.sz = b.z
  }
  b.shots++
  b.points++
  b.roll = 0
  b.still = false
  push(b, Math.sin(angle) * power * topSpeed, -Math.cos(angle) * power * topSpeed)
  return true
}
function push(b: Ball, vx: number, vz: number) {
  const r = size(b)
  b.vx = vx
  b.vz = vz
  b.vy = b.wy = 0
  b.wx = vz / r
  b.wz = -vx / r
}
export const onDeck = (b: Ball, i: number, t: number) => floor(holes[i], b.x, b.z, t, b.y) && F.ride
// Impulse against a surface with normal n that moves at (sx, sz). Friction turns slip into spin.
function contact(
  b: Ball,
  nx: number,
  ny: number,
  nz: number,
  bounce: number,
  mu: number,
  sx: number,
  sz: number,
) {
  const r = size(b),
    rx = b.vx - sx,
    rz = b.vz - sz,
    vn = rx * nx + b.vy * ny + rz * nz
  if (vn >= 0) return 0
  const j = -(1 + bounce) * vn
  b.vx += j * nx
  b.vy += j * ny
  b.vz += j * nz
  const n2 = (b.vx - sx) * nx + b.vy * ny + (b.vz - sz) * nz
  // Slip at the contact point: v + w x (-r n)
  const ux = b.vx - sx - n2 * nx - r * (b.wy * nz - b.wz * ny),
    uy = b.vy - n2 * ny - r * (b.wz * nx - b.wx * nz),
    uz = b.vz - sz - n2 * nz - r * (b.wx * ny - b.wy * nx),
    u = Math.hypot(ux, uy, uz)
  if (u > 1e-6) {
    const f = Math.min(u / 3.5, mu * j) / u,
      ix = -ux * f,
      iy = -uy * f,
      iz = -uz * f,
      k = -2.5 / r
    b.vx += ix
    b.vy += iy
    b.vz += iz
    b.wx += (ny * iz - nz * iy) * k
    b.wy += (nz * ix - nx * iz) * k
    b.wz += (nx * iy - ny * ix) * k
  }
  return -vn
}
function bank(
  b: Ball,
  dx: number,
  dz: number,
  reach: number,
  kick: number,
  sx: number,
  sz: number,
  hear?: Hear,
  k: Bump['k'] = 'rail',
) {
  const d = Math.hypot(dx, dz)
  if (d >= reach) return
  const nx = d > 1e-5 ? dx / d : 0,
    nz = d > 1e-5 ? dz / d : 1
  b.x += nx * (reach - d)
  b.z += nz * (reach - d)
  const v = contact(b, nx, 0, nz, 0.74, 0.12, sx, sz)
  if (kick && v > 0) {
    const out = b.vx * nx + b.vz * nz
    if (out < kick) {
      b.vx += nx * (kick - out)
      b.vz += nz * (kick - out)
    }
  }
  if (v > 0.35) hear?.({ k: kick ? 'kick' : k, v, b })
}
function wall(b: Ball, box: Box, sx: number, sz: number, hear?: Hear) {
  const r = size(b),
    c = Math.cos(box[4] ?? 0),
    s = Math.sin(box[4] ?? 0),
    dx = b.x - box[0],
    dz = b.z - box[1],
    lx = dx * c - dz * s,
    lz = dx * s + dz * c,
    hw = box[2] / 2,
    hd = box[3] / 2
  if (Math.abs(lx) > hw + r || Math.abs(lz) > hd + r) return
  let ex = lx - Math.max(-hw, Math.min(hw, lx)),
    ez = lz - Math.max(-hd, Math.min(hd, lz)),
    reach = r
  if (!ex && !ez) {
    // Centre is inside: leave through the nearest face
    const px = hw - Math.abs(lx),
      pz = hd - Math.abs(lz)
    if (px < pz) ex = (Math.sign(lx) || 1) * 1e-3
    else ez = (Math.sign(lz) || 1) * 1e-3
    reach = r + Math.min(px, pz)
  }
  bank(b, ex * c + ez * s, -ex * s + ez * c, reach, 0, sx, sz, hear, 'stone')
}
function follow(b: Ball, h: Hole, d: number, hear?: Hear) {
  const tr = h.tracks[b.track],
    i = Math.max(0, Math.min(tr.pts.length - 1, Math.round(b.s / tr.gap))),
    q = tr.pts[i]
  if (tr.plan.k === 'tube') b.sv = Math.max(4.5, b.sv - G * q.ty * d * 0.5)
  else b.sv -= (G * q.ty * (5 / 7) + Math.sign(b.sv) * 0.5) * d
  b.s += b.sv * d
  b.ox *= 1 - 7 * d
  b.oz *= 1 - 7 * d
  const f = Math.max(0, Math.min(tr.pts.length - 1.001, b.s / tr.gap)),
    p = tr.pts[Math.floor(f)],
    n = tr.pts[Math.floor(f) + 1],
    e = f - Math.floor(f)
  b.x = p.x + (n.x - p.x) * e + b.ox
  b.y = p.y + (n.y - p.y) * e
  b.z = p.z + (n.z - p.z) * e + b.oz
  const done = b.s >= tr.length,
    speed = done && tr.plan.k === 'tube' ? tr.plan.exit : b.sv
  push(b, p.tx * speed, p.tz * speed)
  b.vy = p.ty * speed
  let off = done || b.s <= 0
  if (tr.plan.k === 'loop' && !off) {
    const a = (b.s / tr.length) * Math.PI * 2
    off = Math.cos(a) < 0 && (b.sv * b.sv) / (tr.plan.r - radius) + G * Math.cos(a) < 0
  }
  if (off) {
    b.track = -1
    if (done) hear?.({ k: 'tube', v: speed, b })
  }
}
function sub(b: Ball, h: Hole, t: number, d: number, hear?: Hear) {
  if (b.track >= 0) return follow(b, h, d, hear)
  const r = size(b)
  let ax = 0,
    az = 0
  for (const q of h.zones) {
    if ((q.k !== 'wind' && q.k !== 'boost' && q.k !== 'jet') || !inZone(q, b.x, b.z)) continue
    const f = q.k === 'wind' ? gust(t) : 1
    if (q.k === 'jet') {
      if (venting(t) && b.vy < 3 && b.y < h.height(b.x, b.z) + 0.6) {
        b.vy = q.lift!
        b.vx = q.dir![0]
        b.vz = q.dir![1]
        hear?.({ k: 'jet', v: 5, b })
      }
    } else if (q.k === 'wind' || Math.hypot(b.vx, b.vz) < 13.5) {
      ax += q.dir![0] * f
      az += q.dir![1] * f
    }
  }
  const cx = h.x - b.x,
    cz = h.z - b.z,
    far = Math.hypot(cx, cz)
  if (b.mag && far < 3.4 && far > 0.05) {
    ax += (cx / far) * 9 * (1 - far / 4.5) - b.vx * 1.1
    az += (cz / far) * 9 * (1 - far / 4.5) - b.vz * 1.1
  }
  b.vx += ax * d
  b.vz += az * d
  b.vy -= G * d
  b.x += b.vx * d
  b.y += b.vy * d
  b.z += b.vz * d
  for (let i = 0; i < h.tracks.length; i++) {
    const p = h.tracks[i].pts[0],
      dx = b.x - p.x,
      dz = b.z - p.z,
      along = dx * p.tx + dz * p.tz,
      flat = Math.hypot(p.tx, p.tz)
    if (b.big || Math.abs(b.y - p.y) > 0.4 || Math.abs(along) > 0.16 || dx * dx + dz * dz > 0.22) continue
    const v = (b.vx * p.tx + b.vz * p.tz) / flat
    if (v < 0.4) continue
    b.track = i
    b.s = Math.max(0.001, along)
    b.sv = v
    b.ox = dx
    b.oz = dz
    hear?.({ k: 'tube', v, b })
    return
  }
  // Cup: no floor inside the rim, only the edge and a cylinder wall
  const cup = Math.hypot(b.x - h.x, b.z - h.z)
  if (cup < cupRadius && b.y < h.y + r + 0.02) {
    const out = cupRadius - cup,
      nx = cup > 1e-5 ? (h.x - b.x) / cup : 0,
      nz = cup > 1e-5 ? (h.z - b.z) / cup : 0,
      up = b.y - h.y
    if (up > 0) {
      const l = Math.hypot(out, up)
      if (l < r) {
        b.x += (nx * out * (r - l)) / l
        b.z += (nz * out * (r - l)) / l
        b.y += (up * (r - l)) / l
        const v = contact(b, (nx * out) / l, up / l, (nz * out) / l, 0.15, 0.2, 0, 0)
        if (v > 0.5) hear?.({ k: 'rim', v, b })
      }
    } else if (out < r) {
      b.x += nx * (r - out)
      b.z += nz * (r - out)
      contact(b, nx, 0, nz, 0.2, 0.1, 0, 0)
    }
    if (up < -0.05) {
      b.sunk = true
      b.x = h.x
      b.z = h.z
      b.y = h.y - 0.3
      b.vx = b.vy = b.vz = 0
      hear?.({ k: 'cup', v: 3, b })
      return
    }
  } else if (floor(h, b.x, b.z, t, b.y)) {
    const e = 0.03,
      base = h.height(b.x, b.z)
    let nx = 0,
      nz = 0
    if (!F.flat) {
      nx = (h.height(b.x - e, b.z) - h.height(b.x + e, b.z)) / (2 * e)
      nz = (h.height(b.x, b.z - e) - h.height(b.x, b.z + e)) / (2 * e)
      // The step at a cliff edge is not a slope
      if (Math.abs(nx) > 2.5) nx = 0
      if (Math.abs(nz) > 2.5) nz = 0
      F.y = base
    }
    const slope = Math.hypot(nx, nz),
      ny = 1 / Math.sqrt(1 + slope * slope),
      { vx: sx, vz: sz, grip, ride, y } = F
    nx *= ny
    nz *= ny
    const pen = r - (b.y - y) * ny
    if (pen > 0 && b.y > y - 0.45) {
      b.y += pen / ny
      const vn = (b.vx - sx) * nx + b.vy * ny + (b.vz - sz) * nz,
        v = contact(b, nx, ny, nz, vn < -1.5 ? 0.4 : 0, 0.65, sx, sz)
      if (v > 1.5) hear?.({ k: 'land', v, b })
      const rx = b.vx - sx,
        rz = b.vz - sz,
        speed = Math.hypot(rx, b.vy, rz),
        pull = Math.hypot(ax, az) + (G * slope * 5) / 7
      if (v > 0 || pen > 0) {
        const f = speed > 1e-6 ? Math.max(0, 1 - (grip * d) / speed) : 0
        b.vx = sx + rx * f
        b.vz = sz + rz * f
        b.vy *= f
        b.wx *= f
        b.wy *= Math.max(0, 1 - 3 * d)
        b.wz *= f
      }
      if ((speed < 0.1 && pull < grip && (ride || (!sx && !sz))) || (b.roll > 10 && slope < 0.5)) {
        b.still = true
        b.vx = b.vy = b.vz = b.wx = b.wy = b.wz = 0
        b.mag = b.big = false
        b.y += radius - r
        return
      }
    }
  }
  if (b.y < sea) {
    b.water = 0.95
    b.vx = b.vy = b.vz = 0
    hear?.({ k: 'splash', v: 4, b })
    return
  }
  const cell = h.cells.get(key(b.x, b.z))
  if (cell)
    for (const s of cell.segs) {
      const ex = s.bx - s.ax,
        ez = s.bz - s.az,
        f = Math.max(0, Math.min(1, ((b.x - s.ax) * ex + (b.z - s.az) * ez) / (ex * ex + ez * ez))),
        base = s.ay + (s.by - s.ay) * f
      if (b.y > base + railTop || b.y < base - 0.6) continue
      bank(b, b.x - s.ax - ex * f, b.z - s.az - ez * f, r, 0, 0, 0, hear)
    }
  for (const q of h.blocks) if (b.y < h.height(q[0], q[1]) + 0.75) wall(b, q, 0, 0, hear)
  for (const q of h.posts)
    if (b.y < h.height(q.at[0], q.at[1]) + 1)
      bank(b, b.x - q.at[0], b.z - q.at[1], r + q.r, q.kick ?? 0, 0, 0, hear, 'stone')
  push3(b, h, t, r, hear)
}
export const gust = (t: number) => 0.72 + 0.28 * Math.sin(t * 1.1) + 0.12 * Math.sin(t * 2.7)
// Moving obstacles strike with their own surface speed
function push3(b: Ball, h: Hole, t: number, r: number, hear?: Hear) {
  for (const m of h.movers) {
    if (m.k === 'ferry' || m.k === 'disc') continue
    pose(m, t, P)
    if (!P.on) continue
    const base = b.y - r - h.height(P.x, P.z)
    if (base > 0.8) continue
    pose(m, t - 0.004, Q)
    const sx = (P.x - Q.x) / 0.004,
      sz = (P.z - Q.z) / 0.004
    if (m.k === 'swing') {
      if (P.y < 0.4) bank(b, b.x - P.x, b.z - P.z, r + m.r, 0, sx, sz, hear, 'stone')
    } else if (m.k === 'spin') {
      const dx = b.x - P.x,
        dz = b.z - P.z
      wall(b, [P.x, P.z, m.len, 0.26, P.a], dz * m.speed, -dx * m.speed, hear)
    } else wall(b, [P.x, P.z, m.w, m.d], sx, sz, hear)
  }
}
export function step(b: Ball, i: number, t: number, dt: number, hear?: Hear) {
  if (b.sunk) return
  const h = holes[i]
  if (b.water > 0) {
    b.water = Math.max(0, b.water - dt)
    if (!b.water) {
      push(b, 0, 0)
      b.x = b.sx
      b.z = b.sz
      b.y = h.height(b.x, b.z) + size(b)
      b.still = true
    }
    return
  }
  if (b.still) {
    const on = floor(h, b.x, b.z, t, b.y)
    if (!on) b.still = false
    else {
      b.x += F.vx * dt
      b.z += F.vz * dt
      const y = (F.flat ? F.y : h.height(b.x, b.z)) + size(b)
      b.y = y
    }
    const { x, z } = b
    push3(b, h, t, size(b))
    if (b.x !== x || b.z !== z || (venting(t) && h.zones.some((q) => q.k === 'jet' && inZone(q, x, z))))
      b.still = false
    if (b.still) return
    b.roll = 0
  }
  b.roll += dt
  const d = dt / 4
  for (let n = 0; n < 4 && !b.sunk && !b.water && !b.still; n++) sub(b, h, t + n * d, d, hear)
}
// Every ball, then ball against ball. Heavier balls barely notice.
export function stepAll(list: Ball[], i: number, t: number, dt: number, touch: boolean, hear?: Hear) {
  for (const b of list) step(b, i, t, dt, hear)
  if (!touch) return
  for (let n = 0; n < list.length; n++)
    for (let k = n + 1; k < list.length; k++) {
      const a = list[n],
        b = list[k]
      if (a.sunk || b.sunk || a.water || b.water || a.track >= 0 || b.track >= 0 || (a.still && b.still))
        continue
      // Balls share the tee, so a ball that has not been played is a ghost
      if (!a.shots || !b.shots) continue
      const dx = b.x - a.x,
        dy = b.y - a.y,
        dz = b.z - a.z,
        l = Math.hypot(dx, dy, dz),
        reach = size(a) + size(b)
      if (l >= reach || l < 1e-4) continue
      const nx = dx / l,
        ny = dy / l,
        nz = dz / l,
        ma = a.big ? 5 : 1,
        mb = b.big ? 5 : 1,
        v = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny + (a.vz - b.vz) * nz,
        f = mb / (ma + mb)
      a.x -= nx * (reach - l) * f
      a.z -= nz * (reach - l) * f
      b.x += nx * (reach - l) * (1 - f)
      b.z += nz * (reach - l) * (1 - f)
      if (v <= 0) continue
      const j = (1.88 * v * ma * mb) / (ma + mb)
      a.vx -= (j * nx) / ma
      a.vy -= (j * ny) / ma
      a.vz -= (j * nz) / ma
      b.vx += (j * nx) / mb
      b.vy += (j * ny) / mb
      b.vz += (j * nz) / mb
      for (const q of [a, b])
        if (q.still) {
          q.still = false
          q.roll = 0
        }
      hear?.({ k: 'ball', v, b: a })
    }
}
