// Client model: the floor as this player sees it, instant edits, snapshots between beats, and every mouse and key action.
import type { GameProps } from '../../packages/game-sdk'
import type { PixelView } from '../common/pixel'
import { T } from './art'
import { type Cable, cableTones, hang } from './cables'
import { type Category, K, type Kind, categories, cycle, def, fit, kinds } from './parts'
import {
  type Cell,
  type Edit,
  type Packed,
  type Placed,
  type Plan,
  type Rule,
  blank,
  edit,
  heading,
  route,
  step,
  tunnels,
  unpack,
} from './layout'
import { type Level, floorOf } from './levels'
import { beatTicks } from './pace'

export type Clip = {
  w: number
  h: number
  list: {
    x: number
    y: number
    k: number
    r: number
    m: number
    v: number
    a?: [number, number]
    b?: [number, number]
  }[]
}
export type Tool =
  | { t: 'hand' }
  | { t: 'part'; k: number; r: number; m: number; v: number }
  | { t: 'copy' }
  | { t: 'paste'; clip: Clip }
export type Snap = {
  beat: number
  items: Map<number, { k: number; c: number; at: number }> // at: 0 on top, 1 inside, 2 on the ground
  sig: Map<number, number>
  st: Map<number, [jam: number, wait: number, mem: number, fix: number]>
  ev: [string, number, number][]
}
export type Mate = {
  id: string
  name: string
  slot: number
  team: number
  x: number
  y: number
  tx: number
  ty: number
  cx: number
  cy: number
  sx: number
  sy: number
  tool: number
  hold: number
  face: number
  flip: boolean
  pose: string
  until: number
  seen: number
  emote: number
  emoteAt: number
  hop: number
  moving: boolean
  still: number
}
export type Fx = { n: string; c: number; k: number; who?: string }
export type Fly = {
  id: number
  k: number
  a: [number, number]
  b: [number, number]
  at: number
  s: number
  by: string
}
type Drag =
  | { t: 'press'; c: number; x: number; y: number }
  | { t: 'belt'; last: number; mine: Set<number>; g: number }
  | { t: 'place'; last: number; g: number }
  | { t: 'tunnel'; from: number; g: number }
  | { t: 'cut'; last: number; g: number; hit: boolean }
  | { t: 'wire'; from: number }
  | { t: 'move'; from: number }
  | { t: 'area'; from: number }
  | { t: 'pan'; x: number; y: number }
export const hand: Tool = { t: 'hand' }
const now = () => performance.now() / 1000
export class Desk {
  level: Level
  plan: Plan
  rev = -1
  s: any
  tool: Tool = hand
  cat: Category = 'move'
  clip?: Clip
  hover = -1 // tile under the pointer
  point = { x: 0, y: 0, over: false } // world pixels
  picked = -1 // machine with an open settings card
  drag?: Drag
  hovered = -1 // parcel under the pointer
  aim?: { c: number; port: number } // wire target
  mates = new Map<string, Mate>()
  flights: Fly[] = []
  snaps: Snap[] = []
  head = 0
  pet = { x: 0, y: 0, walk: false, flip: false, lift: 0 }
  zoom = 1
  pan = { x: 0, y: 0 }
  emoting = false
  lit = false // wires on top
  hint = 0 // steps of help opened on this level
  view?: PixelView
  props!: GameProps
  onFx?: (fx: Fx) => void
  onEvent?: (e: [string, number, number], beat: number) => void
  placed: { c: number; at: number }[] = [] // pop animation
  gone: { p: NonNullable<Cell>; c: number; at: number }[] = []
  version = 0
  coach = { belt: false, start: false, wire: false, grab: false }
  private base: Plan
  private pending: { n: number; op: Edit }[] = []
  private seq = 1
  private strokes = 1
  private lastBeat = 0
  private asked = 0
  private subs = new Set<() => void>()
  private sent = { t: 0, text: '' }
  private turn = 0
  constructor(state: any, options: Record<string, unknown>) {
    this.mode = String(options.mode)
    this.s = state
    this.level = floorOf(this.mode, state.level ?? 0)
    this.base = blank(this.level.w, this.level.h)
    this.plan = blank(this.level.w, this.level.h)
  }
  readonly mode: string
  listen = (f: () => void) => {
    this.subs.add(f)
    return () => {
      this.subs.delete(f)
    }
  }
  touch() {
    this.version++
    this.subs.forEach((f) => f())
  }
  get me() {
    return this.mates.get(this.props.me.id)
  }
  get team() {
    return this.me?.team ?? -1
  }
  get allow(): Kind[] {
    const list = this.s.allow ? (this.s.allow as number[]).map((k) => kinds[k]) : this.level.parts
    return kinds.filter((k) => list.includes(k))
  }
  shelf(cat = this.cat): Kind[] {
    const list = this.allow.filter((k) => def(K[k]).cat === cat)
    return cat === 'move' && this.mode === 'sandbox' ? [...list, 'chute', 'dock'] : list
  }
  get rule(): Rule {
    const team = this.team
    return { allow: new Set(this.allow.map((k) => K[k])), can: (c) => team < 0 || this.half(c) === team }
  }
  half = (c: number) => {
    const x = c % this.plan.w,
      mid = this.plan.w >> 1
    return x === mid ? 2 : x < mid ? 0 : 1
  }
  send(data: unknown) {
    this.props.send(data)
  }

