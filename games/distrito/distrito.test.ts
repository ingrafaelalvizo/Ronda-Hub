import { describe, expect, test, vi } from 'vitest'
import type { GameContext } from '../../packages/game-sdk'
import { canStep, layout, type Unit } from './map'
import create, { type Mark } from './server'
import { Predictor } from '../common/predict'
import { bit, Field, pack, Structure, idle, type Input } from './blocks'
import { bases, homeFlag, type Flag } from './objectives'
import manifest from './manifest'

function simulation(arena: string, mode = 'control', exercise = 'control', fill = '0') {
  const emit = vi.fn(),
    finish = vi.fn()
  const game = create({
    options: { arena, mode, exercise, fill },
    emit,
    finish,
    changed: () => {},
  } as unknown as GameContext)
  function player(index: number) {
    const id = String(index)
    game.join({ id, name: 'Pilot ' + id, handle: 'pilot' + id, avatar: index })
    const view = game.view(id) as { a: Unit[] }
    return view.a.find((a) => a.id === id)!
  }
  const step = (count: number) => {
    for (let i = 0; i < count * 2; i++) game.tick!(1 / 60)
  }
  return { game, emit, finish, player, step }
}

describe('District objectives', () => {
  const snapshot = (game: ReturnType<typeof create>) =>
    game.view('0') as {
      a: Unit[]
      score: number[]
      flags: Flag[]
      owner: number
      zone: number
      objective: string
      extra: boolean
      over: { winner: number } | null
    }
  const warp = (u: Unit, [x, z]: number[]) => Object.assign(u, { x, z, y: 0, vx: 0, vy: 0, vz: 0 })
  test('ten independent hill players can contest the point, reclaim it and keep time on reconnect', () => {
    const { game, step, player } = simulation('port', 'hill')
    const players = Array.from({ length: 10 }, (_, i) => player(i))
    expect(new Set(players.map((u) => u.team)).size).toBe(10)
    expect(new Set(players.map((u) => u.x + ',' + u.z)).size).toBe(10)
    const [a, b] = players
    warp(a, [0, -3])
    step(90)
    expect(a.hill).toBeCloseTo(3)
    warp(b, [0, -3])
    step(30)
    expect(snapshot(game).owner).toBe(-2)
    expect(a.hill).toBeCloseTo(3)
    game.leave(a.id)
    step(30)
    expect(b.hill).toBeCloseTo(1)
    const again = player(0)
    expect(again.hill).toBeCloseTo(3)
    expect(snapshot(game).score[again.team]).toBeCloseTo(3)
    expect(snapshot(game).a.filter((u) => u.team === again.team)).toHaveLength(1)
    step(900)
    expect(snapshot(game).zone).toBe(1)
    warp(again, [31, 8])
    again.hill = 44.99
    step(2)
    expect(snapshot(game).over?.winner).toBe(again.team)
  })
  test('flags require own flag home, drop on leave and death, and return by touch or timeout', () => {
    const { game, step, player } = simulation('rail', 'ctf')
    const a = player(0),
      b = player(1)
    const [blue, red] = snapshot(game).flags
    warp(a, bases[1])
    warp(b, bases[0])
    step(2)
    expect(red.carrier).toBe(a.id)
    expect(blue.carrier).toBe(b.id)
    warp(b, [40, 3])
    warp(a, bases[0])
    step(2)
    expect(snapshot(game).score).toEqual([0, 0])
    game.leave(b.id)
    expect(blue.droppedUntil).toBeGreaterThan(0)
    step(460)
    expect(snapshot(game).score).toEqual([1, 0])
    expect(blue).toEqual(homeFlag(0))
    expect(red).toEqual(homeFlag(1))
    const second = player(1)
    warp(a, bases[1])
    step(2)
    warp(a, [0, 10])
    step(1)
    a.respawn = 2
    step(2)
    expect(red.droppedUntil).toBeGreaterThan(0)
    warp(second, [0, 10])
    step(2)
    expect(red).toEqual(homeFlag(1))
    step(64)
    for (let i = 0; i < 2; i++) {
      warp(a, bases[1])
      step(2)
      warp(a, bases[0])
      step(2)
    }
    expect(snapshot(game).over?.winner).toBe(0)
    expect(a.flags).toBe(3)
    expect(snapshot(game).score).toEqual([3, 0])
  })
  test('team deathmatch counts eliminations and resolves a tied timer on the next kill', () => {
    const { game, step, player, finish } = simulation('port', 'team')
    const a = player(0),
      b = player(1)
    step(30 * 181)
    expect(snapshot(game).extra).toBe(true)
    a.next = a.kit = 2
    a.ammo = 9
    warp(a, [0, 8])
    warp(b, [0, -8])
    game.action(a.id, { type: 'input', keys: ['Mouse0', 'Mouse2'], aim: 0, up: 0 })
    step(3)
    expect(snapshot(game).score).toEqual([1, 0])
    expect(snapshot(game).over?.winner).toBe(0)
    step(230)
    expect(finish).toHaveBeenCalledOnce()
    expect(finish.mock.calls[0][0][0].points).toBe(1)
    expect(finish.mock.calls[0][0][0].detail).toMatch(/^Winner · /)
    expect(finish.mock.calls[0][0][1].detail).not.toMatch(/^Winner · /)
  })
  test.each(['ctf', 'hill', 'team', 'control'])('%s ties mark every final result as drawn', (mode) => {
    const { player, step, finish } = simulation('port', mode)
    player(0)
    player(1)
    step(30 * 218)
    expect(finish.mock.calls[0][0].map((s: { detail: string }) => s.detail.startsWith('Draw · '))).toEqual([
      true,
      true,
    ])
  })
  test.each(['ctf', 'team', 'hill'])('%s practice fills opponents and bots fight to a result', (exercise) => {
    expect(manifest.validate({ ...manifest.defaults, mode: exercise })).toBe(true)
    const { game, player, step, finish } = simulation('port', 'practice', exercise)
    player(0)
    let grabbed = false
    for (let i = 0; i < 220 && !finish.mock.calls.length; i++) {
      step(30)
      if (snapshot(game).flags.some((f) => f.carrier)) grabbed = true
    }
    const s = snapshot(game)
    expect(s.a).toHaveLength(8)
    expect(s.objective).toBe(exercise)
    expect(s.a.reduce((sum, u) => sum + u.kills, 0)).toBeGreaterThan(1)
    if (exercise === 'ctf') expect(grabbed).toBe(true)
    expect(Math.max(...s.score)).toBeGreaterThan(0)
    expect(finish).toHaveBeenCalledOnce()
  })
})

