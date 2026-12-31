import { describe, expect, test, vi } from 'vitest'
import type { GameContext, GameOptions, GameServer, Manifest } from '../../../packages/game-sdk'
import flight from '../../../games/vuelo/server'
import flightPlan from '../../../games/vuelo/manifest'
import jets from '../../../games/cielo/server'
import jetPlan from '../../../games/cielo/manifest'
import district from '../../../games/distrito/server'
import districtPlan from '../../../games/distrito/manifest'
import coast from '../../../games/costa/server'
import coastPlan from '../../../games/costa/manifest'
import line from '../../../games/fifth-line/server'
import linePlan from '../../../games/fifth-line/manifest'
import reef from '../../../games/aleta/server'
import reefPlan from '../../../games/aleta/manifest'
import golf from '../../../games/mareas/server'
import golfPlan from '../../../games/mareas/manifest'
import river from '../../../games/pacto/server'
import riverPlan from '../../../games/pacto/manifest'
import { action } from './action'
import type { Goal } from './types'

const games: [Manifest, (ctx: GameContext) => GameServer][] = [
  [flightPlan, flight],
  [jetPlan, jets],
  [districtPlan, district],
  [coastPlan, coast],
  [linePlan, line],
  [reefPlan, reef],
  [golfPlan, golf],
  [riverPlan, river],
]
const player = { id: 'pat', name: 'Pat', avatar: 0, handle: 'pat' }
const read = (key: string, state: any, options: GameOptions = {}) =>
  action[key]({ id: player.id, state, options, now: 100000 })

function check(g: Goal) {
  expect(g.win.length).toBeLessThanOrEqual(90)
  expect(g.next.length).toBeLessThanOrEqual(46)
  expect(g.progress?.length ?? 0).toBeLessThanOrEqual(23)
  expect(g.urgent?.length ?? 0).toBeLessThanOrEqual(36)
  expect([g.win, g.next, g.progress, g.urgent].join(' ')).not.toMatch(/NaN|undefined/)
  expect(g.controls.length).toBeGreaterThan(1)
  expect(g.medals).toHaveLength(3)
  for (const [title, how, earned] of g.medals) {
    expect(title && how).toBeTruthy()
    expect(typeof earned).toBe('boolean')
  }
}
for (const [manifest, create] of games)
  describe(manifest.name, () => {
    const key = manifest.id
    const variations = [
      { ...manifest.defaults },
      ...manifest.settings.flatMap(({ key, choices }) =>
        choices.slice(1).map(({ value }) => ({ ...manifest.defaults, [key]: value })),
      ),
    ]
    test.each(variations)('guide for %j', (options) => {
      const lobby = read(key, null, options)
      check(lobby)
      expect(lobby.medals.some((m) => m[2])).toBe(false)
      const ctx: GameContext = {
        matchId: 'goal',
        ownerId: player.id,
        options,
        players: () => [player],
        now: () => 100000,
        emit: vi.fn(),
        changed: vi.fn(),
        finish: vi.fn(),
        load: () => null,
        ownsAudio: () => false,
        hasAudio: () => false,
        save: vi.fn(),
      }
      const game = create(ctx)
      try {
        game.join(player)
        for (let i = 0; i < 4; i++) game.tick?.(1 / 60)
        // Match the actual wire format including Unit and Jet custom serializers.
        const g = read(key, JSON.parse(JSON.stringify(game.view(player.id))), options)
        check(g)
        expect(g.progress).toBeTruthy()
        expect(g.medals.some((m) => m[2])).toBe(false)
      } finally {
        game.dispose()
      }
    })
  })

