import { test, expect } from 'vitest'
import type { GameContext } from '../../packages/game-sdk'
import { Match } from './server'
import { add, eye, FRAME, K, len, mapData, medal, drillMedal, move, spawnPose, v } from './shared'
import manifest from './manifest'
import { paceGhost } from './ghost'

function bench(mode = 'practice', arena = 'patio') {
  let now = 500
  const m = new Match({
    options: { mode, arena, duration: 3 },
    now: () => now,
    emit: () => {},
    finish: () => {},
  } as unknown as GameContext)
  function join(id: string) {
    m.join({ id, name: id, handle: id, avatar: 1 })
    return m.actors.get(id)!
  }
  const a = join('Red')
  const tick = (n = 1) => {
    for (let i = 0; i < n; i++) {
      now += FRAME * 1000
      m.tick(FRAME)
    }
  }
  function press(keys: number, player = a, yaw = 0, pitch = 0) {
    m.action(player.id, { keys, seq: player.seq + 1, life: player.life, time: now, yaw, pitch })
    tick()
  }
  return { m, a, join, tick, press }
}

test('Moonlit bazaar is available, validates and all spawns support players', () => {
  expect(manifest.validate({ ...manifest.defaults, arena: 'luna' })).toBe(true)
  expect(manifest.validate({ ...manifest.defaults, arena: 'void' })).toBe(false)
  const map = mapData('luna')
  for (const point of map.spawn) {
    const pose = spawnPose(point)
    move(map, pose, { seq: 1, time: 0, keys: 0, life: 1, pitch: 0, yaw: 0 })
    expect(pose.grounded).toBe(true)
    expect(len(add(pose.p, point, -1))).toBeCloseTo(0, 6)
  }
})

test.each(['patio', 'puentes', 'luna'] as const)(
  'the %s viaduct stations support four mirrored cable routes',
  (name: 'patio' | 'puentes' | 'luna') => {
    const map = mapData(name)
    const stations = map.spawn.filter(
      (p) => Math.max(Math.abs(p.x), Math.abs(p.z)) > 64 && Math.max(Math.abs(p.x), Math.abs(p.z)) < 90,
    )
    expect(stations).toHaveLength(4)
    for (const [quarter, station] of stations.entries()) {
      const a = spawnPose(station)
      let wired = false
      for (let i = 0; i < 32; i++) {
        const keys = (i < 17 ? K.rope | K.second : 0) | (i > 6 ? K.fwd | K.thrust : 0)
        move(map, a, {
          seq: i + 1,
          time: i * 33,
          keys,
          pitch: 0.26,
          yaw: -1.82 + (quarter * Math.PI) / 2,
          life: 1,
        })
        wired ||= !!(a.anchor || a.anchor2)
      }
      expect(wired).toBe(true)
      expect(a.p.y).toBeGreaterThan(6)
      expect(len(add(a.p, station, -1))).toBeGreaterThan(18)
    }
  },
)
test('leaving a slide under a broad platform never ejects the player to its edge', () => {
  const map = mapData('patio')
  map.solids.push({ kind: 'bridge', x: 0, z: 0, y: 1.72, h: 0.4, d: 7, w: 90, paint: 0 })
  const a = { ...spawnPose(v(0, 0, 0)), sliding: true, vel: v(0, 0, -12) }
  for (let i = 0; i < 36; i++) {
    const before = { ...a.p }
    move(map, a, { keys: K.fwd, life: 1, pitch: 0, yaw: 0, seq: i, time: i * 33 })
    expect(len(add(a.p, before, -1))).toBeLessThan(0.45)
    if (i === 0) expect(a.sliding).toBe(true)
  }
  expect(a.sliding).toBe(false)
  expect(a.p.x).toBe(0)
  expect(a.p.z).toBeLessThan(-5)
})

test('a high anchor gives a pendulum arc and never reels in, even without S', () => {
  const map = mapData('patio')
  const a = {
    ...spawnPose(v(0, 4, 0)),
    grounded: false,
    vel: v(7, 0, 0),
    anchor: v(0, 17.62, 0),
    length: 12,
    last: K.rope,
  }
  for (let i = 0; i < 30; i++) {
    move(map, a, { keys: K.rope, life: 1, pitch: 0, yaw: 0, seq: i, time: i * 33 })
    expect(a.length).toBe(12)
    expect(len(add(eye(a), a.anchor, -1))).toBeLessThan(12.08)
  }
  expect(a.p.x).toBeGreaterThan(4)
  expect(a.p.y).toBeLessThan(6)
})

