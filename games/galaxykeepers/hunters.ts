// The warning for each attack is part of the silhouette, even in the fog.
import { joint, part, type Monster } from './models'
import { gaze, nerves } from './beasts'
import { mask } from './quiet'
import { glint, blend, hand, knob, loft, mottle, on, ribs, strand, sweep } from './sculpt'

const hollow = 0x060606
const dry = { rough: 0.88, seg: 7, sub: 3 }

type P3 = [number, number, number]

export function makeHunter(m: Monster) {
  const { body } = m
  if (m.kind === 'hart') {
    body.position.y = 1.54
    const hide = mottle(0x2c2822, 0x141110, 0x2a1a1c, 2, 4),
      rib = 0x565040,
      coat = [
        { y: -0.8, w: 0.07, d: 0.09 },
        { y: -0.6, w: 0.18, d: 0.21, z: 0.01 },
        { y: -0.22, w: 0.12, d: 0.13, z: 0.07 },
        { y: 0.16, w: 0.2, d: 0.27, z: -0.02 },
        { y: 0.46, w: 0.18, d: 0.25, z: 0.0 },
        { y: 0.68, w: 0.08, d: 0.11, z: 0.05 },
      ],
      lie: P3 = [-Math.PI / 2, 0, 0]
    part(m, body, 'hart/rack', (c) => {
      // Skin over a rack of bones, with nothing where the belly should be.
      loft(c, coat, { color: hide, rough: 0.8, seg: 22, sub: 5, round: [0.8, 0.5] }, [0, 0, 0], lie)
      ribs(
        c,
        coat,
        { n: 8, from: -0.06, to: 0.5, r: 0.022, color: rib, sag: -0.06, rough: 0.7, off: 0.1 },
        [0, 0, 0],
        lie,
      )
      for (let i = 0; i < 12; i++) {
        const z = 0.72 - i * 0.12
        knob(c, [0, on(coat, Math.PI, -z)[2], z], 0.03, rib, {
          rough: 0.7,
          seg: 6,
          long: [0, 0.02 + (i % 3) * 0.012, 0.01],
        })
      }
      sweep(
        c,
        [
          [0, 0.02, -0.5],
          [0, 0.26, -0.68],
          [0.01, 0.56, -0.74],
          [0, 0.84, -0.86],
        ],
        [0.17, 0.09, 0.07, 0.075],
        (t) => hide(t * 9, t),
        { rough: 0.8, seg: 10, sub: 4 },
      )
    })
    m.head = joint(body, 0, 0.8, -0.84)
    part(m, m.head, 'hart/head', (c) => {
      c.ball(0x2c2822, 0, 0.04, 0.02, 0.24, 0.3, 0.26, { rough: 0.9 })
      c.at(0, -0.1, -0.1, 0.35, 0, 0, () =>
        mask(c, 0.24, 0.56, { eye: 0.14, gap: 0.27, y: 0.14, mouth: [0.3, 0.12] }),
      )
      for (const s of [-1, 1]) {
        const horn = { rough: 0.8, seg: 9, sub: 6 }
        sweep(
          c,
          [
            [s * 0.06, 0.14, 0.02],
            [s * 0.3, 0.42, 0.12],
            [s * 0.36, 0.8, 0.04],
            [s * 0.2, 1.15, -0.04],
          ],
          [0.034, 0.03, 0.022, 0.006],
          0x6b6252,
          horn,
        )
        for (const [y, x, l] of [
          [0.44, 0.31, 0.26],
          [0.66, 0.36, 0.3],
          [0.86, 0.34, 0.22],
        ])
          sweep(
            c,
            [
              [s * x, y, 0.08],
              [s * (x + l * 0.6), y + l * 0.5, 0.02],
              [s * (x + l * 0.65), y + l * 1.1, -0.04],
            ],
            [0.022, 0.017, 0.005],
            0x6b6252,
            horn,
          )
        c.at(s * 0.13, 0.12, 0.04, 0, 0, s * -1.1, () =>
          c.ball(0x2c2822, 0, 0.08, 0, 0.07, 0.22, 0.04, { rough: 0.9 }),
        )
      }
    })
    for (const z of [-1, 1])
      for (const s of [-1, 1]) {
        const leg = joint(body, s * 0.14, 0, z * 0.5)
        part(m, leg, 'hart/leg' + z + s, (c) => {
          sweep(
            c,
            [
              [-s * 0.02, 0.06, 0],
              [0, -0.16, z * 0.05],
              [0, -0.52, z * 0.17],
              [0, -0.9, -z * 0.05],
              [0, z < 0 ? -1.44 : -1.47, 0],
            ],
            [0.1, 0.12, 0.05, 0.046, 0.032, 0.03, 0.022, 0.024],
            (t) => hide(t * 9 + s, t * 1.4),
            { rough: 0.8, seg: 8, sub: 4 },
          )
          knob(c, [0, -0.52, z * 0.18], 0.042, 0x3a342a, { rough: 0.7 })
          // The front ones walk on hands.
          if (z < 0)
            c.at(
              0,
              -1.45,
              0,
              Math.PI / 2 - 0.3,
              0,
              0,
              () =>
                hand(c, -s, {
                  color: 0x3a322a,
                  tip: 0x171311,
                  long: 1.3,
                  spread: 1.4,
                  curl: 0.55,
                  rough: 0.7,
                }),
              1.35,
            )
          else c.limb(hollow, [0, -1.42, 0], [0, -1.51, -0.06], 0.045, 0.035, { rough: 0.5, plain: true })
        })
        m.limbs.push(leg)
      }
  } else {
    body.position.y = 1.25
    const cloth = 0x161817
    part(m, body, 'bearer/cloak', (c) => {
      loft(
        c,
        [
          { y: -1.0, w: 0.4, d: 0.36 },
          { y: -0.48, w: 0.27, d: 0.26 },
          { y: 0.12, w: 0.22, d: 0.18 },
          { y: 0.5, w: 0.37, d: 0.2 },
          { y: 0.64, w: 0.15, d: 0.14 },
        ],
        {
          color: (a, y) => blend(cloth, 0x060707, Math.sin(a * 13 + Math.sin(y * 4) * 2) * 0.5 + 0.3),
          rough: 1,
          seg: 52,
          sub: 5,
          bump: (a, y) => Math.sin(a * 13 + Math.sin(y * 4) * 2) * 0.03 * (0.9 - y),
        },
      )
      for (let i = 0; i < 26; i++) {
        const a = i * 0.2417
        sweep(
          c,
          [
            [Math.sin(a) * 0.35, -0.72, -Math.cos(a) * 0.31],
            [Math.sin(a) * 0.4, -0.98, -Math.cos(a) * 0.36],
            [Math.sin(a) * (0.42 + (i % 3) * 0.02), -1.14 - (i % 4) * 0.03, -Math.cos(a) * 0.38],
          ],
          [0.045, 0.036, 0.004],
          i % 2 ? 0x0d0e0e : 0x1b1d1b,
          { rough: 1, flat: 0.25, seg: 5, sub: 2, up: [Math.sin(a), 0.01, -Math.cos(a)] },
        )
      }
      // The box it carries is not quite shut.
      const wood = 0x2b2019
      c.at(0.05, 0.22, 0.42, -0.08, 0, 0.16, () => {
        c.box(wood, 0, 0, 0, 0.46, 1.42, 0.3, { rough: 0.85, bevel: 0.015 })
        for (const y of [-0.5, 0, 0.5])
          c.box(0x3a3733, 0, y, 0.0, 0.48, 0.04, 0.32, { metal: 0.7, rough: 0.6, bevel: 0.006 })
        c.at(0, 0, 0.19, 0, 0.16, 0.035, () =>
          c.box(0x35281f, 0, 0, 0, 0.49, 1.46, 0.045, { rough: 0.85, bevel: 0.01 }),
        )
        c.at(
          -0.2,
          0.52,
          0.17,
          -0.5,
          1.9,
          1.3,
          () => hand(c, 1, { color: 0x6a6255, tip: 0x2c2522, long: 1.35, spread: 1.1, curl: 1.3 }),
          1.05,
        )
      })
      for (const s of [-1, 1])
        sweep(
          c,
          [
            [s * 0.2, 0.6, 0.3],
            [s * 0.24, 0.62, -0.02],
            [s * 0.16, 0.3, -0.21],
            [s * 0.25, -0.12, -0.04],
            [s * 0.2, -0.2, 0.3],
          ],
          [0.018, 0.02, 0.018, 0.018, 0.016],
          (t) => (Math.sin(t * 120) > 0 ? 0x4a4640 : 0x1a1917),
          { rough: 0.5, metal: 0.7, seg: 5, sub: 6 },
        )
    })
    m.head = joint(body, 0, 0.72, -0.1)
    part(m, m.head, 'bearer/bell', (c) => {
      const bronze = (a: number, y: number) =>
        blend(0x4a3a2a, 0x24352e, Math.sin(a * 4 + y * 22) * 0.4 + Math.sin(a * 9 - y * 31) * 0.3 + 0.35)
      loft(
        c,
        [
          { y: -0.16, w: 0.25, d: 0.24 },
          { y: -0.08, w: 0.2, d: 0.195 },
          { y: 0.08, w: 0.16, d: 0.16 },
          { y: 0.3, w: 0.14, d: 0.137 },
          { y: 0.42, w: 0.085, d: 0.08 },
          { y: 0.46, w: 0.02, d: 0.02 },
        ],
        { color: bronze, rough: 0.55, metal: 0.55, seg: 26, sub: 4 },
      )
      c.ring(0x3a2e22, 0, -0.15, 0, 0.24, 0.016, { rot: [Math.PI / 2, 0, 0], metal: 0.6, rough: 0.5 })
      c.ring(0x3a2e22, 0, 0.5, 0, 0.045, 0.012, { metal: 0.6, rough: 0.5 })
      // A ragged hole in the metal, and something far back in it.
      sweep(
        c,
        [
          [0.0, -0.1, -0.196],
          [-0.02, 0.05, -0.16],
          [0.014, 0.17, -0.146],
          [0.0, 0.27, -0.137],
        ],
        [0.05, 0.085, 0.07, 0.004],
        0x030303,
        { rough: 1, flat: 0.2, seg: 9, sub: 3, up: [0, 0, 1] },
      )
      for (const s of [-1, 1])
        glint(c, [s * 0.03, 0.095 + s * 0.006, -0.166], 0.011, 0x050505, 0xffe2b0, 0.36)
      // Fingers hold the rim from within.
      for (let i = 0; i < 7; i++) {
        const a = (i - 3) * 0.3
        sweep(
          c,
          [
            [Math.sin(a) * 0.2, -0.24, -Math.cos(a) * 0.19],
            [Math.sin(a) * 0.255, -0.19, -Math.cos(a) * 0.25],
            [Math.sin(a) * 0.245, -0.1, -Math.cos(a) * 0.24],
            [Math.sin(a) * 0.21, -0.04 - (i % 3) * 0.02, -Math.cos(a) * 0.205],
          ],
          [0.017, 0.016, 0.014, 0.008],
          (t) => (t > 0.88 ? 0x1c1613 : blend(0x6a6255, 0x3a302c, t * 0.6)),
          { rough: 0.5, seg: 6, sub: 3 },
        )
      }
    })
    for (const s of [-1, 1]) {
      const arm = joint(body, s * 0.34, 0.48, 0)
      part(m, arm, 'bearer/arm' + s, (c) => {
        sweep(
          c,
          [
            [-s * 0.06, 0.03, 0],
            [s * 0.05, -0.2, 0.02],
            [s * 0.13, -0.66, 0.1],
          ],
          [0.1, 0.11, 0.085, 0.12],
          (t) => blend(cloth, 0x060707, Math.sin(t * 30) * 0.4 + 0.4),
          { rough: 1, seg: 9, sub: 4 },
        )
        for (let i = 0; i < 7; i++)
          strand(
            c,
            [s * 0.13 + Math.cos(i * 0.9) * 0.09, -0.62, 0.1 + Math.sin(i * 0.9) * 0.09],
            0.24 + (i % 3) * 0.12,
            [Math.cos(i * 0.9) * 0.02, Math.sin(i * 0.9) * 0.02],
            0.028,
            0x0d0e0e,
            i,
          )
        sweep(
          c,
          [
            [s * 0.13, -0.6, 0.1],
            [s * 0.15, -0.86, 0.06],
            [s * 0.13, -1.16, -0.06],
          ],
          [0.04, 0.036, 0.025, 0.028],
          (t) => blend(0x6a6255, 0x3a302c, Math.sin(t * 9) * 0.3 + 0.3),
          { rough: 0.5, seg: 8, sub: 4 },
        )
        c.at(
          s * 0.13,
          -1.16,
          -0.06,
          0.25,
          0,
          0,
          () =>
            hand(c, -s, { color: 0x6a6255, tip: 0x2c2522, long: 1.9, spread: 1.2, curl: 0.7, rough: 0.5 }),
          1.5,
        )
      })
      m.limbs.push(arm)
    }
  }
}

