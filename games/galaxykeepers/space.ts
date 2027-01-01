// The open star system: ship handling, asteroid belts and salvage pods. Shared by the server and the client.
import { rng } from '../common/net'
import { level, orbitScale, places, type Place } from './data'
import type { V } from './ground'

export type Ship = V & {
  frame: number
  paint: number
  guns: number[] // nose, dorsal, belly
  yaw: number
  pitch: number
  roll: number
  speed: number
  throttle: number
  boost: boolean
  fuel: number
  hull: number
  dest: string
  auto: boolean
  pilot: string // sitting at the helm
  helm: string // player the captain trusts with the helm, '' for the captain
}
export const newShip = (): Ship => ({
  frame: 0,
  paint: 0,
  guns: [0, 0, 0],
  x: -60 * orbitScale,
  y: 6 * orbitScale,
  z: 170 * orbitScale,
  yaw: 0.72,
  pitch: 0,
  roll: 0,
  speed: 0,
  throttle: 0,
  boost: false,
  fuel: 100,
  hull: 100,
  dest: 'moss',
  auto: false,
  pilot: '',
  helm: '',
})
export const topSpeed = (up: number[]) => 64 * (1 + level(up, 'engine') * 0.25)
export const forward = (s: { yaw: number; pitch: number }): V => ({
  x: -Math.sin(s.yaw) * Math.cos(s.pitch),
  y: Math.sin(s.pitch),
  z: -Math.cos(s.yaw) * Math.cos(s.pitch),
})
// Turn rate from the pilot's view offset. The client applies the same value to keep the view steady.
export const turnRate = (offset: number, most = 1.05) => Math.max(-most, Math.min(most, offset * 2.1))
export type Rock = V & { r: number; n: number }
export const rocks: Rock[] = (() => {
  const r = rng(77123),
    out: Rock[] = []
  // Two loose belts between the worlds.
  for (let i = 0; i < 190; i++) {
    const belt = i % 2,
      a = r() * 6.283,
      d = (belt ? 980 : 500) + (r() - 0.5) * 150
    const q = {
      x: (Math.cos(a) * d - 60) * orbitScale,
      y: (r() - 0.5) * 120 * orbitScale,
      z: (Math.sin(a) * d - 260) * orbitScale,
      r: 5 + r() ** 2 * 20,
      n: Math.floor(r() * 5),
    }
    if (places.some((p) => Math.hypot(p.at[0] - q.x, p.at[1] - q.y, p.at[2] - q.z) < p.size + 90)) continue
    if (Math.hypot(q.x + 60 * orbitScale, q.z - 170 * orbitScale) < 90) continue
    out.push(q)
  }
  return out
})()
export const pods: V[] = (() => {
  const r = rng(4242)
  return Array.from({ length: 12 }, (_, i) => {
    const q = rocks[Math.floor(((i + 0.5) / 12) * rocks.length)]
    return { x: q.x + (r() - 0.5) * 30, y: q.y + q.r + 16 + r() * 8, z: q.z + (r() - 0.5) * 30 }
  })
})()
export const reach = (p: Place) => p.size + (p.kind === 'fuel' ? 70 : 105)
// Inside this distance the world pulls the ship in and the landing starts on its own.
export const entry = (p: Place) => (p.kind === 'fuel' ? 0 : p.size + 46)
export const gapTo = (s: V, p: Place) => Math.hypot(p.at[0] - s.x, p.at[1] - s.y, p.at[2] - s.z)
export const nearPlace = (s: V) => places.find((p) => gapTo(s, p) < reach(p))
export type Stick = { x: number; y: number; throttle: number; boost: boolean }
const ease = (v: number, to: number, k: number) => v + (to - v) * k
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
// Moves the ship. Returns the rock it hit, if any.
export function fly(s: Ship, stick: Stick | undefined, up: number[], dt: number) {
  const top = topSpeed(up)
  let x = 0,
    y = 0
  s.boost = false
  if (stick) {
    x = turnRate(stick.x)
    y = turnRate(stick.y, 0.8)
    s.throttle = Math.max(0, Math.min(1, s.throttle + stick.throttle * dt * 0.9))
    s.boost = stick.boost && s.throttle > 0.2 && s.fuel > 0
  } else if (s.auto) {
    const p = places.find((q) => q.id === s.dest)
    if (!p) s.auto = false
    else {
      const dx = p.at[0] - s.x,
        dy = p.at[1] - s.y,
        dz = p.at[2] - s.z,
        far = Math.hypot(dx, dy, dz)
      // Steer around rocks that sit on the course.
      let lift = 0
      const f = forward(s)
      for (const q of rocks) {
        const ax = q.x - s.x,
          ay = q.y - s.y,
          az = q.z - s.z,
          t = ax * f.x + ay * f.y + az * f.z
        if (t < 0 || t > 150) continue
        const side = Math.hypot(ax - f.x * t, ay - f.y * t, az - f.z * t)
        if (side < q.r + 16) lift = Math.max(lift, 0.55)
      }
      x = turnRate(wrap(Math.atan2(-dx, -dz) - s.yaw), 0.9)
      y = turnRate(Math.asin(dy / (far || 1)) + lift - s.pitch, 0.8)
      s.throttle = ease(s.throttle, far < reach(p) + 60 ? 0.3 : 0.92, dt * 2)
    }
  }
  if (s.fuel <= 0) s.throttle = Math.min(s.throttle, 0.14)
  s.yaw = wrap(s.yaw + x * dt)
  s.pitch = Math.max(-1.1, Math.min(1.1, s.pitch + y * dt))
  s.roll = ease(s.roll, x * 0.55, Math.min(1, dt * 3))
  s.speed = ease(s.speed, s.throttle * top * (s.boost ? 2.4 : 1), Math.min(1, dt * (s.boost ? 1.6 : 1.1)))
  const f = forward(s)
  s.x += f.x * s.speed * dt
  s.y += f.y * s.speed * dt
  s.z += f.z * s.speed * dt
  s.fuel = Math.max(0, s.fuel - (s.throttle * 0.19 + (s.boost ? 0.88 : 0)) * dt)
  // Worlds push the ship away softly.
  for (const p of places) {
    const d = gapTo(s, p),
      min = p.size + (p.kind === 'fuel' ? 16 : 24)
    if (d >= min || !d) continue
    const k = min / d
    s.x = p.at[0] + (s.x - p.at[0]) * k
    s.y = p.at[1] + (s.y - p.at[1]) * k
    s.z = p.at[2] + (s.z - p.at[2]) * k
    s.speed *= 0.9
  }
  const edge = Math.hypot(s.x, s.y, s.z)
  if (edge > 2300 * orbitScale) {
    s.x *= (2300 * orbitScale) / edge
    s.y *= (2300 * orbitScale) / edge
    s.z *= (2300 * orbitScale) / edge
  }
  for (const q of rocks) {
    const dx = s.x - q.x,
      dy = s.y - q.y,
      dz = s.z - q.z,
      d = Math.hypot(dx, dy, dz),
      min = q.r + 6.5
    if (d >= min) continue
    const k = (min + 1) / (d || 1)
    s.x = q.x + dx * k
    s.y = q.y + dy * k
    s.z = q.z + dz * k
    return q
  }
}
