import { game } from '../common/manifest'
const copy = {
  tag: 'Ocean survival',
  description:
    'Hatch as one of 26 animals, hunt or ambush, follow migration routes and grow into a Prime specimen. Or dive as a human investigator and photograph wildlife from a research boat.',
  controls:
    'Use the mouse and WASD, Shift to sprint, Space to rise, Ctrl to dive and M for the map. Animals bite with left click and use abilities with right click. Q tracks food and migration, V toggles free look, F pins prey when you are 20% longer, X moves silently for an ambush, E hides or releases, R rests and Tab shows stats. As a human, F or right click swaps tools. Left click photographs or fires, E boards the boat or takes its wheel, WASD drives and Tab opens your journal.',
  duration: '10–40 min',
}
const base = game(
  'ocean',
  'OceanSurvival',
  1,
  12,
  copy,
  copy,
  {
    time: ['Session', '20|20 minutes', '10|10 minutes', '40|40 minutes', '0|Endless'],
    life: ['Wild animals', 'normal|Normal', 'calm|Calm', 'wild|Fierce'],
    pvp: ['Players can hunt players', 'on|Yes', 'off|No'],
  },
  '3d competitive exploration',
)
export default { ...base, permissions: ['pointerLock'] }
