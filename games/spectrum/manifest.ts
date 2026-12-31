import { game } from '../common/manifest'
const text = {
  tag: 'Card game',
  duration: '3–12 min',
  description:
    'Shed your hand across two living currents. Stack attacks, jump in out of turn, charge a surge and call your last card before a friend catches you.',
  controls:
    'Drag a card onto a matching current, or click it twice. Match both currents with a number to play again. Draw to pass. Jump in any time with an identical card. The first empty hand wins.',
}
export default game(
  'spectrum',
  'Color Current',
  2,
  8,
  text,
  text,
  {
    mode: [
      'Players',
      'table|Friends',
      'house|Friends and bots',
      'teams|Two teams',
      'practice|Against the house',
    ],
    deal: ['Starting cards', '7|Seven', '5|Five', '10|Ten'],
    rounds: ['Match', '1|One round', '3|Best of three', '5|Best of five'],
  },
  'strategy competitive',
)
