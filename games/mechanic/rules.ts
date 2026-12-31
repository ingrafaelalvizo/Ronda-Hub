// The garage as plain data plus the one function that changes it by hand. The server decides with it, the
// client runs the same code to show the result on the next frame.
import {
  axle,
  bay,
  carBox,
  engineOf,
  engineSlots,
  fills,
  furniture,
  hookGap,
  hookRange,
  kinds,
  leadIds,
  leads,
  levels,
  liftMax,
  machines,
  paintLimit,
  pallet,
  rail,
  railZ,
  room,
  sealed,
  slotNames,
  slots,
  sockets,
  stand,
  swatches,
  torques,
  widths,
  type Class,
  type JobId,
  type Level,
  type RoleId,
  type Style,
  type V3,
  type Verb,
  type Kind,
} from './data'

export type Part = {
  k: Kind
  at: string // slot, 'stand', 'pallet' or 'bin'. Empty while loose or held
  by: string // who holds it
  x: number
  y: number
  z: number
  a: number // yaw
  vx: number
  vy: number
  vz: number
  still?: 1
  car?: 1 // lies on the car and moves with the lift
  bad?: 1
  seen?: 1 // the crew knows it is bad
  fresh?: 1 // came from the shelf
  rust?: number // hammer blows left
  stuck?: 1 // hangs on the magnet hands
  lit?: boolean
  played?: number // time of last playful action this car
}
export type Crew = {
  id: string
  name: string
  role: RoleId
  verbs: Verb[]
  color: number
  x: number
  z: number
  yaw: number
  pitch: number
  low: boolean
  held: string
  lead: string
  belt: string[]
  use: string // control in hand, for the others to see
  shook: number
  ready: boolean
}
export type Puddle = { x: number; z: number; r: number; k: 'oil' | 'cool' }
export type Waste = { text: string; cost: number }
export type State = {
  phase: 'intro' | 'work' | 'drive' | 'report' | 'end'
  t: number // seconds in this phase
  left: number
  limit: number
  level: Level
  zone: number
  n: number
  of: number
  car: {
    seed: number
    style: Style
    name: string
    paint: number
    owner: string
    says: string[]
    maybe: string[]
    pay: number
  }
  jobs: JobId[]
  paintwork: string
  mods: {
    motor: '' | 'a' | 'b'
    spill: '' | 'oil' | 'cool'
    wing: boolean
    neon: boolean
    exhaust: boolean
    last: number
  }
  lift: number
  u: number // hoist position along the rail
  hook: number // hook height
  load: '' | 'a' | 'b'
  hood: number
  key: number
  cam: { a: number; b: number }
  camTo: number // where the timing mark belongs, radians clockwise from the top
  oil: { a: number; b: number }
  old: boolean // the sump still holds dirty oil
  cool: number
  puddles: Puddle[]
  parts: Record<string, Part>
  bolts: Record<string, number>
  leads: Record<string, { at: string; by: string }>
  fire: number[] // plug wire i belongs on cylinder fire[i]
  spec: Record<Class, number>
  waste: Waste[]
  crew: Record<string, Crew>
}
export type Op =
  | ['grab', string]
  | ['place', string]
  | ['drop', number, number, number, number, number, number]
  | ['stow', number]
  | ['pull', string]
  | ['plug', string]
  | ['loose']
  | ['val', string, number]
  | ['free']
  | ['use', string]
  | ['hit', string]
  | ['pour', string, number]
  | ['shake']
  | ['play']
  | ['paint', number, number, number, number, number]
  | ['wash']
export type Fx = (kind: string, at: V3, note?: string) => void

export const broken = 9
export const torque = (v: number) => (v === broken ? 0 : Math.max(0, (v - 1) * 120))
export const boltIds = slotNames.flatMap((k) => slots[k].bolts.map((_, i) => k + ':' + i))
const cache = new Map<string, string[]>()
export function boltsOf(key: string) {
  if (!cache.has(key)) cache.set(key, slots[key]?.bolts.map((_, i) => key + ':' + i) ?? [])
  return cache.get(key)!
}
export const splitBolt = (id: string) => {
  const i = id.lastIndexOf(':')
  return [id.slice(0, i), Number(id.slice(i + 1))] as const
}

