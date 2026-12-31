import { randomInt } from 'node:crypto'
import type { GameContext, GameServer } from '../../packages/game-sdk'
import { scores } from '../casino/score'
import { denominations, starting } from '../blackjack/rules'
import { type Match, type Player, travel, rows, done, factor, prize } from './rules'
export default function plinko(ctx: GameContext): GameServer {
  const players: Player[] = ctx
    .players()
    .map(({ id, name, avatar }) => ({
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
      ready: false,
    }))
  const limit = Number(ctx.options.rounds)
  const s: Match = {
    players,
    limit,
    until: players.length > 1 ? ctx.now() + 60000 + limit * 4000 : 0,
    over: false,
  }
  const results = () => scores(players, 'drop')
  let closed = false
  function check() {
    if (
      !s.over &&
      !players.every((p) => p.away || done(s, p)) &&
      (!s.until || ctx.now() < s.until || players.some((p) => p.active.length))
    )
      return
    if (!s.over) {
      s.over = true
      if (s.until) s.until = ctx.now() + 12000
    }
    if ((s.until && ctx.now() >= s.until) || players.every((p) => p.away || p.ready)) {
      closed = true
      ctx.finish(results())
    }
  }
  return {
    join() {},
    leave(id) {
      const p = players.find((q) => q.id === id)
      if (!p || closed) return
      p.away = true
      check()
      ctx.changed()
    },
    action(id, data) {
      const p = players.find((q) => q.id === id)
      if (closed || !p || p.away || !data || typeof data !== 'object') return
      const a = data as Record<string, unknown>
      if (s.over && a.type === 'next') {
        p.ready = true
        check()
      } else if (
        !s.over &&
        a.type === 'drop' &&
        (!s.until || ctx.now() < s.until) &&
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
        p.sent + a.count <= limit &&
        p.bank >= a.stake * a.count
      ) {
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
      if (!s.over)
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
        }
      if (changed || (s.until && now >= s.until)) {
        const over = s.over
        check()
        if (changed || over !== s.over) ctx.changed()
      }
    },
    view: () => s,
    scores: results,
    dispose() {
      closed = true
    },
  }
}
