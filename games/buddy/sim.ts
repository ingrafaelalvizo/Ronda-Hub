// Authoritative toy box: Norbert, every loose object, hands, coins, combos and the three modes.
import { Body, Joint, Physics, box, circle, type Shape } from '../common/physics'
import { clamp, num } from '../common/net'
import { Doll, links, poses, type Pose, type PoseName } from './doll'
import {
  P,
  faces,
  kinds,
  lines,
  multiplier,
  places,
  plain,
  room,
  rules,
  toolOf,
  tools,
  wardrobe,
  type Face,
  type Kind,
  type Look,
  type Topic,
  type Wear,
} from './data'

type V = { x: number; y: number }
export type Prop = {
  id: number
  kind: Kind
  body?: Body
  x: number
  y: number
  a: number
  by: string
  born: number
  life: number
  n: number // phase the client can show
  on?: number // body part it is fixed to
  at?: V
  joint?: Joint
  rope?: Joint
  quiet: number // no damage before this time
  held?: string
  thrown?: boolean // by Norbert
  fuse?: number
}
export type Hand = {
  id: string
  i: number
  x: number
  y: number
  vx: number
  vy: number
  body: Body
  down: boolean
  since: number
  tool: string
  side: number
  ready: number // next time the tool works
  stun: number
  score: number
  parts: number // times this player finished him off
  bonks: number
  joint?: Joint
  grab: number // -1 nothing, 0..10 part of Norbert, 100 + id a prop
  len: number // length of a beam
  dot: { d: number; x: number; y: number; kind: string; t: number; part: number }
}
export type Saved = {
  version: 1
  coins: number
  tools: string[]
  places: string[]
  wear: string[]
  look: Look
  place: string
  repairs: number
}
type Make = {
  shapes: () => Shape[]
  hurt: number
  cap: number
  life: number
  gravity?: number
  drag?: number
}
const solid = (density: number, bounce = 0.1, friction = 0.6) => ({
  density,
  bounce,
  friction,
  group: 1,
  mask: 0xffff,
})
// Physical build and how hard each object hits.
const builds: Partial<Record<Kind, Make>> = {
  salmon: { shapes: () => [box(1.5, 0.42, 0, 0, 0, solid(1.1, 0.2))], hurt: 1.5, cap: 26, life: 12 },
  hammer: {
    shapes: () => [box(1.5, 0.14, 0, 0, 0, solid(0.5)), box(0.7, 1.05, 0.85, 0, 0, solid(1.3, 0.5))],
    hurt: 2.2,
    cap: 42,
    life: 12,
  },
  tomato: { shapes: () => [circle(0.24, 0, 0, solid(1.4))], hurt: 0.9, cap: 14, life: 9 },
  bowling: { shapes: () => [circle(0.42, 0, 0, solid(5, 0.08, 0.3))], hurt: 2.3, cap: 60, life: 16 },
  pie: { shapes: () => [box(0.82, 0.26, 0, 0, 0, solid(1.1))], hurt: 0.6, cap: 10, life: 9 },
  cactus: { shapes: () => [box(0.36, 0.9, 0, 0, 0, solid(1.2))], hurt: 1.5, cap: 24, life: 14 },
  bricks: { shapes: () => [box(0.72, 0.34, 0, 0, 0, solid(3.2, 0.05, 0.8))], hurt: 1.7, cap: 40, life: 16 },
  tennis: { shapes: () => [circle(0.17, 0, 0, solid(1.2, 0.75, 0.4))], hurt: 0.42, cap: 11, life: 5 },
  plunger: { shapes: () => [box(0.9, 0.3, 0, 0, 0, solid(0.7))], hurt: 0.3, cap: 9, life: 5 },
  rocket: { shapes: () => [box(0.9, 0.28, 0, 0, 0, solid(1))], hurt: 0.2, cap: 6, life: 4, gravity: 0 },
  bomb: { shapes: () => [circle(0.4, 0, 0, solid(1.5, 0.25))], hurt: 0.7, cap: 14, life: 9 },
  crackers: { shapes: () => [box(0.8, 0.3, 0, 0, 0, solid(0.9, 0.3))], hurt: 0.3, cap: 6, life: 9 },
  nuke: { shapes: () => [box(1.3, 2.3, 0, 0, 0, solid(3))], hurt: 2, cap: 60, life: 9 },
  anvil: {
    shapes: () => [box(1.5, 0.5, 0, 0.35, 0, solid(7, 0.02)), box(0.9, 0.6, 0, -0.2, 0, solid(7, 0.02))],
    hurt: 3.4,
    cap: 110,
    life: 9,
  },
  piano: {
    shapes: () => [
      box(3.3, 1.5, 0, 0, 0, solid(3.5, 0.02)),
      box(0.24, 0.8, -1.4, -1.1, 0, solid(2)),
      box(0.24, 0.8, 1.4, -1.1, 0, solid(2)),
    ],
    hurt: 4.4,
    cap: 170,
    life: 7,
  },
  banana: { shapes: () => [box(0.6, 0.16, 0, 0, 0, solid(1, 0.1, 0.4))], hurt: 0.1, cap: 3, life: 30 },
  duck: { shapes: () => [circle(0.36, 0, 0, solid(0.45, 0.88, 0.4))], hurt: 0.5, cap: 10, life: 14 },
  balloon: {
    shapes: () => [circle(0.44, 0, 0, { ...solid(0.14, 0.5, 0.2), mask: 0xffff & ~2 })],
    hurt: 0,
    cap: 0,
    life: 26,
    gravity: -0.4,
    drag: 1.4,
  },
  goat: {
    shapes: () => [box(1.7, 1, 0, 0, 0, solid(4.5, 0.1, 0.05)), box(0.5, 0.6, 0.95, 0.6, 0, solid(2))],
    hurt: 2.1,
    cap: 60,
    life: 6,
  },
  cookie: { shapes: () => [circle(0.28, 0, 0, solid(0.8, 0.2))], hurt: 0, cap: 0, life: 14 },
  key: { shapes: () => [box(0.5, 0.14, 0, 0, 0, solid(1, 0.35))], hurt: 0.3, cap: 4, life: 3.4 },
  plank: { shapes: () => [box(1.3, 0.22, 0, 0, 0, solid(1, 0.2))], hurt: 0.5, cap: 8, life: 4 },
}
const small: Kind[] = [
  'tomato',
  'bowling',
  'pie',
  'bricks',
  'tennis',
  'bomb',
  'duck',
  'cactus',
  'cookie',
  'banana',
  'key',
  'plank',
  'crackers',
]
const scary: Kind[] = ['bomb', 'mine', 'nuke', 'rocket', 'goat', 'trap', 'crackers', 'spinner', 'bees']
const round = (n: number, k = 100) => Math.round(n * k) / k
const ids = <T extends { id: string; cost: number }>(list: T[], v: unknown) =>
  list.filter((q) => q.cost === 0 || (Array.isArray(v) && v.includes(q.id))).map((q) => q.id)

// Older or damaged saves fall back to a fresh box. Unknown ids are dropped.
export function readSave(d: unknown): Saved {
  const s = (d && typeof d === 'object' && (d as Saved).version === 1 ? d : {}) as Partial<Saved>,
    wear = ids(wardrobe, s.wear),
    look = { ...plain }
  for (const slot of Object.keys(plain) as Wear[]) {
    const v = s.look?.[slot]
    if (typeof v === 'string' && wardrobe.some((w) => w.slot === slot && w.id === v) && wear.includes(v))
      look[slot] = v
  }
  const spots = ids(places, s.places)
  return {
    version: 1,
    coins: Math.floor(num(s.coins, 0, 1e7)),
    tools: ids(tools, s.tools),
    places: spots,
    wear,
    look,
    place: spots.includes(s.place as string) ? s.place! : 'toys',
    repairs: Math.floor(num(s.repairs, 0, 1e6)),
  }
}
export type Mode = 'play' | 'match' | 'norbert'

export class Sim {
  time = 0
  beat = 0 // real seconds, also during slow motion
  world = new Physics(0, -22, 4)
  doll: Doll
  hands = new Map<string, Hand>()
  props: Prop[] = []
  box: Saved
  mode: Mode
  // Match flow. The playroom is always 'on'.
  phase: 'count' | 'on' | 'end' = 'on'
  clock = 0
  turns: string[] = []
  turn = 0
  over = false
  dirty = false
  pilot?: string
  hp = rules.stuffing
  combo = 0
  chain = 0
  flip = 0
  slow = 0
  squash = 1
  mood: PoseName = 'idle'
  private stats = {
    burn: 0,
    wet: 0,
    shock: 0,
    cold: 0,
    frozen: 0,
    soot: 0,
    pie: 0,
    flat: 0,
    tickle: 0,
    hurt: 0,
    happy: 0,
    dizzy: 0,
    angry: 0,
  }
  private limp = 0
  private apart = 0 // counts down while he lies in pieces, then `mend` sews him up
  private mend = 0
  private mendAt: V = { x: 0, y: 0 }
  private sizeLeft = 0
  private serial = 0
  private nextHand = 0
  private brain = { want: 0, until: 0, pose: 'idle' as PoseName, revenge: 0, calm: 0 }
  private last = { by: '', kind: '', t: -9, who: '' }
  private spoke = -9
  private held?: { prop: Prop; joint: Joint; arm: number; t: number; aim?: V }
  private walls: Body[] = []
  private ice: number[] = []
  private asleep = false

  constructor(
    private seed: number,
    readonly options: Record<string, unknown>,
    saved: unknown,
    private emit: (e: unknown, to?: string) => void,
  ) {
    this.box = readSave(saved)
    this.mode = options.mode === 'match' || options.mode === 'norbert' ? options.mode : 'play'
    this.world.loud = 0.15
    const edge = (w: number, h: number, x: number, y: number) =>
      this.walls.push(this.world.solid([box(w, h, 0, 0, 0, { friction: 0.7, bounce: 0.05 })], x, y))
    edge(40, 4, 0, -2)
    edge(40, 4, 0, room.h + 2)
    edge(4, 40, -room.w - 2, 0)
    edge(4, 40, room.w + 2, 0)
    this.doll = new Doll(this.world, 0, 0)
    this.furnish()
    if (this.mode !== 'play') {
      this.phase = 'count'
      this.clock = 4
    }
  }
  random() {
    return (this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0) / 4294967296
  }
  get free() {
    return this.mode !== 'play' || this.options.toys === 'all'
  }
  get place() {
    return places.find((p) => p.id === this.box.place)!
  }
  get up() {
    return this.flip > 0 ? -1 : 1
  }
  // Norbert cannot defend himself.
  get helpless() {
    return this.limp > 0 || this.apart > 0 || this.mend > 0 || this.stats.frozen > 0 || this.stats.flat > 0
  }
  private furnish() {
    const p = this.place
    for (const b of this.walls)
      for (const s of b.shapes) Object.assign(s, { friction: p.friction, bounce: p.bounce })
  }

