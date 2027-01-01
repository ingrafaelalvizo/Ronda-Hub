import { describe, expect, it } from 'vitest'
import type { GameOptions } from '../../packages/game-sdk'
import type { Packet } from '../common/net'
import {
  attackOf,
  biteOf,
  hpOf,
  kinds,
  lengthOf,
  paceOf,
  rules,
  species,
  staminaOf,
  type Kind,
  type Zone,
  zones,
} from './data'
import {
  beginMigration,
  destination,
  migrationAt,
  migrationRate,
  migrationZones,
  route,
  stopRadius,
} from './migration'
import { bits, body, Lock, pack, step, unpack, type Input } from './move'
import { coatCount, paleSpots } from './coat'
import { Sim, type Animal } from './sim'
import { colony } from './wild'
import { beds, blocksAt, dens, edge, floor, isles, jungle, member, safe, station, zoneAt } from './world'

const animalKinds = kinds.filter((k) => k !== 'human')
const packet = (p: Partial<Packet>) => ({ type: '', key: '', id: '', n: 0, x: 0, z: 0, ...p }) as Packet
const world = (o: Partial<Record<string, string>> = {}) => {
  const s = new Sim(7, { time: '20', life: 'normal', pvp: 'on', ...o } as GameOptions)
  s.animals = []
  s.byId.clear()
  s.fleet.boats = []
  s.fleet.nets = []
  s.people.tours = []
  s.people.bathers = []
  return s
}
// Open water, far from ice and boats.
const deep = { x: 60, y: -20, z: 120 }
function add(s: Sim, id: string, kind: Kind, g: number, at = deep, yaw = 0) {
  s.join(id, id)
  s.action(id, packet({ type: 'spawn', key: kind, id: species[kind].spawns[0] }))
  const a = s.byId.get(id)!
  Object.assign(a.b, at, { g, yaw, vx: 0, vy: 0, vz: 0, land: false })
  a.hp = hpOf(kind, g)
  a.grace = 0
  a.food = 80
  return a
}
const seqs = new WeakMap<Animal, number>()
function play(s: Sim, a: Animal, i: Partial<Input>, seconds: number) {
  for (let t = 0; t < seconds * 60; t++) {
    const q = (seqs.get(a) ?? a.ack) + 1
    seqs.set(a, q)
    s.action(a.id, packet({ type: 'move', key: pack(q, { yaw: a.b.yaw, pitch: 0, bits: 0, ...i }) }))
    s.tick(1 / 60)
  }
}
const settle = (s: Sim, seconds: number) => {
  for (let t = 0; t < seconds * 60; t++) s.tick(1 / 60)
}

describe('OceanSurvival world', () => {
  it('has the six zones and hatches every animal in its own', () => {
    expect(zoneAt(0, -700)).toBe('antarctica')
    expect(zoneAt(-560, 460)).toBe('tropics')
    expect(zoneAt(640, -40)).toBe('fishing')
    expect(zoneAt(safe.x, safe.z)).toBe('sanctuary')
    expect(zoneAt(jungle.x, jungle.z)).toBe('jungle')
    expect(zoneAt(station.x, station.z)).toBe('sanctuary')
    expect(zoneAt(deep.x, deep.z)).toBe('open')
    const s = world()
    for (const kind of animalKinds)
      for (const zone of species[kind].spawns)
        for (let i = 0; i < 6; i++) {
          const at = s.cradle(kind, zone)
          expect(zoneAt(at.x, at.z), kind).toBe(zone)
          expect(at.y, kind).toBeGreaterThan(floor(at.x, at.z) - 0.01)
        }
    expect(species.turtle.spawns).toEqual(['tropics'])
    expect([species.bear, species.seal, species.penguin].every((k) => k.spawns.join() === 'antarctica')).toBe(
      true,
    )
  })
  it('starts everybody at ten percent and rejects bad spawns', () => {
    const s = world()
    s.join('a', 'A')
    s.action('a', packet({ type: 'spawn', key: 'orca', id: 'atlantis' }))
    s.action('a', packet({ type: 'spawn', key: 'human', id: 'open' }))
    s.action('a', packet({ type: 'spawn', key: 'kraken', id: 'open' }))
    expect(s.view('a').me).toBeNull()
    s.action('a', packet({ type: 'spawn', key: 'orca', id: 'antarctica' }))
    expect(s.byId.get('a')!.b.g).toBe(rules.baby)
    s.leave('a')
    expect(s.animals).toHaveLength(0)
  })
  it('lets a player hatch any animal in any zone', () => {
    const s = world()
    s.join('a', 'A')
    for (const kind of animalKinds)
      for (const zone of zones) {
        const at = s.cradle(kind, zone)
        expect(zoneAt(at.x, at.z), kind + ' in ' + zone).toBe(zone)
        expect(at.y).toBeGreaterThan(floor(at.x, at.z) - 0.01)
      }
    s.action('a', packet({ type: 'spawn', key: 'orca', id: 'tropics' }))
    expect(s.view('a').me).not.toBeNull()
  })
  it('keeps turtles on sand and grown hunters off the beach', () => {
    const s = world(),
      t = add(s, 't', 'turtle', 0.1),
      at = s.cradle('turtle', 'tropics')
    expect(floor(at.x, at.z)).toBeGreaterThan(0)
    expect(t).toBeTruthy()
    const i = isles[0],
      reach = (g: number) => {
        const b = body('shark', g, i.x + i.r + 40, -3, i.z, Math.PI / 2)
        for (let k = 0; k < 900; k++) step(b, { yaw: Math.PI / 2, pitch: 0, bits: bits.fwd }, 1 / 60)
        return -floor(b.x, b.z)
      }
    expect(reach(1)).toBeGreaterThan(2.5)
    expect(reach(0.1)).toBeLessThan(reach(1) - 1.2)
  })
  it('stops at the rim of the map', () => {
    const b = body('dolphin', 1, 860, -10, 100, -Math.PI / 2)
    for (let k = 0; k < 600; k++) step(b, { yaw: -Math.PI / 2, pitch: 0, bits: bits.fwd | bits.run }, 1 / 60)
    expect(b.x).toBeLessThan(edge + 3)
  })
})

