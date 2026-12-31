// Vehicle dynamics. The server and the predicting client run this exact code, one call per 1/60 s input.
import { clamp, mix, torqueAt, type Spec } from './car'
import { fence, landAt, probe, water, type Course } from './course'
import { cell, grid, hitOf, locate, size, spot, type Hazard, type Placed } from './track'

export const gravity = 16
export const tick = 1 / 60
export type Input = {
  steer: number
  gas: number
  brake: number
  hand: number
  boost: number
  reset: number
  shift: number
}
export const idle = (): Input => ({ steer: 0, gas: 0, brake: 0, hand: 0, boost: 0, reset: 0, shift: 0 })
export const packInput = (i: Input) => [
  Math.round(clamp(i.steer, -1, 1) * 100),
  Math.round(clamp(i.gas, 0, 1) * 100),
  Math.round(clamp(i.brake, 0, 1) * 100),
  (i.hand ? 1 : 0) | (i.boost ? 2 : 0) | (i.reset ? 4 : 0) | (i.shift > 0 ? 8 : 0) | (i.shift < 0 ? 16 : 0),
]
export function readInput(a: unknown): Input | undefined {
  if (!Array.isArray(a) || a.length !== 4 || !a.every((v) => Number.isInteger(v))) return
  const [s, g, b, f] = a as number[]
  if (Math.abs(s) > 100 || g < 0 || g > 100 || b < 0 || b > 100 || f < 0 || f > 31) return
  return {
    steer: s / 100,
    gas: g / 100,
    brake: b / 100,
    hand: f & 1,
    boost: (f >> 1) & 1,
    reset: (f >> 2) & 1,
    shift: f & 8 ? 1 : f & 16 ? -1 : 0,
  }
}
// Flat numbers only, so a copy is a spread and a snapshot is plain JSON.
export type Body = {
  x: number
  y: number
  z: number
  qx: number
  qy: number
  qz: number
  qw: number
  vx: number
  vy: number
  vz: number
  wx: number
  wy: number
  wz: number
  s0: number
  s1: number
  s2: number
  s3: number // wheel spin, rad/s
  c0: number
  c1: number
  c2: number
  c3: number // spring compression
  steer: number
  gear: number // -1 reverse, 0 first
  rpm: number
  clutch: number // seconds left in a shift
  manual: number
  boost: number // 0..100, wound by drifting
  burst: number // 1 while the spring releases
  hold: number // ticks until the lights go green
  rev: number // launch charge while held
  clock: number // ticks since the lights, drives hazards and lap times
  air: number // ticks without contact
  slip: number // drift angle for score and sound
  drift: number // running drift score
  near: number // cooldown for near misses
  flat: number // ticks upside down or stuck
  out: number // ticks until respawn, 0 when driving
  safe: number // ticks without contacts after a respawn
  at: number // nearest sample of the route
  gate: number // next checkpoint
  lap: number
  lapAt: number // clock at the start of the lap, with fractions
  last: number // last lap in seconds
  best: number
  split: number // seconds into the lap at the last checkpoint
  gx: number
  gy: number
  gz: number
  gd: number
  gv: number
  ga: number // respawn point, direction, speed and route sample
  pad: number // previous shift buttons
  hit: number // strength of the last impact, for sound and shake
  floor: number // surface under the car, -1 in the air
}
export const wheelKeys = ['s0', 's1', 's2', 's3'] as const
const springKeys = ['c0', 'c1', 'c2', 'c3'] as const

