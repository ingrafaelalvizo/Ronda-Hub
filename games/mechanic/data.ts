// Everything both sides of the network agree on: parts, sockets, bolts, tools, roles, jobs and room layout.
export type V3 = [number, number, number]
export type Verb = 'turn' | 'air' | 'heavy' | 'light' | 'wire' | 'machine' | 'fluid' | 'read' | 'xray'
export type Kind =
  | 'wheel'
  | 'disc'
  | 'caliper'
  | 'pads'
  | 'battery'
  | 'radiator'
  | 'muffler'
  | 'block'
  | 'crank'
  | 'piston'
  | 'gasket'
  | 'head'
  | 'tbelt'
  | 'cover'
  | 'plug'
  | 'belt'
  | 'filter'
  | 'ratchet'
  | 'gun'
  | 'hammer'
  | 'oil'
  | 'cool'
  | 'tray'
  | 'brush'
  | 'lamp'
  | 'blower'
  | 'mug'
  | 'cat'
  | 'ball'
  | 'cone'
export type KindDef = {
  name: string
  verb: Verb
  rest: number // height of the centre when lying on a surface
  weight: number // 0..1, drives sway, walking speed and sounds
  price: number
  metal?: boolean
  tool?: boolean
  prop?: boolean // shared by every role, never part of a customer's bill
  hidden?: boolean // wear that only the goggles or bare hands reveal
}
const kind = (
  name: string,
  verb: Verb,
  rest: number,
  weight: number,
  price: number,
  o: Partial<KindDef> = {},
): KindDef => ({
  name,
  verb,
  rest,
  weight,
  price,
  ...o,
})
export const kinds: Record<Kind, KindDef> = {
  wheel: kind('Wheel', 'heavy', 0.12, 0.6, 60, { metal: true }),
  disc: kind('Brake disc', 'heavy', 0.03, 0.35, 45, { metal: true }),
  caliper: kind('Brake caliper', 'light', 0.05, 0.25, 70, { metal: true }),
  pads: kind('Brake pads', 'light', 0.03, 0.08, 30, { hidden: true }),
  battery: kind('Battery', 'heavy', 0.1, 0.55, 80, { hidden: true }),
  radiator: kind('Radiator', 'heavy', 0.22, 0.4, 95),
  muffler: kind('Muffler', 'heavy', 0.1, 0.45, 75, { metal: true }),
  block: kind('Engine', 'heavy', 0.26, 1, 400),
  crank: kind('Crankshaft', 'heavy', 0.07, 0.5, 90, { metal: true }),
  piston: kind('Piston', 'light', 0.05, 0.12, 25, { metal: true }),
  gasket: kind('Head gasket', 'light', 0.01, 0.02, 15),
  head: kind('Cylinder head', 'heavy', 0.07, 0.5, 110),
  tbelt: kind('Timing belt', 'light', 0.02, 0.03, 25),
  cover: kind('Valve cover', 'light', 0.04, 0.15, 35),
  plug: kind('Spark plug', 'light', 0.02, 0.02, 8, { metal: true, hidden: true }),
  belt: kind('Drive belt', 'light', 0.02, 0.03, 20),
  filter: kind('Oil filter', 'light', 0.05, 0.06, 12, { metal: true, hidden: true }),
  ratchet: kind('Ratchet', 'turn', 0.02, 0.12, 0, { metal: true, tool: true }),
  gun: kind('Impact gun', 'air', 0.09, 0.25, 0, { metal: true, tool: true }),
  hammer: kind('Hammer', 'turn', 0.03, 0.22, 0, { metal: true, tool: true }),
  oil: kind('Oil jug', 'fluid', 0.13, 0.3, 0, { tool: true }),
  cool: kind('Coolant jug', 'fluid', 0.13, 0.3, 0, { tool: true }),
  tray: kind('Drip tray', 'fluid', 0.05, 0.15, 0, { tool: true }),
  brush: kind('Paintbrush', 'light', 0.026, 0.04, 0, { prop: true, tool: true }),
  lamp: kind('Inspection light', 'light', 0.04, 0.08, 0, { prop: true, tool: true }),
  blower: kind('Air duster', 'light', 0.032, 0.11, 0, { prop: true, tool: true }),
  mug: kind('Coffee mug', 'light', 0.066, 0.08, 0, { prop: true }),
  cat: kind('Pistons the cat', 'light', 0.095, 0.27, 0, { prop: true }),
  ball: kind('Bouncy ball', 'light', 0.102, 0.05, 0, { prop: true }),
  cone: kind('Traffic cone', 'light', 0.265, 0.14, 0, { prop: true }),
}

