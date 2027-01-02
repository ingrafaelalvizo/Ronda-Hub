import { PGlite } from '@electric-sql/pglite'
import { afterAll, beforeAll, expect, test, vi } from 'vitest'
import type { ServerMessage } from '../../packages/contracts'
import { Hub } from './hub'
import { modules } from './registry'
import { Store } from './store'

const db = new Store('.tmp/peer-lobby-tests', new PGlite())
let host: string, guest: string, friend: string, other: string
beforeAll(async () => {
  await db.init()
  const users = await Promise.all(['Host', 'Guest', 'Friend', 'Other'].map((name) => db.guest(name, 0)))
  ;[host, guest, friend, other] = users.map((p) => p.id)
}, 30000)
afterAll(() => db.close())

function room(game = 'galaxykeepers') {
  const factory = vi.fn(modules.get(game)!)
  const hub = new Hub(db, new Map(modules).set(game, factory))
  const messages = new Map<string, ServerMessage[]>()
  const connect = (id: string) => {
    const received: ServerMessage[] = []
    messages.set(id, received)
    hub.connect(id, (message) => received.push(message))
  }
  for (const id of [host, guest, friend, other]) connect(id)
  const current = () => hub.snapshot(host).room!
  const join = (id: string) => hub.action(id, { type: 'join', code: current().code })
  const knock = (id: string, to: string, data = 'offer') => hub.peer(id, current().id, to, data)
  return { hub, connect, current, join, knock, messages, factory }
}

test('peer traffic stays inside a private room and always passes through its creator', () => {
  const { hub, current, join, knock, messages } = room()
  for (const privacy of ['public', 'friends'] as const)
    expect(() =>
      hub.action(host, { type: 'create', game: 'galaxykeepers', privacy, peerHosted: true }),
    ).toThrow()
  expect(() => hub.action(host, { type: 'create', game: 'poker', peerHosted: true })).toThrow()
  hub.action(host, { type: 'create', game: 'galaxykeepers', peerHosted: true })
  join(guest)
  join(friend)
  expect(hub.isPeerHost(host)).toBe(true)
  expect(hub.isPeerHost(guest)).toBe(false)
  expect(hub.snapshot(guest).room?.peerHost).toBe(host)
  expect(() => hub.action(host, { type: 'options', privacy: 'friends' })).toThrow()
  expect(() => hub.action(host, { type: 'transfer', target: 'room', id: guest })).toThrow()
  expect(() => knock(guest, friend)).toThrow()
  expect(() => knock(guest, guest)).toThrow()
  expect(() => knock(host, host)).toThrow()
  expect(() => knock(host, other)).toThrow()
  expect(() => knock(other, host)).toThrow()
  expect(() => hub.peer(guest, 'other', host, 'offer')).toThrow()
  expect(() => knock(host, guest, 'é'.repeat(65537))).toThrow()
  knock(host, guest)
  knock(guest, host, 'answer')
  expect(messages.get(guest)?.at(-1)).toEqual({
    type: 'peer',
    roomId: current().id,
    from: host,
    data: 'offer',
  })
  expect(messages.get(host)?.at(-1)).toEqual({
    type: 'peer',
    roomId: current().id,
    from: guest,
    data: 'answer',
  })
  expect(messages.get(friend)?.some((m) => m.type === 'peer')).toBe(false)
  hub.action(host, { type: 'kick', target: 'room', id: guest, reason: 'Test' })
  expect(() => knock(guest, host)).toThrow()
  expect(() => join(guest)).toThrow()
  hub.action(host, { type: 'leave' })
  expect(hub.snapshot(friend).room).toBeUndefined()
  expect(hub.rooms.size).toBe(0)
})

