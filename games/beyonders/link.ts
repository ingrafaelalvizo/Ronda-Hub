// What the 3D scene and the React interface tell each other.
import type { Fit, PlanetId, V3 } from './data'
import type { Profile, View } from './wire'

export type Prompt = { key: string; text: string; need: number; on?: number; press?: 'E' | 'H' }
export type Panel =
  | ''
  | 'map'
  | 'jobs'
  | 'yard'
  | 'shop'
  | 'wardrobe'
  | 'crew'
  | 'check'
  | 'lore'
  | 'arcade'
  | 'help'
  | 'menu'
  | 'kit'
  | 'settings'
export class Link {
  panel: Panel = ''
  preview?: Fit // the shipyard shows this ship
  spin = 0.6
  beam = 0 // 0..1 white light over the screen
  prompt?: Prompt
  cockpit = false
  first = false
  auto = ''
  target?: string // ship under the crosshair or locked
  aboard = '' // room name
  speed = 0
  boost = false
  driver = false
  drawn = false
  spread = 0
  hot = 0 // predicted gun heat, smoother than the server's
  yaw?: number // where the camera looks, for the compass
  aim = 0 // 0 hip, 1 down the sights
  dropped = false
  area = '' // mood of the place, for the sound and the colour grading
  hitAt = -9
  killAt = -9
  hurts: { a: number; t: number }[] = []
  scope = 0
  profile: Profile | null = null
  pin?: { x: number; z: number } // a place marked on the planet map
  course?: { at: V3; near: number; name: string; planet: PlanetId }
  ready = false // first frame drawn
  private subs = new Set<() => void>()
  on(f: () => void) {
    this.subs.add(f)
    return () => void this.subs.delete(f)
  }
  tell() {
    for (const f of this.subs) f()
  }
  open(p: Panel) {
    if (this.panel === p) return
    this.panel = p
    this.preview = undefined
    if (p && document.pointerLockElement) document.exitPointerLock()
    this.tell()
  }
}
// Places on the ground or in space that a job step or the galaxy map points at.
export const inSpace = (v: View) => v.me.place.startsWith('ship:')
