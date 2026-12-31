import { edge, railSpan, pillars, kits, layout, storm, trainAt, type Unit, type V } from './map'
import { clamp } from '../common/net'

export const vector = (x = 0, y = 0, z = 0) => ({ x, y, z })
export const plus = (a: V, b: V, k = 1) => vector(a.x + b.x * k, a.y + b.y * k, a.z + b.z * k)
export const norm = (a: V) => Math.hypot(a.x, a.y, a.z)
export const eyes = (u: { x: number; y: number; z: number; slide: number }) =>
  vector(u.x, u.y + (u.slide > 0 ? 0.88 : 1.65), u.z)
export const direction = (angle: number, up: number) =>
  vector(Math.sin(angle) * Math.cos(up), Math.sin(up), -Math.cos(angle) * Math.cos(up))
export type Block = V & {
  i: number
  w: number
  h: number
  d: number
  kind: 'cargo' | 'metal' | 'column' | 'panel' | 'window' | 'deck' | 'skylight' | 'canister' | 'stair'
  building: number
  level: number
  limit: number // 0 never breaks
}
export const houses = (rail: boolean) => [
  [31, 8, rail ? 3 : 2],
  [-31, -8, rail ? 3 : 2],
  [-8, -36, 2],
  [8, 36, 2],
  [34, -32, 1],
  [-34, 32, 1],
  [37, 37, 2],
  [-37, -37, 2],
  [64, 8, rail ? 2 : 1],
  [-64, -8, rail ? 2 : 1],
  [-8, -64, rail ? 1 : 2],
  [8, 64, rail ? 1 : 2],
  [108, -8, rail ? 2 : 1],
  [-108, 8, rail ? 2 : 1],
  [33, 109, 2],
  [-33, -109, 2],
  [107, 104, 2],
  [-107, 104, 1],
  [107, -104, 1],
  [-107, -104, 2],
  [-42, 109, 1],
  [42, -109, 1],
]
export function works(rail: boolean) {
  const blocks: Block[] = []
  let building = -1,
    level = 0
  const block = (
    kind: Block['kind'],
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    limit = 0,
  ) => blocks.push({ i: blocks.length, x, y, z, w, h, d, kind, building, level, limit })
  // Destructible surfaces are grids of chunks.
  function grid(
    kind: Block['kind'],
    [x, y, z]: number[],
    [w, h, d]: number[],
    [nx, ny, nz]: number[],
    limit: number,
  ) {
    for (let i = 0; i < nx; i++)
      for (let j = 0; j < ny; j++)
        for (let k = 0; k < nz; k++)
          block(
            kind,
            x + w * ((i + 0.5) / nx - 0.5),
            y + h * ((j + 0.5) / ny - 0.5),
            z + d * ((k + 0.5) / nz - 0.5),
            w / nx,
            h / ny,
            d / nz,
            limit,
          )
  }
  for (const [x, z, w, d, h] of layout(rail)) block('cargo', x, h / 2, z, w, h, d)
  for (const d of [-1, 1]) {
    block('cargo', 0, 7.4, d * 24, rail ? railSpan : 46, 1.5, 2)
    if (rail) for (const x of pillars) block('cargo', x, 3.5, d * 24, 0.53, 7, 1)
    for (let x = -21; x < 22; x += 6) block('cargo', x, 3.5, d * 24, 0.53, 7, 1)
    block('cargo', 15 * d, 5.56, 9 * d, 13, 0.36, 17)
    for (const k of [-1, 1])
      for (const s of [-1, 1]) {
        block('cargo', 15 * d + k * 6, 2.75, 9 * d + s * 8, 0.46, 5.6, 0.46)
        if (k === 1) block('cargo', 19 * d, 7.3, s * 18, 1.55, 15, 0.35)
        if (k === 1) block('cargo', 13 * d, 15.3, s * 18, 16, 1.5, 0.55)
      }
    block('metal', d * (edge + 0.8), 1.5, 0, 0.8, 3, railSpan)
    block('metal', 0, 1.5, d * (edge + 0.8), railSpan, 3, 0.8)
  }
  for (const [x, z, levels] of houses(rail)) {
    building++
    for (level = 0; level < levels; level++) {
      const y = level * 6,
        top = y + 6
      for (const d of [-1, 1]) {
        for (const side of [-1, 1]) {
          block('column', x + side * 8, y + 3, z + d * 8, 0.56, 6, 0.56, 320)
          grid('panel', [x + side * 5, y + 1.6, z + d * 8], [5.6, 3.2, 0.34], [4, 2, 1], 58)
          grid('panel', [x + d * 8, y + 1.6, z + side * 5], [0.34, 3.2, 5.6], [1, 2, 4], 58)
          grid('window', [x + side * 5, y + 4.44, z + d * 8], [5.6, 2.48, 0.21], [2, 1, 1], 20)
          grid('window', [x + d * 8, y + 4.44, z + side * 5], [0.21, 2.48, 5.6], [1, 1, 2], 20)
        }
        grid('panel', [x, y + 4.45, z + d * 8], [4.4, 2.5, 0.34], [2, 2, 1], 58)
        grid('panel', [x + d * 8, y + 4.45, z], [0.34, 2.5, 4.4], [1, 2, 2], 58)
        // Recessed light wells provide a vertical entry on every floor.
        grid('deck', [x + d * 5.4, top - 0.16, z], [5.2, 0.32, 16.4], [2, 1, 6], 125)
        grid('deck', [x, top - 0.16, z + d * 5.4], [5.6, 0.32, 5.2], [2, 1, 2], 125)
      }
      block('skylight', x, top - 0.075, z, 5.6, 0.15, 5.6, 19)
      const turn = level % 2 ? -1 : 1
      grid('panel', [x - 5.7 * turn, y + 1.4, z - 2.6 * turn], [4.2, 2.8, 0.2], [3, 2, 1], 40)
      block('metal', x - 5, y + 0.55, z + 3, 3, 1.1, 1.18)
      block('metal', x + 5, y + 0.55, z - 3, 3, 1.1, 1.18)
    }
    level = 0
    block('canister', x + 6.6, 0.62, z + 6.4, 0.72, 1.24, 0.72, 18)
  }
  building = -1
  for (const d of [-1, 1]) {
    for (const [x, z] of [
      [11.5, -10.6],
      [20.4, 12.6],
      [25.5, -14],
      [-20, 26.6],
    ])
      block('canister', d * x, 0.62, d * z, 0.72, 1.24, 0.72, 18)
    grid('deck', [d * 33, 11.84, d * 22], [6, 0.32, 13], [2, 1, 5], 125)
    grid('deck', [d * 7, 7.94, d * 26], [5, 0.32, 4], [2, 1, 2], 125)
    // Breakable bridges join the original rooftops to the new depots.
    grid('deck', [d * 47.5, 5.84, d * 8], [17, 0.32, 5], [8, 1, 2], 125)
    grid('deck', [d * 8, 5.84, d * 50], [5, 0.32, 12], [2, 1, 6], 125)
    // Service stairs to the elevated rail and to each depot bridge.
    for (const [x, start, top, count] of [
      [-6, 25, 8.15, 34],
      [44, 10.5, 6, 25],
    ]) {
      for (let k = 0; k < count; k++) {
        const h = top * (1 - k / count)
        block('stair', d * x, h / 2, d * (start + (k + 0.5) * 0.44), 3.2, h, 0.44)
      }
    }
    for (const side of [-1, 1]) {
      // Corner cranes above the outer lanes.
      block('metal', d * 56, 7, side * 57, 1.4, 14, 1.4)
      block('metal', d * 56, 14, side * 57, 17, 1.6, 2.6)
      block('canister', d * 62.6, 0.62, side * 44, 0.72, 1.24, 0.72, 18)
    }
    for (let i = 0; i < 6; i++) {
      block('metal', d * 49, 1.2, i * 15 - 39, 3, 2.4, 6)
      block('metal', i * 15 - 36, 1.2, d * 50, 6, 2.4, 3)
    }
  }
  return blocks
}

