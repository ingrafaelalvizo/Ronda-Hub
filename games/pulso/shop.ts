// The live workshop every mode shares: players, hands, thrown parcels, edits with undo, the clock and the cat.
import type { GameContext, Player } from '../../packages/game-sdk'
import { rng } from '../common/net'
import { K, units } from './parts'
import { type Change, type Edit, type Plan, type Rule, edit, pack, packPlan, restore } from './layout'
import type { Event, Floor, Item } from './sim'
import { beatTicks } from './pace'

export type Task =
  | { t: 'grab'; id: number; c: number }
  | { t: 'put'; c: number; to?: string }
  | { t: 'use'; c: number }
  | { t: 'bell' }
  | { t: 'walk'; c: number }
export type Worker = {
  id: string
  name: string
  team: number
  slot: number
  x: number // tiles, centre of the feet
  y: number
  tx: number
  ty: number
  task?: Task
  hold?: Item
  cx: number // cursor
  cy: number
  tool: number
  mood: number
  built: number
  carried: number
  kicked: number
}
type Stroke = { g: number; list: Change[] }
type Flight = { item: Item; c: number; to?: string; left: number }
const near = 1.05,
  arm = 6.5 // tiles a parcel can fly
const clampTo = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n))
export class Shop {
  plan!: Plan
  floor!: Floor
  workers = new Map<string, Worker>()
  air: Flight[] = []
  rev = 0
  time = 0
  speed = 1
  paused = false
  boots = 1 // walking speed factor
  soft = false // one kick fixes everything
  cat = { x: 3, y: -0.4, c: -1, rest: 200, walk: false }
  random: () => number
  recent: { b: number; e: Event[] }[] = []
  onUse?: (w: Worker, c: number) => boolean
  onBell?: (w: Worker) => void
  onFix?: (w: Worker, c: number) => void
  onEdit?: () => void
  private clock = 0
  private strokes = new Map<string, { back: Stroke[]; ahead: Stroke[] }>()
  private crewSent = ''
  constructor(
    readonly ctx: GameContext,
    readonly rule: (w: Worker) => Rule,
  ) {
    let seed = 7
    for (const c of ctx.matchId) seed = (Math.imul(seed, 31) + c.charCodeAt(0)) >>> 0
    this.random = rng(seed)
  }
  fx(n: string, c: number, k = 0, who?: string) {
    this.ctx.emit({ type: 'fx', n, c, k, who })
  }
  // Swap the whole floor, for a new level or a loaded save.
  lay(plan: Plan, floor: Floor) {
    this.plan = plan
    this.floor = floor
    this.air = []
    this.recent = []
    this.clock = 0
    this.strokes.clear()
    this.cat = { x: 3, y: -0.4, c: -1, rest: 200, walk: false }
    this.rev++
    for (const w of this.workers.values()) {
      w.hold = w.task = undefined
      this.station(w)
    }
    this.sync()
    this.ctx.changed()
  }
  sync(to?: string) {
    this.ctx.emit({ type: 'plan', rev: this.rev, w: this.plan.w, h: this.plan.h, l: packPlan(this.plan) }, to)
  }
  station(w: Worker) {
    const third = this.plan.w / (w.team < 0 ? 5 : 10)
    w.x = w.tx = (w.team > 0 ? this.plan.w / 2 : 0) + third * (1 + (w.slot % 4))
    w.y = w.ty = this.plan.h - 0.6
  }
  join(p: Player, team: number) {
    const old = this.workers.get(p.id)
    if (old) {
      old.name = p.name
      return old
    }
    const used = new Set([...this.workers.values()].map((w) => w.slot))
    let slot = 0
    while (used.has(slot)) slot++
    const w: Worker = {
      id: p.id,
      name: p.name,
      team,
      slot,
      x: 0,
      y: 0,
      tx: 0,
      ty: 0,
      cx: 0,
      cy: 0,
      tool: -1,
      mood: 0,
      built: 0,
      carried: 0,
      kicked: 0,
    }
    this.workers.set(p.id, w)
    if (this.plan) this.station(w)
    return w
  }
  leave(id: string) {
    const w = this.workers.get(id)
    if (!w) return
    if (w.hold) this.floor.loose.push({ item: w.hold, c: this.floor.spot(this.tile(w.x, w.y)) })
    this.workers.delete(id)
    this.strokes.delete(id)
  }
  tile(x: number, y: number) {
    return (
      clampTo(Math.floor(y), 0, this.plan.h - 1) * this.plan.w + clampTo(Math.floor(x), 0, this.plan.w - 1)
    )
  }
  spot(c: number) {
    return [(c % this.plan.w) + 0.5, Math.floor(c / this.plan.w) + 0.5] as const
  }

