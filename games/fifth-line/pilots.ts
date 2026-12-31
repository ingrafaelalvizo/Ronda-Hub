import { K, add, clamp, eye, len, sub, surface, unit, v } from './shared'
import type { Actor, Input, MapData } from './shared'

export function pilotInput(map: MapData, actors: Map<string, Actor>, a: Actor, now: number): Input {
  const i = Number(a.id.slice(-1))
  const t = now * 0.001 + 3.4 * i
  const start = eye(a)
  let nearest = Infinity
  let target
  let station
  for (const other of actors.values()) {
    if (other === a || !other.hp || (!other.bot && !other.seq)) continue
    if (
      !other.bot &&
      Math.max(Math.abs(other.p.x), Math.abs(other.p.z)) > 50 &&
      (!station || len(sub(station.p, a.p)) > len(sub(other.p, a.p)))
    )
      station = other
    const diff = sub(eye(other), start)
    const range = len(diff)
    const cost = range * (other.bot ? 1.4 : 1)
    if (cost < nearest && surface(map, start, unit(diff)) >= range) {
      target = other
      nearest = cost
    }
  }
  const phase = t % [3.7, 4.6, 3][i]
  const attack = !!target && phase > 1.1
  const patrol = v(13 * Math.sin(t * 0.62), 16, 13 * Math.cos(t * 0.62))
  if (station) {
    patrol.x += station.p.x * 0.91
    patrol.z += station.p.z * 0.91
    patrol.y = Math.min(44, Math.max(20, station.p.y + 9))
  }
  const goal = attack ? add(eye(target!), target!.vel, -0.1) : patrol
  const d = sub(goal, start)
  const distance = Math.max(1, len(d))
  // Delay tracking and leave enough angular error for a moving player to dodge.
  const yaw = Math.atan2(-d.x, -d.z) + (attack ? Math.sin(t * 2.3) * (0.024 + i * 0.004) : 0)
  const slope = attack ? d.y - 0.38 + 0.51 * Math.sin(t * 4) : d.y
  const pitch = clamp(Math.atan2(slope, Math.hypot(d.x, d.z)), -1.5, 1.5)
  let keys = !attack || distance > 18 ? K.fwd : distance < 7 ? K.back : 0
  if (attack) {
    keys |= Math.sin(t * 1.8) > 0 ? K.left : K.right
    if (phase > 1.48 && Math.abs(Math.sin(a.yaw - yaw)) < 0.16 && distance < 52) keys |= K.shot | K.aim
  } else {
    keys |= i === 1 ? K.second : K.rope
    if (a.grounded || a.run) keys |= K.jump
    if (phase < 0.58 && a.p.y < 12) keys |= K.thrust
  }
  if (a.p.y < 0 && !a.grounded) keys |= K.thrust | K.rope
  if (a.needsBolt) keys |= K.cock
  return { seq: a.seq + 1, life: a.life, keys, yaw, pitch, time: now }
}
