import { describe, expect, it, vi } from 'vitest'
import type { GameContext } from '../../packages/game-sdk'
import { arenas } from './arenas'
import { autopilot } from './autopilot'
import { Bench, blank } from './editor'
import { compile, limits, sanitize, solidTile, type Chamber } from './format'
import { Lab, type Actor } from './lab'
import { chambers } from './levels'
import { manifest } from './manifest'
import { across, bit, cell, halfOf, idle, type Input } from './move'
import { read } from './save'
import create, { Session } from './server'
import { Shadow } from './shadow'
import { solutions } from './solutions'
import type { View } from './wire'

const person = (id: string) => ({ id, name: id, avatar: 0, handle: id })
function room(options: Record<string, string | number> = {}, saved?: unknown) {
  const events: [any, string?][] = [],
    ctx = {
      matchId: 'm',
      ownerId: 'a',
      options: { mode: 'campaign', rounds: 3, ...options },
      players: () => [],
      now: () => 0,
      emit: (e: unknown, to?: string) => void events.push([structuredClone(e), to]),
      changed: () => {},
      finish: vi.fn(),
      load: () => saved,
      save: vi.fn((doc: unknown) => void (saved = structuredClone(doc))),
    }
  const game = create(ctx as unknown as GameContext) as Session,
    seq: Record<string, number> = {}
  const feed = (id: string, i: Input) => {
    seq[id] = (seq[id] ?? 0) + 1
    game.action(id, { type: 'i', s: seq[id], l: [[i.b, i.x, i.y, i.ax, i.ay]] })
  }
  const run = (seconds: number, inputs: Record<string, Partial<Input>> = {}) => {
    for (let n = 0; n < seconds * 60; n++) {
      for (const id in inputs) feed(id, { ...idle, ...inputs[id] })
      game.tick(1 / 60)
    }
  }
  const view = (id: string) => structuredClone(game.view(id)) as View
  return { game, ctx, events, feed, run, view, saved: () => saved as any }
}
const everything = Object.fromEntries(chambers.map((c) => [c.id, { t: 99, stars: 1, duck: false }]))
const small = (map: string, legend: Record<string, string> = {}, extra = {}) =>
  compile({ id: 'test', name: 'Test', lead: '', map, legend, ...extra })
const solo = (map: Chamber) => {
  const lab = new Lab(map),
    a = lab.add('a', 0)
  let seq = 0
  const step = (i: Partial<Input> = {}, n = 1) => {
    for (let k = 0; k < n; k++) {
      lab.feed(a, ++seq, { ...idle, ...i })
      lab.step()
    }
  }
  return { lab, a, step }
}
const buried = (lab: Lab, a: Actor) => {
  const [hx, hy] = halfOf(a.pose.g)
  // A body inside an open portal may overlap the wall behind it.
  if (lab.gates().some((g) => Math.abs(across(g, a.pose.x, a.pose.y).d) < 1))
    return !!solidTile[cell(lab.map, Math.floor(a.pose.x), Math.floor(a.pose.y))]
  return [-1, 1].some((x) =>
    [-1, 1].some(
      (y) =>
        solidTile[
          cell(lab.map, Math.floor(a.pose.x + x * (hx - 0.02)), Math.floor(a.pose.y + y * (hy - 0.02)))
        ],
    ),
  )
}