// ---- Bolts, slots and leads. z points to the nose of the car, y up, the origin is the floor under it ----
export type Bolt = { p: V3; n: V3 }
export type Slot = {
  accepts?: Kind // absent for bolts that hold nothing, like the drain plug
  engine: boolean // position is relative to an engine block
  p: V3
  n: V3 // where a mechanic has to stand to reach it
  from: V3 // travel while it slides home
  bolts: Bolt[]
  cls: Class
  hand?: boolean // screws on by hand
  over: string[] // must be off before this can come off or go on
  needs: string[] // must be there before this can go on
  zone: 'bay' | 'side' | 'under' | 'any'
}
export type Class =
  | 'wheel'
  | 'engine'
  | 'head'
  | 'cover'
  | 'caliper'
  | 'plug'
  | 'radiator'
  | 'battery'
  | 'muffler'
  | 'sump'
  | 'filter'
  | 'none'
export const classNames: Record<Class, string> = {
  wheel: 'Lug nuts',
  engine: 'Engine mounts',
  head: 'Cylinder head',
  cover: 'Valve cover',
  caliper: 'Brake caliper',
  plug: 'Spark plugs',
  radiator: 'Radiator',
  battery: 'Battery clamp',
  muffler: 'Muffler',
  sump: 'Drain plug',
  filter: 'Oil filter',
  none: '',
}
export const boltName: Record<Class, string> = {
  wheel: 'Lug nut',
  engine: 'Mount bolt',
  head: 'Head bolt',
  cover: 'Cover bolt',
  caliper: 'Caliper bolt',
  plug: 'Spark plug',
  radiator: 'Radiator bolt',
  battery: 'Battery bolt',
  muffler: 'Muffler bolt',
  sump: 'Drain plug',
  filter: 'Oil filter',
  none: '',
}
// Middle of the green zone before each car shifts it a little. The dial runs from 0 to 150.
export const torques: Record<Class, number> = {
  wheel: 95,
  engine: 80,
  head: 70,
  cover: 25,
  caliper: 60,
  plug: 35,
  radiator: 20,
  battery: 20,
  muffler: 50,
  sump: 45,
  filter: 0,
  none: 0,
}
export const bay: V3 = [0, 0.55, 1.3]
export const axle = 1.32
export const wheelRadius = 0.33
const slot = (cls: Class, p: V3, n: V3, from: V3, zone: Slot['zone'], o: Partial<Slot> = {}): Slot => ({
  cls,
  p,
  n,
  from,
  zone,
  engine: false,
  bolts: [],
  over: [],
  needs: [],
  ...o,
})
const carSlots: Record<string, Slot> = {}
export const corners = ['FL', 'FR', 'RL', 'RR'] as const
for (const c of corners) {
  const side = c[1] === 'L' ? 1 : -1,
    z = c[0] === 'F' ? axle : -axle
  carSlots['wheel' + c] = slot(
    'wheel',
    [side * 0.8, wheelRadius, z],
    [side, 0, 0],
    [side * 0.35, 0, 0],
    'side',
    {
      accepts: 'wheel',
      needs: c[0] === 'F' ? ['disc' + c] : [],
      bolts: [0, 1, 2, 3].map((i) => {
        const a = (i / 4) * Math.PI * 2 + Math.PI / 4
        return {
          p: [side * 0.875, wheelRadius + Math.sin(a) * 0.075, z + Math.cos(a) * 0.075],
          n: [side, 0, 0],
        }
      }),
    },
  )
  if (c[0] !== 'F') continue
  carSlots['disc' + c] = slot(
    'none',
    [side * 0.74, wheelRadius, z],
    [side, 0, 0],
    [side * 0.3, 0, 0],
    'side',
    {
      accepts: 'disc',
      over: ['wheel' + c, 'caliper' + c, 'pads' + c],
    },
  )
  carSlots['pads' + c] = slot(
    'none',
    [side * 0.74, wheelRadius + 0.02, z - 0.145],
    [side, 0, 0],
    [side * 0.2, 0.02, -0.05],
    'side',
    {
      accepts: 'pads',
      over: ['wheel' + c, 'caliper' + c],
      needs: ['disc' + c],
    },
  )
  carSlots['caliper' + c] = slot(
    'caliper',
    [side * 0.755, wheelRadius + 0.02, z - 0.165],
    [side, 0, 0],
    [side * 0.25, 0, -0.08],
    'side',
    {
      accepts: 'caliper',
      over: ['wheel' + c],
      needs: ['disc' + c],
      bolts: [0.075, -0.075].map((y) => ({
        p: [side * 0.81, wheelRadius + 0.02 + y, z - 0.185],
        n: [side, 0, 0],
      })),
    },
  )
}
const up: V3 = [0, 1, 0],
  down: V3 = [0, -1, 0]
