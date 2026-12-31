// Car catalog, tuning and the physics numbers that both sides of the network derive from them.
export const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n))
export const mix = (a: number, b: number, f: number) => a + (b - a) * f
export const surfaces = ['Asphalt', 'Dirt', 'Ice', 'Grass'] as const

export type Part = { name: string; note: string }
type Body = Part & {
  mass: number
  drag: number
  cg: number // centre of mass above the axle line
  base: number // wheelbase
  track: number // distance between left and right wheels
  length: number
  width: number
  height: number
  front: number // share of weight on the front axle
  engine: 'front' | 'mid' | 'rear'
}
export const bodies: Body[] = [
  {
    name: 'Pebble',
    note: 'Tiny, light and eager to turn',
    mass: 640,
    drag: 1.02,
    cg: 0.2,
    base: 2.36,
    track: 1.62,
    length: 3.6,
    width: 1.86,
    height: 1.52,
    front: 0.55,
    engine: 'front',
  },
  {
    name: 'Comet',
    note: 'Balanced coupe that forgives',
    mass: 720,
    drag: 0.94,
    cg: 0.16,
    base: 2.6,
    track: 1.7,
    length: 4.25,
    width: 1.94,
    height: 1.36,
    front: 0.51,
    engine: 'front',
  },
  {
    name: 'Bruiser',
    note: 'Heavy muscle that wins shoves',
    mass: 930,
    drag: 1.06,
    cg: 0.19,
    base: 2.76,
    track: 1.74,
    length: 4.6,
    width: 2.02,
    height: 1.42,
    front: 0.54,
    engine: 'front',
  },
  {
    name: 'Arrow',
    note: 'Low prototype glued to the road',
    mass: 690,
    drag: 0.8,
    cg: 0.09,
    base: 2.74,
    track: 1.76,
    length: 4.55,
    width: 2.04,
    height: 1.1,
    front: 0.46,
    engine: 'mid',
  },
  {
    name: 'Dune',
    note: 'Open buggy that loves big air',
    mass: 600,
    drag: 1.12,
    cg: 0.22,
    base: 2.56,
    track: 1.84,
    length: 3.85,
    width: 2.06,
    height: 1.62,
    front: 0.43,
    engine: 'rear',
  },
  {
    name: 'Hauler',
    note: 'Pickup with a stubborn tail',
    mass: 900,
    drag: 1.14,
    cg: 0.25,
    base: 2.86,
    track: 1.76,
    length: 4.7,
    width: 2.0,
    height: 1.74,
    front: 0.57,
    engine: 'front',
  },
]
type Engine = Part & {
  mass: number
  torque: number // peak, Nm
  redline: number
  idle: number
  cyl: number // firing pulses per turn, drives the sound
  cg: number
  curve: number[] // torque from 0 to redline in ten steps
  electric?: boolean
}
export const engines: Engine[] = [
  {
    name: 'Pocket four',
    note: 'Light and rev happy',
    mass: 90,
    torque: 330,
    redline: 8400,
    idle: 950,
    cyl: 2,
    cg: 0,
    curve: [0.5, 0.62, 0.72, 0.82, 0.9, 0.96, 1, 1, 0.96, 0.88, 0.74],
  },
  {
    name: 'Turbo four',
    note: 'Sleepy, then a big kick',
    mass: 115,
    torque: 455,
    redline: 7400,
    idle: 900,
    cyl: 2,
    cg: 0,
    curve: [0.38, 0.44, 0.52, 0.68, 0.92, 1, 1, 0.97, 0.88, 0.76, 0.6],
  },
  {
    name: 'Flat six',
    note: 'Low weight and even pull',
    mass: 140,
    torque: 420,
    redline: 8300,
    idle: 850,
    cyl: 3,
    cg: -0.025,
    curve: [0.56, 0.66, 0.76, 0.86, 0.94, 0.99, 1, 0.98, 0.93, 0.85, 0.72],
  },
  {
    name: 'Big V8',
    note: 'Massive torque from the bottom',
    mass: 210,
    torque: 790,
    redline: 6600,
    idle: 720,
    cyl: 4,
    cg: 0.02,
    curve: [0.7, 0.84, 0.94, 1, 1, 0.99, 0.96, 0.91, 0.84, 0.74, 0.58],
  },
  {
    name: 'Screamer V10',
    note: 'All its power is near the top',
    mass: 165,
    torque: 425,
    redline: 10800,
    idle: 1100,
    cyl: 5,
    cg: 0,
    curve: [0.4, 0.5, 0.6, 0.7, 0.8, 0.88, 0.95, 0.99, 1, 0.97, 0.88],
  },
  {
    name: 'Twin electric',
    note: 'Instant launch, fades at speed',
    mass: 270,
    torque: 560,
    redline: 14000,
    idle: 0,
    cyl: 1,
    cg: -0.045,
    curve: [1, 1, 1, 0.97, 0.86, 0.74, 0.65, 0.57, 0.5, 0.45, 0.4],
    electric: true,
  },
]
type Gearbox = Part & { gears: number; shift: number; loss: number; mass: number; cvt?: boolean }
export const gearboxes: Gearbox[] = [
  { name: 'Four speed', note: 'Tough, with long slow shifts', gears: 4, shift: 0.3, loss: 0.05, mass: 40 },
  { name: 'Five speed', note: 'Simple and light', gears: 5, shift: 0.2, loss: 0.06, mass: 46 },
  { name: 'Six sequential', note: 'Quick bangs between ratios', gears: 6, shift: 0.09, loss: 0.08, mass: 58 },
  { name: 'Eight paddle', note: 'Always in the power band', gears: 8, shift: 0.05, loss: 0.1, mass: 78 },
  {
    name: 'Stepless belt',
    note: 'Holds peak power, wastes some',
    gears: 1,
    shift: 0,
    loss: 0.17,
    mass: 50,
    cvt: true,
  },
]
type Tyre = Part & {
  grip: [number, number, number, number] // asphalt, dirt, ice, grass
  peak: number // slip angle of maximum grip, radians
  slide: number // grip kept in a full slide
  roll: number // rolling resistance
  mass: number
  width: number
  rear: number // rear grip factor
}
export const tyres: Tyre[] = [
  {
    name: 'Eco',
    note: 'Slim and slippery through air',
    grip: [1.13, 0.74, 0.3, 0.62],
    peak: 0.13,
    slide: 0.84,
    roll: 0.008,
    mass: 0,
    width: 0.2,
    rear: 1,
  },
  {
    name: 'Street',
    note: 'Predictable in any weather',
    grip: [1.28, 0.84, 0.36, 0.7],
    peak: 0.14,
    slide: 0.86,
    roll: 0.012,
    mass: 8,
    width: 0.25,
    rear: 1,
  },
  {
    name: 'Slick',
    note: 'Huge asphalt grip, hates dirt',
    grip: [1.47, 0.62, 0.2, 0.5],
    peak: 0.115,
    slide: 0.78,
    roll: 0.015,
    mass: 14,
    width: 0.33,
    rear: 1.02,
  },
  {
    name: 'Rally',
    note: 'Digs into dirt and grass',
    grip: [1.2, 1.16, 0.46, 1.02],
    peak: 0.19,
    slide: 0.92,
    roll: 0.02,
    mass: 18,
    width: 0.28,
    rear: 1,
  },
  {
    name: 'Studded',
    note: 'Metal teeth for ice',
    grip: [1.08, 0.98, 0.98, 0.86],
    peak: 0.16,
    slide: 0.88,
    roll: 0.022,
    mass: 20,
    width: 0.27,
    rear: 1,
  },
  {
    name: 'Drift ring',
    note: 'Loose tail that stays loose',
    grip: [1.3, 0.86, 0.34, 0.72],
    peak: 0.17,
    slide: 0.95,
    roll: 0.013,
    mass: 10,
    width: 0.27,
    rear: 0.9,
  },
]
type Spring = Part & { rate: number; travel: number; damp: number; ride: number; roll: number; mass: number }
export const springs: Spring[] = [
  {
    name: 'Comfort',
    note: 'Soft and floaty',
    rate: 1.55,
    travel: 0.24,
    damp: 0.44,
    ride: 0.02,
    roll: 0.5,
    mass: 0,
  },
  { name: 'Sport', note: 'Firm all-rounder', rate: 2, travel: 0.19, damp: 0.56, ride: 0, roll: 0.9, mass: 4 },
  {
    name: 'Race',
    note: 'Low and sharp, dislikes bumps',
    rate: 2.6,
    travel: 0.13,
    damp: 0.66,
    ride: -0.05,
    roll: 1.3,
    mass: 6,
  },
  {
    name: 'Rally',
    note: 'Long travel for hard landings',
    rate: 1.75,
    travel: 0.34,
    damp: 0.62,
    ride: 0.08,
    roll: 0.75,
    mass: 16,
  },
  {
    name: 'Stilts',
    note: 'Absurdly tall, still fun',
    rate: 1.6,
    travel: 0.42,
    damp: 0.6,
    ride: 0.24,
    roll: 1.1,
    mass: 34,
  },
]
type Aero = Part & { front: number; rear: number; drag: number; mass: number }
export const aeros: Aero[] = [
  { name: 'Clean', note: 'No drag, no help', front: 0.08, rear: 0.06, drag: 0, mass: 0 },
  { name: 'Lip kit', note: 'A little bite at the nose', front: 0.42, rear: 0.26, drag: 0.035, mass: 5 },
  { name: 'Ducktail', note: 'Calms the rear at speed', front: 0.28, rear: 0.5, drag: 0.05, mass: 6 },
  { name: 'GT wing', note: 'Strong grip in fast corners', front: 0.72, rear: 1.02, drag: 0.13, mass: 16 },
  {
    name: 'Double decker',
    note: 'Maximum downforce, big drag',
    front: 1.05,
    rear: 1.5,
    drag: 0.24,
    mass: 26,
  },
  {
    name: 'Vacuum fan',
    note: 'Sucks the car down at any speed',
    front: 0.5,
    rear: 0.62,
    drag: 0.09,
    mass: 48,
  },
]
type Brake = Part & { force: number; mass: number }
export const brakes: Brake[] = [
  { name: 'Drums', note: 'Light and lazy', force: 0.92, mass: 0 },
  { name: 'Vented discs', note: 'Good everyday bite', force: 1.18, mass: 8 },
  { name: 'Race calipers', note: 'Late braking weapon', force: 1.45, mass: 14 },
  { name: 'Carbon', note: 'Strong and feather light', force: 1.6, mass: 2 },
]
export const slots = [
  { key: 'body', label: 'Body', list: bodies as Part[] },
  { key: 'engine', label: 'Engine', list: engines as Part[] },
  { key: 'gearbox', label: 'Gearbox', list: gearboxes as Part[] },
  { key: 'tyre', label: 'Tyres', list: tyres as Part[] },
  { key: 'spring', label: 'Suspension', list: springs as Part[] },
  { key: 'aero', label: 'Aero', list: aeros as Part[] },
  { key: 'brake', label: 'Brakes', list: brakes as Part[] },
] as const
export type Slot = (typeof slots)[number]['key']

