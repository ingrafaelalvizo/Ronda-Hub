import { describe, expect, it } from 'vitest'
import { ShaderChunk } from 'three'
import { Cave, type V } from './cave'
import { looped } from './light'
import { airAt, B, itemIds, limits, mineralIds, type Opts } from './data'
import server from './server'
import { Sim, type Caver } from './sim'
import { body, step, type Dyn, type Move } from './walk'

const opts: Opts = { danger: 'normal', death: 'gone', kit: 'full' }
const tick = 1 / 60
const world = (o: Partial<Opts> = {}, seed = 4, saved?: unknown) => {
  const log: { type: string; [k: string]: unknown }[] = []
  return { s: new Sim(seed, { ...opts, ...o }, (e) => log.push(e as never), saved), log }
}
const run = (s: Sim, secs: number, each?: () => void) => {
  for (let i = 0; i < secs * 60; i++) {
    each?.()
    s.tick(tick)
  }
}
const seqs = new WeakMap<Caver, number>()
const act = (s: Sim, c: Caver, m: Partial<Move> = {}) => {
  const n = (seqs.get(c) ?? 0) + 1
  seqs.set(c, n)
  s.action(c.id, {
    type: 'move',
    s: [[n, m.mx ?? 0, m.my ?? 0, m.yaw ?? c.b.yaw, m.pitch ?? c.b.pitch, m.b ?? 0]],
  })
}
const put = (c: Caver, p: V) => Object.assign(c.b, { x: p[0], y: p[1], z: p[2], vx: 0, vy: 0, vz: 0, air: 0 })

