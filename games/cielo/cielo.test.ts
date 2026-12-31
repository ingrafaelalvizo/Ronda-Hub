import { describe, expect, it, vi } from 'vitest'
import type { GameContext, Score } from '../../packages/game-sdk'
import { avoid, think } from './pilot'
import { fly, forward, idle, launch, lead, pack, span, toward, unpack, type Stick } from './flight'
import { aimScale, defaults, readControls, saveControls } from './controls'
import type { Jet, Rocket, SkyFX } from './jet'
import server from './server'
import { archipelago, CEILING, grid, heightAt, LIMIT, missions, solidHit, terrainHit, theatre } from './track'

type View = {
  a: Jet[]
  rockets: Rocket[]
  events: SkyFX[]
  t: number
  freight: number
  over: number
  task: { n: number; done: boolean; medal: number; value: number; left: number } | null
}
function room(options: Record<string, string>, players = 1, saved?: unknown) {
  const scores: Score[][] = [],
    store = { saved }
  let t = 0
  const ctx = {
    options,
    emit() {},
    changed() {},
    finish: (s: Score[]) => scores.push(s),
    load: () => store.saved,
    save: (d: unknown) => (store.saved = structuredClone(d)),
  } as unknown as GameContext
  const game = server(ctx)
  const join = (i: number) => game.join({ id: 'p' + i, name: 'Pilot ' + i, handle: 'p' + i, avatar: 0 })
  for (let i = 0; i < players; i++) join(i)
  const view = (i = 0) => game.view('p' + i) as View
  let seq = 0
  return {
    game,
    scores,
    store,
    join,
    view,
    jet: (i = 0) => view(i).a.find((j) => j.id === 'p' + i)!,
    run(ticks: number, stick?: (j: Jet) => Partial<Stick>, i = 0) {
      for (let k = 0; k < ticks && !scores.length; k++) {
        const j = view(i).a.find((q) => q.id === 'p' + i)
        if (stick && j)
          game.action('p' + i, { type: 'fly', key: pack(++seq, { ...idle(), ...stick(j) }), x: t })
        t += 1 / 60
        game.tick!(1 / 60)
      }
    },
  }
}
const solo = (arena: string) => room({ mode: 'practice', arena })

describe('local flight controls', () => {
  it('persists settings, bounds malformed values and falls back when storage is unavailable', () => {
    let data = 'invalid'
    vi.stubGlobal('localStorage', {
      getItem: () => data,
      setItem: (_key: string, value: string) => {
        data = value
      },
    })
    try {
      expect(readControls()).toEqual(defaults)
      const prefs = { ...defaults, invert: true, sensitivity: 1.6, precision: 0.25 }
      saveControls(prefs)
      expect(readControls()).toEqual(prefs)
      expect(aimScale(prefs, true)).toBeCloseTo(aimScale(prefs, false) * 0.25, 7)
      data = JSON.stringify({ sensitivity: -3, controller: 200, field: '60', invert: 'false' })
      expect(readControls()).toMatchObject({ sensitivity: 0.25, controller: 2, field: 64, invert: false })
      vi.stubGlobal('localStorage', undefined)
      expect(readControls()).toEqual(defaults)
      expect(() => saveControls(prefs)).not.toThrow()
    } finally {
      vi.unstubAllGlobals()
    }
  })
})

