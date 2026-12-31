export type Point = { x: number; z: number }
export type Swimmer = Point & {
  id: string
  dir: number
  shark: boolean
  skill: number
  tired: number
  raft: number
  health: number
  rescue: number
  bleed: number
  lost: boolean
  safe: boolean
  vibe: number
  working: number
  score: number
  bot: boolean
  charge: number
  stun: number
  guard: number
  dive: number
  pulse: number
  bite: number
  scan: number
  cooldownBite: number
  cooldown: number
  emerge: number
  silent: boolean
  vx: number
  vz: number
  boost: number
  fx: string
  until: number
  paint: number
  air: number // stamina, 0..1
  sprint: boolean
  loud: number // 0..1, how far the noise carries
  hid: boolean // covered by kelp
  part: number // carried crate, -1 for none
  ring: number // needle of the repair timing check, 0 when idle
  zone: number // start of its sweet spot
  wait: number
  leap: number
  slam: number
  slow: number
  sting: number
  blind: number
  marked: number
  drag: number
  nip: number
  wind: boolean // second wind used
  snack: number // fish collected as a gull
  pace: number
  ack: number
}
export type Beacon = Point & { done: number }
export type Cache = Point & { kind: 'med' | 'power'; ready: number }
export const radius = 9
export const exit = { x: 0, z: -46 }
// The wreck is a ring of planks. Divers fit through the gaps, the shark does not.
export const ship = { x: 0, z: 0, angle: 0.64, long: 10.4, wide: 4 }
const plank = (u: number, v: number) => [
  ship.x + Math.sin(ship.angle) * u + Math.cos(ship.angle) * v,
  ship.z + Math.cos(ship.angle) * u - Math.sin(ship.angle) * v,
  0.75,
]
const hull = [
  ...[-9, -7.6, -6.2, -4.8, -1.6, -0.2, 1.2, 2.6, 5.8, 7.2].flatMap((u) => {
    const v = ship.wide * Math.sqrt(1 - (u / 11.4) ** 2)
    return u === -0.2 || u === 1.2 ? [plank(u, v)] : u === -6.2 ? [plank(u, -v)] : [plank(u, v), plank(u, -v)]
  }),
  plank(-10.2, 0),
  plank(8.8, 2),
  plank(8.8, -2),
  plank(10.2, 0),
]
export const rocks = (wreck: boolean) => [
  [-43, 26, 4],
  [-28, 37, 5],
  [-22, 15, 4],
  [-47, -4, 5],
  [-41, -34, 4],
  [-17, -27, 6],
  [13, -36, 5],
  [41, -29, 4],
  [27, -16, 3],
  [47, -2, 6],
  [35, 21, 5],
  [19, 38, 4],
  [-2, 34, 3],
  [-1, -16, 3],
  [14, 4, 5],
  ...(wreck
    ? [...hull, [-23, -9, 4], [3, 18, 5], [48, 36, 4]]
    : [
        [-13, -1, 5],
        [-32, -20, 3],
        [5, 16, 4],
        [48, 34, 3],
      ]),
]
export const calls = [
  [-39, 36],
  [-33, 5],
  [19, 20],
  [32, -37],
  [-27, -35],
  [48, 11],
  [1, 28],
]
export const tunnels = [
  { x: -20, z: 28, angle: 1.81 },
  { x: 10, z: -19, angle: 2.51 },
  { x: 29, z: 0, angle: -0.19 },
  { x: -40, z: -14, angle: 2.87 },
]
export const pools = [
  { x: -11, z: 20 },
  { x: 30, z: -26 },
  { x: 0, z: -31 },
  { x: 27, z: 32 },
]
export const supplies = [
  [-30, 22],
  [-5, 7],
  [17, -9],
  [46, -20],
  [32, 42],
  [-50, -23],
  [12, 27],
  [-10, -43],
]
export const noiseRange = 18
export const mapX = 58,
  mapZ = 50
export const practiceCount = 3
export const kelp = [
  [-35, 15, 3.6],
  [-52, 11, 3.4],
  [-12, 11, 3.2],
  [-10, 41, 3.6],
  [23, 8, 3.2],
  [41, 30, 3.6],
  [37, -10, 3.4],
  [22, -27, 3.2],
  [-7, -25, 3.2],
  [-34, -28, 3.4],
  [-52, -20, 3.2],
  [50, -14, 3.2],
]
export const inKelp = (p: Point) => kelp.some(([x, z, r]) => Math.hypot(p.x - x, p.z - z) < r)
export const crates = (wreck: boolean) => [
  [-20, 45],
  [52, 22],
  [25, -43],
  [-54, -13],
  wreck ? [0.6, 0.8] : [-3, 4],
  [-12, -13],
]
export const stormAt = 120
// The storm breaks in the last minute, or as soon as the lifeboat arrives.
export const bolts = (boat: number) =>
  boat && boat < stormAt ? [boat + 8, boat + 19, boat + 30] : [128, 141, 153, 165, 174]
export const gale = (t: number, boat: number) =>
  Math.min(1, Math.max(0, (t - Math.min(stormAt - 3, boat || 999)) / 12))
export const shoals = 18
// Shared paths. Both sides compute the same place from the match clock.
export const shoal = (i: number, t: number): Point => {
  const [x, z] = calls[i % calls.length],
    a = t * (0.05 + (i % 4) * 0.012) * (i % 2 ? 1 : -1) + i * 2.4,
    r = 8 + (i % 5) * 2
  return { x: x * 0.86 + Math.cos(a) * r, z: z * 0.86 + Math.sin(a) * r }
}
export const eventAt = { jelly: 40, whale: 76 }
export const jellies = 34
export const bloomTime = 40
export const jelly = (i: number, age: number): Point => ({
  x: -64 - ((i * 23.7) % 38) + age * 4.1,
  z: ((i * 61.8) % 100) - 50 + Math.sin(age * 0.5 + i) * 2.6,
})
export const whaleTime = 28
const route = [
  [32, 82],
  [30, 62],
  [28, 38],
  [25, 12],
  [20, -12],
  [27, -31],
  [29, -62],
  [31, -84],
]
export const whale = (age: number) => {
  const at = (f: number) => {
    const g = Math.min(4.999, Math.max(0, f * 5)),
      i = Math.floor(g),
      k = g - i,
      c = (n: 0 | 1) => {
        const [a, b, d, e] = [0, 1, 2, 3].map((q) => route[i + q][n])
        return (
          0.5 * (2 * b + (d - a) * k + (2 * a - 5 * b + 4 * d - e) * k * k + (3 * b - a - 3 * d + e) * k ** 3)
        )
      }
    return { x: c(0), z: c(1) }
  }
  const p = at(age / whaleTime),
    q = at(age / whaleTime + 0.01)
  return { ...p, dir: Math.atan2(q.x - p.x, q.z - p.z) }
}
