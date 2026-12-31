import { randomInt } from 'node:crypto'
import type { GameContext, GameServer } from '../../packages/game-sdk'
import { starting } from '../blackjack/rules'
import { scores } from '../casino/score'
import { best, awards, options, pip, type Seat, type Table } from './rules'

function shuffle() {
  const deck = Array.from({ length: 52 }, (_, i) => i)
  for (let i = 51; i > 0; i--) {
    const j = randomInt(i + 1)
    ;[deck[i], deck[j]] = [deck[j], deck[i]]
  }
  return deck
}
function seat(id: string, name: string, avatar: number, bot = false): Seat {
  return {
    id,
    name,
    avatar,
    bot,
    bank: starting,
    away: false,
    wins: 0,
    cards: [],
    committed: 0,
    bet: 0,
    actedAt: -1,
    folded: false,
    award: 0,
    ready: false,
    label: '',
    raises: 0,
    showdowns: 0,
  }
}
export default function poker(ctx: GameContext): GameServer {
  const players = ctx.players().map((u) => seat(u.id, u.name, u.avatar))
  const timed = players.length > 1
  const count = ctx.options.mode === 'fill' ? 6 : timed ? players.length : 4
  for (let i = 0; players.length < count; i++)
    players.push(seat('bot-' + i, ['Coco', 'Pepper', 'Rupert', 'Clover', 'Leo'][i], [3, 5, 1, 6, 2][i], true))
  const s: Table = {
    players,
    round: 0,
    rounds: Number(ctx.options.rounds),
    board: [],
    street: 0,
    turn: 0,
    dealer: -1,
    actor: -1,
    phase: 'play',
    until: 0,
    over: false,
    price: 20,
    raiseBy: 20,
  }
  let deck: number[] = [],
    closed = false
  const live = () => players.filter((p) => !p.folded)
  const standing = () => players.filter((p) => p.bank > 0 && !p.away)
  const next = (index: number, eligible: (p: Seat) => boolean) => {
    for (let i = 1; i <= players.length; i++) {
      const j = (index + i) % players.length
      if (eligible(players[j])) return j
    }
    return -1
  }
  function commit(p: Seat, n: number, label: string) {
    const amount = Math.min(n, p.bank)
    p.bank -= amount
    p.committed += amount
    p.bet += amount
    p.label = p.bank === 0 ? 'All in' : label
  }
  function deal() {
    s.board = []
    s.phase = 'play'
    s.round++
    s.street = 0
    s.price = s.raiseBy = 20
    deck = shuffle()
    for (const p of players) {
      p.folded = p.away || !p.bank
      p.ready = false
      p.actedAt = -1
      p.committed = p.bet = p.award = 0
      p.cards = p.folded ? [] : [deck.pop()!, deck.pop()!]
      p.label = p.folded ? 'Out' : ''
    }
    s.dealer = next(s.dealer, (p) => !p.folded)
    const small = live().length === 2 ? s.dealer : next(s.dealer, (p) => !p.folded)
    const big = next(small, (p) => !p.folded)
    commit(players[small], 10, 'Small blind')
    commit(players[big], 20, 'Big blind')
    choose(big)
  }
  function settle() {
    s.phase = 'result'
    s.actor = -1
    const showdown = live().length > 1
    // An unmatched overbet goes back to the bettor. It isn't a pot win.
    const [largest, second] = players.slice().sort((a, b) => b.committed - a.committed)
    const excess = largest.committed - second.committed
    largest.committed -= excess
    largest.bet = Math.max(0, largest.bet - excess)
    largest.bank += excess
    const paid = awards(players, s.dealer, s.board)
    players.forEach((p, i) => {
      p.award = paid[i]
      p.bank += p.award
      if (!p.folded) {
        p.label = showdown ? best([...p.cards, ...s.board]).title : 'Uncalled'
        if (p.award > p.committed) {
          p.wins++
          if (showdown) p.showdowns++
        }
      }
    })
    s.over = s.round >= s.rounds || standing().length < 2 || !standing().some((p) => !p.bot)
    s.until = timed ? ctx.now() + 12000 : 0
  }
  function street() {
    s.street++
    s.board.push(deck.pop()!)
    if (s.street === 1) s.board.push(deck.pop()!, deck.pop()!)
    s.price = 0
    s.raiseBy = 20
    for (const p of players) {
      p.bet = 0
      p.actedAt = -1
      if (!p.folded) p.label = p.bank ? '' : 'All in'
    }
    choose(s.dealer)
  }
  function choose(after: number) {
    if (live().length <= 1) return settle()
    const multiple = live().filter((p) => p.bank > 0).length > 1
    // A short big blind can be covered already by the lone player's small blind.
    if (!multiple) s.price = Math.max(...live().map((p) => p.bet))
    s.actor = next(after, (p) => !p.folded && p.bank > 0 && (p.bet < s.price || (multiple && p.actedAt < 0)))
    if (s.actor < 0) {
      if (s.street === 3) return settle()
      if (multiple) return street()
      s.phase = 'runout'
      s.until = ctx.now() + 1000
      return
    }
    s.turn++
    s.until = players[s.actor].bot ? ctx.now() + 650 + randomInt(450) : timed ? ctx.now() + 30000 : 0
  }
  function move(type: unknown, amount?: unknown) {
    const p = players[s.actor]
    const { call, canRaise, min, max } = options(s, p)
    if (type === 'fold') {
      p.folded = true
      p.label = 'Folded'
    } else if (type === 'call') commit(p, call, call ? 'Called' : 'Checked')
    else if (
      type === 'raise' &&
      canRaise &&
      typeof amount === 'number' &&
      Number.isSafeInteger(amount) &&
      amount >= min &&
      amount <= max
    ) {
      commit(p, amount - p.bet, 'Raised')
      s.raiseBy = Math.max(s.raiseBy, amount - s.price)
      s.price = amount
      p.raises++
    } else return
    p.actedAt = s.price
    choose(s.actor)
  }
  function auto() {
    const p = players[s.actor]
    const { call, min, max, canRaise } = options(s, p)
    // Bots see only their hand, public cards, chip counts and the price.
    if (p.bot) {
      const hand = best([...p.cards, ...s.board])
      const high = Math.max(...p.cards.map(pip))
      const strength = hand.category >= 2 ? 0.95 : hand.category === 1 ? 0.65 : high / 32
      const roll = randomInt(100) / 100
      if (canRaise && s.price < 140 && roll < strength * 0.32)
        return move('raise', Math.min(max, min + (strength > 0.6 ? 40 : 10)))
      if (call > 0 && roll > strength + 0.46 - Math.min(0.65, call / 320)) return move('fold')
    }
    move(!p.bot && call ? 'fold' : 'call')
  }
  const results = () => scores(players, 'hand')
  function advance() {
    if (s.over || standing().length < 2 || !standing().some((p) => !p.bot)) {
      closed = true
      ctx.finish(results())
    } else deal()
  }
  function ready() {
    if (players.every((p) => p.bot || p.away || p.ready)) advance()
  }
  deal()
  return {
    action(id, data) {
      const p = players.find((q) => q.id === id)
      if (closed || !p || p.away || p.bot || !data || typeof data !== 'object') return
      const a = data as Record<string, unknown>
      if (a.round !== s.round) return
      if (s.phase === 'result' && a.type === 'next') {
        p.ready = true
        ready()
      } else if (s.phase === 'play' && a.turn === s.turn && p === players[s.actor]) move(a.type, a.amount)
      else return
      ctx.changed()
    },
    join() {},
    leave(id) {
      const p = players.find((q) => q.id === id)
      if (closed || !p || p.away) return
      p.away = true
      if (s.phase === 'result') ready()
      else if (!p.folded && p.bank > 0) {
        p.folded = true
        p.label = 'Left'
        if (live().length === 1 || p === players[s.actor]) choose(s.actor)
      }
      ctx.changed()
    },
    tick() {
      if (closed || !s.until || ctx.now() < s.until) return
      if (s.phase === 'result') advance()
      else if (s.phase === 'runout') street()
      else auto()
      ctx.changed()
    },
    scores: results,
    view(id) {
      const reveal = s.phase !== 'play' && live().length > 1
      return {
        ...s,
        players: players.map((p) => ({
          ...p,
          cards: p.id === id || (!p.folded && reveal) ? p.cards : p.cards.map(() => -1),
        })),
      }
    },
    dispose() {
      closed = true
    },
  }
}
