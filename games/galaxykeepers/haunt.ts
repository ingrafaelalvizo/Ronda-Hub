// The night shift: the Gloam that watches, the Skinwalker that wears a friend, the Lampmoth, the giants,
// and the dread that decides when a scare is due. All of it reads real game state.
import { giant, heroIds, heroes, mobIds, mobs, place } from './data'
import { frontOf, isInside, roomAt, roomPoint, type V } from './ground'
import { eyeOf, heightOf, Lock, look } from './walk'
import type { Beast } from './mobs'
import type { Mate, Sim } from './sim'

type P = { x: number; z: number }
const flat = (a: P, b: P) => Math.hypot(a.x - b.x, a.z - b.z)
const set = (m: Beast, state: Beast['state']) => {
  m.state = state
  m.t = 0
}
export type Kit = {
  go: (speed: number, to?: P) => void
  strike: (reach?: number, push?: number) => boolean
  turn: (x: number, z: number, rate?: number) => number
  prey: (q: Mate) => boolean
}
const eyes = (q: Mate): V => ({ x: q.body.x, y: q.body.y + eyeOf(q.body), z: q.body.z })
const facing = (q: Mate, p: V) => {
  const e = eyes(q),
    v = look(q.body.yaw, q.body.pitch),
    x = p.x - e.x,
    y = p.y - e.y,
    z = p.z - e.z
  return (x * v.x + y * v.y + z * v.z) / (Math.hypot(x, y, z) || 1)
}
export const alone = (s: Sim, q: Mate, r = 11) =>
  !s.crew.some(
    (o) =>
      o !== q &&
      o.body.lock < Lock.down &&
      isInside(o.body.x) === isInside(q.body.x) &&
      flat(o.body, q.body) < r,
  )

// The Gloam waits in a sightline, then disappears without a sound. Bullets pass through it.
const gazeHeight = 2.3
function deepestLanding(s: Sim, q: Mate) {
  const { rooms, ground, gates } = s.level
  const lowest = Math.max(...rooms.map((r) => r.level))
  const options = rooms
    .filter((r) => r.level === lowest && r.type !== 'stairs')
    .sort((a, b) => flat(b, q.body) - flat(a, q.body))
  let fallback: V | undefined
  for (const room of options) {
    const p = roomPoint(s.level, rooms.indexOf(room), s.random)
    if (ground.hit(p.x, p.y, p.z, heroes[q.body.hero].radius, heightOf(q.body), 0.05)) continue
    fallback ??= p
    if (s.mobs.some((m) => m.hp > 0 && flat(m, p) < 3) || s.crew.some((c) => flat(c.body, p) < 2)) continue
    if (!gates.length || Number.isFinite(s.nav.distance(p, gates[0].in, s.time))) return p
  }
  return fallback
}
export function shade(s: Sim, m: Beast, dt: number) {
  const g = s.level.ground
  const eye = { x: m.x, y: m.y + gazeHeight, z: m.z }
  const chest = { ...eye, y: m.y + 1.65 }
  const present = (c: Mate) => c.body.lock === Lock.free && isInside(c.body.x)
  const spec = mobs.shade
  // Count switch-on edges, including another crewmate's beam. Neither leaving
  // the torch on nor sweeping an already lit torch across it counts as a flash.
  if (s.time - (m.lastFlash ?? -10) > 1.15) m.flashes = 0
  for (const c of s.crew) {
    if (
      !present(c) ||
      !c.light ||
      c.battery <= 0 ||
      c.flashedAt < s.time - dt - 0.00001 ||
      c.flashedAt <= (m.lastFlash ?? -10) ||
      flat(c.body, m) > 19
    )
      continue
    if (![chest, eye].some((p) => facing(c, p) > 0.91 && g.sees(eyes(c), p))) continue
    m.lastFlash = c.flashedAt
    if (++m.flashes >= 3) {
      m.hp = 0
      return
    }
  }
  if (m.state === 'lurk') {
    const candidates = s.crew.filter((c) => present(c) && flat(c.body, m) < spec.sight)
    // A narrow cone around the eyes. Looking at the torso or through a door is safe.
    const gaze = candidates.find((c) => {
      const d = flat(c.body, m)
      return facing(c, eye) > Math.cos(Math.atan2(0.16, d) + 0.007) && g.sees(eyes(c), eye)
    })
    if (!gaze || gaze.id !== m.target) m.stare = 0
    const q = gaze ?? candidates.find((c) => c.id === m.target) ?? candidates[0]
    if (!q || m.t > spec.rest) {
      m.hp = 0
      return
    }
    m.target = q.id
    m.yaw = Math.atan2(m.x - q.body.x, m.z - q.body.z)
    m.stare = (m.stare ?? 0) + (gaze ? dt : 0)
    m.bold = 0.44 + m.stare * 2
    if (m.stare >= 0.18) set(m, 'wind')
    return
  }
  const q = s.mate(m.target)
  if (!q || !present(q)) {
    m.hp = 0
    return
  }
  const b = q.body
  m.yaw = Math.atan2(m.x - b.x, m.z - b.z)
  // The figure reaches for the person who met its eyes. Keep a brief
  // rescue window even if the player was standing right next to it.
  if (m.state === 'wind') {
    if (m.t > spec.wind) set(m, 'rush')
    return
  }
  const k = Math.min(1, dt / Math.max(dt, 0.38 - m.t))
  m.x += (b.x - m.x) * k
  m.z += (b.z - m.z) * k
  m.y += (b.y - m.y) * k
  if (flat(m, b) > spec.range && m.t < 0.38) return
  const to = deepestLanding(s, q)
  m.hp = 0
  if (!to) return
  Object.assign(b, to, { vx: 0, vy: 0, vz: 0, ground: true })
  q.hold = ''
  q.held_t = 0
  q.spent = true
  s.event('banish', to, { id: q.id })
  s.hurt(q, spec.damage, m, 'shade')
}

