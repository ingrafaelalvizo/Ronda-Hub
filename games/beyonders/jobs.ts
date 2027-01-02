// Work for every faction. A job is a list of steps, and the simulation reports events that advance them.
import {
  planets,
  planetIds,
  stations,
  orbitGate,
  type Faction,
  type Place,
  type PlanetId,
  type V3,
} from './data'
import type { Step } from './wire'

export type JobKind =
  | 'inspect'
  | 'liberate'
  | 'aid'
  | 'repair'
  | 'rescue'
  | 'pirates'
  | 'escort' // Republic
  | 'invade'
  | 'sabotage'
  | 'hostages'
  | 'convoy'
  | 'patrols'
  | 'garrison' // Separatists
  | 'hunt'
  | 'heist'
  | 'smuggle'
  | 'kidnap'
  | 'bounty'
  | 'salvage' // Bounty Hunters
export type Job = {
  id: string
  kind: JobKind
  title: string
  brief: string
  planet: PlanetId
  town?: string
  other?: PlanetId
  pay: number
  xp: number
  steps: (Step & { data?: string })[]
  now: number
  name?: string // the person or ship a contract names
  tag?: string // id that marks the target
  spawned?: boolean
}
export type TownInfo = { id: string; name: string; planet: PlanetId; side: string }
type Ctx = {
  random: () => number
  towns: TownInfo[]
  faction: Faction
  rank: number
  here: PlanetId
  n: number
}

const people = [
  'Vesk Tarro',
  'Ilma Quay',
  'Doctor Sorrel',
  'Big Panno',
  'Juno Hask',
  'The Accountant',
  'Mirra Dune',
  'Old Kettle',
  'Brakk',
  'Sable Wren',
  'Tobin Ash',
  'Lady Ferrous',
  'Nine Fingers',
  'Ossa Vane',
  'Prefect Dolm',
]
const things = [
  'a prototype targeting core',
  'a crate of signed credits',
  "the mayor's music box",
  'a sealed relic',
  'a shield key',
  'war maps',
  'a very angry pet',
]
const shipNames = [
  'Gilded Mercy',
  'Second Opinion',
  'Quiet Profit',
  'Long Goodbye',
  'Hollow Crown',
  'Patient Knife',
]
// Towns learn their coordinates when a planet is first generated, so a step names the part and the simulation fills it in.
const ground = (p: PlanetId, t: TownInfo, part: NonNullable<Step['at']>['part'] = 'x') => ({
  place: 'planet:' + p,
  sector: p,
  x: 0,
  y: 0,
  z: 0,
  town: t.id,
  part,
})
const gate = (p: PlanetId) => ({
  place: 'space',
  sector: p,
  x: orbitGate[0],
  y: orbitGate[1],
  z: orbitGate[2],
})
const space = (p: PlanetId, at: V3) => ({ place: 'space', sector: p, x: at[0], y: at[1], z: at[2] })
const step = (k: string, text: string, need = 1, at?: Step['at'], data?: string) => ({
  k,
  text,
  need,
  have: 0,
  at,
  data,
})
export const homeOf = (f: Faction) =>
  f === 'republic' ? 'concord' : f === 'separatist' ? 'synod' : 'lantern'
export const stationPlace = (f: Faction) => ('station:' + homeOf(f)) as Place

