import { clamp } from '../common/net'
import { species, type Kind, type Food } from './data'
import type { Body } from './move'
import { blocksAt, edge, floor } from './world'

// The survey boat sits over the shallows west of the eastern reef island.
// The server and client both simulate from the investigator's eye position.
export const yacht = { x: -505, z: 316, beam: 2.25, bow: 5.4, cabin: 1.25, stern: 6.4, deck: 1.12 }
export const surveyShoal = { x: yacht.x, y: -4, z: yacht.z - 14 }
export const eyeHeight = 1.65
export const launch = { x: yacht.x, y: yacht.deck + eyeHeight, z: yacht.z + 0.65 }
export const tank = 150
export const provisions = 3
export const harpoonRange = 12
export const sight = (y: number) => 9 + 5 * Math.exp(Math.min(0, y) / 28)
export type Dive = { air: number; meals: number; record: (Kind | Food)[] }

export const aboard = (b: Body) =>
  b.land &&
  Math.abs(b.x - yacht.x) <= yacht.beam &&
  b.z >= yacht.z - yacht.bow &&
  b.z <= yacht.z + yacht.cabin
export const canBoard = (b: Body) =>
  !b.land &&
  b.y >= -1.8 &&
  Math.abs(b.x - yacht.x) < yacht.beam + 2.4 &&
  b.z >= yacht.z - yacht.bow - 2.6 &&
  b.z < yacht.z + yacht.stern + 2.4

export function diveStep(
  b: Body,
  dt: number,
  forward: number,
  side: number,
  vertical: number,
  run: boolean,
  board: boolean,
) {
  if (board && canBoard(b)) {
    Object.assign(b, launch, { land: true, air: true, vx: 0, vy: 0, vz: 0 })
    return
  }
  const deck = aboard(b)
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
    b.z = Math.min(b.z, yacht.z + yacht.cabin)
    if (aboard(b)) return
    b.land = false
  }
  // Keep the hull solid at the waterline, leaving a passage underneath.
  const x = b.x - yacht.x,
    z = b.z - yacht.z
  let under = Math.abs(x) < yacht.beam && z > -yacht.bow && z < yacht.stern
  if (under && b.y > -1.5) {
    if (yacht.beam - Math.abs(x) < Math.min(z + yacht.bow, yacht.stern - z))
      b.x = yacht.x + Math.sign(x || 1) * yacht.beam
    else b.z = yacht.z + (z < 0 ? -yacht.bow : yacht.stern)
    under = false
  }
  for (const p of blocksAt(b.x, b.z)) {
    if (b.y < p.low - 0.35 || b.y > p.top + eyeHeight) continue
    const x = b.x - p.x,
      z = b.z - p.z,
      d = Math.hypot(x, z)
    if (d < p.r + 0.3 && d > 0) {
      b.x = p.x + (x * (p.r + 0.3)) / d
      b.z = p.z + (z * (p.r + 0.3)) / d
    }
  }
  const bottom = floor(b.x, b.z)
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
