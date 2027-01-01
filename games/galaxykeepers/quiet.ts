// Quiet creatures. Smooth closed shapes, blank pale faces and very little movement: strange to meet, never gory.
import * as T from 'three'
import type { Clay, Finish } from './clay'
import { gaze, roar, type Beat } from './beasts'
import { joint, part, type Monster } from './models'
import { items, type MobId } from './data'
import { loft, ribs, sweep, type Ring } from './sculpt'

type P3 = [number, number, number]
const ink = 0x1b1d24,
  ash = 0x4a4c52,
  chalk = 0x7f7a6d,
  soft: Finish = { rough: 0.9 }
const form = (c: Clay, color: number, rings: Ring[], at?: P3, rot?: P3) =>
  loft(c, rings, { color, ...soft, seg: 24, sub: 5, round: [0.9, 0.9] }, at, rot)
const tube = (c: Clay, color: number, points: P3[], radii: number[]) => {
  sweep(c, points, radii, color, { ...soft, seg: 12, sub: 5 })
  const r = radii[radii.length - 1] * 2
  c.ball(color, ...points[points.length - 1], r, r, r, soft)
}
// A plain oval with two small eyes and a mouth that never quite closes.
export function mask(
  c: Clay,
  w: number,
  h: number,
  o: { eye?: number; gap?: number; y?: number; mouth?: [number, number] } = {},
) {
  const d = w * 0.62,
    eye = o.eye ?? 0.16,
    gap = o.gap ?? 0.23,
    y = o.y ?? 0.06
  c.ball(chalk, 0, 0, 0, w, h, d, { rough: 0.75 })
  const dot = (x: number, up: number, wide: number, tall: number) =>
    c.ball(
      0x08080a,
      x * w,
      up * h,
      -d * Math.sqrt(Math.max(0, 0.25 - x * x - up * up)),
      wide * w,
      tall * w,
      wide * w * 0.4,
      {
        rough: 0.3,
      },
    )
  for (const s of [-1, 1]) dot(s * gap, y, eye, eye * 1.25)
  const [wide, tall] = o.mouth ?? [0.16, 0.22]
  dot(0, -0.24, wide, tall)
}
const make: Partial<Record<MobId, (m: Monster) => void>> = {
  // Skitter: knee-high, wrapped in a dark hood, on two quick feet.
  skitter(m) {
    const { body } = m
    body.position.y = 0.14
    part(m, body, 'skit/body', (c) =>
      form(c, ink, [
        { y: 0, w: 0.25, d: 0.23 },
        { y: 0.2, w: 0.23, d: 0.21 },
        { y: 0.42, w: 0.17, d: 0.17 },
        { y: 0.6, w: 0.1, d: 0.11, z: 0.03 },
        { y: 0.72, w: 0.03, d: 0.03, z: 0.08 },
      ]),
    )
    m.head = joint(body, 0, 0.4, -0.12)
    part(m, m.head, 'skit/head', (c) => mask(c, 0.25, 0.27, { eye: 0.2, gap: 0.22 }))
    for (const s of [-1, 1]) {
      const leg = joint(body, s * 0.1, 0.02, 0)
      part(m, leg, 'skit/leg', (c) => c.ball(0x2c2e36, 0, -0.07, -0.03, 0.13, 0.15, 0.2, soft))
      m.limbs.push(leg)
    }
  },
  // Mimic: the loot chest, with someone looking out of it.
  mimic(m) {
    const { body } = m,
      tint = items.chest?.tint ?? 0xa0673a,
      steel: Finish = { metal: 0.85, rough: 0.35 }
    part(m, body, 'mimic/body', (c) => {
      c.box(tint, 0, 0.24, 0, 0.78, 0.4, 0.54, { rough: 0.7 })
      for (const x of [-0.3, 0.3]) c.box(0x6d727d, x, 0.23, 0, 0.09, 0.42, 0.6, steel)
    })
    m.head = joint(body, 0, 0.43, 0.27)
    part(m, m.head, 'mimic/lid', (c) => {
      c.box(tint, 0, 0.07, -0.27, 0.8, 0.18, 0.56, { rough: 0.7, bevel: 0.07 })
      for (const x of [-0.3, 0.3]) c.box(0x6d727d, x, 0.09, -0.27, 0.09, 0.19, 0.6, steel)
      c.box(0xe9b949, 0, -0.01, -0.56, 0.12, 0.14, 0.05, steel)
    })
    const face = joint(body, 0, 0.36, 0)
    part(m, face, 'mimic/face', (c) => {
      c.ball(0x0b0b0f, 0, 0, 0.04, 0.66, 0.44, 0.44, { rough: 1 })
      for (const s of [-1, 1]) c.ball(0xfff1d0, s * 0.11, 0.15, -0.14, 0.05, 0.065, 0.03, { glow: 2 })
    })
    m.bits.push(face)
    for (const z of [-1, 1])
      for (const s of [-1, 1]) {
        const leg = joint(body, s * 0.27, 0.08, z * 0.17)
        part(m, leg, 'mimic/leg', (c) =>
          tube(
            c,
            ink,
            [
              [0, 0, 0],
              [0, -0.16, 0],
              [0, -0.3, -0.01],
            ],
            [0.08, 0.06, 0.065],
          ),
        )
        m.limbs.push(leg)
      }
  },
  // Hornback: long arms, a ribbed barrel of a body, blunt plates down its back and a face too calm for its size.
  brute(m) {
    const { body } = m,
      hide = 0x2b2a2c,
      rings = [
        { y: -0.78, w: 0.2, d: 0.2 },
        { y: -0.4, w: 0.27, d: 0.27, z: 0.02 },
        { y: 0.1, w: 0.5, d: 0.46, z: 0.06 },
        { y: 0.55, w: 0.56, d: 0.46, z: 0.04 },
        { y: 0.82, w: 0.3, d: 0.3 },
      ],
      lean: P3 = [-0.8, 0, 0],
      mid: P3 = [0, 0.1, 0.1]
    body.position.y = 1.25
    part(m, body, 'brute/body', (c) => {
      form(c, hide, rings, mid, lean)
      ribs(
        c,
        rings,
        { n: 8, from: -0.2, to: 0.6, r: 0.026, color: 0x4c4843, sag: 0.16, rough: 0.8 },
        mid,
        lean,
      )
      c.at(...mid, ...lean, () => {
        for (let i = 0; i < 6; i++) {
          const y = -0.45 + i * 0.22,
            l = 0.16 + Math.sin(i * 0.6) * 0.16
          sweep(
            c,
            [
              [0, y, 0.2 + i * 0.05],
              [0, y - 0.05, 0.36 + i * 0.03 + l * 0.5],
              [0, y - 0.16, 0.4 + i * 0.03 + l],
            ],
            [0.085, 0.06, 0.03],
            0x565148,
            { ...soft, seg: 10 },
          )
        }
      })
    })
    m.head = joint(body, 0, 0.52, -0.72)
    part(m, m.head, 'brute/head', (c) => {
      c.ball(hide, 0, 0, 0.14, 0.4, 0.56, 0.5, soft)
      c.at(0, -0.06, -0.06, 0.1, 0, 0, () =>
        mask(c, 0.34, 0.7, { eye: 0.15, gap: 0.21, y: 0.12, mouth: [0.26, 0.5] }),
      )
    })
    for (const s of [-1, 1]) {
      const arm = joint(body, s * 0.5, 0.42, -0.34),
        leg = joint(body, s * 0.2, -0.38, 0.5)
      part(m, arm, 'brute/arm' + s, (c) => {
        tube(
          c,
          hide,
          [
            [0, 0, 0],
            [s * 0.2, -0.72, 0.1],
            [s * 0.1, -1.5, -0.06],
          ],
          [0.17, 0.095, 0.1],
        )
        for (let i = 0; i < 4; i++) {
          const x = s * 0.1 + (i - 1.5) * 0.085
          tube(
            c,
            0x3a3836,
            [
              [x, -1.5, -0.1],
              [x * 1.1, -1.57, -0.26],
              [x * 1.1, -1.63, -0.36],
            ],
            [0.045, 0.036, 0.028],
          )
        }
      })
      part(m, leg, 'brute/leg', (c) =>
        tube(
          c,
          hide,
          [
            [0, 0, 0],
            [0, -0.38, -0.06],
            [0, -0.8, 0],
          ],
          [0.16, 0.1, 0.1],
        ),
      )
      m.limbs.push(arm, leg)
    }
  },
  // Spitbloom: a withered flower with a sleeping face that turns to you.
  spitter(m) {
    const { body } = m,
      green = 0x3b4a3c
    part(m, body, 'spit/stem', (c) => {
      tube(
        c,
        green,
        [
          [0, 0.02, 0],
          [0.05, 0.4, 0.08],
          [-0.03, 0.85, 0.1],
          [0, 1.26, 0.06],
        ],
        [0.15, 0.085, 0.07, 0.075],
      )
      for (let i = 0; i < 7; i++) {
        const a = i * 0.9,
          x = Math.cos(a),
          z = Math.sin(a),
          l = 0.5 + (i % 3) * 0.12
        sweep(
          c,
          [
            [0, 0.1, 0],
            [x * l * 0.5, 0.13, z * l * 0.5],
            [x * l, 0.01, z * l],
          ],
          [0.07, 0.05, 0.008],
          green,
          {
            ...soft,
            seg: 9,
          },
        )
      }
    })
    m.head = joint(body, 0, 1.3, 0)
    part(m, m.head, 'spit/head', (c) => {
      c.ball(0x232a26, 0, 0, 0.05, 0.4, 0.42, 0.3, soft)
      c.at(0, 0, -0.08, 0, 0, 0, () => mask(c, 0.3, 0.34, { eye: 0.14, gap: 0.2, mouth: [0.22, 0.3] }))
    })
    for (let i = 0; i < 7; i++) {
      const turn = joint(m.head, 0, 0, -0.06)
      turn.rotation.z = (i / 7) * Math.PI * 2
      const petal = joint(turn, 0, 0.13, 0)
      part(m, petal, 'spit/petal', (c) =>
        loft(
          c,
          [
            { y: 0, w: 0.06, d: 0.025 },
            { y: 0.2, w: 0.125, d: 0.024 },
            { y: 0.4, w: 0.095, d: 0.018, z: 0.03 },
            { y: 0.53, w: 0.02, d: 0.01, z: 0.07 },
          ],
          {
            color: (_a, y) => (y < 0.12 ? 0x2d2a33 : 0x3a3540),
            ...soft,
            seg: 18,
            sub: 5,
            round: [0.6, 0.8],
          },
        ),
      )
      m.bits.push(petal)
    }
  },
  // Snare: a dark drape on the ceiling that lowers a soft loop.
  lurker(m) {
    const { body } = m
    part(m, body, 'lurk/body', (c) => {
      form(c, ink, [
        { y: -0.34, w: 0.07, d: 0.07 },
        { y: -0.24, w: 0.17, d: 0.17 },
        { y: -0.1, w: 0.26, d: 0.26 },
        { y: 0.02, w: 0.42, d: 0.42 },
      ])
      for (const s of [-1, 1]) c.ball(0xfff1d0, s * 0.07, -0.19, -0.19, 0.04, 0.05, 0.03, { glow: 1.4 })
    })
    m.head = joint(body, 0, -0.32, 0)
    part(m, m.head, 'lurk/cord', (c) =>
      sweep(
        c,
        [
          [0, 0.03, 0],
          [0, -0.5, 0],
          [0, -1, 0],
        ],
        [0.055, 0.035, 0.045],
        ink,
        { ...soft, seg: 12 },
      ),
    )
    const palm = joint(body, 0, -1.3, 0)
    part(m, palm, 'lurk/palm', (c) => {
      c.ball(ink, 0, 0, 0, 0.13, 0.15, 0.13, soft)
      for (let i = 0; i < 4; i++) {
        const a = i * 1.571 + 0.785,
          x = Math.cos(a),
          z = Math.sin(a)
        tube(
          c,
          0x2a2c35,
          [
            [0, 0, 0],
            [x * 0.17, -0.1, z * 0.17],
            [x * 0.15, -0.32, z * 0.15],
            [x * 0.04, -0.4, z * 0.04],
          ],
          [0.05, 0.042, 0.032, 0.02],
        )
      }
    })
    m.bits.push(palm)
  },
  // Maw: a great smooth back that rises and opens like a flower bud.
  maw(m) {
    const { body } = m
    part(m, body, 'maw/body', (c) =>
      form(c, 0x2a2b31, [
        { y: -0.6, w: 0.92, d: 0.92 },
        { y: 0.4, w: 0.84, d: 0.84, x: 0.05 },
        { y: 1.4, w: 0.7, d: 0.7, x: 0.08 },
        { y: 2.2, w: 0.56, d: 0.56, x: 0.05 },
      ]),
    )
    m.head = joint(body, 0.05, 2.3, 0)
    part(m, m.head, 'maw/core', (c) => {
      c.ball(0x121217, 0, -0.02, 0, 1.0, 0.5, 1.0, { rough: 1 })
      for (let i = 0; i < 9; i++)
        c.ball(0xfff1d0, Math.cos(i * 0.698) * 0.3, 0.2, Math.sin(i * 0.698) * 0.3, 0.05, 0.04, 0.05, {
          glow: 1.5,
        })
    })
    for (let i = 0; i < 5; i++) {
      const turn = joint(m.head, 0, 0, 0)
      turn.rotation.y = i * 1.2566
      const lid = joint(turn, 0, 0, -0.46)
      part(m, lid, 'maw/lid', (c) =>
        loft(
          c,
          [
            { y: -0.12, w: 0.34, d: 0.1 },
            { y: 0.3, w: 0.36, d: 0.09 },
            { y: 0.65, w: 0.25, d: 0.07, z: 0.06 },
            { y: 0.9, w: 0.09, d: 0.05, z: 0.16 },
          ],
          {
            color: (a) => (Math.cos(a) < -0.2 ? 0x6b6672 : 0x2a2b31),
            ...soft,
            seg: 22,
            sub: 5,
            round: [0.6, 0.9],
          },
        ),
      )
      m.bits.push(lid)
    }
  },
  // Skinwalker without its disguise: a long smooth thing that walks on walls, with a face it has not finished.
  skinner(m) {
    const { body } = m,
      tone = 0x6d6a66
    body.position.y = 0.45
    part(m, body, 'skin/body', (c) =>
      tube(
        c,
        tone,
        [
          [0, 0.1, -0.5],
          [0, 0.03, -0.2],
          [0, 0.03, 0.25],
          [0, -0.05, 0.7],
          [0, -0.16, 1.1],
          [0.05, -0.2, 1.45],
        ],
        [0.1, 0.19, 0.18, 0.1, 0.05, 0.012],
      ),
    )
    part(m, body, 'skin/ribs', (c) => {
      for (let i = 0; i < 7; i++)
        for (const s of [-1, 1]) {
          const z = -0.32 + i * 0.095,
            r = 0.19 - Math.abs(i - 2) * 0.006
          sweep(
            c,
            [
              [s * 0.02, 0.035 + r, z],
              [s * r * 0.85, 0.03 + r * 0.55, z + 0.02],
              [s * r * 1.02, 0.03 - r * 0.2, z + 0.01],
              [s * r * 0.55, 0.03 - r * 0.85, z - 0.03],
            ],
            [0.012, 0.016, 0.016, 0.008],
            0x85817a,
            { ...soft, seg: 7, sub: 4 },
          )
        }
    })
    m.head = joint(body, 0, 0.16, -0.6)
    part(m, m.head, 'skin/head', (c) => mask(c, 0.3, 0.38, { eye: 0.1, gap: 0.2, mouth: [0.2, 0.42] }))
    for (const z of [-0.25, 0.35])
      for (const s of [-1, 1]) {
        const leg = joint(body, s * 0.14, 0, z)
        part(m, leg, 'skin/leg' + s, (c) =>
          tube(
            c,
            tone,
            [
              [0, 0, 0],
              [s * 0.2, -0.06, 0],
              [s * 0.25, -0.4, -0.03],
            ],
            [0.08, 0.06, 0.055],
          ),
        )
        m.limbs.push(leg)
      }
  },
}
export const calm = new Set<MobId>(['brute', 'skitter', 'mimic', 'spitter', 'lurker', 'maw', 'skinner'])
export const shapeQuiet = (m: Monster) => make[m.kind]?.(m)

