import { describe, test, expect, vi } from 'vitest'
import {
  K,
  FRAME,
  eye,
  v,
  mapData,
  len,
  sub,
  unit,
  surface,
  spawnPose,
  move,
  LIMIT,
  course,
  through,
  add,
} from './shared'
import { Match, medals } from './server'
import type { GameContext } from '../../packages/game-sdk'
import type { Arena } from './shared'

function room(count = 2, arena: Arena = 'patio', mode = 'ffa') {
  let now = 2000,
    seq = 0
  const finish = vi.fn(),
    emit = vi.fn()
  const ctx = {
    now: () => now,
    options: { mode, arena, duration: 2 },
    emit,
    finish,
  } as unknown as GameContext
  const m = new Match(ctx)
  for (let i = 0; i < count; i++) {
    const id = 'p' + i
    m.join({ id, handle: id, avatar: i, name: id })
  }
  const players = [...m.actors.values()].filter((a) => !a.bot)
  if (count <= 3)
    players.forEach((a, i) => {
      Object.assign(a, spawnPose(v(i > 1 ? 2 : 0, 0, i === 1 ? -4 : 4)))
      a.pitch = 0
    })
  function wait(ms: number) {
    for (let i = 0; i < Math.ceil(ms / 1000 / FRAME); i++) {
      now += FRAME * 1000
      m.tick(FRAME)
    }
  }
  function perform(keys: number, pitch = 0, yaw = 0, index = 0, rtt = 0) {
    const actor = players[index]
    const input = { keys, seq: ++seq, life: actor.life, pitch, yaw, time: now - rtt * 0.5 }
    m.action(actor.id, input)
    wait(30)
    return input
  }
  const a = players[0],
    b = players[1]
  function cycle(i = 0) {
    wait(410)
    perform(K.cock, 0, 0, i)
    wait(630)
  }
  function shot(pitch: number) {
    const from = a.ammo
    perform(K.shot, pitch)
    return from + ' → ' + a.ammo
  }
  function four() {
    const trace = []
    for (let i = 0; i < 4; i++) {
      trace.push(shot(0.8))
      cycle()
    }
    expect(trace).toEqual(['5 → 4', '4 → 3', '3 → 2', '2 → 1'])
  }
  return { m, a, b, players, wait, perform, shot, cycle, four, finish }
}
describe('Resolución de impactos', () => {
  test('5 → 4 → 3 → 2 → 1 → 0, intento en recarga 0 → 0, automática 0 → 5', () => {
    const { a, four, shot, wait } = room()
    four()
    expect(shot(0.8)).toBe('1 → 0')
    expect(a.reloadAt).toBeGreaterThan(0)
    wait(600)
    expect(shot(0)).toBe('0 → 0')
    wait(1300)
    expect(a.ammo).toBe(5)
  })
  test('cuatro fallos, quinta a la cabeza 1 → 5 y se mantiene rearme', () => {
    const { a, b, four, shot, wait } = room()
    four()
    expect(shot(0)).toBe('1 → 5')
    expect([b.hp, a.kills, a.reloadAt, a.needsBolt]).toEqual([0, 1, 0, true])
    wait(430)
    expect(shot(0)).toBe('5 → 5')
    expect(a.needsBolt).toBe(false)
  })
  test('cuerpo 5 → 4 y cuerpo 4 → 5', () => {
    const { b, shot, cycle } = room()
    expect(shot(-0.1)).toBe('5 → 4')
    expect(b.hp).toBe(50)
    cycle()
    expect(shot(-0.1)).toBe('4 → 5')
    expect(b.hp).toBe(0)
  })
  test('tres bajas 5 → 5 consecutivas con blancos que reaparecen', () => {
    const { a, b, shot, cycle, wait } = room()
    for (let i = 0; i < 3; i++) {
      expect(shot(0)).toBe('5 → 5')
      cycle()
      wait(1300)
      b.p = v(0, 0, -4)
      wait(210)
    }
    expect([a.streak, a.kills, b.deaths, a.chain]).toEqual([3, 3, 3, 3])
    wait(1500)
    shot(0)
    expect([a.streak, a.chain]).toEqual([4, 1])
  })
  test('blanco en vuelo entre dos muestras de red y repetición con la misma pose', () => {
    const { m, b, shot, wait } = room()
    b.p.x = -0.2
    wait(30)
    b.p.x = 0.4666667
    wait(87)
    // The shot rewinds 90 ms to 30% of the interval between the two poses.
    // Using the next sample alone would miss this moving target entirely.
    expect(shot(0)).toBe('5 → 5')
    expect(m.view().replay!.frames.at(-1)!.b.x).toBeCloseTo(0, 3)
  })
  test('recarga manual ignora disparo 4 → 4', () => {
    const { shot, wait, perform, a } = room()
    shot(0.7)
    wait(380)
    perform(K.reload)
    wait(180)
    expect(shot(0)).toBe('4 → 4')
    wait(1900)
    expect(a.ammo).toBe(5)
  })
  test('cambio de arma 4 → 4, fallo de pistola 4 → 3', () => {
    const { shot, perform, cycle, wait, a } = room()
    shot(0.7)
    cycle()
    perform(K.change)
    wait(300)
    expect(a.gun).toBe(1)
    expect(shot(0.7)).toBe('4 → 3')
  })
  test('dos personas, misma víctima, 5 → 5 y 5 → 4', () => {
    const { m, a, b, players, wait } = room(3)
    for (const actor of [a, players[2]]) {
      m.action(actor.id, {
        keys: K.shot,
        pitch: 0,
        yaw: Math.atan2(actor.p.x, 8),
        seq: 1,
        life: 1,
        time: 2000,
      })
    }
    wait(30)
    expect([a.ammo, players[2].ammo, b.deaths, a.kills + players[2].kills]).toEqual([5, 4, 1, 1])
  })
  test('repetido, obsoleto o de otra vida 4 → 4', () => {
    const { perform, cycle, m, a, wait } = room()
    const input = perform(K.shot, 0.8)
    cycle()
    for (const packet of [
      input,
      { ...input, seq: 7, life: 0 },
      { ...input, seq: 8, time: 1 },
      { ...input, seq: 9, pitch: 2 },
    ])
      m.action(a.id, packet)
    wait(30)
    expect(a.ammo).toBe(4)
  })
  test('equipo aliado no pierde vida 5 → 4', () => {
    const { a, b, shot } = room(2, 'patio', 'teams')
    b.team = a.team
    expect(shot(0)).toBe('5 → 4')
    expect(b.hp).toBe(100)
  })
  test('muro bloquea un disparo frontal 5 → 4', () => {
    const { a, b, shot } = room()
    a.p = v(10, 0, -6)
    b.p = v(10, 0, -19)
    expect(shot(0)).toBe('5 → 4')
    expect(b.hp).toBe(100)
  })
  test('la repetición y el marcador provienen de un único cierre', () => {
    const { m, wait, shot, finish } = room()
    shot(0)
    expect(m.view().replay?.target).toBe('p1')
    wait(119990)
    expect(finish).not.toHaveBeenCalled()
    wait(4800)
    expect(finish).toHaveBeenCalledTimes(1)
    m.dispose()
    expect(m.view().actors).toHaveLength(0)
  })
})
describe('Manual fire and optional aim assist', () => {
  test('corrects a close scoped miss toward the torso and leaves manual aim in control', () => {
    for (const manual of [true, false]) {
      const { a, b, m, perform } = room()
      perform(K.aim | K.shot | (manual ? K.manual : 0), -0.075, -0.085)
      expect(b.hp).toBe(manual ? 100 : 50)
      expect(a.yaw).toBeCloseTo(-0.085)
      expect(a.ammo).toBe(4)
      expect(!!m.view().events[0].assisted).toBe(!manual)
    }
  })
  test('allows a miss near the edge of the cone and refuses to correct through a wall', () => {
    const { b, m, perform, cycle } = room()
    perform(K.shot, -0.075, 0.198)
    expect(b.hp).toBe(100)
    cycle()
    m.map.solids.push({ kind: 'tower', x: 0, y: 1, z: 0, w: 2, h: 2, d: 1, paint: 0 })
    perform(K.shot, -0.075, -0.085)
    expect(b.hp).toBe(100)
    expect(m.view().events.at(-1)?.assisted).toBeUndefined()
  })
})
describe('Balanceo y rutas', () => {
  test.each([30, 80, 150])('impacto y balanceo con sello de entrada a %i ms RTT', (rtt) => {
    const { a, b, perform } = room()
    perform(K.fwd | K.shot, 0, 0, 0, rtt)
    expect(b.hp).toBe(0)
    for (let j = 0; j < 16; j++) perform(K.rope | K.right, 0.644, -0.278, 0, rtt)
    expect(a.anchor).toBeTruthy()
    expect(a.airtime).toBeGreaterThan(0.25)
    perform(0)
    expect(a.release).toBeLessThan(0.1)
    expect(medals(a, 10, true).trick).toContain('Catapult')
  })
  test.each(['patio', 'puentes'] as const)('límite de velocidad, apoyos y cobertura en %s', (arena) => {
    const map = mapData(arena)
    for (const p of map.spawn) {
      const a = spawnPose(p)
      const uncovered = map.spawn.filter((s) => {
        const delta = sub(s, p)
        return len(delta) > 0 && surface(map, eye(a), unit(delta)) >= len(delta)
      })
      expect(uncovered.length).toBeLessThan(map.spawn.length - 1)
      move(map, a, { life: 1, seq: 1, time: 0, yaw: a.yaw, pitch: 0, keys: 0 })
      expect(a.p.y).toBeCloseTo(6)
      for (let i = 0; i < 180; i++) {
        move(map, a, {
          life: 1,
          seq: i + 2,
          time: i * 33,
          yaw: Math.sin(i * 0.11),
          pitch: 0.3,
          keys: K.fwd | (i % 36 < 30 ? K.rope : 0),
        })
        expect(len(a.vel)).toBeLessThanOrEqual(LIMIT.max + 0.001)
      }
    }
  })
})

