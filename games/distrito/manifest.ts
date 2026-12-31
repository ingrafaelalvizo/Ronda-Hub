import { game } from '../common/manifest'
const copy = {
  tag: 'Storm-powered FPS',
  description:
    'Rain is your weapon. Stay in the open to charge up, swing across the docks on a storm cable and call lightning on your rivals. Hold the Storm Core for 40 seconds to win.',
  controls:
    'Click to engage. WASD moves, Shift sprints, C slides, Space jumps. Left mouse fires, right mouse aims, R reloads. Rain fills your charge. Hold Q for the storm grapple (25). F calls a Thunderstrike (100). G throws the core or your gadget. 1–4 pick a kit, Tab shows scores, M the map, O settings.',
  duration: '3 min',
}
const base = game(
  'distrito',
  'Rain District',
  2,
  10,
  copy,
  copy,
  {
    mode: [
      'Mode',
      'core|Storm Core · free for all',
      'hill|King of the hill · free for all',
      'ctf|Capture the flag',
      'team|Team deathmatch',
      'control|Uplink',
      'practice|Practice with bots',
    ],
    exercise: [
      'Practice objective',
      'core|Storm Core',
      'hill|King of the hill',
      'ctf|Capture the flag',
      'team|Team deathmatch',
      'control|Uplink',
    ],
    arena: ['District', 'port|Dock 04', 'rail|Central Station'],
    fill: [
      'Players',
      '0|Players only',
      '4|Fill to 4 with bots',
      '6|Fill to 6 with bots',
      '8|Fill to 8 with bots',
      '10|Fill to 10 with bots',
    ],
    bots: ['Bot difficulty', 'normal|Regular', 'easy|Recruit', 'hard|Veteran'],
  },
  '3d competitive',
)

export default {
  ...base,
  limits(o: Parameters<typeof base.limits>[0]): [number, number] {
    return o.mode !== 'practice' && Number(o.fill) > 0 ? [1, 10] : base.limits(o)
  },
}
