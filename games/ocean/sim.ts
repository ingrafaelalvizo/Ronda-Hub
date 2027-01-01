// Server simulation: animals, food, bites, blood, nets and scores.
import type { GameOptions, Score } from '../../packages/game-sdk'
import { creatureSchema, type CreatureSave } from './save'
import { clamp, rng, type Packet } from '../common/net'
import {
  attackOf,
  biteOf,
  biteWait,
  filterFeeder,
  fleshOf,
  isMega,
  isSchoolFish,
  staminaOf,
  foodInfo,
  foodCapacity,
  foods,
  hpOf,
  isKind,
  isZone,
  kinds,
  lengthOf,
  radiusOf,
  rules,
  species,
  type Food,
  type Kind,
  type Zone,
} from './data'
import { coatCount, paleSpots, validCoat } from './coat'
import { Fleet } from './fleet'
import {
  beginMigration,
  bonus,
  circuitComplete,
  recordStop,
  destination,
  migrationAt,
  migrationRate,
  migrationZones,
  type Migration,
} from './migration'
import { aboard, berth, launchAt, surveyShoal, tank, type Dive } from './dive'
import { investigate } from './investigation'
import { People, label } from './people'
import { bits, body, Lock, look, step, unpack, type Body, type Input } from './move'
import {
  banks,
  blankMind,
  breathes,
  colony,
  Flocks,
  isPod,
  lairs,
  nurseryShoals,
  perches,
  place,
  polar,
  provoke,
  roams,
  sealBeaches,
  think,
  type Mind,
} from './wild'
import {
  alive,
  beds,
  dens,
  depleted,
  edge,
  floor,
  inBed,
  isles,
  member,
  safe,
  snowLine,
  spot,
  zoneAt,
  type School,
} from './world'

export type V = { x: number; y: number; z: number }
export type Animal = {
  saved?: CreatureSave
  dive?: Dive
  id: string
  n: number // short number used in snapshots
  name: string
  bot: boolean
  kind: Kind
  coat: number
  b: Body
  hp: number
  food: number // 0 to 100
  bleed: number // seconds
  poison: number
  blind: number
  daze: number
  grace: number
  born: number
  hurtAt: number
  wait: number // bite cooldown
  waitFull: number // length of the current one, for the gauge
  riding?: number // tour boat under a visiting diver
  gulp: number // whale mouth timer
  grip?: string // whoever I pin
  holder?: string // whoever holds me
  gripT: number
  struggle: number
  den: number
  net: number
  dropped: number // last blood drop
  inked: number
  sensed: number
  migration: Migration
  meals: number // this life only
  offDiet: number
  prime: boolean // qualification is locked at adulthood
  mega?: boolean // a Prime shark that brought down a whale or an orca
  sneak: boolean // the bite of this step comes out of an ambush
  blew: number // last breath at the surface
  casts: number
  ram?: { hit: Set<string>; mult: number }
  hunted: number // time until which a hunter counts as chasing me
  killer: string
  cause: string
  diedAt: number
  // Life totals for the score.
  peak: number
  ate: number
  kills: number
  lives: number
  life: number
  longest: number
  escapes: number
  queue: (Input & { seq: number })[]
  ack: number
  credit: number
  last: Input
  mind?: Mind
}
export type Morsel = V & { id: number; food: Food; origin?: Kind; up: number; patch: number; ttl: number }
// A body keeps its shape until it is eaten, then only bones are left.
export type Carcass = V & {
  id: number
  kind: Kind
  coat: number
  g: number
  yaw: number
  belly: boolean // drifts upside down near the surface instead of sinking
  flesh: number
  full: number
  t: number
  bones: number // time it was picked clean, 0 before
}
export type Ink = V & { id: number; r: number; t: number }
export type Drop = V & { n: number; t: number }
type LiveSchool = School & { zone: Zone; goal: V; regrow: number; home?: V; lead?: number }
type Note = { id: number; text: string; tone: string }
type Target = { d: number; animal?: Animal; food?: Food; origin?: Kind; body?: boolean; go: () => void }
export type Emit = (e: Record<string, unknown>, to?: string) => void

const reefs = beds.filter((b) => b.kind === 'coral' && zoneAt(b.x, b.z) === 'tropics')
const basins = migrationZones.filter((q) => zoneAt(q.x, q.z) === 'open' && floor(q.x, q.z) < -60)
const wildness = { calm: 0.5, normal: 1, wild: 1.6 } as const
const homes: [Kind, Zone, number, number, number][] = [
  // species, zone, count, growth from, growth to
  ['penguin', 'antarctica', colony.length, 0.3, 1],
  ['seal', 'antarctica', 7, 0.6, 1],
  ['bear', 'antarctica', lairs.length, 0.6, 1],
  ['orca', 'antarctica', 6, 0.7, 1],
  ['whale', 'antarctica', 5, 0.75, 1],
  ['shark', 'antarctica', 3, 0.5, 0.9],
  ['tuna', 'antarctica', 8, 0.3, 1],
  ['monkSeal', 'tropics', sealBeaches.length, 0.55, 1],
  ['shark', 'tropics', 4, 0.44, 0.9],
  ['dolphin', 'tropics', 9, 0.7, 1],
  ['fish', 'tropics', 54, 0.12, 1],
  ['tang', 'tropics', 54, 0.22, 1],
  ['lionfish', 'tropics', 18, 0.3, 1],
  ['seahorse', 'tropics', 20, 0.4, 1],
  ['eel', 'tropics', 14, 0.4, 1],
  ['grouper', 'tropics', 10, 0.4, 1],
  ['jellyfish', 'tropics', 7, 0.3, 1],
  ['tuna', 'tropics', 16, 0.25, 1],
  ['turtle', 'tropics', 14, 0.15, 1],
  ['crab', 'tropics', 28, 0.15, 1],
  ['octopus', 'tropics', 24, 0.3, 1],
  ['ray', 'tropics', 10, 0.3, 1],
  ['gull', 'tropics', 8, 0.4, 0.9],
  ['pelican', 'tropics', 4, 0.6, 1],
  ['shark', 'open', 14, 0.4, 0.95],
  ['ray', 'open', 16, 0.4, 1],
  ['crab', 'open', 24, 0.4, 1],
  ['dolphin', 'open', 12, 0.7, 1],
  ['whale', 'open', 9, 0.75, 1],
  ['whaleShark', 'open', 3, 0.6, 1],
  ['orca', 'open', 3, 0.6, 0.95],
  ['tuna', 'open', 48, 0.3, 1],
  ['bluefin', 'open', 20, 0.4, 1],
  ['jellyfish', 'open', 21, 0.3, 1],
  ['shark', 'fishing', 4, 0.4, 0.85],
  ['swordfish', 'fishing', 13, 0.5, 1],
  ['bluefin', 'fishing', 15, 0.4, 1],
  ['dolphin', 'fishing', 5, 0.7, 1],
  ['ray', 'fishing', 5, 0.3, 1],
  ['gull', 'fishing', 6, 0.5, 1],
  ['pelican', 'fishing', 4, 0.6, 1],
  ['crab', 'fishing', 8, 0.3, 1],
  ['tuna', 'fishing', 24, 0.2, 1],
  ['lionfish', 'fishing', 8, 0.3, 1],
  ['turtle', 'fishing', 3, 0.4, 1],
  ['crocodile', 'jungle', banks.length, 0.5, 1],
  ['pelican', 'jungle', 8, 0.6, 1],
  ['shark', 'jungle', 3, 0.4, 0.8],
  ['grouper', 'jungle', 6, 0.4, 1],
  ['eel', 'jungle', 5, 0.4, 1],
  ['octopus', 'jungle', 5, 0.3, 1],
  ['ray', 'jungle', 5, 0.3, 1],
  ['crab', 'jungle', 12, 0.3, 1],
  ['fish', 'jungle', 16, 0.3, 1],
  ['turtle', 'jungle', 3, 0.4, 1],
  ['jellyfish', 'jungle', 7, 0.3, 1],
  ['fish', 'sanctuary', 20, 0.1, 0.4],
  ['tang', 'sanctuary', 20, 0.1, 0.4],
  ['seahorse', 'sanctuary', 8, 0.2, 0.45],
  ['turtle', 'sanctuary', 4, 0.1, 0.4],
  ['ray', 'sanctuary', 3, 0.1, 0.4],
]
const supply: [Zone, Food, number, number][] = [
  ['tropics', 'algae', 22, 4],
  ['tropics', 'polyp', 26, 4],
  ['tropics', 'shrimp', 20, 4],
  ['tropics', 'urchin', 15, 3],
  ['tropics', 'grass', 34, 5],
  ['fishing', 'grass', 26, 5],
  ['fishing', 'algae', 16, 4],
  ['fishing', 'shrimp', 24, 5],
  ['fishing', 'urchin', 14, 4],
  ['fishing', 'meat', 10, 3],
  ['sanctuary', 'algae', 12, 4],
  ['sanctuary', 'grass', 15, 4],
  ['sanctuary', 'shrimp', 13, 4],
  ['sanctuary', 'polyp', 10, 3],
  ['sanctuary', 'urchin', 6, 2],
  ['jungle', 'shrimp', 18, 4],
  ['jungle', 'algae', 12, 4],
  ['jungle', 'grass', 12, 4],
  ['jungle', 'urchin', 6, 3],
  ['antarctica', 'algae', 16, 3],
  ['antarctica', 'shrimp', 14, 3],
  ['antarctica', 'urchin', 9, 2],
  ['open', 'algae', 26, 3],
  ['open', 'shrimp', 26, 3],
  ['open', 'urchin', 32, 3],
]
// Zone, food, number of schools, and how many of them travel as one great shoal.
const shoals: [Zone, Food, number, number][] = [
  ['antarctica', 'sardine', 48, 4],
  ['antarctica', 'krill', 15, 3],
  ['antarctica', 'squid', 6, 1],
  ['open', 'sardine', 130, 5],
  ['open', 'krill', 51, 3],
  ['open', 'squid', 14, 2],
  ['fishing', 'sardine', 65, 5],
  ['fishing', 'squid', 6, 2],
  ['tropics', 'sardine', 84, 4],
  ['jungle', 'sardine', 32, 4],
  ['sanctuary', 'sardine', 21, 3],
]
export const schoolSize = { krill: 28, sardine: 30, squid: 9 } as Partial<Record<Food, number>>
const cellOf = (x: number, z: number) => Math.floor(x / 40) * 1000 + Math.floor(z / 40)
const dist = (a: V, b: V) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)
// Players and people are never crowded out of a busy reef.
const rank = (a: Animal) => (!a.bot ? 0 : a.kind === 'human' ? 1 : 2)
const r1 = (n: number) => Math.round(n * 10) / 10
const r2 = (n: number) => Math.round(n * 100) / 100

