// Behaviour of wild animals. They eat, hunt, flee and rest with the same body and rules as players.
// Habits such as pods, home waters and hunger only steer these animals, never a player.
import { clamp } from '../common/net'
import { filterFeeder, hpOf, lengthOf, radiusOf, rules, species, staminaOf, type Kind, type Zone } from './data'
import { paleSpots } from './coat'
import { bits, Lock, type Input } from './move'
import type { Animal, Carcass, Sim, V } from './sim'
import {
  alive,
  blocks,
  depleted,
  edge,
  floor,
  isles,
  lake,
  member,
  river,
  safe,
  snowLine,
  spot,
  zoneAt,
} from './world'

export const polar = -540 // the edge of the polar sea

// Fourteen colonies spread along the whole coast. Each has five shifts.
export const colony = Array.from({ length: 70 }, (_, slot) => {
  const x = -1130 + Math.floor(slot / 5) * 174 + ((slot % 5) - 2) * 6,
    z = snowLine(x) - 4 - ((slot * 11) % 17)
  return { x, y: floor(x, z) + 0.22, z }
})
export const nurseryShoals = colony
  .filter((_, i) => i % 5 === 2)
  .map(({ x, z }) => ({
    x,
    z: z + 62,
    y: -7,
  }))

// Four separate beaches. A tide cycle staggers each seal's swim and rest.
export const sealBeaches = Array.from({ length: 16 }, (_, slot) => {
  const i = isles[slot % 4]
  const angle = (Math.PI / 2) * Math.floor(slot / 4) + slot * 0.11
  const along = (d: number) => ({ x: i.x + Math.cos(angle) * d, z: i.z + Math.sin(angle) * d })
  let d = i.r * 0.72
  while (d < 1.3 * i.r && floor(along(d).x, along(d).z) > 0.1) d++
  const home = along(d - 5),
    sea = along(d + 26)
  return { home: { ...home, y: floor(home.x, home.z) + 0.18 }, sea: { ...sea, y: -2 } }
})
// Each polar bear patrols the snow between two penguin colonies.
export const lairs = Array.from({ length: 8 }, (_, i) => {
  const x = -1045 + i * 302,
    z = snowLine(x) - 30
  return { x, y: floor(x, z) + 0.6, z }
})
// Crocodiles hold a stretch of the river: a pool to float in and a bank to bask on.
export const banks = Array.from({ length: 10 }, (_, i) => {
  const t = 0.4 + (i / 10) * (river.length - 1.2),
    k = Math.min(river.length - 2, Math.floor(t)),
    [ax, az] = river[k],
    [bx, bz] = river[k + 1],
    l = Math.hypot(bx - ax, bz - az),
    side = i % 2 ? 1 : -1,
    x = ax + (bx - ax) * (t - k),
    z = az + (bz - az) * (t - k)
  let d = 6
  const at = (q: number) => ({ x: x + ((bz - az) / l) * side * q, z: z - ((bx - ax) / l) * side * q })
  while (d < 46 && floor(at(d).x, at(d).z) < 0.45) d++
  const land = at(d + 1.5)
  return { water: { x, y: -0.6, z }, land: { ...land, y: floor(land.x, land.z) + 0.5 } }
})
// Dry places with a view, where birds land.
const posts: Partial<Record<Zone, V[]>> = {}
export function perches(zone: Zone): V[] {
  const near = zone === 'fishing' || zone === 'jungle' ? zone : 'tropics'
  return (posts[near] ??= [
    ...blocks
      .filter((b) => b.kind === 'pier' && near === 'fishing' && b.id % 2)
      .map((b) => ({ x: b.x, y: b.top + 0.3, z: b.z })),
    ...isles.flatMap((i, n) => {
      if (zoneAt(i.x, i.z) !== near) return []
      return Array.from({ length: 3 }, (_, k) => {
        const a = k * 2.09 + n * 0.7
        let d = i.r * 1.3
        while (d > 3 && floor(i.x + Math.cos(a) * d, i.z + Math.sin(a) * d) < 0.7) d--
        const x = i.x + Math.cos(a) * d,
          z = i.z + Math.sin(a) * d
        return { x, y: floor(x, z) + 0.3, z }
      })
    }),
  ])
}

