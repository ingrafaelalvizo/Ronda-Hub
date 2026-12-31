import { describe, expect, it } from 'vitest'
import { Bot, type Pace } from './bot'
import { jobs, kinds, levels, slots, tables, type JobId, type Level } from './data'
import { verdict, type Ending } from './inspect'
import { act, boltsOf, touch, type Op, type State } from './rules'
import { plan } from './plan'
import server, { readSave } from './server'
import { Sim, broughtIn, limitFor, schedule } from './sim'

const dt = 1 / 60
type Setup = { level?: Level; crew?: number; seed?: number; pace?: Pace; roles?: string }
function shop(list: JobId[], { level = 'normal', crew = 1, seed = 7, roles = 'on' }: Setup = {}) {
  const sim = new Sim(seed, { shift: 1, level, roles })
  sim.s = broughtIn(seed, 0, 1, list, level, {})
  for (let i = 0; i < crew; i++) sim.join('p' + i, 'P' + i)
  return sim
}
const run = (sim: Sim, secs: number) => {
  for (let i = 0; i < secs * 60; i++) sim.tick(dt)
}
function open(list: JobId[], o: Setup = {}) {
  const sim = shop(list, o)
  run(sim, 6.2)
  expect(sim.s.phase).toBe('work')
  return sim
}
function repair(list: JobId[], o: Setup = {}) {
  const sim = shop(list, o),
    bots = Object.keys(sim.s.crew).map((id) => new Bot(sim, id, o.pace))
  for (let i = 0; i < 60 * 1500 && sim.s.phase !== 'report'; i++) {
    for (const b of bots) b.step()
    sim.tick(dt)
  }
  return sim.done[0]
}
const names = Object.keys(jobs) as JobId[]
const loosen = (s: State, key: string, v = 0.2) => boltsOf(key).forEach((b) => (s.bolts[b] = v))

describe('every order fits the clock', () => {
  it.each(names)('%s: a careful mechanic gets five stars with time to spare', (job) => {
    for (const level of ['easy', 'normal', 'hard'] as const) {
      const d = repair([job], { level })
      expect(
        d.verdict.faults.map((f) => f.text),
        level,
      ).toEqual([])
      expect(d.verdict.fx).toBe('purr')
      expect(d.verdict.stars).toBe(5)
      // Hard leaves about a third of the clock, easy much more.
      expect(d.used / d.limit, level).toBeLessThan({ easy: 0.5, normal: 0.6, hard: 0.72 }[level])
    }
  })
  it('hands at two thirds of that speed still beat the hardest order', () => {
    const d = repair(['engine', 'tyre'], { level: 'hard', pace: { hands: 0.66, think: 0.6 } })
    expect(d.verdict.fx).toBe('purr')
    expect(d.used).toBeLessThan(d.limit)
  })
  it('dawdling runs out of time and the car leaves broken', () => {
    const d = repair(['engine'], { level: 'hard', pace: { hands: 0.22, think: 4 } })
    expect(d.used).toBeCloseTo(d.limit, 0)
    expect(d.verdict.fx).not.toBe('purr')
    expect(d.verdict.stars).toBeLessThan(3)
  })
  it.each([2, 3, 4, 5, 6])('a crew of %i with separate jobs finishes together', (crew) => {
    for (const list of [['engine'], ['brakes', 'oil']] as JobId[][]) {
      const d = repair(list, { crew })
      expect(d.verdict.faults.map((f) => f.text)).toEqual([])
      expect(d.used).toBeLessThan(d.limit * 0.8)
    }
  })
})

