// The hospital. Owns patients, money, reputation, procedures, nurses and events.
import { backlog, clamp, rng } from '../common/net'
import type { GameOptions, Score } from '../../packages/game-sdk'
import { Rounds } from './rounds'
import { badge, type Chart } from './shift'
import {
  backup,
  careLabel,
  carePlan,
  checkFor,
  orders,
  orderFor,
  clueKeys,
  cond,
  conditions,
  dose,
  eventText,
  illnesses,
  meds,
  names,
  needText,
  procedures,
  surnames,
  upgradeIds,
  upgrades,
  type Clues,
  type ClueKey,
  type EventKind,
  type Illness,
  type Need,
  type Upgrade,
} from './data'
import {
  eject,
  local,
  roomAt,
  rooms,
  seats,
  siteOf,
  sites,
  spots,
  stationOf,
  stations,
  type P,
  type Site,
  type SiteKind,
  type StationId,
} from './map'
import { route, toward } from './nav'
import { closestItem, fly, makeObjects, release, type Item } from './objects'
import {
  advance,
  assist,
  major,
  quality,
  start,
  titles,
  unpack as unpackHand,
  type Kind,
  type Op,
  type Sample,
} from './proc'
import { body, unpack as unpackStep, walk, type Body, type Step } from './walk'

