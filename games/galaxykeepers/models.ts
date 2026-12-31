// Creatures, weapons and loot. Geometry is built once per kind and shared by every copy.
import * as T from 'three'
import { Clay, clayMaterial, solid, type ClayMaterial, type Finish } from './clay'
import { loft, sweep } from './sculpt'
import { beast, stir } from './beasts'
import { makeHunter, moveHunter } from './hunters'
import { items, type MobId, type WeaponId } from './data'

const cache = new Map<string, T.BufferGeometry>()
const fullGeometry = new WeakMap<T.BufferGeometry, T.BufferGeometry>()
const reduced = new WeakSet<T.Object3D>()

// At a distance a 2 cm patch of a limb covers only a few pixels. Collapse
// triangles within those patches while keeping the original vertex buffers,
// paint and articulated joints. All copies of one limb share the new index.
function distantGeometry(g: T.BufferGeometry) {
  if (!g.index || g.index.count < 1800 || !g.userData.shared) return g
  const key = 'lod/' + g.id
  const found = cache.get(key)
  if (found) return found
  const p = g.getAttribute('position'),
    grid = new Map<number, number>()
  const remap = new Uint32Array(p.count)
  for (let i = 0; i < p.count; i++) {
    const cell =
      Math.round(p.getX(i) * 50) + 1024 * (Math.round(p.getY(i) * 50) + 1024 * Math.round(p.getZ(i) * 50))
    const n = grid.get(cell)
    if (n === undefined) grid.set(cell, i)
    remap[i] = n ?? i
  }
  const indices: number[] = [],
    source = g.index.array
  for (let i = 0; i < source.length; i += 3) {
    const a = remap[source[i]],
      b = remap[source[i + 1]],
      c = remap[source[i + 2]]
    if (a !== b && b !== c && a !== c) indices.push(a, b, c)
  }
  if (!indices.length || indices.length > source.length * 0.85) {
    cache.set(key, g)
    return g
  }
  const coarse = new T.BufferGeometry()
  for (const [name, attribute] of Object.entries(g.attributes)) coarse.setAttribute(name, attribute)
  coarse.setIndex(indices)
  if (!g.boundingSphere) g.computeBoundingSphere()
  coarse.boundingSphere = g.boundingSphere
  coarse.userData.shared = true
  fullGeometry.set(coarse, g)
  cache.set(key, coarse)
  return coarse
}

export function actorDetail(root: T.Object3D, distance: number, threshold: number) {
  const was = reduced.has(root),
    far = distance > threshold + (was ? -0.45 : 0.45)
  if (was === far) return
  if (far) reduced.add(root)
  else reduced.delete(root)
  root.traverse((o) => {
    if (!(o instanceof T.Mesh)) return
    o.geometry = far ? distantGeometry(o.geometry) : (fullGeometry.get(o.geometry) ?? o.geometry)
  })
}
export const shape = (key: string, draw: (c: Clay) => void) => {
  let g = cache.get(key)
  if (!g) {
    const c = new Clay()
    draw(c)
    g = c.build()
    g.userData.shared = true
    cache.set(key, g)
  }
  return g
}
export const joint = (parent: T.Object3D, x: number, y: number, z: number) => {
  const g = new T.Group()
  g.position.set(x, y, z)
  parent.add(g)
  return g
}
const metal: Finish = { metal: 0.85, rough: 0.35 },
  cloth: Finish = { rough: 0.9 },
  skinny: Finish = { rough: 0.55 }

// ---- Weapons ---- Grip at the origin, muzzle toward -z.
export const muzzle: Record<WeaponId, number> = {
  bat: 0,
  stick: 0,
  blasters: 0.42,
  zapper: 0.34,
  scatter: 0.72,
  arc: 0.86,
  sword: 0,
  knife: 0,
  axe: 0,
  none: 0,
}
export function weapon(kind: WeaponId, level: number, material: T.Material) {
  const glow = [0x67d8ff, 0x67d8ff, 0x8dff8a, 0xffc94d, 0xff6bd6][level] ?? 0x67d8ff
  const g = shape('w/' + kind + level, (c) => {
    const lit = { glow: 2.4 + level * 0.5 }
    if (kind === 'bat' || kind === 'stick') {
      const bat = kind === 'bat',
        wood = bat ? 0xc18b5a : 0x966039,
        axis: [number, number, number] = [Math.PI / 2, 0, 0]
      c.tube(wood, 0, 0, -0.18, 0.047, 0.66, bat ? 0.076 : 0.052, { rot: axis, ...cloth })
      if (bat) {
        c.tube(wood, 0, 0, -0.65, 0.081, 0.45, 0.105, { rot: axis, ...cloth })
        c.ball(wood, 0, 0, -0.89, 0.104, 0.104, 0.095)
        for (const z of [-0.65, -0.68]) c.tube(0x9f3128, 0, 0, z, 0.099, 0.018, 0.099, { rot: axis })
        c.tube(wood, 0, 0, 0.15, 0.071, 0.03, 0.071, { rot: axis })
      } else {
        c.limb(wood, [0, 0, -0.48], [-0.048, 0, -0.82], 0.034, 0.026)
        c.limb(wood, [-0.028, 0, -0.64], [0.075, 0.015, -0.72], 0.024, 0.013)
      }
      for (let j = 0; j < 8; j++)
        c.tube(j % 2 ? 0x303639 : 0x454b50, 0, 0, 0.11 - 0.033 * j, 0.058, 0.033, 0.058, { rot: axis })
    } else if (kind === 'blasters') {
      c.box(0x4b4f59, 0, 0.05, -0.12, 0.07, 0.1, 0.34, metal)
      c.box(0xb9402f, 0, 0.115, -0.1, 0.055, 0.035, 0.26, { rough: 0.4, metal: 0.4 })
      for (const x of [-0.022, 0.022])
        c.tube(0x8d939f, x, 0.055, -0.34, 0.034, 0.16, 0.034, { ...metal, rot: [Math.PI / 2, 0, 0] })
      c.box(glow, 0, 0.06, -0.24, 0.076, 0.022, 0.1, lit)
      c.box(0x2c2421, 0, -0.06, 0, 0.05, 0.16, 0.07, { rot: [0.25, 0, 0], ...cloth })
      c.ring(0x4b4f59, 0, -0.02, -0.08, 0.035, 0.008, { ...metal, rot: [0, Math.PI / 2, 0] })
    } else if (kind === 'zapper') {
      c.box(0x7c6a4d, 0, 0.05, -0.08, 0.08, 0.1, 0.24, { rough: 0.6, metal: 0.3 })
      c.tube(0xc98a3d, 0, 0.06, -0.26, 0.05, 0.16, 0.05, { ...metal, rot: [Math.PI / 2, 0, 0] })
      for (let i = 0; i < 3; i++) c.ring(glow, 0, 0.06, -0.21 - i * 0.05, 0.036, 0.007, lit)
      c.box(0x2c2421, 0, -0.05, 0, 0.05, 0.13, 0.06, cloth)
      c.limb(0xd6533b, [0.03, 0.1, 0], [0.04, 0.09, -0.18], 0.008)
    } else if (kind === 'scatter') {
      c.box(0x5a4632, 0, 0, 0.14, 0.07, 0.12, 0.3, { rot: [0.2, 0, 0], ...cloth })
      c.box(0x3c4149, 0, 0.06, -0.12, 0.13, 0.14, 0.36, metal)
      for (const x of [-0.045, 0.045])
        c.tube(0x7b8089, x, 0.07, -0.5, 0.075, 0.46, 0.075, { ...metal, rot: [Math.PI / 2, 0, 0] })
      c.box(0xd88a2e, 0, -0.02, -0.42, 0.12, 0.07, 0.2, { rough: 0.5 })
      c.box(glow, 0, 0.135, -0.14, 0.05, 0.015, 0.24, lit)
    } else if (kind === 'arc') {
      c.box(0x39414f, 0, 0.04, -0.06, 0.09, 0.13, 0.5, metal)
      c.box(0x2a2d35, 0, -0.02, 0.24, 0.06, 0.13, 0.2, cloth)
      for (const s of [-1, 1])
        c.limb(0x9aa3b2, [s * 0.05, 0.05, -0.3], [s * 0.035, 0.07, -0.84], 0.014, 0.008, metal)
      for (let i = 0; i < 4; i++) c.ring(glow, 0, 0.06, -0.38 - i * 0.11, 0.05 - i * 0.004, 0.009, lit)
      c.ball(glow, 0, 0.12, 0.02, 0.09, 0.09, 0.15, lit)
    } else if (kind === 'sword') {
      c.tube(0x2b2320, 0, 0, 0.02, 0.036, 0.2, 0.036, { rot: [Math.PI / 2, 0, 0], ...cloth })
      c.box(0xc8a24c, 0, 0, -0.1, 0.17, 0.035, 0.05, metal)
      c.box(0xd5dbe6, 0, 0, -0.52, 0.07, 0.014, 0.8, { metal: 0.9, rough: 0.18, bevel: 0.006 })
      c.box(0xd5dbe6, 0, 0, -0.95, 0.05, 0.012, 0.1, {
        metal: 0.9,
        rough: 0.18,
        rot: [0, Math.PI / 4, 0],
        bevel: 0.004,
      })
      c.box(level > 1 ? glow : 0x7f8896, 0, 0.001, -0.5, 0.014, 0.018, 0.7, level > 1 ? lit : metal)
      c.ball(0x4fc26b, 0, 0, 0.13, 0.05, 0.05, 0.05, { glow: 0.8 })
    } else if (kind === 'knife') {
      c.tube(0x3a2a22, 0, 0, 0.03, 0.04, 0.15, 0.04, { rot: [Math.PI / 2, 0, 0], ...cloth })
      c.box(0x8b2f2a, 0, 0, -0.06, 0.09, 0.03, 0.025, metal)
      c.box(0xcfd5df, 0, 0.01, -0.22, 0.016, 0.06, 0.3, { metal: 0.9, rough: 0.2, bevel: 0.006 })
      c.box(0xcfd5df, 0, 0.0, -0.385, 0.012, 0.035, 0.07, { metal: 0.9, rough: 0.2, bevel: 0.004 })
      if (level > 1) c.box(glow, 0, 0.034, -0.22, 0.018, 0.01, 0.27, lit)
    } else if (kind === 'axe') {
      c.tube(0x54402f, 0, 0, -0.26, 0.045, 0.95, 0.045, { rot: [Math.PI / 2, 0, 0], ...cloth })
      c.box(0x474d59, 0, 0.02, -0.66, 0.06, 0.16, 0.16, metal)
      c.box(glow, 0, 0.17, -0.67, 0.03, 0.18, 0.28, { ...lit, bevel: 0.012 })
      c.box(0x474d59, 0, -0.1, -0.66, 0.05, 0.1, 0.09, metal)
    }
  })
  const m = new T.Mesh(g, material)
  m.castShadow = true
  return m
}

