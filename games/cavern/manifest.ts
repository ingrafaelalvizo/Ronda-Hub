import { game } from '../common/manifest'
const copy = {
  tag: 'How deep can you go?',
  description:
    'A cave that is different every time and has no bottom. Climb, crawl and dive with friends, mine glowing diamonds, test your gear and come back with a record. Or do not come back.',
  controls:
    'Move with WASD and the mouse. Shift runs, Space jumps and C gets low. Hold E to use things, left click to use your tool and T to test gear. F is the lamp, R changes its battery, X the mask, V shouts, G draws a chalk arrow and Tab opens your pack.',
  duration: 'Until you end the trip',
}
const base = game(
  'cavern',
  'Hollowdeep',
  1,
  8,
  copy,
  copy,
  {
    danger: ['The cave', 'normal|Dangerous', 'calm|Gentle', 'hard|Merciless'],
    death: ['When a friend dies', 'gone|They are gone', 'camp|They return at the next camp'],
    kit: ['Equipment', 'full|Full kit', 'light|Almost nothing'],
  },
  '3d coop exploration',
)
export default { ...base, permissions: ['pointerLock'] }
