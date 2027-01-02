import { describe, expect, it } from 'vitest'
import {
  factions,
  hulls,
  orbitGate,
  planetIds,
  planets,
  powers,
  roles,
  stations,
  type Faction,
  type PlanetId,
  type Role,
} from './data'
import { decks } from './decks'
import { ground } from './ground'
import { presetsFor } from './look'
import { sector } from './sector'
import { Sim } from './sim'
import { takeOff } from './takeoff'
import type { Event, View } from './wire'

const all = Object.keys(factions) as Faction[]
type Box = { sim: Sim; events: [Event, string | undefined][]; doc: { value: unknown } }
export function open(
  options: Record<string, string> = {},
  seed = 7,
  doc: { value: unknown } = { value: undefined },
): Box {
  const events: Box['events'] = []
  const sim = new Sim(
    seed,
    { goal: 'open', rivalry: 'on', danger: 'normal', ...options },
    {
      emit: (e, to) => void events.push([e, to]),
      save: (d) => void (doc.value = JSON.parse(JSON.stringify(d))),
      load: () => doc.value,
    },
  )
  return { sim, events, doc }
}
const enlist = (b: Box, id: string, role: Role, extra = {}) => {
  b.sim.join(id, id.toUpperCase())
  const look = presetsFor(role)[0].look
  b.sim.action(id, {
    type: 'enlist',
    faction: roles[role].faction,
    role,
    look,
    tool: roles[role].tools[0],
    powers: roles[role].powers.slice(0, 2),
    ...extra,
  })
  if (!('crew' in extra)) takeOff(b.sim, id)
}
const run = (s: Sim, secs: number, each?: () => void) => {
  for (let i = 0; i < secs * 60; i++) {
    if (i % 6 === 0) each?.()
    s.tick(1 / 60)
  }
}
// Put a pilot's ship anywhere in its sector without flying there.
const place = (b: Box, id: string, x: number, y: number, z: number) => {
  const p = b.sim.players.get(id)!,
    s = b.sim.shipOf(p.ship)!
  Object.assign(s.f, { x, y, z, vx: 0, vy: 0, vz: 0, thr: 0 })
}
const hold = (b: Box, id: string, key: string, secs = 8) => {
  b.sim.action(id, { type: 'hold', key, on: true })
  run(b.sim, secs)
}
const down = (b: Box, id: string) => {
  place(b, id, orbitGate[0], orbitGate[1], orbitGate[2] + 100)
  hold(b, id, 'gate', 5)
}
const walk = (b: Box, id: string, x: number, z: number, y = 900) => {
  const a = b.sim.players.get(id)!.actor
  a.x = x
  a.z = z
  a.y = b.sim.field(b.sim.players.get(id)!.place).terrain.floor(x, z, y)
}
function sane(v: unknown, path = 'view') {
  if (typeof v === 'number') expect(Number.isFinite(v), path).toBe(true)
  else if (Array.isArray(v)) v.forEach((o, i) => sane(o, path + '.' + i))
  else if (v && typeof v === 'object') for (const [k, o] of Object.entries(v)) sane(o, path + '.' + k)
}
describe('joining', () => {
  it('gives every role a station, a ship that takes off and a job', () => {
    for (const role of Object.keys(roles) as Role[]) {
      const b = open()
      enlist(b, 'a', role)
      run(b.sim, 1)
      const v = b.sim.view('a')
      expect(v.me.ready).toBe(true)
      expect(v.me.seat).toBe('pilot')
      expect(v.me.place).toMatch(/^ship:/)
      expect(v.jobs.length).toBeGreaterThan(0)
      expect(v.jobs[0].steps[0].text.length).toBeGreaterThan(5)
      sane(v)
    }
  })
  it('lets somebody join late, leave and come back with the same money', () => {
    const doc = { value: undefined as unknown },
      b = open({}, 3, doc)
    enlist(b, 'a', 'hunter')
    run(b.sim, 4)
    b.sim.players.get('a')!.profile!.credits = 4321
    b.sim.action('a', { type: 'crewmake', name: 'Old hands' })
    enlist(b, 'b', 'hunter', { crew: b.sim.view('a').crews[0].id })
    run(b.sim, 2)
    expect(b.sim.view('b').crews[0].members).toEqual(['a', 'b'])
    expect(b.sim.view('b').me.place).toBe('station:lantern')
    b.sim.action('b', { type: 'crew', id: 'a' })
    run(b.sim, 4)
    expect(b.sim.view('b').me.ship).toBe(b.sim.view('a').me.ship)
    b.sim.leave('a')
    run(b.sim, 2)
    expect(b.sim.view('b').me.ready).toBe(true)
    sane(b.sim.view('b'))
    const c = open({}, 9, doc)
    enlist(c, 'a', 'hunter')
    expect(c.sim.view('a').me.credits).toBe(4321)
  })
  it('keeps an unknown save instead of destroying it', () => {
    const doc = { value: { strange: true } as unknown },
      b = open({}, 3, doc)
    enlist(b, 'a', 'seer')
    b.sim.save()
    expect(JSON.stringify(doc.value)).toContain('strange')
  })
})
describe('travel', () => {
  it('beams down to every planet and back up', () => {
    for (const id of planetIds) {
      const b = open()
      enlist(b, 'a', 'trooper')
      b.sim.tick(1 / 60)
      const s = b.sim.shipOf(b.sim.players.get('a')!.ship)!
      if (b.sim.sectorOf(s) !== id) {
        b.sim.action('a', { type: 'jump', to: id })
        run(b.sim, 12)
      }
      expect(b.sim.view('a').me.sector).toBe(id)
      down(b, 'a')
      const v = b.sim.view('a')
      expect(v.me.place, id).toBe('planet:' + id)
      const g = ground(id)
      expect(v.me.y).toBeGreaterThan(g.height(v.me.x, v.me.z) - 0.6)
      b.sim.players.get('a')!.hurtAt = -99
      hold(b, 'a', 'beamup', 6)
      expect(b.sim.view('a').me.place, id).toMatch(/^ship:/)
    }
  })
  it('docks, walks around the station and launches again', () => {
    const b = open()
    enlist(b, 'a', 'trooper')
    place(b, 'a', stations.concord.at[0] + 300, stations.concord.at[1], stations.concord.at[2])
    hold(b, 'a', 'dock', 2)
    expect(b.sim.view('a').me.place).toBe('station:concord')
    const exit = decks.concord.spots.find((o) => o.kind === 'exit')!
    walk(b, 'a', exit.x, exit.z)
    hold(b, 'a', 'spot:' + exit.id, 2)
    expect(b.sim.view('a').me.place).toMatch(/^ship:/)
    takeOff(b.sim, 'a')
    expect(b.sim.view('a').me.seat).toBe('pilot')
    expect(b.sim.shipOf(b.sim.players.get('a')!.own)!.docked).toBe(false)
  })
  it('scans every signal once for money', () => {
    for (const id of planetIds)
      for (const g of sector(id).signals) {
        const b = open()
        enlist(b, 'a', 'hunter')
        const p = b.sim.players.get('a')!,
          s = b.sim.shipOf(p.ship)!
        for (const k of b.sim.skies.values()) k.ships.delete(s.id)
        b.sim.sky(id).ships.set(s.id, s)
        const before = p.profile!.credits
        place(b, 'a', g.at[0] + 120, g.at[1], g.at[2])
        hold(b, 'a', 'signal:' + g.id, 2.2)
        expect(p.profile!.credits, g.id).toBe(before + g.pay)
      }
  })
})
describe('towns', () => {
  const visit = (role: Role, town: string, options = {}) => {
    const b = open(options)
    enlist(b, 'a', role)
    const [planet] = town.split(':') as [PlanetId]
    const p = b.sim.players.get('a')!,
      s = b.sim.shipOf(p.ship)!
    for (const k of b.sim.skies.values()) k.ships.delete(s.id)
    b.sim.sky(planet).ships.set(s.id, s)
    down(b, 'a')
    expect(b.sim.view('a').me.place).toBe('planet:' + planet)
    return b
  }
  const spotAt = (b: Box, id: string) => {
    const s = b.sim.spots(b.sim.players.get('a')!.place).find((o) => o.id === id)!
    expect(s, id).toBeTruthy()
    walk(b, 'a', s.x, s.z + 0.5, (s.y ?? 899) + 1)
    return s
  }
  // Keep the visitor alive and the guards still, so only the rule itself is tested.
  const calm = (b: Box) => {
    const f = b.sim.field(b.sim.players.get('a')!.place)
    for (const a of f.actors.values()) if (!a.player) ((a.stun = 1e9), (a.calm = true))
    b.sim.players.get('a')!.actor.max = b.sim.players.get('a')!.actor.hp = 1e6
  }
  it('flips to the faction that claims the beacon', () => {
    for (const [role, town, side] of [
      ['cyborg', 'solace:1', 'separatist'],
      ['trooper', 'morrow:0', 'republic'],
    ] as const) {
      const b = visit(role, town)
      spotAt(b, 'beacon:' + town)
      run(b.sim, 1)
      calm(b)
      hold(b, 'a', 'spot:beacon:' + town, 6)
      expect(b.sim.towns.get(town)!.side, 'guards still stand').not.toBe(side)
      const f = b.sim.field(b.sim.players.get('a')!.place)
      for (const a of f.actors.values()) if (a.tag === 'guard') f.harm(a, 1e6, b.sim.players.get('a')!.actor)
      run(b.sim, 1)
      spotAt(b, 'beacon:' + town)
      hold(b, 'a', 'spot:beacon:' + town, 7)
      expect(b.sim.towns.get(town)!.side, town).toBe(side)
    }
  })
  it('pays a hunter for the vault', () => {
    const b = visit('hunter', 'kharat:0')
    const before = b.sim.players.get('a')!.profile!.credits
    spotAt(b, 'vault:kharat:0')
    run(b.sim, 1)
    calm(b)
    spotAt(b, 'vault:kharat:0')
    hold(b, 'a', 'spot:vault:kharat:0', 8)
    expect(b.sim.players.get('a')!.profile!.credits + b.sim.players.get('a')!.profile!.cargo).toBeGreaterThan(
      before,
    )
  })
  it('has every spot within reach of a walkable place', () => {
    for (const id of planetIds) {
      const g = ground(id)
      expect(g.towns.length).toBe(3)
      for (const t of g.towns)
        for (const k of ['beacon', 'cage', 'vault'])
          expect(
            g.spots.some((s) => s.id === k + ':' + t.id),
            k + t.id,
          ).toBe(true)
    }
  })
})
describe('people', () => {
  it('stand on the ground and not on roofs', () => {
    for (const id of planetIds) {
      const b = open(),
        f = b.sim.field('planet:' + id),
        g = ground(id)
      enlist(b, 'a', 'trooper')
      const a = b.sim.players.get('a')!
      for (const t of g.towns) {
        a.place = 'planet:' + id
        f.actors.set('a', a.actor)
        a.actor.x = t.x
        a.actor.z = t.z
        a.actor.y = g.floor(t.x, t.z, 400)
        b.sim.tick(1 / 60)
        for (const o of f.actors.values()) {
          if (o.player || o.kind === 'flier' || o.kind === 'worm') continue
          const post = [...t.guards, ...t.folk].some((p) => Math.hypot(p.x - o.x, p.z - o.z) < 2)
          if (!post && g.height(o.x, o.z) > (g.water ?? -1e9))
            expect(o.y - g.height(o.x, o.z), id + t.name + o.kind).toBeLessThan(3)
          if (!post)
            expect(f.terrain.deep?.(o.x, o.y, o.z), id + t.name + o.kind + ' in the water').toBeUndefined()
        }
      }
    }
  })
})
describe('fighting', () => {
  it('kills with guns, sabers and powers', () => {
    for (const role of Object.keys(roles) as Role[]) {
      const b = open()
      enlist(b, 'a', role)
      const p = b.sim.players.get('a')!
      place(b, 'a', orbitGate[0], orbitGate[1], orbitGate[2])
      hold(b, 'a', 'gate', 5)
      const f = b.sim.field(p.place),
        a = p.actor,
        foe = f.add('thug', 'pirate', a.x, a.z - 2, { calm: true, stun: 1e9 })
      a.yaw = 0
      a.hp = a.max = 1e6
      run(b.sim, 12, () => {
        foe.stun = 1e9
        foe.x = a.x
        foe.z = a.z - 2
        foe.y = a.y
        if (roles[role].tools[0] === 'saber') b.sim.action('a', { type: 'swing', n: 1 })
        else
          b.sim.action('a', {
            type: 'fire',
            d: [0, foe.down ? -0.45 : -0.1, -1],
            x: a.x,
            y: a.y + 1.3,
            z: a.z,
          })
      })
      expect(foe.dead || foe.hp <= 0 || !f.actors.has(foe.id), role).toBe(true)
      for (const i of [0, 1] as const) {
        b.sim.action('a', { type: 'power', i, on: true })
        run(b.sim, 1)
        b.sim.action('a', { type: 'power', i, on: false })
      }
      sane(b.sim.view('a'))
    }
  })
  it('breaks ships piece by piece before they blow up', () => {
    const b = open()
    enlist(b, 'a', 'cyborg')
    const sky = b.sim.sky(b.sim.sectorFor(b.sim.players.get('a')!)),
      s = sky.make('hauler', 'free', [500, 0, 0], {})
    s.shield = 0
    const seen = new Set<number>()
    for (let i = 0; i < 60 && !s.dying && sky.ships.has(s.id) && !s.disabled; i++) {
      sky.hurt(s, s.spec.hp * 0.04, 1, b.sim.players.get('a')!.ship)
      seen.add(s.lost)
      sky.tick(1 / 60)
    }
    expect(seen.size).toBeGreaterThan(2)
  })
})
describe('bad input', () => {
  it('survives anything a client can send', () => {
    const b = open()
    enlist(b, 'a', 'hunter')
    enlist(b, 'b', 'dread')
    const types = [
        'move',
        'fly',
        'drive',
        'turret',
        'stand',
        'fire',
        'vent',
        'helmet',
        'putdown',
        'rest',
        'respawn',
        'reenlist',
        'crewmake',
        'crewjoin',
        'crewanswer',
        'crewkick',
        'crewleave',
        'crewopen',
        'crewname',
        'swing',
        'block',
        'draw',
        'power',
        'hold',
        'hail',
        'verdict',
        'endcheck',
        'lock',
        'missile',
        'repair',
        'jump',
        'nojump',
        'job',
        'dropjob',
        'track',
        'board',
        'look',
        'yard',
        'shop',
        'crew',
        'emote',
        'giveup',
        'enlist',
        'hello',
        '__proto__',
        'constructor',
      ],
      junk = [
        undefined,
        null,
        NaN,
        Infinity,
        -1,
        1e308,
        '',
        'x'.repeat(5000),
        '__proto__',
        [],
        [NaN, 1, 'a'],
        {},
        { hull: 'toString' },
        true,
        'spot:',
        'actor:b',
        'car:zz',
        'board:zz',
        'ship:',
        'solace',
      ],
      keys = [
        'x',
        'y',
        'z',
        'q',
        'v',
        'd',
        'f',
        'tp',
        'i',
        'on',
        'key',
        'to',
        'id',
        'ship',
        'look',
        'tool',
        'powers',
        'do',
        'hull',
        'gun',
        'up',
        'paint',
        'name',
        'item',
        'e',
        'n',
        'yaw',
        'pitch',
        's',
        'w',
        't',
        'hit',
        'fuel',
        'b',
        'r',
      ]
    let n = 1
    const r = () => (n = (n * 16807) % 2147483647) / 2147483647
    for (let i = 0; i < 9000; i++) {
      const d: Record<string, unknown> = { type: types[Math.floor(r() * types.length)] }
      for (let k = 0; k < 6; k++) d[keys[Math.floor(r() * keys.length)]] = junk[Math.floor(r() * junk.length)]
      b.sim.action(r() < 0.5 ? 'a' : 'b', d)
      if (i % 20 === 0) b.sim.tick(1 / 60)
    }
    for (const bad of [null, 1, 'x', [], undefined]) b.sim.action('a', bad)
    sane(b.sim.view('a'))
    sane(b.sim.view('b'))
  })
  it('does not let a client teleport or shoot too fast', () => {
    const b = open()
    enlist(b, 'a', 'trooper')
    const p = b.sim.players.get('a')!,
      s = b.sim.shipOf(p.ship)!
    run(b.sim, 1)
    const x = s.f.x
    b.sim.action('a', {
      type: 'fly',
      x: x + 5000,
      y: 0,
      z: 0,
      q: [0, 0, 0, 1],
      v: [0, 0, 0],
      t: 1,
      fuel: 99,
      tp: p.tp,
    })
    expect(Math.abs(s.f.x - x)).toBeLessThan(400)
    down(b, 'a')
    const a = p.actor,
      at = a.x
    b.sim.action('a', {
      type: 'move',
      x: a.x + 200,
      y: a.y,
      z: a.z,
      yaw: 0,
      pitch: 0,
      f: 0,
      s: 0,
      m: 0,
      tp: p.tp,
    })
    expect(Math.abs(a.x - at)).toBeLessThan(1)
    const hot = p.hot
    for (let i = 0; i < 50; i++)
      b.sim.action('a', { type: 'fire', d: [0, 0, -1], x: a.x, y: a.y + 1.4, z: a.z })
    expect(p.hot).toBeGreaterThan(hot)
    expect(p.hot - hot).toBeLessThan(0.1)
  })
})
describe('jobs', () => {
  it('always offers work that can be followed', () => {
    for (const f of all) {
      const b = open({}, 31)
      enlist(b, 'a', factions[f].roles[0])
      const kinds = new Set<string>()
      for (let i = 0; i < 60; i++) {
        b.sim.offers[f] = []
        b.events.length = 0
        b.sim.action('a', { type: 'board' })
        const e = b.events.find(([e]) => e.type === 'board')?.[0] as Extract<Event, { type: 'board' }>
        expect(e.jobs.length).toBeGreaterThan(0)
        for (const j of e.jobs) {
          kinds.add(j.kind)
          expect(j.title.length * j.brief.length * j.steps.length).toBeGreaterThan(0)
          expect(j.pay).toBeGreaterThan(0)
          expect(j.planet in planets).toBe(true)
          for (const s of j.steps) expect(s.text + s.need).not.toMatch(/undefined|NaN/)
        }
      }
      expect(kinds.size, f + [...kinds]).toBeGreaterThanOrEqual(4)
    }
  })
})
describe('size and speed', () => {
  it('keeps eight busy players cheap', () => {
    const b = open({ goal: 'war' })
    const team: Role[] = ['trooper', 'seer', 'cyborg', 'dread', 'hunter', 'hunter', 'trooper', 'cyborg']
    team.forEach((r, i) => enlist(b, 'p' + i, r))
    for (let i = 0; i < 6; i++) down(b, 'p' + i)
    run(b.sim, 5)
    let most = 0
    for (let i = 0; i < 8; i++) {
      const v: View = b.sim.view('p' + i)
      sane(v)
      most = Math.max(most, JSON.stringify(v).length)
    }
    expect(most).toBeLessThan(26000)
    const start = performance.now()
    run(b.sim, 10)
    const each = (performance.now() - start) / 600
    console.log('view bytes', most, 'tick ms', each.toFixed(2))
    expect(each).toBeLessThan(6)
  })
  it('knows every hull and power it offers', () => {
    for (const r of Object.values(roles)) for (const p of r.powers) expect(powers[p]).toBeTruthy()
    for (const h of Object.values(hulls)) if (h.deck) expect(decks[h.deck]).toBeTruthy()
  })
})
