// Loose rock: stalactites, stalagmites, icicles and boulders. Everything else is sculpted in `bake/`.
import * as T from 'three'
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { dice, noise } from './cave'

export const suits = [0xe2702a, 0x2f8fd0, 0xd9b62a, 0xb04ad0, 0x3fae62, 0xd0403a, 0x35b5b0, 0xe58ab0]
const finish = (g: T.BufferGeometry) => {
  g.deleteAttribute('uv')
  g.deleteAttribute('normal')
  const m = mergeVertices(g, 1e-5)
  m.computeVertexNormals()
  m.setAttribute(
    'color',
    new T.BufferAttribute(new Float32Array(m.getAttribute('position').count * 3).fill(1), 3),
  )
  return m
}
// Stone that grew drop by drop, from y = 0 in the roof to the tip at y = 1.
const spike = (
  seed: number,
  thin: number,
  far: number,
  o: { ring?: number; foot?: number; blunt?: number } = {},
) => {
  const rows = [17, 9, 5][far],
    cut = [12, 8, 6][far],
    { ring = 0.09, foot = 0.12, blunt = 0 } = o,
    r = dice(seed),
    bend = [r() * 6.28, (r() - 0.5) * 0.09],
    flute = 2 + Math.floor(r() * 3),
    g = new T.CylinderGeometry(1, 1, 1, cut, rows, true),
    p = g.getAttribute('position')
  for (let i = 0; i < p.count; i++) {
    const u = (p.getY(i) + 0.5) ** 1.15,
      a = Math.atan2(p.getZ(i), p.getX(i)),
      c = Math.cos(a),
      s = Math.sin(a),
      // Every few centimetres the water changed its mind
      bands = (noise(u * 9, seed, 0) * 0.6 + noise(u * 23, seed, 4) * 0.4) * ring * 2,
      lumps = noise(c * 1.3 + seed, u * 5, s * 1.3) * 0.22 + noise(c * 2.6, u * 13 + seed, s * 2.6) * 0.1,
      fold = Math.cos(a * flute + u * 2.4 + seed) * 0.11 * (1 - u)
    let k =
      ((1 - u) ** thin * (0.19 - blunt * 0.02) + blunt * 0.07 * Math.sqrt(Math.max(0, 1 - u ** 6))) *
      (1 + bands + lumps + fold)
    // The root spreads out over the rock
    k += foot * Math.max(0, 1 - u * 8) ** 2.2 * (1 + lumps * 2)
    const lean = Math.sin(u * 3) * bend[1]
    p.setXYZ(
      i,
      c * Math.max(0.003, k) + Math.cos(bend[0]) * lean,
      u - (u < 0.01 ? 0.05 : 0),
      s * Math.max(0.003, k) + Math.sin(bend[0]) * lean,
    )
  }
  return finish(g)
}
// A block that broke off: flat faces, rounded edges, a rough skin.
const block = (seed: number, far: number) => {
  const r = dice(seed),
    planes = Array.from({ length: 15 }, () => {
      const n = new T.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).normalize()
      return { n, d: (0.4 + r() * 0.2) * (1 - Math.abs(n.y) * 0.24) }
    }),
    g = new T.IcosahedronGeometry(1, [11, 5, 2][far]),
    p = g.getAttribute('position'),
    v = new T.Vector3()
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize()
    let sum = 0
    for (const o of planes) sum += (Math.max(0, v.dot(o.n)) / o.d) ** 15
    const rough =
      noise(v.x * 3 + seed, v.y * 3, v.z * 3) * 0.07 +
      noise(v.x * 8, v.y * 8 + seed, v.z * 8) * 0.035 +
      noise(v.x * 19, v.y * 19, v.z * 19 + seed) * 0.014
    v.multiplyScalar(Math.max(sum, 1e-4) ** (-1 / 15) * (1 + rough))
    p.setXYZ(i, v.x * 1.15, v.y + 0.12, v.z)
  }
  return finish(g)
}
// 0 is the full shape, 2 the lightest.
const shapes: Record<string, (far: number) => T.BufferGeometry> = {
  tite0: (f) => spike(3, 1.25, f),
  tite1: (f) => spike(11, 0.75, f, { ring: 0.08, foot: 0.07 }),
  tite2: (f) => spike(23, 1.9, f, { ring: 0.06, foot: 0.2 }),
  mite0: (f) => spike(8, 0.62, f, { ring: 0.09, foot: 0.14, blunt: 0.5 }),
  mite1: (f) => spike(17, 0.9, f, { ring: 0.08, foot: 0.2, blunt: 1 }),
  icicle: (f) => spike(5, 1, f, { ring: 0.05, foot: 0.06 }),
  boulder0: (f) => block(4, f),
  boulder1: (f) => block(19, f),
}
const made = new Map<string, T.BufferGeometry>()
export const rock = (kind: string, far = 0) => {
  const key = kind + far
  let g = made.get(key)
  if (!g) {
    made.set(key, (g = shapes[kind](far)))
    g.computeBoundingSphere()
  }
  return g
}
// Loose rock comes in a few shapes.
export const variants: Record<string, number> = { tite: 3, mite: 2, boulder: 2 }
