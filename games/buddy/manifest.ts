import { game } from '../common/manifest'
const copy = {
  tag: 'Ragdoll toybox',
  description:
    'Norbert is a plush crash-test dummy and he signed the waiver. Throw him around, drop pianos on him, set bees on him, then pet him better. One shared room, forty toys, up to eight friends, and one of you can be Norbert.',
  controls:
    'Move the mouse and hold left click to grab or use a toy. Flick and let go to throw. Right click swaps the side you shoot from. 1 to 9 or the wheel pick a toy, Q and E change the shelf. As Norbert: A and D run, W jumps, left click grabs and throws.',
  duration: 'Endless or 2 to 5 min',
}
const base = game(
  'buddy',
  'Poor Norbert',
  1,
  8,
  copy,
  copy,
  {
    mode: ['Mode', 'play|Playroom, endless', 'match|Mayhem match', 'norbert|Be Norbert, take turns'],
    time: ['Match length', '3|3 minutes', '2|2 minutes', '5|5 minutes'],
    toys: ['Playroom toys', 'earn|Earn them together', 'all|Everything unlocked'],
  },
  '3d physics coop competitive sandbox',
)
export default {
  ...base,
  limits: (o: Parameters<typeof base.limits>[0]): [number, number] =>
    o.mode === 'norbert' ? [2, 8] : [1, 8],
}
