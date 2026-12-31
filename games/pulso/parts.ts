// Parts catalog and parcel looks. Shared by the rules, the server and the interface.
export const kinds = [
  'belt',
  'splitter',
  'merger',
  'tunnel',
  'sorter',
  'buffer',
  'pusher',
  'bin',
  'stamper',
  'painter',
  'wrapper',
  'packer',
  'scanner',
  'scale',
  'button',
  'lever',
  'lamp',
  'buzzer',
  'and',
  'or',
  'not',
  'xor',
  'latch',
  'counter',
  'timer',
  'compare',
  'chute',
  'dock',
  'block',
] as const
export type Kind = (typeof kinds)[number]
export const K = Object.fromEntries(kinds.map((k, i) => [k, i])) as Record<Kind, number>
export type Category = 'move' | 'make' | 'sense' | 'logic'
export const categories: { id: Category; name: string; key: string }[] = [
  { id: 'move', name: 'Move', key: 'Z' },
  { id: 'make', name: 'Make', key: 'X' },
  { id: 'sense', name: 'Sense', key: 'C' },
  { id: 'logic', name: 'Logic', key: 'V' },
]
export type Def = {
  name: string
  cat?: Category
  tip: string // one short sentence
  cost: number // cogs
  ins: string[]
  out?: string
  turns?: boolean
  flips?: boolean
  start?: number // default setting
  range?: [number, number]
  setting?: string
}
export const filters = [
  'any parcel',
  'plain',
  'red',
  'blue',
  'yellow',
  'green',
  'junk',
  'stamped',
  'wrapped',
  'box',
  'heavy',
]
export const paints = ['plain', 'red', 'blue', 'yellow', 'green']
export const notes = [
  'C4',
  'D4',
  'E4',
  'F4',
  'G4',
  'A4',
  'B4',
  'C5',
  'D5',
  'E5',
  'F5',
  'G5',
  'A5',
  'B5',
  'C6',
]
export const feeds = ['plain', 'red', 'blue', 'yellow', 'green', 'mixed', 'mixed with junk']
export const paces = [2, 4, 6, 10]
const move = { cat: 'move', turns: true } as const,
  make = { cat: 'make', turns: true } as const,
  sense = { cat: 'sense', ins: [] as string[] } as const,
  gate = { cat: 'logic', cost: 2, out: 'on' } as const
