import { expect, it } from 'vitest'
import { Station } from './station'
import { parse, plan, insert } from './design'
import { absolute, supported } from './fittings'
import { Engine, make } from './engine'

it('snaps a battery and bracket to a rotating platform, persists, inserts, detaches and undoes', () => {
  const t = new Station(plan('free', 'blank'), 'real')
  for (const [i, kind] of ['plate', 'block', 'battery'].entries()) {
    expect(
      t.edit('a', {
        type: 'place',
        kind,
        x: 224 * i,
        y: 0,
        mount: { x: i === 1 ? 2 : 0, z: 0, turn: 0, parent: i || undefined },
      }),
    ).toBeUndefined()
  }
  const parts = t.plan.board.parts
  expect(t.edit('b', { type: 'mount', id: 1, mount: { x: 3, z: 1, turn: 1 } })).toBeUndefined()
  expect(absolute(parts[2], parts)).toEqual({ x: 3, z: -1, turn: 1 })
  expect(t.edit('b', { type: 'mount', id: 1, mount: { x: 0, z: 0, turn: 1, parent: 2 } })).toBeTruthy()
  expect(t.edit('b', { type: 'mount', id: 2, mount: { x: 6, z: 6, turn: 1, parent: 1 } })).toBeTruthy()
  expect(t.edit('b', { type: 'mount', id: 2, mount: { x: NaN, z: 0, turn: 1 } })).toBeTruthy()
  const saved = parse(t.plan, 'real')!
  expect(saved).toEqual(t.plan)
  const larger = insert(t.plan.board, saved.board, 4)!
  expect(larger.parts[5].mount?.parent).toBe(5)
  expect(supported(larger.parts)).toBe(true)
  t.edit('a', { type: 'remove', id: 2 })
  expect(t.plan.board.parts[1].mount).toEqual({ x: 3, z: -1, turn: 1 })
  t.travel('a', true)
  expect(t.plan).toEqual(saved)
  saved.board.parts[0].mount!.parent = 2
  expect(parse(saved, 'real')).toBeUndefined()
})
it('an example car carries a motor, supply and switches on its physical deck independently of wiring coordinates', () => {
  const t = new Station(plan('car', 'demo'), 'real')
  const { parts } = t.plan.board
  const car = parts.find((p) => p.kind === 'car')!
  expect(supported(parts)).toBe(true)
  expect(parts.filter((n) => n.mount?.parent === car.id)).toHaveLength(7)
  const motor = parts.find((p) => p.kind === 'motor')!
  const position = absolute(motor, parts)
  t.edit('a', { type: 'move', id: motor.id, x: 0, y: 450 })
  expect(absolute(motor, parts)).toEqual(position)
})
it('a powered flywheel stores energy, coasts without power and brakes under load', () => {
  const engine = new Engine()
  const parts = ['battery', 'dial', 'motor', 'flywheel', 'switch'].map((k, i) => make(k, i, 0, 0))
  const wires = [
    [0, 2, 0],
    [1, 2, 1],
    [2, 3, 0],
    [4, 3, 1],
  ].map(([from, to, input]) => ({ from, out: 0, to, input }))
  parts[0].value = 48
  const energy = () => engine.step({ parts, wires }, 1)[3].out[1]
  const fast = energy()
  expect(fast).toBeGreaterThan(1)
  parts[0].on = false
  const coast = energy()
  expect(coast).toBeLessThan(fast)
  expect(coast).toBeGreaterThan(0)
  parts[4].on = true
  expect(energy()).toBeLessThan(coast / 2)
})
