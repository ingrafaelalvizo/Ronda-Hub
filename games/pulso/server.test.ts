import { describe, expect, it } from 'vitest'
import type { GameContext, Player } from '../../packages/game-sdk'
import { K, look } from './parts'
import { levels } from './levels'
import { type Doc, read } from './book'
import { heading, route } from './layout'
import { ghost } from './solutions'
import pulso from './server'

const person = (id: string): Player => ({ id, name: 'P ' + id }) as Player
function room(options: Record<string, unknown> = {}, saved?: unknown, ids = ['a']) {
  const events: any[] = [],
    saves: Doc[] = [],
    ends: any[] = []
  const players = ids.map(person)
  const ctx = {
    matchId: 'match-1',
    ownerId: 'a',
    options: { mode: 'team', mission: 0, ...options },
    players: () => players,
    now: () => 1000,
    emit: (e: unknown, to?: string) => events.push({ ...(e as object), to: to ?? '*' }),
    changed: () => {},
    finish: (s: unknown) => ends.push(s),
    load: () => saved,
    save: (d: Doc) => saves.push(d),
  } as unknown as GameContext
  const api = pulso(ctx),
    view = () => api.view!('a') as any
  players.forEach((p) => api.join(p))
  return {
    api,
    events,
    saves,
    ends,
    view,
    act: (data: unknown, id = 'a') => api.action(id, data),
    run: (s: number) => {
      for (let i = 0; i < s * 60; i++) api.tick!(1 / 60)
    },
    put: (k: number, c: number, r = 0, v = 0, m = 0, id = 'a') =>
      api.action(id, { type: 'edit', g: 0, n: 0, e: { t: 'put', p: [[c, k, r, m, v]] } }),
    line: (w: number, points: [number, number][], id = 'a') => {
      const cells = points.map(([x, y]) => y * w + x),
        path = [cells[0], ...cells.slice(1).flatMap((c, i) => route(w, cells[i], c))]
      const p = path.map((c, i) => [
        c,
        K.belt,
        i < path.length - 1 ? heading(w, c, path[i + 1]) : heading(w, path[i - 1], c),
        0,
        0,
      ])
      api.action(id, { type: 'edit', g: 0, n: 0, e: { t: 'put', p } })
    },
  }
}
type Room = ReturnType<typeof room>
const items = (r: Room) => {
  const { it } = r.view()
  return Array.from({ length: it.length / 3 }, (_, i) => ({
    id: it[i * 3],
    k: it[i * 3 + 1],
    c: it[i * 3 + 2] % 10000,
  }))
}
const worker = (r: Room, id = 'a') => r.view().crew.find((c: any) => c.id === id)
const jamAt = (r: Room, c: number) => {
  const { st } = r.view()
  for (let i = 0; i < st.length; i += 5) if (st[i] === c) return st[i + 1]
  return 0
}
function build(r: Room, index: number) {
  for (const l of ghost(levels[index])) r.put(l[1], l[0], l[2], l[4], l[3])
  for (const l of ghost(levels[index]))
    for (const port of [0, 1])
      if ((l[5 + port] ?? -1) >= 0)
        r.act({ type: 'edit', g: 0, n: 0, e: { t: 'wire', from: l[5 + port], to: l[0], port } })
}

describe('campaign room', () => {
  it('ships a level, stores the best run and offers the next one', () => {
    const r = room({ mission: 1 })
    build(r, 0)
    r.act({ type: 'start' })
    r.run(20)
    expect(r.view()).toMatchObject({
      phase: 'done',
      result: { stars: 7, fresh: 7 },
      best: r.saves.at(-1)!.levels.first.best,
    })
    r.act({ type: 'reset' })
    r.line(13, [
      [1, 3],
      [5, 3],
      [5, 6],
      [1, 6],
    ])
    r.act({ type: 'start' })
    r.run(20)
    const { result } = r.view()
    expect(result.stars & 2).toBe(0)
    expect(result.before.cost).toBeLessThan(result.cost)
    expect(r.view().best.cost).toBe(result.before.cost)
    r.act({ type: 'level', n: 1 })
    expect(r.view()).toMatchObject({ level: 1, phase: 'plan' })
    r.act({ type: 'level', n: 9 })
    expect(r.view().level).toBe(1)
  })
  it('lets the crew vote when a guest wants another level', () => {
    const r = room({ mission: 1 }, undefined, ['a', 'b', 'c'])
    build(r, 0)
    r.act({ type: 'start' })
    r.run(20)
    r.act({ type: 'level', n: 1 }, 'a')
    r.act({ type: 'level', n: 0 }, 'b')
    expect(r.view()).toMatchObject({ level: 1, ask: { n: 0, by: 'b' } })
    r.act({ type: 'level', n: 0 }, 'c')
    expect(r.view().level).toBe(0)
  })
  it('keeps undo personal', () => {
    const r = room({ mission: 1 }, undefined, ['a', 'b'])
    r.put(K.belt, 30, 0, 0, 0, 'a')
    r.put(K.belt, 31, 0, 0, 0, 'b')
    r.events.length = 0
    r.act({ type: 'undo' }, 'a')
    expect(r.events.find((e) => e.type === 'edit').l).toEqual([[30]])
    r.act({ type: 'undo' }, 'a')
    r.act({ type: 'redo' }, 'a')
    expect(r.events.filter((e) => e.type === 'edit').at(-1).l[0][0]).toBe(30)
  })
})

