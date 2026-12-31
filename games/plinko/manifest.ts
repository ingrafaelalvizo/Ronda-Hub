import { game } from '../common/manifest'

const info = {
  tag: 'Peg drop',
  duration: 'Free play',
  description:
    'Send a shower of marbles down the neon pegboard. Chase multipliers with $1,000 in play money and unlimited drops.',
  controls:
    'Choose the stake per ball, pick a launch lane and press Drop. Switch between steady and wild payouts. Launch several balls at once and compare your total with friends.',
}
const plinko = game(
  'plinko',
  'Plinko',
  1,
  6,
  info,
  info,
  {
    mode: ['Players', 'table|Friends', 'practice|Solo'],
  },
  'competitive casino',
)
export default plinko