describe('campaign', () => {
  it.each(chambers.map((c, i) => [c.id, i] as const))(
    '%s can be finished alone through the server',
    (id, i) => {
      const { game, feed, view, ctx, saved } = room({}, { version: 2, done: everything, slots: [] })
      game.join(person('a'))
      game.action('a', { type: 'pick', n: i })
      expect(view('a').key).toBe(id)
      const actor = () => game.members.get('a')!.actor!
      const send = (input: Input) => {
        feed('a', input)
        game.tick(1 / 60)
      }
      // The clear screen replaces nothing in the lab, so the last script lines may keep running.
      autopilot(solutions[id], { pose: () => actor().pose, on: () => game.lab!.on, send })
      for (let n = 0; n < 60 && view('a').phase === 'play'; n++) send(idle)
      const v = view('a')
      expect(v.phase).toBe('clear')
      expect(v.result!.stars & 1).toBe(1)
      expect(ctx.save).toHaveBeenCalled()
      expect(saved().done[id].t).toBeCloseTo(v.result!.time, 5)
    },
  )
  it('gives three stars to a clean run and unlocks one spare chamber', () => {
    const { game, feed, view } = room()
    game.join(person('a'))
    expect(view('a').key).toBe('clock-in')
    autopilot(solutions['clock-in'], {
      pose: () => game.members.get('a')!.actor!.pose,
      on: () => game.lab!.on,
      send: (i) => {
        feed('a', i)
        game.tick(1 / 60)
      },
    })
    expect(view('a').result!.stars).toBe(7)
    expect([1, 2, 3].map((i) => game.unlocked(i))).toEqual([true, true, false])
    game.action('a', { type: 'next' })
    expect(view('a')).toMatchObject({ phase: 'play', key: 'through-the-wall' })
    game.action('a', { type: 'map' })
    game.action('a', { type: 'pick', n: 9 })
    expect(view('a').phase).toBe('map')
  })
  it('has rectangular maps with an entrance and a reachable exit', () => {
    for (const c of [...chambers, ...arenas]) {
      expect(c.tiles).toHaveLength(c.w * c.h)
      expect(c.parts.some((p) => p.k === 'start')).toBe(true)
      for (let x = 0; x < c.w; x++)
        expect(
          [cell(c, x, 0), cell(c, x, c.h - 1)].every((t) => solidTile[t]),
          c.id,
        ).toBe(true)
      for (let y = 0; y < c.h; y++)
        expect(
          [cell(c, 0, y), cell(c, c.w - 1, y)].every((t) => solidTile[t]),
          c.id,
        ).toBe(true)
    }
  })
})

describe('portals', () => {
  const hall = small(
    `
##################################
#                                #
%                                %
%                                %
%                                %
%                                %
#  S                             #
#####%%%%%%##########%%%%%%#######
##################################`,
  )
  it('conserve speed and turn it with the exit', () => {
    const { lab, a, step } = solo(hall)
    a.pose.x = 8
    a.pose.y = 6
    step({ b: bit.a, ax: 0, ay: -5 })
    a.pose.x = 14
    a.pose.y = 5
    step({}, 12)
    step({ b: bit.b, ax: 40, ay: 0 })
    expect(lab.gates()).toHaveLength(2)
    a.pose.x = 8
    a.pose.y = 7
    a.pose.vy = -15
    a.pose.vx = 0
    a.pose.on = 0
    let before = 0
    for (let n = 0; n < 60 && a.pose.warps === 0; n++) {
      before = Math.hypot(a.pose.vx, a.pose.vy)
      step({ ax: 0, ay: -1 })
    }
    expect(a.pose.warps).toBe(1)
    expect(a.pose.vx).toBeLessThan(-14)
    expect(Math.abs(Math.hypot(a.pose.vx, a.pose.vy) - before)).toBeLessThan(1.2)
  })
  it('never leave anybody inside a wall or outside the world', () => {
    let seed = 11
    const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647
    for (const map of [hall, chambers[1], chambers[7], chambers[13], arenas[0]]) {
      const { lab, a, step } = solo({ ...map, tools: 'pe' })
      for (let n = 0; n < 1500; n++) {
        const b =
          (r() < 0.06 ? bit.a : 0) |
          (r() < 0.06 ? bit.b : 0) |
          (r() < 0.3 ? bit.jump : 0) |
          (r() < 0.02 ? bit.use : 0)
        step({ b, x: Math.sin(n / 40) > 0 ? 1 : -1, y: r() * 2 - 1, ax: r() * 20 - 10, ay: r() * 20 - 12 })
        expect(a.pose.x).toBeGreaterThan(0)
        expect(a.pose.x).toBeLessThan(map.w)
        expect(a.pose.y).toBeGreaterThan(0)
        expect(a.pose.y).toBeLessThan(map.h)
        if (a.pose.dead <= 0 && buried(lab, a)) throw Error(`${map.id} tick ${n} ${JSON.stringify(a.pose)}`)
      }
    }
  })
})

