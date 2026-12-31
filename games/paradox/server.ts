import type { GameContext, GameServer, Player, Score } from '../../packages/game-sdk'
import { clamp } from '../common/net'
import { arenas } from './arenas'
import { sanitize, type Chamber } from './format'
import { Lab, type Actor } from './lab'
import { chambers } from './levels'
import { Bench } from './editor'
import { type Input } from './move'
import { read, write, type Save } from './save'
import { Match } from './match'
import {
  actorRow,
  packWorld,
  type Best,
  type Mode,
  type Phase,
  type Result,
  type View,
  type VoteKind,
} from './wire'

export type Member = {
  id: string
  slot: number
  lab?: Lab
  actor?: Actor
  points: number
  round: number // points of the current round
  cursor?: [number, number]
  used: Record<string, number> // time of the last use of each limited action
}
const open = (id: string) => [...chambers, ...arenas].find((c) => c.id === id)
export class Session implements GameServer {
  members = new Map<string, Member>()
  mode: Mode
  phase: Phase = 'map'
  key = ''
  run = 0
  left = 0
  clock = 0
  save: Save
  lab?: Lab // shared by everyone except in a race
  result?: Result
  bench = new Bench()
  match?: Match
  private vote?: { kind: VoteKind; by: Set<string>; until: number }
  private frame = 0
  private closed = false
  constructor(readonly ctx: GameContext) {
    this.mode = (['race', 'party', 'sandbox'] as const).find((m) => m === ctx.options.mode) ?? 'campaign'
    this.save = read(ctx.load())
    if (this.mode === 'race' || this.mode === 'party') this.match = new Match(this, this.mode)
    if (this.mode === 'sandbox') this.phase = 'edit'
  }

  // ── People ──────────────────────────────────────────────────────────────────────────────────────────
  join(p: Player) {
    const old = this.members.get(p.id)
    if (old) {
      // A reloaded page counts its inputs from the acknowledged number.
      if (old.actor) old.actor.queue.length = 0
      return this.ctx.changed()
    }
    const taken = new Set([...this.members.values()].map((m) => m.slot))
    let slot = 0
    while (taken.has(slot)) slot++
    const m: Member = { id: p.id, slot, points: 0, round: 0, used: {} }
    this.members.set(p.id, m)
    if (this.match) this.match.enter(m)
    else if (this.lab) this.place(m, this.lab)
    else if (this.mode === 'campaign' && !this.run && !Object.keys(this.save.done).length)
      this.load(chambers[0])
    this.ctx.changed()
  }
  leave(id: string) {
    const m = this.members.get(id)
    if (!m) return
    m.lab?.remove(id)
    this.members.delete(id)
    this.vote?.by.delete(id)
    this.settleVote()
    this.ctx.changed()
  }
  place(m: Member, lab: Lab) {
    m.lab = lab
    m.actor = lab.add(m.id, m.slot)
    // Late explorers start next to a friend instead of at the entrance.
    const friend =
      this.mode === 'campaign' && lab.time > 5 && lab.list().find((a) => a !== m.actor && a.pose.dead <= 0)
    if (friend) {
      m.actor.spot = { ...friend.spot }
      lab.spawn(m.actor)
    }
  }
  // Start a chamber for everybody. In a race each explorer gets a private copy.
  load(chamber: Chamber, phase: Phase = 'play', apart = false) {
    this.run++
    this.key = chamber.id === 'custom' ? 'custom:' + this.run : chamber.id
    this.phase = phase
    this.result = undefined
    this.vote = undefined
    this.lab = apart ? undefined : new Lab(chamber)
    for (const m of this.members.values()) this.place(m, this.lab ?? new Lab(chamber))
    if (chamber.id === 'custom') this.ctx.emit({ type: 'chamber', key: this.key, chamber })
    this.ctx.changed()
  }

