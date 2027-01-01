// Separatist hulls: blades, plates and ribs around a red eye.
import type { HullDef } from './ship'
import {
  A,
  B,
  S,
  accent,
  bare,
  base,
  dark,
  glass,
  iron,
  lit,
  pane,
  sec,
  second,
  soot,
  steel,
  type P2,
} from './shipkit'

export const stiletto: HullDef = {
  panels: 0.8,
  scale: 1.5,
  build(y) {
    y.eye = [0, 0.1, -1.05]
    // Round pod with one big iris.
    y.at(0, 0, -0.7, -Math.PI / 2, 0, 0, () =>
      y.lathe(
        [
          [0.62, 1.12],
          [0.98, 0.95],
          [1.28, 0.5],
          [1.36, 0],
          [1.22, -0.7],
          [0.9, -1.35],
          [0.55, -1.9],
        ] as P2[],
        y.lite ? 10 : 20,
        (i, k) =>
          i === 0 ? dark : i === 2 ? (k % 5 === 0 ? S : B) : i === 3 ? S : k % 5 === 0 ? second(0.8) : B,
      ),
    )
    y.at(0, 0, -0.7, -Math.PI / 2, 0, 0, () => {
      y.lathe(
        [
          [0, 1.3],
          [0.4, 1.24],
          [0.66, 1.08],
        ] as P2[],
        y.lite ? 8 : 18,
        0x2a0505,
        { finish: { ...pane, glow: 0.35 } },
      )
      y.lathe(
        [
          [0.17, 1.33],
          [0.24, 1.3],
        ] as P2[],
        y.lite ? 8 : 18,
        0xff2a1a,
        { finish: lit(4) },
      )
    })
    y.fine(() => {
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * 6.283 + 0.39
        y.bar(
          iron,
          [Math.cos(a) * 0.24, Math.sin(a) * 0.24, -2.02],
          [Math.cos(a) * 0.68, Math.sin(a) * 0.68, -1.78],
          0.035,
        )
        y.chip(iron, Math.cos(a) * 1.33, Math.sin(a) * 1.33, -0.35, 0.22, 0.22, 0.7)
      }
      y.greeble(0, 1.1, 0.5, 0.8, 1.6, 22, 0.24, [-0.25, 0, 0])
      y.greeble(0, -1.1, 0.5, 0.8, 1.6, 22, 0.24, [Math.PI + 0.25, 0, 0])
    })
    // Engine block and dorsal spine.
    y.skin(
      [
        sec(0.6, 0, 0.9, 0.5, 0.75, 0.9, 0, 0.5, -0.75, 0, -0.9),
        sec(2.2, 0, 1.0, 0.6, 0.8, 1.05, 0, 0.6, -0.8, 0, -1.0),
        sec(3.6, 0, 0.7, 0.45, 0.6, 0.8, 0, 0.45, -0.6, 0, -0.7),
      ],
      (j, i) => (i ? iron : j % 3 ? B : S),
    )
    y.nozzle(0.42, 0, 4.1, 0.36, 1, { ring: A, petals: true })
    y.nozzle(-0.42, 0, 4.1, 0.36, 1, { ring: A, petals: true })
    y.both((s) => {
      const k = s > 0 ? 0 : 1
      for (const up of [1, -1]) {
        const i = k + (up > 0 ? 0 : 2)
        y.part(i, up > 0 ? 'upper blade' : 'lower blade', [s * 2.7, up * 2.2, -0.4])
        y.on('blade' + i, [s * 1.1, 0, 0.6], i, () => {
          // Arm, then a scythe that sweeps forward past the eye.
          y.skin(
            [
              sec(-0.4, 0, 0.16, 0.5, 0.1, 0.5, -0.1, 0, -0.16),
              sec(1.5, 0, 0.2, 0.5, 0.14, 0.5, -0.14, 0, -0.2),
            ],
            iron,
            { x: s * 1.5 },
          )
          y.at(s * 1.9, 0, 0, 0, 0, up * s * -0.34, () => {
            y.fin(
              [
                [1.9, 0],
                [2.6, up * 1.1],
                [1.7, up * 2.7],
                [-1.2, up * 3.7],
                [-5.6, up * 3.0],
                [-7.0, up * 2.2],
                [-4.6, up * 2.25],
                [-2.4, up * 1.95],
                [-0.9, up * 1.15],
                [-0.7, 0],
              ],
              0.12 * s,
              0.16,
              [s > 0 ? base(0.75) : B, S, s > 0 ? B : base(0.75)],
              { chamfer: 0.05 },
            )
            // Inner black solar plates with ribs.
            y.fin(
              [
                [1.5, up * 0.3],
                [2.05, up * 1.1],
                [1.35, up * 2.35],
                [-1.15, up * 3.2],
                [-4.6, up * 2.75],
                [-2.2, up * 2.3],
                [-0.5, up * 1.35],
                [-0.3, up * 0.3],
              ],
              0.12 * s,
              0.24,
              soot,
              { chamfer: 0.02, finish: { rough: 0.25, metal: 0.5 } },
            )
            y.fine(() => {
              for (const [z0, v0, z1, v1] of [
                [0.6, 0.2, 0.9, 2.5],
                [-0.4, 1.4, -0.6, 3.05],
                [-1.9, 2.2, -2.2, 3.1],
                [1.9, 0.9, -0.5, 1.5],
              ] as const)
                y.bar(A, [0.12 * s, up * v0, z0], [0.12 * s, up * v1, z1], 0.145, {
                  rough: 0.5,
                  metal: 0.3,
                  sides: 4,
                })
            })
            y.fin(
              [
                [-5.0, up * 2.95],
                [-5.6, up * 3.0],
                [-7.0, up * 2.2],
                [-5.3, up * 2.25],
              ],
              0.12 * s,
              0.22,
              A,
              { chamfer: 0.04 },
            )
          })
        })
      }
      y.gun(s * 0.72, -0.72, -1.5, 1.7, 0.08)
    })
    y.leg(0, 0, -0.8, -0.9, 1.5, 0.3)
    y.leg(1, 0.6, -0.7, 2.4, 1.6, 0.32)
    y.leg(2, -0.6, -0.7, 2.4, 1.6, 0.32)
    y.emblems.push({ at: [0, 1.02, 2.1], size: 0.85, rot: [-Math.PI / 2, 0, 0] })
  },
  move(b, k) {
    const a = k.open * 0.2 - k.gear * 0.28
    b.blade0.rotation.z = a
    b.blade1.rotation.z = -a
    b.blade2.rotation.z = -a
    b.blade3.rotation.z = a
  },
}