Object.assign(carSlots, {
  battery: slot('battery', [0.44, 0.7, 0.92], up, [0, 0.4, 0], 'bay', {
    accepts: 'battery',
    bolts: [{ p: [0.44, 0.81, 0.955], n: up }],
  }),
  radiator: slot('radiator', [0, 0.62, 2], up, [0, 0.45, 0], 'bay', {
    accepts: 'radiator',
    bolts: [0.37, -0.37].map((x) => ({ p: [x, 0.86, 2], n: up })),
  }),
  muffler: slot('muffler', [0.36, 0.3, -1.72], down, [0, -0.25, 0], 'under', {
    accepts: 'muffler',
    bolts: [0.075, -0.075].map((x) => ({ p: [0.36 + x, 0.27, -1.42], n: down })),
  }),
  engine: slot('engine', bay, up, [0, 0.4, 0], 'bay', {
    accepts: 'block',
    bolts: [
      [0.3, 0.2],
      [-0.3, 0.2],
      [0.3, -0.2],
      [-0.3, -0.2],
    ].map(([x, z]) => ({ p: [x, bay[1] + 0.02, bay[2] + z], n: up })),
  }),
} satisfies Record<string, Slot>)
export const cylinders = [0.195, 0.065, -0.065, -0.195]
export const engineSlots: Record<string, Slot> = {
  crank: slot('none', [0, -0.09, 0], [0, 0, 1], [0, 0, 0.7], 'any', {
    accepts: 'crank',
    engine: true,
    over: ['p1', 'p2', 'p3', 'p4'],
  }),
  ...Object.fromEntries(
    cylinders.map((z, i) => [
      'p' + (i + 1),
      slot('none', [0, 0.13, z], up, [0, 0.35, 0], 'any', {
        accepts: 'piston',
        engine: true,
        over: ['gasket'],
        needs: ['crank'],
      }),
    ]),
  ),
  gasket: slot('none', [0, 0.175, 0], up, [0, 0.35, 0], 'any', {
    accepts: 'gasket',
    engine: true,
    over: ['head'],
    needs: ['crank'],
  }),
  head: slot('head', [0, 0.24, 0], up, [0, 0.4, 0], 'any', {
    accepts: 'head',
    engine: true,
    over: ['cover', 'tbelt'],
    needs: ['crank'],
    bolts: [
      [0.14, 0.13],
      [-0.14, 0.13],
      [0.14, -0.13],
      [-0.14, -0.13],
    ].map(([x, z]) => ({ p: [x, 0.312, z], n: up })),
  }),
  tbelt: slot('none', [0, 0.08, 0.315], [0, 0, 1], [0, 0, 0.35], 'any', {
    accepts: 'tbelt',
    engine: true,
    over: ['belt'],
    needs: ['head'],
  }),
  cover: slot('cover', [0, 0.335, 0], up, [0, 0.35, 0], 'any', {
    accepts: 'cover',
    engine: true,
    needs: ['head'],
    bolts: [0.2, -0.2].map((z) => ({ p: [0, 0.392, z], n: up })),
  }),
  ...Object.fromEntries(
    cylinders.map((z, i) => [
      'plug' + (i + 1),
      slot('plug', [-0.165, 0.325, z], [-0.5, 0.85, 0], [-0.12, 0.2, 0], 'bay', {
        accepts: 'plug',
        engine: true,
        needs: ['head'],
        bolts: [{ p: [-0.185, 0.362, z], n: [-0.5, 0.85, 0] }],
      }),
    ]),
  ),
  belt: slot('none', [0.04, 0.02, 0.375], [0, 0.45, 0.9], [0, 0.1, 0.35], 'bay', {
    accepts: 'belt',
    engine: true,
    needs: ['crank'],
  }),
  filter: slot('filter', [0.17, -0.2, 0.12], down, [0, -0.2, 0], 'under', {
    accepts: 'filter',
    engine: true,
    hand: true,
    bolts: [{ p: [0.17, -0.27, 0.12], n: down }],
  }),
  sump: slot('sump', [0, -0.27, -0.14], down, [0, -0.1, 0], 'under', {
    engine: true,
    bolts: [{ p: [0, -0.275, -0.14], n: down }],
  }),
}
const all: Record<string, Slot> = { ...carSlots }
for (const e of ['a', 'b'])
  for (const [k, v] of Object.entries(engineSlots))
    all[e + '.' + k] = { ...v, over: v.over.map((o) => e + '.' + o), needs: v.needs.map((o) => e + '.' + o) }