const cell = 8,
  side = (Math.ceil(edge / cell) + 1) * 2
const at = (v: number) => clamp(Math.floor(v / cell) + side / 2, 0, side - 1)
// Static geometry with removable blocks and a grid for fast lookups.
export class Field {
  blocks: Block[]
  alive: Uint8Array
  broken = 0
  private cells: Block[][] = Array.from({ length: side * side }, () => [])
  private stamp: Uint32Array
  private mark = 0
  constructor(rail: boolean) {
    this.blocks = works(rail)
    this.alive = new Uint8Array(this.blocks.length).fill(1)
    this.stamp = new Uint32Array(this.blocks.length)
    for (const b of this.blocks) this.each(b, (c) => c.push(b))
  }
  private each(b: Block, f: (cell: Block[]) => void) {
    for (let i = at(b.x - b.w / 2 - 1.3); i <= at(b.x + b.w / 2 + 1.3); i++)
      for (let j = at(b.z - b.d / 2 - 1.3); j <= at(b.z + b.d / 2 + 1.3); j++) f(this.cells[i + j * side])
  }
  near(x: number, z: number) {
    return this.cells[at(x) + at(z) * side]
  }
  remove(i: number) {
    if (!this.alive[i]) return false
    this.alive[i] = 0
    this.broken++
    this.each(this.blocks[i], (c) => c.splice(c.indexOf(this.blocks[i]), 1))
    return true
  }
  // Six blocks per character.
  encode() {
    let s = ''
    for (let i = 0; i < this.alive.length; i += 6) {
      let v = 0
      for (let k = 0; k < 6; k++) if (i + k < this.alive.length && !this.alive[i + k]) v |= 1 << k
      s += String.fromCharCode(48 + v)
    }
    return s
  }
  // Applies an encoded state and returns the blocks that just broke.
  decode(s: string) {
    const list: Block[] = []
    for (let i = 0; i < this.alive.length; i++)
      if ((s.charCodeAt(Math.floor(i / 6)) - 48) & (1 << (i % 6)) && this.remove(i)) list.push(this.blocks[i])
    return list
  }
  probe(p: V, n: V, range: number, ignore?: Block) {
    let dist = range,
      b: Block | undefined
    const x = 1 / (n.x || 1e-8),
      y = 1 / (n.y || 1e-8),
      z = 1 / (n.z || 1e-8)
    this.mark++
    let cx = at(p.x),
      cz = at(p.z)
    const sx = Math.sign(x),
      sz = Math.sign(z)
    for (let guard = 0; guard < side * 2; guard++) {
      for (const q of this.cells[cx + cz * side]) {
        if (q === ignore || this.stamp[q.i] === this.mark) continue
        this.stamp[q.i] = this.mark
        const ax = (q.x - q.w / 2 - p.x) * x,
          bx = ax + q.w * x
        const ay = (q.y - q.h / 2 - p.y) * y,
          by = ay + q.h * y
        const az = (q.z - q.d / 2 - p.z) * z,
          bz = az + q.d * z
        const t = Math.max(0, Math.min(ax, bx), Math.min(ay, by), Math.min(az, bz))
        if (t < dist && t <= Math.min(Math.max(ax, bx), Math.max(ay, by), Math.max(az, bz))) {
          dist = t
          b = q
        }
      }
      const tx = ((cx - side / 2 + (sx > 0 ? 1 : 0)) * cell - p.x) * x,
        tz = ((cz - side / 2 + (sz > 0 ? 1 : 0)) * cell - p.z) * z
      if (Math.min(tx, tz) > dist) break
      if (tx < tz) cx += sx
      else cz += sz
      if (cx < 0 || cz < 0 || cx >= side || cz >= side) break
    }
    return { dist, b, end: plus(p, n, dist) }
  }
  sees(from: V, to: V) {
    const d = plus(to, from, -1),
      l = norm(d)
    return l < 0.05 || !this.probe(from, plus(vector(), d, 1 / l), l - 0.02).b
  }
}
// Load paths. A chunk stands while a short chain of neighbours leads down to steel or ground.
export class Structure {
  private links: { j: number; cost: number }[][]
  private groups: Block[][] = []
  constructor(private field: Field) {
    this.links = field.blocks.map(() => [])
    for (const b of field.blocks) if (b.building >= 0) (this.groups[b.building] ??= []).push(b)
    const e = 0.09
    for (const g of this.groups)
      for (const a of g)
        for (const b of g) {
          if (a === b || a.kind === 'window' || a.kind === 'skylight') continue
          const dx = Math.abs(a.x - b.x) - (a.w + b.w) / 2,
            dy = Math.abs(a.y - b.y) - (a.h + b.h) / 2,
            dz = Math.abs(a.z - b.z) - (a.d + b.d) / 2
          if (dx > e || dy > e || dz > e) continue
          const below = a.y < b.y - 0.05 && dx < -0.02 && dz < -0.02
          this.links[a.i].push({ j: b.i, cost: below ? 0 : 1 })
        }
  }
  // Blocks of one building that lost their support, nearest to safety first.
  unstable(building: number) {
    const stress = new Map<number, number>(),
      layers: number[][] = [[]]
    const group = this.groups[building] ?? []
    for (const b of group)
      if (this.field.alive[b.i] && b.y - b.h / 2 < 0.1) {
        stress.set(b.i, 0)
        layers[0].push(b.i)
      }
    for (let s = 0; s <= 4; s++) {
      const list = (layers[s] ??= [])
      for (let n = 0; n < list.length; n++) {
        if (stress.get(list[n]) !== s) continue
        for (const { j, cost } of this.links[list[n]]) {
          const next = s + cost
          if (!this.field.alive[j] || next > 4 || (stress.get(j) ?? 9) <= next) continue
          stress.set(j, next)
          ;(layers[next] ??= []).push(j)
        }
      }
    }
    return group.filter((b) => this.field.alive[b.i] && !stress.has(b.i))
  }
}