export const defs: Record<Kind, Def> = {
  belt: { ...move, name: 'Belt', tip: 'Rolls parcels one tile per beat.', cost: 1, ins: [] },
  splitter: {
    ...move,
    name: 'Splitter',
    tip: 'Deals parcels out to its open sides in turn.',
    cost: 3,
    ins: [],
  },
  merger: {
    ...move,
    name: 'Merger',
    tip: 'Joins up to three belts and takes turns fairly.',
    cost: 3,
    ins: [],
  },
  tunnel: {
    ...move,
    name: 'Tunnel',
    tip: 'Goes under up to five tiles. Place a way in and a way out.',
    cost: 3,
    ins: [],
  },
  sorter: {
    ...move,
    name: 'Sorter',
    tip: 'Turns the chosen parcels aside. A wire decides instead when connected.',
    cost: 4,
    ins: ['turn aside'],
    flips: true,
    start: 2,
    range: [0, 10],
    setting: 'Turns aside',
  },
  buffer: {
    ...move,
    name: 'Buffer',
    tip: 'Holds up to eight parcels. A wire tells it when to let go.',
    cost: 4,
    ins: ['let go'],
    out: 'held',
  },
  pusher: {
    ...move,
    name: 'Pusher',
    tip: 'Shoves the parcel in front of it sideways when powered.',
    cost: 3,
    ins: ['push'],
  },
  bin: { cat: 'move', name: 'Recycler', tip: 'Swallows anything. Good for junk.', cost: 2, ins: [] },
  stamper: {
    ...make,
    name: 'Stamper',
    tip: 'Stamps a star. A wire picks which parcels get it.',
    cost: 5,
    ins: ['stamp'],
  },
  painter: {
    ...make,
    name: 'Painter',
    tip: 'Paints the parcel and covers any stamp.',
    cost: 6,
    ins: ['paint'],
    start: 1,
    range: [1, 4],
    setting: 'Paint',
  },
  wrapper: {
    ...make,
    name: 'Wrapper',
    tip: 'Wraps with a ribbon and covers any stamp.',
    cost: 6,
    ins: ['wrap'],
  },
  packer: {
    ...make,
    name: 'Packer',
    tip: 'Gathers parcels in a box. Closes when powered, or at six.',
    cost: 7,
    ins: ['close'],
    out: 'inside',
  },
  scanner: {
    ...sense,
    turns: true,
    name: 'Scanner',
    tip: 'Turns on while a chosen parcel is under it.',
    cost: 3,
    out: 'seen',
    start: 0,
    range: [0, 10],
    setting: 'Looks for',
  },
  scale: {
    ...sense,
    turns: true,
    name: 'Scale',
    tip: 'Sends the weight of the parcel on it.',
    cost: 3,
    out: 'weight',
  },
  button: { ...sense, name: 'Button', tip: 'Sends one pulse per press.', cost: 1, out: 'pulse' },
  lever: { ...sense, name: 'Lever', tip: 'Stays on until pulled again.', cost: 1, out: 'on' },
  lamp: {
    ...sense,
    name: 'Lamp',
    tip: 'Lights up while powered.',
    cost: 1,
    ins: ['light'],
    start: 0,
    range: [0, 4],
    setting: 'Colour',
  },
  buzzer: {
    ...sense,
    name: 'Buzzer',
    tip: 'Plays its note on every new signal.',
    cost: 2,
    ins: ['ring'],
    start: 0,
    range: [0, 14],
    setting: 'Note',
  },
  and: { ...gate, name: 'And', tip: 'On when both wires are on.', ins: ['one', 'two'] },
  or: { ...gate, name: 'Or', tip: 'On when any wire is on.', ins: ['one', 'two'] },
  not: { ...gate, name: 'Not', tip: 'On when its wire is off.', ins: ['flip'] },
  xor: { ...gate, name: 'Xor', tip: 'On when exactly one wire is on.', ins: ['one', 'two'] },
  latch: {
    ...gate,
    name: 'Latch',
    tip: 'Remembers. One wire turns it on, the other off.',
    cost: 3,
    ins: ['set', 'reset'],
  },
  counter: {
    ...gate,
    name: 'Counter',
    tip: 'Counts signals and pulses each time it fills up.',
    cost: 3,
    ins: ['count', 'reset'],
    out: 'full',
    start: 4,
    range: [2, 12],
    setting: 'Fires every',
  },
  timer: {
    ...gate,
    name: 'Delay',
    tip: 'Repeats its wire some beats later. Unwired, it ticks.',
    cost: 3,
    ins: ['delay'],
    out: 'later',
    start: 2,
    range: [1, 20],
    setting: 'Beats',
  },
  compare: {
    ...gate,
    name: 'Compare',
    tip: 'Checks a number against its setting.',
    cost: 3,
    ins: ['number', 'against'],
    start: 4,
    range: [0, 220],
    setting: 'On when',
  },
  chute: {
    ...move,
    cat: undefined,
    name: 'Chute',
    tip: 'New parcels arrive here.',
    cost: 0,
    ins: [],
    start: 1,
    range: [0, 63],
    setting: 'Sends',
  },
  dock: { name: 'Truck', tip: 'Loads exactly what its ticket shows.', cost: 0, ins: [] },
  block: { name: 'Crates', tip: 'In the way.', cost: 0, ins: [] },
}
export const def = (k: number) => defs[kinds[k]]
export const ops = ['≥', '<', '=']
// Clamp a setting into the range of its part. Compare packs operator and number as op * 100 + number.
export function fit(k: number, v: number) {
  const d = def(k)
  if (!d.range) return 0
  const n = Math.min(d.range[1], Math.max(d.range[0], v))
  if (k === K.compare) return Math.floor(n / 100) * 100 + Math.min(20, n % 100)
  if (k === K.chute) return Math.min(6, n % 10) + Math.min(3, Math.floor(n / 10)) * 10
  return n
}
// The next setting when a player tunes a part in place.
export function cycle(k: number, v: number, by: number) {
  const d = def(k)
  if (!d.range) return v
  if (k === K.compare) return Math.floor(v / 100) * 100 + (((v % 100) + by + 21) % 21)
  if (k === K.chute) return Math.floor(v / 10) * 10 + (((v % 10) + by + 7) % 7)
  const n = d.range[1] - d.range[0] + 1
  return d.range[0] + ((v - d.range[0] + by + n) % n)
}
export function settingText(k: number, v: number) {
  switch (kinds[k]) {
    case 'sorter':
    case 'scanner':
      return filters[v]
    case 'painter':
    case 'lamp':
      return v || k === K.painter ? paints[v] : 'white'
    case 'buzzer':
      return notes[v]
    case 'counter':
    case 'timer':
      return String(v)
    case 'compare':
      return ops[Math.floor(v / 100)] + ' ' + (v % 100)
    case 'chute':
      return feeds[v % 10] + ', every ' + paces[Math.floor(v / 10)] + ' beats'
    default:
      return ''
  }
}