export const dials = [
  {
    key: 'gear',
    label: 'Gearing',
    low: 'Quick launch',
    high: 'Top speed',
    note: 'Short gears jump off the line. Long gears keep pulling on straights.',
  },
  {
    key: 'wing',
    label: 'Downforce',
    low: 'Slippery',
    high: 'Planted',
    note: 'More grip in fast corners, less speed on straights.',
  },
  {
    key: 'drive',
    label: 'Driven wheels',
    low: 'Front',
    high: 'Rear',
    note: 'Front pulls you straight. Rear pushes you sideways. The middle drives all four.',
  },
  {
    key: 'balance',
    label: 'Weight',
    low: 'Nose',
    high: 'Tail',
    note: 'Nose weight turns in safely. Tail weight launches hard and swings.',
  },
  {
    key: 'stiff',
    label: 'Stiffness',
    low: 'Soft',
    high: 'Stiff',
    note: 'Soft absorbs bumps and rolls more. Stiff reacts faster.',
  },
  {
    key: 'ride',
    label: 'Ride height',
    low: 'Low',
    high: 'High',
    note: 'Low corners flat. High clears bumps and landings.',
  },
  {
    key: 'brakes',
    label: 'Brake bias',
    low: 'Rear',
    high: 'Front',
    note: 'Rear bias helps the car rotate while braking. Front bias is stable.',
  },
  {
    key: 'steer',
    label: 'Steering',
    low: 'Calm',
    high: 'Sharp',
    note: 'How quickly the wheels follow your hands.',
  },
  {
    key: 'help',
    label: 'Traction help',
    low: 'Raw',
    high: 'Safe',
    note: 'Tames wheelspin and spins. Raw is faster in good hands.',
  },
] as const
export type Dial = (typeof dials)[number]['key']