// ---- Creatures ----
export type Monster = {
  root: T.Group
  body: T.Group
  head: T.Group
  limbs: T.Group[]
  lows: T.Group[]
  bits: T.Group[]
  material: ClayMaterial
  kind: MobId
  elite: boolean
  ghost: T.Mesh[]
  a: { phase: number; x: number; z: number; speed: number; flash: number; last: number }
}
const gilt: [number, number, number] = [1.35, 1.1, 0.72]
export const part = (m: { material: T.Material }, parent: T.Object3D, key: string, draw: (c: Clay) => void) =>
  solid(parent, shape('m/' + key, draw), m.material)
export function monster(kind: MobId, elite: boolean): Monster {
  const material = clayMaterial({
    rim: elite ? 1.1 : 0.3,
    rimColor: elite ? 0xffc34d : 0x9fb7ff,
    detail: 0.7,
  })
  if (elite) material.userData.tint.value.setRGB(...gilt)
  const root = new T.Group(),
    size = joint(root, 0, 0, 0),
    m: Monster = {
      root,
      body: joint(size, 0, 0, 0),
      head: new T.Group(),
      limbs: [],
      lows: [],
      bits: [],
      material,
      kind,
      elite,
      ghost: [],
      a: { phase: Math.random() * 9, x: 0, z: 0, speed: 0, flash: 0, last: 1 },
    }
  if (elite) size.scale.setScalar(1.35)
  const { body } = m
  const wet: Finish = { rough: 0.28 }
  if (kind === 'shade' || kind === 'skinner' || kind === 'moth') beast(m)
  else if (kind === 'hart' || kind === 'bearer' || kind === 'widow') makeHunter(m)
  else if (kind === 'skitter') {
    body.position.y = 0.42
    part(m, body, 'skit/body', (c) => {
      c.ball(0x3b2f3d, 0, 0.02, 0.18, 0.5, 0.38, 0.66, wet)
      for (let i = 0; i < 4; i++)
        c.ball(0x5b4356, 0, 0.17 - i * 0.02, 0.02 + i * 0.14, 0.32 - i * 0.04, 0.12, 0.13, { rough: 0.4 })
      for (let i = 0; i < 5; i++)
        c.cone(0xc98f64, (i - 2) * 0.07, 0.24 - Math.abs(i - 2) * 0.03, 0.2, 0.05, 0.18, 0.05, {
          rot: [0.5, 0, (i - 2) * -0.25],
        })
    })
    m.head = joint(body, 0, 0.02, -0.18)
    part(m, m.head, 'skit/head', (c) => {
      c.ball(0x4a3848, 0, 0, -0.08, 0.32, 0.25, 0.34, wet)
      for (const [x, y, r] of [
        [0.07, 0.07, 0.07],
        [-0.07, 0.07, 0.07],
        [0.12, 0.02, 0.045],
        [-0.12, 0.02, 0.045],
      ])
        c.ball(0xff5a2e, x, y, -0.21, r, r, r, { glow: 3.2 })
      for (const s of [-1, 1])
        c.limb(0xc98f64, [s * 0.08, -0.05, -0.2], [s * 0.025, -0.12, -0.34], 0.03, 0.006)
    })
    for (let i = 0; i < 6; i++) {
      const s = i % 2 ? 1 : -1,
        up = joint(body, s * 0.16, 0.02, -0.12 + Math.floor(i / 2) * 0.2)
      part(m, up, 'skit/up' + s, (c) => c.limb(0x4a3848, [0, 0, 0], [s * 0.32, 0.24, 0], 0.045, 0.03, wet))
      const low = joint(up, s * 0.32, 0.24, 0)
      part(m, low, 'skit/low' + s, (c) => c.limb(0x2c222d, [0, 0, 0], [s * 0.2, -0.66, 0], 0.032, 0.008, wet))
      m.limbs.push(up)
      m.lows.push(low)
    }
  } else if (kind === 'brute') {
    const fur: Finish = { rough: 0.92 },
      horn: Finish = { rough: 0.4 },
      coat = (a: number, y: number) =>
        Math.sin(a * 9 + y * 13) + Math.sin(a * 4 - y * 21) > 1.1
          ? 0x35241d
          : Math.cos(a) > 0.55
            ? 0x7d6152
            : 0x4d362c,
      shaggy = (a: number, y: number) => Math.sin(a * 13 + y * 17) * 0.018 + Math.sin(a * 5 - y * 9) * 0.03
    body.position.y = 1.25
    part(m, body, 'brute/body', (c) => {
      // Knuckle walker: huge shoulders falling to narrow hips.
      loft(
        c,
        [
          { y: -0.62, w: 0.36, d: 0.34 },
          { y: -0.3, w: 0.52, d: 0.47 },
          { y: 0.1, w: 0.62, d: 0.55 },
          { y: 0.55, w: 0.86, d: 0.62 },
          { y: 0.9, w: 0.7, d: 0.52 },
          { y: 1.12, w: 0.36, d: 0.32 },
        ],
        { color: coat, ...fur, seg: 38, sub: 6, round: [0.8, 0.8], bump: shaggy },
        [0, -0.02, 0.3],
        [-0.72, 0, 0],
      )
      // Chipped plates along the back and a mane between them.
      for (let i = 0; i < 6; i++)
        loft(
          c,
          [
            { y: 0, w: 0.36 - i * 0.03, d: 0.15 },
            { y: 0.12, w: 0.27 - i * 0.025, d: 0.1 },
            { y: 0.25, w: 0.07, d: 0.03 },
          ],
          {
            color: 0x55504a,
            rough: 0.5,
            seg: 14,
            round: [0.2, 1],
            bump: (a, y) => Math.sin(a * 5 + y * 30 + i) * 0.014,
          },
          [0, 0.93 - i * 0.17, -0.22 + i * 0.2],
          [0.5 + i * 0.14, 0, Math.sin(i * 2) * 0.08],
        )
      for (let i = 0; i < 26; i++) {
        const u = (i % 13) / 12 - 0.5,
          q = i > 12 ? 1 : 0
        sweep(
          c,
          [
            [u * 1.05, 0.86 - Math.abs(u) * 0.5 - q * 0.2, -0.42 + q * 0.12],
            [u * 1.35, 0.72 - Math.abs(u) * 0.6 - q * 0.24, -0.64 + q * 0.1],
            [u * 1.3, 0.34 - Math.abs(u) * 0.5 - q * 0.26, -0.68 + q * 0.12],
          ],
          [0.09, 0.07, 0.004],
          i % 3 ? 0x2c1d18 : 0x3d2a22,
          { ...fur, flat: 0.45, seg: 6 },
        )
      }
      for (const [x, y, r] of [
        [0.32, 0.12, 0.2],
        [-0.2, 0.0, -0.3],
      ])
        for (let i = 0; i < 3; i++)
          sweep(
            c,
            [
              [x + i * 0.07, y + 0.18, -0.42],
              [x + i * 0.07 + r * 0.2, y, -0.46],
              [x + i * 0.07 + r * 0.3, y - 0.18, -0.38],
            ],
            [0.004, 0.016, 0.004],
            0xa8564a,
            { rough: 0.35, seg: 5 },
          )
    })
    m.head = joint(body, 0, 0.3, -0.72)
    part(m, m.head, 'brute/head', (c) => {
      // Long heavy muzzle, brow like a shelf, small eyes in deep sockets.
      loft(
        c,
        [
          { y: -0.12, w: 0.27, d: 0.24, z: 0.02 },
          { y: 0.1, w: 0.29, d: 0.27 },
          { y: 0.28, w: 0.2, d: 0.2, z: 0.03 },
          { y: 0.46, w: 0.17, d: 0.16, z: 0.04 },
          { y: 0.56, w: 0.15, d: 0.12, z: 0.05 },
        ],
        {
          color: (a, y) => (y > 0.4 ? 0x2b1f1c : coat(a, y)),
          rough: 0.8,
          seg: 30,
          sub: 6,
          round: [0.7, 0.7],
          bump: (a, y) =>
            shaggy(a, y) * 0.4 -
            0.05 *
              Math.exp(-(((y - 0.2) / 0.05) ** 2)) *
              Math.max(0, Math.cos(a - 2.35), Math.cos(a - 3.93)) ** 6,
        },
        [0, 0.02, 0],
        [-1.35, 0, 0],
      )
      sweep(
        c,
        [
          [-0.27, 0.13, -0.12],
          [-0.13, 0.22, -0.24],
          [0, 0.17, -0.29],
          [0.13, 0.22, -0.24],
          [0.27, 0.13, -0.12],
        ],
        [0.05, 0.075, 0.055, 0.075, 0.05],
        0x3a2a24,
        { rough: 0.7 },
      )
      loft(
        c,
        [
          { y: -0.05, w: 0.2, d: 0.06 },
          { y: 0.22, w: 0.17, d: 0.065 },
          { y: 0.42, w: 0.12, d: 0.04 },
        ],
        { color: 0x45302a, rough: 0.7, round: [0.6, 1] },
        [0, -0.24, -0.08],
        [-1.62, 0, 0],
      )
      c.box(0x1c0b0c, 0, -0.17, -0.28, 0.26, 0.05, 0.3, { rough: 0.3 })
      for (const s of [-1, 1]) {
        c.ball(0xffb03a, s * 0.135, 0.115, -0.265, 0.052, 0.04, 0.04, { glow: 3 })
        c.ball(0x0d0809, s * 0.065, 0.03, -0.555, 0.055, 0.045, 0.04, { rough: 0.2 })
        // Ram horns that turn forward.
        sweep(
          c,
          [
            [s * 0.2, 0.16, 0],
            [s * 0.44, 0.3, 0.1],
            [s * 0.62, 0.18, -0.06],
            [s * 0.6, 0.06, -0.36],
            [s * 0.47, 0.22, -0.66],
          ],
          [0.11, 0.105, 0.085, 0.055, 0.004],
          (t) => (t > 0.7 ? 0x4b4036 : Math.sin(t * 60) > 0.2 ? 0xc9b48c : 0xa8936c),
          { ...horn, sub: 7 },
        )
        sweep(
          c,
          [
            [s * 0.13, -0.24, -0.42],
            [s * 0.19, -0.16, -0.5],
            [s * 0.16, 0.02, -0.53],
          ],
          [0.036, 0.03, 0.003],
          0xe3d2b0,
          horn,
        )
        sweep(
          c,
          [
            [s * 0.22, 0.14, 0.06],
            [s * 0.36, 0.1, 0.16],
            [s * 0.42, -0.02, 0.18],
          ],
          [0.07, 0.05, 0.005],
          0x4d362c,
          { ...fur, flat: 0.35 },
        )
        for (let i = 0; i < 3; i++)
          c.cone(0xe3d2b0, s * (0.05 + i * 0.045), -0.15, -0.48 + i * 0.05, 0.03, 0.07, 0.03, {
            ...horn,
            rot: [Math.PI, 0, 0],
          })
      }
    })
    for (const s of [-1, 1]) {
      const arm = joint(body, s * 0.78, 0.45, -0.18)
      part(m, arm, 'brute/arm' + s, (c) => {
        const x = s * 0.12
        sweep(
          c,
          [
            [-s * 0.12, 0.14, 0.08],
            [x, -0.28, 0.06],
            [x + s * 0.03, -0.68, 0.05],
            [x, -1.04, -0.04],
            [s * 0.06, -1.42, -0.14],
          ],
          [0.33, 0.27, 0.18, 0.235, 0.18],
          (t) => (Math.sin(t * 47) > 0.5 ? 0x3a2821 : 0x4d362c),
          { ...fur, seg: 16, sub: 7 },
        )
        for (let i = 0; i < 9; i++)
          sweep(
            c,
            [
              [x + Math.cos(i * 0.7) * 0.19, -0.92, Math.sin(i * 0.7) * 0.19],
              [x + Math.cos(i * 0.7) * 0.29, -1.12, Math.sin(i * 0.7) * 0.28],
              [x + Math.cos(i * 0.7) * 0.25, -1.36, Math.sin(i * 0.7) * 0.25 - 0.08],
            ],
            [0.07, 0.055, 0.004],
            i % 2 ? 0x2c1d18 : 0x3d2a22,
            { ...fur, flat: 0.4, seg: 5 },
          )
        for (let i = 0; i < 4; i++) {
          const k = (i - 1.5) * 0.105
          sweep(
            c,
            [
              [s * 0.06 + k * 0.8, -1.42, -0.18],
              [s * 0.06 + k, -1.5, -0.34],
              [s * 0.06 + k, -1.64, -0.36],
            ],
            [0.085, 0.072, 0.055],
            0x2f2521,
            { rough: 0.7, seg: 8 },
          )
          sweep(
            c,
            [
              [s * 0.06 + k, -1.62, -0.38],
              [s * 0.06 + k, -1.68, -0.46],
              [s * 0.06 + k, -1.74, -0.48],
            ],
            [0.04, 0.03, 0.002],
            0xb9a47e,
            { ...horn, seg: 6 },
          )
        }
      })
      const leg = joint(body, s * 0.36, -0.35, 0.35)
      part(m, leg, 'brute/leg' + s, (c) => {
        sweep(
          c,
          [
            [0, 0.12, 0],
            [s * 0.05, -0.26, -0.16],
            [s * 0.04, -0.5, 0.02],
            [s * 0.04, -0.8, 0],
          ],
          [0.32, 0.25, 0.16, 0.14],
          (t) => (Math.sin(t * 40) > 0.6 ? 0x3a2821 : 0x4d362c),
          { ...fur, seg: 14, sub: 6 },
        )
        loft(
          c,
          [
            { y: 0, w: 0.19, d: 0.27, z: -0.08 },
            { y: 0.12, w: 0.15, d: 0.18, z: -0.02 },
          ],
          { color: 0x2f2521, rough: 0.7, round: [0.3, 0.8] },
          [s * 0.04, -0.89, 0],
        )
        for (let i = 0; i < 3; i++)
          c.cone(0xb9a47e, s * 0.04 + (i - 1) * 0.11, -0.86, -0.37, 0.07, 0.14, 0.07, {
            ...horn,
            rot: [-1.7, 0, 0],
          })
      })
      m.limbs.push(arm, leg)
    }
  } else if (kind === 'stalker') {
    const pale: Finish = { rough: 0.42 },
      bone = 0x99938b,
      vein = (a: number, y: number) =>
        Math.sin(a * 5 + y * 23) * Math.sin(a * 2 - y * 11) > 0.62 ? 0x5f5359 : bone
    body.position.y = 1.2
    part(m, body, 'stalk/body', (c) => {
      loft(
        c,
        [
          { y: -0.08, w: 0.13, d: 0.1 },
          { y: 0.08, w: 0.095, d: 0.075 },
          { y: 0.24, w: 0.12, d: 0.095 },
          { y: 0.44, w: 0.185, d: 0.125, z: -0.01 },
          { y: 0.58, w: 0.15, d: 0.09, z: 0.01 },
          { y: 0.68, w: 0.05, d: 0.05 },
          { y: 0.8, w: 0.042, d: 0.045, z: -0.02 },
        ],
        {
          color: vein,
          ...pale,
          seg: 34,
          sub: 9,
          round: [0.7, 0.3],
          bump: (a, y) =>
            y > 0.16 && y < 0.55 ? Math.sin(y * 74) * 0.009 * Math.abs(Math.sin(a * 0.5 + 0.8)) : 0,
        },
      )
      for (const s of [-1, 1])
        sweep(
          c,
          [
            [0, 0.6, -0.07],
            [s * 0.1, 0.63, -0.06],
            [s * 0.2, 0.58, 0],
          ],
          [0.014, 0.018, 0.016],
          bone,
          pale,
        )
      for (let i = 0; i < 9; i++)
        c.ball(0x827c76, 0, 0.02 + i * 0.07, 0.095 + Math.sin(i * 0.4) * 0.02, 0.034, 0.04, 0.04, pale)
      // The heart shows through the chest.
      c.ball(0x8b1f2a, 0.02, 0.36, -0.1, 0.09, 0.12, 0.05, { glow: 0.9 })
      for (let i = 0; i < 5; i++)
        sweep(
          c,
          [
            [0.02, 0.36, -0.115],
            [0.02 + Math.cos(i * 1.26) * 0.07, 0.36 + Math.sin(i * 1.26) * 0.08, -0.12],
            [0.02 + Math.cos(i * 1.26 + 0.4) * 0.13, 0.36 + Math.sin(i * 1.26 + 0.4) * 0.15, -0.1],
          ],
          [0.009, 0.007, 0.002],
          0x7a2a35,
          { rough: 0.3, glow: 0.3, seg: 5 },
        )
    })
    m.head = joint(body, 0, 0.72, -0.06)
    part(m, m.head, 'stalk/head', (c) => {
      loft(
        c,
        [
          { y: -0.1, w: 0.055, d: 0.06, z: -0.05 },
          { y: 0, w: 0.105, d: 0.105, z: -0.02 },
          { y: 0.14, w: 0.15, d: 0.15 },
          { y: 0.28, w: 0.155, d: 0.17, z: 0.03 },
          { y: 0.42, w: 0.07, d: 0.09, z: 0.06 },
        ],
        {
          color: vein,
          ...pale,
          seg: 36,
          sub: 7,
          round: [0.9, 0.9],
          bump: (a, y) =>
            -0.075 *
            Math.exp(-(((y - 0.17) / 0.085) ** 2)) *
            Math.exp(-(((a > Math.PI ? a - Math.PI * 2 : a) / 0.62) ** 2)),
        },
      )
      // A single huge eye.
      c.ball(0xe9e2d8, 0, 0.17, -0.085, 0.2, 0.2, 0.15, { rough: 0.12 })
        .ball(0x8d1420, 0, 0.17, -0.142, 0.115, 0.115, 0.05, { glow: 1.1 })
        .ball(0x080406, 0, 0.17, -0.158, 0.05, 0.065, 0.03, { rough: 0.05 })
      for (let i = 0; i < 9; i++)
        sweep(
          c,
          [
            [Math.cos(i * 0.7) * 0.092, 0.17 + Math.sin(i * 0.7) * 0.092, -0.125],
            [Math.cos(i * 0.7 + 0.2) * 0.07, 0.17 + Math.sin(i * 0.7 + 0.2) * 0.07, -0.152],
          ],
          [0.003, 0.0012],
          0xa83a40,
          { rough: 0.3, seg: 4 },
        )
      c.ball(0x1d0a0d, 0, -0.045, -0.115, 0.12, 0.05, 0.04, { rough: 0.3 })
      for (let i = 0; i < 9; i++)
        for (const s of [-1, 1])
          c.cone(0xeee6d2, (i - 4) * 0.013, -0.045 + s * 0.018, -0.133, 0.011, 0.036, 0.011, {
            rot: [s > 0 ? Math.PI : 0, 0, 0],
            rough: 0.3,
          })
    })
    for (const s of [-1, 1]) {
      const arm = joint(body, s * 0.2, 0.52, -0.02)
      part(m, arm, 'stalk/arm' + s, (c) => {
        sweep(
          c,
          [
            [-s * 0.03, 0.03, 0],
            [s * 0.01, -0.26, 0.03],
            [0, -0.55, 0.06],
            [0, -0.84, 0],
            [0, -1.1, -0.08],
          ],
          [0.052, 0.036, 0.037, 0.03, 0.022],
          (t) => (t > 0.72 ? 0x7d7378 : bone),
          { ...pale, seg: 9 },
        )
        for (let i = 0; i < 4; i++)
          sweep(
            c,
            [
              [(i - 1.5) * 0.016, -1.08, -0.08],
              [(i - 1.5) * 0.042, -1.24, -0.14],
              [(i - 1.5) * 0.046, -1.46 + Math.abs(i - 1.5) * 0.04, -0.12],
            ],
            [0.017, 0.012, 0.001],
            0x3a3034,
            { ...pale, seg: 6 },
          )
      })
      const leg = joint(body, s * 0.09, 0, 0)
      part(m, leg, 'stalk/leg' + s, (c) => {
        sweep(
          c,
          [
            [0, 0.02, 0],
            [s * 0.015, -0.3, -0.09],
            [s * 0.01, -0.58, -0.1],
            [0, -0.88, 0.02],
            [0, -1.14, 0.05],
          ],
          [0.075, 0.056, 0.042, 0.04, 0.026],
          (t) => (t > 0.8 ? 0x7d7378 : bone),
          { ...pale, seg: 9 },
        )
        sweep(
          c,
          [
            [0, -1.13, 0.07],
            [0, -1.16, -0.04],
            [0, -1.18, -0.2],
          ],
          [0.036, 0.034, 0.014],
          0x6d6368,
          { ...pale, flat: 0.6 },
        )
      })
      m.limbs.push(arm, leg)
    }
  } else if (kind === 'spitter') {
    part(m, body, 'spit/base', (c) => {
      for (let i = 0; i < 8; i++) {
        const a = i * 0.785
        c.limb(0x3f5a33, [0, 0.12, 0], [Math.cos(a) * 0.8, 0.02, Math.sin(a) * 0.8], 0.13, 0.03, {
          rough: 0.8,
        })
      }
      c.limb(0x4b6b3a, [0, 0, 0], [0.05, 0.6, 0.08], 0.2, 0.14, { rough: 0.7 })
      c.limb(0x4b6b3a, [0.05, 0.6, 0.08], [0, 1.15, 0], 0.14, 0.12, { rough: 0.7 })
    })
    m.head = joint(body, 0, 1.3, 0)
    part(m, m.head, 'spit/head', (c) => {
      c.ball(0x7b3f73, 0, 0, 0.06, 0.62, 0.6, 0.62, wet)
      c.ball(0xa8ff4a, 0, -0.02, -0.2, 0.32, 0.32, 0.2, { glow: 1.8 })
      c.ring(0x4b2347, 0, -0.02, -0.25, 0.19, 0.05, wet)
      for (let i = 0; i < 9; i++) {
        const a = i * 0.698
        c.cone(0xf0e6c9, Math.cos(a) * 0.17, -0.02 + Math.sin(a) * 0.17, -0.3, 0.05, 0.12, 0.05, {
          rot: [-Math.PI / 2, 0, 0],
        })
      }
    })
    for (let i = 0; i < 6; i++) {
      const petal = joint(m.head, 0, 0, 0.05)
      petal.rotation.z = i * 1.047
      const lid = joint(petal, 0, 0.26, 0)
      part(m, lid, 'spit/petal', (c) => {
        c.ball(0xc64f8e, 0, 0.24, 0, 0.36, 0.56, 0.08, { rough: 0.5 })
        c.ball(0xf5a4c7, 0, 0.2, -0.03, 0.16, 0.4, 0.05, { rough: 0.5 })
      })
      m.bits.push(lid)
    }
  } else if (kind === 'mimic') {
    part(m, body, 'mimic/body', (c) => {
      c.box(0x9b6b43, 0, 0.24, 0, 0.8, 0.4, 0.56, { rough: 0.7 })
      for (const x of [-0.3, 0.3]) c.box(0x6d727d, x, 0.24, 0, 0.09, 0.43, 0.6, metal)
      c.box(0x3b0f18, 0, 0.44, 0, 0.7, 0.04, 0.46, wet)
      for (let i = 0; i < 7; i++) c.cone(0xf5ecd4, (i - 3) * 0.105, 0.5, -0.25, 0.08, 0.16, 0.06)
    })
    m.head = joint(body, 0, 0.45, 0.26)
    part(m, m.head, 'mimic/lid', (c) => {
      c.box(0x9b6b43, 0, 0.1, -0.26, 0.82, 0.2, 0.58, { rough: 0.7, bevel: 0.07 })
      for (const x of [-0.3, 0.3]) c.box(0x6d727d, x, 0.1, -0.26, 0.09, 0.23, 0.62, metal)
      c.box(0xe9b949, 0, 0.02, -0.56, 0.12, 0.14, 0.05, metal)
      for (let i = 0; i < 6; i++)
        c.cone(0xf5ecd4, (i - 2.5) * 0.11, -0.05, -0.5, 0.08, 0.14, 0.06, { rot: [Math.PI, 0, 0] })
      for (const s of [-1, 1]) c.ball(0xffe04a, s * 0.16, -0.01, -0.2, 0.12, 0.09, 0.12, { glow: 3 })
    })
    const tongue = joint(body, 0, 0.46, -0.1)
    part(m, tongue, 'mimic/tongue', (c) => {
      c.limb(0xd4506a, [0, 0, 0], [0, 0.04, -0.4], 0.09, 0.07, wet)
      c.limb(0xd4506a, [0, 0.04, -0.4], [0.06, -0.14, -0.62], 0.07, 0.03, wet)
    })
    m.bits.push(tongue)
    for (let i = 0; i < 4; i++) {
      const s = i % 2 ? 1 : -1,
        leg = joint(body, s * 0.34, 0.1, i < 2 ? -0.2 : 0.2)
      part(m, leg, 'mimic/leg' + s, (c) => {
        c.limb(0x5c2f3c, [0, 0, 0], [s * 0.26, 0.16, 0], 0.05, 0.04, wet)
        c.limb(0x5c2f3c, [s * 0.26, 0.16, 0], [s * 0.36, -0.4, 0], 0.04, 0.012, wet)
      })
      m.limbs.push(leg)
    }
  } else if (kind === 'lurker') {
    part(m, body, 'lurk/body', (c) => {
      c.ball(0x54414f, 0, -0.1, 0, 0.9, 0.42, 0.9, wet)
      for (let i = 0; i < 7; i++)
        c.limb(
          0x43333f,
          [0, -0.06, 0],
          [Math.cos(i * 0.9) * 0.85, 0, Math.sin(i * 0.9) * 0.85],
          0.1,
          0.03,
          wet,
        )
      c.ball(0x2a1a24, 0, -0.27, 0, 0.42, 0.18, 0.42, wet)
      for (let i = 0; i < 8; i++)
        c.cone(0xe9dfc9, Math.cos(i * 0.785) * 0.18, -0.34, Math.sin(i * 0.785) * 0.18, 0.05, 0.14, 0.05, {
          rot: [Math.PI, 0, 0],
        })
      for (let i = 0; i < 5; i++)
        c.ball(0x9dff5c, Math.cos(i * 1.256) * 0.34, -0.2, Math.sin(i * 1.256) * 0.34, 0.07, 0.07, 0.07, {
          glow: 2,
        })
    })
    m.head = joint(body, 0, -0.32, 0)
    // The rope is scaled to reach the victim.
    part(m, m.head, 'lurk/rope', (c) => {
      c.tube(0x9a5566, 0, -0.5, 0, 0.055, 1, 0.055, { ...wet, sides: 7 })
      c.ball(0xb86a7c, 0, -1, 0, 0.13, 0.05, 0.13, wet)
    })
  } else if (kind === 'listener') {
    body.position.y = 1.3
    part(m, body, 'list/body', (c) => {
      c.limb(0x6d6670, [0, 0, 0.1], [0, 0.55, -0.12], 0.3, 0.36, { rough: 0.6 })
      for (let i = 0; i < 6; i++)
        c.cone(0x5b5561, 0, 0.7 - i * 0.14, 0.24 + i * 0.02, 0.1, 0.24, 0.1, { rot: [1.9, 0, 0] })
      for (let i = 0; i < 4; i++) c.box(0x6f6974, 0, 0.12 + i * 0.15, -0.3, 0.48, 0.04, 0.12, { rough: 0.6 })
    })
    m.head = joint(body, 0, 0.72, -0.24)
    part(m, m.head, 'list/head', (c) => {
      c.ball(0x857c88, 0, 0.02, -0.14, 0.34, 0.34, 0.6, { rough: 0.55 })
      c.box(0x2a1a22, 0, -0.1, -0.36, 0.22, 0.05, 0.14)
      for (let i = 0; i < 6; i++)
        c.cone(0xf0e9da, (i - 2.5) * 0.036, -0.13, -0.41, 0.025, 0.08, 0.025, { rot: [Math.PI, 0, 0] })
      for (const s of [-1, 1])
        c.box(0x5c5560, s * 0.09, 0.1, -0.34, 0.09, 0.03, 0.06, { rough: 0.7, rot: [0, 0, s * 0.4] }) // sealed eyes
    })
    for (const s of [-1, 1]) {
      const ear = joint(m.head, s * 0.15, 0.1, -0.02)
      part(m, ear, 'list/ear' + s, (c) => {
        c.ball(0x6f646f, s * 0.36, 0.4, 0.03, 0.46, 1.02, 0.08, { rough: 0.6, rot: [0, 0, s * -0.62] })
        c.ball(0x9c4a55, s * 0.36, 0.38, -0.012, 0.3, 0.8, 0.07, {
          rough: 0.5,
          rot: [0, 0, s * -0.62],
          glow: 0.18,
        })
        for (let i = 0; i < 4; i++)
          c.limb(
            0x57303a,
            [s * 0.1, 0.1, -0.03],
            [s * (0.24 + i * 0.09), 0.62 - i * 0.1, -0.045],
            0.012,
            0.004,
          )
      })
      m.bits.push(ear)
      const arm = joint(body, s * 0.38, 0.55, -0.1)
      part(m, arm, 'list/arm' + s, (c) => {
        c.limb(0x6d6670, [0, 0, 0], [s * 0.1, -0.7, 0.08], 0.11, 0.075, { rough: 0.6 })
        c.limb(0x5c5560, [s * 0.1, -0.7, 0.08], [s * 0.04, -1.4, -0.16], 0.08, 0.06, { rough: 0.6 })
        for (const k of [-1, 0, 1])
          c.limb(
            0x2d2730,
            [s * 0.04 + k * 0.05, -1.42, -0.18],
            [s * 0.04 + k * 0.09, -1.72, -0.34],
            0.035,
            0.006,
          )
      })
      const leg = joint(body, s * 0.18, -0.02, 0.1)
      part(m, leg, 'list/leg', (c) => {
        c.limb(0x6d6670, [0, 0, 0], [0, -0.55, -0.2], 0.15, 0.09, { rough: 0.6 })
        c.limb(0x5c5560, [0, -0.55, -0.2], [0, -1.05, 0.14], 0.085, 0.06, { rough: 0.6 })
        c.limb(0x5c5560, [0, -1.05, 0.14], [0, -1.24, -0.12], 0.06, 0.05, { rough: 0.6 })
      })
      m.limbs.push(arm, leg)
    }
  } else {
    part(m, body, 'maw/body', (c) => {
      for (let i = 0; i < 6; i++)
        c.tube(
          i % 2 ? 0x6b4a56 : 0x5a3c49,
          Math.sin(i * 0.5) * 0.12,
          i * 0.42 - 0.3,
          0,
          1.9 - i * 0.12,
          0.46,
          1.9 - i * 0.12,
          { rough: 0.6, sides: 14, bevel: 0.1 },
        )
    })
    m.head = joint(body, 0.05, 2.3, 0)
    part(m, m.head, 'maw/mouth', (c) => {
      c.ball(0xb82f4a, 0, 0.05, 0, 1.15, 0.5, 1.15, { glow: 0.5, rough: 0.3 })
      for (let k = 0; k < 2; k++)
        for (let i = 0; i < 12; i++) {
          const a = i * 0.524 + k * 0.26,
            r = 0.52 - k * 0.17
          c.cone(0xf3e8cf, Math.cos(a) * r, 0.3 - k * 0.05, Math.sin(a) * r, 0.1, 0.3, 0.1, {
            rot: [Math.sin(a) * -0.5, 0, Math.cos(a) * 0.5],
          })
        }
    })
    for (let i = 0; i < 4; i++) {
      const turn = joint(m.head, 0, 0, 0)
      turn.rotation.y = i * 1.571
      const jaw = joint(turn, 0, 0, -0.55)
      part(m, jaw, 'maw/jaw', (c) => {
        c.ball(0x7a5361, 0, 0.42, 0, 0.7, 1.05, 0.2, { rough: 0.6 })
        c.ball(0xc65a70, 0, 0.42, 0.06, 0.46, 0.8, 0.14, { rough: 0.35 })
        c.cone(0xf3e8cf, 0, 1, 0.03, 0.14, 0.34, 0.14)
      })
      m.bits.push(jaw)
    }
  }
  return m
}
const idle = 0,
  chase = 2,
  wind = 3,
  strike = 4,
  rest = 5,
  stun = 6,
  grab = 7,
  hide = 8,
  dig = 9,
  charge = 10,
  freeze = 11