const o = hitOf()
export type Vec = [number, number, number]
export function axes(b: Body) {
  const { qx: x, qy: y, qz: z, qw: w } = b
  return {
    rx: 1 - 2 * (y * y + z * z),
    ry: 2 * (x * y + w * z),
    rz: 2 * (x * z - w * y),
    ux: 2 * (x * y - w * z),
    uy: 1 - 2 * (x * x + z * z),
    uz: 2 * (y * z + w * x),
    fx: -2 * (x * z + w * y),
    fy: -2 * (y * z - w * x),
    fz: -(1 - 2 * (x * x + y * y)),
  }
}
// Orientation from a forward and an up vector.
export function face(b: Body, tx: number, ty: number, tz: number, nx: number, ny: number, nz: number) {
  let rx = ty * nz - tz * ny,
    ry = tz * nx - tx * nz,
    rz = tx * ny - ty * nx
  const l = Math.hypot(rx, ry, rz) || 1
  rx /= l
  ry /= l
  rz /= l
  const ux = ry * tz - rz * ty,
    uy = rz * tx - rx * tz,
    uz = rx * ty - ry * tx
  const bx = -tx,
    by = -ty,
    bz = -tz,
    trace = rx + uy + bz
  if (trace > 0) {
    const s = 0.5 / Math.sqrt(trace + 1)
    b.qw = 0.25 / s
    b.qx = (uz - by) * s
    b.qy = (bx - rz) * s
    b.qz = (ry - ux) * s
  } else if (rx > uy && rx > bz) {
    const s = 2 * Math.sqrt(1 + rx - uy - bz)
    b.qw = (uz - by) / s
    b.qx = 0.25 * s
    b.qy = (ux + ry) / s
    b.qz = (bx + rz) / s
  } else if (uy > bz) {
    const s = 2 * Math.sqrt(1 + uy - rx - bz)
    b.qw = (bx - rz) / s
    b.qx = (ux + ry) / s
    b.qy = 0.25 * s
    b.qz = (by + uz) / s
  } else {
    const s = 2 * Math.sqrt(1 + bz - rx - uy)
    b.qw = (ry - ux) / s
    b.qx = (bx + rz) / s
    b.qy = (by + uz) / s
    b.qz = 0.25 * s
  }
}
// Height of the centre of mass above flat ground at rest.
export const settle = (s: Spec) => s.cg
export function spawn(c: Course, s: Spec, slot = 0, hold = 0): Body {
  const b: Body = {
    x: 0,
    y: 2,
    z: 0,
    qx: 0,
    qy: 0,
    qz: 0,
    qw: 1,
    vx: 0,
    vy: 0,
    vz: 0,
    wx: 0,
    wy: 0,
    wz: 0,
    s0: 0,
    s1: 0,
    s2: 0,
    s3: 0,
    c0: 0,
    c1: 0,
    c2: 0,
    c3: 0,
    steer: 0,
    gear: 0,
    rpm: s.idle,
    clutch: 0,
    manual: 0,
    boost: 30,
    burst: 0,
    hold,
    rev: 0,
    clock: 0,
    air: 0,
    slip: 0,
    drift: 0,
    near: 0,
    flat: 0,
    out: 0,
    safe: 0,
    at: 0,
    gate: 0,
    lap: 0,
    lapAt: 0,
    last: 0,
    best: 0,
    split: 0,
    gx: 0,
    gy: 0,
    gz: 0,
    gd: 0,
    gv: 0,
    ga: 0,
    pad: 0,
    hit: 0,
    floor: 0,
  }
  const start = c.pieces.find((p) => p.kind.start)
  if (start) {
    // Staggered pairs behind the line.
    const row = Math.floor(slot / 2),
      p = spot(start, 30 - row * 8 - (slot % 2) * 3.6, slot % 2 ? 2.7 : -2.7)
    lay(b, s, p.x, p.y, p.z, p.tx, p.ty, p.tz, p.nx, p.ny, p.nz)
  } else lay(b, s, 0, landAt(c, 0, 0), 0, 0, 0, -1, 0, 1, 0)
  b.at = Math.max(0, c.way.length - 6)
  b.ga = b.at
  b.gx = b.x
  b.gy = b.y
  b.gz = b.z
  b.gd = Math.atan2(-axes(b).fx, -axes(b).fz)
  return b
}
export function lay(
  b: Body,
  s: Spec,
  x: number,
  y: number,
  z: number,
  tx: number,
  ty: number,
  tz: number,
  nx: number,
  ny: number,
  nz: number,
) {
  face(b, tx, ty, tz, nx, ny, nz)
  const h = settle(s) + 0.02
  b.x = x + nx * h
  b.y = y + ny * h
  b.z = z + nz * h
  b.vx = b.vy = b.vz = b.wx = b.wy = b.wz = 0
  b.c0 = b.c1 = sag(s, 0)
  b.c2 = b.c3 = sag(s, 1)
}
const sag = (s: Spec, axle: number) =>
  (s.mass * gravity * (axle ? s.front : s.rear)) / (s.front + s.rear) / 2 / s.k[axle]

// Accumulators for one substep.
let fx = 0,
  fy = 0,
  fz = 0,
  tx = 0,
  ty = 0,
  tz = 0
function push(b: Body, px: number, py: number, pz: number, x: number, y: number, z: number) {
  fx += x
  fy += y
  fz += z
  const ax = px - b.x,
    ay = py - b.y,
    az = pz - b.z
  tx += ay * z - az * y
  ty += az * x - ax * z
  tz += ax * y - ay * x
}
type Axes = ReturnType<typeof axes>
// Instant change of motion at a point. Returns nothing, mutates the body.
function kick(
  b: Body,
  s: Spec,
  a: Axes,
  px: number,
  py: number,
  pz: number,
  x: number,
  y: number,
  z: number,
  turn = 1,
) {
  b.vx += x / s.mass
  b.vy += y / s.mass
  b.vz += z / s.mass
  const ax = px - b.x,
    ay = py - b.y,
    az = pz - b.z
  const mx = ay * z - az * y,
    my = az * x - ax * z,
    mz = ax * y - ay * x
  spin(b, s, a, mx * turn, my * turn, mz * turn)
}
function spin(b: Body, s: Spec, a: Axes, x: number, y: number, z: number) {
  const p = (x * a.rx + y * a.ry + z * a.rz) / s.ix,
    q = (x * a.ux + y * a.uy + z * a.uz) / s.iy,
    r = (x * a.fx + y * a.fy + z * a.fz) / s.iz
  b.wx += a.rx * p + a.ux * q + a.fx * r
  b.wy += a.ry * p + a.uy * q + a.fy * r
  b.wz += a.rz * p + a.uz * q + a.fz * r
}
// Resistance of the body to an impulse along a direction at a point.
function heft(
  b: Body,
  s: Spec,
  a: Axes,
  px: number,
  py: number,
  pz: number,
  x: number,
  y: number,
  z: number,
) {
  const ax = px - b.x,
    ay = py - b.y,
    az = pz - b.z
  const mx = ay * z - az * y,
    my = az * x - ax * z,
    mz = ax * y - ay * x
  const p = mx * a.rx + my * a.ry + mz * a.rz,
    q = mx * a.ux + my * a.uy + mz * a.uz,
    r = mx * a.fx + my * a.fy + mz * a.fz
  return 1 / s.mass + (p * p) / s.ix + (q * q) / s.iy + (r * r) / s.iz
}
const grip = (x: number, slide: number) =>
  x < 1 ? x * (2 - x) : slide + (1 - slide) / (1 + (x - 1) * (x - 1) * 1.6 + (x - 1) * 0.35)
export const speedOf = (b: Body) => Math.hypot(b.vx, b.vy, b.vz)

