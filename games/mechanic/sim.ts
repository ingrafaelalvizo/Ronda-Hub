// The shift: one broken car after another. Owns the clock, the crew jobs, loose physics and fluids.
import { inks, rng } from '../common/net'
import {
  carNames,
  corners,
  everyVerb,
  fills,
  furniture,
  jobs,
  kinds,
  kitAt,
  leadIds,
  leads,
  levels,
  owners,
  paints,
  propsAt,
  railZ,
  reach,
  room,
  slotNames,
  slots,
  sockets,
  stand,
  stockAt,
  styles,
  tables,
  toolsAt,
  torques,
  type Class,
  type JobId,
  type Kind,
  type Level,
  type V3,
} from './data'
import { headlines, verdict, type Verdict } from './inspect'
import { hint, plan, type Task } from './plan'
import {
  act,
  blockPos,
  boltPos,
  boltsOf,
  coast,
  engineKeys,
  fillPos,
  filled,
  hosesShut,
  leadPos,
  machinePos,
  mounted,
  partPos,
  slotPos,
  socketPos,
  specs,
  splitBolt,
  sumpOpen,
  touch,
  type Crew,
  type Fx,
  type Op,
  type Part,
  type State,
} from './rules'
import { blocked, speeds } from './walk'

const introTime = 6,
  driveTime = 16,
  reportTime = 30
export type Done = {
  name: string
  owner: string
  paint: number
  verdict: Verdict
  used: number
  limit: number
}
export type Note = { n: number; text: string; tone?: 'good' | 'bad' | 'info' }
export type View = Omit<State, 'crew'> & {
  crew: Record<string, Crew>
  spec: State['spec']
  read: boolean
  scan: string[] // hidden faults, only for the goggles
  diagnostics?: string[]
  pins?: import('./inspect').Pin[]
  hint?: Task
  notes: Note[]
  done: Done[]
  money: number
  best: number
  station: number
  ack: number
}
export const crewFactor = (n: number) => [1, 1, 0.92, 0.82, 0.76, 0.72, 0.7][Math.min(6, Math.max(1, n))]
export const estimate = (list: JobId[]) => 24 + list.reduce((a, j) => a + jobs[j].secs, 0)
export const limitFor = (list: JobId[], level: Level, n: number) =>
  Math.round((estimate(list) * levels[level].slack * crewFactor(n)) / 5) * 5

// Which jobs roll in, from an easy opener to the engine swap at the end.
export function schedule(seed: number, of: number): JobId[][] {
  const r = rng(seed),
    shuffle = <T>(l: T[]) =>
      l
        .map((v) => [r(), v] as const)
        .sort((a, b) => a[0] - b[0])
        .map((v) => v[1])
  const gentle = shuffle<JobId>(['battery', 'tyre', 'belt', 'plugs']),
    rest = shuffle<JobId>(['brakes', 'radiator', 'oil', 'exhaust', ...gentle.slice(2)]),
    extra = shuffle<JobId>(['tyre', 'battery', 'exhaust'])
  const finale: JobId[] = ['engine', ...extra.slice(0, of > 1 ? 1 : 0)]
  if (of === 1) return [finale]
  const small = gentle.slice(0, 2)
  if (of === 3) return [small, rest.slice(0, 3), finale]
  return [
    small,
    rest.slice(0, 2),
    rest.slice(2, 4),
    [...rest.slice(4, 6), extra[2]].filter((v, i, l) => l.indexOf(v) === i),
    finale,
  ]
}