describe('shifts and crew', () => {
  it('plans the promised number of cars and always ends on the engine swap', () => {
    for (let seed = 1; seed < 40; seed++)
      for (const of of [1, 3, 5]) {
        const plan = schedule(seed, of)
        expect(plan).toHaveLength(of)
        expect(plan.at(-1)).toContain('engine')
        for (const l of plan) expect(new Set(l).size).toBe(l.length)
      }
  })
  it('gives every crew size all abilities, with a different job for each', () => {
    for (let n = 2; n <= 6; n++) {
      expect(new Set(tables[n].map((s) => s[0])).size).toBe(n)
      expect(new Set(tables[n].flatMap((s) => s.slice(1))).size).toBe(9)
      expect(tables[n].find((s) => s.includes('read'))).not.toContain('turn')
    }
  })
  it('shows the numbers only to the one with the manual', () => {
    const sim = open(['engine'], { crew: 3 })
    const views = Object.keys(sim.s.crew).map((id) => sim.view(id))
    expect(views.filter((v) => v.read)).toHaveLength(1)
    for (const v of views) {
      expect(Object.keys(v.spec).length > 0).toBe(v.read)
      expect(v.fire.length > 0).toBe(v.read)
      expect(JSON.stringify(v).length).toBeLessThan(24000)
    }
    expect(views.filter((v) => v.scan.length)).toHaveLength(1)
  })
  it('roles off lets everybody do everything', () => {
    const sim = open(['tyre'], { crew: 3, roles: 'off' })
    for (const c of Object.values(sim.s.crew)) expect(c.role).toBe('all')
  })
  it('passes jobs on when somebody leaves, drops what they held and takes late joiners', () => {
    const sim = open(['tyre'], { crew: 3 }),
      { crew, parts } = sim.s
    const magnet = Object.values(crew).find((c) => c.role === 'magnet')!
    act(sim.s, magnet.id, ['grab', 't0'])
    expect(parts.t0.by).toBe(magnet.id)
    sim.leave(magnet.id)
    expect(parts.t0.by).toBe('')
    const verbs = new Set(Object.values(sim.s.crew).flatMap((c) => c.verbs))
    expect(verbs.size).toBe(9)
    sim.join('late', 'Late')
    expect(new Set(Object.values(sim.s.crew).map((c) => c.role)).size).toBe(3)
    run(sim, 1)
    expect(sim.view('late').crew.late).toBeDefined()
    // Coming back under the same id works as well.
    sim.leave('late')
    sim.join('late', 'Late')
    expect(sim.view('late').ack).toBe(0)
    for (const id of Object.keys(sim.s.crew)) sim.leave(id)
    run(sim, 1)
  })
  it('rotates the jobs with the next car', () => {
    const sim = new Sim(3, { shift: 3, level: 'easy', roles: 'on' })
    for (const i of [0, 1, 2]) sim.join('p' + i, 'P' + i)
    run(sim, 6.2)
    const before = Object.values(sim.s.crew).map((c) => c.role)
    sim.drive()
    run(sim, 16.5)
    for (const i of [0, 1, 2]) sim.message('p' + i, { type: 'ready' })
    run(sim, 0.1)
    expect(sim.s.n).toBe(1)
    Object.values(sim.s.crew).forEach((c, i) => expect(c.role).not.toBe(before[i]))
  })
})

describe('order of work', () => {
  const at = (sim: Sim, x: number, z: number) => Object.assign(sim.s.crew.p0, { x, z })
  const ok = (sim: Sim, op: Op) => act(sim.s, 'p0', op)
  it('keeps a wheel on until the car is up and the nuts are off', () => {
    const sim = open(['tyre'])
    at(sim, 1.7, 1.4)
    expect(ok(sim, ['grab', 'wheelFL'])).toMatch(/weight/)
    sim.s.lift = 0.4
    expect(ok(sim, ['grab', 'wheelFL'])).toBeTruthy()
    loosen(sim.s, 'wheelFL', 0)
    expect(ok(sim, ['grab', 'wheelFL'])).toBeUndefined()
    expect(sim.s.crew.p0.held).toBe('wheelFL')
  })
  it('needs the hood open for anything below it', () => {
    const sim = open(['battery'])
    loosen(sim.s, 'battery', 0)
    sim.s.leads.red.at = sim.s.leads.black.at = ''
    expect(ok(sim, ['grab', 'battery'])).toMatch(/hood/)
    sim.s.hood = 1
    expect(ok(sim, ['grab', 'battery'])).toBeUndefined()
  })
  it('builds the engine from the inside out', () => {
    const sim = open(['engine'])
    expect(slots['b.head'].needs).toContain('b.crank')
    ok(sim, ['grab', 'b-head0'])
    expect(ok(sim, ['place', 'b.head'])).toBeTruthy()
    ok(sim, ['drop', sim.s.crew.p0.x, 1, sim.s.crew.p0.z, 0, 0, 0])
    ok(sim, ['grab', 'b-crank0'])
    expect(ok(sim, ['place', 'b.crank'])).toBeUndefined()
    expect(sim.s.parts['b-crank0'].at).toBe('b.crank')
  })
})