test('a jump before touchdown buffers once and a missed cable only retries briefly', () => {
  const map = mapData('patio')
  const a = { ...spawnPose(v(0, 0.32, 0)), grounded: false, floorTime: 1, vel: v(0, -7, 0) }
  const step = (keys: number, pitch = 0) => move(map, a, { seq: 1, time: 0, keys, pitch, yaw: 0, life: 1 })
  step(K.jump)
  step(0)
  step(0)
  expect(a.vel.y).toBeGreaterThan(9)
  expect(a.jumpBuffer).toBe(0)
  step(K.rope, 1.5)
  expect(a.anchor).toBeNull()
  step(K.rope, 0)
  expect(a.anchor).not.toBeNull()
  step(0)
  for (let i = 0; i < 8; i++) step(K.rope, 1.5)
  step(K.rope, 0)
  expect(a.anchor).toBeNull()
})

test('a slack tether preserves tangent speed until taut, and can wrap over a ledge', () => {
  const map = mapData('patio')
  const p = {
    ...spawnPose(v(0, 4, 0)),
    grounded: false,
    vel: v(10, 0, 0),
    length: 12,
    anchor: v(0, 13, 0),
    last: K.rope,
  }
  const input = { seq: 1, time: 0, life: 1, pitch: 0, yaw: 0, keys: K.rope | K.back }
  move(map, p, input)
  expect(p.vel.x).toBeCloseTo(10)
  expect(p.vel.y).toBeCloseTo(-24 * FRAME)
  p.p = v(-1.4, 0.17, 15.5)
  p.vel = v(-3, 0, 0)
  p.anchor = add(eye(p), v(4, 0, -3.5))
  p.length = 6
  move(map, p, input)
  expect(p.wrap).toBeLessThan(0.04)
  expect(p.tail?.x).toBeCloseTo(2.6)
  expect(p.length).toBeLessThan(5)
  p.p.z = 12
  move(map, p, input)
  expect(p.tail).toBeNull()
  expect(p.length).toBeCloseTo(6)
  const prior = len(p.vel)
  move(map, p, { ...input, keys: 0 })
  expect(len(p.vel)).toBeGreaterThan(prior + 6)
})

test('air dash consumes charge only once and hard landings reward a buffered roll', () => {
  const { a, press } = bench()
  press(K.jump)
  press(K.dash | K.right)
  expect(a.vel.x).toBeGreaterThan(15)
  expect(a.charge).toBe(0.75)
  press(K.dash | K.right)
  press(0)
  press(K.dash)
  expect(a.charge).toBe(0.75)
  Object.assign(a, { p: v(0, 0.1, 0), vel: v(0, -25, 0), grounded: false })
  press(K.slide)
  expect(a.roll).toBeLessThan(0.04)
  expect(a.sliding).toBe(true)
  expect(a.vel.z).toBeLessThan(-7)
})

test('drill resets the weapon, counts server hits then freezes and exits cleanly', () => {
  const { m, a, press, tick } = bench()
  press(K.drill)
  const victim = m.actors.get('kite-0')!
  a.p = add(victim.p, v(0, 0, 4))
  press(K.shot)
  expect(a.drill).toMatchObject({ attempts: 1, hits: 1 })
  tick(901)
  press(K.cock)
  tick(22)
  press(K.shot)
  expect(a.drill).toMatchObject({ attempts: 1, hits: 1 })
  press(K.race)
  expect(a.drill).toBeUndefined()
  expect(a.ammo).toBe(5)
  expect(m.actors.size).toBe(1)
  press(K.free)
  expect(m.actors.size).toBe(9)
  expect(drillMedal(8)).toBe('Gold')
  expect([12000, 12001, 21001].map(medal)).toEqual(['Gold', 'Silver', 'Bronze'])
})
test('a duel has opponents that grapple and fire, and leaves no input queues on reset', () => {
  const { m, a, press, tick } = bench()
  press(K.duel)
  let hook = false,
    shot = false
  for (let i = 0; i < 420; i++) {
    tick()
    hook ||= [...m.actors.values()].some((b) => b.bot && !!(b.anchor || b.anchor2))
    shot ||= m.view().events.some((e) => e.type === 'fire' && e.who !== a.id)
  }
  expect([hook, shot]).toEqual([true, true])
  expect(m.inputs.size).toBe(1)
  if (!a.hp) tick(70)
  press(K.free)
  expect([...m.actors.values()].filter((b) => b.id.startsWith('pilot-'))).toHaveLength(0)
})