describe('echoes', () => {
  const plan = (step: ReturnType<typeof solo>['step']) => {
    step({}, 30)
    step({ b: bit.record, x: 1 }, 50)
    step({ b: bit.record | bit.jump, x: 1 }, 20)
    step({ b: bit.record, x: -1 }, 60)
    step({}, 2)
  }
  it('replay the recorded path exactly, every time', () => {
    const { lab, a, step } = solo(chambers[3])
    plan(step)
    const path = a.echo!.track.xs.map((x, i) => [x, a.echo!.track.ys[i]])
    expect(path.length).toBeGreaterThan(120)
    for (let round = 0; round < 2; round++) {
      step({ b: bit.replay, x: 0.4 })
      const seen: number[][] = []
      while (a.echo!.n < path.length - 1) {
        seen.push([a.echo!.x, a.echo!.y])
        step({ x: Math.sin(lab.tick) })
      }
      expect(seen).toEqual(path.slice(0, seen.length))
      step()
    }
    step({ b: bit.erase })
    expect(a.echo).toBeUndefined()
  })
  it('run identically in two copies of a chamber', () => {
    const ends = [0, 1].map(() => {
      const { lab, a, step } = solo(chambers[3])
      plan(step)
      step({ x: 1 }, 200)
      return JSON.stringify([
        a.pose,
        a.echo!.track.xs,
        lab.state,
        lab.crates.map((c) => [c.body.x, c.body.y]),
      ])
    })
    expect(ends[0]).toBe(ends[1])
  })
  it('stop after twelve seconds', () => {
    const { a, step } = solo(chambers[3])
    step({ b: bit.record }, 13 * 60)
    expect(a.echo!.track.xs).toHaveLength(720)
  })
  it('carry weight on plates and hold friends on their head', () => {
    const map = small(
      `
##############
#            #
#            #
#            #
#S    pp     #
##############
##############`,
      { p: 'plate to=a' },
    )
    const { lab, a, step } = solo(map)
    step({ b: bit.record, x: 1 }, 45)
    step({ b: bit.record }, 20)
    step({}, 2)
    const x = a.echo!.track.xs.at(-1)!
    step({ x: -1 }, 70)
    expect(lab.on.a).toBe(true)
    a.pose.x = x
    a.pose.y = 4.5
    a.pose.vy = 0
    step({}, 60)
    expect(a.pose.y).toBeCloseTo(a.echo!.y + 1.3, 1)
  })
})

describe('explorers', () => {
  it('jump higher while the key stays down and forgive late jumps', () => {
    const top = (hold: number) => {
      const { a, step } = solo(chambers[0])
      step({}, 20)
      const floor = a.pose.y
      let best = 0
      for (let n = 0; n < 60; n++) {
        step({ b: n < hold ? bit.jump : 0 })
        best = Math.max(best, a.pose.y - floor)
      }
      return best
    }
    expect(top(3)).toBeLessThan(1.3)
    expect(top(30)).toBeGreaterThan(2)
    const { a, step } = solo(
      small(
        '##########\n#        #\n#        #\n#        #\n#S       #\n#####    #\n#####    #\n#####    #\n##########',
      ),
    )
    for (let n = 0; n < 200 && a.pose.on === 0; n++) step()
    while (a.pose.on) step({ x: 1 })
    step({ x: 1 }, 3)
    step({ x: 1, b: bit.jump })
    expect(a.pose.vy).toBeGreaterThan(9)
  })
  it('push cubes and carry friends', () => {
    const map = small(
      '################\n#              #\n#              #\n#S  C          #\n################\n################',
    )
    const lab = new Lab(map),
      a = lab.add('a', 0),
      b = lab.add('b', 1)
    b.pose.x = 9
    let n = 0
    const step = (i: Partial<Input>, times: number) => {
      for (let k = 0; k < times; k++) {
        lab.feed(a, ++n, { ...idle, ...i })
        lab.feed(b, n, idle)
        lab.step()
      }
    }
    step({ x: 1 }, 90)
    expect(lab.crates[0].body.x).toBeGreaterThan(5.4)
    a.pose.x = b.pose.x - 0.8
    step({ b: bit.use }, 1)
    expect(b.pose.held).toBe(a.box)
    step({}, 5)
    step({ b: bit.a, ax: 5, ay: 5 }, 1)
    expect(b.pose.held).toBe(0)
    expect(b.pose.vx).toBeGreaterThan(5)
  })
  it('return in under a second after a fall', () => {
    const { lab, a, step } = solo(chambers[0])
    lab.kill(a, 5)
    step({}, 58)
    expect(a.pose.dead).toBe(0)
  })
})