  // --- players ---------------------------------------------------------------------------------
  join(id: string) {
    if (this.hands.has(id)) return
    const used = [...this.hands.values()].map((h) => h.i),
      i = [0, 1, 2, 3, 4, 5, 6, 7].find((n) => !used.includes(n)) ?? this.nextHand++ % 8
    const body = this.world.add(
      new Body('kinematic', [circle(0.05, 0, 0, { mask: 0, group: 0, sensor: true })]).set(0, 6),
    )
    this.hands.set(id, {
      id,
      i,
      x: i % 2 ? -4 : 4,
      y: 5,
      vx: 0,
      vy: 0,
      body,
      down: false,
      since: 0,
      tool: 'hand',
      side: i % 2 ? -1 : 1,
      ready: 0,
      stun: 0,
      score: 0,
      parts: 0,
      bonks: 0,
      grab: -1,
      len: 0,
      dot: { d: 0, x: 0, y: 0, kind: '', t: 0, part: 0 },
    })
    if (this.mode === 'norbert') {
      if (!this.turns.includes(id)) this.turns.push(id)
      if (this.turn === 0 && this.phase === 'count') this.pilot = this.turns[0]
    }
    if (this.hands.size === 1) this.say('hello', 0, true)
  }
  leave(id: string) {
    const h = this.hands.get(id)
    if (!h) return
    this.release(h, false)
    this.world.remove(h.body)
    this.hands.delete(id)
    if (this.pilot === id) {
      this.pilot = undefined
      this.drop()
      if (this.mode === 'norbert' && this.phase === 'on') this.clock = Math.min(this.clock, 0.5)
    }
  }
  score(id: string) {
    return this.hands.get(id)?.score ?? 0
  }

  // --- actions ---------------------------------------------------------------------------------
  action(id: string, a: { type: string; key: string; id: string; n: number; x: number; z: number }) {
    const h = this.hands.get(id)
    if (!h) return
    if (a.type === 'hand') {
      h.x = clamp(a.x, -room.w, room.w)
      h.y = clamp(a.z, 0, room.h)
      if (!!a.n !== h.down) this.press(h, !!a.n)
    } else if (a.type === 'tool') {
      const t = toolOf(a.id)
      if (!t || (!this.free && !this.box.tools.includes(t.id)) || t.id === h.tool) return
      this.release(h, true)
      h.tool = t.id
    } else if (a.type === 'side') h.side *= -1
    else if (a.type === 'buy') this.buy(h, a.key, a.id)
    else if (a.type === 'wear') this.dress(a.key, a.id)
    else if (a.type === 'place') {
      if (!places.some((p) => p.id === a.id) || a.id === this.box.place) return
      if (!this.box.places.includes(a.id) && this.mode === 'play' && this.options.toys !== 'all') return
      this.box.place = a.id
      this.furnish()
      this.dirty = true
      this.emit({ type: 'place', id: a.id, by: id })
    } else if (a.type === 'pilot' && this.mode === 'play') {
      if (this.pilot === id) {
        this.pilot = undefined
        this.drop()
      } else if (!this.pilot) {
        this.release(h, true)
        this.pilot = id
        this.emit({ type: 'pilot', by: id })
      }
    } else if (a.type === 'taunt' && this.pilot === id && !this.helpless && this.time > h.ready) {
      h.ready = this.time + 1.6
      this.brain.pose = 'dance'
      this.brain.until = this.time + 1.4
      this.say('revenge', undefined, true)
    } else if (a.type === 'tidy' && this.mode === 'play') {
      for (const p of [...this.props]) if (!p.held) this.discard(p)
      this.emit({ type: 'tidy' })
    }
  }
  private buy(h: Hand, kind: string, id: string) {
    if (this.mode !== 'play') return
    const shop =
      kind === 'tool'
        ? ([tools, this.box.tools] as const)
        : kind === 'place'
          ? ([places, this.box.places] as const)
          : kind === 'wear'
            ? ([wardrobe, this.box.wear] as const)
            : undefined
    const item = shop?.[0].find((q) => q.id === id)
    if (!shop || !item || shop[1].includes(id) || this.box.coins < item.cost) return
    this.box.coins -= item.cost
    shop[1].push(id)
    this.dirty = true
    this.emit({ type: 'bought', by: h.id, kind, id })
  }
  private dress(slot: string, id: string) {
    if (!Object.hasOwn(plain, slot)) return
    const s = slot as Wear
    if (id === '' ? s === 'skin' : !wardrobe.some((w) => w.slot === s && w.id === id)) return
    if (id && !this.free && !this.box.wear.includes(id)) return
    this.box.look[s] = id
    this.dirty = true
    this.emit({ type: 'dress', slot: s, id })
  }

  private press(h: Hand, down: boolean) {
    if (this.phase === 'end') down = false
    if (!down) {
      if (h.down) this.release(h, true)
      h.down = false
      return
    }
    h.down = true
    h.since = this.time
    if (h.stun > 0 || this.phase !== 'on') return
    if (this.pilot === h.id) return void this.reach(h)
    const t = toolOf(h.tool)!
    if (t.use === 'hand') this.grab(h)
    else if (this.time >= h.ready) {
      if (t.use === 'hold') {
        h.ready = this.time + t.cool
        this.hold(h, t.id as Kind)
      } else if (t.use === 'place') {
        if (this.put(h, t.id)) h.ready = this.time + t.cool
      }
    }
    if (!this.pilot && this.asleep && t.use !== 'hand') this.wake()
  }
  private grab(h: Hand) {
    const near = this.doll.nearest(h.x, h.y)
    let best: { body: Body; d: number; prop?: Prop } | undefined =
      near.d < 0.55 ? { body: near.body, d: near.d } : undefined
    for (const p of this.props) {
      if (!p.body?.im || p.held || p.kind === 'goat' || p.on !== undefined) continue
      const d = Math.hypot(p.body.x - h.x, p.body.y - h.y) - Math.max(0.3, (p.body.maxx - p.body.minx) / 2)
      if (d < 0.35 && (!best || d < best.d - 0.1)) best = { body: p.body, d, prop: p }
    }
    if (!best) return
    const { body, prop } = best
    // Aim for the surface when the cursor is slightly off.
    const k = best.d > 0 ? 0.6 : 0
    const x = h.x + (body.x - h.x) * k,
      y = h.y + (body.y - h.y) * k
    h.body.set(h.x, h.y)
    h.joint = this.world.joint(h.body, body, h.x, h.y, { hertz: prop ? 8 : 6.5, damping: 1 }, x, y)
    h.grab = prop ? 100 + prop.id : near.part
    if (prop) {
      prop.held = h.id
      prop.by = h.id
      if (this.held?.prop === prop) this.drop()
    } else {
      this.touch(h.id, 'hand')
      this.emit({ type: 'grab', by: h.id, x: round(h.x), y: round(h.y) })
      this.stats.angry += 0.4
      if (this.random() < 0.3) this.say('up')
      this.wake()
    }
  }
  private hold(h: Hand, kind: Kind) {
    const x = clamp(h.x + h.side * 1.5, -room.w + 1, room.w - 1),
      y = clamp(h.y + 1, 1, room.h - 1)
    const p = this.spawn(kind, x, y, h.id, kind === 'salmon' || kind === 'hammer' ? 0.2 * h.side : 0),
      club = kind === 'salmon' || kind === 'hammer'
    if (!p?.body) return
    h.body.set(h.x + h.side * 1.5, h.y + 1)
    // Clubs turn around the handle. The fish bends more.
    const grip = club ? p.body.point(kind === 'hammer' ? -1.1 : -0.66, 0) : { x: p.body.x, y: p.body.y }
    h.joint = this.world.joint(
      h.body,
      p.body,
      h.body.x,
      h.body.y,
      {
        hertz: club ? 11 : 9,
        damping: 1,
        ...(club ? { spring: { angle: 0, hertz: kind === 'salmon' ? 2.6 : 4.5, damping: 0.5 } } : {}),
      },
      grip.x,
      grip.y,
    )
    if (club) h.joint.angle = 0
    h.grab = 100 + p.id
    p.held = h.id
    if (kind === 'bomb') p.fuse = 2.1
    if (kind === 'crackers') p.fuse = 0.7
  }
  // Lets go of whatever the hand holds. A quick click lobs it at the cursor.
  private release(h: Hand, toss: boolean) {
    const g = h.grab
    if (h.joint) this.world.unjoin(h.joint)
    h.joint = undefined
    h.grab = -1
    if (this.pilot === h.id) this.fling(h)
    if (g < 100) return
    const p = this.props.find((q) => q.id === g - 100)
    if (!p?.body) return
    p.held = undefined
    p.born = this.time
    const b = p.body,
      dx = h.x - b.x,
      dy = h.y - b.y,
      d = Math.hypot(dx, dy)
    if (toss && this.time - h.since < 0.2 && toolOf(h.tool)?.use === 'hold') {
      const v = p.kind === 'bowling' ? 15 : 19
      if (d > 0.3) {
        b.vx = (dx / d) * v
        b.vy = (dy / d) * v + d * 0.5
      }
      b.w = -h.side * 5
    } else {
      b.vx *= 1.12
      b.vy *= 1.12
    }
  }