describe('Prime', () => {
  it('counts distinct stops in the home circuit and grows automatically for a qualifying adult', () => {
    const s = world(),
      a = add(s, 'p', 'turtle', 0.1)
    const path = route(a.migration)
    s.feed(a, 'grass')
    for (const stop of [...path].reverse()) {
      Object.assign(a.b, stop)
      settle(s, 0.1)
    }
    expect(a.migration.stops).toHaveLength(path.length)
    s.grow(a, 1)
    expect(s.view('p').me?.prime).toBe(true)
    expect(a.b.g).toBe(1)
    s.feed(a, 'grass')
    expect(a.b.g).toBe(1)
    settle(s, rules.primeTime / 2)
    expect(a.b.g).toBeCloseTo(1.25)
    settle(s, rules.primeTime / 2 + 1)
    expect(a.b.g).toBe(1.5)
    expect(a.peak).toBe(1.5)
    expect(a.hp).toBeCloseTo(hpOf('turtle', 1.5))
    for (const k of animalKinds) {
      expect(lengthOf(k, 1.5)).toBeCloseTo(lengthOf(k, 1) * 1.5)
      expect(attackOf(k, 1.5)).toBeGreaterThan(attackOf(k, 1))
    }
    s.spawn(a, 'turtle', 'tropics')
    expect(s.view('p').me).toMatchObject({ prime: false, meals: 0, offDiet: 0, migration: { stops: [] } })
  })
  it('credits the last migration stop if a meal reaches adulthood on entry', () => {
    const s = world(),
      a = add(s, 'p', 'monkSeal', 0.1)
    const path = route(a.migration)
    for (const stop of path.slice(0, -1)) {
      Object.assign(a.b, stop)
      settle(s, 0.05)
    }
    Object.assign(a.b, path.at(-1), { g: 0.999 })
    s.feed(a, 'shrimp')
    expect(a.prime).toBe(true)
    expect(a.migration.stops.length).toBe(path.length)
  })
  it.each(['off diet', 'missed one', 'did not eat'])(
    'denies Prime when the player %s before adulthood',
    (reason: string) => {
      const s = world(),
        a = add(s, 'p', 'fish', 0.1)
      if (reason !== 'did not eat') s.feed(a, 'algae')
      if (reason === 'off diet') s.feed(a, 'grass')
      const path = route(a.migration)
      for (const stop of path.slice(reason === 'missed one' ? 1 : 0)) {
        Object.assign(a.b, stop)
        settle(s, 0.05)
      }
      s.grow(a, 1)
      Object.assign(a.b, path[0])
      s.feed(a, 'algae')
      settle(s, 1)
      expect(s.view('p').me?.prime).toBe(false)
      expect(a.b.g).toBe(1)
    },
  )
})

