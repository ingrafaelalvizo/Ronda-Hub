import type { Score } from '../../packages/game-sdk'
import { clamp, num } from '../common/net'
import { Cave, deck, dice, mix, roomFind, stratumOf, type Haunt, type Link, type V } from './cave'
import {
  airAt,
  B,
  finds,
  items,
  itemIds,
  limits,
  metres,
  minerals,
  mineralIds,
  pages,
  sights,
  type Find,
  type Hand,
  type Item,
  type Mineral,
  type Opts,
} from './data'
import { look, type Near, type Target, type Thing } from './focus'
import { body, bridgeAt, sheetAt, step, type Body, type Dyn, type Move } from './walk'

export type Stack = { k: Item; n: number; bad: boolean; ok: boolean; left?: number }
type Act = { k: string; id: string | number; t: number; of: number }
export type State = 'up' | 'down' | 'dead'
export type Caver = {
  id: string
  name: string
  i: number
  b: Body
  queue: [number, Move][]
  last: Move
  ack: number
  seen: number // highest sequence received
  credit: number
  hp: number
  breath: number
  st: State
  left: number // seconds until a downed caver dies
  cause: string
  lamp: boolean
  dark: boolean // the lamp is broken
  mask: boolean
  hand: Hand
  bag: Stack[]
  ore: Partial<Record<Mineral, number>>
  act?: Act
  swing: number // seconds until the next strike
  hits: number // strikes so far, drives the remote animation
  held: number // buttons of the previous step
  boom: number // lit dynamite in the hand
  cold: number
  quiet: number // seconds since this caver made noise
  safe: V
  deep: number
  worth: number
  saves: number
  swarmed: number
  gone: boolean
  watch?: string
  hurtAt: number
}
type Rope = { bad: boolean; tested: boolean; mine: boolean; age: number }
export type Mob = {
  id: number
  kind: Haunt['kind']
  size: number
  room: number
  x: number
  y: number
  z: number
  n: V
  f: V // heading
  mood: 'lurk' | 'watch' | 'stalk' | 'rear' | 'lunge' | 'back' | 'flee' | 'dead'
  t: number
  hp: number
  to?: V
  prey?: string
  cool: number
  struck: boolean
  rand: () => number
}
type Swarm = { link: Link; at: number; on: boolean; rest: number; length: number }
export type Mark = [
  id: number,
  x: number,
  y: number,
  z: number,
  nx: number,
  ny: number,
  nz: number,
  turn: number,
  who: number,
]
type Emit = (e: unknown, to?: string) => void

const r1 = (v: number) => Math.round(v * 10) / 10
const r2 = (v: number) => Math.round(v * 100) / 100
const r3 = (v: number) => Math.round(v * 1000) / 1000
const far = (a: { x: number; y: number; z: number }, b: { x: number; y: number; z: number }) =>
  Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)

export class Sim {
  cave: Cave
  time = 0
  all = new Map<string, Caver>()
  dyn: Dyn = { broken: new Set(), moved: new Set(), ropes: new Set() }
  gone = new Set<number>()
  ropes = new Map<number, Rope>()
  sound = new Set<number>()
  seen = new Set<number>() // recorded fossils and animals
  stress = new Map<number, number>()
  things: Thing[] = []
  private speeds = new Map<number, V>()
  marks: Mark[] = []
  mobs: Mob[] = []
  swarms = new Map<number, Swarm>()
  found = new Map<Find, string>()
  deep = 0
  worth = 0
  quake = 0 // seconds left
  warn = 0 // seconds until the shaking starts
  power = 0.4
  over?: { at: number }
  record: { depth: number; worth: number; trips: number }
  private next = 1
  private nextQuake: number
  private rocks: { t: number; x: number; z: number; y: number }[] = []
  private awake = new Set<number>()
  private ready = -1
  private ores = new Map<number, number>()
  private rand: () => number
  private joined = 0
  private risk: number
  private camps = new Set<number>()
  constructor(
    readonly seed: number,
    readonly opts: Opts,
    private emit: Emit,
    saved?: unknown,
  ) {
    this.cave = new Cave(seed)
    this.rand = dice(mix(seed, 77))
    this.risk = { calm: 0.55, normal: 1, hard: 1.5 }[opts.danger] ?? 1
    this.nextQuake = 100 + this.rand() * 50
    const d = saved as { version?: number; depth?: number; worth?: number; trips?: number } | undefined
    const ok = d && typeof d === 'object' && d.version === 1
    this.record = {
      depth: ok ? num(d.depth, 0, 1e6) : 0,
      worth: ok ? num(d.worth, 0, 1e9) : 0,
      trips: ok ? num(d.trips, 0, 1e9) : 0,
    }
    this.open(0)
  }
  // Prepare everything that lives in the strata around n.
  private open(n: number) {
    while (this.ready < n + 1) {
      const s = ++this.ready
      const { haunts } = this.cave.dress(s)
      for (const d of this.cave.strata[s].drops)
        if (d.fixed === 'old') {
          this.ropes.set(d.id, { bad: this.rand() < 0.55, tested: false, mine: false, age: 0 })
          this.dyn.ropes.add(d.id)
        }
      for (const h of haunts) {
        const rand = dice(mix(this.seed, h.id))
        const m: Mob = {
          ...h,
          n: [0, 1, 0],
          f: [1, 0, 0],
          mood: 'lurk',
          t: rand() * 4,
          hp: h.kind === 'matriarch' ? 26 : h.kind === 'centipede' ? 14 : 8 * h.size,
          cool: 4,
          struck: false,
          rand,
        }
        if (h.kind === 'matriarch') m.size *= 2.1
        if (h.kind === 'spider' || h.kind === 'matriarch' || h.kind === 'centipede') {
          // Start on the ceiling, or high on a wall
          const a = rand() * 6.28,
            up = 0.5 + rand() * 0.5,
            l = Math.hypot(1, up)
          const t = this.cave.ray(h.x, h.y, h.z, Math.cos(a) / l, up / l, Math.sin(a) / l, 40)
          if (t < 40) {
            m.x += (Math.cos(a) / l) * t
            m.y += (up / l) * t
            m.z += (Math.sin(a) / l) * t
          }
        }
        this.mobs.push(m)
      }
    }
  }
  get living() {
    return [...this.all.values()].filter((c) => c.st !== 'dead' && !c.gone)
  }

  // ------------------------------------------------------------ people
  // Face the longest open view, so nobody starts with their nose against a wall.
  private outlook([x, y, z]: readonly number[]) {
    let best = 0,
      far = -1
    for (let i = 0; i < 24; i++) {
      const yaw = (i / 24) * Math.PI * 2,
        d = Math.min(40, this.cave.ray(x, y + 1.5, z, -Math.sin(yaw), 0, -Math.cos(yaw), 40))
      if (d > far) [best, far] = [yaw, d]
    }
    return best
  }
  join(id: string, name: string) {
    const old = this.all.get(id)
    if (old) {
      old.gone = false
      old.queue = []
      old.seen = old.ack = 0
      old.name = name
      // The place they left may be solid rock by now.
      const friend = this.living.find((c) => c !== old)
      if (friend && old.st !== 'dead' && this.buried(old.b))
        old.b = { ...body(...friend.safe), yaw: old.b.yaw }
      return
    }
    const i = this.joined++
    const friend = this.living.sort((a, b) => a.b.y - b.b.y)[0]
    const a = i * 1.35,
      r = this.cave.strata[this.cave.low].rooms[0]
    const spot: V =
      friend && (this.time > 20 || this.cave.low)
        ? friend.safe
        : this.settle(r.x - 1.2 + Math.cos(a) * 2, r.y, r.z - 1.2 + Math.sin(a) * 2)
    const c: Caver = {
      id,
      name,
      i,
      b: body(...spot),
      queue: [],
      last: { mx: 0, my: 0, yaw: this.outlook(spot), pitch: 0, b: 0 },
      ack: 0,
      seen: 0,
      credit: 0,
      hp: 100,
      breath: limits.breath,
      st: 'up',
      left: 0,
      cause: '',
      lamp: true,
      dark: false,
      mask: false,
      hand: 'pick',
      bag: [],
      ore: {},
      swing: 0,
      hits: 0,
      held: 0,
      boom: 0,
      cold: 0,
      quiet: 9,
      safe: spot,
      deep: 0,
      worth: 0,
      saves: 0,
      swarmed: 0,
      gone: false,
      hurtAt: -9,
    }
    c.b.yaw = c.last.yaw
    this.equip(c)
    this.all.set(id, c)
    this.open(this.cave.stratumAt(c.b.y))
  }
  private buried(b: { x: number; y: number; z: number }) {
    return this.cave.field(b.x, b.y + 0.7, b.z) < 0
  }
  private equip(c: Caver) {
    const kit: [Item, number][] =
      this.opts.kit === 'light'
        ? [
            ['pick', 1],
            ['knife', 1],
            ['rope', 1],
            ['glow', 3],
            ['battery', 1],
          ]
        : [
            ['pick', 1],
            ['knife', 1],
            ['rope', 3],
            ['flare', 3],
            ['glow', 6],
            ['medkit', 1],
            ['battery', 2],
            ['mask', 1],
            ['filter', 1],
            ['ration', 2],
          ]
    c.bag = []
    for (const [k, n] of kit) this.give(c, k, n)
  }
  private settle(x: number, y: number, z: number): V {
    return [x, (this.cave.floorBelow(x, y, z, 40) ?? y) + 0.05, z]
  }
  leave(id: string) {
    const c = this.all.get(id)
    if (!c) return
    c.gone = true
    c.queue = []
    c.last = { ...c.last, mx: 0, my: 0, b: 0 }
  }
  give(c: Caver, k: Item, n = 1) {
    const s = c.bag.find((o) => o.k === k)
    const bad = !!items[k].gear && this.rand() < Math.min(0.5, (0.2 + this.deep / 900) * this.risk)
    if (s) {
      s.n += n
      // One bad coil in the bag makes the whole stack suspect.
      if (items[k].gear) {
        s.ok = false
        s.bad ||= bad
      }
    } else c.bag.push({ k, n, bad, ok: !items[k].gear, left: k === 'mask' ? limits.filter : undefined })
  }
  private stack(c: Caver, k: Item) {
    return c.bag.find((o) => o.k === k)
  }
  private spend(c: Caver, k: Item) {
    const s = this.stack(c, k)
    if (!s) return
    if (--s.n <= 0) {
      c.bag.splice(c.bag.indexOf(s), 1)
      if (c.hand === k) c.hand = 'hands'
    }
  }
  weight(c: Caver) {
    return (
      c.bag.reduce((w, s) => w + items[s.k].weight * s.n, 0) +
      mineralIds.reduce((w, m) => w + (c.ore[m] ?? 0) * minerals[m].weight, 0)
    )
  }
  private tell(c: Caver, text: string, tone?: string) {
    this.emit({ type: 'say', text, tone }, c.id)
  }
  private at(type: string, p: { x: number; y: number; z: number }, more: object = {}) {
    for (const c of this.all.values()) {
      const v = this.viewer(c)
      if (!c.gone && far(v.b, p) < 90) this.emit({ type, x: r1(p.x), y: r1(p.y), z: r1(p.z), ...more }, c.id)
    }
  }
  private viewer(c: Caver) {
    if (c.st !== 'dead') return c
    const f = c.watch && this.all.get(c.watch)
    return f && f.st !== 'dead' && !f.gone ? f : (this.living[0] ?? c)
  }

