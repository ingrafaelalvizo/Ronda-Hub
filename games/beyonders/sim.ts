// The galaxy: players, towns, jobs, money and the rules that connect space with the ground.
import { clamp, rng } from '../common/net'
import type { GameOptions, Score } from '../../packages/game-sdk'
import {
  beasts,
  dockRange,
  factions,
  fleet,
  guns,
  hulls,
  isForce,
  maxLevel,
  orbitGate,
  orbitRange,
  patterns,
  planetIds,
  planets,
  powers,
  rankOf,
  roles,
  shipGuns,
  stationIds,
  stations,
  upgradeIds,
  upgradePrice,
  upgrades,
  vehicles,
  type DeckId,
  type Faction,
  type Fit,
  type HullId,
  type Paint,
  type Place,
  type PlanetId,
  type Power,
  type Role,
  type ShipGun,
  type Side,
  type Spot,
  type StationId,
  type Tool,
  type V3,
  type Vehicle,
} from './data'
import { Crews } from './crews'
import { decks, survey } from './decks'
import { Field, deckTerrain, groundTerrain, type Actor, type Car } from './field'
import { ahead, back, facing, lead, rollTime, unit, type Quat } from './flight'
import { ground, prepare, type Ground, type Town } from './ground'
import { firstJob, homeOf, makeJob, type Job } from './jobs'
import { cleanLook, presetsFor } from './look'
import { needs } from './needs'
import { sector, stationOf } from './sector'
import { Sky, jumpCharge, jumpTime, npcPaint, type Ship } from './space'
import {
  F,
  S,
  acts,
  helds,
  seats,
  type ActorView,
  type BayView,
  type Event,
  type Fx,
  type JobView,
  type Profile,
  type ShipView,
  type View,
} from './wire'

const today = 412 // the date every permit is checked against
const beamTime = 2.6
type TownState = {
  id: string
  name: string
  planet: PlanetId
  side: Side
  guards: number
  cap: number
  capBy: Side
  cages: number
  hot: number // raid until
  broken: number // bitmask of generators
  sick: number
  vaultAt: number
  regen: number
  live: boolean
}
type Captive = { name: string; seed: number; side: Side; tag?: string }
type Player = {
  id: string
  name: string
  on: boolean
  profile?: Profile
  actor: Actor
  place: Place
  tp: number
  ship?: string // the ship this player stands in or flies
  own?: string
  rode?: string // the last ship this player was aboard
  seat?: string
  energy: number
  hot: number // gun heat
  vent?: { at: number; len: number; lo: number; hi: number; tried: boolean }
  firedAt: number
  shots: number // tokens
  cool: [number, number]
  using: [boolean, boolean]
  usedAt: [number, number]
  block: boolean
  swingAt: number
  hold?: { key: string; t: number; need: number; miss: number }
  beam?: { to: Place; t: number; moved: boolean; x: number; z: number; yaw: number }
  captives: Captive[]
  heat: Map<Side, number>
  hurtAt: number
  movedAt: number
  track?: string
  check?: string
  lock?: string
  lockAt: number
  noteAt: number
  looked: number
  fire: boolean
  lastPlanet?: PlanetId
  diedAt?: number // dead, and choosing what to do next
  by?: string // what knocked this player out
  rest?: 'bench' | 'floor'
  seatN?: number
  bare: boolean
  item?: string // the own weapon, lying somewhere
}
type Kept = Profile & { sides?: Partial<Record<Faction, Profile>> }
export type SimHooks = {
  emit: (e: Event, to?: string) => void
  save: (doc: unknown) => void
  load: () => unknown
  // One player's own progress, wherever it is kept. It wins over what this galaxy remembers.
  loadPilot?: (id: string) => unknown
  savePilot?: (id: string, pilot: unknown) => void
}
type Dict = Record<string, unknown>
const fin = (v: unknown, lo: number, hi: number, d = 0) =>
  typeof v === 'number' && Number.isFinite(v) ? clamp(v, lo, hi) : d
const str = (v: unknown) => (typeof v === 'string' ? v.slice(0, 80) : '')
const r1 = (n: number) => Math.round(n * 10) / 10,
  r2 = (n: number) => Math.round(n * 100) / 100,
  r3 = (n: number) => Math.round(n * 1000) / 1000
export const defaultPaint = (f: Faction): Paint => ({
  ...npcPaint[f],
  pattern: f === 'hunter' ? 'stripes' : 'plain',
  wear: f === 'hunter' ? 0.6 : 0.2,
  decal: f === 'republic' ? 1 : f === 'separatist' ? 2 : 3,
})
const fitFor = (hull: HullId, f: Faction): Fit => ({
  hull,
  name: hulls[hull].name,
  paint: defaultPaint(f),
  gun: 'twin',
  levels: { engine: 0, tank: 0, shield: 0, armor: 0, power: 0 },
})
const names: Partial<Record<Actor['kind'], string>> = {
  trooper: 'A Republic trooper',
  cyborg: 'A Separatist cyborg',
  thug: 'A hired gun',
  hunter: 'A bounty hunter',
  bot: 'A battle bot',
  sentry: 'A sentry gun',
  seer: 'A Seer',
  dread: 'A Dread Knight',
  worm: 'The dune worm',
  prowler: 'A prowler',
  crawler: 'A crawler',
  flier: 'A flying beast',
}
const war = (a: Side, b: Side) =>
  a !== b &&
  (a === 'pirate' ||
    b === 'pirate' ||
    (a === 'separatist' && b !== 'hunter') ||
    (b === 'separatist' && a !== 'hunter'))