export const slots: Readonly<Record<string, Slot>> = all
export const slotNames = Object.keys(all)
export const engineOf = (key: string) => (key[1] === '.' ? key[0] : '') as '' | 'a' | 'b'
// Inside of the old engine. It is scrap, so nobody takes it apart.
export const sealed = (key: string) => /^a\.(crank|p\d|gasket|head|tbelt|cover)$/.test(key)

export type Lead = { name: string; color: number; family: string; home: string; rest: V3; root: V3 }
export type Socket = { family: string; engine: boolean; p: V3; n: V3; on: string }
export const leads: Record<string, Lead> = {
  scanner: {
    name: 'Diagnostic cable',
    color: 0x16e6cb,
    family: 'scanner',
    home: 'port',
    rest: [-1.85, 1.03, 3.24],
    root: [-2.04, 0.95, 3.31],
  },
  red: {
    name: 'Red battery clamp',
    color: 0xd8322a,
    family: 'batt',
    home: 'plus',
    rest: [0.2, 0.84, 0.86],
    root: [0.12, 0.66, 0.74],
  },
  black: {
    name: 'Black battery clamp',
    color: 0x23262c,
    family: 'batt',
    home: 'minus',
    rest: [0.6, 0.93, 1.12],
    root: [0.6, 0.62, 1.2],
  },
  fuel: {
    name: 'Fuel line',
    color: 0xf0b429,
    family: 'fuel',
    home: '.fuel',
    rest: [0.34, 0.93, 1.32],
    root: [0.5, 0.6, 1.25],
  },
  loom: {
    name: 'Engine loom',
    color: 0x3f7fd9,
    family: 'loom',
    home: '.loom',
    rest: [0.22, 0.9, 0.84],
    root: [0.14, 0.72, 0.74],
  },
  topr: {
    name: 'Top hose, radiator end',
    color: 0x2b2f36,
    family: 'topr',
    home: 'rtop',
    rest: [0.38, 0.93, 1.8],
    root: [0.3, 0.86, 1.72],
  },
  tope: {
    name: 'Top hose, engine end',
    color: 0x2b2f36,
    family: 'tope',
    home: '.htop',
    rest: [0.38, 0.93, 1.62],
    root: [0.3, 0.86, 1.72],
  },
  botr: {
    name: 'Bottom hose, radiator end',
    color: 0x2b2f36,
    family: 'botr',
    home: 'rbot',
    rest: [-0.44, 0.8, 1.82],
    root: [-0.36, 0.55, 1.72],
  },
  bote: {
    name: 'Bottom hose, engine end',
    color: 0x2b2f36,
    family: 'bote',
    home: '.hbot',
    rest: [-0.46, 0.8, 1.6],
    root: [-0.36, 0.55, 1.72],
  },
  w1: {
    name: 'Red plug wire',
    color: 0xe8483c,
    family: 'spark',
    home: '.w1',
    rest: [-0.42, 0.95, 1.42],
    root: [-0.48, 0.78, 0.98],
  },
  w2: {
    name: 'Yellow plug wire',
    color: 0xf6c945,
    family: 'spark',
    home: '.w2',
    rest: [-0.46, 0.94, 1.3],
    root: [-0.48, 0.78, 0.93],
  },
  w3: {
    name: 'Green plug wire',
    color: 0x4fbf67,
    family: 'spark',
    home: '.w3',
    rest: [-0.42, 0.95, 1.18],
    root: [-0.48, 0.78, 0.88],
  },
  w4: {
    name: 'Blue plug wire',
    color: 0x4a9ff0,
    family: 'spark',
    home: '.w4',
    rest: [-0.46, 0.94, 1.06],
    root: [-0.48, 0.78, 0.83],
  },
  hook: {
    name: 'Hoist hook',
    color: 0xf5b81f,
    family: 'hook',
    home: '.eye',
    rest: [0, 0, 0],
    root: [0, 0, 0],
  },
}
export const leadIds = Object.keys(leads)
export const wireColors = ['Red', 'Yellow', 'Green', 'Blue']
const eng = (family: string, p: V3, n: V3, on = ''): Socket => ({ family, engine: true, p, n, on })
const engineSockets: Record<string, Socket> = {
  fuel: eng('fuel', [0.2, 0.3, 0.05], up),
  loom: eng('loom', [0.2, 0.27, -0.2], up),
  htop: eng('tope', [0.13, 0.27, 0.27], up),
  hbot: eng('bote', [-0.17, 0.04, 0.29], up),
  eye: eng('hook', [0, 0.44, 0], up),
  ...Object.fromEntries(
    cylinders.map((z, i) => [
      'w' + (i + 1),
      eng('spark', [-0.2, 0.385, z], [-0.5, 0.85, 0], 'plug' + (i + 1)),
    ]),
  ),
}
export const sockets: Record<string, Socket> = {
  port: { family: 'scanner', engine: false, p: [-0.34, 0.65, 2.24], n: [0, 0, 1], on: '' },
  plus: { family: 'batt', engine: false, p: [0.355, 0.83, 0.88], n: up, on: 'battery' },
  minus: { family: 'batt', engine: false, p: [0.525, 0.83, 0.88], n: up, on: 'battery' },
  rtop: { family: 'topr', engine: false, p: [0.3, 0.82, 1.945], n: up, on: 'radiator' },
  rbot: { family: 'botr', engine: false, p: [-0.32, 0.5, 1.945], n: up, on: 'radiator' },
}
for (const e of ['a', 'b'])
  for (const [k, v] of Object.entries(engineSockets))
    sockets[e + '.' + k] = { ...v, on: v.on ? e + '.' + v.on : e + '.' }
