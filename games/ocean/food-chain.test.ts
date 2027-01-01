// Hunger, hunting, ambushes, carcasses, pods and the megalodon.
import { describe, expect, it } from 'vitest'
import type { GameOptions } from '../../packages/game-sdk'
import type { Packet } from '../common/net'
import { fleshOf, hpOf, isMega, kinds, lengthOf, rules, species, type Kind } from './data'
import { bits, body, pack, step, type Input } from './move'
import { Sim, type Animal } from './sim'
import { polar } from './wild'
import { floor, zoneAt } from './world'

const packet = (p: Partial<Packet>) => ({ type: '', key: '', id: '', n: 0, x: 0, z: 0, ...p }) as Packet
const deep = { x: 60, y: -20, z: 120 }
const events: Record<string, unknown>[] = []
function empty() {
  events.length = 0
  const s = new Sim(7, { time: '20', life: 'normal', pvp: 'on' } as GameOptions, (e) => events.push(e))
  s.animals = []
  s.byId.clear()
  s.schools = []
  s.food = []
  s.fleet.boats = []
  s.fleet.nets = []
  s.people.tours = []
  s.people.bathers = []
  return s
}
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
function wild(s: Sim, kind: Kind, at = deep, food = 100) {
  const a = s.wild(kind, 'open', 1, 1)
  Object.assign(a.b, at)
  a.food = food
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

describe('Hunger', () => {
  it('makes a wild hunter go for prey only below half', () => {
    for (const food of [90, 55, 30]) {
      const s = empty(),
        shark = wild(s, 'shark', deep, food),
        tuna = wild(s, 'tuna', { ...deep, z: deep.z - 12 })
      settle(s, 1)
      expect(shark.mind!.prey === tuna.id, 'food ' + food).toBe(food < rules.hungry)
    }
  })
  it('sends hungry hunters to a carcass before a player', () => {
    const s = empty(),
      shark = wild(s, 'shark', deep, 30),
      me = add(s, 'me', 'dolphin', 0.5, { ...deep, x: deep.x + 9 }),
      dead = wild(s, 'bluefin', { ...deep, z: deep.z - 14 })
    s.kill(dead, undefined, 'bitten')
    settle(s, 6)
    expect(shark.mind!.prey).not.toBe(me.id)
    expect(me.hp).toBe(hpOf('dolphin', 0.5))
    expect(shark.food).toBeGreaterThan(30)
  })
  it('lets orcas hunt whales near the ice only', () => {
    const s = empty(),
      orca = wild(s, 'orca', { x: 0, y: -20, z: polar - 100 }),
      whale = wild(s, 'whale', { x: 20, y: -20, z: polar - 100 })
    const south = s.hunts(orca, whale)
    orca.b.z = whale.b.z = polar + 400
    expect([south, s.hunts(orca, whale)]).toEqual([true, false])
  })
})

describe('Carcasses', () => {
  const body = (s: Sim, kind: Kind = 'whale') => {
    const t = wild(s, kind, { ...deep, z: deep.z - 6 })
    s.kill(t, undefined, 'bitten')
    return s.carcasses[0]
  }
  it('leave a body and no meat at first', () => {
    const s = empty(),
      c = body(s)
    add(s, 'me', 'shark', 1)
    expect(c.full).toBe(fleshOf('whale', 1))
    settle(s, 30)
    expect(s.food.filter((q) => q.food === 'meat' && q.up <= s.time)).toHaveLength(0)
    expect(s.view('me').dead).toHaveLength(1)
  })
  it('fall apart into meat after five minutes', () => {
    const s = empty(),
      c = body(s)
    c.t = s.time - rules.rot + 2
    settle(s, 1)
    expect(c.bones).toBe(0)
    settle(s, 3)
    expect(c.bones).toBeGreaterThan(0)
    expect(s.food.some((q) => q.food === 'meat' && q.origin === 'whale')).toBe(true)
  })
  it('are eaten bite by bite, then sink as bones and vanish', () => {
    const s = empty(),
      a = add(s, 'me', 'shark', 1),
      c = body(s, 'bluefin')
    settle(s, 1) // the search grids forget the shoals that were removed
    let bites = 0
    for (let i = 0; i < 80 && !c.bones; i++) {
      // Loose scraps in front of the jaws would be eaten first.
      for (const q of s.food) q.up = Infinity
      a.food = 20
      Object.assign(c, s.mouth(a))
      const left = c.flesh
      s.bite(a)
      a.wait = 0
      if (c.flesh < left) bites++
    }
    expect(bites).toBeGreaterThan(2)
    expect(a.food).toBeGreaterThan(20)
    // Scraps float around for everybody else.
    expect(s.food.some((q) => q.food === 'meat' && q.origin === 'bluefin')).toBe(true)
    const y = c.y
    settle(s, 3)
    expect(c.y).toBeLessThan(y)
    settle(s, rules.bones)
    expect(s.carcasses).toHaveLength(0)
  })
})

describe('Ambush', () => {
  it('is toggled by players, slows them and ends with a sprint or a bite', () => {
    const s = empty(),
      a = add(s, 'a', 'shark', 1)
    play(s, a, { bits: bits.hush }, 0.05)
    play(s, a, { bits: bits.fwd }, 1)
    expect(a.b.hush).toBe(true)
    const slow = Math.hypot(a.b.vx, a.b.vz)
    play(s, a, { bits: bits.fwd | bits.run }, 0.5)
    expect(a.b.hush).toBe(false)
    play(s, a, { bits: bits.fwd }, 2)
    expect(Math.hypot(a.b.vx, a.b.vz)).toBeGreaterThan(slow * 1.3)
    play(s, a, { bits: bits.hush }, 0.05)
    play(s, a, {}, 0.1)
    play(s, a, { bits: bits.bite }, 0.1)
    expect(a.b.hush).toBe(false)
  })
  it('works for every animal', () => {
    for (const k of kinds)
      if (k !== 'human') {
        const b = body(k, 1, deep.x, -14, deep.z)
        step(b, { yaw: 0, pitch: 0, bits: bits.hush }, 1 / 60)
        expect(b.hush, k).toBe(true)
      }
  })
  it('makes the first bite harder', () => {
    const hit = (sneak: boolean) => {
      const s = empty(),
        a = add(s, 'a', 'shark', 1),
        t = add(s, 't', 'whale', 1)
      Object.assign(t.b, s.mouth(a))
      if (sneak) play(s, a, { bits: bits.hush }, 0.05)
      play(s, a, {}, 0.05)
      const hp = t.hp
      Object.assign(t.b, s.mouth(a))
      play(s, a, { bits: bits.bite }, 1 / 60)
      return hp - t.hp
    }
    const plain = hit(false)
    expect(plain).toBeGreaterThan(0)
    expect(hit(true) / plain).toBeCloseTo(1.8, 1)
  })
})

describe('Megalodon', () => {
  it('wakes in a Prime shark that kills a whale or an orca, and in nobody else', () => {
    const wakes = (kind: Kind, g: number, victim: Kind) => {
      const s = empty(),
        a = add(s, 'a', kind, g),
        t = wild(s, victim)
      s.kill(t, a, 'bitten')
      return !!a.mega
    }
    expect(wakes('shark', rules.prime, 'whale')).toBe(true)
    expect(wakes('shark', rules.prime, 'orca')).toBe(true)
    expect(wakes('shark', rules.prime, 'dolphin')).toBe(false)
    expect(wakes('shark', 1.2, 'whale')).toBe(false)
    expect(wakes('orca', rules.prime, 'whale')).toBe(false)
  })
  it('grows on its own to 250 percent', () => {
    const s = empty(),
      a = add(s, 'a', 'shark', rules.prime)
    s.kill(wild(s, 'whale'), a, 'bitten')
    for (let i = 0; i < 8; i++) {
      a.food = 90
      a.hp = 1e5
      settle(s, rules.megaTime / 7)
    }
    expect(a.b.g).toBeCloseTo(rules.mega, 5)
    expect(isMega('shark', a.b.g)).toBe(true)
    expect(lengthOf('shark', rules.mega)).toBeGreaterThan(lengthOf('shark', rules.prime) * 1.5)
  })
})

describe('Company', () => {
  const s = new Sim(11, { time: '20', life: 'normal', pvp: 'on' } as GameOptions, (e) => events.push(e))
  const count = (kind: Kind) => s.animals.filter((a) => a.kind === kind).length
  it('keeps dolphins, orcas and whales in families of three to five', () => {
    for (const kind of ['dolphin', 'orca', 'whale'] as const) {
      const pods = new Map<string, Animal[]>()
      for (const a of s.animals)
        if (a.kind === kind) pods.set(a.mind!.group!, [...(pods.get(a.mind!.group!) ?? []), a])
      expect(pods.size, kind).toBeGreaterThan(0)
      for (const pod of pods.values()) {
        expect(pod.length, kind).toBeGreaterThanOrEqual(3)
        expect(pod.length, kind).toBeLessThanOrEqual(5)
      }
      if (kind === 'whale')
        for (const pod of pods.values())
          expect(new Set(pod.map((a) => a.b.g.toFixed(1))).size).toBeGreaterThan(1)
    }
  })
  it('keeps loners alone and giants rare', () => {
    expect(count('whaleShark')).toBeLessThan(count('whale'))
    expect(count('whaleShark')).toBeGreaterThan(0)
    for (const a of s.animals) {
      if (a.kind === 'seal' || a.kind === 'bear') expect(zoneAt(a.b.x, a.b.z), a.kind).toBe('antarctica')
      if (a.kind === 'swordfish') expect(a.mind!.zone).toBe('fishing')
      if (a.kind === 'octopus') expect(a.b.y - floor(a.b.x, a.b.z)).toBeLessThan(4)
    }
  })
  it('brings whales up to breathe', () => {
    events.length = 0
    settle(s, 25)
    expect(events.some((e) => e.type === 'blow' && (e.size as number) > 6)).toBe(true)
  })
})
