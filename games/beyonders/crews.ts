// Crews: friends who share the captain's ship. Everybody keeps a ship of their own and may fly it instead.
import type { CrewView } from './wire'

export type Crew = {
  id: string
  name: string
  captain: string
  members: string[]
  open: boolean
  asks: string[]
}
export type CrewHooks = {
  name: (player: string) => string
  allied: (a: string, b: string) => boolean
  note: (player: string, text: string, tone?: 'good' | 'bad' | 'info') => void
}
export const crewSize = 6
export class Crews {
  readonly list = new Map<string, Crew>()
  private count = 0
  constructor(private hooks: CrewHooks) {}
  of(player: string): Crew | undefined {
    for (const c of this.list.values()) if (c.members.includes(player)) return c
  }
  make(player: string, name: string) {
    this.leave(player)
    const id = 'crew' + ++this.count
    this.list.set(id, {
      id,
      name: name || `${this.hooks.name(player)}'s crew`.slice(0, 24),
      captain: player,
      members: [player],
      open: true,
      asks: [],
    })
    return id
  }
  join(player: string, id: string) {
    const c = this.list.get(id)
    if (!c || c.members.includes(player)) return
    if (!this.hooks.allied(player, c.captain))
      return this.hooks.note(player, 'They fight for another side', 'bad')
    if (c.members.length >= crewSize) return this.hooks.note(player, 'That crew is full', 'bad')
    if (c.open) return this.admit(c, player)
    if (c.asks.includes(player)) return
    c.asks.push(player)
    this.hooks.note(player, `You asked to join ${c.name}`)
    this.hooks.note(c.captain, `${this.hooks.name(player)} asks to join your crew`)
  }
  answer(captain: string, player: string, ok: boolean) {
    const c = this.of(captain)
    if (!c || c.captain !== captain || !c.asks.includes(player)) return
    c.asks = c.asks.filter((p) => p !== player)
    if (ok && c.members.length < crewSize && this.hooks.allied(player, captain)) this.admit(c, player)
    else this.hooks.note(player, `${c.name} turned you down`)
  }
  kick(captain: string, player: string) {
    const c = this.of(captain)
    if (!c || c.captain !== captain || player === captain || !c.members.includes(player)) return
    this.leave(player)
    this.hooks.note(player, `You are no longer in ${c.name}`)
  }
  leave(player: string) {
    for (const c of this.list.values()) c.asks = c.asks.filter((p) => p !== player)
    const c = this.of(player)
    if (!c) return
    c.members = c.members.filter((p) => p !== player)
    if (!c.members.length) return void this.list.delete(c.id)
    for (const m of c.members) this.hooks.note(m, `${this.hooks.name(player)} left the crew`)
    if (c.captain === player) {
      c.captain = c.members[0]
      this.hooks.note(c.captain, `You lead ${c.name} now`, 'good')
    }
  }
  private admit(c: Crew, player: string) {
    this.leave(player)
    c.members.push(player)
    for (const m of c.members)
      this.hooks.note(
        m,
        m === player ? `You joined ${c.name}` : `${this.hooks.name(player)} joined the crew`,
        'good',
      )
  }
  view(player: string, ship: (owner: string) => string | undefined): CrewView[] {
    return [...this.list.values()].map((c) => ({
      id: c.id,
      name: c.name,
      captain: c.captain,
      ship: ship(c.captain),
      members: [c.captain, ...c.members.filter((m) => m !== c.captain)],
      open: c.open,
      asks: c.captain === player ? c.asks : [],
    }))
  }
}