export function advance(
  u: Unit,
  field: Field,
  dt: number,
  dx: number,
  dz: number,
  speed: number,
  jump: boolean,
  slip: boolean,
  breakPane: (q: Block) => void,
) {
  const k = speed / Math.max(1, Math.hypot(dx, dz))
  // Buffer a tap just before landing, and keep a short grace period off ledges.
  u.queuedJump = jump && !u.jump ? 0.14 : Math.max(0, u.queuedJump - dt)
  u.grace = u.grounded ? 0.095 : Math.max(0, u.grace - dt)
  u.tuck = slip && !u.slip ? 0.3 : Math.max(0, u.tuck - dt)
  u.carry = Math.max(0, u.carry - dt)
  u.wall = Math.max(0, u.wall - dt)
  u.stun = Math.max(0, u.stun - dt)
  if (u.grounded) u.kicks = 1
  if (u.queuedJump && u.grace) {
    if (u.slide > 0) u.carry = 0.43
    u.grace = u.queuedJump = 0
    // 1.34 m apex at 60 Hz. Clear waist-high cover, stay below ceilings.
    u.vy = 8.55
    u.grounded = false
    u.slide = 0
  } else if (u.queuedJump && !u.grounded && u.wall > 0 && u.kicks > 0) {
    // Kick off the wall and keep the speed along it.
    u.queuedJump = u.wall = 0
    u.kicks--
    u.carry = 0.6
    u.vx += u.wx * 7 + dx * 2
    u.vz += u.wz * 7 + dz * 2
    u.vy = Math.max(u.vy, 6.7)
  }
  if (slip && !u.slip && u.grounded && u.slide < -0.31) {
    u.slide = 0.69
    const angle = Math.hypot(dx, dz) > 0.1 ? Math.atan2(dx, -dz) : u.aim
    u.vx += Math.sin(angle) * 5.1
    u.vz -= Math.cos(angle) * 5.1
  }
  u.jump = jump
  u.slip = slip
  const response = 1 - Math.exp(-dt * (u.slide > 0 ? 1.14 : u.grounded ? 20 : u.carry > 0 ? 0.58 : 1.72))
  u.vx += (k * dx - u.vx) * response
  u.vz += (k * dz - u.vz) * response
  u.vy -= 26 * dt
  const cap = Math.max(1, Math.hypot(u.vx, u.vy, u.vz) / (u.carry > 0 ? 43 : 32))
  u.vx /= cap
  u.vy /= cap
  u.vz /= cap
  const h = u.slide > 0 ? 1.01 : 1.93,
    airborne = !u.grounded,
    drop = u.vy
  let high = 0,
    ceil = 48,
    onStairs = false
  const panes: Block[] = []
  for (const axis of ['x', 'z', 'y'] as const) {
    const velocity = axis === 'x' ? 'vx' : axis === 'y' ? 'vy' : 'vz'
    const delta = u[velocity] * dt
    u[axis] += delta
    for (const b of field.near(u.x, u.z)) {
      if (Math.abs(u.x - b.x) >= b.w / 2 + 0.3399 || Math.abs(u.z - b.z) >= b.d / 2 + 0.3399) continue
      const floor = b.y + b.h / 2,
        roof = b.y - b.h / 2
      if (axis === 'y') {
        if (b.kind === 'skylight' && Math.abs(u.vy) > 6 && u.y <= floor && u.y + h >= roof) {
          panes.push(b)
          continue
        }
        if (u.y - delta >= floor - 0.001 && floor > high) {
          high = floor
          onStairs = b.kind === 'stair'
        }
        if (u.y + h - delta <= roof + 0.001) ceil = Math.min(ceil, roof - h)
      } else if (u.y < floor - 0.001 && u.y + h > roof + 0.001) {
        const half = (axis === 'x' ? b.w : b.d) / 2
        if (Math.abs(u[axis] - delta - b[axis]) >= half + 0.3398) {
          // Sprinting into glass goes straight through it.
          if (b.kind === 'window' && Math.abs(u[velocity]) > 6.6) {
            panes.push(b)
            continue
          }
          // Only a grounded stride can step up. Pushing against ledges
          // in midair must not reapply a vertical impulse every tick.
          if (!airborne && b.kind === 'stair' && floor - u.y <= 0.25) {
            u.y = floor
            continue
          }
          const away = -Math.sign(delta)
          u[axis] = b[axis] + away * (half + 0.34)
          u[velocity] = 0
          if (!airborne) continue
          u.wall = 0.16
          u.wx = axis === 'x' ? away : 0
          u.wz = axis === 'z' ? away : 0
        }
      }
    }
  }
  for (const b of panes) breakPane(b)
  if (!airborne && onStairs && u.y - high < 0.25) u.y = high
  u.grounded = u.y <= high
  if (u.grounded) {
    u.carry = 0
    if (airborne && drop < -24) {
      if (u.tuck > 0 || slip) {
        u.slide = 0.6
        u.carry = 0.3
      } else {
        u.stun = 0.4
        u.vx *= 0.45
        u.vz *= 0.45
      }
    }
  }
  if (u.grounded || u.y > ceil) {
    u.y = clamp(u.y, high, ceil)
    u.vy = 0
  }
  u.x = clamp(u.x, -edge, edge)
  u.z = clamp(u.z, -edge, edge)
  u.slide -= dt
  u.move = Math.hypot(u.vx, u.vz)
}

