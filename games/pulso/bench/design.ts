import { available, titles } from './choices'
import { catalog, connectable, make, type Board, type Part, type Wire, type World } from './engine'
import { projects } from './projects'
import { cleanMount, supported, pose } from './fittings'
import { limit, maxParts, maxWires, type Blueprint } from './types'

export const tidy = (name: unknown) =>
  typeof name === 'string'
    ? name
        .replace(/[\p{Cc}\p{Cf}<>]/gu, '')
        .trim()
        .slice(0, 32)
    : ''
const idLimit = 100_000_000
export const validId = (n: unknown): n is number =>
  Number.isSafeInteger(n) && Number(n) >= 0 && Number(n) < idLimit
export const coordinate = (n: unknown): n is number =>
  typeof n === 'number' && Number.isFinite(n) && Math.abs(n) <= limit
export const allowed = (kind: unknown, world: World): kind is string =>
  typeof kind === 'string' && Object.hasOwn(catalog, kind) && (world === 'sci' || !catalog[kind].sci)
export const wireOf = (a: any): Wire | undefined =>
  a && [a.from, a.out, a.to, a.input].every(validId)
    ? { from: a.from, out: a.out, to: a.to, input: a.input }
    : undefined
export function setting(p: Part, v: unknown) {
  const k = catalog[p.kind].knob
  if (!k || typeof v !== 'number' || !Number.isFinite(v)) return p.value
  return Number(Math.min(k[2], Math.max(k[1], k[1] + Math.round((v - k[1]) / k[3]) * k[3])).toFixed(4))
}
export function parse(data: any, world: World): Blueprint | undefined {
  const b = data?.board
  if (
    !Array.isArray(b?.parts) ||
    !Array.isArray(b.wires) ||
    b.parts.length > maxParts ||
    b.wires.length > maxWires
  )
    return
  const board: Board = { parts: [], wires: [] }
  const seen = new Set<number>()
  for (const raw of b.parts) {
    if (
      !validId(raw?.id) ||
      seen.has(raw.id) ||
      !allowed(raw.kind, world) ||
      !coordinate(raw.x) ||
      !coordinate(raw.y)
    )
      return
    const p = make(raw.kind, raw.id, raw.x, raw.y)
    if (catalog[p.kind].toggle && typeof raw.on === 'boolean' && p.kind !== 'button') p.on = raw.on
    p.value = setting(p, raw.value)
    if (raw.mount !== undefined) {
      p.mount = cleanMount(raw.mount)
      if (!p.mount) return
    }
    board.parts.push(p)
    seen.add(p.id)
  }
  if (!supported(board.parts)) return
  for (const raw of b.wires) {
    const w = wireOf(raw)
    if (!w || connectable(board, w) || board.wires.some((q) => w.to === q.to && w.input === q.input)) return
    board.wires.push(w)
  }
  // Station allocates new parts above the largest id. Keep room for a full
  // board of edits after importing a sparse design near the format limit.
  const normalized = board.parts.some((p) => p.id >= idLimit - maxParts)
    ? insert({ parts: [], wires: [] }, board, 1)
    : board
  if (!normalized) return
  return {
    name: tidy(data.name) || 'Untitled build',
    project: available(data.project, world) ? data.project : 'free',
    board: normalized,
  }
}
export function plan(key: string, seed: string): Blueprint {
  const board: Board = key === 'free' || seed === 'blank' ? { parts: [], wires: [] } : projects[key].build()
  if (seed === 'kit' && board.wires.length)
    board.wires.splice(-Math.min(3, Math.ceil(board.wires.length / 3)))
  return { name: key === 'free' ? 'Untitled build' : titles[key], project: key, board }
}
// Keep subassemblies intact when inserting saved or imported boards.
export function insert(base: Board, more: Board, first: number): Board | undefined {
  if (
    base.parts.length + more.parts.length > maxParts ||
    base.wires.length + more.wires.length > maxWires ||
    !more.parts.length
  )
    return
  const ids = new Map(more.parts.map((p, i) => [p.id, i + first]))
  const dy = base.parts.length
    ? Math.max(...base.parts.map((p) => p.y)) + 176 - Math.min(...more.parts.map((p) => p.y))
    : 0
  const ground = (p: Part) => pose(p).parent === undefined
  const offset = base.parts.length
    ? Math.max(...base.parts.filter(ground).map((n) => pose(n).z)) +
      6 -
      Math.min(...more.parts.filter(ground).map((n) => pose(n).z))
    : 0
  const parts = more.parts.map((p) => {
    const q = { ...p, id: ids.get(p.id)!, y: p.y + dy }
    const m = pose(p)
    if (m.parent !== undefined) q.mount = { ...m, parent: ids.get(m.parent) }
    else if (offset) q.mount = { ...m, z: m.z + offset }
    return q
  })
  if (parts.some((p) => p.mount && !cleanMount(p.mount))) return
  if (parts.some((p) => !coordinate(p.y))) return
  const wires = more.wires.map((w) => ({ ...w, from: ids.get(w.from)!, to: ids.get(w.to)! }))
  return { parts: [...base.parts, ...parts], wires: [...base.wires, ...wires] }
}