describe('loading', () => {
  // A new three.js version may word this differently. Then a first visit takes half a minute again.
  it('lets lamps without a shadow share one loop', () => {
    const chunk = looped(ShaderChunk.lights_fragment_begin)
    expect(chunk).not.toBe(ShaderChunk.lights_fragment_begin)
    expect(chunk).not.toContain('getPointShadow')
    expect(chunk).toContain('getShadow( spotShadowMap')
  })
})
describe('standing, ice and the way back', () => {
  const free: Dyn = { broken: new Set(), moved: new Set(), ropes: new Set() }
  const still: Move = { mx: 0, my: 0, yaw: 0, pitch: 0, b: 0 }
  it('stands perfectly still on slopes, in streams and on ice', () => {
    let spots = 0
    for (const seed of [3, 21]) {
      const c = new Cave(seed)
      for (let n = 0; n < 7; n++) {
        c.dress(n)
        const places: V[] = [
          ...c.strata[n].rooms.flatMap((r) =>
            [0, 1, 2, 3].map((k): V => [
              r.x + Math.cos(k * 1.57) * r.rx * 0.45,
              r.y,
              r.z + Math.sin(k * 1.57) * r.rz * 0.45,
            ]),
          ),
          ...c.strata[n].links.filter((l) => l.kind === 'walk').flatMap((l) => l.path.slice(1, -1)),
        ]
        for (const [x, y, z] of places) {
          const b = body(x, (c.floorBelow(x, y, z, 40) ?? y) + 0.05, z)
          for (let i = 0; i < 40; i++) step(b, { ...still, my: 1 }, tick, c, free)
          for (let i = 0; i < 120; i++) step(b, still, tick, c, free)
          if (!b.ground || b.swim) continue
          const at = [b.x, b.y, b.z]
          for (let i = 0; i < 300; i++) step(b, still, tick, c, free)
          expect(Math.hypot(b.x - at[0], b.y - at[1], b.z - at[2])).toBeLessThan(0.01)
          spots++
        }
      }
    }
    expect(spots).toBeGreaterThan(120)
  })
  const frozen = (kind: 'lake' | 'crust') => {
    for (let seed = 1; seed < 60; seed++) {
      const c = new Cave(seed)
      c.ensure(9)
      const n = c.strata.slice(0, 7).findIndex((s) => s.biome === 'ice')
      if (n < 0) continue
      for (let i = n; i < 7; i++) c.dress(i)
      const e = [...c.sheets.values()].find((o) => o.kind === kind)
      if (e) return { seed, e }
    }
    throw Error('no ice')
  }
  it('carries a caver on the ice until it cracks and breaks', () => {
    for (const kind of ['lake', 'crust'] as const) {
      const { seed, e } = frozen(kind)
      const { s, log } = world({}, seed)
      s.join('a', 'A')
      const c = s.all.get('a')!
      c.hp = 1e6
      put(c, [e.x, e.y + 0.05, e.z])
      run(s, 0.3)
      expect(c.b.y).toBeCloseTo(e.y, 1)
      run(s, 60, () =>
        act(s, c, { my: Math.hypot(c.b.x - e.x, c.b.z - e.z) > e.r * 0.5 ? 0 : 0.4, yaw: s.time * 3 }),
      )
      expect(log.some((l) => l.type === 'crack')).toBe(true)
      expect(s.dyn.broken.has(e.id)).toBe(true)
      expect(c.b.y).toBeLessThan(e.y - 0.5)
    }
  })
  it('holds somebody who crouches far longer than a runner', () => {
    const { seed, e } = frozen('lake')
    const time = (b: number, my: number) => {
      let sum = 0
      for (let k = 0; k < 6; k++) {
        const { s } = world({}, seed)
        for (let i = 0; i < k * 7; i++) (s as unknown as { rand: () => number }).rand()
        s.join('a', 'A')
        const c = s.all.get('a')!
        put(c, [e.x, e.y + 0.05, e.z])
        while (!s.dyn.broken.has(e.id) && s.time < 90) {
          act(s, c, { b, my, yaw: s.time * 4 })
          s.tick(tick)
          if (Math.hypot(c.b.x - e.x, c.b.z - e.z) > e.r * 0.6) put(c, [e.x, e.y + 0.02, e.z])
        }
        sum += s.time
      }
      return sum
    }
    expect(time(B.low, 1)).toBeGreaterThan(time(B.run, 1) * 2)
  })
  it('closes the way back once everybody is deep, and a late friend sees the same rock', () => {
    const { s, log } = world({}, 12)
    s.join('a', 'A')
    s.join('b', 'B')
    const [a, b] = [...s.all.values()],
      top = s.cave.strata[0].rooms[0],
      down = (c: Caver, n: number) => {
        s.cave.dress(n)
        const r = s.cave.strata[n].rooms.find((o) => o.kind !== 'chasm' && !o.pool)!
        put(c, [r.x, (s.cave.floorBelow(r.x, r.y, r.z, 40) ?? r.y) + 0.05, r.z])
      }
    down(a, 7)
    run(s, 5)
    expect(s.cave.low).toBe(0) // B is still up there
    down(b, 6)
    run(s, 5)
    expect(s.cave.low).toBe(4)
    expect(log.some((l) => l.type === 'sealed')).toBe(true)
    expect(s.cave.field(top.x, top.y, top.z)).toBeLessThan(0)
    const late = new Cave(12)
    late.forget(s.view('a').low!)
    for (const n of [4, 5, 6, 7]) {
      expect(late.dress(n).props.map((p) => [p.id, p.kind, p.x, p.sight])).toEqual(
        s.cave.dress(n).props.map((p) => [p.id, p.kind, p.x, p.sight]),
      )
      for (const r of late.strata[n].rooms)
        for (let k = 0; k < 30; k++)
          expect(late.field(r.x + k - 15, r.y + (k % 5) * 4, r.z + (k % 7) * 3)).toBe(
            s.cave.field(r.x + k - 15, r.y + (k % 5) * 4, r.z + (k % 7) * 3),
          )
    }
    s.join('c', 'C')
    expect(s.cave.stratumAt(s.all.get('c')!.b.y)).toBeGreaterThanOrEqual(5)
    // The next part of the cave is the one everybody would have found anyway.
    const fresh = new Cave(12)
    fresh.ensure(30)
    s.cave.ensure(30)
    expect(s.cave.strata[28].rooms.map((r) => [r.kind, r.x, r.y])).toEqual(
      fresh.strata[28].rooms.map((r) => [r.kind, r.x, r.y]),
    )
  })
  it('hides fossils, paintings and small animals, and pays for the first look', () => {
    const kinds = new Set<string>()
    for (const seed of [2, 5, 9, 14, 30]) {
      const c = new Cave(seed)
      for (let n = 0; n < 12; n++) for (const p of c.dress(n).props) if (p.sight) kinds.add(p.sight)
    }
    expect(kinds.size).toBeGreaterThan(17)
    const { s, log } = world({}, 5)
    s.join('a', 'A')
    const c = s.all.get('a')!,
      p = [0, 1, 2, 3]
        .flatMap((n) => s.cave.dress(n).props)
        .find((o) => o.sight && !['tracks', 'moths'].includes(o.sight))!
    const feet = { x: p.x + p.n[0] * 1.2, z: p.z + p.n[2] * 1.2 }
    run(s, 4, () => {
      put(c, [feet.x, p.y - 1.2 + p.n[1], feet.z])
      const d = [p.x - c.b.x, p.y - (c.b.y + c.b.h - 0.14), p.z - c.b.z]
      act(s, c, { yaw: Math.atan2(-d[0], -d[2]), pitch: Math.atan2(d[1], Math.hypot(d[0], d[2])), b: B.use })
    })
    expect(log.some((l) => l.type === 'find' && l.f === p.sight)).toBe(true)
    expect(s.view('a').seen).toContain(p.id)
  })
})
describe('the cave', () => {
  it('grows the same way from the same seed and differently from another', () => {
    const shape = (seed: number) => {
      const c = new Cave(seed)
      c.ensure(8)
      return JSON.stringify(
        c.strata.slice(0, 8).map((s) => [s.biome, s.rooms.map((r) => [r.kind, r.x, r.y, r.z])]),
      )
    }
    expect(shape(12)).toBe(shape(12))
    expect(new Set([1, 2, 3, 4, 5, 6].map(shape)).size).toBe(6)
  })
  it('keeps going down without an end and mixes rock, ice and mines', () => {
    const c = new Cave(9)
    c.ensure(60)
    const floors = c.strata.slice(0, 60).map((s) => s.last.floor)
    expect(floors[59]).toBeLessThan(-900)
    for (let i = 3; i < floors.length; i++) expect(floors[i]).toBeLessThan(floors[i - 3])
    expect(new Set(c.strata.map((s) => s.biome)).size).toBe(3)
  })
  it('knows the rock far down even when asked for it first', () => {
    const a = new Cave(31),
      b = new Cave(31)
    a.ensure(40)
    const r = a.strata[22].last
    b.reach(r.y)
    expect(b.field(r.x, r.y, r.z)).toBeCloseTo(a.field(r.x, r.y, r.z), 6)
    expect(b.field(r.x, r.y, r.z)).toBeGreaterThan(0)
  })
  it('opens shafts on dry ledges with room to stand', () => {
    for (const seed of [3, 70, 700, 7000]) {
      const c = new Cave(seed)
      c.ensure(9)
      for (const d of c.strata.slice(0, 9).flatMap((s) => s.drops)) {
        const f = c.floorBelow(d.lip[0], d.lip[1] + 0.8, d.lip[2], 3)
        expect(f).toBeDefined()
        expect(c.field(d.lip[0], f! + 1, d.lip[2])).toBeGreaterThan(0.2)
        expect(c.water(d.lip[0], f! - 0.1, d.lip[2])).toBeUndefined()
      }
    }
  })
  it('lets a caver walk, crawl and dive through its passages', () => {
    let ok = 0,
      all = 0
    for (const seed of [0, 50, 200]) {
      const c = new Cave(seed)
      for (let n = 0; n < 6; n++) c.dress(n)
      for (const s of c.strata.slice(0, 6))
        for (const l of s.links) {
          if (l.kind === 'shaft' || l.kind === 'ladder' || c.rooms.get(l.from)!.kind === 'chasm') continue
          all++
          const dyn: Dyn = {
            broken: new Set(),
            moved: new Set(c.blocks(s.n).map((p) => p.id)),
            ropes: new Set(),
          }
          const [x, y, z] = l.path[0],
            b = body(x, (c.floorBelow(x, y + 0.3, z, 20) ?? y) + 0.05, z)
          let i = 1,
            stuck = 0,
            best = 1e9
          for (let t = 0; t < 60 * 70 && i < l.path.length && stuck < 480; t++) {
            const q = l.path[i],
              dx = q[0] - b.x,
              dz = q[2] - b.z,
              d = Math.hypot(dx, dz),
              dive = l.kind === 'sump'
            if (d < (dive ? 1 : 0.8) && (!dive || Math.abs(q[1] - b.y) < 2.5)) {
              i++
              best = 1e9
              stuck = 0
              continue
            }
            if (d < best - 0.1) {
              best = d
              stuck = 0
            } else stuck++
            const turn = stuck > 120 && !dive ? (Math.floor(t / 90) % 2 ? 1.1 : -1.1) : 0
            step(
              b,
              {
                mx: 0,
                my: 1,
                yaw: Math.atan2(-dx, -dz) + turn,
                pitch: dive ? Math.atan2(q[1] - 0.5 - b.y, d) : 0,
                b: stuck > 120 && Math.floor(t / 20) % 3 === 0 ? B.jump : 0,
              },
              tick,
              c,
              dyn,
            )
          }
          if (i === l.path.length) ok++
        }
    }
    expect(all).toBeGreaterThan(40)
    expect(ok / all).toBeGreaterThan(0.93)
  }, 30_000)
})