function apparition(s: Sim, c: Mate) {
  const b = c.body
  const { ground } = s.level
  // Prefer a clear view near the edge of the player's vision. For narrow
  // corridors try the other directions too. Never spawn on top of a player.
  for (let i = 0; i < 32; i++) {
    const a = b.yaw + (i % 2 ? -1 : 1) * (0.22 + s.random() * (i < 10 ? 0.5 : 2.9))
    const d = 3.5 + s.random() * 7
    const x = b.x - Math.sin(a) * d,
      z = b.z - Math.cos(a) * d
    const n = roomAt(s.level, x, z)
    if (n < 0) continue
    const y = ground.elevation(x, z)
    if (Math.abs(y - b.y) > 1.6 || ground.chasmAt(x, z, 0.5) || ground.hit(x, y, z, 0.45, 2.7)) continue
    if (!ground.sees(eyes(c), { x, y: y + gazeHeight, z }) || s.crew.some((o) => flat(o.body, { x, z }) < 3))
      continue
    const m = s.addMob('shade', { x, y, z })
    if (!m) return false
    m.target = c.id
    m.yaw = Math.atan2(x - b.x, z - b.z)
    return true
  }
  return false
}

// ---- Skinwalker ---- Checks caches and walks with a crew member until it can ambush them.
export function skinner(s: Sim, m: Beast, dt: number, k: Kit, target: Mate | undefined, visible: boolean) {
  const g = s.level.ground,
    room = s.level.rooms[roomAt(s.level, m.x, m.z)],
    lift = (to: number, rate = 7) => {
      m.y += Math.max(-rate * dt, Math.min(rate * dt, to - m.y))
    }
  if (m.state === 'pose') {
    m.y = g.stride(m.x, m.z, m.y + 0.6, 0.3)
    const near = s.crew.filter(k.prey).sort((a, b) => flat(a.body, m) - flat(b.body, m))[0],
      d = near ? flat(near.body, m) : 99,
      face = { x: m.x, y: m.y + 1.4, z: m.z },
      seen = !!near && d < 17 && g.sees(eyes(near), face)
    const copy = s.mate(m.copy ?? '')
    if (!copy || copy.body.lock >= Lock.down) return shed(s, m)
    if (near && seen && d < 2.65 && (d < 1.3 || m.t > 3)) return shed(s, m, near)
    // A bot stays with its leader. Players check nearby containers and move on.
    // Pick actual reachable destinations instead of staring at the nearest target.
    m.wait = (m.wait ?? 0) - dt
    if (m.goal && flat(m, m.goal) < 1.25) {
      m.goal = undefined
      m.way = undefined
      m.wait = 0.9 + s.random() * 1.3
    }
    if (m.wait <= 0) {
      const n = roomAt(s.level, m.x, m.z)
      const caches = s.level.caches.filter((c, i) => c.room === n && !s.searched[i] && flat(c, m) > 2)
      const rooms = (s.level.links.get(n) ?? []).filter(
        (i) => i && s.nav.distance(m, s.level.rooms[i], s.time) < 26,
      )
      if (near && d < 24 && (copy.bot || d > 12 || s.random() < 0.4)) {
        m.goal = { ...near.body }
      } else if (caches.length) {
        m.goal = frontOf(caches[Math.floor(s.random() * caches.length)])
      } else if (rooms.length) {
        m.goal = roomPoint(s.level, rooms[Math.floor(s.random() * rooms.length)], s.random)
      }
      m.wait = copy.bot ? 1.75 : 3.4
      m.think = 0
    }
    k.go(m.goal ? heroes[copy.body.hero].walk * (copy.bot ? 0.94 : 1) : 0)
    if (!m.goal && near && seen) k.turn(near.body.x, near.body.z, 2.8)
    if (m.t > 75 && !seen) set(m, 'climb')
    return
  }
  if (m.state === 'roar') {
    k.go(0)
    if (target) k.turn(target.body.x, target.body.z, 8)
    if (m.t > 0.85) set(m, 'climb')
    return
  }
  const base = g.elevation(m.x, m.z),
    top = (room?.y ?? base) + (room?.tall ?? 3.8) - 0.45,
    edge = room ? Math.max(Math.abs(m.x - room.x), Math.abs(m.z - room.z)) > 4.6 : true
  if (m.state === 'climb') {
    // Doorways are lower than the ceiling.
    lift(edge ? base + 1.5 : top, 6)
    if (!target) {
      k.go(2.6)
      if (!m.goal || flat(m, m.goal) < 1.2 || m.t > 9) {
        const n = roomAt(s.level, m.x, m.z),
          next = (s.level.links.get(n) ?? []).filter((o) => o)
        m.goal = next.length
          ? roomPoint(s.level, next[Math.floor(s.random() * next.length)], s.random)
          : { ...m.home }
        m.t = 0
      }
      return
    }
    const d = flat(target.body, m)
    k.go(d < 1 ? 0 : mobs.skinner.speed)
    if (d < 1.5 && visible && m.t > 0.8) {
      if (m.y > target.body.y + 1.6) {
        set(m, 'wind')
        s.event('dustfall', { x: m.x, y: m.y, z: m.z }, { id: target.id })
      } else set(m, 'chase')
    }
    return
  }
  if (m.state === 'wind' && m.y > g.stride(m.x, m.z, base + 0.8, 0.3) + 1.4) {
    // Hangs overhead for a moment. Dust falls where it lands.
    k.go(0)
    if (m.t > 0.65) set(m, 'drop')
    return
  }
  if (m.state === 'drop') {
    lift(g.stride(m.x, m.z, m.y, 0.3), 14)
    if (m.y > g.stride(m.x, m.z, m.y + 0.2, 0.3) + 0.05) return
    const hit = s.crew.filter((q) => k.prey(q) && flat(q.body, m) < 1.9 && Math.abs(q.body.y - m.y) < 2)
    for (const q of hit) {
      s.hurt(q, mobs.skinner.damage, { ...m, y: m.y + 2 }, 'skinner', 5)
      scare(s, q, m)
    }
    s.event('slam', m)
    return set(m, 'rest')
  }
  lift(g.stride(m.x, m.z, m.y + 0.6, 0.3), 9)
  if (m.state === 'rest') {
    k.go(0)
    if (m.t > mobs.skinner.rest) {
      m.floor = 5
      set(m, 'chase')
    }
    return
  }
  if (m.state === 'wind') {
    k.go(0)
    if (target) k.turn(target.body.x, target.body.z, 6)
    if (m.t > mobs.skinner.wind) {
      k.strike(undefined, 5)
      set(m, 'rest')
    }
    return
  }
  m.floor = (m.floor ?? 0) - dt
  if (!target || m.floor < 0) return set(m, 'climb')
  if (m.state !== 'chase') set(m, 'chase')
  if (flat(target.body, m) < mobs.skinner.range && visible && Math.abs(target.body.y - m.y) < 1.6)
    return set(m, 'wind')
  k.go(mobs.skinner.speed)
}
export function shed(s: Sim, m: Beast, by?: Mate) {
  if (m.state !== 'pose') return
  set(m, 'roar')
  m.goal = undefined
  m.seen = s.time
  if (by) m.target = by.id
  s.event('shed', m, { b: m.skin })
  if (by && flat(by.body, m) < 9) scare(s, by, m)
}

