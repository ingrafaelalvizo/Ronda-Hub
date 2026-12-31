// Bot tactics. Bots fly with the same controls and flight model as players.
import { clamp } from '../common/net'
import { dot, forward, idle, lead, span, toward, unit } from './flight'
import type { Jet, Orders, Rocket } from './jet'
import type { Flight } from './flight'
import { heightAt, inCloud, LIMIT, solidHit, type Island, type Point } from './track'

export type Scene = {
  t: number
  sunset: boolean
  land: Island[]
  jets: Jet[]
  rockets: Rocket[]
  cargo: (Point & { vx: number; vy: number; vz: number }) | null
  hostile: (a: Jet, b: Jet) => boolean
  peace: boolean
}

export function blocked(
  s: Pick<Scene, 'land' | 'sunset'>,
  p: Point,
  d: Point,
  v: number,
  time = 1.9,
  pad = 14,
  reach = 1e9,
) {
  for (let i = 1; i <= 7; i++) {
    const k = Math.min(reach, (v * time * i) / 7),
      q = { x: p.x + d.x * k, y: p.y + d.y * k, z: p.z + d.z * k }
    if (
      q.y < Math.min(12, pad) ||
      q.y < heightAt(s.land, q.x, q.z) + pad ||
      solidHit(s.sunset, q, pad * 0.65)
    )
      return true
  }
  return false
}
// Bend a wanted direction until the way ahead is free.
export function avoid(s: Pick<Scene, 'land' | 'sunset'>, j: Flight, want: Point, reach = 1e9, pad = 14) {
  const n = forward(j)
  if (!blocked(s, j, want, j.v, 1.9, pad, reach) && !blocked(s, j, n, j.v, 0.8, pad * 0.6, reach)) return want
  let pick = unit(n.x, 1.3, n.z)
  for (const [turn, rise] of [
    [0.5, 0.2],
    [-0.5, 0.2],
    [0.9, 0.5],
    [-0.9, 0.5],
  ]) {
    const c = Math.cos(turn),
      q = Math.sin(turn),
      d = unit(want.x * c - want.z * q, Math.max(want.y, 0) + rise, want.x * q + want.z * c)
    if (!blocked(s, j, d, j.v, 2.1, pad)) {
      pick = d
      break
    }
  }
  return pick
}
const pace = (j: Jet, v: number) => clamp((v - j.v) * 0.12, -1, 1)
export function think(j: Jet, s: Scene): Orders {
  const o: Orders = { stick: idle(), gun: false, fire: false, flare: false, special: false },
    m = j.mind,
    n = forward(j),
    k = j.skill
  let foe = s.jets.find((q) => q.id === m.foe && !q.dead && s.hostile(j, q))
  if (s.t > m.until || !foe) {
    // Prefer close rivals in front. Spread the attention over the field.
    let best = 1e9
    for (const q of s.jets) {
      if (q.dead || !s.hostile(j, q)) continue
      const d = span(j, q),
        crowd = s.jets.filter((b) => b !== j && b.bot && b.mind.foe === q.id).length
      const cost = d * (1.5 - dot(n, toward(j, q)) * 0.6) + crowd * 260 + (inCloud(s.sunset, q) ? 400 : 0)
      if (cost < best) {
        best = cost
        foe = q
      }
    }
    m.foe = foe?.id ?? ''
    m.jink = Math.sin(s.t * 91 + j.x) > 0 ? 1 : -1
    m.until = s.t + 2.2 + (1 - k) * 2 + Math.abs(Math.sin(s.t * 13 + j.z))
    m.mode = 'hunt'
    if (j.v < 44 && j.y < 130) m.mode = 'extend'
    else if (s.cargo && j.team === 1 && Math.sin(s.t * 7 + j.x) > -0.25) m.mode = 'raid'
    else if (foe && Math.sin(s.t * 5 + j.z * 0.1) > 0.35 + k * 0.5) m.mode = 'extend'
  }
  const chased = s.jets.find(
    (q) =>
      !q.dead &&
      s.hostile(j, q) &&
      span(q, j) < 340 &&
      dot(forward(q), toward(q, j)) > 0.97 &&
      dot(n, toward(j, q)) < 0,
  )
  // Rookie raiders break into a short straight run after a close pass.
  // Otherwise two jets can spiral around each other indefinitely inside
  // missile range without ever offering a clear shot to a new pilot.
  const rookie = j.bot && k < 0.25
  if (rookie && m.mode === 'hunt' && foe && span(j, foe) < 120) {
    m.mode = 'extend'
    m.until = s.t + 3
  }
  let want: Point = n,
    speed = 74
  if (j.threat && j.threat < 300) {
    // Beam the missile, then flare or roll late.
    const r = s.rockets.find((q) => q.lock === j.id && !q.lost)
    if (r) {
      const away = toward(r, j)
      want = unit(-away.z * m.jink, 0.15, away.x * m.jink)
      speed = 110
      if (r.kind !== 'radar' && j.threat < 190 && Math.sin(s.t * 3 + j.x) < k * 1.4 - 0.3) o.flare = true
      if (j.threat < 62 && Math.sin(s.t * 1.7 + r.n * 5) < k * 1.5 - 1) o.stick.roll = m.jink
    }
  } else if (chased && m.mode !== 'raid' && !(rookie && m.mode === 'extend')) {
    const side = { x: -n.z * m.jink, z: n.x * m.jink }
    want = unit(n.x * 0.2 + side.x, Math.sin(s.t * 0.9 + j.z) * 0.4, n.z * 0.2 + side.z)
    speed = 66
    if (k > 0.55 && span(chased, j) < 130) o.stick.brake = true
    if (Math.sin(s.t * 1.3 + j.x) > 1.12 - k * 0.3) o.stick.roll = m.jink
  } else if (m.mode === 'raid' && s.cargo) {
    want = toward(j, lead(j, s.cargo, 850))
    const d = span(j, s.cargo)
    if (d < 95) {
      want = unit(n.x, 0.6, n.z)
      m.mode = 'extend'
      m.until = s.t + 3
    } else o.gun = d < 420 && dot(n, want) > 0.99
  } else if (m.mode === 'extend' && (!foe || span(j, foe) < 520)) {
    // A disengagement is a short reposition, even over the outer islands.
    // Rejoin as soon as there is enough clearance for a second pass.
    want = unit(n.x, j.y < 190 ? 0.25 : -0.05, n.z)
    speed = rookie ? 85 : 125
  } else if (foe) {
    const d = span(j, foe),
      p = lead(j, foe, 850),
      shake = (1 - k) * 0.055
    want = toward(j, p)
    want = unit(
      want.x + Math.sin(s.t * 1.9 + j.x) * shake,
      want.y + Math.cos(s.t * 1.6 + j.z) * shake,
      want.z,
    )
    const on = dot(n, toward(j, p))
    o.gun = d < 200 + 200 * k && on > 0.9965 - (1 - k) * 0.004 && !foe.shield && j.sight
    o.fire = j.target === foe.id && j.scan >= 1 && d > 130 && Math.sin(s.t * 0.8 + j.z) > 0.5 - k * 0.9
    o.special = j.special >= 100 && on > 0.985 && d < 330 && d > 90
    speed = d < 120 ? foe.v + 4 : d > 420 ? 125 : 86
  }
  if (Math.hypot(j.x, j.z) > LIMIT - 130) want = unit(-j.x, want.y * 300, -j.z)
  if (j.y > 430) want = unit(want.x, -0.3, want.z)
  if (j.v < 42) want = unit(want.x, Math.min(want.y, 0.05), want.z)
  o.stick.aim = avoid(s, j, want)
  o.stick.power = pace(j, speed)
  o.stick.burn = speed > 105 && j.boost > 25 && !o.stick.brake
  if (s.peace) o.gun = o.fire = o.special = false
  return o
}
