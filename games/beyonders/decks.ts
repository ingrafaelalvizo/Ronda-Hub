// Ship and station interiors as plain data, plus the movement rules for them. No rendering here: the server uses it too.
// Yaw 0 looks toward the nose (-z). Furniture at yaw 0 is used by someone standing on its +z side, looking at -z.
import type { Deck, DeckId, Solid, Spot, SpotKind, StationId, Zone } from './data'

type P = { x: number; z: number }
export type Theme = 'republic' | 'separatist' | 'nomad' | 'corsair' | 'hauler' | StationId
export type Prop = P & {
  kind: string
  yaw?: number
  y?: number
  w?: number
  d?: number
  h?: number
  n?: number
  text?: string
}
// Region where walls become glass. A canopy also opens the ceiling.
export type Pane = P & { w: number; d: number; y0: number; y1: number; every?: number; canopy?: number }
export type Lamp = P & { y?: number; color?: number; power?: number; range?: number }
export type Plan = {
  theme: Theme
  props: Prop[]
  panes: Pane[]
  lamps: Lamp[]
  bay?: P & { r: number; yaw: number }
}

// Footprints: [width, depth, height] or [radius, height]. Anything missing here can be walked through.
const sizes: Record<string, [number, number] | [number, number, number]> = {
  console: [1.5, 0.6, 1.05],
  desk: [1.6, 0.7, 0.95],
  holo: [0.95, 0.95],
  crate: [1.1, 1.1, 1.1],
  bigcrate: [2, 1.6, 1.9],
  barrel: [0.36, 1.1],
  locker: [1.3, 0.5, 2.1],
  bunk: [2.1, 0.9, 1],
  medbed: [2.2, 0.95, 0.9],
  reactor: [0.95, 2.4],
  core: [1.6, 4],
  rack: [1.5, 0.55, 2.1],
  cell: [1.7, 0.18, 2.3],
  game: [0.85, 0.8],
  couch: [2.2, 0.8, 0.9],
  table: [0.6, 0.8],
  pillar: [0.9, 6],
  column: [0.55, 4],
  planter: [1.3, 0.8],
  tree: [0.9, 5],
  fountain: [3.2, 1.2],
  bar: [6, 1, 1.15],
  stage: [3, 0.5],
  arcade: [0.9, 1],
  stall: [3.4, 1.7, 2.6],
  board: [3.2, 0.5, 2.6],
  gantry: [3, 2.6, 1.2],
  bench: [2.2, 0.6, 0.5],
  shelf: [2.4, 0.6, 2.2],
  vend: [1.1, 0.8, 2.1],
  statue: [1.1, 5],
  wartable: [2.6, 1],
  botline: [14, 2.2, 1.2],
  parked: [5.5, 3],
  tools: [1.8, 0.7, 1],
  generator: [1.8, 1.4, 1.6],
  tank: [0.8, 2.6],
  throne: [1.1, 2.4],
  pool: [2.4, 0.3],
  carbon: [1.1, 0.35, 2.2],
  brazier: [0.5, 1.2],
  mast: [0.3, 3],
}
export const sizeOf = (p: Prop): { w: number; d: number; h: number; r?: number } | undefined => {
  const s = sizes[p.kind]
  if (!s) return
  if (s.length === 2) {
    const r = p.w ? p.w / 2 : s[0]
    return { w: r * 2, d: r * 2, h: p.h ?? s[1], r }
  }
  return { w: p.w ?? s[0], d: p.d ?? s[1], h: p.h ?? s[2] }
}
const make = (
  id: DeckId,
  name: string,
  theme: Theme,
  o: {
    zones: Zone[]
    spots: Spot[]
    spawn: Deck['spawn']
    posts?: Deck['posts']
    props: Prop[]
    panes?: Pane[]
    lamps?: Lamp[]
    bay?: Plan['bay']
  },
): [Deck, Plan] => {
  const solids: Solid[] = o.props.flatMap((p) => {
    const s = sizeOf(p)
    if (!s) return []
    const y0 = p.y ?? 0
    return [
      s.r
        ? { x: p.x, z: p.z, y0, y1: y0 + s.h, r: s.r }
        : { x: p.x, z: p.z, y0, y1: y0 + s.h, w: s.w, d: s.d, yaw: p.yaw ?? 0 },
    ]
  })
  return [
    { id, name, zones: o.zones, solids, spots: o.spots, spawn: o.spawn, posts: o.posts ?? [] },
    { theme, props: o.props, panes: o.panes ?? [], lamps: o.lamps ?? [], bay: o.bay },
  ]
}
const box = (
  kind: string,
  x: number,
  z: number,
  w: number,
  d: number,
  h: number,
  name?: string,
  yaw = 0,
): Zone => ({ x, z, w, d, h, kind, yaw, ...(name ? { name } : {}) })
const disc = (kind: string, x: number, z: number, r: number, h: number, name?: string): Zone => ({
  x,
  z,
  r,
  h,
  kind,
  ...(name ? { name } : {}),
})
const ring = (kind: string, x: number, z: number, r0: number, r: number, h: number, name?: string): Zone => ({
  x,
  z,
  r0,
  r,
  h,
  kind,
  ...(name ? { name } : {}),
})
const spot = (
  kind: SpotKind,
  x: number,
  z: number,
  yaw: number,
  label: string,
  o: Partial<Spot> = {},
): Spot => ({ id: kind + (o.n ?? ''), kind, x, z, yaw, label, r: 1.5, ...o })
const prop = (kind: string, x: number, z: number, yaw = 0, o: Partial<Prop> = {}): Prop => ({
  kind,
  x,
  z,
  yaw,
  ...o,
})
const post = (x: number, z: number, yaw: number, act?: string) => ({ x, z, yaw, ...(act ? { act } : {}) })
const L = Math.PI / 2, // faces -x
  R = -Math.PI / 2, // faces +x
  B = Math.PI // faces +z
// Repeat around a centre, facing outward (or inward with `turn` = PI).
const around = (
  kind: string,
  cx: number,
  cz: number,
  r: number,
  angles: number[],
  turn = 0,
  o: Partial<Prop> = {},
): Prop[] => angles.map((a) => prop(kind, cx - Math.sin(a) * r, cz - Math.cos(a) * r, a + turn, o))
const both = (kind: string, x: number, zs: number[], o: Partial<Prop> = {}): Prop[] =>
  zs.flatMap((z) => [prop(kind, x, z, R, o), prop(kind, -x, z, L, o)])

