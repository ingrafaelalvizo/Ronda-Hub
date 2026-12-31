import { randomInt } from 'node:crypto'
import type { GameContext, GameServer } from '../../packages/game-sdk'
import { scores } from '../casino/score'
import { denominations, minimum, starting } from '../blackjack/rules'
import { type Table, type Player, spinTime, bets, wager, payout } from './rules'

export default function roulette(ctx: GameContext): GameServer {
  const players: Player[] = ctx
    .players()
    .map(({ id, name, avatar }) => ({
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
    }))
  const timed = players.length > 1
  const deadline = (ms: number) => (timed ? ctx.now() + ms : 0)
  const s: Table = {
    players,
    round: 1,
    rounds: Number(ctx.options.rounds),
    phase: 'bet',
    until: deadline(45000),
    result: -1,
    history: [],
    over: false,
    power: 0,
  }
  let closed = false
  const seated = () => players.filter((p) => !p.away)
  const results = () => scores(players, 'spin')
  function finish() {
    closed = true
    ctx.finish(results())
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
    s.over = s.round >= s.rounds || seated().every((p) => p.bank < minimum)
  }
  function advance() {
    if (s.over || seated().every((p) => p.bank < minimum)) return finish()
    s.phase = 'bet'
    s.round++
    s.power = 0
    s.until = deadline(45000)
    for (const p of players) {
      p.chips = []
      p.locked = false
      p.net = 0
    }
  }
  function check() {
    if (s.phase === 'result' && seated().every((p) => p.locked)) advance()
    else if (s.phase === 'bet') {
      if (seated().every((p) => p.bank < minimum)) finish()
      else if (seated().every((p) => p.locked || p.bank < minimum)) spin()
    }
  }
  return {
    join() {},
    leave(id) {
      const p = players.find((q) => q.id === id)
      if (closed || !p) return
      p.away = true
      if (s.phase === 'bet') p.chips = []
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
    view: () => s,
    scores: results,
    dispose() {
      closed = true
    },
  }
}