  // ── Actions ─────────────────────────────────────────────────────────────────────────────────────────
  action(id: string, data: unknown) {
    const m = this.members.get(id)
    if (this.closed || !m || !data || typeof data !== 'object' || Array.isArray(data)) return
    const d = data as Record<string, unknown>
    if (d.type === 'i') return this.feed(m, d)
    if (typeof d.type !== 'string' || d.type === 'input') return
    const whole = (v: unknown, lo: number, hi: number) =>
      typeof v === 'number' && Number.isInteger(v) && v >= lo && v <= hi ? v : undefined
    const real = (v: unknown, hi: number) =>
      typeof v === 'number' && Number.isFinite(v) ? clamp(v, 0, hi) : undefined
    const map = m.lab?.map ?? this.bench.doc
    switch (d.type) {
      case 'emote': {
        const n = whole(d.n, 0, 5)
        if (n !== undefined && this.ready(m, 'emote', 0.4)) this.ctx.emit({ type: 'emote', slot: m.slot, n })
        return
      }
      case 'ping': {
        const x = real(d.x, map.w),
          y = real(d.y, map.h)
        if (x !== undefined && y !== undefined && this.ready(m, 'ping', 0.5))
          this.ctx.emit({ type: 'ping', slot: m.slot, x, y })
        return
      }
      case 'need':
        return this.supply(m, d)
      case 'respawn':
        if (m.actor && m.lab && this.phase === 'play' && this.ready(m, 'respawn', 0.4)) m.lab.kill(m.actor, 5)
        return
      case 'follow':
        return this.follow(m)
      case 'restart':
      case 'map':
        return this.ask(m, d.type)
      case 'pick': {
        const i = whole(d.n, 0, chambers.length - 1)
        if (
          i !== undefined &&
          this.mode === 'campaign' &&
          ['map', 'clear'].includes(this.phase) &&
          this.unlocked(i)
        )
          this.load(chambers[i])
        return
      }
      case 'next': {
        if (this.mode !== 'campaign' || this.phase !== 'clear') return
        const i = chambers.findIndex((c) => c.id === this.key) + 1
        if (i < chambers.length) this.load(chambers[i])
        else this.atlas()
        return
      }
    }
    if (this.mode === 'sandbox') this.build(m, d)
  }
  ready(m: Member, what: string, seconds: number) {
    if (this.clock - (m.used[what] ?? -99) < seconds) return false
    m.used[what] = this.clock
    return true
  }
  private feed(m: Member, d: Record<string, unknown>) {
    if (!m.actor || !Array.isArray(d.l) || typeof d.s !== 'number' || !Number.isSafeInteger(d.s) || d.s < 1)
      return
    const still = this.phase === 'ready' || this.phase === 'score' || this.phase === 'end'
    for (let i = 0; i < Math.min(8, d.l.length); i++) {
      const f = d.l[i] as unknown
      if (!Array.isArray(f) || f.length !== 5 || !f.every((n) => typeof n === 'number' && Number.isFinite(n)))
        return
      const [b, x, y, ax, ay] = f as number[]
      const input: Input = {
        b: still ? 0 : (b & 511) | 0,
        x: still ? 0 : clamp(x, -1, 1),
        y: still ? 0 : clamp(y, -1, 1),
        ax: clamp(ax, -80, 80),
        ay: clamp(ay, -80, 80),
      }
      m.lab!.feed(m.actor, d.s + i, input)
    }
  }
  // Static data goes out on demand, so nothing is lost when a page mounts late.
  private supply(m: Member, d: Record<string, unknown>) {
    if (!this.ready(m, 'need', 0.15)) return
    if (d.what === 'chamber') {
      const chamber = this.phase === 'edit' ? this.bench.doc : m.lab?.map
      if (chamber)
        this.ctx.emit({ type: 'chamber', key: this.phase === 'edit' ? 'edit' : this.key, chamber }, m.id)
    }
    if (d.what === 'track') for (const a of m.lab?.list() ?? []) if (a.echo) this.track(a, m.id)
  }
  private track(a: Actor, to?: string) {
    const { serial, track } = a.echo!
    this.ctx.emit(
      { type: 'track', run: this.run, slot: a.slot, serial, xs: track.xs, ys: track.ys, fs: track.fs },
      to,
    )
  }
  private follow(m: Member) {
    const { lab, actor } = m
    if (!lab || !actor || this.match || this.phase !== 'play' || actor.pose.dead > 0) return
    const near = lab
      .list()
      .filter((a) => a !== actor && a.pose.dead <= 0 && !a.pose.held)
      .sort(
        (a, b) =>
          Math.hypot(b.pose.x - actor.pose.x, b.pose.y - actor.pose.y) -
          Math.hypot(a.pose.x - actor.pose.x, a.pose.y - actor.pose.y),
      )
    if (!near.length || !this.ready(m, 'follow', 1.5)) return
    lab.emit('blink', actor.pose.x, actor.pose.y, actor.slot)
    actor.spot = { ...near[0].spot }
    lab.spawn(actor, { x: near[0].pose.x, y: near[0].pose.y })
  }

