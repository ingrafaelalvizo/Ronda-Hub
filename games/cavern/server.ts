import type { GameContext, GameServer } from '../../packages/game-sdk'
import type { Opts } from './data'
import { Sim } from './sim'

// Movement carries a sequence of steps, so this game reads raw actions itself.
export default (ctx: GameContext): GameServer => {
  const sim = new Sim(Math.floor(Math.random() * 2 ** 31), ctx.options as Opts, (e, to) => ctx.emit(e, to), ctx.load())
  let beat = 0,
    closed = false,
    saved = false
  const save = () => {
    if (saved || !sim.all.size) return
    saved = true
    ctx.save(sim.doc())
  }
  return Object.assign<GameServer, { sim: Sim }>({
    join(p) {
      sim.join(p.id, p.name)
      ctx.changed()
    },
    leave(id) {
      sim.leave(id)
      ctx.changed()
    },
    action(id, d) {
      if (!closed) sim.action(id, d)
    },
    tick(dt) {
      if (closed) return
      sim.tick(dt)
      if (++beat % 3 === 0) ctx.changed()
      if (sim.over && sim.time - sim.over.at > 15) {
        closed = true
        save()
        ctx.finish(sim.scores())
      }
    },
    view: (id) => sim.view(id),
    scores: () => sim.scores(),
    dispose() {
      if (!closed) save()
      closed = true
    },
  }, { sim })
}
