// Breadth-first flow fields over a one metre grid. One field serves every creature chasing the same target.
import { indoorReach, inside, isInside, type Level, type V } from './ground'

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
    const g = lv.ground
    this.open = new Uint8Array(size * rows)
    this.tall = new Float32Array(size * rows)
    for (let j = 0; j < rows; j++)
      for (let i = 0; i < size; i++) {
        const x = ox + i,
          z = oz + j,
          k = i + j * size,
          ship = Math.abs(x) < 4.4 && z > -10 && z < 12
        if (!isInside(x) && g.limit && x * x + z * z >= g.limit * g.limit) continue
        const base = g.elevation(x, z)
        // Most of the larger landing site has neither boxes nor slopes.
        if (!ship && !g.near(x, z)) {
          this.tall[k] = base
          this.open[k] = isInside(x) || base > -5 ? 1 : 0
          continue
        }
        const y = (this.tall[k] = g.chasmAt(x, z) ? base : g.floor(x, z, ship ? 1.3 : base + 0.6))
        this.open[k] = (isInside(x) || y > -5) && !g.hit(x, y, z, 0.52, 1.5) ? 1 : 0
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
export class Nav {
  private grids: Grid[]
  private fields = new Map<number, Field>()
  constructor(readonly lv: Level) {
    const R = Math.ceil(lv.ground.limit) + 2
    this.grids = lv.ground.limit ? [new Grid(lv, -R, -R, R * 2 + 1)] : [new Grid(lv, -6, -12, 26)]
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
    const f = { next, far, at: now, start }
    this.fields.set(id, f)
    return f
  }
  // Next waypoint from `from` toward `to`, a few cells ahead for smooth turns.
  toward(from: V, to: V, now: number) {
    if (this.grid(from.x) !== this.grid(to.x)) return
    const g = this.grids[this.grid(from.x)],
      f = this.field(to, now)
    if (!g || !f) return
    let k = g.snap(from.x, from.z)
    if (k < 0 || f.next[k] < 0) return
    for (let i = 0; i < 2 && f.next[k] !== k; i++) k = f.next[k]
    return { x: g.ox + (k % g.size), z: g.oz + Math.floor(k / g.size), far: f.far[k] }
  }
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
