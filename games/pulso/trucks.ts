// Rush hour and versus: trucks with changing tickets, breakdowns, upgrades and sabotage.
import type { Score } from '../../packages/game-sdk'
import { K, type Kind, colour, inside, isBox, kinds, look, STAMP, units, WRAP } from './parts'
import { type Level, build, duelFloor, rushFloor } from './levels'
import { type Want, wants } from './sim'
import type { Book } from './book'
import type { Action, Mode } from './campaign'
import type { Shop, Worker } from './shop'

const start: Kind[] = [
  'belt',
  'tunnel',
  'splitter',
  'merger',
  'sorter',
  'buffer',
  'pusher',
  'bin',
  'scanner',
  'button',
  'lever',
  'lamp',
  'buzzer',
  'not',
  'timer',
]
const later: Record<number, Kind[]> = {
  2: ['stamper'],
  3: ['painter'],
  4: ['wrapper'],
  5: ['packer', 'compare', 'counter', 'scale'],
  6: ['and', 'or', 'xor', 'latch'],
}
export const upgrades = [
  { id: 'boots', name: 'Quick boots', text: 'Everybody runs 35% faster.' },
  { id: 'oil', name: 'Fresh oil', text: 'Machines break half as often.' },
  { id: 'coffee', name: 'Driver coffee', text: 'Trucks wait 25% longer.' },
  { id: 'heart', name: 'Good name', text: 'One more missed truck forgiven.' },
  { id: 'toes', name: 'Steel toes', text: 'One kick fixes any machine.' },
  { id: 'tips', name: 'Tip jar', text: 'Every truck pays 25% more.' },
] as const
export const effort = (k: number) => {
  let n = 1 + (k & STAMP ? 0.5 : 0) + (k & WRAP ? 1 : 0)
  if (isBox(k))
    return (
      (units(k) + 2) * n +
      inside(k)
        .slice(3)
        .reduce((a, b) => a + b, 0)
    )
  if (colour(k) > 2) n++
  return n
}
const pools: string[][] = [
  ['r', 'b'],
  ['r*', 'b*', 'r', 'b'],
  ['g', 'y', 'r*', 'b*'],
  ['r#', 'b#', 'g', 'y*'],
  ['[rrr]', '[bbb]', '[rrbb]', 'g#', 'y'],
  ['[rrrr]#', 'b#*', 'g#', '[rb]', 'y*', '[ppp]*'],
]
type Truck = { left: number; wait: number; gap: number; pay: number }
export class Rush implements Mode {
  level: Level = rushFloor
  allow = new Set<number>()
  phase: 'plan' | 'run' | 'pick' | 'over' = 'plan'
  shift = 1
  left = 0 // seconds in this phase
  score = 0
  hearts = 3
  streak = 0
  sent = 0
  record = 0
  have: string[] = []
  offer: string[] = []
  votes = new Map<string, number>()
  trucks: Truck[] = []
  private trouble = 0
  constructor(
    readonly shop: Shop,
    readonly book: Book,
  ) {}
  begin() {
    const { plan, floor } = build(this.level)
    this.phase = 'plan'
    this.shift = 1
    this.score = this.streak = this.sent = 0
    this.hearts = 3
    this.have = []
    this.left = 45
    this.record = this.book.doc.rush.score
    this.shop.boots = 1
    this.shop.soft = this.shop.paused = false
    this.shop.speed = 1
    floor.onShip = (o, item) => (this.trucks[floor.orders.indexOf(o)].pay += effort(item.k))
    this.trucks = floor.orders.map(() => ({ left: 0, wait: 1, gap: 0, pay: 0 }))
    for (const w of this.shop.workers.values()) w.built = w.carried = w.kicked = 0
    this.shop.lay(plan, floor)
    this.stock()
  }
  private pick<T>(list: readonly T[]) {
    return list[Math.floor(this.shop.random() * list.length)]
  }
  // Parcels and parts for the coming shift.
  private stock() {
    const n = this.shift,
      { floor } = this.shop
    this.allow = new Set(start.map((k) => K[k]))
    for (let i = 2; i <= Math.min(n, 6); i++) later[i].forEach((k) => this.allow.add(K[k]))
    const base = n < 3 ? ['r', 'b'] : ['r', 'b', 'r', 'b', 'p']
    floor.feeds.forEach((f, i) => {
      f.every = Math.max(2, 4 - Math.floor(n / 3))
      f.list = Array.from({ length: 40 }, (_, j) => {
        if (n > 3 && this.shop.random() < 0.09) return look('j')
        const main = i ? 'b' : 'r'
        return look((j % 2 ? this.pick(base) : main) + (1 + Math.floor(this.shop.random() * 9)))
      })
    })
  }
  private ticket(): Want[] {
    const n = this.shift,
      pool = pools[Math.min(pools.length, n) - 1],
      old = n > 1 && this.shop.random() < 0.3 ? pools[Math.min(pools.length, n) - 2] : pool,
      a = this.pick(old),
      b = this.pick(pool)
    const size = (s: string) =>
      s[0] === '[' ? 1 + Math.floor(n / 5) : 3 + Math.floor(n / 3) + Math.floor(this.shop.random() * 2)
    const two = n > 1 && a !== b && this.shop.random() < 0.45
    return two ? wants([a, Math.ceil(size(a) * 0.7)], [b, Math.ceil(size(b) * 0.7)]) : wants([a, size(a) + 1])
  }
  private park(i: number) {
    const o = this.shop.floor.orders[i],
      t = this.trucks[i]
    o.want = this.ticket()
    o.got = o.want.map(() => 0)
    o.shut = false
    const load = o.want.reduce((n, w) => n + effort(w.k) * w.n, 0)
    t.wait = t.left =
      (Math.max(30, 58 - this.shift * 3) + load * 1.6) * (this.have.includes('coffee') ? 1.25 : 1)
    t.pay = 0
    this.shop.fx('honk', o.cell)
  }
  private leave(i: number, happy: boolean) {
    const o = this.shop.floor.orders[i],
      t = this.trucks[i]
    o.shut = true
    if (happy) {
      this.streak++
      this.sent++
      const tips = this.have.includes('tips') ? 1.25 : 1
      const gain = Math.round(
        (t.pay * 10 + (t.left / t.wait) * 40) * tips * (1 + Math.min(10, this.streak - 1) * 0.1),
      )
      this.score += gain
      this.shop.fx('sent', o.cell, gain)
    } else {
      this.streak = 0
      this.hearts--
      this.shop.fx('miss', o.cell)
    }
    t.gap = Math.max(2.5, 8 - this.shift * 0.7)
    t.left = 0
    if (this.hearts <= 0) this.end()
  }
  private end() {
    this.phase = 'over'
    this.left = 90
    this.shop.floor.open = false
    this.shop.floor.orders.forEach((o) => (o.shut = true))
    if (this.score > this.book.doc.rush.score) {
      this.book.doc.rush = { score: this.score, shift: this.shift }
      this.book.touch()
      this.book.flush()
    }
    this.shop.fx('over', 0, this.score)
  }
  private open() {
    this.phase = 'run'
    this.left = 80 + Math.min(40, this.shift * 5)
    this.trouble = 14
    this.trucks.forEach((t, i) => (t.gap = 0.5 + i * 5))
    this.shop.floor.start()
    this.shop.fx('start', 0)
  }
  private breakdown(dt: number) {
    if (this.shift < 2 || (this.trouble -= dt) > 0) return
    this.trouble =
      Math.max(8, 24 - this.shift * 2.5) *
      (this.have.includes('oil') ? 2 : 1) *
      (0.7 + this.shop.random() * 0.6)
    const { plan, floor } = this.shop,
      quiet = new Set([K.belt, K.block, K.chute, K.dock])
    const list = plan.cells.flatMap((p, c) => (p && !p.f && !quiet.has(p.k) && !floor.runs[c].jam ? [c] : []))
    if (!list.length) return
    const c = this.pick(list)
    floor.runs[c].jam = 2
    floor.runs[c].fix = 0
    this.shop.fx('break', c)
  }
  tick(dt: number) {
    if (this.shop.paused) return
    const before = Math.ceil(this.left)
    this.left -= dt
    if (this.phase === 'plan' && this.left <= 0) this.open()
    else if (this.phase === 'run') {
      const { orders } = this.shop.floor
      this.breakdown(dt)
      this.trucks.forEach((t, i) => {
        if (this.phase !== 'run') return
        const o = orders[i]
        if (!o.shut) {
          t.left -= dt
          if (o.want.every((w, j) => o.got[j] >= w.n)) this.leave(i, true)
          else if (t.left <= 0) this.leave(i, false)
        } else if (this.left > 12 && (t.gap -= dt) <= 0) this.park(i)
      })
      if (this.phase === 'run' && this.left <= 0 && orders.every((o) => o.shut)) this.rest()
    } else if (this.phase === 'pick' && this.left <= 0) this.next()
    else if (this.phase === 'over' && this.left <= 0) this.shop.ctx.finish(this.scores())
    if (Math.ceil(this.left) !== before) this.shop.ctx.changed()
  }
  private rest() {
    this.phase = 'pick'
    this.left = 25
    this.shop.floor.open = false
    this.votes.clear()
    const pool = upgrades.map((u) => u.id as string).filter((id) => id === 'heart' || !this.have.includes(id))
    this.offer = []
    while (this.offer.length < 3 && pool.length)
      this.offer.push(pool.splice(Math.floor(this.shop.random() * pool.length), 1)[0])
    this.shop.fx('rest', 0, this.shift)
  }
  private next() {
    const tally = this.offer.map((_, i) => [...this.votes.values()].filter((v) => v === i).length),
      won = this.offer[tally.indexOf(Math.max(...tally))]
    if (won === 'heart') this.hearts++
    else if (won) this.have.push(won)
    if (won === 'boots') this.shop.boots = 1.35
    if (won === 'toes') this.shop.soft = true
    this.shift++
    this.stock()
    this.phase = 'plan'
    this.left = 12
    this.shop.fx(
      'upgrade',
      0,
      upgrades.findIndex((u) => u.id === won),
    )
  }
  beat() {}
  act(w: Worker, a: Action) {
    const { shop } = this
    if (a.type === 'pause') shop.paused = a.on === true && this.phase !== 'over'
    else if (a.type === 'start' && this.phase === 'plan') this.open()
    else if (
      a.type === 'pick' &&
      this.phase === 'pick' &&
      Number.isInteger(a.n) &&
      this.offer[a.n as number]
    ) {
      this.votes.set(w.id, a.n as number)
      if ([...shop.workers.keys()].every((id) => this.votes.has(id))) this.left = Math.min(this.left, 1.5)
    } else if (a.type === 'again' && this.phase === 'over') this.begin()
    else if (a.type === 'finish' && this.phase === 'over') return shop.ctx.finish(this.scores())
    shop.ctx.changed()
  }
  // Ringing the bell calls the next truck early for a small bonus.
  ring() {
    if (this.phase !== 'run' || this.left <= 12) return
    const { orders } = this.shop.floor,
      i = orders.findIndex((o, i) => o.shut && this.trucks[i].gap > 0.4)
    if (i < 0) return
    this.score += 5
    this.park(i)
  }
  view() {
    return {
      phase: this.phase,
      shift: this.shift,
      left: Math.max(0, Math.ceil(this.left)),
      score: this.score,
      hearts: this.hearts,
      streak: this.streak,
      sent: this.sent,
      have: this.have,
      record: this.record,
      allow: [...this.allow],
      trucks: this.trucks.map((t) => [+t.left.toFixed(1), +t.wait.toFixed(1)]),
      offer: this.phase === 'pick' ? this.offer : [],
      votes: this.phase === 'pick' ? [...this.votes] : [],
    }
  }
  scores() {
    return [...this.shop.workers.values()].map((w) => ({
      id: w.id,
      points: this.score,
      detail: `Shift ${this.shift}, ${this.sent} trucks, ${w.kicked} repairs`,
    }))
  }
  close() {
    this.book.flush()
  }
}

