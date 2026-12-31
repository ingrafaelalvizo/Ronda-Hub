// Kinematic explorer controller and portal math. The server and the predicting client run this same code.
import { solidTile, tile, type Chamber } from './format'

export const body = { side: 0.34, tall: 0.65 } // half extents across and along gravity
export const opening = 0.9 // half length of a portal
export const cubeHalf = 0.45
export const speeds = { run: 6.3, haul: 5.4, slick: 11, jump: 11.2, fall: 24, push: 3, bounce: 14.6 }
export const bit = { jump: 1, use: 2, a: 4, b: 8, record: 16, erase: 32, replay: 64, flip: 128, down: 256 }
export type Input = { b: number; x: number; y: number; ax: number; ay: number }
export const idle: Input = { b: 0, x: 0, y: 0, ax: 1, ay: 0 }
export type Pose = {
  x: number
  y: number
  vx: number
  vy: number
  g: number // gravity toward 0 down, 1 up, 2 left, 3 right
  face: number
  on: number // 0 air, 1 tile, otherwise the id of the supporting box
  floor: number // tile code underfoot
  coyote: number
  buffer: number
  jump: number
  bits: number
  flip: number // input sign that a portal reversed
  drop: number // time left ignoring one-way platforms
  stun: number
  climb: number
  push: number
  held: number // id of the friend that carries this explorer
  carry: number // 0 none, 1 cube, 2 friend
  warps: number
  crush: number
  dead: number
}
export const pose = (x: number, y: number): Pose => ({
  x,
  y,
  vx: 0,
  vy: 0,
  g: 0,
  face: 1,
  on: 0,
  floor: 0,
  coyote: 0,
  buffer: 0,
  jump: 0,
  bits: 0,
  flip: 0,
  drop: 0,
  stun: 0,
  climb: 0,
  push: 0,
  held: 0,
  carry: 0,
  warps: 0,
  crush: 0,
  dead: 0,
})
export type Box = {
  id: number
  kind: 0 | 1 | 2 // solid machine, cube, head of an explorer or echo
  x: number
  y: number
  hw: number
  hh: number
  vx: number
  vy: number
}
export type Gate = { x: number; y: number; nx: number; ny: number; owner: number; side: number; to?: Gate }
export type Region = { x0: number; y0: number; x1: number; y1: number }
export type Space = {
  map: Chamber
  boxes: Box[]
  gates: Gate[]
  fields: (Region & { g: number })[]
  fans: (Region & { dx: number; dy: number; s: number })[]
  belts: Map<number, number> // cell index to surface speed
  self?: number // own box, never a collider
  push?: (id: number, dx: number, dy: number) => void
  note?: (kind: 'jump' | 'land' | 'bounce' | 'warp' | 'turn' | 'bump', power: number, from?: Gate) => void
}
const ups = [
  [0, 1],
  [0, -1],
  [1, 0],
  [-1, 0],
]
export const upOf = (g: number) => ups[g]
export const halfOf = (g: number) => (g < 2 ? [body.side, body.tall] : [body.tall, body.side])
// Pose summary kept in recordings and sent for remote explorers.
export const flags = (p: Pose) =>
  p.g |
  (p.face > 0 ? 4 : 0) |
  (p.on ? 8 : 0) |
  (p.climb ? 16 : 0) |
  (p.carry ? 32 : 0) |
  (p.push ? 64 : 0) |
  (p.stun > 0 ? 128 : 0) |
  (p.held ? 256 : 0)
export function extent(c: { kind: string; body: { a: number } }) {
  if (c.kind === 'ball') return { hw: 0.33, hh: 0.33 }
  const k = cubeHalf * (1 + (Math.abs(Math.cos(c.body.a)) + Math.abs(Math.sin(c.body.a)) - 1) * 0.5)
  return { hw: k, hh: k }
}
const e = 1e-6
const approach = (v: number, to: number, by: number) => (v < to ? Math.min(to, v + by) : Math.max(to, v - by))
export const cell = (m: Chamber, x: number, y: number) =>
  x < 0 || y < 0 || x >= m.w || y >= m.h ? tile.dark : m.tiles[y * m.w + x]
