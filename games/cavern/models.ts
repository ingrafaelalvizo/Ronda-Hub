// Every object in the cave, built from simple solids and merged into one mesh each.
// Vertex color is the paint. The `finish` attribute holds glow and roughness.
import * as T from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { dice } from './cave'
import { minerals, type Item, type Mineral } from './data'

type V3 = [number, number, number]
type Solid = 'box' | 'tube' | 'cone' | 'orb' | 'gem' | 'hex' | 'ring' | 'rock' | 'cap'
export type Bit = { s: Solid; c: number; at: V3; size: V3; turn?: V3; glow?: number; rough?: number }
const rock = (detail: number, seed: number) => {
  const g = new T.IcosahedronGeometry(0.5, detail),
    p = g.getAttribute('position'),
    v = new T.Vector3()
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i)
    const k = 1 + 0.16 * Math.sin(v.x * 9 + seed) + 0.14 * Math.sin(v.y * 11 + seed * 2) + 0.1 * Math.sin(v.z * 13 + seed * 3)
    p.setXYZ(i, v.x * k, v.y * k * 0.85, v.z * k)
  }
  g.computeVertexNormals()
  return g
}
const solids: Record<Solid, () => T.BufferGeometry> = {
  box: () => new T.BoxGeometry(1, 1, 1),
  tube: () => new T.CylinderGeometry(0.5, 0.5, 1, 12),
  cone: () => new T.ConeGeometry(0.5, 1, 9),
  orb: () => new T.IcosahedronGeometry(0.5, 2),
  gem: () => new T.OctahedronGeometry(0.5),
  hex: () => new T.CylinderGeometry(0.28, 0.5, 1, 6),
  ring: () => new T.TorusGeometry(0.5, 0.07, 6, 20),
  rock: () => rock(1, 2),
  cap: () => new T.SphereGeometry(0.5, 14, 6, 0, 6.283, 0, 1.57),
}
const cached = new Map<Solid, T.BufferGeometry>()
const flat: Solid[] = ['gem', 'hex', 'rock']
export function sculpt(bits: Bit[]) {
  const list = bits.map((b) => {
    let g = cached.get(b.s)
    if (!g) {
      g = solids[b.s]()
      if (g.index) g = g.toNonIndexed()
      if (flat.includes(b.s)) g.computeVertexNormals()
      cached.set(b.s, g)
    }
    g = g.clone()
    const m = new T.Matrix4().compose(
      new T.Vector3(...b.at),
      new T.Quaternion().setFromEuler(new T.Euler(...(b.turn ?? [0, 0, 0]), 'YXZ')),
      new T.Vector3(...b.size),
    )
    g.applyMatrix4(m)
    const n = g.getAttribute('position').count,
      c = new T.Color(b.c),
      color = new Float32Array(n * 3),
      finish = new Float32Array(n * 2)
    for (let i = 0; i < n; i++) {
      color.set([c.r, c.g, c.b], i * 3)
      finish.set([b.glow ?? 0, b.rough ?? 0.75], i * 2)
    }
    g.setAttribute('color', new T.BufferAttribute(color, 3))
    g.setAttribute('finish', new T.BufferAttribute(finish, 2))
    g.deleteAttribute('uv')
    return g
  })
  return mergeGeometries(list)!
}
// One material for everything that is painted this way.
export function paint(o: { sides?: T.Side; env?: number } = {}) {
  const m = new T.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0.05, side: o.sides ?? T.FrontSide })
  m.customProgramCacheKey = () => 'cavern-paint'
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 finish; varying vec2 vFinish; varying vec3 vSpot;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFinish = finish; vSpot = position;')
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec2 vFinish; varying vec3 vSpot;
        float grit(vec3 p){ p = fract(p * .3183 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
        float grain(vec3 x){ vec3 i = floor(x), f = fract(x); f = f*f*(3.-2.*f);
          return mix(mix(mix(grit(i), grit(i+vec3(1,0,0)), f.x), mix(grit(i+vec3(0,1,0)), grit(i+vec3(1,1,0)), f.x), f.y),
            mix(mix(grit(i+vec3(0,0,1)), grit(i+vec3(1,0,1)), f.x), mix(grit(i+vec3(0,1,1)), grit(i+vec3(1)), f.x), f.y), f.z); }`,
      )
      .replace('#include <color_fragment>', '#include <color_fragment>\nfloat worn = grain(vSpot * 9.) * .6 + grain(vSpot * 31.) * .4; diffuseColor.rgb *= .62 + worn * .7;')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp(vFinish.y + (worn - .5) * .25, .05, 1.);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vColor.rgb * vFinish.x;')
  }
  return m
}
const bit = (s: Solid, c: number, at: V3, size: V3, turn?: V3, glow?: number, rough?: number): Bit => ({ s, c, at, size, turn, glow, rough })
const wood = 0x6d4c30,
  dark = 0x3c2a1c,
  steel = 0x9aa3ab,
  rust = 0x7c452a,
  bone = 0xcfc4a4,
  cloth = 0x58604a

// ------------------------------------------------------------ cave
const spike = (seed: number, drip: number) => {
  const r = dice(seed),
    pts: T.Vector2[] = []
  for (let i = 0; i <= 9; i++) {
    const u = i / 9
    pts.push(new T.Vector2(Math.max(0.004, (1 - u) ** drip * 0.2 * (1 + (r() - 0.5) * 0.35)), u))
  }
  const g = new T.LatheGeometry(pts, 9).toNonIndexed(),
    p = g.getAttribute('position')
  for (let i = 0; i < p.count; i++) {
    const a = Math.atan2(p.getZ(i), p.getX(i)),
      y = p.getY(i),
      k = 1 + Math.sin(a * 3 + seed + y * 4) * 0.13
    p.setX(i, p.getX(i) * k + Math.sin(y * 3 + seed) * 0.02)
    p.setZ(i, p.getZ(i) * k)
  }
  g.computeVertexNormals()
  g.deleteAttribute('uv')
  const n = p.count
  g.setAttribute('color', new T.BufferAttribute(new Float32Array(n * 3).fill(1), 3))
  const f = new Float32Array(n * 2)
  for (let i = 0; i < n; i++) f.set([0, 0.42], i * 2)
  g.setAttribute('finish', new T.BufferAttribute(f, 2))
  return g
}
const crystal = (c: number, glow: number, seed: number, n = 6, tall = 1) => {
  const r = dice(seed),
    bits: Bit[] = []
  for (let i = 0; i < n; i++) {
    const a = r() * 6.28,
      lean = i ? 0.25 + r() * 0.65 : 0.08,
      h = (i ? 0.2 + r() * 0.26 : 0.52) * tall,
      w = h * (0.28 + r() * 0.16)
    const up = new T.Vector3(Math.sin(lean) * Math.cos(a), Math.cos(lean), Math.sin(lean) * Math.sin(a))
    const e = new T.Euler().setFromQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), up), 'YXZ')
    bits.push(bit('hex', c, [up.x * h * 0.45, up.y * h * 0.45, up.z * h * 0.45], [w, h, w], [e.x, e.y, e.z], glow, 0.12))
  }
  return bits
}
const skeleton = (curled: boolean) => {
  const b: Bit[] = [],
    t = (at: V3, size: V3, turn: V3) => b.push(bit('tube', bone, at, size, turn, 0, 0.85))
  // Lying along z, head towards +z
  b.push(bit('orb', bone, [0, 0.16, 0.72], [0.19, 0.22, 0.24]), bit('box', bone, [0, 0.07, 0.8], [0.12, 0.07, 0.11]))
  b.push(bit('orb', 0x14100c, [-0.045, 0.19, 0.83], [0.05, 0.06, 0.05]), bit('orb', 0x14100c, [0.045, 0.19, 0.83], [0.05, 0.06, 0.05]))
  t([0, 0.1, 0.3], [0.05, 0.62, 0.05], [Math.PI / 2, 0, 0])
  for (let i = 0; i < 6; i++) b.push(bit('ring', bone, [0, 0.12, 0.16 + i * 0.07], [0.3 - Math.abs(i - 3) * 0.03, 0.2, 0.3]))
  b.push(bit('orb', bone, [0, 0.1, -0.03], [0.3, 0.13, 0.18]))
  const k = curled ? 0.9 : 0.2
  for (const s of [-1, 1]) {
    t([s * 0.2, 0.08, 0.34], [0.04, 0.32, 0.04], [1.3, s * 0.7, 0])
    t([s * 0.27, 0.07, 0.62], [0.035, 0.3, 0.035], [1.45, -s * 0.5, 0])
    t([s * 0.13, 0.1, -0.24], [0.05, 0.42, 0.05], [1.45, s * k, 0])
    t([s * (0.15 + k * 0.1), 0.07, -0.62], [0.045, 0.4, 0.045], [1.55, -s * k * 0.6, 0])
    b.push(bit('box', bone, [s * 0.16, 0.06, -0.86], [0.07, 0.07, 0.17]))
  }
  b.push(bit('cap', 0xb8541f, [0, 0.2, 0.74], [0.27, 0.24, 0.3], [0.5, 0, 0], 0, 0.5))
  b.push(bit('box', 0x3e4a38, [0.02, 0.1, 0.2], [0.33, 0.1, 0.42], [0, 0.1, 0]))
  return b
}
export const props: Record<string, () => T.BufferGeometry> = {
  tite: () => spike(3, 1.25),
  mite: () => spike(8, 0.8),
  icicle: () => spike(5, 1),
  boulder: () => sculpt([bit('rock', 0xffffff, [0, 0.1, 0], [1.2, 0.9, 1.1], [0.3, 0.8, 0.1], 0, 0.9), bit('rock', 0xe8e8e8, [0.5, -0.05, 0.3], [0.45, 0.4, 0.5], [1, 0.2, 2], 0, 0.9)]),
  shard: () => sculpt(crystal(0xffffff, 0.55, 11, 7, 1.3)),
  mushroom: () =>
    sculpt(
      [0, 1, 2, 3].flatMap((i) => {
        const a = i * 2.2,
          d = i ? 0.16 + i * 0.03 : 0,
          h = i ? 0.22 + (i % 2) * 0.1 : 0.42,
          x = Math.cos(a) * d,
          z = Math.sin(a) * d
        return [
          bit('tube', 0xbfe9d8, [x, h / 2, z], [0.045, h, 0.045], [0, 0, 0], 0.18),
          bit('cap', 0x3fffc0, [x, h - 0.03, z], [0.16 + h * 0.5, 0.2, 0.16 + h * 0.5], [0.1, a, 0], 0.75, 0.4),
        ]
      }),
    ),
  glowworm: () =>
    sculpt(
      Array.from({ length: 7 }, (_, i) => {
        const r = dice(i + 40),
          h = 0.25 + r() * 0.5,
          x = (r() - 0.5) * 0.7,
          z = (r() - 0.5) * 0.7
        return [bit('tube', 0x86c8ff, [x, h / 2, z], [0.006, h, 0.006], [0, 0, 0], 0.3), bit('orb', 0x59b4ff, [x, h, z], [0.03, 0.03, 0.03], [0, 0, 0], 4), bit('orb', 0x59b4ff, [x, h * 0.6, z], [0.018, 0.018, 0.018], [0, 0, 0], 3)]
      }).flat(),
    ),
  root: () =>
    sculpt(
      Array.from({ length: 6 }, (_, i) => {
        const r = dice(i + 90),
          x = (r() - 0.5) * 0.5,
          z = (r() - 0.5) * 0.5
        return [0, 1, 2].map((k) => bit('tube', 0x4a3423, [x + Math.sin(k * 2 + i) * 0.06, 0.16 + k * 0.3, z + Math.cos(k + i) * 0.05], [0.035 - k * 0.01, 0.34, 0.035 - k * 0.01], [Math.sin(k + i) * 0.25, 0, Math.cos(k * 2 + i) * 0.25]))
      }).flat(),
    ),
  egg: () =>
    sculpt([0, 1, 2, 3, 4].flatMap((i) => [bit('orb', 0xd9dcc0, [Math.cos(i * 1.9) * 0.24 * Math.min(1, i), 0.15, Math.sin(i * 1.9) * 0.24 * Math.min(1, i)], [0.26, 0.34, 0.26], [0.2, i, 0.2], 0.1, 0.35)])),
  frame: () =>
    sculpt([
      bit('box', wood, [-0.86, 0.6, 0], [0.16, 1.5, 0.16], [0, 0.1, 0.05]), bit('box', wood, [0.86, 0.6, 0], [0.16, 1.5, 0.17], [0, 0, -0.05]),
      bit('box', dark, [0, 1.36, 0], [2, 0.17, 0.19], [0, 0, 0.015]), bit('box', wood, [-0.66, 1.2, 0], [0.09, 0.45, 0.09], [0, 0, -0.8]), bit('box', wood, [0.66, 1.2, 0], [0.09, 0.45, 0.09], [0, 0, 0.8]),
    ]),
  rail: () =>
    sculpt([
      ...[-0.42, 0.42].map((x) => bit('box', rust, [x, 0.1, 0], [0.06, 0.1, 3.3], [0, 0, 0], 0, 0.45)),
      ...[-1.3, -0.65, 0, 0.65, 1.3].map((z, i) => bit('box', dark, [0.02 * i - 0.04, 0.03, z], [1.2, 0.08, 0.17], [0, (i - 2) * 0.03, 0])),
    ]),
  cart: () =>
    sculpt([
      bit('box', rust, [0, 0.62, 0], [0.95, 0.06, 1.35], [0, 0, 0], 0, 0.5), bit('box', rust, [-0.5, 0.86, 0], [0.06, 0.55, 1.35], [0, 0, 0.14], 0, 0.5), bit('box', rust, [0.5, 0.86, 0], [0.06, 0.55, 1.35], [0, 0, -0.14], 0, 0.5),
      bit('box', rust, [0, 0.86, 0.68], [1, 0.55, 0.06], [0.14, 0, 0], 0, 0.5), bit('box', rust, [0, 0.86, -0.68], [1, 0.55, 0.06], [-0.14, 0, 0], 0, 0.5), bit('box', dark, [0, 0.45, 0], [0.5, 0.2, 1.1]),
      ...[-1, 1].flatMap((x) => [-0.42, 0.42].map((z) => bit('tube', steel, [x * 0.42, 0.28, z], [0.36, 0.08, 0.36], [0, 0, 1.57], 0, 0.4))),
      ...[0, 1, 2, 3, 4].map((i) => bit('rock', 0x5a5048, [Math.sin(i * 2) * 0.25, 1, Math.cos(i * 2.6) * 0.4], [0.5, 0.45, 0.5], [i, i, 0])),
    ]),
  lantern: () =>
    sculpt([
      bit('tube', rust, [0, 0.04, 0], [0.2, 0.08, 0.2], [0, 0, 0], 0, 0.5), bit('tube', 0xffa347, [0, 0.19, 0], [0.13, 0.2, 0.13], [0, 0, 0], 3.2), bit('tube', rust, [0, 0.33, 0], [0.18, 0.07, 0.18], [0, 0, 0], 0, 0.5),
      bit('ring', steel, [0, 0.42, 0], [0.16, 0.18, 0.16]), ...[0, 1, 2, 3].map((i) => bit('tube', rust, [Math.cos(i * 1.57) * 0.085, 0.19, Math.sin(i * 1.57) * 0.085], [0.012, 0.25, 0.012])),
    ]),
  crate: () =>
    sculpt([
      bit('box', wood, [0, 0.31, 0], [0.74, 0.6, 0.74]), ...[-1, 1].flatMap((x) => [bit('box', dark, [x * 0.37, 0.31, 0], [0.03, 0.62, 0.78]), bit('box', dark, [0, 0.31, x * 0.38], [0.1, 0.62, 0.03])]),
      bit('box', dark, [0, 0.62, 0], [0.8, 0.04, 0.1]), bit('box', dark, [0, 0.62, 0.3], [0.8, 0.04, 0.08]), bit('box', dark, [0, 0.62, -0.3], [0.8, 0.04, 0.08]),
    ]),
  tent: () =>
    sculpt([
      bit('box', 0xa6612b, [-0.5, 0.52, 0], [0.04, 1.35, 2], [0, 0, -0.75], 0, 0.9), bit('box', 0x8f5223, [0.5, 0.5, 0], [0.04, 1.35, 2], [0, 0, 0.78], 0, 0.9), bit('tube', steel, [0, 1.02, 0], [0.04, 2.1, 0.04], [1.57, 0, 0]),
      bit('box', 0x38404a, [0.1, 0.07, 0.1], [0.6, 0.12, 1.7], [0, 0.1, 0]), bit('box', 0x59626e, [0.15, 0.16, 0.8], [0.45, 0.12, 0.3]),
    ]),
  fire: () =>
    sculpt([
      ...[0, 1, 2, 3, 4, 5, 6].map((i) => bit('rock', 0x56504a, [Math.cos(i * 0.9) * 0.4, 0.06, Math.sin(i * 0.9) * 0.4], [0.26, 0.22, 0.26], [i, i, 0])),
      ...[0, 1, 2].map((i) => bit('tube', 0x1c1411, [0, 0.1, 0], [0.09, 0.7, 0.09], [1.45, i * 1.05, 0])), bit('orb', 0xff6a1f, [0, 0.07, 0], [0.42, 0.1, 0.42], [0, 0, 0], 2.4),
    ]),
  helmet: () => sculpt([bit('cap', 0xd8a31e, [0, 0.02, 0], [0.3, 0.3, 0.34], [0.3, 0, 0.3], 0, 0.4), bit('tube', steel, [0.03, 0.12, 0.16], [0.09, 0.05, 0.09], [1.3, 0, 0])]),
  skeleton: () => sculpt(skeleton(false)),
  scattered: () => {
    const r = dice(4)
    return sculpt(skeleton(true).map((b) => ({ ...b, at: [b.at[0] * 1.9 + (r() - 0.5) * 0.25, 0.05 + b.size[1] * 0.1, b.at[2] * 1.1 + (r() - 0.5) * 0.3] as V3, turn: [b.turn?.[0] ? 1.57 : 0, r() * 6, 0] as V3 })))
  },
  page: () => sculpt([bit('box', 0xe6dcc0, [0, 0.015, 0], [0.24, 0.01, 0.32], [0, 0.2, 0.03], 0.06), bit('box', 0xd9cdab, [0.05, 0.028, 0.03], [0.24, 0.008, 0.31], [0.03, -0.25, 0], 0.06), ...[0, 1, 2, 3, 4].map((i) => bit('box', 0x3a3026, [0.05 - (i % 2) * 0.02, 0.034, -0.06 + i * 0.04], [0.16 - (i % 2) * 0.04, 0.004, 0.008], [0, -0.25, 0]))]),
  relic: () => sculpt([bit('tube', 0xc9942c, [0, 0.05, 0], [0.22, 0.1, 0.22], [0, 0, 0], 0.1, 0.25), bit('orb', 0xe0ad3c, [0, 0.24, 0], [0.24, 0.3, 0.2], [0, 0, 0], 0.12, 0.2), bit('gem', 0xff5340, [0, 0.27, 0.1], [0.09, 0.12, 0.05], [0, 0, 0], 2), bit('cone', 0xe0ad3c, [-0.13, 0.4, 0], [0.07, 0.2, 0.07], [0, 0, 0.5], 0.1, 0.2), bit('cone', 0xe0ad3c, [0.13, 0.4, 0], [0.07, 0.2, 0.07], [0, 0, -0.5], 0.1, 0.2)]),
  loot: () => sculpt([bit('box', cloth, [0, 0.16, 0], [0.5, 0.3, 0.3], [0, 0, 0.04], 0, 0.9), bit('orb', cloth, [-0.22, 0.17, 0], [0.24, 0.34, 0.34]), bit('orb', cloth, [0.22, 0.17, 0], [0.24, 0.34, 0.34]), bit('box', 0xd26b2a, [0, 0.33, 0], [0.5, 0.035, 0.08], [0, 0, 0.04]), bit('ring', dark, [0, 0.35, 0], [0.26, 0.2, 0.2]), bit('box', 0xe8e2c8, [0, 0.18, 0.155], [0.14, 0.12, 0.01], [0, 0, 0], 0.25)]),
  anchor: () => sculpt([bit('tube', steel, [0, 0.1, 0], [0.05, 0.28, 0.05], [0.3, 0, 0], 0, 0.3), bit('ring', 0xff7a2a, [0, 0.24, 0.05], [0.15, 0.15, 0.15], [0.3, 0, 0], 0.5)]),
  bug: () => sculpt([bit('orb', 0x17110d, [0, 0.05, -0.03], [0.09, 0.07, 0.12], [0, 0, 0], 0, 0.25), bit('orb', 0x241912, [0, 0.045, 0.05], [0.06, 0.05, 0.07], [0, 0, 0], 0, 0.25), ...[-1, 1].flatMap((s) => [0, 1, 2, 3].map((i) => bit('box', 0x1a120d, [s * 0.075, 0.045, -0.04 + i * 0.03], [0.11, 0.008, 0.008], [0, s * (i - 1.5) * 0.35, s * -0.5])))]),
  cricket: () => sculpt([bit('orb', 0xc9b596, [0, 0.13, 0], [0.13, 0.13, 0.36], [0.15, 0, 0], 0, 0.3), bit('orb', 0xb59f80, [0, 0.14, 0.2], [0.11, 0.12, 0.12]), ...[-1, 1].flatMap((s) => [bit('tube', 0xb59f80, [s * 0.14, 0.2, -0.1], [0.03, 0.32, 0.03], [0.7, 0, s * 0.35]), bit('tube', 0xb59f80, [s * 0.19, 0.16, -0.25], [0.018, 0.36, 0.018], [-0.45, 0, s * 0.1]), bit('tube', 0xb59f80, [s * 0.12, 0.08, 0.1], [0.018, 0.2, 0.018], [0, 0, s * 0.9]), bit('tube', 0xe2d6bd, [s * 0.1, 0.24, 0.48], [0.007, 0.6, 0.007], [1.2, s * 0.35, 0])])]),
  olm: () => sculpt([...Array.from({ length: 9 }, (_, i) => bit('orb', 0xf3c9c2, [0, 0, 0.4 - i * 0.12], [0.13 - i * 0.008, 0.12 - i * 0.008, 0.2], [0, 0, 0], 0.06, 0.2)), bit('box', 0xf0bfb8, [0, 0, 0.56], [0.13, 0.06, 0.18], [0, 0, 0], 0.06, 0.2), ...[-1, 1].flatMap((s) => [bit('cone', 0xff6a6a, [s * 0.1, 0.04, 0.4], [0.06, 0.16, 0.06], [0, 0, -s * 1.2], 0.3), bit('tube', 0xf3c9c2, [s * 0.1, -0.05, 0.28], [0.02, 0.14, 0.02], [0, 0, s * 0.9])])]),
  bat: () => sculpt([bit('orb', 0x1d1613, [0, 0, 0], [0.08, 0.08, 0.14]), bit('box', 0x2a1f1a, [-0.16, 0, 0], [0.28, 0.008, 0.14], [0, 0.2, 0]), bit('box', 0x2a1f1a, [0.16, 0, 0], [0.28, 0.008, 0.14], [0, -0.2, 0])]),
  spider: () =>
    sculpt([
      // Facing +z, up is +y. One unit is the leg span divided by three.
      bit('orb', 0x1d1512, [0, 0.16, -0.55], [0.82, 0.7, 1.05], [-0.15, 0, 0], 0, 0.5), bit('orb', 0x2b1e18, [0, 0.04, 0.12], [0.52, 0.36, 0.62], [0, 0, 0], 0, 0.4),
      ...[0, 1, 2, 3].map((i) => bit('orb', 0x6b4a35, [0, 0.5 - i * 0.05, -0.34 - i * 0.16], [0.26 - i * 0.05, 0.05, 0.11], [0, 0, 0], 0, 0.6)),
      ...[[-0.07, 0.16, 0.4, 0.075], [0.07, 0.16, 0.4, 0.075], [-0.16, 0.14, 0.36, 0.05], [0.16, 0.14, 0.36, 0.05], [-0.08, 0.23, 0.33, 0.04], [0.08, 0.23, 0.33, 0.04], [-0.17, 0.21, 0.28, 0.035], [0.17, 0.21, 0.28, 0.035]].map(([x, y, z, s]) => bit('orb', 0xffe2b0, [x, y, z], [s, s, s], [0, 0, 0], 0.9, 0.05)),
      ...[-1, 1].flatMap((s) => [bit('orb', 0x241813, [s * 0.09, -0.02, 0.46], [0.13, 0.2, 0.15]), bit('cone', 0x0b0807, [s * 0.09, -0.17, 0.5], [0.06, 0.22, 0.06], [3.3, 0, 0], 0, 0.1), bit('tube', 0x33241c, [s * 0.2, 0, 0.52], [0.06, 0.36, 0.06], [1.2, -s * 0.4, 0])]),
      ...Array.from({ length: 26 }, (_, i) => {
        const r = dice(i + 300),
          a = r() * 6.28,
          u = r() * 1.2
        return bit('tube', 0x3a2a20, [Math.cos(a) * 0.4 * Math.cos(u), 0.16 + Math.sin(u) * 0.36, -0.55 + Math.sin(a) * 0.5 * Math.cos(u)], [0.008, 0.2, 0.008], [Math.sin(a) * 0.9, 0, -Math.cos(a) * 0.9])
      }),
    ]),
  segment: () => sculpt([bit('orb', 0x5a2415, [0, 0, 0], [0.46, 0.24, 0.42], [0, 0, 0], 0, 0.22), bit('box', 0x86381d, [0, 0.07, 0], [0.34, 0.08, 0.3], [0, 0, 0], 0, 0.25)]),
  head: () => sculpt([bit('orb', 0x7c2a16, [0, 0.02, 0.05], [0.5, 0.26, 0.5], [0, 0, 0], 0, 0.2), ...[-1, 1].flatMap((s) => [bit('cone', 0x1d0d08, [s * 0.15, -0.02, 0.38], [0.1, 0.34, 0.1], [1.4, -s * 0.5, 0], 0, 0.15), bit('tube', 0xa8502c, [s * 0.16, 0.08, 0.7], [0.022, 0.95, 0.022], [1.35, s * 0.4, 0]), bit('orb', 0xffd9a0, [s * 0.16, 0.1, 0.2], [0.07, 0.07, 0.07], [0, 0, 0], 0.8)])]),
  limb: () => sculpt([bit('tube', 0x261b15, [0, 0.5, 0], [1, 1, 1], [0, 0, 0], 0, 0.45)]),
}

// Metals sit in the rock as nuggets, gems grow out of it.
export const oreShape = (m: Mineral) => {
  const { color, glow } = minerals[m],
    metal = m === 'copper' || m === 'silver' || m === 'gold'
  return sculpt(
    metal
      ? [
          bit('rock', 0x4a433d, [0, 0, 0], [0.62, 0.34, 0.56]),
          ...[0, 1, 2, 3, 4, 5, 6].map((i) => bit('rock', color, [Math.cos(i * 2.4) * 0.17, 0.11 + (i % 3) * 0.03, Math.sin(i * 2.4) * 0.16], [0.2, 0.15, 0.18], [i, i * 2, 0], glow, 0.22)),
        ]
      : [...crystal(color, glow, 21 + color % 9, m === 'star' ? 10 : 7, m === 'star' ? 1.25 : 1), bit('rock', 0x3a3633, [0, -0.05, 0], [0.55, 0.25, 0.55], [0, 0, 0], 0, 0.95)],
  )
}
// ------------------------------------------------------------ gear. Held upright, grip at the origin.
export const gear: Record<Item | 'hands', () => T.BufferGeometry> = {
  hands: () => sculpt([bit('box', 0, [0, -9, 0], [0.001, 0.001, 0.001])]),
  pick: () =>
    sculpt([
      bit('tube', 0x8a5a34, [0, 0.22, 0], [0.036, 0.74, 0.042]), bit('box', 0xc23a22, [0, -0.1, 0], [0.042, 0.12, 0.05]), bit('box', steel, [0, 0.57, 0], [0.07, 0.08, 0.1], [0, 0, 0], 0, 0.3),
      bit('cone', steel, [0, 0.555, 0.2], [0.055, 0.34, 0.05], [1.72, 0, 0], 0, 0.25), bit('box', steel, [0, 0.56, -0.13], [0.05, 0.05, 0.2], [-0.12, 0, 0], 0, 0.3), bit('box', steel, [0, 0.545, -0.24], [0.11, 0.02, 0.09], [-0.2, 0, 0], 0, 0.25),
    ]),
  knife: () => sculpt([bit('box', 0x2a2623, [0, 0, 0], [0.032, 0.13, 0.042]), bit('box', steel, [0, 0.075, 0], [0.04, 0.014, 0.075], [0, 0, 0], 0, 0.3), bit('box', 0xd7dde2, [0, 0.17, 0], [0.008, 0.19, 0.034], [0, 0, 0], 0, 0.15), bit('cone', 0xd7dde2, [0, 0.29, -0.003], [0.008, 0.06, 0.036], [0, 0, 0], 0, 0.15)]),
  rope: () => sculpt([0, 1, 2, 3, 4].map((i) => bit('ring', i % 2 ? 0xe2632a : 0xf0e6d0, [(i - 2) * 0.022, 0.1, 0], [0.27, 0.31, 0.3], [0, 1.57 + (i - 2) * 0.05, 0])).concat(bit('tube', 0xe2632a, [0, 0.1, 0.05], [0.17, 0.05, 0.05], [0, 0, 1.57]))),
  flare: () => sculpt([bit('tube', 0xd02818, [0, 0.08, 0], [0.036, 0.24, 0.036]), bit('tube', 0xf1e6cf, [0, 0.1, 0], [0.038, 0.07, 0.038]), bit('tube', 0x2b2b2b, [0, 0.215, 0], [0.04, 0.03, 0.04])]),
  glow: () => sculpt([bit('tube', 0x7dff6a, [0, 0.06, 0], [0.024, 0.19, 0.024], [0, 0, 0], 2.4), bit('tube', 0x25331f, [0, -0.04, 0], [0.028, 0.03, 0.028])]),
  medkit: () => sculpt([bit('box', 0xe8ece9, [0, 0.07, 0], [0.26, 0.19, 0.1]), bit('box', 0xd42d2d, [0, 0.07, 0.052], [0.045, 0.12, 0.006], [0, 0, 0], 0.2), bit('box', 0xd42d2d, [0, 0.07, 0.052], [0.12, 0.045, 0.006], [0, 0, 0], 0.2), bit('box', 0x30363a, [0, 0.18, 0], [0.1, 0.03, 0.03])]),
  battery: () => sculpt([bit('box', 0x1f2a36, [0, 0.07, 0], [0.11, 0.14, 0.07]), bit('box', 0xffc93c, [0, 0.11, 0], [0.114, 0.045, 0.074], [0, 0, 0], 0.15), bit('tube', steel, [-0.025, 0.15, 0], [0.022, 0.025, 0.022]), bit('tube', steel, [0.025, 0.15, 0], [0.022, 0.025, 0.022])]),
  mask: () => sculpt([bit('orb', 0x242a2e, [0, 0.09, 0], [0.19, 0.21, 0.14], [0, 0, 0], 0, 0.35), bit('box', 0x9fd0dd, [0, 0.14, 0.055], [0.15, 0.065, 0.04], [0, 0, 0], 0.15, 0.05), bit('tube', 0x59626a, [-0.075, 0.03, 0.06], [0.085, 0.055, 0.085], [1.57, -0.5, 0]), bit('tube', 0x59626a, [0.075, 0.03, 0.06], [0.085, 0.055, 0.085], [1.57, 0.5, 0])]),
  filter: () => sculpt([bit('tube', 0x6c757c, [0, 0.05, 0], [0.13, 0.08, 0.13]), bit('tube', 0xff8b3a, [0, 0.06, 0], [0.134, 0.02, 0.134], [0, 0, 0], 0.15), bit('tube', 0x23282c, [0, 0.1, 0], [0.07, 0.03, 0.07])]),
  tank: () => sculpt([bit('tube', 0xe9b71c, [0, 0.15, 0], [0.11, 0.3, 0.11], [0, 0, 0], 0.05, 0.3), bit('orb', 0xe9b71c, [0, 0.3, 0], [0.11, 0.09, 0.11]), bit('tube', steel, [0, 0.36, 0], [0.035, 0.06, 0.035]), bit('box', 0x23282c, [0.03, 0.39, 0], [0.1, 0.03, 0.04])]),
  ration: () => sculpt([bit('box', 0x4b2413, [0, 0.03, 0], [0.13, 0.03, 0.24]), bit('box', 0xa4331f, [0, 0.03, -0.045], [0.136, 0.036, 0.16], [0, 0, 0], 0.05), bit('box', 0xd9dde0, [0, 0.03, 0.045], [0.138, 0.034, 0.03])]),
  dynamite: () => sculpt([...[[-0.03, 0], [0.03, 0], [0, 0.045]].map(([x, z]) => bit('tube', 0xc92b1c, [x, 0.08, z - 0.015], [0.052, 0.26, 0.052])), bit('tube', 0x1b1b1b, [0, 0.1, 0], [0.13, 0.03, 0.12]), bit('tube', 0xe6dcc0, [0, 0.26, 0], [0.01, 0.12, 0.01], [0.3, 0, 0.2])]),
}
// ------------------------------------------------------------ cavers
export const suits = [0xe2702a, 0x2f8fd0, 0xd9b62a, 0xb04ad0, 0x3fae62, 0xd0403a, 0x35b5b0, 0xe58ab0]
export const caver = (i: number) => {
  const c = suits[i % suits.length],
    d = new T.Color(c).multiplyScalar(0.55).getHex(),
    skin = [0xd9a07a, 0x8a5a3c, 0xf0c4a0, 0xb47a52][i % 4],
    strap = 0x23262b
  return {
    torso: sculpt([
      bit('orb', c, [0, 0.3, 0], [0.42, 0.6, 0.28]), bit('box', c, [0, 0.14, 0], [0.33, 0.26, 0.22]), bit('box', strap, [-0.11, 0.3, 0.02], [0.045, 0.5, 0.29]), bit('box', strap, [0.11, 0.3, 0.02], [0.045, 0.5, 0.29]), bit('box', strap, [0, 0.07, 0], [0.37, 0.06, 0.25]),
      bit('box', 0xe8e2b8, [0, 0.34, 0.135], [0.2, 0.035, 0.03], [0, 0, 0], 0.15), bit('box', cloth, [0, 0.33, -0.24], [0.33, 0.48, 0.2]), bit('box', d, [0, 0.52, -0.25], [0.35, 0.1, 0.22]), bit('box', d, [0, 0.24, -0.35], [0.2, 0.2, 0.06]), bit('tube', 0x6a7480, [0, 0.62, -0.25], [0.12, 0.34, 0.12], [0, 0, 1.57]), bit('ring', 0xe2632a, [0.19, 0.27, -0.24], [0.2, 0.26, 0.2], [0, 1.57, 0]),
    ]),
    head: sculpt([
      bit('orb', skin, [0, 0.13, 0.01], [0.2, 0.25, 0.22], [0, 0, 0], 0, 0.6), bit('orb', skin, [0, 0.11, 0.115], [0.045, 0.06, 0.05]), bit('cap', c, [0, 0.16, 0], [0.28, 0.27, 0.31], [0.08, 0, 0], 0, 0.3), bit('tube', c, [0, 0.165, 0.02], [0.3, 0.018, 0.35], [0.08, 0, 0], 0, 0.3),
      bit('box', strap, [0, 0.24, 0.14], [0.08, 0.07, 0.05]), bit('tube', strap, [0, 0.03, 0.02], [0.17, 0.04, 0.17]), ...[-1, 1].flatMap((s) => [bit('orb', 0xf5f2ea, [s * 0.045, 0.145, 0.098], [0.042, 0.034, 0.03]), bit('orb', 0x17130f, [s * 0.045, 0.145, 0.112], [0.02, 0.022, 0.014])]), bit('box', 0x8a4a3a, [0, 0.062, 0.108], [0.05, 0.01, 0.01]),
    ]),
    bulb: sculpt([bit('tube', 0xfff3d2, [0, 0.24, 0.168], [0.062, 0.02, 0.062], [1.57, 0, 0], 7)]),
    mask: sculpt([bit('orb', 0x242a2e, [0, 0.085, 0.085], [0.19, 0.17, 0.13], [0, 0, 0], 0, 0.35), bit('tube', 0x59626a, [-0.07, 0.03, 0.14], [0.08, 0.05, 0.08], [1.57, -0.5, 0]), bit('tube', 0x59626a, [0.07, 0.03, 0.14], [0.08, 0.05, 0.08], [1.57, 0.5, 0])]),
    upper: sculpt([bit('orb', c, [0, 0, 0], [0.15, 0.15, 0.15]), bit('tube', c, [0, -0.13, 0], [0.11, 0.28, 0.11])]),
    lower: sculpt([bit('orb', d, [0, 0, 0], [0.11, 0.11, 0.11]), bit('tube', d, [0, -0.11, 0], [0.09, 0.24, 0.09]), bit('orb', 0x2c2f33, [0, -0.26, 0.01], [0.1, 0.13, 0.11])]),
    thigh: sculpt([bit('orb', c, [0, 0, 0], [0.18, 0.18, 0.18]), bit('tube', c, [0, -0.2, 0], [0.145, 0.42, 0.15])]),
    shin: sculpt([bit('orb', strap, [0, 0, 0.02], [0.15, 0.17, 0.16]), bit('tube', c, [0, -0.19, 0], [0.12, 0.38, 0.125]), bit('box', 0x2b241f, [0, -0.41, 0.045], [0.12, 0.1, 0.28]), bit('tube', 0x2b241f, [0, -0.34, 0], [0.14, 0.14, 0.14])]),
    sleeve: sculpt([bit('tube', c, [0, -0.3, 0], [0.11, 0.42, 0.11]), bit('tube', d, [0, -0.08, 0], [0.1, 0.06, 0.1]), bit('orb', 0x2c2f33, [0, 0, 0], [0.1, 0.13, 0.1]), bit('box', 0x2c2f33, [0.035, 0.03, 0.02], [0.035, 0.07, 0.04], [0, 0, 0.4]), ...[0, 1, 2].map((k) => bit('box', 0x24272b, [0.025 - k * 0.028, 0.045, 0.035], [0.026, 0.06, 0.05]))]),
  }
}
