import type { GameContext } from '../../packages/game-sdk'
import { match } from '../common/net'
import { Sim } from './sim'

export default (ctx: GameContext) =>
  match(ctx, (r) => {
    const sim = new Sim(
      Math.floor(Math.random() * 1e6) + 1,
      r.options,
      () => ctx.players()[0]?.id ?? '',
      (id, panel) => ctx.emit({ type: 'open', panel }, id),
    )
    return {
      rate: 3,
      join: (p) => sim.join(p.id, p.name),
      leave: (id) => sim.leave(id),
      action: (id, a) => sim.action(id, a),
      step(dt) {
        sim.tick(dt)
        if (sim.over && sim.time - sim.over.t > 14) r.end(sim.scores())
      },
      view: (id) => sim.view(id),
      scores: () => sim.scores(),
    }
  })
