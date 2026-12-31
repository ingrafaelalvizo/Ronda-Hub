// A patient scripted mechanic. It plays through the same messages as a person, at hand speeds a person reaches,
// so the tests can prove that every order fits the clock.
import { kinds, machines, slots, sockets, type V3 } from './data'
import { hint, plan, type Task } from './plan'
import {
  blockPos,
  boltPos,
  fillPos,
  leadPos,
  machinePos,
  mounted,
  partPos,
  slotPos,
  socketPos,
  splitBolt,
  type State,
} from './rules'
import type { Sim } from './sim'
import { blocked, speeds } from './walk'

const dt = 1 / 60
export type Pace = { hands: number; think: number }
export class Bot {
  private seq = 0
  private run: Generator<void>
  log: string[] = []
  constructor(
    readonly sim: Sim,
    readonly id: string,
    readonly pace: Pace = { hands: 1, think: 0.35 },
    readonly skip: (t: Task) => boolean = () => false,
  ) {
    this.run = this.play()
  }
  get s(): State {
    return this.sim.s
  }
  get me() {
    return this.s.crew[this.id]
  }
  step() {
    this.run.next()
  }
  private do = (...o: unknown[]) => this.sim.message(this.id, { type: 'm', s: ++this.seq, o })
  private *wait(t: number) {
    for (let i = 0; i < t / dt; i++) yield
  }
  private route(goal: (x: number, z: number) => boolean) {
    const g = 0.2,
      key = (x: number, z: number) => x + ',' + z,
      from = [Math.round(this.me.x / g), Math.round(this.me.z / g)],
      back = new Map<string, string>([[key(from[0], from[1]), '']]),
      queue = [from]
    for (let i = 0; i < queue.length && i < 6000; i++) {
      const [x, z] = queue[i]
      if (goal(x * g, z * g)) {
        const path: [number, number][] = []
        for (let k = key(x, z); k; k = back.get(k)!)
          path.unshift(k.split(',').map((v) => +v * g) as [number, number])
        return path
      }
      for (const [a, b] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
        [1, 1],
        [1, -1],
        [-1, 1],
        [-1, -1],
      ]) {
        const k = key(x + a, z + b)
        if (back.has(k) || blocked(this.s, (x + a) * g, (z + b) * g, 0.3)) continue
        back.set(k, key(x, z))
        queue.push([x + a, z + b])
      }
    }
  }
  private *go(p: V3, n: V3 = [0, 1, 0], near = 1.45) {
    const good = (x: number, z: number) => {
      const dx = x - p[0],
        dz = z - p[2],
        d = Math.hypot(dx, dz)
      return d < near && dx * n[0] + dz * n[2] >= Math.hypot(n[0], n[2]) * d * 0.25
    }
    if (good(this.me.x, this.me.z)) return this.face(p)
    const path = this.route(good)
    if (!path) throw Error(`No way to ${p.map((v) => v.toFixed(2))} with lift ${this.s.lift}`)
    for (const [x, z] of path) {
      let far = Math.hypot(x - this.me.x, z - this.me.z)
      while (far > 0.02) {
        const k = Math.min(1, (speeds[this.me.role] * 0.85 * dt) / far)
        this.sim.message(this.id, {
          type: 'p',
          p: [this.me.x + (x - this.me.x) * k, this.me.z + (z - this.me.z) * k, 0, 0, 0],
        })
        yield
        const now = Math.hypot(x - this.me.x, z - this.me.z)
        if (now >= far) return
        far = now
      }
    }
    this.face(p)
  }
  private face(p: V3) {
    this.sim.message(this.id, {
      type: 'p',
      p: [this.me.x, this.me.z, Math.atan2(this.me.x - p[0], this.me.z - p[2]), -0.6, 0],
    })
  }
  private value(id: string) {
    const s = this.s
    if (id in s.bolts || /:\d$/.test(id)) return s.bolts[id] ?? 0
    return {
      lift: s.lift,
      drop: s.lift,
      winch: s.hook,
      rail: s.u,
      hood: s.hood,
      key: s.key,
      cama: s.cam.a,
      camb: s.cam.b,
    }[id]!
  }
  // Move a control at a believable speed until it arrives.
  private *move(
    id: string,
    to: number,
    rate: number | ((v: number) => number),
    until: () => boolean = () => false,
  ) {
    this.do('use', id)
    let stuck = 0,
      before = this.value(id)
    while (Math.abs(this.value(id) - to) > 0.002 && !until() && stuck < 60) {
      for (let i = 0; i < 3; i++) yield
      const v = this.value(id),
        r = (typeof rate === 'number' ? rate : rate(v)) * this.pace.hands * dt * 3
      this.do('val', id, v + Math.min(r, Math.max(-r, to - v)))
      stuck = this.value(id) === before ? stuck + 1 : 0
      before = this.value(id)
    }
    this.do('free')
  }
  private toolIn(k: string) {
    return this.s.parts[this.me.held]?.k === k
  }
  private *tool(k: string) {
    if (this.toolIn(k)) return
    const loop = this.me.belt.findIndex((id) => this.s.parts[id]?.k === k)
    if (loop >= 0) {
      if (this.me.held && !['ratchet', 'gun', 'hammer'].includes(this.s.parts[this.me.held].k))
        yield* this.put()
      this.do('stow', loop)
      yield* this.wait(0.25)
      return
    }
    yield* this.put()
    const own = Object.entries(this.s.parts).filter(([, p]) => p.k === k && (!p.by || p.stuck)),
      [id, p] = own.find(([, q]) => q.by === this.id) ?? own[0] ?? ['']
    if (!p) return yield* this.wait(0.3)
    if (!p.by) yield* this.go(partPos(this.s, id))
    this.do('grab', id)
    yield* this.wait(0.35)
  }
  // Free the hands: tools go on the belt or stay, parts fall next to the mechanic.
  private *put() {
    const p = this.s.parts[this.me.held]
    if (this.me.lead) this.do('loose')
    if (!p) return
    const loop = ['ratchet', 'gun', 'hammer'].includes(p.k) ? this.me.belt.indexOf('') : -1
    if (loop >= 0) this.do('stow', loop)
    else {
      const inside = Math.abs(this.me.x) < 1.6 && this.me.z > -2.4 && this.me.z < 2.6,
        side = this.me.x < 0 ? -1 : 1
      this.do('drop', this.me.x + (inside ? side * 0.5 : 0), 0.9, this.me.z, inside ? side : 0, 0, 0)
    }
    yield* this.wait(0.3)
  }
  private *play(): Generator<void> {
    for (;;) {
      yield
      if (this.s.phase !== 'work') {
        if (this.s.t > 1.6) this.sim.message(this.id, { type: 'ready' })
        continue
      }
      const list = plan(this.s, true),
        t = this.pick(list)
      if (!t) {
        yield* this.wait(0.3)
        continue
      }
      this.log.push(`${(this.s.limit - this.s.left).toFixed(1)} ${t.text}`)
      yield* this.wait(this.log.at(-2)?.endsWith(t.text) ? this.pace.think * 0.5 : this.pace.think)
      yield* this.work(t)
    }
  }
  private pick(list: Task[]) {
    const others = Object.values(this.s.crew).filter((c) => c.id !== this.id)
    const open = list.filter(
      (t) => !this.skip(t) && !others.some((c) => c.use === t.id || c.held === t.id || c.lead === t.id),
    )
    return hint(this.s, this.me, open)
  }
  private *work(t: Task): Generator<void> {
    const s = this.s
    if (t.do === 'wait' || t.do === 'find') return yield* this.wait(0.3)
    if (t.do === 'out' || t.do === 'tight') {
      const [key, i] = splitBolt(t.id),
        d = slots[key]
      if (d.hand) yield* this.put()
      else yield* this.tool('ratchet')
      yield* this.go(boltPos(s, key, i), d.bolts[i].n)
      const turns = (v: number) => (d.hand ? 1 : v < 1 ? 1 : t.do === 'out' ? 1.5 : 0.62)
      return yield* this.move(t.id, t.do === 'out' ? 0 : t.to!, turns)
    }
    if (t.do === 'hit') {
      yield* this.tool('hammer')
      yield* this.go(partPos(s, t.id), slots[s.parts[t.id].at].n)
      this.do('hit', t.id)
      return yield* this.wait(0.4)
    }
    if (t.do === 'grab') {
      yield* this.put()
      yield* this.go(partPos(s, t.id), slots[t.at!].n)
      this.do('grab', t.id)
      return yield* this.wait(0.5)
    }
    if (t.do === 'clear') {
      const p = s.parts[t.id]
      if (this.me.held !== t.id) {
        yield* this.put()
        yield* this.go(partPos(s, t.id))
        this.do('grab', t.id)
        yield* this.wait(0.35)
      }
      if (kinds[p.k].tool) return yield* this.put()
      yield* this.go([this.me.x < 0 ? -2.2 : 2.2, 0, Math.min(2.6, this.me.z)], [0, 1, 0], 0.5)
      return yield* this.put()
    }
    if (t.do === 'place') {
      if (this.me.held !== t.id) {
        yield* this.put()
        yield* this.go(partPos(s, t.id))
        this.do('grab', t.id)
        yield* this.wait(0.45)
      }
      if (this.me.held !== t.id) return
      yield* this.go(slotPos(s, t.at!), slots[t.at!].n)
      this.do('place', t.at)
      return yield* this.wait(0.5)
    }
    if (t.do === 'pull') {
      yield* this.put()
      yield* this.go(leadPos(s, t.id))
      this.do('pull', t.id)
      yield* this.wait(0.45)
      this.do('loose')
      return
    }
    if (t.do === 'plug') {
      const to = socketPos(s, t.at!)
      if (this.me.lead !== t.id) {
        yield* this.put()
        yield* this.go(leadPos(s, t.id))
        this.do('pull', t.id)
        yield* this.wait(0.35)
      }
      yield* this.go(to, sockets[t.at!].n)
      if (t.id === 'hook') yield* this.move('rail', to[0], 2)
      this.do('plug', t.at)
      return yield* this.wait(0.45)
    }
    if (t.do === 'pour') {
      yield* this.tool(t.id)
      const at = fillPos(s, t.id as 'oil' | 'cool', mounted(s))
      yield* this.go(at)
      yield* this.wait(0.5)
      const level = () => (t.id === 'oil' ? this.s.oil[mounted(this.s) as 'a'] : this.s.cool)
      while (level() < t.to! && this.toolIn(t.id)) {
        for (let i = 0; i < 3; i++) yield
        this.do('pour', t.id, 0.2 * dt * 3)
      }
      return
    }
    // Machines.
    yield* this.put()
    const m = t.id.startsWith('cam') ? 'camb' : t.id
    if (m === 'rail') yield* this.go(blockPos(s, s.load || 'a'))
    else yield* this.go(machinePos(s, m), machines[m]?.n ?? [0, 0, 1], m === 'hood' ? 2 : 1.45)
    const rates: Record<string, number> = {
      lift: 0.38,
      drop: 0.6,
      winch: 0.36,
      rail: 1,
      hood: 1.4,
      camb: 7,
      key: 1,
    }
    const was = { ...this.s.parts[s.load] }
    if (m === 'rail') {
      // Walk along with the engine.
      while (Math.abs(this.s.u - t.to!) > 0.01) {
        const before = this.s.u
        yield* this.go(blockPos(this.s, this.s.load), [0, 1, 0], 1.6)
        yield* this.move('rail', before + Math.min(0.4, Math.max(-0.4, t.to! - before)), rates.rail)
        if (this.s.u === before) return
      }
      return
    }
    yield* this.move(
      m,
      t.to!,
      rates[m],
      () => m === 'winch' && !!s.load && t.to! < this.s.hook + 0.2 && !!this.s.parts[s.load]?.at && !was.at,
    )
  }
}
