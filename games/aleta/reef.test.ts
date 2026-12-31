import { it, expect } from 'vitest'
import type { GameContext, Score } from '../../packages/game-sdk'
import mod from './server'
import config from './manifest'
import { crates, exit, kelp, rocks, ship, type Swimmer } from './lagoon'
import { girth, Nav, swim } from './swim'
function lagoon(
  count = 3,
  arena = 'reef',
  training = 'crew',
  extra: Record<string, string> = {},
  old?: unknown,
) {
  const saved: unknown[] = []
  const players = Array.from({ length: count }, (_, i) => ({
    id: 'p' + i,
    name: 'p' + i,
    handle: 'p' + i,
    avatar: i,
  }))
  const scores: Score[][] = []
  const ctx: GameContext = {
    players: () => players,
    ownerId: 'p0',
    matchId: 'reef',
    options: { ...config.defaults, arena, training, mode: count === 1 ? 'practice' : 'host', ...extra },
    finish(s) {
      scores.push(s)
    },
    changed() {},
    emit() {},
    load: () => old,
    save: (d) => void saved.push(d),
    now: () => 0,
    ownsAudio: () => false,
    hasAudio: () => false,
  }
  const api = mod(ctx)
  players.forEach((p) => api.join(p))
  const view = (i = 0) => api.view('p' + i) as any
  const key = (i: number, key: string) => api.action('p' + i, { type: 'key', key })
  const tick = (n: number) => {
    for (let i = 0; i < n; i++) api.tick?.(1 / 60)
  }
  tick(182)
  const get = (i: number) => view(i).a.find((q: Swimmer) => q.id === 'p' + i) as Swimmer
  return { api, saved, scores, tick, key, view, get }
}
it('stuns a nearby shark, prevents chain stuns and counters a pulse by diving', () => {
  const m = lagoon()
  const a = m.get(0)
  const p = m.get(1),
    q = m.get(2)
  Object.assign(p, { x: a.x, z: a.z + 7 })
  Object.assign(q, { x: a.x, z: a.z + 8 })
  m.key(1, 'KeyQ')
  expect(a.stun).toBeGreaterThan(2)
  m.key(0, 'Space')
  expect(a.tired).toBe(0)
  m.tick(145)
  m.key(2, 'KeyQ')
  expect(a.stun).toBe(0)
  m.tick(1000)
  m.key(0, 'KeyQ')
  m.key(1, 'KeyQ')
  expect(a.stun).toBe(0)
  expect(m.view(1).a.some((p: Swimmer) => p.shark)).toBe(false)
})
it('keeps distant players out of sonar packets while emitting rounded echoes', () => {
  const m = lagoon(2)
  expect(m.view().a).toHaveLength(1)
  expect(m.view().noise).toHaveLength(0)
  m.key(0, 'KeyF')
  expect(m.view().a).toHaveLength(1)
  expect(m.view().noise[0]).toEqual({ x: -50, z: 36 })
})
it('blocks one bite with a raft, preserves immunity and lets a teammate revive', () => {
  const m = lagoon(),
    a = m.get(0),
    p = m.get(1)
  Object.assign(a, { x: p.x, z: p.z - 2.8, dir: 0 })
  m.get(2).z = p.z + 8
  m.key(1, 'KeyF')
  m.key(0, 'KeyE')
  m.tick(4)
  expect(p.raft).toBe(0)
  expect(p.health).toBe(3)
  m.tick(180)
  m.key(0, 'KeyE')
  m.tick(4)
  expect(p.health).toBe(3)
  p.health = 1
  m.tick(197)
  m.key(0, 'KeyE')
  m.tick(3)
  expect(p.bleed).toBeGreaterThan(0)
  m.get(2).z = p.z
  for (let i = 0; i < 6; i++) {
    m.api.action('p2', { type: 'input', keys: ['KeyE'] })
    m.tick(15)
  }
  expect(p.bleed).toBe(0)
  expect(p.health).toBe(1)
})
it('requires the beacon quota, then lets a diver board the rescue boat', () => {
  const m = lagoon(2),
    p = m.get(1)
  const v = m.view(1)
  for (const beacon of v.spots.slice(0, v.goal)) {
    Object.assign(p, { x: beacon.x, z: beacon.z })
    for (let i = 0; i < 12; i++) {
      m.api.action('p1', { type: 'input', keys: ['KeyE'] })
      m.tick(15)
    }
  }
  expect(m.view(1).boat).toBeGreaterThan(0)
  Object.assign(p, exit)
  m.tick(1)
  expect(p.safe).toBe(true)
  expect(m.scores).toHaveLength(1)
})
it.each(['reef', 'wreck'])('bots complete a solo shark practice race on %s', (arena: string) => {
  const m = lagoon(1, arena, 'shark')
  m.tick(10800)
  expect(m.scores).toHaveLength(1)
  expect(m.view().boat).toBeGreaterThan(0)
  expect(m.scores[0]).toHaveLength(1)
})

