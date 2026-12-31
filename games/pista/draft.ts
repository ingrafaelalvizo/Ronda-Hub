// The shared track on the workbench. Everybody edits it live and each player undoes only their own changes.
import { compile, validData, validPiece, type Course } from './course'
import {
  decorKinds,
  kinds,
  maxPieces,
  overlap,
  size,
  themes,
  type Decor,
  type Piece,
  type TrackData,
} from './track'
import { chain } from './tracks'

export type Op = { add: Piece[]; del: Piece[]; plant: Decor[]; clear: Decor[] }
export const op = (o: Partial<Op> = {}): Op => ({ add: [], del: [], plant: [], clear: [], ...o })
const samePiece = (a: Piece, b: Piece) =>
  a.x === b.x && a.z === b.z && a.y === b.y && a.k === b.k && a.d === b.d && a.m === b.m
const sameDecor = (a: Decor, b: Decor) => a.x === b.x && a.z === b.z
export const flip = (o: Op): Op => ({ add: o.del, del: o.add, plant: o.clear, clear: o.plant })
export const maxDecor = 60
export const starter = (): TrackData => ({
  v: 1,
  id: 'draft',
  name: 'New track',
  theme: 'meadow',
  pieces: chain('3S C 3S C 5S C 3S C', 13, 20, 0).pieces,
  decor: [],
})
// Applies what still fits and returns the change that really happened, or a reason.
export function apply(t: TrackData, o: Op): Op | string {
  const del = t.pieces.filter((p) => o.del.some((q) => samePiece(p, q))),
    rest = t.pieces.filter((p) => !del.includes(p)),
    add: Piece[] = []
  for (const q of o.add) {
    const p = validPiece(q as unknown as Record<string, unknown>)
    if (!p) return 'That does not fit on the map.'
    if ([...rest, ...add].some((r) => overlap(r, p))) return 'Something is in the way.'
    if (kinds[p.k].start && [...rest, ...add].some((r) => kinds[r.k].start))
      return 'A track needs exactly one start line.'
    add.push(p)
  }
  if (rest.length + add.length > maxPieces) return `A track can have up to ${maxPieces} pieces.`
  const clear = t.decor.filter((p) => o.clear.some((q) => sameDecor(p, q))),
    left = t.decor.filter((p) => !clear.includes(p)),
    plant = o.plant.filter((p) => !left.some((q) => sameDecor(p, q)))
  if (left.length + plant.length > maxDecor) return `A track can have up to ${maxDecor} decorations.`
  if (!del.length && !add.length && !clear.length && !plant.length) return ''
  t.pieces = [...rest, ...add]
  t.decor = [...left, ...plant]
  return { add, del, plant, clear }
}
const int = (v: unknown, hi: number) => typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= hi
const list = (v: unknown, max: number) =>
  Array.isArray(v) && v.length <= max && v.every((q) => q && typeof q === 'object')
    ? (v as Record<string, unknown>[])
    : undefined
export function readOp(d: Record<string, unknown>): Op | undefined {
  const add = list(d.add ?? [], 80),
    del = list(d.del ?? [], maxPieces),
    plant = list(d.plant ?? [], maxDecor),
    clear = list(d.clear ?? [], maxDecor)
  if (!add || !del || !plant || !clear) return
  const decor = (q: Record<string, unknown>) =>
    int(q.k, decorKinds.length - 1) && int(q.x, size * 2 - 1) && int(q.z, size * 2 - 1) && int(q.r, 3)
  if (!plant.every(decor)) return
  const pieces = add.map(validPiece)
  if (pieces.some((p) => !p)) return
  return {
    add: pieces as Piece[],
    del: del as unknown as Piece[],
    plant: plant.map(({ k, x, z, r }) => ({ k, x, z, r }) as Decor),
    clear: clear as unknown as Decor[],
  }
}
// A track with its compiled course, rebuilt only when somebody drives or checks it.
export class Track {
  rev = 1
  built = 0 // revision of the compiled course
  private made?: Course
  constructor(public data: TrackData) {}
  get course() {
    if (this.built !== this.rev) {
      this.made = compile(this.data)
      this.built = this.rev
    }
    return this.made!
  }
  // The last build, good enough to keep driving on while somebody is still editing.
  get current() {
    return this.made ?? this.course
  }
  set(data: TrackData) {
    this.data = data
    this.rev++
  }
}
export { themes, validData }