describe('people', () => {
  it('join late next to a friend, leave and come back', () => {
    const { game, run, view, feed } = room()
    game.join(person('a'))
    run(6, { a: { x: -1 } })
    const a = game.members.get('a')!.actor!
    a.spot = { x: 20, y: 2.7 }
    feed('a', { ...idle, x: 1 })
    game.join(person('b'))
    expect(view('b').slot).toBe(1)
    expect(game.members.get('b')!.actor!.pose.x).toBeCloseTo(20, 0)
    // A reload joins again and keeps the explorer. Inputs continue from the acknowledged number.
    const before = game.members.get('a')!.actor!
    game.join(person('a'))
    expect(game.members.get('a')!.actor).toBe(before)
    const { ack } = view('a').world!.me!
    game.action('a', { type: 'i', s: ack + 1, l: [[0, 1, 0, 1, 0]] })
    game.tick(1 / 60)
    expect(view('a').world!.me!.ack).toBe(ack + 1)
    game.leave('b')
    expect(view('a').who).toHaveLength(1)
    expect(game.lab!.list()).toHaveLength(1)
    game.join(person('c'))
    expect(view('c').slot).toBe(1)
    game.leave('a')
    game.leave('c')
    run(1)
    game.join(person('a'))
    run(0.5)
    expect(view('a').world!.a).toHaveLength(1)
  })
  it('need a majority to restart and settle votes when somebody leaves', () => {
    const { game, view, run } = room()
    for (const id of ['a', 'b', 'c']) game.join(person(id))
    const { run: load } = view('a')
    game.action('a', { type: 'restart' })
    game.action('a', { type: 'restart' })
    expect(view('b').votes).toMatchObject({ kind: 'restart', need: 2, by: [0] })
    game.leave('c')
    expect(view('a').run).toBe(load)
    game.action('b', { type: 'restart' })
    expect(view('a').run).toBe(load + 1)
    game.action('a', { type: 'map' })
    run(13)
    expect(view('a').votes).toBeUndefined()
  })
  it('can always reach a friend', () => {
    const { game, run } = room()
    game.join(person('a'))
    game.join(person('b'))
    run(0.5)
    const [a, b] = ['a', 'b'].map((id) => game.members.get(id)!.actor!)
    a.pose.x = 38
    a.pose.y = 6
    run(1)
    game.action('b', { type: 'follow' })
    expect(Math.hypot(b.pose.x - a.pose.x, b.pose.y - a.pose.y)).toBeLessThan(1.5)
  })
  it('win ten seconds with two people on the crew pads of any chamber', () => {
    for (const map of chambers) {
      const pads = map.parts.flatMap((p, i) => (p.k === 'crew' ? [i] : []))
      expect(pads, map.id).toHaveLength(2)
      const lab = new Lab(map),
        put = (a: Actor, i: number) =>
          Object.assign(a.pose, { x: map.parts[i].x + 0.5, y: map.parts[i].y + 0.65, vx: 0, vy: 0, on: 1 }),
        a = lab.add('a', 0)
      put(a, pads[0])
      lab.step()
      expect(lab.state[pads[0]]).toBe(0)
      const b = lab.add('b', 1)
      lab.time = 30
      lab.step()
      expect(pads.map((i) => lab.state[i])).toEqual([2, 1])
      put(a, pads[0])
      put(b, pads[1])
      lab.step()
      expect(pads.map((i) => lab.state[i])).toEqual([3, 3])
      expect(lab.time).toBeLessThan(20.1)
    }
  })
  it('survive hostile messages', () => {
    const { game, run, view } = room({ mode: 'sandbox' })
    game.join(person('a'))
    const junk = [null, 5, 'x', [], {}, NaN, { type: 'i' }, { type: 7 }]
    for (const s of [-1, 0, 1.5, NaN, Infinity, '1', 1e300])
      for (const l of [
        undefined,
        [],
        [[]],
        [[1, 2, 3, 4]],
        [[NaN, 0, 0, 0, 0]],
        [['1', 0, 0, 0, 0]],
        [[1e9, 1e9, -1e9, 1e300, 1]],
      ])
        junk.push({ type: 'i', s, l } as never)
    for (const type of [
      'emote',
      'ping',
      'pick',
      'keep',
      'fetch',
      'forget',
      'remix',
      'put',
      'cut',
      'paint',
      'size',
      'name',
      'cursor',
      'edit',
      'test',
      'follow',
      'respawn',
      'need',
      'map',
      'restart',
      'next',
      'undo',
      'redo',
      '__proto__',
      'constructor',
    ])
      for (const v of [undefined, -1, 1.5, 1e9, NaN, 'x', {}, [1], [[1, 2, NaN]], [[-5, 99, 2]]])
        junk.push({ type, n: v, x: v, y: v, w: v, h: v, id: v, name: v, cells: v, part: v, what: v } as never)
    for (const d of junk) {
      expect(() => game.action('a', d)).not.toThrow()
      expect(() => game.action('nobody', d)).not.toThrow()
      game.tick(1 / 60)
    }
    run(1)
    expect(JSON.stringify(view('a')).length).toBeLessThan(60000)
    expect(sanitize(game.bench.doc)).toBeTruthy()
  })
  it('cannot flood the input queue or outrun the clock', () => {
    const { game, run } = room()
    game.join(person('a'))
    run(0.5)
    const a = game.members.get('a')!.actor!,
      x = a.pose.x
    for (let s = 1; s < 4000; s += 8)
      game.action('a', { type: 'i', s: s + 100, l: Array.from({ length: 8 }, () => [0, 1, 0, 1, 0]) })
    expect(a.queue.length).toBeLessThanOrEqual(41)
    run(1)
    expect(a.pose.x - x).toBeLessThan(8.5)
  })
})

