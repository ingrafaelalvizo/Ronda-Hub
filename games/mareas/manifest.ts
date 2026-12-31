import { game } from '../common/manifest'
const text = {
  tag: 'Mini golf',
  description: 'Loops, cannons, ferries and whirlpools. Putt by the sea with friends, all at the same time.',
  controls:
    'Drag back anywhere and release to putt. Right drag turns the camera, wheel zooms. Arrows and Space also work.',
  duration: '5–15 min',
}
export default game(
  'mareas',
  'Tide Club',
  1,
  8,
  text,
  text,
  {
    holes: ['Round', '3|Quick round · 3', '6|Short course · 6', '9|Full course · 9'],
    course: ['Course', 'harbour|Sunny harbour', 'lighthouse|Storm lighthouse', 'garden|Glass garden'],
    party: ['Power-ups', 'off|Classic golf', 'on|Wacky power-ups'],
    bump: ['Ball collisions', 'on|Balls collide', 'off|Ghost balls'],
  },
  '3d competitive',
)
