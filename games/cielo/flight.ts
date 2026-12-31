// Flight model shared by the server, the bots and the local prediction.
import { clamp } from '../common/net'
import { aircraft, CEILING, LIMIT, type Point } from './track'

export type Quat = { qx: number; qy: number; qz: number; qw: number }
export type Flight = Point &
  Quat & {
    vx: number
    vy: number
    vz: number
    v: number
    wp: number // pitch, roll and yaw rates
    wr: number
    wy: number
    throttle: number
    boost: number
    burn: boolean
    brake: boolean
    drift: number
    stall: boolean
    overload: number
    rollTimer: number
    rollReady: number
    rollDir: number
    returning: boolean
    model: number
    wound: number
  }
export type Stick = {
  x: number // bank right
  y: number // pull up
  power: number
  burn: boolean
  brake: boolean
  roll: number
  aim: Point | null // world direction, replaces x and y
}
export const idle = (): Stick => ({ x: 0, y: 0, power: 0, burn: false, brake: false, roll: 0, aim: null })
export const ROLL = 0.72

export const forward = (q: Quat) => ({
  x: -2 * (q.qx * q.qz + q.qw * q.qy),
  y: -2 * (q.qy * q.qz - q.qw * q.qx),
  z: -(1 - 2 * (q.qx * q.qx + q.qy * q.qy)),
})
export const right = (q: Quat) => ({
  x: 1 - 2 * (q.qy * q.qy + q.qz * q.qz),
  y: 2 * (q.qx * q.qy + q.qw * q.qz),
  z: 2 * (q.qx * q.qz - q.qw * q.qy),
})
export const above = (q: Quat) => ({
  x: 2 * (q.qx * q.qy - q.qw * q.qz),
  y: 1 - 2 * (q.qx * q.qx + q.qz * q.qz),
  z: 2 * (q.qy * q.qz + q.qw * q.qx),
})
export const dot = (a: Point, b: Point) => a.x * b.x + a.y * b.y + a.z * b.z
export const span = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)
export const unit = (x: number, y: number, z: number) => {
  const d = Math.hypot(x, y, z) || 1
  return { x: x / d, y: y / d, z: z / d }
}
export const toward = (a: Point, b: Point) => unit(b.x - a.x, b.y - a.y, b.z - a.z)
export const headingOf = (f: Point) => Math.atan2(f.x, -f.z)
export function facing(heading: number): Quat {
  return { qx: 0, qy: Math.sin(-heading / 2), qz: 0, qw: Math.cos(heading / 2) }
}
function spin(q: Quat, x: number, y: number, z: number, world = false) {
  const a = Math.hypot(x, y, z)
  if (a < 1e-9) return
  const s = Math.sin(a / 2) / a,
    bx = x * s,
    by = y * s,
    bz = z * s,
    bw = Math.cos(a / 2)
  const { qx, qy, qz, qw } = q,
    m = world ? -1 : 1
  q.qx = qw * bx + qx * bw + m * (qy * bz - qz * by)
  q.qy = qw * by + qy * bw + m * (qz * bx - qx * bz)
  q.qz = qw * bz + qz * bw + m * (qx * by - qy * bx)
  q.qw = qw * bw - qx * bx - qy * by - qz * bz
  const n = 1 / Math.hypot(q.qx, q.qy, q.qz, q.qw)
  q.qx *= n
  q.qy *= n
  q.qz *= n
  q.qw *= n
}
export function launch(p: Point, heading: number, model: number, v = 68): Flight {
  return {
    x: p.x,
    y: p.y,
    z: p.z,
    ...facing(heading),
    vx: Math.sin(heading) * v,
    vy: 0,
    vz: -Math.cos(heading) * v,
    v,
    wp: 0,
    wr: 0,
    wy: 0,
    throttle: 0.55,
    boost: 100,
    burn: false,
    brake: false,
    drift: 0,
    stall: false,
    overload: 1,
    rollTimer: 0,
    rollReady: 0,
    rollDir: 1,
    returning: false,
    model,
    wound: 1,
  }
}
export function fly(f: Flight, s: Stick, dt: number) {
  const m = aircraft[f.model],
    n = forward(f),
    r = right(f),
    u = above(f)
  let { x, y, aim, burn } = s
  const out = Math.hypot(f.x, f.z)
  if (out > LIMIT) f.returning = true
  else if (out < LIMIT - 160) f.returning = false
  if (f.returning) aim = unit(-f.x, (130 - f.y) * 0.6, -f.z)
  else if (f.y > CEILING) aim = unit(n.x, -0.45, n.z)

  f.throttle = clamp(f.throttle + s.power * dt * 0.8, 0, 1)
  f.brake = s.brake
  f.burn = burn && !f.brake && f.boost > (f.burn ? 0.5 : 10)
  f.boost = clamp(f.boost + dt * (f.burn ? -24 : 10), 0, 100)
  f.rollTimer = Math.max(0, f.rollTimer - dt)
  f.rollReady = Math.max(0, f.rollReady - dt)
  if (s.roll && f.rollReady <= 0) {
    f.rollTimer = ROLL
    f.rollReady = 1.5
    f.rollDir = -Math.sign(s.roll)
  }

  const flat = Math.hypot(n.x, n.z),
    bank = Math.atan2(-r.y, u.y)
  let pitch: number, roll: number, yaw: number
  if (aim) {
    // Bank until the target sits above the nose, then pull.
    const side = dot(aim, r),
      lift = dot(aim, u),
      ahead = dot(aim, n),
      off = Math.acos(clamp(ahead, -1, 1))
    const hard = clamp((off - 0.035) / 0.16, 0, 1)
    let want = Math.atan2(side, lift)
    // Small push-overs are quicker than rolling inverted.
    if (off < 0.5 && lift < 0 && Math.abs(side) < -lift * 0.7) want = 0
    roll = clamp((want * hard - bank * (1 - hard) * clamp(flat * 1.6 - 0.4, 0, 1)) * 2.6, -1, 1)
    pitch = clamp(Math.atan2(lift, Math.max(0.05, ahead)) * 4.2, -0.6, 1) * (ahead < 0 && lift < 0 ? 0.3 : 1)
    if (ahead < 0) pitch = Math.max(pitch, 0.9)
    pitch *= 1 - 0.55 * hard * clamp(Math.abs(want) - 0.6, 0, 1)
    yaw = clamp(side * 3.4, -1, 1)
  } else {
    const level = clamp(flat * 1.7 - 0.5, 0, 1)
    const target = x * 1.2 * (1 - 0.25 * Math.abs(y))
    // Upright recovery waits while a loop is being pulled.
    const recover = Math.abs(x) > 0.05 ? 1 : 1 - Math.min(1, Math.abs(y) * 1.4)
    roll = clamp((target - bank) * 2.4, -1, 1) * level * recover
    if (level < 0.4) roll += x * (1 - level)
    const pull = Math.abs(x) * 0.86 * clamp(Math.sin(bank) * Math.sign(x), 0, 1)
    pitch = clamp(y + pull * (1 - 0.5 * Math.abs(y)), -0.6, 1)
    const hold = level * (1 - Math.min(1, Math.abs(y) * 2))
    yaw = x * 0.3
    if (Math.abs(x) > 0.05) yaw += clamp((pull * u.y + n.y * 2.6) * Math.sign(x), -0.9, 0.9) * hold
  }
  const loose = f.brake && f.v > 36 && Math.abs(pitch) > 0.45 ? 1 : 0
  f.drift += (loose - f.drift) * (1 - Math.exp(-dt * (loose ? 5 : 2.6)))
  if (f.drift < 0.001) f.drift = 0
  const grip = clamp(f.v / m.corner, 0.3, 1) * clamp((m.corner * 1.75) / f.v, 0.62, 1) * f.wound
  const ease = (k: number) => 1 - Math.exp(-dt * k)
  // Releasing or reversing a physical stick arrests the bank promptly. The
  // direction-seeking autopilot already supplies its own easing.
  const settle = !aim && Math.abs(x) + Math.abs(y) < 0.12 ? 1 : 0
  const reverse = !aim && roll * f.wr < 0 && Math.abs(roll) > 0.4
  f.wp += (pitch * m.turn * grip * (1 + f.drift * 0.95) - f.wp) * ease(6.5 + settle * 4)
  f.wr += (roll * m.roll * (0.45 + 0.55 * grip) - f.wr) * ease(reverse ? 11 : 7.5)
  f.wy += (yaw * 0.42 * grip * (1 + f.drift) - f.wy) * ease(6 + settle * 4)
  spin(f, f.wp * dt, -f.wy * dt, -f.wr * dt)

  // Speed is energy: turns spend it, dives return it.
  const demand = 36 + f.throttle * (m.speed - 36) + (f.burn ? 48 : 0) + (f.y < 14 ? 8 : 0)
  const nose = forward(f)
  let pushed = (demand - f.v) * (f.burn ? 0.85 : f.v > demand ? 0.34 : 0.5)
  pushed -= Math.abs(f.wp) * f.v * 0.082 + nose.y * 15 + f.drift * 13
  if (f.brake) pushed -= (f.v - 26) * 0.75
  f.v = clamp(f.v + pushed * dt, 14, 195)
  f.stall = f.v < 32
  if (f.stall) {
    const fall = (32 - f.v) * 0.075
    spin(f, nose.z * fall * dt, 0, -nose.x * fall * dt, true)
  }
  const speed = Math.hypot(f.vx, f.vy, f.vz) || 1,
    hold = ease((6.5 - 5.7 * f.drift) * clamp(f.v / 40, 0.35, 1)),
    d = unit(
      f.vx / speed + (nose.x - f.vx / speed) * hold,
      f.vy / speed + (nose.y - f.vy / speed) * hold,
      f.vz / speed + (nose.z - f.vz / speed) * hold,
    )
  f.vx = d.x * f.v
  f.vy = d.y * f.v
  f.vz = d.z * f.v
  f.x += f.vx * dt
  f.y += f.vy * dt
  f.z += f.vz * dt
  if (f.stall) f.y -= (32 - f.v) * 0.5 * dt
  if (f.rollTimer > 0) {
    const push = Math.sin((f.rollTimer / ROLL) * Math.PI) * -46 * f.rollDir * dt,
      side = unit(-nose.z, 0, nose.x)
    f.x += side.x * push
    f.z += side.z * push
  }
  f.overload = Math.hypot(1, (f.wp * f.v) / 15, (f.wy * f.v) / 15)
}
// Where to shoot so that a round meets a moving target.
export function lead(from: Point, to: Point & { vx: number; vy: number; vz: number }, speed: number) {
  // Solve |offset + velocity*t| = speed*t. The HUD, pilot and authoritative
  // cannon use the same intercept, including fast crossing shots.
  const x = to.x - from.x,
    y = to.y - from.y,
    z = to.z - from.z
  const a = speed * speed - to.vx * to.vx - to.vy * to.vy - to.vz * to.vz
  const b = x * to.vx + y * to.vy + z * to.vz,
    c = x * x + y * y + z * z
  const d = b * b + a * c
  const divisor = d >= 0 ? Math.sqrt(d) - b : 0
  const t = divisor > 1e-6 ? c / divisor : 0
  return { x: to.x + to.vx * t, y: to.y + to.vy * t, z: to.z + to.vz * t }
}
// `key` holds one tick of input as text because game packets carry flat fields.
export const pack = (seq: number, s: Stick) =>
  [
    seq,
    s.x.toFixed(2),
    s.y.toFixed(2),
    s.power,
    +s.burn + +s.brake * 2,
    s.roll,
    ...(s.aim ? [s.aim.x.toFixed(3), s.aim.y.toFixed(3), s.aim.z.toFixed(3)] : []),
  ].join()
export function unpack(text: string): { seq: number; stick: Stick } | null {
  const v = text.split(',').map((p) => (p === '' ? NaN : Number(p)))
  if ((v.length !== 6 && v.length !== 9) || !v.every(Number.isFinite)) return null
  if (!Number.isInteger(v[0]) || v[0] < 0 || v[0] > 1e7) return null
  return {
    seq: v[0],
    stick: {
      x: clamp(v[1], -1, 1),
      y: clamp(v[2], -1, 1),
      power: clamp(v[3], -1, 1),
      burn: !!(v[4] & 1),
      brake: !!(v[4] & 2),
      roll: Math.sign(v[5]),
      aim: v.length === 9 && Math.hypot(v[6], v[7], v[8]) > 0.1 ? unit(v[6], v[7], v[8]) : null,
    },
  }
}
