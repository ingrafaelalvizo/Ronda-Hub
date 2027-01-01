// AI crewmates. They follow the nearest player, fight, revive, collect small loot and get back to the ship.
import {
  foes,
  giant,
  guns,
  heroes,
  improvised,
  resistsClubs,
  items,
  mobs,
  rules,
  weapons,
  maxHp,
  spareMax,
  type WeaponId,
} from './data'
import { chasmHalf, deck, frontOf, isInside, type V } from './ground'
import { forward, type Ship } from './space'
import { inward } from './raid'
import { bit, dry, eyeOf, look, Lock, type Input } from './walk'
import type { Mate, Sim } from './sim'

export type Gesture = 'wave' | 'salute' | 'talk' | 'listen' | 'dance' | 'work' | 'stretch' | 'watch'
export type Brain = {
  gesture?: Gesture
  line?: string
  seed: number
  stuck: number
  think: number
  way?: V
  key?: string
  lost?: number
  tap?: number
  strafe?: number
  x?: number
  z?: number
  dig?: number // cache it is walking to
  gun?: WeaponId // empty gun it put away
  errand?: V // somewhere to be instead of next to the player
  leap?: number // committed x direction until clear of a shaft
}
const flat = (a: V, b: V) => Math.hypot(a.x - b.x, a.z - b.z)
const banter = [
  ['Anyone seen my lucky wrench?', 'Check the freezer. Again.'],
  ['Think the Guild takes IOUs?', 'Only if they can sell them.'],
  ['Did the cargo just sneeze?', 'Nobody open that crate.'],
  ['What’s that hum?', 'Me. I know the whole song.'],
  ['Next port, noodles?', 'Double for me.'],
  ['Who left boots on the helm?', 'Those are my co-pilots.'],
  ['I saw a light out there.', 'Shooting star. Make a wish.'],
  ['Got a plan for the next run?', 'Stick together. No heroics.'],
]
function downtime(
  s: Sim,
  c: Mate,
  out: Input,
  go: (p: V, stop: number) => boolean,
  face: (p: V, rate: number) => number,
) {
  const b = c.body,
    m = c.brain!
  const crew = s.crew.filter((q) => q.bot && !q.body.lock && s.aboard(q.body))
  const round = Math.floor(s.time / 15),
    elapsed = s.time % 15
  const slot = (crew.indexOf(c) + round) % crew.length
  const pair = crew.length >= 2 && slot < 2 && round % 3 !== 2 && !s.music
  const dance = s.music && (slot < 2 || (slot + round) % 3 === 0)
  const [x, z, tx, tz, gesture] = s.plan.duties[(slot + round) % s.plan.duties.length]
  const beat = s.plan.dance[slot % 4]
  const spot = dance
    ? { x: beat.at[0], y: deck, z: beat.at[1] }
    : pair
      ? { x: s.plan.pairs[round % 2][slot][0], y: deck, z: s.plan.pairs[round % 2][slot][1] }
      : { x, y: deck, z }
  // Walk between jobs. Do not bunny-hop between the seats.
  if (!go(spot, 0.33)) {
    out.mz *= 0.51 + (m.seed % 3) * 0.055
    out.bits &= ~(bit.run | bit.jump)
    return out
  }
  if (dance) {
    face({ x: beat.face[0], y: b.y + eyeOf(b), z: beat.face[1] }, 2)
    m.gesture = 'dance'
  } else if (pair) {
    const other = crew[(crew.indexOf(c) + (slot ? -1 : 1) + crew.length) % crew.length].body
    const facing = face({ ...other, y: other.y + eyeOf(other) }, 3)
    if (flat(b, other) < 2.6 && facing < 0.45) {
      const speaking = elapsed > 4 + slot * 4 && elapsed < 7.6 + slot * 4
      m.gesture = speaking ? 'talk' : 'listen'
      if (speaking) m.line = banter[round % banter.length][slot]
    }
  } else {
    face({ x: tx, y: deck + (gesture === 'work' ? 1 : eyeOf(b)), z: tz }, 2)
    m.gesture = (elapsed + m.seed) % 8 < 5 ? gesture : 'watch'
  }
  return out
}
// Turret work: lead the target, lift the trigger when the barrels glow.
function gun(s: Sim, c: Mate, dt: number, out: Input): Input {
  const b = c.body,
    p = s.pirates,
    r = p.raid,
    ship: Ship = s.ship
  if (!r || r.warn) return out
  const m = s.plan.mounts[b.post],
    f = forward(ship)
  let best: { d: V; far: number; score: number } | undefined
  for (const q of r.foes) {
    if (q.state === 'warp') continue
    const thief = r.clamp?.foe === q.id,
      rel = inward(ship, { x: q.x - ship.x, y: q.y - ship.y, z: q.z - ship.z }),
      run = q.state === 'run' ? ship.speed : 0,
      v = thief
        ? { x: 0, y: 0, z: 0 }
        : inward(ship, {
            x: q.u.x * q.speed - f.x * run,
            y: q.u.y * q.speed - f.y * run,
            z: q.u.z * q.speed - f.z * run,
          }),
      far = Math.hypot(rel.x, rel.y, rel.z),
      t = far / guns.bolt,
      d = { x: rel.x + v.x * t - m.x, y: rel.y + v.y * t - m.y, z: rel.z + v.z * t - m.z },
      pitch = Math.atan2(d.y, Math.hypot(d.x, d.z))
    if (far > 330 || (b.post === 1 ? pitch < -0.32 : pitch > 0.32)) continue
    const score = far - (q.hold.length ? 260 : 0) - (thief ? 60 : 0) - (1 - q.hp / foes[q.kind].hp) * 40
    if (!best || score < best.score) best = { d, far, score }
  }
  if (!best) return out
  // An honest gunner is never perfect.
  const wob = 0.05 + best.far * 0.00008,
    want = Math.atan2(-best.d.x, -best.d.z) + Math.sin(s.time * 2.3 + b.post * 2) * wob,
    up = Math.atan2(best.d.y, Math.hypot(best.d.x, best.d.z)) + Math.cos(s.time * 1.9 + b.post) * wob,
    off = Math.atan2(Math.sin(want - b.yaw), Math.cos(want - b.yaw))
  out.yaw = b.yaw + Math.max(-2.4 * dt, Math.min(2.4 * dt, off))
  out.pitch = b.pitch + Math.max(-2 * dt, Math.min(2 * dt, up - b.pitch))
  if (
    (s.time + b.post * 0.7) % 1.7 < 0.95 &&
    Math.abs(off) + Math.abs(up - b.pitch) < 0.12 &&
    p.heat[b.post] < 0.85 &&
    !p.hot[b.post]
  )
    out.bits |= bit.fire
  return out
}
// A gun to reload at the bench: one it put away, or the empty one in hand.
function errandAtBench(s: Sim, c: Mate) {
  const b = c.body,
    id = c.brain!.gun ?? b.weapon,
    pack = weapons[id].pack
  if (!pack || !c.levels[id]) return
  const left = s.rounds(c, id)
  // The crew shares one purse, so an AI only spends what is left over.
  const buy = left < pack.cells * 1.5 && left < spareMax(id) && s.credits >= pack.price + 30
  return buy || (left > 0 && b.weapon !== id) ? { id, buy } : undefined
}
export function drive(s: Sim, c: Mate, dt: number): Input {
  const out = plan(s, c, dt),
    b = c.body,
    m = c.brain!,
    gap = s.level.ground.chasmAt(b.x, b.z, 0.6)
  if (!gap || b.lock !== Lock.free || b.ground) m.leap = undefined
  if (!gap || b.lock !== Lock.free) return out
  // Cross square to the lip even if a fight or a new destination turns the bot.
  const dx = gap.x - b.x,
    ahead = Math.cos(out.yaw) * out.mx - Math.sin(out.yaw) * out.mz
  if (b.ground && dx * ahead > 0.05) {
    if (b.slow || b.tired || b.stamina < 0.15) return { ...out, mx: 0, mz: 0, bits: 0 }
    if (Math.abs(dx) < chasmHalf + 0.1 && !b.jump) m.leap = Math.sign(dx)
  }
  if (!m.leap) return out
  return { mx: 0, mz: 1, yaw: (-m.leap * Math.PI) / 2, pitch: 0, bits: bit.run | (b.ground ? bit.jump : 0) }
}