export const bit = {
  jump: 1,
  slide: 2,
  grapple: 4,
  sprint: 8,
  fire: 16,
  ads: 32,
  reload: 64,
  tool: 128,
  strike: 256,
}
export type Input = { x: number; y: number; aim: number; up: number; bits: number; t: number }
export const idle = (u: Unit): Input => ({ x: 0, y: 0, aim: u.aim, up: u.up, bits: 0, t: 0 })
export function pack(seq: number, i: Input) {
  return [seq, i.x * 100, i.y * 100, i.aim * 1e4, i.up * 1e4, i.bits, i.t * 1000].map(Math.round).join('|')
}
export function unpack(s: string): (Input & { seq: number }) | null {
  const v = s.split('|').map(Number)
  if (v.length !== 7 || !v.every(Number.isSafeInteger) || v[0] < 1) return null
  const [seq, x, y, aim, up, bits, t] = v
  return {
    seq,
    x: clamp(x / 100, -1, 1),
    y: clamp(y / 100, -1, 1),
    aim: Math.atan2(Math.sin(aim / 1e4), Math.cos(aim / 1e4)),
    up: clamp(up / 1e4, -1.5, 1.5),
    bits: bits & 511,
    t: t / 1000,
  }
}
export type Shot = { serial: number; origin: V; rays: V[]; aim: number; up: number }

