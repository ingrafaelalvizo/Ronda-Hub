// Ship handling. The pilot's browser and the server's own pilots run the same step, so both obey the same limits.
import { clamp } from '../common/net'
import { hulls, upgrades, type Fit, type V3 } from './data'

export type Quat = [number, number, number, number]
export type Flight = {
  x: number
  y: number
  z: number
  q: Quat
  vx: number
  vy: number
  vz: number
  thr: number // 0..1
  spin: V3 // pitch, yaw, roll rates
  fuel: number // seconds of boost left
  roll: number // barrel roll in progress, seconds with direction
}
export type Stick = {
  pitch: number
  yaw: number
  roll: number
  thr: number // -1..1 change of throttle
  boost: boolean
  drift: boolean // keep momentum while turning
  side: number // strafe thrusters
}
export const still: Stick = { pitch: 0, yaw: 0, roll: 0, thr: 0, boost: false, drift: false, side: 0 }
export type Spec = {
  speed: number
  boost: number
  turn: number
  fuel: number
  hp: number
  shield: number
  damage: number
}
export function specOf(fit: Pick<Fit, 'hull' | 'levels'>): Spec {
  const h = hulls[fit.hull],
    l = fit.levels,
    k = (u: keyof typeof upgrades) => 1 + upgrades[u].step * (l[u] ?? 0)
  return {
    speed: h.speed * k('engine'),
    boost: h.boost * k('engine'),
    turn: h.turn * k('engine'),
    fuel: h.fuel * k('tank'),
    hp: h.hp * k('armor'),
    shield: h.shield * k('shield'),
    damage: k('power'),
  }
}
// Broken parts cost speed and agility. Bits follow ShipModel.parts: wings, engines, fins, guns.
export function worn(s: Spec, lost: number, hurt: number): Spec {
  let n = 0
  for (let i = 0; i < 4; i++) if (lost & (1 << i)) n++
  return {
    ...s,
    speed: s.speed * (1 - n * 0.1),
    boost: s.boost * (1 - n * 0.14),
    turn: s.turn * (1 - n * 0.09),
    damage: s.damage * (lost & 8 ? 0.8 : 1) * (hurt > 0.75 ? 0.9 : 1),
  }
}

