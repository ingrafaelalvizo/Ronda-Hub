// The night shift as models: the Gloam, the Skinwalker without its skin, and the Lampmoth.
import * as T from 'three'
import type { Clay, Finish } from './clay'
import { joint, part, type Monster } from './models'
import { loft, sweep } from './sculpt'

type P3 = [number, number, number]
export function beast(m: Monster) {
  const { body, kind } = m
  if (kind === 'shade') {
    const ink: Finish = { rough: 0.95 },
      skin = 0x0b0c12
    body.position.y = 1.32
    part(m, body, 'shade/body', (c) => {
      loft(
        c,
        [
          { y: -0.12, w: 0.11, d: 0.09 },
          { y: 0.1, w: 0.1, d: 0.085 },
          { y: 0.42, w: 0.19, d: 0.13 },
          { y: 0.62, w: 0.235, d: 0.12 },
          { y: 0.74, w: 0.1, d: 0.08 },
        ],
        {
          color: skin,
          ...ink,
          round: [0.7, 0.4],
          bump: (a, y) => Math.sin(y * 62) * 0.006 * Math.max(0, Math.cos(a)),
        },
      )
      sweep(
        c,
        [
          [0, 0.68, 0.02],
          [0, 0.8, -0.03],
          [0, 0.92, -0.08],
        ],
        [0.05, 0.036, 0.04],
        skin,
        ink,
      )
      // Rags of darkness that hang from the shoulders and hips.
      for (let i = 0; i < 22; i++) {
        const a = i * 0.571,
          up = i % 2 ? 0.62 : 0.05,
          r = i % 2 ? 0.2 : 0.11
        sweep(
          c,
          [
            [Math.sin(a) * r, up, Math.cos(a) * r * 0.6],
            [Math.sin(a) * (r + 0.05), up - 0.3, Math.cos(a) * (r * 0.6 + 0.06)],
            [Math.sin(a) * (r + 0.02), up - 0.72 - (i % 5) * 0.09, Math.cos(a) * (r * 0.6 + 0.1)],
          ],
          [0.05, 0.042, 0.002],
          i % 3 ? skin : 0x14151e,
          { ...ink, flat: 0.25, seg: 5 },
        )
      }
    })
    m.head = joint(body, 0, 0.95, -0.09)
    part(m, m.head, 'shade/head', (c) => {
      loft(
        c,
        [
          { y: -0.14, w: 0.04, d: 0.05, z: -0.05 },
          { y: -0.06, w: 0.075, d: 0.09, z: -0.03 },
          { y: 0.06, w: 0.1, d: 0.12 },
          { y: 0.18, w: 0.09, d: 0.12, z: 0.03 },
          { y: 0.27, w: 0.03, d: 0.05, z: 0.06 },
        ],
        {
          color: skin,
          ...ink,
          round: [1, 1],
          bump: (a, y) =>
            Math.abs(y - 0.05) < 0.04 ? -0.02 * Math.max(0, Math.cos(a - 0.42), Math.cos(a + 0.42)) ** 14 : 0,
        },
      )
      for (const s of [-1, 1])
        sweep(
          c,
          [
            [s * 0.05, 0.22, 0.03],
            [s * 0.1, 0.36, 0.06],
            [s * 0.07, 0.5, 0.02],
          ],
          [0.024, 0.014, 0.001],
          skin,
          ink,
        )
    })
    const eyes = joint(m.head, 0, 0.045, -0.108)
    part(m, eyes, 'shade/eyes', (c) => {
      for (const s of [-1, 1]) c.ball(0xf4f6ff, s * 0.042, 0, 0, 0.022, 0.028, 0.012, { glow: 3.4 })
    })
    m.bits.push(eyes)
    const jaw = joint(m.head, 0, -0.05, -0.06)
    part(m, jaw, 'shade/jaw', (c) => {
      loft(
        c,
        [
          { y: -0.12, w: 0.022, d: 0.018, z: -0.03 },
          { y: -0.04, w: 0.056, d: 0.032, z: -0.028 },
          { y: 0.02, w: 0.06, d: 0.03, z: -0.01 },
        ],
        { color: skin, ...ink, round: [1, 0.5] },
      )
      for (let i = 0; i < 9; i++)
        c.cone(0xd8dce8, (i - 4) * 0.0115, -0.005 - Math.abs(i - 4) * 0.002, -0.05, 0.009, 0.036, 0.009, {
          rough: 0.3,
        })
    })
    m.bits.push(jaw)
    for (const s of [-1, 1]) {
      const arm = joint(body, s * 0.23, 0.6, 0)
      part(m, arm, 'shade/arm' + s, (c) => {
        sweep(
          c,
          [
            [0, 0, 0],
            [s * 0.07, -0.3, 0.03],
            [s * 0.06, -0.62, -0.02],
          ],
          [0.05, 0.036, 0.032],
          skin,
          ink,
        )
      })
      const low = joint(arm, s * 0.06, -0.62, -0.02)
      part(m, low, 'shade/low' + s, (c) => {
        sweep(
          c,
          [
            [0, 0, 0],
            [0.0, -0.34, -0.06],
            [0, -0.64, -0.1],
          ],
          [0.033, 0.026, 0.022],
          skin,
          ink,
        )
        for (let i = 0; i < 4; i++)
          sweep(
            c,
            [
              [0, -0.62, -0.1],
              [(i - 1.5) * 0.04, -0.8, -0.14],
              [(i - 1.5) * 0.055, -1.02 + Math.abs(i - 1.5) * 0.03, -0.1],
            ],
            [0.016, 0.011, 0.001],
            0x1b1c26,
            { rough: 0.4, seg: 5 },
          )
      })
      const leg = joint(body, s * 0.09, -0.06, 0)
      part(m, leg, 'shade/leg' + s, (c) => {
        sweep(
          c,
          [
            [0, 0, 0],
            [s * 0.02, -0.42, -0.07],
            [s * 0.02, -0.68, 0.05],
          ],
          [0.07, 0.045, 0.036],
          skin,
          ink,
        )
        sweep(
          c,
          [
            [s * 0.02, -0.68, 0.05],
            [s * 0.02, -1.0, 0.13],
            [s * 0.02, -1.2, 0.02],
            [s * 0.02, -1.25, -0.14],
          ],
          [0.036, 0.026, 0.032, 0.01],
          skin,
          ink,
        )
      })
      m.limbs.push(arm, leg)
      m.lows.push(low)
    }
  } else if (kind === 'skinner') {
    const raw: Finish = { rough: 0.32 },
      pale = 0x94786c,
      flesh = 0x8c3a3c,
      paint = (a: number, y: number) =>
        Math.sin(a * 6 + y * 17) + Math.sin(a * 3 - y * 31) > 0.95 ? flesh : pale
    body.position.y = 0.62
    part(m, body, 'skin/body', (c) => {
      // Ribs and spine, chest toward the front.
      loft(
        c,
        [
          { y: -0.42, w: 0.12, d: 0.1 },
          { y: -0.2, w: 0.09, d: 0.075 },
          { y: 0.05, w: 0.15, d: 0.13 },
          { y: 0.3, w: 0.185, d: 0.15 },
          { y: 0.46, w: 0.09, d: 0.08 },
        ],
        {
          color: paint,
          ...raw,
          seg: 34,
          sub: 9,
          round: [0.8, 0.8],
          bump: (a, y) => (y > -0.1 ? Math.sin(y * 68) * 0.013 * Math.abs(Math.sin(a)) : 0),
        },
        [0, 0, 0],
        [-Math.PI / 2, 0, 0],
      )
      for (let i = 0; i < 11; i++)
        c.cone(0xd9c7b4, 0, 0.13 + Math.sin(i * 0.34) * 0.035, 0.38 - i * 0.078, 0.035, 0.1, 0.05, {
          rot: [0.5, 0, 0],
          rough: 0.5,
        })
      // Rags of the stolen skin.
      for (let i = 0; i < 7; i++)
        sweep(
          c,
          [
            [(i - 3) * 0.045, -0.06, 0.32 - i * 0.09],
            [(i - 3) * 0.07, -0.22, 0.34 - i * 0.09],
            [(i - 3) * 0.06, -0.36 - (i % 3) * 0.06, 0.33 - i * 0.09],
          ],
          [0.04, 0.034, 0.003],
          i % 2 ? 0xc48f78 : 0x9b5f52,
          { ...raw, flat: 0.2, seg: 5 },
        )
    })
    m.head = joint(body, 0, 0.06, -0.52)
    part(m, m.head, 'skin/head', (c) => {
      loft(
        c,
        [
          { y: -0.12, w: 0.05, d: 0.05 },
          { y: 0, w: 0.105, d: 0.1 },
          { y: 0.12, w: 0.098, d: 0.095 },
          { y: 0.24, w: 0.055, d: 0.06, z: 0.012 },
        ],
        {
          color: paint,
          ...raw,
          seg: 26,
          sub: 6,
          round: [0.9, 0.9],
          bump: (a, y) =>
            -0.03 *
            Math.exp(-(((y - 0.1) / 0.03) ** 2)) *
            (Math.exp(-(((a - 0.45) / 0.26) ** 2)) + Math.exp(-(((a - 5.83) / 0.26) ** 2))),
        },
        [0, 0.02, 0.06],
        [-1.15, 0, 0],
      )
      for (const s of [-1, 1]) c.ball(0xffe9c8, s * 0.044, 0.105, -0.062, 0.02, 0.02, 0.016, { glow: 2.2 })
      for (let i = 0; i < 12; i++)
        sweep(
          c,
          [
            [(i - 5.5) * 0.013, 0.12, 0.03],
            [(i - 5.5) * 0.024, 0.06, 0.2],
            [(i - 5.5) * 0.03, -0.12 - (i % 4) * 0.03, 0.24],
          ],
          [0.007, 0.006, 0.001],
          0x1b1412,
          { rough: 0.8, seg: 4 },
        )
    })
    const jaw = joint(m.head, 0, -0.02, 0)
    part(m, jaw, 'skin/jaw', (c) => {
      loft(
        c,
        [
          { y: -0.05, w: 0.07, d: 0.024 },
          { y: 0.08, w: 0.06, d: 0.022 },
          { y: 0.17, w: 0.03, d: 0.014 },
        ],
        { color: pale, ...raw, round: [0.8, 0.9] },
        [0, -0.03, -0.0],
        [-Math.PI / 2, 0, 0],
      )
      c.ball(0x4a1218, 0, -0.005, -0.06, 0.1, 0.03, 0.18, raw)
      for (let i = 0; i < 11; i++)
        c.cone(
          0xefe3cb,
          Math.sin((i - 5) * 0.27) * 0.058,
          0.012,
          -0.05 - Math.cos((i - 5) * 0.27) * 0.1,
          0.012,
          0.045,
          0.012,
          { rough: 0.35 },
        )
    })
    m.bits.push(jaw)
    for (let i = 0; i < 4; i++) {
      const s = i % 2 ? 1 : -1,
        front = i < 2,
        up = joint(body, s * (front ? 0.15 : 0.1), 0.02, front ? -0.32 : 0.36)
      part(m, up, 'skin/up' + s + front, (c) =>
        sweep(
          c,
          [
            [0, 0, 0],
            [s * 0.26, 0.2, front ? -0.06 : 0.05],
            [s * 0.42, 0.24, front ? -0.1 : 0.1],
          ],
          [0.055, 0.042, 0.036],
          (t) => (t > 0.4 && t < 0.62 ? flesh : pale),
          raw,
        ),
      )
      const low = joint(up, s * 0.42, 0.24, front ? -0.1 : 0.1)
      part(m, low, 'skin/low' + s + front, (c) => {
        sweep(
          c,
          [
            [0, 0, 0],
            [s * 0.1, -0.42, front ? -0.06 : 0.04],
            [s * 0.07, -0.84, front ? -0.16 : 0.02],
          ],
          [0.037, 0.028, 0.022],
          pale,
          raw,
        )
        for (let k = 0; k < 4; k++)
          sweep(
            c,
            [
              [s * 0.07, -0.82, front ? -0.16 : 0.02],
              [s * 0.07 + (k - 1.5) * 0.045, -0.85, (front ? -0.27 : -0.1) - 0.01],
              [s * 0.07 + (k - 1.5) * 0.06, -0.89, front ? -0.38 : -0.22],
            ],
            [0.016, 0.012, 0.002],
            (t) => (t > 0.6 ? 0x2a1a18 : pale),
            { ...raw, seg: 5 },
          )
      })
      m.limbs.push(up)
      m.lows.push(low)
    }
  } else {
    const fuzz: Finish = { rough: 1 }
    part(m, body, 'moth/body', (c) => {
      loft(
        c,
        [
          { y: -0.8, w: 0.05, d: 0.05 },
          { y: -0.45, w: 0.17, d: 0.16 },
          { y: -0.1, w: 0.2, d: 0.18 },
          { y: 0.15, w: 0.24, d: 0.22 },
          { y: 0.4, w: 0.13, d: 0.13 },
        ],
        {
          color: (_a, y) => (y < -0.05 && Math.floor(-y * 9) % 2 ? 0x8a6d4a : 0x5a4a3c),
          ...fuzz,
          sub: 6,
          round: [1, 0.9],
          bump: (a, y) => Math.sin(a * 11 + y * 40) * 0.012,
        },
        [0, 0, 0],
        [-Math.PI / 2, 0, 0],
      )
      for (let i = 0; i < 26; i++) {
        const a = i * 2.4
        sweep(
          c,
          [
            [Math.cos(a) * 0.16, Math.sin(a) * 0.16, -0.24 + (i % 5) * 0.04],
            [Math.cos(a) * 0.29, Math.sin(a) * 0.27, -0.2 + (i % 5) * 0.05],
          ],
          [0.035, 0.002],
          i % 2 ? 0xd9c7a4 : 0xb59a72,
          { ...fuzz, seg: 5, sub: 2 },
        )
      }
      for (let i = 0; i < 4; i++)
        c.ball(0xffd27a, 0, -0.13, 0.2 + i * 0.16, 0.12 - i * 0.02, 0.05, 0.08, { glow: 2.4 })
      for (let i = 0; i < 6; i++) {
        const s = i % 2 ? 1 : -1,
          z = -0.2 + Math.floor(i / 2) * 0.15
        sweep(
          c,
          [
            [s * 0.12, -0.12, z],
            [s * 0.34, -0.2, z - 0.08],
            [s * 0.3, -0.62, z + 0.05],
            [s * 0.24, -0.8, z - 0.05],
          ],
          [0.026, 0.02, 0.014, 0.003],
          0x2f251f,
          { rough: 0.6, seg: 5 },
        )
      }
    })
    m.head = joint(body, 0, 0.03, -0.42)
    part(m, m.head, 'moth/head', (c) => {
      c.ball(0x6a5743, 0, 0, -0.04, 0.24, 0.22, 0.22, fuzz)
      for (const s of [-1, 1]) {
        c.ball(0xffb04a, s * 0.09, 0.02, -0.1, 0.13, 0.15, 0.12, { glow: 1.5, rough: 0.1 })
        sweep(
          c,
          [
            [s * 0.05, 0.09, -0.06],
            [s * 0.2, 0.3, -0.16],
            [s * 0.42, 0.4, -0.12],
          ],
          [0.012, 0.01, 0.003],
          0x2f251f,
          fuzz,
        )
        for (let i = 0; i < 9; i++)
          sweep(
            c,
            [
              [s * (0.1 + i * 0.034), 0.17 + i * 0.024, -0.12],
              [s * (0.13 + i * 0.036), 0.08 + i * 0.018, -0.24],
            ],
            [0.007, 0.001],
            0xb59a72,
            { ...fuzz, seg: 4, sub: 1 },
          )
        sweep(
          c,
          [
            [s * 0.03, -0.09, -0.12],
            [s * 0.05, -0.19, -0.2],
            [s * 0.012, -0.26, -0.24],
          ],
          [0.02, 0.014, 0.001],
          0x1c1512,
          { rough: 0.3 },
        )
      }
    })
    for (const s of [-1, 1])
      for (const [k, l, w] of [
        [0, 2.1, 1.05],
        [1, 1.35, 0.9],
      ]) {
        const wing = joint(body, s * 0.14, 0.12, k ? 0.12 : -0.12)
        wing.rotation.order = 'YZX'
        part(m, wing, `moth/wing${s}${k}`, (c) => membrane(c, s, l, w, k))
        m.limbs.push(wing)
      }
  }
}
// Wing with veins, a ragged edge and an eye spot.
function membrane(c: Clay, s: number, l: number, w: number, hind: number) {
  const g = new T.BufferGeometry(),
    P: number[] = [],
    C: number[] = [],
    N: number[] = [],
    S: number[] = [],
    I: number[] = [],
    U = 16,
    V = 10,
    col = new T.Color()
  for (const face of [1, -1]) {
    const base = P.length / 3
    for (let i = 0; i <= U; i++)
      for (let j = 0; j <= V; j++) {
        const u = i / U,
          v = j / V,
          lead = Math.sin(u * 2.2) * 0.34 * (hind ? -0.3 : 1),
          span =
            w *
            Math.sin(Math.min(1, u * 1.25 + 0.12) * Math.PI * 0.62) *
            (1 - u * 0.36) *
            (1 + Math.sin(u * 19) * 0.035),
          x = s * u * l * (hind ? 0.94 : 1),
          z = -lead + v * span + (hind ? u * 0.55 : -u * 0.1)
        P.push(x, Math.sin(v * 3.1) * 0.05 + u * 0.05 + face * 0.004, z)
        N.push(0, face, 0)
        const spot = Math.hypot((u - 0.62) * l, (v - 0.5) * span),
          vein = Math.abs(Math.sin(v * 15 + u * 2)) < 0.14 ? 0.72 : 1
        col
          .setHex(
            spot < 0.1
              ? 0x120d0a
              : spot < 0.17
                ? 0xffb04a
                : spot < 0.21
                  ? 0x2a1f18
                  : v > 0.86
                    ? 0x3a2e26
                    : u > 0.75
                      ? 0x7a644a
                      : 0xa58c68,
          )
          .multiplyScalar(vein)
        C.push(col.r, col.g, col.b)
        S.push(0.95, 0, spot >= 0.1 && spot < 0.17 ? 0.9 : 0)
      }
    for (let i = 0; i < U; i++)
      for (let j = 0; j < V; j++) {
        const a = base + i * (V + 1) + j,
          b = a + V + 1
        if (face * s > 0) I.push(a, a + 1, b, b, a + 1, b + 1)
        else I.push(a, b, a + 1, b, b + 1, a + 1)
      }
  }
  g.setAttribute('position', new T.Float32BufferAttribute(P, 3))
  g.setAttribute('normal', new T.Float32BufferAttribute(N, 3))
  g.setAttribute('color', new T.Float32BufferAttribute(C, 3))
  g.setAttribute('surf', new T.Float32BufferAttribute(S, 3))
  g.setIndex(I)
  c.mesh(g, 0xffffff, 0, 0, 0, 1, 1, 1)
  sweep(
    c,
    [
      [0, 0.02, 0],
      ...[0.35, 0.7, 1].map((u): P3 => [
        s * u * l * (hind ? 0.94 : 1),
        0.02 + u * 0.05,
        -Math.sin(u * 2.2) * 0.34 * (hind ? -0.3 : 1) + (hind ? u * 0.55 : -u * 0.1),
      ]),
    ],
    [0.03, 0.022, 0.014, 0.003],
    0x3a2e26,
    { rough: 0.9, seg: 6 },
  )
}

