import type { Manifest } from '../../packages/game-sdk'
import { available, titles, workshop } from './bench/choices'

const copy = {
  tag: 'Invention workshop',
  description:
    'Wire a clock, design a logic chip or launch a flying car. Share a workbench or reveal your inventions and vote for a favorite.',
  controls:
    'Place parts on the 3D bench or a chassis. Drag to align, R to rotate. Link matching sockets and run your machine. Switch to Wiring for a circuit diagram.',
  duration: 'Open ended',
}
// Repeated here because the hub loads every manifest and has no use for the factory itself.
export const names = [
  'First parcel',
  'Under the pipes',
  'Fair shares',
  'Red here, blue there',
  'Only the blue ones',
  'Boxes of four',
  'Lucky third',
  'Take turns',
  'Paper, then star',
  'Sticky business',
  'Weigh station',
  'Right on time',
  'Night shift',
  'Two orders at once',
  'Gift sets',
  'Grand opening',
]
const modes = [
  { value: 'workshop', label: 'Workshop · solo or co-op' },
  { value: 'showcase', label: 'Versus · invention showcase' },
  { value: 'team', label: 'Parcel factory · campaign' },
  { value: 'rush', label: 'Parcel factory · rush hour' },
  { value: 'vs', label: 'Parcel factory · race' },
  { value: 'sandbox', label: 'Parcel factory · free build' },
]
const missions = [
  { value: 0, label: 'Where we left off' },
  ...names.map((name, i) => ({ value: i + 1, label: `${i + 1}. ${name}` })),
]
const settings: Manifest['settings'] = [
  { key: 'mode', label: 'Activity', choices: modes },
  {
    key: 'world',
    label: 'World',
    choices: [
      { value: 'real', label: 'Real world' },
      { value: 'sci', label: 'Sci-fi' },
    ],
  },
  {
    key: 'project',
    label: 'Project',
    choices: Object.entries(titles).map(([value, label]) => ({ value, label })),
  },
  {
    key: 'seed',
    label: 'Starting point',
    choices: [
      { value: 'kit', label: 'Guided kit' },
      { value: 'demo', label: 'Working example' },
      { value: 'blank', label: 'Empty bench' },
    ],
  },
  {
    key: 'timer',
    label: 'Build timer',
    choices: [
      { value: '0', label: 'No timer' },
      ...['300', '600', '1200', '1800'].map((value) => ({ value, label: Number(value) / 60 + ' minutes' })),
    ],
  },
  { key: 'mission', label: 'Campaign level', choices: missions },
]
export const manifest: Manifest = {
  id: 'pulso',
  name: 'Circuit Works',
  es: copy,
  en: copy,
  version: '3.0.0',
  protocol: 1,
  published: true,
  integration: 'native',
  cover: '/covers/pulso.webp',
  min: 1,
  max: 4,
  practice: false,
  lateJoin: true,
  spectator: false,
  devices: ['mouse', 'keyboard'],
  permissions: [],
  capabilities: ['3d', '2d', 'competitive', 'collaboration', 'automation'],
  settings,
  defaults: Object.fromEntries(settings.map((s) => [s.key, s.choices[0].value])),
  validate: (o) =>
    Object.keys(o).length === settings.length &&
    settings.every((s) => s.choices.some((c) => c.value === o[s.key])) &&
    (!workshop(o.mode) || available(o.project, o.world)),
  limits: (o) => [o.mode === 'vs' || o.mode === 'showcase' ? 2 : 1, 4],
}
export default manifest