describe('saves', () => {
  const old = { version: 1, plans: { a: [1, 2, 3] } }
  it('keep an unknown older document under legacy', () => {
    const { game, view, saved } = room({ mode: 'sandbox' }, old)
    game.join(person('a'))
    expect(view('a').phase).toBe('edit')
    game.action('a', { type: 'name', name: 'Tiny <b>room</b>' })
    game.action('a', { type: 'keep', n: 2 })
    expect(saved()).toMatchObject({ version: 2, legacy: old })
    const back = room({ mode: 'sandbox' }, saved())
    back.game.join(person('a'))
    expect(back.view('a').slots![2]).toBe('Tiny broomb')
    back.run(1)
    back.game.action('a', { type: 'keep', n: 0 })
    expect(back.saved().legacy).toEqual(old)
    expect(read(back.saved()).slots[2]!.tiles).toEqual(game.bench.doc.tiles)
  })
  it('never crash on damaged documents', () => {
    for (const doc of [
      undefined,
      null,
      0,
      'x',
      [],
      {},
      { version: 2 },
      { version: 2, done: 5, slots: {} },
      { version: 2, done: { 'clock-in': { t: 'x' } }, slots: [{ w: 1e9, h: 5, tiles: 'zz' }, 7, null] },
      { version: 9 },
    ]) {
      const { game, view } = room({}, doc)
      game.join(person('a'))
      expect(view('a').world).toBeTruthy()
    }
  })
})

