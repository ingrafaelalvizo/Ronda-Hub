// Authoritative rules: quota loop, ship, landings, crew health, loot, crafting and trade.
import { backlog, catchUp, clamp } from '../common/net'
import {
  armory,
  batteries,
  caches,
  canReviveAtStation,
  frames,
  heroes,
  labIds,
  emotes,
  improvised,
  resistsClubs,
  isHero,
  items,
  large,
  level as upgradeLevel,
  liveries,
  maxHp,
  maxLevel,
  mobIds,
  mobs,
  place,
  places,
  power,
  quotaFor,
  ration,
  recipes,
  rules,
  small,
  spareMax,
  store,
  tank,
  upgradeCost,
  upgrades,
  weapons,
  type HeroId,
  type MobId,
  type WeaponId,
} from './data'
import {
  deck,
  frontOf,
  generate,
  inShip,
  inside,
  isInside,
  roomAt,
  roomPoint,
  space,
  type Level,
  type V,
} from './ground'
import { layoutOf } from './layout'
import { Nav } from './nav'
import { beast, enrage, seeded, states, stepMob, type Beast } from './mobs'
import { entry, fly, gapTo, nearPlace, newShip, pods, reach, type Ship } from './space'
import {
  bit,
  body,
  equip,
  eyeOf,
  heightOf,
  Lock,
  look,
  mounted,
  step,
  toggleHolster,
  unpack,
  type Body,
  type Input,
} from './walk'
import { choose, type Scene } from './use'
import { drive, type Brain } from './crewbot'
import { validLook } from './wardrobe'
import { Pirates } from './raid'
import { dread, giantsFor, haunt, newGiant, scare, shed, stepGiant, Watcher, type Giant } from './haunt'

export type Held = { id: number; kind: string; value: number }
export type Loot = Held & V & { vy: number; from?: string }
export type Mate = {
  id: string
  name: string
  bot: boolean
  outfit: number
  emote?: { action: (typeof emotes)[number]; end: number }
  scanAt?: number
  resistedUntil?: number
  picked: boolean // confirmed a hero
  body: Body
  hp: number
  calm: number // seconds since the last hit
  bleed: number
  bag: Held[]
  sel: number
  levels: Partial<Record<WeaponId, number>>
  ammo: Partial<Record<WeaponId, [cells: number, reserve: number]>> // owned guns that are not in hand
  crossfire?: { name: string; mine: boolean; t: number } // last friendly hit, dealt or taken
  held: number // Snare id, negative giant id, or zero
  torn: number // 0 clean suit, 1 in shreds
  light: boolean
  battery: number
  flashedAt: number
  recovery: '' | 'field' | 'aboard' | 'lost' | 'abyss'
  dragging: string
  hold: string
  held_t: number
  spent: boolean // the current key press already triggered
  heroWish?: HeroId
  kills: number
  hauled: number
  revives: number
  downs: number
  crafted: number
  ack: number
  queue: (Input & { seq: number })[]
  seen: number
  credit: number
  starve: number
  last: Input
  brain?: Brain
  dread: number // 0 calm, 1 terrified
  scared: number // time of the last jumpscare
  found: number // things found while searching
  feats: Feats
}
// What this person did during the expedition. Achievements read these.
export type Feats = {
  deepest: number
  doors: number
  warps: number
  saves: number // crewmates pulled back with the teleporter
  snipes: number
  elites: number
  worlds: string[]
}
const feats = (): Feats => ({ deepest: 0, doors: 0, warps: 0, saves: 0, snipes: 0, elites: 0, worlds: [] })
export type Phase = 'choose' | 'space' | 'landing' | 'ground' | 'launch' | 'over'
export type Shot = V & {
  id: number
  kind: 'acid' | 'stun'
  vx: number
  vy: number
  vz: number
  t: number
  by: number | string
  damage: number
}
export type Zone = V & { id: number; kind: 'dome' | 'mine'; r: number; t: number; by?: string }
export type Fx = {
  n: number
  k: string
  t: number
  x: number
  y: number
  z: number
  a?: number
  b?: number
  id?: string
  to?: V[]
}
export type Note = { n: number; text: string; tone: 'good' | 'bad' | 'info'; t: number }
export type Bounty = { place: string; kind: 'relic' | 'hunt'; name: string; value: number; done: boolean }
export type Honor = { title: string; id: string; name: string; value: string }
export type Over = { win: boolean; t: number; title: string; text: string; honors: Honor[] }
export type Gear = Pick<Mate, 'levels' | 'ammo'> & { arms: ReturnType<typeof armsOf> }
const armsOf = ({ weapon, cells, reserve, recharge, holstered }: Body) => ({
  weapon,
  cells,
  reserve,
  recharge,
  holstered,
})
const gearOf = (c: Mate): Gear => ({ levels: c.levels, ammo: c.ammo, arms: armsOf(c.body) })
const dress = (c: Mate, g: Gear) => {
  c.levels = g.levels
  c.ammo = g.ammo
  // A club stays behind with the world it was found in.
  if (c.levels[g.arms.weapon]) Object.assign(c.body, g.arms)
}
const friendlyCause: Record<string, string> = { gun: 'shot by ', blade: 'cut by ', blast: 'blown up by ' }
const mild = { easy: 0.6, normal: 1, hard: 1.4 } as Record<string, number>
const botNames = ['Piper', 'Remy', 'Sol', 'Hollis', 'Tavi', 'Ash', 'Ari', 'Nico']
const still: Input = { mx: 0, mz: 0, yaw: 0, pitch: 0, bits: 0 }
const relics = [
  'Star Orb of Vell',
  'Crown of the Ninth Moon',
  'Sleeping AI Core',
  'Heart of the Colossus',
  'Lost Royal Seal',
  'Map to Nowhere',
]

export class Sim implements Scene {
  time = 0
  phase: Phase = 'choose'
  left = rules.choose // seconds left in a timed phase
  crew: Mate[] = []
  ship: Ship = newShip()
  up: number[] = upgrades.map(() => 0)
  level: Level = space()
  nav = new Nav(this.level)
  private cabin = this.level
  private cabinNav = this.nav
  at = '' // current world id
  visit = 0
  size = 1 // crew size used to generate the current world
  day = 0
  mobs: Beast[] = []
  items: Loot[] = []
  shots: Shot[] = []
  zones: Zone[] = []
  noises: (V & { r: number; t: number })[] = []
  ore: number[] = []
  mined = new Set<string>()
  taken: boolean[] = pods.map(() => false)
  credits = 60
  private rescueDebt = 0
  // A deliberate room exit can be followed by another join in the same expedition.
  private absent = new Map<string, V & { recovery: Mate['recovery']; visit: number; deadline: number }>()
  private lockers = new Map<string, Gear>() // weapons of players who left
  alloy = 4
  crystal = 1
  term = 0
  paid = 0
  sold = 0
  quota = 0
  cycles = rules.cycles
  visited = new Set<string>()
  bounties: Bounty[] = []
  reveal = 0
  lights = 0
  lightWait = 0
  decoyWait = 0
  scanWait = 0
  patchWait = 0
  // The ship teleporter: `t` counts down to the jump, `wait` until the coil is charged again.
  tele = { mode: '' as '' | 'back' | 'in', by: '', t: 0, wait: 0 }
  private bounced = -99
  music = false
  fx: Fx[] = []
  notes: Note[] = []
  over: Over | null = null
  spawnIn = 0
  wiped = 0
  turret = 0
  stash: (Held | 'nest' | undefined)[] = [] // what each cache hides
  searched: number[] = []
  power = true
  cutAt = Infinity // inside time of the power cut
  broken = new Set<number>() // rooms whose lamps were put out
  giants: Giant[] = []
  watcher = new Watcher()
  visitT = 0 // seconds somebody has been inside
  gloamAt = 0
  signAt = 0 // next time the building makes itself heard
  skinAt = 0
  lastScare = -99
  private beat = 0
  readonly pirates: Pirates
  private n = 0
  readonly random: () => number
  readonly terms: number
  readonly want: number
  readonly danger: number
  readonly friendly: boolean
  constructor(
    readonly seed: number,
    options: { contract?: unknown; crew?: unknown; danger?: unknown; friendly?: unknown } = {},
    private readonly lead: () => string = () => '',
    private readonly open: (id: string, panel: string) => void = () => {},
  ) {
    this.random = seeded(seed)
    this.terms = Number(options.contract) || 3
    this.want = Number(options.crew ?? 5) || 0
    this.danger = mild[String(options.danger)] ?? 1
    this.friendly = options.friendly !== 'off'
    this.pirates = new Pirates(this)
    this.rollBounties()
  }
  uid = () => ++this.n
  event(k: string, p: V, o: Partial<Fx> = {}) {
    this.fx.push({ n: ++this.n, k, t: this.time, x: p.x, y: p.y, z: p.z, ...o })
    if (this.fx.length > 70) this.fx.shift()
  }
  say(text: string, tone: Note['tone'] = 'info') {
    this.notes.push({ n: ++this.n, text, tone, t: this.time })
    if (this.notes.length > 6) this.notes.shift()
  }
  noise(p: V, r: number) {
    if (r > 0) this.noises.push({ x: p.x, y: p.y, z: p.z, r, t: this.time })
  }
  mate = (id: string) => this.crew.find((c) => c.id === id)
  get night() {
    return this.phase === 'ground' && place(this.at)?.kind === 'danger' && this.day > rules.night
  }
  get hard() {
    return this.danger > 1.3
  }
  get raid() {
    return !!this.pirates.raid
  }
  get outage() {
    return !this.power || this.broken.size > 0
  }
  // How well a room is lit, 0 to 1.
  glow(n: number) {
    const q = this.level.rooms[n]
    if (!q) return 1
    if (this.lights > 0 && this.power) return 1
    if (this.broken.has(n)) return 0
    if (!this.power) return q.light === 'red' ? 0.3 : 0
    return { on: 1, flicker: 0.5, red: 0.35, off: 0 }[q.light]
  }
  darken(n: number) {
    const q = this.level.rooms[n]
    if (!q || this.broken.has(n)) return
    this.broken.add(n)
    this.event('lampout', { x: q.x, y: q.y + q.tall - 0.3, z: q.z }, { b: n })
  }
  private get bench() {
    const { x, y, z } = this.level.spots.find((q) => q.id === 'bench')!
    return { x, y: y + 0.1, z }
  }
  get plan() {
    return layoutOf(this.level.frame)
  }
  aboard = (p: V) => inShip(p, this.level.frame)
  // A point on the deck, from a pair in the cabin plan.
  private onDeck = ([x, z]: [number, number]) => ({ x, y: deck, z })
  private seatOf = (post: number) => this.crew.find((c) => c.body.lock === Lock.seat && c.body.post === post)
  gunner = (post: number, id: string) => {
    const c = this.seatOf(post)
    // An AI gives its seat to any player.
    return c && c.id !== id && !(c.bot && !this.mate(id)?.bot) ? c.name : ''
  }
  get humans() {
    return this.crew.filter((c) => !c.bot)
  }
  private get strength() {
    return this.humans.length + (this.crew.length - this.humans.length) * 0.4
  }
  // Scene view for interactions.
  get loot() {
    return this.items
  }
  get people() {
    return this.crew.map((c) => ({
      id: c.id,
      name: c.name,
      hero: c.body.hero,
      lock: c.body.lock,
      recovery: c.recovery,
      dragging: c.dragging,
      x: c.body.x,
      y: c.body.y,
      z: c.body.z,
    }))
  }
  helmFree = (id: string) => {
    if (this.ship.pilot && this.ship.pilot !== id)
      return (this.mate(this.ship.pilot)?.name ?? 'Someone') + ' is flying'
    return this.mayFly(id) ? '' : 'Ask ' + (this.mate(this.captain)?.name ?? 'the captain') + ' for the helm'
  }
  // The human captain, or the room leader while an AI wears the jacket.
  get captain() {
    const active = this.humans.filter((c) => c.body.lock < Lock.down)
    return (
      (active.find((c) => c.body.hero === 'quill') ?? active.find((c) => c.id === this.lead()) ?? active[0])
        ?.id ?? ''
    )
  }
  mayFly = (id: string) => id === this.captain || id === this.ship.helm

