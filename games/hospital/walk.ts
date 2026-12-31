// One movement step for a crew member. The server and the predicting client run the same code.
import { eject, type P } from './map'

export const radius = 0.3
export type Body = P & {
  vx: number
  vz: number
  yaw: number
  run: boolean
  wind: number // stamina 0..1
  load: number // 0..1 slowdown from pushing or carrying
  pace: number // speed multiplier from shoes and coffee
  lock: boolean // hands on a patient
}
export type Step = { mx: number; mz: number; yaw: number; run: boolean }
export const body = (x: number, z: number): Body => ({
  x,
  z,
  vx: 0,
  vz: 0,
  yaw: 0,
  run: false,
  wind: 1,
  load: 0,
  pace: 1,
  lock: false,
})
const approach = (v: number, to: number, by: number) => (v < to ? Math.min(to, v + by) : Math.max(to, v - by))
export function walk(b: Body, i: Step, dt: number) {
  if (b.lock) {
    b.vx = b.vz = 0
    b.run = false
    return
  }
  const l = Math.hypot(i.mx, i.mz),
    k = l > 1 ? 1 / l : 1,
    s = Math.sin(i.yaw),
    c = Math.cos(i.yaw)
  b.run = i.run && l > 0.1 && b.wind > 0.02
  b.wind = Math.max(0, Math.min(1, b.wind + (b.run ? -dt / 9 : dt / 5)))
  const speed = (b.run ? 5.6 : 3.4) * (1 - b.load) * b.pace,
    tx = (c * i.mx * k - s * i.mz * k) * speed,
    tz = (-s * i.mx * k - c * i.mz * k) * speed
  const grip = (l > 0.1 ? 26 : 34) * dt
  b.vx = approach(b.vx, tx, grip)
  b.vz = approach(b.vz, tz, grip)
  const from = { x: b.x, z: b.z }
  b.x += b.vx * dt
  b.z += b.vz * dt
  eject(b, radius)
  // Lose the speed that a wall absorbed.
  if (dt > 0) {
    const rx = (b.x - from.x) / dt,
      rz = (b.z - from.z) / dt
    if (Math.abs(rx) < Math.abs(b.vx)) b.vx = rx
    if (Math.abs(rz) < Math.abs(b.vz)) b.vz = rz
  }
  if (l > 0.1) {
    const want = Math.atan2(-tx, -tz),
      d = Math.atan2(Math.sin(want - b.yaw), Math.cos(want - b.yaw))
    b.yaw += d * Math.min(1, dt * 14)
  }
}
export const pack = (seq: number, i: Step) =>
  [seq, i.mx.toFixed(2), i.mz.toFixed(2), i.yaw.toFixed(3), i.run ? 1 : 0].join()
export function unpack(text: string): { seq: number; step: Step } | undefined {
  const v = text.split(',').map(Number)
  if (v.length !== 5 || !v.every(Number.isFinite) || !Number.isInteger(v[0]) || v[0] < 1) return
  const lim = (n: number) => Math.max(-1, Math.min(1, n))
  return { seq: v[0], step: { mx: lim(v[1]), mz: lim(v[2]), yaw: v[3] % 6.2832, run: v[4] === 1 } }
}
// Quantise exactly like the packet, so prediction and server agree bit for bit.
export const tidy = (i: Step): Step => unpack(pack(1, i))!.step
