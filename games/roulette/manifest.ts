import { game } from '../common/manifest'

const info = {
  tag: 'European roulette',
  duration: '2–8 min',
  description:
    'Stack chips on a shared table, flick the wheel and follow the ball to its pocket. Each player starts with $1,000 in play money each match.',
  controls:
    'Pick or drag chips onto a number, color, dozen, column or outside bet. Right-click to take a chip back. Drag across the wheel or press Spin to lock in.',
}
const roulette = game(
  'roulette',
  'Roulette',
  1,
  6,
  info,
  info,
  {
    mode: ['Players', 'table|Shared table', 'practice|Solo'],
    rounds: ['Match', '5|Five spins', '3|Three spins', '10|Ten spins'],
  },
  'competitive casino 3d',
)
roulette.lateJoin = false
export default roulette