  // --- objects ---------------------------------------------------------------------------------
  spawn(kind: Kind, x: number, y: number, by: string, a = 0): Prop {
    const m = builds[kind]
    const p: Prop = {
      id: ++this.serial,
      kind,
      x,
      y,
      a,
      by,
      born: this.time,
      life: m?.life ?? 9,
      n: 0,
      quiet: 0,
    }
    if (m) {
      const b = (p.body = this.world.dynamic(m.shapes(), x, y, a, kind === 'goat'))
      b.data = { p }
      if (m.gravity !== undefined) b.gravity = m.gravity
      if (m.drag) b.drag = m.drag
    }
    this.props.push(p)
    const loose = this.props.filter((q) => !q.held && q.body && q.kind !== 'goat')
    if (loose.length > rules.props) this.discard(loose[0], true)
    return p
  }
  private discard(p: Prop, puff = false) {
    if (!this.props.includes(p)) return
    this.props = this.props.filter((q) => q !== p)
    if (p.held) {
      const h = this.hands.get(p.held)
      if (h && h.grab === 100 + p.id) {
        h.joint = undefined
        h.grab = -1
      }
    }
    if (this.held?.prop === p) this.held = undefined
    if (p.body) this.world.remove(p.body)
    if (puff) this.emit({ type: 'puff', x: round(p.x), y: round(p.y) })
  }
  // One-click toys. Returns false when nothing happened, so the cooldown does not start.
  private put(h: Hand, id: string): boolean {
    const { x, y } = h,
      near = this.doll.nearest(x, y),
      fx = (kind: string, o: object = {}) =>
        this.emit({ type: 'use', kind, by: h.id, x: round(x), y: round(y), ...o })
    switch (id) {
      case 'glove': {
        fx('glove', { side: h.side, hit: near.d < 0.9 })
        if (near.d < 0.9) {
          const k = 15
          near.body.impulse(-h.side * k * near.body.mass * 1.6, k * 0.45 * near.body.mass)
          this.doll.chest.vx -= h.side * 9
          this.doll.chest.vy += 4
          this.hurt(17, h.id, 'glove', x, y, near.part)
          this.limp = Math.max(this.limp, 0.55)
        }
        this.world.near(x, y, 0.5, (b) => {
          if (this.doll.has(b) || !b.im) return
          b.vx = -h.side * 17
          b.vy += 5
          const p = (b.data as { p?: Prop })?.p
          if (p) p.by = h.id
        })
        return true
      }
      case 'sticky': {
        const mine = this.props.filter((p) => p.kind === 'sticky' && p.by === h.id)
        if (near.d < 0.7 && mine.length < 8) {
          const p = this.spawn('sticky', x, y, h.id)
          const at = near.body.local(
            near.body.x + (x - near.body.x) * 0.8,
            near.body.y + (y - near.body.y) * 0.8,
          )
          p.on = near.part
          p.at = at
          p.life = 40
          fx('stick')
          this.say('scared')
          return true
        }
        if (!mine.length) return false
        mine.forEach((p, i) => (p.fuse = 0.05 + i * 0.13))
        fx('trigger')
        return true
      }
      case 'mine':
      case 'pad':
      case 'trap': {
        const mine = this.props.filter((p) => p.kind === id)
        if (mine.length >= 6) this.discard(mine[0], true)
        const p = this.spawn(id, clamp(x, -room.w + 1, room.w - 1), 0, h.id)
        p.life = id === 'mine' ? 60 : 30
        p.quiet = this.time + 0.5
        fx('set')
        return true
      }
      case 'nuke': {
        if (this.props.some((p) => p.kind === 'nuke')) return false
        const p = this.spawn('nuke', clamp(x, 2 - room.w, room.w - 2), room.h - 1.3, h.id)
        p.body!.gravity = 0.12
        fx('siren')
        this.say('scared', undefined, true)
        return true
      }
      case 'cloud':
      case 'bees':
      case 'hole': {
        if (this.props.some((p) => p.kind === id)) return false
        const p = this.spawn(id, x, y, h.id)
        p.life = id === 'hole' ? 4.6 : 8.5
        fx(id)
        if (id === 'bees') this.say('bees', undefined, true)
        return true
      }
      case 'anvil':
      case 'piano': {
        const p = this.spawn(id, clamp(x, -room.w + 1.8, room.w - 1.8), room.h - 1.6, h.id)
        p.body!.vy = -7
        fx('drop')
        return true
      }
      case 'spinner':
      case 'press': {
        if (this.props.some((p) => p.kind === id)) return false
        const spin = id === 'spinner'
        const p = this.spawn(
          id,
          clamp(x, -room.w + 2, room.w - 2),
          spin ? clamp(y, 2, room.h - 2) : room.h + 0.4,
          h.id,
        )
        p.body = spin
          ? this.world.kinematic([box(3.6, 0.42, 0, 0, 0, solid(1, 0.3))], p.x, p.y)
          : this.world.kinematic([box(3.4, 1.4, 0, 0, 0, { ...solid(1), group: 8, mask: 1 })], p.x, p.y)
        p.body.data = { p }
        p.life = spin ? 8 : 6
        if (spin) p.body.w = -h.side * 9
        fx(id)
        return true
      }
      case 'goat': {
        if (this.props.filter((p) => p.kind === 'goat').length > 2) return false
        const p = this.spawn('goat', h.side * (room.w - 1.1), 1, h.id)
        // The body is drawn facing right.
        if (h.side > 0) {
          this.world.remove(p.body!)
          p.body = this.world.dynamic(
            [box(1.7, 1, 0, 0, 0, solid(4.5, 0.1, 0.05)), box(0.5, 0.6, -0.95, 0.6, 0, solid(2))],
            p.x,
            1,
            0,
            true,
          )
          p.body.data = { p }
        }
        p.n = -h.side
        fx('goat')
        this.say('goat')
        return true
      }
      case 'balloon': {
        let body: Body | undefined = near.d < 0.9 ? near.body : undefined
        if (!body)
          for (const p of this.props)
            if (p.body?.im && p.kind !== 'balloon' && Math.hypot(p.body.x - x, p.body.y - y) < 0.8)
              body = p.body
        if (!body || this.props.filter((p) => p.kind === 'balloon').length >= 12) return false
        const p = this.spawn(
          'balloon',
          clamp(x + (this.random() - 0.5) * 0.8, -room.w + 0.6, room.w - 0.6),
          Math.min(room.h - 0.6, y + 0.9),
          h.id,
        )
        p.rope = this.world.joint(
          body,
          p.body!,
          x + (body.x - x) * 0.5,
          y + (body.y - y) * 0.5,
          { rope: true, distance: 1.2 + this.random() * 0.8 },
          p.x,
          p.y - 0.44,
        )
        p.n = Math.floor(this.random() * 5)
        fx('balloon')
        this.touch(h.id, 'balloon')
        this.hurt(0, h.id, 'balloon', x, y, near.part)
        return true
      }
      case 'flip':
        this.flip = this.flip > 0 ? 0 : 5
        fx('flip')
        this.touch(h.id, 'flip')
        for (const b of this.world.bodies) if (b.im) b.wake()
        return true
      case 'slow':
        this.slow = this.slow > 0 ? 0 : 5
        fx('slow')
        return true
      case 'size': {
        if (near.d > 0.9 || this.apart > 0 || this.mend > 0) return false
        this.resize(this.doll.scale === 1 ? 1.55 : this.doll.scale > 1 ? 0.55 : 1)
        fx('size')
        if (this.doll.scale !== 1) this.say('big2', this.doll.scale > 1 ? 0 : 1, true)
        return true
      }
      case 'bandage': {
        if (near.d > 0.9 || this.apart > 0 || this.mend > 0) return false
        const need = this.hp < rules.stuffing
        this.hp = Math.min(rules.stuffing, this.hp + 45)
        Object.assign(this.stats, {
          soot: Math.max(0, this.stats.soot - 0.34),
          pie: 0,
          burn: 0,
          happy: 2.5,
          angry: 0,
        })
        fx('sew', { part: near.part })
        for (const p of this.props) if (p.on !== undefined && p.kind !== 'sticky') p.life = 0
        if (need) this.earn(h, 5, x, y, 'care')
        this.say('love')
        return true
      }
    }
    return false
  }
  resize(scale: number) {
    const held: [Hand, number][] = []
    for (const h of this.hands.values())
      if (h.grab >= 0 && h.grab < 100) {
        held.push([h, h.grab])
        h.joint = undefined
      }
    const ropes = this.props
      .filter((p) => p.rope && this.doll.has(p.rope.a))
      .map((p) => ({ p, i: this.doll.bodies.indexOf(p.rope!.a) }))
    const stuck = this.props.filter((p) => p.joint && p.on !== undefined)
    if (this.held) this.drop()
    this.doll.resize(scale)
    this.sizeLeft = scale === 1 ? 0 : 14
    for (const [h, i] of held) {
      const b = this.doll.bodies[i]
      h.joint = this.world.joint(h.body, b, h.body.x, h.body.y, { hertz: 6.5, damping: 1 }, b.x, b.y)
    }
    for (const { p, i } of ropes) {
      const b = this.doll.bodies[i]
      p.rope = this.world.joint(
        b,
        p.body!,
        b.x,
        b.y,
        { rope: true, distance: 1.5 },
        p.body!.x,
        p.body!.y - 0.44,
      )
    }
    for (const p of stuck) this.stick(p, p.on!)
    this.emit({ type: 'size', s: scale })
  }
  private stick(p: Prop, part: number) {
    const b = this.doll.bodies[part]
    p.on = part
    p.body!.gravity = 0.15
    p.joint = this.world.joint(b, p.body!, p.body!.x, p.body!.y, { weld: true })
  }

