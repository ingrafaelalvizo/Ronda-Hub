import { expect, test } from 'vitest'
import { hpOf, kinds, rules, species, staminaOf } from './data'
import { paleSpots } from './coat'
import { captureCreature, creatureSchema } from './save'
import { Sim } from './sim'

const resume = { type: 'resume', key: 'shark', n: 15000, id: 'other', x: 0, z: 0 }

test('each playable animal can resume once from a small server checkpoint with its skin and migration', () => {
  const sim = new Sim(21, { life: 'calm' })
  for (const kind of kinds) {
    sim.join('me', 'Me')
    const animal = sim.byId.get('me')!
    sim.spawn(animal, kind, species[kind].spawns[0], 17)
    if (kind === 'human') {
      expect(captureCreature(animal)).toBeUndefined()
      sim.leave('me')
      continue
    }
    sim.grow(animal, 0.2867)
    animal.migration.stops = [0, 2]
    animal.migration.visited = 1
    animal.meals = 3
    const saved = creatureSchema.parse(captureCreature(animal))
    expect(JSON.stringify(saved).length).toBeLessThan(200)
    sim.leave('me')
    sim.join('me', 'Me', saved)
    sim.action('me', resume)
    const active = sim.byId.get('me')!
    expect(active.kind).toBe(kind)
    expect(active.coat).toBe(17)
    expect(active.b.g).toBe(0.3867)
    expect(active.hp).toBe(hpOf(kind, active.b.g))
    expect(active.b.st).toBe(staminaOf(kind, active.b.g))
    expect(captureCreature(active)).toEqual(saved)
    sim.kill(active, undefined, 'starved')
    expect(captureCreature(active)).toBeUndefined()
    sim.action('me', resume)
    expect(sim.live(active)).toBe(false)
    sim.leave('me')
  }
})

test('server-earned Prime and pale spots survive, malformed data and forged upgrades do not', () => {
  const sim = new Sim(5, { life: 'calm' })
  const saved = {
    kind: 'fish',
    growth: 12500,
    zone: 'tropics',
    coat: paleSpots,
    prime: true,
    start: 1,
    stops: 31,
    visited: 5,
    meals: 8,
    offDiet: 1,
  }
  for (const invalid of [{ coat: -99 }, { kind: 'human' }, { growth: 15001 }, { stops: 0 }, { data: 'file' }])
    expect(creatureSchema.safeParse({ ...saved, ...invalid }).success).toBe(false)
  sim.join('me', 'Me', saved)
  sim.action('me', resume)
  const active = sim.byId.get('me')!
  expect(captureCreature(active)).toEqual(saved)
  sim.join('other', 'Other', { ...saved, growth: 99999 })
  sim.action('other', resume)
  sim.action('other', { ...resume, type: 'spawn', key: 'fish', id: 'tropics', n: paleSpots })
  const fresh = sim.byId.get('other')!
  expect(fresh.b.g).toBe(rules.baby)
  expect(fresh.coat).toBe(0)
})
