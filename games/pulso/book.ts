// Saved progress. One document per room owner, checked field by field because old and damaged saves exist.
import type { GameContext } from '../../packages/game-sdk'
import type { Packed } from './layout'
import { levels } from './levels'

export type Best = { time: number; cost: number; energy: number }
export type Shelf = { stars: number; runs: number; best?: Best; plan?: Packed[] }
export type Slot = { name: string; plan: Packed[]; at: number }
export type Doc = {
  version: 2
  title: string
  levels: Record<string, Shelf>
  free: { plan?: Packed[]; slots: (Slot | null)[] }
  rush: { score: number; shift: number }
  inventions?: unknown[]
  legacy?: unknown
}
export const slotCount = 6
const record = (v: unknown): Record<string, unknown> =>
  v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {}
const count = (v: unknown, most = 1e7) =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(most, Math.max(0, Math.floor(v))) : 0
const plan = (v: unknown): Packed[] | undefined =>
  Array.isArray(v)
    ? v
        .filter(
          (l): l is number[] => Array.isArray(l) && l.length >= 5 && l.every((n) => Number.isInteger(n)),
        )
        .map((l) => l.slice(0, 7))
        .slice(0, 960)
    : undefined
export const label = (v: unknown) =>
  typeof v === 'string'
    ? v
        .normalize('NFC')
        .replace(/[\p{Cc}\p{Cf}<>]/gu, '')
        .trim()
        .slice(0, 18)
    : ''
export function read(raw: unknown): Doc {
  const d = record(raw),
    known = d.version === 2
  const doc: Doc = {
    version: 2,
    title: 'Circuit Works',
    levels: {},
    free: { slots: Array(slotCount).fill(null) },
    rush: { score: 0, shift: 0 },
  }
  if (!known) {
    if (raw !== undefined && raw !== null) doc.legacy = raw
    return doc
  }
  if (d.legacy !== undefined) doc.legacy = d.legacy
  if (Array.isArray(d.inventions)) doc.inventions = d.inventions.slice(0, 12)
  const shelves = record(d.levels)
  for (const { id } of levels) {
    const s = record(shelves[id]),
      b = record(s.best)
    if (!Object.keys(s).length) continue
    doc.levels[id] = {
      stars: count(s.stars, 7),
      runs: count(s.runs),
      ...(count(b.time)
        ? { best: { time: count(b.time), cost: count(b.cost), energy: count(b.energy) } }
        : {}),
      ...(plan(s.plan) ? { plan: plan(s.plan) } : {}),
    }
  }
  const free = record(d.free)
  if (plan(free.plan)) doc.free.plan = plan(free.plan)
  if (Array.isArray(free.slots))
    doc.free.slots = doc.free.slots.map((_, i) => {
      const s = record((free.slots as unknown[])[i]),
        p = plan(s.plan)
      return p ? { name: label(s.name) || 'Layout ' + (i + 1), plan: p, at: count(s.at, 1e15) } : null
    })
  const rush = record(d.rush)
  doc.rush = { score: count(rush.score), shift: count(rush.shift, 999) }
  return doc
}
export class Book {
  readonly doc: Doc
  private dirty = false
  private wait = 0
  constructor(private ctx: GameContext) {
    this.doc = read(ctx.load())
  }
  shelf(id: string) {
    return (this.doc.levels[id] ??= { stars: 0, runs: 0 })
  }
  done(id: string) {
    return !!this.doc.levels[id]?.best
  }
  touch() {
    this.dirty = true
  }
  tick(dt: number) {
    this.wait -= dt
    if (this.dirty && this.wait <= 0) this.flush()
  }
  flush() {
    if (!this.dirty) return
    this.dirty = false
    this.wait = 4
    this.ctx.save(structuredClone(this.doc))
  }
}
