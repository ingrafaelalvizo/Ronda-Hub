import { game } from '../common/manifest'
const text = {
  tag: 'Card game',
  duration: 'Free play',
  description:
    'Bring $1,000 in play money to the table. Beat the dealer solo or play with friends for as many deals as you like.',
  controls:
    'Add chips and press Deal. Hit takes another card. Stand keeps your total. Beat the dealer without going over 21. Double adds one card for twice your bet. Split a pair to play two hands.',
}
const blackjack = game(
  'blackjack',
  'Blackjack',
  1,
  6,
  text,
  text,
  {
    mode: ['Players', 'table|Friends', 'house|With two bots', 'practice|Solo vs dealer'],
  },
  'strategy competitive casino',
)
// Reserve two of the six felt positions when including bots.
blackjack.limits = (o) => [1, o.mode === 'practice' ? 1 : o.mode === 'house' ? 4 : 6]
export default blackjack
