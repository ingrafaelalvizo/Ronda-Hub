import { expect, it } from 'vitest'
import type { GameContext, Score } from '../../packages/game-sdk'
import { airframes, sample, type Airline } from './airline'
import flight from './server'
import manifest from './manifest'

const design = { type: 'airline', key: 'Vuela Norte', x: 2, n: 1, z: 3 }
const legacy = { badges: [1, 2, 3] }
const fleet: Airline = { ...sample, credits: 440, fleet: [0], active: 0 }
function hangar(prior?: unknown, route = 'express') {
  const players = ['host', 'guest'].map((id, avatar) => ({ id, avatar, name: id, handle: id }))
  const saves: unknown[] = []
  let scores: Score[] = []
  const ctx: GameContext = {
    matchId: 'airline',
    ownerId: 'host',
    players: () => players,
    options: { ...manifest.defaults, weather: 'clear', incident: 'none', route },
    changed() {},
    now: () => 0,
    emit() {},
    load: () => prior,
    save: (d) => saves.push(structuredClone(d)),
    ownsAudio: () => false,
    hasAudio: () => false,
    finish: (v) => (scores = v),
  }
  const api = flight(ctx)
  players.forEach(api.join)
  const state = () =>
    api.view('host') as {
      airline: Airline | null
      career: { landings: number; best: number }
      pitches: { id: string; name: string }[]
      thrust: number
      fuel: number
      started: boolean
      landed: boolean
      earned: number
    }
  const tick = (sec: number) => {
    for (let i = 0; i < sec * 60 && !scores.length; i++) api.tick?.(1 / 60)
  }
  const send = (a: unknown, id = 'host') => {
    api.action(id, a)
    tick(0.15)
  }
  const takeoff = () => send({ type: 'key', key: 'KeyT' })
  return { state, send, takeoff, tick, saves, scores: () => scores, api }
}
it('shares crew suggestions while reserving identity changes and spending for the host', () => {
  const { state, send, saves, api } = hangar(legacy)
  send(design, 'guest')
  expect(state().pitches[0]).toMatchObject({ id: 'guest', name: 'Vuela Norte' })
  expect(state().airline).toBeNull()
  expect(saves).toHaveLength(0)
  send({ ...design, key: '<illegal>' })
  send({ ...design, n: 2.4 })
  send({ ...design, z: 500 })
  expect(saves).toHaveLength(0)
  send(design)
  expect(state().pitches).toHaveLength(0)
  expect(saves).toEqual([
    {
      version: 1,
      landings: 0,
      best: 0,
      legacy,
      airline: { name: 'Vuela Norte', logo: 3, accent: 2, color: 1, credits: 0, fleet: [0], active: 0 },
    },
  ])
  send({ type: 'aircraft', key: 'buy', n: 1 })
  expect(state().airline?.active).toBe(0)
  send({ ...design, key: 'Test' }, 'guest')
  api.leave('guest')
  expect(state().pitches).toHaveLength(0)
})

it('migrates earlier landing credit, saves the fleet immediately and keeps the same balance after edits', () => {
  const { state, send, saves } = hangar({ version: 1, landings: 3, best: 800, legacy })
  send(design)
  expect(state().airline?.credits).toBe(300)
  send({ type: 'aircraft', key: 'buy', n: 2 }, 'guest')
  send({ type: 'aircraft', key: 'select', n: 2 })
  send({ type: 'aircraft', key: 'buy', n: 3 })
  expect(saves).toHaveLength(1)
  send({ type: 'aircraft', key: 'buy', n: 2 })
  send({ type: 'aircraft', key: 'buy', n: 2 })
  send({ ...design, key: '  Nubes  del   Sur  ' })
  const reloaded = hangar(saves.at(-1))
  expect(reloaded.state().airline).toMatchObject({
    name: 'Nubes del Sur',
    active: 2,
    credits: 25,
    fleet: [0, 2],
  })
  expect(reloaded.state().career.landings).toBe(3)
  reloaded.send({ type: 'aircraft', key: 'select', n: 0 })
  expect(reloaded.state().airline?.active).toBe(0)
  expect(reloaded.state().airline?.credits).toBe(25)
  expect(reloaded.saves[0]).toMatchObject({ legacy })
})

it('keeps the career if a stored custom airline is malformed', () => {
  for (const broken of [{ active: 1 }, { fleet: [0, 8] }, { credits: -1 }, { name: '' }, { logo: 99 }]) {
    const { state } = hangar({ version: 1, landings: 5, best: 190, airline: { ...fleet, ...broken } })
    expect(state().airline).toBeNull()
    expect(state().career).toEqual({ landings: 5, best: 190 })
  }
})

it('locks the hangar at takeoff and awards credits only once after landing on every model', () => {
  const trip = airframes.map((_, i) => {
    const { state, send, takeoff, tick, saves, scores } = hangar({
      version: 1,
      best: 470,
      landings: 2,
      airline: fleet,
      legacy,
    })
    if (i) send({ type: 'aircraft', key: 'buy', n: i })
    const before = state().airline!.credits
    takeoff()
    expect(state().started).toBe(true)
    send(design)
    send({ type: 'aircraft', key: 'select', n: 0 })
    const thrust = state().thrust
    expect(state().airline?.name).toBe(sample.name)
    expect(state().airline?.active).toBe(i)
    expect(state().earned).toBe(0)
    tick(405)
    expect(state().landed).toBe(true)
    expect(state().earned).toBeGreaterThanOrEqual(100)
    expect(scores()[0].detail).toContain('fleet credits')
    expect(saves).toHaveLength(i ? 2 : 1)
    const restored = hangar(saves.at(-1)).state()
    expect(restored.career.landings).toBe(3)
    expect(restored.airline?.credits).toBe(before + state().earned)
    return { fuel: state().fuel, thrust }
  })
  expect(trip[1].fuel).toBeGreaterThan(trip[0].fuel)
  expect(trip[2].thrust).toBeGreaterThan(trip[0].thrust)
})
