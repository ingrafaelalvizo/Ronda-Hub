import type { Sfx, Sound } from '../common/audio'
import { clamp } from '../common/net'
import type { Kind } from './data'

// The surface that lands first matters more than the part's internal material.
export const partSound: Record<Kind, Sfx> = {
  wheel: 'shopRubber',
  disc: 'shopSteel',
  caliper: 'shopSteel',
  pads: 'shopPlastic',
  battery: 'shopPlastic',
  radiator: 'shopSteel',
  muffler: 'shopSteel',
  block: 'shopSteel',
  crank: 'shopSteel',
  piston: 'shopSteel',
  gasket: 'shopRubber',
  head: 'shopSteel',
  tbelt: 'shopRubber',
  cover: 'shopSteel',
  plug: 'shopSocket',
  belt: 'shopRubber',
  filter: 'shopSteel',
  ratchet: 'shopSocket',
  gun: 'shopSteel',
  hammer: 'shopSteel',
  oil: 'shopPlastic',
  cool: 'shopPlastic',
  tray: 'shopPlastic',
  brush: 'paper',
  lamp: 'shopPlastic',
  blower: 'shopSteel',
  mug: 'bell',
  cat: 'pop',
  ball: 'shopRubber',
  cone: 'shopRubber',
}

export class ImpactDriver {
  private running = false
  private untilHit = 0
  constructor(private audio: Pick<Sound, 'loop' | 'play'>) {}

  turn(dt: number, seated: boolean, torque: number) {
    this.running = true
    const load = clamp(torque / 120, 0, 1)
    this.audio.loop('gun', 'shopAir', {
      gain: seated ? 0.44 : 0.61,
      freq: seated ? 291 - load * 86 : 524,
      tone: seated ? 0.7 : 1.3,
    })
    // Free rotation becomes individual hammer blows only when the bolt seats.
    if (!seated) {
      this.untilHit = 0
      return
    }
    this.untilHit -= dt
    if (this.untilHit <= 0) {
      this.audio.play('shopImpact', { gain: 0.62 + load * 0.29, rate: 1 - load * 0.19 })
      this.untilHit = Math.max(0, this.untilHit + 0.054 + load * 0.018)
    }
  }

  stop(vent = true) {
    if (!this.running) return
    this.running = false
    this.untilHit = 0
    this.audio.loop('gun', 'shopAir', { gain: 0 })
    if (vent) this.audio.play('shopPressure', { gain: 0.65, gap: 0.18 })
  }
}

// Small periodic speed changes model a lumpy idle. A misfire drops power
// briefly without adding a new, frame-rate-dependent random pitch every frame.
export function motorMix(hz: number, gain: number, time: number, rough: boolean) {
  // A cut or dropped arrival frame can make the car jump several metres.
  // Keep that discontinuity out of the engine's audible rev range.
  const firingRate = clamp(hz, 30, 190)
  const cycle = Math.sin(time * 17.2) + 0.45 * Math.sin(time * 6.3)
  const dip = rough ? Math.max(0, Math.cos(time * 8.8)) ** 5 : 0
  return {
    freq: firingRate + cycle * (rough ? 2.6 : 0.85) - dip * 6,
    gain: gain * (1 - dip * 0.45),
    tone: 0.72 + clamp((hz - 45) / 75, 0, 1) * 0.86,
  }
}
