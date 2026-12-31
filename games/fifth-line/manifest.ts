import type { Manifest } from '../../packages/game-sdk'
export default {
  id: 'fifth-line',
  name: 'Fifth Line',
  version: '2.0.0',
  protocol: 1,
  published: true,
  integration: 'native',
  cover: '/covers/fifth-line.webp',
  es: {
    tag: 'Acrobatic FPS',
    description: 'Swing between rooftops and hit shots in midair. Each elimination restores all five rounds.',
    controls:
      'WASD moves, Space jumps. Hold E or C to swing, A and D to steer. Shift slides or boosts, V dashes. Hold left click to fire, right click to scope. O toggles assist in settings. In practice use T for gates, Y for targets, B for duels and X to reset.',
    duration: '2–5 min',
  },
  en: {
    tag: 'Acrobatic FPS',
    description: 'Swing between rooftops and hit shots in midair. Each elimination restores all five rounds.',
    controls:
      'WASD moves, Space jumps. Hold E or C to swing, A and D to steer. Shift slides or boosts, V dashes. Hold left click to fire, right click to scope. O toggles assist in settings. In practice use T for gates, Y for targets, B for duels and X to reset.',
    duration: '2–5 min',
  },
  min: 2,
  max: 8,
  practice: true,
  lateJoin: true,
  spectator: false,
  devices: ['keyboard', 'mouse'],
  permissions: ['pointerLock'],
  capabilities: ['3d', 'practice', 'competitive'],
  settings: [
    {
      key: 'mode',
      label: 'Mode',
      choices: [
        { value: 'ffa', label: 'Free for all' },
        { value: 'teams', label: 'Team match' },
        { value: 'practice', label: 'Solo practice' },
      ],
    },
    {
      key: 'arena',
      label: 'Arena',
      choices: [
        { value: 'patio', label: 'Courtyard' },
        { value: 'puentes', label: 'The Bridges' },
        { value: 'luna', label: 'Moonlit bazaar' },
      ],
    },
    {
      key: 'duration',
      label: 'Time',
      choices: [2, 3, 5].map((value) => ({ value, label: value + ' min' })),
    },
  ],
  defaults: { mode: 'ffa', arena: 'patio', duration: 3 },
  validate: (o) =>
    Object.keys(o).length === 3 &&
    ['practice', 'ffa', 'teams'].includes(o.mode as string) &&
    ['patio', 'puentes', 'luna'].includes(o.arena as string) &&
    [2, 3, 5].includes(o.duration as number),
  limits: (o) => (o.mode === 'practice' ? [1, 1] : [2, 8]),
} satisfies Manifest