describe.each(['port', 'rail'])('Distrito · %s', (arena) => {
  test('los diez puestos de salida quedan libres y ambos equipos miran al objetivo', () => {
    const { player, step } = simulation(arena)
    const all = Array.from({ length: 10 }, (_, i) => player(i))
    step(3)
    const seats = new Set<string>()
    for (const u of all) {
      expect(canStep(u.x, u.z, layout(arena === 'rail'))).toBe(true)
      seats.add(u.x + '/' + u.z)
      expect(Math.sign(Math.cos(u.aim))).toBe(Math.sign(u.z))
    }
    expect(seats.size).toBe(10)
    for (const u of all.slice(0, 2)) {
      expect(u.x).toBe(0)
      for (let z = 19; z >= 3; z--)
        expect(canStep(u.x, z * Math.sign(u.z), layout(arena === 'rail'))).toBe(true)
    }
  })
  test('las señales de impacto y baja solo llegan al tirador y la de daño al objetivo', () => {
    const { game, player, step } = simulation(arena)
    const shooter = player(0),
      target = player(1)
    step(64)
    game.action(shooter.id, { type: 'input', keys: ['Mouse0'], aim: 0, up: 0 })
    step(12)
    expect(target.hp).toBe(0)
    expect(shooter.kills).toBe(1)
    const mine = game.view(shooter.id) as { confirmed?: Mark; elimination?: Mark; incoming?: object }
    const theirs = game.view(target.id) as typeof mine
    expect(mine.confirmed?.target).toBe(target.id)
    expect(mine.elimination?.target).toBe(target.id)
    expect(mine.incoming).toBeUndefined()
    expect(theirs.incoming).toBeDefined()
    expect(theirs.confirmed).toBeUndefined()
    step(99)
    expect(target.hp).toBe(100)
  })
})

