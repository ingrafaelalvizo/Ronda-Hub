import { expect, it } from 'vitest'
import type { GameContext, GameOptions, Score } from '../../packages/game-sdk'
import config from './manifest'
import flight from './server'
import { seatPos, type Walker, board, moveCabin } from './cabin'
import { empty } from '../common/net'
function depart(options: GameOptions = {}, count = 1, prior?: unknown, matchId = 'f') {
  const players = Array.from({ length: count }, (_, i) => ({
    id: 'p' + i,
    name: 'Crew ' + i,
    handle: 'user' + i,
    avatar: 0,
  }))
  const saves: unknown[] = []
  let result: Score[] = []
  const ctx: GameContext = {
    players: () => players,
    options: { ...config.defaults, ...options },
    ownerId: 'p0',
    matchId,
    now: () => 0,
    finish(data) {
      result = data
    },
    changed() {},
    emit() {},
    load: () => prior,
    save(v) {
      saves.push(structuredClone(v))
    },
    hasAudio: () => false,
    ownsAudio: () => false,
  }
  const api = flight(ctx)
  players.forEach((p) => api.join(p))
  const send = (data: unknown, i = 0) => api.action('p' + i, data)
  const tick = (seconds: number) => {
    for (let k = 0; k < seconds * 60 && !result.length; k++) api.tick!(1 / 60)
  }
  const s = api.view('p0') as any
  send({ type: 'key', key: 'KeyT' })
  return { s, send, tick, api, saves, players, result: () => result }
}
it.each(['clear', 'wind', 'cloud'])(
  'completes assisted %s island hops, rating and saving exactly once',
  (weather: string) => {
    const prior = { version: 2, records: [7, 3] }
    const { s, tick, saves, result } = depart({ weather }, 1, prior)
    tick(400)
    expect(s.landed).toBe(true)
    expect(s.quality).toBeGreaterThan(50)
    expect(s.report).toContain('“')
    expect(result()).toHaveLength(1)
    expect(saves).toEqual([{ version: 1, landings: 1, best: result()[0].points, legacy: prior }])
  },
)
it('offers an earned livery on the next route and keeps the original project', () => {
  const save = { version: 1, best: 132, landings: 2, legacy: { older: 33 } }
  const { s, send, tick, saves } = depart({ incident: 'none' }, 1, save)
  expect(s.paint).toBe(2)
  send({ type: 'paint', n: 3 })
  expect(s.paint).toBe(2)
  tick(1)
  send({ type: 'paint', n: 1 })
  expect(s.paint).toBe(2)
  tick(400)
  expect(saves).toEqual([expect.objectContaining({ landings: 3, legacy: save.legacy })])
})
it('validates distance and finishes exactly one shared service after staying near a call', () => {
  const { s, send, tick } = depart({}, 3)
  tick(22)
  const crew = s.a.slice(1) as Walker[]
  send({ type: 'service' }, 1)
  expect(crew[0].target).toBe(-1)
  tick(1)
  for (const q of crew) q.z = seatPos(s.call).z
  send({ type: 'service' }, 1)
  send({ type: 'service' }, 2)
  tick(2)
  expect(s.service).toBe(1)
  expect(crew[0].helped + crew[1].helped).toBe(1)
})
it('survives handover, leave and late rejoin with no authority leak', () => {
  const { s, tick, api, players, send } = depart({}, 2)
  tick(4)
  const third = { ...players[0], id: 'p2' }
  api.join(third)
  api.join(third)
  expect(s.a.length).toBe(3)
  send({ type: 'offer', id: third.id })
  send({ type: 'accept' }, 2)
  api.leave(third.id)
  api.join(third)
  expect(s.pilot).toBe('p0')
  send({ type: 'key', key: 'KeyT' }, 2)
  expect(s.power).toBe(1)
  for (const p of [
    null,
    {},
    ['ok'],
    { type: 'input', keys: ['KeyW', null], aim: Infinity },
    { type: 'ping', key: 'oops' },
    { type: 'cart' },
  ])
    send(p, 1)
  tick(1)
  expect(s.broadcast).toBe('')
  expect(s.a[1].cart).toBe(false)
  expect(Number.isFinite(s.a[1].x)).toBe(true)
  expect(JSON.stringify(s).length).toBeLessThan(20000)
})
it('requires power and a correct readback to earn tower clearance, then isolates a bird strike', () => {
  const { s, tick, send } = depart({ weather: 'clear', incident: 'radio' }, 2)
  tick(90)
  send({ type: 'code', key: s.code })
  expect(s.readback).toBe(false)
  tick(0.2)
  send({ type: 'reset' })
  tick(0.2)
  send({ type: 'code', key: s.code + ' wrong' })
  expect(s.readback).toBe(false)
  tick(0.2)
  send({ type: 'code', key: s.code })
  expect(s.readback).toBe(true)
  for (let n = 0; n < 90 && !s.fire; n++) tick(1)
  expect(s.fire).toBe(1)
  send({ type: 'foam' }, 1)
  expect(s.fire).toBe(1)
  send({ type: 'isolate' })
  tick(0.2)
  s.a[1].x = -1.1
  send({ type: 'foam' }, 1)
  expect(s.fire).toBe(0)
})
it('keeps free flight open until the captain requests arrival', () => {
  const { s, tick, send } = depart({ route: 'free', incident: 'sensor' })
  tick(180)
  expect(s.flight).toBe(false)
  send({ type: 'key', key: 'KeyH' })
  tick(500)
  expect(s.landed).toBe(true)
})
it('restores reserves when the captain cross-feeds and supports long routes', () => {
  const { s, tick, send } = depart({ route: 'regional', incident: 'fuel', weather: 'clear' }, 2)
  tick(257)
  expect(s.leak).toBe(true)
  send({ type: 'crossfeed' })
  expect(s.leak).toBe(false)
  tick(0.2)
  send({ type: 'alt' })
  tick(500)
  expect(s.landed).toBe(true)
  expect(s.fuel).toBeGreaterThan(0)
})
it('lets a cart ride the bank in the aisle but holds idle engineers at the panel', () => {
  const me = board('engineer', 2, true)
  const input = empty()
  for (let n = 0; n < 90; n++) moveCabin(me, input, 1 / 60, 0.64, 0.03)
  expect(me.x).toBe(-1.15)
  me.z = -13
  me.cart = true
  for (let n = 0; n < 24; n++) moveCabin(me, input, 1 / 60, 0.64)
  expect(me.x).toBeGreaterThan(-1.15)
  expect(me.x).toBeLessThan(-0.94)
})
it('picks up the trolley in the galley, secures each section, then serves without losing supplies', () => {
  const { s, send, tick } = depart({}, 2)
  const q = s.a[1]
  Object.assign(q, { x: -1.15, z: 16.45 })
  send({ type: 'cart' }, 1)
  expect(q.cart).toBe(true)
  for (let i = 0; i < 90 && !s.squall; i++) tick(1)
  expect(s.squall).toBeGreaterThan(0)
  for (const z of [16, 0, -11]) {
    q.z = z
    send({ type: 'belt' }, 1)
    tick(0.2)
  }
  expect(s.belts).toBe(7)
  q.z = seatPos(s.call).z
  q.x = 1.15
  send({ type: 'service' }, 1)
  expect(s.service).toBe(1)
  expect(q.carrying).toBe(true)
})
it('enables level assist and manual trim only on the captain’s flight deck', () => {
  const { s, send, tick } = depart({}, 2)
  send({ type: 'key', key: 'KeyR' }, 1)
  expect(s.assist).toBe(true)
  send({ type: 'key', key: 'KeyR' })
  expect(s.stabilise).toBe(true)
  for (let i = 0; i < 100; i++) send({ type: 'key', key: 'BracketRight' })
  expect(s.trim).toBe(0.08)
  tick(2)
  send({ type: 'view', key: 'cabin' })
  expect(s.assist).toBe(true)
  expect(s.trim).toBe(0)
})
it.each(['lagoon', 'alpine', 'harbor'])(
  'flies to %s through storm cells and handles icing',
  (destination) => {
    const { s, send, tick } = depart({ destination, time: 'dusk', weather: 'storm', incident: 'none' })
    expect(s.destination).toBe(destination)
    expect(s.time).toBe('dusk')
    for (let i = 0; i < 126 && s.ice < 10; i++) tick(1)
    expect(s.ice).toBeGreaterThanOrEqual(10)
    expect(s.rain).toBeGreaterThan(0.4)
    send({ type: 'key', key: 'KeyI' })
    tick(3)
    expect(s.ice).toBe(0)
    tick(395)
    expect(s.landed).toBe(true)
  },
)
it('allows the captain to tune handling and throttle from the instrument panel', () => {
  const { s, send, tick } = depart({ incident: 'none' }, 2)
  tick(0.2)
  send({ type: 'handling', n: 62 }, 1)
  expect(s.stick).toBe(1)
  send({ type: 'handling', n: 62 })
  send({ type: 'throttle', n: 57 })
  expect(s.stick).toBe(0.62)
  expect(s.power).toBe(0.57)
  send({ type: 'key', key: 'invert' })
  expect(s.invert).toBe(true)
})
it('draws a forecast and private incident plan when a new random flight starts', () => {
  expect(config.defaults).toMatchObject({ weather: 'random', incident: 'random' })
  const seen = new Set<string>(),
    systems = new Set<string>()
  for (let n = 0; n < 24; n++) {
    const { s, tick, api } = depart({}, 1, undefined, 'cl-' + n)
    seen.add(s.weather)
    expect(s.incident).toBe(false)
    expect(s.advisory).toBe(null)
    expect(s.cargo).toBe('')
    for (let i = 0; i < 100 && !s.advisory; i++) tick(1)
    expect(s.advisory.active).toBe(false)
    systems.add(s.advisory.system)
    api.dispose()
  }
  expect(seen.size).toBe(4)
  expect(systems.size).toBe(4)
})
it('removes flight authority in exterior view and leaves the director in charge', () => {
  const { s, tick, send } = depart({ weather: 'clear', incident: 'none' })
  tick(30)
  send({ type: 'key', key: 'KeyP' })
  send({ type: 'brake', n: 1 })
  tick(0.1)
  expect(s.brake).toBe(true)
  send({ type: 'view', key: 'jet' })
  expect(s.assist).toBe(true)
  expect(s.a[0].exterior).toBe(true)
  for (let i = 0; i < 10; i++) {
    send({ type: 'key', key: 'KeyP' })
    send({ type: 'key', key: 'KeyL' })
    send({ type: 'input', keys: ['KeyB', 'ArrowLeft', 'KeyS'], y: -1, x: 1 })
    send({ type: 'throttle', n: 0 })
    send({ type: 'yoke', x: -1, z: -1 })
    send({ type: 'brake', n: 1 })
    tick(0.2)
  }
  expect(s.lights).toBe(true)
  expect(s.power).toBeGreaterThan(0.7)
  expect(s.brake).toBe(false)
  expect(s.roll).toBe(0)
  expect(s.assist).toBe(true)
  send({ type: 'view', key: 'deck' })
  send({ type: 'key', key: 'KeyL' })
  expect(s.lights).toBe(false)
})
it('centres pitch and bank after drag, and clears a disconnected brake', () => {
  const { s, tick, send } = depart({ weather: 'clear', incident: 'none' })
  tick(32)
  send({ type: 'key', key: 'KeyP' })
  for (let i = 0; i < 12; i++) {
    send({ type: 'yoke', x: 0.6, z: 0.6 })
    tick(0.15)
  }
  expect(s.pitch).toBeGreaterThan(0.09)
  expect(s.roll).toBeGreaterThan(0.25)
  send({ type: 'brake', n: 1 })
  tick(0.1)
  expect(s.brake).toBe(true)
  tick(2)
  expect(s.brake).toBe(false)
  expect(Math.abs(s.pitch)).toBeLessThan(0.01)
  expect(Math.abs(s.roll)).toBeLessThan(0.01)
})
it('shows the whole crew an advance electrical warning, then lets the engineer and first officer recover the radio', () => {
  const { s, tick, send } = depart({ weather: 'clear', incident: 'radio' }, 3)
  for (let n = 0; n < 110 && !s.advisory; n++) tick(1)
  expect(s.advisory).toMatchObject({ active: false, system: 'power', role: 'Engineer' })
  expect(s.bus).toBe(true)
  for (let n = 0; n < 22 && s.bus; n++) tick(1)
  expect(s.bus).toBe(false)
  send({ type: 'reset' })
  expect(s.bus).toBe(false)
  send({ type: 'reset' }, 2)
  tick(0.2)
  expect(s.advisory).toMatchObject({ active: true, system: 'radio', role: 'First officer' })
  send({ type: 'code', key: s.code }, 1)
  tick(0.2)
  expect(s.advisory).toBe(null)
  expect(s.a[1].fixes).toBe(1)
  expect(s.resolved).toBe(1)
  expect(s.a[2].fixes).toBe(1)
  expect(s.readback).toBe(true)
})
it('assigns cargo symbols to dispatch and lets another player cover a missing dispatcher', () => {
  const { s, tick, send, api } = depart({ weather: 'clear', incident: 'cargo' }, 4)
  for (let n = 0; n < 110 && !s.cargo; n++) tick(1)
  const puzzle = s.cargo
  expect(puzzle).toMatch(/^[0-3]{4}$/)
  send({ type: 'match', key: puzzle[0] }, 1)
  expect(s.matched).toBe(0)
  send({ type: 'match', key: puzzle[0] }, 3)
  expect(s.matched).toBe(1)
  tick(0.12)
  send({ type: 'match', key: String((Number(puzzle[1]) + 1) % 4) }, 3)
  expect(s.matched).toBe(0)
  api.leave('p3')
  for (const key of puzzle) {
    tick(0.12)
    send({ type: 'match', key }, 1)
  }
  tick(0.2)
  expect(s.a[1].fixes).toBe(1)
  expect(s.cargo).toBe('')
  expect(s.advisory).toBe(null)
})
it('penalises unresolved warnings and recovers the failed system', () => {
  const { s, tick } = depart({ weather: 'clear', incident: 'sensor' }, 2)
  for (let n = 0; n < 110 && s.sensor; n++) tick(1)
  const before = s.comfort
  expect(s.sensor).toBe(false)
  tick(33)
  expect(s.missed).toBe(1)
  expect(s.resolved).toBe(0)
  expect(s.sensor).toBe(true)
  expect(s.comfort).toBeLessThan(before - 9)
})