describe('Diet and growth', () => {
  it('uses seagrass for turtle growth, krill for whales, and a wide diet for crabs', () => {
    expect(species.turtle.eats).toEqual(['grass'])
    expect(species.whale.eats).toEqual(['krill'])
    expect(species.crab.eats.length).toBeGreaterThanOrEqual(8)
    const s = world()
    expect(
      s.schools.filter((q) => q.food === 'krill').every((q) => ['open', 'antarctica'].includes(q.zone)),
    ).toBe(true)
  })
  it('fills hunger without growth for off-diet meals, even after waiting', () => {
    const s = world(),
      turtle = add(s, 'a', 'turtle', 0.4)
    turtle.food = 40
    s.drop('meat', s.mouth(turtle), 10)
    settle(s, 0.02)
    expect(s.view(turtle.id).me?.mouth?.food).toBe('meat')
    play(s, turtle, { bits: bits.bite }, 0.03)
    expect(turtle.food).toBeGreaterThan(55)
    expect(turtle.ate).toBe(1)
    settle(s, 2)
    expect(turtle.b.g).toBe(0.4)
    s.drop('grass', s.mouth(turtle), 10)
    play(s, turtle, { bits: bits.bite }, 0.03)
    expect(turtle.b.g).toBeGreaterThan(0.4)
  })
  it('grants steady growth in every migration zone, stopping outside the boundary', () => {
    const s = world(),
      fish = add(s, 'p', 'tang', 0.1)
    const at = destination(beginMigration('open', deep))
    for (const stop of migrationZones) expect(migrationAt(stop)).toBe(stop)
    Object.assign(fish.b, at, { x: at.x + stopRadius - 1 })
    settle(s, 5)
    expect(fish.b.g).toBeCloseTo(0.1 + 5 * migrationRate, 6)
    expect(fish.migration.visited).toBe(0)
    fish.b.x += 2
    settle(s, 1)
    expect(fish.b.g).toBeCloseTo(0.1 + 5 * migrationRate, 6)
    Object.assign(fish.b, at, { g: 0.9999 })
    settle(s, 0.25)
    expect(fish.b.g).toBe(1)
  })
  it('awards route bonuses in order and doubles the last bonus', () => {
    const s = world(),
      fish = add(s, 'p', 'fish', 0.1)
    for (const zone of species.fish.spawns) {
      const m = beginMigration(zone, deep)
      fish.migration = m
      fish.b.g = 0.1
      const path = route(m)
      Object.assign(fish.b, path[1])
      settle(s, 0.1)
      expect(m.visited).toBe(0)
      for (const [i, stop] of path.entries()) {
        expect(destination(m)).toEqual(stop)
        expect(floor(stop.x, stop.z)).toBeLessThan(-6)
        expect(Math.hypot(stop.x - deep.x, stop.z - deep.z)).toBeGreaterThan(stopRadius)
        const before = fish.b.g
        Object.assign(fish.b, stop)
        settle(s, 0.2)
        expect(m.visited).toBe(i + 1)
        expect(fish.b.g - before).toBeCloseTo(i === path.length - 1 ? 0.08 : 0.04)
      }
      expect(destination(m)).toEqual(path[0])
    }
    s.spawn(fish, 'penguin', 'antarctica')
    expect(fish.migration.visited).toBe(0)
    expect(fish.migration.zone).toBe('antarctica')
  })
  it('grows and heals its health pool with every meal', () => {
    const s = world(),
      a = add(s, 'a', 'fish', 0.1),
      before = hpOf('fish', a.b.g)
    for (let i = 0; i < 10; i++) s.feed(a, 'shrimp')
    // A full stomach grows at about half speed.
    expect(a.b.g).toBeGreaterThan(0.18)
    expect(hpOf('fish', a.b.g)).toBeGreaterThan(before)
    expect(lengthOf('fish', a.b.g)).toBeGreaterThan(lengthOf('fish', 0.1))
  })
  it('starts with a small body and scales length, health, stamina, speed and attack for every species', () => {
    for (const k of animalKinds) {
      expect(lengthOf(k, 1)).toBeGreaterThan(lengthOf(k, rules.baby) * 7)
      for (const stat of [lengthOf, hpOf, staminaOf, paceOf, attackOf]) {
        expect(stat(k, 0.5), k).toBeGreaterThan(stat(k, rules.baby))
        expect(stat(k, 1), k).toBeGreaterThan(stat(k, 0.5))
      }
    }
    expect(lengthOf('whale', 1)).toBeGreaterThan(lengthOf('whaleShark', 1))
    expect(lengthOf('whaleShark', 1)).toBeGreaterThan(lengthOf('orca', 1))
    expect(lengthOf('orca', 1)).toBeGreaterThan(lengthOf('shark', 1))
  })
  it('leaves a harvested krill bloom empty for a minute, then replenishes one member at a time', () => {
    const s = world(),
      a = add(s, 'a', 'whaleShark', 0.3)
    const q = s.schools.find((q) => q.food === 'krill')!
    for (let i = 0; i < q.n; i++) s.pluck(a, q, i)
    s.pluck(a, q, 0)
    expect(a.ate).toBe(q.n)
    const fullMask = (1 << q.n) - 1
    s.time = rules.krillDelay - 0.25
    settle(s, 0.1)
    expect(q.mask).toBe(fullMask)
    settle(s, 0.25)
    expect(q.mask).toBe(fullMask - 1)
    settle(s, 1)
    expect(q.mask).toBe(fullMask - 1)
  })
  it.each(['whale', 'whaleShark'] as const)('lets a %s strain krill by holding the bite', (kind: Kind) => {
    const s = world(),
      q = s.schools.find((q) => q.food === 'krill' && floor(q.x, q.z) < -20)!,
      a = add(s, 'a', kind, 0.3, { x: q.x, y: q.y, z: q.z + 6 })
    expect(species[kind].eats).toEqual(['krill'])
    play(s, a, { yaw: 0, bits: bits.fwd | bits.bite }, 2)
    expect(a.ate).toBeGreaterThan(3)
  })
  it('starves without food', () => {
    const s = world(),
      a = add(s, 'a', 'fish', 0.2)
    a.food = 0
    settle(s, 90)
    expect(a.b.lock).toBe(Lock.dead)
    expect(a.cause).toBe('starved')
  })
})