  // --- damage and money ------------------------------------------------------------------------
  private touch(by: string, kind: string) {
    if (!by) return
    this.last.who = by
    this.last.kind = kind
    this.last.t = this.time
    this.brain.calm = this.time
  }
  private wake() {
    this.brain.calm = this.time
    this.asleep = false
  }
  earn(h: Hand | undefined, coins: number, x: number, y: number, kind: string) {
    if (!h || coins <= 0) return
    h.score += coins
    if (this.box.coins < 1e7) this.box.coins += coins
    this.dirty = true
    if (kind) this.emit({ type: 'coin', by: h.id, x: round(x), y: round(y), c: coins, kind })
  }
  // Every source of harm ends here. `slow` marks fire, bees and other steady harm.
  hurt(d: number, by: string, kind: string, x: number, y: number, part = 1, steady = false) {
    if (this.phase !== 'on' || this.mend > 0) return
    const h = this.hands.get(by),
      st = this.stats
    this.touch(by, kind)
    this.wake()
    if (this.apart > 0) d *= 0.3
    if (st.frozen > 0 && !steady && d > 9) {
      d = d * 2 + 30
      st.frozen = st.cold = 0
      this.limp = Math.max(this.limp, 1.6)
      this.emit({ type: 'shatter', x: round(this.doll.chest.x), y: round(this.doll.chest.y) })
    }
    if (steady && h) {
      // Steady harm is paid out a few times per second.
      const q = h.dot
      if (q.kind !== kind) this.payout(h)
      Object.assign(q, { d: q.d + d, x, y, kind, part })
    } else if (d > 0) this.pay(h, d, x, y, kind, part)
    if (!steady) {
      st.hurt = Math.max(st.hurt, clamp(d / 18, 0.35, 1.6))
      st.angry += d / 60
      st.happy = 0
      if (d > 30) {
        this.limp = Math.max(this.limp, clamp(d / 30, 0.8, 3))
        st.dizzy = Math.max(st.dizzy, this.limp + 1)
      } else if (d > 8) this.limp = Math.max(this.limp, 0.3)
      if (d > 45) this.say('big')
      else if (d > 5 && this.random() < 0.35) this.say('hurt')
    }
    if (this.apart > 0) return
    this.hp -= d
    if (this.hp <= 0) this.fallApart(h, x, y)
  }
  private pay(h: Hand | undefined, d: number, x: number, y: number, kind: string, part: number) {
    let c = 0
    if (h) {
      if (this.chain <= 0) this.combo = 0
      const tag = this.last.by && this.last.by !== h.id && this.chain > 0
      this.combo += 1 + (tag ? 1 : 0)
      this.chain = rules.chain
      this.last.by = h.id
      c = Math.max(1, Math.round(d * 0.5 * multiplier(this.combo)))
      h.score += c
      if (this.box.coins < 1e7) this.box.coins += c
      this.dirty = true
    }
    this.emit({ type: 'hit', by: h?.id ?? '', x: round(x), y: round(y), d: Math.round(d), c, kind, part })
  }
  private payout(h: Hand) {
    const q = h.dot
    if (q.d >= 1) this.pay(h, q.d, q.x, q.y, q.kind, q.part)
    q.d = 0
    q.t = this.time
  }
  private fallApart(h: Hand | undefined, x: number, y: number) {
    const d = this.doll
    this.box.repairs++
    const prize = rules.prize + Math.min(30, this.box.repairs) * 10
    if (h) h.parts++
    for (const q of this.hands.values())
      if (q.id !== this.pilot)
        this.earn(q, q === h ? prize : Math.round(prize / 3), d.chest.x, d.chest.y, q === h ? 'apart' : '')
    const pilot = this.pilot && this.mode === 'norbert' && this.hands.get(this.pilot)
    if (pilot) pilot.score = Math.max(0, pilot.score - 80)
    links.forEach((_, i) => d.detach(i, 99))
    d.each((b) => {
      const dx = b.x - d.belly.x,
        dy = b.y - d.belly.y + 0.3,
        l = Math.hypot(dx, dy) || 1
      b.vx += (dx / l) * 6 + (this.random() - 0.5) * 7
      b.vy += Math.abs(dy / l) * 5 + 4 + this.random() * 4
      b.w += (this.random() - 0.5) * 16
    })
    this.drop()
    this.hp = 0
    this.apart = rules.apart
    Object.assign(this.stats, { frozen: 0, cold: 0, burn: 0, flat: 0 })
    this.emit({ type: 'apart', by: h?.id ?? '', x: round(x), y: round(y), c: prize, n: this.box.repairs })
    this.say('apart', undefined, true)
    for (const p of this.props) if (p.on !== undefined) p.life = 0
  }
  say(topic: Topic, index?: number, force = false) {
    if (!force && this.time - this.spoke < 2.6) return
    this.spoke = this.time
    const list = lines[topic]
    this.emit({ type: 'say', k: topic, i: index ?? Math.floor(this.random() * list.length) })
  }
  // Pushes everything away. Speed falls with distance, and heavy things move less.
  boom(x: number, y: number, r: number, push: number, damage: number, by: string, kind: string) {
    let close = Infinity,
      hit: V & { part: number } = { x, y, part: 1 }
    this.world.near(x, y, r, (b, d) => {
      if (!b.im) return
      const dx = b.x - x,
        dy = b.y - y + 0.25,
        l = Math.hypot(dx, dy) || 1,
        i = this.doll.bodies.indexOf(b),
        k = push * (1 - d / r) * (i >= 0 ? 1 : Math.min(1, 1.3 / Math.sqrt(b.mass)))
      b.vx += (dx / l) * k
      b.vy += (dy / l) * k + k * 0.2
      b.w += (this.random() - 0.5) * k * 0.7
      b.wake()
      if (i >= 0 && d < close) {
        close = d
        hit = { x: b.x, y: b.y, part: i }
      }
      const p = (b.data as { p?: Prop })?.p
      if (p) {
        p.by = by
        if (p.kind === 'bomb' || p.kind === 'crackers')
          p.fuse = Math.min(p.fuse ?? 9, 0.15 + this.random() * 0.25)
        if (p.kind === 'balloon') p.life = 0
      }
    })
    for (const p of this.props)
      if ((p.kind === 'sticky' || p.kind === 'mine') && Math.hypot(p.x - x, p.y - y) < r * 0.6)
        p.fuse = Math.min(p.fuse ?? 9, 0.1 + this.random() * 0.15)
    this.emit({ type: 'boom', x: round(x), y: round(y), r, kind })
    if (close < r) {
      const k = 1 - close / r
      this.stats.soot = Math.min(1, this.stats.soot + 0.5 * k)
      this.limp = Math.max(this.limp, 1 + k * 1.4)
      this.hurt(damage * (0.35 + 0.65 * k), by, kind, hit.x, hit.y, hit.part)
      // A close blast can take an arm off.
      if (damage > 40 && k > 0.6 && !this.apart && this.random() < 0.6)
        this.rip([2, 4, 6, 8][Math.floor(this.random() * 4)], by)
    }
  }
  private rip(i: number, by: string) {
    if (!this.doll.detach(i, 5)) return
    const b = this.doll.bodies[links[i][1]]
    b.vx += (this.random() - 0.5) * 8
    b.vy += 4
    this.emit({ type: 'rip', by, x: round(b.x), y: round(b.y), part: links[i][1] })
  }

