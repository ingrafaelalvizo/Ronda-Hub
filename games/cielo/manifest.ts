import { game } from '../common/manifest'
const copy = {
  tag: 'Jet combat',
  description:
    'Dogfight over sea arches or a lava caldera. Pick one of three jets, outfly your friends, protect a transport, or earn medals in six solo missions.',
  controls:
    'Click to steer with the mouse or use the arrows. W/S throttle, Shift afterburner, X brake and drift, Q/R roll. Space or left click fires, E missile, C swap, G special, F flares, T target, B rear view. Hold Z to zoom or V for radar. O opens flight settings.',
  duration: '3 min',
}
export default game(
  'cielo',
  'Skybreak',
  2,
  12,
  copy,
  copy,
  {
    mode: ['Mode', 'duel|Free for all', 'teams|Squadrons', 'escort|Escort', 'practice|Solo scramble'],
    arena: ['Theater', 'lagoon|Archipelago', 'sunset|Caldera'],
  },
  '3d competitive',
)