export const scarab: HullDef = {
  panels: 1.6,
  scale: 3.5,
  build(y) {
    y.eye = [0, 0.6, -14]
    // Belly tub.
    y.skin(
      [
        sec(-15, 0, 0.5, 1.2, 0.3, 1.8, -0.5, 1, -1.2, 0, -1.3),
        sec(-11, 0, 1, 2.8, 0.7, 3.8, -0.6, 2.6, -2.1, 0, -2.3),
        sec(-3, 0, 1, 4.6, 0.7, 5.8, -0.5, 4.2, -2.7, 0, -2.9),
        sec(7, 0, 1, 4.6, 0.7, 5.7, -0.4, 4, -2.5, 0, -2.7),
        sec(14.5, 0, 0.8, 2.6, 0.5, 3.2, -0.2, 2, -1.5, 0, -1.6),
      ],
      (j, i) => (j === 1 ? S : j === 2 ? (i % 2 ? iron : dark) : dark),
    )
    // Overlapping carapace plates, each lower at its front edge than the one before it.
    const shell = y.lite ? 8 : 16
    const plates: [z: number, l: number, w: number, h: number][] = [
      [-11.5, 5.2, 4.0, 2.2],
      [-7.8, 5.4, 5.6, 3.3],
      [-3.6, 6, 6.8, 4.2],
      [1.6, 6.6, 7.1, 4.4],
      [6.9, 6.2, 6.3, 3.7],
      [11.4, 5, 4.7, 2.6],
    ]
    plates.forEach(([z, l, w, h], n) => {
      const half = (k: number, zz: number, lift: number) => ({
        z: zz,
        p: Array.from({ length: shell / 2 + 1 }, (_, i): P2 => {
          const a = (i / (shell / 2)) * (Math.PI / 2)
          return [Math.sin(a) ** 0.8 * w * k, Math.cos(a) ** 0.9 * h * k + lift]
        }).concat([
          [w * k * 0.96, lift - 0.5],
          [0, lift - 0.3],
        ]),
      })
      y.skin(
        [
          half(0.9, z - l / 2, 0.15),
          half(0.99, z - l * 0.32, 0.2),
          half(1, z + l * 0.1, 0.25),
          half(0.97, z + l * 0.45, 0.3),
          half(0.9, z + l * 0.52, 0.3),
        ],
        (j, i) =>
          i === 3
            ? dark
            : j === 0
              ? n % 2
                ? A
                : accent(0.85)
              : j === shell / 2 - 1 && i < 3
                ? S
                : i === 0
                  ? base(0.7)
                  : B,
      )
      y.fine(() => {
        for (const s of [-1, 1]) {
          y.bar(
            iron,
            [s * w * 0.55, h * 0.84 + 0.25, z - l * 0.3],
            [s * w * 0.57, h * 0.83 + 0.3, z + l * 0.4],
            0.12,
          )
          y.chip(0xff3a24, s * w * 0.83, h * 0.56 + 0.3, z, 0.12, 0.1, 1.1, lit(2.4))
        }
      })
    })
    // Head: brow, mandibles, a cluster of eyes around the windshield.
    y.skin(
      [
        sec(-17, 0, 0.3, 0.9, 0.2, 1.3, -0.3, 0.8, -0.8, 0, -0.9),
        sec(-15.4, 0, 1.3, 1.7, 1.0, 2.3, -0.2, 1.5, -1.2, 0, -1.4),
        sec(-12, 0, 2.0, 2.4, 1.6, 3.2, 0, 2.2, -1.3, 0, -1.5),
      ],
      (j, i) => (j === 1 && i === 0 ? glass : j === 0 && i === 0 ? glass : j === 2 ? dark : S),
      { ends: [dark, dark] },
    )
    y.fine(() => {
      for (const s of [-1, 1]) {
        for (const [x, v, z, r] of [
          [1.35, 0.55, -16.1, 0.5],
          [1.85, 0.25, -15.6, 0.38],
          [1.6, -0.2, -16, 0.3],
          [2.2, 0.55, -14.9, 0.3],
        ] as const) {
          y.ball(0x1a0403, s * x, v, z, r * 1.5, r * 1.5, r * 1.5, pane)
          y.ball(0xff2f1c, s * x * 1.02, v + 0.03, z - r * 0.45, r * 0.9, r * 0.9, r * 0.9, lit(2.6))
        }
        y.bar(dark, [s * 0.35, 0.4, -17], [s * 0.5, 1.7, -15.4], 0.08)
      }
      y.greeble(0, -2.8, 1, 6, 14, 70, 0.6, [Math.PI, 0, 0])
    })
    y.both((s) => {
      const k = s > 0 ? 0 : 1
      y.part(k, 'mandible', [s * 2.2, -0.5, -17.5])
      y.on('jaw' + k, [s * 2.4, -0.5, -14.4], k, () => {
        y.plate(
          [
            [s * 1.6, -14],
            [s * 3.3, -14.4],
            [s * 3.7, -16.4],
            [s * 2.6, -18.8],
            [s * 0.9, -19.9],
            [s * 1.9, -18],
            [s * 2.3, -16.2],
          ],
          -0.85,
          -0.2,
          [B, base(0.7), dark],
          { chamfer: 0.16 },
        )
        y.plate(
          [
            [s * 2.5, -18.5],
            [s * 0.9, -19.9],
            [s * 1.7, -18.2],
          ],
          -0.9,
          -0.15,
          A,
          { chamfer: 0.1 },
        )
      })
      // Six folded legs that reach down to land.
      for (const [n, z] of [
        [0, -6.5],
        [1, 0.5],
        [2, 7.5],
      ] as const)
        y.on('leg' + (k * 3 + n), [s * 5.4, -0.6, z], -1, () => {
          y.bar(iron, [s * 5, -0.6, z], [s * 7.6, 0.5, z + 0.3], 0.34)
          y.box(B, s * 6.6, 0.45, z + 0.2, 2.2, 0.4, 0.9)
          y.bar(iron, [s * 7.6, 0.5, z + 0.3], [s * 8.5, -2.2, z + 0.6], 0.26)
          y.fine(() => {
            y.ball(dark, s * 7.6, 0.5, z + 0.3, 0.95, 0.95, 0.95, bare)
            y.bar(steel, [s * 8.5, -2.2, z + 0.6], [s * 8.2, -3.5, z + 0.5], 0.14)
          })
        })
      // Wing cases hide the side engines.
      y.part(2 + k, 'wing case', [s * 7, 1.2, 9])
      y.on('case' + k, [s * 5, 1.4, 4], 2 + k, () => {
        y.plate(
          [
            [s * 5.0, 1],
            [s * 8.2, 2.6],
            [s * 9.6, 7.5],
            [s * 9, 14.5],
            [s * 7.6, 16.4],
            [s * 6.4, 12],
            [s * 4.6, 10],
          ],
          0.7,
          1.35,
          [B, S, dark],
          { chamfer: 0.2 },
        )
        y.plate(
          [
            [s * 8.5, 4],
            [s * 9.62, 7.5],
            [s * 9, 14.5],
            [s * 7.6, 16.4],
            [s * 8.4, 9],
          ],
          0.66,
          1.4,
          A,
          { chamfer: 0.1 },
        )
        y.rod(iron, s * 7, 0.2, 10.4, 1.05, 5)
        y.fine(() => {
          for (let i = 0; i < 5; i++) y.rod(i % 2 ? steel : dark, s * 7, 0.2, 8.3 + i * 0.8, 1.14, 0.26)
        })
        y.nozzle(s * 7, 0.2, 14.4, 0.95, 1.8, { ring: A })
      })
      y.gun(s * 2.9, -1.3, -12, 4.2, 0.2)
    })
    y.nozzle(1.25, -0.2, 16.2, 1.0, 1.8, { ring: S })
    y.nozzle(-1.25, -0.2, 16.2, 1.0, 1.8, { ring: S })
    y.turret(0, 0, 4.7, 1.6, 1.15, 1)
    y.turret(1, 0, -2.9, -2, 1.05, -1)
    y.leg(0, 0, -2.2, -9, 2, 0.9)
    y.emblems.push({ at: [0, 3.05, 8.6], size: 2.2, rot: [-Math.PI / 2 + 0.12, 0, 0] })
  },
  move(b, k) {
    b.jaw0.rotation.y = -k.open * 0.22
    b.jaw1.rotation.y = k.open * 0.22
    for (let i = 0; i < 6; i++)
      b['leg' + i].rotation.z = (i < 3 ? -1 : 1) * (k.gear * 0.34 - (1 - k.gear) * 0.5 - 0.1)
  },
}