describe('Hunting', () => {
  it('advertises real bites, rejects pins below 120% length, and releases even if input stops', () => {
    const s = world(),
      shark = add(s, 'a', 'shark', 1),
      orca = add(s, 't', 'orca', 0.52, { ...deep, z: deep.z - 3 })
    settle(s, 0.05)
    expect(lengthOf('shark', 1)).toBeLessThan(lengthOf('orca', orca.b.g) * 1.2)
    expect(s.view('a').me?.mouth).toMatchObject({ animal: 'orca', biteId: orca.id, pin: undefined })
    play(s, shark, { bits: bits.pin }, 0.05)
    expect(orca.holder).toBeUndefined()
    play(s, shark, {}, 0.05)
    orca.b.g = 0.5
    orca.hp = hpOf(orca.kind, orca.b.g)
    const before = orca.hp
    expect(s.view('a').me?.mouth).toMatchObject({ pin: 'orca', pinId: orca.id })
    play(s, shark, { bits: bits.pin }, 0.05)
    expect(orca.holder).toBe(shark.id)
    expect(s.view('a').me?.mouth).toBeNull()
    settle(s, 0.65)
    expect(orca.hp).toBeLessThan(before)
    expect(orca.b.lock).toBe(Lock.held)
    settle(s, 1.9)
    expect(orca.b.lock).toBe(Lock.free)
    expect(shark.grip).toBeUndefined()
    expect(before - orca.hp).toBeLessThan(biteOf('shark', 1))
    expect(orca.bleed).toBe(0)
  })
  it('hides bite and pin prompts for protected targets and during a cooldown', () => {
    const s = world(),
      a = add(s, 'a', 'shark', 1),
      t = add(s, 't', 'seal', 1, { ...deep, z: deep.z - 3 })
    t.grace = 1
    settle(s, 0.1)
    expect(s.view(a.id).me?.mouth).toBeNull()
    settle(s, 1)
    expect(s.view(a.id).me?.mouth?.animal).toBe('seal')
    play(s, a, { bits: bits.bite }, 0.02)
    expect(t.hp).toBeLessThan(hpOf(t.kind, t.b.g))
    expect(s.view(a.id).me?.mouth).toBeNull()
  })
  it('swallows small prey but has to fight prey of its own size', () => {
    const s = world(),
      shark = add(s, 'a', 'shark', 1)
    const small = add(s, 'b', 'fish', 1, { ...deep, z: deep.z - 3 })
    play(s, shark, { yaw: 0, bits: bits.bite }, 0.3)
    expect(small.b.lock).toBe(Lock.dead)
    expect(small.cause).toBe('eaten')
    const seal = add(s, 'c', 'seal', 1, { ...deep, z: deep.z - 3.4 })
    play(s, shark, { yaw: 0, bits: bits.bite }, 0.9)
    expect(seal.b.lock).not.toBe(Lock.dead)
    expect(seal.hp).toBeLessThan(hpOf('seal', 1))
    expect(seal.bleed).toBeGreaterThan(0)
  })
  it('deals more damage with an adult shark bite than a newborn bite', () => {
    const damage = (g: number) => {
      const s = world(),
        a = add(s, 'a', 'shark', g),
        t = add(s, 't', 'orca', 1, s.mouth(a))
      const hp = t.hp
      play(s, a, { bits: bits.bite }, 0.02)
      return hp - t.hp
    }
    expect(damage(rules.baby)).toBeGreaterThan(0)
    expect(damage(1)).toBeGreaterThan(damage(rules.baby) * 5)
  })
  it.each(['whale', 'whaleShark'] as const)(
    'a grown %s kills with one slam, except orcas and sharks',
    (attacker: Kind) => {
      for (const [kind, dies] of [
        ['dolphin', true],
        ['seal', true],
        ['turtle', true],
        ['orca', false],
        ['shark', false],
      ] as const) {
        const s = world(),
          w = add(s, 'w', attacker, 1),
          t = add(s, 't', kind, 1, { ...deep, x: deep.x + 5 })
        play(s, w, { bits: bits.power }, 0.4)
        expect(t.b.lock === Lock.dead, kind).toBe(dies)
      }
    },
  )
  it('orcas hurt whales most, sharks less, everybody else hardly', () => {
    const loss = (kind: Kind) => {
      const s = world(),
        w = add(s, 'w', 'whale', 1),
        a = add(s, 'a', kind, 1)
      s.hurt(w, 100, a, 'bitten')
      return hpOf('whale', 1) - w.hp
    }
    expect(loss('orca')).toBeGreaterThan(loss('shark'))
    expect(loss('shark')).toBeGreaterThan(loss('seal') * 2)
  })
  it('an orca grabs, and the victim can struggle free', () => {
    const s = world(),
      orca = add(s, 'a', 'orca', 0.7),
      t = add(s, 't', 'shark', 0.8, { ...deep, z: deep.z - 7 })
    play(s, orca, { yaw: 0, bits: bits.power | bits.fwd }, 0.7)
    expect(t.holder).toBe('a')
    for (let i = 0; i < 40 && t.holder; i++)
      play(s, t, { bits: i % 2 ? bits.up | bits.left | bits.right : 0 }, 1 / 60)
    expect(t.holder).toBeUndefined()
    expect(t.b.lock).toBe(Lock.free)
  })
  it('a ray poisons and blinds', () => {
    const s = world(),
      r = add(s, 'r', 'ray', 1),
      t = add(s, 't', 'shark', 1, { ...deep, z: deep.z + 2 })
    play(s, r, { bits: bits.power }, 0.2)
    expect(t.poison).toBeGreaterThan(4)
    expect(t.blind).toBeGreaterThan(4)
  })
  it('only sharks smell blood', () => {
    const s = world(),
      shark = add(s, 'a', 'shark', 1),
      other = add(s, 'b', 'orca', 1, { ...deep, x: deep.x + 40 }),
      t = add(s, 't', 'seal', 1, { ...deep, z: deep.z - 200 })
    t.bleed = 20
    settle(s, 3)
    expect(s.view(shark.id).scent!.length).toBeGreaterThan(2)
    expect(s.view(other.id).scent).toHaveLength(0)
  })
  it('honours the PvP switch for different species and cannibalism', () => {
    const s = world({ pvp: 'off' }),
      a = add(s, 'a', 'shark', 1),
      b = add(s, 'b', 'seal', 1)
    expect(s.fair(a, b)).toBe(false)
    const q = world()
    expect(s.fair(a, add(s, 'c', 'shark', 0.2))).toBe(false)
    expect(q.fair(add(q, 'a', 'orca', 1), add(q, 'b', 'orca', 0.2))).toBe(true)
  })
})

