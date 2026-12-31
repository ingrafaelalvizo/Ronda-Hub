import { describe, expect, test } from 'vitest'
import type { GameContext, Player } from '../../packages/game-sdk'
import { Predictor } from '../common/predict'
import { autopilot, pilot } from './bot'
import { cleanCar, dials, fromParts, presets, slots, specOf, toParts } from './car'
import { compile } from './course'
import { connect } from './connect'
import type { Event, View } from './net'
import { bases, kits, places, putKit, ringData, type Ring } from './party'
import { idle, packInput, readInput, spawn, step, type Body, type Input } from './physics'
import { readSave } from './save'
import create from './server'
import { kinds } from './track'
import { stageCourse, stages } from './tracks'

const random = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647
const finite = (b: Body) => Object.values(b).every((v) => typeof v !== 'number' || Number.isFinite(v))
const near = (b: Body) => Math.abs(b.x) < 2000 && Math.abs(b.y) < 1000 && Math.abs(b.z) < 2000

function room(options: Record<string, string> = {}, saved: unknown = undefined) {
  const people = new Map<string, Player>(),
    events: { to?: string; e: Event }[] = []
  let time = 1e6,
    last: any,
    scores: unknown
  const api = create({
    matchId: 'm1',
    ownerId: 'a',
    options: { mode: 'grand', races: '1', laps: '2', rivals: 'none', ...options },
    players: () => [...people.values()],
    now: () => time,
    emit: (e: unknown, to?: string) => void events.push({ to, e: structuredClone(e) as Event }),
    changed: () => {},
    finish: (s: unknown) => (scores = s),
    load: () => saved,
    save: (p: unknown) => (last = structuredClone(p)),
  } as unknown as GameContext)
  const join = (id: string) => {
    const p = { id, name: 'Player ' + id } as Player
    people.set(id, p)
    api.join(p)
  }
  join('a')
  return {
    api,
    events,
    join,
    drop: (id: string) => people.delete(id),
    act: (d: unknown, id = 'a') => api.action(id, d),
    view: (id = 'a') => api.view(id) as View,
    run(ticks: number) {
      for (let i = 0; i < ticks; i++) {
        time += 1000 / 60
        api.tick!(1 / 60)
      }
    },
    saved: () => last,
    scores: () => scores,
  }
}

describe('tracks', () => {
  test.each(stages.map((s) => [s.id, s] as const))(
    '%s closes and is finished at a sensible pace',
    (id, stage) => {
      const c = stageCourse(id)!
      expect(c.closed).toBe(true)
      expect(c.issues).toEqual([])
      for (const n of [0, 3]) {
        const spec = specOf(presets[n].car),
          b = spawn(c, spec, 0, 0),
          p = pilot(c, spec, 0.95)
        let t = 0
        for (; t < 60 * 150 && b.lap < 2; t++) step(b, autopilot(b, spec, c, p), spec, c)
        expect(b.lap).toBe(2)
        expect(b.last).toBeGreaterThan(stage.medals[0] * 0.8)
        expect(b.last).toBeLessThan(stage.medals[3] * 1.35)
      }
    },
  )
  test('the loop helper always returns a closed circuit', () => {
    const start = { k: kinds.findIndex((k) => k.start), x: 10, z: 20, y: 0, d: 0, m: 0, s: 0 },
      open = compile({ v: 1, id: 'draft', name: 'T', theme: 'meadow', pieces: [start], decor: [] }),
      added = connect([start], open.open[0], start)!
    expect(compile({ ...open.data, pieces: [start, ...added] }).closed).toBe(true)
  })
  test('party tracks stay closed and can be finished', () => {
    const r = random(77)
    for (let n = 0; n < 5; n++) {
      let ring: Ring = { base: n % bases.length, items: [] }
      for (let i = 0; i < 60; i++) {
        const kit = Math.floor(r() * kits.length),
          list = places(ring, kit)
        if (list.length) ring = putKit(ring, { kit, ...list[Math.floor(r() * list.length)], by: 'a' })!
      }
      const c = compile(ringData(ring)),
        spec = specOf(presets[n].car),
        b = spawn(c, spec, 0, 0),
        p = pilot(c, spec, 0.85)
      expect(c.closed).toBe(true)
      for (let t = 0; t < 60 * 170 && b.lap < 2; t++) step(b, autopilot(b, spec, c, p), spec, c)
      expect(b.lap).toBe(2)
    }
  })
})

