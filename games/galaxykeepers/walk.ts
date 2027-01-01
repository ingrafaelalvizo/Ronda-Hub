// One movement step for a crew member. The server and the predicting client run the same code.
import { heroes, weapons, type HeroId, type WeaponId } from './data'
import { isInside, type Ground, type V } from './ground'

export const bit = { jump: 1, run: 2, crouch: 4, fire: 8, aim: 16, use: 32, reload: 64 }
export type Input = { mx: number; mz: number; yaw: number; pitch: number; bits: number }
export const enum Lock {
  free,
  seat, // flying the ship or manning a turret
  held, // caught by a Snare
  down,
  dead,
}
// Flat record so that prediction can copy it cheaply.
export type Body = V & {
  vx: number
  vy: number
  vz: number
  yaw: number
  pitch: number
  hero: HeroId
  weapon: WeaponId
  holstered: boolean
  aim: boolean // looking down the sights
  lock: number
  ground: boolean
  crouch: boolean
  jump: boolean // key was down during the last step
  boost: number // Quiller: boot charge 0..1
  stamina: number // 0..1
  tired: boolean
  cd: number // delay between attacks
  cells: number // rounds in the magazine
  reserve: number // spare rounds
  recharge: number // seconds until the reload is done
  shots: number
  slow: number // seconds of slowness
  load: number // 0..1 carried weight
  busy: boolean // a big item keeps both hands full
  run: boolean
  post: number // seat taken: 0 helm, 1 and 2 turrets
}
export const body = (hero: HeroId): Body => ({
  x: 0,
  y: 0,
  z: 0,
  vx: 0,
  vy: 0,
  vz: 0,
  yaw: 0,
  pitch: 0,
  hero,
  weapon: 'none',
  holstered: false,
  aim: false,
  lock: 0,
  ground: true,
  crouch: false,
  jump: false,
  boost: 1,
  stamina: 1,
  tired: false,
  cd: 0,
  cells: 0,
  reserve: 0,
  recharge: 0,
  shots: 0,
  slow: 0,
  load: 0,
  busy: false,
  run: false,
  post: 0,
})
// A full magazine and the spare rounds it is sold with. The simulation restores the rounds of an owned gun.
export function equip(b: Body, id: WeaponId) {
  if (b.weapon === id) return
  b.holstered = false
  b.weapon = id
  b.cells = weapons[id].pack?.cells ?? 0
  b.reserve = weapons[id].pack?.spare ?? 0
  b.recharge = 0
  b.cd = 0
}
function reload(b: Body) {
  const pack = weapons[b.weapon].pack
  if (pack && b.cells < pack.cells && b.reserve && !b.recharge) b.recharge = pack.seconds
}
// Start the reload on the action itself. Two quick presses can arrive before
// the next move packet, and drawing should never cancel it.
export function toggleHolster(b: Body) {
  b.holstered = !b.holstered
  if (b.holstered) reload(b)
}
// A gun with no rounds left anywhere.
export const dry = (b: { weapon: WeaponId; cells: number; reserve: number }) =>
  !!weapons[b.weapon].pack && !b.cells && !b.reserve
export const heightOf = (b: Body) =>
  b.lock === Lock.down ? 0.7 : heroes[b.hero].height * (b.crouch ? (b.hero === 'rocky' ? 0.8 : 0.64) : 1)
export const eyeOf = (b: Body) => heightOf(b) * (b.lock === Lock.down ? 0.75 : 0.91)
export const look = (yaw: number, pitch: number): V => ({
  x: -Math.sin(yaw) * Math.cos(pitch),
  y: Math.sin(pitch),
  z: -Math.cos(yaw) * Math.cos(pitch),
})
const approach = (v: number, to: number, by: number) => (v < to ? Math.min(to, v + by) : Math.max(to, v - by))
// Slide an upright shape through the level.
export function slide(b: V, dx: number, dz: number, r: number, h: number, g: Ground, lift?: number) {
  let blocked = false
  const steps = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.22))
  for (let i = 0; i < steps; i++) {
    for (const [ax, az] of [
      [dx / steps, 0],
      [0, dz / steps],
    ]) {
      if (!ax && !az) continue
      const x = b.x + ax,
        z = b.z + az
      if (g.hit(x, b.y, z, r, h, lift) && !g.hit(b.x, b.y, b.z, r, h, lift)) {
        blocked = true
        continue
      }
      // Cliffs around the surface act as walls.
      if (g.limit && !isInside(x) && Math.hypot(x, z) > g.limit && Math.hypot(x, z) > Math.hypot(b.x, b.z)) {
        blocked = true
        continue
      }
      b.x = x
      b.z = z
    }
  }
  return blocked
}
// A drawn gun carries its own flashlight, which never runs out.
export const mounted = (b: { holstered: boolean; busy?: boolean; weapon: WeaponId }) =>
  !b.holstered && !b.busy && !!weapons[b.weapon].light
export const canAim = (b: Body) => !b.holstered && !b.busy && !b.lock && !!weapons[b.weapon].zoom

