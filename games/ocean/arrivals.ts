// Swordfish, big fish, seahorse, eel, jellyfish, polar bear, crocodile and pelican.
// Every model has length 1, faces -z and is scaled by the caller.
import * as T from 'three'
import { clamp } from '../common/net'
import { Form, type Coat } from './anatomy'
import type { Kind } from './data'
import { blend, fin, Forge, loft, tube, type Vec } from './forge'
import { flippers, mouthed, shade, speck, swim, type Maker, type Pose, type Rig } from './rig'

const both = (make: (s: 1 | -1) => void) => {
  make(1)
  make(-1)
}
const eyes = (f: Forge, form: Form, z: number, a: number, r: number, iris: number, lid: number) => {
  const [x, y] = form.point(z, a)
  both((s) => f.add('ball', lid, [x * 0.965 * s, y, z], [r * 1.1, r * 2.5, r * 2.6]))
  f.eyes(x * 0.985, y, z, r, iris)
}
const gill = (f: Forge, form: Form, z: number, color: number, r = 0.003) =>
  both((s) =>
    f.shape(
      tube(
        form
          .trace(
            [
              [z - 0.05, 0.75],
              [z - 0.008, 1.15],
              [z, 1.65],
              [z - 0.02, 2.15],
              [z - 0.07, 2.55],
            ],
            1.004,
          )
          .map(([x, y, q]) => [x * s, y, q] as Vec),
        r,
        r * 0.6,
        color,
        5,
        15,
      ),
    ),
  )
const crescent = (span: number, sweep: number, root: number, thick: number) => [
  [-span, sweep + 0.018, sweep + 0.034, 0.002],
  [-span * 0.55, sweep * 0.5, sweep * 0.5 + root * 0.75, thick * 0.55],
  [0, -root * 0.55, root * 0.6, thick],
  [span * 0.55, sweep * 0.5, sweep * 0.5 + root * 0.75, thick * 0.55],
  [span, sweep + 0.018, sweep + 0.034, 0.002],
]
const ease = (dt: number, k: number) => Math.min(1, dt * k)

// A limb of two segments that hangs from a hip and ends in a paw or a claw.
function limb(
  r: Rig,
  parent: ReturnType<Rig['joint']>,
  at: Vec,
  upper: number,
  lower: number,
  thick: number,
  paint: number,
  foot: (f: Forge, y: number) => void,
) {
  const hip = r.joint(parent, at),
    knee = r.joint(hip, [0, -upper, 0]),
    skin = r.material({ rough: 0.8 })
  r.mesh(
    hip,
    new Forge()
      .shape(
        tube(
          [
            [0, thick * 0.5, 0],
            [0, -upper * 0.5, 0.004],
            [0, -upper, 0],
          ],
          thick,
          thick * 0.78,
          paint,
          14,
          8,
        ),
      )
      .add('ball', paint, [0, -upper, 0], [thick * 1.6, thick * 1.7, thick * 1.6])
      .add('ball', paint, [0, 0, 0], [thick * 1.75, thick * 2.9, thick * 2.7])
      .build(),
    skin,
  )
  const f = new Forge().shape(
    tube(
      [
        [0, thick * 0.3, 0],
        [0, -lower * 0.55, 0],
        [0, -lower, 0],
      ],
      thick * 0.8,
      thick * 0.7,
      paint,
      14,
      6,
    ),
  )
  foot(f, -lower)
  r.mesh(knee, f.build(), skin)
  return { hip, knee }
}

type Arrival =
  'swordfish' | 'bluefin' | 'grouper' | 'seahorse' | 'eel' | 'jellyfish' | 'bear' | 'crocodile' | 'pelican'