// Keep the server, predicted tracer and replay on the same sight line. A round
// can cross one weak block. Angling into a wall costs more than a square hit.
export function traceRound(field: Field, p: V, dir: V, kit: number, range = kits[kit].range) {
  const first = field.probe(p, dir, range)
  const b = first.b
  if (b) {
    const pane = b.kind === 'window' || b.kind === 'skylight'
    const budget = pane ? 0.55 : b.kind === 'panel' ? [0.36, 0, 0.68, 0][kit] : 0
    if (budget) {
      const far = (axis: keyof V, size: number) => {
        const d = dir[axis]
        return d ? (b[axis] + (Math.sign(d) * size) / 2 - p[axis]) / d : Infinity
      }
      const exit = Math.min(far('x', b.w), far('y', b.h), far('z', b.d))
      if (exit < range && exit - first.dist <= budget) {
        const next = field.probe(p, dir, range, b)
        if (next.dist >= exit - 0.001)
          return { ...next, through: { ...first, b }, retained: pane ? 0.82 : kit === 2 ? 0.68 : 0.52 }
      }
    }
  }
  return { ...first, through: undefined, retained: 1 }
}

export function reloadTime(u: Unit) {
  const kit = kits[u.kit]
  if (u.kit === 1) return kit.reload - u.reloadFrom * 0.3
  return kit.reload * (u.reloadFrom ? 0.74 : 1)
}
export const reloadProgress = (u: Unit) => (u.reload > 0 ? clamp(1 - u.reload / reloadTime(u), 0, 1) : 0)
export const insertPhase = (u: Unit) =>
  clamp((reloadTime(u) - u.reload - 0.12) / 0.3, 0, kits[1].max - u.reloadFrom)
