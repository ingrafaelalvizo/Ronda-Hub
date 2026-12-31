// Shared chamber document of the sandbox. Every change arrives from untrusted clients.
import { cleanPart, limits, movable, settle, sanitize, type Chamber } from './format'

export const blank = (): Chamber => {
  const w = 40,
    h = 18,
    tiles = Array.from({ length: w * h }, (_, i) => {
      const x = i % w,
        y = Math.floor(i / w)
      return y < 2 || y === h - 1 || !x || x === w - 1 ? (y === 1 && x > 11 && x < 27 ? 2 : 1) : 0
    })
  return sanitize({
    name: 'My chamber',
    w,
    h,
    tiles,
    parts: [
      { k: 'start', x: 3, y: 2 },
      { k: 'exit', x: 35, y: 2 },
      { k: 'cube', x: 8, y: 2 },
    ],
  })!
}
const solo = ['start', 'exit', 'duck', 'crown'] // at most one of each
export class Bench {
  doc = blank()
  proven = false // somebody finished it since the last change
  dirty = true
  private past: string[] = []
  private future: string[] = []
  open(c: Chamber) {
    const doc = sanitize(c)
    if (!doc) return
    this.keep()
    this.doc = doc
    this.touch()
  }
  private keep() {
    this.past.push(JSON.stringify(this.doc))
    if (this.past.length > 40) this.past.shift()
    this.future = []
  }
  private touch() {
    settle(this.doc)
    this.dirty = true
    this.proven = false
  }
  private swap(from: string[], to: string[]) {
    const old = from.pop()
    if (!old) return
    to.push(JSON.stringify(this.doc))
    this.doc = JSON.parse(old)
    this.touch()
  }
  apply(d: Record<string, unknown>) {
    const { doc } = this
    if (d.type === 'undo') return this.swap(this.past, this.future)
    if (d.type === 'redo') return this.swap(this.future, this.past)
    if (d.type === 'clean') return this.open(blank())
    if (d.type === 'name') {
      if (typeof d.name !== 'string') return
      doc.name = sanitize({ ...doc, name: d.name })?.name ?? doc.name
      this.dirty = true
      return
    }
    if (d.type === 'size') {
      const { w, h } = d
      if (![w, h].every((n) => typeof n === 'number' && Number.isInteger(n))) return
      const next = sanitize({
        ...doc,
        w,
        h,
        tiles: Array.from({ length: Math.min(4000, Math.max(0, +w! * +h!)) }, (_, i) =>
          crop(doc, i % +w!, Math.floor(i / +w!), +w!, +h!),
        ),
      })
      if (!next) return
      this.keep()
      this.doc = next
      return this.touch()
    }
    if (d.type === 'paint') {
      if (!Array.isArray(d.cells) || !d.cells.length) return
      if (d.start === true) this.keep()
      for (const c of d.cells.slice(0, 240)) {
        if (!Array.isArray(c)) continue
        const [x, y, t] = c
        if (![x, y, t].every((n) => Number.isInteger(n))) continue
        // The outer wall keeps everybody in the world.
        if (x < 0 || y < 0 || x >= doc.w || y >= doc.h || t < 0 || t > 9) continue
        const edge = !x || !y || x === doc.w - 1 || y === doc.h - 1
        doc.tiles[y * doc.w + x] = edge && t !== 1 && t !== 2 && t !== 3 ? 1 : t
      }
      return this.touch()
    }
    if (d.type === 'put') {
      const p = cleanPart(d.part, doc.w, doc.h)
      if (!p) return
      const crates = doc.parts.filter((q) => movable.includes(q.k)).length
      if (movable.includes(p.k) && crates >= limits.cubes) return
      if (d.fresh !== false) this.keep()
      doc.parts = doc.parts.filter(
        (q) => !(q.x === p.x && q.y === p.y) && !(solo.includes(p.k) && q.k === p.k),
      )
      if (doc.parts.length < limits.parts) doc.parts.push(p)
      return this.touch()
    }
    if (d.type === 'cut') {
      const { x, y } = d
      const hit = doc.parts.findLast((p) => p.x === x && p.y === y)
      if (!hit) return
      this.keep()
      doc.parts = doc.parts.filter((p) => p !== hit)
      this.touch()
    }
  }
}
// Keep the outer wall when the size changes.
const crop = (c: Chamber, x: number, y: number, w: number, h: number) => {
  if (!x || !y || x === w - 1 || y === h - 1) return 1
  return x < c.w - 1 && y < c.h - 1 ? c.tiles[y * c.w + x] : 0
}
