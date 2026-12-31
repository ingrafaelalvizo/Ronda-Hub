// Client copy of the chamber around the local explorer. It rebuilds from every snapshot, replays the inputs
// that the server has not confirmed and keeps machines, cubes and echoes at the same predicted moment.
import { Timeline } from '../common/predict'
import { movable, test, vectors, type Chamber, type Kind } from './format'
import { advance, housing, ids, passable, settleMachine, type Motion } from './machines'
import { extent, halfOf, idle, step, type Box, type Gate, type Input, type Pose, type Space } from './move'
import { unpackPose, type ActorRow, type EchoRow, type World } from './wire'

const dt = 1 / 60
export type Track = { serial: number; xs: number[]; ys: number[]; fs: number[] }
export type Moving = {
  x: number
  y: number
  px: number
  py: number
  ex: number
  ey: number
  a: number
  w: number
  vx: number
  vy: number
  by: number
  flip: number
}
export type Remote = { row: ActorRow; line: Timeline<Record<string, number>>; warps: number }
export type Shown = { x: number; y: number }
export class Shadow {
  seq = 0
  pose?: Pose
  world?: World
  frozen = false
  motion: Motion = { state: [], extra: [], on: {} }
  machine: (Box | undefined)[] = []
  crates: Moving[] = []
  others = new Map<number, Remote>()
  tracks = new Map<number, Track>() // by slot
  echoes: { row: EchoRow; n: number }[] = []
  gates: Gate[] = []
  note?: Space['note']
  slot = 0
  acc = 0
  kinds: Kind[] = [] // of every crate
  private last?: Pose
  private error = { x: 0, y: 0 }
  private pending: { seq: number; input: Input }[] = []
  private outbox: { seq: number; input: Input }[] = []
  private space!: Space
  private boxes: Box[] = []
  constructor(public map: Chamber) {
    this.load(map)
  }
  load(map: Chamber) {
    this.map = map
    this.machine = map.parts.map(housing)
    this.kinds = map.parts.filter((p) => movable.includes(p.k)).map((p) => p.k)
    this.boxes = []
    this.space = {
      map,
      boxes: this.boxes,
      gates: [],
      fields: [],
      fans: [],
      belts: new Map(),
      push: (id, dx, dy) => this.push(id, dx, dy),
    }
    this.motion = { state: map.parts.map(() => 0), extra: map.parts.map(() => 0), on: {} }
    this.crates = []
    this.others.clear()
    this.tracks.clear()
    this.echoes = []
    this.gates = []
    this.pending = []
    this.outbox = []
    this.pose = this.last = this.world = undefined
    this.error = { x: 0, y: 0 }
  }
  get lead() {
    return this.pending.length
  }