  // --- server messages ---
  take(s: any) {
    if (s === this.s && this.snaps.length) return
    const old = this.s
    this.s = s
    if (s.level !== undefined && s.level !== old.level) this.swap()
    for (const c of s.crew) {
      let m = this.mates.get(c.id)
      if (!m)
        this.mates.set(
          c.id,
          (m = {
            ...c,
            tx: c.x,
            ty: c.y,
            cx: 0,
            cy: -5,
            sx: c.x,
            sy: c.y,
            tool: -1,
            face: 0,
            flip: false,
            pose: '',
            until: 0,
            seen: 0,
            emote: -1,
            emoteAt: 0,
            hop: 0,
            moving: false,
            still: 0,
          } as Mate),
        )
      m.name = c.name
      m.team = c.team
      m.slot = c.slot
      m.hold = c.hold
    }
    for (const id of this.mates.keys()) if (!s.crew.some((c: any) => c.id === id)) this.mates.delete(id)
    const items: Snap['items'] = new Map(),
      sig: Snap['sig'] = new Map(),
      st: Snap['st'] = new Map()
    for (let i = 0; i < s.it.length; i += 3) {
      const raw = s.it[i + 2]
      items.set(s.it[i], { k: s.it[i + 1], c: raw % 10000, at: Math.floor(raw / 10000) })
    }
    for (let i = 0; i < s.sg.length; i += 2) sig.set(s.sg[i], s.sg[i + 1])
    for (let i = 0; i < s.st.length; i += 5)
      st.set(s.st[i], [s.st[i + 1], s.st[i + 2], s.st[i + 3], s.st[i + 4]])
    const ev = s.ev.find((e: any) => e.b === s.beat)?.e ?? []
    const snap = { beat: s.beat, items, sig, st, ev },
      top = this.snaps.at(-1)
    if (top && s.beat < top.beat) this.snaps = []
    if (this.snaps.at(-1)?.beat === s.beat) this.snaps[this.snaps.length - 1] = snap
    else {
      this.snaps.push(snap)
      this.lastBeat = now()
    }
    if (this.snaps.length > 5) this.snaps.shift()
    for (const e of s.ev as { b: number; e: Snap['ev'] }[]) {
      if (e.b <= this.turn || !this.onEvent) continue
      for (const x of e.e) this.onEvent(x, e.b)
    }
    if (s.beat < this.turn) this.turn = 0
    this.turn = Math.max(this.turn, s.beat)
    // Ask again when an edit got lost.
    if (s.rev !== this.rev && now() - this.asked > 0.6) {
      this.asked = now()
      this.send({ type: 'sync' })
    }
    this.touch()
  }
  private swap() {
    this.level = floorOf(this.mode, this.s.level ?? 0)
    this.picked = -1
    this.hint = 0
    this.tool = hand
    this.zoom = 1
    this.snaps = []
    this.turn = 0
    if (!this.level.parts.some((k) => def(K[k]).cat === this.cat)) this.cat = 'move'
  }
  event(e: any) {
    if (e.type === 'plan') {
      if (this.level.w !== e.w || this.level.h !== e.h) this.level = floorOf(this.mode, this.s.level ?? 0)
      this.base = blank(e.w, e.h)
      for (const l of e.l as Packed[]) this.base.cells[l[0]] = unpack(l)
      this.rev = e.rev
      this.pending = []
      this.snaps = []
      this.rebuild()
    } else if (e.type === 'edit') {
      if (e.by === this.props.me.id) this.pending = this.pending.filter((p) => p.n > e.n && e.n > 0)
      if (e.l.length) {
        if (e.rev !== this.rev + 1) return
        this.rev = e.rev
        const at = now()
        for (const l of e.l as Packed[]) {
          const next = l.length > 1 ? unpack(l) : undefined,
            old = this.base.cells[l[0]]
          if (e.by !== this.props.me.id) {
            if (next && next.k !== old?.k) this.placed.push({ c: l[0], at })
            if (!next && old) this.gone.push({ p: old, c: l[0], at })
          }
          this.base.cells[l[0]] = next
        }
        const m = this.mates.get(e.by)
        if (m) {
          m.pose = 'build'
          m.until = at + 0.7
        }
      }
      this.rebuild()
    } else if (e.type === 'crew') {
      for (const [id, x, y, tx, ty, cx, cy, tool, hold] of e.l) {
        const m = this.mates.get(id)
        if (!m) continue
        const mine = id === this.props.me.id
        // My own worker already runs towards the click. Only large differences are corrected.
        if (!mine || Math.hypot(m.x - x, m.y - y) > 2.5) Object.assign(m, { sx: x, sy: y })
        else Object.assign(m, { sx: m.x * 0.7 + x * 0.3, sy: m.y * 0.7 + y * 0.3 })
        Object.assign(m, { cx, cy, tool, hold })
        if (!mine || now() > m.seen) Object.assign(m, { tx, ty })
      }
      const [x, y, walk] = e.cat
      if (Math.abs(x - this.pet.x) > 0.02) this.pet.flip = x < this.pet.x
      Object.assign(this.pet, { x, y, walk: !!walk })
    } else if (e.type === 'fly')
      this.flights.push({ id: e.id, k: e.k, a: e.a, b: e.b, at: now(), s: e.s, by: e.by })
    else if (e.type === 'fx') this.onFx?.(e)
  }
  private rebuild() {
    this.plan = { ...this.base, cells: this.base.cells.slice() }
    for (const p of this.pending) edit(this.plan, p.op, this.rule)
    if (this.picked >= 0 && !this.plan.cells[this.picked]) this.picked = -1
    this.touch()
  }
  // Show an edit now and let the server confirm it.
  do(op: Edit, g = 0) {
    const list = edit(this.plan, op, this.rule)
    if (!list.length) return false
    const n = this.seq++,
      at = now()
    this.pending.push({ n, op })
    this.send({ type: 'edit', e: op, g, n })
    for (const [c, before, after] of list) {
      if (after && after.k !== before?.k) this.placed.push({ c, at })
      if (!after && before) this.gone.push({ p: before, c, at })
    }
    if (this.placed.length > 80) this.placed.splice(0, 40)
    const m = this.me
    if (m) {
      m.pose = 'build'
      m.until = at + 0.7
    }
    if (op.t === 'put') this.coach.belt ||= this.belts >= 8
    if (op.t === 'wire' && op.from >= 0) this.coach.wire = true
    this.plan = { ...this.plan }
    this.touch()
    return true
  }
  get belts() {
    return this.plan.cells.filter((p) => p && !p.f).length
  }
  get sound() {
    return this.view?.audio
  }

