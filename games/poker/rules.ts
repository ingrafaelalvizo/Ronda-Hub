import type { Stack } from '../casino/score'
export const streets = ['Pre-flop', 'Flop', 'Turn', 'River']
export const categories = [
  'High card',
  'One pair',
  'Two pair',
  'Three of a kind',
  'Straight',
  'Flush',
  'Full house',
  'Four of a kind',
  'Straight flush',
]
export const pip = (card: number) => (card % 13 === 0 ? 14 : (card % 13) + 1)

// A category followed by five base-15 kickers compares lexicographically, including ties.
function evaluate(cards: number[]) {
  const ranks = cards.map(pip).sort((a, b) => b - a)
  const grouped = [...new Set(ranks)]
    .map((n) => ({ n, count: ranks.filter((r) => n === r).length }))
    .sort((a, b) => b.count - a.count || b.n - a.n)
  const flush = cards.length === 5 && cards.every((c) => Math.floor(c / 13) === Math.floor(cards[0] / 13))
  const wheel = grouped.length === 5 && ranks[0] === 14 && ranks[1] === 5
  const straight = grouped.length === 5 && (wheel || ranks[0] - ranks[4] === 4)
  const first = grouped[0].count,
    second = grouped[1]?.count
  const category =
    straight && flush
      ? 8
      : first === 4
        ? 7
        : first === 3 && second === 2
          ? 6
          : flush
            ? 5
            : straight
              ? 4
              : first === 3
                ? 3
                : first === 2 && second === 2
                  ? 2
                  : first === 2
                    ? 1
                    : 0
  const values = straight ? [wheel ? 5 : ranks[0]] : grouped.map((g) => g.n)
  let score = category
  for (let i = 0; i < 5; i++) score = score * 15 + (values[i] ?? 0)
  return {
    score,
    category,
    title: category === 8 && values[0] === 14 ? 'Royal flush' : categories[category],
    cards,
  }
}
export function best(cards: number[]): ReturnType<typeof evaluate> {
  if (cards.length <= 5) return evaluate(cards)
  let result = evaluate(cards.slice(0, 5))
  for (let i = 0; i < cards.length - 4; i++)
    for (let j = i + 1; j < cards.length - 3; j++)
      for (let k = j + 1; k < cards.length - 2; k++)
        for (let l = k + 1; l < cards.length - 1; l++)
          for (let m = l + 1; m < cards.length; m++) {
            const next = evaluate([cards[i], cards[j], cards[k], cards[l], cards[m]])
            if (next.score > result.score) result = next
          }
  return result
}

export type Seat = Stack & {
  cards: number[]
  committed: number
  bet: number
  actedAt: number
  folded: boolean
  label: string
  award: number
  ready: boolean
  raises: number
  showdowns: number
}
export type Table = {
  players: Seat[]
  board: number[]
  street: number
  round: number
  rounds: number
  turn: number
  dealer: number
  actor: number
  until: number
  phase: 'play' | 'runout' | 'result'
  over: boolean
  price: number
  raiseBy: number
}
export function options(s: Table, p: Seat) {
  const call = Math.min(p.bank, Math.max(0, s.price - p.bet)),
    max = p.bet + p.bank
  const min = Math.min(max, s.price + s.raiseBy)
  const canRaise =
    max > s.price &&
    (p.actedAt < 0 || s.price - p.actedAt >= s.raiseBy) &&
    s.players.some((q) => q !== p && !q.folded && q.bank > 0)
  return { call, min, max, canRaise }
}
export function awards(players: Seat[], dealer: number, board: number[]) {
  const ranks = players.map((p) => (p.folded ? -1 : best([...p.cards, ...board]).score))
  const paid = players.map(() => 0)
  const levels = [...new Set(players.map((p) => p.committed))].sort((a, b) => a - b)
  let lower = 0
  // Each new contribution level becomes a side pot. Split odd chips left of the dealer first.
  for (const level of levels) {
    if (!level) continue
    const inPot = players
      .map((_, i) => (i + dealer + 1) % players.length)
      .filter((i) => players[i].committed >= level)
    const pot = (level - lower) * inPot.length
    lower = level
    const top = Math.max(...inPot.map((i) => ranks[i]))
    const winners = inPot.filter((i) => ranks[i] === top)
    winners.forEach(
      (i, n) => (paid[i] += Math.floor(pot / winners.length) + Number(n < pot % winners.length)),
    )
  }
  return paid
}
