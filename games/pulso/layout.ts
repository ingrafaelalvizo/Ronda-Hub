// The floor plan. Client and server run the same edit function, so building shows on the next frame.
import { K, def, fit, kinds } from './parts'

// Every part covers one tile. `a` and `b` are the tiles its two inputs listen to, or -1.
export type Part = { k: number; r: number; m: number; v: number; a: number; b: number; f?: 1 }
export type Cell = Part | undefined
export type Plan = { w: number; h: number; cells: Cell[] }
export type Rule = { allow: ReadonlySet<number>; can: (cell: number) => boolean }
export type Change = [cell: number, before: Cell, after: Cell]
export type Placed = [cell: number, k: number, r: number, m: number, v: number, a?: number, b?: number]
export type Edit =
  | { t: 'put'; p: Placed[] }
  | { t: 'cut'; c: number[] }
  | { t: 'wire'; from: number; to: number; port: number }
  | { t: 'tune'; c: number; v: number }
  | { t: 'turn'; c: number; r: number; m: number }
  | { t: 'move'; from: number; to: number }
export type Packed = number[] // cell, k, r, m, v, a, b, fixed
export const most = 400 // tiles in one edit
export const reach = 6 // longest tunnel, counted in steps

export const blank = (w: number, h: number): Plan => ({ w, h, cells: Array(w * h).fill(undefined) })
// Directions run clockwise: right, down, left, up.
export function step(p: { w: number; h: number }, c: number, d: number) {
  const x = c % p.w
  if (d === 0) return x < p.w - 1 ? c + 1 : -1
  if (d === 2) return x > 0 ? c - 1 : -1
  if (d === 1) return c + p.w < p.w * p.h ? c + p.w : -1
  return c >= p.w ? c - p.w : -1
}
const int = (v: unknown, lo: number, hi: number) =>
  typeof v === 'number' && Number.isInteger(v) && v >= lo && v <= hi ? v : undefined
const same = (p: Cell, q: Cell) =>
  p === q ||
  (!!p &&
    !!q &&
    p.k === q.k &&
    p.r === q.r &&
    p.m === q.m &&
    p.v === q.v &&
    p.a === q.a &&
    p.b === q.b &&
    p.f === q.f)
export const pack = (c: number, p: Part): Packed => [c, p.k, p.r, p.m, p.v, p.a, p.b, ...(p.f ? [1] : [])]
export const unpack = (l: Packed): Part => ({
  k: l[1],
  r: l[2],
  m: l[3],
  v: l[4],
  a: l[5],
  b: l[6],
  ...(l[7] ? { f: 1 as const } : {}),
})
export function packPlan(plan: Plan, fixed = true) {
  const out: Packed[] = []
  plan.cells.forEach((p, c) => p && (fixed || !p.f) && out.push(pack(c, p)))
  return out
}
export const price = (plan: Plan) => plan.cells.reduce((n, p) => n + (p && !p.f ? def(p.k).cost : 0), 0)