export class Sim {
  players = new Map<string, Player>()
  skies = new Map<PlanetId, Sky>()
  fields = new Map<Place, Field>()
  towns = new Map<string, TownState>()
  jobs: Record<Faction, Job[]> = { republic: [], separatist: [], hunter: [] }
  offers: Record<Faction, Job[]> = { republic: [], separatist: [], hunter: [] }
  earned: Record<Faction, number> = { republic: 0, separatist: 0, hunter: 0 }
  time = 0
  over?: { winner: Faction | null; t: number }
  random: () => number
  private jobN = 1
  private raidAt = 170
  private savedAt = 0
  private doc: {
    version: 1
    players: Record<string, Kept>
    towns?: Record<string, Side>
    legacy?: unknown
  }
  private beat = 0
  private itemN = 0
  readonly crews = new Crews({
    name: (id) => this.players.get(id)?.name ?? 'Somebody',
    ready: (a, b) => {
      const p = this.players.get(a),
        q = this.players.get(b)
      return !!p?.profile && !!q?.profile
    },
    note: (id, text, tone) => this.note(id, text, tone),
  })
  constructor(
    seed: number,
    readonly options: GameOptions,
    readonly hooks: SimHooks,
  ) {
    this.random = rng(seed)
    for (let i = 0; i < 5; i++) this.random()
    const old = hooks.load() as
      { version?: number; players?: Record<string, Kept>; towns?: Record<string, Side> } | undefined
    this.doc =
      old?.version === 1 && old.players && typeof old.players === 'object'
        ? (old as Sim['doc'])
        : { version: 1, players: {}, ...(old ? { legacy: old } : {}) }
    for (const p of planetIds)
      planets[p].towns.forEach((name, i) => {
        const id = p + ':' + i,
          start: Side =
            p === 'kharat' && i === 2
              ? 'separatist'
              : p === 'veyra' && i === 0
                ? 'republic'
                : p === 'hyoth' && i === 2
                  ? 'separatist'
                  : planets[p].side,
          kept = options.goal === 'war' ? undefined : this.doc.towns?.[id],
          side: Side = kept && ['republic', 'separatist', 'free'].includes(kept) ? kept : start
        this.towns.set(id, {
          id,
          name,
          planet: p,
          side,
          guards: 9,
          cap: 0,
          capBy: 'free',
          cages: side === 'separatist' ? 4 : 0,
          hot: 0,
          broken: 0,
          sick: 6,
          vaultAt: 0,
          regen: 0,
          live: false,
        })
      })
  }
  // ---- Places ----
  sky(p: PlanetId) {
    let s = this.skies.get(p)
    if (!s) {
      s = new Sky(
        p,
        {
          random: this.random,
          hostile: (a, b) => this.foes(a, b),
          down: (ship, by, sky) => this.shipDown(ship, by, sky),
          crippled: (ship, by) => {
            const o = by ? this.skies.get(p)!.ships.get(by)?.owner : undefined
            if (o) this.note(o, `${ship.name} is drifting. Fly close and hold E to board`, 'good')
          },
          crime: (by, on) => {
            const o = this.skies.get(p)!.ships.get(by)
            if (!o?.owner) return
            const pl = this.players.get(o.owner)
            if (!pl?.profile) return
            if (on.side !== 'pirate' && !war(o.side, on.side) && !on.owner) this.warm(pl, on.side, 90)
          },
          felt: (ship, n, by) => this.felt(ship, n, by),
        },
        () => this.holder(p),
      )
      this.skies.set(p, s)
    }
    return s
  }
  holder(p: PlanetId): Side {
    const n: Record<string, number> = {}
    for (const t of this.towns.values()) if (t.planet === p) n[t.side] = (n[t.side] ?? 0) + 1
    const top = Object.entries(n).sort((a, b) => b[1] - a[1])[0]
    return (top?.[0] as Side) ?? 'free'
  }
  shipOf(id?: string): Ship | undefined {
    if (!id) return
    for (const s of this.skies.values()) {
      const v = s.ships.get(id)
      if (v) return v
    }
  }
  sectorOf(ship: Ship): PlanetId {
    for (const s of this.skies.values()) if (s.ships.has(ship.id)) return s.id
    return 'solace'
  }
  // Heavy work is done in small bites before anybody needs it. A long tick is a stutter for the whole game.
  private ahead() {
    for (const place of this.fields.keys()) {
      const [kind, id] = place.split(':'),
        deck =
          kind === 'station'
            ? (id as StationId)
            : kind === 'ship'
              ? hulls[this.shipOf(id)?.hull ?? 'talon'].deck
              : undefined
      if (deck && !survey(decks[deck], 3)) return
    }
    for (const s of this.sectors()) if (!prepare(s, 3)) return
  }
  // Worlds somebody is near or on the way to.
  private sectors() {
    const out = new Set<PlanetId>()
    for (const p of this.players.values()) {
      const to = this.shipOf(p.ship)?.jump?.to
      if (to) out.add(to)
      if (p.profile) out.add(this.sectorFor(p))
    }
    return out
  }
  sectorFor(p: Player): PlanetId {
    const [kind, id] = p.place.split(':')
    if (kind === 'planet') return id as PlanetId
    if (kind === 'station') return stations[id as StationId].planet
    const s = this.shipOf(p.ship)
    return s ? this.sectorOf(s) : 'solace'
  }
  field(place: Place): Field {
    let f = this.fields.get(place)
    if (f) return f
    const [kind, id] = place.split(':')
    const planet = kind === 'planet' ? (id as PlanetId) : undefined
    const deck = planet
      ? undefined
      : decks[kind === 'station' ? (id as StationId) : hulls[this.shipOf(id)!.hull].deck!]
    f = new Field(
      place,
      planet ? groundTerrain(ground(planet)) : deckTerrain(deck!),
      {
        random: this.random,
        hurt: (a, n, by, at) => this.playerHurt(a, n, by, at),
        fell: (a, by, field) => this.fell(a, by, field),
        floored: (a, by) => this.floored(a, by),
        hostile: (a, b) => this.hostile(a, b),
        crime: (by, on) => this.crime(by, on),
        shove: (a, x, y, z) => this.hooks.emit({ type: 'shove', x, y, z }, a.id),
        hit: (by, kill) => this.hooks.emit({ type: 'hit', kill }, by.id),
        block: (a, from) => this.blocks(a, from),
      },
      planet,
    )
    this.fields.set(place, f)
    if (planet) this.settle(f, ground(planet))
    else if (kind === 'station') this.furnish(f, id as StationId)
    else this.man(f, this.shipOf(id)!)
    return f
  }
  spots(place: Place): Spot[] {
    const [kind, id] = place.split(':')
    if (kind === 'planet') return ground(id as PlanetId).spots
    if (kind === 'station') return decks[id as StationId].spots
    const s = this.shipOf(id),
      d = s && hulls[s.hull].deck
    return d ? decks[d].spots : []
  }
  private furnish(f: Field, id: StationId) {
    const d = decks[id],
      side = stations[id].side
    d.posts.forEach((o, i) => {
      const guard = i % 5 === 0 && side !== 'free'
      f.add(
        guard ? (side === 'republic' ? 'trooper' : 'cyborg') : id === 'synod' && i % 2 ? 'bot' : 'citizen',
        side,
        o.x,
        o.z,
        {
          post: { x: o.x, z: o.z, yaw: o.yaw },
          home: { x: o.x, z: o.z, r: i % 4 === 1 ? 12 : 1 },
          essential: true,
          calm: true,
          act: 'none',
          drawn: false,
        },
      )
    })
  }
  // Crew for a ship that somebody boards.
  private man(f: Field, s: Ship) {
    const d = decks[hulls[s.hull].deck!]
    if (s.owner) return
    const fight = s.side !== 'free' || s.ai === 'mark'
    for (const o of d.spots) {
      if (o.kind === 'captain')
        f.add('captain', s.side, o.x, o.z, {
          post: { x: o.x, z: o.z, yaw: o.yaw ?? 0 },
          home: { x: o.x, z: o.z, r: 1 },
          name: s.story?.captain.name,
          seed: s.story?.captain.face ?? s.seed,
          tag: s.tag ?? 'captain',
          calm: !fight,
        })
      if (o.kind === 'crew')
        f.add(
          fight
            ? s.side === 'republic'
              ? 'trooper'
              : s.side === 'separatist'
                ? 'cyborg'
                : 'thug'
            : 'citizen',
          s.side,
          o.x,
          o.z,
          {
            post: { x: o.x, z: o.z, yaw: o.yaw ?? 0 },
            home: { x: o.x, z: o.z, r: 3 },
            calm: !fight,
            ...(fight ? {} : { tool: null }),
          },
        )
    }
    if (!d.spots.some((o) => o.kind === 'captain')) {
      d.posts
        .slice(0, 5)
        .forEach((o, i) =>
          f.add(
            i ? (s.side === 'republic' ? 'trooper' : s.side === 'separatist' ? 'cyborg' : 'thug') : 'captain',
            s.side,
            o.x,
            o.z,
            { post: o, home: { x: o.x, z: o.z, r: 4 }, tag: i ? undefined : (s.tag ?? 'captain') },
          ),
        )
    }
  }
  private settle(f: Field, g: Ground) {
    for (const n of g.nests)
      for (let i = 0; i < n.n; i++) {
        const a = this.random() * 6.283,
          r = this.random() * n.r
        f.add(n.kind, 'free', n.x + Math.cos(a) * r, n.z + Math.sin(a) * r, {
          home: { x: n.x, z: n.z, r: n.r },
        })
      }
    for (const s of g.spots)
      if (s.kind === 'speeder') {
        const kinds: Vehicle[] = ['bike', 'speeder', 'tank', 'skimmer'],
          kind = kinds[s.n ?? 0] ?? 'bike'
        f.cars.set('car' + s.id, {
          id: 'car' + s.id,
          kind,
          seed: Math.floor(this.random() * 1e5),
          x: s.x,
          y: g.floor(s.x, s.z, 400),
          z: s.z,
          yaw: s.yaw ?? 0,
          speed: 0,
          turn: 0,
          hp: vehicles[kind].hp,
          riders: [],
          at: 0,
        })
      }
    for (const site of g.sites)
      if (site.kind === 'outpost' || site.kind === 'camp' || site.kind === 'wreck')
        site.posts.slice(0, 7).forEach((o, i) => {
          const side: Side =
            site.kind === 'camp'
              ? 'pirate'
              : this.holder(g.id) === 'republic'
                ? 'separatist'
                : this.holder(g.id) === 'separatist'
                  ? 'republic'
                  : 'pirate'
          f.add(
            side === 'republic' ? 'trooper' : side === 'separatist' ? (i % 3 ? 'bot' : 'cyborg') : 'thug',
            side,
            o.x,
            o.z,
            { post: o, home: { x: o.x, z: o.z, r: i % 2 ? 9 : 2 } },
          )
        })
  }
  townSpot(t: TownState): Town | undefined {
    return ground(t.planet).towns.find((v) => v.id === t.id)
  }
  // Wake a town when somebody comes near and put it to sleep when everybody has left.
  private populate(f: Field, t: TownState, town: Town) {
    t.live = true
    const add = (
      kind: Actor['kind'],
      side: Side,
      o: { x: number; z: number; yaw?: number },
      x: Partial<Actor> = {},
    ) =>
      f.add(kind, side, o.x, o.z, {
        post: { x: o.x, z: o.z, yaw: o.yaw ?? 0 },
        home: { x: o.x, z: o.z, r: 3 },
        town: t.id,
        ...x,
      })
    for (let i = 0; i < Math.min(t.guards, town.guards.length); i++) this.guard(f, t, town, i)
    town.folk.forEach((o, i) =>
      add('citizen', 'free', o, {
        home: { x: o.x, z: o.z, r: i % 3 ? 16 : 2 },
        tag: i < 5 ? 'patient' : undefined,
        hp: i < 5 && t.sick > i ? 20 : 45,
      }),
    )
    for (let i = 0; i < t.cages; i++)
      add(
        'citizen',
        'free',
        { x: town.cage.x + (i % 2) - 0.5, z: town.cage.z + (i >> 1) - 0.5 },
        { held: 'cuffed', heldUntil: 1e9, tag: 'hostage', home: { x: town.cage.x, z: town.cage.z, r: 0.5 } },
      )
    // Contract targets.
    for (const fac of ['republic', 'separatist', 'hunter'] as Faction[])
      for (const j of this.jobs[fac]) {
        if (
          j.town !== t.id ||
          !j.tag ||
          !['hunt', 'kidnap'].includes(j.kind) ||
          j.steps[j.now]?.k === 'deliver' ||
          [...f.actors.values()].some((a) => a.tag === j.tag)
        )
          continue
        if (j.steps.slice(0, j.now + 1).some((s) => s.data === j.tag && s.have >= s.need)) continue
        const o = town.folk[(j.id.length * 7 + 5) % town.folk.length]
        add(j.kind === 'hunt' ? 'hunter' : 'citizen', 'free', o, {
          tag: j.tag,
          name: j.name,
          home: { x: o.x, z: o.z, r: 7 },
          calm: true,
        })
        if (j.kind === 'hunt')
          for (let i = 0; i < 2; i++)
            add('thug', 'free', { x: o.x + 1.5 - i * 3, z: o.z + 1.5 }, { calm: true, tag: 'guard' + j.tag })
      }
  }
  private guard(f: Field, t: TownState, town: Town, i: number) {
    const o = town.guards[i % town.guards.length],
      boss = i === 0 && t.side !== 'free'
    const kind: Actor['kind'] =
      t.side === 'republic'
        ? boss && t.id.endsWith('1')
          ? 'seer'
          : 'trooper'
        : t.side === 'separatist'
          ? boss && t.id.endsWith('1')
            ? 'dread'
            : i % 3 === 1
              ? 'cyborg'
              : 'bot'
          : 'thug'
    f.add(kind, t.side, o.x, o.z, {
      post: o,
      home: i % 3 === 2 ? { x: town.x, z: town.z, r: town.r * 0.7 } : { x: o.x, z: o.z, r: 2 },
      town: t.id,
      tag: 'guard',
      name: t.side === 'free' ? 'Militia' : undefined,
      tool:
        kind === 'thug'
          ? 'rifle'
          : kind === 'seer' || kind === 'dread'
            ? 'saber'
            : i % 4 === 3
              ? 'repeater'
              : 'rifle',
    })
  }
  private sleep(f: Field, t: TownState) {
    t.live = false
    for (const a of [...f.actors.values()])
      if (a.town === t.id && !a.player && !a.captive) f.actors.delete(a.id)
  }
  // ---- Sides ----
  foes(a: Ship, b: Ship): boolean {
    if (a === b) return false
    if (a.owner && b.owner) return this.rival(a.owner, b.owner)
    if (a.grudge.has(b.id) || b.grudge.has(a.id)) return true
    const p = this.players.get(a.owner ?? b.owner ?? '')
    if (p && (p.heat.get((a.owner ? b : a).side) ?? 0) > this.time) return true
    return war(a.side, b.side) && a.side !== 'free' && b.side !== 'free'
      ? true
      : (a.side === 'pirate' && b.side === 'free') || (b.side === 'pirate' && a.side === 'free')
  }
  // Sharing a crew is a truce, whatever side everybody picked.
  private mates(a: string, b: string) {
    return !!this.crews.of(a)?.members.includes(b)
  }
  rival(a: string, b: string) {
    if (a === b || this.options.rivalry === 'off') return false
    if (this.options.rivalry === 'full') return true
    if (this.mates(a, b)) return false
    return this.players.get(a)?.profile?.faction !== this.players.get(b)?.profile?.faction
  }
  hostile(a: Actor, b: Actor): boolean {
    if (a === b) return false
    if (a.player && b.player) return this.rival(a.id, b.id)
    if (a.grudge.has(b.id) || b.grudge.has(a.id)) return true
    const wild = beasts[a.kind] || beasts[b.kind]
    if (wild)
      return (
        !(beasts[a.kind] && beasts[b.kind]) &&
        ['prowler', 'worm', 'crawler'].includes(beasts[a.kind] ? a.kind : b.kind)
      )
    if (a.essential || b.essential) return false
    // Nobody hunts citizens on their own, but citizens fear the Separatists.
    if (b.kind === 'citizen') return false
    if (a.kind === 'citizen') return b.side === 'separatist' && b.drawn && !a.captive
    const p = a.player ? a : b.player ? b : undefined,
      o = p === a ? b : a
    if (p && (this.players.get(p.id)?.heat.get(o.side) ?? 0) > this.time && o.side !== p.side) return true
    if (o.calm && p) return false
    return war(a.side, b.side)
  }
  warm(p: Player, side: Side, secs: number) {
    if (p.profile?.faction === side) return
    if ((p.heat.get(side) ?? 0) < this.time && side !== 'pirate' && !war(p.profile!.faction, side))
      this.note(
        p.id,
        side === 'free'
          ? 'The locals are after you'
          : `The ${side === 'republic' ? 'Republic' : 'Separatists'} are after you`,
        'bad',
      )
    p.heat.set(side, this.time + secs)
  }
  private crime(by: Actor, on: Actor) {
    const p = this.players.get(by.id)
    if (!p?.profile || on.player) return
    if (on.kind === 'citizen' && p.profile.faction === 'republic' && this.time > p.noteAt) {
      p.noteAt = this.time + 4
      p.profile.credits = Math.max(0, p.profile.credits - 40)
      this.note(p.id, 'You hit a civilian. The Republic fines you 40 credits', 'bad')
    }
    if (on.side === p.profile.faction || beasts[on.kind]) return
    const t = on.town ? this.towns.get(on.town) : undefined
    this.warm(p, t && t.side !== p.profile.faction ? t.side : on.side, 75)
  }
  // ---- Joining ----
  join(id: string, name: string) {
    const old = this.players.get(id)
    if (old) {
      old.on = true
      old.name = name
      return
    }
    // A friend arrives: whoever is here opens a crew for them.
    const host = [...this.players.values()].find((p) => p.profile)
    if (host && !this.crews.list.size) this.crews.make(host.id, '')
    const actor = { player: true } as Actor,
      own = this.hooks.loadPilot?.(id) as Kept | undefined
    if (own && typeof own === 'object' && own.faction in factions && own.role in roles)
      this.doc.players[id] = structuredClone(own)
    this.players.set(id, {
      id,
      name,
      on: true,
      actor,
      place: '',
      tp: 1,
      energy: 100,
      hot: 0,
      firedAt: -9,
      bare: false,
      shots: 3,
      cool: [0, 0],
      using: [false, false],
      usedAt: [0, 0],
      block: false,
      swingAt: 0,
      captives: [],
      heat: new Map(),
      hurtAt: -99,
      movedAt: 0,
      lockAt: 0,
      noteAt: 0,
      looked: 0,
      fire: false,
    })
  }
  leave(id: string) {
    const p = this.players.get(id)
    if (!p) return
    this.persist(p)
    this.save()
    this.vacate(p)
    if (p.place && this.fields.has(p.place)) this.fields.get(p.place)!.actors.delete(id)
    const own = this.shipOf(p.own)
    this.crews.leave(id)
    this.players.delete(id)
    if (own) {
      for (const q of this.players.values())
        if (q.ship === own.id) {
          this.note(q.id, 'The owner of this ship left. You are back at your station', 'info')
          this.home(q)
        }
      for (const s of this.skies.values()) s.ships.delete(own.id)
      this.fields.delete('ship:' + own.id)
    }
    if (this.check()) this.finishWar()
  }
  private enlist(p: Player, d: Dict) {
    const faction =
        (['republic', 'separatist', 'hunter'] as const).find((f) => f === d.faction) ?? 'republic',
      role = factions[faction].roles.find((r) => r === d.role) ?? factions[faction].roles[0],
      last = this.doc.players[p.id],
      kept = last?.faction === faction ? last : last?.sides?.[faction],
      spec = roles[role],
      fits = [fitFor(fleet(faction)[1], faction), fitFor(fleet(faction)[0], faction)]
    const same = !!kept
    const profile: Profile = {
      faction,
      role,
      look: cleanLook(d.look, role, faction),
      gear: this.cleanGear(d, role),
      credits: same ? fin(kept.credits, 0, 1e7) : 400,
      xp: same ? fin(kept.xp, 0, 1e7) : 0,
      fits:
        same && Array.isArray(kept.fits) && kept.fits.length
          ? kept.fits
              .slice(0, 6)
              .map((f) => this.cleanFit(f, faction))
              .filter((f) => !!f)
          : fits,
      active: 0,
      relics: same && Array.isArray(kept.relics) ? kept.relics.slice(0, 40) : [],
      eggs: same && Array.isArray(kept.eggs) ? kept.eggs.slice(0, 120) : [],
      cargo: 0,
      stats: same && kept.stats && typeof kept.stats === 'object' ? { ...kept.stats } : {},
    }
    if (!profile.fits.length) profile.fits = fits
    if (same) profile.active = clamp(Math.floor(fin(kept.active, 0, 9)), 0, profile.fits.length - 1)
    p.profile = profile
    this.tell(p)
    p.actor.hp = p.actor.max = spec.hp + 15 * (profile.stats.armor ?? 0)
    p.energy = 100
    this.coolGun(p)
    p.bare = false
    if (!this.offers[faction].length) this.stock(faction)
    if (!this.jobs[faction].length) {
      const j = firstJob(this.jobCtx(faction, stations[homeOf(faction)].planet))
      this.jobs[faction].push(j)
    }
    p.track = this.jobs[faction][0].id
    this.berth(p)
    this.home(p)
    if (d.crew) this.crews.join(p.id, str(d.crew))
    // With company around, the first one in opens a crew, so the others only have to step aboard.
    else if (this.players.size > 1 && !this.crews.list.size) this.crews.make(p.id, '')
    this.broadcastLook(p)
    this.hooks.emit({ type: 'note', text: `${p.name} joined the ${factions[faction].name}`, tone: 'info' })
    this.persist(p)
  }
  private allied(a: Player, b: Player) {
    return (
      a.profile?.faction === b.profile?.faction || this.options.rivalry === 'off' || this.mates(a.id, b.id)
    )
  }
  // A friend's ship is open to their crew, and to everybody on their side when there is no closed crew.
  private welcome(p: Player, owner: Player) {
    const c = this.crews.of(owner.id)
    return p === owner || (this.allied(p, owner) && (!c || c.open || c.members.includes(p.id)))
  }
  // A fresh copy of the active ship, standing in the hangar of the home station.
  private berth(p: Player, st: StationId = homeOf(p.profile!.faction)) {
    const pr = p.profile!,
      fit = pr.fits[pr.active],
      old = this.shipOf(p.own)
    if (old) this.scrap(old)
    const s = this.sky(stations[st].planet).make(fit.hull, pr.faction, stations[st].at, {
      owner: p.id,
      fit,
      name: fit.name,
    })
    p.own = s.id
    this.dockShip(s, st)
    this.hooks.emit({ type: 'fit', id: s.id, fit })
    return s
  }
  private launch(s: Ship) {
    s.docked = s.parked = false
    s.berth = undefined
    s.f.thr = 0.5
    for (const q of this.players.values()) if (q.ship === s.id) q.tp++
  }
  // Smallest free pad that holds the hull. With every pad taken, ships share the last one that fits.
  private padFor(s: Ship, st: StationId) {
    const pads = decks[st].pads ?? [],
      need = hulls[s.hull].length / 2,
      taken = new Set<number>()
    for (const k of this.skies.values())
      for (const o of k.ships.values()) if (o !== s && o.berth?.st === st) taken.add(o.berth.pad)
    const order = pads.map((_, i) => i).sort((a, b) => pads[a].r - pads[b].r),
      fits = order.filter((i) => pads[i].r >= need)
    return fits.find((i) => !taken.has(i)) ?? fits.at(-1) ?? order.at(-1) ?? 0
  }
  private scrap(s: Ship) {
    for (const q of this.players.values())
      if (q.ship === s.id && q.own !== s.id) {
        const mine = this.shipOf(q.own)
        if (mine) this.aboard(q, mine, true)
        else this.home(q)
      }
    for (const k of this.skies.values()) k.ships.delete(s.id)
    this.fields.delete('ship:' + s.id)
  }
  // ---- Moving between places ----
  private vacate(p: Player) {
    const s = this.shipOf(p.ship)
    if (s) for (const t of s.turrets) if (t.by === p.id) t.by = undefined
    if (p.place.startsWith('planet')) {
      const f = this.fields.get(p.place),
        c = p.actor.car ? f?.cars.get(p.actor.car) : undefined
      if (c) c.riders = c.riders.filter((r) => r !== p.id)
    }
    p.actor.car = undefined
    p.seat = undefined
    p.hold = undefined
    p.rest = undefined
    p.seatN = undefined
    p.using = [false, false]
    p.check = undefined
  }
  private put(p: Player, place: Place, x: number, z: number, yaw = 0, y?: number) {
    this.vacate(p)
    this.recall(p)
    if (p.place && this.fields.has(p.place)) this.fields.get(p.place)!.actors.delete(p.id)
    const a = p.actor,
      keep = { hp: a.hp ?? 100, max: a.max ?? 100 }
    p.place = place
    const [kind, id] = place.split(':')
    p.ship = kind === 'ship' ? id : undefined
    const walk = kind !== 'ship' || !!hulls[this.shipOf(id)!.hull].deck
    if (walk) {
      const f = this.field(place)
      p.actor = f.add('player', p.profile!.faction, x, z, {
        ...keep,
        id: p.id,
        player: true,
        name: p.name,
        yaw,
        tool: p.profile!.gear.tool,
        post: { x, z, yaw },
        y: y ?? 400,
        r: 0.34,
        tall: 1.8 * p.profile!.look.height,
      })
      if (kind === 'ship') p.actor.y = 0
    } else
      p.actor = {
        ...p.actor,
        ...keep,
        x: 0,
        y: 0,
        z: 0,
        yaw: 0,
        id: p.id,
        player: true,
        down: 0,
        held: 'none',
        lift: 0,
      } as Actor
    p.tp++
    p.movedAt = this.time
    if (kind === 'planet') p.lastPlanet = id as PlanetId
  }
  private aboard(p: Player, s: Ship, pilot = false) {
    const d = hulls[s.hull].deck ? decks[hulls[s.hull].deck!] : undefined,
      at = d?.spots.find((v) => v.kind === (pilot ? 'pilot' : 'exit')) ?? d?.spawn[0]
    const spawn = d?.spawn[this.players.size % (d.spawn.length || 1)]
    const use = pilot ? at : (spawn ?? at)
    p.rode = s.id
    this.put(p, 'ship:' + s.id, use?.x ?? 0, use?.z ?? 0, use?.yaw ?? 0)
    if (pilot || !d) this.sit(p, 'pilot')
    if (s.owner === p.id && !s.docked) s.parked = false
  }
  private sit(p: Player, seat: string) {
    const s = this.shipOf(p.ship)
    if (!s) return
    for (const q of this.players.values())
      if (q !== p && q.ship === s.id && q.seat === seat)
        return this.note(p.id, `${q.name} sits there`, 'info')
    if (seat === 'pilot' && s.owner !== p.id && s.owner) {
      const o = this.players.get(s.owner)
      if (o && !this.allied(p, o)) return this.note(p.id, 'The controls are locked', 'bad')
    }
    if (seat === 'pilot' && !s.owner) return this.note(p.id, 'The controls are locked', 'bad')
    for (const t of s.turrets) if (t.by === p.id) t.by = undefined
    p.seat = seat
    if (seat.startsWith('gun:')) {
      const t = s.turrets[+seat.slice(4)]
      if (!t) return void (p.seat = undefined)
      t.by = p.id
    }
    if (seat === 'pilot' && !s.docked) s.parked = false
    p.tp++
  }
  private home(p: Player) {
    const h = homeOf(p.profile!.faction),
      d = decks[h],
      o = d.spawn[Math.max(0, [...this.players.keys()].indexOf(p.id)) % d.spawn.length]
    this.put(p, 'station:' + h, o.x, o.z, o.yaw)
    const s = this.shipOf(p.own)
    // A ship with friends aboard keeps flying. An empty one comes home by itself.
    if (s && ![...this.players.values()].some((q) => q.ship === s.id)) this.dockShip(s, h)
  }
  private dockShip(s: Ship, st: StationId) {
    const to = this.sky(stations[st].planet)
    for (const k of this.skies.values()) k.ships.delete(s.id)
    to.ships.set(s.id, s)
    Object.assign(s.f, {
      x: stations[st].at[0] - 420,
      y: stations[st].at[1] + 60,
      z: stations[st].at[2] + 760,
      vx: 0,
      vy: 0,
      vz: 0,
      thr: 0,
      q: facing(-0.5, 0, 1),
    })
    if (s.berth?.st !== st) s.berth = { st, pad: this.padFor(s, st) }
    s.docked = true
    s.parked = true
    s.jump = undefined
    s.hp = s.spec.hp
    s.shield = s.spec.shield
    s.lost = 0
    s.missiles = hulls[s.hull].missiles
    s.disabled = false
    s.dying = 0
    s.f.fuel = s.spec.fuel
  }
  beamTo(p: Player, to: Place, x = 0, z = 0, yaw = 0) {
    if (p.beam || p.actor.down > 0 || p.actor.dead) return
    p.beam = { to, t: 0, moved: false, x, z, yaw }
    p.hold = undefined
    this.fx(p.place, ['t', p.id, 0])
  }
  private fx(place: Place, e: Fx) {
    const [kind] = place.split(':')
    if (kind === 'ship' && !this.fields.has(place)) return
    if (place) this.field(place).fx.push(e)
  }
  // ---- Messages ----
  note(to: string | undefined, text: string, tone: 'good' | 'bad' | 'info' | 'war' = 'info', big?: string) {
    this.hooks.emit({ type: 'note', text, tone, big }, to)
  }
  private side(f: Faction, text: string, tone: 'good' | 'bad' | 'info' | 'war' = 'info', big?: string) {
    for (const p of this.players.values()) if (p.profile?.faction === f) this.note(p.id, text, tone, big)
  }
  private broadcastLook(p: Player, to?: string) {
    if (p.profile)
      this.hooks.emit(
        {
          type: 'look',
          id: p.id,
          name: p.name,
          look: p.profile.look,
          tool: p.profile.gear.tool,
          faction: p.profile.faction,
          role: p.profile.role,
        },
        to,
      )
  }
  private pay(p: Player, n: number, why: string, xp = 0) {
    if (!p.profile) return
    const was = rankOf(p.profile.xp)
    p.profile.credits += n
    p.profile.xp += xp
    this.earned[p.profile.faction] += Math.max(0, n)
    this.hooks.emit({ type: 'pay', n, why, xp }, p.id)
    if (rankOf(p.profile.xp) > was) this.note(p.id, 'You have been promoted', 'good', 'Promotion')
  }
  private crewOf(p: Player) {
    return [...this.players.values()].filter(
      (q) => q.profile && q.place === p.place && (q === p || this.allied(p, q)),
    )
  }
  // ---- Jobs ----
  private jobCtx(f: Faction, here: PlanetId) {
    const top = Math.max(
      0,
      ...[...this.players.values()].filter((p) => p.profile?.faction === f).map((p) => rankOf(p.profile!.xp)),
    )
    return {
      random: this.random,
      towns: [...this.towns.values()],
      faction: f,
      rank: top,
      here,
      n: this.jobN++,
    }
  }
  private stock(f: Faction) {
    const list = this.offers[f],
      here = [...this.players.values()].find((p) => p.profile?.faction === f)
    for (let i = 0; list.length < 6 && i < 30; i++) {
      const j = makeJob(this.jobCtx(f, here?.place ? this.sectorFor(here) : stations[homeOf(f)].planet))
      if (
        j &&
        !list.some((o) => o.kind === j.kind && o.planet === j.planet) &&
        !this.jobs[f].some((o) => o.town && o.town === j.town && o.kind === j.kind)
      )
        list.push(j)
    }
  }
  // Whoever shares a crew with somebody of that side works on its missions too.
  private helps(p: Player, f: Faction) {
    return (
      p.profile?.faction === f ||
      !!this.crews.of(p.id)?.members.some((id) => this.players.get(id)?.profile?.faction === f)
    )
  }
  private advance(f: Faction, k: string, data?: string, n = 1) {
    const sides = new Set<Faction>([f])
    for (const p of this.players.values())
      if (p.profile && p.profile.faction !== f && this.helps(p, f)) sides.add(p.profile.faction)
    for (const s of sides) this.step(s, k, data, n)
  }
  private step(f: Faction, k: string, data?: string, n = 1) {
    for (const j of [...this.jobs[f]]) {
      const s = j.steps[j.now]
      if (!s || s.k !== k || (s.data && s.data !== data)) continue
      s.have = Math.min(s.need, s.have + n)
      if (s.have < s.need) continue
      j.now++
      if (j.now < j.steps.length) {
        this.side(f, j.steps[j.now].text, 'info')
        this.prepare(j, f)
      } else {
        this.jobs[f] = this.jobs[f].filter((o) => o !== j)
        for (const p of this.players.values())
          if (p.profile && this.helps(p, f)) {
            this.pay(p, j.pay, j.title, j.xp)
            p.profile.stats.jobs = (p.profile.stats.jobs ?? 0) + 1
            if (p.track === j.id) p.track = this.jobs[f][0]?.id
          }
        this.side(f, `${j.title}. ${j.pay} credits`, 'good', 'Job done')
        this.stock(f)
      }
    }
  }
  // Ships and people a step needs appear when somebody is close enough to meet them.
  private prepare(j: Job, f: Faction) {
    const s = j.steps[j.now]
    if (!s || j.spawned) return
    const sky = this.skies.get(j.planet),
      there =
        sky &&
        [...this.players.values()].some(
          (p) =>
            this.helps(p, f) &&
            p.place.startsWith('ship') &&
            this.sectorFor(p) === j.planet &&
            !this.shipOf(p.ship)?.jump,
        )
    if (!there || !s.at || s.at.place !== 'space') return
    const at: V3 = [s.at.x, s.at.y, s.at.z]
    if (s.k === 'kill:pirate') sky.spawnRaid('pirate', 4, at, undefined, j.id)
    else if (s.k === 'kill:republic') sky.spawnRaid('republic', 4, at, undefined, j.id)
    else if (s.k === 'loot') {
      for (let i = 0; i < 2; i++) {
        const t = sky.trader([at[0] + i * 200, at[1], at[2] + i * 120])
        t.side = 'republic'
        t.tag = j.id
        t.ai = 'mark'
        t.hull = 'hauler'
      }
      sky.spawnRaid('republic', 2, [at[0], at[1] + 120, at[2] + 300], undefined, j.id)
    } else if (s.k === 'capture') {
      const t = sky.make('hauler', 'pirate', at, { ai: 'mark', tag: j.tag, name: j.name })
      t.story = sky.story(true)
      t.story.brave = true
      sky.spawnRaid('pirate', 2, [at[0] + 200, at[1], at[2]], undefined, j.id)
    } else return
    j.spawned = true
  }
  private jobView = (j: Job): JobView => ({
    id: j.id,
    title: j.title,
    brief: j.brief,
    kind: j.kind,
    pay: j.pay,
    xp: j.xp,
    now: j.now,
    planet: j.planet,
    steps: j.steps.map((s) => ({
      k: s.k,
      text: s.text,
      need: s.need,
      have: s.have,
      at: this.where(s.at, s.data),
    })),
  })
  private where(at?: Job['steps'][0]['at'], data?: string): Job['steps'][0]['at'] {
    if (!at) return
    if (at.place === 'space' && data) {
      const sky = this.skies.get(at.sector)
      const s = sky && [...sky.ships.values()].find((v) => v.tag === data)
      if (s) return { ...at, x: Math.round(s.f.x), y: Math.round(s.f.y), z: Math.round(s.f.z) }
    }
    if (at.town && this.fields.has(at.place)) {
      const t = ground(at.sector).towns.find((v) => v.id === at.town)
      if (t) {
        const o = data?.startsWith('mark')
            ? [...this.fields.get(at.place)!.actors.values()].find((a) => a.tag === data)
            : undefined,
          p = o ?? (at.part && at.part !== 'x' ? t[at.part] : t)
        return {
          ...at,
          x: Math.round(p.x),
          z: Math.round(p.z),
          y: Math.round(ground(at.sector).height(p.x, p.z)),
        }
      }
    }
    return at
  }
  // ---- Harm ----
  private playerHurt(a: Actor, n: number, by: Actor | undefined, at: { x: number; y: number; z: number }) {
    const p = this.players.get(a.id)
    if (!p || p.beam || this.over) return
    const k = this.options.danger === 'easy' ? 0.55 : this.options.danger === 'hard' ? 1.35 : 1
    a.hp -= by?.player ? n : n * k
    p.hurtAt = this.time
    if (p.hold) p.hold = undefined
    this.hooks.emit({ type: 'hurt', x: r1(at.x), y: r1(at.y), z: r1(at.z), n: Math.round(n) }, a.id)
  }
  private blocks(a: Actor, from: number) {
    const p = this.players.get(a.id)
    if (!p || a.tool !== 'saber' || !a.drawn || p.energy < 4 || this.busy(p)) return false
    const off = Math.abs(Math.atan2(Math.sin(from - a.yaw), Math.cos(from - a.yaw)))
    if (off > (p.block ? 1.5 : 1)) return false
    // Holding the guard stops nearly everything. A swing catches some shots by luck.
    const ok = p.block || (a.act.startsWith('swing') && this.random() < 0.5)
    if (ok) p.energy = Math.max(0, p.energy - (p.block ? 3.2 : 1.5))
    return ok
  }
  private fell(a: Actor, by: Actor | undefined, f: Field) {
    const killer = by?.player ? this.players.get(by.id) : undefined
    if (a.player) {
      const p = this.players.get(a.id)
      if (!p) return
      p.hold = undefined
      p.diedAt = this.time
      this.hooks.emit({ type: 'note', text: `${p.name} died`, tone: 'info' })
      if (killer?.profile && killer !== p) this.pay(killer, 60, p.name + ' is out', 15)
      return
    }
    const t = a.town ? this.towns.get(a.town) : undefined
    if (t && a.tag === 'guard') t.guards = Math.max(0, t.guards - 1)
    if (a.tag === 'hostage' && t) t.cages = Math.max(0, t.cages - 1)
    if (!killer?.profile) return
    const fac = killer.profile.faction
    killer.profile.stats.kills = (killer.profile.stats.kills ?? 0) + 1
    if (war(fac, a.side) || a.tag?.startsWith('mark'))
      this.pay(killer, a.kind === 'seer' || a.kind === 'dread' ? 140 : 14, a.name ?? a.kind, 6)
    if (a.kind === 'worm') this.pay(killer, 400, 'Dune worm', 90)
    if (a.tag?.startsWith('mark')) this.advance(fac, 'slay', a.tag)
    const ship = f.place.startsWith('ship:') ? this.shipOf(f.place.slice(5)) : undefined
    if (ship && a.kind === 'captain' && fac === 'republic' && ship.story?.guilty)
      this.pay(killer, 90, 'Smuggler stopped', 20)
  }
  private floored(a: Actor, by: Actor | undefined) {
    const p = this.players.get(a.id)
    if (!p) return
    const f = this.fields.get(p.place),
      killer = by?.player ? this.players.get(by.id) : undefined
    this.vacate(p)
    for (const o of f?.actors.values() ?? [])
      if (o.captive === p.id) ((o.captive = undefined), (o.held = 'none'))
    p.by =
      by === a
        ? 'Your own blast'
        : (by?.name ??
          (by ? names[by.kind] : undefined) ??
          (p.place.startsWith('planet:') ? 'The planet itself' : 'An accident'))
    for (const q of this.players.values())
      if (q !== p && q.profile && this.allied(p, q) && q.place === p.place)
        this.note(q.id, `${p.name} is down and needs help`, 'bad')
    if (killer?.profile && killer !== p) this.pay(killer, 60, p.name + ' is down', 15)
  }
  // Back on your feet at the home station, or through the door where sides are chosen.
  private revive(p: Player, again: boolean) {
    const a = p.actor
    p.diedAt = undefined
    p.by = undefined
    a.down = 0
    a.dead = false
    a.hp = a.max
    this.coolGun(p)
    if (!again) {
      p.profile!.credits = Math.max(0, p.profile!.credits - 50)
      return this.home(p)
    }
    this.persist(p)
    this.vacate(p)
    this.recall(p)
    this.fields.get(p.place)?.actors.delete(p.id)
    const own = this.shipOf(p.own)
    if (own) this.scrap(own)
    this.crews.leave(p.id)
    Object.assign(p, { place: '', ship: undefined, own: undefined, profile: undefined, captives: [] })
    p.heat.clear()
    p.tp++
    this.hello(p)
  }
  private coolGun(p: Player) {
    p.hot = 0
    p.vent = undefined
  }
  // The weapon a player put down comes back to them when they leave.
  private recall(p: Player) {
    if (!p.item) return
    this.fields.get(p.place)?.items.delete(p.item)
    p.item = undefined
  }
  private startVent(p: Player, len: number) {
    const lo = 0.42 + this.random() * 0.22
    p.vent = { at: this.time, len, lo, hi: lo + 0.15, tried: false }
    const f = this.fields.get(p.place)
    if (f) f.play(p.actor, 'reload', len)
  }
  private felt(s: Ship, n: number, by?: string) {
    if (!s.owner) return
    const from = by ? this.shipOf(by) : undefined
    for (const p of this.players.values())
      if (p.ship === s.id)
        this.hooks.emit(
          {
            type: 'hurt',
            x: r1(from?.f.x ?? s.f.x),
            y: r1(from?.f.y ?? s.f.y),
            z: r1(from?.f.z ?? s.f.z),
            n: Math.round(n),
          },
          p.id,
        )
  }
  private shipDown(s: Ship, by: string | undefined, sky: Sky) {
    const from = by ? sky.ships.get(by) : undefined,
      killer = from?.owner ? this.players.get(from.owner) : undefined
    for (const p of this.players.values())
      if (p.ship === s.id) {
        this.note(p.id, 'Your escape pod made it out', 'bad', 'Ship lost')
        if (p.own === s.id) {
          const fee = Math.min(p.profile!.credits, Math.round(60 + hulls[s.hull].price * 0.02))
          p.profile!.credits -= fee
          p.profile!.cargo = 0
          p.captives = []
        }
        this.crash(p, s)
      }
    this.fields.delete('ship:' + s.id)
    // A lost convoy is replaced by the next one.
    for (const j of Object.values(this.jobs).flat())
      if (
        j.steps[j.now]?.k === 'loot' &&
        s.tag === j.id &&
        ![...sky.ships.values()].some((o) => o !== s && o.tag === j.id && hulls[o.hull].deck)
      )
        j.spawned = false
    if (!killer?.profile) return
    const f = killer.profile.faction,
      big = s.ai === 'capital'
    killer.profile.stats.ships = (killer.profile.stats.ships ?? 0) + 1
    if (s.owner || this.foes(s, from!) || war(f, s.side))
      this.pay(killer, big ? 2500 : s.ai === 'raid' || s.ai === 'patrol' ? 85 : 30, s.name, big ? 400 : 18)
    this.advance(f, 'kill:' + s.side, undefined)
    if (s.tag?.startsWith('mark')) {
      // The target is gone, but the client pays half for proof.
      const j = this.jobs[f].find((o) => o.tag === s.tag)
      if (j) {
        j.pay = Math.round(j.pay / 2)
        j.now = j.steps.length - 1
        j.steps[j.now].need = 1
        this.side(f, 'Target destroyed. The client pays half', 'info')
        this.advance(f, j.steps[j.now].k, j.steps[j.now].data)
      }
    }
    if (f === 'republic' && s.side === 'free' && !s.story?.guilty) {
      killer.profile.credits = Math.max(0, killer.profile.credits - 250)
      this.note(killer.id, 'You destroyed a civilian ship. 250 credits fine', 'bad')
    }
  }
  private crash(p: Player, s: Ship) {
    p.ship = undefined
    if (p.own === s.id) {
      p.own = undefined
      this.berth(p)
    }
    this.home(p)
    // Nobody survives the blast, so the choice comes before the station does.
    this.fields.get(p.place)?.actors.delete(p.id)
    p.actor.dead = true
    p.diedAt = this.time
    p.by = `${s.name} exploded`
  }
  // ---- Actions ----
  action(id: string, raw: unknown) {
    const p = this.players.get(id)
    if (!p || !raw || typeof raw !== 'object' || Array.isArray(raw) || this.over) return
    const d = raw as Dict
    if (d.type === 'hello') return this.hello(p)
    if (d.type === 'enlist') {
      if (!p.profile) this.enlist(p, d)
      return
    }
    if (!p.profile || p.beam) return
    const a = p.actor
    if (p.diedAt !== undefined) {
      if (this.time - p.diedAt < 1) return
      if (d.type === 'respawn' || d.type === 'reenlist') this.revive(p, d.type === 'reenlist')
      return
    }
    switch (d.type) {
      case 'move':
        return this.move(p, d)
      case 'fly':
        return this.pilot(p, d)
      case 'drive':
        return this.drive(p, d)
      case 'turret': {
        const s = this.shipOf(p.ship),
          n = p.seat?.startsWith('gun:') ? +p.seat.slice(4) : -1,
          t = s?.turrets[n]
        if (!s || !t || !Array.isArray(d.d)) return
        const v = this.dir(d.d)
        if (!v) return
        const l = back(s.f.q, ...v)
        t.yaw = Math.atan2(-l[0], -l[2])
        t.pitch = Math.asin(clamp(l[1], -1, 1))
        p.fire = d.f === true
        if (p.fire && !s.parked && !s.docked && !s.jump) this.skies.get(this.sectorOf(s))!.turret(s, n, v, 1)
        return
      }
      case 'stand':
        if (p.seat && p.ship) {
          const s = this.shipOf(p.ship)
          if (s && !hulls[s.hull].deck) return s.docked ? this.disembark(p, s) : undefined
          for (const t of s?.turrets ?? []) if (t.by === p.id) t.by = undefined
          if (p.seat === 'pilot' && s) s.f.thr = 0
          p.seat = undefined
          p.tp++
        } else if (a.car) this.leaveCar(p)
        else this.unrest(p)
        return
      case 'fire':
        return this.shoot(p, d)
      case 'vent': {
        const v = p.vent
        if (v) {
          // The second press is a small test of timing.
          const k = (this.time - v.at) / v.len
          if (v.tried || k < 0.12) return
          v.tried = true
          const ok = k > v.lo - 0.04 && k < v.hi + 0.06
          if (ok) this.coolGun(p)
          else v.len += 0.45
          return this.hooks.emit({ type: 'cooled', ok }, p.id)
        }
        if (this.busy(p) || p.hot < 0.08 || !a.tool || a.tool === 'saber') return
        return this.startVent(p, guns[a.tool].vent * (0.35 + 0.5 * p.hot))
      }
      case 'respawn':
      case 'reenlist':
        return
      case 'helmet':
        if (this.busy(p)) return
        p.bare = d.on !== true
        return this.fields.get(p.place)?.play(a, 'interact', 0.5)
      case 'putdown': {
        const f = this.fields.get(p.place)
        if (!f || !a.tool || p.seat || a.car || this.busy(p) || p.rest) return
        const to = f.terrain.slide(
            a,
            { x: a.x - Math.sin(a.yaw) * 0.7, z: a.z - Math.cos(a.yaw) * 0.7 },
            0.2,
            1,
          ),
          id = 'item' + ++this.itemN
        f.items.set(id, {
          id,
          tool: a.tool,
          x: to.x,
          y: f.terrain.floor(to.x, to.z, a.y + 1),
          z: to.z,
          yaw: a.yaw + 1.2,
          by: p.id,
        })
        p.item = id
        a.tool = null
        a.drawn = false
        p.block = false
        this.coolGun(p)
        return f.play(a, 'interact', 0.7)
      }
      case 'rest':
        return this.takeRest(p, d)
      case 'crewmake':
        return void this.crews.make(p.id, this.shipName(d.name))
      case 'crewjoin':
        return this.crews.join(p.id, str(d.id))
      case 'crewanswer':
        return this.crews.answer(p.id, str(d.id), d.ok === true)
      case 'crewkick':
        return this.crews.kick(p.id, str(d.id))
      case 'crewleave':
        return this.crews.leave(p.id)
      case 'crewopen':
      case 'crewname': {
        const c = this.crews.of(p.id)
        if (c?.captain !== p.id) return
        if (d.type === 'crewopen') c.open = d.on === true
        else c.name = this.shipName(d.name) || c.name
        return
      }
      case 'swing': {
        if (this.busy(p) || a.tool !== 'saber' || p.seat || a.car || this.time < p.swingAt) return
        const n = clamp(Math.floor(fin(d.n, 1, 3, 1)), 1, 3)
        p.swingAt = this.time + 0.3
        a.drawn = true
        const f = this.field(p.place)
        f.play(a, ('swing' + n) as 'swing1', 0.42)
        f.swing(a, n)
        return
      }
      case 'block':
        p.block = d.on === true && a.tool === 'saber'
        if (p.block) a.drawn = true
        return
      case 'draw':
        a.drawn = d.on === true
        return
      case 'power':
        return this.power(p, d.i === 1 ? 1 : 0, d.on === true)
      case 'hold': {
        const key = str(d.key)
        if (!key || d.on !== true) return void (p.hold = undefined)
        if (p.hold?.key === key || a.down > 0) return
        const need = this.offer(p, key)
        if (need !== undefined)
          p.hold = {
            key,
            t: 0,
            miss: 0,
            need: isForce(p.profile.role) && key.startsWith('spot:vault') ? need * 0.7 : need,
          }
        return
      }
      case 'hail':
        return this.hail(p, str(d.ship))
      case 'verdict':
        return this.verdict(p, d.v === 'arrest')
      case 'endcheck':
        p.check = undefined
        return
      case 'lock':
        p.lock = this.shipOf(str(d.ship)) ? str(d.ship) : undefined
        p.lockAt = this.time
        return
      case 'missile': {
        const s = this.shipOf(p.ship),
          t = this.shipOf(p.lock)
        if (p.seat !== 'pilot' || !s || !t || this.time - p.lockAt < 1 || s.parked) return
        const sky = this.skies.get(this.sectorOf(s))!
        if (
          sky.ships.has(t.id) &&
          t.id !== s.id &&
          Math.hypot(t.f.x - s.f.x, t.f.y - s.f.y, t.f.z - s.f.z) < 2600
        )
          sky.launch(s, t)
        return
      }
      case 'repair': {
        const s = this.shipOf(p.ship)
        if (p.seat !== 'pilot' || !s || this.time < s.repairAt || s.hp >= s.spec.hp) return
        s.repairAt = this.time + 55
        s.hp = Math.min(s.spec.hp, s.hp + s.spec.hp * 0.3)
        this.mend(s)
        return this.note(p.id, 'The repair droid patched the hull', 'good')
      }
      case 'jump':
        return this.jump(p, str(d.to))
      case 'nojump': {
        const s = this.shipOf(p.ship)
        if (p.seat === 'pilot' && s?.jump?.stage === 0) s.jump = undefined
        return
      }
      case 'job':
        return this.takeJob(p, str(d.id))
      case 'dropjob': {
        const f = p.profile.faction,
          j = this.jobs[f].find((o) => o.id === str(d.id))
        if (!j) return
        this.jobs[f] = this.jobs[f].filter((o) => o !== j)
        for (const q of this.players.values()) if (q.track === j.id) q.track = this.jobs[f][0]?.id
        return this.side(f, `${p.name} dropped ${j.title}`, 'info')
      }
      case 'track':
        if (this.jobs[p.profile.faction].some((j) => j.id === d.id)) p.track = str(d.id)
        return
      case 'board':
        this.stock(p.profile.faction)
        return this.hooks.emit(
          { type: 'board', jobs: this.offers[p.profile.faction].map(this.jobView) },
          p.id,
        )
      case 'look': {
        if (this.time < p.looked) return
        p.looked = this.time + 0.4
        p.profile.look = cleanLook(d.look, p.profile.role, p.profile.faction)
        p.profile.gear = this.cleanGear(d, p.profile.role)
        this.recall(p)
        a.tool = p.profile.gear.tool
        this.broadcastLook(p)
        this.tell(p)
        return this.persist(p)
      }
      case 'yard':
        return this.yard(p, d)
      case 'shop':
        return this.shop(p, str(d.item))
      case 'crew': {
        const q = this.players.get(str(d.id)),
          s = q && this.shipOf(q.own)
        if (!q?.profile || q === p || !s || !hulls[s.hull].deck) return
        if (!this.welcome(p, q)) return this.note(p.id, 'Ask to join their crew first', 'info')
        return this.visit(p, s)
      }
      case 'emote': {
        const e = (['wave', 'cheer', 'dance', 'hail'] as const).find((v) => v === d.e)
        if (e && !p.seat && !a.car && !this.busy(p)) this.field(p.place).play(a, e, e === 'dance' ? 6 : 2)
        return
      }
      case 'giveup':
        if (a.down > 0) this.fields.get(p.place)?.die(a)
        return
      default:
    }
  }
  private hello(p: Player) {
    const kept = this.doc.players[p.id]
    this.hooks.emit({ type: 'profile', profile: p.profile ?? kept ?? null }, p.id)
    for (const q of this.players.values()) this.broadcastLook(q, p.id)
    for (const k of this.skies.values())
      for (const s of k.ships.values())
        if (s.owner) this.hooks.emit({ type: 'fit', id: s.id, fit: s.fit }, p.id)
  }
  private dir(v: unknown[]): V3 | undefined {
    const [x, y, z] = [fin(v[0], -1, 1), fin(v[1], -1, 1), fin(v[2], -1, 1)],
      l = Math.hypot(x, y, z)
    return l > 0.5 ? [x / l, y / l, z / l] : undefined
  }
  private busy(p: Player) {
    const a = p.actor
    return (
      a.down > 0 || a.dead || a.held !== 'none' || a.stun > (this.fields.get(p.place)?.time ?? 0) || !!p.beam
    )
  }
  calm(p: Player) {
    return this.time - p.hurtAt > 5
  }
  private cleanGear(d: Dict, role: Role): Profile['gear'] {
    const r = roles[role],
      tool = r.tools.find((t) => t === d.tool) ?? r.tools[0],
      want = Array.isArray(d.powers) ? d.powers : [],
      one = r.powers.find((x) => x === want[0]) ?? r.powers[0],
      two = r.powers.find((x) => x === want[1] && x !== one) ?? r.powers.find((x) => x !== one)!
    return { tool, powers: [one, two] }
  }
  private cleanFit(v: unknown, f: Faction): Fit {
    const o = (v && typeof v === 'object' ? v : {}) as Dict,
      hull = fleet(f).find((h) => h === o.hull) ?? fleet(f)[0],
      base = fitFor(hull, f),
      l = (o.levels ?? {}) as Dict
    for (const u of upgradeIds) base.levels[u] = Math.floor(fin(l[u], 0, maxLevel))
    if (typeof o.gun === 'string' && o.gun in shipGuns) base.gun = o.gun as ShipGun
    base.paint = this.cleanPaint(o.paint, base.paint)
    base.name = this.shipName(o.name) || base.name
    return base
  }
  private shipName = (v: unknown) =>
    typeof v === 'string'
      ? v
          .replace(/[^\p{L}\p{N} .'-]/gu, '')
          .trim()
          .slice(0, 22)
      : ''
  private cleanPaint(v: unknown, base: Paint): Paint {
    const o = (v && typeof v === 'object' ? v : {}) as Dict,
      c = (k: string, d: number) => Math.floor(fin(o[k], 0, 0xffffff, d))
    return {
      base: c('base', base.base),
      second: c('second', base.second),
      accent: c('accent', base.accent),
      glow: c('glow', base.glow),
      pattern: patterns.find((p) => p === o.pattern) ?? base.pattern,
      wear: fin(o.wear, 0, 1, base.wear),
      decal: Math.floor(fin(o.decal, 0, 8, base.decal)),
    }
  }
  private move(p: Player, d: Dict) {
    const a = p.actor,
      f = this.fields.get(p.place)
    if (!f || d.tp !== p.tp || a.car || (p.seat && p.ship)) return
    a.yaw = fin(d.yaw, -1e4, 1e4)
    a.pitch = fin(d.pitch, -1.55, 1.55)
    const flags = fin(d.f, 0, 0xffff)
    a.crouch = !!(flags & F.crouch)
    a.aim = !!(flags & F.aim)
    a.air = !!(flags & F.air)
    a.jet = !!(flags & F.jet) && p.profile!.role === 'hunter'
    a.speed = fin(d.s, 0, 40)
    a.dir = fin(d.m, -4, 4)
    if (a.held !== 'none' || a.dead || p.rest) return
    const x = fin(d.x, -3000, 3000, a.x),
      y = fin(d.y, -400, 900, a.y),
      z = fin(d.z, -3000, 3000, a.z),
      dt = Math.min(1, this.time - p.movedAt),
      far = Math.hypot(x - a.x, z - a.z),
      limit = a.down > 0 ? 1.3 * dt + 0.5 : 30 * dt + 3.5
    if (far > limit || y - a.y > 24 * dt + 3) {
      p.tp++
      p.movedAt = this.time
      return
    }
    p.movedAt = this.time
    if (!f.planet && f.terrain.slide({ x: a.x, y: a.y, z: a.z }, { x, z }, 0.12, 1.5).x !== x && far > 1.5)
      return void p.tp++
    a.x = x
    a.z = z
    const floor = f.terrain.floor(x, z, Math.max(y, a.y) + 1)
    a.y = Math.max(y, f.planet ? Math.min(floor, ground(f.planet).height(x, z)) - 0.3 : 0)
  }
  private pilot(p: Player, d: Dict) {
    const s = this.shipOf(p.ship)
    if (!s || p.seat !== 'pilot' || d.tp !== p.tp || s.parked || s.docked || s.dying || s.jump?.stage === 1)
      return
    const dt = Math.min(1, this.time - p.movedAt),
      f = s.f,
      x = fin(d.x, -2e4, 2e4, f.x),
      y = fin(d.y, -2e4, 2e4, f.y),
      z = fin(d.z, -2e4, 2e4, f.z)
    p.movedAt = this.time
    if (Math.hypot(x - f.x, y - f.y, z - f.z) > s.spec.boost * 1.5 * dt + 90) return void p.tp++
    f.x = x
    f.y = y
    f.z = z
    if (Array.isArray(d.q)) {
      const q = d.q.slice(0, 4).map((v) => fin(v, -1, 1)) as Quat
      if (q.length === 4 && Math.hypot(...q) > 0.5) f.q = unit(q)
    }
    if (Array.isArray(d.v)) {
      const top = s.spec.boost * 1.3
      f.vx = fin(d.v[0], -top, top)
      f.vy = fin(d.v[1], -top, top)
      f.vz = fin(d.v[2], -top, top)
    }
    f.thr = fin(d.t, 0, 1)
    f.fuel = fin(d.fuel, 0, s.spec.fuel)
    f.roll = d.r === true ? rollTime : 0
    s.boost = d.b === true
    const knock = fin(d.hit, 0, 60)
    const sky = this.skies.get(this.sectorOf(s))!
    if (knock > 2) sky.hurt(s, knock)
    if (d.f === true && Array.isArray(d.d)) {
      const v = this.dir(d.d)
      if (v) sky.shoot(s, v)
    }
  }
  private drive(p: Player, d: Dict) {
    const f = this.fields.get(p.place),
      c = p.actor.car ? f?.cars.get(p.actor.car) : undefined
    if (!f || !c) return
    p.actor.yaw = fin(d.look, -1e4, 1e4)
    p.actor.pitch = fin(d.pitch, -1.5, 1.5)
    if (c.riders[0] !== p.id || d.tp !== p.tp) return
    const v = vehicles[c.kind],
      dt = Math.min(1, this.time - c.at),
      x = fin(d.x, -1250, 1250, c.x),
      y = fin(d.y, -400, 900, c.y),
      z = fin(d.z, -1250, 1250, c.z)
    c.at = this.time
    if (Math.hypot(x - c.x, z - c.z) > v.speed * 2.1 * dt + 4) return void p.tp++
    c.x = x
    c.z = z
    c.y = Math.max(y, ground(f.planet!).height(x, z) - 0.5)
    c.yaw = fin(d.yaw, -1e4, 1e4)
    c.speed = fin(d.s, -v.speed, v.speed * 1.8)
    c.turn = fin(d.w, -3, 3)
    if (d.hit === true) f.wreck(c, 18)
    // Running people over works, for better or worse.
    if (Math.abs(c.speed) > 12)
      for (const o of f.near(c.x, c.z, v.radius + 0.6, (o) => !o.car && !o.dead && Math.abs(o.y - c.y) < 2)) {
        if (o.player && !this.rival(p.id, o.id)) continue
        f.harm(o, Math.abs(c.speed) * 2.4, p.actor)
        f.knock(o, -Math.sin(c.yaw), 0.5, -Math.cos(c.yaw), 11)
      }
  }
  private leaveCar(p: Player) {
    const f = this.field(p.place),
      c = f.cars.get(p.actor.car!)
    p.actor.car = undefined
    if (c) {
      c.riders = c.riders.filter((r) => r !== p.id)
      if (!c.riders.length) c.speed = 0
      const r = vehicles[c.kind].radius + 0.9,
        to = f.terrain.slide(
          { x: c.x, y: c.y, z: c.z },
          { x: c.x - Math.cos(c.yaw) * r, z: c.z + Math.sin(c.yaw) * r },
          0.35,
          1.8,
        )
      p.actor.x = to.x
      p.actor.z = to.z
      p.actor.y = f.terrain.floor(to.x, to.z, c.y + 2)
    }
    p.tp++
  }
  private unrest(p: Player) {
    if (!p.rest) return
    // Getting up from a bench ends one step in front of it.
    const a = p.actor,
      f = this.fields.get(p.place)
    if (p.rest === 'bench' && f) {
      const to = f.terrain.slide(
        { x: a.x, y: a.y, z: a.z },
        { x: a.x - Math.sin(a.yaw) * 0.45, z: a.z - Math.cos(a.yaw) * 0.45 },
        0.3,
        1.8,
      )
      a.x = to.x
      a.z = to.z
    }
    p.rest = undefined
    p.seatN = undefined
    p.tp++
  }
  private takeRest(p: Player, d: Dict) {
    const a = p.actor,
      f = this.fields.get(p.place)
    if (!f || p.seat || a.car || this.busy(p) || a.air || !this.calm(p)) return
    if (d.at === 'bench') {
      const [kind, id] = p.place.split(':'),
        n = Math.floor(fin(d.n, 0, 999, -1)),
        deck =
          kind === 'station'
            ? decks[id as StationId]
            : kind === 'ship'
              ? decks[hulls[this.shipOf(id)!.hull].deck!]
              : undefined,
        seat = deck?.seats?.[n]
      if (!seat || Math.hypot(seat.x - a.x, seat.z - a.z) > 2.4) return
      for (const q of this.players.values()) if (q !== p && q.place === p.place && q.seatN === n) return
      a.x = seat.x
      a.z = seat.z
      a.yaw = seat.yaw
      p.seatN = n
      p.rest = 'bench'
    } else p.rest = 'floor'
    a.speed = 0
    a.drawn = false
    p.block = false
    p.tp++
  }
  // The ship you would like to be on: the captain's in a crew, otherwise your own while it is away from you.
  private ride(p: Player): Ship | undefined {
    const c = this.crews.of(p.id),
      s = this.shipOf(c && c.captain !== p.id ? this.players.get(c.captain)?.own : p.own)
    if (!s || s.id === p.ship || s.dying || !hulls[s.hull].deck) return
    if (s.owner === p.id && s.docked) return
    return s
  }
  // Beam aboard a ship, wherever it is.
  private visit(p: Player, s: Ship) {
    if (s.jump) return this.note(p.id, 'Wait until the jump is over', 'info')
    if (!this.calm(p)) return this.note(p.id, 'Not while you are under fire', 'bad')
    const mine = this.shipOf(p.own)
    if (mine && p.ship === mine.id) mine.parked = true
    if (s.owner && s.owner !== p.id) this.note(s.owner, `${p.name} beams aboard your ship`, 'info')
    return this.beamTo(p, 'ship:' + s.id)
  }
  // Down the ramp of a ship that stands in a hangar.
  private disembark(p: Player, s: Ship) {
    const { st, pad } = s.berth!,
      at = decks[st].pads?.[pad],
      o = decks[st].spawn[0],
      n = [...this.players.keys()].indexOf(p.id)
    if (at)
      this.put(
        p,
        'station:' + st,
        at.board.x + Math.cos(n * 1.3) * 0.5,
        at.board.z + Math.sin(n * 1.3) * 0.5,
        Math.atan2(-(at.board.x - at.x), -(at.board.z - at.z)),
      )
    else this.put(p, 'station:' + st, o.x, o.z, o.yaw)
  }
  private shoot(p: Player, d: Dict) {
    const a = p.actor,
      f = this.fields.get(p.place),
      v = Array.isArray(d.d) ? this.dir(d.d) : undefined
    if (!f || !v || this.busy(p) || p.block) return
    const c = a.car ? f.cars.get(a.car) : undefined
    if (c) {
      // Mounted guns belong to the driver, or to the second seat of a tank.
      const at = c.kind === 'tank' && c.riders.length > 1 ? 1 : 0
      if (!vehicles[c.kind].guns || c.riders[at] !== p.id || this.time < p.swingAt) return
      const heavy = c.kind === 'tank'
      p.swingAt = this.time + (heavy ? 1.5 : 0.16)
      const o = { x: c.x + v[0] * 2.4, y: c.y + (heavy ? 2.2 : 0.9), z: c.z + v[2] * 2.4 }
      if (heavy) {
        f.bolts.push({
          ...o,
          dx: v[0],
          dy: v[1],
          dz: v[2],
          speed: 105,
          left: f.terrain.ray(o.x, o.y, o.z, ...v, 240),
          damage: 130,
          by: a.id,
          side: a.side,
          color: 0xffd060,
          blast: 6,
        })
        f.fx.push(['b', o.x, o.y, o.z, ...v, 105, 240, 0xffd060, a.id])
      } else f.shoot(a, ...v, 'rifle', 1, o)
      return
    }
    if (p.seat || p.rest || a.tool === 'saber' || !a.tool || p.vent) return
    const g = guns[a.tool as Exclude<Tool, 'saber'>]
    if (p.shots < 1) return
    p.shots--
    p.firedAt = this.time
    p.hot = Math.min(1, p.hot + g.heat * (1 - 0.1 * (p.profile!.stats.stash ?? 0)))
    a.drawn = true
    const o = {
      x: fin(d.x, a.x - 1.6, a.x + 1.6, a.x),
      y: fin(d.y, a.y, a.y + 2.6, a.y + 1.4),
      z: fin(d.z, a.z - 1.6, a.z + 1.6, a.z),
    }
    f.shoot(a, ...v, a.tool as Exclude<Tool, 'saber'>, 1 + rankOf(p.profile!.xp) * 0.02, o)
    if (p.hot > 0.995) {
      p.hot = 1
      this.startVent(p, g.vent)
    }
  }
  private power(p: Player, i: 0 | 1, on: boolean) {
    const f = this.fields.get(p.place)
    if (!on) return void (p.using[i] = false)
    if (!f || this.busy(p) || p.seat || p.actor.car) return
    const k = p.profile!.gear.powers[i],
      spec = powers[k]
    if (spec.hold) return void (p.using[i] = true)
    if (this.time < p.cool[i] || p.energy < spec.cost) return
    if (f.cast(p.actor, k)) {
      p.cool[i] = this.time + spec.cool
      p.energy -= spec.cost
      p.actor.drawn = true
    }
  }
  private hail(p: Player, id: string) {
    const s = this.shipOf(p.ship),
      t = this.shipOf(id)
    if (
      !s ||
      !t ||
      s === t ||
      t.owner ||
      this.sectorOf(s) !== this.sectorOf(t) ||
      !['trade', 'mark'].includes(t.ai ?? '') ||
      t.disabled ||
      t.held
    )
      return
    if (Math.hypot(t.f.x - s.f.x, t.f.y - s.f.y, t.f.z - s.f.z) > 1900)
      return this.note(p.id, 'Too far away to hail. Get within 1,900 m', 'info')
    if (this.time < p.noteAt) return
    p.noteAt = this.time + 2.5
    if (t.inspected) return this.note(p.id, `${t.name}: "You already checked us, officer."`, 'info')
    const weak = t.shield <= 0 && t.hp < t.spec.hp * 0.6,
      r = this.random()
    if (p.profile!.faction === 'republic' && t.ai === 'trade') {
      if (!t.story?.guilty || r < 0.5) {
        t.held = true
        return this.note(
          p.id,
          `${t.name}: "Cutting engines. Come aboard." Get within 420 m and hold E`,
          'good',
        )
      }
      t.grudge.set(s.id, this.skies.get(this.sectorOf(t))!.time + 50)
      if (r < 0.75)
        return this.note(
          p.id,
          `${t.name}: "No time, sorry!" They are running. Shoot out their engines`,
          'bad',
        )
      this.skies.get(this.sectorOf(t))!.spawnRaid('pirate', 3, [t.f.x + 500, t.f.y + 120, t.f.z + 500], s.id)
      return this.note(p.id, `${t.name}: "Friends? We have company." Raiders incoming`, 'bad')
    }
    if (weak || r < 0.12) {
      t.held = true
      return this.note(p.id, `${t.name}: "Stop shooting! Take what you want." Hold E to board`, 'good')
    }
    t.grudge.set(s.id, this.skies.get(this.sectorOf(t))!.time + 60)
    this.note(p.id, `${t.name}: "Come and get it." Damage them until they drift`, 'bad')
  }
  private verdict(p: Player, arrest: boolean) {
    const s = this.shipOf(p.check)
    if (!s?.story || s.inspected || p.place !== 'ship:' + s.id) return
    const g = s.story.guilty,
      right = arrest === g,
      f = this.field(p.place),
      cap = [...f.actors.values()].find((a) => a.kind === 'captain' && !a.dead)
    s.inspected = true
    p.check = undefined
    const why = {
      none: 'Everything was in order.',
      photo: 'The face on the card belongs to somebody else.',
      permit: 'The permit expired.',
      cargo: 'The crates did not match the manifest.',
      name: 'The ship registry did not match the card.',
    }[s.story.flaw]
    this.hooks.emit({ type: 'verdict', right, text: why }, p.id)
    for (const q of this.crewOf(p)) {
      if (right)
        this.pay(q, arrest ? 240 : 110, arrest ? 'Smuggler caught' : 'Clean inspection', arrest ? 45 : 25)
      else if (arrest) q.profile!.credits = Math.max(0, q.profile!.credits - 90)
    }
    this.advance('republic', 'inspect')
    if (arrest && cap) {
      if (s.story.brave) {
        f.say(cap, 'You picked the wrong ship!', 0)
        for (const a of f.actors.values()) {
          if (a.player) continue
          if (a.kind === 'citizen') Object.assign(a, { kind: 'thug', tool: 'pistols', hp: 75, max: 75 })
          a.calm = false
          for (const q of this.crewOf(p)) a.grudge.set(q.id, f.time + 200)
        }
      } else {
        cap.held = 'cuffed'
        cap.heldUntil = 1e9
        cap.captive = p.id
        f.say(cap, g ? 'Fine. You got me.' : 'This is a mistake!', 0)
      }
    } else if (cap) f.say(cap, 'Safe lanes, officer.', 0)
  }
  private takeJob(p: Player, id: string) {
    const f = p.profile!.faction,
      j = this.offers[f].find((o) => o.id === id)
    if (!j) return
    if (this.jobs[f].length >= 4)
      return this.note(p.id, 'Your crew can carry four jobs. Finish or drop one first', 'info')
    this.offers[f] = this.offers[f].filter((o) => o !== j)
    this.jobs[f].push(j)
    p.track = j.id
    // Skip travel steps that are already true.
    const here = this.sectorFor(p)
    if (j.steps[0].k === 'sector' && j.steps[0].data === here) this.advance(f, 'sector', here)
    if (j.steps[0].k === 'land' && p.place === 'planet:' + j.steps[0].data)
      this.advance(f, 'land', j.steps[0].data)
    const t = j.town ? this.towns.get(j.town) : undefined
    if (t?.live) {
      const field = this.fields.get('planet:' + t.planet),
        town = this.townSpot(t)
      if (field && town) {
        this.sleep(field, t)
        this.populate(field, t, town)
      }
    }
    this.side(f, `${p.name} took the job: ${j.title}`, 'good')
    this.stock(f)
    this.hooks.emit({ type: 'board', jobs: this.offers[f].map(this.jobView) }, p.id)
  }
  private yard(p: Player, d: Dict) {
    const pr = p.profile!
    if (!p.place.startsWith('station:'))
      return this.note(p.id, 'Ships are refitted at a station shipyard', 'info')
    const spend = (n: number) => {
      if (pr.credits < n) return (this.note(p.id, `You need ${n} credits`, 'bad'), false)
      pr.credits -= n
      return true
    }
    const fit = pr.fits[pr.active]
    switch (d.do) {
      case 'hull': {
        const h = fleet(pr.faction).find((v) => v === d.hull)
        if (!h) return
        const have = pr.fits.findIndex((f) => f.hull === h)
        if (have >= 0) pr.active = have
        else if (spend(hulls[h].price)) {
          pr.fits.push(fitFor(h, pr.faction))
          pr.active = pr.fits.length - 1
          this.note(p.id, `${hulls[h].name} is yours`, 'good', 'New ship')
        } else return
        this.berth(p, p.place.slice(8) as StationId)
        break
      }
      case 'gun': {
        const g = str(d.gun) as ShipGun
        if (!(g in shipGuns) || fit.gun === g) return
        const key = fit.hull + ':' + g
        if (!pr.stats[key] && !spend(shipGuns[g].price)) return
        pr.stats[key] = 1
        fit.gun = g
        break
      }
      case 'upgrade': {
        const u = upgradeIds.find((v) => v === d.up)
        if (!u || fit.levels[u] >= maxLevel || !spend(upgradePrice(u, fit.levels[u]))) return
        fit.levels[u]++
        this.note(p.id, `${upgrades[u].name} upgraded to level ${fit.levels[u]}`, 'good')
        break
      }
      case 'paint':
        fit.paint = this.cleanPaint(d.paint, fit.paint)
        fit.name = this.shipName(d.name) || fit.name
        break
      default:
        return
    }
    const s = this.shipOf(p.own)
    if (s) {
      s.fit = pr.fits[pr.active]
      s.name = s.fit.name
      const k = this.skies.get(this.sectorOf(s))!.make(s.hull, s.side, [0, 0, 0], { fit: s.fit })
      s.spec = k.spec
      this.skies.get(this.sectorOf(s))!.ships.delete(k.id)
      s.hp = s.spec.hp
      s.shield = s.spec.shield
      this.hooks.emit({ type: 'fit', id: s.id, fit: s.fit })
    }
    this.tell(p)
    this.persist(p)
  }
  // The client keeps its own copy of the profile for menus and the wardrobe.
  private tell(p: Player) {
    this.hooks.emit({ type: 'profile', profile: p.profile ?? null }, p.id)
  }
  private shop(p: Player, item: string) {
    const pr = p.profile!,
      level = pr.stats[item] ?? 0,
      price = { armor: 350, cell: 300, stash: 250 }[item]
    if (!price || !p.place.startsWith('station:')) return
    if (level >= 3) return
    const cost = price * (level + 1)
    if (pr.credits < cost) return this.note(p.id, `You need ${cost} credits`, 'bad')
    pr.credits -= cost
    pr.stats[item] = level + 1
    p.actor.max = roles[pr.role].hp + 15 * (pr.stats.armor ?? 0)
    p.actor.hp = p.actor.max
    this.tell(p)
    this.note(p.id, 'Fitted. Looks good on you', 'good')
  }
  private jump(p: Player, to: string) {
    const s = this.shipOf(p.ship),
      goal = planetIds.find((v) => v === to)
    if (!s || p.seat !== 'pilot' || !goal || s.jump || s.parked || s.disabled) return
    const here = this.sectorOf(s)
    if (goal === here) return
    s.jump = { to: goal, t: 0, stage: 0 }
    for (const q of this.players.values())
      if (q.ship === s.id) this.note(q.id, `Hyperdrive charging. Course: ${planets[goal].name}`, 'info')
  }
  private mend(s: Ship) {
    const k = s.hp / s.spec.hp
    for (let i = 0; i < 4; i++) if (k > 0.3 + 0.18 * i) s.lost &= ~(1 << i)
    if (k > 0.95) s.lost = 0
    if (s.disabled && !s.dying) s.disabled = false
  }
  // ---- Using things ----
  // Returns the seconds a key needs, or undefined when it is not available to this player right now.
  private offer(p: Player, key: string): number | undefined {
    const a = p.actor,
      [kind, ...rest] = key.split(':'),
      id = rest.join(':'),
      s = this.shipOf(p.ship)
    if (p.diedAt !== undefined) return
    if (p.seat && p.ship) {
      if (!s || s.jump) return
      if (s.docked) return kind === 'launch' && p.seat === 'pilot' ? 0.8 : undefined
      const sky = this.skies.get(this.sectorOf(s))!,
        gap = (v: V3) => Math.hypot(v[0] - s.f.x, v[1] - s.f.y, v[2] - s.f.z)
      if (kind === 'gate') return gap(orbitGate) < orbitRange ? 1.1 : undefined
      if (kind === 'dock') {
        const st = stationOf(sky.id)
        return st && gap(stations[st].at) < dockRange ? 1 : undefined
      }
      if (kind === 'board') {
        const t = sky.ships.get(id)
        if (!t || t === s || t.dying || !hulls[t.hull].deck) return
        const o = t.owner ? this.players.get(t.owner) : undefined,
          open = t.disabled || t.held || (o && this.allied(p, o)) || (t.owner && t.hp < t.spec.hp * 0.18)
        return open && gap([t.f.x, t.f.y, t.f.z]) < 420 + hulls[t.hull].radius ? 1.2 : undefined
      }
      if (kind === 'signal') {
        const g = sector(sky.id).signals.find((v) => v.id === id)
        return g && gap(g.at) < 420 ? 1.6 : undefined
      }
      return
    }
    const f = this.fields.get(p.place)
    if (!f) return
    if (kind === 'beamup') return p.place.startsWith('planet:') && this.calm(p) ? 2.2 : undefined
    if (kind === 'car') {
      const c = f.cars.get(id)
      return c &&
        Math.hypot(c.x - a.x, c.z - a.z) < vehicles[c.kind].radius + 2.2 &&
        c.riders.length < vehicles[c.kind].seats
        ? 0.1
        : undefined
    }
    if (kind === 'actor') {
      const o = f.actors.get(id)
      if (!o || o === a || Math.hypot(o.x - a.x, o.z - a.z) > 3.2 || Math.abs(o.y - a.y) > 2.5 || o.dead)
        return
      if (o.down > 0) {
        if (o.player) return this.rival(p.id, o.id) ? undefined : 3
        return o.side === p.profile!.faction ? 2.4 : undefined
      }
      if (o.captive === p.id) return 0.4
      if (o.tag === 'patient' && o.hp < 40 && p.profile!.faction !== 'separatist') return 1.8
      if (o.tag === 'hostage') return p.profile!.faction === 'separatist' ? undefined : 1.4
      return this.grabbable(p, o) ? 1.1 : undefined
    }
    if (kind === 'item') {
      const o = f.items.get(id)
      return o && Math.hypot(o.x - a.x, o.z - a.z) < 2.2 && (o.tool !== 'saber' || isForce(p.profile!.role))
        ? 0.3
        : undefined
    }
    if (kind === 'ship') {
      const o = this.shipOf(id),
        st = p.place.slice(8) as StationId,
        pad = o?.berth?.st === st ? decks[st].pads?.[o.berth.pad] : undefined,
        owner = o?.owner ? this.players.get(o.owner) : undefined
      if (!o?.docked || !pad || !owner || !this.welcome(p, owner)) return
      if (!hulls[o.hull].deck && owner !== p) return
      return Math.hypot(pad.board.x - a.x, pad.board.z - a.z) < 7 ? 0.5 : undefined
    }
    if (kind === 'join') {
      const c = this.crews.list.get(id)
      return c && !c.members.includes(p.id) && !c.asks.includes(p.id) ? 0.5 : undefined
    }
    if (kind === 'ride') return this.ride(p) && this.calm(p) && !p.beam ? 1.5 : undefined
    if (kind === 'spot') {
      const o = this.spots(p.place).find((v) => v.id === id)
      if (
        !o ||
        Math.hypot(o.x - a.x, o.z - a.z) > (o.r ?? 2) + 0.9 ||
        (o.y !== undefined && Math.abs(o.y - a.y) > 4)
      )
        return
      return this.ready(p, o) ? needs[o.kind] : undefined
    }
  }
  private grabbable(p: Player, o: Actor) {
    if (o.down > 0) return false
    const f = p.profile!.faction
    if (beasts[o.kind] || o.essential || o.kind === 'bot' || o.kind === 'sentry') return false
    if (o.tag?.startsWith('mark'))
      return o.kind === 'citizen' || o.kind === 'captain'
        ? f !== 'republic'
        : o.held !== 'none' || o.hp < o.max * 0.35
    if (o.kind === 'captain') return o.held !== 'none' || o.hp < o.max * 0.5
    if (o.kind === 'citizen') return f === 'separatist'
    return f === 'hunter' && o.held === 'whip'
  }
  private ready(p: Player, o: Spot) {
    const pr = p.profile!,
      place = p.place,
      ship = place.startsWith('ship:') ? this.shipOf(place.slice(5)) : undefined,
      mine = ship?.owner
    if (
      ship &&
      !mine &&
      ['pilot', 'gunner', 'engine', 'wardrobe', 'map', 'brig', 'bunk', 'medbay', 'hold'].includes(o.kind)
    )
      return false
    if (o.kind === 'crate')
      return (
        !!ship &&
        !mine &&
        !(pr.faction === 'republic' && !ship.disabled ? ship.seen[o.n ?? 0] : ship.looted[o.n ?? 0])
      )
    if (o.kind === 'captain')
      return !!ship?.story && pr.faction === 'republic' && ship.held && !ship.inspected
    if (o.kind === 'crew') return false
    if (o.kind === 'secret' && ship) return !!ship.story?.secret && !ship.secretFound
    if (o.kind === 'engine') return !!ship && ship.hp < ship.spec.hp
    if (o.kind === 'brig')
      return p.captives.length > 0 || [...this.field(place).actors.values()].some((a) => a.captive === p.id)
    const t = o.id.includes(':') ? this.towns.get(o.id.split(':').slice(1, 3).join(':')) : undefined
    if (o.kind === 'beacon') return !!t && pr.faction !== 'hunter' && t.side !== pr.faction
    if (o.kind === 'vault') return !!t && pr.faction === 'hunter' && t.vaultAt < this.time
    if (o.kind === 'relay') {
      const bit = 1 << (+(o.id.split(':')[3] ?? 0) % 3)
      if (!t) return false
      return pr.faction === 'separatist'
        ? t.side !== 'separatist' && !(t.broken & bit)
        : pr.faction === 'republic' &&
            (!!(t.broken & bit) ||
              this.jobs.republic.some((j) => j.steps[j.now]?.k === 'fix' && j.steps[j.now].data === t.id))
    }
    if (o.kind === 'cage')
      return (
        !!t &&
        (t.cages > 0 && pr.faction !== 'separatist'
          ? true
          : p.captives.length > 0 || [...this.field(place).actors.values()].some((a) => a.captive === p.id))
      )
    if (o.kind === 'relic') return !pr.relics.includes(o.id)
    if (o.kind === 'speeder' || o.kind === 'patient') return false
    return true
  }
  private complete(p: Player, key: string) {
    const [kind, ...rest] = key.split(':'),
      id = rest.join(':'),
      a = p.actor,
      pr = p.profile!,
      fac = pr.faction,
      s = this.shipOf(p.ship)
    if (kind === 'launch' && s) return this.launch(s)
    if (kind === 'ship') {
      const o = this.shipOf(id)
      if (o) this.aboard(p, o)
      return
    }
    if (kind === 'join') return this.crews.join(p.id, id)
    if (kind === 'ride') {
      const o = this.ride(p)
      return o && this.visit(p, o)
    }
    if (kind === 'item') {
      const f = this.fields.get(p.place),
        o = f?.items.get(id)
      if (!f || !o) return
      f.items.delete(id)
      // Swapping leaves the old weapon where the new one was.
      const had = a.tool
      if (had) {
        const swap = { ...o, id: 'item' + ++this.itemN, tool: had, by: p.id }
        f.items.set(swap.id, swap)
      }
      for (const q of this.players.values()) if (q.item === id) q.item = undefined
      a.tool = o.tool
      this.coolGun(p)
      return f.play(a, 'interact', 0.5)
    }
    if (kind === 'gate' && s) {
      const planet = this.sectorOf(s),
        g = ground(planet),
        n = [...this.players.keys()].indexOf(p.id)
      if (!s.owner || s.owner === p.id || ![...this.players.values()].some((q) => q !== p && q.ship === s.id))
        s.parked = true
      return this.beamTo(
        p,
        'planet:' + planet,
        g.pad.x + Math.cos(n * 1.3) * (n ? 3 : 0),
        g.pad.z + Math.sin(n * 1.3) * (n ? 3 : 0),
        g.pad.yaw,
      )
    }
    if (kind === 'dock' && s) {
      const st = stationOf(this.sectorOf(s))!,
        d = decks[st],
        crew = [...this.players.values()].filter((q) => q.ship === s.id)
      if (st === 'concord' && fac === 'separatist')
        return this.note(p.id, 'Concord Ring denies docking. Try the Rusty Lantern', 'bad')
      if (st === 'synod' && fac === 'republic')
        return this.note(p.id, 'Iron Synod opens fire on Republic codes. Stay away', 'bad')
      if (s.owner) this.dockShip(s, st)
      crew.forEach((q, i) => {
        if (s.berth) return this.disembark(q, s)
        const o = d.spawn[i % d.spawn.length]
        this.put(q, 'station:' + st, o.x, o.z, o.yaw)
      })
      return
    }
    if (kind === 'board') {
      const t = this.shipOf(id)
      if (!t) return
      if (s && !s.turrets.some((v) => v.by && v.by !== p.id) && p.seat === 'pilot') s.parked = true
      return this.beamTo(p, 'ship:' + t.id)
    }
    if (kind === 'signal') {
      const sky = this.skies.get(this.sectorOf(s!))!,
        g = sector(sky.id).signals.find((v) => v.id === id)!,
        first = !pr.eggs.includes(id)
      this.hooks.emit({ type: 'lore', title: g.name, text: g.text, pay: first ? g.pay : 0 }, p.id)
      if (first) {
        pr.eggs.push(id)
        this.tell(p)
        this.pay(p, g.pay, g.name, 25)
      }
      if (!sky.scanned.has(fac + id)) {
        sky.scanned.add(fac + id)
        this.advance(fac, 'signal')
      }
      return
    }
    if (kind === 'beamup') {
      // Back to the ship that brought you, which may be the captain's.
      const back = this.shipOf(p.rode),
        host = back?.owner ? this.players.get(back.owner) : undefined,
        own =
          back && host && !back.dying && hulls[back.hull].deck && this.welcome(p, host)
            ? back
            : this.shipOf(p.own)
      if (!own) return
      const f = this.field(p.place)
      let n = 0
      for (const o of [...f.actors.values()])
        if (o.captive === p.id && Math.hypot(o.x - a.x, o.z - a.z) < 12) {
          p.captives.push({ name: o.name ?? 'Citizen', seed: o.seed, side: o.side, tag: o.tag })
          f.actors.delete(o.id)
          n++
        }
      if (n) this.advance(fac, 'beamed', undefined, n)
      else if (this.jobs[fac].some((j) => j.kind === 'heist' && j.steps[j.now]?.k === 'beamed'))
        this.advance(fac, 'beamed')
      return this.beamTo(p, 'ship:' + own.id)
    }
    const f = this.fields.get(p.place)
    if (!f) return
    if (kind === 'car') {
      const c = f.cars.get(id)
      if (!c || c.riders.length >= vehicles[c.kind].seats) return
      c.riders.push(p.id)
      c.at = this.time
      a.car = c.id
      a.x = c.x
      a.z = c.z
      p.tp++
      return
    }
    if (kind === 'actor') {
      const o = f.actors.get(id)
      if (!o) return
      if (o.down > 0) {
        f.lift(o, 0.5)
        if (!o.player) f.say(o, 'I owe you one!', 0)
        this.pay(p, 25, 'Helped ' + (o.name ?? 'a friend'), 15)
        return
      }
      if (o.captive === p.id) {
        o.captive = undefined
        o.held = 'none'
        return f.say(o, 'Thank you!', 0)
      }
      if (o.tag === 'patient' && o.hp < 40) {
        o.hp = o.max
        o.tag = 'healed'
        f.play(a, 'stim', 0.9)
        f.say(
          o,
          ['I can stand again!', 'Bless you, traveler.', 'It stopped hurting.'][
            Math.floor(this.random() * 3)
          ],
          0,
        )
        const t = this.towns.get(o.town!)
        if (t) t.sick = Math.max(0, t.sick - 1)
        this.pay(p, 20, 'Patient treated', 8)
        return this.advance(fac, 'heal', o.town)
      }
      if (o.tag === 'hostage') {
        const t = this.towns.get(o.town!)
        if (t) t.cages = Math.max(0, t.cages - 1)
        o.held = 'none'
        o.tag = undefined
        this.pay(p, 40, 'Hostage freed', 12)
        return f.say(o, 'You came for us!', 0)
      }
      if (!this.grabbable(p, o)) return
      o.captive = p.id
      o.held = 'cuffed'
      o.heldUntil = 1e9
      o.grudge.clear()
      o.foe = undefined
      o.drawn = false
      f.say(o, 'Do you know who I am?', 0)
      if (o.town) {
        const t = this.towns.get(o.town)
        if (t && t.side !== fac) this.warm(p, t.side, 60)
      }
      this.advance(fac, 'grab', o.tag?.startsWith('mark') ? o.tag : o.town)
      if (o.kind === 'captain') {
        const ship = this.shipOf(f.place.slice(5))
        if (ship?.tag) this.advance(fac, 'capture', ship.tag)
      }
      return
    }
    const spot = this.spots(p.place).find((v) => v.id === id)
    if (spot && this.ready(p, spot)) this.use(p, spot, f)
  }
  private use(p: Player, o: Spot, f: Field) {
    const pr = p.profile!,
      fac = pr.faction,
      a = p.actor,
      ship = this.shipOf(p.ship),
      open = (panel: string) => this.hooks.emit({ type: 'open', panel }, p.id),
      t = o.id.includes(':') ? this.towns.get(o.id.split(':').slice(1, 3).join(':')) : undefined
    switch (o.kind) {
      case 'pilot':
        return this.sit(p, 'pilot')
      case 'gunner':
        return this.sit(p, 'gun:' + (o.n ?? 0))
      case 'engine':
        ship!.hp = Math.min(ship!.spec.hp, ship!.hp + ship!.spec.hp * 0.09)
        this.mend(ship!)
        return f.play(a, 'interact', 0.6)
      case 'exit': {
        if (p.place.startsWith('station:')) {
          const own = this.shipOf(p.own)
          if (!own) return
          const st = p.place.slice(8) as StationId
          if (own.berth?.st === st && own.docked) return this.aboard(p, own)
          if ([...this.players.values()].some((q) => q.ship === own.id)) return this.visit(p, own)
          this.dockShip(own, st)
          return this.note(p.id, `${own.name} is landing on pad ${own.berth!.pad + 1}`, 'good')
        }
        if (ship?.docked) return this.disembark(p, ship)
        if (!ship) return
        if (ship.id === p.own)
          return this.note(p.id, 'Fly to a planet gate or a station to leave the ship', 'info')
        const own = this.shipOf(p.own)
        if (!own) return this.home(p)
        // Bring the prisoners along.
        for (const c of [...f.actors.values()])
          if (c.captive === p.id) {
            p.captives.push({ name: c.name ?? 'Prisoner', seed: c.seed, side: c.side, tag: c.tag })
            f.actors.delete(c.id)
          }
        if (!ship.owner && this.crewOf(p).length < 2) this.skies.get(this.sectorOf(ship))!.release(ship)
        return this.beamTo(p, 'ship:' + own.id)
      }
      case 'wardrobe':
      case 'map':
      case 'shipyard':
      case 'jobs':
      case 'shop':
      case 'arcade':
      case 'hangar':
        if (o.kind === 'jobs') {
          this.stock(fac)
          this.hooks.emit({ type: 'board', jobs: this.offers[fac].map(this.jobView) }, p.id)
        }
        return open(o.kind === 'hangar' ? 'shipyard' : o.kind)
      case 'bunk':
      case 'medbay':
        a.hp = a.max
        return this.note(p.id, 'You feel much better', 'good')
      case 'hold':
        return this.note(
          p.id,
          pr.cargo ? `${pr.cargo} crates of goods aboard. Sell them to a buyer` : 'The hold is empty',
          'info',
        )
      case 'bar':
        a.hp = a.max
        f.play(a, 'cheer', 1.6)
        return this.hooks.emit(
          {
            type: 'lore',
            title: o.label,
            text: o.text ?? 'It glows. It hums. It tastes like a thunderstorm and plums.',
            pay: 0,
          },
          p.id,
        )
      case 'stage':
        f.play(a, 'dance', 7)
        return
      case 'captain':
        p.check = ship!.id
        return open('check')
      case 'crate': {
        const n = o.n ?? 0
        f.play(a, 'interact', 0.6)
        if (fac === 'republic' && !ship!.disabled) ship!.seen[n] = true
        else {
          ship!.looted[n] = true
          pr.cargo = Math.min(12 + 6 * (pr.stats.stash ?? 0), pr.cargo + 1)
          this.pay(p, 35, 'Cargo taken', 6)
          this.advance(fac, 'loot')
        }
        return
      }
      case 'secret':
        if (ship) {
          ship.secretFound = true
          if (fac === 'republic')
            this.note(p.id, 'A hidden compartment full of contraband', 'good', 'Contraband')
          else {
            pr.cargo = Math.min(12 + 6 * (pr.stats.stash ?? 0), pr.cargo + 3)
            this.pay(p, 120, 'Hidden stash', 15)
          }
          return
        }
        return this.egg(p, o)
      case 'brig':
      case 'cage': {
        if (o.kind === 'cage' && t && t.cages > 0 && fac !== 'separatist') {
          for (const c of f.actors.values())
            if (c.town === t.id && c.tag === 'hostage')
              ((c.held = 'none'), (c.tag = undefined), f.say(c, 'We are free!', 0))
          const n = t.cages
          t.cages = 0
          for (const q of this.crewOf(p)) this.pay(q, 45 * n, `${n} hostages freed`, 12 * n)
          return this.advance(fac, 'free', t.id)
        }
        const led = [...f.actors.values()].filter((c) => c.captive === p.id),
          n = led.length + (o.kind === 'cage' ? p.captives.length : 0)
        const names = [...led.map((c) => c.tag), ...p.captives.map((c) => c.tag)]
        for (const c of led) f.actors.delete(c.id)
        if (o.kind === 'brig') {
          for (const c of led)
            p.captives.push({ name: c.name ?? 'Prisoner', seed: c.seed, side: c.side, tag: c.tag })
          return this.note(p.id, `${p.captives.length} in the cells`, 'info')
        }
        p.captives = []
        const job = this.jobs.hunter.find(
          (j) => j.steps[j.now]?.k === 'deliver' && j.steps[j.now].data === t?.id && names.includes(j.tag),
        )
        if (t && t.side === 'separatist' && fac === 'separatist') t.cages = Math.min(6, t.cages + n)
        if (job) return this.advance('hunter', 'deliver', t!.id)
        return this.pay(p, 90 * n, n > 1 ? `${n} captives handed over` : 'Captive handed over', 20 * n)
      }
      case 'beacon': {
        if (!t) return
        const town = this.townSpot(t)!,
          left = f.near(
            town.x,
            town.z,
            town.r + 15,
            (c) => !c.dead && c.tag === 'guard' && c.side !== fac,
          ).length
        if (left || t.guards > 0) return this.note(p.id, `${Math.max(left, t.guards)} defenders left`, 'bad')
        return this.flip(t, fac as 'republic' | 'separatist', p)
      }
      case 'vault': {
        if (!t) return
        t.vaultAt = this.time + 420
        this.warm(p, t.side, 110)
        for (const c of f.near(a.x, a.z, 120, (c) => c.town === t.id && c.tag === 'guard'))
          c.grudge.set(p.id, f.time + 90)
        const goods = this.jobs.hunter.some(
          (j) => j.steps[j.now]?.k === 'goods' && j.steps[j.now].data === t.id,
        )
        this.note(
          p.id,
          goods ? 'You have the goods. Get out' : 'The vault is open. Get out',
          'good',
          goods ? undefined : 'Alarm',
        )
        if (!goods) this.pay(p, 260, 'Vault cracked', 30)
        else pr.cargo++
        this.advance(fac, 'rob', t.id)
        return this.advance(fac, 'goods', t.id)
      }
      case 'relay': {
        const bit = 1 << (+(o.id.split(':')[3] ?? 0) % 3)
        if (!t) return
        f.play(a, 'interact', 0.8)
        if (fac === 'separatist') {
          t.broken |= bit
          f.blast(o.x, (o.y ?? a.y) + 1.5, o.z, 3, 20)
          this.warm(p, t.side, 60)
          this.pay(p, 45, 'Generator destroyed', 12)
          return this.advance(fac, 'break', t.id)
        }
        const used = 'fixed' + this.jobs.republic.find((j) => j.steps[j.now]?.data === t.id)?.id
        if (!(t.broken & bit) && pr.stats[used] && pr.stats[used] & bit)
          return this.note(p.id, 'This one runs again. Find the next', 'info')
        pr.stats[used] = (pr.stats[used] ?? 0) | bit
        t.broken &= ~bit
        this.pay(p, 35, 'Generator repaired', 12)
        return this.advance(fac, 'fix', t.id)
      }
      case 'buyer': {
        const mark = p.captives.filter((c) => c.tag?.startsWith('mark')),
          led = [...f.actors.values()].filter((c) => c.captive === p.id)
        let any = false
        if (this.jobs[fac].some((j) => j.steps[j.now]?.k === 'turnin') && (mark.length || led.length)) {
          p.captives = p.captives.filter((c) => !mark.includes(c))
          for (const c of led) f.actors.delete(c.id)
          this.advance(fac, 'turnin')
          any = true
        }
        if (t && this.jobs[fac].some((j) => j.steps[j.now]?.k === 'sell' && j.steps[j.now].data === t.id)) {
          this.advance(fac, 'sell', t.id)
          any = true
        }
        if (pr.cargo) {
          this.pay(p, pr.cargo * 70, `${pr.cargo} crates sold`, pr.cargo * 4)
          pr.cargo = 0
          any = true
        }
        if (!any) this.note(p.id, '"Come back when you have something for me."', 'info')
        return
      }
      case 'relic':
        pr.relics.push(o.id)
        this.tell(p)
        f.play(a, 'cheer', 1.4)
        this.hooks.emit(
          {
            type: 'lore',
            title: o.label,
            text: o.text ?? 'Old and warm to the touch. It remembers you.',
            pay: 250,
          },
          p.id,
        )
        return this.pay(p, 250, 'Relic ' + pr.relics.length + ' of 18', 60)
      case 'pad':
        return
      default:
        return this.egg(p, o)
    }
  }
  private egg(p: Player, o: Spot) {
    const first = !p.profile!.eggs.includes(o.id)
    if (first) {
      p.profile!.eggs.push(o.id)
      this.tell(p)
      this.pay(p, 50, o.label, 15)
    }
    this.hooks.emit({ type: 'lore', title: o.label, text: o.text ?? '', pay: first ? 50 : 0 }, p.id)
  }
  private flip(t: TownState, side: 'republic' | 'separatist', p?: Player) {
    const f = this.fields.get('planet:' + t.planet)
    t.side = side
    t.cap = 0
    t.hot = 0
    t.guards = side === 'separatist' ? 7 : 5
    if (side === 'republic') t.cages = 0
    if (f) {
      const town = this.townSpot(t)!
      for (const a of [...f.actors.values()])
        if (a.town === t.id && (a.tag === 'guard' || (side === 'republic' && a.tag === 'hostage')))
          f.actors.delete(a.id)
      if (t.live) for (let i = 1; i <= t.guards; i++) this.guard(f, t, town, i)
      f.fx.push([
        'x',
        town.beacon.x,
        f.terrain.floor(town.beacon.x, town.beacon.z, 400) + 9,
        town.beacon.z,
        0.1,
      ])
    }
    const text = side === 'republic' ? `${t.name} is free` : `${t.name} is under Separatist control`
    this.hooks.emit({
      type: 'note',
      text: `${text} (${planets[t.planet].name})`,
      tone: 'war',
      big: p ? text : undefined,
    })
    if (p) {
      for (const q of this.crewOf(p)) {
        this.pay(q, 300, text, 90)
        q.profile!.stats.towns = (q.profile!.stats.towns ?? 0) + 1
      }
      this.advance(side, 'take', t.id)
    }
    // Jobs about a town that already changed hands would never end.
    for (const k of ['republic', 'separatist'] as Faction[])
      this.jobs[k] = this.jobs[k].filter(
        (j) =>
          !(
            j.town === t.id &&
            ((j.kind === 'liberate' && side === 'republic') ||
              (j.kind === 'invade' && side === 'separatist') ||
              (j.kind === 'rescue' && side === 'republic'))
          ),
      )
    if (this.check()) this.finishWar()
  }
  count(side: Side) {
    let n = 0
    for (const t of this.towns.values()) if (t.side === side) n++
    return n
  }
  private check(): Faction | undefined {
    if (this.options.goal !== 'war' || this.over) return
    if (this.count('republic') >= 13) return 'republic'
    if (this.count('separatist') >= 11) return 'separatist'
    if (this.earned.hunter >= 20000) return 'hunter'
  }
  private finishWar() {
    const w = this.check()
    if (!w) return
    this.over = { winner: w, t: this.time }
    this.hooks.emit({
      type: 'note',
      text: `The ${factions[w].name} won the war`,
      tone: 'war',
      big: factions[w].name + ' victory',
    })
  }
  // ---- Time ----
  tick(dt: number) {
    this.time += dt
    this.beat++
    this.ahead()
    for (const p of this.players.values()) this.living(p, dt)
    for (const [id, s] of this.skies) {
      const used = [...this.players.values()].some((p) => p.ship && s.ships.has(p.ship))
      if (used) s.tick(dt)
      else if (this.beat % 600 === 0 && !s.players.length) this.skies.delete(id)
    }
    for (const [place, f] of this.fields) {
      const here = [...this.players.values()].filter((p) => p.place === place)
      if (here.length) {
        f.tick(dt)
        if (f.planet && this.beat % 30 === 0) this.manage(f, here)
      } else if (this.beat % 300 === 0) {
        if (f.planet) for (const t of this.towns.values()) if (t.planet === f.planet) t.live = false
        this.fields.delete(place)
      }
    }
    if (this.beat % 60 === 0) this.second()
    if (this.beat % 3 === 0) this.flush()
  }
  // One player's body, powers, beams and jumps.
  private living(p: Player, dt: number) {
    const pr = p.profile,
      a = p.actor
    if (!pr) return
    const f = this.fields.get(p.place)
    p.shots = Math.min(
      3,
      p.shots +
        dt *
          (a.tool && a.tool !== 'saber'
            ? guns[a.tool].rate * 1.12 * (a.boost > (f?.time ?? 0) ? 1.35 : 1)
            : 1),
    )
    if (p.vent) {
      if (this.time - p.vent.at >= p.vent.len) this.coolGun(p)
      else p.hot = Math.min(p.hot, 1 - (this.time - p.vent.at) / p.vent.len)
    } else if (p.hot && this.time - p.firedAt > 0.4) {
      const g = a.tool && a.tool !== 'saber' ? guns[a.tool].cool : 1
      p.hot = Math.max(0, p.hot - g * dt)
    }
    if (p.diedAt !== undefined) return
    if (p.rest && this.time - p.hurtAt < 0.1) this.unrest(p)
    const working = p.using[0] || p.using[1] || p.block
    if (!working && !a.jet) p.energy = Math.min(100, p.energy + dt * (13 + 4 * (pr.stats.cell ?? 0)))
    if (a.jet) p.energy = Math.max(0, p.energy - dt * 17)
    if (a.down <= 0 && this.time - p.hurtAt > 7) a.hp = Math.min(a.max, a.hp + dt * 9)
    if (f?.terrain.deep && a.down <= 0 && !a.car) {
      const deep = f.terrain.deep(a.x, a.y, a.z)
      if (deep) f.harm(a, (deep === 'lava' ? 55 : 7) * dt, undefined)
    }
    if (f)
      for (const i of [0, 1] as const) {
        if (!p.using[i]) continue
        const k = pr.gear.powers[i],
          spec = powers[k]
        if (this.busy(p) || p.energy < 2) p.using[i] = false
        else if (this.time > p.usedAt[i]) {
          p.usedAt[i] = this.time + 0.16
          p.energy = Math.max(0, p.energy - spec.cost * 0.16)
          f.cast(a, k)
        }
      }
    if (p.hold) {
      // A step too far or a late packet does not cost the whole hold.
      if (this.offer(p, p.hold.key) === undefined) {
        p.hold.miss += dt
        if (p.hold.miss > 0.45) p.hold = undefined
      } else {
        p.hold.miss = 0
        p.hold.t += dt
        if (f && p.hold.key.startsWith('actor:')) {
          const o = f.actors.get(p.hold.key.slice(6))
          if (o && o.down > 0) f.help(o, p.id, Math.min(0.999, p.hold.t / p.hold.need))
        }
        if (p.hold.key.startsWith('spot:beacon')) {
          const t = this.towns.get(p.hold.key.split(':').slice(2, 4).join(':'))
          if (t) ((t.cap = clamp(p.hold.t / p.hold.need, 0, 1)), (t.capBy = pr.faction))
        }
        if (p.hold.t >= p.hold.need) {
          const k = p.hold.key
          p.hold = undefined
          this.complete(p, k)
        }
      }
    }
    if (p.beam) {
      const b = p.beam
      b.t += dt
      if (!b.moved && b.t >= beamTime * 0.55) {
        b.moved = true
        const [kind, id] = b.to.split(':')
        if (kind === 'ship') {
          const s = this.shipOf(id)
          if (!s) this.home(p)
          else {
            const own = s.id === p.own
            this.aboard(p, s, own && !s.docked)
          }
        } else {
          this.put(p, b.to, b.x, b.z, b.yaw)
          if (kind === 'planet') {
            this.note(p.id, planets[id as PlanetId].line, 'info', planets[id as PlanetId].name)
            this.advance(pr.faction, 'land', id)
          }
        }
        this.fx(p.place, ['t', p.id, 1])
      }
      if (b.t >= beamTime) p.beam = undefined
    }
    const s = this.shipOf(p.ship)
    if (s?.jump && (s.owner === p.id || p.seat === 'pilot')) this.hyper(s, dt)
  }
  private hyper(s: Ship, dt: number) {
    const j = s.jump!,
      from = this.skies.get(this.sectorOf(s))!
    j.t += dt
    if (j.stage === 0) {
      if (j.t < jumpCharge) return
      j.stage = 1
      j.t = 0
      from.fx.push(['j', s.id, 0])
      return
    }
    if (j.t < jumpTime) return
    const to = this.sky(j.to)
    from.ships.delete(s.id)
    to.ships.set(s.id, s)
    const n = to.players.length
    Object.assign(s.f, {
      x: 300 + n * 90,
      y: 120,
      z: 4300 + n * 60,
      q: facing(-0.05, -0.06, -1),
      vx: 0,
      vy: 0,
      vz: -s.spec.boost,
      thr: 0.6,
      spin: [0, 0, 0],
      fuel: s.spec.fuel,
    })
    s.jump = undefined
    to.fx.push(['j', s.id, 1])
    for (const q of this.players.values())
      if (q.ship === s.id) {
        q.tp++
        q.movedAt = this.time
        q.lock = undefined
        this.note(q.id, planets[j.to].line, 'info', planets[j.to].name)
        this.advance(q.profile!.faction, 'sector', j.to)
      }
    for (const f of ['republic', 'separatist', 'hunter'] as Faction[])
      for (const k of this.jobs[f]) this.prepare(k, f)
  }
  private manage(f: Field, here: Player[]) {
    for (const t of this.towns.values()) {
      if (t.planet !== f.planet) continue
      const town = this.townSpot(t)!,
        near = Math.min(...here.map((p) => Math.hypot(p.actor.x - town.x, p.actor.z - town.z)))
      if (!t.live && near < town.r + 190) this.populate(f, t, town)
      else if (t.live && near > town.r + 300) this.sleep(f, t)
      if (!t.live) continue
      // Reinforcements arrive while nobody fights for the town.
      const calm = !here.some(
        (p) =>
          p.profile!.faction !== t.side && Math.hypot(p.actor.x - town.x, p.actor.z - town.z) < town.r + 20,
      )
      if (calm && t.guards < 9 && (t.regen += 0.5) > 25) {
        t.regen = 0
        t.guards++
        this.guard(f, t, town, t.guards)
      }
      if (t.hot) {
        const alive = f.near(town.x, town.z, 220, (a) => a.tag === 'raider' && !a.dead)
        if (!alive.length) {
          t.hot = 0
          for (const p of here)
            if (p.profile!.faction === t.side || (t.side === 'free' && p.profile!.faction === 'republic'))
              this.pay(p, 260, `${t.name} defended`, 70)
          this.hooks.emit({ type: 'note', text: `The attack on ${t.name} failed`, tone: 'war' })
        } else if (this.time > t.hot && t.guards <= 0)
          this.flip(t, alive[0].side as 'republic' | 'separatist')
      }
    }
  }
  private raid() {
    const pool = [...this.towns.values()],
      near = pool.filter((t) => [...this.players.values()].some((p) => p.place === 'planet:' + t.planet)),
      from = near.length && this.random() < 0.7 ? near : pool,
      t = from[Math.floor(this.random() * from.length)]
    if (!t || t.hot) return
    const by = t.side === 'separatist' ? 'republic' : 'separatist',
      f = this.fields.get('planet:' + t.planet)
    if (!f) {
      // A battle far away. Most attacks fail.
      if (this.random() < 0.3) this.flip(t, by)
      else
        this.hooks.emit({
          type: 'note',
          text: `${t.name} on ${planets[t.planet].name} held off an attack`,
          tone: 'war',
        })
      return
    }
    t.hot = this.time + 150
    const town = this.townSpot(t)!,
      a = this.random() * 6.283
    for (let i = 0; i < 8; i++) {
      const x = town.x + Math.cos(a + i * 0.06) * (town.r + 45),
        z = town.z + Math.sin(a + i * 0.06) * (town.r + 45)
      f.add(by === 'republic' ? 'trooper' : i % 3 ? 'bot' : 'cyborg', by, x, z, {
        tag: 'raider',
        home: { x: town.x, z: town.z, r: town.r * 0.5 },
        goal: { x: town.x, z: town.z },
      })
    }
    this.hooks.emit({
      type: 'note',
      text: `${factions[by].name} attack ${t.name} on ${planets[t.planet].name}`,
      tone: 'war',
      big: near.includes(t) ? 'Town under attack' : undefined,
    })
  }
  private second() {
    if (this.time > this.raidAt && [...this.players.values()].some((p) => p.profile)) {
      this.raidAt = this.time + 190 + this.random() * 120
      this.raid()
    }
    for (const f of ['republic', 'separatist', 'hunter'] as Faction[])
      for (const j of this.jobs[f]) this.prepare(j, f)
    for (const t of this.towns.values()) {
      if (!t.live && t.guards < 9) t.guards += 0.02
      if (this.beat % 3600 === 0) t.sick = Math.min(6, t.sick + 1)
    }
    if (this.check()) this.finishWar()
    if (this.time - this.savedAt > 45) this.save()
  }
  private flush() {
    for (const [place, f] of this.fields) {
      if (!f.fx.length) continue
      const l = f.fx.splice(0).slice(0, 90)
      for (const p of this.players.values())
        if (p.place === place && p.on) this.hooks.emit({ type: 'fx', place, l }, p.id)
    }
    for (const [id, k] of this.skies) {
      if (!k.fx.length) continue
      const l = k.fx.splice(0).slice(0, 120)
      for (const p of this.players.values())
        if (p.ship && p.on && k.ships.has(p.ship))
          this.hooks.emit({ type: 'fx', place: 'space:' + id, l }, p.id)
    }
  }
  private persist(p: Player) {
    if (!p.profile) return
    const old = this.doc.players[p.id],
      sides = { ...old?.sides }
    if (old && old.faction !== p.profile.faction) {
      const { sides: _, ...past } = old
      sides[old.faction] = past
    }
    delete sides[p.profile.faction]
    const next: Kept = { ...structuredClone(p.profile), cargo: 0 }
    if (Object.keys(sides).length) next.sides = sides
    this.doc.players[p.id] = next
    this.hooks.savePilot?.(p.id, next)
  }
  save() {
    this.savedAt = this.time
    for (const p of this.players.values()) this.persist(p)
    const ids = Object.keys(this.doc.players)
    // Rooms come and go. Keep the latest forty pilots.
    for (const id of ids.slice(0, Math.max(0, ids.length - 40)))
      if (!this.players.has(id)) delete this.doc.players[id]
    if (this.options.goal !== 'war')
      this.doc.towns = Object.fromEntries([...this.towns.values()].map((t) => [t.id, t.side]))
    this.hooks.save(structuredClone(this.doc))
  }
  scores(): Score[] {
    return [...this.players.values()].map((p) => ({
      id: p.id,
      points: Math.round(p.profile?.xp ?? 0),
      detail: p.profile ? `${factions[p.profile.faction].name} · ${p.profile.credits} cr` : 'Spectator',
    }))
  }
  // ---- Views ----
  view(id: string): View {
    const p = this.players.get(id)
    const crew = [...this.players.values()].map((q) => ({
      id: q.id,
      name: q.name,
      faction: q.profile?.faction,
      role: q.profile?.role,
      place: q.place,
      hp: r2((q.actor.hp ?? 0) / (q.actor.max || 1)),
      ship: q.ship,
      seat: q.seat,
      ready: !!q.profile,
    }))
    const war0 = {
      republic: this.count('republic'),
      separatist: this.count('separatist'),
      hunter: this.earned.hunter,
    }
    if (!p?.profile)
      return {
        t: r2(this.time),
        me: {
          id,
          ready: false,
          place: '',
          sector: 'solace',
          x: 0,
          y: 0,
          z: 0,
          yaw: 0,
          tp: 0,
          hp: 1,
          max: 1,
          energy: 0,
          hot: 0,
          cool: [0, 0],
          down: 0,
          bare: false,
          empty: false,
          tool: null,
          held: 0,
          credits: 0,
          xp: 0,
          cargo: 0,
          captives: 0,
          heat: [],
          shield: 0,
        },
        a: [],
        s: [],
        c: [],
        items: [],
        bays: [],
        crews: this.crews.view(id, (o) => this.players.get(o)?.own),
        towns: [],
        jobs: [],
        crew,
        war: war0,
        over: this.over,
      }
    const a = p.actor,
      pr = p.profile,
      f = this.fields.get(p.place),
      ship = this.shipOf(p.ship),
      sec = this.sectorFor(p),
      sky = ship ? this.skies.get(sec) : undefined
    const v: View = {
      t: r2(this.time),
      me: {
        id,
        ready: true,
        place: p.place,
        sector: sec,
        x: r2(a.x),
        y: r2(a.y),
        z: r2(a.z),
        yaw: r2(a.yaw),
        tp: p.tp,
        hp: r1(a.hp),
        max: a.max,
        energy: r1(p.energy),
        hot: r2(p.hot),
        vent: p.vent ? [r2((this.time - p.vent.at) / p.vent.len), r2(p.vent.lo), r2(p.vent.hi)] : undefined,
        cool: [r1(Math.max(0, p.cool[0] - this.time)), r1(Math.max(0, p.cool[1] - this.time))],
        down: r1(a.down),
        dead: p.diedAt === undefined ? undefined : r1(this.time - p.diedAt),
        by: a.down > 0 || p.diedAt !== undefined ? p.by : undefined,
        aid: a.down > 0 && f && f.time - a.aidAt < 0.3 ? [this.nameOf(f, a.aidBy), r2(a.aid)] : undefined,
        rest: p.rest,
        bare: p.bare,
        empty: !a.tool,
        tool: a.tool ?? null,
        crewId: this.crews.of(id)?.id,
        seat: p.seat ?? a.car,
        hold: p.hold ? [p.hold.key, r2(Math.min(1, p.hold.t / p.hold.need))] : undefined,
        ship: p.ship,
        own: p.own,
        beam: p.beam ? [p.beam.to, r2(p.beam.t / beamTime)] : undefined,
        jump: ship?.jump
          ? [ship.jump.to, ship.jump.stage, r2(ship.jump.t / (ship.jump.stage ? jumpTime : jumpCharge))]
          : undefined,
        held: helds.indexOf(a.held),
        credits: Math.round(pr.credits),
        xp: pr.xp,
        cargo: pr.cargo,
        captives: p.captives.length,
        heat: [...p.heat].filter(([, t]) => t > this.time).map(([s]) => s),
        shield: a.boost > (f?.time ?? 0) ? 1 : 0,
        track: p.track,
      },
      a: f ? this.actorViews(f, p) : [],
      s: sky ? this.shipViews(sky, p, ship!) : [],
      c: f
        ? [...f.cars.values()]
            .filter((c) => Math.hypot(c.x - a.x, c.z - a.z) < 260)
            .map((c) => this.carView(c))
        : [],
      items: f
        ? [...f.items.values()].map((o) => ({
            i: o.id,
            k: o.tool,
            x: r2(o.x),
            y: r2(o.y),
            z: r2(o.z),
            a: r2(o.yaw),
            by: o.by,
          }))
        : [],
      bays: p.place.startsWith('station:') ? this.bays(p, p.place.slice(8) as StationId) : [],
      crews: this.crews.view(id, (o) => this.players.get(o)?.own),
      towns: [...this.towns.values()].map((t) => ({
        id: t.id,
        side: t.side,
        guards: Math.ceil(t.guards - 0.01),
        cap: r2(t.cap),
        capBy: t.capBy,
        hot: t.hot > 0,
        cages: t.cages,
      })),
      jobs: this.jobs[pr.faction].map(this.jobView),
      crew,
      war: war0,
      over: this.over,
    }
    if (f?.domes.length)
      v.orb = f.domes.map((d) => ({ x: r2(d.x), y: r2(d.y), z: r2(d.z), r: d.r, by: d.by }))
    if (ship && p.seat) {
      const lock = this.shipOf(p.lock)
      v.cool = {
        fire: r2(Math.max(0, ship.shotAt - sky!.time)),
        missile: r2(Math.max(0, ship.missileAt - sky!.time)),
        missiles: ship.missiles,
        fuel: r2(ship.f.fuel),
        repair: r1(Math.max(0, ship.repairAt - this.time)),
        shield: r3(ship.shield / ship.spec.shield),
        hull: r3(ship.hp / ship.spec.hp),
        lock: lock?.id,
        lockT: lock ? r2(Math.min(1, this.time - p.lockAt)) : 0,
        ion: ship.lost,
      }
    }
    const c = this.shipOf(p.check)
    if (c?.story)
      v.check = {
        ship: c.name,
        captain: c.story.captain,
        card: c.story.card,
        manifest: c.story.manifest,
        seen: c.story.real.map((r, i) => (c.seen[i] ? r : null)),
        today,
        secret: !!c.secretFound,
      }
    for (const t of this.towns.values()) if (t.cap && !p.hold) t.cap = Math.max(0, t.cap - 0.02)
    return v
  }
  private nameOf(f: Field, id?: string) {
    const a = id ? f.actors.get(id) : undefined
    return a?.name ?? (a && names[a.kind]) ?? 'A friend'
  }
  private bays(p: Player, st: StationId): BayView[] {
    const out: BayView[] = []
    for (const s of this.sky(stations[st].planet).ships.values()) {
      const owner = s.owner ? this.players.get(s.owner) : undefined
      if (!s.docked || s.berth?.st !== st || !owner) continue
      out.push({
        pad: s.berth.pad,
        i: s.id,
        k: s.hull,
        o: owner.id,
        u: s.name,
        who: owner.name,
        h: r2(s.hp / s.spec.hp),
        l: s.lost,
        open: owner === p || (!!hulls[s.hull].deck && this.welcome(p, owner)),
      })
    }
    return out
  }
  private actorViews(f: Field, p: Player): ActorView[] {
    const me = p.actor,
      list: [number, Actor][] = []
    for (const a of f.actors.values()) {
      if (a === me) continue
      const d = Math.hypot(a.x - me.x, a.z - me.z)
      if (d < (a.kind === 'worm' ? 320 : a.player ? 600 : 150)) list.push([a.player ? 0 : d, a])
    }
    list.sort((x, y) => x[0] - y[0])
    return list.slice(0, 46).map(([, a]) => this.actorView(f, a, me))
  }
  private actorView(f: Field, a: Actor, me: Actor): ActorView {
    const q = a.player ? this.players.get(a.id) : undefined
    let flags = 0
    if (a.air) flags |= F.air
    if (a.crouch) flags |= F.crouch
    if (a.aim) flags |= F.aim
    if (a.drawn) flags |= F.drawn
    if (a.down > 0 || a.dead) flags |= F.down
    if (a.dead) flags |= F.dead
    if (q?.bare) flags |= F.bare
    if (q && !a.tool) flags |= F.empty
    if (a.jet) flags |= F.jet
    if (this.hostile(a, me) || this.hostile(me, a)) flags |= F.hostile
    if (a.marked > f.time) flags |= F.mark
    if (a.tag?.startsWith('mark') || (a.tag === 'patient' && a.hp < 40) || a.tag === 'hostage')
      flags |= F.target
    if (a.boost > f.time) flags |= F.boost
    if (a.stun > f.time) flags |= F.stun
    if (a.captive) flags |= F.captive
    const act = q?.block && a.act === 'none' ? 'block' : a.act
    const v: ActorView = {
      i: a.id,
      k: a.kind,
      s: a.side,
      n: a.seed,
      x: r2(a.x),
      y: r2(a.y + a.lift),
      z: r2(a.z),
      a: r2(a.yaw),
      p: r2(a.pitch),
      v: r1(a.speed),
      m: r2(a.dir),
      f: flags,
      c: acts.indexOf(act),
      t: r2(Math.min(9, f.time - a.actAt)),
      h: r2(Math.max(0, a.hp / a.max)),
      g: helds.indexOf(a.held),
      e: q?.seat
        ? seats.indexOf(q.seat === 'pilot' ? 'chair' : 'turret')
        : a.car
          ? f.cars.get(a.car)?.kind === 'bike'
            ? 2
            : 1
          : q?.rest
            ? seats.indexOf(q.rest)
            : 0,
      w: a.tool,
    }
    if (a.down > 0 && f.time - a.aidAt < 0.3) v.aid = r2(a.aid)
    if (a.name) v.u = a.name
    if (a.car) v.car = a.car
    return v
  }
  private carView = (c: Car) => ({
    i: c.id,
    k: c.kind,
    n: c.seed,
    x: r2(c.x),
    y: r2(c.y),
    z: r2(c.z),
    a: r2(c.yaw),
    v: r1(c.speed),
    w: r2(c.turn),
    h: r2(c.hp / vehicles[c.kind].hp),
    d: c.riders[0],
  })
  private shipViews(sky: Sky, p: Player, mine: Ship): ShipView[] {
    const out: ShipView[] = []
    for (const s of sky.ships.values()) {
      if (s !== mine && (s.docked || s.jump?.stage === 1)) continue
      let f = 0
      if (s.disabled) f |= S.disabled
      if (s.held) f |= S.held
      if (s.dying) f |= S.dying
      if (s.inspected) f |= S.inspected
      if (sky.time - s.shotAt < 4 || sky.time - s.hitAt < 6) f |= S.combat
      if (s.parked) f |= S.parked
      if (s.docked) f |= S.docked
      if (s !== mine && this.foes(s, mine)) f |= S.hostile
      if (s.jump) f |= S.jumping
      if (s.tag) f |= S.target
      if (s.boost || s.stick.boost) f |= S.boost
      if (s.hp < s.spec.hp * 0.3) f |= S.burning
      out.push({
        i: s.id,
        k: s.hull,
        s: s.side,
        n: s.seed,
        x: r1(s.f.x),
        y: r1(s.f.y),
        z: r1(s.f.z),
        q: s.f.q.map((n) => Math.round(n * 1e4) / 1e4) as Quat,
        v: [Math.round(s.f.vx), Math.round(s.f.vy), Math.round(s.f.vz)],
        t: r2(s.f.thr),
        h: r3(s.hp / s.spec.hp),
        e: r3(s.shield / s.spec.shield),
        l: s.lost,
        f,
        u: s.name,
        r: s.turrets.map((t) => [r2(t.yaw), r2(t.pitch)]),
        o: s.owner,
      })
    }
    return out
  }
}
export { lead, ahead }
export type { Power, DeckId }
