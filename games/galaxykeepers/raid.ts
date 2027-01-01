// Ship guns work on every contract. Pirates only ambush Hardcore crews.
import {
  battery,
  foeKinds,
  foes,
  guns,
  items,
  level as upgradeLevel,
  place,
  places,
  raids,
  small,
  type FoeKind,
} from './data'
import { type V } from './ground'
import { forward, gapTo, reach, rocks, type Ship, type Stick } from './space'
import { bit, Lock, look } from './walk'
import type { Held, Mate, Sim } from './sim'

export const foeStates = ['warp', 'close', 'pass', 'flank', 'latch', 'run', 'flee'] as const
export type Foe = V & {
  id: number
  kind: FoeKind
  u: V // velocity relative to the ship
  yaw: number
  pitch: number
  roll: number
  hp: number
  max: number
  state: (typeof foeStates)[number]
  t: number
  cd: number
  burst: number
  side: V // flank slot, unit vector in the ship's frame
  hold: Held[]
  speed: number
}
export type Bolt = V & {
  vx: number
  vy: number
  vz: number
  t: number
  foe: boolean
  damage: number
  by?: Mate
}
export type Pod = V & {
  id: number
  vx: number
  vy: number
  vz: number
  t: number
  item?: Held
  credits: number
}
export type Raid = {
  t: number
  warn: number
  foes: Foe[]
  pods: Pod[]
  clamp?: { foe: number; hp: number; strain: number; next: number }
  taken: number
  kills: number
  stolen: number
  crew: number // ships that came
}
const sub = (a: V, b: V): V => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z })
const len = (a: V) => Math.hypot(a.x, a.y, a.z)
const unit = (a: V): V => {
  const l = len(a) || 1
  return { x: a.x / l, y: a.y / l, z: a.z / l }
}
const dot = (a: V, b: V) => a.x * b.x + a.y * b.y + a.z * b.z
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
type Turn = { yaw: number; pitch: number; roll: number }
// Ship frame to system frame and back. Same order as the client's Euler 'YXZ'.
export function outward(s: Turn, v: V): V {
  const cr = Math.cos(s.roll),
    sr = Math.sin(s.roll),
    cp = Math.cos(s.pitch),
    sp = Math.sin(s.pitch),
    cy = Math.cos(s.yaw),
    sy = Math.sin(s.yaw)
  const x = v.x * cr - v.y * sr,
    a = v.x * sr + v.y * cr,
    y = a * cp - v.z * sp,
    z = a * sp + v.z * cp
  return { x: x * cy + z * sy, y, z: z * cy - x * sy }
}
export function inward(s: Turn, v: V): V {
  const cr = Math.cos(s.roll),
    sr = Math.sin(s.roll),
    cp = Math.cos(s.pitch),
    sp = Math.sin(s.pitch),
    cy = Math.cos(s.yaw),
    sy = Math.sin(s.yaw)
  const x = v.x * cy - v.z * sy,
    b = v.x * sy + v.z * cy,
    a = v.y * cp + b * sp,
    z = b * cp - v.y * sp
  return { x: x * cr + a * sr, y: a * cr - x * sr, z }
}
export const pitchOf = (post: number, pitch: number) =>
  post === 1
    ? Math.max(-0.32, Math.min(1.35, pitch))
    : post === 2
      ? Math.max(-1.35, Math.min(0.32, pitch))
      : pitch
export const eyeBack = (speed: number) => 27 + speed * 0.03
// The pilot looks from behind the ship, so nose guns converge on the point under the crosshair.
export function helmAim(yaw: number, pitch: number, speed: number, m: V): V {
  const back = look(yaw * 0.9, pitch * 0.9),
    d = look(yaw, pitch),
    far = 230,
    k = eyeBack(speed)
  return unit({
    x: -back.x * k + d.x * far - m.x,
    y: 9.7 - back.y * k + d.y * far - m.y,
    z: -back.z * k + d.z * far - m.z,
  })
}
// Chance that pirates wait along a flight. A loaded hold draws them in.
export const ambushOdds = (cargo: boolean) => (cargo ? 0.145 : 0.072)
export const newRaid = (): Raid => ({
  t: 0,
  warn: raids.warn,
  foes: [],
  pods: [],
  taken: 0,
  kills: 0,
  stolen: 0,
  crew: 0,
})