  // ------------------------------------------------------------ input
  action(id: string, d: unknown) {
    const c = this.all.get(id)
    if (!c || !d || typeof d !== 'object' || this.over) return
    const a = d as Record<string, unknown>
    if (a.type === 'move') {
      if (!Array.isArray(a.s)) return
      for (const q of a.s.slice(0, 12)) {
        if (!Array.isArray(q) || !Number.isSafeInteger(q[0]) || q[0] <= c.seen || q[0] > c.seen + 1e6)
          continue
        c.seen = q[0]
        if (c.queue.length < 30)
          c.queue.push([
            q[0],
            {
              mx: num(q[1]),
              my: num(q[2]),
              yaw: num(q[3], -1e5, 1e5),
              pitch: num(q[4], -1.5, 1.5),
              b: Math.floor(num(q[5], 0, 63)),
            },
          ])
      }
      return
    }
    if (a.type === 'watch') {
      if (typeof a.id === 'string' && this.all.has(a.id)) c.watch = a.id
      return
    }
    if (c.st === 'dead') return
    if (a.type === 'end') {
      if (!c.boom) {
        c.boom = 4
        c.act = undefined
        this.at('fuse', c.b, { who: c.id })
      }
      return
    }
    if (c.st !== 'up') return
    const k = itemIds.includes(a.key as Item) ? (a.key as Item) : undefined
    switch (a.type) {
      case 'hand':
        if (a.key === 'hands' || (k && items[k].held && this.stack(c, k))) c.hand = a.key as Hand
        return
      case 'lamp':
        if (!c.dark) c.lamp = !c.lamp
        return
      case 'battery':
        if (!c.dark) return this.tell(c, 'Your lamp works')
        if (!this.stack(c, 'battery')) return this.tell(c, 'No batteries left. Stay close to a friend', 'bad')
        if (c.act?.k !== 'battery') c.act = { k: 'battery', id: 0, t: 0, of: 2.6 }
        return
      case 'mask': {
        const s = this.stack(c, 'mask')
        if (!s) return this.tell(c, 'You have no mask', 'bad')
        c.mask = !c.mask
        return
      }
      case 'use':
        if (k === 'ration' && this.stack(c, k)) {
          this.spend(c, k)
          c.hp = Math.min(100, c.hp + 18)
          c.b.energy = 1
          this.emit({ type: 'ate' }, c.id)
        } else if (k === 'tank' && this.stack(c, k)) {
          const s = this.stack(c, k)!
          const jam = s.bad && !s.ok
          c.breath = Math.min(limits.breath, c.breath + (jam ? 5 : limits.breath))
          this.spend(c, k)
          this.emit({ type: 'gasp' }, c.id)
          if (jam) this.tell(c, 'The valve jams. Most of the air is gone', 'bad')
        } else if (k === 'filter' && this.stack(c, 'filter') && this.stack(c, 'mask')) {
          this.spend(c, 'filter')
          this.stack(c, 'mask')!.left = limits.filter
          this.tell(c, 'New filter in place', 'good')
        } else if (k === 'medkit' && this.stack(c, k)) c.hand = 'medkit'
        return
      case 'test': {
        const s = k && this.stack(c, k)
        if (s && items[s.k].gear && (!s.ok || s.bad) && c.act?.k !== 'check')
          c.act = { k: 'check', id: s.k, t: 0, of: s.ok ? 2.4 : 1.3 }
        return
      }
      case 'drop': {
        const s = k && this.stack(c, k)
        if (s) {
          this.toss(c, 'item', k, 3, 1)
          const t = this.things[this.things.length - 1]
          t.v = s.bad ? 1 : 0
          this.spend(c, k)
          if (k === 'mask') c.mask = false
        } else if (mineralIds.includes(a.key as Mineral) && c.ore[a.key as Mineral]) {
          const m = a.key as Mineral
          c.ore[m]!--
          if (!c.ore[m]) delete c.ore[m]
          this.toss(c, 'ore', m, 3, 1)
        }
        return
      }
      case 'mark': {
        const eye = this.eye(c),
          t = this.cave.ray(...eye.p, ...eye.d, 3.2, true)
        if (t === Infinity || this.marks.length > 120) return
        const p: V = [
            eye.p[0] + eye.d[0] * (t - 0.04),
            eye.p[1] + eye.d[1] * (t - 0.04),
            eye.p[2] + eye.d[2] * (t - 0.04),
          ],
          n = this.cave.normal(...p)
        this.marks.push([
          this.next++,
          r2(p[0]),
          r2(p[1]),
          r2(p[2]),
          r2(n[0]),
          r2(n[1]),
          r2(n[2]),
          r2(c.b.yaw),
          c.i,
        ])
        this.at('chalk', { x: p[0], y: p[1], z: p[2] })
        return
      }
      case 'shout':
        if (c.quiet > 1.2) {
          c.quiet = 0
          this.at('shout', c.b, { who: c.id })
          for (const m of this.mobs) if (far(m, c.b) < 40) this.rouse(m, c)
        }
    }
  }
  private eye(c: Caver): { p: V; d: V } {
    const q = Math.cos(c.b.pitch)
    return {
      p: [c.b.x, c.b.y + c.b.h - 0.14, c.b.z],
      d: [-Math.sin(c.b.yaw) * q, Math.sin(c.b.pitch), -Math.cos(c.b.yaw) * q],
    }
  }
  private toss(c: Caver, k: Thing['k'], item: string | undefined, speed: number, n = 1) {
    const e = this.eye(c)
    const t: Thing = {
      id: this.next++,
      k,
      item,
      n,
      x: e.p[0] + e.d[0] * 0.3,
      y: e.p[1] - 0.1 + e.d[1] * 0.3,
      z: e.p[2] + e.d[2] * 0.3,
      v: 0,
      t: 0,
    }
    this.things.push(t)
    this.speeds.set(t.id, [e.d[0] * speed + c.b.vx, e.d[1] * speed + 1.6, e.d[2] * speed + c.b.vz])
    if (this.things.length > 70) {
      const i = this.things.findIndex((o) => o.k === 'glow' || o.k === 'rock')
      this.things.splice(i < 0 ? 0 : i, 1)
    }
    return t
  }
  near(c: Caver): Near {
    return {
      cave: this.cave,
      gone: this.gone,
      moved: this.dyn.moved,
      broken: this.dyn.broken,
      ropes: this.ropes,
      sound: this.sound,
      seen: this.seen,
      others: this.living
        .filter((o) => o !== c)
        .map((o) => ({ id: o.id, name: o.name, st: o.st, x: o.b.x, y: o.b.y, z: o.b.z, h: o.b.h })),
      things: this.things,
      hand: c.hand,
      has: (i) => !!this.stack(c, i),
    }
  }

