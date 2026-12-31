import type { GoalReader } from './types'
import { money } from '../../../games/blackjack/rules'
import { options as moves, type Table as Poker } from '../../../games/poker/rules'
import { type Table as Roulette, wager } from '../../../games/roulette/rules'
import { type Match as Plinko, done } from '../../../games/plinko/rules'

export const poker: GoalReader = ({ state, id }) => {
  const s = state as Poker | undefined,
    p = s?.players.find((q) => q.id === id)
  let next = 'Use two private cards and five shared cards'
  if (s && p) {
    if (s.phase === 'result') next = s.over ? 'Check the final standings' : 'Continue to the next hand'
    else if (s.phase === 'runout') next = 'All in · watch the board'
    else if (s.players[s.actor] === p) {
      const { call, canRaise } = moves(s, p)
      next = call
        ? 'Call ' + money(call) + (canRaise ? ', raise or fold' : ' or fold')
        : 'Check to stay in for free'
    } else
      next = p.folded ? 'Watch the rest of the hand' : s.players[s.actor].name.slice(0, 18) + ' is playing'
  }
  return {
    win: 'Make the best five-card hand or get everyone to fold. Biggest stack wins.',
    next,
    progress: s && p ? 'Hand ' + s.round + '/' + s.rounds + ' · ' + money(p.bank) : undefined,
    controls: [
      ['Check / Call', 'Stay in for free or match the current bet.'],
      ['Raise to', 'Set your total for this betting round. All in risks the whole stack.'],
      ['Fold', 'Give up your hand and the chips you put in.'],
      ['D', 'The dealer button moves each hand. The two blinds post $10 and $20.'],
      ['Clock', 'In multiplayer, after 30 seconds you check if possible or fold.'],
    ],
    medals: [
      ['First pot', 'Profit on one hand.', !!p?.wins],
      ['Pressure', 'Raise twice in a match.', (p?.raises ?? 0) >= 2],
      ['Showdown', 'Win chips at showdown.', !!p?.showdowns],
    ],
  }
}
export const roulette: GoalReader = ({ state, id }) => {
  const s = state as Roulette | undefined,
    p = s?.players.find((q) => q.id === id)
  const next =
    s?.phase === 'result'
      ? s.over
        ? 'See final scores'
        : 'Continue to the next spin'
      : s?.phase === 'spin'
        ? 'Watch the ball settle'
        : p?.locked
          ? 'Waiting for other bets'
          : p && p.bank < 10
            ? 'Watch the other players'
            : p?.chips.length
              ? 'Flick the wheel or press Spin'
              : 'Drag a chip or pick one and tap the felt'
  return {
    win: 'Back the winning pocket. Beat $1,000 solo or finish with the most chips.',
    next,
    progress: s && p ? 'Spin ' + s.round + '/' + s.rounds + ' · ' + money(wager(p.chips)) : undefined,
    controls: [
      ['Chips', 'Click to stack or drag to place. Right-click to undo one chip.'],
      ['35 to 1', 'Pick a single number, including green zero.'],
      ['2 to 1', 'Pick one dozen or a column of 12 numbers.'],
      ['1 to 1', 'Color, parity or high / low. Zero loses outside bets.'],
      ['Spin', 'Lock bets. Shared tables spin when ready or after 45 seconds.'],
    ],
    medals: [
      ['On a roll', 'Profit from a spin.', !!p?.wins],
      ['Double coverage', 'Win two different bets on one spin.', !!p?.combo],
      ['Bullseye', 'Hit a single number.', !!p?.straight],
    ],
  }
}
export const plinko: GoalReader = ({ state, id }) => {
  const s = state as Plinko | undefined,
    p = s?.players.find((q) => q.id === id)
  const next = s?.over
    ? 'Check your final stack'
    : s && p && done(s, p)
      ? 'Waiting for the other players'
      : p?.active.length
        ? 'Follow your marbles to the bins'
        : 'Choose a chute and drop your first ball'
  return {
    win: 'Aim for high multipliers. Beat $1,000 solo or finish with the biggest stack.',
    next,
    progress: s && p ? p.sent + '/' + s.limit + ' · ' + money(p.bank) : undefined,
    controls: [
      ['Aim', 'Pick left, center or right. Each peg can bounce either way.'],
      ['Chips', 'Pick the stake for each marble.'],
      ['Wild', 'Larger edge prizes, smaller center prizes.'],
      ['Drop', 'Launch 1, 3 or 5. The bin multiplies the stake, including your original chips.'],
    ],
    medals: [
      ['Bounce back', 'Land on more than 1×.', !!p?.wins],
      ['Outer limits', 'Hit 3× or higher.', (p?.best ?? 0) >= 3],
      ['Hot streak', 'Profit on five drops in a match.', (p?.wins ?? 0) >= 5],
    ],
  }
}
