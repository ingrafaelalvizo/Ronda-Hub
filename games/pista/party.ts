// Track party. A closed ring of straight runs and bends. Kits swap a stretch for something meaner with the same
// footprint, so whatever the players do, the road stays closed and drivable.
import { clamp } from './car'
import { dress, type Joint } from './course'
import { exitOf, inside, kindAt, overlap, type Piece, type Theme, type TrackData } from './track'
import { chain, extend } from './tracks'

export type Kit = {
  id: string
  name: string
  note: string
  cells: number
  road: string
  other?: string
  bend?: boolean
  mean: number
}
// `other` is tried when the first version has no room beside the road.
export const kits: Kit[] = [
  {
    id: 'boost',
    name: 'Booster',
    note: 'Everybody loves speed. Before a bend, maybe not.',
    cells: 1,
    road: 'X',
    mean: 1,
  },
  {
    id: 'jump',
    name: 'Jump',
    note: 'Hit it with speed or end up in the ditch.',
    cells: 3,
    road: 'J',
    mean: 2,
  },
  { id: 'leap', name: 'Canyon leap', note: 'A very long way to fly.', cells: 5, road: 'K', mean: 3 },
  {
    id: 'loop',
    name: 'Loop',
    note: 'Upside down is just a phase.',
    cells: 5,
    road: 'P Z-',
    other: 'P- Z',
    mean: 2,
  },
  {
    id: 'hammer',
    name: 'Swinging hammers',
    note: 'Two hammers with bad timing.',
    cells: 2,
    road: 'h',
    mean: 3,
  },
  { id: 'spinner', name: 'Spinning arm', note: 'Pick the right side.', cells: 2, road: 's', mean: 3 },
  { id: 'slider', name: 'Sliding blocks', note: 'They always slide your way.', cells: 2, road: 'l', mean: 3 },
  { id: 'bumper', name: 'Pinball bumpers', note: 'Boing.', cells: 2, road: 'b', mean: 3 },
  { id: 'ice', name: 'Ice rink', note: 'Three cells without grip.', cells: 3, road: '3S:2', mean: 2 },
  { id: 'mud', name: 'Dirt road', note: 'Great news for rally tyres.', cells: 3, road: '3S:1', mean: 1 },
  { id: 'hump', name: 'Hump', note: 'Light at the top, heavy below.', cells: 2, road: 'M', mean: 1 },
  { id: 'waves', name: 'Washboard', note: 'Hold on to your teeth.', cells: 2, road: 'V', mean: 1 },
  { id: 'narrow', name: 'Narrow', note: 'Room for one and a half cars.', cells: 2, road: 'N', mean: 2 },
  { id: 'split', name: 'Split path', note: 'Left or right. Decide now.', cells: 4, road: 'Y', mean: 1 },
  {
    id: 'dodge',
    name: 'Quick swerve',
    note: 'Out and back in again.',
    cells: 4,
    road: 'Z Z-',
    other: 'Z- Z',
    mean: 2,
  },
  { id: 'hill', name: 'Hilltop', note: 'Nobody sees what comes after.', cells: 4, road: 'U U-', mean: 2 },
  {
    id: 'bank',
    name: 'Banked bend',
    note: 'Turns a bend into a slingshot.',
    cells: 0,
    road: 'B',
    bend: true,
    mean: 1,
  },
  {
    id: 'icebend',
    name: 'Ice bend',
    note: 'A bend nobody asked for.',
    cells: 0,
    road: ':2',
    bend: true,
    mean: 3,
  },
  { id: 'mudbend', name: 'Dirt bend', note: 'Sideways season.', cells: 0, road: ':1', bend: true, mean: 2 },
]
export type Item = { kit: number; part: number; at: number; by: string; other?: boolean }
export type Ring = { base: number; items: Item[] }
type Part = { bend: boolean; join: Joint; cells: number; word: string; first: number }
type Base = { name: string; theme: Theme; road: string; at: [number, number, number] }
export const bases: Base[] = [
  { name: 'Party field', theme: 'meadow', road: '3 C 15 C 3 C 3 C- 9 C 3 C 5 C- 3 C 2', at: [8, 14, 0] },
  { name: 'Leaf yard', theme: 'autumn', road: '7 W 4 C 3 C- 6 C 3 W 9 C- 3 C 1 C 6', at: [9, 19, 0] },
  { name: 'Beach club', theme: 'coast', road: '4 C 9 C- 3 C 2 W 7 C 5 C- 4 C 7 C 3', at: [8, 21, 0] },
]
const parsed = new Map<number, Part[]>()
export function parts(base: number): Part[] {
  let list = parsed.get(base)
  if (list) return list
  list = []
  const b = bases[base]
  let join = chain('S', ...b.at)
      .pieces.slice(0, 1)
      .map(exitOf)[0] as Joint,
    first = 0
  for (const word of b.road.split(' ')) {
    const bend = !/^\d+$/.test(word),
      cells = bend ? 0 : Number(word)
    list.push({ bend, join, cells, word, first })
    join = extend(bend ? word : word + 'S', join).end
    first += bend ? 1 : cells
  }
  parsed.set(base, list)
  return list
}
const bendWord = (word: string, kit: Kit) =>
  kit.id === 'bank' ? word.replace('C', 'B').replace('W', 'O') : word + kit.road
