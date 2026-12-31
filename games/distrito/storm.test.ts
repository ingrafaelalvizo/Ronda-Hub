import { describe, expect, test, vi } from 'vitest'
import type { GameContext } from '../../packages/game-sdk'
import { Predictor } from '../common/predict'
import create, { type Burst, type Strike } from './server'
import { bit, drive, Field, idle, pack, roofed, unpack, type Climate, type Input } from './blocks'
import { limits, storm, Unit } from './map'
import { coreGoal, stands, type Core } from './objectives'
import manifest from './manifest'
import { stormAt, stormClock, type StormKind } from './weather'

const rain: Climate = { gain: 3, water: 0 }
function rider(o: Partial<Unit> = {}) {
  const field = new Field(false),
    u = Object.assign(new Unit(), { id: 'r', z: 19.5, ammo: 24, ...o })
  const frame = (bits = 0, x = 0, y = 0, sky = rain) =>
    drive(u, field, { ...idle(u), bits, x, y }, 1 / 60, () => {}, undefined, sky)
  return { u, field, frame }
}
function room(mode = 'core', exercise = 'core', matchId = '') {
  const finish = vi.fn()
  const game = create({
    matchId,
    options: { arena: 'port', mode, exercise, bots: 'normal' },
    emit: vi.fn(),
    finish,
    changed() {},
  } as unknown as GameContext)
  type View = {
    a: Unit[]
    core: Core
    strikes: Strike[]
    bursts: Burst[]
    t: number
    score: number[]
    broken: number
    seed: number
    over: { winner: number } | null
  }
  const view = () => game.view('0') as View
  const player = (i: number) => {
    game.join({ id: String(i), name: 'P' + i, handle: 'p' + i, avatar: 0 })
    return view().a.find((u) => u.id === String(i))!
  }
  const run = (seconds: number) => {
    for (let i = 0; i < Math.round(seconds * 60); i++) game.tick!(1 / 60)
  }
  const put = (u: Unit, x: number, z: number, y = 0) =>
    Object.assign(u, { x, y, z, vx: 0, vy: 0, vz: 0, look: 0, protect: 0, hp: 100 })
  return { game, view, player, run, put, finish }
}
// A match time inside the wanted event at full strength.
const during = (kind: StormKind, seed = 0) => {
  for (let t = 0; t < 400; t++) if (stormAt(t, seed).kind === kind && stormAt(t, seed).power === 1) return t
  throw Error('No ' + kind)
}

