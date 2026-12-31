import { game } from '../common/manifest'
const copy = {
  tag: 'Co-op car repair',
  description:
    'Take broken cars apart with your own two hands, swap whole engines and beat the clock. Then turn the key. Do it right and the car purrs away. Miss one bolt and you get to watch what happens.',
  controls:
    'WASD walks, mouse looks. Left mouse grabs. Hold it and move the mouse to turn, pull, pump and pour. Q puts things down, 1 to 3 is your belt, E opens the manual, F is x-ray, C crouches.',
  duration: '8–40 min',
}
const base = game(
  'mechanic',
  'Car Mechanic',
  1,
  6,
  copy,
  copy,
  {
    shift: ['Shift', '3|3 cars', '1|1 engine swap', '5|5 cars'],
    level: ['Difficulty', 'normal|Mechanic', 'easy|Apprentice, more time', 'hard|Master, tight clock'],
    roles: ['Co-op jobs', 'on|A different job each', 'off|Everyone does everything'],
  },
  '3d coop simulation',
)
export default { ...base, permissions: ['pointerLock'] }
