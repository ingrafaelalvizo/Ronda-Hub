// Bridge between the 3D scene and the interface.
import { itemIds, items, limits, type Hand, type Item } from './data'
import type { Target } from './focus'
import type { Sound } from '../common/audio'

export type Spot = { x: number; y: number; s: number; show: boolean }
const key = 'ronda-cavern-belt',
  usual: (Item | '')[] = ['pick', 'knife', 'rope', 'medkit', 'flare']
export class Live {
  audio?: Sound
  target?: Target
  ready = false
  pack = false // the bag is open
  hover = ''
  menu = false
  spots = new Map<string, Spot>() // screen position of every item on the mat
  hand: Hand = 'pick'
  // The five tools on the belt. Everything else waits in the pack.
  belt: (Item | '')[] = [...usual]
  ice = { k: 0, at: -1e9 } // how badly the ice under you has cracked
  locked = false
  quakeAt = -99
  aim = 0
  follow = ''
  send: (d: unknown) => void = () => {}
  lock: () => void = () => {}
  // The results are up: the mouse belongs to the player again.
  over = false
  private ears = new Set<() => void>()
  constructor() {
    try {
      const saved = JSON.parse(localStorage.getItem(key) ?? 'null')
      if (Array.isArray(saved))
        this.belt = Array.from({ length: limits.slots }, (_, i) =>
          itemIds.includes(saved[i]) ? saved[i] : '',
        )
    } catch {
      // The usual belt will do
    }
  }
  // Hang an item on the belt. If it was there already the two places swap.
  hang(k: Item, slot: number) {
    if (slot < 0 || slot >= limits.slots) return
    const from = this.belt.indexOf(k)
    if (from >= 0) this.belt[from] = this.belt[slot]
    this.belt[slot] = k
    this.keep()
  }
  unhang(slot: number) {
    this.belt[slot] = ''
    this.keep()
  }
  private keep() {
    try {
      localStorage.setItem(key, JSON.stringify(this.belt))
    } catch {
      // Private windows forget
    }
    this.tell()
  }
  on(f: () => void) {
    this.ears.add(f)
    return () => void this.ears.delete(f)
  }
  tell() {
    for (const f of this.ears) f()
  }
}
// What the keys do with an item: hold it, or use it at once.
export const handy = (k: Item) => !!items[k].held
