import type { Ride } from './metro'
import type { Course, Driver } from './course'

export const powers = {
  rocket: { name: 'Rocket', effect: 'Full nitro for 3s', color: 0xff8034 },
  shield: { name: 'Shield', effect: 'Block hits for 6s', color: 0x36efff },
  pulse: { name: 'Pulse', effect: 'Slow rivals · 32 m', color: 0xed66ff },
}
export type Power = keyof typeof powers
export const keys: Power[] = ['rocket', 'shield', 'pulse']
export const crates = (course: Course) =>
  Array.from({ length: 27 }, (_, i) => ({
    x: ((i % 3) - 1) * 5.15,
    s: 70 + (Math.floor(i / 3) * course.length) / 9,
    kind: keys[(i + Math.floor(i / 3)) % 3],
  }))
export const launchPads = (course: Course) =>
  Array.from({ length: 6 }, (_, i) => ({
    x: [-3, 3, 0, 3, -3, 0][i],
    s: 148 + (i * course.length) / 6,
  }))
export const distance = (d: number, length: number) => d - Math.round(d / length) * length

export function activate(j: Driver, field: Driver[], track: Course) {
  if (!j.item || j.wreck || j.finish || j.away) return
  const power = j.item
  j.item = ''
  const hit: Driver[] = []
  if (power === 'rocket') {
    j.surge = 3
    j.boost = Math.max(67, j.boost)
  } else if (power === 'shield') {
    j.barrier = 6
    j.damage = Math.max(0, j.damage - 30)
  } else {
    for (const v of field) {
      if (v === j || v.finish || v.wreck || v.away || v.barrier || v.safe || v.air) continue
      const d = Math.hypot(j.x - v.x, distance(j.z - v.z, track.length))
      if (d > 32) continue
      v.vz *= 0.66
      v.vx *= 0.66
      v.surge = 0
      hit.push(v)
    }
  }
  return { power, hit }
}

export function arc(j: Ride) {
  const t = j.air / 0.92
  return Math.max(0, 11 * t * (1 - t))
}
