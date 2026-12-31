// The factory. One call to `run()` is one beat: move, read the wires, then let machines act.
// Everything follows tile order and explicit turns, so the same plan and inputs always give the same shift.
import {
  K,
  JUNK,
  STAMP,
  WRAP,
  boxOf,
  colour,
  def,
  face,
  isBox,
  look,
  matches,
  paces,
  units,
  weight,
} from './parts'
import { type Change, type Part, type Plan, price, step, tunnels } from './layout'

export type Item = { id: number; k: number; hand?: boolean }
export type Loose = { item: Item; c: number }
export type Want = { k: number; n: number; lo?: number; hi?: number }
export type Order = {
  cell: number
  want: Want[]
  got: number[]
  seq?: boolean // wants arrive in turn, over and over
  at: number
  guard?: number // buzzer note that opens this door
  open: number // beats the door stays open
  cross: number // beats the guard stays grumpy
  shut?: boolean // no truck at the dock
}
export type Feed = { cell: number; list: number[]; every: number; at: number; wait: number; extra?: number[] }
// Runtime of one tile. Kept apart from the plan so edits never touch parcels by accident.
export type Run = {
  item?: Item
  next?: Item // arriving this beat
  held: Item[]
  pipe: (Item | undefined)[]
  wait: number
  work: boolean // process the parcel inside
  turn: number // whose turn it is
  jam: number // 0 fine, 1 junk inside, 2 broken, 3 blocked by a cat
  fix: number
  mem: number // counter, latch, lever and button memory
  line: number[] // delay line
  beat: number
  busy: boolean
  free: boolean
}
export type Event = [type: string, cell: number, data: number]
const roomy = 8,
  boxful = 6
