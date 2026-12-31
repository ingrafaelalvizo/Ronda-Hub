import type { GameContext } from '../../packages/game-sdk'
import { match } from '../common/net'
import { rules } from './data'
import { Sim } from './sim'
import { captureCreature } from './save'

export default (ctx: GameContext) =>
  match(ctx, (r) => {
    const sim = new Sim(Math.floor(Math.random() * 1e6) + 1, r.options, (e, to) => {
      if (to) return ctx.emit(e, to)
      // Effects reach only the players close enough to notice them.
      const at = e as { x?: number; z?: number }
      if (at.x === undefined || at.z === undefined) return ctx.emit(e)
      for (const a of sim.animals)
        if (!a.bot && Math.abs(a.b.x - at.x) < 95 && Math.abs(a.b.z - at.z) < 95) ctx.emit(e, a.id)
    })
    const played = new Set<string>()
    const checkpoint = (id: string) => {
      const a = sim.byId.get(id)
      if (!ctx.saveCreature || !sim.live(a) || a.bot) return
      const saved = captureCreature(a)
      if (saved) ctx.saveCreature(id, saved)
    }
    const saveAll = () => {
      for (const id of r.pads.keys()) checkpoint(id)
    }
    let nextSave = 300
    return {
      rate: 3,
      join(p) {
        sim.join(p.id, p.name, played.has(p.id) ? undefined : ctx.loadCreature?.(p.id))
      },
      leave(id) {
        if (sim.byId.get(id)?.lives) played.add(id)
        checkpoint(id)
        sim.leave(id)
      },
      dispose: saveAll,
      action: (id, a) => sim.action(id, a),
      step(dt) {
        sim.tick(dt)
        if (sim.time >= nextSave) {
          nextSave = sim.time + 300
          saveAll()
        }
        if (sim.over !== undefined && sim.time - sim.over > rules.board) r.end(sim.scores())
      },
      view: (id) => sim.view(id),
      scores: () => sim.scores(),
    }
  })
