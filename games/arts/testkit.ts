import type { GameContext, GameServer, GameOptions, Score } from '../../packages/game-sdk'
export function make(factory: (x: GameContext) => GameServer, count: number, options: GameOptions) {
  let ms = 10000,
    result: Score[] | undefined
  const ids = Array.from({ length: count }, (_, i) => 'p' + i)
  const players = ids.map((id, avatar) => ({ id, avatar, handle: id, name: id }))
  const events: { data: unknown; to?: string }[] = []
  const ctx: GameContext = {
    matchId: 'm1',
    ownerId: ids[0],
    players: () => players,
    options,
    now: () => ms,
    changed: () => {},
    emit: (data, to) => events.push({ data, to }),
    finish: (s) => (result = s),
    load: () => null,
    save: () => {},
    ownsAudio: () => false,
    hasAudio: () => false,
    canHear: () => true,
  }
  const api = factory(ctx)
  players.forEach(api.join)
  return {
    api,
    ctx,
    ids,
    events,
    view: (i = 0) => api.view(ids[i]) as any,
    go: (i: number, d: unknown) => api.action(ids[i], d),
    advance: (n: number) => {
      ms += n
      api.tick?.(n / 1000)
    },
    result: () => result,
  }
}