export const socketNames = Object.keys(sockets)

// ---- Room ----
export const room = { x: 6.2, z0: -5, z1: 5.6, h: 4.2 }
export const railZ = bay[2]
export const stand = { x: -3.3, y: 0.98 }
export const pallet = { x: 2.85, y: 0.44 }
export const rail = { min: stand.x - 0.3, max: pallet.x + 0.3 }
export const hookGap = 0.46 // hook above the centre of a hanging engine
export const hookRange = { min: 0.75, max: 2.55 }
export const liftMax = 1.6
export const machines: Record<string, { p: V3; n: V3; name: string; car?: boolean }> = {
  laptop: { p: [-2.15, 1.085, 3.19], n: [0.52, 0.2, 0.85], name: 'Garage computer' },
  lift: { p: [1.5, 1.12, -0.18], n: [0.2, 0, 1], name: 'Lift pump' },
  drop: { p: [1.5, 0.92, -0.18], n: [0.2, 0, 1], name: 'Lift release valve' },
  winch: { p: [-1.62, 1.12, 2.5], n: [0, 0, 1], name: 'Hoist crank' },
  hood: { p: [0, 0.93, 2.1], n: [0, 0.3, 1], name: 'Hood', car: true },
  key: { p: [0.72, 1.0, 0.44], n: [1, 0, 0], name: 'Ignition key', car: true },
  radio: { p: [-5.7, 1.22, -0.6], n: [1, 0.2, 0], name: 'Radio' },
}
export const fills: Record<'oil' | 'cool', { engine: boolean; p: V3; name: string }> = {
  oil: { engine: true, p: [0.09, 0.4, -0.12], name: 'Oil filler' },
  cool: { engine: false, p: [-0.28, 0.88, 2], name: 'Radiator cap' },
}
type Rect = [x0: number, z0: number, x1: number, z1: number, top: number]
export const furniture: Record<string, Rect> = {
  bench: [-6.2, -3.6, -5.35, 1.6, 0.92],
  kit: [-5.3, 2.95, -1.54, 3.7, 0.88],
  cart: [1.6, 2.75, 2.5, 3.3, 0.92],
  crate: [2.65, 2.75, 3.35, 3.3, 0.5],
  shelf: [5.3, -3.9, 6.2, 2.1, 1.05],
  tyres: [5.2, 2.4, 6.2, 3.8, 0.1],
  bin: [4.3, 4.3, 5.4, 5.3, 0.75],
  compressor: [2.9, -4.7, 4.1, -3.9, 1],
  stand: [stand.x - 0.32, railZ - 0.42, stand.x + 0.32, railZ + 0.42, 0.72],
  pallet: [pallet.x - 0.42, railZ - 0.5, pallet.x + 0.42, railZ + 0.5, 0.18],
  postL: [1.42, -0.62, 1.72, -0.28, 3],
  postR: [-1.72, -0.62, -1.42, -0.28, 3],
  winch: [-1.76, 2.2, -1.48, 2.48, 1.3],
  sofa: [-4.6, -4.9, -2.4, -4.05, 0.45],
  fridge: [-6.05, -4.9, -5.15, -4.05, 1.96],
  lockers: [-1.66, -5, 0.36, -4.5, 1.9],
  mastL: [-4.36, 1.2, -4.14, 1.4, 3],
  mastR: [3.49, 1.2, 3.71, 1.4, 3],
}
export const carBox: Rect = [-0.93, -2.12, 0.93, 2.16, 0]
export const compressor: V3 = [3.3, 0.9, -3.9]
export const hoseLength = 6.7
export const stockAt: Partial<Record<Kind, V3[]>> = {
  wheel: [[5.55, 0.45, 3.1]],
  battery: [[5.55, 1.15, 1.7]],
  radiator: [[5.6, 1.28, 0.8]],
  pads: [
    [5.5, 1.09, 0.05],
    [5.5, 1.09, -0.25],
  ],
  plug: [
    [5.5, 1.08, -0.7],
    [5.5, 1.08, -0.85],
    [5.5, 1.08, -1],
    [5.5, 1.08, -1.15],
  ],
  belt: [[5.5, 1.08, -1.65]],
  filter: [[5.5, 1.11, -2.15]],
  disc: [
    [5.55, 0.56, 1.55],
    [5.55, 0.56, 1.1],
  ],
  muffler: [[5.55, 0.63, 0.1]],
}
export const kitAt: Partial<Record<Kind, V3[]>> = {
  crank: [[-4.85, 0.95, 3.4]],
  piston: [
    [-4.42, 0.94, 3.2],
    [-4.25, 0.94, 3.2],
    [-4.08, 0.94, 3.2],
    [-3.91, 0.94, 3.2],
  ],
  gasket: [[-4.15, 0.895, 3.5]],
  head: [[-3.45, 0.96, 3.4]],
  tbelt: [[-4.75, 0.9, 3.1]],
  cover: [[-3.6, 0.93, 3.12]],
  plug: [
    [-3.12, 0.9, 3.1],
    [-3.0, 0.9, 3.1],
    [-2.88, 0.9, 3.1],
    [-2.76, 0.9, 3.1],
  ],
  belt: [[-2.9, 0.9, 3.42]],
}
export const toolsAt: [Kind, V3][] = [
  ['ratchet', [1.8, 0.95, 2.92]],
  ['ratchet', [1.8, 0.95, 3.1]],
  ['gun', [2.05, 1.01, 3.0]],
  ['hammer', [2.32, 0.95, 3.0]],
  ['oil', [2.83, 0.64, 3.02]],
  ['cool', [3.15, 0.64, 3.02]],
  ['tray', [3.0, 0.06, 3.75]],
]
export const propsAt: Partial<Record<Kind, V3>> = {
  brush: [-1.7, 0.91, 3.5],
  lamp: [-5.54, 0.96, -1.98],
  blower: [-5.55, 0.955, -2.84],
  mug: [-5.52, 0.986, -1.5],
  cat: [-3.05, 0.58, -4.36],
  ball: [-3.72, 0.56, -4.35],
  cone: [-2.6, 0.265, 5],
}
export const swatches = [0xffcf24, 0x00f3b2, 0xff375f, 0x3a82ff, 0xff77eb, 0xf7f4e9, 0x141323]
export const widths = [7, 18, 36]
// Five base-36 digits per sample keep multiplayer snapshots bounded even on a fully painted car.
export const paintLimit = 2048 * 5
export const reach = 2.35