  // ------------------------------------------------------------ harm
  hurt(c: Caver, amount: number, cause: string, from?: { x: number; z: number }) {
    if (c.st === 'dead' || amount <= 0) return
    if (c.st === 'down') {
      c.left -= amount * 0.28
      return
    }
    c.hp -= amount
    if (this.time - c.hurtAt > 0.35 || amount > 6) {
      c.hurtAt = this.time
      this.emit({ type: 'hurt', n: Math.round(amount), cause, x: from?.x, z: from?.z }, c.id)
    }
    if (c.act && amount > 4) c.act = undefined
    if (c.hp <= 0) {
      c.hp = 0
      c.st = 'down'
      c.left = limits.downed
      c.cause = cause
      c.act = undefined
      c.b.on = 0
      this.at('down', c.b, { who: c.id, name: c.name })
    }
  }
  private kill(c: Caver, cause: string) {
    if (c.st === 'dead') return
    c.st = 'dead'
    c.cause = cause
    c.hp = 0
    c.boom = 0
    c.b.on = 0
    this.at('dead', c.b, { who: c.id, name: c.name, cause })
    for (const o of this.all.values())
      if (far(o.b, c.b) >= 90) this.emit({ type: 'lost', name: c.name, cause }, o.id)
    // The pack stays with the body
    for (const s of c.bag.slice(0, 9)) {
      const t = this.toss(c, 'item', s.k, 1.5, s.n)
      t.v = s.bad ? 1 : 0
    }
    for (const m of mineralIds) if (c.ore[m]) this.toss(c, 'ore', m, 1.5, c.ore[m])
    c.bag = []
    c.ore = {}
  }
  private blackout(c: Caver, odds: number) {
    if (!c.dark && this.rand() < odds) {
      c.dark = true
      this.at('lamp', c.b, { who: c.id })
      this.tell(c, 'Your lamp is broken. Press R to change the battery', 'bad')
    }
  }
  // Hard knocks loosen gear that was already tested.
  private rattle(c: Caver, odds: number) {
    for (const s of c.bag)
      if (items[s.k].gear && this.rand() < odds) {
        s.ok = false
        s.bad ||= this.rand() < 0.4
      }
  }
  blast(x: number, y: number, z: number, by?: Caver) {
    const p = { x, y, z }
    if (this.cave.craters.length < 80) this.cave.dig({ x: r1(x), y: r1(y), z: r1(z), r: 2.5 })
    this.at('blast', p)
    for (const c of this.living) {
      const d = far({ ...c.b, y: c.b.y + 0.7 }, p)
      if (d > 8) continue
      const k = 1 - d / 8
      c.b.vx += ((c.b.x - x) / (d || 1)) * k * 14
      c.b.vz += ((c.b.z - z) / (d || 1)) * k * 14
      c.b.vy += k * 7
      c.b.ground = c.b.on = 0
      c.b.stun = Math.max(c.b.stun, k * 2.5)
      if (c !== by) this.hurt(c, k * k * 190, by ? `${by.name}'s dynamite` : 'Dynamite', p)
      this.blackout(c, k * 0.7)
    }
    for (const m of this.mobs) if (far(m, p) < 7) this.strike(m, 9, p)
    for (const e of this.cave.bridges.values()) {
      const t = clamp(bridgeAt(e, x, z) ?? -1, -1, 1)
      if (t >= 0 && Math.abs(deck(e, t) - y) < 4) this.collapse(e.id)
    }
    for (const e of this.cave.sheets.values())
      if (Math.abs(e.y - y) < 5 && Math.hypot(e.x - x, e.z - z) < e.r + 4) this.shatter(e.id)
    const s = this.cave.stratumAt(y)
    for (let i = Math.max(this.cave.low, s - 1); i <= s + 1; i++)
      for (const o of this.cave.dress(i).props) {
        if (Math.hypot(o.x - x, o.y - y, o.z - z) > 3.2 || this.gone.has(o.id)) continue
        if (o.kind === 'ore') {
          this.gone.add(o.id)
          this.drop('ore', o.mineral!, o)
        } else if (o.kind === 'skeleton') this.dyn.moved.add(o.id)
      }
    for (const [id] of this.ropes) {
      const d = this.cave.drops.get(id)!
      if (Math.hypot(d.x - x, d.z - z) < 3 && y < d.top + 2 && y > d.bottom) this.snap(id)
    }
  }
  private drop(k: Thing['k'], item: string, p: { x: number; y: number; z: number; n?: V }, n = 1) {
    const t: Thing = {
      id: this.next++,
      k,
      item,
      n,
      x: p.x + (p.n?.[0] ?? 0) * 0.3,
      y: p.y + (p.n?.[1] ?? 0) * 0.3 + 0.1,
      z: p.z + (p.n?.[2] ?? 0) * 0.3,
      v: 0,
      t: 0,
    }
    this.things.push(t)
    this.speeds.set(t.id, [(p.n?.[0] ?? 0) * 1.5, 1.5, (p.n?.[2] ?? 0) * 1.5])
  }
  private collapse(id: number) {
    const e = this.cave.bridges.get(id)
    if (!e || this.dyn.broken.has(id)) return
    this.dyn.broken.add(id)
    this.at('bridge', { x: (e.a[0] + e.b[0]) / 2, y: e.a[1], z: (e.a[2] + e.b[2]) / 2 }, { id })
  }
  private shatter(id: number) {
    const e = this.cave.sheets.get(id)
    if (!e || this.dyn.broken.has(id)) return
    this.dyn.broken.add(id)
    this.stress.delete(id)
    this.at('ice', e, { id, r: r1(e.r) })
    if (e.kind === 'lake')
      for (const c of this.living)
        if (Math.hypot(c.b.x - e.x, c.b.z - e.z) < e.r && Math.abs(c.b.y - e.y) < 0.5) {
          // The cold takes the breath away.
          c.breath *= 0.55
          c.cold += 5
        }
    // The crack runs up the walls and shakes icicles loose.
    for (const c of this.living) if (far(c.b, e) < e.r + 3 && this.rand() < 0.7) this.loosen(c, 0.9)
  }
  // Weight on the ice. Four times a second, for everyone.
  private thin() {
    for (const e of this.cave.sheets.values()) {
      if (this.dyn.broken.has(e.id) || !this.awake.has(e.s)) continue
      let push = 0,
        who: Caver | undefined,
        count = 0
      for (const c of this.living) {
        if (sheetAt(this.cave, this.dyn, c.b) === e) {
          const v = Math.hypot(c.b.vx, c.b.vz)
          // Lying flat spreads the weight. Standing still on a crack does not save anyone.
          push +=
            (c.b.h < 1.2 ? 0.012 : v > 3.6 ? 0.2 : v > 0.5 ? 0.07 : 0.035) * (0.75 + this.weight(c) / 60)
          who ??= c
          count++
        } else if (
          c.b.swim &&
          c.b.y < e.y - 0.3 &&
          c.b.y + c.b.h > e.y - 0.3 &&
          Math.hypot(c.b.x - e.x, c.b.z - e.z) < e.r
        ) {
          // Hammering at the lid from below
          push += 0.3
          who ??= c
        }
      }
      const was = this.stress.get(e.id) ?? 0
      if (!who) {
        // Cracks never heal. The ice only stops moving.
        continue
      }
      // Ice is never the same twice: most steps do nothing, some do far too much.
      const luck = this.rand() < 0.16 ? 1 + this.rand() * 2.6 : 0.5 + this.rand() * 0.6
      this.strain(
        e.id,
        (push * luck * (count > 1 ? 1.5 : 1) * (this.quake > 0 ? 3 : 1) * this.risk) / e.thick / 2.1,
        who.b,
        was,
      )
    }
  }
  private strain(
    id: number,
    by: number,
    p: { x: number; y: number; z: number },
    was = this.stress.get(id) ?? 0,
  ) {
    const now = was + by
    this.stress.set(id, now)
    if (now >= 1) return this.shatter(id)
    if (Math.floor(now * 5) > Math.floor(was * 5)) this.at('crack', p, { id, p: r2(now) })
  }
  private snap(id: number) {
    const d = this.cave.drops.get(id)
    if (!d || !this.ropes.delete(id)) return
    this.dyn.ropes.delete(id)
    for (const c of this.living)
      if (c.b.on === id) {
        c.b.on = 0
        this.at('snap', c.b, { id })
      }
    this.at('snap', { x: d.x, y: d.top, z: d.z }, { id })
  }

