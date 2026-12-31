import { clamp, distance, gap } from '../common/net'
import { bit, direction, eyes, idle, norm, plus, type Field, type Input } from './blocks'
import { edge, kits, type Unit, type V } from './map'

const size = edge * 2 + 1
export type Route = (u: V) => { x: number; z: number }
// A shared ground-level flood fill keeps bots navigating through real doors and fresh breaches.
const grids = new WeakMap<Field, { at: number; blocked: Uint8Array }>()
function walls(field: Field) {
  const old = grids.get(field)
  if (old && old.at === field.broken) return old.blocked
  const blocked = new Uint8Array(size * size)
  for (const q of field.blocks) {
    if (!field.alive[q.i] || q.y - q.h / 2 >= 1.7) continue
    for (let a = Math.ceil(q.x - q.w / 2 - 0.52); a <= q.x + q.w / 2 + 0.52; a++) {
      if (Math.abs(a) >= edge) continue
      for (let b = Math.ceil(q.z - q.d / 2 - 0.52); b <= q.z + q.d / 2 + 0.52; b++)
        if (Math.abs(b) < edge) blocked[edge + a + (edge + b) * size] = 1
    }
  }
  grids.set(field, { at: field.broken, blocked })
  return blocked
}
// Closest street cell to a moving target, on a coarse grid so routes can be shared.
export function openCell(field: Field, x: number, z: number) {
  const blocked = walls(field),
    cx = clamp(Math.round(x / 5) * 5, 2 - edge, edge - 2),
    cz = clamp(Math.round(z / 5) * 5, 2 - edge, edge - 2)
  for (let r = 0; r < 9; r++)
    for (let i = -r; i <= r; i++)
      for (const [a, b] of [
        [cx + i, cz - r],
        [cx + i, cz + r],
        [cx - r, cz + i],
        [cx + r, cz + i],
      ])
        if (Math.max(Math.abs(a), Math.abs(b)) < edge && !blocked[edge + a + (edge + b) * size]) return [a, b]
  return [cx, cz]
}
// `most` stops the search early for targets that move.
export function flowField(field: Field, [x, z]: number[], most = Infinity): Route {
  const blocked = walls(field)
  const start = edge + x + (edge + z) * size,
    queue = [start],
    next = new Int32Array(size * size)
  next[start] = start
  for (let i = 0; i < queue.length && i < most; i++) {
    const p = queue[i]
    for (const idx of [p - 1, p + 1, p - size, p + size]) {
      if (idx <= 0 || idx >= next.length || idx % size === 0 || idx % size === size - 1) continue
      if (blocked[idx] || next[idx]) continue
      next[idx] = p
      queue.push(idx)
    }
  }
  return (u) => {
    const cx = Math.round(u.x) + edge,
      cz = Math.round(u.z) + edge
    // Look a few cells ahead for smoother turns, and recover from a blocked cell.
    for (const [ox, oz] of [
      [0, 0],
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      let idx = next[cx + ox + (cz + oz) * size]
      if (!idx) continue
      if (!ox && !oz) idx = next[idx] || idx
      return { x: (idx % size) - edge, z: Math.floor(idx / size) - edge }
    }
    return { x, z }
  }
}
export const levels = [
  { name: 'Recruit', damage: 0.34, error: 0.075, react: 0.75, turn: 2.6, tools: 0.1 },
  { name: 'Regular', damage: 0.52, error: 0.042, react: 0.45, turn: 4, tools: 0.35 },
  { name: 'Veteran', damage: 0.8, error: 0.022, react: 0.24, turn: 6.5, tools: 0.8 },
]
export type Mind = {
  look: number // next perception update
  foe: string
  seen: number // when the current target was first seen
  last?: V
  cover?: { x: number; z: number; until: number }
  strafe: number
  tool: number
  stuck: number
  seed: number
  pull: number // holds the grapple until this time
  nextPull: number
  nextCall: number
  retreat?: { goal: number[]; until: number }
}
export const mind = (seed: number): Mind => ({
  look: seed * 0.03,
  foe: '',
  seen: 0,
  strafe: seed % 2 ? 1 : -1,
  tool: 6 + seed * 2,
  stuck: 0,
  seed,
  pull: 0,
  nextPull: 9 + seed * 2.3,
  nextCall: 0,
})
export function think(
  u: Unit,
  m: Mind,
  all: Unit[],
  field: Field,
  route: Route,
  goal: number[],
  t: number,
  dt: number,
  skill: number,
  precise = false,
): Input {
  const level = levels[skill],
    out = idle(u),
    origin = eyes(u),
    kit = kits[u.kit]
  let foe = all.find((v) => v.id === m.foe && v.respawn <= 0)
  if (t >= m.look) {
    m.look = t + 0.13
    const list = all
      .filter((v) => v.team !== u.team && v.respawn <= 0 && v.protect <= 0 && distance(v, u) < 58)
      .sort((a, b) => distance(a, u) - distance(b, u))
    const next = list.find((v) => field.sees(origin, eyes(v)))
    if (next?.id !== foe?.id) {
      m.seen = t
      m.strafe = Math.sin(t * 7 + m.seed) > 0 ? 1 : -1
    }
    foe = next
    m.foe = next?.id ?? ''
    if (next) m.last = { x: next.x, y: next.y, z: next.z }
    // Hurt or empty: break the line of sight, then return to the fight.
    const weak = u.hp < 42 || (u.reload > 0.5 && !!foe)
    if (weak && foe && (!m.cover || m.cover.until < t)) {
      for (let k = 0; k < 10; k++) {
        const a = m.seed + k * 2.4,
          r = 3 + (k % 3) * 2
        const p = { x: u.x + Math.cos(a) * r, y: u.y + 1.2, z: u.z + Math.sin(a) * r }
        if (Math.abs(p.x) > edge - 1 || Math.abs(p.z) > edge - 1) continue
        if (field.sees({ ...origin, y: u.y + 1.2 }, p) && !field.sees(p, eyes(foe))) {
          m.cover = { x: p.x, z: p.z, until: t + 2.4 }
          break
        }
      }
      if (!m.cover || m.cover.until < t) m.cover = { x: u.x, z: u.z, until: t + 1 }
    }
  }
  const [gx, gz] = goal,
    home = Math.hypot(gx - u.x, gz - u.z),
    phase = t + m.seed * 31.9
  let tx = gx,
    tz = gz
  if (precise && home < 4.6) {
    tx = gx
    tz = gz
  } else if (m.cover && m.cover.until > t && distance(m.cover, u) > 0.5) {
    tx = m.cover.x
    tz = m.cover.z
  } else if (home < 4.6) {
    tx = gx + Math.cos(phase * 0.67) * 3
    tz = gz + Math.sin(phase * 0.52) * 3
  } else {
    const n = route(u)
    tx = n.x
    tz = n.z
  }
  let dx = tx - u.x,
    dz = tz - u.z
  const l = Math.max(0.1, Math.hypot(dx, dz))
  dx /= l
  dz /= l
  let want = Math.atan2(dx, -dz),
    pitch = 0
  if (foe) {
    const p = eyes(foe),
      d = Math.max(0.5, distance(foe, u)),
      settle = Math.exp(-(t - m.seen) * 0.9)
    const wobble = level.error * (0.55 + settle * 1.8 + (foe.move > 6.5 ? 0.6 : 0))
    want = Math.atan2(foe.x - u.x, u.z - foe.z) + Math.sin(phase * 3.1) * wobble
    pitch = Math.atan2(p.y - origin.y - 0.32, d) + Math.cos(phase * 4.3) * wobble * 0.5
    // Circle the target instead of standing still.
    if (!(precise && home < 5) && (home < 12 || d < 14)) {
      if (Math.sin(phase * 1.3) > 0.93) m.strafe *= -1
      dx += Math.cos(want) * m.strafe * 0.8
      dz += Math.sin(want) * m.strafe * 0.8
    }
  } else if (m.last && Math.sin(phase * 0.4) > 0.6) want = Math.atan2(m.last.x - u.x, u.z - m.last.z)
  const turn = clamp(gap(want, u.aim), -dt * level.turn, dt * level.turn)
  out.aim = Math.atan2(Math.sin(u.aim + turn), Math.cos(u.aim + turn))
  out.up = u.up + clamp(pitch - u.up, -dt * 3, dt * 3)
  const s = Math.max(1, Math.hypot(dx, dz))
  out.x = (dx * Math.cos(out.aim) + dz * Math.sin(out.aim)) / s
  out.y = (dx * Math.sin(out.aim) - dz * Math.cos(out.aim)) / s
  if (foe && t - m.seen > level.react && Math.abs(gap(want, out.aim)) < 0.12) {
    const d = distance(foe, u)
    const burst = kit.pellets > 1 ? d < 15 : Math.sin(phase * (d > 25 ? 5 : 3)) > (d > 25 ? 0.2 : -0.45)
    if (burst && d < kit.range) out.bits |= bit.fire
    if (d > 16) out.bits |= bit.ads
    if (u.charge <= 0 && t > m.tool && d > 8 && d < 26) {
      m.tool = t + 9
      if (Math.sin(phase * 91) * 0.5 + 0.5 < level.tools) {
        out.bits |= bit.tool
        out.up += 0.12
      }
    }
  } else if (!foe) {
    if (home > 14 && (!m.cover || m.cover.until < t)) out.bits |= bit.sprint
    if (u.ammo < kit.max * 0.4) out.bits |= bit.reload
    if (home > 18 && u.move > 6.4 && Math.sin(phase * 1.9) > 0.985) out.bits |= bit.slide
  }
  // Blocked by a wall: hop or shoot through it.
  m.stuck = u.move < 1.2 && home > 4 ? m.stuck + dt : 0
  if (m.stuck > 0.5 && u.grounded) out.bits |= bit.jump
  if (m.stuck > 1.2) {
    const wall = field.probe(origin, direction(out.aim, 0), 3).b
    if (wall?.limit) out.bits |= bit.fire
  }
  return out
}
type Danger = V & { r: number; owner: string }
// Storm habits on top of normal movement: dodge circles, reel in, call lightning.
export function weatherSense(
  u: Unit,
  m: Mind,
  i: Input,
  all: Unit[],
  field: Field,
  goal: number[],
  strikes: Danger[],
  t: number,
  skill: number,
) {
  const foe = all.find((v) => v.id === m.foe && v.respawn <= 0),
    home = Math.hypot(goal[0] - u.x, goal[1] - u.z)
  const danger = u.dry ? undefined : strikes.find((s) => Math.hypot(s.x - u.x, s.z - u.z) < s.r + 0.8)
  if (danger && (danger.owner !== u.id || skill)) {
    const dx = u.x - danger.x || 0.3,
      dz = u.z - danger.z || 0.2,
      l = Math.hypot(dx, dz)
    i.x = (dx * Math.cos(i.aim) + dz * Math.sin(i.aim)) / l
    i.y = (dx * Math.sin(i.aim) - dz * Math.cos(i.aim)) / l
    i.bits |= bit.sprint
  }
  if (u.volt >= 100 && t > m.nextCall) {
    m.nextCall = t + [0.5, 0.2, 0.12][skill]
    // Anyone in the open within reach, the carrier first.
    const from = eyes(u)
    const target = all
      .filter((v) => v.team !== u.team && v.respawn <= 0 && v.protect <= 0 && !v.dry && distance(v, u) < 58)
      .sort((a, b) => Number(b.core) - Number(a.core) || distance(a, u) - distance(b, u))
      .slice(0, 3)
      .find((v) => {
        const x = v.x + v.vx * 0.28 * skill,
          z = v.z + v.vz * 0.28 * skill,
          d = Math.hypot(x - u.x, z - u.z),
          aim = Math.atan2(x - u.x, u.z - z),
          tilt = Math.atan2(v.y + 0.1 - from.y, d)
        // The crosshair has to reach the ground near them.
        if (d < 5 || field.probe(from, direction(aim, tilt), d).dist < d - 3) return false
        i.aim = aim
        i.up = tilt
        return true
      })
    if (target) {
      i.bits |= bit.strike
      m.nextCall = t + [40, 26, 18][skill]
    }
  }
  if (t < m.pull) i.bits |= bit.grapple
  else if (
    u.grounded &&
    u.volt >= (u.core ? 45 : 50) &&
    (u.core || (m.seed % 2 === 1 && u.volt < 72)) && // keep a nearly full meter for lightning
    home > 15 &&
    t > m.nextPull &&
    (!foe || u.core)
  ) {
    m.nextPull = t + 1.2
    for (const up of [0.42, 0.24, 0.1]) {
      const hit = field.probe(eyes(u), direction(i.aim, up), 40)
      if (!hit.b || hit.dist < 11 || hit.end.y < 2) continue
      i.up = up
      i.bits |= bit.grapple
      m.pull = t + 0.95
      m.nextPull = t + 9 + (m.seed % 4) * 2
      break
    }
  }
  return i
}
export const apart = (a: V, b: V) => norm(plus(a, b, -1))
