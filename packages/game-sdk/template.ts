import type { GameContext, GameServer, Manifest } from './index'
import { z } from 'zod'

// Copy into a new games/<id> directory before developing a new module.
export const template: Manifest = {
  id: 'example',
  name: 'Ejemplo',
  published: false,
  protocol: 1,
  version: '0.1.0',
  integration: 'native',
  cover: '',
  min: 1,
  max: 2,
  practice: false,
  lateJoin: false,
  spectator: false,
  devices: ['mouse'],
  permissions: [],
  capabilities: [],
  settings: [],
  defaults: {},
  es: { tag: 'Prueba', description: 'Haz clic para terminar.', controls: 'Ratón', duration: 'Libre' },
  en: { tag: 'Test', description: 'Click to finish.', controls: 'Mouse', duration: 'Free' },
  limits: () => [1, 2],
  validate: (o) => Object.keys(o).length === 0,
}
const input = z.object({ type: z.literal('done') }).strict()
export function createExample(ctx: GameContext): GameServer {
  const joined = new Set<string>()
  let closed = false
  return {
    join: (p) => {
      joined.add(p.id)
      ctx.changed()
    },
    leave: (id) => {
      joined.delete(id)
      ctx.changed()
    },
    action(id, data) {
      if (closed || !joined.has(id) || !input.safeParse(data).success) return
      closed = true
      ctx.finish([{ id, points: 1, detail: 'Clic' }])
    },
    view: (id) => ({ joined: joined.has(id) }),
    dispose: () => {
      closed = true
      joined.clear()
    },
  }
}