  // ------------------------------------------------------------ one step
  tick(dt: number) {
    this.time += dt
    if (this.over) return
    for (const c of this.all.values()) if (c.st !== 'dead') this.caver(c, dt)
    this.ground(dt)
    this.fly(dt)
    this.crawlers(dt)
    for (const m of this.mobs) if (this.awake.has(stratumOf(m.id)) && m.mood !== 'dead') this.mob(m, dt)
    if (Math.floor(this.time * 4) !== Math.floor((this.time - dt) * 4)) this.survey()
    if (this.all.size && !this.living.length) {
      this.over = { at: this.time }
      this.emit({ type: 'over' })
    }
  }
  private caver(c: Caver, dt: number) {
    // Use the moves that arrived. A short burst may catch up after a network hiccup.
    c.credit = Math.min(8, c.credit + 1)
    let runs = c.queue.length ? Math.min(c.queue.length > 6 ? 2 : 1, Math.floor(c.credit)) : 0
    const idle = !runs
    if (idle) {
      runs = this.time > 1 && !c.gone ? 0 : 1
      // Keep gravity going for a silent client
      if (c.credit > 7.5) {
        runs = 1
        c.credit -= 1
      }
    }
    for (let i = 0; i < runs; i++) {
      const q = idle ? undefined : c.queue.shift()
      const m = q ? q[1] : { ...c.last, mx: 0, my: 0, b: c.last.b & B.low }
      if (q) {
        c.ack = q[0]
        c.credit--
        c.last = m
      }
      const kg = this.weight(c)
      c.b.load = kg <= limits.carry ? 1 : Math.max(0.5, 1 - (kg - limits.carry) * 0.02)
      if (c.boom) {
        m.b &= ~(B.use | B.hit | B.test)
      }
      const on = c.b.on
      step(
        c.b,
        c.act && c.act.k !== 'mine' && c.act.k !== 'check' && c.act.k !== 'battery'
          ? { ...m, mx: m.mx * 0.15, my: m.my * 0.15, b: m.b & ~(B.jump | B.run) }
          : m,
        dt,
        this.cave,
        this.dyn,
        c.st === 'down',
      )
      if (on && !c.b.on) c.b.air = 0
      if (c.b.hit) {
        this.landed(c, c.b.hit)
        c.b.hit = 0
      }
      if (c.st === 'up') this.hands(c, m, dt)
      else if (m.b & B.use && this.stack(c, 'medkit')) {
        // A kit within reach is worth one last try.
        if (c.act?.k !== 'self') c.act = { k: 'self', id: 0, t: 0, of: 6 }
        c.act.t += dt
        if (c.act.t >= c.act.of) {
          this.spend(c, 'medkit')
          c.act = undefined
          c.st = 'up'
          c.hp = 35
          this.at('saved', c.b, { who: c.id, name: c.name, by: 'pure will' })
        }
      } else if (c.act?.k === 'self') c.act = undefined
      c.held = m.b
    }
    const b = c.b
    if (c.boom) {
      c.boom -= dt
      if (c.boom <= 0) {
        const p = { x: b.x, y: b.y + 0.9, z: b.z }
        this.kill(c, 'Ended the trip')
        this.blast(p.x, p.y, p.z, c)
        return
      }
    }
    // Lungs
    const head = b.y + b.h - 0.16,
      level = this.cave.water(b.x, head, b.z)
    const under = level !== undefined && head < level
    const mask = this.stack(c, 'mask')
    if (c.mask && !mask) c.mask = false
    const depth = Math.max(0, -b.y)
    if (under) {
      c.breath = Math.max(0, c.breath - dt * (b.swim && c.held & B.run ? 1.35 : 1))
      if (!c.breath) this.hurt(c, dt * 9, 'Drowned')
      if (c.st === 'down') c.left -= dt * 4
    } else {
      c.breath = Math.min(limits.breath, c.breath + dt * 9)
      let air = this.air(c)
      if (c.mask && mask?.left) {
        const leak = mask.bad
        mask.left = Math.max(0, mask.left - dt * (leak ? 4 : 1) * (air < 0.95 ? 1 : 0.25))
        if (!mask.left) this.tell(c, 'The filter is used up', 'bad')
        air = Math.max(air, leak ? 0.55 : 1)
      }
      if (air < 0.62) c.b.energy = Math.min(c.b.energy, Math.max(0.12, air * 1.3))
      if (air < 0.5) this.hurt(c, dt * (0.5 - air) * 9 * this.risk, 'Bad air')
    }
    if (this.cave.strata[this.cave.stratumAt(b.y)]?.biome === 'ice' && b.swim) {
      c.cold += dt
      if (c.cold > 14) this.hurt(c, dt * 2.6, 'The cold')
    } else c.cold = Math.max(0, c.cold - dt * 2)
    c.quiet += dt
    if (b.ground && Math.hypot(b.vx, b.vz) > 4) c.quiet = Math.min(c.quiet, 0.5)
    if (b.ground && !b.swim && !this.stress.size) c.safe = c.safe
    if (c.st === 'up' && b.ground && b.h > 1.5 && b.stun <= 0) c.safe = [b.x, b.y + 0.05, b.z]
    if (c.st === 'up' || b.ground) {
      c.deep = Math.max(c.deep, depth)
      if (depth > this.deep) this.deep = depth
    }
    if (c.st === 'down') {
      if (c.act?.k !== 'helped') c.left -= dt
      if (c.left <= 0) this.kill(c, c.cause)
    }
  }
  air(c: Caver) {
    const room = this.cave.where(c.b.x, c.b.y + 0.6, c.b.z).room
    return airAt(Math.max(0, -c.b.y)) - (room?.gas ? 0.42 : 0)
  }
  private landed(c: Caver, v: number) {
    this.at('land', c.b, { v: r1(v), who: c.id })
    const ice = sheetAt(this.cave, this.dyn, c.b)
    if (ice) this.strain(ice.id, (v * 0.03) / ice.thick, c.b)
    if (v < 9.2) return
    const n = (v - 9.2) ** 1.35 * 5.4
    if (v > 27 && c.st === 'up') {
      c.b.stun = 3
      this.hurt(c, 999, 'A long fall')
      c.left = Math.min(c.left, 22)
    } else {
      this.hurt(c, n, 'A fall')
      c.b.stun = Math.max(c.b.stun, Math.min(2.4, n / 22))
    }
    this.blackout(c, v > 12 ? 0.35 : 0)
    this.rattle(c, Math.min(0.5, n / 90))
  }
  // Everything the buttons do.
  private hands(c: Caver, m: Move, dt: number) {
    const fresh = m.b & ~c.held
    c.swing = Math.max(0, c.swing - dt)
    if (c.b.stun > 0) {
      c.act = undefined
      return
    }
    const a = c.act
    if (a?.k === 'battery' || a?.k === 'check') {
      a.t += dt
      if (a.t >= a.of) {
        c.act = undefined
        if (a.k === 'battery') {
          this.spend(c, 'battery')
          c.dark = false
          c.lamp = true
          this.at('light', c.b, { who: c.id })
        } else this.checked(c, this.stack(c, a.id as Item))
      }
      return
    }
    const near = this.near(c)
    const t = m.b & (B.use | B.hit | B.test) ? look(near, c.b) : undefined
    // Hold T to test. A target comes first, then the tool in the hand.
    if (m.b & B.test) {
      const rope = t && 'test' in t && t.test ? t : undefined
      const held = c.hand !== 'hands' ? this.stack(c, c.hand) : undefined
      const gear = !rope && held && items[held.k].gear && (!held.ok || held.bad) ? held : undefined
      if (!rope && !gear) {
        if (fresh & B.test)
          this.tell(c, held && items[held.k].gear ? 'Tested. It is fine' : 'Nothing to test here')
        c.act = undefined
        return
      }
      const key = rope ? rope.id : gear!.k
      const known = rope
        ? rope.kind === 'climb'
          ? this.ropes.get(rope.id as number)?.tested
          : false
        : gear!.ok
      if (c.act?.k !== 'test' || c.act.id !== key) c.act = { k: 'test', id: key, t: 0, of: known ? 2.4 : 1.3 }
      c.act.t += dt
      if (c.act.t < c.act.of) return
      c.act = undefined
      if (gear) return this.checked(c, gear)
      if (rope!.kind === 'bridge') {
        const e = this.cave.bridges.get(rope!.id as number)!
        this.sound.add(e.id)
        const risky = e.rot > 0.45
        this.at('tested', c.b, { ok: !risky })
        return this.tell(
          c,
          risky
            ? 'The planks are rotten. Hold C and cross one at a time'
            : e.gap
              ? 'The wood is sound, but there is a hole. Run and jump'
              : 'The bridge is sound',
          risky ? 'bad' : 'good',
        )
      }
      const r = this.ropes.get(rope!.id as number)
      if (!r) return
      if (!r.tested) {
        r.tested = true
        this.at('tested', c.b, { ok: !r.bad })
        this.tell(
          c,
          r.bad ? 'The knot slips! Hold T again to tie it properly' : 'The rope holds',
          r.bad ? 'bad' : 'good',
        )
      } else {
        r.bad = false
        this.at('tested', c.b, { ok: true })
        this.tell(c, 'Tied again. The rope holds', 'good')
      }
      return
    }
    if (m.b & B.use && t) {
      if (t.kind === 'climb' && fresh & B.use) {
        c.b.on = t.id
        const d = this.cave.drops.get(t.id)!
        if (c.b.y > d.top - 1) c.b.y = d.top - 1.1
        c.b.vx = c.b.vy = c.b.vz = 0
        c.act = undefined
        return
      }
      if (t.time > 0) {
        if (c.act?.k !== t.kind || c.act.id !== t.id) {
          if (!(fresh & B.use) && !c.act) return
          c.act = { k: t.kind, id: t.id, t: 0, of: t.time }
          this.at('start', c.b, { k: t.kind })
        }
        c.act.t += dt
        if (t.kind === 'friend') {
          const f = this.all.get(t.id)
          if (f) f.act = { k: 'helped', id: c.id, t: c.act.t, of: t.time }
        }
        if (c.act.t >= t.time) {
          c.act = undefined
          this.use(c, t)
        }
        return
      }
    }
    if (c.act) {
      if (c.act.k === 'friend') {
        const f = this.all.get(c.act.id as string)
        if (f) f.act = undefined
      }
      if (c.act.k !== 'heal' || !(m.b & B.hit)) c.act = undefined
    }
    if (!(m.b & B.hit)) return
    if (c.hand === 'medkit') {
      if (c.hp >= 100) {
        if (fresh & B.hit) this.tell(c, 'You are not hurt')
        return
      }
      c.act ??= { k: 'heal', id: 0, t: 0, of: 2.8 }
      c.act.t += dt
      if (c.act.t >= c.act.of) {
        c.act = undefined
        c.hp = Math.min(100, c.hp + 65)
        this.spend(c, 'medkit')
        this.emit({ type: 'healed' }, c.id)
      }
      return
    }
    if (c.hand === 'flare' || c.hand === 'glow' || c.hand === 'dynamite') {
      if (!(fresh & B.hit) || c.swing) return
      c.swing = 0.5
      c.hits++
      const s = this.stack(c, c.hand)
      if (!s) return
      const k = c.hand,
        dud = s.bad
      const e = this.toss(c, k, undefined, k === 'dynamite' ? 7 : 10)
      if (k === 'dynamite') e.v = dud ? 1.3 : 5
      if (k === 'flare') e.v = dud ? 0 : 1
      if (k === 'flare' && dud) this.tell(c, 'The flare is a dud', 'bad')
      this.at('throw', c.b, { k })
      this.spend(c, k)
      // The next one comes from deeper in the bag.
      const rest = this.stack(c, k)
      if (rest && items[k].gear) {
        rest.bad = rest.bad && this.rand() < 0.6
        if (!rest.ok) rest.bad ||= this.rand() < 0.15
      }
      return
    }
    if (c.hand === 'rope') {
      if (fresh & B.hit) this.tell(c, 'Stand at the edge of a shaft and hold E')
      return
    }
    if (c.swing) return
    c.swing = c.hand === 'pick' ? 0.62 : c.hand === 'knife' ? 0.42 : 0.5
    c.hits++
    c.b.energy = Math.max(0, c.b.energy - 0.015)
    const e = this.eye(c)
    const mob = this.mobs
      .filter(
        (o) => this.awake.has(stratumOf(o.id)) && o.mood !== 'dead' && o.kind !== 'bats' && o.kind !== 'olm',
      )
      .map((o) => {
        const v: V = [o.x - e.p[0], o.y - e.p[1], o.z - e.p[2]],
          d = Math.hypot(...v)
        return { o, d: d - o.size * 0.7, dot: (v[0] * e.d[0] + v[1] * e.d[1] + v[2] * e.d[2]) / (d || 1) }
      })
      .filter((q) => q.d < 1.9 && (q.dot > 0.55 || q.d < 0.6))
      .sort((p, q) => p.d - q.d)[0]
    if (mob) {
      this.at('stab', mob.o)
      this.strike(mob.o, { knife: 1.7, pick: 1.3, hands: 0.7 }[c.hand as 'knife'] ?? 0.7, c.b)
      return
    }
    c.quiet = Math.min(c.quiet, 1)
    if (c.hand !== 'pick') return
    const s = this.stack(c, 'pick')!
    if (s.bad && s.ok) {
      this.tell(c, 'The head is loose. Hold T to fix it', 'bad')
      return
    }
    if (t?.kind === 'ore') {
      const n = (this.ores.get(t.id) ?? 0) + 1,
        g = minerals[t.prop.mineral!]
      this.ores.set(t.id, n)
      this.at('chip', t.prop, { m: t.prop.mineral, n, of: g.hits })
      if (n >= g.hits) {
        this.gone.add(t.id)
        this.ores.delete(t.id)
        this.take(c, t.prop.mineral!)
      }
      if (s.bad && this.rand() < 0.2) {
        s.ok = true
        this.at('snapped', c.b, { who: c.id })
        this.tell(c, 'The pickaxe head came off! Hold T to fix it', 'bad')
      }
    } else if (this.chop(c, e.p, e.d)) return
    else if (this.cave.ray(...e.p, ...e.d, 1.9, true) !== Infinity)
      this.at('clink', { x: e.p[0] + e.d[0] * 1.6, y: e.p[1] + e.d[1] * 1.6, z: e.p[2] + e.d[2] * 1.6 })
  }
  // A pickaxe opens ice, also the ice you stand on.
  private chop(c: Caver, p: V, d: V) {
    for (const e of this.cave.sheets.values()) {
      if (this.dyn.broken.has(e.id) || Math.abs(d[1]) < 0.05) continue
      const t = (e.y - p[1]) / d[1]
      if (t < 0 || t > 2.3 || Math.hypot(p[0] + d[0] * t - e.x, p[2] + d[2] * t - e.z) > e.r) continue
      const at = { x: p[0] + d[0] * t, y: e.y, z: p[2] + d[2] * t }
      this.at('clink', at, { ice: 1 })
      this.strain(e.id, 0.14 + this.rand() * 0.16, at)
      return true
    }
    return false
  }
  private checked(c: Caver, s?: Stack) {
    if (!s) return
    const { gear, name } = items[s.k]
    if (!s.ok) {
      s.ok = true
      this.at('tested', c.b, { ok: !s.bad })
      this.tell(
        c,
        s.bad
          ? `${name}: ${gear!.charAt(0).toLowerCase() + gear!.slice(1)}. Hold T again to fix it`
          : `${name}: works`,
        s.bad ? 'bad' : 'good',
      )
    } else if (s.bad) {
      s.bad = false
      this.at('tested', c.b, { ok: true })
      this.tell(c, `${name}: fixed`, 'good')
    }
  }
  private take(c: Caver, m: Mineral, n = 1) {
    c.ore[m] = (c.ore[m] ?? 0) + n
    const v = minerals[m].value * n
    c.worth += v
    this.worth += v
    this.emit({ type: 'got', m, v, n }, c.id)
    const kg = this.weight(c)
    if (kg > limits.carry && kg - minerals[m].weight * n <= limits.carry)
      this.tell(c, 'Your pack is too heavy. Drop something with Tab', 'bad')
  }
  private use(c: Caver, t: Target) {
    switch (t.kind) {
      case 'loot': {
        this.gone.add(t.id)
        const k = t.prop.item!,
          n = k === 'glow' ? 3 : k === 'flare' ? 2 : 1
        this.give(c, k, n)
        return this.emit({ type: 'found', k, n }, c.id)
      }
      case 'skeleton': {
        if (t.prop.block && !this.dyn.moved.has(t.id)) {
          this.dyn.moved.add(t.id)
          this.at('bones', t.prop, { id: t.id })
          return
        }
        this.gone.add(t.id)
        this.at('bones', t.prop, { id: t.id })
        this.discover('bones', c)
        const k = t.prop.item
        if (!k) return this.tell(c, 'Nothing but bones')
        this.give(c, k)
        return this.emit({ type: 'found', k, n: 1 }, c.id)
      }
      case 'sight': {
        const k = t.prop.sight!,
          first = !this.found.has(k)
        this.seen.add(t.id)
        this.at(t.photo ? 'photo' : 'brushed', t.prop, { id: t.id, k })
        if (first) return this.discover(k, c)
        const v = Math.round(finds[k][2] * 0.25)
        this.worth += v
        c.worth += v
        return this.emit({ type: 'got', m: k, v, n: 1 }, c.id)
      }
      case 'page':
        this.gone.add(t.id)
        this.discover('diary', c)
        return this.emit({ type: 'page', text: pages[Math.floor(t.prop.seed * pages.length)] }, c.id)
      case 'relic':
        this.gone.add(t.id)
        this.worth += 150
        c.worth += 150
        this.emit({ type: 'got', m: 'relic', v: 150, n: 1 }, c.id)
        return this.discover('relic', c)
      case 'thing': {
        const i = this.things.findIndex((o) => o.id === t.id)
        if (i < 0) return
        const [o] = this.things.splice(i, 1)
        this.speeds.delete(o.id)
        if (o.k === 'ore') {
          const m = o.item as Mineral,
            n = o.n ?? 1
          c.ore[m] = (c.ore[m] ?? 0) + n
          return this.emit({ type: 'got', m, v: 0, n }, c.id)
        }
        const k = o.item as Item
        this.give(c, k, o.n ?? 1)
        if (o.v) this.stack(c, k)!.bad = true
        return this.emit({ type: 'found', k, n: o.n ?? 1 }, c.id)
      }
      case 'friend': {
        const f = this.all.get(t.id)
        if (!f || f.st !== 'down') return
        const kit = !!this.stack(c, 'medkit')
        if (kit) this.spend(c, 'medkit')
        f.st = 'up'
        f.hp = kit ? 65 : 30
        f.act = undefined
        f.b.stun = 0.6
        c.saves++
        return this.at('saved', f.b, { who: f.id, name: f.name, by: c.name })
      }
      case 'rope': {
        const s = this.stack(c, 'rope')
        if (!s || this.ropes.has(t.id)) return
        this.ropes.set(t.id, {
          bad: s.bad || this.rand() < 0.14 * this.risk,
          tested: false,
          mine: true,
          age: 0,
        })
        this.dyn.ropes.add(t.id)
        this.spend(c, 'rope')
        this.at('rope', t, { id: t.id })
        return
      }
      case 'pull': {
        if (!this.ropes.has(t.id)) return
        const up = this.living.some((o) => o.b.on === t.id)
        if (up) return this.tell(c, 'Someone is on the rope', 'bad')
        const bad = this.ropes.get(t.id)!.bad
        this.ropes.delete(t.id)
        this.dyn.ropes.delete(t.id)
        this.give(c, 'rope')
        if (bad) this.stack(c, 'rope')!.bad = true
        this.at('rope', t, { id: t.id, up: true })
      }
    }
  }
  discover(f: Find, c?: Caver) {
    if (this.found.has(f)) return
    this.found.set(f, c?.name ?? '')
    const v = finds[f][2]
    this.worth += v
    if (c) c.worth += v
    this.emit({ type: 'find', f, v, by: c?.name })
  }

