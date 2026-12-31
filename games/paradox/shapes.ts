// Small modelling helpers. Every part lands in one merged geometry with vertex colors.
import * as T from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

export type Piece = T.BufferGeometry
const tint = (g: T.BufferGeometry, color: number) => {
  const c = new T.Color(color),
    n = g.getAttribute('position').count,
    a = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) c.toArray(a, i * 3)
  g.setAttribute('color', new T.BufferAttribute(a, 3))
  return g
}
type Place = {
  at?: [number, number, number]
  turn?: [number, number, number]
  size?: [number, number, number]
}
const matrix = new T.Matrix4(),
  spin = new T.Quaternion(),
  euler = new T.Euler()
export function put(
  g: T.BufferGeometry,
  color: number,
  { at = [0, 0, 0], turn = [0, 0, 0], size = [1, 1, 1] }: Place = {},
) {
  spin.setFromEuler(euler.set(...turn))
  g.applyMatrix4(matrix.compose(new T.Vector3(...at), spin, new T.Vector3(...size)))
  return tint(g.index ? g.toNonIndexed() : g, color)
}
export function fuse(list: Piece[]) {
  for (const g of list)
    for (const k of Object.keys(g.attributes))
      if (!['position', 'normal', 'uv', 'color'].includes(k)) g.deleteAttribute(k)
  const out = mergeGeometries(list)!
  for (const g of list) g.dispose()
  return out
}
// Box with rounded edges.
export function slab(w: number, h: number, d: number, r = 0.05, detail = 2) {
  const n = detail * 2 + 1,
    g = new T.BoxGeometry(1, 1, 1, n, n, n).toNonIndexed(),
    pos = g.getAttribute('position') as T.BufferAttribute,
    nor = g.getAttribute('normal') as T.BufferAttribute
  r = Math.min(r, w / 2, h / 2, d / 2)
  const half = new T.Vector3(w / 2 - r, h / 2 - r, d / 2 - r),
    p = new T.Vector3(),
    q = new T.Vector3()
  for (let i = 0; i < pos.count; i++) {
    p.fromBufferAttribute(pos, i)
    q.set(
      p.x - Math.sign(p.x) * (0.5 / n),
      p.y - Math.sign(p.y) * (0.5 / n),
      p.z - Math.sign(p.z) * (0.5 / n),
    ).normalize()
    pos.setXYZ(
      i,
      half.x * Math.sign(p.x) + q.x * r,
      half.y * Math.sign(p.y) + q.y * r,
      half.z * Math.sign(p.z) + q.z * r,
    )
    nor.setXYZ(i, q.x, q.y, q.z)
  }
  return g
}
export const ball = (r: number, w = 20, h = 14) => new T.SphereGeometry(r, w, h)
export const rod = (r: number, h: number, sides = 16, top = r) => new T.CylinderGeometry(top, r, h, sides)
export const hoop = (r: number, t: number, sides = 32) => new T.TorusGeometry(r, t, 10, sides)
export const pill = (r: number, l: number) => new T.CapsuleGeometry(r, l, 5, 12)
