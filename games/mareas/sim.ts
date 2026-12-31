// Browser copy of the match. Plays my shots at once and folds in server snapshots without visible jumps.
import {
  ball,
  holes,
  idle,
  onDeck,
  radius,
  shoot,
  step,
  stepAll,
  type Ball,
  type Bump,
  type Hear,
} from './green'
import type { View } from './server'

export type Shown = { x: number; y: number; z: number }
export class Sim {
  balls = new Map<string, Ball>()
  frame = 0
  shotAt = -99 // frame of my last local shot
  private clock = 0
  private seen?: View
  private slip = new Map<string, Shown>()
  private place = ''
  constructor(
    readonly me: string,
    readonly touch: boolean,
    readonly hear: Hear,
    readonly putt: (b: Ball) => void,
  ) {}
  get mine() {
    return this.balls.get(this.me)
  }
  shoot(angle: number, power: number) {
    const b = this.mine
    if (!b || !this.seen || !shoot(b, angle, power, onDeck(b, this.seen.at, this.frame / 60))) return false
    this.shotAt = this.frame
    this.putt(b)
    return true
  }
  update(s: View, dt: number) {
    const place = s.hole + s.phase + (s.clip ? 'clip' : '')
    this.clock += dt * 60
    if (place !== this.place) {
      const swap = s.phase === 'play' || s.phase === 'replay'
      this.place = place
      this.shotAt = -99
      if (swap) {
        this.balls.clear()
        this.slip.clear()
      }
      this.clock = this.frame = s.f
      this.seen = undefined
    }
    if (s.phase === 'replay' && s.clip) return this.replay(s)
    if (s !== this.seen) this.merge(s)
    const gap = Math.floor(this.clock) - this.frame
    if (gap > 40) this.frame = Math.floor(this.clock)
    else
      for (let n = 0; n < gap; n++)
        stepAll([...this.balls.values()], s.at, ++this.frame / 60, 1 / 60, this.touch, this.hear)
    for (const o of this.slip.values()) {
      const k = Math.exp(-dt * 11)
      o.x *= k
      o.y *= k
      o.z *= k
    }
  }
  private replay(s: View) {
    const c = s.clip!
    let b = this.balls.get(c.id)
    if (!b) {
      b = ball(c.id)
      b.x = c.x
      b.z = c.z
      b.y = holes[c.hole].height(c.x, c.z) + radius
      this.balls.set(c.id, b)
    }
    while (this.frame < Math.floor(this.clock)) {
      if (this.frame === c.f && idle(b) && shoot(b, c.angle, c.power)) this.putt(b)
      step(b, c.hole, ++this.frame / 60, 1 / 60, this.hear)
    }
    this.seen = s
  }
  private merge(s: View) {
    this.seen = s
    const off = s.f - this.clock
    if (Math.abs(off) > 24) this.clock = this.frame = s.f
    else this.clock += off * 0.08
    const mine = this.mine,
      theirs = s.balls.find((b) => b.id === this.me)
    // Keep my shot while the server has not heard about it yet
    const ahead = !!mine && !!theirs && mine.shots > theirs.shots && this.frame - this.shotAt < 75
    const list: Ball[] = []
    for (const b of s.balls) {
      const old = this.balls.get(b.id)
      if (b.id === this.me && ahead) continue
      if (old && b.shots > old.shots) this.putt(b)
      list.push({ ...b })
    }
    for (let f = s.f; f < this.frame;) stepAll(list, s.at, ++f / 60, 1 / 60, this.touch)
    for (const id of [...this.balls.keys()]) if (!s.balls.some((b) => b.id === id)) this.balls.delete(id)
    for (const b of list) {
      const old = this.balls.get(b.id)
      if (old) {
        const o = this.slip.get(b.id) ?? { x: 0, y: 0, z: 0 }
        o.x += old.x - b.x
        o.y += old.y - b.y
        o.z += old.z - b.z
        // Returns from the water and swaps should snap
        if (Math.hypot(o.x, o.y, o.z) > 1.6) o.x = o.y = o.z = 0
        this.slip.set(b.id, o)
      }
      this.balls.set(b.id, b)
    }
  }
  shown(b: Ball, out: Shown) {
    const o = this.slip.get(b.id)
    out.x = b.x + (o?.x ?? 0)
    out.y = b.y + (o?.y ?? 0)
    out.z = b.z + (o?.z ?? 0)
    return out
  }
}
export type { Bump }
