// Feeds the interface. The view arrives 20 times a second, so parts subscribe to the few values they show
// and everything that moves smoothly is written straight to the page from one shared frame loop.
import { useCallback, useEffect, useRef, useSyncExternalStore, type RefObject } from 'react'
import type { Faction, PlanetId, Role, Tool } from './data'
import type { Link } from './link'
import type { Look } from './look'
import { onPrefs, prefs } from './prefs'
import type { View } from './wire'

export type Dress = { name: string; look: Look; tool: Tool; faction: Faction; role: Role }
export class Live {
  v!: View
  at = 0 // when the last view came, performance.now()
  looks = new Map<string, Dress>()
  private subs = new Set<() => void>()
  constructor(
    readonly link: Link,
    readonly me: string,
  ) {}
  take(v: View) {
    if (v === this.v) return
    this.v = v
    this.at = performance.now()
  }
  on = (f: () => void) => {
    this.subs.add(f)
    return () => void this.subs.delete(f)
  }
  tell() {
    for (const f of this.subs) f()
  }
  // Seconds since the last view, to count down between packets.
  get late() {
    return Math.min(0.4, (performance.now() - this.at) / 1000)
  }
}
// Redraws the component only when the picked value changes. Small objects and lists are compared by content.
export function usePick<T>(live: Live, pick: (v: View) => T): T {
  const last = useRef<{ s: string; v: T }>(undefined)
  return useSyncExternalStore(live.on, () => {
    const v = pick(live.v),
      s = typeof v === 'object' ? JSON.stringify(v) : String(v)
    if (last.current?.s === s) return last.current.v
    last.current = { s, v }
    return v
  })
}
export const usePrefs = () => useSyncExternalStore(onPrefs, prefs)

const loops = new Set<(t: number, dt: number) => void>()
let raf = 0,
  before = 0
const beat = (t: number) => {
  raf = requestAnimationFrame(beat)
  const dt = Math.min(0.1, (t - before) / 1000)
  before = t
  for (const f of loops) f(t / 1000, dt)
}
export function useFrame(f: (t: number, dt: number) => void) {
  const now = useRef(f)
  now.current = f
  useEffect(() => {
    const run = (t: number, dt: number) => now.current(t, dt)
    loops.add(run)
    if (loops.size === 1) raf = requestAnimationFrame(beat)
    return () => {
      loops.delete(run)
      if (!loops.size) cancelAnimationFrame(raf)
    }
  }, [])
}
// Writes a CSS variable only when it changed enough to see.
export function put(el: HTMLElement | null, name: string, v: number) {
  if (!el) return
  const s = v.toFixed(3),
    box = el as HTMLElement & { _put?: Record<string, string> }
  box._put ??= {}
  if (box._put[name] === s) return
  box._put[name] = s
  el.style.setProperty(name, s)
}
// Marks the element calm when nothing it shows has changed for a while. The style sheet decides what that means.
export function useCalm(ref: RefObject<HTMLElement | null>, key: string | number | boolean, secs = 5) {
  useEffect(() => {
    const el = ref.current
    if (!el) return
    el.classList.remove('is-calm')
    const id = window.setTimeout(() => el.classList.add('is-calm'), secs * 1000)
    return () => window.clearTimeout(id)
  }, [ref, key, secs])
}

// Places you have been near. Only the map uses them, so they stay in this browser.
const shelf = 'ronda-beyonders-seen'
let seen: Record<string, string[]> | undefined
function readSeen() {
  if (seen) return seen
  try {
    const raw = JSON.parse(localStorage.getItem(shelf) ?? '{}')
    seen = raw && typeof raw === 'object' ? raw : {}
  } catch {}
  return (seen ??= {})
}
export const isSeen = (p: PlanetId, id: string) => !!readSeen()[p]?.includes?.(id)
export function markSeen(p: PlanetId, id: string) {
  const all = readSeen()
  if (!Array.isArray(all[p])) all[p] = []
  if (all[p].includes(id)) return
  all[p].push(id)
  try {
    localStorage.setItem(shelf, JSON.stringify(all))
  } catch {}
}
// The saved character changes rarely: after a purchase, a new outfit or a reward.
export function useProfile(link: Link) {
  const on = useCallback((f: () => void) => link.on(f), [link])
  return useSyncExternalStore(on, () => link.profile)
}