  // --- simulation ------------------------------------------------------------------------------
  tick(dt: number) {
    if (this.over) return
    this.beat += dt
    this.flow(dt)
    const real = dt
    if (this.slow > 0) {
      this.slow -= real
      dt *= 0.3
    }
    this.time += dt
    this.chain -= dt
    if (this.chain <= 0) this.combo = 0
    this.flip = Math.max(0, this.flip - dt)
    const pull = 22 * this.place.gravity
    this.world.gy = -pull * this.up
    for (const h of this.hands.values()) this.hand(h, dt)
    this.mindDoll(dt, pull)
    this.mindProps(dt)
    if (this.box.place === 'lab')
      for (const c of this.world.contacts.values())
        if (c.a === this.walls[0] || c.b === this.walls[0]) c.belt = c.a === this.walls[0] ? -1.6 : 1.6
    this.world.step(dt)
    this.collide()
    this.tidy()
  }
  private flow(dt: number) {
    if (this.mode === 'play') return
    this.clock -= dt
    if (this.mode === 'match') {
      if (this.clock > 0) return
      if (this.phase === 'count') {
        this.phase = 'on'
        this.clock = Math.max(1, Number(this.options.time) || 3) * 60
        this.emit({ type: 'go' })
      } else if (this.phase === 'on') {
        this.phase = 'end'
        this.clock = 5
        for (const h of this.hands.values()) this.press(h, false)
        this.emit({ type: 'finale' })
      } else this.over = true
      return
    }
    const pilot = this.pilot && this.hands.get(this.pilot)
    if (this.phase === 'on' && pilot && !this.helpless) {
      const before = Math.floor(this.clock + dt),
        now = Math.floor(this.clock)
      if (before !== now) pilot.score += 4
    }
    if (this.clock > 0) return
    if (this.phase === 'count') {
      this.phase = 'on'
      this.clock = rules.turn
      this.emit({ type: 'go' })
      return
    }
    if (this.phase === 'end') {
      this.over = true
      return
    }
    // Everyone gets one turn. Players who left are skipped.
    this.drop()
    for (const h of this.hands.values()) this.press(h, false)
    do this.turn++
    while (this.turn < this.turns.length && !this.hands.has(this.turns[this.turn]))
    for (const p of [...this.props]) this.discard(p)
    this.restore()
    if (this.turn >= this.turns.length || this.hands.size < 2) {
      this.phase = 'end'
      this.clock = 5
      this.pilot = undefined
      this.emit({ type: 'finale' })
    } else {
      this.phase = 'count'
      this.clock = 4
      this.pilot = this.turns[this.turn]
      this.emit({ type: 'pilot', by: this.pilot })
    }
  }
  private restore() {
    this.hp = rules.stuffing
    this.apart = this.mend = this.limp = 0
    Object.assign(this.stats, {
      burn: 0,
      wet: 0,
      shock: 0,
      cold: 0,
      frozen: 0,
      soot: 0,
      pie: 0,
      flat: 0,
      hurt: 0,
      dizzy: 0,
    })
    if (this.doll.scale !== 1) this.resize(1)
    this.doll.place(0, 0)
    links.forEach((_, i) => this.doll.attach(i))
    this.combo = 0
  }
  private hand(h: Hand, dt: number) {
    h.stun = Math.max(0, h.stun - dt)
    if (h.stun > 0 && h.joint) this.release(h, false)
    const b = h.body,
      k = Math.min(1, dt * 24) / dt,
      far = Math.hypot(h.x - b.x, h.y - b.y) * k,
      cap = far > 42 ? 42 / far : 1
    b.vx = (h.x - b.x) * k * cap
    b.vy = (h.y - b.y) * k * cap
    b.w = 0
    h.vx = b.vx
    h.vy = b.vy
    if (this.time - h.dot.t > 0.3) this.payout(h)
    h.len = 0
    if (this.pilot === h.id || h.stun > 0 || this.phase !== 'on') return
    const t = toolOf(h.tool)!
    if (!h.down) return
    if (t.use === 'gun') this.fire(h, t.id, t.cool)
    else if (t.use === 'stream') this.stream(h, t.id, dt)
    // Waving him about is rude too.
    if (h.grab >= 0 && h.grab < 100) {
      this.touch(h.id, 'hand')
      const speed = this.doll.bodies[h.grab].speed
      if (speed > 12) this.hurt((speed - 12) * dt * 0.9, h.id, 'shake', h.x, h.y, h.grab, true)
      this.stats.dizzy = Math.max(this.stats.dizzy, speed > 16 ? 1 : 0)
    }
  }
  perch(h: Hand): V {
    return { x: h.side * (room.w - 0.7), y: 2.3 + (h.i % 4) * 1.5 }
  }
  private fire(h: Hand, id: string, cool: number) {
    const from = this.perch(h),
      dx = h.x - from.x,
      dy = h.y - from.y,
      l = Math.hypot(dx, dy) || 1,
      ux = dx / l,
      uy = dy / l
    if (id === 'hose') {
      const hit = this.aimRay(from, ux, uy, 20)
      h.len = hit ? hit.t * 20 : 20
      if (hit && hit.body.im) {
        const k = dt60 * 62
        hit.body.vx += (ux * k) / Math.max(1, hit.body.mass)
        hit.body.vy += (uy * k) / Math.max(1, hit.body.mass)
        hit.body.wake()
        const i = this.doll.bodies.indexOf(hit.body)
        if (i >= 0) {
          this.doll.chest.vx += ux * k * 0.35
          Object.assign(this.stats, {
            wet: 7,
            burn: 0,
            pie: 0,
            soot: Math.max(0, this.stats.soot - dt60 * 0.5),
          })
          this.hurt(13 * dt60, h.id, 'hose', hit.x, hit.y, i, true)
          if (this.random() < 0.01) this.say('wet')
        }
      }
      for (const p of this.props) if (p.kind === 'bomb' && p.body === hit?.body) p.fuse = undefined
      return
    }
    if (this.time < h.ready) return
    h.ready = this.time + cool
    if (id === 'stapler') {
      const a = Math.atan2(uy, ux) + (this.random() - 0.5) * 0.05,
        cx = Math.cos(a),
        cy = Math.sin(a),
        hit = this.aimRay(from, cx, cy, 24)
      const ex = hit ? hit.x : from.x + cx * 20,
        ey = hit ? hit.y : from.y + cy * 20
      const i = hit ? this.doll.bodies.indexOf(hit.body) : -1
      this.emit({ type: 'staple', by: h.id, x: round(ex), y: round(ey), part: i })
      if (!hit) return
      const p = (hit.body.data as { p?: Prop })?.p
      if (p?.kind === 'balloon') {
        p.life = 0
        return
      }
      if (hit.body.im) hit.body.impulse(cx * 1.3, cy * 1.3, hit.x, hit.y)
      if (i >= 0) this.hurt(4.2, h.id, 'stapler', hit.x, hit.y, i)
      return
    }
    const v = id === 'tennis' ? 27 : id === 'plunger' ? 25 : 9,
      a = Math.atan2(uy, ux) + (id === 'tennis' ? (this.random() - 0.5) * 0.06 : 0)
    const p = this.spawn(id as Kind, from.x + Math.cos(a) * 0.8, from.y + Math.sin(a) * 0.8, h.id, a)
    p.body!.vx = Math.cos(a) * v
    p.body!.vy = Math.sin(a) * v + (id === 'rocket' ? 0 : l * 0.35)
    this.emit({ type: 'shot', by: h.id, kind: id })
    if (id === 'rocket') this.say('scared')
  }
  private aimRay(from: V, ux: number, uy: number, far: number) {
    return this.world.ray(from.x, from.y, ux * far, uy * far)
  }
  private stream(h: Hand, id: string, dt: number) {
    const near = this.doll.nearest(h.x, h.y),
      st = this.stats,
      b = near.body
    h.len = near.d
    if (id === 'fire') {
      if (near.d < 2) {
        st.burn = Math.max(st.burn, 2.5)
        if (this.random() < dt * 1.2) this.say('fire')
        st.soot = Math.min(1, st.soot + dt * 0.35)
        st.cold = Math.max(0, st.cold - dt * 2)
        if (st.frozen > 0) st.frozen -= dt * 4
        this.hurt((st.wet > 0 ? 12 : 30) * dt, h.id, 'fire', b.x, b.y, near.part, true)
        st.wet = Math.max(0, st.wet - dt * 3)
      }
      for (const p of this.props) {
        if (Math.hypot(p.x - h.x, p.y - h.y) > 1.7) continue
        if (p.kind === 'balloon') p.life = 0
        if (p.kind === 'bomb' || p.kind === 'crackers' || p.kind === 'sticky' || p.kind === 'mine')
          p.fuse = Math.min(p.fuse ?? 9, 0.3)
      }
    } else if (id === 'zap') {
      if (near.d < 3.4) {
        st.shock = 0.25
        const k = 46 * dt
        this.doll.each((q) => {
          q.vx += (this.random() - 0.5) * k * 2.2
          q.vy += (this.random() - 0.45) * k * 1.8
          q.w += (this.random() - 0.5) * k * 4
        })
        if (this.random() < dt) this.say('zap')
        this.hurt((st.wet > 0 ? 62 : 30) * dt, h.id, 'zap', b.x, b.y, near.part, true)
      }
    } else if (id === 'freeze') {
      if (near.d < 2.4 && st.frozen <= 0 && !this.apart) {
        st.cold += dt * (st.wet > 0 ? 1.6 : 0.8)
        st.burn = 0
        this.hurt(9 * dt, h.id, 'freeze', b.x, b.y, near.part, true)
        if (this.random() < dt * 0.7) this.say('cold')
        if (st.cold >= 1) {
          st.cold = 0
          st.frozen = 6
          this.ice = links.map((_, i) => this.doll.relative(i))
          this.emit({ type: 'frozen', x: round(b.x), y: round(b.y) })
        }
      }
    } else if (id === 'fan') {
      this.world.near(h.x, h.y, 4.6, (q, d) => {
        if (!q.im) return
        const dx = q.x - h.x,
          dy = q.y - h.y,
          l = Math.hypot(dx, dy) || 1,
          k = (95 * (1 - d / 4.6) * dt) / Math.max(0.6, Math.sqrt(q.mass))
        q.vx += (dx / l) * k
        q.vy += (dy / l) * k
        q.wake()
      })
      if (near.d < 3) {
        this.touch(h.id, 'fan')
        st.burn = st.burn > 0 ? st.burn : 0
        this.hurt(5 * dt, h.id, 'fan', b.x, b.y, near.part, true)
      }
    } else if (id === 'feather') {
      if (near.d < 0.5 && !this.apart && st.frozen <= 0) {
        st.tickle = 0.4
        st.angry = Math.max(0, st.angry - dt)
        this.touch(h.id, 'feather')
        this.wake()
        if (this.random() < dt * 0.6) this.say('tickle')
        h.dot.t = Math.min(h.dot.t, this.time)
        if (this.time >= h.ready) {
          h.ready = this.time + 0.6
          this.earn(h, 2, h.x, h.y, 'tickle')
        }
      }
    }
  }

