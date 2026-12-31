import { describe, expect, it } from 'vitest'
import { JUNK, K, STAMP, WRAP, colour, kinds, look, lookText, units } from './parts'
import { type Edit, type Placed, type Plan, blank, edit, fill, packPlan, restore, route } from './layout'
import { Floor, order, wants } from './sim'
import { build, levels, ruleOf } from './levels'
import { ghost, sample, solve } from './solutions'
import { names } from './manifest'

const rule = { allow: new Set(kinds.map((_, i) => i)), can: () => true }
type Kindly = keyof typeof K
function bench(w = 12, h = 6) {
  const plan = blank(w, h),
    floor = new Floor(plan)
  const at = (x: number, y: number) => y * w + x
  const op = (e: Edit) => floor.changed(edit(plan, e, rule))
  return {
    plan,
    floor,
    at,
    op,
    put: (kind: Kindly, x: number, y: number, r = 0, v?: number, m = 0) =>
      op({ t: 'put', p: [[at(x, y), K[kind], r, m, v as number]] }),
    wire: (a: [number, number], b: [number, number], port = 0) =>
      op({ t: 'wire', from: at(...a), to: at(...b), port }),
    drop: (x: number, y: number, s: string) => {
      const item = { id: floor.ids++, k: look(s) }
      floor.made += units(item.k)
      return floor.drop(at(x, y), item)
    },
    run: (n: number) => {
      for (let i = 0; i < n; i++) floor.run()
    },
    on: (x: number, y: number) => floor.runs[at(x, y)].item,
    sig: (x: number, y: number) => floor.sig[at(x, y)],
  }
}
const kept = (f: Floor) => expect(f.total + f.shipped + f.binned).toBe(f.made)

