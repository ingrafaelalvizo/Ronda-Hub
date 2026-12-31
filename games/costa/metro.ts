import { clamp, gap } from '../common/net'
import type { Tune } from './cars'
export const blocks = 84
export const avenues = [-252, -168, -84, 0, 84, 168, 252]
export const gates = [
  [0, -168],
  [168, -168],
  [168, -84],
  [252, -84],
  [252, 168],
  [84, 168],
  [84, 84],
  [-84, 84],
  [-84, -84],
  [-252, -84],
  [-252, 252],
  [0, 252],
]
export const boroughs = [
  'Station Square',
  'East Exchange',
  'Viaduct',
  'Glassworks',
  'Meridian Bay',
  'Market St',
  'Neon Alley',
  'Central Park',
  'Garden Gate',
  'West Wharf',
  'Marina',
  'Grand Avenue',
]
// Narrow diagonal passages that clear a gate without reaching its corner.
export const cuts = [
  { gate: 2, name: 'Glass arcade', a: [168, -134], b: [218, -84], half: 4.4, grip: 1 },
  { gate: 6, name: 'Night market', a: [84, 134], b: [34, 84], half: 4.4, grip: 1 },
  { gate: 8, name: 'Park path', a: [-84, -34], b: [-134, -84], half: 5.2, grip: 0 },
]
export const puddles = [
  [3, 40, 7],
  [-4, -80, 8],
  [90, -166, 7],
  [171, -120, 6],
  [249, 20, 8],
  [150, 171, 8],
  [20, 81, 7],
  [-81, 10, 8],
  [-170, -87, 8],
  [-249, 60, 8],
  [-120, 249, 9],
]
// Nitro canisters sit where the driving is hardest: passages, tunnel walls and inside corners.
export const cityCans = [
  [193, -109],
  [59, 109],
  [-109, -59],
  [-8, 70],
  [8, -60],
  [100, -176],
  [244, 60],
  [168, 160],
  [-20, 92],
  [-76, 0],
  [-200, -76],
  [-260, 90],
  [-244, 180],
  [-130, 260],
]
export const tunnels = [
  { x: 252, from: -46, to: 58 },
  { x: -252, from: 40, to: 176 },
]
export const ratios = [13, 22, 31, 40, 50, 64]
export const startMetro = (i: number) => ({
  x: ((i % 4) - 1.5) * 3.9,
  z: 228 + Math.floor(i / 4) * 7,
  yaw: 0,
  vx: 0,
  vz: 0,
  spin: 0,
  rpm: 960,
  gear: 1,
  manual: false,
  shift: 0,
  impact: 0,
  damage: 0,
  brake: false,
  reverse: false,
  skid: 0,
  slide: 0, // drift direction, 1 turns right
  slip: 0, // signed angle between nose and travel
  slideTime: 0,
  scrape: 0,
  level: 0, // nitro stage in use
  draft: false,
  driftScore: 0,
  closePasses: 0,
  passTimer: 0,
  wreck: 0,
  safe: 0,
  air: 0, // seconds left in the launch arc
  surge: 0, // automatic nitro seconds
  barrier: 0,
  rate: 1, // photo finish slow motion
  chain: 0,
  chainTime: 0,
  pot: 0,
  style: 0,
})
export type Ride = ReturnType<typeof startMetro> & {
  turn: number
  speed: number
  drift: number
  turbo: boolean
  boost: number
  cp: number
}
export type Input = { steer: number; gas: number; hand: boolean; nitro: boolean }
export type Hit = { x: number; z: number; nx: number; nz: number }
const half = 11.15,
  limit = 262.9