describe('Individual animals', () => {
  it('validates pigment and pattern combinations, shares them and clears cannibal marks at hatch', () => {
    const s = world()
    s.join('p', 'p')
    s.action('p', packet({ type: 'spawn', key: 'shark', id: 'open', n: coatCount - 1 }))
    const a = s.byId.get('p')!
    const witness = add(s, 'w', 'fish', 0.5, { x: a.b.x, y: a.b.y, z: a.b.z })
    expect(s.view('p').me?.coat).toBe(coatCount - 1)
    expect(s.view(witness.id).a?.find((q) => q.id === a.id)?.coat).toBe(coatCount - 1)
    for (const bad of [-1, 0.9, coatCount, Number.NaN]) {
      s.spawn(a, 'shark', 'open', bad)
      expect(a.coat).toBe(0)
    }
    s.spawn(a, 'shark', 'open', 8)
    const small = add(s, 'small', 'shark', rules.baby)
    Object.assign(a.b, deep, { g: 0.8, yaw: 0 })
    Object.assign(small.b, s.mouth(a))
    s.tick(1 / 60)
    expect(s.view('p').me?.mouth?.sameKind).toBe(true)
    s.bite(a)
    expect(small.b.lock).toBe(Lock.dead)
    expect(a.offDiet).toBe(1)
    expect(s.pub(a).coat).toBe(paleSpots)
    s.spawn(a, 'shark', 'open', 8)
    expect(a.coat).toBe(8)
  })
  it('traces scavenged meat back to its species, even in a recycled drop slot', () => {
    const s = world(),
      a = add(s, 'a', 'crab', 0.5),
      t = add(s, 't', 'crab', 0.5)
    s.drop('meat', t.b, 45, 'crab')
    const meat = s.food.find((q) => q.origin === 'crab')!
    expect(a.coat).toBe(0)
    s.eat(a, meat)
    expect(a.coat).toBe(paleSpots)
    expect(a.b.g).toBe(0.5)
    s.drop('meat', deep, 45, 'shark')
    expect(meat.origin).toBe('shark')
    const human = add(s, 'h', 'human', 1)
    s.drop('meat', deep, 45, 'human')
    s.eat(
      human,
      s.food.find((q) => q.origin === 'human')!,
    )
    expect(human.coat).toBe(0)
    expect(human.meals).toBe(0)
  })
  it('requires more meals at adult and Prime sizes', () => {
    const s = world()
    const servings = [rules.baby, 1, rules.prime].map((g, i) => {
      const a = add(s, String(i), 'whale', g)
      a.food = 0
      s.feed(a, 'krill')
      return a.food
    })
    expect(servings[0]).toBeGreaterThan(servings[1])
    expect(servings[1]).toBeGreaterThan(servings[2])
  })
  it('allows long sprints and recovers best at rest', () => {
    const b = body('shark', 1, deep.x, deep.y, deep.z)
    const move = (flags: number, seconds: number) => {
      const before = b.st
      for (let i = 0; i < 60 * seconds; i++) step(b, { yaw: 0, pitch: 0, bits: flags }, 1 / 60)
      return b.st - before
    }
    expect(move(bits.fwd | bits.run, 20)).toBeCloseTo(-20)
    expect(b.tired).toBe(false)
    const moving = move(bits.fwd, 1),
      idle = move(0, 1),
      rest = move(bits.rest, 1)
    expect(moving).toBeGreaterThan(0)
    expect(moving).toBeLessThan(idle)
    expect(idle).toBeLessThan(rest)
    expect(rest).toBeLessThan(1)
  })
})

