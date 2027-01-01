// One step of swimming, walking or flying. The server and the local prediction run the same code.
import { clamp } from '../common/net'
import { draftOf, kinds, lengthOf, paceOf, radiusOf, species, staminaOf, type Kind } from './data'
import { diveStep } from './dive'
import { blocksAt, edge, floor, slope } from './world'

export const Lock = { free: 0, held: 1, hidden: 2, net: 3, dead: 5 } as const
export type Body = {
  k: number // index in `kinds`
  g: number // growth
  x: number
  y: number
  z: number
  vx: number
  vy: number
  vz: number
  yaw: number
  pitch: number
  st: number // stamina in seconds
  tired: boolean
  cool: number
  dash: number // seconds left of the ability burst
  roll: number // direction of a barrel roll
  casts: number // counts ability uses, the server reacts to changes
  leaps: number // counts exits from the water
  land: boolean // feet on something
  air: boolean
  camo: boolean
  hush: boolean // silent swimming, for an ambush
  tuck: boolean
  rest: boolean
  lock: number
  slow: number // multiplier from wounds, nets and cold
  camera?: boolean // investigator's selected tool
  // An investigator's own boat: place, heading, speed, and whether they are at the wheel.
  bx?: number
  bz?: number
  byaw?: number
  bv?: number
  helm?: boolean
  held: number // bits of the previous input
}
export const bits = {
  fwd: 1,
  back: 2,
  left: 4,
  right: 8,
  run: 16,
  up: 32,
  down: 64,
  bite: 128,
  power: 256,
  use: 512,
  rest: 1024,
  pin: 2048,
  hush: 4096,
}
export type Input = { yaw: number; pitch: number; bits: number }
export const pack = (seq: number, i: Input) =>
  seq + '|' + i.yaw.toFixed(3) + '|' + i.pitch.toFixed(3) + '|' + i.bits