describe('hands', () => {
  it('carries, throws to a friend and never loses the parcel', () => {
    const r = room({ mission: 1 }, undefined, ['a', 'b'])
    r.line(13, [
      [1, 2],
      [4, 2],
    ])
    r.act({ type: 'start' })
    r.run(6)
    const all = items(r).length,
      first = items(r).find((i) => i.c === 2 * 13 + 4)!
    r.act({ type: 'hands', what: 'grab', id: first.id, c: first.c })
    r.run(2)
    expect(worker(r).hold).toBe(first.k)
    r.act({ type: 'hands', what: 'put', c: 0, to: 'b' })
    r.run(1.5)
    expect(worker(r).hold).toBe(-1)
    expect(worker(r, 'b').hold).toBe(first.k)
    // Leaving with a parcel in hand puts it on the ground.
    r.api.leave('b')
    expect(items(r).some((i) => i.id === first.id)).toBe(true)
    expect(items(r).length).toBeGreaterThanOrEqual(all)
  })
  it('pulls levers and rings the bell', () => {
    const r = room({ mode: 'sandbox' })
    r.put(K.lever, 900)
    r.act({ type: 'hands', what: 'use', c: 900 })
    r.run(6)
    const { sg } = r.view()
    expect(sg.some((c: number, i: number) => i % 2 === 0 && c === 900 && sg[i + 1] === 1)).toBe(true)
    r.act({ type: 'hands', what: 'bell' })
    r.run(8)
    expect(r.events.some((e) => e.n === 'bell' && e.who === 'a')).toBe(true)
  })
})

describe('guests', () => {
  it('welcomes late joiners and returning players with the full plan', () => {
    const r = room({ mission: 1 })
    r.put(K.belt, 30)
    r.api.join(person('z'))
    const plan = r.events.filter((e) => e.type === 'plan' && e.to === 'z').at(-1)
    expect(plan.l.some((l: number[]) => l[0] === 30)).toBe(true)
    expect(plan.rev).toBe(r.view().rev)
    r.api.leave('z')
    r.api.join(person('z'))
    r.api.join(person('z'))
    expect(r.view().crew.map((c: any) => c.id)).toEqual(['a', 'z'])
    expect(new Set(r.view().crew.map((c: any) => c.slot)).size).toBe(2)
  })
  it('shrugs off hostile messages in every mode', () => {
    const odd = [
      undefined,
      null,
      NaN,
      Infinity,
      -1,
      1e12,
      0.5,
      '',
      'x'.repeat(9999),
      [],
      {},
      [[NaN]],
      { t: 'put', p: 'x' },
      true,
    ]
    const types = [
      'cursor',
      'edit',
      'undo',
      'redo',
      'hands',
      'emote',
      'sync',
      'pause',
      'speed',
      'step',
      'start',
      'reset',
      'level',
      'slot',
      'sample',
      'pick',
      'again',
      'trick',
      '__proto__',
      'constructor',
    ]
    for (const mode of ['team', 'rush', 'vs', 'sandbox']) {
      const r = room({ mode }, undefined, ['a', 'b'])
      for (const o of odd) r.act(o)
      for (const type of types)
        for (const o of odd)
          r.act(
            {
              type,
              x: o,
              y: o,
              tool: o,
              e: o,
              g: o,
              n: o,
              c: o,
              id: o,
              to: o,
              what: 'grab',
              key: 'save',
              name: o,
              on: o,
            },
            'b',
          )
      for (const what of ['grab', 'put', 'use', 'walk', 'bell', '__proto__'])
        for (const o of odd) r.act({ type: 'hands', what, c: o, id: o, to: o }, 'b')
      r.act({ type: 'edit', g: 1, n: 1, e: { t: 'put', p: Array(5000).fill([1, 1, 1, 1, 1]) } }, 'b')
      r.act({ type: 'start' }, 'nobody')
      r.run(3)
      let broken = 0
      const text = JSON.stringify(r.view(), (_, v) =>
        typeof v === 'number' && !Number.isFinite(v) ? ++broken : v,
      )
      expect(broken).toBe(0)
      expect(text.length).toBeLessThan(20_000)
      r.api.dispose?.()
      r.act({ type: 'start' })
      r.run(0.1)
    }
  })
  it('keeps the view small on a crowded floor', () => {
    const r = room({ mode: 'sandbox' })
    r.act({ type: 'reset' })
    for (let y = 0; y < 24; y += 2) {
      r.put(K.chute, y * 40, 0, 5)
      r.line(40, [
        [1, y],
        [39, y],
      ])
    }
    r.run(60)
    expect(items(r).length).toBeGreaterThan(400)
    expect(JSON.stringify(r.view()).length).toBeLessThan(20_000)
  })
})

