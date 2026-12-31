import { Unit } from './map'
import type { Kill } from './server'

type Frame = { at: number; time: number; units: Unit[] }

// Keep motion continuous without blending discrete state such as the weapon
// index or the shot counter. Both the live view and replay use the same path.
function sample(frames: Frame[], at: number) {
  let i = frames.length - 1
  while (i > 0 && frames[i].at > at) i--
  const a = frames[i],
    b = frames[i + 1]
  if (!b || at <= a.at) return a
  const f = (at - a.at) / (b.at - a.at)
  return {
    at,
    time: a.time + (b.time - a.time) * f,
    units: a.units.map((start, i) => {
      const end = b.units[i]
      if (!end || end.id !== start.id || start.respawn > 0 !== end.respawn > 0) return start
      const q = { ...start } as Unit
      for (const k of ['x', 'y', 'z', 'vx', 'vy', 'vz', 'up', 'move'] as const)
        q[k] += (end[k] - start[k]) * f
      const diff = end.aim - start.aim
      q.aim += Math.atan2(Math.sin(diff), Math.cos(diff)) * f
      if (start.reload > 0 && end.reload > 0) q.reload += (end.reload - start.reload) * f
      return q
    }),
  }
}

// A bounded client-only recording, frozen on death. Never follow a live
// opponent after the kill. The server owns respawn even if playback is skipped.
export class Killcam {
  private frames: Frame[] = []
  private clip?: { frames: Frame[]; by: string; start: number; duration: number }
  private seen = -1

  skip() {
    this.clip = undefined
  }

  push(units: Unit[], time: number, fatal?: Kill, enabled = true, at = performance.now()) {
    this.frames.push({ at, time, units: units.map((u) => Object.assign(new Unit(), u)) })
    while (this.frames.length > 90 || this.frames[0].at < at - 1650) this.frames.shift()
    if (!enabled || !fatal) this.skip()
    if (!fatal || this.seen === fatal.n) return
    this.seen = fatal.n
    const victim = units.find((u) => u.id === fatal.hit)
    if (!enabled || !fatal.by || !fatal.with.startsWith('kit') || !victim || victim.respawn <= 0.6) return
    // Do not interpolate across the attacker's own spawn or a reconnect.
    const from = this.frames.findLastIndex(
      (frame) =>
        !frame.units.some((u) => u.id === fatal.by && u.respawn <= 0) ||
        !frame.units.some((u) => u.id === fatal.hit && (u.respawn <= 0 || frame.at === at)),
    )
    const frames = this.frames.slice(from + 1)
    if (frames.length < 2) return
    this.clip = { frames, by: fatal.by, start: at, duration: Math.min(1840, victim.respawn * 780) }
  }

  view(now = performance.now()) {
    const clip = this.clip
    const progress = clip ? Math.min(1, (now - clip.start) / clip.duration) : 0
    const frame = clip
      ? sample(clip.frames, clip.frames[0].at * (1 - progress) + clip.start * progress)
      : sample(this.frames, now - 95)
    const focus = clip ? frame.units.find((u) => u.id === clip.by) : undefined
    return { ...frame, progress, focus }
  }
}