export function unpack(text: string): (Input & { seq: number }) | undefined {
  const v = text.split('|')
  if (v.length !== 4 || v.some((q) => q === '')) return
  const [seq, yaw, pitch, b] = v.map(Number)
  if (![seq, yaw, pitch, b].every(Number.isFinite) || !Number.isInteger(seq) || !Number.isInteger(b)) return
  if (seq < 1 || Math.abs(yaw) > 1e4 || b < 0 || b > 8191) return
  return { seq, yaw, pitch: clamp(pitch, -1.5, 1.5), bits: b }
}
export const kindOf = (b: Body): Kind => kinds[b.k]
export function body(kind: Kind, g: number, x: number, y: number, z: number, yaw = 0): Body {
  return {
    k: kinds.indexOf(kind),
    g,
    x,
    y,
    z,
    vx: 0,
    vy: 0,
    vz: 0,
    yaw,
    pitch: 0,
    st: staminaOf(kind, g),
    tired: false,
    cool: 0,
    dash: 0,
    roll: 0,
    casts: 0,
    leaps: 0,
    land: false,
    air: y > 0,
    camo: false,
    hush: false,
    tuck: false,
    rest: false,
    lock: Lock.free,
    slow: 1,
    held: 0,
  }
}
export const look = (yaw: number, pitch: number) => ({
  x: -Math.sin(yaw) * Math.cos(pitch),
  y: Math.sin(pitch),
  z: -Math.cos(yaw) * Math.cos(pitch),
})
const toward = (from: number, to: number, most: number) => {
  const d = Math.atan2(Math.sin(to - from), Math.cos(to - from))
  return from + clamp(d, -most, most)
}
// Burst of each ability: seconds and speed as a multiple of cruising.
const burst: Partial<Record<Kind, [number, number]>> = {
  fish: [0.34, 3.1],
  tang: [0.25, 3.2],
  tuna: [0.68, 2.5],
  lionfish: [0.3, 1.3],
  crab: [0.3, 2.4],
  penguin: [0.75, 3.3],
  seal: [0.5, 2.9],
  monkSeal: [0.46, 2.65],
  dolphin: [0.55, 2.5],
  shark: [0.65, 2.7],
  orca: [0.7, 2.5],
  gull: [0.8, 2.1],
  ray: [0.3, 1.5],
  whale: [0.9, 0.7],
  whaleShark: [0.9, 0.7],
  swordfish: [0.6, 3],
  bluefin: [0.7, 2.5],
  grouper: [0.34, 3.6],
  eel: [0.4, 3.5],
  jellyfish: [0.3, 1.6],
  bear: [0.5, 2.7],
  crocodile: [0.6, 3],
  pelican: [0.9, 2.2],
}
const gravity = 15
export function step(b: Body, i: Input, dt: number) {
  const k = kindOf(b),
    s = species[k],
    stamina = staminaOf(k, b.g),
    r = radiusOf(k, b.g),
    on = (bit: number) => (i.bits & bit) !== 0,
    fresh = (bit: number) => on(bit) && !(b.held & bit)
  b.cool = Math.max(0, b.cool - dt)
  b.dash = Math.max(0, b.dash - dt)
  if (b.lock !== Lock.free) {
    b.held = i.bits
    b.dash = 0
    b.tuck = b.rest = b.hush = false
    if (b.lock === Lock.net || b.lock === Lock.held) {
      b.yaw = toward(b.yaw, i.yaw, dt * 1.5)
      b.vx = b.vy = b.vz = 0
    }
    b.st = Math.min(stamina, b.st + dt * 0.3)
    return
  }
  if (k === 'human') {
    b.yaw = i.yaw
    b.pitch = i.pitch
    if (fresh(bits.pin) || fresh(bits.power)) b.camera = !b.camera
    if (fresh(bits.bite) && b.cool <= 0 && !b.helm) {
      b.casts++
      b.cool = b.camera ? 0.75 : s.cool
    }
    diveStep(
      b,
      dt,
      +on(bits.fwd) - +on(bits.back),
      +on(bits.right) - +on(bits.left),
      +on(bits.up) - +on(bits.down),
      on(bits.run),
      fresh(bits.use),
    )
    b.held = i.bits
    return
  }
  const fwd = (on(bits.fwd) ? 1 : 0) - (on(bits.back) ? 1 : 0),
    side = (on(bits.right) ? 1 : 0) - (on(bits.left) ? 1 : 0),
    lift = (on(bits.up) ? 1 : 0) - (on(bits.down) ? 1 : 0),
    moving = fwd !== 0 || side !== 0 || lift !== 0
  if (fresh(bits.rest)) b.rest = !b.rest
  if (b.rest && (moving || on(bits.bite) || fresh(bits.pin) || fresh(bits.power))) b.rest = false

  // Stamina.
  const flying = !!s.flies && b.air && !b.land
  const run = on(bits.run) && moving && !b.tired && !b.tuck && b.st > 0
  if (flying) b.st -= dt * (run ? 2.6 : 1)
  else if (run) b.st -= dt
  else b.st += dt * (b.rest ? 0.9 : moving ? 0.22 : 0.43) * (s.flies ? 9 : 1)
  b.st = clamp(b.st, 0, stamina)
  if (b.st <= 0) b.tired = true
  else if (b.tired && b.st > stamina * 0.3) b.tired = false

  // Abilities.
  if (k === 'turtle') {
    b.tuck = on(bits.power)
  } else if (fresh(bits.power) && b.cool <= 0) {
    if (s.ability === 'camo') {
      b.camo = !b.camo
      b.cool = s.cool
      b.casts++
    } else if (b.st > stamina * 0.08 || flying) {
      b.casts++
      b.cool = s.cool
      b.dash = burst[k]?.[0] ?? 0
      b.roll = side || 1
      if (!s.flies) b.st = Math.max(0, b.st - stamina * 0.08)
    }
  }
  if (run) b.camo = false
  // Silent swimming lasts until the animal sprints, strikes or uses its power.
  if (fresh(bits.hush)) b.hush = !b.hush
  if (run || on(bits.bite) || on(bits.power) || fresh(bits.pin)) b.hush = false

  // A swimmer banks toward the requested camera-relative heading. S is a U-turn.
  // Keep flight, the dolphin roll, walking and crab sidesteps independent.
  const steer = b.y < 0 && !b.land && !s.crawls && !(b.dash > 0 && k === 'dolphin'),
    cruising = fwd !== 0 || side !== 0,
    heading = steer && cruising ? i.yaw - Math.atan2(side, fwd) : i.yaw
  const nimble = s.turn * (1 + Math.max(0, 1 - b.g) * 0.7) * (b.dash > 0 ? 0.6 : 1)
  b.yaw = toward(b.yaw, heading, nimble * dt)
  const pitch = b.land && !flying ? 0 : clamp(i.pitch, -1.35, 1.35)
  b.pitch += clamp(pitch - b.pitch, -nimble * dt, nimble * dt)

  const ground = floor(b.x, b.z),
    solid = blocksAt(b.x, b.z)
  let stand = ground,
    roof = 99
  for (const q of solid) {
    const d = Math.hypot(b.x - q.x, b.z - q.z)
    if (d > q.r) continue
    if (b.y - r > q.top - 0.55) stand = Math.max(stand, q.top)
    else if (b.y < q.low) roof = Math.min(roof, q.low)
  }
  const pace = paceOf(k, b.g) * b.slow * (b.tired ? 0.72 : 1) * (b.hush ? 0.55 : 1)
  const walker = s.land !== undefined && (stand > -r * 0.8 || (s.crawls && b.y - r < stand + 0.25))
  const footing = walker && b.y - r < stand + 0.12 && b.vy <= 0.5
  const wet = b.y < 0 && !(footing && stand > -r * 0.8)
  let ax = 0,
    ay = 0,
    az = 0,
    grip = 0
  const cy = Math.cos(b.yaw),
    sy = Math.sin(b.yaw)
  if (footing || (s.crawls && wet)) {
    // Walking on sand, snow or rock. Crabs also walk under water.
    const dry = stand > -0.2
    const slide = k === 'penguin' && run
    const v =
      b.tuck || b.rest
        ? 0
        : (s.crawls ? pace * (dry ? 0.72 : 0.9) : (s.land ?? 2) * (0.65 + Math.min(1, b.g) * 0.35) * b.slow * (b.hush ? 0.55 : 1)) *
          (slide ? 2.7 : run ? 1.5 : 1)
    const n = Math.hypot(fwd, side) || 1
    ax = ((-sy * fwd + cy * side) / n) * (moving ? v : 0)
    az = ((-cy * fwd - sy * side) / n) * (moving ? v : 0)
    if (!fwd && !side) ax = az = 0
    grip = slide ? 3 : 11
    if (footing && fresh(bits.up)) {
      b.vy = s.flies ? 7 : s.crawls ? 5.5 : 4.6
      b.land = false
    }
    if (b.dash > 0 && burst[k]) {
      ax = -sy * pace * burst[k]![1]
      az = -cy * pace * burst[k]![1]
    }
    const f = 1 - Math.exp(-grip * dt)
    b.vx += (ax - b.vx) * f
    b.vz += (az - b.vz) * f
    if (s.crawls && wet && lift > 0) b.vy += (3.4 - b.vy) * Math.min(1, dt * 4)
    else b.vy -= (wet ? 6 : gravity) * dt
    if (s.crawls && wet) b.vy = Math.max(b.vy, -4.5)
  } else if (wet) {
    const d = look(b.yaw, b.pitch),
      speed = b.tuck || b.rest ? 0 : pace * (run ? s.sprint : 1) * (s.flies ? 0.35 : 1),
      thrust = cruising ? speed * (0.25 + 0.75 * Math.max(0, Math.cos(heading - b.yaw))) : 0
    ax = d.x * thrust
    ay = d.y * thrust + lift * 0.62 * speed
    az = d.z * thrust
    if (s.flies) ay += 3.4 // a bird bobs back up
    if (b.dash > 0 && burst[k]) {
      const [, m] = burst[k]!
      const roll = k === 'dolphin'
      ax = (d.x * (roll ? 0.75 : 1) + (roll ? cy * b.roll * 0.85 : 0)) * pace * m
      ay = d.y * pace * m
      az = (d.z * (roll ? 0.75 : 1) - (roll ? sy * b.roll * 0.85 : 0)) * pace * m
    }
    grip = (b.dash > 0 ? 9 : moving ? 3.4 : 1.6) / (0.75 + lengthOf(k, b.g) * 0.07)
    const f = 1 - Math.exp(-grip * dt)
    b.vx += (ax - b.vx) * f
    b.vy += (ay - b.vy) * f
    b.vz += (az - b.vz) * f
    if (steer) {
      // Let the body carve through turns without coasting tail-first.
      const along = Math.max(0, -sy * b.vx - cy * b.vz),
        drift = (cy * b.vx - sy * b.vz) * Math.exp(-7 * dt)
      b.vx = -sy * along + cy * drift
      b.vz = -cy * along - sy * drift
    }
  } else if (s.flies) {
    // Gliding trades height for speed. An empty tank means a slow fall to the water.
    const d = look(b.yaw, b.pitch),
      power = b.tired ? 0.55 : 1,
      speed = pace * (run ? s.sprint : 1) * power * (b.dash > 0 ? burst[k]![1] : 1)
    ax = (d.x * Math.max(0, fwd) + cy * side * 0.35) * speed
    ay = d.y * fwd * speed + lift * 5 * power - (b.tired ? 3.2 : fwd > 0 ? 0 : 1.1)
    az = (d.z * Math.max(0, fwd) - sy * side * 0.35) * speed
    if (b.y > 62) ay = Math.min(ay, 0)
    const f = 1 - Math.exp(-(b.dash > 0 ? 6 : 2.2) * dt)
    b.vx += (ax - b.vx) * f
    b.vy += (ay - b.vy) * f
    b.vz += (az - b.vz) * f
  } else {
    // Out of the water: a leap follows gravity.
    b.vy -= gravity * dt
    b.vx *= 1 - dt * 0.12
    b.vz *= 1 - dt * 0.12
    const f = Math.min(1, dt * 1.3)
    b.vx += (-sy * fwd * pace * 0.6 - b.vx) * f * (fwd > 0 ? 0.35 : 0)
    b.vz += (-cy * fwd * pace * 0.6 - b.vz) * f * (fwd > 0 ? 0.35 : 0)
    b.pitch +=
      (clamp(Math.atan2(b.vy, Math.hypot(b.vx, b.vz) + 0.1), -1.2, 1.2) - b.pitch) * Math.min(1, dt * 7)
  }

  const x = b.x,
    z = b.z,
    under = b.y < 0
  b.x += b.vx * dt
  b.y += b.vy * dt
  b.z += b.vz * dt
  // A surface swimmer stays under the skin of the water unless it arrives with real speed.
  const submerged =
    s.land === undefined && !s.flies && k !== 'dolphin' && k !== 'whale' && k !== 'orca' && k !== 'shark'
  if (!submerged && under && b.y > -r * 0.35 && !s.flies) {
    if (b.vy < 4.2 && floor(b.x, b.z) < -r) {
      b.y = Math.min(b.y, -r * 0.35)
      b.vy = Math.min(b.vy, 0)
    } else if (b.y >= 0) {
      b.leaps++
      // A charging shark clears the water by about half its length, not by a tower block.
      if (k === 'shark') b.vy = Math.min(b.vy, 7 + lengthOf(k, b.g) * 0.62)
      // Tonnes of momentum carry a whale until most of its body is in the air.
      if (k === 'whale' || k === 'orca') b.vy = Math.min(b.vy * 1.4, 15)
    }
  }
  // Large bodies cannot enter thin water.
  const draft = draftOf(k, b.g)
  let deep = floor(b.x, b.z)
  if (s.land === undefined && deep > -draft && (b.y < draft + 0.6 || b.y - r < deep + 0.4)) {
    const g = slope(b.x, b.z),
      l = Math.hypot(g.x, g.z) || 1
    b.x = x
    b.z = z
    const into = (b.vx * g.x + b.vz * g.z) / l
    if (into > 0) {
      b.vx -= (g.x / l) * into
      b.vz -= (g.z / l) * into
    }
    b.x += b.vx * dt - (g.x / l) * dt * 2.6
    b.z += b.vz * dt - (g.z / l) * dt * 2.6
    deep = floor(b.x, b.z)
  }
  // Ice, rocks and piers.
  let base = deep
  for (const q of blocksAt(b.x, b.z)) {
    const dx = b.x - q.x,
      dz = b.z - q.z,
      d = Math.hypot(dx, dz)
    if (d > q.r + r) continue
    if (d < q.r && b.y - r > q.top - 0.55) {
      base = Math.max(base, q.top)
      // A stranded swimmer flops back to the edge.
      if (s.land === undefined && b.y - r < q.top + 0.1) {
        b.vx = (dx / (d || 1)) * 6
        b.vz = (dz / (d || 1)) * 6
      }
    } else if (b.y + r * 0.6 < q.low || b.y < q.low) {
      if (d < q.r && b.y + r * 0.6 > q.low) {
        b.y = q.low - r * 0.6
        b.vy = Math.min(0, b.vy)
      }
    } else if (d < q.r + r * 0.7 && b.y - r < q.top - 0.1) {
      // Hop onto a low floe instead of bouncing off its rim.
      if (s.land !== undefined && q.top - (b.y - r) < 1.1 + r && b.vy > 0.6) {
        b.y = q.top + r + 0.02
        base = q.top
      } else {
        const push = q.r + r * 0.7 - d
        b.x += (dx / (d || 1)) * push
        b.z += (dz / (d || 1)) * push
        const into = (b.vx * dx + b.vz * dz) / (d || 1)
        if (into < 0) {
          b.vx -= (dx / (d || 1)) * into
          b.vz -= (dz / (d || 1)) * into
        }
      }
    }
  }
  if (roof < 99 && b.y > roof - r * 0.6 && under) {
    b.y = roof - r * 0.6
    b.vy = Math.min(0, b.vy)
  }
  b.land = false
  if (b.y - r <= base + 0.01) {
    b.y = base + r
    if (b.vy < 0) b.vy = 0
    b.land = s.land !== undefined && base > -r * 1.5
  }
  // Keep fins below the troughs even during a vertical sprint. Cetaceans and sharks can breach.
  if (submerged) {
    const surface = -0.36 - r - Math.abs(Math.sin(b.pitch)) * lengthOf(k, b.g) * 0.4
    if (b.y > surface) {
      b.y = Math.min(-0.36 - r, Math.max(deep + r, surface))
      b.vy = Math.min(0, b.vy)
    }
  }
  // Rim of the map.
  for (const a of ['x', 'z'] as const) {
    const over = Math.abs(b[a]) - edge
    if (over > 0) {
      const v = a === 'x' ? 'vx' : 'vz'
      b[a] -= Math.sign(b[a]) * Math.min(over, dt * 14)
      b[v] *= 0.9
    }
  }
  b.air = b.y > 0.02 && !b.land
  b.held = i.bits
}
