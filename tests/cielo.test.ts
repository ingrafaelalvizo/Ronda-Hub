import { describe, expect, test, vi } from 'vitest'
import { archipelago, radarPoint, ring, terrainHit, type Jet } from '../games/cielo/track'
import jets from '../games/cielo/server'
import type { GameContext } from '../packages/game-sdk'
describe.each(['lagoon', 'sunset'])('Cielo partido · %s', (arena) => {
  const land = archipelago(arena === 'sunset')
  test('todos los tramos de anillos y las salidas quedan libres', () => {
    let from = { x: 0, y: 83, z: 423 }
    for (let i = 0; i < 8; i++) {
      const to = ring(i)
      for (let k = 0; k <= 50; k++) {
        const f = k / 50
        expect(
          terrainHit(land, {
            x: from.x * (1 - f) + to.x * f,
            y: from.y * (1 - f) + to.y * f - 22,
            z: from.z * (1 - f) + to.z * f,
          }),
        ).toBe(false)
      }
      from = to
    }
    for (let i = 0; i < 12; i++)
      expect(terrainHit(land, { x: i * 12, y: 83, z: i % 2 ? -423 : 423 })).toBe(false)
  })
  test('impacto con la montaña y reaparición limpia', () => {
    const game = jets({
      options: { mode: 'duel', arena },
      emit: vi.fn(),
      changed: vi.fn(),
    } as unknown as GameContext)
    game.join({ id: 'a', name: 'A', handle: 'a', avatar: 0 })
    const me = (game.view('a') as { a: Jet[] }).a[0]
    Object.assign(me, { x: land[0].rocks[1].x, z: land[0].rocks[1].z, y: 9, flare: 6, heat: 93 })
    game.tick!(1 / 60)
    expect(me.dead).toBeGreaterThan(0)
    for (let n = 0; n < 187; n++) game.tick!(1 / 60)
    expect([me.hp, me.dead, me.heat, me.y]).toEqual([100, 0, 0, 83])
  })
})
test('radar orientado hacia el morro y contactos distantes en el borde', () => {
  const me = { x: 1, z: 1, heading: Math.PI / 2 }
  expect(radarPoint(me, { x: 501, z: 1 }).y).toBeCloseTo(14)
  expect(radarPoint(me, { x: 1, z: 2000 }).x).toBeCloseTo(158)
})

function squad(mode = 'practice') {
  const game = jets({
    options: { mode, arena: 'lagoon' },
    emit: vi.fn(),
    changed: vi.fn(),
  } as unknown as GameContext)
  const join = (id: string) => game.join({ id, handle: id, name: id, avatar: 0 })
  join('a')
  if (mode !== 'practice') join('b')
  const view = () => game.view('a') as { a: Jet[]; rockets: unknown[]; lock: string | null; training: boolean }
  const run = (frames: number) => {
    for (let i = 0; i < frames; i++) game.tick!(1 / 60)
  }
  const key = (key: string, id = 'a') => game.action(id, { type: 'key', key })
  return { game, view, run, key, a: view().a[0], b: view().a[1] }
}
test('new pilot can fly gates, enable or disable opponents and regain afterburner', () => {
  const { view, a, key, run, game } = squad()
  expect(view().a).toHaveLength(4)
  key('KeyT')
  expect(view().a).toHaveLength(1)
  game.action('a', { type: 'input', keys: ['ShiftLeft', 'KeyW'] })
  run(22)
  expect(a.burn).toBe(true)
  const boost = a.boost
  expect(boost).toBeLessThan(100)
  run(140)
  expect(a.boost).toBeGreaterThan(boost)
  expect(a.gate).toBeGreaterThanOrEqual(1)
  key('KeyT')
  expect(view().a).toHaveLength(4)
})
test('missile lock needs tracking time and flares break a live lock', () => {
  const { b, run, key, view } = squad('duel')
  Object.assign(b, { x: 0, z: 197 })
  key('KeyE')
  expect(view().rockets.length).toBe(0)
  run(34)
  expect(view().lock).toBe('b')
  key('KeyE')
  run(4)
  expect(b.warning).toBe(true)
  key('KeyF', 'b')
  run(1)
  expect(view().rockets.length).toBe(0)
  expect(b.warning).toBe(false)
})
test('banking creates heading change and a roll cannot be spammed', () => {
  const { a, run, key, game } = squad()
  game.action('a', { type: 'input', x: 1 })
  run(15)
  expect(a.roll).toBeLessThan(-0.4)
  expect(a.heading).toBeGreaterThan(0)
  key('KeyR')
  run(6)
  key('KeyQ')
  expect(a.rollDir).toBe(-1)
  expect(a.rollTimer).toBeLessThan(0.82)
})