export function startReload(u: Unit) {
  if (u.respawn > 0 || u.reload > 0 || u.ammo >= kits[u.kit].max) return
  u.ads = false
  u.reloadFrom = u.ammo
  u.reload = reloadTime(u)
}
const hash = (n: number) => {
  const v = Math.sin(n * 127.1 + 11.7) * 43758.5453
  return v - Math.floor(v)
}
// Cone of fire. A calm, standing first shot always lands on the crosshair.
export function spread(u: Unit) {
  const kit = kits[u.kit]
  if (kit.pellets > 1) return kit.spread * (u.ads ? 0.72 : 1) + u.heat * kit.bloom
  const steady = u.grounded && u.move < 1 && u.slide <= 0
  if (steady && u.heat < 0.03) return 0
  const pose = !u.grounded ? 1.5 : u.slide > 0 ? 1.1 : steady ? 0.35 : 0.5 + Math.min(1, u.move / 12) * 0.7
  return (kit.spread * pose + u.heat * kit.bloom) * (u.ads ? 0.16 : 1)
}
// What the storm does to an operator in this step. The default is a dry room.
export type Climate = { gain: number; water: number }
export const calm: Climate = { gain: 0, water: 0 }
export const roofed = (field: Field, u: V) =>
  !!field.probe(vector(u.x, u.y + 1.3, u.z), vector(0, 1, 0), 46).b