  // ------------------------------------------------------------ four times a second
  private survey() {
    this.awake.clear()
    let low = 0
    for (const c of this.living) {
      const s = this.cave.stratumAt(c.b.y)
      low = Math.max(low, s)
      for (let i = s - 1; i <= s + 1; i++) this.awake.add(i)
      const { room, link } = this.cave.where(c.b.x, c.b.y + 0.7, c.b.z)
      if (room) {
        const f = roomFind[room.kind]
        if (f) this.discover(f, c)
        if (room.kind === 'camp' && !this.camps.has(room.id)) {
          this.camps.add(room.id)
          if (this.opts.death === 'camp') this.return(room.id, c)
        }
      }
      if (link?.kind === 'sump' && c.b.swim) c.swarmed = -1
      else if (c.swarmed < 0 && !c.b.swim) {
        c.swarmed = 0
        this.discover('sump', c)
      }
      // Rope wear
      const r = c.b.on ? this.ropes.get(c.b.on) : undefined
      if (r && r.bad && c.st === 'up') {
        r.age += 0.25
        const d = this.cave.drops.get(c.b.on)!
        const part = (d.top - c.b.y) / (d.top - d.bottom)
        if (r.age > 0.8 && part > 0.16 && this.rand() < 0.2 + part * 0.15) {
          const id = c.b.on
          this.tell(c, 'The rope lets go!', 'bad')
          this.snap(id)
        } else if (this.rand() < 0.4) this.at('creak', c.b)
      }
    }
    this.open(low)
    this.thin()
    this.close()
    // Old wood
    for (const e of this.cave.bridges.values()) {
      if (this.dyn.broken.has(e.id)) continue
      const on = this.living.filter(
        (c) => c.b.ground && Math.abs(c.b.y - e.a[1]) < 2 && bridgeAt(e, c.b.x, c.b.z) !== undefined,
      )
      if (!on.length) {
        const s = this.stress.get(e.id)
        if (s) this.stress.set(e.id, Math.max(0, s - 0.05))
        continue
      }
      let push = 0
      for (const c of on) {
        const v = Math.hypot(c.b.vx, c.b.vz)
        push += c.b.h < 1.2 ? 0.02 : v > 3.6 ? 0.3 : v > 0.5 ? 0.11 : 0.03
      }
      push *=
        (on.length > 1 ? 1.6 : 1) * (this.quake > 0 ? 3 : 1) * Math.max(0, e.rot - 0.3) * 1.5 * this.risk
      const was = this.stress.get(e.id) ?? 0,
        now = was + push
      this.stress.set(e.id, now)
      if (Math.floor(now * 4) > Math.floor(was * 4)) this.at('creak', on[0].b, { loud: now })
      if (now > 1) this.collapse(e.id)
    }
  }
  // Once everybody is far enough down, the way up falls in behind the last caver. There is always some room to turn back.
  private closing = 0
  private close() {
    if (!this.living.length) return
    const last = Math.min(...this.living.map((c) => this.cave.stratumAt(c.b.y)))
    if (this.closing) {
      if (this.time < this.closing) return
      this.closing = 0
      if (last - 2 <= this.cave.low) return
      const n = last - 2,
        gate = this.cave.strata[n].rooms[0]
      this.cave.forget(n)
      const old = (id: number) => stratumOf(id) < n
      this.mobs = this.mobs.filter((m) => !old(m.id))
      for (const k of this.swarms.keys()) if (old(k)) this.swarms.delete(k)
      for (const k of [...this.ropes.keys()])
        if (!this.cave.drops.has(k)) {
          this.ropes.delete(k)
          this.dyn.ropes.delete(k)
        }
      for (const set of [this.gone, this.seen, this.sound, this.dyn.broken, this.dyn.moved])
        for (const k of set) if (old(k)) set.delete(k)
      for (const map of [this.stress, this.ores]) for (const k of map.keys()) if (old(k)) map.delete(k)
      this.things = this.things.filter((t) => this.cave.field(t.x, t.y, t.z) > -0.5)
      for (const k of this.speeds.keys()) if (!this.things.some((t) => t.id === k)) this.speeds.delete(k)
      this.marks = this.marks.filter((m) => this.cave.field(m[1], m[2], m[3]) > -0.5)
      for (const c of this.all.values())
        this.emit({ type: 'sealed', n, y: r1(gate.y + gate.ry), gap: r1(gate.y + gate.ry - c.b.y) }, c.id)
    } else if (last - this.cave.low >= 5) {
      // The groan comes first.
      this.closing = this.time + 3
      for (const c of this.all.values()) this.emit({ type: 'groan' }, c.id)
    }
  }
  private return(room: number, c: Caver) {
    const r = this.cave.rooms.get(room)!
    for (const o of this.all.values()) {
      if (o.st !== 'dead' || o.gone) continue
      o.b = body(...this.settle(c.b.x, c.b.y + 0.5, c.b.z))
      o.st = 'up'
      o.hp = 70
      o.breath = limits.breath
      o.dark = false
      o.lamp = true
      o.cause = ''
      o.hand = 'pick'
      this.give(o, 'pick')
      this.give(o, 'rope')
      this.give(o, 'battery')
      this.give(o, 'glow', 3)
      this.at('saved', { x: r.x, y: r.y, z: r.z }, { who: o.id, name: o.name, by: 'the camp' })
    }
  }

