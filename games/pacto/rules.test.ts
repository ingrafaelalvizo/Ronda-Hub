import { describe, it, expect } from 'vitest'
import type { Score } from '../../packages/game-sdk'
import server from './server'
import { established } from './fixtures'
import { cap, idle, near, plots, preview, type TownView } from './shared'

function table(n: number, options: Record<string, string>, saved?: unknown, matchId = 'local') {
  const events: Record<string, unknown>[] = [],
    results: Score[][] = [],
    saves: unknown[] = []
  const api = server({
    matchId,
    ownerId: 'id0',
    options: { mode: 'cities', win: 'prosper', time: '300', rivals: 'none', ...options },
    players: () => [],
    canHear: () => true,
    emit: (e: unknown) => events.push(e as Record<string, unknown>),
    changed() {},
    now: Date.now,
    save: (d: unknown) => saves.push(structuredClone(d)),
    load: () => structuredClone(saved),
    ownsAudio: () => false,
    hasAudio: () => false,
    finish: (s: Score[]) => results.push(s),
  })
  const join = (i: number) => api.join({ id: 'id' + i, avatar: i, name: 'City ' + i, handle: 'h' + i })
  for (let i = 0; i < n; i++) join(i)
  return {
    api,
    join,
    events,
    results,
    saves,
    send: (a: unknown, i = 0) => api.action('id' + i, a),
    view: (i = 0) => structuredClone(api.view('id' + i)) as TownView,
    time(seconds: number) {
      for (let t = 0; t < seconds * 60; t++) api.tick!(1 / 60)
    },
  }
}
function settled(n: number, mode = 'cities') {
  const f = table(n, { mode }, established(n, mode, 'prosper'))
  f.send({ type: 'resume' })
  for (let i = 1; i < n; i++) f.send({ type: 'yes' }, i)
  return f
}
function start(n: number, win = 'prosper', mode = 'cities') {
  const f = table(n, { settle: '60', mode, win })
  for (let i = 0; i < n; i++) {
    for (const [index, plan] of [
      [5, 'home'],
      [1, 'field'],
      [3, 'woodmill'],
    ])
      f.send({ type: 'build', index, plan }, i)
  }
  for (let turn = 0; turn < 7; turn++) {
    for (let i = 0; i < n; i++) f.send({ type: 'gather' }, i)
    f.time(8)
  }
  f.time(4)
  return f
}
describe('River Crowns kingdoms', () => {
  it('starts with zero, founds from a house anywhere, grants starter builds once and times manual gathering', () => {
    const f = table(2, { settle: '60' })
    const beginning = f.view()
    expect(beginning).toMatchObject({
      phase: 'settle',
      reveal: 60,
      mine: { people: 0, militia: 0, stock: { wood: 0, rock: 0, coin: 0, food: 0 } },
    })
    expect(beginning.mine.plots.every((t) => !t)).toBe(true)
    f.send({ type: 'build', plan: 'field', index: 1 })
    f.send({ type: 'gather' })
    f.time(24)
    expect(f.view().mine).toEqual(beginning.mine)
    f.send({ type: 'build', plan: 'home', index: 7 })
    expect(f.view().mine.plots[6]).toBe('hall')
    expect(f.view().mine.people).toBe(4)
    f.send({ type: 'build', plan: 'field', index: 1 })
    f.send({ type: 'build', plan: 'woodmill', index: 4 })
    expect(f.view().mine.crew[1]).toBe(2)
    f.send({ type: 'clear', index: 1 })
    f.send({ type: 'build', plan: 'field', index: 1 })
    expect(f.view().mine.plots[1]).toBe('')
    for (let i = 0; i < 5; i++) f.send({ type: 'gather' })
    expect(f.view().mine.stock).toEqual({ wood: 4, rock: 4, food: 4, coin: 3 })
    f.time(8)
    const rock = f.view().mine.stock.rock
    f.send({ type: 'gather' })
    expect(f.view().mine.stock.rock).toBe(rock + 4)
  })
  it('keeps all other settlements private, blocks cross-river effects and reveals everyone together', () => {
    const f = table(3, { mode: 'teams', settle: '60' })
    for (const i of [0, 1, 2]) {
      f.send({ type: 'build', plan: 'home', index: i }, i)
      f.send({ type: 'gather' }, i)
    }
    f.time(59)
    f.send({ type: 'bridge', to: 0, men: 0 })
    f.send({ type: 'scout', to: 1 })
    f.send({
      type: 'offer',
      to: 1,
      clause: 'union',
      give: 'wood',
      take: 'food',
      qty: 0,
      get: 0,
      duration: 60,
    })
    f.send({ type: 'cheer', n: 1 })
    const v = f.view()
    expect(v.bridges[0].owner).toBe(-1)
    expect(v.mine.discovered).toEqual({})
    expect(v.deals).toEqual([])
    expect(
      v.all
        .slice(1)
        .every((c) => c.hidden && !c.city && !c.score && !c.owners.length && !c.look.some(Boolean)),
    ).toBe(true)
    expect(f.events.map((e) => e.type)).toEqual(['error', 'error', 'error'])
    f.time(1)
    expect(f.view().phase).toBe('river')
    expect(f.view().all[1].population).toBeGreaterThan(0)
    expect(f.view().all[2].city).toBeDefined()
    expect(f.events).toContainEqual({ type: 'reveal' })
  })
  it('supports a direct alliance of two without annexation or permission to spend each other’s treasury', () => {
    const f = start(2)
    const points = f.view().all.reduce((sum, c) => sum + c.economy + c.population, 0)
    f.send({
      type: 'offer',
      to: 1,
      clause: 'union',
      give: 'wood',
      take: 'food',
      qty: 0,
      get: 0,
      duration: 300,
    })
    f.send({ type: 'sign', id: f.view(1).deals[0].id }, 1)
    expect(f.view().all[1]).toMatchObject({ ally: true, score: points, crown: 1 })
    f.send({ type: 'build', town: 1, index: 8, plan: 'mine' })
    expect(f.view(1).mine.plots[8]).toBe('')
    f.time(240)
    expect(f.view().winners).toEqual([0, 1])
    expect(f.view().seconds).toBe(300)
  })
  it('inherits playable provinces and one treasury through repeated annexations, restores ownership, and ends on the last crown', () => {
    const f = start(3, 'standing')
    for (const i of [0, 2]) {
      f.send({ type: 'build', plan: 'barracks', index: 0 }, i)
      for (let j = 0; j < 3; j++) f.send({ type: 'train' }, i)
    }
    f.send({ type: 'build', plan: 'market', index: 11 }, 1)
    f.send({ type: 'bridge', to: 0, men: 0 }, 1)
    f.time(10)
    function conquer(from: number, to: number) {
      for (let hearts = 2; hearts >= 0; hearts--) {
        const raid = { type: 'raid', to, men: Math.min(3, f.view(from).mine.militia), style: 'rush', lane: 2 }
        f.send({ type: 'scout', to }, from)
        f.send(raid, from)
        expect(f.view(to).incoming).toHaveLength(1)
        f.time(9)
        expect(f.view(from).all[to].hearts).toBe(hearts)
        if (!hearts) break
        f.send(raid, from)
        expect(f.view(to).incoming).toHaveLength(0)
        f.time(26)
      }
      expect(f.view(to).eliminated).toBe(true)
    }
    conquer(0, 1)
    expect(f.view().all[0].lands).toEqual([0, 1])
    expect(f.view().all[1].city?.plots[11]).toBe('market')
    expect(f.view().bridges[0].owner).toBe(0)
    const prior = f.view().mine.stock
    f.send({ type: 'build', town: 1, plan: 'mine', index: 8 }, 1)
    expect(f.view().all[1].city?.plots[8]).toBe('')
    f.send({ type: 'build', town: 1, plan: 'mine', index: 8 })
    expect(f.view().all[1].city?.plots[8]).toBe('mine')
    expect(f.view().mine.stock.wood).toBe(prior.wood - 6)
    expect(f.view().all[1].city?.stock).toEqual(f.view().mine.stock)
    f.send({ type: 'save' })
    f.send({ type: 'yes' }, 1)
    f.send({ type: 'yes' }, 2)
    const restored = table(3, { win: 'standing', settle: '60' }, JSON.parse(JSON.stringify(f.saves[0])))
    restored.send({ type: 'resume' })
    restored.send({ type: 'yes' }, 1)
    restored.send({ type: 'yes' }, 2)
    expect(restored.view(1).eliminated).toBe(true)
    restored.send({ type: 'build', town: 1, index: 14, plan: 'road' })
    expect(restored.view().mine.stock.rock).toBe(prior.rock - 3)
    expect(restored.view().mine.stock).toEqual(restored.view().all[1].city?.stock)
    conquer(2, 0)
    const final = f.view(2)
    expect(final.all[2].lands).toEqual([0, 1, 2])
    expect(final.all[1].city?.plots[8]).toBe('mine')
    expect(final.bridges[0].owner).toBe(2)
    expect(final.phase).toBe('results')
    expect(final.winners).toEqual([2])
    expect(final.seconds).toBeLessThan(final.limit)
    f.time(7)
    expect(f.results[0].slice(0, 2).every((s) => s.points === 0)).toBe(true)
  })
})
describe('River Crowns economy', () => {
  it('rewards neighbors and assigns workers within the population', () => {
    const f = settled(2)
    const c = f.view().mine
    expect(near(0).sort()).toEqual([1, 5])
    expect(preview(c, 0, 'field').gain).toBeGreaterThan(preview(c, 28, 'field').gain)
    expect(preview(c, 12, 'home').gain).toBe(2)
    expect(idle(c)).toBe(0)
    f.send({ type: 'staff', index: 1, crew: 3 })
    expect(f.view().mine.crew[1]).toBe(2)
    f.send({ type: 'staff', index: 3, crew: 1 })
    f.send({ type: 'staff', index: 1, crew: 3 })
    expect(f.view().mine.crew[1]).toBe(3)
  })
  it('opens more land with the town hall', () => {
    const f = settled(1, 'practice')
    f.send({ type: 'build', plan: 'road', index: 22 })
    expect(f.view().mine.plots[22]).toBe('')
    f.time(12)
    f.send({ type: 'upgrade', index: 7 })
    f.send({ type: 'build', plan: 'road', index: 22 })
    expect(f.view().mine.tier).toBe(2)
    expect(f.view().mine.plots[22]).toBe('road')
  })
  it('moves market prices against the buyer', () => {
    const f = settled(2)
    const before = f.view().prices.rock
    f.send({ type: 'buy', good: 'rock' })
    expect(f.view().mine.stock.rock).toBe(22)
    expect(f.view(1).prices.rock).toBeGreaterThan(before)
    const { coin } = f.view().mine.stock
    f.send({ type: 'sell', good: 'rock' })
    expect(f.view().mine.stock.coin).toBeLessThan(20)
    expect(f.view().mine.stock.coin).toBeGreaterThan(coin)
  })
  it('sets a robbed lane on fire, lets a partner help and remembers a broken promise', () => {
    const f = settled(3)
    f.send({ type: 'build', plan: 'barracks', index: 0 })
    f.send({ type: 'scout', to: 1 })
    f.send({ type: 'raid', to: 1, lane: 1, men: 2, style: 'rush' })
    f.time(9)
    const [fire] = f.view(1).mine.fires
    expect(fire.index % 5).toBe(1)
    const douse = { type: 'douse', to: 1, index: fire.index }
    for (let n = 0; n < 4; n++) f.send(douse, 2)
    expect(f.view(1).mine.fires).toHaveLength(1)
    f.send(
      { type: 'offer', to: 1, give: 'wood', take: 'rock', qty: 0, get: 0, clause: 'shield', duration: 120 },
      2,
    )
    const deal = f.view(1).deals[0]
    f.send({ type: 'sign', id: deal.id }, 1)
    for (let n = 0; n < 3; n++) f.send(douse, 2)
    expect(f.view(1).mine.fires).toHaveLength(0)
    f.send({ type: 'cancel', id: deal.id }, 2)
    expect(f.view().all[2].oath).toBeGreaterThan(60)
  })
  it('stops a raid when the guards brace the right lane with the right weapon', () => {
    const run = (stance: string) => {
      const f = settled(2)
      f.send({ type: 'build', plan: 'barracks', index: 0 })
      f.send({ type: 'scout', to: 1 })
      f.send({ type: 'raid', to: 1, lane: 3, men: 2, style: 'rush' })
      f.time(2)
      f.send({ type: 'rally', lane: 3, stance }, 1)
      f.time(8)
      return f.view().battles[0].won
    }
    expect(run('spears')).toBe(false)
    expect(run('archers')).toBe(true)
  })
})
describe('River Crowns table', () => {
  it('ignores hostile input', () => {
    const f = table(2, {})
    const before = JSON.stringify(f.view())
    const junk = [
      null,
      7,
      'x',
      [],
      {},
      { type: 'build' },
      { type: 'build', plan: 'hall', index: 0 },
      { type: 'build', plan: 'road', index: NaN },
      { type: 'staff', index: 1, crew: 99 },
      { type: 'raid', to: 0, lane: 9, men: 1e9, style: 'rush' },
      { type: 'douse', to: 7, index: 29 },
      { type: 'bridge', to: 7, men: 0 },
      { type: 'offer', to: 1, qty: -5 },
      { type: 'cheer', n: 80 },
      { type: '__proto__' },
      { type: 'accept' },
      { type: 'deliver' },
      { type: 'sign', id: 99 },
    ]
    for (const j of junk) expect(() => f.send(j)).not.toThrow()
    f.api.action('stranger', { type: 'train' })
    expect(JSON.stringify(f.view())).toBe(before)
  })
  it('hides military plans, fills the river and keeps a town after a reconnect', () => {
    const f = table(2, { rivals: 'fill' })
    f.time(1)
    expect(f.view().all).toHaveLength(4)
    f.send({ type: 'build', plan: 'home', index: 5 }, 1)
    f.send({ type: 'gather' }, 1)
    f.send({ type: 'build', plan: 'wall', index: 0 }, 1)
    expect(f.view().all[1].hidden).toBe(true)
    f.time(119)
    expect(f.view().all[1].look[0]).toBe('?')
    f.api.leave('id1')
    f.time(3)
    f.join(1)
    expect(f.view(1).mine.id).toBe(1)
    expect(f.view(1).all[1].owners).toEqual(['City 1'])
    f.join(5)
    expect(f.view(5).mine.id).toBe(2)
  })
  it('restores a city saved before the land grew and keeps unknown documents', () => {
    const f = settled(1, 'practice')
    f.send({ type: 'save' })
    const doc = f.saves[0] as { state: { cities: Record<string, unknown>[]; council: object } }
    for (const c of doc.state.cities) {
      for (const k of ['crew', 'mood', 'fires', 'broken', 'rally', 'bannerAt', 'fame', 'oath', 'valor'])
        delete c[k]
      c.plots = (c.plots as string[]).slice(0, 20)
      c.levels = (c.levels as number[]).slice(0, 20)
    }
    for (const k of ['battles', 'prices', 'history', 'moments'])
      delete (doc.state as Record<string, unknown>)[k]
    const next = table(1, { mode: 'practice' }, doc)
    next.send({ type: 'resume' })
    const { mine } = next.view()
    expect(mine.plots).toHaveLength(plots)
    expect(mine.crew[1]).toBe(2)
    next.time(30)
    expect(cap(next.view().mine)).toBe(14)
    const odd = table(1, { mode: 'practice' }, { version: 9, treasure: true })
    odd.send({ type: 'save' })
    expect(odd.saves[0]).toMatchObject({ version: 1, legacy: { treasure: true } })
  })
  it.each(['prosper', 'wonder', 'guard'])('lets local rulers finish a lively %s match', (win) => {
    for (const id of ['a', 'b', 'c']) {
      const f = table(1, { mode: 'practice', win, rivals: 'fill' }, undefined, id)
      f.time(307)
      const v = f.view()
      expect(f.results).toHaveLength(1)
      expect(v.history!.length).toBeGreaterThan(20)
    }
  })
  it('keeps views small and steps cheap with eight cities', () => {
    const f = table(8, {})
    for (let i = 0; i < 8; i++) f.api.leave('id' + i)
    f.join(0)
    const start = performance.now()
    f.time(200)
    expect((performance.now() - start) / 200).toBeLessThan(12)
    expect(JSON.stringify(f.view()).length).toBeLessThan(20000)
  })
})