describe('physics', () => {
  test('stays finite under extreme tuning and frantic input', () => {
    const r = random(5),
      c = stageCourse('harbour')!
    for (let n = 0; n < 14; n++) {
      const car = cleanCar({
        ...Object.fromEntries(slots.map((s) => [s.key, Math.floor(r() * s.list.length)])),
        ...Object.fromEntries(dials.map((d) => [d.key, r() < 0.5 ? 0 : 100])),
      })
      const spec = specOf(car),
        b = spawn(c, spec, n % 6, 0)
      let i: Input = idle()
      for (let t = 0; t < 900; t++) {
        if (t % 7 === 0)
          i = {
            steer: r() < 0.5 ? -1 : 1,
            gas: r() < 0.7 ? 1 : 0,
            brake: r() < 0.3 ? 1 : 0,
            hand: r() < 0.3 ? 1 : 0,
            boost: 1,
            reset: r() < 0.01 ? 1 : 0,
            shift: r() < 0.1 ? 1 : 0,
          }
        step(b, i, spec, c)
      }
      expect(finite(b) && near(b)).toBe(true)
    }
  })
  test('client prediction equals the server step', () => {
    const r = random(9),
      c = stageCourse('pond')!,
      spec = specOf(presets[1].car),
      server = spawn(c, spec, 0, 0),
      p = new Predictor<Body, Input>(
        (b, i) => step(b, i, spec, c),
        (b) => ({ ...b }),
        1 / 60,
        ['x'],
      )
    p.confirm({ ...server }, 0)
    const late: Input[] = []
    for (let t = 1; t <= 600; t++) {
      const input = readInput(packInput({ ...idle(), steer: r() * 2 - 1, gas: 1, hand: r() < 0.1 ? 1 : 0 }))!
      p.push(input)
      late.push(input)
      if (t > 8) step(server, late[t - 9], spec, c)
      if (t > 8 && t % 2 === 0) p.confirm(structuredClone(server), t - 8)
    }
    for (const i of late.slice(-8)) step(server, i, spec, c)
    expect(Math.hypot(p.state!.x - server.x, p.state!.z - server.z)).toBeLessThan(1e-6)
  })
})