describe('Rutas y aislamiento', () => {
  test.each(['patio', 'puentes'] as const)('tres salidas con cuerda desde terraza sur en %s', (arena) => {
    const data = mapData(arena)
    const routes = [
      { yaw: 0.785, pitch: 0.884, key: K.right },
      { yaw: -0.785, pitch: 0.408, key: K.left },
      { yaw: 0.53, pitch: 0.31, key: K.fwd },
    ]
    for (const [i, route] of routes.entries()) {
      const a = spawnPose(data.spawn[0])
      for (let j = 0; j < 10; j++) {
        move(data, a, { ...route, life: 1, seq: j + 1, time: j * 33, keys: route.key | K.rope })
      }
      expect(a.anchor, 'ruta ' + i).toBeTruthy()
      expect(a.p.y).toBeGreaterThan(6)
      move(data, a, { life: 1, seq: 11, yaw: 0, pitch: 0, time: 340, keys: 0 })
      expect(a.anchor).toBeNull()
      expect(medals(a, 12, false).trick).toContain('Catapult')
      const prior = a.spin
      move(data, a, { life: 1, seq: 12, yaw: 300, pitch: 0, time: 374, keys: 0 })
      expect(a.spin - prior).toBeLessThanOrEqual(LIMIT.turn * FRAME + 0.001)
    }
  })
  test('dos instancias de ocho jugadores no cruzan entradas', () => {
    const one = room(8, 'puentes', 'teams'),
      two = room(8, 'patio', 'teams')
    expect(one.m.view().actors.filter((a) => a.team === 1)).toHaveLength(4)
    for (let i = 0; i < 8; i++) one.perform(K.shot, 1.4, 0, i)
    expect(two.m.view().actors.every((actor) => actor.ammo === 5 && actor.hp === 100)).toBe(true)
    expect(one.m.view().actors.every((actor) => actor.ammo === 4)).toBe(true)
  })
  test('el escape de una vida invalida el reintento del disparo anterior', () => {
    const { a, b, m, shot, wait } = room()
    shot(0)
    wait(2500)
    expect(b.life).toBe(2)
    m.action(b.id, { keys: K.shot, seq: 5, life: 1, pitch: 0, yaw: 0, time: 4500 })
    wait(30)
    expect([b.ammo, b.seq, a.kills]).toEqual([5, 0, 1])
  })
})