function plan(s: Sim, c: Mate, dt: number): Input {
  const b = c.body,
    m = c.brain!,
    out: Input = { mx: 0, mz: 0, yaw: b.yaw, pitch: b.pitch * 0.9, bits: 0 }
  m.think -= dt
  m.gesture = undefined
  m.line = undefined
  // Real progress, because velocity stays high while pushing against a wall.
  const pace = Math.hypot(b.x - (m.x ?? b.x), b.z - (m.z ?? b.z)) / dt
  m.x = b.x
  m.z = b.z
  if (b.lock === Lock.held) return { ...out, bits: bit.fire }
  if (b.lock === Lock.seat && b.post) {
    if (s.phase === 'space' && s.raid) return gun(s, c, dt, out)
    s.stand(c)
    return out
  }
  if (b.lock) return out
  const face = (p: V, rate = 7) => {
    const want = Math.atan2(-(p.x - b.x), -(p.z - b.z)),
      off = Math.atan2(Math.sin(want - b.yaw), Math.cos(want - b.yaw))
    out.yaw = b.yaw + Math.max(-rate * dt, Math.min(rate * dt, off))
    const up = Math.atan2(p.y - (b.y + eyeOf(b)), Math.max(0.3, flat(p, b)))
    out.pitch = b.pitch + Math.max(-5 * dt, Math.min(5 * dt, up - b.pitch))
    return Math.abs(off) + Math.abs(up - b.pitch) * 0.5
  }
  const go = (p: V, stop: number, hurry = false) => {
    const d = flat(p, b)
    if (d < stop && Math.abs(p.y - b.y) < 1.6) {
      m.stuck = 0
      return true
    }
    const key = Math.round(p.x) + ',' + Math.round(p.z)
    if (m.think <= 0 || m.key !== key) {
      m.think = 0.18
      m.key = key
      m.way = s.nav.toward(b, p, s.time) as V | undefined
    }
    const to = d < 1.6 && s.nav.clear(b, p) ? p : m.way
    if (!to) {
      m.lost = (m.lost ?? 0) + dt
      return false
    }
    m.lost = 0
    const want = Math.atan2(-(to.x - b.x), -(to.z - b.z)),
      off = Math.atan2(Math.sin(want - b.yaw), Math.cos(want - b.yaw))
    out.yaw = b.yaw + Math.max(-9 * dt, Math.min(9 * dt, off))
    out.mz = Math.abs(off) < 1.2 ? 1 : 0.2
    if (hurry || d > 7) out.bits |= bit.run
    // Unstick: hop, then sidestep.
    if (pace < 0.7) m.stuck += dt
    else m.stuck = Math.max(0, m.stuck - dt * 2)
    if (m.stuck > 0.5) {
      out.mx = Math.floor(s.time + m.seed) % 2 ? 0.8 : -0.8
      if (b.ground && !b.jump) out.bits |= bit.jump
    }
    return false
  }
  const tap = () => {
    m.tap = (m.tap ?? 0) + dt
    if (m.tap % 0.3 < 0.15) out.bits |= bit.use
  }
  if (s.phase === 'space' && s.raid) {
    // Battle stations. The first two free hands take the turrets, the next one keeps the shields up.
    const free = s.crew.filter((q) => q.bot && !(q.body.lock === Lock.seat)),
      posts = [1, 2].filter((n) => !s.crew.some((q) => q.body.lock === Lock.seat && q.body.post === n)),
      job = free.indexOf(c),
      spot = (id: string) => s.level.spots.find((q) => q.id === id)!
    const at =
      job < posts.length
        ? spot('gun' + posts[job])
        : job === posts.length && !s.pirates.relay && s.pirates.shield < 62
          ? spot('relay')
          : undefined
    if (at) {
      const [x, z] = at.id === 'relay' ? s.plan.relay : s.plan.gunners[+at.id[3] - 1]
      if (go({ x, y: deck, z }, s.plan.reach)) {
        face(at)
        if (at.hold) out.bits |= bit.use
        else tap()
      } else if (m.stuck > 2.5) {
        // Too much furniture. Climb over it.
        m.stuck = 0
        Object.assign(b, { x, z, y: deck })
      }
      out.bits &= ~bit.jump
      return out
    }
  }
  if (dry(b)) {
    // Out of rounds: draw a blade, or stay out of trouble until the ship has more.
    m.gun = b.weapon
    const blade = (['sword', 'knife'] as const).find((id) => c.levels[id])
    if (blade) s.swap(c, blade)
  }
  const empty = dry(b),
    bare = b.weapon === 'none' || empty
  const leader = s.humans
      .filter((h) => h.body.lock !== Lock.dead)
      .sort((p, q) => flat(p.body, b) - flat(q.body, b))[0],
    safe = s.level.place?.kind !== 'danger',
    leave = s.phase === 'launch' || (!safe && s.day > rules.day - 42) || (!leader && !safe)
  const here = isInside(b.x)
  const mx = maxHp(b.hero, s.up)
  if (c.hp < mx * 0.45) {
    const n = c.bag.findIndex((q) => q.kind === 'medkit')
    if (n >= 0) s.useItem(c, n)
  }
  // Threats first.
  const eye = { x: b.x, y: b.y + eyeOf(b), z: b.z }
  const foes = s.mobs.filter((q) => {
    if (
      isInside(q.x) !== here ||
      q.state === 'dig' ||
      q.state === 'pose' ||
      (q.state === 'hide' && q.kind !== 'lurker')
    )
      return false
    if (q.kind === 'lurker' && q.state !== 'grab' && flat(q, b) > 9) return false
    // Don't target a spectral figure with a weapon or draw a bot into its gaze.
    if (q.kind === 'shade') return false
    if (!bare && q.kind === 'listener' && q.state !== 'chase' && q.state !== 'wind' && q.hp === q.max)
      return false
    return flat(q, b) < 16
  })
  const seen = foes
    .map((q) => ({
      q,
      p: { x: q.x, y: q.y + (q.kind === 'lurker' ? -1 : mobs[q.kind].height * 0.55), z: q.z },
      d: flat(q, b),
    }))
    .sort((p, q) => p.d - q.d - (p.q.state === 'grab' ? 9 : 0) + (q.q.state === 'grab' ? 9 : 0))
    .find((o) => s.level.ground.sees(eye, o.p))
  const fallen = s.crew
    .filter(
      (q) =>
        q.body.lock === Lock.down &&
        isInside(q.body.x) === here &&
        !s.crew.some((o) => o !== c && o.hold === 'revive:' + q.id),
    )
    .sort((p, q) => flat(p.body, b) - flat(q.body, b))[0]
  const urgent = seen && seen.d < 4.5
  if (fallen && flat(fallen.body, b) < 45 && !(urgent && seen.q.target === c.id)) {
    if (go({ ...fallen.body }, 1.5, true)) {
      face({ ...fallen.body, y: fallen.body.y + 0.4 })
      out.bits |= bit.use
    }
    return out
  }
  // Restock whenever there is a quiet moment near the bench.
  const errand = s.aboard(b) && !seen && !s.raid && s.phase !== 'landing' && errandAtBench(s, c)
  if (errand) {
    const bench = s.level.spots.find((q) => q.id === 'bench')!
    if (go({ x: s.plan.bench[0], y: deck, z: s.plan.bench[1] }, 0.7)) {
      face(bench)
      if (errand.buy) s.buyAmmo(c, errand.id)
      s.swap(c, errand.id)
      m.gun = undefined
    }
    out.bits &= ~bit.jump
    return out
  }
  // A pilot who crawled aboard before launch can still be revived during travel.
  if (s.phase !== 'ground' && s.phase !== 'launch') {
    if (s.phase === 'space' && !s.raid && s.aboard(b)) return downtime(s, c, out, go, face)
    const [x, z] = s.plan.bay[m.seed % s.plan.bay.length]
    if (go({ x, y: b.y, z }, 0.5)) face({ x: 0, y: b.y + 1.5, z: -8 }, 3)
    out.bits &= ~(bit.jump | bit.run)
    return out
  }
  // Out from under a giant's foot.
  if (!here && !s.aboard(b)) {
    const foot = s.giants
      .filter((q) => q.u > 0)
      .map((q) => q.feet[q.leg])
      .find((q) => Math.hypot(q.tx - b.x, q.tz - b.z) < giant.foot + 2)
    if (foot) {
      const a = Math.atan2(b.x - foot.tx, b.z - foot.tz)
      out.yaw = a + Math.PI
      out.mz = 1
      out.bits |= bit.run
      return out
    }
  }
  const w = weapons[b.weapon]
  if (bare || (improvised(b.weapon) && seen && (seen.q.elite || resistsClubs(seen.q.kind)))) {
    // Unarmed crewmates keep working unless a creature threatens their route.
    // One pursuer shouldn't pin every bot in a room.
    const q = seen?.q
    c.light = c.battery > 0 && here
    if (seen && q && !leave) {
      const { p, d } = seen
      if (q.kind === 'stalker' && q.target === c.id && d < 7 && q.state !== 'freeze') {
        face(p, 10)
        out.mz = -0.7
        return out
      }
      if (q.kind === 'bearer' && q.target === c.id && d > 3) return out
      if (q.kind === 'listener' && q.state === 'idle' && d > 3) out.bits |= bit.crouch
      if (
        d < 3.2 ||
        (q.target === c.id && d < 5.5) ||
        (q.kind === 'spitter' && q.state === 'wind' && q.target === c.id)
      ) {
        m.dig = undefined
        // Flee through the clearest gap, preferring routes toward the group.
        const away = Math.atan2(b.x - q.x, b.z - q.z)
        let best = -Infinity,
          bearing = away
        for (const turn of [0, 0.9, -0.9, 1.55, -1.55]) {
          const a = away + turn,
            x = b.x + Math.sin(a) * 2.6,
            z = b.z + Math.cos(a) * 2.6
          const y = s.level.ground.elevation(x, z)
          if (
            s.level.ground.pool(x, z) ||
            s.level.ground.hit(x, y, z, 0.5, 1.6) ||
            !s.level.ground.sees(eye, { x, y: y + 1, z })
          )
            continue
          const score =
            (q.kind === 'spitter' || q.state === 'wind' ? Math.abs(turn) : -Math.abs(turn)) -
            (leader ? Math.hypot(x - leader.body.x, z - leader.body.z) * 0.45 : 0)
          if (score > best) {
            best = score
            bearing = a
          }
        }
        out.yaw = bearing + Math.PI
        out.mz = 1
        out.bits |= bit.run
        return out
      }
    }
  } else if (seen && !(leave && seen.d > 5)) {
    const { q, p, d } = seen,
      size = mobs[q.kind].radius * (q.elite ? 1.35 : 1),
      off = face(p, 8),
      // Nobody fires through a friend, even with friendly fire switched off.
      aim = look(out.yaw, out.pitch),
      blocked = w.melee
        ? s.crew.some((o) => s.crewInArc(c, o))
        : !!s.crewInLine(c, eye, aim, d + 1, 0.3 + w.arc * Math.min(d, 9)).q
    const s0 = Math.floor(s.time * 0.7 + m.seed * 3) % 2 ? 1 : -1
    if (b.recharge > 0) {
      out.mx = s0 * 0.6
      if (d < 8) out.mz = -0.85
    } else if (w.melee) {
      if (d > w.range * 0.75 + size) out.mz = 1
      else out.mx = s0 * 0.5
      if (d > 5) out.bits |= bit.run
      if (d < w.range + size && off < 0.5 && !blocked) out.bits |= bit.fire
      // Step out of a heavy blow.
      if (q.state === 'wind' && mobs[q.kind].damage > 40 && b.hero !== 'daxer') out.mz = -1
    } else {
      if (d < 5) out.mz = -1
      else if (d > Math.min(13, w.range * 0.6)) out.mz = 0.8
      out.mx = s0 * 0.8
      // Step sideways until the line of fire is clear.
      if (blocked) out.mx = s0
      else if (off < 0.09) out.bits |= bit.fire
    }
    // Watching a Blinker is the best defence.
    if (q.state === 'freeze' && d < 5) out.mz = -0.6
    return out
  }
  const gateTo = () => {
    // Walk to the closest door that leads to the other side.
    const list = s.level.gates.map((g) => (here ? g.in : g.out))
    const best = list.map((p) => ({ p, d: s.nav.distance(b, p, s.time) })).sort((p, q) => p.d - q.d)[0]
    if (!best) return
    if (go(best.p, 1.1, true)) {
      face({ ...best.p, y: best.p.y + 1.2 })
      tap()
    }
  }
  const catchUp = (to: V) => {
    // Lost for too long: rejoin out of sight instead of standing in a corner.
    if ((m.lost ?? 0) < 5 && m.stuck < 4) return
    if (s.level.ground.chasmAt(to.x, to.z, 0.5)) return
    m.lost = m.stuck = 0
    Object.assign(b, { x: to.x, y: to.y + 0.1, z: to.z, vx: 0, vy: 0, vz: 0 })
  }
  if (leave) {
    if (here) gateTo()
    else if (
      go({ x: s.plan.bay[m.seed % 5][0], y: 1.2, z: s.plan.bay[m.seed % 5][1] }, 0.7, true) &&
      c.bag.some((q) => q.value)
    )
      s.stow(
        c,
        c.bag.find((q) => q.value)!,
      )
    if (!s.aboard(b)) catchUp(here ? s.level.gates[0].in : { x: 0, y: 0, z: 13 })
    return out
  }
  if (!leader) return out
  const at = m.errand ? { ...b, ...m.errand } : leader.body,
    boat = s.aboard(at)
  if (s.aboard(b) && c.bag.some((q) => q.value > 0)) {
    // Unload one piece at a time.
    if (go({ x: s.plan.unload[0], y: deck, z: s.plan.unload[1] }, 1.1)) {
      m.tap = (m.tap ?? 0) + dt
      if (m.tap > 0.35) {
        m.tap = 0
        s.stow(
          c,
          c.bag.find((q) => q.value > 0)!,
        )
      }
    }
    return out
  }
  // An empty gun is worth a short walk back to the ship.
  if (!here && !boat && !s.aboard(b) && !safe && flat(b, { x: 0, y: 0, z: 12 }) < 40 && errandAtBench(s, c)) {
    go({ x: s.plan.entry[0], y: deck, z: s.plan.entry[1] }, 1, true)
    return out
  }
  if (isInside(at.x) !== here) {
    gateTo()
    m.lost = (m.lost ?? 0) + dt * 0.35
    if ((m.lost ?? 0) > 5) catchUp(here ? s.level.gates[0].out : s.level.gates[0].in)
    return out
  }
  // Pick up small things on the way.
  if (!safe && c.bag.length < heroes[b.hero].slots && !boat) {
    const find = s.items
      .filter(
        (q) =>
          !items[q.kind].big &&
          q.kind !== 'tag' &&
          (!improvised(q.kind) ||
            (bare &&
              !s.humans.some(
                (t) => t.body.weapon === 'none' && flat(t.body, q) < Math.max(2.8, flat(b, q) + 0.5),
              ))) &&
          isInside(q.x) === here &&
          !s.aboard(q) &&
          Math.abs(q.y - b.y) < 1.5 &&
          flat(q, b) < 7 &&
          flat(q, at) < 12,
      )
      .filter((q) => !s.crew.some((o) => o.bot && o !== c && flat(o.body, q) < flat(b, q)))
      .sort((p, q) => flat(p, b) - flat(q, b))[0]
    if (find && s.level.ground.sees(eye, { x: find.x, y: find.y + 0.3, z: find.z })) {
      if (go(find, 1.1)) {
        face({ ...find, y: find.y + 0.3 })
        tap()
      }
      return out
    }
  }
  // Leave at least one escort in a full crew while the others search nearby.
  if (!safe && !boat && (s.power || s.time % 40 > 8)) {
    const n = m.dig ?? -1,
      claimed = s.crew.filter((o) => o !== c && o.brain?.dig !== undefined).map((o) => o.brain!.dig)
    const good = (k: number) => {
      const q = s.level.caches[k]
      return (
        !!q &&
        !s.searched[k] &&
        q.room >= 0 === here &&
        !claimed.includes(k) &&
        (flat(q, at) < 16 || (flat(q, b) < 9 && flat(b, at) < 29))
      )
    }
    if (!good(n)) {
      m.dig = undefined
      if (claimed.length < 3 && c.bag.length < heroes[b.hero].slots) {
        const list = s.level.caches
          .map((q, k) => ({ k, d: flat(q, b) }))
          .filter((o) => good(o.k) && s.nav.distance(b, frontOf(s.level.caches[o.k]), s.time) < 18)
        m.dig = list.sort((p, q) => p.d - q.d)[0]?.k
      }
    }
    if (m.dig !== undefined) {
      const q = s.level.caches[m.dig]
      if (go({ ...frontOf(q), y: b.y }, 0.8)) {
        face({ x: q.x, y: b.y + 0.7, z: q.z })
        if (!c.spent || s.time % 0.5 < 0.25) out.bits |= bit.use
      } else if (m.stuck > 3) {
        m.stuck = 0
        m.dig = undefined
      }
      return out
    }
  } else m.dig = undefined
  if (boat) {
    if (s.aboard(b)) return downtime(s, c, out, go, face)
    const [x, z] = s.plan.bay[m.seed % s.plan.bay.length]
    if (go({ x, y: 1.2, z }, 0.7)) face({ x: at.x, y: at.y + 1.4, z: at.z }, 3)
  } else {
    // Loose formation around the player.
    const a = at.yaw + Math.PI + ((m.seed % 5) - 2) * 0.62,
      r = 2.4 + (m.seed % 3) * 0.8
    const slot = { x: at.x - Math.sin(a) * r, y: at.y, z: at.z - Math.cos(a) * r }
    const free =
      !s.level.ground.hit(slot.x, at.y, slot.z, 0.4, 1.4) &&
      Math.abs(s.level.ground.floor(slot.x, slot.z, at.y + 0.6) - at.y) < 0.7
    if (go(free ? slot : { ...at }, free ? 0.9 : 2.2, flat(at, b) > 6) && Math.hypot(at.vx, at.vz) < 1) {
      // Look around while the crew rests.
      const g = at.yaw + ((m.seed * 2.4 + Math.floor(s.time / 3)) % 6.28)
      face({ x: b.x - Math.sin(g) * 5, y: b.y + 1.3, z: b.z - Math.cos(g) * 5 }, 2)
    }
  }
  if (flat(at, b) > 9) catchUp({ x: at.x + Math.sin(at.yaw), y: at.y, z: at.z + Math.cos(at.yaw) })
  else if (m.stuck > 3) m.stuck = 0
  return out
}
