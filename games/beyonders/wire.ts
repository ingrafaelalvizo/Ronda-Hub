// Everything that crosses the network. Views hold what changes all the time, events carry the rest once.
import type {
  Faction,
  Fit,
  HullId,
  Kind,
  Place,
  PlanetId,
  Power,
  Role,
  Side,
  StationId,
  Tool,
  V3,
  Vehicle,
} from './data'
import type { Quat } from './flight'
import type { Look } from './look'

export const acts = [
  'none',
  'swing1',
  'swing2',
  'swing3',
  'block',
  'push',
  'freeze',
  'lightning',
  'choke',
  'throw',
  'reload',
  'rocket',
  'flame',
  'whip',
  'stim',
  'interact',
  'hail',
  'cheer',
  'wave',
  'dance',
  'talk',
  'beam',
] as const
export type ActName = (typeof acts)[number]
export const helds = ['none', 'choke', 'freeze', 'whip', 'cuffed'] as const
export const seats = ['none', 'chair', 'bike', 'turret', 'bench', 'floor'] as const
// Actor flags
export const F = {
  air: 1,
  crouch: 2,
  aim: 4,
  drawn: 8,
  down: 16,
  jet: 32,
  hostile: 64,
  shield: 128,
  mark: 256,
  target: 512,
  boost: 1024,
  stun: 2048,
  captive: 4096,
  bare: 8192, // helmet off
  empty: 16384, // the weapon lies somewhere on the ground
  dead: 32768, // past helping. Without it, 'down' means crawling and waiting for a friend
} as const
// Ship flags
export const S = {
  disabled: 1,
  held: 2,
  dying: 4,
  inspected: 8,
  combat: 16,
  parked: 32,
  hostile: 64,
  jumping: 128,
  target: 256,
  boost: 512,
  burning: 1024,
  crew: 2048,
  docked: 4096,
} as const