// Synthetic transport exercises both directions. Each queue preserves WebSocket order.
describe('Tránsito con variación de ±8 ms', () => {
  test.each([30, 80, 150])('convergencia tras disparo y cuerda a %i ms RTT', (rtt) => {
    let time = 1000
    let index = 0
    const events: Array<{ at: number; fn: () => void }> = []
    let lastServer = 0,
      lastClient = 0
    const schedule = (client: boolean, fn: () => void) => {
      const delay = rtt * 0.5 + Math.sin(index++ * 1.732) * 8
      const at = Math.max(time + delay, client ? lastClient : lastServer)
      if (client) lastClient = at
      else lastServer = at
      events.push({ at, fn })
    }
    let confirmed = 0,
      sawHook = false
    const m = new Match({
      options: { arena: 'patio', mode: 'ffa', duration: 2 },
      now: () => time,
      emit: (e: { type: string; snapshot?: import('./shared').Snapshot }) => {
        if (!e.snapshot) return
        const a = structuredClone(e.snapshot.actors[0])
        schedule(true, () => {
          confirmed = a.seq
          if (a.anchor) sawHook = true
        })
      },
    } as unknown as GameContext)
    for (const id of ['a', 'b']) m.join({ id, name: id, handle: id, avatar: 0 })
    const a = m.actors.get('a')!,
      b = m.actors.get('b')!
    a.p = v(0, 0, 4)
    b.p = v(0, 0, -4)
    for (let i = 0; i < 120; i++) {
      if (i % 2 === 0 && i < 72) {
        const seq = 1 + i / 2
        const keys = seq === 1 ? K.shot | K.fwd : seq < 14 ? K.rope | K.right : 0
        const input = { seq, keys, time, life: 1, pitch: seq === 1 ? 0 : 0.644, yaw: seq === 1 ? 0 : -0.278 }
        schedule(false, () => m.action('a', input))
      }
      time += 1000 / 60
      while (events.length && events[0].at <= time) events.shift()!.fn()
      m.tick(1 / 60)
    }
    expect(a.kills).toBe(1)
    expect(sawHook).toBe(true)
    expect(a.anchor).toBeNull()
    expect(confirmed).toBe(36)
    expect(a.seq).toBe(confirmed)
    m.dispose()
  })
})