describe('mistakes on the road', () => {
  const cases: [Ending, string, (s: State) => void][] = [
    ['explode', 'Fuel line', (s) => (s.leads.fuel.at = '')],
    ['drop', 'mount bolts', (s) => loosen(s, 'engine')],
    ['wheel', 'front left', (s) => loosen(s, 'wheelFL')],
    ['crash', 'brake pads', (s) => (s.parts.padsFR.bad = 1)],
    [
      'launch',
      'Hammer forgotten',
      (s) =>
        Object.assign(
          Object.values(s.parts).find((p) => p.k === 'hammer')!,
          { x: 0.05, y: 0.92, z: 1.15, still: 1 },
        ),
    ],
    ['steam', 'coolant', (s) => (s.cool = 0.1)],
    ['seize', 'oil', (s) => (s.oil.a = 0)],
    ['electric', 'wrong way', (s) => ((s.leads.red.at = 'minus'), (s.leads.black.at = 'plus'))],
    ['backfire', 'swapped', (s) => ([s.leads.w1.at, s.leads.w2.at] = [s.leads.w2.at, s.leads.w1.at])],
    ['stall', 'loom', (s) => (s.leads.loom.at = '')],
    ['drag', 'muffler', (s) => loosen(s, 'muffler', 0.1)],
    ['dead', 'Battery is dead', (s) => (s.parts.battery.bad = 1)],
    ['ramp', 'lift', (s) => (s.lift = 1.2)],
    ['smoke', 'too much oil', (s) => (s.oil.a = 1.4)],
  ]
  it.each(cases)('%s names its cause', (fx, text, spoil) => {
    const sim = open([], { level: 'easy' })
    expect(verdict(sim.s).fx).toBe('purr')
    spoil(sim.s)
    touch(sim.s)
    const v = verdict(sim.s)
    expect(v.fx).toBe(fx)
    expect(v.cause.toLowerCase()).toContain(text.toLowerCase())
    expect(v.stars).toBeLessThanOrEqual(3)
  })
  it('charges for snapped bolts and needless new parts', () => {
    const sim = open([], { level: 'easy' })
    sim.s.bolts['wheelRR:0'] = 9
    const v = verdict(sim.s)
    expect(v.faults.map((f) => f.text).join()).toMatch(/snapped/)
    expect(v.stars).toBeLessThan(5)
    expect(v.pay).toBeLessThan(sim.s.car.pay || 1)
  })
})

describe('hostile clients', () => {
  it('survives garbage and never moves things out of reach', () => {
    const sim = open(['engine', 'tyre'], { crew: 2 }),
      junk = [
        null,
        undefined,
        NaN,
        Infinity,
        -1e9,
        1e9,
        '',
        '__proto__',
        'constructor',
        'a.head',
        'wheelFL:0',
        'wheelFL:99',
        'x'.repeat(5000),
        {},
        [],
        true,
        'hook',
        'key',
        'rail',
        'camb',
      ],
      ops = [
        'grab',
        'place',
        'drop',
        'stow',
        'pull',
        'plug',
        'loose',
        'use',
        'free',
        'val',
        'hit',
        'pour',
        'shake',
        'toString',
        7,
        null,
      ]
    const before = Object.keys(sim.s.parts).length
    let seq = 0
    for (const o of ops)
      for (const a of junk) {
        for (const b of junk) sim.message('p0', { type: 'm', s: ++seq, o: [o, a, b, a, b, a, b] })
        for (const type of ['p', 'ping', 'found', 'ready', 'radio', 'm', a])
          sim.message('p0', { type, p: a, id: a, o: a, s: a })
        sim.message('p0', { type: 'p', p: [a, a, a, a, a] })
        sim.message('ghost', { type: 'm', s: seq, o: [o, a] })
      }
    run(sim, 2)
    expect(Object.keys(sim.s.parts)).toHaveLength(before)
    expect(sim.s.puddles.length).toBeLessThanOrEqual(6)
    for (const p of Object.values(sim.s.parts))
      for (const k of ['x', 'y', 'z'] as const) expect(Number.isFinite(p[k])).toBe(true)
    for (const v of Object.values(sim.s.bolts)) expect(v >= 0 && v <= 9).toBe(true)
    expect(({} as Record<string, unknown>).by).toBeUndefined()
    JSON.stringify(sim.view('p0'))
  })
  it('limits how fast hands and feet can be', () => {
    const sim = open(['tyre']),
      c = sim.s.crew.p0
    Object.assign(c, { x: 1.7, z: 1.4 })
    act(sim.s, 'p0', ['grab', 't0'])
    const from = sim.s.bolts['wheelFL:0']
    sim.message('p0', { type: 'm', s: 1, o: ['val', 'wheelFL:0', 0] })
    expect(from - sim.s.bolts['wheelFL:0']).toBeLessThan(1)
    sim.message('p0', { type: 'p', p: [-5, 3, 0, 0, 0] })
    expect(c.x).toBeCloseTo(1.7)
    // The key is far away from here.
    c.z = 5
    sim.message('p0', { type: 'm', s: 2, o: ['val', 'key', 1] })
    expect(sim.s.key).toBe(0)
  })
  it('does not accept an old sequence number twice', () => {
    const sim = open(['tyre'])
    Object.assign(sim.s.crew.p0, { x: 1.9, z: 3.7 })
    sim.message('p0', { type: 'm', s: 5, o: ['grab', 't0'] })
    sim.message('p0', { type: 'm', s: 5, o: ['drop', 1.9, 1, 3.7, 0, 0, 0] })
    expect(sim.s.crew.p0.held).toBe('t0')
  })
})

