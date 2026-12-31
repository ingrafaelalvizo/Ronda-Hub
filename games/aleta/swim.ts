import { clamp, distance, gap } from '../common/net'
import { mapX, mapZ, pools, tunnels, type Point, type Swimmer } from './lagoon'

// One movement step, shared by the server and the client prediction.
export type Stroke = Point & { quiet: boolean; sprint: boolean }
export const timers = [
  'skill',
  'tired',
  'raft',
  'vibe',
  'stun',
  'guard',
  'dive',
  'pulse',
  'bite',
  'scan',
  'charge',
  'cooldownBite',
  'cooldown',
  'emerge',
  'boost',
  'leap',
  'slam',
  'slow',
  'sting',
  'blind',
  'marked',
  'drag',
  'nip',
] as const
export const wane = (p: Swimmer, dt: number) => {
  for (const k of timers) p[k] = Math.max(0, p[k] - dt)
}
export const girth = (shark: boolean) => (shark ? 1.5 : 0.78)
export const flying = (p: Swimmer) => p.lost || p.safe
export function swim(p: Swimmer, o: Stroke, dt: number, sea: number[][]): 'crash' | 'jet' | undefined {
  const long = Math.hypot(o.x, o.z),
    len = Math.min(1, long),
    x = long ? o.x / long : 0,
    z = long ? o.z / long : 0
  if (flying(p)) {
    const ease = Math.min(1, dt * 4)
    p.vx += (x * len * 19 - p.vx) * ease
    p.vz += (z * len * 19 - p.vz) * ease
    if (len > 0.1) p.dir += clamp(gap(Math.atan2(x, z), p.dir), -dt * 6, dt * 6)
    p.x = clamp(p.x + p.vx * dt, -mapX, mapX)
    p.z = clamp(p.z + p.vz * dt, -mapZ, mapZ)
    return
  }
  if (p.stun || p.bleed) {
    p.vx = p.vz = 0
    return
  }
  const fast = p.shark && p.tired > 0,
    air = p.leap > 0
  p.silent = !p.shark && !p.raft && o.quiet
  p.sprint = !p.shark && !p.raft && !p.silent && o.sprint && len > 0.3 && p.air > (p.sprint ? 0 : 0.18)
  p.air = clamp(p.air + dt * (p.sprint ? -0.3 : len > 0.3 ? 0.13 : 0.24), 0, 1)
  let speed = p.shark
    ? fast
      ? 25
      : air
        ? 18
        : p.dive
          ? 13
          : 9.6
    : p.raft
      ? 13
      : p.silent
        ? 4.5
        : p.sprint
          ? 10.6
          : 7.18
  if (!fast && !air) {
    speed *= p.pace
    if (p.boost) speed *= 1.52
    if (p.slow) speed *= 0.55
    if (p.part >= 0) speed *= 0.78
    if (p.drag) speed *= 0.62
  }
  const forced = fast || air
  if (len) {
    const turn = dt * (forced ? 1.4 : p.shark ? 7 : 15)
    p.dir += clamp(gap(Math.atan2(x, z), p.dir), -turn, turn)
  }
  const m = forced ? speed : speed * len,
    ease = Math.min(1, dt * (forced ? 14 : p.shark ? (len ? 4.6 : 2.4) : len ? 7.5 : 3.6))
  p.vx += ((forced ? Math.sin(p.dir) : x) * m - p.vx) * ease
  p.vz += ((forced ? Math.cos(p.dir) : z) * m - p.vz) * ease
  p.x += dt * p.vx
  p.z += dt * p.vz
  if (!p.dive && !air)
    for (const v of pools) {
      const d = distance(p, v)
      if (d >= 6.3) continue
      const dx = (v.x - p.x) / Math.max(0.2, d),
        dz = (v.z - p.z) / Math.max(0.2, d)
      p.x += dt * (dx * 1.72 - dz * 2.28)
      p.z += dt * (dz * 1.72 + dx * 2.28)
    }
  let event: 'crash' | 'jet' | undefined
  if (!p.boost && !p.bleed && tunnels.some((t) => distance(p, t) < 2.31)) {
    p.boost = 2.4
    event = 'jet'
  }
  if (!air)
    for (const [u, v, size] of sea) {
      const dx = p.x - u,
        dz = p.z - v,
        d = Math.hypot(dx, dz) || 0.01,
        r = size + girth(p.shark)
      if (d >= r) continue
      p.x = u + (dx / d) * r
      p.z = v + (dz / d) * r
      // Slide along the shore: remove only the inward part of the velocity.
      const into = (p.vx * dx + p.vz * dz) / d
      if (into < 0) {
        p.vx -= (dx / d) * into
        p.vz -= (dz / d) * into
      }
      if (fast && into < -9) {
        p.stun = 1.5
        p.tired = p.bite = p.vx = p.vz = 0
        event = 'crash'
      }
    }
  p.x = clamp(p.x, -mapX, mapX)
  p.z = clamp(p.z, -mapZ, mapZ)
  return event
}