it('responds to all six overhead switches and clears trim when levelling', () => {
  const { s, send, tick } = depart({ incident: 'none' }, 2)
  tick(0.5)
  for (const key of ['beacon', 'wingLights', 'KeyL', 'KeyI', 'sign', 'chime']) send({ type: 'key', key })
  expect(s).toMatchObject({ beacon: false, wingLights: false, lights: false, antiIce: true, sign: true })
  expect(s.broadcast).toContain('Secure')
  send({ type: 'key', key: 'KeyP' })
  send({ type: 'key', key: 'BracketRight' })
  expect(s.trim).toBeGreaterThan(0)
  send({ type: 'key', key: 'KeyR' })
  expect(s.stabilise).toBe(true)
  expect(s.trim).toBe(0)
  send({ type: 'key', key: 'KeyR' })
  expect(s.stabilise).toBe(false)
  expect(s.assist).toBe(false)
})
it('lets a crew cover an absent operator after the response window and still earn credit', () => {
  const { s, send, tick } = depart({ weather: 'clear', incident: 'fuel' }, 3)
  for (let n = 0; n < 110 && !s.leak; n++) tick(1)
  send({ type: 'crossfeed' })
  expect(s.leak).toBe(true)
  tick(12)
  send({ type: 'crossfeed' })
  tick(0.2)
  expect(s.leak).toBe(false)
  expect(s.resolved).toBe(1)
})