export function moveHunter(
  m: Monster,
  phase: number,
  run: number,
  wind: number,
  hit: number,
  t: number,
  chase: boolean,
  k: number,
) {
  const { body, head, limbs } = m
  if (m.kind === 'hart') {
    body.position.y = 1.54 + Math.abs(Math.sin(phase)) * run * 0.073
    head.rotation.x += ((chase && run < 0.2 ? -0.48 : -wind * 0.82 + hit * 0.32) - head.rotation.x) * k
    const [jx, jy] = nerves(m, t, 4),
      face = gaze(head, 1.1, 0.5, 34)
    // Perfectly still, apart from the face that turns with you.
    head.rotation.y += ((face?.[0] ?? 0) - head.rotation.y) * k * 0.25
    head.rotation.z += (jx * 0.3 - head.rotation.z) * Math.min(1, k * 2)
    limbs.forEach(
      (leg, i) => (leg.rotation.x = Math.sin(phase + (i === 0 || i === 3 ? 0 : Math.PI)) * run * 0.58),
    )
  } else {
    body.position.y = 1.25 + Math.sin(t * 2.1) * 0.04
    const [jx, jy] = nerves(m, t, 3.2)
    // The bell swings on its own weight. What looks out of it does not blink.
    head.rotation.z = Math.sin(phase * 0.85) * 0.2 + jy * 0.14
    head.rotation.x = Math.cos(phase * 0.85) * 0.09 - wind * 0.3
    head.rotation.y +=
      ((chase ? (gaze(head, 0.7, 0.3, 24)?.[0] ?? 0) : jx * 0.9) - head.rotation.y) * Math.min(1, k * 1.5)
    limbs.forEach(
      (arm, i) =>
        (arm.rotation.x +=
          (Math.sin(phase + i * Math.PI) * run * 0.34 + wind * 1.62 - hit * 0.26 - arm.rotation.x) * k),
    )
  }
}
