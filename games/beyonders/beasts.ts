// Wild animals. Each kind is sculpted once, weighted to a small skeleton and drawn as one skinned mesh.
import * as T from 'three'
import { rng } from '../common/net'
import { Clay } from '../galaxykeepers/clay'
import { loft } from '../galaxykeepers/sculpt'
import type { Kind } from './data'
import { sweep } from './planet-sweep'
import { matter, type Matter } from './matter'

type V3 = [number, number, number]
type Species = 'grazer' | 'prowler' | 'worm' | 'crawler' | 'flier'
// Joints: name, parent, rest position in model space. Nose is -z, feet on y 0.
type Joint = [name: string, parent: string | null, at: V3]
type Hide = { bones: Joint[]; geometry: T.BufferGeometry }
class Body {
  private geometries: T.BufferGeometry[] = []
  private at: Map<string, T.Vector3>
  constructor(readonly bones: Joint[]) {
    this.at = new Map(bones.map(([n, , p]) => [n, new T.Vector3(...p)]))
  }
  // Skin that follows one bone, or blends between the two nearest of a chain.
  part(chain: string[], draw: (c: Clay) => void, soft = 1) {
    const clay = new Clay()
    draw(clay)
    const g = clay.build(),
      pos = g.getAttribute('position'),
      index = new Uint16Array(pos.count * 4),
      weight = new Float32Array(pos.count * 4),
      v = new T.Vector3(),
      ids = chain.map((n) => this.bones.findIndex((b) => b[0] === n)),
      at = chain.map((n) => this.at.get(n)!)
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i)
      let k = 0,
        t = 0
      if (chain.length > 1) {
        // Walk along the chain and find the segment this corner belongs to.
        let best = 1e9
        for (let j = 0; j < at.length - 1; j++) {
          const d = new T.Vector3().subVectors(at[j + 1], at[j]),
            u = T.MathUtils.clamp(new T.Vector3().subVectors(v, at[j]).dot(d) / d.lengthSq(), 0, 1),
            q = new T.Vector3().copy(at[j]).addScaledVector(d, u).distanceTo(v)
          if (q < best - 1e-5) {
            best = q
            k = j
            t = u
          }
        }
        // Near a joint both neighbours share the corner, half and half on the joint itself.
        const s = soft / 2
        if (t < s && k > 0) {
          k--
          t = 0.5 + 0.5 * T.MathUtils.smoothstep(t, 0, s)
        } else t = k < at.length - 1 ? 0.5 * T.MathUtils.smoothstep(t, 1 - s, 1) : 0
      }
      index[i * 4] = ids[k]
      index[i * 4 + 1] = ids[Math.min(ids.length - 1, k + 1)]
      weight[i * 4] = 1 - t
      weight[i * 4 + 1] = t
    }
    g.setAttribute('skinIndex', new T.BufferAttribute(index, 4))
    g.setAttribute('skinWeight', new T.BufferAttribute(weight, 4))
    this.geometries.push(g)
    return this
  }
  done(): Hide {
    const out = new T.BufferGeometry(),
      total = this.geometries.reduce((n, g) => n + g.getAttribute('position').count, 0),
      index: number[] = []
    for (const [name, size, make] of [
      ['position', 3, Float32Array],
      ['normal', 3, Float32Array],
      ['color', 3, Float32Array],
      ['surf', 3, Float32Array],
      ['skinIndex', 4, Uint16Array],
      ['skinWeight', 4, Float32Array],
    ] as const) {
      const a = new make(total * size)
      let from = 0
      for (const g of this.geometries) {
        const b = g.getAttribute(name).array
        a.set(b, from)
        from += b.length
      }
      out.setAttribute(name, new T.BufferAttribute(a, size))
    }
    let base = 0
    for (const g of this.geometries) {
      for (const i of g.index!.array) index.push(i + base)
      base += g.getAttribute('position').count
      g.dispose()
    }
    out.setIndex(index)
    out.userData.shared = true
    return { bones: this.bones, geometry: out }
  }
}
const along: V3 = [-Math.PI / 2, 0, 0] // a loft that runs from tail to nose: its y becomes -z
const makers: Record<Species, () => Hide> = {
  // A tall plains animal with a shield of horn, a striped back and a beard of feelers.
  grazer() {
    const legs: Joint[] = []
    for (const [n, x, z] of [
      ['a', -0.5, -0.75],
      ['b', 0.5, -0.75],
      ['c', -0.48, 0.85],
      ['d', 0.48, 0.85],
    ] as const)
      legs.push(
        [n + '1', 'hips', [x, 1.65, z]],
        [n + '2', n + '1', [x * 1.04, 0.86, z + (z < 0 ? 0.08 : 0.16)]],
        [n + '3', n + '2', [x * 1.04, 0.26, z + (z < 0 ? -0.02 : 0.02)]],
      )
    const b = new Body([
      ['hips', null, [0, 1.7, 0.2]],
      ['n1', 'hips', [0, 1.95, -1.05]],
      ['n2', 'n1', [0, 2.35, -1.6]],
      ['head', 'n2', [0, 2.62, -2.05]],
      ['jaw', 'head', [0, 2.46, -2.2]],
      ['t1', 'hips', [0, 1.85, 1.25]],
      ['t2', 't1', [0, 1.5, 1.9]],
      ['t3', 't2', [0, 1.1, 2.5]],
      ...legs,
    ])
    const fur = (a: number, y: number) => {
      const back = -Math.cos(a) // 1 on the back
      const stripe = Math.sin(y * 9 + Math.sin(a * 2) * 1.2) > 0.35
      return back > 0.2 ? (stripe ? 0x5d4630 : 0x94744e) : back > -0.35 ? 0xa98a60 : 0xcdb78f
    }
    b.part(['hips'], (c) => {
      loft(
        c,
        [
          { y: -1.45, w: 0.22, d: 0.26, z: -0.05 },
          { y: -1.1, w: 0.52, d: 0.6 },
          { y: -0.5, w: 0.66, d: 0.72, z: 0.02 },
          { y: 0.1, w: 0.64, d: 0.74, z: 0.06 },
          { y: 0.7, w: 0.62, d: 0.78, z: -0.02 },
          { y: 1.15, w: 0.42, d: 0.56, z: -0.12 },
        ],
        {
          color: fur,
          rough: 0.92,
          seg: 26,
          sub: 5,
          round: [0.6, 0.6],
          bump: (a, y) => Math.sin(a * 9 + y * 4) * 0.008,
        },
        [0, 1.72, 0],
        [-Math.PI / 2, 0, 0],
      )
      for (let i = 0; i < 9; i++)
        c.cone(
          0xe6d8b4,
          0,
          2.42 - Math.abs(i - 4) * 0.045,
          -0.85 + i * 0.25,
          0.1,
          0.34 - Math.abs(i - 3) * 0.03,
          0.2,
          { rough: 0.5, rot: [0.5, 0, 0], sides: 7 },
        )
    })
    b.part(
      ['hips', 'n1', 'n2', 'head'],
      (c) =>
        sweep(
          c,
          [
            [0, 1.8, -0.7],
            [0, 2, -1.15],
            [0, 2.35, -1.62],
            [0, 2.62, -2.02],
          ],
          [0.6, 0.46, 0.33, 0.27],
          (t) => (Math.sin(t * 24) > 0.3 ? 0x6b5238 : 0xa08058),
          { rough: 0.92, seg: 18, sub: 6 },
        ),
      0.9,
    )
    b.part(['head'], (c) => {
      loft(
        c,
        [
          { y: -0.28, w: 0.26, d: 0.3 },
          { y: 0.05, w: 0.27, d: 0.31 },
          { y: 0.42, w: 0.18, d: 0.21, z: -0.03 },
          { y: 0.72, w: 0.15, d: 0.16, z: -0.06 },
        ],
        {
          color: (a) => (Math.cos(a) > 0.2 ? 0xbfa67c : 0x8d6e4a),
          rough: 0.85,
          seg: 20,
          sub: 5,
          round: [0.5, 0.7],
        },
        [0, 2.64, -2.02],
        along,
      )
      for (const s of [-1, 1]) {
        sweep(
          c,
          [
            [s * 0.18, 2.84, -1.98],
            [s * 0.5, 3.1, -1.8],
            [s * 0.66, 3.5, -1.95],
            [s * 0.5, 3.8, -2.25],
          ],
          [0.1, 0.085, 0.055, 0.008],
          (t) => (t > 0.7 ? 0x4a3d2e : 0xe2d4b0),
          { rough: 0.45, seg: 9, sub: 5 },
        )
        c.ball(0x16100a, s * 0.235, 2.72, -2.2, 0.1, 0.12, 0.12, { rough: 0.08 })
          .ball(0xe9a23c, s * 0.262, 2.725, -2.225, 0.05, 0.07, 0.06, { rough: 0.1, glow: 0.35 })
          .ball(0x7c6040, s * 0.22, 2.8, -2.19, 0.12, 0.06, 0.17, { rough: 0.9 })
        loft(
          c,
          [
            { y: 0, w: 0.05, d: 0.03 },
            { y: 0.16, w: 0.1, d: 0.02 },
            { y: 0.36, w: 0.02, d: 0.01 },
          ],
          { color: 0x8d6e4a, rough: 0.9, seg: 8 },
          [s * 0.2, 2.74, -1.86],
          [0.4, 0, -s * 1.5],
        )
        c.ball(0x2a1c12, s * 0.07, 2.66, -2.79, 0.05, 0.05, 0.04, { rough: 0.5 })
      }
      // Horn plate
      loft(
        c,
        [
          { y: 0, w: 0.3, d: 0.05 },
          { y: 0.24, w: 0.36, d: 0.05, z: 0.06 },
          { y: 0.5, w: 0.2, d: 0.03, z: 0.2 },
        ],
        { color: (a, y) => (y > 0.36 ? 0x6a5540 : 0xd8c69c), rough: 0.5, seg: 14, round: [0.5, 0.5] },
        [0, 2.78, -2.06],
        [0.5, 0, 0],
      )
    })
    b.part(['jaw'], (c) => {
      loft(
        c,
        [
          { y: 0, w: 0.16, d: 0.08 },
          { y: 0.3, w: 0.13, d: 0.07 },
          { y: 0.5, w: 0.08, d: 0.05 },
        ],
        { color: 0xb89c72, rough: 0.9, seg: 12, round: [0.5, 0.8] },
        [0, 2.46, -2.18],
        along,
      )
      for (let i = 0; i < 7; i++)
        sweep(
          c,
          [
            [(i - 3) * 0.045, 2.42, -2.3 - (i % 2) * 0.12],
            [(i - 3) * 0.06, 2.2, -2.34 - (i % 2) * 0.1],
            [(i - 3) * 0.07, 2.02, -2.28 - (i % 2) * 0.1],
          ],
          [0.03, 0.02, 0.004],
          0xd98a5a,
          { rough: 0.5, seg: 5 },
        )
    })
    b.part(['hips', 't1', 't2', 't3'], (c) =>
      sweep(
        c,
        [
          [0, 1.85, 1],
          [0, 1.75, 1.45],
          [0, 1.45, 1.95],
          [0, 1.05, 2.55],
        ],
        [0.34, 0.2, 0.11, 0.05],
        (t) => (Math.sin(t * 30) > 0.2 ? 0x5d4630 : 0x94744e),
        { rough: 0.92, seg: 12, sub: 5 },
      ),
    )
    b.part(['t3'], (c) => void c.ball(0x4a3625, 0, 1, 2.62, 0.2, 0.36, 0.22, { rough: 1 }))
    for (const [n, x, z] of [
      ['a', -0.5, -0.75],
      ['b', 0.5, -0.75],
      ['c', -0.48, 0.85],
      ['d', 0.48, 0.85],
    ] as const) {
      const k = z < 0 ? 0.08 : 0.16,
        e = z < 0 ? -0.02 : 0.02
      b.part(
        [n + '1', n + '2', n + '3'],
        (c) =>
          sweep(
            c,
            [
              [x * 0.8, 1.95, z],
              [x * 1.02, 1.5, z - k * 0.4],
              [x * 1.04, 0.86, z + k],
              [x * 1.04, 0.3, z + e],
            ],
            [0.3, 0.3, 0.15, 0.115],
            (t) => (t > 0.72 ? 0x5a4632 : t > 0.45 ? 0x86683f : 0xa08058),
            { rough: 0.92, seg: 14, sub: 6 },
          ),
        0.5,
      )
      b.part([n + '3'], (c) => {
        loft(
          c,
          [
            { y: 0.01, w: 0.17, d: 0.2, z: -0.03 },
            { y: 0.14, w: 0.16, d: 0.18, z: -0.02 },
            { y: 0.34, w: 0.11, d: 0.12 },
          ],
          { color: (_a, y) => (y < 0.14 ? 0x2e241b : 0x5a4632), rough: 0.6, seg: 14 },
          [x * 1.04, 0, z + e],
        )
      })
    }
    return b.done()
  },
  // A low hunter: long skull, quills along the spine, glowing throat.
  prowler() {
    const spec = [
        ['a', -0.3, -0.55],
        ['b', 0.3, -0.55],
        ['c', -0.28, 0.62],
        ['d', 0.28, 0.62],
      ] as const,
      legs: Joint[] = []
    for (const [n, x, z] of spec)
      legs.push(
        [n + '1', z < 0 ? 'chest' : 'hips', [x, 0.86, z]],
        [n + '2', n + '1', [x * 1.1, 0.5, z + (z < 0 ? 0.14 : -0.1)]],
        [n + '3', n + '2', [x * 1.1, 0.16, z + (z < 0 ? -0.02 : 0.16)]],
      )
    const b = new Body([
      ['hips', null, [0, 0.92, 0.5]],
      ['chest', 'hips', [0, 0.92, -0.35]],
      ['neck', 'chest', [0, 1, -0.75]],
      ['head', 'neck', [0, 1.1, -1.08]],
      ['jaw', 'head', [0, 1.02, -1.14]],
      ['t1', 'hips', [0, 0.92, 0.85]],
      ['t2', 't1', [0, 0.86, 1.35]],
      ['t3', 't2', [0, 0.86, 1.85]],
      ...legs,
    ])
    const hide = (a: number, y: number) => {
      const back = -Math.cos(a)
      return back > 0.35
        ? Math.sin(y * 13) + Math.sin(a * 5) * 0.5 > 0.4
          ? 0x16262a
          : 0x2c4546
        : back > -0.4
          ? 0x45615a
          : 0x8a9a80
    }
    b.part(['t1', 'hips', 'chest', 'neck'], (c) =>
      loft(
        c,
        [
          { y: -0.9, w: 0.1, d: 0.11 },
          { y: -0.6, w: 0.25, d: 0.27, z: -0.02 },
          { y: -0.15, w: 0.24, d: 0.24, z: 0.04 },
          { y: 0.35, w: 0.31, d: 0.36, z: -0.03 },
          { y: 0.68, w: 0.24, d: 0.28, z: 0.02 },
          { y: 0.95, w: 0.17, d: 0.19, z: 0.1 },
        ],
        {
          color: hide,
          rough: 0.5,
          seg: 24,
          sub: 6,
          round: [0.4, 0.3],
          bump: (a, y) => Math.sin(a * 12) * Math.sin(y * 30) * 0.004,
        },
        [0, 0.92, 0],
        along,
      ),
    )
    b.part(['hips', 'chest', 'neck'], (c) => {
      for (let i = 0; i < 15; i++)
        for (const s of [-1, 0, 1]) {
          const z = -0.85 + i * 0.1,
            l = (0.24 + Math.sin((i / 14) * Math.PI) * 0.2) * (s ? 0.7 : 1)
          sweep(
            c,
            [
              [s * 0.07, 1.14 - Math.abs(i - 6) * 0.004, z],
              [s * 0.12, 1.16 + l * 0.6, z + l * 0.45],
              [s * 0.13, 1.17 + l * 0.75, z + l],
            ],
            [0.022, 0.014, 0.002],
            (t) => (t > 0.6 ? 0xff7a3a : 0x16262a),
            { rough: 0.35, seg: 5, sub: 2 },
          )
        }
    })
    b.part(['neck', 'head'], (c) =>
      sweep(
        c,
        [
          [0, 0.98, -0.72],
          [0, 1.06, -0.95],
          [0, 1.1, -1.12],
        ],
        [0.21, 0.17, 0.15],
        0x2c4546,
        { rough: 0.5, seg: 14 },
      ),
    )
    b.part(['head'], (c) => {
      loft(
        c,
        [
          { y: -0.1, w: 0.14, d: 0.13 },
          { y: 0.06, w: 0.165, d: 0.125 },
          { y: 0.24, w: 0.1, d: 0.085, z: 0.01 },
          { y: 0.48, w: 0.07, d: 0.05, z: 0.02 },
          { y: 0.56, w: 0.05, d: 0.035, z: 0.02 },
        ],
        {
          color: (a) => (Math.cos(a) < -0.3 ? 0x1f3336 : 0x4d6a62),
          rough: 0.42,
          seg: 18,
          sub: 5,
          round: [0.5, 0.8],
        },
        [0, 1.14, -1.08],
        along,
      )
      for (const s of [-1, 1]) {
        for (let i = 0; i < 2; i++)
          c.ball(
            0xffd24a,
            s * (0.125 - i * 0.03),
            1.19 + i * 0.015,
            -1.2 - i * 0.1,
            0.05 - i * 0.012,
            0.028,
            0.06,
            { rough: 0.05, glow: 2.2 },
          )
        c.ball(0x16262a, s * 0.12, 1.225, -1.19, 0.09, 0.03, 0.16, { rough: 0.5 })
        sweep(
          c,
          [
            [s * 0.12, 1.2, -1],
            [s * 0.22, 1.3, -0.86],
            [s * 0.2, 1.42, -0.68],
          ],
          [0.05, 0.032, 0.004],
          0xcfc4a4,
          { rough: 0.35, seg: 7 },
        )
        for (let i = 0; i < 6; i++)
          c.cone(
            0xf2ead0,
            s * (0.082 - i * 0.008),
            1.058,
            -1.3 - i * 0.055,
            0.022,
            0.075 - (i % 2) * 0.03,
            0.022,
            { rough: 0.25, rot: [Math.PI, 0, 0], sides: 5 },
          )
      }
    })
    b.part(['jaw'], (c) => {
      loft(
        c,
        [
          { y: 0, w: 0.11, d: 0.045 },
          { y: 0.24, w: 0.075, d: 0.035 },
          { y: 0.44, w: 0.045, d: 0.025 },
        ],
        { color: 0x5a7468, rough: 0.5, seg: 12, round: [0.5, 0.8] },
        [0, 1.03, -1.1],
        along,
      )
      c.box(0xa83a30, 0, 1.065, -1.28, 0.1, 0.01, 0.3, { rough: 0.3 })
      for (const s of [-1, 1])
        for (let i = 0; i < 6; i++)
          c.cone(0xf2ead0, s * (0.07 - i * 0.006), 1.08, -1.25 - i * 0.045, 0.02, 0.06, 0.02, {
            rough: 0.25,
            sides: 5,
          })
      for (let i = 0; i < 3; i++)
        c.ball(0xff6a2a, 0, 0.99 - i * 0.002, -1.1 - i * 0.07, 0.1 - i * 0.02, 0.035, 0.05, { glow: 1.1 })
    })
    b.part(['hips', 't1', 't2', 't3'], (c) => {
      sweep(
        c,
        [
          [0, 0.92, 0.7],
          [0, 0.9, 1],
          [0, 0.84, 1.4],
          [0, 0.88, 1.95],
        ],
        [0.17, 0.11, 0.07, 0.015],
        (t) => (Math.sin(t * 34) > 0.1 ? 0x16262a : 0x3a5650),
        { rough: 0.5, seg: 12, sub: 6 },
      )
    })
    for (const [n, x, z] of spec) {
      const front = z < 0,
        k = front ? 0.14 : -0.1,
        e = front ? -0.02 : 0.16
      b.part(
        [n + '1', n + '2', n + '3'],
        (c) =>
          sweep(
            c,
            [
              [x * 0.72, 0.98, z],
              [x * 1.05, 0.74, z + (front ? 0.05 : -0.08)],
              [x * 1.1, 0.5, z + k],
              [x * 1.1, 0.14, z + e],
            ],
            [0.17, 0.15, 0.068, 0.045],
            (t) => (t > 0.66 ? 0x1f3336 : 0x3a5650),
            { rough: 0.5, seg: 12, sub: 6 },
          ),
        0.5,
      )
      b.part([n + '3'], (c) => {
        c.ball(0x1f3336, x * 1.1, 0.07, z + e - 0.05, 0.13, 0.11, 0.2, { rough: 0.5 })
        for (let i = -1; i < 2; i++)
          sweep(
            c,
            [
              [x * 1.1 + i * 0.04, 0.07, z + e - 0.12],
              [x * 1.1 + i * 0.052, 0.07, z + e - 0.18],
              [x * 1.1 + i * 0.056, 0.01, z + e - 0.23],
            ],
            [0.024, 0.018, 0.002],
            (t) => (t > 0.4 ? 0xe6dcc0 : 0x1f3336),
            { rough: 0.3, seg: 6 },
          )
      })
    }
    return b.done()
  },
  // Thirty metres of sand worm. It stands out of the dune from y 0, the rest is below.
  worm() {
    const names = ['s0', 's1', 's2', 's3', 's4', 's5', 'head'],
      bones: Joint[] = names.map((n, i) => [n, i ? names[i - 1] : null, [0, -5 + i * 2.4, 0]])
    for (let i = 0; i < 3; i++)
      bones.push(['m' + i, 'head', [Math.sin(i * 2.094) * 0.95, 10.4, Math.cos(i * 2.094) * 0.95]])
    const b = new Body(bones)
    b.part(names, (c) => {
      loft(
        c,
        [
          { y: -7, w: 1.9, d: 1.9 },
          { y: -3, w: 1.85, d: 1.85 },
          { y: 2, w: 1.62, d: 1.62 },
          { y: 6, w: 1.42, d: 1.42 },
          { y: 9, w: 1.28, d: 1.28 },
          { y: 10.4, w: 1.3, d: 1.3 },
        ],
        {
          color: (a, y) => {
            const f = (((y / 0.62) % 1) + 1) % 1
            return f < 0.16
              ? 0x5a3222
              : Math.sin(a * 11 + Math.floor(y / 0.62) * 2) > 0.6
                ? 0x9a6a44
                : 0xb98458
          },
          rough: 0.8,
          seg: 32,
          sub: 24,
          bump: (a, y) => {
            const f = (((y / 0.62) % 1) + 1) % 1
            return Math.sin(f * Math.PI) * 0.13 + Math.sin(a * 8 + Math.floor(y / 0.62)) * 0.03
          },
        },
      )
      for (let j = 0; j < 15; j++)
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * 6.283 + (j % 2) * 0.5,
            y = -0.4 + j * 0.62,
            r = 1.66 - y * 0.03
          c.cone(0x6a4028, Math.cos(a) * r, y, Math.sin(a) * r, 0.22, 0.5, 0.3, {
            rough: 0.5,
            rot: [0.5 * Math.sin(a), 0, -0.9 * Math.cos(a)],
            sides: 6,
          })
        }
    })
    b.part(['head'], (c) => {
      // Throat with rings of teeth.
      c.ring(0xc06a4a, 0, 10.42, 0, 1.12, 0.26, { rough: 0.45, rot: [Math.PI / 2, 0, 0] }).tube(
        0x2a0a08,
        0,
        9.9,
        0,
        2.1,
        1,
        2.1,
        { rough: 0.6, sides: 24 },
      )
      for (let j = 0; j < 3; j++)
        for (let i = 0; i < 16 - j * 3; i++) {
          const a = (i / (16 - j * 3)) * 6.283 + j * 0.2,
            r = 1.02 - j * 0.24
          sweep(
            c,
            [
              [Math.cos(a) * r, 10.42 - j * 0.12, Math.sin(a) * r],
              [Math.cos(a) * (r - 0.06), 10.8 - j * 0.14, Math.sin(a) * (r - 0.06)],
              [Math.cos(a) * (r - 0.34), 10.94 - j * 0.14, Math.sin(a) * (r - 0.34)],
            ],
            [0.085, 0.06, 0.006],
            0xf0e6c8,
            { rough: 0.3, seg: 6, sub: 2 },
          )
        }
      c.ball(0xff7a30, 0, 9.95, 0, 0.9, 0.9, 0.9, { glow: 1.1 })
      for (let i = 0; i < 9; i++)
        c.ball(
          0x1a0f0a,
          Math.cos(i * 0.698) * 1.34,
          9.9 + (i % 2) * 0.2,
          Math.sin(i * 0.698) * 1.34,
          0.17,
          0.17,
          0.17,
          { rough: 0.06 },
        )
    })
    for (let i = 0; i < 3; i++) {
      const a = i * 2.094,
        s = Math.sin(a),
        k = Math.cos(a)
      b.part(['m' + i], (c) => {
        sweep(
          c,
          [
            [s * 1.05, 10.1, k * 1.05],
            [s * 1.7, 11, k * 1.7],
            [s * 1.75, 12.3, k * 1.75],
            [s * 0.95, 13.4, k * 0.95],
          ],
          [0.42, 0.44, 0.3, 0.03],
          (t) => (t > 0.7 ? 0xe9dcb8 : Math.sin(t * 26) > 0.2 ? 0x8a5638 : 0xa9724a),
          { rough: 0.6, seg: 14, sub: 6, flat: 0.72 },
        )
        for (let j = 0; j < 6; j++) {
          const y = 11 + j * 0.36,
            r = 1.36 - Math.max(0, j - 2) * 0.14
          for (const q of [-0.16, 0.16])
            c.cone(0xf0e6c8, s * r + k * q, y, k * r - s * q, 0.11, 0.42, 0.11, {
              rough: 0.3,
              rot: [-k * 1.3, 0, s * 1.3],
              sides: 6,
            })
        }
      })
    }
    return b.done()
  },
  // A knee-high armoured scuttler with six legs, two pincers and lamps on stalks.
  crawler() {
    const bones: Joint[] = [
        ['hips', null, [0, 0.42, 0]],
        ['clawL', 'hips', [-0.34, 0.4, -0.42]],
        ['clawR', 'hips', [0.34, 0.4, -0.42]],
        ['tail', 'hips', [0, 0.45, 0.45]],
      ],
      spots: [string, number, number][] = []
    for (let i = 0; i < 6; i++) {
      const s = i % 2 ? 1 : -1,
        z = -0.24 + Math.floor(i / 2) * 0.28
      spots.push(['l' + i, s, z])
      bones.push(['l' + i, 'hips', [s * 0.34, 0.4, z]], ['k' + i, 'l' + i, [s * 0.74, 0.62, z * 1.6]])
    }
    const b = new Body(bones)
    b.part(['hips'], (c) => {
      loft(
        c,
        [
          { y: -0.56, w: 0.2, d: 0.08 },
          { y: -0.3, w: 0.42, d: 0.2, z: 0.02 },
          { y: 0.06, w: 0.5, d: 0.26, z: 0.03 },
          { y: 0.36, w: 0.38, d: 0.18 },
          { y: 0.5, w: 0.22, d: 0.1, z: -0.02 },
        ],
        {
          color: (a, y) =>
            Math.cos(a) > 0.1
              ? 0xb58a62
              : Math.sin(y * 24) > 0.55
                ? 0x3a2430
                : Math.cos(a * 3) > 0.8
                  ? 0xd9743a
                  : 0x7a3f3a,
          rough: 0.35,
          seg: 24,
          sub: 6,
          round: [0.5, 0.6],
          bump: (a, y) => (Math.cos(a) < 0 ? Math.abs(Math.sin(y * 12)) * 0.022 : 0),
        },
        [0, 0.46, 0],
        along,
      )
      for (let i = 0; i < 5; i++)
        for (const s of [-1, 1])
          c.cone(0xe6c89a, s * 0.3, 0.64 - Math.abs(i - 2) * 0.035, -0.28 + i * 0.16, 0.07, 0.16, 0.07, {
            rough: 0.35,
            rot: [0.3, 0, -s * 0.6],
            sides: 6,
          })
      for (const s of [-1, 1]) {
        sweep(
          c,
          [
            [s * 0.1, 0.5, -0.48],
            [s * 0.15, 0.68, -0.55],
            [s * 0.14, 0.76, -0.62],
          ],
          [0.025, 0.018, 0.018],
          0x7a3f3a,
          { rough: 0.4, seg: 6 },
        )
        c.ball(0x9dfff0, s * 0.14, 0.78, -0.64, 0.085, 0.085, 0.085, { glow: 2.6, rough: 0.1 })
        for (let i = 0; i < 2; i++)
          sweep(
            c,
            [
              [s * (0.05 + i * 0.05), 0.4, -0.52],
              [s * (0.07 + i * 0.05), 0.34, -0.64],
              [s * (0.03 + i * 0.02), 0.27, -0.66],
            ],
            [0.028, 0.02, 0.005],
            0x3a2430,
            { rough: 0.3, seg: 6 },
          )
      }
    })
    b.part(['tail'], (c) =>
      sweep(
        c,
        [
          [0, 0.46, 0.4],
          [0, 0.58, 0.72],
          [0, 0.86, 0.82],
          [0, 1, 0.62],
        ],
        [0.12, 0.08, 0.055, 0.008],
        (t) => (t > 0.78 ? 0xffb04a : Math.sin(t * 30) > 0.3 ? 0x3a2430 : 0x7a3f3a),
        { rough: 0.35, seg: 10, sub: 6 },
      ),
    )
    for (const s of [-1, 1])
      b.part([s < 0 ? 'clawL' : 'clawR'], (c) => {
        sweep(
          c,
          [
            [s * 0.3, 0.4, -0.38],
            [s * 0.5, 0.36, -0.58],
            [s * 0.42, 0.32, -0.8],
          ],
          [0.06, 0.055, 0.05],
          0x7a3f3a,
          { rough: 0.35, seg: 9 },
        )
        loft(
          c,
          [
            { y: 0, w: 0.06, d: 0.05 },
            { y: 0.14, w: 0.13, d: 0.09 },
            { y: 0.26, w: 0.09, d: 0.07 },
          ],
          { color: 0xd9743a, rough: 0.3, seg: 14, round: [0.5, 0.5] },
          [s * 0.42, 0.32, -0.78],
          along,
        )
        for (const q of [-1, 1])
          sweep(
            c,
            [
              [s * 0.42 + q * 0.06, 0.32, -1],
              [s * 0.42 + q * 0.11, 0.32, -1.14],
              [s * 0.42 + q * 0.015, 0.31, -1.27],
            ],
            [0.05, 0.038, 0.004],
            (t) => (t > 0.6 ? 0x2a1a20 : 0xd9743a),
            { rough: 0.3, seg: 8 },
          )
      })
    for (const [n, s, z] of spots) {
      b.part([n], (c) =>
        sweep(
          c,
          [
            [s * 0.3, 0.42, z],
            [s * 0.55, 0.62, z * 1.3],
            [s * 0.74, 0.62, z * 1.6],
          ],
          [0.06, 0.05, 0.042],
          0x7a3f3a,
          { rough: 0.35, seg: 8 },
        ),
      )
      b.part(['k' + n[1]], (c) =>
        sweep(
          c,
          [
            [s * 0.74, 0.62, z * 1.6],
            [s * 0.9, 0.34, z * 1.85],
            [s * 0.98, 0, z * 2],
          ],
          [0.045, 0.034, 0.006],
          (t) => (t > 0.55 ? 0x2a1a20 : 0x9a5a44),
          { rough: 0.35, seg: 8 },
        ),
      )
    }
    return b.done()
  },
  // A ray of the sky: broad soft wings, a lit belly and a ribbon tail.
  flier() {
    const bones: Joint[] = [
      ['hips', null, [0, 0, 0]],
      ['t1', 'hips', [0, 0, 0.9]],
      ['t2', 't1', [0, 0, 1.9]],
      ['t3', 't2', [0, 0, 2.9]],
    ]
    for (const s of [-1, 1])
      for (let i = 1; i < 4; i++)
        bones.push([
          (s < 0 ? 'L' : 'R') + i,
          i > 1 ? (s < 0 ? 'L' : 'R') + (i - 1) : 'hips',
          [s * (0.35 + (i - 1) * 0.85), 0, 0],
        ])
    const b = new Body(bones)
    b.part(['hips'], (c) => {
      loft(
        c,
        [
          { y: -1, w: 0.16, d: 0.1 },
          { y: -0.4, w: 0.42, d: 0.2 },
          { y: 0.2, w: 0.5, d: 0.25 },
          { y: 0.7, w: 0.36, d: 0.18 },
          { y: 0.98, w: 0.26, d: 0.1 },
        ],
        {
          color: (a, y) =>
            Math.cos(a) < 0 ? (Math.sin(y * 9) * Math.sin(a * 6) > 0.35 ? 0x9fd0dc : 0x2f5f7a) : 0xe8f0ea,
          rough: 0.4,
          seg: 24,
          sub: 6,
          round: [0.5, 0.7],
        },
        [0, 0, 0],
        along,
      )
      for (const s of [-1, 1]) {
        c.ball(0x0c1216, s * 0.36, 0.06, -0.72, 0.12, 0.1, 0.16, { rough: 0.06 })
        sweep(
          c,
          [
            [s * 0.18, 0, -0.95],
            [s * 0.27, -0.03, -1.3],
            [s * 0.18, -0.02, -1.52],
          ],
          [0.09, 0.07, 0.012],
          0x2f5f7a,
          { rough: 0.4, seg: 8, flat: 0.45 },
        )
        for (let i = 0; i < 4; i++)
          c.ball(0x8ff0ff, s * 0.2, -0.2 + Math.abs(i - 1.5) * 0.02, -0.4 + i * 0.27, 0.07, 0.04, 0.12, {
            glow: 2,
          })
      }
    })
    for (const s of [-1, 1]) {
      const q = s < 0 ? 'L' : 'R'
      b.part(['hips', q + '1', q + '2', q + '3'], (c) => {
        // The wing is a flat loft from root to tip.
        loft(
          c,
          [
            { y: 0, w: 0.9, d: 0.16, x: 0 },
            { y: 0.8, w: 0.86, d: 0.09, x: 0.04 },
            { y: 1.7, w: 0.58, d: 0.05, x: 0.26 },
            { y: 2.4, w: 0.28, d: 0.03, x: 0.62 },
            { y: 2.85, w: 0.05, d: 0.012, x: 0.98 },
          ],
          {
            color: (a, y) =>
              Math.cos(a) * s > 0.05
                ? 0xe2ece8
                : Math.sin(y * 7 + Math.sin(a) * 3) > 0.45
                  ? 0x9fd0dc
                  : 0x2f5f7a,
            rough: 0.42,
            seg: 26,
            sub: 6,
          },
          [s * 0.2, 0, 0],
          [(s * -Math.PI) / 2, 0, (s * -Math.PI) / 2],
        )
      })
    }
    b.part(['hips', 't1', 't2', 't3'], (c) => {
      sweep(
        c,
        [
          [0, 0, 0.8],
          [0, 0, 1.6],
          [0, 0, 2.6],
          [0, 0, 3.7],
        ],
        [0.13, 0.07, 0.04, 0.008],
        (t) => (t > 0.75 ? 0x8ff0ff : 0x2f5f7a),
        { rough: 0.4, seg: 9, sub: 6 },
      )
      for (const s of [-1, 1])
        loft(
          c,
          [
            { y: 0, w: 0.16, d: 0.012 },
            { y: 0.34, w: 0.08, d: 0.008, x: 0.14 },
            { y: 0.5, w: 0.01, d: 0.004, x: 0.3 },
          ],
          { color: 0x9fd0dc, rough: 0.4, seg: 10 },
          [0, 0, 3.2],
          [(s * -Math.PI) / 2, 0, (s * -Math.PI) / 2],
        )
    })
    return b.done()
  },
}
const hides = new Map<Species, Hide>()
const tints: Record<Species, number[]> = {
  grazer: [0xffffff, 0xe6d2b8, 0xcbb8a8, 0xfff0dc],
  prowler: [0xffffff, 0xd8c8e8, 0xc8e8d0, 0xffd8c0],
  worm: [0xffffff, 0xe8d0c0],
  crawler: [0xffffff, 0xd0e0ff, 0xffe0b0, 0xd8ffd8],
  flier: [0xffffff, 0xffd8e8, 0xd8ffe8, 0xfff0c8],
}
const ease = (now: number, to: number, rate: number, dt: number) =>
  now + (to - now) * (1 - Math.exp(-rate * dt))

