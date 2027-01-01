import { describe, expect, it } from 'vitest'
import type { Packet } from '../common/net'
import { biteWait, hpOf, rules, species, type Kind } from './data'
import { bits, body, Lock, pack, step } from './move'
import { Sim, type Animal } from './sim'
import { colony } from './wild'
import { snowLine, zoneAt } from './world'

const deep = { x: 60, y: -20, z: 120 }
function empty(emit?: (e: Record<string, unknown>) => void) {
  const s = new Sim(7, { time: '20', life: 'normal', pvp: 'on' }, emit)
  s.animals = []
  s.byId.clear()
  s.schools = []
  s.fleet.boats = []
  s.people.tours = []
  s.people.bathers = []
  return s
}
function player(s: Sim, kind: Kind, g: number, at = deep) {
  s.join('p', 'p')
  s.action('p', { type: 'spawn', key: kind, id: species[kind].spawns[0] } as Packet)
  return put(s.byId.get('p')!, g, at)
}
function put(a: Animal, g: number, at: { x: number; y: number; z: number }) {
  Object.assign(a.b, at, { g, yaw: 0, vx: 0, vy: 0, vz: 0, land: false })
  a.hp = hpOf(a.kind, g)
  a.grace = 0
  a.food = 100
  return a
}
const settle = (s: Sim, seconds: number) => {
  for (let t = 0; t < seconds * 60; t++) s.tick(1 / 60)
}
const gap = (a: Animal, b: Animal) => Math.hypot(a.b.x - b.b.x, a.b.y - b.b.y, a.b.z - b.b.z)

describe('Wounded animals', () => {
  it.each(['tuna', 'turtle', 'ray', 'monkSeal'] as const)('a wild %s turns on a similar attacker', (kind) => {
    const s = empty(),
      p = player(s, 'dolphin', 1),
      t = put(s.wild(kind, 'open', 1, 1), 1, { ...deep, z: deep.z - 6 })
    settle(s, 0.5)
    expect(p.hp).toBe(hpOf('dolphin', 1))
    s.hurt(t, 5, p, 'bitten')
    expect(t.mind!.foe).toBe('p')
    settle(s, 6)
    expect(p.hp).toBeLessThan(hpOf('dolphin', 1))
  })
  it('flees instead when the attacker is far larger, or when it is nearly dead', () => {
    const s = empty(),
      p = player(s, 'orca', 1),
      t = put(s.wild('tuna', 'open', 1, 1), 1, { ...deep, z: deep.z - 8 })
    s.hurt(t, 5, p, 'bitten')
    expect(t.mind!.foe).toBe('')
    const before = gap(t, p)
    settle(s, 3)
    expect(gap(t, p)).toBeGreaterThan(before + 8)
    expect(p.hp).toBe(hpOf('orca', 1))
    const q = empty(),
      d = player(q, 'dolphin', 1),
      weak = put(q.wild('tuna', 'open', 1, 1), 1, { ...deep, z: deep.z - 4 })
    weak.hp = 12
    q.hurt(weak, 2, d, 'bitten')
    expect(weak.mind!.foe).toBe('')
  })
  it('lets go of the grudge, and never fights in the sanctuary', () => {
    const s = empty(),
      p = player(s, 'dolphin', 1),
      t = put(s.wild('tuna', 'open', 1, 1), 1, { ...deep, z: deep.z - 4 })
    s.hurt(t, 2, p, 'bitten')
    expect(s.fair(t, p)).toBe(true)
    Object.assign(p.b, { x: 330, z: 590 })
    expect(s.fair(t, p)).toBe(false)
    Object.assign(p.b, deep, { z: deep.z + 400 })
    settle(s, 1)
    expect(t.mind!.foe).toBe('')
    expect(s.fair(t, p)).toBe(false)
  })
  it('brings a parent to the defence of its calf', () => {
    const s = empty(),
      p = player(s, 'shark', 1),
      parent = put(s.wild('dolphin', 'open', 1, 1, 0, 0), 1, { ...deep, z: deep.z - 12 }),
      calf = put(s.wild('dolphin', 'open', 1, 1, 0, 2), 0.3, { ...deep, z: deep.z - 10 })
    expect(calf.mind!.parentSlot).toBe(0)
    s.tick(1 / 60)
    s.hurt(calf, 2, p, 'bitten')
    expect(calf.mind!.foe).toBe('')
    expect(parent.mind!.foe).toBe('p')
  })
})

describe('Biting', () => {
  it('has a short pause between attacks that holding the button cannot skip', () => {
    let bites = 0
    const s = empty((e) => e.type === 'bite' && bites++)
    const p = player(s, 'shark', 1)
    for (let i = 1; i <= 300; i++) {
      s.action('p', { type: 'move', key: pack(i, { yaw: 0, pitch: 0, bits: i % 2 ? bits.bite : 0 }) } as Packet)
      s.tick(1 / 60)
    }
    expect(bites).toBeGreaterThanOrEqual(4)
    expect(bites).toBeLessThanOrEqual(5)
    expect(s.view('p').me!.waitFull).toBeCloseTo(biteWait('shark', 1), 1)
    expect(biteWait('fish', 0.1)).toBeGreaterThan(0.75)
    expect(biteWait('orca', rules.prime)).toBeLessThan(1.3)
    expect(p.b.lock).toBe(Lock.free)
  })
})