// ---- Lampmoth ---- Circles in the night sky and dives at whoever carries a light.
export function moth(s: Sim, m: Beast, dt: number) {
  const g = s.level.ground
  let q = s.mate(m.target)
  const good = (c: Mate) =>
    c.light &&
    c.body.lock < Lock.down &&
    !isInside(c.body.x) &&
    !s.aboard(c.body) &&
    Math.hypot(c.body.x, c.body.z - 6) > 9
  if (q && good(q)) m.seen = s.time
  else if (
    s.time - m.seen > 1.4 ||
    !q ||
    q.body.lock >= Lock.down ||
    s.aboard(q.body) ||
    isInside(q.body.x)
  ) {
    q = s.crew
      .filter((c) => good(c) && flat(c.body, m) < mobs.moth.sight)
      .sort((a, b) => flat(a.body, m) - flat(b.body, m))[0]
    if (m.target && !q) s.event('lost', m)
    m.target = q?.id ?? ''
    if (q) m.seen = s.time
    if (!q && m.state !== 'idle') set(m, 'idle')
  }
  const steer = (x: number, y: number, z: number, speed: number, k = 2.2) => {
    const l = Math.hypot(x - m.x, y - m.y, z - m.z) || 1,
      e = Math.min(1, dt * k)
    m.vx += (((x - m.x) / l) * speed - m.vx) * e
    m.vy += (((y - m.y) / l) * speed - m.vy) * e
    m.vz += (((z - m.z) / l) * speed - m.vz) * e
    m.x += m.vx * dt
    m.y = Math.max(g.height(m.x, m.z) + 0.5, m.y + m.vy * dt)
    m.z += m.vz * dt
    m.yaw = Math.atan2(-m.vx, -m.vz)
  }
  const speed = mobs.moth.speed * (m.slow > 0 ? 0.5 : 1)
  if (m.state === 'swoop') {
    const to = m.goal!
    steer(to.x, to.y, to.z, speed * 1.7, 6)
    const hit = s.crew.find(
      (c) =>
        c.body.lock < Lock.down &&
        !s.aboard(c.body) &&
        flat(c.body, m) < 1.7 &&
        m.y - c.body.y < heightOf(c.body) + 0.7,
    )
    if (hit) {
      s.hurt(hit, mobs.moth.damage, m, 'moth', 7)
      s.event('swing', m, { b: mobIds.indexOf('moth'), a: 1 })
    }
    if (hit || m.t > 1.7 || Math.hypot(to.x - m.x, to.y - m.y, to.z - m.z) < 1) set(m, 'rest')
    return
  }
  if (m.state === 'wind') {
    if (!q || !good(q)) return set(m, 'idle')
    steer(q.body.x - m.vx, q.body.y + 7.5, q.body.z - m.vz, 2.5)
    m.yaw = Math.atan2(-(q.body.x - m.x), -(q.body.z - m.z))
    if (m.t > mobs.moth.wind) {
      m.goal = { x: q.body.x + q.body.vx * 0.35, y: q.body.y + 0.9, z: q.body.z + q.body.vz * 0.35 }
      set(m, 'swoop')
      s.event('screech', m, { id: q.id })
    }
    return
  }
  const c = q?.body ?? m.home,
    a = s.time * (q ? 0.9 : 0.45) + m.id,
    r = q ? 9 : 13
  steer(
    c.x + Math.cos(a) * r,
    g.height(c.x, c.z) + (q ? 7 : 10) + Math.sin(a * 1.7) * 1.4,
    c.z + Math.sin(a) * r,
    speed * 0.8,
  )
  if (q) {
    if (m.state === 'rest') {
      if (m.t > mobs.moth.rest + 1.6) set(m, 'chase')
    } else if (m.state !== 'chase') set(m, 'chase')
    else if (m.t > 2.4 + (m.id % 4) * 0.5 && flat(q.body, m) < 14) set(m, 'wind')
  }
}

