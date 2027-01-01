// Behaviour of wild animals. They eat, hunt, flee and rest with the same body and rules as players.
import { clamp } from '../common/net'
import { filterFeeder, hpOf, lengthOf, radiusOf, rules, species, staminaOf, type Zone } from './data'
import { paleSpots } from './coat'
import { bits, Lock, type Input } from './move'
import type { Animal, Sim, V } from './sim'
import { alive, depleted, edge, floor, isles, member, snowLine, zoneAt } from './world'

// Fourteen colonies spread along the whole coast. Each has five shifts.
export const colony = Array.from({ length: 70 }, (_, slot) => {
  const x = -780 + Math.floor(slot / 5) * 120 + ((slot % 5) - 2) * 6,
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

export type Mind = {
  home?: V
  calf?: string
  parentSlot?: number // family berth survives replacement of a dead parent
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
  shoal: number // school id
  until: number // end of the current chase or rest
  idle: number
  foe: string // whoever wounded me, until `rage`
  rage: number
  fear: string // an attacker far too big to fight, until `fearful`
  fearful: number
}
export const blankMind = (zone: Zone, goal: V): Mind => ({
  zone,
  goal,
  lo: 1,
  hi: 1,
  slot: 0,
  next: 0,
  flee: '',
  prey: '',
  bait: -1,
  shoal: 0,
  until: 0,
  idle: 0,
  foe: '',
  rage: 0,
  fear: '',
  fearful: 0,
})
const gap = (a: V, b: V) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)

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
      if (!s.hunts(t, a) || t.b.camo || l < lengthOf(a.kind, b.g) * 0.75) continue
      // A rushing hunter is noticed sooner than a drifting one.
      const v = d * (t.b.held & bits.run ? 0.6 : 1)
      if (v < 11 + l * 1.7 && v < best) {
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
    shore = snowLine(b.x)
  let x = (b.x - t.b.x) / d,
    z = (b.z - t.b.z) / d,
    out = bits.fwd
  if (b.land) {
    // Safe on the snow: toboggan inland while the hunter is close, then stand and watch.
    if (d > 16 || b.z < shore - 26) return { yaw: Math.atan2(b.x - t.b.x, b.z - t.b.z) + Math.PI, pitch: 0, bits: 0 }
    z = -Math.abs(z) - 0.9
    out |= bits.run
  } else {
    // Head for the ice, unless the hunter is waiting in that direction.
    if (z < 0.55) z -= 0.9
    const weave = Math.sin(s.time * 3.1 + a.n) * 0.45
    ;[x, z] = [x - z * weave, z + x * weave]
    if (d < 20) out |= bits.run
    if (d < 10 && !(b.held & bits.power)) out |= bits.power
    if (b.z < shore + 16) out |= bits.up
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
    if (q && gap(b, to) < 20) {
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
export function think(s: Sim, a: Animal): Input {
  const m = a.mind!,
    k = species[a.kind],
    b = a.b,
    l = lengthOf(a.kind, b.g)
  if (b.lock === Lock.held || b.lock === Lock.net || a.holder) {
    // Struggle in pulses, weaker than a determined player.
    const on = Math.floor(s.time * 3 + a.n) % 2 === 0
    return { yaw: b.yaw + 0.5, pitch: 0, bits: on ? bits.up | bits.left : 0 }
  }
  if (a.grip)
    return {
      yaw: b.yaw + Math.sin(s.time * 5) * 0.6,
      pitch: a.kind === 'gull' ? 0.35 : 0.05,
      bits: bits.fwd | bits.run,
    }
  if (b.lock !== Lock.free) return { yaw: b.yaw, pitch: 0, bits: 0 }
  const foe = rival(s, a)
  if (a.kind === 'penguin' && !foe) {
    const hunter = alarm(s, a)
    return hunter ? escape(s, a, hunter) : penguin(s, a)
  }

  if (s.time >= m.next) {
    if ((a.kind === 'whale' || a.kind === 'dolphin' || a.kind === 'orca') && m.slot % 3 === 0) {
      m.calf = s.animals.find(
        (t) => t.kind === a.kind && t.mind?.zone === m.zone && t.mind.parentSlot === m.slot && s.live(t),
      )?.id
    }
    if (m.parentSlot !== undefined) {
      m.leader = s.animals.find(
        (t) =>
          t.bot && t.kind === a.kind && t.mind?.zone === m.zone && t.mind.slot === m.parentSlot && s.live(t),
      )?.id
    } else if (a.kind === 'orca') {
      const leader = s.pod(m.zone, m.slot)[0]
      m.leader = leader && leader !== a ? leader.id : undefined
    }
    m.next = s.time + 0.28 + (a.n % 7) * 0.02
    const sight = (k.hunter ? 32 : 23) * (a.blind > 0 ? 0.2 : 1)
    let threat: Animal | undefined,
      food: Animal | undefined,
      intruder: Animal | undefined,
      danger = Infinity,
      close = Infinity
    for (const t of s.near(b, sight)) {
      if (t === a) continue
      const d = gap(t.b, b)
      // A solitary octopus yields its hunting patch rather than joining a neighbour.
      if (a.kind === 'octopus' && t.kind === a.kind && d < 10 && d < danger) {
        danger = d
        threat = t
      }
      if (
        a.kind === 'seal' &&
        !t.bot &&
        s.fair(a, t) &&
        !s.concealed(t, b) &&
        (!intruder || d < gap(intruder.b, b))
      )
        intruder = t
      if (
        s.hunts(t, a) &&
        s.fair(t, a) &&
        !t.b.camo &&
        lengthOf(t.kind, t.b.g) > l * 0.75 &&
        !(k.flies && b.y > 4) &&
        !(t.kind === 'gull' && b.y < -3)
      ) {
        const v = d * (t.b.held & bits.run ? 0.6 : 1)
        if (v < danger && d < 11 + lengthOf(t.kind, t.b.g) * 1.7) {
          danger = v
          threat = t
        }
      }
      if (!k.hunter && a.kind !== 'octopus' && a.kind !== 'ray') continue
      if (!s.hunts(a, t) || !s.fair(a, t) || s.concealed(t, b) || lengthOf(t.kind, t.b.g) > l * 1.15) continue
      // Gulls do not wait politely for hatchlings to reach the water.
      const snatch = a.kind === 'gull' && t.kind === 'turtle'
      if (!t.bot && !snatch && (s.time - t.born < rules.mercy || (t.b.g < 0.2 && s.time < m.until + 20)))
        continue
      if (k.flies && t.b.y < -2.2) continue
      // Wild hunters leave visiting divers alone. Players may not.
      if (t.kind === 'human' && t.bot) continue
      if (d < close) {
        close = d
        food = t
      }
    }
    m.flee = intruder ? '' : (threat?.id ?? '')
    const hungry = a.food < (k.hunter ? 62 : 78)
    if (intruder) {
      // A territorial seal will pursue a visible player even when full.
      m.prey = intruder.id
      m.until = s.time + 11
    } else if (food && !threat && hungry && s.time > m.idle) {
      if (m.prey !== food.id) m.until = s.time + 11
      m.prey = food.id
    } else if (!food || threat) m.prey = ''
    if (m.prey && s.time > m.until) {
      // Give up a long chase and leave the area for a while.
      m.prey = ''
      m.idle = s.time + 16
    }
    // Something edible that does not run away.
    m.bait = -1
    m.shoal = 0
    if (!m.prey && !threat && hungry) {
      let near = filterFeeder(a.kind) ? 130 : k.hunter ? 45 : 32
      for (const q of s.schools) {
        if (depleted(q)) continue
        if (!k.eats.includes(q.food) || Math.abs(q.x - b.x) > near || Math.abs(q.z - b.z) > near) continue
        if (k.flies && q.y < -4) continue
        const d = gap(q, b)
        if (d < near) {
          near = d
          m.shoal = q.id
        }
      }
      for (const q of s.food) {
        if (
          q.up > s.time ||
          (q.origin === a.kind && a.coat !== paleSpots) ||
          !k.eats.includes(q.food) ||
          Math.abs(q.x - b.x) > near ||
          Math.abs(q.z - b.z) > near
        )
          continue
        if (k.flies && q.y < -1.4) continue
        const d = gap(q, b)
        if (d < near) {
          near = d
          m.bait = q.id
          m.shoal = 0
        }
      }
    }
    if (gap(m.goal, b) < 6 + l || (s.random() < 0.012 && !k.flies)) wander(s, a)
  }
  // Heal in a quiet moment.
  const hurt = a.hp < hpOf(a.kind, b.g) * 0.45 || a.bleed > 5
  if (hurt && !foe && s.time > m.fearful && !m.flee && !m.prey && s.time - a.hurtAt > 4 && !k.flies)
    return { yaw: b.yaw, pitch: 0, bits: b.rest ? 0 : bits.rest & ~b.held }

  let to: V = m.goal,
    run = false,
    bite = false,
    power = false
  const flee = foe ? undefined : s.byId.get(m.flee || (s.time < m.fearful ? m.fear : '')),
    prey = s.byId.get(m.prey),
    leader = m.leader && s.byId.get(m.leader)
  const calf = m.parentSlot !== undefined
  const young = m.calf && s.byId.get(m.calf)
  if (
    a.kind === 'shark' &&
    !m.home &&
    !foe &&
    !flee &&
    !prey &&
    b.y > -24 &&
    (s.time + a.n * 11) % 53 < 4.5 &&
    floor(b.x, b.z) < -13
  )
    // Roaming sharks launch themselves out of the water now and then.
    return { yaw: b.yaw, pitch: 1.15, bits: bits.fwd | bits.run }
  if (young && s.live(young) && !foe && !flee && gap(b, young.b) > Math.max(14, l * 0.6)) {
    // Turn back for a lagging calf instead of leaving it to sprint until exhausted.
    return {
      yaw: Math.atan2(b.x - young.b.x, b.z - young.b.z),
      pitch: 0,
      bits: gap(b, young.b) > 25 ? bits.fwd : 0,
    }
  }
  if (foe) {
    if (!foe.bot) foe.hunted = s.time + 1
    const d = gap(foe.b, b),
      lead = clamp(d / 14, 0, 0.7)
    to = { x: foe.b.x + foe.b.vx * lead, y: foe.b.y + foe.b.vy * lead, z: foe.b.z + foe.b.vz * lead }
    run = d > l * 0.9 && b.st > staminaOf(a.kind, b.g) * 0.12
    bite = d < l * 0.75 + radiusOf(foe.kind, foe.b.g) + 0.9
    if (filterFeeder(a.kind)) power = d < l * 0.85 + 1
    else if (k.ability === 'sting') power = d < l * 0.9 + radiusOf(foe.kind, foe.b.g) + 0.5
    else if (a.kind !== 'turtle' && a.kind !== 'octopus')
      power = d < l * 1.7 + 3 && d > l * 0.5 && (a.n + Math.floor(s.time)) % 3 === 0
  } else if (leader && s.live(leader) && (calf || gap(b, leader.b) > 21 || (!prey && !m.shoal && m.bait < 0))) {
    const p = leader.b,
      side = calf ? Math.max(2.1, lengthOf(leader.kind, p.g) * 0.35) : m.slot % 3 === 1 ? -7 : 7,
      behind = calf ? side * 0.55 : 5
    to = {
      x: p.x + Math.cos(p.yaw) * side + Math.sin(p.yaw) * behind,
      y: p.y,
      z: p.z - Math.sin(p.yaw) * side + Math.cos(p.yaw) * behind,
    }
    run = gap(b, to) > (calf ? 2.5 : 12)
    if (gap(b, to) < (calf ? 0.8 : 2.5)) return { yaw: p.yaw, pitch: p.pitch, bits: 0 }
  } else if (flee && s.live(flee)) {
    const d = gap(flee.b, b),
      w = 24 / (d || 1),
      side = Math.sin(s.time * 1.9 + a.n) * 9
    to = {
      x: b.x + (b.x - flee.b.x) * w + (flee.b.z - b.z) * (side / 24),
      y: b.y + (b.y - flee.b.y) * w * 0.4,
      z: b.z + (b.z - flee.b.z) * w,
    }
    run = d < 17
    if (a.kind === 'turtle') power = d < 3.5
    else if (a.kind === 'octopus') power = !b.camo && d > 5
    else power = d < 5.5 && (Math.floor(s.time * 2) + a.n) % 2 === 0
    if (a.kind === 'octopus' && b.camo) run = false
    if (d < 2.2 && a.kind !== 'turtle') bite = true
  } else if (a.kind === 'monkSeal') {
    const beach = sealBeaches[m.slot % sealBeaches.length]
    const phase = (s.time + m.slot * 13) % 66
    if (phase < 28) {
      to = beach.home
      if (b.land && gap(b, to) < 1.8) return { yaw: b.yaw, pitch: 0, bits: b.rest ? 0 : bits.rest }
    } else {
      to = {
        ...beach.sea,
        x: beach.sea.x + Math.sin(phase * 0.23) * 12,
        z: beach.sea.z + Math.cos(phase * 0.23) * 12,
      }
      const q = s.schools[m.shoal - 1]
      if (q && !depleted(q) && gap(q, beach.sea) < 30 && zoneAt(q.x, q.z) === 'tropics') {
        to = q
        bite = gap(b, q) < 3
      }
    }
    const dx = to.x - b.x,
      dz = to.z - b.z
    return {
      yaw: Math.atan2(-dx, -dz),
      pitch: clamp(Math.atan2(to.y - b.y, Math.hypot(dx, dz)), -1, 1),
      bits: bits.fwd | (bite ? bits.bite : 0),
    }
  } else if (prey && s.live(prey)) {
    if (!prey.bot) prey.hunted = s.time + 1
    const d = gap(prey.b, b),
      lead = clamp(d / 14, 0, 0.9)
    to = { x: prey.b.x + prey.b.vx * lead, y: prey.b.y + prey.b.vy * lead, z: prey.b.z + prey.b.vz * lead }
    run = d > l * 0.9 && d < 26 && b.st > staminaOf(a.kind, b.g) * 0.15
    bite = d < l * 0.75 + radiusOf(prey.kind, prey.b.g) + 0.9
    power = !k.flies ? d < l * 1.7 + 3 && d > l * 0.5 && (a.n + Math.floor(s.time)) % 3 !== 0 : d < 9
  } else if (m.shoal) {
    const q = s.schools.find((q) => q.id === m.shoal)
    if (q && !depleted(q)) {
      let i = 0
      while (i < q.n - 1 && !alive(q, i)) i++
      to = member(q, i, s.time + 0.3)
      const d = gap(to, b)
      bite = d < l * 0.7 + 1 || filterFeeder(a.kind)
      run = d < 14 && d > 2 && a.food < 45 && !filterFeeder(a.kind)
    }
  } else if (m.bait >= 0) {
    const q = s.food[m.bait]
    if (q && q.up <= s.time) {
      to = q
      bite = gap(q, b) < l * 0.6 + 0.8
    }
  }
  const dx = to.x - b.x,
    dz = to.z - b.z
  let dy = to.y - b.y
  const flat = Math.hypot(dx, dz)
  // Keep off the ground and under the surface.
  const yaw = Math.atan2(-dx, -dz),
    ahead = 4 + l,
    f = floor(b.x - Math.sin(b.yaw) * ahead, b.z - Math.cos(b.yaw) * ahead)
  if (k.flies) {
    if (!prey && m.bait < 0 && !m.shoal) dy = Math.max(9 + (a.n % 8), Math.max(0, f) + 7) - b.y
  } else if (!k.crawls) {
    if (b.y < f + l * 0.4 + 1.2 && !bite) dy = Math.max(dy, 3 + l)
    if (b.y > -1 - l * 0.12 && !prey && !foe) dy = Math.min(dy, -0.5)
  }
  let pitch = clamp(Math.atan2(dy, flat + 0.01), -1.2, 1.2),
    aim = yaw
  // Turn back before running aground.
  if (f > -0.5 && !k.land && !k.flies) aim += 1.7
  if (flee && f > -1.5 && !k.flies) aim += 1.3
  if (a.blind > 0) {
    aim += Math.sin(s.time * 2.3 + a.n) * 1.5
    pitch *= 0.4
  }
  const still = !flee && !prey && a.kind === 'octopus' && Math.floor(s.time / 9 + a.n) % 3 === 0
  if (still && !b.camo) power = true
  let out = still ? 0 : bits.fwd
  if (run) out |= bits.run
  if (bite) out |= bits.bite
  if (power && !(b.held & bits.power && a.kind !== 'turtle')) out |= bits.power
  if (k.crawls && dy > 1.2 && flat < 7) out |= bits.up
  if (b.rest) out |= bits.fwd
  return { yaw: aim, pitch, bits: out }
}
function wander(s: Sim, a: Animal) {
  const m = a.mind!,
    k = species[a.kind],
    b = a.b
  if (m.home) {
    const deep = m.home.y < -50
    const radius = a.kind === 'shark' ? 50 : deep ? 24 : 11
    for (let i = 0; i < 6; i++) {
      const angle = s.range(0, Math.PI * 2),
        x = m.home.x + Math.cos(angle) * radius,
        z = m.home.z + Math.sin(angle) * radius,
        bed = floor(x, z)
      if (bed > (deep ? -65 : -4) || zoneAt(x, z) !== m.zone || Math.max(Math.abs(x), Math.abs(z)) > edge)
        continue
      const height = k.crawls ? 0.4 : a.kind === 'shark' ? s.range(6, 18) : s.range(1.4, 3.4)
      m.goal = { x, z, y: bed + height }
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
    if (zoneAt(x, z) !== m.zone || (f > -5 && !k.land && !k.flies)) continue
    m.goal = {
      x,
      z,
      y: k.flies ? 12 : k.crawls ? f + 0.4 : -Math.min(2 + s.random() * 20, Math.max(1.2, -f - 2)),
    }
    return
  }
  const home = s.water(m.zone, 6)
  // Head home in stages so the goal is never far beyond the horizon.
  const l = Math.hypot(home.x - b.x, home.z - b.z) || 1,
    go = Math.min(90, l)
  m.goal = { x: b.x + ((home.x - b.x) / l) * go, y: k.flies ? 14 : -5, z: b.z + ((home.z - b.z) / l) * go }
}