  // ---- Crew ----
  private freeHero(human: boolean): HeroId {
    const count = (h: HeroId) => this.crew.filter((c) => c.body.hero === h && (!human || !c.bot)).length
    return [...labIds].sort((a, b) => count(a) - count(b))[0]
  }
  private make(id: string, name: string, hero: HeroId, bot: boolean): Mate {
    const b = body(hero),
      n = this.crew.length
    Object.assign(b, {
      ...this.onDeck(this.plan.start[n % this.plan.start.length]),
    })
    return {
      id,
      name,
      bot,
      outfit: 0,
      picked: bot,
      body: b,
      hp: maxHp(hero, this.up),
      calm: 99,
      bleed: 0,
      bag: [],
      sel: 0,
      levels: {},
      ammo: {},
      held: 0,
      torn: 0,
      light: true,
      battery: rules.battery,
      flashedAt: -10,
      recovery: '',
      dragging: '',
      hold: '',
      held_t: 0,
      spent: false,
      kills: 0,
      hauled: 0,
      revives: 0,
      downs: 0,
      crafted: 0,
      ack: 0,
      queue: [],
      seen: 0,
      credit: 8,
      starve: 0,
      last: { ...still },
      brain: bot ? { seed: n, stuck: 0, think: 0 } : undefined,
      dread: 0,
      scared: -99,
      found: 0,
      feats: feats(),
    }
  }
  join(id: string, name: string) {
    if (this.mate(id)) return
    const saved = this.absent.get(id)
    this.absent.delete(id)
    const bots = this.crew.filter((c) => c.bot)
    const hero = this.freeHero(true)
    // A newcomer replaces the AI with the same hero.
    const stand = !saved && bots.find((c) => c.body.hero === hero && c.body.lock !== Lock.dead)
    if (stand) {
      this.stand(stand)
      this.drop(stand)
    }
    const m = this.make(id, name.slice(0, 20), hero, false),
      gear = this.lockers.get(id)
    this.lockers.delete(id)
    if (saved) {
      const aboard = this.aboard(saved)
      const here =
        aboard || (saved.visit === this.visit && (this.phase === 'ground' || this.phase === 'launch'))
      Object.assign(m.body, { x: saved.x, y: saved.y, z: saved.z })
      m.hp = 0
      m.light = false
      if (here && !saved.recovery && saved.deadline > this.time) {
        m.body.lock = Lock.down
        m.bleed = saved.deadline - this.time
      } else {
        m.body.lock = Lock.dead
        m.recovery = saved.recovery === 'abyss' ? 'abyss' : !here ? 'lost' : aboard ? 'aboard' : 'field'
      }
    } else if (stand) {
      Object.assign(m.body, { x: stand.body.x, y: stand.body.y, z: stand.body.z, lock: stand.body.lock })
      m.bag = stand.bag
      m.hp = stand.body.lock === Lock.down ? 0 : Math.max(30, stand.hp)
      m.bleed = stand.bleed
      dress(m, gearOf(stand))
      if (m.body.lock === Lock.held) m.body.lock = Lock.free
    } else if (this.phase === 'ground' || this.phase === 'landing')
      Object.assign(m.body, this.onDeck(this.plan.home))
    if (gear) dress(m, gear)
    this.crew.push(m)
    this.fill()
    this.retarget()
  }
  leave(id: string) {
    const c = this.mate(id)
    if (!c) return
    if (c.body.lock >= Lock.down) {
      const { x, y, z } = c.body
      this.absent.set(id, { x, y, z, visit: this.visit, deadline: this.time + c.bleed, recovery: c.recovery })
    }
    if (Object.keys(c.levels).length) {
      this.lockers.set(id, gearOf(c))
      if (this.lockers.size > 24) this.lockers.delete(this.lockers.keys().next().value!)
    }
    this.stand(c)
    for (const q of c.bag) this.place(q, c.body)
    this.drop(c)
    if (this.ship.helm === id) this.ship.helm = ''
    if (this.humans.length) {
      this.fill()
      this.retarget()
    }
  }
  private drop(c: Mate) {
    for (const other of this.crew) if (other.dragging === c.id) this.releaseBody(other)
    const m = this.mobs.find((q) => q.id === c.held)
    if (m) m.state = 'rest'
    this.crew.splice(this.crew.indexOf(c), 1)
  }
  private fill() {
    // AI crewmates cover the heroes nobody plays.
    while (this.crew.length > Math.max(this.want, this.humans.length)) {
      const b = this.crew.findLast((c) => c.bot)
      if (!b) break
      for (const q of b.bag) this.place(q, b.body)
      this.drop(b)
    }
    while (this.crew.length < this.want) {
      const hero = this.freeHero(false)
      const name = botNames.find((name) => !this.crew.some((c) => c.name === name))!
      const m = this.make('ai-' + this.uid(), name, hero, true)
      if (this.phase === 'ground') Object.assign(m.body, this.onDeck(this.plan.home))
      this.crew.push(m)
    }
  }
  private retarget() {
    if (this.phase === 'choose' && !this.sold) this.quota = quotaFor(0, this.strength)
  }
  // Any role can repeat.
  setHero(c: Mate, hero: HeroId) {
    if (c.body.lock >= Lock.down || (this.phase !== 'choose' && this.phase !== 'space')) return
    if (c.body.hero === hero) return
    this.stand(c)
    const { x, y, z, yaw, pitch, cd } = c.body
    c.body = Object.assign(body(hero), { ...armsOf(c.body), x, y, z, yaw, pitch, cd })
    c.hp = maxHp(hero, this.up)
    while (c.bag.length > heroes[hero].slots) this.place(c.bag.pop()!, c.body)
    this.weigh(c)
  }
  // Change weapons without losing or gaining a round.
  swap(c: Mate, id: WeaponId) {
    const b = c.body
    if (b.weapon === id) return
    if (weapons[b.weapon].pack) c.ammo[b.weapon] = [b.cells, b.reserve]
    equip(b, id)
    const left = c.ammo[id]
    if (left) [b.cells, b.reserve] = left
    delete c.ammo[id]
  }
  rounds(c: Mate, id: WeaponId) {
    const [cells, reserve] = c.body.weapon === id ? [c.body.cells, c.body.reserve] : (c.ammo[id] ?? [0, 0])
    return cells + reserve
  }
  private load(c: Mate, id: WeaponId, n: number) {
    if (c.body.weapon === id) c.body.reserve = Math.min(spareMax(id), c.body.reserve + n)
    else {
      const [cells, reserve] = c.ammo[id] ?? [0, 0]
      c.ammo[id] = [cells, Math.min(spareMax(id), reserve + n)]
    }
  }
  // One ammo pack from the locker next to the bench.
  buyAmmo(t: Mate, id: WeaponId) {
    const pack = weapons[id].pack
    if (!pack || !t.levels[id]) return
    const spare = t.body.weapon === id ? t.body.reserve : (t.ammo[id]?.[1] ?? 0)
    if (spare >= spareMax(id)) return this.say(weapons[id].name + ' ammo is full')
    if (this.credits < pack.price) return this.say('Not enough crew credits for ammo', 'bad')
    this.credits -= pack.price
    this.load(t, id, pack.box)
    this.event('ammo', t.body, { id: t.id, a: pack.box })
  }
  // Every departure tops guns up to two magazines, so a broke crew can always fight on.
  private resupply() {
    let found = false
    for (const c of this.crew)
      for (const id of Object.keys(c.levels) as WeaponId[]) {
        const need = ration(id) - this.rounds(c, id)
        if (need <= 0) continue
        this.load(c, id, need)
        found = true
      }
    if (found) this.say('The ship printed spare rounds for empty guns', 'good')
  }
  weigh(c: Mate) {
    const big = !!c.dragging || c.bag.some((q) => items[q.kind].big)
    c.body.busy = big
    c.body.load = Math.min(1, c.bag.length * 0.06 + (big ? 0.6 : 0))
    c.sel = clamp(c.sel, 0, Math.max(0, c.bag.length - 1))
  }
  stand(c: Mate) {
    if (c.body.lock !== Lock.seat) return
    Object.assign(c.body, this.onDeck(this.plan.seats[c.body.post].out), { lock: Lock.free, post: 0 })
    if (this.ship.pilot === c.id) this.ship.pilot = ''
  }
  release(m: Beast) {
    if (m.state !== 'grab') return
    const c = this.mate(m.target)
    if (c?.body.lock === Lock.held) c.body.lock = Lock.free
    if (c) c.held = 0
  }
  hurt(c: Mate, amount: number, from: V, why: string, push = 0, by?: Mate) {
    const b = c.body
    if (this.over || c.held < 0 || b.lock === Lock.dead || b.lock === Lock.down || this.phase !== 'ground')
      return
    if (
      this.zones.some(
        (q) => q.kind === 'dome' && Math.hypot(q.x - b.x, q.z - b.z) < q.r && Math.abs(q.y - b.y) < 4,
      )
    )
      return
    c.emote = undefined
    const level = why in mobs ? (this.level.rooms[this.roomOf(b)]?.level ?? 1) : 1
    amount *= 1 + 0.12 * (level - 1)
    const hp = Math.max(1, Math.round(amount * this.danger * (c.bot ? 0.75 : 1)))
    c.hp -= hp
    c.torn = Math.min(1, c.torn + hp / maxHp(b.hero, this.up))
    c.calm = 0
    if (by) {
      c.crossfire = { name: by === c ? '' : by.name, mine: false, t: this.time }
      if (by !== c) by.crossfire = { name: c.name, mine: true, t: this.time }
      this.event('friendly', b, { id: by.id, a: hp })
    }
    if (why !== 'shade') {
      if (why in mobs || why === 'giant') this.event('wound', b, { id: c.id })
      this.event('hurt', b, { id: c.id, a: Math.atan2(from.x - b.x, from.z - b.z), b: hp })
    }
    if (b.hero === 'soldier') push *= 0.55
    if (push) {
      const x = b.x - from.x,
        z = b.z - from.z,
        l = Math.hypot(x, z) || 1
      b.vx += (x / l) * push
      b.vz += (z / l) * push
      b.vy = Math.max(b.vy, push * 0.3)
      b.ground = false
    }
    if (c.hp > 0) return
    const m = this.mobs.find((q) => q.id === c.held)
    if (m) m.state = 'rest'
    c.held = 0
    this.releaseBody(c)
    c.hold = ''
    c.held_t = 0
    c.hp = 0
    b.lock = Lock.down
    c.bleed = rules.bleed
    c.downs++
    b.busy = false
    // Heavy loot falls. The rest stays in the bag.
    for (const q of c.bag.filter((q) => items[q.kind].big)) this.place(q, b)
    c.bag = c.bag.filter((q) => !items[q.kind].big)
    this.weigh(c)
    this.event('down', b, { id: c.id, a: Math.atan2(from.x - b.x, from.z - b.z), b: 2 + push })
    this.say(
      c.name +
        ' is down · ' +
        rules.bleed +
        's to revive' +
        (by
          ? ' · ' + (by === c ? 'caught in their own blast' : friendlyCause[why] + by.name)
          : why in mobs
            ? ' · ' + mobs[why as MobId].name
            : why === 'giant'
              ? ' · stepped on by a giant'
              : ''),
      'bad',
    )
  }
  fallIntoChasm(c: Mate) {
    const body = c.dragging && this.mate(c.dragging)
    if (body && body.recovery === 'field') {
      body.recovery = 'abyss'
      this.say(body.name + ' was lost in the chasm · No revival', 'bad')
    }
    this.die(c, 'abyss')
  }
  die(c: Mate, cause: 'bleed' | 'left' | 'swallowed' | 'abyss' = 'bleed') {
    const b = c.body
    if (b.lock === Lock.dead) return
    this.stand(c)
    c.held = 0
    this.releaseBody(c)
    b.lock = Lock.dead
    c.hp = 0
    c.bleed = 0
    c.light = false
    c.hold = ''
    c.held_t = 0
    // Require a new press to start dragging when a revive runs out of time.
    for (const helper of this.crew) {
      if (helper.hold !== 'revive:' + c.id) continue
      helper.hold = ''
      helper.held_t = 0
      helper.spent = true
    }
    c.emote = undefined
    c.queue = []
    c.ack = c.seen
    const missing = cause === 'left' || cause === 'abyss'
    c.recovery = cause === 'abyss' ? 'abyss' : cause === 'left' ? 'lost' : this.aboard(b) ? 'aboard' : 'field'
    if (!missing) for (const q of c.bag) this.place(q, b)
    c.bag = []
    this.weigh(c)
    this.event('dead', b, { id: c.id })
    if (cause === 'abyss') return this.say(c.name + ' fell into the chasm · No revival', 'bad')
    this.say(
      c.name +
        (cause === 'left'
          ? ' was left behind'
          : cause === 'swallowed'
            ? ' was swallowed. Drag the body to the ship'
            : c.recovery === 'aboard'
              ? ' awaits free revival at Halo Bazaar'
              : ' died. Drag the body aboard for a free station revival'),
      'bad',
    )
  }
  place(q: Held, at: V, spread = 0.5): Loot {
    const a = this.random() * 6.28,
      p = { x: at.x + Math.cos(a) * spread, y: at.y + 0.5, z: at.z + Math.sin(a) * spread }
    if (this.level.ground.hit(p.x, at.y, p.z, 0.15, 0.4, 0.1)) Object.assign(p, { x: at.x, z: at.z })
    const loot: Loot = { id: q.id, kind: q.kind, value: q.value, ...p, vy: 1.5 }
    this.items.push(loot)
    if (this.items.length > 120)
      this.items.splice(
        this.items.findIndex((i) => !this.aboard(i)),
        1,
      )
    return loot
  }
  spawnLoot(kind: string, at: V, factor = 1) {
    const [lo, hi] = items[kind].value
    return this.place(
      { id: this.uid(), kind, value: Math.round((lo + (hi - lo) * this.random()) * factor) },
      at,
      0,
    )
  }
  get cargo() {
    return this.items.filter((q) => this.aboard(q) && q.value > 0)
  }