const nearest = (v: number) => clamp(Math.round(v / blocks) * blocks, -252, 252)
function along(c: (typeof cuts)[number], x: number, z: number) {
  const ux = c.b[0] - c.a[0],
    uz = c.b[1] - c.a[1]
  const f = clamp(((x - c.a[0]) * ux + (z - c.a[1]) * uz) / (ux * ux + uz * uz), 0, 1)
  const px = c.a[0] + ux * f,
    pz = c.a[1] + uz * f
  return { px, pz, d: Math.hypot(x - px, z - pz), f }
}
export const inCut = (x: number, z: number) => {
  if (Math.min(Math.abs(x - nearest(x)), Math.abs(z - nearest(z))) < 12) return
  return cuts.find((c) => along(c, x, z).d < c.half + 0.3)
}
export function openRoad(x: number, z: number) {
  const stripe = (v: number) => Math.abs(v - Math.round(v / blocks) * blocks)
  if (Math.max(Math.abs(x), Math.abs(z)) > 263) return false
  return Math.min(stripe(x), stripe(z)) < 11.2 || cuts.some((c) => along(c, x, z).d < c.half)
}
// Nearest drivable point and wall normal, or undefined on open road.
export function cityWall(x: number, z: number): Hit | undefined {
  if (openRoad(x, z)) return
  const options: [number, number][] = [
    [
      clamp(x, Math.max(-limit, nearest(x) - half), Math.min(limit, nearest(x) + half)),
      clamp(z, -limit, limit),
    ],
    [
      clamp(x, -limit, limit),
      clamp(z, Math.max(-limit, nearest(z) - half), Math.min(limit, nearest(z) + half)),
    ],
  ]
  for (const c of cuts) {
    const { px, pz, d } = along(c, x, z)
    if (d < c.half + 4) {
      const f = (c.half * 0.99) / d
      options.push([px + (x - px) * f, pz + (z - pz) * f])
    }
  }
  let best: Hit | undefined,
    least = Infinity
  for (const [u, v] of options) {
    const d = Math.hypot(u - x, v - z)
    if (d > least || d === 0) continue
    least = d
    best = { x: u, z: v, nx: (u - x) / d, nz: (v - z) / d }
  }
  return best
}
// 1 on dry asphalt. Lower values blend toward the car's `rough` grip.
export function cityGrip(x: number, z: number) {
  const cut = inCut(x, z)
  if (cut) return cut.grip
  return puddles.some(([u, v, r]) => (x - u) ** 2 + (z - v) ** 2 < r * r * 0.7) ? 0.45 : 1
}
export function restore(j: Ride) {
  const [x, z] = j.cp ? gates[(j.cp - 1) % gates.length] : [0, 228]
  const [u, v] = gates[j.cp % gates.length]
  Object.assign(j, { x, z, yaw: Math.atan2(x - u, z - v) })
  calm(j)
}
export function calm(j: Ride) {
  Object.assign(j, {
    vx: 0,
    vz: 0,
    spin: 0,
    speed: 0,
    turn: 0,
    gear: 1,
    boost: 0,
    drift: 0,
    skid: 0,
    slide: 0,
    slip: 0,
    impact: 0,
    wreck: 0,
    safe: 1.5,
    passTimer: 1,
    chain: 0,
    chainTime: 0,
    pot: 0,
  })
}
// Round off the corners of three city loops. All drivers see the same cars at each simulation time.
export function streetTraffic(t: number) {
  const cars = []
  for (let ring = 1; ring <= 3; ring++)
    for (const direction of [1, -1]) {
      const edge = ring * blocks - direction * 4.5
      const radius = 10
      const side = 2 * (edge - radius),
        quarter = side + (Math.PI * radius) / 2
      const count = 2 + ring
      const speed = 11 + ring + direction
      for (let i = 0; i < count; i++) {
        const travel = quarter * ((i * 4) / count + ring * 0.28 + direction * 0.16) + t * speed * direction
        const sector = Math.floor(travel / quarter)
        const dist = travel - sector * quarter
        const curve = Math.max(0, (dist - side) / radius)
        const u = -edge + radius + Math.min(dist, side) + radius * Math.sin(curve)
        const v = -edge + radius * (1 - Math.cos(curve))
        const a = (sector * Math.PI) / 2,
          sn = Math.sin(a),
          cs = Math.cos(a)
        const heading = a + curve + (direction === 1 ? 0 : Math.PI)
        cars.push({
          x: u * cs - v * sn,
          z: u * sn + v * cs,
          vx: Math.cos(heading) * speed,
          vz: Math.sin(heading) * speed,
          yaw: -Math.PI / 2 - heading,
          turning: curve > 0 || (direction > 0 ? side - dist : dist) < 16 ? direction : 0,
        })
      }
    }
  return cars
}
type Commuter = Pick<ReturnType<typeof streetTraffic>[number], 'x' | 'z' | 'vx' | 'vz' | 'yaw'>
// `struck` receives the index of the car that was hit.
export function encounter(
  j: Ride,
  cars: Commuter[],
  dt: number,
  struck?: (i: number, power: number) => void,
) {
  j.passTimer = Math.max(0, j.passTimer - dt)
  if (j.wreck || j.safe) return
  for (const [i, c] of cars.entries()) {
    const dx = j.x - c.x,
      dz = j.z - c.z
    if (Math.abs(dx) > 6 || Math.abs(dz) > 6) continue
    const along = Math.abs(dx * Math.sin(c.yaw) + dz * Math.cos(c.yaw))
    const across = Math.abs(dx * Math.cos(c.yaw) - dz * Math.sin(c.yaw))
    if (along < 3.6 && across < 2.18 && !j.impact) {
      const impact = Math.hypot(j.vx - c.vx, j.vz - c.vz)
      struck?.(i, impact)
      j.impact = 0.6
      j.passTimer = 1.6
      j.vx = j.vx * 0.46 + c.vx * 0.46
      j.vz = j.vz * 0.46 + c.vz * 0.46
      j.spin += (across > 0.7 ? 1 : 0.4) * Math.sign(dx * Math.cos(j.yaw) - dz * Math.sin(j.yaw) || 1)
      j.speed = Math.hypot(j.vx, j.vz)
      j.damage = clamp(j.damage + impact * 0.48, 0, 100)
      j.slide = 0
      return 'crash'
    }
    if (!j.passTimer && j.speed > 20 && along < 1 && across >= 2.3 && across < 4.5) {
      j.boost = clamp(j.boost + 14, 0, 100)
      j.passTimer = 1.4
      j.closePasses++
      return 'pass'
    }
  }
}
// Steering rate in rad/s. Limits sideways acceleration so fast corners need braking or a drift.
export const agility = (v: number, grip: number) =>
  (1.75 * Math.min(1, v / 6)) / Math.hypot(1, (1.75 * v) / (38 * grip))