describe('matches', () => {
  it('race through private copies and reward the first at the exit', () => {
    const { game, run, view, ctx, events } = room({ mode: 'race' })
    game.join(person('a'))
    game.join(person('b'))
    expect(view('a')).toMatchObject({ phase: 'ready', round: 1, rounds: 3 })
    const x = view('a').world!.me!.pose[0]
    run(4, { a: { x: 1 } })
    expect(view('a').world!.me!.pose[0]).toBeCloseTo(x, 1)
    run(1.2)
    expect(view('a')).toMatchObject({ phase: 'play' })
    expect(game.members.get('a')!.lab).not.toBe(game.members.get('b')!.lab)
    expect(view('a').ghosts).toHaveLength(1)
    for (let round = 1; round <= 3; round++) {
      const { lab, actor } = game.members.get('b')!,
        exit = lab!.exit!
      actor!.pose.x = exit.x + 1
      actor!.pose.y = exit.y + 0.7
      run(0.2)
      expect(view('a').left).toBeLessThan(31)
      run(31)
      expect(view('a').phase).toBe('score')
      run(round < 3 ? 10.6 : 6.8)
    }
    expect(events.some(([e]) => e.type === 'arrive' && e.slot === 1 && e.place === 1)).toBe(true)
    expect(view('a').phase).toBe('end')
    run(7)
    expect(ctx.finish).toHaveBeenCalledOnce()
    expect(ctx.finish.mock.calls[0][0].find((s: any) => s.id === 'b').points).toBe(15)
  })
  it('play every party rule to the end', () => {
    const { game, run, view, ctx } = room({ mode: 'party', rounds: 5 })
    for (const id of ['a', 'b', 'c', 'd']) game.join(person(id))
    const seen = new Set<string>()
    let t = 0
    for (let n = 0; n < 700 && !ctx.finish.mock.calls.length; n++) {
      t = n * 1.7
      const input = (k: number): Partial<Input> => ({
        x: Math.sin(t + k),
        b: n % 3 ? bit.jump : bit.use | bit.a,
        ax: Math.cos(t * 2 + k) * 9,
        ay: 2,
      })
      run(1, { a: input(0), b: input(1), c: input(2), d: input(3) })
      seen.add(game.match!.rule)
    }
    expect([...seen].sort()).toEqual(['dodge', 'heist', 'king'])
    expect(ctx.finish).toHaveBeenCalledOnce()
    expect(view('a').who).toHaveLength(4)
  }, 20000)
  it('go on when all but one leave', () => {
    const { game, run, ctx } = room({ mode: 'party' })
    game.join(person('a'))
    game.join(person('b'))
    run(6)
    game.leave('b')
    run(100)
    expect(ctx.finish).toHaveBeenCalledOnce()
  })
})

describe('sandbox', () => {
  it('builds, undoes, tests and proves a chamber', () => {
    const { game, view, run, events } = room({ mode: 'sandbox' })
    game.join(person('a'))
    game.join(person('b'))
    game.action('a', {
      type: 'paint',
      cells: [
        [10, 5, 1],
        [11, 5, 2],
        [0, 0, 0],
      ],
      start: true,
    })
    game.action('b', { type: 'put', part: { k: 'door', x: 20, y: 2, if: 'a', w: 1, h: 3 } })
    const at = (x: number, y: number) => game.bench.doc.tiles[y * game.bench.doc.w + x]
    expect([at(10, 5), at(11, 5), at(0, 0)]).toEqual([1, 2, 1])
    game.action('a', { type: 'undo' })
    expect(game.bench.doc.parts.some((p) => p.k === 'door')).toBe(false)
    game.action('a', { type: 'redo' })
    game.action('a', { type: 'cut', x: 20, y: 2 })
    run(0.3)
    expect(events.some(([e]) => e.type === 'chamber' && e.key === 'edit')).toBe(true)
    game.action('b', { type: 'test' })
    expect(view('a').phase).toBe('play')
    for (const id of ['a', 'b']) {
      const { pose } = game.members.get(id)!.actor!
      pose.x = 36
      pose.y = 2.7
    }
    run(0.2)
    expect(view('a')).toMatchObject({ phase: 'clear', proven: true })
    game.action('a', { type: 'edit' })
    expect(view('a').phase).toBe('edit')
  })
  it('keeps every document within its limits', () => {
    const b = new Bench()
    for (let i = 0; i < 400; i++)
      b.apply({ type: 'put', part: { k: i % 2 ? 'cube' : 'plate', x: 1 + (i % 38), y: 2 + (i % 14) } })
    expect(b.doc.parts.length).toBeLessThanOrEqual(limits.parts)
    expect(b.doc.parts.filter((p) => p.k === 'cube').length).toBeLessThanOrEqual(limits.cubes)
    b.apply({ type: 'size', w: 60, h: 30 })
    expect([b.doc.w, b.doc.h]).toEqual([60, 30])
    b.apply({ type: 'size', w: 600, h: 30 })
    expect(b.doc.w).toBe(60)
    expect(blank().parts.map((p) => p.k)).toEqual(['start', 'exit', 'cube'])
  })
})

