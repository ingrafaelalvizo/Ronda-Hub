import { existsSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { GameContext } from '../../packages/game-sdk'
import { goals } from './goals'
import manifest from './manifest'
import { P, multiplier, places, room, rules, tools, wardrobe } from './data'
import create from './server'
import { Sim, readSave, type View } from './sim'

type Event = Record<string, any>
function table(options: Record<string, string> = {}, saved?: unknown, players = ['a']) {
  const events: Event[] = [],
    saves: any[] = [],
    results: { id: string; points: number }[][] = []
  const game = create({
    options: { mode: 'play', time: '3', toys: 'earn', ...options },
    changed() {},
    emit: (e: Event) => events.push(e),
    finish: (s: { id: string; points: number }[]) => results.push(s),
    load: () => saved,
    save: (d: unknown) => saves.push(structuredClone(d)),
  } as unknown as GameContext)
  const add = (id: string) => game.join({ id, name: id, avatar: 0, handle: id })
  players.forEach(add)
  const run = (seconds: number) => {
      for (let i = 0; i < seconds * 60; i++) game.tick!(1 / 60)
    },
    view = () => game.view('a') as View,
    act = (d: unknown, id = 'a') => game.action(id, d),
    hand = (x: number, y: number, n = 0, id = 'a') => act({ type: 'hand', x, z: y, n }, id),
    part = (i: number) => [view().d[i * 3], view().d[i * 3 + 1]] as const
  // Clicks a toy onto one of his parts.
  const click = (i: number, dx = 0, dy = 0, id = 'a') => {
    const [x, y] = part(i)
    hand(x + dx, y + dy, 1, id)
    run(0.05)
    hand(x + dx, y + dy, 0, id)
  }
  return { game, add, run, view, act, hand, part, click, events, saves, results }
}
const rich = { version: 1, coins: 50_000, tools: [], places: [], wear: [] }

describe('Poor Norbert', () => {
  it('has a big, unique toy box', () => {
    expect(tools.length).toBeGreaterThanOrEqual(25)
    for (const list of [tools, places, wardrobe])
      expect(new Set(list.map((q) => q.id)).size).toBe(list.length)
    expect(tools.some((t) => t.cost === 0 && t.use === 'hand')).toBe(true)
    for (const id of [
      ...tools.map((t) => t.id),
      ...wardrobe.filter((w) => w.slot !== 'skin').map((w) => 'wear-' + w.id),
    ])
      expect(existsSync(`games/buddy/icons/${id}.webp`), id).toBe(true)
  })
  it('keeps Norbert standing and inside the room', () => {
    const t = table()
    t.run(4)
    const [, head] = t.part(P.head),
      [x, foot] = t.part(P.shinL)
    expect(head).toBeGreaterThan(2)
    expect(foot).toBeLessThan(1)
    expect(Math.abs(x)).toBeLessThan(room.w)
  })
  it('lifts him by the head and lets a flick throw him', () => {
    const t = table()
    t.run(1)
    const [x, y] = t.part(P.head)
    t.hand(x, y, 1)
    t.run(0.1)
    expect(t.view().h[0][9]).toBe(P.head)
    for (let i = 0; i < 40; i++) {
      t.hand(x, y + i * 0.1, 1)
      t.run(0.02)
    }
    t.run(0.4)
    expect(t.part(P.shinL)[1]).toBeGreaterThan(1.5)
    for (let i = 0; i < 10; i++) {
      t.hand(x + i * 0.4, 7, 1)
      t.run(0.017)
    }
    t.hand(x + 4, 7, 0)
    const before = t.part(P.chest)[0]
    t.run(0.2)
    expect(t.part(P.chest)[0]).toBeGreaterThan(before + 0.8)
  })
  it.each(tools.filter((q) => q.use !== 'hand').map((q) => q.id))('survives ten seconds of %s', (id) => {
    const t = table({ toys: 'all' })
    t.run(0.5)
    t.act({ type: 'tool', id })
    for (let i = 0; i < 10; i++) {
      const [x, y] = t.part(P.chest)
      t.hand(x + 0.4, y + 0.3, 1)
      t.run(0.7)
      t.hand(x + 0.4, y + 0.3, 0)
      t.run(0.3)
    }
    const v = t.view()
    expect(v.d.every(Number.isFinite)).toBe(true)
    for (let i = 0; i < 11; i++) {
      expect(Math.abs(v.d[i * 3])).toBeLessThan(room.w + 1)
      expect(v.d[i * 3 + 1]).toBeGreaterThan(-1)
      expect(v.d[i * 3 + 1]).toBeLessThan(room.h + 1)
    }
    expect(JSON.stringify(v).length).toBeLessThan(20_000)
  })
  it('pays for hits and grows the combo', () => {
    const t = table({ toys: 'all' })
    t.run(0.5)
    t.act({ type: 'tool', id: 'glove' })
    for (let i = 0; i < 6; i++) {
      t.click(P.chest)
      t.run(0.5)
    }
    const v = t.view()
    expect(v.bank).toBeGreaterThan(0)
    expect(v.combo).toBeGreaterThan(3)
    expect(v.hp).toBeLessThan(1)
    t.run(rules.chain + 0.5)
    expect(t.view().combo).toBe(0)
    expect(multiplier(40)).toBeGreaterThan(multiplier(1))
  })
  it('comes apart and is sewn back together', () => {
    const t = table({ toys: 'all' })
    t.act({ type: 'tool', id: 'nuke' })
    let apart = false
    for (let i = 0; i < 8 && !apart; i++) {
      t.click(P.chest)
      t.run(4)
      apart = t.events.some((e) => e.type === 'apart')
    }
    expect(apart).toBe(true)
    t.run(rules.apart + rules.mend + 1)
    const v = t.view()
    expect(v.hp).toBeGreaterThan(0.9)
    expect(v.off).toBe(0)
    expect(v.n).toBe(1)
  })
  it('two players can pull a limb off', () => {
    const t = table({}, undefined, ['a', 'b'])
    t.run(1)
    t.hand(...t.part(P.foreL), 1, 'a')
    t.hand(...t.part(P.foreR), 1, 'b')
    for (let i = 0; i < 40; i++) {
      t.hand(-i * 0.19, 4, 1, 'a')
      t.hand(i * 0.19, 4, 1, 'b')
      t.run(0.05)
    }
    t.run(1)
    expect(t.events.some((e) => e.type === 'rip')).toBe(true)
  })
  it('sells each thing once and only for enough coins', () => {
    const t = table({}, { ...rich, coins: 100 }),
      cheap = tools.find((q) => q.cost > 0 && q.cost <= 100)!,
      dear = tools.find((q) => q.cost > 100)!
    t.act({ type: 'tool', id: cheap.id })
    expect(t.view().h[0][4]).toBe(0)
    t.act({ type: 'buy', key: 'tool', id: dear.id })
    expect(t.view().bank).toBe(100)
    t.act({ type: 'buy', key: 'tool', id: cheap.id })
    t.act({ type: 'buy', key: 'tool', id: cheap.id })
    expect(t.view().bank).toBe(100 - cheap.cost)
    expect(t.view().own[tools.indexOf(cheap)]).toBe('1')
    expect(t.saves.at(-1)).toMatchObject({ version: 1, tools: expect.arrayContaining([cheap.id]) })
    t.act({ type: 'tool', id: cheap.id })
    expect(t.view().h[0][4]).toBe(tools.indexOf(cheap))
  })
  it('only wears and visits what the room owns', () => {
    const t = table({}, { ...rich, coins: 1200 })
    t.act({ type: 'wear', key: 'hat', id: 'crown' })
    t.act({ type: 'place', id: 'moon' })
    expect(t.view().look.hat).toBe('')
    expect(t.view().place).toBe('toys')
    t.act({ type: 'buy', key: 'wear', id: 'crown' })
    t.act({ type: 'wear', key: 'hat', id: 'crown' })
    expect(t.view().look.hat).toBe('crown')
    t.act({ type: 'wear', key: 'hat', id: 'tie' })
    expect(t.view().look.hat).toBe('crown')
    t.act({ type: 'wear', key: 'hat', id: '' })
    expect(t.view().look.hat).toBe('')
  })
  it('ignores malformed input', () => {
    const t = table({ toys: 'all' })
    for (const d of [
      null,
      7,
      'hand',
      [],
      {},
      { type: 'nope' },
      { type: 'hand' },
      { type: 'hand', x: NaN, z: Infinity, n: 'yes' },
      { type: 'hand', x: 1e9, z: -1e9, n: 1 },
      { type: 'tool', id: '__proto__' },
      { type: 'tool', id: 4 },
      { type: 'buy', key: '__proto__', id: 'x' },
      { type: 'buy', key: 'tool', id: {} },
      { type: 'wear', key: 'toString', id: '' },
      { type: 'wear', key: 'skin', id: '' },
      { type: 'wear', key: '__proto__', id: 'x' },
      { type: 'place', id: 'constructor' },
      { type: 'taunt' },
      { type: 'pilot', id: 'b' },
      { type: 'side', n: 1e99 },
      { type: 'input', keys: 'KeyA' },
      { type: 'input', keys: Array(500).fill('KeyD') },
    ])
      expect(() => t.act(d)).not.toThrow()
    expect(() => t.act({ type: 'hand', x: 0, z: 2, n: 1 }, 'stranger')).not.toThrow()
    t.run(1)
    const v = t.view()
    expect(Object.keys(v.look).sort()).toEqual(['body', 'face', 'hat', 'skin'])
    expect(v.look.skin).toBe('teal')
    expect(v.d.every(Number.isFinite)).toBe(true)
    expect(Math.abs(v.h[0][2] as number)).toBeLessThanOrEqual(room.w)
  })
  it('reads old, broken and foreign saves safely', () => {
    for (const d of [
      undefined,
      null,
      3,
      'x',
      [],
      { version: 9, coins: 500 },
      { version: 1, coins: -4, tools: 'all', look: 7 },
    ]) {
      const s = readSave(d)
      expect(s).toMatchObject({ version: 1, coins: 0, place: 'toys' })
    }
    const s = readSave({
      version: 1,
      coins: 12.7,
      tools: ['nuke', 'nuke', 'fake'],
      places: ['lab'],
      place: 'lab',
      wear: ['cape'],
      look: { body: 'cape', hat: 'crown' },
    })
    expect(s).toMatchObject({ coins: 12, place: 'lab', look: { body: 'cape', hat: '' } })
    expect(s.tools.filter((q) => q === 'nuke')).toHaveLength(1)
    expect(s.tools).not.toContain('fake')
    const sim = new Sim(1, {}, s, () => {})
    expect(readSave(JSON.parse(JSON.stringify(sim.saved())))).toEqual(sim.saved())
  })
  it('handles eight hands, leaving while holding, and coming back', () => {
    const ids = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'],
      t = table({ toys: 'all' }, undefined, ids)
    t.run(0.3)
    expect(new Set(t.view().h.map((h) => h[1])).size).toBe(8)
    ids.forEach((id, i) =>
      t.act(
        { type: 'tool', id: ['bomb', 'hose', 'balloon', 'bees', 'rocket', 'cloud', 'goat', 'hand'][i] },
        id,
      ),
    )
    for (let k = 0; k < 12; k++) {
      ids.forEach((id, i) => t.hand(...t.part(i), k % 3 ? 1 : 0, id))
      t.run(0.4)
    }
    expect(JSON.stringify(t.view()).length).toBeLessThan(20_000)
    t.game.leave('h')
    t.run(0.2)
    expect(t.view().h).toHaveLength(7)
    t.add('h')
    t.add('h')
    expect(t.view().h).toHaveLength(8)
    ids.forEach((id) => t.game.leave(id))
    expect(() => t.run(1)).not.toThrow()
  })
  it('lets one player be Norbert and frees the seat when they leave', () => {
    const t = table({}, undefined, ['a', 'b'])
    t.act({ type: 'pilot' }, 'b')
    t.act({ type: 'pilot' }, 'a')
    expect(t.view().pilot).toBe('b')
    const from = t.part(P.chest)[0]
    for (let i = 0; i < 30; i++) {
      t.act({ type: 'input', keys: ['KeyD'], x: 1, y: 0 }, 'b')
      t.run(0.05)
    }
    expect(t.part(P.chest)[0]).toBeGreaterThan(from + 1.5)
    t.game.leave('b')
    t.run(0.1)
    expect(t.view().pilot).toBeFalsy()
  })
  it('ends the timed match once, best score first', () => {
    const t = table({ mode: 'match', time: '2' }, undefined, ['a', 'b'])
    expect(t.view().phase).toBe('count')
    t.run(5)
    t.act({ type: 'tool', id: 'glove' }, 'b')
    for (let i = 0; i < 5; i++) {
      t.click(P.chest, 0, 0, 'b')
      t.run(0.6)
    }
    t.run(140)
    expect(t.results).toHaveLength(1)
    const by = Object.fromEntries(t.results[0].map((r) => [r.id, r.points]))
    expect(by.b).toBeGreaterThan(by.a)
  })
  it('gives everybody one turn as Norbert', () => {
    const t = table({ mode: 'norbert' }, undefined, ['a', 'b', 'c']),
      seen = new Set<string>()
    for (let i = 0; i < 220 && !t.results.length; i++) {
      t.run(1)
      if (t.view().pilot) seen.add(t.view().pilot as string)
    }
    expect([...seen].sort()).toEqual(['a', 'b', 'c'])
    expect(t.results).toHaveLength(1)
  })
  it('reads three goals in every mode', () => {
    for (const mode of ['play', 'match', 'norbert']) {
      const t = table({ mode }, undefined, ['a', 'b']),
        g = goals({ state: t.view(), id: 'a', options: { mode } } as unknown as Parameters<typeof goals>[0])
      expect(g.medals).toHaveLength(3)
      expect(g.next.length).toBeGreaterThan(5)
    }
    expect(
      goals({ state: undefined, id: 'a', options: {} } as unknown as Parameters<typeof goals>[0]).medals,
    ).toHaveLength(3)
    expect(manifest.id).toBe('buddy')
  })
})
