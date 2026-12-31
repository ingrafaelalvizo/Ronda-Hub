import { game } from '../common/manifest'
const info = {
  tag: 'Survival',
  description:
    'Divers repair beacons and race for the boat. One friend is the shark. Swim quietly, hide in kelp, drag friends to safety, or breach out of the water and scare everyone.',
  controls:
    'WASD or hold the left mouse button to swim, C sprint, Shift quiet. Diver: E repair, revive, carry, Q harpoon, Space decoy, F raft. Shark: E bite, Q dive, Space charge or breach, F sonar.',
  duration: '3 min',
}
export default game(
  'aleta',
  'Reef Rescue',
  2,
  10,
  info,
  info,
  {
    mode: ['Shark', 'rotate|Rotate each round', 'host|Host hunts', 'practice|Solo vs bots'],
    arena: ['Lagoon', 'reef|Sunrise Atoll', 'wreck|Wreck Bay'],
    bots: ['Bot skill', 'normal|Normal', 'easy|Easy', 'hard|Fierce'],
    mates: ['Bot divers', 'none|None', 'two|Add two', 'four|Add four'],
    training: ['Solo role', 'crew|Rescue diver', 'shark|Reef shark'],
  },
  '3d competitive',
)