const all: [Deck, Plan][] = [
  // ---- Republic patrol gunship: a round muster bay with petals around it ----
  make('warden', 'Warden', 'republic', {
    zones: [
      disc('cockpit', 0, -11, 2.5, 2.6, 'Cockpit'),
      box('hall', 0, -8, 2.2, 2.6, 2.3),
      disc('bay', 0, -2.8, 4.3, 3.1, 'Muster bay'),
      disc('well', 4.3, -4.9, 1.25, 2.4, 'Dorsal gun'),
      disc('well', -4.3, -4.9, 1.25, 2.4, 'Belly gun'),
      box('med', 4.75, -0.4, 3.3, 2.6, 2.5, 'Medbay'),
      box('brig', -4.75, -0.4, 3.3, 2.6, 2.5, 'Brig'),
      box('hall', 0, 3.6, 2.6, 5, 2.4),
      disc('engine', 2.7, 3.5, 1.9, 2.8, 'Engine room'),
      disc('cabin', -2.7, 3.5, 1.9, 2.4, 'Quarters'),
      box('hold', 0, 8.7, 6.4, 5.6, 3.3, 'Hold'),
    ],
    props: [
      prop('dash', 0, -12.72, 0, { w: 3.2 }),
      prop('seat', 0, -11.7),
      prop('seat', 1.35, -10.2, -0.4),
      prop('seat', -1.35, -10.2, 0.4),
      prop('holo', 0, -2.8),
      ...around('jump', 0, -2.8, 3.75, [0.62, -0.62, 2.5, -2.5]),
      prop('screen', 1.95, -5.95, -0.55, { w: 1.4, h: 0.8, y: 1.5 }),
      prop('screen', -1.95, -5.95, 0.55, { w: 1.4, h: 0.8, y: 1.5 }),
      prop('gunseat', 4.55, -5.15, -1.1),
      prop('gunseat', -4.55, -5.15, 1.1),
      prop('medbed', 5.55, -0.95, 0),
      prop('shelf', 6.1, 0.3, R, { w: 0.9, d: 0.4 }),
      prop('cell', -5.3, -0.4, L, { w: 2.5 }),
      prop('reactor', 3.6, 3.5, 0, { w: 1.3 }),
      prop('locker', -4.05, 2.95, 1.25, { w: 1.1 }),
      prop('bunk', -3.1, 4.85, 2.75, { w: 1.9, d: 0.8 }),
      prop('crate', -2.5, 7, 0.1),
      prop('crate', -2.4, 8.2, -0.15),
      prop('bigcrate', 2.1, 7.2, 0.05),
      prop('barrel', 2.75, 8.8),
      prop('barrel', 2.7, 9.6),
      prop('ramp', 0, 10.55, B, { w: 3.4 }),
      ...both('strap', 3.1, [6.6, 8.8]),
      prop('arch', 0, -9.05, 0, { w: 2.2, h: 2.3 }),
      prop('arch', 0, 5.95, 0, { w: 2.6, h: 2.4 }),
    ],
    panes: [{ x: 0, z: -12.3, w: 6, d: 2.9, y0: 0.9, y1: 2.3, every: 0.9, canopy: 1 }],
    spots: [
      spot('pilot', 0, -11.7, 0, 'Fly'),
      spot('gunner', 4.4, -5, -1.1, 'Dorsal turret', { n: 0 }),
      spot('gunner', -4.4, -5, 1.1, 'Belly turret', { n: 1 }),
      spot('map', 0, -1.4, 0, 'Galaxy map'),
      spot('medbay', 4.6, 0.3, 0, 'Medbay'),
      spot('brig', -4.3, -0.4, L, 'Brig'),
      spot('engine', 2.4, 3.5, R, 'Repair the engines'),
      spot('wardrobe', -3, 3.3, 1.25, 'Wardrobe'),
      spot('hold', -1.4, 7.8, L, 'Cargo'),
      spot('exit', 0, 10, B, 'Ramp'),
    ],
    spawn: [
      { x: 0.8, z: 0.6, yaw: 0 },
      { x: -0.8, z: 0.6, yaw: 0 },
      { x: 0.6, z: 3, yaw: 0 },
      { x: -0.6, z: 3, yaw: 0 },
      { x: 0, z: 4.6, yaw: 0 },
      { x: 1.2, z: 8.6, yaw: 0 },
    ],
    posts: [
      post(1.35, -10.2, -0.4, 'sit'),
      post(0, -1.3, 0, 'work'),
      post(-3.4, -0.4, L, 'guard'),
      post(2.2, 2.9, R, 'work'),
      post(0, 7.4, B, 'guard'),
    ],
  }),
  // ---- Republic corvette ----
  make('aurora', 'Aurora', 'republic', {
    zones: [
      disc('bridge', 0, -27, 7, 4.4, 'Bridge'),
      box('hall', 0, -18.2, 3.6, 5.4, 2.9),
      box('hall', 0, -7, 3, 20, 2.8, 'Spine'),
      disc('cabin', -4.4, -13, 3.2, 2.7, 'Officers'),
      disc('med', 4.4, -13, 3.2, 2.8, 'Medbay'),
      box('brig', -4.45, -5, 6.3, 5.4, 2.8, 'Brig'),
      box('lounge', 4.45, -5, 6.3, 5.4, 2.8, 'Mess'),
      disc('atrium', 0, 5.5, 5.2, 5.2, 'Gun deck'),
      disc('well', 5.6, 2.6, 1.5, 2.6, 'Turret 1'),
      disc('well', -5.6, 2.6, 1.5, 2.6, 'Turret 2'),
      disc('well', 5.6, 8.4, 1.5, 2.6, 'Turret 3'),
      disc('well', -5.6, 8.4, 1.5, 2.6, 'Turret 4'),
      box('hall', 0, 13.5, 3, 8, 2.8),
      box('hold', 0, 22, 12, 10, 4.8, 'Hold'),
      disc('engine', 0, 30.9, 4.6, 5.4, 'Engine room'),
    ],
    props: [
      prop('dash', 0, -32.5, 0, { w: 5.2 }),
      prop('seat', 0, -31.2),
      prop('seat', 1.9, -30.9, -0.3),
      prop('seat', -1.9, -30.9, 0.3),
      prop('holo', 0, -25.4, 0, { w: 2.4 }),
      prop('command', 0, -28.3),
      prop('rail', 2.1, -28.4, R, { w: 2.6 }),
      prop('rail', -2.1, -28.4, L, { w: 2.6 }),
      ...around('console', 0, -27, 5.7, [1.35, -1.35, 2.0, -2.0]),
      ...around('screen', 0, -27, 6.75, [1.35, -1.35, 2.0, -2.0], 0, { w: 2, h: 1.1, y: 1.9 }),
      prop('locker', -6.9, -13.4, L),
      prop('bunk', -5.1, -15.3, 0.25, { w: 1.9 }),
      prop('desk', -4.6, -10.9, B, { w: 1.5 }),
      prop('medbed', 5.7, -14.4, -0.7),
      prop('medbed', 6.2, -12.2, -1.7),
      prop('tank', 4.1, -15.3),
      prop('shelf', 3.9, -10.75, B, { w: 1.6, d: 0.45 }),
      prop('cell', -6.1, -6.4, L, { w: 2.3 }),
      prop('cell', -6.1, -3.6, L, { w: 2.3 }),
      prop('desk', -3.1, -6.9, 0, { w: 1.4 }),
      prop('table', 4.4, -5),
      ...around('stool', 4.4, -5, 1, [0, 1.57, 3.14, 4.71]),
      prop('couch', 7, -5, R, { w: 3.6 }),
      prop('shelf', 4.6, -7.35, 0, { w: 2.6, d: 0.5 }),
      prop('fountain', 0, 5.5, 0, { w: 2.6, h: 0.9 }),
      prop('bench', 2.4, 1.6, -0.6),
      prop('bench', -2.4, 1.6, 0.6),
      prop('gunseat', 6.1, 2.3, -1.1),
      prop('gunseat', -6.1, 2.3, 1.1),
      prop('gunseat', 6.1, 8.7, -2),
      prop('gunseat', -6.1, 8.7, 2),
      prop('bigcrate', -4.6, 18.8),
      prop('bigcrate', -4.6, 20.8, 0.06),
      prop('crate', -4.9, 22.6, 0.2),
      prop('crate', -4.8, 25.4),
      prop('bigcrate', 4.4, 18.8, 0.04),
      prop('barrel', 2.6, 18),
      prop('barrel', 3.0, 18.7),
      ...both('strap', 5.9, [18.4, 21.5]),
      prop('ramp', 5.5, 24, R, { w: 3.2 }),
      prop('core', 0, 32.2, 0, { w: 2.6, h: 5.2 }),
      prop('console', 2.9, 29, -2.4, { w: 1.3 }),
      prop('generator', -3.2, 32, 1.4),
      prop('arch', 0, -20.6, 0, { w: 3.6, h: 2.9 }),
      prop('arch', 0, -15.9, 0, { w: 3, h: 2.8 }),
      prop('arch', 0, -10, 0, { w: 3, h: 2.8 }),
      prop('arch', 0, -1.4, 0, { w: 3, h: 2.8 }),
      prop('arch', 0, 11.6, 0, { w: 3, h: 2.8 }),
      prop('arch', 0, 16.6, 0, { w: 3, h: 2.8 }),
    ],
    panes: [
      { x: 0, z: -31.6, w: 15, d: 6.4, y0: 0.95, y1: 3.9, every: 1.4, canopy: 1 },
      { x: 7.7, z: -5, w: 0.6, d: 4.2, y0: 0.9, y1: 2.3, every: 1.4 },
    ],
    spots: [
      spot('pilot', 0, -31.2, 0, 'Fly'),
      spot('map', 0, -23.6, 0, 'Galaxy map'),
      spot('wardrobe', -6, -13.3, L, 'Wardrobe'),
      spot('bunk', -4.9, -14.2, 0, 'Bunk'),
      spot('medbay', 4.9, -13, R, 'Medbay'),
      spot('brig', -5, -5, L, 'Brig'),
      ...(
        [
          [5.9, 2.5, -1.1],
          [-5.9, 2.5, 1.1],
          [5.9, 8.5, -2],
          [-5.9, 8.5, 2],
        ] as const
      ).map(([x, z, yaw], n) => spot('gunner', x, z, yaw, 'Turret ' + (n + 1), { n })),
      spot('hold', -3, 21.6, L, 'Cargo'),
      spot('exit', 5, 24, R, 'Boarding lock'),
      spot('engine', 0, 29.9, B, 'Repair the engines'),
    ],
    spawn: [
      { x: 1, z: -18, yaw: 0 },
      { x: -1, z: -18, yaw: 0 },
      { x: 0, z: -12, yaw: 0 },
      { x: 0, z: -8, yaw: 0 },
      { x: 0, z: -3, yaw: 0 },
      { x: 0, z: 13, yaw: 0 },
      { x: 1, z: 20, yaw: 0 },
      { x: -1, z: 20, yaw: 0 },
    ],
    posts: [
      post(1.9, -30.9, -0.3, 'sit'),
      post(-1.9, -30.9, 0.3, 'sit'),
      post(4.5, -28.2, -1.35, 'work'),
      post(-4.5, -28.2, 1.35, 'work'),
      post(4.4, -6, B, 'sit'),
      post(-3.1, -5.7, 0, 'guard'),
      post(1, 10, 0.2, 'talk'),
      post(-1, 10, -0.2, 'talk'),
      post(2.1, 28.5, B, 'work'),
      post(-2, 22, L, 'work'),
    ],
  }),
  // ---- Separatist lander: body segments of a beetle ----
  make('scarab', 'Scarab', 'separatist', {
    zones: [
      disc('cockpit', 0, -12.4, 2.3, 2.6, 'Head'),
      box('hall', 0, -9.6, 1.9, 2.4, 2.2),
      disc('bay', 0, -5, 4, 3.3, 'Drop bay'),
      disc('well', 4.3, -7.3, 1.25, 2.3, 'Dorsal gun'),
      disc('well', -4.3, -7.3, 1.25, 2.3, 'Belly gun'),
      disc('nave', 0, 2.2, 4.6, 3.7, 'Thorax'),
      disc('brig', -5.7, 2.2, 1.95, 2.5, 'Cage'),
      disc('hold', 5.7, 2.2, 1.95, 2.5, 'Spoils'),
      disc('engine', 0, 9.4, 3.7, 3.2, 'Engine heart'),
    ],
    props: [
      prop('dash', 0, -14, 0, { w: 2.9 }),
      prop('seat', 0, -13),
      prop('seat', 1.3, -11.8, -0.4),
      ...around('rack', 0, -5, 3.55, [1.75, 2.35, -1.75, -2.35]),
      prop('hatch', 0, -4.9, 0, { w: 2.4 }),
      prop('gunseat', 4.6, -7.55, -1.1),
      prop('gunseat', -4.6, -7.55, 1.1),
      prop('holo', 0, 2.2, 0, { w: 1.9 }),
      prop('locker', -2.6, 5.35, 2.45),
      prop('carbon', 2.75, 5.35, -2.45, { w: 1.3 }),
      prop('column', 2.9, -0.7, 0, { w: 0.5 }),
      prop('column', -2.9, -0.7, 0, { w: 0.5 }),
      prop('cell', -6.35, 2.2, L, { w: 2.4 }),
      prop('crate', 6.6, 1.4, 0.3),
      prop('crate', 6.7, 2.7, -0.2),
      prop('barrel', 5.6, 3.5),
      prop('core', 0, 10.7, 0, { w: 2 }),
      prop('generator', -2.5, 8.6, 1.5, { w: 1.3, d: 0.9 }),
      prop('tools', 2.5, 8.4, -1.5, { w: 1.3 }),
      prop('arch', 0, -8.5, 0, { w: 1.9, h: 2.2 }),
      prop('arch', 0, -1.5, 0, { w: 3.8, h: 2.7 }),
      prop('arch', 0, 6.35, 0, { w: 3.9, h: 2.7 }),
    ],
    panes: [{ x: 0, z: -13.8, w: 5, d: 2.3, y0: 0.95, y1: 2.2, every: 0.75, canopy: 1 }],
    spots: [
      spot('pilot', 0, -13, 0, 'Fly'),
      spot('gunner', 4.45, -7.4, -1.1, 'Dorsal turret', { n: 0 }),
      spot('gunner', -4.45, -7.4, 1.1, 'Belly turret', { n: 1 }),
      spot('exit', 0, -4.9, 0, 'Drop hatch'),
      spot('map', 0, 3.75, 0, 'Galaxy map'),
      spot('wardrobe', -2, 4.6, 2.45, 'Refit cradle'),
      spot('medbay', 2, 4.6, -2.45, 'Repair cradle'),
      spot('brig', -5.3, 2.2, L, 'Cage'),
      spot('hold', 5.4, 2.2, R, 'Cargo'),
      spot('engine', 0, 9, B, 'Repair the engines'),
    ],
    spawn: [
      { x: 1.4, z: -2.8, yaw: 0 },
      { x: -1.4, z: -2.8, yaw: 0 },
      { x: 2.6, z: 1.2, yaw: 0 },
      { x: -2.6, z: 1.2, yaw: 0 },
      { x: 0, z: 6, yaw: 0 },
      { x: 0, z: -7.6, yaw: 0 },
    ],
    posts: [
      post(1.3, -11.8, -0.4, 'sit'),
      post(1.9, -6.6, 2.6, 'guard'),
      post(-1.9, -6.6, -2.6, 'guard'),
      post(-4.5, 2.9, L, 'guard'),
      post(1.6, 8.7, R, 'work'),
    ],
  }),
  // ---- Separatist frigate: a cathedral with engines ----
  make('harrow', 'Harrow', 'separatist', {
    zones: [
      disc('bridge', 0, -26, 6.6, 5.6, 'Bridge'),
      box('nave', 0, -9, 7, 24, 6.6, 'Nave'),
      box('nave', 0, -2, 21, 5, 4.6),
      disc('brig', -11, -2, 3.1, 3.4, 'Cages'),
      disc('rackroom', 11, -2, 3.1, 3.4, 'Bot bay'),
      disc('bay', 0, 8, 6.6, 5.4, 'War altar'),
      disc('well', 6.9, 5, 1.5, 2.6, 'Turret 1'),
      disc('well', -6.9, 5, 1.5, 2.6, 'Turret 2'),
      disc('well', 6.9, 11, 1.5, 2.6, 'Turret 3'),
      disc('well', -6.9, 11, 1.5, 2.6, 'Turret 4'),
      box('hall', 0, 17.5, 4, 8, 3.4),
      box('hold', 0, 25, 13, 8, 5, 'Hold'),
      disc('engine', 0, 33, 5, 6, 'Engine heart'),
    ],
    props: [
      prop('dash', 0, -31.2, 0, { w: 4.8 }),
      prop('seat', 0, -29.9),
      prop('seat', 2.1, -29.4, -0.35),
      prop('seat', -2.1, -29.4, 0.35),
      prop('throne', 0, -24.4, 0, { w: 1.6 }),
      ...around('console', 0, -26, 5.3, [1.5, -1.5, 2.15, -2.15]),
      ...around('screen', 0, -26, 6.35, [1.5, -1.5, 2.15, -2.15], 0, { w: 1.9, h: 1.3, y: 2 }),
      ...both('pillar', 2.75, [-17, -12.5, -8], { w: 0.9, h: 6.6 }),
      ...both('banner', 3.45, [-14.8, -10.2], { h: 4.6 }),
      prop('rug', 0, -10.5, 0, { w: 2, d: 20 }),
      ...both('brazier', 2.9, [-5.4]),
      prop('cell', -12.2, -3.3, L, { w: 2 }),
      prop('cell', -12.2, -0.7, L, { w: 2 }),
      ...around('rack', 11, -2, 2.6, [-1.57, -0.7, -2.44]),
      prop('wartable', 0, 8, 0, { w: 3 }),
      ...around('statue', 0, 8, 5.5, [0.72, -0.72], 0, { w: 1.3, h: 3.6 }),
      prop('locker', -4, 13, 2.5),
      prop('carbon', 4, 13, -2.5, { w: 1.5 }),
      prop('gunseat', 7.4, 4.7, -1.1),
      prop('gunseat', -7.4, 4.7, 1.1),
      prop('gunseat', 7.4, 11.3, -2),
      prop('gunseat', -7.4, 11.3, 2),
      prop('bigcrate', -5, 22.6),
      prop('bigcrate', -5, 24.6, 0.05),
      prop('crate', -5.4, 26.8, 0.3),
      prop('generator', 5.2, 22.4, R),
      prop('barrel', 3.5, 21.9),
      prop('ramp', 6, 26, R, { w: 3.2 }),
      prop('core', 0, 34.4, 0, { w: 3, h: 5.8 }),
      prop('tools', 3.4, 31, -2.3),
      prop('tank', -3.7, 31.6),
      prop('tank', -4.2, 33.6),
      prop('arch', 0, -20.3, 0, { w: 7, h: 5 }),
      prop('arch', 0, 2.6, 0, { w: 7, h: 4.6 }),
      prop('arch', 0, 14.4, 0, { w: 4, h: 3.4 }),
      prop('arch', 0, 20.8, 0, { w: 4, h: 3.4 }),
      prop('arch', 0, 28.6, 0, { w: 4.6, h: 4.6 }),
    ],
    panes: [{ x: 0, z: -30.2, w: 14, d: 5.4, y0: 1, y1: 4.9, every: 1, canopy: 1 }],
    spots: [
      spot('pilot', 0, -29.9, 0, 'Fly'),
      spot('map', 0, 10.1, 0, 'War table'),
      spot('brig', -10.9, -2, L, 'Cages'),
      spot('wardrobe', -3.5, 12.1, 2.5, 'Refit cradle'),
      spot('medbay', 3.5, 12.1, -2.5, 'Repair cradle'),
      ...(
        [
          [7.15, 4.9, -1.1],
          [-7.15, 4.9, 1.1],
          [7.15, 11.1, -2],
          [-7.15, 11.1, 2],
        ] as const
      ).map(([x, z, yaw], n) => spot('gunner', x, z, yaw, 'Turret ' + (n + 1), { n })),
      spot('hold', -3.3, 24.4, L, 'Cargo'),
      spot('exit', 5.5, 26, R, 'Boarding lock'),
      spot('engine', 0, 32, B, 'Repair the engines'),
    ],
    spawn: [
      { x: 1.2, z: -18, yaw: 0 },
      { x: -1.2, z: -18, yaw: 0 },
      { x: 1, z: -11, yaw: 0 },
      { x: -1, z: -11, yaw: 0 },
      { x: 0, z: -4, yaw: 0 },
      { x: 0, z: 3.5, yaw: 0 },
      { x: 0, z: 17, yaw: 0 },
      { x: 1, z: 24, yaw: 0 },
    ],
    posts: [
      post(2.1, -29.4, -0.35, 'sit'),
      post(-2.1, -29.4, 0.35, 'sit'),
      post(1.9, -6, B, 'guard'),
      post(-1.9, -6, B, 'guard'),
      post(-9.3, -1, L, 'guard'),
      post(9.2, -2, R, 'work'),
      post(2.4, 8, L, 'talk'),
      post(-2.4, 8, R, 'talk'),
      post(2.3, 30.6, B, 'work'),
      post(3, 24, B, 'guard'),
    ],
  }),
  // ---- Hunter gunship: one long workshop ----
  make('nomad', 'Nomad', 'nomad', {
    zones: [
      disc('cockpit', 0, -11.6, 2.1, 2.5, 'Cockpit'),
      box('hall', 0, -8.5, 1.7, 3.6, 2.2),
      box('bay', 0, -1.5, 5, 11, 3.3, 'Hold'),
      box('cabin', -3.4, -4, 2.4, 2.3, 2.2, 'Bunk'),
      disc('well', 3.25, -4.6, 1.3, 2.4, 'Dorsal gun'),
      box('engine', 0, 6.4, 3, 5.4, 2.6, 'Engine room'),
      box('hold', 0, 11, 4.2, 4.6, 2.9, 'Tail ramp'),
    ],
    props: [
      prop('dash', 0, -12.95, 0, { w: 2.5 }),
      prop('seat', 0, -12),
      prop('seat', 1.1, -10.6, -0.5),
      prop('bunk', -4.05, -4, L, { w: 2, d: 0.8 }),
      prop('gunseat', 3.6, -4.7, -1.4),
      prop('carbon', 2.2, -1.6, R, { w: 1.1 }),
      prop('carbon', 2.2, -0.3, R, { w: 1.1 }),
      prop('carbon', 2.2, 1, R, { w: 1.1 }),
      prop('locker', -2.2, -1.2, L),
      prop('shelf', -2.2, 0.6, L, { w: 1.6, d: 0.5 }),
      prop('table', 0, -4.6, 0, { w: 0.9 }),
      prop('stool', 0.75, -4.6, L),
      prop('crate', -2, 2.7, 0.1),
      prop('crate', 1.95, 3, -0.1),
      prop('barrel', -1.2, 3.35),
      prop('reactor', -0.95, 6.9, 0, { w: 1 }),
      prop('tools', 1.15, 7.4, R, { w: 1.3, d: 0.5 }),
      prop('ramp', 0, 12.6, B, { w: 3 }),
      ...both('strap', 2.45, [-5.6, 2.2]),
      ...both('strap', 2.05, [10.2, 11.6]),
      prop('crate', -1.6, 9.5, 0.2),
      prop('hang', 0, -2, 0, { y: 3.2 }),
      prop('hang', 0.8, 0.8, 0, { y: 3.2 }),
      prop('arch', 0, -7, 0, { w: 1.7, h: 2.2 }),
      prop('arch', 0, 4, 0, { w: 3, h: 2.6 }),
      prop('arch', 0, 9, 0, { w: 3, h: 2.6 }),
    ],
    panes: [{ x: 0, z: -12.9, w: 5, d: 2.1, y0: 0.9, y1: 2.2, every: 0.7, canopy: 1 }],
    spots: [
      spot('pilot', 0, -12, 0, 'Fly'),
      spot('map', 0, -9.9, 0, 'Galaxy map'),
      spot('bunk', -2.9, -4, L, 'Bunk'),
      spot('gunner', 3.4, -4.65, -1.4, 'Dorsal turret', { n: 0 }),
      spot('brig', 1.3, -0.3, R, 'Cold cells'),
      spot('wardrobe', -1.4, -1.2, L, 'Armor locker'),
      spot('hold', -0.9, 2, L, 'Cargo'),
      spot('engine', 0.2, 6.4, 1.2, 'Repair the engines'),
      spot('exit', 0, 12, B, 'Tail ramp'),
    ],
    spawn: [
      { x: 0.6, z: -2.5, yaw: 0 },
      { x: -0.6, z: -2.5, yaw: 0 },
      { x: 0.5, z: 0, yaw: 0 },
      { x: -0.5, z: 0.6, yaw: 0 },
      { x: 0.3, z: 3.2, yaw: 0 },
      { x: 0.4, z: 10, yaw: 0 },
    ],
    posts: [
      post(1.1, -10.6, -0.5, 'sit'),
      post(0.75, -4.6, L, 'sit'),
      post(-1.3, 0.6, L, 'work'),
      post(0.3, 7.6, R, 'work'),
    ],
  }),
  // ---- The saucer ----
  make('corsair', "Corsair's Luck", 'corsair', {
    zones: [
      ring('ring', 0, 3, 5.6, 7.6, 2.35, 'Ring corridor'),
      disc('well', 0, 3, 1.9, 2.7, 'Gun wells'),
      box('hall', 3.8, 3, 4.4, 1.6, 2.2),
      box('hall', -3.8, 3, 4.4, 1.6, 2.2),
      disc('lounge', -8.7, 5.6, 3.7, 2.7, 'Lounge'),
      box('hall', -8.3, -3.8, 1.8, 7, 2.1, 'Cockpit tunnel', 0.775),
      disc('cockpit', -10.9, -7.3, 2.05, 2.5, 'Cockpit'),
      box('hold', 0, -6.3, 6.6, 5.4, 2.6, 'Hold'),
      disc('brig', 6.9, -2.8, 2.2, 2.4, 'Quiet room'),
      box('hall', 9.1, 3, 4, 2, 2.3, 'Ramp'),
      disc('cabin', 7.4, 8.5, 2.65, 2.4, 'Bunks'),
      box('engine', 0, 11.7, 9.4, 3.2, 2.7, 'Engine bay'),
    ],
    props: [
      prop('dash', -10.9, -8.72, 0, { w: 2.5 }),
      prop('seat', -11.4, -7.75),
      prop('seat', -10.2, -7.55),
      prop('seat', -11.9, -6.3, 0.5),
      prop('gunseat', 0.95, 2.35, -0.5),
      prop('gunseat', -0.95, 3.65, 2.6),
      prop('ladder', 0, 4.65, B),
      prop('ladder', 0, 1.35, 0),
      prop('game', -9.5, 6.2),
      prop('curve', -9.5, 6.2, 0.75, { w: 2.05 }),
      prop('console', -6.95, 8.35, 2.6, { w: 1.3, d: 0.5 }),
      prop('vend', -10.55, 2.95, 0.65, { w: 0.9, d: 0.6 }),
      prop('crate', -2.5, -8.1, 0.1),
      prop('crate', -2.5, -6.8, -0.1),
      prop('bigcrate', 2.1, -7.9, 0.05, { w: 1.9, d: 1.3, h: 1.4 }),
      prop('barrel', 2.7, -6.5),
      prop('barrel', 2.75, -5.7),
      prop('strap', 3.2, -6.4, R),
      prop('strap', -3.2, -6.4, L),
      prop('cell', 7.9, -3.5, -0.9, { w: 2.2 }),
      prop('ramp', 10.6, 3, R, { w: 1.8 }),
      prop('bunk', 8.95, 9.5, -2.2, { w: 1.9, d: 0.75 }),
      prop('locker', 7.5, 10.75, B, { w: 1.2 }),
      prop('medbed', 9.35, 7.4, -1.1, { w: 1.9, d: 0.8 }),
      prop('reactor', -2.9, 12.2, 0, { w: 1.5 }),
      prop('reactor', 2.9, 12.2, 0, { w: 1.5 }),
      prop('tools', 0, 12.9, B, { w: 2 }),
      prop('hang', -6.6, 3, 0, { y: 2.3 }),
    ],
    panes: [
      { x: -10.9, z: -8.4, w: 5, d: 2.5, y0: 0.85, y1: 2.15, every: 0.62, canopy: 1 },
      { x: -12.3, z: 5.2, w: 1.6, d: 3.4, y0: 1, y1: 2.1, every: 1 },
    ],
    spots: [
      spot('pilot', -11.4, -7.75, 0, 'Fly'),
      spot('map', -10.2, -7.55, 0, 'Galaxy map'),
      spot('gunner', 0.8, 2.5, -0.5, 'Top turret', { n: 0 }),
      spot('gunner', -0.8, 3.5, 2.6, 'Belly turret', { n: 1 }),
      spot('arcade', -8.3, 6.9, 0.9, 'Play a round of hologram chess'),
      spot('hold', -1.3, -7.2, L, 'Cargo'),
      spot('brig', 6.7, -2.7, -0.9, 'Quiet room'),
      spot('exit', 9.9, 3, R, 'Ramp'),
      spot('wardrobe', 7.4, 9.9, B, 'Wardrobe'),
      spot('medbay', 8.1, 8, -1.1, 'Medbay'),
      spot('engine', 0, 11.9, B, 'Hit it until it works'),
    ],
    spawn: [
      { x: 6.6, z: 3.2, yaw: 0 },
      { x: -6.6, z: 2.2, yaw: 0 },
      { x: 0, z: -3.9, yaw: 0 },
      { x: 0, z: 9.8, yaw: 0 },
      { x: -4.6, z: 7.9, yaw: 0 },
      { x: 5, z: -1.6, yaw: 0 },
    ],
    posts: [
      post(-10.2, -7.55, 0, 'sit'),
      post(-7.9, 5.4, 1, 'sit'),
      post(-0.9, 11.6, B, 'work'),
      post(0.9, -6.6, 0.3, 'guard'),
      post(6.3, 7.3, B, 'talk'),
    ],
  }),
  // ---- Freighter and shuttle traffic: the ship that gets boarded ----
  make('hauler', 'Mule freighter', 'hauler', {
    zones: [
      disc('cockpit', 0, -14.4, 2.7, 2.7, 'Cockpit'),
      box('hall', 0, -11.4, 2, 2, 2.3),
      box('cabin', 0, -8.4, 7, 5, 2.6, 'Crew room'),
      box('hall', 0, -5.3, 2.4, 2, 2.4),
      box('hold', 0, 6, 9, 21, 4.4, 'Hold'),
      box('hall', 5.9, -1.6, 3.4, 2.2, 2.5, 'Airlock'),
      box('engine', 0, 18.3, 5, 4.4, 3, 'Engine room'),
      box('secret', -5.5, 12.4, 2.4, 2.2, 2, 'Behind the panel'),
    ],
    props: [
      prop('dash', 0, -16.2, 0, { w: 3.2 }),
      prop('seat', 0, -15.1),
      prop('seat', -1.5, -13.9, 0.4),
      prop('bunk', -2.9, -9.9, L, { w: 1.9, d: 0.8 }),
      prop('bunk', -2.9, -7.3, L, { w: 1.9, d: 0.8 }),
      prop('table', 1.7, -8.4, 0, { w: 1.3 }),
      prop('stool', 1.7, -7.4),
      prop('stool', 2.7, -8.4),
      prop('shelf', 2.2, -10.55, 0, { w: 1.8, d: 0.5 }),
      prop('locker', 3.2, -7, R, { w: 1.1 }),
      ...[0, 1, 2].flatMap((i) => [
        prop('bigcrate', -3.2, 0 + i * 4.2, 0.04 * i, { w: 1.8, d: 2.2, h: 1.6 }),
        prop('bigcrate', 3.2, 2.8 + i * 4.2, -0.05 * i, { w: 1.8, d: 2.2, h: 1.6 }),
      ]),
      prop('crate', -3.7, 2, 0.2),
      prop('barrel', 3.9, 4.9),
      prop('barrel', 3.8, 9.1),
      prop('crate', 3.7, 13.9, 0.1),
      ...both('strap', 4.4, [3, 8]),
      prop('hang', 0, 3, 0, { y: 4.3 }),
      prop('hang', 0, 9, 0, { y: 4.3 }),
      prop('reactor', 0, 19.4, 0, { w: 1.6 }),
      prop('hatch', 6.9, -1.6, R, { w: 1.5 }),
      prop('crate', -6.1, 12.9, 0.4, { w: 0.8, d: 0.8, h: 0.8 }),
      prop('arch', 0, -12.1, 0, { w: 2, h: 2.3 }),
      prop('arch', 0, -4.5, 0, { w: 2.4, h: 2.4 }),
      prop('arch', 0, 16.4, 0, { w: 5, h: 3 }),
    ],
    panes: [{ x: 0, z: -16, w: 6.4, d: 2.9, y0: 0.95, y1: 2.3, every: 1, canopy: 1 }],
    spots: [
      spot('captain', 0.9, -13.6, B, 'Talk to the captain'),
      spot('crew', 2.6, -9.5, L, 'Talk to the crew', { n: 0 }),
      spot('crew', -1.5, -6.9, 0.6, 'Talk to the crew', { n: 1 }),
      ...[0, 1, 2].flatMap((i) => [
        spot('crate', -1.7, 0 + i * 4.2, L, 'Scan crate ' + (i * 2 + 1), { n: i * 2 }),
        spot('crate', 1.7, 2.8 + i * 4.2, R, 'Scan crate ' + (i * 2 + 2), { n: i * 2 + 1 }),
      ]),
      spot('secret', -4, 12.4, L, 'Loose wall panel', { r: 1.2 }),
      spot('engine', 0, 17.9, B, 'Engine controls'),
      spot('exit', 6.5, -1.6, R, 'Back to your ship'),
    ],
    spawn: [
      { x: 5.6, z: -1.6, yaw: L },
      { x: 4, z: -1.2, yaw: L },
      { x: 3.2, z: -2.2, yaw: L },
      { x: 2.4, z: -1.2, yaw: L },
    ],
    posts: [
      post(0.9, -13.6, B, 'talk'),
      post(2.6, -9.5, L, 'talk'),
      post(-1.5, -6.9, 0.6, 'guard'),
      post(0, 6.4, 0, 'guard'),
      post(1, 17.5, 0.4, 'work'),
    ],
  }),
  // ---- Republic station: gardens inside a wheel ----
  make('concord', 'Concord Ring', 'concord', {
    zones: [
      disc('garden', 0, 0, 18, 15, 'The Green'),
      ring('ring', 0, 0, 30, 38, 7, 'Ring walk'),
      box('hall', 0, 24, 8, 14, 6),
      box('hall', 0, -24, 8, 14, 6),
      box('hall', 24, 0, 14, 8, 6),
      box('hall', -24, 0, 14, 8, 6),
      box('hangar', 0, 56, 44, 38, 17, 'Hangar'),
      disc('cantina', -48, 0, 13, 7.5, 'The Long Orbit'),
      disc('yard', 48, 0, 13, 9, 'Shipyard'),
      disc('view', 0, -48, 14, 10, 'Observation deck'),
      disc('shop', 31, -31, 8, 5.5, 'Quartermaster'),
      disc('office', -31, -31, 8, 5.5, 'Fleet desk'),
      disc('cabin', 31, 31, 7, 5, 'Tailor'),
      disc('med', -31, 31, 7, 5, 'Clinic'),
    ],
    props: [
      prop('fountain', 0, 0, 0, { w: 7 }),
      ...around('tree', 0, 0, 11.5, [0.45, 1.12, 2.02, 2.69, 3.59, 4.26, 5.16, 5.83], 0, { w: 1.6 }),
      ...around('planter', 0, 0, 15.9, [0.5, 1.07, 2.07, 2.64, 3.64, 4.21, 5.21, 5.78], 0, { w: 2.6 }),
      ...around('bench', 0, 0, 7, [0.785, 2.356, 3.927, 5.498], Math.PI, { w: 2.6 }),
      ...around('column', 0, 0, 36.9, [0.35, 1.2, 1.95, 2.8, 3.5, 4.35, 5.08, 5.95], 0, { w: 1.1, h: 7 }),
      ...around('planter', 0, 0, 31.2, [0.4, 1.17, 1.97, 2.74, 3.54, 4.31, 5.11, 5.88], 0, { w: 1.8 }),
      prop('parked', -13, 48, 2.6, { text: 'talon' }),
      prop('parked', -13.5, 64, 2.2, { text: 'talon' }),
      prop('bigcrate', 18, 42),
      prop('bigcrate', 18, 44.2, 0.1),
      prop('crate', 15.8, 42, 0.3),
      prop('generator', 19.5, 50, R),
      prop('barrel', 19.8, 53),
      prop('barrel', 20, 54),
      prop('tools', 19.8, 58, R),
      prop('gate', 0, 74.6, B, { w: 34, h: 13 }),
      prop('mast', 9, 41),
      prop('padring', 5, 59, 0, { w: 22 }),
      prop('bar', -55.5, 0, L, { w: 9 }),
      prop('bottles', -58.6, 0, L, { w: 8 }),
      prop('stage', -48, 9, B, { w: 6 }),
      prop('band', -48, 9, 0),
      prop('arcade', -43, -8, 0.4),
      ...(
        [
          [-46, -2.5],
          [-43, 3.4],
          [-51, -7.2],
          [-51, 5],
        ] as const
      ).flatMap(([x, z]) => [
        prop('table', x, z, 0, { w: 1.5 }),
        ...around('stool', x, z, 1.35, [0.4, 2.5, 4.6]),
      ]),
      prop('sign', -37.3, 0, L, { text: 'THE LONG ORBIT', w: 7, y: 4.9 }),
      prop('gantry', 51, 0, R, { w: 6, d: 6, h: 0.5 }),
      prop('yardholo', 51, 0),
      prop('tools', 46, -9.8, 0.2),
      prop('generator', 52, 9.6, 2.7),
      prop('shelf', 45, 10.4, 2.85, { w: 3 }),
      prop('sign', 37.3, 0, R, { text: 'SHIPYARD', w: 5, y: 4.9 }),
      ...around('bench', 0, -48, 9.4, [0.55, 0, -0.55], 0, { w: 3 }),
      prop('scope', 7.5, -54.5, -0.5),
      prop('scope', -7.5, -54.5, 0.5),
      prop('planter', 9.5, -42, 0, { w: 2 }),
      prop('planter', -9.5, -42, 0, { w: 2 }),
      prop('statue', 0, -42.5, 0, { w: 2.4, h: 5.5 }),
      prop('bar', 34.5, -34.5, -0.785, { w: 6 }),
      prop('shelf', 36.3, -36.3, -0.785, { w: 5 }),
      prop('shelf', 28.5, -36.6, 0.3, { w: 3 }),
      prop('sign', 26.6, -26.6, -0.785, { text: 'QUARTERMASTER', w: 5, y: 3.6 }),
      prop('board', -35, -35, 0.785, { w: 5 }),
      prop('desk', -28.5, -36.3, -0.3, { w: 2.4 }),
      prop('sign', -26.6, -26.6, 0.785, { text: 'FLEET DESK', w: 4.5, y: 3.6 }),
      prop('locker', 34.4, 34.4, -2.356, { w: 4 }),
      prop('mirror', 29, 35.8, 2.8),
      prop('sign', 26.8, 26.8, -2.356, { text: 'TAILOR', w: 3.5, y: 3.4 }),
      prop('medbed', -35, 33, 1.9),
      prop('medbed', -33, 35, 2.8),
      prop('tank', -29.3, 35.9),
      prop('shelf', -35.8, 29, 1.3, { w: 2 }),
    ],
    panes: [
      { x: 0, z: -58, w: 30, d: 13, y0: 0.7, y1: 9, every: 3, canopy: 0.5 },
      { x: 0, z: 75, w: 34, d: 2, y0: 0, y1: 13, every: 99 },
      { x: 61, z: 0, w: 5, d: 12, y0: 1.2, y1: 6.5, every: 2.4 },
    ],
    bay: { x: 5, z: 59, r: 11, yaw: B },
    spots: [
      spot('hangar', 5, 46.2, B, 'Ships'),
      spot('exit', -3.6, 50, -2.4, 'Board your ship', { r: 2.5 }),
      spot('jobs', -33.6, -33.6, 0.785, 'Missions', { r: 2.5 }),
      spot('shop', 33, -33, -0.785, 'Gear', { r: 2 }),
      spot('shipyard', 46.5, 0, R, 'Shipyard', { r: 2.5 }),
      spot('wardrobe', 33.2, 33.2, -2.356, 'Tailor', { r: 2 }),
      spot('medbay', -33.3, 31.5, 1.9, 'Clinic'),
      spot('bar', -54, 0, L, 'Order a drink', { r: 2 }),
      spot('stage', -48, 4.8, B, 'Listen to the band', { r: 2.5 }),
      spot('arcade', -43.5, -6.4, 0.4, 'Hologram game', { r: 1.8 }),
      spot('egg', 0, -40.3, 0, 'Read the statue', {
        n: 1,
        r: 2,
        text: 'FOUNDER OF THE LANES. Someone has scratched below it: "He got lost twice. Ask the janitor."',
      }),
      spot('egg', 7, -53.6, -0.5, 'Use the telescope', {
        n: 2,
        text: 'You find the planet, then a moon, then a small light that blinks in threes. It stops as soon as you start to count.',
      }),
      spot('egg', 9.9, 9.7, -2.36, 'Look under the bench', {
        n: 3,
        r: 2.4,
        text: 'A lunch box with a name tag: "Property of Unit 7. Unit 7 does not eat. Unit 7 is practicing."',
      }),
    ],
    spawn: [
      { x: 0, z: 44, yaw: 0 },
      { x: 2, z: 44, yaw: 0 },
      { x: -2, z: 44, yaw: 0 },
      { x: 4, z: 42, yaw: 0 },
      { x: -4, z: 42, yaw: 0 },
      { x: 0, z: 41, yaw: 0 },
      { x: 2, z: 41, yaw: 0 },
      { x: -2, z: 41, yaw: 0 },
    ],
    posts: [
      post(5.2, 5.2, 0.785, 'sit'),
      post(-5.2, 5.2, -0.785, 'sit'),
      post(4, -12.5, 0.3, 'talk'),
      post(2.6, -13.6, -2.4, 'talk'),
      post(-34, 2, 0, 'walk'),
      post(33, -8, B, 'talk'),
      post(33.8, -9.6, 0, 'talk'),
      post(-33, -12, 0.5, 'walk'),
      post(-57.4, 0, R, 'serve'),
      post(-46, -1.1, 0, 'drink'),
      post(-44.3, 3.9, 1.2, 'drink'),
      post(-50, 4.6, B, 'dance'),
      post(-46.2, 5.6, B, 'dance'),
      post(3, -56, 0, 'look'),
      post(-5, -58.8, 0, 'look'),
      post(35.2, -35.2, 2.356, 'serve'),
      post(-28.5, -37.3, B, 'serve'),
      post(47, 6, -2.4, 'work'),
      post(12, 46, 0.3, 'work'),
      post(-3.2, 29, 0, 'guard'),
      post(3.2, 29, 0, 'guard'),
    ],
  }),
  // ---- The free port: an alley that grew ----
  make('lantern', 'The Rusty Lantern', 'lantern', {
    zones: [
      box('hangar', 0, 46, 40, 28, 13, 'Dock'),
      box('street', 0, 12, 12, 44, 8, 'Lantern Street'),
      box('street', 0, 2, 56, 7, 5.2, 'Cross Alley'),
      disc('cantina', -30, -2, 13, 6.5, 'The Ninth Moon'),
      disc('yard', 30, 4, 12, 9, 'Chop shop'),
      box('street', 0, -13.5, 7, 9, 5),
      box('view', 0, -22, 50, 10, 8, 'Window Row'),
      disc('den', 20, -32, 6.6, 4, 'Back room'),
      disc('cabin', -9.6, 24, 5, 4, 'Second skins'),
      disc('shop', 9.6, 24, 5, 4, 'Guns and prayers'),
      disc('office', 10.4, 12, 5.4, 4.4, 'Contract wall'),
    ],
    props: [
      prop('parked', -12, 42, 2.4, { text: 'raider' }),
      prop('parked', 13, 52, -2.5, { text: 'jackal', w: 11 }),
      prop('bigcrate', 16, 36, 0.2),
      prop('bigcrate', 13.8, 36.4, -0.1),
      prop('crate', 15.6, 38.2, 0.5),
      prop('bigcrate', -17, 55, 0.3),
      prop('barrel', -15, 56.4),
      prop('barrel', -14.1, 56),
      prop('generator', -18.2, 50, L),
      prop('gate', 0, 59.6, B, { w: 30, h: 10.5 }),
      prop('padring', 0, 50, 0, { w: 15 }),
      ...(
        [
          [-4.3, 30, L],
          [4.3, 30, R],
          [-4.3, 17.2, L],
          [-4.3, 9.6, L],
          [4.3, -5.6, R],
          [-4.3, -5.6, L],
        ] as const
      ).map(([x, z, yaw], n) => prop('stall', x, z, yaw, { n })),
      prop('hang', 0, 27, 0, { y: 7.8 }),
      prop('hang', 1.6, 20, 0, { y: 7.8 }),
      prop('hang', -1.4, 12, 0, { y: 7.8 }),
      prop('hang', 0.8, -4, 0, { y: 7.8 }),
      prop('sign', -5.85, 24, L, { text: 'SECOND SKINS', w: 5, y: 4.5 }),
      prop('sign', 5.85, 24, R, { text: 'GUNS & PRAYERS', w: 5.4, y: 4.5 }),
      prop('sign', 5.85, 12, R, { text: 'CONTRACTS', w: 5, y: 4.9 }),
      prop('sign', -17.6, 5.35, B, { text: 'NINTH MOON', w: 5, y: 3.6 }),
      prop('sign', 17.6, 5.35, B, { text: 'CHOP SHOP', w: 5, y: 3.6 }),
      prop('sign', 0, -17.1, B, { text: 'LANTERN', w: 6, y: 6.2 }),
      prop('locker', -12.9, 24, L, { w: 3.6 }),
      prop('mirror', -9.6, 20, 0),
      prop('bar', 12.4, 24, R, { w: 5 }),
      prop('shelf', 13.9, 24, R, { w: 4 }),
      prop('board', 14.3, 12, R, { w: 5 }),
      prop('couch', 10.4, 16.3, B, { w: 2.6 }),
      prop('barring', -33, -2, 0, { w: 5 }),
      prop('bar', -33, -2, 0, { w: 4.4, d: 4.4 }),
      prop('stage', -30, -11, 0, { w: 6 }),
      prop('band', -30, -11, B),
      prop('arcade', -23.4, -8, -0.6),
      ...(
        [
          [-24, 0.8],
          [-27.5, 6.2],
          [-35.6, 7],
          [-39.4, 1.6],
          [-38.2, -7],
        ] as const
      ).flatMap(([x, z]) => [
        prop('table', x, z, 0, { w: 1.5 }),
        ...around('stool', x, z, 1.3, [0.9, 3, 5.1]),
      ]),
      ...around('column', -30, -2, 9.6, [0.9, 2.2, 4.2, 5.5], 0, { w: 0.8, h: 6.5 }),
      prop('gantry', 33, 4, R, { w: 6, d: 6, h: 0.5 }),
      prop('yardholo', 33, 4),
      prop('tools', 27, 14, 2.9),
      prop('generator', 35, 13.2, 2.6),
      prop('bigcrate', 25.6, -5.2, 0.4),
      prop('barrel', 29, -6.8),
      prop('barrel', 30, -7),
      ...[-18, -8, 2, 12].map((x) => prop('bench', x, -24.4, 0, { w: 3 })),
      prop('planter', -23, -24.5, 0, { w: 1.6 }),
      prop('vend', -23.9, -19, L),
      prop('vend', 23.9, -19, R),
      prop('table', -13, -20, 0, { w: 1.3 }),
      prop('stool', -12, -20),
      prop('stool', -14, -20),
      prop('brazier', 6.8, -19),
      prop('bar', 22.4, -34.4, -0.785, { w: 3.6, d: 0.9 }),
      prop('carbon', 15.3, -34.4, 1.2, { w: 1.4 }),
      prop('shelf', 23.9, -36, -0.785, { w: 3 }),
      prop('column', 17, -28.4, 0, { w: 0.5, h: 4 }),
      prop('rug', 20, -31.4, 0, { w: 3.6, d: 3.6 }),
    ],
    panes: [
      { x: -4, z: -27, w: 36, d: 1, y0: 0.6, y1: 6.8, every: 3.4 },
      { x: 0, z: 60, w: 30, d: 1, y0: 0, y1: 10.5, every: 99 },
    ],
    bay: { x: 0, z: 50, r: 7.5, yaw: B },
    spots: [
      spot('hangar', 5, 41.4, B, 'Ships'),
      spot('exit', 0, 42, B, 'Board your ship', { r: 2.5 }),
      spot('jobs', 13, 12, R, 'Contracts', { r: 2.5 }),
      spot('shop', 11.2, 24, R, 'Gear', { r: 2 }),
      spot('shipyard', 28.6, 4, R, 'Shipyard', { r: 2.5 }),
      spot('wardrobe', -11.9, 24, L, 'Second skins', { r: 2 }),
      spot('bar', -30, -2, L, 'Order a drink', { r: 2 }),
      spot('stage', -30, -6.9, 0, 'Listen to the band', { r: 2.5 }),
      spot('arcade', -24.6, -6.7, -0.6, 'Hologram game', { r: 1.8 }),
      spot('buyer', 21, -33, -0.785, 'Black market', { r: 2 }),
      spot('egg', 17, -33.4, 1.2, 'Look at the frozen slab', {
        n: 1,
        r: 1.8,
        text: 'The man inside is smiling. The tag says "Paid in advance. Do not thaw. He talks."',
      }),
      spot('egg', -18, -23.4, 0, 'Sit by the cold window', {
        n: 2,
        r: 1.6,
        text: 'A hand print on the glass, as big as your chest. It is on the outside.',
      }),
      spot('egg', -2, 20.8, 1.2, 'Loose floor plate', {
        n: 3,
        r: 1.5,
        text: 'Under the plate: a family of crawlers wearing tiny scarves. Somebody knits for them.',
      }),
    ],
    spawn: [
      { x: 0, z: 39, yaw: 0 },
      { x: 2, z: 39, yaw: 0 },
      { x: -2, z: 39, yaw: 0 },
      { x: 0, z: 36, yaw: 0 },
      { x: 2, z: 36, yaw: 0 },
      { x: -2, z: 36, yaw: 0 },
      { x: 3.4, z: 37.4, yaw: 0 },
      { x: -3.4, z: 37.4, yaw: 0 },
    ],
    posts: [
      post(-2.5, 30, L, 'browse'),
      post(2.6, 30.6, R, 'browse'),
      post(-2.5, 9.2, L, 'browse'),
      post(1.5, 7.6, 1.2, 'talk'),
      post(0.3, 7, -1.9, 'talk'),
      post(-33, -2, R, 'serve'),
      post(-29.9, 0.6, 0.9, 'drink'),
      post(-33.6, 1.3, 0, 'drink'),
      post(-25.2, 1.3, -1.2, 'drink'),
      post(-27, 7.4, 0, 'drink'),
      post(-28.4, -6.3, 0, 'dance'),
      post(-32, -6.2, 0, 'dance'),
      post(-38.6, 2.8, 0.3, 'drink'),
      post(23.3, -35.3, 2.356, 'serve'),
      post(13.1, 25, L, 'serve'),
      post(-7, -23.2, 0, 'look'),
      post(13, -23.2, 0, 'look'),
      post(27, 9, -2.4, 'work'),
      post(-20, 2.4, L, 'walk'),
      post(8.5, 34.5, 0.4, 'guard'),
      post(18.4, 1, 1.4, 'talk'),
    ],
  }),
  // ---- The Separatist war station ----
  make('synod', 'Iron Synod', 'synod', {
    zones: [
      box('nave', 0, 0, 18, 64, 22, 'The Nave'),
      disc('view', 0, -40, 14, 18, 'The Apse'),
      box('nave', 0, -6, 76, 12, 13),
      disc('office', -41, -6, 12, 9, 'War room'),
      disc('yard', 41, -6, 12, 10, 'Ship forge'),
      box('hall', 12, 18, 8, 6, 5),
      box('hall', -12, 18, 8, 6, 5),
      box('forge', 30, 18, 30, 20, 9, 'Assembly line'),
      box('cantina', -30, 18, 30, 20, 7, 'The Quiet Hall'),
      box('hangar', 0, 50, 46, 38, 18, 'Hangar'),
    ],
    props: [
      ...both('pillar', 7.2, [-26, -18, 6, 12.5, 23.5, 29.5], { w: 2, h: 22 }),
      ...both('banner', 8.85, [-22, 9.2, 26.5], { h: 13, w: 3 }),
      prop('rug', 0, 0, 0, { w: 5, d: 62 }),
      ...both('brazier', 4.3, [-29, -14, 2, 15.5, 30], { w: 1.1 }),
      ...both('pillar', 20, [-10.9], { w: 1.6, h: 13 }),
      ...both('pillar', 20, [-1.1], { w: 1.6, h: 13 }),
      ...around('statue', 0, -40, 11.3, [2.1, -2.1, 1.45, -1.45], 0, { w: 2.6, h: 9 }),
      prop('throne', 0, -38, B, { w: 3, h: 4 }),
      ...around('bench', 0, -40, 9.5, [0.45, -0.45], 0, { w: 3.4 }),
      prop('wartable', -41, -6, 0, { w: 7 }),
      ...around('console', -41, -6, 10.4, [0.7, 2.44], 0, { w: 2.2 }),
      ...around('screen', -41, -6, 11.7, [0.7, 2.44], 0, { w: 4, h: 2.6, y: 3.2 }),
      prop('board', -50.8, -6, L, { w: 5 }),
      prop('sign', -29.2, -6, L, { text: 'WAR ROOM', w: 5, y: 7 }),
      prop('gantry', 44, -6, R, { w: 6, d: 6, h: 0.5 }),
      prop('yardholo', 44, -6),
      prop('generator', 40, 4, 3, { w: 2.4 }),
      prop('tools', 44.8, 3.9, 2.8),
      prop('shelf', 38, -16.2, 0.2, { w: 4 }),
      prop('tank', 46, -14.6, 0, { w: 2 }),
      prop('sign', 29.2, -6, R, { text: 'SHIP FORGE', w: 5.5, y: 7 }),
      prop('botline', 31, 14, 0, { w: 22 }),
      prop('botline', 31, 22.4, 0, { w: 22 }),
      ...[21, 26, 31, 36, 41].map((x) => prop('rack', x, 27.4, B, { w: 2 })),
      prop('locker', 17.4, 11, 0.8, { w: 2.4 }),
      prop('crate', 43.6, 18, 0.2),
      prop('bar', -42, 18, L, { w: 9 }),
      prop('bottles', -44.4, 18, L, { w: 8 }),
      prop('stage', -30, 25, B, { w: 5 }),
      prop('band', -30, 25, 0),
      prop('arcade', -21, 10.6, -0.3),
      ...(
        [
          [-33.5, 12],
          [-27, 15],
          [-36, 22.5],
          [-22, 22],
        ] as const
      ).flatMap(([x, z]) => [
        prop('table', x, z, 0, { w: 1.8 }),
        ...around('stool', x, z, 1.5, [0.6, 2.7, 4.8]),
      ]),
      prop('bar', -19, 26.9, 0, { w: 4, d: 0.9 }),
      prop('shelf', 15.9, 26.6, 2.4, { w: 2.2 }),
      prop('parked', -14, 42, 2.5, { text: 'stiletto' }),
      prop('parked', -14.5, 58, 2.3, { text: 'stiletto' }),
      prop('gate', 0, 68.6, B, { w: 36, h: 14 }),
      prop('padring', 6, 53, 0, { w: 22 }),
      prop('bigcrate', 20, 35),
      prop('bigcrate', 20, 37.4, 0.05),
      ...[40, 44, 48].map((z) => prop('rack', 22.4, z, R, { w: 2 })),
      prop('generator', 21, 62, R),
      prop('bar', 7.4, -22, R, { w: 4, d: 0.9 }),
      prop('sign', 8.9, -22, R, { text: 'ARMORY', w: 3.6, y: 5 }),
    ],
    panes: [
      { x: 0, z: -49, w: 26, d: 11, y0: 0.9, y1: 16, every: 2.4 },
      { x: 0, z: 69, w: 36, d: 2, y0: 0, y1: 14, every: 99 },
    ],
    bay: { x: 6, z: 53, r: 11, yaw: B },
    spots: [
      spot('hangar', 6, 40.4, B, 'Ships'),
      spot('exit', -3, 44, -2.4, 'Board your ship', { r: 2.5 }),
      spot('jobs', -48.6, -6, L, 'Orders', { r: 2.5 }),
      spot('map', -41, -1.3, 0, 'War table', { r: 2 }),
      spot('shop', 5.9, -22, R, 'Armory', { r: 2 }),
      spot('shipyard', 39.5, -6, R, 'Ship forge', { r: 2.5 }),
      spot('wardrobe', 18.4, 12.2, 0.8, 'Refit cradle', { r: 2 }),
      spot('bar', -40.6, 18, L, 'Order a drink', { r: 2 }),
      spot('stage', -30, 21.5, B, 'Listen to the choir', { r: 2.5 }),
      spot('arcade', -21.5, 12.2, -0.3, 'Hologram game', { r: 1.8 }),
      spot('buyer', -19, 25.6, B, 'Quiet dealer', { r: 2 }),
      spot('egg', 0, -35.2, 0, 'Touch the empty throne', {
        n: 1,
        r: 2,
        text: 'The seat is warm. Every bot in the nave turns its head, then pretends it did not.',
      }),
      spot('egg', 31, 18.2, 0, 'Watch the line', {
        n: 2,
        r: 2,
        text: 'One bot on the line waves at you. The inspector stamps it REJECTED. It waves at the inspector too.',
      }),
      spot('egg', -6.2, -46.5, 0.4, 'Listen at the glass', {
        n: 3,
        r: 2,
        text: 'The planet hums a low note. If you wait, it hums back the tune you had in your head.',
      }),
    ],
    spawn: [
      { x: 0, z: 38, yaw: 0 },
      { x: 2, z: 38, yaw: 0 },
      { x: -2, z: 38, yaw: 0 },
      { x: 0, z: 35.6, yaw: 0 },
      { x: 2, z: 35.6, yaw: 0 },
      { x: -2, z: 35.6, yaw: 0 },
      { x: 3.6, z: 36.8, yaw: 0 },
      { x: -3.6, z: 36.8, yaw: 0 },
    ],
    posts: [
      post(3, 24, 0, 'guard'),
      post(-3, 24, 0, 'guard'),
      post(3, -20, B, 'guard'),
      post(-3, -20, B, 'guard'),
      post(0, -33, 0, 'kneel'),
      post(-38, -2, 0.7, 'talk'),
      post(-44.2, -2.4, -0.8, 'talk'),
      post(-41, -10.6, B, 'work'),
      post(38.5, -1, 0.6, 'work'),
      post(28, 17.8, 0, 'work'),
      post(35, 18.4, B, 'work'),
      post(-43.3, 18, R, 'serve'),
      post(-33.5, 13.6, 0, 'drink'),
      post(-28.6, 15.6, -1.2, 'drink'),
      post(-35, 23.8, 0.6, 'drink'),
      post(8.5, -22, L, 'serve'),
      post(-19, 27.6, 0, 'serve'),
      post(12, 42, 0.5, 'guard'),
      post(-24, -4, L, 'walk'),
      post(25, -7, R, 'walk'),
    ],
  }),
]
export const decks = Object.fromEntries(all.map(([d]) => [d.id, d])) as Record<DeckId, Deck>
export const plans = Object.fromEntries(all.map(([d, p]) => [d.id, p])) as Record<DeckId, Plan>

