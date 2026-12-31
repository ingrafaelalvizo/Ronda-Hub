// Shortest walk to the cup over solid ground. Aims the camera and the first suggestion.
import { floor, holes, inBox } from './green'
export type Spot = { x: number; z: number }
const gap = 0.5,
  cache = new Map<number, Map<number, number>>(),
  key = (i: number, j: number) => (i + 64) * 256 + j + 128
function field(n: number) {
  let f = cache.get(n)
  if (f) return f
  f = new Map()
  const h = holes[n],
    solid = (i: number, j: number) => {
      const x = i * gap,
        z = j * gap
      return (
        floor(h, x, z, 0) &&
        !h.blocks.some((b) => inBox(b, x, z, 0.2)) &&
        !h.zones.some((q) => q.k === 'void' && q.box && inBox(q.box, x, z, 0.1))
      )
    }
  let edge = [[Math.round(h.x / gap), Math.round(h.z / gap)]]
  f.set(key(edge[0][0], edge[0][1]), 0)
  for (let d = 1; edge.length && d < 400; d++) {
    const next: number[][] = []
    for (const [i, j] of edge)
      for (const [a, b] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
        [1, 1],
        [-1, 1],
        [1, -1],
        [-1, -1],
      ]) {
        const k = key(i + a, j + b)
        if (f.has(k) || !solid(i + a, j + b)) continue
        f.set(k, d)
        next.push([i + a, j + b])
      }
    edge = next
  }
  cache.set(n, f)
  return f
}
export function way(n: number, from: Spot): Spot[] {
  const f = field(n),
    h = holes[n]
  let i = Math.round(from.x / gap),
    j = Math.round(from.z / gap),
    d = f.get(key(i, j))
  if (d === undefined) return [from, { x: h.x, z: h.z }]
  const out = [from]
  while (d > 0) {
    let best: [number, number, number] | undefined
    for (const [a, b] of [
      [0, -1],
      [1, 0],
      [-1, 0],
      [0, 1],
      [1, -1],
      [-1, -1],
      [1, 1],
      [-1, 1],
    ]) {
      const v = f.get(key(i + a, j + b))
      if (v !== undefined && v < d && (!best || v < best[2])) best = [i + a, j + b, v]
    }
    if (!best) break
    ;[i, j, d] = best
    out.push({ x: i * gap, z: j * gap })
  }
  out.push({ x: h.x, z: h.z })
  return out
}
// Bearing toward a point a few steps along the walk
export function heading(n: number, from: Spot) {
  const list = way(n, from),
    p = list[Math.min(list.length - 1, 11)]
  return Math.atan2(p.x - from.x, from.z - p.z)
}