describe('room', () => {
  test('hostile input changes nothing and never throws', () => {
    const g = room()
    const junk = [null, 5, 'x', [], {}, NaN, Infinity, -1, 1e9, '__proto__', { length: 1e9 }]
    const types = [
      'drive',
      'sync',
      'peek',
      'car',
      'slot',
      'go',
      'pick',
      'ready',
      'start',
      'edit',
      'undo',
      'redo',
      'theme',
      'name',
      'load',
      'store',
      'cursor',
      'kit',
      'horn',
      'nope',
    ]
    g.join('b')
    for (const v of junk) {
      g.act(v, 'b')
      for (const type of types)
        if (type !== 'start')
          g.act(
            {
              type,
              list: v,
              seq: v,
              run: v,
              track: v,
              car: v,
              n: v,
              act: v,
              to: v,
              piece: v,
              add: v,
              del: v,
              plant: v,
              clear: v,
              theme: v,
              name: v,
              x: v,
              z: v,
              y: v,
              k: v,
              d: v,
              m: v,
              kit: v,
              part: v,
              at: v,
              on: false,
            },
            'b',
          )
    }
    g.act({ type: 'start' }, 'b')
    g.act(
      {
        type: 'edit',
        add: Array(5000).fill({ k: 1, x: 1, z: 1, y: 0, d: 0, m: 0, s: 0 }),
        del: [],
        plant: [],
        clear: [],
      },
      'b',
    )
    g.act({ type: 'go', to: 'drive', track: 'pond' }, 'b')
    g.act(
      {
        type: 'drive',
        run: 1,
        seq: 1,
        list: [
          [NaN, 1, 1, 1],
          [1e9, -5, 4, 99999],
        ],
      },
      'b',
    )
    g.run(30)
    expect(g.view().phase).toBe('shop')
    expect(g.view().draft.pieces).toBeLessThan(221)
    expect(({} as { car?: unknown }).car).toBeUndefined()
  })
  test('a player drives by input, reconnects, leaves, and a late guest joins', () => {
    const g = room({ rivals: 'fill' })
    g.join('b')
    g.act({ type: 'pick', track: 'pond' })
    g.act({ type: 'ready' })
    g.act({ type: 'ready' }, 'b')
    g.run(2)
    expect(g.view().phase).toBe('race')
    expect(g.view().stage).toBe('pond')
    const body = () =>
      (g.events.filter((q) => q.e.type === 'me' && q.to === 'a').at(-1)!.e as { body: Body; run: number })
        .body
    g.run(4)
    const run = (g.events.find((q) => q.e.type === 'me' && q.to === 'a')!.e as { run: number }).run,
      z = body().z
    let seq = 1
    for (let t = 0; t < 300; t++) {
      g.act({
        type: 'drive',
        run,
        seq: seq,
        list: [
          [0, 100, 0, 0],
          [0, 100, 0, 0],
        ],
      })
      seq += 2
      g.run(2)
    }
    expect(Math.abs(body().z - z)).toBeGreaterThan(40)
    g.drop('b')
    g.run(40)
    expect(g.view().seats.find((s) => s.id === 'b')!.here).toBe(false)
    g.join('b')
    expect(g.view().seats.filter((s) => s.id === 'b')).toHaveLength(1)
    g.drop('b')
    g.api.leave('b')
    g.join('c')
    g.run(5)
    expect(g.view('c').seats.find((s) => s.id === 'c')!.where).toBe('garage')
  })
  test('a full party with robots reaches its next round', () => {
    const g = room({ mode: 'party', rivals: 'two', laps: '2' })
    g.act({ type: 'ready' })
    g.run(3)
    expect(g.view().phase).toBe('build')
    const { hand, ring } = g.view(),
      kit = hand.find((k) => places(ring!, k).length)!
    g.act({ type: 'kit', kit, ...places(ring!, kit)[0] })
    expect(g.view().ring!.items.some((i) => i.by === 'a')).toBe(true)
    for (let i = 0; i < 240 && g.view().round < 2; i++) g.run(60)
    expect(g.view().round).toBe(2)
  })
  test('editing is shared, undoable and survives a save round trip', () => {
    const g = room()
    const last = () =>
      (g.events.filter((q) => q.e.type === 'track').at(-1)!.e as { data: { pieces: unknown[] } }).data
    g.act({ type: 'go', to: 'edit' })
    const before = last().pieces.length
    g.act({ type: 'edit', add: [], del: [last().pieces.at(-1)], plant: [], clear: [] })
    expect(last().pieces).toHaveLength(before - 1)
    g.act({ type: 'undo' })
    expect(last().pieces).toHaveLength(before)
    g.act({ type: 'store', n: 0 })
    g.act({ type: 'car', car: { ...presets[3].car, name: 'Mine' } })
    g.act({ type: 'slot', n: 2, act: 'save' })
    g.api.dispose()
    const again = room({}, g.saved())
    expect(again.view().shelf.find((t) => t.id === 'slot0')?.ok).toBe(true)
    expect(again.view().seats[0].car.name).toBe('Mine')
    expect(again.view().slots[2]?.name).toBe('Mine')
  })
  test('six cars stay well inside the server budget', () => {
    const g = room({ rivals: 'fill' })
    g.act({ type: 'ready' })
    g.run(500)
    const t = performance.now()
    g.run(600)
    expect((performance.now() - t) / 600).toBeLessThan(2)
  })
})

describe('saves and Coast Rush', () => {
  test('every old design converts and maps back to the same seven slots', () => {
    for (let n = 0; n < 3 ** 7; n++) {
      const parts = Array.from({ length: 7 }, (_, i) => Math.floor(n / 3 ** i) % 3)
      expect(toParts(fromParts(parts))).toEqual(parts)
    }
  })
  test('version 1 saves load, stay under legacy, and new saves keep a readable design', () => {
    const old = {
        version: 1,
        plans: { all: { design: { parts: [2, 2, 1, 0, 2, 1, 0], board: [], program: '', auto: false } } },
      },
      g = room({}, old)
    expect(toParts(g.view().seats[0].car)).toEqual([2, 2, 1, 0, 2, 1, 0])
    g.act({ type: 'car', car: presets[2].car })
    g.run(120)
    const s = g.saved()
    expect(s.legacy).toEqual(old)
    expect(s.plans.all.design.parts).toEqual(toParts(presets[2].car))
    expect(s.plans.all.design.parts).toHaveLength(7)
    expect(s.plans.all.design.parts.every((v: number) => [0, 1, 2].includes(v))).toBe(true)
  })
  test('damaged saves never crash', () => {
    for (const raw of [
      undefined,
      null,
      4,
      'x',
      [],
      {},
      { version: 9 },
      { version: 1, plans: 3 },
      { version: 2, cars: { a: 4 }, tracks: [{ pieces: 'x' }], records: { pond: [{}] } },
    ])
      expect(readSave(raw, 'a').cars.a).toBeTruthy()
    expect(readSave({ version: 9 }, 'a').legacy).toEqual({ version: 9 })
  })
})