export const qmul = (a: Quat, b: Quat): Quat => [
  a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
  a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
  a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
  a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
]
export const unit = (q: Quat): Quat => {
  const l = Math.hypot(...q) || 1
  return [q[0] / l, q[1] / l, q[2] / l, q[3] / l]
}
export function turn(q: Quat, x: number, y: number, z: number): V3 {
  const [a, b, c, w] = q,
    tx = 2 * (b * z - c * y),
    ty = 2 * (c * x - a * z),
    tz = 2 * (a * y - b * x)
  return [x + w * tx + b * tz - c * ty, y + w * ty + c * tx - a * tz, z + w * tz + a * ty - b * tx]
}
export const back = (q: Quat, x: number, y: number, z: number) => turn([-q[0], -q[1], -q[2], q[3]], x, y, z)
export const ahead = (q: Quat) => turn(q, 0, 0, -1)
// Rotation that looks along a direction with +y up.
export function facing(dx: number, dy: number, dz: number): Quat {
  const yaw = Math.atan2(-dx, -dz),
    pitch = Math.atan2(dy, Math.hypot(dx, dz))
  return qmul([0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)], [Math.sin(pitch / 2), 0, 0, Math.cos(pitch / 2)])
}
export const flight = (x: number, y: number, z: number, q: Quat = [0, 0, 0, 1], fuel = 10): Flight => ({
  x,
  y,
  z,
  q,
  vx: 0,
  vy: 0,
  vz: 0,
  thr: 0,
  spin: [0, 0, 0],
  fuel,
  roll: 0,
})
export const rollTime = 0.75
export function fly(f: Flight, s: Stick, spec: Spec, dt: number) {
  f.thr = clamp(f.thr + s.thr * dt * 0.75, 0, 1)
  const boost = s.boost && f.fuel > 0
  if (boost) f.fuel = Math.max(0, f.fuel - dt)
  else if (!s.boost) f.fuel = Math.min(spec.fuel, f.fuel + dt * 0.55)
  // Ships turn best at two thirds throttle and hardly at all during a boost.
  const grip = boost ? 0.45 : 1 - Math.abs(f.thr - 0.6) * 0.45,
    want: V3 = [
      clamp(s.pitch, -1, 1) * spec.turn * grip,
      clamp(s.yaw, -1, 1) * spec.turn * 0.82 * grip,
      clamp(s.roll, -1, 1) * 2.6,
    ],
    ease = 1 - Math.exp(-dt * (3.2 + spec.turn * 2.4))
  for (let i = 0; i < 3; i++) f.spin[i] += (want[i] - f.spin[i]) * ease
  let roll = f.spin[2],
    side = s.side * spec.speed * 0.28
  if (f.roll) {
    const dir = Math.sign(f.roll)
    roll += (dir * Math.PI * 2) / rollTime
    side -= dir * spec.speed * 0.55
    f.roll -= dir * dt
    if (Math.sign(f.roll) !== dir) f.roll = 0
  }
  const h = dt / 2
  f.q = unit(qmul(f.q, [f.spin[0] * h, f.spin[1] * h, roll * h, 1]))
  const speed = boost ? spec.boost : spec.speed * f.thr,
    d = ahead(f.q),
    r = side ? turn(f.q, 1, 0, 0) : [0, 0, 0],
    k = 1 - Math.exp(-dt * (s.drift ? 0.25 : boost ? 1.7 : 2.3))
  f.vx += (d[0] * speed + r[0] * side - f.vx) * k
  f.vy += (d[1] * speed + r[1] * side - f.vy) * k
  f.vz += (d[2] * speed + r[2] * side - f.vz) * k
  f.x += f.vx * dt
  f.y += f.vy * dt
  f.z += f.vz * dt
}
// Stick that turns the nose toward a point, for the autopilot and every AI pilot.
export function steer(
  f: Flight,
  x: number,
  y: number,
  z: number,
  hard = 1,
): Stick & { off: number; far: number } {
  const dx = x - f.x,
    dy = y - f.y,
    dz = z - f.z,
    far = Math.hypot(dx, dy, dz) || 1,
    l = back(f.q, dx / far, dy / far, dz / far),
    off = Math.acos(clamp(-l[2], -1, 1))
  // Behind the ship: commit to one side instead of wobbling.
  const yaw = Math.abs(l[0]) < 0.02 && l[2] > 0 ? 1 : -l[0],
    k = l[2] > 0 ? 3 : 2.6 * hard
  const up = back(f.q, 0, 1, 0)
  return {
    ...still,
    pitch: clamp(l[1] * k, -1, 1),
    yaw: clamp(yaw * k, -1, 1),
    roll: clamp(off < 0.5 ? -up[0] * 0.9 : -l[0] * -0.5, -1, 1),
    off,
    far,
  }
}
// Where to aim so a shot meets a moving target.
export function lead(from: V3, to: V3, vel: V3, speed: number): V3 {
  let t = Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]) / speed
  for (let i = 0; i < 2; i++)
    t =
      Math.hypot(to[0] + vel[0] * t - from[0], to[1] + vel[1] * t - from[1], to[2] + vel[2] * t - from[2]) /
      speed
  return [to[0] + vel[0] * t, to[1] + vel[1] * t, to[2] + vel[2] * t]
}
// Distance from a point to the hull, treated as a capsule along its length.
export function hullGap(f: Flight, length: number, radius: number, x: number, y: number, z: number) {
  const l = back(f.q, x - f.x, y - f.y, z - f.z),
    thick = Math.min(radius, length * 0.3),
    half = Math.max(0, length / 2 - thick),
    c = clamp(l[2], -half, half)
  return Math.hypot(l[0], l[1], l[2] - c) - thick
}