// ---- Where things are ----
export function blockPos(s: State, e: string): V3 {
  const p = s.parts[e]
  if (!p) return [0, -50, 0]
  return p.at === 'engine' ? [bay[0], bay[1] + s.lift, bay[2]] : [p.x, p.y, p.z]
}
const shift = (o: V3, p: V3): V3 => [o[0] + p[0], o[1] + p[1], o[2] + p[2]]
const frame = (s: State, engine: boolean, key: string): V3 =>
  engine ? blockPos(s, engineOf(key)) : [0, s.lift, 0]
export const slotPos = (s: State, key: string) => shift(frame(s, slots[key].engine, key), slots[key].p)
export const boltPos = (s: State, key: string, i: number) =>
  shift(frame(s, slots[key].engine, key), slots[key].bolts[i].p)
export const socketPos = (s: State, key: string) => shift(frame(s, sockets[key].engine, key), sockets[key].p)
export function leadPos(s: State, id: string): V3 {
  const l = s.leads[id]
  if (l.at) return socketPos(s, l.at)
  if (id === 'hook') return [s.u, s.hook, railZ]
  if (id === 'scanner') return leads.scanner.rest
  return shift([0, s.lift, 0], leads[id].rest)
}
export const partPos = (s: State, id: string): V3 => {
  const p = s.parts[id]
  if (p.k === 'block') return blockPos(s, id)
  return slots[p.at] ? slotPos(s, p.at) : [p.x, p.y, p.z]
}
export const hoodAngle = (open: number) => open * 1.32
export function machinePos(s: State, id: string): V3 {
  if (id === 'hood') {
    const a = hoodAngle(s.hood)
    return [0, 0.93 + s.lift + Math.sin(a) * 1.36, 0.74 + Math.cos(a) * 1.36]
  }
  if (id.startsWith('cam')) return shift(blockPos(s, id[3]), [0, 0.24, 0.33])
  const m = machines[id]
  return m.car ? shift([0, s.lift, 0], m.p) : m.p
}
export const fillPos = (s: State, id: 'oil' | 'cool', e: string) =>
  shift(fills[id].engine ? blockPos(s, e) : [0, s.lift, 0], fills[id].p)
// Which engine an oil jug can reach: the one in the car first.
export const mounted = (s: State) =>
  s.parts.a?.at === 'engine' ? 'a' : s.parts.b?.at === 'engine' ? 'b' : ''

// ---- Questions ----
const held = new WeakMap<State, { stamp: string; map: Map<string, string> }>()
// Slot -> part. Rebuilt when parts move, which is rare compared with how often it is asked.
export function partAt(s: State, key: string) {
  let c = held.get(s)
  const stamp = String((s as unknown as { rev?: number }).rev ?? 0)
  if (!c || c.stamp !== stamp) {
    c = { stamp, map: new Map() }
    for (const id in s.parts) if (s.parts[id].at) c.map.set(s.parts[id].at, id)
    held.set(s, c)
  }
  return c.map.get(key) ?? ''
}
export const touch = (s: State) => {
  const o = s as unknown as { rev?: number }
  o.rev = (o.rev ?? 0) + 1
}
// Slots that exist for this car. The new engine is only there for a swap.
export const exists = (s: State, key: string) => (slots[key].engine ? !!s.parts[engineOf(key)] : true)
export const filled = (s: State, key: string) => (slots[key].accepts ? !!partAt(s, key) : exists(s, key))
export const boltLevel = (s: State, id: string): 'out' | 'finger' | 'loose' | 'ok' | 'over' | 'broken' => {
  const v = s.bolts[id] ?? 0,
    key = splitBolt(id)[0],
    def = slots[key]
  if (v === broken) return 'broken'
  if (v < 0.9) return 'out'
  if (def.hand) return v >= 1 ? 'ok' : 'loose'
  const q = torque(v),
    c = s.spec[def.cls]
  if (q < Math.min(c * 0.45, c - s.zone)) return 'finger'
  if (q < c - s.zone) return 'loose'
  return q <= c + s.zone ? 'ok' : 'over'
}
export const leadsOn = (s: State, part: string) =>
  leadIds.filter((l) => {
    const at = s.leads[l]?.at
    if (!at) return false
    const on = sockets[at].on
    return part === 'engine'
      ? /^[ab]\./.test(at) && blockAt(s, at[0]) === 'engine' && l !== 'hook'
      : on === part
  })