describe('equipment', () => {
  it('tells the truth after a test and can be repaired', () => {
    const { s, log } = world()
    s.join('a', 'Ana')
    const c = s.all.get('a')!,
      pick = c.bag.find((k) => k.k === 'pick')!
    pick.bad = true
    expect(
      (s.view('a') as { me: { bag: { k: string; bad: boolean }[] } }).me.bag.find((k) => k.k === 'pick')!.bad,
    ).toBe(false)
    run(s, 2, () => act(s, c, { b: B.test }))
    expect(pick.ok).toBe(true)
    expect(
      (s.view('a') as { me: { bag: { k: string; bad: boolean }[] } }).me.bag.find((k) => k.k === 'pick')!.bad,
    ).toBe(true)
    act(s, c)
    run(s, 0.2)
    run(s, 3, () => act(s, c, { b: B.test }))
    expect(pick.bad).toBe(false)
    expect(log.some((e) => e.type === 'tested')).toBe(true)
  })
  it('needs a mask where the air is bad', () => {
    expect(airAt(0)).toBe(1)
    expect(airAt(400)).toBeLessThan(airAt(120))
    const { s } = world({}, 11)
    s.join('a', 'Ana')
    s.join('b', 'Bo')
    const [a, b] = [...s.all.values()]
    s.cave.ensure(40)
    const deep = s.cave.strata
      .flatMap((q) => q.rooms)
      .find((r) => r.floor < -420 && r.kind === 'room' && !r.pool && !r.gas)!
    for (const c of [a, b]) {
      put(c, [deep.x, (s.cave.floorBelow(deep.x, deep.y, deep.z, 20) ?? deep.floor) + 0.05, deep.z])
      c.bag.find((k) => k.k === 'mask')!.bad = false
    }
    s.action('b', { type: 'mask' })
    s.mobs = []
    run(s, 6)
    expect(a.hp).toBeLessThan(b.hp)
    expect(b.hp).toBe(100)
  })
  it('breaks a lamp only through a hard knock, and a battery brings it back', () => {
    const { s } = world()
    s.join('a', 'Ana')
    const c = s.all.get('a')!
    run(s, 90)
    expect(c.dark).toBe(false)
    for (let i = 0; i < 40 && !c.dark; i++) {
      c.hp = 100
      s.blast(c.b.x + 5.5, c.b.y, c.b.z)
    }
    expect(c.dark).toBe(true)
    c.hp = 100
    c.st = 'up'
    run(s, 4, () => act(s, c))
    c.hp = 100
    s.action('a', { type: 'battery' })
    run(s, 3, () => act(s, c))
    expect(c.dark).toBe(false)
  })
})

