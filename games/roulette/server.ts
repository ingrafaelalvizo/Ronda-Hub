import { randomInt } from 'node:crypto'
import type { GameContext, GameServer } from '../../packages/game-sdk'
import { scores } from '../casino/score'
import { tableSeats } from '../casino/seats'
import { denominations, minimum, starting } from '../blackjack/rules'
import { type Table, type Player, spinTime, bets, wager, payout } from './rules'

export default function roulette(ctx: GameContext): GameServer {
  const { players, seated, multiplayer, deadline, join, leave, clearDeparted } = tableSeats<Player>(
    ctx,
    (id, name, avatar) => ({
      id,
      name,
      avatar,
      away: false,
      bank: starting,
      chips: [],
      last: [],
      net: 0,
      wins: 0,
      locked: false,
      straight: false,
      combo: false,
    }),
  )
  const s: Table = {
    players,
    round: 1,
    phase: 'bet',
    until: deadline(45000),
    result: -1,
    history: [],
    power: 0,
  }
  let closed = false
  const results = () => scores(players, 'spin')
  function syncClock() {
    if (s.phase === 'bet') s.until = deadline(45000)
    else if (s.phase === 'result') s.until = deadline(10000)
  }
  function spin() {
    if (!seated().some((p) => p.chips.length)) {
      s.until = deadline(45000)
      for (const p of players) p.locked = false
      return
    }
    s.result = randomInt(37)
    s.phase = 'spin'
    s.until = ctx.now() + spinTime
    for (const p of seated()) {
      p.bank -= wager(p.chips)
      if (p.chips.length) p.last = p.chips
    }
  }
  function settle() {
    s.phase = 'result'
    s.history.unshift(s.result)
    if (s.history.length > 6) s.history.pop()
    s.until = deadline(10000)
    for (const p of players) {
      const win = payout(p.chips, s.result)
      p.net = win - wager(p.chips)
      p.bank += win
      p.locked = false
      if (p.net > 0) p.wins++
      if (p.chips.some((c) => c.key === 'n' + s.result)) p.straight = true
      if (
        new Set(p.chips.filter((c) => bets.get(c.key)!.covers.includes(s.result)).map((c) => c.key)).size > 1
      )
        p.combo = true
    }
  }
  function advance() {
    clearDeparted()
    s.phase = 'bet'
    s.round++
    s.power = 0
    s.until = deadline(45000)
    for (const p of players) {
      if (p.bank < minimum) p.bank = starting
      p.chips = []
      p.locked = false
      p.net = 0
    }
  }
  function check() {
    const active = seated()
    if (!active.length || !active.every((p) => p.locked)) return
    if (s.phase === 'result') advance()
    else if (s.phase === 'bet') spin()
  }
  return {
    join(user) {
      const timed = multiplayer()
      if (closed || !join(user)) return
      if (timed !== multiplayer()) syncClock()
      ctx.changed()
    },
    leave(id) {
      if (closed) return
      const timed = multiplayer()
      const p = leave(id)
      if (!p) return
      if (s.phase === 'bet' || !p.chips.length) players.splice(players.indexOf(p), 1)
      if (timed !== multiplayer()) syncClock()
      check()
      ctx.changed()
    },
    action(id, data) {
      const p = players.find((q) => q.id === id)
      if (closed || !p || p.away || p.locked || !data || typeof data !== 'object') return
      const a = data as Record<string, unknown>
      if (a.round !== s.round) return
      if (s.phase === 'result' && a.type === 'next') p.locked = true
      else if (s.phase === 'bet' && p.bank >= minimum) {
        if (
          a.type === 'place' &&
          typeof a.key === 'string' &&
          bets.has(a.key) &&
          typeof a.value === 'number' &&
          denominations.includes(a.value) &&
          wager(p.chips) + a.value <= p.bank &&
          p.chips.length < 100
        )
          p.chips.push({ key: a.key, value: a.value })
        else if (a.type === 'undo') {
          const index =
            a.key === undefined ? p.chips.length - 1 : p.chips.findLastIndex((c) => c.key === a.key)
          if (index < 0) return
          p.chips.splice(index, 1)
        } else if (a.type === 'clear') p.chips = []
        else if (a.type === 'repeat' && p.last.length && wager(p.last) <= p.bank) p.chips = p.last.slice()
        else if (a.type === 'spin' && p.chips.length) {
          p.locked = true
          if (typeof a.power === 'number' && Number.isFinite(a.power))
            s.power = Math.max(s.power, Math.min(1, a.power))
        } else return
      } else return
      check()
      ctx.changed()
    },
    tick() {
      if (closed || !s.until || ctx.now() < s.until) return
      if (s.phase === 'bet') spin()
      else if (s.phase === 'spin') settle()
      else advance()
      ctx.changed()
    },
    open: () => s.phase === 'bet',
    view: () => s,
    scores: results,
    dispose() {
      closed = true
    },
  }
}
