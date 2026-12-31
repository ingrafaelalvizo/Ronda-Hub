import { clamp, gap } from '../common/net'
import type { Tune } from './cars'
import { bounce, drive, settle, agility, type Input, type Ride } from './metro'
export type Driver = Ride & {
  item: import('./pickups').Power | ''
  crates: number
  id: string
  bot: string // name of a computer driver
  pos: number // race progress
  custom: boolean
  build: number[] // workshop part choices
  lap: number
  cp: number
  last: number
  best: number
  finish: number
  place: number
  car: number
  lapTime: number
  ready: boolean
  topSpeed: number
  takedowns: number
  bestChain: number
  away: boolean // finished and driven by the computer
}
// Closed coastal roads as [x, z, height]. A smooth curve through the points is resampled every two metres.
const bay = [
  [-180, 300, 4],
  [-40, 306, 4],
  [110, 300, 4],
  [230, 250, 6],
  [272, 140, 8],
  [205, 50, 11],
  [232, -56, 13],
  [312, -146, 11],
  [270, -262, 7],
  [130, -300, 4],
  [10, -240, 4],
  [-60, -146, 6],
  [-165, -172, 9],
  [-292, -232, 9],
  [-362, -120, 7],
  [-334, 20, 5],
  [-236, 76, 5],
  [-246, 172, 5],
  [-300, 256, 4],
]
const cliff = [
  [0, 330, 18],
  [120, 304, 22],
  [204, 212, 30],
  [152, 116, 38],
  [196, 16, 44],
  [300, -22, 48],
  [334, -130, 44],
  [240, -214, 38],
  [112, -188, 36],
  [36, -262, 32],
  [-72, -312, 26],
  [-186, -262, 24],
  [-194, -148, 30],
  [-292, -88, 36],
  [-344, 22, 32],
  [-272, 112, 27],
  [-168, 96, 24],
  [-124, 176, 21],
  [-206, 254, 19],
  [-126, 334, 17],
]
// Long start straight across the water, climbing chicane then a sweeping outer bend.
const reef = [
  [-160, 260, 5],
  [20, 260, 5],
  [184, 252, 7],
  [266, 202, 11],
  [252, 106, 15],
  [159, 54, 13],
  [144, -42, 10],
  [259, -104, 17],
  [302, -205, 23],
  [212, -276, 21],
  [85, -212, 14],
  [-5, -207, 12],
  [-136, -291, 20],
  [-259, -262, 19],
  [-314, -153, 12],
  [-236, -50, 10],
  [-116, -11, 10],
  [-126, 80, 9],
  [-248, 128, 6],
  [-270, 212, 5],
]
export type Course = ReturnType<typeof survey>
function survey(list: number[][], tunnel: [number, number]) {
  const raw: number[][] = [],
    n = list.length
  for (let i = 0; i < n; i++)
    for (let k = 0; k < 60; k++) {
      const t = k / 60,
        [a, b, c, d] = [-1, 0, 1, 2].map((o) => list[(i + o + n) % n])
      raw.push(
        [0, 1, 2].map(
          (q) =>
            0.5 *
            (2 * b[q] +
              (c[q] - a[q]) * t +
              (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t * t +
              (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t ** 3),
        ),
      )
    }
  const at = [0]
  for (let i = 0; i < raw.length; i++) {
    const a = raw[i],
      b = raw[(i + 1) % raw.length]
    at.push(at[i] + Math.hypot(a[0] - b[0], a[1] - b[1]))
  }
  const length = at[raw.length],
    count = Math.round(length / 2),
    gapLength = length / count
  const x: number[] = [],
    y: number[] = [],
    z: number[] = []
  for (let i = 0, k = 0; i < count; i++) {
    const s = i * gapLength
    while (at[k + 1] < s) k++
    const f = (s - at[k]) / (at[k + 1] - at[k]),
      a = raw[k],
      b = raw[(k + 1) % raw.length]
    x.push(a[0] + (b[0] - a[0]) * f)
    z.push(a[1] + (b[1] - a[1]) * f)
    y.push(a[2] + (b[2] - a[2]) * f)
  }
  const w = (i: number) => (i + count) % count
  const yaw = x.map((_, i) => Math.atan2(x[w(i - 1)] - x[w(i + 1)], z[w(i - 1)] - z[w(i + 1)]))
  const soft = (v: number[], reach: number) =>
    v.map((_, i) => {
      let t = 0
      for (let k = -reach; k <= reach; k++) t += v[w(i + k)]
      return t / (reach * 2 + 1)
    })
  // Positive bends turn left.
  const bend = soft(
    yaw.map((v, i) => gap(yaw[w(i + 1)], v) / gapLength),
    3,
  )
  const bank = soft(bend, 8).map((v) => clamp(v * 5.5, -0.13, 0.13))
  // Tight corners open a gravel shoulder on the inside. It is shorter but slippery.
  const wide = soft(
    soft(bend, 6).map((v) => (Math.abs(v) > 0.0135 ? Math.sign(v) * 6.5 : 0)),
    7,
  )
  const calm = bend.map((k) => {
    let v = 62
    while (v > 14 && Math.abs(k) * v > agility(v, 1) * 0.96) v -= 0.5
    return v
  })
  for (let turns = 0; turns < 2; turns++)
    for (let i = count - 1; i >= 0; i--)
      calm[i] = Math.min(calm[i], Math.hypot(calm[w(i + 1)], Math.sqrt(2 * 17 * gapLength)))
  return {
    length,
    count,
    gap: gapLength,
    x,
    y: soft(y, 6),
    z,
    yaw,
    bend,
    bank,
    wide,
    calm,
    tunnel: tunnel.map((v) => v * length),
  }
}
export const paved = 8.4
export const courses = {
  reef: survey(reef, [0.58, 0.63]),
  bay: survey(bay, [0.255, 0.31]),
  cliff: survey(cliff, [0.41, 0.475]),
}
export function track(arena: unknown) {
  return arena === 'bay' ? courses.bay : arena === 'cliff' ? courses.cliff : courses.reef
}
const mix = (v: number[], i: number, f: number) => v[i] + (v[(i + 1) % v.length] - v[i]) * f
function slot(c: Course, s: number) {
  const u = (((s % c.length) + c.length) % c.length) / c.gap,
    i = Math.floor(u) % c.count
  return [i, u - Math.floor(u)] as const
}
export function place(c: Course, s: number, lane: number) {
  const [i, f] = slot(c, s),
    yaw = c.yaw[i] + gap(c.yaw[(i + 1) % c.count], c.yaw[i]) * f,
    bank = mix(c.bank, i, f)
  return {
    x: mix(c.x, i, f) + Math.cos(yaw) * lane,
    y: mix(c.y, i, f) + Math.sin(bank) * lane,
    z: mix(c.z, i, f) - Math.sin(yaw) * lane,
    yaw,
    bank,
    grade: Math.atan2(c.y[(i + 1) % c.count] - c.y[i], c.gap),
  }
}
// Road edges for the centre of a car.
export function edges(c: Course, s: number) {
  const [i, f] = slot(c, s),
    w = mix(c.wide, i, f)
  return { left: -paved + 1 - Math.max(0, w), right: paved - 1 + Math.max(0, -w), bend: mix(c.bend, i, f) }
}
export const target = (c: Course, s: number) => c.calm[slot(c, s)[0]]
// Coast cars use road coordinates: x is the lane and -z the distance driven, so one motor serves both worlds.
export function coastStep(j: Ride, input: Input, tune: Tune, dt: number, c: Course) {
  const { left, right, bend } = edges(c, -j.z)
  drive(j, input, tune, dt, Math.abs(j.x) > paved ? 0.25 : 1)
  const d = dt * j.rate,
    ds = (-j.vz * d) / Math.max(0.5, 1 + bend * j.x)
  // The steering assist follows the road up to the tyre limit. The rest pushes the car wide.
  const hold = agility(j.speed, tune.grip) * (j.slide ? 1.15 : 0.74) * d
  const drift = -(bend * ds - clamp(bend * ds, -hold, hold))
  if (drift && !j.wreck) {
    j.yaw += drift
    const cs = Math.cos(drift),
      sn = Math.sin(drift)
    ;[j.vx, j.vz] = [j.vx * cs + j.vz * sn, j.vz * cs - j.vx * sn]
  }
  settle(j, input, dt, 0)
  if (!input.steer && !j.slide && !j.wreck && Math.abs(j.yaw) > 0.05) j.yaw *= Math.exp(-d * 1.6)
  j.yaw = clamp(gap(j.yaw, 0), -2.4, 2.4)
  j.x += j.vx * d
  j.z -= ds
  if (j.x < left) return bounce(j, { x: left, z: j.z, nx: 1, nz: 0 })
  if (j.x > right) return bounce(j, { x: right, z: j.z, nx: -1, nz: 0 })
  return 0
}
export const gridSlot = (i: number) => ({ x: ((i % 4) - 1.5) * 3.7, z: 9 + Math.floor(i / 4) * 8, yaw: 0 })
export function coastCans(c: Course) {
  const list: number[][] = []
  for (let i = 0; i < 14; i++) {
    const s = ((i + 0.6) / 14) * c.length,
      e = edges(c, s)
    list.push([Math.abs(e.left) > 9 ? e.left + 1.8 : e.right > 9 ? e.right - 1.8 : i % 2 ? 5.6 : -5.6, -s])
  }
  return list
}
