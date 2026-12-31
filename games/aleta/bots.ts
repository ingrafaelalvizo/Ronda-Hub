import { distance, gap } from '../common/net'
import { exit, inKelp, kelp, type Beacon, type Cache, type Point, type Swimmer } from './lagoon'
import { flying, type Nav, type Stroke } from './swim'

export const skill = {
  easy: { diver: 0.72, shark: 0.66, react: 0.95, hearing: 30 },
  normal: { diver: 0.8, shark: 0.79, react: 0.5, hearing: 44 },
  hard: { diver: 0.9, shark: 0.9, react: 0.22, hearing: 64 },
}
export type Tide = {
  time: number
  boat: number
  all: Swimmer[]
  spots: Beacon[]
  caches: Cache[]
  decoys: Point[]
  nav: Nav
  level: (typeof skill)['easy']
  use: (p: Swimmer, key: string) => void
}
const still: Stroke = { x: 0, z: 0, quiet: false, sprint: false }
const near = <T extends Point>(a: Point, list: T[]) =>
  list.reduce<T | undefined>((m, x) => (!m || distance(x, a) < distance(m, a) ? x : m), undefined)

export class Brain {
  goal?: Point
  private way?: Point
  private plan = 0
  private alert = 0
  private rest = 0
  private memory = 0
  private patrol = 0
  private last = 0
  constructor(private roll = Math.random) {}
  private go(p: Swimmer, to: Point, o: Tide, dt: number, sprint = false): Stroke {
    this.plan -= dt
    if (!this.way || this.plan <= 0 || distance(p, this.way) < 1.4) {
      this.way = o.nav.next(p, to)
      this.plan = 0.3
    }
    const d = distance(p, this.way) || 1
    return { x: (this.way.x - p.x) / d, z: (this.way.z - p.z) / d, quiet: false, sprint }
  }
  think(p: Swimmer, o: Tide, dt: number) {
    return p.shark ? this.hunt(p, o, dt) : this.crew(p, o, dt)
  }
  private hunt(p: Swimmer, o: Tide, dt: number): Stroke {
    const prey = o.all.filter((q) => !q.shark && !flying(q) && !q.bleed)
    this.rest -= dt
    this.memory -= dt
    // A bite scores: back off for a moment so the victim can recover.
    if (p.score > this.last) {
      this.last = p.score
      this.rest = 2.6
      this.goal = undefined
    }
    if (this.rest > 0) {
      const q = near(p, prey)
      if (q) return this.go(p, { x: p.x * 2 - q.x, z: p.z * 2 - q.z }, o, dt)
    }
    const seen = near(
      p,
      prey.filter((q) => distance(p, q) < (q.hid ? 4.5 : p.blind ? 5 : 18)),
    )
    if (seen) {
      const d = distance(p, seen),
        aim = Math.abs(gap(Math.atan2(seen.x - p.x, seen.z - p.z), p.dir)),
        open = o.nav.clearLine(p, seen)
      this.alert += dt
      this.goal = { x: seen.x, z: seen.z }
      this.memory = 4
      if (this.alert > o.level.react) {
        if (p.dive && d < 7 && aim < 0.4) o.use(p, 'Space')
        else if (!p.dive && d < 3.7 && aim < 0.9) o.use(p, 'KeyE')
        // Charges are eager on purpose. Clever divers bait them into rocks.
        else if (!p.dive && o.time > 14 && d > 6 && d < 12.5 && aim < 0.16) o.use(p, 'Space')
        else if (!p.dive && open && d > 9 && o.time > 24 && this.roll() < dt * 0.7) o.use(p, 'KeyQ')
      }
      const lead = Math.min(0.5, d / 22)
      return this.go(p, { x: seen.x + seen.vx * lead, z: seen.z + seen.vz * lead }, o, dt)
    }
    this.alert = 0
    const duck = near(p, o.decoys)
    if (duck && distance(p, duck) < o.level.hearing * 1.2) {
      this.goal = { x: duck.x, z: duck.z }
      this.memory = 2
      if (distance(p, duck) < 2.6) o.use(p, 'KeyE')
    } else {
      const heard = near(
        p,
        prey.filter((q) => q.vibe && distance(p, q) < o.level.hearing * (0.35 + q.loud)),
      )
      if (heard && (!this.goal || this.memory < 1.5)) {
        this.goal = { x: heard.x + (this.roll() - 0.5) * 8, z: heard.z + (this.roll() - 0.5) * 8 }
        this.memory = 5
      }
    }
    if (!this.goal || this.memory < 0 || distance(p, this.goal) < 2.5) {
      this.memory = 12
      if (o.time > 20) o.use(p, 'KeyF')
      const open = o.spots.filter((b) => b.done < 1)
      const busy = open.slice().sort((a, b) => b.done - a.done || distance(p, a) - distance(p, b))
      const next = o.boat ? exit : (busy[this.patrol++ % Math.max(1, Math.min(3, busy.length))] ?? exit)
      this.goal = { x: next.x + (this.roll() - 0.5) * 9, z: next.z + (this.roll() - 0.5) * 9 }
    }
    return this.go(p, this.goal, o, dt)
  }
  private crew(p: Swimmer, o: Tide, dt: number): Stroke {
    if (p.bleed) return still
    const shark = o.all.find((q) => q.shark),
      mates = o.all.filter((q) => !q.shark && !flying(q) && q !== p),
      d = shark && (!shark.dive || distance(p, shark) < 6) ? distance(p, shark) : 99
    this.alert = d < 14 && !shark!.stun ? this.alert + dt : 0
    if (this.alert > o.level.react) {
      if (d < 8.2 && !shark!.guard && this.roll() < dt * 1.3) o.use(p, 'KeyQ')
      if (d < 7 && p.charge) o.use(p, 'KeyF')
      if (d > 8 && d < 13) o.use(p, 'Space')
      const exitNear = o.boat && distance(p, exit) < 20
      if (d < 11 && !exitNear && !p.raft) {
        // Take cover when kelp is closer than the shark, otherwise swim to open water.
        const cover = kelp
          .map(([x, z]) => ({ x, z }))
          .filter((k) => distance(p, k) < 9 && distance(k, shark!) > distance(k, p) + 2)[0]
        if (cover && d > 6) return inKelp(p) ? still : this.go(p, cover, o, dt, true)
        let best = still,
          top = -1e9
        for (let i = 0; i < 12; i++) {
          const a = (i * Math.PI) / 6,
            q = { x: p.x + Math.sin(a) * 7, z: p.z + Math.cos(a) * 7 }
          if (Math.abs(q.x) > 56 || Math.abs(q.z) > 48 || !o.nav.clearLine(p, q)) continue
          const v = distance(q, shark!) + (this.goal ? -0.15 * distance(q, this.goal) : 0)
          if (v > top) {
            top = v
            best = { x: Math.sin(a), z: Math.cos(a), quiet: false, sprint: true }
          }
        }
        return best
      }
    }
    const down = near(
      p,
      mates.filter((q) => q.bleed > 2 && distance(q, p) < 34),
    )
    const med =
      p.health < 3 &&
      near(
        p,
        o.caches.filter((c) => c.kind === 'med' && c.ready <= o.time),
      )
    if (down && (d > 8 || p.raft)) this.goal = down
    else if (o.boat) this.goal = exit
    else if (med && distance(p, med) < 24) this.goal = med
    else {
      const cost = (b: Beacon) =>
        distance(p, b) +
        (mates.some((q) => distance(q, b) < 3.5) ? 16 : 0) -
        b.done * 12 +
        ((p.paint * 7) % 5)
      const open = o.spots.filter((b) => b.done < 1)
      if (!open.length) return still
      this.goal = open.reduce((m, b) => (cost(b) < cost(m) ? b : m))
    }
    const reach = this.goal === exit ? 1 : this.goal === med ? 0.6 : 2.2
    return distance(p, this.goal) < reach ? still : this.go(p, this.goal, o, dt, !!o.boat && p.air > 0.5)
  }
}