const blockAt = (s: State, e: string) => s.parts[e]?.at
export const isOpen = (s: State) => s.hood > 0.6
// Bay work needs the hood up and the car low enough to look inside.
export const inBay = (s: State, key: string) =>
  slots[key].zone === 'bay' || slots[key].zone === 'any'
    ? slots[key].engine
      ? blockAt(s, engineOf(key)) === 'engine'
      : true
    : false
export const camGood = (s: State, e: 'a' | 'b') => Math.abs(turn(s.cam[e] - s.camTo)) < 0.2
export const turn = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
const name = (key: string) => kinds[slots[key].accepts ?? 'plug'].name.toLowerCase()
export function whyNotOff(s: State, key: string): string | undefined {
  const d = slots[key],
    id = partAt(s, key)
  if (sealed(key)) return 'The old engine is scrap. Swap all of it'
  if (inBay(s, key) && !isOpen(s)) return 'Open the hood first'
  if (d.accepts === 'wheel' && s.lift < 0.1) return 'Its weight is on the wheel. Pump the lift'
  const cover = d.over.find((o) => filled(s, o))
  if (cover) return `The ${name(cover)} is in the way`
  const tied = leadsOn(s, key)[0]
  if (tied) return `${leads[tied].name} is still connected`
  if (boltsOf(key).some((b) => (s.bolts[b] ?? 0) > 0.02 && s.bolts[b] !== broken))
    return d.hand
      ? 'Unscrew it by hand'
      : d.cls === 'plug'
        ? 'Unscrew it with the ratchet'
        : 'Still bolted on'
  if (s.parts[id]?.rust) return 'Rusted on. Hit it with the hammer'
}
export function whyNotOn(s: State, key: string): string | undefined {
  const d = slots[key]
  if (!exists(s, key) || filled(s, key)) return 'Something is already there'
  if (inBay(s, key) && !isOpen(s)) return 'Open the hood first'
  if (d.accepts === 'wheel' && s.lift < 0.1) return 'Pump the lift first'
  const missing = d.needs.find((n) => !filled(s, n))
  if (missing) return `The ${name(missing)} goes in first`
  const cover = d.over.find((o) => filled(s, o))
  if (cover) return `The ${name(cover)} is in the way`
}
export function whyNotTurn(s: State, me: Crew, id: string): string | undefined {
  const [key] = splitBolt(id),
    d = slots[key]
  if (!d || !exists(s, key) || !filled(s, key)) return 'Put the part on first'
  if (sealed(key)) return 'The old engine is scrap. Swap all of it'
  if (s.bolts[id] === broken) return 'This bolt snapped'
  if (inBay(s, key) && !isOpen(s)) return 'Open the hood first'
  if (d.cls === 'plug' && Object.values(s.leads).some((l) => l.at && sockets[l.at].on === key))
    return 'Pull the plug wire off first'
  if (d.cls === 'caliper' && filled(s, 'wheel' + key.slice(-2))) return 'The wheel is in the way'
  if (d.cls === 'head' && filled(s, engineOf(key) + '.cover')) return 'The valve cover is in the way'
  const tool = s.parts[me.held]?.k
  if (d.hand)
    return me.held && !kinds[s.parts[me.held].k].tool
      ? 'Your hands are full'
      : !me.verbs.includes('light')
        ? 'Not your job'
        : undefined
  if (tool === 'ratchet') return me.verbs.includes('turn') ? undefined : 'Not your job'
  if (tool === 'gun')
    return !me.verbs.includes('air')
      ? 'Not your job'
      : ['plug', 'cover', 'head', 'battery', 'radiator'].includes(d.cls)
        ? 'Too delicate for the gun'
        : undefined
  return me.verbs.includes('turn') ? 'Needs the ratchet' : 'Not your job'
}