  // ── Votes ───────────────────────────────────────────────────────────────────────────────────────────
  private get need() {
    return Math.floor(this.members.size / 2) + 1
  }
  private ask(m: Member, kind: VoteKind) {
    if (this.match) {
      if (kind === 'restart' && this.mode === 'race' && this.phase === 'play' && this.ready(m, 'restart', 1))
        this.match.again(m)
      return
    }
    if (kind === 'map' && this.phase === 'clear') return this.atlas()
    if (this.phase !== 'play' && !(kind === 'restart' && this.phase === 'clear')) return
    if (kind === 'map' && this.mode === 'sandbox') return this.edit()
    if (!this.vote || this.vote.kind !== kind) this.vote = { kind, by: new Set(), until: this.clock + 12 }
    this.vote.by.add(m.id)
    this.settleVote()
    this.ctx.changed()
  }
  private settleVote() {
    const v = this.vote
    if (!v || v.by.size < this.need || !this.members.size) return
    this.vote = undefined
    if (v.kind === 'map') this.atlas()
    else if (this.lab) this.load(this.lab.map)
  }

  // ── Campaign ────────────────────────────────────────────────────────────────────────────────────────
  unlocked(i: number) {
    // One chamber may be skipped, so nobody gets stuck.
    const best = chambers.reduce((n, c, k) => (this.save.done[c.id] ? k : n), -1)
    return i <= best + 2
  }
  private atlas() {
    if (this.mode !== 'campaign') return
    this.phase = 'map'
    this.vote = undefined
    this.result = undefined
    this.lab = undefined
    for (const m of this.members.values()) m.lab = m.actor = undefined
    this.ctx.changed()
  }
  private clear(lab: Lab) {
    const all = lab.list(),
      { goals, tools } = lab.map
    const sum = (k: 'echoes' | 'portals' | 'falls') => all.reduce((n, a) => n + a.used[k], 0)
    const echoes = sum('echoes'),
      portals = sum('portals'),
      falls = sum('falls'),
      time = lab.time,
      duck = all.some((a) => a.duck)
    const thrift = tools
      ? echoes <= goals.echoes * all.length && portals <= goals.portals * all.length
      : !falls
    const stars = 1 | (time <= goals.time ? 2 : 0) | (thrift ? 4 : 0),
      old: Best | undefined = this.save.done[lab.map.id]
    this.result = {
      time,
      echoes,
      portals,
      falls,
      stars,
      duck,
      record: !!old && time < old.t,
      crew: all.length,
    }
    this.phase = 'clear'
    this.vote = undefined
    if (this.mode === 'campaign') {
      this.save.done[lab.map.id] = {
        t: Math.min(time, old?.t ?? Infinity),
        stars: stars | (old?.stars ?? 0),
        duck: duck || !!old?.duck,
      }
      this.ctx.save(write(this.save))
    } else this.bench.proven = true
  }

  // ── Sandbox ─────────────────────────────────────────────────────────────────────────────────────────
  private edit() {
    this.phase = 'edit'
    this.lab = undefined
    this.vote = undefined
    for (const m of this.members.values()) m.lab = m.actor = undefined
    this.bench.dirty = true
    this.ctx.changed()
  }
  private build(m: Member, d: Record<string, unknown>) {
    if (d.type === 'edit' && ['play', 'clear'].includes(this.phase)) return this.edit()
    if (this.phase !== 'edit') return
    if (d.type === 'test') {
      const chamber = sanitize(this.bench.doc)
      if (chamber) this.load(chamber)
      return
    }
    if (d.type === 'cursor') {
      const { x, y } = d
      if (typeof x === 'number' && typeof y === 'number' && Number.isFinite(x + y))
        m.cursor = [Math.round(clamp(x, 0, 60) * 10) / 10, Math.round(clamp(y, 0, 30) * 10) / 10]
      return
    }
    const slot = d.n
    if (d.type === 'keep' || d.type === 'fetch' || d.type === 'forget') {
      if (typeof slot !== 'number' || !Number.isInteger(slot) || slot < 0 || slot >= this.save.slots.length)
        return
      if (d.type === 'fetch') {
        const kept = this.save.slots[slot]
        if (kept) this.bench.open(kept)
        return
      }
      if (!this.ready(m, 'keep', 0.3)) return
      this.save.slots[slot] = d.type === 'keep' ? structuredClone(this.bench.doc) : null
      this.ctx.save(write(this.save))
      return this.ctx.changed()
    }
    if (d.type === 'remix') {
      const c = typeof d.id === 'string' && open(d.id)
      if (c) this.bench.open({ ...structuredClone(c), name: c.name + ' remix' })
      return
    }
    this.bench.apply(d)
  }