describe('flight model', () => {
  it('predicts the meeting point for a fast crossing shot', () => {
    const origin = { x: 10, y: 80, z: 17 }
    const target = { x: 125, y: 100, z: -300, vx: 126, vy: 50, vz: -122 }
    const point = lead(origin, target, 850)
    const t = span(origin, point) / 850
    expect(point.x).toBeCloseTo(target.x + t * target.vx, 5)
    expect(point.y).toBeCloseTo(target.y + t * target.vy, 5)
    expect(point.z).toBeCloseTo(target.z + t * target.vz, 5)
  })
  it('reverses a keyboard bank without leaving the old roll input active', () => {
    const jet = launch({ x: 0, y: 200, z: 0 }, 0, 0)
    for (let i = 0; i < 12; i++) fly(jet, { ...idle(), x: 1 }, 1 / 60)
    expect(jet.wr).toBeGreaterThan(0)
    for (let i = 0; i < 4; i++) fly(jet, { ...idle(), x: -1 }, 1 / 60)
    expect(jet.wr).toBeLessThan(0)
  })
  it('allows long runs beyond the old edge and turns back before leaving the terrain grid', () => {
    const jet = launch({ x: 0, y: 310, z: -1220 }, 0, 1, 95)
    fly(jet, idle(), 1 / 60)
    expect(jet.returning).toBe(false)
    expect(CEILING).toBeGreaterThan(520)
    expect(grid.half).toBeGreaterThan(LIMIT)
    jet.z = -LIMIT - 1
    fly(jet, idle(), 1 / 60)
    expect(jet.returning).toBe(true)
    for (let i = 0; i < 600; i++) fly(jet, idle(), 1 / 60)
    expect(jet.returning).toBe(false)
  })
  const run = (s: Partial<Stick>, ticks: number, model = 0) => {
    const f = launch({ x: 0, y: 200, z: 0 }, 0, model)
    let high = 0,
      inverted = false
    for (let i = 0; i < ticks; i++) {
      fly(f, { ...idle(), ...s }, 1 / 60)
      high = Math.max(high, f.y)
      inverted ||= f.vz > 20
    }
    return { f, high, inverted }
  }
  it('holds altitude hands off and through a banked turn', () => {
    expect(run({}, 300).f.y).toBeCloseTo(200, 0)
    const { f } = run({ x: 1 }, 240)
    expect(Math.abs(f.y - 200)).toBeLessThan(25)
    expect(f.vx).not.toBeCloseTo(0, 0)
  })
  it('spends speed in turns, loops, and recovers from a stall', () => {
    expect(run({ x: 1, power: 1 }, 200).f.v).toBeLessThan(run({ power: 1 }, 200).f.v - 8)
    const loop = run({ y: 1, burn: true, power: 1 }, 260)
    expect(loop.inverted).toBe(true)
    expect(loop.high).toBeGreaterThan(240)
    const f = launch({ x: 0, y: 400, z: 0 }, 0, 0, 20)
    for (let i = 0; i < 400; i++) fly(f, { ...idle(), power: 1 }, 1 / 60)
    expect(f.stall).toBe(false)
  })
  it('swings the nose away from the flight path in a drift', () => {
    const { f } = run({ y: 1, brake: true }, 45),
      n = forward(f)
    expect(f.drift).toBeGreaterThan(0.7)
    expect((n.x * f.vx + n.y * f.vy + n.z * f.vz) / f.v).toBeLessThan(0.93)
  })
  it('steers to an aim direction in every jet', () => {
    for (const model of [0, 1, 2])
      for (const aim of [
        { x: 1, y: 0, z: 0 },
        { x: 0, y: 0.6, z: 0.8 },
        { x: -0.6, y: -0.3, z: -0.74 },
      ]) {
        const n = forward(run({ aim, power: 1 }, 330, model).f)
        expect(n.x * aim.x + n.y * aim.y + n.z * aim.z).toBeGreaterThan(0.985)
      }
  })
  it('rejects malformed input packets', () => {
    for (const bad of [
      '',
      'a,b',
      '1,2,3',
      '1,NaN,0,0,0,0',
      '-1,0,0,0,0,0',
      '1,0,0,0,0,0,1',
      '1,,0,0,0,0',
      '1e99,0,0,0,0,0',
    ])
      expect(unpack(bad)).toBeNull()
    expect(unpack('4,99,-99,5,3,-7')!.stick).toMatchObject({
      x: 1,
      y: -1,
      power: 1,
      burn: true,
      brake: true,
      roll: -1,
    })
  })
})

