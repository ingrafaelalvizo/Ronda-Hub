import type { Part } from './engine'
import { kitMap } from './field/machines'

// Quarter-stud positions are local to a support. The circuit diagram has its
// own coordinates, so tidying a cable route can't move the physical machine.
export type Mount = { x: number; z: number; turn: number; parent?: number }
export const snap = (x: number) => Math.round(x * 4) / 4
export function pose(p: Part): Mount {
  return p.mount ?? { x: snap(p.x / 96), z: snap(p.y / 72), turn: 0 }
}
export const surfaces: Record<string, [number, number, number]> = {
  plate: [8, 4.5, 0.32],
  beam: [4, 0.75, 0.45],
  block: [1.5, 1.5, 1.2],
  car: [9, 5, 1.22],
  flyer: [9, 5, 1.1],
  ...kitMap<[number, number, number]>(() => [9, 5, 1.22]),
}
export function footprint(kind: string): [number, number, number] {
  if (surfaces[kind]) return surfaces[kind]
  if (kind === 'suit') return [3.7, 2.4, 4.8]
  if (kind === 'monitor' || kind === 'display') return [2, 1.4, 1.55]
  return [1.72, 1.45, kind === 'core' || kind === 'camera' ? 1.6 : 1.08]
}
export function cleanMount(v: any): Mount | undefined {
  const coord = (n: unknown) =>
    typeof n === 'number' && Number.isFinite(n) && Math.abs(n) <= 256 && n === snap(n)
  if (
    !coord(v?.x) ||
    !coord(v?.z) ||
    !Number.isInteger(v.turn) ||
    v.turn < 0 ||
    v.turn > 3 ||
    (v.parent !== undefined && (!Number.isSafeInteger(v.parent) || v.parent < 0))
  )
    return
  const { x, z, turn, parent } = v
  return parent !== undefined ? { x, z, turn, parent } : { x, z, turn }
}
export function supported(parts: Part[]) {
  const all = new Map(parts.map((p) => [p.id, p]))
  for (const part of parts) {
    let p = part
    for (let depth = 0; p.mount?.parent !== undefined; depth++) {
      const support = all.get(p.mount.parent)
      if (depth >= 24 || !support || !surfaces[support.kind]) return false
      const [w, d] = surfaces[support.kind]
      if (Math.abs(p.mount.x) > w / 2 || Math.abs(p.mount.z) > d / 2) return false
      p = support
    }
  }
  return true
}
// Compose quarter turns exactly. Used when removing a support or duplicating
// a device so that the new floor position matches the one seen in 3D.
export function absolute(p: Part, parts: Part[]): Mount {
  let { x, z, turn, parent } = pose(p)
  while (parent !== undefined) {
    const q = parts.find((n) => n.id === parent)
    if (!q) break
    const m = pose(q)
    for (let i = 0; i < m.turn; i++) [x, z] = [z, -x]
    x += m.x
    z += m.z
    turn = (turn + m.turn) % 4
    parent = m.parent
  }
  return { x, z, turn }
}
export function fitExample(key: string, parts: Part[]) {
  const base = parts.find((n) => n.kind === 'car' || n.kind === 'flyer')
  const layout: Record<string, number[][]> = {
    car: [
      [-3, -1.5],
      [0, 1.5],
      [-3, 1.5],
      [0, -1.5],
      [3, 1.5],
      [0, 0],
      [3, -1.5],
      [-1.5, 0],
    ],
    flyer: [
      [-3, -1.5],
      [0, -1.5],
      [-3, 1.5],
      [3, -1.5],
      [0, 1.5],
      [0, 0],
      [3, 1.5],
      [-1.5, 0],
    ],
    suit: [
      [-4.5, -1.5],
      [-2, -1.5],
      [-4.5, 1.25],
      [0.5, -1.5],
      [-2, 1.25],
      [3.75, 0],
    ],
    clock: [
      [-3.75, 1.25],
      [3.75, 1.25],
      [1.25, 1.25],
      [-1.25, 1.25],
      [-3.75, -1.5],
      [1, -1.5],
    ],
    alarm: [
      [-3.75, 1.25],
      [-3.75, -1.25],
      [-1.25, -1.25],
      [-1.25, 1.25],
      [1.25, -1.25],
      [1.25, 1.25],
      [3.75, -1.25],
      [3.75, 1.25],
    ],
    core: [
      [-3.75, -1.25],
      [-3.75, 1.25],
      [-1.25, -1.25],
      [-1.25, 1.25],
      [1.25, 0],
      [3.75, -1.25],
      [3.75, 1.25],
    ],
    camera: [
      [-3.75, 0],
      [-1.25, 1.5],
      [-1.25, -1.5],
      [1.25, 1.5],
      [1.25, -1.5],
      [3.75, 0],
    ],
  }
  if (!layout[key]) return
  parts.forEach((p, i) => {
    const [x, z] = layout[key][i]
    p.mount = { x, z, turn: 0 }
    if (base && p !== base) p.mount.parent = base.id
  })
}
export function detached(p: Part, parts: Part[], offset = 0) {
  const at = absolute(p, parts)
  const clamp = (v: number) => Math.min(256, Math.max(-256, v))
  return { ...at, x: clamp(at.x + offset), z: clamp(at.z) }
}