// ---- Giants ----
export type Giant = {
  id: number
  x: number
  z: number
  yaw: number
  feet: { x: number; y: number; z: number; fx: number; fz: number; tx: number; tz: number }[] // now, from, to
  leg: number // foot in the air
  u: number // progress of the step
  gaze: { x: number; z: number }
  goal: P
  target: string
  spot: number // seconds the gaze has rested on somebody
  lost: number
  mood: 'roam' | 'hunt' | 'vanish' | 'stare' | 'return' | 'loom' | 'idle' | 'reach' | 'lift'
  passive: boolean
  pause: number
  grip: number
  bend: number
  handY: number
  watchAt: number
  elapsed: number
  opacity: number
  t: number
}
const shipSafe = 17
export function newGiant(s: Sim, id: number, a: number): Giant {
  const R = s.level.ground.limit + 34,
    x = Math.cos(a) * R,
    z = Math.sin(a) * R,
    foot = (k: number) => ({ x: x + k * 3, y: 0, z, fx: x + k * 3, fz: z, tx: x + k * 3, tz: z })
  return {
    id,
    x,
    z,
    yaw: Math.atan2(x, z),
    feet: [foot(-1), foot(1)],
    leg: 0,
    u: 0,
    gaze: { x: x * 0.7, z: z * 0.7 },
    goal: { x, z },
    target: '',
    spot: 0,
    lost: 0,
    mood: 'roam',
    watchAt: -100,
    passive: s.random() < 0.18,
    pause: 0,
    grip: 0,
    bend: 0,
    handY: 0,
    elapsed: 0,
    opacity: 1,
    t: a * 3,
  }
}
const sheltered = (s: Sim, q: Mate) =>
  q.body.lock >= Lock.down || isInside(q.body.x) || s.aboard(q.body) || Math.hypot(q.body.x, q.body.z - 2) < 8
const hidden = (s: Sim, m: Giant, q: Mate) =>
  sheltered(s, q) ||
  !s.level.ground.sees(
    { x: m.x, y: s.level.ground.height(m.x, m.z) + giant.height * 0.86, z: m.z },
    { x: q.body.x, y: q.body.y + heightOf(q.body) * 0.7, z: q.body.z },
  )

// Move only in total darkness. Both feet need a clear landing outside the ramp
// and well away from every crewmate. An occupied clearing cancels that approach.
function appear(s: Sim, m: Giant, q: Mate, close: boolean) {
  const g = s.level.ground,
    b = q.body
  for (const offset of [0.22, -0.3, 0.52, -0.65, 0.94, -1.2, 1.7, -1.9, 2.4, Math.PI]) {
    const a = b.yaw + offset * (m.id % 2 ? 1 : -1),
      r = close ? 14.5 : 34,
      x = b.x - Math.sin(a) * r,
      z = b.z - Math.cos(a) * r,
      y = g.height(x, z)
    if (
      Math.hypot(x, z) > g.limit - 4 ||
      Math.hypot(x, z - 3) < shipSafe + 3 ||
      !g.sees(eyes(q), { x, y: y + (close ? 9 : 17), z }) ||
      s.giants.some((o) => o !== m && flat(o, { x, z }) < 10)
    )
      continue
    const feet = [-2.6, 2.6].map((side) => ({ x: x - Math.cos(a) * side, z: z + Math.sin(a) * side }))
    if (
      feet.some(
        (p) =>
          g.hit(p.x, g.height(p.x, p.z), p.z, 1.2, 6) || s.crew.some((c) => flat(c.body, p) < giant.foot + 3),
      )
    )
      continue
    m.x = x
    m.z = z
    m.yaw = a + Math.PI
    m.feet.forEach((foot, i) => {
      const { x, z } = feet[i]
      Object.assign(foot, { x, y: 0, z, fx: x, fz: z, tx: x, tz: z })
    })
    m.goal = { x: b.x, z: b.z }
    return true
  }
  return false
}