describe('campaign', () => {
  it('ships every level with its authored solution and earns all three stars', () => {
    expect(names).toEqual(levels.map((l) => l.name))
    for (const level of levels) {
      const { floor } = solve(level)
      floor.start()
      let beats = 0,
        bad = 0
      for (; beats < 400 && !floor.done; beats++) {
        floor.run()
        bad += floor.events.filter(([e]) => e === 'jam' || e === 'grump').length
        kept(floor)
      }
      expect(floor.done, level.id).toBe(true)
      expect(bad, level.id).toBe(0)
      expect(beats, level.id).toBeLessThanOrEqual(level.goals.time)
      expect(floor.cost, level.id).toBeLessThanOrEqual(level.goals.cost)
      expect(floor.energy, level.id).toBeLessThanOrEqual(level.goals.energy)
      expect(ghost(level).length).toBeGreaterThan(0)
      expect(level.hints).toHaveLength(3)
    }
  })
  it('does not complete a level without a working line', () => {
    for (const level of levels) {
      const { floor } = build(level)
      floor.start()
      for (let i = 0; i < 200; i++) floor.run()
      expect(floor.done, level.id).toBe(false)
      kept(floor)
    }
  })
  it('accepts a different solution: two belts take turns at the truck', () => {
    const level = levels.find((l) => l.id === 'share')!
    const { floor } = solve(level, [
      ['splitter', 2, 4],
      ['run', '1,4'],
      ['run', '2,3 2,1 12,1'],
      ['run', '3,4 12,4'],
      ['run', '2,5 2,7 12,7'],
    ])
    floor.start()
    for (let i = 0; i < 90 && !floor.done; i++) floor.run()
    expect(floor.done).toBe(true)
  })
  it('keeps the sample layouts running without a jam', () => {
    for (const id of ['music', 'hall'] as const) {
      const { floor } = solve(
        { ...levels[0], w: 40, h: 24, chutes: [], docks: [], blocks: [], parts: [...kinds] },
        [],
      )
      floor.changed(floor.plan.cells.map((p, c) => [c, p, undefined]))
      fill(floor.plan, sample(id), rule)
      const live = new Floor(floor.plan)
      live.open = true
      let rang = 0
      for (let i = 0; i < 300; i++) {
        live.run()
        rang += live.events.filter(([e]) => e === 'buzz').length
        kept(live)
      }
      expect(live.shipped, id).toBeGreaterThan(10)
      if (id === 'music') expect(rang).toBeGreaterThan(40)
    }
  })
})
describe('flow', () => {
  it('rolls one tile per beat and backs up without losing parcels', () => {
    const b = bench()
    b.op({ t: 'put', p: [1, 2, 3, 4].map((x): Placed => [b.at(x, 2), K.belt, 0, 0, 0]) })
    b.drop(1, 2, 'r')
    b.run(1) // a hand-placed parcel rests one beat
    b.run(3)
    expect(b.on(4, 2)).toBeTruthy()
    for (let i = 0; i < 3; i++) {
      expect(b.drop(1, 2, 'b')).toBe(true)
      b.run(6)
    }
    expect([1, 2, 3, 4].every((x) => b.on(x, 2))).toBe(true)
    expect(b.drop(1, 2, 'b')).toBe(false)
  })
  it('turns a full loop as one', () => {
    const b = bench()
    const loop: Placed[] = [
      [b.at(1, 1), K.belt, 0, 0, 0],
      [b.at(2, 1), K.belt, 1, 0, 0],
      [b.at(2, 2), K.belt, 2, 0, 0],
      [b.at(1, 2), K.belt, 3, 0, 0],
    ]
    b.op({ t: 'put', p: loop })
    ;(['r', 'b', 'y', 'g'] as const).forEach((c, i) => b.drop([1, 2, 2, 1][i], [1, 1, 2, 2][i], c))
    b.run(1)
    const before = b.on(1, 1)!.id
    b.run(1)
    expect(b.on(2, 1)!.id).toBe(before)
    b.run(3)
    expect(b.on(1, 1)!.id).toBe(before)
    kept(b.floor)
  })
  it('splits evenly, merges fairly and digs tunnels', () => {
    const b = bench(14, 7)
    b.put('chute', 0, 3, 0, 1)
    b.put('splitter', 1, 3)
    for (const y of [2, 4]) b.op({ t: 'put', p: [[b.at(1, y), K.dock, 0, 0, 0]] })
    b.put('dock', 2, 3)
    b.floor.open = true
    const got = [0, 0, 0]
    for (let i = 0; i < 61; i++) {
      b.run(1)
      for (const [e, c] of b.floor.events)
        if (e === 'ship') got[[b.at(1, 2), b.at(2, 3), b.at(1, 4)].indexOf(c)]++
    }
    expect(Math.max(...got) - Math.min(...got)).toBeLessThanOrEqual(1)
    expect(got[0]).toBeGreaterThan(8)
    const t = bench()
    t.put('tunnel', 1, 1)
    t.put('tunnel', 6, 1)
    t.put('belt', 7, 1)
    t.put('belt', 3, 1, 1) // crosses above
    t.drop(1, 1, 'r')
    t.run(2)
    expect(t.floor.total).toBe(1)
    t.run(5)
    expect(t.on(7, 1)).toBeTruthy()
    const m = bench()
    m.put('merger', 3, 2)
    m.put('belt', 2, 2)
    m.put('belt', 3, 1, 1)
    m.put('dock', 4, 2)
    const seen: number[] = []
    for (let i = 0; i < 24; i++) {
      m.drop(2, 2, 'r')
      m.drop(3, 1, 'b')
      m.run(1)
      for (const [e, , k] of m.floor.events) if (e === 'ship') seen.push(colour(k))
    }
    expect(seen.length).toBeGreaterThan(8)
    expect(
      Math.abs(seen.filter((c) => c === 1).length - seen.filter((c) => c === 2).length),
    ).toBeLessThanOrEqual(1)
  })
  it('drops parcels on the ground when their part is removed, and hands can pick them up', () => {
    const b = bench()
    b.put('buffer', 3, 3)
    for (let i = 0; i < 4; i++) {
      b.drop(3, 3, 'y')
      b.run(1)
    }
    b.wire([3, 3], [3, 3])
    b.op({ t: 'cut', c: [b.at(3, 3)] })
    expect(b.floor.loose).toHaveLength(4)
    const item = b.floor.take(b.at(3, 3))
    expect(item?.hand).toBe(true)
    expect(b.floor.loose).toHaveLength(3)
    expect(b.floor.drop(b.at(0, 0), item!)).toBe(false)
  })
})
describe('machines', () => {
  it('stamps, paints, wraps and boxes with the documented covering rules', () => {
    const b = bench(14, 4)
    b.op({
      t: 'put',
      p: [
        [b.at(1, 1), K.stamper, 0, 0, 0],
        [b.at(2, 1), K.painter, 0, 0, 4],
        [b.at(3, 1), K.stamper, 0, 0, 0],
        [b.at(4, 1), K.wrapper, 0, 0, 0],
        [b.at(5, 1), K.stamper, 0, 0, 0],
        [b.at(6, 1), K.belt, 0, 0, 0],
      ],
    })
    b.drop(1, 1, 'p')
    const seen: number[] = []
    for (let i = 0; i < 16; i++) {
      b.run(1)
      b.floor.events.forEach(([e, , k]) => ['stamp', 'paint', 'wrap'].includes(e) && seen.push(k & 31))
    }
    expect(seen).toEqual([STAMP, 4, 4 | STAMP, 4 | WRAP, 4 | WRAP | STAMP])
    expect(lookText(b.on(6, 1)!.k)).toBe('wrapped stamped green parcel')
  })
  it('closes a box on a signal or at six, and junk jams until kicked', () => {
    const b = bench()
    b.put('packer', 2, 2)
    b.put('belt', 3, 2)
    for (let i = 0; i < 6; i++) {
      b.drop(2, 2, i % 2 ? 'r' : 'b')
      b.run(1)
    }
    b.run(2)
    expect(units(b.on(3, 2)!.k)).toBe(6)
    kept(b.floor)
    b.drop(2, 2, 'j')
    expect(b.floor.runs[b.at(2, 2)].jam).toBe(1)
    expect(b.drop(2, 2, 'r')).toBe(false)
    b.floor.made--
    expect(b.floor.kick(b.at(2, 2))).toBe('fixed')
    expect(colour(b.floor.loose[0].item.k)).toBe(JUNK)
    kept(b.floor)
    b.floor.runs[b.at(2, 2)].jam = 2
    expect([1, 2, 3].map(() => b.floor.kick(b.at(2, 2)))).toEqual(['more', 'more', 'fixed'])
  })
  it('pushes the parcel its scale rejects', () => {
    const b = bench()
    b.put('scale', 2, 2)
    b.put('belt', 3, 2)
    b.put('compare', 0, 0, 0, 5)
    b.put('pusher', 2, 1, 1)
    b.put('belt', 2, 3, 1)
    b.wire([2, 2], [0, 0])
    b.wire([0, 0], [2, 1])
    b.drop(2, 2, 'p8')
    b.run(2)
    expect(b.on(2, 3)).toBeTruthy()
    b.drop(2, 2, 'p2')
    b.run(2)
    expect(b.on(3, 2)).toBeTruthy()
  })
  it('opens a guarded door for the right note only', () => {
    const b = bench()
    b.put('scanner', 2, 2)
    b.put('dock', 3, 2)
    b.plan.cells[b.at(3, 2)]!.f = 1
    b.floor.orders = [order(b.at(3, 2), wants(['r', 2]), { guard: 4 })]
    b.put('buzzer', 2, 1, 0, 3)
    b.wire([2, 2], [2, 1])
    b.drop(2, 2, 'r')
    b.run(6)
    expect(b.floor.shipped).toBe(0)
    b.op({ t: 'tune', c: b.at(2, 1), v: 4 })
    b.floor.take(b.at(2, 2))
    b.floor.made--
    b.run(1)
    b.drop(2, 2, 'r')
    b.run(3)
    expect(b.floor.shipped).toBe(1)
    b.put('button', 0, 0)
    b.wire([0, 0], [2, 1])
    b.floor.pull(b.at(0, 0))
    b.run(1)
    expect(b.floor.orders[0].cross).toBeGreaterThan(0)
  })
})
describe('signals', () => {
  it('matches every truth table', () => {
    const table: Record<string, number[]> = { and: [0, 0, 0, 1], or: [0, 1, 1, 1], xor: [0, 1, 1, 0] }
    for (const [kind, expected] of Object.entries(table)) {
      const b = bench()
      b.put('lever', 0, 0)
      b.put('lever', 1, 0)
      b.put(kind as Kindly, 2, 0)
      b.wire([0, 0], [2, 0], 0)
      b.wire([1, 0], [2, 0], 1)
      const out = [0, 1, 2, 3].map((n) => {
        b.floor.runs[0].mem = n >> 1
        b.floor.runs[1].mem = n & 1
        b.run(1)
        return b.sig(2, 0)
      })
      expect(out, kind).toEqual(expected)
    }
    const n = bench()
    n.put('lever', 0, 0)
    n.put('not', 1, 0)
    n.wire([0, 0], [1, 0])
    n.run(1)
    expect(n.sig(1, 0)).toBe(1)
    n.floor.pull(0)
    n.run(1)
    expect(n.sig(1, 0)).toBe(0)
  })
  it('remembers, counts, delays and compares', () => {
    const b = bench()
    b.put('button', 0, 0)
    b.put('button', 1, 0)
    b.put('latch', 2, 0)
    b.wire([0, 0], [2, 0], 0)
    b.wire([1, 0], [2, 0], 1)
    b.put('counter', 3, 0, 0, 3)
    b.wire([0, 0], [3, 0])
    b.put('timer', 4, 0, 0, 3)
    b.wire([0, 0], [4, 0])
    b.put('timer', 5, 0, 0, 4) // no wire: a clock
    const fired: number[] = [],
      later: number[] = [],
      ticks: number[] = []
    for (let i = 0; i < 24; i++) {
      if (i % 4 === 0 && i < 24) b.floor.pull(0)
      b.run(1)
      if (b.sig(3, 0)) fired.push(i)
      if (b.sig(4, 0)) later.push(i)
      if (b.sig(5, 0)) ticks.push(i)
    }
    expect(fired).toEqual([8, 20])
    expect(later).toEqual([3, 7, 11, 15, 19, 23])
    expect(ticks).toEqual([3, 7, 11, 15, 19, 23])
    expect(b.sig(2, 0)).toBe(1)
    b.floor.pull(1)
    b.run(1)
    expect(b.sig(2, 0)).toBe(0)
    const c = bench()
    c.put('scale', 0, 0)
    for (const [i, v] of [4, 105, 205].entries()) {
      c.put('compare', 1 + i, 1, 0, v)
      c.wire([0, 0], [1 + i, 1])
    }
    c.drop(0, 0, 'r5')
    c.run(1)
    expect([1, 2, 3].map((x) => c.sig(x, 1))).toEqual([1, 0, 1])
  })
  it('counts back-to-back parcels one by one and survives a feedback loop', () => {
    const b = bench()
    b.op({ t: 'put', p: [1, 2, 3].map((x): Placed => [b.at(x, 1), K.belt, 0, 0, 0]) })
    b.put('scanner', 4, 1)
    b.put('dock', 5, 1)
    b.put('counter', 4, 3, 0, 3)
    b.wire([4, 1], [4, 3])
    for (const x of [1, 2, 3]) b.drop(x, 1, 'r')
    let pulses = 0
    for (let i = 0; i < 10; i++) {
      b.run(1)
      pulses += b.sig(4, 3)
    }
    expect(pulses).toBe(1)
    const n = bench()
    n.put('not', 0, 0)
    n.put('or', 1, 0)
    n.wire([0, 0], [1, 0])
    n.wire([1, 0], [0, 0])
    n.run(1)
    const first = n.sig(0, 0)
    n.run(1)
    expect(n.sig(0, 0)).toBe(1 - first)
  })
})
// A busy random floor, edited while it runs.
function storm(seed: number, beats: number) {
  let s = seed
  const rand = (n: number) => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) >>> 8) % n
  const plan: Plan = blank(20, 12),
    floor = new Floor(plan)
  const parts = kinds.flatMap((k, i) => (k === 'block' ? [] : [i]))
  floor.open = true
  const carried: number[] = []
  const hands: { id: number; k: number }[] = []
  for (let i = 0; i < beats; i++) {
    for (let j = 0; j < 3; j++) {
      const c = rand(240),
        roll = rand(10)
      const op: Edit =
        roll < 5
          ? {
              t: 'put',
              p: [0, 1, 2, 3].map((n): Placed => [
                c + n,
                rand(3) ? K.belt : parts[rand(parts.length)],
                rand(4),
                rand(2),
                rand(60),
              ]),
            }
          : roll < 6
            ? { t: 'cut', c: [c, c + 1] }
            : roll < 8
              ? { t: 'wire', from: c, to: rand(240), port: rand(2) }
              : roll < 9
                ? { t: 'turn', c, r: rand(4), m: rand(2) }
                : { t: 'move', from: c, to: rand(240) }
      floor.changed(edit(plan, op, rule))
    }
    const c = rand(240)
    if (rand(2)) floor.pull(c)
    if (rand(3) === 0) floor.kick(c)
    if (rand(3) === 0) {
      const item = floor.take(c)
      if (item) hands.push(item)
    } else if (hands.length && floor.drop(c, hands[0])) hands.shift()
    floor.run()
    carried.push(
      floor.total + hands.reduce((n, i) => n + units(i.k), 0) + floor.shipped + floor.binned - floor.made,
    )
    const ids = new Set<number>()
    floor.each((i) => {
      if (ids.has(i.id)) throw Error('duplicate ' + i.id)
      ids.add(i.id)
    })
  }
  return { floor, plan, carried }
}
describe('invariants', () => {
  it('never loses or copies a parcel while the floor is torn up', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const { floor, carried } = storm(seed * 977, 260)
      expect(
        carried.every((n) => n === 0),
        'seed ' + seed,
      ).toBe(true)
      expect(floor.made).toBeGreaterThan(20)
    }
  })
  it('repeats exactly from the same inputs', () => {
    const a = storm(4242, 200),
      b = storm(4242, 200)
    expect(JSON.stringify([a.floor.runs, a.floor.loose, [...a.floor.sig], a.plan])).toBe(
      JSON.stringify([b.floor.runs, b.floor.loose, [...b.floor.sig], b.plan]),
    )
  })
  it('lets a retuned sorter release the parcel it holds', () => {
    const plan = blank(6, 3),
      floor = new Floor(plan)
    // The side exit of the sorter leads nowhere, like a dock without a truck.
    const p: Placed[] = [
      [6, K.belt, 0, 0, 0],
      [7, K.sorter, 0, 0, 2],
      [8, K.belt, 0, 0, 0],
      [9, K.bin, 0, 0, 0],
    ]
    floor.changed(edit(plan, { t: 'put', p }, rule))
    floor.runs[6].item = { id: 1, k: look('r') }
    for (let i = 0; i < 12; i++) floor.run()
    expect([floor.binned, floor.runs[7].item?.id]).toEqual([0, 1])
    floor.changed(edit(plan, { t: 'tune', c: 7, v: 6 }, rule))
    for (let i = 0; i < 6; i++) floor.run()
    expect(floor.binned).toBe(1)
  })
  it('steps a full 40 by 24 floor in under a millisecond', () => {
    const { floor, plan } = build({ ...levels[0], w: 40, h: 24, chutes: [], docks: [], blocks: [] })
    const busy = [K.belt, K.belt, K.sorter, K.splitter, K.merger, K.scanner, K.stamper, K.buffer]
    const p: Placed[] = Array.from({ length: 960 }, (_, c) => {
      const x = c % 40,
        y = Math.floor(c / 40)
      if (x === 0) return [c, K.chute, 0, 0, 5]
      if (x === 39) return [c, K.dock, 0, 0, 0]
      if (y % 3 === 2)
        return [c, [K.and, K.or, K.xor, K.counter, K.timer, K.compare, K.lamp, K.not][x % 8], 0, 0, 3]
      return [c, busy[(x * 7 + y) % 8], 0, 0, 2]
    })
    for (let i = 0; i < 960; i += 400) floor.changed(edit(plan, { t: 'put', p: p.slice(i, i + 400) }, rule))
    for (let c = 0; c < 960; c++)
      for (const port of [0, 1])
        floor.changed(edit(plan, { t: 'wire', from: (c * 31 + port * 7) % 960, to: c, port }, rule))
    floor.open = true
    for (let i = 0; i < 120; i++) floor.run()
    // The best of several batches, so other work on the PC does not count.
    let ms = Infinity
    for (let j = 0; j < 10; j++) {
      const t = performance.now()
      for (let i = 0; i < 30; i++) floor.run()
      ms = Math.min(ms, (performance.now() - t) / 30)
    }
    expect(floor.count).toBeGreaterThan(200)
    expect(ms).toBeLessThan(1)
  })
})
describe('plans', () => {
  it('ignores hostile edits', () => {
    const plan = blank(5, 5)
    const bad: unknown[] = [
      { t: 'put', p: 'x' },
      {
        t: 'put',
        p: [[NaN, 0, 0, 0, 0], [99, 0, 0, 0, 0], [1.5, 0, 0], null, [0, 999, 0, 0, 0], [0, 0, 9, 0, 0]],
      },
      { t: 'cut', c: [-1, 1e9, '2'] },
      { t: 'wire', from: 1, to: 2, port: 5 },
      { t: 'wire', from: 1, to: 2, port: 0 },
      { t: 'tune', c: 0, v: Infinity },
      { t: 'turn', c: 0, r: 7, m: 0 },
      { t: 'move', from: 0, to: 1 },
      { t: '__proto__' },
      {},
    ]
    for (const e of bad) expect(edit(plan, e as Edit, rule)).toEqual([])
    edit(plan, { t: 'put', p: [[0, K.painter, 3, 1, 99999]] } as Edit, rule)
    expect(plan.cells[0]).toMatchObject({ v: 1 })
    edit(plan, { t: 'put', p: [[0, K.painter, 3, 1, 900]] }, rule)
    expect(plan.cells[0]).toMatchObject({ v: 4, m: 0, r: 3 })
  })
  it('protects level fixtures and locked parts', () => {
    const level = levels[0],
      { plan } = build(level),
      only = ruleOf(level),
      chute = plan.cells.findIndex((p) => p?.k === K.chute)
    expect(edit(plan, { t: 'cut', c: [chute] }, only)).toEqual([])
    expect(edit(plan, { t: 'put', p: [[chute, K.belt, 0, 0, 0]] }, only)).toEqual([])
    expect(edit(plan, { t: 'put', p: [[chute + 1, K.sorter, 0, 0, 0]] }, only)).toEqual([])
  })
  it('undoes strokes, keeps wires on a move and round-trips a save', () => {
    const plan = blank(8, 4)
    edit(
      plan,
      {
        t: 'put',
        p: [
          [1, K.scanner, 0, 0, 2],
          [3, K.lamp, 0, 0, 1],
        ],
      },
      rule,
    )
    edit(plan, { t: 'wire', from: 1, to: 3, port: 0 }, rule)
    const moved = edit(plan, { t: 'move', from: 1, to: 9 }, rule)
    expect(plan.cells[3]!.a).toBe(9)
    const copy = blank(8, 4)
    fill(copy, JSON.parse(JSON.stringify(packPlan(plan))), rule)
    expect(copy).toEqual(plan)
    restore(plan, [...moved].reverse(), true)
    expect(plan.cells[3]!.a).toBe(1)
    edit(plan, { t: 'cut', c: [1] }, rule)
    expect(plan.cells[3]!.a).toBe(-1)
    fill(copy, [[NaN], 'x', [1, 2], [3, K.belt, 0, 0, 0, 400, -7]], rule)
    expect(route(8, 0, 19)).toEqual([1, 2, 3, 11, 19])
  })
})
