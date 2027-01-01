// Creatures with hands and faces: Blinker, Listener, Skitter and Mimic, plus the night shift of Gloam,
// Skinwalker and Lampmoth.
import * as T from 'three'
import type { Clay, Finish } from './clay'
import { joint, part, type Monster } from './models'
import {
  auricle,
  depth,
  blend,
  foot,
  glint,
  hand,
  jawbone,
  knob,
  loft,
  mottle,
  on,
  ribs,
  sinew,
  sweep,
  teeth,
  visage,
} from './sculpt'

type P3 = [number, number, number]
// ---- The starved ---- Pale bodies with too many joints, and hands and faces where none belong.
const pallor = 0x5e5a50,
  bruise = 0x2c2127,
  nail = 0x4a3a36
type Hand = Parameters<typeof hand>[2]
const grip = (c: Clay, at: P3, rot: P3, size: number, s: number, o: Hand) =>
  c.at(...at, ...rot, () => hand(c, s, o), size)
function stalker(m: Monster) {
  const { body } = m,
    skin = mottle(pallor, bruise, 0x35323f, 4, 2),
    wet: Finish = { rough: 0.36 }
  body.position.y = 1.12
  const rings = [
    { y: -0.11, w: 0.1, d: 0.065 },
    { y: -0.01, w: 0.128, d: 0.084 },
    { y: 0.11, w: 0.066, d: 0.05, z: 0.03 },
    { y: 0.23, w: 0.108, d: 0.082, z: 0.005 },
    { y: 0.38, w: 0.148, d: 0.106 },
    { y: 0.5, w: 0.132, d: 0.074, z: 0.02 },
    { y: 0.57, w: 0.045, d: 0.045, z: 0.012 },
  ]
  part(m, body, 'stalk/body', (c) => {
    loft(c, rings, { color: skin, ...wet, seg: 26, sub: 5, round: [0.8, 0.5] })
    ribs(c, rings, { n: 8, from: 0.2, to: 0.48, r: 0.0125, color: blend(pallor, 0x8f8771, 0.3), sag: 0.075 })
    for (const s of [-1, 1]) {
      // Hip blades and collar bones push at the skin.
      sweep(
        c,
        [
          [s * 0.03, -0.08, -0.058],
          [s * 0.082, -0.02, -0.058],
          [s * 0.113, 0.03, -0.004],
        ],
        [0.006, 0.016, 0.01],
        pallor,
        { ...wet, seg: 6, sub: 3 },
      )
      sweep(
        c,
        [
          [0, 0.515, -0.05],
          [s * 0.09, 0.535 + (s > 0 ? 0.02 : 0), -0.058],
          [s * 0.17, 0.52 + (s > 0 ? 0.035 : 0), 0],
        ],
        [0.008, 0.013, 0.022],
        pallor,
        { ...wet, seg: 6, sub: 3 },
      )
      // Cords of the neck.
      sweep(
        c,
        [
          [s * 0.035, 0.53, -0.045],
          [s * 0.03, 0.66, -0.085],
          [s * 0.022, 0.78, -0.1],
        ],
        [0.008, 0.01, 0.008],
        blend(pallor, 0x8f8771, 0.3),
        { ...wet, seg: 5, sub: 3 },
      )
    }
    sweep(
      c,
      [
        [0, 0.5, 0.015],
        [0.008, 0.62, -0.03],
        [-0.006, 0.72, -0.075],
        [0, 0.8, -0.09],
      ],
      [0.05, 0.034, 0.031, 0.036],
      (t) => skin(t * 9, t),
      { ...wet, seg: 9, sub: 4 },
    )
    for (let i = 0; i < 12; i++) {
      const y = i < 8 ? 0.0 + i * 0.07 : 0.57 + (i - 8) * 0.062,
        z = i < 8 ? on(rings, Math.PI, y)[2] : 0.045 - (i - 8) * 0.032
      knob(c, [Math.sin(i * 1.7) * 0.005, y, z - 0.004], 0.0155, blend(pallor, 0x8f8771, 0.35), {
        ...wet,
        seg: 6,
        long: [0, 0.005, 0.004],
      })
    }
  })
  m.head = joint(body, 0, 0.78, -0.09)
  part(m, m.head, 'stalk/head', (c) =>
    c.at(
      0,
      -0.05,
      -0.01,
      0,
      0,
      0,
      () => {
        visage(c, {
          skin: pallor,
          tall: 1.32,
          eyes: 'pin',
          gape: 1.15,
          skew: 1,
          teeth: 15,
          seg: 50,
          nose: 0.55,
        })
        sinew(c, pallor, 3, 0.07)
      },
      1.12,
    ),
  )
  const jaw = joint(m.head, 0, 0.03, 0)
  part(m, jaw, 'stalk/jaw', (c) =>
    c.at(0, 0, 0, 0, 0, 0, () => jawbone(c, { skin: pallor, gape: 1.1, long: 1.12, n: 14 }), 1.12),
  )
  m.bits.push(jaw)
  for (const s of [-1, 1]) {
    const q = s > 0 ? 1.07 : 1,
      arm = joint(body, s * 0.168, s > 0 ? 0.535 : 0.5, 0)
    part(m, arm, 'stalk/arm' + s, (c) => {
      sweep(
        c,
        [
          [-s * 0.035, 0.0, 0],
          [s * 0.012, -0.02, 0.0],
          [s * 0.01, -0.2, 0.012],
          [0, -0.4 * q, 0],
        ],
        [0.03, 0.04, 0.031, 0.0245, 0.026],
        (t) => skin(t * 5, t * 0.6),
        { ...wet, seg: 8, sub: 4 },
      )
      knob(c, [0, -0.4 * q, 0.012], 0.021, blend(pallor, bruise, 0.2), wet)
    })
    const fore = joint(arm, 0, -0.4 * q, 0)
    part(m, fore, 'stalk/fore' + s, (c) => {
      sweep(
        c,
        [
          [0, 0, 0],
          [s * 0.008, -0.13, 0.008],
          [0, -0.38 * q, 0],
        ],
        [0.026, 0.029, 0.0205, 0.0215],
        (t) => skin(t * 7 + 2, t * 0.5),
        { ...wet, seg: 8, sub: 5 },
      )
      knob(c, [0, -0.38 * q, 0.009], 0.018, blend(pallor, bruise, 0.2), wet)
    })
    // One joint more than there should be.
    const wrist = joint(fore, 0, -0.38 * q, 0)
    part(m, wrist, 'stalk/hand' + s, (c) => {
      sweep(
        c,
        [
          [0, 0, 0],
          [0, -0.12, 0.006],
          [0, -0.25, 0],
        ],
        [0.0215, 0.0175, 0.0195],
        (t) => skin(t * 7 + 4, t * 0.5),
        { ...wet, seg: 8, sub: 4 },
      )
      grip(c, [0, -0.25, 0], [0, 0, 0], 1.12, -s, {
        color: pallor,
        tip: 0x53424a,
        long: 2.1,
        spread: 1.15,
        thin: 0.9,
        curl: 0.5,
      })
    })
    const leg = joint(body, s * 0.078, -0.05, 0)
    part(m, leg, 'stalk/leg' + s, (c) => {
      sweep(
        c,
        [
          [-s * 0.012, 0.06, 0.01],
          [s * 0.016, -0.13, -0.012],
          [0, -0.5, 0],
        ],
        [0.05, 0.058, 0.041, 0.034],
        (t) => skin(t * 6 + 1, t * 0.6),
        { ...wet, seg: 9, sub: 5 },
      )
      knob(c, [0, -0.5, -0.012], 0.029, blend(pallor, bruise, 0.2), wet)
    })
    const shin = joint(leg, 0, -0.5, 0)
    part(m, shin, 'stalk/shin' + s, (c) => {
      sweep(
        c,
        [
          [0, 0, 0],
          [0, -0.16, 0.016],
          [0, -0.5, 0],
        ],
        [0.034, 0.034, 0.022, 0.022],
        (t) => skin(t * 6 + 3, t * 0.6),
        { ...wet, seg: 8, sub: 5 },
      )
      c.at(0, -0.5, 0, 0, 0, 0, () => foot(c, pallor, 0x5c4a50, { size: 0.98 }))
    })
    m.limbs.push(arm, leg)
    m.lows.push(fore, wrist, shin)
  }
}
function listener(m: Monster) {
  const { body } = m,
    base = 0x554a46,
    skin = mottle(base, 0x271c20, 0x452329, 2.4, 1),
    bony = blend(base, 0x8f8771, 0.3),
    wet: Finish = { rough: 0.46 }
  body.position.y = 1.12
  const rings = [
      { y: -0.16, w: 0.12, d: 0.09 },
      { y: -0.02, w: 0.155, d: 0.115 },
      { y: 0.14, w: 0.1, d: 0.08, z: 0.04 },
      { y: 0.34, w: 0.185, d: 0.16 },
      { y: 0.54, w: 0.235, d: 0.19, z: 0.0 },
      { y: 0.7, w: 0.2, d: 0.12, z: 0.03 },
      { y: 0.8, w: 0.07, d: 0.07, z: 0.02 },
    ],
    at: P3 = [0, 0, 0.1],
    lean: P3 = [-0.48, 0, 0]
  part(m, body, 'list/body', (c) => {
    loft(c, rings, { color: skin, ...wet, seg: 28, sub: 5, round: [0.8, 0.5] }, at, lean)
    ribs(c, rings, { n: 8, from: 0.24, to: 0.64, r: 0.019, color: bony, sag: 0.1 }, at, lean)
    c.at(...at, ...lean, () => {
      for (let i = 0; i < 12; i++) {
        const y = -0.06 + i * 0.075,
          z = on(rings, Math.PI, Math.min(0.78, y))[2]
        knob(c, [Math.sin(i * 2.1) * 0.01, y, z + 0.012], 0.034 - Math.abs(i - 7) * 0.0015, bony, {
          ...wet,
          seg: 7,
          long: [0, 0.006, 0.016 + (i % 3) * 0.006],
        })
      }
      for (const s of [-1, 1])
        sweep(
          c,
          [
            [s * 0.05, 0.42, 0.19],
            [s * 0.15, 0.58, 0.175],
            [s * 0.24, 0.7, 0.07],
          ],
          [0.012, 0.03, 0.04],
          bony,
          { ...wet, flat: 0.6, seg: 7, sub: 3 },
        )
    })
    // The neck hangs forward and carries more ears.
    sweep(
      c,
      [
        [0, 0.62, -0.22],
        [0.01, 0.72, -0.36],
        [-0.008, 0.7, -0.5],
        [0, 0.64, -0.58],
      ],
      [0.1, 0.066, 0.055, 0.06],
      (t) => skin(t * 8, t),
      { ...wet, seg: 11, sub: 5 },
    )
    for (const [x, y, z, s, k, r] of [
      [0.055, 0.7, -0.34, 1, 0.1, 0.2],
      [-0.06, 0.69, -0.43, -1, 0.085, -0.3],
      [0.05, 0.71, -0.47, 1, 0.075, 0.5],
      [-0.085, 0.66, -0.29, -1, 0.12, 0.3],
      [-0.1, 0.43, -0.37, -1, 0.11, -0.5],
      [0.13, 0.33, -0.3, 1, 0.09, 0.9],
    ])
      c.at(x, y, z, 0.1, 0, r, () => auricle(c, s, base, 0x42302a, 0, true), k)
  })
  m.head = joint(body, 0, 0.66, -0.57)
  part(m, m.head, 'list/head', (c) =>
    c.at(
      0,
      -0.12,
      -0.03,
      0,
      0,
      0,
      () => {
        visage(c, { skin: base, tall: 1.18, eyes: 'shut', nose: 0, gape: 1.3, teeth: 17, seg: 48 })
      },
      1.45,
    ),
  )
  const jaw = joint(m.head, 0, -0.03, -0.015)
  part(m, jaw, 'list/jaw', (c) =>
    c.at(0, 0, 0, 0, 0, 0, () => jawbone(c, { skin: base, gape: 1.25, n: 16, long: 1.05 }), 1.45),
  )
  m.bits.push(jaw)
  for (const s of [-1, 1]) {
    const ear = joint(m.head, s * 0.096, 0.07, 0.01)
    part(m, ear, 'list/ear' + s, (c) =>
      c.at(
        0,
        0.13,
        0.03,
        0.1,
        s * -0.25,
        s * -0.75,
        () => auricle(c, s, base, 0x4d332b, s > 0 ? 1 : 0),
        s > 0 ? 0.6 : 0.7,
      ),
    )
    m.bits.push(ear)
    const arm = joint(body, s * 0.245, 0.6, -0.17)
    part(m, arm, 'list/arm' + s, (c) => {
      sweep(
        c,
        [
          [-s * 0.05, 0.02, 0.02],
          [s * 0.02, -0.03, 0],
          [s * 0.05, -0.3, 0.03],
          [s * 0.05, -0.64, 0.05],
        ],
        [0.05, 0.072, 0.05, 0.033, 0.044],
        (t) => skin(t * 6, t),
        { ...wet, seg: 9, sub: 5 },
      )
      knob(c, [s * 0.05, -0.64, 0.066], 0.037, blend(base, 0x8f8771, 0.12), wet)
    })
    const fore = joint(arm, s * 0.05, -0.64, 0.05)
    part(m, fore, 'list/fore' + s, (c) => {
      sweep(
        c,
        [
          [0, 0, 0],
          [s * 0.012, -0.2, -0.01],
          [0, -0.7, -0.05],
        ],
        [0.042, 0.046, 0.026, 0.028],
        (t) => skin(t * 6 + 2, t),
        { ...wet, seg: 9, sub: 6 },
      )
      grip(c, [0, -0.7, -0.05], [0.25, 0, 0], 1.55, -s, {
        color: base,
        tip: 0x3d2f31,
        long: 1.75,
        spread: 1.5,
        curl: 0.55,
        thin: 0.95,
      })
    })
    const leg = joint(body, s * 0.115, -0.08, 0.1)
    part(m, leg, 'list/leg' + s, (c) => {
      sweep(
        c,
        [
          [0, 0.04, 0],
          [s * 0.03, -0.2, -0.1],
          [s * 0.02, -0.46, -0.16],
        ],
        [0.085, 0.078, 0.05, 0.046],
        (t) => skin(t * 5 + 1, t),
        { ...wet, seg: 9, sub: 5 },
      )
      knob(c, [s * 0.02, -0.46, -0.17], 0.044, blend(base, 0x8f8771, 0.12), wet)
      sweep(
        c,
        [
          [s * 0.02, -0.46, -0.16],
          [s * 0.025, -0.68, 0.0],
          [s * 0.02, -0.92, 0.12],
          [s * 0.02, -0.98, 0.1],
        ],
        [0.046, 0.046, 0.027, 0.03, 0.028],
        (t) => skin(t * 5 + 4, t),
        { ...wet, seg: 9, sub: 4 },
      )
      c.at(s * 0.02, -0.955, 0.09, 0, s * -0.12, 0, () => foot(c, base, 0x46373a, { size: 1.3 }))
    })
    m.limbs.push(arm, leg)
    m.lows.push(fore)
  }
}
function gloam(m: Monster) {
  const { body } = m,
    ink: Finish = { rough: 0.82 },
    skin = 0x101117,
    deep = 0x060609
  body.position.y = 1.32
  part(m, body, 'shade/body', (c) => {
    loft(
      c,
      [
        { y: -0.14, w: 0.085, d: 0.065 },
        { y: -0.02, w: 0.105, d: 0.075 },
        { y: 0.14, w: 0.06, d: 0.05 },
        { y: 0.38, w: 0.13, d: 0.1 },
        { y: 0.58, w: 0.165, d: 0.085 },
        { y: 0.68, w: 0.05, d: 0.05 },
      ],
      {
        color: skin,
        ...ink,
        seg: 18,
        sub: 4,
        round: [0.7, 0.4],
        bump: (a, y) => Math.sin(y * 62) * 0.006 * Math.max(0, Math.cos(a)),
      },
    )
    sweep(
      c,
      [
        [0, 0.62, 0.01],
        [0.012, 0.78, -0.03],
        [-0.006, 0.9, -0.08],
        [0, 0.98, -0.1],
      ],
      [0.05, 0.03, 0.028, 0.034],
      skin,
      { ...ink, seg: 8, sub: 4 },
    )
    // Darkness that hangs off it in strips and never touches the floor.
    for (let i = 0; i < 30; i++) {
      const a = i * 0.571,
        up = i % 2 ? 0.58 : 0.02,
        r = i % 2 ? 0.14 : 0.09
      sweep(
        c,
        [
          [Math.sin(a) * r, up, Math.cos(a) * r * 0.55],
          [Math.sin(a) * (r + 0.05), up - 0.34, Math.cos(a) * (r * 0.6 + 0.05)],
          [Math.sin(a) * (r + 0.02), up - 0.8 - (i % 5) * 0.1, Math.cos(a) * (r * 0.6 + 0.09)],
        ],
        [0.03, 0.034, 0.001],
        i % 3 ? skin : deep,
        { ...ink, flat: 0.25, seg: 4 },
      )
    }
  })
  m.head = joint(body, 0, 0.95, -0.09)
  part(m, m.head, 'shade/head', (c) =>
    c.at(
      0,
      -0.07,
      -0.015,
      0,
      0,
      0,
      () => {
        visage(c, {
          skin: 0x191a21,
          dark: deep,
          tall: 1.5,
          eyes: 'hole',
          nose: 0.35,
          gape: 0.9,
          seg: 40,
          teeth: 13,
          rough: 0.6,
        })
      },
      1.12,
    ),
  )
  const eyes = joint(m.head, 0, 0.128, -0.088)
  part(m, eyes, 'shade/eyes', (c) => {
    for (const s of [-1, 1])
      knob(c, [s * 0.0335, 0, 0], 0.0068, 0xf4f6ff, { glow: 3.2, seg: 8, long: [0, 0.004, 0] })
  })
  const jaw = joint(m.head, 0, 0.018, -0.004)
  part(m, jaw, 'shade/jaw', (c) =>
    c.at(
      0,
      0,
      0,
      0,
      0,
      0,
      () => jawbone(c, { skin: 0x191a21, gape: 0.95, long: 1.15, n: 12, rough: 0.6 }),
      1.12,
    ),
  )
  m.bits.push(eyes, jaw)
  for (const s of [-1, 1]) {
    const arm = joint(body, s * 0.17, 0.58, 0)
    part(m, arm, 'shade/arm' + s, (c) =>
      sweep(
        c,
        [
          [-s * 0.03, 0, 0],
          [s * 0.05, -0.12, 0.01],
          [s * 0.07, -0.34, 0.03],
          [s * 0.06, -0.62, -0.02],
        ],
        [0.03, 0.034, 0.024, 0.019, 0.022],
        skin,
        { ...ink, seg: 7 },
      ),
    )
    const low = joint(arm, s * 0.06, -0.62, -0.02)
    part(m, low, 'shade/low' + s, (c) => {
      sweep(
        c,
        [
          [0, 0, 0],
          [0, -0.34, -0.03],
          [0, -0.66, -0.03],
        ],
        [0.022, 0.021, 0.015, 0.018],
        skin,
        { ...ink, seg: 7 },
      )
      grip(c, [0, -0.66, -0.03], [0, 0, 0], 1.2, -s, {
        color: 0x1b1c24,
        tip: 0x0a0a0d,
        long: 2.4,
        spread: 1.1,
        curl: 0.6,
        thin: 0.85,
        rough: 0.5,
      })
    })
    const leg = joint(body, s * 0.065, -0.08, 0)
    part(m, leg, 'shade/leg' + s, (c) =>
      sweep(
        c,
        [
          [0, 0.03, 0],
          [s * 0.015, -0.3, -0.05],
          [s * 0.015, -0.62, 0.02],
          [s * 0.015, -0.98, 0.07],
          [s * 0.015, -1.17, 0.03],
          [s * 0.015, -1.23, -0.12],
        ],
        [0.05, 0.045, 0.028, 0.03, 0.022, 0.02, 0.024, 0.007],
        skin,
        { ...ink, seg: 7 },
      ),
    )
    m.limbs.push(arm, leg)
    m.lows.push(low)
  }
}
function lampmoth(m: Monster) {
  const { body } = m,
    fuzz: Finish = { rough: 1 },
    fur = 0x3b3129
  part(m, body, 'moth/body', (c) => {
    loft(
      c,
      [
        { y: -0.86, w: 0.03, d: 0.03 },
        { y: -0.5, w: 0.13, d: 0.13 },
        { y: -0.1, w: 0.17, d: 0.16 },
        { y: 0.15, w: 0.21, d: 0.2 },
        { y: 0.38, w: 0.1, d: 0.1 },
      ],
      {
        color: (a, y) =>
          blend(
            y < -0.05 && Math.floor(-y * 11) % 2 ? 0x5a4a38 : 0x2a231d,
            0x15110e,
            Math.sin(a * 7 + y * 30) * 0.3 + 0.2,
          ),
        ...fuzz,
        seg: 20,
        sub: 5,
        round: [1, 0.9],
        bump: (a, y) => Math.sin(a * 11 + y * 40) * 0.01,
      },
      [0, 0, 0],
      [-Math.PI / 2, 0, 0],
    )
    for (let i = 0; i < 54; i++) {
      const a = i * 2.399,
        q = (i % 6) * 0.045
      sweep(
        c,
        [
          [Math.cos(a) * 0.13, Math.sin(a) * 0.13, -0.3 + q],
          [Math.cos(a) * 0.23, Math.sin(a) * 0.22, -0.26 + q],
          [Math.cos(a) * 0.27, Math.sin(a) * 0.24 - 0.04, -0.14 + q],
        ],
        [0.03, 0.024, 0.001],
        [fur, 0x5f5242, 0x2a221c, 0x574a39][i % 4],
        { ...fuzz, seg: 4, sub: 1, flat: 0.5 },
      )
    }
    // The lamp under its belly.
    for (let i = 0; i < 4; i++)
      knob(c, [0, -0.11 + i * 0.018, 0.2 + i * 0.15], 0.045 - i * 0.008, 0xd79a45, {
        glow: 2,
        long: [0, 0, 0.018],
      })
    // Four thin arms hang where legs should be.
    for (let i = 0; i < 4; i++) {
      const s = i % 2 ? 1 : -1,
        z = -0.18 + Math.floor(i / 2) * 0.2,
        x = s * (0.26 - Math.floor(i / 2) * 0.04)
      sweep(
        c,
        [
          [s * 0.1, -0.1, z],
          [s * 0.24, -0.26, z + 0.06],
          [s * 0.25, -0.38, z + 0.03],
          [x, -0.66, z - 0.1],
        ],
        [0.026, 0.022, 0.015, 0.02, 0.012, 0.014],
        (t) => blend(fur, 0x75695a, t * 1.3),
        { rough: 0.6, seg: 6, sub: 3 },
      )
      grip(c, [x, -0.66, z - 0.1], [0.3, 0, s * 0.1], 0.8, -s, {
        color: 0x75695a,
        tip: 0x2a221d,
        long: 1.7,
        spread: 1.4,
        curl: 0.9,
        lite: true,
        rough: 0.5,
      })
    }
  })
  m.head = joint(body, 0, 0.03, -0.38)
  part(m, m.head, 'moth/head', (c) => {
    c.ball(fur, 0, 0.02, 0.02, 0.24, 0.24, 0.2, fuzz)
    // A small pale face, the one thing on it without fur.
    c.at(
      0,
      -0.13,
      -0.03,
      0.1,
      0,
      0,
      () => {
        const f = visage(c, {
          skin: 0x8d8270,
          dark: 0x14100d,
          tall: 0.96,
          eyes: 'hole',
          nose: 0.6,
          gape: 0.55,
          teeth: 7,
          seg: 34,
          rough: 0.5,
        })
        for (const s of [-1, 1]) {
          const z = depth(f, s * 0.03, 0.115)
          knob(c, [s * 0.031, 0.113, z + 0.012], 0.024, 0x070606, {
            rough: 0.04,
            seg: 12,
            long: [0, 0.004, 0],
          })
          glint(c, [s * 0.031, 0.113, z + 0.0], 0.0125, 0x070606, 0xffd9a0, 0.2)
        }
      },
      1.15,
    )
    for (const s of [-1, 1]) {
      sweep(
        c,
        [
          [s * 0.04, 0.13, -0.04],
          [s * 0.14, 0.3, -0.14],
          [s * 0.3, 0.38, -0.1],
          [s * 0.42, 0.32, -0.02],
        ],
        [0.01, 0.008, 0.006, 0.001],
        0x1d1713,
        { ...fuzz, seg: 5 },
      )
      for (let i = 0; i < 22; i++) {
        const u = i / 21,
          x = 0.08 + u * 0.3,
          y = 0.2 + Math.sin(u * 2.4) * 0.17
        sweep(
          c,
          [
            [s * x, y, -0.08 - Math.sin(u * 3) * 0.04],
            [s * (x + 0.02), y - 0.055 * Math.sin(u * 2.6 + 0.4), -0.17 - Math.sin(u * 3) * 0.03],
          ],
          [0.004, 0.0008],
          0x4a3f32,
          { ...fuzz, seg: 3, sub: 1 },
        )
      }
    }
  })
  for (const s of [-1, 1])
    for (const [k, l, w] of [
      [0, 2.1, 1.05],
      [1, 1.35, 0.9],
    ]) {
      const wing = joint(body, s * 0.1, 0.12, k ? 0.12 : -0.12)
      wing.rotation.order = 'YZX'
      part(m, wing, `moth/wing${s}${k}`, (c) => membrane(c, s, l, w, k))
      m.limbs.push(wing)
    }
}
export function beast(m: Monster) {
  const make = { stalker, listener, shade: gloam, moth: lampmoth }
  make[m.kind as keyof typeof make]?.(m)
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
              ? 0x090706
              : spot < 0.17
                ? 0xa59a80
                : spot < 0.21
                  ? 0x120d0a
                  : v > 0.86
                    ? 0x1d1713
                    : u > 0.75
                      ? 0x4a3d2e
                      : 0x6b5b44,
          )
          .multiplyScalar(vein)
        C.push(col.r, col.g, col.b)
        S.push(0.95, 0, 0)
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
const still = 11
export const lurk = 12,
  rush = 14,
  pose = 15,
  roar = 16,
  climb = 17,
  swoop = 19
