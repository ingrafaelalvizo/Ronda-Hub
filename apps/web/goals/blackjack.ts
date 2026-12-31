import type { GoalReader } from './types'
import { choose, minimum, money, starting, value, type View } from '../../../games/blackjack/rules'

export const blackjack: GoalReader = ({ state, id, options, now }) => {
  const s = state as View | undefined
  const p = s?.players.find((q) => q.id === id)
  const current = s?.players.find((q) => q.id === s.who)
  const rounds = s?.rounds ?? Number(options.rounds || 5)
  const solo = s ? s.players.length === 1 : options.mode === 'practice'
  const win = solo
    ? 'Beat the dealer without going over 21. Finish ' + rounds + ' deals above ' + money(starting) + '.'
    : 'Beat the dealer without going over 21. Have the biggest stack after ' + rounds + ' deals.'
  let next = 'Set your bet with chips, then press Deal'
  let urgent: string | undefined
  if (s && p) {
    const left = Math.ceil((s.until - now) / 1000)
    if (s.phase === 'result')
      next = p.ready ? 'Wait for the table' : s.over ? 'See the final scores' : 'Press Next deal to continue'
    else if (!p.bet && p.bank < minimum) next = 'Watch the table · below minimum bet'
    else if (s.phase === 'bet') {
      if (p.bet) next = 'Wait for the other bets'
      else if (s.until && left <= 5) urgent = '$10 auto-bet in ' + Math.max(0, left) + 's'
    } else if (s.phase === 'deal') next = 'Check your cards against the dealer'
    else if (s.phase === 'dealer') next = 'Watch the dealer draw to 17'
    else if (current !== p) next = (current?.name.slice(0, 20) || 'Player') + ' is playing'
    else {
      const { total, soft } = value(p.hands[s.hand].cards)
      const hand = (soft ? 'soft ' : '') + total
      next = {
        hit: 'Hit to draw on ' + hand,
        stand: 'Stand to keep your ' + hand,
        double: 'Double for one last card on ' + hand,
        split: 'Split to play the pair as two hands',
      }[choose(p, s.hand, s.dealer[0])]
      if (s.until && left <= 5) urgent = 'Auto-stand in ' + Math.max(0, left) + 's'
    }
  }
  return {
    win,
    next,
    urgent,
    progress: s && p ? 'Deal ' + s.round + '/' + rounds + ' · ' + money(p.bank) : undefined,
    controls: [
      ['Chips', 'Add play money to your bet. Clear resets it.'],
      ['Deal', 'Commit $10–$500 for this deal.'],
      ['Hit', 'Draw a card. Aces count as 1 or 11.'],
      ['Stand', 'Keep this hand. Dealer stands on all 17s.'],
      ['Double', 'Match your bet for one last card.'],
      ['Split', 'Match your bet to separate a pair. Split aces get one card each.'],
    ],
    medals: [
      ['First win', 'Beat the dealer once.', !!p?.wins],
      ['Natural', 'Win with a two-card blackjack.', !!p?.naturals],
      ['Double down', 'Win a doubled hand.', !!p?.doubles],
    ],
  }
}
