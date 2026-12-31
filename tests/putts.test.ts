import { expect, it } from 'vitest'
import { ball, shoot, idle, step, holes } from '../games/mareas/green'
import { safe as solutions } from '../games/mareas/lines'

// Recorded lines from games/mareas/lines.ts. The clock matters for ferries, gates and crabs.
it.each(holes.map((goal, hole) => ({ name: goal.name, hole })))(
  'can finish $name by playing a stored sequence of legal shots',
  ({ hole }) => {
    const b = ball('local')
    let t = 1
    for (const [angle, power] of solutions[hole]) {
      expect(shoot(b, angle, power)).toBe(true)
      expect(shoot(b, 0, 1)).toBe(false)
      for (let frame = 0; frame < 630 && !idle(b) && !b.sunk; frame++) {
        t += 1 / 60
        step(b, hole, t, 1 / 60)
      }
      t += 32 / 60
    }
    expect(b.sunk).toBe(true)
    expect(b.points).toBe(solutions[hole].length)
  },
)

it('rejects impossible inputs, preserves the stroke count and stops weak or extreme shots', () => {
  const b = ball('local')
  for (const power of [0, -1, 1.001, Number.NaN, Number.POSITIVE_INFINITY])
    expect(shoot(b, 0, power)).toBe(false)
  expect(shoot(b, Number.NaN, 0.5)).toBe(false)
  expect(b.points).toBe(0)
  for (const power of [0.035, 1, 1]) {
    expect(shoot(b, Math.PI / 2, power)).toBe(true)
    for (let i = 1; i <= 625; i++) {
      step(b, 0, i / 60, 1 / 60)
      expect(Math.abs(b.x)).toBeLessThanOrEqual(5.79)
    }
    expect(idle(b)).toBe(true)
  }
  expect(b.points).toBe(3)
})

it('returns a ball that falls in the water to its last playable lie', () => {
  const b = ball('local')
  const origin = { x: b.x, z: b.z }
  expect(shoot(b, 0, 0.92)).toBe(true)
  let water = false
  for (let i = 1; i <= 240; i++) {
    step(b, 4, i / 60, 1 / 60)
    if (b.water > 0) water = true
  }
  expect(water).toBe(true)
  expect(b).toMatchObject({ ...origin, shots: 1, water: 0 })
  expect(idle(b)).toBe(true)
})