// ---- Company ----
const sizes: Partial<Record<Kind, number[]>> = {
  // Families. Never one or two on their own, never more than five.
  whale: [5, 4],
  dolphin: [5, 4, 3],
  orca: [3, 3],
  // Loose company.
  shark: [4],
  tuna: [8],
  bluefin: [5],
  swordfish: [3],
  jellyfish: [7],
}
export const isPod = (k: Kind) => k === 'whale' || k === 'dolphin' || k === 'orca'
export const breathes = isPod
// How far members drift from the middle and how fast that middle travels.
const company: Partial<Record<Kind, { spread: number; drift: number }>> = {
  whale: { spread: 0, drift: 0 },
  dolphin: { spread: 0, drift: 0 },
  orca: { spread: 0, drift: 0 },
  shark: { spread: 42, drift: 1.6 },
  tuna: { spread: 6, drift: 4.4 },
  bluefin: { spread: 8, drift: 4.8 },
  swordfish: { spread: 34, drift: 2.6 },
  jellyfish: { spread: 13, drift: 0.3 },
}
export const roams = (k: Kind) => company[k]
// Which group a berth number belongs to, and the seat in it.
export function place(kind: Kind, slot: number) {
  const list = sizes[kind] ?? [1]
  let group = 0,
    berth = slot
  while (berth >= list[group % list.length]) berth -= list[group++ % list.length]
  return { group, berth, size: list[group % list.length] }
}
type Flock = V & { kind: Kind; zone: Zone; goal: V; vx: number; vz: number }
// The moving middle of every shiver, tuna school and jellyfish bloom.
export class Flocks {
  private all = new Map<string, Flock>()
  constructor(private s: Sim) {}
  find(key: string) {
    return this.all.get(key)
  }
  get(key: string, kind: Kind, zone: Zone, at: V) {
    let f = this.all.get(key)
    if (!f) {
      f = { x: at.x, y: at.y, z: at.z, kind, zone, goal: at, vx: 0, vz: 0 }
      this.all.set(key, f)
    }
    return f
  }
  tick(dt: number) {
    for (const f of this.all.values()) {
      const dx = f.goal.x - f.x,
        dz = f.goal.z - f.z,
        d = Math.hypot(dx, dz),
        v = company[f.kind]!.drift
      if (d < 8) {
        // Hunters follow the shoals around their home waters.
        const food = f.kind === 'jellyfish' ? 'krill' : 'sardine',
          q = this.s.schools[Math.floor(this.s.random() * this.s.schools.length)],
          to = q && q.zone === f.zone && q.food === food && floor(q.x, q.z) < -8 ? q : this.s.water(f.zone, 9),
          l = Math.hypot(to.x - f.x, to.z - f.z) || 1,
          go = Math.min(120, l),
          x = f.x + ((to.x - f.x) / l) * go,
          z = f.z + ((to.z - f.z) / l) * go
        // Go around islands instead of over them.
        f.goal = floor(x, z) < -8 ? { x, y: 0, z } : { ...this.s.water(f.zone, 9) }
        continue
      }
      f.vx += ((dx / d) * v - f.vx) * Math.min(1, dt * 0.5)
      f.vz += ((dz / d) * v - f.vz) * Math.min(1, dt * 0.5)
      const x = f.x + f.vx * dt,
        z = f.z + f.vz * dt
      if (floor(x, z) > -6 || (f.zone !== 'sanctuary' && Math.hypot(x - safe.x, z - safe.z) < safe.r + 20)) {
        f.goal = this.s.water(f.zone, 9)
        // Slip along the shore until the new course is clear.
        f.x -= f.vz * dt
        f.z += f.vx * dt
      } else {
        f.x = clamp(x, -edge, edge)
        f.z = clamp(z, -edge, edge)
      }
    }
  }
}

export type Mind = {
  home?: V
  calf?: string
  parentSlot?: number // family berth survives replacement of a dead parent
  group?: string // key of the pod or flock in `Sim.herds`
  berth: number
  zone: Zone
  lo: number
  hi: number
  slot: number
  leader?: string
  goal: V
  next: number // time of the next decision
  flee: string
  prey: string
  bait: number // morsel index
  body: number // carcass id
  shoal: number // school id
  meal: boolean // has started to eat and goes on until it is sated
  until: number // end of the current chase or rest
  idle: number
  foe: string // whoever wounded me, until `rage`
  rage: number
  fear: string // an attacker far too big to fight, until `fearful`
  fearful: number
  ease: number // share of cruising speed, so that calm animals look calm
  jump: number // time of the next leap
  rise: number // end of the run-up
}
export const blankMind = (zone: Zone, goal: V): Mind => ({
  zone,
  goal,
  lo: 1,
  hi: 1,
  slot: 0,
  berth: 0,
  next: 0,
  flee: '',
  prey: '',
  bait: -1,
  body: 0,
  shoal: 0,
  meal: false,
  until: 0,
  idle: 0,
  foe: '',
  rage: 0,
  fear: '',
  fearful: 0,
  ease: 1,
  jump: 0,
  rise: 0,
})
const gap = (a: V, b: V) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)
// Wild animals only look for food below half, and finish a meal once they started it.
export const hungry = (a: Animal) => a.food < rules.hungry || (!!a.mind?.meal && a.food < rules.sated)

