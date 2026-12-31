import { expect, it } from 'vitest'
import { board, moveCabin, nearestSeat, stand, seatPos, occupied } from './cabin'
import { empty } from '../common/net'
import { binFor, lunch, juice, luggage, worries } from './galley'
import flight from './server'
import config from './manifest'
import type { GameContext } from '../../packages/game-sdk'
function prep() {
  const players = ['pilot', 'guest'].map((id) => ({ id, name: id, avatar: 0, handle: id }))
  const ctx: GameContext = {
    players: () => players,
    options: config.defaults,
    finish() {},
    changed() {},
    emit() {},
    load() {},
    save() {},
    ownerId: 'pilot',
    matchId: 'flight',
    now: () => 0,
    ownsAudio: () => false,
    hasAudio: () => false,
  }
  const api = flight(ctx)
  players.forEach((p) => api.join(p))
  const state = api.view('pilot') as any
  const step = (n: number) => {
    for (let i = 0; i < n; i++) api.tick?.(1 / 60)
  }
  const key = (key: string, id = 'pilot') => api.action(id, { type: 'key', key })
  return { api, step, state, key }
}
it('walks two aisles and keeps occupied seats exclusive', () => {
  const me = board('guest', 1, true)
  const pad = { ...empty(), keys: ['KeyW'], aim: Math.PI }
  for (let i = 0; i < 84; i++) moveCabin(me, pad, 1 / 60)
  const n = nearestSeat(me, [me])
  expect(n).toBeGreaterThan(-1)
  expect(occupied(n)).toBe(false)
  const other = { ...me, id: 'crew', seat: n }
  expect(nearestSeat(me, [me, other])).not.toBe(n)
  Object.assign(me, seatPos(n), { seat: n })
  stand(me)
  for (let i = 0; i < 1040; i++) moveCabin(me, pad, 1 / 60)
  expect(me.z).toBeGreaterThan(17)
  expect(me.z).toBeLessThan(18)
})
it('keeps flight controls separate from cabin navigation', () => {
  const x = prep()
  x.key('KeyT', 'guest')
  expect(x.state.power).toBe(0)
  x.key('KeyT')
  x.step(1800)
  expect(x.state.y).toBeGreaterThan(120)
  const prior = x.state.a[1].z
  x.api.action('guest', { type: 'input', keys: ['KeyW'], aim: Math.PI })
  x.step(20)
  expect(x.state.a[1].z).toBeGreaterThan(prior)
  x.api.action('guest', { type: 'service' })
  expect(x.state.request).toBeTruthy()
  x.api.action('pilot', { type: 'view', key: 'cabin' })
  x.api.action('pilot', { type: 'input', keys: ['KeyS'], aim: Math.PI })
  x.step(20)
  expect(x.state.power).toBe(1)
})
it('spools engines, uses wheel brakes, then recovers from low speed with assist', () => {
  const x = prep()
  x.key('KeyT')
  x.api.action('pilot', { type: 'input', keys: ['KeyB'] })
  x.step(20)
  expect(x.state.v).toBe(0)
  expect(x.state.thrust).toBeLessThan(1)
  x.step(2400)
  x.key('KeyP')
  x.key('KeyT')
  for (let i = 0; i < 100 && !x.state.stall; i++) {
    x.api.action('pilot', { type: 'input', keys: ['KeyB'] })
    x.step(18)
  }
  expect(x.state.stall).toBe(true)
  x.key('KeyP')
  x.key('KeyT')
  x.step(600)
  expect(x.state.stall).toBe(false)
})