const hold = (m: ReturnType<typeof lagoon>, i: number, seconds: number, keys = ['KeyE']) => {
  for (let n = 0; n < seconds * 4; n++) {
    m.api.action('p' + i, { type: 'input', keys })
    m.tick(15)
  }
}
it('rewards a well timed repair hit and punishes a miss with noise', () => {
  const m = lagoon(3),
    p = m.get(1),
    spot = m.view(1).spots[1]
  Object.assign(p, { x: spot.x, z: spot.z })
  const wait = (at: () => number) => {
    for (let n = 0; n < 200 && !(p.ring >= at() && p.ring > 0); n++) {
      m.api.action('p1', { type: 'input', keys: ['KeyE'] })
      m.tick(1)
    }
  }
  wait(() => p.zone + 0.02)
  let before = spot.done
  m.key(1, 'Space')
  expect(spot.done - before).toBeGreaterThan(0.12)
  expect(m.view().noise.some((n: { r?: number }) => n.r === undefined)).toBe(false)
  wait(() => 0.1)
  before = spot.done
  m.key(1, 'Space')
  expect(spot.done).toBeLessThan(before)
  expect(m.view().noise.length).toBeGreaterThan(0)
})
it('hides quiet divers in kelp and makes sprinting audible', () => {
  const m = lagoon(2),
    a = m.get(0),
    p = m.get(1)
  Object.assign(p, { x: kelp[1][0], z: kelp[1][1] })
  Object.assign(a, { x: p.x + 9, z: p.z })
  m.tick(2)
  expect(m.view().a).toHaveLength(1)
  Object.assign(p, { x: -20, z: 26 })
  Object.assign(a, { x: 30, z: 26 })
  m.api.action('p1', { type: 'input', x: 1, y: 0, keys: ['ShiftLeft'] })
  m.tick(20)
  expect(m.view().noise).toHaveLength(0)
  m.api.action('p1', { type: 'input', x: 1, y: 0, keys: ['KeyC'] })
  m.tick(20)
  expect(m.view().noise).toHaveLength(1)
  expect(p.air).toBeLessThan(1)
})
it('carries a battery to a beacon', () => {
  const m = lagoon(3),
    p = m.get(1),
    [x, z] = crates(false)[0],
    spot = m.view(1).spots[2]
  Object.assign(p, { x, z })
  m.key(1, 'KeyE')
  expect(p.part).toBe(0)
  Object.assign(p, { x: spot.x, z: spot.z })
  hold(m, 1, 0.25)
  expect(p.part).toBe(-1)
  expect(spot.done).toBeGreaterThan(0.5)
})
it('breaches from a dive, hits a wide area and misses leave it slow', () => {
  const m = lagoon(3),
    a = m.get(0),
    p = m.get(1)
  Object.assign(a, { x: 0, z: 40, dir: -1.57 })
  Object.assign(p, { x: -14, z: 41 })
  m.key(0, 'KeyQ')
  m.tick(10)
  m.key(0, 'Space')
  expect(a.leap).toBeGreaterThan(0)
  m.tick(60)
  expect(p.health).toBe(2)
  expect(a.slow).toBeGreaterThan(0)
})
it('lets the last diver catch a second wind once, and gulls earn a body back', () => {
  const m = lagoon(3),
    p = m.get(1),
    q = m.get(2)
  Object.assign(p, { health: 0, bleed: 0.02 })
  m.tick(3)
  expect(p.lost).toBe(true)
  m.key(1, 'Space')
  m.key(1, 'KeyQ')
  m.tick(2)
  for (let i = 0; i < 3; i++) {
    const [fish] = m.view(1).snacks
    Object.assign(p, { x: fish.x, z: fish.z })
    m.tick(1)
  }
  expect(p.lost).toBe(false)
  expect(p.health).toBe(2)
  p.lost = true
  Object.assign(q, { health: 0, bleed: 9 })
  hold(m, 2, 4)
  expect(q.bleed).toBe(0)
  expect(q.wind).toBe(true)
})
it('stuns a charging shark on a reef and keeps it out of the wreck', () => {
  const sea = rocks(true),
    p = structuredClone(lagoon(2).get(0))
  Object.assign(p, { x: -34, z: 15, dir: 1.57, tired: 0.6 })
  let event
  for (let i = 0; i < 40 && !event; i++)
    event = swim(p, { x: 1, z: 0, quiet: false, sprint: false }, 1 / 60, sea)
  expect(event).toBe('crash')
  expect(p.stun).toBeGreaterThan(1)
  // Flood the area around the hull: divers reach the hold, the shark never does.
  const reach = (size: number) => {
    const open = (x: number, z: number) => !sea.some(([u, v, r]) => Math.hypot(x - u, z - v) < r + size)
    const seen = new Set(['16,0']),
      list = [[16, 0]]
    for (const [i, j] of list)
      for (const [u, v] of [
        [i + 1, j],
        [i - 1, j],
        [i, j + 1],
        [i, j - 1],
      ]) {
        const k = u + ',' + v
        if (seen.has(k) || Math.abs(u) > 120 || Math.abs(v) > 120 || !open(u / 4, v / 4 - 14)) continue
        seen.add(k)
        list.push([u, v])
      }
    return seen.has(ship.x * 4 + ',' + (ship.z + 14) * 4)
  }
  expect(reach(girth(false))).toBe(true)
  expect(reach(girth(true))).toBe(false)
})
it('finds a way from the start to every beacon on both maps', () => {
  for (const wreck of [false, true])
    for (const [clear, size] of [
      [1.05, girth(false)],
      [1.7, girth(true)],
    ]) {
      const nav = new Nav(rocks(wreck), clear),
        sea = rocks(wreck)
      for (const [x, z] of [...crates(false).slice(0, 4), [0, -46], [48, 11], [-27, -35]]) {
        const p = { x: -48, z: 36 }
        for (let i = 0; i < 700 && Math.hypot(p.x - x, p.z - z) > 3; i++) {
          const q = nav.next(p, { x, z }),
            d = Math.hypot(q.x - p.x, q.z - p.z) || 1
          p.x += ((q.x - p.x) / d) * 0.4
          p.z += ((q.z - p.z) / d) * 0.4
          for (const [u, v, r] of sea) {
            const e = Math.hypot(p.x - u, p.z - v)
            if (e >= r + size) continue
            p.x = u + ((p.x - u) / e) * (r + size)
            p.z = v + ((p.z - v) / e) * (r + size)
          }
        }
        expect(Math.hypot(p.x - x, p.z - z)).toBeLessThan(3.1)
      }
    }
})
it('predicts movement, limits flooding and survives hostile input', () => {
  const m = lagoon(3),
    p = m.get(1),
    x = p.x
  for (let i = 0; i < 60; i++) {
    for (let k = 0; k < 6; k++) m.api.action('p1', { type: 'swim', n: i * 6 + k - 9999, x: 1, z: 0, key: '' })
    m.tick(1)
  }
  expect(p.ack).toBeGreaterThan(50)
  expect(p.x - x).toBeLessThan(10)
  for (const bad of [
    null,
    [],
    { type: 'swim' },
    { type: 'swim', n: NaN, x: Infinity, z: 'a', key: 7 },
    { type: 'key', key: '__proto__', n: 1e99 },
    { type: 'key' },
    { type: 'input', keys: {}, x: NaN },
  ])
    m.api.action('p1', bad as never)
  m.api.action('ghost', { type: 'key', key: 'KeyE' })
  m.tick(30)
  expect(Number.isFinite(p.x + p.z)).toBe(true)
})
it('replaces a shark who leaves and accepts a returning player', () => {
  const m = lagoon(3)
  m.api.leave('p0')
  m.tick(5)
  expect(m.api.view('ai')).toBeTruthy()
  m.api.join({ id: 'p0', name: 'p0', handle: 'p0', avatar: 0 })
  m.tick(5)
  expect(m.get(0).lost).toBe(true)
  m.tick(11000)
  expect(m.scores).toHaveLength(1)
})
it('keeps unknown saved data under a legacy key', () => {
  const old = { best: [1, 2] }
  expect(lagoon(3, 'reef', 'crew', { mode: 'rotate' }, old).saved).toEqual([{ turn: 1, legacy: old }])
  expect(lagoon(3, 'reef', 'crew', { mode: 'rotate' }, { turn: 1, legacy: old }).saved).toEqual([
    { turn: 2, legacy: old },
  ])
})
it('lets a bot shark catch an idle diver', () => {
  const m = lagoon(1, 'reef', 'crew')
  m.tick(10800)
  expect(m.scores).toHaveLength(1)
})
