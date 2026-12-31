// Walking around the garage. The client moves itself, the server checks the result with the same walls.
import { carBox, compressor, furniture, hoseLength, room, type RoleId } from './data'
import { underCar, type State } from './rules'

export type Walker = { x: number; z: number; vx: number; vz: number }
export const radius = 0.27
export const speeds: Record<RoleId, number> = {
  all: 3.4,
  magnet: 3.4,
  muscle: 3,
  goggles: 3.4,
  skater: 6.4,
  hose: 3.4,
  boss: 3.6,
}
const solid = Object.keys(furniture).map((k) => furniture[k])
export function blocked(s: Pick<State, 'lift'>, x: number, z: number, r = radius) {
  if (x < -room.x + r || x > room.x - r || z < room.z0 + r) return true
  // The big door is open, but the street belongs to the cars.
  if (z > room.z1 - r + (Math.abs(x) < 2.7 ? 1.6 : 0)) return true
  const hit = (b: readonly number[]) => x > b[0] - r && x < b[2] + r && z > b[1] - r && z < b[3] + r
  if (s.lift < 1.45 && hit(carBox)) return true
  return solid.some(hit)
}
export function walk(
  s: State,
  w: Walker,
  role: RoleId,
  mx: number,
  mz: number,
  yaw: number,
  o: { low: boolean; load: number },
  dt: number,
) {
  const l = Math.hypot(mx, mz),
    k = l > 1 ? 1 / l : 1,
    speed = speeds[role] * (o.low ? 0.5 : 1) * (1 - o.load * 0.3),
    sin = Math.sin(yaw),
    cos = Math.cos(yaw)
  const tx = (cos * mx - sin * mz) * k * speed,
    tz = (-sin * mx - cos * mz) * k * speed
  const wet = s.puddles.some((p) => Math.hypot(p.x - w.x, p.z - w.z) < p.r)
  const grip = 1 - Math.exp(-dt * (role === 'skater' ? (l > 0.1 ? 2.6 : 0.9) : wet ? 1.1 : 13))
  w.vx += (tx - w.vx) * grip
  w.vz += (tz - w.vz) * grip
  let bump = 0
  const n = Math.max(1, Math.ceil((Math.hypot(w.vx, w.vz) * dt) / 0.12))
  for (let i = 0; i < n; i++) {
    const x = w.x + (w.vx * dt) / n,
      z = w.z + (w.vz * dt) / n
    if (!blocked(s, x, w.z)) w.x = x
    else {
      bump = Math.max(bump, Math.abs(w.vx))
      w.vx *= role === 'skater' ? -0.45 : 0
    }
    if (!blocked(s, w.x, z)) w.z = z
    else {
      bump = Math.max(bump, Math.abs(w.vz))
      w.vz *= role === 'skater' ? -0.45 : 0
    }
  }
  if (role === 'hose') {
    const dx = w.x - compressor[0],
      dz = w.z - compressor[2],
      d = Math.hypot(dx, dz)
    if (d > hoseLength) {
      const x = compressor[0] + (dx / d) * hoseLength,
        z = compressor[2] + (dz / d) * hoseLength
      if (!blocked(s, x, z)) {
        w.x = x
        w.z = z
      }
      w.vx -= (dx / d) * 2.4
      w.vz -= (dz / d) * 2.4
      bump = Math.max(bump, 1.5)
    }
  }
  return { bump, wet: wet && Math.hypot(w.vx, w.vz) > 0.6 }
}
export const crouches = (s: State, w: Walker) => s.lift > 0.9 && s.lift < 1.5 && underCar(w)