function earned(g: Goal) {
  check(g)
  return g.medals.map((m) => m[2])
}
test('Flight crew separates personal service from automated help and a saved career', () => {
  const s = {
    a: [{ id: 'pat', walk: true, seat: -1, helped: 0, fixes: 0 }],
    pilot: 'pat',
    bus: true,
    radio: true,
    sensor: true,
    jobs: [{ seat: 8 }],
    service: 9,
    career: { landings: 30 },
    flight: true,
    length: 24600,
    d: 200,
  }
  const g = read('vuelo', s)
  expect(g.next).toContain('2B')
  expect(earned(g)).toEqual([false, false, false])
  expect(earned(read('vuelo', { ...s, landed: true, quality: 70 }))).toEqual([false, false, true])
})
test('Skybreak covers six solo missions, incoming locks and both escort roles', () => {
  const s = {
    a: [{ id: 'pat', team: 1, kills: 2, streak: 2, gate: 1 }],
    rockets: [{ lock: 'pat' }],
    t: 23,
    freight: 394,
  }
  for (let n = 0; n < 6; n++) {
    const g = read('cielo', { ...s, task: { n, t: 22, left: 2, best: { 0: 99 } } })
    expect(g.urgent).toContain('Missile')
    expect(earned(g)).toEqual([true, false, false])
  }
  expect(read('cielo', s, { mode: 'escort' }).win).toContain('Destroy')
  s.a[0].team = 0
  expect(read('cielo', s, { mode: 'escort' }).win).toContain('Keep')
})
test('Rain District counts seconds inside a contested relay and shows overtime', () => {
  const s = {
    a: [{ id: 'pat', x: 0, y: 0, z: -3, team: 0, walls: 5, links: 9.99, best: 3 }],
    score: [75, 71],
    zone: 0,
    owner: -2,
    t: 185,
    extra: true,
  }
  const g = read('distrito', s)
  expect(g.next).toContain('Shoot')
  expect(g.urgent).toContain('Overtime')
  expect(earned(g)).toEqual([true, false, true])
})
test('Rain District guides solo hills, flag carriers and team scoring', () => {
  const me = { id: 'pat', x: 0, y: 0, z: -3, team: 0, hill: 12, flags: 1, hp: 90 }
  const s = { a: [me], zone: 0, owner: -2, t: 10, score: [12, 0] }
  const storm = read('distrito', { ...s, objective: 'core', core: { x: 0, z: 0, carrier: 'bo', until: 0 } }, { mode: 'core' })
  expect(storm.progress).toContain('12/40')
  expect(storm.next).toContain('Stop the carrier')
  const hill = read('distrito', { ...s, objective: 'hill' })
  expect(hill.progress).toContain('12/45')
  expect(hill.next).toContain('contested')
  expect(hill.controls.flat().join(' ')).toMatch(/grapple/i)
  const ctf = read('distrito', {
    ...s,
    objective: 'ctf',
    flags: [{ carrier: '' }, { carrier: 'pat' }],
    score: [1, 0],
  })
  expect(ctf.next).toContain('home')
  expect(ctf.progress).toContain('1/3 flags')
  expect(read('distrito', { ...s, objective: 'team' }).progress).toContain('12 kills')
})
test('Coast Rush counts twelve city gates and eight assisted gates per lap', () => {
  const s = { a: [{ id: 'pat', cp: 11, lap: 0, bestChain: 0, topSpeed: 50 }], phase: 'race' }
  expect(read('costa', s, { arena: 'city', laps: 1 }).urgent).toContain('Last gate')
  s.a[0].cp = 7
  const g = read('costa', s, { arena: 'bay', laps: 1 })
  expect(g.urgent).toContain('Last gate')
  expect(earned(g)).toEqual([false, true, false])
})
test('Fifth Line tracks bolt, gate run and live training drill', () => {
  const me = { id: 'pat', hp: 100, headshots: 1, flights: 0, peak: 3, needsBolt: true, style: 725 }
  const s = { mode: 'practice', now: 100000, end: 130000, actors: [me] }
  expect(read('fifth-line', s).next).toContain('bolt')
  const trial = read('fifth-line', { ...s, actors: [{ ...me, trial: { start: 95000, gate: 3 } }] })
  expect(trial.progress).toBe('3/6 gates · 5s')
  const drill = read('fifth-line', { ...s, actors: [{ ...me, drill: { end: 104000, hits: 7 } }] })
  expect(drill.progress).toBe('7 hits · 4s')
  expect(earned(drill)).toEqual([true, false, true])
})
test('Reef Rescue uses the actual player role and never grants credit for another diver escaping', () => {
  const s = { a: [{ id: 'pat', score: 110 }], shark: true, t: 152, boat: 148, total: 2, aboard: 1 }
  expect(earned(read('aleta', s))).toEqual([true, false, false])
  const diver = read('aleta', { ...s, shark: false })
  expect(diver.next).toContain('lifeboat')
  expect(earned(diver)).toEqual([true, false, false])
})
test('Tide Club ignores previous pearl saves and late join penalty strokes', () => {
  const s = {
    balls: [{ id: 'pat', points: 10, still: true }],
    who: [{ id: 'pat', mask: 255, card: [10] }],
    f: 120,
    until: 300,
    hole: 1,
    phase: 'play',
  }
  expect(earned(read('mareas', s))).toEqual([false, false, false])
  s.who[0].card = [1]
  expect(earned(read('mareas', s))).toEqual([true, false, true])
})
test('River Crowns guides founding, reveal, allies and annexation from confirmed state', () => {
  const city = { id: 1, founded: ['home'], plots: ['home'], stock: { wood: 10, rock: 9, food: 8, coin: 7 } }
  const s = {
    mine: city,
    all: [
      { id: 0, score: 450, lands: [0] },
      { id: 1, score: 550, lands: [1] },
    ],
    seconds: 78,
    limit: 300,
    goal: 'prosper',
    reveal: 120,
    phase: 'settle',
  }
  const first = read('pacto', s)
  expect(first.progress).toBe('Reveal in 42s')
  expect(first.next).toContain('farm')
  expect(earned(first)).toEqual([false, false, false])
  s.phase = 'river'
  city.founded.push('field', 'woodmill')
  const union = { ...s, deals: [{ clause: 'union', live: true }] }
  expect(read('pacto', union).win).toContain('economy + people')
  expect(earned(read('pacto', union))).toEqual([true, true, false])
  s.all[1].lands.push(0)
  s.all[1].score = 2
  s.goal = 'standing'
  expect(read('pacto', s).progress).toBe('2 lands · 222s')
  expect(earned(read('pacto', s))).toEqual([true, false, true])
  expect(read('pacto', { ...s, eliminated: true }).progress).toBe('Spectating')
})