// ---- Surfaces for loose things ----
export function floorAt(s: State, x: number, z: number, y: number) {
  let top = 0,
    car = false
  const on = (r: readonly number[], h: number, isCar = false) => {
    if (x > r[0] && x < r[2] && z > r[1] && z < r[3] && h <= y + 0.12 && h > top) {
      top = h
      car = isCar
    }
  }
  for (const k in furniture) if (k !== 'shelf') on(furniture[k], furniture[k][4])
  on(furniture.shelf, 1.05)
  on(furniture.shelf, 0.52)
  const l = s.lift
  if (s.hood > 0.6) {
    if (mounted(s)) on([-0.2, 1, 0.24, 1.6], 0.94 + l, true)
    on([-0.6, 0.76, 0.6, 2.06], 0.6 + l, true)
  } else on([-0.7, 0.72, 0.7, 2.1], 0.98 + l, true)
  on([-0.93, 0.72, -0.6, 2.1], 0.96 + l, true)
  on([0.6, 0.72, 0.93, 2.1], 0.96 + l, true)
  on([-0.6, -1.3, 0.6, 0.2], 1.43 + l, true)
  return { top, car }
}
export function coast(s: State, p: Part, dt: number, fx?: Fx) {
  if (p.still || p.by || p.at) return
  p.vy -= 13 * dt
  p.x += p.vx * dt
  p.z += p.vz * dt
  const before = p.y,
    rest = kinds[p.k].rest
  p.y += p.vy * dt
  p.a += (Math.abs(p.vx) + Math.abs(p.vz)) * dt * 1.4
  for (const [axis, v, lo, hi] of [
    ['x', 'vx', -room.x + 0.15, room.x - 0.15],
    ['z', 'vz', room.z0 + 0.15, 14],
  ] as const)
    if (p[axis] < lo || p[axis] > hi) {
      p[axis] = Math.min(hi, Math.max(lo, p[axis]))
      p[v] *= -0.4
    }
  const { top, car } = floorAt(s, p.x, p.z, Math.max(before, p.y) - rest)
  if (p.y > top + rest) return
  const hard = -p.vy
  p.y = top + rest
  if (hard > 1.1 && p.k !== 'cat') {
    fx?.('land', [p.x, p.y, p.z], p.k)
    p.vy = hard * (p.k === 'ball' ? 0.8 : 0.24)
    p.vx *= p.k === 'ball' ? 0.87 : 0.6
    p.vz *= p.k === 'ball' ? 0.87 : 0.6
  } else {
    p.vy = 0
    p.vx *= Math.exp(-dt * 9)
    p.vz *= Math.exp(-dt * 9)
    if (Math.hypot(p.vx, p.vz) < 0.06) {
      p.vx = p.vz = 0
      p.still = 1
    }
  }
  if (car) p.car = 1
  else delete p.car
}
const wake = (p: Part) => {
  delete p.still
  delete p.car
  delete p.stuck
}
// Lowest place a hanging engine can go at this rail position.
export function engineFloor(
  s: State,
  e: string,
  x: number,
): { y: number; seat: '' | 'engine' | 'stand' | 'pallet' } {
  const over = Math.abs(x) < 1.24
  if (over) {
    const free = !Object.entries(s.parts).some(([id, p]) => id !== e && p.at === 'engine')
    if (Math.abs(x) < 0.11 && free && isOpen(s)) return { y: bay[1] + s.lift, seat: 'engine' }
    return { y: 1.27 + s.lift, seat: '' }
  }
  const taken = (at: string) => Object.entries(s.parts).some(([id, p]) => id !== e && p.at === at)
  if (Math.abs(x - stand.x) < 0.6)
    return Math.abs(x - stand.x) < 0.14 && !taken('stand')
      ? { y: stand.y, seat: 'stand' }
      : { y: stand.y + 0.06, seat: '' }
  if (Math.abs(x - pallet.x) < 0.62)
    return Math.abs(x - pallet.x) < 0.35 && !taken('pallet')
      ? { y: pallet.y, seat: 'pallet' }
      : { y: pallet.y + 0.02, seat: '' }
  return { y: 0.28, seat: '' }
}
export const underCar = (c: { x: number; z: number }) =>
  Math.abs(c.x) < 1.15 && c.z > carBox[1] - 0.2 && c.z < carBox[3] + 0.2

