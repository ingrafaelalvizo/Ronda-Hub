import { clamp, gap } from '../common/net'
import { agility, gates, streetTraffic, type Input, type Ride } from './metro'
import { edges, target, type Course } from './course'
export const names = ['Rook', 'Vela', 'Dash', 'Mika', 'Zuri', 'Onyx', 'Pepper']
export type Mind = { at: number; lane: number; shift: number; stuck: number; skill: number; daring: number }
export const mind = (i: number): Mind => ({
  at: 0,
  lane: ((i % 3) - 1) * 1.6,
  shift: 0,
  stuck: 0,
  skill: [1, 0.94, 0.97, 0.91, 0.985, 0.925, 0.95][i % 7],
  daring: [0.9, 0.3, 0.6, 0.2, 0.8, 0.4, 0.5][i % 7],
})
// Gates joined by wide arcs, sampled every two metres with a safe speed for each point.
export const line = (() => {
  const R = 31,
    x: number[] = [],
    z: number[] = [],
    gate: number[] = [],
    n = gates.length
  for (let i = 0; i < n; i++) {
    const [a, b, c] = [gates[(i + n - 1) % n], gates[i], gates[(i + 1) % n]],
      inx = Math.sign(b[0] - a[0]),
      inz = Math.sign(b[1] - a[1]),
      outx = Math.sign(c[0] - b[0]),
      outz = Math.sign(c[1] - b[1])
    const straight = inx === outx && inz === outz,
      r = straight ? 0 : R
    const previous = gates[(i + n - 2) % n],
      before = Math.sign(a[0] - previous[0]) === inx && Math.sign(a[1] - previous[1]) === inz ? 0 : R
    const from = before,
      to = Math.hypot(b[0] - a[0], b[1] - a[1]) - r
    for (let d = from; d < to; d += 2) {
      x.push(a[0] + inx * d)
      z.push(a[1] + inz * d)
      gate.push(i)
    }
    for (let q = 0; r && q < 1; q += 2 / ((R * Math.PI) / 2)) {
      const u = (q * Math.PI) / 2
      x.push(b[0] - inx * R * (1 - Math.sin(u)) + outx * R * (1 - Math.cos(u)))
      z.push(b[1] - inz * R * (1 - Math.sin(u)) + outz * R * (1 - Math.cos(u)))
      gate.push(i)
    }
  }
  const count = x.length,
    w = (i: number) => (i + count) % count
  const yaw = x.map((_, i) => Math.atan2(x[w(i - 1)] - x[w(i + 1)], z[w(i - 1)] - z[w(i + 1)]))
  const calm = x.map((_, i) => {
    const k = Math.abs(gap(yaw[w(i + 2)], yaw[w(i - 2)])) / 8
    let v = 64
    while (v > 14 && k * v > agility(v, 1) * 0.94) v -= 0.5
    return v
  })
  for (let turns = 0; turns < 2; turns++)
    for (let i = count - 1; i >= 0; i--)
      calm[i] = Math.min(calm[i], Math.sqrt(calm[w(i + 1)] ** 2 + 2 * 18 * 2))
  return { x, z, yaw, calm, gate, count }
})()
export function find(x: number, z: number, near?: number) {
  let best = near ?? 0,
    least = Infinity
  for (let k = near === undefined ? 0 : -6; k < (near === undefined ? line.count : 30); k++) {
    const i = ((near ?? 0) + k + line.count) % line.count,
      d = (line.x[i] - x) ** 2 + (line.z[i] - z) ** 2
    if (d < least) {
      least = d
      best = i
    }
  }
  return best
}
function pace(b: Mind, j: Ride, limit: number, ahead: number, easy: boolean): Input {
  const want = limit * b.skill
  return {
    steer: 0,
    gas: j.speed < want ? 1 : j.speed > want + 2.5 ? -1 : 0.15,
    hand: false,
    nitro: easy && ahead > j.speed + 8 && j.boost > (j.turbo ? 3 : 100 - b.daring * 66),
  }
}
export function cityBot(
  b: Mind,
  j: Ride,
  cars: ReturnType<typeof streetTraffic>,
  pack: Ride[],
  dt: number,
): Input {
  b.at = find(j.x, j.z, b.at)
  const sn = Math.sin(j.yaw),
    cs = Math.cos(j.yaw)
  // Slide the line sideways to clear slower cars ahead.
  let wish = b.lane
  for (const c of [...cars, ...pack]) {
    if (c === j) continue
    const x = c.x - j.x,
      z = c.z - j.z,
      d = -x * sn - z * cs,
      side = x * cs - z * sn
    const slower = j.speed - (-c.vx * sn - c.vz * cs)
    if (d > 0 && d < 12 + slower * 1.5 && Math.abs(side) < 3.4 && slower > 0) {
      const i = b.at,
        now = (j.x - line.x[i]) * Math.cos(line.yaw[i]) - (j.z - line.z[i]) * Math.sin(line.yaw[i])
      wish = now + (side > 0 ? -4.6 : 4.6)
      if (Math.abs(wish) > 7) wish = now + (side > 0 ? 4.6 : -4.6)
      break
    }
  }
  b.shift += clamp(clamp(wish, -7, 7) - b.shift, -dt * 9, dt * 9)
  const reach = Math.round((7 + j.speed * 0.42) / 2),
    i = (b.at + reach) % line.count
  const corner = Math.abs(gap(line.yaw[(i + 14) % line.count], line.yaw[b.at])),
    lane = b.shift * (corner > 0.4 ? 0.35 : 1)
  const tx = line.x[i] + Math.cos(line.yaw[i]) * lane - j.x,
    tz = line.z[i] - Math.sin(line.yaw[i]) * lane - j.z
  const off = gap(Math.atan2(-tx, -tz), j.yaw)
  const o = pace(b, j, line.calm[(b.at + 3) % line.count], line.calm[(b.at + 24) % line.count], corner < 0.2)
  o.steer = clamp(-off * 3, -1, 1)
  o.hand = b.daring > 0.5 && Math.abs(off) > 0.42 && j.speed > 24
  return o
}
export function coastBot(b: Mind, j: Ride, c: Course, pack: Ride[], dt: number): Input {
  const s = -j.z,
    ahead = edges(c, s + 14 + j.speed * 0.5)
  let wish = clamp(b.lane + ahead.bend * -260, -5.6, 5.6)
  for (const v of pack) {
    const d = j.z - v.z
    if (v !== j && d > 0 && d < 24 && j.speed > v.speed - 1 && Math.abs(v.x - j.x) < 2.6)
      wish = v.x + (v.x > 0 ? -4.4 : 4.4)
  }
  b.shift += clamp(wish - b.shift, -dt * 7, dt * 7)
  const o = pace(b, j, target(c, s + 6), target(c, s + 70), Math.abs(ahead.bend) < 0.006)
  o.steer = clamp((Math.atan2(b.shift - j.x, 10 + j.speed * 0.45) + j.yaw) * 3, -1, 1)
  o.hand = b.daring > 0.5 && Math.abs(ahead.bend) > 0.017 && j.speed > 30 && Math.abs(o.steer) > 0.3
  return o
}
