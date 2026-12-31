import { clamp } from '../common/net'
import { bounds, clear, nearby, wallHeight, type P } from './map'

export const objects = {
  duck: { name: 'Dr. Quack', verb: 'Squeak', radius: 0.105 },
  ball: { name: 'Foam ball', verb: 'Dribble', radius: 0.115 },
  bear: { name: 'Nurse Teddy', verb: 'Hug', radius: 0.16 },
  cup: { name: 'Coffee mug', verb: 'Sip', radius: 0.083 },
  bell: { name: 'Desk bell', verb: 'Ring', radius: 0.068 },
  heart: { name: 'Stress heart', verb: 'Squeeze', radius: 0.09 },
} as const
export type ObjectKind = keyof typeof objects
const homes: [ObjectKind, number, number, number][] = [
  ['duck', 1.58, 0.94, 3.83],
  ['ball', 1.58, 0.94, 4.22],
  ['cup', -3.1, 1.065, 8.47],
  ['bell', -4.97, 1.065, 8.55],
  ['heart', -3.49, 0.765, -0.24],
  ['bear', -9.43, 0.765, -0.24],
  ['bear', 13.38, 0, 12.24],
  ['ball', 16.08, 0, 11.81],
  ['cup', 15.94, 0.765, -8.78],
  ['duck', -12.23, 0.765, 7.48],
]
export const makeObjects = () =>
  homes.map(([kind, x, y, z], i) => ({
    kind,
    x,
    y: y + objects[kind].radius,
    z,
    yaw: i < 2 ? 2.3 : 0,
    vx: 0,
    vy: 0,
    vz: 0,
    owner: '',
    moving: false,
    used: -1,
  }))
export type Item = ReturnType<typeof makeObjects>[number]

export function closestItem(items: Item[], body: P, look: number) {
  let best: Item | undefined,
    score = 2.55
  for (const obj of items) {
    if (obj.owner) continue
    const x = obj.x - body.x,
      z = obj.z - body.z,
      d = Math.hypot(x, z) || 0.001
    if (d > 2.1 || clear(body.x, body.z, x / d, z / d, d, 0.045) < d) continue
    const off = 1 + (x * Math.sin(look) + z * Math.cos(look)) / d
    const priority = d + off * 0.85
    if (priority < score) {
      score = priority
      best = obj
    }
  }
  return best
}

// Release at arm's length, clamped to the near side of walls and counters.
export function release(obj: Item, body: P, yaw: number, pitch = 0, speed = 0, reach = 0.7) {
  const r = objects[obj.kind].radius,
    dx = -Math.sin(yaw),
    dz = -Math.cos(yaw)
  let d = clear(body.x, body.z, dx, dz, clamp(reach, 0.38, 1), r + 0.01)
  while (d > 0 && surface(body.x + dx * d, body.z + dz * d, r) === wallHeight) d = Math.max(0, d - 0.05)
  obj.owner = ''
  obj.x = body.x + dx * d
  obj.z = body.z + dz * d
  obj.y = Math.max(surface(obj.x, obj.z, r) + r, 1.21 - Math.sin(pitch) * d)
  obj.vx = speed * Math.cos(pitch) * dx
  obj.vz = speed * Math.cos(pitch) * dz
  obj.vy = speed * (0.28 - Math.sin(pitch))
  obj.moving = true
}

function surface(x: number, z: number, radius: number) {
  if (x < bounds.x0 + radius || x > bounds.x1 - radius || z < bounds.z0 + radius || z > bounds.z1 - radius)
    return wallHeight
  let y = 0
  for (const box of nearby(x, z)) {
    const dx = x - clamp(x, box.x0, box.x1),
      dz = z - clamp(z, box.z0, box.z1)
    if (dx * dx + dz * dz < radius * radius) y = Math.max(y, box.height ?? wallHeight)
  }
  return y
}

export function fly(obj: Item, dt: number) {
  if (!obj.moving || obj.owner) return false
  const r = objects[obj.kind].radius,
    bounce = obj.kind === 'ball' ? 0.77 : obj.kind === 'bear' ? 0.12 : 0.3
  const x = obj.x + obj.vx * dt,
    z = obj.z + obj.vz * dt
  if (surface(x, obj.z, r) > obj.y - r + 0.001) obj.vx *= -bounce
  else obj.x = x
  if (surface(obj.x, z, r) > obj.y - r + 0.001) obj.vz *= -bounce
  else obj.z = z
  obj.yaw += (obj.vx - obj.vz) * dt
  obj.vy -= 9.81 * dt
  obj.y += obj.vy * dt
  if (obj.y > wallHeight - r) {
    obj.y = wallHeight - r
    obj.vy = -Math.abs(obj.vy) * bounce
  }
  const min = surface(obj.x, obj.z, r) + r
  if (obj.y > min) return false
  const hit = obj.vy < -1.6
  obj.y = min
  obj.vy = obj.vy < -0.6 ? -obj.vy * bounce : 0
  obj.vx *= 0.75
  obj.vz *= 0.75
  if (Math.hypot(obj.vx, obj.vz, obj.vy) < 0.13) obj.moving = false
  return hit
}