describe('Steering and wildlife', () => {
  it('keeps scattered schools and sprinting fish below the lowest waves', () => {
    const s = world(),
      q = s.schools.find((q) => q.food === 'sardine')!
    q.y = -0.8
    q.panic = 1
    for (let i = 0; i < q.n; i++) expect(member(q, i, 4).y).toBeLessThan(-0.34)
    for (const k of ['fish', 'tang', 'lionfish', 'tuna', 'ray', 'whaleShark'] as const) {
      const b = body(k, 1, deep.x, -2, deep.z)
      for (let i = 0; i < 120; i++)
        step(b, { yaw: 0, pitch: 1.2, bits: bits.fwd | bits.run | bits.up }, 1 / 60)
      expect(b.y, k).toBeLessThan(-0.34)
      expect(b.air).toBe(false)
      expect(b.leaps).toBe(0)
    }
  })
  it('gives reef and deep residents distinct homes and solitary octopuses', () => {
    const s = new Sim(5, { time: '10', life: 'normal', pvp: 'on' } as GameOptions)
    for (const k of ['shark', 'ray', 'crab'])
      expect(s.animals.filter((a) => a.kind === k && floor(a.b.x, a.b.z) < -50).length, k).toBeGreaterThan(8)
    const octopuses = s.animals.filter((a) => a.kind === 'octopus')
    for (const a of octopuses) {
      // Never out in open water: on the reef, or right above the sea floor.
      expect(a.mind?.zone).not.toBe('open')
      expect(a.b.y - floor(a.b.x, a.b.z)).toBeLessThan(4)
      expect(a.mind?.leader).toBeUndefined()
      expect(octopuses.every((t) => a === t || Math.hypot(a.b.x - t.b.x, a.b.z - t.b.z) >= 18)).toBe(true)
    }
    for (const k of ['octopus', 'fish', 'crab']) {
      const near = s.animals.filter(
        (a) =>
          a.kind === k &&
          a.mind?.zone === 'tropics' &&
          beds.some((b) => b.kind === 'coral' && Math.hypot(a.b.x - b.x, a.b.z - b.z) < b.r),
      )
      expect(near.length, k).toBeGreaterThan(10)
    }
  })
  it('sends more distant wildlife to a Prime specimen', () => {
    const s = world(),
      a = add(s, 'a', 'shark', 1)
    add(s, 't', 'ray', 1, { ...deep, x: deep.x + 110 })
    expect(s.view('a').a).toHaveLength(0)
    a.b.g = rules.prime
    expect(s.view('a').a?.[0].id).toBe('t')
  })
  it('pairs calves with adult whales, orcas and dolphins without crowding pods', () => {
    const s = new Sim(7, { time: 0, life: 'normal', pvp: 'on' })
    const calves = s.animals.filter((a) => a.mind?.parentSlot !== undefined)
    expect(new Set(calves.map((a) => a.kind))).toEqual(new Set(['orca', 'whale', 'dolphin']))
    settle(s, 5)
    for (const calf of calves) {
      const parent = s.byId.get(calf.mind!.leader!)!
      expect(parent.kind).toBe(calf.kind)
      expect(parent.b.g).toBeGreaterThan(calf.b.g)
      expect(Math.hypot(parent.b.x - calf.b.x, parent.b.z - calf.b.z)).toBeLessThan(40)
    }
  })
  it('gives tropical seals places to haul out and lets sharks eat them', () => {
    const s = new Sim(27, { time: 0, life: 'normal', pvp: 'on' })
    const seals = s.animals.filter((a) => a.kind === 'monkSeal')
    const shark = add(s, 'p', 'shark', 0.9)
    expect(species.monkSeal.spawns).toEqual(['tropics'])
    expect(seals.every((a) => zoneAt(a.b.x, a.b.z) === 'tropics' && s.hunts(shark, a))).toBe(true)
    settle(s, 1)
    expect(seals.some((a) => a.b.land)).toBe(true)
    expect(seals.some((a) => !a.b.land)).toBe(true)
    expect(s.animals.length).toBeGreaterThan(480)
  })
  it('populates the ocean with live schools, independent fish and wild filter feeders', () => {
    const s = new Sim(7, { time: '20', life: 'wild', pvp: 'on' } as GameOptions)
    const schools = s.schools.filter((q) => q.food === 'sardine')
    expect(schools.length).toBeGreaterThanOrEqual(200)
    expect(schools.reduce((n, q) => n + q.n, 0)).toBeGreaterThanOrEqual(4800)
    const player = add(s, 'p', 'seal', 0.12)
    for (const k of ['fish', 'tang', 'tuna', 'lionfish', 'whaleShark'] as const) {
      const wild = s.animals.filter((a) => a.kind === k && a.bot)
      expect(wild.length, k).toBeGreaterThan(1)
      expect(
        wild.every((a) => !s.fair(a, player)),
        k,
      ).toBe(true)
      const hatch = add(s, k, k, 0.1)
      s.spawn(hatch, k, species[k].spawns[0])
      const food = k === 'whaleShark' ? 'krill' : 'sardine'
      expect(
        s.schools.some(
          (q) => q.food === food && q.x === hatch.b.x && q.z < hatch.b.z && hatch.b.z - q.z < 20,
        ),
        k,
      ).toBe(true)
    }
  })
  it('carves a U-turn instead of swimming tail first or sliding sideways', () => {
    for (const kind of ['fish', 'shark', 'whale'] as const) {
      const b = body(kind, 1, deep.x, deep.y, deep.z)
      for (let i = 0; i < 330; i++) {
        step(b, { yaw: 0, pitch: 0, bits: i < 60 ? bits.fwd : bits.back }, 1 / 60)
        expect(-Math.cos(b.yaw) * b.vz - Math.sin(b.yaw) * b.vx).toBeGreaterThanOrEqual(-1e-6)
      }
      expect(b.vz).toBeGreaterThan(3)
      for (let i = 0; i < 170; i++) step(b, { yaw: 0, pitch: 0, bits: bits.right }, 1 / 60)
      expect(b.vx).toBeGreaterThan(3)
      expect(Math.abs(b.vz)).toBeLessThan(0.4)
    }
  })
  it('keeps fish peaceful on Fierce and leopard seals calm until they are hungry', () => {
    const s = world({ life: 'wild' }),
      player = add(s, 'a', 'seal', 0.6),
      fish = s.wild('fish', 'open', 1, 1)
    Object.assign(fish.b, s.mouth(player))
    fish.food = 15
    settle(s, 0.5)
    expect(s.fair(fish, player)).toBe(false)
    expect(player.hp).toBe(hpOf('seal', 0.6))
    const seal = s.wild('seal', 'antarctica', 1, 1)
    Object.assign(seal.b, { ...deep, z: deep.z + 2, yaw: 0 })
    seal.food = 100
    settle(s, 0.4)
    expect(seal.mind?.prey).toBe('')
    expect(player.hp).toBe(hpOf('seal', 0.6))
  })
  it('groups orcas by water in pods of at most five while penguins trade fishing shifts', () => {
    const s = new Sim(7, { time: '20', life: 'wild', pvp: 'on' } as GameOptions)
    const swimming = () => s.animals.filter((a) => a.kind === 'penguin' && a.b.y < 0).map((a) => a.mind!.slot)
    expect(colony.length).toBeGreaterThan(40)
    expect(colony.every((at) => floor(at.x, at.z) > 0)).toBe(true)
    settle(s, 4)
    const first = swimming()
    expect(first.length).toBeGreaterThan(0)
    expect(first.length).toBeLessThan(colony.length / 2)
    settle(s, 18)
    expect(swimming().some((slot) => !first.includes(slot))).toBe(true)
    expect(s.animals.some((a) => a.kind === 'penguin' && a.ate > 0)).toBe(true)
    for (const orca of s.animals.filter((a) => a.kind === 'orca')) {
      const pod = s.pod(orca.mind!.zone, orca.mind!.slot)
      expect(pod.length).toBeGreaterThanOrEqual(2)
      expect(pod.length).toBeLessThanOrEqual(5)
      expect(Math.hypot(orca.b.x - pod[0].b.x, orca.b.z - pod[0].b.z)).toBeLessThan(40)
    }
  })
})