  // ---- Worlds ----
  private rollBounties() {
    this.bounties = places
      .filter((p) => p.kind === 'danger')
      .map((p) => {
        const hunt = this.random() < 0.45,
          kind = p.mobs.toSorted((a, b) => mobs[b[0]].hp - mobs[a[0]].hp)[0][0]
        return {
          place: p.id,
          kind: hunt ? 'hunt' : 'relic',
          name: hunt ? 'Elite ' + mobs[kind].name : relics[Math.floor(this.random() * relics.length)],
          value: Math.round((90 + p.tier * 75 + this.random() * 40 + this.term * 25) / 5) * 5,
          done: false,
        }
      })
  }
  canLand(id: string) {
    const p = place(id)
    if (!p || this.phase !== 'space' || gapTo(this.ship, p) > reach(p)) return 'Fly closer to a world'
    if (this.pirates.jam) return 'Pirates jam the landing gear. Deal with them first'
    if (p.kind === 'danger' && this.cycles <= 0) return 'No cycles left. Sell your cargo at Halo Bazaar'
    return ''
  }
  land(id: string) {
    const p = place(id),
      no = this.canLand(id)
    if (!p || no) {
      this.say(no || 'Unknown world')
      return
    }
    if (p.kind === 'fuel') return this.refuel(p.name)
    for (const c of this.crew) this.stand(c)
    this.at = id
    this.pirates.raid = undefined
    this.pirates.bolts = []
    this.phase = 'landing'
    this.left = rules.landing
    this.ship.speed = this.ship.throttle = 0
    this.ship.auto = false
    this.visit++
    this.size = Math.round(this.strength)
    this.day = 0
    this.event('land', { x: 0, y: 0, z: 0 })
    this.say('Landing on ' + p.name)
  }
  private refuel(name: string) {
    const need = Math.ceil(tank(this.up) - this.ship.fuel)
    if (need < 1) return this.say('The tank is already full')
    const price = 0.6,
      units = Math.min(need, Math.floor(this.credits / price))
    this.ship.speed = this.ship.throttle = 0
    this.ship.auto = false
    if (units < 1) {
      // A broke crew still gets enough fuel to earn more.
      if (this.ship.fuel < 25) {
        this.ship.fuel = 25
        return this.say(name + ' spots you a little fuel. Pay it forward', 'good')
      }
      return this.say('Not enough credits for fuel', 'bad')
    }
    this.credits -= Math.ceil(units * price)
    this.ship.fuel += units
    this.event('fuel', { x: 0, y: 2, z: 5 })
    this.say(`${name}: ${units} fuel for ${Math.ceil(units * price)} credits`, 'good')
  }
  tow() {
    if (this.phase !== 'space' || this.ship.fuel > 8 || this.raid) return
    const s = this.ship,
      near = places.filter((p) => p.kind === 'fuel').sort((a, b) => gapTo(s, a) - gapTo(s, b))[0]
    const fee = Math.min(this.credits, 50)
    this.credits -= fee
    Object.assign(s, {
      x: near.at[0],
      y: near.at[1] + 10,
      z: near.at[2] + near.size + 55,
      yaw: 0,
      pitch: 0,
      speed: 0,
      throttle: 0,
      auto: false,
    })
    s.fuel = Math.max(s.fuel, 12)
    this.event('tow', { x: 0, y: 2, z: 0 })
    this.say(`Towed to ${near.name} for ${fee} credits`)
  }
  private touchdown() {
    const p = place(this.at)!
    this.phase = 'ground'
    this.level = generate(this.at, this.seed + this.visit * 31, this.size, this.ship.frame)
    this.nav = new Nav(this.level)
    this.ore = this.level.nodes.map(() => (p.kind === 'mine' && this.mined.has(p.id) ? 0 : 1))
    this.mobs = []
    this.shots = []
    this.zones = []
    this.noises = []
    this.lights = this.lightWait = this.decoyWait = this.scanWait = this.patchWait = this.reveal = 0
    this.tele = { mode: '', by: '', t: 0, wait: 0 }
    this.wiped = 0
    this.turret = 0
    this.stash = []
    this.searched = this.level.caches.map(() => 0)
    this.power = true
    this.broken.clear()
    this.giants = []
    this.watcher = new Watcher()
    this.visitT = 0
    this.signAt = 20 + this.random() * 16
    this.gloamAt = (62 - p.tier * 8) / this.danger + this.random() * 20
    this.skinAt = (100 - p.tier * 12) / this.danger + this.random() * 30
    this.cutAt = this.random() < 0.3 + p.tier * 0.1 ? 80 + this.random() * 80 : Infinity
    this.event('touchdown', { x: 0, y: 0, z: 0 })
    if (p.kind === 'mine') this.mined.add(p.id)
    if (p.kind !== 'danger') return
    this.stock(p.id)
  }
  private stock(id: string) {
    const p = place(id)!,
      lv = this.level,
      r = this.random,
      bounty = this.bounties.find((b) => b.place === id)!,
      worth = [0, 1, 1.45, 1.95, 2.6][p.tier],
      floors = lv.ground.descents.length + 1
    // Hardly anything lies in the open. The rest hides in caches, mostly in deep, dark and locked rooms.
    const open = lv.loot.filter((q) => !q.deep).slice(0, 1),
      deep = lv.loot.filter((q) => q.deep > 1)
    for (const q of open) this.spawnLoot(small[Math.floor(r() * 4)], q, worth)
    if (deep.length)
      this.spawnLoot(small[Math.floor(r() * small.length)], deep[Math.floor(r() * deep.length)], worth)
    const from = lv.gates[0].in,
      locked = lv.caches.map((q) => q.room > 0 && this.nav.distance(from, frontOf(q), 0) === Infinity),
      dark = lv.caches.map((q) => q.room > 0 && this.glow(q.room) < 0.4),
      weight = lv.caches.map(
        (q, n) =>
          caches[q.kind].fill *
          (0.9 + Math.min(6, q.deep) * 0.04) *
          (dark[n] ? 1.5 : 1) *
          (locked[n] ? 1.8 : 1),
      )
    let count = Math.min(
      Math.round(lv.caches.length * 0.34),
      Math.round(1 + lv.caches.length * 0.125 + Math.min(6, this.strength) * 0.9),
    )
    const draw = () => {
      let k = r() * weight.reduce((a, w) => a + w, 0)
      const n = weight.findIndex((w) => w > 0 && (k -= w) <= 0)
      if (n >= 0) weight[n] = 0
      return n
    }
    while (count-- > 0) {
      const n = draw(),
        q = lv.caches[n]
      if (!q) break
      const big = caches[q.kind].big && q.deep > 2 && r() < 0.3,
        kind = big ? large[Math.floor(r() * large.length)] : small[Math.floor(r() * small.length)],
        [lo, hi] = items[kind].value
      this.stash[n] = {
        id: this.uid(),
        kind,
        value: Math.round(
          (lo + (hi - lo) * r()) *
            worth *
            (0.52 + (q.room >= 0 ? lv.rooms[q.room].level : 1) * 0.13) *
            (dark[n] ? 1.15 : 1),
        ),
      }
    }
    for (const kind of ['medkit', r() < 0.5 ? 'stun' : 'medkit']) {
      const n = draw()
      if (n >= 0) this.stash[n] = { id: this.uid(), kind, value: 0 }
    }
    // Now and then something lives in there.
    if (p.tier > 1 || this.danger >= 1) {
      const n = draw()
      if (n >= 0 && lv.caches[n].room > 0) this.stash[n] = 'nest'
    }
    // Bounty.
    const vault = lv.vault
    if (!bounty.done) {
      const guard = p.mobs.toSorted((a, b) => mobs[b[0]].hp - mobs[a[0]].hp)[0][0]
      if (bounty.kind === 'relic')
        this.place({ id: this.uid(), kind: 'bounty', value: bounty.value }, vault, 0)
      else this.addMob(guard, { x: vault.x + 3, y: vault.y - 0.5, z: vault.z + 3 }, true)
      if (bounty.kind === 'relic' && p.tier > 1)
        this.addMob(guard, { x: vault.x + 3.4, y: vault.y - 0.5, z: vault.z + 3.4 })
    }
    const start = Math.round(
      (1 + p.tier * 0.7 + floors * 0.8 + this.strength * 0.25) * (0.75 + this.danger * 0.25),
    )
    for (let i = 0; i < start; i++) this.spawnInside()
    // Roll once per visit. No alerts, markers or sounds for this encounter.
    if (r() < 0.04) this.spawnOutside('hart', true)
    // Reserve one improvised weapon on every deck at a reachable loot socket.
    const sockets = lv.loot.filter((q) => isInside(q.x)).sort((a, b) => a.deep - b.deep)
    const decks = new Set<number>()
    for (const q of sockets) {
      if (decks.has(q.y) || decks.size >= 5) continue
      decks.add(q.y)
      this.spawnLoot(decks.size % 2 ? 'stick' : 'bat', q)
    }
    const spare = sockets.findLast((q) => !this.items.some((i) => Math.hypot(i.x - q.x, i.z - q.z) < 1))
    if (spare) this.spawnLoot('bat', spare)
    this.spawnIn = 65
  }
  addMob(kind: MobId, at: V, elite = false) {
    if (this.mobs.length >= 26) return
    if (isInside(at.x) && (kind === 'moth' || kind === 'hart' || kind === 'maw')) return
    const m = beast(
      this.uid(),
      kind,
      at,
      (0.72 + 0.11 * this.strength) *
        (0.8 + this.danger * 0.2) *
        (1 + this.term * 0.07) *
        (1 + 0.16 * Math.max(0, -this.level.ground.elevation(at.x, at.z) / 4) * (isInside(at.x) ? 1 : 0)),
      elite,
    )
    this.mobs.push(m)
    return m
  }
  private pickKind(level: number): MobId {
    const world = place(this.at)!
    const list = world.mobs.filter(([id]) => {
      if (level === 1 && !['skitter', 'mimic', 'spitter'].includes(id)) return false
      if (id === 'bearer') return !this.mobs.some((m) => m.kind === id)
      return true
    })
    // Packs rule the top floor. The heavy, patient things wait at the bottom.
    const weight = ([id, w]: [MobId, number]) =>
      id === 'skitter' ? w / (level * level) : w * (1 + (mobs[id].hp / 260) * (level - 1) * 0.6)
    let k = this.random() * list.reduce((a, q) => a + weight(q), 0)
    for (const q of list) if ((k -= weight(q)) <= 0) return q[0]
    return 'skitter'
  }
  private spawnInside() {
    const lv = this.level
    if (lv.rooms.length < 3) return
    const heavy = (m: Beast) => m.kind === 'listener' || m.kind === 'brute' || m.kind === 'bearer'
    for (let k = 0; k < 18; k++) {
      // Rooms are listed from the top down, so the root leans toward the bottom.
      const n = 1 + Math.floor(this.random() ** 0.72 * (lv.rooms.length - 1)),
        q = lv.rooms[n]
      if (
        q.depth < 2 ||
        q.type === 'stairs' ||
        q.type === 'vault' ||
        this.mobs.some((m) => Math.hypot(m.x - q.x, m.z - q.z) < 10) ||
        this.crew.some((c) => Math.hypot(c.body.x - q.x, c.body.z - q.z) < 15)
      )
        continue
      let kind = this.pickKind(q.level)
      // Two heavy hunters together would wipe an unarmed crew.
      if (
        (kind === 'listener' || kind === 'brute' || kind === 'bearer') &&
        (this.mobs.filter(heavy).length >= Math.max(1, (place(this.at)?.tier ?? 1) - 1) ||
          this.mobs.some((m) => heavy(m) && Math.hypot(m.x - q.x, m.z - q.z) < 25))
      )
        kind = 'skitter'
      const p = roomPoint(lv, n, this.random, 0.8)
      if (kind === 'lurker') return void this.addMob(kind, { ...p, y: q.y + q.tall })
      return void this.addMob(kind, p, q.level > 2 && this.random() < 0.05 * (q.level - 2))
    }
  }
  private spawnOutside(kind: 'hart' | 'maw', daytime = false) {
    const g = this.level.ground,
      gate = this.level.gates[0].out
    // Ambush sites lie just off the approach, away from the ship and doorway.
    const route = Math.atan2(gate.z, gate.x)
    const nearTrail = daytime || this.random() < 0.6
    const min = nearTrail ? 37 : 26
    for (let k = 0; k < 20; k++) {
      const a = nearTrail ? route + (this.random() - 0.5) * 0.41 : this.random() * 6.283,
        d = min + this.random() * ((nearTrail ? Math.hypot(gate.x, gate.z) - 16 : g.limit - 5) - min),
        x = Math.cos(a) * d,
        z = Math.sin(a) * d
      if (
        g.hit(x, g.height(x, z), z, 1, 2) ||
        g.pool(x, z) ||
        this.crew.some((c) => Math.hypot(c.body.x - x, c.body.z - z) < 18)
      )
        continue
      return this.addMob(kind, { x, y: g.height(x, z), z })
    }
  }
  launch(who?: Mate) {
    if (this.phase !== 'ground') return
    // Give anyone outside the length of the countdown to board.
    if (
      !this.level.ground.rampOpen &&
      this.crew.some((m) => !this.aboard(m.body) && m.body.lock !== Lock.dead)
    ) {
      this.level.ground.rampOpen = true
      this.nav = new Nav(this.level)
    }
    this.phase = 'launch'
    this.left = rules.launch
    this.event('launch', { x: 0, y: 0, z: 0 })
    this.say((who?.name ?? 'The autopilot') + ' is launching the ship. Get aboard!', 'bad')
  }
  private depart() {
    const p = place(this.at)!
    for (const c of this.crew) {
      if (!this.aboard(c.body)) this.die(c, 'left')
      this.releaseBody(c)
      if (c.body.lock === Lock.dead) {
        if (c.recovery === 'field') c.recovery = 'lost'
      } else if (c.body.lock !== Lock.down) {
        if (c.body.lock !== Lock.seat) c.body.lock = Lock.free
        c.hp = maxHp(c.body.hero, this.up)
        c.bleed = c.held = 0
      }
    }
    this.items = this.items.filter((q) => this.aboard(q))
    if (p.kind === 'danger') {
      for (const c of this.crew)
        if (c.body.lock !== Lock.dead && !c.feats.worlds.includes(p.id)) c.feats.worlds.push(p.id)
      this.cycles--
      this.visited.add(p.id)
      this.mined.clear()
      this.taken = pods.map(() => false)
    }
    this.mobs = []
    this.shots = []
    this.zones = []
    this.noises = []
    this.giants = []
    this.watcher = new Watcher()
    this.searched = []
    this.stash = []
    this.power = true
    this.broken.clear()
    this.phase = 'space'
    this.level = this.cabin
    this.nav = this.cabinNav
    this.at = ''
    // Leave the world behind the engines.
    const s = this.ship,
      dx = s.x - p.at[0],
      dz = s.z - p.at[2],
      l = Math.hypot(dx, dz) || 1,
      out = reach(p) + 26
    Object.assign(s, {
      x: p.at[0] + (dx / l) * out,
      y: p.at[1] + 6,
      z: p.at[2] + (dz / l) * out,
      yaw: Math.atan2(-dx, -dz),
      pitch: 0,
      speed: 42,
      throttle: 0.6,
    })
    s.fuel = Math.max(0, s.fuel - 3)
    if (this.crew.some(canReviveAtStation)) this.say('Visit Supplies at Halo Bazaar to revive fallen crew')
    this.pirates.reset()
    this.resupply()
    if (p.kind === 'market' && this.cycles <= 0) return this.finish(false)
    if (this.cycles <= 0) {
      this.ship.dest = 'halo'
      this.say('Last cycle used. Sell at Halo Bazaar to pay the Guild', 'bad')
    } else if (p.kind === 'danger')
      this.say(`${this.cycles} ${this.cycles === 1 ? 'cycle' : 'cycles'} left to pay the Guild`)
  }
  // A body moves with its rescuer through gates, stairs and the launch countdown.
  private releaseBody(carrier: Mate) {
    if (!carrier.dragging) return
    carrier.dragging = ''
    this.weigh(carrier)
  }
  private dragBodies() {
    for (const c of this.crew) {
      if (!c.dragging) continue
      const fallen = this.mate(c.dragging)
      if (c.body.lock !== Lock.free || !fallen || fallen.recovery !== 'field') {
        this.releaseBody(c)
        continue
      }
      const b = c.body,
        t = fallen.body
      const distance = Math.hypot(t.x - b.x, t.z - b.z)
      const follow = distance > 3 ? 0 : Math.min(1, 0.86 / (distance || 1))
      t.x = b.x + (t.x - b.x) * follow
      t.z = b.z + (t.z - b.z) * follow
      t.y = b.y
      t.yaw = Math.atan2(t.x - b.x, t.z - b.z)
      if (this.aboard(b)) {
        fallen.recovery = 'aboard'
        Object.assign(t, this.onDeck(this.plan.fallen(this.crew.indexOf(fallen))))
        this.releaseBody(c)
        this.say(fallen.name + ' recovered · Revive free at Halo Bazaar', 'good')
      }
    }
  }
  private reviveAtStation(target: Mate, helper?: Mate) {
    if (
      this.phase !== 'ground' ||
      this.at !== 'halo' ||
      target.body.lock !== Lock.dead ||
      !canReviveAtStation(target)
    )
      return
    if (helper && (helper.body.lock !== Lock.free || !this.near(helper, 'store'))) return
    const price = target.recovery === 'aboard' ? 0 : rules.cloneFee
    if (helper && this.credits < price)
      return this.say('Need ' + price + ' credits. Sell salvage first', 'bad')
    // If nobody can fly, the station revives one human and bills any shortfall against future salvage.
    const paid = Math.min(this.credits, price)
    this.credits -= paid
    this.rescueDebt += price - paid
    const b = target.body
    Object.assign(b, {
      ...this.onDeck(this.plan.revive),
      vx: 0,
      vy: 0,
      vz: 0,
      lock: Lock.free,
      post: 0,
      ground: true,
      busy: false,
    })
    target.hp = maxHp(b.hero, this.up)
    target.recovery = ''
    target.dread = 0
    target.bleed = target.held = 0
    if (helper) helper.revives++
    this.say(
      target.name +
        ' revived at Halo Bazaar · ' +
        (price ? price + ' credits' : 'Free') +
        (this.rescueDebt ? ' · ' + this.rescueDebt + ' owed on next sale' : ''),
      'good',
    )
    this.event('clone', b, { id: target.id })
  }
  private recall() {
    // Only a total loss of human pilots triggers the emergency tow.
    if (!this.humans.every((c) => c.body.lock === Lock.dead)) return
    const halo = place('halo')!
    Object.assign(this.ship, {
      x: halo.at[0],
      y: halo.at[1],
      z: halo.at[2] + halo.size + 15,
      dest: 'halo',
      auto: false,
    })
    this.pirates.raid = undefined
    this.land('halo')
    this.say('No pilots alive · Emergency tow to Halo Bazaar', 'bad')
  }
  sell(c?: Mate) {
    if (this.at !== 'halo' || this.phase !== 'ground') return
    let total = 0,
      count = 0
    const goods = [...this.cargo]
    for (const m of this.crew) {
      const mine = m.bag.filter((q) => q.value > 0)
      for (const q of mine) m.hauled += q.value
      total += mine.reduce((a, q) => a + q.value, 0)
      count += mine.length
      m.bag = m.bag.filter((q) => !q.value)
      this.weigh(m)
    }
    for (const q of goods) {
      total += q.value
      count++
    }
    this.items = this.items.filter((q) => !goods.includes(q))
    if (!count) return this.say('Nothing to sell. Bring loot to the cargo bay', 'info')
    const rescue = Math.min(total, this.rescueDebt)
    this.rescueDebt -= rescue
    this.credits += total - rescue
    if (rescue) this.say('Station recovery bill paid · ' + rescue + ' credits')
    this.paid += total
    this.sold += total
    this.event('sell', c?.body ?? { x: 0, y: 0, z: 30 }, { a: total })
    this.say(`Sold ${count} ${count === 1 ? 'item' : 'items'} for ${total} credits`, 'good')
    if (this.paid < this.quota) return
    const bonus = this.cycles * 35
    this.paid -= this.quota
    this.term++
    this.credits += bonus
    this.event('quota', c?.body ?? { x: 0, y: 0, z: 30 }, { a: bonus })
    if (this.term >= this.terms) return this.finish(true)
    this.cycles = rules.cycles
    this.quota = quotaFor(this.term, this.strength)
    // A surplus helps with the next quota but never pays all of it.
    this.paid = Math.min(this.paid, Math.floor(this.quota / 2))
    this.visited.clear()
    this.rollBounties()
    this.say(
      `Quota paid!${bonus ? ` ${bonus} credits for finishing early.` : ''} The Guild now wants ${this.quota}`,
      'good',
    )
  }
  finish(win: boolean, lostInChasm = false) {
    if (this.over) return
    const top = (title: string, f: (c: Mate) => number, text: (n: number) => string): Honor[] => {
      const c = this.crew.toSorted((a, b) => f(b) - f(a))[0]
      return c && f(c) > 0 ? [{ title, id: c.id, name: c.name, value: text(f(c)) }] : []
    }
    this.phase = 'over'
    this.over = {
      win,
      t: this.time,
      title: lostInChasm ? 'Lost in the chasm' : win ? 'Keepers of the Galaxy' : 'The Guild took the ship',
      text: lostInChasm
        ? 'All pilots fell into a chasm. Halo Bazaar cannot revive them.'
        : win
          ? `Every quota paid. ${this.sold} credits of loot sold.`
          : `You paid ${this.paid} of ${this.quota}. ${this.sold} credits sold in total.`,
      honors: [
        ...top(
          'Best haul',
          (c) => c.hauled,
          (n) => n + ' credits carried',
        ),
        ...top(
          'Exterminator',
          (c) => c.kills,
          (n) => n + (n === 1 ? ' creature' : ' creatures'),
        ),
        ...top(
          'Guardian angel',
          (c) => c.revives,
          (n) => n + (n === 1 ? ' revive' : ' revives'),
        ),
        ...top(
          'Floor inspector',
          (c) => c.downs,
          (n) => n + (n === 1 ? ' knockdown' : ' knockdowns'),
        ),
        ...top(
          'Best nose for loot',
          (c) => c.found,
          (n) => n + (n === 1 ? ' find' : ' finds'),
        ),
        ...top(
          'Workshop star',
          (c) => c.crafted,
          (n) => n + (n === 1 ? ' build' : ' builds'),
        ),
      ],
    }
  }
  scores = () =>
    this.humans.map((c) => ({
      id: c.id,
      points: this.sold,
      detail: `${this.term} ${this.term === 1 ? 'quota' : 'quotas'} paid · ${c.kills} creatures · ${c.revives} revives`,
    }))

