import type { Flight, Stick } from './flight'
import { above, forward, headingOf, idle, launch, right } from './flight'
import type { Point } from './track'

export type Kind =
  | 'down'
  | 'hit'
  | 'boom'
  | 'launch'
  | 'flare'
  | 'gate'
  | 'arch'
  | 'depot'
  | 'special'
  | 'rail'
  | 'flak'
  | 'dodge'
  | 'ram'
  | 'shot'
  | 'wave'
  | 'cargo'
export type SkyFX = Point & {
  n: number
  t: number
  kind: Kind
  id: string
  to?: string
  tip?: Point
  v?: number
  tags?: string[]
}
export type Rocket = Point & {
  n: number
  kind: 'heat' | 'radar' | 'mini' | 'flak'
  dx: number
  dy: number
  dz: number
  owner: string
  lock: string
  life: number
  speed: number
  lost: boolean
}
export type Orders = { stick: Stick; gun: boolean; fire: boolean; flare: boolean; special: boolean }
export const magazine = { heat: 2, radar: 1 }
const r1 = (n: number) => Math.round(n * 10) / 10
const r3 = (n: number) => Math.round(n * 1000) / 1000

export interface Jet extends Flight {}
// The server keeps full precision. `toJSON` sends only what other players need.
export class Jet {
  id = ''
  name = ''
  bot = false
  skill = 0
  team = 0
  hp = 100
  dead = 0
  by = ''
  score = 0
  kills = 0
  deaths = 0
  assists = 0
  streak = 0
  best = 0
  gate = 0
  heat = 0
  overheat = false
  cd = 0
  gun = false
  flare = 0
  shield = 2.6
  weapon: 'heat' | 'radar' = 'heat'
  ammo = { ...magazine }
  reload = { heat: 0, radar: 0 }
  fired = 0 // shared delay between launches
  special = 45
  charge = 0
  target = ''
  scan = 0
  sight = false
  threat = 0 // distance of the closest missile
  threatKind = ''
  spiked = false
  depot = 0
  stunt = 0
  rammed = 0
  ack = 0
  heard = -9 // time of the last input
  lag = 0
  stick: Stick = idle()
  queue: { seq: number; stick: Stick }[] = []
  hurt = new Map<string, { t: number; hp: number }>()
  nemesis = ''
  trail: Point[] = [] // recent positions for latency compensation
  stats = { shots: 0, hits: 0, dodges: 0, low: 0, far: 0, arches: 0 }
  turn = 0 // barrel roll asked for by key
  orders: Orders | null = null
  mind = { mode: 'patrol', until: 0, goal: null as Point | null, foe: '', jink: 1 }
  constructor(p: Point, heading: number, model = 0) {
    this.place(p, heading, model)
  }
  place(p: Point, heading: number, model: number) {
    Object.assign(this, launch(p, heading, model))
    Object.assign(this, {
      hp: 100,
      dead: 0,
      heat: 0,
      overheat: false,
      cd: 0,
      gun: false,
      flare: 0,
      shield: 2.6,
      fired: 0,
      charge: 0,
      target: '',
      scan: 0,
      sight: false,
      threat: 0,
      threatKind: '',
      spiked: false,
      streak: 0,
      trail: [],
      ammo: { ...magazine },
      reload: { heat: 0, radar: 0 },
    })
    this.hurt.clear()
  }
  get roll() {
    return Math.atan2(right(this).y, above(this).y)
  }
  get warning() {
    return this.threat > 0
  }
  get heading() {
    return headingOf(forward(this))
  }
  toJSON() {
    return {
      id: this.id,
      name: this.name,
      bot: this.bot,
      team: this.team,
      model: this.model,
      x: r1(this.x),
      y: r1(this.y),
      z: r1(this.z),
      vx: r1(this.vx),
      vy: r1(this.vy),
      vz: r1(this.vz),
      v: r1(this.v),
      qx: r3(this.qx),
      qy: r3(this.qy),
      qz: r3(this.qz),
      qw: r3(this.qw),
      wp: r1(this.wp),
      wr: r1(this.wr),
      g: r1(this.overload),
      throttle: r1(this.throttle),
      burn: this.burn,
      brake: this.brake,
      drift: r1(this.drift),
      gun: this.gun,
      rollTimer: r3(this.rollTimer),
      rollDir: this.rollDir,
      hp: Math.round(this.hp),
      dead: r1(this.dead),
      by: this.by,
      shield: r1(this.shield),
      charge: r1(this.charge),
      score: this.score,
      kills: this.kills,
      deaths: this.deaths,
      assists: this.assists,
      streak: this.streak,
      gate: this.gate,
    }
  }
}
// Everything only the pilot sees, plus exact flight state for prediction.
export function own(j: Jet) {
  const f = {
    x: j.x,
    y: j.y,
    z: j.z,
    qx: j.qx,
    qy: j.qy,
    qz: j.qz,
    qw: j.qw,
    vx: j.vx,
    vy: j.vy,
    vz: j.vz,
    v: j.v,
    wp: j.wp,
    wr: j.wr,
    wy: j.wy,
    throttle: j.throttle,
    boost: j.boost,
    burn: j.burn,
    brake: j.brake,
    drift: j.drift,
    stall: j.stall,
    overload: j.overload,
    rollTimer: j.rollTimer,
    rollReady: j.rollReady,
    rollDir: j.rollDir,
    returning: j.returning,
    model: j.model,
    wound: j.wound,
  } satisfies Flight
  return {
    f,
    ack: j.ack,
    heat: Math.round(j.heat),
    overheat: j.overheat,
    flare: r1(j.flare),
    weapon: j.weapon,
    ammo: j.ammo,
    reload: { heat: r1(j.reload.heat), radar: r1(j.reload.radar) },
    special: Math.round(j.special),
    target: j.target,
    scan: r3(j.scan),
    sight: j.sight,
    threat: Math.round(j.threat),
    threatKind: j.threatKind,
    spiked: j.spiked,
    depot: Math.ceil(j.depot),
    nemesis: j.nemesis,
  }
}
export type Own = ReturnType<typeof own>
export type Wire = ReturnType<Jet['toJSON']>
