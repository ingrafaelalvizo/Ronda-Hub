import { game } from '../common/manifest'
const copy = {
  tag: 'Co-op car repair',
  description:
    'Find faults by hand or plug in the garage computer for a complete scan. Swap engines, paint the car with a brush, pet the cat and turn the key to see how your repairs hold up.',
  controls:
    'WASD walks, mouse looks. Click to grab and hold to use. L highlights issues and N selects the next one. J opens Freestyle. G locates the computer, brush and props. Plug the cable into the front port for a live scan. Q puts things down, 1–3 is your belt, E opens the manual, F is x-ray, C crouches.',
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