  // --- building ---
  apply(w: Worker, op: Edit, group: number, n: number) {
    const list = edit(this.plan, op, this.rule(w))
    this.commit(w, list, n)
    if (!list.length) return
    w.built += list.filter(([, before, after]) => after && before?.k !== after.k).length
    let h = this.strokes.get(w.id)
    if (!h) this.strokes.set(w.id, (h = { back: [], ahead: [] }))
    const top = h.back.at(-1)
    if (top && group > 0 && top.g === group && top.list.length < 2000) top.list.push(...list)
    else h.back.push({ g: group, list })
    if (h.back.length > 60) h.back.shift()
    h.ahead = []
  }
  travel(w: Worker, back: boolean) {
    const h = this.strokes.get(w.id),
      s = back ? h?.back.pop() : h?.ahead.pop()
    if (!h || !s) return
    this.commit(w, restore(this.plan, back ? [...s.list].reverse() : s.list, back), 0)
    ;(back ? h.ahead : h.back).push({ ...s, g: 0 })
  }
  private commit(w: Worker, list: Change[], n: number) {
    if (!list.length) {
      if (n) this.ctx.emit({ type: 'edit', rev: this.rev, by: w.id, n, l: [] }, w.id)
      return
    }
    this.floor.changed(list)
    this.rev++
    const l = list.map(([c, , p]) => (p ? pack(c, p) : [c]))
    this.ctx.emit({ type: 'edit', rev: this.rev, by: w.id, n, l })
    if (!w.task && !w.hold) this.approach(w, ...this.spot(list.at(-1)![0]), 0.95)
    this.onEdit?.()
    this.ctx.changed()
  }