describe('storm charge', () => {
  test('fills in the open, stops under a roof and fills faster in a downpour or a slide', () => {
    const open = rider(),
      inside = rider({ x: 31, z: 12.5 }),
      shelter = rider({ x: 15, z: 9 }),
      wet = rider(),
      slide = rider()
    slide.frame(bit.slide, 0, 1)
    for (let i = 0; i < 60; i++) {
      open.frame()
      inside.frame()
      shelter.frame()
      wet.frame(0, 0, 0, { gain: 7.2, water: 0 })
      if (i < 30) slide.frame(0, 0, 1)
    }
    expect(open.u.volt).toBeCloseTo(3, 0)
    expect(inside.u.dry && shelter.u.dry).toBe(true)
    expect(inside.u.volt + shelter.u.volt).toBe(0)
    expect(wet.u.volt).toBeGreaterThan(open.u.volt * 2)
    expect(slide.u.volt).toBeGreaterThan(open.u.volt * 2)
    expect(roofed(open.field, { x: 0, y: 8.2, z: 24 })).toBe(false)
  })
  test('flood water slows the street and leaves a container roof fast', () => {
    const low = rider({ x: -20, z: 26.5, aim: Math.PI / 2 }),
      dry = rider({ x: -20, z: 26.5, aim: Math.PI / 2 })
    for (let i = 0; i < 40; i++) {
      low.frame(bit.sprint, 0, 1, { gain: 3, water: 0.56 })
      dry.frame(bit.sprint, 0, 1)
    }
    expect(low.u.move).toBeLessThan(dry.u.move * 0.65)
  })
})
describe('storm grapple', () => {
  test('costs charge, lifts the runner to a container roof and keeps momentum after release', () => {
    const { u, frame } = rider({ x: 0, z: 14, volt: 60, up: 0.15 })
    frame(bit.grapple)
    expect(u.hook).toBeGreaterThan(0)
    expect(u.volt).toBeCloseTo(60 - storm.grapple, 0)
    let fastest = 0
    for (let i = 0; i < 26; i++) {
      frame(bit.grapple)
      fastest = Math.max(fastest, Math.hypot(u.vx, u.vy, u.vz))
    }
    expect(fastest).toBeGreaterThan(11)
    const before = u.move
    frame()
    frame()
    expect(u.hook).toBe(0)
    for (let i = 0; i < 8; i++) frame()
    expect(u.move).toBeGreaterThan(before * 0.8)
  })
  test('misses and low charge cost nothing, and a broken anchor lets go', () => {
    const poor = rider({ volt: 10, up: 0.5 })
    poor.frame(bit.grapple)
    expect(poor.u.hook).toBe(0)
    const sky = rider({ volt: 90, up: 1.5 })
    sky.frame(bit.grapple)
    expect(sky.u.volt).toBeGreaterThan(89)
    const { u, field, frame } = rider({ x: 25.5, z: 30, volt: 90, up: 0.1, aim: 0.05 })
    frame(bit.grapple)
    expect(u.hb).toBeGreaterThanOrEqual(0)
    field.remove(u.hb)
    frame(bit.grapple)
    expect(u.hook).toBe(0)
  })
  test('client prediction matches the server through a swing, a slide and a strike', () => {
    const field = new Field(false),
      sky = { gain: 3, water: 0.2 },
      step = (u: Unit, i: Input, dt: number) => drive(u, field, i, dt, () => {}, undefined, sky)
    const server = Object.assign(new Unit(), { x: 0, z: 14, volt: 100, ammo: 24 }),
      p = new Predictor<Unit, Input>(step, (u) => Object.assign(new Unit(), u))
    p.confirm(server, 0)
    const wire: string[] = []
    for (let i = 0; i < 150; i++) {
      const bits =
        (i > 5 && i < 50 ? bit.grapple : 0) |
        (i > 70 && i < 80 ? bit.slide : 0) |
        (i === 120 ? bit.strike : 0)
      const { seq, input } = p.push({ x: i > 20 ? 0.5 : 0, y: 1, aim: 0.02, up: 0.6, bits, t: 0 })
      wire.push(pack(seq, input))
      if (i < 12) continue
      const m = unpack(wire.shift()!)!
      step(server, m, 1 / 60)
      // Snapshots arrive every other tick, rounded like the real view.
      if (i % 2) p.confirm(Object.assign(new Unit(), JSON.parse(JSON.stringify(server))), m.seq)
    }
    for (const line of wire) step(server, unpack(line)!, 1 / 60)
    expect(server.volt).toBeLessThan(100)
    for (const k of ['x', 'y', 'z', 'volt'] as const)
      expect(Math.abs(p.state![k] - server[k])).toBeLessThan(0.05)
  })
})
describe('thunderstrike', () => {
  const press = (game: ReturnType<typeof room>['game'], keys: string[], aim: number, up: number) =>
    game.action('0', { type: 'input', keys, aim, up })
  test('needs a full meter, warns first, then hits the open and arcs along the street', () => {
    const { game, view, player, run, put } = room('team')
    const a = player(0)
    player(1)
    const b = view().a[1]
    player(2)
    player(3)
    const d = view().a[3]
    run(2.2)
    put(a, 0, 19.5)
    a.volt = 60
    press(game, ['KeyX'], 0, -0.13)
    run(0.05)
    expect(view().strikes).toHaveLength(0)
    press(game, [], 0, -0.13)
    run(0.05)
    a.volt = 100
    press(game, ['KeyX'], 0, -0.13)
    run(0.05)
    const [s] = view().strikes
    expect(s.owner).toBe('0')
    expect(a.volt).toBeLessThan(2)
    put(b, s.x, s.z + 1)
    put(d, s.x - 10, s.z)
    d.protect = b.protect = 0
    run(0.5)
    expect(b.hp).toBe(100)
    put(b, s.x, s.z + 1)
    run(0.5)
    expect(b.respawn).toBeGreaterThan(0)
    expect(a.kills).toBe(1)
    expect(d.hp).toBeLessThan(75)
    expect(view().bursts.some((e) => e.kind === 'bolt' && e.links?.length === 1)).toBe(true)
  })
  test('a roof takes the bolt and is torn open', () => {
    const { game, view, player, run, put } = room('team')
    const a = player(0),
      b = player(1)
    run(2.2)
    put(a, 31, 24)
    a.volt = 100
    // Aim through the doorway at the floor of the eastern house.
    press(game, ['KeyX'], 0, -0.13)
    run(0.05)
    const [s] = view().strikes
    expect(Math.hypot(s.x - 31, s.z - 8)).toBeLessThan(8)
    put(b, s.x, s.z)
    run(1)
    expect(b.hp).toBe(100)
    expect(view().broken).toBeGreaterThan(3)
  })
})
describe('storm events', () => {
  test('repeat from the match clock with a warning and smooth water for every seed', () => {
    for (let seed = 0; seed < 8; seed++) {
      const kinds = new Set<string>()
      let last = stormAt(0, seed)
      expect(last.wait).toBe(stormClock.first)
      for (let i = 1; i < 60 * (limits.time + limits.extra); i++) {
        const s = stormAt(i / 60, seed)
        if (Math.abs(s.water - last.water) > 0.01) throw Error('water jump')
        if (!last.kind && s.kind) expect(last.next).toBe(s.kind)
        if (s.kind) kinds.add(s.kind)
        last = s
      }
      expect(kinds.size).toBe(4)
    }
  })
  test('natural lightning marks the ground before it lands and spares the sheltered', () => {
    const { view, player, run, put } = room('team')
    const a = player(0),
      b = player(1)
    run(during('lightning') - 3)
    let marks = 0,
      hurt = 0
    for (let i = 0; i < 90; i++) {
      put(a, 31, 12.5)
      put(b, 0, 12)
      run(0.1)
      for (const s of view().strikes) {
        expect(s.at - s.born).toBeGreaterThan(1)
        marks++
      }
      if (b.hp < 100 || b.respawn > 0) hurt++
      expect(a.hp).toBe(100)
      a.respawn = b.respawn = 0
    }
    expect(marks).toBeGreaterThan(10)
    expect(hurt).toBeGreaterThan(0)
  })
})
describe('storm core', () => {
  test('is the default and scores only for the carrier', () => {
    expect(manifest.defaults).toMatchObject({ mode: 'core', exercise: 'core' })
    expect(manifest.validate(manifest.defaults)).toBe(true)
    const { view, player, run, put, finish } = room()
    const a = player(0),
      b = player(1)
    run(2.1)
    put(a, 0, -3)
    run(3)
    expect(view().core.carrier).toBe(a.id)
    expect(a.core).toBe(true)
    expect(a.hill).toBeGreaterThan(2.9)
    expect(a.volt).toBeGreaterThan(45)
    expect(a.marked).toBeGreaterThan(0)
    expect(b.hill).toBe(0)
    a.hill = coreGoal - 0.1
    run(0.3)
    expect(view().over?.winner).toBe(a.team)
    run(8)
    expect(finish.mock.calls[0][0].find((s: { id: string }) => s.id === '0').points).toBe(coreGoal)
  })
  test('drops on death and on leave, can be thrown, shocks a rival and returns from the edge', () => {
    const { game, view, player, run, put } = room()
    const a = player(0),
      b = player(1)
    run(2.1)
    put(a, 0, -3)
    run(0.1)
    put(a, -20, 29)
    put(b, -10, 29)
    Object.assign(a, { aim: Math.PI / 2, up: 0 })
    game.action('0', { type: 'bomb' })
    expect(a.core).toBe(false)
    expect((game.view('0') as { bombs: object[] }).bombs).toHaveLength(0)
    run(0.6)
    expect(b.hp).toBe(55)
    put(b, view().core.x, view().core.z)
    run(1)
    expect(view().core.carrier).toBe(b.id)
    game.leave(b.id)
    expect(view().core.carrier).toBe('')
    put(a, view().core.x, view().core.z)
    run(1)
    expect(a.core).toBe(true)
    put(a, 0, 67)
    run(0.05)
    expect(a.core).toBe(false)
    expect(stands.some(([x, z]) => x === view().core.x && z === view().core.z)).toBe(true)
  })
  test('malformed and early powers are ignored', () => {
    const { game, view, player, run } = room()
    const u = player(0)
    for (const data of [
      null,
      3,
      [],
      {},
      { type: 'move' },
      { type: 'move', key: '1|0|0|0|0|99999|0' },
      { type: 'bomb', n: {} },
      { type: 'tap', key: ['KeyX'] },
      { type: 'input', keys: [{}, 'KeyX', 'KeyQ'], aim: 'x', up: Infinity },
    ])
      expect(() => game.action('0', data)).not.toThrow()
    run(0.5)
    expect(view().strikes).toHaveLength(0)
    expect(Number.isFinite(u.x + u.y + u.volt)).toBe(true)
    expect(unpack('1|0|0|0|0|99999|0')!.bits).toBeLessThan(512)
  })
  test.each(['m1', 'm2'])('bots play a full match around the core (%s)', (id) => {
    const { game, view, player, finish } = room('practice', 'core', id)
    player(0)
    const carriers = new Set<string>()
    let hooks = 0,
      ticks = 0,
      far = 0,
      worst = 0
    const start = performance.now()
    while (!finish.mock.calls.length && ticks++ < 60 * 230) {
      const at = performance.now()
      game.tick!(1 / 60)
      worst = Math.max(worst, performance.now() - at)
      if (ticks % 20) continue
      const s = view()
      if (s.core.carrier) carriers.add(s.core.carrier)
      for (const u of s.a) {
        if (u.hook > 0) hooks++
        if (Math.hypot(u.x, u.z) > 75) far++
      }
    }
    const s = view()
    const cost = (performance.now() - start) / ticks
    console.log(id, {
      t: s.t,
      carriers: carriers.size,
      hooks,
      casts: s.a.map((u) => u.casts),
      kills: s.a.map((u) => u.kills),
      held: s.a.map((u) => Math.round(u.hill)),
      far,
      cost,
      worst,
      bytes: JSON.stringify(s).length,
    })
    expect(finish).toHaveBeenCalledOnce()
    expect(carriers.size).toBeGreaterThan(3)
    expect(hooks).toBeGreaterThan(5)
    expect(s.a.reduce((n, u) => n + u.casts, 0)).toBeGreaterThan(3)
    expect(cost).toBeLessThan(2)
  })
})