  // --- Norbert ---------------------------------------------------------------------------------
  private mindDoll(dt: number, pull: number) {
    const d = this.doll,
      st = this.stats
    for (const k of Object.keys(st) as (keyof typeof st)[])
      if (k !== 'soot' && k !== 'cold') st[k] = Math.max(0, st[k] - dt * (k === 'angry' ? 0.08 : 1))
    st.cold = Math.max(0, st.cold - dt * 0.15)
    this.limp = Math.max(0, this.limp - dt)
    if (this.sizeLeft > 0 && (this.sizeLeft -= dt) <= 0) this.resize(1)
    if (st.burn > 0 && this.last.who)
      this.hurt(9 * dt, this.last.who, 'fire', d.chest.x, d.chest.y, P.chest, true)
    if (this.apart > 0) {
      this.apart -= dt
      if (this.apart <= 0) {
        this.mend = rules.mend
        this.mendAt = { x: clamp(d.belly.x, -6, 6), y: this.up > 0 ? 0 : 3 }
        this.emit({ type: 'mend', x: this.mendAt.x, y: 1.5 })
        for (const h of this.hands.values()) if (h.grab >= 0 && h.grab < 100) this.release(h, false)
      }
      return
    }
    if (this.mend > 0) {
      this.mend -= dt
      d.each((b, i) => {
        const to = d.target(i, this.mendAt.x, this.mendAt.y),
          o = b.origin(),
          k = Math.min(18, 1.6 / Math.max(0.05, this.mend)) + 3
        b.vx = (to.x - o.x) * k
        b.vy = (to.y - o.y) * k
        b.w = -Math.atan2(Math.sin(b.a), Math.cos(b.a)) * k
        b.gravity = 0
        for (const s of b.shapes) s.mask = 0
      })
      if (this.mend <= 0) {
        this.mend = 0
        d.each((b) => {
          b.gravity = 1
          b.vx = b.vy = b.w = 0
          for (const s of b.shapes) s.mask = 0xffff & ~(2 | 8)
        })
        d.place(this.mendAt.x, this.mendAt.y)
        links.forEach((_, i) => d.attach(i))
        this.hp = rules.stuffing
        Object.assign(st, { soot: 0, pie: 0, wet: 0, hurt: 0, dizzy: 0, angry: 0, happy: 3 })
        this.emit({ type: 'whole', x: round(this.mendAt.x), y: 1.5 })
        this.say('whole', undefined, true)
      }
      return
    }
    // Lost limbs find their way home.
    links.forEach((l, i) => {
      if (d.joints[i]) {
        const [p, q] = d.joints[i]!.anchors(),
          gap = Math.hypot(p.x - q.x, p.y - q.y)
        const pulled = [...this.hands.values()].filter((h) => h.grab >= 0 && h.grab < 100)
        d.strain[i] =
          gap > 0.34 * d.scale && pulled.length ? d.strain[i] + dt : Math.max(0, d.strain[i] - dt * 2)
        if (d.strain[i] > 0.16 && pulled.length) {
          for (const h of pulled) this.earn(h, 25, h.x, h.y, 'rip')
          this.rip(i, pulled[0].id)
          this.hurt(20, pulled[0].id, 'rip', p.x, p.y, l[1])
        }
        return
      }
      d.free[i] -= dt
      if (d.free[i] > 1.2) return
      const b = d.bodies[l[1]],
        to = d.socket(i),
        gap = Math.hypot(to.x - b.x, to.y - b.y)
      b.vx += ((to.x - b.x) * 9 - b.vx) * Math.min(1, dt * 7)
      b.vy += ((to.y - b.y) * 9 - b.vy) * Math.min(1, dt * 7)
      if (gap < 0.7 * d.scale || d.free[i] < -1.5) {
        d.attach(i)
        this.emit({ type: 'snap', x: round(to.x), y: round(to.y), part: l[1] })
      }
    })
    // Squashed flat, then springs back.
    const press = this.props.find((p) => p.kind === 'press')
    const top = press?.body && Math.abs(press.body.x - d.chest.x) < 2.1 ? press.body.y - 0.7 : Infinity
    const room3 = clamp(top / (3.36 * d.scale), 0.13, 1)
    if (room3 < this.squash) {
      if (this.squash > 0.3 && room3 <= 0.3 && press) {
        st.flat = 2.6
        this.hurt(95, press.by, 'press', d.chest.x, 0.4, P.chest)
        this.emit({ type: 'pancake', x: round(d.chest.x) })
      }
      this.squash = room3
      if (press && room3 < 1) d.each((b) => (b.vx *= 0.6))
    } else if (st.flat > 0) this.squash = Math.min(room3, Math.max(0.16, this.squash))
    else this.squash += (1 - this.squash) * Math.min(1, dt * 7)

    this.behave(dt, pull)
  }
  private behave(dt: number, pull: number) {
    const d = this.doll,
      st = this.stats,
      br = this.brain,
      held = [...this.hands.values()].some((h) => h.grab >= 0 && h.grab < 100),
      t = this.time
    if (st.frozen > 0) {
      d.pose(this.ice, 24, 2)
      if (d.belly.speed < 3) d.stand(dt, pull * this.up, 0)
      this.mood = 'idle'
      return
    }
    const pilot = this.pilot ? this.hands.get(this.pilot) : undefined
    let want = 0,
      name: PoseName = 'idle'
    if (st.shock > 0) {
      d.pose(poses.flail(t * 2.4), 9, 0.6)
      this.mood = 'flail'
      return
    }
    if (pilot && this.phase === 'on') {
      const pad = this.pads(pilot.id)
      want = pad.x * 6.4
      const grounded = d.ground() < 1.9 * d.scale
      if (pad.jump && grounded && !this.helpless && t > this.hop) {
        this.hop = t + 0.45
        for (const b of d.bodies) b.vy += 10.5 * (0.6 + this.place.gravity * 0.4)
        this.emit({ type: 'jump', x: round(d.belly.x), y: round(d.belly.y) })
      }
      name = t < br.until && br.pose === 'dance' ? 'dance' : Math.abs(want) > 1 ? 'walk' : 'idle'
    } else if (this.phase === 'on' || this.mode === 'play') {
      want = this.think(held)
      name = br.pose
      if (Math.abs(want) > 0.3) name = br.pose === 'panic' ? 'panic' : 'walk'
    }
    if (st.burn > 0) name = 'panic'
    if (st.tickle > 0) name = 'tickle'
    const loose = this.limp > 0 || st.flat > 0
    if (this.asleep && !pilot) {
      d.pose(poses.idle(t * 0.4), 0.9, 0.6)
      this.mood = 'idle'
      return
    }
    if (loose) {
      d.pose(poses.idle(t), 0.8, 0.5)
      this.mood = 'idle'
      return
    }
    // Hands lift him, upside-down rooms float him, otherwise he keeps his feet under him.
    const lifted = held && d.ground() > 1.75 * d.scale
    const firm = !lifted && this.up > 0 && d.stand(dt, pull, want, clamp(-want * 0.03, -0.2, 0.2))
    if (!firm) name = pilot ? 'panic' : 'flail'
    const pose = poses[name](t)
    if (pilot && this.phase === 'on' && name !== 'dance') this.point(pose, pilot)
    else if (this.held)
      this.point(pose, { x: d.chest.x + (this.held.arm === P.foreL ? -2 : 2), y: d.chest.y + 2.4 })
    d.pose(pose, name === 'flail' ? 2.2 : name === 'tickle' ? 7 : 5, 0.8)
    this.mood = name
  }
  private hop = 0
  pads: (id: string) => { x: number; jump: boolean } = () => ({ x: 0, jump: false })
  // Aim the arm on the cursor's side, or the one that holds something.
  private point(pose: Pose, to: V) {
    const c = this.doll.chest,
      right = this.held ? this.held.arm === P.foreR : to.x > c.x,
      x0 = c.x + (right ? 0.42 : -0.42) * this.doll.scale,
      y0 = c.y + 0.14
    const a = (right ? Math.atan2(to.y - y0, to.x - x0) : Math.atan2(y0 - to.y, x0 - to.x)) - c.a
    const k = Math.atan2(Math.sin(a), Math.cos(a))
    pose[right ? 4 : 2] = clamp(k, right ? -2.1 : -1.6, right ? 1.6 : 2.1)
    pose[right ? 5 : 3] = 0
  }
  private think(held: boolean) {
    const d = this.doll,
      br = this.brain,
      st = this.stats,
      t = this.time,
      me = d.chest
    let danger: { x: number; d: number } | undefined
    for (const p of this.props)
      if (scary.includes(p.kind) && p.on === undefined) {
        const far = Math.hypot(p.x - me.x, p.y - me.y)
        if (far < 4.2 && (!danger || far < danger.d)) danger = { x: p.x, d: far }
      }
    if (danger) {
      if (t > br.until || br.pose !== 'panic') this.random() < 0.25 && this.say('scared')
      br.pose = 'panic'
      br.until = t + 0.5
      br.want = (me.x >= danger.x ? 1 : -1) * 4.2
      if (Math.abs(me.x) > room.w - 1.3 && Math.sign(br.want) === Math.sign(me.x)) br.want = 0
      if (!br.want) br.pose = 'cower'
      return br.want
    }
    if (this.props.some((p) => p.kind === 'press' && t - p.born < 4)) {
      br.pose = 'cower'
      br.until = t
      return 0
    }
    const quiet = t - br.calm
    if (!held && quiet > 40 && this.mode === 'play') {
      if (!this.asleep) this.say('sleep', 0, true)
      this.asleep = true
      return 0
    }
    // Annoyed enough, he throws things back.
    if (this.held) {
      this.held.t -= 1 / 60
      if (this.held.t <= 0) {
        const to = [...this.hands.values()].filter((h) => h.id !== this.pilot)
        const h = to[Math.floor(this.random() * to.length)]
        if (h) this.toss(h)
        else this.drop()
      }
      return 0
    }
    if (st.angry > 1.1 && t > br.revenge && !held) {
      const p = this.props.find(
        (q) =>
          q.body &&
          !q.held &&
          q.on === undefined &&
          small.includes(q.kind) &&
          Math.abs(q.x - me.x) < 2.2 &&
          q.y < me.y + 1.5 &&
          q.body.speed < 6,
      )
      if (p) {
        br.revenge = t + 9
        this.seize(p)
        return 0
      }
    }
    if (t > br.until) {
      const r = this.random()
      br.until = t + 1.4 + this.random() * 2.4
      br.want = 0
      br.pose = 'idle'
      if (st.happy > 0) br.pose = 'dance'
      else if (r < 0.3) br.want = (this.random() < 0.5 - me.x * 0.06 ? 1 : -1) * 1.9
      else if (r < 0.42) br.pose = 'wave'
      else if (r < 0.5) br.pose = 'proud'
      else if (r < 0.62 && quiet > 5) this.say('idle')
    }
    return br.want
  }
  // Norbert picks something up. Used by his own temper and by a player in his body.
  private seize(p: Prop) {
    const d = this.doll,
      arm = p.x < d.chest.x ? P.foreL : P.foreR,
      b = d.bodies[arm],
      tip = b.point(b.shapes[1].x, b.shapes[1].y)
    if (d.free[arm === P.foreL ? 2 : 4] > 0 || d.free[arm === P.foreL ? 3 : 5] > 0) return
    for (const h of this.hands.values()) if (h.grab === 100 + p.id) this.release(h, false)
    p.body!.set(tip.x, tip.y)
    const joint = this.world.joint(b, p.body!, tip.x, tip.y, { hertz: 20, damping: 1 })
    this.held = { prop: p, joint, arm, t: 0.8 }
    p.held = undefined
    p.born = this.time
  }
  private drop() {
    if (!this.held) return
    this.world.unjoin(this.held.joint)
    this.held = undefined
  }
  private toss(to: V, speed = 21) {
    const p = this.held?.prop
    if (!p?.body) return
    this.drop()
    const dx = to.x - p.body.x,
      dy = to.y - p.body.y,
      l = Math.hypot(dx, dy) || 1
    p.body.vx = (dx / l) * speed
    p.body.vy = (dy / l) * speed + l * 0.3
    p.thrown = true
    p.quiet = this.time + 0.25
    p.by = ''
    this.emit({ type: 'revenge', x: round(p.body.x), y: round(p.body.y) })
    if (!this.pilot) this.say('revenge')
  }
  private reach(h: Hand) {
    if (this.helpless || this.held) return
    const d = this.doll
    let best: Prop | undefined,
      far = 2.1 * d.scale
    for (const p of this.props) {
      if (!p.body?.im || p.on !== undefined || !small.includes(p.kind)) continue
      const gap = Math.min(
        Math.hypot(p.x - d.chest.x, p.y - d.chest.y),
        Math.hypot(p.x - d.belly.x, p.y - 0.4),
      )
      if (gap < far) {
        far = gap
        best = p
      }
    }
    // Empty pockets are never quite empty.
    if (!best && this.time > h.ready) {
      h.ready = this.time + 0.9
      best = this.spawn(this.random() < 0.3 ? 'duck' : 'tomato', d.chest.x, d.chest.y + 1, '')
    }
    if (best) this.seize(best)
  }
  private fling(h: Hand) {
    if (this.held) this.toss(h, 24)
  }