describe('Hiding and healing', () => {
  it('camouflage lasts until the octopus sprints, and sprinting leaves ink that blinds', () => {
    const s = world(),
      o = add(s, 'o', 'octopus', 0.8),
      foe = add(s, 'f', 'dolphin', 1, { ...deep, z: deep.z + 30 })
    play(s, o, { bits: bits.power }, 0.1)
    play(s, o, {}, 60)
    expect(o.b.camo).toBe(true)
    expect(s.view('f').a!.some((r) => r.n === o.n)).toBe(false)
    play(s, o, { yaw: 0, bits: bits.fwd | bits.run }, 1.5)
    expect(o.b.camo).toBe(false)
    expect(s.inks.length).toBeGreaterThan(0)
    Object.assign(foe.b, { x: s.inks[0].x, y: s.inks[0].y, z: s.inks[0].z })
    settle(s, 0.1)
    expect(foe.blind).toBeGreaterThan(1)
  })
  it('crabs and octopuses vanish inside objects', () => {
    const s = world(),
      d = dens.find((q) => zoneAt(q.x, q.z) === 'tropics' && !blocksAt(q.x, q.z).length)!,
      c = add(s, 'c', 'crab', 0.3, { x: d.x + 1, y: d.y + 0.5, z: d.z }),
      foe = add(s, 'f', 'octopus', 1, { x: d.x + 4, y: d.y + 3, z: d.z })
    play(s, c, { bits: bits.use }, 0.1)
    expect(c.b.lock).toBe(Lock.hidden)
    expect(s.view('f').a!.some((r) => r.n === c.n)).toBe(false)
    expect(s.fair(foe, c)).toBe(false)
    play(s, c, {}, 0.1)
    play(s, c, { bits: bits.use }, 0.1)
    expect(c.b.lock).toBe(Lock.free)
  })
  it('resting heals in well under half a minute', () => {
    const s = world(),
      a = add(s, 'a', 'seal', 0.5)
    a.hp *= 0.25
    play(s, a, { bits: bits.rest }, 0.05)
    play(s, a, {}, 14)
    expect(a.b.rest).toBe(true)
    expect(a.hp / hpOf('seal', a.b.g)).toBeGreaterThan(0.95)
  })
  it('a tucked turtle shrugs off a bite', () => {
    const s = world(),
      t = add(s, 't', 'turtle', 0.6),
      a = add(s, 'a', 'shark', 1)
    t.b.tuck = true
    const full = t.hp
    s.hurt(t, 100, a, 'bitten')
    expect(full - t.hp).toBeCloseTo(15)
  })
})

