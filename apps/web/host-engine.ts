import type { GameServer, Player, Score } from '../../packages/game-sdk'
import { factories } from './solo-engine'
import type { HostReply, HostStart, Watching } from './host-protocol'

// Never give a game access to the full hub account object.
function profile({ id, name, avatar, handle }: Player): Player {
  return { id, name, avatar, handle }
}

export async function hostEngine(start: HostStart, send: (reply: HostReply) => void) {
  const { default: create } = await factories[start.game]()
  const owner = profile(start.player)
  const members = new Map<string, Player>()
  const participants = new Set<string>()
  const pending = new Set<string>()
  const dirty = new Set<string>()
  let watching = new Map(Object.entries(start.watching ?? {}))
  let disposed = false
  let results: Score[] | undefined
  let save = start.save
  const progress = new Map(Object.entries(start.saves ?? {}))
  function changed() {
    for (const id of [...members.keys(), ...watching.keys()]) dirty.add(id)
  }
  function roster(players: Player[]) {
    // Some simulations use players()[0] as the captain.
    members.clear()
    members.set(owner.id, owner)
    for (const p of players) if (!members.has(p.id)) members.set(p.id, profile(p))
  }
  roster(start.players)
  const api: GameServer = create({
    matchId: start.matchId,
    ownerId: owner.id,
    options: start.options,
    players: () => [...members.values()],
    now: Date.now,
    load: () => structuredClone(save),
    save(data) {
      save = structuredClone(data)
      send({ type: 'save', data: save })
    },
    loadCreature: (id) => structuredClone(progress.get(id)),
    saveCreature(id, data) {
      if (!participants.has(id)) return
      progress.set(id, structuredClone(data))
      send({ type: 'progress', id, data: progress.get(id) })
    },
    ownsAudio: () => false,
    hasAudio: () => false,
    emit(data, to) {
      if (disposed || results) return
      for (const id of members.keys()) {
        if (to === undefined || to === id) send({ type: 'event', id, data })
      }
      for (const [id, target] of watching)
        if (to === undefined || to === target) send({ type: 'event', id, data })
    },
    changed,
    finish(scores) {
      results ??= scores.filter((s) => participants.has(s.id) && Number.isFinite(s.points))
    },
  })
  function dispose() {
    if (disposed) return
    disposed = true
    api.dispose()
  }
  function flush() {
    if (results) {
      dispose()
      send({ type: 'finish', scores: results })
      return
    }
    // One unacknowledged view per recipient. While it's pending, retain
    // just a dirty bit and compute a fresh, private view when they catch up.
    for (const id of dirty) {
      if (pending.has(id)) continue
      pending.add(id)
      dirty.delete(id)
      const target = watching.get(id)
      const view = target ? (api.watch ?? api.view)(target) : api.view(id)
      send({ type: 'view', id, json: JSON.stringify(view), ...(target && { eyes: target }) })
    }
  }
  function joinNew(previous: Set<string>) {
    for (const p of members.values()) {
      if (previous.has(p.id)) continue
      participants.add(p.id)
      api.join(p)
    }
    changed()
    flush()
  }
  joinNew(new Set())
  let debt = 0
  return {
    players(players: Player[], saves: Record<string, unknown> = {}, spectators: Watching = {}) {
      if (disposed || results) return
      // Only what a player brings on arrival. Afterwards the simulation knows better.
      for (const [id, data] of Object.entries(saves)) if (!participants.has(id)) progress.set(id, data)
      const previous = new Set(members.keys())
      roster(players)
      for (const id of watching.keys())
        if (!spectators[id]) {
          dirty.delete(id)
          pending.delete(id)
        }
      watching = new Map(Object.entries(spectators).filter(([id, to]) => !members.has(id) && members.has(to)))
      for (const id of previous) {
        if (members.has(id)) continue
        dirty.delete(id)
        pending.delete(id)
        api.leave(id)
      }
      joinNew(previous)
    },
    received(id: string) {
      pending.delete(id)
    },
    refresh(id: string) {
      if (disposed || results || !(members.has(id) || watching.has(id))) return
      // The old connection may have lost its final ACK. Even event-driven
      // games need a new initial view before a reconnecting client can play.
      pending.delete(id)
      dirty.add(id)
      flush()
    },
    action(id: string, data: unknown) {
      if (disposed || results || !members.has(id) || !data || typeof data !== 'object' || Array.isArray(data))
        return
      // As on the hub, let the game's schema validate its own payload. A
      // rejected command from one guest must not end everyone else's match.
      try {
        api.action(id, data)
      } catch {
        return
      }
    },
    advance(ms: number) {
      if (disposed) return
      debt += Math.min(ms, 125)
      while (!results && debt >= 1000 / 60) {
        api.tick?.(1 / 60)
        debt -= 1000 / 60
      }
      flush()
    },
    leave: dispose,
  }
}
