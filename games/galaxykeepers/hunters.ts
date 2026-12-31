// The warning for each attack is part of the silhouette, even in the fog.
import { joint, part, type Monster } from './models'
import { loft, sweep } from './sculpt'

const bark = 0x201d18,
  bone = 0xbcb298,
  hollow = 0x080908,
  eyes = 0xffd59a
const dry = { rough: 0.88, seg: 7, sub: 3 }
const glass = { rough: 0.12, metal: 0.46, sides: 5, plain: true }

export function makeHunter(m: Monster) {
  const { body } = m
  if (m.kind === 'hart') {
    body.position.y = 1.54
    part(m, body, 'hart/rack', (c) => {
      c.ball(bark, 0, 0, 0, 0.68, 0.74, 1.7, dry)
      sweep(
        c,
        [
          [0, 0, -0.43],
          [0, 0.28, -0.65],
          [0, 0.83, -0.88],
        ],
        [0.32, 0.23, 0.12],
        bark,
        dry,
      )
      for (const side of [-1, 1])
        for (let i = 0; i < 6; i++) {
          const z = 0.38 - i * 0.16
          sweep(
            c,
            [
              [0, 0.33, z],
              [side * 0.33, 0.1, z],
              [side * 0.31, -0.26, z + 0.06],
            ],
            [0.025, 0.024, 0.004],
            0x776b52,
            dry,
          )
        }
    })
    m.head = joint(body, 0, 0.8, -0.84)
    part(m, m.head, 'hart/head', (c) => {
      loft(
        c,
        [
          { y: -0.36, w: 0.064, d: 0.07, z: -0.225 },
          { y: -0.12, w: 0.11, d: 0.16, z: -0.11 },
          { y: 0.085, w: 0.178, d: 0.22 },
          { y: 0.22, w: 0.065, d: 0.095, z: 0.02 },
        ],
        { color: bone, rough: 0.8 },
      )
      for (const s of [-1, 1]) {
        c.ball(hollow, s * 0.113, 0.03, -0.159, 0.114, 0.155, 0.09)
        c.ball(eyes, s * 0.118, 0.03, -0.2, 0.035, 0.046, 0.025, { glow: 3 })
        c.ball(hollow, s * 0.04, -0.28, -0.28, 0.038, 0.105, 0.046)
        sweep(
          c,
          [
            [s * 0.08, 0.14, 0],
            [s * 0.27, 0.41, 0.1],
            [s * 0.83, 0.79, 0.07],
            [s * 0.98, 1.24, -0.04],
          ],
          [0.065, 0.058, 0.032, 0.001],
          bone,
          dry,
        )
        for (let i = 0; i < 3; i++) {
          const x = s * (0.26 + 0.23 * i),
            y = 0.41 + 0.15 * i
          sweep(
            c,
            [
              [x, y, 0.07],
              [x - s * 0.05, y + 0.21, 0.07],
              [x + s * 0.1, y + 0.51, -0.15 - i * 0.04],
            ],
            [0.035, 0.02, 0.001],
            bone,
            dry,
          )
        }
      }
    })
    for (const z of [-1, 1])
      for (const s of [-1, 1]) {
        const leg = joint(body, s * 0.175, 0, z * 0.5)
        part(m, leg, 'hart/leg' + z, (c) => {
          sweep(
            c,
            [
              [0, 0, 0],
              [0, -0.48, z * 0.17],
              [0, -0.85, -z * 0.08],
              [0, -1.46, 0],
            ],
            [0.135, 0.06, 0.048, 0.025],
            bark,
            dry,
          )
          c.limb(hollow, [0, -1.4, 0], [0, -1.53, -0.075], 0.06, 0.04)
        })
        m.limbs.push(leg)
      }
  } else if (m.kind === 'widow') {
    body.position.y = 0.55
    part(m, body, 'widow/shell', (c) => {
      c.gem(0x20433f, 0, 0.1, 0.34, 0.66, 0.69, 1.04, glass)
      c.gem(0x0b1716, 0, 0, -0.15, 0.58, 0.5, 0.54, glass)
      for (let i = 0; i < 6; i++)
        c.gem(0x6d9a93, 0, 0.31 + i * 0.028, i * 0.145 - 0.06, 0.09, 0.48, 0.18, {
          ...glass,
          rot: [0.55, 0, 0],
        })
    })
    m.head = joint(body, 0, 0.08, -0.4)
    part(m, m.head, 'widow/face', (c) => {
      c.gem(0x386961, 0, 0, 0, 0.52, 0.45, 0.38, glass)
      for (const s of [-1, 1]) {
        for (let i = 0; i < 3; i++)
          c.ball(0xb4ffc8, s * (i + 1) * 0.053, 0.105 - i * 0.035, -0.15, 0.048, 0.065, 0.06, { glow: 2 })
        sweep(
          c,
          [
            [s * 0.12, -0.04, -0.07],
            [s * 0.17, -0.22, -0.16],
            [s * 0.04, -0.36, -0.25],
          ],
          [0.06, 0.038, 0.001],
          0xb7d6c8,
          glass,
        )
      }
    })
    for (let i = 0; i < 4; i++)
      for (const side of [-1, 1]) {
        const leg = joint(body, side * 0.2, 0, (i - 1.5) * 0.16)
        const end = (i - 1.5) * 0.68
        part(m, leg, 'widow/leg' + i + side, (c) => {
          c.limb(0x173430, [0, 0, 0], [side * 0.62, 0.56, end * 0.56], 0.085, 0.064, glass)
          c.limb(0x52786e, [side * 0.62, 0.56, end * 0.56], [side * 0.96, -0.55, end], 0.07, 0.008, glass)
        })
        m.limbs.push(leg)
      }
  } else {
    body.position.y = 1.25
    part(m, body, 'bearer/cloak', (c) => {
      loft(
        c,
        [
          { y: -1.18, w: 0.46, d: 0.39 },
          { y: -0.48, w: 0.29, d: 0.28 },
          { y: 0.12, w: 0.24, d: 0.19 },
          { y: 0.56, w: 0.44, d: 0.23 },
          { y: 0.67, w: 0.19, d: 0.16 },
        ],
        { color: 0x1a1f1e, rough: 1, bump: (a, y) => Math.sin(a * 15) * 0.028 * (1 - y) },
      )
      for (let i = 0; i < 9; i++) {
        const x = (i - 4) * 0.093
        c.limb(0x665943, [x, 0.52, 0.18], [x * 1.7, 0.9 + Math.abs(x), 0.3], 0.044, 0.006, dry)
      }
    })
    m.head = joint(body, 0, 0.7, -0.1)
    part(m, m.head, 'bearer/bell', (c) => {
      loft(
        c,
        [
          { y: -0.12, w: 0.245, d: 0.235 },
          { y: 0, w: 0.165, d: 0.165 },
          { y: 0.35, w: 0.138, d: 0.134 },
          { y: 0.49, w: 0.06, d: 0.056 },
        ],
        { color: 0x594331, rough: 0.4, metal: 0.6 },
      )
      c.ball(hollow, 0, 0.1, -0.15, 0.2, 0.22, 0.045)
      c.ball(eyes, 0, 0.12, -0.176, 0.037, 0.144, 0.015, { glow: 2 })
      c.ring(0x89734e, 0, -0.11, 0, 0.235, 0.021, { rot: [Math.PI / 2, 0, 0] })
      for (let i = -3; i <= 3; i++)
        c.limb(
          bone,
          [i * 0.053, -0.11, -0.175],
          [i * 0.048, -0.35 - Math.cos(i) * 0.06, -0.192],
          0.022,
          0.005,
        )
    })
    for (const s of [-1, 1]) {
      const arm = joint(body, s * 0.39, 0.5, 0)
      part(m, arm, 'bearer/arm' + s, (c) => {
        sweep(
          c,
          [
            [0, 0, 0],
            [s * 0.17, -0.76, 0.15],
            [s * 0.135, -1.29, -0.21],
          ],
          [0.125, 0.072, 0.04],
          0x39362d,
          dry,
        )
        for (let i = 0; i < 4; i++) {
          const x = s * (0.064 + i * 0.043)
          sweep(
            c,
            [
              [s * 0.13, -1.23, -0.17],
              [x, -1.45, -0.31],
              [x, -1.6, -0.48],
            ],
            [0.032, 0.024, 0.004],
            bone,
            dry,
          )
        }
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
    head.rotation.z = Math.sin(t * 0.85) * 0.12
    limbs.forEach(
      (leg, i) => (leg.rotation.x = Math.sin(phase + (i === 0 || i === 3 ? 0 : Math.PI)) * run * 0.58),
    )
  } else if (m.kind === 'widow') {
    body.position.y = 0.55 + Math.sin(phase * 4) * run * 0.048 - wind * 0.19 + hit * 0.11
    head.rotation.x = 0.42 * wind - hit * 0.6
    limbs.forEach((leg, i) => {
      const p = phase * 1.75 + Math.floor(i / 2) * 1.35 + (i % 2) * Math.PI
      leg.rotation.y = 0.34 * Math.cos(p) * run
      leg.rotation.z = (i % 2 ? 1 : -1) * (Math.max(0, Math.sin(p)) * run * 0.35 + wind * 0.47)
    })
  } else {
    body.position.y = 1.25 + Math.sin(t * 2.1) * 0.04
    head.rotation.z = Math.sin(phase * 0.85) * 0.36
    head.rotation.y = chase ? 0 : Math.sin(t * 0.95) * 0.7
    limbs.forEach(
      (arm, i) =>
        (arm.rotation.x +=
          (Math.sin(phase + i * Math.PI) * run * 0.34 + wind * 1.62 - hit * 0.26 - arm.rotation.x) * k),
    )
  }
}