  // --- toys at work ----------------------------------------------------------------------------
  private mindProps(dt: number) {
    const d = this.doll,
      t = this.time
    for (const p of [...this.props]) {
      if (p.body) {
        p.x = p.body.x
        p.y = p.body.y
        p.a = p.body.a
      } else if (p.on !== undefined && p.at) {
        const b = d.bodies[p.on],
          q = b.point(p.at.x, p.at.y)
        Object.assign(p, { x: q.x, y: q.y, a: b.a })
      }
      if (p.fuse !== undefined && (p.fuse -= dt) <= 0) {
        if (p.kind === 'crackers') {
          // Twelve little bangs.
          p.fuse = 0.09 + this.random() * 0.1
          p.n++
          this.emit({ type: 'pop', x: round(p.x), y: round(p.y) })
          p.body!.vx += (this.random() - 0.5) * 9
          p.body!.vy += 3 + this.random() * 4
          const near = d.nearest(p.x, p.y)
          if (near.d < 1.7) {
            near.body.vx += Math.sign(near.body.x - p.x) * 4
            near.body.vy += 3.4
            this.hurt(7, p.by, 'crackers', near.body.x, near.body.y, near.part)
          }
          if (p.n >= 13) this.discard(p)
          continue
        }
        const [r, push, dmg] =
          p.kind === 'bomb' ? [4.6, 17, 78] : p.kind === 'mine' ? [3.4, 19, 66] : [2.8, 11, 44]
        this.discard(p)
        this.boom(p.x, p.y + (p.kind === 'mine' ? 0.1 : 0), r, push, dmg, p.by, p.kind)
        continue
      }
      if (t - p.born > p.life && !p.held) {
        this.expire(p)
        continue
      }
      switch (p.kind) {
        case 'mine':
          if (
            t > p.quiet &&
            p.fuse === undefined &&
            this.world.bodies.some(
              (b) =>
                b.im &&
                b.miny < 0.3 &&
                Math.abs(b.x - p.x) < 0.75 &&
                b.speed > 0.2 &&
                (b.data as { p?: Prop })?.p?.kind !== 'balloon',
            )
          ) {
            p.fuse = 0.22
            this.emit({ type: 'use', kind: 'click', by: p.by, x: round(p.x), y: 0 })
          }
          break
        case 'pad':
          p.n = Math.max(0, p.n - dt * 3)
          if (t > p.quiet && this.up > 0) {
            const on = this.world.bodies.filter(
              (b) => b.im && b.miny < 0.45 && Math.abs(b.x - p.x) < 1 && b.vy < 2,
            )
            if (!on.length) break
            p.quiet = t + 0.55
            p.n = 1
            const he = on.some((b) => d.has(b)),
              kick = (b: Body) => {
                b.vy = 17.5
                b.vx += (this.random() - 0.5) * 7
                b.wake()
              }
            on.forEach((b) => !d.has(b) && kick(b))
            if (he) {
              d.each(kick)
              this.limp = Math.max(this.limp, 0.9)
              this.hurt(12, p.by, 'pad', d.belly.x, 1, P.belly)
              this.say('up')
            }
            this.emit({ type: 'use', kind: 'spring', by: p.by, x: round(p.x), y: 0.3 })
          }
          break
        case 'trap':
          if (p.n > 0) {
            p.n -= dt
            if (p.n <= 0) this.discard(p, true)
          } else if (t > p.quiet) {
            const near = d.bodies.findIndex((b) => b.miny < 0.55 && Math.abs(b.x - p.x) < 1.2)
            if (near < 0) break
            p.n = 1.6
            const b = d.bodies[near]
            b.vy += 12
            b.vx += (this.random() - 0.5) * 14
            b.w += 20
            this.limp = Math.max(this.limp, 1.6)
            this.hurt(58, p.by, 'trap', b.x, b.y, near)
            this.emit({ type: 'use', kind: 'trap', by: p.by, x: round(p.x), y: 0.3 })
          }
          break
        case 'rocket': {
          const h = this.hands.get(p.by),
            b = p.body!
          const a = h ? Math.atan2(h.y - b.y, h.x - b.x) : b.a,
            turn = Math.atan2(Math.sin(a - b.a), Math.cos(a - b.a)),
            close = h && Math.hypot(h.x - b.x, h.y - b.y) < 1
          b.w = close ? 0 : clamp(turn * 9, -7, 7)
          const v = Math.min(19, 9 + (t - p.born) * 16)
          b.vx = Math.cos(b.a) * v
          b.vy = Math.sin(b.a) * v
          break
        }
        case 'nuke':
          p.n = 1
          break
        case 'cloud': {
          p.x += (clamp(d.head.x, -7.5, 7.5) - p.x) * Math.min(1, dt * 2.4)
          p.y += (clamp(d.head.y + 2.9, 3, room.h - 1) - p.y) * Math.min(1, dt * 2.4)
          this.stats.wet = Math.max(this.stats.wet, Math.abs(p.x - d.chest.x) < 1.6 ? 3 : 0)
          if (t > p.quiet && t - p.born > 0.9) {
            p.quiet = t + 1.15
            const hit = Math.abs(p.x - d.head.x) < 1.9
            this.emit({
              type: 'bolt',
              x: round(p.x),
              y: round(p.y - 0.4),
              tx: round(hit ? d.head.x : p.x),
              ty: round(hit ? d.head.y + 0.4 : 0),
            })
            if (hit) {
              this.stats.shock = 0.4
              d.head.vy -= 5
              this.hurt(26, p.by, 'cloud', d.head.x, d.head.y, 0)
            }
          }
          break
        }
        case 'bees': {
          const to = d.head,
            dx = to.x - p.x,
            dy = to.y - p.y,
            l = Math.hypot(dx, dy) || 1,
            v = Math.min(6.4, l * 5)
          p.x += (dx / l) * v * dt
          p.y += (dy / l) * v * dt
          if (l < 1.2) {
            this.hurt(17 * dt, p.by, 'bees', to.x, to.y, 0, true)
            if (this.random() < dt * 5) {
              const b = d.bodies[Math.floor(this.random() * d.bodies.length)]
              b.vx += (this.random() - 0.5) * 7
              b.vy += this.random() * 3
            }
          }
          break
        }
        case 'goat': {
          const b = p.body!
          b.vx += (p.n * 12 - b.vx) * Math.min(1, dt * 6)
          if (b.miny < 0.1 && this.random() < dt * 5) b.vy = 2.6
          if (Math.abs(b.x) > room.w - 1 && Math.sign(b.x) === Math.sign(p.n)) this.discard(p, true)
          break
        }
        case 'spinner':
          p.body!.vx = p.body!.vy = 0
          break
        case 'press': {
          // Down, hold, up.
          const age = t - p.born,
            b = p.body!,
            to = age < 0.7 ? room.h - 0.9 : age < 3.1 ? 1.12 : room.h + 1.2
          b.vy = clamp((to - b.y) * 9, age < 3.1 ? -13 : -5, 5)
          // It lines up with him before it drops.
          b.vx = age < 0.9 ? clamp((clamp(d.chest.x, -room.w + 2, room.w - 2) - b.x) * 6, -3.4, 3.4) : 0
          if (age > 0.7 && !p.fuse && b.y < 1.5 && !p.n) {
            p.n = 1
            this.emit({ type: 'use', kind: 'stamp', by: p.by, x: round(p.x), y: 0.3 })
          }
          break
        }
        case 'hole': {
          const age = t - p.born,
            k = Math.min(1, age * 2)
          for (const b of this.world.bodies) {
            if (!b.im) continue
            const dx = p.x - b.x,
              dy = p.y - b.y,
              l = Math.hypot(dx, dy) || 1
            b.wake()
            b.vx += ((dx / l) * 64 - (dy / l) * 26) * k * dt * Math.min(1, 7 / l)
            b.vy += ((dy / l) * 64 + (dx / l) * 26 + 20 * this.place.gravity) * k * dt * Math.min(1, 7 / l)
            b.vx *= 1 - dt * 1.3
            b.vy *= 1 - dt * 1.3
          }
          this.limp = Math.max(this.limp, 0.4)
          const l = Math.hypot(d.chest.x - p.x, d.chest.y - p.y)
          if (l < 2.6) {
            this.stats.dizzy = 2
            this.hurt(26 * dt, p.by, 'hole', d.chest.x, d.chest.y, 1, true)
          }
          break
        }
        case 'cookie': {
          const b = d.head
          if (!this.apart && Math.hypot(p.x - b.x, p.y - b.y) < 0.95 * d.scale) {
            this.discard(p)
            this.hp = Math.min(rules.stuffing, this.hp + 90)
            Object.assign(this.stats, { happy: 4, angry: 0, dizzy: 0 })
            this.emit({ type: 'use', kind: 'munch', by: p.by, x: round(b.x), y: round(b.y) })
            this.earn(this.hands.get(p.by), 12, b.x, b.y, 'care')
            this.say('eat', undefined, true)
          }
          break
        }
        case 'plunger':
          // The rope reels in.
          if (p.rope?.o.distance) p.rope.o.distance = Math.max(1.4, p.rope.o.distance - dt * 5)
          break
      }
    }
  }
  private expire(p: Prop) {
    this.discard(
      p,
      p.kind !== 'hole' &&
        p.kind !== 'bees' &&
        p.kind !== 'cloud' &&
        p.kind !== 'balloon' &&
        p.kind !== 'press',
    )
    if (p.kind === 'hole') {
      this.boom(p.x, p.y, 6, 20, 46, p.by, 'hole')
    }
    if (p.kind === 'balloon') this.emit({ type: 'pop', x: round(p.x), y: round(p.y), b: 1 })
    if (p.kind === 'rocket') this.boom(p.x, p.y, 3.4, 14, 60, p.by, 'rocket')
  }
  private collide() {
    const d = this.doll,
      t = this.time,
      done = new Set<Prop>()
    for (const hit of this.world.hits) {
      const i = d.bodies.indexOf(hit.a),
        k = d.bodies.indexOf(hit.b),
        pa = (hit.a.data as { p?: Prop })?.p,
        pb = (hit.b.data as { p?: Prop })?.p
      const p = pa ?? pb
      if (hit.speed > 5)
        this.emit({
          type: 'thud',
          x: round(hit.x),
          y: round(hit.y),
          v: Math.round(Math.min(40, hit.speed)),
          k: p?.kind ?? (i >= 0 || k >= 0 ? 'doll' : ''),
        })
      for (const q of [pa, pb])
        if (q && !done.has(q) && this.props.includes(q)) {
          const other = q === pa ? hit.b : hit.a,
            part = d.bodies.indexOf(other)
          if (this.contact(q, other, part, hit.speed, hit.x, hit.y)) done.add(q)
        }
      const part = i >= 0 ? i : k
      if (part < 0) continue
      const other = i >= 0 ? hit.b : hit.a
      if (other.kind === 'static') {
        // Walls only pay when somebody threw him.
        const by = t - this.last.t < 5 ? this.last.who : ''
        if (hit.speed > 8 && t > this.bruise) {
          this.bruise = t + 0.1
          const castle = this.box.place === 'castle' ? 0.55 : 1
          this.hurt(Math.min(70, (hit.speed - 6) * 1.7 * castle), by, 'wall', hit.x, hit.y, part)
        }
        continue
      }
      if (!p || t < p.quiet || done.has(p) || (p.thrown && !p.by)) continue
      const m = builds[p.kind]
      const force = p.kind === 'spinner' ? { hurt: 2, cap: 30 } : m
      if (!force?.hurt) continue
      const dmg = Math.min(force.cap, (hit.speed - 2.6) * force.hurt)
      if (dmg < 1.5) continue
      p.quiet = t + (p.held ? 0.28 : 0.2)
      this.hurt(dmg, p.by, p.kind, hit.x, hit.y, part)
      if (p.kind === 'goat') {
        const b = d.chest
        b.vx += p.n * 11
        b.vy += 9
        d.belly.vx += p.n * 9
        d.belly.vy += 8
        this.limp = Math.max(this.limp, 1.8)
      }
    }
    // His own shots bonk hands.
    for (const p of this.props) {
      if (!p.thrown || !p.body || p.body.speed < 6) continue
      for (const h of this.hands.values()) {
        if (h.id === this.pilot || h.stun > 0 || Math.hypot(h.body.x - p.x, h.body.y - p.y) > 0.75) continue
        h.stun = 1.6
        p.thrown = false
        p.by = h.id
        const pilot = this.pilot ? this.hands.get(this.pilot) : undefined
        if (pilot) {
          pilot.bonks++
          this.earn(pilot, 50, h.x, h.y, 'bonk')
        }
        this.emit({ type: 'bonk', who: h.id, x: round(h.x), y: round(h.y) })
        if (p.kind === 'tomato' || p.kind === 'pie') this.splat(p, -1, p.x, p.y)
        break
      }
    }
  }
  private bruise = 0
  private splat(p: Prop, part: number, x: number, y: number) {
    this.emit({ type: 'splat', kind: p.kind, x: round(x), y: round(y), part })
    this.discard(p)
  }
  // Special reactions of a toy that touched something. True ends its damage for this step.
  private contact(p: Prop, other: Body, part: number, speed: number, x: number, y: number): boolean {
    const d = this.doll
    switch (p.kind) {
      case 'tomato':
      case 'pie': {
        if (speed < 5 || (p.held && part < 0) || (p.thrown && part >= 0)) return false
        if (part >= 0) {
          this.hurt(clamp(speed * 0.55, 3, 14), p.by, p.kind, x, y, part)
          if (p.kind === 'pie' && part === P.head) this.stats.pie = 6
        }
        this.splat(p, part, x, y)
        return true
      }
      case 'cactus':
        if (part >= 0 && speed > 4 && p.on === undefined && !p.held && !this.apart) {
          this.hurt(20, p.by, 'cactus', x, y, part)
          this.stick(p, part)
          p.born = this.time
          p.life = 5
          return true
        }
        return false
      case 'plunger':
        if (part >= 0 && p.on === undefined && speed > 5 && !this.apart) {
          const h = this.hands.get(p.by)
          this.hurt(9, p.by, 'plunger', x, y, part)
          this.stick(p, part)
          p.born = this.time
          p.life = 2.6
          if (h) {
            const at = this.perch(h)
            p.at = at
            p.rope = this.world.joint(
              this.walls[0],
              p.body!,
              at.x,
              at.y,
              { rope: true, distance: Math.hypot(at.x - p.x, at.y - p.y), hertz: 5, damping: 1 },
              p.body!.x,
              p.body!.y,
            )
            this.limp = 1.6
          }
          this.emit({ type: 'use', kind: 'plop', by: p.by, x: round(x), y: round(y) })
          return true
        }
        return false
      case 'rocket':
        if (this.time - p.born < 0.06) return false
        this.discard(p)
        this.boom(p.x, p.y, 3.6, 15, 70, p.by, 'rocket')
        return true
      case 'nuke':
        if (other.kind !== 'static' && part < 0) return false
        this.discard(p)
        this.boom(p.x, Math.max(0.5, p.y - 1), 16, 27, 420, p.by, 'nuke')
        return true
      case 'banana':
        if (part === P.shinL || part === P.shinR || part === P.belly) {
          if (this.helpless || p.held || this.time < p.quiet) return false
          const k = d.belly.vx >= 0 ? 1 : -1
          d.each((b, i) => {
            b.vx += i >= P.legL ? k * 13 : -k * 2
            b.vy += i >= P.legL ? 8 : 4
          })
          this.limp = Math.max(this.limp, 1.5)
          this.hurt(24, p.by, 'banana', x, y, part)
          this.emit({ type: 'use', kind: 'slip', by: p.by, x: round(x), y: round(y) })
          this.discard(p)
          return true
        }
        return false
      case 'balloon': {
        const q = (other.data as { p?: Prop })?.p
        if (q && speed > 4 && ['cactus', 'tennis', 'bricks', 'rocket'].includes(q.kind)) p.life = 0
        return true
      }
      case 'piano':
        if (speed > 9 && (other.kind === 'static' || part >= 0)) {
          const { by } = p
          if (part >= 0) this.hurt(165, by, 'piano', x, y, part)
          this.discard(p)
          this.emit({ type: 'crash', kind: 'piano', x: round(p.x), y: round(p.y) })
          for (let i = 0; i < 9; i++) {
            const q = this.spawn(
              i < 3 ? 'plank' : 'key',
              p.x + (this.random() - 0.5) * 2.6,
              p.y + this.random(),
              by,
              this.random() * 3,
            )
            q.n = i % 2
            q.quiet = this.time + 0.3
            q.body!.vx = (this.random() - 0.5) * 15
            q.body!.vy = 4 + this.random() * 9
            q.body!.w = (this.random() - 0.5) * 20
          }
          return true
        }
        return false
      case 'duck':
        if (speed > 2.5) this.emit({ type: 'squeak', x: round(x), y: round(y) })
        return false
      case 'goat':
        return other.kind === 'static'
      default:
        return false
    }
  }
  // Keeps fast bodies inside the room and stable.
  private tidy() {
    for (const b of this.world.bodies) {
      if (!b.im) continue
      const v = b.speed
      if (v > 36) {
        b.vx *= 36 / v
        b.vy *= 36 / v
      }
      b.w = clamp(b.w, -32, 32)
      if (
        !Number.isFinite(b.x + b.y + b.a) ||
        Math.abs(b.x) > room.w + 0.6 ||
        b.y < -0.6 ||
        b.y > room.h + 0.8
      ) {
        const p = (b.data as { p?: Prop })?.p
        if (p) this.discard(p)
        else {
          b.set(
            clamp(b.x || 0, -room.w + 0.8, room.w - 0.8),
            clamp(b.y || 1, 0.5, room.h - 0.8),
            Number.isFinite(b.a) ? b.a : 0,
          )
          b.vx = b.vy = b.w = 0
        }
      }
    }
  }

