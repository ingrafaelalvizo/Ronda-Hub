import { expect, it } from 'vitest'
import type { GameContext, GameOptions, Score } from '../../packages/game-sdk'
import create from './server'
import manifest from './manifest'
import { full, identical, legal, type Card, type View } from './cards'

function room(count: number, opts: GameOptions = {}) {
  let t = 0
  const scores: Score[][] = []
  const users = Array.from({ length: count }, (_, i) => ({
    id: 'p' + i,
    name: 'P' + i,
    handle: 'h' + i,
    avatar: i,
  }))
  const ctx = {
    ownerId: 'p0',
    matchId: 'm',
    now: () => t,
    players: () => users,
    options: { ...manifest.defaults, ...opts },
    changed() {},
    emit() {},
    finish: (s: Score[]) => void scores.push(s),
    load: () => undefined,
    save() {},
    ownsAudio: () => false,
    hasAudio: () => false,
  } satisfies GameContext
  const api = create(ctx)
  const view = (n = 0) => api.view('p' + n) as View
  const send = (m: unknown, n = 0) => api.action('p' + n, m)
  const run = (seconds: number) => {
    for (let i = 0; i < seconds * 60 && !scores.length; i++) {
      t += 1000 / 60
      api.tick!(1 / 60)
    }
  }
  const seat = () => +view().who.slice(1)
  // Views expose the live hand arrays, so a test can stage exact situations.
  const hand = (n: number, ...cards: [number, string][]) => {
    const list = view(n).hand
    list.length = 0
    list.push(...cards.map(([h, v], i) => ({ key: 9000 + n * 100 + i, h, v })))
    return list
  }
  const top = (a: [number, string], b: [number, string]) =>
    view().top.splice(
      0,
      2,
      { key: 8001, h: a[0], v: a[1], o: a[0] },
      { key: 8002, h: b[0], v: b[1], o: b[0] },
    )
  return { api, view, send, run, seat, hand, top, scores, users }
}
const move = (v: View, id: string): object | undefined => {
  for (const c of v.hand)
    for (const lane of [0, 1]) if (legal(v, id, c, lane)) return { type: 'play', key: c.key, lane, h: 1 }
}
it('stacks attacks until somebody cannot answer', () => {
  const x = room(3)
  x.top([0, '5'], [1, '7'])
  const a = x.hand(0, [0, '+2'], [3, '9'], [3, '8'])
  const b = x.hand(1, [2, '+2'], [3, '1'], [3, '2'])
  x.hand(2, [3, '3'], [3, '4'])
  x.send({ type: 'play', key: a[0].key, lane: 0 })
  expect(x.view()).toMatchObject({ pending: 2, who: 'p1' })
  x.send({ type: 'play', key: b[0].key, lane: 0 }, 1)
  expect(x.view().players.map((p) => p.count)).toEqual([2, 2, 6])
  expect(x.view()).toMatchObject({ pending: 0, who: 'p0' })
})
it('never treats a +2 as a number spark when both currents match', () => {
  const x = room(3)
  x.top([0, '5'], [0, '7'])
  x.hand(0, [0, '+2'], [1, '3'])
  x.hand(1, [0, '6'], [3, '7'])
  x.send({ type: 'play', key: 9000, lane: 0 })
  expect(x.view().players[0].count).toBe(1)
  expect(x.view().players[1].count).toBe(4)
  expect(x.view()).toMatchObject({ combo: 0, who: 'p2' })
})
it('lets an identical card jump in out of turn and moves the turn there', () => {
  const x = room(4)
  x.top([0, '5'], [1, '7'])
  const c = x.hand(2, [0, '5'], [0, '6'], [3, '1'])
  x.send({ type: 'play', key: c[1].key, lane: 0 }, 2)
  expect(x.view().steps).toBe(0)
  expect(identical(c[0], x.view().top[0])).toBe(true)
  x.send({ type: 'play', key: c[0].key, lane: 0 }, 2)
  expect(x.view()).toMatchObject({ steps: 1, who: 'p3', last: 'p2' })
})
it('races the last card call against a catch', () => {
  for (const quiet of [true, false]) {
    const x = room(2)
    x.top([0, '5'], [1, '7'])
    const c = x.hand(0, [0, '6'], [3, '1'])
    x.send({ type: 'play', key: c[0].key, lane: 0 })
    x.send({ type: 'catch', to: 'p0' }, 1)
    expect(x.view().players[0].count).toBe(1)
    if (!quiet) x.send({ type: 'call' })
    x.run(1.5)
    x.send({ type: 'catch', to: 'p0' }, 1)
    expect(x.view().players[0].count).toBe(quiet ? 3 : 1)
  }
})
it('spends a full surge once and only in valid ways', () => {
  const x = room(3)
  const flow = () => x.view().players[0].flow
  const fill = () => {
    x.hand(0, [0, '1'], [1, '2'], [2, '3'])
    for (let i = 0; i < 80 && (flow() < full || x.seat() !== 0); i++) x.send({ type: 'draw' }, x.seat())
    expect(flow()).toBe(full)
  }
  x.send({ type: 'surge', kind: 'shield' })
  expect(x.view().players[0].shield).toBe(false)
  fill()
  const { key } = x.view().hand[0],
    before = x.view().players[1].count
  for (const bad of [
    { kind: 'gift', key, to: 'p0' },
    { kind: 'gift', key: 1e9, to: 'p1' },
    { kind: 'paint', lane: 2, h: 1 },
    { kind: 'paint', lane: 0, h: 1.5 },
    { kind: 'nope' },
  ])
    x.send({ type: 'surge', ...bad })
  expect(flow()).toBe(full)
  x.send({ type: 'surge', kind: 'gift', key, to: 'p1' })
  expect(flow()).toBe(0)
  expect(x.view().players[1].count).toBe(before + 1)
  expect(x.view().who).toBe('p0')
})
it('runs every mode to the end with bots, conserving the deck', () => {
  for (const [mode, count, seats] of [
    ['practice', 1, 4],
    ['house', 2, 4],
    ['teams', 3, 4],
    ['table', 8, 8],
  ] as const) {
    const x = room(count, { mode, deal: '5', rounds: '3' })
    expect(x.view().players).toHaveLength(seats)
    let rounds = 0
    for (let i = 0; i < 6000 && !x.scores.length; i++) {
      x.run(0.5)
      if (x.scores.length) break
      const v = x.view()
      rounds = Math.max(rounds, v.round)
      expect(JSON.stringify(v).length).toBeLessThan(9000)
      const n = x.seat()
      if (v.phase === 'play' && n >= 0) x.send(move(x.view(n), 'p' + n) ?? { type: 'draw' }, n)
    }
    expect(x.scores).toHaveLength(1)
    expect(x.scores[0]).toHaveLength(count)
    expect(rounds).toBeGreaterThan(1)
  }
})
it('holds a finale after the last card and lets the winner skip it', () => {
  const x = room(2)
  x.top([0, '5'], [1, '7'])
  const c = x.hand(0, [0, '6'])
  x.send({ type: 'play', key: c[0].key, lane: 0 })
  expect(x.view()).toMatchObject({ phase: 'finale', winner: 'p0', over: true })
  x.run(3)
  x.send({ type: 'skip' }, 1)
  expect(x.scores).toHaveLength(0)
  x.send({ type: 'skip' })
  expect(x.scores[0].find((s) => s.id === 'p0')!.points).toBe(100)
})
it('survives hostile actions, leaving and coming back', () => {
  const x = room(3)
  const before = JSON.stringify(x.view())
  const nasty = [
    null,
    1,
    'x',
    [],
    {},
    { type: 'play' },
    { type: 'play', key: NaN, lane: '0' },
    { type: 'throw', to: {}, k: 'tomato' },
  ]
  for (const n of [0, 1, 2, 7]) for (const m of nasty) x.send(m, n)
  for (const m of [{ type: 'emote', k: '__proto__' }, { type: 'catch', to: 'zz' }, { type: 'surge' }])
    x.send(m)
  expect(JSON.stringify(x.view())).toBe(before)
  for (let i = 0; i < 50; i++) x.send({ type: 'throw', to: 'p1', k: 'fish' })
  expect(x.view().events.filter((e) => e.t === 'throw')).toHaveLength(1)
  x.api.leave('p0')
  expect(x.view(1)).toMatchObject({ who: 'p1' })
  expect(x.view(1).players[0]).toMatchObject({ away: true, count: 0 })
  x.api.join(x.users[0])
  expect(x.view().players[0]).toMatchObject({ away: false, count: 7 })
  x.api.leave('p1')
  x.api.leave('p2')
  expect(x.scores).toHaveLength(1)
})
it('keeps the first practice circuit approachable, even if every bot could skip', () => {
  const x = room(1, { mode: 'practice' })
  x.top([0, '2'], [2, '4'])
  for (let n = 0; n < 3; n++) {
    const cards = (x.api.view('bot' + (n ? n + 1 : '')) as View).hand
    for (const card of cards) Object.assign(card, { h: 0, v: 'Skip' })
  }
  x.send({ type: 'draw' })
  x.run(10)
  expect(x.view()).toMatchObject({ who: 'p0', steps: 4, phase: 'play' })
})
it('awards a team win to both partners and keeps the next deal intact after reconnecting', () => {
  const x = room(4, { mode: 'teams', rounds: '3' })
  x.top([0, '2'], [2, '4'])
  x.hand(0, [0, '7'])
  x.send({ type: 'play', key: 9000, lane: 0 })
  expect(
    x
      .view()
      .players.filter((p) => p.team === 0)
      .map((p) => [p.wins, p.points]),
  ).toEqual([
    [1, 100],
    [1, 100],
  ])
  x.api.leave('p2')
  x.api.join(x.users[2])
  x.api.join({ ...x.users[2], id: 'p4' })
  x.run(10)
  expect(x.view().players).toHaveLength(4)
  expect(x.view(2).hand).toHaveLength(7)
  expect(x.view().round).toBe(2)
})
it('never leaks another hand and keeps one hundred and sixty-eight unique cards', () => {
  const x = room(4)
  const keys = [0, 1, 2, 3].flatMap((n) => x.view(n).hand.map((c: Card) => c.key))
  keys.push(...x.view().top.map((c) => c.key))
  expect(new Set(keys).size).toBe(30)
  expect(x.view().stock).toBe(168 - 30)
  expect(JSON.stringify({ ...x.view(), hand: [] })).not.toContain('"key":' + x.view(1).hand[0].key + ',')
})
