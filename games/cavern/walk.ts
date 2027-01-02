// One caver's movement. The server and the owner's client run exactly this step.
import { clamp } from '../common/net'
import { deck, type Cave, type V } from './cave'
import { B } from './data'

export type Body = {
  x: number // feet
  y: number
  z: number
  vx: number
  vy: number
  vz: number
  h: number // current height, 1.72 standing and 0.6 crawling
  yaw: number
  pitch: number
  ground: number
  swim: number // 1 while water carries the body
  on: number // id of the rope or ladder, 0 when free
  energy: number // 0..1
  stun: number // seconds left on the floor
  load: number // 1 is a light pack, 0.6 is far too much
  hit: number // landing speed, read once by the server
  air: number // seconds since the last contact
}
export type Move = { mx: number; my: number; yaw: number; pitch: number; b: number }
export type Dyn = { broken: Set<number>; moved: Set<number>; ropes: Set<number>; quake?: boolean }
export const body = (x: number, y: number, z: number): Body => ({
  x,
  y,
  z,
  vx: 0,
  vy: 0,
  vz: 0,
  h: 1.72,
  yaw: 0,
  pitch: 0,
  ground: 0,
  swim: 0,
  on: 0,
  energy: 1,
  stun: 0,
  load: 1,
  hit: 0,
  air: 0,
})
export const tall = 1.72
const low = 0.6
const n: V = [0, 0, 0]

