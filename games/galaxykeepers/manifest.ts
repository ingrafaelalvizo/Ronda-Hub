import { game } from '../common/manifest'
const copy = {
  tag: 'Co-op space salvage',
  description:
    'Crew a rusty ship across an open star system. Search dark facilities for scarce loot, keep each other alive and pay the Guild before your cycles run out. Pirates occasionally ambush Hardcore flights.',
  controls:
    'WASD moves, Shift runs, C crouches, Space jumps. Hold it with a direction to boost as Quiller. J opens emotes and U changes your suit aboard. Z scans nearby valuables. Press E at the ship’s weapon bench to buy any weapon. R holsters or draws. Left mouse attacks. Guns recharge when empty or holstered. Q uses a skill. Right mouse also works for heroes other than Quiller. E interacts, G drops, F toggles the flashlight, which charges aboard ship, M opens the map, V changes view. In space, B controls paint, guns and turret seats. Find sticks and bats inside facilities. Hold E to revive a downed crewmate within 30 seconds. Dead players can only watch. Revive them at Halo Bazaar Supplies for 67 credits, or free if you drag their body aboard with E. Chasm falls are permanent. Left mouse fires ship guns, E leaves the seat.',
  duration: '15–60 min',
}
const base = game(
  'galaxykeepers',
  'GalaxyKeepers',
  1,
  8,
  copy,
  copy,
  {
    contract: ['Contract', '3|Standard · 3 quotas', '1|Short · 1 quota', '99|Endless'],
    crew: ['AI crewmates', '5|Fill the crew to 5', '3|Fill the crew to 3', '0|None'],
    danger: ['Danger', 'normal|Normal', 'easy|Relaxed', 'hard|Hardcore'],
  },
  '3d coop exploration',
)
export default { ...base, permissions: ['pointerLock'] }