// ---- Crew roles ----
export type RoleId = 'all' | 'magnet' | 'muscle' | 'goggles' | 'skater' | 'hose' | 'boss'
export type Role = { name: string; does: string; catch: string; color: number }
export const roles: Record<RoleId, Role> = {
  all: { name: 'Mechanic', does: 'You can do everything.', catch: '', color: 0xffb347 },
  magnet: {
    name: 'Magnet hands',
    does: 'Only you turn bolts.',
    catch: 'Loose metal sticks to you. Press Space to shake it off.',
    color: 0xff5a4f,
  },
  muscle: {
    name: 'Big hands',
    does: 'Only you carry the heavy parts.',
    catch: 'Your hands are enormous and nothing stays still in them.',
    color: 0x5fd068,
  },
  goggles: {
    name: 'X-ray goggles',
    does: 'Only you see hidden faults and handle wires and hoses.',
    catch: 'Your goggles show the world in a mirror. Your left is their right.',
    color: 0x58d3ff,
  },
  skater: {
    name: 'Roller skates',
    does: 'You fetch the small parts at top speed.',
    catch: 'No brakes. Steer early.',
    color: 0xffd23f,
  },
  hose: {
    name: 'Air hose',
    does: 'You run the impact gun and pour the fluids.',
    catch: 'You are tied to the compressor by a short hose.',
    color: 0xc58bff,
  },
  boss: {
    name: 'Shop boss',
    does: 'Only you have the manual, and you run the lift and the hoist.',
    catch: 'You may not touch a single part. Shout.',
    color: 0xff9d2e,
  },
}
const every: Verb[] = ['turn', 'air', 'heavy', 'light', 'wire', 'machine', 'fluid', 'read', 'xray']
type Seat = [RoleId, ...Verb[]]
// The person who reads the manual never turns the bolts or plugs the wires, so they have to talk.
export const tables: Record<number, Seat[]> = {
  1: [['all', ...every]],
  2: [
    ['magnet', 'turn', 'air', 'wire', 'xray'],
    ['muscle', 'heavy', 'light', 'machine', 'fluid', 'read'],
  ],
  3: [
    ['magnet', 'turn', 'air', 'fluid'],
    ['muscle', 'heavy', 'machine', 'read'],
    ['goggles', 'wire', 'xray', 'light'],
  ],
  4: [
    ['magnet', 'turn', 'air'],
    ['muscle', 'heavy', 'fluid'],
    ['goggles', 'wire', 'xray'],
    ['skater', 'light', 'read', 'machine'],
  ],
  5: [
    ['magnet', 'turn'],
    ['muscle', 'heavy', 'machine'],
    ['goggles', 'wire', 'xray'],
    ['skater', 'light', 'read'],
    ['hose', 'air', 'fluid'],
  ],
  6: [
    ['magnet', 'turn'],
    ['muscle', 'heavy'],
    ['goggles', 'wire', 'xray'],
    ['skater', 'light'],
    ['hose', 'air', 'fluid'],
    ['boss', 'read', 'machine'],
  ],
}
export const everyVerb = every
export const verbText: Record<Verb, string> = {
  turn: 'Bolts and hammer',
  air: 'Impact gun',
  heavy: 'Heavy parts',
  light: 'Small parts',
  wire: 'Wires and hoses',
  machine: 'Lift and hoist',
  fluid: 'Fluids',
  read: 'The manual',
  xray: 'X-ray',
}

