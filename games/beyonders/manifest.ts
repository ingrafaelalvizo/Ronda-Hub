import { game } from '../common/manifest'
const copy = {
  tag: 'Space opera',
  description:
    'Pick a side in a galactic war. Fly customizable ships, jump between six worlds, board suspicious freighters and beam down to huge planets. Play as a trooper, a cyborg, a saber-wielding Force user or a bounty hunter, alone or as one crew.',
  controls:
    'In a ship: the mouse steers, W and S set the throttle, A and D roll, and a double tap rolls out of the way. Shift boosts, C drifts, left mouse fires, right mouse launches a missile at a locked target, T locks a target, R repairs, Z flies by itself and M opens the galaxy map for a hyperspace jump. H hails a ship, and holding E boards, docks or beams down. V switches between cockpit and chase view and F leaves the seat. On foot: WASD moves, Shift runs, C crouches and Space jumps. Force wielders jump very high and hunters hold Space for the jetpack. Left mouse attacks, right mouse aims or blocks, Q and G use your two powers, R reloads, E interacts and holding H beams you up to your ship. J opens your missions, U the wardrobe and P the crew.',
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
