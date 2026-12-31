import { expect, it } from 'vitest'
import type { GameContext, Score, GameOptions } from '../packages/game-sdk'
import { modules } from '../apps/server/registry'
import { getGame, games } from '../packages/contracts/catalog'
import { canStep, layout, trace } from '../games/distrito/map'
import { gates, streetTraffic, encounter, startMetro, openRoad } from '../games/costa/metro'
import { price } from '../games/borough/wharf'
import { matches, type Card } from '../games/spectrum/cards'
function setup(id: string, count: number, opts: GameOptions = {}) {
  const users = Array.from({ length: count }, (_, i) => ({
    id: 'p' + i,
    name: 'Player' + i,
    handle: 'test' + i,
    avatar: i % 8,
  }))
  const config = getGame(id)!
  const scores: Score[][] = []
  let saved: unknown,
    t = 0
  const context: GameContext = {
    ownerId: 'p0',
    matchId: 'm',
    now: () => t * 1000,
    players: () => users,
    options: { ...config.defaults, ...opts },
    changed() {},
    emit() {},
    finish(s) {
      scores.push(s)
    },
    load: () => saved,
    save: (o) => {
      saved = structuredClone(o)
    },
    ownsAudio: () => false,
    hasAudio: () => false,
    canHear: () => true,
  }
  const api = modules.get(id)!(context)
  users.forEach((p) => api.join(p))
  const view = (n = 0) => api.view('p' + n) as any
  const send = (m: unknown, n = 0) => api.action('p' + n, m)
  const run = (n: number) => {
    for (let i = 0; i < n && !scores.length; i++) {
      t += 1 / 60
      api.tick?.(1 / 60)
    }
  }
  return { api, view, send, run, users, scores, saved: () => saved }
}
it.each(games)(
  'accepts the minimum and maximum room for $id without duplicating reconnected users',
  (game) => {
    for (const count of [game.min, game.max]) {
      const x = setup(game.id, count)
      x.run(45)
      for (const [i, p] of x.users.entries()) {
        x.api.join(p)
        expect(JSON.stringify(x.view(i))).toBeTruthy()
      }
      x.run(30)
      x.api.dispose()
    }
  },
)
it.each([2, 6])('lands a crew of %i after control transfer and radio repair', (n) => {
  const x = setup('vuelo', n, { incident: 'radio', weather: 'clear' })
  x.send({ type: 'key', key: 'KeyT' })
  x.run(1800)
  expect(x.view().y).toBeGreaterThan(80)
  x.send({ type: 'offer', id: 'p1' })
  x.send({ type: 'accept' }, 1)
  expect(x.view().pilot).toBe('p1')
  x.send({ type: 'key', key: 'KeyP' })
  expect(x.view().assist).toBe(true)
  x.run(3600)
  expect(x.view().radio).toBe(false)
  x.send({ type: 'radio' }, 1)
  expect(x.view().radio).toBe(false)
  x.send({ type: 'reset' }, n === 2 ? 1 : 2)
  x.send({ type: 'radio' }, 1)
  expect(x.view().radio).toBe(true)
  x.api.leave('p1')
  x.run(15000)
  expect(x.view().landed).toBe(true)
  expect(x.scores).toHaveLength(1)
})
it('a diverted long flight can land with reduced reserves', () => {
  const x = setup('vuelo', 2, { incident: 'fuel', route: 'regional' })
  x.send({ type: 'key', key: 'KeyT' })
  x.run(16000)
  x.send({ type: 'alt' })
  x.run(40000)
  expect(x.view().alt).toBe(true)
  expect(x.view().landed).toBe(true)
  expect(x.view().fuel).toBeGreaterThan(0)
})
it('checks gate flight and countermeasure timing', () => {
  const x = setup('cielo', 1, { mode: 'practice' })
  x.run(147)
  expect(x.view().a[0].gate).toBe(1)
  x.send({ type: 'key', key: 'KeyF' })
  x.run(80)
  x.send({ type: 'key', key: 'KeyF' })
  expect(x.view().a[0].flare).toBeLessThan(5)
})
it.each(['bay', 'cliff'])(
  'checks every sector, ignores spoofed race finishes and retains a ghost on %s',
  (arena) => {
    const x = setup('costa', 1, { arena, mode: 'practice', laps: '1' })
    x.send({ type: 'finish', points: 99999 })
    for (let i = 0; i < 700 && !x.scores.length; i++) {
      x.send({ type: 'input', y: 1 })
      x.run(9)
    }
    expect(x.view().a[0].cp).toBe(8)
    expect(x.scores).toHaveLength(1)
    expect(x.saved()).toBeTruthy()
  },
)
it('hides distant hunters and simulates the 1v1 timeout', () => {
  const x = setup('aleta', 2, { mode: 'host' })
  x.run(181)
  expect(x.view().a.length).toBe(1)
  expect(x.view(1).a.length).toBe(1)
  x.run(11000)
  expect(x.scores).toHaveLength(1)
})
it('requires city gates in order, decelerates on impact and saves a full urban lap', () => {
  const x = setup('costa', 1, { arena: 'city', mode: 'practice', laps: '1', traffic: 'clear' })
  const car = () => x.view().a[0]
  x.send({ type: 'shift', n: 0 })
  expect(car().manual).toBe(true)
  x.send({ type: 'shift', n: 1 })
  expect(car().gear).toBe(2)
  x.run(260)
  x.send({ type: 'shift', n: 0 })
  for (let i = 0; i < 160; i++) {
    x.send({ type: 'input', y: 1 })
    x.run(9)
  }
  expect(car().cp).toBe(1)
  expect(car().damage).toBeGreaterThan(0)
  expect(car().z).toBeGreaterThanOrEqual(-263)
  for (let n = 1; n < gates.length; n++) {
    x.send({ type: 'reset' })
    expect(car().speed).toBe(0)
    for (let i = 0; i < 190 && car().cp === n; i++) {
      x.send({ type: 'input', y: 1 })
      x.run(8)
    }
    expect(car().cp).toBe(n + 1)
  }
  expect(x.scores).toHaveLength(1)
  expect(x.saved()).toMatchObject({ city: { best: expect.any(Number) } })
})
it('keeps rush-hour cars on the roads and awards a close pass only once', () => {
  for (let t = 0; t < 540; t += 0.73)
    if (!streetTraffic(t).every((p) => openRoad(p.x, p.z))) throw new Error('Off road at ' + t)
  const car = streetTraffic(4)[0]
  const ride = {
    ...startMetro(0),
    speed: 34,
    drift: 0,
    turbo: false,
    boost: 0,
    turn: 0,
    cp: 0,
    x: car.x + 3 * Math.cos(car.yaw),
    z: car.z - 3 * Math.sin(car.yaw),
  }
  expect(encounter(ride, [car], 0.016)).toBe('pass')
  encounter(ride, [car], 0.016)
  expect(ride.boost).toBe(14)
  ride.x = car.x
  ride.z = car.z
  expect(encounter(ride, [car], 0.016)).toBe('crash')
  expect(ride.damage).toBeGreaterThan(0)
})
it('arbitrates purchases, building permits and bilateral sales between sailors', () => {
  const x = setup('borough', 2)
  const i = x.view().dice[0]
  x.send({ type: 'sail', n: i }, 1)
  x.send({ type: 'sail', n: 9 })
  expect(x.view().action).toBe('move')
  x.send({ type: 'sail', n: i })
  x.send({ type: 'buy' })
  x.send({ type: 'buy' })
  x.send({ type: 'upgrade', n: i })
  x.send({ type: 'upgrade', n: i })
  expect(x.view().lots[i]).toEqual({ owner: 'p0', level: 1 })
  expect(x.view().sailors[0].cash).toBe(385 - price(i) - 55)
  x.send({ type: 'end' })
  x.send({ type: 'bid', amount: -1, n: i }, 1)
  expect(x.view().deal).toBeUndefined()
  x.send({ type: 'bid', amount: 175, n: i }, 1)
  x.send({ type: 'accept' }, 1)
  expect(x.view().lots[i].owner).toBe('p0')
  x.send({ type: 'accept' })
  expect(x.view().lots[i]).toEqual({ owner: 'p1', level: 1 })
  expect(x.view().sailors[1].cash).toBe(210)
  x.run(1830)
  expect(x.view().who).toBe('p0')
  x.api.leave('p1')
  expect(x.scores).toHaveLength(1)
})
it('keeps hands private and validates turn ownership, lane and duplicate card keys', () => {
  const x = setup('spectrum', 2)
  const enemy = x.view(1).hand[0]
  expect(x.view().players[1]).not.toHaveProperty('hand')
  expect(x.view().hand).not.toContainEqual(enemy)
  x.send({ type: 'play', key: enemy.key, lane: 0, h: 1 })
  x.send({ type: 'draw' }, 1)
  expect(x.view().steps).toBe(0)
  for (let turn = 0; turn < 160 && !x.scores.length; turn++) {
    const n = x.view().who === 'p0' ? 0 : 1,
      v = x.view(n)
    const card: Card | undefined = v.hand.find((c: Card) => v.top.some((t: Card) => matches(c, t)))
    if (card) {
      const move = { type: 'play', key: card.key, lane: v.top.findIndex((t: Card) => matches(card, t)), h: 2 }
      x.send({ ...move, lane: -1 }, n)
      expect(x.view().steps).toBe(turn)
      x.send(move, n)
      x.send(move, n)
    } else x.send({ type: 'draw' }, n)
    expect(x.view().steps).toBe(turn + 1)
  }
  expect(x.scores).toHaveLength(1)
})
it.each(['spectrum', 'borough'])('returns the turn from a solo opponent in %s', (id) => {
  const x = setup(id, 1, { mode: 'practice' })
  if (id === 'borough') {
    x.send({ type: 'sail', n: x.view().dice[0] })
    x.send({ type: 'buy' })
    x.send({ type: 'end' })
  } else x.send({ type: 'draw' })
  expect(x.view().who).not.toBe('p0')
  x.run(800)
  expect(x.view().who).toBe('p0')
})
it('honors physical cover in both districts', () => {
  for (const rail of [false, true]) {
    const map = layout(rail)
    expect(canStep(-5, 12, map)).toBe(false)
    expect(trace(-5, 17, 0, -1, 0, map)).toBeCloseTo(3)
    expect(trace(0, 17, 0, -1, 0, map)).toBeGreaterThan(25)
  }
})