  // ------------------------------------------------------------ the ground
  shake(power: number, warn = 2.6) {
    this.power = power
    this.warn = warn
    this.quake = 0
    for (const c of this.all.values()) this.emit({ type: 'rumble', p: r2(power) }, c.id)
  }
  private ground(dt: number) {
    if (this.warn > 0) {
      this.warn -= dt
      if (this.warn <= 0) {
        this.quake = 3.6 + this.power * 3
        for (const c of this.all.values())
          this.emit({ type: 'quake', p: r2(this.power), t: r1(this.quake) }, c.id)
      }
    } else if (this.quake > 0) {
      this.quake -= dt
      for (const c of this.living) {
        if (c.st !== 'up') continue
        const braced = c.b.h < 1.2
        if (c.b.on) {
          if (!(c.held & B.low) && this.rand() < dt * 0.32 * this.power) {
            c.b.on = 0
            this.tell(c, 'You lose your grip! Hold C on the rope next time', 'bad')
          }
        } else if (c.b.ground && !braced && c.b.stun <= 0 && this.rand() < dt * 0.75 * this.power) {
          c.b.stun = 1.5
          c.b.vx += (this.rand() - 0.5) * 5
          c.b.vz += (this.rand() - 0.5) * 5
          this.at('trip', c.b, { who: c.id })
        }
        if (this.rand() < dt * 1.5 * this.power) this.loosen(c, 0.55)
      }
    } else if ((this.nextQuake -= dt) <= 0) {
      this.nextQuake = (80 + this.rand() * 90) / (1 + this.deep / 350) / Math.sqrt(this.risk)
      this.shake(clamp((0.28 + this.deep / 420 + this.rand() * 0.25) * Math.sqrt(this.risk), 0.2, 1.3))
    }
    // Loose stones also fall on their own far down.
    if (this.deep > 70 && this.rand() < (dt / 75) * this.risk) {
      const l = this.living
      if (l.length) this.loosen(l[Math.floor(this.rand() * l.length)], 0.9)
    }
    for (let i = this.rocks.length - 1; i >= 0; i--) {
      const r = this.rocks[i]
      if ((r.t -= dt) > 0) continue
      this.rocks.splice(i, 1)
      const t: Thing = {
        id: this.next++,
        k: 'rock',
        x: r.x,
        y: r.y - 0.4,
        z: r.z,
        v: 0,
        t: 0,
        n: 0.25 + this.rand() * 0.4,
      }
      this.things.push(t)
      this.speeds.set(t.id, [0, -1, 0])
    }
  }
  private loosen(c: Caver, warn: number) {
    if (this.rocks.length > 12) return
    const a = this.rand() * 6.28,
      d = this.rand() < 0.38 ? 0.2 : 0.7 + this.rand() * 2.6
    // Lead a moving caver, so standing still is not the only danger.
    const x = c.b.x + Math.cos(a) * d + c.b.vx * 0.5,
      z = c.b.z + Math.sin(a) * d + c.b.vz * 0.5,
      y = c.b.y + c.b.h * 0.8
    if (this.cave.field(x, y, z) < 0.2) return
    const t = this.cave.ray(x, y, z, 0, 1, 0, 34)
    if (t === Infinity || t < 1) return
    this.rocks.push({ t: warn, x, z, y: y + t })
    this.at('dust', { x, y: y + t, z }, { t: warn })
  }
  private fly(dt: number) {
    for (let i = this.things.length - 1; i >= 0; i--) {
      const t = this.things[i]
      t.t += dt
      const v = this.speeds.get(t.id)
      if (v) {
        const wet = this.cave.water(t.x, t.y, t.z) !== undefined
        v[1] -= (wet ? 3 : 13) * dt
        if (wet) for (const k of [0, 1, 2]) v[k] *= Math.exp(-dt * 2.5)
        const n = Math.min(5, Math.ceil((Math.hypot(...v) * dt) / 0.18))
        for (let k = 0; k < n; k++) {
          t.x += (v[0] * dt) / n
          t.y += (v[1] * dt) / n
          t.z += (v[2] * dt) / n
          const r = t.k === 'rock' ? t.n! : 0.09
          const d = this.cave.solid(t.x, t.y, t.z)
          if (t.k === 'rock' && !t.v)
            for (const c of this.living)
              if (Math.hypot(c.b.x - t.x, c.b.z - t.z) < r + 0.3 && t.y > c.b.y && t.y < c.b.y + c.b.h + r) {
                const k = Math.hypot(...v) * t.n!
                t.v = 1
                this.at('bonk', c.b, { who: c.id })
                this.hurt(c, clamp(k * 6.5, 8, 44) * (c.b.h < 1.2 ? 0.55 : 1), 'A falling rock')
                this.blackout(c, 0.6)
                this.rattle(c, 0.3)
                c.b.stun = Math.max(c.b.stun, 0.9)
              }
          if (d < r) {
            const g = this.cave.normal(t.x, t.y, t.z)
            t.x += g[0] * (r - d)
            t.y += g[1] * (r - d)
            t.z += g[2] * (r - d)
            const s = v[0] * g[0] + v[1] * g[1] + v[2] * g[2]
            if (s < 0) {
              if (s < -3) this.at('knock', t, { k: t.k, v: r1(-s) })
              for (const q of [0, 1, 2]) v[q] = (v[q] - g[q] * s * 1.35) * 0.72
              if (t.k === 'rock') t.v = 1
            }
            if (Math.hypot(...v) < 0.55 && g[1] > 0.5) {
              this.speeds.delete(t.id)
              break
            }
          }
        }
      }
      if (t.k === 'dynamite' && (t.v -= dt) <= 0) {
        this.things.splice(i, 1)
        this.speeds.delete(t.id)
        this.blast(t.x, t.y, t.z)
        return
      }
      if (
        (t.k === 'rock' && t.t > 7) ||
        (t.k === 'flare' && t.t > (t.v ? 50 : 6)) ||
        (t.k === 'glow' && t.t > 900) ||
        t.y < this.cave.strata[this.ready].last.floor - 80
      ) {
        this.things.splice(i, 1)
        this.speeds.delete(t.id)
      }
    }
  }

