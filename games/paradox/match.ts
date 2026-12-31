// Rounds, points and clocks of the race and party modes.
import { arenas, rules } from './arenas'
import type { Chamber } from './format'
import { Lab } from './lab'
import { chambers } from './levels'
import type { Member, Session } from './server'

const tracks = [
  'through-the-wall',
  'long-way-down',
  'which-way-is-down',
  'bounce-house',
  'assembly-line',
  'sideways',
  'updraft',
  'clock-in',
]
const prizes = [5, 3, 2, 1]
const limit = 150 // longest race, in seconds
export class Match {
  round = 0
  rounds: number
  zone = -1
  private order: Chamber[]
  private finished: { id: string; time: number }[] = []
  private moves = 0 // seconds until the crown moves
  constructor(
    readonly game: Session,
    readonly mode: 'race' | 'party',
  ) {
    const n = Number(game.ctx.options.rounds)
    this.rounds = [3, 5, 7].includes(n) ? n : 3
    const pool = mode === 'race' ? tracks.map((id) => chambers.find((c) => c.id === id)!) : arenas
    this.order = mode === 'race' ? shuffle(pool) : variety(shuffle(pool))
  }
  get map() {
    return this.order[(this.round - 1) % this.order.length]
  }
  get rule() {
    return rules[this.map.id]
  }
  enter(m: Member) {
    if (!this.round) return this.next()
    this.game.place(m, this.game.lab ?? new Lab(this.map))
  }
  private next() {
    this.round++
    this.finished = []
    this.zone = -1
    for (const m of this.game.members.values()) m.round = 0
    this.game.load(this.map, 'ready', this.mode === 'race')
    this.game.left = this.round === 1 ? 5 : 3.6
    const lab = this.game.lab
    if (!lab) return
    lab.tumble = true
    lab.onHit = (victim, thrower) => {
      const by = this.member(thrower)
      if (this.rule === 'dodge' && by && thrower !== victim.slot && this.game.phase === 'play') by.round++
    }
    lab.onDeath = (a) => {
      // Come back at the entrance farthest from everybody else.
      const far = (c: { x: number; y: number }) =>
        Math.min(
          99,
          ...lab.list().flatMap((o) => (o === a ? [] : [Math.hypot(o.pose.x - c.x, o.pose.y - c.y)])),
        )
      a.spot = { ...lab.checks.reduce((p, c) => (far(c) > far(p) ? c : p)) }
    }
    if (this.rule === 'king') this.crown()
  }
  private member(slot: number) {
    return [...this.game.members.values()].find((m) => m.slot === slot)
  }
  private crown() {
    const spots = this.map.parts.flatMap((p, i) => (p.k === 'crown' && i !== this.zone ? [i] : []))
    this.zone = spots[Math.floor(Math.random() * spots.length)] ?? -1
    this.moves = 14
  }
  // A racer starts over without touching the others.
  again(m: Member) {
    if (this.finished.some((f) => f.id === m.id) || !m.lab) return
    const { time } = m.lab
    this.game.place(m, new Lab(this.map))
    m.lab.time = time
    m.lab.running = true
  }
  tick(dt: number) {
    const g = this.game
    g.left = Math.max(0, g.left - dt)
    if (g.phase === 'play') this.play(dt)
    if (g.left > 0) return
    if (g.phase === 'ready') {
      g.phase = 'play'
      g.left = this.mode === 'race' ? limit : this.map.goals.time
      for (const m of g.members.values()) if (m.lab && this.mode === 'race') m.lab.running = true
    } else if (g.phase === 'play') this.settle()
    else if (g.phase === 'score') {
      if (this.round >= this.rounds || g.members.size < 2) {
        g.phase = 'end'
        g.left = 6
      } else this.next()
    } else if (g.phase === 'end') g.finish(g.scores())
  }
  private play(dt: number) {
    const g = this.game,
      people = [...g.members.values()]
    if (this.mode === 'race') {
      for (const m of people) {
        if (!m.lab?.done || this.finished.some((f) => f.id === m.id)) continue
        this.finished.push({ id: m.id, time: m.lab.time })
        g.ctx.emit({ type: 'arrive', slot: m.slot, place: this.finished.length, time: m.lab.time })
        g.left = Math.min(g.left, 30)
      }
      if (people.length && people.every((m) => m.lab?.done)) g.left = 0
      return
    }
    const lab = g.lab
    if (!lab) return
    if (this.rule === 'king') {
      if ((this.moves -= dt) <= 0) this.crown()
      const z = this.map.parts[this.zone]
      const inside = z
        ? people.filter(
            ({ actor: a }) =>
              a &&
              a.pose.dead <= 0 &&
              a.pose.stun <= 0 &&
              a.pose.x > z.x &&
              a.pose.x < z.x + z.w! &&
              a.pose.y > z.y &&
              a.pose.y < z.y + z.h!,
          )
        : []
      if (inside.length === 1) inside[0].round += dt * 2
    }
    if (this.rule === 'heist')
      for (const m of people) {
        const b = this.map.parts.find((p) => p.k === 'base' && p.n === m.slot)
        m.round = b
          ? lab.crates.filter(
              (c) =>
                !c.by &&
                c.kind === 'cube' &&
                c.body.x > b.x &&
                c.body.x < b.x + b.w! &&
                c.body.y > b.y &&
                c.body.y < b.y + b.h!,
            ).length
          : 0
      }
  }
  private settle() {
    const g = this.game,
      people = [...g.members.values()]
    if (this.mode === 'race') {
      for (const m of people) m.round = 0
      this.finished.forEach((f, i) => {
        const m = g.members.get(f.id)
        if (m) m.round = prizes[i] ?? 1
      })
      for (const m of people) m.points += m.round
    } else {
      for (const m of people) m.round = Math.floor(m.round)
      for (const m of people)
        if (m.round > 0) m.points += prizes[people.filter((o) => o.round > m.round).length] ?? 1
    }
    g.phase = 'score'
    g.left = 6.5
    g.ctx.changed()
  }
}
function shuffle<V>(list: readonly V[]) {
  const l = [...list]
  for (let i = l.length - 1; i > 0; i--) {
    const k = Math.floor(Math.random() * (i + 1))
    ;[l[i], l[k]] = [l[k], l[i]]
  }
  return l
}
// Never play the same rule twice in a row while others remain.
function variety(list: Chamber[]) {
  const out: Chamber[] = []
  while (list.length) {
    const last = out.at(-1),
      i = Math.max(
        0,
        list.findIndex((c) => !last || rules[c.id] !== rules[last.id]),
      )
    out.push(...list.splice(i, 1))
  }
  return out
}
