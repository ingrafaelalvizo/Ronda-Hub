// Two people in one galaxy: sharing a ship, losing its owner and fighting each other.
import { describe, expect, it } from 'vitest'
import { roles, type Role } from './data'
import { decks } from './decks'
import { presetsFor } from './look'
import { Sim } from './sim'
import { takeOff } from './takeoff'

function open(rivalry = 'on') {
  const sim = new Sim(
    11,
    { goal: 'open', rivalry, danger: 'normal' },
    { emit: () => {}, save: () => {}, load: () => undefined },
  )
  const enlist = (id: string, role: Role, extra = {}) => {
    sim.join(id, id.toUpperCase())
    sim.action(id, {
      type: 'enlist',
      faction: roles[role].faction,
      role,
      look: presetsFor(role)[0].look,
      tool: roles[role].tools[0],
      powers: roles[role].powers.slice(0, 2),
      ...extra,
    })
    takeOff(sim, id)
  }
  const run = (secs: number, until?: () => boolean) => {
    for (let i = 0; i < secs * 60 && !until?.(); i++) sim.tick(1 / 60)
  }
  const at = (id: string) => sim.players.get(id)!
  return { sim, enlist, run, at }
}
// The second player beams aboard the ship of the first.
function crew(rivalry?: string) {
  const g = open(rivalry)
  g.enlist('a', 'trooper')
  g.run(1)
  g.enlist('b', 'seer')
  g.run(1)
  const ship = g.at('a').own!
  if (g.at('b').place !== 'ship:' + ship) {
    g.sim.action('b', { type: 'crew', id: 'a' })
    g.run(7, () => g.at('b').place === 'ship:' + ship && !g.at('b').beam)
  }
  expect(g.at('b').place).toBe('ship:' + ship)
  return { ...g, ship }
}
describe('a shared ship', () => {
  it('has room for a pilot and a gunner at once', () => {
    const { sim, run, at, ship } = crew(),
      spot = sim.spots('ship:' + ship).find((s) => s.kind === 'gunner')!,
      b = at('b').actor
    if (!at('b').seat) {
      Object.assign(b, { x: spot.x, z: spot.z + 0.3, y: 0 })
      sim.action('b', { type: 'hold', key: 'spot:' + spot.id, on: true })
      run(3, () => !!at('b').seat)
    }
    expect(at('a').seat).toBe('pilot')
    expect(at('b').seat).toMatch(/^gun:/)
    const before = { ...sim.shipOf(ship)!.f }
    sim.action('b', { type: 'fly', thr: 1 })
    sim.action('b', { type: 'turret', d: [0, 0, -1], f: true })
    run(1)
    expect(Math.hypot(sim.shipOf(ship)!.f.x - before.x, sim.shipOf(ship)!.f.z - before.z)).toBeLessThan(400)
    expect(sim.view('b').me.seat).toMatch(/^gun:/)
  })
  it('sends the crew home when its owner leaves', () => {
    const { sim, run, at, ship } = crew()
    sim.leave('a')
    run(2)
    expect(sim.shipOf(ship)).toBeUndefined()
    const b = at('b')
    expect(b.place).not.toBe('ship:' + ship)
    expect(sim.view('b').me.ready).toBe(true)
    expect(Number.isFinite(b.actor.x + b.actor.y + b.actor.z)).toBe(true)
  })
  it('lets somebody leave and come back to a working ship', () => {
    const { sim, enlist, run, at } = crew()
    sim.leave('b')
    run(1)
    enlist('b', 'seer')
    run(1)
    expect(at('b').place).toMatch(/^ship:/)
    expect(sim.shipOf(at('b').own)).toBeTruthy()
    expect(sim.players.size).toBe(2)
  })
})
describe('fights between players', () => {
  const hit = (rivalry: string, other: Role, blast: boolean) => {
    const g = open(rivalry)
    g.enlist('a', 'trooper')
    g.enlist('b', other)
    g.run(1)
    const pad = { x: 0, z: 0 }
    for (const id of ['a', 'b']) {
      g.sim.beamTo(g.at(id), 'planet:solace', pad.x + (id === 'b' ? 3 : 0), pad.z)
      g.run(7, () => !g.at(id).beam)
    }
    const f = g.sim.field('planet:solace'),
      a = g.at('a').actor,
      b = g.at('b').actor,
      hp = b.hp
    expect(f.actors.get('b')).toBe(b)
    if (blast) f.blast(b.x, b.y + 1, b.z, 4, 40, a)
    else {
      Object.assign(b, { x: a.x + 3, y: a.y, z: a.z })
      a.aim = true
      f.shoot(a, 1, 0, 0, 'rifle', 1, { x: a.x + 1, y: a.y + 1.1, z: a.z })
    }
    g.run(0.4)
    return hp - b.hp > 0
  }
  it.each([
    ['on', 'cyborg', true],
    ['on', 'seer', false],
    ['off', 'cyborg', false],
    ['full', 'seer', true],
  ] as const)('with the option on "%s", a trooper hurting a %s is %s', (rivalry, other, yes) => {
    expect(hit(rivalry, other, false), 'a shot').toBe(yes)
    expect(hit(rivalry, other, true), 'an explosion').toBe(yes)
  })
  it('keeps rivals off a healthy ship', () => {
    const g = open()
    g.enlist('a', 'trooper')
    g.enlist('b', 'hunter')
    g.run(1)
    g.sim.action('b', { type: 'crew', id: 'a' })
    g.run(6)
    expect(g.at('b').place).not.toBe('ship:' + g.at('a').own)
    g.sim.action('b', { type: 'hold', key: 'board:' + g.at('a').own, on: true })
    g.run(4)
    expect(g.at('b').place).not.toBe('ship:' + g.at('a').own)
  })
})
describe('getting aboard', () => {
  const beside = (g: ReturnType<typeof open>, id: string, owner: string, off = 0) => {
    const p = g.at(id),
      s = g.sim.shipOf(g.at(owner).own)!,
      pad = decks[p.place.slice(8) as keyof typeof decks].pads![s.berth!.pad]
    Object.assign(p.actor, { x: pad.board.x + off, z: pad.board.z, y: 0 })
    return s.id
  }
  const land = (role: Role, second: Role, crew = true) => {
    const g = open()
    for (const [id, r] of [
      ['a', role],
      ['b', second],
    ] as const) {
      g.sim.join(id, id.toUpperCase())
      g.sim.action(id, {
        type: 'enlist',
        faction: roles[r].faction,
        role: r,
        look: presetsFor(r)[0].look,
        tool: roles[r].tools[0],
        powers: roles[r].powers.slice(0, 2),
        crew: id === 'b' && crew ? g.sim.crews.of('a')?.id : undefined,
      })
      g.run(0.5)
    }
    return g
  }
  const press = (g: ReturnType<typeof open>, id: string, key: string) =>
    g.sim.action(id, { type: 'hold', key, on: true })

  it.each(['seer', 'hunter', 'cyborg'] as const)(
    'takes a %s of the crew to the ship of a trooper',
    (role) => {
      const g = land('trooper', role),
        s = g.sim.shipOf(g.at('a').own)!
      if (!g.sim.crews.of('a')) g.sim.action('a', { type: 'crewmake', name: 'Us' })
      g.sim.action('b', { type: 'crewjoin', id: g.sim.crews.of('a')!.id })
      expect(g.sim.rival('a', 'b')).toBe(false)
      if (g.at('b').place === g.at('a').place) {
        beside(g, 'b', 'a')
        press(g, 'b', 'ship:' + s.id)
      } else press(g, 'b', 'ride')
      g.run(9, () => g.at('b').place === 'ship:' + s.id && !g.at('b').beam)
      expect(g.at('b').place).toBe('ship:' + s.id)
    },
  )
  it('survives a step out of reach during the hold', () => {
    const g = land('trooper', 'seer'),
      id = beside(g, 'a', 'a')
    press(g, 'a', 'ship:' + id)
    g.run(0.2)
    g.at('a').actor.x += 20
    g.run(0.2)
    beside(g, 'a', 'a')
    g.run(1, () => g.at('a').place === 'ship:' + id)
    expect(g.at('a').place).toBe('ship:' + id)
  })
  it('brings a crew member to a ship that already left', () => {
    const g = land('trooper', 'seer')
    takeOff(g.sim, 'a')
    if (!g.sim.crews.of('a')) g.sim.action('a', { type: 'crewmake', name: 'Us' })
    g.sim.action('b', { type: 'crewjoin', id: g.sim.crews.of('a')!.id })
    press(g, 'b', 'ride')
    g.run(9, () => g.at('b').place === 'ship:' + g.at('a').own && !g.at('b').beam)
    expect(g.at('b').place).toBe('ship:' + g.at('a').own)
  })
  it('pays every side of a crew for a finished mission', () => {
    const g = land('trooper', 'hunter')
    if (!g.sim.crews.of('a')) g.sim.action('a', { type: 'crewmake', name: 'Us' })
    g.sim.action('b', { type: 'crewjoin', id: g.sim.crews.of('a')!.id })
    const sim = g.sim as unknown as { advance(f: string, k: string, data?: string, n?: number): void },
      before = g.at('b').profile!.credits,
      job = g.sim.jobs.republic[0]
    for (let i = 0; i < 12 && g.sim.jobs.republic.includes(job); i++) {
      const s = job.steps[job.now]
      sim.advance('hunter', s.k, s.data, s.need)
    }
    expect(g.sim.jobs.republic).not.toContain(job)
    expect(g.at('b').profile!.credits).toBeGreaterThan(before)
    expect(g.at('a').profile!.credits).toBeGreaterThanOrEqual(job.pay)
  })
  it('keeps rivals outside the crew off the ship', () => {
    const g = open()
    g.enlist('a', 'trooper')
    g.enlist('b', 'hunter')
    if (g.sim.crews.of('b')) g.sim.action('b', { type: 'crewleave' })
    expect(g.sim.rival('a', 'b')).toBe(true)
  })
})
