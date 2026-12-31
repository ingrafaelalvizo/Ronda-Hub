// Compact snapshot shared by the server and the client.
import type { Actor, Lab } from './lab'
import { flags, pose, type Pose } from './move'

export type Phase = 'map' | 'ready' | 'play' | 'clear' | 'score' | 'end' | 'edit'
export type Mode = 'campaign' | 'race' | 'party' | 'sandbox'
export type VoteKind = 'restart' | 'map'
export type Best = { t: number; stars: number; duck: boolean } // stars is a bit set: done, time, thrift
export type Result = {
  time: number
  echoes: number
  portals: number
  falls: number
  stars: number
  duck: boolean
  record: boolean
  crew: number
}
// slot, x, y, vx, vy, flags, aim x, aim y, dead, recorded ticks, crate, friend slot, shielded, distance to exit
export type ActorRow = number[]
export type CrateRow = [
  x: number,
  y: number,
  a: number,
  vx: number,
  vy: number,
  w: number,
  by: number,
  flip: number,
]
export type GateRow = [slot: number, side: number, x: number, y: number, nx: number, ny: number]
export type EchoRow = [slot: number, serial: number, n: number, length: number, crate: number]
export type OrbRow = [id: number, x: number, y: number, vx: number, vy: number]
export type World = {
  t: number
  time: number
  done: boolean
  gather: number
  state: number[]
  extra: number[]
  a: ActorRow[]
  c: CrateRow[]
  g: GateRow[]
  e: EchoRow[]
  o: OrbRow[]
  me?: {
    slot: number
    ack: number
    pose: number[]
    shield: number
    used: [number, number, number]
    rec: number
    friend: number
  }
}
export type View = {
  mode: Mode
  phase: Phase
  key: string // chamber id
  run: number // grows with every load of a chamber
  slot: number
  who: [id: string, slot: number, points: number, round: number][]
  left: number // seconds left in this phase
  round: number
  rounds: number
  zone: number // active crown, as a part index
  ghosts: ActorRow[]
  votes?: { kind: VoteKind; by: number[]; need: number; left: number }
  best?: Record<string, Best>
  result?: Result
  slots?: (string | null)[]
  proven?: boolean
  cursors?: [slot: number, x: number, y: number][]
  world?: World
}
const keys = Object.keys(pose(0, 0)) as (keyof Pose)[]
const fine = (n: number) => Math.round(n * 1e4) / 1e4
const rough = (n: number) => Math.round(n * 1e3) / 1e3
export const packPose = (p: Pose) => keys.map((k) => fine(p[k]))
export const unpackPose = (l: number[]) =>
  Object.fromEntries(keys.map((k, i) => [k, l[i] ?? 0])) as unknown as Pose
export function actorRow(a: Actor): ActorRow {
  const p = a.pose
  return [
    a.slot,
    rough(p.x),
    rough(p.y),
    rough(p.vx),
    rough(p.vy),
    flags(p),
    rough(a.input.ax),
    rough(a.input.ay),
    rough(p.dead),
    a.track?.xs.length ?? 0,
    a.crate?.id ?? 0,
    a.friend ? a.friend.slot + 1 : 0,
    a.shield > 0 ? 1 : 0,
    p.warps,
  ]
}
export function packWorld(lab: Lab, me?: Actor): World {
  return {
    t: lab.tick,
    time: rough(lab.time),
    done: lab.done,
    gather: rough(lab.gather),
    state: lab.state.map(rough),
    extra: lab.extra.map(rough),
    a: lab.list().map(actorRow),
    c: lab.crates.map((c) => {
      const b = c.body
      return [rough(b.x), rough(b.y), rough(b.a), rough(b.vx), rough(b.vy), rough(b.w), c.by, c.flip]
    }),
    g: lab.gates().map((g) => [g.owner, g.side, rough(g.x), rough(g.y), g.nx, g.ny]),
    e: lab
      .list()
      .filter((a) => a.echo)
      .map(({ slot, echo }) => [slot, echo!.serial, echo!.n, echo!.track.xs.length, echo!.crate?.id ?? 0]),
    o: lab.orbs.map((o) => [o.id, rough(o.x), rough(o.y), rough(o.vx), rough(o.vy)]),
    me: me && {
      slot: me.slot,
      ack: me.ack,
      pose: packPose(me.pose),
      shield: rough(me.shield),
      used: [me.used.echoes, me.used.portals, me.used.falls],
      rec: me.track?.xs.length ?? 0,
      friend: me.friend ? me.friend.slot + 1 : 0,
    },
  }
}