test('FFA pilots fill after warm-up, yield to late joiners, and stay out of the hub results', () => {
  const { m, a, tick, join, press } = bench('ffa')
  join('Blue')
  press(K.drill | K.duel)
  expect(a.drill).toBeUndefined()
  expect(a.duelling).toBeUndefined()
  tick(295)
  expect(m.actors.size).toBe(2)
  tick(6)
  expect(m.actors.size).toBe(4)
  expect(m.scores()).toHaveLength(2)
  join('Ochre')
  join('Amber')
  expect([...m.actors.values()].every((b) => !b.bot)).toBe(true)
  m.leave('Amber')
  tick()
  expect(m.actors.size).toBe(4)
  join('Amber')
  expect(m.actors.size).toBe(4)
  expect(m.scores()).toHaveLength(4)
  expect(JSON.stringify(m.view()).length).toBeLessThan(20000)
})

test('the leader has a bounty, the last shot stays distinct from the best shot', () => {
  const { a, m, join, press } = bench('ffa')
  const b = join('Teal'),
    c = join('Mint'),
    d = join('Blue')
  Object.assign(a, spawnPose(v(0, 0, 4)))
  Object.assign(b, spawnPose(v(0, 0, -4)))
  Object.assign(c, spawnPose(v(4, 0, 4)))
  Object.assign(d, spawnPose(v(4, 0, -4)))
  press(K.shot)
  expect(m.view().bounty).toBe(a.id)
  expect(m.view().replay?.trick).toContain('No scope')
  press(K.aim | K.shot, c)
  expect(m.view().replay?.target).toBe(b.id)
  expect(m.view().final?.target).toBe(d.id)
  expect(c.style).toBe(a.style - 50)
  const e = join('Yellow')
  Object.assign(e, spawnPose(v(0, 0, 8)))
  press(K.aim | K.shot, e)
  expect(m.view().final?.trick).toContain('Bounty')
  expect(e.style).toBe(c.style + 150)
})
test('ghost keeps the best run isolated from retries and interpolates its path', () => {
  const { a, press } = bench()
  press(K.race)
  const ghost = paceGhost('test')
  const start = a.trial!.start
  ghost.sample(a, start)
  a.p.x = 4
  ghost.sample(a, start + 100)
  ghost.save()
  a.trial!.start += 1000
  ghost.sample(a, start + 1000)
  expect(ghost.at(50)?.p.x).toBeCloseTo(2)
  expect(ghost.at(120)).toBeNull()
})
test('hostile payloads and unknown controls cannot start a drill or advance sequence', () => {
  const { a, m, tick } = bench()
  for (const keys of [NaN, Infinity, -1, 1048576, {}, '1', null]) {
    m.action(a.id, { seq: 1, life: 1, time: 500, yaw: 0, pitch: 0, keys })
  }
  tick()
  expect(a.seq).toBe(0)
  expect(a.drill).toBeUndefined()
})

test('a failed gate run restores free flight and the targets after respawn', () => {
  const { m, a, press, tick } = bench('practice', 'luna')
  press(K.race)
  a.p = v(0, -13, 1)
  tick()
  expect(a.hp).toBe(0)
  tick(50)
  expect(a.hp).toBe(100)
  expect(a.trial).toBeUndefined()
  expect(m.actors.size).toBe(9)
  press(K.race)
  expect(a.trial?.gate).toBe(0)
})
test('combined practice requests are rejected without disturbing the current drill', () => {
  const { a, press } = bench()
  press(K.drill)
  const before = a.drill
  press(K.duel | K.race)
  expect(a.drill).toBe(before)
  expect(a.duelling).toBe(false)
})
test('eight players with shot histories keep bounded snapshots and cleanly release on shutdown', () => {
  const { m, a, join, tick, press } = bench('ffa')
  for (let i = 0; i < 7; i++) join('player' + i)
  const [, b, c, d] = [...m.actors.values()]
  Object.assign(a, spawnPose(v(0, 0, 4)))
  Object.assign(b, spawnPose(v(0, 0, -4)))
  Object.assign(c, spawnPose(v(4, 0, 4)))
  Object.assign(d, spawnPose(v(4, 0, -4)))
  tick(56)
  press(K.shot)
  press(K.aim | K.shot, c)
  expect(m.view().final?.frames.length).toBeGreaterThan(15)
  expect(JSON.stringify(m.view()).length).toBeLessThan(20000)
  m.dispose()
  expect(m.view().actors).toHaveLength(0)
  expect(m.view().replay).toBeUndefined()
  expect(m.view().final).toBeUndefined()
})