const inside = (r: Region, x: number, y: number) => x >= r.x0 && x < r.x1 && y >= r.y0 && y < r.y1

// ── Portals ──────────────────────────────────────────────────────────────────────────────────────────
// Tangent is the normal turned a quarter. Parallel portals keep the world direction of the tangent motion
// so explorers stay upright. Perpendicular ones rotate it.
const sense = (a: Gate, b: Gate) => a.nx * b.nx + a.ny * b.ny || -1
export function through(a: Gate, b: Gate, vx: number, vy: number): [number, number] {
  const n = vx * a.nx + vy * a.ny,
    t = (vy * a.nx - vx * a.ny) * sense(a, b)
  return [-n * b.nx - t * b.ny, -n * b.ny + t * b.nx]
}
export const turnOf = (a: Gate, b: Gate) =>
  sense(a, b) > 0 ? undefined : Math.atan2(b.ny, b.nx) - Math.atan2(-a.ny, -a.nx)
export const across = (g: Gate, x: number, y: number) => ({
  d: (x - g.x) * g.nx + (y - g.y) * g.ny,
  o: (y - g.y) * g.nx - (x - g.x) * g.ny,
})
// Map a point to the exit. `half` is the extent of the body along the exit tangent.
export function emerge(a: Gate, b: Gate, x: number, y: number, half: number, front = 0) {
  const { o } = across(a, x, y),
    room = Math.max(0, opening - half - 0.01),
    t = Math.max(-room, Math.min(room, o * sense(a, b)))
  return { x: b.x + b.nx * front - b.ny * t, y: b.y + b.ny * front + b.nx * t }
}
// Center of a new portal on the surface at (x, y), nudged to fit. Undefined when there is no room.
export function seat(m: Chamber, x: number, y: number, nx: number, ny: number, others: Gate[]) {
  const wall = nx !== 0,
    plane = Math.round(wall ? x : y),
    along = wall ? y : x,
    back = plane - (nx + ny > 0 ? 1 : 0),
    front = plane - (nx + ny > 0 ? 0 : 1)
  const ok = (i: number) => {
    const b = wall ? cell(m, back, i) : cell(m, i, back),
      f = wall ? cell(m, front, i) : cell(m, i, front)
    return b === tile.panel && !solidTile[f]
  }
  // Forgive shots that land just beside a panel.
  const start = [0, 0.7, -0.7].map((d) => Math.floor(along + d)).find(ok)
  if (start === undefined) return
  let lo = start,
    hi = start + 1
  while (ok(lo - 1)) lo--
  while (ok(hi)) hi++
  if (hi - lo < 2 * opening) return
  const fit = (c: number) => Math.min(hi - opening, Math.max(lo + opening, c))
  const same = others.filter((g) => g.nx === nx && g.ny === ny && Math.abs((wall ? g.x : g.y) - plane) < 0.01)
  const clear = (c: number) => same.every((g) => Math.abs((wall ? g.y : g.x) - c) >= 2 * opening - 0.01)
  const wanted = fit(along),
    options = [wanted, ...same.flatMap((g) => [1, -1].map((s) => (wall ? g.y : g.x) + s * 2 * opening))]
      .filter((c) => Math.abs(fit(c) - c) < 1e-6 && clear(c))
      .sort((a, b) => Math.abs(a - along) - Math.abs(b - along))
  if (!options.length) return
  return wall ? { x: plane, y: options[0] } : { x: options[0], y: plane }
}
// Walk the grid along a ray. `stop` decides which tiles end it.
export function cast(
  m: Chamber,
  x: number,
  y: number,
  dx: number,
  dy: number,
  far: number,
  stop: (t: number, x: number, y: number) => boolean,
) {
  const l = Math.hypot(dx, dy) || 1
  dx /= l
  dy /= l
  let cx = Math.floor(x),
    cy = Math.floor(y),
    t = 0,
    nx = 0,
    ny = 0
  const sx = Math.sign(dx),
    sy = Math.sign(dy)
  let tx = sx ? ((sx > 0 ? cx + 1 : cx) - x) / dx : Infinity,
    ty = sy ? ((sy > 0 ? cy + 1 : cy) - y) / dy : Infinity
  for (let i = 0; i < 200 && t <= far; i++) {
    if (i && stop(cell(m, cx, cy), cx, cy)) return { x: x + dx * t, y: y + dy * t, t, nx, ny, cx, cy }
    if (tx < ty) {
      t = tx
      tx += 1 / Math.abs(dx)
      cx += sx
      nx = -sx
      ny = 0
    } else {
      t = ty
      ty += 1 / Math.abs(dy)
      cy += sy
      nx = 0
      ny = -sy
    }
  }
}
// Where a portal shot lands. Machines such as doors and lifts stop it.
export function shoot(
  space: Space,
  s: { x: number; y: number },
  ax: number,
  ay: number,
  others: Gate[],
  walls: Region[] = [],
) {
  const l = Math.hypot(ax, ay) || 1,
    hit = cast(space.map, s.x, s.y, ax, ay, 80, (t) => !!solidTile[t] && t !== tile.glass)
  let far = hit?.t ?? 80
  const block = (x0: number, y0: number, x1: number, y1: number) => {
    const t = enter(s.x, s.y, ax / l, ay / l, x0, y0, x1, y1)
    if (t !== undefined && t < far) far = t
  }
  for (const b of space.boxes) if (b.kind === 0) block(b.x - b.hw, b.y - b.hh, b.x + b.hw, b.y + b.hh)
  for (const r of walls) block(r.x0, r.y0, r.x1, r.y1)
  const x = s.x + (ax / l) * far,
    y = s.y + (ay / l) * far
  const spot = hit && far === hit.t ? seat(space.map, x, y, hit.nx, hit.ny, others) : undefined
  return { x, y, nx: hit?.nx ?? 0, ny: hit?.ny ?? 0, spot }
}
export function enter(
  x: number,
  y: number,
  dx: number,
  dy: number,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
) {
  let lo = 0,
    hi = Infinity
  for (const [p, d, a, b] of [
    [x, dx, x0, x1],
    [y, dy, y0, y1],
  ]) {
    if (Math.abs(d) < 1e-9) {
      if (p < a || p > b) return
      continue
    }
    const u = (a - p) / d,
      v = (b - p) / d
    lo = Math.max(lo, Math.min(u, v))
    hi = Math.min(hi, Math.max(u, v))
  }
  return lo <= hi ? lo : undefined
}

