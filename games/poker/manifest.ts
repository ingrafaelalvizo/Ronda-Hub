import { game } from '../common/manifest'

const info = {
  tag: 'Texas Hold’em',
  duration: '4–20 min',
  description:
    'Play no-limit Texas Hold’em with friends or take on the house regulars. Everyone gets $1,000 in play money each match.',
  controls:
    'Check or call to stay in. Raise to put pressure on the table, or fold. Make the best five cards from two private cards and five shared cards. Highest stack wins.',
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
    rounds: ['Match', '5|Five hands', '3|Three hands', '10|Ten hands'],
  },
  'competitive strategy casino',
)
poker.lateJoin = false
export default poker
