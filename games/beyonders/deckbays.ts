// Hangar fittings and the mess a long war leaves: pads, clamps, cranes, carts, sandbags and beds in the corridors.
import type { Finish } from '../galaxykeepers/clay'
import type { HullId, Paint } from './data'
import { padClass, padSize } from './decks'
import { bare, bud, cloth, disc, rubber, unit, work, type Draw, type Kit } from './deckprops'
import { services } from './services'
import { stillShip } from './ship'
import { dark, iron, lit, soot, steel } from './shipkit'

const hazard = 0xd9991c,
  paint: Finish = { rough: 0.65 },
  bag: Finish = { rough: 0.95, bevel: 0.1, plain: true }
const hueOf = (kind?: string) => parseInt((services[kind as 'jobs']?.color ?? '#9fdcff').slice(1), 16)
const edge = (k: Kit) => (k.theme === 'synod' ? 0xff3a20 : k.theme === 'lantern' ? 0xffa03c : 0x7fc4ff)
const coat = (k: Kit) => (k.theme === 'synod' ? 0x33363d : k.theme === 'lantern' ? 0x6a5d4c : 0x8b97a2)
// Black and yellow blocks along x.
const stripes = (k: Kit, x: number, y: number, z: number, w: number, h: number, d: number, step = 0.8) => {
  const n = Math.max(2, Math.round(w / step))
  for (let i = 0; i < n; i++)
    k.c.mesh(unit, i % 2 ? hazard : 0x17191c, x - w / 2 + (w * (i + 0.5)) / n, y, z, w / n, h, d, paint)
}
// A slab with a warning edge and lights set into its rim.
const slab: Draw = (k) => {
  const { c, w, d, tall: h } = k
  c.box(coat(k), 0, h / 2, 0, w, h, d, { ...work, bevel: 0.06 })
  c.box(dark, 0, h + 0.005, 0, w - 0.9, 0.03, d - 0.9, { rough: 0.7, metal: 0.4 })
  for (const s of [-1, 1]) {
    stripes(k, 0, h * 0.55, s * (d / 2 + 0.012), w - 0.2, h * 0.5, 0.02)
    for (let z = -d / 2 + 1.5; z < d / 2; z += 3)
      c.mesh(unit, edge(k), s * (w / 2 + 0.012), h * 0.55, z, 0.02, 0.07, 1.1, lit(2))
  }
}
const neutral: Record<string, Paint> = Object.fromEntries(
  (
    [
      ['concord', 0xb9c2ca, 0x4c5864, 0x2b62b8, 0x58b4ff],
      ['synod', 0x3f4249, 0x1d1f23, 0xa3231d, 0xff4a2a],
      ['lantern', 0x8c7a62, 0x3f3d3a, 0xb5672c, 0xffa04a],
    ] as const
  ).map(([id, base, second, accent, glow]) => [
    id,
    { base, second, accent, glow, pattern: 'plain', wear: 0.5, decal: 0 },
  ]),
)
const fighter = (k: Kit, hull: HullId, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) => {
  const g = stillShip(hull, neutral[k.theme] ?? neutral.lantern, true)
  k.c.at(x, y, z, rx, ry, rz, () => k.c.mesh(g, 0xffffff, 0, 0, 0))
  g.dispose()
}
// The mark of the Republic in these wars: a broken ring around a rising wing.
export const crest = (k: Kit, x: number, y: number, z: number, r: number, color: number, glow = 0.15) => {
  const f: Finish = { rough: 0.6, glow }
  for (let i = 0; i < 14; i++) {
    if (i === 3 || i === 4) continue
    const a = (i / 14) * 6.283
    k.c.mesh(unit, color, x + Math.cos(a) * r, y + Math.sin(a) * r, z, r * 0.46, r * 0.14, 0.03, {
      ...f,
      rot: [0, 0, a + 1.5708],
    })
  }
  for (const s of [-1, 1])
    for (let i = 0; i < 3; i++)
      k.c.mesh(
        unit,
        color,
        x + s * r * (0.2 + i * 0.1),
        y - r * (0.32 - i * 0.28),
        z,
        r * (0.42 - i * 0.06),
        r * 0.13,
        0.03,
        {
          ...f,
          rot: [0, 0, s * 0.62],
        },
      )
}
const droid: Draw = (k) => {
  // Waist-high helper: a drum on three wheels with one eye.
  const { c } = k,
    col = k.theme === 'synod' ? 0x5a2320 : k.theme === 'lantern' ? 0x8a6a3a : 0xc6ccd2
  for (let i = 0; i < 3; i++) {
    const a = i * 2.094
    c.box(iron, Math.sin(a) * 0.26, 0.1, Math.cos(a) * 0.26, 0.14, 0.2, 0.2, { ...work, rot: [0, a, 0] })
  }
  c.tube(col, 0, 0.5, 0, 0.56, 0.62, 0.56, { rough: 0.45, metal: 0.3, sides: 14 })
    .tube(edge(k), 0, 0.72, 0, 0.575, 0.05, 0.575, { ...lit(1.2), sides: 14 })
    .mesh(bud, col, 0, 0.84, 0, 0.52, 0.4, 0.52, { rough: 0.4, metal: 0.3 })
    .mesh(disc, 0x0c1216, 0, 0.9, -0.22, 0.16, 0.08, 0.16, { rough: 0.1, rot: [Math.PI / 2, 0, 0] })
    .mesh(disc, edge(k), 0, 0.9, -0.262, 0.07, 0.02, 0.07, { ...lit(3), rot: [Math.PI / 2, 0, 0] })
    .limb(iron, [0.16, 1, 0.08], [0.2, 1.3, 0.1], 0.012, 0.012, bare)
    .box(dark, 0, 0.45, -0.28, 0.24, 0.22, 0.04, work)
}
const sandbags: Draw = (k) => {
  const { c, w, d } = k,
    n = Math.round(w / 0.62)
  for (let j = 0; j < 4; j++)
    for (let i = 0; i < n - (j % 2); i++)
      c.box(
        [0x6d6350, 0x5e5646, 0x766a55][Math.floor(k.rand() * 3)],
        -w / 2 + (w * (i + 0.5 + (j % 2) * 0.5)) / n,
        0.13 + j * 0.235,
        (k.rand() - 0.5) * 0.06,
        (w / n) * 1.02,
        0.25,
        d * (0.95 - j * 0.1),
        { ...bag, rot: [0, (k.rand() - 0.5) * 0.14, (k.rand() - 0.5) * 0.05] },
      )
}
export const bayProps: Record<string, Draw> = {
  plinth: slab,
  rest: slab,
  wingrest: slab,
  clamp: (k) => {
    // Hydraulic post with a padded jaw that holds a frigate by its keel.
    const { c, w, tall: h } = k
    c.tube(coat(k), 0, 0.35, 0, w * 1.15, 0.7, w * 1.15, { ...work, sides: 12 })
      .tube(iron, 0, h * 0.45, 0, w * 0.62, h * 0.9, w * 0.62, { ...bare, sides: 12 })
      .tube(steel, 0, h * 0.72, 0, w * 0.46, h * 0.56, w * 0.46, { ...bare, rough: 0.25, sides: 12 })
      .box(coat(k), 0, h - 0.1, 0, 2.4, 0.5, 1.5, { ...work, bevel: 0.1 })
      .box(soot, 0, h + 0.2, 0, 2.2, 0.14, 1.3, rubber)
      .tube(edge(k), 0, h * 0.5, 0, w * 0.66, 0.08, w * 0.66, { ...lit(2.4), sides: 12 })
    for (const s of [-1, 1]) c.limb(iron, [s * w * 0.5, 0.6, 0.5], [s * 0.95, h - 0.3, 0.2], 0.1, 0.1, bare)
    c.at(0, 0, 0, 0, 0, 0, () => stripes(k, 0, 0.35, w * 0.58, w * 0.7, 0.4, 0.04, 0.3))
  },
  steps: (k) => {
    // Rolling stairs to a hatch. One walks up toward -z.
    const { c, w, d, tall: h } = k,
      thin: Finish = { ...bare, sides: 5 },
      n = Math.max(4, Math.round(h / 0.24)),
      run = d - 0.9
    for (let i = 0; i < n; i++)
      c.mesh(
        unit,
        coat(k),
        0,
        (h * (i + 1)) / n - 0.05,
        d / 2 - (run * (i + 0.5)) / n,
        w * 0.84,
        0.08,
        run / n + 0.06,
        {
          ...work,
          bevel: 0.01,
        },
      )
    c.box(coat(k), 0, h - 0.05, -d / 2 + 0.45, w * 0.94, 0.1, 0.9, work)
    for (const s of [-1, 1]) {
      const x = s * w * 0.44
      c.limb(iron, [x, 0.12, d / 2], [x, h, d / 2 - run], 0.07, 0.07, thin)
        .limb(hazard, [x, 1.05, d / 2], [x, h + 0.95, d / 2 - run], 0.04, 0.04, thin)
        .limb(hazard, [x, h + 0.95, d / 2 - run], [x, h + 0.95, -d / 2], 0.04, 0.04, thin)
        .limb(iron, [x, 0.1, d / 2], [x, 1.05, d / 2], 0.035, 0.035, thin)
        .limb(iron, [x, h, d / 2 - run], [x, h + 0.95, d / 2 - run], 0.035, 0.035, thin)
        .limb(iron, [x, 0, -d / 2 + 0.1], [x, h, -d / 2 + 0.1], 0.06, 0.06, thin)
        .limb(iron, [x, h, -d / 2], [x, h + 0.95, -d / 2], 0.035, 0.035, thin)
      c.mesh(unit, edge(k), x * 0.96, 0.16, d / 2 + 0.03, 0.06, 0.06, 0.03, lit(2.6))
    }
    for (const z of [d / 2 - 0.2, -d / 2 + 0.2])
      c.tube(soot, 0, 0.12, z, 0.24, w * 0.9, 0.24, { ...rubber, sides: 8, rot: [0, 0, Math.PI / 2] })
    k.mark('icon:exit', 0, 0.02, d / 2 + 0.75, 1, hueOf('exit'), { rx: -Math.PI / 2, glow: 0.9 })
  },
  sandbags,
  barrier: (k) => {
    const { c, w, d, tall: h } = k
    c.box(coat(k), 0, 0.2, 0, w, 0.4, d, { ...work, bevel: 0.08 }).box(
      coat(k),
      0,
      h * 0.62,
      0,
      w,
      h * 0.7,
      d * 0.45,
      {
        ...work,
        bevel: 0.06,
      },
    )
    for (const s of [-1, 1]) stripes(k, 0, h * 0.78, s * (d * 0.225 + 0.012), w * 0.94, 0.22, 0.02, 0.35)
    c.mesh(unit, 0xff5a30, -w * 0.42, h + 0.06, 0, 0.16, 0.14, 0.12, lit(2.6))
  },
  cart: (k) => {
    // Tractor or tray full of missiles.
    const { c, w, d } = k
    for (const s of [-1, 1])
      for (const z of [-d * 0.33, d * 0.33])
        c.tube(soot, s * w * 0.42, 0.27, z, 0.54, 0.22, 0.54, {
          ...rubber,
          sides: 12,
          rot: [0, 0, Math.PI / 2],
        })
    c.box(k.p.n === 1 ? hazard : coat(k), 0, 0.48, 0, w * 0.8, 0.3, d, { ...work, bevel: 0.05 })
    if (k.p.n === 1)
      c.box(hazard, 0, 0.84, -d * 0.28, w * 0.76, 0.5, d * 0.36, { ...work, bevel: 0.08 })
        .box(dark, 0, 0.78, d * 0.12, w * 0.5, 0.14, 0.5, cloth)
        .box(dark, 0, 1.05, d * 0.3, w * 0.5, 0.5, 0.12, cloth)
        .limb(iron, [0, 1.05, -d * 0.1], [0, 1.3, 0.1], 0.03, 0.03, bare)
        .mesh(unit, 0xfff0d0, -w * 0.25, 0.86, -d * 0.465, 0.2, 0.14, 0.03, lit(2.4))
        .mesh(unit, 0xfff0d0, w * 0.25, 0.86, -d * 0.465, 0.2, 0.14, 0.03, lit(2.4))
        .tube(0xff9a20, 0, 1.18, -d * 0.3, 0.14, 0.16, 0.14, { ...lit(3), sides: 8 })
    else
      for (let i = 0; i < 5; i++) {
        const x = (i < 3 ? i - 1 : i - 3.5) * 0.4,
          y = i < 3 ? 0.82 : 1.15
        c.tube(0xb9bec3, x, y, 0, 0.34, d * 0.72, 0.34, {
          rough: 0.4,
          metal: 0.4,
          sides: 10,
          rot: [Math.PI / 2, 0, 0],
        })
          .cone(0xa82a1e, x, y, -d * 0.43, 0.34, 0.36, 0.34, {
            rough: 0.5,
            sides: 10,
            rot: [-Math.PI / 2, 0, 0],
          })
          .tube(hazard, x, y, d * 0.2, 0.35, 0.08, 0.35, { ...paint, sides: 10, rot: [Math.PI / 2, 0, 0] })
      }
  },
  fuel: (k) => {
    // Tall tank with a hose that runs toward the pad.
    const { c, w, tall: h } = k
    c.tube(coat(k), 0, h / 2, 0, w, h - 0.5, w, { ...work, sides: 20 })
      .mesh(bud, coat(k), 0, h - 0.3, 0, w, 0.7, w, work)
      .tube(hazard, 0, h * 0.66, 0, w * 1.01, 0.34, w * 1.01, { ...paint, sides: 20 })
      .tube(iron, 0, 0.14, 0, w * 1.14, 0.28, w * 1.14, { ...bare, sides: 20 })
      .box(dark, 0, 1.2, w * 0.5, 0.6, 0.8, 0.24, work)
      .mesh(unit, edge(k), 0, 1.38, w * 0.5 + 0.13, 0.4, 0.14, 0.02, lit(2))
    let a: [number, number, number] = [0.3, 0.9, w * 0.55]
    for (let i = 1; i < 9; i++) {
      const t = i / 8,
        b: [number, number, number] = [
          0.3 + Math.sin(t * 5) * 0.8,
          Math.max(0.08, 0.9 - t * 4),
          w * 0.55 + t * 4.5,
        ]
      c.limb(soot, a, b, 0.075, 0.075, rubber)
      a = b
    }
  },
  droid,
  tent: (k) => {
    // Canvas shelter with a lamp inside. Open toward +z.
    const { c, w, d, tall: h } = k,
      col = 0x5d6654
    for (const s of [-1, 1]) {
      c.mesh(unit, col, s * w * 0.27, h * 0.78, 0, w * 0.62, 0.05, d, { ...cloth, rot: [0, 0, -s * 0.52] })
        .mesh(unit, 0x4f5747, s * w * 0.49, h * 0.3, 0, 0.05, h * 0.62, d, cloth)
        .limb(iron, [s * w * 0.48, 0, d * 0.48], [s * w * 0.48, h * 0.62, d * 0.48], 0.03, 0.03, bare)
    }
    c.mesh(unit, 0x454d3f, 0, h * 0.42, -d * 0.48, w * 0.96, h * 0.8, 0.05, cloth)
      .box(0x3d4a40, -w * 0.24, 0.28, -0.2, 0.8, 0.5, d * 0.66, { ...cloth, bevel: 0.1 })
      .box(0xb9b4a4, w * 0.24, 0.2, -0.5, 0.7, 0.34, 0.6, { ...cloth, bevel: 0.08 })
      .mesh(bud, 0xffc98a, 0, h * 0.72, 0.2, 0.16, 0.2, 0.16, lit(2.6))
    for (const s of [-1, 1])
      c.mesh(
        unit,
        s > 0 ? 0xc9d2d8 : 0xb63a2c,
        0,
        h * 0.99 + s * 0.001,
        d * 0.18,
        s > 0 ? 0.66 : 0.5,
        0.03,
        0.18,
        {
          ...cloth,
          rot: [0, s > 0 ? 0 : Math.PI / 2, 0],
        },
      )
    k.bulb(0, h * 0.7, d * 0.3, 0xffb26a, 0.7, 6)
  },
  cot: (k) => {
    const { c, w, d } = k,
      full = k.rand() < 0.5
    c.at(0, 0, 0, 0, Math.PI / 2, 0, () => {
      for (const x of [-d * 0.44, d * 0.44]) {
        c.limb(iron, [x, 0.42, -w / 2], [x, 0.42, w / 2], 0.025, 0.025, bare)
        for (const z of [-w * 0.42, w * 0.42]) c.limb(iron, [x, 0, z], [x, 0.42, z], 0.02, 0.02, bare)
      }
      c.box(0x6d7466, 0, 0.45, 0, d * 0.88, 0.08, w * 0.96, { ...cloth, bevel: 0.03 }).box(
        0xb9b9ad,
        0,
        0.54,
        -w * 0.38,
        d * 0.6,
        0.12,
        0.34,
        {
          ...cloth,
          bevel: 0.05,
        },
      )
      if (full) c.box(0x8a2f26, 0, 0.53, w * 0.16, d * 0.84, 0.12, w * 0.56, { ...cloth, bevel: 0.05 })
      else c.box(0x3f5a78, 0, 0.53, w * 0.3, d * 0.8, 0.1, w * 0.26, { ...cloth, bevel: 0.04 })
    })
  },
  kiosk: (k) => {
    // Waist-high desk with one big display in the color of its service.
    const { c, w, d } = k,
      hue = hueOf(k.p.text)
    c.box(coat(k), 0, 0.5, 0, w * 0.7, 1, d * 0.7, { ...work, bevel: 0.06 })
      .box(iron, 0, 0.06, 0, w, 0.12, d * 1.1, work)
      .box(dark, 0, 1.14, 0.1, w, 0.1, d * 0.95, { ...work, rot: [0.5, 0, 0] })
      .box(dark, 0, 2, -d * 0.34, w * 1.1, 1.1, 0.12, work)
      .mesh(unit, hue, 0, 2.58, -d * 0.34, w * 1.1, 0.06, 0.16, lit(2.4))
      .mesh(unit, hue, 0, 0.16, d * 0.56, w, 0.05, 0.03, lit(2))
    for (const s of [-1, 1]) c.box(iron, s * w * 0.44, 1.2, -d * 0.36, 0.1, 2.3, 0.1, work)
    k.screen(0, 1.21, 0.13, w * 0.86, d * 0.72, 0, { rx: -1.07, color: hue })
    k.mark('icon:' + k.p.text, 0, 2, -d * 0.34 + 0.075, 0.95, hue, { glow: 1.7 })
    k.bulb(0, 2, 0.8, hue, 0.8, 5)
  },
  wreck: (k) => {
    // What came back from the front.
    const { c, w, d, st } = k
    c.box(st.band, 0, 0.55, 0, w * 0.8, 0.9, d * 0.7, { rough: 0.85, bevel: 0.12, rot: [0.08, 0, 0.14] })
      .box(soot, w * 0.16, 0.95, 0.1, w * 0.4, 0.6, d * 0.5, {
        rough: 0.95,
        bevel: 0.1,
        rot: [0.3, 0.2, -0.3],
      })
      .tube(iron, -w * 0.4, 0.6, d * 0.1, 0.9, 1.3, 0.9, {
        ...bare,
        rough: 0.9,
        sides: 12,
        rot: [1.4, 0.3, 0],
      })
      .tube(0x120f0d, -w * 0.4, 0.66, d * 0.48, 0.7, 0.4, 0.7, { rough: 1, sides: 12, rot: [1.4, 0.3, 0] })
    for (let i = 0; i < 9; i++)
      c.limb(
        i % 3 ? iron : st.band,
        [(k.rand() - 0.5) * w * 0.8, 0.4 + k.rand() * 0.5, (k.rand() - 0.5) * d * 0.6],
        [(k.rand() - 0.5) * w, 0.6 + k.rand() * 1.1, (k.rand() - 0.5) * d],
        0.04 + k.rand() * 0.05,
        0.02,
        bare,
      )
    c.mesh(unit, 0xff6a20, w * 0.1, 0.72, d * 0.3, 0.5, 0.03, 0.05, { ...lit(1.8), rot: [0, 0.4, 0.3] })
  },
  memorial: (k) => {
    // A broken wing set upright. The names of the lost run down its face.
    const { c, w, tall: h } = k
    c.tube(0x6f747a, 0, 0.2, 0, w, 0.4, w, { rough: 0.8, sides: 8 }).tube(
      0x5d6268,
      0,
      0.5,
      0,
      w * 0.74,
      0.3,
      w * 0.74,
      {
        rough: 0.8,
        sides: 8,
      },
    )
    c.at(0, 0.6, 0, 0, 0, 0.07, () => {
      c.box(0x8d959c, 0, h * 0.46, 0, w * 0.5, h * 0.92, 0.34, { rough: 0.6, metal: 0.35, bevel: 0.12 })
        .box(0x2f5f9e, 0, h * 0.8, 0, w * 0.505, h * 0.1, 0.36, paint)
        .box(0x5d6268, w * 0.16, h * 0.95, 0, w * 0.2, h * 0.2, 0.28, { rough: 0.8, rot: [0, 0, 0.5] })
      for (const s of [-1, 1]) {
        for (let i = 0; i < 16; i++)
          c.mesh(
            unit,
            0xbfe2ff,
            (k.rand() - 0.5) * 0.1,
            h * (0.1 + i * 0.038),
            s * 0.18,
            w * (0.2 + k.rand() * 0.18),
            0.045,
            0.01,
            lit(1.1),
          )
        c.at(0, 0, 0, 0, s > 0 ? 0 : Math.PI, 0, () => crest(k, 0, h * 0.68 + 0.6, 0.19, 0.36, 0xdfe8ee, 0.5))
      }
    })
    for (let i = 0; i < 22; i++) {
      const a = k.rand() * 6.28,
        r = w * (0.54 + k.rand() * 0.2)
      c.tube(0xd8cdb4, Math.sin(a) * r, 0.08, Math.cos(a) * r, 0.08, 0.16, 0.08, {
        rough: 0.9,
        sides: 6,
      }).mesh(bud, 0xffb050, Math.sin(a) * r, 0.2, Math.cos(a) * r, 0.05, 0.1, 0.05, lit(3))
    }
    k.bulb(0, 1, w * 0.8, 0xffb26a, 0.5, 6)
    k.bulb(0, 3, 2, 0xbfe2ff, 0.6, 9)
  },
  padmark: (k) => {
    // Paint on the floor: corners, a centre line, the number of the pad and lights along the long sides.
    const { c } = k,
      r = k.p.w ?? 9,
      kind = padClass(r),
      [w, d] = padSize(r),
      t = kind === 'small' ? 0.22 : 0.34,
      y = 0.012
    for (const a of [-1, 1])
      for (const b of [-1, 1]) {
        const l = Math.min(w, d) * 0.24
        c.mesh(unit, hazard, a * (w / 2 - l / 2), y, b * (d / 2), l, 0.012, t, paint).mesh(
          unit,
          hazard,
          a * (w / 2),
          y,
          b * (d / 2 - l / 2),
          t,
          0.012,
          l,
          paint,
        )
      }
    for (const a of [-1, 1])
      for (let z = -d / 2 + 2; z < d / 2 - 1; z += kind === 'small' ? 3 : 4.5)
        c.mesh(unit, edge(k), a * (w / 2), 0.02, z, 0.22, 0.03, 0.22, lit(2.4))
    if (kind !== 'small')
      for (let i = 0; i < 3; i++)
        for (const s of [-1, 1])
          c.mesh(unit, 0xc9ced2, s * 1.1, y, -d / 2 + 1.2 + i * 1.3, 2.6, 0.012, 0.34, {
            ...paint,
            rot: [0, s * 0.7, 0],
          })
    const size = kind === 'small' ? 3 : 5,
      n = String(k.p.n ?? 1).padStart(2, '0')
    k.mark(
      n,
      kind === 'large' ? -w / 2 + 3 : w / 2 - size * 0.9,
      0.02,
      kind === 'small' ? d / 2 - 1.8 : -d / 2 + 3.5,
      size,
      0xd8dce0,
      {
        rx: -Math.PI / 2,
        glow: 0.42,
        rz: Math.PI,
      },
    )
  },
  bayframe: (k) => {
    // Portal between the hall and a docking bay. Its number faces the hall, toward -z.
    const { c } = k,
      w = k.p.w ?? 36,
      h = k.p.h ?? 15,
      n = String(k.p.n ?? 1).padStart(2, '0')
    for (const s of [-1, 1]) {
      c.box(coat(k), s * (w / 2), h / 2, -0.3, 1.5, h, 2.14, { ...work, bevel: 0.2 })
      for (let y = 1.4; y < h - 1; y += 2.4)
        c.mesh(unit, edge(k), s * (w / 2 - 0.1), y, -1.38, 0.18, 1.3, 0.04, lit(1.8))
      c.at(s * (w / 2), 1, -1.39, 0, 0, Math.PI / 2, () => stripes(k, 0.3, 0, 0, 2, 0.7, 0.03, 0.34))
    }
    c.box(coat(k), 0, h - 0.5, -0.3, w + 1.5, 1.8, 2, { ...work, bevel: 0.2 })
    for (let i = 0; i < 9; i++)
      c.mesh(unit, edge(k), -w / 2 + 2 + (i * (w - 4)) / 8, h - 1.42, -0.5, 2.2, 0.06, 0.3, lit(2))
    c.box(dark, 0, h + 1.9, -1, 7.4, 4, 0.5, { ...work, bevel: 0.1 })
    k.mark(n, 0, h + 1.9, -1.28, 4.4, 0xf2f6f8, { ry: Math.PI, glow: 1.3 })
    for (const s of [-1, 1]) c.mesh(unit, edge(k), s * 3.4, h + 1.9, -1.27, 0.14, 3.4, 0.03, lit(2))
  },
  catwalk: (k) => {
    const { c } = k,
      w = k.p.w ?? 2,
      d = k.p.d ?? 40,
      n = Math.round(d / 6)
    c.box(iron, 0, -0.1, 0, w, 0.2, d, work)
    for (const s of [-1, 1]) {
      c.box(iron, s * w * 0.5, 1.05, 0, 0.07, 0.07, d, bare).box(
        iron,
        s * w * 0.5,
        0.55,
        0,
        0.04,
        0.04,
        d,
        bare,
      )
      for (let i = 0; i <= n; i++)
        c.mesh(unit, iron, s * w * 0.5, 0.5, -d / 2 + (d * i) / n, 0.06, 1.1, 0.06, bare)
      c.mesh(unit, edge(k), s * w * 0.51, -0.12, 0, 0.05, 0.07, d, lit(1.2))
    }
    for (let i = 0; i < n; i += 2)
      c.box(iron, 0, -1, -d / 2 + (d * (i + 0.5)) / n, w * 1.1, 0.24, 0.24, { ...bare, rot: [0, 0, 0.5] })
  },
  bridge: (k) => {
    k.c.at(0, 0, 0, 0, Math.PI / 2, 0, () =>
      bayProps.catwalk({ ...k, p: { ...k.p, w: k.p.d, d: k.p.w } } as Kit),
    )
    for (const s of [-1, 1])
      k.c
        .box(coat(k), s * (k.p.w ?? 20) * 0.36, 1.4, 0, 3.4, 2.6, 2.9, { ...work, bevel: 0.1 })
        .mesh(unit, 0x9fd8ff, s * (k.p.w ?? 20) * 0.36, 1.7, 0, 3.1, 0.8, 2.95, lit(0.9))
  },
  crane: (k) => {
    // Travelling hoist under the ceiling.
    const { c } = k,
      w = k.p.w ?? 24
    for (const s of [-1, 1]) c.box(hazard, 0, 0, s * 0.9, w, 1, 0.4, { ...work, bevel: 0.05 })
    for (const s of [-1, 1]) c.box(iron, s * w * 0.5, 0.3, 0, 1, 1, 3.4, work)
    for (let i = 0; i < 10; i++) c.mesh(unit, iron, -w * 0.45 + (i * w * 0.9) / 9, 0, 0, 0.14, 0.2, 1.8, bare)
    const x = w * 0.16,
      l = 8
    c.box(dark, x, -0.5, 0, 2.2, 1.3, 2.4, { ...work, bevel: 0.1 })
    for (const s of [-1, 1]) c.mesh(unit, soot, x + s * 0.5, -l / 2 - 1, 0, 0.06, l, 0.06, rubber)
    c.box(hazard, x, -l - 1.2, 0, 1.5, 0.7, 0.8, { ...work, bevel: 0.1 })
      .box(iron, x, -l - 2, 0, 0.26, 1, 0.26, work)
      .box(iron, x + 0.3, -l - 2.5, 0, 0.8, 0.24, 0.26, work)
      .mesh(unit, 0xffb030, x, -1.2, 1.1, 0.4, 0.16, 0.3, lit(3))
  },
  rackship: (k) => {
    // A fighter on its ceiling rail, ready to drop.
    const { c } = k
    c.box(iron, 0, 3.4, 0, 1.1, 0.6, 16, work)
    for (const z of [-3.4, 3.4])
      c.box(coat(k), 0, 2.3, z, 0.5, 2.4, 0.5, work).box(coat(k), 0, 1.2, z, 2.6, 0.4, 0.7, {
        ...work,
        bevel: 0.08,
      })
    const hull: HullId = k.theme === 'synod' ? 'stiletto' : 'talon'
    fighter(k, hull, 0, hull === 'talon' ? -1.6 : -5, 0, 0, 0)
  },
  tower: (k) => {
    // Flight control: a lit room behind glass over the entrance.
    const { c } = k,
      w = k.p.w ?? 20,
      h = k.p.h ?? 5
    c.box(coat(k), 0, h / 2, 0.9, w, h, 2.2, { ...work, bevel: 0.25 })
      .mesh(
        unit,
        k.theme === 'synod' ? 0xff8a60 : 0xbfe0ff,
        0,
        h * 0.62,
        2.02,
        w * 0.9,
        h * 0.36,
        0.05,
        lit(0.75),
      )
      .box(iron, 0, h * 0.4, 2.3, w * 0.94, 0.2, 0.7, work)
    for (let i = 0; i <= 10; i++)
      c.box(iron, -w * 0.45 + i * w * 0.09, h * 0.62, 2.08, 0.16, h * 0.4, 0.12, work)
    for (let i = 0; i < 6; i++)
      c.mesh(unit, soot, -w * 0.38 + i * w * 0.15, h * 0.53, 2.07, 0.5, h * 0.16, 0.03, rubber)
    k.mark(k.theme.toUpperCase(), 0, h * 0.2, 2.06, h * 0.34, 0xf2f6f8, { glow: 1.5 })
    for (const s of [-1, 1])
      c.limb(iron, [s * w * 0.4, h, 1], [s * w * 0.4, h + 3, 1], 0.07, 0.03, bare).mesh(
        bud,
        0xff4030,
        s * w * 0.4,
        h + 3,
        1,
        0.24,
        0.24,
        0.24,
        lit(3),
      )
    k.bulb(0, h * 0.5, 4, k.theme === 'synod' ? 0xff8a60 : 0xbfe0ff, 0.7, 16)
  },
  runway: (k) => {
    const w = k.p.w ?? 10,
      d = k.p.d ?? 100,
      n = Math.round(d / 5)
    for (const s of [-1, 1]) {
      k.c.mesh(unit, 0xc9ced2, s * w * 0.5, 0.012, 0, 0.3, 0.012, d, paint)
      for (let i = 0; i < n; i++)
        k.c.mesh(
          unit,
          edge(k),
          s * (w * 0.5 + 0.5),
          0.02,
          -d / 2 + (d * (i + 0.5)) / n,
          0.16,
          0.03,
          0.8,
          lit(2.6),
        )
    }
    for (let i = 0; i < n; i += 2)
      k.c.mesh(unit, 0xc9ced2, 0, 0.012, -d / 2 + (d * (i + 0.5)) / n, 0.34, 0.012, 2.6, paint)
  },
  floorname: (k) => {
    k.mark('HANGAR', 0, 0.02, 0, 2.6, 0xc9ced2, { rx: -Math.PI / 2, glow: 0.34 })
    for (const s of [-1, 1]) stripes(k, 0, 0.012, s * 1.9, 12, 0.012, 0.24, 0.6)
  },
  door: (k) => {
    // The big lit sign over a doorway, in the color of what waits behind it.
    const { c } = k,
      w = k.p.w ?? 5,
      h = Math.min(1.35, w * 0.21),
      hue = hueOf(k.p.text)
    c.box(dark, 0, 0, 0.3, w, h, 0.3, { ...work, bevel: 0.06 }).box(
      coat(k),
      0,
      h / 2 + 0.1,
      0.3,
      w + 0.3,
      0.2,
      0.5,
      work,
    )
    c.mesh(unit, hue, 0, -h / 2 - 0.05, 0.34, w, 0.09, 0.26, lit(2.6))
    for (const s of [-1, 1])
      c.mesh(unit, hue, s * (w / 2 + 0.05), 0, 0.34, 0.08, h, 0.26, lit(2)).box(
        iron,
        s * w * 0.4,
        0,
        0,
        0.16,
        0.2,
        0.5,
        work,
      )
    k.mark('both:' + k.p.text, 0, 0, 0.47, h * 1.02, hue, { glow: 1.9, w: w - 0.5 })
    k.bulb(0, -0.4, 1.6, hue, 1, 5 + w)
    // Arrow shaped light on the floor in front.
    k.mark('arrow', 0, 0.02 - (k.p.y ?? 0), 1.6, 1.5, hue, { rx: -Math.PI / 2, glow: 0.8 })
  },
  guide: (k) => {
    // Direction board: one row per place, arrows on the side where it lies.
    const { c } = k,
      list = k.p.list ?? [],
      left = list.filter((e) => e[1] === 'left'),
      right = list.filter((e) => e[1] === 'right'),
      mid = list.filter((e) => e[1] === 'on' || e[1] === 'back'),
      cols = [left, mid, right].filter((l) => l.length),
      rows = Math.max(...cols.map((l) => l.length)),
      q = 0.52,
      each = 3.9,
      w = cols.length * each + 0.3,
      h = rows * q + 0.24
    c.box(dark, 0, 0, 0, w, h, 0.16, { ...work, bevel: 0.05 })
      .box(coat(k), 0, h / 2 + 0.07, 0, w + 0.2, 0.14, 0.3, work)
      .box(coat(k), 0, -h / 2 - 0.05, 0, w + 0.2, 0.1, 0.3, work)
    for (const s of [-1, 1])
      c.limb(iron, [s * w * 0.42, h / 2, 0], [s * w * 0.42, h / 2 + 2.4, 0], 0.045, 0.045, bare)
    cols.forEach((l, i) => {
      const x = -w / 2 + 0.15 + i * each
      if (i) c.mesh(unit, 0x3a4047, x, 0, 0.085, 0.03, h * 0.84, 0.01, paint)
      l.forEach(([kind, way], j) => {
        const y = h / 2 - 0.12 - (j + 0.5) * q,
          hue = hueOf(kind),
          turn = { left: Math.PI / 2, right: -Math.PI / 2, on: 0, back: 0 }[way]
        k.mark('arrow', x + (way === 'right' ? each - 0.4 : 0.36), y, 0.09, q * 0.86, 0xe8eef2, {
          rz: turn,
          glow: 1.1,
        })
        k.mark('both:' + kind, x + (way === 'right' ? each - 0.74 : 0.7), y, 0.09, q * 0.96, hue, {
          align: way === 'right' ? 1 : -1,
          glow: 1.5,
          w: each - 1,
        })
      })
    })
  },
  neon: (k) => {
    // Loose tubes bent into signs nobody reads any more.
    const { c } = k,
      n = k.p.n ?? 0,
      hue = [0xff3f8f, 0x3fe0ff, 0xffb12a, 0x8f6fff][n % 4],
      b = [0x3fe0ff, 0xffb12a, 0xff3f8f, 0x6fffa0][n % 4]
    c.box(dark, 0, 0, 0.06, 2, 1.5, 0.1, { ...work, bevel: 0.04 })
    if (n === 0) {
      c.ring(hue, 0, 0.1, 0.16, 0.45, 0.035, lit(3)).ring(hue, 0.18, 0.18, 0.18, 0.36, 0.025, lit(2))
      c.mesh(unit, b, 0, -0.55, 0.16, 1.4, 0.06, 0.05, lit(2.6))
    } else if (n === 1)
      for (let i = 0; i < 3; i++)
        for (const s of [-1, 1])
          c.mesh(unit, i % 2 ? b : hue, s * 0.3, 0.4 - i * 0.42, 0.16, 0.74, 0.06, 0.05, {
            ...lit(2.8),
            rot: [0, 0, -s * 0.6],
          })
    else if (n === 2) {
      for (const s of [-1, 1])
        c.mesh(unit, hue, s * 0.28, 0.16, 0.16, 0.8, 0.06, 0.05, { ...lit(2.8), rot: [0, 0, s * 0.95] })
      c.mesh(unit, hue, 0, -0.34, 0.16, 0.06, 0.5, 0.05, lit(2.8)).mesh(
        unit,
        b,
        0,
        -0.58,
        0.16,
        0.7,
        0.06,
        0.05,
        lit(2.8),
      )
    } else
      for (let i = 0; i < 6; i++)
        c.mesh(
          unit,
          i % 2 ? b : hue,
          -0.7 + i * 0.28,
          0.1 * Math.sin(i * 2),
          0.16,
          0.06,
          0.9 - (i % 3) * 0.2,
          0.05,
          lit(2.8),
        )
    k.bulb(0, 0, 1.2, hue, 0.8, 6)
  },
}