export type Beat = {
  s: number
  run: number
  ph: number
  wound: number
  hit: number
  k: number
  bold: number
  high: boolean
  st: number // seconds in the state
  rope: number
}
// ---- Nerves ----
// Where the camera stood in the last frame. Any visible creature updates it, so heads can follow the viewer.
export const viewer = new T.Vector3()
const aim = new T.Vector3()
const clamp = (v: number, lim: number) => Math.max(-lim, Math.min(lim, v))
const hash = (n: number) => {
  const v = Math.sin(n * 127.1 + 3.7) * 43758.5453
  return v - Math.floor(v)
}
// Yaw and pitch that point a head at the viewer, or undefined when that would break the neck.
export function gaze(head: T.Object3D, yaw: number, pitch: number, reach = 16): [number, number] | undefined {
  if (!head.parent) return
  head.parent.worldToLocal(aim.copy(viewer)).sub(head.position)
  const flat = Math.hypot(aim.x, aim.z),
    turn = Math.atan2(-aim.x, -aim.z)
  if (aim.lengthSq() > reach * reach || Math.abs(turn) > yaw + 0.5) return
  return [clamp(turn, yaw), clamp(Math.atan2(aim.y, flat), pitch)]
}
// Long stillness, then a burst of small jerks. Returns two values from -1 to 1 that jump instead of easing.
export function nerves(m: Monster, t: number, calm: number): [number, number] {
  const a = m.a
  if (t > a.next || a.next > t + 30) {
    if (a.burst <= 0) a.burst = 2 + Math.floor(Math.random() * 5)
    a.burst--
    a.jx = Math.random() * 2 - 1
    a.jy = Math.random() * 2 - 1
    a.next = t + (a.burst > 0 ? 0.04 + Math.random() * 0.1 : calm * (0.35 + Math.random()))
  }
  return [a.jx, a.jy]
}
const to = (o: T.Euler, x: number, y: number, z: number, k: number) => {
  o.x += (x - o.x) * k
  o.y += (y - o.y) * k
  o.z += (z - o.z) * k
}
function moveStalker(m: Monster, o: Beat, t: number) {
  const { s, run, ph, wound, hit, bold } = o,
    [jaw] = m.bits,
    face = gaze(m.head, 1.9, 0.9)
  if (s === still) {
    // Watched: nothing moves but the mouth, and the shiver before it snaps.
    jaw.rotation.x += (-0.25 - Math.min(0.75, o.st * 0.11) - jaw.rotation.x) * o.k * 0.2
    if (bold) {
      m.head.rotation.z += (Math.random() - 0.5) * 0.09
      m.body.position.x = (Math.random() - 0.5) * 0.012
    }
    return
  }
  m.body.position.x = 0
  // Poses change a few times per second while the body glides on, like missing film frames.
  const fps = s === 3 || s === 4 ? 20 : s === 5 ? 12 : s === 2 ? 8.5 : 5,
    frame = Math.floor(t * fps)
  if (frame === m.a.frame) return
  m.a.frame = frame
  const r = (n: number) => hash(frame * 3.1 + n) - 0.5,
    hunt = s === 2 ? 1 : 0,
    rough = 0.16 + hunt * 0.3,
    reach = Math.floor(t * 0.45) % 2
  m.limbs.forEach((l, i) => {
    const arm = i % 2 === 0,
      n = Math.floor(i / 2),
      side = n ? 1 : -1,
      f = Math.sin(ph * 1.7 + n * Math.PI)
    if (arm) {
      const out = hunt && n === reach ? 1 : 0,
        [fore, wrist] = [m.lows[n * 3], m.lows[n * 3 + 1]]
      l.rotation.set(
        0.08 + out * 1.25 - f * 0.35 * run + wound * 2.5 - hit * 1.7 + r(i) * rough,
        r(i + 9) * rough * 0.5,
        side * (0.1 + wound * 0.55 + Math.abs(r(i + 4)) * rough),
      )
      fore.rotation.set(
        0.18 + (1 - out) * hunt * 0.9 - wound * 0.7 + hit * 0.3 + r(i + 5) * rough,
        0,
        side * r(i + 6) * 0.3,
      )
      wrist.rotation.set(
        -0.12 + hunt * (out ? 0.35 : -1.3) - wound * 0.9 + hit * 0.9 + r(i + 7) * rough * 1.6,
        r(i + 8) * 0.7,
        0,
      )
    } else {
      const shin = m.lows[n * 3 + 2],
        bend = 0.1 + hunt * 0.22 + Math.max(0, -Math.cos(ph * 1.7 + n * Math.PI)) * 0.8 * run
      l.rotation.set(-f * 0.62 * run + bend * 0.5 + r(i) * 0.08, 0, side * 0.03)
      shin.rotation.set(-bend, 0, 0)
    }
  })
  m.body.rotation.x = -0.05 - hunt * 0.24 + wound * 0.3 - hit * 0.5
  m.body.rotation.y = r(20) * rough * 0.5
  m.body.position.y = 1.12 - hunt * 0.05 - wound * 0.04
  // The face stays on you while the neck gives up on being upright.
  const tilt = (Math.floor(t * 0.6) % 3) - 1
  m.head.rotation.set(
    (face?.[1] ?? 0) + wound * 0.35 + r(21) * 0.1,
    face?.[0] ?? r(22) * 0.8,
    tilt * 0.42 + wound * 0.9 + r(23) * (0.1 + hunt * 0.3),
  )
  jaw.rotation.x = -0.16 - hunt * 0.22 - wound * 0.85 - hit * 0.5 - Math.abs(r(24)) * 0.25
}
function moveListener(m: Monster, o: Beat, t: number) {
  const { s, run, ph, wound, hit, k } = o,
    [jaw, ...ears] = m.bits,
    hunt = s === 2,
    [jx, jy] = nerves(m, t, hunt ? 0.5 : 3.6),
    stride = ph * 1.35
  m.limbs.forEach((l, i) => {
    const arm = i % 2 === 0,
      n = Math.floor(i / 2),
      side = n ? 1 : -1,
      // Arms land late and uneven, as if each limb listened on its own.
      p = stride + (n + (arm ? 1 : 0)) * Math.PI + (arm ? 0.5 * side : 0),
      f = Math.sin(p),
      lift = Math.max(0, Math.cos(p))
    if (arm) {
      to(l.rotation, 0.3 + f * 0.62 * run + wound * 1.75 - hit * 0.9, 0, side * (0.12 + wound * 0.5), k * 1.5)
      to(m.lows[n].rotation, 0.12 + lift * 0.7 * run + wound * 0.75 - hit * 0.5, 0, 0, k * 1.5)
    } else to(l.rotation, 0.16 + f * 0.7 * run, 0, side * 0.05, k * 1.5)
  })
  const breath = Math.sin(t * 1.15)
  m.body.scale.set(1 + breath * 0.014, 1, 1 + breath * 0.02)
  m.body.position.y = 1.12 + Math.abs(Math.sin(stride)) * 0.07 * run - wound * 0.05
  to(
    m.body.rotation,
    -0.16 - run * 0.24 + wound * 0.42 - hit * 0.45,
    hunt ? 0 : jx * 0.1,
    m.body.rotation.z,
    k,
  )
  // It points an ear, never the face. The head snaps to each sound it imagines.
  const snap = Math.min(1, k * 2.6)
  to(
    m.head.rotation,
    0.14 + run * 0.16 + wound * 0.4 + jy * 0.16,
    hunt ? jx * 0.16 : jx * 1.25,
    hunt ? jy * 0.2 : 0.3 * Math.sign(jx) + jy * 0.35,
    snap,
  )
  jaw.rotation.x +=
    (-0.2 - Math.max(0, breath) * 0.1 - (hunt ? 0.25 : 0) - wound * 0.95 - hit * 0.4 - jaw.rotation.x) *
    k *
    1.4
  ears.forEach((e, i) => {
    const side = i ? 1 : -1,
      flick = hunt ? Math.sin(t * 23 + i * 2) * 0.1 : i === (jx > 0 ? 1 : 0) ? jy * 0.4 : 0
    to(
      e.rotation,
      flick * 0.5,
      side * (0.1 + flick - wound * 0.3),
      side * (-0.05 - Math.abs(flick) * 0.4 - wound * 0.35),
      snap,
    )
  })
}
export function stir(m: Monster, o: Beat, t: number) {
  const { s, run, ph, wound, hit, k } = o
  if (m.kind === 'stalker') return moveStalker(m, o, t)
  if (m.kind === 'listener') return moveListener(m, o, t)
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
    jaw.rotation.x += (-0.06 - scream * 1.05 - jaw.rotation.x) * k
    // The eyes brighten during eye contact and open wide during the silent lunge.
    eyes.scale.set(
      1,
      Math.max(
        0.05,
        (0.35 + o.bold * 0.7 + scream * 0.8) * (Math.sin(t * 0.8 + ph * 0.01) > -0.94 ? 1 : 0.02),
      ),
      1,
    )
    m.body.rotation.x = -0.1 - run * 0.3 + (scream ? Math.sin(t * 50) * 0.02 : 0)
    const face = gaze(m.head, 1.5, 0.7, 40)
    m.head.rotation.y += ((face?.[0] ?? 0) - m.head.rotation.y) * k * 0.3
    m.head.rotation.z = scream ? Math.sin(t * 37) * 0.16 : ((Math.floor(t * 0.31) % 3) - 1) * 0.38
    m.head.rotation.x = scream * 0.2 + (face?.[1] ?? 0) * 0.6
    m.body.position.y = 1.32 + Math.sin(t * 1.1) * 0.02 - (s === lurk && run < 0.1 ? o.bold * 0.12 : 0)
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
