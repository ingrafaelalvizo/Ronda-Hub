import { describe, expect, test, vi } from 'vitest'
import type { GameContext } from '../../packages/game-sdk'
import create from './server'
import { baseline, readLook, lookSpeed } from './aim'
import { Field, bit, drive, idle, vector, trainTouches } from './blocks'
import { flowField } from './bots'
import { Unit, edge, trainAt, zones } from './map'

function play(rail = false) {
  const field = new Field(rail)
  const u = Object.assign(new Unit(), { id: 'rider', z: 19.5, up: 0.14, ammo: 24 })
  const frame = (bits: number, x = 0, y = 0) =>
    drive(u, field, { ...idle(u), bits, x, y }, 1 / 60, (b) => field.remove(b.i))
  return { u, field, frame }
}

describe.each([true, false])('outer districts rail=%s', (rail) => {
  test('one jump clears waist-high cover, then settles even with Space held', () => {
    const { u, frame } = play(rail)
    let apex = 0,
      ticks = 0
    for (let k = 0; k < 100; k++) {
      frame(bit.jump)
      apex = Math.max(apex, u.y)
      if (!u.grounded) ticks++
    }
    expect(apex).toBeGreaterThan(1.25)
    expect(apex).toBeLessThan(1.4)
    expect(ticks).toBeGreaterThan(34)
    expect(ticks).toBeLessThan(41)
    expect(u.y).toBe(0)
    Object.assign(u, { z: 3, jump: false, vz: -5 })
    for (let k = 0; k < 37; k++) frame(bit.jump, 0, 1)
    expect(u.y).toBeCloseTo(1.05)
    expect(u.grounded).toBe(true)
  })
  test('leaning into a tall crate does not auto-launch or replenish a wall kick', () => {
    const { u, frame } = play(rail)
    Object.assign(u, { x: 8, z: 8.75, vz: -5 })
    for (let k = 0; k < 20; k++) frame(k === 0 ? bit.jump : 0, 0, 1)
    expect(u.wall).toBeGreaterThan(0)
    expect(u.vy).toBeLessThan(0)
    frame(bit.jump, 0, 1)
    expect(u.vz).toBeGreaterThan(0)
    expect(u.kicks).toBe(0)
    expect(u.vy).toBeLessThan(7)
    for (let k = 0; k < 47; k++) {
      frame(0, 0, 1)
      expect(u.y).toBeLessThan(2.2)
    }
    expect(u.grounded).toBe(true)
  })
  test.each([
    [-6, 41, 8.15, 126],
    [44, 22.5, 6, 97],
  ])('walk the service stairs at x=%i in both directions', (x, z, height, steps) => {
    const { u, frame } = play(rail)
    Object.assign(u, { x, z })
    for (let k = 0; k < steps; k++) frame(bit.sprint, 0, 1)
    expect(u.y).toBeCloseTo(height)
    expect(u.grounded).toBe(true)
    for (let k = 0; k < steps + 8; k++) frame(bit.sprint, 0, -1)
    expect(u.y).toBe(0)
    expect(u.grounded).toBe(true)
  })
  test('outer walls, destructible bridges and paths match the extended collision grid', () => {
    const { field, u, frame } = play(rail)
    expect(edge).toBe(152)
    expect(field.probe(vector(0, 1, edge - 3), vector(0, 0, 1), 9).dist).toBeCloseTo(3.4)
    const tile = field.probe(vector(52, 9, 8), vector(0, -1, 0), 5).b!
    expect(tile.kind).toBe('deck')
    field.remove(tile.i)
    const copy = new Field(rail)
    expect(copy.decode(field.encode()).map((b) => b.i)).toEqual([tile.i])
    u.z = edge - 13
    u.x = -4 // sprint down the alley beside the south depot
    for (let k = 0; k < 120; k++) frame(bit.sprint, 0, -1)
    expect(u.z).toBeCloseTo(edge)
  })
  test('bots can route to every relay from both ends of the map', () => {
    const { field } = play(rail)
    expect(zones.filter(([x, z]) => Math.max(Math.abs(x), Math.abs(z)) > 56)).toHaveLength(12)
    for (const target of zones) {
      const path = flowField(field, target)
      for (const start of [edge - 3, 3 - edge]) {
        let p = vector(1, 0, start)
        for (let i = 0; i < 360; i++) {
          const { x, z } = path(p)
          // A direct jump to the target here means that flood fill failed.
          if (Math.hypot(p.x - x, p.z - z) > 2.1) throw Error('Unreachable relay ' + target)
          p = vector(x, 0, z)
          if (p.x === target[0] && p.z === target[1]) break
        }
        expect([p.x, p.z]).toEqual(target)
      }
    }
  })
  test('old grapple bit is inert and the sidearm fires while sighted', () => {
    const { u, frame } = play(rail)
    for (let i = 0; i < 30; i++) frame(4)
    expect(u.y).toBe(0)
    expect(u.z).toBe(19.5)
    frame(bit.fire | bit.ads)
    expect(u.ads).toBe(true)
    expect(u.ammo).toBe(23)
  })
})
test('the freight train reaches the extended viaduct', () => {
  const t = 16.6
  const { u } = play(true)
  Object.assign(u, { x: 3 - edge, y: 8.15, z: 24 })
  expect(trainAt(t).x).toBeCloseTo(3 - edge)
  expect(trainTouches(u, t)).toBe(true)
})
test('a fresh tap near bolt readiness fires once, holding then releasing does not add a round', () => {
  const { u, frame } = play()
  u.cd = 0.06
  frame(bit.fire)
  expect(u.ammo).toBe(24)
  for (let i = 0; i < 15; i++) frame(0)
  expect(u.ammo).toBe(23)
  frame(bit.fire)
  frame(bit.fire)
  for (let i = 0; i < 16; i++) frame(0)
  expect(u.ammo).toBe(22)
})
test('mouse sensitivity and scoped multipliers are independent of field of view', () => {
  expect(lookSpeed(baseline, 0, 47)).toBe(0.0025)
  expect(lookSpeed({ ...baseline, fov: 100, sensitivity: 200 }, 0, 47)).toBe(0.005)
  expect(lookSpeed({ ...baseline, ads: 50 }, 1, 47)).toBeCloseTo(lookSpeed(baseline, 1, 47) / 2, 8)
  const store = {
    getItem: vi
      .fn()
      .mockReturnValueOnce('{"sensitivity":-4,"ads":"bad","fov":999,"invert":true}')
      .mockReturnValue('broken'),
  }
  vi.stubGlobal('localStorage', store)
  try {
    expect(readLook()).toEqual({ sensitivity: 20, ads: 100, fov: 100, invert: true, killcam: true })
    expect(readLook()).toEqual(baseline)
  } finally {
    vi.unstubAllGlobals()
  }
})
test.each([
  ['easy', 0],
  ['normal', 1],
  ['hard', 2],
])('practice starts at the chosen %s bot difficulty', (bots, skill) => {
  const server = create({
    options: { arena: 'port', mode: 'practice', bots },
    changed: vi.fn(),
    emit: vi.fn(),
  } as unknown as GameContext)
  server.join({ id: 'p', handle: 'p', avatar: 1, name: 'Pat' })
  expect(server.view('p')).toMatchObject({ skill })
  server.dispose()
})