export class Sim {
  time = 0
  frame = 0
  random: () => number
  animals: Animal[] = []
  byId = new Map<string, Animal>()
  food: Morsel[] = []
  carcasses: Carcass[] = []
  herds = new Map<string, Animal[]>() // pods, shivers and flocks
  flocks = new Flocks(this)
  schools: LiveSchool[] = []
  inks: Ink[] = []
  blood: Drop[] = []
  notes: Note[] = []
  fleet: Fleet
  people: People
  over?: number
  limit: number
  private count = 1
  private noteId = 1
  private grid = new Map<number, Animal[]>()
  private larder = new Map<number, Morsel[]>()
  private waters = new Map<number, LiveSchool[]>()
  private stale = true
  constructor(
    seed: number,
    readonly options: GameOptions,
    readonly emit: Emit = () => {},
  ) {
    this.random = rng(seed)
    this.limit = Number(options.time) * 60
    this.fleet = new Fleet(this)
    supply.forEach(([, food, n, each], row) => {
      for (let i = 0; i < n; i++)
        for (let k = 0; k < each; k++)
          this.food.push({
            id: this.food.length,
            food,
            x: 0,
            y: 0,
            z: 0,
            up: 0,
            patch: row * 100 + i,
            ttl: Infinity,
          })
    })
    const seen = new Map<number, V>()
    for (const m of this.food) this.settle(m, seen)
    for (const at of nurseryShoals)
      this.schools.push({
        ...at,
        id: this.schools.length + 1,
        food: 'krill',
        n: schoolSize.krill!,
        mask: 0,
        panic: 0,
        size: 1.7,
        zone: 'antarctica',
        goal: at,
        regrow: 0,
      })
    for (const [zone, food, n, together] of shoals) {
      let lead: LiveSchool | undefined
      for (let i = 0; i < n; i++) {
        const along: LiveSchool | undefined = i % together ? lead : undefined,
          at: V = along
            ? { x: along.x + this.range(-5, 5), y: along.y, z: along.z + this.range(-5, 5) }
            : this.water(zone, food === 'krill' ? 8 : 6)
        const q: LiveSchool = {
          id: this.schools.length + 1,
          food,
          ...at,
          n: schoolSize[food]!,
          mask: 0,
          panic: 0,
          size: food === 'krill' ? 3.6 : food === 'squid' ? 1.7 : 2.3,
          zone,
          goal: at,
          regrow: 0,
          lead: along?.id,
        }
        if (!along) lead = q
        this.schools.push(q)
      }
    }
    // One resident school circles the reef just off the research boat.
    const shoal = this.schools.find((q) => q.zone === 'tropics' && q.food === 'sardine')
    if (shoal) Object.assign(shoal, surveyShoal, { goal: surveyShoal, home: surveyShoal })
    for (const q of this.schools)
      if (shoal && q.lead === shoal.id) Object.assign(q, { x: shoal.x + this.range(-5, 5), y: shoal.y, z: shoal.z + this.range(-5, 5) })
    const level = wildness[options.life as keyof typeof wildness] ?? 1
    for (const [kind, zone, n, lo, hi] of homes) {
      let count = species[kind].hunter ? Math.max(1, Math.round(n * level)) : n
      // Families are always complete. Nobody starts out as a pair or alone.
      if (isPod(kind)) {
        const least = place(kind, 0).size
        while (count > least && place(kind, count - 1).berth !== place(kind, count - 1).size - 1) count--
        count = Math.max(count, least)
      }
      for (let i = 0; i < count; i++) this.wild(kind, zone, lo, hi, 0, i)
    }
    this.people = new People(this)
  }
  range(a: number, b: number) {
    return a + this.random() * (b - a)
  }
  say(text: string, tone = 'info') {
    this.notes.push({ id: this.noteId++, text, tone })
    if (this.notes.length > 6) this.notes.shift()
  }
  // A point in open water of a zone.
  water(zone: Zone, clear = 4): V {
    const p = spot(zone, (y) => y < -clear, this.random),
      f = floor(p.x, p.z)
    return { ...p, y: -this.range(2, Math.min(-f - 1.5, 34)) }
  }
  private zoneOf(patch: number) {
    return supply[Math.floor(patch / 100)]
  }
  // Place one morsel. Members of a patch stay close together.
  private settle(m: Morsel, seen?: Map<number, V>) {
    const [zone, food] = this.zoneOf(m.patch)
    let base = seen?.get(m.patch)
    if (!base) {
      const suits = food === 'grass' ? 'grass' : food === 'polyp' ? 'coral' : undefined
      const near = suits ? beds.filter((b) => b.kind === suits && zoneAt(b.x, b.z) === zone) : []
      const p = near.length
        ? near[Math.floor(this.random() * near.length)]
        : spot(zone, (y) => y < -1.6 && y > (zone === 'open' ? -200 : -60), this.random)
      base = { x: p.x, y: 0, z: p.z }
      seen?.set(m.patch, base)
    }
    this.stale = true
    for (let k = 0; k < 12; k++) {
      m.x = base.x + this.range(-9, 9)
      m.z = base.z + this.range(-9, 9)
      if (floor(m.x, m.z) < -0.9) break
    }
    const f = floor(m.x, m.z),
      floats = food === 'algae' || food === 'shrimp' || (food === 'meat' && zone === 'open')
    // Drifting food hangs in the upper water of the deep zones, everything else sits on the ground.
    m.y = floats && f < -8 ? -this.range(2.5, Math.min(24, -f - 1)) : f + (food === 'shrimp' ? 0.5 : 0.22)
  }
  private make(id: string, name: string, bot: boolean, kind: Kind, g: number, at: V): Animal {
    return {
      id,
      n: this.count++,
      name,
      bot,
      kind,
      coat: 0,
      b: body(kind, g, at.x, at.y, at.z, this.random() * 6.28),
      hp: hpOf(kind, g),
      food: 80,
      bleed: 0,
      poison: 0,
      blind: 0,
      daze: 0,
      grace: rules.grace,
      born: this.time,
      hurtAt: -99,
      wait: 0,
      waitFull: 1,
      gulp: 0,
      gripT: 0,
      struggle: 0,
      den: -1,
      net: 0,
      dropped: 0,
      inked: 0,
      sensed: -99,
      migration: beginMigration('open', at),
      meals: 0,
      offDiet: 0,
      prime: false,
      casts: 0,
      sneak: false,
      blew: -99,
      hunted: 0,
      killer: '',
      cause: '',
      diedAt: 0,
      peak: g,
      ate: 0,
      kills: 0,
      lives: 0,
      life: 0,
      longest: 0,
      escapes: 0,
      queue: [],
      ack: 0,
      credit: 0,
      last: { yaw: 0, pitch: 0, bits: 0 },
    }
  }
  // Residents return to an individual stretch of reef or seafloor after a chase.
  private habitat(kind: Kind, zone: Zone, slot: number): V | undefined {
    if (kind === 'bear') return lairs[slot % lairs.length]
    if (kind === 'crocodile') return banks[slot % banks.length].water
    if (species[kind].flies) return perches(zone)[slot % perches(zone).length]
    const deep = zone === 'open' && ['ray', 'crab'].includes(kind),
      rooted = ['octopus', 'crab', 'eel', 'seahorse', 'grouper'].includes(kind),
      reef = !deep && (rooted || (zone === 'tropics' && isSchoolFish(kind) && kind !== 'tuna' && slot % 3 !== 0))
    if (!deep && !reef) return
    for (let i = 0; i < 24; i++) {
      // Most deep wildlife lives near the feeding grounds. Leave a few roamers between them.
      const at = deep
        ? slot % 3 && basins.length
          ? basins[(slot + i) % basins.length]
          : spot(zone, (y) => y < -70, this.random)
        : zone === 'tropics'
          ? reefs[Math.floor(this.random() * reefs.length)]
          : spot(zone, (y) => y > -30 && y < -3.5, this.random)
      const spread = deep ? 48 : 4,
        x = at.x + this.range(-spread, spread),
        z = at.z + this.range(-spread, spread),
        bed = floor(x, z)
      if (Math.max(Math.abs(x), Math.abs(z)) > edge || zoneAt(x, z) !== zone || bed > (deep ? -68 : -3.5))
        continue
      const height =
        kind === 'crab' ? 0.35 : ['octopus', 'eel', 'seahorse'].includes(kind) ? 0.8 : this.range(1, deep ? 5 : 2.8)
      if (
        kind === 'octopus' &&
        this.animals.some((q) => q.kind === kind && Math.hypot(q.b.x - x, q.b.z - z) < 18)
      )
        continue
      return { x, y: bed + height, z }
    }
  }
  wild(kind: Kind, zone: Zone, lo: number, hi: number, away = 0, slot = 0) {
    const pod = isPod(kind),
      berth = place(kind, slot),
      group = roams(kind) ? kind + '/' + zone + '/' + berth.group : undefined
    let home = this.habitat(kind, zone, slot),
      at = home ?? this.water(zone, kind === 'whale' || kind === 'whaleShark' ? 14 : 6)
    // Return somewhere no player is looking.
    for (let k = 0; k < 8 && this.animals.some((a) => !a.bot && dist(a.b, at) < away); k++) {
      home = this.habitat(kind, zone, slot)
      at = home ?? this.water(zone, 6)
    }
    // Every family has one youngster, and larger ones a few that are half grown.
    const calf = pod && berth.berth === 2
    if (calf) [lo, hi] = [0.18, 0.32]
    else if (pod && berth.berth > 2) [lo, hi] = kind === 'dolphin' && berth.berth === 4 ? [0.75, 1] : [0.45, 0.68]
    const mate = group && this.herd(group).find((q) => this.live(q))
    if (mate && group && this.animals.every((a) => a.bot || dist(a.b, mate.b) > away)) {
      const wide = pod ? lengthOf(kind, 1) * 0.55 + 2 : roams(kind)!.spread,
        angle = this.range(0, 6.28),
        x = mate.b.x + Math.cos(angle) * wide,
        z = mate.b.z + Math.sin(angle) * wide
      if (floor(x, z) < -7) at = { x, y: Math.max(mate.b.y, floor(x, z) + 2), z }
    } else if (group && !pod) {
      const f = this.flocks.get(group, kind, zone, at)
      at = { x: f.x, y: at.y, z: f.z }
    }
    if (kind === 'monkSeal') {
      const beach = sealBeaches[slot % sealBeaches.length]
      at = (this.time + slot * 13) % 66 < 28 ? beach.home : beach.sea
    } else if (kind === 'penguin') at = colony[slot % colony.length]
    else if (species[kind].flies) at = { ...at, y: Math.max(0, floor(at.x, at.z)) + this.range(8, 20) }
    else if (species[kind].crawls) at = { ...at, y: floor(at.x, at.z) + 0.4 }
    const rare = !calf && zone !== 'sanctuary' && kind !== 'penguin' && kind !== 'human' ? this.random() : 1
    const prime = rare < 0.0005
    const a = this.make(
      'w' + this.count,
      species[kind].name,
      true,
      kind,
      prime ? rules.prime : this.range(lo, hi),
      at,
    )
    a.prime = prime
    if (!prime && rare < 0.007 && species[kind].hunts.length) a.coat = paleSpots
    // Wild bears and crocodiles keep their natural look. Players can still choose any coat.
    else if (this.random() < 0.27) {
      const coat = Math.floor(this.random() * coatCount)
      if (kind !== 'bear' && kind !== 'crocodile') a.coat = coat
    }
    a.food = this.range(35, 90)
    a.grace = 0
    a.mind = {
      ...blankMind(zone, at),
      home,
      lo,
      hi,
      slot,
      group,
      berth: berth.berth,
      parentSlot: calf ? slot - 2 : undefined,
    }
    a.last = { yaw: a.b.yaw, pitch: 0, bits: 0 }
    this.animals.push(a)
    this.byId.set(a.id, a)
    if (group) this.herds.set(group, [...this.herd(group), a])
    return a
  }
  // Everybody that swims together, by berth. The first one that lives leads.
  herd(group: string) {
    return this.herds.get(group) ?? []
  }
  private remove(a: Animal) {
    this.animals = this.animals.filter((q) => q !== a)
    this.byId.delete(a.id)
    const g = a.mind?.group
    if (g) this.herds.set(g, this.herd(g).filter((q) => q !== a))
  }
  // A visitor with a camera. Boats and beaches are run by `people.ts`.
  person(at: V, zone: Zone) {
    const a = this.make('h' + this.count, species.human.name, true, 'human', 1, at)
    a.grace = 0
    a.b.camera = true
    a.mind = blankMind(zone, at)
    this.animals.push(a)
    this.byId.set(a.id, a)
    return a
  }
  pod(zone: Zone, slot: number, kind: Kind = 'orca') {
    return this.herd(kind + '/' + zone + '/' + place(kind, slot).group).filter((q) => this.live(q))
  }
  join(id: string, name: string, saved?: unknown) {
    if (this.byId.has(id)) return
    const a = this.make(id, name, false, 'fish', rules.baby, { x: isles[4].x + 60, y: -4, z: isles[4].z })
    a.b.lock = Lock.dead
    a.hp = 0
    a.peak = 0
    if (saved) a.saved = creatureSchema.safeParse(saved).data
    this.animals.push(a)
    this.byId.set(id, a)
  }
  leave(id: string) {
    const a = this.byId.get(id)
    if (!a) return
    this.free(a)
    this.animals = this.animals.filter((q) => q !== a)
    this.byId.delete(id)
  }
  // A nursery for each species, close to food and away from trouble. Any animal may hatch in any water.
  cradle(kind: Kind, zone: Zone): V {
    if (kind === 'monkSeal' && zone === 'tropics') return sealBeaches[Math.floor(this.random() * sealBeaches.length)].home
    if (kind === 'crocodile' && zone === 'jungle') {
      const q = banks[Math.floor(this.random() * banks.length)].land
      return { ...q, y: floor(q.x, q.z) + 0.2 }
    }
    if (['turtle', 'gull', 'pelican', 'penguin', 'monkSeal', 'bear'].includes(kind)) {
      if (zone === 'antarctica') {
        const home = (kind === 'bear' ? lairs : colony)[Math.floor(this.random() * (kind === 'bear' ? lairs : colony).length)],
          z = Math.min(home.z, snowLine(home.x) - 4) - 7
        return { x: home.x, y: floor(home.x, z) + 0.15, z }
      }
      const shores = { tropics: [0, 1, 2], open: [11, 12], fishing: [13], jungle: [7, 10], sanctuary: [5] }[zone],
        i = isles[kind === 'gull' && zone === 'tropics' ? 1 : shores[Math.floor(this.random() * shores.length)]]
      let x = i.x,
        z = i.z
      // Some islands reach into the next zone, so try another side of the beach.
      for (let n = 0; n < 12; n++) {
        const a = this.random() * 6.28
        let d = i.r * 1.3
        while (floor(i.x + Math.cos(a) * d, i.z + Math.sin(a) * d) < 0.45 && d > 2) d -= 0.7
        x = i.x + Math.cos(a) * d
        z = i.z + Math.sin(a) * d
        if (zoneAt(x, z) === zone) break
      }
      return { x, y: floor(x, z) + 0.5, z }
    }
    // Put open-water hatchlings in sight of a live school, facing it.
    if (isSchoolFish(kind) || zone === 'open') {
      const food = filterFeeder(kind) ? 'krill' : 'sardine'
      const shoal = this.schools.filter((q) => q.zone === zone && q.food === food && !depleted(q))
      const start = Math.floor(this.random() * shoal.length)
      for (let i = 0; i < shoal.length; i++) {
        const q = shoal[(start + i) % shoal.length]
        const z = q.z + (food === 'krill' ? 16 : 11)
        if (zoneAt(q.x, z) === zone && floor(q.x, z) < q.y - 1.5 && Math.abs(z) < edge)
          return { x: q.x, y: q.y, z }
      }
    }
    if (zone === 'open') return this.water('open', 30)
    const p = spot(
        zone,
        (y) => (zone === 'antarctica' ? y < -9 && y > -50 : zone === 'fishing' ? y < -4 && y > -30 : y < -1.9 && y > -7),
        this.random,
      ),
      f = floor(p.x, p.z)
    return { ...p, y: species[kind].crawls ? f + 0.4 : Math.max(f + 0.7, -this.range(1.5, 6)) }
  }
  spawn(a: Animal, kind: Kind, zone: Zone, coat = 0, saved?: CreatureSave) {
    this.free(a)
    a.saved = undefined
    const human = kind === 'human'
    const home = berth(this.animals.filter((q) => q !== a && q.kind === 'human' && !q.bot).map((q) => q.b))
    const at = human ? launchAt(home) : this.cradle(kind, zone)
    a.kind = kind
    a.coat = kind === 'human' ? 0 : validCoat(coat)
    const facing =
      kind === 'penguin' ? Math.PI : isSchoolFish(kind) || zone === 'open' ? 0 : this.random() * 6.28
    const growth = saved ? saved.growth / 10000 : human ? 1 : rules.baby
    a.b = body(kind, growth, at.x, at.y, at.z, human ? 0 : facing)
    if (human) {
      a.b.land = a.b.camera = true
      Object.assign(a.b, home)
      a.dive = { air: tank, record: a.dive?.record ?? [] }
    }
    a.hp = hpOf(kind, a.b.g)
    a.food = 70
    a.bleed = a.poison = a.blind = a.daze = a.wait = a.gulp = 0
    a.grace = rules.grace
    a.born = this.time
    a.migration = beginMigration(zone, at)
    a.prime = a.mega = false
    a.meals = a.offDiet = 0
    if (saved) {
      a.coat = saved.coat
      a.prime = saved.prime
      a.mega = isMega(kind, growth)
      a.meals = saved.meals
      a.offDiet = saved.offDiet
      a.migration.start = saved.start
      a.migration.visited = saved.visited
      for (let i = 0; i < 6; i++) if (saved.stops & (1 << i)) a.migration.stops.push(i)
    }
    a.sensed = -99
    a.hurtAt = -99
    a.lives++
    a.casts = 0
    a.ram = undefined
    a.queue = []
    a.last = { yaw: a.b.yaw, pitch: 0, bits: 0 }
    if (!human) a.peak = Math.max(a.peak, growth)
    this.emit({ type: 'born', yaw: a.b.yaw, human }, a.id)
  }
  action(id: string, p: Packet) {
    const a = this.byId.get(id)
    if (!a || a.bot || this.over !== undefined) return
    if (p.type === 'move') {
      const i = unpack(p.key)
      if (!i || a.b.lock === Lock.dead || i.seq <= (a.queue.at(-1)?.seq ?? a.ack)) return
      a.queue.push(i)
      if (a.queue.length > 16) a.queue.shift()
    } else if (p.type === 'resume') {
      const saved = a.saved
      if (!saved || a.lives || a.b.lock !== Lock.dead) return
      this.spawn(a, saved.kind, saved.zone, saved.coat, saved)
    } else if (p.type === 'spawn') {
      if (a.b.lock !== Lock.dead || !isKind(p.key) || (a.diedAt && this.time - a.diedAt < 1.5)) return
      if (!isZone(p.id) || (p.key === 'human' && p.id !== 'tropics')) return
      this.spawn(a, p.key, p.id, p.n)
    } else if (
      p.type === 'sense' &&
      a.kind !== 'human' &&
      a.b.lock !== Lock.dead &&
      this.time - a.sensed > 0.5
    ) {
      a.sensed = this.time
      this.emit({ type: 'sense', list: this.sense(a) }, a.id)
    } else if (p.type === 'giveup' && a.b.lock !== Lock.dead && this.time - a.born > 3)
      this.kill(a, undefined, 'gave up')
  }

