// Walking, jumping, jetpacks, driving and the camera that follows. Runs in the player's browser; the server checks it.
import * as T from 'three'
import { clamp, gap } from '../common/net'
import { roles, vehicles, type Deck, type PlanetId, type Role, type Vehicle } from './data'
import { deckTerrain, groundTerrain, type Terrain } from './field'
import { ground, type Ground } from './ground'
import { zoneAt } from './decks'

export type Ride = {
  id: string
  kind: Vehicle
  x: number
  y: number
  z: number
  yaw: number
  v: number
  w: number
  vy: number
  lean: number
}
const v = new T.Vector3()
export class Feet {
  x = 0
  y = 0
  z = 0
  vx = 0
  vz = 0
  vy = 0
  yaw = 0
  pitch = 0
  ground = true
  crouch = false
  aim = 0
  jet = false
  speed = 0
  dir = 0 // move direction relative to yaw
  height = 1.8
  first = false
  sneak = false // crouch that stays on
  hush = 0 // seconds without sprinting, set by shooting
  ride?: Ride
  landed = 0 // impact speed of the last frame, for sound and dust
  leapt = false
  terrain: Terrain
  private g?: Ground
  private deck?: Deck
  private bob = 0
  private zoom = 3.4
  private eye = 1.6
  private since = 0
  private held = false
  constructor(place: { deck?: Deck; planet?: PlanetId }) {
    this.deck = place.deck
    this.g = place.planet ? ground(place.planet) : undefined
    this.terrain = this.deck ? deckTerrain(this.deck) : groundTerrain(this.g!)
  }
  put(x: number, y: number, z: number, yaw?: number) {
    this.x = x
    this.z = z
    this.y = this.deck ? 0 : Math.max(y, this.terrain.floor(x, z, y + 1.5))
    this.vx = this.vy = this.vz = 0
    if (yaw !== undefined) this.yaw = yaw
  }
  look(dx: number, dy: number, sense: number) {
    this.yaw -= dx * 0.0022 * sense
    this.pitch = clamp(this.pitch - dy * 0.0022 * sense, -1.45, 1.45)
  }
  shove(x: number, y: number, z: number) {
    this.vx += x
    this.vy = Math.max(this.vy, y)
    this.vz += z
    if (y > 1) this.ground = false
  }
  step(
    dt: number,
    keys: Set<string>,
    mx: number,
    mz: number,
    role: Role,
    energy: number,
    frozen: boolean,
    slow: number,
    crawl = false,
  ) {
    const spec = roles[role],
      force = role === 'seer' || role === 'dread',
      up = keys.has('Space') && !frozen && !crawl,
      run = keys.has('ShiftLeft') && mz > 0.1 && this.aim < 0.25 && !this.crouch && this.hush <= 0
    this.hush -= dt
    this.crouch = (this.sneak || keys.has('KeyC') || keys.has('ControlLeft')) && !frozen && this.ground
    const wet = this.g && this.g.water !== null && !this.g.lava && this.y < this.g.water - 0.5
    let top =
      (run ? spec.run : spec.walk) * slow * (this.crouch ? 0.5 : 1) * (1 - this.aim * 0.4) * (wet ? 0.55 : 1)
    if (frozen) top = 0
    if (crawl) top = 0.75
    const l = Math.hypot(mx, mz),
      n = l > 1 ? 1 / l : 1,
      s = Math.sin(this.yaw),
      c = Math.cos(this.yaw),
      wx = (c * mx - s * mz) * n * top,
      wz = (-s * mx - c * mz) * n * top
    this.jet = false
    if (role === 'hunter' && up && !this.ground && this.since > 0.16 && energy > 3) {
      this.jet = true
      if (this.vy < 7.6) this.vy += (7.6 - this.vy) * Math.min(1, dt * 5)
      top = Math.max(top, 11)
    }
    const air = this.jet ? 3.2 : this.ground ? 13 : force ? 4 : 2.4,
      k = 1 - Math.exp(-dt * air),
      boost = this.jet ? 11 / Math.max(0.1, spec.walk) : 1
    this.vx += (wx * boost - this.vx) * k
    this.vz += (wz * boost - this.vz) * k
    this.leapt = false
    if (up && this.ground && !this.held && !this.crouch) {
      this.vy = spec.jump * (wet ? 0.7 : 1)
      this.ground = false
      this.leapt = true
      this.since = 0
    }
    // Letting go early makes a shorter jump.
    if (force && !up && this.vy > 6) this.vy -= dt * 46
    this.held = up
    this.since += dt
    if (!this.ground && !this.jet) this.vy = Math.max(-46, this.vy - (force ? 19 : 21) * dt)
    const to = this.terrain.slide(
      { x: this.x, y: this.y, z: this.z },
      { x: this.x + this.vx * dt, z: this.z + this.vz * dt },
      0.34,
      this.crouch ? 1.2 : this.height,
    )
    // Bumping into something takes away the speed that went into it.
    if (dt > 0) {
      const ax = (to.x - this.x) / dt,
        az = (to.z - this.z) / dt
      if (Math.hypot(ax - this.vx, az - this.vz) > 0.6) {
        this.vx += (ax - this.vx) * 0.5
        this.vz += (az - this.vz) * 0.5
      }
    }
    this.x = to.x
    this.z = to.z
    this.y += this.vy * dt
    let floor = this.terrain.floor(this.x, this.z, this.y + 0.55)
    if (this.g && this.g.water !== null && !this.g.lava) floor = Math.max(floor, this.g.water - 1.3)
    if (this.deck) {
      const h = zoneAt(this.deck, this.x, this.z)?.h ?? 3
      if (this.y + this.height > h - 0.05 && this.vy > 0) {
        this.vy = 0
        this.y = Math.max(0, h - 0.05 - this.height)
      }
    }
    this.landed = 0
    const stick = this.ground && this.vy <= 0 ? 0.5 : 0
    if (this.y <= floor + stick && this.vy <= 0) {
      if (!this.ground) this.landed = -this.vy
      // Small steps are smoothed out.
      this.y =
        this.y < floor
          ? Math.min(floor, this.y + Math.max(dt * 9, (floor - this.y) * Math.min(1, dt * 22)))
          : floor
      if (floor - this.y > 1.2) this.y = floor
      this.vy = 0
      this.ground = true
    } else if (this.ground) {
      this.ground = false
      this.since = 0.1
    }
    this.speed = Math.hypot(this.vx, this.vz)
    if (this.speed > 0.3) this.dir = gap(Math.atan2(-this.vx, -this.vz), this.yaw)
  }
  drive(dt: number, mx: number, mz: number, boost: boolean) {
    const r = this.ride!,
      spec = vehicles[r.kind],
      want = mz * spec.speed * (mz < 0 ? 0.35 : boost ? 1.7 : 1)
    r.v += clamp(want - r.v, -spec.accel * 1.7 * dt, spec.accel * (boost ? 2 : 1) * dt)
    const grip = clamp(Math.abs(r.v) / 9, r.kind === 'tank' ? 0.9 : 0.25, 1)
    r.w += (-mx * spec.turn * grip * Math.sign(r.v || 1) - r.w) * Math.min(1, dt * 5)
    r.yaw += r.w * dt
    const nx = r.x - Math.sin(r.yaw) * r.v * dt,
      nz = r.z - Math.cos(r.yaw) * r.v * dt,
      to = this.terrain.slide({ x: r.x, y: r.y, z: r.z }, { x: nx, z: nz }, spec.radius * 0.7, 2),
      lost = Math.hypot(nx - to.x, nz - to.z) / Math.max(0.001, Math.abs(r.v) * dt)
    let hit = false
    if (lost > 0.5 && Math.abs(r.v) > 3) {
      hit = Math.abs(r.v) > 15
      r.v *= hit ? -0.25 : 0.4
    }
    r.x = to.x
    r.z = to.z
    const base = this.g!,
      deep = base.water !== null && !base.lava ? base.water : -1e9,
      floor = Math.max(this.terrain.floor(r.x, r.z, r.y + 1.5), r.kind === 'skimmer' ? deep : deep - 0.6)
    // Only the skimmer floats well.
    if (r.kind !== 'skimmer' && floor <= deep && Math.abs(r.v) > 6) r.v *= Math.exp(-dt * 2.5)
    const up = floor + spec.hover - r.y
    if (up > 0) r.vy += (up * 60 - r.vy * 9) * dt
    else r.vy += Math.max(-24, up * 26 - r.vy * 3) * dt
    r.y = Math.max(floor + 0.15, r.y + r.vy * dt)
    r.lean += (r.w * clamp(r.v / 30, -1, 1) * 0.34 - r.lean) * Math.min(1, dt * 6)
    this.x = r.x
    this.z = r.z
    this.y = r.y
    this.speed = Math.abs(r.v)
    return hit
  }
  camera(dt: number, c: T.PerspectiveCamera, tool: 'saber' | 'gun', zoom: number, still: boolean) {
    const ride = this.ride,
      seat = ride ? vehicles[ride.kind] : undefined,
      first = this.first && !ride,
      tall = this.height * (this.crouch ? 0.66 : 0.9)
    this.eye += (tall - this.eye) * Math.min(1, dt * 12)
    this.bob += this.speed * dt * 1.5
    c.rotation.set(this.pitch, this.yaw, 0, 'YXZ')
    if (first) {
      const k = this.ground && !still ? Math.min(1, this.speed / 6) * 0.035 : 0
      c.position.set(
        this.x + Math.cos(this.yaw) * Math.cos(this.bob) * k,
        this.y + this.eye + Math.abs(Math.sin(this.bob)) * k,
        this.z - Math.sin(this.yaw) * Math.cos(this.bob) * k,
      )
      return
    }
    const want = ride
      ? 5.5 + seat!.radius * 1.7
      : (tool === 'saber' ? 4.1 : 3.5) * (1 - this.aim * 0.52) * (this.deck ? 0.8 : 1) * zoom
    const side = ride ? 0 : (tool === 'saber' ? 0.35 : 0.62) * (1 - this.aim * 0.12),
      up = this.y + (ride ? 1.9 : this.eye + 0.12)
    v.set(0, 0, 1).applyQuaternion(c.quaternion)
    const rx = Math.cos(this.yaw) * side,
      rz = -Math.sin(this.yaw) * side
    // Check the shoulder first, then the way back.
    const s = side ? this.terrain.ray(this.x, up, this.z, rx / side, 0, rz / side, side + 0.3) : 1,
      f = side ? clamp((s - 0.3) / side, 0, 1) : 0,
      px = this.x + rx * f,
      pz = this.z + rz * f
    let long = Math.min(want, this.terrain.ray(px, up, pz, v.x, v.y, v.z, want + 0.3) - 0.3)
    if (this.deck) {
      const h = zoneAt(this.deck, this.x, this.z)?.h ?? 3
      if (v.y > 0.01) long = Math.min(long, (h - 0.2 - up) / v.y)
    }
    long = Math.max(0.35, long)
    this.zoom = long < this.zoom ? long : this.zoom + (long - this.zoom) * Math.min(1, dt * 7)
    c.position.set(px + v.x * this.zoom, Math.max(up + v.y * this.zoom, this.y + 0.15), pz + v.z * this.zoom)
  }
}