describe('Vuelo de dos cables', () => {
  test.each(['patio', 'puentes'] as const)(
    'dos puntos, turbina, suelta independiente y recuperación · %s',
    (arena) => {
      const { a, perform, m } = room(2, arena)
      Object.assign(a, spawnPose(m.map.spawn[0]))
      const both = K.rope | K.second
      for (let i = 0; i < 3; i++) perform(K.rope, 0.884, 0.785)
      for (let i = 0; i < 3; i++) perform(both, 0.41, -0.785)
      expect(a.anchor).toBeTruthy()
      expect(a.anchor2).toBeTruthy()
      expect(len(sub(a.anchor!, a.anchor2!))).toBeGreaterThan(8)
      expect(a.charge).toBe(1)
      for (let i = 0; i < 4; i++) perform(both | K.thrust, -0.1, -0.26)
      expect(a.boosting).toBe(true)
      expect(a.charge).toBeLessThan(0.9)
      perform(K.second | K.thrust)
      expect(a.anchor).toBeNull()
      expect(a.anchor2).toBeTruthy()
      perform(0)
      expect(a.release).toBeLessThan(0.05)
      for (let i = 0; i < 15; i++) {
        perform(K.thrust)
        expect(len(a.vel)).toBeLessThanOrEqual(LIMIT.max + 1e-6)
      }
      const charge = a.charge
      for (let i = 0; i < 28; i++) perform(0)
      expect(a.charge).toBeGreaterThan(charge)
    },
  )
  test('derrape, pared, salto lateral y toldo', () => {
    const { a, perform } = room()
    for (let i = 0; i < 10; i++) perform(K.fwd)
    const speed = len(a.vel)
    perform(K.slide | K.fwd | K.thrust)
    expect(a.sliding && !a.boosting).toBe(true)
    expect(len(a.vel)).toBeGreaterThan(speed)
    Object.assign(a, spawnPose(v(0.14, 0.5, 16.2)), { vel: v(3, 0, -9), grounded: false, floorTime: 0.4 })
    perform(K.right | K.fwd)
    expect(a.run).toBe(1)
    perform(K.right | K.fwd | K.jump)
    expect(a.vel.y).toBeGreaterThan(9)
    expect(a.vel.x).toBeLessThan(-9)
    Object.assign(a, spawnPose(v(10, 4.05, 18)), { vel: v(0, -4, 0), grounded: false })
    perform(0)
    expect(a.pad).toBeLessThan(FRAME)
    expect(a.vel.y).toBeGreaterThan(21)
  })
  test('el circuito acepta cruces completos en ambos sentidos y descarta vuelos por fuera', () => {
    course.forEach(({ p, normal }, i) => {
      const before = add(p, normal, -2),
        after = add(p, normal, 2)
      expect(through(i, before, after)).toBe(true)
      expect(through(i, after, before)).toBe(true)
      expect(through(i, add(before, v(0, 7)), add(after, v(0, 7)))).toBe(false)
      expect(through(i, after, add(after, normal))).toBe(false)
    })
  })
  test('el servidor valida el circuito, conserva la marca al terminar y permite reintentos', () => {
    const { a, perform } = room(1, 'patio', 'practice')
    perform(K.race)
    const start = a.trial!.start
    for (let i = 0; i < 27; i++) perform(K.fwd | K.thrust | K.jump, 0.14)
    expect(a.trial!.gate).toBe(1)
    for (const { p, normal } of course.slice(1)) {
      a.p = add(add(p, v(0, -1.62)), normal, -0.03)
      a.vel = add(v(), normal, 12)
      a.grounded = false
      perform(0)
    }
    expect(a.trial!.gate).toBe(course.length)
    const finish = a.trial!.finish
    expect(finish).toBeGreaterThan(start)
    perform(0)
    expect(a.trial!.finish).toBe(finish)
    perform(K.race)
    expect(a.trial!.gate).toBe(0)
    expect(a.trial!.start).toBeGreaterThan(start)
    perform(K.free)
    expect(a.trial).toBeUndefined()
  })
  test('no hay teletransporte de práctica en partidas competitivas', () => {
    const { a, perform } = room()
    perform(K.race)
    perform(K.free)
    expect(a.trial).toBeUndefined()
    expect(a.life).toBe(1)
    expect(a.p).toEqual(v(0, 0, 4))
  })
})

