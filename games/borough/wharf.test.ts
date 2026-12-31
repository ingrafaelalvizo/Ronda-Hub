import { expect, it } from 'vitest'
import type { GameContext, GameOptions, Score } from '../../packages/game-sdk'
import manifest from './manifest'
import create from './server'
import { free, goals, owned, price, rent, worth, type Beat, type Harbor } from './wharf'

function table(count: number, options: GameOptions = {}) {
  const users = Array.from({ length: count }, (_, i) => ({
    id: 'p' + i,
    name: 'P' + i,
    handle: 'h' + i,
    avatar: i,
  }))
  const scores: Score[][] = [],
    beats: Beat[] = []
  let t = 0
  const api = create({
    ownerId: 'p0',
    matchId: 'm',
    now: () => t * 1000,
    players: () => users,
    options: { ...manifest.defaults, ...options },
    changed() {},
    emit: (e) => beats.push(e as Beat),
    finish: (s) => scores.push(s),
    load: () => undefined,
    save() {},
    ownsAudio: () => false,
    hasAudio: () => false,
  } satisfies GameContext)
  const view = (n = 0) => api.view('p' + n) as Harbor
  const send = (m: unknown, n = 0) => api.action('p' + n, m)
  const run = (seconds: number) => {
    for (let i = 0; i < seconds * 20 && !scores.length; i++) {
      t += 0.05
      api.tick?.(0.05)
    }
  }
  return { api, view, send, run, scores, beats, users }
}
const sane = (s: Harbor) => {
  for (const p of s.sailors) {
    expect(Number.isInteger(p.cash)).toBe(true)
    expect(p.cash).toBeGreaterThanOrEqual(0)
    expect(p.loans).toBeLessThanOrEqual(2)
  }
  s.lots.forEach((l, i) => i % 4 || expect(l.owner).toBe(''))
}
it('sends a declined lot to a timed auction that everyone can join', () => {
  const x = table(3),
    n = x.view().dice[0]
  x.send({ type: 'sail', n })
  x.send({ type: 'end' })
  const open = x.view().auction!
  expect(open).toMatchObject({ index: n, leader: '' })
  x.send({ type: 'raise', amount: open.high - 5 }, 2)
  expect(x.view().auction!.leader).toBe('')
  x.send({ type: 'raise', amount: open.high }, 2)
  x.send({ type: 'raise', amount: open.high + 5 }, 2)
  x.send({ type: 'raise', amount: open.high + 1 }, 0)
  expect(x.view().auction).toMatchObject({ leader: 'p2', high: open.high })
  x.send({ type: 'raise', amount: open.high + 20 }, 0)
  expect(free(x.view(), x.view().sailors[0])).toBe(385 - open.high - 20)
  x.run(11)
  expect(x.view().auction).toBeUndefined()
  expect(x.view().lots[n].owner).toBe('p0')
  expect(x.view().sailors[0].cash).toBe(385 - open.high - 20)
})
it('supports swaps and counter offers, and only the asked captain can answer', () => {
  const x = table(2)
  x.send({ type: 'sail', n: x.view().dice[0] })
  x.send({ type: 'buy' })
  x.send({ type: 'end' })
  const lot = owned(x.view(), 'p0')[0]
  x.send({ type: 'bid', n: lot, amount: 100 }, 1)
  x.send({ type: 'counter', amount: 90 }, 1)
  expect(x.view().deal).toMatchObject({ to: 'p0', amount: 100 })
  x.send({ type: 'sail', n: x.view().dice[0] }, 1)
  expect(x.view().action).toBe('move')
  x.send({ type: 'counter', amount: 160 })
  expect(x.view().deal).toMatchObject({ to: 'p1', amount: 160, round: 2 })
  x.send({ type: 'accept' })
  expect(x.view().lots[lot].owner).toBe('p0')
  x.send({ type: 'accept' }, 1)
  expect(x.view().lots[lot].owner).toBe('p1')
  expect(x.view().sailors[1].cash).toBe(225)
  x.send({ type: 'bid', n: lot, amount: 100 }, 1)
  expect(x.view().deal).toBeUndefined()
})
it('trades a lot with cash and rejects invalid swap indices without using the offer', () => {
  const x = table(2)
  x.view().lots[1].owner = 'p0'
  x.view().lots[7].owner = 'p1'
  for (const bad of [null, 1.2, '1', NaN, 42, 7, 2]) {
    x.send({ type: 'bid', n: 7, swap: bad, amount: 150 })
    expect(x.view().deal).toBeUndefined()
  }
  x.send({ type: 'bid', n: 7, swap: 1, amount: 20 })
  x.send({ type: 'counter', amount: 45 }, 1)
  x.send({ type: 'accept' })
  expect(x.view().lots[1].owner).toBe('p1')
  expect(x.view().lots[7].owner).toBe('p0')
  expect(x.view().sailors.map((p) => p.cash)).toEqual([340, 430])
})
it('keeps auction money reserved for a winning bid even when rent is due', () => {
  const x = table(2)
  x.view().dice[0] = 1
  x.send({ type: 'sail', n: 1 })
  x.send({ type: 'end' })
  x.send({ type: 'raise', amount: 385 }, 1)
  x.view().lots[2].owner = 'p0'
  x.view().dice[0] = 2
  x.send({ type: 'sail', n: 2 }, 1)
  expect(x.view().sailors[1].loans).toBe(1)
  x.run(11)
  expect(x.view().lots[1].owner).toBe('p1')
  expect(x.view().sailors[1].cash).toBe(100 - rent(x.view(), 2))
})
it('limits auction extensions and ignores absent players or unknown late joiners', () => {
  const x = table(3)
  x.api.leave('p2')
  x.send({ type: 'loan' }, 2)
  x.api.join({ ...x.users[2], id: 'new' })
  expect(x.view().sailors).toHaveLength(3)
  expect(x.view().sailors[2].cash).toBe(385)
  const y = table(2)
  y.send({ type: 'sail', n: y.view().dice[0] })
  y.send({ type: 'end' })
  for (let j = 0; j < 6; j++) {
    y.run(j === 0 ? 7 : 3)
    y.send({ type: 'raise', amount: 90 + j * 5 }, j % 2)
    expect(y.view().auction!.until).toBeLessThanOrEqual(25000)
  }
  y.run(3.2)
  expect(y.view().auction).toBeUndefined()
})
it('hides contracts and calls, and settles a call on the next sail', () => {
  const x = table(2)
  x.send({ type: 'call', call: 'short' })
  expect(x.view().sailors[0].call).toBe('')
  x.send({ type: 'call', call: 'short' }, 1)
  expect(x.view(1).sailors[1].call).toBe('short')
  expect(x.view(0).sailors[1]).toMatchObject({ call: '?', goals: [] })
  expect(x.view(0).sailors[0].goals).toHaveLength(2)
  x.send({ type: 'sail', n: x.view().dice[0] })
  expect(x.view().sailors[1]).toMatchObject({ cash: 405, call: '', calls: 1 })
  const y = table(2)
  y.send({ type: 'call', call: 'long' }, 1)
  y.send({ type: 'sail', n: y.view().dice[0] })
  expect(y.view().sailors.map((p) => p.cash)).toEqual([400, 370])
})
it('lends, repays and never eliminates a captain', () => {
  const x = table(2)
  for (let i = 0; i < 4; i++) x.send({ type: 'loan' }, 1)
  const p = x.view().sailors[1]
  expect([p.cash, p.loans, worth(x.view(), p)]).toEqual([585, 2, 345])
  x.send({ type: 'repay' }, 1)
  expect(x.view(1).sailors[1]).toMatchObject({ cash: 465, loans: 1 })
})
it('raises rent with tiers, sets, festivals and fog', () => {
  const s = structuredClone(table(2).view())
  s.lots[5].owner = 'p0'
  const base = rent(s, 5)
  s.lots[6].owner = s.lots[7].owner = 'p0'
  expect(rent(s, 5)).toBeCloseTo(base * 2.2, -1)
  s.fest = 1
  expect(rent(s, 5)).toBe(Math.round(price(5) * 0.25 * 2.2 * 1.5))
  s.fog = 9
  expect(rent(s, 5)).toBe(Math.round(price(5) * 0.25 * 2.2 * 0.75))
  expect(goals.set.have(s, s.sailors[0])).toBe(3)
})
it('survives hostile actions', () => {
  const x = table(2),
    bad = [null, 1, 'x', [], {}, { type: {} }, { type: 'input' }]
  const values = [NaN, Infinity, -1, 1.5, 99, '1', null, {}, '__proto__']
  for (const type of [
    'sail',
    'buy',
    'bid',
    'raise',
    'counter',
    'upgrade',
    'emote',
    'call',
    'ferry',
    'done',
    'accept',
  ])
    for (const v of values) bad.push({ type, n: v, amount: v, swap: v, call: v } as never)
  for (const m of bad) for (const n of [0, 1, 7]) x.send(m, n)
  expect(x.view()).toMatchObject({ action: 'move', round: 1 })
  expect(x.view().sailors.map((p) => p.cash)).toEqual([385, 385])
})
it('lets a steward play for a missing captain until they return', () => {
  const x = table(3)
  x.api.leave('p0')
  x.run(9)
  expect(x.view().who).not.toBe('p0')
  expect(x.scores).toHaveLength(0)
  x.api.join(x.users[0])
  expect(x.view().sailors[0].away).toBe(false)
  x.api.leave('p1')
  x.api.leave('p2')
  expect(x.scores).toHaveLength(1)
})
it('finishes full seasons with bots, awards and a graph', () => {
  const spread: number[] = []
  for (let g = 0; g < 12; g++) {
    const x = table(1, { mode: 'practice', rounds: '10' })
    for (let n = 0; n < 1500 && !x.view().over; n++) {
      x.run(1)
      sane(x.view())
    }
    const s = x.view()
    expect(s.over!.awards.length).toBeGreaterThan(0)
    expect(s.graph).toHaveLength(11)
    expect(JSON.stringify(s).length).toBeLessThan(12000)
    const w = s.sailors.map((p) => worth(s, p))
    spread.push(Math.min(...w) / Math.max(...w))
    x.send({ type: 'done' })
    expect(x.scores).toHaveLength(1)
    expect(x.scores[0]).toHaveLength(1)
  }
  expect(spread.reduce((a, b) => a + b) / spread.length).toBeGreaterThan(0.3)
})
