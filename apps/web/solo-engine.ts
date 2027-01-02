import type { GameContext, GameServer, Score } from '../../packages/game-sdk'
import type { SoloGame, SoloStart, SoloReply } from './solo-protocol'

export const factories = {
  galaxykeepers: () => import('../../games/galaxykeepers/server'),
  beyonders: () => import('../../games/beyonders/server'),
  hospital: () => import('../../games/hospital/server'),
  mechanic: () => import('../../games/mechanic/server'),
  vuelo: () => import('../../games/vuelo/server'),
  ocean: () => import('../../games/ocean/server'),
  cavern: () => import('../../games/cavern/server'),
  'fifth-line': () => import('../../games/fifth-line/server'),
  distrito: () => import('../../games/distrito/server'),
  aleta: () => import('../../games/aleta/server'),
  cielo: () => import('../../games/cielo/server'),
  mareas: () => import('../../games/mareas/server'),
  buddy: () => import('../../games/buddy/server'),
} satisfies Record<SoloGame, () => Promise<{ default: (ctx: GameContext) => GameServer }>>

// Reuse the authoritative game logic. Only the single player's view crosses the worker boundary.
export async function soloEngine(start: SoloStart, send: (reply: SoloReply) => void) {
  const { player, matchId, options, game } = start
  const { default: create } = await factories[game]()
  let dirty = true,
    pending = false,
    disposed = false,
    result: Score[] | undefined
  let { save, progress } = start
  const api: GameServer = create({
    matchId,
    ownerId: player.id,
    options,
    players: () => [player],
    now: Date.now,
    load: () => structuredClone(save),
    save(data) {
      save = structuredClone(data)
      send({ type: 'save', data: save })
    },
    loadCreature: (id) => (id === player.id ? structuredClone(progress) : undefined),
    saveCreature(id, data) {
      if (id !== player.id) return
      progress = structuredClone(data)
      send({ type: 'progress', data: progress })
    },
    ownsAudio: () => false,
    hasAudio: () => false,
    emit(data, to) {
      if (!to || to === player.id) send({ type: 'event', data })
    },
    changed() {
      dirty = true
    },
    finish(scores) {
      result = scores.filter((s) => s.id === player.id)
    },
  })
  api.join(player)
  function dispose() {
    if (disposed) return
    disposed = true
    api.dispose()
  }
  function flush() {
    if (result) {
      dispose()
      send({ type: 'finish', scores: result })
    } else if (dirty && !pending) {
      // Keep JSON wire semantics for optional keys and avoid a queue if rendering stalls.
      send({ type: 'view', json: JSON.stringify(api.view(player.id)) })
      pending = true
      dirty = false
    }
  }
  flush()
  let debt = 0
  return {
    received() {
      pending = false
    },
    action(data: unknown) {
      if (!disposed) api.action(player.id, data)
    },
    advance(ms: number) {
      if (disposed) return
      debt += Math.min(ms, 125)
      while (!result && debt >= 1000 / 60) {
        api.tick?.(1 / 60)
        debt -= 1000 / 60
      }
      flush()
    },
    leave() {
      if (!disposed) api.leave(player.id)
      dispose()
    },
  }
}
