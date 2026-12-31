import { game } from '../common/manifest'

const info = {
  tag: 'Texas Hold’em',
  duration: 'Free play',
  description:
    'Play no-limit Texas Hold’em with friends or the house regulars. Lose your last chip and you’ll revive with $1,000 next hand.',
  controls:
    'Check or call to stay in. Raise to put pressure on the table, or fold. Make the best five cards from two private cards and five shared cards.',
}
const poker = game(
  'poker',
  'Poker',
  1,
  6,
  info,
  info,
  {
    mode: [
      'Players',
      'table|Friends · bots if solo',
      'fill|Fill empty seats with bots',
      'practice|Solo vs three bots',
    ],
  },
  'competitive strategy casino',
)
export default poker