const itemPieces = (base: number, i: Item) => {
  const p = parts(base)[i.part],
    kit = kits[i.kit]
  if (p.bend) return extend(bendWord(p.word, kit), p.join).pieces
  const from = i.at ? extend(i.at + 'S', p.join).end : p.join
  return extend(i.other ? kit.other! : kit.road, from).pieces
}
export function ringPieces(r: Ring): Piece[] {
  const out = chain('S', ...bases[r.base].at).pieces.slice(0, 1)
  parts(r.base).forEach((p, n) => {
    const own = r.items.filter((i) => i.part === n).sort((a, b) => a.at - b.at)
    if (p.bend)
      out.push(
        ...(own[0]
          ? itemPieces(r.base, own[0]).map((q) => ({ ...q, by: own[0].by }))
          : extend(p.word, p.join).pieces),
      )
    else {
      let at = 0
      const plain = (to: number) => {
        if (to > at) out.push(...extend(to - at + 'S', at ? extend(at + 'S', p.join).end : p.join).pieces)
      }
      for (const i of own) {
        plain(i.at)
        out.push(...itemPieces(r.base, i).map((q) => ({ ...q, by: i.by })))
        at = i.at + kits[i.kit].cells
      }
      plain(p.cells)
    }
  })
  return out
}
const flying = ['jump', 'leap', 'loop']
// A flight must never end right in front of a slippery bend. Nobody could take that corner.
function tooClose(r: Ring, item: Item) {
  const kit = kits[item.kit],
    all = parts(r.base),
    n = all.length,
    slick = (i: Item) => kits[i.kit].id === 'icebend' || kits[i.kit].id === 'mudbend'
  if (slick(item)) {
    const last = (item.part + n - 1) % n
    return r.items.some(
      (i) =>
        i.part === last && flying.includes(kits[i.kit].id) && i.at + kits[i.kit].cells > all[last].cells - 2,
    )
  }
  if (!flying.includes(kit.id)) return false
  const room = all[item.part].cells - item.at - kit.cells
  return room < 1 || (room < 2 && r.items.some((i) => i.part === (item.part + 1) % n && slick(i)))
}
// Adds a kit. Older kits under it give way. Returns undefined when there is no room.
export function putKit(r: Ring, item: Item): Ring | undefined {
  const p = parts(r.base)[item.part],
    kit = kits[item.kit]
  if (!p || !kit || !!kit.bend !== p.bend) return
  if (p.bend ? item.at !== 0 : !Number.isInteger(item.at) || item.at < 0 || item.at + kit.cells > p.cells)
    return
  // The grid needs a clean first cell.
  if (item.part === 0 && item.at < 1) return
  if (tooClose(r, item)) return
  const keep = r.items.filter(
    (i) =>
      i.part !== item.part ||
      (!p.bend && (i.at >= item.at + kit.cells || i.at + kits[i.kit].cells <= item.at)),
  )
  for (const other of kit.other ? [false, true] : [false]) {
    const next = {
        base: r.base,
        items: [
          ...keep,
          { kit: item.kit, part: item.part, at: item.at, by: item.by, ...(other ? { other } : {}) },
        ],
      },
      mine = itemPieces(r.base, next.items.at(-1)!),
      rest = ringPieces({ base: r.base, items: next.items }).filter(
        (q) => !mine.some((m) => m.x === q.x && m.z === q.z && m.k === q.k),
      )
    if (mine.every((m) => inside(m) && !rest.some((q) => overlap(m, q)))) return next
  }
}
export function places(r: Ring, kit: number): { part: number; at: number }[] {
  const out: { part: number; at: number }[] = []
  parts(r.base).forEach((p, part) => {
    if (!!kits[kit].bend !== p.bend) return
    for (let at = 0; at <= (p.bend ? 0 : p.cells - kits[kit].cells); at++)
      if (putKit(r, { kit, part, at, by: '' })) out.push({ part, at })
  })
  return out
}
const dressed = new Map<number, TrackData['decor']>()
export function ringData(r: Ring): TrackData {
  const b = bases[r.base]
  if (!dressed.has(r.base))
    dressed.set(r.base, dress(b.theme, ringPieces({ base: r.base, items: [] }), 5 + r.base))
  const pieces = ringPieces(r)
  // Scenery makes way for wide kits.
  const decor = dressed.get(r.base)!.filter(
    (d) =>
      !pieces.some((p) =>
        overlap(p, {
          k: kindAt.short,
          x: Math.floor(d.x / 2),
          z: Math.floor(d.z / 2),
          y: 0,
          d: 0,
          m: 0,
          s: 0,
        }),
      ),
  )
  return { v: 1, id: 'party', name: b.name, theme: b.theme, pieces, decor }
}
// Three different kits. Later rounds get nastier.
export function deal(round: number, rand: () => number): number[] {
  const out: number[] = []
  while (out.length < 3) {
    const n = Math.floor(rand() * kits.length),
      wish = clamp(1 + round * 0.4 + rand() * 1.6, 1, 3)
    if (
      out.includes(n) ||
      Math.abs(kits[n].mean - wish) > 1.1 ||
      (kits[n].bend && out.some((o) => kits[o].bend))
    )
      continue
    out.push(n)
  }
  return out
}