  // ---- Fighting ----
  damage(m: Beast, amount: number, by: Mate | undefined, at?: V) {
    if (m.hp <= 0 || m.kind === 'shade' || (m.kind === 'maw' && m.state !== 'strike')) return
    if (m.kind === 'mimic' && m.state === 'hide') {
      m.state = 'chase'
      m.t = 0
      this.event('reveal', m)
    }
    if (m.state === 'pose') shed(this, m, by)
    const hp = Math.max(1, Math.round(amount * (m.state === 'freeze' ? 0.45 : 1)))
    m.hp -= hp
    if (by && !m.target && m.kind !== 'listener') {
      m.target = by.id
      m.seen = this.time
    }
    if (m.kind === 'listener' && by) m.goal = { x: by.body.x, y: by.body.y, z: by.body.z }
    this.event('hit', at ?? { x: m.x, y: m.y + 1, z: m.z }, { a: hp, id: by?.id, b: m.id })
    if (m.hp > 0) return
    this.release(m)
    if (by) by.kills++
    if (by && m.elite) by.feats.elites++
    if (by?.body.weapon === 'rifle' && Math.hypot(m.x - by.body.x, m.z - by.body.z) > 25) by.feats.snipes++
    this.event('die', m, { b: mobIds.indexOf(m.kind), a: m.elite ? 1 : 0, id: by?.id })
    const bounty = this.bounties.find((b) => b.place === this.at)
    if (m.elite && bounty?.kind === 'hunt' && !bounty.done) {
      this.place({ id: this.uid(), kind: 'bounty', value: bounty.value }, m, 0)
      this.say('Bounty target down. Bring the trophy to the ship', 'good')
    } else if (this.random() < 0.3) {
      if (this.random() < 0.7) this.alloy++
      else this.crystal++
      this.event('ore', m, { a: 1 })
    }
  }
  shoot(kind: Shot['kind'], p: V, v: V, by: number | string, damage: number) {
    this.shots.push({
      id: this.uid(),
      kind,
      x: p.x,
      y: p.y,
      z: p.z,
      vx: v.x,
      vy: v.y,
      vz: v.z,
      t: 0,
      by,
      damage,
    })
  }
  private struck(from: V, dir: V, max: number, extra = 0.26) {
    let best: Beast | undefined,
      dist = max
    for (const m of this.mobs) {
      if (m.hp <= 0 || m.kind === 'shade' || isInside(m.x) !== isInside(from.x)) continue
      const spec = mobs[m.kind],
        size = m.elite ? 1.35 : 1,
        x = m.x - from.x,
        z = m.z - from.z,
        flat = Math.max(0.05, Math.hypot(dir.x, dir.z)),
        d = (x * dir.x + z * dir.z) / (flat * flat)
      if (d < 0 || d > dist) continue
      const side = Math.abs(x * dir.z - z * dir.x) / flat
      if (side > spec.radius * size + extra) continue
      const y = from.y + dir.y * d - m.y,
        hang = m.kind === 'lurker'
      if (hang ? y < -2.4 || y > 0.4 : y < -0.25 || y > spec.height * size + 0.25) continue
      best = m
      dist = d
    }
    return { m: best, d: dist }
  }
  // First crewmate standing in a line of fire.
  crewInLine(c: Mate, from: V, dir: V, max: number, extra = 0) {
    let best: Mate | undefined,
      dist = max
    for (const q of this.crew) {
      if (q === c || q.body.lock >= Lock.down || isInside(q.body.x) !== isInside(from.x)) continue
      const b = q.body,
        flat = Math.max(0.05, Math.hypot(dir.x, dir.z)),
        x = b.x - from.x,
        z = b.z - from.z,
        d = (x * dir.x + z * dir.z) / (flat * flat)
      if (d < 0 || d > dist || Math.abs(x * dir.z - z * dir.x) / flat > heroes[b.hero].radius + extra)
        continue
      const y = from.y + dir.y * d - b.y
      if (y < -extra || y > heightOf(b) + extra) continue
      best = q
      dist = d
    }
    return { q: best, d: dist }
  }
  // Would a swing reach a crewmate?
  crewInArc(c: Mate, q: Mate) {
    const b = c.body,
      w = weapons[b.weapon],
      x = q.body.x - b.x,
      z = q.body.z - b.z,
      d = Math.hypot(x, z)
    return (
      q !== c &&
      q.body.lock < Lock.down &&
      isInside(q.body.x) === isInside(b.x) &&
      Math.abs(q.body.y - b.y) < 1.6 &&
      d < w.range * 0.8 + heroes[q.body.hero].radius &&
      (d < 0.5 || (x * -Math.sin(b.yaw) + z * -Math.cos(b.yaw)) / d > Math.max(w.arc, 0.6))
    )
  }
  private resisted(c: Mate, m: Beast) {
    if (!improvised(c.body.weapon) || (!m.elite && !resistsClubs(m.kind))) return false
    c.resistedUntil = this.time + 2.6
    return true
  }
  attack(c: Mate) {
    const b = c.body,
      kind = b.weapon,
      w = weapons[kind],
      dir = look(b.yaw, b.pitch),
      eye = { x: b.x, y: b.y + eyeOf(b), z: b.z },
      hp = w.damage * power(c.levels[kind] ?? 1) * (c.bot ? 0.6 : 1),
      shared = hp * rules.friendly
    this.noise(b, w.noise)
    // Struggling against a Snare always connects.
    if (b.lock === Lock.held) {
      const m = this.mobs.find((q) => q.id === c.held)
      if (m && !this.resisted(c, m)) this.damage(m, 5, c)
      return
    }
    if (w.melee) {
      this.event('slash', b, { id: c.id, a: b.shots % 3 })
      for (const m of this.mobs) {
        if (
          m.kind === 'shade' ||
          isInside(m.x) !== isInside(b.x) ||
          Math.abs(m.y - b.y - (m.kind === 'lurker' ? 2 : 0)) > 2.6
        )
          continue
        const x = m.x - b.x,
          z = m.z - b.z,
          d = Math.hypot(x, z),
          size = mobs[m.kind].radius * (m.elite ? 1.35 : 1)
        if (d > w.range + size || (d > 0.7 && (x * -Math.sin(b.yaw) + z * -Math.cos(b.yaw)) / d < w.arc))
          continue
        if (this.resisted(c, m)) continue
        this.damage(m, hp, c)
        if (d > 0.1 && m.kind !== 'lurker' && m.kind !== 'spitter') {
          const k = 3.5 / (1 + size * 2)
          m.vx += (x / d) * k
          m.vz += (z / d) * k
        }
      }
      if (this.friendly && hp)
        for (const q of this.crew)
          if (
            this.crewInArc(c, q) &&
            this.level.ground.sees(eye, { x: q.body.x, y: q.body.y + heightOf(q.body) * 0.6, z: q.body.z })
          )
            this.hurt(q, shared, b, 'blade', 2, c)
      return
    }
    const ends: V[] = [],
      wounds = new Map<Mate, number>()
    for (let i = 0; i < w.pellets; i++) {
      const s =
          w.arc *
          (b.run ? 1.8 : 1) *
          (b.aim ? (kind === 'rifle' ? 0.02 : 0.45) : 1) *
          (b.hero === 'soldier' ? 0.7 : 1),
        ray = look(b.yaw + (this.random() - 0.5) * 2 * s, b.pitch + (this.random() - 0.5) * 2 * s)
      const wall = this.level.ground.cast(eye, ray, w.range),
        hit = this.struck(eye, ray, wall),
        ally = this.friendly ? this.crewInLine(c, eye, ray, hit.d) : undefined,
        far = ally?.q ? ally.d : hit.d,
        end = { x: eye.x + ray.x * far, y: eye.y + ray.y * far, z: eye.z + ray.z * far },
        fade = kind === 'scatter' ? Math.max(0.35, 1 - far / 24) : 1
      ends.push(end)
      if (ally?.q) {
        wounds.set(ally.q, (wounds.get(ally.q) ?? 0) + shared * fade)
        continue
      }
      if (!hit.m) continue
      this.damage(hit.m, hp * fade, c, end)
      // Heavy rounds rock whatever they hit.
      if ((kind === 'rifle' || kind === 'scatter') && mobs[hit.m.kind].speed) {
        const k = (kind === 'rifle' ? 5 : 1.1) / (1 + mobs[hit.m.kind].radius * 2)
        hit.m.vx += ray.x * k
        hit.m.vz += ray.z * k
      }
    }
    // All pellets of one shell count as a single wound.
    for (const [q, n] of wounds)
      this.hurt(q, n, eye, 'gun', kind === 'scatter' || kind === 'rifle' ? 4 : 1, c)
    this.event('shot', eye, { id: c.id, b: Object.keys(weapons).indexOf(kind), a: b.shots % 2, to: ends })
  }
  useItem(c: Mate, n: number) {
    const q = c.bag[n],
      b = c.body
    if (!q || b.lock > Lock.seat || !items[q.kind].use) return
    if (q.kind === 'medkit') {
      // Heals the most hurt crew member in reach.
      const full = (m: Mate) => m.hp / maxHp(m.body.hero, this.up)
      const target = this.crew
        .filter(
          (m) =>
            m.body.lock !== Lock.dead &&
            m.body.lock !== Lock.down &&
            Math.hypot(m.body.x - b.x, m.body.z - b.z) < 3 &&
            Math.abs(m.body.y - b.y) < 2,
        )
        .sort((x, y) => full(x) - full(y))[0]
      if (!target || full(target) >= 1) return this.say('Nobody nearby needs a medkit')
      target.hp = Math.min(maxHp(target.body.hero, this.up), target.hp + 70)
      this.event('heal', target.body, { id: target.id })
    } else if (q.kind === 'stun') {
      const v = look(b.yaw, Math.min(1.2, b.pitch + 0.14))
      this.shoot(
        'stun',
        { x: b.x, y: b.y + eyeOf(b), z: b.z },
        { x: v.x * 17, y: v.y * 17, z: v.z * 17 },
        c.id,
        0,
      )
      this.event('throw', b, { id: c.id })
    } else if (q.kind === 'mine') {
      this.zones.push({
        id: this.uid(),
        kind: 'mine',
        x: b.x - Math.sin(b.yaw) * 0.7,
        y: b.y,
        z: b.z - Math.cos(b.yaw) * 0.7,
        r: 3.4,
        t: 90,
        by: c.id,
      })
      this.event('mine', b, { id: c.id })
    } else {
      this.zones.push({ id: this.uid(), kind: 'dome', x: b.x, y: b.y, z: b.z, r: 4.2, t: 9 })
      this.event('dome', b, { id: c.id })
    }
    c.bag.splice(n, 1)
    this.weigh(c)
  }
  private stunAt(p: V, r: number, seconds: number, hp: number, by?: Mate) {
    for (const m of this.mobs)
      if (
        m.kind !== 'shade' &&
        isInside(m.x) === isInside(p.x) &&
        Math.hypot(m.x - p.x, m.z - p.z) < r + mobs[m.kind].radius &&
        Math.abs(m.y - p.y) < 5
      ) {
        this.release(m)
        m.stun = Math.max(m.stun, seconds * (m.elite ? 0.5 : 1))
        if (hp) this.damage(m, hp, by)
      }
    if (this.friendly && by)
      for (const q of this.crew) {
        const b = q.body
        if (
          b.lock >= Lock.down ||
          isInside(b.x) !== isInside(p.x) ||
          Math.hypot(b.x - p.x, b.z - p.z) > r ||
          Math.abs(b.y - p.y) > 2.5
        )
          continue
        b.slow = Math.max(b.slow, seconds * 0.4)
        if (hp) this.hurt(q, hp * rules.friendly, p, 'blast', 5, by)
      }
    this.event('boom', p, { a: r })
    this.noise(p, 20)
  }