describe('getting hurt', () => {
  it('gives friends one minute, then the caver dies and the pack stays', () => {
    const { s } = world()
    s.join('a', 'Ana')
    s.join('b', 'Bo')
    const a = s.all.get('a')!
    s.hurt(a, 500, 'A fall')
    expect(a.st).toBe('down')
    expect(a.left).toBe(60)
    run(s, 59)
    expect(a.st).toBe('down')
    run(s, 2)
    expect(a.st).toBe('dead')
    expect(s.things.length).toBeGreaterThan(4)
    expect(s.over).toBeUndefined()
  })
  it('lets a friend help in time', () => {
    const { s } = world()
    s.join('a', 'Ana')
    s.join('b', 'Bo')
    const [a, b] = [...s.all.values()]
    s.hurt(a, 500, 'A fall')
    put(b, [a.b.x, a.b.y, a.b.z + 1.1])
    run(s, 8, () => act(s, b, { yaw: 0, pitch: -0.9, b: a.st === 'down' ? B.use : 0 }))
    expect(a.st).toBe('up')
    expect(a.hp).toBeGreaterThan(20)
  })
  it('lets a caver alone use the last first aid kit', () => {
    const { s } = world()
    s.join('a', 'Ana')
    const a = s.all.get('a')!
    s.hurt(a, 500, 'A fall')
    run(s, 7, () => act(s, a, { b: B.use }))
    expect(a.st).toBe('up')
    expect(a.bag.some((k) => k.k === 'medkit')).toBe(false)
  })
  it('hurts more the further you fall', () => {
    const { s } = world()
    s.join('a', 'Ana')
    const a = s.all.get('a')!,
      d = s.cave.strata
        .slice(0, 4)
        .flatMap((q) => q.drops)
        .find((o) => o.top - o.bottom > 12)!
    put(a, [d.x, d.top - 0.5, d.z])
    run(s, 5)
    expect(a.st).toBe('down')
    expect(a.cause).toMatch(/fall/i)
  })
})

