import { randomInt } from 'node:crypto'
import type { GameContext, GameServer } from '../../packages/game-sdk'
import {
  type View,
  type Choice,
  type Player,
  type Hand,
  choose,
  limit,
  minimum,
  money,
  moves,
  natural,
  payout,
  rank,
  starting,
  value,
} from './rules'

function shuffle() {
  const deck = Array.from({ length: 6 * 52 }, (_, i) => i % 52)
  for (let i = deck.length - 1; i > 0; i--) {
    const j = randomInt(i + 1)
    ;[deck[i], deck[j]] = [deck[j], deck[i]]
  }
  return deck
}

const hand = (bet: number, first: number): Hand => ({ bet, cards: [first], held: false, doubled: false })
const seat = (id: string, name: string, avatar: number, bot = false): Player => ({
  id,
  name,
  avatar,
  bot,
  away: false,
  bank: starting,
  bet: 0,
  last: 50,
  hands: [],
  net: 0,
  wins: 0,
  naturals: 0,
  doubles: 0,
  ready: false,
})
export default function create(ctx: GameContext): GameServer {
  return createTable(ctx, shuffle)
}

// Keep the shuffled shoe and the dealer's second card outside all public snapshots.
export function createTable(ctx: GameContext, makeShoe: () => number[]): GameServer {
  const bots = ctx.options.mode === 'house'
  const players = ctx
    .players()
    .slice(0, bots ? 4 : 6)
    .map((p) => seat(p.id, p.name, p.avatar))
  const multiplayer = players.length > 1
  if (bots) players.push(seat('bot-1', 'Ruby', 5, true), seat('bot-2', 'Jade', 6, true))
  const s: View = {
    players,
    phase: 'bet',
    round: 0,
    rounds: [3, 5, 10].find((n) => n === Number(ctx.options.rounds)) ?? 5,
    who: '',
    hand: 0,
    turn: 0,
    until: 0,
    dealer: [],
    over: false,
    multiplayer,
  }
  let shoe: number[] = []
  let hole = 0
  let closed = false
  const draw = () => shoe.shift()!
  const deadline = (ms: number) => (multiplayer ? ctx.now() + ms : 0)
  const playing = () => players.filter((p) => !p.away && p.bank >= minimum)
  const committed = () => players.filter((p) => !p.away && p.bet > 0)
  function startRound() {
    s.round++
    s.phase = 'bet'
    s.dealer = []
    s.until = deadline(30000)
    for (const p of players) {
      p.net = p.bet = 0
      p.hands = []
      p.ready = false
      if (p.bot && p.bank >= minimum)
        p.bet = Math.min(
          limit(p.bank),
          p.id === 'bot-1' ? (s.round % 2 ? 100 : 50) : s.round === s.rounds ? 200 : 50,
        )
    }
  }
  function deal() {
    const seats = committed()
    if (!seats.length) return finish()
    // Every deal is freshly shuffled so a full split table always has enough cards.
    shoe = makeShoe()
    for (const p of seats) {
      p.bank -= p.bet
      p.last = p.bet
      p.hands = [hand(p.bet, draw())]
    }
    s.dealer = [draw()]
    for (const p of seats) {
      const h = p.hands[0]
      h.cards.push(draw())
      h.held = natural(h.cards)
    }
    hole = draw()
    s.phase = 'deal'
    s.until = ctx.now() + 1050
  }
  function playNext() {
    for (const p of players) {
      if (p.away) continue
      const i = p.hands.findIndex((h) => !h.held)
      if (i === -1) continue
      s.phase = 'play'
      s.who = p.id
      s.hand = i
      s.turn++
      s.until = p.bot ? ctx.now() + 970 : deadline(25000)
      return
    }
    reveal()
  }
  function reveal() {
    s.phase = 'dealer'
    s.who = ''
    s.hand = 0
    s.dealer.push(hole)
    s.until = ctx.now() + 850
  }
  function move(p: Player, choice: Choice) {
    const h = p.hands[s.hand]
    if (choice === 'split') {
      p.bank -= h.bet
      const second = hand(h.bet, h.cards.pop()!)
      p.hands.push(second)
      for (const sub of p.hands) {
        sub.cards.push(draw())
        sub.held = rank(sub.cards[0]) === 0 || value(sub.cards).total >= 21
      }
    } else {
      if (choice === 'double') {
        p.bank -= h.bet
        h.bet *= 2
        h.doubled = true
      }
      if (choice !== 'stand') h.cards.push(draw())
      h.held = choice !== 'hit' || value(h.cards).total >= 21
    }
    playNext()
  }
  function house() {
    const compare = players.some(
      (p) =>
        !p.away &&
        p.hands.some((h) => value(h.cards).total <= 21 && (p.hands.length === 2 || !natural(h.cards))),
    )
    if (compare && value(s.dealer).total < 17) {
      s.dealer.push(draw())
      s.until = ctx.now() + 780
      return
    }
    for (const p of players) {
      for (const h of p.hands) {
        const result = payout(h, s.dealer, p.hands.length === 2)
        Object.assign(h, result)
        p.net += result.net
        p.bank += h.bet + result.net
        if (result.net > 0) {
          p.wins++
          if (h.doubled) p.doubles++
          if (result.result === 'Blackjack') p.naturals++
        }
      }
    }
    s.phase = 'result'
    s.over = s.round >= s.rounds || !playing().some((p) => !p.bot)
    s.until = deadline(s.over ? 12000 : 9000)
  }
  function scores() {
    const leader = Math.max(...players.filter((p) => !p.away).map((p) => p.bank))
    return players
      .filter((p) => !p.bot && !p.away)
      .sort((a, b) => b.bank - a.bank)
      .map((p) => ({
        id: p.id,
        points: p.bank,
        detail:
          money(p.bank) +
          ' play money · ' +
          p.wins +
          ' won' +
          (players.length > 1 && p.bank === leader ? ' · Top stack' : ''),
      }))
  }
  function finish() {
    closed = true
    ctx.finish(scores())
  }
  function check() {
    if (s.phase === 'result' && players.every((p) => p.away || p.bot || p.ready)) {
      if (s.over || !playing().some((p) => !p.bot)) finish()
      else startRound()
    } else if (s.phase === 'bet' && playing().every((p) => p.bet > 0)) {
      if (!playing().some((p) => !p.bot)) finish()
      else deal()
    }
  }
  startRound()
  return {
    join(player) {
      const p = players.find((p) => p.id === player.id)
      if (!closed && p?.away) {
        p.away = false
        ctx.changed()
      }
    },
    leave(id) {
      const p = players.find((p) => p.id === id)
      if (closed || !p || p.bot) return
      p.away = true
      // Returning after someone else plays must never grant another turn on a skipped hand.
      for (const h of p.hands) h.held = true
      if (s.phase === 'play' && s.who === id) playNext()
      check()
      ctx.changed()
    },
    action(id, data) {
      if (closed || !data || typeof data !== 'object') return
      const a = data as Record<string, unknown>
      const p = players.find((p) => p.id === id)
      if (!p || p.bot || p.away || a.round !== s.round) return
      if (s.phase === 'bet' && a.type === 'bet' && p.bet === 0) {
        if (
          typeof a.amount !== 'number' ||
          !Number.isSafeInteger(a.amount) ||
          a.amount % minimum !== 0 ||
          a.amount < minimum ||
          a.amount > limit(p.bank)
        )
          return
        p.bet = a.amount
        check()
      } else if (
        s.phase === 'play' &&
        p.id === s.who &&
        a.turn === s.turn &&
        moves(p, s.hand).includes(a.type as Choice)
      ) {
        move(p, a.type as Choice)
      } else if (s.phase === 'result' && a.type === 'next' && !p.ready) {
        p.ready = true
        check()
      } else return
      ctx.changed()
    },
    tick() {
      if (closed || !s.until || ctx.now() < s.until) return
      switch (s.phase) {
        case 'bet':
          for (const p of playing()) if (!p.bet) p.bet = minimum
          check()
          break
        case 'deal':
          // Dealer peeks for a natural before a player may split or double.
          if (natural([s.dealer[0], hole])) reveal()
          else playNext()
          break
        case 'play': {
          const p = players.find((p) => p.id === s.who)!
          move(p, p.bot ? choose(p, s.hand, s.dealer[0]) : 'stand')
          break
        }
        case 'dealer':
          house()
          break
        case 'result':
          if (s.over) finish()
          else startRound()
      }
      ctx.changed()
    },
    scores,
    view: () => s,
    dispose() {
      closed = true
    },
  }
}