// Only one walker stalks at a time. No footsteps or damage during this
// sequence. The normal step warning still precedes the first possible hit.
function stalk(s: Sim, m: Giant, dt: number) {
  if (m.mood === 'hunt') return false
  if (m.mood === 'roam') {
    if (m.u || s.giants.some((o) => s.time - o.watchAt < 43)) return false
    const q = s.humans
      .filter((c) => !sheltered(s, c) && Math.hypot(c.body.x, c.body.z - 3) > 16)
      .sort((a, b) => b.dread - a.dread)[0]
    if (!q) return false
    m.target = q.id
    m.watchAt = s.time
    m.mood = 'vanish'
    m.spot = m.elapsed = 0
  }
  const q = s.mate(m.target)
  m.elapsed += dt
  if (!q || sheltered(s, q) || ((m.mood === 'stare' || m.mood === 'return') && hidden(s, m, q))) {
    m.target = ''
    m.opacity = Math.min(1, m.opacity + dt)
    if (m.opacity === 1) {
      m.mood = 'roam'
      m.target = ''
      m.goal = { x: m.x, z: m.z }
    }
    return true
  }
  m.gaze = { x: q.body.x, z: q.body.z }
  if (m.mood === 'vanish' || m.mood === 'return') {
    const close = m.mood === 'return',
      fade = close ? 2.6 : 1.7
    m.opacity = Math.max(0, 1 - m.elapsed / fade)
    if (m.elapsed > fade + (close ? 1.6 : 0.65)) {
      const moved = appear(s, m, q, close)
      m.mood = close ? 'loom' : 'stare'
      m.elapsed = 0
      if (!moved) m.target = ''
    }
  } else {
    const close = m.mood === 'loom'
    m.opacity = Math.min(1, m.elapsed / (close ? 0.95 : 1.6))
    if (m.elapsed > (close ? 3.6 : 5)) {
      m.elapsed = 0
      if (!close) m.mood = 'return'
      else if (!hidden(s, m, q) && flat(m, q.body) < 22) {
        decide(s, m, q)
      } else {
        m.mood = 'roam'
        m.target = ''
        m.goal = { x: m.x, z: m.z }
      }
    }
  }
  return true
}
// After it sees someone a walker can stop for a long look, walk away, or close the distance.
function waitGiant(s: Sim, m: Giant) {
  m.mood = 'idle'
  m.goal = { x: m.x, z: m.z }
  m.elapsed = m.spot = m.lost = m.grip = m.bend = 0
  m.pause = 3 + 9 * s.random()
  m.target = ''
}

function decide(s: Sim, m: Giant, q: Mate) {
  if (!m.passive && s.random() < 0.7) {
    m.mood = 'hunt'
    m.target = q.id
    m.lost = 0
    m.goal = { x: q.body.x, z: q.body.z }
  } else waitGiant(s, m)
}

const ease = (n: number) => {
  const u = Math.max(0, Math.min(1, n))
  return u * u * (3 - 2 * u)
}