describe('Breaching', () => {
  it('sends a sprinting shark clear of the water and back in again', () => {
    for (const g of [0.3, 1]) {
      const b = body('shark', g, deep.x, -18, deep.z)
      let top = -99
      for (let i = 0; i < 300; i++) {
        step(b, { yaw: 0, pitch: b.leaps ? 0 : 1.2, bits: b.leaps ? 0 : bits.fwd | bits.run }, 1 / 60)
        top = Math.max(top, b.y)
      }
      expect(b.leaps).toBe(1)
      expect(top).toBeGreaterThan(1)
      expect(top).toBeLessThan(7)
      expect(b.y).toBeLessThan(0)
    }
  })
  it('keeps a shark that only cruises along the surface under it', () => {
    const b = body('shark', 1, deep.x, -2, deep.z)
    for (let i = 0; i < 200; i++) step(b, { yaw: 0, pitch: 0.1, bits: bits.fwd }, 1 / 60)
    expect(b.leaps).toBe(0)
    expect(b.y).toBeLessThan(0)
  })
  it('is something wild sharks do as well', () => {
    const s = empty(),
      t = put(s.wild('shark', 'open', 1, 1), 1, { ...deep, y: -14 })
    t.mind!.home = undefined
    t.mind!.jump = 0.01
    let out = false
    for (let i = 0; i < 60 * 55 && !out; i++) {
      s.tick(1 / 60)
      out = t.b.leaps > 0
      if (t.b.y < -22) t.b.y = -14
    }
    expect(out).toBe(true)
  })
})

describe('Penguins', () => {
  const x = colony[32].x,
    z = snowLine(x) + 45
  it.each(['seal', 'shark', 'orca'] as const)('swim away from a %s', (kind) => {
    const s = empty(),
      bird = put(s.wild('penguin', 'antarctica', 1, 1, 0, 32), 1, { x, y: -4, z }),
      hunter = player(s, kind, 1, { x, y: -4, z: z + 11 })
    settle(s, 2)
    expect(bird.mind!.fear).toBe('p')
    expect(gap(bird, hunter)).toBeGreaterThan(22)
  })
  it('reach the ice and stay out of the water while a seal waits', () => {
    const s = empty(),
      bird = put(s.wild('penguin', 'antarctica', 1, 1, 0, 32), 1, { x, y: -4, z })
    const hunter = player(s, 'seal', 1, { x, y: -4, z: z + 11 })
    settle(s, 9)
    expect(s.live(bird)).toBe(true)
    expect(bird.b.land).toBe(true)
    expect(hunter.ate).toBe(0)
  })
  it('ignore harmless company', () => {
    const s = empty(),
      bird = put(s.wild('penguin', 'antarctica', 1, 1, 0, 32), 1, { x, y: -4, z })
    player(s, 'whale', 0.3, { x, y: -4, z: z + 9 })
    settle(s, 1)
    expect(bird.mind!.fear).toBe('')
  })
})

describe('Visiting people', () => {
  const people = (s: Sim) => s.animals.filter((a) => a.bot && a.kind === 'human')
  it('puts divers and boats in every zone and brings them to a player', () => {
    const snaps: Record<string, unknown>[] = []
    const s = new Sim(11, { time: 0, life: 'normal', pvp: 'on' }, (e) => e.type === 'snap' && snaps.push(e))
    expect(new Set(s.people.tours.map((t) => t.zone)).size).toBe(6)
    expect(people(s).length).toBeGreaterThan(30)
    const t = player(s, 'dolphin', 1, { x: 41, y: -6, z: 300 })
    let close = 0
    for (let i = 0; i < 60 * 110 && !(close > 60 && snaps.length); i++) {
      s.tick(1 / 60)
      t.hp = hpOf('dolphin', 1)
      if (i % 10 === 0 && people(s).some((a) => a.riding === undefined && gap(a, t) < 45)) close++
    }
    expect(close).toBeGreaterThan(20)
    expect(snaps.length).toBeGreaterThan(0)
  })
  it('swims in the water, never starves or drowns, and hurries back to the boat from a shark', () => {
    const s = new Sim(5, { time: 0, life: 'calm', pvp: 'on' })
    s.animals = people(s)
    s.schools = []
    settle(s, 45)
    const all = people(s),
      wet = all.filter((a) => a.riding === undefined)
    expect(all.every((a) => s.live(a) && a.hp === hpOf('human', 1))).toBe(true)
    expect(wet.length).toBeGreaterThan(8)
    const tour = s.people.tours.find(
      (t) => !t.to && t.crew.some((id) => s.byId.get(id)!.riding === undefined) && t.zone !== 'sanctuary',
    )!
    const diver = s.byId.get(tour.crew.find((id) => s.byId.get(id)!.riding === undefined)!)!
    const shark = put(s.wild('shark', 'open', 1, 1), 1, { x: diver.b.x + 9, y: -6, z: diver.b.z })
    expect(s.hunts(shark, diver)).toBe(true)
    settle(s, 1)
    expect(diver.riding !== undefined || diver.mind!.fear === shark.id).toBe(true)
  })
  it('can be eaten by a player, but not on deck', () => {
    const s = new Sim(5, { time: 0, life: 'calm', pvp: 'on' })
    s.animals = people(s)
    const a = people(s).find((q) => q.riding !== undefined)!
    const p = player(s, 'shark', 1)
    expect(s.fair(p, a)).toBe(false)
    a.riding = undefined
    Object.assign(a.b, deep, { land: false })
    expect(zoneAt(a.b.x, a.b.z)).toBe('open')
    expect(s.fair(p, a)).toBe(true)
  })
})
