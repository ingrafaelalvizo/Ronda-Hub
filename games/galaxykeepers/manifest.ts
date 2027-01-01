import { game } from '../common/manifest'
const copy = {
  tag: 'Co-op space horror',
  description:
    'Crew a rusty ship across an open star system. Search dark facilities for loot, and expect worse company the deeper you go. Keep each other alive and pay the Guild before your cycles run out.',
  controls:
    'WASD moves, Shift runs, C crouches, Space jumps. Left mouse attacks, and right mouse looks through the rifle scope. R reloads, and Q holsters or draws. Rounds are limited: buy a weapon and ammo packs at the weapon bench aboard, and every departure tops up empty guns for free. Shots, blades and mines also hurt crewmates unless the room turns friendly fire off. F toggles your light: the flashlight charges aboard the ship, weapon lights never run out. E interacts, G drops, Z scans for loot, T pings the crew. The teleporter aboard the ship moves one person every 60 seconds: recall someone at random, or send yourself to a random room inside. M opens the map, or the computer for Tech on the ground. J opens emotes, U changes your suit aboard, L shows achievements, V changes view. In space, B controls paint, guns and turret seats, and flying close to a world lands the ship. Hold E to revive a downed crewmate within 30 seconds. Drag a body aboard for a free revival at Halo Bazaar, or pay 67 credits there. Chasm falls are permanent.',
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
    friendly: ['Friendly fire', 'on|On', 'off|Off'],
  },
  '3d coop exploration',
)
export default { ...base, permissions: ['pointerLock'] }
