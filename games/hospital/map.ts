// Floor plan, furniture and collision. Metres, x east, z south. Both sides run the same data.
export type P = { x: number; z: number }
export type Box = { x0: number; z0: number; x1: number; z1: number; tall: boolean; height?: number }
export type RoomId =
  | 'theatre1'
  | 'theatre2'
  | 'xray'
  | 'supply'
  | 'staff'
  | 'plant'
  | 'corridor'
  | 'ward'
  | 'exam1'
  | 'exam2'
  | 'hall'
  | 'pharmacy'
  | 'resus'
  | 'waiting'
  | 'kids'
export const rooms: Record<
  RoomId,
  { name: string; x0: number; z0: number; x1: number; z1: number; tint: number }
> = {
  theatre1: { name: 'Theatre 1', x0: -24, z0: -14, x1: -14, z1: -5, tint: 0x4fb3a9 },
  theatre2: { name: 'Theatre 2', x0: -14, z0: -14, x1: -4, z1: -5, tint: 0x4f9fb3 },
  xray: { name: 'X-ray', x0: -4, z0: -14, x1: 5, z1: -5, tint: 0x6f7fd0 },
  supply: { name: 'Supply', x0: 5, z0: -14, x1: 11, z1: -5, tint: 0xd9a24a },
  staff: { name: 'Staff room', x0: 11, z0: -14, x1: 18, z1: -5, tint: 0xe08a62 },
  plant: { name: 'Generator', x0: 18, z0: -14, x1: 22, z1: -5, tint: 0x9aa3ad },
  corridor: { name: 'Corridor', x0: -24, z0: -5, x1: 22, z1: -1, tint: 0x5fb8c4 },
  ward: { name: 'Ward', x0: -24, z0: -1, x1: -11, z1: 14, tint: 0x7fb86a },
  exam1: { name: 'Exam 1', x0: -11, z0: -1, x1: -5, z1: 6, tint: 0x58a8e0 },
  exam2: { name: 'Exam 2', x0: -5, z0: -1, x1: 1, z1: 6, tint: 0x8d8be0 },
  hall: { name: 'Main hall', x0: 1, z0: -1, x1: 5, z1: 6, tint: 0x5fb8c4 },
  pharmacy: { name: 'Pharmacy', x0: 5, z0: -1, x1: 11, z1: 6, tint: 0x54b87a },
  resus: { name: 'Emergency', x0: 11, z0: -1, x1: 22, z1: 9, tint: 0xe8685c },
  waiting: { name: 'Waiting room', x0: -11, z0: 6, x1: 11, z1: 14, tint: 0xf0a860 },
  kids: { name: "Kids' corner", x0: 11, z0: 9, x1: 22, z1: 14, tint: 0xf08ab0 },
}
export const roomAt = (x: number, z: number): RoomId | undefined => {
  for (const k in rooms) {
    const r = rooms[k as RoomId]
    if (x >= r.x0 && x < r.x1 && z >= r.z0 && z < r.z1) return k as RoomId
  }
}
export const wallHeight = 3.1
// Openings: centre, width, kind. Doors slide by themselves, windows block walking.
export type Gap = [at: number, width: number, kind: 'door' | 'arch' | 'window' | 'hatch']
export type Wall = { axis: 'x' | 'z'; at: number; from: number; to: number; gaps: Gap[]; outer?: boolean }
export const walls: Wall[] = [
  {
    axis: 'x',
    at: -14,
    from: -24,
    to: 22,
    outer: true,
    gaps: [
      [-19, 5, 'window'],
      [-9, 5, 'window'],
      [14.5, 4, 'window'],
    ],
  },
  {
    axis: 'x',
    at: 14,
    from: -24,
    to: 22,
    outer: true,
    gaps: [
      [-17.5, 8, 'window'],
      [-7, 5, 'window'],
      [0, 3.2, 'door'],
      [7, 5, 'window'],
      [16.5, 7, 'window'],
    ],
  },
  {
    axis: 'z',
    at: -24,
    from: -14,
    to: 14,
    outer: true,
    gaps: [
      [-3, 2.4, 'window'],
      [3.2, 1.8, 'window'],
      [6.8, 1.8, 'window'],
      [10.4, 1.8, 'window'],
    ],
  },
  {
    axis: 'z',
    at: 22,
    from: -14,
    to: 14,
    outer: true,
    gaps: [
      [-3, 2.4, 'window'],
      [5, 3.2, 'door'],
      [11.5, 3, 'window'],
    ],
  },
  {
    axis: 'x',
    at: -5,
    from: -24,
    to: 22,
    gaps: [
      [-19, 2.2, 'door'],
      [-15.6, 1.8, 'window'],
      [-9, 2.2, 'door'],
      [-5.6, 1.8, 'window'],
      [0.5, 2.2, 'door'],
      [8, 1.8, 'door'],
      [14.5, 1.8, 'door'],
      [20, 1.6, 'door'],
    ],
  },
  {
    axis: 'x',
    at: -1,
    from: -24,
    to: 22,
    gaps: [
      [-20.8, 3, 'window'],
      [-17, 2.4, 'door'],
      [-13.4, 2.6, 'window'],
      [-8, 1.8, 'door'],
      [-2, 1.8, 'door'],
      [3, 3.6, 'arch'],
      [16.5, 2.6, 'door'],
      [20, 2.2, 'window'],
    ],
  },
  {
    axis: 'x',
    at: 6,
    from: -11,
    to: 11,
    gaps: [
      [3, 3.6, 'arch'],
      [8, 3.4, 'hatch'],
    ],
  },
  {
    axis: 'x',
    at: 9,
    from: 11,
    to: 22,
    gaps: [
      [14, 3, 'window'],
      [19, 3, 'window'],
    ],
  },
  { axis: 'z', at: -14, from: -14, to: -5, gaps: [] },
  { axis: 'z', at: -4, from: -14, to: -5, gaps: [] },
  { axis: 'z', at: 5, from: -14, to: -5, gaps: [] },
  { axis: 'z', at: 11, from: -14, to: -5, gaps: [] },
  { axis: 'z', at: 18, from: -14, to: -5, gaps: [] },
  { axis: 'z', at: -11, from: -1, to: 14, gaps: [[10, 2.2, 'door']] },
  { axis: 'z', at: -5, from: -1, to: 6, gaps: [] },
  { axis: 'z', at: 1, from: -1, to: 6, gaps: [] },
  { axis: 'z', at: 5, from: -1, to: 6, gaps: [[1, 1.8, 'door']] },
  {
    axis: 'z',
    at: 11,
    from: -1,
    to: 14,
    gaps: [
      [7.5, 2.2, 'door'],
      [11.6, 2.8, 'arch'],
    ],
  },
]
export type SiteKind = 'exam' | 'theatre' | 'xray' | 'resus' | 'ward'
export type Site = { id: string; kind: SiteKind; x: number; z: number; yaw: number; up?: 'beds' | 'theatre' }
const W = Math.PI / 2
// Beds. Local -z is the head end, local +x the side where the doctor stands.
export const sites: Site[] = [
  { id: 'exam1', kind: 'exam', x: -8.2, z: 3.5, yaw: W },
  { id: 'exam2', kind: 'exam', x: -2.2, z: 3.5, yaw: W },
  { id: 'theatre1', kind: 'theatre', x: -19, z: -9.8, yaw: -W },
  { id: 'theatre2', kind: 'theatre', x: -9, z: -9.8, yaw: -W, up: 'theatre' },
  { id: 'xray', kind: 'xray', x: -0.4, z: -10.2, yaw: -W },
  { id: 'resus1', kind: 'resus', x: 12.9, z: 1.7, yaw: W },
  { id: 'resus2', kind: 'resus', x: 12.9, z: 5, yaw: W },
  { id: 'ward1', kind: 'ward', x: -22.6, z: 1.5, yaw: W },
  { id: 'ward2', kind: 'ward', x: -22.6, z: 5, yaw: W },
  { id: 'ward3', kind: 'ward', x: -22.6, z: 8.6, yaw: W },
  { id: 'ward4', kind: 'ward', x: -22.6, z: 12.2, yaw: W },
  { id: 'ward5', kind: 'ward', x: -12.4, z: 1.8, yaw: -W, up: 'beds' },
  { id: 'ward6', kind: 'ward', x: -12.4, z: 5.6, yaw: -W, up: 'beds' },
]
export const siteOf = (id: string) => sites.find((s) => s.id === id)
// Point in a bed's own frame to the floor plan.
export const local = (s: { x: number; z: number; yaw: number }, x: number, z: number): P => ({
  x: s.x + x * Math.cos(s.yaw) + z * Math.sin(s.yaw),
  z: s.z - x * Math.sin(s.yaw) + z * Math.cos(s.yaw),
})
export type StationId =
  'rx1' | 'rx2' | 'desk' | 'box' | 'coffee' | 'tea' | 'gen' | 'mask' | 'cartExam' | 'cartTheatre' | 'cartWard'