  // --- hands ---
  private approach(w: Worker, x: number, y: number, gap: number) {
    const dx = w.x - x,
      dy = w.y - y,
      d = Math.hypot(dx, dy)
    if (d <= gap) {
      w.tx = w.x
      w.ty = w.y
      return
    }
    this.go(w, x + (dx / d) * gap, y + (dy / d) * gap)
  }
  private go(w: Worker, x: number, y: number) {
    const { w: wide, h } = this.plan,
      left = w.team > 0 ? wide / 2 + 0.8 : 0.3,
      right = w.team === 0 ? wide / 2 - 0.8 : wide - 0.3
    w.tx = clampTo(x, left, right)
    w.ty = clampTo(y, 0.15, h - 0.1)
  }
  order(w: Worker, task: Task) {
    if (task.t !== 'walk' && task.t !== 'bell' && !this.rule(w).can(task.c)) return
    if (task.t === 'grab' && w.hold) return
    if (task.t === 'put' && !w.hold) return
    if (task.t === 'put' && task.to) {
      const to = this.workers.get(task.to)
      if (!to || to === w || (to.team >= 0 && to.team !== w.team)) return
    }
    w.task = task
    if (task.t === 'walk') this.go(w, ...this.spot(task.c))
  }
  private find(id: number) {
    let at = -1
    this.floor.each((i, c, under) => {
      if (i.id === id && (!under || [K.buffer, K.packer].includes(this.plan.cells[c]?.k ?? 0))) at = c
    })
    return at
  }
  private work(w: Worker, dt: number) {
    const task = w.task
    let goal: readonly [number, number] | undefined,
      reach = near
    if (task?.t === 'grab') {
      const c = this.find(task.id)
      if (c < 0) {
        w.task = undefined
        this.fx('shrug', task.c, 0, w.id)
        return
      }
      task.c = c
      goal = this.spot(c)
    } else if (task?.t === 'put') {
      const to = task.to ? this.workers.get(task.to) : undefined
      goal = to ? [to.x, to.y] : this.spot(task.c)
      reach = arm
    } else if (task?.t === 'use') goal = this.spot(task.c)
    else if (task?.t === 'bell') goal = [this.bell(w), 0]
    if (goal) this.approach(w, goal[0], goal[1], reach * 0.92)
    const dx = w.tx - w.x,
      dy = w.ty - w.y,
      d = Math.hypot(dx, dy),
      stride = 9 * this.boots * dt
    if (d > stride) {
      w.x += (dx / d) * stride
      w.y += (dy / d) * stride
    } else {
      w.x = w.tx
      w.y = w.ty
      if (task?.t === 'walk') w.task = undefined
    }
    if (!task || !goal || Math.hypot(goal[0] - w.x, goal[1] - w.y) > reach) return
    w.task = undefined
    if (task.t === 'grab') {
      w.hold = this.floor.take(task.c)
      this.fx(w.hold ? 'grab' : 'shrug', task.c, w.hold?.k, w.id)
    } else if (task.t === 'put' && w.hold) {
      const far = Math.hypot(goal[0] - w.x, goal[1] - w.y),
        left = 0.16 + far * 0.055
      this.air.push({ item: w.hold, c: this.tile(goal[0], goal[1]), to: task.to, left })
      this.ctx.emit({
        type: 'fly',
        id: w.hold.id,
        k: w.hold.k,
        by: w.id,
        to: task.to,
        a: [+w.x.toFixed(2), +w.y.toFixed(2)],
        b: goal.map((v) => +v.toFixed(2)),
        s: left,
      })
      w.hold = undefined
      w.carried++
    } else if (task.t === 'use') this.use(w, task.c)
    else if (task.t === 'bell') {
      this.fx('bell', 0, 0, w.id)
      this.onBell?.(w)
    }
    this.ctx.changed()
  }
  bell(w: Worker) {
    return w.team < 0 ? this.plan.w / 2 : w.team ? this.plan.w * 0.75 : this.plan.w * 0.25
  }
  private use(w: Worker, c: number) {
    if (this.onUse?.(w, c)) return
    const q = this.floor.runs[c],
      kind = q.jam
    if (kind) {
      if (kind === 2 && this.soft) q.fix = 2
      const done = this.floor.kick(c)
      if (done === 'none') return
      w.kicked++
      this.fx(kind === 3 ? 'pet' : done === 'fixed' ? 'fixed' : 'kick', c, q.fix, w.id)
      if (done === 'fixed') this.onFix?.(w, c)
    } else if (this.cat.c === c) this.fx('pet', c, 0, w.id)
    else if (this.floor.pull(c)) this.fx('pull', c, this.plan.cells[c]!.k === K.lever ? q.mem : 1, w.id)
    else this.fx('tap', c, 0, w.id)
  }
  private land(f: Flight) {
    const to = f.to ? this.workers.get(f.to) : undefined
    if (to && !to.hold) {
      to.hold = f.item
      if (to.task?.t === 'grab') to.task = undefined
      this.fx('catch', this.tile(to.x, to.y), f.item.k, to.id)
      return
    }
    const c = to ? this.tile(to.x, to.y) : f.c
    if (this.floor.drop(c, f.item)) return this.fx('land', c, f.item.k)
    const spot = this.floor.spot(c)
    this.floor.loose.push({ item: f.item, c: spot })
    this.fx(spot === c ? 'land' : 'bounce', spot, f.item.k)
  }
  // Every parcel on the floor, in hands and in the air, counted as originals.
  get total() {
    let n = this.floor.total
    for (const w of this.workers.values()) if (w.hold) n += units(w.hold.k)
    for (const f of this.air) n += units(f.item.k)
    return n
  }
  reset() {
    this.floor.reset()
    this.air = []
    this.recent = []
    this.clock = 0
    for (const w of this.workers.values()) w.hold = w.task = undefined
    this.ctx.emit({ type: 'fx', n: 'reset', c: 0, k: 0 })
    this.ctx.changed()
  }