// Parts a parcel lies on in the open, where hands and pushers can reach it.
const openTop = new Set([K.belt, K.splitter, K.merger, K.sorter, K.scanner, K.scale, K.chute])
const carries = new Set([
  K.belt,
  K.splitter,
  K.merger,
  K.tunnel,
  K.sorter,
  K.buffer,
  K.stamper,
  K.painter,
  K.wrapper,
  K.packer,
  K.scanner,
  K.scale,
  K.bin,
  K.dock,
])
const instant = new Set([K.and, K.or, K.not, K.xor, K.latch, K.counter, K.compare, K.lamp, K.buzzer])
export const fussy = new Set([K.stamper, K.painter, K.wrapper, K.packer]) // junk jams these
const fresh = (): Run => ({
  held: [],
  pipe: [],
  wait: 0,
  work: false,
  turn: 0,
  jam: 0,
  fix: 0,
  mem: 0,
  line: [],
  beat: -1,
  busy: false,
  free: true,
})
export class Floor {
  beat = 0
  ids = 1
  runs: Run[]
  sig: Int16Array
  pulse: Uint8Array // a new event arrived with the signal
  loose: Loose[] = []
  orders: Order[] = []
  feeds: Feed[] = []
  open = false // chutes run
  energy = 0
  made = 0
  binned = 0
  shipped = 0
  events: Event[] = []
  limit = 600
  onShip?: (order: Order, item: Item) => void
  private list: number[] = []
  private order: number[] = []
  private exit = new Map<number, number>()
  private entry = new Map<number, number>()
  private stale = true
  constructor(readonly plan: Plan) {
    this.runs = Array.from({ length: plan.cells.length }, fresh)
    this.sig = new Int16Array(plan.cells.length)
    this.pulse = new Uint8Array(plan.cells.length)
  }
  at(x: number, y: number) {
    return y * this.plan.w + x
  }
  get done() {
    return this.orders.length > 0 && this.orders.every((o) => o.want.every((w, i) => o.got[i] >= w.n))
  }
  get cost() {
    return price(this.plan)
  }
  get count() {
    let n = this.loose.length
    for (const c of this.list) {
      const q = this.runs[c]
      n += (q.item ? 1 : 0) + q.held.length
      for (const i of q.pipe) if (i) n++
    }
    return n
  }
  // Parcels inside every machine, belt, tunnel and pile, counted as originals.
  get total() {
    let n = 0
    this.each((i) => (n += units(i.k)))
    return n
  }
  each(f: (item: Item, cell: number, under: boolean) => void) {
    for (const c of this.list) {
      const q = this.runs[c]
      if (q.item) f(q.item, c, false)
      for (const i of q.held) f(i, c, true)
      q.pipe.forEach((i, n) => i && f(i, this.along(c, n + 1), true))
    }
    for (const l of this.loose) f(l.item, l.c, false)
  }
  private along(c: number, n: number) {
    const d = this.plan.cells[c]?.r ?? 0
    return c + [1, this.plan.w, -1, -this.plan.w][d] * n
  }
  // Tell the floor which tiles changed. Parcels in removed parts fall to the ground.
  changed(list: readonly Change[]) {
    for (const [c, before, after] of list) {
      const q = this.runs[c]
      if (before && after && before.k === after.k) {
        if (before.r !== after.r && before.k === K.tunnel) this.spill(c, q.pipe)
        this.sort(c, after)
        continue
      }
      const keep =
        q.item && after && openTop.has(after.k) && before && openTop.has(before.k) ? q.item : undefined
      if (keep) q.item = undefined
      this.spill(c, [q.item, ...q.held, ...q.pipe])
      this.runs[c] = fresh()
      this.runs[c].item = keep
      this.sig[c] = this.pulse[c] = 0
      if (after) this.sort(c, after)
    }
    if (list.length) this.stale = true
  }
  // A retuned sorter thinks again about the parcel it holds, or a full truck would block the line for good.
  private sort(c: number, p: Part) {
    const q = this.runs[c]
    if (p.k === K.sorter && p.a < 0 && q.item) q.work = matches(p.v, q.item.k)
  }
  private spill(c: number, items: readonly (Item | undefined)[]) {
    for (const item of items) if (item) this.loose.push({ item, c })
    items.forEach((_, i) => ((items as (Item | undefined)[])[i] = undefined))
  }
  private refresh() {
    this.stale = false
    const { cells } = this.plan
    this.list = cells.flatMap((p, c) => (p && p.k !== K.block ? [c] : []))
    const { exit, entry } = tunnels(this.plan)
    this.exit = exit
    this.entry = entry
    for (const c of this.list) {
      if (cells[c]!.k !== K.tunnel) continue
      const q = this.runs[c],
        out = exit.get(c)
      const d = cells[c]!.r,
        gap = out === undefined ? 0 : Math.abs(out - c) / (d % 2 ? this.plan.w : 1) - 1
      if (q.pipe.length === gap) continue
      if (q.pipe.length > gap) this.spill(c, q.pipe.splice(gap))
      while (q.pipe.length < gap) q.pipe.push(undefined)
    }
    // Instant logic settles in wire order. A loop starts from its value on the previous beat.
    const open = this.list.filter((c) => instant.has(cells[c]!.k)),
      done = new Set<number>()
    const waits = (s: number) => s >= 0 && !!cells[s] && instant.has(cells[s]!.k) && !done.has(s)
    this.order = []
    while (open.length) {
      let progress = false
      for (let i = 0; i < open.length; i++) {
        const p = cells[open[i]]!
        if (waits(p.a) || waits(p.b)) continue
        this.order.push(open[i])
        done.add(open[i])
        open.splice(i--, 1)
        progress = true
      }
      if (progress) continue
      this.order.push(open[0])
      done.add(open.shift()!)
    }
  }
  partner(c: number) {
    if (this.stale) this.refresh()
    return this.exit.get(c) ?? this.entry.get(c)
  }
  run() {
    if (this.stale) this.refresh()
    this.beat++
    this.events = []
    this.shove()
    for (const c of this.list) this.vacate(c)
    for (const c of this.list) {
      const q = this.runs[c],
        item = q.next
      if (!item) continue
      q.next = undefined
      this.arrive(c, item)
    }
    this.settle()
    this.act()
  }
  private value = (c: number) => (c >= 0 ? this.sig[c] : 0)

