// Authoritative simulation of one chamber: explorers, echoes, cubes, portals and machines.
import { Body, Physics, box, circle, type Contact } from '../common/physics'
import { clamp } from '../common/net'
import { beam } from './beam'
import { solidTile, test, tile, vectors, type Chamber, type Part } from './format'
import { advance, housing, ids, passable } from './machines'
import {
  across,
  bit,
  body as size,
  cell,
  cubeHalf,
  emerge,
  extent,
  flags,
  halfOf,
  idle,
  open,
  opening,
  pose,
  settleIn,
  shoot,
  step,
  through,
  turnOf,
  upOf,
  type Box,
  type Gate,
  type Input,
  type Pose,
  type Region,
  type Space,
} from './move'

export const dt = 1 / 60
export const memory = 12 * 60 // longest recording, in ticks
const reach = 1.45,
  layer = { world: 1, cube: 4, actor: 2 }
export type Deed = {
  n: number
  k: 'grab' | 'drop' | 'throw' | 'use' | 'flip'
  x: number
  y: number
  vx: number
  vy: number
  part: number
}
export type Track = { xs: number[]; ys: number[]; fs: number[]; deeds: Deed[] }
export type Crate = {
  id: number
  kind: 'cube' | 'mirror' | 'ball'
  body: Body
  home: { x: number; y: number }
  flip: number
  by: number // box id of the carrier
  gate?: Gate
  away: number // ticks without colliding with the thrower
  thrower: number
  lost: number
}
type Port = Gate & { hosts: Body[] }
export class Actor {
  pose: Pose
  queue: { seq: number; input: Input }[] = []
  ack = 0
  credit = 4
  hungry = 0
  input: Input = idle
  gates: (Port | undefined)[] = [undefined, undefined]
  track?: Track
  echo?: Echo
  crate?: Crate
  friend?: Actor
  spot: { x: number; y: number }
  shield = 1
  inside = false
  used = { echoes: 0, portals: 0, falls: 0 }
  duck = false
  away = false // disconnected
  body: Body
  shotAt = -99
  constructor(
    readonly id: string,
    readonly slot: number,
    spot: { x: number; y: number },
  ) {
    this.spot = spot
    this.pose = pose(spot.x, spot.y)
    this.body = new Body('kinematic', [box(0.6, 1.28, 0, 0, 0, { group: layer.actor, mask: layer.cube })])
  }
  get box() {
    return ids.actor + this.slot
  }
}
export class Echo {
  n = 0
  crate?: Crate
  body: Body
  vx = 0
  vy = 0
  constructor(
    readonly slot: number,
    readonly serial: number,
    readonly track: Track,
  ) {
    this.body = new Body('kinematic', [box(0.6, 1.28, 0, 0, 0, { group: layer.actor, mask: layer.cube })])
    this.body.set(this.x, this.y)
  }
  get box() {
    return ids.echo + this.slot
  }
  get x() {
    return this.track.xs[this.n]
  }
  get y() {
    return this.track.ys[this.n]
  }
  get flags() {
    return this.track.fs[this.n]
  }
}
export type Orb = { id: number; x: number; y: number; vx: number; vy: number; age: number; from: number }
export type Happening = [kind: string, x: number, y: number, ...more: number[]]
export class Lab {
  tick = 0
  time = 0
  running = false // the clock starts with the first input
  world = new Physics(0, -30, 4)
  actors = new Map<string, Actor>()
  crates: Crate[] = []
  orbs: Orb[] = []
  state: number[] // one number per part
  extra: number[] // direction, waiting time or phase per part
  on: Record<string, boolean> = {}
  boxes: Box[] = []
  events: Happening[] = []
  checks: { x: number; y: number }[]
  exit?: Part
  gather = 0 // seconds until the exit closes for stragglers
  done = false
  tumble = false // thrown objects knock explorers over
  onHit?: (victim: Actor, thrower: number, crate: Crate) => void
  onDeath?: (a: Actor, cause: number) => void
  private machine: (Box | undefined)[]
  private machineBody: (Body | undefined)[]
  private portal: Port[] = []
  private statics: Body[] = []
  private belts = new Map<number, number>()
  private strikes: [Actor, Crate][] = []
  private serial = 1
  private space: Space
  private pads: number[]
  constructor(readonly map: Chamber) {
    const { parts } = map
    this.state = parts.map(() => 0)
    this.extra = parts.map((p) => (p.k === 'lift' ? 1 : 0))
    this.machine = parts.map(() => undefined)
    this.machineBody = parts.map(() => undefined)
    this.checks = parts.filter((p) => p.k === 'start').map(center)
    if (!this.checks.length) this.checks = [{ x: 2, y: 2 }]
    this.exit = parts.find((p) => p.k === 'exit')
    this.pads = parts.flatMap((p, i) => (p.k === 'crew' ? [i] : []))
    this.world.loud = 1.2
    this.world.filter = (c) => this.touches(c)
    this.buildTiles()
    parts.forEach((p, i) => this.buildPart(p, i))
    this.space = {
      map,
      boxes: this.boxes,
      gates: [],
      fields: [],
      fans: [],
      belts: this.belts,
      push: (id, dx, dy) => this.shovel(id, dx, dy),
    }
    this.regions()
    this.collectBoxes()
  }
  emit(kind: string, x: number, y: number, ...more: number[]) {
    if (this.events.length < 80) this.events.push([kind, round(x), round(y), ...more.map(round)])
  }

