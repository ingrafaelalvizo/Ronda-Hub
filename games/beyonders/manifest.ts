import { game } from '../common/manifest'
const copy = {
  tag: 'Space opera',
  description:
    'Pick a side in a galactic war. Fly customizable ships, jump between six worlds, board suspicious freighters and beam down to huge planets. Play as a trooper, a cyborg, a saber-wielding Force user or a bounty hunter, alone or as one crew.',
  controls:
    "You start at your side's station. On foot: WASD moves, Shift runs, C crouches and Space jumps. Force wielders jump very high and hunters hold Space for the jetpack. Left mouse attacks, right mouse aims or blocks, and Q and G use your two powers. Guns heat up instead of running out: R cools yours, and pressing R again in the bright window cools it at once. E uses things, boards ships and helps downed friends up, 1 or X takes your weapon out or hides it, B puts your weapon down, N takes off your helmet, Z sits and V switches between first and third person. Holding H beams you up from a planet, or aboard the ship of your crew. In a ship: the mouse steers, W and S set the throttle, A and D roll, Shift boosts, C drifts, left mouse fires, right mouse launches a missile, T locks a target, R repairs and F leaves the seat. M opens the map, J your missions, I your gear, P the crew, U the wardrobe and F1 the help. The game settings let you change these keys.",
  duration: '20 min or open',
}
const base = game(
  'beyonders',
  'Beyonders',
  1,
  8,
  copy,
  copy,
  {
    goal: ['Campaign', 'open|Open galaxy', 'war|Galactic war'],
    rivalry: ['Fights between players', 'on|Rival factions', 'off|Off', 'full|Everyone'],
    danger: ['Danger', 'normal|Normal', 'easy|Relaxed', 'hard|Hard'],
  },
  '3d coop exploration versus',
)
export default { ...base, permissions: ['pointerLock'] }
