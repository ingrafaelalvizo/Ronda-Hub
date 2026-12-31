import type { GameContext } from '../../packages/game-sdk'
import { match } from '../common/net'
import { type Duel, simulate, fighter, digest } from './duel'
export default (ctx: GameContext) =>
  match(ctx, (r) => {
    const queue: string[] = [],
      chars = new Map<string, number>(),
      wins = new Map<string, number>()
    let d: Duel,
      keys = [0, 0],
      until = 0,
      round = 0,
      dead = 0,
      total = 0
    const inputs = new Map<number, Map<number, number>>(),
      snaps = new Map<number, { d: Duel; keys: number[] }>()
    const advance = () => {
      const t = d.frame
      snaps.set(t, { d: structuredClone(d), keys: [...keys] })
      snaps.delete(t - 9)
      inputs.delete(t - 9)
      inputs.get(t)?.forEach((v, i) => (keys[i] = v))
      simulate(d, keys)
    }
    function next() {
      if (queue.length < 2) return
      d = {
        frame: 0,
        a: queue.slice(0, 2).map((id, i) => fighter(id, i, chars.get(id) ?? i)),
        pause: 0,
        lastHit: -100,
        who: 0,
        amount: 0,
      }
      dead = 0
      round++
      keys = [0, 0]
      until = r.time + 3
      snaps.clear()
      inputs.clear()
    }
    const scores = () =>
      Array.from(wins, ([id, points]) => ({ id, points, detail: points + ' duelos ganados' }))
    return {
      join(p, i) {
        queue.push(p.id)
        chars.set(p.id, i % 4)
        wins.set(p.id, 0)
        if (r.solo) queue.push('spar')
        if (queue.length === 2) next()
      },
      leave(id) {
        const n = queue.indexOf(id)
        if (n >= 0) {
          queue.splice(n, 1)
          if (n < 2) next()
        }
      },
      action(id, m) {
        if (!d || dead) return
        const i = queue.indexOf(id)
        if (
          m.type === 'choose' &&
          m.n >= 0 &&
          m.n <= 3 &&
          Number.isInteger(m.n) &&
          (i >= 2 || r.time < until || r.solo)
        ) {
          chars.set(id, m.n)
          if (i >= 0 && i < 2) d.a[i].model = m.n
        }
        if (m.type !== 'mask' || m.id !== String(round) || i < 0 || i > 1 || r.time < until) return
        const t = Math.min(d.frame, Math.max(d.frame - 6, Math.round(m.x))),
          saved = snaps.get(t)
        if (!inputs.has(t)) inputs.set(t, new Map())
        inputs.get(t)!.set(i, m.n & 511)
        if (saved && t < d.frame) {
          const end = d.frame
          d = structuredClone(saved.d)
          keys = [...saved.keys]
          while (d.frame < end) advance()
        }
      },
      step() {
        if (queue.length < 2) {
          r.end(scores())
          return
        }
        if (dead) {
          if (r.time < dead) return
          if (r.solo && r.time < 180) {
            next()
            return
          }
          if (
            (r.options.mode === 'cup' && queue.length > 2) ||
            (r.options.mode === 'versus' && total < queue.length && queue.length > 2)
          ) {
            const loser = d.a[0].hp < d.a[1].hp ? 0 : 1
            const [id] = queue.splice(loser, 1)
            if (r.options.mode === 'versus') queue.push(id)
            next()
          } else r.end(scores())
          return
        }
        if (r.time < until) return
        if (r.solo) {
          const [p, q] = d.a,
            t = d.frame % 135,
            close = Math.abs(p.x - q.x) < 108
          const bits = close
            ? t < 38
              ? 128
              : t >= 68 && t < 76
                ? 16
                : t >= 90 && t < 98
                  ? 32
                  : 0
            : p.x < q.x
              ? 1
              : 2
          if (!inputs.has(d.frame)) inputs.set(d.frame, new Map())
          inputs.get(d.frame)!.set(1, bits)
        }
        advance()
        if (d.a.some((p) => p.hp === 0) || d.frame >= 3600 || r.time >= 180) {
          dead = r.time + 2.2
          total++
          const [a, b] = d.a,
            winner = a.hp > b.hp ? a : b
          if (a.hp !== b.hp && winner.id !== 'spar') wins.set(winner.id, (wins.get(winner.id) ?? 0) + 1)
        }
      },
      view: () => ({ d, keys, round, ready: until - r.time, dead, queue, hash: d ? digest(d) : 0 }),
      scores,
    }
  })