export const paints = [
  0xf0452c, 0xff8a1f, 0xffc52e, 0x7ccf3b, 0x18a878, 0x19b5c9, 0x2b74e8, 0x5b4be0, 0xa34fd6, 0xf25f9c,
  0xf6efe0, 0x9aa7b5, 0x3c4656, 0x1b1f2a, 0x7c4a2d, 0xc9a86a,
]
export const finishes = ['Gloss', 'Metallic', 'Matte', 'Candy'] as const
export const decals = [
  'Plain',
  'Twin stripes',
  'Side blade',
  'Flames',
  'Checker',
  'Race number',
  'Splatter',
  'Zebra',
  'Stars',
  'Two tone',
] as const
export const rims = ['Five spoke', 'Mesh', 'Turbofan', 'Steelie', 'Split six', 'Flower'] as const
export const horns = ['Classic', 'Clown', 'Truck', 'Duck', 'Fanfare', 'Goat'] as const
export const toppers = [
  'None',
  'Rubber duck',
  'Pizza',
  'Crown',
  'Traffic cone',
  'Propeller',
  'Cactus',
  'Teacup',
  'Viking',
  'Shark fin',
] as const
export const looks = [
  { key: 'paint', size: paints.length },
  { key: 'second', size: paints.length },
  { key: 'finish', size: finishes.length },
  { key: 'decal', size: decals.length },
  { key: 'rim', size: rims.length },
  { key: 'metal', size: paints.length },
  { key: 'horn', size: horns.length },
  { key: 'topper', size: toppers.length },
  { key: 'number', size: 100 },
] as const
export type Look = (typeof looks)[number]['key']

