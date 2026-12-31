import type { Manifest } from '../../packages/game-sdk'
export default {
  id: 'studio16',
  name: 'Studio 16',
  version: '2.0.0',
  protocol: 1,
  published: true,
  integration: 'native',
  cover: '/studio.webp',
  es: {
    tag: 'Music',
    description:
      'Record with friends or play a live concert. Vote for a song, follow your part and take a solo.',
    controls:
      'In Free play select a track and record. In Live concert choose your instrument and difficulty, then vote. Play D F J K or tap lanes. Hold long notes until the tail reaches the line. On Very hard, tap circles as the rings meet and drag along curved notes. Improvise during your solo.',
    duration: 'Open or 1–5 min',
  },
  en: {
    tag: 'Music',
    description:
      'Record with friends or play a live concert. Vote for a song, follow your part and take a solo.',
    controls:
      'In Free play select a track and record. In Live concert choose your instrument and difficulty, then vote. Play D F J K or tap lanes. Hold long notes until the tail reaches the line. On Very hard, tap circles as the rings meet and drag along curved notes. Improvise during your solo.',
    duration: 'Open or 1–5 min',
  },
  min: 1,
  max: 6,
  practice: false,
  lateJoin: true,
  spectator: false,
  devices: ['keyboard', 'mouse'],
  permissions: ['microphone', 'midi'],
  capabilities: ['audio', 'collaboration', 'history'],
  settings: [
    {
      key: 'mode',
      label: 'Mode',
      choices: [
        { value: 'free', label: 'Free play' },
        { value: 'concert', label: 'Live concert' },
      ],
    },
    {
      key: 'arrangement',
      label: 'Concert length',
      choices: [
        { value: 'short', label: 'Short set · opening theme + solos' },
        { value: 'score', label: 'Full MIDI arrangement + solos' },
      ],
    },
    {
      key: 'bars',
      label: 'New loop length',
      choices: [2, 4, 8].map((value) => ({ value, label: value + ' bars' })),
    },
  ],
  defaults: { mode: 'free', bars: 8, arrangement: 'short' },
  validate: (o) =>
    Object.keys(o).every((k) => k === 'mode' || k === 'bars' || k === 'arrangement') &&
    (o.arrangement === undefined || o.arrangement === 'short' || o.arrangement === 'score') &&
    (o.mode === undefined || o.mode === 'free' || o.mode === 'concert') &&
    [2, 4, 8].includes(o.bars as number),
  limits: () => [1, 6],
} satisfies Manifest