// A look is one integer: colour 0-2, stamp 3, wrap 4, weight 5-8, box contents from bit 9 with 3 bits per colour.
export const JUNK = 5
export const STAMP = 8
export const WRAP = 16
const letters = 'prbygj'
export const colour = (k: number) => k & 7
export const weight = (k: number) => (k >> 5) & 15
export const isBox = (k: number) => k >> 9 > 0
export const inside = (k: number) => [0, 1, 2, 3, 4].map((c) => (k >> (9 + c * 3)) & 7)
export const units = (k: number) => (isBox(k) ? inside(k).reduce((a, b) => a + b, 0) : 1)
export const face = (k: number) => k & ~(15 << 5) // everything a ticket can show. Weight stays hidden
export const heavy = (k: number) => weight(k) >= 5
export function boxOf(looks: readonly number[]) {
  let k = 0,
    kg = 0
  for (const l of looks) {
    k += 1 << (9 + colour(l) * 3)
    kg += weight(l)
  }
  return k | (Math.min(15, kg) << 5)
}
// Text form used by levels and tests: colour letter, optional weight, * stamped, # wrapped, [rrbb] for a box.
export function look(s: string): number {
  const m = /^(\[[prbyg]{1,6}\]|[prbygj])(\d*)([*#]*)$/.exec(s)
  if (!m) throw Error('Bad look ' + s)
  const box = m[1].length > 1
  let k = box ? boxOf([...m[1].slice(1, -1)].map((c) => letters.indexOf(c))) : letters.indexOf(m[1])
  k = face(k) | (Math.min(15, m[2] ? +m[2] : box ? 8 : 3) << 5)
  if (m[3].includes('*')) k |= STAMP
  if (m[3].includes('#')) k |= WRAP
  return k
}
export function matches(filter: number, k: number) {
  if (filter === 0) return true
  if (filter <= 6) return !isBox(k) && colour(k) === filter - 1
  if (filter === 7) return !!(k & STAMP)
  if (filter === 8) return !!(k & WRAP)
  if (filter === 9) return isBox(k)
  return heavy(k)
}
export function lookText(k: number) {
  const name = isBox(k)
    ? 'box of ' + units(k)
    : colour(k) === JUNK
      ? 'junk'
      : ['plain', 'red', 'blue', 'yellow', 'green'][colour(k)] + ' parcel'
  return (k & WRAP ? 'wrapped ' : '') + (k & STAMP ? 'stamped ' : '') + name
}