  // Three nearby growth foods, one per patch or school.
  sense(a: Animal) {
    const { eats } = species[a.kind],
      seen = new Set<number>(),
      list: { d: number; food: Food; x: number; y: number; z: number; key: number }[] = []
    for (const q of this.food)
      if (q.up <= this.time && q.origin !== a.kind && eats.includes(q.food))
        list.push({
          d: dist(q, a.b),
          food: q.food,
          x: q.x,
          y: q.y,
          z: q.z,
          key: q.patch < 0 ? -q.id - 2 : q.patch,
        })
    for (const q of this.schools)
      if (eats.includes(q.food) && !depleted(q))
        list.push({ d: dist(q, a.b), food: q.food, x: q.x, y: q.y, z: q.z, key: 1e6 + (q.lead ?? q.id) })
    if (eats.includes('meat'))
      for (const q of this.carcasses)
        if (!q.bones && q.kind !== a.kind)
          list.push({ d: dist(q, a.b), food: 'meat', x: q.x, y: q.y, z: q.z, key: 2e6 + q.id })
    return list
      .filter((q) => q.d < 420)
      .sort((p, q) => p.d - q.d)
      .filter((q) => !seen.has(q.key) && seen.add(q.key))
      .slice(0, 3)
      .map((q) => [q.food, r1(q.x), r1(q.y), r1(q.z)])
  }

