// Reads the exact state of the car after the key turns and decides what happens on the road.
import {
  boltName,
  classNames,
  corners,
  cylinders,
  kinds,
  leads,
  slots,
  wireColors,
  type Class,
  type Kind,
  type V3,
} from './data'
import {
  boltLevel,
  boltPos,
  slotPos,
  machinePos,
  partPos,
  leadPos,
  fillPos,
  boltsOf,
  camGood,
  exists,
  filled,
  inEngineBay,
  mounted,
  partAt,
  splitBolt,
  type State,
} from './rules'

export type Ending =
  | 'purr'
  | 'explode'
  | 'drop'
  | 'seize'
  | 'wheel'
  | 'stall'
  | 'steam'
  | 'crash'
  | 'backfire'
  | 'electric'
  | 'launch'
  | 'drag'
  | 'dead'
  | 'ramp'
  | 'smoke'
export type Fault = { text: string; stars: number; fx?: Ending; what?: string }
export type Verdict = {
  fx: Ending
  cause: string
  what: string // part, tool or corner that the cutscene shows
  stars: number
  faults: Fault[]
  base: number
  tip: number
  cost: number
  pay: number
}
// The most spectacular problem wins the cutscene.
const order: Ending[] = [
  'electric',
  'dead',
  'ramp',
  'drop',
  'wheel',
  'explode',
  'crash',
  'launch',
  'steam',
  'seize',
  'backfire',
  'drag',
  'stall',
  'smoke',
  'purr',
]
export const headlines: Record<Ending, string> = {
  purr: 'Purring like a kitten',
  explode: 'It blew up',
  drop: 'The engine fell out',
  seize: 'The engine seized',
  wheel: 'The wheel left without it',
  stall: 'Stalled at the light',
  steam: 'Boiled over',
  crash: 'No brakes',
  backfire: 'Backfiring all the way',
  electric: 'Electrical fire',
  launch: 'Tool through the hood',
  drag: 'Dragging the exhaust',
  dead: 'It does not start',
  ramp: 'Drove off the lift',
  smoke: 'Smoked out the street',
}
const cornerName: Record<string, string> = {
  FL: 'front left',
  FR: 'front right',
  RL: 'rear left',
  RR: 'rear right',
}
export type Pin = { text: string; at: V3 }
export function verdict(s: State, pins?: Pin[]): Verdict {
  const faults: Fault[] = []
  // Locate faults at inspection time. Grouped entries (e.g. wheel nuts) get individual positions.
  let targets: string[] = []
  function add(text: string, stars: number, fx?: Ending, what?: string) {
    faults.push({ text, stars, fx, what })
    if (!pins) return
    for (const k of targets) {
      const at = k.startsWith('@')
        ? partPos(s, k.slice(1))
        : k.includes(':')
          ? boltPos(s, ...splitBolt(k))
          : k === 'oil' || k === 'cool'
            ? fillPos(s, k, e)
            : slots[k]
              ? slotPos(s, k)
              : leads[k]
                ? leadPos(s, k)
                : machinePos(s, k)
      pins.push({ text, at })
    }
  }
  const e = mounted(s)
  targets = ['drop']
  if (s.lift > 0.3) add('The car was still up on the lift', 2.5, 'ramp')
  if (s.mods.spill) {
    targets = [s.mods.spill]
    add('Gasoline in the wrong port · Flush in Freestyle', 3, 'explode', 'spill')
  }
  // Bolts of one class are reported together.
  const groups = new Map<
    string,
    { weak: number; loose: number; over: number; broken: number; n: number; cls: Class }
  >()
  const group = (key: string) => {
    const g = { weak: 0, loose: 0, over: 0, broken: 0, n: 0, cls: slots[key].cls }
    for (const b of boltsOf(key)) {
      const l = boltLevel(s, b)
      g.n++
      if (l === 'out' || l === 'finger') g.weak++
      else if (l === 'loose') g.loose++
      else if (l === 'over') g.over++
      else if (l === 'broken') g.broken++
    }
    groups.set(key, g)
    return g
  }
  const count = (n: number, one: string) => (n === 1 ? 'A ' + one : `${n} ${one}s`)
  const bolts = (key: string, where: string, fx: Ending, limit: number, what = '') => {
    const g = group(key),
      one = boltName[g.cls].toLowerCase(),
      bad = g.weak + g.broken
    const at = (...levels: string[]) => {
      if (pins) targets = boltsOf(key).filter((b) => levels.includes(boltLevel(s, b)))
    }
    at('finger', 'out', 'broken')
    if (bad >= limit) add(`${count(bad, one)} left loose${where}`, 2.5, fx, what)
    else if (bad) add(`${count(bad, one)} left loose${where}`, 1, undefined, what)
    at('loose')
    if (g.loose) add(`${count(g.loose, one)} under torque${where}`, 0.5)
    at('over')
    if (g.over) add(`${count(g.over, one)} over torque${where}`, 0.5)
    targets = [key]
  }
  // Engine and everything that makes it run.
  targets = ['engine']
  if (!e) add('There is no engine in it', 5, 'dead')
  else {
    bolts('engine', '', 'drop', 2)
    if (s.parts[e].bad) add('It still has the dead engine', 4, 'dead')
    targets = ['fuel']
    if (s.leads.fuel.at !== e + '.fuel') add('Fuel line not connected', 3, 'explode')
    targets = ['loom']
    if (s.leads.loom.at !== e + '.loom') add('Engine loom not plugged in', 2.5, 'stall')
    targets = [e + '.crank']
    if (!filled(s, e + '.crank')) add('No crankshaft inside', 4, 'dead')
    const missing = cylinders.map((_, i) => e + '.p' + (i + 1)).filter((k) => !filled(s, k)),
      pistons = missing.length
    targets = missing
    if (pistons) add(`${count(pistons, 'piston')} missing`, 2.5, 'backfire')
    targets = [e + '.head']
    if (!filled(s, e + '.head')) add('No cylinder head', 4, 'dead')
    else if (e === 'b') bolts(e + '.head', '', 'seize', 2)
    targets = [e + '.gasket']
    if (!filled(s, e + '.gasket')) add('Head gasket forgotten', 2.5, 'steam')
    targets = [e + '.tbelt']
    if (!filled(s, e + '.tbelt')) add('Timing belt forgotten', 3, 'dead')
    else if (e === 'b' && !camGood(s, 'b')) add('Timing marks not lined up', 2.5, 'backfire')
    targets = [e + '.cover']
    if (!filled(s, e + '.cover')) add('Valve cover forgotten', 2.5, 'seize')
    else if (e === 'b') bolts(e + '.cover', '', 'seize', 2)
    const absent: string[] = [],
      burnt: string[] = [],
      under: string[] = [],
      over: string[] = [],
      loose: string[] = [],
      wrong: string[] = []
    let bare = 0,
      foul = 0,
      swapped: string[] = []
    let slack = 0,
      tight = 0
    for (let i = 0; i < 4; i++) {
      const key = `${e}.plug${i + 1}`,
        id = partAt(s, key)
      if (!id) {
        bare++
        absent.push(key)
      } else {
        if (s.parts[id].bad) {
          foul++
          burnt.push(key)
        }
        const l = boltLevel(s, key + ':0')
        if (l === 'out' || l === 'finger' || l === 'broken') {
          bare++
          absent.push(key)
        } else if (l === 'loose') {
          slack++
          under.push(key)
        } else if (l === 'over') {
          tight++
          over.push(key)
        }
      }
    }
    let off = 0
    s.fire.forEach((cylinder, i) => {
      const at = s.leads['w' + (i + 1)].at
      if (!at) {
        off++
        loose.push('w' + (i + 1))
      } else if (at !== e + '.w' + (cylinder + 1)) {
        swapped.push(wireColors[i].toLowerCase())
        wrong.push('w' + (i + 1))
      }
    })
    targets = absent
    if (bare) add(`${count(bare, 'spark plug')} missing or loose`, 2, 'backfire')
    targets = burnt
    if (foul) add(`${count(foul, 'spark plug')} still burnt`, 2, 'backfire')
    targets = under
    if (slack) add(`${count(slack, 'spark plug')} under torque`, 0.5)
    targets = over
    if (tight) add(`${count(tight, 'spark plug')} over torque`, 0.5)
    targets = loose
    if (off)
      add(
        off === 4 ? 'All plug wires off' : `${count(off, 'plug wire')} off`,
        off === 4 ? 3 : 2,
        off === 4 ? 'dead' : 'backfire',
      )
    targets = wrong
    if (swapped.length) add(`Plug wires swapped: ${swapped.join(', ')}`, 2, 'backfire')
    targets = [e + '.belt']
    const drive = partAt(s, e + '.belt')
    if (!drive) add('Drive belt missing', 2, 'steam')
    else if (s.parts[drive].bad) add('Drive belt still worn', 1.5, 'steam')
    const filter = partAt(s, e + '.filter'),
      sump = boltLevel(s, e + '.sump:0'),
      oil = s.oil[e]
    targets = [e + '.filter']
    if (!filter) add('Oil filter missing', 2.5, 'seize')
    else if (s.parts[filter].bad) add('Old oil filter left on', 1)
    if (filter && boltLevel(s, e + '.filter:0') !== 'ok') add('Oil filter loose', 2, 'seize')
    targets = [e + '.sump:0']
    if (sump === 'out' || sump === 'finger' || sump === 'broken') add('Drain plug loose', 2.5, 'seize')
    else if (sump !== 'ok') add(`Drain plug ${sump === 'over' ? 'over' : 'under'} torque`, 0.5)
    targets = ['oil']
    if (oil < 0.5) add(oil < 0.08 ? 'No oil in the engine' : 'Far too little oil', 3, 'seize')
    else if (oil < 0.8) add('Oil a bit low', 0.5)
    else if (oil > 1.18) add('Far too much oil', 1.5, 'smoke')
    targets = [e + '.sump:0']
    if (s.old && e === 'a') add('Old oil never drained', 1)
  }
  // Power.
  const battery = partAt(s, 'battery'),
    { red, black } = s.leads
  targets = ['battery']
  if (!battery) add('No battery', 3, 'dead')
  else {
    if (red.at === 'minus' || black.at === 'plus') add('Battery connected the wrong way round', 3, 'electric')
    else if (!red.at || !black.at) add('Battery clamp not connected', 3, 'dead')
    if (s.parts[battery].bad) add('Battery is dead', 2.5, 'dead')
    bolts('battery', '', 'stall', 9)
  }
  // Cooling.
  const radiator = partAt(s, 'radiator')
  targets = ['radiator']
  if (!radiator) add('No radiator', 3, 'steam')
  else {
    if (s.parts[radiator].bad) add('Radiator still cracked', 2, 'steam')
    bolts('radiator', '', 'steam', 9)
  }
  const open = ['topr', 'tope', 'botr', 'bote'].filter((l) => !s.leads[l].at)
  targets = open
  if (open.length) add(`${leads[open[0]].name} not connected`, 2.5, 'steam')
  else if (radiator && s.cool < 0.5) {
    targets = ['cool']
    add('Hardly any coolant', 2, 'steam')
  } else if (radiator && s.cool < 0.72) {
    targets = ['cool']
    add('Coolant a bit low', 0.5)
  }
  // Wheels, brakes and exhaust.
  for (const c of corners) {
    const at = ` on the ${cornerName[c]} wheel`,
      w = partAt(s, 'wheel' + c)
    targets = ['wheel' + c]
    if (!w) add(`${cornerName[c][0].toUpperCase() + cornerName[c].slice(1)} wheel missing`, 3, 'wheel', c)
    else {
      bolts('wheel' + c, at, 'wheel', 2, c)
      if (s.parts[w].bad) add('Flat tyre' + at, 2, 'wheel', c)
    }
    if (c[0] !== 'F') continue
    const pads = partAt(s, 'pads' + c),
      disc = partAt(s, 'disc' + c)
    targets = ['pads' + c]
    if (!pads) add(`No brake pads${at}`, 3, 'crash', c)
    else if (s.parts[pads].bad) add(`Worn brake pads${at}`, 2.5, 'crash', c)
    targets = ['disc' + c]
    if (!disc) add(`No brake disc${at}`, 3, 'crash', c)
    else if (s.parts[disc].bad) add(`Scored brake disc${at}`, 1.5, 'crash', c)
    targets = ['caliper' + c]
    if (!filled(s, 'caliper' + c)) add(`Brake caliper missing${at}`, 3, 'crash', c)
    else bolts('caliper' + c, at, 'crash', 2, c)
  }
  const muffler = partAt(s, 'muffler')
  targets = ['muffler']
  if (!muffler) add('No muffler', 2, 'drag')
  else {
    if (s.parts[muffler].bad) add('Muffler still full of holes', 1.5, 'backfire')
    bolts('muffler', '', 'drag', 1)
  }
  // Things that stayed under the hood.
  for (const [id, p] of Object.entries(s.parts)) {
    if (!inEngineBay(s, p)) continue
    targets = ['@' + id]
    add(`${kinds[p.k].name} forgotten under the hood`, kinds[p.k].tool ? 1.5 : 1, 'launch', id)
  }
  targets = ['hood']
  if (s.hood > 0.1) add('Hood left open', 0.5)
  targets = boltsBroken(s)
  const snapped = targets.length
  if (snapped) add(`${count(snapped, 'snapped bolt')}`, Math.min(1.5, snapped * 0.5))

  const fx = s.mods.spill ? 'explode' : (order.find((o) => faults.some((f) => f.fx === o)) ?? 'purr'),
    main = faults.find((f) => f.fx === fx)
  const stars = Math.max(
    fx === 'purr' ? 1 : 0,
    Math.min(fx === 'purr' ? 5 : 3, Math.round((5 - faults.reduce((a, f) => a + f.stars, 0)) * 2) / 2),
  )
  const base = Math.round((s.car.pay * stars) / 5),
    tip = stars >= 4 ? Math.round(s.car.pay * 0.5 * Math.max(0, s.left / s.limit)) : 0
  const cost = s.waste.reduce((a, w) => a + w.cost, 0) + wasted(s)
  return {
    fx,
    cause: main?.text ?? '',
    what: main?.what ?? '',
    stars,
    faults,
    base,
    tip,
    cost,
    pay: Math.max(0, base + tip - cost),
  }
}
const boltsBroken = (s: State) =>
  Object.keys(s.bolts).filter(
    (b) => s.bolts[b] === 9 && exists(s, splitBolt(b)[0]) && filled(s, splitBolt(b)[0]),
  )
// New parts that ended up on the car although the old ones were fine.
export function wasted(s: State) {
  const spare: Partial<Record<Kind, number>> = {}
  let sum = 0
  for (const p of Object.values(s.parts)) if (p.bad) spare[p.k] = (spare[p.k] ?? 0) + 1
  for (const p of Object.values(s.parts)) {
    if (!p.fresh || !slots[p.at] || p.at.startsWith('b.')) continue
    if (spare[p.k]) spare[p.k]!--
    else sum += kinds[p.k].price
  }
  return sum
}
export const specList = (s: State) =>
  (Object.keys(s.spec) as Class[])
    .filter((k) => s.spec[k] && classNames[k])
    .map((k) => [k, s.spec[k]] as const)