export type Station = { id: StationId; x: number; z: number; yaw: number } // where a player stands and looks
export const stations: Station[] = [
  { id: 'rx1', x: 7, z: 1.1, yaw: 0 },
  { id: 'rx2', x: 9.2, z: 1.1, yaw: 0 },
  { id: 'desk', x: -2.6, z: 9.3, yaw: 0 },
  { id: 'box', x: 8, z: -12, yaw: 0 },
  { id: 'coffee', x: 13.4, z: -12.4, yaw: 0 },
  { id: 'tea', x: 15.6, z: -12.4, yaw: 0 },
  { id: 'gen', x: 20, z: -9.6, yaw: 0 },
  { id: 'mask', x: 2, z: 3, yaw: W },
  { id: 'cartExam', x: -5, z: -2, yaw: Math.PI },
  { id: 'cartTheatre', x: -14, z: -3.95, yaw: 0 },
  { id: 'cartWard', x: 12.6, z: -2, yaw: Math.PI },
]
export const stationOf = (id: string) => stations.find((s) => s.id === id)
export const seats: (P & { yaw: number })[] = []
for (let i = 0; i < 6; i++) {
  seats.push({ x: -9.7 + i * 1.02, z: 13.25, yaw: 0 }, { x: 4.6 + i * 1.02, z: 13.25, yaw: 0 })
}
for (let i = 0; i < 4; i++) {
  seats.push({ x: -8.7 + i * 1.02, z: 10.6, yaw: Math.PI }, { x: 5.6 + i * 1.02, z: 10.6, yaw: Math.PI })
}
export const spots = {
  door: { x: 0, z: 16 },
  street: { x: 0, z: 24 },
  checkin: { x: -4.6, z: 9.4 },
  ambulance: { x: 25.2, z: 5 },
  handover: [
    { x: 18.6, z: 4 },
    { x: 18.6, z: 6.4 },
    { x: 18.6, z: 1.6 },
  ],
  spawn: { x: 3, z: 2.5 },
  idle: [
    { x: -6.6, z: 7 },
    { x: 3.9, z: -3 },
    { x: -13, z: -2.4 },
    { x: 14, z: -3 },
  ],
  broken: {
    xray: { x: 3.4, z: -8.4, yaw: 0 },
    theatre1: { x: -22.4, z: -7.6, yaw: 0 },
    resus: { x: 17.6, z: 0.8, yaw: 0 },
  },
}
export type PropKind = keyof typeof sizes
export const sizes = {
  examBed: [0.8, 2, false],
  table: [0.75, 2.1, false],
  xrayBed: [0.9, 2.2, false],
  gurney: [0.85, 2.1, false],
  wardBed: [1, 2.1, false],
  night: [0.5, 0.45, false],
  seat: [0.7, 0.62, false],
  reception: [5.2, 0.9, false],
  shelf: [2, 0.5, true],
  cabinet: [1.1, 0.5, false],
  counter: [4.6, 0.75, false],
  rack: [4.8, 0.45, true],
  plant: [0.55, 0.55, false],
  palm: [0.7, 0.7, true],
  sink: [0.8, 0.55, false],
  cart: [0.8, 0.5, false],
  sofa: [2.1, 0.85, false],
  lowTable: [1.2, 0.7, false],
  kitchen: [4.4, 0.65, false],
  fridge: [0.75, 0.7, true],
  generator: [2.4, 1.2, false],
  console: [1.5, 0.75, false],
  booth: [2.6, 0.12, true],
  xrayArm: [0.6, 0.6, true],
  tank: [1.6, 0.55, false],
  toys: [1.4, 1.2, false],
  vending: [1, 0.8, true],
  gas: [0.65, 0.6, false],
  tray: [0.7, 0.5, false],
  ecg: [0.4, 0.4, false],
  defib: [0.6, 0.5, false],
  screen: [0.08, 2.2, true],
  desk: [1.5, 0.7, false],
  bin: [0.4, 0.4, false],
  drip: [0.4, 0.4, false],
  lockers: [2.4, 0.5, true],
  dining: [1.8, 1, false],
  statue: [1.1, 1.1, true],
  panel: [1.2, 0.35, true],
} satisfies Record<string, [number, number, boolean]>
export type Prop = { kind: PropKind; x: number; z: number; yaw: number; n: number }
const prop = (kind: PropKind, x: number, z: number, yaw = 0, n = 0): Prop => ({ kind, x, z, yaw, n })
export const props: Prop[] = [
  // Beds and the equipment beside them
  ...sites.map((s) =>
    prop(
      ({ exam: 'examBed', theatre: 'table', xray: 'xrayBed', resus: 'gurney', ward: 'wardBed' } as const)[
        s.kind
      ],
      s.x,
      s.z,
      s.yaw,
    ),
  ),
  ...sites
    .filter((s) => s.kind === 'ward' || s.kind === 'resus')
    .flatMap((s) => {
      const a = local(s, -0.95, -0.75),
        b = local(s, 0.95, -0.85)
      return [prop('ecg', a.x, a.z, s.yaw), prop('night', b.x, b.z, s.yaw)]
    }),
  ...sites
    .filter((s) => s.kind === 'theatre')
    .flatMap((s) => {
      const a = local(s, -0.3, -1.75),
        b = local(s, 0.75, 1.75),
        c = local(s, -1.2, -1.4)
      return [prop('gas', a.x, a.z, s.yaw), prop('tray', b.x, b.z, s.yaw), prop('ecg', c.x, c.z, s.yaw)]
    }),
  // Exam rooms
  ...[-8, -2].flatMap((x) => [
    prop('desk', x - 1.9, 0.0, Math.PI, x),
    prop('cabinet', x + 2.35, 1.2, -W),
    prop('sink', x + 1.9, 5.6, 0),
    prop('plant', x - 2.5, 5.5),
    prop('drip', x - 1.9, 4.6),
    prop('bin', x + 2.6, 2.4),
  ]),
  // Theatres
  ...[-19, -9].flatMap((x) => [
    prop('cabinet', x - 4.55, -11, W),
    prop('cabinet', x - 4.55, -9.6, W),
    prop('sink', x + 3.6, -5.45, 0),
    prop('shelf', x + 3.5, -13.6, Math.PI),
    prop('bin', x + 4.5, -8),
  ]),
  // X-ray
  prop('xrayArm', -0.4, -12.2),
  prop('console', 3.4, -9.6, Math.PI),
  prop('booth', 3.6, -10.9),
  prop('cabinet', -3.6, -7.4, W),
  prop('plant', 4.4, -5.6),
  // Supply
  prop('rack', 8, -13.55, 0),
  prop('shelf', 5.45, -10.6, W),
  prop('shelf', 5.45, -8, W, 1),
  prop('shelf', 10.55, -10.6, -W, 2),
  prop('shelf', 10.55, -8, -W, 3),
  // Staff room
  prop('kitchen', 14.4, -13.45, 0),
  prop('fridge', 17.4, -13.4, 0),
  prop('sofa', 11.65, -9, W),
  prop('lowTable', 13.2, -9, W),
  prop('dining', 15.9, -8.6, 0),
  prop('lockers', 17.6, -11, -W),
  prop('palm', 11.7, -6.1),
  // Generator
  prop('generator', 20, -11, 0),
  prop('panel', 21.7, -7.6, -W),
  prop('bin', 18.6, -13.2),
  // Pharmacy
  prop('counter', 8.1, 0.15, 0),
  prop('rack', 8.1, -0.65, 0, 1),
  prop('shelf', 10.6, 3.6, -W, 4),
  prop('fridge', 5.6, 5.4, Math.PI),
  // Ward
  prop('sofa', -17.4, 13.3, Math.PI),
  prop('plant', -15.6, 13.4),
  prop('palm', -11.7, 12.6),
  prop('desk', -12.2, 8, -W),
  prop('sink', -23.5, 3.3, W),
  prop('plant', -23.4, 7),
  prop('plant', -23.4, 10.5),
  // Emergency
  prop('defib', 17.6, -0.55, 0),
  prop('cabinet', 21.55, 1.2, -W),
  prop('cabinet', 21.55, 2.6, -W),
  prop('screen', 12.6, 3.35, W),
  prop('drip', 14.7, 0.4),
  prop('drip', 14.7, 6.2),
  prop('sink', 14.4, 8.55, 0),
  prop('shelf', 20, 8.6, 0, 5),
  // Waiting room
  prop('reception', -4.4, 8.3, 0),
  prop('palm', -10.3, 6.8),
  prop('palm', 10.3, 6.8),
  prop('plant', -2.6, 13.4),
  prop('plant', 2.8, 13.4),
  prop('vending', 0.2, 6.55, 0),
  prop('lowTable', -7.1, 11.9),
  prop('lowTable', 7.2, 11.9),
  ...seats.map((s) => prop('seat', s.x, s.z, s.yaw)),
  // Kids' corner
  prop('tank', 16.5, 9.45, 0),
  prop('toys', 14.4, 12.8),
  prop('statue', 19.6, 11.6),
  prop('sofa', 21.2, 11.2, -W),
  prop('plant', 11.6, 13.4),
  // Corridor
  prop('cart', 1.58, 4.03, W),
  prop('cart', -5, -1.35, 0),
  prop('cart', -14, -4.6, Math.PI),
  prop('cart', 12.6, -1.35, 0),
  prop('plant', -23.4, -4.5),
  prop('plant', 21.4, -1.5),
  prop('vending', 11.2, -4.45, Math.PI, 1),
]
export const quarter = (yaw: number) => Math.abs(Math.sin(yaw)) > 0.7
const boxes: Box[] = []
const half = 0.1
for (const w of walls) {
  let from = w.from - half
  const add = (a: number, b: number) => {
    if (b - a < 0.02) return
    if (w.axis === 'x') boxes.push({ x0: a, x1: b, z0: w.at - half, z1: w.at + half, tall: true })
    else boxes.push({ z0: a, z1: b, x0: w.at - half, x1: w.at + half, tall: true })
  }
  for (const [at, width, kind] of [...w.gaps].sort((a, b) => a[0] - b[0])) {
    if (kind === 'window' || kind === 'hatch') continue
    add(from, at - width / 2)
    from = at + width / 2
  }
  add(from, w.to + half)
}
// Tops used by the handheld object simulation. Tall obstacles stop throws.
const topOf: Partial<Record<PropKind, number>> = {
  examBed: 0.74,
  table: 0.87,
  xrayBed: 0.815,
  gurney: 0.7,
  wardBed: 0.7,
  night: 0.76,
  seat: 0.45,
  reception: 1.065,
  cabinet: 0.945,
  counter: 0.99,
  cart: 0.94,
  sofa: 0.48,
  lowTable: 0.425,
  desk: 0.765,
  dining: 0.765,
  tray: 0.86,
  kitchen: 0.93,
  bin: 0.45,
}
for (const p of props) {
  const [w, d, tall] = sizes[p.kind],
    [a, b] = quarter(p.yaw) ? [d, w] : [w, d]
  boxes.push({
    x0: p.x - a / 2,
    x1: p.x + a / 2,
    z0: p.z - b / 2,
    z1: p.z + b / 2,
    tall,
    height: tall ? wallHeight : (topOf[p.kind] ?? 1.05),
  })
}
// Outside: the ambulance bay ends at the road and the front garden at the pavement.
export const bounds = { x0: -24, z0: -14, x1: 26, z1: 27 }
boxes.push(
  { x0: 22, x1: 27, z0: -15, z1: 1.6, tall: false },
  { x0: 22, x1: 27, z0: 8.4, z1: 15, tall: false },
  { x0: -25, x1: -4.2, z0: 14, z1: 28, tall: false },
  { x0: 4.2, x1: 27, z0: 14, z1: 28, tall: false },
)
// Coarse buckets keep collision checks to a handful of boxes.
const cell = 2
const buckets = new Map<number, Box[]>()
const slot = (x: number, z: number) => Math.floor((x + 40) / cell) * 100 + Math.floor((z + 40) / cell)
for (const b of boxes)
  for (let x = Math.floor((b.x0 - 0.6 + 40) / cell); x <= Math.floor((b.x1 + 0.6 + 40) / cell); x++)
    for (let z = Math.floor((b.z0 - 0.6 + 40) / cell); z <= Math.floor((b.z1 + 0.6 + 40) / cell); z++) {
      const k = x * 100 + z
      if (!buckets.has(k)) buckets.set(k, [])
      buckets.get(k)!.push(b)
    }