describe('server', () => {
  const boot = (doc: unknown, shift = 1) => {
    let saved: unknown = doc
    const events: unknown[] = [],
      ctx = {
        options: { shift, level: 'easy', roles: 'on' },
        players: [
          { id: 'a', name: 'Ana' },
          { id: 'b', name: 'Bo' },
        ],
        random: Math.random,
        changed: () => {},
        load: () => saved,
        save: (d: unknown) => (saved = d),
        emit: (e: unknown) => events.push(e),
        end: () => events.push('end'),
        finish: () => events.push('end'),
      }
    return { game: server(ctx as never), saved: () => saved, events }
  }
  it('keeps unknown save data and reads its own', () => {
    expect(readSave(undefined)).toEqual({ version: 1, best: {} })
    expect(readSave({ tracks: [1, 2] })).toEqual({ version: 1, best: {}, legacy: { tracks: [1, 2] } })
    expect(readSave({ version: 1, best: { '3/hard': 900, bad: 'x' }, legacy: 4 })).toEqual({
      version: 1,
      best: { '3/hard': 900 },
      legacy: 4,
    })
    for (const odd of [7, 'text', [], { version: 2 }, { version: 1, best: null }])
      expect(() => readSave(odd)).not.toThrow()
  })
  it('starts with an old document and serves a view to everybody', () => {
    const { game } = boot({ tracks: ['old'] })
    for (const p of [
      { id: 'a', name: 'Ana' },
      { id: 'b', name: 'Bo' },
    ])
      game.join(p as never)
    for (const junk of [null, 3, [], { type: 4 }, { type: 'input', keys: 'x' }])
      game.action('a', junk as never)
    for (let i = 0; i < 30; i++) game.tick?.(1 / 20)
    expect((game.view('a') as { crew: object }).crew).toHaveProperty('b')
  })
})
it('weights and prices stay sane', () => {
  for (const k of Object.values(kinds)) expect(k.weight).toBeGreaterThanOrEqual(0)
  for (const level of ['easy', 'normal', 'hard'] as const)
    expect(limitFor(['battery'], level, 1)).toBeGreaterThan(60)
  expect(levels.easy.zone).toBeGreaterThan(levels.hard.zone)
})
describe('hints', () => {
  const bay = () => {
    const sim = open(['plugs'])
    sim.s.hood = 1
    return sim
  }
  it('asks to ease off a bolt that is too tight', () => {
    const sim = open(['tyre']),
      [bolt] = boltsOf('wheelRR')
    const text = () => plan(sim.s).find((t) => t.id === bolt)?.text ?? ''
    sim.s.lift = 0.25
    sim.s.bolts[bolt] = 1.05
    expect(text()).toMatch(/^Tighten/)
    sim.s.bolts[bolt] = 1 + (sim.s.spec[slots.wheelRR.cls] + sim.s.zone + 6) / 120
    expect(text()).toMatch(/^Too tight/)
  })
  it('sends newcomers under the hood before asking them to look closer', () => {
    const sim = open(['plugs'])
    sim.s.hood = 0
    expect(plan(sim.s).map((t) => t.text)).toContain('Open the hood')
    expect(plan(bay().s).map((t) => t.text)).toContain('Look closely at parts. F shows hidden faults')
  })
})
