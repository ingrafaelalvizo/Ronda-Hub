import type { Manifest } from '../../packages/game-sdk'
type Art = Pick<
  Manifest,
  'id' | 'name' | 'es' | 'en' | 'min' | 'max' | 'capabilities' | 'settings' | 'permissions'
>
export function art(data: Art): Manifest {
  const defaults = Object.fromEntries(data.settings.map((s) => [s.key, s.choices[0].value]))
  return {
    ...data,
    defaults,
    cover: '/covers/' + data.id + '.webp',
    version: '1.0.0',
    protocol: 1,
    published: true,
    integration: 'native',
    devices: ['mouse', 'touch'],
    practice: false,
    lateJoin: false,
    spectator: false,
    limits: () => [data.min, data.max],
    validate: (o) =>
      Object.keys(o).length === data.settings.length &&
      data.settings.every((s) => s.choices.some((c) => o[s.key] === c.value)),
  }
}
