// Flow fields over a half metre grid. The floor plan never changes, so one cached field serves each goal.
import { blocked, bounds, type P } from './map'

const size = 0.5,
  cols = Math.ceil((bounds.x1 - bounds.x0) / size),
  rows = Math.ceil((bounds.z1 - bounds.z0) / size)
const open = new Uint8Array(cols * rows)
const spot = (k: number): P => ({
  x: bounds.x0 + ((k % cols) + 0.5) * size,
  z: bounds.z0 + (Math.floor(k / cols) + 0.5) * size,
})
for (let k = 0; k < open.length; k++) {
  const p = spot(k)
  open[k] = blocked(p.x, p.z, 0.3) ? 0 : 1
}
function snap(p: P) {
  const i = Math.floor((p.x - bounds.x0) / size),
    j = Math.floor((p.z - bounds.z0) / size)
  let best = -1,
    far = Infinity
  for (let r = 0; r < 6 && best < 0; r++)
    for (let a = -r; a <= r; a++)
      for (let b = -r; b <= r; b++) {
        if (Math.max(Math.abs(a), Math.abs(b)) !== r) continue
        const x = i + a,
          z = j + b
        if (x < 0 || z < 0 || x >= cols || z >= rows || !open[x + z * cols]) continue
        const q = spot(x + z * cols),
          d = Math.hypot(q.x - p.x, q.z - p.z)
        if (d < far) {
          far = d
          best = x + z * cols
        }
      }
  return best
}
const fields = new Map<number, Uint16Array>()
function field(goal: number) {
  const old = fields.get(goal)
  if (old) return old
  if (fields.size > 90) fields.delete(fields.keys().next().value!)
  const far = new Uint16Array(open.length).fill(65535),
    queue = new Int32Array(open.length)
  let head = 0,
    tail = 0
  queue[tail++] = goal
  far[goal] = 0
  while (head < tail) {
    const k = queue[head++],
      i = k % cols
    for (const n of [k - 1, k + 1, k - cols, k + cols]) {
      if (n < 0 || n >= far.length || far[n] !== 65535 || !open[n] || Math.abs((n % cols) - i) > 1) continue
      far[n] = far[k] + 1
      queue[tail++] = n
    }
  }
  fields.set(goal, far)
  return far
}
function sees(a: P, b: P) {
  const d = Math.hypot(b.x - a.x, b.z - a.z),
    n = Math.ceil(d / 0.2)
  for (let i = 1; i <= n; i++)
    if (blocked(a.x + ((b.x - a.x) * i) / n, a.z + ((b.z - a.z) * i) / n, 0.26)) return false
  return true
}
// Farthest visible point along the route, so agents cut corners the way people do.
export function toward(from: P, to: P): P | undefined {
  if (Math.hypot(from.x - to.x, from.z - to.z) < 4 && sees(from, to)) return to
  const goal = snap(to)
  let k = snap(from)
  if (goal < 0 || k < 0) return
  const far = field(goal)
  if (far[k] === 65535) return
  let best = spot(k)
  for (let i = 0; i < 14 && k !== goal; i++) {
    let next = k
    for (const n of [
      k - 1,
      k + 1,
      k - cols,
      k + cols,
      k - 1 - cols,
      k + 1 - cols,
      k - 1 + cols,
      k + 1 + cols,
    ])
      if (n >= 0 && n < far.length && far[n] < far[next] && Math.abs((n % cols) - (k % cols)) <= 1) next = n
    if (next === k) break
    k = next
    const p = spot(k)
    // Always take at least one step, also when squeezed against a corner.
    if (i > 1 && !sees(from, p)) break
    best = p
  }
  return best
}
export function route(from: P, to: P) {
  const a = snap(from),
    b = snap(to)
  if (a < 0 || b < 0) return Infinity
  const d = field(b)[a]
  return d === 65535 ? Infinity : d * size
}