describe('saves', () => {
  it('keeps an old or damaged document under legacy', () => {
    const old = { version: 1, plans: { 'level-1': [1, 2, 3] } }
    const r = room({ mission: 1 }, old)
    r.put(K.belt, 30)
    r.api.dispose!()
    expect(r.saves.at(-1)).toMatchObject({ version: 2, legacy: old })
    // Opening the new save again still carries it.
    expect(read(r.saves.at(-1)).legacy).toEqual(old)
    for (const bad of [
      'text',
      7,
      [],
      { version: 2, levels: 4, free: null, rush: 'x' },
      { version: 2, levels: { first: { plan: [[NaN], 'a', [1, 2, 3, 4, 5]] } } },
    ])
      expect(() => room({}, bad).run(0.2)).not.toThrow()
    expect(read('text').legacy).toBe('text')
  })
  it('restores plans, stars and layouts', () => {
    const r = room({ mission: 1 })
    build(r, 0)
    r.act({ type: 'start' })
    r.run(20)
    r.api.dispose!()
    const again = room({}, r.saves.at(-1))
    expect(again.view()).toMatchObject({ level: 1, progress: [7, ...Array(15).fill(-1)] })
    const free = room({ mode: 'sandbox' }, r.saves.at(-1), ['a', 'b'])
    free.put(K.lamp, 959, 0, 3)
    free.act({ type: 'slot', key: 'save', n: 2, name: ' My <b>hall</b> ' })
    free.act({ type: 'sample', key: 'hall' })
    free.act({ type: 'slot', key: 'clear', n: 2 }, 'b')
    expect(free.view().slots[2].name).toBe('My bhall/b')
    free.act({ type: 'slot', key: 'load', n: 2 })
    expect(
      free.events
        .filter((e) => e.type === 'plan')
        .at(-1)
        .l.at(-1)
        .slice(0, 5),
    ).toEqual([959, K.lamp, 0, 0, 3])
    free.api.dispose!()
    expect(free.saves.at(-1)!.levels.first.stars).toBe(7)
  })
})

