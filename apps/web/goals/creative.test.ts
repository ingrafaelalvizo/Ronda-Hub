import { describe, expect, it } from 'vitest'
import { modules } from '../../server/registry'
import { getGame } from '../../../packages/contracts/catalog'
import type { GameContext, GameOptions } from '../../../packages/game-sdk'
import { creative } from './creative'
import type { Goal, GoalReader } from './types'

const check = (g: Goal) => {
  expect(g.medals).toHaveLength(3)
  expect(new Set(g.medals.map((m) => m[0])).size).toBe(3)
  for (const [title, how, earned] of g.medals) {
    expect(title && how).toBeTruthy()
    expect(earned).toBe(false)
  }
  expect(g.controls.length).toBeGreaterThan(0)
  for (const [value, max] of [
    [g.win, 90],
    [g.next, 46],
    [g.progress, 23],
    [g.urgent, 36],
  ] as const) {
    if (value === undefined) continue
    expect(value, value).not.toMatch(/NaN|undefined/)
    expect(value.length, value).toBeGreaterThan(0)
    expect(value.length, value).toBeLessThanOrEqual(max)
  }
}

// Track Workshop keeps its reader but is no longer in the catalog.
const listed = Object.entries(creative).filter(([id]) => getGame(id))
describe.each(listed)('%s goals', (game: string, read: GoalReader) => {
  const config = getGame(game)!
  const modes = config.settings.find((q) => q.key === 'mode')?.choices.map((q) => q.value) ?? [
    config.defaults.mode,
  ]
  it.each(modes)(
    'maps a lobby and live server view in %s without a free award',
    (mode: GameOptions['mode']) => {
      const players = Array.from({ length: Math.min(4, config.max) }, (_, i) => ({
        id: 'p' + i,
        name: 'Test' + i,
        handle: 'test' + i,
        avatar: i,
      }))
      const options: GameOptions = { ...config.defaults, ...(mode != null ? { mode } : {}) }
      const ctx: GameContext = {
        ownerId: 'p0',
        matchId: 'match',
        now: () => 1000,
        players: () => players,
        options,
        changed() {},
        emit() {},
        finish() {},
        load: () => undefined,
        save() {},
        ownsAudio: () => false,
        hasAudio: () => false,
        canHear: () => true,
      }
      const input = { id: 'p0', options, now: ctx.now() }
      check(read({ ...input, state: null }))
      const server = modules.get(game)!(ctx)
      try {
        for (const p of players) server.join(p)
        for (const { id } of players) check(read({ ...input, id, state: server.view(id) }))
      } finally {
        server.dispose()
      }
    },
  )
})

const inspect = (game: string, state: unknown, mode: GameOptions['mode'] = 0) =>
  creative[game]({ state, id: 'me', options: { mode }, now: 1000 })
const earned = (goal: Goal) => goal.medals.map((m) => m[2])