// A wound makes an animal turn on whoever caused it. Only a really large gap in
// size, or a wound that nearly killed it, makes it run instead. Parents and
// pod mates join in.
export function provoke(s: Sim, t: Animal, by: Animal) {
  const size = lengthOf(by.kind, by.b.g)
  const rouse = (a: Animal) => {
    const m = a.mind
    if (!a.bot || !m || a === by) return
    const ratio = size / lengthOf(a.kind, a.b.g)
    if (
      a.kind === 'human' ||
      m.parentSlot !== undefined ||
      ratio > rules.brave ||
      ratio < rules.mite ||
      // A seal is only ever safe on land.
      (a.kind === 'monkSeal' && by.kind === 'shark') ||
      spent(a)
    ) {
      m.foe = ''
      m.fear = by.id
      m.fearful = s.time + 6
    } else {
      m.foe = by.id
      m.rage = s.time + rules.rage
      a.b.camo = false
    }
  }
  rouse(t)
  if (t.kind !== 'orca' && t.kind !== 'dolphin' && t.mind?.parentSlot === undefined) return
  for (const q of s.near(t.b, 30)) {
    if (q === t || q.kind !== t.kind || q.mind?.zone !== t.mind?.zone || q.mind?.parentSlot !== undefined) continue
    if (t.kind === 'whale' && q.mind?.slot !== t.mind?.parentSlot) continue
    if (size / lengthOf(q.kind, q.b.g) <= rules.brave) rouse(q)
  }
}
const spent = (a: Animal) => a.hp < hpOf(a.kind, a.b.g) * 0.2
// The opponent of a fight that is still worth having.
function rival(s: Sim, a: Animal) {
  const m = a.mind!,
    t = m.foe ? s.byId.get(m.foe) : undefined
  if (!t) return
  if (spent(a)) {
    m.fear = t.id
    m.fearful = s.time + 6
  } else if (
    s.time < m.rage &&
    s.fair(a, t) &&
    !t.b.camo &&
    gap(t.b, a.b) < 45 &&
    !(species[a.kind].flies && t.b.y < -2.2)
  )
    return t
  m.foe = ''
}
// A silent swimmer is only noticed at the last moment.
const unseen = (t: Animal, d: number) => t.b.camo || (t.b.hush && d > 6 + lengthOf(t.kind, t.b.g) * 0.4)
// A wild hunter with a full stomach can pass quite close before anybody minds.
const menace = (t: Animal) => (t.bot && !t.mind?.prey && !hungry(t) ? 0.45 : 1)
// Predators that would eat this penguin, or that its neighbours are running from.
function alarm(s: Sim, a: Animal) {
  const m = a.mind!,
    b = a.b
  if (s.time >= m.next) {
    m.next = s.time + 0.2 + (a.n % 5) * 0.02
    let best = Infinity,
      found = ''
    for (const t of s.near(b, 34)) {
      const d = gap(t.b, b)
      if (t.kind === a.kind) {
        const q = t.mind
        if (d < 9 && q && q.fearful > s.time + 2 && !found) found = q.fear
        continue
      }
      const l = lengthOf(t.kind, t.b.g)
      if (!s.hunts(t, a) || unseen(t, d) || l < lengthOf(a.kind, b.g) * 0.75) continue
      // A rushing hunter is noticed sooner than a drifting one.
      const v = d * (t.b.held & bits.run ? 0.6 : 1)
      if (v < (11 + l * 1.7) * menace(t) && v < best) {
        best = v
        found = t.id
      }
    }
    if (found) {
      m.fear = found
      m.fearful = s.time + 3
    }
  }
  const t = s.time < m.fearful ? s.byId.get(m.fear) : undefined
  return s.live(t) ? t : undefined
}
function escape(s: Sim, a: Animal, t: Animal): Input {
  const b = a.b,
    d = gap(t.b, b) || 1,
    shore = snowLine(b.x),
    hunted = t.b.land // a bear, or a seal that came up after them
  let x = (b.x - t.b.x) / d,
    z = (b.z - t.b.z) / d,
    out = bits.fwd
  if (b.land) {
    if (hunted) {
      // The snow is no refuge from a bear. Slide down to the water.
      if (d > 30) return { yaw: Math.atan2(b.x - t.b.x, b.z - t.b.z) + Math.PI, pitch: 0, bits: 0 }
      z = Math.max(z, 0) + 0.8
      out |= bits.run
      if (b.z > shore - 2.3) out |= bits.up
      return { yaw: Math.atan2(-x, -z), pitch: -0.3, bits: out }
    }
    // Safe on the snow: toboggan inland while the hunter is close, then stand and watch.
    if (d > 16 || b.z < shore - 26) return { yaw: Math.atan2(b.x - t.b.x, b.z - t.b.z) + Math.PI, pitch: 0, bits: 0 }
    z = -Math.abs(z) - 0.9
    out |= bits.run
  } else {
    // Head for the ice, unless the hunter is waiting in that direction.
    if (hunted) z += 0.8
    else if (z < 0.55) z -= 0.9
    const weave = Math.sin(s.time * 3.1 + a.n) * 0.45
    ;[x, z] = [x - z * weave, z + x * weave]
    if (d < 20) out |= bits.run
    if (d < 10 && !(b.held & bits.power)) out |= bits.power
    if (b.z < shore + 16 && !hunted) out |= bits.up
  }
  const depth = b.z < shore + 16 ? 0.5 : clamp(-3.5 - b.y, -5, 5) * 0.12
  return { yaw: Math.atan2(-x, -z), pitch: b.land ? 0 : clamp(depth, -0.7, 0.7), bits: out }
}

// Each bird gets an 18 s turn per 90 s. Others waddle on the snow or
// return to their colony. Aim for individual krill instead of the school centre.
function penguin(s: Sim, a: Animal): Input {
  const m = a.mind!,
    b = a.b,
    home = colony[m.slot],
    group = Math.floor(m.slot / 5),
    fishing = Math.floor((s.time + group * 7) / 18) % 5 === m.slot % 5
  let to = home,
    out = 0
  if (fishing) {
    const q = s.schools[group]
    to = nurseryShoals[group]
    if (q && gap(b, to) < 20 && hungry(a)) {
      let nearest = Infinity
      for (let i = 0; i < q.n; i++) {
        if (!alive(q, i)) continue
        const loc = member(q, i, s.time + 0.12),
          d = gap(loc, b)
        if (d < nearest) {
          nearest = d
          to = loc
        }
      }
      if (nearest < 1.35) out |= bits.bite
    } else if (gap(b, to) < 20) {
      // Full birds play around the shoal.
      const t = s.time * 0.7 + a.n
      to = { x: to.x + Math.cos(t) * 9, y: -3 + Math.sin(t * 1.7) * 2.4, z: to.z + Math.sin(t) * 9 }
    }
    if (b.land && b.z > snowLine(b.x) - 2.3) out |= bits.up
    if (b.land || b.z < home.z + 32) out |= bits.run
  } else if (b.land && gap(b, home) < 7) {
    const t = s.time * 0.23 + a.n
    to = { x: home.x + Math.cos(t) * 2.5, y: home.y, z: home.z - Math.sin(t) * 2 }
  }
  const dx = to.x - b.x,
    dz = to.z - b.z,
    flat = Math.hypot(dx, dz)
  if (flat > 0.95 || !b.land) out |= bits.fwd
  if (!fishing && !b.land && b.z < snowLine(b.x) + 14) out |= bits.up
  return { yaw: Math.atan2(-dx, -dz), pitch: clamp(Math.atan2(to.y - b.y, flat), -1.2, 1.2), bits: out }
}

// ---- Breathing and leaping ----
// Whales, orcas and dolphins travel with their backs out of the water for a
// while, then sink again. A whole pod shares one rhythm.
const rhythm = { whale: [112, 0.34, 36], orca: [84, 0.34, 22], dolphin: [52, 0.4, 13] } as const
function breath(s: Sim, a: Animal) {
  const [period, share, depth] = rhythm[a.kind as keyof typeof rhythm],
    key = place(a.kind, a.mind!.slot).group * 31 + a.mind!.zone.length * 17
  const phase = ((s.time + key + a.mind!.berth * 1.3) % period) / period
  return { up: phase < share, depth }
}
// Seconds between leaps, length of the run-up, depth it starts from.
const leaps: Partial<Record<Kind, [number, number, number]>> = {
  whale: [150, 15, 30],
  orca: [95, 8, 15],
  dolphin: [34, 4, 7],
  shark: [75, 6, 12],
}
function leap(s: Sim, a: Animal, l: number): Input | undefined {
  const plan = leaps[a.kind],
    m = a.mind!,
    b = a.b
  if (!plan) return
  if (!m.jump) m.jump = s.time + s.range(0.1, 1) * plan[0]
  if (b.air && m.rise) m.rise = 0
  if (b.air) return { yaw: b.yaw, pitch: b.pitch, bits: 0 }
  if (s.time > m.jump && !m.rise) {
    m.jump = s.time + s.range(0.6, 1.5) * plan[0]
    if (floor(b.x, b.z) < -plan[2] - l * 0.4 && b.st > staminaOf(a.kind, b.g) * 0.5) m.rise = s.time + plan[1]
  }
  if (!m.rise) return
  if (s.time > m.rise) {
    m.rise = 0
    return
  }
  const down = m.rise - s.time > plan[1] * 0.55 && b.y > -plan[2]
  return { yaw: b.yaw, pitch: down ? -0.95 : 1.2, bits: bits.fwd | (down ? 0 : bits.run) }
}

