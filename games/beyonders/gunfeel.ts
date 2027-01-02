// Recoil, sway and weight of the weapon in the player's hands. Springs only: every motion eases in and settles.
import * as T from 'three'
import { clamp } from '../common/net'

class Spring {
  x = 0
  v = 0
  constructor(
    private stiff: number,
    private damp: number, // 1 settles without overshoot
  ) {}
  step(to: number, dt: number) {
    const w = Math.sqrt(this.stiff),
      n = Math.max(1, Math.ceil(dt * 120)),
      h = dt / n
    for (let i = 0; i < n; i++) {
      this.v += (this.stiff * (to - this.x) - 2 * this.damp * w * this.v) * h
      this.x += this.v * h
    }
    return this.x
  }
}
export type Motion = {
  aim: number
  speed: number
  strafe: number // -1 left, 1 right
  ground: boolean
  landed: number
  crouch: boolean
  still: boolean // reduced motion
}
export class GunFeel {
  readonly rig = new T.Group()
  // Added to the camera. They always return to zero, so the aim comes back by itself.
  pitch = 0
  yaw = 0
  private climb = new Spring(85, 0.95)
  private drift = new Spring(85, 0.95)
  private back = new Spring(260, 0.72)
  private tip = new Spring(210, 0.62)
  private roll = new Spring(150, 0.7)
  private swayX = new Spring(130, 0.8)
  private swayY = new Spring(130, 0.8)
  private dip = new Spring(120, 0.6)
  private lean = new Spring(90, 0.9)
  private low = new Spring(110, 0.9)
  private lx = 0
  private ly = 0
  private side = 1
  look(dx: number, dy: number) {
    this.lx += dx
    this.ly += dy
  }
  fire(heavy: number, aim: number, shake: number) {
    const k = (1 - aim * 0.3) * (0.35 + 0.65 * shake)
    this.side = -this.side
    this.climb.v += heavy * 0.85 * k
    this.drift.v += heavy * 0.24 * k * (this.side * 0.4 + (Math.random() - 0.5) * 1.3)
    this.back.v += (0.45 + heavy * 1.5) * (1 - aim * 0.35)
    this.tip.v += (0.6 + heavy * 2.6) * (1 - aim * 0.72)
    this.roll.v += this.side * (0.35 + heavy * 1.1) * (1 - aim * 0.6)
  }
  update(dt: number, m: Motion) {
    const step = clamp(dt, 0.0005, 0.05),
      loose = m.still ? 0.25 : 1 - m.aim * 0.82,
      // Mouse travel per second, so the sway is the same at every frame rate.
      vx = clamp(this.lx / step / 2600, -1, 1),
      vy = clamp(this.ly / step / 2600, -1, 1)
    this.lx = this.ly = 0
    this.pitch = this.climb.step(0, step)
    this.yaw = this.drift.step(0, step)
    if (m.landed > 2) this.dip.v -= Math.min(1.5, m.landed * 0.09) * loose
    const back = this.back.step(0, step),
      tip = this.tip.step(0, step),
      roll = this.roll.step(0, step),
      sx = this.swayX.step(vx * loose, step),
      sy = this.swayY.step(vy * loose, step),
      dip = this.dip.step(0, step),
      lean = this.lean.step(m.ground ? m.strafe * Math.min(1, m.speed / 4) * loose : 0, step),
      low = this.low.step(m.crouch ? 1 - m.aim : 0, step)
    this.rig.position.set(
      -sx * 0.045 - lean * 0.008 - low * 0.012,
      sy * 0.03 + dip * 0.11 - low * 0.018,
      back * 0.042,
    )
    this.rig.rotation.set(
      tip * 0.034 + sy * 0.075 + dip * 0.16,
      -sx * 0.11,
      -sx * 0.07 - lean * 0.045 + roll * 0.03 + low * 0.07,
    )
  }
}