  // --- time ---
  get beatLength() {
    return beatTicks / 60 / (this.s.speed || 1)
  }
  tick(dt: number) {
    const top = this.snaps.at(-1)
    if (top) {
      const goal = Math.min(top.beat, top.beat - 1 + (now() - this.lastBeat) / this.beatLength - 0.1)
      if (Math.abs(goal - this.head) > 1.8) this.head = goal
      else this.head += dt / this.beatLength + (goal - this.head) * Math.min(1, dt * 5)
      this.head = Math.min(top.beat, Math.max(top.beat - 2, this.head))
    }
    const t = now()
    this.flights = this.flights.filter((f) => t - f.at < f.s + 0.12)
    this.placed = this.placed.filter((p) => t - p.at < 0.3)
    this.gone = this.gone.filter((p) => t - p.at < 0.22)
    if (t - this.sent.t > 0.07) {
      const text = `${(this.point.x / T).toFixed(1)},${(this.point.y / T).toFixed(1)},${this.toolId}`
      if (text !== this.sent.text) {
        this.sent = { t, text }
        const [x, y, tool] = text.split(',').map(Number)
        this.send({ type: 'cursor', x, y, tool })
      }
    }
  }
  get toolId() {
    return this.tool.t === 'part' ? this.tool.k : this.tool.t === 'hand' ? -1 : -2
  }
  snapAt(beat: number) {
    return this.snaps.find((s) => s.beat >= beat) ?? this.snaps.at(-1)
  }

