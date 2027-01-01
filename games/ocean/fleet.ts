// The fishing zone: patrolling boats, drift nets, harpoons and thrown bait.
import { boats, filterFeeder, hpOf, lengthOf, rules } from './data'
import { Lock } from './move'
import type { Animal, Sim, V } from './sim'
import { floor, zoneAt } from './world'

export type Net = {
  id: number
  x: number
  z: number
  yaw: number
  len: number
  deep: number
  born: number
  until: number
  hits: number
  boat: number
}
type Boat = {
  id: number
  x: number
  z: number
  yaw: number
  turn: number
  r: number
  dir: number
  stun: number
  net: number
  cast: number
  aim: number
  mark: string
  shoot: number
  bait: number
}
type Spear = V & { id: number; vx: number; vy: number; vz: number; t: number; boat: number }
const home = { x: 560, z: -40 }
export const netSize = { len: 28, deep: 13 }
export class Fleet {
  boats: Boat[] = []
  nets: Net[] = []
  spears: Spear[] = []
  private next = 1
  constructor(readonly sim: Sim) {
    for (let i = 0; i < boats; i++) {
      const r = 42 + i * 28
      this.boats.push({
        id: i,
        x: 0,
        z: 0,
        yaw: 0,
        turn: i * 1.9,
        r,
        dir: i % 2 ? -1 : 1,
        stun: 0,
        net: 0,
        cast: 6 + i * 5,
        aim: 0,
        mark: '',
        shoot: 10 + i * 4,
        bait: 4 + i * 3,
      })
      this.sail(this.boats[i], 0)
    }
  }
  private sail(b: Boat, dt: number) {
    b.turn += ((b.dir * 3.4) / b.r) * dt
    b.x = home.x + Math.cos(b.turn) * b.r
    b.z = home.z + Math.sin(b.turn) * b.r * 1.25
    // Bow along the direction of travel.
    b.yaw = Math.atan2(Math.sin(b.turn) * b.dir, -Math.cos(b.turn) * 1.25 * b.dir)
  }
  // Distance from a point to the sheet of a net.
  gap(n: Net, p: V) {
    const c = Math.cos(n.yaw),
      s = Math.sin(n.yaw),
      dx = p.x - n.x,
      dz = p.z - n.z,
      along = dx * c - dz * s,
      off = dx * s + dz * c
    return Math.hypot(Math.max(0, Math.abs(along) - n.len / 2), off, Math.max(0, p.y - 0, -n.deep - p.y))
  }
  left(net: number) {
    const n = this.nets.find((q) => q.id === net)
    return n ? Math.max(0, n.until - this.sim.time) : 0
  }
  // Friends cut a net with a few bites. Caught animals can also tear free on their own.
  cut(n: Net, by: Animal, power: number) {
    n.hits += power
    this.sim.emit({ type: 'tear', x: Math.round(by.b.x), y: Math.round(by.b.y), z: Math.round(by.b.z) })
    if (n.hits >= 30) {
      const saved = this.sim.animals.filter((a) => a.net === n.id)
      if (saved.length && !by.bot) {
        by.escapes += saved.length
        this.sim.say(`${by.name} cut a net open`, 'good')
      }
      this.drop(n)
    }
  }
  private drop(n: Net) {
    for (const a of this.sim.animals) if (a.net === n.id) this.sim.free(a)
    this.nets = this.nets.filter((q) => q !== n)
    const b = this.boats[n.boat]
    b.net = 0
    b.cast = this.sim.time + this.sim.range(9, 18)
  }
  escape(a: Animal) {
    const n = this.nets.find((q) => q.id === a.net)
    this.sim.free(a)
    a.grace = 1.2
    a.escapes++
    this.sim.emit({ type: 'free', n: a.n, x: a.b.x, y: a.b.y, z: a.b.z })
    if (n) this.drop(n)
  }
  // Whales and orcas are stronger than any boat.
  ram(a: Animal, reach: number) {
    for (const b of this.boats) {
      if (b.stun > 0 || Math.hypot(b.x - a.b.x, a.b.y + 0.5, b.z - a.b.z) > reach + 4.5 || a.b.g < 0.35)
        continue
      b.stun = 22
      b.mark = ''
      a.kills++
      const net = this.nets.find((n) => n.id === b.net)
      if (net) this.drop(net)
      for (let i = 0; i < 9; i++)
        this.sim.drop(
          'meat',
          { x: b.x + this.sim.range(-6, 6), y: -0.6, z: b.z + this.sim.range(-6, 6) },
          110,
        )
      this.sim.emit({ type: 'ram', boat: b.id, x: b.x, y: 0, z: b.z })
      if (!a.bot) this.sim.say(`${a.name} rammed a fishing boat`, 'good')
    }
  }
  // Hulls push swimmers aside.
  shove(x: number, z: number, yaw: number, dt: number) {
    const c = Math.cos(yaw),
      q = Math.sin(yaw)
    for (const a of this.sim.near({ x, y: 0, z }, 9)) {
      const dx = a.b.x - x,
        dz = a.b.z - z,
        along = -dx * q - dz * c,
        off = dx * c - dz * q
      if (a.riding !== undefined || a.b.y < -1.7 || a.b.y > 1.4 || a.b.lock) continue
      if (Math.abs(along) > 6 || Math.abs(off) > 2.2) continue
      const side = Math.sign(off) || 1
      a.b.x += c * side * dt * 9
      a.b.z -= q * side * dt * 9
    }
  }
  tick(dt: number) {
    const s = this.sim,
      now = s.time
    for (const b of this.boats) {
      if (b.stun > 0) {
        b.stun -= dt
        continue
      }
      this.sail(b, dt)
      if (!b.net && now > b.cast) {
        const n: Net = {
          id: this.next++,
          x: b.x + Math.sin(b.yaw) * 11,
          z: b.z + Math.cos(b.yaw) * 11,
          yaw: b.yaw + Math.PI / 2,
          len: netSize.len,
          deep: netSize.deep,
          born: now,
          until: now + s.range(48, 70),
          hits: 0,
          boat: b.id,
        }
        this.nets.push(n)
        b.net = n.id
      }
      this.shove(b.x, b.z, b.yaw, dt)
      if (now > b.bait) {
        b.bait = now + s.range(13, 24)
        for (let i = 0; i < 4; i++)
          s.drop(i % 2 ? 'meat' : 'shrimp', { x: b.x + s.range(-7, 7), y: -0.5, z: b.z + s.range(-7, 7) }, 80)
        s.emit({ type: 'bait', x: b.x, y: 0, z: b.z })
      }
      // Harpoons: a visible aim first, then a straight shot that can be dodged.
      if (b.mark) {
        const t = s.byId.get(b.mark)
        b.aim -= dt
        if (!t || !this.target(b, t, 62)) {
          b.mark = ''
          b.shoot = now + 5
        } else if (b.aim <= 0) {
          const from = { x: b.x, y: 2.6, z: b.z },
            d0 = Math.hypot(t.b.x - from.x, t.b.y - from.y, t.b.z - from.z),
            lead = (d0 / 40) * 0.75,
            to = { x: t.b.x + t.b.vx * lead, y: t.b.y + t.b.vy * lead, z: t.b.z + t.b.vz * lead },
            d = Math.hypot(to.x - from.x, to.y - from.y, to.z - from.z) || 1
          this.spears.push({
            id: this.next++,
            ...from,
            vx: ((to.x - from.x) / d) * 40,
            vy: ((to.y - from.y) / d) * 40,
            vz: ((to.z - from.z) / d) * 40,
            t: 0,
            boat: b.id,
          })
          s.emit({ type: 'launch', x: b.x, y: 2.6, z: b.z })
          b.mark = ''
          b.shoot = now + s.range(15, 27)
        }
      } else if (now > b.shoot) {
        const all = s.near({ x: b.x, y: -5, z: b.z }, 48).filter((t) => this.target(b, t, 48))
        const t = all.find((a) => !a.bot) ?? all[0]
        if (t) {
          b.mark = t.id
          b.aim = 1.7
          if (!t.bot) s.emit({ type: 'aimed', boat: b.id }, t.id)
        } else b.shoot = now + 2
      }
    }
    for (const n of [...this.nets]) {
      if (now > n.until) {
        for (const a of s.animals) if (a.net === n.id) s.kill(a, undefined, 'net')
        s.emit({ type: 'hauled', x: n.x, y: 0, z: n.z })
        this.drop(n)
        continue
      }
      if (now - n.born < 3 || s.frame % 3) continue
      for (const a of s.near({ x: n.x, y: -n.deep / 2, z: n.z }, n.len * 0.75)) {
        // Crews know where the nets hang.
        if (a.bot && a.kind === 'human') continue
        if (a.b.lock !== Lock.free || a.grace > 0 || a.b.y > 0 || a.holder || this.gap(n, a.b) > 0.7) continue
        const l = lengthOf(a.kind, a.b.g)
        if (filterFeeder(a.kind) || a.kind === 'orca') {
          if (l > 2.4) this.drop(n)
          continue
        }
        if (l < 0.34) continue // slips through the mesh
        s.free(a)
        a.b.lock = Lock.net
        a.b.camo = false
        a.net = n.id
        a.struggle = 0
        n.until = Math.min(n.until, now + rules.haul)
        s.emit({ type: 'netted', n: a.n, x: a.b.x, y: a.b.y, z: a.b.z })
      }
    }
    for (const p of [...this.spears]) {
      p.t += dt
      p.x += p.vx * dt
      p.y += p.vy * dt
      p.z += p.vz * dt
      const hit = s
        .near(p, 6)
        .find(
          (a) =>
            !filterFeeder(a.kind) &&
            a.kind !== 'orca' &&
            a.grace <= 0 &&
            a.b.lock !== Lock.hidden &&
            Math.hypot(a.b.x - p.x, a.b.y - p.y, a.b.z - p.z) < 0.7 + lengthOf(a.kind, a.b.g) * 0.26,
        )
      if (hit) s.hurt(hit, 16 + hpOf(hit.kind, hit.b.g) * 0.34, undefined, 'harpooned', 12)
      if (hit || p.t > 1.9 || p.y < floor(p.x, p.z)) this.spears = this.spears.filter((q) => q !== p)
    }
  }
  private target(b: Boat, a: Animal, r: number) {
    return (
      s0(a) &&
      Math.hypot(a.b.x - b.x, a.b.z - b.z) < r &&
      a.b.y > -17 &&
      a.b.y < 1 &&
      lengthOf(a.kind, a.b.g) > 0.55 &&
      zoneAt(a.b.x, a.b.z) === 'fishing'
    )
  }
  view(at: V) {
    const seen = (q: { x: number; z: number }, r: number) =>
        Math.abs(q.x - at.x) < r && Math.abs(q.z - at.z) < r,
      r1 = (n: number) => Math.round(n * 100) / 100
    return {
      boats: this.boats
        .filter((b) => seen(b, 260))
        .map((b) => [
          b.id,
          r1(b.x),
          r1(b.z),
          r1(b.yaw),
          b.stun > 0 ? 1 : 0,
          b.mark ? (this.sim.byId.get(b.mark)?.n ?? 0) : 0,
          r1(Math.max(0, b.aim)),
        ]),
      nets: this.nets
        .filter((n) => seen(n, 110))
        .map((n) => [
          n.id,
          r1(n.x),
          r1(n.z),
          r1(n.yaw),
          r1(n.until - this.sim.time),
          this.sim.animals.some((a) => a.net === n.id) ? 1 : 0,
        ]),
      spears: this.spears
        .filter((p) => seen(p, 110))
        .map((p) => [p.id, r1(p.x), r1(p.y), r1(p.z), r1(p.vx), r1(p.vy), r1(p.vz)]),
    }
  }
}
const s0 = (a: Animal) =>
  a.b.lock !== Lock.dead &&
  a.b.lock !== Lock.hidden &&
  a.b.lock !== Lock.held &&
  a.b.lock !== Lock.net &&
  !a.b.camo &&
  a.grace <= 0 &&
  a.kind !== 'human' &&
  !filterFeeder(a.kind) &&
  a.kind !== 'orca'
