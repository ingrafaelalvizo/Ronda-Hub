// Going down, being helped, being finished off, heat, crews and ships on their pads.
import { describe, expect, it } from 'vitest'
import { guns, roles, type Role } from './data'
import { decks } from './decks'
import { presetsFor } from './look'
import { Sim, type SimHooks } from './sim'
import type { Event } from './wire'

function open(options = {}, hooks: Partial<SimHooks> = {}) {
  const events: [Event, string | undefined][] = [],
    sim = new Sim(
      5,
      { goal: 'open', rivalry: 'on', danger: 'normal', ...options },
      { emit: (e, to) => events.push([e, to]), save: () => {}, load: () => undefined, ...hooks },
    )
  const enlist = (id: string, role: Role, extra = {}) =>
    sim.action(id, {
      type: 'enlist',
      faction: roles[role].faction,
      role,
      look: presetsFor(role)[0].look,
      tool: roles[role].tools[0],
      powers: roles[role].powers.slice(0, 2),
      ...extra,
    })
  const join = (id: string, role: Role, extra = {}) => {
    sim.join(id, id.toUpperCase())
    enlist(id, role, extra)
  }
  const run = (secs: number, until?: () => boolean) => {
    for (let i = 0; i < secs * 60 && !until?.(); i++) sim.tick(1 / 60)
  }
  const at = (id: string) => sim.players.get(id)!,
    f = (id: string) => sim.field(at(id).place)
  return { sim, enlist, join, run, at, f, events }
}
type Game = ReturnType<typeof open>
const beside = (g: Game, id: string, to: string) =>
  Object.assign(g.at(id).actor, { x: g.at(to).actor.x + 1, z: g.at(to).actor.z, y: g.at(to).actor.y })
const knock = (g: Game, id: string, by?: string) => {
  g.f(id).harm(g.at(id).actor, 500, by ? g.at(by).actor : undefined)
  g.run(0.8)
}
const hold = (g: Game, id: string, key: string, secs: number) => {
  g.sim.action(id, { type: 'hold', key, on: true })
  g.run(secs)
}

