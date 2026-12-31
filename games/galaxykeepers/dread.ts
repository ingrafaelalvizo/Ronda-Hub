// What fear sounds and looks like: heartbeat, breath, whispers, steps that stop when you stop, and the sting of a scare.
import type * as T from 'three'
import type { World } from '../common/stage'

export class Dread {
  fear = 0 // smoothed
  jolt = 0 // seconds left of a scare
  private beat = 0
  private second = false
  private next = 14
  private steps: { n: number; t: number; a: number; r: number } | undefined
  constructor(private w: World) {}
  scare() {
    const { w } = this
    this.jolt = 1
    w.sfx('explosion', undefined, { rate: 1.9, gain: 0.9 })
    w.sfx('alarm', undefined, { rate: 0.33, gain: 0.9 })
    w.sfx('glass', undefined, { rate: 0.45, gain: 0.8 })
    w.sfx('whoosh', undefined, { rate: 0.5, gain: 1 })
    if (!w.props.reducedMotion) w.shake(0.75)
  }
  update(
    dt: number,
    t: number,
    level: number,
    inside: boolean,
    cam: T.Vector3,
    yaw: number,
    moving: boolean,
  ) {
    const { w } = this,
      a = w.audio
    this.fear += (level - this.fear) * (1 - Math.exp(-dt * 1.6))
    this.jolt = Math.max(0, this.jolt - dt * 1.1)
    const f = Math.min(1, this.fear + this.jolt * 0.4)
    // Two thumps per beat.
    if (f > 0.34 && (this.beat -= dt) <= 0) {
      this.beat = this.second ? 0.95 - f * 0.55 : 0.17
      w.sfx('thud', undefined, {
        rate: this.second ? 0.42 : 0.5,
        gain: (f - 0.28) * (this.second ? 0.75 : 1),
      })
      this.second = !this.second
    }
    const breath = Math.max(0, Math.sin(t * (1.9 + f * 2.6)))
    a.loop('breath', 'wind', { gain: f > 0.42 ? breath * breath * (f - 0.4) * 0.3 : 0, freq: 130, tone: 2.1 })
    // Whispers wander from ear to ear.
    const hush = Math.max(0, Math.sin(t * 0.31) * Math.sin(t * 0.47 + 1.3))
    a.loop('hush', 'sea', {
      gain: f > 0.55 ? hush * (f - 0.5) * 0.36 * (0.55 + 0.45 * Math.sin(t * 17 + Math.sin(t * 5) * 3)) : 0,
      freq: 300,
      tone: 3.4,
      pan: Math.sin(t * 0.6) * 0.9,
    })
    a.loop('dreadlow', 'hum', { gain: f > 0.3 ? (f - 0.3) * 0.34 : 0, freq: 33 + Math.sin(t * 0.7) * 2 })
    // Somebody walks behind you. Nobody is there.
    const s = this.steps
    if (s && (s.t -= dt) <= 0) {
      s.t = 0.46
      s.r = Math.max(4.5, s.r - 0.8)
      const q = yaw + s.a
      w.sfx(
        inside ? 'stepMetal' : 'stepGrass',
        { x: cam.x + Math.sin(q) * s.r, y: cam.y - 1.5, z: cam.z + Math.cos(q) * s.r },
        { gain: 0.75, rate: 0.7, range: 26 },
      )
      if (--s.n <= 0 || !moving) this.steps = undefined
    }
    if (f < 0.4 || (this.next -= dt * (0.5 + f)) > 0) return
    this.next = 13 + Math.random() * 20
    const roll = Math.random(),
      q = yaw + (Math.random() - 0.5) * 2.4,
      at = (r: number) => ({ x: cam.x + Math.sin(q) * r, y: cam.y + 0.6, z: cam.z + Math.cos(q) * r })
    if (roll < 0.4)
      this.steps = { n: 5 + Math.floor(Math.random() * 4), t: 0, a: (Math.random() - 0.5) * 1.4, r: 11 }
    else if (roll < 0.6 && inside) w.sfx('clank', at(9), { rate: 0.5, gain: 0.9 })
    else if (roll < 0.8) w.sfx('swipe', at(3.5), { rate: 0.35, gain: 0.55 })
    else w.sfx('servo', at(12), { rate: 0.28, gain: 0.8 })
  }
}
