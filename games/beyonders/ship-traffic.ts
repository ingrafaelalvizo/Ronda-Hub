// Freighters, pirates, a liner and the two capital ships.
import type { HullDef } from './ship'
import {
  A,
  B,
  S,
  Yard,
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

export const hauler: HullDef = {
  panels: 2,
  scale: 5,
  build(y) {
    y.eye = [0, 4, -26]
    // Cab.
    y.skin(
      [
        sec(-28.6, 0, 1.2, 1.8, 1, 2.5, -0.6, 1.9, -2.2, 0, -2.4),
        sec(-26, 0, 4.2, 2.7, 3.8, 3.8, -0.4, 2.9, -3.2, 0, -3.4),
        sec(-20, 0, 4.9, 3, 4.5, 4.3, -0.2, 3.3, -3.4, 0, -3.7),
        sec(-16.5, 0, 4.2, 2.6, 3.9, 3.7, 0, 2.8, -3, 0, -3.2),
      ],
      (j, i) =>
        i === 0 && j === 0 ? glass : j === 1 && i === 1 ? A : j === 2 ? base(0.78) : j === 3 ? iron : B,
      { ends: [iron, iron] },
    )
    y.fine(() => {
      for (const s of [-1, 0, 1])
        y.bar(B, [s * 1.1, 1.3, -28.6], [s * 1.7, 4.2 - Math.abs(s) * 0.25, -26.05], 0.13)
      y.chip(0xfff0c8, -1.5, -1.3, -28.62, 0.9, 0.35, 0.2, lit(2.8))
      y.chip(0xfff0c8, 1.5, -1.3, -28.62, 0.9, 0.35, 0.2, lit(2.8))
      y.greeble(0, 4.7, -18.6, 4, 3.6, 30, 0.7)
      y.bar(steel, [2.2, 4.5, -19], [2.2, 8.6, -18.4], 0.09)
      for (const s of [-1, 1])
        y.windows(s * 4.05, 1.2, -24.4, s * 0.06, 0, 1.3, 5, 0.2, 0.5, 0.7, 0xffe2a8, 0)
    })
    // Spine with containers clamped on both sides.
    y.box(iron, 0, 0.4, 0, 2.2, 3.4, 34, bare)
    y.fine(() => {
      for (let i = 0; i < 12; i++) {
        y.box(steel, 0, 0.4, -15 + i * 2.8, 2.9, 4.1, 0.35, bare)
        y.bar(iron, [-1.1, 2.1, -15 + i * 2.8], [1.1, 2.1, -12.2 + i * 2.8], 0.12)
      }
      y.greeble(0, 2.1, 0, 1.6, 30, 70, 0.6)
    })
    const load = [0x9a4a2e, 0x3f6a7c, 0xa88a3c, 0x5c6b46, 0x7c7f86, 0x854338]
    for (let i = 0; i < 6; i++) {
      const s = i % 2 ? 1 : -1,
        z = -9.6 + Math.floor(i / 2) * 9.8
      const draw = () => {
        y.box(load[i], s * 5, 0.2, z, 6.6, 5.8, 9, { rough: 0.7, metal: 0.25, bevel: 0.2 })
        y.fine(() => {
          for (let n = 0; n < 6; n++)
            y.box(load[i], s * 5, 0.2, z - 3.8 + n * 1.52, 6.9, 6.1, 0.35, { rough: 0.75, metal: 0.25 })
          y.box(iron, s * 5, 3.2, z, 1.4, 0.4, 9.3, bare)
          y.box(iron, s * 5, -2.9, z, 1.4, 0.4, 9.3, bare)
          y.chip(0xffc24a, s * 8.48, 2.6, z - 3.4, 0.1, 0.24, 0.6, lit(2.2))
        })
      }
      if (i < 2) {
        y.part(i, 'container', [s * 5, 0.2, z])
        y.on('load' + i, [s * 5, 0.2, z], i, draw)
      } else draw()
    }
    y.skin(
      [
        sec(15.5, 0, 3.4, 3, 3.2, 4, 0, 3, -3, 0, -3.2),
        sec(18, 0, 4.8, 4.6, 4.3, 6.4, 0, 4.4, -3.9, 0, -4.2),
        sec(25, 0, 4.6, 4.4, 4.1, 6.2, 0, 4.2, -3.8, 0, -4),
        sec(26.6, 0, 3.8, 3.8, 3.4, 5.2, 0, 3.5, -3.1, 0, -3.4),
      ],
      (j, i) => (j === 1 && i === 1 ? A : j === 2 ? base(0.75) : j === 3 ? iron : B),
      { ends: [iron, iron] },
    )
    y.both((s) => {
      const k = s > 0 ? 2 : 3
      y.part(k, 'engine', [s * 4, 0, 27])
      y.on('eng' + k, [s * 3.6, 0, 25], k, () => y.nozzle(s * 3.5, 0, 29, 2, 3.6, { ring: S, petals: true }))
    })
    y.nozzle(0, 2, 28.6, 1, 2.6)
    y.fine(() => y.greeble(0, 4.6, 21.5, 6, 6, 46, 0.8))
    y.leg(0, 0, -3, -22, 3, 1.1)
    y.leg(1, 3.2, -3.4, 20, 2.6, 1.2)
    y.leg(2, -3.2, -3.4, 20, 2.6, 1.2)
    y.emblems.push({ at: [0, 4.95, -21.6], size: 3, rot: [-Math.PI / 2 + 0.1, 0, 0] })
  },
}
export const shuttle: HullDef = {
  panels: 1.2,
  scale: 2.4,
  build(y) {
    y.eye = [0, 1.2, -7.6]
    y.skin(
      [
        sec(-10, 0, 0.2, 0.5, 0.1, 0.8, -0.4, 0.5, -0.8, 0, -0.9),
        sec(-8.6, 0, 1.1, 1.1, 0.8, 1.7, -0.3, 1.1, -1.3, 0, -1.45),
        sec(-5.6, 0, 2.2, 1.5, 1.8, 2.3, -0.1, 1.5, -1.6, 0, -1.8),
        sec(2, 0, 2.5, 1.7, 2.1, 2.6, 0, 1.7, -1.7, 0, -1.9),
        sec(6.8, 0, 2, 1.4, 1.7, 2.1, 0, 1.3, -1.2, 0, -1.4),
      ],
      (j, i) => (i === 1 && j < 2 ? glass : i === 0 ? S : j === 1 && i === 3 ? A : j === 2 ? base(0.8) : B),
      { ends: [dark, iron] },
    )
    y.fine(() => {
      for (const s of [-1, 1]) {
        y.bar(B, [s * 1.1, 0.82, -8.6], [s * 1.5, 1.84, -5.6], 0.08)
        y.bar(B, [s * 0.3, 1.1, -8.6], [s * 0.4, 2.2, -5.6], 0.06)
        y.windows(s * 2.25, 1.0, -4.4, s * 0.01, 0, 1, 7, 0.14, 0.42, 0.55, 0xffe2a8, 0.1)
      }
      y.greeble(0, 2.35, 1, 1.4, 5, 24, 0.36)
    })
    y.part(0, 'dorsal wing', [0, 5.4, 3])
    y.on('w0', [0, 2, 2], 0, () => {
      y.fin(
        [
          [-2.4, 2],
          [2.6, 8.4],
          [6, 8.6],
          [5.6, 2],
        ],
        0,
        0.34,
        [B, S, B],
      )
      y.fin(
        [
          [1.5, 7],
          [2.6, 8.44],
          [6.05, 8.65],
          [5.95, 7],
        ],
        0,
        0.44,
        A,
        { chamfer: 0.05 },
      )
    })
    y.both((s) => {
      const k = s > 0 ? 1 : 2
      y.part(k, 'wing', [s * 5, -0.6, 3])
      y.on('w' + k, [s * 2, 0, 2], k, () =>
        y.at(s * 2, -0.1, 2, 0, 0, s * -0.3, () => {
          y.plate(
            [
              [0, -2.6],
              [s * 6.2, 2],
              [s * 6.3, 4.4],
              [0, 3.6],
            ],
            -0.17,
            0.17,
            [B, S, base(0.75)],
          )
          y.plate(
            [
              [s * 5, 1.1],
              [s * 6.2, 2],
              [s * 6.3, 4.4],
              [s * 5, 4.25],
            ],
            -0.22,
            0.22,
            A,
            { chamfer: 0.05 },
          )
        }),
      )
      y.nozzle(s * 1.1, 0.3, 8, 0.8, 1.5, { ring: S })
    })
    y.part(3, 'hatch', [0, -1.4, 6])
    y.leg(0, 0, -1.5, -6, 1.6, 0.5)
    y.leg(1, 1.4, -1.5, 3.4, 1.6, 0.5)
    y.leg(2, -1.4, -1.5, 3.4, 1.6, 0.5)
  },
  move(b, k) {
    b.w1.rotation.z = k.gear * 1.1
    b.w2.rotation.z = -k.gear * 1.1
  },
}
export const raider: HullDef = {
  panels: 0.9,
  scale: 1.5,
  build(y) {
    y.eye = [0.5, 1.2, -2]
    // Shark nose welded to somebody else's engine.
    y.skin(
      [
        sec(-8, 0, 0.1, 0.4, 0, 0.5, -0.3, 0.3, -0.5, 0, -0.55),
        sec(-5.6, 0, 0.9, 0.8, 0.7, 1.2, 0, 0.8, -0.8, 0, -1.2),
        sec(-2, 0, 1.3, 1.0, 1.1, 1.5, 0.1, 1.1, -1.0, 0, -1.3),
        sec(3, 0, 1.2, 1.0, 1.0, 1.4, 0.1, 1, -0.9, 0, -1.1),
        sec(5, 0, 0.9, 0.8, 0.8, 1.1, 0, 0.8, -0.7, 0, -0.9),
      ],
      (j, i) =>
        j === 3 && i < 2
          ? 0xc9c2b0
          : j === 2
            ? S
            : i === 2 && j < 2
              ? iron
              : (i + j) % 3 === 0
                ? second(0.9)
                : B,
      { ends: [dark, iron] },
    )
    y.skin(
      [
        sec(-3.9, 0, 1.0, 0.4, 0.95, 0.6, 0.9, 0, 0.8),
        sec(-2.4, 0, 1.95, 0.5, 1.75, 0.8, 1.2, 0, 0.8),
        sec(-0.8, 0, 1.8, 0.5, 1.7, 0.8, 1.2, 0, 0.8),
      ],
      () => glass,
      { finish: pane },
    )
    y.fine(() => {
      for (const s of [-1, 1]) {
        for (let i = 0; i < 6; i++)
          y.at(s * (0.55 + i * 0.09), -0.72 + i * 0.02, -7 + i * 0.5, 0, 0, s * 0.5, () =>
            y.c.cone(0xe9e2cf, 0, -0.14, 0, 0.16, 0.34, 0.16, { rough: 0.6, rot: [Math.PI, 0, 0], sides: 5 }),
          )
        y.ball(0xff4a22, s * 0.86, 0.34, -6, 0.1, 0.22, 0.42, lit(2.6))
        y.bar(iron, [s * 0.5, 1.72, -2.4], [s * 0.5, 1.68, -0.8], 0.05)
      }
      y.greeble(0, 1.2, 1.6, 1.4, 3.4, 30, 0.34)
      y.box(0x7e3a22, -1.35, 0.5, 1.4, 0.1, 0.9, 1.6, { rough: 0.95 })
    })
    // Uneven wings.
    y.part(0, 'wing', [3.6, 0, 1.6])
    y.on('w0', [1.2, 0.1, 1.2], 0, () => {
      y.plate(
        [
          [1.1, -1.6],
          [3.6, 0.4],
          [6.3, -0.9],
          [6.0, 2],
          [4.2, 3.4],
          [1.1, 3.4],
        ],
        0,
        0.3,
        [S, iron, B],
        { chamfer: 0.08 },
      )
      y.plate(
        [
          [4.9, -0.25],
          [6.35, -0.95],
          [6.05, 2.05],
          [4.7, 3],
        ],
        -0.04,
        0.34,
        A,
        { chamfer: 0.06 },
      )
      y.gun(5.6, -0.3, 1, 4, 0.13)
    })
    y.part(1, 'pod', [-3.6, 0.2, 1.6])
    y.on('w1', [-1.2, 0.1, 1.2], 1, () => {
      y.plate(
        [
          [-1.1, -0.6],
          [-3, -0.2],
          [-3, 2.4],
          [-1.1, 2.8],
        ],
        0,
        0.34,
        [B, iron, iron],
        { chamfer: 0.08 },
      )
      y.rod(S, -3.6, 0.15, 1, 0.75, 5, { rough: 0.5, metal: 0.3 })
      y.fine(() => {
        y.rod(steel, -3.6, 0.15, -0.6, 0.82, 0.3)
        y.rod(A, -3.6, 0.15, 2, 0.82, 0.5)
      })
      y.ball(iron, -3.6, 0.15, -1.5, 1.3, 1.3, 2, bare)
      y.nozzle(-3.6, 0.15, 4.4, 0.66, 1.2, { petals: true })
      y.gun(-3.6, -0.8, -0.4, 3.2, 0.13)
    })
    y.part(2, 'fin', [0, 2.2, 4])
    y.on('fin', [0, 1, 3], 2, () =>
      y.fin(
        [
          [1.4, 0.9],
          [3.6, 3.4],
          [5.6, 3.1],
          [5, 0.7],
        ],
        0,
        0.2,
        [A, iron, A],
      ),
    )
    y.part(3, 'engine cowl', [0, 0, 6])
    y.nozzle(0, 0.05, 7.2, 1.15, 2.2, { ring: 0x7e3a22, petals: true })
  },
}
export const liner: HullDef = {
  panels: 5,
  scale: 16,
  build(y) {
    const n = y.lite ? 10 : 22
    const ring = (z: number, w: number, h: number, lift = 0) => ({
      z,
      p: Array.from({ length: n / 2 + 1 }, (_, i): P2 => [
        Math.sin((i / (n / 2)) * Math.PI) ** 0.86 * w,
        Math.cos((i / (n / 2)) * Math.PI) * h + lift,
      ]),
    })
    // A white whale with bands of windows.
    y.skin(
      [
        ring(-95, 2, 1.5, -2),
        ring(-90, 8, 5.5, -1),
        ring(-78, 15, 10, 1),
        ring(-55, 21, 15, 2),
        ring(-15, 24, 17, 2),
        ring(30, 22, 15.5, 2),
        ring(60, 17, 12, 3),
        ring(80, 12, 9, 4),
        ring(88, 10, 7.5, 4),
      ],
      (j, i) => (i === 0 ? A : j === 5 ? S : j > 7 ? base(0.78) : i === 6 ? S : B),
      { ends: [B, iron] },
    )
    y.fine(() => {
      for (const s of [-1, 1])
        for (let row = 0; row < 5; row++)
          for (let i = 0; i < 46; i++) {
            const z = -70 + i * 3,
              t = 1 - ((z + 12) / 105) ** 2 * (z < -12 ? 1.35 : 0.75),
              a = 0.95 + row * 0.17
            if (y.rand() < 0.22) continue
            y.chip(
              0xffe6b8,
              s * Math.sin(a) ** 0.86 * 24.1 * t,
              Math.cos(a) * 17.1 * t + 2,
              z,
              0.5,
              0.55,
              1.7,
              lit(1.6),
            )
          }
      // Glass promenade on the back.
      for (let i = 0; i < 12; i++)
        y.bar(
          steel,
          [-5, 18.2 - Math.abs(i - 5) * 0.25, -44 + i * 6],
          [5, 18.2 - Math.abs(i - 5) * 0.25, -44 + i * 6],
          0.3,
        )
      y.greeble(0, 15.4, 48, 10, 20, 50, 2)
    })
    y.skin(
      [
        sec(-52, 0, 17, 2, 16.6, 4, 15.6, 0, 14),
        sec(-44, 0, 21.4, 4, 20.4, 7, 17, 0, 14),
        sec(18, 0, 21.6, 4, 20.6, 7, 17, 0, 14),
        sec(28, 0, 17, 2, 16.6, 4, 15.6, 0, 14),
      ],
      0x2b5f74,
      { finish: { ...pane, glow: 0.25 } },
    )
    y.both((s) => {
      const k = s > 0 ? 0 : 1
      y.part(k, 'flipper', [s * 32, -3, 28])
      y.on('f' + k, [s * 18, -2, 25], k, () =>
        y.at(s * 17, -3, 24, 0, 0, s * -0.22, () => {
          y.plate(
            [
              [0, -14],
              [s * 20, 8],
              [s * 26, 24],
              [s * 20, 22],
              [0, 16],
            ],
            -1.2,
            1.2,
            [B, S, base(0.75)],
            { chamfer: 0.6 },
          )
          y.plate(
            [
              [s * 15.5, 3],
              [s * 20, 8],
              [s * 26, 24],
              [s * 20, 22],
            ],
            -1.4,
            1.4,
            A,
            { chamfer: 0.5 },
          )
        }),
      )
      y.part(2 + k, 'tail', [s * 10, 18, 78])
      y.on('t' + k, [s * 6, 10, 74], 2 + k, () =>
        y.at(s * 5, 9, 74, 0, 0, s * -0.55, () =>
          y.fin(
            [
              [-8, 0],
              [8, 17],
              [17, 20],
              [14, 0],
            ],
            0,
            1.4,
            [B, S, B],
            { chamfer: 0.5 },
          ),
        ),
      )
      y.nozzle(s * 5, 5.5, 94, 3.4, 7, { ring: S })
    })
    y.nozzle(0, 0, 94, 2.8, 7, { ring: S })
  },
}
// Long trenches, towers and rows of lit ports on a wide surface.
function city(
  y: Yard,
  x: number,
  v: number,
  z: number,
  w: number,
  d: number,
  n: number,
  size: number,
  rot: [number, number, number],
  light: number,
) {
  y.fine(() => {
    y.greeble(x, v, z, w, d, n, size, rot, [iron, base(0.82), base(0.9), steel, dark])
    y.at(x, v, z, ...rot, () => {
      for (let i = 0; i < n * 0.8; i++)
        y.chip(
          light,
          (y.rand() - 0.5) * w,
          size * (0.05 + y.rand() * 0.3),
          (y.rand() - 0.5) * d,
          0.8,
          0.8,
          1.6,
          lit(1.8),
        )
    })
  })
}
export const citadel: HullDef = {
  panels: 15,
  scale: 50,
  build(y) {
    // Two stacked spearheads with a canyon between them, a hangar mouth and a split bridge.
    y.skin(
      [
        sec(-310, 0, 3, 3, 2, 8, 0, 3, -2, 0, -3),
        sec(-200, 0, 15, 22, 12, 58, 1, 22, -11, 0, -14),
        sec(60, 0, 42, 60, 34, 158, 2, 60, -32, 0, -38),
        sec(225, 0, 46, 70, 37, 168, 2, 66, -34, 0, -42),
        sec(262, 0, 38, 62, 32, 140, 2, 58, -30, 0, -36),
      ],
      (j, i) =>
        j === 2 ? base(0.72) : j === 1 ? (i === 2 ? base(0.94) : B) : j === 3 ? base(0.8) : i === 1 ? A : B,
      { ends: [iron, iron] },
    )
    // Dark side trench.
    y.both((s) => {
      for (const [z0, z1, x0, x1] of [
        [-195, 55, 60, 157],
        [62, 222, 159, 168],
      ] as const) {
        const f = (z: number) => x0 + ((x1 - x0) * (z - z0)) / (z1 - z0)
        y.fine(() => {
          const n = Math.round((z1 - z0) / 6)
          for (let i = 0; i < n; i++) {
            const z = z0 + ((z1 - z0) * (i + 0.5)) / n
            y.chip([iron, steel, dark][i % 3], s * f(z), 1.6, z, 5, 5 + y.rand() * 3, 4)
            if (y.rand() < 0.6)
              y.chip(0xbfe2ff, s * (f(z) + 1.4), 1.6 + y.rand() * 3, z + 1, 3.4, 0.7, 2.2, lit(2))
          }
        })
      }
      // Blue stripe plates and gun decks.
      y.at(0, 0, 0, 0, 0, 0, () => {
        y.plate(
          [
            [s * 34, 70],
            [s * 64, 82],
            [s * 72, 205],
            [s * 40, 215],
          ],
          38,
          46,
          [B, base(0.75), iron],
          { chamfer: 3 },
        )
        y.plate(
          [
            [s * 84, 120],
            [s * 112, 134],
            [s * 116, 196],
            [s * 88, 206],
          ],
          24,
          32,
          [S, base(0.75), iron],
          { chamfer: 2 },
        )
      })
      city(y, s * 52, 46, 140, 24, 110, 110, 9, [0, 0, 0], 0xbfe2ff)
      city(y, s * 104, 22, 30, 40, 90, 70, 8, [0, 0, s * -0.3], 0xbfe2ff)
      city(y, s * 48, 19, -70, 30, 120, 70, 6, [-0.1, 0, s * -0.27], 0xbfe2ff)
      y.relief(s * 92, 24.5, 100, 90, 220, 110, 14, [0.02, 0, s * -0.3])
      y.relief(s * 30, 15, -150, 34, 150, 40, 9, [0.1, 0, s * -0.27])
      const k = s > 0 ? 0 : 1
      y.part(k, 'bridge tower', [s * 24, 96, 196])
      y.on('tower' + k, [s * 24, 46, 196], k, () => {
        y.skin(
          [
            sec(176, 0, 48, 8, 47, 11, 40, 8, 38, 0, 36),
            sec(182, 0, 88, 7, 87, 9, 60, 8, 38, 0, 36),
            sec(206, 0, 92, 7, 91, 9, 60, 8, 38, 0, 36),
            sec(218, 0, 52, 7, 50, 10, 42, 8, 38, 0, 36),
          ],
          (j) => (j === 2 ? iron : B),
          { x: s * 24 },
        )
        y.plate(
          [
            [s * 12, 170],
            [s * 40, 176],
            [s * 42, 206],
            [s * 12, 208],
          ],
          88,
          99,
          [B, base(0.8), iron],
          { chamfer: 3 },
        )
        y.fine(() => {
          for (let i = 0; i < 12; i++)
            y.chip(0xbfe2ff, s * (14 + i * 2.1), 94, 171.4 + i * 0.45, 1.5, 1.6, 1.4, lit(2.6))
          y.bar(steel, [s * 24, 98, 196], [s * 24, 128, 200], 0.9)
        })
      })
    })
    y.skin(
      [
        sec(100, 0, 52, 14, 50, 20, 42, 0, 40),
        sec(118, 0, 62, 15, 59, 22, 42, 0, 40),
        sec(222, 0, 62, 15, 59, 22, 42, 0, 40),
        sec(240, 0, 44, 12, 42, 18, 38, 0, 36),
      ],
      (j, i) => (i === 1 && j === 0 ? A : B),
    )
    city(y, 0, 60, 158, 26, 60, 60, 7, [0, 0, 0], 0xbfe2ff)
    // Hangar mouth in the belly.
    y.box(0x9fd4ff, 0, -41, 40, 46, 3, 74, lit(1.3))
    y.box(iron, 0, -40, 40, 56, 5, 86, bare)
    city(y, 0, -41, 150, 90, 110, 90, 10, [Math.PI, 0, 0], 0xbfe2ff)
    for (let i = 0; i < 8; i++) {
      const s = i % 2 ? 1 : -1,
        n = i >> 1
      y.turret(i, s * (42 + n * 22), 30 + (n === 0 ? 4 : -n * 6.5 + 4), 20 + n * 32, 5.5, 1)
    }
    for (const [x, v, r] of [
      [0, 2, 21],
      [50, 2, 17],
      [-50, 2, 17],
      [92, 2, 12],
      [-92, 2, 12],
    ] as const)
      y.nozzle(x, v, 296, r, 40, { ring: S })
    y.part(2, 'stern plate', [120, 20, 210])
    y.part(3, 'stern plate', [-120, 20, 210])
    y.emblems.push({ at: [0, 30, -38], size: 34, rot: [-Math.PI / 2 + 0.104, 0, 0] })
  },
}
export const leviathan: HullDef = {
  panels: 16,
  scale: 60,
  build(y) {
    // A long black spine, a hooked prow and tall sails like ribs.
    y.skin(
      [
        sec(-350, 0, 6, 4, 3, 7, -8, 4, -18, 0, -22),
        sec(-290, 0, 26, 14, 20, 26, 0, 14, -30, 0, -38),
        sec(-180, 0, 30, 16, 24, 34, 2, 18, -24, 0, -30),
        sec(-60, 0, 40, 24, 32, 56, 4, 30, -34, 0, -42),
        sec(130, 0, 44, 28, 36, 66, 4, 34, -38, 0, -46),
        sec(260, 0, 36, 24, 30, 54, 4, 28, -30, 0, -36),
        sec(310, 0, 26, 18, 22, 42, 2, 22, -22, 0, -28),
      ],
      (j, i) => (j === 0 ? S : j === 1 ? (i === 1 ? A : B) : j === 2 ? base(0.8) : second(0.8)),
      { ends: [iron, iron] },
    )
    // Hook under the prow.
    y.fin(
      [
        [-300, -24],
        [-346, -12],
        [-352, -40],
        [-330, -92],
        [-318, -60],
        [-270, -34],
      ],
      0,
      14,
      [B, S, B],
      { chamfer: 5 },
    )
    y.both((s) => {
      for (let i = 0; i < (y.lite ? 4 : 8); i++) {
        const k = y.lite ? 2 : 1,
          z = -210 + i * 58 * k,
          l = 74 + Math.sin(((i * k + 0.6) / 8) * Math.PI) * 78
        // Ribs sweep out and back, ending in a blade.
        y.at(s * 30, 6, z, 0, s * -0.28, s * (i % 2 ? 0.16 : -0.1), () => {
          y.plate(
            [
              [0, -11],
              [s * l * 0.55, 4],
              [s * l, 34],
              [s * l * 1.1, 62],
              [s * l * 0.86, 46],
              [s * l * 0.5, 22],
              [0, 12],
            ],
            -4,
            4,
            [B, S, second(0.8)],
            { chamfer: 2 },
          )
          y.plate(
            [
              [s * l * 0.86, 24],
              [s * l, 34],
              [s * l * 1.1, 62],
              [s * l * 0.9, 48],
            ],
            -4.6,
            4.6,
            A,
            { chamfer: 2 },
          )
          y.fine(() => {
            for (let n = 0; n < 5; n++)
              y.chip(0xff4a30, s * l * (0.25 + n * 0.13), 4.3, 4 + n * 5.4, 2.4, 1, 1.2, lit(2.4))
            y.greeble(s * l * 0.3, 4, 6, l * 0.4, 14, 12, 6)
          })
        })
      }
      const k = s > 0 ? 0 : 1
      y.part(k, 'great sail', [s * 30, 110, 190])
      y.on('sail' + k, [s * 16, 36, 170], k, () =>
        y.at(s * 14, 34, 160, 0, 0, s * -0.3, () => {
          y.fin(
            [
              [-50, 0],
              [20, 96],
              [110, 150],
              [128, 140],
              [84, 62],
              [76, 0],
            ],
            0,
            7,
            [B, S, B],
            { chamfer: 2.5 },
          )
          y.fin(
            [
              [46, 112],
              [110, 150.5],
              [128.5, 140],
              [104, 97],
            ],
            0,
            8.4,
            A,
            { chamfer: 2 },
          )
          y.fine(() => {
            for (let i = 0; i < 6; i++)
              y.bar(iron, [0, 4, -30 + i * 20], [0, 74 + i * 12, 14 + i * 17], 4.6, { ...bare, sides: 4 })
          })
        }),
      )
      city(y, s * 46, 20, 40, 26, 300, 150, 8, [0, 0, s * -0.72], 0xff6a48)
      y.nozzle(s * 30, 2, 342, 13, 32, { ring: S })
    })
    city(y, 0, 41, 60, 34, 330, 170, 9, [0, 0, 0], 0xff6a48)
    city(y, 0, -42, 60, 40, 330, 120, 11, [Math.PI, 0, 0], 0xff6a48)
    // Bridge: a crown on a stalk.
    y.skin(
      [
        sec(-40, 0, 52, 10, 50, 13, 40, 0, 38),
        sec(-26, 0, 92, 11, 88, 14, 44, 0, 38),
        sec(4, 0, 96, 11, 92, 14, 44, 0, 38),
        sec(30, 0, 54, 10, 52, 13, 42, 0, 38),
      ],
      B,
    )
    y.plate(
      [
        [-34, -18],
        [-18, -46],
        [0, -58],
        [18, -46],
        [34, -18],
        [26, 18],
        [-26, 18],
      ],
      88,
      101,
      [S, B, iron],
      { chamfer: 4 },
    )
    y.fine(() => {
      for (let i = -8; i <= 8; i++)
        y.chip(0xff6a48, i * 2, 94.5, -57 + Math.abs(i) * 1.5, 1.5, 2, 1.5, lit(2.8))
      for (let i = 0; i < 5; i++)
        y.fin(
          [
            [-10 + i * 7, 100],
            [-4 + i * 7, 124 - i * 3],
            [0 + i * 7, 100],
          ],
          (i - 2) * 9,
          1.6,
          S,
        )
    })
    for (let i = 0; i < 8; i++) {
      const s = i % 2 ? 1 : -1
      y.turret(i, s * 40, 30, -120 + (i >> 1) * 92, 5.5, 1)
    }
    y.nozzle(0, 2, 348, 19, 38, { ring: S })
    y.nozzle(0, -24, 338, 9, 28, { ring: S })
    y.part(2, 'rib', [70, 6, 60])
    y.part(3, 'rib', [-70, 6, 60])
    y.fine(() => y.box(soot, 0, 0, 312, 50, 30, 3, bare))
  },
}
