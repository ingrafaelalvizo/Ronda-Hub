import { game } from '../common/manifest'
const text = {
  tag: 'Card game',
  duration: '2–15 min',
  description:
    'Bring $1,000 in play money to the table. Beat the dealer solo or compete with friends for the biggest stack. Chips reset every match.',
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
    rounds: ['Match', '5|Five deals', '3|Three deals', '10|Ten deals'],
  },
  'strategy competitive',
)
// Reserve two of the six felt positions when including bots.
blackjack.limits = (o) => [1, o.mode === 'practice' ? 1 : o.mode === 'house' ? 4 : 6]
export default blackjack
