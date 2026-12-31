import { game } from '../common/manifest'
const detail = {
  tag: 'Arcade racing',
  description:
    'Drift through three coastal circuits, bounce off launch pads and collect rockets, protective shields and pulse blasts. Beat the pack or race your ghost.',
  controls:
    'W accelerates, S brakes, A and D steer. Tap Space in a corner to drift. Shift fires nitro. F or the right stick button uses a pickup. C looks back, V changes the camera and R returns you to the road. A gamepad works too.',
  duration: '2–5 min',
}
export default game(
  'costa',
  'Coast Rush',
  1,
  8,
  detail,
  detail,
  {
    mode: ['Mode', 'race|Grand prix', 'practice|Time trial'],
    arena: ['Circuit', 'reef|Neon Straits', 'bay|Bayside', 'cliff|Clifftop'],
    laps: ['Laps', '2|Two laps', '3|Three laps', '1|One lap'],
    pickups: ['Race items', 'on|Item crates', 'off|Nitro only'],
    garage: ['Garage', 'stock|Stock vehicles', 'open|Workshop designs allowed'],
  },
  '3d competitive',
)
