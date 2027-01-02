import type { GameContext, GameServer, Player, Score } from '../../packages/game-sdk'
export const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n))
export const num = (v: unknown, lo = -1, hi = 1) =>
  typeof v === 'number' && Number.isFinite(v) ? clamp(v, lo, hi) : 0
export const gap = (a: number, b: number) => Math.atan2(Math.sin(a - b), Math.cos(a - b))
export const distance = (a: { x: number; z: number }, b: { x: number; z: number }) =>
  Math.hypot(a.x - b.x, a.z - b.z)
export const timeCode = (t: number) =>
  Math.floor(Math.max(0, t) / 60) + ':' + String(Math.max(0, Math.floor(t)) % 60).padStart(2, '0')
export function rng(seed: number) {
  return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
}
export const inks = [
  0xff6248, 0x16cdcc, 0xffcc37, 0xaa7bf8, 0x56de68, 0xfc6690, 0x408af1, 0xf9a141, 0x9ef0ff, 0xdef555,
  0xcd5dbc, 0x84baed,
]
// Moves that a stalled connection delivers all at once. Throwing them away pulls the player back to where the
// server last saw them, so a full second is kept and replayed quickly. Credit only grows with real time, one
// move per tick, so nobody gets faster than the clock.
export const backlog = 60
export const catchUp = (waiting: number) => (waiting > 24 ? 4 : waiting > 4 ? 2 : 1)
export type Pad = { x: number; y: number; aim: number; up: number; keys: string[]; t: number }
export const empty = (): Pad => ({ x: 0, y: 0, aim: 0, up: 0, keys: [], t: -1 })
export type Packet = { type: string; key: string; n: number; x: number; z: number; id: string }
export type Play = {
  join: (p: Player, i: number) => void
  leave?: (id: string) => void
  dispose?: () => void
  action?: (id: string, a: Packet, pad: Pad) => void
  step: (dt: number) => void
  view: (id: string) => unknown
  scores?: () => Score[]
  rate?: number
}
export function match(ctx: GameContext, build: (room: Room) => Play): GameServer {
  const r = new Room(ctx),
    game = build(r)
  const members = new Set<string>()
  let i = 0,
    frame = 0
  return {
    join(p) {
      r.pads.set(p.id, empty())
      if (!members.has(p.id)) {
        members.add(p.id)
        game.join(p, i++)
      }
      ctx.changed()
    },
    leave(id) {
      members.delete(id)
      r.pads.delete(id)
      game.leave?.(id)
      ctx.changed()
    },
    action(id, d) {
      const pad = r.pads.get(id)
      if (r.closed || !pad || !d || typeof d !== 'object' || Array.isArray(d)) return
      const a = d as Record<string, unknown>
      if (typeof a.type !== 'string' || a.type.length > 32) return
      if (a.type === 'input') {
        pad.keys = Array.isArray(a.keys)
          ? a.keys.slice(0, 12).filter((k) => typeof k === 'string' && k.length <= 16)
          : []
        pad.x = num(a.x)
        pad.y = num(a.y)
        pad.aim = num(a.aim, -1e4, 1e4)
        pad.up = num(a.up, -1.55, 1.55)
        pad.t = r.time
        return
      }
      const str = (v: unknown) => (typeof v === 'string' ? v.slice(0, 64) : '')
      game.action?.(
        id,
        {
          type: a.type,
          key: str(a.key),
          id: str(a.id),
          n: num(a.n, -1e4, 1e4),
          x: num(a.x, -1e4, 1e4),
          z: num(a.z, -1e4, 1e4),
        },
        pad,
      )
    },
    tick(dt) {
      if (r.closed) return
      r.time += dt
      for (const pad of r.pads.values()) if (r.time - pad.t > 0.45 && pad.t >= 0) Object.assign(pad, empty())
      game.step(dt)
      if (++frame % (game.rate ?? 3) === 0) ctx.changed()
    },
    view: game.view,
    scores: game.scores,
    dispose() {
      game.dispose?.()
      r.closed = true
      r.pads.clear()
    },
  }
}
export class Room {
  time = 0
  closed = false
  pads = new Map<string, Pad>()
  constructor(readonly ctx: GameContext) {}
  get options() {
    return this.ctx.options
  }
  get solo() {
    return this.options.mode === 'practice'
  }
  pad(id: string) {
    return this.pads.get(id) ?? empty()
  }
  sound(note: number, who?: string) {
    this.ctx.emit({ type: 'sfx', note }, who)
  }
  end(scores: Score[]) {
    if (!this.closed && scores.every((s) => Number.isFinite(s.points))) {
      this.closed = true
      this.ctx.finish(scores)
    }
  }
}
