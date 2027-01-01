// Visiting people: tour boats with photographers, snorkellers and bathers off the beaches.
// They are ordinary bodies in the simulation, so anybody can meet, follow, scare or eat them.
import { clamp } from '../common/net'
import { hpOf, lengthOf, species, type Zone } from './data'
import { afloat, eyeHeight, fromDeck, toDeck, yacht } from './dive'
import { bits, Lock, type Input } from './move'
import type { Animal, Sim, V } from './sim'
import { blocksAt, edge, floor, isles, zoneAt } from './world'

export const label = (a: Animal) =>
  a.kind === 'human' ? 'a diver' : 'a wild ' + species[a.kind].name.toLowerCase()

export type Tour = {
  id: number
  zone: Zone
  bx: number
  bz: number
  byaw: number
  bv: number
  to?: { x: number; z: number } // set while under way
  until: number // time to call everybody back
  crew: string[]
}
type Post = {
  tour?: Tour
  seat: number
  surface: boolean // snorkels instead of diving
  home: V
  out: number // earliest time for the next jump
  shot: number // next photo
  subject: string
}
const routes: Zone[] = ['tropics', 'open', 'antarctica', 'tropics', 'jungle', 'fishing', 'open', 'sanctuary']
const team = 4
const turn = (from: number, to: number, most: number) =>
  from + clamp(Math.atan2(Math.sin(to - from), Math.cos(to - from)), -most, most)
const gap = (a: V, b: V) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)

// A straight course without islands, shoals or ice in the way.
export function clearLeg(a: { x: number; z: number }, b: { x: number; z: number }) {
  const l = Math.hypot(b.x - a.x, b.z - a.z),
    n = Math.ceil(l / 6)
  for (let i = 1; i <= n; i++) {
    const x = a.x + ((b.x - a.x) * i) / n,
      z = a.z + ((b.z - a.z) * i) / n
    if (Math.max(Math.abs(x), Math.abs(z)) > edge - 14 || floor(x, z) > -3) return false
    if (blocksAt(x, z).some((q) => q.top > -2 && Math.hypot(q.x - x, q.z - z) < q.r + 8)) return false
  }
  return true
}

