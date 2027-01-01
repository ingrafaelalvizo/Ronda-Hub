// Breadth-first flow fields over a one metre grid. One field serves every creature chasing the same target.
import { indoorReach, inside, isInside, type Level, type V } from './ground'
import { deck, layoutOf, type Layout } from './layout'

class Grid {
  open: Uint8Array
  tall: Float32Array
  constructor(
    readonly lv: Level,
    readonly ox: number,
    readonly oz: number,
    readonly size: number, // columns
    readonly rows = size,
  ) {
    const g = lv.ground,
      deck = layoutOf(lv.frame)
    this.open = new Uint8Array(size * rows)
    this.tall = new Float32Array(size * rows)
    for (let j = 0; j < rows; j++)
      for (let i = 0; i < size; i++) {
        const x = ox + i,
          z = oz + j,
          k = i + j * size,
          ship = deck.near(x, z)
        if (!isInside(x) && g.limit && x * x + z * z >= g.limit * g.limit) continue
        const base = g.elevation(x, z)
        // Most of the larger landing site has neither boxes nor slopes.
        if (!ship && !g.near(x, z)) {
          this.tall[k] = base
          this.open[k] = isInside(x) || base > -5 ? 1 : 0
          continue
        }
        const y = (this.tall[k] = g.chasmAt(x, z) ? base : g.floor(x, z, ship ? 1.3 : base + 0.6))
        this.open[k] =
          (isInside(x) || y > -5) &&
          // Gaps between round rooms are not floor.
          !(ship && y > 1 && z < 7.4 && !deck.holds(x, z)) &&
          !g.hit(x, y, z, 0.52, 1.5)
            ? 1
            : 0
      }
    // Doors change state later, so they are checked while flooding.
  }
  index(x: number, z: number) {
    const i = Math.round(x - this.ox),
      j = Math.round(z - this.oz)
    return i < 0 || j < 0 || i >= this.size || j >= this.rows ? -1 : i + j * this.size
  }
  // Forget pockets behind furniture that nobody can walk to. Rooms behind closed doors stay.
  trim(from: V) {
    const start = this.snap(from.x, from.z)
    if (start < 0) return
    const { size } = this,
      door = new Set<number>(),
      seen = new Uint8Array(this.open.length),
      queue = [start]
    for (const d of this.lv.doors)
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) door.add(this.index(d.x + a, d.z + b))
    seen[start] = 1
    while (queue.length) {
      const k = queue.pop()!
      for (const n of [k - 1, k + 1, k - size, k + size]) {
        if (
          n < 0 ||
          n >= seen.length ||
          seen[n] ||
          Math.abs((n % size) - (k % size)) > 1 ||
          Math.abs(this.tall[n] - this.tall[k]) > 0.8
        )
          continue
        if (!this.open[n] && !door.has(n)) continue
        seen[n] = 1
        queue.push(n)
      }
    }
    for (let k = 0; k < seen.length; k++) if (!seen[k]) this.open[k] = 0
  }
  // Nearest open cell to a position.
  snap(x: number, z: number) {
    const k = this.index(x, z)
    if (k >= 0 && this.open[k]) return k
    for (let r = 1; r < 4; r++)
      for (let a = -r; a <= r; a++)
        for (let b = -r; b <= r; b++) {
          const n = this.index(x + a, z + b)
          if (n >= 0 && this.open[n]) return n
        }
    return -1
  }
}
type Field = { next: Int32Array; far: Uint16Array; at: number; start: number }
function flood(g: Pick<Grid, 'open' | 'tall' | 'size'>, start: number, now: number): Field {
  const next = new Int32Array(g.open.length).fill(-1),
    far = new Uint16Array(g.open.length).fill(65535),
    queue = new Int32Array(g.open.length)
  let head = 0,
    tail = 0
  queue[tail++] = start
  next[start] = start
  far[start] = 0
  while (head < tail) {
    const k = queue[head++],
      i = k % g.size
    for (const n of [k - 1, k + 1, k - g.size, k + g.size]) {
      if (n < 0 || n >= next.length || next[n] >= 0 || !g.open[n]) continue
      if (Math.abs((n % g.size) - i) > 1 || Math.abs(g.tall[n] - g.tall[k]) > 0.8) continue
      next[n] = k
      far[n] = far[k] + 1
      queue[tail++] = n
    }
  }
  return { next, far, at: now, start }
}
// Finer map of a cabin with curved walls, from the cockpit to the foot of the ramp.
const fine = 0.5,
  foot = { x: 0, y: 0, z: 11.5 }
