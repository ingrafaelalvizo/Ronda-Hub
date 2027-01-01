// Creature behaviour. Every kind asks for a different answer from the crew.
import { rng } from '../common/net'
import { mobIds, mobs, type MobId } from './data'
import { inShip, isInside, roomAt, roomPoint, type V } from './ground'
import { eyeOf, heightOf, Lock, look, slide } from './walk'
import { moth, shade, skinner, type Kit } from './haunt'
import type { Mate, Sim } from './sim'

export const states = [
  'idle',
  'walk',
  'chase',
  'wind',
  'strike',
  'rest',
  'stun',
  'grab',
  'hide',
  'dig',
  'charge',
  'freeze',
  'lurk',
  'flee',
  'rush',
  'pose',
  'roar',
  'climb',
  'drop',
  'swoop',
  'bash',
] as const
export type State = (typeof states)[number]
export type Beast = V & {
  id: number
  kind: MobId
  yaw: number
  hp: number
  max: number
  state: State
  t: number // time in the state
  target: string
  elite: boolean
  goal?: V
  way?: { x: number; z: number; y?: number }
  think: number
  seen: number // last time the target was visible
  slow: number
  stun: number
  vx: number
  vz: number
  vy: number
  home: V
  cry: number
  cutAt?: number // last lunge hit
  rage: number // seconds of fury left
  bold: number // Gloam eye glow
  flashes: number
  lastFlash?: number
  last?: V // where the target was seen
  plan?: V // flanking route through another door
  wait?: number
  stare?: number
  copy?: string // specific crew id, even when several players share a hero
  skin?: number // hero worn by a Skinwalker, 1 based
  floor?: number
  spent?: boolean // already raged or fled once
  met?: number // when it last stood and watched somebody
  eyed?: number // seconds the victim has looked back
}
export function beast(id: number, kind: MobId, at: V, hp: number, elite = false): Beast {
  const max = Math.round(mobs[kind].hp * hp * (elite ? 2.6 : 1))
  return {
    ...at,
    id,
    kind,
    yaw: id * 1.7,
    hp: max,
    max,
    state:
      kind === 'mimic' || kind === 'lurker'
        ? 'hide'
        : kind === 'maw'
          ? 'dig'
          : kind === 'shade'
            ? 'lurk'
            : 'idle',
    t: 0,
    target: '',
    elite,
    think: (id % 10) * 0.03,
    seen: -99,
    slow: 0,
    stun: 0,
    vx: 0,
    vz: 0,
    vy: 0,
    home: { ...at },
    cry: 0,
    rage: 0,
    bold: 0.1,
    flashes: 0,
  }
}
type P = { x: number; z: number }
const flat = (a: P, b: P) => Math.hypot(a.x - b.x, a.z - b.z)
const turn = (m: Beast, x: number, z: number, dt: number, rate = 9) => {
  const want = Math.atan2(-(x - m.x), -(z - m.z)),
    d = Math.atan2(Math.sin(want - m.yaw), Math.cos(want - m.yaw))
  m.yaw += Math.max(-rate * dt, Math.min(rate * dt, d))
  return Math.abs(d)
}
const set = (m: Beast, state: State) => {
  m.state = state
  m.t = 0
}
// Fury always starts with a roar that gives the crew a second to react.
export function enrage(s: Sim, m: Beast, by?: Mate) {
  if (m.rage > 0 || m.state === 'hide' || m.state === 'dig' || m.state === 'roar') return
  s.release(m)
  set(m, 'roar')
  m.rage = 9
  m.spent = true
  if (by) {
    m.target = by.id
    m.seen = s.time
  }
  s.event('rage', m, { b: mobIds.indexOf(m.kind), id: by?.id })
}
// Where a second hunter goes while the first one holds the victim's attention: the room between it and the way out.
function around(s: Sim, m: Beast, q: Mate): V | undefined {
  const lv = s.level,
    n = roomAt(lv, q.body.x, q.body.z),
    mine = roomAt(lv, m.x, m.z)
  if (n < 0) return
  const exit = lv.gates[0].in
  const list = (lv.links.get(n) ?? [])
    .filter((k) => k !== mine)
    .map((k) => ({
      p: lv.rooms[k],
      out: s.nav.distance(lv.rooms[k], exit, s.time),
    }))
    .filter((o) => s.nav.distance(m, o.p, s.time) < 34)
    .sort((a, b) => a.out - b.out)
  return list[0]?.p
}
export function stepMob(s: Sim, m: Beast, dt: number) {
  const spec = mobs[m.kind],
    g = s.level.ground,
    size = m.elite ? 1.35 : 1,
    depth = isInside(m.x) ? Math.max(0, -g.elevation(m.x, m.z) / 4) : 0
  m.t += dt
  m.slow = Math.max(0, m.slow - dt)
  m.think -= dt
  if (m.kind === 'shade') return shade(s, m, dt)
  if (m.stun > 0) {
    m.stun -= dt
    if (m.kind === 'skinner' || m.kind === 'moth')
      m.y += Math.max(-9 * dt, g.stride(m.x, m.z, m.y + 0.3, 0.3) - m.y)
    if (m.state !== 'stun') {
      s.release(m)
      set(m, 'stun')
    }
    if (m.stun <= 0) set(m, 'idle')
    return
  }
  const prey = (q: Mate) =>
    q.body.lock !== Lock.dead &&
    q.body.lock !== Lock.down &&
    isInside(q.body.x) === isInside(m.x) &&
    !inShip(q.body)
  let target = s.mate(m.target)
  if (target && !prey(target)) target = undefined
  if (m.kind === 'moth') return moth(s, m, dt)
  if (m.rage > 0 && m.state !== 'roar' && (m.rage -= dt) <= 0 && m.kind === 'brute') {
    // Fury costs breath.
    m.rage = 0
    m.stun = 2.6
    s.event('tired', m)
  }
  // Perception.
  if (m.think <= 0 && m.state === 'pose') {
    m.think = 0.14
    const aim = m.goal
    m.way = aim ? (flat(aim, m) < 1.5 ? aim : s.nav.toward(m, aim, s.time)) : undefined
  } else if (m.think <= 0 && m.kind !== 'lurker') {
    m.think = 0.16 + (m.id % 5) * 0.012
    const eye = { x: m.x, y: m.y + (m.kind === 'skinner' ? 0.2 : spec.height * 0.8), z: m.z }
    let best: Mate | undefined,
      score = Infinity
    if (m.kind !== 'listener' && !(m.kind === 'mimic' && m.state === 'hide'))
      for (const q of s.crew) {
        if (!prey(q)) continue
        const d = flat(q.body, m)
        // Each hunter has an escape that doesn't require a weapon.
        {
          if (m.kind === 'bearer' && d > 1.4 && Math.hypot(q.body.vx, q.body.vz) < 0.45) continue
          if (m.kind === 'hart' && (!s.night || !q.light) && !q.body.run && d > (q.body.crouch ? 2.6 : 10))
            continue
        }
        const sight =
          spec.sight * (q.body.crouch ? 0.6 : 1) * (s.night && !isInside(m.x) ? 1.35 : 1) * (1 + depth * 0.09)
        if (d > sight || !g.sees(eye, { x: q.body.x, y: q.body.y + eyeOf(q.body), z: q.body.z })) continue
        const v = d - (q === target ? 3 : 0)
        if (v < score) {
          score = v
          best = q
        }
      }
    if (best) {
      if (!target && s.time - m.cry > 6 && m.kind !== 'hart' && m.kind !== 'bearer') {
        m.cry = s.time
        s.event('cry', m, { b: mobIds.indexOf(m.kind) })
      }
      target = best
      m.target = best.id
      m.seen = s.time
      m.last = { x: best.body.x + best.body.vx * 1.4, y: best.body.y, z: best.body.z + best.body.vz * 1.4 }
    } else if (m.kind !== 'listener') {
      const memory = m.kind === 'bearer' ? 0.35 : m.kind === 'hart' ? 0.8 : 1.5 + depth * 0.65
      if (s.time - m.seen > memory) target = undefined
    }
    if (!target && m.target) {
      m.target = ''
      // It remembers which way the victim ran and checks there first.
      if (m.last && isInside(m.last.x) === isInside(m.x) && (m.state === 'chase' || m.state === 'walk')) {
        m.goal = m.last
        set(m, 'walk')
      }
      m.plan = undefined
    }
    // Noise draws walkers too, though not as far as Listeners.
    if (
      !target &&
      (m.state === 'idle' || m.state === 'walk') &&
      m.kind !== 'listener' &&
      m.kind !== 'bearer'
    ) {
      const n = s.noises.findLast((o) => isInside(o.x) === isInside(m.x) && flat(o, m) < o.r * 0.75)
      if (n) {
        m.goal = { x: n.x, y: n.y, z: n.z }
        set(m, 'walk')
      }
    }
    // Packs split up: every second hunter takes another door.
    if (target && isInside(m.x) && (m.kind === 'skitter' || m.kind === 'brute')) {
      const pack = s.mobs.filter(
          (o) => o.target === m.target && (o.kind === 'skitter' || o.kind === 'brute'),
        ),
        far = flat(target.body, m)
      if (pack.indexOf(m) % 2 === 1 && !m.plan && far > 7 && !m.spent) m.plan = around(s, m, target)
      if (m.plan && (far < 6 || flat(m.plan, m) < 1.8)) {
        // In place. Next time it goes straight for the throat.
        m.plan = undefined
        m.spent = true
      }
    }
    // Next waypoint.
    const trail = !best && m.last && target ? m.last : target?.body
    const aim = m.state === 'flee' ? m.goal : (m.plan ?? trail ?? m.goal)
    m.way = undefined
    if (aim) {
      const near =
        flat(aim, m) < 4 &&
        Math.abs(aim.y - m.y) < 1.4 &&
        g.sees({ ...eye, y: m.y + 0.7 }, { x: aim.x, y: aim.y + 0.7, z: aim.z })
      m.way = near ? aim : s.nav.toward(m, aim, s.time)
    }
  }
  const go = (speed: number, to: { x: number; z: number } | undefined = m.way) => {
    if (!to) {
      m.vx *= 0.8
      m.vz *= 0.8
      return move(0)
    }
    const off = turn(m, to.x, to.z, dt),
      d = flat(to, m) || 1,
      v =
        speed *
        (m.state === 'chase' ? 1 + depth * 0.045 : 1) *
        (m.slow > 0 ? 0.5 : 1) *
        (m.rage > 0 ? 1.35 : 1) *
        (off > 1.4 ? 0.35 : 1)
    const k = Math.min(1, dt * 8)
    m.vx += (((to.x - m.x) / d) * v - m.vx) * k
    m.vz += (((to.z - m.z) / d) * v - m.vz) * k
    return move(d)
  }
  const move = (_d: number) => {
    // Keep a pack spread out.
    for (const o of s.mobs) {
      if (o === m || o.kind === 'lurker' || o.kind === 'maw') continue
      const dx = m.x - o.x,
        dz = m.z - o.z,
        d = Math.hypot(dx, dz),
        min = (spec.radius + mobs[o.kind].radius) * 0.9
      if (d > 0.01 && d < min) {
        m.vx += (dx / d) * 9 * dt
        m.vz += (dz / d) * 9 * dt
      }
    }
    for (const q of s.zones)
      if (q.kind === 'dome') {
        const dx = m.x - q.x,
          dz = m.z - q.z,
          d = Math.hypot(dx, dz)
        if (d < q.r + spec.radius && Math.abs(q.y - m.y) < 4) {
          m.vx += (dx / (d || 1)) * 80 * dt
          m.vz += (dz / (d || 1)) * 80 * dt
        }
      }
    const r = Math.min(0.62, spec.radius * size)
    // A crawler on the ceiling still uses the doorways.
    const x = m.x,
      z = m.z,
      p = m.kind === 'skinner' ? { x, y: g.stride(x, z, g.elevation(x, z) + 0.8, 0.2), z } : m,
      hit = slide(p, m.vx * dt, m.vz * dt, r, Math.min(2.4, spec.height), g)
    m.x = p.x
    m.z = p.z
    // Creatures never board the ship.
    if (inShip(m)) {
      m.x = x
      m.z = z
    }
    if (m.kind === 'skinner') return hit
    const y = g.stride(m.x, m.z, m.y + 0.6, r)
    m.y += (y - m.y) * Math.min(1, dt * 14)
    return hit
  }
  const strike = (reach = spec.range * size + 0.5, push = 5) => {
    let any = false
    for (const q of s.crew) {
      if (!prey(q)) continue
      const dx = q.body.x - m.x,
        dz = q.body.z - m.z,
        d = Math.hypot(dx, dz)
      if (d > reach || Math.abs(q.body.y - m.y) > 2.1) continue
      if (d > 0.8 && (-Math.sin(m.yaw) * dx - Math.cos(m.yaw) * dz) / d < 0.25) continue
      // A shut door or a bend in a corridor blocks a swipe.
      if (!g.sees({ x: m.x, y: m.y + 0.9, z: m.z }, { x: q.body.x, y: q.body.y + 0.9, z: q.body.z })) continue
      // Whoever stands beside the victim gets half of it.
      s.hurt(
        q,
        spec.damage *
          (m.target && q.id !== m.target ? 0.5 : 1) *
          (m.elite ? 1.25 : 1) *
          (m.rage > 0 ? 1.2 : 1),
        m,
        m.kind,
        push,
      )
      any = true
    }
    s.event('swing', m, { b: mobIds.indexOf(m.kind), a: any ? 1 : 0 })
    return any
  }
  const roam = (speed: number) => {
    if (m.state === 'idle') {
      go(0, undefined)
      if (m.t > 1.5 + (m.id % 4)) {
        const n = isInside(m.x) ? roomAt(s.level, m.x, m.z) : -1
        if (n >= 0) {
          const near = [n, ...(s.level.links.get(n) ?? [])].filter((k) => k !== 0)
          m.goal = near.length
            ? roomPoint(s.level, near[Math.floor(s.random() * near.length)], s.random)
            : { ...m.home }
        } else {
          const a = s.random() * 6.28
          m.goal = { x: m.home.x + Math.cos(a) * 9, y: 0, z: m.home.z + Math.sin(a) * 9 }
        }
        set(m, 'walk')
      }
    } else {
      go(speed)
      if (!m.goal || flat(m, m.goal) < 1.2 || m.t > 8) {
        m.goal = undefined
        set(m, 'idle')
      }
    }
  }
  const d = target ? flat(target.body, m) : Infinity,
    level = target ? Math.abs(target.body.y - m.y) < 2.2 : false
  const visible = !!target && s.time - m.seen < 0.4
  const kit: Kit = { go, strike, turn: (x, z, rate) => turn(m, x, z, dt, rate), prey }
  if (m.kind === 'skinner') return skinner(s, m, dt, kit, target, visible)
  if (m.state === 'roar') {
    go(0, undefined)
    if (target) turn(m, target.body.x, target.body.z, dt, 8)
    if (m.t > 1.1) set(m, 'chase')
    return
  }
  if (m.state === 'flee') {
    // Hurt and alone: back to the dark, then return with a new plan.
    go(spec.speed * 1.15)
    if (m.t > 3.2 || !m.goal || flat(m, m.goal) < 1.4) {
      m.goal = undefined
      set(m, 'idle')
    }
    return
  }

  // It does not attack at first. It stands at the far end of the light and looks, and then it is gone.
  if (m.state === 'lurk') {
    go(0, undefined)
    if (!target || m.hp < m.max || d < 5.5 || m.rage > 0) {
      set(m, target ? 'chase' : 'idle')
    } else {
      turn(m, target.body.x, target.body.z, dt, 1.4)
      const q = target.body,
        v = look(q.yaw, q.pitch),
        stared = (v.x * (m.x - q.x) + v.z * (m.z - q.z)) / (d || 1) > 0.86
      if (stared && visible) m.eyed = (m.eyed ?? 0) + dt
      if ((m.eyed ?? 0) < 1.5 && m.t < 5.5) return
      const back = s.random() < 0.6 ? around(s, m, target) : undefined
      if (back) {
        // Steps out of sight and comes back through another door.
        m.goal = { ...back }
        m.target = ''
        m.last = { ...q }
        return set(m, 'flee')
      }
      set(m, 'chase')
    }
  } else if (
    target &&
    visible &&
    isInside(m.x) &&
    (m.kind === 'brute' || m.kind === 'bearer' || m.kind === 'skitter') &&
    (m.state === 'idle' || m.state === 'walk') &&
    m.hp === m.max &&
    d > 7 &&
    s.time - (m.met ?? -99) > 24
  ) {
    m.met = s.time
    m.eyed = 0
    return set(m, 'lurk')
  }

  switch (m.kind) {
    case 'hart': {
      // The antlers dip before it gives chase. Slip away in the interval.
      if (target && m.state !== 'wind' && m.state !== 'rest' && (m.state !== 'chase' || m.t < 1.05)) {
        if (m.state !== 'chase') set(m, 'chase')
        go(0)
        turn(m, target.body.x, target.body.z, dt, 3)
        return
      }
      break
    }
    case 'bearer': {
      // A bell-shaped mask swings toward movement. A still player can let it pass.
      if (!target && m.state === 'walk' && m.last && m.goal === m.last && flat(m, m.goal) < 1.6) {
        m.goal = undefined
        set(m, 'idle')
      }
      break
    }
    case 'lurker': {
      if (m.state === 'grab') {
        const q = s.mate(m.target)
        if (!q || q.body.lock !== Lock.held) return set(m, 'rest')
        // Reel the victim up toward the ceiling.
        const top = m.y - 1.1 - heightOf(q.body)
        q.body.y += (Math.max(g.elevation(m.x, m.z) + 0.2, top) - q.body.y) * Math.min(1, dt * 2.2)
        q.body.x += (m.x - q.body.x) * Math.min(1, dt * 6)
        q.body.z += (m.z - q.body.z) * Math.min(1, dt * 6)
        if (Math.floor(m.t * 2) !== Math.floor((m.t - dt) * 2)) s.hurt(q, spec.damage / 2, m, 'lurker', 0)
        return
      }
      if (m.state === 'rest') {
        if (m.t > spec.rest) set(m, 'hide')
        return
      }
      for (const q of s.crew)
        if (
          prey(q) &&
          q.body.lock === Lock.free &&
          flat(q.body, m) < spec.range &&
          q.body.y < m.y - 1 &&
          g.sees(
            { x: m.x, y: m.y - 0.2, z: m.z },
            { x: q.body.x, y: q.body.y + eyeOf(q.body), z: q.body.z },
          ) &&
          s.zones.every((o) => o.kind !== 'dome' || flat(o, m) > o.r)
        ) {
          m.target = q.id
          q.body.lock = Lock.held
          q.held = m.id
          set(m, 'grab')
          s.event('grab', m, { id: q.id })
          s.say(q.name + ' is caught! Hold attack to struggle free', 'bad')
          break
        }
      return
    }
    case 'spitter': {
      if (!target || !visible) return m.state === 'idle' ? undefined : set(m, 'idle')
      turn(m, target.body.x, target.body.z, dt, 4)
      if (m.state === 'wind') {
        if (m.t < spec.wind) return
        const y = m.y + 1.4 * size,
          tx = target.body.x + target.body.vx * 0.35 - m.x,
          tz = target.body.z + target.body.vz * 0.35 - m.z,
          ty = target.body.y + 0.9 - y,
          t = Math.max(0.25, Math.hypot(tx, tz) / 15)
        s.shoot(
          'acid',
          { x: m.x, y, z: m.z },
          { x: tx / t, y: ty / t + 0.5 * 9 * t, z: tz / t },
          m.id,
          spec.damage,
        )
        s.event('spit', m)
        return set(m, 'rest')
      }
      if (m.state === 'rest') {
        if (m.t > spec.rest) set(m, 'chase')
      } else if (d < spec.range) set(m, 'wind')
      return
    }
    case 'mimic':
      if (m.state === 'hide') {
        const q = s.crew.find(
          (c) =>
            prey(c) &&
            flat(c.body, m) < 1.9 &&
            Math.abs(c.body.y - m.y) < 1.5 &&
            g.sees(
              { x: m.x, y: m.y + 0.5, z: m.z },
              { x: c.body.x, y: c.body.y + eyeOf(c.body), z: c.body.z },
            ),
        )
        if (q) {
          m.target = q.id
          m.seen = s.time
          set(m, 'wind')
          s.event('reveal', m)
        }
        return
      }
      break
    case 'stalker': {
      let watched = false
      for (const q of s.crew) {
        if (q.body.lock >= Lock.down || isInside(q.body.x) !== isInside(m.x)) continue
        const eye = { x: q.body.x, y: q.body.y + eyeOf(q.body), z: q.body.z },
          x = m.x - eye.x,
          y = m.y + 1.3 - eye.y,
          z = m.z - eye.z,
          l = Math.hypot(x, y, z),
          v = look(q.body.yaw, q.body.pitch)
        if (
          l < 34 &&
          (x * v.x + y * v.y + z * v.z) / l > 0.74 &&
          g.sees(eye, { x: m.x, y: m.y + 1.5, z: m.z })
        ) {
          watched = true
          break
        }
      }
      // Staring keeps it still, but not forever. It trembles before it snaps.
      if (!m.rage) m.stare = Math.max(0, (m.stare ?? 0) + (watched ? dt : -dt * 0.7))
      if ((m.stare ?? 0) > 7) {
        m.stare = 0
        enrage(s, m)
        m.rage = 3.5
        return
      }
      if (watched && m.rage <= 0) {
        m.vx = m.vz = 0
        if (m.state !== 'freeze') set(m, 'freeze')
        return
      }
      if (m.state === 'freeze') set(m, 'chase')
      break
    }
    case 'listener': {
      const noise = s.noises.findLast((n) => isInside(n.x) === isInside(m.x) && flat(n, m) < n.r)
      if (noise && m.state !== 'wind') {
        const fresh = m.state !== 'chase'
        m.goal = { x: noise.x, y: noise.y, z: noise.z }
        if (fresh) {
          set(m, 'chase')
          s.event('cry', m, { b: mobIds.indexOf('listener') })
        }
        m.t = 0
        m.think = Math.min(m.think, 0.05)
      }
      const near = s.crew.filter(
        (q) => prey(q) && flat(q.body, m) < 2.4 * size && Math.abs(q.body.y - m.y) < 2.2,
      )[0]
      if (m.state === 'wind') {
        if (near) turn(m, near.body.x, near.body.z, dt, 5)
        if (m.t > spec.wind) {
          strike(spec.range * size + 0.7, 9)
          set(m, 'rest')
        }
        return
      }
      if (m.state === 'rest') return m.t > spec.rest ? set(m, 'idle') : void go(0, undefined)
      if (near && (m.state === 'chase' || flat(near.body, m) < 1.3)) return set(m, 'wind')
      if (m.state === 'chase') {
        go(spec.speed)
        if (!m.goal || flat(m, m.goal) < 1.1 || m.t > 5) {
          m.goal = undefined
          set(m, 'idle')
        }
        return
      }
      return roam(1.7)
    }
    case 'maw': {
      if (m.state === 'dig') {
        if (!target) return void (m.t > 14 && (m.hp = 0))
        const dist = flat(target.body, m)
        const x = target.body.x - m.x,
          z = target.body.z - m.z
        const v = spec.speed * (target.body.run ? 1.35 : 1)
        if (dist > 0.5) {
          m.x += (x / dist) * v * dt
          m.z += (z / dist) * v * dt
        }
        m.y = g.height(m.x, m.z)
        if (dist < 1.6 && m.t > 2 && Math.hypot(target.body.x, target.body.z - 1) > 13) {
          set(m, 'wind')
          s.event('warn', m, { a: spec.range })
        }
        return
      }
      if (m.state === 'wind') {
        if (m.t > spec.wind) {
          for (const q of s.crew)
            if (prey(q) && flat(q.body, m) < spec.range && q.body.y - m.y < 2.4)
              s.hurt(q, spec.damage, { ...m, y: m.y - 2 }, 'maw', 9)
          s.event('burst', m)
          set(m, 'strike')
        }
        return
      }
      if (m.state === 'strike') return m.t > spec.rest ? set(m, 'dig') : undefined
      return set(m, 'dig')
    }
  }

  // Shared chase and melee loop for the walkers.
  if (m.state === 'stun') set(m, 'idle')
  if (m.kind === 'skitter' && !m.spent && target && m.hp < m.max * 0.4 && m.state !== 'wind') {
    m.spent = true
    m.goal = { ...m.home }
    s.event('yelp', m)
    return set(m, 'flee')
  }
  if (m.kind === 'brute' && m.hp < m.max * 0.5 && !m.floor) {
    m.floor = 1
    return enrage(s, m, target)
  }
  // A Mauler that knows somebody is behind a locked door breaks it down.
  if (
    m.kind === 'brute' &&
    isInside(m.x) &&
    (m.state === 'bash' || (m.goal && !target && m.state === 'walk'))
  ) {
    const n = s.level.doors.findIndex((o, i) => !g.open[i] && flat(o, m) < 2.4)
    if (n < 0) {
      if (m.state === 'bash') set(m, 'idle')
    } else {
      const o = s.level.doors[n]
      if (m.state !== 'bash') set(m, 'bash')
      go(0, undefined)
      turn(m, o.x, o.z, dt)
      if (Math.floor(m.t / 0.9) !== Math.floor((m.t - dt) / 0.9))
        s.event('bash', { x: o.x, y: o.y + 1.3, z: o.z })
      if (m.t > 3.6) {
        s.unlock(n)
        set(m, 'walk')
      }
      return
    }
  }
  if (m.state === 'wind') {
    m.vx *= 0.86
    m.vz *= 0.86
    if (target) turn(m, target.body.x, target.body.z, dt, m.kind === 'brute' ? 2.2 : 7)
    if (m.kind === 'skitter' && target && m.t > spec.wind * 0.5) {
      // Small hop into the bite.
      m.vx = (-Math.sin(m.yaw) * 7 + m.vx) / 2
      m.vz = (-Math.cos(m.yaw) * 7 + m.vz) / 2
    }
    move(0)
    if (m.t < spec.wind * (m.rage > 0 ? 0.7 : 1)) return
    if (m.kind === 'brute' && d > spec.range * size + 0.8) {
      // The wind-up turns into a straight charge.
      set(m, 'charge')
      s.event('charge', m)
      return
    }
    strike(undefined, m.kind === 'brute' ? 11 : 4)
    return set(m, 'rest')
  }
  if (m.state === 'charge') {
    m.vx = -Math.sin(m.yaw) * 13
    m.vz = -Math.cos(m.yaw) * 13
    const wall = move(0)
    const hit = s.crew.some((q) => prey(q) && flat(q.body, m) < 1.9 * size && Math.abs(q.body.y - m.y) < 2.2)
    if (hit) strike(2.6 * size, 14)
    if (wall && !hit) {
      // Missing a committed lunge gives the player a chance to leave.
      s.event('crash', m)
      m.stun = 1.6
    }
    if (hit || wall || m.t > 1.15) set(m, 'rest')
    return
  }
  if (m.state === 'rest') {
    go(
      m.kind === 'skitter' ? 2 : 0,
      m.kind === 'skitter' && target ? { x: 2 * m.x - target.body.x, z: 2 * m.z - target.body.z } : undefined,
    )
    if (m.t > spec.rest * (m.elite ? 0.7 : 1) * (m.rage > 0 ? 0.5 : 1)) set(m, 'chase')
    return
  }
  if (target) {
    if (m.state !== 'chase') set(m, 'chase')
    if (d < spec.range * size && level && visible) return set(m, 'wind')
    if (m.kind === 'brute' && visible && level && d > 4.5 && d < 13 && m.t > 1.4) return set(m, 'wind')
    // Blinkers burst forward when eyes turn away, then settle into a normal pursuit.
    const burst = m.kind === 'stalker' && m.t < 1.2
    go(burst ? 7.2 : Math.min(4.9, spec.speed * (m.elite ? 1.08 : 1)))
    return
  }
  if (m.state === 'chase' || m.state === 'freeze') set(m, 'idle')
  roam(spec.speed * (m.last && m.goal === m.last ? 0.75 : 0.32))
}
export const seeded = (n: number) => rng((n * 48271 + 11) >>> 0)