export const arrivals: Record<Arrival & Kind, Maker> = {
  swordfish(r) {
    const back = 0x1d2f4d
    const form = new Form([
      [-0.246, 0.003, 0.004, 0.004, 0.002],
      [-0.236, 0.018, 0.02, 0.017, 0.001],
      [-0.2, 0.034, 0.045, 0.036],
      [-0.14, 0.051, 0.069, 0.06],
      [-0.05, 0.062, 0.084, 0.08],
      [0.06, 0.058, 0.077, 0.073],
      [0.18, 0.038, 0.05, 0.047],
      [0.29, 0.018, 0.021, 0.02],
      [0.35, 0.009, 0.011, 0.011],
      [0.366, 0.004, 0.009, 0.009],
    ])
    const coat: Coat = (s, v) =>
      blend(
        shade(back, 0x56789a, 0xe8eef0, -0.05, 0.3)(s),
        0x9a7a4e,
        s > 0 && s < 0.35 ? 0.18 + 0.1 * Math.sin(v * 40) : 0,
      )
    r.wave = { k: 4.4, a: 0.004, b: -0.07, c: 0.175 }
    const jaw = mouthed(
      r,
      form,
      coat,
      { from: -0.245, to: -0.178, lip: -0.25, front: -0.2, flesh: 0xb98a8c },
      { rough: 0.2, metal: 0.25, detail: 'hide' },
      {
        rows: 62,
        sides: 28,
        open: 0.75,
        rest: 0.06,
        extra(f) {
          // The bill: broad, flat and sharp along both edges.
          f.shape(
            loft(
              [
                [-0.5, 0.0015, 0.001, 0.001, 0.004],
                [-0.46, 0.006, 0.0025, 0.0025, 0.004],
                [-0.36, 0.011, 0.0045, 0.004, 0.004],
                [-0.27, 0.016, 0.0085, 0.007, 0.004],
                [-0.215, 0.026, 0.022, 0.01, 0.005],
              ],
              (s, u) => blend(0x26344a, 0x6c7f92, s < 0 ? 0.7 : u * 0.3),
              20,
              12,
            ),
          )
          eyes(f, form, -0.186, 1.18, 0.0135, 0x3f6fa8, 0x0d1726)
          gill(f, form, -0.118, 0x22384f)
          f.shape(
            fin(crescent(0.2, 0.15, 0.05, 0.02), (_, u) => blend(back, 0x0f1828, Math.abs(u - 0.5) * 2), 22),
            [0, 0, 0.352],
          )
          // A tall sickle on the back that never folds.
          f.shape(
            fin(
              [
                [0, -0.07, 0.06, 0.016],
                [0.06, -0.035, 0.035, 0.012],
                [0.13, 0.018, 0.042, 0.007],
                [0.17, 0.062, 0.07, 0.002],
              ],
              back,
            ),
            [0, 0.07, -0.085],
          )
          f.shape(
            fin(
              [
                [0, -0.03, 0.03, 0.012],
                [0.05, 0.005, 0.03, 0.006],
                [0.075, 0.035, 0.045, 0.002],
              ],
              back,
            ),
            [0, -0.055, 0.17],
            [1, -1, 1],
          )
          both((s) =>
            f.shape(
              fin(
                [
                  [0, -0.04, 0.045, 0.01],
                  [0.016, 0.005, 0.034, 0.002],
                ],
                back,
                5,
                6,
              ),
              [s * 0.008, 0, 0.325],
              [1, 1, 1],
              [0, 0, (-s * Math.PI) / 2],
            ),
          )
        },
      },
    )
    const fins = flippers(
      r,
      [0.045, -0.045, -0.115],
      fin(
        [
          [0, -0.018, 0.026, 0.013],
          [0.07, 0.012, 0.05, 0.008],
          [0.145, 0.075, 0.09, 0.002],
        ],
        back,
      ),
      0.75,
      0.03,
    )
    return (p) => {
      swim(r, p, 10.5, 0.42, 0.25)
      jaw(p)
      fins(p)
    }
  },
  bluefin(r) {
    const back = 0x0f2238,
      gold = 0xe2b63c
    const form = new Form([
      [-0.5, 0.002, 0.003, 0.003, -0.006],
      [-0.482, 0.024, 0.024, 0.025, -0.005],
      [-0.42, 0.06, 0.068, 0.066, -0.002],
      [-0.31, 0.1, 0.122, 0.116],
      [-0.15, 0.122, 0.15, 0.146],
      [0.02, 0.108, 0.134, 0.126],
      [0.16, 0.068, 0.086, 0.08],
      [0.28, 0.028, 0.034, 0.032],
      [0.35, 0.014, 0.014, 0.014],
      [0.38, 0.006, 0.011, 0.011],
    ])
    const coat: Coat = (s, v, a) => {
      const c = shade(back, 0x6d8ea6, 0xf0f4f4, 0.02, 0.34)(s)
      return s < 0.05 && v > 0.35 && speck(v, a, 1.5) > 0.55 ? blend(c, 0xffffff, 0.5) : c
    }
    r.wave = { k: 4.1, a: 0.006, b: -0.08, c: 0.175 }
    const jaw = mouthed(
      r,
      form,
      coat,
      {
        from: -0.499,
        to: -0.41,
        lip: -0.32,
        front: -0.1,
        flesh: 0xb98a8c,
        teeth: { n: 22, size: [0.004, 0.006, 0.004] },
      },
      { rough: 0.18, metal: 0.3, detail: 'scales' },
      {
        rows: 64,
        sides: 30,
        open: 0.74,
        rest: 0.1,
        extra(f) {
          eyes(f, form, -0.408, 1.2, 0.0145, 0xd8d2b4, 0x14283c)
          gill(f, form, -0.285, 0x23405a, 0.0034)
          f.shape(
            fin(crescent(0.2, 0.14, 0.058, 0.024), (_, u) => blend(back, 0x31506a, Math.abs(u - 0.5)), 20),
            [0, 0, 0.37],
          )
          f.shape(
            fin(
              [
                [0, -0.1, 0.08, 0.02],
                [0.05, -0.06, 0.05, 0.013],
                [0.1, -0.01, 0.02, 0.003],
              ],
              back,
            ),
            [0, 0.136, -0.13],
          )
          for (const s of [-1, 1]) {
            f.shape(
              fin(
                [
                  [0, -0.05, 0.035, 0.018],
                  [0.06, 0.012, 0.04, 0.008],
                  [0.1, 0.07, 0.08, 0.002],
                ],
                blend(back, gold, 0.25),
              ),
              [0, s * 0.108, 0.07],
              [1, s, 1],
            )
            for (let i = 0; i < 8; i++) {
              const z = 0.13 + i * 0.028,
                y = form.point(z, s > 0 ? 0 : Math.PI)[1]
              f.shape(
                fin(
                  [
                    [0, 0, 0.022, 0.008],
                    [0.022, 0.016, 0.03, 0.001],
                  ],
                  gold,
                  4,
                  4,
                ),
                [0, y * 0.97, z],
                [1, s, 1],
              )
            }
            f.shape(
              fin(
                [
                  [0, -0.045, 0.045, 0.01],
                  [0.016, 0, 0.03, 0.002],
                ],
                0x1a1a22,
                5,
                6,
              ),
              [s * 0.012, 0, 0.35],
              [1, 1, 1],
              [0, 0, (-s * Math.PI) / 2],
            )
          }
        },
      },
    )
    const fins = flippers(
      r,
      [0.108, -0.015, -0.235],
      fin(
        [
          [0, -0.02, 0.036, 0.018],
          [0.06, 0.02, 0.06, 0.011],
          [0.12, 0.09, 0.1, 0.002],
        ],
        back,
      ),
      0.3,
      0.03,
    )
    return (p) => {
      swim(r, p, 9.5, 0.4, 0.25)
      jaw(p)
      fins(p)
    }
  },
  grouper(r) {
    const mud = 0x6a5a3c,
      pale = 0xc9b98a
    const form = new Form([
      [-0.5, 0.004, 0.006, 0.006, -0.03],
      [-0.488, 0.048, 0.03, 0.034, -0.03],
      [-0.44, 0.088, 0.072, 0.074, -0.022],
      [-0.35, 0.118, 0.13, 0.128, -0.006],
      [-0.22, 0.132, 0.172, 0.17],
      [-0.06, 0.124, 0.178, 0.168],
      [0.1, 0.094, 0.14, 0.128],
      [0.23, 0.056, 0.088, 0.082],
      [0.31, 0.03, 0.07, 0.066],
      [0.345, 0.014, 0.064, 0.06],
    ])
    const coat: Coat = (s, v, a) => {
      const base = blend(pale, mud, s * 0.75 + 0.45),
        bar = Math.sin(v * 27 + Math.sin(a * 2) * 0.9) > 0.35 ? 0.28 : 0,
        dot = speck(v, a, 1.35) > 0.42 ? 0.5 : 0
      return blend(blend(base, 0x3b3222, bar), 0x241d14, dot)
    }
    const trim = (s: number, u: number) =>
      Math.sin(u * 34 + s * 9) > 0.55 ? 0x2c2418 : blend(mud, 0x8c7c50, u)
    r.wave = { k: 4.4, a: 0.008, b: -0.06, c: 0.15 }
    const jaw = mouthed(
      r,
      form,
      coat,
      {
        from: -0.499,
        to: -0.375,
        lip: -0.05,
        front: 0.15,
        flesh: 0xc98d80,
        high: 0.55,
        low: 0.6,
        teeth: { n: 30, size: [0.004, 0.008, 0.004] },
      },
      { rough: 0.5, detail: 'scales' },
      {
        rows: 90,
        sides: 40,
        open: 0.92,
        rest: 0.12,
        extra(f) {
          eyes(f, form, -0.395, 0.72, 0.0155, 0xd8a550, 0x2a2115)
          gill(f, form, -0.255, 0x2c2417, 0.0045)
          // Spines in front, a soft lobe behind.
          f.shape(
            fin(
              [
                [0, -0.24, 0.24, 0.024],
                [0.05, -0.22, 0.25, 0.016],
                [0.085, -0.08, 0.27, 0.01],
                [0.115, 0.13, 0.26, 0.003],
              ],
              trim,
              14,
              20,
            ),
            [0, 0.15, 0],
          )
          for (let i = 0; i < 9; i++)
            f.add(
              'cone',
              0xb9a877,
              [0, 0.215 + (i % 2) * 0.006, -0.21 + i * 0.033],
              [0.011, 0.055, 0.011],
              [0.35, 0, 0],
            )
          f.shape(
            fin(
              [
                [0, -0.06, 0.1, 0.02],
                [0.06, -0.01, 0.13, 0.012],
                [0.1, 0.05, 0.12, 0.003],
              ],
              trim,
            ),
            [0, -0.1, 0.15],
            [1, -1, 1],
          )
          f.shape(
            fin(
              [
                [-0.12, 0.05, 0.12, 0.003],
                [-0.085, 0.01, 0.15, 0.012],
                [0, -0.04, 0.165, 0.02],
                [0.085, 0.01, 0.15, 0.012],
                [0.12, 0.05, 0.12, 0.003],
              ],
              trim,
              18,
            ),
            [0, 0, 0.33],
          )
          both((s) =>
            f.shape(
              fin(
                [
                  [0, -0.03, 0.03, 0.014],
                  [0.08, 0, 0.05, 0.01],
                  [0.12, 0.04, 0.06, 0.003],
                ],
                trim,
              ),
              [s * 0.045, -0.15, -0.15],
              [1, -1, 1],
              [-0.25, 0, s * 0.35],
            ),
          )
        },
      },
    )
    const fins = flippers(
      r,
      [0.118, -0.05, -0.215],
      fin(
        [
          [0, -0.045, 0.045, 0.018],
          [0.09, -0.04, 0.085, 0.013],
          [0.15, 0, 0.095, 0.004],
        ],
        trim,
      ),
      0.5,
      0.35,
    )
    return (p) => {
      swim(r, p, 6, 0.26, 0.65)
      jaw(p)
      fins(p)
    }
  },
  seahorse(r) {
    // Upright, so the long axis is y. The tail is a spiral that grips whatever is near.
    const body = r.joint(r.tilt, [0, 0, 0]),
      gold = 0xf0a63a,
      rust = 0xb95f24
    const ringed = (_: number, u: number) =>
      blend(Math.sin(u * 92) > 0.25 ? gold : rust, 0xffe3a0, Math.sin(u * 9) * 0.2)
    const f = new Forge()
    const spine: Vec[] = [
      [0, 0.3, -0.02],
      [0, 0.22, 0.035],
      [0, 0.1, 0.03],
      [0, -0.02, -0.015],
      [0, -0.14, 0.01],
      [0, -0.24, 0.05],
    ]
    // Neck, belly and the start of the tail share one plated column.
    const thick = [0.052, 0.058, 0.084, 0.094, 0.062, 0.036]
    const g = tube(spine, 1, 1, ringed, 16, 52),
      at = g.getAttribute('position'),
      path = new T.CatmullRomCurve3(spine.map((p) => new T.Vector3(...p))),
      c = new T.Vector3()
    for (let j = 0; j <= 52; j++) {
      const u = j / 52
      path.getPointAt(u, c)
      const x = u * (thick.length - 1),
        i = Math.min(thick.length - 2, Math.floor(x)),
        w = (thick[i] + (thick[i + 1] - thick[i]) * (x - i)) * (1 + 0.07 * Math.sin(u * 92))
      for (let k = 0; k <= 16; k++) {
        const n = j * 17 + k
        at.setXYZ(
          n,
          c.x + (at.getX(n) - c.x) * w * (j === 52 ? 2.86 : 1) * 0.82,
          c.y + (at.getY(n) - c.y) * w,
          c.z + (at.getZ(n) - c.z) * w * (j === 52 ? 2.86 : 1),
        )
      }
    }
    g.computeVertexNormals()
    f.shape(g)
    const curl: Vec[] = Array.from({ length: 16 }, (_, i) => {
      const a = (i / 15) * 7.4,
        d = 0.115 * (1 - i / 17)
      return [0, -0.355 + Math.cos(a) * d, -0.01 + Math.sin(a) * d * 0.95 + 0.02] as Vec
    })
    f.shape(tube([[0, -0.2, 0.04], ...curl], 0.046, 0.009, ringed, 10, 60))
    for (let i = 0; i < 7; i++)
      f.add(
        'cone',
        rust,
        [0, 0.2 - i * 0.062, 0.088 + Math.sin(i * 0.7) * 0.012 - Math.max(0, i - 3) * 0.02],
        [0.022, 0.05, 0.022],
        [1.7, 0, 0],
      )
    r.mesh(body, f.build(), r.material({ rough: 0.55 }))
    const head = r.joint(body, [0, 0.285, -0.012]),
      h = new Forge()
    h.add('ball', gold, [0, 0.062, -0.03], [0.108, 0.13, 0.14])
      .add('ball', rust, [0, 0.012, -0.008], [0.1, 0.1, 0.11])
      .shape(
        tube(
          [
            [0, 0.05, -0.09],
            [0, 0.03, -0.17],
            [0, 0.018, -0.235],
          ],
          0.034,
          0.026,
          (_, u) => blend(gold, 0xffd98a, u),
          12,
          10,
        ),
      )
      .add('ring', rust, [0, 0.016, -0.24], [0.06, 0.06, 0.05])
      .eyes(0.05, 0.065, -0.062, 0.0145, 0xffe9a8, 0.15)
    for (let i = 0; i < 5; i++)
      h.add(
        'cone',
        rust,
        [Math.sin(i * 1.256) * 0.026, 0.145, -0.02 + Math.cos(i * 1.256) * 0.026],
        [0.02, 0.06, 0.02],
        [Math.cos(i * 1.256) * 0.4, 0, -Math.sin(i * 1.256) * 0.4],
      )
    both((s) => h.add('cone', rust, [s * 0.05, 0.1, -0.02], [0.02, 0.045, 0.02], [0, 0, -s * 1.1]))
    r.mesh(head, h.build(), r.material({ rough: 0.55 }))
    const sail = r.joint(body, [0, 0.02, 0.085]),
      clear = r.material({ side: T.DoubleSide, rough: 0.3 })
    r.mesh(
      sail,
      new Forge()
        .shape(
          fin(
            [
              [0, -0.07, 0.07, 0.008],
              [0.06, -0.085, 0.085, 0.005],
              [0.095, -0.05, 0.06, 0.002],
            ],
            (s, u) => (Math.sin(s * 22) > 0 ? 0xffe2a0 : blend(gold, 0xffffff, u * 0.4)),
            8,
            24,
          ),
          [0, 0, 0],
          [1, 1, 1],
          [Math.PI / 2, 0, 0],
        )
        .build(),
      clear,
    )
    const ears = [1, -1].map((s) => {
      const j = r.joint(head, [s * 0.048, 0.03, 0.012])
      r.mesh(
        j,
        new Forge()
          .shape(
            fin(
              [
                [0, -0.018, 0.018, 0.006],
                [0.04, -0.03, 0.03, 0.004],
                [0.06, -0.015, 0.018, 0.001],
              ],
              0xffdf9c,
              6,
              8,
            ),
            [0, 0, 0],
            [1, 1, 1],
            [0, 0, (-s * Math.PI) / 2],
          )
          .build(),
        clear,
      )
      return { j, s }
    })
    return (p) => {
      body.position.y = Math.sin(p.t * 1.6) * 0.03
      // Lean into the swim, never lie flat.
      body.rotation.x +=
        (clamp(-p.climb * 0.9, -0.9, 0.9) - Math.min(0.5, p.speed * 0.22) - body.rotation.x) * ease(p.dt, 5)
      body.rotation.z = -p.turn * 0.3 + Math.sin(p.t * 0.9) * 0.04
      head.rotation.x = p.bite * 0.5 + Math.sin(p.t * 0.7) * 0.06
      const beat = p.t * (p.run ? 46 : 32)
      sail.rotation.y = Math.sin(beat) * 0.35
      for (const { j, s } of ears) j.rotation.y = s * Math.sin(beat * 0.9 + s) * 0.5
    }
  },
  eel(r) {
    const green = 0x8a8a34,
      dark = 0x352c16
    const form = new Form([
      [-0.5, 0.002, 0.003, 0.003, 0.002],
      [-0.494, 0.009, 0.009, 0.008, 0.001],
      [-0.468, 0.018, 0.02, 0.016, 0.001],
      [-0.43, 0.028, 0.034, 0.029],
      [-0.37, 0.034, 0.046, 0.045],
      [-0.25, 0.034, 0.05, 0.048],
      [0, 0.032, 0.046, 0.042],
      [0.25, 0.024, 0.036, 0.031],
      [0.42, 0.012, 0.02, 0.017],
      [0.5, 0.002, 0.005, 0.005],
    ])
    const coat: Coat = (s, v, a) =>
      blend(blend(0xd9c76a, green, s * 0.6 + 0.5), dark, speck(v * 2.2, a, 1.5) > 0.12 ? 0.82 : 0)
    r.wave = { k: 9.5, a: 0.012, b: 0.03, c: 0.1 }
    const jaw = mouthed(
      r,
      form,
      coat,
      {
        from: -0.499,
        to: -0.425,
        lip: -0.15,
        front: -0.1,
        flesh: 0xd99a8e,
        high: 0.5,
        low: 0.5,
        teeth: { n: 22, size: [0.0035, 0.011, 0.0035], lower: 1 },
      },
      { rough: 0.3, detail: 'hide' },
      {
        rows: 120,
        sides: 26,
        open: 0.85,
        rest: 0.3,
        extra(f) {
          eyes(f, form, -0.452, 0.95, 0.0066, 0xf3e3a0, 0x2b2412)
          both((s) => f.add('bead', 0x1c160a, [s * 0.033, -0.002, -0.365], [0.006, 0.012, 0.016]))
          both((s) =>
            f.shape(
              tube(
                [
                  [s * 0.008, 0.008, -0.49],
                  [s * 0.012, 0.016, -0.503],
                ],
                0.0028,
                0.0014,
                0xd9c76a,
                5,
                2,
              ),
            ),
          )
          // One ribbon of fin from the neck around the tail.
          const band = (s: number, u: number) =>
            u > 0.75 ? 0xe8dc9a : blend(green, dark, Math.sin(s * 60) > 0 ? 0.6 : 0.15)
          const ribbon = (sections: number[][], side: 1 | -1, sides: number) => {
            const g = fin(sections, band, 6, sides),
              p = g.getAttribute('position')
            // Rooted in the skin all the way down the tapering tail.
            for (let i = 0; i < p.count; i++)
              p.setY(
                i,
                side * p.getY(i) +
                  form.point(clamp(p.getZ(i), -0.49, 0.495), side > 0 ? 0 : Math.PI)[1] * 0.85,
              )
            g.computeVertexNormals()
            f.shape(g)
          }
          ribbon(
            [
              [0, -0.36, 0.49, 0.012],
              [0.018, -0.33, 0.505, 0.008],
              [0.032, -0.27, 0.51, 0.002],
            ],
            1,
            64,
          )
          ribbon(
            [
              [0, -0.02, 0.49, 0.012],
              [0.012, 0.01, 0.505, 0.006],
              [0.022, 0.05, 0.51, 0.002],
            ],
            -1,
            44,
          )
        },
      },
    )
    return (p) => {
      swim(r, p, 6.4, 0.5, 0.3)
      jaw(p)
    }
  },
  jellyfish(r) {
    const bell = r.joint(r.tilt, [0, 0.16, 0]),
      rose = 0xf3a8d4,
      milk = 0xe9f4ff
    const film = (glow: number, opacity: number) => {
      const m = r.material({ side: T.DoubleSide, rough: 0.15, glow: { value: glow } })
      m.transparent = true
      m.opacity = opacity
      return m
    }
    const cap = (w: number, h: number, paint: (u: number, a: number) => number) => {
      const g = new T.SphereGeometry(0.5, 40, 16, 0, Math.PI * 2, 0, Math.PI * 0.56),
        p = g.getAttribute('position'),
        tint = new Float32Array(p.count * 3),
        c = new T.Color()
      for (let i = 0; i < p.count; i++) {
        const a = Math.atan2(p.getZ(i), p.getX(i)),
          u = clamp(0.5 - p.getY(i), 0, 1),
          lobe = 1 + Math.max(0, u - 0.4) * 0.16 * Math.cos(a * 16)
        p.setXYZ(i, p.getX(i) * w * lobe, p.getY(i) * h, p.getZ(i) * w * lobe)
        c.setHex(paint(u, a))
        tint.set([c.r, c.g, c.b], i * 3)
      }
      g.setAttribute('color', new T.BufferAttribute(tint, 3))
      g.computeVertexNormals()
      return g
    }
    r.mesh(
      bell,
      new Forge()
        .shape(
          cap(0.72, 0.62, (u, a) =>
            blend(milk, Math.cos(a * 16) > 0.2 ? 0xd86fb4 : rose, clamp(u * 1.5, 0, 1)),
          ),
        )
        .build(),
      film(0.34, 0.62),
    )
    // Four horseshoes glow through the bell.
    const core = new Forge()
    for (let i = 0; i < 4; i++)
      core.add(
        'ring',
        0xff7ec2,
        [Math.cos(i * 1.57) * 0.12, 0.14, Math.sin(i * 1.57) * 0.12],
        [0.2, 0.2, 0.3],
        [Math.PI / 2, 0, 0],
      )
    r.mesh(bell, core.build(), film(0.6, 0.9))
    const arms = Array.from({ length: 4 }, (_, i) => {
      const a = i * 1.571 + 0.4,
        j = r.joint(bell, [Math.cos(a) * 0.07, 0.04, Math.sin(a) * 0.07]),
        k = r.joint(j, [0, -0.24, 0]),
        frill = (from: number) => {
          const f = new Forge()
          for (let n = 0; n < 7; n++)
            f.add(
              'ball',
              n % 2 ? milk : rose,
              [Math.sin(n * 2.1 + from) * 0.022, -n * 0.038, Math.cos(n * 1.7 + from) * 0.022],
              [0.085 - n * 0.006 - from * 0.02, 0.06, 0.03],
              [0, n * 1.1, 0],
            )
          return f.build()
        }
      r.mesh(j, frill(0), film(0.35, 0.7))
      r.mesh(k, frill(1), film(0.35, 0.6))
      return { j, k, a }
    })
    const threads = Array.from({ length: 12 }, (_, i) => {
      const a = (i / 12) * Math.PI * 2,
        j = r.joint(bell, [Math.cos(a) * 0.33, -0.02, Math.sin(a) * 0.33]),
        long = 0.42 + (i % 3) * 0.09
      r.mesh(
        j,
        new Forge()
          .shape(
            tube(
              [
                [0, 0, 0],
                [0.015, -long * 0.35, 0.01],
                [-0.012, -long * 0.7, -0.01],
                [0.01, -long, 0],
              ],
              0.008,
              0.002,
              (_, u) => blend(0xff9ad0, milk, u),
              5,
              12,
            ),
          )
          .build(),
        film(0.4, 0.75),
      )
      return { j, a }
    })
    let k = Math.random() * 6
    return (p) => {
      // A quick squeeze, then a long glide.
      k += p.dt * (p.run || p.dash ? 6.5 : 2.1 + Math.min(1.5, p.speed))
      const phase = (k % (Math.PI * 2)) / (Math.PI * 2),
        squeeze =
          phase < 0.3
            ? Math.sin((phase / 0.3) * Math.PI * 0.5)
            : Math.cos(((phase - 0.3) / 0.7) * Math.PI * 0.5),
        drift = clamp(p.speed * 0.35, 0, 0.9)
      bell.scale.set(1 - squeeze * 0.2, 1 + squeeze * 0.16, 1 - squeeze * 0.2)
      bell.position.y = 0.16 + squeeze * 0.05
      bell.rotation.x = -drift * 0.7 + Math.sin(p.t * 0.6) * 0.06
      bell.rotation.z = -p.turn * 0.3 + Math.sin(p.t * 0.5 + 1) * 0.06
      for (const { j, k: low, a } of arms) {
        j.rotation.set(
          drift * 0.9 + Math.sin(p.t * 1.1 + a) * 0.13,
          0,
          Math.cos(p.t * 0.9 + a) * 0.13 + p.turn * 0.2,
        )
        low.rotation.set(
          drift * 0.5 + Math.sin(p.t * 1.1 + a - 1) * 0.2,
          0,
          Math.cos(p.t * 0.9 + a - 1) * 0.2,
        )
      }
      for (const { j, a } of threads)
        j.rotation.set(
          drift * 1.1 + Math.sin(k - 1.1 + a) * 0.12 + Math.sin(a) * (0.16 - squeeze * 0.28),
          0,
          -Math.cos(a) * (0.16 - squeeze * 0.28) + Math.sin(p.t + a) * 0.07,
        )
    }
  },
  bear(r) {
    const fur = 0xf3eddc,
      dusk = 0xcfc4a8,
      ink = 0x1a1716
    const body = r.joint(r.tilt, [0, 0, 0])
    const coat: Coat = (s, v, a) =>
      blend(blend(dusk, fur, s * 0.6 + 0.72), 0xb9ad90, speck(v, a, 1.9) > 0.6 ? 0.22 : 0)
    const torso = new Form([
      [-0.31, 0.05, 0.055, 0.055, 0.12],
      [-0.25, 0.076, 0.082, 0.086, 0.112],
      [-0.15, 0.106, 0.126, 0.118, 0.098],
      [-0.04, 0.12, 0.112, 0.136, 0.084],
      [0.1, 0.128, 0.106, 0.15, 0.082],
      [0.24, 0.134, 0.13, 0.142, 0.082],
      [0.34, 0.108, 0.112, 0.12, 0.072],
      [0.4, 0.05, 0.06, 0.06, 0.06],
      [0.42, 0.008, 0.01, 0.01, 0.06],
    ])
    r.mesh(
      body,
      new Forge()
        .shape(torso.build(coat, 46, 26))
        .add('ball', fur, [0, 0.08, 0.415], [0.045, 0.06, 0.05])
        .build(),
      r.material({ rough: 0.95 }),
    )
    const head = r.joint(body, [0, 0.135, -0.27])
    const skull = new Form([
      [-0.235, 0.003, 0.004, 0.004, -0.018],
      [-0.228, 0.024, 0.02, 0.02, -0.018],
      [-0.19, 0.033, 0.028, 0.032, -0.014],
      [-0.145, 0.04, 0.036, 0.038, -0.008],
      [-0.105, 0.058, 0.058, 0.05, 0.002],
      [-0.05, 0.07, 0.068, 0.064, 0.004],
      [0.01, 0.068, 0.062, 0.066, 0],
      [0.06, 0.05, 0.05, 0.05, -0.004],
      [0.075, 0.004, 0.004, 0.004, -0.004],
    ])
    const jaw = mouthed(
      r,
      skull,
      (s, v, a) => coat(s, v, a),
      {
        from: -0.233,
        to: -0.125,
        lip: -0.3,
        front: -0.35,
        flesh: 0x8a5a62,
        low: 0.4,
        teeth: { n: 14, size: [0.008, 0.016, 0.008] },
      },
      { rough: 0.9 },
      {
        on: head,
        rows: 44,
        sides: 26,
        open: 0.7,
        extra(f) {
          f.add('ball', fur, [0, -0.012, 0.045], [0.15, 0.16, 0.17])
          f.add('ball', ink, [0, -0.008, -0.232], [0.036, 0.024, 0.02])
          f.eyes(0.041, 0.032, -0.123, 0.0068, 0x2a1b12)
          both((s) =>
            f
              .add('ball', fur, [s * 0.056, 0.064, -0.03], [0.04, 0.042, 0.02])
              .add('ball', 0x8b7d6b, [s * 0.056, 0.064, -0.037], [0.024, 0.026, 0.014]),
          )
        },
      },
    )
    const paw = (f: Forge, y: number) => {
      f.add('ball', fur, [0, y + 0.008, -0.018], [0.098, 0.056, 0.12])
      for (const x of [-0.026, -0.009, 0.009, 0.026])
        f.add('cone', ink, [x, y - 0.002, -0.07], [0.009, 0.022, 0.009], [-1.9, 0, 0])
    }
    const legs = [
      limb(r, body, [0.07, 0.035, -0.15], 0.115, 0.11, 0.054, fur, paw),
      limb(r, body, [-0.07, 0.035, -0.15], 0.115, 0.11, 0.054, fur, paw),
      limb(r, body, [0.074, 0.035, 0.25], 0.115, 0.11, 0.062, fur, paw),
      limb(r, body, [-0.074, 0.035, 0.25], 0.115, 0.11, 0.062, fur, paw),
    ]
    let k = 0
    return (p) => {
      const go = Math.min(1, p.speed * 1.4),
        gallop = p.land && p.run && p.speed > 1.4
      k += p.dt * (p.land ? 2.2 + p.speed * (gallop ? 4.6 : 5.4) : 4 + p.speed * 1.5)
      if (p.land) {
        body.position.y =
          (gallop ? Math.abs(Math.sin(k)) * 0.035 : Math.sin(k * 2) * 0.006) * go + (p.rest ? -0.1 : 0)
        body.rotation.x = gallop ? Math.sin(k) * 0.09 * go : 0
        body.rotation.z = Math.sin(k) * 0.03 * go
        legs.forEach(({ hip, knee }, i) => {
          // Left and right together in a gallop, diagonal pairs in a walk.
          const back = i > 1,
            f = gallop
              ? k + (back ? 2.2 : 0) + (i % 2) * 0.35
              : k + (i === 1 || i === 2 ? Math.PI : 0) + (back ? 0.4 : 0),
            s = Math.sin(f)
          hip.rotation.x = p.rest ? (back ? -1.15 : 1.1) : s * (gallop ? 0.75 : 0.5) * go
          knee.rotation.x = p.rest
            ? back
              ? 1.5
              : 0.35
            : -Math.max(0, Math.cos(f)) * (back ? -0.7 : 0.75) * go
        })
      } else {
        // Dog paddle: the front paws pull, the hind legs trail as a rudder.
        body.position.y = Math.sin(k * 0.5) * 0.008
        body.rotation.set(0.05, 0, -p.turn * 0.25)
        legs.forEach(({ hip, knee }, i) => {
          const s = Math.sin(k + (i % 2) * Math.PI)
          hip.rotation.x = i > 1 ? -1.1 + s * 0.12 : -0.2 + s * 0.95
          knee.rotation.x = i > 1 ? 0.3 : 0.35 - Math.max(0, Math.cos(k + (i % 2) * Math.PI)) * 0.7
        })
      }
      head.rotation.x +=
        ((p.land ? -0.1 + Math.sin(p.t * 0.7) * 0.06 : 0.28) + p.bite * 0.35 - head.rotation.x) *
        ease(p.dt, 8)
      head.rotation.y +=
        (-p.turn * 0.5 + (p.land && go < 0.1 ? Math.sin(p.t * 0.5) * 0.5 : 0) - head.rotation.y) *
        ease(p.dt, 4)
      jaw(p)
    }
  },
  crocodile(r) {
    const moss = 0x4b5531,
      clay = 0xb9ad7c
    const form = new Form([
      [-0.5, 0.004, 0.006, 0.004, -0.004],
      [-0.494, 0.028, 0.017, 0.013, -0.005],
      [-0.47, 0.034, 0.02, 0.017, -0.005],
      [-0.42, 0.029, 0.018, 0.019, -0.006],
      [-0.36, 0.035, 0.023, 0.025, -0.004],
      [-0.31, 0.06, 0.038, 0.037],
      [-0.27, 0.07, 0.043, 0.046],
      [-0.22, 0.067, 0.044, 0.05],
      [-0.12, 0.1, 0.062, 0.068],
      [0.02, 0.108, 0.068, 0.072],
      [0.12, 0.084, 0.061, 0.06],
      [0.25, 0.042, 0.052, 0.042],
      [0.38, 0.018, 0.042, 0.03],
      [0.5, 0.003, 0.014, 0.01],
    ])
    const coat: Coat = (s, v, a) => {
      const plate = Math.sin(v * 130) * 0.5 + Math.sin(a * 22) * 0.5,
        base = blend(
          moss,
          0x2a3019,
          s * 0.4 + 0.3 + (plate > 0.3 ? 0.25 : 0) + (Math.sin(v * 30) > 0.5 ? 0.2 : 0),
        )
      return blend(base, clay, clamp((-0.3 - s) * 5, 0, 1))
    }
    r.wave = { k: 4.8, a: 0.004, b: -0.05, c: 0.2 }
    const jaw = mouthed(
      r,
      form,
      coat,
      {
        from: -0.499,
        to: -0.3,
        lip: -0.2,
        front: -0.1,
        flesh: 0xd8a58c,
        high: 0.35,
        low: 0.12,
        tongue: false,
        cheek: 0.2,
        teeth: { n: 36, size: [0.0058, 0.0135, 0.0058], lower: 1 },
      },
      { rough: 0.55, detail: 'scales' },
      {
        rows: 120,
        sides: 34,
        open: 0.62,
        rest: 0.03,
        extra(f) {
          // Eyes and nostrils sit on top, so the rest can stay under water.
          both((s) =>
            f
              .add('ball', moss, [s * 0.032, 0.039, -0.292], [0.032, 0.032, 0.04])
              .add('ball', 0x14160c, [s * 0.041, 0.045, -0.297], [0.018, 0.021, 0.023])
              .add('ball', 0xe3c14a, [s * 0.0445, 0.0455, -0.299], [0.015, 0.016, 0.017])
              .add('ball', 0x08090a, [s * 0.0495, 0.046, -0.3], [0.008, 0.015, 0.0045])
              .add('ball', 0x2a3019, [s * 0.011, 0.013, -0.485], [0.014, 0.012, 0.014]),
          )
          for (let i = 0; i < 24; i++) {
            const z = -0.2 + i * 0.027,
              tail = z > 0.13
            for (const a of tail ? [0.18] : [0.16, 0.5, 0.85])
              both((s) => {
                const [x, y] = form.point(z, a)
                f.add(
                  'cone',
                  i % 2 ? 0x2f3620 : 0x3d4628,
                  [x * s * (tail && z > 0.3 ? 0.2 : 1), y + 0.003, z],
                  [0.018, tail ? 0.03 : 0.02 - a * 0.006, 0.026],
                  [0.35, 0, -s * a * 0.8],
                )
              })
          }
        },
      },
    )
    const legs = [
      [0.086, -0.018, -0.12],
      [-0.086, -0.018, -0.12],
      [0.082, -0.018, 0.09],
      [-0.082, -0.018, 0.09],
    ].map(([x, y, z], i) => {
      const s = Math.sign(x),
        hold = r.joint(r.hold([x, y, z]), [0, 0, 0]),
        leg = limb(r, hold, [0, 0, 0], 0.06, 0.052, 0.021, 0x3f4a2a, (f, q) => {
          for (const t of [-0.5, 0, 0.5])
            f.shape(
              tube(
                [
                  [0, q, 0],
                  [Math.sin(t) * 0.035, q - 0.004, -0.03],
                ],
                0.008,
                0.003,
                0x39421f,
                5,
                3,
              ),
            )
        })
      return { ...leg, s, back: i > 1, i }
    })
    let k = 0
    return (p) => {
      swim(r, p, 6, p.rest ? 0.05 : 0.22, 0.6)
      const go = Math.min(1, p.speed * 2.2)
      k += p.dt * (p.land ? 3 + p.speed * 9 : 2)
      r.tilt.position.y = 0
      for (const { hip, knee, s, back, i } of legs) {
        const f = Math.sin(k + (i === 1 || i === 2 ? Math.PI : 0))
        if (p.land) {
          // High walk: the belly clears the ground while it moves and rests on it when it stops.
          hip.rotation.set(f * 0.6 * go, 0, s * (0.95 - 0.25 * go))
          knee.rotation.set(0, 0, -s * (0.9 - 0.25 * go))
        } else {
          // Folded along the body while swimming.
          hip.rotation.x +=
            ((back ? -1.35 : -1.2) + Math.sin(p.t * 1.5 + i) * 0.08 - hip.rotation.x) * ease(p.dt, 5)
          hip.rotation.z = s * 0.45
          knee.rotation.set(0.2, 0, 0)
        }
      }
      jaw(p)
    }
  },
  pelican(r) {
    const body = r.joint(r.tilt, [0, 0, 0]),
      white = 0xfbf7ef,
      black = 0x22252c,
      bill = 0xf2a83c
    const f = new Forge()
    f.shape(
      loft(
        [
          [-0.16, 0.03, 0.03, 0.03, 0.06],
          [-0.11, 0.065, 0.062, 0.07, 0.035],
          [0, 0.1, 0.085, 0.105, 0.005],
          [0.13, 0.108, 0.082, 0.1],
          [0.26, 0.07, 0.052, 0.058, 0.008],
          [0.36, 0.032, 0.018, 0.018, 0.014],
        ],
        (s, u) => blend(white, 0xf6d9b0, s < -0.2 && u < 0.5 ? 0.5 : 0),
        36,
        22,
      ),
    )
    f.shape(
      fin(
        [
          [-0.085, 0.06, 0.14, 0.003],
          [-0.04, 0.01, 0.15, 0.011],
          [0, -0.02, 0.15, 0.015],
          [0.04, 0.01, 0.15, 0.011],
          [0.085, 0.06, 0.14, 0.003],
        ],
        white,
      ),
      [0, 0.012, 0.32],
      [1, 1, 1],
      [0, 0, Math.PI / 2],
    )
    r.mesh(body, f.build(), r.material({ rough: 0.65 }))
    // The neck folds back in flight and rises on the water.
    const neck = r.joint(body, [0, 0.055, -0.12]),
      n = new Forge()
    n.shape(
      tube(
        [
          [0, -0.02, 0.02],
          [0, 0.05, -0.045],
          [0, 0.115, -0.015],
          [0, 0.17, -0.03],
        ],
        0.048,
        0.034,
        white,
        12,
        18,
      ),
    )
    r.mesh(neck, n.build(), r.material({ rough: 0.65 }))
    const head = r.joint(neck, [0, 0.175, -0.035]),
      h = new Forge()
    h.add('ball', white, [0, 0.008, -0.008], [0.085, 0.082, 0.115])
      .add('ball', 0xf3c98f, [0, 0.006, -0.05], [0.07, 0.05, 0.06])
      .shape(
        fin(
          [
            [0, -0.01, 0.03, 0.012],
            [0.05, 0.03, 0.05, 0.003],
          ],
          0xf1dfb8,
          5,
          6,
        ),
        [0, 0.03, 0.02],
        [1, 1, 1],
        [0.9, 0, 0],
      )
      .eyes(0.036, 0.02, -0.038, 0.0088, 0xd8392c)
      .shape(
        loft(
          [
            [-0.345, 0.004, 0.004, 0.01, -0.016],
            [-0.335, 0.012, 0.007, 0.006, -0.006],
            [-0.2, 0.016, 0.009, 0.005, -0.002],
            [-0.05, 0.022, 0.018, 0.008, 0],
          ],
          (s, u) => (u < 0.06 ? 0xe2452c : blend(bill, 0xd8c6a0, s > 0.5 ? 0.5 : 0)),
          20,
          14,
        ),
      )
    r.mesh(head, h.build(), r.material({ rough: 0.45 }))
    const jaw = r.joint(head, [0, -0.008, -0.045]),
      j = new Forge()
    both((s) =>
      j.shape(
        tube(
          [
            [s * 0.02, 0, 0],
            [s * 0.016, -0.001, -0.15],
            [0, 0, -0.285],
          ],
          0.005,
          0.0035,
          0xe59a33,
          6,
          10,
        ),
      ),
    )
    r.mesh(jaw, j.build(), r.material({ rough: 0.4 }))
    const pouch = r.joint(jaw, [0, 0, -0.01])
    r.mesh(
      pouch,
      new Forge()
        .shape(
          loft(
            [
              [-0.265, 0.001, 0.001, 0.003],
              [-0.2, 0.014, 0.001, 0.024],
              [-0.1, 0.021, 0.001, 0.045],
              [-0.02, 0.021, 0.001, 0.04],
              [0.02, 0.01, 0.001, 0.014],
            ],
            (s) => blend(0xffc65c, 0xe88b2e, -s),
            18,
            14,
          ),
        )
        .build(),
      r.material({ rough: 0.35, side: T.DoubleSide }),
    )
    const wing = [1, -1].map((s) => {
      const a = r.joint(body, [s * 0.07, 0.05, -0.03]),
        b = r.joint(a, [s * 0.4, 0, 0]),
        blade = (rows: number[][], paint: (c: number, u: number) => number) =>
          new Forge()
            .shape(fin(rows, paint, 14, 12), [0, 0, 0], [1, 1, 1], [0, 0, (-s * Math.PI) / 2])
            .build(),
        m = r.material({ side: T.DoubleSide, rough: 0.7 })
      r.mesh(
        a,
        blade(
          [
            [0, -0.08, 0.13, 0.03],
            [0.2, -0.1, 0.13, 0.024],
            [0.42, -0.095, 0.12, 0.016],
          ],
          (c) => (c < -0.35 ? black : white),
        ),
        m,
      )
      r.mesh(
        b,
        blade(
          [
            [-0.02, -0.095, 0.12, 0.016],
            [0.2, -0.07, 0.12, 0.012],
            [0.42, 0, 0.12, 0.007],
            [0.55, 0.07, 0.12, 0.002],
          ],
          (c, u) => (c < -0.1 || u > 0.55 ? black : white),
        ),
        m,
      )
      return { a, b, s }
    })
    const feet = [1, -1].map((s) => {
      const q = r.joint(body, [s * 0.045, -0.075, 0.09])
      r.mesh(
        q,
        new Forge()
          .add('pole', 0xe8973a, [0, -0.03, 0], [0.014, 0.07, 0.014])
          .shape(
            fin(
              [
                [0, -0.012, 0.012, 0.01],
                [0.045, -0.035, 0.035, 0.008],
                [0.075, -0.04, 0.04, 0.004],
              ],
              0xf0a040,
            ),
            [0, -0.064, 0.015],
            [1, 1, 1],
            [-Math.PI / 2, 0, Math.PI / 2],
          )
          .build(),
        r.material(),
      )
      return q
    })
    let k = Math.random() * 6,
      fold = 0,
      glide = 0
    return (p: Pose) => {
      const down = p.land || !p.air,
        dive = p.dash || (p.climb < -0.7 && p.air)
      fold += ((down ? 1 : dive ? 0.72 : 0) - fold) * ease(p.dt, 7)
      // A few slow beats, then a long glide.
      glide +=
        ((Math.sin(p.t * 0.55 + k * 0.01) > 0.1 && !p.run && p.climb < 0.2 ? 1 : 0) - glide) * ease(p.dt, 2)
      k += p.dt * (p.run ? 8.5 : 5.2)
      const beat = (p.run ? 0.95 : 0.6) * (1 - glide * 0.9) * (1 - fold)
      for (const { a, b, s } of wing) {
        a.rotation.set(0, -s * fold * 1.4, s * (Math.sin(k) * beat * 0.7 + 0.12 * (1 - fold)))
        b.rotation.set(0, -s * fold * 0.55, s * (Math.sin(k - 0.9) * beat * 0.6 - 0.14 * (1 - fold)))
        a.scale.setScalar(1 - fold * 0.2)
        b.scale.setScalar(1 - fold * 0.5)
      }
      const upright = down ? 1 : 0
      neck.rotation.x += ((dive ? -1.25 : upright ? 0.05 : -0.15) - neck.rotation.x) * ease(p.dt, 7)
      neck.scale.y += ((upright ? 1 : dive ? 0.95 : 0.55) - neck.scale.y) * ease(p.dt, 7)
      head.rotation.x = (dive ? 1.1 : upright ? -0.22 : 0.05) + Math.sin(p.t * 0.8) * 0.05
      head.rotation.y = down ? Math.sin(p.t * 0.6) * 0.4 : -p.turn * 0.3
      jaw.rotation.x = -p.bite * 0.55
      pouch.scale.set(1 + p.bite * 1.1, 1 + p.bite * 1.9, 1)
      body.position.y = down
        ? (p.land ? 0.01 : 0.02) + Math.abs(Math.sin(p.t * 5)) * 0.01 * Math.min(1, p.speed)
        : -Math.cos(k) * 0.03 * beat
      feet.forEach(
        (q, i) =>
          (q.rotation.x = p.land ? Math.sin(p.t * 7 + i * Math.PI) * 0.6 * Math.min(1, p.speed) : 1.4),
      )
    }
  },
}