// ---- The one entry point for everything hands do. Returns the reason when it refuses ----
export function act(s: State, who: string, op: Op, fx: Fx = () => {}): string | undefined {
  const me = s.crew[who]
  if (!me) return 'Unknown'
  const can = (v: Verb) => me.verbs.includes(v)
  const eyes: V3 = [me.x, 1.3, me.z]
  // Hands free themselves of a tool by leaving it right there. That is how wrenches end up in engines.
  const putAside = (at: V3) => {
    const p = s.parts[me.held]
    if (!p) return
    if (!kinds[p.k].tool) return 'Your hands are full'
    const d = Math.hypot(me.x - at[0], me.z - at[2]) || 1
    p.by = ''
    p.x = at[0] + ((me.x - at[0]) / d) * 0.14
    p.z = at[2] + ((me.z - at[2]) / d) * 0.14
    p.y = Math.max(at[1] + 0.18, 0.3)
    p.vx = p.vy = p.vz = 0
    wake(p)
    me.held = ''
    fx('aside', [p.x, p.y, p.z], p.k)
  }
  switch (op[0]) {
    case 'wash':
      if (s.parts[me.held]?.k !== 'brush') return 'Take the brush first'
      s.paintwork = ''
      fx('wash', eyes)
      return
    case 'paint': {
      if (s.parts[me.held]?.k !== 'brush') return 'Take the brush first'
      if (s.paintwork.length >= paintLimit) return 'Paint full. Backspace washes the car'
      const [, x, y, color, size, join] = op
      if (
        ![x, y, color, size, join].every(Number.isInteger) ||
        x < 0 ||
        x >= 1024 ||
        y < 0 ||
        y >= 1024 ||
        color < 0 ||
        color > swatches.length ||
        !widths[size] ||
        (join !== 0 && join !== 1)
      )
        return 'Invalid stroke'
      const style = (color * widths.length + size) * 2 + join
      s.paintwork += ((style * 1024 + x) * 1024 + y).toString(36).padStart(5, '0')
      return
    }
    case 'play': {
      const p = s.parts[me.held]
      if (!p || !['cat', 'mug', 'lamp', 'blower'].includes(p.k)) return 'Take it first'
      if (s.t - (p.played ?? -1) < (p.k === 'lamp' ? 0.2 : 0.55)) return
      p.played = s.t
      if (p.k === 'lamp') p.lit = !p.lit
      if (p.k === 'blower') blow(s, me)
      fx('play', eyes, p.k)
      return
    }
    case 'grab': {
      const id = op[1],
        p = s.parts[id]
      if (!p || p.at === 'bin' || id === me.held) return 'Nothing there'
      const d = kinds[p.k]
      if (p.k === 'block') return 'Far too heavy. Use the hoist'
      if (p.by && !p.stuck) return 'Somebody is holding that'
      if (!d.prop && !can(d.verb)) return 'Not your job'
      if (me.lead) return 'Your hands are full'
      if (slots[p.at]) {
        const why = whyNotOff(s, p.at)
        if (why) return why
      }
      const at = p.by ? eyes : partPos(s, id),
        full = putAside(at)
      if (full) return full
      if (p.at) fx('off', at, p.k)
      else fx('grab', at, p.k)
      wake(p)
      p.at = ''
      p.by = who
      if (p.bad) p.seen = 1
      me.held = id
      touch(s)
      return
    }
    case 'place': {
      const key = op[1],
        d = slots[key],
        p = s.parts[me.held]
      if (!d || !p) return 'Nothing to place'
      if (d.accepts !== p.k) return 'It does not fit there'
      const why = whyNotOn(s, key)
      if (why) return why
      p.at = key
      p.by = ''
      me.held = ''
      for (const b of boltsOf(key)) s.bolts[b] = 0
      touch(s)
      fx('on', slotPos(s, key), p.k)
      return
    }
    case 'drop': {
      const p = s.parts[me.held]
      if (!p) return 'Nothing to drop'
      const [, x, y, z, vx, vy, vz] = op
      if (Math.hypot(x - me.x, z - me.z) > 1.7) return 'Too far'
      const k =
        p.k === 'cat' ? 0 : Math.min(1, 9 / (Math.hypot(vx, vy, vz) || 1)) * (1 - kinds[p.k].weight * 0.45)
      Object.assign(p, {
        x,
        y: Math.max(kinds[p.k].rest, Math.min(2.6, y)),
        z,
        vx: vx * k,
        vy: vy * k,
        vz: vz * k,
        by: '',
      })
      wake(p)
      me.held = ''
      touch(s)
      return
    }
    case 'stow': {
      const i = op[1]
      if (!(i in me.belt) || me.lead) return 'Your hands are full'
      const p = s.parts[me.held],
        next = me.belt[i]
      if (p && !['ratchet', 'gun', 'hammer', 'brush', 'lamp', 'blower'].includes(p.k))
        return 'That does not go on the belt'
      if (!p && !next) return 'This belt loop is empty'
      me.belt[i] = me.held
      me.held = next
      fx('belt', eyes)
      return
    }
    case 'pull': {
      const id = op[1],
        l = s.leads[id]
      if (!l) return 'Nothing there'
      if (l.by) return 'Somebody is holding that'
      if (id !== 'scanner' && (id === 'hook' ? !can('heavy') && !can('wire') : !can('wire')))
        return 'Not your job'
      if (id === 'hook' && s.load && !s.parts[s.load].at) return 'The engine is hanging on it'
      const at = leadPos(s, id)
      if (id !== 'hook' && id !== 'scanner' && !isOpen(s)) return 'Open the hood first'
      const full = putAside(at) ?? (me.lead ? 'Your hands are full' : undefined)
      if (full) return full
      if (l.at) fx(leads[id].family === 'batt' ? 'spark' : /^(top|bot)/.test(id) ? 'hose' : 'unplug', at, id)
      l.at = ''
      l.by = who
      me.lead = id
      if (id === 'hook') s.load = ''
      return
    }
    case 'plug': {
      const key = op[1],
        k = sockets[key],
        id = me.lead
      if (!k || !id) return 'Nothing to plug in'
      if (leads[id].family !== k.family) return 'It does not fit there'
      if (Object.values(s.leads).some((l) => l.at === key)) return 'Something is already there'
      if (k.engine && !s.parts[key[0]]) return 'Nothing there'
      if (id !== 'hook' && k.engine && blockAt(s, key[0]) !== 'engine') return 'The engine is not in the car'
      if (id !== 'hook' && id !== 'scanner' && !isOpen(s)) return 'Open the hood first'
      if (k.on && slots[k.on] && !filled(s, k.on)) return `The ${name(k.on)} is missing`
      if (id === 'hook') {
        const e = key[0] as 'a' | 'b',
          b = blockPos(s, e)
        if (Math.abs(s.u - b[0]) > 0.6) return 'Bring the hoist closer'
        if (!filled(s, e + '.cover')) return 'The lifting eye sits on the valve cover'
        s.load = e
        s.u = b[0]
        s.hook = b[1] + hookGap
      }
      s.leads[id] = { at: key, by: '' }
      me.lead = ''
      if (id === 'scanner') {
        for (const p of Object.values(s.parts)) if (p.bad && slots[p.at]) p.seen = 1
        fx('found', socketPos(s, key))
      }
      fx('plug', socketPos(s, key), id)
      if (k.family === 'batt') fx('spark', socketPos(s, key))
      return
    }
    case 'loose':
      if (me.lead) s.leads[me.lead].by = ''
      me.lead = ''
      return
    case 'use':
      me.use = op[1]
      return
    case 'free':
      me.use = ''
      return
    case 'val':
      return adjust(s, me, op[1], op[2], fx)
    case 'hit': {
      const p = s.parts[op[1]]
      if (s.parts[me.held]?.k !== 'hammer') return 'Needs the hammer'
      if (!p || p.k === 'cat') return
      const at = partPos(s, op[1])
      fx('hit', at, p.k)
      if (p.rust && slots[p.at] && !slots[p.at].over.some((o) => filled(s, o))) {
        p.rust--
        if (!p.rust) {
          delete p.rust
          fx('freed', at, p.k)
        }
      }
      return
    }
    case 'pour': {
      const jug = s.parts[me.held]?.k
      if (jug !== 'oil' && jug !== 'cool') return 'Needs a jug'
      const n = Math.max(0, Math.min(0.06, op[2])),
        e = mounted(s)
      if (op[1] === 'oil') {
        if (jug !== 'oil') return 'Wrong jug'
        if (!e || !isOpen(s)) return 'Nothing to fill'
        s.oil[e] = Math.min(1.45, s.oil[e] + n)
      } else {
        if (jug !== 'cool') return 'Wrong jug'
        if (!filled(s, 'radiator') || !isOpen(s)) return 'Nothing to fill'
        s.cool = Math.min(1.1, s.cool + n)
      }
      return
    }
    case 'shake':
      me.shook = 6
      for (const p of Object.values(s.parts))
        if (p.stuck && p.by === who) {
          p.by = ''
          Object.assign(p, {
            x: me.x,
            y: 1.1,
            z: me.z,
            vx: Math.sin(p.a * 7) * 2.2,
            vy: 2.4,
            vz: Math.cos(p.a * 7) * 2.2,
          })
          wake(p)
          fx('shake', [me.x, 1.1, me.z])
        }
  }
}
// A short burst dries spills and sends loose objects skittering, leaving shelf stock and pets alone.
function blow(s: State, me: Crew) {
  const dx = -Math.sin(me.yaw) * Math.cos(me.pitch),
    dy = Math.sin(me.pitch),
    dz = -Math.cos(me.yaw) * Math.cos(me.pitch)
  const hit = (x: number, y: number, z: number, radius: number) => {
    x -= me.x
    y -= me.low ? 1.02 : 1.6
    z -= me.z
    const along = x * dx + y * dy + z * dz
    return (
      along > 0 &&
      along < 3.5 &&
      Math.hypot(x - dx * along, y - dy * along, z - dz * along) < radius + along * 0.17
    )
  }
  for (const q of s.puddles) if (hit(q.x, 0, q.z, q.r)) q.r -= 0.36
  s.puddles = s.puddles.filter((q) => q.r > 0.08)
  for (const p of Object.values(s.parts)) {
    if (p.at || p.by || p.k === 'cat' || kinds[p.k].weight > 0.25 || (!kinds[p.k].prop && p.y > 0.3)) continue
    if (!hit(p.x, p.y, p.z, 0.13)) continue
    wake(p)
    Object.assign(p, { vx: dx * 4, vy: 1.8 + Math.max(0, dy) * 2, vz: dz * 4 })
  }
}
// Continuous controls: everything a hand turns, pumps, cranks or pushes.
function adjust(s: State, me: Crew, id: string, v: number, fx: Fx): string | undefined {
  const can = (x: Verb) => me.verbs.includes(x)
  if (id in s.bolts || /:\d$/.test(id)) {
    const why = whyNotTurn(s, me, id)
    if (why) return why
    const [key, i] = splitBolt(id),
      d = slots[key]
    if (!d.bolts[i]) return 'Nothing there'
    const old = s.bolts[id] ?? 0,
      at = boltPos(s, key, i)
    s.bolts[id] = Math.max(0, Math.min(d.hand ? 1.1 : 2.25, v))
    if (d.hand) return
    if (torque(v) > s.spec[d.cls] + s.zone + levels[s.level].strip) {
      s.bolts[id] = broken
      s.waste.push({ text: `Snapped a ${bolt(d.cls)}`, cost: 12 })
      fx('snap', at)
    } else if (old < 0.98 && v >= 0.98) fx('snug', at)
    return
  }
  if (id === 'lift' || id === 'drop') {
    if (!can('machine')) return 'Not your job'
    const to = Math.max(0, Math.min(liftMax, v))
    if (s.load && mounted(s) === s.load) return 'Unhook the engine first'
    if (s.load && Math.abs(s.u) < 1.24 && !s.parts[s.load].at) return 'The engine hangs over the car'
    if (to < s.lift && to < 1.46 && Object.values(s.crew).some(underCar)) return 'Somebody is under the car'
    const by = to - s.lift
    if (by > 0 && s.lift < 0.02) fx('hydraulic', [0, 0.3, 0])
    for (const p of Object.values(s.parts)) if (p.car) p.y += by
    s.lift = to
    return
  }
  if (id === 'winch') {
    if (!can('machine')) return 'Not your job'
    let y = Math.max(hookRange.min, Math.min(hookRange.max, v))
    const e = s.load,
      p = s.parts[e]
    if (e && p) {
      const now = blockPos(s, e)[1] + hookGap
      if (p.at) {
        if (y <= now) {
          s.hook = now
          return
        }
        if (p.at === 'engine') {
          if (boltsOf('engine').some((b) => s.bolts[b] > 0.02 && s.bolts[b] !== broken)) {
            s.hook = now
            fx('creak', [0, 1, railZ])
            return 'The mount bolts still hold it'
          }
          for (const l of leadsOn(s, 'engine')) {
            s.leads[l].at = ''
            s.waste.push({ text: `Ripped off the ${leads[l].name.toLowerCase()}`, cost: 18 })
            fx('rip', leadPos(s, l), l)
          }
        }
        Object.assign(p, { x: now ? blockPos(s, e)[0] : 0, y: y - hookGap, z: railZ, at: '' })
        touch(s)
        fx('lifted', [p.x, p.y, p.z])
      } else {
        const f = engineFloor(s, e, p.x)
        if (y - hookGap <= f.y + 0.004) {
          y = f.y + hookGap
          if (f.seat && y < s.hook + 0.001) {
            p.at = f.seat
            p.y = f.y
            p.x = f.seat === 'engine' ? 0 : f.seat === 'stand' ? stand.x : p.x
            s.u = p.x
            if (f.seat === 'engine') for (const b of boltsOf('engine')) s.bolts[b] = 0
            touch(s)
            fx('seated', [p.x, p.y, p.z], f.seat)
          } else if (s.hook - y > 0.004) fx('bonk', [p.x, p.y, p.z])
        }
        if (!p.at) p.y = y - hookGap
      }
    }
    s.hook = y
    return
  }
  if (id === 'rail') {
    if (!can('heavy') && !(me.lead === 'hook')) return 'Not your job'
    let u = Math.max(rail.min, Math.min(rail.max, v))
    const p = s.parts[s.load]
    if (p) {
      if (p.at) return 'It is sitting down. Crank it up first'
      // Walk the distance in small steps so that a fast push cannot jump through the car.
      const dir = Math.sign(u - s.u)
      let x = s.u
      while (dir && (u - x) * dir > 0) {
        const next = dir > 0 ? Math.min(u, x + 0.04) : Math.max(u, x - 0.04),
          f = engineFloor(s, s.load, next)
        if (p.y < f.y - 0.004) {
          fx('bonk', [x, p.y, railZ])
          break
        }
        x = next
      }
      u = x
      p.x = u
      p.z = railZ
    }
    s.u = u
    return
  }
  if (id === 'hood') {
    if (v < s.hood && s.load && Math.abs(s.u) < 1.1 && s.hook < 2.4 && s.leads.hook.at)
      return 'The hoist is in the way'
    if (s.lift > 0.5) return 'Lower the car first'
    const old = s.hood
    s.hood = Math.max(0, Math.min(1, v))
    if (old > 0.03 && s.hood <= 0.03) fx('slam', [0, 1, 1.4])
    return
  }
  if (id === 'cama' || id === 'camb') {
    const e = id[3] as 'a' | 'b'
    if (!can('turn') && !can('light')) return 'Not your job'
    if (!filled(s, e + '.head')) return 'Put the head on first'
    if (filled(s, e + '.tbelt')) return 'The timing belt holds it'
    if (sealed(e + '.tbelt')) return 'The old engine is scrap. Swap all of it'
    s.cam[e] = turn(v)
    return
  }
  if (id === 'key') {
    s.key = Math.max(0, Math.min(1, v))
    return
  }
  return 'Nothing there'
}
const bolt = (c: Class) =>
  (
    ({ wheel: 'lug nut', engine: 'mount bolt', plug: 'spark plug', sump: 'drain plug' }) as Partial<
      Record<Class, string>
    >
  )[c] ?? c + ' bolt'
export const hosesShut = (s: State) =>
  ['topr', 'tope', 'botr', 'bote'].every((l) => s.leads[l].at) && filled(s, 'radiator')
export const sumpOpen = (s: State, e: string) => (s.bolts[e + '.sump:0'] ?? 0) < 0.6
export const inEngineBay = (s: State, p: Part) =>
  !kinds[p.k].prop &&
  !p.at &&
  !p.by &&
  Math.abs(p.x) < 0.66 &&
  p.z > 0.72 &&
  p.z < 2.1 &&
  p.y > 0.45 + s.lift &&
  p.y < 1.2 + s.lift
export const specs = (seed: () => number): Record<Class, number> =>
  Object.fromEntries(
    Object.entries(torques).map(([k, v]) => [
      k,
      v ? Math.max(15, Math.round((v + (seed() * 2 - 1) * Math.min(12, v * 0.3)) / 5) * 5) : 0,
    ]),
  ) as Record<Class, number>
export const engineKeys = Object.keys(engineSlots)
export const front = axle