// ── Collision ────────────────────────────────────────────────────────────────────────────────────────
// Tiles behind an open portal vanish for a body that fits the opening.
const carved = (g: Gate | undefined, tx: number, ty: number) => {
  if (!g) return false
  const { d, o } = across(g, tx + 0.5, ty + 0.5)
  return d < 0 && Math.abs(o) < opening + 0.5
}
export function open(space: Space, x: number, y: number, hx: number, hy: number, g?: Gate) {
  for (let ty = Math.floor(y - hy + e); ty <= Math.floor(y + hy - e); ty++)
    for (let tx = Math.floor(x - hx + e); tx <= Math.floor(x + hx - e); tx++)
      if (solidTile[cell(space.map, tx, ty)] && !carved(g, tx, ty)) return false
  return true
}
const blocked = (space: Space, g: Gate) =>
  space.boxes.some(
    (b) =>
      b.kind === 0 &&
      Math.abs(b.x - g.x - g.nx * 0.4) < b.hw + (g.nx ? 0.35 : 0.6) &&
      Math.abs(b.y - g.y - g.ny * 0.4) < b.hh + (g.nx ? 0.6 : 0.35),
  )
function engaged(space: Space, x: number, y: number, hx: number, hy: number) {
  for (const g of space.gates) {
    if (!g.to) continue
    const { d, o } = across(g, x, y)
    if (d < -0.4 || d > (g.nx ? hx : hy) + 0.3 || Math.abs(o) + (g.nx ? hy : hx) > opening + 0.02) continue
    if (!blocked(space, g.to)) return g
  }
}
type Struck = { id: number; tile: number }
function slide(s: Pose, vertical: boolean, d: number, space: Space, skip = 0): Struck | undefined {
  if (!d) return
  const [hx, hy] = halfOf(s.g),
    a = vertical ? 'y' : 'x',
    b = vertical ? 'x' : 'y',
    ha = vertical ? hy : hx,
    hb = vertical ? hx : hy,
    dir = Math.sign(d)
  const gate = engaged(space, s.x, s.y, hx, hy)
  let to = s[a] + d,
    hit: Struck | undefined
  // A body inside an opening cannot leave it sideways.
  if (gate && (gate.nx !== 0) === vertical) {
    const { d: depth } = across(gate, s.x, s.y)
    if (depth < hb - 0.02) {
      const mid = vertical ? gate.y : gate.x,
        room = opening - ha
      if (Math.abs(to - mid) > room) {
        to = mid + Math.sign(to - mid) * room
        hit = { id: 1, tile: tile.panel }
      }
    }
  }
  const lead = to + ha * dir,
    line = Math.floor(lead - e * dir),
    from = Math.floor(s[b] - hb + e),
    end = Math.floor(s[b] + hb - e),
    foot = s.y - hy
  for (let i = from; i <= end; i++) {
    const tx = vertical ? i : line,
      ty = vertical ? line : i,
      code = cell(space.map, tx, ty)
    const thin =
      code === tile.thin && vertical && d < 0 && s.g === 0 && s.drop <= 0 && !s.climb && foot >= ty + 1 - 0.02
    if ((!solidTile[code] && !thin) || carved(gate, tx, ty)) continue
    const stop = (dir > 0 ? line : line + 1) - ha * dir
    if (dir > 0 ? stop <= to : stop >= to) to = dir > 0 ? Math.max(s[a], stop) : Math.min(s[a], stop)
    // The tile under the center decides grip and bounce.
    if (!hit || i === Math.floor(s[b])) hit = { id: 1, tile: code }
  }
  for (const o of space.boxes) {
    if (o.id === skip || o.id === space.self) continue
    const oa = vertical ? o.hh : o.hw,
      ob = vertical ? o.hw : o.hh
    if (Math.abs(s[b] - o[b]) >= hb + ob - 0.02 || Math.abs(to - o[a]) >= ha + oa - e) continue
    if (o.kind === 2) {
      if (!vertical || d > 0 || s.g !== 0 || s.drop > 0 || foot < o.y + o.hh - 0.08 - Math.abs(o.vy) / 60)
        continue
    } else if (Math.abs(s[a] - o[a]) < ha + oa - 0.03 || (o[a] - s[a]) * dir < 0) continue
    const stop = o[a] - (ha + oa) * dir
    to = dir > 0 ? Math.max(s[a], Math.min(to, stop)) : Math.min(s[a], Math.max(to, stop))
    hit = { id: o.id, tile: 0 }
  }
  s[a] = to
  return hit
}
// Push an overlapping explorer out of moving machines. Reports a crush when there is no room.
function shove(s: Pose, space: Space) {
  const [hx, hy] = halfOf(s.g)
  for (const b of space.boxes) {
    if (b.kind !== 0) continue
    const px = hx + b.hw - Math.abs(s.x - b.x),
      py = hy + b.hh - Math.abs(s.y - b.y)
    if (px <= 0.002 || py <= 0.002) continue
    const ways: [number, number, number][] = [
      [Math.sign(s.x - b.x || 1) * px, 0, px],
      [0, Math.sign(s.y - b.y || 1) * py, py],
    ]
    ways.sort((a, c) => a[2] - c[2])
    const way = ways.find(([dx, dy, depth]) => depth < 0.5 && open(space, s.x + dx, s.y + dy, hx, hy))
    if (!way) s.crush = 1
    else {
      s.x += way[0]
      s.y += way[1]
    }
  }
}
// Nearest free spot. Used after gravity turns the body or a portal closes around it.
export function settleIn(s: Pose, space: Space) {
  const [hx, hy] = halfOf(s.g)
  if (open(space, s.x, s.y, hx, hy, engaged(space, s.x, s.y, hx, hy))) return true
  for (let r = 0.05; r < 1.8; r += 0.05)
    for (let k = 0; k < 8; k++) {
      const x = s.x + Math.cos((k * Math.PI) / 4) * r,
        y = s.y + Math.sin((k * Math.PI) / 4) * r
      if (open(space, x, y, hx, hy)) {
        s.x = x
        s.y = y
        return true
      }
    }
  return false
}