describe('rush hour', () => {
  it('sends trucks, forgives three misses, then offers a fresh start and keeps the record', () => {
    const r = room({ mode: 'rush' })
    r.act({ type: 'start' })
    r.run(3)
    expect(r.view().od.some((o: any) => !o.shut && o.w.length)).toBe(true)
    r.run(150)
    expect(r.view()).toMatchObject({ phase: 'over', hearts: 0 })
    r.act({ type: 'again' })
    expect(r.view()).toMatchObject({ phase: 'plan', shift: 1, score: 0, hearts: 3 })
  })
  it('pays for shipped trucks, votes on upgrades and breaks machines that kicks repair', () => {
    const r = room({ mode: 'rush' }, undefined, ['a', 'b'])
    r.line(24, [
      [1, 3],
      [1, 0],
      [22, 0],
      [22, 11],
    ])
    r.line(24, [
      [1, 9],
      [20, 9],
      [20, 1],
    ])
    for (const y of [2, 6, 10]) r.put(K.sorter, y * 24 + 22, 1, 6, 1)
    r.put(K.bin, 12 * 24 + 22)
    r.act({ type: 'start' })
    const steer = () =>
      r.view().od.forEach((o: any, i: number) => {
        const w = o.shut ? undefined : o.w.find((q: any, n: number) => o.g[n] < q.n)
        r.act({
          type: 'edit',
          g: 0,
          n: 0,
          e: { t: 'tune', c: [2, 6, 10][i] * 24 + 22, v: w ? (w.k & 7) + 1 : 6 },
        })
      })
    for (let i = 0; i < 1200 && r.view().phase === 'run'; i++) {
      steer()
      r.run(0.15)
    }
    expect(r.view().phase).toBe('pick')
    expect(r.view().sent).toBeGreaterThan(4)
    expect(r.view().score).toBeGreaterThan(300)
    const pick = r.view().offer[1]
    r.act({ type: 'pick', n: 1 }, 'a')
    r.act({ type: 'pick', n: 1 }, 'b')
    r.act({ type: 'pick', n: 7 }, 'b')
    r.run(2)
    expect(r.view()).toMatchObject({ phase: 'plan', shift: 2 })
    if (pick !== 'heart') expect(r.view().have).toEqual([pick])
    r.act({ type: 'start' })
    let broken = -1
    for (let i = 0; i < 400 && broken < 0; i++) {
      steer()
      r.run(0.15)
      broken = [2, 6, 10].map((y) => y * 24 + 22).find((c) => jamAt(r, c) === 2) ?? -1
    }
    expect(broken).toBeGreaterThan(0)
    for (let i = 0; i < 3; i++) {
      r.act({ type: 'hands', what: 'use', c: broken })
      r.run(3)
    }
    expect(jamAt(r, broken)).toBe(0)
  })
})

describe('versus', () => {
  const start = () => {
    const r = room({ mode: 'vs' }, undefined, ['a', 'b'])
    r.act({ type: 'start' }, 'a')
    r.act({ type: 'start' }, 'b')
    r.run(4)
    return r
  }
  it('keeps each side on its own half', () => {
    const r = start(),
      { rev } = r.view()
    expect(r.view()).toMatchObject({ phase: 'run' })
    expect(r.view().crew.map((c: any) => c.team)).toEqual([0, 1])
    r.put(K.belt, 30, 0, 0, 0, 'a')
    r.put(K.belt, 5, 0, 0, 0, 'b')
    r.put(K.belt, 19, 0, 0, 0, 'b')
    expect(r.view().rev).toBe(rev)
    r.put(K.belt, 5, 0, 0, 0, 'a')
    expect(r.view().rev).toBe(rev + 1)
  })
  it('spends tricks: junk, cat and lights', () => {
    for (const n of [0, 1, 2]) {
      const r = start()
      r.line(
        39,
        [
          [21, 7],
          [30, 7],
        ],
        'b',
      )
      r.act({ type: 'trick', n }, 'a')
      expect(r.view().sides[0].charges).toBe(0)
      if (n === 1) {
        const c = r.view().st.find((_: number, i: number, st: number[]) => i % 5 === 0 && st[i + 1] === 3)
        r.act({ type: 'hands', what: 'use', c }, 'a')
        r.act({ type: 'hands', what: 'use', c }, 'b')
        r.run(4)
        expect(jamAt(r, c)).toBe(0)
      } else if (n === 2) expect(r.view().sides[1].dark).toBe(10)
      else {
        r.run(5)
        expect(items(r).filter((i) => (i.k & 7) === (look('j') & 7)).length).toBeGreaterThan(0)
      }
      r.act({ type: 'trick', n }, 'a')
      expect(r.view().sides[0].charges).toBe(0)
    }
  })
  it('counts shipped trucks and pays each with a trick', () => {
    const r = start()
    // Red goes up to the first truck, blue runs on to the second one below.
    r.line(39, [
      [17, 7],
      [1, 7],
      [1, 3],
    ])
    r.put(K.belt, 3 * 39 + 1, 2)
    r.put(K.sorter, 7 * 39 + 5, 2, 3, 1)
    r.line(39, [
      [5, 8],
      [5, 11],
      [1, 11],
    ])
    r.run(45)
    expect(r.view().sides[0]).toMatchObject({ done: 2, charges: 3 })
    expect(r.view()).toMatchObject({ phase: 'run', winner: -1 })
  })
  it('gives the win to the side that stays', () => {
    const r = start()
    r.api.leave('a')
    expect(r.view()).toMatchObject({ phase: 'over', winner: 1 })
    r.act({ type: 'finish' }, 'b')
    expect(r.ends).toHaveLength(1)
  })
})