describe('Places', () => {
  it('the sanctuary protects the young, and only wild hunters have to leave', () => {
    const s = world(),
      at = { x: safe.x + 130, y: -5, z: safe.z },
      small = add(s, 'a', 'fish', 0.2, at),
      big = add(s, 'b', 'shark', 0.7, { ...at, z: at.z + 4 })
    expect(s.fair(big, small)).toBe(false)
    const wild = s.wild('shark', 'open', 1, 1)
    Object.assign(wild.b, at, { z: at.z + 30 })
    settle(s, 60)
    // Players go wherever they like.
    expect(Math.hypot(big.b.x - safe.x, big.b.z - safe.z)).toBeLessThan(safe.r)
    expect(Math.hypot(wild.b.x - safe.x, wild.b.z - safe.z)).toBeGreaterThan(safe.r - 6)
    expect(Math.hypot(small.b.x - safe.x, small.b.z - safe.z)).toBeLessThan(safe.r)
  })
  it('penguins and gulls can live in any climate', () => {
    const s = world(),
      p = add(s, 'p', 'penguin', 1, { x: -520, y: -4, z: 420 }),
      g = add(s, 'g', 'gull', 1, { x: 0, y: 14, z: -700 })
    const start = [p.hp, g.hp]
    settle(s, 4)
    expect(p.hp).toBeGreaterThanOrEqual(start[0])
    expect(g.hp).toBeGreaterThanOrEqual(start[1])
  })
  it('nets catch animals but not whales, and can be torn', () => {
    const s = new Sim(7, { time: '20', life: 'normal', pvp: 'on' } as GameOptions)
    settle(s, 20)
    const n = s.fleet.nets[0]
    expect(n).toBeTruthy()
    const f = add(s, 'f', 'seal', 0.4, { x: n.x, y: -5, z: n.z })
    settle(s, 0.5)
    expect(f.b.lock).toBe(Lock.net)
    for (let i = 0; i < 90 && f.net; i++)
      play(s, f, { bits: i % 2 ? bits.up | bits.left | bits.right : 0 }, 1 / 60)
    expect(f.net).toBe(0)
    const m = s.fleet.nets[0]
    if (m) {
      const w = add(s, 'w', 'whale', 0.8, { x: m.x, y: -8, z: m.z })
      settle(s, 0.5)
      expect(w.b.lock).toBe(Lock.free)
    }
  })
})

describe('Network', () => {
  it('rejects broken input and never replays old input', () => {
    for (const bad of [
      '',
      '1|2|3',
      'a|0|0|0',
      '1|NaN|0|0',
      '1|0|0|8192',
      '0|0|0|0',
      '1|Infinity|0|1',
      '1.5|0|0|0',
    ])
      expect(unpack(bad)).toBeUndefined()
    expect(unpack(pack(3, { yaw: 1, pitch: 0.5, bits: 5 }))).toEqual({ seq: 3, yaw: 1, pitch: 0.5, bits: 5 })
    const s = world(),
      a = add(s, 'a', 'fish', 0.2)
    play(s, a, { bits: bits.fwd }, 0.5)
    const x = a.ack
    s.action('a', packet({ type: 'move', key: pack(1, { yaw: 0, pitch: 0, bits: bits.fwd }) }))
    settle(s, 0.1)
    expect(a.ack).toBe(x)
  })
  it('cannot be sped up by flooding inputs', () => {
    const run = (flood: number) => {
      const s = world(),
        a = add(s, 'a', 'fish', 0.5, deep)
      let q = a.ack
      for (let t = 0; t < 120; t++) {
        for (let k = 0; k < flood; k++)
          s.action('a', packet({ type: 'move', key: pack(++q, { yaw: 0, pitch: 0, bits: bits.fwd }) }))
        s.tick(1 / 60)
      }
      return deep.z - a.b.z
    }
    expect(run(6)).toBeLessThan(run(1) * 1.15)
  })
  it('keeps views small and ends on time with a score for everybody', () => {
    const s = new Sim(3, { time: '10', life: 'wild', pvp: 'on' } as GameOptions)
    for (let i = 0; i < 12; i++) add(s, 'p' + i, kinds[i], 0.6, { x: -520 + i * 3, y: -5, z: 330 })
    settle(s, 5)
    for (let i = 0; i < 12; i++) expect(JSON.stringify(s.view('p' + i)).length).toBeLessThan(20000)
    s.time = 599.9
    settle(s, 1)
    expect(s.view('p0').over).toBe(true)
    expect(s.scores()).toHaveLength(12)
  })
})
