import { game } from '../common/manifest'
const copy = {
  tag: 'Steal the files',
  description:
    'Everyone hides eight files on a small network. Break into your rivals machine by machine, steal their files and kick thieves out of yours. Most files when time runs out wins.',
  controls:
    'Select a machine. Press T for its terminal or open Files and Firewall. Type help for commands. Esc returns to the map. Space starts the selected action. F kicks out a thief. G fires your gadget.',
  duration: '5 min',
}
export const manifest = game(
  'hackathon',
  'Hackathon',
  1,
  4,
  copy,
  copy,
  {
    chairs: [
      'Players, with bots filling in',
      '3|Fill to 3 with bots',
      '0|Players only',
      '2|Fill to 2 with bots',
      '4|Fill to 4 with bots',
    ],
    bots: ['Bot skill', 'normal|Normal', 'chill|Relaxed', 'sharp|Sharp'],
  },
  'versus competitive puzzle programming',
)
const limits = manifest.limits
manifest.limits = (o) => (o.chairs === '0' ? [2, 4] : limits(o))
export default manifest
