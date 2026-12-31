import type { GameContext, Player } from '../../packages/game-sdk'
import type { Stack } from './score'

// Keep a seat's bets and cards until they settle, even if its owner leaves.
export function tableSeats<T extends Stack>(
  ctx: GameContext,
  seat: (id: string, name: string, avatar: number) => T,
) {
  const players = ctx.players().map((u) => seat(u.id, u.name, u.avatar))
  const seated = () => players.filter((p) => !p.away)
  const multiplayer = () => seated().filter((p) => !p.bot).length > 1
  const deadline = (ms: number) => (multiplayer() ? ctx.now() + ms : 0)
  function join({ id, name, avatar }: Player) {
    const p = players.find((q) => q.id === id)
    if (p) {
      if (!p.away) return
      p.away = false
      return p
    }
    const added = seat(id, name, avatar)
    players.push(added)
    return added
  }
  function leave(id: string) {
    const p = players.find((q) => q.id === id)
    if (!p || p.away || p.bot) return
    p.away = true
    return p
  }
  function clearDeparted() {
    for (let i = players.length - 1; i >= 0; i--) if (players[i].away) players.splice(i, 1)
  }
  return { players, seated, multiplayer, deadline, join, leave, clearDeparted }
}
