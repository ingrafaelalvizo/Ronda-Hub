// Campaign co-op and free build. The shift can be started, watched, rewired and repeated at will.
import type { Score } from '../../packages/game-sdk'
import { fill, packPlan } from './layout'
import { type Level, build, freeFloor, levels, ruleOf, unlocked } from './levels'
import { type Book, type Best, label, slotCount } from './book'
import type { Shop, Worker } from './shop'
import { sample } from './solutions'

export type Action = Record<string, unknown> & { type: string }
export interface Mode {
  level: Level
  allow: Set<number>
  begin(): void
  tick(dt: number): void
  beat(): void
  act(w: Worker, a: Action): void
  view(): Record<string, unknown>
  scores(): Score[]
  close(): void
}
const wheel = (shop: Shop, a: Action) => {
  if (a.type === 'pause') shop.paused = a.on === true
  else if (a.type === 'speed' && [1, 2, 4].includes(a.n as number)) shop.speed = a.n as number
  else return false
  shop.ctx.changed()
  return true
}
export class Campaign implements Mode {
  index = 0
  level!: Level
  allow = new Set<number>()
  phase: 'plan' | 'run' | 'done' = 'plan'
  clock = 0
  hands = 0
  result?: Best & { stars: number; fresh: number; before?: Best }
  ask?: { n: number; by: string; yes: Set<string>; left: number }
  private unsaved = 0
  constructor(
    readonly shop: Shop,
    readonly book: Book,
    start: number,
  ) {
    const next = levels.findIndex((l) => !book.done(l.id))
    this.index = start > 0 ? Math.min(levels.length, start) - 1 : next < 0 ? 0 : next
  }
  begin() {
    this.open(this.index)
  }
  open(index: number) {
    if (this.level) this.stash()
    this.index = index
    this.level = levels[index]
    const rule = ruleOf(this.level)
    this.allow = rule.allow as Set<number>
    const { plan, floor } = build(this.level)
    fill(plan, this.book.doc.levels[this.level.id]?.plan, rule)
    floor.onShip = (_, item) => {
      if (item.hand) this.hands++
    }
    this.phase = 'plan'
    this.clock = this.hands = 0
    this.result = this.ask = undefined
    this.shop.paused = false
    this.shop.speed = 1
    this.shop.lay(plan, floor)
  }
  private stash() {
    if (!this.shop.plan) return
    this.book.shelf(this.level.id).plan = packPlan(this.shop.plan, false)
    this.book.touch()
    this.unsaved = 0
  }
  edited() {
    this.unsaved ||= 8
  }
  tick(dt: number) {
    if (this.unsaved && (this.unsaved -= dt) <= 0) this.stash()
    if (this.ask && (this.ask.left -= dt) <= 0) {
      this.ask = undefined
      this.shop.ctx.changed()
    }
  }
  beat() {
    if (this.phase !== 'run') return
    this.clock++
    if (this.shop.floor.done) this.finish()
  }
  private finish() {
    const { floor } = this.shop,
      { goals } = this.level,
      shelf = this.book.shelf(this.level.id)
    const now = { time: this.clock, cost: floor.cost + this.hands, energy: floor.energy }
    const stars =
      (now.time <= goals.time ? 1 : 0) |
      (now.cost <= goals.cost ? 2 : 0) |
      (now.energy <= goals.energy ? 4 : 0)
    this.result = { ...now, stars, fresh: stars & ~shelf.stars, before: shelf.best }
    const b = shelf.best
    shelf.best = b
      ? {
          time: Math.min(b.time, now.time),
          cost: Math.min(b.cost, now.cost),
          energy: Math.min(b.energy, now.energy),
        }
      : now
    shelf.stars |= stars
    shelf.runs++
    this.phase = 'done'
    floor.open = false
    this.stash()
    this.shop.fx('win', 0, stars)
  }
  private visit(w: Worker, n: number) {
    const { workers, ctx } = this.shop,
      here = [...workers.values()]
    const free = w.id === ctx.ownerId || here.length < 2 || (this.phase === 'done' && n === this.index + 1)
    if (free) return this.open(n)
    if (this.ask?.n !== n) this.ask = { n, by: w.id, yes: new Set(), left: 15 }
    this.ask.yes.add(w.id)
    if (here.filter((p) => this.ask!.yes.has(p.id)).length * 2 > here.length) this.open(n)
  }
  act(w: Worker, a: Action) {
    const { shop } = this
    if (wheel(shop, a)) return
    if (a.type === 'step') {
      if (shop.paused) shop.beat(() => this.beat())
    } else if (a.type === 'start' && this.phase === 'plan') {
      this.phase = 'run'
      shop.paused = false
      shop.floor.start()
      shop.fx('start', 0)
    } else if (a.type === 'reset') {
      this.phase = 'plan'
      this.clock = this.hands = 0
      this.result = undefined
      shop.reset()
    } else if (a.type === 'level' && Number.isInteger(a.n)) {
      const n = a.n as number
      if (n < 0 || n >= levels.length || n === this.index) return
      if (unlocked(this.finished, n)) this.visit(w, n)
    }
    shop.ctx.changed()
  }
  private get finished() {
    return levels.filter((l) => this.book.done(l.id)).map((l) => l.id)
  }
  view() {
    const best = this.book.doc.levels[this.level.id]?.best
    return {
      phase: this.phase,
      level: this.index,
      clock: this.clock,
      hands: this.hands,
      result: this.result,
      best,
      progress: levels.map((l) => (this.book.done(l.id) ? this.book.doc.levels[l.id].stars : -1)),
      ask: this.ask && { n: this.ask.n, by: this.ask.by, yes: [...this.ask.yes] },
    }
  }
  scores() {
    const stars = levels.reduce((n, l) => n + bits(this.book.doc.levels[l.id]?.stars ?? 0), 0)
    return [...this.shop.workers.values()].map((w) => ({
      id: w.id,
      points: stars,
      detail: `${this.finished.length} levels shipped, ${stars} stars`,
    }))
  }
  close() {
    this.stash()
    this.book.flush()
  }
}
export const bits = (n: number) => (n & 1) + ((n >> 1) & 1) + ((n >> 2) & 1)