// ---- Meals ----
// Where a hungry animal looks first: bodies, loose food and only then living prey.
const nose = (k: Kind) => (k === 'shark' ? 140 : species[k].hunter && !species[k].flies ? 80 : 45)
const reachable = (a: Animal, q: V) => {
  const k = species[a.kind]
  if (k.flies) return q.y > -2
  if (a.kind === 'bear') return q.y > -5
  if (k.land === undefined || k.crawls) return q.y < 0.4
  return true
}
function forage(s: Sim, a: Animal) {
  const m = a.mind!,
    k = species[a.kind],
    b = a.b
  m.bait = -1
  m.shoal = m.body = 0
  let near = nose(a.kind)
  if (k.eats.includes('meat'))
    for (const c of s.carcasses) {
      if (c.bones || (c.kind === a.kind && a.coat !== paleSpots) || !reachable(a, c)) continue
      const d = s.reach(c, b)
      if (d < near) {
        near = d
        m.body = c.id
      }
    }
  near = Math.min(near, 45)
  for (const q of s.morsels(b, near)) {
    if (q.up > s.time || (q.origin === a.kind && a.coat !== paleSpots) || !k.eats.includes(q.food)) continue
    if (!reachable(a, q)) continue
    const d = gap(q, b)
    if (d < near) {
      near = d
      m.bait = q.id
      m.body = 0
    }
  }
}
function school(s: Sim, a: Animal) {
  const m = a.mind!,
    k = species[a.kind],
    b = a.b
  let near = filterFeeder(a.kind) ? 130 : k.flies ? 70 : 45
  for (const q of s.shoalsNear(b, near)) {
    if (depleted(q) || !k.eats.includes(q.food)) continue
    if (k.flies && q.y < -6) continue
    const d = gap(q, b)
    if (d < near) {
      near = d
      m.shoal = q.id
    }
  }
}
// Killer whales take on a whale now and then, and only in the polar sea.
const bold = (s: Sim, a: Animal) =>
  a.kind === 'orca' && Math.floor(s.time / 90 + place('orca', a.mind!.slot).group) % 3 === 0 && a.b.z < polar