// The hand commits to a spot on the ground. A sprint, cover or a shield saves the target.
function grasp(s: Sim, m: Giant, dt: number) {
  const q = s.mate(m.target)
  if (!q) return waitGiant(s, m)
  const b = q.body
  m.elapsed += dt
  if (m.mood === 'reach') {
    m.grip = ease(m.elapsed / 1.05)
    m.bend = m.grip * 0.56
    if (m.elapsed < 1.1) return
    if (
      hidden(s, m, q) ||
      b.lock !== Lock.free ||
      flat(m.goal, b) > 5.55 ||
      flat(m, b) > 15 ||
      b.y - s.level.ground.height(b.x, b.z) > 3.5 ||
      s.zones.some((z) => z.kind === 'dome' && flat(z, b) < z.r && Math.abs(z.y - b.y) < 4)
    )
      return waitGiant(s, m)
    m.mood = 'lift'
    m.elapsed = 0
    m.goal = { x: b.x, z: b.z }
    m.handY = b.y + 0.86
    q.held = -m.id
    Object.assign(b, { lock: Lock.held, ground: false, vx: 0, vy: 0, vz: 0, run: false })
    s.event('grip', b, { id: q.id })
  }
  if (q.held !== -m.id || b.lock !== Lock.held) return waitGiant(s, m)
  const g = s.level.ground,
    floor = g.height(m.goal.x, m.goal.z),
    base = Math.min(...m.feet.map((f) => g.height(f.x, f.z))),
    u = ease(m.elapsed / 2.35),
    carry = ease(m.elapsed / 1.15),
    distance = 9.8 - 4.1 * ease((m.elapsed - 1.58) / 1.07)
  m.bend = 0.56 * (1 - u)
  b.x = m.goal.x + (m.x - Math.sin(m.yaw) * distance - m.goal.x) * carry
  b.z = m.goal.z + (m.z - Math.cos(m.yaw) * distance - m.goal.z) * carry
  b.y = floor + (base + 17.1 - floor) * u
  m.gaze = { x: b.x, z: b.z }
  m.handY = b.y + 0.86
  if (m.elapsed < 2.65) return
  // Leave the body and equipment where the hand closed, within reach of the crew.
  s.event('wound', b, { id: q.id })
  Object.assign(b, m.goal, { y: floor })
  q.held = 0
  s.die(q, 'swallowed')
  waitGiant(s, m)
}
export function stepGiant(s: Sim, m: Giant, dt: number) {
  const g = s.level.ground,
    out = s.night,
    R = g.limit
  m.t += dt
  if (m.mood === 'reach' || m.mood === 'lift') return grasp(s, m, dt)
  if (m.mood === 'idle') {
    if ((m.pause -= dt) > 0) return
    m.mood = 'roam'
  } else if (out && !m.u && m.mood === 'roam' && flat(m, m.goal) >= 9 && s.random() < 0.13) {
    return waitGiant(s, m)
  }
  if (out && stalk(s, m, dt)) return
  let q = s.mate(m.target)
  // The gaze.
  if (m.mood === 'hunt') {
    if (!q || hidden(s, m, q) || flat(m, q.body) > 42) {
      if ((m.lost += dt) > giant.forget) {
        m.mood = 'roam'
        m.target = ''
        m.spot = 0
        s.event('giantlost', { x: m.x, y: giant.height, z: m.z })
      }
    } else {
      m.lost = 0
      m.goal = { x: q.body.x, z: q.body.z }
      if (!m.u && flat(m, q.body) < 9.45 && !m.passive) {
        m.mood = 'reach'
        m.elapsed = 0
        m.yaw = Math.atan2(m.x - q.body.x, m.z - q.body.z)
        m.gaze = { ...m.goal }
        m.handY = q.body.y + 0.86
        return
      }
      const e = Math.min(1, dt * 2.6)
      m.gaze.x += (q.body.x - m.gaze.x) * e
      m.gaze.z += (q.body.z - m.gaze.z) * e
    }
  } else {
    // A slow figure over the ground ahead.
    const a = Math.sin(m.t * 0.42) * 1.05,
      r = 19 + Math.sin(m.t * 0.67) * 9,
      gx = m.x - Math.sin(m.yaw + a) * r,
      gz = m.z - Math.cos(m.yaw + a) * r,
      e = Math.min(1, dt * 1.6)
    m.gaze.x += (gx - m.gaze.x) * e
    m.gaze.z += (gz - m.gaze.z) * e
    q = out
      ? s.crew
          .filter((c) => !hidden(s, m, c) && flat(c.body, m.gaze) < giant.gaze + (c.body.run ? 1.5 : 0))
          .sort((a, b) => flat(a.body, m.gaze) - flat(b.body, m.gaze))[0]
      : undefined
    if (q) {
      m.spot += dt * (q.body.crouch && Math.hypot(q.body.vx, q.body.vz) < 0.5 ? 0.35 : 1)
      if (m.spot > giant.spot && !m.u) {
        decide(s, m, q)
        return
      }
    } else m.spot = Math.max(0, m.spot - dt * 0.6)
    if (flat(m, m.goal) < 9 || m.t % 30 < dt) {
      // Outside the rim before nightfall, across the field after.
      const a = Math.atan2(m.z, m.x) + (0.5 + s.random() * 0.9) * (m.id % 2 ? 1 : -1),
        d = out ? 26 + s.random() * (R - 34) : R + 34
      m.goal = { x: Math.cos(a) * d, z: Math.sin(a) * d }
    }
  }
  const want = Math.atan2(-(m.goal.x - m.x), -(m.goal.z - m.z)),
    off = Math.atan2(Math.sin(want - m.yaw), Math.cos(want - m.yaw))
  m.yaw += Math.max(-0.5 * dt, Math.min(0.5 * dt, off))
  // Gait: one foot swings while the body leans over the other.
  const f = m.feet[m.leg],
    pace = m.mood === 'hunt' ? 2.45 : 1
  if (!m.u) {
    f.fx = f.x
    f.fz = f.z
    const reach = Math.abs(off) > 1.2 ? giant.stride * 0.35 : giant.stride,
      side = m.leg ? 1 : -1,
      plan = (r: number, turn: number) => ({
        x: m.x - Math.sin(m.yaw + turn) * r + Math.cos(m.yaw) * side * 2.6,
        z: m.z - Math.cos(m.yaw + turn) * r - Math.sin(m.yaw) * side * 2.6,
      })
    let p = plan(reach, 0)
    // Never on the ship or its ramp.
    for (const turn of [0.7, -0.7, 1.4, -1.4, 2.4])
      if (Math.hypot(p.x, p.z - 3) < shipSafe) p = plan(reach, turn)
    if (Math.hypot(p.x, p.z - 3) < shipSafe) p = { x: f.x, z: f.z }
    f.tx = p.x
    f.tz = p.z
    if (Math.hypot(p.x, p.z) < R + 3)
      s.event('foot', { x: p.x, y: g.height(p.x, p.z), z: p.z }, { a: giant.foot, b: giant.step / pace })
  }
  m.u = Math.min(1, m.u + (dt * pace) / giant.step)
  const e = m.u * m.u * (3 - 2 * m.u)
  f.x = f.fx + (f.tx - f.fx) * e
  f.z = f.fz + (f.tz - f.fz) * e
  f.y = Math.sin(m.u * Math.PI) ** 0.8 * 4.6
  const o = m.feet[1 - m.leg]
  m.x += ((f.x + o.x) / 2 - m.x) * Math.min(1, dt * 1.7)
  m.z += ((f.z + o.z) / 2 - m.z) * Math.min(1, dt * 1.7)
  if (m.u < 1) return
  f.y = 0
  m.u = 0
  m.leg = 1 - m.leg
  const at = { x: f.x, y: g.height(f.x, f.z), z: f.z }
  if (Math.hypot(f.x, f.z) < R + 3) {
    s.event('stomp', at, { a: m.mood === 'hunt' ? 1 : 0 })
    s.noise(at, m.mood === 'hunt' ? 10 : 4)
  }
  if (m.passive) return
  for (const c of s.crew)
    if (
      !isInside(c.body.x) &&
      !s.aboard(c.body) &&
      c.id !== m.target &&
      c.held >= 0 &&
      c.body.lock < Lock.dead &&
      flat(c.body, at) < giant.foot &&
      c.body.y - at.y < 3
    )
      s.hurt(c, giant.damage, { ...at, y: at.y - 1 }, 'giant', 11)
  // Creatures under the foot are not spared either.
  for (const b of s.mobs)
    if (!isInside(b.x) && b.state !== 'dig' && flat(b, at) < giant.foot && b.y - at.y < 3)
      s.damage(b, 160, undefined)
}