  // ---- Rules shared by players and wild animals ----
  near(at: V, r: number) {
    const out: Animal[] = [],
      c = 40
    for (let i = Math.floor((at.x - r) / c); i <= Math.floor((at.x + r) / c); i++)
      for (let j = Math.floor((at.z - r) / c); j <= Math.floor((at.z + r) / c); j++)
        for (const a of this.grid.get(i * 1000 + j) ?? []) if (dist(a.b, at) < r) out.push(a)
    return out
  }
  // Loose food and schools by map square, refreshed a few times per second.
  private sort() {
    this.stale = false
    this.larder.clear()
    this.waters.clear()
    const add = <T extends V>(map: Map<number, T[]>, q: T) => {
      const k = cellOf(q.x, q.z),
        list = map.get(k)
      if (list) list.push(q)
      else map.set(k, [q])
    }
    for (const q of this.food) if (q.up <= this.time + 0.5) add(this.larder, q)
    for (const q of this.schools) add(this.waters, q)
  }
  private *around<T extends V>(map: Map<number, T[]>, at: V, r: number) {
    for (let i = Math.floor((at.x - r) / 40); i <= Math.floor((at.x + r) / 40); i++)
      for (let j = Math.floor((at.z - r) / 40); j <= Math.floor((at.z + r) / 40); j++) {
        const list = map.get(i * 1000 + j)
        if (list) yield* list
      }
  }
  morsels(at: V, r: number) {
    if (this.stale) this.sort()
    return this.around(this.larder, at, r)
  }
  shoalsNear(at: V, r: number) {
    if (this.stale) this.sort()
    return this.around(this.waters, at, r + 4)
  }
  live(a: Animal | undefined): a is Animal & { living: true } {
    return !!a && a.b.lock !== Lock.dead
  }
  sheltered(a: Animal) {
    return Math.hypot(a.b.x - safe.x, a.b.z - safe.z) < safe.r
  }
  // Grazers never attack, even when a swimmer is between the grazer and a
  // morsel it is trying to eat.
  fair(a: Animal, t: Animal) {
    if (t.riding !== undefined || (t.kind === 'human' && aboard(t.b))) return false
    if (a === t || !this.live(t) || t.grace > 0 || t.b.lock === Lock.hidden) return false
    const provoked = a.mind?.foe === t.id && a.mind.rage > this.time
    if (!provoked && a.kind === t.kind && (a.kind === 'human' || (a.bot && a.coat !== paleSpots)))
      return false
    if (a.mind?.parentSlot !== undefined) return false
    if (a.bot && !provoked && (!species[a.kind].hunts.length || !this.hunts(a, t))) return false
    // The sanctuary protects the young. Grown animals may visit, but not hunt there.
    if (this.sheltered(a) || this.sheltered(t)) if (a.bot || a.b.g < rules.closed || t.b.g < rules.closed) return false
    if (!a.bot && !t.bot && this.options.pvp === 'off') return false
    return !(t.kind === 'dolphin' && t.b.dash > 0)
  }
  hunts(a: Animal, t: Animal) {
    if (a.kind === t.kind) return a.kind !== 'human' && (!a.bot || a.coat === paleSpots)
    // Wild sharks leave whales and orcas alone. Wild orcas take on whales in the polar sea only.
    if (a.bot && (t.kind === 'whale' || t.kind === 'whaleShark' || (t.kind === 'orca' && a.kind === 'shark')))
      return a.kind === 'orca' && a.b.z < polar && t.b.z < polar
    return species[a.kind].hunts.includes(t.kind)
  }
  gulps(a: Animal, t: Animal) {
    return this.hunts(a, t) && lengthOf(t.kind, t.b.g) < lengthOf(a.kind, a.b.g) * species[a.kind].gape
  }
  mouth(a: Animal): V {
    const d = look(a.b.yaw, a.b.pitch),
      l = lengthOf(a.kind, a.b.g) * 0.5
    return { x: a.b.x + d.x * l, y: a.b.y + d.y * l, z: a.b.z + d.z * l }
  }
  hurt(t: Animal, damage: number, by: Animal | undefined, cause: string, bleed = 0) {
    if (!this.live(t)) return
    if (t.b.tuck) damage *= 0.15
    if (by) {
      // Size classes that the brief singles out: whales crush everybody except orcas and sharks.
      if (filterFeeder(by.kind) && (t.kind === 'orca' || t.kind === 'shark'))
        damage = Math.min(damage, hpOf(t.kind, t.b.g) * 0.3)
      if (filterFeeder(t.kind)) damage *= by.kind === 'orca' ? 2.6 : by.kind === 'shark' ? 1.5 : 0.35
      t.killer = by.id
      provoke(this, t, by)
    }
    t.hp -= damage
    t.hurtAt = this.time
    t.b.rest = false
    t.b.camo = t.b.hush = false
    if (bleed && !t.b.tuck) t.bleed = Math.min(26, t.bleed + bleed)
    this.emit({
      type: 'hit',
      n: t.n,
      d: Math.round(damage),
      by: by?.n ?? 0,
      x: r1(t.b.x),
      y: r1(t.b.y),
      z: r1(t.b.z),
    })
    if (t.hp <= 0) this.kill(t, by, cause)
  }
  kill(t: Animal, by: Animal | undefined, cause: string, eaten = false) {
    if (!this.live(t)) return
    this.free(t)
    t.hp = 0
    t.b.lock = Lock.dead
    t.diedAt = this.time
    t.cause = cause
    t.killer = by ? (by.bot ? species[by.kind].name : by.name) : ''
    t.queue = []
    const life = this.time - t.born
    t.longest = Math.max(t.longest, life)
    if (by) by.kills++
    const mass = lengthOf(t.kind, t.b.g)
    // The body stays whole. Meat comes from eating it, or much later when it falls apart.
    if (!eaten && cause !== 'net' && cause !== 'gave up' && t.kind !== 'human') this.lay(t)
    if (by?.kind === 'shark' && !by.mega && by.b.g >= rules.prime - 1e-6 && (t.kind === 'whale' || t.kind === 'orca')) {
      by.mega = true
      this.say(`${by.bot ? 'A wild shark' : by.name} is turning into a megalodon`, 'bad')
      this.emit({ type: 'awake', n: by.n }, by.id)
    }
    this.emit({ type: 'death', n: t.n, eaten, x: r1(t.b.x), y: r1(t.b.y), z: r1(t.b.z), size: r1(mass) })
    if (!t.bot) {
      const who = by && !by.bot ? by.name : by ? label(by) : ''
      this.say(
        cause === 'net'
          ? `${t.name} was hauled up in a net`
          : who
            ? `${who} ${eaten ? 'swallowed' : 'took down'} ${t.name}`
            : `${t.name} died: ${cause}`,
        'bad',
      )
    } else if (by && !by.bot && mass > 1.4)
      this.say(`${by.name} took down ${label(t)}`, 'good')
  }
  private lay(t: Animal) {
    const b = t.b,
      full = fleshOf(t.kind, b.g)
    this.carcasses.push({
      id: this.count++,
      kind: t.kind,
      coat: t.coat,
      g: b.g,
      x: b.x,
      y: b.y,
      z: b.z,
      yaw: b.yaw,
      belly: !b.land && this.random() < 0.5,
      flesh: full,
      full,
      t: this.time,
      bones: 0,
    })
    const old = this.carcasses.filter((c) => !c.bones)
    if (old.length > 48) this.strip(old[0], false)
  }
  // One mouthful. Crumbs float away for smaller animals.
  private consume(a: Animal, c: Carcass) {
    const size = lengthOf(a.kind, a.b.g),
      take = Math.min(c.flesh, Math.max(1, Math.round(size * 0.4)))
    c.flesh -= take
    this.feed(a, 'meat', clamp(0.75 + take * 0.14, 0.8, 2.4), false, c.kind)
    if (this.random() < 0.45) this.crumb(c)
    if (c.flesh <= 0) this.strip(c)
  }
  private crumb(c: Carcass) {
    const l = lengthOf(c.kind, c.g) * 0.4
    this.drop('meat', { x: c.x + this.range(-l, l), y: c.y + this.range(0, 0.6), z: c.z + this.range(-l, l) }, 70, c.kind)
  }
  private strip(c: Carcass, crumbs = true) {
    c.bones = this.time
    c.flesh = 0
    if (crumbs) for (let i = 0; i < clamp(Math.round(c.full / 12), 1, 4); i++) this.crumb(c)
    this.emit({ type: 'picked', x: r1(c.x), y: r1(c.y), z: r1(c.z), size: r1(lengthOf(c.kind, c.g)) })
  }
  private decay(dt: number) {
    for (const c of this.carcasses) {
      const r = radiusOf(c.kind, c.g),
        bed = floor(c.x, c.z) + r * 0.6
      if (c.bones) c.y = Math.max(bed - r * 0.4, c.y - 3.4 * dt)
      else if (c.y > 0.1 && bed < 0) c.y -= 6 * dt // died in the air
      else if (bed < c.y || c.belly) c.y = c.belly ? Math.max(bed, Math.min(-r * 0.45, c.y + 0.5 * dt)) : Math.max(bed, c.y - 0.45 * dt)
      else c.y = bed
      if (!c.bones && this.time - c.t > rules.rot) {
        // Nobody finished it. What is left breaks into pieces.
        const n = clamp(Math.round(c.flesh / 3), 1, 12)
        for (let i = 0; i < n; i++) this.crumb(c)
        this.strip(c, false)
      }
    }
    if (this.carcasses.some((c) => c.bones && this.time - c.bones > rules.bones))
      this.carcasses = this.carcasses.filter((c) => !c.bones || this.time - c.bones <= rules.bones)
  }
  drop(food: Food, at: V, ttl: number, origin?: Kind) {
    // Reuse finished temporary morsels so the list stays bounded.
    let m = this.food.find((q) => q.ttl !== Infinity && q.up === Infinity)
    if (!m) {
      if (this.food.length > 2600) return
      m = { id: this.food.length, food, x: 0, y: 0, z: 0, up: 0, patch: -1, ttl: 0 }
      this.food.push(m)
    }
    const bed = floor(at.x, at.z) + 0.25
    Object.assign(m, {
      food,
      origin,
      x: at.x,
      y: Math.max(bed, Math.min(at.y, -0.2)),
      z: at.z,
      up: 0,
      ttl: this.time + ttl,
    })
    this.stale = true
  }
  feed(a: Animal, food: Food, scale = 1, huntedPrey = false, origin?: Kind) {
    if (origin === a.kind) {
      if (a.kind === 'human') return
      a.coat = paleSpots
    }
    const f = foodInfo[food],
      k = species[a.kind]
    // Full stomachs still grow, only slower. Large species need more meals.
    a.meals++
    if (a.mind) a.mind.meal = true
    if (origin !== a.kind && (huntedPrey || k.eats.includes(food))) {
      const rate =
        (a.food > 96 ? 0.55 : 1) * (k.size > 10 ? 0.62 : k.size > 4.5 ? 0.8 : k.size > 2 ? 0.95 : 1.1)
      this.grow(a, (f.grow / 100) * rate * scale)
      a.hp = Math.min(hpOf(a.kind, a.b.g), a.hp + hpOf(a.kind, a.b.g) * 0.03)
    } else a.offDiet++
    a.food = Math.min(100, a.food + (f.fill * scale) / foodCapacity(a.kind, a.b.g))
    a.ate++
    this.emit({ type: 'eat', n: a.n, food, x: r1(a.b.x), y: r1(a.b.y), z: r1(a.b.z) })
  }
  grow(a: Animal, by: number) {
    // Adult meals restore health and hunger. Only time advances Prime growth.
    if (a.b.g >= 1) return
    this.advance(a, by, a.mind?.hi ?? 1)
  }
  private advance(a: Animal, by: number, limit: number) {
    const before = a.b.g,
      share = a.hp / hpOf(a.kind, before)
    a.b.g = Math.min(Math.max(before, limit), before + by)
    a.hp = share * hpOf(a.kind, a.b.g)
    a.peak = Math.max(a.peak, a.b.g)
    if (a.bot) return
    if (before < 1 && a.b.g >= 1) {
      // A meal can be taken during the movement step that enters the last stop.
      const stop = a.b.lock === Lock.free && migrationAt(a.b)
      if (stop) recordStop(a.migration, stop)
      a.prime = a.meals > 0 && !a.offDiet && circuitComplete(a.migration)
    }
    for (const mark of [0.25, 0.5, 0.75, 1, rules.prime, rules.mega])
      if (before < mark && a.b.g >= mark) {
        this.emit({ type: 'stage', mark }, a.id)
        if (mark === rules.prime) this.say(`${a.name} reached Prime`, 'good')
        if (mark === rules.mega) this.say(`${a.name} is a full-grown megalodon`, 'bad')
        if (mark === 1) this.say(`${a.name} is a full-grown ${species[a.kind].name.toLowerCase()}`, 'good')
      }
  }
  swallow(a: Animal, t: Animal) {
    if (a.kind === 'human') return
    if (a.kind === t.kind) a.coat = paleSpots
    const share = lengthOf(t.kind, t.b.g) / lengthOf(a.kind, a.b.g)
    this.kill(t, a, 'eaten', true)
    a.meals++
    if (a.kind !== t.kind && this.hunts(a, t)) this.grow(a, clamp(share * 0.16, 0.012, 0.08))
    else a.offDiet++
    a.food = Math.min(100, a.food + clamp(share * 130, 12, 60) / foodCapacity(a.kind, a.b.g))
    a.ate++
    this.emit({ type: 'gulp', n: a.n, x: r1(a.b.x), y: r1(a.b.y), z: r1(a.b.z) })
  }
  free(a: Animal) {
    const held = a.grip ? this.byId.get(a.grip) : undefined,
      by = a.holder ? this.byId.get(a.holder) : undefined
    if (held) {
      held.holder = undefined
      held.struggle = 0
      a.wait = Math.max(a.wait, 0.6)
      if (held.b.lock === Lock.held) held.b.lock = Lock.free
    }
    if (by) {
      by.grip = undefined
      by.wait = Math.max(by.wait, 0.6)
    }
    if (a.b.lock === Lock.held || a.b.lock === Lock.hidden || a.b.lock === Lock.net) a.b.lock = Lock.free
    a.grip = a.holder = undefined
    a.den = -1
    a.net = 0
    a.struggle = 0
  }
  private canPin(a: Animal, t: Animal) {
    return (
      this.fair(a, t) &&
      a.b.lock === Lock.free &&
      t.b.lock === Lock.free &&
      !a.grip &&
      !a.holder &&
      !t.grip &&
      !t.holder &&
      !t.b.camo &&
      lengthOf(a.kind, a.b.g) >= lengthOf(t.kind, t.b.g) * rules.pinRatio
    )
  }
  seize(a: Animal, t: Animal) {
    if (!this.canPin(a, t)) return false
    a.grip = t.id
    t.holder = a.id
    a.gripT = 0
    a.b.camo = a.b.rest = false
    t.struggle = 0
    t.b.camo = t.b.rest = false
    t.b.lock = Lock.held
    this.emit({ type: 'grab', n: a.n, t: t.n, x: r1(t.b.x), y: r1(t.b.y), z: r1(t.b.z) })
    return true
  }
  // The HUD, bite and pin use one hit test. Looking ahead never consumes food.
  private target(a: Animal, pin = false): Target | undefined {
    const l = lengthOf(a.kind, a.b.g),
      m = this.mouth(a),
      whale = filterFeeder(a.kind),
      reach = whale ? 1.1 + l * 0.2 : 0.55 + l * 0.26
    let best: Target | undefined
    const offer = (candidate: Target) => {
      if (!best || candidate.d < best.d) best = candidate
    }
    if (pin || !whale)
      for (const t of this.near(m, reach + 12)) {
        if (pin ? !this.canPin(a, t) : !this.fair(a, t) || t.b.camo) continue
        const d = dist(t.b, m) - radiusOf(t.kind, t.b.g) - lengthOf(t.kind, t.b.g) * 0.22
        if (d < reach)
          offer({ d: d - 0.4, animal: t, go: () => (pin ? this.seize(a, t) : this.maul(a, t, 1)) })
      }
    if (pin) return best
    // Biting next to a net tears it for a friend.
    for (const c of this.carcasses) {
      if (whale || c.bones || Math.abs(c.x - m.x) > 22 + reach || Math.abs(c.z - m.z) > 22 + reach) continue
      if (c.kind === a.kind && a.bot && a.coat !== paleSpots) continue
      const d = this.reach(c, m)
      if (d < reach + 0.3) offer({ d, food: 'meat', origin: c.kind, body: true, go: () => this.consume(a, c) })
    }
    const tear = !whale && this.fleet.nets.find((n) => this.fleet.gap(n, m) < reach + 1.2)
    if (tear) offer({ d: reach * 0.9, go: () => this.fleet.cut(tear, a, 8) })
    for (const q of this.morsels(m, reach + 1)) {
      if (q.up > this.time || Math.abs(q.x - m.x) > reach + 1 || Math.abs(q.z - m.z) > reach + 1) continue
      const d = dist(q, m)
      if (q.origin === a.kind && (a.kind === 'human' || (a.bot && a.coat !== paleSpots))) continue
      if (d < reach + 0.35) offer({ d, food: q.food, origin: q.origin, go: () => this.eat(a, q) })
    }
    for (const q of this.shoalsNear(m, 20)) {
      if (Math.abs(q.x - m.x) > 20 || Math.abs(q.z - m.z) > 20) continue
      for (let i = 0; i < q.n; i++) {
        if (!alive(q, i)) continue
        const d = dist(member(q, i, this.time), m)
        if (d < reach + (whale ? 0 : 0.5)) offer({ d, food: q.food, go: () => this.pluck(a, q, i) })
      }
    }
    return best
  }
  // Distance from a point to a dead body, along its whole length.
  reach(c: Carcass, p: V) {
    const half = lengthOf(c.kind, c.g) * 0.36,
      dx = p.x - c.x,
      dz = p.z - c.z,
      along = clamp(-dx * Math.sin(c.yaw) - dz * Math.cos(c.yaw), -half, half)
    return Math.max(
      0,
      Math.hypot(dx + Math.sin(c.yaw) * along, p.y - c.y, dz + Math.cos(c.yaw) * along) - radiusOf(c.kind, c.g) * 0.8,
    )
  }
  private hint(a: Animal) {
    if (a.b.lock !== Lock.free || a.b.tuck || a.grip || a.wait > 0) return null
    const t = this.target(a),
      pin = a.ram ? undefined : this.target(a, true)?.animal
    if (!t && !pin) return null
    return {
      animal: t?.animal?.kind,
      biteId: t?.animal?.id,
      food: t?.food,
      body: t?.body,
      sameKind: t?.origin === a.kind || t?.animal?.kind === a.kind,
      net: !!t && !t.food && !t.animal,
      pin: pin?.kind,
      pinId: pin?.id,
    }
  }
  bite(a: Animal) {
    if (filterFeeder(a.kind)) return
    const m = this.mouth(a),
      best = this.target(a)
    // Attacks and empty snaps share one pause. Grazing on food stays brisk.
    a.wait = a.waitFull = best?.food ? rules.eatWait : biteWait(a.kind, a.b.g)
    this.emit({ type: 'bite', n: a.n, hit: best ? 1 : 0, x: r1(m.x), y: r1(m.y), z: r1(m.z) })
    if (best) {
      a.b.camo = false
      best.go()
    }
  }
  eat(a: Animal, q: Morsel) {
    if (a.kind === 'human' && q.origin === a.kind) return
    this.feed(a, q.food, 1, false, q.origin)
    q.up = q.ttl === Infinity ? this.time + this.range(75, 140) : Infinity
    if (q.ttl === Infinity && this.food.every((o) => o.patch !== q.patch || o.up > this.time)) {
      // The patch is bare. It grows back somewhere else, so nobody can camp on it.
      const seen = new Map<number, V>()
      for (const o of this.food) if (o.patch === q.patch) this.settle(o, seen)
    }
  }
  pluck(a: Animal, q: LiveSchool, i: number) {
    if (i < 0 || i >= q.n || !alive(q, i)) return
    q.mask |= 1 << i
    q.regrow = this.time + (q.food === 'krill' ? rules.krillDelay : 11)
    q.panic = filterFeeder(a.kind) && q.food === 'krill' ? 0.25 : 1
    this.feed(a, q.food)
  }
  maul(a: Animal, t: Animal, mult: number, bleed = 4) {
    if (this.gulps(a, t)) return this.swallow(a, t)
    const d = look(a.b.yaw, a.b.pitch)
    if (t.b.lock === Lock.free) {
      const push = clamp((lengthOf(a.kind, a.b.g) / lengthOf(t.kind, t.b.g)) * 2.5, 0.4, 7)
      t.b.vx += d.x * push
      t.b.vz += d.z * push
    }
    // Nobody braces for a bite they never saw coming.
    this.hurt(t, biteOf(a.kind, a.b.g) * mult * (a.sneak ? 1.8 : 1), a, 'bitten', bleed)
    if (a.sneak && !a.bot) this.emit({ type: 'ambush', n: t.n, d: 1 }, a.id)
    // People leave no body behind.
    if (!this.live(t) && t.kind === 'human' && species[a.kind].eats.includes('meat')) this.feed(a, 'meat', 1.6, false, t.kind)
  }
  private use(a: Animal) {
    const b = a.b
    if (b.lock === Lock.hidden) {
      const d = dens[a.den]
      b.lock = Lock.free
      a.den = -1
      if (d) b.y = d.y + d.size * 0.6 + 0.3
      return
    }
    if (a.grip) return this.free(a)
    if (b.lock !== Lock.free || !species[a.kind].hides) return
    let best = -1,
      near = 3.4
    for (const d of dens) {
      const q = Math.hypot(d.x - b.x, d.y + 0.6 - b.y, d.z - b.z)
      if (
        q < near &&
        lengthOf(a.kind, b.g) < d.size &&
        !this.animals.some((o) => o.den === d.id && o.b.lock === Lock.hidden)
      ) {
        near = q
        best = d.id
      }
    }
    if (best < 0) return
    const d = dens[best]
    b.lock = Lock.hidden
    a.den = best
    Object.assign(b, { x: d.x, y: d.y + d.size * 0.35, z: d.z, vx: 0, vy: 0, vz: 0 })
    this.emit({ type: 'hide', n: a.n, x: r1(d.x), y: r1(d.y), z: r1(d.z) })
  }
  private cast(a: Animal) {
    const b = a.b,
      l = lengthOf(a.kind, b.g)
    this.emit({ type: 'cast', n: a.n, x: r1(b.x), y: r1(b.y), z: r1(b.z) })
    if (filterFeeder(a.kind)) {
      const r = l * 0.85 + 2
      for (const t of this.near(b, r + 4)) {
        if (!this.fair(a, t) || dist(t.b, b) > r + radiusOf(t.kind, t.b.g)) continue
        const dx = t.b.x - b.x,
          dy = t.b.y - b.y,
          dz = t.b.z - b.z,
          d = Math.hypot(dx, dy, dz) || 1
        t.b.vx += (dx / d) * 16
        t.b.vy += (dy / d) * 10
        t.b.vz += (dz / d) * 16
        t.daze = 1.2
        this.hurt(t, attackOf(a.kind, b.g), a, 'crushed by a tail', 6)
      }
      this.fleet.ram(a, r)
    } else if (species[a.kind].ability === 'sting') {
      let best: Animal | undefined
      for (const t of this.near(b, l * 0.9 + 3))
        if (
          this.fair(a, t) &&
          dist(t.b, b) < l * 0.9 + radiusOf(t.kind, t.b.g) + 0.7 &&
          (!best || dist(t.b, b) < dist(best.b, b))
        )
          best = t
      if (!best) return
      best.poison = 9
      best.blind = Math.max(best.blind, 9)
      this.hurt(best, biteOf(a.kind, b.g) * 1.3, a, 'stung')
    } else if (['lunge', 'frenzy', 'grab', 'pinch', 'snatch'].includes(species[a.kind].ability))
      a.ram = { hit: new Set(), mult: a.kind === 'shark' ? 1.9 : species[a.kind].ability === 'lunge' ? 1.35 : 0.7 }
  }
  // Contact during a charge.
  private charge(a: Animal) {
    if (!a.ram) return
    if (a.b.dash <= 0 || a.b.lock !== Lock.free) {
      a.ram = undefined
      return
    }
    const m = this.mouth(a),
      l = lengthOf(a.kind, a.b.g)
    if (a.kind === 'orca') this.fleet.ram(a, l * 0.6)
    for (const t of this.near(m, l * 0.4 + 9)) {
      if (
        !this.fair(a, t) ||
        a.ram.hit.has(t.id) ||
        dist(t.b, m) > l * 0.3 + 0.8 + radiusOf(t.kind, t.b.g) * 1.3 + lengthOf(t.kind, t.b.g) * 0.2
      )
        continue
      a.ram.hit.add(t.id)
      if (a.kind === 'orca' || a.kind === 'crab' || a.kind === 'crocodile') {
        if (this.gulps(a, t)) this.swallow(a, t)
        else if (!this.seize(a, t)) this.maul(a, t, 0.6, 1)
        a.ram = undefined
        return
      }
      if (species[a.kind].flies) {
        if (lengthOf(t.kind, t.b.g) < l * 0.95 && this.hunts(a, t) && t.b.y > -2.6) {
          this.seize(a, t)
          a.ram = undefined
          return
        }
        continue
      }
      this.maul(a, t, a.ram.mult, species[a.kind].ability === 'lunge' ? 12 : 8)
    }
  }
  private hold(a: Animal, dt: number) {
    const t = this.byId.get(a.grip!)
    if (!t || !this.fair(a, t)) return this.free(a)
    const last = a.gripT
    a.gripT += dt
    const m = this.mouth(a)
    t.b.x = m.x
    t.b.z = m.z
    t.b.y = Math.max(
      floor(m.x, m.z) + radiusOf(t.kind, t.b.g),
      species[a.kind].flies ? a.b.y - 0.35 - lengthOf(t.kind, t.b.g) * 0.2 : m.y,
    )
    t.b.yaw = a.b.yaw + 1.4
    // Four pulses total less than one ordinary bite, with no bleed.
    // Filter-feeding whales immobilize prey with their body weight.
    if (Math.floor(a.gripT / 0.55) !== Math.floor(last / 0.55)) {
      const damage = filterFeeder(a.kind) ? 8 * a.b.g : biteOf(a.kind, a.b.g) * 0.19
      this.hurt(t, damage, a, 'pinned')
    }
    if ((t.b.lock as number) === Lock.dead) {
      if (t.kind === 'human') this.feed(a, 'meat', 2, true, t.kind)
      return
    }
    if (a.gripT >= rules.pinTime) this.free(a)
  }
  private struggle(a: Animal, fresh: number) {
    const push = [bits.up, bits.bite, bits.left, bits.right, bits.fwd].filter((k) => fresh & k).length
    if (push) a.struggle += push * (a.bot ? 1 : 1.5)
    if (a.holder) {
      const h = this.byId.get(a.holder)!
      const need = 9 + clamp(lengthOf(h.kind, h.b.g) / lengthOf(a.kind, a.b.g), 0.4, 3) * 5
      if (a.struggle > need) {
        this.free(a)
        a.grace = 0.9
        a.escapes++
        a.b.st = Math.max(a.b.st, staminaOf(a.kind, a.b.g) * 0.5)
        a.b.tired = false
        this.emit({ type: 'free', n: a.n, x: r1(a.b.x), y: r1(a.b.y), z: r1(a.b.z) })
      }
    } else if (a.net && a.struggle > rules.thrash) this.fleet.escape(a)
  }
  private drive(a: Animal, i: Input, dt: number) {
    const b = a.b,
      fresh = i.bits & ~b.held
    b.slow =
      (a.hp < hpOf(a.kind, b.g) * 0.3 ? 0.82 : 1) *
      (a.daze > 0 ? 0.3 : 1) *
      (a.holder ? 0.55 : 1) *
      (a.grip ? 0.8 : 1) *
      (a.mind?.ease ?? 1)
    if (a.kind === 'human') {
      if (b.lock === Lock.held || b.lock === Lock.net || a.holder) this.struggle(a, fresh)
      step(b, i, dt)
      if (!a.bot) investigate(this, a)
      return
    }
    if (fresh & bits.use) this.use(a)
    if (a.grip && fresh & (bits.power | bits.pin)) this.free(a)
    if (b.lock === Lock.hidden && i.bits & (bits.fwd | bits.up)) this.use(a)
    if (b.lock === Lock.held || b.lock === Lock.net || a.holder) this.struggle(a, fresh)
    const hushed = b.hush
    step(b, i, dt)
    a.sneak = hushed && !b.hush
    if (b.casts !== a.casts) {
      a.casts = b.casts
      this.cast(a)
    }
    this.charge(a)
    if (fresh & bits.pin && a.wait <= 0 && !b.tuck && !a.ram) this.target(a, true)?.go()
    if (i.bits & bits.bite && b.lock === Lock.free && !b.tuck && !b.rest && !a.grip) {
      if (filterFeeder(a.kind)) this.sieve(a, dt)
      else if (a.wait <= 0) this.bite(a)
    } else a.gulp = 0
  }
  // A whale feeds by swimming through krill with its mouth open.
  private sieve(a: Animal, dt: number) {
    a.gulp += dt
    if (a.gulp < 0.12) return
    a.gulp = 0.001
    for (let i = 0; i < 3; i++) {
      const target = this.target(a)
      if (!target) break
      target.go()
      if (target.food !== 'krill') break
    }
  }
  private body(a: Animal, dt: number) {
    const b = a.b
    a.grace = Math.max(0, a.grace - dt)
    a.wait = Math.max(0, a.wait - dt)
    a.daze = Math.max(0, a.daze - dt)
    a.blind = Math.max(0, a.blind - dt)
    a.life += a.bot ? 0 : dt
    // People eat on their own boat, so only animals get hungry.
    if (a.kind === 'human') a.food = 100
    else
      a.food = Math.max(
        0,
        a.food - (100 / rules.starve) * dt * (b.rest ? 0.8 : 1) * (a.bot ? 0.6 : 1),
      )
    if (a.mega && b.g < rules.mega)
      this.advance(a, (dt * (rules.mega - rules.prime)) / rules.megaTime, rules.mega)
    else if (a.prime && b.g < rules.prime) this.advance(a, (dt * (rules.prime - 1)) / rules.primeTime, rules.prime)
    if (!a.bot && b.lock === Lock.free && b.g < 1) {
      const m = a.migration,
        stop = migrationAt(b)
      if (stop) {
        recordStop(m, stop)
        this.grow(a, migrationRate * dt)
      }
      if (stop && stop === destination(m) && b.g < 1) {
        const points = Math.min(100 * (1 - b.g), bonus(m))
        this.grow(a, points / 100)
        m.visited++
        this.emit({ type: 'migration', stop: stop.name, points: r1(points) }, a.id)
      }
    }
    const full = hpOf(a.kind, b.g),
      l = lengthOf(a.kind, b.g)
    let drain = a.food <= 0 && !a.bot ? full * 0.014 : 0,
      cause = 'starved'
    if (a.kind === 'human' && a.dive && !a.bot) {
      a.dive.air = clamp(a.dive.air + dt * (b.y >= 0 ? 15 : -1), 0, tank)
      if (!a.dive.air) {
        drain += full * 0.09
        cause = 'drowned'
      }
    }
    if (a.bleed > 0) {
      a.bleed -= dt * (b.rest ? 4 : 1)
      drain += full * 0.007
      cause = 'bled out'
      if (this.time - a.dropped > 0.6) {
        a.dropped = this.time
        this.blood.push({ n: a.n, x: b.x, y: b.y, z: b.z, t: this.time })
        if (this.blood.length > 700) this.blood.shift()
      }
    }
    if (a.poison > 0) {
      a.poison -= dt
      drain += full * 0.022
      cause = 'poisoned'
    }
    // Whales, orcas and dolphins blow when their back breaks the surface.
    if (breathes(a.kind) && !b.air && b.y > -radiusOf(a.kind, b.g) * 0.85 && this.time - a.blew > (a.kind === 'dolphin' ? 4 : 6.5)) {
      a.blew = this.time + this.range(0, 1.5)
      // The blowhole sits on top of the head, a third of the body ahead of the middle.
      const size = lengthOf(a.kind, b.g),
        ahead = size * 0.3
      this.emit({
        type: 'blow',
        n: a.n,
        x: r1(b.x - Math.sin(b.yaw) * ahead),
        y: 0,
        z: r1(b.z - Math.cos(b.yaw) * ahead),
        size: r1(size),
      })
    }
    if (drain) {
      a.hp -= drain * dt
      if (a.hp <= 0)
        return this.kill(
          a,
          this.byId.get(a.killer) && this.time - a.hurtAt < 20 ? this.byId.get(a.killer) : undefined,
          cause,
        )
    }
    if (!drain || (b.rest && a.bleed > 0)) {
      const calm = this.time - a.hurtAt
      if (b.rest && calm > 2) a.hp += full * 0.085 * dt
      else if (a.food > 30 && calm > 6) a.hp += full * 0.006 * dt
      a.hp = Math.min(full, a.hp)
    }
    // Sprinting octopuses leave ink.
    if (
      a.kind === 'octopus' &&
      b.held & bits.run &&
      Math.hypot(b.vx, b.vy, b.vz) > 5 &&
      this.time - a.inked > 0.8
    ) {
      a.inked = this.time
      this.inks.push({ id: this.count++, x: b.x, y: b.y, z: b.z, r: 1.6 + l * 1.1, t: this.time })
      if (this.inks.length > 40) this.inks.shift()
    }
    // The sanctuary is a nursery. The current carries grown wild animals out of it.
    if (a.bot && b.g >= rules.closed && a.kind !== 'human') {
      const dx = b.x - safe.x,
        dz = b.z - safe.z,
        d = Math.hypot(dx, dz) || 1
      if (d < safe.r + 4) {
        const push = 9 + (safe.r - d) * 0.4
        b.x += (dx / d) * Math.min(40, push) * dt
        b.z += (dz / d) * Math.min(40, push) * dt
      }
    }
  }
  tick(dt: number) {
    this.time += dt
    this.frame++
    if (this.over !== undefined) return
    if (this.limit && this.time > this.limit) {
      this.over = this.time
      return
    }
    this.grid.clear()
    for (const a of this.animals)
      if (this.live(a)) {
        const k = Math.floor(a.b.x / 40) * 1000 + Math.floor(a.b.z / 40)
        const list = this.grid.get(k)
        if (list) list.push(a)
        else this.grid.set(k, [a])
      }
    if (this.frame % 20 === 0) this.stale = true
    const players = this.animals.filter((a) => !a.bot)
    this.flocks.tick(dt)
    for (const a of [...this.animals]) {
      if (a.bot) {
        if (!this.live(a)) {
          if (this.time - a.diedAt < (a.kind === 'whale' || a.kind === 'whaleShark' ? 60 : 14)) continue
          if (a.kind === 'human') continue // their boat brings a replacement
          const m = a.mind!
          this.remove(a)
          this.wild(a.kind, m.zone, m.lo, m.hi, 110, m.slot)
          continue
        }
        // Distant animals take longer steps.
        const far = players.every((p) => Math.abs(p.b.x - a.b.x) > 150 || Math.abs(p.b.z - a.b.z) > 150),
          every = far ? 6 : 2
        if ((this.frame + a.n) % every) continue
        const long = dt * every
        if (a.riding === undefined)
          this.drive(a, a.kind === 'human' ? this.people.think(a) : think(this, a), long)
        if (this.live(a)) this.body(a, long)
        continue
      }
      if (!this.live(a)) continue
      a.credit = Math.min(a.credit + 1, 12)
      let steps = a.queue.length > 4 ? 2 : 1
      while (steps-- && a.credit >= 1 && a.queue.length && this.live(a)) {
        const i = a.queue.shift()!
        a.credit--
        a.ack = i.seq
        a.last = i
        this.drive(a, i, dt)
      }
      if (this.live(a)) this.body(a, dt)
    }
    // Pin duration is server time, independent of packet rate or lost focus.
    for (const a of this.animals) if (a.grip) this.hold(a, dt)
    this.fleet.tick(dt)
    this.people.tick(dt)
    this.shoal(dt)
    if (this.frame % 6 === 0) this.decay(dt * 6)
    if (this.frame % 30 === 0) {
      this.blood = this.blood.filter((d) => this.time - d.t < 40)
      this.inks = this.inks.filter((q) => this.time - q.t < 9)
      for (const m of this.food) if (m.ttl !== Infinity && m.ttl < this.time) m.up = Infinity
      for (const m of this.food)
        if (m.up !== Infinity && m.up <= this.time && m.y < floor(m.x, m.z)) m.y = floor(m.x, m.z) + 0.3
    }
    // Loose meat sinks slowly.
    if (this.frame % 6 === 0)
      for (const m of this.food)
        if (m.ttl !== Infinity && m.up <= this.time)
          m.y = Math.max(m.y - 0.55 * dt * 6, floor(m.x, m.z) + 0.25)
    for (const q of this.inks)
      for (const a of this.near(q, q.r)) if (a.kind !== 'octopus') a.blind = Math.max(a.blind, 1.6)
  }
  private shoal(dt: number) {
    for (const q of this.schools) {
      if ((this.frame + q.id) % 3) continue
      const t = dt * 3
      q.panic = Math.max(0, q.panic - t * 0.3)
      const threat =
        q.food === 'krill'
          ? undefined
          : this.near(q, 6 + q.size).find(
              (a) =>
                species[a.kind].eats.includes(q.food) &&
                a.b.lock === Lock.free &&
                !a.b.camo &&
                !isSchoolFish(a.kind) &&
                // A sated or silent swimmer passes through without a stir.
                !(a.b.hush && dist(a.b, q) > 3) &&
                !(a.bot && a.food > rules.sated),
            )
      if (threat) {
        q.panic = Math.min(1, q.panic + t * 0.9)
        const dx = q.x - threat.b.x,
          dz = q.z - threat.b.z,
          d = Math.hypot(dx, dz) || 1
        q.goal = { x: q.x + (dx / d) * 30, y: q.y, z: q.z + (dz / d) * 30 }
      } else if (q.lead) {
        // Part of a greater shoal: stay pressed against its first school.
        const o = this.schools[q.lead - 1],
          turn = q.id * 2.4 + this.time * 0.05
        q.goal = { x: o.x + Math.cos(turn) * 5.2, y: o.y + Math.sin(q.id * 1.7) * 2.4, z: o.z + Math.sin(turn) * 5.2 }
      }
      const g = q.goal,
        d = Math.hypot(g.x - q.x, g.y - q.y, g.z - q.z)
      if (d < 3 && !q.lead) {
        const nursery = q.home ?? nurseryShoals[q.id - 1]
        const far = nursery
          ? { x: nursery.x + this.range(-4, 4), z: nursery.z + this.range(-4, 4) }
          : this.water(q.zone, 6)
        const l = Math.hypot(far.x - q.x, far.z - q.z) || 1,
          go = Math.min(90, l)
        const x = q.x + ((far.x - q.x) / l) * go,
          z = q.z + ((far.z - q.z) / l) * go
        const deep = -floor(x, z)
        q.goal = {
          x,
          z,
          y:
            nursery?.y ??
            -clamp(
              q.food === 'squid' ? this.range(18, 40) : this.range(2.5, 22),
              1.5,
              Math.max(1.6, deep - 1.6),
            ),
        }
      } else {
        // Stragglers hurry back to the great shoal.
        const v = Math.min(d, (q.food === 'krill' ? 0.6 : 1.7 + q.panic * 4.4) * (q.lead ? clamp(d * 0.35, 0.9, 2.2) : 1) * t),
          l = Math.max(d, 0.01)
        q.x = clamp(q.x + ((g.x - q.x) / l) * v, -edge, edge)
        q.y += ((g.y - q.y) / l) * v
        q.z = clamp(q.z + ((g.z - q.z) / l) * v, -edge, edge)
        const f = floor(q.x, q.z)
        if (q.y < f + 1.2) q.y = Math.min(-0.8, f + 1.2)
        if (f > -2.4 && !q.lead) q.goal = this.water(q.zone, 6)
      }
      if (q.mask && this.time > q.regrow) {
        // Depleted krill recover one member at a time, even after a total harvest.
        if (q.food !== 'krill' && depleted(q)) {
          const lead = q.lead && this.schools[q.lead - 1]
          Object.assign(q, nurseryShoals[q.id - 1] ?? (lead ? { x: lead.x, y: lead.y, z: lead.z } : this.water(q.zone, 8)), { mask: 0 })
          q.goal = { x: q.x, y: q.y, z: q.z }
        } else q.mask &= q.mask - 1
        q.regrow = this.time + (q.food === 'krill' ? 5 : 11)
      }
    }
  }