describe.each(['lagoon', 'sunset'])('theater %s', (arena: string) => {
  const sunset = arena === 'sunset',
    land = archipelago(sunset)
  it('keeps gates, depots and clouds free of rock', () => {
    const { course, low, depots } = theatre(sunset)
    for (const g of [...course, ...low, ...depots]) {
      expect([g, terrainHit(land, g)]).toEqual([g, false])
      expect([g, solidHit(sunset, g, 4)]).toEqual([g, false])
    }
  })
  it('gives idle pilots a safe start', () => {
    const x = room({ mode: 'teams', arena }, 12)
    x.run(60 * 7)
    for (const j of x.view().a) expect([j.id, j.deaths]).toEqual([j.id, 0])
  })
  it('adds usable cover and flight paths beyond the old boundary', () => {
    const { arches, depots } = theatre(sunset)
    const outer = (p: { x: number; z: number }) => Math.hypot(p.x, p.z) > 1180
    expect(land.filter(outer).filter((p) => heightAt(land, p.x, p.z) > 60).length).toBeGreaterThan(4)
    expect(depots.filter(outer)).toHaveLength(2)
    expect(arches.filter(outer).length).toBeGreaterThanOrEqual(2)
    for (const arch of arches.filter(outer)) {
      const mid = { x: arch.x, z: arch.z, y: arch.base + arch.r / 2 }
      expect(terrainHit(land, mid)).toBe(false)
      expect(solidHit(sunset, mid, 5)).toBe(false)
    }
  })
  it.each([0, 3])('can finish mission %i with gold', (n: number) => {
    const x = solo(arena)
    x.game.action('p0', { type: 'mission', n })
    if (!n) x.game.action('p0', { type: 'key', key: 'KeyT' })
    const gates = n ? theatre(sunset).low : theatre(sunset).course
    x.run(60 * 80, (j) => {
      if (x.view().task!.done || j.gate >= gates.length) return {}
      const want = toward(j, gates[j.gate]),
        nose = forward(j),
        reach = span(j, gates[j.gate]),
        on = want.x * nose.x + want.y * nose.y + want.z * nose.z
      return {
        aim: avoid({ land, sunset }, j, want, reach, 5),
        power: 1,
        burn: on > 0.97,
        brake: on < 0.5 && j.v > 60,
      }
    })
    const { task } = x.view()
    expect(task).toMatchObject({ done: true, medal: 3 })
    expect(x.store.saved).toMatchObject({ version: 1, best: { [+sunset + ':' + n]: task!.value } })
  })
})