// Indices of the server's extra states.
export const lurk = 12,
  rush = 14,
  pose = 15,
  roar = 16,
  climb = 17,
  swoop = 19
type Beat = {
  s: number
  run: number
  ph: number
  wound: number
  hit: number
  k: number
  bold: number
  high: boolean
}
export function stir(m: Monster, o: Beat, t: number) {
  const { s, run, ph, wound, hit, k } = o
  if (m.kind === 'shade') {
    const [eyes, jaw] = m.bits,
      scream = s === 3 ? 1 : s === rush ? 0.7 : 0
    m.limbs.forEach((l, i) => {
      const arm = i % 2 === 0,
        side = i < 2 ? -1 : 1,
        f = Math.sin(ph * 1.5 + (Math.floor(i / 2) + (arm ? 1 : 0)) * Math.PI)
      l.rotation.x +=
        ((arm ? (scream ? 1.5 + scream * 0.5 : 0.05) + f * 0.25 * run - hit : f * 0.85 * run) -
          l.rotation.x) *
        k
      l.rotation.z += ((arm ? side * (0.04 + scream * 0.55) : 0) - l.rotation.z) * k
    })
    m.lows.forEach((l) => (l.rotation.x += ((scream ? 0.7 : 0.12) - l.rotation.x) * k))
    jaw.position.y += (-0.05 - scream * 0.13 - jaw.position.y) * k
    // The eyes brighten during eye contact and open wide during the silent lunge.
    eyes.scale.setScalar(
      Math.max(
        0.001,
        (0.35 + o.bold * 0.7 + scream * 0.8) * (Math.sin(t * 0.8 + ph * 0.01) > -0.94 ? 1 : 0.02),
      ),
    )
    m.body.rotation.x = -0.1 - run * 0.3 + (scream ? Math.sin(t * 50) * 0.02 : 0)
    m.head.rotation.z = scream ? Math.sin(t * 37) * 0.16 : Math.sin(t * 0.37) * 0.42
    m.head.rotation.x = scream * -0.25
    m.body.position.y = 1.32 + Math.sin(t * 1.1) * 0.02 - (s === lurk && run < 0.1 ? o.bold * 0.12 : 0)
    return
  }
  if (m.kind === 'skinner') {
    // Upside down while it hugs the ceiling.
    const flip = o.high ? Math.PI : 0,
      size = m.root.children[0]
    size.rotation.z += (flip - size.rotation.z) * Math.min(1, k * 0.7)
    size.position.y += ((o.high ? 0.32 : 0) - size.position.y) * Math.min(1, k * 0.7)
    m.limbs.forEach((l, i) => {
      const side = i % 2 ? 1 : -1,
        f = Math.sin(ph * 1.9 + (i === 0 || i === 3 ? 0 : Math.PI)),
        up = Math.max(0, Math.cos(ph * 1.9 + (i === 0 || i === 3 ? 0 : Math.PI)))
      l.rotation.y += (side * f * 0.55 * Math.min(1, run + 0.05) - l.rotation.y) * k * 1.4
      l.rotation.z +=
        (side * (up * 0.4 * run + (i < 2 ? wound * 1.1 - hit * 0.5 : 0)) - l.rotation.z) * k * 1.4
      m.lows[i].rotation.z +=
        (side * (-up * 0.35 * run + (s === roar ? 0.2 : 0)) - m.lows[i].rotation.z) * k * 1.4
    })
    m.body.rotation.x += ((s === roar ? 0.55 : wound * 0.35 - hit * 0.3) - m.body.rotation.x) * k
    m.body.position.y = 0.62 + Math.sin(ph * 3.8) * 0.03 * run + Math.sin(t * 2.2) * 0.012
    m.head.rotation.z =
      s === roar ? Math.sin(t * 41) * 0.22 : Math.sin(t * 0.9 + Math.floor(t * 0.7) * 2) * 0.7
    m.head.rotation.x = -0.1 + (s === roar ? 0.35 : 0) - wound * 0.4
    m.bits[0].rotation.x = 0.12 + (s === roar ? 0.85 : wound * 0.7) + Math.abs(Math.sin(t * 3)) * 0.12
    return
  }
  // Lampmoth: wings beat fast in a climb and fold in a dive.
  const dive = s === swoop,
    beat = Math.sin(t * (dive ? 26 : 13) + ph)
  m.limbs.forEach((l, i) => {
    const side = i < 2 ? -1 : 1,
      hind = i % 2
    l.rotation.z =
      side * (dive ? 0.5 + beat * 0.12 : 0.12 + (hind ? Math.sin(t * 13 + ph - 0.7) : beat) * 0.75)
    l.rotation.y = side * (dive ? -0.75 : hind * -0.1)
  })
  m.body.position.y = 0.4 - beat * 0.1
  m.body.rotation.x += ((dive ? -0.6 : wound ? 0.5 : 0.12) - m.body.rotation.x) * k
  m.head.rotation.z = Math.sin(t * 2.1) * 0.2
}
