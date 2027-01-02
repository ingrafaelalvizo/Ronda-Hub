import type { Manifest } from '../../packages/game-sdk'
// Newcomers watch until the next round of these. Every other game takes them in right away.
const fixedRounds = [
  'hackathon',
  'costa',
  'mareas',
  'pacto',
  'aleta',
  'blackjack',
  'poker',
  'roulette',
  'plinko',
  'borough',
  'spectrum',
]
export function game(
  id: string,
  name: string,
  min: number,
  max: number,
  es: Manifest['es'],
  en: Manifest['en'],
  config: Record<string, string[]>,
  tags: string,
): Manifest {
  const settings = Object.entries(config).map(([key, [label, ...options]]) => ({
    key,
    label,
    choices: options.map((o) => {
      const [value, label] = o.split('|')
      return { value, label }
    }),
  }))
  const practice = settings.some((s) => s.key === 'mode' && s.choices.some((o) => o.value === 'practice'))
  return {
    id,
    name,
    min,
    max,
    es,
    en,
    protocol: 1,
    version: '1.0.0',
    published: true,
    integration: 'native',
    devices: ['keyboard', 'mouse'],
    permissions: id === 'distrito' ? ['pointerLock'] : [],
    cover: '/covers/' + id + '.webp',
    settings,
    practice,
    lateJoin: !fixedRounds.includes(id),
    spectator: fixedRounds.includes(id),
    capabilities: [...tags.split(' '), ...(practice ? ['practice'] : [])],
    defaults: Object.fromEntries(settings.map((s) => [s.key, s.choices[0].value])),
    validate: (o) =>
      Object.keys(o).length === settings.length &&
      settings.every((s) => s.choices.some((c) => c.value === o[s.key])),
    limits: (o) => (practice && o.mode === 'practice' ? [1, 1] : [min, max]),
  }
}
