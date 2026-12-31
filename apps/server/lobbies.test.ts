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
          expect(r.members[1].waiting, game.id).toBe(!game.lateJoin)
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