function substep(b: Body, i: Input, s: Spec, c: Course, dt: number, locked: boolean) {
  const a = axes(b)
  fx = fz = tx = ty = tz = 0
  fy = -gravity * s.mass
  const v = speedOf(b),
    ahead = b.vx * a.fx + b.vy * a.fy + b.vz * a.fz
  // Air
  const press = v * v
  fx -= s.drag * v * b.vx
  fy -= s.drag * v * b.vy * 0.6
  fz -= s.drag * v * b.vz
  let touch = 0
  const steerCos = Math.cos(b.steer),
    steerSin = Math.sin(b.steer)
  // Engine
  const ratio = b.gear < 0 ? -s.gears[0] * 0.9 : s.gears[Math.min(b.gear, s.gears.length - 1)],
    drivenSpin = (b.s0 + b.s1) * 0.5 * (1 - s.split) + (b.s2 + b.s3) * 0.5 * s.split
  const throttle = locked ? 0 : b.gear < 0 ? i.brake : i.gas,
    stop = b.gear < 0 ? i.gas : i.brake
  const free = Math.abs(drivenSpin * ratio * 30) / Math.PI,
    launch = s.redline * (s.electric ? 0 : 0.5) * throttle
  let rpm = Math.max(s.idle, free, launch)
  if (s.cvt && b.gear >= 0) rpm = mix(s.idle, s.redline * 0.86, clamp(0.35 + throttle * 0.65, 0, 1))
  if (locked) rpm = s.idle + (s.redline * 0.86 - s.idle) * i.gas
  b.rpm += (Math.min(rpm, s.redline * 1.03) - b.rpm) * Math.min(1, dt * (locked ? 7 : 22))
  let drive = 0
  if (b.clutch > 0) b.clutch = Math.max(0, b.clutch - dt)
  else if (throttle > 0) {
    if (s.cvt && b.gear >= 0) {
      // Constant power, limited by the lowest ratio.
      const power = (torqueAt(s, s.redline * 0.84) * s.redline * 0.84 * Math.PI) / 30,
        wheel = Math.max(6, Math.abs(ahead)) / s.radius
      drive = Math.min(power / wheel, torqueAt(s, s.redline * 0.7) * s.gears[0] * 3.4) * throttle
      if (ahead > ((s.redline * Math.PI) / 30 / s.gears[0]) * s.radius) drive = 0
    } else drive = free > s.redline ? 0 : torqueAt(s, rpm) * ratio * throttle * (b.gear < 0 ? 0.7 : 1)
  }
  if (!locked && throttle < 0.05 && !s.cvt && b.gear >= 0)
    drive = -Math.sign(drivenSpin) * Math.min(1, Math.abs(drivenSpin) * 0.2) * s.torque * 0.09 * ratio
  if (b.burst) drive += s.mass * 8.5 * s.radius * (1 - clamp((v - 52) / 22, 0, 1))
  const axle = s.front + s.rear || 1
  for (let j = 0; j < 4; j++) {
    const rear = j > 1 ? 1 : 0,
      side = j % 2 ? 1 : -1,
      along = rear ? -s.rear : s.front,
      high = s.rest + s.radius - sag(s, rear) - s.cg
    const mx = b.x + a.rx * side * s.half + a.ux * high + a.fx * along,
      my = b.y + a.ry * side * s.half + a.uy * high + a.fy * along,
      mz = b.z + a.rz * side * s.half + a.uz * high + a.fz * along
    const reach = s.rest + s.radius
    // Sample under the wheel, not under the mount, so slopes and loops read correctly.
    const px = mx - a.ux * reach * 0.92,
      py = my - a.uy * reach * 0.92,
      pz = mz - a.uz * reach * 0.92
    probe(c, px, py, pz, o)
    const key = springKeys[j],
      spinKey = wheelKeys[j],
      slope = a.ux * o.nx + a.uy * o.ny + a.uz * o.nz
    let squeeze = 0
    if (slope > 0.25) squeeze = reach - (o.dist / slope + reach * 0.92)
    if (squeeze <= 0) {
      b[key] = Math.max(0, b[key] - dt * 2.5)
      // A free wheel follows the engine or the brake.
      const share = rear ? s.split : 1 - s.split
      b[spinKey] += ((drive * share * 0.5 * (1 - s.help * 0.9)) / 2.4) * dt
      b[spinKey] *= 1 - Math.min(1, dt * (0.25 + stop * 14 + (rear ? i.hand * 20 : 0)))
      b[spinKey] = clamp(b[spinKey], -60, 230)
      continue
    }
    touch++
    b.floor = o.surface
    const cx = px - o.nx * o.dist,
      cy = py - o.ny * o.dist,
      cz = pz - o.nz * o.dist
    const ex = cx - b.x,
      ey = cy - b.y,
      ez = cz - b.z
    const vx = b.vx + b.wy * ez - b.wz * ey,
      vy = b.vy + b.wz * ex - b.wx * ez,
      vz = b.vz + b.wx * ey - b.wy * ex
    const vn = vx * o.nx + vy * o.ny + vz * o.nz
    const over = Math.max(0, squeeze - s.travel),
      twin = springKeys[j ^ 1]
    let n =
      s.k[rear] * squeeze +
      s.k[rear] * over * 5 -
      vn * s.c[rear] * (vn < 0 ? 0.9 : 1.15) -
      (over ? vn * s.c[rear] * 1.4 : 0)
    n += s.bar[rear] * clamp(squeeze - b[twin], -0.12, 0.12)
    n = clamp(n, 0, s.mass * gravity * 4)
    b[key] = squeeze
    // Downforce acts through the tyres of each axle. Loops add a little magnet so slower cars stay on.
    const extra =
      0.5 * (press * s.down[rear] + (s.fan * (rear ? s.front : s.rear)) / axle) +
      (o.piece >= 0 && c.pieces[o.piece].kind.loop ? s.mass * 2.2 : 0)
    push(b, cx, cy, cz, o.nx * n, o.ny * n, o.nz * n)
    fx -= o.nx * extra
    fy -= o.ny * extra
    fz -= o.nz * extra
    // Tyre axes on the surface
    let wx = a.fx,
      wy = a.fy,
      wz = a.fz
    if (!rear) {
      wx = a.fx * steerCos + a.rx * steerSin
      wy = a.fy * steerCos + a.ry * steerSin
      wz = a.fz * steerCos + a.rz * steerSin
    }
    const d = wx * o.nx + wy * o.ny + wz * o.nz
    wx -= o.nx * d
    wy -= o.ny * d
    wz -= o.nz * d
    const l = Math.hypot(wx, wy, wz) || 1
    wx /= l
    wy /= l
    wz /= l
    const lx = wy * o.nz - wz * o.ny,
      ly = wz * o.nx - wx * o.nz,
      lz = wx * o.ny - wy * o.nx
    const roll = vx * wx + vy * wy + vz * wz,
      cross = vx * lx + vy * ly + vz * lz
    const heavy = n / ((s.mass * gravity) / 4)
    let mu = s.grip[o.surface] * clamp(1.07 - heavy * 0.07, 0.72, 1.08) * (rear ? s.back : 1)
    if (rear && i.hand) mu *= 0.72
    const peak = s.peak * (o.surface === 1 || o.surface === 3 ? 1.35 : 1)
    const angle = Math.atan2(cross, Math.abs(roll) + 1.6) / peak
    // Wheel spin is stiff, so the slip force is solved implicitly.
    const scale = Math.max(Math.abs(roll), 5) * 0.09,
      share = rear ? s.split : 1 - s.split
    let torque = drive * share * 0.5
    let bite = stop * s.brake * s.mass * gravity * s.radius * 0.56 * (rear ? 1 - s.bias : s.bias)
    // The same help releases the brakes just before a wheel locks.
    const most = mu * n * s.radius * Math.sqrt(Math.max(0.12, 1 - Math.min(1, angle * angle)))
    if (bite > most) bite = mix(bite, most, s.help)
    bite += (rear ? i.hand * s.mass * gravity * s.radius * 0.42 : 0) + (locked ? s.mass * 9 : 0)
    if (torque > 0 && s.help > 0) {
      // Traction help keeps the slip near the peak of the curve.
      if (torque > most * 1.02) torque = mix(torque, most * 1.02, s.help)
      const spare = (b[spinKey] * s.radius - roll) / scale - 1
      if (spare > 0) torque *= 1 - s.help * Math.min(1, spare)
    }
    const inertia = 1.5
    let w = b[spinKey]
    const slipAt = (w: number) => (w * s.radius - roll) / scale
    let sx = slipAt(w),
      total = Math.hypot(sx, angle),
      g = total > 1e-4 ? grip(total, s.slide) / total : 2
    const stiff = mu * n * g * (s.radius / scale)
    const force0 = mu * n * g * sx
    w += (dt * (torque - force0 * s.radius)) / (inertia + dt * stiff * s.radius)
    // Brakes can only stop a wheel, never reverse it.
    const hold = (dt * bite) / (inertia + dt * stiff * s.radius * (total < 1 ? 1 : 0.35))
    w = Math.abs(w) <= hold ? 0 : w - Math.sign(w) * hold
    b[spinKey] = clamp(w, -60, 230)
    sx = slipAt(b[spinKey])
    total = Math.hypot(sx, angle)
    g = total > 1e-4 ? grip(total, s.slide) / total : 2
    let forward = mu * n * g * sx,
      lateral = -mu * n * g * angle
    forward -= clamp(roll * 4, -1, 1) * n * (s.roll + (o.surface === 3 ? 0.055 : o.surface === 1 ? 0.012 : 0))
    if (o.boost) {
      const surge = v < 66 ? s.mass * 3.75 * (c.pieces[o.piece].back ? -1 : 1) : 0
      fx += o.tx * surge
      fy += o.ty * surge
      fz += o.tz * surge
      b.boost = Math.min(100, b.boost + dt * 12)
    }
    // Applying part of the force nearer the centre of mass lowers the roll and avoids flips.
    const arm = 0.62
    push(
      b,
      cx + a.ux * s.cg * arm,
      cy + a.uy * s.cg * arm,
      cz + a.uz * s.cg * arm,
      wx * forward + lx * lateral,
      wy * forward + ly * lateral,
      wz * forward + lz * lateral,
    )
  }
  if (!touch) b.floor = -1
  // Yaw feel: steering bites earlier than the tyres alone would allow, and spins are caught.
  const spinUp = b.wx * a.ux + b.wy * a.uy + b.wz * a.uz,
    across = b.vx * a.rx + b.vy * a.ry + b.vz * a.rz
  b.slip = v > 4 ? Math.atan2(across, Math.abs(ahead)) : 0
  let damp = 0.35
  if (touch) {
    const calm = 0.5 + s.help * 1.1 - i.hand * 0.4
    let yaw = -spinUp * calm
    const wide = Math.abs(b.slip) - 0.62
    if (wide > 0 && Math.sign(spinUp) === Math.sign(b.slip) && !locked)
      yaw -= spinUp * wide * 9 * (0.4 + s.help)
    ty += a.uy * yaw * s.iy
    tx += a.ux * yaw * s.iy
    tz += a.uz * yaw * s.iy
  } else {
    // Air control. Without input the car levels out gently.
    const px = b.wx * a.rx + b.wy * a.ry + b.wz * a.rz,
      rz = b.wx * a.fx + b.wy * a.fy + b.wz * a.fz
    const nose = (i.brake - i.gas * 0.5) * 2.4,
      lean = i.hand ? i.steer * 7 : 0,
      turn = i.hand ? 0 : -i.steer * 2.6
    // Upright error along both horizontal body axes
    const tipX = a.fy,
      tipZ = -a.ry
    const p = (nose - px * 1.7 - tipX * 3.4) * s.ix,
      r = (lean - rz * 2 - tipZ * 6 * (i.hand ? 0.15 : 1)) * s.iz,
      q = (turn - spinUp * 1.4) * s.iy
    tx += a.rx * p + a.fx * r + a.ux * q
    ty += a.ry * p + a.fy * r + a.uy * q
    tz += a.rz * p + a.fz * r + a.uz * q
    damp = 0.1
  }
  b.vx += (fx / s.mass) * dt
  b.vy += (fy / s.mass) * dt
  b.vz += (fz / s.mass) * dt
  spin(b, s, a, tx * dt, ty * dt, tz * dt)
  const keep = Math.max(0, 1 - damp * dt)
  b.wx *= keep
  b.wy *= keep
  b.wz *= keep
  // Shell against the ground, only when it can touch.
  if (touch < 4 || a.uy < 0.75 || b.c0 > s.travel || b.c1 > s.travel || b.c2 > s.travel || b.c3 > s.travel)
    scrape(b, s, a, c)
  rails(b, s, a, c)
  solids(b, s, a, c)
  limit(b)
  b.x += b.vx * dt
  b.y += b.vy * dt
  b.z += b.vz * dt
  const { qx, qy, qz, qw, wx, wy, wz } = b,
    h = dt * 0.5
  b.qx += h * (wx * qw + wy * qz - wz * qy)
  b.qy += h * (wy * qw + wz * qx - wx * qz)
  b.qz += h * (wz * qw + wx * qy - wy * qx)
  b.qw += h * (-wx * qx - wy * qy - wz * qz)
  const l = 1 / Math.hypot(b.qx, b.qy, b.qz, b.qw)
  b.qx *= l
  b.qy *= l
  b.qz *= l
  b.qw *= l
  return touch
}
function limit(b: Body) {
  const w = Math.hypot(b.wx, b.wy, b.wz),
    v = speedOf(b)
  if (w > 9) {
    b.wx *= 9 / w
    b.wy *= 9 / w
    b.wz *= 9 / w
  }
  if (v > 95) {
    b.vx *= 95 / v
    b.vy *= 95 / v
    b.vz *= 95 / v
  }
}
const at: Vec = [0, 0, 0]
const corner = (b: Body, a: Axes, x: number, y: number, z: number) => {
  at[0] = b.x + a.rx * x + a.ux * y + a.fx * z
  at[1] = b.y + a.ry * x + a.uy * y + a.fy * z
  at[2] = b.z + a.rz * x + a.uz * y + a.fz * z
}
// Collision response at `at` along a unit normal. Friction takes a share of the sliding speed.
function bounce(
  b: Body,
  s: Spec,
  a: Axes,
  nx: number,
  ny: number,
  nz: number,
  depth: number,
  back: number,
  rub: number,
  turn = 1,
) {
  const ex = at[0] - b.x,
    ey = at[1] - b.y,
    ez = at[2] - b.z
  const vx = b.vx + b.wy * ez - b.wz * ey,
    vy = b.vy + b.wz * ex - b.wx * ez,
    vz = b.vz + b.wx * ey - b.wy * ex
  const vn = vx * nx + vy * ny + vz * nz
  const push = Math.min(depth, 0.25) * 0.5
  b.x += nx * push
  b.y += ny * push
  b.z += nz * push
  if (vn >= 0) return 0
  const j = (-(1 + (vn < -1.5 ? back : 0)) * vn) / heft(b, s, a, at[0], at[1], at[2], nx, ny, nz)
  const sx = vx - nx * vn,
    sy = vy - ny * vn,
    sz = vz - nz * vn,
    slide = Math.hypot(sx, sy, sz)
  let px = nx * j,
    py = ny * j,
    pz = nz * j
  if (slide > 0.01) {
    const f =
      Math.min(rub * j, slide / heft(b, s, a, at[0], at[1], at[2], sx / slide, sy / slide, sz / slide)) /
      slide
    px -= sx * f
    py -= sy * f
    pz -= sz * f
  }
  kick(b, s, a, at[0], at[1], at[2], px, py, pz, turn)
  return -vn
}
const low = hitOf()
function scrape(b: Body, s: Spec, a: Axes, c: Course) {
  for (let j = 0; j < 8; j++) {
    const roof = j > 3
    corner(
      b,
      a,
      (j % 2 ? 1 : -1) * s.hx * (roof ? 0.7 : 0.92),
      roof ? s.hy * 1.5 - 0.1 : 0.2 - s.cg + s.radius * 0.3,
      (j & 2 ? 1 : -1) * s.hz * (roof ? 0.45 : 0.94),
    )
    probe(c, at[0], at[1], at[2], low, 0.7)
    if (low.dist < 0)
      b.hit = Math.max(b.hit, bounce(b, s, a, low.nx, low.ny, low.nz, -low.dist, 0.12, 0.35, 0.7) * 0.6)
  }
}
function rails(b: Body, s: Spec, a: Axes, c: Course) {
  for (let j = 0; j < 4; j++) {
    corner(b, a, (j % 2 ? 1 : -1) * s.hx, 0, (j & 2 ? 1 : -1) * s.hz * 0.94)
    const over = fence(c, at[0], at[1], at[2], low)
    if (!over) continue
    const side = -Math.sign(low.q)
    // Rails glance rather than grab. Turning is limited so a light touch does not spin the car.
    const v = bounce(b, s, a, low.rx * side, low.ry * side, low.rz * side, over, 0.18, 0.09, 0.42)
    b.hit = Math.max(b.hit, v)
  }
}
export type Ball = {
  x: number
  y: number
  z: number
  r: number
  tall: number
  vx: number
  vz: number
  bounce: number
}
const balls: Ball[] = Array.from({ length: 12 }, () => ({
  x: 0,
  y: 0,
  z: 0,
  r: 0,
  tall: 0,
  vx: 0,
  vz: 0,
  bounce: 0,
}))
const mark = spot(
  {
    kind: { id: '', name: '', group: 'road', long: 1 },
    ox: 0,
    oy: 0,
    oz: 0,
    d: 0,
    flip: 1,
    gain: 0,
    half: 6,
    length: 20,
  } as unknown as Placed,
  0,
  0,
)
// Moving obstacles as spheres, a pure function of the race clock.
export function hazard(p: Placed, clock: number, list = balls): number {
  const kind = p.kind.hazard as Hazard,
    t = clock * tick,
    phase = (p.x * 7 + p.z * 13) % 10
  let n = 0
  const add = (
    s: number,
    q: number,
    up: number,
    r: number,
    tall: number,
    vs: number,
    vq: number,
    bounce: number,
  ) => {
    spot(p, s, q, mark)
    const b = list[n++]
    b.x = mark.x
    b.y = mark.y + up
    b.z = mark.z
    b.r = r
    b.tall = tall
    b.vx = mark.tx * vs + mark.rx * vq
    b.vz = mark.tz * vs + mark.rz * vq
    b.bounce = bounce
  }
  // The second obstacle of a pair trails the first, so a steady car finds the same lane open twice.
  if (kind === 'hammer')
    for (let j = 0; j < 2; j++) {
      const w = 1.4,
        a = Math.sin(t * w + phase - j * 0.9) * 1.05,
        long = 6.4,
        high = 7.6
      add(
        12 + j * 16,
        Math.sin(a) * long,
        high - Math.cos(a) * long,
        1.35,
        1.3,
        0,
        Math.cos(a) * long * Math.cos(t * w + phase - j * 0.9) * 1.05 * w,
        0.7,
      )
    }
  else if (kind === 'spinner') {
    const w = 1.25,
      a = t * w + phase
    // One arm, so the other side of the road is always open.
    for (let j = 1; j <= 3; j++) {
      const d = j * 1.75
      add(
        20 + Math.sin(a) * d,
        Math.cos(a) * d,
        0.75,
        0.62,
        0.7,
        Math.cos(a) * d * w,
        -Math.sin(a) * d * w,
        0.5,
      )
    }
    add(20, 0, 0.75, 0.9, 1.5, 0, 0, 0.5)
  } else if (kind === 'slider')
    for (let j = 0; j < 2; j++) {
      const w = 1.35,
        a = t * w + phase - j * 1.1
      for (const e of [-1, 1])
        add(10 + j * 20, Math.sin(a) * 3.4 + e * 0.95, 0.9, 1.05, 1, 0, Math.cos(a) * 3.4 * w, 0.4)
    }
  return n
}
const discs = [-0.62, 0, 0.62]
function strike(b: Body, s: Spec, a: Axes, q: Ball) {
  for (const k of discs) {
    const px = b.x + a.fx * s.hz * k,
      py = b.y + a.fy * s.hz * k,
      pz = b.z + a.fz * s.hz * k
    if (Math.abs(py - q.y) > q.tall + s.hy) continue
    const dx = px - q.x,
      dz = pz - q.z,
      r = s.hx * 0.96 + q.r,
      d = Math.hypot(dx, dz)
    if (d >= r) continue
    const nx = d > 0.01 ? dx / d : a.fx,
      nz = d > 0.01 ? dz / d : a.fz
    at[0] = px - nx * s.hx
    at[1] = b.y
    at[2] = pz - nz * s.hx
    b.vx -= q.vx
    b.vz -= q.vz
    const hit = bounce(b, s, a, nx, 0, nz, r - d, q.bounce, 0.12, 0.6)
    b.vx += q.vx
    b.vz += q.vz
    if (hit > 1 && q.bounce > 1) {
      b.boost = Math.min(100, b.boost + 6)
      b.vy += 0.6
    }
    b.hit = Math.max(b.hit, hit)
  }
}
const still: Ball = { x: 0, y: 0, z: 0, r: 0, tall: 0, vx: 0, vz: 0, bounce: 0 }
function solids(b: Body, s: Spec, a: Axes, c: Course) {
  const i = grid(b.z) * size + grid(b.x)
  if (grid(b.x) < 0 || grid(b.z) < 0 || grid(b.x) >= size || grid(b.z) >= size) return
  for (const n of c.postCells[i]) {
    const p = c.posts[n]
    if (Math.abs(p.x - b.x) > p.r + 3.4 || Math.abs(p.z - b.z) > p.r + 3.4) continue
    still.x = p.x
    still.z = p.z
    still.r = p.r
    still.y = (p.lo + p.hi) / 2
    still.tall = (p.hi - p.lo) / 2
    still.bounce = p.bounce
    strike(b, s, a, still)
  }
  if (b.safe > 0) return
  for (const n of c.cells[i]) {
    const p = c.pieces[n]
    if (!p.kind.hazard || p.kind.hazard === 'bumper' || Math.abs(b.y - p.oy) > cell / 2) continue
    const count = hazard(p, b.clock)
    for (let j = 0; j < count; j++) strike(b, s, a, balls[j])
  }
}

