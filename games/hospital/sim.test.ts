import { describe, expect, it } from 'vitest'
import { clueKeys, cond, conditions, illnesses, type Illness } from './data'
import { blocked, sites, spots, stations, local, seats } from './map'
import { goals } from './goals'
import { route } from './nav'
import { Doctor } from './pilot'
import { Sim, type View } from './sim'

const opts = { shift: 'day', level: 'normal', staff: '1' }
const act = (type: string, key = '') => ({ type, key, id: '', n: 0 })
function crew(sim: Sim, n: number, slow = 1.2, wobble = 0) {
  const claims = new Map<string, string>()
  return Array.from({ length: n }, (_, i) => {
    const id = 'doc' + 'x'.repeat(i)
    sim.join(id, 'Doc ' + i)
    return new Doctor(id, (a) => sim.action(id, a), claims, slow, wobble)
  })
}
function run(sim: Sim, docs: Doctor[], seconds: number, until?: (v: View) => boolean) {
  let views: View[] = []
  for (let i = 0; i < seconds * 60; i++) {
    // Snapshots reach players at a lower rate than the simulation. The operation itself is predicted.
    if (i % 6 === 0) views = docs.map((d) => sim.view(d.id))
    docs.forEach((d, n) => d.step(views[n]))
    sim.tick(1 / 60, (id) => docs.find((d) => d.id === id)?.keys ?? [])
    if (until && i % 6 === 0 && until(sim.view(docs[0]?.id ?? ''))) return true
  }
  return false
}
const quiet = (sim: Sim) => {
  // Without a clock there are no random arrivals or events, and the shift never ends.
  Object.assign(sim, { clock: NaN, phase: 'open' })
  return sim
}
describe('floor plan', () => {
  it('connects every bed, station, seat and door', () => {
    for (const s of sites) expect(route(spots.street, local(s, 1, 0)), s.id).toBeLessThan(160)
    for (const s of stations) {
      expect(blocked(s.x, s.z, 0.28), s.id).toBe(false)
      expect(route(spots.spawn, s), s.id).toBeLessThan(120)
    }
    for (const s of seats)
      expect(
        route(spots.street, { x: s.x - Math.sin(s.yaw) * 0.8, z: s.z - Math.cos(s.yaw) * 0.8 }),
      ).toBeLessThan(90)
    for (const s of Object.values(spots.broken)) expect(blocked(s.x, s.z, 0.28)).toBe(false)
  })
})
describe('cases', () => {
  it('gives every illness a unique set of clues', () => {
    const all = illnesses.map((k) => clueKeys.map((c) => cond(k).clues[c]).join())
    expect(new Set(all).size).toBe(all.length)
  })
  it.each(Object.keys(conditions) as Illness[])('%s is cured from the front door to the exit', (ill) => {
    const sim = quiet(new Sim(7, opts)),
      docs = crew(sim, 1, 0.6)
    sim.arrive(ill)
    expect(run(sim, docs, 320, (v) => v.cured === 1)).toBe(true)
    expect(sim.lost + sim.left).toBe(0)
    expect(sim.earned).toBeGreaterThan(conditions[ill].pay * 0.6)
  })
  it('reveals known conditions on arrival and allows a doctor to reconsider a bad order', () => {
    const sim = quiet(new Sim(7, opts)),
      docs = crew(sim, 1, 0.3)
    const p = sim.arrive('arm')!
    expect(p.known).toBe('arm')
    expect(run(sim, docs, 90, (v) => v.run?.op.kind === 'exam')).toBe(true)
    const rep = sim.rep
    const order = { ...act('order', 'rx'), id: p.id }
    sim.action('doc', { ...order, id: 'other' })
    expect(p.struck).toEqual([])
    sim.action('doc', order)
    const hp = p.hp
    expect(p.struck).toContain('rx')
    expect(hp).toBeLessThan(75)
    expect(sim.rep).toBeLessThan(rep)
    sim.action('doc', order)
    expect(p.hp).toBe(hp)
    sim.action('doc', { ...order, key: 'minor' })
    expect(p.need).toEqual(['cast'])
    expect(run(sim, docs, 240, () => sim.cured === 1)).toBe(true)
  })
  it('a harmful order can kill a vulnerable patient and releases the bed and doctor', () => {
    const sim = quiet(new Sim(7, opts)),
      docs = crew(sim, 1, 0.3)
    const p = sim.arrive('cold')!
    expect(run(sim, docs, 90, (v) => v.run?.op.kind === 'exam')).toBe(true)
    p.hp = 40
    sim.action('doc', { ...act('order', 'surgery'), id: p.id })
    expect(sim.patients).toHaveLength(0)
    expect(sim.view('doc').deaths).toBe(1)
    expect(sim.view('doc').run).toBeUndefined()
    expect(sim.cured).toBe(0)
    expect(sim.crew.get('doc')!.body.lock).toBe(false)
  })
  it('punishes the wrong pill and an allergy', () => {
    const sim = quiet(new Sim(3, opts))
    sim.join('a', 'A')
    const p = sim.arrive('cold')!,
      c = sim.crew.get('a')!
    Object.assign(p, {
      stage: 'site',
      site: 'exam1',
      x: -8.2,
      z: 3.5,
      known: 'cold',
      need: ['rx'],
      hp: 80,
      allergy: 0,
    })
    c.body.x = -8.2
    c.body.z = 2.6
    c.carry = { kind: 'med', med: 8, dose: 1 }
    sim.action('a', act('use', 'E'))
    expect(p.hp).toBe(68)
    expect(p.need[0]).toBe('rx')
    c.carry = { kind: 'med', med: 0, dose: 1 }
    sim.action('a', act('use', 'E'))
    expect(p.hp).toBe(33)
    c.carry = { kind: 'med', med: 7, dose: Math.round(p.weight / 20) }
    sim.action('a', act('use', 'E'))
    expect(sim.cured).toBe(1)
  })
  it('turns neglect into a collapse, then a transfer, never worse', () => {
    const sim = quiet(new Sim(3, { ...opts, staff: '0' }))
    sim.join('a', 'A')
    const p = sim.arrive('heart')!
    p.hp = 1
    run(sim, [], 30)
    expect(p.arrest).toBeGreaterThan(0)
    run(sim, [], 90)
    expect(sim.lost).toBe(1)
    expect(sim.patients).toHaveLength(0)
  })
})
describe('events', () => {
  it.each(['ambulance', 'crash', 'power', 'outbreak', 'vip', 'broken'] as const)(
    '%s starts and resolves',
    (kind) => {
      const sim = quiet(new Sim(11, { ...opts, staff: '2' })),
        docs = crew(sim, 2, 0.6)
      expect(sim.trigger(kind)).toBe(true)
      expect(sim.view('doc').event?.kind).toBe(kind)
      run(sim, docs, 9)
      const done = run(
        sim,
        docs,
        330,
        (v) => !v.dark && !v.broken && !v.outbreak && !v.patients.length && sim.time > 12,
      )
      expect(done).toBe(true)
      expect(sim.lost).toBe(0)
    },
  )
  it('sends a sleepwalker out of bed and back', () => {
    const sim = quiet(new Sim(11, { ...opts, staff: '0' })),
      docs = crew(sim, 1, 0.4)
    const p = sim.arrive('bump')!
    run(sim, docs, 200, () => p.stage === 'site' && p.need[0] === 'rest')
    expect(sim.trigger('sleepwalk')).toBe(true)
    expect(p.stage).toBe('roam')
    expect(run(sim, docs, 90, () => p.stage === 'site' && !p.asleep)).toBe(true)
  })
  it('lets a waiting patient collapse and be saved on the floor', () => {
    const sim = quiet(new Sim(11, { ...opts, staff: '0' })),
      docs = crew(sim, 1, 0.4)
    const p = sim.arrive('cold')!
    run(sim, [], 40)
    expect(sim.trigger('collapse')).toBe(true)
    expect(p.pose).toBe('floor')
    expect(run(sim, docs, 120, () => p.arrest === 0)).toBe(true)
  })
})
describe('shifts', () => {
  const shift = (n: number, seed: number, options: Record<string, string>, slow: number, wobble: number) => {
    const sim = new Sim(seed, options),
      docs = crew(sim, n, slow, wobble)
    const limit = sim.length + 90
    run(sim, docs, limit, (v) => !!v.over)
    return sim
  }
  it('is fair for one player with one nurse', () => {
    const list = [1, 2].map((s) => shift(1, s, opts, 2, 0.012).over!)
    for (const o of list) {
      expect(o.stars).toBeGreaterThanOrEqual(3)
      expect(o.cured).toBeGreaterThanOrEqual(5)
    }
  })
  it('keeps four players busy and rewards them', () => {
    const o = shift(4, 5, { ...opts, shift: 'short' }, 2, 0.012).over!
    expect(o.stars).toBeGreaterThanOrEqual(3)
    expect(o.points.every((p) => p.points > 100)).toBe(true)
  })
  it('does not reward an idle crew', () => {
    const sim = new Sim(2, { shift: 'short', level: 'normal', staff: '0' })
    sim.join('a', 'A')
    run(sim, [], 460, (v) => !!v.over)
    expect(sim.over?.stars).toBe(0)
  })
})
describe('people come and go', () => {
  it('frees the patient and saves the operation when a surgeon leaves', () => {
    const sim = quiet(new Sim(7, { ...opts, staff: '0' })),
      docs = crew(sim, 1, 0.3)
    const p = sim.arrive('appendix')!
    expect(run(sim, docs, 200, (v) => v.run?.op.kind === 'appendix' && v.run.op.at >= 2)).toBe(true)
    sim.join('b', 'B')
    sim.leave('doc')
    expect(sim.runs.size).toBe(0)
    expect(p.saved?.at).toBeGreaterThanOrEqual(2)
    const helper = new Doctor('b', (a) => sim.action('b', a), new Map(), 0.3)
    expect(run(sim, [helper], 200, () => sim.cured === 1)).toBe(true)
  })
  it('promotes the assistant when the surgeon leaves', () => {
    const sim = quiet(new Sim(7, { ...opts, staff: '0' })),
      docs = crew(sim, 2, 0.3)
    sim.arrive('appendix')
    expect(run(sim, docs, 200, (v) => !!v.run?.aides.length && v.run.op.kind === 'appendix')).toBe(true)
    const r = [...sim.runs.values()][0],
      other = r.aides[0]
    sim.leave(r.doc)
    expect(r.doc).toBe(other)
    expect(
      run(
        sim,
        docs.filter((d) => d.id === other),
        200,
        () => sim.cured === 1,
      ),
    ).toBe(true)
  })
  it('restores a player who reconnects and lets others join late', () => {
    const sim = new Sim(7, opts)
    sim.join('a', 'A')
    sim.crew.get('a')!.stats.points = 90
    const i = sim.crew.get('a')!.i
    sim.leave('a')
    run(sim, [], 40)
    sim.join('b', 'B')
    sim.join('a', 'A')
    expect(sim.crew.get('a')!.stats.points).toBe(90)
    expect(sim.crew.get('a')!.i).toBe(i)
    expect(sim.view('b').me!.prompts).toBeDefined()
    expect(sim.view('stranger').me).toBeUndefined()
  })
})
describe('hostile input', () => {
  it('ignores nonsense and keeps running', () => {
    const sim = quiet(new Sim(7, opts))
    sim.join('a', 'A')
    sim.arrive('heart', { mystery: true })
    const keys = [
      '',
      'E',
      'Q',
      '1,NaN,2,3,4',
      '1e9,1,1,1,1',
      'x'.repeat(64),
      'heart',
      'nurse',
      '__proto__',
      '-5,0,0,0,0',
    ]
    for (const type of ['walk', 'hand', 'use', 'quit', 'order', 'buy', 'open', 'nope'])
      for (const key of keys) for (const id of ['a', 'ghost']) sim.action(id, act(type, key))
    run(sim, [], 2)
    expect(sim.money).toBe(300)
    expect(sim.patients[0].known).toBe('')
  })
  it('does not walk faster than real time when packets are flooded', () => {
    const sim = quiet(new Sim(7, opts))
    sim.join('a', 'A')
    let seq = 0
    const from = { ...sim.crew.get('a')!.body }
    for (let t = 0; t < 60; t++) {
      for (let k = 0; k < 40; k++) sim.action('a', act('walk', ++seq + ',0,1,0,1'))
      sim.tick(1 / 60)
    }
    const b = sim.crew.get('a')!.body
    expect(Math.hypot(b.x - from.x, b.z - from.z)).toBeLessThan(7)
  })
  it.each(['heart', 'ear', 'lens', 'numb', 'numbLeg'] as const)('requires a focused check for %s', (ill) => {
    const sim = quiet(new Sim(7, opts)),
      docs = crew(sim, 1, 0.3)
    const p = sim.arrive(ill, { mystery: true })!
    expect(run(sim, docs, 90, (v) => v.run?.op.kind === 'exam')).toBe(true)
    sim.action('doc', { ...act('order', 'rx'), id: p.id })
    expect(p.struck).toEqual([])
    expect(p.known).toBe('')
    expect(run(sim, docs, 60, () => !!p.known)).toBe(true)
    expect(Object.keys(p.clues)).toHaveLength(1)
  })
})
describe('cost', () => {
  it('steps quickly and sends small views', () => {
    const sim = new Sim(5, { ...opts, staff: '2' }),
      docs = crew(sim, 6)
    run(sim, docs, 60)
    for (let i = 0; i < 8; i++) sim.arrive()
    const start = performance.now()
    run(sim, [], 10)
    expect((performance.now() - start) / 600).toBeLessThan(1)
    expect(JSON.stringify(sim.view('doc')).length).toBeLessThan(16000)
  })
})
describe('goal bar', () => {
  it('always has advice, a few controls and three medals', () => {
    const read = (state?: View) => goals({ state, id: 'doc', options: opts, now: 0 })
    const sim = new Sim(9, opts),
      docs = crew(sim, 1, 0.4)
    expect(read().medals).toHaveLength(3)
    const said = new Set<string>()
    run(sim, docs, 240, (v) => {
      const g = read(v)
      said.add(g.next)
      return g.next.includes('undefined') || g.medals.length !== 3 || g.controls.length > 7
    })
    expect([...said].some((s) => s.includes('undefined'))).toBe(false)
    expect(said.size).toBeGreaterThan(5)
    expect(read(sim.view('doc')).medals[0][2]).toBe(true)
  })
})

it('keeps the players-only setting when someone tries to hire a nurse at the desk', () => {
  const s = new Sim(7, { ...opts, staff: '0' })
  s.join('doc', 'Doctor')
  const desk = stations.find((q) => q.id === 'desk')!
  const doc = s.crew.get('doc')!
  Object.assign(doc.body, { x: desk.x, z: desk.z })
  const before = s.money
  s.action('doc', act('buy', 'nurse'))
  expect(s.nurses).toHaveLength(0)
  expect(s.money).toBe(before)
})