export function step(b: Body, i: Input, dt: number, g: Ground) {
  const hero = heroes[b.hero],
    pressed = !!(i.bits & bit.jump) && !b.jump
  b.jump = !!(i.bits & bit.jump)
  b.yaw = i.yaw
  b.pitch = i.pitch
  const weapon = weapons[b.weapon],
    pack = weapon.pack
  if (pack && b.recharge > 0) {
    b.recharge = Math.max(0, b.recharge - dt)
    if (!b.recharge) {
      const n = Math.min(pack.cells - b.cells, b.reserve)
      b.cells += n
      b.reserve -= n
    }
  }
  b.cd = Math.max(0, b.cd - dt)
  b.slow = Math.max(0, b.slow - dt)
  b.aim = !!(i.bits & bit.aim) && canAim(b)
  if (b.lock === Lock.seat || b.lock === Lock.held || b.lock === Lock.dead) {
    b.vx = b.vy = b.vz = 0
    b.run = false
    // A caught player can still struggle with the weapon.
    if (b.lock === Lock.held && i.bits & bit.fire && !b.cd) {
      b.cd = 0.3
      b.shots++
    }
    return
  }
  const down = b.lock === Lock.down
  // Local prediction must not snap back onto the far platform while waiting
  // for the server to confirm a fatal fall.
  if (!b.ground && g.missedLanding(b)) {
    b.vx = b.vz = 0
    b.vy -= 21 * dt
    b.y += b.vy * dt
    return
  }
  const crouch = !down && !!(i.bits & bit.crouch)
  if (crouch) b.crouch = true
  else if (b.crouch) {
    b.crouch = false
    // Stay low under a vent.
    if (g.hit(b.x, b.y, b.z, hero.radius * 0.9, hero.height)) b.crouch = true
  }
  const l = Math.hypot(i.mx, i.mz),
    k = l > 1 ? 1 / l : 1,
    mx = i.mx * k,
    mz = i.mz * k
  const moving = l > 0.1
  if (b.stamina <= 0) b.tired = true
  if (b.stamina > 0.3) b.tired = false
  b.run = !down && !b.crouch && !b.tired && !b.aim && moving && mz > -0.3 && !!(i.bits & bit.run)
  b.stamina = Math.max(0, Math.min(1, b.stamina + (b.run ? -dt / hero.stamina : dt / (moving ? 7 : 4))))
  let speed = down ? 0.9 : b.crouch ? hero.walk * 0.55 : b.run ? hero.run : hero.walk
  if (!down) speed *= (1 - b.load * 0.42) * (b.slow > 0 ? 0.55 : 1) * (b.aim ? 0.6 : 1)
  const s = Math.sin(b.yaw),
    c = Math.cos(b.yaw)
  const tx = (c * mx - s * mz) * speed,
    tz = (-s * mx - c * mz) * speed
  const grip = b.ground ? 62 : 20
  b.vx = approach(b.vx, tx, grip * dt * (0.35 + Math.abs(b.vx - tx) * 0.16))
  b.vz = approach(b.vz, tz, grip * dt * (0.35 + Math.abs(b.vz - tz) * 0.16))
  if (pressed && !down) {
    if (b.ground) {
      b.vy = hero.jump * (1 - b.load * 0.25)
      b.ground = false
    } else if (b.hero === 'quill' && b.boost > 0.45) {
      // Boot boosters: one strong kick, then thrust while the key is held.
      b.vy = Math.max(b.vy, 0) + 8.6 * (1 - b.load * 0.3)
      b.vy = Math.min(b.vy, 11.5)
      b.boost -= 0.45
    }
  } else if (b.hero === 'quill' && b.jump && !b.ground && b.boost > 0 && b.boost < 0.56 && b.vy < 9) {
    b.vy += 27 * dt
    b.boost = Math.max(0, b.boost - dt * 1.1)
  }
  // Direction follows the same camera-relative input as walking. Releasing
  // jump cuts thrust, leaving air friction and gravity to slow the pilot.
  if (b.hero === 'quill' && b.jump && !down && moving && !b.ground && b.boost > 0) {
    const thrust = Math.min(1, dt * 13)
    const gain = 2.75 / Math.min(1, l)
    b.vx += (tx * gain - b.vx) * thrust
    b.vz += (tz * gain - b.vz) * thrust
    b.boost = Math.max(0, b.boost - dt * 0.8)
  }
  if (b.ground) b.boost = Math.min(1, b.boost + dt / 1.5)
  const h = heightOf(b)
  if (slide(b, b.vx * dt, b.vz * dt, hero.radius, h, g)) {
    b.vx *= 0.92
    b.vz *= 0.92
  }
  b.vy -= 21 * dt
  const y = b.y + b.vy * dt,
    top = b.y + 0.56,
    floor = g.floor(b.x, b.z, top, hero.radius)
  if (y <= floor || (b.ground && b.vy <= 0 && y - floor < 0.42)) {
    b.y = floor
    b.vy = 0
    b.ground = true
  } else {
    b.ground = false
    b.y = y
    if (b.vy > 0 && g.hit(b.x, b.y, b.z, hero.radius * 0.8, h, h * 0.6)) {
      b.y = y - b.vy * dt
      b.vy = 0
    }
  }
  if (down || b.busy || b.holstered) return
  if (i.bits & bit.reload) reload(b)
  if (i.bits & bit.fire && !b.cd && b.weapon !== 'none') {
    if (pack && !b.cells) reload(b)
    if (b.recharge || (pack && !b.cells)) return
    b.cd = weapon.delay
    b.shots++
    if (pack && --b.cells === 0) reload(b)
  }
}
export const pack = (seq: number, i: Input) =>
  [seq, i.mx.toFixed(2), i.mz.toFixed(2), i.yaw.toFixed(3), i.pitch.toFixed(3), i.bits].join()
export function unpack(text: string): (Input & { seq: number }) | undefined {
  const v = text.split(',').map(Number)
  if (v.length !== 6 || !v.every(Number.isFinite) || v[0] < 1 || !Number.isInteger(v[0])) return
  if (!Number.isInteger(v[5]) || v[5] < 0 || v[5] > 127) return
  const clamp = (n: number, m: number) => Math.max(-m, Math.min(m, n))
  return {
    seq: v[0],
    mx: clamp(v[1], 1),
    mz: clamp(v[2], 1),
    yaw: v[3] % 6.2832,
    pitch: clamp(v[4], 1.5),
    bits: v[5],
  }
}
