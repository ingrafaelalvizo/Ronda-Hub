import { game } from '../common/manifest'

const info = {
  tag: 'European roulette',
  duration: 'Free play',
  description:
    'Stack chips on a shared table, flick the wheel and follow the ball to its pocket. Start with $1,000 in play money and spin as long as you like.',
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
  },
  'competitive casino 3d',
)
export default roulette