export type Car = { name: string } & Record<Slot, number> & Record<Dial, number> & Record<Look, number>
const stock: Car = {
  name: 'Comet',
  body: 1,
  engine: 2,
  gearbox: 2,
  tyre: 1,
  spring: 1,
  aero: 2,
  brake: 1,
  gear: 50,
  wing: 50,
  drive: 65,
  balance: 50,
  stiff: 50,
  ride: 50,
  brakes: 60,
  steer: 50,
  help: 70,
  paint: 0,
  second: 10,
  finish: 0,
  decal: 1,
  rim: 0,
  metal: 11,
  horn: 0,
  topper: 0,
  number: 7,
}
type Preset = { name: string; note: string; car: Car }
const preset = (name: string, note: string, car: Partial<Car>): Preset => ({
  name,
  note,
  car: { ...stock, ...car, name },
})
export const presets: Preset[] = [
  preset('All-rounder', 'Easy to drive on every track', {}),
  preset('Corner hugger', 'Slicks and a big wing', {
    body: 3,
    engine: 2,
    gearbox: 3,
    tyre: 2,
    spring: 2,
    aero: 3,
    brake: 2,
    gear: 42,
    wing: 62,
    drive: 70,
    paint: 6,
    second: 2,
    decal: 2,
    rim: 1,
    metal: 2,
    finish: 1,
    number: 21,
  }),
  preset('Straight-line hero', 'Big V8 and long legs', {
    body: 2,
    engine: 3,
    gearbox: 2,
    tyre: 1,
    spring: 1,
    aero: 1,
    brake: 2,
    gear: 78,
    wing: 30,
    drive: 68,
    balance: 60,
    paint: 13,
    second: 1,
    decal: 3,
    rim: 4,
    metal: 11,
    number: 8,
    help: 78,
  }),
  preset('Mud monkey', 'Buggy for dirt, jumps and shortcuts', {
    body: 4,
    engine: 1,
    gearbox: 2,
    tyre: 3,
    spring: 3,
    aero: 1,
    brake: 1,
    gear: 40,
    drive: 55,
    paint: 2,
    second: 13,
    decal: 6,
    rim: 3,
    metal: 0,
    ride: 60,
    number: 44,
    topper: 4,
  }),
  preset('Sideways club', 'Drift all day', {
    body: 1,
    engine: 1,
    gearbox: 1,
    tyre: 5,
    spring: 1,
    aero: 2,
    brake: 1,
    gear: 38,
    drive: 100,
    balance: 55,
    steer: 72,
    help: 45,
    paint: 8,
    second: 9,
    decal: 9,
    rim: 5,
    metal: 10,
    number: 86,
    finish: 3,
  }),
  preset('Quiet lightning', 'Electric launch, all wheels', {
    body: 0,
    engine: 5,
    gearbox: 1,
    tyre: 1,
    spring: 1,
    aero: 2,
    brake: 3,
    gear: 55,
    drive: 50,
    paint: 5,
    second: 10,
    decal: 4,
    rim: 2,
    metal: 10,
    number: 3,
    topper: 5,
  }),
]
export const newCar = (n = 0): Car => ({ ...presets[n % presets.length].car })
// Accepts anything. Unknown or damaged fields fall back to the stock car.
export function cleanCar(raw: unknown): Car {
  const d = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>,
    car = { ...stock }
  const int = (v: unknown, max: number, or: number) =>
    typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= max ? v : or
  for (const s of slots) car[s.key] = int(d[s.key], s.list.length - 1, car[s.key])
  for (const s of dials) car[s.key] = int(d[s.key], 100, car[s.key])
  for (const s of looks) car[s.key] = int(d[s.key], s.size - 1, car[s.key])
  if (typeof d.name === 'string')
    car.name =
      d.name
        .replace(/[\p{Cc}\p{Cf}]/gu, '')
        .trim()
        .slice(0, 20) || stock.name
  return car
}

