import { randomInt } from 'node:crypto'
import type { GameContext, GameServer } from '../../packages/game-sdk'
import { flood, makeGarden, paints, rotate } from './model'
import { validStroke } from '../arts/ink'
export default function garden(ctx: GameContext): GameServer {
  const scores = new Map<string, number>()
  const active = new Set<string>()
  const mode = ctx.options.mode
  const create = (level: number) =>
    makeGarden(
      level,
      mode === 'free',
      randomInt(100000000),
      [...active][0] || ctx.ownerId,
      mode !== 'story' || level === 2,
    )
  let { g, solution } = create(mode === 'free' ? 1 : 0)
  let stopAt = 0,
    finished = false
  const result = () =>
    ctx.players().map((p) => ({ id: p.id, points: scores.get(p.id) ?? 0, detail: 'Flores cultivadas' }))
  const finish = () => {
    if (!finished) {
      finished = true
      ctx.finish(result())
    }
  }
  const advance = () => {
    if (g.final) finish()
    else {
      const state = create(g.level + 1)
      g = state.g
      solution = state.solution
      stopAt = 0
    }
    ctx.changed()
  }
  return {
    join(p) {
      active.add(p.id)
      ctx.changed()
    },
    leave(id) {
      active.delete(id)
      if (g.host === id) g.host = [...active][0] ?? ctx.ownerId
      ctx.changed()
    },
    view: () => g,
    action(id, raw) {
      if (!active.has(id) || !raw || typeof raw !== 'object' || finished) return
      const a = raw as Record<string, unknown>
      if (a.key !== g.key) return
      if (a.type === 'next' && id === g.host && (g.done || (g.free && (g.steps || g.strokes.length)))) {
        advance()
        return
      }
      if (a.type === 'line' && g.strokes.length < 150 && validStroke(a.line))
        g.strokes.push({ author: id, line: a.line })
      else if (a.type === 'undo') {
        const i = g.strokes.findLastIndex((s) => s.author === id)
        if (i >= 0) g.strokes.splice(i, 1)
      } else if (a.type === 'clear') g.strokes = g.strokes.filter((s) => s.author !== id)
      else if (!g.done) {
        const i = a.index as number
        if (a.type === 'hint' && !g.free) {
          const wet = flood(g)
          let fix = g.tiles.findIndex((t, i) => wet.has(i) && t.shape !== solution[i])
          if (fix < 0) fix = g.tiles.findIndex((t, i) => t.shape !== solution[i])
          if (fix < 0) return
          g.tiles[fix].shape = solution[fix]
          g.hints++
        } else if (Number.isInteger(i) && g.tiles[i] && i !== g.source) {
          const t = g.tiles[i]
          if (a.type === 'turn' && !g.free && t.shape === a.shape) t.shape = rotate(t.shape)
          else if (
            a.type === 'paint' &&
            Number.isInteger(a.color) &&
            paints[a.color as number] &&
            flood(g).has(i) &&
            (g.free || t.target >= 0)
          ) {
            if (t.pigment === a.color) return
            const award = g.free ? t.pigment === -1 : a.color === t.target && t.pigment !== t.target
            if (!g.free && t.pigment === t.target) return
            t.pigment = a.color as number
            if (award) scores.set(id, (scores.get(id) ?? 0) + 1)
          } else return
        } else return
        g.steps++
        const wet = flood(g)
        if (!g.free && g.tiles.every((t, i) => t.target < 0 || (t.pigment === t.target && wet.has(i)))) {
          g.done = true
          stopAt = ctx.now() + 45000
        }
      } else return
      ctx.changed()
    },
    tick() {
      if (stopAt && ctx.now() >= stopAt) advance()
    },
    scores: result,
    dispose() {
      scores.clear()
      active.clear()
    },
  }
}
