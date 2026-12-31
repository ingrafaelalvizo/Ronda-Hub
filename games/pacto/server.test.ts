import { describe, it, expect } from 'vitest'
import type { Score } from '../../packages/game-sdk'
import server from './server'
import { established } from './fixtures'
import type { TownView } from './shared'

const offer = {
  type: 'offer',
  to: 1,
  clause: 'pass',
  give: 'rock',
  take: 'wood',
  qty: 8,
  get: 0,
  duration: 300,
}
function fixture(n = 2, mode = 'cities', win = 'prosper', allow = true) {
  const players = Array.from({ length: n }, (_, i) => ({
    id: 'id' + i,
    avatar: i,
    name: 'City ' + i,
    handle: 'h' + i,
  }))
  let saved: unknown = mode === 'united' ? undefined : established(n, mode, win),
    results: Score[] = []
  const create = () => {
    const api = server({
      matchId: 'local',
      ownerId: 'id0',
      options: { mode, win, time: '300', settle: '60' },
      players: () => players,
      canHear: () => allow,
      emit() {},
      changed() {},
      now: Date.now,
      save(data) {
        saved = structuredClone(data)
      },
      load() {
        return structuredClone(saved)
      },
      ownsAudio: () => false,
      hasAudio: () => false,
      finish(scores) {
        results = scores
      },
    })
    players.forEach((p) => api.join(p))
    const send = (a: unknown, i = 0) => api.action('id' + i, a)
    const view = (i = 0) => structuredClone(api.view('id' + i)) as TownView
    const time = (seconds: number) => {
      for (let t = 0; t < seconds * 60; t++) api.tick!(1 / 60)
    }
    const build = (plan: string, index: number, i = 0) => send({ type: 'build', plan, index }, i)
    if (mode !== 'united') {
      send({ type: 'resume' })
      for (let i = 1; i < n; i++) send({ type: 'yes' }, i)
    }
    return { send, view, time, build, api, create, results: () => results }
  }
  return create()
}
describe('River Crowns', () => {
  it.each([
    ['rush', false, 1],
    ['rush', true, 0],
    ['siege', true, 1],
  ] as const)('resolves %s against a defended lane (%s)', (style, wall, won) => {
    const f = fixture()
    if (wall) f.build('wall', 2, 1)
    f.build('barracks', 0)
    const raid = { type: 'raid', men: 2, to: 1, lane: 2, style }
    f.send(raid)
    expect(f.view(1).incoming).toHaveLength(0)
    f.send({ type: 'scout', to: 1 })
    f.send(raid)
    f.send(raid)
    expect(f.view(1).incoming).toHaveLength(1)
    expect(f.view().mine.militia).toBe(0)
    f.time(17)
    expect(f.view().mine.raidsWon).toBe(won)
    expect(f.view(1).mine.shieldUntil > 17).toBe(!!won)
  })
  it('requires barracks, spends supplies and trains guards in sequence', () => {
    const f = fixture()
    f.send({ type: 'train' })
    expect(f.view().mine.training).toHaveLength(0)
    f.build('barracks', 0)
    f.send({ type: 'train' })
    f.send({ type: 'train' })
    expect(f.view().mine.training).toHaveLength(2)
    f.time(4)
    expect(f.view().mine.militia).toBe(3)
    f.time(3)
    expect(f.view().mine.militia).toBe(4)
  })
  it('splits a timed draw, ignores malformed orders and shields an allied garrison', () => {
    const f = fixture(3, 'cities', 'wonder')
    f.build('wonder', -1)
    f.build('wonder', 7)
    f.build('invalid', 0)
    expect(f.view().mine.stock.rock).toBe(17)
    f.send({ type: 'bridge', to: 0, men: 0 })
    f.send({ ...offer, to: 2, qty: 0, clause: 'shield' })
    f.send({ type: 'sign', id: 1 }, 2)
    f.send({ type: 'bridge', to: 0, men: 2 }, 2)
    expect(f.view(2).mine.militia).toBe(2)
    f.send({ type: 'bridge', to: 0, men: 1 }, 1)
    expect(f.view().bridges[0].owner).toBe(0)
    f.time(307)
    expect(f.view().result).toContain('Tie')
    expect(f.results().map((r) => r.points)).toEqual([0, 0, 0])
  })
  it('reserves a recurring exchange once per leg and checks both accounts', () => {
    const f = fixture()
    f.send({ ...offer, clause: 'trade', qty: 8, get: 2 })
    f.send({ type: 'sign', id: 1 }, 1)
    f.time(20)
    const initial = f.view().mine.stock.rock
    f.send({ type: 'shipment', id: 1 })
    f.send({ type: 'shipment', id: 1 })
    expect(f.view().mine.stock.rock).toBe(initial - 8)
    f.time(20)
    f.send({ type: 'shipment', id: 1 })
    expect(f.view().deals[0].transit).toBe(0)
  })
  it('supports a peaceful growth victory without claiming a bridge', () => {
    const f = fixture()
    const plan: [string, number][] = [
      ['field', 0],
      ['home', 2],
      ['home', 6],
      ['field', 4],
      ['home', 10],
      ['market', 12],
      ['mine', 17],
      ['road', 8],
      ['field', 14],
      ['home', 15],
      ['home', 18],
      ['road', 16],
      ['wonder', 19],
      ['upgrade', 7],
      ['upgrade', 5],
      ['upgrade', 13],
      ['upgrade', 1],
      ['upgrade', 9],
      ['upgrade', 7],
      ['upgrade', 2],
      ['upgrade', 6],
      ['wonder', 20],
    ]
    // One decision at a time, in order, as soon as the city can pay for it.
    while (!f.results().length) {
      const [type, index] = plan[0] ?? ['', 0]
      const before = f.view().mine.logs[0]
      if (type === 'upgrade') f.send({ type, index })
      else if (type) f.build(type, index)
      if (type && f.view().mine.logs[0] !== before) plan.shift()
      f.time(1)
    }
    expect(f.results()[0].points).toBe(f.view().all[0].economy + f.view().all[0].population)
    expect(f.results()[0].points).toBeGreaterThan(f.results()[1].points)
    expect(f.view().result).toContain('South Bloom')
    expect(f.view().seconds).toBe(300)
    expect(f.view().bridges[0].owner).toBe(-1)
  })
  it('makes stone-for-passage binding once, refunds cargo on breach and invalidates the route', () => {
    const f = fixture()
    f.send({ type: 'bridge', to: 0, men: 0 }, 1)
    const initial = f.view().mine.stock
    expect(f.view().route[1]).toBe('Barge')
    f.send(offer)
    f.send({ type: 'sign', id: 1 }, 1)
    f.send({ type: 'sign', id: 1 }, 1)
    f.send({ type: 'shipment', id: 1 })
    expect(f.view().mine.stock.rock).toBe(initial.rock - 8)
    expect(f.view().deals[0].signed).toHaveLength(2)
    expect(f.view().route[1]).toBe('Bridge 1')
    f.time(5)
    f.send({ type: 'cancel', id: 1 })
    f.send({ type: 'cancel', id: 1 })
    expect(f.view().mine.stock.rock).toBe(initial.rock)
    expect(f.view().mine.stock.coin).toBe(initial.coin - 4)
    expect(f.view().route[1]).toBe('Barge')
    expect(f.view(1).deals).toHaveLength(0)
  })
  it('validates counteroffers, delivery at the bridge, rejection of old signatures and expiration', () => {
    const f = fixture(3)
    f.send({ type: 'bridge', to: 0, men: 0 }, 1)
    f.send(offer)
    expect(f.view(2).deals).toHaveLength(0)
    f.send({ ...offer, to: 0, qty: 2, get: 5, give: 'wood', take: 'rock', counter: 1, duration: 60 }, 1)
    f.send({ type: 'sign', id: 1 })
    f.send({ type: 'sign', id: 2 }, 2)
    expect(f.view().deals[0].live).toBe(false)
    f.send({ type: 'sign', id: 2 })
    f.time(8)
    expect(f.view().mine.trades).toBe(1)
    expect(f.view(1).mine.trades).toBe(1)
    f.time(52)
    expect(f.view().deals).toHaveLength(0)
    expect(f.view().route[1]).toBe('Barge')
  })
  it('resolves a bridge race and transfer of control, then scores military victory', () => {
    const f = fixture(2, 'cities', 'guard')
    const span = { type: 'bridge', to: 0, men: 0 }
    f.send(span)
    f.send(span, 1)
    expect(f.view(1).mine.stock.rock).toBe(17)
    expect(f.view().bridges[0].owner).toBe(0)
    f.send({ ...span, men: 1 })
    f.send({ ...span, men: 2 }, 1)
    expect(f.view().bridges[0]).toMatchObject({ owner: 1, guards: 1 })
    f.time(97)
    expect(f.results()[1].points).toBeGreaterThan(f.results()[0].points)
  })
  it('requires unanimous agreement to save and reload a city, keeps roles shared and excludes public rooms', () => {
    const f = fixture(3, 'united')
    f.build('home', 0, 1)
    f.build('mine', 0, 2)
    expect(f.view(2).mine.plots[0]).toBe('home')
    f.send({ type: 'save' })
    f.send({ type: 'yes' }, 1)
    expect(f.view().hasSave).toBe(false)
    f.send({ type: 'yes' }, 2)
    const next = f.create()
    expect(next.view().hasSave).toBe(true)
    next.send({ type: 'resume' })
    next.send({ type: 'yes' }, 1)
    expect(next.view().mine.plots[0]).toBe('')
    next.send({ type: 'yes' }, 2)
    expect(next.view().mine.plots[0]).toBe('home')
    const publicGame = fixture(2, 'cities', 'prosper', false)
    publicGame.send({ type: 'save' })
    expect(publicGame.view().ballot).toBeUndefined()
  })
  it('limits the 8-city view to allies until a scout returns, and recovers abandoned cities', () => {
    const f = fixture(8, 'teams', 'wonder')
    expect(f.view().all[1].city).toBeUndefined()
    expect(f.view().all[2].city).toBeDefined()
    f.send({ type: 'scout', to: 1 })
    expect(f.view().all[1].city).toBeDefined()
    f.time(45)
    expect(f.view().all[1].city).toBeUndefined()
    f.api.leave('id1')
    expect(f.view().all[1].owners).toEqual(['Local council'])
    expect(f.view().bridges).toHaveLength(4)
  })
  it('shares a monument win through a signed alliance and honors a solo town', () => {
    const f = fixture(3, 'cities', 'wonder')
    f.send({ ...offer, clause: 'union', qty: 0, duration: 300 })
    f.send({ type: 'sign', id: 1 }, 1)
    for (const i of [0, 1]) f.build('mine', 0, i)
    f.time(60)
    for (const i of [0, 1]) for (const index of [2, 4, 6]) f.build('wonder', index, i)
    f.time(9)
    expect(f.results()[0].points).toBe(1000)
    expect(f.results()[1].points).toBe(1000)
    expect(f.results()[2].points).toBe(0)
    const solo = fixture(1, 'practice')
    solo.send(offer)
    solo.time(4)
    expect(solo.view().deals[0].live).toBe(true)
  })
})