describe('a player who runs out of health', () => {
  it('stays down for 30 seconds and can be helped up', () => {
    const g = open()
    g.join('a', 'trooper')
    g.join('b', 'trooper')
    knock(g, 'a')
    beside(g, 'b', 'a')
    expect(g.sim.view('a').me.down).toBeGreaterThan(28)
    expect(g.sim.view('a').me.dead).toBeUndefined()
    g.sim.action('b', { type: 'hold', key: 'actor:a', on: true })
    g.run(1.5)
    expect(g.sim.view('a').me.aid?.[0]).toBe('B')
    g.run(2)
    expect(g.at('a').actor.down).toBe(0)
    expect(g.at('a').actor.hp).toBeGreaterThan(40)
  })
  it('dies after that time, then returns to the station or picks a new side with progress kept', () => {
    const g = open()
    g.join('a', 'trooper')
    g.at('a').profile!.xp = 900
    knock(g, 'a')
    g.run(28)
    expect(g.sim.view('a').me.dead).toBeUndefined()
    g.run(3)
    expect(g.sim.view('a').me.dead).toBeGreaterThan(0)
    g.run(1.1)
    g.sim.action('a', { type: 'respawn' })
    expect(g.sim.view('a').me).toMatchObject({ place: 'station:concord', down: 0 })
    expect(g.sim.view('a').me.dead).toBeUndefined()
    knock(g, 'a')
    g.sim.action('a', { type: 'giveup' })
    g.run(1.1)
    g.sim.action('a', { type: 'reenlist' })
    expect(g.sim.view('a').me.ready).toBe(false)
    g.enlist('a', 'dread')
    expect(g.sim.view('a').me).toMatchObject({ ready: true, place: 'station:synod', xp: 0 })
    g.at('a').profile!.xp = 50
    knock(g, 'a')
    g.sim.action('a', { type: 'giveup' })
    g.run(1.1)
    g.sim.action('a', { type: 'reenlist' })
    g.enlist('a', 'trooper')
    expect(g.sim.view('a').me.xp).toBe(900)
  })
  it('can be finished off by an enemy player, not by a friend', () => {
    const g = open()
    g.join('a', 'trooper')
    g.join('b', 'dread')
    g.join('c', 'trooper')
    const a = g.at('a').actor
    knock(g, 'a')
    const f = g.f('a')
    expect(g.sim.hostile(g.at('b').actor, a)).toBe(true)
    for (const c of ['c']) f.blast(a.x + 0.5, a.y, a.z, 5, 200, g.at(c).actor)
    expect(a.dead).toBe(false)
    f.harm(a, 200, g.at('b').actor)
    expect(a.dead).toBe(true)
    expect(g.sim.view('a').me.dead).toBeDefined()
  })
  it('only crawls', () => {
    const g = open()
    g.join('a', 'trooper')
    knock(g, 'a')
    const a = g.at('a').actor,
      { x, z } = a
    for (let i = 0; i < 40; i++) {
      g.sim.action('a', {
        type: 'move',
        x: a.x,
        z: a.z + 0.4,
        y: a.y,
        yaw: 0,
        pitch: 0,
        f: 0,
        s: 8,
        m: 0,
        tp: g.at('a').tp,
      })
      g.run(1 / 20)
    }
    expect(Math.hypot(a.x - x, a.z - z)).toBeLessThan(18)
    expect(a.hp).toBeLessThanOrEqual(60)
  })
})
describe('soldiers', () => {
  it('sometimes go down, and a mate helps them up', () => {
    const g = open()
    g.join('a', 'trooper')
    const f = g.f('a'),
      p = g.at('a').actor
    let helped = 0,
      down = 0
    for (let i = 0; i < 14; i++) {
      const hurt = f.add('trooper', 'republic', p.x + 3, p.z, { tag: 'guard' }),
        mate = f.add('trooper', 'republic', p.x + 5, p.z, { tag: 'guard' })
      f.harm(hurt, hurt.hp - 10)
      f.harm(hurt, 20)
      if (hurt.dead) f.actors.delete(hurt.id)
      else {
        down++
        g.run(9, () => hurt.down <= 0)
        if (!hurt.dead && hurt.down <= 0) helped++
        f.actors.delete(hurt.id)
      }
      f.actors.delete(mate.id)
    }
    expect(down).toBeGreaterThan(1)
    expect(helped).toBe(down)
  })
})
describe('a gun', () => {
  const shoot = (g: Game) => g.sim.action('a', { type: 'fire', d: [0, 0, -1] })
  it('overheats, cools down by itself and never runs out', () => {
    const g = open()
    g.join('a', 'trooper')
    const tool = g.at('a').actor.tool as 'rifle'
    g.run(1)
    let shots = 0
    while (!g.at('a').vent && shots < 400) {
      const was = g.at('a').hot
      shoot(g)
      if (g.at('a').hot > was) shots++
      g.run(1 / guns[tool].rate)
    }
    expect(shots).toBeGreaterThan(5)
    const n = g.f('a').bolts.length
    shoot(g)
    expect(g.f('a').bolts.length).toBe(n)
    g.run(guns[tool].vent + 0.1)
    expect(g.at('a').hot).toBe(0)
    shoot(g)
    expect(g.at('a').hot).toBeGreaterThan(0)
    g.run(2)
    expect(g.at('a').hot).toBe(0)
  })
  it('cools at once with good timing, and takes longer after a bad press', () => {
    const g = open()
    g.join('a', 'trooper')
    for (const good of [true, false]) {
      g.at('a').hot = 0.9
      g.sim.action('a', { type: 'vent' })
      const v = g.at('a').vent!,
        len = v.len
      if (good) g.run(len * (v.lo + 0.05))
      else g.run(len * 0.2)
      g.sim.action('a', { type: 'vent' })
      if (good) expect(g.at('a').vent).toBeUndefined()
      else expect(g.at('a').vent!.len).toBeGreaterThan(len)
    }
  })
  it('can be put down and picked up again', () => {
    const g = open()
    g.join('a', 'trooper')
    g.sim.action('a', { type: 'putdown' })
    const [item] = g.sim.view('a').items
    expect(g.sim.view('a').me).toMatchObject({ empty: true, tool: null })
    shoot(g)
    expect(g.f('a').bolts.length).toBe(0)
    hold(g, 'a', 'item:' + item.i, 0.5)
    expect(g.sim.view('a').me.empty).toBe(false)
    expect(g.sim.view('a').items).toEqual([])
  })
})
describe('the hangar', () => {
  it('starts everybody of one side in the same station, each with a ship on its own pad', () => {
    const g = open()
    for (const id of ['a', 'b', 'c']) g.join(id, 'trooper')
    const v = g.sim.view('a')
    expect(['a', 'b', 'c'].map((id) => g.at(id).place)).toEqual(Array(3).fill('station:concord'))
    expect(v.bays.map((b) => b.o).sort()).toEqual(['a', 'b', 'c'])
    expect(new Set(v.bays.map((b) => b.pad)).size).toBe(3)
  })
  it('lets you board, take off, dock and walk down the ramp', () => {
    const g = open()
    g.join('a', 'trooper')
    const own = g.at('a').own!
    g.sim.action('a', { type: 'rest', at: 'floor' })
    expect(g.sim.view('a').me.rest).toBe('floor')
    g.sim.action('a', { type: 'stand' })
    expect(g.sim.view('a').me.rest).toBeUndefined()
    const pad = g.sim.view('a').bays[0].pad
    expect(pad).toBeGreaterThanOrEqual(0)
    const spot = decks.concord.pads?.[pad]?.board
    if (spot) Object.assign(g.at('a').actor, { x: spot.x, z: spot.z, y: 0 })
    hold(g, 'a', 'ship:' + own, 0.9)
    expect(g.at('a').place).toBe('ship:' + own)
    expect(g.sim.shipOf(own)!.docked).toBe(true)
    g.at('a').seat = 'pilot'
    hold(g, 'a', 'launch', 1)
    expect(g.sim.shipOf(own)).toMatchObject({ docked: false, parked: false })
    expect(g.sim.shipOf(own)!.berth).toBeUndefined()
  })
})
describe('crews', () => {
  it('invite, accept, remove and pass on the lead', () => {
    const g = open()
    for (const id of ['a', 'b', 'c']) g.join(id, 'trooper')
    g.join('x', 'dread')
    g.sim.action('a', { type: 'crewmake', name: 'Dust Devils' })
    const id = g.sim.crews.of('a')!.id
    g.sim.action('x', { type: 'crewjoin', id })
    // Any side may join, and a crew holds its fire among itself.
    const mine = () => g.sim.view('a').crews.find((c) => c.id === id)!
    expect(mine().members).toEqual(['a', 'x'])
    expect(g.sim.rival('a', 'x')).toBe(false)
    g.sim.action('a', { type: 'crewkick', id: 'x' })
    expect(g.sim.rival('a', 'x')).toBe(true)
    g.sim.action('b', { type: 'crewjoin', id })
    g.sim.action('a', { type: 'crewopen', on: false })
    g.sim.action('c', { type: 'crewjoin', id })
    expect(g.sim.view('b').crews[0].asks).toEqual([])
    expect(g.sim.view('a').crews[0].asks).toEqual(['c'])
    expect(g.sim.view('c').bays.find((b) => b.o === 'a')!.open).toBe(false)
    g.sim.action('a', { type: 'crewanswer', id: 'c', ok: true })
    expect(g.sim.view('a').crews[0].members).toEqual(['a', 'b', 'c'])
    g.sim.action('a', { type: 'crewkick', id: 'c' })
    g.sim.leave('a')
    expect(g.sim.view('b').crews[0]).toMatchObject({ captain: 'b', members: ['b'] })
  })
})
describe('progress', () => {
  it('follows the player into a galaxy that never met them', () => {
    const kept = new Map<string, unknown>(),
      hooks = {
        loadPilot: (id: string) => kept.get(id),
        savePilot: (id: string, d: unknown) => kept.set(id, d),
      }
    const one = open({}, hooks)
    one.join('a', 'trooper')
    one.at('a').profile!.credits = 4321
    one.sim.leave('a')
    expect(JSON.stringify(kept.get('a')).length).toBeLessThan(8000)
    const two = open({}, hooks)
    two.join('a', 'trooper')
    expect(two.at('a').profile!.credits).toBe(4321)
  })
})