export class Free implements Mode {
  level = freeFloor
  allow = ruleOf(freeFloor).allow as Set<number>
  private unsaved = 0
  constructor(
    readonly shop: Shop,
    readonly book: Book,
  ) {}
  begin() {
    this.load(this.book.doc.free.plan ?? sample('music'))
  }
  private load(saved: unknown) {
    const { plan, floor } = build(freeFloor)
    fill(plan, saved, ruleOf(freeFloor))
    floor.open = true
    this.shop.lay(plan, floor)
  }
  edited() {
    this.unsaved ||= 8
  }
  private stash() {
    this.book.doc.free.plan = packPlan(this.shop.plan)
    this.book.touch()
    this.unsaved = 0
  }
  tick(dt: number) {
    if (this.unsaved && (this.unsaved -= dt) <= 0) this.stash()
  }
  beat() {}
  act(w: Worker, a: Action) {
    const { shop, book } = this,
      { slots } = book.doc.free
    if (wheel(shop, a)) return
    if (a.type === 'step') {
      if (shop.paused) shop.beat(() => {})
      return
    }
    if (a.type === 'reset') {
      shop.reset()
      shop.floor.open = true
      return
    }
    if (a.type === 'sample' && (a.key === 'music' || a.key === 'hall')) return this.load(sample(a.key))
    if (a.type !== 'slot' || !Number.isInteger(a.n)) return
    const n = a.n as number
    if (n < 0 || n >= slotCount) return
    if (a.key === 'save') {
      slots[n] = { name: label(a.name) || 'Layout ' + (n + 1), plan: packPlan(shop.plan), at: shop.ctx.now() }
      book.touch()
      shop.fx('saved', 0, n)
    } else if (a.key === 'load' && slots[n]) this.load(slots[n].plan)
    else if (a.key === 'clear' && w.id === shop.ctx.ownerId) {
      slots[n] = null
      book.touch()
    }
    shop.ctx.changed()
  }
  view() {
    return {
      phase: 'free',
      slots: this.book.doc.free.slots.map((s) => s && { name: s.name, n: s.plan.length }),
    }
  }
  scores() {
    return [...this.shop.workers.values()].map((w) => ({
      id: w.id,
      points: this.shop.floor.shipped,
      detail: `${w.built} parts built, ${this.shop.floor.shipped} parcels shipped`,
    }))
  }
  close() {
    this.stash()
    this.book.flush()
  }
}
