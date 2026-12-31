export const starting = 1000
export const minimum = 10
export const maximum = 500
export const denominations = [10, 50, 100, 250]
export const money = (n: number) => '$' + n.toLocaleString('en-US')
export const profit = (n: number) => (n < 0 ? '−' : n > 0 ? '+' : '') + money(Math.abs(n))
export const limit = (funds: number) => Math.min(maximum, Math.floor(funds / minimum) * minimum)
export const ranks = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K']
// A visible card is its face 0–51. Copies in the six-deck shoe are indistinguishable.
export const rank = (card: number) => card % 13
export const points = (card: number) => Math.min(10, rank(card) + 1)
export function value(cards: number[]) {
  const low = cards.reduce((n, c) => n + points(c), 0)
  const soft = low <= 11 && cards.some((c) => rank(c) === 0)
  return { total: low + (soft ? 10 : 0), soft }
}
export const natural = (cards: number[]) => cards.length === 2 && value(cards).total === 21

export type Hand = {
  cards: number[]
  bet: number
  doubled: boolean
  held: boolean
  result?: 'Bust' | 'Push' | 'Blackjack' | 'Won' | 'Lost'
  net?: number
}
export type Player = {
  id: string
  name: string
  avatar: number
  bot: boolean
  away: boolean
  bank: number
  bet: number
  hands: Hand[]
  last: number
  net: number
  wins: number
  naturals: number
  doubles: number
  ready: boolean
}
export type View = {
  phase: 'bet' | 'deal' | 'play' | 'dealer' | 'result'
  round: number
  rounds: number
  players: Player[]
  dealer: number[]
  who: string
  hand: number
  until: number
  over: boolean
  multiplayer: boolean
  turn: number
}
export type Choice = 'hit' | 'stand' | 'double' | 'split'
export function moves(p: Player, hand: number): Choice[] {
  const h = p.hands[hand]
  if (!h || h.held || value(h.cards).total >= 21) return []
  const legal: Choice[] = ['hit', 'stand']
  if (h.cards.length === 2 && p.bank >= h.bet) {
    legal.push('double')
    if (p.hands.length === 1 && rank(h.cards[0]) === rank(h.cards[1])) legal.push('split')
  }
  return legal
}
export function payout(h: Hand, dealer: number[], split: boolean): Pick<Hand, 'result'> & { net: number } {
  const player = value(h.cards).total
  const house = value(dealer).total
  const blackjack = !split && natural(h.cards)
  if (player > 21) return { result: 'Bust', net: -h.bet }
  if (blackjack && !natural(dealer)) return { result: 'Blackjack', net: h.bet * 1.5 }
  if (natural(dealer) && !blackjack) return { result: 'Lost', net: -h.bet }
  if (house > 21 || player > house) return { result: 'Won', net: h.bet }
  if (house === player) return { result: 'Push', net: 0 }
  return { result: 'Lost', net: -h.bet }
}

// Only use the up card and this player's cards to pick a move.
export function choose(p: Player, index: number, up: number): Choice {
  const { cards } = p.hands[index]
  const { total, soft } = value(cards)
  const shows = rank(up) === 0 ? 11 : points(up)
  const legal = moves(p, index)
  if (legal.includes('split') && [0, 7].includes(rank(cards[0]))) return 'split'
  if (
    legal.includes('double') &&
    (soft
      ? total === 18 && shows >= 3 && shows <= 6
      : total === 11 || (total === 10 && shows < 10) || (total === 9 && shows >= 3 && shows <= 6))
  )
    return 'double'
  if (soft) return total < 18 || (total === 18 && shows > 8) ? 'hit' : 'stand'
  if (total >= 17 || (shows <= 6 && total >= (shows < 4 ? 13 : 12))) return 'stand'
  return 'hit'
}