class Cabin {
  grid: Pick<Grid, 'open' | 'tall' | 'size' | 'ox' | 'oz'>
  private fields = new Map<number, Field>()
  private cols: number
  private rows: number
  constructor(
    readonly lv: Level,
    readonly plan: Layout,
  ) {
    const g = lv.ground,
      [ox, oz, w, d] = plan.grid,
      cols = (this.cols = (w - 1) / fine + 1),
      rows = (this.rows = (d - 1) / fine + 1),
      open = new Uint8Array(cols * rows),
      tall = new Float32Array(cols * rows)
    this.grid = { open, tall, size: cols, ox, oz }
    for (let k = 0; k < open.length; k++) {
      const { x, z } = this.at(k)
      if (!this.holds({ x, z })) continue
      const y = (tall[k] = g.floor(x, z, deck + 0.1, 0.1))
      // Seats and tables are no shortcut.
      open[k] = (z > 7.3 || y > deck - 0.1) && !g.hit(x, y, z, 0.46, 1.5, 0.2) ? 1 : 0
    }
    // Forget pockets that the hold does not reach.
    const { far } = this.field({ x: plan.home[0], z: plan.home[1] }, 0)
    for (let k = 0; k < open.length; k++) if (far[k] === 65535) open[k] = 0
    this.fields.clear()
  }
  holds = (p: { x: number; z: number }) => p.z < 11.9 && this.plan.near(p.x, p.z)
  private at = (k: number) => ({
    x: this.plan.grid[0] + (k % this.cols) * fine,
    z: this.plan.grid[1] + Math.floor(k / this.cols) * fine,
  })
  // A straight walk that touches nothing.
  clear(a: { x: number; z: number }, b: { x: number; z: number }, r = 0.42) {
    const n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.2)
    for (let i = 1; i <= n; i++) {
      const x = a.x + ((b.x - a.x) * i) / n,
        z = a.z + ((b.z - a.z) * i) / n,
        y = this.lv.ground.floor(x, z, deck + 0.1, 0.1)
      if (this.lv.ground.hit(x, y, z, r, 1.5, 0.3)) return false
    }
    return true
  }
  // Nearest open cell, preferring one that is not behind a wall.
  private snap(p: { x: number; z: number }) {
    const i = Math.round((p.x - this.plan.grid[0]) / fine),
      j = Math.round((p.z - this.plan.grid[1]) / fine),
      list: { k: number; d: number }[] = []
    for (let a = -4; a <= 4; a++)
      for (let b = -4; b <= 4; b++) {
        const k = i + a + (j + b) * this.cols
        if (i + a < 0 || j + b < 0 || i + a >= this.cols || j + b >= this.rows || !this.grid.open[k]) continue
        const q = this.at(k)
        list.push({ k, d: Math.hypot(q.x - p.x, q.z - p.z) })
      }
    list.sort((a, b) => a.d - b.d)
    return (list.find((q) => this.clear(p, this.at(q.k), 0.3)) ?? list[0])?.k ?? -1
  }
  private field(to: { x: number; z: number }, now: number) {
    const start = this.snap(to),
      old = this.fields.get(start)
    if (old) {
      old.at = now
      return old
    }
    if (this.fields.size > 24) this.fields.delete([...this.fields].sort((a, b) => a[1].at - b[1].at)[0][0])
    const f = flood(this.grid, start, now)
    this.fields.set(start, f)
    return f
  }
  toward(from: V, to: V, now: number) {
    const f = this.field(to, now)
    let k = this.snap(from)
    if (k < 0 || f.far[k] === 65535) return
    const far = Math.round(f.far[k] * fine)
    if (this.clear(from, to)) return { x: to.x, z: to.z, far }
    // Cut across as far as the walls allow.
    let best = k
    for (let i = 0; i < 12 && f.next[k] !== k; i++) {
      k = f.next[k]
      if (!this.clear(from, this.at(k))) break
      best = k
    }
    return { ...this.at(best), far }
  }
}
export class Nav {
  private cabin?: Cabin
  private grids: Grid[]
  private fields = new Map<number, Field>()
  constructor(readonly lv: Level) {
    const R = Math.ceil(lv.ground.limit) + 2,
      plan = layoutOf(lv.frame)
    if (plan.curved) this.cabin = new Cabin(lv, plan)
    this.grids = lv.ground.limit ? [new Grid(lv, -R, -R, R * 2 + 1)] : [new Grid(lv, ...plan.grid)]
    if (lv.rooms.length) {
      const z0 = Math.floor(Math.min(...lv.rooms.map((q) => q.z))) - 7,
        z1 = Math.ceil(Math.max(...lv.rooms.map((q) => q.z))) + 7
      this.grids.push(new Grid(lv, inside - indoorReach.x, z0, indoorReach.x * 2 + 1, z1 - z0 + 1))
    }
    if (lv.gates[0]) {
      this.grids[0].trim(lv.gates[0].out)
      this.grids[1]?.trim(lv.gates[0].in)
    }
    // Closed doors are walls until they open.
    for (const d of lv.doors) this.door(lv.doors.indexOf(d))
  }
  door(n: number) {
    const d = this.lv.doors[n],
      grid = this.grids[1]
    if (!d || !grid) return
    for (let a = -1; a <= 1; a++)
      for (let b = -1; b <= 1; b++) {
        const k = grid.index(d.x + a, d.z + b)
        if (k < 0) continue
        const x = grid.ox + (k % grid.size),
          z = grid.oz + Math.floor(k / grid.size)
        grid.open[k] = this.lv.ground.hit(x, d.y, z, 0.52, 1.5) ? 0 : 1
      }
    this.fields.clear()
  }
  private grid = (x: number) => (isInside(x) ? 1 : 0)
  private field(to: V, now: number) {
    const which = this.grid(to.x),
      g = this.grids[which]
    if (!g) return
    const start = g.snap(to.x, to.z)
    if (start < 0) return
    const id = which * 1e6 + start,
      old = this.fields.get(id)
    if (old) {
      old.at = now
      return old
    }
    if (this.fields.size > 24) {
      const oldest = [...this.fields].sort((a, b) => a[1].at - b[1].at)[0][0]
      this.fields.delete(oldest)
    }
    const f = flood(g, start, now)
    this.fields.set(id, f)
    return f
  }
  // Next waypoint from `from` toward `to`, a few cells ahead for smooth turns.
  toward(from: V, to: V, now: number) {
    if (this.grid(from.x) !== this.grid(to.x)) return
    const { cabin } = this
    if (cabin) {
      const a = cabin.holds(from),
        b = cabin.holds(to)
      if (a && (b || from.z < foot.z - 0.6)) return cabin.toward(from, b ? to : foot, now)
      if (b) {
        // Around the hull to the foot of the ramp first.
        if (Math.hypot(from.x - foot.x, from.z - foot.z) < 2.5) return { x: 0, z: 10, far: 9 }
        to = { ...foot, z: 13 }
      }
    }
    const g = this.grids[this.grid(from.x)],
      f = this.field(to, now)
    if (!g || !f) return
    let k = g.snap(from.x, from.z)
    if (k < 0 || f.next[k] < 0) return
    for (let i = 0; i < 2 && f.next[k] !== k; i++) k = f.next[k]
    return { x: g.ox + (k % g.size), z: g.oz + Math.floor(k / g.size), far: f.far[k] }
  }
  // Whether the last steps to a target are a straight walk.
  clear = (from: V, to: V) => !this.cabin?.holds(from) || !this.cabin.holds(to) || this.cabin.clear(from, to)
  distance(from: V, to: V, now: number) {
    if (this.grid(from.x) !== this.grid(to.x)) return Infinity
    // Cache one symmetric flood from the entrance when checking every loot spawn.
    if (from === this.lv.gates[0]?.in) [from, to] = [to, from]
    const g = this.grids[this.grid(from.x)],
      f = this.field(to, now)
    if (!g || !f) return Infinity
    const k = g.snap(from.x, from.z),
      d = k < 0 ? 65535 : f.far[k]
    return d === 65535 ? Infinity : d
  }
}