  // --- movement ---
  // The parcel that wants to leave this tile now.
  private ready(c: number): Item | undefined {
    const q = this.runs[c],
      p = this.plan.cells[c]!
    if (q.jam || q.wait > 0) return
    if (p.k === K.buffer) return p.a < 0 || this.value(p.a) > 0 ? q.held[0] : undefined
    if (p.k === K.tunnel && !this.entry.has(c)) return
    return q.item
  }
  private space(c: number) {
    const q = this.runs[c],
      k = this.plan.cells[c]!.k
    if (k === K.buffer) return q.held.length < roomy
    if (k === K.packer) return !q.item && q.held.length < boxful
    return !q.item
  }
  // Exits in order of preference.
  private exits(c: number): number[] {
    const p = this.plan.cells[c]!,
      q = this.runs[c]
    if (p.k === K.dock || p.k === K.bin) return []
    if (p.k === K.sorter) return [q.work ? (p.r + (p.m ? 3 : 1)) % 4 : p.r]
    if (p.k !== K.splitter) return [p.r]
    const all = [(p.r + 3) % 4, p.r, (p.r + 1) % 4]
    return [0, 1, 2].map((i) => all[(q.turn + i) % 3])
  }
  // May `item`, travelling in direction `d`, enter tile `t`?
  accepts(t: number, d: number, item: Item) {
    const p = this.plan.cells[t]
    if (!p || !carries.has(p.k) || this.runs[t].jam) return false
    if (p.k === K.bin) return true
    if (p.k === K.dock) return this.wanted(t, item) >= 0
    if (p.k === K.tunnel) return d === p.r && this.exit.has(t)
    if (p.k === K.splitter || p.k === K.sorter) return d === p.r
    if (p.k === K.packer && isBox(item.k)) return false
    return d !== (p.r + 2) % 4
  }
  wanted(t: number, item: Item) {
    if (!this.plan.cells[t]!.f) return 0 // free-build docks take everything
    const o = this.orders.find((o) => o.cell === t)
    if (!o || o.shut || (o.guard !== undefined && !o.open)) return -1
    return this.lists(o, item)
  }
  private lists(o: Order, item: Item) {
    const kg = weight(item.k)
    const ok = (i: number) => {
      const w = o.want[i]
      return o.got[i] < w.n && face(item.k) === face(w.k) && kg >= (w.lo ?? 0) && kg <= (w.hi ?? 99)
    }
    if (o.seq) return ok(o.at % o.want.length) ? o.at % o.want.length : -1
    return o.want.findIndex((_, i) => ok(i))
  }
  // Straight lines go first at a junction. Side entries and mergers take turns.
  private yields(t: number, c: number, d: number) {
    const p = this.plan.cells[t]!,
      turn = this.runs[t].turn
    const rank = (d: number) => (p.k !== K.merger && d === p.r ? -1 : (d - turn + 4) % 4)
    const mine = rank(d)
    for (let e = 0; e < 4; e++) {
      if (e === d || rank(e) >= mine) continue
      const n = step(this.plan, t, (e + 2) % 4)
      if (n < 0 || n === c || !this.plan.cells[n] || this.runs[n].beat === this.beat) continue
      const other = this.ready(n)
      if (!other) continue
      const first = this.exits(n).find((x) => {
        const s = step(this.plan, n, x)
        return s >= 0 && this.accepts(s, x, other)
      })
      if (first === e) return true
    }
    return false
  }
  private hop(c: number, t: number, item: Item, d: number) {
    const q = this.runs[c],
      k = this.plan.cells[c]!.k
    if (k === K.buffer) q.held.shift()
    else q.item = undefined
    q.work = false
    this.runs[t].next = item
    if (this.plan.cells[t]!.k !== K.splitter) this.runs[t].turn = (d + 1) % 4
    this.energy++
  }
  // Try to send this tile's parcel on, then report whether the tile can receive.
  // Chains and full loops move together: a tile that is already being visited will be free.
  private vacate(c: number): boolean {
    const q = this.runs[c]
    if (q.busy) return !q.item || (!q.wait && !q.jam)
    if (q.beat === this.beat) return q.free
    q.busy = true
    const p = this.plan.cells[c]!
    if (p.k === K.tunnel && this.exit.has(c)) this.burrow(c)
    else {
      const item = this.ready(c)
      if (item)
        for (const d of this.exits(c)) {
          const t = step(this.plan, c, d)
          if (t < 0 || !this.accepts(t, d, item) || this.runs[t].next || this.yields(t, c, d)) continue
          if (!this.vacate(t) || this.runs[t].next) continue
          this.hop(c, t, item, d)
          if (p.k === K.splitter) q.turn = ([(p.r + 3) % 4, p.r, (p.r + 1) % 4].indexOf(d) + 1) % 3
          break
        }
    }
    q.busy = false
    q.beat = this.beat
    return (q.free = this.space(c))
  }
  private burrow(c: number) {
    const q = this.runs[c],
      out = this.exit.get(c)!,
      pipe = q.pipe,
      end = pipe.length - 1
    const leave = (item: Item) => {
      if (this.runs[out].next || !this.vacate(out) || this.runs[out].next) return false
      this.runs[out].next = item
      return true
    }
    if (end >= 0 && pipe[end] && leave(pipe[end]!)) pipe[end] = undefined
    for (let i = end - 1; i >= 0; i--)
      if (pipe[i] && !pipe[i + 1]) {
        pipe[i + 1] = pipe[i]
        pipe[i] = undefined
      }
    if (!q.item || q.wait > 0 || q.jam) return
    if (end < 0 ? !leave(q.item) : pipe[0]) return
    if (end >= 0) pipe[0] = q.item
    q.item = undefined
    this.energy++
  }
  private shove() {
    const { cells } = this.plan
    for (const c of this.list) {
      const p = cells[c]!
      if (p.k !== K.pusher || p.a < 0 || this.value(p.a) <= 0 || this.runs[c].jam) continue
      const t = step(this.plan, c, p.r),
        q = t < 0 || !cells[t] ? undefined : this.runs[t],
        item = q?.item
      if (!q || !item || q.wait > 0 || !openTop.has(cells[t]!.k)) continue
      const d = step(this.plan, t, p.r)
      if (d < 0) continue
      if (cells[d]) {
        if (!this.accepts(d, p.r, item) || this.runs[d].next || !this.vacate(d)) continue
        if (this.runs[d].next || q.item !== item) continue
        this.runs[d].next = item
      } else {
        if (this.loose.filter((l) => l.c === d).length > 2) continue
        this.loose.push({ item, c: d })
      }
      q.item = undefined
      q.work = false
      this.energy += 2
      this.events.push(['push', c, item.k])
    }
  }
  private arrive(c: number, item: Item) {
    const p = this.plan.cells[c]!,
      q = this.runs[c]
    if (p.k === K.dock) return this.ship(c, item)
    if (p.k === K.bin) {
      this.binned += units(item.k)
      this.events.push(['bin', c, item.k])
      return
    }
    if (fussy.has(p.k) && !isBox(item.k) && colour(item.k) === JUNK) {
      q.item = item
      q.jam = 1
      q.fix = 0
      this.events.push(['jam', c, item.k])
      return
    }
    if (p.k === K.buffer || p.k === K.packer) {
      q.held.push(item)
      this.pulse[c] = 1
      return
    }
    if (q.item) {
      this.loose.push({ item, c })
      return
    }
    q.item = item
    this.pulse[c] = 1
    const wired = p.a >= 0,
      on = this.value(p.a) > 0
    if (p.k === K.sorter) q.work = wired ? on : matches(p.v, item.k)
    const wet = !!(item.k & WRAP)
    const useful =
      p.k === K.stamper
        ? !(item.k & STAMP)
        : p.k === K.painter
          ? !wet && (colour(item.k) !== p.v || !!(item.k & STAMP))
          : p.k === K.wrapper && !wet
    if (useful && (!wired || on)) {
      q.work = true
      q.wait = p.k === K.wrapper ? 3 : 2
    }
  }
  private ship(c: number, item: Item) {
    const o = this.orders.find((o) => o.cell === c)
    this.shipped += units(item.k)
    this.events.push(['ship', c, item.k])
    if (!o) return
    o.got[Math.max(0, this.lists(o, item))]++
    if (o.seq) o.at++
    o.open = 0
    this.onShip?.(o, item)
  }

