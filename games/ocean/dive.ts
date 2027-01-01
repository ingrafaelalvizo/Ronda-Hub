import { clamp } from '../common/net'
import { species, type Kind, type Food } from './data'
import type { Body } from './move'
import { blocksAt, edge, floor } from './world'

// Research boats start over the shallows west of the eastern reef island. Every
// investigator has one, and it travels inside their own body state. The server
// and the browser can then predict driving with the same step as swimming.
export const yacht = { x: -728, z: 462, beam: 2.25, bow: 5.4, cabin: 1.25, stern: 6.4, deck: 1.12 }
export const surveyShoal = { x: yacht.x, y: -4, z: yacht.z - 14 }
export const eyeHeight = 1.65
export const helm = { x: -1.1, z: 0.9 } // where the driver stands, in deck coordinates
export const tank = 150
export const harpoonRange = 12
export const cruise = { ahead: 10, full: 15, astern: -3.5 }
export const sight = (y: number) => 9 + 5 * Math.exp(Math.min(0, y) / 28)
export type Dive = { air: number; record: (Kind | Food)[] }
export type Craft = { bx: number; bz: number; byaw: number; bv: number; helm: boolean }

// Deck coordinates: x to starboard, -z toward the bow.
export const toDeck = (c: { bx?: number; bz?: number; byaw?: number }, x: number, z: number) => {
  const dx = x - c.bx!,
    dz = z - c.bz!,
    cos = Math.cos(c.byaw!),
    sin = Math.sin(c.byaw!)
  return { x: dx * cos - dz * sin, z: dx * sin + dz * cos }
}
export const fromDeck = (c: { bx?: number; bz?: number; byaw?: number }, x: number, z: number) => {
  const cos = Math.cos(c.byaw!),
    sin = Math.sin(c.byaw!)
  return { x: c.bx! + x * cos + z * sin, z: c.bz! - x * sin + z * cos }
}
// Enough water under the whole hull, and nothing solid in the way.
export function afloat(x: number, z: number, yaw: number) {
  for (const d of [-yacht.bow - 0.6, 0, yacht.stern]) {
    const px = x + Math.sin(yaw) * d,
      pz = z + Math.cos(yaw) * d
    if (Math.max(Math.abs(px), Math.abs(pz)) > edge - 4 || floor(px, pz) > -1.3) return false
    if (blocksAt(px, pz).some((q) => q.top > -1.5 && Math.hypot(q.x - px, q.z - pz) < q.r + 2)) return false
  }
  return true
}
// Boats of friends are moored side by side.
export function berth(others: { bx?: number; bz?: number }[]): Craft {
  for (let i = 0; i < 24; i++) {
    const side = Math.ceil(i / 2) * (i % 2 ? -11 : 11),
      bx = yacht.x + side,
      bz = yacht.z
    if (!afloat(bx, bz, 0)) continue
    if (others.every((q) => q.bx === undefined || Math.hypot(q.bx - bx, q.bz! - bz) > 9))
      return { bx, bz, byaw: 0, bv: 0, helm: false }
  }
  return { bx: yacht.x, bz: yacht.z, byaw: 0, bv: 0, helm: false }
}
export const launchAt = (c: { bx?: number; bz?: number; byaw?: number }) => {
  const p = fromDeck(c, 0, 0.65)
  return { x: p.x, y: yacht.deck + eyeHeight, z: p.z }
}
export const launch = launchAt({ bx: yacht.x, bz: yacht.z, byaw: 0 })

export function aboard(b: Body) {
  if (b.bx === undefined || !b.land || b.y < yacht.deck + 1) return false
  const p = toDeck(b, b.x, b.z)
  return Math.abs(p.x) <= yacht.beam && p.z >= -yacht.bow && p.z <= yacht.cabin
}
export function canBoard(b: Body) {
  if (b.bx === undefined || b.land || b.y < -1.8) return false
  const p = toDeck(b, b.x, b.z)
  return Math.abs(p.x) < yacht.beam + 2.4 && p.z >= -yacht.bow - 2.6 && p.z < yacht.stern + 2.4
}
export function canDrive(b: Body) {
  if (!aboard(b)) return false
  const p = toDeck(b, b.x, b.z)
  return Math.hypot(p.x - helm.x, p.z - helm.z) < 1.7
}

function sail(b: Body, throttle: number, rudder: number, boost: boolean, dt: number) {
  const want = !b.helm
    ? 0
    : throttle > 0
      ? boost
        ? cruise.full
        : cruise.ahead
      : throttle < 0
        ? cruise.astern
        : 0
  b.bv! += clamp(want - b.bv!, -5 * dt, 4.5 * dt)
  if (Math.abs(b.bv!) < 0.01 && !want) {
    b.bv = 0
    return
  }
  // A rudder needs water flowing past it.
  const yaw = b.byaw! - (b.helm ? rudder : 0) * 0.85 * clamp(b.bv! / 6, -1, 1) * dt,
    x = b.bx! - Math.sin(yaw) * b.bv! * dt,
    z = b.bz! - Math.cos(yaw) * b.bv! * dt
  if (afloat(x, z, yaw)) {
    b.bx = x
    b.bz = z
    b.byaw = yaw
  } else b.bv! *= -0.25
}