describe('combat', () => {
  // A scripted pilot with the best bot tactics and the controls of a player.
  const hunter = (x: ReturnType<typeof room>) => (j: Jet) => {
    const v = x.view()
    j.skill = 1
    const o = think(j, {
      t: v.t,
      sunset: false,
      land: archipelago(false),
      jets: v.a,
      rockets: v.rockets,
      cargo: null,
      peace: false,
      hostile: (a, b) => a.team !== b.team,
    })
    for (const [key, on] of [
      ['KeyF', o.flare],
      ['KeyE', o.fire],
      ['KeyG', o.special],
    ] as const)
      if (on) x.game.action('p0', { type: 'key', key })
    x.game.action('p0', { type: 'input', keys: o.gun ? ['Space'] : [] })
    return o.stick
  }
  it.each([1, 5])('mission %i can be won', (n: number) => {
    const x = solo('lagoon')
    for (let k = 0; k < 4; k++) {
      x.game.action('p0', { type: 'mission', n })
      x.run(60 * 170, (j) => (x.view().task!.done ? {} : hunter(x)(j)))
      if (x.view().task!.medal) break
    }
    expect(x.view().task!.medal).toBeGreaterThan(0)
  })
  it('flares and a late roll defeat missiles', () => {
    const x = solo('lagoon')
    x.game.action('p0', { type: 'mission', n: 4 })
    x.run(60 * 62, (j) => {
      if (j.threat && j.threat < 210) x.game.action('p0', { type: 'key', key: 'KeyF' })
      return { roll: j.threat && j.threat < 55 ? 1 : 0, x: 0.5, power: 1 }
    })
    expect(x.view().task).toMatchObject({ done: true })
    expect(x.view().task!.medal).toBeGreaterThan(0)
  })
  it('bots fight, crash rarely and every mode reaches one result', () => {
    for (const [mode, arena] of [
      ['duel', 'lagoon'],
      ['teams', 'sunset'],
      ['escort', 'lagoon'],
    ]) {
      const x = room({ mode, arena }, 2)
      expect(x.view().a.length).toBe(6)
      const seen = new Map<string, number>()
      let last = 0
      for (let i = 0; i < 1200 && !x.scores.length; i++) {
        x.run(10, () => ({ x: 0.4 }))
        for (const e of x.view().events)
          if (e.n > last) {
            last = e.n
            const k = e.kind + (e.kind === 'down' ? ':' + e.tags![0] : '')
            seen.set(k, (seen.get(k) ?? 0) + 1)
          }
      }
      expect(x.scores).toHaveLength(1)
      expect(x.scores[0].map((s) => s.id)).toEqual(['p0', 'p1'])
      expect(seen.get('hit') ?? 0).toBeGreaterThan(10)
      expect(JSON.stringify(x.view()).length).toBeLessThan(20000)
    }
  })
})

describe('room', () => {
  it('fills with bots, balances sides, and keeps a score across a reconnect', () => {
    const x = room({ mode: 'teams', arena: 'lagoon' }, 5)
    const humans = x.view().a.filter((j) => !j.bot)
    expect(humans.filter((j) => j.team).length).toBe(2)
    expect(x.view().a.length).toBe(6)
    x.jet(2).score = 340
    x.game.leave!('p2')
    x.run(30)
    expect(x.view(2).a.some((j) => j.id === 'p2')).toBe(false)
    x.join(2)
    expect(x.jet(2).score).toBe(340)
    for (let i = 5; i < 12; i++) x.join(i)
    expect(x.view().a.length).toBe(12)
    expect(JSON.stringify(x.view()).length).toBeLessThan(20000)
  })
  it('survives hostile actions', () => {
    const x = room({ mode: 'duel', arena: 'lagoon' }, 2)
    const before = x.jet().hp
    for (const a of [
      null,
      4,
      [],
      { type: 'fly' },
      { type: 'fly', key: 'x'.repeat(999) },
      { type: 'fly', key: '1,1,1,1,1,1', x: NaN },
      { type: 'mission', n: 2 },
      { type: 'finish' },
      { type: 'model', n: 1.5 },
      { type: 'model', n: 9 },
      { type: 'key', key: {} },
      { type: 'input', keys: [{}, 'Space'], x: 'a' },
    ])
      x.game.action('p0', a)
    for (let i = 0; i < 300; i++)
      x.game.action('p0', { type: 'fly', key: pack(100 + i, { ...idle(), burn: true }), x: -5 })
    x.run(60)
    expect(x.scores).toHaveLength(0)
    expect(x.jet().queue.length).toBeLessThan(8)
    expect(x.jet().hp).toBe(before)
    expect(x.jet().model).toBe(0)
    expect(Math.hypot(x.jet().x, x.jet().z)).toBeLessThan(1400)
  })
  it('keeps unknown saves under legacy', () => {
    const x = room({ mode: 'practice', arena: 'lagoon' }, 1, { old: 'data' })
    x.game.action('p0', { type: 'mission', n: 4 })
    x.jet().hp = 100
    const me = x.jet()
    x.run(60 * 61, () => {
      me.hp = 100
      return { x: 0.6 }
    })
    expect(x.store.saved).toMatchObject({ version: 1, legacy: { old: 'data' } })
  })
})