const loose = (k: Kind, p: V3, o: Partial<Part> = {}): Part => ({
  k,
  at: '',
  by: '',
  x: p[0],
  y: p[1],
  z: p[2],
  a: 0,
  vx: 0,
  vy: 0,
  vz: 0,
  still: 1,
  ...o,
})
const fixed = (k: Kind, at: string, o: Partial<Part> = {}): Part => ({
  k,
  at,
  by: '',
  x: 0,
  y: 0,
  z: 0,
  a: 0,
  vx: 0,
  vy: 0,
  vz: 0,
  ...o,
})
export function broughtIn(
  seed: number,
  n: number,
  of: number,
  list: JobId[],
  level: Level,
  crew: Record<string, Crew>,
): State {
  const r = rng(seed * 31 + n * 977 + 5),
    pick = <T>(l: readonly T[]) => l[Math.floor(r() * l.length)],
    style = styles[(n + Math.floor(r() * 3)) % 3],
    has = (j: JobId) => list.includes(j),
    rules = levels[level]
  const s: State = {
    phase: 'intro',
    t: 0,
    left: 0,
    limit: 0,
    level,
    zone: rules.zone,
    n,
    of,
    car: {
      seed: Math.floor(r() * 1e6),
      style,
      name: pick(carNames[style]),
      paint: paints[(n * 3 + Math.floor(r() * 5)) % paints.length],
      owner: pick(owners),
      says: list.map((j) => pick(jobs[j].says)),
      maybe: list.map((j) => jobs[j].maybe),
      pay: list.reduce((a, j) => a + jobs[j].pay, 0),
    },
    jobs: list,
    paintwork: '',
    mods: { motor: '', spill: '', wing: false, neon: false, exhaust: false, last: -2 },
    lift: 0,
    u: -1.9,
    hook: 2.3,
    load: '',
    hood: 0,
    key: 0,
    cam: { a: 0, b: (0.25 + r() * 0.5) * Math.PI * 2 - Math.PI },
    camTo: 0,
    oil: { a: 0.92, b: 0 },
    old: has('oil'),
    cool: has('radiator') ? 0.35 : 0.95,
    puddles: [],
    parts: {},
    bolts: {},
    leads: {},
    fire: [0, 1, 2, 3],
    spec: specs(r),
    waste: [],
    crew,
  }
  s.camTo = (Math.floor(r() * 4) * Math.PI) / 2
  if (Math.abs(Math.atan2(Math.sin(s.cam.b - s.camTo), Math.cos(s.cam.b - s.camTo))) < 0.7) s.cam.b += 2
  for (let i = 3; i > 0; i--) {
    const j = Math.floor(r() * (i + 1))
    ;[s.fire[i], s.fire[j]] = [s.fire[j], s.fire[i]]
  }
  const seen = rules.seen ? ({ seen: 1 } as const) : {},
    worn = { bad: 1, ...seen } as const
  const flat = pick(corners),
    brake = pick(['FL', 'FR'] as const)
  for (const key of slotNames) {
    const d = slots[key]
    if (!d.accepts || key.startsWith('b.') || key === 'engine') continue
    let o: Partial<Part> = {}
    if (has('tyre') && key === 'wheel' + flat) o = worn
    if (has('brakes') && (key === 'pads' + brake || key === 'disc' + brake))
      o = { ...worn, ...(key[0] === 'd' ? { rust: 3 } : {}) }
    if (has('battery') && key === 'battery') o = worn
    if (has('radiator') && key === 'radiator') o = worn
    if (has('exhaust') && key === 'muffler') o = { ...worn, rust: 4 }
    if (has('belt') && key === 'a.belt') o = worn
    if (has('oil') && key === 'a.filter') o = worn
    if (has('plugs') && key.startsWith('a.plug')) o = worn
    s.parts[key.replace('a.', 'a-')] = fixed(d.accepts, key, o)
  }
  s.parts.a = fixed('block', 'engine', has('engine') ? worn : {})
  for (const key of slotNames)
    if (!key.startsWith('b.'))
      for (const b of boltsOf(key)) s.bolts[b] = slots[key].hand ? 1.05 : 1 + s.spec[slots[key].cls] / 120
  for (const l of leadIds) {
    const home = leads[l].home
    s.leads[l] = {
      at:
        l === 'hook' || l === 'scanner'
          ? ''
          : l[0] === 'w'
            ? `a.w${s.fire[Number(l[1]) - 1] + 1}`
            : home[0] === '.'
              ? 'a' + home
              : home,
      by: '',
    }
  }
  for (const [k, at] of Object.entries(stockAt))
    at.forEach((p, i) => (s.parts[`${k}+${i}`] = loose(k as Kind, p, { fresh: 1 })))
  if (has('engine')) {
    s.parts.b = { ...fixed('block', 'stand'), x: stand.x, y: stand.y, z: railZ }
    for (const [k, at] of Object.entries(kitAt))
      at.forEach((p, i) => (s.parts[`b-${k}${i}`] = loose(k as Kind, p)))
    s.parts['b-filter'] = fixed('filter', 'b.filter')
    for (const k of engineKeys) for (const b of boltsOf('b.' + k)) s.bolts[b] = 0
    s.bolts['b.filter:0'] = 1.05
    s.bolts['b.sump:0'] = 1 + s.spec.sump / 120
  }
  toolsAt.forEach(([k, p], i) => (s.parts['t' + i] = loose(k, p, { a: i })))
  for (const [k, p] of Object.entries(propsAt))
    s.parts[k] = loose(k as Kind, p, { a: k === 'brush' ? Math.PI / 2 : k === 'cat' ? -0.3 : 0 })
  s.parts.cone2 = loose('cone', [-3.05, 0.265, 5.15])
  // Something the customer did not mention.
  if (r() < rules.extra) {
    const wheel = pick(corners.filter((c) => c !== flat && c !== brake))
    if (r() < 0.6) s.bolts[`wheel${wheel}:${Math.floor(r() * 4)}`] = 1.12
    else if (!has('oil')) s.bolts['a.sump:0'] = has('engine') ? s.bolts['a.sump:0'] : 1.04
    else s.cool = 0.4
  }
  return s
}

