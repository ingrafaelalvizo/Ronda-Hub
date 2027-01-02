import { randomInt } from 'node:crypto'
import type { GameContext, GameServer } from '../../packages/game-sdk'
import { scores } from '../casino/score'
import { tableSeats } from '../casino/seats'
import { denominations, minimum, starting } from '../blackjack/rules'
import { type Match, type Player, travel, rows, factor, prize } from './rules'
export default function plinko(ctx: GameContext): GameServer {
  const { players, join, leave, clearDeparted } = tableSeats<Player>(ctx, (id, name, avatar) => ({
    id,
    name,
    avatar,
    bank: starting,
    wins: 0,
    away: false,
    sent: 0,
    active: [],
    recent: [],
    best: 0,
    refilled: false,
  }))
  const s: Match = { players }
  const results = () => scores(players, 'drop')
  let closed = false
  return {
    join(user) {
      if (!closed && join(user)) ctx.changed()
    },
    leave(id) {
      if (closed || !leave(id)) return
      clearDeparted()
      ctx.changed()
    },
    action(id, data) {
      const p = players.find((q) => q.id === id)
      if (closed || !p || p.away || !data || typeof data !== 'object') return
      const a = data as Record<string, unknown>
      if (
        a.type === 'drop' &&
        a.sent === p.sent &&
        typeof a.stake === 'number' &&
        denominations.includes(a.stake) &&
        typeof a.lane === 'number' &&
        [0, 1, 2].includes(a.lane) &&
        typeof a.wild === 'boolean' &&
        (!p.active.length || p.active[0].wild === a.wild) &&
        typeof a.count === 'number' &&
        [1, 3, 5].includes(a.count) &&
        p.active.length + a.count <= 10 &&
        p.bank >= a.stake * a.count
      ) {
        p.refilled = false
        let start = Math.max(ctx.now(), (p.active.at(-1)?.start ?? -200) + 157)
        for (let n = 0; n < a.count; n++) {
          const path = [a.lane]
          for (let row = 0; row < rows; row++) path.push(path[row] + randomInt(2))
          p.active.push({ start, path, stake: a.stake, number: ++p.sent, wild: a.wild, slot: path[rows] })
          start += 157
          p.bank -= a.stake
        }
      } else return
      ctx.changed()
    },
    tick() {
      if (closed) return
      const now = ctx.now()
      let changed = false
      for (const p of players) {
        while (p.active.length && now >= p.active[0].start + travel) {
          const b = p.active.shift()!
          p.recent.unshift(b)
          p.recent.length = Math.min(p.recent.length, 6)
          p.best = Math.max(p.best, factor(b))
          p.bank += prize(b)
          if (factor(b) > 1) p.wins++
          changed = true
        }
        if (!p.active.length && p.bank < minimum) {
          p.bank = starting
          p.refilled = true
        }
      }
      if (changed) ctx.changed()
    },
    open: () => players.every((p) => !p.active.length),
    view: () => s,
    scores: results,
    dispose() {
      closed = true
    },
  }
}