// ---- Movement ----
export function inZone(q: Zone, x: number, z: number, grow = 0) {
  const dx = x - q.x,
    dz = z - q.z
  if (q.r !== undefined) {
    const l = Math.hypot(dx, dz)
    return l <= q.r + grow && l >= (q.r0 ?? 0) - (q.r0 ? grow : 0)
  }
  const c = Math.cos(q.yaw ?? 0),
    s = Math.sin(q.yaw ?? 0)
  return Math.abs(dx * c - dz * s) <= q.w! / 2 + grow && Math.abs(dx * s + dz * c) <= q.d! / 2 + grow
}
export const onDeck = (d: Deck, x: number, z: number) => d.zones.some((q) => inZone(q, x, z))
export const zoneAt = (d: Deck, x: number, z: number) =>
  d.zones.find((q) => q.name && inZone(q, x, z)) ?? d.zones.find((q) => inZone(q, x, z))
const hits = (s: Solid, x: number, z: number, r: number) => {
  const dx = x - s.x,
    dz = z - s.z
  if (s.r !== undefined) return dx * dx + dz * dz < (s.r + r) ** 2
  const c = Math.cos(s.yaw ?? 0),
    k = Math.sin(s.yaw ?? 0),
    u = Math.max(0, Math.abs(dx * c - dz * k) - s.w! / 2),
    v = Math.max(0, Math.abs(dx * k + dz * c) - s.d! / 2)
  return u * u + v * v < r * r
}
const rim = Array.from({ length: 10 }, (_, i) => [Math.sin((i / 10) * 6.28319), Math.cos((i / 10) * 6.28319)])
export function walkable(d: Deck, x: number, z: number, r: number): boolean {
  if (!Number.isFinite(x + z) || !onDeck(d, x, z)) return false
  for (const [s, c] of rim) if (!onDeck(d, x + s * r, z + c * r)) return false
  for (const s of d.solids) if (s.y0 < 1.7 && hits(s, x, z, r)) return false
  return true
}
// Nearest free point, for anyone who ends up inside a wall.
export function rescue(d: Deck, x: number, z: number, r: number): P {
  if (walkable(d, x, z, r)) return { x, z }
  for (let q = 0.25; q < 12; q += 0.25)
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * 6.28319,
        p = { x: x + Math.sin(a) * q, z: z + Math.cos(a) * q }
      if (walkable(d, p.x, p.z, r)) return p
    }
  return { x: d.spawn[0].x, z: d.spawn[0].z }
}
const turns = [0, 0.35, -0.35, 0.7, -0.7, 1.05, -1.05, 1.35, -1.35]
export function slide(d: Deck, from: P, to: P, r: number): P {
  let at = walkable(d, from.x, from.z, r) ? { x: from.x, z: from.z } : rescue(d, from.x, from.z, r)
  let dx = to.x - from.x,
    dz = to.z - from.z
  const far = Math.hypot(dx, dz)
  if (!(far > 1e-6) || !Number.isFinite(far)) return at
  const steps = Math.min(40, Math.ceil(far / 0.12))
  dx /= steps
  dz /= steps
  for (let i = 0; i < steps; i++) {
    let moved = false
    for (const a of turns) {
      const c = Math.cos(a),
        s = Math.sin(a),
        x = at.x + (dx * c + dz * s) * c,
        z = at.z + (dz * c - dx * s) * c
      if (walkable(d, x, z, r)) {
        at = { x, z }
        moved = true
        break
      }
    }
    if (!moved) break
  }
  return at
}
export function sightline(d: Deck, a: P, b: P): boolean {
  const l = Math.hypot(b.x - a.x, b.z - a.z),
    n = Math.ceil(l / 0.3)
  for (let i = 0; i <= n; i++) {
    const t = n ? i / n : 0,
      x = a.x + (b.x - a.x) * t,
      z = a.z + (b.z - a.z) * t
    if (!onDeck(d, x, z)) return false
    // Waist-high furniture does not hide anyone.
    if (i && i < n)
      for (const s of d.solids) if (s.y1 > 1.6 && s.y0 < 1.5 && hits(s, x, z, 0.02)) return false
  }
  return true
}
type Grid = { x0: number; z0: number; w: number; h: number; cell: number; free: Uint8Array }
const grids = new Map<DeckId, Grid>()
export function grid(d: Deck): Grid {
  const old = grids.get(d.id)
  if (old) return old
  let x0 = Infinity,
    z0 = Infinity,
    x1 = -Infinity,
    z1 = -Infinity
  for (const q of d.zones) {
    const r = q.r ?? Math.hypot(q.w!, q.d!) / 2
    x0 = Math.min(x0, q.x - r)
    x1 = Math.max(x1, q.x + r)
    z0 = Math.min(z0, q.z - r)
    z1 = Math.max(z1, q.z + r)
  }
  const cell = x1 - x0 > 60 ? 0.5 : 0.25,
    w = Math.ceil((x1 - x0) / cell) + 1,
    h = Math.ceil((z1 - z0) / cell) + 1,
    free = new Uint8Array(w * h)
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) if (walkable(d, x0 + i * cell, z0 + j * cell, 0.38)) free[j * w + i] = 1
  const g = { x0, z0, w, h, cell, free }
  grids.set(d.id, g)
  return g
}
const clear = (d: Deck, a: P, b: P, r: number) => {
  const n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.2)
  for (let i = 1; i <= n; i++)
    if (!walkable(d, a.x + ((b.x - a.x) * i) / n, a.z + ((b.z - a.z) * i) / n, r)) return false
  return true
}
// Way points from a to b, without a. Empty when there is no way.
export function route(d: Deck, a: P, b: P): P[] {
  const goal = rescue(d, b.x, b.z, 0.35),
    start = rescue(d, a.x, a.z, 0.35)
  if (clear(d, start, goal, 0.35)) return [goal]
  const g = grid(d)
  const near = (p: P) => {
    const ci = Math.round((p.x - g.x0) / g.cell),
      cj = Math.round((p.z - g.z0) / g.cell)
    for (let q = 0; q < 8; q++)
      for (let j = -q; j <= q; j++)
        for (let i = -q; i <= q; i++) {
          if (Math.max(Math.abs(i), Math.abs(j)) !== q) continue
          const x = ci + i,
            z = cj + j
          if (x >= 0 && z >= 0 && x < g.w && z < g.h && g.free[z * g.w + x]) return z * g.w + x
        }
    return -1
  }
  const s = near(start),
    e = near(goal)
  if (s < 0 || e < 0) return []
  const cost = new Float64Array(g.w * g.h).fill(Infinity),
    done = new Uint8Array(g.w * g.h),
    from = new Int32Array(g.w * g.h).fill(-1),
    heap: [number, number][] = [[0, s]],
    ex = e % g.w,
    ez = Math.floor(e / g.w)
  cost[s] = 0
  const push = (v: [number, number]) => {
    let i = heap.push(v) - 1
    while (i) {
      const p = (i - 1) >> 1
      if (heap[p][0] <= heap[i][0]) break
      ;[heap[p], heap[i]] = [heap[i], heap[p]]
      i = p
    }
  }
  const pop = () => {
    const top = heap[0],
      last = heap.pop()!
    if (heap.length) {
      heap[0] = last
      for (let i = 0; ;) {
        const l = i * 2 + 1
        let m = i
        if (l < heap.length && heap[l][0] < heap[m][0]) m = l
        if (l + 1 < heap.length && heap[l + 1][0] < heap[m][0]) m = l + 1
        if (m === i) break
        ;[heap[m], heap[i]] = [heap[i], heap[m]]
        i = m
      }
    }
    return top[1]
  }
  while (heap.length) {
    const c = pop()
    if (c === e) break
    if (done[c]) continue
    done[c] = 1
    const cx = c % g.w,
      cz = Math.floor(c / g.w)
    for (let j = -1; j <= 1; j++)
      for (let i = -1; i <= 1; i++) {
        const x = cx + i,
          z = cz + j,
          n = z * g.w + x
        if ((!i && !j) || x < 0 || z < 0 || x >= g.w || z >= g.h || !g.free[n] || done[n]) continue
        if (i && j && (!g.free[cz * g.w + x] || !g.free[z * g.w + cx])) continue
        const v = cost[c] + (i && j ? 1.414 : 1)
        if (v >= cost[n]) continue
        cost[n] = v
        from[n] = c
        push([v + Math.hypot(x - ex, z - ez), n])
      }
  }
  if (from[e] < 0 && e !== s) return []
  const path: P[] = [goal]
  for (let c = e; c >= 0; c = from[c])
    path.push({ x: g.x0 + (c % g.w) * g.cell, z: g.z0 + Math.floor(c / g.w) * g.cell })
  path.push(start)
  path.reverse()
  // Keep only the corners.
  const out: P[] = []
  for (let i = 0; i < path.length - 1;) {
    let j = path.length - 1
    while (j > i + 1 && !clear(d, path[i], path[j], 0.35)) j = i + Math.max(1, Math.floor((j - i) / 2))
    out.push(path[j])
    i = j
  }
  return out
}
