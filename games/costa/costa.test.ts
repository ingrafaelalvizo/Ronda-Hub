import { describe, expect, it } from 'vitest'
import type { GameContext, Score } from '../../packages/game-sdk'
import make from './server'
import type { RaceView } from './server'
import { activate, crates, distance } from './pickups'
import type { Driver } from './course'
import { coastBot, cityBot, mind } from './bots'
import { garage, tuneOf } from './cars'
import { courses, coastStep, edges } from './course'
import { cityStep, cityWall, cuts, drive, gates, openRoad, shove, startMetro, type Ride } from './metro'
const player = (i: number) => ({ id: 'p' + i, name: 'P' + i, avatar: 0, handle: 'h' + i })
function setup(count: number, options = {}, saved?: unknown, workshop?: number[]) {
  let t = 0,
    store = saved
  const scores: Score[][] = [],
    events: { kind: string; id: string }[] = [],
    users = Array.from({ length: count }, (_, i) => player(i))
  const ctx = {
    matchId: 'm',
    ownerId: 'p0',
    options: { mode: 'race', arena: 'city', laps: '1', traffic: 'clear', garage: 'stock', ...options },
    players: () => users,
    now: () => t * 1000,
    emit: (e: { kind: string; id: string }) => events.push(e),
    changed() {},
    finish: (s: Score[]) => scores.push(s),
    load: () => store,
    save: (v: unknown) => (store = structuredClone(v)),
    workshopCar: () => workshop,
    ownsAudio: () => false,
    hasAudio: () => false,
  } as unknown as GameContext
  const api = make(ctx)
  users.forEach((u) => api.join(u))
  return {
    api,
    users,
    scores,
    events,
    saved: () => store as Record<string, unknown>,
    view: (n = 0) => api.view('p' + n) as RaceView,
    send: (d: unknown, n = 0) => api.action('p' + n, d),
    run(seconds: number, each?: () => void) {
      for (let i = 0; i < seconds * 60 && !scores.length; i++) {
        t += 1 / 60
        each?.()
        api.tick!(1 / 60)
      }
    },
  }
}
const ride = (o: Partial<Ride> = {}): Ride => ({
  ...startMetro(0),
  turn: 0,
  speed: 0,
  drift: 0,
  turbo: false,
  boost: 0,
  cp: 0,
  x: 0,
  z: 0,
  ...o,
})
const go = { steer: 0, gas: 1, hand: false, nitro: false }
describe('handling', () => {
  it('reaches its top speed, goes faster on nitro and stops under braking', () => {
    const j = ride()
    for (let i = 0; i < 900; i++) drive(j, go, garage[0].tune, 1 / 60, 1)
    expect(j.speed).toBeGreaterThan(48)
    const { speed } = j
    j.boost = 100
    for (let i = 0; i < 120; i++) drive(j, { ...go, nitro: true }, garage[0].tune, 1 / 60, 1)
    expect(j.level).toBe(3)
    expect(j.speed).toBeGreaterThan(speed + 6)
    for (let i = 0; i < 180; i++) drive(j, { ...go, gas: -1 }, garage[0].tune, 1 / 60, 1)
    expect(j.speed).toBeLessThan(12)
  })
  it('holds a drift at an angle, charges nitro and straightens with counter steering', () => {
    const j = ride({ vz: -38, speed: 38 })
    for (let i = 0; i < 60; i++)
      drive(j, { steer: 1, gas: 1, hand: i < 12, nitro: false }, garage[0].tune, 1 / 60, 1)
    expect(j.slide).toBe(1)
    expect(Math.abs(j.slip)).toBeGreaterThan(0.25)
    expect(j.boost).toBeGreaterThan(5)
    expect(j.speed).toBeGreaterThan(24)
    for (let i = 0; i < 60; i++)
      drive(j, { steer: -1, gas: 1, hand: false, nitro: false }, garage[0].tune, 1 / 60, 1)
    expect(j.slide).toBe(0)
  })
  it('always returns to open road, whatever the direction of travel', () => {
    for (let i = 0; i < 400; i++) {
      const x = Math.sin(i * 12.9) * 300,
        z = Math.cos(i * 7.3) * 300,
        wall = cityWall(x, z)
      if (wall) expect(openRoad(wall.x, wall.z)).toBe(true)
    }
    const j = ride({ yaw: 0.7 })
    for (let i = 0; i < 1500; i++) {
      cityStep(j, { ...go, steer: Math.sin(i / 40), nitro: true }, garage[6].tune, 1 / 60)
      expect(openRoad(j.x, j.z)).toBe(true)
    }
  })
  it('lets the heavier car win a shove', () => {
    const a = ride({ x: -0.9, vx: 14, vz: -30 }),
      b = ride({ x: 0.9, vz: -30 })
    expect(shove(a, b, garage[5].tune.mass, garage[4].tune.mass)).toBeGreaterThan(10)
    expect(b.vx).toBeGreaterThan(a.vx)
  })
})
describe('courses', () => {
  it.each(Object.keys(courses) as (keyof typeof courses)[])('completes a clean lap of %s', (k) => {
    const c = courses[k],
      j = ride({ speed: 0 }),
      b = mind(0)
    let t = 0
    for (; -j.z < c.length && t < 100; t += 1 / 60) {
      coastStep(j, coastBot(b, j, c, [], 1 / 60), garage[0].tune, 1 / 60, c)
      const e = edges(c, -j.z)
      expect(j.x).toBeGreaterThan(e.left - 0.5)
      expect(j.x).toBeLessThan(e.right + 0.5)
    }
    expect(t).toBeLessThan(75)
  })
  it('completes the city through every gate', () => {
    const j = ride({ z: 228 }),
      b = mind(0)
    let cp = 0
    for (let t = 0; t < 100 && cp < gates.length; t += 1 / 60) {
      cityStep(j, cityBot(b, j, [], [], 1 / 60), garage[0].tune, 1 / 60)
      if (Math.max(Math.abs(j.x - gates[cp][0]), Math.abs(j.z - gates[cp][1])) < 17) cp++
    }
    expect(cp).toBe(gates.length)
  })
  it('opens every shortcut from street to street', () => {
    for (const c of cuts)
      for (let f = 0; f <= 1; f += 0.05)
        expect(openRoad(c.a[0] + (c.b[0] - c.a[0]) * f, c.a[1] + (c.b[1] - c.a[1]) * f)).toBe(true)
  })
})
describe('race', () => {
  it('fills the grid, starts when everyone is ready and ends with results for people only', () => {
    const x = setup(2, { arena: 'bay' })
    expect(x.view().a).toHaveLength(6)
    x.send({ type: 'ready' })
    x.send({ type: 'ready' }, 1)
    x.run(0.1)
    expect(x.view().phase).toBe('grid')
    x.run(130, () => {
      x.send({ type: 'input', y: 1 })
      x.send({ type: 'input', y: 1 }, 1)
    })
    expect(x.events.some((e) => e.kind === 'podium')).toBe(true)
    expect(x.scores).toHaveLength(1)
    expect(x.scores[0].map((s) => s.id).sort()).toEqual(['p0', 'p1'])
  })
  it('applies sequenced input once and ignores hostile packets', () => {
    const x = setup(1, { mode: 'practice' })
    x.run(4.1)
    let seq = 0
    x.run(2, () => x.send({ type: 'drive', id: String(++seq), x: 0, z: 1, key: '' }))
    expect(x.view().ack).toBeGreaterThan(110)
    const { speed } = x.view().a[0]
    expect(speed).toBeGreaterThan(15)
    for (const d of [
      null,
      4,
      {},
      { type: 'drive' },
      { type: 'drive', id: 'NaN', x: 9e9 },
      { type: 'drive', id: '1e99', x: NaN },
      { type: 'car', n: 3 },
      { type: 'car', n: -1 },
      { type: 'shift', n: 1e9 },
      { type: 'finish' },
      { type: 'drive', id: '1', z: 1 },
    ])
      expect(() => x.send(d)).not.toThrow()
    for (let i = 0; i < 500; i++)
      x.send({ type: 'drive', id: String(++seq), x: 1e9, z: 1e9, key: 'n'.repeat(999) })
    x.run(0.1)
    const j = x.view().a[0]
    expect(j.car).toBe(0)
    expect(
      Object.values(j)
        .filter((v) => typeof v === 'number')
        .every(Number.isFinite),
    ).toBe(true)
    expect(j.speed).toBeLessThan(speed + 6)
  })
  it('survives late joins, departures and a reconnect', () => {
    const x = setup(2)
    x.run(30)
    x.api.leave('p1')
    x.run(1)
    x.users.push(player(2))
    x.api.join(player(2))
    x.api.join(player(0))
    x.run(2)
    const { a } = x.view(2)
    expect(a.filter((j) => !j.bot).map((j) => j.id)).toEqual(['p0', 'p2'])
    expect(a).toHaveLength(6)
    expect(JSON.stringify(x.view()).length).toBeLessThan(20000)
  })
  it('keeps old and unreadable saves', () => {
    const old = { bay: { best: 21.5, frames: [[0, 0]] }, note: 'mine' }
    const x = setup(1, { mode: 'practice', arena: 'bay' }, old)
    x.run(110, () => x.send({ type: 'input', y: 1 }))
    expect(x.scores).toHaveLength(1)
    expect(x.saved()).toMatchObject({ ...old, bayRoad: { best: expect.any(Number) } })
    const y = setup(1, { mode: 'practice', arena: 'bay' }, ['odd'])
    y.run(110, () => y.send({ type: 'input', y: 1 }))
    expect(y.saved().legacy).toEqual(['odd'])
    expect(() => setup(1, { mode: 'practice' }, { city: { best: 'x', frames: 7 } }).run(5)).not.toThrow()
  })
  it('offers the workshop car only to its owner', () => {
    const x = setup(1, { mode: 'practice' }, undefined, [0, 2, 1, 0, 2, 1])
    x.send({ type: 'car', n: 3 })
    const [j] = x.view().a
    expect(j).toMatchObject({ custom: true, car: 3 })
    expect(tuneOf(j)).not.toEqual(garage[3].tune)
  })
})
describe('Item circuits', () => {
  it('places each pickup type on every circuit and loops cleanly at the finish', () => {
    for (const track of Object.values(courses)) {
      const boxes = crates(track)
      expect(new Set(boxes.map((box) => box.kind)).size).toBe(3)
      for (const box of boxes) {
        expect(box.s).toBeLessThan(track.length)
        const limit = edges(track, box.s)
        expect(box.x).toBeGreaterThan(limit.left)
        expect(box.x).toBeLessThan(limit.right)
      }
      expect(distance(track.length + 6, track.length)).toBeCloseTo(6)
    }
  })
  it('a shield blocks a pulse across the finish line and items are consumed once', () => {
    const track = courses.reef,
      [a, b] = setup(2, { arena: 'reef' }).view().a as Driver[]
    a.item = 'pulse'
    b.item = 'shield'
    b.z = -track.length + 8
    a.z = -5
    a.safe = b.safe = 0
    b.vz = -40
    activate(b, [a, b], track)
    expect(activate(a, [a, b], track)?.hit).toHaveLength(0)
    expect(activate(a, [a, b], track)).toBeUndefined()
    a.item = 'pulse'
    b.barrier = 0
    expect(activate(a, [a, b], track)?.hit).toEqual([b])
    expect(b.vz).toBeCloseTo(-26.4)
    a.item = 'rocket'
    activate(a, [a, b], track)
    expect(a.surge).toBe(3)
  })
  it('runs a pack through crates and launch pads and disables crates in clean races', () => {
    for (const pickups of ['on', 'off']) {
      const game = setup(1, { arena: 'reef', pickups })
      game.send({ type: 'ready' })
      game.run(20)
      expect(game.events.some((e) => e.kind === 'launch')).toBe(true)
      expect(game.events.some((e) => e.kind === 'crate')).toBe(pickups === 'on')
    }
  })
})
