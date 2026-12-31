import { game } from '../common/manifest'
const text = {
  tag: 'Property trading',
  duration: '6–15 min',
  description:
    'Open a living board of a tiny harbor town. Pick a ferry die, buy the waterfront, bid, bargain and fool your friends.',
  controls:
    'Click one of the dice to sail, then buy the lot or pass it to auction. Click any lot for its card, upgrades and offers. While others play, call their next sail and join auctions.',
}
export default game(
  'borough',
  'Harbor Holdings',
  2,
  6,
  text,
  text,
  {
    mode: ['Players', 'table|Friends', 'crew|Friends and bots', 'practice|Practice with bots'],
    rounds: ['Season', '10|10 tides', '16|16 tides', '24|24 tides'],
  },
  'strategy competitive',
)
