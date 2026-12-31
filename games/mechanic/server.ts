import type { GameContext, GameServer } from '../../packages/game-sdk'
import { match } from '../common/net'
import { Sim } from './sim'

type Save = { version: 1; best: Record<string, number>; legacy?: unknown }
// Old or unknown documents stay under `legacy`.
export function readSave(doc: unknown): Save {
  const d = doc as Partial<Save> | null | undefined
  if (d && typeof d === 'object' && d.version === 1 && d.best && typeof d.best === 'object')
    return {
      version: 1,
      best: Object.fromEntries(Object.entries(d.best).filter(([, v]) => Number.isFinite(v))),
      ...(d.legacy === undefined ? {} : { legacy: d.legacy }),
    }
  return { version: 1, best: {}, ...(doc ? { legacy: doc } : {}) }
}
export default (ctx: GameContext): GameServer => {
  let sim!: Sim
  const save = readSave(ctx.load()),
    slot = `${ctx.options.shift}/${ctx.options.level}`
  const game = match(ctx, (r) => {
    sim = new Sim(
      Math.floor(Math.random() * 1e6) + 1,
      r.options,
      (e, to) => ctx.emit(e, to),
      save.best[slot] ?? 0,
    )
    let kept = false
    return {
      rate: 3,
      join: (p) => sim.join(p.id, p.name),
      leave: (id) => sim.leave(id),
      step(dt) {
        sim.tick(dt)
        if (sim.s.phase === 'end' && !kept) {
          kept = true
          if (sim.money > (save.best[slot] ?? 0)) {
            save.best[slot] = sim.money
            ctx.save(save)
          }
        }
        if (sim.over) r.end(sim.scores())
      },
      view: (id) => sim.view(id),
      scores: () => sim.scores(),
    }
  })
  const lead = game.action
  return {
    ...game,
    action(id, d) {
      if (d && typeof d === 'object' && !Array.isArray(d)) {
        const a = d as Record<string, unknown>
        // Hand moves carry numbers and lists that the shared packet does not have.
        if (typeof a.type === 'string' && a.type !== 'input') return sim.message(id, a)
      }
      lead(id, d)
    },
  }
}