it('keeps the actual turn prompt above an optional harbor auction', () => {
  const state = {
    sailors: [{ id: 'me', cash: 100, done: [], pos: 2 }],
    lots: [],
    who: 'me',
    action: 'buy',
    round: 1,
    max: 16,
    auction: { index: 2, leader: 'other', high: 20 },
    until: 3000,
  }
  const g = inspect('borough', state)
  expect(g.next).toContain('Buy')
  expect(g.urgent).toContain('2s')
  expect(inspect('borough', { ...state, who: 'other' }).next).toContain('Bid')
})
it('picks a legal current, then prioritizes the last-card call', () => {
  const card = { v: '3', h: 1 },
    me = { id: 'me', team: 1, count: 1 }
  const state = {
    players: [me],
    hand: [card],
    top: [{ v: '5', h: 2 }, card],
    events: [{ who: 'other', t: 'play', jump: true }],
    phase: 'play',
  }
  const g = inspect('spectrum', state)
  expect(g.next).toMatch(/Jump.*right/)
  expect(earned(g)).toEqual([false, false, false])
  expect(inspect('spectrum', { ...state, players: [{ ...me, call: { until: 2200 } }] }).next).toContain(
    'Call',
  )
})
it('distinguishes an unfinished drawing and a vote for story zero', () => {
  const state = {
    mode: 'vote',
    names: { me: 'Me' },
    points: {},
    ready: [],
    gallery: [{ pages: [{ author: 'me', missed: true, strokes: [{}] }] }],
    choice: 0,
  }
  expect(earned(inspect('tinta', state))).toEqual([false, true, false])
  expect(inspect('tinta', { ...state, mode: 'work', task: { study: [{}] } }, 3).next).toContain('Memorize')
})
it('credits the correct anonymous ending and the vote at index zero', () => {
  const state = {
    phase: 'vote',
    ownEnding: 6,
    lines: Array.from({ length: 7 }, () => ({ owner: '', caption: 'A new punchline' })),
    roles: [0, 1, 2, 3, 4, 5, 5],
    selected: 0,
    votes: [0, 0, 0, 0, 0, 3, 0],
    ready: [],
    cast: ['me', 'other'],
  }
  expect(earned(inspect('cabina', state, 2))).toEqual([true, true, false])
})
it('requires the local artist to contribute an audible layer', () => {
  const tracks = ['me', 'p', 'p'].map((author) => ({
    notes: [{ author }],
    clips: [],
    gain: 1,
    mute: author === 'me',
  }))
  const state = { project: { tracks, listeners: [] }, transport: { playing: true }, artists: {} }
  expect(earned(inspect('studio16', state))).toEqual([true, false, false])
  tracks[0].mute = false
  expect(earned(inspect('studio16', state))).toEqual([true, false, true])
})
it('shows the last heart in rush and counts shipped trucks', () => {
  const g = inspect(
    'pulso',
    { phase: 'run', crew: [], st: [], od: [], hearts: 1, sent: 9, streak: 3 },
    'rush',
  )
  expect(g.urgent).toContain('heart')
  expect(earned(g)).toEqual([false, true, false])
})
it('switches arena goals and excludes a zero-point tie', () => {
  const state = {
    world: { a: [[1]], g: [], e: [] },
    phase: 'play',
    who: [['me', 1, 0, 0]],
    key: 'cube-heist',
  }
  expect(inspect('paradox', state, 'party').next).toContain('cube')
  expect(inspect('paradox', { ...state, key: 'hot-seat' }, 'party').next).toContain('crown')
  expect(earned(inspect('paradox', { ...state, phase: 'end' }, 'party'))).toEqual([false, false, false])
})
it('never counts a DNF as a podium', () => {
  const state = {
    phase: 'podium',
    seats: [{ id: 'me' }],
    shelf: [],
    results: [{ id: 'me', time: 0, place: 1, resets: 0 }],
  }
  expect(earned(inspect('pista', state, 'party'))).toEqual([false, false, false])
})
it('guides a GalaxyKeepers crew from space to the bounty', () => {
  const me = { id: 'me', name: 'Me', lock: 0, x: 0, y: 1.2, z: 0, bag: [] as unknown[], picked: true }
  const ship = { dest: 'mossgrave', pilot: '', auto: false }
  const s = {
    phase: 'space',
    at: '',
    crew: [me],
    ship,
    captain: 'me',
    cycles: 3,
    paid: 0,
    quota: 300,
    items: [],
    bounties: [],
    sold: 0,
    term: 0,
    day: 0,
  }
  expect(inspect('galaxykeepers', s).next).toContain('Press M')
  const g = inspect('galaxykeepers', {
    ...s,
    phase: 'ground',
    at: 'mossgrave',
    items: [[1, 'crate', 0, 1.3, 2, 60]],
    crew: [
      { ...me, x: 410, bag: [{ value: 20 }] },
      { ...me, id: 'b', name: 'Bo', lock: 3 },
    ],
    bounties: [{ place: 'mossgrave', done: true }],
  })
  expect(g.next).toContain('Carry the loot out')
  expect(g.progress).toContain('60/300')
  expect(g.urgent).toContain('Bo is down')
  expect(earned(g)).toEqual([true, true, false])
})