export class Sim {
  s: State
  time = 0
  done: Done[] = []
  over = false
  private plan: JobId[][]
  private notes: Note[] = []
  private count = 0
  private order: string[] = []
  private locating = new Set<string>()
  private acks: Record<string, number> = {}
  private last: Record<string, Record<string, number>> = {}
  private moved: Record<string, number> = {}
  private tasks: Task[] = []
  private hints: Record<string, Task | undefined> = {}
  private think = 0
  private station = 0
  private roled: boolean
  private spun = 0
  constructor(
    readonly seed: number,
    readonly opts: { shift?: unknown; level?: unknown; roles?: unknown },
    private emit: (event: unknown, to?: string) => void = () => {},
    public best = 0,
  ) {
    const of = [1, 3, 5].includes(Number(opts.shift)) ? Number(opts.shift) : 3
    this.plan = schedule(seed, of)
    this.roled = opts.roles !== 'off'
    this.s = broughtIn(seed, 0, of, this.plan[0], this.level, {})
  }
  get level(): Level {
    return this.opts.level === 'easy' || this.opts.level === 'hard' ? this.opts.level : 'normal'
  }
  get money() {
    return this.done.reduce((a, d) => a + d.verdict.pay, 0)
  }
  note(text: string, tone?: Note['tone']) {
    this.notes = [...this.notes.slice(-5), { n: ++this.count, text, tone }]
  }

  // ---- Crew ----
  join(id: string, name: string) {
    if (this.s.crew[id]) return
    this.order.push(id)
    const i = this.order.length - 1
    this.s.crew[id] = {
      id,
      name: name.slice(0, 24),
      role: 'all',
      verbs: everyVerb,
      color: inks[(this.spun + i) % inks.length],
      x: 2.4 - (i % 3) * 2.2,
      z: 4.6 - Math.floor(i / 3) * 0.5,
      yaw: 0,
      pitch: 0,
      low: false,
      held: '',
      lead: '',
      belt: ['', '', ''],
      use: '',
      shook: 4,
      ready: false,
    }
    this.spun++
    this.acks[id] = 0
    this.last[id] = {}
    this.cast(false)
    if (this.time > 1) this.note(`${name.slice(0, 24)} joined the crew`, 'info')
  }
  leave(id: string) {
    const c = this.s.crew[id]
    if (!c) return
    this.empty(c, true)
    const before = crewFactor(this.order.length)
    this.order = this.order.filter((q) => q !== id)
    delete this.s.crew[id]
    delete this.acks[id]
    this.locating.delete(id)
    delete this.last[id]
    delete this.hints[id]
    // Fewer hands get the matching share of extra time.
    if (this.s.phase === 'work' && this.order.length) this.s.left *= crewFactor(this.order.length) / before
    this.cast(false)
    if (this.order.length) this.note(`${c.name} left. Their job moves on`, 'info')
  }
  private empty(c: Crew, all = false) {
    const s = this.s
    if (c.lead) s.leads[c.lead].by = ''
    c.lead = c.use = ''
    for (const [id, p] of Object.entries(s.parts)) {
      if (p.by !== c.id) continue
      if (!all && c.belt.includes(id)) continue
      Object.assign(p, { by: '', x: c.x, y: 1, z: c.z, vx: 0, vy: 0, vz: 0 })
      delete p.still
      delete p.stuck
      if (c.belt.includes(id)) this.home(p)
    }
    c.held = ''
    if (all) c.belt = ['', '', '']
    touch(s)
  }
  private home(p: Part) {
    const at = propsAt[p.k] ?? toolsAt.find((t) => t[0] === p.k)?.[1]
    if (at) Object.assign(p, { x: at[0], y: at[1] + 0.05, z: at[2] })
  }
  // Hand out the jobs. A new car turns the wheel, otherwise people keep what they have if they can.
  private cast(rotate: boolean) {
    const crew = this.order.map((id) => this.s.crew[id]),
      n = Math.min(6, crew.length)
    if (!n) return
    const table = this.roled ? tables[n] : [tables[1][0]]
    if (table.length === 1) {
      for (const c of crew) Object.assign(c, { role: 'all', verbs: everyVerb })
      return
    }
    const seats = [...table],
      give = (c: Crew, [role, ...verbs]: (typeof table)[number]) => {
        const held = kinds[this.s.parts[c.held]?.k]
        if (c.role !== role) this.emit({ type: 'role' }, c.id)
        c.role = role
        c.verbs = verbs
        // Hands let go of what the new job may not touch.
        if (
          (held && !held.prop && !verbs.includes(held.verb)) ||
          (c.lead && c.lead !== 'scanner' && !verbs.includes('wire'))
        )
          this.empty(c)
      }
    if (rotate) return crew.forEach((c, i) => give(c, seats[(i + this.s.n) % n] ?? seats[0]))
    const open: Crew[] = []
    for (const c of crew) {
      const i = seats.findIndex((q) => q[0] === c.role)
      if (i >= 0) give(c, seats.splice(i, 1)[0])
      else open.push(c)
    }
    open.forEach((c) => give(c, seats.shift() ?? table[0]))
  }