  // --- tools ---
  choose(k: number) {
    const d = def(k),
      old = this.tool.t === 'part' ? this.tool : undefined
    if (old?.k === k) this.tool = hand
    else this.tool = { t: 'part', k, r: old?.r ?? 0, m: 0, v: fit(k, d.start ?? 0) }
    this.picked = -1
    this.lit = false
    this.sound?.play('pick')
    this.touch()
  }
  drop() {
    this.tool = hand
    this.drag = undefined
    this.picked = -1
    this.touch()
  }
  pipette(c: number) {
    const p = this.plan.cells[c]
    if (!p || !this.rule.allow.has(p.k)) return this.drop()
    this.tool = { t: 'part', k: p.k, r: p.r, m: p.m, v: p.v }
    this.cat = def(p.k).cat ?? 'move'
    this.picked = -1
    this.sound?.play('pick', { rate: 1.2 })
    this.touch()
  }
  tune(c: number, by: number) {
    const p = this.plan.cells[c]
    if (p && this.do({ t: 'tune', c, v: cycle(p.k, p.v, by) })) this.sound?.play('toggle')
  }
  key(k: string, shift: boolean) {
    const t = this.tool,
      p = this.plan.cells[this.hover]
    if (k.startsWith('Digit')) {
      const n = +k.slice(5)
      if (n === 0) this.zoom = 1
      else if (this.emoting) {
        if (n <= 6) this.emote(n - 1)
      } else {
        const kind = this.shelf()[n - 1]
        if (kind) this.choose(K[kind])
      }
      return
    }
    const cat = categories.find((c) => 'Key' + c.key === k)
    if (cat) {
      if (this.shelf(cat.id).length) {
        this.cat = cat.id
        this.sound?.play('tab')
        this.touch()
      }
      return
    }
    switch (k) {
      case 'KeyR': {
        const by = shift ? 3 : 1
        if (t.t === 'part') this.tool = { ...t, r: (t.r + by) % 4 }
        else if (t.t === 'paste') this.tool = { t: 'paste', clip: spin(t.clip) }
        else if (p) this.do({ t: 'turn', c: this.hover, r: (p.r + by) % 4, m: p.m })
        this.sound?.play('snap')
        break
      }
      case 'KeyF':
        if (t.t === 'part') this.tool = { ...t, m: 1 - t.m }
        else if (p) this.do({ t: 'turn', c: this.hover, r: p.r, m: 1 - p.m })
        this.sound?.play('snap')
        break
      case 'KeyT':
        if (t.t === 'part') this.tool = { ...t, v: cycle(t.k, t.v, shift ? -1 : 1) }
        else this.tune(this.hover, shift ? -1 : 1)
        break
      case 'KeyQ':
        if (t.t === 'hand' && p) this.pipette(this.hover)
        else this.drop()
        break
      case 'KeyB':
        this.tool = t.t === 'copy' ? hand : { t: 'copy' }
        break
      case 'KeyG':
        this.emoting = !this.emoting
        break
      case 'KeyY':
        this.lit = !this.lit
        break
      case 'Delete':
      case 'Backspace':
        if (this.do({ t: 'cut', c: [this.hover] })) this.sound?.play('remove')
        break
      case 'Space':
        if (this.mode !== 'vs') this.send({ type: 'pause', on: !this.s.paused })
        break
      case 'KeyN':
        this.send({ type: 'step' })
        break
      case 'Enter':
        this.start()
        break
      case 'KeyE':
        this.bell()
    }
    this.touch()
  }
  combo(k: string, shift: boolean) {
    if (k === 'KeyZ') this.send({ type: shift ? 'redo' : 'undo' })
    else if (k === 'KeyY') this.send({ type: 'redo' })
    else if (k === 'KeyC') this.tool = { t: 'copy' }
    else if (k === 'KeyV' && this.clip) this.tool = { t: 'paste', clip: this.clip }
    else return false
    this.sound?.play('tab')
    this.touch()
    return true
  }
  start() {
    if (this.s.phase !== 'plan') return
    this.send({ type: 'start' })
    this.coach.start = true
  }
  emote(n: number) {
    this.send({ type: 'emote', n })
    this.emoting = false
    this.touch()
  }
  bell() {
    this.send({ type: 'hands', what: 'bell' })
  }