// Fixed steering traces from a physics search. They exercise the real input
// queue and checkpoint planes, without placing the pilot at any gate.
test.each(['patio', 'puentes', 'luna'] as const)(
  'vuelo completo con entradas de teclado y ratón · %s',
  (arena) => {
    const { a, perform } = room(1, arena, 'practice')
    const f = K.fwd,
      t = f | K.thrust,
      j = f | K.jump,
      h = f | K.rope,
      p = j | K.thrust
    const path = [
      [h | K.thrust, 0.4, 0],
      [f | K.dash, 0.13, 0],
      [f, 0, 0],
      [t, 0.13, 0],
      [t, 0.13, -0.55],
      [f, 0, 2.74],
      [p, 0.46, 0.11],
      ...(arena === 'patio'
        ? [
            [h | K.jump, 1.01, -1.6],
            [t, 0.13, -1.78],
            [f, 0, 1.42],
            [f, 0, -1.49],
            [h, 0.4, -3.33],
            [h, 0.4, -3.29],
            [h, 0.4, -3.4],
            [h, 0.4, -3.51],
            [p, 0.46, -3.06],
            [t, 1.25, -0.32],
            [f, 0, -0.26],
            [h, 0.4, 2.16],
            [h, 0.4, 2.59],
            [j, 0, 1.99],
            [h, 0.4, 3.17],
            [f, 0, 5.69],
            [h, 0.4, -3.45],
            [t, 0.13, 1.23],
            [h | K.thrust, 0.4, 1.15],
            [h, 0.4, 1.56],
            [f, 0, 1.17],
          ]
        : [
            [h, 0.4, -1.6],
            [h, 0.4, -1.84],
            [t, 0.13, -1.93],
            [f, 0, 1.45],
            ...(arena === 'puentes'
              ? [
                  [h, 0.4, -0.46],
                  [f, 0, -3.32],
                  [h, 0.4, -3.55],
                  [h, 0.4, 2.55],
                  [p, 0.46, 2.34],
                  [f, 0, 2.85],
                  [f, 0, 2.75],
                  [f, 0, 2.3],
                  [f, 0, 5.31],
                  [h, 0.4, 1.91],
                  [p, 0.46, 2.83],
                  [h, 0.4, 1.96],
                  [f, 0, 1.63],
                  [h, 0.4, 2.58],
                  [f, 0, 1.71],
                  [f, 0, 2.32],
                  [t, 1.25, 4.62],
                  [f, 0, 2.17],
                ]
              : [
                  [h, 0.4, 2.26],
                  [f, 0, -2.58],
                  [f, 0, 0.18],
                  [h, 0.4, -1.93],
                  [t, 1.25, -2.4],
                  [f, 0, -2.2],
                  [h, 0.4, 2.31],
                  [h, 0.4, 5.47],
                  [f, 0, 5.49],
                  [f, 0, 2.92],
                  [h, 0.4, -0.04],
                  [p, 0.46, 2.38],
                  [t, 1.25, 4.6],
                  [h, 0.4, 2.55],
                  [f, 0, 2.27],
                ]),
          ]),
    ]
    perform(K.race)
    for (const [keys, pitch, yaw, frames = 6] of path) {
      for (let frame = 0; frame < frames; frame++) perform(keys, pitch, yaw)
    }
    expect(a.trial?.gate).toBe(course.length)
    expect(a.trial!.finish).toBeGreaterThan(a.trial!.start)
    expect(a.deaths).toBe(0)
  },
)