describe('Uplink traversal and demolition', () => {
  test('a slide jump stays below the skylight but a drop from above shatters it', () => {
    const { game, step, player } = simulation('port')
    const u = player(0)
    game.action(u.id, { type: 'input', keys: ['ShiftLeft'], x: 0, y: 1 })
    step(10)
    expect(u.move).toBeGreaterThan(7)
    expect(u.move).toBeLessThan(8)
    game.action(u.id, { type: 'input', keys: ['ControlLeft'], y: 1 })
    step(2)
    expect(u.slide).toBeGreaterThan(0)
    expect(u.move).toBeGreaterThan(11)
    expect(u.move).toBeLessThan(13.2)
    Object.assign(u, { x: 31, z: 8, vx: 0, vz: 0, slide: -1, grounded: true })
    game.action(u.id, { type: 'input', keys: ['Space'] })
    step(10)
    expect(u.y).toBeCloseTo(1.335, 2)
    expect((game.view('0') as { broken: number }).broken).toBe(0)
    step(12)
    expect(u.grounded).toBe(true)
    Object.assign(u, { y: 8, grounded: false })
    step(18)
    expect((game.view('0') as { broken: number }).broken).toBeGreaterThan(0)
    step(48)
    expect(u.grounded).toBe(true)
  })
  test('a sticky bomb breaches the facade and the recharge prevents duplicate throws', () => {
    const { game, step, player } = simulation('rail')
    const u = player(0)
    Object.assign(u, { x: 26, z: 20, aim: 0 })
    game.action(u.id, { type: 'bomb' })
    game.action(u.id, { type: 'bomb' })
    const view = () => game.view(u.id) as { bombs: unknown[]; broken: number }
    expect(view().bombs.length).toBe(1)
    step(50)
    expect(view().broken).toBeGreaterThan(2)
    expect(view().bombs.length).toBe(0)
  })
  test.each([
    [0, 0.2, 0.45],
    [3, 1.4, 2.1],
  ])('a blast directly beneath kit %i gives bounded lift', (kit, min, max) => {
    const { game, player, step } = simulation('port')
    const u = player(0)
    game.action(u.id, { type: 'kit', n: kit })
    u.up = -Math.PI / 2
    game.action(u.id, { type: 'bomb' })
    let height = 0
    for (let i = 0; i < 78; i++) {
      step(1)
      height = Math.max(height, u.y)
    }
    expect(height).toBeGreaterThan(min)
    expect(height).toBeLessThan(max)
    expect(u.grounded).toBe(true)
  })
  test('legacy grapple input cannot move a player', () => {
    const { game, step, player } = simulation('port')
    const u = player(0)
    game.action(u.id, { type: 'input', keys: ['KeyE', 'Mouse1'], up: 0.14 })
    step(8)
    expect(u.y).toBe(0)
    expect(u.move).toBe(0)
  })
  test('contested upload freezes. A completed link transfers play to the eastern tower', () => {
    const { game, step, player } = simulation('port')
    const a = player(0),
      b = player(1)
    Object.assign(a, { x: 0, z: -4 })
    Object.assign(b, { x: 0, z: -4 })
    step(90)
    expect((game.view('0') as { signal: number }).signal).toBe(0)
    b.x = 11
    step(216)
    const view = game.view('0') as { captures: number[]; zone: number; score: number[] }
    expect(view.zone).toBe(1)
    expect(view.captures[0]).toBe(1)
    expect(view.score[0]).toBeGreaterThan(16)
  })
})

test('a careful aimed shot misses when the trajectory is outside the target', () => {
  const { game, step, player } = simulation('port')
  const u = player(0),
    target = player(1)
  step(64)
  game.action(u.id, { type: 'input', keys: ['Mouse2', 'Mouse0'], aim: 0.018, up: 0 })
  step(1)
  expect(u.ads).toBe(true)
  expect(u.ammo).toBe(23)
  expect(target.hp).toBe(100)
})
test('jump tap is buffered immediately before landing', () => {
  const { game, player, step } = simulation('port')
  const u = player(0)
  Object.assign(u, { y: 0.24, vy: -5, grounded: false })
  game.action(u.id, { type: 'tap', key: 'Space' })
  step(3)
  expect(u.vy).toBeGreaterThan(6)
  expect(u.vy).toBeLessThan(8.6)
})