export const tricks = [
  { id: 'junk', name: 'Junk mail', text: 'Three pieces of junk roll out of their chute.' },
  { id: 'cat', name: 'Send the cat', text: 'A cat naps on one of their machines until petted.' },
  { id: 'dark', name: 'Blow a fuse', text: 'Their lights go out for ten seconds.' },
] as const
const rounds: [string, number][][] = [
  [['r', 5]],
  [['b', 5]],
  [['r*', 4]],
  [['b#', 4]],
  [
    ['r', 3],
    ['b*', 3],
  ],
  [['[rrbb]', 2]],
  [
    ['r#', 3],
    ['g', 3],
  ],
  [['[bbb]#', 2]],
]
type Side = { next: number; done: number; charges: number; dark: number; got: number }
export class Duel implements Mode {
  level: Level = duelFloor
  allow = new Set(kinds.map((k) => K[k]).filter((k) => ![K.chute, K.dock, K.block].includes(k)))
  phase: 'plan' | 'run' | 'over' = 'plan'
  left = 0
  winner = -1
  sides: Side[] = []
  ready = new Set<string>()
  gaps: number[] = []
  constructor(
    readonly shop: Shop,
    readonly book: Book,
  ) {}
  begin() {
    const { plan, floor } = build(this.level)
    this.phase = 'plan'
    this.left = 60
    this.winner = -1
    this.ready.clear()
    this.sides = [0, 1].map(() => ({ next: 0, done: 0, charges: 1, dark: 0, got: 0 }))
    this.gaps = [0, 0, 0, 0]
    const list = Array.from({ length: 48 }, (_, i) => look(['r', 'b', i % 5 === 4 ? 'p' : 'r', 'b'][i % 4]))
    floor.feeds.forEach((f) => (f.list = list))
    floor.onShip = (o) => this.sides[this.team(o.cell)].got++
    this.shop.paused = false
    this.shop.speed = 1
    this.shop.lay(plan, floor)
  }
  team = (c: number) => (c % this.level.w < this.level.w / 2 ? 0 : 1)
  seat() {
    const n = [0, 1].map((t) => [...this.shop.workers.values()].filter((w) => w.team === t).length)
    return n[1] < n[0] ? 1 : 0
  }
  private park(i: number) {
    const o = this.shop.floor.orders[i],
      side = this.sides[i < 2 ? 0 : 1]
    if (side.next >= rounds.length) return
    o.want = wants(...rounds[side.next++])
    o.got = o.want.map(() => 0)
    o.shut = false
    this.shop.fx('honk', o.cell)
  }
  tick(dt: number) {
    const before = Math.ceil(this.left)
    this.left -= dt
    if (this.phase === 'plan' && this.left <= 0) this.open()
    else if (this.phase === 'over' && this.left <= 0) this.shop.ctx.finish(this.scores())
    else if (this.phase === 'run') {
      for (const s of this.sides) s.dark = Math.max(0, s.dark - dt)
      this.shop.floor.orders.forEach((o, i) => {
        if (this.phase !== 'run') return
        const side = this.sides[i < 2 ? 0 : 1]
        if (o.shut) {
          if ((this.gaps[i] -= dt) <= 0) this.park(i)
        } else if (o.want.every((w, j) => o.got[j] >= w.n)) {
          o.shut = true
          this.gaps[i] = 3
          side.done++
          side.charges = Math.min(3, side.charges + 1)
          this.shop.fx('sent', o.cell, side.done)
          if (side.done >= rounds.length) this.end(i < 2 ? 0 : 1)
        }
      })
    }
    if (Math.ceil(this.left) !== before) this.shop.ctx.changed()
  }
  private open() {
    this.phase = 'run'
    this.left = 0
    this.gaps = [0, 6, 0, 6]
    this.shop.floor.start()
    this.shop.fx('start', 0)
  }
  private end(team: number) {
    this.phase = 'over'
    this.winner = team
    this.left = 90
    this.shop.floor.open = false
    this.shop.fx('over', 0, team)
  }
  beat() {}
  act(w: Worker, a: Action) {
    const { shop } = this
    if (a.type === 'start' && this.phase === 'plan') {
      this.ready.add(w.id)
      if ([...shop.workers.keys()].every((id) => this.ready.has(id))) this.left = Math.min(this.left, 3)
    } else if (a.type === 'trick' && this.phase === 'run') this.trick(w, a.n)
    else if (a.type === 'again' && this.phase === 'over') this.begin()
    else if (a.type === 'finish' && this.phase === 'over') return shop.ctx.finish(this.scores())
    shop.ctx.changed()
  }
  private trick(w: Worker, n: unknown) {
    const { floor, plan } = this.shop,
      mine = this.sides[w.team],
      rival = 1 - w.team
    if (!mine?.charges) return
    if (n === 0) (floor.feeds[rival].extra ??= []).push(look('j'), look('j'), look('j'))
    else if (n === 1) {
      const all = plan.cells.flatMap((p, c) =>
          p && !p.f && this.team(c) === rival && !floor.runs[c].jam ? [c] : [],
        ),
        busy = all.filter((c) => plan.cells[c]!.k !== K.belt),
        list = busy.length ? busy : all
      if (!list.length) return
      const c = list[Math.floor(this.shop.random() * list.length)]
      floor.runs[c].jam = 3
      floor.runs[c].fix = 0
      this.shop.fx('meow', c, 0, w.id)
    } else if (n === 2) this.sides[rival].dark = 10
    else return
    mine.charges--
    this.shop.fx('trick', rival, n, w.id)
  }
  gone() {
    const alive = [0, 1].map((t) => [...this.shop.workers.values()].some((w) => w.team === t))
    if (this.phase === 'run' && alive[0] !== alive[1]) this.end(alive[0] ? 0 : 1)
  }
  view() {
    return {
      phase: this.phase,
      left: Math.max(0, Math.ceil(this.left)),
      winner: this.winner,
      total: rounds.length,
      sides: this.sides.map((s) => ({
        done: s.done,
        charges: s.charges,
        dark: +s.dark.toFixed(1),
        got: s.got,
      })),
      ready: [...this.ready],
    }
  }
  scores(): Score[] {
    return [...this.shop.workers.values()].map((w) => {
      const s = this.sides[w.team]
      return {
        id: w.id,
        points: (s?.done ?? 0) * 10 + (this.winner === w.team ? 50 : 0),
        detail: `${s?.done ?? 0} trucks shipped`,
      }
    })
  }
  close() {
    this.book.flush()
  }
}