export function makeJob(c: Ctx, kind?: JobKind): Job | undefined {
  const r = c.random,
    pick = <A>(l: readonly A[]) => l[Math.floor(r() * l.length)],
    near = (l: TownInfo[]) => {
      const local = l.filter((t) => t.planet === c.here)
      return local.length && r() < 0.65 ? pick(local) : l.length ? pick(l) : undefined
    },
    bonus = 1 + c.rank * 0.16,
    enemy = c.faction === 'republic' ? 'separatist' : 'republic'
  const lists: Record<Faction, JobKind[]> = {
    republic: ['inspect', 'liberate', 'aid', 'repair', 'rescue', 'pirates', 'liberate'],
    separatist: ['invade', 'sabotage', 'hostages', 'convoy', 'patrols', 'invade'],
    hunter: ['hunt', 'heist', 'smuggle', 'kidnap', 'bounty', 'salvage'],
  }
  const k = kind ?? pick(lists[c.faction])
  const job = (
    title: string,
    brief: string,
    planet: PlanetId,
    pay: number,
    xp: number,
    steps: Job['steps'],
    o: Partial<Job> = {},
  ): Job => ({
    id: 'job' + c.n,
    kind: k,
    title,
    brief,
    planet,
    pay: Math.round((pay * bonus) / 10) * 10,
    xp,
    steps,
    now: 0,
    ...o,
  })
  const any = pick(planetIds),
    spot: V3 = [(r() - 0.5) * 5000, (r() - 0.5) * 1400, 1500 - r() * 4500]
  switch (k) {
    case 'inspect': {
      const n = 2 + Math.floor(r() * 2)
      return job(
        'Lane patrol',
        `Smugglers use the lanes near ${planets[c.here].name}. Hail ${n} freighters, board them and check their papers.`,
        c.here,
        260 + n * 130,
        90 + n * 25,
        [step('inspect', `Inspect ${n} ships. Target one and press H`, n)],
      )
    }
    case 'pirates':
      return job('Clear the lanes', `Raiders are hitting traffic near ${planets[any].name}.`, any, 620, 130, [
        step('sector', 'Fly to ' + planets[any].name, 1, space(any, spot), any),
        step('kill:pirate', 'Destroy the raiders', 4, space(any, spot)),
      ])
    case 'patrols':
      return job(
        'Break the blockade',
        `Republic fighters guard ${planets[any].name}. Remove them.`,
        any,
        680,
        140,
        [
          step('sector', 'Fly to ' + planets[any].name, 1, space(any, spot), any),
          step('kill:republic', 'Destroy Republic ships', 4, space(any, spot)),
        ],
      )
    case 'convoy':
      return job(
        'Intercept a convoy',
        `Supplies for the Republic cross ${planets[any].name}. Disable the freighters and take the cargo.`,
        any,
        760,
        150,
        [
          step('sector', 'Fly to ' + planets[any].name, 1, space(any, spot), any),
          step('loot', 'Disable freighters, board them and empty the crates', 3, space(any, spot)),
        ],
      )
    case 'bounty': {
      const name = pick(shipNames),
        tag = 'mark' + c.n
      return job(
        'Ship bounty: ' + name,
        `The ${name} hides near ${planets[any].name}. Ion weapons and careful shots leave it drifting. Board it and bring the captain in alive, or blow it up for half.`,
        any,
        980,
        180,
        [
          step('sector', 'Fly to ' + planets[any].name, 1, space(any, spot), any),
          step('capture', `Disable the ${name}, board it and cuff the captain`, 1, space(any, spot), tag),
          step('turnin', 'Bring the captain to the Rusty Lantern or any buyer', 1, {
            place: 'station:lantern',
            sector: 'kharat',
            x: 0,
            y: 0,
            z: 0,
          }),
        ],
        { name, tag },
      )
    }
    case 'salvage':
      return job(
        'Ghost ship',
        `Something answers our pings near ${planets[any].name}. Scan two signals and bring back what they say.`,
        any,
        420,
        110,
        [
          step('sector', 'Fly to ' + planets[any].name, 1, undefined, any),
          step('signal', 'Find and scan signals', 2),
        ],
      )
    default:
  }
  const foe = c.towns.filter((t) => t.side === enemy),
    free = c.towns.filter((t) => t.side !== c.faction)
  const t = near(
    k === 'liberate' || k === 'rescue'
      ? foe
      : k === 'aid' || k === 'repair'
        ? c.towns.filter((v) => v.side !== 'separatist')
        : k === 'invade' || k === 'hostages' || k === 'sabotage'
          ? free
          : c.towns,
  )
  if (!t)
    return makeJob(
      c,
      c.faction === 'republic' ? 'pirates' : c.faction === 'separatist' ? 'patrols' : 'bounty',
    )
  const p = t.planet,
    go = [step('land', `Reach orbit of ${planets[p].name} and hold E to beam down`, 1, gate(p), p)]
  switch (k) {
    case 'liberate':
      return job(
        'Free ' + t.name,
        `Separatists hold ${t.name} on ${planets[p].name}. Clear the guards and raise our colors at the beacon.`,
        p,
        900,
        220,
        [
          ...go,
          step(
            'take',
            `Defeat the guards, then hold E at the beacon in ${t.name}`,
            1,
            ground(p, t, 'beacon'),
            t.id,
          ),
        ],
        { town: t.id },
      )
    case 'invade':
      return job(
        'Invade ' + t.name,
        `${t.name} on ${planets[p].name} will fly our banner. Break the guards and take the beacon. Bots will hold it.`,
        p,
        900,
        220,
        [
          ...go,
          step(
            'take',
            `Crush the defenders, then hold E at the beacon in ${t.name}`,
            1,
            ground(p, t, 'beacon'),
            t.id,
          ),
        ],
        { town: t.id },
      )
    case 'aid':
      return job(
        'Field clinic',
        `${t.name} ran out of medicine. Treat the sick and the wounded.`,
        p,
        480,
        120,
        [...go, step('heal', `Treat patients in ${t.name}`, 4, ground(p, t), t.id)],
        { town: t.id },
      )
    case 'repair':
      return job(
        'Lights on',
        `The generators of ${t.name} are failing. Repair all three before night.`,
        p,
        460,
        110,
        [...go, step('fix', `Repair generators in ${t.name}`, 3, ground(p, t), t.id)],
        { town: t.id },
      )
    case 'rescue':
      return job(
        'Hostages in ' + t.name,
        `Cyborgs locked people up in ${t.name}. Open the cage and get them out.`,
        p,
        820,
        190,
        [...go, step('free', `Open the cage in ${t.name}`, 1, ground(p, t, 'cage'), t.id)],
        { town: t.id },
      )
    case 'sabotage':
      return job(
        'Cut the power',
        `Blow up the three generators of ${t.name} and the town goes dark.`,
        p,
        720,
        170,
        [...go, step('break', `Plant charges on generators in ${t.name}`, 3, ground(p, t), t.id)],
        { town: t.id },
      )
    case 'hostages':
      return job(
        'Leverage',
        `Take two citizens of ${t.name} aboard. Their council will listen.`,
        p,
        760,
        170,
        [
          ...go,
          step('grab', 'Take citizens captive. Press E near them', 2, ground(p, t), t.id),
          step('beamed', 'Beam up with both captives beside you', 2),
        ],
        { town: t.id },
      )
    case 'hunt': {
      const name = pick(people)
      return job(
        'Wanted: ' + name,
        `${name} hides in ${t.name} on ${planets[p].name}. Dead is fine.`,
        p,
        740,
        160,
        [...go, step('slay', `Find and defeat ${name}`, 1, ground(p, t), 'mark' + c.n)],
        { town: t.id, name, tag: 'mark' + c.n },
      )
    }
    case 'heist': {
      const thing = pick(things)
      return job(
        'Vault job',
        `${t.name} keeps ${thing} in its vault. Get in, crack it, get out. The guards will take it personally.`,
        p,
        1050,
        200,
        [
          ...go,
          step('rob', `Crack the vault in ${t.name}`, 1, ground(p, t, 'vault'), t.id),
          step('beamed', 'Escape: hold H to beam up', 1),
        ],
        { town: t.id },
      )
    }
    case 'smuggle': {
      const to = pick(planetIds.filter((v) => v !== p)),
        end = pick(c.towns.filter((v) => v.planet === to))
      return job(
        'No questions',
        `Take unmarked goods from ${t.name} and sell them in ${end.name} on ${planets[to].name}. Patrols may stop you.`,
        p,
        980,
        190,
        [
          ...go,
          step('goods', `Pick up the goods at the vault in ${t.name}`, 1, ground(p, t, 'vault'), t.id),
          step('land', `Fly to ${planets[to].name} and beam down`, 1, gate(to), to),
          step('sell', `Sell the goods to the buyer in ${end.name}`, 1, ground(to, end), end.id),
        ],
        { town: t.id, other: to },
      )
    }
    case 'kidnap': {
      const name = pick(people),
        to = pick(planetIds.filter((v) => v !== p)),
        end = pick(c.towns.filter((v) => v.planet === to))
      return job(
        'Delivery: ' + name,
        `A client on ${planets[to].name} wants to talk to ${name}. Alive. Use stun, whipcord or words.`,
        p,
        1150,
        230,
        [
          ...go,
          step('grab', `Find ${name} in ${t.name} and press E to cuff them`, 1, ground(p, t), 'mark' + c.n),
          step('beamed', 'Hold H to beam up with your captive', 1),
          step('land', `Fly to ${planets[to].name} and beam down`, 1, gate(to), to),
          step(
            'deliver',
            `Hand ${name} to the client at the cage in ${end.name}`,
            1,
            ground(to, end, 'cage'),
            end.id,
          ),
        ],
        { town: t.id, other: to, name, tag: 'mark' + c.n },
      )
    }
    default:
      return
  }
}
// The first job waits close to home and teaches the basics of each faction.
export function firstJob(c: Ctx): Job {
  const j = makeJob(c, c.faction === 'republic' ? 'inspect' : c.faction === 'separatist' ? 'invade' : 'hunt')!
  if (c.faction === 'republic') {
    j.brief = `Smugglers use the lanes near ${planets[c.here].name}. Hail a freighter, board it and check its papers.`
    j.steps[0].text = 'Inspect a ship. Target one and press H'
    j.steps[0].need = 1
  }
  return j
}
export const stationName = (s: keyof typeof stations) => stations[s].name