  // --- signals ---
  private settle() {
    const { cells } = this.plan,
      { sig, pulse } = this
    const was = (c: number) => (c >= 0 ? pulse[c] : 0)
    for (const c of this.list) {
      const p = cells[c]!,
        q = this.runs[c]
      let v = 0
      switch (p.k) {
        case K.scanner:
          v = q.item && matches(p.v, q.item.k) ? 1 : 0
          break
        case K.scale:
          v = q.item ? weight(q.item.k) : 0
          break
        case K.button:
          v = q.mem
          pulse[c] = q.mem
          q.mem = 0
          break
        case K.lever:
          v = q.mem
          pulse[c] = v && !sig[c] ? 1 : 0
          break
        case K.buffer:
        case K.packer:
          v = q.held.length
          break
        case K.timer: {
          // A delay line stores value and pulse together. Unwired it works as a clock.
          const n = p.a < 0 ? 1 : p.v
          if (p.a < 0) {
            q.line.length = 0
            q.mem = (q.mem + 1) % p.v
            v = q.mem === 0 ? 1 : 0
            pulse[c] = v
          } else {
            while (q.line.length > n) q.line.shift()
            const old = q.line.length === n ? q.line[0] : 0
            v = old >> 1
            pulse[c] = old & 1
          }
          break
        }
        default:
          continue
      }
      sig[c] = v
    }
    for (const c of this.order) {
      const p = cells[c]!,
        q = this.runs[c],
        a = this.value(p.a),
        b = this.value(p.b),
        hit = (a > 0 && was(p.a)) || (b > 0 && was(p.b))
      let v = 0,
        event: boolean | number = hit
      switch (p.k) {
        case K.and:
          v = a > 0 && b > 0 ? 1 : 0
          break
        case K.or:
          v = a > 0 || b > 0 ? 1 : 0
          break
        case K.xor:
          v = a > 0 !== b > 0 ? 1 : 0
          break
        case K.not:
          v = a > 0 ? 0 : 1
          event = 0
          break
        case K.latch:
          if (a > 0) q.mem = 1
          if (b > 0) q.mem = 0
          v = q.mem
          event = 0
          break
        case K.counter:
          if (a > 0 && (was(p.a) || q.turn === 0)) q.mem++
          q.turn = a > 0 ? 1 : 0
          if (b > 0) q.mem = 0
          if (q.mem >= p.v) {
            q.mem = 0
            v = 1
          }
          event = v
          break
        case K.compare: {
          const n = p.b >= 0 ? b : p.v % 100,
            op = Math.floor(p.v / 100)
          v = p.a >= 0 && (op === 0 ? a >= n : op === 1 ? a < n : a === n) ? 1 : 0
          break
        }
        default: // lamp and buzzer mirror their wire
          v = a
      }
      pulse[c] = v > 0 && (event || !sig[c]) ? 1 : 0
      sig[c] = v
      if (p.k === K.buzzer && pulse[c]) {
        this.events.push(['buzz', c, p.v])
        this.hear(p.v)
      }
    }
    for (const c of this.list) {
      const p = cells[c]!
      if (p.k === K.timer && p.a >= 0) this.runs[c].line.push(this.value(p.a) * 2 + (was(p.a) ? 1 : 0))
    }
    for (const c of this.list) if (!def(cells[c]!.k).out || !instant.has(cells[c]!.k)) pulse[c] = 0
  }
  // A night guard opens the door when the right note rings and a wanted parcel waits outside.
  private hear(note: number) {
    for (const o of this.orders) {
      if (o.guard !== note || o.cross) continue
      const waiting = [0, 1, 2, 3].some((d) => {
        const n = step(this.plan, o.cell, (d + 2) % 4)
        if (n < 0 || !this.plan.cells[n]) return false
        const item = this.runs[n].item ?? this.ready(n)
        return !!item && this.exits(n).includes(d) && this.lists(o, item) >= 0
      })
      if (waiting) o.open = 3
      else o.cross = 10
      this.events.push([waiting ? 'door' : 'grump', o.cell, note])
    }
  }