// Rooted animals stay this far above the ground.
const hug: Partial<Record<Kind, number>> = { octopus: 0.5, eel: 0.35, seahorse: 0.55, grouper: 1.3, ray: 0.7 }
// Share of time spent motionless.
const pause: Partial<Record<Kind, number>> = { octopus: 0.34, eel: 0.66, seahorse: 0.7, grouper: 0.5, ray: 0.34 }
const calm: Partial<Record<Kind, number>> = {
  whale: 0.62,
  whaleShark: 0.5,
  orca: 0.66,
  dolphin: 0.74,
  shark: 0.55,
  seal: 0.6,
  turtle: 0.55,
  tuna: 0.66,
  bluefin: 0.66,
  swordfish: 0.62,
  grouper: 0.4,
  jellyfish: 0.42,
  eel: 0.4,
  seahorse: 0.4,
  ray: 0.55,
  octopus: 0.55,
  fish: 0.5,
  tang: 0.55,
  lionfish: 0.45,
  bear: 0.34,
  crocodile: 0.34,
}
export function think(s: Sim, a: Animal): Input {
  const m = a.mind!
  let ease = calm[a.kind] ?? 1
  const input = decide(s, a, (v) => (ease = v))
  if (input.bits & bits.run || m.foe || m.rise) ease = 1
  m.ease += (ease - m.ease) * 0.12
  if (ease === 1) m.ease = 1
  return input
}
function decide(s: Sim, a: Animal, pace: (v: number) => void): Input {
  const m = a.mind!,
    k = species[a.kind],
    b = a.b,
    l = lengthOf(a.kind, b.g),
    usual = calm[a.kind] ?? 1
  if (b.lock === Lock.held || b.lock === Lock.net || a.holder) {
    // Struggle in pulses, weaker than a determined player.
    const on = Math.floor(s.time * 3 + a.n) % 2 === 0
    return { yaw: b.yaw + 0.5, pitch: 0, bits: on ? bits.up | bits.left : 0 }
  }
  if (a.grip)
    return {
      yaw: b.yaw + Math.sin(s.time * 5) * 0.6,
      pitch: k.flies ? 0.35 : 0.05,
      bits: bits.fwd | bits.run,
    }
  if (b.lock !== Lock.free) return { yaw: b.yaw, pitch: 0, bits: 0 }
  if (a.food >= rules.sated) m.meal = false
  const foe = rival(s, a)
  if (a.kind === 'penguin' && !foe) {
    const hunter = alarm(s, a)
    return hunter ? escape(s, a, hunter) : penguin(s, a)
  }
  const pod = isPod(a.kind),
    calf = m.parentSlot !== undefined,
    want = hungry(a)

  if (s.time >= m.next) {
    m.next = s.time + 0.28 + (a.n % 7) * 0.02
    if (pod && m.group) {
      const herd = s.herd(m.group).filter((q) => s.live(q))
      const head = herd.find((q) => q.mind?.parentSlot === undefined)
      m.leader = undefined
      m.calf = undefined
      if (calf) m.leader = (herd.find((q) => q.mind?.slot === m.parentSlot) ?? head)?.id
      else if (head && head !== a) m.leader = head.id
      // The leader keeps an eye on whoever lags furthest behind.
      else {
        let far = Math.max(16, l * 0.8)
        for (const q of herd) {
          const d = gap(q.b, b)
          if (q !== a && d > far) {
            far = d
            m.calf = q.id
          }
        }
      }
    }
    const sight = (k.hunter ? 32 : 23) * (a.blind > 0 ? 0.2 : 1)
    let threat: Animal | undefined,
      food: Animal | undefined,
      treat: Animal | undefined,
      danger = Infinity,
      close = Infinity,
      sweet = Infinity
    const giant = bold(s, a)
    for (const t of s.near(b, Math.max(sight, giant && want ? 70 : 0))) {
      if (t === a) continue
      const d = gap(t.b, b)
      // Solitary animals yield a patch rather than joining a neighbour.
      if ((a.kind === 'octopus' || a.kind === 'seal' || a.kind === 'whaleShark') && t.kind === a.kind && t.bot) {
        if (a.n > t.n && d < (a.kind === 'octopus' ? 10 : 28) && d < danger) {
          danger = d
          threat = t
        }
        continue
      }
      if (
        s.hunts(t, a) &&
        s.fair(t, a) &&
        !unseen(t, d) &&
        lengthOf(t.kind, t.b.g) > l * 0.75 &&
        !(k.flies && b.y > 4) &&
        !(species[t.kind].flies && b.y < -3)
      ) {
        const v = d * (t.b.held & bits.run ? 0.6 : 1)
        if (v < danger && d < (11 + lengthOf(t.kind, t.b.g) * 1.7) * menace(t)) {
          danger = v
          threat = t
        }
      }
      if (!want || !k.hunts.length || calf) continue
      const whale = t.kind === 'whale'
      if (whale ? !giant : lengthOf(t.kind, t.b.g) > l * 1.15) continue
      if (!s.hunts(a, t) || !s.fair(a, t) || s.concealed(t, b) || (!whale && d > sight)) continue
      // Gulls do not wait politely for hatchlings to reach the water.
      const snatch = a.kind === 'gull' && t.kind === 'turtle'
      if (!t.bot && !snatch && (s.time - t.born < rules.mercy || (t.b.g < 0.2 && s.time < m.until + 20)))
        continue
      if (k.flies && t.b.y < -2.2) continue
      if (k.flies && lengthOf(t.kind, t.b.g) > l * 0.9) continue
      if (!reachable(a, t.b) && !k.flies) continue
      if (a.kind === 'bear' && t.b.y < -2.5) continue
      if (t.b.land && k.land === undefined) continue
      // Wild hunters leave visiting divers alone. Players may not.
      if (t.kind === 'human' && t.bot) continue
      if (k.loves?.includes(t.kind) && t.bot && d < sweet) {
        sweet = d
        treat = t
      }
      // A player is the last choice.
      const v = d + (t.bot ? 0 : 14)
      if (v < close) {
        close = v
        food = t
      }
    }
    m.flee = threat?.id ?? ''
    // Bodies and loose food come first. Favourite prey follows, then shoals, then anybody else.
    const before = m.prey
    m.prey = ''
    m.bait = -1
    m.shoal = m.body = 0
    if (want && !threat && !calf) {
      forage(s, a)
      const mood = (Math.floor(s.time / 40) + a.n) % 3 === 0,
        rest = s.time > m.idle
      let prey: Animal | undefined
      if (!m.body && m.bait < 0) {
        if (rest) prey = treat ?? (mood && food?.bot ? food : undefined)
        if (!prey) school(s, a)
        if (!prey && !m.shoal && rest) prey = food
        // A pod hunts together.
        const head = m.leader ? s.byId.get(m.leader) : undefined,
          shared = head?.mind?.prey ? s.byId.get(head.mind.prey) : undefined
        if (pod && shared && s.live(shared)) prey = shared
      }
      if (prey) {
        m.prey = prey.id
        m.shoal = 0
        const most = prey.kind === 'whale' ? 46 : k.land ? 15 : 11
        if (before !== prey.id) m.until = s.time + most
        else if (s.time > m.until) {
          // Give up a long chase and leave the area for a while.
          m.prey = ''
          m.idle = s.time + 16
        }
      }
    }
    if (gap(m.goal, b) < 6 + l || (s.random() < 0.012 && !k.flies)) wander(s, a, want)
  }
  const flee = foe ? undefined : s.byId.get(m.flee || (s.time < m.fearful ? m.fear : ''))
  // Heal in a quiet moment.
  const hurt = a.hp < hpOf(a.kind, b.g) * 0.45 || a.bleed > 5
  if (hurt && !foe && !flee && !m.prey && s.time - a.hurtAt > 4 && !k.flies && a.kind !== 'monkSeal')
    return { yaw: b.yaw, pitch: 0, bits: b.rest ? 0 : bits.rest & ~b.held }

  let to: V = m.goal,
    run = false,
    bite = false,
    power = false,
    level: number | undefined // depth to hold, instead of the depth of the goal
  const prey = s.byId.get(m.prey),
    leader = m.leader ? s.byId.get(m.leader) : undefined,
    late = m.calf ? s.byId.get(m.calf) : undefined,
    eating = !!(m.body || m.bait >= 0 || m.shoal)
  // Milk, as long as the mother is near.
  if (calf && leader && gap(leader.b, b) < 40) a.food = Math.max(a.food, 60)
  if (!foe && !flee && !prey) {
    const up = leap(s, a, l)
    if (up) return up
  }
  const chase = (t: Animal, far: number) => {
    const d = gap(t.b, b),
      ahead = clamp(d / 14, 0, far)
    to = { x: t.b.x + t.b.vx * ahead, y: t.b.y + t.b.vy * ahead, z: t.b.z + t.b.vz * ahead }
    bite = d < l * 0.75 + radiusOf(t.kind, t.b.g) + lengthOf(t.kind, t.b.g) * 0.2 + 0.9
    return d
  }
  if (foe) {
    if (!foe.bot) foe.hunted = s.time + 1
    const d = chase(foe, 0.7)
    run = d > l * 0.9 && b.st > staminaOf(a.kind, b.g) * 0.12
    if (filterFeeder(a.kind)) power = d < l * 0.85 + 1
    else if (k.ability === 'sting') power = d < l * 0.9 + radiusOf(foe.kind, foe.b.g) + 0.5
    else if (a.kind !== 'turtle' && k.ability !== 'camo')
      power = d < l * 1.7 + 3 && d > l * 0.5 && (a.n + Math.floor(s.time)) % 3 === 0
  } else if (
    leader &&
    s.live(leader) &&
    (calf || gap(b, leader.b) > 26 + lengthOf(leader.kind, leader.b.g) * 0.8 || (!prey && !eating && !flee))
  ) {
    // Travel in a loose wedge beside the leader, the calf close to its mother.
    const p = leader.b,
      long = lengthOf(leader.kind, p.g),
      rank = Math.ceil(m.berth / 2),
      side = calf ? Math.max(1.6, long * 0.3) : (m.berth % 2 ? -1 : 1) * (1.6 + long * 0.42) * rank,
      behind = calf ? long * 0.1 : (0.9 + long * 0.34) * rank,
      cruise = Math.hypot(p.vx, p.vz)
    const seat = {
      x: p.x + Math.cos(p.yaw) * side + Math.sin(p.yaw) * behind,
      y: p.y,
      z: p.z - Math.sin(p.yaw) * side + Math.cos(p.yaw) * behind,
    }
    const d = gap(b, seat)
    // Steer for a point ahead of the seat, and correct the distance with speed.
    to = { x: seat.x - Math.sin(p.yaw) * (4 + long), y: seat.y, z: seat.z - Math.cos(p.yaw) * (4 + long) }
    if (d > 10 + long) to = seat
    const along = (b.x - seat.x) * -Math.sin(p.yaw) + (b.z - seat.z) * -Math.cos(p.yaw),
      own = k.pace * (0.74 + 0.26 * clamp(b.g, 0, 1))
    pace(clamp((cruise - along * 0.35) / own, 0.12, 1))
    run = d > (calf ? 8 : 14) + long * 0.5 && b.st > staminaOf(a.kind, b.g) * 0.2
    if (pod && p.y > -radiusOf(leader.kind, p.g) && breath(s, a).up) level = -radiusOf(a.kind, b.g) * 0.5
  } else if (flee && s.live(flee)) {
    const d = gap(flee.b, b),
      w = 24 / (d || 1),
      side = Math.sin(s.time * 1.9 + a.n) * 9
    to = {
      x: b.x + (b.x - flee.b.x) * w + (flee.b.z - b.z) * (side / 24),
      y: b.y + (b.y - flee.b.y) * w * 0.4,
      z: b.z + (b.z - flee.b.z) * w,
    }
    run = d < 17 && flee.kind !== a.kind
    pace(1)
    if (a.kind === 'monkSeal') {
      // Sand is the only safe place. Sprint to the nearest beach that the hunter does not block.
      if (b.land && b.y > 0.3) return { yaw: b.yaw, pitch: 0, bits: d < 14 ? bits.fwd : 0 }
      let best = Infinity
      for (const q of sealBeaches) {
        const v = gap(q.home, b) + (gap(q.home, flee.b) < gap(q.home, b) ? 30 : 0)
        if (v < best) {
          best = v
          to = q.home
        }
      }
      run = true
      power = d < 7
    } else if (a.kind === 'turtle') power = d < 3.5
    else if (k.ability === 'camo') power = !b.camo && d > 5
    else power = d < 5.5 && flee.kind !== a.kind && (Math.floor(s.time * 2) + a.n) % 2 === 0
    if (k.ability === 'camo' && b.camo) run = false
    if (d < 2.2 && a.kind !== 'turtle') bite = true
  } else if (prey && s.live(prey)) {
    if (!prey.bot) prey.hunted = s.time + 1
    const d = chase(prey, 0.9)
    run = d > l * 0.9 && d < (prey.kind === 'whale' ? 60 : 26) && b.st > staminaOf(a.kind, b.g) * 0.15
    power = !k.flies ? d < l * 1.7 + 3 && d > l * 0.5 && (a.n + Math.floor(s.time)) % 3 !== 0 : d < 9
    pace(1)
  } else if (m.body) {
    const c: Carcass | undefined = s.carcasses.find((q) => q.id === m.body)
    if (c && !c.bones) {
      const d = s.reach(c, b)
      // Everybody gets a place around the body, nose towards it.
      const half = lengthOf(c.kind, c.g) * 0.3,
        seat = ((a.n * 0.37) % 2) - 1
      to = { x: c.x - Math.sin(c.yaw) * half * seat, y: c.y, z: c.z - Math.cos(c.yaw) * half * seat }
      bite = d < l * 0.75 + 0.7
      pace(d < l * 0.6 ? 0.12 : d < 12 ? 0.6 : 0.95)
    }
  } else if (m.shoal) {
    const q = s.schools[m.shoal - 1]
    if (q && !depleted(q)) {
      let i = a.n % q.n
      while (!alive(q, i)) i = (i + 1) % q.n
      to = member(q, i, s.time + 0.3)
      const d = gap(to, b)
      bite = d < l * 0.7 + 1 || filterFeeder(a.kind)
      run = d < 14 && d > 2 && a.food < 40 && !filterFeeder(a.kind) && !k.flies
      if (k.flies) power = d < 9 && b.y > 2
      pace(1)
    }
  } else if (m.bait >= 0) {
    const q = s.food[m.bait]
    if (q && q.up <= s.time) {
      to = q
      bite = gap(q, b) < l * 0.6 + 0.8
      pace(Math.max(usual, 0.7))
    }
  } else if (a.kind === 'monkSeal') {
    const beach = sealBeaches[m.slot % sealBeaches.length],
      phase = (s.time + m.slot * 13) % 66
    if (phase < 28) {
      to = beach.home
      if (b.land && gap(b, to) < 1.8) return { yaw: b.yaw, pitch: 0, bits: b.rest ? 0 : bits.rest & ~b.held }
    } else {
      to = {
        ...beach.sea,
        x: beach.sea.x + Math.sin(phase * 0.23) * 12,
        z: beach.sea.z + Math.cos(phase * 0.23) * 12,
      }
      pace(0.6)
    }
  } else if (k.flies) {
    // Circle over the coast, then come down to rest at a favourite post.
    const spot = m.home ?? m.goal,
      phase = (s.time + a.n * 11) % 95
    if (phase < 38) {
      const d = Math.hypot(spot.x - b.x, spot.z - b.z)
      if (b.land && d < 7) {
        const stroll = Math.floor(s.time / 4 + a.n) % 5 === 0
        pace(0.35)
        return { yaw: a.n + Math.floor(s.time / 4) * 1.3, pitch: 0, bits: stroll ? bits.fwd : 0 }
      }
      to = { x: spot.x, y: d > 16 ? spot.y + 7 : spot.y - 1, z: spot.z }
      pace(d < 20 ? 0.45 : 0.9)
      const flat = Math.hypot(to.x - b.x, to.z - b.z)
      return {
        yaw: Math.atan2(b.x - to.x, b.z - to.z),
        pitch: clamp(Math.atan2(to.y - b.y, flat + 0.01), -1, 0.7),
        bits: bits.fwd | (b.land ? bits.up & ~b.held : 0),
      }
    }
  } else if (a.kind === 'bear') {
    // Long walks with many stops to smell the wind.
    if (b.land && Math.floor(s.time / 7 + a.n * 1.7) % 3 === 0) return { yaw: b.yaw, pitch: 0, bits: 0 }
  } else if (a.kind === 'crocodile') {
    const bank = banks[m.slot % banks.length]
    if ((s.time + m.slot * 17) % 130 < 52) {
      to = bank.land
      const d = Math.hypot(to.x - b.x, to.z - b.z)
      if (b.land && d < 2.2) return { yaw: b.yaw, pitch: 0, bits: 0 }
      pace(0.5)
    } else {
      // Drift at the surface like a log.
      level = -radiusOf('crocodile', b.g) * 0.45
      if (Math.floor(s.time / 9 + a.n) % 3) return { yaw: b.yaw, pitch: clamp(level - b.y, -0.5, 0.5), bits: 0 }
    }
  }
  const resting = !foe && !flee && !prey && !eating
  if (pod && resting && !leader) {
    const air = breath(s, a),
      bed = floor(b.x, b.z)
    // Level at the surface with the back in the air, then down again.
    level = air.up ? -radiusOf(a.kind, b.g) * 0.5 : Math.max(-air.depth, bed * 0.72 + l * 0.1)
    if (air.up) pace(usual * 0.8)
    if (late && s.live(late)) pace(gap(late.b, b) > l + 34 ? 0.14 : usual * 0.5)
  } else if (a.kind === 'whaleShark' && resting)
    level = Math.floor(s.time / 60 + a.n) % 2 ? -3.4 : Math.max(-26, floor(b.x, b.z) * 0.6)
  else if (a.kind === 'jellyfish' && !flee) level = m.goal.y + Math.sin(s.time * 0.09 + a.n) * 5
  // Flock members keep their own place around the moving middle.
  const flock = m.group && !pod && !foe && !flee && !prey && !eating ? s.flocks.find(m.group) : undefined
  if (flock) {
    const { spread, drift } = company[a.kind]!,
      tight = spread < 12,
      turn = m.berth * 2.4 + (tight ? 0 : s.time * 0.035 + a.n),
      ring = tight ? 2.2 + spread * Math.sqrt(m.berth / 8) : spread * (0.55 + 0.45 * Math.sin(a.n * 1.7 + s.time * 0.02))
    const seat = { x: flock.x + Math.cos(turn) * ring, z: flock.z + Math.sin(turn) * ring },
      d = Math.hypot(seat.x - b.x, seat.z - b.z),
      lead = tight ? 2.5 : 5
    {
      to = { x: seat.x + flock.vx * lead, y: m.goal.y, z: seat.z + flock.vz * lead }
      if (tight) {
        // Everybody holds the depth of the school.
        level = Math.max(floor(flock.x, flock.z) + 4, -7 - 5 * Math.sin(s.time * 0.03 + flock.goal.x)) + ((m.berth % 3) - 1) * 1.3
        pace(a.kind === 'jellyfish' ? clamp(d / 12, 0.2, 0.7) : clamp(drift / k.pace + (d - 11) * 0.05, 0.3, 1))
        run = d > 45 && a.kind !== 'jellyfish' && b.st > staminaOf(a.kind, b.g) * 0.4
      }
    }
  }
  const dx = to.x - b.x,
    dz = to.z - b.z
  let dy = (level ?? to.y) - b.y
  const flat = Math.hypot(dx, dz)
  // Keep off the ground and under the surface.
  const yaw = Math.atan2(-dx, -dz),
    ahead = 4 + l,
    f = floor(b.x - Math.sin(b.yaw) * ahead, b.z - Math.cos(b.yaw) * ahead),
    low = hug[a.kind]
  if (k.flies) {
    if (!prey && !eating) dy = Math.max(9 + (a.n % 8), Math.max(0, f) + 7) - b.y
  } else if (low !== undefined && !prey && !bite && !foe) {
    // Bottom dwellers never cross open water, they follow the ground.
    dy = Math.max(f, floor(b.x, b.z)) + low + radiusOf(a.kind, b.g) - b.y
    if (eating && flat < 5) dy = to.y - b.y
  } else if (low !== undefined && !prey && !foe && !m.foe && b.y - floor(b.x, b.z) > 7) dy = Math.min(dy, -6)
  else if (!k.crawls && !k.land) {
    if (b.y < f + l * 0.4 + 1.2 && !bite) dy = Math.max(dy, 3 + l)
    if (b.y > -1 - l * 0.12 && !prey && !foe && !pod && !eating) dy = Math.min(dy, -0.5)
  }
  // Large animals change depth on a long slope.
  const reach = level !== undefined ? Math.max(flat, l * 1.2 + 6) : flat
  let pitch = clamp(Math.atan2(dy, reach + 0.01), -1.2, 1.2),
    aim = yaw
  if (level !== undefined) pitch = clamp(pitch, -0.5, 0.5)
  // Turn back before running aground.
  if (f > -0.5 && !k.land && !k.flies) aim += 1.7
  if (flee && f > -1.5 && !k.flies && a.kind !== 'monkSeal') aim += 1.3
  if (a.blind > 0) {
    aim += Math.sin(s.time * 2.3 + a.n) * 1.5
    pitch *= 0.4
  }
  const idle = pause[a.kind],
    still = resting && idle !== undefined && ((s.time / 21 + a.n * 0.37) % 1) < idle
  if (still && k.ability === 'camo' && !b.camo) power = true
  let out = still ? 0 : bits.fwd
  if (still) pitch = 0
  if (run) out |= bits.run
  if (bite && (want || foe || flee)) out |= bits.bite
  if (power && !(b.held & bits.power && a.kind !== 'turtle')) out |= bits.power
  if (k.crawls && dy > 1.2 && flat < 7) out |= bits.up
  if (k.flies && b.land) out |= bits.up & ~b.held
  // Wade out of the water onto sand, snow or ice.
  if (k.land && !k.flies && !k.crawls && !b.land && to.y > -0.2 && flat < 9) out |= bits.up
  if (b.rest) out |= bits.fwd
  return { yaw: still ? b.yaw : aim, pitch, bits: out }
}
function wander(s: Sim, a: Animal, want = false) {
  const m = a.mind!,
    k = species[a.kind],
    b = a.b
  if (want && bold(s, a)) {
    // Cross the polar sea towards the nearest whales.
    let near = 700,
      best: V | undefined
    for (const q of s.animals)
      if (q.kind === 'whale' && s.live(q) && q.b.z < polar && gap(q.b, b) < near) {
        near = gap(q.b, b)
        best = q.b
      }
    if (best) {
      const go = Math.min(1, 90 / near)
      m.goal = { x: b.x + (best.x - b.x) * go, y: best.y, z: b.z + (best.z - b.z) * go }
      return
    }
  }
  // Somebody hungry travels to the next shoal instead of a random place.
  if (want && !m.home && !k.land) {
    let near = 420,
      best: V | undefined
    for (const q of s.schools) {
      if (!k.eats.includes(q.food) || depleted(q)) continue
      const d = Math.hypot(q.x - b.x, q.z - b.z)
      if (d < near && zoneAt(q.x, q.z) === m.zone) {
        near = d
        best = q
      }
    }
    if (best) {
      const l = near || 1,
        go = Math.min(90, l)
      m.goal = { x: b.x + ((best.x - b.x) / l) * go, y: best.y, z: b.z + ((best.z - b.z) / l) * go }
      return
    }
  }
  if (a.kind === 'bear' && m.home) {
    // Along the coast, with a swim between floes now and then.
    const x = clamp(m.home.x + s.range(-85, 85), -edge, edge),
      z = snowLine(x) + (s.random() < 0.15 ? s.range(4, 18) : -s.range(5, 46))
    m.goal = { x, y: Math.max(floor(x, z), -0.5) + 0.5, z }
    return
  }
  if (a.kind === 'crocodile') {
    const i = Math.floor(s.random() * banks.length),
      own = banks[m.slot % banks.length].water,
      q = Math.hypot(banks[i].water.x - own.x, banks[i].water.z - own.z) < 120 ? banks[i].water : own
    m.goal =
      s.random() < 0.3 && Math.hypot(lake.x - b.x, lake.z - b.z) < 110
        ? { x: lake.x + s.range(-22, 22), y: -0.6, z: lake.z + s.range(-22, 22) }
        : { x: q.x + s.range(-5, 5), y: -0.6, z: q.z + s.range(-5, 5) }
    return
  }
  if (m.home) {
    const deep = m.home.y < -50
    const radius = k.flies ? s.range(30, 75) : deep ? 24 : a.kind === 'eel' || a.kind === 'seahorse' ? 5 : 11
    for (let i = 0; i < 6; i++) {
      const angle = s.range(0, Math.PI * 2),
        x = m.home.x + Math.cos(angle) * radius,
        z = m.home.z + Math.sin(angle) * radius,
        bed = floor(x, z)
      if (k.flies) {
        m.goal = { x: clamp(x, -edge, edge), y: 12, z: clamp(z, -edge, edge) }
        return
      }
      if (bed > (deep ? -65 : -3.2) || zoneAt(x, z) !== m.zone || Math.max(Math.abs(x), Math.abs(z)) > edge)
        continue
      m.goal = { x, z, y: bed + (k.crawls ? 0.4 : s.range(1.4, 3.4)) }
      return
    }
    m.goal = m.home
    return
  }
  for (let i = 0; i < 6; i++) {
    const t = s.random() * 6.28,
      d = 35 + s.random() * 60,
      x = clamp(b.x + Math.cos(t) * d, -edge, edge),
      z = clamp(b.z + Math.sin(t) * d, -edge, edge),
      f = floor(x, z)
    if (zoneAt(x, z) !== m.zone || (f > -5 && !k.flies && (!k.land || s.random() < 0.9))) continue
    m.goal = {
      x,
      z,
      y: k.flies ? 12 : k.crawls ? f + 0.4 : -Math.min(2 + s.random() * 22, Math.max(1.2, -f - 2)),
    }
    return
  }
  const home = s.water(m.zone, 6)
  // Head home in stages so the goal is never far beyond the horizon.
  const l = Math.hypot(home.x - b.x, home.z - b.z) || 1,
    go = Math.min(90, l)
  m.goal = { x: b.x + ((home.x - b.x) / l) * go, y: k.flies ? 14 : -5, z: b.z + ((home.z - b.z) / l) * go }
}