test('A crew member can relay a code, while a pilot has to ask until it becomes visible', () => {
  const s = {
    a: [
      { id: 'pat', seat: -1 },
      { id: 'kim', seat: -1 },
    ],
    pilot: 'kim',
    bus: true,
    radio: false,
    sensor: true,
    flight: true,
    length: 24600,
    d: 8500,
    elapsed: 50,
    faultAt: 43,
  }
  expect(read('vuelo', s).next).toContain('Relay code')
  s.pilot = 'pat'
  expect(read('vuelo', s).next).toContain('Ask')
  expect(read('vuelo', { ...s, code: '250', broadcast: 'Tower code 250', until: 60 }).next).toContain('Match')
  const duty = { ...s, roles: { pat: 'Captain', kim: 'Engineer', lee: 'Dispatch' } }
  expect(read('vuelo', { ...duty, bus: false }).next).toContain('engineer')
  expect(read('vuelo', { ...duty, leak: true }).next).toContain('cross-feed')
  expect(read('vuelo', { ...duty, cargo: '1102', matched: 1 }).next).toContain('Dispatch')
  expect(read('vuelo', { ...duty, cargo: '1102', matched: 1, elapsed: 55 }).next).toContain('1/4')
  s.elapsed = 58
  expect(read('vuelo', s).next).toContain('Match')
})

test('Gulls can still guide divers and sharks get their own actions while diving', () => {
  const s = { a: [{ id: 'pat', safe: true }], total: 2, aboard: 1, boat: 110, t: 126, shark: false }
  const gull = read('aleta', s)
  expect(gull.next).toContain('Space')
  expect(earned(gull)).toEqual([false, false, true])
  const shark = read('aleta', { ...s, shark: true, a: [{ id: 'pat', shark: true, dive: 2 }] })
  expect(shark.next).toContain('breach')
})

test('All shooters advertise their personal controls and distinguish practice-only inputs', () => {
  for (const key of ['cielo', 'distrito', 'fifth-line']) {
    expect(read(key, null).controls.some(([binding]) => binding === 'O')).toBe(true)
  }
  expect(read('distrito', null, { mode: 'practice' }).controls.some(([k]) => k === 'B')).toBe(true)
  expect(read('distrito', null, { mode: 'control' }).controls.some(([k]) => k === 'B')).toBe(false)
})