export function respawn(b: Body, s: Spec, c: Course, roll = true) {
  const fast = roll ? clamp(b.gv, 0, 40) : 0,
    dx = -Math.sin(b.gd),
    dz = -Math.cos(b.gd)
  probe(c, b.gx, b.gy, b.gz, o, 1.5)
  const dy = -(dx * o.nx + dz * o.nz) / Math.max(0.3, o.ny),
    l = Math.hypot(1, dy)
  lay(
    b,
    s,
    b.gx - o.nx * o.dist,
    b.gy - o.ny * o.dist,
    b.gz - o.nz * o.dist,
    dx / l,
    dy / l,
    dz / l,
    o.nx,
    o.ny,
    o.nz,
  )
  b.vx = (dx / l) * fast
  b.vy = (dy / l) * fast
  b.vz = (dz / l) * fast
  for (const k of wheelKeys) b[k] = fast / s.radius
  b.steer = b.flat = b.out = b.burst = b.air = b.drift = b.slip = 0
  b.gear = b.manual ? Math.min(b.gear < 0 ? 0 : b.gear, 2) : 0
  b.safe = 110
  b.at = b.ga
}
export type Event = 'gate' | 'lap' | 'reset' | 'wreck' | 'launch'
export const events: Event[] = []
// One input tick. `events` lists what happened during the last call.
export function step(b: Body, i: Input, s: Spec, c: Course) {
  events.length = 0
  b.hit = 0
  if (b.out > 0) {
    // Fading to the checkpoint. The car keeps coasting for a moment.
    if (--b.out === 0) {
      respawn(b, s, c)
      events.push('reset')
    }
    if (b.hold <= 0) b.clock++
    b.vx *= 0.94
    b.vz *= 0.94
    b.vy *= 0.9
    return
  }
  const locked = b.hold > 0
  if (locked) {
    b.hold--
    // Hold the throttle in the sweet spot while the last light burns for a strong launch.
    if (b.hold < 45) b.rev = i.gas > 0.5 ? b.rev + 1 : 0
    if (b.hold === 0) {
      const good = b.rev > 4 && b.rev < 34
      if (good) {
        b.burst = 1
        b.boost = Math.max(b.boost, 55)
      }
      b.rev = good ? 1 : 0
      events.push('launch')
    }
  } else b.clock++
  if (b.safe > 0) b.safe--
  if (b.near > 0) b.near--
  const { x: x0, y: y0, z: z0 } = b
  const v = speedOf(b),
    a = axes(b),
    ahead = b.vx * a.fx + b.vy * a.fy + b.vz * a.fz
  // Steering. The limit follows speed so the front tyres stay near their peak, plus automatic counter-steer.
  const wheelbase = s.front + s.rear,
    hold =
      Math.atan((wheelbase * s.grip[Math.max(0, b.floor)] * gravity * 1.1) / Math.max(25, v * v)) +
      s.peak * 0.95,
    most = Math.min(0.62, hold) * (i.hand ? 1.25 : 1),
    counter = ahead > 6 ? clamp(b.slip, -0.7, 0.7) * (0.42 + s.help * 0.38) : 0
  const want = clamp(i.steer * most + counter, -0.72, 0.72),
    rate = (3.1 + s.steer * 3.2) * (Math.abs(want) < Math.abs(b.steer) ? 1.5 : 1) * tick
  b.steer += clamp(want - b.steer, -rate, rate)
  // Gears
  if (i.shift && !b.pad) {
    if (!b.manual) b.manual = 1
    const g = clamp(b.gear + i.shift, 0, s.gears.length - 1)
    if (g !== b.gear && b.gear >= 0) {
      b.gear = g
      b.clutch = s.shift
    }
  }
  b.pad = i.shift
  if (locked) b.gear = 0
  else if (b.gear >= 0 && i.brake > 0.3 && i.gas < 0.1 && ahead < 1.2 && b.floor >= 0) b.gear = -1
  else if (b.gear < 0 && (i.gas > 0.1 || ahead > 3)) b.gear = 0
  else if (b.gear >= 0 && !b.manual && !s.cvt && b.clutch <= 0) {
    const spinning = (Math.max(ahead, 0) / s.radius) * (30 / Math.PI),
      now = spinning * s.gears[b.gear]
    if (b.gear < s.gears.length - 1 && now > s.redline * 0.93 && b.floor >= 0) {
      b.gear++
      b.clutch = s.shift
    } else if (b.gear > 0 && spinning * s.gears[b.gear - 1] < s.redline * (i.gas > 0.6 ? 0.76 : 0.6)) {
      b.gear--
      b.clutch = s.shift * 0.4
    }
  }
  // Spring boost
  b.burst = b.boost > 0 && !locked && (i.boost || b.rev > 0) ? 1 : 0
  if (b.burst) b.boost = Math.max(0, b.boost - (b.rev ? 0.9 : 0.62))
  if (b.rev > 0 && !locked && ++b.rev > 40) b.rev = 0
  let touch = 0
  for (let n = 0; n < 2; n++) touch = substep(b, i, s, c, tick / 2, locked)
  if (touch) {
    // Landing pays for the flight.
    if (b.air > 24) b.boost = Math.min(100, b.boost + Math.min(22, b.air * 0.25))
    b.air = 0
  } else b.air++
  const sliding = Math.abs(b.slip) > 0.16 && Math.abs(b.slip) < 1.25 && v > 9 && touch > 1
  if (sliding && !locked) {
    const gain = Math.abs(b.slip) * v * 0.055
    b.drift += gain
    b.boost = Math.min(100, b.boost + gain * 0.42)
  } else if (b.drift > 0 && b.air < 3) b.drift = Math.max(0, b.drift - 1.5 - b.drift * 0.05)
  // Upside down, stuck or swimming
  const bad = a.uy < 0.2 && (b.floor !== 0 || touch < 3) && v < 9
  // Falling short of a landing ramp ends the attempt quickly.
  const under = touch && b.floor === 3 && c.way.length ? c.pieces[c.way[b.at].piece] : undefined,
    pit = !!under?.kind.gap && locate(under, b.x, b.y, b.z, o) && o.hole
  b.flat = bad ? b.flat + 1 : pit ? b.flat + 3 : Math.max(0, b.flat - 2)
  if (b.y < water - 0.2 && landAt(c, b.x, b.z) < water - 0.3) {
    b.out = 34
    events.push('wreck')
  } else if (b.flat > 55 || Math.abs(b.x) > 372 || Math.abs(b.z) > 372 || b.y < -30 || b.y > 160) {
    b.out = 20
    events.push('wreck')
  } else if (i.reset && !locked && b.clock > 30 && b.safe < 70) b.out = 14
  if (
    !Number.isFinite(
      b.x +
        b.y +
        b.z +
        b.vx +
        b.vy +
        b.vz +
        b.wx +
        b.wy +
        b.wz +
        b.qx +
        b.qw +
        b.s0 +
        b.s1 +
        b.s2 +
        b.s3 +
        b.rpm,
    )
  ) {
    for (const k of Object.keys(b) as (keyof Body)[]) if (!Number.isFinite(b[k])) b[k] = 0
    b.rpm = s.idle
    respawn(b, s, c, false)
    events.push('wreck')
  }
  follow(b, c, x0, y0, z0)
}
// Advance the route marker and the checkpoints.
function follow(b: Body, c: Course, px: number, py: number, pz: number) {
  const { way, gates } = c,
    n = way.length
  if (!n) return
  b.at = Math.min(b.at, n - 1)
  const far = (k: number) => {
    const w = way[((k % n) + n) % n]
    return (w.x - b.x) ** 2 + ((w.y - b.y) * 1.4) ** 2 + (w.z - b.z) ** 2
  }
  let best = far(b.at)
  for (const dir of [1, -1])
    for (let j = 0; j < 6; j++) {
      const d = far(b.at + dir)
      if (d >= best) break
      best = d
      b.at = (b.at + dir + n) % n
    }
  if (!gates.length || b.hold > 0) return
  b.gate %= gates.length
  const g = gates[b.gate],
    side = (x: number, y: number, z: number) => (x - g.x) * g.tx + (y - g.y) * g.ty + (z - g.z) * g.tz
  const d1 = side(b.x, b.y, b.z)
  if (d1 < 0 || d1 > 5) return
  const d0 = side(px, py, pz)
  if (d0 >= 0 || Math.abs((b.x - g.x) * g.rx + (b.z - g.z) * g.rz) > g.half + 2.5 || Math.abs(b.y - g.y) > 6)
    return
  // Sub-tick crossing time gives fair photo finishes.
  const t = b.clock - d1 / Math.max(0.01, d1 - d0),
    start = b.gate === 0
  b.at = b.ga = g.at
  b.gx = g.x
  b.gy = g.y + 0.3
  b.gz = g.z
  b.gd = Math.atan2(-g.tx, -g.tz)
  b.gv = g.rush
  b.split = (t - b.lapAt) * tick
  if (start) {
    if (b.lap > 0) {
      b.last = (t - b.lapAt) * tick
      if (!b.best || b.last < b.best) b.best = b.last
      events.push('lap')
    }
    b.lap++
    b.lapAt = b.lap === 1 ? 0 : t
    if (b.lap === 1) b.lapAt = 0
  } else events.push('gate')
  b.gate = (b.gate + 1) % gates.length
}
// Distance driven in laps, for the ranking.
export function progress(b: Body, c: Course) {
  if (!c.gates.length) return 0
  const next = c.gates[b.gate],
    prev = c.gates[(b.gate + c.gates.length - 1) % c.gates.length],
    leg = b.gate === 0 ? c.length - prev.s : next.s - prev.s,
    done = clamp((c.way[b.at]?.s ?? 0) - prev.s, 0, leg)
  if (b.lap === 0) return (prev.s + done) / c.length - 1
  return b.lap - 1 + (prev.s + done) / c.length
}
// Two cars as three discs each. `share` is how much of the push the first car receives.
export function bump(a: Body, sa: Spec, b: Body, sb: Spec, both = true) {
  if (a.safe > 0 || b.safe > 0 || a.out > 0 || b.out > 0) return 0
  const dx = a.x - b.x,
    dy = a.y - b.y,
    dz = a.z - b.z,
    near = sa.hz + sb.hz + 0.6
  if (dx * dx + dz * dz > near * near || Math.abs(dy) > 1.7) return 0
  const p = axes(a),
    q = axes(b)
  let deep = 0,
    nx = 0,
    nz = 0,
    cx = 0,
    cz = 0
  for (const i of discs)
    for (const j of discs) {
      const ax = a.x + p.fx * sa.hz * i,
        az = a.z + p.fz * sa.hz * i,
        bx = b.x + q.fx * sb.hz * j,
        bz = b.z + q.fz * sb.hz * j
      const x = ax - bx,
        z = az - bz,
        d = Math.hypot(x, z),
        r = sa.hx + sb.hx
      if (r - d > deep) {
        deep = r - d
        nx = d > 0.01 ? x / d : 1
        nz = d > 0.01 ? z / d : 0
        cx = bx + nx * sb.hx
        cz = bz + nz * sb.hx
      }
    }
  if (!deep) return 0
  const part = sb.mass / (sa.mass + sb.mass),
    fix = Math.min(deep, 0.3) * 0.55
  a.x += nx * fix * (both ? part : 1)
  a.z += nz * fix * (both ? part : 1)
  if (both) {
    b.x -= nx * fix * (1 - part)
    b.z -= nz * fix * (1 - part)
  }
  const y = (a.y + b.y) / 2
  const va = point(a, cx, y, cz),
    vb = point(b, cx, y, cz),
    vn = (va[0] - vb[0]) * nx + (va[1] - vb[1]) * nz
  if (vn >= 0) return 0
  const j = Math.min(
    (-1.45 * vn) / (heft(a, sa, p, cx, y, cz, nx, 0, nz) + heft(b, sb, q, cx, y, cz, nx, 0, nz)),
    Math.min(sa.mass, sb.mass) * 9,
  )
  // Contact turns the cars but never tips them.
  shove(a, sa, p, cx, cz, nx * j, nz * j)
  if (both) shove(b, sb, q, cx, cz, -nx * j, -nz * j)
  a.hit = Math.max(a.hit, -vn)
  if (both) b.hit = Math.max(b.hit, -vn)
  return -vn
}
const point = (b: Body, x: number, y: number, z: number): [number, number] => {
  const ex = x - b.x,
    ey = y - b.y,
    ez = z - b.z
  return [b.vx + b.wy * ez - b.wz * ey, b.vz + b.wx * ey - b.wy * ex]
}
function shove(b: Body, s: Spec, a: Axes, x: number, z: number, jx: number, jz: number) {
  b.vx += jx / s.mass
  b.vz += jz / s.mass
  const yaw = ((z - b.z) * jx - (x - b.x) * jz) * 0.55
  const add = clamp(yaw / s.iy, -2.2, 2.2)
  b.wx += a.ux * add
  b.wy += a.uy * add
  b.wz += a.uz * add
}