  // ---- Input. Everything here may come from a hostile client ----
  message(id: string, d: Record<string, unknown>) {
    const s = this.s,
      c = s.crew[id]
    if (!c) return
    if (d.type === 'p') return this.pose(c, d.p)
    if (d.type === 'locate' && s.phase === 'work') {
      if (d.on === true) this.locating.add(id)
      else this.locating.delete(id)
      return
    }
    if (d.type === 'custom' && d.n === s.n && s.phase === 'work') return this.customize(c, d.key)
    if (d.type === 'ready') {
      if (s.phase === 'drive' || s.phase === 'report' || s.phase === 'intro') c.ready = true
      return
    }
    if (d.type === 'radio') {
      this.station = (this.station + 1) % 4
      return
    }
    if (d.type === 'ping') return this.ping(c, typeof d.id === 'string' ? d.id.slice(0, 40) : '', d.p)
    if (d.type === 'found') {
      const p = typeof d.id === 'string' ? s.parts[d.id] : undefined
      if (!p?.bad || p.seen || s.phase !== 'work' || !Object.hasOwn(s.parts, d.id as string)) return
      if ((kinds[p.k].hidden && !c.verbs.includes('xray')) || !this.near(c, partPos(s, d.id as string)))
        return
      p.seen = 1
      this.note(
        `${this.order.length > 1 ? c.name + ' found' : 'Found'}: ${wear[p.k] ?? 'broken part'}`,
        'bad',
      )
      this.fx('found', partPos(s, d.id as string))
      return
    }
    if (d.type !== 'm' || !Array.isArray(d.o)) return
    const seq = d.s
    if (typeof seq !== 'number' || !Number.isSafeInteger(seq) || seq <= this.acks[id]) return
    this.acks[id] = seq
    if (s.phase !== 'work') return
    const op = this.check(c, d.o)
    if (!op) return
    const why = act(s, id, op, (k, at, note) => this.fx(k, at, note, id))
    if (why) this.emit({ type: 'no', why, op: op[0] }, id)
    if (s.key >= 1) this.drive()
  }
  private customize(c: Crew, key: unknown) {
    const s = this.s,
      m = s.mods,
      e = mounted(s)
    if (s.t - m.last < 0.24) return
    const at = slotPos(s, 'engine')
    let message = '',
      fx = 'fit'
    if (key === 'motor') {
      if (!e) return this.emit({ type: 'no', why: 'Mount an engine first' }, c.id)
      m.motor = m.motor === e ? '' : e
      message = m.motor ? 'fitted a sport motor · Faster on a clean drive' : 'restored the stock motor'
      fx = m.motor ? 'rev' : 'fit'
    } else if (key === 'wing' || key === 'exhaust' || key === 'neon') {
      m[key] = !m[key]
      message =
        (m[key] ? 'fitted ' : 'removed ') +
        { wing: 'the rear wing', neon: 'underglow', exhaust: 'flame pipes' }[key]
    } else if (key === 'oil' || key === 'cool') {
      if (key === 'oil' && !e) return
      if (m.spill) return
      m.spill = key
      message =
        'poured gas into the ' + (key === 'oil' ? 'oil filler' : 'radiator') + ' · Flush before driving!'
      fx = 'kaboom'
    } else if (key === 'flush' && m.spill) {
      m.spill = ''
      message = 'flushed the fuel spill'
      fx = 'wash'
    } else if (key === 'rev' && e) {
      fx = m.spill ? 'kaboom' : 'rev'
      if (s.t - m.last < 1.1) return
    } else return
    m.last = s.t
    if (message) this.note(c.name + ' ' + message, m.spill ? 'bad' : 'info')
    this.fx(fx, at, m.motor ? 'sport' : 'stock')
  }
  private near = (c: Crew, p: V3) => Math.hypot(p[0] - c.x, p[2] - c.z) < reach + 0.35
  private check(c: Crew, o: unknown[]): Op | undefined {
    const s = this.s,
      n = (i: number, lo: number, hi: number) =>
        typeof o[i] === 'number' && Number.isFinite(o[i]) ? Math.min(hi, Math.max(lo, o[i])) : undefined,
      str = (i: number, of: object) =>
        typeof o[i] === 'string' && Object.hasOwn(of, o[i]) ? o[i] : undefined
    switch (o[0]) {
      case 'paint':
        if (
          !o.slice(1, 6).every(Number.isInteger) ||
          o.length !== 6 ||
          Math.abs(c.x) > 3.5 ||
          Math.abs(c.z) > 4.9
        )
          return
        return o as Op
      case 'wash':
      case 'play':
        return [o[0]]
      case 'grab':
      case 'hit': {
        const id = str(1, s.parts)
        if (!id) return
        const p = s.parts[id],
          holder = p.by ? s.crew[p.by] : undefined
        return this.near(c, holder ? [holder.x, 1, holder.z] : partPos(s, id)) ? [o[0], id] : undefined
      }
      case 'place': {
        const id = str(1, slots)
        return id && (!slots[id].engine || s.parts[id[0]]) && this.near(c, slotPos(s, id))
          ? ['place', id]
          : undefined
      }
      case 'drop': {
        const v = [n(1, -9, 9), n(2, 0, 3), n(3, -9, 9), n(4, -12, 12), n(5, -12, 12), n(6, -12, 12)]
        return v.every((q) => q !== undefined) ? (['drop', ...v] as Op) : undefined
      }
      case 'stow': {
        const i = n(1, 0, 2)
        return i === undefined ? undefined : ['stow', Math.floor(i)]
      }
      case 'pull': {
        const id = str(1, leads)
        return id && this.near(c, leadPos(s, id)) ? ['pull', id] : undefined
      }
      case 'plug': {
        const id = str(1, sockets)
        return id && (!sockets[id].engine || s.parts[id[0]]) && this.near(c, socketPos(s, id))
          ? ['plug', id]
          : undefined
      }
      case 'pour': {
        const id = str(1, fills) as 'oil' | 'cool' | undefined,
          v = n(2, 0, 0.06)
        if (!id || v === undefined || !this.near(c, fillPos(s, id, mounted(s) || 'a'))) return
        const now = this.time,
          before = this.last[c.id].pour ?? now - 0.05
        this.last[c.id].pour = now
        return ['pour', id, Math.min(v, (now - before) * 0.4 + 0.012)]
      }
      case 'loose':
      case 'free':
      case 'shake':
        return [o[0]]
      case 'use':
        return typeof o[1] === 'string' ? ['use', o[1].slice(0, 20)] : undefined
      case 'val':
        return this.limit(c, o[1], n(2, -20, 20))
    }
  }
  // Hands have a top speed. Values that jump further get cut to what was possible.
  private limit(c: Crew, id: unknown, v?: number): Op | undefined {
    const s = this.s
    if (typeof id !== 'string' || v === undefined || id.length > 20) return
    let now: number, fast: number, at: V3 | undefined
    if (/^[\w.]+:\d$/.test(id)) {
      const [key, i] = splitBolt(id)
      if (!Object.hasOwn(slots, key) || !slots[key].bolts[i] || (slots[key].engine && !s.parts[key[0]]))
        return
      now = s.bolts[id] ?? 0
      if (now === 9) return
      fast = 5
      at = boltPos(s, key, i)
    } else if (id === 'cama' || id === 'camb') {
      if (!s.parts[id[3]]) return
      now = s.cam[id[3] as 'a' | 'b']
      v = now + Math.atan2(Math.sin(v - now), Math.cos(v - now))
      fast = 40
      at = blockPos(s, id[3])
    } else {
      const rates: Record<string, [number, number]> = {
        lift: [s.lift, 1.1],
        drop: [s.lift, 1.1],
        winch: [s.hook, 1.1],
        rail: [s.u, c.lead === 'hook' ? 5 : 2.2],
        hood: [s.hood, 3],
        key: [s.key, 1.6],
      }
      if (!Object.hasOwn(rates, id)) return
      ;[now, fast] = rates[id]
      at = id === 'rail' ? [s.u, 1, railZ] : machinePos(s, id)
      if (id === 'rail' && c.lead === 'hook') at = undefined
    }
    if (at && !this.near(c, at)) return
    const t = this.time,
      before = this.last[c.id][id] ?? t - 0.12
    this.last[c.id][id] = t
    const most = fast * Math.min(0.5, t - before + 0.03)
    return ['val', id, now + Math.min(most, Math.max(-most, v - now))]
  }
  private pose(c: Crew, p: unknown) {
    if (
      !Array.isArray(p) ||
      p.length < 5 ||
      !p.slice(0, 5).every((v) => typeof v === 'number' && Number.isFinite(v))
    )
      return
    const [x, z, yaw, pitch, low] = p as number[],
      t = this.time,
      far = Math.hypot(x - c.x, z - c.z),
      may = speeds[c.role] * 1.5 * Math.min(0.6, t - (this.moved[c.id] ?? t - 0.1)) + 0.3
    this.moved[c.id] = t
    c.yaw = yaw % (Math.PI * 2)
    c.pitch = Math.max(-1.55, Math.min(1.55, pitch))
    c.low = !!low
    if (far > may || blocked(this.s, x, z, 0.15)) {
      if (far > 0.5) this.emit({ type: 'back', x: c.x, z: c.z }, c.id)
      return
    }
    c.x = x
    c.z = z
  }
  // A ping shouts what the caller is looking at. The manual holder calls out the numbers.
  private ping(c: Crew, id: string, p: unknown) {
    if (!Array.isArray(p) || p.length !== 3 || !p.every((v) => typeof v === 'number' && Math.abs(v) < 40))
      return
    if (this.time - (this.last[c.id].ping ?? -9) < 0.7) return
    this.last[c.id].ping = this.time
    const s = this.s
    let text = 'Here!'
    const [kind, key] = [id.slice(0, 2), id.slice(2)],
      read = c.verbs.includes('read')
    if (kind === 'p:' && Object.hasOwn(s.parts, key)) text = kinds[s.parts[key].k].name
    else if (kind === 'b:' && Object.hasOwn(slots, splitBolt(key)[0])) {
      const { cls } = slots[splitBolt(key)[0]]
      text = read && torques[cls] ? `Tighten to ${s.spec[cls]}` : 'This bolt'
    } else if (kind === 'k:' && Object.hasOwn(sockets, key)) {
      const w = /\.w(\d)$/.exec(key),
        i = w ? s.fire.indexOf(Number(w[1]) - 1) : -1
      text = read && i >= 0 ? `${['Red', 'Yellow', 'Green', 'Blue'][i]} wire here` : 'Plug it here'
    } else if (kind === 'l:' && Object.hasOwn(leads, key)) text = leads[key].name
    this.emit({ type: 'ping', who: c.id, name: c.name, text, p, color: c.color })
  }
  private fx: (kind: string, at: V3, note?: string, by?: string) => void = (kind, at, note, by) =>
    this.emit({ type: 'fx', k: kind, p: at.map((v) => +v.toFixed(2)), note, by })