function cabinBench() {
  const { api, step, state: s } = prep()
  const q = s.a[1]
  const send = (type: string, n = 0, key = '', id = 'guest') => {
    api.action(id, { type, n, key })
    step(8)
  }
  const call = (kind: number, seat = 14) => {
    s.jobs.push({ kind, seat, started: s.elapsed, until: s.elapsed + 60 })
    return s.jobs.at(-1)
  }
  return { api, step, s, q, send, call }
}
it('requires local preparation, correct timing and matching dishes for a passenger call', () => {
  const { q, s, call, step, send } = cabinBench()
  call(lunch)
  send('prepare', lunch)
  expect(q.making).toBe(0)
  Object.assign(q, { x: -1.15, z: 16.35 })
  send('cart')
  send('prepare', lunch)
  send('plate')
  expect(q.portions).toBe(0)
  step(117)
  send('plate')
  expect(q.dish).toBe(lunch)
  expect(q.portions).toBe(3)
  q.z = seatPos(14).z
  send('service')
  expect(s.service).toBe(1)
  expect(q.portions).toBe(2)
  call(juice)
  send('service')
  expect(s.service).toBe(1)
  q.z = -0.65
  send('prepare', juice)
  step(87)
  send('plate')
  expect(q.dish).toBe(juice)
  q.z = seatPos(14).z
  send('service')
  expect(s.service).toBe(2)
  expect(q.portions).toBe(2)
  q.z = -0.65
  send('prepare', juice)
  q.z = 4
  step(12)
  expect(q.making).toBe(0)
})

it('two crew can share a bag job, with one pickup and one credit only after closing its bin', () => {
  const { q, s, call, send } = cabinBench()
  const bag = call(luggage)
  const bin = binFor(bag.seat)
  send('bin', bin)
  expect(s.openBins).toEqual([])
  send('view', 0, 'cabin', 'pilot')
  for (const actor of s.a) Object.assign(actor, { x: -1.15, z: seatPos(14).z })
  send('service')
  expect(bag.holder).toBe(q.id)
  send('bin', bin, '', 'pilot')
  expect(s.openBins).toEqual([bin])
  send('service', 0, '', 'pilot')
  expect(bag.packed).toBeUndefined()
  send('service')
  expect(bag.packed).toBe(true)
  expect(s.service).toBe(0)
  send('bin', bin, '', 'pilot')
  send('service')
  expect(s.service).toBe(1)
  expect(s.openBins).toEqual([])
})

it('leaving a passenger or changing view releases a bag and removes held trays', () => {
  const { q, s, call, send, step } = cabinBench()
  const bag = call(luggage)
  Object.assign(q, { x: -1.15, z: seatPos(14).z })
  send('service')
  expect(bag.holder).toBe(q.id)
  q.z = 16.5
  step(2)
  expect(bag.holder).toBeUndefined()
  send('cart')
  send('prepare', juice)
  send('view', 0, 'jet')
  expect(q.making).toBe(0)
  expect(q.cart).toBe(false)
  send('bin', binFor(14))
  expect(s.openBins).toEqual([])
})

it('a flyer needs their concern heard and a relevant reassurance', () => {
  const { q, s, call, send } = cabinBench()
  Object.assign(q, { x: -1.15, z: seatPos(14).z, cart: true, carrying: true })
  const flyer = call(5)
  send('service')
  expect(worries[flyer.worry]).toBeDefined()
  send('service', (flyer.worry + 1) % worries.length, 'calm')
  expect(s.service).toBe(0)
  send('service', flyer.worry, 'calm')
  expect(s.service).toBe(1)
})

it('an open compartment can spill and a walking crew member can brace to keep the tray', () => {
  const { q, s, send, step, api } = cabinBench()
  Object.assign(q, { x: -1.15, z: seatPos(14).z, carrying: true, dish: lunch, portions: 1 })
  send('bin', binFor(14))
  s.squall = 6
  step(3)
  expect(s.jobs).toHaveLength(1)
  expect(s.jobs[0]).toMatchObject({ kind: luggage, seat: 14 })
  api.action('guest', { type: 'input', keys: ['Space', 'KeyW'], aim: Math.PI })
  s.squall = 4
  step(2)
  expect(q.braced).toBe(true)
  expect(q.stumble).toBe(0)
  expect(q.dish).toBe(lunch)
  s.squall = 8
  api.action('guest', { type: 'input', keys: [] })
  step(3)
  s.squall = 4
  step(4)
  expect(q.stumble).toBeGreaterThan(0)
  expect(q.dish).toBe(0)
  expect(q.carrying).toBe(false)
  step(90)
  expect(q.stumble).toBe(0)
})
