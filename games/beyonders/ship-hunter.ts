// Bounty hunter hulls: bare metal, odd shapes, a patch on every scar.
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
  rubber,
  sec,
  second,
  soot,
  steel,
  type P2,
} from './shipkit'

export const jackal: HullDef = {
  panels: 1.1,
  scale: 2,
  stands: true,
  build(y) {
    y.eye = [0, 2.05, -4.3]
    const n = y.lite ? 10 : 22
    // A tall skirt of engines that narrows into a blunt head. Turned around z and squashed.
    const ring = (z: number, w: number, h: number, lift = 0) => ({
      z,
      p: Array.from({ length: n / 2 + 1 }, (_, i): P2 => {
        const a = (i / (n / 2)) * Math.PI
        return [Math.sin(a) * w, Math.cos(a) * h + lift]
      }),
    })
    y.skin(
      [
        ring(-8.6, 0.7, 0.5, 0.5),
        ring(-7.4, 1.5, 1.1, 0.45),
        ring(-4.8, 2.0, 1.6, 0.35),
        ring(-1.2, 2.4, 2.0, 0.15),
        ring(2.6, 3.3, 2.5, 0),
        ring(5.6, 4.9, 3.4, 0),
        ring(7, 5.5, 3.8, 0),
        ring(8.3, 5.3, 3.6, 0),
      ],
      (j, i) =>
        i === 6
          ? iron
          : i === 5
            ? j % 4 === 1
              ? S
              : B
            : i === 4
              ? j % 5 === 2
                ? accent(0.9)
                : B
              : i === 3
                ? j < 2 || j > n / 2 - 3
                  ? A
                  : B
                : i === 1 && j < 3
                  ? S
                  : i === 0
                    ? dark
                    : j > n / 2 - 4
                      ? base(0.75)
                      : B,
      { ends: [iron, iron] },
    )
    // Bubble cockpit on the brow.
    y.skin(
      [
        sec(-6.9, 0, 1.55, 0.5, 1.5, 0.8, 1.25, 0, 1),
        sec(-5.9, 0, 2.55, 0.66, 2.35, 1.15, 1.4, 0, 1),
        sec(-4.4, 0, 2.95, 0.72, 2.7, 1.3, 1.5, 0, 1),
        sec(-3.1, 0, 2.8, 0.66, 2.6, 1.2, 1.5, 0, 1),
        sec(-1.9, 0, 2.1, 0.5, 2, 0.9, 1.6, 0, 1),
      ],
      (_j, i) => (i === 3 ? S : glass),
      { finish: pane },
    )
    y.fine(() => {
      for (const s of [-1, 1]) {
        y.bar(S, [s * 0.5, 1.52, -6.9], [s * 0.67, 2.38, -5.9], 0.05)
        y.bar(S, [s * 0.67, 2.38, -5.9], [s * 0.73, 2.72, -4.4], 0.05)
        y.bar(S, [s * 0.73, 2.72, -4.4], [s * 0.67, 2.62, -3.1], 0.05)
        y.bar(S, [s * 1.16, 1.42, -5.9], [s * 0.67, 2.38, -5.9], 0.05)
        y.bar(S, [s * 1.31, 1.52, -4.4], [s * 0.73, 2.72, -4.4], 0.05)
        y.bar(S, [s * 1.21, 1.52, -3.1], [s * 0.67, 2.62, -3.1], 0.05)
        // Cargo ribs and pipes on the flanks.
        for (let i = 0; i < 5; i++)
          y.box(iron, s * (2.15 + i * 0.28), -0.5, -1.6 + i * 1.25, 0.5, 2.2, 0.35, bare)
        y.bar(steel, [s * 1.7, -1.1, -5], [s * 4.1, -1.9, 4.4], 0.14)
        y.bar(iron, [s * 1.9, 1.3, -2.6], [s * 3.9, 2.1, 4.2], 0.1)
      }
      y.greeble(0, 2.15, 0.9, 2, 4, 40, 0.34, [0.13, 0, 0])
      y.greeble(0, -1.9, -1, 2, 6, 36, 0.36, [Math.PI - 0.1, 0, 0])
      y.box(0xb0482a, 1.2, 2.55, 3.6, 1.2, 0.08, 0.9, { rough: 0.9 })
    })
    for (const [x, v, r] of [
      [0, 1.55, 1.05],
      [0, -1.55, 1.05],
      [2.9, 0, 1.25],
      [-2.9, 0, 1.25],
    ] as const)
      y.nozzle(x, v, 9.1, r, 1.6, { ring: S, petals: true })
    y.both((s) => {
      const k = s > 0 ? 0 : 1
      y.part(k, 'swing wing', [s * 6, 0, 2.6])
      // Hooked wings on a hub stay level while the hull turns under them.
      y.on('wing' + k, [s * 3.2, 0, 1.8], k, () => {
        y.at(s * 3.4, 0, 1.8, 0, 0, Math.PI / 2, () =>
          y.tube(iron, 0, 0, 0, 2.0, 1.5, 2.0, { ...bare, sides: 16 }),
        )
        y.fine(() =>
          y.at(s * 4.2, 0, 1.8, 0, 0, Math.PI / 2, () => y.tube(A, 0, 0, 0, 1.3, 0.2, 1.3, { sides: 16 })),
        )
        y.plate(
          [
            [s * 3.9, 0.9],
            [s * 5.4, -0.3],
            [s * 7.7, -1.9],
            [s * 8.8, -4.3],
            [s * 9.2, -1.4],
            [s * 8.6, 2.2],
            [s * 7.0, 4.3],
            [s * 5.6, 3.5],
            [s * 3.9, 2.7],
          ],
          -0.17,
          0.17,
          [B, base(0.7), base(0.75)],
          { chamfer: 0.07 },
        )
        y.plate(
          [
            [s * 7.7, -1.9],
            [s * 8.8, -4.3],
            [s * 9.22, -1.4],
            [s * 8.62, 2.2],
            [s * 7.0, 4.33],
            [s * 7.9, 1.4],
          ],
          -0.22,
          0.22,
          S,
          { chamfer: 0.05 },
        )
        y.fine(() => y.greeble(s * 5.9, 0.17, 1.4, 1.4, 2.4, 14, 0.3))
      })
      y.part(2 + k, 'tail plate', [s * 4, 0, 7])
      y.on('plate' + k, [s * 4.6, 0, 6.5], 2 + k, () => {
        y.at(s * 5.45, 0, 6.9, 0, 0, 0, () => y.box(S, 0, 0, 0, 0.5, 3.6, 2.2))
        y.fine(() => y.box(A, s * 5.72, 0, 6.9, 0.14, 1.1, 2.3))
      })
      // Twin cannons under the chin.
      y.box(iron, s * 1.5, -1.35, -5.4, 0.7, 0.6, 1.8, bare)
      y.gun(s * 1.5, -1.4, -5.8, 3.4, 0.16)
    })
    y.fine(() => {
      for (let i = 0; i < 4; i++) {
        const a = i * 1.571 + 0.785
        y.box(dark, Math.cos(a) * 4, Math.sin(a) * 2.8, 8.7, 1.1, 0.7, 1, bare)
      }
    })
    y.emblems.push({ at: [0, 2.42, 2.9], size: 1.7, rot: [-Math.PI / 2 + 0.2, 0, 0] })
  },
  move(b, k) {
    // Wings turn back to level as the hull stands up.
    b.wing0.rotation.x = b.wing1.rotation.x = -k.gear * (Math.PI / 2)
    b.wing0.rotation.z = k.open * 0.16
    b.wing1.rotation.z = -k.open * 0.16
  },
}