const none: Box[] = []
export const nearby = (x: number, z: number) => buckets.get(slot(x, z)) ?? none
export function blocked(x: number, z: number, r: number) {
  if (x < bounds.x0 || x > bounds.x1 || z < bounds.z0 || z > bounds.z1) return true
  for (const b of nearby(x, z)) {
    const dx = x - Math.max(b.x0, Math.min(b.x1, x)),
      dz = z - Math.max(b.z0, Math.min(b.z1, z))
    if (dx * dx + dz * dz < r * r) return true
  }
  return false
}
// Push a circle out of every box it overlaps.
export function eject(p: P, r: number) {
  for (let pass = 0; pass < 2; pass++)
    for (const b of nearby(p.x, p.z)) {
      const cx = Math.max(b.x0, Math.min(b.x1, p.x)),
        cz = Math.max(b.z0, Math.min(b.z1, p.z))
      let dx = p.x - cx,
        dz = p.z - cz
      const d = Math.hypot(dx, dz)
      if (d >= r) continue
      if (d > 1e-5) {
        p.x = cx + (dx / d) * r
        p.z = cz + (dz / d) * r
        continue
      }
      // Centre inside the box: leave through the closest face.
      const out = [p.x - b.x0, b.x1 - p.x, p.z - b.z0, b.z1 - p.z],
        k = out.indexOf(Math.min(...out))
      dx = k === 0 ? b.x0 - r : k === 1 ? b.x1 + r : p.x
      dz = k === 2 ? b.z0 - r : k === 3 ? b.z1 + r : p.z
      p.x = dx
      p.z = dz
    }
  p.x = Math.max(bounds.x0 + r, Math.min(bounds.x1 - r, p.x))
  p.z = Math.max(bounds.z0 + r, Math.min(bounds.z1 - r, p.z))
}
// Distance a ray travels before a tall box, for the camera.
export function clear(x: number, z: number, dx: number, dz: number, far: number, pad = 0.18) {
  let best = far
  for (const b of boxes) {
    if (!b.tall) continue
    const x0 = b.x0 - pad,
      x1 = b.x1 + pad,
      z0 = b.z0 - pad,
      z1 = b.z1 + pad
    if (x > x0 && x < x1 && z > z0 && z < z1) continue
    const ax = (x0 - x) / (dx || 1e-9),
      bx = (x1 - x) / (dx || 1e-9),
      az = (z0 - z) / (dz || 1e-9),
      bz = (z1 - z) / (dz || 1e-9)
    const near = Math.max(Math.min(ax, bx), Math.min(az, bz)),
      out = Math.min(Math.max(ax, bx), Math.max(az, bz))
    if (near > 0 && near < out && near < best) best = near
  }
  return best
}