export class Pirates {
  raid?: Raid
  bolts: Bolt[] = []
  shield = 100
  quiet = 99 // seconds since the ship was hit
  heat = [0, 0, 0]
  hot = [false, false, false]
  wait = [0, 0, 0]
  relay = 0
  due = Infinity // At most one ambush per flight.
  private weave = 0
  private shots = 0
  constructor(private readonly s: Sim) {}
  // Called whenever the ship leaves a world.
  reset(first = false) {
    const cargo = this.s.cargo.length
    this.raid = undefined
    this.bolts = []
    this.shield = 100
    this.heat = [0, 0, 0]
    const ambush = this.s.random() < ambushOdds(!!cargo)
    this.due = ambush ? (first ? 7 : 3) + this.s.random() * 8 : Infinity
  }
  get jam() {
    return !!this.raid && !this.raid.warn && this.raid.foes.some((f) => f.state !== 'flee')
  }
  tick(dt: number) {
    const { s } = this,
      ship = s.ship
    this.quiet += dt
    this.relay = Math.max(0, this.relay - dt)
    if (this.quiet > 4.5) this.shield = Math.min(100, this.shield + dt * 9)
    this.heat = this.heat.map((h, i) => {
      const v = Math.max(0, h - dt * guns.cool)
      if (v < guns.resume) this.hot[i] = false
      return v
    })
    this.wait = this.wait.map((v) => Math.max(0, v - dt))
    const f = forward(ship),
      sv = { x: f.x * ship.speed, y: f.y * ship.speed, z: f.z * ship.speed }
    for (const c of s.crew) if (c.body.lock === Lock.seat && c.last.bits & bit.fire) this.fire(c)
    const r = this.raid
    this.fly(dt, sv)
    if (!r || r !== this.raid) {
      if (this.raid) return
      // Far from every world, under way, and never right after a start.
      if (!s.hard || ship.speed < 18 || places.some((p) => gapTo(ship, p) < reach(p) + 45)) return
      if ((this.due -= dt) > 0) return
      this.raid = newRaid()
      s.event('raid', { x: 0, y: 2, z: -6 })
      s.say('Pirates on an intercept course. Man the turrets!', 'bad')
      return
    }
    r.t += dt
    if (r.warn > 0) {
      if ((r.warn -= dt) <= 0) {
        r.warn = 0
        this.arrive(r)
      }
      return
    }
    for (const q of [...r.foes]) this.think(r, q, sv, dt)
    if (r.clamp) this.pull(r, dt)
    this.scoop(r, dt)
    const live = r.foes.length
    if (!live && !r.pods.length) return this.done(r)
    if (r.t > raids.limit && r.foes.some((q) => q.state !== 'flee' && q.state !== 'run')) {
      s.say('A Guild patrol is near. The pirates break off', 'good')
      for (const q of r.foes) if (q.state !== 'run') this.set(q, 'flee')
      r.clamp = undefined
    }
  }
  private done(r: Raid) {
    this.raid = undefined
    this.bolts = []
    this.due = Infinity
    if (r.kills) {
      this.s.event('clear', { x: 0, y: 2, z: 0 })
      this.s.say(
        r.stolen
          ? 'The raid is over. They got away with ' + r.stolen + ' credits of loot'
          : 'Raid beaten. The hold is safe',
        r.stolen ? 'info' : 'good',
      )
    } else this.s.say('The pirates are gone')
  }
  private arrive(r: Raid) {
    const { s } = this,
      n = Math.min(4, 2 + Math.floor((s.term + s.crew.filter((c) => !c.bot).length - 1) / 2)),
      rich = s.cargo.length > 0 || s.credits >= 60
    const list: FoeKind[] = Array.from({ length: n }, () => 'raider')
    if (rich) list.push('skiff')
    if (s.term > 1 || (s.term > 0 && s.random() < 0.5)) list.push('corsair')
    list.forEach((kind, i) => {
      // They drop out of warp ahead, spread like a fan.
      const a = ((i + 0.5) / list.length - 0.5) * 2.2 + (s.random() - 0.5) * 0.3,
        d = 250 + i * 16,
        p = outward(s.ship, { x: Math.sin(a) * d, y: (s.random() - 0.35) * 70, z: -Math.cos(a) * d }),
        hp = Math.round(foes[kind].hp * (0.9 + s.term * 0.12))
      const f: Foe = {
        id: s.uid(),
        kind,
        x: s.ship.x + p.x,
        y: s.ship.y + p.y,
        z: s.ship.z + p.z,
        u: unit({ x: -p.x, y: -p.y, z: -p.z }),
        yaw: 0,
        pitch: 0,
        roll: 0,
        hp,
        max: hp,
        state: 'warp',
        t: -i * 0.35,
        cd: 1.5 + i * 0.7,
        burst: 0,
        side: unit({ x: i % 2 ? 1 : -1, y: s.random() * 0.9 - 0.3, z: 0.5 + s.random() * 0.6 }),
        hold: [],
        speed: 10,
      }
      this.face(f, f.u, 9)
      r.foes.push(f)
    })
    r.crew = list.length
    s.event('ambush', { x: 0, y: 2, z: -6 })
    s.say(rich ? 'Pirates! They want the cargo' : 'Pirates! Shoot them down or outrun them', 'bad')
  }
  private set(q: Foe, state: Foe['state']) {
    q.state = state
    q.t = 0
  }
  private face(q: Foe, d: V, dt: number) {
    const yaw = Math.atan2(-d.x, -d.z),
      turn = wrap(yaw - q.yaw)
    q.yaw = wrap(q.yaw + turn * Math.min(1, dt * 6))
    q.pitch += (Math.asin(Math.max(-1, Math.min(1, d.y))) - q.pitch) * Math.min(1, dt * 6)
    q.roll += (Math.max(-1.1, Math.min(1.1, turn * 2.4)) - q.roll) * Math.min(1, dt * 4)
  }
  private think(r: Raid, q: Foe, sv: V, dt: number) {
    const { s } = this,
      k = foes[q.kind],
      ship = s.ship
    q.t += dt
    if (q.state === 'warp') {
      if (q.t > 0.9) this.set(q, q.kind === 'raider' && r.foes.indexOf(q) % 2 ? 'flank' : 'close')
      return
    }
    const to = sub(ship, q),
      d = len(to),
      n = unit(to)
    let want = n,
      speed = k.speed,
      nose: V | undefined
    // Pirates keep pace with a cruising ship and fall behind a boosting one.
    let drag = ship.boost ? 0.66 : 1
    if (q.state === 'close') {
      if (q.kind === 'skiff') {
        const slot = outward(ship, { x: 0, y: -7, z: 36 }),
          at = { x: ship.x + slot.x, y: ship.y + slot.y, z: ship.z + slot.z },
          gap = sub(at, q),
          l = len(gap)
        want = unit(gap)
        speed = Math.min(k.speed, 8 + l * 0.7)
        if (l < 7 && !r.clamp && q.t > 2) {
          this.set(q, 'latch')
          r.clamp = { foe: q.id, hp: raids.clamp, strain: 0, next: raids.pull }
          s.event('clamp', { x: 0, y: 2, z: 7 })
          s.say('A looter clamped the hold! Shoot the clamp or shake it off', 'bad')
        }
      } else if (d < (q.kind === 'corsair' ? 95 : 52)) {
        this.set(q, 'pass')
        // Break to the side the nose already leans to.
        q.side = unit({
          x: n.y * q.u.z - n.z * q.u.y + q.side.x,
          y: 0.5 * Math.sign(q.side.y || 1) + s.random() * 0.4,
          z: n.x * q.u.y - n.y * q.u.x + q.side.z,
        })
      } else if (q.kind === 'raider') speed *= d > 200 ? 1.35 : 1
    } else if (q.state === 'pass') {
      // Roll away and jink, then come around again or slide into a flank.
      const w = Math.sin(q.t * 5 + q.id) * 0.5
      want = unit({
        x: -n.x * 0.7 + q.side.x + w * n.z,
        y: -n.y * 0.7 + q.side.y + w * 0.5,
        z: -n.z * 0.7 + q.side.z - w * n.x,
      })
      speed *= 1.25
      if (q.t > 2.3 + (q.id % 3) * 0.4 || d > 210) {
        this.set(q, s.random() < 0.55 ? 'flank' : 'close')
        q.side = unit({ x: s.random() < 0.5 ? -1 : 1, y: s.random() * 1.2 - 0.4, z: s.random() * 1.4 - 0.2 })
      }
    } else if (q.state === 'flank') {
      const slot = outward(ship, { x: q.side.x * 125, y: q.side.y * 85, z: q.side.z * 125 }),
        gap = sub({ x: ship.x + slot.x, y: ship.y + slot.y, z: ship.z + slot.z }, q),
        l = len(gap)
      want = unit(gap)
      if (l < 34) {
        // In position: match speed, turn the nose and shoot.
        speed = 12
        nose = n
      }
      if (q.t > 7 || (l < 34 && q.t > 4.5)) this.set(q, 'close')
    } else if (q.state === 'latch') {
      const slot = outward(ship, { x: Math.sin(q.t * 0.9) * 2.5, y: -7 + Math.sin(q.t * 1.3) * 1.5, z: 36 }),
        e = Math.min(1, dt * 7)
      q.x += (ship.x + slot.x - q.x) * e + sv.x * dt * (1 - e)
      q.y += (ship.y + slot.y - q.y) * e + sv.y * dt * (1 - e)
      q.z += (ship.z + slot.z - q.z) * e + sv.z * dt * (1 - e)
      q.u = n
      this.face(q, n, dt)
      return
    } else if (q.state === 'run' || q.state === 'flee') {
      want = unit({ x: -n.x + Math.sin(q.t * 2 + q.id) * 0.25, y: -n.y + Math.cos(q.t * 1.7) * 0.2, z: -n.z })
      // A looter runs at its own speed, so a boosting ship can catch it.
      drag = q.state === 'run' ? 0 : 1
      speed = q.state === 'run' ? 82 : 95
      if (q.t > (q.state === 'run' ? raids.chase : 3.4) || d > raids.escape) {
        r.foes.splice(r.foes.indexOf(q), 1)
        if (q.hold.length) {
          r.stolen += q.hold.reduce((a, o) => a + o.value, 0)
          s.say('The looter jumped away with your cargo', 'bad')
        }
        s.event('jump', sub(q, ship), { b: foeKinds.indexOf(q.kind) })
        return
      }
    }
    if (q.state !== 'run' && d > raids.escape) {
      r.foes.splice(r.foes.indexOf(q), 1)
      if (!r.foes.length) s.say('You outran them', 'good')
      return
    }
    const turn = Math.min(1, k.turn * dt)
    q.u = unit({
      x: q.u.x + (want.x - q.u.x) * turn * 2,
      y: q.u.y + (want.y - q.u.y) * turn * 2,
      z: q.u.z + (want.z - q.u.z) * turn * 2,
    })
    q.speed += (speed - q.speed) * Math.min(1, dt * 1.8)
    q.x += (sv.x * drag + q.u.x * q.speed) * dt
    q.y += (sv.y * drag + q.u.y * q.speed) * dt
    q.z += (sv.z * drag + q.u.z * q.speed) * dt
    this.face(q, nose ?? q.u, dt)
    for (const o of rocks) {
      const g = sub(q, o),
        l = len(g),
        min = o.r + k.size
      if (l < min) {
        q.x = o.x + (g.x / (l || 1)) * min
        q.y = o.y + (g.y / (l || 1)) * min
        q.z = o.z + (g.z / (l || 1)) * min
      }
    }
    // Guns.
    q.cd -= dt
    if (!k.burst || q.state === 'flee' || q.state === 'run' || q.cd > 0 || d > 270) return
    if (!q.burst && dot(nose ?? q.u, n) < 0.86) return
    q.burst = q.burst ? q.burst - 1 : k.burst
    q.cd = q.burst ? 0.17 : k.every * (0.8 + s.random() * 0.5)
    if (!q.burst) return
    const miss = 7 + d * 0.035,
      aim = unit({
        x: to.x + (s.random() - 0.5) * miss * 2,
        y: to.y + 2 + (s.random() - 0.5) * miss * 2,
        z: to.z + (s.random() - 0.5) * miss * 2,
      })
    this.bolt(q, aim, sv, guns.foeBolt, true, k.damage)
  }
  private bolt(from: V, d: V, sv: V, speed: number, foe: boolean, damage: number, by?: Mate) {
    if (this.bolts.length > 90) this.bolts.shift()
    this.bolts.push({
      x: from.x,
      y: from.y,
      z: from.z,
      vx: d.x * speed + sv.x,
      vy: d.y * speed + sv.y,
      vz: d.z * speed + sv.z,
      t: 0,
      foe,
      damage,
      by,
    })
    const rel = sub(from, this.s.ship)
    this.s.event('bolt', rel, { b: foe ? 1 : 0, id: by?.id, to: [d] })
  }
  private fire(c: Mate) {
    const { s } = this,
      post = c.body.post,
      g = battery(post, s.ship.guns[post])
    if (this.wait[post] || this.hot[post] || (!post && s.ship.pilot !== c.id)) return
    this.wait[post] = g.delay
    this.heat[post] += g.heat
    if (this.heat[post] >= 1) {
      this.heat[post] = 1
      this.hot[post] = true
      s.event('hot', { x: 0, y: 2, z: 0 }, { id: c.id })
    }
    const f = forward(s.ship),
      sv = { x: f.x * s.ship.speed, y: f.y * s.ship.speed, z: f.z * s.ship.speed },
      yaw = c.last.yaw,
      pitch = pitchOf(post, c.last.pitch),
      aim = post
        ? look(yaw, pitch)
        : helmAim(
            Math.max(-0.85, Math.min(0.85, wrap(yaw))),
            Math.max(-0.8, Math.min(0.8, pitch)),
            s.ship.speed,
            s.plan.mounts[0],
          ),
      side = this.shots++ % 2 ? -1 : 1,
      m = s.plan.mounts[post],
      o = post
        ? {
            x: m.x + Math.cos(yaw) * side * 0.5 + aim.x * 2,
            y: m.y + aim.y * 2,
            z: m.z - Math.sin(yaw) * side * 0.5 + aim.z * 2,
          }
        : { x: side * 2.6, y: m.y, z: m.z },
      p = outward(s.ship, o)
    this.bolt(
      { x: s.ship.x + p.x, y: s.ship.y + p.y, z: s.ship.z + p.z },
      outward(s.ship, aim),
      sv,
      guns.bolt,
      false,
      g.damage * (c.bot ? 0.5 : 1),
      c,
    )
  }
  private fly(dt: number, sv: V) {
    const { s } = this,
      r = this.raid,
      ship = s.ship
    this.bolts = this.bolts.filter((b) => {
      b.t += dt
      const a = { x: b.x, y: b.y, z: b.z }
      b.x += b.vx * dt
      b.y += b.vy * dt
      b.z += b.vz * dt
      if (b.t > 1.7) return false
      // Closest pass during this tick, in the target's own moving frame.
      const near = (p: V, v: V) => {
        const q = sub(a, p),
          w = { x: (b.vx - v.x) * dt, y: (b.vy - v.y) * dt, z: (b.vz - v.z) * dt },
          k = Math.max(0, Math.min(1, -dot(q, w) / (dot(w, w) || 1)))
        return Math.hypot(q.x + w.x * k, q.y + w.y * k, q.z + w.z * k)
      }
      if (b.foe) {
        if (near(ship, sv) > 8.5) return true
        this.hit(b.damage, sub(b, ship))
        return false
      }
      const c = r?.clamp,
        thief = c && r.foes.find((q) => q.id === c.foe)
      if (c && thief) {
        const tail = outward(ship, { x: 0, y: 1, z: 13 }),
          grip = { x: ship.x + tail.x, y: ship.y + tail.y, z: ship.z + tail.z }
        if (near(grip, sv) < 5.5) {
          c.hp -= b.damage
          s.event('spark', sub(grip, ship), { a: Math.round(b.damage), id: b.by?.id })
          if (c.hp <= 0) this.free('The clamp is off!')
          return false
        }
      }
      for (const q of r?.foes ?? []) {
        if (q.state === 'warp' && q.t < 0.5) continue
        const v =
          q.state === 'latch'
            ? sv
            : { x: sv.x + q.u.x * q.speed, y: sv.y + q.u.y * q.speed, z: sv.z + q.u.z * q.speed }
        if (
          near(q, q.state === 'run' ? { x: q.u.x * q.speed, y: q.u.y * q.speed, z: q.u.z * q.speed } : v) >
          foes[q.kind].size * 0.62 + 2
        )
          continue
        this.wound(q, b.damage, b.by)
        return false
      }
      return true
    })
  }
  wound(q: Foe, damage: number, by?: Mate) {
    const { s } = this,
      r = this.raid
    if (!r || q.hp <= 0) return
    q.hp -= damage
    const rel = sub(q, s.ship)
    s.event('foehit', rel, { a: Math.round(damage), id: by?.id, b: q.id })
    if (q.hp > 0) {
      // A badly hurt raider may lose heart.
      if (q.kind === 'raider' && q.hp < q.max * 0.3 && q.state !== 'flee' && s.random() < 0.12)
        this.set(q, 'flee')
      return
    }
    r.foes.splice(r.foes.indexOf(q), 1)
    r.kills++
    if (by) by.kills++
    s.event('foedie', rel, { b: foeKinds.indexOf(q.kind), id: by?.id })
    if (r.clamp?.foe === q.id) r.clamp = undefined
    const pay = foes[q.kind].pay + s.term * 4
    for (const item of q.hold) this.spill(q, item)
    if (q.kind !== 'raider' || s.random() < 0.4) {
      const kind = small[Math.floor(s.random() * small.length)],
        [lo, hi] = items[kind].value
      this.spill(q, { id: s.uid(), kind, value: Math.round(lo + (hi - lo) * s.random()) })
    }
    this.spill(q, undefined, pay)
  }
  private spill(q: Foe, item?: Held, credits = 0) {
    const r = this.raid!,
      s = this.s,
      f = forward(s.ship),
      v = s.ship.speed * (q.state === 'run' ? 0 : 0.75),
      u = () => (s.random() - 0.5) * 16
    if (r.pods.length < 14)
      r.pods.push({
        id: s.uid(),
        x: q.x,
        y: q.y,
        z: q.z,
        vx: f.x * v + u(),
        vy: f.y * v + u(),
        vz: f.z * v + u(),
        t: raids.pod,
        item,
        credits,
      })
  }
  // The tractor beam pulls canisters in when the ship comes near.
  private scoop(r: Raid, dt: number) {
    const s = this.s,
      f = forward(s.ship)
    r.pods = r.pods.filter((p) => {
      p.t -= dt
      const to = sub(s.ship, p),
        d = len(to),
        n = unit(to)
      if (d < 95) {
        const v = 60 + (95 - d),
          e = Math.min(1, dt * 4)
        p.vx += (n.x * v + f.x * s.ship.speed - p.vx) * e
        p.vy += (n.y * v + f.y * s.ship.speed - p.vy) * e
        p.vz += (n.z * v + f.z * s.ship.speed - p.vz) * e
      } else {
        const e = 1 - Math.min(1, dt * 0.7)
        p.vx *= e
        p.vy *= e
        p.vz *= e
      }
      p.x += p.vx * dt
      p.y += p.vy * dt
      p.z += p.vz * dt
      if (d < 13) {
        if (p.item) {
          s.items.push({ ...p.item, x: 1.3 + s.random() * 1.6, y: 1.9, z: 3 + s.random() * 2.6, vy: 0.5 })
          s.say(`Scooped: ${items[p.item.kind].name}, ${p.item.value} credits`, 'good')
        } else {
          s.credits += p.credits
          s.say(`Pirate bounty: ${p.credits} credits`, 'good')
        }
        s.event('pod', { x: 2, y: 2, z: 4 }, { a: p.item?.value ?? p.credits })
        return false
      }
      if (p.t > 0) return true
      if (p.item) r.stolen += p.item.value
      return false
    })
  }
  private free(text: string) {
    const r = this.raid
    if (!r?.clamp) return
    const q = r.foes.find((o) => o.id === r.clamp!.foe)
    r.clamp = undefined
    this.s.event('unclamp', { x: 0, y: 2, z: 7 })
    this.s.say(text, 'good')
    if (!q) return
    if (q.hold.length) return this.set(q, 'run')
    // Empty-handed: circle and try again.
    this.set(q, 'pass')
    q.side = { x: this.s.random() < 0.5 ? -1 : 1, y: 0.3, z: 0.6 }
  }
  private pull(r: Raid, dt: number) {
    const s = this.s,
      c = r.clamp!,
      q = r.foes.find((o) => o.id === c.foe)
    if (!q) return void (r.clamp = undefined)
    // Hard turns at speed strain the cable.
    const f = forward(s.ship),
      last = (this.nose ??= f),
      swing = Math.acos(Math.max(-1, Math.min(1, dot(f, last)))) / dt
    this.nose = f
    c.strain = Math.max(0, c.strain + (swing * Math.min(1.3, 0.35 + s.ship.speed / 60) - 0.3) * dt)
    if (c.strain >= raids.shake) return this.free('You shook the looter off!')
    if ((c.next -= dt) > 0) return
    c.next = raids.pull
    const goods = s.items.filter((o) => s.aboard(o) && o.value > 0).sort((a, b) => b.value - a.value),
      got = goods[Math.min(goods.length - 1, Math.floor(s.random() * 3))]
    if (got) {
      s.items.splice(s.items.indexOf(got), 1)
      q.hold.push({ id: got.id, kind: got.kind, value: got.value })
      s.say(`They took ${items[got.kind].name}, ${got.value} credits`, 'bad')
    } else if (s.credits > 0) {
      const n = Math.min(s.credits, 15)
      s.credits -= n
      q.hold.push({ id: s.uid(), kind: 'coil', value: n })
      s.say(`They siphoned ${n} credits`, 'bad')
    }
    r.taken++
    s.event('rob', { x: 2, y: 2, z: 5 }, { a: got?.value ?? 15 })
    if (q.hold.length < raids.take && (goods.length > 1 || (!goods.length && s.credits > 0))) return
    r.clamp = undefined
    this.set(q, 'run')
    s.event('unclamp', { x: 0, y: 2, z: 7 })
    s.say('The looter is running with your cargo. Chase it down!', 'bad')
  }
  private nose?: V
  hit(damage: number, at: V) {
    const { s } = this,
      ship = s.ship
    this.quiet = 0
    const block = Math.min(this.shield, damage)
    this.shield -= block
    if (block && this.shield <= 0) s.say('Shields are down! Reroute power at the rear wall', 'bad')
    ship.hull = Math.max(0, ship.hull - (damage - block) / (1 + upgradeLevel(s.up, 'hull') * 0.35))
    s.event('hulled', at, { a: Math.round(damage), b: block ? 1 : 0 })
    if (ship.hull <= 0) this.lost()
  }
  lost() {
    const s = this.s,
      goods = s.cargo.sort((a, b) => b.value - a.value)
    // Boarders strip every second piece.
    const gone = goods.filter((_, i) => i % 2 === 0)
    s.items = s.items.filter((q) => !gone.includes(q))
    s.wreckShip(
      gone.length
        ? `The pirates stripped ${gone.length} ${gone.length === 1 ? 'piece' : 'pieces'} from the hold. `
        : '',
    )
    this.raid = undefined
    this.bolts = []
    this.shield = 100
    this.due = Infinity
  }
  boost() {
    if (!this.raid || this.relay) return
    this.relay = 11
    this.shield = Math.min(100, this.shield + 32)
    this.heat = this.heat.map((h) => h * 0.4)
    this.s.event('relay', { x: 2.3, y: 2.5, z: 7 })
    this.s.say('Shields +32', 'good')
  }
  // What the autopilot does while the raid lasts: chase loot, otherwise weave.
  stick(ship: Ship, dt: number): Stick | undefined {
    const r = this.raid
    if (!r || r.warn) return
    this.weave += dt
    const pod = r.pods.filter((p) => p.item || !r.foes.length).sort((a, b) => gap(ship, a) - gap(ship, b))[0],
      thief = r.foes.find((q) => q.state === 'run' && q.hold.length),
      goal = thief ?? pod
    const steer = (p: V, boost: boolean): Stick => {
      const d = sub(p, ship),
        far = len(d) || 1,
        x = wrap(Math.atan2(-d.x, -d.z) - ship.yaw)
      return {
        x,
        y: Math.asin(d.y / far) - ship.pitch,
        throttle:
          Math.abs(x) > 1.2 && far < 160
            ? ship.throttle > 0.35
              ? -1
              : 1
            : far < 40
              ? ship.throttle > 0.4
                ? -1
                : 0.6
              : 1,
        boost: boost && far > 60 && Math.abs(x) < 0.5 && ship.fuel > 25,
      }
    }
    if (goal) return steer(goal, goal === thief)
    const p = place(ship.dest),
      base =
        p && gapTo(ship, p) > reach(p) + 60
          ? steer({ x: p.at[0], y: p.at[1], z: p.at[2] }, false)
          : { x: 0.35, y: 0, throttle: 0.4, boost: false }
    const w = r.clamp ? 0.42 : 0.24
    return {
      x: Math.max(-0.4, Math.min(0.4, base.x)) + Math.sin(this.weave * 1.5) * w,
      y: Math.max(-0.3, Math.min(0.3, base.y)) + Math.cos(this.weave * 1.1) * w * 0.6,
      throttle: ship.throttle < 0.8 ? 1 : 0,
      boost: false,
    }
  }
  view() {
    const r = this.raid,
      n = (v: number, k = 10) => Math.round(v * k) / k
    if (!r) return
    return {
      t: n(r.t),
      warn: n(r.warn),
      foes: r.foes.map((q) => [
        q.id,
        foeKinds.indexOf(q.kind),
        n(q.x),
        n(q.y),
        n(q.z),
        n(q.yaw, 1e3),
        n(q.pitch, 1e3),
        n(q.roll, 100),
        n(q.hp / q.max, 100),
        foeStates.indexOf(q.state),
        q.hold.length,
      ]),
      pods: r.pods.map((p) => [p.id, n(p.x), n(p.y), n(p.z), p.item ? 1 : 0, Math.ceil(p.t)]),
      clamp: r.clamp
        ? {
            foe: r.clamp.foe,
            hp: n(r.clamp.hp / raids.clamp, 100),
            strain: n(r.clamp.strain / raids.shake, 100),
          }
        : undefined,
      jam: this.jam,
    }
  }
}
const gap = (a: V, b: V) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)
