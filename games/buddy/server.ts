import type { GameContext } from '../../packages/game-sdk'
import { match } from '../common/net'
import { Sim } from './sim'

export default (ctx: GameContext) =>
  match(ctx, (r) => {
    const sim = new Sim(Math.floor(Math.random() * 1e6) + 1, r.options, ctx.load(), (e, to) =>
      ctx.emit(e, to),
    )
    sim.pads = (id) => {
      const p = r.pad(id)
      return { x: p.x, jump: p.keys.some((k) => k === 'KeyW' || k === 'Space' || k === 'ArrowUp') }
    }
    let next = 15
    const store = () => {
      if (!sim.dirty) return
      sim.dirty = false
      ctx.save(sim.saved())
    }
    return {
      rate: 2,
      join: (p) => sim.join(p.id),
      leave: (id) => sim.leave(id),
      action(id, a) {
        const coins = sim.box.coins
        sim.action(id, a)
        if (sim.box.coins < coins) store()
      },
      step(dt) {
        sim.tick(dt)
        if (r.time >= next) {
          next = r.time + 15
          store()
        }
        if (sim.over) {
          store()
          r.end(sim.scores())
        }
      },
      dispose: store,
      view: () => sim.view(),
      scores: () => sim.scores(),
    }
  })