  // --- time ---
  tick(dt: number, onBeat: () => void) {
    this.time += dt
    for (const w of this.workers.values()) this.work(w, dt)
    if (this.air.length) {
      for (const f of this.air) f.left -= dt
      const down = this.air.filter((f) => f.left <= 0)
      if (down.length) {
        this.air = this.air.filter((f) => f.left > 0)
        down.forEach((f) => this.land(f))
        this.ctx.changed()
      }
    }
    this.prowl(dt)
    if (!this.paused && (this.clock += this.speed) >= beatTicks) {
      this.clock -= beatTicks
      this.beat(onBeat)
    }
  }
  beat(onBeat: () => void) {
    this.floor.run()
    onBeat()
    if (this.floor.events.length) this.recent.push({ b: this.floor.beat, e: this.floor.events.slice(0, 60) })
    while (this.recent.length > 6 || (this.recent.length && this.recent[0].b < this.floor.beat - 5))
      this.recent.shift()
    this.ctx.changed()
  }
  // The cat naps on machines with nothing to do and leaves when they wake up.
  private prowl(dt: number) {
    const cat = this.cat,
      { cells } = this.plan
    const idle = (c: number) => {
      const p = cells[c],
        q = this.floor.runs[c]
      return (
        !!p &&
        !q.item &&
        !q.jam &&
        !this.floor.sig[c] &&
        ![K.belt, K.block, K.chute, K.dock, K.bin, K.tunnel].includes(p.k)
      )
    }
    const goal = cat.c >= 0 ? this.spot(cat.c) : ([Math.min(3, this.plan.w - 1), -0.4] as const)
    const dx = goal[0] - cat.x,
      dy = goal[1] - cat.y,
      d = Math.hypot(dx, dy)
    cat.walk = d > 0.06
    if (cat.walk) {
      const s = Math.min(d, 3.2 * dt)
      cat.x += (dx / d) * s
      cat.y += (dy / d) * s
      return
    }
    cat.rest -= dt * 60
    if (cat.rest > 0 && (cat.c < 0 || idle(cat.c))) return
    const list = cells.flatMap((_, c) => (c !== cat.c && idle(c) ? [c] : []))
    cat.c = list.length ? list[Math.floor(this.random() * list.length)] : -1
    cat.rest = 900 + this.random() * 1200
  }
  // Positions travel apart from the factory state, at a steady 15 Hz.
  crew() {
    const l = [...this.workers.values()].map((w) => [
      w.id,
      +w.x.toFixed(2),
      +w.y.toFixed(2),
      +w.tx.toFixed(2),
      +w.ty.toFixed(2),
      +w.cx.toFixed(1),
      +w.cy.toFixed(1),
      w.tool,
      w.hold ? w.hold.k : -1,
    ])
    const cat = [+this.cat.x.toFixed(2), +this.cat.y.toFixed(2), this.cat.walk ? 1 : 0]
    const text = JSON.stringify([l, cat])
    if (text === this.crewSent) return
    this.crewSent = text
    this.ctx.emit({ type: 'crew', l, cat })
  }
  view() {
    const { floor, plan } = this,
      it: number[] = [],
      sg: number[] = [],
      st: number[] = [],
      loose = new Set(floor.loose.map((l) => l.item.id))
    floor.each((i, c, under) => it.push(i.id, i.k, c + (under ? 10000 : loose.has(i.id) ? 20000 : 0)))
    floor.runs.forEach((q, c) => {
      const p = plan.cells[c]
      if (!p) return
      if (floor.sig[c]) sg.push(c, floor.sig[c])
      const wait = q.wait && q.work ? q.wait : 0,
        mem = p.k === K.counter || p.k === K.lever || p.k === K.latch ? q.mem : 0
      if (q.jam || wait || mem) st.push(c, q.jam, wait, mem, q.fix)
    })
    return {
      rev: this.rev,
      beat: floor.beat,
      speed: this.speed,
      paused: this.paused,
      it,
      sg,
      st,
      ev: this.recent,
      od: floor.orders.map((o) => ({
        c: o.cell,
        w: o.want,
        g: o.got,
        at: o.at,
        seq: !!o.seq,
        note: o.guard ?? -1,
        open: o.open,
        cross: o.cross,
        shut: !!o.shut,
      })),
      energy: floor.energy,
      crew: [...this.workers.values()].map((w) => ({
        id: w.id,
        name: w.name,
        team: w.team,
        slot: w.slot,
        x: +w.x.toFixed(2),
        y: +w.y.toFixed(2),
        hold: w.hold ? w.hold.k : -1,
        built: w.built,
        carried: w.carried,
        kicked: w.kicked,
      })),
    }
  }
}