// Coast Rush reads seven part indices from 0 to 2: chassis, tyres, motor, transmission, gearing, suspension, front load.
const toOld = {
  body: [0, 0, 1, 2, 0, 1],
  tyre: [0, 1, 2, 1, 0, 2],
  engine: [0, 1, 1, 2, 2, 2],
  gearbox: [0, 0, 1, 1, 2],
  spring: [0, 1, 2, 0, 0],
}
const band = (v: number) => (v < 38 ? 0 : v > 62 ? 2 : 1)
export function toParts(c: Car) {
  return [
    toOld.body[c.body],
    toOld.tyre[c.tyre],
    toOld.engine[c.engine],
    toOld.gearbox[c.gearbox],
    band(c.gear),
    toOld.spring[c.spring],
    2 - band(c.balance),
  ]
}
export function fromParts(p: number[]): Car {
  const at = (i: number) => (Number.isInteger(p[i]) ? clamp(p[i], 0, 2) : i === 1 || i > 3 ? 1 : 0)
  return {
    ...stock,
    name: ['Coupe', 'Sport', 'Prototype'][at(0)],
    body: [1, 2, 3][at(0)],
    tyre: [0, 1, 2][at(1)],
    engine: [0, 2, 4][at(2)],
    gearbox: [1, 2, 4][at(3)],
    gear: [20, 50, 80][at(4)],
    spring: [0, 1, 2][at(5)],
    balance: [80, 50, 20][at(6)],
    paint: [0, 2, 5][at(0)],
  }
}