// A shared apparition. It never enters the monster list, navigation, combat or sound systems.
export class Watcher {
  private wait = -1
  private time = 0
  private fading = false
  at?: V & { yaw: number; opacity: number }
  tick(s: Sim, dt: number) {
    const players = s.humans.filter((q) => !sheltered(s, q))
    if (!this.at) {
      if (!players.length) return
      if (this.wait < 0) this.wait = 5 + s.random() * 23
      this.wait = Math.max(0, this.wait - dt)
      if (this.wait) return
      const q = players[Math.floor(s.random() * players.length)],
        g = s.level.ground
      this.wait = 6
      const side = s.random() < 0.5 ? -1 : 1
      for (let i = 0; i < 10; i++) {
        const a = q.body.yaw + side * (i % 2 ? -1 : 1) * (0.18 + s.random() * 0.6),
          d = (s.night ? 16 : 20) + 8 * s.random(),
          x = q.body.x - Math.sin(a) * d,
          z = q.body.z - Math.cos(a) * d,
          y = g.height(x, z)
        if (
          Math.hypot(x, z) > g.limit - 3 ||
          Math.hypot(x, z - 3) < 14 ||
          g.pool(x, z) ||
          g.hit(x, y, z, 0.45, 2.4) ||
          s.crew.some((c) => flat(c.body, { x, z }) < 12) ||
          !g.sees(eyes(q), { x, y: y + 1.9, z })
        )
          continue
        this.at = { x, y, z, yaw: a + Math.PI, opacity: 0 }
        this.time = 0
        this.fading = false
        break
      }
    }
    const p = this.at
    if (!p) return
    this.time += dt
    const q = players.sort((a, b) => flat(a.body, p) - flat(b.body, p))[0]
    if (
      !q ||
      flat(q.body, p) > 42 ||
      this.time > 38 ||
      s.crew.some((c) => c.body.lock < Lock.down && flat(c.body, p) < 11)
    )
      this.fading = true
    if (q) p.yaw = Math.atan2(p.x - q.body.x, p.z - q.body.z)
    p.opacity = this.fading ? Math.max(0, p.opacity - dt / 2.2) : Math.min(1, p.opacity + dt / 1.6)
    if (!p.opacity) {
      this.at = undefined
      this.wait = 53 + 60 * s.random()
    }
  }
}