export function crawl(
  m: Monster,
  o: { state: number; st: number; hp: number; rope: number; extra?: number; high?: boolean },
  dt: number,
  t: number,
) {
  const a = m.a,
    p = m.root.position,
    k = 1 - Math.exp(-dt * 12)
  const v = Math.min(14, Math.hypot(p.x - a.x, p.z - a.z) / Math.max(dt, 0.004))
  a.x = p.x
  a.z = p.z
  a.speed += (v - a.speed) * (1 - Math.exp(-dt * 8))
  if (o.hp < a.last) a.flash = 1
  a.last = o.hp
  a.flash = Math.max(0, a.flash - dt * 7)
  m.material.userData.flash.value = a.flash * 0.65
  // Rage shows as heat under the skin.
  if (m.kind === 'brute' || m.kind === 'stalker') {
    const hot = o.extra ? 0.75 + Math.sin(t * 11) * 0.25 : 0,
      c = m.material.userData.tint.value,
      [r, g, b] = m.elite ? gilt : [1, 1, 1]
    c.r += (r + hot * 0.9 - c.r) * k
    c.g += (g - hot * 0.5 - c.g) * k
    c.b += (b - hot * 0.55 - c.b) * k
  }
  const s = o.state,
    run = Math.min(1.2, a.speed / 5)
  if (s !== freeze) a.phase += dt * (1.5 + a.speed * 2.1)
  const ph = a.phase,
    wound = s === wind ? Math.min(1, o.st * 3.2) : 0,
    hit = s === rest || s === strike ? Math.max(0, 1 - o.st * 3.5) : 0
  if (s === freeze) return
  const wobble = s === stun ? Math.sin(t * 34) * 0.09 : 0
  m.body.rotation.z = wobble
  if (m.kind === 'shade' || m.kind === 'skinner' || m.kind === 'moth')
    return stir(m, { s, run, ph, wound, hit, k, bold: o.extra ?? 0, high: !!o.high }, t)
  if (m.kind === 'hart' || m.kind === 'bearer' || m.kind === 'widow')
    return moveHunter(m, ph, run, wound, hit, t, s === chase, k)
  switch (m.kind) {
    case 'skitter':
      m.limbs.forEach((l, i) => {
        const f = Math.sin(ph * 3 + (i % 2) * Math.PI + Math.floor(i / 2) * 2.1)
        l.rotation.y = f * 0.5 * Math.min(1, run + 0.08)
        l.rotation.z =
          (i % 2 ? 1 : -1) *
          Math.max(0, Math.cos(ph * 3 + (i % 2) * Math.PI + Math.floor(i / 2) * 2.1)) *
          0.35 *
          run
      })
      m.body.position.y = 0.42 + Math.sin(ph * 6) * 0.03 * run - wound * 0.14 + hit * 0.25
      m.body.rotation.x = wound * 0.35 - hit * 0.5
      m.head.rotation.x = Math.sin(t * 3 + a.phase * 0.2) * 0.1 - wound * 0.4
      break
    case 'brute': {
      const step = ph * 1.1
      m.limbs.forEach((l, i) => {
        const arm = i % 2 === 0,
          f = Math.sin(step + (Math.floor(i / 2) + (arm ? 1 : 0)) * Math.PI)
        l.rotation.x +=
          ((arm ? f * 0.5 * run + wound * 1.7 - hit * 1.1 : f * 0.6 * run) - l.rotation.x) * k * 1.6
      })
      m.body.rotation.x += ((s === charge ? -0.45 : wound * 0.28 - hit * 0.4) - m.body.rotation.x) * k
      m.body.position.y = 1.25 + Math.abs(Math.sin(step)) * 0.08 * run + Math.sin(t * 1.6) * 0.02
      m.head.rotation.x = s === charge ? 0.55 : Math.sin(t * 1.3) * 0.08 - wound * 0.3
      break
    }
    case 'stalker':
      m.limbs.forEach((l, i) => {
        const arm = i % 2 === 0,
          f = Math.sin(ph * 1.8 + (Math.floor(i / 2) + (arm ? 1 : 0)) * Math.PI)
        l.rotation.x = arm ? (s === chase ? 1.35 : 0.2) + f * 0.4 * run + wound * 0.8 - hit : f * 0.75 * run
        l.rotation.z = arm ? (Math.floor(i / 2) ? 1 : -1) * 0.12 : 0
      })
      m.head.rotation.z = Math.sin(t * 0.9 + ph * 0.1) * 0.3
      m.body.rotation.x = -0.2 * run
      break
    case 'spitter':
      m.head.rotation.x = -0.1 + Math.sin(t * 1.4) * 0.08 - wound * 0.5 + hit * 0.6
      m.head.position.y = 1.3 + Math.sin(t * 1.4) * 0.03 - wound * 0.1
      m.head.scale.setScalar(1 + wound * 0.18 - hit * 0.12)
      m.bits.forEach(
        (b, i) =>
          (b.rotation.x =
            s === idle ? -1.15 + Math.sin(t + i) * 0.04 : -0.35 - wound * 0.4 + Math.sin(t * 5 + i) * 0.05),
      )
      break
    case 'mimic': {
      const shut = s === hide
      m.limbs.forEach((l, i) => {
        l.visible = !shut
        l.rotation.y = Math.sin(ph * 3 + (i === 0 || i === 3 ? 0 : Math.PI)) * 0.5 * run
      })
      m.bits[0].visible = !shut
      m.bits[0].rotation.y = Math.sin(t * 7) * 0.4
      m.head.rotation.x +=
        ((shut ? 0 : -0.5 - Math.abs(Math.sin(ph * 2)) * 0.25 - wound * 0.6 + hit * 0.7) * -1 -
          m.head.rotation.x) *
        k
      m.body.position.y = shut ? 0 : 0.32 + Math.abs(Math.sin(ph * 3)) * 0.1 * run
      break
    }
    case 'lurker':
      m.head.scale.y +=
        (Math.max(0.12, s === grab ? o.rope : s === rest ? 0.15 : 0.7 + Math.sin(t * 1.3) * 0.1) -
          m.head.scale.y) *
        k
      m.head.rotation.z = Math.sin(t * 1.1) * (s === grab ? 0.03 : 0.12)
      m.body.scale.setScalar(1 + Math.sin(t * (s === grab ? 9 : 2)) * 0.035)
      break
    case 'listener':
      m.limbs.forEach((l, i) => {
        const arm = i % 2 === 0,
          f = Math.sin(ph * 1.3 + (Math.floor(i / 2) + (arm ? 1 : 0)) * Math.PI)
        l.rotation.x +=
          ((arm ? 0.15 + f * 0.5 * run + wound * 1.9 - hit * 1.3 : f * 0.8 * run) - l.rotation.x) * k * 1.5
      })
      m.body.rotation.x = -0.22 - run * 0.3 + hit * -0.3
      m.head.rotation.x = 0.2 + run * 0.2
      m.head.rotation.y = s === chase ? 0 : Math.sin(t * 0.8) * 0.6
      m.bits.forEach(
        (b, i) => (b.rotation.y = (i ? -1 : 1) * (Math.sin(t * (s === chase ? 16 : 3.3) + i) * 0.16 + 0.1)),
      )
      break
    case 'maw': {
      const up = s === strike ? Math.min(1, o.st * 6) * (o.st > 2 ? Math.max(0, 1 - (o.st - 2) * 2) : 1) : 0
      m.body.position.y = -2.9 + up * 2.8
      m.body.rotation.z = Math.sin(t * 5) * 0.08
      m.body.visible = s !== dig
      m.bits.forEach((b, i) => (b.rotation.x = -0.25 - Math.abs(Math.sin(t * 7 + i * 0.4)) * 0.5))
    }
  }
}

