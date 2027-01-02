import { expect, test } from 'vitest'
import { PGlite } from '@electric-sql/pglite'
import { games } from '../../packages/contracts/catalog'
import { Hub } from './hub'
import { modules } from './registry'
import { Store } from './store'

test('friends can join every multiplayer lobby and return to live or fixed-roster games', async () => {
  const db = new Store('.tmp/lobby-tests', new PGlite())
  try {
    await db.init()
    const hub = new Hub(db, modules)
    const host = await db.guest('Host', 0),
      guest = await db.guest('Friend', 1)
    for (const p of [host, guest]) hub.connect(p.id, () => {})
    hub.action(host.id, { type: 'friend', handle: guest.handle })
    hub.action(guest.id, { type: 'social', action: 'accept', id: host.id })
    const mine = () => hub.snapshot(guest.id)
    for (const game of games) {
      if (game.max < 2) continue
      hub.action(host.id, { type: 'create', game: game.id, privacy: 'friends' })
      expect(mine().friends[0].action, game.id).toBe('join')
      hub.action(guest.id, { type: 'access', id: host.id })
      expect(mine().room?.phase, game.id).toBe('lobby')
      expect(mine().room?.members, game.id).toHaveLength(2)
      expect(() => hub.action(guest.id, { type: 'options', privacy: 'public' })).toThrow()
      if (game.limits(game.defaults)[0] <= 2) {
        hub.action(host.id, { type: 'start' })
        const id = mine().room!.matchId
        if (game.capabilities.includes('casino')) {
          expect(() => hub.action(host.id, { type: 'end' })).toThrow(/Leave the table/)
          expect(mine().room?.phase).toBe('playing')
        }
        hub.action(guest.id, { type: 'leave' })
        if (game.capabilities.includes('casino')) expect(hub.snapshot(host.id).room?.matchId).toBe(id)
        if (hub.snapshot(host.id).room?.phase === 'playing') {
          expect(mine().friends[0].action, game.id).toBe(game.lateJoin ? 'join' : 'wait')
          hub.action(guest.id, { type: 'access', id: host.id })
          const r = mine().room!
          expect(r.matchId, game.id).toBe(id)
          // Nobody is in the middle of a hand here, so a casino table has a seat right away.
          const seated = game.lateJoin || game.capabilities.includes('casino')
          expect(r.members[1].waiting, game.id).toBe(!seated)
          expect(r.watching, game.id).toEqual(seated ? {} : { [guest.id]: host.id })
          hub.flush()
          hub.action(guest.id, { type: 'leave' })
        }
      } else hub.action(guest.id, { type: 'leave' })
      hub.action(host.id, { type: 'leave' })
      expect(hub.metrics.gameErrors, game.id).toBe(0)
    }
  } finally {
    await db.close()
  }
}, 60000)

test('spectators follow a player, and take a seat at a casino table once the hand is over', async () => {
  const db = new Store('.tmp/spectator-tests', new PGlite())
  try {
    await db.init()
    const hub = new Hub(db, modules)
    const [a, b, c] = [await db.guest('Ana', 0), await db.guest('Ben', 1), await db.guest('Cleo', 2)]
    const views: any[] = [],
      eyes: (string | undefined)[] = []
    for (const p of [a, b]) hub.connect(p.id, () => {})
    hub.connect(c.id, (m) => {
      if (m.type !== 'view') return
      views.push(m.state)
      eyes.push(m.eyes)
    })
    hub.action(a.id, { type: 'party', game: 'poker', options: { mode: 'table' } })
    const code = hub.snapshot(a.id).party!.code
    hub.action(b.id, { type: 'join', code })
    hub.action(a.id, { type: 'launch' })
    hub.action(c.id, { type: 'join', code })
    const room = () => hub.snapshot(c.id).room!
    const waits = () => room().members.find((m) => m.id === c.id)!.waiting
    expect(waits()).toBe(true)
    expect(room().watching).toEqual({ [c.id]: a.id })
    hub.flush()
    const seats = views.at(-1).players as { id: string; cards: number[] }[]
    expect(seats.map((p) => p.cards)).toEqual([
      [-1, -1],
      [-1, -1],
    ])
    expect(() => hub.play(c.id, room().matchId!, { type: 'fold' })).toThrow()
    hub.action(c.id, { type: 'watch', id: b.id })
    expect(room().watching).toEqual({ [c.id]: b.id })
    hub.flush()
    // A client can tell whose view it got. Its own table follows only after it takes a seat.
    expect(eyes.at(-1)).toBe(b.id)
    const { round, turn, actor, players } = views.at(-1)
    hub.play(players[actor].id, room().matchId!, { type: 'fold', round, turn })
    hub.tick()
    expect(waits()).toBe(false)
    hub.flush()
    expect(eyes.at(-1)).toBeUndefined()
    expect(views.at(-1).players).toHaveLength(3)
    // What a player sends just after a match closes is not an error worth showing.
    const { id, matchId } = room()
    expect(hub.playing(a.id, matchId!)).toBe(true)
    expect(hub.together(a.id, b.id, id)).toBe(true)
    hub.action(a.id, { type: 'gather' })
    expect(hub.playing(a.id, matchId!)).toBe(false)
    expect(hub.together(a.id, b.id, id)).toBe(false)
    expect(hub.snapshot(b.id)).toMatchObject({ room: undefined, party: { last: { game: 'poker' } } })
    // Someone who steps out finds the party's game again. Leading the party means leading its game.
    hub.action(a.id, { type: 'pick', game: 'ocean' })
    hub.action(a.id, { type: 'launch' })
    hub.action(a.id, { type: 'leave' })
    expect(hub.snapshot(a.id).party!.live).toEqual({
      game: 'ocean',
      phase: 'playing',
      count: 2,
      spectate: false,
    })
    expect(room().leader).toBe(b.id)
    hub.action(a.id, { type: 'rejoin' })
    expect(room().leader).toBe(a.id)
    hub.shutdown()
  } finally {
    await db.close()
  }
}, 60000)
