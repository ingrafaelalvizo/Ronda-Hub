import { money } from '../blackjack/rules'
export type Stack = {
  id: string
  name: string
  avatar: number
  bank: number
  away: boolean
  bot?: boolean
  wins: number
}
export function scores(players: Stack[], unit: string) {
  const seated = players.filter((p) => !p.away)
  const best = seated.length > 1 ? Math.max(...seated.map((p) => p.bank)) : 1001
  return seated
    .filter((p) => !p.bot)
    .sort((a, b) => b.bank - a.bank)
    .map((p) => ({
      id: p.id,
      points: p.bank,
      detail:
        money(p.bank) +
        ' play money · ' +
        p.wins +
        ' ' +
        unit +
        (p.wins === 1 ? '' : 's') +
        ' won' +
        (p.bank >= best ? ' · Top stack' : ''),
    }))
}