test('marksman headshot confers one private kill confirmation and counted streak', () => {
  const { game, player, step } = simulation('port')
  const u = player(0),
    v = player(1)
  game.action(u.id, { type: 'kit', n: 2 })
  step(64)
  game.action(u.id, { type: 'tap', key: 'Mouse0' })
  step(1)
  const view = (id: string) =>
    game.view(id) as { elimination?: { head: boolean; damage: number; target: string } }
  expect(view(u.id).elimination).toMatchObject({ head: true, damage: 100, target: v.id })
  expect(view(v.id).elimination).toBeUndefined()
  expect(u.streak).toBe(1)
  step(140)
  game.action(u.id, { type: 'tap', key: 'Mouse0' })
  step(1)
  expect(u.streak).toBe(2)
})

test('incoming hit bearing is relative to the damage source and private to the victim', () => {
  const { game, player, step } = simulation('port')
  const u = player(0),
    v = player(1)
  step(64)
  game.action(u.id, { type: 'tap', key: 'Mouse0' })
  step(1)
  const bearing = (id: string) => (game.view(id) as { incoming?: { angle: number } }).incoming?.angle
  expect(bearing(v.id)).toBeCloseTo(Math.PI)
  expect(bearing(u.id)).toBeUndefined()
})

test.each([
  [0, 22],
  [1, 0],
  [2, 69],
  [3, 0],
])('kit %i respects a panel between the shooter and the target on the server', (kit, damage) => {
  const { game, player, step } = simulation('port')
  const a = player(0),
    b = player(1)
  game.action(a.id, { type: 'kit', n: kit })
  Object.assign(a, { x: 25.3, z: 8.4 })
  Object.assign(b, { x: 25.3, z: 2.4 })
  step(65)
  game.action(a.id, { type: 'input', keys: ['Mouse0', 'Mouse2'], aim: 0, up: 0 })
  step(1)
  const mark = (game.view(a.id) as { confirmed?: Mark }).confirmed
  if (kit === 1) {
    // Pellets in one burst can break a panel and hit through the new gap.
    expect(a.walls).toBeGreaterThan(0)
    expect(mark?.through).not.toBe(true)
  } else if (damage) {
    expect(b.hp).toBe(100 - damage)
    expect(mark).toMatchObject({ through: true, damage, distance: 6, head: true })
  } else {
    expect(b.hp).toBe(100)
    expect(mark).toBeUndefined()
  }
})

test('a target in front of cover is hit at full strength and the panel remains untouched', () => {
  const { game, player, step } = simulation('port')
  const a = player(0),
    b = player(1)
  game.action(a.id, { type: 'kit', n: 2 })
  Object.assign(a, { x: 25.3, z: 8.4 })
  Object.assign(b, { x: 25.3, z: 6.4 })
  step(65)
  game.action(a.id, { type: 'input', keys: ['Mouse0', 'Mouse2'], aim: 0, up: 0 })
  step(1)
  expect(game.view(a.id)).toMatchObject({ confirmed: { through: false, damage: 100 }, broken: 0 })
  expect(game.view(b.id)).toMatchObject({ fatal: { by: a.id, with: 'kit2' } })
  expect((game.view(a.id) as { fatal?: unknown }).fatal).toBeUndefined()
  step(80)
  expect((game.view(b.id) as { fatal?: unknown }).fatal).toBeUndefined()
})

test.each([false, true])('buildings stand on their own and fall without support (rail %s)', (rail) => {
  const field = new Field(rail),
    frame = new Structure(field)
  for (let i = 0; i < 8; i++) expect(frame.unstable(i)).toEqual([])
  for (const b of field.blocks)
    if (b.building === 0 && b.level === 0 && (b.kind === 'column' || b.kind === 'panel') && b.x > 28)
      field.remove(b.i)
  const loose = frame.unstable(0)
  expect(loose.filter((b) => b.kind === 'deck').length).toBeGreaterThan(4)
  const copy = new Field(rail)
  expect(copy.decode(field.encode()).length).toBe(field.broken)
  expect(copy.encode()).toBe(field.encode())
})

test('a wall charge brings part of a floor down on the synchronised map', () => {
  const { game, player, step } = simulation('port')
  const u = player(0)
  game.action(u.id, { type: 'kit', n: 1 })
  Object.assign(u, { x: 25, z: 21, aim: -0.1, up: 0 })
  const before = (game.view('0') as { ruin: string }).ruin
  game.action(u.id, { type: 'bomb' })
  step(110)
  const view = game.view('0') as { broken: number; ruin: string }
  expect(view.broken).toBeGreaterThan(20)
  expect(view.ruin).not.toBe(before)
})

