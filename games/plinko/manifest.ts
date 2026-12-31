import { game } from '../common/manifest'

const info = {
  tag: 'Peg drop',
  duration: '1–4 min',
  description:
    'Aim your launcher and send a shower of marbles down the neon pegboard. Chase multipliers with $1,000 in play money, reset every match.',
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
    rounds: ['Match', '15|15 balls', '8|8 balls', '30|30 balls'],
  },
  'competitive casino',
)
plinko.lateJoin = false
export default plinko
