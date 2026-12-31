import type { Board } from '../engine'
import { footprint } from '../fittings'
import {
  aerial,
  armTarget,
  armTip,
  bounds,
  distance,
  laneNames,
  line,
  obstacles,
  ringSize,
  terrain,
  total,
  waypoints,
  type Point,
} from './course'
import { jumpSpeed, lift, prepare, type Rig } from './rig'

export const keys = { w: 1, s: 2, a: 4, d: 8, space: 16, up: 32, down: 64 }
export const tick = 1 / 60
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(v, b))
const approach = (a: number, b: number, k: number) => a + (b - a) * (1 - Math.exp(-tick * k))
const axis = (mask: number, pos: number, neg: number) => Number(!!(mask & pos)) - Number(!!(mask & neg))

export type Witness = Point & { tint: number; yaw: number }
export type TrialState = Point & {
  t: number
  yaw: number
  speed: number
  vy: number
  roll: number
  pitch: number
  throttle: number
  progress: number
  energy: number
  heat: number
  integrity: number
  distance: number
  paused: boolean
  result: '' | 'pass' | 'flat' | 'damage'
  message: string
  until: number
  lostAt: number
  hardLanding: boolean
  reach: number
  held: boolean
  belt: number
  lane: number
  sent: number
  pushed: number
  mask: number
}
export type TestView = { rig: Rig; state: TrialState; goal: string; peers: Witness[]; best?: number }
function start(rig: Rig): TrialState {
  return {
    x: 0,
    y: rig.kind === 'sub' ? -1 : 0,
    z: 0,
    t: 0,
    yaw: 0,
    speed: rig.kind === 'factory' ? 1 : 0,
    vy: 0,
    roll: 0,
    pitch: rig.kind === 'rover' ? 0.46 : 0,
    throttle: 0,
    progress: 0,
    energy: 100,
    heat: 22,
    integrity: 100,
    distance: 0,
    paused: false,
    result: '',
    message: '',
    until: 0,
    lostAt: 0,
    hardLanding: false,
    reach: rig.kind === 'arm' ? 4 : 0,
    held: false,
    belt: 0,
    lane: 1,
    sent: 0,
    pushed: 0,
    mask: 0,
  }
}
export function target({ kind: k }: Rig, s: TrialState) {
  if (k === 'arm') return armTarget(s.progress, s.held)
  return waypoints(k)[s.progress]
}
export function goal(r: Rig, s: TrialState) {
  if (s.result === 'pass') return 'Test passed!'
  if (s.result === 'flat') return 'Pack empty. Reduce mass or use less throttle.'
  if (s.result === 'damage') return 'Chassis failed. Cool down and avoid hard impacts.'
  const k = r.kind,
    dest = target(r, s)
  if (k === 'factory')
    return 'Route to ' + laneNames[line[s.sent % line.length]] + ' · ' + s.progress + ' / 8 sorted'
  if (k === 'arm')
    return s.held
      ? 'Drop in the ' + (s.progress % 2 ? 'orange right' : 'blue left') + ' bin'
      : 'Pick up the highlighted crate'
  if (s.hardLanding) return 'Climb 1 m and try a softer landing'
  if (k === 'rocket') return s.progress ? 'Land inside the pad below 3 m/s' : 'Hold W to climb above 30 m'
  if (s.progress === total(k) - 1)
    return k === 'sub'
      ? 'Surface at the buoy'
      : aerial(k)
        ? 'Land on the pad below 3 m/s'
        : 'Stop on the striped pad'
  if (k === 'suit') return s.progress % 2 ? 'Hold W to push the cargo clear' : 'Jump the orange hurdle'
  const n = s.progress + 1 + ' / ' + (total(k) - 1)
  if (k === 'robot') return 'Collect cell ' + n
  if (k === 'rover') return 'Scan beacon ' + n
  if (k === 'car') return 'Drive through gate ' + n
  if (k === 'sub') return 'Sample ' + n + ' · dive to ' + -dest.y + ' m'
  return 'Ring ' + n + ' · fly at ' + dest.y + ' m'
}