describe('prediction and speed', () => {
  it('predicts the same path as the server', () => {
    const { game, view } = room()
    game.join(person('a'))
    game.tick(1 / 60)
    game.tick(1 / 60)
    const shadow = new Shadow(chambers[0]),
      wire: unknown[] = []
    shadow.confirm(view('a').world!)
    let worst = 0
    for (let n = 0; n < 420; n++) {
      const m = shadow.drive(1 / 60, () => ({
        b: n % 70 < 20 ? bit.jump : 0,
        x: n < 170 ? 1 : -1,
        y: 0,
        ax: 1,
        ay: 0,
      }))
      if (m) wire.push(m)
      if (wire.length > 3) game.action('a', wire.shift()) // about 130 ms away
      game.tick(1 / 60)
      if (n % 2) {
        const { x, y } = shadow.pose!
        shadow.confirm(view('a').world!)
        worst = Math.max(worst, Math.hypot(x - shadow.pose!.x, y - shadow.pose!.y))
      }
      shadow.settle(1 / 60)
    }
    expect(worst).toBeLessThan(0.12)
  })
  it('steps four explorers, four echoes and twenty cubes in under two milliseconds', () => {
    const map = small(
      `
############################################
#                                          #
#  CC CC CC CC CC  L==== ====   CC CC CC CC #
#  CC CC CC                                #
#                                          #
#     pp                 pp                #
#  S      %%%%    fff         ===          #
############################################`.replace(/^(.{44}).*$/gm, '$1'),
      { p: 'plate to=a', L: 'laser d=right', f: 'field d=up' },
    )
    const lab = new Lab(map)
    expect(lab.crates.length).toBeGreaterThanOrEqual(20)
    const all = ['a', 'b', 'c', 'd'].map((id, slot) => lab.add(id, slot))
    let seq = 0
    const play = (n: number, extra = 0) => {
      for (let k = 0; k < n; k++) {
        seq++
        all.forEach((a, i) =>
          lab.feed(a, seq, {
            b: extra | (seq % 50 < 12 ? bit.jump : 0),
            x: Math.sin(seq / 60 + i),
            y: 0,
            ax: i - 2,
            ay: 1,
          }),
        )
        lab.step()
        lab.events.length = 0
      }
    }
    play(120, bit.record)
    play(2)
    all.forEach((a) => (a.echo!.n = 0))
    play(60)
    const start = performance.now()
    play(300)
    const cost = (performance.now() - start) / 300
    expect(all.every((a) => a.echo)).toBe(true)
    expect(cost).toBeLessThan(2)
  })
  it('publishes a valid manifest', () => {
    expect(manifest.id).toBe('paradox')
    expect(manifest.validate(manifest.defaults)).toBe(true)
    expect(manifest.validate({ mode: 'race', rounds: 4 })).toBe(false)
    expect(manifest.limits({ mode: 'party' })).toEqual([2, 4])
  })
})