// ── One fixed step ───────────────────────────────────────────────────────────────────────────────────
export function step(s: Pose, i: Input, dt: number, space: Space) {
  if (s.dead > 0) {
    s.dead = Math.max(0.0001, s.dead - dt)
    return
  }
  const pressed = i.b & ~s.bits
  s.bits = i.b
  if (s.held) {
    const o = space.boxes.find((b) => b.id === s.held)
    if (o && !(pressed & bit.jump)) {
      s.x = o.x
      s.y = o.y + o.hh + body.tall + 0.02
      s.vx = o.vx
      s.vy = o.vy
      s.on = 0
      return
    }
    s.held = 0
    if (o) {
      s.vy = 8
      settleIn(s, space)
    }
  }
  s.stun = Math.max(0, s.stun - dt)
  s.drop = Math.max(0, s.drop - dt)
  const awake = s.stun <= 0
  settleIn(s, space)
  const field = space.fields.find((f) => inside(f, s.x, s.y)),
    g = field?.g ?? 0
  if (g !== s.g) {
    s.g = g
    s.on = s.climb = s.jump = 0
    s.coyote = 0
    settleIn(s, space)
    space.note?.('turn', g)
  }
  const [ux, uy] = ups[g],
    side = g > 1,
    [hx, hy] = halfOf(g)
  let want = awake ? (side ? i.y : i.x) : 0
  if (Math.abs(want) < 0.15) want = 0
  if (s.flip && Math.sign(want) !== s.flip) s.flip = 0
  if (s.flip) want = -want

  // Ride whatever is underfoot.
  let baseR = 0,
    baseU = 0
  if (s.on > 1) {
    const b = space.boxes.find((b) => b.id === s.on)
    if (b) {
      baseR = side ? b.vy : b.vx
      baseU = b.vx * ux + b.vy * uy
      slide(s, false, b.vx * dt, space, b.id)
      slide(s, true, b.vy * dt, space, b.id)
    }
  } else if (s.on === 1 && s.floor === tile.belt) {
    const speed = space.belts.get(Math.floor(s.y - hy - 0.2) * space.map.w + Math.floor(s.x)) ?? 0
    baseR = speed
    slide(s, false, speed * dt, space)
  }
  shove(s, space)

  let r = side ? s.vy : s.vx,
    u = s.vx * ux + s.vy * uy
  const grounded = s.on > 0,
    slick = grounded && s.floor === tile.slick,
    top = s.carry ? speeds.haul : slick ? speeds.slick : speeds.run,
    fast = Math.abs(r) > top + 0.4
  if (want) {
    if (fast && Math.sign(r) === Math.sign(want))
      r = approach(r, top * Math.sign(r), (grounded ? (slick ? 1 : 15) : 1) * dt)
    else r = approach(r, want * top, (grounded ? (slick ? 15 : 64) : fast ? 27 : 42) * dt)
  } else r = approach(r, 0, (!awake ? (grounded ? 9 : 1) : grounded ? (slick ? 2 : 56) : fast ? 2 : 19) * dt)

  // Ladders
  const rung = cell(space.map, Math.floor(s.x), Math.floor(s.y - 0.3)) === tile.ladder && g === 0
  if (
    rung &&
    awake &&
    !s.carry &&
    (Math.abs(i.y) > 0.4 || s.climb) &&
    !(pressed & bit.jump) &&
    !(s.on && i.y < 0)
  ) {
    s.climb = 1
    s.on = 0
    r = want * 2.4
    u = Math.abs(i.y) > 0.2 ? i.y * 4.6 : 0
    s.coyote = 0.1
  } else if (s.climb) {
    s.climb = 0
    if (i.y > 0.4) u = 7
  }

  if (awake && pressed & bit.jump) s.buffer = 0.13
  else s.buffer = Math.max(0, s.buffer - dt)
  s.coyote = grounded || s.climb ? 0.1 : Math.max(0, s.coyote - dt)
  if (s.buffer > 0 && s.coyote > 0) {
    s.buffer = s.coyote = 0
    s.jump = 1
    s.climb = 0
    s.on = 0
    u = (s.carry ? speeds.jump * 0.94 : speeds.jump) + Math.max(0, baseU)
    r += baseR
    space.note?.('jump', u)
  }
  const hold = !!(i.b & bit.jump)
  if (u <= 0) s.jump = 0
  if (!s.climb) u -= (u > 0 ? (s.jump && !hold ? 58 : 27) : 32) * dt
  if (i.y < -0.5 && awake && s.on > 0) s.drop = 0.16
  u = Math.max(-speeds.fall, u)
  let vx = side ? u * ux : r,
    vy = side ? r : u * uy
  for (const f of space.fans)
    if (inside(f, s.x, s.y)) {
      vx += f.dx ? (f.dx * f.s - vx) * 5 * dt : -vx * 0.6 * dt
      vy += f.dy ? (f.dy * f.s - vy) * 5 * dt : 0
    }
  s.vx = vx
  s.vy = vy
  if (Math.abs(want) > 0.1) s.face = Math.sign(want)
  else if (awake && Math.abs(i.ax) > 0.25) s.face = Math.sign(i.ax)
  s.push = 0

  const was = s.on,
    n = Math.max(1, Math.ceil((Math.max(Math.abs(vx), Math.abs(vy)) * dt) / 0.2)),
    h = dt / n
  s.on = 0
  for (let k = 0; k < n; k++) {
    funnel(s, space, hx, hy, h)
    for (const vertical of [false, true]) {
      const key = vertical ? 'vy' : 'vx',
        v = s[key]
      const hit = slide(s, vertical, v * h, space)
      if (warp(s, space, i, side)) continue
      if (!hit) continue
      const alongUp = vertical === !side
      if (!alongUp) {
        if (hop(s, space, vertical, v * h, hx, hy, was > 0)) continue
        const o = hit.id > 1 ? space.boxes.find((b) => b.id === hit.id) : undefined
        if (want && Math.sign(want) === Math.sign(v)) s.push = Math.sign(v)
        if (o?.kind === 1) space.push?.(o.id, vertical ? 0 : Math.sign(v), vertical ? Math.sign(v) : 0)
        if (s.stun > 0 && Math.abs(v) > 4) s[key] = -v * 0.45
        else s[key] = 0
        continue
      }
      const rise = v * (side ? ux : uy)
      if (rise > 0) {
        if (nudge(s, space, vertical, v * h, hx, hy)) continue
        if (hit.id > 1) space.push?.(hit.id, side ? Math.sign(v) : 0, side ? 0 : Math.sign(v))
        if (rise > 3) space.note?.('bump', rise)
        s[key] = 0
        continue
      }
      const impact = -rise
      if (hit.tile === tile.bounce && impact > 2.5 && i.y > -0.5) {
        const power = Math.min(20, Math.max(speeds.bounce, impact * 0.97))
        s[key] = power * (side ? ux : uy)
        s.jump = 0
        space.note?.('bounce', power)
        continue
      }
      if (s.stun > 0 && impact > 7) {
        s[key] = -v * 0.35
        continue
      }
      if (!was && impact > 1.5) space.note?.('land', impact)
      s.on = hit.id
      s.floor = hit.tile
      s[key] = 0
    }
  }
  // Walking off a moving surface keeps its speed.
  if (was && !s.on && !s.jump && baseR) {
    if (side) s.vy += baseR
    else s.vx += baseR
  }
}
// Climb small lips instead of stopping at them.
function hop(s: Pose, space: Space, vertical: boolean, d: number, hx: number, hy: number, grounded: boolean) {
  if (vertical || s.g > 1) return false
  const up = s.g ? -1 : 1
  if (!grounded && s.vy * up > 2.5) return false
  for (const lift of [0.1, 0.2, 0.3]) {
    const y = s.y + lift * up
    const clear = (x: number, y: number) =>
      open(space, x, y, hx, hy) &&
      !space.boxes.some(
        (b) => b.kind < 2 && Math.abs(b.x - x) < b.hw + hx - 0.01 && Math.abs(b.y - y) < b.hh + hy - 0.01,
      )
    if (clear(s.x, y) && clear(s.x + d + Math.sign(d) * 0.03, y)) {
      s.x += d + Math.sign(d) * 0.03
      s.y = y
      return true
    }
  }
  return false
}
// Slip past a ceiling corner instead of losing the jump.
function nudge(s: Pose, space: Space, vertical: boolean, d: number, hx: number, hy: number) {
  if (!vertical) return false
  for (const dx of [0.1, -0.1, 0.2, -0.2, 0.3, -0.3])
    if (open(space, s.x + dx, s.y, hx, hy) && open(space, s.x + dx, s.y + d, hx, hy)) {
      const hit = space.boxes.some(
        (b) => b.kind < 2 && Math.abs(b.x - s.x - dx) < b.hw + hx && Math.abs(b.y - s.y - d) < b.hh + hy,
      )
      if (hit) continue
      s.x += dx
      s.y += d
      return true
    }
  return false
}
// Center a body that is about to enter a portal but would clip its rim.
function funnel(s: Pose, space: Space, hx: number, hy: number, h: number) {
  for (const g of space.gates) {
    if (!g.to) continue
    const v = -(s.vx * g.nx + s.vy * g.ny)
    if (v < 0.4) continue
    const { d, o } = across(g, s.x, s.y),
      hn = g.nx ? hx : hy,
      room = opening - (g.nx ? hy : hx),
      off = Math.abs(o) - room
    if (d < 0 || d > hn + v * h + 0.05 || off <= 0 || off > (v > 4 ? 0.5 : 0.08)) continue
    const t = Math.sign(o) * -(off + 0.001),
      x = s.x - g.ny * t,
      y = s.y + g.nx * t
    if (open(space, x, y, hx, hy)) {
      s.x = x
      s.y = y
    }
  }
}
function warp(s: Pose, space: Space, i: Input, side: boolean) {
  const [hx, hy] = halfOf(s.g)
  for (const g of space.gates) {
    if (!g.to) continue
    const { d, o } = across(g, s.x, s.y)
    if (d > 0 || d < -0.6 || Math.abs(o) + (g.nx ? hy : hx) > opening + 0.05) continue
    if (s.vx * g.nx + s.vy * g.ny >= 0) continue
    const b = g.to,
      at = emerge(g, b, s.x, s.y, b.nx ? hy : hx, 0.002)
    let [vx, vy] = through(g, b, s.vx, s.vy)
    // Leaving against gravity needs enough speed to clear the rim.
    const [ux, uy] = ups[s.g],
      out = vx * b.nx + vy * b.ny,
      least = b.nx * ux + b.ny * uy > 0.5 ? 8.4 : 2.6
    if (out < least) {
      vx += b.nx * (least - out)
      vy += b.ny * (least - out)
    }
    s.x = at.x
    s.y = at.y
    s.vx = vx
    s.vy = vy
    s.on = 0
    s.jump = 0
    s.coyote = 0
    s.warps++
    const held = Math.sign(side ? i.y : i.x),
      away = side ? b.ny : b.nx
    // Keep walking away from the exit until the key is released.
    if (held && away) s.flip = away === held ? 0 : held
    space.note?.('warp', Math.hypot(vx, vy), g)
    return true
  }
  return false
}