// Long stillness, then a slow change of mind. Returns two values from -1 to 1 to ease toward.
function mood(m: Monster, t: number, calm: number): [number, number] {
  const a = m.a
  if (t > a.next || a.next > t + 30) {
    a.jx = Math.random() * 2 - 1
    a.jy = Math.random() * 2 - 1
    a.next = t + calm * (0.6 + Math.random())
  }
  return [a.jx, a.jy]
}
const ease = (o: T.Euler, x: number, y: number, z: number, k: number) => {
  o.x += (x - o.x) * k
  o.y += (y - o.y) * k
  o.z += (z - o.z) * k
}
// Opposite arm and leg for bodies built arm, leg, arm, leg.
const walkers: Partial<Record<MobId, [swing: number, lift: number, spread: number]>> = {
  stalker: [0.05, 2.3, 0.05],
  listener: [0.3, 1.5, 0.12],
  brute: [0.5, 1.5, 0.04],
}
export function moveQuiet(m: Monster, o: Beat, t: number) {
  const { s, run, ph, wound, hit, k } = o,
    { body, head, limbs, bits } = m
  const [jx, jy] = mood(m, t, s === 2 ? 2 : 4),
    face = gaze(head, 1.3, 0.6, 26),
    slow = Math.min(1, k * 0.45)
  const look = (tilt: number, x = 0) =>
    ease(head.rotation, (face?.[1] ?? 0) * 0.7 + x, face?.[0] ?? jx * 0.8, jy * tilt, slow)
  const gait = walkers[m.kind]
  if (gait) {
    const [swing, lift, spread] = gait,
      step = ph * (m.kind === 'stalker' ? 1.7 : 1.15)
    limbs.forEach((l, i) => {
      const arm = i % 2 === 0,
        side = i < 2 ? -1 : 1,
        f = Math.sin(step + (Math.floor(i / 2) + (arm ? 1 : 0)) * Math.PI)
      ease(
        l.rotation,
        arm ? f * swing * run + wound * lift - hit * 0.6 : f * 0.6 * run,
        0,
        arm ? side * (spread + wound * 0.12) : 0,
        k,
      )
    })
    ease(body.rotation, (s === 10 ? -0.3 : 0) - run * 0.1 + wound * 0.12 - hit * 0.25, 0, body.rotation.z, k)
    body.position.y =
      (m.kind === 'brute' ? 1.25 : m.kind === 'stalker' ? 1.12 : 1.15) + Math.abs(Math.sin(step)) * 0.03 * run
    if (m.kind !== 'listener') return look(m.kind === 'stalker' ? 0.5 : 0.25, s === 10 ? 0.4 : 0)
    // It has no face to turn, so it turns its horns.
    ease(head.rotation, 0.05 + jy * 0.12, jx * (s === 2 ? 0.3 : 1), jy * 0.35, slow)
    bits.forEach((e, i) => ease(e.rotation, jy * 0.3 * (i ? 1 : -1), jx * 0.5, 0, slow))
    return
  }
  const sway = Math.sin(t * 0.9 + m.a.seed * 6)
  switch (m.kind) {
    case 'skitter':
      limbs.forEach((l, i) => (l.rotation.x = Math.sin(ph * 3.4 + i * Math.PI) * 0.75 * Math.min(1, run)))
      body.position.y = 0.14 + Math.abs(Math.sin(ph * 3.4)) * 0.05 * run + hit * 0.18
      ease(
        body.rotation,
        wound * 0.3 - hit * 0.45,
        0,
        Math.sin(ph * 3.4) * 0.1 * run + body.rotation.z * 0,
        k,
      )
      return look(0.7)
    case 'mimic': {
      const shut = s === 8,
        peek = shut && (t + m.a.seed * 40) % 13 < 0.9 ? 0.06 : 0
      limbs.forEach((l, i) => {
        l.visible = !shut
        l.rotation.x = Math.sin(ph * 2.7 + (i === 0 || i === 3 ? 0 : Math.PI)) * 0.6 * run
      })
      bits[0].visible = !shut || peek > 0
      ease(bits[0].rotation, 0, (face?.[0] ?? 0) * 0.3, jy * 0.15, slow)
      const open = shut ? peek : 0.95 + sway * 0.05 + wound * 0.5 - hit * 0.5
      head.rotation.x += (open - head.rotation.x) * k
      body.position.y = shut ? 0 : 0.28 + Math.abs(Math.sin(ph * 2.7)) * 0.05 * run
      body.rotation.x = shut ? 0 : wound * 0.2 - hit * 0.3
      return
    }
    case 'spitter':
      ease(
        head.rotation,
        (s === 0 ? -0.3 : (face?.[1] ?? 0) * 0.6) - wound * 0.4 + hit * 0.5,
        s === 0 ? jx * 0.3 : (face?.[0] ?? 0),
        sway * 0.08,
        k * 0.6,
      )
      head.scale.setScalar(1 + wound * 0.15 - hit * 0.1)
      bits.forEach((b, i) =>
        ease(
          b.rotation,
          s === 0
            ? -1.3
            : 0.3 + Math.sin(i * 4.3) * 0.3 + Math.sin(t * 0.8 + i) * 0.07 + wound * 0.4 - hit * 0.9,
          0,
          0,
          k * 0.5,
        ),
      )
      return
    case 'lurker': {
      const held = s === 7,
        want = held ? Math.max(0.12, o.rope) : s === 5 ? 0.15 : 0.72 + sway * 0.14
      head.scale.y += (want - head.scale.y) * k
      head.rotation.z = Math.sin(t * 0.8) * (held ? 0.03 : 0.08)
      const l = head.scale.y
      bits[0].position.set(Math.sin(head.rotation.z) * l, -0.32 - Math.cos(head.rotation.z) * l, 0)
      bits[0].rotation.set(0, t * 0.25, head.rotation.z)
      bits[0].scale.setScalar(held ? 0.85 : 1 + sway * 0.06)
      return
    }
    case 'maw': {
      const up = s === 4 ? Math.min(1, o.st * 6) * (o.st > 2 ? Math.max(0, 1 - (o.st - 2) * 2) : 1) : 0
      body.position.y = -2.9 + up * 2.8
      body.rotation.set(Math.sin(t * 1.4) * 0.04, 0, sway * 0.05)
      body.visible = s !== 9
      bits.forEach((b, i) => (b.rotation.x = 0.35 + Math.sin(t * 1.6 + i) * 0.12 - up * 0.1))
      return
    }
    case 'skinner': {
      // Upside down while it is on the ceiling.
      const size = m.root.children[0]
      size.rotation.z += ((o.high ? Math.PI : 0) - size.rotation.z) * Math.min(1, k * 0.7)
      size.position.y += ((o.high ? 0.32 : 0) - size.position.y) * Math.min(1, k * 0.7)
      limbs.forEach((l, i) => {
        const p = ph * 1.9 + (i === 0 || i === 3 ? 0 : Math.PI)
        ease(
          l.rotation,
          0,
          (i % 2 ? 1 : -1) * Math.sin(p) * 0.5 * run,
          (i % 2 ? 1 : -1) * Math.max(0, Math.cos(p)) * 0.3 * run,
          k,
        )
      })
      body.rotation.x += ((s === roar ? 0.35 : wound * 0.3 - hit * 0.25) - body.rotation.x) * k
      body.rotation.y = Math.sin(ph * 1.9) * 0.1 * run
      return look(s === roar ? 1.1 : 0.7)
    }
  }
}
