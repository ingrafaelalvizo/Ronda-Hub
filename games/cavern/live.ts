// Bridge between the 3D scene and the interface.
import type { Hand, Item } from './data'
import type { Target } from './focus'
import type { Sound } from '../common/audio'

export type Spot = { x: number; y: number; s: number; show: boolean }
export class Live {
  audio?: Sound
  target?: Target
  ready = false
  pack = false // the bag is open
  hover = ''
  menu = false
  spots = new Map<string, Spot>() // screen position of every item on the mat
  hand: Hand = 'pick'
  locked = false
  quakeAt = -99
  aim = 0
  follow = ''
  send: (d: unknown) => void = () => {}
  lock: () => void = () => {}
  private ears = new Set<() => void>()
  on(f: () => void) {
    this.ears.add(f)
    return () => void this.ears.delete(f)
  }
  tell() {
    for (const f of this.ears) f()
  }
}
export type Carry = { key: string; k: Item | 'ore'; n: number }