export const angles = (s: number) => clamp(Math.floor(s / 33.4) + 1, 1, 3)
// One simulation tick. Runs on the server and, for the local driver, in the browser.
export function drive(j: Ride, input: Input, tune: Tune, step: number, ground: number) {
  const dt = step * j.rate
  j.impact = Math.max(0, j.impact - dt)
  j.shift = Math.max(0, j.shift - dt)
  j.air = Math.max(0, j.air - dt)
  j.barrier = Math.max(0, j.barrier - dt)
  j.surge = Math.max(0, j.surge - dt)
  j.safe = Math.max(0, j.safe - dt)
  j.scrape = Math.max(0, j.scrape - dt * 4)
  if (j.wreck) {
    j.wreck = Math.max(0, j.wreck - dt)
    j.vx *= Math.exp(-dt * 1.7)
    j.vz *= Math.exp(-dt * 1.7)
    j.yaw += j.spin * dt
    j.spin *= Math.exp(-dt * 1.2)
    j.speed = Math.hypot(j.vx, j.vz)
    j.turbo = false
    j.level = 0
    j.skid = j.speed
    return
  }
  const { hand } = input
  let sn = Math.sin(j.yaw),
    cs = Math.cos(j.yaw)
  let forward = -j.vx * sn - j.vz * cs,
    lateral = j.vx * cs - j.vz * sn
  const gas = input.gas > 0.05 ? input.gas : 0,
    stop = input.gas < -0.05 ? -input.gas : 0
  const abs = Math.abs(forward),
    fast = Math.hypot(forward, lateral)
  const grip = tune.grip * (ground + (1 - ground) * tune.rough)
  // Steering builds up on a keyboard and returns faster than it builds.
  const back = Math.abs(input.steer) < Math.abs(j.turn) || input.steer * j.turn < 0
  j.turn +=
    clamp(input.steer - j.turn, -1, 1) * (1 - Math.exp(-dt * (back ? 14 : 9 - Math.min(3, abs * 0.05))))
  // Gearbox
  if (!j.manual && !j.shift) {
    const { gear } = j
    if (forward > ratios[j.gear - 1] * 0.94 && j.gear < 6) j.gear++
    else if (j.gear > 1 && forward < ratios[j.gear - 2] * 0.72) j.gear--
    if (j.gear !== gear) j.shift = 0.14
  }
  const revs = abs / ratios[j.gear - 1]
  j.rpm = Math.floor(clamp(930 + revs * 6700 + (gas && abs < 3 ? 2600 * gas : gas * 300), 930, 8200))
  // Nitro: more full segments at ignition give a stronger stage.
  const burn = gas > 0 && forward > 1 && (j.surge > 0 || (input.nitro && j.boost > 1))
  if (burn && !j.turbo) j.level = angles(j.boost)
  if (j.surge > 0) j.level = 3
  j.turbo = burn
  if (!burn) j.level = 0
  const kick = j.level ? [0, 9, 13, 18][j.level] * tune.nitro : 0
  const top = tune.top * (1 - j.damage * 0.0011) + kick * 0.85 + (j.draft ? 4 : 0)
  const torque =
    15 *
    tune.push *
    (1 - 0.045 * (j.gear - 1)) *
    (revs > 1.05 ? 0.1 : 0.72 + 0.28 * Math.sin(Math.min(1, revs) * Math.PI))
  const pull =
    forward >= -0.2 && gas
      ? gas * torque * Math.max(0, 1 - (Math.max(0, forward) / top) ** 2.2) * (j.shift ? 0.35 : 1)
      : 0
  const over = Math.max(0, forward - top)
  let force = pull + kick + (j.draft ? 2.4 : 0) - Math.sign(forward) * (0.7 + abs * 0.028) - over * 1.6
  if (stop && forward > 0) force -= stop * 31 * Math.min(1, grip)
  else if (stop) force -= stop * 9 * Math.max(0, 1 - abs / 12)
  if (gas && forward < 0) force += 24
  if (hand && !j.slide) force -= Math.sign(forward) * 9
  if (ground < 1 && abs > 24) force -= (1 - ground) * (1 - tune.rough) * (abs - 24) * 0.5
  j.brake = stop > 0 && forward > 0.5
  j.reverse = forward < -0.6
  if (!gas && !stop && !kick && abs < 0.4) {
    forward = 0
    force = 0
  }
  const steer = j.turn,
    rate = agility(abs, grip)
  if (!j.slide && hand && fast > 13 && Math.abs(steer) > 0.22) {
    j.slide = Math.sign(steer)
    j.slideTime = 0
  }
  if (j.slide) {
    // The path turns with the steering while the nose hangs out at a held angle.
    const dir = j.slide,
      into = steer * dir,
      course = Math.atan2(-j.vx, -j.vz),
      angle = -dir * gap(j.yaw, course)
    const bend =
      -dir * agility(fast, grip) * ((hand ? 0.5 : 0.18) + (hand ? 0.72 : 0.98) * Math.max(-0.5, into))
    const want = clamp((hand ? 0.24 : 0) + 0.44 * into, -0.1, 0.72) * tune.slide
    j.spin = bend - dir * (want - angle) * 5.2
    j.yaw += j.spin * dt
    const loss = Math.max(0, angle) * fast * (0.17 / tune.slide) + (hand && !gas ? 8 : 0)
    const speed = Math.max(0, fast + dt * (force * Math.cos(angle) - loss)),
      next = course + bend * dt
    j.vx = -Math.sin(next) * speed
    j.vz = -Math.cos(next) * speed
    j.slideTime += dt
    j.slip = -dir * angle
    j.skid = Math.sin(Math.abs(angle)) * speed
    if (speed > 13 && angle > 0.16) {
      const gain = dt * speed * angle
      j.driftScore += gain * 4
      j.pot += gain * 5
      j.chainTime = Math.max(j.chainTime, 1.6)
      j.boost += dt * Math.min(17, 5 + 22 * angle)
    }
    if ((!hand && angle < 0.09 && j.slideTime > 0.2) || speed < 9 || into < -0.85) {
      // A long drift that ends cleanly slingshots out of the corner.
      if (j.slideTime > 0.9 && angle < 0.3 && speed > 13) {
        const f = 1 + Math.min(4.5, j.slideTime * 1.8) / speed
        j.vx *= f
        j.vz *= f
      }
      j.slide = 0
    }
  } else {
    const want = -steer * rate * Math.sign(forward || 1)
    j.spin += (want - j.spin) * (1 - Math.exp(-dt * 16))
    j.yaw += j.spin * dt
    forward = clamp(forward + force * dt, -12, 84)
    const kept = lateral * Math.exp(-dt * 8.5 * grip)
    // Most sideways energy turns into forward speed, so tidy corners keep momentum.
    if (forward > 1) forward = Math.sqrt(forward ** 2 + (lateral ** 2 - kept ** 2) * 0.88)
    lateral = kept
    j.skid = Math.abs(lateral) + (stop && abs > 18 ? 2 : 0)
    j.vx = -sn * forward + cs * lateral
    j.vz = -cs * forward - sn * lateral
    sn = Math.sin(j.yaw)
    cs = Math.cos(j.yaw)
    j.slip = Math.atan2(j.vx * cs - j.vz * sn, Math.max(1, abs))
  }
  j.drift += ((j.slide ? 1 : 0) - j.drift) * (1 - Math.exp(-dt * 8))
  j.boost = clamp(j.boost + dt * (j.surge ? 0 : j.turbo ? -27 : 1.4 + (j.draft ? 8 : 0)), 0, 100)
  j.speed = Math.hypot(j.vx, j.vz)
}
// Straightens the nose toward the road when the driver lets go of the wheel.
export function settle(j: Ride, input: Input, dt: number, axis: number) {
  const off = gap(axis, j.yaw)
  if (!input.steer && !j.slide && !j.wreck && j.speed > 9 && Math.abs(off) < 0.36)
    j.yaw += clamp(off * 2.6, -0.4, 0.4) * dt * j.rate
}
// Glancing contact slides along the wall. Returns the strength of a direct hit.
export function bounce(j: Ride, hit: Hit) {
  j.x = hit.x
  j.z = hit.z
  const into = -(j.vx * hit.nx + j.vz * hit.nz)
  if (into <= 0) return 0
  j.vx += hit.nx * into * 1.24
  j.vz += hit.nz * into * 1.24
  const keep = 1 - Math.min(0.3, into * 0.012 + 0.007)
  j.vx *= keep
  j.vz *= keep
  j.scrape = 1
  if (into > 1.5 && !j.wreck) {
    const course = Math.atan2(-j.vx, -j.vz),
      off = gap(course, j.yaw)
    if (Math.abs(off) < 1.2) j.yaw += off * 0.22
    j.slide = 0
  }
  j.speed = Math.hypot(j.vx, j.vz)
  if (into < 6 || j.impact) return 0
  j.impact = 0.36
  if (j.barrier) return 0
  j.damage = clamp(j.damage + into * 0.6, 0, 100)
  j.pot = j.chain = j.chainTime = 0
  return into
}
export function cityStep(j: Ride, input: Input, tune: Tune, dt: number) {
  drive(j, input, tune, dt, cityGrip(j.x, j.z))
  if (!inCut(j.x, j.z)) settle(j, input, dt, (Math.round(j.yaw / (Math.PI / 2)) * Math.PI) / 2)
  j.x += j.vx * dt * j.rate
  j.z += j.vz * dt * j.rate
  const wall = cityWall(j.x, j.z)
  return wall ? bounce(j, wall) : 0
}
export function drafting(j: Ride, pack: Ride[]) {
  const sn = Math.sin(j.yaw),
    cs = Math.cos(j.yaw)
  return pack.some((a) => {
    const x = a.x - j.x,
      z = a.z - j.z,
      d = -x * sn - z * cs
    return (
      a !== j &&
      d > 3 &&
      d < 24 &&
      Math.abs(x * cs - z * sn) < 2.7 &&
      Math.abs(gap(j.yaw, a.yaw)) < 0.4 &&
      a.speed > 16
    )
  })
}
// Two circles per car. Heavier and faster cars give more than they take. Returns the closing speed.
export function shove(a: Ride, b: Ride, ma: number, mb: number) {
  if (
    a.safe ||
    b.safe ||
    a.barrier ||
    b.barrier ||
    a.air ||
    b.air ||
    (a.x - b.x) ** 2 + (a.z - b.z) ** 2 > 30
  )
    return 0
  let deep = 0,
    nx = 0,
    nz = 0,
    side = 0
  for (const p of [-1.15, 1.15])
    for (const q of [-1.15, 1.15]) {
      const x = a.x + Math.sin(a.yaw) * p - b.x - Math.sin(b.yaw) * q,
        z = a.z + Math.cos(a.yaw) * p - b.z - Math.cos(b.yaw) * q,
        d = Math.hypot(x, z) || 0.01
      if (2.1 - d <= deep) continue
      deep = 2.1 - d
      nx = x / d
      nz = z / d
      side = q
    }
  if (!deep) return 0
  const fa = mb / (ma + mb),
    fb = 1 - fa
  a.x += nx * deep * fa
  a.z += nz * deep * fa
  b.x -= nx * deep * fb
  b.z -= nz * deep * fb
  const closing = -((a.vx - b.vx) * nx + (a.vz - b.vz) * nz)
  if (closing <= 0) return 0
  const push = closing * 1.35
  a.vx += nx * push * fa
  a.vz += nz * push * fa
  b.vx -= nx * push * fb
  b.vz -= nz * push * fb
  const twist = clamp(closing * 0.09, 0, 1.4)
  b.spin += twist * Math.sign(side * (nx * Math.cos(b.yaw) - nz * Math.sin(b.yaw))) * fb
  a.speed = Math.hypot(a.vx, a.vz)
  b.speed = Math.hypot(b.vx, b.vz)
  return closing
}