  // ---- What each browser sees ----
  flags(a: Animal) {
    const b = a.b
    return (
      (b.camo ? 1 : 0) |
      (b.tuck ? 2 : 0) |
      (b.rest ? 4 : 0) |
      (b.land ? 8 : 0) |
      (a.bleed > 0 ? 16 : 0) |
      (b.dash > 0 ? 32 : 0) |
      (a.gulp > 0 || (b.held & bits.bite && filterFeeder(a.kind)) ? 64 : 0) |
      (a.poison > 0 ? 128 : 0) |
      (b.held & bits.run ? 256 : 0) |
      (b.air ? 512 : 0) |
      (a.grace > 0 ? 1024 : 0) |
      (b.lock << 11) |
      (b.hush ? 16384 : 0)
    )
  }
  pub(a: Animal) {
    const b = a.b
    return {
      id: a.id,
      n: a.n,
      name: a.bot ? '' : a.name,
      k: b.k,
      armed: a.kind === 'human' ? !b.camera : undefined,
      coat: a.coat,
      x: r2(b.x),
      y: r2(b.y),
      z: r2(b.z),
      yaw: r2(b.yaw),
      pitch: r2(b.pitch),
      g: Math.round(b.g * 1000) / 1000,
      hp: Math.round((a.hp / hpOf(a.kind, b.g)) * 100),
      f: this.flags(a),
      v: r1(Math.hypot(b.vx, b.vy, b.vz)),
      h: a.grip ? (this.byId.get(a.grip)?.n ?? 0) : 0,
    }
  }
  view(id: string) {
    const a = this.byId.get(id)
    if (!a) return { t: r2(this.time), me: null }
    const at = a.b,
      out = a.b.lock === Lock.dead && !a.diedAt,
      range = (species[a.kind].flies && at.y > 2) || at.g >= rules.prime ? 135 : 95
    const seen = (q: V, r: number) => Math.abs(q.x - at.x) < r && Math.abs(q.z - at.z) < r
    const scent: [number, number, number, number, number][] = []
    if (a.kind === 'shark' && this.live(a))
      for (let i = this.blood.length - 1; i >= 0 && scent.length < 70; i--) {
        const d = this.blood[i]
        if (seen(d, 320) && d.n !== a.n) scent.push([d.n, r1(d.x), r1(d.y), r1(d.z), r1(this.time - d.t)])
      }
    const mine = this.live(a)
      ? {
          body: Object.fromEntries(
            Object.entries(a.b).map(([k, v]) => [k, typeof v === 'number' ? Math.round(v * 1e4) / 1e4 : v]),
          ) as unknown as Body,
          hp: r1(a.hp),
          max: hpOf(a.kind, a.b.g),
          food: r1(a.food),
          migration: { ...a.migration, stops: [...a.migration.stops] },
          meals: a.meals,
          offDiet: a.offDiet,
          prime: a.prime,
          mega: !!a.mega,
          coat: a.coat,
          dive:
            a.kind === 'human' && a.dive
              ? { air: r1(a.dive.air), record: [...a.dive.record] }
              : undefined,
          mouth: a.kind === 'human' ? null : this.hint(a),
          bleed: r1(Math.max(0, a.bleed)),
          poison: r1(Math.max(0, a.poison)),
          blind: r1(a.blind),
          grace: r1(a.grace),
          wait: r2(a.wait),
          waitFull: r2(a.waitFull),
          struggle: r2(a.holder ? a.struggle / 20 : a.net ? a.struggle / rules.thrash : 0),
          holder: a.holder ? (this.byId.get(a.holder)?.kind ?? '') : '',
          grip: a.grip ? (this.byId.get(a.grip)?.kind ?? '') : '',
          pinLeft: a.grip ? r1(Math.max(0, rules.pinTime - a.gripT)) : 0,
          haul: a.net ? r1(this.fleet.left(a.net)) : 0,
          hunted: a.hunted > this.time ? 1 : 0,
          den: a.den,
          age: Math.round(this.time - a.born),
        }
      : null
    return {
      t: Math.round(this.time * 1000) / 1000,
      left: this.limit ? Math.max(0, Math.ceil(this.limit - this.time)) : -1,
      over: this.over !== undefined,
      me: mine,
      saved: a.saved,
      n: a.n,
      ack: a.ack,
      grave:
        a.diedAt && !mine
          ? {
              cause: a.cause,
              by: a.killer,
              kind: a.kind,
              g: r2(a.b.g),
              wait: r1(Math.max(0, 1.5 - (this.time - a.diedAt))),
            }
          : null,
      a: out
        ? []
        : this.animals
            .filter(
              (q) =>
                q !== a &&
                this.live(q) &&
                seen(q.b, range + Math.min(40, lengthOf(q.kind, q.b.g) * 1.5)) &&
                q.b.lock !== Lock.hidden &&
                !(q.b.camo && dist(q.b, at) > 14),
            )
            .sort((u, v) => rank(u) - rank(v) || dist(u.b, at) - dist(v.b, at))
            .slice(0, 60)
            .map((q) => this.pub(q)),
      food: out
        ? []
        : this.food
            .filter((q) => q.up <= this.time && seen(q, 80))
            .slice(0, 130)
            .map((q) => [q.id, foods.indexOf(q.food), r1(q.x), r1(q.y), r1(q.z)]),
      schools: out
        ? []
        : this.schools
            .filter((q) => seen(q, 100))
            .map((q) => [
              q.id,
              foods.indexOf(q.food),
              r2(q.x),
              r2(q.y),
              r2(q.z),
              q.n,
              q.mask,
              r2(q.panic),
              q.size,
            ]),
      dead: out
        ? []
        : this.carcasses
            .filter((c) => seen(c, 110))
            .slice(0, 24)
            .map((c) => [
              c.id,
              kinds.indexOf(c.kind),
              c.coat,
              r2(c.g),
              r1(c.x),
              r1(c.y),
              r1(c.z),
              r2(c.yaw),
              c.belly ? 1 : 0,
              r2(c.flesh / c.full),
              c.bones ? 1 : 0,
            ]),
      ink: this.inks
        .filter((q) => seen(q, 80))
        .map((q) => [q.id, r1(q.x), r1(q.y), r1(q.z), r1(q.r), r1(this.time - q.t)]),
      scent,
      sea: { ...this.fleet.view(at), craft: this.people.view(at) },
      pack: this.animals
        .filter((q) => !q.bot && q !== a && this.live(q) && !q.b.hush)
        .map((q) => ({
          id: q.id,
          n: q.n,
          name: q.name,
          k: q.b.k,
          x: Math.round(q.b.x),
          z: Math.round(q.b.z),
          kin: q.kind === a.kind,
        })),
      board: this.animals
        .filter((q) => !q.bot)
        .map((q) => ({
          id: q.id,
          name: q.name,
          kind: q.kind,
          up: this.live(q),
          g: r2(this.live(q) ? q.b.g : 0),
          peak: r2(q.peak),
          recorded: q.dive?.record.length,
          kills: q.kills,
          ate: q.ate,
          points: this.points(q),
          longest: Math.round(this.life(q)),
          escapes: q.escapes,
        })),
      notes: this.notes,
    }
  }
  life(a: Animal) {
    return Math.max(a.longest, this.live(a) ? this.time - a.born : 0)
  }
  points(a: Animal) {
    const research = (a.dive?.record.length ?? 0) * 100
    return Math.round(a.peak * 1000 + research + a.kills * 40 + a.ate * 2 + this.life(a) / 6 + a.escapes * 25)
  }
  scores(): Score[] {
    return this.animals
      .filter((a) => !a.bot)
      .map((a) => ({
        id: a.id,
        points: this.points(a),
        detail:
          a.kind === 'human'
            ? `Investigator · ${a.dive?.record.length ?? 0} species photographed`
            : `${species[a.kind].name} · grew to ${Math.round(a.peak * 100)}% · ${a.kills} kills`,
      }))
  }
  // Used by hunters: cover hides small animals, schools hide fish.
  concealed(t: Animal, from: V) {
    if (t.b.camo || t.b.lock === Lock.hidden) return true
    if (t.b.hush && dist(t.b, from) > 7 + lengthOf(t.kind, t.b.g) * 0.5) return true
    if (
      isSchoolFish(t.kind) &&
      [...this.shoalsNear(t.b, 8)].some((q) => q.food === 'sardine' && !depleted(q) && dist(q, t.b) < q.size * 2 + 0.5)
    )
      return dist(t.b, from) > 4
    if (t.kind === 'ray' && t.b.rest && t.b.y < floor(t.b.x, t.b.z) + 1) return true
    return (
      lengthOf(t.kind, t.b.g) < 1.5 &&
      dist(t.b, from) > 9 &&
      t.b.y < floor(t.b.x, t.b.z) + 5 &&
      inBed(t.b.x, t.b.z)
    )
  }
}
export type View = ReturnType<Sim['view']>