describe('the trip', () => {
  it('ends with dynamite, hurts friends nearby and keeps the record', () => {
    const { s } = world({}, 4, { version: 1, depth: 3, worth: 1, trips: 2 })
    s.join('a', 'Ana')
    s.join('b', 'Bo')
    const [a, b] = [...s.all.values()]
    put(b, [a.b.x + 1.5, a.b.y, a.b.z])
    s.action('a', { type: 'end' })
    expect(a.boom).toBe(4)
    run(s, 3.9)
    expect(a.st).toBe('up')
    run(s, 0.3)
    expect(a.st).toBe('dead')
    expect(b.st).toBe('down')
    expect(s.cave.craters).toHaveLength(1)
    run(s, 62)
    expect(s.over).toBeDefined()
    expect(s.doc()).toMatchObject({ version: 1, trips: 3, depth: Math.round(s.deep) })
  })
  it('only scores new depth, never the climb back up', () => {
    const { s } = world()
    s.join('a', 'Ana')
    const a = s.all.get('a')!,
      r = s.cave.strata[1].last
    put(a, [r.x, (s.cave.floorBelow(r.x, r.y, r.z, 30) ?? r.floor) + 0.05, r.z])
    run(s, 1)
    const best = a.deep
    const top = s.cave.strata[0].rooms[0]
    put(a, [top.x, (s.cave.floorBelow(top.x, top.y, top.z, 30) ?? top.floor) + 0.05, top.z])
    run(s, 1)
    expect(a.deep).toBe(best)
    expect(s.scores()[0].points).toBe(Math.round(best))
  })
  it('ignores a save it does not know', () => {
    for (const save of [
      null,
      5,
      'x',
      [],
      { version: 9, depth: 50 },
      { version: 1, depth: 'deep', worth: NaN },
    ])
      expect(world({}, 1, save).s.record.depth).toBe(0)
  })
  it('puts a late friend next to the others and brings back the one who left', () => {
    const { s } = world()
    s.join('a', 'Ana')
    const a = s.all.get('a')!,
      r = s.cave.strata
        .slice(1, 5)
        .flatMap((q) => q.rooms)
        .find((o) => o.kind === 'room' && !o.pool)!
    run(s, 21, () => act(s, a))
    put(a, [r.x, (s.cave.floorBelow(r.x, r.y, r.z, 30) ?? r.floor) + 0.05, r.z])
    run(s, 1, () => act(s, a))
    s.join('b', 'Bo')
    const b = s.all.get('b')!
    expect(Math.hypot(a.b.x - b.b.x, a.b.y - b.b.y, a.b.z - b.b.z)).toBeLessThan(6)
    s.leave('b')
    expect(s.living).toHaveLength(1)
    s.join('b', 'Bo')
    expect(s.living).toHaveLength(2)
    // A reloaded page counts its steps from one again.
    s.action('b', { type: 'move', s: [[1, 0, 1, 0, 0, 0]] })
    run(s, 0.1)
    expect(b.ack).toBe(1)
  })
  it('survives nonsense from a client', () => {
    const { s } = world()
    s.join('a', 'Ana')
    const junk = [
      null,
      1,
      'x',
      [],
      {},
      { type: 'move' },
      { type: 'move', s: 'no' },
      {
        type: 'move',
        s: [null, [1], [2, NaN, Infinity, 'a', {}, -5], ['x', 1, 1, 0, 0, 0], [1e99, 1, 1, 0, 0, 0]],
      },
    ]
    for (const type of [
      'hand',
      'use',
      'test',
      'drop',
      'watch',
      'mark',
      'shout',
      'battery',
      'mask',
      'lamp',
      '__proto__',
    ])
      for (const key of [undefined, null, 'nope', {}, ...itemIds, ...mineralIds])
        junk.push({ type, key, id: key } as never)
    for (const j of junk) {
      s.action('a', j)
      s.action('ghost', j)
      s.tick(tick)
    }
    const b = s.all.get('a')!.b
    expect([b.x, b.y, b.z, b.yaw, b.pitch].every(Number.isFinite)).toBe(true)
  })
  it('does not move faster when a client sends too many steps', () => {
    const { s } = world()
    s.join('a', 'Ana')
    s.join('b', 'Bo')
    const [a, b] = [...s.all.values()],
      from = { ...a.b }
    Object.assign(b.b, { ...from })
    run(s, 1.2, () => {
      act(s, a, { my: 1, yaw: 0 })
      for (let i = 0; i < 4; i++) act(s, b, { my: 1, yaw: 0 })
    })
    const gone = (c: Caver) => Math.hypot(c.b.x - from.x, c.b.z - from.z)
    expect(gone(b)).toBeLessThan(gone(a) + 1.2)
  })
  it('predicts the same steps the server takes', () => {
    const { s } = world()
    s.join('a', 'Ana')
    const a = s.all.get('a')!
    run(s, 0.5, () => act(s, a))
    const mine = { ...a.b }
    for (let i = 0; i < 240; i++) {
      const m: Move = {
        mx: Math.sin(i / 30),
        my: 1,
        yaw: i / 60,
        pitch: 0,
        b: i % 90 === 0 ? B.jump : i % 100 > 60 ? B.run : 0,
      }
      step(mine, m, tick, s.cave, s.dyn)
      act(s, a, m)
      s.tick(tick)
    }
    expect(Math.hypot(mine.x - a.b.x, mine.y - a.b.y, mine.z - a.b.z)).toBeLessThan(0.05)
  })
  it('keeps snapshots small with a full team far down', () => {
    const { s } = world({}, 21)
    for (let i = 0; i < 8; i++) s.join('p' + i, 'Player number ' + i)
    s.cave.ensure(14)
    const r = s.cave.strata[10].last
    for (const c of s.all.values())
      put(c, [r.x + c.i * 0.4, (s.cave.floorBelow(r.x, r.y, r.z, 30) ?? r.floor) + 0.05, r.z])
    run(s, 2)
    for (let i = 0; i < 40; i++) s.action('p' + (i % 8), { type: 'drop', key: itemIds[i % itemIds.length] })
    for (let i = 0; i < 20; i++) s.cave.dig({ x: i, y: -i, z: i, r: 2.5 })
    expect(JSON.stringify(s.view('p0')).length).toBeLessThan(20_000)
    const t = performance.now()
    run(s, 10)
    expect((performance.now() - t) / 600).toBeLessThan(4)
  })
  it('runs as a game server and saves once', () => {
    const saved: unknown[] = []
    let done: unknown
    const game = server({
      options: opts,
      load: () => undefined,
      save: (d: unknown) => saved.push(d),
      emit() {},
      changed() {},
      finish: (s: unknown) => (done = s),
      matchId: 'm',
    } as never)
    game.join({ id: 'a', name: 'Ana', avatar: 0 } as never)
    game.action('a', { type: 'end' })
    for (let i = 0; i < 60 * 21; i++) game.tick!(tick)
    expect(done).toMatchObject([{ id: 'a' }])
    game.dispose?.()
    expect(saved).toHaveLength(1)
    expect(limits.downed).toBe(60)
  })
})