  // ── Clock ───────────────────────────────────────────────────────────────────────────────────────────
  tick(dt: number) {
    if (this.closed) return
    this.clock += dt
    if (this.vote && this.clock > this.vote.until) this.vote = undefined
    const labs = new Set<Lab>()
    for (const m of this.members.values()) if (m.lab) labs.add(m.lab)
    if (this.phase !== 'map' && this.phase !== 'edit') for (const lab of labs) lab.step()
    this.match?.tick(dt)
    if (!this.match && this.phase === 'play' && this.lab?.done) this.clear(this.lab)
    if (++this.frame % 2) return
    for (const lab of labs) this.report(lab)
    if (this.phase === 'edit' && this.frame % 6 === 0 && this.bench.dirty) {
      this.bench.dirty = false
      this.ctx.emit({ type: 'chamber', key: 'edit', chamber: this.bench.doc })
    }
    if (labs.size || this.frame % 6 === 0) this.ctx.changed()
  }
  private report(lab: Lab) {
    if (!lab.events.length) return
    const l = lab.events.splice(0)
    for (const m of this.members.values())
      if (m.lab === lab) this.ctx.emit({ type: 'fx', run: this.run, l }, m.id)
    for (const [kind, , , slot] of l)
      if (kind === 'echo') {
        const a = lab.list().find((a) => a.slot === slot)
        if (a?.echo) for (const m of this.members.values()) if (m.lab === lab) this.track(a, m.id)
      }
  }
  finish(scores: Score[]) {
    if (this.closed) return
    this.closed = true
    this.ctx.finish(scores)
  }
  scores(): Score[] {
    return [...this.members.values()].map((m) => ({
      id: m.id,
      points: Math.round(m.points),
      detail: this.match ? `${m.points} points` : `${m.actor?.used.falls ?? 0} falls`,
    }))
  }
  view(id: string): View {
    const m = this.members.get(id),
      people = [...this.members.values()]
    const v: View = {
      mode: this.mode,
      phase: this.phase,
      key: this.phase === 'edit' ? 'edit' : this.key,
      run: this.run,
      slot: m?.slot ?? 0,
      who: people.map((p) => [p.id, p.slot, Math.floor(p.points), Math.floor(p.round)]),
      left: Math.round(this.left * 100) / 100,
      round: this.match?.round ?? 0,
      rounds: this.match?.rounds ?? 0,
      zone: this.match?.zone ?? -1,
      ghosts:
        this.lab || !m?.lab ? [] : people.flatMap((p) => (p !== m && p.actor ? [actorRow(p.actor)] : [])),
      world: m?.lab && packWorld(m.lab, m.actor),
    }
    if (this.vote)
      v.votes = {
        kind: this.vote.kind,
        by: people.filter((p) => this.vote!.by.has(p.id)).map((p) => p.slot),
        need: this.need,
        left: Math.ceil(this.vote.until - this.clock),
      }
    if (this.mode === 'campaign') v.best = this.save.done
    if (this.result) v.result = this.result
    if (this.mode === 'sandbox') {
      v.slots = this.save.slots.map((s) => s && s.name)
      v.proven = this.bench.proven
      if (this.phase === 'edit')
        v.cursors = people.flatMap((p) =>
          p !== m && p.cursor ? [[p.slot, ...p.cursor]] : [],
        ) as View['cursors']
    }
    return v
  }
  dispose() {
    this.closed = true
    this.members.clear()
    this.lab = undefined
  }
}
export default (ctx: GameContext) => new Session(ctx)