export type ActorView = {
  i: string
  k: Kind
  s: Side
  n: number // seed for looks and names
  x: number
  y: number
  z: number
  a: number // yaw
  p: number // pitch
  v: number // speed
  m: number // move direction relative to yaw
  f: number // flags
  c: number // act index
  t: number // seconds since the act began
  h: number // health 0..1
  g: number // held index
  e: number // seat index
  w: Tool | null
  u?: string // name for players and job targets
  car?: string
  say?: string
  aid?: number // 0..1 while somebody helps them up
}
// A weapon that somebody put down.
export type ItemView = { i: string; k: Tool; x: number; y: number; z: number; a: number; by: string }
// A ship standing in the hangar of this station.
export type BayView = {
  pad: number
  i: string // ship id, its paint arrives as a 'fit' event
  k: HullId
  o: string // owner id
  u: string // ship name
  who: string // owner name
  h: number // hull 0..1
  l: number // lost parts
  open: boolean // you may board it
}
export type CrewView = {
  id: string
  name: string
  captain: string
  ship?: string // the captain's ship
  members: string[] // player ids, captain first
  open: boolean // anyone on the same side may join
  asks: string[] // ids waiting for the captain, only the captain sees them
}
export type ShipView = {
  i: string
  k: HullId
  s: Side
  n: number
  x: number
  y: number
  z: number
  q: Quat
  v: V3
  t: number // throttle
  h: number // hull 0..1
  e: number // shield 0..1
  l: number // lost parts
  f: number // flags
  u: string // name
  r: [number, number][] // turret aim
  o?: string // owner
}
export type CarView = {
  i: string
  k: Vehicle
  n: number
  x: number
  y: number
  z: number
  a: number
  v: number
  w: number
  h: number
  d?: string
}
export type Step = {
  k: string
  text: string
  need: number
  have: number
  at?: {
    place: Place
    x: number
    y: number
    z: number
    sector: PlanetId
    town?: string
    part?: 'x' | 'beacon' | 'cage' | 'vault'
  }
}
export type JobView = {
  id: string
  title: string
  brief: string
  kind: string
  pay: number
  xp: number
  steps: Step[]
  now: number
  planet: PlanetId
  done?: boolean
}
export type TownView = {
  id: string
  side: Side
  guards: number
  cap: number
  capBy: Side
  hot: boolean
  cages: number
}
export type Paper = {
  name: string
  species: string
  permit: string
  expires: number
  from: string
  to: string
  reg: string
  face: number
}
export type CheckView = {
  ship: string
  captain: { name: string; face: number; species: string; reg: string }
  card: Paper
  manifest: string[]
  seen: (string | null)[] // what the crew found in each crate so far
  today: number
  secret: boolean
}
export type Gear = { tool: Tool; powers: [Power, Power] }
export type Profile = {
  faction: Faction
  role: Role
  look: Look
  gear: Gear
  credits: number
  xp: number
  fits: Fit[]
  active: number
  relics: string[]
  eggs: string[]
  cargo: number // smuggled goods aboard
  stats: Record<string, number>
}
export type Me = {
  id: string
  ready: boolean
  place: Place
  sector: PlanetId
  x: number
  y: number
  z: number
  yaw: number
  tp: number // rises when the server moves the player
  hp: number
  max: number
  energy: number
  hot: number // gun heat 0..1
  vent?: [number, number, number] // progress 0..1, then the window for a perfect cool-down
  cool: [number, number]
  down: number // seconds left to be helped up
  dead?: number // seconds since death, waiting for the respawn choice
  by?: string // who or what knocked you out
  aid?: [string, number] // who helps you, and progress
  rest?: 'bench' | 'floor'
  bare: boolean // helmet off
  empty: boolean // weapon on the ground
  tool: Tool | null // what the hands hold, which can be a borrowed weapon
  crewId?: string
  seat?: string // 'pilot', 'gun:0', or a vehicle id
  hold?: [string, number]
  ship?: string
  own?: string
  beam?: [string, number] // destination and progress
  jump?: [PlanetId, number, number] // destination, stage 0 charge 1 tunnel, progress
  held: number
  credits: number
  xp: number
  cargo: number
  captives: number
  heat: Side[] // sides that shoot on sight
  shield: number
  track?: string
  warn?: string
}
export type View = {
  t: number
  me: Me
  a: ActorView[]
  s: ShipView[]
  c: CarView[]
  items: ItemView[]
  bays: BayView[]
  crews: CrewView[]
  towns: TownView[]
  jobs: JobView[]
  crew: {
    id: string
    name: string
    faction?: Faction
    role?: Role
    place: string
    hp: number
    ship?: string
    seat?: string
    ready: boolean
  }[]
  war: Record<Faction, number>
  over?: { winner: Faction | null; t: number }
  check?: CheckView
  orb?: { x: number; y: number; z: number; r: number; by: string }[] // shield domes
  cool?: {
    fire: number
    missile: number
    missiles: number
    fuel: number
    repair: number
    shield: number
    hull: number
    lock?: string
    lockT: number
    ion: number
  }
}
// Short lived effects, batched per place.
export type Fx =
  | ['b', number, number, number, number, number, number, number, number, number, string] // bolt: from, direction, speed, reach, color, by
  | ['h', number, number, number, number] // impact: kind 0 wall 1 flesh 2 metal 3 shield
  | ['x', number, number, number, number] // blast with radius
  | ['d', number, number, number] // deflected
  | ['p', string, Power, number, number, number] // power from an actor to a point
  | ['r', number, number, number, string] // rocket start, target
  | ['s', string, string] // somebody says something
  | ['l', string, number, number, number, number, number, number, number, ShipShot] // ship shot: ship, from, direction, speed, kind
  | ['m', string, string, string] // missile id, from ship, to ship
  | ['k', string, number] // ship lost part n
  | ['e', string] // ship explodes
  | ['i', string, number] // ship hit: 0 shield 1 hull
  | ['j', string, 0 | 1] // ship jumps out or in
  | ['t', string, 0 | 1] // beam out or in
  | ['g', number, number, number, number, number, number] // grenade: from, velocity
export type ShipShot = 0 | 1 | 2 | 3
export type Event =
  | { type: 'fx'; place: string; l: Fx[] }
  | { type: 'look'; id: string; name: string; look: Look; tool: Tool; faction: Faction; role: Role }
  | { type: 'fit'; id: string; fit: Fit }
  | { type: 'profile'; profile: Profile | null }
  | { type: 'note'; text: string; tone: 'good' | 'bad' | 'info' | 'war'; big?: string }
  | { type: 'open'; panel: string }
  | { type: 'hit'; kill: boolean; head?: boolean }
  | { type: 'cooled'; ok: boolean }
  | { type: 'hurt'; x: number; y: number; z: number; n: number }
  | { type: 'shove'; x: number; y: number; z: number }
  | { type: 'lore'; title: string; text: string; pay: number }
  | { type: 'pay'; n: number; why: string; xp: number }
  | { type: 'board'; jobs: JobView[] }
  | { type: 'verdict'; right: boolean; text: string }
export type { Faction, Fit, StationId }