test('the host browser alone simulates and returns temporary, validated round results', () => {
  const { hub, current, join, factory, messages } = room()
  const record = vi.spyOn(db, 'result')
  try {
    hub.action(host, { type: 'create', game: 'galaxykeepers', peerHosted: true, direct: true })
    const id = current().matchId!
    join(guest)
    hub.tick()
    hub.flush()
    expect(hub.metrics.gameErrors).toBe(0)
    expect(factory).not.toHaveBeenCalled()
    expect(messages.get(guest)?.some((m) => m.type === 'view')).toBe(false)
    expect(() => hub.play(guest, id, { type: 'ready' })).toThrow()
    expect(() => hub.peerFinish(guest, id, [])).toThrow()
    expect(() => hub.peerFinish(host, 'stale', [])).toThrow()
    const score = { id: guest, points: 200, detail: 'Quota met' }
    expect(() => hub.peerFinish(host, id, [{ ...score, points: Infinity }])).toThrow()
    expect(() => hub.peerFinish(host, id, [{ ...score, detail: 'a'.repeat(1025) }])).toThrow()
    expect(current().phase).toBe('playing')
    hub.peerFinish(host, id, [score, score, { ...score, id: other }])
    expect(current().results).toEqual([score, { id: host, points: 0, detail: 'Round complete' }])
    expect(current().phase).toBe('finished')
    hub.action(host, { type: 'start' })
    expect(current().matchId).not.toBe(id)
    expect(() => hub.peerFinish(host, id, [score])).toThrow()
    hub.action(host, { type: 'end' })
    expect(record).not.toHaveBeenCalled()
    expect(factory).not.toHaveBeenCalled()
  } finally {
    record.mockRestore()
    hub.shutdown()
  }
})

test('fixed rosters wait until rematch and reconnecting hosts retain the room for two minutes', () => {
  const { hub, current, join, knock, connect } = room('aleta')
  hub.action(host, { type: 'create', game: 'aleta', peerHosted: true })
  join(guest)
  hub.action(host, { type: 'start' })
  const match = current().matchId
  join(friend)
  expect(hub.snapshot(friend).room?.members.find((m) => m.id === friend)?.waiting).toBe(true)
  // Spectators reach the host for a view, and the host alone decides what they see.
  knock(friend, host)
  expect(hub.snapshot(friend).room?.watching).toEqual({ [friend]: host })
  hub.action(friend, { type: 'watch', id: guest })
  expect(hub.snapshot(host).room?.watching).toEqual({ [friend]: guest })
  hub.disconnect(host, 0)
  knock(guest, host)
  hub.expire(119_999)
  connect(host)
  expect(current().matchId).toBe(match)
  hub.action(host, { type: 'end' })
  hub.action(host, { type: 'start' })
  knock(friend, host)
  hub.disconnect(host, 50000)
  hub.expire(170_000)
  expect(hub.snapshot(guest).room).toBeUndefined()
  expect(hub.isPeerHost(host)).toBe(false)
})

test('the same party leader can switch between private browser games and regular server rooms', () => {
  const { hub, current, knock } = room()
  hub.action(host, { type: 'party' })
  hub.action(guest, { type: 'join', code: hub.snapshot(host).party!.code })
  hub.action(host, { type: 'create', game: 'galaxykeepers', peerHosted: true, direct: true })
  function play(game: string, peerHosted: boolean) {
    hub.action(host, { type: 'gather' })
    expect(hub.snapshot(guest).room).toBeUndefined()
    expect(() => hub.action(guest, { type: 'pick', game })).toThrow()
    hub.action(host, { type: 'pick', game, peerHosted })
    expect(() => hub.action(guest, { type: 'launch' })).toThrow()
    hub.action(host, { type: 'launch' })
  }
  const previous = current().id
  play('hospital', true)
  expect(current().id).not.toBe(previous)
  expect(current()).toMatchObject({ game: 'hospital', peerHost: host, privacy: 'private', phase: 'playing' })
  expect(() => hub.peer(guest, previous, host, 'stale')).toThrow()
  knock(guest, host)
  play('poker', false)
  expect(current().game).toBe('poker')
  expect(current().peerHost).toBeUndefined()
  expect(() => hub.peerFinish(host, current().matchId!, [])).toThrow()
  expect(() => knock(guest, host)).toThrow()
  hub.shutdown()
})