  // ------------------------------------------------------------ animals
  private bright(x: number, y: number, z: number, r: number) {
    return this.things.some((t) => t.k === 'flare' && t.v && Math.hypot(t.x - x, t.y - y, t.z - z) < r)
  }
  private crawlers(dt: number) {
    for (const c of this.living) {
      const { link } = this.cave.where(c.b.x, c.b.y + 0.4, c.b.z)
      if (!link?.swarm) continue
      let s = this.swarms.get(link.id)
      if (!s) {
        const length = link.path.reduce(
          (l, p, i) =>
            i
              ? l +
                Math.hypot(p[0] - link.path[i - 1][0], p[1] - link.path[i - 1][1], p[2] - link.path[i - 1][2])
              : 0,
          0,
        )
        this.swarms.set(link.id, (s = { link, at: length * 0.5, on: false, rest: 0, length }))
      }
      const u = this.along(link, c.b)
      if (!s.on && s.rest <= 0 && Math.abs(u - s.at) < 3.4) {
        s.on = true
        this.at('swarm', c.b, { id: link.id })
        this.discover('swarm', c)
      }
    }
    for (const s of this.swarms.values()) {
      s.rest -= dt
      if (!s.on) continue
      const inside = this.living
        .filter((c) => this.cave.where(c.b.x, c.b.y + 0.4, c.b.z).link === s.link)
        .map((c) => ({ c, u: this.along(s.link, c.b) }))
      const p = this.point(s.link, s.at)
      if (!inside.length || this.bright(...p, 5)) {
        s.on = false
        s.rest = 9
        continue
      }
      const prey = inside.reduce((a, b) => (Math.abs(b.u - s.at) < Math.abs(a.u - s.at) ? b : a))
      s.at += clamp(prey.u - s.at, -1, 1) * 1.2 * Math.sqrt(this.risk) * dt
      for (const { c, u } of inside)
        if (Math.abs(u - s.at) < 1.5) this.hurt(c, dt * 6.5 * this.risk, 'The swarm')
    }
  }
  private along(l: Link, p: { x: number; y: number; z: number }) {
    let best = Infinity,
      at = 0,
      sum = 0
    for (let i = 1; i < l.path.length; i++) {
      const a = l.path[i - 1],
        b = l.path[i],
        d: V = [b[0] - a[0], b[1] - a[1], b[2] - a[2]],
        len = Math.hypot(...d)
      const t = clamp(((p.x - a[0]) * d[0] + (p.y - a[1]) * d[1] + (p.z - a[2]) * d[2]) / (len * len), 0, 1),
        e = Math.hypot(p.x - a[0] - d[0] * t, p.y - a[1] - d[1] * t, p.z - a[2] - d[2] * t)
      if (e < best) {
        best = e
        at = sum + t * len
      }
      sum += len
    }
    return at
  }
  private point(l: Link, at: number): V {
    for (let i = 1; i < l.path.length; i++) {
      const a = l.path[i - 1],
        b = l.path[i],
        len = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2])
      if (at <= len || i === l.path.length - 1) {
        const t = clamp(at / len, 0, 1)
        return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
      }
      at -= len
    }
    return l.path[0]
  }
  private rouse(m: Mob, c: Caver) {
    if (m.mood === 'dead' || m.mood === 'flee' || m.mood === 'rear' || m.mood === 'lunge') return
    m.prey = c.id
    if (m.mood === 'lurk') {
      m.mood = 'watch'
      m.t = 0
    }
  }
  private strike(m: Mob, n: number, from: { x: number; y: number; z: number }) {
    if (m.mood === 'dead') return
    m.hp -= n
    if (m.hp <= 0) {
      m.mood = 'dead'
      m.t = 0
      this.at('squeal', m, { s: r1(m.size), dead: true })
      return
    }
    this.at('squeal', m, { s: r1(m.size) })
    const l = Math.hypot(m.x - from.x, m.y - from.y, m.z - from.z) || 1
    m.to = [m.x + ((m.x - from.x) / l) * 9, m.y + 5, m.z + ((m.z - from.z) / l) * 9]
    m.mood = 'flee'
    m.t = m.hp < 4 ? -26 : 0
  }
  // Walk over any surface. The distance field gives both the ground and the way up.
  private crawl(m: Mob, to: V, speed: number, dt: number) {
    const hover = m.size * 0.34
    const g = this.cave.normal(m.x, m.y, m.z, [0, 0, 0], 0.5, false)
    for (const i of [0, 1, 2]) m.n[i] += (g[i] - m.n[i]) * Math.min(1, dt * 6)
    const l = Math.hypot(...m.n) || 1
    for (const i of [0, 1, 2]) m.n[i] /= l
    const d: V = [to[0] - m.x, to[1] - m.y, to[2] - m.z]
    const dot = d[0] * g[0] + d[1] * g[1] + d[2] * g[2]
    for (const i of [0, 1, 2]) d[i] -= g[i] * dot
    const q = Math.hypot(...d)
    if (q > 0.05) {
      for (const i of [0, 1, 2]) m.f[i] += (d[i] / q - m.f[i]) * Math.min(1, dt * 5)
      m.x += (d[0] / q) * Math.min(q, speed * dt)
      m.y += (d[1] / q) * Math.min(q, speed * dt)
      m.z += (d[2] / q) * Math.min(q, speed * dt)
    }
    const f = clamp(this.cave.field(m.x, m.y, m.z) - hover, -0.5, dt * 7)
    m.x -= g[0] * f
    m.y -= g[1] * f
    m.z -= g[2] * f
    return q
  }
  private wander(m: Mob, lift: number): V {
    const r = this.cave.rooms.get(m.room)!,
      a = m.rand() * 6.28,
      d = 0.5 + m.rand() * 0.6
    return [
      r.x + Math.cos(a) * r.rx * d,
      r.y + r.ry * lift * (m.rand() * 1.6 - 0.6),
      r.z + Math.sin(a) * r.rz * d,
    ]
  }
  private mob(m: Mob, dt: number) {
    m.t += dt
    const r = this.cave.rooms.get(m.room)!
    const here = this.living.filter(
      (c) =>
        Math.hypot((c.b.x - r.x) / (r.rx + 3), (c.b.y - r.y) / (r.ry + 4), (c.b.z - r.z) / (r.rz + 3)) < 1,
    )
    if (m.kind === 'olm') {
      const p = r.pool
      if (!p) return
      const a = this.time * 0.12 + m.id
      m.x = p.x + Math.cos(a) * p.r * 0.45
      m.z = p.z + Math.sin(a) * p.r * 0.45
      m.y = p.level - 0.7 - Math.sin(this.time * 0.4) * 0.25
      m.f = [-Math.sin(a), 0, Math.cos(a)]
      for (const c of here) if (far(m, c.b) < 6) this.discover('olm', c)
      return
    }
    if (m.kind === 'bats') {
      if (m.mood === 'lurk' && here.some((c) => c.st === 'up' && (far(m, c.b) < 15 || c.quiet < 0.6))) {
        m.mood = 'flee'
        this.discover('bats', here[0])
        this.at('bats', { x: r.x, y: r.y + r.ry * 0.5, z: r.z }, { id: m.room })
      }
      return
    }
    const sees = (c: Caver) => {
      // Is this caver's lamp on the animal?
      const v: V = [m.x - c.b.x, m.y - c.b.y - c.b.h, m.z - c.b.z],
        d = Math.hypot(...v)
      if (d > 17 || c.dark || !c.lamp) return false
      const e = this.eye(c).d
      return (v[0] * e[0] + v[1] * e[1] + v[2] * e[2]) / d > 0.86
    }
    for (const c of here)
      if (far(m, c.b) < 13 && sees(c))
        this.discover(
          m.kind === 'centipede'
            ? 'centipede'
            : m.kind === 'cricket'
              ? 'cricket'
              : m.kind === 'matriarch'
                ? 'matriarch'
                : 'spider',
          c,
        )
    if (m.kind === 'cricket') {
      const near = here.find((c) => far(m, c.b) < 3.2)
      if (near && m.mood !== 'flee') {
        m.mood = 'flee'
        m.t = 0
        m.to = [m.x * 2 - near.b.x + (m.rand() - 0.5) * 6, m.y, m.z * 2 - near.b.z + (m.rand() - 0.5) * 6]
        this.at('chirp', m)
      } else if (m.mood === 'flee' && m.t > 1.2) m.mood = 'lurk'
      if (m.mood === 'lurk' && (!m.to || m.t > 5)) {
        m.to = [m.x + (m.rand() - 0.5) * 4, m.y, m.z + (m.rand() - 0.5) * 4]
        m.t = 0
      }
      if (m.to) this.crawl(m, m.to, m.mood === 'flee' ? 6 : 0.5, dt)
      return
    }
    const scared = this.bright(m.x, m.y, m.z, 8)
    if (scared && m.mood !== 'flee') {
      m.mood = 'flee'
      m.t = 0
      m.to = this.wander(m, 1)
    }
    if (m.kind === 'centipede') {
      // It never stops walking. Loud cavers bend its path.
      const loud = here
        .filter((c) => c.quiet < 0.8 && c.st === 'up')
        .sort((a, b) => far(m, a.b) - far(m, b.b))[0]
      if (!m.to || m.t > 7 || Math.hypot(m.to[0] - m.x, m.to[1] - m.y, m.to[2] - m.z) < 2) {
        m.to = this.wander(m, 0.8)
        m.t = 0
        if (m.mood === 'flee' && !scared) m.mood = 'lurk'
      }
      if (loud && m.mood !== 'flee' && m.cool <= 0) m.to = [loud.b.x, loud.b.y + 0.5, loud.b.z]
      m.cool -= dt
      this.crawl(m, m.to, m.mood === 'flee' ? 5.5 : loud ? 3.6 : 2.3, dt)
      for (const c of here)
        if (m.cool <= 0 && far(m, { ...c.b, y: c.b.y + 0.6 }) < 1.1 + m.size * 0.3) {
          m.cool = 2.2
          this.bite(m, c, 17)
        }
      return
    }
    // Spiders. They creep while nobody watches and freeze in the light.
    const big = m.kind === 'matriarch'
    const prey = here.filter((c) => !c.b.swim).sort((a, b) => far(m, a.b) - far(m, b.b))[0]
    m.cool -= dt
    if (m.mood === 'flee') {
      if (!m.to) m.to = this.wander(m, 1)
      if (this.crawl(m, m.to, 5.5, dt) < 1) m.to = this.wander(m, 1)
      if (m.t > (big ? 3 : 6) && !scared) {
        m.mood = 'lurk'
        m.cool = 5
      }
      return
    }
    if (!prey) {
      m.mood = 'lurk'
      if (!m.to || m.t > 9) {
        m.to = this.wander(m, 1)
        m.t = 0
      }
      if (m.t < 2.5) this.crawl(m, m.to, 1.1, dt)
      return
    }
    const d = far(m, { ...prey.b, y: prey.b.y + 0.6 })
    const lit = here.some(sees)
    const at: V = [prey.b.x, prey.b.y + 0.5, prey.b.z]
    const hunger = (0.55 + this.deep / 500) * this.risk
    switch (m.mood) {
      case 'lurk':
        if (d < 15 || prey.quiet < 1) {
          m.mood = 'watch'
          m.t = 0
          this.at('hiss', m, { s: r1(m.size), far: 1 })
        }
        return
      case 'watch':
        // Turn and stare
        this.crawl(m, at, lit ? 0 : 0.6, dt)
        m.f = m.f.map((v, i) => v + ((at[i] - [m.x, m.y, m.z][i]) / d - v) * Math.min(1, dt * 3)) as V
        if (m.t > (lit ? 3.2 : 1.6) / hunger && m.cool <= 0) {
          m.mood = 'stalk'
          m.t = 0
        } else if (lit && m.t > 2 && !big && m.rand() < dt * 0.35) {
          m.mood = 'back'
          m.t = 0
        }
        return
      case 'stalk':
        if (lit && d > 5 && !big) {
          // Caught in the light
          m.mood = 'watch'
          m.t = 0
          return
        }
        this.crawl(m, at, (lit ? 1.3 : 2.9) * (big ? 1.15 : 1), dt)
        if (d < 3.4 + m.size) {
          m.mood = 'rear'
          m.t = 0
          this.at('hiss', m, { s: r1(m.size) })
        } else if (m.t > 11) {
          m.mood = 'back'
          m.t = 0
        }
        return
      case 'rear':
        m.f = m.f.map((v, i) => v + ((at[i] - [m.x, m.y, m.z][i]) / d - v) * Math.min(1, dt * 8)) as V
        if (m.t > (big ? 0.85 : 0.65)) {
          m.mood = 'lunge'
          m.struck = false
          m.t = 0
          m.to = at
        }
        return
      case 'lunge': {
        const to = m.to!,
          l = Math.hypot(to[0] - m.x, to[1] - m.y, to[2] - m.z) || 1,
          v = Math.min(l, (big ? 11 : 10) * dt)
        m.x += ((to[0] - m.x) / l) * v
        m.y += ((to[1] - m.y) / l) * v
        m.z += ((to[2] - m.z) / l) * v
        const gap = this.cave.field(m.x, m.y, m.z)
        if (gap < 0.2) {
          const g = this.cave.normal(m.x, m.y, m.z, [0, 0, 0], 0.3, false)
          m.x += g[0] * (0.2 - gap)
          m.y += g[1] * (0.2 - gap)
          m.z += g[2] * (0.2 - gap)
        }
        if (!m.struck)
          for (const c of here)
            if (far(m, { ...c.b, y: c.b.y + 0.6 }) < 0.9 + m.size * 0.4) {
              m.struck = true
              this.bite(m, c, big ? 42 : 24 * Math.sqrt(m.size))
              break
            }
        if (m.t > 0.75 || l < 0.3) {
          m.mood = 'back'
          m.t = 0
        }
        return
      }
      case 'back': {
        const k = 9 / d
        this.crawl(m, [m.x + (m.x - at[0]) * k, m.y + 3, m.z + (m.z - at[2]) * k], 4, dt)
        if (m.t > 2.4 / hunger) {
          m.mood = 'watch'
          m.t = 0
          m.cool = 2 + m.rand() * 4
        }
      }
    }
  }
  private bite(m: Mob, c: Caver, n: number) {
    this.at('bite', c.b, { who: c.id, s: r1(m.size) })
    this.hurt(
      c,
      n * Math.sqrt(this.risk),
      m.kind === 'centipede'
        ? 'A giant centipede'
        : m.kind === 'matriarch'
          ? 'The matriarch'
          : 'A cave spider',
      m,
    )
    const l = Math.hypot(c.b.x - m.x, c.b.z - m.z) || 1
    c.b.vx += ((c.b.x - m.x) / l) * 5
    c.b.vz += ((c.b.z - m.z) / l) * 5
    c.b.vy += 1.5
    c.b.on = 0
    if (n > 20) c.b.stun = Math.max(c.b.stun, 0.5)
    this.blackout(c, 0.12)
  }

  // ------------------------------------------------------------ packets
  view(id: string) {
    const c = this.all.get(id)
    if (!c) return { t: this.time, seed: this.seed, none: true }
    const f = this.viewer(c),
      s = this.cave.stratumAt(f.b.y),
      near = (i: number) => Math.abs(stratumOf(i) - s) <= 2,
      b = c.b
    const close = (p: { x: number; y: number; z: number }, d: number) => far(p, f.b) < d
    type Loose = [
      id: number,
      k: Thing['k'],
      item: string,
      n: number,
      x: number,
      y: number,
      z: number,
      v: number,
    ]
    type Triple = [number, number, number]
    return {
      t: r2(this.time),
      seed: this.seed,
      deep: r1(this.deep),
      best: Math.round(this.record.depth),
      worth: this.worth,
      found: [...this.found.keys()],
      low: this.cave.low,
      seen: [...this.seen].filter(near),
      cracks: [...this.stress]
        .filter(([i]) => near(i) && this.cave.sheets.has(i))
        .map(([i, k]) => [i, r2(k)] as [number, number]),
      quake: this.quake > 0 ? r2(this.power) : 0,
      over: !!this.over,
      me: {
        b: {
          ...b,
          x: r3(b.x),
          y: r3(b.y),
          z: r3(b.z),
          vx: r3(b.vx),
          vy: r3(b.vy),
          vz: r3(b.vz),
          h: r3(b.h),
          yaw: r3(b.yaw),
          pitch: r3(b.pitch),
          energy: r3(b.energy),
          stun: r2(b.stun),
          air: r3(b.air),
          load: r3(b.load),
        },
        ack: c.ack,
        hp: r1(c.hp),
        breath: r1(c.breath),
        st: c.st,
        left: r1(c.left),
        cause: c.cause,
        lamp: c.lamp && !c.dark,
        dark: c.dark,
        mask: c.mask,
        air: r2(this.air(c)),
        hand: c.hand,
        bag: c.bag.map((q) => ({
          ...q,
          bad: q.ok && q.bad,
          left: q.left === undefined ? undefined : Math.round(q.left),
        })),
        ore: c.ore,
        kg: r1(this.weight(c)),
        act: c.act && { k: c.act.k, p: r2(c.act.t / c.act.of) },
        boom: r1(c.boom),
        deep: Math.round(c.deep),
        worth: c.worth,
        i: c.i,
        watch: f.id,
      },
      a: [...this.all.values()]
        .filter((o) => o !== c && !o.gone)
        .map((o) => ({
          id: o.id,
          name: o.name,
          i: o.i,
          st: o.st,
          x: r2(o.b.x),
          y: r2(o.b.y),
          z: r2(o.b.z),
          yaw: r2(o.b.yaw),
          pitch: r2(o.b.pitch),
          h: r2(o.b.h),
          on: o.b.on,
          swim: o.b.swim,
          air: o.b.air > 0.2 ? 1 : 0,
          hand: o.hand,
          lamp: o.lamp && !o.dark ? 1 : 0,
          mask: o.mask ? 1 : 0,
          hits: o.hits,
          hp: Math.round(o.hp),
          left: Math.ceil(o.left),
          stun: o.b.stun > 0 ? 1 : 0,
          act: o.act?.k,
          boom: o.boom > 0 ? 1 : 0,
          deep: Math.round(o.deep),
          worth: o.worth,
          saves: o.saves,
          cause: o.cause,
        })),
      things: this.things
        .filter((t) => close(t, t.k === 'glow' || t.k === 'flare' ? 70 : 45))
        .map(
          (t) =>
            [
              t.id,
              t.k,
              t.item ?? '',
              t.n ?? 1,
              r2(t.x),
              r2(t.y),
              r2(t.z),
              t.k === 'dynamite' ? r1(t.v) : t.v,
            ] as Loose,
        ),
      mobs: this.mobs
        .filter((m) => this.awake.has(stratumOf(m.id)) && close(m, 60) && m.kind !== 'bats')
        .map((m) => [
          m.id,
          m.kind,
          r2(m.size),
          r2(m.x),
          r2(m.y),
          r2(m.z),
          ...m.n.map(r2),
          ...m.f.map(r2),
          m.mood,
        ]),
      swarms: [...this.swarms.values()].filter((w) => w.on).map((w) => [w.link.id, r2(w.at)]),
      ropes: [...this.ropes]
        .filter(([i]) => near(i))
        .map(([i, r]) => [i, r.tested ? (r.bad ? 2 : 1) : 0, r.mine ? 1 : 0] as Triple),
      gone: [...this.gone].filter(near),
      moved: [...this.dyn.moved].filter(near),
      broken: [...this.dyn.broken].filter(near),
      sound: [...this.sound]
        .filter(near)
        .map((i) => [i, (this.cave.bridges.get(i)?.rot ?? 0) > 0.45 ? 1 : 0]),
      marks: this.marks.filter((m) => Math.abs(m[2] - f.b.y) < 50),
      craters: this.cave.craters.map((k) => [k.x, k.y, k.z, k.r]),
      end: this.over
        ? {
            in: Math.max(0, Math.ceil(15 - (this.time - this.over.at))),
            record: this.deep > this.record.depth,
            all: this.scores().map((q) => ({
              ...q,
              cause: this.all.get(q.id)?.cause,
              saves: this.all.get(q.id)?.saves,
            })),
          }
        : undefined,
    }
  }
  scores(): Score[] {
    return [...this.all.values()].map((c) => ({
      id: c.id,
      points: metres(-c.deep),
      detail: `$${c.worth.toLocaleString('en-US')} found`,
    }))
  }
  doc() {
    return {
      version: 1,
      depth: Math.max(this.record.depth, Math.round(this.deep)),
      worth: Math.max(this.record.worth, this.worth),
      trips: this.record.trips + 1,
    }
  }
}
export type View = ReturnType<Sim['view']>
