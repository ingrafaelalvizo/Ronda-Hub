// Server simulation: animals, food, bites, blood, nets and scores.
import type { GameOptions, Score } from '../../packages/game-sdk'
import { creatureSchema, type CreatureSave } from './save'
import { clamp, rng, type Packet } from '../common/net'
import {
  attackOf,
  biteOf,
  biteWait,
  filterFeeder,
  isSchoolFish,
  staminaOf,
  foodInfo,
  foodCapacity,
  foods,
  hpOf,
  isKind,
  isZone,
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
import { blankMind, colony, nurseryShoals, provoke, sealBeaches, think, type Mind } from './wild'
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
export type Ink = V & { id: number; r: number; t: number }
export type Drop = V & { n: number; t: number }
type LiveSchool = School & { zone: Zone; goal: V; regrow: number; home?: V }
type Note = { id: number; text: string; tone: string }
type Target = { d: number; animal?: Animal; food?: Food; origin?: Kind; go: () => void }
export type Emit = (e: Record<string, unknown>, to?: string) => void

const reefs = beds.filter((b) => b.kind === 'coral' && zoneAt(b.x, b.z) === 'tropics')
const basins = migrationZones.filter((q) => zoneAt(q.x, q.z) === 'open' && floor(q.x, q.z) < -60)
const wildness = { calm: 0.5, normal: 1, wild: 1.6 } as const
const homes: [Kind, Zone, number, number, number][] = [
  // species, zone, count, growth from, growth to
  ['penguin', 'antarctica', colony.length, 0.3, 1],
  ['seal', 'antarctica', 5, 0.35, 0.95],
  ['orca', 'antarctica', 3, 0.6, 0.95],
  ['fish', 'antarctica', 30, 0.15, 0.8],
  ['tuna', 'antarctica', 10, 0.3, 1],
  ['monkSeal', 'tropics', sealBeaches.length, 0.55, 1],
  ['shark', 'tropics', 2, 0.44, 0.9],
  ['fish', 'tropics', 38, 0.12, 1],
  ['tang', 'tropics', 38, 0.22, 1],
  ['lionfish', 'tropics', 13, 0.3, 1],
  ['tuna', 'tropics', 14, 0.25, 1],
  ['turtle', 'tropics', 9, 0.15, 1],
  ['crab', 'tropics', 24, 0.15, 1],
  ['octopus', 'tropics', 15, 0.3, 1],
  ['ray', 'tropics', 7, 0.3, 1],
  ['gull', 'tropics', 5, 0.4, 0.9],
  ['shark', 'open', 15, 0.4, 0.95],
  ['ray', 'open', 18, 0.4, 1],
  ['octopus', 'open', 16, 0.4, 1],
  ['crab', 'open', 30, 0.4, 1],
  ['dolphin', 'open', 15, 0.62, 1],
  ['whale', 'open', 9, 0.6, 1],
  ['whaleShark', 'open', 8, 0.5, 1],
  ['orca', 'open', 6, 0.5, 0.9],
  ['fish', 'open', 64, 0.2, 1],
  ['tuna', 'open', 56, 0.3, 1],
  ['shark', 'fishing', 2, 0.3, 0.8],
  ['ray', 'fishing', 3, 0.3, 1],
  ['gull', 'fishing', 4, 0.5, 1],
  ['crab', 'fishing', 4, 0.3, 1],
  ['fish', 'fishing', 22, 0.2, 1],
  ['tuna', 'fishing', 24, 0.2, 1],
  ['lionfish', 'fishing', 8, 0.3, 1],
  ['turtle', 'fishing', 2, 0.4, 1],
  ['fish', 'sanctuary', 17, 0.1, 0.4],
  ['tang', 'sanctuary', 17, 0.1, 0.4],
  ['turtle', 'sanctuary', 3, 0.1, 0.4],
  ['ray', 'sanctuary', 2, 0.1, 0.4],
]
const supply: [Zone, Food, number, number][] = [
  ['tropics', 'algae', 13, 4],
  ['tropics', 'polyp', 16, 4],
  ['tropics', 'shrimp', 10, 4],
  ['tropics', 'urchin', 9, 3],
  ['tropics', 'grass', 20, 5],
  ['fishing', 'grass', 18, 5],
  ['fishing', 'algae', 10, 4],
  ['fishing', 'shrimp', 16, 5],
  ['fishing', 'urchin', 9, 4],
  ['fishing', 'meat', 10, 3],
  ['sanctuary', 'algae', 7, 4],
  ['sanctuary', 'grass', 9, 4],
  ['sanctuary', 'shrimp', 8, 4],
  ['sanctuary', 'polyp', 6, 3],
  ['sanctuary', 'urchin', 4, 2],
  ['antarctica', 'algae', 12, 3],
  ['antarctica', 'shrimp', 9, 3],
  ['antarctica', 'urchin', 6, 2],
  ['open', 'algae', 16, 3],
  ['open', 'shrimp', 15, 3],
  ['open', 'meat', 6, 2],
  ['open', 'urchin', 22, 3],
]
const shoals: [Zone, Food, number][] = [
  ['antarctica', 'sardine', 36],
  ['antarctica', 'krill', 9],
  ['antarctica', 'squid', 4],
  ['open', 'sardine', 108],
  ['open', 'krill', 42],
  ['open', 'squid', 8],
  ['fishing', 'sardine', 44],
  ['fishing', 'squid', 3],
  ['tropics', 'sardine', 64],
  ['sanctuary', 'sardine', 14],
]
export const schoolSize = { krill: 28, sardine: 24, squid: 5 } as Partial<Record<Food, number>>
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
    for (const [zone, food, n] of shoals)
      for (let i = 0; i < n; i++) {
        const at = this.water(zone, food === 'krill' ? 8 : 6),
          size = food === 'krill' ? 3.6 : food === 'squid' ? 1.5 : 1.7
        this.schools.push({
          id: this.schools.length + 1,
          food,
          ...at,
          n: schoolSize[food]!,
          mask: 0,
          panic: 0,
          size,
          zone,
          goal: at,
          regrow: 0,
        })
      }
    // One resident school circles the reef just off the research boat.
    const shoal = this.schools.find((q) => q.zone === 'tropics' && q.food === 'sardine')
    if (shoal) Object.assign(shoal, surveyShoal, { goal: surveyShoal, home: surveyShoal })
    const level = wildness[options.life as keyof typeof wildness] ?? 1
    for (const [kind, zone, n, lo, hi] of homes) {
      const count = species[kind].hunter ? Math.max(1, Math.round(n * level)) : n
      const total = kind === 'orca' && count % 3 === 1 ? count - 1 : count
      for (let i = 0; i < total; i++) this.wild(kind, zone, lo, hi, 0, i)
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
    const deep = zone === 'open' && (kind === 'shark' ? slot >= 3 : ['ray', 'octopus', 'crab'].includes(kind))
    const reef =
      zone === 'tropics' && (kind === 'octopus' || kind === 'crab' || (isSchoolFish(kind) && slot % 3 !== 0))
    if (!deep && !reef) return
    for (let i = 0; i < 24; i++) {
      // Most deep wildlife lives near the feeding grounds. Leave a few roamers between them.
      const at = deep
        ? slot % 3 && basins.length
          ? basins[(slot + i) % basins.length]
          : spot(zone, (y) => y < -70, this.random)
        : reefs[Math.floor(this.random() * reefs.length)]
      const spread = deep ? 48 : 4,
        x = at.x + this.range(-spread, spread),
        z = at.z + this.range(-spread, spread),
        bed = floor(x, z)
      if (Math.max(Math.abs(x), Math.abs(z)) > edge || zoneAt(x, z) !== zone || bed > (deep ? -68 : -3.5))
        continue
      const height =
        kind === 'crab' ? 0.35 : kind === 'shark' ? this.range(6, 17) : this.range(1, deep ? 5 : 2.8)
      if (
        kind === 'octopus' &&
        this.animals.some((q) => q.kind === kind && Math.hypot(q.b.x - x, q.b.z - z) < 18)
      )
        continue
      return { x, y: bed + height, z }
    }
  }
  wild(kind: Kind, zone: Zone, lo: number, hi: number, away = 0, slot = 0) {
    let home = this.habitat(kind, zone, slot),
      at = home ?? this.water(zone, 6)
    // Return somewhere no player is looking.
    for (let k = 0; k < 8 && this.animals.some((a) => !a.bot && dist(a.b, at) < away); k++) {
      home = this.habitat(kind, zone, slot)
      at = home ?? this.water(zone, 6)
    }
    // One youngster per family, included in the existing three-orca pod cap.
    const calf = slot % 3 === 2 && (kind === 'whale' || kind === 'orca' || kind === 'dolphin')
    if (calf || kind === 'orca') {
      const mate = calf
        ? this.animals.find(
            (q) => q.kind === kind && q.mind?.zone === zone && q.mind.slot === slot - 2 && this.live(q),
          )
        : this.pod(zone, slot)[0]
      if (mate && this.animals.every((a) => a.bot || dist(a.b, mate.b) > away)) {
        const x = mate.b.x + (slot % 3 === 1 ? -8 : kind === 'dolphin' ? 3 : 8),
          z = mate.b.z + 6
        if (floor(x, z) < -7) at = { x, y: Math.max(mate.b.y, floor(x, z) + 2), z }
      }
    } else if (kind === 'monkSeal') {
      const beach = sealBeaches[slot % sealBeaches.length]
      at = (this.time + slot * 13) % 66 < 28 ? beach.home : beach.sea
    } else if (kind === 'penguin') at = colony[slot]
    else if (species[kind].flies) at.y = this.range(8, 20)
    else if (species[kind].crawls) at.y = floor(at.x, at.z) + 0.4
    if (calf) {
      lo = 0.18
      hi = 0.32
    }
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
    else if (this.random() < 0.27) a.coat = Math.floor(this.random() * coatCount)
    a.food = this.range(35, 90)
    a.grace = 0
    a.mind = { ...blankMind(zone, at), home, lo, hi, slot, parentSlot: calf ? slot - 2 : undefined }
    a.last = { yaw: a.b.yaw, pitch: 0, bits: 0 }
    this.animals.push(a)
    this.byId.set(a.id, a)
    return a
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
  // Group by home water and a stable berth, including after a respawn.
  pod(zone: Zone, slot: number) {
    return this.animals.filter(
      (q) =>
        q.kind === 'orca' &&
        this.live(q) &&
        q.mind?.zone === zone &&
        Math.floor(q.mind.slot / 3) === Math.floor(slot / 3),
    )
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
  // A nursery for each species, close to food and away from trouble.
  cradle(kind: Kind, zone: Zone): V {
    const beach = (x: number, z: number, r: number) => {
      const a = this.random() * 6.28
      let d = r * 0.86
      while (floor(x + Math.cos(a) * d, z + Math.sin(a) * d) > 0.5) d += 0.7
      return { x: x + Math.cos(a) * d, z: z + Math.sin(a) * d }
    }
    if (kind === 'monkSeal') return sealBeaches[Math.floor(this.random() * sealBeaches.length)].home
    if (kind === 'turtle' || kind === 'gull') {
      const i = isles[kind === 'gull' ? 1 : Math.floor(this.random() * 3)],
        p = beach(i.x, i.z, i.r)
      return { ...p, y: floor(p.x, p.z) + 0.5 }
    }
    if (kind === 'penguin') {
      const home = colony[Math.floor(this.random() * colony.length)]
      return { x: home.x, y: floor(home.x, home.z - 7) + 0.15, z: home.z - 7 }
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
        (y) => (zone === 'antarctica' ? y < -9 && y > -45 : y < -1.6 && y > -7),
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
    a.prime = false
    a.meals = a.offDiet = 0
    if (saved) {
      a.coat = saved.coat
      a.prime = saved.prime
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
      const s = species[p.key]
      if (!isZone(p.id) || !s.spawns.includes(p.id)) return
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
        list.push({ d: dist(q, a.b), food: q.food, x: q.x, y: q.y, z: q.z, key: 1e6 + q.id })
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
  live(a: Animal | undefined): a is Animal & { living: true } {
    return !!a && a.b.lock !== Lock.dead
  }
  sheltered(a: Animal) {
    return Math.hypot(a.b.x - safe.x, a.b.z - safe.z) < safe.r
  }
  // Territorial seals fight their own species. Grazers never attack, even
  // when a swimmer is between the grazer and a morsel it is trying to eat.
  fair(a: Animal, t: Animal) {
    if (t.riding !== undefined || (t.kind === 'human' && aboard(t.b))) return false
    if (a === t || !this.live(t) || t.grace > 0 || t.b.lock === Lock.hidden) return false
    const provoked = a.mind?.foe === t.id && a.mind.rage > this.time
    if (!provoked && a.kind === t.kind && (a.kind === 'human' || (a.bot && a.kind !== 'seal' && a.coat !== paleSpots)))
      return false
    if (a.mind?.parentSlot !== undefined) return false
    if (a.bot && !provoked && (!species[a.kind].hunts.length || (a.kind !== 'seal' && !this.hunts(a, t)))) return false
    if (this.sheltered(a) || this.sheltered(t)) return false
    if (!a.bot && !t.bot && this.options.pvp === 'off') return false
    return !(t.kind === 'dolphin' && t.b.dash > 0)
  }
  hunts(a: Animal, t: Animal) {
    if (a.kind === t.kind) return a.kind !== 'human' && (!a.bot || a.coat === paleSpots)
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
    t.b.camo = false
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
    if (!eaten && cause !== 'net' && cause !== 'gave up') {
      const n = clamp(Math.round(1 + mass * 1.1), 1, 12)
      for (let i = 0; i < n; i++)
        this.drop(
          'meat',
          { x: t.b.x + this.range(-1, 1) * mass * 0.5, y: t.b.y, z: t.b.z + this.range(-1, 1) * mass * 0.5 },
          90,
          t.kind,
        )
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
  drop(food: Food, at: V, ttl: number, origin?: Kind) {
    // Reuse finished temporary morsels so the list stays bounded.
    let m = this.food.find((q) => q.ttl !== Infinity && q.up === Infinity)
    if (!m) {
      if (this.food.length > 1400) return
      m = { id: this.food.length, food, x: 0, y: 0, z: 0, up: 0, patch: -1, ttl: 0 }
      this.food.push(m)
    }
    Object.assign(m, { food, origin, x: at.x, y: Math.min(at.y, -0.2), z: at.z, up: 0, ttl: this.time + ttl })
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
    for (const mark of [0.25, 0.5, 0.75, 1, rules.prime])
      if (before < mark && a.b.g >= mark) {
        this.emit({ type: 'stage', mark }, a.id)
        if (mark === rules.prime) this.say(`${a.name} reached Prime`, 'good')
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
    const tear = !whale && this.fleet.nets.find((n) => this.fleet.gap(n, m) < reach + 1.2)
    if (tear) offer({ d: reach * 0.9, go: () => this.fleet.cut(tear, a, 8) })
    for (const q of this.food) {
      if (q.up > this.time || Math.abs(q.x - m.x) > reach + 1 || Math.abs(q.z - m.z) > reach + 1) continue
      const d = dist(q, m)
      if (q.origin === a.kind && (a.kind === 'human' || (a.bot && a.coat !== paleSpots))) continue
      if (d < reach + 0.35) offer({ d, food: q.food, origin: q.origin, go: () => this.eat(a, q) })
    }
    for (const q of this.schools) {
      if (Math.abs(q.x - m.x) > 20 || Math.abs(q.z - m.z) > 20) continue
      for (let i = 0; i < q.n; i++) {
        if (!alive(q, i)) continue
        const d = dist(member(q, i, this.time), m)
        if (d < reach + (whale ? 0 : 0.5)) offer({ d, food: q.food, go: () => this.pluck(a, q, i) })
      }
    }
    return best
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
    this.hurt(t, biteOf(a.kind, a.b.g) * mult, a, 'bitten', bleed)
    // Fresh kills feed hunters at once. The rest of the body drifts as meat.
    if (!this.live(t) && species[a.kind].eats.includes('meat')) this.feed(a, 'meat', 1.6, false, t.kind)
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
    } else if (['shark', 'seal', 'orca', 'crab', 'gull'].includes(a.kind))
      a.ram = { hit: new Set(), mult: a.kind === 'shark' ? 1.9 : a.kind === 'seal' ? 1.35 : 0.7 }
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
      if (a.kind === 'orca' || a.kind === 'crab') {
        if (this.gulps(a, t)) this.swallow(a, t)
        else if (!this.seize(a, t)) this.maul(a, t, 0.6, 1)
        a.ram = undefined
        return
      }
      if (a.kind === 'gull') {
        if (lengthOf(t.kind, t.b.g) < l * 0.95 && this.hunts(a, t) && t.b.y > -2.6) {
          this.seize(a, t)
          a.ram = undefined
          return
        }
        continue
      }
      this.maul(a, t, a.ram.mult, a.kind === 'seal' ? 12 : 8)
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
      a.kind === 'gull' ? a.b.y - 0.35 - lengthOf(t.kind, t.b.g) * 0.2 : m.y,
    )
    t.b.yaw = a.b.yaw + 1.4
    // Four pulses total less than one ordinary bite, with no bleed.
    // Filter-feeding whales immobilize prey with their body weight.
    if (Math.floor(a.gripT / 0.55) !== Math.floor(last / 0.55)) {
      const damage = filterFeeder(a.kind) ? 8 * a.b.g : biteOf(a.kind, a.b.g) * 0.19
      this.hurt(t, damage, a, 'pinned')
    }
    if ((t.b.lock as number) === Lock.dead) {
      if (this.hunts(a, t)) this.feed(a, 'meat', 2, true, t.kind)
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
    const cold = a.kind === 'gull' && zoneAt(b.x, b.z) === 'antarctica'
    b.slow =
      (a.hp < hpOf(a.kind, b.g) * 0.3 ? 0.82 : 1) *
      (a.daze > 0 ? 0.3 : 1) *
      (a.holder ? 0.55 : 1) *
      (a.grip ? 0.8 : 1) *
      (cold ? 0.8 : 1)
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
    step(b, i, dt)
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
    if (a.prime && b.g < rules.prime) this.advance(a, (dt * (rules.prime - 1)) / rules.primeTime, rules.prime)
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
    const zone = a.bot && this.frame % 30 ? undefined : zoneAt(b.x, b.z)
    if (!a.bot && a.kind === 'penguin' && zone === 'tropics') {
      drain += full * 0.022
      cause = 'overheated in the tropics'
    }
    if (!a.bot && a.kind === 'gull' && zone === 'antarctica') {
      drain += full * 0.03
      cause = 'froze over Antarctica'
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
    // The sanctuary is a nursery. Grown animals are carried out by the current.
    if (b.g >= rules.closed && a.kind !== 'human') {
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
    const players = this.animals.filter((a) => !a.bot)
    for (const a of [...this.animals]) {
      if (a.bot) {
        if (!this.live(a)) {
          if (this.time - a.diedAt < 14) continue
          if (a.kind === 'human') continue // their boat brings a replacement
          const m = a.mind!
          this.animals = this.animals.filter((q) => q !== a)
          this.byId.delete(a.id)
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
                !isSchoolFish(a.kind),
            )
      if (threat) {
        q.panic = Math.min(1, q.panic + t * 0.9)
        const dx = q.x - threat.b.x,
          dz = q.z - threat.b.z,
          d = Math.hypot(dx, dz) || 1
        q.goal = { x: q.x + (dx / d) * 30, y: q.y, z: q.z + (dz / d) * 30 }
      }
      const g = q.goal,
        d = Math.hypot(g.x - q.x, g.y - q.y, g.z - q.z)
      if (d < 3) {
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
        const v = (q.food === 'krill' ? 0.6 : 1.7 + q.panic * 4.4) * t
        q.x = clamp(q.x + ((g.x - q.x) / d) * v, -edge, edge)
        q.y += ((g.y - q.y) / d) * v
        q.z = clamp(q.z + ((g.z - q.z) / d) * v, -edge, edge)
        const f = floor(q.x, q.z)
        if (q.y < f + 1.2) q.y = Math.min(-0.8, f + 1.2)
        if (f > -2.4) q.goal = this.water(q.zone, 6)
      }
      if (q.mask && this.time > q.regrow) {
        // Depleted krill recover one member at a time, even after a total harvest.
        if (q.food !== 'krill' && depleted(q)) {
          Object.assign(q, nurseryShoals[q.id - 1] ?? this.water(q.zone, 8), { mask: 0 })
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
      (b.lock << 11)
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
      range = (a.kind === 'gull' && at.y > 2) || at.g >= rules.prime ? 135 : 95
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
                seen(q.b, range) &&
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
      ink: this.inks
        .filter((q) => seen(q, 80))
        .map((q) => [q.id, r1(q.x), r1(q.y), r1(q.z), r1(q.r), r1(this.time - q.t)]),
      scent,
      sea: { ...this.fleet.view(at), craft: this.people.view(at) },
      pack: this.animals
        .filter((q) => !q.bot && q !== a && this.live(q))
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
    if (
      isSchoolFish(t.kind) &&
      this.schools.some((q) => q.food === 'sardine' && !depleted(q) && dist(q, t.b) < q.size * 2.4 + 0.5)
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