// ---- Difficulty ----
export type Level = 'easy' | 'normal' | 'hard'
export const levels: Record<
  Level,
  { slack: number; zone: number; strip: number; extra: number; seen: boolean }
> = {
  easy: { slack: 3.6, zone: 16, strip: 50, extra: 0, seen: true },
  normal: { slack: 2.6, zone: 11, strip: 34, extra: 0.5, seen: false },
  hard: { slack: 1.9, zone: 8, strip: 24, extra: 1, seen: false },
}

// ---- Jobs ----
export type JobId =
  'tyre' | 'brakes' | 'battery' | 'belt' | 'radiator' | 'plugs' | 'oil' | 'exhaust' | 'engine'
export type JobDef = { name: string; says: string[]; maybe: string; pay: number; secs: number }
// `secs` is what the scripted mechanic in the tests needs, rounded up. The clock is built from it.
export const jobs: Record<JobId, JobDef> = {
  tyre: {
    name: 'New wheel',
    says: ['It goes thump thump thump.', 'It leans when it is parked.'],
    maybe: 'wheel or brakes',
    pay: 90,
    secs: 32,
  },
  brakes: {
    name: 'Front brakes',
    says: ['It screams at every stop sign.', 'Stopping is more of a suggestion lately.'],
    maybe: 'brake pads, disc or belt',
    pay: 190,
    secs: 50,
  },
  battery: {
    name: 'New battery',
    says: ['I turn the key. It goes click. That is all.', 'My neighbour jump starts it every morning.'],
    maybe: 'battery or spark plugs',
    pay: 120,
    secs: 24,
  },
  belt: {
    name: 'Drive belt',
    says: ['It squeals like a piglet when I start it.'],
    maybe: 'belt or brakes',
    pay: 80,
    secs: 16,
  },
  radiator: {
    name: 'New radiator',
    says: [
      'There is a green puddle under it. The dog likes it. Is that bad?',
      'The needle lives in the red.',
    ],
    maybe: 'radiator or oil',
    pay: 210,
    secs: 36,
  },
  plugs: {
    name: 'Spark plugs',
    says: ['It hiccups at every light.', 'It shakes so much my coffee stirs itself.'],
    maybe: 'spark plugs or battery',
    pay: 160,
    secs: 76,
  },
  oil: {
    name: 'Oil change',
    says: ['Change the oil? You can change it?', 'The oil light has been on since spring.'],
    maybe: 'oil and filter',
    pay: 130,
    secs: 40,
  },
  exhaust: {
    name: 'New muffler',
    says: ['My street signed a petition.', 'It sounds like a helicopter now. I like it, the police do not.'],
    maybe: 'muffler',
    pay: 140,
    secs: 32,
  },
  engine: {
    name: 'Engine swap',
    says: ['It knocked twice. Then it went very quiet.', 'It threw a rod. I did not know it had one.'],
    maybe: 'the whole engine',
    pay: 720,
    secs: 160,
  },
}
export const styles = ['hatch', 'muscle', 'van'] as const
export type Style = (typeof styles)[number]
export const owners = [
  'Marla',
  'Mr. Pickett',
  'Tío Beto',
  'Coach Dunn',
  'Nana Rose',
  'DJ Plinth',
  'Officer Bram',
  'Ines',
  'Gustav',
  'Pastor Lou',
]
export const carNames: Record<Style, string[]> = {
  hatch: ['Pebble 1.2', 'Biscuit GL', 'Pico'],
  muscle: ['Bruiser 71', 'Stallion GT', 'Mirage SS'],
  van: ['Loafer', 'Bread Van', 'Nomad 8'],
}
export const paints = [0xd63c2f, 0x2f7fc4, 0xe9a820, 0x2f9c78, 0xe8e2d2, 0x7a4fb0, 0xe5702a, 0x4a5a68]