// Flow field over a coarse grid, so bots find a way around any island.
const cell = 2,
  cols = Math.ceil((mapX * 2) / cell) + 1,
  rows = Math.ceil((mapZ * 2) / cell) + 1
export class Nav {
  private solid = new Uint8Array(cols * rows)
  private far = new Int16Array(cols * rows)
  private queue = new Int32Array(cols * rows)
  constructor(
    readonly sea: number[][],
    readonly clear: number,
  ) {
    for (let j = 0; j < rows; j++)
      for (let i = 0; i < cols; i++) this.solid[j * cols + i] = Number(this.hit(this.at(i, j)))
  }
  private at = (i: number, j: number) => ({ x: i * cell - mapX, z: j * cell - mapZ })
  private hit = (p: Point) => this.sea.some(([x, z, d]) => Math.hypot(p.x - x, p.z - z) < d + this.clear)
  private near(p: Point) {
    const i = clamp(Math.round((p.x + mapX) / cell), 0, cols - 1),
      j = clamp(Math.round((p.z + mapZ) / cell), 0, rows - 1)
    let best = j * cols + i,
      min = 1e9
    if (!this.solid[best]) return best
    for (let v = Math.max(0, j - 4); v <= Math.min(rows - 1, j + 4); v++)
      for (let u = Math.max(0, i - 4); u <= Math.min(cols - 1, i + 4); u++) {
        const d = distance(this.at(u, v), p)
        if (this.solid[v * cols + u] || d >= min) continue
        min = d
        best = v * cols + u
      }
    return best
  }
  clearLine(a: Point, b: Point) {
    const dx = b.x - a.x,
      dz = b.z - a.z,
      l = dx * dx + dz * dz || 1
    return !this.sea.some(([x, z, d]) => {
      const f = clamp(((x - a.x) * dx + (z - a.z) * dz) / l, 0, 1)
      return Math.hypot(a.x + dx * f - x, a.z + dz * f - z) < d + this.clear - 0.45
    })
  }
  // Point to swim toward now in order to reach `b`.
  next(a: Point, b: Point): Point {
    if (this.clearLine(a, b)) return b
    const { far, queue, solid } = this,
      start = this.near(a),
      goal = this.near(b)
    far.fill(-1)
    far[goal] = 0
    queue[0] = goal
    for (let head = 0, tail = 1; head < tail && far[start] < 0; head++) {
      const c = queue[head],
        i = c % cols
      for (const [n, ok] of [
        [c - 1, i > 0],
        [c + 1, i < cols - 1],
        [c - cols, c >= cols],
        [c + cols, c < cols * (rows - 1)],
      ] as [number, boolean][]) {
        if (!ok || solid[n] || far[n] >= 0) continue
        far[n] = far[c] + 1
        queue[tail++] = n
      }
    }
    if (far[start] < 0) return b
    let c = start,
      best = this.at(c % cols, Math.floor(c / cols))
    for (let k = 0; k < 9 && far[c] > 0; k++) {
      const i = c % cols
      for (const n of [i > 0 ? c - 1 : c, i < cols - 1 ? c + 1 : c, c - cols, c + cols])
        if (n >= 0 && n < far.length && far[n] === far[c] - 1) {
          c = n
          break
        }
      const q = this.at(c % cols, Math.floor(c / cols))
      if (k && !this.clearLine(a, q)) break
      best = q
    }
    return best
  }
}