// ---- Dread and scares ----
export function dread(s: Sim, c: Mate, dt: number) {
  const b = c.body,
    ground = s.phase === 'ground' && place(s.at)?.kind === 'danger'
  let want = 0
  if (ground && !s.aboard(b) && b.lock < Lock.dead) {
    const inside = isInside(b.x),
      near = s.crew.some(
        (o) => o !== c && o.body.lock < Lock.down && isInside(o.body.x) === inside && flat(o.body, b) < 6,
      )
    want = inside ? 0.12 + 0.06 * ((s.level.rooms[s.roomOf(b)]?.level ?? 1) - 1) : s.night ? 0.3 : 0
    if (inside && s.glow(roomAt(s.level, b.x, b.z)) < 0.4) want += c.light ? 0.22 : 0.38
    if (inside && !s.power) want += 0.12
    if (alone(s, c)) want += 0.24
    if (near) want -= 0.14
    for (const m of s.mobs) {
      if (isInside(m.x) !== inside) continue
      const d = flat(m, b)
      if (m.kind !== 'shade' && d < 11 && m.target === c.id && m.state !== 'pose') want += 0.12
    }
    for (const m of s.giants) if (m.target === c.id) want += 0.4
  }
  want = Math.max(0, Math.min(1, want))
  c.dread += Math.max(-0.11 * dt, Math.min(0.055 * dt, want - c.dread))
}
// A jumpscare needs something real next to the player and a long pause since the last one.
export function scare(s: Sim, c: Mate, m: { kind: Beast['kind'] } & V, sure = false) {
  if (c.bot || s.time - c.scared < (sure ? 25 : 70) || s.time - s.lastScare < 12) return false
  c.scared = s.lastScare = s.time
  c.dread = Math.min(1, c.dread + 0.25)
  s.event('scare', { x: m.x, y: m.y + 1.3, z: m.z }, { id: c.id, b: mobIds.indexOf(m.kind) })
  return true
}
// Decides which horrors walk tonight. Called about once a second.
export function haunt(s: Sim, p: { tier: number }, dt: number) {
  const inside = s.crew.filter((c) => isInside(c.body.x) && c.body.lock < Lock.down),
    count = (k: Beast['kind']) => s.mobs.filter((m) => m.kind === k).length
  // Descending buys better loot at the cost of a shorter respite between hunts.
  if (inside.length) {
    const floor = Math.max(...inside.map((c) => s.level.rooms[s.roomOf(c.body)]?.level ?? 1))
    s.visitT += dt * (1 + (floor - 1) * 0.22)
  }
  // The building answers now and then. Nobody is there when you go and look.
  if (inside.length && s.visitT > s.signAt) {
    const c = inside[Math.floor(s.random() * inside.length)],
      here = s.roomOf(c.body),
      deep = (s.level.rooms[here]?.level ?? 1) - 1,
      near = (s.level.links.get(here) ?? [])
        .flatMap((n) => s.level.links.get(n) ?? [])
        .filter((n) => n !== here && n > 0)
    s.signAt = s.visitT + (26 + s.random() * 30) / (1 + deep * 0.3)
    if (near.length) {
      const n = near[Math.floor(s.random() * near.length)],
        q = s.level.rooms[n],
        roll = s.random()
      if (roll < 0.16 + deep * 0.06 && s.power && !s.broken.has(n) && q.light !== 'off') {
        s.broken.add(n)
        s.event('lampout', { x: q.x, y: q.y + q.tall - 0.5, z: q.z })
      } else s.event('sign', { x: q.x, y: q.y + 1.4, z: q.z }, { a: Math.floor(s.random() * 4) })
    }
  }
  // The Gloam finds the crew after a while.
  if (s.visitT > s.gloamAt && inside.length && !count('shade')) {
    const candidates = inside
      .filter((c) => c.body.lock === Lock.free)
      .sort((a, b) => Number(a.bot) - Number(b.bot) || b.dread - a.dread)
    s.gloamAt = s.visitT + (candidates.some((c) => apparition(s, c)) ? 80 : 3)
  }
  // A Skinwalker needs somebody alone and a crewmate who is elsewhere.
  if (s.visitT > s.skinAt && !count('skinner')) {
    const lone =
      inside.filter((c) => !c.bot || s.humans.length < 2).find((c) => alone(s, c, 13)) ??
      (s.visitT > s.skinAt + 45 ? inside.find((c) => !c.bot) : undefined)
    if (lone) {
      const here = roomAt(s.level, lone.body.x, lone.body.z),
        far = s.crew.filter((c) => c !== lone && c.body.lock < Lock.down && flat(c.body, lone.body) > 8),
        humans = far.filter((c) => !c.bot),
        candidates = humans.length ? humans : far,
        look0 = candidates[Math.floor(s.random() * candidates.length)],
        rooms = (s.level.links.get(here) ?? [])
          .flatMap((n) => [n, ...(s.level.links.get(n) ?? [])])
          .filter((n) => n && n !== here)
      if (look0 && rooms.length) {
        for (let i = 0; i < 6; i++) {
          const at = roomPoint(s.level, rooms[Math.floor(s.random() * rooms.length)], s.random)
          if (
            s.crew.some(
              (c) =>
                flat(c.body, at) < 7 ||
                (flat(c.body, at) < 26 && s.level.ground.sees(eyes(c), { ...at, y: at.y + 1.4 })),
            )
          )
            continue
          const m = s.addMob('skinner', at)
          if (m) {
            m.state = 'pose'
            m.copy = look0.id
            m.skin = heroIds.indexOf(look0.body.hero) + 1
            m.yaw = s.random() * 6.28
          }
          s.skinAt = s.visitT + 110 / s.danger
          break
        }
      }
    }
  }
  if (
    s.night &&
    count('moth') < 1 + Math.min(2, p.tier) &&
    s.crew.some((c) => !isInside(c.body.x) && c.body.lock < Lock.down) &&
    s.random() < 0.12 * dt
  ) {
    const a = s.random() * 6.28,
      r = s.level.ground.limit * 0.8,
      m = s.addMob('moth', { x: Math.cos(a) * r, y: 14, z: Math.sin(a) * r })
    if (m) m.home = { x: Math.cos(a) * r * 0.5, y: 0, z: Math.sin(a) * r * 0.5 }
  }
}
export const giantsFor = (tier: number, danger: number) =>
  Math.min(3, (tier > 1 ? 2 : 1) + (danger > 1.2 ? 1 : 0))