export const nomad: HullDef = {
  panels: 1.3,
  scale: 3,
  build(y) {
    y.eye = [0, 1.7, -11]
    // Barrel body, heavy at the front.
    y.skin(
      [
        sec(-13.6, 0, 1.1, 0.7, 0.95, 1.2, 0.1, 0.9, -1.0, 0, -1.2),
        sec(-11.8, 0, 2.3, 1.3, 2.0, 2.2, 0.3, 1.7, -1.7, 0, -2.0),
        sec(-8.4, 0, 3.1, 1.7, 2.75, 2.9, 0.4, 2.3, -2.1, 0, -2.4),
        sec(2, 0, 3.2, 1.75, 2.85, 3.0, 0.4, 2.35, -2.15, 0, -2.45),
        sec(8, 0, 3.0, 1.6, 2.65, 2.7, 0.5, 2.0, -1.5, 0, -1.8),
        sec(13.4, 0, 2.3, 1.2, 2.05, 1.9, 0.7, 1.3, -0.1, 0, -0.3),
      ],
      (j, i) =>
        i === 0
          ? dark
          : j === 0
            ? i === 3
              ? S
              : B
            : j === 1
              ? i === 2
                ? base(1.1)
                : B
              : j === 2
                ? i === 2
                  ? S
                  : base(0.8)
                : iron,
      { ends: [dark, iron] },
    )
    // Gridded nose glass.
    y.skin(
      [
        sec(-13.9, 0, 1.0, 0.6, 0.9, 1.0, 0.2, 0, 0),
        sec(-13, 0, 1.9, 1.0, 1.7, 1.65, 0.45, 0, 0),
        sec(-11.3, 0, 2.72, 1.3, 2.4, 2.2, 0.8, 0, 0),
        sec(-10, 0, 3.05, 1.5, 2.7, 2.4, 1, 0, 0),
      ],
      (_j, i) => (i === 2 ? B : glass),
      { finish: pane },
    )
    y.fine(() => {
      const arcs: [number, number, number][][] = [
        [
          [0, 1.02, -13.9],
          [0, 1.93, -13],
          [0, 2.76, -11.3],
        ],
        [
          [0.62, 0.92, -13.9],
          [1.02, 1.72, -13],
          [1.33, 2.42, -11.3],
        ],
        [
          [1.02, 0.2, -13.9],
          [1.68, 0.47, -13],
          [2.24, 0.82, -11.3],
        ],
      ]
      for (const s of [-1, 1])
        arcs.forEach((a, n) => {
          for (let i = 0; i < 2; i++)
            y.bar(steel, [s * a[i][0], a[i][1], a[i][2]], [s * a[i + 1][0], a[i + 1][1], a[i + 1][2]], 0.07)
          if (n < 2)
            y.bar(
              steel,
              [s * a[1][0], a[1][1], a[1][2]],
              [s * arcs[n + 1][1][0], arcs[n + 1][1][1], arcs[n + 1][1][2]],
              0.06,
            )
        })
      // Spine, hoses, patches, a tow hook.
      for (const s of [-1, 1]) {
        y.relief(s * 2.9, 1.5, -2.6, 1.5, 11, 26, 0.7, [0, 0, s * -1.02])
        y.relief(s * 2.7, -0.9, -2, 2, 12, 16, 0.8, [0, 0, s * -1.84])
      }
      y.greeble(0, 3.15, -1.5, 2.2, 13, 90, 0.42)
      y.greeble(2.45, 1.6, -2, 1.4, 11, 50, 0.36, [0, 0, -1.02])
      y.greeble(-2.45, 1.6, -2, 1.4, 11, 50, 0.36, [0, 0, 1.02])
      y.greeble(0, -2.4, -1, 3, 12, 50, 0.5, [Math.PI, 0, 0])
      y.box(0x8b4a2c, 1.5, 2.95, 5.6, 1.7, 0.1, 1.5, { rough: 0.9 })
      y.box(0x6d7a52, -2.72, 1.0, 2.6, 0.12, 1.3, 1.9, { rough: 0.9, rot: [0, 0, 0.3] })
      for (const s of [-1, 1]) {
        y.bar(iron, [s * 1.9, 2.75, -7], [s * 1.9, 2.8, 6], 0.13)
        y.box(0xd8a52a, s * 2.75, -0.5, -6.6, 0.3, 1.9, 0.5)
        y.windows(s * 2.62, 1.55, -6, s * 0.005, 0, 1.4, 5, 0.2, 0.34, 0.5, 0xffc98a, 0.1)
      }
      y.tube(steel, 1.1, 3.75, 3.2, 1.5, 0.2, 1.5, { ...bare, rot: [0.5, 0.4, 0] })
      y.bar(iron, [1.1, 3, 3.3], [1.1, 3.7, 3.2], 0.1)
    })
    // Long sensor boom on one side only.
    y.part(2, 'sensor boom', [-2.9, 1.6, -15])
    y.on('boom', [-2.4, 1.6, -8], 2, () => {
      y.bar(iron, [-2.5, 1.7, -8.2], [-3.1, 1.6, -12], 0.16)
      y.bar(steel, [-3.1, 1.6, -12], [-3.0, 1.55, -16], 0.09)
      y.fine(() => {
        y.box(A, -3.1, 1.6, -12, 0.45, 0.45, 1.1)
        y.ball(0xffb347, -3.0, 1.55, -16, 0.2, 0.2, 0.2, lit(2.5))
      })
    })
    y.part(3, 'tail', [0, 4.2, 11.5])
    y.on('tail', [0, 2.3, 10], 3, () => {
      y.fin(
        [
          [7.5, 2.4],
          [11.4, 5.6],
          [14.8, 6.2],
          [14.2, 3.6],
          [13, 2.1],
        ],
        0,
        0.3,
        [B, base(0.7), B],
      )
      y.fin(
        [
          [10.6, 4.95],
          [11.4, 5.64],
          [14.85, 6.25],
          [14.5, 5.1],
        ],
        0,
        0.4,
        A,
        { chamfer: 0.05 },
      )
      y.plate(
        [
          [0, 11],
          [3.6, 12.6],
          [3.8, 14.2],
          [-3.8, 14.2],
          [-3.6, 12.6],
        ],
        2.15,
        2.35,
        [B, base(0.7), base(0.7)],
      )
    })
    y.both((s) => {
      const k = s > 0 ? 0 : 1
      y.part(k, 'engine', [s * 6.4, 1.3, 0])
      // Huge nacelles that swivel for landing.
      y.on('eng' + k, [s * 6.4, 1.2, -0.5], k, () => {
        y.plate(
          [
            [s * 2.3, -3.4],
            [s * 5.4, -2.2],
            [s * 5.4, 2.4],
            [s * 2.3, 3.6],
          ],
          1.0,
          1.5,
          [B, base(0.7), iron],
          { chamfer: 0.15 },
        )
        y.at(s * 6.4, 1.2, 0, Math.PI / 2, 0, 0, () => {
          // Local y runs along +z. Profile from the tail to the intake.
          y.lathe(
            [
              [1.5, 6],
              [1.95, 4.2],
              [2.15, 1],
              [2.2, -3.2],
              [2.45, -3.5],
              [2.45, -5.2],
              [2.2, -5.7],
              [1.85, -5.4],
              [1.6, -3.9],
              [0.5, -3.4],
              [0.001, -4.6],
            ] as P2[],
            y.lite ? 10 : 22,
            (i, q) =>
              i === 0
                ? steel
                : i === 1
                  ? q % 4 === 0
                    ? iron
                    : B
                  : i === 2
                    ? q % 6 === 1
                      ? S
                      : q % 9 === 4
                        ? base(0.72)
                        : B
                    : i === 3
                      ? dark
                      : i === 4
                        ? A
                        : i === 5
                          ? steel
                          : i >= 7
                            ? soot
                            : iron,
            { finish: bare },
          )
        })
        y.fine(() => {
          for (let i = 0; i < 12; i++) {
            const a = (i / 12) * 6.283
            y.at(s * 6.4, 1.2, -4.2, 0, 0, a, () =>
              y.box(steel, 0.95, 0, 0, 1.4, 0.07, 0.5, { ...bare, rot: [0.5, 0, 0] }),
            )
          }
          y.greeble(s * 6.4, 3.3, 0.6, 1.2, 5, 26, 0.36)
          y.greeble(s * 8.5, 1.2, 0.6, 1.2, 5, 22, 0.34, [0, 0, (s * -Math.PI) / 2])
          y.bar(rubberHose, [s * 4.9, 2.4, -1], [s * 2.7, 2.0, -2.4], 0.16, rubber)
          y.bar(rubberHose, [s * 4.9, 2.2, 1.6], [s * 2.7, 1.9, 2.6], 0.16, rubber)
        })
        y.nozzle(s * 6.4, 1.2, 7.4, 1.5, 2, { ring: S, petals: true })
      })
      y.box(iron, s * 1.9, -1.5, -11, 0.7, 0.6, 2.6, bare)
      y.gun(s * 1.9, -1.55, -11.8, 4, 0.18)
    })
    y.turret(0, 0, 3.15, -5.4, 1.0, 1)
    y.leg(0, 0, -2, -9, 2, 0.7)
    y.leg(1, 1.9, -1.9, 5, 2.1, 0.8)
    y.leg(2, -1.9, -1.9, 5, 2.1, 0.8)
    y.emblems.push(
      { at: [2.83, 1.35, 1.1], size: 1.5, rot: [0, Math.PI / 2, 0.46] },
      { at: [-2.83, 1.35, -3.6], size: 1.5, rot: [0, -Math.PI / 2, -0.46] },
    )
  },
  move(b, k) {
    b.eng0.rotation.x = b.eng1.rotation.x = -k.gear * 0.5
  },
}
const rubberHose = 0x16181a

