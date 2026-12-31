import type { Manifest } from '../../packages/game-sdk'
const copy = {
  tag: 'Portal puzzles',
  description:
    'Explore a runaway laboratory with portals, bent gravity and echoes of your own past. Solo or with up to three friends.',
  controls:
    'A/D to move, Space to jump, mouse to aim. Left and right click place portals. Q records an echo, E grabs and pulls. Gamepad works too.',
  duration: '2–5 min per chamber',
}
const modes = [
  { value: 'campaign', label: 'Campaign, one to four explorers' },
  { value: 'race', label: 'Race, same chamber side by side' },
  { value: 'party', label: 'Party, short chaotic arenas' },
  { value: 'sandbox', label: 'Sandbox, build your own chamber' },
]
const rounds = [3, 5, 7]
export const manifest: Manifest = {
  id: 'paradox',
  name: 'Paradox Lab',
  version: '2.0.0',
  protocol: 1,
  published: true,
  integration: 'native',
  cover: '/covers/paradox.webp',
  es: copy,
  en: copy,
  min: 1,
  max: 4,
  practice: false,
  lateJoin: true,
  spectator: false,
  devices: ['keyboard', 'mouse', 'gamepad'],
  permissions: [],
  capabilities: ['3d', 'cooperative', 'competitive', 'collaboration', 'history'],
  settings: [
    { key: 'mode', label: 'Mode', choices: modes },
    {
      key: 'rounds',
      label: 'Rounds in race and party',
      choices: rounds.map((value) => ({ value, label: String(value) })),
    },
  ],
  defaults: { mode: 'campaign', rounds: 3 },
  validate: (o) =>
    Object.keys(o).length === 2 &&
    modes.some((m) => m.value === o.mode) &&
    rounds.includes(o.rounds as number),
  limits: (o) => [o.mode === 'race' || o.mode === 'party' ? 2 : 1, 4],
}
export default manifest