  // --- what players see ------------------------------------------------------------------------
  face(): Face {
    const s = this.stats
    if (this.apart > 0) return 'apart'
    if (s.frozen > 0) return 'frozen'
    if (s.shock > 0) return 'zapped'
    if (s.flat > 0 || this.squash < 0.5) return 'flat'
    if (s.pie > 0) return 'pie'
    if (s.burn > 0) return 'burning'
    if (s.hurt > 0) return 'hurt'
    if (s.tickle > 0) return 'giggle'
    if (this.mood === 'panic' || this.mood === 'cower' || this.mood === 'flail') return 'scared'
    if (s.dizzy > 0 || this.limp > 0) return 'dizzy'
    if (s.happy > 0) return 'happy'
    if (this.asleep && !this.pilot) return 'asleep'
    if (s.angry > 1.1) return 'angry'
    return 'calm'
  }
  view() {
    const s = this.stats,
      own = (list: { id: string }[], have: string[]) =>
        list.map((q) => (this.free || have.includes(q.id) ? 1 : 0)).join('')
    return {
      t: round(this.beat, 1000),
      mode: this.mode,
      phase: this.phase,
      left: this.mode === 'play' ? 0 : Math.max(0, round(this.clock, 10)),
      turn:
        this.mode === 'norbert' ? [Math.min(this.turn + 1, this.turns.length), this.turns.length] : undefined,
      pilot: this.pilot,
      d: this.doll.bodies.flatMap((b) => {
        const o = b.origin()
        return [round(o.x, 1000), round(o.y, 1000), round(b.a, 1000)]
      }),
      off: this.doll.joints.reduce((m, j, i) => (j ? m : m | (1 << i)), 0),
      s: this.doll.scale,
      q: round(this.squash),
      hp: Math.max(0, round(this.hp / rules.stuffing, 1000)),
      n: this.box.repairs,
      f: faces.indexOf(this.face()),
      st: [s.burn, s.wet, s.cold, s.frozen, s.soot, s.pie].map((v) => round(Math.min(1, v))),
      p: this.props.map((p) => {
        const o = p.body?.origin() ?? p
        return [
          p.id,
          kinds.indexOf(p.kind),
          round(o.x),
          round(o.y),
          round(p.body?.a ?? p.a),
          round(p.fuse !== undefined && p.kind !== 'crackers' ? -p.fuse : p.n, 10),
          ...this.tie(p),
        ]
      }),
      h: [...this.hands.values()].map((h) => [
        h.id,
        h.i,
        round(h.x),
        round(h.y),
        tools.findIndex((t) => t.id === h.tool),
        h.down ? 1 : 0,
        h.side,
        round(h.stun, 10),
        h.score,
        h.grab,
        round(h.len, 10),
        h.parts,
      ]),
      bank: this.box.coins,
      own: own(tools, this.box.tools),
      spots: own(places, this.box.places),
      wear: own(wardrobe, this.box.wear),
      look: this.box.look,
      place: this.box.place,
      combo: this.combo,
      chain: round(Math.max(0, this.chain / rules.chain)),
      flip: this.flip > 0 ? 1 : 0,
      slow: this.slow > 0 ? 1 : 0,
    }
  }
  // Far end of a balloon string or a plunger rope.
  private tie(p: Prop): number[] {
    if (p.kind === 'balloon' && p.rope && !p.rope.broken) {
      const [q] = p.rope.anchors()
      return [round(q.x), round(q.y)]
    }
    return p.kind === 'plunger' && p.at ? [round(p.at.x), round(p.at.y)] : []
  }
  saved(): Saved {
    return structuredClone(this.box)
  }
  scores() {
    return [...this.hands.values()].map((h) => ({
      id: h.id,
      points: Math.round(h.score),
      detail: h.parts
        ? `Took him apart ${h.parts} time${h.parts > 1 ? 's' : ''}`
        : h.bonks
          ? `${h.bonks} hands bonked`
          : 'Mayhem points',
    }))
  }
}
const dt60 = 1 / 60
export type View = ReturnType<Sim['view']>