// ---- Loot ----
export function item(kind: string, material: T.Material) {
  if (kind === 'bat' || kind === 'stick') return weapon(kind, 1, material)
  const tint = items[kind]?.tint ?? 0xffffff
  return new T.Mesh(
    shape('i/' + kind, (c) => {
      switch (kind) {
        case 'tape':
          c.box(tint, 0, 0.12, 0, 0.36, 0.24, 0.12, { rough: 0.5 })
          c.box(0x2a2d35, 0, 0.15, -0.055, 0.28, 0.1, 0.03)
          for (const s of [-1, 1])
            c.tube(0xd8dbe2, s * 0.075, 0.15, -0.07, 0.07, 0.02, 0.07, { rot: [Math.PI / 2, 0, 0], ...metal })
          c.box(0x67d8ff, 0, 0.055, -0.06, 0.2, 0.025, 0.02, { glow: 1.6 })
          c.limb(0x2a2d35, [-0.13, 0.24, 0], [0.13, 0.24, 0], 0.014)
          break
        case 'coil':
          c.tube(0x5c616c, 0, 0.17, 0, 0.17, 0.34, 0.17, metal)
          for (let i = 0; i < 5; i++)
            c.ring(tint, 0, 0.06 + i * 0.055, 0, 0.11, 0.024, { ...metal, rot: [Math.PI / 2, 0, 0] })
          c.ball(0x67d8ff, 0, 0.36, 0, 0.1, 0.1, 0.1, { glow: 2 })
          break
        case 'idol':
          c.box(tint, 0, 0.05, 0, 0.24, 0.1, 0.2, { ...metal, rough: 0.25 })
          c.ball(tint, 0, 0.2, 0, 0.22, 0.25, 0.18, { ...metal, rough: 0.25 })
          c.ball(tint, 0, 0.37, 0, 0.17, 0.16, 0.16, { ...metal, rough: 0.25 })
          for (const s of [-1, 1]) {
            c.ball(0x7be8ff, s * 0.04, 0.38, -0.07, 0.035, 0.035, 0.03, { glow: 2.4 })
            c.limb(tint, [s * 0.1, 0.25, 0], [s * 0.05, 0.16, -0.1], 0.028, 0.022, { ...metal, rough: 0.25 })
            c.cone(tint, s * 0.07, 0.47, 0, 0.05, 0.1, 0.05, { ...metal, rot: [0, 0, s * -0.4] })
          }
          break
        case 'orb':
          c.tube(0x6b4a34, 0, 0.05, 0, 0.26, 0.1, 0.26, { top: 0.42 })
          c.ball(tint, 0, 0.24, 0, 0.3, 0.3, 0.3, { rough: 0.08, glow: 0.35 })
          c.cone(0x3f7d4a, 0.02, 0.24, 0, 0.12, 0.17, 0.12, { glow: 0.3 })
          break
        case 'head':
          c.box(tint, 0, 0.17, 0, 0.28, 0.28, 0.26, metal)
          c.box(0x23262d, 0, 0.19, -0.125, 0.22, 0.09, 0.03)
          for (const s of [-1, 1]) {
            c.ball(0xff5d3b, s * 0.055, 0.19, -0.14, 0.05, 0.05, 0.03, { glow: 2.4 })
            c.tube(0x5c616c, s * 0.16, 0.17, 0, 0.09, 0.05, 0.09, { ...metal, rot: [0, 0, Math.PI / 2] })
          }
          c.limb(0x5c616c, [0.05, 0.3, 0], [0.09, 0.45, 0], 0.01)
          c.ball(0xff5d3b, 0.09, 0.45, 0, 0.035, 0.035, 0.035, { glow: 2 })
          break
        case 'mug':
          for (const [x, z, col] of [
            [-0.1, 0, 0xe9e2d0],
            [0.1, 0.05, 0x5fa8c9],
            [0.01, -0.12, 0xd8734a],
          ]) {
            c.tube(col, x, 0.08, z, 0.13, 0.16, 0.13, { rough: 0.3 })
            c.ring(col, x + 0.075, 0.08, z, 0.04, 0.012, { rough: 0.3 })
          }
          break
        case 'gem':
          c.gem(tint, 0, 0.16, 0, 0.28, 0.36, 0.26, { glow: 0.9 })
          c.gem(tint, 0.13, 0.09, 0.05, 0.15, 0.2, 0.14, { glow: 0.9 })
          c.gem(0x4a4454, -0.02, 0.04, 0, 0.34, 0.12, 0.3)
          break
        case 'lamp':
          c.tube(0x4a4e58, 0, 0.05, 0, 0.18, 0.1, 0.18, { ...metal, top: 0.36 })
          c.tube(tint, 0, 0.25, 0, 0.13, 0.32, 0.13, { glow: 1.5, rough: 0.1, top: 0.36 })
          c.tube(0x4a4e58, 0, 0.43, 0, 0.1, 0.06, 0.1, metal)
          break
        case 'egg':
          c.ball(tint, 0, 0.33, 0, 0.5, 0.66, 0.5, { rough: 0.45, glow: 0.12 })
          for (let i = 0; i < 11; i++)
            c.ball(
              0x5d8a3e,
              Math.cos(i * 2.4) * 0.21,
              0.16 + i * 0.035,
              Math.sin(i * 2.4) * 0.21,
              0.11,
              0.09,
              0.11,
              { rough: 0.5 },
            )
          c.ring(0x8a6b45, 0, 0.06, 0, 0.23, 0.06, { rot: [Math.PI / 2, 0, 0] })
          break
        case 'core':
          for (const y of [0.06, 0.6]) c.tube(0x545a66, 0, y, 0, 0.46, 0.12, 0.46, metal)
          c.tube(tint, 0, 0.33, 0, 0.3, 0.44, 0.3, { glow: 2.6 })
          for (let i = 0; i < 4; i++)
            c.box(0x7d8492, Math.cos(i * 1.57) * 0.2, 0.33, Math.sin(i * 1.57) * 0.2, 0.05, 0.5, 0.05, metal)
          break
        case 'chest':
          c.box(tint, 0, 0.24, 0, 0.78, 0.4, 0.54, { rough: 0.7 })
          c.box(tint, 0, 0.5, 0, 0.8, 0.18, 0.56, { rough: 0.7, bevel: 0.07 })
          for (const x of [-0.3, 0.3]) c.box(0x6d727d, x, 0.33, 0, 0.09, 0.58, 0.6, metal)
          c.box(0xe9b949, 0, 0.42, -0.29, 0.12, 0.14, 0.05, metal)
          break
        case 'bounty':
          c.box(0x3d4350, 0, 0.06, 0, 0.5, 0.12, 0.5, metal)
          c.gem(tint, 0, 0.42, 0, 0.36, 0.52, 0.36, { glow: 2.4 })
          for (let i = 0; i < 4; i++)
            c.limb(
              0xc9a13f,
              [Math.cos(i * 1.57 + 0.78) * 0.26, 0.1, Math.sin(i * 1.57 + 0.78) * 0.26],
              [Math.cos(i * 1.57 + 0.78) * 0.13, 0.7, Math.sin(i * 1.57 + 0.78) * 0.13],
              0.025,
              0.015,
              metal,
            )
          c.ring(tint, 0, 0.42, 0, 0.32, 0.018, { glow: 2, rot: [Math.PI / 2, 0, 0] })
          break
        case 'tag':
          c.box(0xc9ced8, 0, 0.05, 0, 0.14, 0.02, 0.24, metal)
          c.box(tint, 0, 0.065, 0, 0.08, 0.02, 0.12, { glow: 2.4 })
          break
        case 'medkit':
          c.box(0xf0ede6, 0, 0.12, 0, 0.36, 0.24, 0.16, { rough: 0.5 })
          c.box(tint, 0, 0.12, -0.08, 0.05, 0.14, 0.02, { glow: 1.4 })
          c.box(tint, 0, 0.12, -0.08, 0.14, 0.05, 0.02, { glow: 1.4 })
          break
        case 'stun':
          c.ball(0x3d4350, 0, 0.12, 0, 0.2, 0.2, 0.2, metal)
          c.ring(tint, 0, 0.12, 0, 0.1, 0.02, { glow: 2.6, rot: [Math.PI / 2, 0, 0] })
          c.tube(0x8d939f, 0, 0.24, 0, 0.06, 0.07, 0.06, metal)
          break
        case 'dome':
          c.tube(0x4a5161, 0, 0.05, 0, 0.32, 0.1, 0.32, metal)
          c.dome(tint, 0, 0.1, 0, 0.24, 0.24, 0.24, { glow: 1.6 })
          break
        default:
          c.gem(tint, 0, 0.15, 0, 0.3)
      }
    }),
    material,
  )
}
export function dropModels() {
  for (const g of new Set(cache.values())) g.dispose()
  cache.clear()
}