  // ── Snapshots ───────────────────────────────────────────────────────────────────────────────────────
  confirm(w: World) {
    const { me } = w,
      before = this.pose && {
        x: this.pose.x + this.error.x,
        y: this.pose.y + this.error.y,
        warps: this.pose.warps,
      },
      old = this.crates.map((c) => ({ x: c.x + c.ex, y: c.y + c.ey, by: c.by }))
    this.world = w
    this.motion = { state: w.state.slice(), extra: w.extra.slice(), on: this.motion.on }
    this.map.parts.forEach((p, i) => {
      const m = this.machine[i]
      if (m) settleMachine(p, m, w.state[i])
    })
    this.crates = w.c.map(([x, y, a, vx, vy, spin, by, flip]) => ({
      x,
      y,
      px: x,
      py: y,
      ex: 0,
      ey: 0,
      a,
      vx,
      vy,
      w: spin,
      by,
      flip,
    }))
    const byKey = new Map<string, Gate>()
    this.gates = w.g.map(([owner, side, x, y, nx, ny]) => {
      const g: Gate = { owner, side, x, y, nx, ny }
      byKey.set(owner + '/' + side, g)
      return g
    })
    for (const g of this.gates) g.to = byKey.get(g.owner + '/' + (1 - g.side))
    this.space.gates = this.gates
    this.echoes = w.e.map((row) => ({ row, n: row[2] }))
    for (const row of w.a) this.track(row)
    for (const slot of this.others.keys()) if (!w.a.some((r) => r[0] === slot)) this.others.delete(slot)
    if (!me) return
    this.slot = me.slot
    if (me.ack > this.seq) this.seq = me.ack
    this.pose = unpackPose(me.pose)
    this.pending = this.pending.filter((p) => p.seq > me.ack)
    this.last = { ...this.pose }
    const { note } = this
    this.space.note = undefined
    for (const { input } of this.pending) {
      this.last = { ...this.pose }
      this.forward(input)
    }
    this.space.note = note
    if (before) {
      const dx = before.x - this.pose.x,
        dy = before.y - this.pose.y
      // A respawn or a trip through a portal snaps at once.
      const near = Math.hypot(dx, dy) < 2.2 && before.warps === this.pose.warps
      this.error = near ? { x: dx, y: dy } : { x: 0, y: 0 }
    }
    this.crates.forEach((c, i) => {
      const o = old[i]
      if (!o || o.by !== c.by || Math.hypot(o.x - c.x, o.y - c.y) > 1.4) return
      c.ex = o.x - c.x
      c.ey = o.y - c.y
    })
  }
  private track(row: ActorRow) {
    let r = this.others.get(row[0])
    if (!r || r.warps !== row[13]) {
      r = { row, warps: row[13], line: new Timeline(70) }
      this.others.set(row[0], r)
    }
    r.row = row
    r.line.push({ x: row[1], y: row[2], vx: row[3], vy: row[4], ax: row[6], ay: row[7] })
  }

  // ── Prediction ──────────────────────────────────────────────────────────────────────────────────────
  // Advance by one frame of input. Returns messages that are ready to send.
  drive(delta: number, sample: () => Input) {
    this.acc = Math.min(0.1, this.acc + delta)
    while (this.acc >= dt) {
      this.acc -= dt
      const raw = sample(),
        input = this.frozen ? { ...idle, ax: raw.ax, ay: raw.ay } : raw,
        item = { seq: ++this.seq, input }
      this.pending.push(item)
      this.outbox.push(item)
      if (this.pending.length > 90) this.pending.shift()
      if (this.pose) {
        this.last = { ...this.pose }
        this.space.note = this.note
        this.forward(input)
      }
    }
    if (this.outbox.length < 2) return
    const list = this.outbox.splice(0)
    return {
      type: 'i',
      s: list[0].seq,
      l: list.map(({ input: i }) => [
        i.b,
        i.x,
        i.y,
        Math.round(i.ax * 100) / 100,
        Math.round(i.ay * 100) / 100,
      ]),
    }
  }
  private forward(input: Input) {
    const { motion, map, space } = this,
      on: Record<string, boolean> = {}
    map.parts.forEach((p, i) => {
      if (p.to && motion.state[i] > 0) on[p.to] = true
    })
    motion.on = on
    space.fields = []
    space.fans = []
    map.parts.forEach((p, i) => {
      const m = this.machine[i]
      if (m) advance(p, i, m, motion, dt)
      if (p.k === 'belt')
        for (let x = p.x; x < p.x + p.w!; x++)
          space.belts.set(p.y * map.w + x, p.s! * (test(p.if, on) ? 1 : -1))
      if ((p.k !== 'field' && p.k !== 'fan') || !test(p.if, on)) return
      const r = { x0: p.x, y0: p.y, x1: p.x + p.w!, y1: p.y + p.h! },
        [dx, dy] = vectors[p.d!]
      if (p.k === 'field') space.fields.push({ ...r, g: { down: 0, up: 1, left: 2, right: 3 }[p.d!] })
      else space.fans.push({ ...r, dx, dy, s: p.s! })
    })
    for (const c of this.crates) {
      c.px = c.x
      c.py = c.y
      if (c.by) continue
      c.x += c.vx * dt
      c.y += c.vy * dt
      c.a += c.w * dt
    }
    for (const e of this.echoes) e.n = Math.min(e.n + 1, e.row[3] - 1)
    this.collect()
    space.self = ids.actor + this.slot
    step(this.pose!, input, dt, space)
  }
  private collect() {
    const list = this.boxes
    list.length = 0
    this.map.parts.forEach((p, i) => {
      const m = this.machine[i]
      if (m && !passable(p, this.motion.state[i])) list.push(m)
    })
    this.crates.forEach((c, i) => {
      if (c.by) return
      const size = extent({ kind: this.kinds[i], body: c })
      list.push({ id: ids.crate + i, kind: 1, x: c.x, y: c.y, ...size, vx: c.vx, vy: c.vy })
    })
    const ahead = Math.min(8, this.lead) * dt
    for (const [slot, { row }] of this.others) {
      if (row[8] > 0 || slot === this.slot) continue
      const [hw, hh] = halfOf(row[5] & 3)
      list.push({
        id: ids.actor + slot,
        kind: 2,
        x: row[1] + row[3] * ahead,
        y: row[2] + (row[5] & 8 ? row[4] * ahead : 0),
        hw,
        hh,
        vx: row[5] & 8 ? row[3] : 0,
        vy: 0,
      })
    }
    for (const e of this.echoes) {
      const at = this.echo(e.row[0], e.n)
      if (!at) continue
      const [hw, hh] = halfOf(at.flags & 3)
      list.push({ id: ids.echo + e.row[0], kind: 2, x: at.x, y: at.y, hw, hh, vx: at.vx, vy: at.vy })
    }
  }
  echo(slot: number, n: number) {
    const row = this.echoes.find((e) => e.row[0] === slot)?.row,
      t = this.tracks.get(slot)
    if (!t || !row || t.serial !== row[1]) return
    const k = Math.min(n, t.xs.length - 1),
      j = Math.max(0, k - 1),
      dx = t.xs[k] - t.xs[j],
      dy = t.ys[k] - t.ys[j],
      jump = Math.hypot(dx, dy) > 0.7
    return { x: t.xs[k], y: t.ys[k], flags: t.fs[k], vx: jump ? 0 : dx / dt, vy: jump ? 0 : dy / dt }
  }
  private push(id: number, dx: number, dy: number) {
    const c = this.crates[id - ids.crate]
    if (!c || c.by) return
    if (dx && Math.sign(dx) * c.vx < 3) c.vx += Math.max(-0.9, Math.min(0.9, dx * 3 - c.vx))
    if (dy > 0) c.vy = Math.max(c.vy, 3.5)
  }

