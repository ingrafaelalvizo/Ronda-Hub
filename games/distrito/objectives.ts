import type { Unit, V } from './map'
import { zones } from './map'

export type Objective = 'core' | 'hill' | 'ctf' | 'team' | 'control'
export const titles = {
  core: 'Storm Core',
  hill: 'King of the hill',
  ctf: 'Capture the flag',
  team: 'Team deathmatch',
  control: 'Uplink',
}
export const modeOf = (value: unknown): Objective =>
  value === 'core' || value === 'hill' || value === 'ctf' || value === 'team' ? value : 'control'
export const solo = (mode: unknown) => mode === 'core' || mode === 'hill'
export const coreGoal = 40 // seconds
export const coreEdge = 66 // the core returns when it leaves this radius
export type Core = V & {
  vx: number
  vy: number
  vz: number
  carrier: string
  by: string // last thrower
  thrown: number // match time of the throw
  until: number // returns at this time, 0 while waiting at a stand
  rest: boolean
}
export const stands = [
  [0, -3],
  [31, 8],
  [-31, -8],
  [8, 36],
  [-8, -36],
]
export const newCore = (stand: number): Core => ({
  x: stands[stand][0],
  y: 1.1,
  z: stands[stand][1],
  vx: 0,
  vy: 0,
  vz: 0,
  carrier: '',
  by: '',
  thrown: -9,
  until: 0,
  rest: true,
})
export const armor = [
  { name: 'Graphite', hex: 0x445971, visor: 0x6ac7dc },
  { name: 'Ranger', hex: 0x596c56, visor: 0xf1b662 },
  { name: 'Glacier', hex: 0x8595a2, visor: 0x8ae6d0 },
  { name: 'Foundry', hex: 0x86533f, visor: 0xff8b55 },
]
export const bases = [
  [20, 88],
  [-20, -88],
]
export type Flag = V & { team: number; carrier: string; droppedUntil: number }
export const homeFlag = (team: number): Flag => ({
  team,
  carrier: '',
  droppedUntil: 0,
  x: bases[team][0],
  y: 0,
  z: bases[team][1],
})
export const home = (f: Flag) => !f.carrier && !f.droppedUntil
export const nearby = (u: Unit, p: V) => Math.hypot(u.x - p.x, u.z - p.z) < 2.65 && Math.abs(u.y - p.y) < 2.8
export function drop(flags: Flag[], u: Unit, time: number) {
  for (const f of flags)
    if (f.carrier === u.id) Object.assign(f, { carrier: '', droppedUntil: time + 15, x: u.x, y: 0, z: u.z })
}

// Own flags are returned before checking captures. A contested home base
// cannot score until the stolen flag has been recovered.
export function playFlags(
  flags: Flag[],
  players: Unit[],
  time: number,
  score: number[],
  capture: (u: Unit) => void,
) {
  const living = players.filter((u) => u.respawn <= 0 && u.hp > 0)
  for (const f of flags) {
    if (f.carrier) {
      const runner = living.find((u) => u.id === f.carrier)
      if (runner) Object.assign(f, { x: runner.x, y: runner.y, z: runner.z })
      else Object.assign(f, { carrier: '', y: 0, droppedUntil: time + 15 })
    }
    if (f.droppedUntil && (time >= f.droppedUntil || living.some((u) => u.team === f.team && nearby(u, f)))) {
      Object.assign(f, homeFlag(f.team))
      continue
    }
    if (f.carrier) continue
    const taker = living.find((u) => u.team !== f.team && nearby(u, f))
    if (taker) {
      f.carrier = taker.id
      f.droppedUntil = 0
      taker.protect = 0
    }
  }
  for (const f of flags) {
    if (!f.carrier) continue
    const runner = living.find((u) => u.id === f.carrier)
    const own = flags[1 - f.team]
    if (!runner || !home(own) || !nearby(runner, own)) continue
    score[runner.team]++
    runner.flags++
    runner.score += 100
    capture(runner)
    Object.assign(f, homeFlag(f.team))
  }
}

export type ObjectiveView = {
  core?: Core
  objective: Objective
  flags: Flag[]
  zone: number
  score: number[]
  owner: number
  deadline: number
  t: number
}
export function waypoint(s: ObjectiveView, me: Unit) {
  const [x, z] = zones[s.zone]
  if (s.objective === 'core' && s.core) {
    const { carrier } = s.core,
      mine = carrier === me.id,
      out = Math.hypot(me.x, me.z)
    return {
      x: s.core.x,
      z: s.core.z,
      title: mine ? 'You have the core' : carrier ? 'Stop the carrier' : 'Grab the core',
      task: mine
        ? out > coreEdge - 12
          ? 'Turn back. The core returns in ' + Math.max(0, Math.ceil(coreEdge - out)) + ' m'
          : 'Stay alive · G throws it'
        : carrier
          ? 'They score every second'
          : s.core.until
            ? 'Moves in ' + Math.max(0, Math.ceil(s.core.until - s.t)) + 's'
            : 'Hold it for ' + coreGoal + ' seconds to win',
      pin: mine ? '' : carrier ? 'CARRIER' : 'CORE',
    }
  }
  if (s.objective === 'team')
    return { x, z, title: 'Team deathmatch', task: 'Most eliminations wins', pin: '' }
  if (s.objective === 'ctf') {
    const own = s.flags[me.team],
      other = s.flags[1 - me.team]
    if (other.carrier === me.id) {
      const [x, z] = bases[me.team]
      return {
        x,
        z,
        title: 'Bring it home',
        task: home(own) ? 'Cross your base to score' : 'Your flag must be home to score',
        pin: 'BASE',
      }
    }
    if (!home(own))
      return {
        ...own,
        title: own.carrier ? 'Stop the carrier' : 'Return your flag',
        task: own.carrier ? 'Your flag is moving' : Math.ceil(own.droppedUntil - s.t) + 's to auto-return',
        pin: own.carrier ? 'STOP' : 'RETURN',
      }
    return {
      ...other,
      title: other.carrier ? 'Escort carrier' : 'Steal their flag',
      task: 'First team to 3 captures',
      pin: other.carrier ? 'ESCORT' : 'STEAL',
    }
  }
  const hill = s.objective === 'hill',
    letter = String.fromCharCode(65 + s.zone)
  const text =
    s.owner === -2
      ? 'Contested'
      : s.owner < 0
        ? hill
          ? 'Hold the hill alone'
          : 'Hold the uplink'
        : s.owner === me.team
          ? hill
            ? 'Scoring'
            : 'Uploading'
          : hill
            ? 'Take the hill'
            : 'Break their link'
  return {
    x,
    z,
    title: (hill ? 'Hill ' : 'Relay ') + letter,
    task: text + ' · ' + Math.max(0, Math.ceil(s.deadline - s.t)) + 's',
    pin: letter,
  }
}