  // ---- Interaction ----
  private use(c: Mate, id: string) {
    const b = c.body,
      [what, arg] = id.split(':')
    if (what === 'drag') {
      const target = this.mate(id.slice(5))
      if (
        !target ||
        b.busy ||
        target.recovery !== 'field' ||
        target.body.lock !== Lock.dead ||
        this.crew.some((q) => q.dragging === target.id)
      )
        return
      c.dragging = target.id
      this.weigh(c)
      return
    }
    if (what === 'stand') return this.stand(c)
    if (what === 'helm') {
      if (this.phase !== 'space' || this.helmFree(c.id)) return
      if (b.busy) return
      this.ship.pilot = c.id
      this.ship.auto = false
      this.sit(b, 0)
      return
    }
    if (what === 'take') {
      const i = this.items.findIndex((q) => q.id === +arg),
        q = this.items[i]
      if (!q) return
      if (improvised(q.kind)) {
        if (b.busy) return this.say('Set down the heavy item first')
        const previous = b.weapon
        if (previous === q.kind) {
          b.holstered = false
          return
        }
        this.items.splice(i, 1)
        this.swap(c, q.kind)
        b.holstered = false
        if (improvised(previous)) this.place({ id: this.uid(), kind: previous, value: 0 }, b)
        return this.event('pick', b, { id: c.id })
      }
      if (c.bag.length >= heroes[b.hero].slots) return this.say(c.name + "'s bag is full")
      if (items[q.kind].big && b.busy) return this.say('One big item at a time')
      this.items.splice(i, 1)
      c.bag.push({ id: q.id, kind: q.kind, value: q.value })
      this.weigh(c)
      const bounty = q.kind === 'bounty' ? this.bounties.find((o) => o.place === this.at) : undefined
      if (bounty && !bounty.done) {
        bounty.done = true
        // Its keepers do not take that well.
        for (const m of this.mobs)
          if (
            isInside(m.x) === isInside(b.x) &&
            Math.hypot(m.x - b.x, m.z - b.z) < 18 &&
            !['shade', 'skinner', 'lurker', 'spitter', 'listener'].includes(m.kind)
          )
            enrage(this, m, c)
        this.say(c.name + ' has the bounty: ' + bounty.name, 'good')
      }
      return this.event('pick', b, { id: c.id, a: q.value })
    }
    if (what === 'revive') {
      const t = this.mate(id.slice(7))
      if (t?.body.lock !== Lock.down || t.bleed <= 0) return
      t.body.lock = Lock.free
      t.hp = Math.round(maxHp(t.body.hero, this.up) * 0.45)
      t.bleed = 0
      t.calm = 0
      c.revives++
      this.say(c.name + ' got ' + t.name + ' back up', 'good')
      return this.event('up', t.body, { id: t.id })
    }
    if (what === 'door') {
      if (!this.level.ground.open[+arg]) c.feats.doors++
      return this.unlock(+arg)
    }
    if (what === 'search') return this.search(c, +arg)
    if (what === 'mine') {
      const n = this.level.nodes[+arg]
      if (!n || !(this.ore[+arg] > 0)) return
      this.ore[+arg] = 0
      const got = (n.crystal ? 2 : 3) + (b.hero === 'rocky' ? 1 : 0)
      if (n.crystal) this.crystal += got
      else this.alloy += got
      this.noise(b, 14)
      return this.event('ore', n, { a: got, b: n.crystal ? 1 : 0, id: c.id })
    }
    if (what === 'breaker') {
      this.power = true
      this.broken.clear()
      this.noise(b, 18)
      this.event('power', this.level.breaker ?? b)
      return this.say(c.name + ' brought the lights back', 'good')
    }
    if (what === 'relay') return this.pirates.boost()
    if (what === 'gun1' || what === 'gun2') {
      const post = +what[3]
      if (
        this.phase !== 'space' ||
        b.lock !== Lock.free ||
        !this.aboard(b) ||
        b.busy ||
        this.gunner(post, c.id)
      )
        return
      const old = this.seatOf(post)
      if (old) this.stand(old)
      return this.sit(b, post)
    }
    if (what === 'cargo') {
      if (!c.bag.some((q) => q.value > 0)) return this.say('Your bag has nothing to stow')
      for (const q of c.bag.filter((q) => q.value > 0)) this.stow(c, q)
      return
    }
    if (what === 'deck') {
      this.music = !this.music
      return this.event('tape', b, { a: this.music ? 1 : 0 })
    }
    if (what === 'depart' && !c.bot) return this.launch(c)
    if (what === 'lever' || what === 'release') {
      if (this.phase !== 'ground' || c.bot) return
      const g = this.level.ground
      if (
        g.rampOpen &&
        this.crew.some(
          ({ body: m }) => m.lock !== Lock.dead && Math.abs(m.x) < 1.95 && m.z > 6.9 && m.z < 11.45,
        )
      )
        return this.say('Clear the ramp to close the door')
      g.rampOpen = !g.rampOpen
      this.nav = new Nav(this.level)
      this.event('door', { x: 0, y: deck + 1, z: 7.45 })
      return
    }
    if (/^(in|out)\d$/.test(what)) {
      const g = this.level.gates[+what.at(-1)!],
        to = what.startsWith('in') ? g?.in : g?.out
      if (!to) return
      // Out of a door you face away from it.
      const yaw = what.startsWith('in') ? to.yaw : to.yaw + Math.PI
      // Spread the crew so nobody appears inside a friend.
      const n = this.crew.indexOf(c),
        side = ((n % 3) - 1) * 0.95,
        ahead = Math.floor(n / 3) * 0.9
      Object.assign(b, {
        x: to.x + Math.cos(yaw) * side - Math.sin(yaw) * ahead,
        y: to.y,
        z: to.z - Math.sin(yaw) * side - Math.cos(yaw) * ahead,
        vx: 0,
        vy: 0,
        vz: 0,
        ground: true,
      })
      this.event('gate', b, { id: c.id, a: yaw })
      return
    }
    if (what === 'sell') return this.sell(c)
    if (['map', 'bench', 'comms', 'yard', 'store', 'tele'].includes(what)) this.open(c.id, what)
  }
  private search(c: Mate, n: number) {
    const q = this.level.caches[n]
    if (!q || this.searched[n]) return
    this.searched[n] = 1
    const got = this.stash[n],
      at = frontOf(q)
    this.stash[n] = undefined
    this.noise(q, caches[q.kind].noise)
    if (got === 'nest') {
      this.event('search', q, { id: c.id, b: n, a: -1 })
      this.addMob('skitter', at)
      scare(this, c, { kind: 'skitter', ...at }, true)
      return
    }
    if (!got) {
      // Scrap is better than nothing.
      const scrap = this.random() < 0.22
      if (scrap) this.alloy++
      return this.event('search', q, { id: c.id, b: n, a: scrap ? 1 : 0 })
    }
    c.found++
    this.event('search', q, { id: c.id, b: n, a: Math.max(2, got.value) })
    if (c.bag.length < heroes[c.body.hero].slots && !(items[got.kind].big && c.body.busy)) {
      c.bag.push(got)
      this.weigh(c)
    } else this.place(got, at, 0)
  }
  stow(c: Mate, q: Held) {
    c.bag = c.bag.filter((o) => o !== q)
    this.weigh(c)
    c.hauled += q.value
    // Neat rows in the cargo bay.
    const n = this.items.filter((o) => this.aboard(o)).length
    this.items.push({ ...q, ...this.rack(n), vy: 0 })
    this.event('stow', c.body, { id: c.id, a: q.value })
  }
  private rack(n: number) {
    const [x, z] = this.plan.rack(n)
    return { x, y: deck + 0.02 + Math.floor(n / 16) * 0.5, z }
  }
  private sit(b: Body, post: number) {
    const spot = this.onDeck(this.plan.seats[post].at)
    Object.assign(b, { lock: Lock.seat, post, ...spot, vx: 0, vz: 0, vy: 0, crouch: false })
  }
  // The shipyard swaps hulls around the crew, so everyone and everything aboard moves to the new cabin.
  private refit(frame: number) {
    const from = this.level.frame
    this.ship.frame = frame
    const same = layoutOf(from) === layoutOf(frame)
    const aboard = this.crew.filter((c) => this.aboard(c.body)),
      cargo = this.items.filter((q) => this.aboard(q))
    const { rampOpen } = this.level.ground
    this.cabin = space(frame)
    this.cabinNav = new Nav(this.cabin)
    if (same) {
      this.level.frame = frame
      return
    }
    this.level = generate(this.at, this.seed + this.visit * 31, this.size, frame)
    this.level.ground.rampOpen = rampOpen
    this.nav = new Nav(this.level)
    this.tele = { mode: '', by: '', t: 0, wait: this.tele.wait }
    const { start } = this.plan
    aboard.forEach((c, n) =>
      Object.assign(
        c.body,
        this.onDeck(c.body.lock === Lock.dead ? this.plan.fallen(n) : start[n % start.length]),
        { vx: 0, vy: 0, vz: 0 },
      ),
    )
    cargo.forEach((q, n) => Object.assign(q, this.rack(n), { vy: 0 }))
  }
  unlock(n: number) {
    const g = this.level.ground,
      d = this.level.doors[n]
    if (!d || g.open[n]) return
    g.open[n] = true
    this.nav.door(n)
    this.event('door', { x: d.x, y: d.y + 1, z: d.z })
    this.noise(d, 12)
  }
  // Shut an open door in front of whatever is coming.
  private seal(n: number) {
    const g = this.level.ground,
      d = this.level.doors[n]
    if (!d || !g.open[n]) return
    const near = (q: V) => Math.hypot(q.x - d.x, q.z - d.z) < 1.9
    if (this.crew.some((c) => near(c.body)) || this.mobs.some(near))
      return this.say('Something blocks that door')
    g.open[n] = false
    this.nav.door(n)
    this.event('door', { x: d.x, y: d.y + 1, z: d.z })
    this.noise(d, 12)
  }
  // ---- Teleporter ----
  private outside() {
    const free = this.crew.filter((c) => !this.aboard(c.body) && c.held >= 0),
      up = free.filter((c) => c.body.lock !== Lock.dead),
      people = up.filter((c) => !c.bot)
    if (people.length) return people
    return up.length ? up : free.filter((c) => c.recovery === 'field')
  }
  teleport(c: Mate, mode: string) {
    if (this.phase !== 'ground' || (mode !== 'back' && mode !== 'in')) return
    const remote = mode === 'back' && c.body.hero === 'tech'
    if (c.body.lock !== Lock.free || (!remote && !this.near(c, 'tele'))) return
    if (this.tele.mode) return
    if (this.tele.wait > 0) return this.say('Teleporter recharging · ' + Math.ceil(this.tele.wait) + ' s')
    if (mode === 'back' && !this.outside().length) return this.say('Nobody is outside the ship')
    if (mode === 'in' && !this.level.rooms.length) return this.say('There is no facility here')
    this.tele = { mode, by: c.id, t: rules.charge, wait: 0 }
    this.event('telecharge', { ...this.plan.pad }, { id: c.id, a: mode === 'in' ? 1 : 0 })
    if (mode === 'in') this.say(c.name + ' is going inside. Stand on the plate')
  }
  private warp(c: Mate, to: V) {
    const from = { x: c.body.x, y: c.body.y, z: c.body.z }
    const grabbed = this.mobs.find((m) => m.id === c.held)
    if (grabbed) this.release(grabbed)
    for (const q of this.crew) if (q.dragging === c.id) this.releaseBody(q)
    this.releaseBody(c)
    // Large cargo does not fit through the beam.
    for (const q of c.bag.filter((q) => items[q.kind].big)) this.place(q, from)
    c.bag = c.bag.filter((q) => !items[q.kind].big)
    this.weigh(c)
    Object.assign(c.body, { ...to, vx: 0, vy: 0, vz: 0, ground: true })
    c.hold = ''
    c.held_t = 0
    this.event('warp', from, { id: c.id, a: 0 })
    this.event('warp', to, { id: c.id, a: 1 })
  }
  private beam(dt: number) {
    const q = this.tele
    q.wait = Math.max(0, q.wait - dt)
    if (!q.mode || (q.t -= dt) > 0) return
    const mode = q.mode,
      c = this.mate(q.by)
    q.mode = ''
    if (mode === 'in') {
      if (
        !c ||
        c.body.lock !== Lock.free ||
        Math.hypot(c.body.x - this.plan.pad.x, c.body.z - this.plan.pad.z) > 1.5
      )
        return this.say('Teleporter cancelled. Stay on the plate')
      const rooms = this.level.rooms.flatMap((a, n) =>
          a.type === 'vault' || a.type === 'stairs' ? [] : [n],
        ),
        n = rooms[Math.floor(this.random() * rooms.length)]
      this.warp(c, roomPoint(this.level, n, this.random))
      c.feats.warps++
      this.say(c.name + ' landed on level ' + this.level.rooms[n].level)
    } else {
      const list = this.outside(),
        t = list[Math.floor(this.random() * list.length)]
      if (!t) return this.say('Nobody is outside the ship')
      this.warp(t, { ...this.plan.pad, x: this.plan.pad.x + 0.5 })
      if (t.body.lock === Lock.dead && t.recovery === 'field') t.recovery = 'aboard'
      if (c && c !== t) c.feats.saves++
      this.say(t.name + ' is back on the ship', 'good')
    }
    q.wait = rules.teleport
  }
  private pay(cost: { alloy: number; crystal: number }) {
    if (this.alloy < cost.alloy || this.crystal < cost.crystal) return false
    this.alloy -= cost.alloy
    this.crystal -= cost.crystal
    return true
  }
  private near(c: Mate, spot: string) {
    const q = this.level.spots.find((s) => s.id === spot)
    return !!q && Math.hypot(q.x - c.body.x, q.z - c.body.z) < 4.6 && Math.abs(q.y - c.body.y) < 3
  }
  // Rocky builds. When an AI plays Rocky anyone may ask it, for the same price.
  mayCraft(c: Mate) {
    return c.body.hero === 'rocky' || !this.humans.some((q) => q.body.hero === 'rocky')
  }
  action(id: string, a: { type: string; key: string; id: string; n: number }) {
    const c = this.mate(id)
    if (!c || this.over) return
    if (c.body.lock === Lock.dead) {
      // Keep input sequence numbers synchronized without running gameplay actions.
      if (a.type === 'move') {
        const i = unpack(a.key)
        if (i && i.seq > c.seen && i.seq <= c.seen + 5000) c.ack = c.seen = i.seq
      }
      return
    }
    if (c.body.lock === Lock.down && a.type !== 'move' && a.type !== 'ping') return
    const captain = id === this.captain
    switch (a.type) {
      case 'move': {
        const i = unpack(a.key)
        if (!i || i.seq <= c.seen || i.seq > c.seen + 5000) return
        c.seen = i.seq
        c.queue.push(i)
        if (c.queue.length > backlog) c.queue.shift()
        return
      }
      case 'hero':
        if (isHero(a.id)) this.setHero(c, a.id)
        return
      case 'scan':
        if (this.phase === 'ground' && c.body.lock === Lock.free && this.time - (c.scanAt ?? -10) >= 6)
          c.scanAt = this.time
        return
      case 'emote': {
        const action = emotes.find((q) => q === a.id)
        if (
          action &&
          (this.phase === 'space' || this.phase === 'ground') &&
          c.body.lock === Lock.free &&
          !c.body.busy
        )
          c.emote = { action, end: this.time + (action === 'dance' ? 5 : 2.6) }
        return
      }
      case 'appearance':
        if (
          !c.bot &&
          (this.phase === 'choose' ||
            (this.aboard(c.body) &&
              c.body.lock === Lock.free &&
              (this.phase === 'ground' || this.phase === 'space'))) &&
          validLook(a.n)
        )
          c.outfit = a.n
        return
      case 'ready':
        c.picked = true
        return
      case 'slot':
        if (Number.isInteger(a.n) && a.n >= 0 && a.n < c.bag.length) c.sel = a.n
        return
      case 'item':
        return Number.isInteger(a.n) ? this.useItem(c, a.n) : undefined
      case 'drop': {
        if (c.dragging) return this.releaseBody(c)
        if (c.body.lock > Lock.seat) return
        const q = c.bag[c.sel]
        if (!q) return
        c.bag.splice(c.sel, 1)
        if (this.aboard(c.body) && q.value) c.hauled += q.value
        const b = c.body
        this.place(q, { x: b.x - Math.sin(b.yaw) * 0.8, y: b.y, z: b.z - Math.cos(b.yaw) * 0.8 }, 0.1)
        this.weigh(c)
        return this.event('drop', b, { id })
      }
      case 'light':
        if (c.body.lock !== Lock.free || (c.battery <= 0 && !mounted(c.body))) return
        c.light = !c.light
        if (c.light) c.flashedAt = this.time
        return
      case 'holster':
        if (c.body.lock === Lock.free && c.body.weapon !== 'none' && this.phase !== 'choose')
          toggleHolster(c.body)
        return
      case 'station':
        // A crew member aboard may move straight to a free gun. Helm access is separate.
        if (a.n === 1 || a.n === 2) this.use(c, 'gun' + a.n)
        return
      case 'outfit': {
        if (!captain || !Number.isInteger(a.n)) return
        if (a.id === 'frame') {
          if (
            this.phase !== 'ground' ||
            this.at !== 'halo' ||
            !this.near(c, 'yard') ||
            c.body.lock !== Lock.free ||
            !frames[a.n]
          )
            return
          if (a.n === this.ship.frame) return
          this.refit(a.n)
          return this.say(frames[a.n].name + ' fitted at Halo Bazaar', 'good')
        }
        if (this.phase !== 'space' || this.raid || !this.aboard(c.body)) return
        if (a.id === 'paint' && liveries[a.n]) this.ship.paint = a.n
        else if (a.id === 'gun' && batteries[a.n] && ['0', '1', '2'].includes(a.key)) {
          this.ship.guns[Number(a.key)] = a.n
        }
        return
      }
      case 'ping': {
        if (c.body.lock === Lock.dead) return
        const eye = { x: c.body.x, y: c.body.y + eyeOf(c.body), z: c.body.z },
          v = look(c.body.yaw, c.body.pitch),
          d = this.level.ground.cast(eye, v, 60)
        return this.event('ping', { x: eye.x + v.x * d, y: eye.y + v.y * d, z: eye.z + v.z * d }, { id })
      }
      case 'course':
        if (!captain || !place(a.id)) return
        this.ship.dest = a.id
        return this.say('Course set: ' + place(a.id)!.name)
      case 'helm': {
        if (!captain || this.phase !== 'space') return
        if (a.id === 'auto') {
          const p = this.mate(this.ship.pilot)
          if (p) this.stand(p)
          this.ship.helm = ''
          this.ship.auto = true
          return this.say('Autopilot to ' + (place(this.ship.dest)?.name ?? 'nowhere'))
        }
        const m = this.mate(a.id)
        if (!m || m.bot) return
        this.ship.helm = m.id === this.captain ? '' : m.id
        const p = this.mate(this.ship.pilot)
        if (p && !this.mayFly(p.id)) this.stand(p)
        return this.say(m.name + ' has the helm')
      }
      case 'auto':
        // The pilot can let go for a moment.
        if (this.phase === 'space' && this.mayFly(id)) this.ship.auto = !this.ship.auto && !this.ship.pilot
        return
      case 'land': {
        if (this.ship.pilot !== id && !captain) return
        const p = nearPlace(this.ship)
        return p ? this.land(p.id) : this.say('Fly closer to a world')
      }
      case 'teleport':
        return this.teleport(c, a.key)
      case 'tow':
        return this.mayFly(id) ? this.tow() : undefined
      case 'arm': {
        const listing = armory.find((q) => q.id === a.id)
        const t = this.mate(a.key)
        if (
          !listing ||
          !t ||
          (c !== t && !t.bot) ||
          c.body.lock !== Lock.free ||
          (this.phase !== 'space' && this.phase !== 'ground') ||
          !this.aboard(c.body) ||
          !this.near(c, 'bench')
        )
          return
        if (!this.aboard(t.body) || t.body.lock !== Lock.free)
          return this.say('Wait for them to return to the ship')
        const { id: weapon, price } = listing
        if (t.body.weapon === weapon) return
        if (!t.levels[weapon]) {
          if (this.credits < price) return this.say('Not enough crew credits', 'bad')
          this.credits -= price
          t.levels[weapon] = 1
        }
        this.swap(t, weapon)
        if (t.brain) t.brain.gun = undefined
        this.event('buy', c.body, { id: t.id })
        return this.say(t.name + ' equipped ' + weapons[weapon].name, 'good')
      }
      case 'ammo': {
        const t = this.mate(a.key),
          listing = armory.find((q) => q.id === a.id)
        if (!listing || !t || (c !== t && !t.bot) || c.body.lock !== Lock.free) return
        if (
          (this.phase !== 'space' && this.phase !== 'ground') ||
          !this.aboard(c.body) ||
          !this.near(c, 'bench')
        )
          return
        if (!this.aboard(t.body) || t.body.lock >= Lock.down)
          return this.say('Wait for them to return to the ship')
        return this.buyAmmo(t, listing.id)
      }
      case 'craft': {
        const r = recipes.find((q) => q.id === a.id),
          t = this.mate(a.key)
        if (!r || !t || !this.near(c, 'bench') || !this.mayCraft(c)) return
        if (t.bag.length >= heroes[t.body.hero].slots) return this.say(t.name + "'s bag is full")
        if (!this.pay(r)) return this.say('Not enough material. Try Quarry Moon', 'bad')
        t.bag.push({ id: this.uid(), kind: r.id, value: 0 })
        this.weigh(t)
        c.crafted++
        this.event('craft', this.bench, { id: t.id })
        return this.say(`${t.name} got a ${r.name}`, 'good')
      }
      case 'tune': {
        const t = this.mate(a.id)
        if (!t || !this.near(c, 'bench') || !this.mayCraft(c) || t.body.weapon === 'none') return
        const now = t.levels[t.body.weapon] ?? 1
        if (now >= maxLevel) return
        if (!this.pay(upgradeCost(now))) return this.say('Not enough material. Try Quarry Moon', 'bad')
        t.levels[t.body.weapon] = now + 1
        c.crafted++
        this.event('craft', this.bench, { id: t.id })
        return this.say(`${t.name}'s ${weapons[t.body.weapon].name} is now level ${now + 1}`, 'good')
      }
      case 'yard': {
        const n = upgrades.findIndex((u) => u.id === a.id),
          price = upgrades[n]?.price[this.up[n]]
        if (!price || !this.near(c, 'yard')) return
        if (this.credits < price) return this.say('Not enough credits', 'bad')
        this.credits -= price
        this.up[n]++
        if (a.id === 'tank') this.ship.fuel += 40
        if (a.id === 'hull') this.ship.hull = 100
        this.event('buy', c.body, { id })
        return this.say(`${upgrades[n].name} is now level ${this.up[n]}`, 'good')
      }
      case 'repair': {
        const price = Math.ceil((100 - this.ship.hull) * 0.5)
        if (!this.near(c, 'yard') || price < 1 || this.credits < price) return
        this.credits -= price
        this.ship.hull = 100
        return this.event('buy', c.body, { id })
      }
      case 'revive': {
        const target = this.mate(a.id)
        if (target) this.reviveAtStation(target, c)
        return
      }
      case 'buy': {
        const q = store.find((s) => s.id === a.id)
        if (!q || !this.near(c, 'store')) return
        if (this.credits < q.price) return this.say('Not enough credits', 'bad')
        if (q.id === 'alloy') this.alloy += 3
        else if (q.id === 'crystal') this.crystal += 2
        else {
          if (c.bag.length >= heroes[c.body.hero].slots) return this.say('Your bag is full')
          c.bag.push({ id: this.uid(), kind: q.id, value: 0 })
          this.weigh(c)
        }
        this.credits -= q.price
        return this.event('buy', c.body, { id })
      }
      case 'remote': {
        // Comms work: Rocky and Tech anywhere, everybody else at the ship's console.
        if (this.phase !== 'ground' || c.body.lock > Lock.seat) return
        if (c.body.hero !== 'rocky' && c.body.hero !== 'tech' && !this.near(c, 'comms')) return
        if (a.id === 'door' && Number.isInteger(a.n)) return this.unlock(a.n)
        if (a.id === 'lights' && !this.power)
          return this.say('No power. Somebody has to reset the breaker', 'bad')
        if (a.id === 'lights' && !this.lightWait && this.level.rooms.length) {
          this.lights = 22
          this.lightWait = 60
          this.event('power', { x: inside, y: 2, z: 0 })
          return this.say('Facility lights are on for 22 seconds', 'good')
        }
        if (c.body.hero === 'tech') {
          if (a.id === 'seal' && Number.isInteger(a.n)) return this.seal(a.n)
          if (a.id === 'scan' && !this.scanWait && this.level.rooms.length) {
            this.reveal = 9
            this.scanWait = 50
            this.event('sense', c.body, { id: c.id })
            return this.say('Motion scan · Creatures visible for 9 seconds', 'good')
          }
          if (a.id === 'patch' && !this.patchWait && this.outage) {
            this.patchWait = 120
            this.power = true
            this.broken.clear()
            this.event('power', this.level.breaker ?? c.body)
            return this.say(c.name + ' rerouted the power', 'good')
          }
        }
        const room = this.level.rooms[a.n]
        if (a.id === 'decoy' && room && !this.decoyWait) {
          this.decoyWait = 18
          this.noise({ x: room.x, y: room.y + 1, z: room.z }, 60)
          this.event('decoy', { x: room.x, y: room.y + 1.5, z: room.z })
          return this.say('Speaker decoy playing', 'good')
        }
      }
    }
  }

