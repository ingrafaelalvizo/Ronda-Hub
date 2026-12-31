import { add, clamp, sub, v } from './shared'
import type { Actor, Vec } from './shared'

type Mark = [number, number, number, number, number]
const origin = (m: Mark) => v(m[1], m[2], m[3])
const valid = (a: unknown): a is Mark =>
  Array.isArray(a) && a.length === 5 && a.every((n) => Number.isFinite(n) && Math.abs(n) < 1e6)
export function paceGhost(key: string) {
  let route: Mark[] = []
  try {
    const saved = JSON.parse(localStorage.getItem(key + '-ghost') || '[]')
    if (Array.isArray(saved) && saved.length < 5000 && saved.every(valid)) route = saved
  } catch {}
  let start = -1,
    trace: Mark[] = [],
    cursor = 0
  return {
    sample(a: Actor, now: number) {
      if (!a.trial) return
      if (a.trial.start !== start) {
        start = a.trial.start
        trace = []
        cursor = 0
      }
      const ms = Math.max(0, Math.round((a.trial.finish ?? now) - start))
      if (ms <= (trace.at(-1)?.[0] ?? -1) || trace.length >= 4700) return
      const q = (n: number) => Math.round(n * 100) / 100
      trace.push([ms, q(a.p.x), q(a.p.y), q(a.p.z), q(a.yaw)])
    },
    save() {
      route = trace.slice()
      try {
        localStorage.setItem(key + '-ghost', JSON.stringify(route))
      } catch {}
    },
    at(ms: number): { p: Vec; yaw: number } | null {
      if (!route.length || ms > route.at(-1)![0]) return null
      while (cursor + 1 < route.length && route[cursor + 1][0] <= ms) cursor++
      const a = route[cursor],
        b = route[cursor + 1] ?? a
      const t = clamp((ms - a[0]) / Math.max(1, b[0] - a[0]), 0, 1)
      return { p: add(origin(a), sub(origin(b), origin(a)), t), yaw: a[4] + (b[4] - a[4]) * t }
    },
  }
}