  // ---- Clock ----
  tick(dt: number) {
    this.time += dt
    const s = this.s
    s.t += dt
    if (!this.order.length) return
    const ready = this.order.every((id) => s.crew[id].ready)
    if (s.phase === 'intro') {
      if (s.t > introTime || (ready && s.t > 1.5)) this.open()
      return
    }
    if (s.phase === 'drive') {
      if (s.t > driveTime || (ready && s.t > 3)) this.phase('report')
      return
    }
    if (s.phase === 'report') {
      if (s.t > reportTime || ready) this.next()
      return
    }
    if (s.phase === 'end') {
      if (s.t > 25 || (ready && s.t > 2)) this.over = true
      return
    }
    // Solo painters can take their time without losing a tip. A co-op shift keeps running for the crew.
    if (this.order.length > 1 || s.parts.brush.by !== this.order[0] || s.crew[this.order[0]].held !== 'brush')
      s.left = Math.max(0, s.left - dt)
    // An empty hook winds itself back up, out of the way of the hood.
    if (!s.load && !Object.values(s.crew).some((c) => c.lead === 'hook' || c.use === 'winch'))
      s.hook += Math.max(-dt, Math.min(dt, 2.3 - s.hook)) * 0.8
    this.physics(dt)
    this.fluids(dt)
    this.magnet(dt)
    this.think -= dt
    if (this.think <= 0) {
      this.think = 0.3
      this.tasks = plan(s)
      for (const id of this.order) this.hints[id] = hint(s, s.crew[id], this.tasks)
    }
    if (s.left <= 0) {
      this.note('Time is up. The customer wants the car back now', 'bad')
      this.drive()
    }
  }
  private phase(p: State['phase']) {
    this.s.phase = p
    this.s.t = 0
    for (const c of Object.values(this.s.crew)) c.ready = false
  }
  private open() {
    this.phase('work')
    this.s.limit = limitFor(this.s.jobs, this.level, this.order.length)
    this.s.left = this.s.limit
  }
  drive() {
    const s = this.s
    for (const c of Object.values(s.crew)) this.empty(c)
    s.leads.scanner.at = ''
    const v = verdict(s)
    this.done.push({
      name: s.car.name,
      owner: s.car.owner,
      paint: s.car.paint,
      verdict: v,
      used: s.limit - s.left,
      limit: s.limit,
    })
    this.phase('drive')
    s.key = 1
    this.fx('drive', [0, 1, 0], headlines[v.fx])
  }
  private next() {
    const s = this.s
    if (s.n + 1 >= s.of) return this.phase('end')
    const crew = s.crew
    for (const c of Object.values(crew))
      Object.assign(c, { held: '', lead: '', use: '', belt: ['', '', ''], ready: false, shook: 4 })
    this.s = broughtIn(this.seed, s.n + 1, s.of, this.plan[s.n + 1], this.level, crew)
    this.cast(true)
    this.tasks = []
    this.hints = {}
  }
  private physics(dt: number) {
    const s = this.s,
      { bin } = furniture,
      fx: Fx = (k, at, note) => this.fx(k, at, note)
    for (const p of Object.values(s.parts)) {
      if (p.at || p.by || p.still) continue
      coast(s, p, dt, fx)
      if (p.x > bin[0] && p.x < bin[2] && p.z > bin[1] && p.z < bin[3] && p.y < bin[4] + 0.2 && p.vy < 0.01) {
        if (p.bad) {
          p.at = 'bin'
          p.still = 1
          touch(s)
          this.fx('bin', [p.x, 0.8, p.z], p.k)
        } else Object.assign(p, { vx: -2.6, vy: 3.4, vz: -2.2, y: bin[4] + 0.3 })
      }
    }
    // Fallen off the edge of the driveway.
    for (const p of Object.values(s.parts))
      if (!p.at && !p.by && p.z > room.z1 + 1.4) Object.assign(p, { vz: -1.5, z: room.z1 + 1.3 })
  }
  private spill(x: number, z: number, k: 'oil' | 'cool', by: number) {
    const s = this.s,
      old = s.puddles.find((p) => p.k === k && Math.hypot(p.x - x, p.z - z) < 0.5)
    if (old) old.r = Math.min(0.95, old.r + by)
    else if (s.puddles.length < 6) s.puddles.push({ x, z, r: 0.12 + by, k })
  }
  private fluids(dt: number) {
    const s = this.s,
      e = mounted(s)
    for (const p of s.puddles) p.r -= dt * 0.006
    s.puddles = s.puddles.filter((p) => p.r > 0.08)
    const caught = (x: number, z: number) =>
      Object.values(s.parts).some(
        (p) => p.k === 'tray' && !p.by && p.y < 0.3 && Math.hypot(p.x - x, p.z - z) < 0.55,
      )
    if (s.cool > 0 && !hosesShut(s)) {
      s.cool = Math.max(0, s.cool - dt * 0.24)
      if (!caught(0, 1.75)) this.spill(0.1, 1.85, 'cool', dt * 0.17)
    }
    if (e && filled(s, e + '.sump') && sumpOpen(s, e) && s.oil[e] > 0) {
      s.oil[e] = Math.max(0, s.oil[e] - dt * 0.2)
      if (!caught(0, 1.16)) {
        this.spill(0, 1.16, 'oil', dt * 0.16)
        if (!s.waste.some((w) => w.text === 'Oil all over the floor'))
          s.waste.push({ text: 'Oil all over the floor', cost: 10 })
      }
      if (!s.oil[e]) s.old = false
    }
  }
  private magnet(dt: number) {
    const s = this.s
    for (const c of Object.values(s.crew)) {
      c.shook = Math.max(0, c.shook - dt)
      if (c.role !== 'magnet' || c.shook) continue
      let n = Object.values(s.parts).filter((p) => p.stuck && p.by === c.id).length
      for (const p of Object.values(s.parts)) {
        if (n >= 3) break
        const d = kinds[p.k]
        if (!d.metal || p.at || p.by || d.weight > 0.4 || Math.hypot(p.x - c.x, p.z - c.z) > 0.95) continue
        const parked = (r: readonly number[]) => p.x > r[0] && p.x < r[2] && p.z > r[1] && p.z < r[3]
        if ([furniture.shelf, furniture.kit, furniture.cart, furniture.crate].some(parked)) continue
        p.by = c.id
        p.stuck = 1
        n++
        this.fx('stick', [c.x, 1.1, c.z], p.k, c.id)
      }
    }
  }