test('walking resumes immediately when the browser reloads a live seat', () => {
  const { game, player, step } = simulation('port')
  const u = player(0)
  game.action(u.id, { type: 'move', key: pack(475, idle(u)) })
  step(1)
  const fresh = new Predictor<Unit, Input>(() => {})
  fresh.confirm(u, u.ack)
  const go = { ...idle(u), y: 1, aim: 0 }
  for (let i = 0; i < 6; i++) {
    const { seq } = fresh.push(go)
    game.action(u.id, { type: 'move', key: pack(seq, go) })
    step(1)
    fresh.confirm(u, u.ack)
  }
  expect(u.ack).toBe(481)
  expect(u.vz).toBeLessThan(-3)
})

test('sequenced moves drive the operator, reject replays and cannot outrun the clock', () => {
  const { game, player, step } = simulation('port')
  const u = player(0),
    go = { x: 0, y: 1, aim: Math.PI / 2, up: 0, bits: bit.sprint, t: 0 }
  Object.assign(u, { x: -20, z: 26.5 })
  for (let i = 1; i <= 60; i++) game.action(u.id, { type: 'move', key: pack(i, go) })
  step(10)
  expect(u.ack).toBeGreaterThan(0)
  expect(u.x).toBeLessThan(-14)
  const at = u.ack
  game.action(u.id, { type: 'move', key: pack(3, go) })
  for (const key of ['', 'x', '1|2', '999999999|1|1|1|1|1|1', '61|NaN|0|0|0|0|0', '61|1e9|1e9|1e15|1|1|1'])
    game.action(u.id, { type: 'move', key })
  for (const data of [
    null,
    [],
    { type: 'kit', n: 99 },
    { type: 'kit', n: NaN },
    { type: 'bots', n: 2 },
    { type: 'tap', key: 'Tab' },
  ])
    game.action(u.id, data)
  step(60)
  expect(u.ack).toBeGreaterThanOrEqual(at)
  expect(Number.isFinite(u.x + u.y + u.z)).toBe(true)
})

test('late join balances teams and a reconnect keeps the record', () => {
  const { game, player, step } = simulation('port')
  player(0)
  player(1)
  const c = player(2)
  c.kills = 4
  game.leave('2')
  step(5)
  expect((game.view('0') as { a: Unit[] }).a.length).toBe(2)
  expect(player(2).kills).toBe(4)
  game.leave('0')
  expect(player(5).team).toBe(0)
})

test.each(['port', 'rail'])('bots fight a full practice match to its end on %s', (arena) => {
  const { game, finish, player } = simulation(arena, 'practice')
  player(0)
  const start = performance.now()
  let ticks = 0
  while (!finish.mock.calls.length && ticks < 60 * 230) {
    game.tick!(1 / 60)
    if (ticks++ % 120 === 0) JSON.stringify(game.view('0'))
  }
  const view = game.view('0') as { a: Unit[]; captures: number[]; broken: number; over: { honors: object[] } }
  expect(finish).toHaveBeenCalledTimes(1)
  expect(view.captures[0] + view.captures[1]).toBeGreaterThan(1)
  expect(view.a.reduce((n, u) => n + u.kills, 0)).toBeGreaterThan(8)
  expect(view.over.honors.length).toBeGreaterThan(1)
  expect((performance.now() - start) / ticks).toBeLessThan(2)
})

test.each(['core', 'team'])('friends replace bots and free up seats again in %s', (mode) => {
  const { game, player, step } = simulation('port', mode, mode, '10')
  const all = () => (game.view('0') as { a: Unit[] }).a
  player(0)
  expect(all().filter((q) => q.bot)).toHaveLength(9)
  for (let i = 1; i < 10; i++) player(i)
  expect(all()).toHaveLength(10)
  expect(all().every((q) => !q.bot)).toBe(true)
  if (mode === 'team') expect(all().filter((q) => q.team === 1)).toHaveLength(5)
  game.leave('3')
  expect(all().filter((q) => q.bot)).toHaveLength(1)
  step(15)
  player(3)
  expect(all().every((q) => !q.bot)).toBe(true)
  expect(all()).toHaveLength(10)
})