  // --- machines ---
  private act() {
    const { cells } = this.plan
    for (const o of this.orders) {
      if (o.cross) o.cross--
      if (o.open) o.open--
    }
    for (const c of this.list) {
      const p = cells[c]!,
        q = this.runs[c]
      if (q.jam) continue
      if (q.wait > 0 && --q.wait === 0 && q.item && q.work) {
        if (p.k === K.stamper) this.finish(c, q.item, q.item.k | STAMP, 'stamp', 3)
        if (p.k === K.painter) this.finish(c, q.item, (q.item.k & ~(7 | STAMP)) | p.v, 'paint', 4)
        if (p.k === K.wrapper) this.finish(c, q.item, (q.item.k & ~STAMP) | WRAP, 'wrap', 5)
      }
      if (p.k === K.packer && !q.item && q.held.length) {
        if (p.a >= 0 ? this.value(p.a) > 0 : q.held.length === boxful) {
          const box: Item = { id: this.ids++, k: boxOf(q.held.map((i) => i.k)) }
          if (q.held.some((i) => i.hand)) box.hand = true
          q.held.length = 0
          q.item = box
          q.wait = 1
          this.energy += 4
          this.events.push(['box', c, box.k])
        }
      }
      if (p.k === K.chute) this.feed(c, p.v, !!p.f)
    }
    if (this.loose.length)
      this.loose = this.loose.filter((l) => {
        const p = cells[l.c]
        return !(p && carries.has(p.k) && this.drop(l.c, l.item))
      })
  }
  private finish(c: number, item: Item, k: number, event: string, energy: number) {
    item.k = k
    this.energy += energy
    this.runs[c].work = false
    this.events.push([event, c, k])
  }
  private feed(c: number, v: number, fixed: boolean) {
    const q = this.runs[c]
    if (q.item || !this.open || this.beat < q.mem) return
    let k: number | undefined,
      every = 0
    if (fixed) {
      const f = this.feeds.find((f) => f.cell === c)
      if (!f?.list.length) return
      k = f.extra?.shift() ?? f.list[f.at++ % f.list.length]
      every = f.every
    } else {
      // A tiny generator per tile keeps free-build chutes reproducible.
      q.turn = (Math.imul(q.turn || c + 7, 1664525) + 1013904223) >>> 0
      const n = q.turn >>> 16,
        what = v % 10
      k = what < 5 ? what : what === 6 && n % 5 === 0 ? JUNK : (n >> 3) % 5
      k |= (1 + ((n >> 6) % 9)) << 5
      every = paces[Math.floor(v / 10)]
    }
    if (this.count >= this.limit) return
    q.item = { id: this.ids++, k }
    q.mem = this.beat + every
    this.made += units(k)
    this.events.push(['new', c, k])
  }