export type Spec = {
  mass: number
  ix: number
  iy: number
  iz: number
  cg: number
  front: number // distance from the centre of mass to the front axle
  rear: number
  half: number // half track
  radius: number
  rest: number // spring length without load
  k: number[] // front, rear
  c: number[]
  bar: number[] // anti-roll
  travel: number
  grip: [number, number, number, number]
  back: number // rear grip factor
  peak: number
  slide: number
  roll: number
  drag: number
  down: [number, number]
  fan: number
  torque: number
  curve: number[]
  redline: number
  idle: number
  cyl: number
  electric: boolean
  gears: number[] // overall ratio per gear
  cvt: boolean
  shift: number
  split: number // share of torque on the rear axle
  brake: number
  bias: number
  steer: number // steering rate
  help: number
  hx: number
  hy: number
  hz: number // half size of the shell
}
export function specOf(car: Car): Spec {
  const b = bodies[car.body],
    e = engines[car.engine],
    g = gearboxes[car.gearbox],
    t = tyres[car.tyre],
    s = springs[car.spring],
    a = aeros[car.aero],
    k = brakes[car.brake]
  const mass = b.mass + e.mass + g.mass + t.mass + s.mass + a.mass + k.mass + 150
  const place = b.engine === 'front' ? 0.09 : b.engine === 'mid' ? -0.07 : -0.13
  const share = clamp(b.front + (place * (e.mass - 130)) / 260 + (50 - car.balance) * 0.0013, 0.34, 0.66)
  const radius = 0.36 + s.ride * 0.18,
    stiff = 1 + (car.stiff - 50) * 0.008,
    ride = s.ride + (car.ride - 50) * 0.0016
  const hz = 1.35 * s.rate * stiff ** 0.5
  const spring = (share: number) => mass * share * 0.5 * (2 * Math.PI * hz * 0.72) ** 2
  const kf = spring(share),
    kr = spring(1 - share)
  const travel = clamp(s.travel + (car.ride - 50) * 0.0008, 0.09, 0.5)
  const grip = t.grip.map((v) => v) as Spec['grip']
  // Gear ratios follow the chosen top speed so every engine gets a usable first and last gear.
  const top = 47 + car.gear * 0.27 + (car.engine === 4 ? 2 : 0),
    first = 14 + car.gear * 0.05 - g.gears * 0.35
  const turn = (e.redline * Math.PI) / 30
  const gears = Array.from({ length: g.gears }, (_, i) => {
    const f = g.gears > 1 ? i / (g.gears - 1) : 1
    return (turn * radius) / (first * (top / first) ** (f ** 0.86))
  })
  const wing = 0.45 + car.wing * 0.011
  const l = b.length * 0.5,
    w = b.width * 0.5,
    h = b.height
  return {
    mass,
    ix: ((mass * (h * h + b.length ** 2)) / 12) * 1.12,
    iy: ((mass * (b.width ** 2 + b.length ** 2)) / 12) * 1.02,
    iz: ((mass * (h * h + b.width ** 2)) / 12) * 1.5,
    cg: b.cg + e.cg + ride * 0.7 + 0.32,
    front: b.base * (1 - share),
    rear: b.base * share,
    half: b.track / 2,
    radius,
    rest: 0.3 + ride + travel * 0.5,
    k: [kf, kr],
    c: [
      2 * s.damp * Math.sqrt(kf * mass * share * 0.5),
      2 * s.damp * Math.sqrt(kr * mass * (1 - share) * 0.5),
    ],
    bar: [kf * s.roll * 0.42, kr * s.roll * (0.3 + car.balance * 0.0012)],
    travel,
    grip,
    back: t.rear,
    peak: t.peak,
    slide: t.slide,
    roll: t.roll,
    drag: 0.5 * 1.2 * (b.drag + a.drag * wing * 1.5) * 1.62,
    down: [a.front * wing * 1.75, a.rear * wing * 1.75],
    fan: car.aero === 5 ? mass * 2.6 * wing : 0,
    torque: e.torque * (1 - g.loss),
    curve: e.curve,
    redline: e.redline,
    idle: e.idle,
    cyl: e.cyl,
    electric: !!e.electric,
    gears,
    cvt: !!g.cvt,
    shift: g.shift,
    split: car.drive / 100,
    brake: k.force,
    bias: 0.4 + car.brakes * 0.004,
    steer: 0.6 + car.steer * 0.011,
    help: car.help / 100,
    hx: w,
    hy: h * 0.5,
    hz: l,
  }
}
export function torqueAt(s: Spec, rpm: number) {
  const x = clamp(rpm / s.redline, 0, 1) * 10,
    i = Math.min(9, Math.floor(x))
  return s.torque * mix(s.curve[i], s.curve[i + 1], x - i)
}
// Headline numbers from 0 to 100 for the garage bars.
export const statNames = ['Launch', 'Top speed', 'Cornering', 'Braking', 'Off-road', 'Stability'] as const
export function rate(car: Car) {
  const s = specOf(car),
    weight = s.mass * 16
  let power = 0
  for (let i = 1; i <= 20; i++)
    power = Math.max(power, (torqueAt(s, (s.redline * i) / 20) * ((s.redline * i) / 20) * Math.PI) / 30)
  const drive = clamp(1 - Math.abs(s.split - 0.55) * 0.5, 0, 1),
    traction = s.grip[0] * weight * drive
  const pull = Math.min(traction, (s.torque * s.gears[0]) / s.radius)
  const launch = clamp(((pull / s.mass) * 0.6 + (power / s.mass / 16) * 0.4 - s.shift * 6 - 5) * 7.2, 4, 100)
  const top = Math.min(
    ((s.redline * Math.PI) / 30 / s.gears.at(-1)!) * s.radius,
    Math.cbrt((power * 0.95) / (s.drag * 1.05)),
  )
  const load = (s.down[0] + s.down[1]) * 30 * 30 + s.fan
  const corner = (s.grip[0] * (weight + load)) / s.mass - s.cg * 5
  return {
    values: [
      launch,
      clamp((top - 40) * 3.2, 4, 100),
      clamp((corner - 14) * 7.2, 4, 100),
      clamp((Math.min(s.brake * 1.02, s.grip[0] * 1.06) - 0.78) * 135, 4, 100),
      clamp((s.grip[1] * 0.5 + s.grip[3] * 0.35 + s.travel * 1.1 - 0.62) * 118, 4, 100),
      clamp(
        94 -
          Math.abs(s.split - 0.42) * 40 -
          (0.52 - s.front / (s.front + s.rear)) * -60 -
          (1 - s.help) * 34 -
          s.cg * 26 +
          (s.back - 1) * 120 +
          s.down[1] * 9,
        4,
        100,
      ),
    ].map(Math.round),
    top: top * 3.6,
    power: power / 745.7,
    mass: s.mass,
    front: s.rear / (s.front + s.rear),
  }
}