  // ---- Clock ----
  private runMate(c: Mate, i: Input, dt: number) {
    const b = c.body,
      shots = b.shots,
      air = !b.ground,
      fall = b.vy
    const g = this.level.ground
    c.last = i
    if (c.emote && (c.emote.end <= this.time || b.lock !== Lock.free || i.mx || i.mz || i.bits))
      c.emote = undefined
    if (this.phase !== 'ground') i = { ...i, bits: i.bits & ~(bit.fire | bit.aim) }
    step(b, i, dt, g)
    if (!b.ground && g.missedLanding(b)) return this.fallIntoChasm(c)
    if (b.y < -20) Object.assign(b, this.onDeck(this.plan.home), { vy: 0 })
    if (b.shots !== shots) this.attack(c)
    if (air && b.ground && fall < -6) {
      this.noise(b, 10)
      this.event('thump', b, { id: c.id })
    }
    if (b.ground && b.run && Math.floor(this.time * 3) !== Math.floor((this.time - dt) * 3))
      this.noise(b, b.hero === 'rocky' ? 8 : 12)
    // Hold or tap E.
    if (!(i.bits & bit.use)) {
      c.hold = ''
      c.held_t = 0
      c.spent = false
    } else if (!c.spent) {
      const o = choose(this, c.id, b)
      if (!o || (c.hold && c.hold !== o.id)) {
        c.hold = o?.id ?? ''
        c.held_t = 0
      } else {
        c.hold = o.id
        if (o.id.startsWith('search') && Math.floor(c.held_t * 2) !== Math.floor((c.held_t + dt) * 2)) {
          this.noise(b, 5)
          this.event('rummage', o, { id: c.id })
        }
        c.held_t += dt
        if (c.held_t >= o.hold) {
          c.spent = true
          c.hold = ''
          c.held_t = 0
          this.use(c, o.id)
        }
      }
    }
  }
  private control(c: Mate, dt: number) {
    c.credit = Math.min(backlog, c.credit + 1)
    let steps = catchUp(c.queue.length)
    while (steps-- && c.credit >= 1 && c.queue.length) {
      const i = c.queue.shift()!
      c.credit--
      c.starve = 0
      c.ack = i.seq
      this.runMate(c, i, dt)
    }
    // Lost connection: stop acting but keep falling. A key that already triggered stays spent through the gap.
    if ((c.starve += dt) > 0.25)
      this.runMate(
        c,
        {
          ...still,
          bits: c.spent ? bit.use : 0,
          yaw: c.body.yaw,
          pitch: c.body.pitch,
        },
        dt,
      )
  }
  tick(dt: number) {
    this.time += dt
    while (this.fx.length && this.fx[0].t < this.time - 0.9) this.fx.shift()
    while (this.notes.length && this.notes[0].t < this.time - 6) this.notes.shift()
    this.noises = this.noises.filter((n) => n.t > this.time - 0.3)
    if (this.over) return
    const pilots = this.humans
    if (!pilots.length) return
    // Resolve the deadline once per tick, before any helper can finish a hold.
    for (const c of this.crew) {
      if (c.body.lock !== Lock.down) continue
      c.bleed -= dt
      if (c.bleed < 1e-8) this.die(c)
    }
    for (const c of [...this.crew]) {
      if (c.body.lock === Lock.dead) continue
      if (c.bot) this.runMate(c, drive(this, c, dt), dt)
      else this.control(c, dt)
      this.vitals(c, dt)
    }
    if (pilots.every((c) => c.recovery === 'abyss')) return this.finish(false, true)
    this.dragBodies()
    this.fall(dt)
    if (this.phase === 'choose') {
      this.left -= dt
      if (this.left <= 0 || pilots.every((c) => c.picked)) {
        this.phase = 'space'
        this.quota = quotaFor(0, this.strength)
        this.pirates.reset(true)
        this.say(`The Guild wants ${this.quota} credits within ${this.cycles} cycles`)
      }
    } else if (this.phase === 'space') {
      if (pilots.every((c) => c.body.lock === Lock.dead)) this.recall()
      else this.cruise(dt)
    } else if (this.phase === 'landing') {
      if ((this.left -= dt) <= 0) this.touchdown()
    } else if (this.phase === 'ground') this.surface(dt)
    else if (this.phase === 'launch') {
      if ((this.left -= dt) <= 0) this.depart()
      else for (const m of this.mobs) if (m.hp > 0) stepMob(this, m, dt)
    }
    // Crawling pilots still have the whole rescue window. Only dead crews need a tow.
    if (this.phase === 'ground' && pilots.every((c) => c.body.lock === Lock.dead)) {
      if (this.at === 'halo') {
        const first = pilots.find((c) => c.recovery === 'aboard') ?? pilots.find(canReviveAtStation)
        if (first) this.reviveAtStation(first)
      } else {
        if (!this.wiped) this.say('No pilots alive. Emergency recall', 'bad')
        if ((this.wiped += dt) > 4) this.launch()
      }
    } else this.wiped = 0
  }
  private vitals(c: Mate, dt: number) {
    const b = c.body,
      max = maxHp(b.hero, this.up)
    if (this.aboard(b))
      c.battery = Math.min(rules.battery, c.battery + (dt * rules.battery) / rules.chargeTime)
    else if (c.light && !mounted(b)) {
      c.battery = Math.max(0, c.battery - dt)
      if (!c.battery) c.light = false
    }
    if (this.aboard(b) && b.lock < Lock.down) c.torn = Math.max(0, c.torn - dt * 0.2)
    if (isInside(b.x)) {
      const floor = 1 + Math.round(Math.max(0, -b.y) / 4)
      if (floor > c.feats.deepest) c.feats.deepest = floor
    }
    c.calm += dt
    dread(this, c, dt)
    if (b.lock >= Lock.down) return
    if (this.aboard(b)) c.hp = Math.min(max, c.hp + dt * 12)
    else if (c.calm > 7 && c.hp < max * 0.5) c.hp = Math.min(max * 0.5, c.hp + dt * 5)
    c.hp = Math.min(c.hp, max)
    if (this.phase === 'ground' && b.ground && this.level.ground.pool(b.x, b.z)) {
      b.slow = Math.max(b.slow, 0.2)
      const biome = this.level.biome,
        burn =
          ({ cinder: 26, violet: 13, frost: 7, storm: 7, flesh: 16, void: 10 } as Record<string, number>)[
            biome
          ] ?? 0
      if (burn && Math.floor(this.time * 2) !== Math.floor((this.time - dt) * 2))
        this.hurt(c, burn / 2, { ...b, y: b.y - 1 }, 'pool')
    }
  }
  private fall(dt: number) {
    const g = this.level.ground
    for (const q of this.items) {
      if (!q.vy && this.phase !== 'ground') continue
      const y = g.floor(q.x, q.z, q.y + 0.3, 0.1)
      if (q.y > y + 0.01 || q.vy > 0) {
        q.vy -= 18 * dt
        q.y = Math.max(y, q.y + q.vy * dt)
        if (q.y === y) q.vy = 0
      } else {
        q.y = y
        q.vy = 0
      }
    }
  }
  private cruise(dt: number) {
    const s = this.ship,
      pilot = this.mate(s.pilot)
    if (pilot && pilot.body.lock !== Lock.seat) s.pilot = ''
    const i = pilot?.last
    const speed = s.speed
    const rock = fly(
      s,
      i && pilot
        ? { x: i.yaw + i.mx * -0.5, y: i.pitch, throttle: i.mz, boost: !!(i.bits & bit.run) }
        : this.pirates.stick(s, dt),
      this.up,
      dt,
    )
    this.pirates.tick(dt)
    if (this.phase !== 'space') return
    if (!pilot && !s.auto && !this.raid) s.throttle = Math.max(0, s.throttle - dt * 0.3)
    if (rock) {
      const hit = Math.min(30, 5 + speed * 0.16) / (1 + upgradeLevel(this.up, 'hull'))
      s.hull = Math.max(0, s.hull - hit)
      s.speed = -speed * 0.25
      s.throttle = Math.min(s.throttle, 0.3)
      this.event('bang', { x: 0, y: 2, z: -6 }, { a: hit })
      if (s.hull <= 0) {
        this.wreckShip()
      }
    }
    pods.forEach((p, n) => {
      if (this.taken[n] || Math.hypot(p.x - s.x, p.y - s.y, p.z - s.z) > 15) return
      this.taken[n] = true
      const k = small[Math.floor(this.random() * small.length)]
      const [x0, x1, z0, z1] = this.plan.hold
      const q = this.spawnLoot(k, {
        x: x0 + this.random() * (x1 - x0),
        y: deck + 0.6,
        z: z0 + this.random() * (z1 - z0),
      })
      this.event('pod', q, { a: q.value })
      this.say(`Salvage pod scooped: ${items[k].name}, ${q.value} credits`, 'good')
    })
    // The autopilot finishes the job.
    if (s.auto) {
      const p = place(s.dest)
      if (p && gapTo(s, p) < reach(p) - 6) {
        s.auto = false
        return this.land(p.id)
      }
    }
    // Gravity takes over close to a world: the ship goes in instead of scraping along it.
    const close = places.find((p) => gapTo(s, p) < entry(p))
    if (!close) return
    const no = this.canLand(close.id)
    if (!no) return this.land(close.id)
    if (this.time - this.bounced > 6) this.say(no, 'bad')
    this.bounced = this.time
  }
  // The hull gave in. A tug saves the crew for a fee.
  wreckShip(text = '') {
    const s = this.ship,
      fee = Math.min(this.credits, 60),
      halo = place('halo')!
    this.credits -= fee
    s.hull = 45
    Object.assign(s, {
      x: halo.at[0],
      y: halo.at[1],
      z: halo.at[2] + reach(halo) + 20,
      yaw: 0,
      pitch: 0,
      speed: 0,
      throttle: 0,
      auto: false,
    })
    this.event('tow', { x: 0, y: 2, z: 0 })
    this.say(`${text}Hull breach! A tug drags you to Halo Bazaar for ${fee} credits`, 'bad')
  }
  private surface(dt: number) {
    const p = place(this.at)!
    this.reveal = Math.max(0, this.reveal - dt)
    this.lights = Math.max(0, this.lights - dt)
    this.lightWait = Math.max(0, this.lightWait - dt)
    this.decoyWait = Math.max(0, this.decoyWait - dt)
    this.scanWait = Math.max(0, this.scanWait - dt)
    this.patchWait = Math.max(0, this.patchWait - dt)
    this.beam(dt)
    for (const m of [...this.mobs]) if (m.hp > 0) stepMob(this, m, dt)
    this.mobs = this.mobs.filter((m) => m.hp > 0)
    this.projectiles(dt)
    for (const z of [...this.zones]) {
      z.t -= dt
      if (
        z.kind === 'mine' &&
        this.mobs.some(
          (m) =>
            m.kind !== 'lurker' &&
            m.kind !== 'shade' &&
            Math.hypot(m.x - z.x, m.z - z.z) < 1.5 + mobs[m.kind].radius &&
            Math.abs(m.y - z.y) < 2 &&
            m.state !== 'dig',
        )
      ) {
        z.t = 0
        this.stunAt(z, z.r, 2.4, 55, this.mate(z.by ?? '') ?? this.crew.find((c) => c.body.hero === 'rocky'))
      }
    }
    this.zones = this.zones.filter((z) => z.t > 0)
    if (p.kind !== 'danger') return
    const before = this.day
    this.day += dt
    const crossed = (t: number) => before < t && this.day >= t
    if ((this.beat += dt) >= 1) {
      haunt(this, p, this.beat)
      this.beat = 0
    }
    if (this.power && this.visitT > this.cutAt) {
      this.power = false
      this.cutAt = Infinity
      this.lights = 0
      this.event('blackout', { x: inside, y: 2, z: 0 })
      this.say('Power cut. Find the breaker to bring the lights back', 'bad')
    }
    if (crossed(rules.dusk)) {
      const n = giantsFor(p.tier, this.danger),
        a = this.random() * 6.28
      for (let i = 0; i < n; i++)
        this.giants.push(newGiant(this, this.uid(), a + (i / n) * 6.28 + this.random() * 0.6))
      this.event('dusk', { x: 0, y: 0, z: 0 })
    }
    this.watcher.tick(this, dt)
    for (const m of this.giants) stepGiant(this, m, dt)
    if (crossed(rules.night)) {
      this.event('night', { x: 0, y: 0, z: 0 })
    }
    if (crossed(rules.day - 40)) this.say('The ship leaves in 40 seconds', 'bad')
    if (crossed(rules.day)) return this.launch()
    if ((this.spawnIn -= dt) <= 0) {
      this.spawnIn = (this.night ? 29 : 62) / (0.7 + this.danger * 0.3)
      if (this.night && this.mobs.filter((m) => !isInside(m.x)).length < 2 + p.tier)
        this.spawnOutside(
          p.tier > 1 && this.random() < 0.4 && !this.mobs.some((m) => m.kind === 'maw') ? 'maw' : 'hart',
        )
      if (this.mobs.filter((m) => isInside(m.x)).length < 2 + p.tier + this.level.ground.descents.length)
        this.spawnInside()
    }
    // Landing turret.
    const t = upgradeLevel(this.up, 'turret')
    if (t && (this.turret -= dt) <= 0) {
      const from = { x: 0, y: 6.2, z: 5 },
        m = this.mobs.find(
          (q) =>
            !isInside(q.x) &&
            q.state !== 'dig' &&
            Math.hypot(q.x, q.z - 5) < 24 &&
            this.level.ground.sees(from, { x: q.x, y: q.y + 1, z: q.z }),
        )
      this.turret = 0.35
      if (m) {
        this.damage(m, 9 * t, undefined)
        this.event('turret', from, { to: [{ x: m.x, y: m.y + 0.8, z: m.z }] })
      }
    }
  }
  private projectiles(dt: number) {
    const g = this.level.ground
    for (const s of [...this.shots]) {
      s.t += dt
      s.vy -= (s.kind === 'acid' ? 9 : 15) * dt
      const l = Math.hypot(s.vx, s.vy, s.vz),
        far = l * dt,
        d = { x: s.vx / l, y: s.vy / l, z: s.vz / l },
        wall = g.cast(s, d, far + 0.1)
      let done = s.t > 4
      s.x += d.x * Math.min(far, wall)
      s.y += d.y * Math.min(far, wall)
      s.z += d.z * Math.min(far, wall)
      if (wall <= far) done = true
      if (s.kind === 'acid') {
        const from = { x: s.x - d.x * 2, y: s.y, z: s.z - d.z * 2 }
        for (const c of this.crew)
          if (
            c.body.lock !== Lock.dead &&
            Math.hypot(c.body.x - s.x, c.body.z - s.z) < heroes[c.body.hero].radius + 0.32 &&
            s.y > c.body.y - 0.1 &&
            s.y < c.body.y + heightOf(c.body) + 0.2
          ) {
            this.hurt(c, s.damage, from, 'spitter', 3)
            done = true
            break
          }
      }
      if (!done) continue
      this.shots.splice(this.shots.indexOf(s), 1)
      if (s.kind === 'acid') this.event('splat', s)
      else this.stunAt(s, 5, 5, 0, this.mate(String(s.by)))
    }
  }
  roomOf = (p: V) => (isInside(p.x) ? roomAt(this.level, p.x, p.z) : -1)