// A heavy fall: slow over the edge, fast at the end, one small bounce, then still.
function topple(t: number, long: number) {
  const u = t / long
  if (u < 1) return u * u * (1.35 - 0.35 * u)
  const b = (u - 1) / 0.45
  return b < 1 ? 1 - Math.sin(b * Math.PI) * 0.055 : 1
}
export class Beast {
  root = new T.Group()
  knock = 0 // set for one frame when the body meets the ground
  private since = -1 // seconds since it fell
  private tip = 1 // side it falls to
  private mesh: T.SkinnedMesh
  private material: Matter
  private skeleton: T.Skeleton
  private bones = new Map<string, T.Bone>()
  private rest = new Map<string, T.Vector3>()
  private species: Species
  private phase: number
  private walk = 0
  private fall = 0
  private up = 0
  private off: number
  private age = 0

  constructor(kind: Kind, seed: number) {
    this.species = (kind in makers ? kind : 'grazer') as Species
    let hide = hides.get(this.species)
    if (!hide) hides.set(this.species, (hide = makers[this.species]()))
    const r = rng(Math.floor(Math.abs(seed) * 7919) + 11),
      list: T.Bone[] = [],
      at = new Map(hide.bones.map(([n, , p]) => [n, p]))
    for (const [name, parent, p] of hide.bones) {
      const o = new T.Bone(),
        q = parent ? at.get(parent)! : [0, 0, 0]
      o.position.set(p[0] - q[0], p[1] - q[1], p[2] - q[2])
      if (parent) this.bones.get(parent)!.add(o)
      this.bones.set(name, o)
      this.rest.set(name, o.position.clone())
      list.push(o)
    }
    this.material = matter({ wear: 0.05, rim: 0.12 })
    const tint = tints[this.species]
    this.material.userData.u.tint.value.setHex(tint[Math.floor(r() * tint.length)])
    this.mesh = new T.SkinnedMesh(hide.geometry, this.material)
    this.mesh.add(list[0])
    this.mesh.updateMatrixWorld(true)
    this.skeleton = new T.Skeleton(list)
    this.mesh.bind(this.skeleton)
    this.mesh.castShadow = this.mesh.receiveShadow = true
    this.mesh.boundingSphere = new T.Sphere(
      new T.Vector3(0, this.species === 'worm' ? 5 : 1, 0),
      this.species === 'worm' ? 16 : 4.5,
    )
    this.root.add(this.mesh)
    this.root.scale.setScalar(0.88 + r() * 0.26)
    this.phase = r() * 6.28
    this.off = r() * 50
  }
  private turn(name: string, x = 0, y = 0, z = 0) {
    this.bones.get(name)!.rotation.set(x, y, z)
  }
  pose(p: { speed: number; attack: number; down: boolean; hurt: number; t: number }, dt: number) {
    const t = p.t + this.off,
      { material: m } = this,
      hit = p.attack > 0 ? Math.sin(Math.min(1, p.attack) * Math.PI) : 0
    m.userData.u.flash.value = Math.max(0, Math.min(1, p.hurt)) * 0.5
    this.walk = ease(this.walk, p.speed, 8, dt)
    this.knock = 0
    const big4 = this.species === 'grazer',
      legged = big4 || this.species === 'prowler'
    if (p.down) {
      // Seen for the first time as a carcass: it already lies there.
      const first = this.since < 0 && this.walk === 0 && this.age < 0.1
      if (this.since < 0) this.tip = Math.sin(this.off * 7) > 0 ? 1 : -1
      const was = this.since
      this.since = first ? 9 : Math.max(0, this.since) + dt
      const long = big4 ? 0.85 : 0.5
      this.fall = legged ? topple(this.since, long) : ease(this.fall, 1, 4.2, dt)
      if (was < long && this.since >= long && !first) this.knock = big4 ? 4 : 2.4
    } else {
      this.since = -1
      this.fall = ease(this.fall, 0, 5, dt)
    }
    this.age += dt
    // Legs give way before the body tips. A last shiver runs through them afterwards.
    const late = this.since < 0 ? 0 : this.since,
      bend = this.since < 0 ? 0 : T.MathUtils.smoothstep(late, 0, big4 ? 0.45 : 0.3),
      shiver = this.since < 0 ? 0 : Math.exp(-late * 1.3) * bend
    const k = this.fall,
      hips = this.bones.get('hips') ?? this.bones.get('s0')!,
      base = this.rest.get('hips') ?? this.rest.get('s0')!
    const live = 1 - k
    if (this.species === 'grazer' || this.species === 'prowler') {
      const big = this.species === 'grazer',
        stride = big ? 1.9 : 1.15,
        pace = Math.min(1, this.walk / (big ? 2 : 1.5)),
        run = T.MathUtils.smoothstep(this.walk, big ? 3.4 : 3, big ? 6.5 : 7)
      this.phase += (dt * this.walk * 3.3) / stride / (1 + run * 0.7)
      const f = this.phase
      hips.position.copy(base)
      hips.position.y +=
        (Math.abs(Math.sin(f)) * 0.05 * pace + Math.sin(f) * 0.12 * run) * (big ? 1.3 : 0.9) * live -
        (k * (big ? 0.5 : 0.58) + bend * (big ? 0.12 : 0.14)) * base.y +
        Math.sin(t * 1.6) * 0.012 * live
      hips.position.z = base.z - hit * (big ? 0.5 : 0.7) * live
      hips.rotation.set(
        Math.sin(f) * 0.09 * run * live -
          hit * 0.12 * live -
          Math.sin(Math.min(1, late * 2) * Math.PI) * 0.16,
        k * 0.14 * this.tip,
        Math.sin(f) * 0.025 * pace * live + k * 1.35 * this.tip,
      )
      const legs = ['a', 'b', 'c', 'd']
      legs.forEach((n, i) => {
        // Trot at walking pace, bound when running.
        const trot = i === 0 || i === 3 ? 0 : Math.PI,
          bound = i < 2 ? 0.4 * i : Math.PI * 0.9 + 0.4 * (i - 2),
          a = f + trot * (1 - run) + bound * run,
          swing = Math.sin(a) * (0.34 + run * 0.38) * pace,
          lift = Math.max(0, Math.cos(a)) * (0.55 + run * 0.6) * pace,
          front = i < 2
        // Dead legs fold by different amounts, so the body does not look like a toy on its side.
        const fold = 0.55 + 0.45 * Math.sin(i * 2.4 + this.off),
          kick = Math.sin(t * 17 + i * 2.1) * shiver * 0.16,
          give = bend * (0.35 + 0.65 * k)
        this.turn(
          n + '1',
          -swing * live -
            (front ? 1 : -1) * give * (0.2 + fold * 0.5) +
            kick +
            (front ? hit * 0.35 : -hit * 0.2) * live,
          0,
          // The upper pair sinks down onto the lower one.
          ((i % 2 ? 1 : -1) * this.tip > 0 ? -1 : 0.15) * this.tip * k * 0.3,
        )
        this.turn(n + '2', (front ? 1 : -1) * (lift * 1.15 * live + give * (0.35 + fold * 0.9) - kick))
        this.turn(n + '3', (front ? 1 : 1) * (lift * 0.7 - swing * 0.15) * live + give * 0.45)
      })
      const graze = big
          ? T.MathUtils.smoothstep(Math.sin(t * 0.21), 0.1, 0.5) * (1 - pace) * live * (1 - hit)
          : 0,
        look = Math.sin(t * 0.5) * Math.sin(t * 0.23 + 2) * (1 - pace * 0.7) * live
      if (big) {
        // The neck arrives later than the body and lands with a whip.
        const neck = this.since < 0 ? 0 : topple(Math.max(0, late - 0.22), 0.95)
        this.turn(
          'n1',
          -graze * 0.95 +
            Math.sin(f * 2) * 0.05 * pace * live -
            hit * 0.7 * live +
            (bend - neck) * 0.5 -
            neck * 0.35,
          look * 0.25,
          neck * 0.22 * this.tip,
        )
        this.turn('n2', -graze * 0.55 - hit * 0.2 * live - neck * 0.3, look * 0.3, neck * 0.2 * this.tip)
        this.turn('head', graze * 0.25 + hit * 0.5 - Math.sin(f * 2) * 0.05 * pace, look * 0.35)
        this.turn('jaw', graze * (0.12 + 0.1 * Math.sin(t * 7)) + hit * 0.3)
        // The jaw hangs down when it opens.
        this.bones.get('jaw')!.rotation.x *= -1
      } else {
        this.turn('chest', Math.sin(f + 1.2) * 0.1 * run * live, look * 0.1)
        this.turn(
          'neck',
          -0.12 + hit * 0.35 * live - run * 0.1 * live - k * 0.25,
          look * 0.35,
          k * 0.25 * this.tip,
        )
        this.turn('head', 0.1 - hit * 0.2, look * 0.3, 0)
        this.turn('jaw', -(0.06 + Math.sin(t * 2.3) * 0.03 + hit * 0.8 + run * 0.14 + k * 0.3))
      }
      for (const [i, n] of ['t1', 't2', 't3'].entries())
        this.turn(
          n,
          (big ? -0.05 : 0.08) + Math.sin(t * 1.3 - i) * 0.06 + run * 0.15 * live,
          Math.sin(t * (big ? 1.7 : 1.2) - i * 0.9) * (big ? 0.24 : 0.28) * live +
            Math.sin(f - i) * 0.14 * pace,
        )
    } else if (this.species === 'worm') {
      // Calm worms swim with only a hump above the sand. They rear up to strike.
      const rear = p.down ? 1 : Math.max(hit, this.walk < 1.5 ? 0.62 : 0.16)
      this.up = ease(this.up, rear, hit > 0 ? 9 : 1.7, dt)
      const u = this.up,
        strike = hit
      hips.position.set(0, base.y - (1 - u) * 7.5 - k * 1.5, 0)
      hips.rotation.set(-(1 - u) * 0.35, 0, 0)
      for (let i = 1; i < 6; i++)
        this.turn(
          's' + i,
          (1 - u) * -0.3 - strike * 0.2 * (i / 3) + Math.sin(t * 0.9 - i * 0.7) * 0.07 * live - k * 0.3,
          0,
          Math.sin(t * 0.7 - i * 0.6) * 0.09 * live + k * 0.1,
        )
      this.turn('head', -0.18 - strike * 0.35 + Math.sin(t * 1.1) * 0.08 * live, 0, Math.sin(t * 0.8) * 0.06)
      const open = Math.max(strike, 0.28 + Math.sin(t * 1.4) * 0.12) * live + k * 0.9
      for (let i = 0; i < 3; i++) {
        const a = i * 2.094
        this.bones
          .get('m' + i)!
          .quaternion.setFromAxisAngle(new T.Vector3(Math.cos(a), 0, -Math.sin(a)), open * 0.85 - 0.1)
      }
    } else if (this.species === 'crawler') {
      const pace = Math.min(1, this.walk / 1.2)
      this.phase += dt * this.walk * 4.6
      hips.position.copy(base)
      hips.position.y +=
        Math.abs(Math.sin(this.phase)) * 0.03 * pace +
        Math.sin(t * 2) * 0.008 +
        hit * 0.1 * live -
        k * 0.12 +
        // Thrown onto its back.
        Math.sin(k * Math.PI) * 0.34
      hips.position.z = -hit * 0.35 * live
      hips.rotation.set(
        hit * 0.3 * live,
        Math.sin(this.phase) * 0.05 * pace * live + Math.sin(late * 9) * 0.05 * shiver,
        k * Math.PI * this.tip,
      )
      for (let i = 0; i < 6; i++) {
        const s = i % 2 ? 1 : -1,
          a = this.phase + ((i % 2) + Math.floor(i / 2)) * Math.PI,
          lift = Math.max(0, Math.cos(a)) * 0.5 * pace
        this.turn(
          'l' + i,
          0,
          Math.sin(a) * 0.45 * pace * s * -1,
          s * (lift * 0.7 + k * 0.5 + Math.sin(t * 15 + i) * 0.22 * shiver),
        )
        this.turn('k' + i, 0, 0, -s * (lift * 0.4 + k * 1.1))
      }
      for (const [n, s] of [
        ['clawL', -1],
        ['clawR', 1],
      ] as const)
        this.turn(
          n,
          -0.1 + Math.sin(t * 1.5 + s) * 0.08 + hit * 0.5,
          s * (Math.sin(t * 1.1 + s) * 0.1 + hit * 0.45),
          0,
        )
      this.turn('tail', Math.sin(t * 1.2) * 0.1 - hit * 0.9, Math.sin(t * 0.9) * 0.16)
    } else {
      // Long glides between slow beats.
      const beat = 0.35 + 0.65 * T.MathUtils.smoothstep(Math.sin(t * 0.5), -0.2, 0.5)
      this.phase += dt * (2.2 + Math.min(3, this.walk * 0.12) + (p.hurt > 0 ? 3 : 0))
      const f = this.phase
      hips.position.y = Math.sin(f + 0.6) * -0.12 * beat * live
      hips.rotation.set(Math.sin(f) * 0.05 * live, 0, Math.sin(t * 0.37) * 0.16 * live + k * 2.6)
      for (const [q, s] of [
        ['L', -1],
        ['R', 1],
      ] as const)
        for (let i = 1; i < 4; i++)
          this.turn(
            q + i,
            0,
            0,
            s * ((Math.sin(f - (i - 1) * 0.75) * (0.24 + i * 0.06) * beat + 0.06) * live - k * 0.35),
          )
      for (let i = 1; i < 4; i++)
        this.turn('t' + i, Math.sin(f * 0.8 - i) * 0.1, Math.sin(t * 1.1 - i * 0.8) * 0.16)
    }
  }
  dispose() {
    this.root.removeFromParent()
    this.skeleton.dispose()
    this.material.dispose()
  }
}