export const harrow: HullDef = {
  panels: 2.6,
  scale: 7,
  build(y) {
    y.eye = [0, 9, 4]
    // Spine.
    y.skin(
      [
        sec(-10, 0, 2.2, 1.2, 1.9, 4.4, 0, 2.4, -2.4, 0, -2.8),
        sec(-3, 0, 4.2, 2.2, 3.6, 7.2, 0.2, 4, -3.6, 0, -4.4),
        sec(14, 0, 4.6, 2.5, 4.0, 7.6, 0.3, 4.2, -3.8, 0, -4.8),
        sec(27, 0, 4.0, 2.2, 3.4, 6.6, 0.3, 3.8, -3.2, 0, -4),
        sec(35, 0, 3, 1.8, 2.5, 5.2, 0.3, 3, -2.4, 0, -3),
      ],
      (j, i) => (j === 0 ? S : j === 1 ? (i === 1 ? B : base(0.9)) : j === 2 ? base(0.75) : dark),
    )
    y.both((s) => {
      const k = s > 0 ? 0 : 1
      // Split prow: two long tines that hook inward.
      y.part(k, 'prow tine', [s * 5, 0, -24])
      y.on('tine' + k, [s * 4, 0, -6], k, () => {
        y.plate(
          [
            [s * 2.6, -3],
            [s * 8.4, -5],
            [s * 9.2, -14],
            [s * 7.8, -28],
            [s * 4.6, -39],
            [s * 2.0, -42.5],
            [s * 3.4, -36],
            [s * 4.8, -26],
            [s * 4.5, -14],
            [s * 2.6, -9],
          ],
          -1.5,
          1.5,
          [B, base(0.7), dark],
          { chamfer: 0.9 },
        )
        y.plate(
          [
            [s * 6.6, -6],
            [s * 8.5, -7],
            [s * 9.25, -14],
            [s * 7.85, -28],
            [s * 4.65, -38.9],
            [s * 6, -27],
            [s * 7, -14],
          ],
          -1.0,
          1.75,
          [S, S, S],
          { chamfer: 0.4 },
        )
        y.plate(
          [
            [s * 4.9, -35],
            [s * 4.65, -39],
            [s * 2.0, -42.6],
            [s * 3.3, -36.8],
          ],
          -1.56,
          1.56,
          A,
          { chamfer: 0.9 },
        )
        y.fine(() => {
          y.greeble(s * 5.6, 1.45, -16, 1.6, 18, 60, 0.7)
          y.greeble(s * 6, -1.45, -16, 3, 18, 40, 0.8, [Math.PI, 0, 0])
          for (let i = 0; i < 9; i++) {
            y.chip(0xff3a24, s * (4.62 + Math.sin(i * 0.5) * 0.12), 0, -11 - i * 2.6, 0.2, 0.5, 1.4, lit(2.6))
            y.box(iron, s * (4.75 - Math.max(0, i - 6) * 0.35), 0, -12.3 - i * 2.6, 0.8, 2.2, 0.5, bare)
          }
        })
        y.gun(s * 7.9, 0, -22, 8, 0.32)
        y.gun(s * 7.0, -1.9, -18, 7, 0.32)
      })
      // Ribs along the flank.
      for (let i = 0; i < (y.lite ? 3 : 6); i++) {
        const z = -1 + i * (y.lite ? 12 : 5.6),
          q = 1 - Math.abs(i - 2.5) * 0.06
        y.at(s * 6.4, 0, z, 0, s * -0.2, 0, () => {
          y.plate(
            [
              [0, -1.1],
              [s * 4.6 * q, 0.9],
              [s * 5.4 * q, 3.4],
              [s * 3.6 * q, 2.6],
              [0, 1.1],
            ],
            -0.5,
            0.6,
            [B, S, dark],
            { chamfer: 0.2 },
          )
          y.fine(() => y.chip(0xff3a24, s * 4.9 * q, 0.05, 2.2, 0.3, 0.25, 0.9, lit(2.2)))
        })
      }
      // Rear sails, one up and one down on each side.
      y.part(2 + k, 'sail', [s * 6.5, 8, 30])
      y.on('sail' + k, [s * 3, 2, 26], 2 + k, () => {
        y.at(s * 3, 2, 27, 0, 0, s * -0.5, () => {
          y.fin(
            [
              [-6, 0],
              [2, 11],
              [12, 16.5],
              [13.4, 15.2],
              [9, 7],
              [8, 0],
            ],
            0,
            0.7,
            [B, base(0.7), B],
            { chamfer: 0.25 },
          )
          y.fin(
            [
              [4.6, 12.6],
              [12, 16.6],
              [13.5, 15.2],
              [11.3, 11.2],
            ],
            0,
            0.84,
            A,
            { chamfer: 0.2 },
          )
          y.fine(() => {
            for (let i = 0; i < 4; i++)
              y.bar(iron, [0, 0.5, -3 + i * 3], [0, 9 + i * 1.6, 3.4 + i * 2.1], 0.5, { ...bare, sides: 4 })
          })
        })
        y.at(s * 3.4, -2, 27, 0, 0, s * (Math.PI + 0.7), () =>
          y.fin(
            [
              [-4, 0],
              [3, 6],
              [9, 8.5],
              [8, 3],
              [7, 0],
            ],
            0,
            0.6,
            [base(0.8), S, base(0.8)],
            { chamfer: 0.2 },
          ),
        )
      })
    })
    // Energy trap between the tines.
    y.at(0, 0, -8.6, Math.PI / 2, 0, 0, () =>
      y.lathe(
        [
          [0, 1.1],
          [1.1, 0.7],
          [1.5, 0],
        ] as P2[],
        y.lite ? 6 : 14,
        0xff4a30,
        { finish: lit(1.8) },
      ),
    )
    // Bridge tower with a slit window.
    y.skin(
      [
        sec(-1, 0, 4, 1.8, 4, 2.2, 3.4, 0, 3),
        sec(1.2, 0, 9.8, 2.2, 9.5, 2.9, 7.9, 0, 4),
        sec(5, 0, 10.6, 2.6, 10.2, 3.5, 8.2, 0, 4),
        sec(12, 0, 9.6, 2.2, 9.2, 3, 6.4, 0, 4),
        sec(16, 0, 4.6, 1.8, 4.5, 2.4, 3.8, 0, 3),
      ],
      (j, i) => (j === 0 && i === 2 ? A : j === 1 ? S : B),
    )
    y.skin(
      [
        sec(0.05, 0, 9.05, 2.0, 8.9, 2.6, 8.3, 0, 8),
        sec(1.5, 0, 9.75, 2.34, 9.5, 3.0, 8.6, 0, 8),
        sec(4, 0, 10, 2.5, 9.6, 3.4, 8.6, 0, 8),
      ],
      (j) => (j === 1 ? glass : S),
      { finish: pane },
    )
    y.fine(() => {
      y.chip(0xff4a30, 0, 8.2, 0.3, 4.2, 0.12, 0.2, lit(2.4))
      y.bar(steel, [0, 10.4, 7], [0, 17, 9], 0.12)
      y.bar(steel, [1.3, 10, 8], [1.3, 14, 9], 0.08)
      y.greeble(0, 4.5, 21, 4, 9, 50, 0.8)
      y.greeble(0, -4.6, 12, 5, 26, 90, 0.9, [Math.PI, 0, 0])
      for (let i = 0; i < 7; i++)
        y.fin(
          [
            [-1.2, 0],
            [0.9, 2.6 - i * 0.2],
            [1.6, 2.5 - i * 0.2],
            [1.4, 0],
          ].map(([z, v]): P2 => [z + 18 + i * 2.5, v + 4]),
          0,
          0.3,
          S,
        )
      for (const s of [-1, 1])
        y.windows(s * 5.9, 1.9, 0, s * 0.04, 0, 1.15, 20, 0.4, 0.14, 0.5, 0xff6a4a, 0.35)
    })
    for (const [x, v, r] of [
      [0, 0.4, 2.5],
      [4, 1.2, 1.4],
      [-4, 1.2, 1.4],
      [3.2, -2, 1.2],
      [-3.2, -2, 1.2],
    ] as const)
      y.nozzle(x, v, 39, r, 5, { ring: S, petals: r > 2 })
    y.turret(0, 0, 4.9, 18, 1.5, 1)
    y.turret(1, 0, -4.6, 2, 1.5, -1)
    y.turret(2, 6.6, 2.2, 8, 1.3, 1)
    y.turret(3, -6.6, 2.2, 8, 1.3, 1)
    y.leg(0, 0, -4, -3, 4.6, 1.4)
    y.leg(1, 3.6, -3.6, 24, 5, 1.5)
    y.leg(2, -3.6, -3.6, 24, 5, 1.5)
    y.emblems.push(
      { at: [4.9, 2.65, 2.5], size: 3, rot: [-Math.PI / 2, 0.62, 0] },
      { at: [-4.9, 2.65, 2.5], size: 3, rot: [-Math.PI / 2, -0.62, 0] },
    )
  },
  move(b, k) {
    b.tine0.rotation.y = -k.open * 0.06
    b.tine1.rotation.y = k.open * 0.06
  },
}