const headroom = (c: Cave, x: number, y: number, z: number, max: number) => {
  for (let k = 0.5; k <= max; k += 0.16) if (c.solid(x, y + k, z) < 0.2) return Math.max(low, k - 0.06)
  return max
}
export function step(b: Body, m: Move, dt: number, c: Cave, d: Dyn, limp = false) {
  const wasGround = b.ground,
    x0 = b.x,
    yy = b.y,
    z0 = b.z
  let rest = false
  b.yaw = m.yaw
  b.pitch = clamp(m.pitch, -1.5, 1.5)
  b.stun = Math.max(0, b.stun - dt)
  const held = b.stun > 0 ? { ...m, mx: 0, my: 0, b: 0 } : m
  const jump = held.b & B.jump,
    crouch = held.b & B.low
  const sin = Math.sin(b.yaw),
    cos = Math.cos(b.yaw)
  let wx = held.mx * cos - held.my * sin,
    wz = -held.mx * sin - held.my * cos
  const push = Math.min(1, Math.hypot(wx, wz))
  if (push > 0) {
    const l = Math.hypot(wx, wz)
    wx /= l
    wz /= l
  }

  // ---- rope and ladder
  if (b.on) {
    const r = c.drops.get(b.on)
    if (!r || (r.fixed !== 'ladder' && !d.ropes.has(b.on)) || jump || limp) {
      b.on = 0
      if (r && jump) {
        b.vx = -sin * 2
        b.vz = -cos * 2
        b.vy = 1.5
      }
    } else {
      const slide = held.b & B.run && held.my < 0
      const v = held.my > 0 ? 1.7 * (b.energy > 0.02 ? 1 : 0.4) : held.my < 0 ? (slide ? -5.5 : -2.6) : 0
      b.energy = clamp(b.energy + dt * (held.my > 0 ? -0.045 : 0.05), 0, 1)
      const k = 1 - Math.exp(-dt * 9)
      b.x += (r.x - b.x) * k
      b.z += (r.z - b.z) * k
      b.y += v * dt
      b.vx = b.vz = 0
      b.vy = v
      b.h += (1.5 - b.h) * k
      b.ground = b.air = 0
      b.swim = 0
      if (b.y > r.lip[1] - 0.15 && held.my > 0) {
        b.x = r.lip[0]
        b.y = r.lip[1] + 0.1
        b.z = r.lip[2]
        b.on = 0
        b.vy = 0
      } else if (b.y < r.top - 2 && held.my < 0 && c.solid(b.x, b.y + 0.2, b.z) < 0.22) b.on = 0
      const level = c.water(b.x, b.y + 0.9, b.z)
      if (level !== undefined) b.on = 0
      return
    }
  }

  // ---- posture. Low ceilings bend the caver without a button.
  let goal = limp ? low : crouch ? 1.05 : tall
  goal = Math.min(goal, headroom(c, b.x, b.y, b.z, tall))
  if (push && !limp && goal > low) {
    for (const reach of [0.4, 0.75]) {
      const ax = b.x + wx * reach,
        az = b.z + wz * reach
      if (c.solid(ax, b.y + 0.45, az) > 0.2) goal = Math.min(goal, headroom(c, ax, b.y, az, tall) - 0.04)
    }
    goal = Math.max(low, goal)
  }
  const level = c.water(b.x, b.y + 0.35, b.z)
  const depth = level === undefined ? 0 : level - b.y
  b.swim = depth > (b.swim ? 0.95 : 1.2) ? 1 : 0
  if (b.swim) goal = Math.min(goal, 1.1)
  b.h += clamp(goal - b.h, -dt * 5.5, dt * 3.4)
  const crawling = b.h < 0.95

  // ---- speed
  const run = held.b & B.run && b.energy > 0 && held.my > -0.1
  const wet = clamp(depth, 0, 1.1)
  if (b.swim) {
    const p = held.my * Math.sin(b.pitch)
    const flat = held.my * Math.cos(b.pitch)
    const fast = run ? 3.1 : 2.1
    const tx = (held.mx * cos - flat * sin) * fast,
      tz = (-held.mx * sin - flat * cos) * fast
    let ty = p * fast + (jump ? 1.9 : 0) - (crouch ? 1.7 : 0)
    // Bodies float. Without effort a caver drifts up.
    if (!ty && depth > 1.35) ty = limp ? -0.25 : 0.35
    const k = 1 - Math.exp(-dt * 3.2)
    b.vx += (tx - b.vx) * k
    b.vy += (ty - b.vy) * k
    b.vz += (tz - b.vz) * k
    if (depth < 1.35 && b.vy > 0) {
      b.vy *= Math.exp(-dt * 14)
      // Climb out over a low edge
      if (jump && push && c.solid(b.x + wx * 0.6, b.y + 0.9, b.z + wz * 0.6) < 0.5) b.vy = 3.6
    }
    b.energy = clamp(b.energy + dt * (run && push ? -0.1 : 0.04), 0, 1)
  } else {
    let speed = crawling ? (run ? 2.15 : 1.35) : b.h < 1.35 ? (run ? 2.6 : 1.9) : run ? 5.4 : 3.1
    speed *= b.load * (1 - wet * 0.42)
    if (limp) speed = 0.32
    b.energy = clamp(
      b.energy + dt * (run && push && b.ground ? (crawling ? -0.05 : -0.085) : push ? 0.06 : 0.13),
      0,
      1,
    )
    c.normal(b.x, b.y + 0.15, b.z, n, 0.2)
    const ice = b.ground && !limp && iceAt(c, b)
    // Feet hold on any floor you can stand on. Only ice chutes and steep rock let go.
    rest =
      !!b.ground &&
      !push &&
      !jump &&
      b.stun <= 0 &&
      depth < 0.95 &&
      n[1] > 0.55 &&
      !(ice && slope(c, b)) &&
      Math.hypot(b.vx, b.vz) < 1
    if (rest) b.vx = b.vz = 0
    const grip = !b.ground
      ? 0.1
      : ice && depth <= 0
        ? !push && !slope(c, b)
          ? 0.8
          : n[1] > 0.84
            ? 0.3
            : 0.14
        : n[1] > 0.55
          ? 1
          : 0.25
    const k = 1 - Math.exp(-dt * 13 * grip)
    b.vx += (wx * push * speed - b.vx) * k * (b.ground || push ? 1 : 0.15)
    b.vz += (wz * push * speed - b.vz) * k * (b.ground || push ? 1 : 0.15)
    if (b.stun > 0 && b.ground) {
      b.vx *= Math.exp(-dt * 3)
      b.vz *= Math.exp(-dt * 3)
    }
    // Steep ground and ice let go
    if (b.ground && n[1] < (ice && slope(c, b) ? 0.9 : 0.55)) {
      b.vx += n[0] * 9 * dt
      b.vz += n[2] * 9 * dt
    }
    // Running water drags at moving legs. Planted feet hold.
    const flow = b.ground && push && depth <= 1.2 ? c.current(b.x, b.y + 0.4, b.z) : undefined
    if (flow && !limp) {
      b.vx += flow[0] * dt * 5
      b.vz += flow[2] * dt * 5
    }
    if (jump && b.ground && !crawling && b.energy > 0.05 && n[1] > 0.4) {
      b.vy = 4.5 * Math.min(1, b.load + 0.1)
      b.ground = 0
      b.energy = Math.max(0, b.energy - 0.06)
    } else b.vy -= 12.5 * dt * (1 - wet * 0.5)
    if (wet > 0.3) b.vy *= Math.exp(-dt * 2.5)
    b.vy = Math.max(b.vy, -30)
  }

  // ---- move and collide, in slices short enough for narrow rock
  const fall = b.vy
  const far = Math.hypot(b.vx, b.vy, b.vz) * dt,
    slices = Math.min(6, Math.max(1, Math.ceil(far / 0.16)))
  b.ground = 0
  for (let i = 0; i < slices; i++) {
    const y0 = b.y
    b.x += (b.vx * dt) / slices
    b.y += (b.vy * dt) / slices
    b.z += (b.vz * dt) / slices
    bridges(b, c, d, y0)
    sheets(b, c, d, y0)
    collide(b, c, d)
  }
  if (!b.ground && wasGround && !b.swim && b.vy <= 0.5) {
    // Stay on the floor while walking downhill
    const r = Math.min(0.3, b.h * 0.47),
      gap = c.solid(b.x, b.y + r, b.z) - r
    if (gap < 0.3 && gap > 0) {
      b.y -= gap
      collide(b, c, d)
      if (b.ground) b.vy = Math.min(0, b.vy)
    }
  }
  if (rest && b.ground) {
    // Gravity presses a resting body along the slope a hair every step. Put it back where it stood.
    const r = Math.min(0.3, b.h * 0.47)
    if (Math.hypot(b.x - x0, b.y - yy, b.z - z0) < 0.05 && c.solid(x0, yy + r, z0) > r - 0.05) {
      b.x = x0
      b.y = yy
      b.z = z0
    }
    b.vx = b.vy = b.vz = 0
  }
  if (b.ground) {
    if (b.air > 0.12 && fall < -5) b.hit = Math.max(b.hit, -fall)
    b.air = 0
    if (b.vy < 0) b.vy = 0
  } else if (b.swim) {
    if (b.air > 0.2 && fall < -14) b.hit = Math.max(b.hit, -fall * 0.45)
    b.air = 0
  } else b.air += dt
}
const slope = (c: Cave, b: Body) => c.where(b.x, b.y + 0.4, b.z).link?.kind === 'slide'
export function iceAt(c: Cave, b: { x: number; y: number; z: number }) {
  const w = c.where(b.x, b.y + 0.4, b.z)
  return (w.room?.biome ?? w.link?.biome) === 'ice'
}
function collide(b: Body, c: Cave, d: Dyn) {
  const r = Math.min(0.3, b.h * 0.47)
  for (let pass = 0; pass < 3; pass++) {
    let moved = false
    const top = b.h - r
    for (const k of b.h > 1.1 ? [r, (r + top) / 2, top] : b.h > 0.75 ? [r, top] : [r]) {
      const e = c.solid(b.x, b.y + k, b.z)
      if (e >= r) continue
      c.normal(b.x, b.y + k, b.z, n, 0.1)
      const s = Math.min(0.3, r - e)
      b.x += n[0] * s
      b.y += n[1] * s
      b.z += n[2] * s
      moved = true
      if (n[1] > 0.42 && k === r) b.ground = 1
      const v = b.vx * n[0] + b.vy * n[1] + b.vz * n[2]
      if (v < 0) {
        b.vx -= n[0] * v
        b.vy -= n[1] * v
        b.vz -= n[2] * v
      }
    }
    if (!moved) break
  }
  // Skeletons in the way
  const s = c.stratumAt(b.y)
  for (let i = Math.max(c.low, s - 1); i <= s + 1; i++)
    for (const p of c.blocks(i)) {
      if (d.moved.has(p.id)) continue
      const dx = b.x - p.x,
        dz = b.z - p.z,
        l = Math.hypot(dx, dz)
      if (l < 0.75 && Math.abs(b.y - p.y) < 1) {
        const k = (0.75 - l) / (l || 1)
        b.x += dx * k
        b.z += dz * k
      }
    }
}
function bridges(b: Body, c: Cave, d: Dyn, y0: number) {
  for (const e of c.bridges.values()) {
    if (Math.abs(e.a[1] - b.y) > 5) continue
    const t = bridgeAt(e, b.x, b.z)
    if (t === undefined || d.broken.has(e.id) || (e.gap && t > e.gap[0] && t < e.gap[1])) continue
    const y = deck(e, t)
    if (b.vy <= 0.01 && y0 > y - 0.4 && b.y <= y + 0.02) {
      b.y = y
      b.ground = 1
      if (b.vy < -5) b.hit = Math.max(b.hit, -b.vy)
      b.vy = 0
    }
  }
}
// Ice and snow crusts. Solid from above, and a lid from below.
function sheets(b: Body, c: Cave, d: Dyn, y0: number) {
  for (const e of c.sheets.values()) {
    if (Math.abs(e.y - b.y) > 4 || d.broken.has(e.id) || Math.hypot(b.x - e.x, b.z - e.z) > e.r) continue
    if (b.vy <= 0.01 && y0 > e.y - 0.3 && b.y <= e.y + 0.02) {
      b.y = e.y
      b.ground = 1
      if (b.vy < -5) b.hit = Math.max(b.hit, -b.vy)
      b.vy = 0
    } else if (y0 <= e.y - 0.3 && b.y + b.h > e.y - 0.06) {
      b.y = e.y - 0.06 - b.h
      b.vy = Math.min(0, b.vy)
    }
  }
}
// The sheet under a caver's feet.
export const sheetAt = (c: Cave, d: Dyn, b: { x: number; y: number; z: number }) => {
  for (const e of c.sheets.values())
    if (Math.abs(b.y - e.y) < 0.12 && !d.broken.has(e.id) && Math.hypot(b.x - e.x, b.z - e.z) < e.r) return e
}
// Position along a bridge, 0..1, for a point above its deck.
export function bridgeAt(e: { a: V; b: V }, x: number, z: number) {
  const dx = e.b[0] - e.a[0],
    dz = e.b[2] - e.a[2],
    l = dx * dx + dz * dz,
    t = ((x - e.a[0]) * dx + (z - e.a[2]) * dz) / l
  if (t < -0.03 || t > 1.03) return
  const side = Math.abs((x - e.a[0]) * dz - (z - e.a[2]) * dx) / Math.sqrt(l)
  return side < 0.8 ? clamp(t, 0, 1) : undefined
}
