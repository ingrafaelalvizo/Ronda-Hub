import type { GameContext } from '../../packages/game-sdk'
import { match } from '../common/net'
import { Sim } from './sim'

type Save = { version: 1; fund: number; best: Record<string, number>; legacy?: unknown }
export default (ctx: GameContext) =>
  match(ctx, (r) => {
    const raw = ctx.load() as Partial<Save> | undefined
    const known = !!raw && typeof raw === 'object' && raw.version === 1
    const old: Save = {
      version: 1,
      fund: known && Number.isFinite(raw.fund) ? raw.fund! : 0,
      best: known && raw.best && typeof raw.best === 'object' ? raw.best : {},
      ...(known ? (raw.legacy === undefined ? {} : { legacy: raw.legacy }) : raw ? { legacy: raw } : {}),
    }
    const sim = new Sim(
      Math.floor(Math.random() * 1e6) + 1,
      r.options,
      (e, who) => ctx.emit(e, who),
      old.fund,
    )
    sim.staffShift()
    let saved = false
    return {
      rate: 3,
      join: (p) => sim.join(p.id, p.name),
      leave: (id) => sim.leave(id),
      action: (id, a) => sim.action(id, a),
      step(dt) {
        sim.tick(dt, (id) => r.pad(id).keys)
        if (sim.over && !saved) {
          saved = true
          const key = [r.options.shift, r.options.level].join()
          ctx.save({
            ...old,
            fund: Math.min(500, Math.round(sim.earned * 0.12)),
            best: { ...old.best, [key]: Math.max(Number(old.best[key]) || 0, sim.over.stars) },
          } satisfies Save)
        }
        if (sim.over && sim.phaseT > 16) r.end(sim.scores())
      },
      view: (id) => sim.view(id),
      scores: () => sim.scores(),
    }
  })