  // ---- What each player gets to see ----
  view(id: string): View {
    const s = this.s,
      me = s.crew[id],
      read = !!me?.verbs.includes('read'),
      xray = !!me?.verbs.includes('xray'),
      r3 = (v: number) => Math.round(v * 1000) / 1000
    const parts: Record<string, Part> = {},
      scan: string[] = []
    for (const [k, p] of Object.entries(s.parts)) {
      const q = {
        ...p,
        x: r3(p.x),
        y: r3(p.y),
        z: r3(p.z),
        a: r3(p.a),
        vx: r3(p.vx),
        vy: r3(p.vy),
        vz: r3(p.vz),
      }
      if (p.bad && !p.seen) {
        if (xray && slots[p.at]) scan.push(k)
        if (kinds[p.k].hidden || p.k === 'block') delete q.bad
      }
      parts[k] = q
    }
    const bolts: Record<string, number> = {}
    for (const b in s.bolts) if (s.bolts[b]) bolts[b] = r3(s.bolts[b])
    if (xray)
      for (const b in s.bolts) {
        const [key] = splitBolt(b)
        if (
          /^wheel|^a\.sump/.test(key) &&
          s.bolts[b] > 0 &&
          s.bolts[b] !== 9 &&
          s.bolts[b] < 1 + (s.spec[slots[key].cls] - s.zone) / 120
        )
          scan.push('b:' + b)
      }
    const pins: View['pins'] = this.locating.has(id) && s.phase === 'work' ? [] : undefined
    const inspection = pins || s.leads.scanner.at === 'port' ? verdict(s, pins) : undefined
    return {
      ...s,
      left: r3(s.left),
      parts,
      bolts,
      spec: read ? s.spec : ({} as Record<Class, number>),
      fire: read ? s.fire : [],
      camTo: read ? s.camTo : 99,
      read,
      scan,
      pins,
      diagnostics: s.leads.scanner.at === 'port' ? inspection!.faults.map((fault) => fault.text) : undefined,
      hint: this.hints[id],
      notes: this.notes,
      done: this.done,
      money: this.money,
      best: this.best,
      station: this.station,
      ack: this.acks[id] ?? 0,
    }
  }
  scores() {
    const stars = this.done.reduce((a, d) => a + d.verdict.stars, 0)
    return this.order.map((id) => ({
      id,
      points: Math.round(this.money),
      detail: `${stars} of ${this.done.length * 5 || 5} stars, $${this.money}`,
    }))
  }
}
export const wear: Partial<Record<Kind, string>> = {
  wheel: 'flat tyre',
  disc: 'scored brake disc',
  pads: 'brake pads worn to the metal',
  battery: 'dead battery',
  radiator: 'cracked radiator',
  muffler: 'muffler full of holes',
  block: 'seized engine',
  plug: 'burnt spark plug',
  belt: 'frayed drive belt',
  filter: 'clogged oil filter',
}