  // ── Display ─────────────────────────────────────────────────────────────────────────────────────────
  settle(delta: number) {
    const k = Math.exp(-delta * 13)
    this.error.x *= k
    this.error.y *= k
    for (const c of this.crates) {
      c.ex *= k
      c.ey *= k
    }
  }
  // Pose for this frame, between the last two simulated ticks.
  view(): Pose | undefined {
    const { pose: p, last: o } = this
    if (!p) return
    const f = o && o.warps === p.warps ? Math.min(1, this.acc / dt) : 1
    return {
      ...p,
      x: (o ? o.x + (p.x - o.x) * f : p.x) + this.error.x,
      y: (o ? o.y + (p.y - o.y) * f : p.y) + this.error.y,
    }
  }
  crateAt(i: number): Shown {
    const c = this.crates[i],
      f = Math.min(1, this.acc / dt)
    return { x: c.px + (c.x - c.px) * f + c.ex, y: c.py + (c.y - c.py) * f + c.ey }
  }
  // Friends render a little in the past, except when bodies touch. Then both share the predicted moment.
  friendAt(slot: number): (Shown & { ax: number; ay: number; vx: number; vy: number }) | undefined {
    const r = this.others.get(slot),
      s = r?.line.at()
    if (!r || !s) return
    const p = this.pose,
      row = r.row
    const ahead = Math.min(8, this.lead) * dt,
      soon = { x: row[1] + row[3] * ahead, y: row[2] + (row[5] & 8 ? row[4] * ahead : 0) }
    const touch = p && (p.on === ids.actor + slot || p.held === ids.actor + slot)
    return { x: touch ? soon.x : s.x, y: touch ? soon.y : s.y, ax: s.ax, ay: s.ay, vx: s.vx, vy: s.vy }
  }
}
