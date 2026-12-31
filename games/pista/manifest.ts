import type { GameOptions, Manifest } from '../../packages/game-sdk'

const copy = {
  tag: 'Build, tune, race',
  description:
    'Build a toy car part by part, snap together a wild 3D track with your friends and race on it. Grand prix, time trials with ghosts, or a party where every round makes the track meaner.',
  controls:
    'W and S to drive, A and D to steer, Space to drift, Shift to boost, R to go back to the last checkpoint. Gamepads work too.',
  duration: '5–25 min',
}
const settings: Manifest['settings'] = [
  {
    key: 'mode',
    label: 'Mode',
    choices: [
      { value: 'grand', label: 'Grand prix' },
      { value: 'party', label: 'Track party' },
      { value: 'trial', label: 'Time trial' },
      { value: 'free', label: 'Free workshop' },
    ],
  },
  {
    key: 'races',
    label: 'Grand prix races',
    choices: [3, 1, 5].map((n) => ({ value: String(n), label: n === 1 ? '1 race' : n + ' races' })),
  },
  { key: 'laps', label: 'Laps', choices: [3, 2, 5].map((n) => ({ value: String(n), label: n + ' laps' })) },
  {
    key: 'rivals',
    label: 'Robot rivals',
    choices: [
      { value: 'fill', label: 'Fill the grid' },
      { value: 'two', label: 'Two robots' },
      { value: 'none', label: 'Friends only' },
    ],
  },
]
export const maxPlayers = 6
export const manifest: Manifest = {
  id: 'pista',
  name: 'Track Workshop',
  version: '2.0.0',
  protocol: 1,
  published: false, // replaced by Car Mechanic. Saved cars still reach Coast Rush
  integration: 'native',
  cover: '/covers/pista.webp',
  es: copy,
  en: copy,
  min: 1,
  max: maxPlayers,
  practice: false,
  lateJoin: true,
  spectator: false,
  devices: ['keyboard', 'mouse', 'gamepad'],
  permissions: [],
  capabilities: ['competitive', 'collaboration'],
  settings,
  defaults: { mode: 'grand', races: '3', laps: '3', rivals: 'fill' },
  validate: (o: GameOptions) =>
    Object.keys(o).length === settings.length &&
    settings.every((s) => s.choices.some((c) => c.value === o[s.key])),
  limits: () => [1, maxPlayers],
}
export default manifest