export type Pose = 'stand' | 'walk' | 'sit' | 'seat' | 'lie' | 'floor'
export type Stage = 'walkin' | 'checkin' | 'wait' | 'follow' | 'site' | 'leave' | 'roll' | 'roam' | 'floor'
type Trouble = 'fever' | 'pain' | 'scared' | 'dip'
const troubleText: Record<Trouble, [string, string]> = {
  fever: ['Cool down', 'has a fever'],
  pain: ['Give painkiller', 'is in pain'],
  scared: ['Hold a hand', 'had a nightmare'],
  dip: ['Raise the legs', 'feels faint'],
}
export type Patient = {
  id: string
  name: string
  look: number
  age: 0 | 1 | 2 // child, adult, senior
  ill: Illness
  weight: number
  allergy: number
  x: number
  z: number
  yaw: number
  speed: number
  stage: Stage
  pose: Pose
  ride: 0 | 1 | 2
  site: string
  seat: number
  lead: string
  push: string
  hp: number
  mood: number
  need: Need[]
  known: string
  check?: ClueKey
  clues: Partial<Clues>
  struck: string[]
  heal: number
  checked: boolean
  risky: boolean // one complication at most
  trouble?: { kind: Trouble; t: number }
  arrest: number
  saved?: Op
  vip: boolean
  sick: boolean
  asleep: boolean
  well: boolean
  say: string
  sayT: number
  score: number[]
  wait: number
  goal?: P
  home: string
  cheered?: boolean
  chart?: Chart
}
type Carry = { kind: 'med'; med: number; dose: number } | { kind: 'box' }
type Stats = {
  points: number
  treated: number
  surgeries: number
  slips: number
  surgerySlips: number
  assists: number
  distance: number
  wrong: number
  saves: number
  moved: number
  help: number
  perfect: number
}
export type Crew = {
  duty: ReturnType<typeof badge>
  id: string
  name: string
  i: number
  body: Body
  ack: number
  steps: { seq: number; step: Step }[]
  hands: { seq: number; sample: Sample }[]
  credit: number
  look: number
  op: string
  aide: boolean
  carry?: Carry
  lead: string
  push: string
  mask: boolean
  germ: number
  sneeze: number
  coffee: number
  tea: number
  hold?: { id: string; t: number; need: number; text: string }
  stats: Stats
  tip: number
  item?: Item
}
type Run = {
  key: string
  op: Op
  doc: string
  aides: string[]
  nurse: string
  patient?: string
  paid: boolean
}
type Nurse = P & {
  id: string
  name: string
  i: number
  yaw: number
  speed: number
  task?: {
    kind: 'lead' | 'send' | 'care' | 'cpr' | 'assist' | 'restock' | 'gen' | 'fix'
    id: string
    t: number
  }
  carry: boolean
  lead: string
  think: number
}
export type Zone = 'exam' | 'theatre' | 'ward'
const carts: Record<string, Zone> = { cartExam: 'exam', cartTheatre: 'theatre', cartWard: 'ward' }
const zoneOf: Record<SiteKind, Zone | undefined> = {
  exam: 'exam',
  theatre: 'theatre',
  resus: 'ward',
  ward: 'ward',
  xray: undefined,
}
export const suits: Record<Need, SiteKind[]> = {
  exam: ['exam', 'resus'],
  rx: ['exam', 'resus', 'ward'],
  shot: ['exam', 'resus', 'ward'],
  drip: ['exam', 'resus', 'ward'],
  splinter: ['exam', 'resus'],
  stitch: ['exam', 'resus'],
  cast: ['exam', 'resus'],
  xray: ['xray'],
  toy: ['theatre'],
  appendix: ['theatre'],
  heart: ['theatre'],
  eye: ['theatre'],
  therapy: ['exam', 'resus'],
  rest: ['ward'],
  cpr: ['exam', 'resus', 'ward', 'theatre', 'xray'],
}
export type Prompt = {
  k: 'E' | 'Q' | 'B'
  text: string
  sub?: string
  hold?: number
  x: number
  z: number
  run: () => void
}
export type Note = { n: number; text: string; tone: 'good' | 'bad' | 'info' }
export type Fx = { type: 'pop'; kind: string; x: number; z: number; text?: string; who?: string }
const blank = (): Stats => ({
  points: 0,
  treated: 0,
  surgeries: 0,
  slips: 0,
  surgerySlips: 0,
  assists: 0,
  distance: 0,
  wrong: 0,
  saves: 0,
  moved: 0,
  help: 0,
  perfect: 0,
})
const near = (a: P, b: P) => Math.hypot(a.x - b.x, a.z - b.z)
export const kitMax = 6
export class Sim {
  rounds?: Rounds
  staffShift() {
    this.rounds = new Rounds(this)
    this.ups.add('theatre')
  }
  fxBoard(c: Crew) {
    this.fx({ type: 'pop', kind: 'whiteboard', x: c.body.x, z: c.body.z }, c.id)
  }
  upgradeBoard(c: Crew) {
    this.fx({ type: 'pop', kind: 'board', x: c.body.x, z: c.body.z }, c.id)
  }
  time = 0
  phase: 'prep' | 'open' | 'closing' | 'over' = 'prep'
  phaseT = 0
  clock = 0
  readonly length: number
  readonly level: number
  money: number
  earned = 0
  rep = 50
  cured = 0
  lost = 0
  deaths = 0
  left = 0
  target: number
  crew = new Map<string, Crew>()
  past = new Map<string, Crew>()
  patients: Patient[] = []
  nurses: Nurse[] = []
  items = makeObjects()
  runs = new Map<string, Run>()
  kits: Record<Zone, number> = { exam: 5, theatre: 5, ward: 5 }
  ups = new Set<Upgrade>()
  dark = 0 // seconds without power
  broken: { id: keyof typeof spots.broken; t: number } | undefined
  outbreak = 0
  event?: { kind: EventKind; t: number }
  ambulance = -1 // seconds since it was called, -1 away
  private nextArrival = 2
  private nextEvent: number
  private lastEvents: EventKind[] = []
  private serial = 0
  private notes: Note[] = []
  private noteSerial = 0
  private arrivals = 0
  private qualities: number[] = []
  private joined = 0
  private r: () => number
  over?: ReturnType<Sim['summary']>
  constructor(
    seed: number,
    options: GameOptions,
    private fx: (e: Fx, who?: string) => void = () => {},
    fund = 0,
  ) {
    this.r = rng(seed)
    for (let i = 0; i < 6; i++) this.r()
    this.length = options.shift === 'short' ? 360 : options.shift === 'double' ? 1080 : 600
    this.level = options.level === 'easy' ? 0 : options.level === 'hard' ? 2 : 1
    this.money = 300 + Math.round(clamp(fund, 0, 500))
    this.nextEvent = [115, 85, 65][this.level]
    const n = clamp(Math.trunc(Number(options.staff ?? 1)) || 0, 0, 2)
    for (let i = 0; i < n; i++) this.hire()
    this.target = 6
  }
  private hire() {
    const i = this.nurses.length,
      at = spots.idle[i % spots.idle.length]
    this.nurses.push({
      id: 'n' + i,
      name: ['Nurse Joy-Ann', 'Nurse Bob', 'Nurse Pim', 'Nurse Lulu'][i % 4],
      i,
      x: at.x,
      z: at.z,
      yaw: Math.PI,
      speed: 0,
      carry: false,
      lead: '',
      think: 0.5 + i * 0.4,
    })
  }
  get capacity() {
    return Math.max(1, this.crew.size) ** 0.88 + this.nurses.length * 0.3
  }
  private pick<X>(list: readonly X[]): X {
    return list[Math.floor(this.r() * list.length) % list.length]
  }
  note(text: string, tone: Note['tone'] = 'info') {
    this.notes = [...this.notes.slice(-5), { n: ++this.noteSerial, text, tone }]
  }
  pop(kind: string, at: P, text?: string, who?: string) {
    this.fx({ type: 'pop', kind, x: +at.x.toFixed(2), z: +at.z.toFixed(2), text, who })
  }
  // ---- Crew ----
  join(id: string, name: string) {
    if (this.crew.has(id)) return
    const old = this.past.get(id)
    this.past.delete(id)
    const i = old?.i ?? this.joined++
    const b = body(spots.spawn.x + (((i % 8) % 3) - 1) * 0.8, spots.spawn.z + Math.floor((i % 8) / 3) * 0.65)
    b.yaw = Math.PI
    this.crew.set(id, {
      id,
      name,
      i,
      body: b,
      duty: badge(),
      ack: 0,
      steps: [],
      hands: [],
      credit: 0,
      look: Math.PI,
      op: '',
      aide: false,
      lead: '',
      push: '',
      mask: this.outbreak > 0 && !!old?.mask,
      germ: 0,
      sneeze: 0,
      coffee: 0,
      tea: 0,
      stats: old?.stats ?? blank(),
      tip: 0,
    })
    this.aim()
  }
  leave(id: string) {
    const c = this.crew.get(id)
    if (!c) return
    this.rounds?.release(c)
    this.quit(c)
    this.drop(c)
    this.crew.delete(id)
    this.past.set(id, c)
    this.aim()
    this.rounds?.balance()
  }
  // The goal follows the crew size and the time that is left.
  private aim() {
    const share = clamp(1 - this.clock / this.length, 0, 1),
      rest = ((this.length - 50) * share) / this.gap()
    const want = this.cured + rest * [0.56, 0.66, 0.72][this.level]
    this.target = Math.max(3, this.cured + 1, Math.round(want))
  }
  private gap() {
    return [84, 66, 54][this.level] / this.capacity
  }
  drop(c: Crew) {
    if (c.item) {
      release(c.item, c.body, c.look)
      c.item = undefined
    }
    for (const p of this.patients) {
      if (p.lead === c.id) this.release(p)
      if (p.push === c.id) p.push = ''
    }
    c.lead = c.push = ''
    c.hold = undefined
  }
  private release(p: Patient) {
    p.lead = p.push = ''
    if (p.stage === 'follow') {
      p.stage = p.asleep ? 'roam' : 'wait'
      p.pose = p.ride === 2 ? 'lie' : p.ride ? 'seat' : 'stand'
      p.speed = 0
    }
  }
  // ---- Actions ----
  action(id: string, a: { type: string; key: string; id: string; n: number; x?: number; z?: number }) {
    const c = this.crew.get(id)
    if (!c) return
    if (this.rounds && this.rounds.action(c, a)) return
    if (a.type === 'walk') {
      const v = unpackStep(a.key)
      if (v && v.seq > c.ack && c.steps.length < backlog) c.steps.push(v)
    } else if (a.type === 'hand') {
      const v = unpackHand(a.key)
      if (v && v.seq > c.ack && c.hands.length < backlog) c.hands.push(v)
    } else if (a.type === 'item') {
      if (this.phase === 'over' || c.op || c.lead || c.push || c.carry) return
      if (!c.item) {
        const item = closestItem(this.items, c.body, c.look)
        if (a.key !== 'grab' || !item || this.items.indexOf(item) !== a.n) return
        c.hold = undefined
        c.item = item
        item.owner = id
        item.yaw = 0
        item.moving = false
        this.pop('pick', c.body)
      } else if (a.key === 'toss' || a.key === 'drop') {
        const pitch = Number.isFinite(a.x) ? clamp(a.x!, -0.65, 1.4) : 0
        const reach = Number.isFinite(a.z) ? a.z! : 0.7
        release(c.item, c.body, c.look, pitch, a.key === 'toss' ? 7 : 0, reach)
        this.pop('throw', c.body)
        c.item = undefined
      } else if (a.key === 'use') this.useItem(c, c.item)
    } else if (a.type === 'use') {
      if (this.phase === 'over' || c.op) return
      const want = this.prompts(c).find((p) => p.k === a.key)
      if (!want) return
      if (want.hold) c.hold = { id: want.text, t: 0, need: want.hold, text: want.text }
      else want.run()
    } else if (a.type === 'quit') this.quit(c)
    else if (a.type === 'order') this.order(c, a.key, a.id)
    else if (a.type === 'procedure') this.procedure(c, a.key, a.id)
    else if (a.type === 'buy') this.buy(c, a.key as Upgrade)
    else if (a.type === 'open' && this.phase === 'prep') {
      this.phase = 'open'
      this.phaseT = 0
      this.note('Doors are open', 'good')
    }
  }
  private useItem(c: Crew, obj: Item) {
    if (this.time - obj.used < 0.65) return
    obj.used = this.time
    if (obj.kind === 'cup') {
      c.coffee = 45
      c.tea = 0
    }
    if (obj.kind === 'heart') {
      c.tea = 30
      c.coffee = 0
    }
    this.pop('play', c.body, obj.kind)
    if (obj.kind === 'cup' || obj.kind === 'bell') return
    const p = this.patients.find(
      (q) =>
        !q.cheered &&
        !q.well &&
        !q.arrest &&
        q.stage !== 'leave' &&
        near(q, c.body) < 2.3 &&
        roomAt(q.x, q.z) === roomAt(c.body.x, c.body.z),
    )
    if (!p) return
    p.cheered = true
    p.mood = Math.min(100, p.mood + 24)
    this.speak(p, obj.kind === 'duck' ? 'Quack! I needed that.' : 'Thanks, doctor. I feel braver!')
    this.pop('heart', p)
    c.stats.help++
    c.stats.points += 10
  }
  private buy(c: Crew, id: Upgrade) {
    if (!upgradeIds.includes(id) || this.phase === 'over') return
    const desk = stationOf('desk')!
    if (near(c.body, desk) > 3.2) return
    const u = upgrades[id]
    if (
      this.ups.has(id) ||
      this.money < u.cost ||
      (id === 'nurse' && (!this.nurses.length || this.nurses.length >= 4))
    )
      return
    this.money -= u.cost
    this.ups.add(id)
    if (id === 'nurse') this.hire()
    this.note(c.name + ' bought ' + u.name.toLowerCase(), 'good')
    this.pop('buy', c.body, u.name)
  }
  quit(c: Crew) {
    const run = this.runs.get(c.op)
    c.op = ''
    c.hands = []
    c.body.lock = false
    if (!run) return
    run.aides = run.aides.filter((k) => k !== c.id)
    if (run.doc !== c.id) {
      this.crewUp(run)
      c.aide = false
      return
    }
    const heir = run.aides.shift()
    if (heir) {
      run.doc = heir
      const h = this.crew.get(heir)!
      h.aide = false
      h.hands = []
      run.op.pull = 0
      this.crewUp(run)
      this.note(h.name + ' takes over', 'info')
      return
    }
    this.runs.delete(run.key)
    const p = this.patient(run.patient)
    if (p && run.op.kind === p.need[0] && run.op.kind !== 'exam' && run.op.kind !== 'rx') p.saved = run.op
  }
  private crewUp(run: Run) {
    run.op.crew = run.aides.length + (run.nurse ? 0.5 : 0)
    if (!run.aides.length) {
      run.op.pull = run.nurse && major.includes(run.op.kind) ? 0.45 : 0
      run.op.calm = run.nurse && !major.includes(run.op.kind) ? 0.5 : 0
      run.op.hb = 0
    }
  }
  private patient(id?: string) {
    return id ? this.patients.find((p) => p.id === id) : undefined
  }
  siteOpen(s: Site) {
    return !s.up || this.ups.has(s.up)
  }
  private taken(id: string, but?: Patient) {
    return this.patients.some((p) => p !== but && (p.site === id || (p.home === id && p.stage === 'roam')))
  }
  private freeSite(need: Need, from: P, but?: Patient) {
    let best: Site | undefined,
      far = Infinity
    for (const s of sites) {
      if (!suits[need].includes(s.kind) || !this.siteOpen(s) || this.taken(s.id, but)) continue
      if (s.id === this.broken?.id && s.kind === 'xray') continue
      // Emergency beds stay free for emergencies when an exam room is open.
      const extra = s.kind === 'resus' && need !== 'cpr' ? 14 : s.kind === 'ward' && need !== 'rest' ? 40 : 0
      const d = route(from, local(s, 1, 0)) + extra
      if (d < far) {
        far = d
        best = s
      }
    }
    return best
  }
  settle(p: Patient, s: Site, by?: Crew) {
    p.stage = 'site'
    p.site = s.id
    p.lead = p.push = ''
    p.ride = 0
    p.speed = 0
    p.x = s.x
    p.z = s.z
    p.yaw = s.yaw
    p.pose = s.kind === 'exam' ? 'sit' : 'lie'
    p.wait = 0
    if (p.asleep) {
      p.asleep = false
      p.home = ''
      this.note(p.name + ' is back in bed', 'good')
      if (by) by.stats.points += 40
    }
    if (by) {
      by.lead = ''
      by.stats.moved++
      by.stats.points += 10
      for (const c of this.crew.values()) if (c.push === p.id) c.push = ''
    }
    this.pop('place', s)
  }
  private take(p: Patient, leader: string) {
    if (p.site) {
      const s = siteOf(p.site)!,
        at = local(s, 1.05, 0.2)
      p.x = at.x
      p.z = at.z
    }
    p.site = ''
    p.seat = -1
    p.lead = leader
    p.stage = 'follow'
    const slow = p.need[0] && major.includes(p.need[0] as Kind),
      after = p.need[0] === 'rest' && p.score.length > 1
    p.ride = p.arrest || slow || after || p.hp < 25 ? 2 : cond(p.ill).walk || p.asleep ? 0 : 1
    p.pose = p.ride === 2 ? 'lie' : p.ride ? 'seat' : 'walk'
  }
  // ---- Prompts ----
  prompts(c: Crew): Prompt[] {
    if (this.rounds) return this.rounds.prompts(c)
    const list: (Prompt & { d: number })[] = [],
      me = c.body
    const add = (
      k: Prompt['k'],
      text: string,
      at: P,
      run: () => void,
      o: { sub?: string; hold?: number; bias?: number } = {},
    ) => {
      const d = near(me, at)
      const turn = Math.atan2(-(at.x - me.x), -(at.z - me.z)) - c.look,
        off = 1 - Math.cos(turn)
      list.push({
        k,
        text,
        sub: o.sub,
        hold: o.hold,
        x: at.x,
        z: at.z,
        run,
        d: d + off * 0.45 + (o.bias ?? 0),
      })
    }
    if (c.op || c.item) return []
    const led = this.patient(c.lead)
    if (led) {
      const need: Need = led.arrest ? 'cpr' : (led.need[0] ?? 'rest')
      let best: Site | undefined,
        far = 2.6
      for (const s of sites) {
        if (!suits[need].includes(s.kind) || !this.siteOpen(s) || this.taken(s.id, led)) continue
        const d = Math.min(near(me, s), near(me, local(s, 1, 0)))
        if (d < far) {
          far = d
          best = s
        }
      }
      if (best) {
        const s = best
        add('E', 'Settle ' + first(led) + ' here', s, () => this.settle(led, s, c))
      }
      add('Q', 'Let go of ' + first(led), me, () => this.drop(c))
      return list
    }
    const pushed = this.patient(c.push)
    if (pushed) {
      add('Q', 'Let go', me, () => {
        pushed.push = ''
        c.push = ''
      })
      return list
    }
    for (const p of this.patients) {
      const s = siteOf(p.site),
        d = s ? Math.min(near(me, p), near(me, local(s, 0.8, 0)) + 0.5) : near(me, p)
      if (d > (s ? 2 : 1.9) || p.stage === 'leave' || p.stage === 'roll') continue
      this.offer(c, p, s, add)
      if (s && !p.well && !this.runs.has(p.id) && (p.need[0] !== 'exam' || p.arrest))
        add('B', 'Examine or choose a procedure', p, () => this.begin(c, p.id, 'exam', p, p))
    }
    for (const s of stations) if (near(me, s) < 1.5) this.service(c, s.id, s, add)
    if (this.broken) {
      const at = spots.broken[this.broken.id],
        key = 'fix'
      if (near(me, at) < 1.6 && !this.runs.has(key))
        add('E', 'Repair the ' + brokenName[this.broken.id], at, () => this.begin(c, key, 'fix', at), {
          bias: -0.6,
        })
    }
    list.sort((a, b) => a.d - b.d)
    const main = list.find((p) => p.k === 'E') ?? list[0]
    return main ? list.filter((p) => p.x === main.x && p.z === main.z) : []
  }
  private offer(
    c: Crew,
    p: Patient,
    s: Site | undefined,
    add: (
      k: 'E' | 'Q',
      text: string,
      at: P,
      run: () => void,
      o?: { sub?: string; hold?: number; bias?: number },
    ) => void,
  ) {
    const run = this.runs.get(p.id),
      who = first(p)
    if (run) {
      if (!run.aides.includes(c.id) && run.aides.length < 2 && run.op.kind !== 'exam')
        add('E', 'Assist ' + (this.crew.get(run.doc)?.name ?? 'the doctor'), p, () => this.join2(c, run), {
          sub: titles[run.op.kind],
          bias: -0.3,
        })
      return
    }
    if (p.arrest) {
      add('E', 'Start CPR', p, () => this.begin(c, p.id, 'cpr', p, p), {
        sub: who + ' has collapsed',
        bias: -1.2,
      })
      if (!s && this.freeSite('cpr', p, p)) add('Q', 'Load on a stretcher', p, () => this.lead(c, p))
      return
    }
    if (p.lead) {
      if (p.ride === 2 && !p.push && p.lead !== c.id && !p.lead.startsWith('n'))
        add(
          'E',
          'Push together',
          p,
          () => {
            p.push = c.id
            c.push = p.id
          },
          { sub: 'Twice as fast' },
        )
      return
    }
    if (p.asleep)
      return add('E', 'Guide ' + who + ' back', p, () => this.lead(c, p), {
        sub: 'Shh, sleepwalking',
        bias: -0.8,
      })
    if (p.trouble) {
      const [verb, text] = troubleText[p.trouble.kind]
      return add('E', verb, p, () => this.care(c, p), { hold: 1.8, sub: who + ' ' + text, bias: -0.5 })
    }
    const need = p.need[0]
    if (!need || p.well) return
    if (need === 'rest' && s?.kind === 'ward') {
      if (p.heal >= 1)
        return add('E', 'Discharge ' + who, p, () => this.discharge(p, c), { sub: 'Feels great', bias: -0.2 })
      if (!p.checked)
        add('E', 'Check vitals', p, () => this.care(c, p), {
          hold: 1.4,
          sub: who + ' heals faster when you look in',
        })
      if (p.heal > 0.55) add('Q', 'Send home early', p, () => this.discharge(p, c), { sub: 'Risky' })
      return
    }
    if (s && suits[need].includes(s.kind)) {
      if (need === 'rx') {
        const m = c.carry?.kind === 'med' ? c.carry : undefined
        if (m)
          add('E', `Give ${m.dose} ${meds[m.med].name}`, p, () => this.give(c, p), {
            sub: 'To ' + who,
            bias: -0.4,
          })
        else
          add('Q', 'Lead ' + who + ' away', p, () => this.lead(c, p), { sub: 'Medicine is in the pharmacy' })
        return
      }
      if (need !== 'rest') {
        const zone = zoneOf[s.kind],
          empty = need !== 'exam' && zone && !this.kits[zone] && !p.saved
        if (empty)
          add('E', 'No kits left', p, () => this.tell(c, 'Bring a box from Supply to the cart'), {
            sub: 'Restock the ' + cartName[zone] + ' cart',
          })
        else if (s.id === this.broken?.id)
          add('E', 'The machine is down', p, () => this.tell(c, 'Repair it first'), {})
        else
          add('E', verbs[need] + ' ' + who, p, () => this.begin(c, p.id, need as Kind, p, p), {
            sub: p.saved
              ? 'Continue: ' + titles[need as Kind]
              : need === 'exam'
                ? p.known
                  ? careLabel[cond(p.known).plan[0]] + ' recommended'
                  : 'Examine to find the cause'
                : titles[need as Kind],
          })
        add('Q', 'Lead ' + who + ' away', p, () => this.lead(c, p))
        return
      }
    }
    const title = needText[need]
    add('E', (p.ride ? 'Push ' : 'Lead ') + who, p, () => this.lead(c, p), { sub: 'To the ' + title[1] })
  }
  private service(
    c: Crew,
    id: StationId,
    at: P,
    add: (
      k: 'E' | 'Q',
      text: string,
      at: P,
      run: () => void,
      o?: { sub?: string; hold?: number; bias?: number },
    ) => void,
  ) {
    const s = c.stats
    if (id === 'rx1' || id === 'rx2') {
      if (this.runs.has(id)) return
      const n = this.patients.filter((p) => p.need[0] === 'rx' && p.site).length
      add('E', 'Pick up medicine', at, () => this.begin(c, id, 'rx', at), {
        sub: c.carry ? 'Replaces what you carry' : n ? `${n} waiting for medicine` : undefined,
        bias: 0.3,
      })
    } else if (id === 'desk')
      add(
        'E',
        'Open the hospital board',
        at,
        () => this.fx({ type: 'pop', kind: 'board', x: at.x, z: at.z }, c.id),
        {
          sub: 'Charts and upgrades',
        },
      )
    else if (id === 'box') {
      if (c.carry?.kind !== 'box')
        add('E', 'Take a supply box', at, () => {
          c.carry = { kind: 'box' }
          this.pop('pick', c.body)
        })
    } else if (id in carts) {
      const z = carts[id]
      if (c.carry?.kind === 'box' && this.kits[z] < kitMax)
        add(
          'E',
          'Refill the ' + cartName[z] + ' cart',
          at,
          () => {
            this.kits[z] = kitMax
            c.carry = undefined
            s.help++
            s.points += 25
            this.pop('place', c.body)
            this.note(c.name + ' restocked the ' + cartName[z] + ' cart', 'good')
          },
          { bias: -0.4 },
        )
    } else if (id === 'coffee') {
      if (c.coffee < 5)
        add(
          'E',
          'Drink coffee',
          at,
          () => {
            c.coffee = 45
            c.tea = 0
            this.pop('drink', c.body)
          },
          { sub: 'Run faster, hands shake' },
        )
    } else if (id === 'tea') {
      if (c.tea < 5)
        add(
          'E',
          'Drink chamomile tea',
          at,
          () => {
            c.tea = 60
            c.coffee = 0
            this.pop('drink', c.body)
          },
          { sub: 'Very steady hands' },
        )
    } else if (id === 'gen') {
      if (this.dark && !this.runs.has('gen'))
        add('E', 'Restart the generator', at, () => this.begin(c, 'gen', 'power', at), { bias: -1 })
    } else if (id === 'mask') {
      if (this.outbreak > 0 && !c.mask)
        add('E', 'Put on a mask', at, () => {
          c.mask = true
          c.germ = 0
          this.pop('pick', c.body)
        })
    }
  }
  tell(c: Crew, text: string) {
    this.fx({ type: 'pop', kind: 'tell', x: c.body.x, z: c.body.z, text }, c.id)
  }
  private lead(c: Crew, p: Patient) {
    this.drop(c)
    this.take(p, c.id)
    c.lead = p.id
    this.pop('pick', p)
  }
  private care(c: Crew | undefined, p: Patient) {
    if (p.trouble) {
      p.trouble = undefined
      p.hp = Math.min(100, p.hp + 12)
      p.mood = Math.min(100, p.mood + 10)
      if (c) {
        c.stats.help++
        c.stats.points += 25
      }
      this.pop('heart', p, first(p) + ' feels better')
    } else if (!p.checked) {
      p.checked = true
      p.mood = Math.min(100, p.mood + 15)
      if (c) {
        c.stats.help++
        c.stats.points += 10
      }
      this.pop('heart', p)
    }
  }
  // ---- Procedures ----
  begin(c: Crew, key: string, kind: Kind, at: P, p?: Patient) {
    if (this.runs.has(key) || c.op) return
    const s = siteOf(p?.site ?? '')
    let op = p?.saved && p.saved.kind === kind ? p.saved : undefined
    if (p && op) p.saved = undefined
    if (!op) {
      const seed = 1 + Math.floor(this.r() * 9999)
      op = start(
        kind,
        seed,
        this.level,
        p && ['xray', 'cast', 'therapy'].includes(kind)
          ? p.known === 'numbLeg' || p.known === 'leg'
            ? 'leg'
            : p.known === 'toy' || p.known === 'numb'
              ? p.known
              : 'arm'
          : key === 'fix'
            ? this.broken?.id
            : '',
      )
      const zone = s && zoneOf[s.kind]
      if (!this.rounds && zone && !['exam', 'cpr', 'rx'].includes(kind)) this.kits[zone]--
    }
    op.lamp = this.ups.has('lamp') ? 1 : 0
    op.fast = (kind === 'xray' && this.ups.has('xray')) || (kind === 'cpr' && this.ups.has('defib')) ? 1 : 0
    op.dark = this.dark > 0
    op.b = 63 // buttons that are still held must be released first
    op.swap = Math.max(op.swap, 0.35)
    // Known clues survive an interrupted exam.
    if (kind === 'exam' && p) op.a = [...clueKeys.map((k) => (p.clues[k] ? 1 : 0)), ...Array(9).fill(0), -1]
    const run: Run = { key, op, doc: c.id, aides: [], nurse: '', patient: p?.id, paid: false }
    this.runs.set(key, run)
    c.op = key
    c.aide = false
    c.hands = []
    c.body.lock = true
    c.body.vx = c.body.vz = 0
    this.stand(c, run, at)
    c.body.yaw = Math.atan2(-(at.x - c.body.x), -(at.z - c.body.z))
  }
  // Where the hands-on crew stands around a bed or a machine.
  private stand(c: Crew, run: Run, at: P) {
    const p = this.patient(run.patient),
      s = siteOf(p?.site ?? '')
    const side = c.aide ? run.aides.indexOf(c.id) : -1
    if (s) {
      const q =
        side < 0
          ? local(s, 0.88, s.kind === 'exam' ? 0 : -0.1)
          : local(s, side ? 0.88 : -0.88, side ? 0.9 : -0.1)
      c.body.x = q.x
      c.body.z = q.z
    } else if (p) {
      const a = side < 0 ? 0 : side ? 2.1 : -2.1,
        dx = Math.cos(a) * 0.75,
        dz = Math.sin(a) * 0.75
      c.body.x = p.x + dx
      c.body.z = p.z + dz
      eject(c.body, 0.3)
    }
    c.body.yaw = Math.atan2(-((s ?? p ?? at).x - c.body.x), -((s ?? p ?? at).z - c.body.z))
  }
  private join2(c: Crew, run: Run) {
    if (c.op || run.aides.length >= 2) return
    c.op = run.key
    c.aide = true
    c.hands = []
    c.body.lock = true
    c.body.vx = c.body.vz = 0
    run.aides.push(c.id)
    this.stand(c, run, c.body)
    this.crewUp(run)
  }
  private order(c: Crew, key: string, patient: string) {
    const run = this.runs.get(c.op),
      p = this.patient(run?.patient)
    if (
      this.phase === 'over' ||
      !run ||
      run.doc !== c.id ||
      run.op.kind !== 'exam' ||
      !p ||
      p.id !== patient ||
      p.arrest ||
      p.known !== p.ill ||
      p.need[0] !== 'exam' ||
      p.struck.includes(key)
    )
      return
    const order = orders.find(([id]) => id === key)
    if (!order) return
    const required = p.check
    if (required && !p.clues[required]) return
    if (orderFor(p.ill) !== key) {
      p.struck.push(key)
      c.stats.wrong++
      p.mood = Math.max(0, p.mood - 18)
      p.hp -= key === 'surgery' ? 55 : 24 + cond(p.ill).urgency * 6
      this.rate(-4)
      p.score.push(0)
      if (p.hp <= 0) return this.transfer(p, true)
      this.note(order[1] + ' made ' + first(p) + ' worse. Choose another treatment.', 'bad')
      this.pop('bad', p, 'Wrong treatment')
      this.speak(p, 'I feel worse, doctor')
      return
    }
    this.confirm(c, run, p)
    this.finishRun(run)
    this.note(first(p) + ' · ' + needText[p.need[0]][0], 'info')
  }
  private confirm(c: Crew, run: Run, p: Patient) {
    p.need = carePlan(p.known, p.need, 0)
    p.score.push(clamp(1 - run.op.slips * 0.1, 0, 1))
    c.stats.points += 20
  }
  private procedure(c: Crew, key: string, patient: string) {
    const run = this.runs.get(c.op),
      p = this.patient(run?.patient)
    if (
      this.phase === 'over' ||
      !run ||
      run.doc !== c.id ||
      run.op.kind !== 'exam' ||
      !p ||
      p.id !== patient ||
      !p.site ||
      p.well ||
      (!p.known && !p.arrest)
    )
      return
    const kind = procedures.find((k) => k === key)
    if (!kind) return
    const site = siteOf(p.site)!
    const zone = zoneOf[site.kind]
    if (zone && !this.kits[zone] && kind !== 'cpr' && kind !== 'rx' && p.saved?.kind !== kind)
      return this.tell(c, 'Restock the ' + cartName[zone] + ' cart first')
    if (site.id === this.broken?.id && kind !== 'cpr') return this.tell(c, 'Repair the machine first')
    if (!p.arrest && p.need[0] === 'exam' && cond(p.ill).plan[0] === kind) this.confirm(c, run, p)
    this.finishRun(run)
    this.begin(c, p.id, kind, p, p)
  }
  private finishRun(run: Run) {
    for (const id of [run.doc, ...run.aides]) {
      const c = this.crew.get(id)
      if (!c) continue
      c.op = ''
      c.aide = false
      c.hands = []
      c.body.lock = false
    }
    this.runs.delete(run.key)
  }
  private give(c: Crew, p: Patient) {
    const m = c.carry
    if (m?.kind !== 'med') return
    c.carry = undefined
    const known = cond(p.known),
      due = dose(p.weight)
    if (p.allergy === m.med) {
      p.hp -= 35
      p.mood -= 30
      this.rate(-4)
      this.wrong(c, p, 'is allergic to ' + meds[m.med].name + '!')
      return
    }
    const right =
      known.med !== undefined && m.med === (p.allergy === known.med ? backup(known.med) : known.med)
    if (!right) {
      p.hp -= 12
      p.mood -= 18
      this.rate(-2)
      this.wrong(c, p, 'got the wrong medicine')
      return
    }
    const off = Math.abs(m.dose - due)
    if (off) this.tell(c, `The right dose was ${due}`)
    this.advanceNeed(p, clamp(1 - off * 0.25, 0.3, 1), c)
  }
  private wrong(c: Crew, p: Patient, text: string) {
    c.stats.wrong++
    if (p.hp <= 0) return this.transfer(p, true)
    this.note(first(p) + ' ' + text, 'bad')
    this.pop('bad', p, 'Wrong medicine')
    this.speak(p, this.pick(['My ears taste purple', 'Why am I burping bubbles?', 'I can hear colours']))
  }
  private advanceNeed(p: Patient, q: number, c?: Crew) {
    const did = p.need.shift()
    p.score.push(q)
    p.mood = Math.min(100, p.mood + 14)
    p.wait = 0
    if (c) {
      const worth = did
        ? {
            rx: 30,
            shot: 45,
            drip: 50,
            xray: 40,
            cast: 60,
            splinter: 50,
            stitch: 65,
            toy: 130,
            appendix: 150,
            heart: 240,
            eye: 180,
            therapy: 55,
            cpr: 160,
            exam: 20,
            rest: 10,
          }[did]
        : 0
      c.stats.points += Math.round(worth * (0.5 + q * 0.5))
      c.stats.treated++
      if (q >= 0.99) c.stats.perfect++
    }
    if (!p.need.length) {
      p.well = true
      p.hp = Math.max(p.hp, 70)
      p.sayT = 0
      this.speak(
        p,
        this.pick([
          'I feel brand new!',
          'You are a wizard',
          'Ten out of ten, would get sick again',
          'Can I keep the gown?',
        ]),
      )
      this.discharge(p)
    } else this.note(`${first(p)}: ${needText[p.need[0]][0].toLowerCase()}`, 'info')
  }
  private complete(run: Run) {
    const c = this.crew.get(run.doc),
      { op } = run,
      p = this.patient(run.patient),
      q = quality(op)
    this.finishRun(run)
    if (!c) return
    c.stats.slips += op.slips
    if (this.rounds && p) {
      this.rounds.complete(c, p, op.kind, q)
      return
    }
    if (p && op.kind !== (p.arrest ? 'cpr' : p.need[0])) {
      // The patient still needs the original treatment. Never award a save,
      // discharge, or assistant points for completing the wrong procedure.
      const invasive = major.includes(op.kind)
      c.stats.wrong++
      p.score.push(0)
      p.hp -= invasive ? 35 : 12
      p.mood = Math.max(0, p.mood - 14)
      this.rate(invasive ? -4 : -2)
      if (p.hp <= 0) return this.transfer(p, true)
      const next = carePlan(p.known, p.need, p.arrest)[0]
      this.note(first(p) + ' · ' + careLabel[next] + ' still needed. Reputation fell.', 'bad')
      this.speak(p, 'That didn’t help, doctor!')
      this.pop('bad', p, 'Wrong procedure')
      return
    }
    if (op.kind === 'rx') {
      c.carry = { kind: 'med', med: op.pick, dose: op.dose }
      if (p) return this.give(c, p)
      this.pop('pick', c.body, `${op.dose} ${meds[op.pick].name}`)
      return
    }
    if (op.kind === 'power') {
      this.dark = 0
      if (this.event?.kind === 'power') this.event = undefined
      this.note(c.name + ' brought the lights back', 'good')
      this.pop('good', c.body, 'Power is back')
      this.rate(2)
      c.stats.points += 60
      c.stats.help++
      return
    }
    if (op.kind === 'fix') {
      this.broken = undefined
      if (this.event?.kind === 'broken') this.event = undefined
      this.note(c.name + ' fixed the machine', 'good')
      this.pop('good', c.body, 'Fixed')
      c.stats.points += 50
      c.stats.help++
      return
    }
    if (!p) return
    for (const id of run.aides) {
      const a = this.crew.get(id)
      if (!a) continue
      a.stats.assists++
      a.stats.points += major.includes(op.kind) ? 90 : 30
    }
    if (op.kind === 'cpr') {
      p.arrest = 0
      p.hp = 55
      p.mood = Math.min(100, p.mood + 20)
      if (p.stage === 'floor') {
        p.stage = 'wait'
        p.ride = 2
        p.pose = 'lie'
      }
      if (!p.need.includes('rest')) p.need.push('rest')
      c.stats.saves++
      c.stats.points += 120
      p.score.push(q)
      this.rate(4)
      this.note(`${c.name} brought ${first(p)} back`, 'good')
      this.pop('good', p, 'Pulse is back')
      return
    }
    if (['splinter', 'stitch'].includes(op.kind) || major.includes(op.kind)) {
      c.stats.surgeries++
      c.stats.surgerySlips += op.slips
    }
    this.pop(q > 0.94 ? 'perfect' : 'good', p, q > 0.94 ? 'Perfect!' : q > 0.7 ? 'Well done' : 'It will do')
    const site = siteOf(p.site)
    this.advanceNeed(p, site && !suits[op.kind].includes(site.kind) ? q * 0.85 : q, c)
  }
  private rate(n: number) {
    this.rep = clamp(this.rep + n, 0, 100)
  }
  speak(p: Patient, text: string) {
    p.say = text
    p.sayT = 4
  }
  discharge(p: Patient, c?: Crew) {
    const early = !p.well && p.heal < 1
    if (early && this.r() > p.heal) {
      p.hp -= 25
      p.mood -= 15
      this.note(first(p) + ' was not ready to go home', 'bad')
      this.pop('bad', p, 'Too early')
      this.rate(-3)
      return
    }
    const s = siteOf(p.site)
    if (s) {
      const at = local(s, 1.05, 0.2)
      p.x = at.x
      p.z = at.z
    }
    p.site = p.home = ''
    p.stage = 'leave'
    p.pose = 'walk'
    p.ride = 0
    p.well = true
    p.need = []
    this.reward(p, c)
  }
  reward(p: Patient, c?: Crew) {
    const q = p.score.length ? p.score.reduce((a, b) => a + b, 0) / p.score.length : 0.8
    const pay = Math.round(cond(p.ill).pay * (0.55 + 0.45 * q) * (0.85 + p.mood / 400) * (p.vip ? 2 : 1))
    this.money += pay
    this.earned += pay
    this.cured++
    this.qualities.push(q)
    this.rate(1 + q * 2.4 + (p.vip ? 4 : 0))
    if (c) c.stats.points += 15
    this.pop('cash', p, '+$' + pay)
    if (!p.sayT)
      this.speak(
        p,
        this.pick([
          'Bye! Lovely food!',
          'Best nap of my life',
          'I shall tell everyone',
          'Free to sneeze again',
        ]),
      )
  }
  // ---- Patients ----
  arrive(ill?: Illness, o: { vip?: boolean; critical?: boolean; slot?: number; mystery?: boolean } = {}) {
    if (this.patients.length >= 16) return
    this.arrivals++
    const age = this.r() < 0.18 ? 0 : this.r() < 0.25 ? 2 : 1
    const id = 'p' + ++this.serial
    const kind = ill ?? this.choose()
    const weight = age === 0 ? this.pick([20, 40]) : this.pick([60, 60, 80, 80, 100])
    const med = conditions[kind] as { med?: number }
    const p: Patient = {
      id,
      name:
        this.pick(names.filter((n) => !this.patients.some((q) => first(q) === n))) +
        ' ' +
        this.pick(surnames),
      look: 1 + Math.floor(this.r() * 99999),
      age: age as 0 | 1 | 2,
      ill: kind,
      weight,
      allergy:
        med.med !== undefined && this.r() < [0.1, 0.25, 0.4][this.level] && this.arrivals > 2 ? med.med : -1,
      x: spots.street.x + (this.r() - 0.5) * 2,
      z: spots.street.z,
      yaw: 0,
      speed: 0,
      stage: 'walkin',
      pose: 'walk',
      ride: 0,
      site: '',
      seat: -1,
      lead: '',
      push: '',
      hp: 88 - cond(kind).urgency * 12,
      mood: 100,
      need: ['exam'],
      known: kind,
      clues: {},
      struck: [],
      heal: 0,
      checked: false,
      risky: this.r() < 0.55,
      arrest: 0,
      vip: !!o.vip,
      sick: false,
      asleep: false,
      well: false,
      say: '',
      sayT: 0,
      score: [],
      wait: 0,
      home: '',
    }
    // Most referrals come with a diagnosis. Keep the first arrival simple.
    if (o.mystery ?? (this.arrivals > 1 && p.look % 10 === 0)) {
      p.known = ''
      p.check = checkFor(kind)
    }
    if (o.critical) {
      const slot = o.slot ?? 0
      p.x = spots.ambulance.x
      p.z = spots.ambulance.z + (slot - 0.5) * 0.9
      p.stage = 'roll'
      p.pose = 'lie'
      p.ride = 2
      p.goal = spots.handover[slot % 3]
      p.wait = -slot * 1.4
    } else if (!cond(kind).walk) p.ride = 1
    this.speak(p, p.known ? 'My chart says ' + cond(kind).name.toLowerCase() : this.pick(cond(kind).say))
    this.patients.push(p)
    return p
  }
  private choose(): Illness {
    const f = this.clock / this.length,
      late = f + this.level * 0.1 - (this.level === 0 ? 0.05 : 0)
    const tier = this.arrivals < 2 ? 0 : late > 0.45 ? 3 : late > 0.24 ? 2 : late > 0.08 ? 1 : 0
    const list = illnesses.filter(
      (k) => cond(k).tier <= tier && !this.patients.some((p) => p.ill === k && !p.well),
    )
    // New kinds of cases come up more often than the ones everybody has seen.
    const bag = list.flatMap((k) => Array<Illness>(cond(k).tier === tier ? 3 : 2).fill(k))
    return this.pick(bag.length ? bag : illnesses)
  }
  private go(a: P & { yaw: number; speed: number }, to: P, speed: number, dt: number, stop = 0.15) {
    const d = near(a, to)
    if (d <= stop) {
      a.speed = 0
      return true
    }
    const way = toward(a, to) ?? to,
      l = near(a, way) || 1
    a.speed += (speed - a.speed) * Math.min(1, dt * 6)
    const step = Math.min(a.speed * dt, d)
    a.x += ((way.x - a.x) / l) * step
    a.z += ((way.z - a.z) / l) * step
    eject(a, 0.24)
    const want = Math.atan2(-(way.x - a.x), -(way.z - a.z))
    if (l > 0.05) a.yaw += Math.atan2(Math.sin(want - a.yaw), Math.cos(want - a.yaw)) * Math.min(1, dt * 9)
    return false
  }
  private stepPatient(p: Patient, dt: number) {
    const info = cond(p.ill)
    p.sayT = Math.max(0, p.sayT - dt)
    if (!p.sayT) p.say = ''
    const run = this.runs.get(p.id)
    if (!this.rounds && this.phase !== 'over' && !p.well && p.stage !== 'roll') {
      if (p.arrest > 0) {
        const helped =
          run || this.nurses.some((n) => n.task?.kind === 'cpr' && n.task.id === p.id && n.task.t > 0)
        p.arrest = Math.max(0.01, p.arrest - dt * (run ? 0.25 : helped ? 0.45 : 1))
        if (p.arrest <= 0.01) return this.transfer(p)
      } else {
        const rest = p.stage === 'site' && p.need[0] === 'rest'
        let drain = [0.04, 0.12, 0.26][info.urgency] * [0.7, 1, 1.35][this.level]
        if (rest) drain = p.trouble ? 0.9 : -0.8
        else if (run) drain *= 0.4
        else if (p.saved && major.includes(p.saved.kind)) drain = 0.9
        p.hp = Math.min(100, p.hp - drain * dt)
        const slow = this.ups.has('chairs') && p.stage === 'wait' ? 0.6 : 1
        const lag = p.lead || run || p.stage === 'walkin' ? 0 : rest ? 0.06 : p.stage === 'site' ? 0.32 : 0.52
        p.mood = Math.max(
          0,
          p.mood -
            lag * [0.7, 1, 1.25][this.level] * slow * (p.vip ? 1.7 : 1) * (this.outbreak ? 1.3 : 1) * dt,
        )
        if (p.hp <= 0) this.collapse(p)
      }
    }
    if (
      !this.rounds &&
      p.mood <= 0 &&
      !p.well &&
      !p.arrest &&
      !run &&
      !p.lead &&
      p.stage !== 'floor' &&
      p.stage !== 'leave'
    ) {
      this.left++
      this.rate(p.vip ? -10 : -6)
      this.note(first(p) + ' got tired of waiting and left', 'bad')
      this.pop('bad', p, 'Left')
      this.speak(p, 'I will ask the internet!')
      if (p.site) this.unseat(p)
      p.stage = 'leave'
      p.pose = 'walk'
      p.ride = 0
      p.need = []
    }
    switch (p.stage) {
      case 'walkin': {
        const desk = { x: spots.checkin.x + ((this.serial * 7 + p.look) % 3) - 1, z: spots.checkin.z }
        if (this.go(p, desk, p.ride ? 1.9 : 2.2, dt, 0.4)) {
          p.stage = 'checkin'
          p.pose = p.ride ? 'seat' : 'stand'
          p.wait = 0
          p.yaw = 0
        }
        break
      }
      case 'checkin':
        p.wait += dt
        if (p.wait > 1.3) {
          p.stage = 'wait'
          p.wait = 0
          const free = seats.map((_, i) => i).filter((i) => !this.patients.some((q) => q.seat === i))
          p.seat = p.ride || !free.length ? -1 : this.pick(free)
          p.goal = p.seat >= 0 ? seats[p.seat] : { x: -1.5 + (p.look % 5) * 0.9, z: 11.4 }
        }
        break
      case 'wait':
        p.wait += dt
        if (p.goal) {
          p.pose = p.ride === 2 ? 'lie' : p.ride ? 'seat' : 'walk'
          const s = seats[p.seat],
            front = s ? { x: s.x - Math.sin(s.yaw) * 0.62, z: s.z - Math.cos(s.yaw) * 0.62 } : p.goal
          // A low table can block the exact point in front of a seat.
          if (this.go(p, front, 2, dt, 0.25) || (s && near(p, s) < 1.45)) {
            p.goal = undefined
            if (s) {
              p.x = s.x
              p.z = s.z
              p.yaw = s.yaw
              p.pose = 'seat'
            } else p.pose = p.ride === 2 ? 'lie' : p.ride ? 'seat' : 'stand'
          }
        }
        break
      case 'follow': {
        const l = this.crew.get(p.lead)?.body ?? this.nurses.find((n) => n.id === p.lead)
        if (!l) {
          this.release(p)
          break
        }
        if (p.ride) {
          const ahead = p.ride === 2 ? 1.45 : 0.95,
            to = { x: l.x - Math.sin(l.yaw) * ahead, z: l.z - Math.cos(l.yaw) * ahead }
          eject(to, 0.26)
          const k = Math.min(1, dt * 12)
          p.x += (to.x - p.x) * k
          p.z += (to.z - p.z) * k
          const face = p.ride === 2 ? l.yaw + Math.PI : l.yaw
          p.yaw += Math.atan2(Math.sin(face - p.yaw), Math.cos(face - p.yaw)) * k
        } else {
          const d = near(p, l)
          if (d > 1.15) {
            this.go(p, l, d > 3 ? 4.6 : 3.3, dt, 1)
            p.pose = 'walk'
          } else {
            p.speed = 0
            p.pose = 'stand'
          }
        }
        break
      }
      case 'site':
        if (p.need[0] === 'rest' && siteOf(p.site)?.kind === 'ward') this.rest(p, dt)
        break
      case 'leave':
        if (this.go(p, spots.street, p.well ? 2.7 : 2.9, dt, 1))
          this.patients = this.patients.filter((q) => q !== p)
        break
      case 'roll':
        p.wait += dt
        if (p.wait > 1 && this.go(p, p.goal ?? spots.handover[0], 3, dt, 0.3)) {
          p.stage = 'wait'
          p.goal = undefined
          p.wait = 0
        }
        break
      case 'roam': {
        p.pose = 'walk'
        if (!p.goal) p.goal = this.pick([spots.idle[1], spots.idle[2], { x: 14, z: 11 }, { x: -6, z: 12 }])
        if (this.go(p, p.goal, 1.15, dt, 0.5)) {
          if (p.goal === spots.street) {
            this.patients = this.patients.filter((q) => q !== p)
            this.left++
            this.rate(-6)
            this.note(first(p) + ' sleepwalked into a taxi', 'bad')
          }
          p.goal = p.wait > 12 ? spots.street : undefined
        }
        p.wait += dt
        break
      }
    }
  }
  private unseat(p: Patient) {
    const s = siteOf(p.site)
    if (s) Object.assign(p, local(s, 1.05, 0.2))
    p.site = ''
  }
  private rest(p: Patient, dt: number) {
    if (p.trouble) {
      p.trouble.t += dt
      return
    }
    if (this.dark) return
    const before = p.heal
    p.heal = Math.min(1, p.heal + dt / (p.checked ? 24 : 34))
    if (p.risky && before < 0.4 && p.heal >= 0.4) {
      p.risky = false
      p.trouble = { kind: this.pick(['fever', 'pain', 'scared', 'dip'] as const), t: 0 }
      this.note(first(p) + ' ' + troubleText[p.trouble.kind][1], 'bad')
      this.pop('alarm', p)
    }
    if (before < 1 && p.heal >= 1)
      this.speak(p, this.pick(['I feel great!', 'Can I go dancing now?', 'Good as new']))
  }
  private collapse(p: Patient) {
    p.hp = 0
    p.arrest = [90, 70, 55][this.level]
    p.trouble = undefined
    p.asleep = false
    const run = this.runs.get(p.id)
    if (run) {
      if (run.op.kind === p.need[0] && run.op.kind !== 'exam' && run.op.kind !== 'rx') p.saved = run.op
      this.finishRun(run)
    }
    if (p.stage !== 'site' && !p.lead) {
      if (p.seat >= 0) {
        const s = seats[p.seat]
        p.x = s.x - Math.sin(s.yaw) * 1
        p.z = s.z - Math.cos(s.yaw) * 1
      }
      p.stage = p.ride === 2 ? 'wait' : 'floor'
      p.pose = p.ride === 2 ? 'lie' : 'floor'
      p.seat = -1
      p.goal = undefined
      p.speed = 0
    }
    this.note(first(p) + ' collapsed! Start CPR', 'bad')
    this.pop('alarm', p, 'Code blue')
  }
  private transfer(p: Patient, fatal = false) {
    this.lost++
    if (fatal) this.deaths++
    this.rate(fatal ? -16 : -11)
    this.note(
      first(p) + (fatal ? ' died after the wrong treatment' : ' was flown to the city hospital'),
      'bad',
    )
    this.pop('bad', p, fatal ? 'Patient died' : 'Transferred')
    const run = this.runs.get(p.id)
    if (run) this.finishRun(run)
    this.patients = this.patients.filter((q) => q !== p)
    for (const c of this.crew.values()) {
      if (c.lead === p.id) c.lead = ''
      if (c.push === p.id) c.push = ''
    }
  }
  // ---- Events ----
  trigger(kind: EventKind) {
    const waiting = this.patients.filter(
        (p) => p.stage === 'wait' && !p.goal && !p.arrest && !p.lead && p.seat >= 0,
      ),
      resting = this.patients.filter(
        (p) =>
          p.stage === 'site' && p.need[0] === 'rest' && !p.trouble && p.heal < 0.85 && !this.runs.has(p.id),
      )
    if (kind === 'collapse' && !waiting.length) return false
    if (kind === 'sleepwalk' && !resting.length) return false
    if (
      (kind === 'power' && this.dark) ||
      (kind === 'broken' && this.broken) ||
      (kind === 'outbreak' && this.outbreak)
    )
      return false
    if (
      (kind === 'ambulance' || kind === 'crash') &&
      (this.ambulance >= 0 || this.patients.some((p) => p.stage === 'roll'))
    )
      return false
    if (kind === 'ambulance' || kind === 'crash') this.ambulance = 0
    if (kind === 'power') this.dark = 0.01
    if (kind === 'broken') this.broken = { id: this.pick(['xray', 'theatre1', 'resus'] as const), t: 0 }
    if (kind === 'outbreak') {
      this.outbreak = 60
      for (const p of this.patients) if (p.stage === 'wait' && this.r() < 0.6) p.sick = true
      this.arrive('flu')!.sick = true
      if (this.capacity > 2) this.arrive('cold')!.sick = true
    }
    if (kind === 'vip') this.arrive(undefined, { vip: true })
    if (kind === 'collapse') this.collapse(this.pick(waiting))
    if (kind === 'sleepwalk') {
      const p = this.pick(resting)
      p.home = p.site
      this.unseat(p)
      p.asleep = true
      p.stage = 'roam'
      p.pose = 'walk'
      p.wait = 0
      p.goal = undefined
    }
    this.event = { kind, t: 0 }
    this.lastEvents = [...this.lastEvents.slice(-3), kind]
    this.pop('event', spots.spawn, kind)
    return true
  }
  private direct(dt: number) {
    if (this.event) {
      this.event.t += dt
      const long =
        this.event.kind === 'power' || this.event.kind === 'broken' || this.event.kind === 'outbreak'
      if (this.event.t > (long ? 75 : 9)) this.event = undefined
    }
    if (this.ambulance >= 0) {
      const before = this.ambulance
      this.ambulance += dt
      if (before < 6 && this.ambulance >= 6) {
        const crash = this.lastEvents.at(-1) === 'crash'
        if (crash) {
          const list: Illness[] = ['arm', 'leg', 'cut']
          list.forEach((ill, slot) => this.arrive(ill, { critical: true, slot }))
        } else {
          const ill = this.pick(['appendix', 'heart', 'bump', 'leg'] as const),
            late = this.clock / this.length > 0.3
          const p = this.arrive(late ? ill : 'bump', { critical: true })
          if (p) {
            p.hp = 50
            if (p.ill === 'bump') {
              p.hp = 0.1
              p.arrest = [95, 75, 60][this.level]
            }
          }
        }
      }
      if (this.ambulance > 24) this.ambulance = -1
    }
    if (this.dark) {
      this.dark += dt
      if (this.dark > 90) this.dark = 0
    }
    if (this.outbreak > 0) {
      this.outbreak = Math.max(0, this.outbreak - dt)
      for (const c of this.crew.values()) {
        const close = this.patients.some((p) => p.sick && near(p, c.body) < 2.6)
        if (c.mask || !close) c.germ = Math.max(0, c.germ - dt * 0.1)
        else if ((c.germ += dt * 0.14) >= 1) {
          c.germ = 0
          c.sneeze = 28
          this.note(c.name + ' caught the sneezes', 'bad')
        }
      }
      if (!this.outbreak) {
        for (const c of this.crew.values()) c.mask = false
        for (const p of this.patients) p.sick = false
        this.note('The outbreak is over', 'good')
      }
    }
    if (this.phase !== 'open') return
    this.nextArrival -= dt
    const left = this.length - this.clock
    if (this.nextArrival <= 0 && left > 45) {
      const load = this.patients.filter((p) => !p.well && p.stage !== 'leave').length
      if (load < 3 + this.capacity * 2.2) this.arrive()
      this.nextArrival = this.gap() * (0.75 + this.r() * 0.5)
    }
    // An empty hospital is boring.
    if (left > 45 && !this.patients.some((p) => !p.well && p.stage !== 'leave'))
      this.nextArrival = Math.min(this.nextArrival, 3)
    this.nextEvent -= dt
    if (this.nextEvent <= 0 && left > 60) {
      const all: EventKind[] = ['ambulance', 'power', 'outbreak', 'vip', 'broken', 'collapse', 'sleepwalk']
      if (this.capacity > 1.9 || this.clock > this.length * 0.5) all.push('crash')
      const bag = all.filter((k) => !this.lastEvents.includes(k))
      this.nextEvent = this.trigger(this.pick(bag)) ? [118, 88, 66][this.level] * (0.8 + this.r() * 0.4) : 4
    }
  }
  // ---- Nurses ----
  private stepNurse(n: Nurse, dt: number) {
    n.think -= dt
    const t = n.task
    if (!t) {
      if (n.think <= 0) {
        n.think = 0.8
        n.task = this.job(n)
      }
      if (!n.task) this.go(n, spots.idle[n.i % spots.idle.length], 2, dt, 0.4)
      return
    }
    const done = () => {
      const p = this.patient(n.lead)
      if (p?.lead === n.id) this.release(p)
      n.lead = ''
      n.task = undefined
      n.think = 0.4
    }
    const p = this.patient(t.id)
    const pace = 3
    switch (t.kind) {
      case 'lead': {
        if (!p || p.arrest || p.well || (p.lead && p.lead !== n.id) || this.runs.has(p.id)) return done()
        if (!n.lead) {
          if (p.stage !== 'wait' && p.stage !== 'site' && p.stage !== 'roam') return done()
          if (this.go(n, p, pace, dt, p.pose === 'seat' ? 1.85 : 1.25)) {
            this.take(p, n.id)
            n.lead = p.id
          }
          return
        }
        const s = this.freeSite(p.need[0] ?? 'rest', p, p)
        if (!s) return done()
        // Give followers time to catch up, then use the same placement rule
        // as a human escort if a chair or low table has trapped the follower.
        if (!this.go(n, local(s, 1.05, 0.2), p.ride === 2 ? 2 : 2.5, dt, 0.25)) {
          t.t = 0
          return
        }
        t.t += dt
        if (near(p, s) < 2.6 || t.t > 2) {
          this.settle(p, s)
          n.lead = ''
          done()
        }
        return
      }
      case 'send':
        if (!p || p.heal < 1 || p.stage !== 'site' || this.runs.has(p.id)) return done()
        if (this.go(n, local(siteOf(p.site)!, 1.05, 0), pace, dt, 0.4)) {
          t.t += dt
          if (t.t > 1.5) {
            this.discharge(p)
            done()
          }
        }
        return
      case 'care':
        if (!p?.trouble || p.stage !== 'site') return done()
        if (this.go(n, local(siteOf(p.site)!, 1.05, 0), pace, dt, 0.4)) {
          t.t += dt
          if (t.t > 3) {
            this.care(undefined, p)
            done()
          }
        }
        return
      case 'cpr': {
        if (!p?.arrest || this.runs.has(p.id)) return done()
        const s = siteOf(p.site)
        if (this.go(n, s ? local(s, 0.95, 0) : p, 4.4, dt, s ? 0.3 : 0.8)) {
          t.t += dt
          // A nurse alone manages it eventually, a doctor is much faster.
          if (t.t > 55) {
            p.arrest = 0
            p.hp = 40
            if (p.stage === 'floor') {
              p.stage = 'wait'
              p.ride = 2
              p.pose = 'lie'
            }
            if (!p.need.includes('rest')) p.need.push('rest')
            this.note(n.name + ' brought ' + first(p) + ' back', 'good')
            done()
          }
        }
        return
      }
      case 'assist': {
        const run = this.runs.get(t.id)
        if (!run || !p || (run.nurse && run.nurse !== n.id)) return done()
        const s = siteOf(p.site)
        if (!s) return done()
        if (this.go(n, local(s, -0.9, 0.35), 3.6, dt, 0.35)) {
          n.yaw = Math.atan2(-(s.x - n.x), -(s.z - n.z))
          if (!run.nurse) {
            run.nurse = n.id
            this.crewUp(run)
          }
          if (run.op.gas < 0.3) run.op.gas = 0.75
          if (run.op.wet > 0.35) run.op.wet = Math.max(0.2, run.op.wet - dt * 0.12)
        }
        return
      }
      case 'restock': {
        const cart = stationOf(t.id)!,
          z = carts[t.id]
        if (this.kits[z] >= kitMax - 1) {
          n.carry = false
          return done()
        }
        if (!n.carry) {
          if (this.go(n, stationOf('box')!, pace, dt, 0.4)) n.carry = true
        } else if (this.go(n, cart, 2.7, dt, 0.4)) {
          this.kits[z] = kitMax
          n.carry = false
          done()
        }
        return
      }
      case 'gen':
        if (!this.dark || this.runs.has('gen')) return done()
        if (this.go(n, stationOf('gen')!, 3.6, dt, 0.4)) {
          t.t += dt
          if (t.t > 8) {
            this.dark = 0
            if (this.event?.kind === 'power') this.event = undefined
            this.note(n.name + ' restarted the generator', 'good')
            done()
          }
        }
        return
      case 'fix':
        if (!this.broken || this.runs.has('fix')) return done()
        if (this.go(n, spots.broken[this.broken.id], pace, dt, 0.5)) {
          t.t += dt
          if (t.t > 10) {
            this.broken = undefined
            if (this.event?.kind === 'broken') this.event = undefined
            this.note(n.name + ' fixed the machine', 'good')
            done()
          }
        }
    }
  }
  private job(n: Nurse): Nurse['task'] {
    const busy = new Set(this.nurses.filter((m) => m !== n && m.task).map((m) => m.task!.id))
    const free = (id: string) => !busy.has(id)
    const nearest = (list: Patient[]) => list.sort((a, b) => near(n, a) - near(n, b))[0]
    if (this.rounds) {
      for (const run of this.runs.values())
        if (major.includes(run.op.kind) && !run.nurse && free(run.key))
          return { kind: 'assist', id: run.key, t: 0 }
      return
    }
    const down = this.patients.find((p) => p.arrest && !p.lead && !this.runs.has(p.id) && free(p.id))
    if (down) return { kind: 'cpr', id: down.id, t: 0 }
    if (this.dark > 22 && free('gen') && !this.runs.has('gen')) return { kind: 'gen', id: 'gen', t: 0 }
    const walker = this.patients.find((p) => p.asleep && !p.lead && p.wait > 14 && free(p.id))
    if (walker) return { kind: 'lead', id: walker.id, t: 0 }
    for (const run of this.runs.values())
      if (major.includes(run.op.kind) && !run.nurse && !run.aides.length && free(run.key))
        return { kind: 'assist', id: run.key, t: 0 }
    const care = this.patients.find((p) => p.trouble && p.trouble.t > 7 && free(p.id))
    if (care) return { kind: 'care', id: care.id, t: 0 }
    const ready = this.patients.find(
      (p) => p.stage === 'site' && p.need[0] === 'rest' && p.heal >= 1 && !this.runs.has(p.id) && free(p.id),
    )
    if (ready) return { kind: 'send', id: ready.id, t: 0 }
    const move = this.patients.filter((p) => {
      if (p.arrest || p.well || p.lead || p.asleep || !p.need[0] || !free(p.id) || this.runs.has(p.id))
        return false
      if (p.stage !== 'site' && (p.stage !== 'wait' || p.goal)) return false
      const s = siteOf(p.site)
      if (s && suits[p.need[0]].includes(s.kind) && p.need[0] !== 'rest') return false
      if (s?.kind === 'ward' && p.need[0] === 'rest') return false
      if (this.crew.size && [...this.crew.values()].some((c) => near(c.body, p) < 1.6 && !c.op)) return false
      return !!this.freeSite(p.need[0], p, p)
    })
    if (move.length) {
      const urgent = move.filter((p) => p.hp < 45 || p.vip)
      return { kind: 'lead', id: nearest(urgent.length ? urgent : move).id, t: 0 }
    }
    if (this.broken && this.broken.t > 25 && free('fix') && !this.runs.has('fix'))
      return { kind: 'fix', id: 'fix', t: 0 }
    for (const [id, z] of Object.entries(carts))
      if (this.kits[z] <= 2 && free(id)) return { kind: 'restock', id, t: 0 }
  }
  // ---- Time ----
  tick(dt: number, keys: (id: string) => readonly string[] = () => []) {
    this.time += dt
    this.phaseT += dt
    for (const c of this.crew.values()) this.stepCrew(c, dt, keys(c.id))
    if (this.phase === 'over') return
    for (const obj of this.items) if (fly(obj, dt)) this.pop('bounce', obj)
    if (this.phase === 'prep') {
      if (!this.rounds && this.phaseT > 25) {
        this.phase = 'open'
        this.phaseT = 0
        this.note('Doors are open', 'good')
      }
    } else if (this.phase === 'open') {
      this.clock += dt
      if (this.clock >= this.length) {
        this.phase = 'closing'
        this.phaseT = 0
        this.note('Shift is over. Finish the last treatments', 'info')
      }
    }
    if (this.broken) this.broken.t += dt
    if (this.rounds) this.rounds.tick(dt)
    else if (this.phase !== 'prep') this.direct(dt)
    for (const p of [...this.patients]) this.stepPatient(p, dt)
    for (const n of this.nurses) this.stepNurse(n, dt)
    this.part(dt)
    for (const run of this.runs.values()) {
      run.op.dark = this.dark > 0
      if (run.nurse && !this.nurses.some((n) => n.id === run.nurse && n.task?.id === run.key)) {
        run.nurse = ''
        this.crewUp(run)
      }
      // A player on the retractor tires, so hands have to be swapped now and then.
      if (major.includes(run.op.kind) && run.aides.length) {
        const want = run.op.hb & 2 ? 1 : run.nurse ? 0.45 : 0
        run.op.pull += (want - run.op.pull) * Math.min(1, dt * 4)
      }
    }
    if (this.phase === 'closing') {
      const working = [...this.runs.values()].some((r) => r.patient)
      if (this.phaseT > 45 || (!working && this.phaseT > 5)) this.finish()
    }
  }
  // People keep a little distance from each other.
  private part(dt: number) {
    const list: P[] = [
      ...this.patients.filter(
        (p) =>
          ['walkin', 'wait', 'follow', 'leave', 'roam'].includes(p.stage) &&
          p.pose !== 'seat' &&
          p.pose !== 'lie',
      ),
      ...this.nurses,
    ]
    for (let i = 0; i < list.length; i++)
      for (let j = i + 1; j < list.length; j++) {
        const a = list[i],
          b = list[j],
          d = near(a, b)
        if (d > 0.55 || d < 0.001) continue
        const k = ((0.55 - d) * dt * 3) / d,
          x = (a.x - b.x) * k,
          z = (a.z - b.z) * k
        a.x += x
        a.z += z
        b.x -= x
        b.z -= z
        eject(a, 0.22)
        eject(b, 0.22)
      }
  }
  private stepCrew(c: Crew, dt: number, keys: readonly string[]) {
    c.coffee = Math.max(0, c.coffee - dt)
    c.tea = Math.max(0, c.tea - dt)
    c.sneeze = Math.max(0, c.sneeze - dt)
    c.body.pace =
      (this.ups.has('shoes') ? 1.15 : 1) *
      (c.coffee ? 1.18 : 1) *
      (c.duty.effect === 9 ? 1.65 : c.duty.effect === 8 ? 0.74 : 1)
    const led = this.patient(c.lead) ?? this.patient(c.push)
    c.body.load = led
      ? led.ride === 2
        ? led.push
          ? 0.02
          : 0.42
        : led.ride
          ? 0.2
          : 0.06
      : c.carry?.kind === 'box'
        ? 0.14
        : 0
    // One queued sample per tick, plus a reserve against a stalled connection.
    c.credit = Math.min(backlog, c.credit + 1)
    const pushing = this.patient(c.push)
    if (c.push && (!pushing || pushing.push !== c.id || !pushing.lead)) {
      if (pushing?.push === c.id) pushing.push = ''
      c.push = ''
    }
    if (pushing && c.push) {
      // The helper is carried along at the foot of the stretcher.
      const l = this.crew.get(pushing.lead)
      if (l) {
        const side = {
          x: pushing.x + Math.cos(l.body.yaw) * 0.75,
          z: pushing.z - Math.sin(l.body.yaw) * 0.75,
        }
        c.body.x += (side.x - c.body.x) * Math.min(1, dt * 10)
        c.body.z += (side.z - c.body.z) * Math.min(1, dt * 10)
        eject(c.body, 0.3)
        c.body.yaw = l.body.yaw
        c.body.vx = l.body.vx
        c.body.vz = l.body.vz
      }
      for (const s of c.steps) {
        c.ack = s.seq
        c.look = s.step.yaw
      }
      c.steps = []
      return
    }
    while (c.steps.length && c.credit >= 1) {
      const s = c.steps.shift()!
      c.credit--
      c.ack = s.seq
      c.look = s.step.yaw
      const x = c.body.x,
        z = c.body.z
      walk(c.body, s.step, 1 / 60)
      c.stats.distance += Math.hypot(c.body.x - x, c.body.z - z)
    }
    const run = this.runs.get(c.op)
    if (c.op && !run) {
      c.op = ''
      c.body.lock = false
    }
    while (c.hands.length && c.credit >= 1) {
      const h = c.hands.shift()!
      c.credit--
      c.ack = h.seq
      if (!run || this.runs.get(c.op) !== run) continue
      if (run.doc === c.id) this.work(run, h.sample, c)
      else if (assist(run.op, h.sample, 1 / 60).pass) {
        c.stats.points += 3
        this.pop('pass', c.body, undefined, c.id)
      }
    }
    if (c.hold) {
      const still = this.prompts(c).find((p) => p.k === 'E' && p.text === c.hold!.id && p.hold)
      if (!still || !keys.includes('KeyE')) c.hold = undefined
      else {
        c.hold.t += dt
        if (c.hold.t >= c.hold.need) {
          c.hold = undefined
          still.run()
        }
      }
    }
  }
  private work(run: Run, sample: Sample, c: Crew) {
    const { op } = run,
      p = this.patient(run.patient),
      before = op.slips
    advance(op, sample, 1 / 60)
    if (op.slips > before) {
      this.pop('slip', p ?? c.body, op.why, c.id)
      if (!this.rounds && p && !p.arrest) {
        p.hp -= [2.5, 4, 5.5][this.level] * (op.kind === 'exam' ? 0.3 : 1)
        p.mood = Math.max(0, p.mood - 4)
        if (p.hp <= 0) return this.collapse(p)
      }
    }
    if (op.kind === 'exam' && p) {
      const tool = clueKeys[sample.k]
      if (tool && !p.clues[tool] && op.a[sample.k] >= 1) {
        p.clues[tool] = cond(p.ill).clues[tool]
        if (tool === p.check) p.known = p.ill
        this.pop('clue', p, tool, c.id)
      }
    }
    if (op.done) this.complete(run)
  }
  private grade() {
    const q = this.qualities.length ? this.qualities.reduce((a, b) => a + b, 0) / this.qualities.length : 0
    // Reaching the goal is worth four stars. The fifth needs a third more patients and careful work.
    const done = (this.cured + (this.rounds?.repairs ?? 0)) / this.target,
      s = 0.5 * Math.min(1, done) + 0.25 * q + 0.25 * (this.rep / 100)
    return {
      q,
      stars: !done ? 0 : s > 0.88 && done >= 1.3 ? 5 : s > 0.74 ? 4 : s > 0.58 ? 3 : s > 0.4 ? 2 : 1,
    }
  }
  private summary() {
    const all = [...this.crew.values(), ...this.past.values()].filter(
      (c) => c.stats.points > 0 || this.crew.has(c.id),
    )
    const { q, stars } = this.grade()
    const awards: { title: string; name: string; text: string }[] = []
    const top = (title: string, value: (s: Stats) => number, text: (s: Stats) => string, least = 1) => {
      const c = [...all].sort((a, b) => value(b.stats) - value(a.stats))[0]
      if (c && value(c.stats) >= least) awards.push({ title, name: c.name, text: text(c.stats) })
    }
    const plural = (n: number, one: string, many = one + 's') => `${n} ${n === 1 ? one : many}`
    top(
      'Steadiest hands',
      (s) => (s.surgeries ? 100 - s.surgerySlips / s.surgeries : 0),
      (s) => `${plural(s.surgerySlips, 'slip')} in ${plural(s.surgeries, 'surgery', 'surgeries')}`,
    )
    top(
      'Life saver',
      (s) => s.saves,
      (s) => plural(s.saves, 'person', 'people') + ' brought back',
    )
    top(
      'Right hand',
      (s) => s.assists,
      (s) => plural(s.assists, 'operation') + ' assisted',
    )
    top(
      'Ward angel',
      (s) => s.help,
      (s) => plural(s.help, 'helping hand'),
    )
    top(
      'Marathon shoes',
      (s) => s.distance,
      (s) => Math.round(s.distance) + ' metres walked',
      150,
    )
    top(
      'Second opinions',
      (s) => s.wrong,
      (s) => plural(s.wrong, 'wrong order', 'wrong orders'),
    )
    return {
      stars,
      quality: Math.round(q * 100),
      cured: this.cured,
      target: this.target,
      lost: this.lost,
      deaths: this.deaths,
      left: this.left,
      earned: this.earned,
      rep: Math.round(this.rep),
      awards: awards.slice(0, 4),
      points: all
        .map((c) => ({ id: c.id, name: c.name, i: c.i, points: c.stats.points, treated: c.stats.treated }))
        .sort((a, b) => b.points - a.points),
    }
  }
  finish() {
    if (this.phase === 'over') return
    if (this.rounds) for (const c of this.crew.values()) this.rounds.release(c)
    for (const run of [...this.runs.values()]) this.finishRun(run)
    for (const c of this.crew.values()) this.drop(c)
    this.phase = 'over'
    this.phaseT = 0
    this.over = this.summary()
  }
  scores(): Score[] {
    const o = this.over ?? this.summary()
    return o.points
      .filter((p) => this.crew.has(p.id))
      .map((p) => ({
        id: p.id,
        points: p.points + o.stars * 50,
        detail: `${o.stars} of 5 stars, ${p.treated} treated`,
      }))
  }
  // ---- View ----
  view(id: string) {
    const c = this.crew.get(id),
      f = (n: number) => Math.round(n * 100) / 100
    const run = c && this.runs.get(c.op)
    const grab =
      c && !c.item && !c.carry && !c.op && !c.lead && !c.push
        ? closestItem(this.items, c.body, c.look)
        : undefined
    return {
      shift: this.rounds?.view(),
      t: f(this.time),
      phase: this.phase,
      left:
        this.phase === 'prep'
          ? 25 - this.phaseT
          : this.phase === 'closing'
            ? 45 - this.phaseT
            : this.length - this.clock,
      length: this.length,
      level: this.level,
      money: this.money,
      earned: this.earned,
      rep: f(this.rep),
      cured: this.cured,
      lost: this.lost,
      deaths: this.deaths,
      gone: this.left,
      target: this.target,
      kits: { ...this.kits },
      ups: [...this.ups],
      dark: this.dark > 0,
      broken: this.broken?.id ?? '',
      outbreak: Math.ceil(this.outbreak),
      ambulance: this.ambulance < 0 ? -1 : f(this.ambulance),
      event: this.event && { kind: this.event.kind, t: f(this.event.t), title: eventText[this.event.kind] },
      notes: this.notes,
      items: this.items.map(({ kind, x, y, z, yaw, owner, used }) => ({
        kind,
        x: f(x),
        y: f(y),
        z: f(z),
        yaw: f(yaw),
        owner,
        used: f(used),
      })),
      crew: [...this.crew.values()].map((q) => ({
        duty: { ...q.duty },
        id: q.id,
        name: q.name,
        i: q.i,
        x: f(q.body.x),
        z: f(q.body.z),
        yaw: f(q.body.yaw),
        speed: f(Math.hypot(q.body.vx, q.body.vz)),
        op: q.op,
        aide: q.aide,
        kind: this.runs.get(q.op)?.op.kind ?? '',
        carry: q.carry,
        lead: q.lead,
        ride: (this.patient(q.lead) ?? this.patient(q.push))?.ride ?? 0,
        mask: q.mask,
        sneeze: q.sneeze > 0,
        coffee: q.coffee > 0,
        tea: q.tea > 0,
        points: q.stats.points,
        treated: q.stats.treated,
        surgeries: q.stats.surgeries,
        perfect: q.stats.perfect,
        assists: q.stats.assists,
        saves: q.stats.saves,
      })),
      nurses: this.nurses.map((n) => ({
        id: n.id,
        name: n.name,
        x: f(n.x),
        z: f(n.z),
        yaw: f(n.yaw),
        speed: f(n.speed),
        act: n.speed < 0.2 && n.task && (n.task.t > 0 || n.task.kind === 'assist') ? n.task.kind : '',
        carry: n.carry,
        ride: this.patient(n.lead)?.ride ?? 0,
      })),
      patients: this.patients.map((p) => ({
        chart: p.chart && (!p.known ? { ...p.chart, request: 'exam', drug: -1 } : { ...p.chart }),
        id: p.id,
        name: p.name,
        look: p.look,
        age: p.age,
        x: f(p.x),
        z: f(p.z),
        yaw: f(p.yaw),
        speed: f(p.speed),
        stage: p.stage,
        pose:
          p.pose === 'sit' && ['cpr', 'xray', ...major].includes(this.runs.get(p.id)?.op.kind ?? '')
            ? 'lie'
            : p.pose,
        ride: p.ride,
        site: p.site,
        hp: Math.round(p.hp),
        mood: Math.round(p.mood),
        need: p.chart && !p.known ? 'exam' : (p.need[0] ?? ''),
        plan: p.chart
          ? p.known
            ? [...p.need]
            : []
          : p.known || p.arrest
            ? carePlan(p.known, p.need, p.arrest)
            : [],
        check: p.check,
        known: p.known,
        // Visible symptoms only. The illness itself stays on the server until somebody finds it.
        mark: markOf[p.ill] ?? '',
        complaint: cond(p.ill).say[p.look % cond(p.ill).say.length],
        clues: p.clues,
        struck: p.struck,
        weight: p.weight,
        allergy: p.allergy,
        lead: p.lead,
        push: p.push,
        heal: f(p.heal),
        checked: p.checked,
        trouble: p.trouble?.kind ?? '',
        arrest: Math.ceil(p.arrest),
        open: !!p.saved,
        vip: p.vip,
        sick: p.sick,
        asleep: p.asleep,
        well: p.well,
        say: p.say,
        op: this.runs.get(p.id)?.op.kind ?? '',
        prog: this.runs.has(p.id)
          ? f(this.runs.get(p.id)!.op.at + Math.min(1, this.runs.get(p.id)!.op.p))
          : 0,
      })),
      me: c && {
        grab: grab ? this.items.indexOf(grab) : -1,
        body: { ...c.body },
        ack: c.ack,
        prompts:
          this.phase === 'over'
            ? []
            : this.prompts(c).map(({ k, text, sub, hold, x, z }) => ({
                k,
                text,
                sub,
                hold,
                x: f(x),
                z: f(z),
              })),
        hold: c.hold && { t: f(c.hold.t / c.hold.need), text: c.hold.text },
        room: roomAt(c.body.x, c.body.z) ? rooms[roomAt(c.body.x, c.body.z)!].name : 'Outside',
        germ: f(c.germ),
      },
      run: run && {
        key: run.key,
        op: run.op,
        doc: run.doc,
        aides: run.aides,
        nurse: run.nurse,
        patient: run.patient ?? '',
      },
      over: this.over && { ...this.over, t: f(this.phaseT) },
    }
  }
}
export type View = ReturnType<Sim['view']>
export type PatientView = View['patients'][number]
export const first = (p: { name: string }) => p.name.split(' ')[0]
const verbs: Record<string, string> = {
  exam: 'Review',
  therapy: 'Guide therapy for',
  eye: 'Operate on',
  shot: 'Inject',
  drip: 'Place a drip for',
  splinter: 'Treat',
  stitch: 'Stitch up',
  xray: 'X-ray',
  cast: 'Set the bone of',
  toy: 'Operate on',
  appendix: 'Operate on',
  heart: 'Operate on',
}
const cartName: Record<Zone, string> = { exam: 'exam', theatre: 'theatre', ward: 'emergency' }
const brokenName = { xray: 'x-ray machine', theatre1: 'theatre lamp', resus: 'defibrillator' }
const markOf: Partial<Record<Illness, string>> = {
  cold: 'nose',
  hay: 'nose',
  giggles: 'laugh',
  hiccups: 'hiccup',
  flu: 'scarf',
  sting: 'swollen',
  cut: 'bandage',
  splinter: 'splinter',
  arm: 'sling',
  numbLeg: 'leg',
  leg: 'leg',
  tummy: 'belly',
  toy: 'belly',
  appendix: 'belly',
  bump: 'bump',
  ear: 'ear',
  heart: 'heart',
}