  // --- mouse ---
  cellAt(x: number, y: number) {
    const cx = Math.floor(x / T),
      cy = Math.floor(y / T)
    return cx < 0 || cy < 0 || cx >= this.plan.w || cy >= this.plan.h ? -1 : cy * this.plan.w + cx
  }
  // Tall machines are easier to hit when their upper half counts as well.
  private pickCell(x: number, y: number) {
    const c = this.cellAt(x, y)
    if (c >= 0 && this.plan.cells[c]) return c
    const under = this.cellAt(x, y + 13),
      p = under < 0 ? undefined : this.plan.cells[under]
    return p && p.k !== K.belt && p.k !== K.block ? under : c
  }
  move(x: number, y: number, over: boolean) {
    Object.assign(this.point, { x, y, over })
    const hands = this.tool.t === 'hand' && !this.drag
    const c = hands ? this.pickCell(x, y) : this.cellAt(x, y)
    if (c !== this.hover) {
      this.hover = c
      this.touch()
    }
    const d = this.drag
    if (!d) return
    if (d.t === 'press' && Math.hypot(x - d.x, y - d.y) > 5) {
      const p = this.plan.cells[d.c]
      if (p && def(p.k).out) this.drag = { t: 'wire', from: d.c }
      else if (p && !p.f && this.me && this.me.hold < 0) this.drag = { t: 'move', from: d.c }
      else this.drag = { t: 'pan', x: d.x, y: d.y }
      this.picked = -1
      this.touch()
    } else if (d.t === 'pan') {
      this.pan.x += d.x - x
      this.pan.y += d.y - y
      this.point.x = d.x
      this.point.y = d.y
    } else if (d.t === 'belt') this.stroke(d, c)
    else if (d.t === 'place' && c >= 0 && c !== d.last && this.tool.t === 'part') {
      d.last = c
      this.place(c, d.g)
    } else if (d.t === 'cut' && c >= 0 && c !== d.last) {
      const path = d.last < 0 ? [c] : route(this.plan.w, d.last, c)
      d.last = c
      if (this.do({ t: 'cut', c: path }, d.g)) {
        d.hit = true
        this.sound?.play('remove', { gap: 0.05 })
      }
    } else if (d.t === 'wire') {
      const c2 = this.pickCell(x, y),
        p = this.plan.cells[c2],
        ins = p && c2 !== d.from ? def(p.k).ins.length : 0
      this.aim = ins && this.rule.can(c2) ? { c: c2, port: ins > 1 && x % T > T / 2 ? 1 : 0 } : undefined
    }
  }
  private place(c: number, g: number) {
    if (this.tool.t !== 'part') return
    const { k, r, m, v } = this.tool
    if (this.do({ t: 'put', p: [[c, k, r, m, v]] }, g)) this.sound?.play('place')
  }
  // Lay belts through every tile the pointer crossed and bend them to follow it.
  private stroke(d: Extract<Drag, { t: 'belt' }>, to: number) {
    if (to < 0 || to === d.last || this.tool.t !== 'part') return
    const { w, cells } = this.plan
    if (this.view?.keys.has('ShiftLeft')) {
      const dx = (to % w) - (d.last % w),
        dy = Math.floor(to / w) - Math.floor(d.last / w)
      to = Math.abs(dx) >= Math.abs(dy) ? d.last + dx : d.last + dy * w
    }
    const p: Placed[] = [],
      kind = (c: number) => p.findLast((e) => e[0] === c)?.[1] ?? cells[c]?.k
    let last = d.last,
      r = this.tool.r
    for (const c of route(w, last, to)) {
      r = heading(w, last, c)
      if (kind(last) === K.belt) p.push([last, K.belt, r, 0, 0])
      const there = cells[c]
      if (!there || d.mine.has(c)) {
        if (kind(c) === undefined || kind(c) === K.belt) p.push([c, K.belt, r, 0, 0])
        d.mine.add(c)
      }
      last = c
    }
    d.last = last
    this.tool = { ...this.tool, r }
    if (p.length && this.do({ t: 'put', p }, d.g)) this.sound?.play('snap', { gap: 0.03 })
  }
  down(button: number) {
    const c = this.hover,
      t = this.tool,
      g = ++this.strokes
    this.emoting = false
    if (button === 1) {
      this.drag = { t: 'pan', x: this.point.x, y: this.point.y }
      return
    }
    if (button === 2) {
      const hit = c >= 0 && this.do({ t: 'cut', c: [c] }, g)
      if (hit) this.sound?.play('remove')
      this.drag = { t: 'cut', last: c, g, hit }
      return
    }
    if (c < 0 && t.t !== 'hand') return
    if (t.t === 'part' && t.k === K.belt) {
      this.drag = { t: 'belt', last: c, mine: new Set(), g }
      const old = this.plan.cells[c]
      if (!old || old.k === K.belt) {
        this.drag.mine.add(c)
        this.place(c, g)
      }
    } else if (t.t === 'part' && t.k === K.tunnel) this.drag = { t: 'tunnel', from: c, g }
    else if (t.t === 'part') {
      this.drag = { t: 'place', last: c, g }
      this.place(c, g)
    } else if (t.t === 'copy') this.drag = { t: 'area', from: c }
    else if (t.t === 'paste') this.paste(t.clip, c, g)
    else this.drag = { t: 'press', c, x: this.point.x, y: this.point.y }
    this.touch()
  }
  up() {
    const d = this.drag,
      c = this.hover
    this.drag = undefined
    if (!d) return
    if (d.t === 'press') this.click(d.c)
    else if (d.t === 'cut' && !d.hit) {
      const w = this.wireNear(this.point.x, this.point.y)
      if (w) {
        this.do({ t: 'wire', from: -1, to: w.to, port: w.port })
        this.sound?.play('remove')
      } else if (this.tool.t !== 'hand') this.drop()
      else this.picked = -1
    } else if (d.t === 'tunnel') this.dig(d.from, c, d.g)
    else if (d.t === 'wire' && this.aim) {
      const p = this.plan.cells[this.aim.c]!,
        same = (this.aim.port ? p.b : p.a) === d.from
      if (this.do({ t: 'wire', from: same ? -1 : d.from, to: this.aim.c, port: this.aim.port }))
        this.sound?.play(same ? 'remove' : 'relay')
    } else if (d.t === 'move' && c >= 0) {
      if (this.do({ t: 'move', from: d.from, to: c })) this.sound?.play('place')
    } else if (d.t === 'area' && c >= 0) this.copy(d.from, c)
    this.aim = undefined
    this.touch()
  }
  private click(c: number) {
    const m = this.me
    if (!m) return
    const mate = [...this.mates.values()].find(
      (o) =>
        o !== m &&
        Math.abs(o.x * T - this.point.x) < 9 &&
        this.point.y < o.y * T + 3 &&
        this.point.y > o.y * T - 24,
    )
    if (m.hold >= 0) {
      const to = mate ? this.cellAt(mate.x * T, mate.y * T) : c
      if (to >= 0) this.act(to, { what: 'put', ...(mate ? { to: mate.id } : {}) }, 5.5)
      return
    }
    const jam = this.snaps.at(-1)?.st.get(c)?.[0]
    // A stuck machine gets the kick, even with a parcel on top.
    if (this.hovered >= 0 && c >= 0 && !jam) {
      this.coach.grab = true
      return this.act(c, { what: 'grab', id: this.hovered }, 0.9)
    }
    if (c < 0) return
    const p = this.plan.cells[c]
    const cat =
      Math.hypot(this.pet.x * T - this.point.x, this.pet.y * T - 4 - this.pet.lift - this.point.y) < 9
    if (jam || cat || p?.k === K.lever || p?.k === K.button) return this.act(c, { what: 'use' }, 0.9)
    if (p && p.k !== K.block && !(p.f && p.k === K.dock)) {
      this.picked = this.picked === c ? -1 : c
      this.sound?.play('tab')
    } else {
      this.picked = -1
      this.act(c, { what: 'walk' }, 0)
    }
  }
  // The worker starts running before the server answers.
  private act(c: number, what: Record<string, unknown>, gap: number) {
    const m = this.me
    if (!m || !this.rule.can(c)) return
    this.send({ type: 'hands', c, ...what })
    const x = (c % this.plan.w) + 0.5,
      y = Math.floor(c / this.plan.w) + 0.5,
      d = Math.hypot(m.x - x, m.y - y)
    m.seen = now() + 0.3
    if (d > gap) {
      m.tx = x + ((m.x - x) / d) * gap
      m.ty = Math.max(0.15, y + ((m.y - y) / d) * gap)
    }
  }
  private dig(from: number, to: number, g: number) {
    if (this.tool.t !== 'part') return
    const r = this.lean(from, to, this.tool.r),
      end = this.reach(from, to),
      p: Placed[] = [[from, K.tunnel, r, 0, 0]]
    if (end !== from) p.push([end, K.tunnel, r, 0, 0])
    this.tool = { ...this.tool, r }
    if (this.do({ t: 'put', p }, g)) this.sound?.play('place')
  }
  private copy(a: number, b: number) {
    const { w, cells } = this.plan
    const x0 = Math.min(a % w, b % w),
      y0 = Math.min(Math.floor(a / w), Math.floor(b / w)),
      cw = Math.abs((a % w) - (b % w)) + 1,
      ch = Math.abs(Math.floor(a / w) - Math.floor(b / w)) + 1
    const list: Clip['list'] = [],
      rel = (c: number): [number, number] | undefined => {
        const x = (c % w) - x0,
          y = Math.floor(c / w) - y0
        return c >= 0 && x >= 0 && y >= 0 && x < cw && y < ch ? [x, y] : undefined
      }
    for (let y = 0; y < ch; y++)
      for (let x = 0; x < cw; x++) {
        const p = cells[(y + y0) * w + x + x0]
        if (p && !p.f) list.push({ x, y, k: p.k, r: p.r, m: p.m, v: p.v, a: rel(p.a), b: rel(p.b) })
      }
    if (!list.length || list.length > 400) return
    this.clip = { w: cw, h: ch, list }
    this.tool = { t: 'paste', clip: this.clip }
    this.sound?.play('card')
  }
  clipCells(clip: Clip, c: number) {
    const { w, h } = this.plan,
      ox = (c % w) - (clip.w >> 1),
      oy = Math.floor(c / w) - (clip.h >> 1)
    const at = (q?: [number, number]) => {
      if (!q) return -1
      const x = q[0] + ox,
        y = q[1] + oy
      return x < 0 || y < 0 || x >= w || y >= h ? -1 : y * w + x
    }
    return clip.list.map((p) => ({ ...p, c: at([p.x, p.y]), wa: at(p.a), wb: at(p.b) }))
  }
  private paste(clip: Clip, c: number, g: number) {
    const list = this.clipCells(clip, c).filter((p) => p.c >= 0)
    const done = this.do({ t: 'put', p: list.map((p): Placed => [p.c, p.k, p.r, p.m, p.v]) }, g)
    for (const p of list) {
      if (p.wa >= 0) this.do({ t: 'wire', from: p.wa, to: p.c, port: 0 }, g)
      if (p.wb >= 0) this.do({ t: 'wire', from: p.wb, to: p.c, port: 1 }, g)
    }
    if (done) this.sound?.play('hammer')
  }
  cables: Cable[] = []
  private wireNear(x: number, y: number) {
    let best: { to: number; port: number } | undefined,
      near = 5
    for (const w of this.cables)
      for (let i = 0; i < w.pts.length; i += 6) {
        const d = Math.hypot(w.pts[i] - x, w.pts[i + 1] - y)
        if (d < near) {
          near = d
          best = w
        }
      }
    return best
  }
  // Refresh cable paths and return the dark, unpowered layer.
  wire() {
    this.cables = hang(this.plan)
    if (!this.cables.length) return
    const c = document.createElement('canvas')
    c.width = this.plan.w * T + 80
    c.height = this.plan.h * T + 100
    const g = c.getContext('2d')!
    g.translate(40, 60)
    for (const pass of [0, 1])
      for (const { from, pts } of this.cables) {
        g.fillStyle = pass ? cableTones[from % cableTones.length][0] : '#1a1024'
        for (let i = 0; i < pts.length; i += 2) {
          if (pass) g.fillRect(pts[i], pts[i + 1], 1, 1)
          else g.fillRect(pts[i] - 1, pts[i + 1], 3, 2)
        }
      }
    return c
  }
  linked(c: number, pipes = tunnels(this.plan)) {
    return pipes.exit.has(c) || pipes.entry.has(c)
  }
  // Direction and far end of a tunnel dragged from one tile to another.
  lean(from: number, to: number, r: number) {
    const { w } = this.plan,
      dx = (to % w) - (from % w),
      dy = Math.floor(to / w) - Math.floor(from / w)
    if (to < 0 || (!dx && !dy)) return r
    return Math.abs(dx) >= Math.abs(dy) ? (dx > 0 ? 0 : 2) : dy > 0 ? 1 : 3
  }
  reach(from: number, to: number) {
    if (to < 0) return from
    const { w } = this.plan,
      r = this.lean(from, to, -1),
      n = Math.max(Math.abs((to % w) - (from % w)), Math.abs(Math.floor(to / w) - Math.floor(from / w)))
    return r < 0 ? from : from + [1, w, -1, -w][r] * Math.min(6, n)
  }
  // Direction a belt is entered from, to pick a straight or a bend.
  bend(c: number) {
    const { cells } = this.plan,
      p = cells[c]!
    let side = -1,
      sides = 0
    for (let d = 0; d < 4; d++) {
      if (d === (p.r + 2) % 4) continue
      const n = step(this.plan, c, (d + 2) % 4)
      const q = n < 0 ? undefined : cells[n]
      if (!q || !gives(q, d)) continue
      if (d === p.r) return p.r
      side = d
      sides++
    }
    return sides === 1 ? side : p.r
  }
}
// Does part `q` hand parcels over in direction `d`?
export function gives(q: NonNullable<Cell>, d: number) {
  if (def(q.k).cat === undefined && q.k !== K.chute) return false
  if ([K.pusher, K.bin, K.dock, K.block].includes(q.k) || def(q.k).cat === 'logic') return false
  if (def(q.k).cat === 'sense' && q.k !== K.scanner && q.k !== K.scale) return false
  if (q.k === K.splitter) return d !== (q.r + 2) % 4
  if (q.k === K.sorter) return d === q.r || d === (q.r + (q.m ? 3 : 1)) % 4
  return d === q.r
}
function spin(c: Clip): Clip {
  const turn = (q?: [number, number]): [number, number] | undefined => q && [c.h - 1 - q[1], q[0]]
  return {
    w: c.h,
    h: c.w,
    list: c.list.map((p) => {
      const [x, y] = turn([p.x, p.y])!
      return { ...p, x, y, r: (p.r + 1) % 4, a: turn(p.a), b: turn(p.b) }
    }),
  }
}