export class People {
  tours: Tour[] = []
  bathers: string[] = []
  private posts = new Map<string, Post>()
  constructor(readonly sim: Sim) {
    routes.forEach((zone, id) => {
      let at = sim.water(zone, 8)
      for (let i = 0; i < 40 && !afloat(at.x, at.z, 0); i++) at = sim.water(zone, 8)
      const t: Tour = {
        id,
        zone,
        bx: at.x,
        bz: at.z,
        byaw: 0,
        bv: 0,
        until: 6 + id * 5,
        crew: [],
      }
      for (let seat = 0; seat < team; seat++) this.enlist(t, seat)
      this.tours.push(t)
    })
    for (let i = 0; i < 4; i++) for (let k = 0; k < 3; k++) this.bathe(i, k)
  }
  private enlist(t: Tour, seat: number) {
    const a = this.sim.person({ x: t.bx, y: yacht.deck + eyeHeight, z: t.bz }, t.zone)
    a.riding = t.id
    t.crew[seat] = a.id
    this.posts.set(a.id, {
      tour: t,
      seat,
      surface: seat === team - 1,
      home: { x: t.bx, y: -4, z: t.bz },
      out: 0,
      shot: 0,
      subject: '',
    })
    this.seat(a, t, seat)
  }
  private bathe(isle: number, k: number) {
    const s = this.sim,
      i = isles[isle]
    for (let n = 0; n < 60; n++) {
      const a = s.range(0, Math.PI * 2),
        d = i.r * s.range(0.95, 1.5),
        x = i.x + Math.cos(a) * d,
        z = i.z + Math.sin(a) * d,
        f = floor(x, z)
      if (f > -1.5 || f < -6) continue
      const p = s.person({ x, y: -0.3, z }, 'tropics')
      this.bathers[isle * 3 + k] = p.id
      this.posts.set(p.id, {
        seat: isle * 3 + k,
        surface: true,
        home: { x, y: -0.3, z },
        out: 0,
        shot: 0,
        subject: '',
      })
      return
    }
  }
  private seat(a: Animal, t: Tour, seat: number) {
    const p = fromDeck(t, seat % 2 ? 1.35 : -1.35, -1.1 - Math.floor(seat / 2) * 1.5)
    Object.assign(a.b, { ...p, y: yacht.deck + eyeHeight, vx: 0, vy: 0, vz: 0, land: true, air: true, pitch: 0 })
    a.b.yaw = t.byaw + (seat % 2 ? -0.7 : 0.7)
  }
  private dismiss(id: string) {
    const s = this.sim
    s.animals = s.animals.filter((q) => q.id !== id)
    s.byId.delete(id)
    this.posts.delete(id)
  }
  private watched(at: V, r: number) {
    return this.sim.animals.some((q) => !q.bot && this.sim.live(q) && gap(q.b, at) < r)
  }
  // Boats like to drop their divers near somebody interesting, then move on.
  private course(t: Tour) {
    const s = this.sim,
      here = { x: t.bx, z: t.bz },
      fits = (x: number, z: number, from = here) =>
        zoneAt(x, z) === t.zone &&
        floor(x, z) < -5 &&
        afloat(x, z, t.byaw) &&
        clearLeg(from, { x, z }) &&
        this.tours.every((q) => q === t || Math.hypot((q.to?.x ?? q.bx) - x, (q.to?.z ?? q.bz) - z) > 28)
    const stars = s.animals.filter(
      (q) => !q.bot && q.kind !== 'human' && s.live(q) && zoneAt(q.b.x, q.b.z) === t.zone,
    )
    if (stars.length && s.random() < 0.75) {
      const star = stars[Math.floor(s.random() * stars.length)].b,
        // A boat nobody can see skips the long crossing and arrives from just over the horizon.
        unseen = !this.watched({ ...here, y: 0 }, 150) && t.crew.every((id) => {
            const a = s.byId.get(id)
            return !a || !this.watched(a.b, 110)
          })
      for (let i = 0; i < 30; i++) {
        const a = s.range(0, Math.PI * 2),
          d = s.range(18, 32),
          x = star.x + Math.cos(a) * d,
          z = star.z + Math.sin(a) * d
        if (!unseen) {
          if (fits(x, z)) return { x, z }
          continue
        }
        const from = { x: star.x + Math.cos(a) * 150, z: star.z + Math.sin(a) * 150 }
        if (this.watched({ ...from, y: 0 }, 125) || !afloat(from.x, from.z, 0) || !fits(x, z, from)) continue
        t.bx = from.x
        t.bz = from.z
        t.byaw = Math.atan2(from.x - x, from.z - z)
        return { x, z }
      }
    }
    for (let i = 0; i < 24; i++) {
      const a = s.range(0, Math.PI * 2),
        d = s.range(70, 260),
        x = t.bx + Math.cos(a) * d,
        z = t.bz + Math.sin(a) * d
      if (fits(x, z)) return { x, z }
    }
  }
  tick(dt: number) {
    const s = this.sim
    for (const t of this.tours) {
      const crew = t.crew.map((id) => s.byId.get(id))
      if (t.to) {
        const dx = t.to.x - t.bx,
          dz = t.to.z - t.bz,
          d = Math.hypot(dx, dz),
          want = Math.atan2(-dx, -dz),
          off = Math.abs(Math.atan2(Math.sin(want - t.byaw), Math.cos(want - t.byaw)))
        // Turn on the spot first, then run a straight line that was checked for depth.
        t.byaw = turn(t.byaw, want, dt * 0.7)
        t.bv += clamp((off > 0.35 ? 0.6 : Math.min(9, 1 + d * 0.3)) - t.bv, -5 * dt, 3 * dt)
        const x = t.bx - Math.sin(t.byaw) * t.bv * dt,
          z = t.bz - Math.cos(t.byaw) * t.bv * dt
        if (d < 3 || !afloat(x, z, t.byaw)) {
          t.to = undefined
          t.bv = 0
          t.until = s.time + s.range(65, 100)
          crew.forEach((a, i) => {
            const p = a && this.posts.get(a.id)
            if (!p) return
            p.out = s.time + 1.5 + i * 1.3
            p.home = { x: t.bx, y: -4, z: t.bz }
          })
        } else {
          t.bx = x
          t.bz = z
        }
      } else if (s.time > t.until) {
        const away = crew.filter((a) => a && s.live(a) && a.riding === undefined) as Animal[]
        // Nobody is left behind. Stragglers climb aboard once no player is around to see it.
        if (s.time > t.until + 40) for (const a of away) if (!this.watched(a.b, 45)) this.board(a, t)
        if (away.every((a) => a.riding !== undefined)) {
          const to = this.course(t)
          if (!to) t.until = s.time + 20
          else {
            t.crew.forEach((id, seat) => {
              if (s.live(s.byId.get(id))) return
              this.dismiss(id)
              this.enlist(t, seat)
            })
            t.to = to
          }
        }
      }
      for (const a of crew) {
        if (!a || a.riding !== t.id || !s.live(a)) continue
        const p = this.posts.get(a.id)!
        this.seat(a, t, p.seat)
        a.hp = Math.min(hpOf('human', 1), a.hp + dt * 4)
        if (t.to || s.time > t.until - 12 || s.time < p.out || this.menace(a, 20)) continue
        const edgeOf = fromDeck(t, (p.seat % 2 ? 1 : -1) * (yacht.beam + 0.9), -1 - p.seat * 0.6)
        a.riding = undefined
        Object.assign(a.b, { ...edgeOf, y: 0.9, vy: -1, land: false })
        s.emit({ type: 'plunge', x: edgeOf.x, y: 0, z: edgeOf.z })
      }
    }
    this.bathers.forEach((id, n) => {
      const a = s.byId.get(id),
        p = this.posts.get(id)
      if (!a || !p || s.live(a) || s.time - a.diedAt < 40 || this.watched(p.home, 70)) return
      this.dismiss(id)
      this.bathe(Math.floor(n / 3), n % 3)
    })
    for (const c of this.craft()) if (Math.abs(c.bv) > 0.5) s.fleet.shove(c.bx, c.bz, c.byaw, dt)
  }
  private board(a: Animal, t: Tour) {
    a.riding = t.id
    const p = this.posts.get(a.id)!
    p.out = this.sim.time + 9
    p.subject = ''
    a.mind!.fear = ''
    this.seat(a, t, p.seat)
  }
  // The closest animal that could eat a swimmer.
  private menace(a: Animal, r: number) {
    const s = this.sim
    let best: Animal | undefined
    for (const t of s.near(a.b, r)) {
      const scary = species[t.kind].hunts.includes('human') && lengthOf(t.kind, t.b.g) > 1.9
      if (scary && !t.b.camo && (!best || gap(t.b, a.b) < gap(best.b, a.b))) best = t
    }
    return best
  }
  think(a: Animal): Input {
    const s = this.sim,
      b = a.b,
      m = a.mind!,
      p = this.posts.get(a.id),
      still = { yaw: b.yaw, pitch: 0, bits: 0 }
    if (!p || a.riding !== undefined) return still
    if (b.lock !== Lock.free || a.holder)
      return { ...still, bits: Math.floor(s.time * 3 + a.n) % 2 ? bits.up | bits.left : 0 }
    if (s.time >= m.next) {
      m.next = s.time + 0.35
      const t = this.menace(a, 15)
      if (t) {
        m.fear = t.id
        m.fearful = s.time + 5
      }
      p.subject = ''
      if (!t && s.time > m.fearful && !this.recall(p)) {
        let near = 15
        for (const q of s.near(b, near)) {
          if (q.kind === 'human' || q.b.camo || q.b.lock === Lock.hidden) continue
          if (lengthOf(q.kind, q.b.g) < 0.2 || Math.hypot(q.b.x - p.home.x, q.b.z - p.home.z) > 26) continue
          // A player is always the best picture.
          const d = gap(q.b, b) * (q.bot ? 1 : 0.35)
          if (d < near) {
            near = d
            p.subject = q.id
          }
        }
      }
    }
    const fear = s.time < m.fearful ? s.byId.get(m.fear) : undefined,
      back = this.recall(p),
      go = (to: V, run = false): Input => {
        const dx = to.x - b.x,
          dz = to.z - b.z
        return {
          yaw: turn(b.yaw, Math.atan2(-dx, -dz), run ? 0.3 : 0.1),
          pitch: clamp(Math.atan2(to.y - b.y, Math.hypot(dx, dz)), -1.2, 1.2),
          bits: bits.fwd | (run ? bits.run : 0),
        }
      }
    if ((fear || back) && p.tour) {
      const at = toDeck(p.tour, b.x, b.z)
      if (Math.abs(at.x) < yacht.beam + 1.8 && at.z > -yacht.bow - 2 && at.z < yacht.stern + 2 && b.y > -1.7) {
        this.board(a, p.tour)
        return still
      }
      return go({ x: p.tour.bx, y: -0.2, z: p.tour.bz }, true)
    }
    if (fear && s.live(fear)) {
      // Off a beach the nearest island is the way out.
      const i = isles.reduce((q, r) =>
        Math.hypot(r.x - b.x, r.z - b.z) - r.r < Math.hypot(q.x - b.x, q.z - b.z) - q.r ? r : q,
      )
      if (b.land && floor(b.x, b.z) > 0.2) return still
      return go({ x: i.x, y: -0.2, z: i.z }, true)
    }
    const q = s.byId.get(p.subject)
    if (q && s.live(q)) {
      const d = gap(q.b, b),
        reach = 2.3 + lengthOf(q.kind, q.b.g) * 0.75,
        face = go({ x: q.b.x, y: Math.min(q.b.y, -0.4), z: q.b.z })
      const aim = Math.atan2(-(q.b.x - b.x), -(q.b.z - b.z)),
        steady = Math.abs(Math.atan2(Math.sin(aim - b.yaw), Math.cos(aim - b.yaw))) < 0.3
      if (steady && s.time > p.shot) {
        if (p.shot) s.emit({ type: 'snap', n: a.n, x: b.x, y: b.y, z: b.z })
        p.shot = s.time + s.range(2.5, 6)
      }
      face.bits = d > reach + 1.2 ? bits.fwd : d < reach - 0.8 ? bits.back : 0
      return face
    }
    if (gap(m.goal, b) < 1.4 || s.random() < 0.004 || Math.hypot(m.goal.x - p.home.x, m.goal.z - p.home.z) > 24) {
      for (let i = 0; i < 8; i++) {
        const t = s.range(0, Math.PI * 2),
          d = s.range(4, p.tour ? 17 : 11),
          x = p.home.x + Math.cos(t) * d,
          z = p.home.z + Math.sin(t) * d,
          f = floor(x, z)
        if (f > -1.2) continue
        m.goal = { x, z, y: p.surface ? -0.25 : -s.range(1.5, Math.max(1.6, Math.min(13, -f - 1.2))) }
        break
      }
    }
    // Some bathers stop now and then to look around.
    if (!p.tour && Math.floor(s.time / 7 + a.n) % 3 === 0) return { ...still, bits: bits.up }
    return go(m.goal)
  }
  private recall(p: Post) {
    return !!p.tour && (!!p.tour.to || this.sim.time > p.tour.until)
  }
  // Every hull in the water: tours, and the boats of living investigators.
  craft() {
    return [
      ...this.tours.map((t) => ({ id: t.id, bx: t.bx, bz: t.bz, byaw: t.byaw, bv: t.bv, owner: 0 })),
      ...this.sim.animals
        .filter((a) => !a.bot && a.kind === 'human' && this.sim.live(a) && a.b.bx !== undefined)
        .map((a) => ({
          id: 1000 + a.n,
          bx: a.b.bx!,
          bz: a.b.bz!,
          byaw: a.b.byaw!,
          bv: a.b.bv!,
          owner: a.n,
        })),
    ]
  }
  view(at: V) {
    const r = (n: number) => Math.round(n * 100) / 100
    return this.craft()
      .filter((c) => Math.abs(c.bx - at.x) < 260 && Math.abs(c.bz - at.z) < 260)
      .map((c) => [c.id, r(c.bx), r(c.bz), r(c.byaw), r(c.bv), c.owner])
  }
}