export function diveStep(
  b: Body,
  dt: number,
  forward: number,
  side: number,
  vertical: number,
  run: boolean,
  use: boolean,
) {
  const owner = b.bx !== undefined
  if (use && owner) {
    if (b.helm) b.helm = false
    else if (canDrive(b)) b.helm = true
    else if (canBoard(b)) {
      Object.assign(b, launchAt(b), { land: true, air: true, vx: 0, vy: 0, vz: 0 })
      return
    }
  }
  const deck = aboard(b)
  if (!deck) b.helm = false
  if (owner) {
    const at = deck ? toDeck(b, b.x, b.z) : undefined
    sail(b, forward, side, run, dt)
    // The deck carries whoever stands on it.
    if (at) Object.assign(b, b.helm ? fromDeck(b, helm.x, helm.z) : fromDeck(b, at.x, at.z))
    if (b.helm) {
      b.vx = b.vy = b.vz = 0
      b.land = b.air = true
      b.st = Math.min(species.human.stamina, b.st + 0.5 * dt)
      return
    }
  }
  const pitch = b.land ? 0 : b.pitch
  const dx = side * Math.cos(b.yaw) - forward * Math.sin(b.yaw) * Math.cos(pitch)
  const dz = -side * Math.sin(b.yaw) - forward * Math.cos(b.yaw) * Math.cos(pitch)
  // An explicit ascent wins over looking down, especially when air is low.
  const dy = b.land ? 0 : vertical || forward * Math.sin(pitch)
  const length = Math.hypot(dx, dy, dz)
  const s = species.human
  const sprint = run && !b.tired && length > 0
  const pace = ((b.land ? s.land! : s.pace) * (sprint ? s.sprint : 1) * b.slow) / Math.max(1, length)
  const ease = 1 - Math.exp(-(b.land ? 17 : 5) * dt)
  b.st = clamp(b.st + (sprint ? -1 : b.land ? 0.5 : 0.2) * dt, 0, s.stamina)
  b.tired = b.st <= 0 || (b.tired && b.st < s.stamina * 0.2)
  b.vx += (dx * pace - b.vx) * ease
  b.vz += (dz * pace - b.vz) * ease
  b.x = clamp(b.x + b.vx * dt, -edge, edge)
  b.z = clamp(b.z + b.vz * dt, -edge, edge)
  if (deck) {
    const p = toDeck(b, b.x, b.z)
    if (p.z > yacht.cabin) Object.assign(b, fromDeck(b, p.x, yacht.cabin))
    if (aboard(b)) return
    b.land = false
  }
  // Keep the hull solid at the waterline, leaving a passage underneath.
  let under = false
  if (owner) {
    const p = toDeck(b, b.x, b.z)
    under = Math.abs(p.x) < yacht.beam && p.z > -yacht.bow && p.z < yacht.stern
    if (under && b.y > -1.5) {
      if (yacht.beam - Math.abs(p.x) < Math.min(p.z + yacht.bow, yacht.stern - p.z))
        p.x = Math.sign(p.x || 1) * yacht.beam
      else p.z = p.z < 0 ? -yacht.bow : yacht.stern
      Object.assign(b, fromDeck(b, p.x, p.z))
      under = false
    }
  }
  // Decks, piers and floes are low enough to climb: swim up against the edge.
  let ground = floor(b.x, b.z)
  for (const p of blocksAt(b.x, b.z)) {
    const low = p.top > 0.2 && p.top < 2.2,
      d = Math.hypot(b.x - p.x, b.z - p.z)
    if (!low || d > p.r + 0.9) continue
    if (b.y < p.top + eyeHeight - 0.3) {
      if (dy <= 0 || b.y < -0.7 || b.land || d < p.r - 0.5) continue
      b.x = p.x + ((b.x - p.x) * (p.r - 0.5)) / d
      b.z = p.z + ((b.z - p.z) * (p.r - 0.5)) / d
    } else if (d > p.r) continue
    ground = Math.max(ground, p.top)
    b.y = p.top + eyeHeight
    // The dome in the middle of the station has walls.
    const inside = Math.hypot(b.x - p.x, b.z - p.z)
    if (p.use === 'hub' && inside < 7.1 && inside > 0) {
      b.x = p.x + ((b.x - p.x) * 7.1) / inside
      b.z = p.z + ((b.z - p.z) * 7.1) / inside
    }
  }
  for (const p of blocksAt(b.x, b.z)) {
    if (b.y < p.low - 0.35 || b.y > p.top + eyeHeight - 0.3) continue
    const x = b.x - p.x,
      z = b.z - p.z,
      d = Math.hypot(x, z)
    if (d < p.r + 0.3 && d > 0) {
      b.x = p.x + (x * (p.r + 0.3)) / d
      b.z = p.z + (z * (p.r + 0.3)) / d
    }
  }
  const bottom = ground
  if (bottom > -1) {
    b.land = true
    b.vy = 0
    b.y = bottom + eyeHeight
  } else {
    b.land = false
    if (b.y > 0.36) b.vy -= dt * 12
    else b.vy += (dy * pace - b.vy) * ease
    const y = b.y + b.vy * dt
    const min = bottom + 0.48
    const max = under ? -1.5 : 0.36
    if (y < min || (y >= max && b.vy > 0)) b.vy = 0
    b.y = y > max && b.vy < 0 && !under ? y : clamp(y, min, max)
  }
  b.air = b.y > 0
}