  // ── Construction ────────────────────────────────────────────────────────────────────────────────────
  private buildTiles() {
    const { w, h } = this.map,
      used = new Uint8Array(w * h)
    const put = (x0: number, y0: number, x1: number, y1: number, code: number) => {
      const b = this.world.solid(
        [
          box(x1 - x0, y1 - y0, 0, 0, 0, {
            group: layer.world,
            mask: layer.cube,
            friction: code === tile.slick ? 0.05 : 0.6,
            bounce: code === tile.bounce ? 0.95 : 0,
          }),
        ],
        (x0 + x1) / 2,
        (y0 + y1) / 2,
      )
      b.data = { x0, y0, x1, y1, code }
      this.statics.push(b)
    }
    const kindOf = (c: number) =>
      !solidTile[c] ? 0 : c === tile.slick || c === tile.bounce || c === tile.belt ? c : 1
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const k = kindOf(cell(this.map, x, y))
        if (!k || used[y * w + x]) continue
        let x1 = x,
          y1 = y + 1
        while (x1 < w && kindOf(cell(this.map, x1, y)) === k && !used[y * w + x1]) x1++
        const row = (r: number) => {
          for (let i = x; i < x1; i++) if (kindOf(cell(this.map, i, r)) !== k || used[r * w + i]) return false
          return true
        }
        while (y1 < h && row(y1)) y1++
        for (let r = y; r < y1; r++) used.fill(1, r * w + x, r * w + x1)
        put(x, y, x1, y1, k)
      }
    // Thin platforms hold cubes from above.
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++)
        if (cell(this.map, x, y) === tile.thin) {
          let x1 = x
          while (cell(this.map, x1, y) === tile.thin) x1++
          put(x, y + 0.75, x1, y + 1, tile.thin)
          x = x1
        }
    put(-1, -1, w + 1, 0, 1)
    put(-1, h, w + 1, h + 1, 1)
    put(-1, 0, 0, h, 1)
    put(w, 0, w + 1, h, 1)
  }
  private buildPart(p: Part, i: number) {
    if (p.k === 'cube' || p.k === 'mirror' || p.k === 'ball') this.addCrate(p.k, p.x + 0.5, p.y + cubeHalf)
    if (p.k === 'hang') {
      const c = this.addCrate('cube', p.x + 0.5, p.y + 0.5),
        top = p.y + 0.5 + p.h!
      const hook = this.world.solid([box(0.2, 0.2, 0, 0, 0, { group: 0 })], p.x + 0.5, top)
      this.world.joint(hook, c.body, p.x + 0.5, top, { distance: p.h, rope: true }, p.x + 0.5, p.y + 0.5)
      c.body.vx = 0.8
    }
    const m = housing(p, i)
    if (!m) return
    this.machine[i] = m
    this.machineBody[i] = this.world.kinematic(
      [box(m.hw * 2, m.hh * 2, 0, 0, 0, { group: layer.world, mask: layer.cube, friction: 0.9 })],
      m.x,
      m.y,
    )
    if (p.k === 'door' && test(p.if, {})) this.state[i] = 1
  }
  addCrate(kind: Crate['kind'], x: number, y: number) {
    const o = {
      group: layer.cube,
      mask: layer.world | layer.cube | layer.actor,
      friction: 0.6,
      density: kind === 'ball' ? 0.5 : 1,
    }
    const shape =
      kind === 'ball'
        ? circle(0.33, 0, 0, { ...o, bounce: 0.62 })
        : box(cubeHalf * 2, cubeHalf * 2, 0, 0, 0, o)
    const b = this.world.dynamic([shape], x, y, 0, kind === 'mirror')
    const c: Crate = {
      id: ids.crate + this.crates.length,
      kind,
      body: b,
      home: { x, y },
      flip: 1,
      by: 0,
      away: 0,
      thrower: -1,
      lost: 0,
    }
    b.data = c
    this.crates.push(c)
    return c
  }

  // ── Explorers ───────────────────────────────────────────────────────────────────────────────────────
  add(id: string, slot: number) {
    const a = new Actor(id, slot, { ...this.checks[Math.min(slot, this.checks.length - 1)] })
    if (this.checks.length === 1) a.pose.x += slot * 0.35 * (slot % 2 ? 1 : -1)
    settleIn(a.pose, this.space)
    a.body.set(a.pose.x, a.pose.y)
    this.world.add(a.body)
    this.actors.set(id, a)
    this.collectBoxes()
    return a
  }
  remove(id: string) {
    const a = this.actors.get(id)
    if (!a) return
    this.release(a)
    this.erase(a)
    a.gates = [undefined, undefined]
    this.world.remove(a.body)
    this.actors.delete(id)
    this.link()
    this.collectBoxes()
  }
  list() {
    return [...this.actors.values()]
  }
  private owner(id: number) {
    return this.list().find((a) => a.box === id || a.echo?.box === id)
  }
  // Drop whatever this explorer holds and free it from a friend's hands.
  private release(a: Actor) {
    if (a.crate) this.let(a, a.crate, a.pose.vx, a.pose.vy)
    if (a.friend) {
      a.friend.pose.held = 0
      settleIn(a.friend.pose, this.space)
      a.friend = undefined
    }
    a.pose.held = 0
    a.pose.carry = 0
  }
  kill(a: Actor, cause: number) {
    const p = a.pose
    if (p.dead > 0 || (a.shield > 0 && cause !== 5)) return
    this.emit('die', p.x, p.y, a.slot, cause, p.vx, p.vy)
    this.release(a)
    a.track = undefined
    a.used.falls++
    p.dead = 0.75
    p.crush = 0
    p.vx = p.vy = 0
    a.inside = false
    this.onDeath?.(a, cause)
  }
  spawn(a: Actor, spot = a.spot) {
    const { warps, bits } = a.pose
    a.pose = { ...pose(spot.x, spot.y), warps: warps + 1, bits }
    a.shield = 1.2
    settleIn(a.pose, this.space)
    a.body.set(a.pose.x, a.pose.y)
    this.emit('spawn', a.pose.x, a.pose.y, a.slot)
  }
  stun(a: Actor, vx: number, vy: number, seconds = 0.8) {
    if (a.pose.dead > 0 || a.shield > 0) return
    this.release(a)
    a.pose.stun = seconds
    a.pose.vx = vx
    a.pose.vy = vy
    a.pose.on = 0
  }
  // Queue one input frame from a client. Frames arrive in order and never repeat.
  feed(a: Actor, seq: number, input: Input) {
    if (seq <= (a.queue.at(-1)?.seq ?? a.ack) || a.queue.length > 40) return
    a.queue.push({ seq, input })
  }

  // ── Main step ───────────────────────────────────────────────────────────────────────────────────────
  step() {
    this.tick++
    if (this.running && !this.done) this.time += dt
    this.signals()
    this.machines()
    for (const a of this.actors.values()) if (a.echo) this.replay(a, a.echo)
    this.regions()
    this.forces()
    this.world.step(dt)
    for (const [a, c] of this.strikes) this.strike(a, c)
    this.strikes.length = 0
    this.cargo()
    this.collectBoxes()
    for (const a of this.actors.values()) this.drive(a)
    this.carried()
    this.beams()
    this.fly()
    this.sense()
    this.team()
    this.hazards()
    this.leave()
  }
  private signals() {
    const on: Record<string, boolean> = {}
    this.map.parts.forEach((p, i) => {
      if (p.to && this.state[i] > 0) on[p.to] = true
    })
    this.on = on
  }
  private machines() {
    this.map.parts.forEach((p, i) => {
      const m = this.machine[i],
        b = this.machineBody[i]
      if ((p.k === 'timer' || (p.k === 'catcher' && p.t)) && this.state[i] > 0)
        this.state[i] = Math.max(0, this.state[i] - dt)
      if (!m || !b) return
      const { x, y } = m,
        was = this.state[i]
      advance(p, i, m, this, dt, () => this.obstructed(p))
      if (p.k === 'door') {
        const mask = this.state[i] < 0.4 ? layer.cube : 0
        if (b.shapes[0].mask === mask) return
        b.shapes[0].mask = mask
        this.wake(p.x + p.w! / 2, p.y + p.h! / 2, Math.max(p.w!, p.h!))
        return
      }
      if (p.k === 'crusher' && this.state[i] === 1 && was < 1) this.emit('slam', m.x, p.y - p.h!, p.w!)
      b.set(x, y)
      b.vx = m.vx
      b.vy = m.vy
    })
  }
  private obstructed(p: Part) {
    const hit = (x: number, y: number, hx: number, hy: number) =>
      Math.abs(x - p.x - p.w! / 2) < (p.w! > p.h! ? p.w! / 2 : 0.24) + hx &&
      Math.abs(y - p.y - p.h! / 2) < p.h! / 2 + hy - 0.05
    return (
      this.list().some((a) => a.pose.dead <= 0 && hit(a.pose.x, a.pose.y, size.side, size.tall)) ||
      this.crates.some((c) => !c.by && hit(c.body.x, c.body.y, cubeHalf, cubeHalf))
    )
  }
  private regions() {
    const { parts } = this.map,
      s = this.space
    s.fields = []
    s.fans = []
    parts.forEach((p, i) => {
      if (p.k === 'belt') {
        // An unmet condition reverses the belt.
        this.state[i] = test(p.if, this.on) ? 1 : -1
        for (let x = p.x; x < p.x + p.w!; x++) this.belts.set(p.y * this.map.w + x, p.s! * this.state[i])
      }
      if (p.k !== 'field' && p.k !== 'fan') return
      this.state[i] = test(p.if, this.on) ? 1 : 0
      if (!this.state[i]) return
      const r: Region = { x0: p.x, y0: p.y, x1: p.x + p.w!, y1: p.y + p.h! },
        [dx, dy] = vectors[p.d!]
      if (p.k === 'field') s.fields.push({ ...r, g: { down: 0, up: 1, left: 2, right: 3 }[p.d!] })
      else s.fans.push({ ...r, dx, dy, s: p.s! })
    })
  }
  collectBoxes() {
    const list = this.boxes
    list.length = 0
    this.map.parts.forEach((p, i) => {
      const m = this.machine[i]
      if (m && !passable(p, this.state[i])) list.push(m)
    })
    for (const c of this.crates) {
      if (c.by) continue
      const b = c.body
      list.push({ id: c.id, kind: 1, x: b.x, y: b.y, ...extent(c), vx: b.vx, vy: b.vy })
    }
    for (const a of this.actors.values()) {
      const p = a.pose
      if (p.dead <= 0)
        list.push({
          id: a.box,
          kind: 2,
          x: p.x,
          y: p.y,
          hw: halfOf(p.g)[0],
          hh: halfOf(p.g)[1],
          vx: a.body.vx,
          vy: a.body.vy,
        })
      if (a.echo) {
        const [hw, hh] = halfOf(a.echo.flags & 3)
        list.push({ id: a.echo.box, kind: 2, x: a.echo.x, y: a.echo.y, hw, hh, vx: a.echo.vx, vy: a.echo.vy })
      }
    }
  }
  private drive(a: Actor) {
    a.credit = Math.min(12, a.credit + 1)
    a.shield = Math.max(0, a.shield - dt)
    let runs = a.queue.length > 5 ? 2 : 1
    while (runs-- && a.queue.length && a.credit >= 1) {
      const { seq, input } = a.queue.shift()!
      a.ack = seq
      a.credit--
      a.hungry = 0
      this.act(a, input)
    }
    // A silent client must not hang in the air.
    if (++a.hungry > 9) this.act(a, { ...idle, ax: a.pose.face })
    const p = a.pose
    if (p.dead > 0 && p.dead < 0.001) this.spawn(a)
    a.body.vx = clamp((p.x - a.body.x) / dt, -30, 30)
    a.body.vy = clamp((p.y - a.body.y) / dt, -30, 30)
    if (Math.hypot(p.x - a.body.x, p.y - a.body.y) > 0.9) {
      a.body.set(p.x, p.y)
      a.body.vx = a.body.vy = 0
    }
    a.body.shapes[0].mask = p.dead > 0 ? 0 : layer.cube
  }
  private act(a: Actor, input: Input) {
    const p = a.pose,
      pressed = input.b & ~p.bits,
      let_ = p.bits & ~input.b
    a.input = input
    if (!this.running && (input.b || input.x || input.y)) this.running = true
    this.space.self = a.box
    step(p, input, dt, this.space)
    if (p.dead > 0) return
    if (a.friend && a.friend.pose.held !== a.box) {
      a.friend = undefined
      p.carry = 0
    }
    if (p.stun > 0) return
    if (pressed & bit.use) this.use(a)
    if (pressed & bit.flip && a.crate?.kind === 'mirror') {
      a.crate.flip = 3 - a.crate.flip
      this.deed(a, 'flip')
      this.emit('flip', p.x, p.y, a.slot)
    }
    if (pressed & bit.a && p.carry) this.toss(a)
    else if (pressed & (bit.a | bit.b) && !p.carry && this.map.tools.includes('p'))
      this.fire(a, pressed & bit.a ? 0 : 1)
    if (this.map.tools.includes('e')) {
      if (pressed & bit.record && !a.track) {
        a.track = { xs: [], ys: [], fs: [], deeds: [] }
        this.emit('record', p.x, p.y, a.slot)
      }
      if (a.track) {
        a.track.xs.push(round(p.x))
        a.track.ys.push(round(p.y))
        a.track.fs.push(flags(p))
        if (let_ & bit.record || a.track.xs.length >= memory) this.finishTrack(a)
      }
      if (pressed & bit.erase && a.echo) this.erase(a)
      if (pressed & bit.replay && a.echo) {
        this.dropEcho(a.echo)
        a.echo.n = 0
        this.emit('echo', a.echo.x, a.echo.y, a.slot)
      }
    }
  }

  // ── Echoes ──────────────────────────────────────────────────────────────────────────────────────────
  private finishTrack(a: Actor) {
    const track = a.track!
    a.track = undefined
    if (track.xs.length < 12) return
    this.erase(a)
    a.echo = new Echo(a.slot, this.serial++, track)
    a.used.echoes++
    this.world.add(a.echo.body)
    this.emit('echo', a.echo.x, a.echo.y, a.slot)
  }
  erase(a: Actor) {
    const o = a.echo
    if (!o) return
    this.dropEcho(o)
    this.world.remove(o.body)
    a.echo = undefined
    this.emit('erase', o.x, o.y, a.slot)
  }
  private dropEcho(o: Echo) {
    if (!o.crate) return
    this.let(o, o.crate, 0, 0)
  }
  private replay(a: Actor, o: Echo) {
    const { x, y } = o,
      last = o.n >= o.track.xs.length - 1
    if (!last) o.n++
    const dx = o.x - x,
      dy = o.y - y,
      jump = Math.hypot(dx, dy) > 0.7 // a recorded trip through a portal
    o.vx = jump ? 0 : dx / dt
    o.vy = jump ? 0 : dy / dt
    if (jump) o.body.set(o.x, o.y)
    o.body.vx = clamp((o.x - o.body.x) / dt, -30, 30)
    o.body.vy = clamp((o.y - o.body.y) / dt, -30, 30)
    if (last) return
    for (const d of o.track.deeds) {
      if (d.n !== o.n) continue
      if (d.k === 'use') this.pull(d.part, a.slot)
      else if (d.k === 'grab' && !o.crate) {
        const c = this.nearest(o.x, o.y, 1.7)
        if (c) this.hold(o, c)
        else this.emit('miss', o.x, o.y, a.slot)
      } else if (d.k === 'flip' && o.crate) o.crate.flip = 3 - o.crate.flip
      else if (d.k === 'drop' || d.k === 'throw') if (o.crate) this.let(o, o.crate, d.vx, d.vy, d)
    }
  }
  private deed(a: Actor, k: Deed['k'], o: Partial<Deed> = {}) {
    if (a.track && a.track.deeds.length < 60)
      a.track.deeds.push({ n: Math.max(1, a.track.xs.length), k, x: 0, y: 0, vx: 0, vy: 0, part: -1, ...o })
  }

  // ── Hands ───────────────────────────────────────────────────────────────────────────────────────────
  private nearest(x: number, y: number, far = reach) {
    let best: Crate | undefined
    for (const c of this.crates) {
      const d = this.at(c),
        l = Math.hypot(d.x - x, (d.y - y) * 0.9)
      if (l > far) continue
      best = c
      far = l
    }
    return best
  }
  at(c: Crate) {
    if (!c.by) return { x: c.body.x, y: c.body.y }
    const o = this.owner(c.by),
      h = o && (o.box === c.by ? o.pose : o.echo)
    return h ? { x: h.x, y: h.y } : { x: c.body.x, y: c.body.y }
  }
  private hold(h: Actor | Echo, c: Crate) {
    if (c.by) {
      const o = this.owner(c.by)
      if (o) {
        const from = o.box === c.by ? o : o.echo!
        from.crate = undefined
        if (from instanceof Actor) from.pose.carry = 0
      }
    } else {
      this.world.remove(c.body)
    }
    c.by = h.box
    c.gate = undefined
    c.thrower = -1
    h.crate = c
    if (h instanceof Actor) h.pose.carry = 1
    this.emit('grab', h instanceof Actor ? h.pose.x : h.x, h instanceof Actor ? h.pose.y : h.y, h.slot)
  }
  // Put a held crate back into the world at a free spot near the holder.
  private let(h: Actor | Echo, c: Crate, vx: number, vy: number, spot?: { x: number; y: number }) {
    const at = h instanceof Actor ? h.pose : { x: h.x, y: h.y }
    c.by = 0
    h.crate = undefined
    if (h instanceof Actor) h.pose.carry = 0
    let { x, y } = spot ?? at
    if (!this.roomy(x, y)) {
      find: for (let r = 0.1; r < 1.6; r += 0.1)
        for (let k = 0; k < 12; k++) {
          const px = x + Math.cos((k * Math.PI) / 6) * r,
            py = y + Math.sin((k * Math.PI) / 6) * r
          if (this.roomy(px, py)) {
            x = px
            y = py
            break find
          }
        }
    }
    c.body.set(x, y, 0)
    c.body.w = 0
    c.body.vx = vx
    c.body.vy = vy
    c.away = 16
    c.thrower = h.slot
    this.world.add(c.body)
  }
  private roomy(x: number, y: number) {
    const s = cubeHalf - 0.01
    return (
      open(this.space, x, y, s, s) &&
      !this.boxes.some(
        (b) => b.kind < 2 && Math.abs(b.x - x) < b.hw + s - 0.02 && Math.abs(b.y - y) < b.hh + s - 0.02,
      )
    )
  }
  private use(a: Actor) {
    const p = a.pose
    if (a.crate) {
      const [ux, uy] = upOf(p.g),
        c = a.crate
      // In front at foot level, then higher, then overhead.
      const [rx, ry] = p.g < 2 ? [p.face, 0] : [0, p.face]
      for (const [f, u] of [
        [0.83, -0.2],
        [0.83, 0.3],
        [0.83, 0.9],
        [0, 1.12],
        [0, 0],
      ]) {
        const x = p.x + rx * f + ux * u,
          y = p.y + ry * f + uy * u
        if ((f || u) && !this.roomy(x, y)) continue
        this.deed(a, 'drop', { x, y, vx: p.vx * 0.4, vy: p.vy * 0.4 })
        this.let(a, c, p.vx * 0.4, p.vy * 0.4, { x, y })
        this.emit('drop', x, y, a.slot)
        return
      }
    }
    if (a.friend) {
      a.friend.pose.held = 0
      settleIn(a.friend.pose, this.space)
      a.friend = undefined
      p.carry = 0
      return
    }
    // The closest thing wins. Cubes come before friends at equal distance.
    let best = reach,
      go: (() => void) | undefined
    this.map.parts.forEach((q, i) => {
      if (q.k !== 'lever' && q.k !== 'timer') return
      const d = Math.hypot(q.x + 0.5 - p.x, q.y + 0.6 - p.y)
      if (d < best) {
        best = d
        go = () => {
          this.deed(a, 'use', { part: i })
          this.pull(i, a.slot)
        }
      }
    })
    const c = this.nearest(p.x, p.y, best)
    if (c) {
      const q = this.at(c)
      best = Math.hypot(q.x - p.x, q.y - p.y) - 0.2
      go = () => {
        this.deed(a, 'grab')
        this.hold(a, c)
      }
    }
    for (const f of this.actors.values()) {
      const q = f.pose,
        d = Math.hypot(q.x - p.x, q.y - p.y)
      if (f === a || q.dead > 0 || q.held || f.friend || p.held || d > 1.15 || d + 0.1 > best) continue
      best = d
      go = () => {
        this.release(f)
        a.friend = f
        p.carry = 2
        q.held = a.box
        this.emit('lift', p.x, p.y, a.slot, f.slot)
      }
    }
    if (go) go()
    else this.emit('miss', p.x, p.y, a.slot)
  }
  private pull(i: number, slot: number) {
    const p = this.map.parts[i]
    if (!p) return
    if (p.k === 'lever') this.state[i] = this.state[i] ? 0 : 1
    if (p.k === 'timer') this.state[i] = p.t!
    this.emit('lever', p.x + 0.5, p.y + 0.6, slot, this.state[i])
  }
  private toss(a: Actor) {
    const p = a.pose,
      l = Math.hypot(a.input.ax, a.input.ay) || 1,
      nx = a.input.ax / l,
      ny = a.input.ay / l
    if (a.crate) {
      const c = a.crate,
        power = c.kind === 'ball' ? 19 : 13,
        vx = nx * power + p.vx * 0.5,
        vy = ny * power + p.vy * 0.3,
        spot = { x: p.x, y: p.y + 0.18 }
      this.deed(a, 'throw', { ...spot, vx, vy })
      this.let(a, c, vx, vy, spot)
      c.body.w = -nx * 6
    } else if (a.friend) {
      const f = a.friend
      a.friend = undefined
      p.carry = 0
      f.pose.held = 0
      f.pose.vx = nx * 14 + p.vx * 0.5
      f.pose.vy = ny * 14 + Math.max(0, p.vy * 0.4)
      f.pose.on = 0
      settleIn(f.pose, this.space)
    }
    this.emit('throw', p.x, p.y, a.slot, nx, ny)
  }

  // ── Portals ─────────────────────────────────────────────────────────────────────────────────────────
  private fire(a: Actor, side: 0 | 1) {
    if (this.tick - a.shotAt < 9) return
    a.shotAt = this.tick
    const p = a.pose,
      others = this.portal.filter((g) => !(g.owner === a.slot && g.side === side)),
      walls = this.map.parts
        .filter((q) => q.k === 'scrub')
        .map((q) => ({ x0: q.x, y0: q.y, x1: q.x + q.w!, y1: q.y + q.h! }))
    const s = shoot(this.space, p, a.input.ax, a.input.ay, others, walls)
    if (s.spot) {
      const g: Port = { ...s.spot, nx: s.nx, ny: s.ny, owner: a.slot, side, hosts: [] }
      g.hosts = this.statics.filter((b) => {
        const r = b.data as Region
        const x = g.x - g.nx * 0.5,
          y = g.y - g.ny * 0.5,
          hx = g.nx ? 0.45 : opening - 0.05,
          hy = g.nx ? opening - 0.05 : 0.45
        return r.x0 < x + hx && r.x1 > x - hx && r.y0 < y + hy && r.y1 > y - hy
      })
      a.gates[side] = g
      a.used.portals++
      this.link()
      this.wake(g.x, g.y, 2)
    }
    this.emit('fire', p.x, p.y, a.slot, side, s.x, s.y, s.spot ? 1 : 0, s.nx, s.ny)
  }
  clearGates(a: Actor) {
    a.gates = [undefined, undefined]
    this.link()
  }
  private link() {
    this.portal = []
    for (const a of this.actors.values()) {
      const [p, q] = a.gates
      if (p) p.to = q
      if (q) q.to = p
      for (const g of a.gates) if (g) this.portal.push(g)
    }
    this.space.gates = this.portal
  }
  gates() {
    return this.portal
  }
  private wake(x: number, y: number, r: number) {
    for (const c of this.crates) if (!c.by && Math.hypot(c.body.x - x, c.body.y - y) < r + 1) c.body.wake()
  }

  // ── Cubes ───────────────────────────────────────────────────────────────────────────────────────────
  private shovel(id: number, dx: number, dy: number) {
    const c = this.crates[id - ids.crate]
    if (!c || c.by) return
    const b = c.body
    b.wake()
    if (dx && Math.sign(dx) * b.vx < 3) b.vx += clamp(dx * 3 - b.vx, -0.9, 0.9)
    if (dy > 0) b.vy = Math.max(b.vy, 3.5)
  }
  private touches(c: Contact) {
    const [box, other] = c.a.kind === 'dynamic' ? [c.a, c.b] : [c.b, c.a]
    const crate = box.data as Crate | undefined
    if (!crate) return true
    if (other.kind === 'static') {
      const r = other.data as (Region & { code: number }) | undefined
      if (crate.gate && (crate.gate as Port).hosts.includes(other)) return false
      if (r?.code === tile.thin) {
        const up = c.a === other ? c.ny : -c.ny
        return up > 0.7 && box.vy < 1 && box.y > r.y1 + 0.2
      }
      if (r?.code === tile.belt) {
        const x = Math.floor(box.x),
          speed = this.belts.get(r.y0 * this.map.w + clamp(x, r.x0, r.x1 - 1)) ?? 0
        c.belt = -speed
        box.canSleep = false
      } else box.canSleep = true
      return true
    }
    if (other.kind === 'kinematic' && c.sa.group + c.sb.group === layer.actor + layer.cube) {
      if (crate.away > 0) {
        const a = this.list().find((a) => a.slot === crate.thrower)
        if (a && (a.body === other || a.echo?.body === other)) return false
      }
      // Hands and shoulders do not block a cube from the side. Heads carry it.
      const a = this.list().find((a) => a.body === other)
      if (a && this.tumble && box.speed > 6 && crate.thrower >= 0) this.strikes.push([a, crate])
      const up = c.a === other ? c.ny : -c.ny
      return up > 0.5
    }
    return true
  }
  private strike(a: Actor, c: Crate) {
    if (a.slot === c.thrower && c.away > 0) return
    if (a.pose.stun > 0 || a.pose.dead > 0 || a.shield > 0) return
    const { vx, vy } = c.body
    this.emit('bonk', a.pose.x, a.pose.y, a.slot, c.thrower, Math.hypot(vx, vy))
    this.onHit?.(a, c.thrower, c)
    this.stun(a, vx * 0.6, Math.max(5, vy * 0.4 + 5))
    c.thrower = -1
  }
  private forces() {
    for (const c of this.crates) {
      if (c.by) continue
      const b = c.body
      if (c.away > 0) c.away--
      const f = this.space.fields.find((f) => b.x >= f.x0 && b.x < f.x1 && b.y >= f.y0 && b.y < f.y1),
        gravity = !f || f.g === 0 ? 1 : f.g === 1 ? -1 : 0
      if (b.gravity !== gravity) {
        b.gravity = gravity
        b.wake()
      }
      if (f && f.g > 1) b.force((f.g === 2 ? -30 : 30) * b.mass, 0)
      for (const n of this.space.fans)
        if (b.x >= n.x0 && b.x < n.x1 && b.y >= n.y0 && b.y < n.y1)
          b.force(
            n.dx ? (n.dx * n.s - b.vx) * 5 * b.mass : -b.vx * b.mass,
            n.dy ? (n.dy * n.s - b.vy) * 5.4 * b.mass : 0,
          )
      // Settle flat, so stacks and plates stay reliable.
      if (c.kind === 'cube' && !b.asleep && b.speed < 1.6) {
        const lean = b.a - (Math.round(b.a / (Math.PI / 2)) * Math.PI) / 2
        b.w -= lean * 9 * dt + b.w * 1.5 * dt
      }
      c.gate = this.gateFor(c)
    }
  }
  private gateFor(c: Crate) {
    const b = c.body,
      half = c.kind === 'ball' ? 0.33 : cubeHalf
    for (const g of this.portal) {
      if (!g.to) continue
      const { d, o } = across(g, b.x, b.y)
      if (d < -0.8 || d > 1.25 || Math.abs(o) > opening) continue
      if (this.exitBlocked(g.to)) continue
      if (Math.abs(o) + half > opening + 0.12) {
        // A cube whose center hangs over a floor portal tips in.
        if (g.ny && d < 0.7) {
          b.wake()
          b.vx += clamp(Math.sign(o) * g.ny * 1.6 - b.vx, -0.5, 0.5)
        }
        continue
      }
      return g
    }
  }
  private exitBlocked(g: Gate) {
    return this.boxes.some(
      (b) =>
        b.kind === 0 &&
        Math.abs(b.x - g.x - g.nx * 0.4) < b.hw + 0.4 &&
        Math.abs(b.y - g.y - g.ny * 0.4) < b.hh + 0.4,
    )
  }
  private cargo() {
    for (const h of this.world.hits) {
      const c = (h.a.data ?? h.b.data) as Crate
      if (c?.kind && h.speed > 2.5)
        this.emit('thud', h.x, h.y, Math.min(20, h.speed), c.kind === 'ball' ? 1 : 0)
    }
    for (const c of this.crates) {
      if (c.by) continue
      const b = c.body
      if (b.speed > 24) {
        const k = 24 / b.speed
        b.vx *= k
        b.vy *= k
      }
      const g = c.gate
      if (g?.to) {
        const { d } = across(g, b.x, b.y)
        if (d <= 0 && b.vx * g.nx + b.vy * g.ny < 0) this.carryThrough(c, g, g.to)
      }
      const x = Math.floor(b.x),
        y = Math.floor(b.y),
        code = cell(this.map, x, y)
      c.lost = solidTile[code] && !c.gate ? c.lost + 1 : 0
      const drowned = code === tile.acid || (code === tile.spikes && c.kind === 'ball')
      const scrubbed = this.map.parts.some(
        (p) => p.k === 'scrub' && b.x > p.x && b.x < p.x + p.w! && b.y > p.y && b.y < p.y + p.h!,
      )
      if (drowned || scrubbed || c.lost > 30 || !Number.isFinite(b.x + b.y)) this.goHome(c)
    }
  }
  goHome(c: Crate) {
    this.emit('lost', c.body.x || 0, c.body.y || 0)
    const b = c.body
    if (!Number.isFinite(b.x + b.y + b.vx + b.vy + b.a)) Object.assign(b, { x: 0, y: 0, a: 0 })
    b.set(c.home.x, c.home.y, 0)
    b.vx = b.vy = b.w = 0
    c.lost = 0
    c.thrower = -1
    this.emit('born', b.x, b.y)
  }
  private carryThrough(c: Crate, g: Gate, to: Gate) {
    const b = c.body,
      at = emerge(g, to, b.x, b.y, cubeHalf, 0.02)
    let [vx, vy] = through(g, to, b.vx, b.vy)
    const out = vx * to.nx + vy * to.ny,
      least = to.ny > 0.5 ? 6 : 2
    if (out < least) {
      vx += to.nx * (least - out)
      vy += to.ny * (least - out)
    }
    this.emit('pass', b.x, b.y, at.x, at.y)
    const turn = turnOf(g, to)
    b.set(at.x, at.y, turn === undefined ? -b.a : c.kind === 'mirror' ? 0 : b.a + turn)
    b.vx = vx
    b.vy = vy
    if (turn === undefined) b.w = -b.w
    b.wake()
    c.gate = to
  }
  private carried() {
    for (const c of this.crates) {
      if (!c.by) continue
      const { x, y } = this.at(c)
      c.body.x = x
      c.body.y = y
      const o = this.owner(c.by)
      if (!o) c.by = 0
      const scrub = this.map.parts.some(
        (p) => p.k === 'scrub' && x > p.x && x < p.x + p.w! && y > p.y && y < p.y + p.h!,
      )
      if (scrub && o) {
        const h = o.box === c.by ? o : o.echo!
        this.let(h, c, 0, 0)
        this.goHome(c)
      }
    }
  }

  // ── Light, orbs and sensors ─────────────────────────────────────────────────────────────────────────
  private beams() {
    const { parts } = this.map
    let any = false
    parts.forEach((p, i) => {
      if (p.k === 'sensor') this.state[i] = 0
      if (p.k === 'laser') any = true
    })
    if (!any) return
    const crates = this.crates.filter((c) => !c.by).map(blocker)
    const actors = this.list().flatMap((a) => [
      ...(a.pose.dead <= 0 && a.shield <= 0 ? [{ id: a.box, ...slim(a.pose) }] : []),
      ...(a.echo
        ? [{ id: a.echo.box, ...slim({ x: a.echo.x, y: a.echo.y, g: a.echo.flags & 3 }, 0.1) }]
        : []),
    ])
    parts.forEach((p, i) => {
      if (p.k !== 'laser') return
      this.state[i] = test(p.if, this.on) ? 1 : 0
      if (!this.state[i]) return
      const [dx, dy] = vectors[p.d!],
        b = beam(this.map, p.x + 0.5, p.y + 0.5, dx, dy, this.portal, this.boxes, crates, actors)
      if (b.actor !== undefined && b.actor < ids.echo) {
        const a = this.list().find((a) => a.box === b.actor)
        if (a) this.kill(a, 1)
      }
      if (b.cell) {
        const k = parts.findIndex((q) => q.k === 'sensor' && q.x === b.cell![0] && q.y === b.cell![1])
        if (k >= 0) this.state[k] = 1
      }
    })
  }
  private fly() {
    const { parts } = this.map
    parts.forEach((p, i) => {
      if (p.k !== 'orb') return
      const on = test(p.if, this.on)
      this.extra[i] = on ? this.extra[i] - dt : 0.4
      if (!on || this.extra[i] > 0) return
      this.extra[i] = p.t!
      const [dx, dy] = vectors[p.d!]
      this.orbs.push({
        id: this.serial++,
        x: p.x + 0.5 + dx * 0.85,
        y: p.y + 0.5 + dy * 0.85,
        vx: dx * p.s!,
        vy: dy * p.s!,
        age: 0,
        from: i,
      })
      this.emit('launch', p.x + 0.5 + dx * 0.6, p.y + 0.5 + dy * 0.6)
    })
    for (const o of this.orbs) {
      o.age += dt
      for (const vertical of [false, true]) {
        const v = vertical ? o.vy : o.vx
        if (!v) continue
        const x = o.x + (vertical ? 0 : v * dt),
          y = o.y + (vertical ? v * dt : 0),
          r = 0.26 * Math.sign(v),
          px = vertical ? x : x + r,
          py = vertical ? y + r : y
        const gate = this.portal.find((g) => {
          const { d, o: off } = across(g, x, y)
          return (
            g.to && Math.abs(off) < opening - 0.2 && d < 0.32 && d > -0.5 && o.vx * g.nx + o.vy * g.ny < 0
          )
        })
        if (gate) {
          o.x = x
          o.y = y
          if (across(gate, x, y).d <= 0) {
            const to = emerge(gate, gate.to!, x, y, 0.2, 0.05)
            ;[o.vx, o.vy] = through(gate, gate.to!, o.vx, o.vy)
            this.emit('pass', x, y, to.x, to.y)
            o.x = to.x
            o.y = to.y
          }
          break
        }
        const cx = Math.floor(px),
          cy = Math.floor(py)
        const wall =
          solidTile[cell(this.map, cx, cy)] ||
          this.boxes.some((b) => b.kind < 2 && Math.abs(b.x - px) < b.hw && Math.abs(b.y - py) < b.hh)
        if (!wall) {
          o.x = x
          o.y = y
          continue
        }
        const k = parts.findIndex((q) => q.k === 'catcher' && q.x === cx && q.y === cy)
        if (k >= 0) {
          this.state[k] = parts[k].t || 1
          o.age = 99
          this.emit('catch', px, py)
          break
        }
        if (vertical) o.vy = -o.vy
        else o.vx = -o.vx
        this.emit('ping', px, py)
      }
      if (o.age < 90)
        for (const a of this.actors.values())
          if (Math.abs(a.pose.x - o.x) < 0.48 && Math.abs(a.pose.y - o.y) < 0.8) this.kill(a, 2)
    }
    if (this.orbs.some((o) => o.age > 9))
      this.orbs = this.orbs.filter((o) => {
        if (o.age > 9 && o.age < 90) this.emit('fizz', o.x, o.y)
        return o.age <= 9
      })
  }
  private sense() {
    this.map.parts.forEach((p, i) => {
      if (p.k !== 'plate') return
      let n = 0
      const over = (x: number, foot: number) =>
        x > p.x - 0.15 && x < p.x + p.w! + 0.15 && foot > p.y - 0.15 && foot < p.y + 0.3
      for (const a of this.actors.values()) {
        if (a.pose.dead <= 0 && a.pose.on && a.pose.g === 0 && over(a.pose.x, a.pose.y - size.tall)) n++
        if (a.echo && over(a.echo.x, a.echo.y - size.tall)) n++
      }
      for (const c of this.crates)
        if (!c.by && over(c.body.x, c.body.y - (c.kind === 'ball' ? 0.33 : cubeHalf))) n++
      this.state[i] = n >= p.n! ? 1 : 0
    })
  }
  // Optional pads for two or more explorers. Holding them together takes ten seconds off the clock.
  // Their state is 0 asleep, 1 awake, 2 held and 3 done.
  private team() {
    const { pads, state } = this
    if (pads.length < 2 || state[pads[0]] === 3) return
    const crowd = this.list().filter((a) => !a.away),
      by = new Set<Actor>()
    for (const i of pads) {
      const p = this.map.parts[i],
        a =
          crowd.length > 1 &&
          crowd.find(
            ({ pose: q }) => q.dead <= 0 && Math.abs(q.x - p.x - 0.5) < 0.75 && q.y > p.y && q.y < p.y + 1.5,
          )
      state[i] = a ? 2 : crowd.length > 1 ? 1 : 0
      if (a) by.add(a)
    }
    if (by.size < 2 || by.size < Math.min(pads.length, crowd.length)) return
    this.time = Math.max(0, this.time - 10)
    for (const i of pads) {
      state[i] = 3
      this.emit('crew', this.map.parts[i].x + 0.5, this.map.parts[i].y)
    }
  }
  private hazards() {
    for (const a of this.actors.values()) {
      const p = a.pose
      if (p.dead > 0) continue
      const [hx, hy] = halfOf(p.g)
      if (
        !Number.isFinite(p.x + p.y + p.vx + p.vy) ||
        p.x < 0 ||
        p.y < 0 ||
        p.x > this.map.w ||
        p.y > this.map.h
      ) {
        this.release(a)
        this.spawn(a)
        continue
      }
      if (p.crush) {
        this.kill(a, 3)
        p.crush = 0
        continue
      }
      for (const [x, y] of [
        [p.x, p.y - hy],
        [p.x - hx * 0.6, p.y - hy],
        [p.x + hx * 0.6, p.y - hy],
        [p.x, p.y + hy],
      ]) {
        const code = cell(this.map, Math.floor(x), Math.floor(y)),
          deep = y - Math.floor(y)
        if ((code === tile.acid && deep < 0.72) || (code === tile.spikes && deep < 0.5)) {
          this.kill(a, code === tile.acid ? 0 : 4)
          break
        }
      }
      if (p.dead > 0) continue
      this.map.parts.forEach((q, i) => {
        if (q.k === 'check' && Math.abs(q.x + 0.5 - p.x) < 0.9 && p.y > q.y - 0.2 && p.y < q.y + 2.2) {
          const spot = center(q)
          if (a.spot.x !== spot.x || a.spot.y !== spot.y) {
            a.spot = spot
            this.state[i] = 1
            this.emit('check', spot.x, q.y, a.slot)
          }
        }
        if (q.k === 'duck' && !this.state[i] && Math.hypot(q.x + 0.5 - p.x, q.y + 0.4 - p.y) < 0.95) {
          this.state[i] = 1
          a.duck = true
          this.emit('duck', q.x + 0.5, q.y + 0.4, a.slot)
        }
      })
    }
  }
  private leave() {
    const e = this.exit
    if (!e || this.done) return
    const all = this.list().filter((a) => !a.away)
    for (const a of all)
      a.inside =
        a.pose.dead <= 0 &&
        a.pose.x > e.x &&
        a.pose.x < e.x + e.w! &&
        a.pose.y > e.y - 0.2 &&
        a.pose.y < e.y + e.h!
    const inside = all.filter((a) => a.inside).length
    if (!inside) {
      this.gather = 0
      return
    }
    this.gather = this.gather > 0 ? this.gather - dt : 25
    if (inside === all.length || this.gather <= 0) {
      this.done = true
      this.gather = 0
      this.emit('exit', e.x + e.w! / 2, e.y + 1)
    }
  }
}
export const center = (p: Part) => ({ x: p.x + 0.5, y: p.y + size.tall + 0.01 })
export const round = (n: number) => Math.round(n * 1000) / 1000
const blocker = (c: Crate) => {
  const { hw, hh } = extent(c)
  return { x: c.body.x, y: c.body.y, hx: hw, hy: hh, mirror: c.kind === 'mirror' ? c.flip : 0 }
}
// Echoes stick out a little, so a friend beside one is safe from its beam.
const slim = (p: { x: number; y: number; g: number }, more = 0) => {
  const [hx, hy] = halfOf(p.g)
  return { x: p.x, y: p.y, hx: hx * 0.8 + more, hy: hy * 0.94 + more }
}