export const corsair: HullDef = {
  panels: 1.5,
  scale: 4,
  build(y) {
    y.eye = [-11, 1, -8]
    const seg = y.lite ? 16 : 48,
      cz = 3.5 // centre of the saucer
    const old = (n: number) => ((n * 7919) % 97) / 97
    const plates = (i: number, k: number) => {
      const r = old(i * 31 + k * 3 + 7)
      return r < 0.07
        ? second(0.9)
        : r < 0.12
          ? accent(0.9)
          : r < 0.3
            ? base(0.86)
            : r < 0.4
              ? base(1.08)
              : r < 0.44
                ? iron
                : B
    }
    y.at(0, 0, cz, 0, 0, 0, () => {
      y.lathe(
        [
          [0, 3.15],
          [1.7, 3.1],
          [2.6, 2.75],
          [3.1, 2.45],
          [6.2, 2.05],
          [9.6, 1.5],
          [12.4, 0.95],
          [13.3, 0.7],
          [13.3, 0.42],
        ] as P2[],
        seg,
        (i, k) => (i < 2 ? iron : i === 2 ? S : i >= 6 ? base(0.8) : plates(i, Math.floor(k / 2))),
      )
      y.lathe(
        [
          [12.7, 0.42],
          [12.7, -0.42],
        ] as P2[],
        seg,
        (_i, k) => (k % 3 ? dark : iron),
        { finish: bare },
      )
      y.lathe(
        [
          [13.3, 0.42],
          [12.7, 0.42],
        ] as P2[],
        seg,
        iron,
      )
      y.lathe(
        [
          [12.7, -0.42],
          [13.3, -0.42],
        ] as P2[],
        seg,
        iron,
      )
      y.lathe(
        [
          [13.3, -0.42],
          [13.3, -0.7],
          [12.4, -0.95],
          [9.6, -1.5],
          [6.2, -2.05],
          [3.1, -2.45],
          [2.6, -2.75],
          [0, -3.1],
        ] as P2[],
        seg,
        (i, k) =>
          i < 2 ? base(0.7) : i > 5 ? iron : plates(i + 9, Math.floor(k / 2)) === B ? base(0.78) : iron,
      )
    })
    y.fine(() => {
      // Pipes and machines packed in the rim trench.
      for (let k = 0; k < 84; k++) {
        const a = (k / 84) * 6.283 + y.rand() * 0.03
        if (Math.cos(a) > 0.55) continue
        y.at(Math.sin(a) * 12.95, 0, cz + Math.cos(a) * 12.95, 0, a, 0, () =>
          y.chip(
            [iron, steel, dark, S][Math.floor(y.rand() * 4)],
            0,
            (y.rand() - 0.5) * 0.3,
            0,
            0.3 + y.rand() * 0.7,
            0.2 + y.rand() * 0.45,
            0.35 + y.rand() * 0.2,
          ),
        )
      }
      // Hatches, pits and spokes on the top shell.
      for (const [a, r, w, d] of [
        [0.6, 6.8, 2.6, 2.2],
        [2.2, 7.4, 2.2, 2.8],
        [3.7, 6.6, 2.8, 2],
        [5.3, 7.6, 2.2, 2.6],
        [1.45, 9.8, 2.4, 1.6],
        [4.5, 9.9, 2.4, 1.6],
      ] as const) {
        const h = 2.05 - (r - 6.2) * 0.165
        y.at(Math.sin(a) * r, h, cz + Math.cos(a) * r, 0, a, 0, () =>
          y.at(0, 0, 0, 0.16, 0, 0, () => {
            y.box(dark, 0, -0.02, 0, w, 0.12, d, bare)
            y.greeble(0, 0.02, 0, w * 0.9, d * 0.9, 18, 0.42)
          }),
        )
      }
      for (let k = 0; k < 6; k++) {
        const a = k * 1.047 + 0.2
        y.at(Math.sin(a) * 4.7, 2.3, cz + Math.cos(a) * 4.7, 0, a, 0, () =>
          y.box(iron, 0, 0, 0, 0.5, 0.16, 3, { ...bare, rot: [0.13, 0, 0] }),
        )
      }
      // Heat vents near the engines.
      for (const x of [-5.4, -3.2, 3.2, 5.4])
        y.at(x, 1.72, cz + 7.2, 0.17, 0, 0, () => {
          y.tube(iron, 0, 0, 0, 1.7, 0.2, 1.7, { ...bare, sides: 16 })
          for (let i = 0; i < 4; i++) y.chip(dark, -0.5 + i * 0.33, 0.12, 0, 0.14, 0.05, 1.2)
        })
      for (const s of [-1, 1])
        for (const v of [1, -1])
          y.bar(steel, [s * 1.9, v * 2.35, cz - 3.5], [s * 2.6, v * 0.9, cz - 12.6], 0.13)
      y.box(0x8f4a2e, 7.6, 1.78, cz + 2.2, 1.9, 0.08, 1.5, { rough: 0.95, rot: [0, 0.3, -0.16] })
      y.box(0x58684b, -6.4, 1.98, cz - 5, 1.4, 0.08, 1.7, { rough: 0.95, rot: [0.15, 0.6, 0.1] })
    })
    // Two jaws in front, blunt and uneven, with a cargo gap between them.
    y.both((s) => {
      const k = s > 0 ? 0 : 1,
        tip = s > 0 ? -18 : -17.4
      y.part(k, 'mandible', [s * 3.6, 0, -13.5])
      y.on('jaw' + k, [s * 3.6, 0, -8.4], k, () => {
        y.plate(
          [
            [s * 1.6, -7.2],
            [s * 6.9, -5.8],
            [s * 5.9, -12],
            [s * 4.5, tip],
            [s * 2.0, tip],
            [s * 1.5, -13],
          ],
          0.12,
          1.25,
          [B, base(0.75), iron],
          { chamfer: 0.3 },
        )
        y.plate(
          [
            [s * 1.6, -7.2],
            [s * 6.9, -5.8],
            [s * 5.9, -12],
            [s * 4.5, tip],
            [s * 2.0, tip],
            [s * 1.5, -13],
          ],
          -1.25,
          -0.12,
          [iron, base(0.7), base(0.8)],
          { chamfer: 0.3 },
        )
        y.plate(
          [
            [s * 1.9, -7],
            [s * 6.4, -6],
            [s * 5.4, -12],
            [s * 4.2, tip + 0.5],
            [s * 2.3, tip + 0.5],
            [s * 1.8, -13],
          ],
          -0.15,
          0.15,
          dark,
          { finish: bare, chamfer: 0.01 },
        )
        y.plate(
          [
            [s * 2.1, tip + 2.4],
            [s * 2.05, tip + 0.06],
            [s * 4.5, tip + 0.06],
            [s * 4.9, tip + 2.4],
          ],
          0.14,
          1.29,
          s > 0 ? A : S,
          { chamfer: 0.3 },
        )
        y.fine(() => {
          y.greeble(s * 3.5, 1.24, -11.4, 2, 5, 40, 0.42)
          y.greeble(s * 3.5, -1.24, -11.4, 2, 6, 24, 0.42, [Math.PI, 0, 0])
          y.chip(0xfff0c8, s * 3.2, 0.55, tip - 0.02, 1.3, 0.28, 0.1, lit(2.6))
          for (let i = 0; i < 6; i++) y.chip(steel, s * (5.75 - i * 0.2), 0, -8.2 - i * 1.45, 0.5, 0.34, 0.7)
        })
      })
      // Side airlocks.
      y.at(s * 12.6, 0, cz, 0, 0, Math.PI / 2, () => {
        y.tube(s > 0 ? B : base(0.85), 0, 0, 0, 3.0, 2.8, 3.0, { sides: 18 })
        y.tube(iron, 0, s * -1.42, 0, 2.3, 0.16, 2.3, { ...bare, sides: 18 })
      })
      y.fine(() => {
        y.at(s * 14.05, 0, cz, 0, 0, 0, () => {
          y.ball(A, 0, 0, 0, 0.16, 1.5, 1.5)
          for (let i = 0; i < 6; i++)
            y.at(0, 0, 0, i * 1.047, 0, 0, () => y.chip(steel, 0.02, 0.95, 0, 0.2, 0.3, 0.5))
        })
      })
      y.gun(s * 1.0, -1.9, -7.4, 3.4, 0.15)
    })
    // Offset cockpit: a tunnel that leaves the port shoulder and ends in a framed cone.
    y.part(2, 'sensor dish', [6.2, 3.4, -2.6])
    const cx = -10.6
    y.at(cx, 0.35, -3.6, 0, 0.1, 0, () => {
      const ring = (z: number, r: number) => ({
        z,
        p: Array.from({ length: 7 }, (_, i): P2 => [
          Math.sin((i / 6) * Math.PI) * r,
          Math.cos((i / 6) * Math.PI) * r,
        ]),
      })
      y.skin(
        [ring(-3.6, 1.55), ring(-3.2, 1.75), ring(-0.4, 1.75), ring(0.2, 1.6), ring(5.5, 1.6)],
        (j, i) => (i === 1 ? (j === 1 || j === 4 ? S : B) : i === 0 ? A : i === 2 ? iron : B),
      )
      y.skin([ring(-6.2, 0.62), ring(-5.5, 0.98), ring(-3.55, 1.52)], glass, {
        finish: pane,
        ends: [glass, iron],
      })
      y.fine(() => {
        for (let i = 0; i < 12; i++) {
          const a = (i / 12) * 6.283
          const q = (z: number, r: number): [number, number, number] => [Math.sin(a) * r, Math.cos(a) * r, z]
          y.bar(base(0.9), q(-6.2, 0.63), q(-5.5, 0.99), 0.05)
          y.bar(base(0.9), q(-5.5, 0.99), q(-3.55, 1.53), 0.055)
        }
        y.at(0, 0, -5.5, 0, 0, 0, () => y.c.ring(base(0.9), 0, 0, 0, 1.0, 0.06, { rough: 0.5 }))
        y.at(0, 0, -6.2, 0, 0, 0, () => y.c.ring(base(0.9), 0, 0, 0, 0.64, 0.06, { rough: 0.5 }))
        y.greeble(0, 1.66, 2, 1.1, 4, 22, 0.32)
      })
    })
    y.plate(
      [
        [cx - 1.4, -3],
        [cx + 3, -5],
        [cx + 5, 0],
        [cx + 3, 3],
        [cx - 0.6, 2.4],
      ],
      -0.75,
      0.75,
      [base(0.9), iron, iron],
      { chamfer: 0.3 },
    )
    // Dish on a short mast.
    y.on('dish', [6.2, 1.9, -2.6], 2, () => {
      y.tube(iron, 6.2, 2.2, -2.6, 1.1, 0.8, 1.1, { ...bare, sides: 12 })
      y.at(6.2, 3.3, -2.9, -0.9, 0.25, 0, () => {
        y.lathe(
          [
            [1.9, 0.55],
            [1.3, 0.15],
            [0.5, 0],
            [0, 0],
          ] as P2[],
          y.lite ? 8 : 20,
          (_i, k) => (k % 5 ? B : S),
        )
        y.lathe(
          [
            [0, 0.05],
            [0.5, 0.06],
            [1.3, 0.2],
            [1.9, 0.58],
          ]
            .reverse()
            .map(([r, v]): P2 => [r, v])
            .reverse(),
          y.lite ? 8 : 20,
          (_i, k) => (k % 5 ? base(1.1) : S),
        )
        y.fine(() => {
          y.bar(steel, [0, 0, 0], [0, 1.3, 0], 0.05)
          y.ball(A, 0, 1.3, 0, 0.3, 0.3, 0.3)
          y.c.ring(iron, 0, 0.56, 0, 1.9, 0.05, { ...bare, rot: [Math.PI / 2, 0, 0] })
        })
      })
    })
    // Wide engine band across the stern.
    const span = 0.92
    y.at(0, 0, cz, 0, 0, 0, () => {
      const n = y.lite ? 8 : 26
      y.lathe(
        [
          [13.42, 0.62],
          [13.42, 0.5],
          [13.05, 0.36],
        ] as P2[],
        n,
        S,
        { from: -span, to: span },
      )
      y.lathe(
        [
          [13.05, -0.36],
          [13.42, -0.5],
          [13.42, -0.62],
        ] as P2[],
        n,
        S,
        { from: -span, to: span },
      )
      y.lathe(
        [
          [12.98, 0.37],
          [12.98, -0.37],
        ] as P2[],
        n,
        0xff0004,
        { from: -span, to: span, finish: lit(3.4) },
      )
      if (!y.lite)
        for (let i = 0; i <= 14; i++) {
          const a = -span + (span * 2 * i) / 14
          y.at(Math.sin(a) * 13.15, 0, Math.cos(a) * 13.15, 0, a, 0, () =>
            y.chip(iron, 0, 0, 0, 0.12, 0.8, 0.55),
          )
        }
    })
    y.part(3, 'stern plate', [7.5, 1, cz + 9.5])
    y.on('stern', [6, 1, cz + 8], 3, () => {
      y.at(0, 0, cz, 0, 0, 0, () =>
        y.lathe(
          [
            [8.2, 1.82],
            [11.6, 1.22],
            [13.3, 0.86],
            [13.45, 0.66],
          ] as P2[],
          7,
          (i, k) => (i === 1 && k % 2 ? S : base(0.95)),
          { from: 0.42, to: 0.98 },
        ),
      )
    })
    for (let i = 0; i < 21; i++) {
      const a = -span + 0.04 + ((span - 0.04) * 2 * i) / 20
      y.engines.push({ at: [Math.sin(a) * 12.9, 0, cz + Math.cos(a) * 12.9], r: 0.5, long: 0.42 })
    }
    y.turret(0, 0, 3.15, cz, 1.15, 1)
    y.turret(1, 0, -3.1, cz, 1.15, -1)
    y.leg(0, 3.4, -1.6, -6.6, 2.1, 0.8)
    y.leg(1, -3.4, -1.6, -6.6, 2.1, 0.8)
    y.leg(2, 6.6, -1.5, cz + 6, 2.2, 0.9)
    y.leg(3, -6.6, -1.5, cz + 6, 2.2, 0.9)
    y.emblems.push({ at: [4.1, 1.82, cz + 7.3], size: 2.4, rot: [-Math.PI / 2 + 0.16, 0, 0] })
  },
  move(b, k) {
    b.dish.rotation.y = Math.sin(k.t * 0.25) * 0.7
  },
}