  // --- hands ---
  // Put a parcel down on a machine. It rests one beat, so a scanner always sees it.
  drop(c: number, item: Item): boolean {
    if (this.stale) this.refresh()
    const p = this.plan.cells[c]
    if (!p || !carries.has(p.k)) return false
    const q = this.runs[c]
    if (q.jam || !this.space(c)) return false
    if (p.k === K.tunnel && !this.exit.has(c)) return false
    if (p.k === K.packer && isBox(item.k)) return false
    if (p.k === K.dock && this.wanted(c, item) < 0) return false
    this.arrive(c, item)
    if (q.item === item) q.wait = Math.max(1, q.wait)
    return true
  }
  // Take the parcel a hand can reach on this tile.
  take(c: number): Item | undefined {
    const i = this.loose.findLastIndex((l) => l.c === c)
    if (i >= 0) return this.hold(this.loose.splice(i, 1)[0].item)
    const p = this.plan.cells[c],
      q = this.runs[c]
    if (!p || q.jam) return
    if (p.k === K.buffer || (p.k === K.packer && !q.item)) return this.hold(q.held.pop())
    if (!q.item || (!openTop.has(p.k) && (q.wait > 0 || p.k === K.tunnel))) return
    const item = q.item
    q.item = undefined
    q.work = false
    return this.hold(item)
  }
  private hold(item?: Item) {
    if (item) item.hand = true
    return item
  }
  // Where a parcel comes to rest when it cannot stay on tile `c`.
  spot(c: number) {
    const { w, h, cells } = this.plan,
      x = c % w,
      y = Math.floor(c / w)
    for (let ring = 0; ring < 8; ring++)
      for (let dy = -ring; dy <= ring; dy++)
        for (let dx = -ring; dx <= ring; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== ring) continue
          const tx = x + dx,
            ty = y + dy,
            t = ty * w + tx
          if (tx < 0 || ty < 0 || tx >= w || ty >= h || cells[t]) continue
          if (this.loose.filter((l) => l.c === t).length < 3) return t
        }
    return c
  }
  // One good kick. Junk needs one, a broken machine three.
  kick(c: number): 'none' | 'more' | 'fixed' {
    const q = this.runs[c]
    if (!q.jam || !this.plan.cells[c]) return 'none'
    if (++q.fix < (q.jam === 2 ? 3 : 1)) return 'more'
    if (q.jam === 1 && q.item) {
      this.loose.push({ item: q.item, c: this.spot(c) })
      q.item = undefined
    }
    q.jam = q.fix = 0
    return 'fixed'
  }
  pull(c: number) {
    const p = this.plan.cells[c],
      q = this.runs[c]
    if (p?.k === K.lever) q.mem = q.mem ? 0 : 1
    else if (p?.k === K.button) q.mem = 1
    else return false
    return true
  }
  // Open the chutes. Some of them start a little later.
  start() {
    this.open = true
    for (const f of this.feeds) this.runs[f.cell].mem = this.beat + f.wait
  }
  // Send every parcel home and rewind the clocks. The plan stays.
  reset() {
    const levers = this.runs.map((q, c) => (this.plan.cells[c]?.k === K.lever ? q.mem : 0))
    this.runs = this.runs.map(fresh)
    levers.forEach((v, c) => v && (this.runs[c].mem = v))
    this.sig.fill(0)
    this.pulse.fill(0)
    this.loose = []
    this.energy = this.made = this.binned = this.shipped = 0
    this.events = []
    this.open = false
    for (const o of this.orders) {
      o.got.fill(0)
      o.at = o.open = o.cross = 0
    }
    for (const f of this.feeds) {
      f.at = 0
      f.extra = undefined
    }
    this.stale = true
  }
}
export const order = (cell: number, want: Want[], more: Partial<Order> = {}): Order => ({
  cell,
  want,
  got: want.map(() => 0),
  at: 0,
  open: 0,
  cross: 0,
  ...more,
})
export const wants = (...list: [string, number, number?, number?][]): Want[] =>
  list.map(([s, n, lo, hi]) => ({
    k: face(look(s)),
    n,
    ...(lo !== undefined ? { lo } : {}),
    ...(hi !== undefined ? { hi } : {}),
  }))
