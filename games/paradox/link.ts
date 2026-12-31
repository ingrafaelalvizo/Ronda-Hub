// Shared state between the scene and the React interface.
import type { Sound } from '../common/audio'
import { arenas } from './arenas'
import type { Chamber, Part } from './format'
import { chambers } from './levels'

export type Tool =
  { mode: 'tile'; tile: number } | { mode: 'part'; part: Partial<Part> } | { mode: 'cut' } | { mode: 'pick' }
export type Note = { text: string; tone?: 'good' | 'bad' | 'info'; slot?: number }
export class Link {
  map?: Chamber // chamber on screen
  audio?: Sound
  overlay: HTMLElement | null = null
  tool: Tool = { mode: 'tile', tile: 1 }
  signal = 'a' // channel for new switches and doors
  picked?: Part
  hold = 0 // progress of the restart key, 0..1
  moved = { run: false, jump: false, shot: false, grab: false, echo: false, replay: false }
  onNote?: (n: Note) => void
  private listeners = new Set<() => void>()
  private version = 0
  watch = (f: () => void) => {
    this.listeners.add(f)
    return () => void this.listeners.delete(f)
  }
  read = () => this.version
  touch() {
    this.version++
    for (const f of this.listeners) f()
  }
}
export const numberOf = (id: string) => {
  const i = chambers.findIndex((c) => c.id === id)
  return i < 0 ? '00' : String(i + 1).padStart(2, '0')
}
export const known = (key: string) => [...chambers, ...arenas].find((c) => c.id === key)