// Fixed-step authoritative simulation. Input is a held-key bitset plus a
// rising-edge latch so a tap between two server ticks still works.
export class Trial {
  static launch(board: Board, id: number) {
    const r = prepare(board, id)
    return typeof r === 'string' ? r : new Trial(r)
  }
  state: TrialState
  private held = 0
  private taps = 0
  private age = 0
  private turnRate = 0
  private lastDamage = -1
  rig: Rig
  constructor(readonly initial: Rig) {
    this.rig = initial
    this.state = start(initial)
  }
  input(mask: number) {
    if (!Number.isInteger(mask) || mask < 0 || mask > 127 || this.state.paused || this.state.result) return
    this.age = 0
    this.taps |= mask & ~this.held
    this.held = mask
  }
  pause() {
    this.held = this.taps = 0
    this.state.mask = 0
    this.state.paused = !this.state.paused
  }
  private flash(message: string, seconds = 1.45) {
    this.state.message = message
    this.state.until = this.state.t + seconds
  }
  private hit(impact: number) {
    const s = this.state,
      r = this.rig
    if (impact < 1.8 || s.t - this.lastDamage < 0.5) return
    this.lastDamage = s.t
    const loss = Math.min(58, ((impact - 1.5) ** 1.45 * 1.7 * Math.sqrt(r.mass / r.body.value)) / r.armor)
    s.integrity = Math.max(0, s.integrity - loss)
    if (loss > 12 && r.detachable !== undefined && !s.lostAt) {
      s.lostAt = s.t
      const m = r.modules.find((n) => n.part.id === r.detachable)!
      const mass = r.mass - m.kg
      const recenter = (offset: number, position: number) => (offset * r.mass - 0.34 * position * m.kg) / mass
      this.rig = {
        ...r,
        mass,
        cx: recenter(r.cx, m.x),
        cz: recenter(r.cz, m.z),
        cy: recenter(r.cy, m.y + footprint(m.part.kind)[2] / 2),
        cooling: m.part.kind === 'cooler' ? 0 : r.cooling,
        armor: m.part.kind === 'beam' ? Math.max(1, r.armor - 0.12) : r.armor,
      }
      this.flash('Part detached · drive derated', 2.3)
    } else this.flash('Impact −' + Math.ceil(loss) + '% hull')
  }
  private advance() {
    const s = this.state
    if (++s.progress === total(this.rig.kind)) s.result = 'pass'
    else this.flash(this.rig.kind === 'rocket' ? 'Altitude reached' : 'Checkpoint +1')
  }
  // Drive torque is limited both by motor output and contact friction.
  // Payload position shifts axle loading in turns and under acceleration.
  private drive(push: number, turn: number, brake: boolean, jump: boolean, power: number) {
    const s = this.state,
      r = this.rig,
      k = r.kind
    const flying = aerial(k),
      rover = k === 'rover',
      sub = k === 'sub',
      suit = k === 'suit',
      car = k === 'car'
    const floor = terrain(k, s.x, s.z)
    const headingX = Math.sin(s.yaw),
      headingZ = Math.cos(s.yaw)
    const grade =
      (terrain(k, s.x + headingX, s.z + headingZ) - terrain(k, s.x - headingX, s.z - headingZ)) / 2
    const bank = (terrain(k, s.x + headingZ, s.z - headingX) - terrain(k, s.x - headingZ, s.z + headingX)) / 2
    const v = Math.abs(s.speed)
    const weightTransfer = Math.abs(r.cx) + Math.abs(s.roll * r.cy)
    const grip = clamp(1 - weightTransfer * 0.28, 0.45, 1) * (rover ? 0.81 : 1)
    const ratio = clamp(power / r.power, 0.12, 1)
    const drag = sub
      ? 5
      : k === 'drone'
        ? 1
        : k === 'robot'
          ? 1.6
          : suit
            ? 13
            : rover
              ? 1.1
              : k === 'flyer'
                ? 4
                : 0.45
    const usable = k === 'flyer' ? power * 0.36 : power
    const wheel = 0.29,
      torque = usable / Math.max(6, v / wheel)
    let force = clamp((torque / wheel) * push, -6 * r.mass * grip, 9.5 * r.mass * grip)
    if (!flying && s.y - floor > 0.28) force *= suit ? 0.52 : 0
    const previous = s.speed
    const rolling = rover ? 0.48 : flying ? 0.08 : suit ? 1.7 : 0.21
    const acceleration = force / r.mass - 9.81 * grade
    const loss = tick * (rolling + (drag * v * v) / r.mass + (brake ? 11 : !push && !car ? 2.1 : 0))
    const next = s.speed + acceleration * tick
    s.speed = Math.sign(next) * Math.max(0, Math.abs(next) - loss)
    const steering = car ? 0.32 + Math.min(v * 0.32, 1.5) : rover ? 1.55 : flying ? 1.45 : 2.45
    const lean = turn * steering * grip * clamp(1.5 - v * 0.062, 0.55, 1)
    this.turnRate = approach(this.turnRate, lean, car ? 6 : 10)
    s.yaw += this.turnRate * tick
    s.pitch = approach(s.pitch, grade - (0.016 * (s.speed - previous)) / tick, 6)
    s.roll = approach(
      s.roll,
      clamp(-bank - r.cz * 0.25 - this.turnRate * s.speed * r.cy * 0.045, -0.52, 0.52),
      7,
    )
    const oldX = s.x,
      oldZ = s.z
    s.x += Math.sin(s.yaw) * s.speed * tick
    s.z += Math.cos(s.yaw) * s.speed * tick
    const ground = terrain(k, s.x, s.z)
    const climb = axis(s.mask, keys.up, keys.down)
    let liftCost = 0
    if (flying) {
      // Hover/ballast trim counters gravity when the controls are released.
      // A heavy sub tends to sink, a light one rises towards the surface.
      const buoyancy = (9.81 * (160 - r.mass)) / r.mass
      const maxThrust = sub ? power / (r.mass * 1.8) : (lift(r) * ratio) / r.mass
      const up = sub ? maxThrust : Math.max(0, maxThrust - 9.81)
      const ay = clamp(climb * 8 - s.vy * 2, -(sub ? maxThrust : 9.81), up) + (sub ? buoyancy : 0)
      s.vy += ay * tick
      s.pitch += clamp(s.vy * 0.026, -0.14, 0.14) * tick * 6
      liftCost = sub ? 0.12 + Math.abs(climb) * 0.42 : (0.44 + climb * 0.23) * (s.y > 0 || climb > 0 ? 1 : 0)
    } else if (rover) {
      // Damped suspension follows the same terrain mesh used by the driver.
      s.vy += clamp(120 * (ground - s.y) - 14 * s.vy, -16, 16) * tick
    } else {
      if (suit && jump && s.y <= ground + 0.02) s.vy = jumpSpeed(r) * Math.sqrt(ratio)
      s.vy -= tick * 9.81
    }
    s.y += s.vy * tick
    if (sub && s.y > 0) {
      s.y = 0
      s.vy = 0
    }
    if (flying && !sub && s.y > 36) {
      s.y = 36
      s.vy = 0
    }
    if (s.y >= 1) s.hardLanding = false
    if (s.y <= ground - (rover ? 0.14 : 0)) {
      if (flying && !sub && s.vy <= -3 && s.progress === total(k) - 1) s.hardLanding = true
      if (flying || rover) this.hit(-s.vy - 1.25)
      s.vy = 0
      s.y = ground - (rover ? 0.14 : 0)
    }
    const { half, start, end } = bounds(k)
    let blocked = Math.abs(s.x) > half - r.radius || s.z < start + r.radius || s.z > end - r.radius
    let pushing = false
    for (const wall of obstacles[k] ?? []) {
      if (wall.type === 'cargo' && s.pushed >= wall.z) continue
      const dx = Math.max(0, Math.abs(s.x - wall.x) - wall.w / 2)
      const dz = Math.max(0, Math.abs(s.z - wall.z) - wall.d / 2)
      if (dx * dx + dz * dz >= r.radius ** 2 || (s.y >= ground + wall.h && wall.type !== 'cargo')) continue
      if (wall.type === 'cargo' && push > 0) {
        pushing = true
        s.reach += ((tick * power) / r.mass) * 0.036
        if (s.reach > 1) {
          s.pushed = wall.z
          s.reach = 0
          this.flash('Cargo cleared')
          continue
        }
        this.flash('Pushing ' + Math.floor(s.reach * 100) + '%', 0.15)
      }
      blocked = true
    }
    if (blocked) {
      s.x = oldX
      s.z = oldZ
      if (!pushing) this.hit(v)
      s.speed = pushing ? 0 : -0.23 * s.speed
    }
    s.distance += Math.hypot(s.x - oldX, s.z - oldZ)
    const dest = target(r, s),
      last = s.progress === total(k) - 1
    if (last) {
      if (distance(dest, s) < 4) {
        const landed = flying
          ? s.y < 0.23 && Math.abs(s.vy) < 1.35 && !s.hardLanding
          : Math.abs(s.y - ground) < 0.34
        if (Math.abs(s.speed) < 1.6 && (sub ? s.y > -0.45 : landed)) this.advance()
        else if (v > 1.55) this.flash('Brake to stop', 0.3)
      }
    } else if (k === 'robot' || rover) {
      if (distance(dest, s) < (rover ? 3 : 2.2)) this.advance()
    } else if (Math.abs(s.z - dest.z) < 1.25) {
      const radial = Math.hypot(s.x - dest.x, flying ? s.y - dest.y : 0)
      if (radial < ringSize(k) - (flying ? 0.3 : 0)) this.advance()
    }
    return Math.min(1, Math.abs(push) * (flying ? 0.35 : 0.94) + liftCost + (suit && jump ? 0.3 : 0))
  }
  private hopper(push: number, turn: number, brake: boolean, power: number) {
    const r = this.rig,
      s = this.state
    const g = 9.81,
      max = (lift(r) / r.mass) * (power / r.power)
    const thrust = clamp(
      brake ? g - s.vy * 4 : push > 0 ? max : push < 0 ? 0 : g - 2.35 - s.vy * 0.75,
      0,
      max,
    )
    s.roll = approach(s.roll, brake ? 0 : turn * 0.36 + r.cz * 0.2, 6)
    s.speed += (Math.sin(s.roll) * thrust + Math.sin(s.t * 1.3) * 0.68 - (brake ? 4 : 0.7) * s.speed) * tick
    s.x += s.speed * tick
    if (Math.abs(s.x) > 11) {
      this.hit(Math.abs(s.speed))
      s.x = Math.sign(s.x) * 11
      s.speed *= -0.4
    }
    s.vy += (Math.cos(s.roll) * thrust - g - 0.028 * s.vy * Math.abs(s.vy)) * tick
    s.y += s.vy * tick
    s.distance += Math.abs(s.vy) * tick
    if (s.y >= 30 && !s.progress) this.advance()
    if (s.y > 52) {
      s.y = 52
      s.vy = 0
      this.flash('Test ceiling')
    }
    if (s.y >= 1) s.hardLanding = false
    if (s.y <= 0) {
      const safe = Math.abs(s.x) < 3 && Math.abs(s.vy) <= 3 && Math.abs(s.speed) < 2 && Math.abs(s.roll) < 0.2
      if (safe && s.progress && !s.hardLanding) this.advance()
      else if (s.progress) {
        s.hardLanding = true
        this.flash('Level over the pad · Space softens descent')
      }
      this.hit(-s.vy - 1.2)
      s.y = s.speed = s.vy = 0
    }
    return thrust / Math.max(0.1, max)
  }
  private sort(push: number, turn: number, grab: boolean, power: number) {
    const s = this.state
    const response = clamp(Math.sqrt(power / this.rig.mass / 19), 0.28, 1.25)
    s.yaw = clamp(s.yaw + turn * response * tick * (s.held ? 1.45 : 1.95), -2.2, 2.2)
    s.reach = clamp(s.reach + push * tick * 4 * response, 2, 8.8)
    if (grab) {
      const p = armTip(s.yaw, s.reach)
      if (distance(armTarget(s.progress, s.held), p) < 1.5) {
        if (s.held) this.advance()
        else this.flash('Clamped')
        s.held = !s.held
      } else this.flash(s.held ? 'Align with the matching bin' : 'Align the claw over the crate')
    }
    return Math.min(1, 0.38 * (Math.abs(turn) + Math.abs(push)) + (s.held ? 0.18 : 0))
  }
  private conveyor(push: number, brake: boolean, power: number) {
    const s = this.state
    s.lane = clamp(s.lane + axis(this.taps, keys.d, keys.a), 0, 2)
    s.speed = clamp(s.speed + push * tick, 0.45, 2.5)
    const drive = brake ? 0 : s.speed * clamp(Math.sqrt(power / this.rig.mass / 11), 0.25, 1.25)
    s.belt += drive * tick * 0.4
    if (s.belt >= 1) {
      if (s.lane === line[s.sent % line.length]) this.advance()
      else this.flash('Wrong lane · parcel recycled')
      s.sent++
      s.belt %= 1
    }
    return Math.min(1, drive * 0.4)
  }
  step() {
    const s = this.state,
      r = this.rig
    if (s.paused || s.result) return false
    if (++this.age > 32) this.held = 0
    s.mask = this.held | this.taps
    if (!s.t && !s.mask) return false
    s.t += tick
    const push = axis(s.mask, keys.w, keys.s),
      turn = axis(s.mask, keys.d, keys.a)
    const brake = !!(s.mask & keys.space),
      tap = !!(this.taps & keys.space)
    const derate = clamp(1 - (s.heat - 82) * 0.019, 0.35, 1) * (s.lostAt ? 0.74 : 1)
    const power = r.power * derate
    const throttle =
      r.kind === 'arm'
        ? this.sort(push, turn, tap, power)
        : r.kind === 'factory'
          ? this.conveyor(push, brake, power)
          : r.kind === 'rocket'
            ? this.hopper(push, turn, brake, power)
            : this.drive(push, turn, brake && r.kind !== 'suit', tap, power)
    s.throttle = throttle
    const used = 14 + (power * throttle) / 0.86
    s.energy = Math.max(0, s.energy - (tick * used * 100) / r.capacity)
    const heat = used / Math.max(1400, r.power)
    s.heat += tick * (heat * 3.55 - (s.heat - 22) * (0.021 + 0.09 * r.cooling + 0.001 * Math.abs(s.speed)))
    if (s.heat > 100) s.integrity = Math.max(0, s.integrity - (s.heat - 100) * tick * 0.3)
    if (!s.integrity) s.result = 'damage'
    else if (!s.energy && !s.result) s.result = 'flat'
    this.taps = 0
    return true
  }
}