export const grappleCost = (u: Unit) => (u.core ? storm.carry : storm.grapple)
// Rain fills the meter, a grapple cable spends it.
function weather(u: Unit, field: Field, i: Input, dt: number, sky: Climate) {
  if (--u.look <= 0) {
    u.look = 5
    u.dry = roofed(field, u)
  }
  if (sky.gain > 0) {
    let gain = u.dry ? 0 : sky.gain
    if (u.core) gain += 4
    if (!u.dry && u.slide > 0 && u.grounded && u.y < 0.3) gain += 12
    u.volt = Math.min(100, u.volt + gain * dt)
  }
  const pull = (i.bits & bit.grapple) !== 0
  if (pull && !u.pulled && u.hook <= 0 && u.volt >= grappleCost(u)) {
    const from = eyes(u),
      hit = field.probe(from, direction(u.aim, u.up), storm.reach)
    if (hit.b && hit.dist > 2.5) {
      u.volt -= grappleCost(u)
      u.hook = 1.9
      u.hx = hit.end.x
      u.hy = hit.end.y
      u.hz = hit.end.z
      u.hb = hit.b.i
      u.protect = 0
      u.vy = Math.max(u.vy, 5)
    }
  }
  u.pulled = pull
  if (u.hook <= 0) return
  u.hook -= dt
  const x = u.hx - u.x,
    y = u.hy - u.y - 1.1,
    z = u.hz - u.z,
    l = Math.hypot(x, y, z) || 1
  const near = l < 1.9,
    jump = (i.bits & bit.jump) !== 0 && !u.jump
  // A tap gives a short tug. Holding the key reels in all the way.
  if (near || jump || u.hook <= 0 || (!pull && u.hook < 1.6) || !field.alive[u.hb]) {
    u.hook = 0
    u.carry = 0.8
    if (near || jump) u.vy = Math.max(u.vy, 8.2)
    return
  }
  const f = 1 - Math.exp(-dt * 5.2),
    speed = Math.min(25, 9 + l * 2.2)
  u.vx += ((x / l) * speed - u.vx) * f
  u.vz += ((z / l) * speed - u.vz) * f
  u.vy += ((y / l) * speed - u.vy) * f + 22 * dt
  // Strafing bends the line into a swing.
  u.vx += i.x * Math.cos(u.aim) * 16 * dt
  u.vz += i.x * Math.sin(u.aim) * 16 * dt
  u.grounded = false
  u.slide = Math.min(u.slide, 0)
  u.carry = 0.6
}
// One fixed step of an operator: movement, then the weapon. Shared by server, bots and prediction.
export function drive(
  u: Unit,
  field: Field,
  i: Input,
  dt: number,
  breakPane: (b: Block) => void,
  shoot?: (s: Shot) => void,
  sky: Climate = calm,
  strike?: () => void,
) {
  if (u.respawn > 0) return
  const kit = kits[u.kit],
    on = (b: number) => (i.bits & b) !== 0
  u.aim = i.aim
  u.up = i.up
  u.ads = on(bit.ads) && u.reload <= 0
  const sprint = on(bit.sprint)
  weather(u, field, i, dt, sky)
  const call = on(bit.strike)
  if (call && !u.called && u.volt >= storm.strike) {
    u.volt = 0
    u.casts++
    u.protect = 0
    strike?.()
  }
  u.called = call
  const wading = u.grounded && u.y < sky.water - 0.1 ? 1 - 0.75 * sky.water : 1
  const pace =
    kit.speed * (u.ads ? 0.55 : sprint ? 1.36 : 0.88) * (u.stun > 0 ? 0.45 : 1) * (u.core ? 0.87 : 1) * wading
  const forward = i.y
  const dx = forward * Math.sin(u.aim) + i.x * Math.cos(u.aim),
    dz = -forward * Math.cos(u.aim) + i.x * Math.sin(u.aim)
  advance(u, field, dt, dx, dz, pace, on(bit.jump), on(bit.slide), breakPane)
  u.cd = Math.max(-dt, u.cd - dt)
  u.heat = Math.max(0, u.heat - dt * (u.cd > 0 ? 0.35 : 2.6))
  if (u.reload > 0) {
    u.reload -= dt
    if (u.reload <= 0) {
      u.reload = 0
      u.ammo = kit.max
    } else if (u.kit === 1) {
      u.ammo = u.reloadFrom + Math.floor(insertPhase(u))
      if (u.ammo && on(bit.fire) && !u.firing) u.reload = 0
    }
  }
  if (on(bit.reload)) startReload(u)
  // A single click just before the next round chambers should still fire.
  // Holding fire never queues an extra round after release.
  const trigger = on(bit.fire)
  u.queuedShot = trigger && !u.firing ? 0.115 : Math.max(0, u.queuedShot - dt)
  u.firing = trigger
  if ((!trigger && !u.queuedShot) || u.cd > 0 || u.reload > 0 || u.ammo <= 0) return
  u.queuedShot = 0
  const cone = spread(u),
    rays: V[] = []
  for (let k = 0; k < kit.pellets; k++) {
    const r =
        cone *
        (k ? Math.sqrt(hash(u.serial * 31 + k)) : kit.pellets > 1 ? 0 : Math.sqrt(hash(u.serial * 17))),
      a = hash(u.serial * 53 + k * 7) * Math.PI * 2
    rays.push(direction(u.aim + (Math.cos(a) * r) / Math.max(0.3, Math.cos(u.up)), u.up + Math.sin(a) * r))
  }
  u.cd += kit.delay
  u.ammo--
  u.serial++
  u.protect = 0
  u.heat = Math.min(1, u.heat + (kit.pellets > 1 ? 0.6 : 0.22 * kit.kick + 0.06))
  shoot?.({ serial: u.serial, origin: eyes(u), rays, aim: u.aim, up: u.up })
  if (!u.ammo) startReload(u)
}
export const trainTouches = (u: Unit, t: number) => {
  const m = trainAt(t)
  return m.on && Math.abs(u.z - m.z) < 1.65 && Math.abs(u.x - m.x) < m.half && u.y > 6.5 && u.y < 11.4
}