// Apply one edit and report what changed. Bad input is ignored, never thrown.
export function edit(plan: Plan, op: Edit, rule: Rule): Change[] {
  const { cells } = plan,
    size = cells.length,
    before = new Map<number, Cell>()
  const at = (v: unknown) => int(v, 0, size - 1)
  const set = (c: number, p: Cell) => {
    if (!before.has(c)) before.set(c, cells[c])
    cells[c] = p
  }
  const free = (c: number | undefined): c is number => c !== undefined && rule.can(c) && !cells[c]?.f
  const source = (c: number) => !!cells[c] && !!def(cells[c]!.k).out
  if (op.t === 'put' && Array.isArray(op.p)) {
    for (const entry of op.p.slice(0, most)) {
      if (!Array.isArray(entry)) continue
      const c = at(entry[0]),
        k = int(entry[1], 0, kinds.length - 1),
        r = int(entry[2], 0, 3)
      if (k === undefined || r === undefined || !free(c) || !rule.allow.has(k)) continue
      const d = def(k),
        old = cells[c],
        ins = d.ins.length,
        input = (v: unknown, kept: number | undefined, port: number) =>
          ins > port ? (at(v) ?? (v === undefined ? (kept ?? -1) : -1)) : -1
      set(c, {
        k,
        r: d.turns ? r : 0,
        m: d.flips ? (int(entry[3], 0, 1) ?? 0) : 0,
        v: fit(k, int(entry[4], 0, 999) ?? d.start ?? 0),
        a: input(entry[5], old?.a, 0),
        b: input(entry[6], old?.b, 1),
      })
    }
  } else if (op.t === 'cut' && Array.isArray(op.c)) {
    for (const v of op.c.slice(0, size)) {
      const c = at(v)
      if (free(c) && cells[c]) set(c, undefined)
    }
  } else if (op.t === 'wire') {
    const to = at(op.to),
      port = int(op.port, 0, 1),
      from = at(op.from)
    const p = to === undefined ? undefined : cells[to]
    if (to === undefined || !p || port === undefined || !rule.can(to) || def(p.k).ins.length <= port)
      return []
    if (from !== undefined && (!source(from) || !rule.can(from) || from === to)) return []
    set(to, { ...p, [port ? 'b' : 'a']: from ?? -1 })
  } else if (op.t === 'tune') {
    const c = at(op.c),
      v = int(op.v, 0, 999)
    if (free(c) && cells[c] && v !== undefined) set(c, { ...cells[c]!, v: fit(cells[c]!.k, v) })
  } else if (op.t === 'turn') {
    const c = at(op.c),
      r = int(op.r, 0, 3),
      m = int(op.m, 0, 1)
    if (free(c) && cells[c] && r !== undefined && m !== undefined) {
      const d = def(cells[c]!.k)
      set(c, { ...cells[c]!, r: d.turns ? r : 0, m: d.flips ? m : 0 })
    }
  } else if (op.t === 'move') {
    const from = at(op.from),
      to = at(op.to)
    if (free(from) && free(to) && cells[from] && !cells[to]) {
      set(to, cells[from])
      set(from, undefined)
      // Wires follow the part to its new tile.
      cells.forEach((p, c) => {
        if (p && (p.a === from || p.b === from))
          set(c, { ...p, a: p.a === from ? to : p.a, b: p.b === from ? to : p.b })
      })
    }
  }
  if (!before.size) return []
  // Unplug wires that lost their source.
  for (let c = 0; c < size; c++) {
    const p = cells[c]
    if (!p || (p.a < 0 && p.b < 0)) continue
    const a = p.a >= 0 && !source(p.a) ? -1 : p.a,
      b = p.b >= 0 && !source(p.b) ? -1 : p.b
    if (a !== p.a || b !== p.b) set(c, { ...p, a, b })
  }
  return [...before].filter(([c, old]) => !same(old, cells[c])).map(([c, old]) => [c, old, cells[c]])
}
// Restore one side of earlier changes where nobody else has touched the tile since.
export function restore(plan: Plan, changes: readonly Change[], back: boolean): Change[] {
  const out: Change[] = []
  for (const [c, before, after] of changes) {
    const want = back ? before : after
    if (!same(plan.cells[c], back ? after : before) || same(plan.cells[c], want)) continue
    out.push([c, plan.cells[c], want])
    plan.cells[c] = want
  }
  return out
}
// Load a saved plan. Unknown parts and bad numbers are skipped.
export function fill(plan: Plan, saved: unknown, rule: Rule) {
  if (!Array.isArray(saved)) return 0
  const list = saved.filter((l): l is Placed => Array.isArray(l) && l.length >= 5).slice(0, plan.cells.length)
  for (let i = 0; i < list.length; i += most) edit(plan, { t: 'put', p: list.slice(i, i + most) }, rule)
  // Wires need every source in place, so they go last.
  for (const l of list)
    for (const port of [0, 1]) {
      const from = l[5 + port]
      if (typeof from === 'number' && from >= 0) edit(plan, { t: 'wire', from, to: l[0], port }, rule)
    }
  return list.length
}
// Tiles from one corner to another, longer leg first, without repeating the start.
export function route(w: number, from: number, to: number) {
  let x = from % w,
    y = Math.floor(from / w)
  const tx = to % w,
    ty = Math.floor(to / w),
    out: number[] = [],
    wide = Math.abs(tx - x) >= Math.abs(ty - y)
  const across = () => {
    while (x !== tx) out.push(y * w + (x += Math.sign(tx - x)))
  }
  const along = () => {
    while (y !== ty) out.push((y += Math.sign(ty - y)) * w + x)
  }
  if (wide) across()
  along()
  across()
  return out
}
export const heading = (w: number, from: number, to: number) =>
  to === from + 1 ? 0 : to === from + w ? 1 : to === from - 1 ? 2 : 3
// Tunnel partners along each line. `exit[c]` is the way out for a way in, `entry[c]` the reverse.
export function tunnels(plan: Plan) {
  const exit = new Map<number, number>(),
    entry = new Map<number, number>()
  for (let d = 0; d < 4; d++) {
    const list = plan.cells.flatMap((p, c) => (p?.k === K.tunnel && p.r === d ? [c] : []))
    if (d > 1) list.reverse()
    for (const c of list) {
      if (entry.has(c)) continue
      for (let n = 1, t = step(plan, c, d); n <= reach && t >= 0; n++, t = step(plan, t, d)) {
        const p = plan.cells[t]
        if (p?.k !== K.tunnel || p.r !== d) continue
        exit.set(c, t)
        entry.set(t, c)
        break
      }
    }
  }
  return { exit, entry }
}
