import type { GameContext, GameServer, Player } from '../../packages/game-sdk'
import { Sim } from './sim'

// Movement, flight and shots carry more than the shared pad packet, so this game reads raw actions itself.
export default (ctx: GameContext): GameServer => {
  const sim = new Sim(Math.floor(Math.random() * 1e6) + 1, ctx.options, {
    emit: (e, to) => ctx.emit(e, to),
    save: (doc) => ctx.save(doc),
    load: () => ctx.load(),
    loadPilot: (id) => ctx.loadCreature?.(id),
    savePilot: (id, pilot) => ctx.saveCreature?.(id, pilot),
  })
  let beat = 0,
    closed = false
  return Object.assign(
    {
      join(p: Player) {
        sim.join(p.id, p.name)
        ctx.changed()
      },
      leave(id: string) {
        sim.leave(id)
        ctx.changed()
      },
      action(id: string, d: Parameters<Sim['action']>[1]) {
        if (!closed) sim.action(id, d)
      },
      tick(dt: number) {
        if (closed) return
        sim.tick(dt)
        if (++beat % 3 === 0) ctx.changed()
        if (sim.over && sim.time - sim.over.t > 15) {
          closed = true
          sim.save()
          ctx.finish(sim.scores())
        }
      },
      view: (id: string) => sim.view(id),
      scores: () => sim.scores(),
      dispose() {
        if (!closed) sim.save()
        closed = true
      },
    } satisfies GameServer,
    { sim },
  )
}