  // ---- Snapshot ----
  view(id: string) {
    const r = (v: number, k = 100) => Math.round(v * k) / k
    const me = this.mate(id)
    const s = this.ship
    return {
      t: r(this.time, 1000),
      phase: this.phase,
      left: r(this.left),
      at: this.at,
      seed: this.seed + this.visit * 31,
      size: this.size,
      day: r(this.day, 10),
      captain: this.captain,
      power: this.power ? 1 : 0,
      dark: [...this.broken],
      searched: this.searched,
      hard: this.hard,
      raid: this.pirates.view(),
      watcher: this.watcher.at && { ...this.watcher.at },
      giants: this.giants.map((m) => [
        m.id,
        r(m.x),
        r(m.z),
        r(m.yaw, 1e3),
        ...m.feet.flatMap((f) => [r(f.x), r(f.y), r(f.z)]),
        r(m.gaze.x),
        r(m.gaze.z),
        m.mood === 'hunt' || m.mood === 'reach' || m.mood === 'lift' ? 2 : r(Math.min(1, m.spot)),
        m.leg,
        r(m.u),
        r(m.opacity),
        m.mood === 'loom' ? 2 : m.mood === 'stare' || m.mood === 'return' ? 1 : 0,
        r(m.grip),
        r(m.bend),
        r(m.handY),
      ]),
      ship: {
        shield: Math.round(this.pirates.shield),
        heat: this.pirates.heat.map((h) => r(h)),
        hot: this.pirates.hot.map((h) => (h ? 1 : 0)),
        relay: Math.ceil(this.pirates.relay),
        ...s,
        guns: [...s.guns],
        x: r(s.x),
        y: r(s.y),
        z: r(s.z),
        yaw: r(s.yaw, 1e4),
        pitch: r(s.pitch, 1e4),
        roll: r(s.roll, 1e3),
        speed: r(s.speed),
        throttle: r(s.throttle),
        fuel: r(s.fuel, 10),
        hull: Math.ceil(s.hull),
      },
      up: this.up,
      term: this.term,
      terms: this.terms,
      paid: this.paid,
      sold: this.sold,
      quota: this.quota,
      cycles: this.cycles,
      credits: this.credits,
      rescueDebt: this.rescueDebt,
      alloy: this.alloy,
      crystal: this.crystal,
      bounties: this.bounties,
      reveal: r(this.reveal, 10),
      lights: r(this.lights, 10),
      lightWait: Math.ceil(this.lightWait),
      decoyWait: Math.ceil(this.decoyWait),
      scanWait: Math.ceil(this.scanWait),
      patchWait: Math.ceil(this.patchWait),
      tele: { mode: this.tele.mode, by: this.tele.by, t: r(this.tele.t), wait: Math.ceil(this.tele.wait) },
      music: this.music,
      crew: this.crew.map((c) => {
        const b = c.body
        return {
          id: c.id,
          name: c.name,
          bot: c.bot,
          outfit: c.outfit,
          gesture: c.emote?.action ?? c.brain?.gesture,
          line: c.brain?.line,
          picked: c.picked,
          hero: b.hero,
          owned: Object.keys(c.levels),
          ammo: Object.fromEntries(
            (Object.keys(c.levels) as WeaponId[])
              .filter((w) => weapons[w].pack)
              .map((w) => [w, this.rounds(c, w)]),
          ) as Partial<Record<WeaponId, number>>,
          weapon: b.weapon,
          holstered: b.holstered,
          level: c.levels[b.weapon] ?? 1,
          ...(s.frame ? { hull: s.frame } : {}),
          x: r(b.x),
          y: r(b.y),
          z: r(b.z),
          yaw: r(b.yaw, 1e3),
          pitch: r(b.pitch),
          vx: r(b.vx, 10),
          vz: r(b.vz, 10),
          lock: b.lock,
          ground: b.ground,
          crouch: b.crouch,
          run: b.run,
          post: b.post,
          fear: r(c.dread),
          hp: Math.ceil(c.hp),
          max: maxHp(b.hero, this.up),
          bleed: Math.ceil(c.bleed * 10 - 1e-8) / 10,
          giantGrab: c.held < 0,
          bag: c.bag,
          light: c.light,
          battery: Math.ceil((100 * c.battery) / rules.battery),
          recovery: c.recovery,
          dragging: c.dragging,
          torn: r(c.torn),
          aim: b.aim,
          shots: b.shots,
          boost: r(b.boost),
          ...(c.hold.startsWith('search') ? { digs: 1 } : {}),
          ...(c.hold.startsWith('revive') ? { helps: c.hold.slice(7) } : {}),
        }
      }),
      me: me && {
        body: round(me.body),
        ack: me.ack,
        sel: me.sel,
        hold: me.hold,
        held: r(me.held_t),
        giantGrab: me.held < 0,
        gripper: me.held < 0 ? -me.held : undefined,
        spent: me.spent,
        levels: me.levels,
        feats: me.feats,
        kills: me.kills,
        revives: me.revives,
        found: me.found,
        hauled: me.hauled,
        dread: r(me.dread),
        resisted: (me.resistedUntil ?? 0) > this.time,
        crossfire:
          me.crossfire && this.time - me.crossfire.t < 1.8
            ? { name: me.crossfire.name, mine: me.crossfire.mine }
            : undefined,
        scanAge: r(Math.min(6, this.time - (me.scanAt ?? -10))),
        readings:
          this.time - (me.scanAt ?? -10) < 4
            ? this.stash.flatMap((loot, n) => {
                if (!loot || loot === 'nest' || this.searched[n]) return []
                const q = this.level.caches[n],
                  b = me.body
                if (!q || Math.abs(q.y - b.y) > 3 || Math.hypot(q.x - b.x, q.z - b.z) > 20) return []
                return [{ n, value: loot.value, kind: loot.kind }]
              })
            : [],
      },
      mobs: this.mobs.map((m) => [
        m.id,
        mobIds.indexOf(m.kind),
        r(m.x),
        r(m.y),
        r(m.z),
        r(m.yaw),
        r(m.hp / m.max),
        states.indexOf(m.state),
        r(m.t),
        m.elite ? 1 : 0,
        m.kind === 'skinner'
          ? (m.skin ?? 0)
          : m.kind === 'shade'
            ? r(m.bold)
            : m.rage > 0 || (m.stare ?? 0) > 4.5
              ? 1
              : 0,
        ...(m.state === 'pose'
          ? [this.crew.findIndex((c) => c.id === m.copy)]
          : m.kind === 'shade'
            ? [m.flashes]
            : []),
      ]),
      items: this.items.map((q) => [q.id, q.kind, r(q.x), r(q.y), r(q.z), q.value]),
      doors: this.level.ground.open.map((o) => (o ? 1 : 0)),
      rampOpen: this.level.ground.rampOpen,
      ore: this.ore,
      pods: this.taken.map((o) => (o ? 1 : 0)),
      shots: this.shots.map((q) => [q.id, q.kind, r(q.x), r(q.y), r(q.z)]),
      zones: this.zones.map((q) => [q.id, q.kind, r(q.x), r(q.y), r(q.z), q.r, r(q.t, 10)]),
      fx: this.fx.map((f) => ({
        ...f,
        t: r(f.t),
        x: r(f.x),
        y: r(f.y),
        z: r(f.z),
        ...(f.to ? { to: f.to.map((q) => ({ x: r(q.x), y: r(q.y), z: r(q.z) })) } : {}),
      })),
      notes: this.notes,
      over: this.over,
    }
  }
}
const round = (b: Body) => {
  const o: Record<string, unknown> = { ...b }
  for (const k in o) if (typeof o[k] === 'number') o[k] = Math.round((o[k] as number) * 1e4) / 1e4
  return o as unknown as Body
}
export type View = ReturnType<Sim['view']>
export type MateView = View['crew'][number]
