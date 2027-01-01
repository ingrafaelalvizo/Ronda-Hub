// The Keepers' ship. A closed freighter with a walkable cabin that matches the colliders in ground.ts.
import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { rng } from '../common/net'
import { Clay, clayMaterial, solid, type ClayMaterial, type Finish } from './clay'
import { deck as f, pad } from './ground'
import { batteries, liveries } from './data'
import { sweep } from './sculpt'

const steel: Finish = { metal: 0.6, rough: 0.45 },
  plate: Finish = { metal: 0.25, rough: 0.6 },
  soft: Finish = { rough: 0.9 }
const dark = 0x22262c,
  grey = 0x5c626b,
  hazard = 0xd9a02e,
  amber = 0xff9a3c,
  soot = 0x16171a
const along: [number, number, number] = [Math.PI / 2, 0, 0] // tubes that lie fore and aft
type P3 = [number, number, number]
export type Hull = {
  root: T.Group
  outfit: (frame: number, paint: number, gun: number) => void
  ramp: T.Group
  door: T.Group
  flames: T.Mesh[]
  reels: T.Group[]
  star: T.Group
  turret: T.Group
  cabin: ClayMaterial
  glass: T.Mesh
  stick: T.Group
  seats: T.Group[] // gunner seats, folded away until somebody sits down
  tele: { ring: T.Object3D; glow: T.Mesh; beam: T.Mesh; lamp: T.Mesh; gauge: T.Mesh }
  setTele: (charge: number, ready: number, t: number) => void // both 0..1: jump charge, and how far the coil recovered
}
const mix = new T.Color(),
  white = new T.Color(1, 1, 1)
const tone = (hex: number, k: number) => mix.setHex(hex).multiplyScalar(k).getHex()
// Block letters, five rows of three. Numbers and the few letters the yard stencils.
const font: Record<string, string> = {
  0: '111101101101111',
  1: '010110010010111',
  2: '111001111100111',
  3: '111001111001111',
  4: '101101111001001',
  5: '111100111001111',
  6: '111100111101111',
  7: '111001010010010',
  8: '111101111101111',
  9: '111101111001111',
  G: '111100101101111',
  K: '101110100110101',
  A: '010101111101101',
  E: '111100110100111',
  T: '111010010010010',
  L: '100100100100111',
  X: '101101010101101',
  Y: '101101010010010',
  '-': '000000111000000',
  '!': '010010010000010',
}
// Stencil on a plane of the current frame: text runs along x and faces +z.
function stencil(
  c: Clay,
  text: string,
  x: number,
  y: number,
  z: number,
  size: number,
  color: number,
  o: Finish = soft,
) {
  const u = size / 5,
    from = x - ((text.length * 4 - 1) * u) / 2
  ;[...text].forEach((ch, k) =>
    [...(font[ch] ?? '')].forEach(
      (b, i) =>
        b === '1' &&
        c.box(color, from + (k * 4 + (i % 3) + 0.5) * u, y + (2 - Math.floor(i / 3)) * u, z, u, u, 0.012, {
          bevel: 0,
          ...o,
        }),
    ),
  )
}
// Warning tape along x.
function tape(c: Clay, x: number, y: number, z: number, long: number, tall: number, d = 0.02) {
  const n = Math.max(3, Math.round(long / (tall * 1.1)))
  for (let i = 0; i < n; i++)
    c.box(i % 2 ? soot : hazard, x - long / 2 + ((i + 0.5) * long) / n, y, z, long / n + 0.004, tall, d, {
      ...soft,
      bevel: 0,
    })
}
// Replace only the exterior mesh. The walkable cabin and its moving parts remain intact.
function shell(frame: number, paint: number, gun: number) {
  const { body: cream, stripe, trim: navy } = liveries[paint]
  const o = new Clay(),
    r = rng(frame * 97 + 11)
  const worn = (hex: number, k = 1) => tone(hex, k * (0.5 + r() * 0.24))
  // A heavy part: dark core, and separate plates with open seams over its upper and lower faces.
  const slab = (
    color: number,
    w: number,
    h: number,
    d: number,
    nx: number,
    nz: number,
    fin: Finish = plate,
  ) => {
    o.box(tone(navy, 0.55), 0, 0, 0, w, h, d, { ...steel, bevel: Math.min(0.12, h * 0.3) })
    for (let i = 0; i < nx; i++)
      for (let k = 0; k < nz; k++)
        for (const up of [1, -1]) {
          const q = r(),
            cw = w / nx,
            cd = d / nz
          if (q < 0.06) continue
          o.box(
            q > 0.9 ? worn(navy) : worn(color),
            -w / 2 + cw * (i + 0.5),
            (up * h) / 2,
            -d / 2 + cd * (k + 0.5),
            cw - 0.05,
            0.05 + q * 0.05,
            cd - 0.05,
            { ...fin, bevel: 0.02 },
          )
        }
  }
  // Small machinery scattered over a flat patch of the current frame, growing toward +y.
  const gear = (w: number, d: number, n: number, tall = 0.22) => {
    for (let i = 0; i < n; i++) {
      const a = 0.12 + r() * 0.4,
        b = 0.12 + r() * 0.4,
        h = tall * (0.3 + r()),
        x = (r() - 0.5) * (w - a),
        z = (r() - 0.5) * (d - b),
        q = r()
      if (q < 0.18) o.tube(worn(grey), x, h / 2, z, a * 0.7, h, a * 0.7, { ...steel, sides: 10 })
      else
        o.box(q < 0.5 ? worn(navy, 1.2) : q < 0.9 ? worn(grey) : worn(stripe), x, h / 2, z, a, h, b, {
          ...steel,
          bevel: 0.02,
        })
    }
  }
  const vent = (w: number, h: number, n: number) => {
    // Louvres on a face that looks toward +z.
    o.box(soot, 0, 0, 0, w, h, 0.06, soft)
    for (let i = 0; i < n; i++)
      o.box(worn(grey), 0, -h / 2 + ((i + 0.5) * h) / n, 0.05, w * 0.92, (h / n) * 0.5, 0.05, {
        ...steel,
        rot: [0.6, 0, 0],
        bevel: 0.01,
      })
  }
  const lamp = (
    color: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    glow = 2.4,
  ) => o.box(color, x, y, z, w, h, d, { glow, bevel: 0.01 })
  // ---- Pressure hull ----
  o.box(tone(navy, 0.6), 0, 0.72, -1, 7.7, 0.9, 16.9, { ...steel, bevel: 0.2 })
  o.box(tone(navy, 0.8), 0, 0.3, -1, 5.2, 0.3, 14, steel)
  const spans: [number, number][] = [
      [-8.6, 1.6],
      [-3.2, 2.2],
      [1.7, 3.2],
      [6.4, 2.4],
    ],
    panes: [number, number][] = [
      [-6.05, 3.5],
      [-1, 2.2],
      [4.25, 1.9],
    ]
  for (const s of [-1, 1]) {
    const core = tone(0x3a3c42, 0.6)
    o.box(core, s * 3.86, f + 0.45, -1, 0.2, 1, 17, steel)
    o.box(core, s * 3.86, f + 2.95, -1, 0.2, 1.1, 17, steel)
    for (const [z, d] of spans) o.box(core, s * 3.86, f + 1.7, z, 0.2, 1.5, d, steel)
    // Everything below is drawn on the side of the hull: x runs aft to fore as read from outside, +z points out.
    o.at(s * 3.96, f, -1, 0, (s * Math.PI) / 2, 0, () => {
      const at = (z: number) => -s * (z + 1)
      // One big plate with its bolts, and now and then a hatch, a scribed line or a patch.
      const sheet = (from: number, to: number, y: number, h: number, color = cream, clean = false) => {
        const q = clean ? 0.8 : r(),
          w = to - from - 0.05,
          x = at((from + to) / 2),
          z = 0.03 + q * 0.035,
          face = z + 0.042
        const skin = worn(color, 1.08)
        o.box(skin, x, y, z, w, h - 0.05, 0.08, { ...plate, bevel: 0.02 })
        for (const a of [-1, 1])
          for (const b of [-1, 1])
            o.box(tone(grey, 0.5), x + a * (w / 2 - 0.08), y + b * (h / 2 - 0.1), face, 0.035, 0.035, 0.015, {
              ...steel,
              bevel: 0,
            })
        if (q < 0.3)
          o.box(tone(soot, 1.2), x, y, face - 0.006, w * 0.62, h * 0.62, 0.01, soft).box(
            worn(color, 0.95),
            x,
            y,
            face,
            w * 0.62 - 0.03,
            h * 0.62 - 0.03,
            0.02,
            { ...plate, bevel: 0.008 },
          )
        else if (q < 0.5)
          o.box(soot, x + (r() - 0.5) * w * 0.5, y, face - 0.005, 0.016, h - 0.08, 0.006, {
            ...soft,
            bevel: 0,
          })
        else if (q < 0.66) {
          const k = x + (r() - 0.5) * w * 0.4
          o.box(worn(r() > 0.5 ? grey : navy, 1.1), k, y + (r() - 0.5) * h * 0.3, face, 0.4, h * 0.42, 0.03, {
            ...steel,
            bevel: 0.01,
          })
        } else if (q > 0.9)
          o.box(worn(0x6a4a34), x + w * 0.2, y - h * 0.2, face, w * 0.4, h * 0.4, 0.02, {
            ...steel,
            bevel: 0.008,
          })
      }
      const cuts = [-9.3, -7.8, -6.05, -4.3, -2.1, 0.1, 1.7, 3.3, 5.2, 7.3]
      for (let i = 1; i < cuts.length; i++) {
        const a = cuts[i - 1],
          b = cuts[i]
        sheet(a, b, 2.93, 0.88, cream, (a >= -7.8 && b <= -4.3) || a === 3.3) // room for the serial
        sheet(a, b, 0.14, 0.62)
        sheet(a, b, -0.53, 0.42, navy)
        if (panes.some(([z, d]) => a >= z - d / 2 - 0.01 && b <= z + d / 2 + 0.01)) continue
        sheet(a, b, 2.08, 0.72)
        sheet(a, b, 1.25, 0.84)
      }
      o.box(worn(navy, 1.1), at(-1), 3.47, 0.04, 16.6, 0.18, 0.14, plate)
      for (const z of [-7.8, -4.3, -2.1, 0.1, 3.3, 5.2]) {
        o.box(tone(grey, 0.62), at(z), 2.93, 0.08, 0.16, 0.9, 0.16, { ...steel, bevel: 0.03 })
        o.box(tone(grey, 0.62), at(z), 0.1, 0.08, 0.16, 0.7, 0.16, { ...steel, bevel: 0.03 })
      }
      o.box(worn(stripe, 1.35), at(-1), 0.66, 0.05, 16.6, 0.2, 0.1, plate)
      o.box(worn(stripe, 1.2), at(-1), 0.5, 0.05, 16.6, 0.05, 0.1, plate)
      // Windows: heavy frames, bolts and the light that leaks past the seal.
      for (const [z, d] of panes) {
        const x = at(z)
        for (const y of [0.93, 2.47])
          o.box(tone(grey, 0.7), x, y, 0.09, d + 0.22, 0.14, 0.2, { ...steel, bevel: 0.03 })
        for (const k of [-1, 1])
          o.box(tone(grey, 0.7), x + (k * (d + 0.1)) / 2, 1.7, 0.09, 0.14, 1.5, 0.2, {
            ...steel,
            bevel: 0.03,
          })
        for (let i = 1; i < d; i++)
          o.box(tone(grey, 0.55), x - d / 2 + i * (d / Math.ceil(d)), 1.7, 0.05, 0.06, 1.5, 0.08, steel)
        lamp(0xffb25e, x, 2.37, 0.1, d - 0.1, 0.05, 0.05, 2.2)
        for (let i = 0; i <= 6; i++)
          for (const y of [0.93, 2.47])
            o.box(tone(grey, 1.1), x - d / 2 + (i * d) / 6, y, 0.2, 0.05, 0.05, 0.03, steel)
      }
      // Service modules between the windows.
      o.at(at(-3.2), 1.66, 0.1, 0, 0, 0, () => {
        o.box(worn(cream, 0.9), 0, 0, 0.1, 1.5, 1.25, 0.3, { ...plate, bevel: 0.08 })
        o.at(-0.3, 0.1, 0.27, 0, 0, 0, () => vent(0.75, 0.85, 7))
        for (const y of [0.4, 0.1, -0.2])
          o.tube(worn(y ? 0x8a5a30 : grey), 0.42, y, 0.3, 0.2, 0.26, 0.2, { ...steel, sides: 10 })
        tape(o, 0, -0.55, 0.26, 1.4, 0.09)
      })
      o.at(at(-6), 2.95, 0.13, 0, 0, 0, () => {
        stencil(o, 'GK-' + [11, 24, 38, 52, 77][frame], 0, 0, 0, 0.6, tone(navy, 0.9))
        for (let i = 0; i < 9; i++)
          o.box(tone(navy, 0.8), -1.55 + i * 0.08, -0.36, 0, 0.024 + (i % 3) * 0.012, 0.08, 0.02, {
            ...soft,
            bevel: 0,
          })
      })
      stencil(o, String(frame + 1).padStart(2, '0'), at(4.3), 2.95, 0.13, 0.5, tone(stripe, 0.9))
      for (const z of [-8.75, 6.55])
        o.at(at(z), 2.3, 0.1, 0, 0, 0, () => {
          // Reaction thrusters, blackened by use.
          o.box(worn(grey), 0, 0, 0.06, 0.7, 0.7, 0.24, { ...steel, bevel: 0.05 })
          for (const [x, y, a] of [
            [0.2, 0, -1],
            [-0.2, 0, 1],
          ])
            o.tube(soot, x, y, 0.26, 0.24, 0.3, 0.24, {
              ...steel,
              rot: [1.57, 0, a * 0.6],
              top: 0.32,
              sides: 10,
            })
          o.box(tone(soot, 1.3), 0, 0.5, 0.01, 0.55, 0.4, 0.03, soft)
        })
      // Pipes, brackets, a ladder and a fuel cap low on the flank.
      for (const [y, t, k] of [
        [-0.36, 0.09, 0x7a4426],
        [-0.25, 0.06, 0x4c5158],
      ] as P3[]) {
        o.tube(k, at(-1), y, 0.13, t, 15.4, t, { ...steel, rot: [0, 0, 1.571], sides: 8 })
        for (let z = -8; z < 7; z += 2.1) o.box(dark, at(z), y, 0.1, 0.1, t + 0.06, 0.14, steel)
      }
      for (const k of [-0.2, 0.2]) o.box(worn(grey), at(6.5) + k, 1.1, 0.14, 0.05, 1.9, 0.05, steel)
      for (let i = 0; i < 6; i++) o.box(worn(grey), at(6.5), 0.3 + i * 0.32, 0.14, 0.42, 0.04, 0.05, steel)
      o.tube(worn(stripe, 1.3), at(-5), -0.02, 0.12, 0.5, 0.1, 0.5, { ...steel, rot: along, sides: 14 })
      o.tube(dark, at(-5), -0.02, 0.17, 0.3, 0.08, 0.3, { ...steel, rot: along, sides: 6 })
      // Streaks of rust under every seam that leaks.
      for (let i = 0; i < 16; i++)
        o.box(
          tone(0x5a3018, 0.35 + r() * 0.4),
          at(-9 + r() * 16),
          0.3 + r() * 0.25,
          0.075,
          0.03 + r() * 0.07,
          0.2 + r() * 0.4,
          0.012,
          { ...soft, bevel: 0 },
        )
      for (let i = 0; i < 5; i++)
        o.box(0xffc26a, at(-8 + i * 3.5), -0.72, 0.03, 0.22, 0.05, 0.05, { glow: 1.6, bevel: 0.01 })
    })
    // Chamfers turn the box into armour.
    for (let i = 0; i < 7; i++) {
      const z = -8.3 + i * 2.43
      o.box(worn(cream), s * 3.72, f + 3.66, z, 0.66, 0.16, 2.36, {
        ...plate,
        rot: [0, 0, -s * 0.7],
        bevel: 0.03,
      })
      o.box(worn(navy), s * 3.66, 0.34, z, 0.7, 0.14, 2.36, { ...plate, rot: [0, 0, s * 0.75], bevel: 0.03 })
    }
    engine(s)
    // Landing legs: knee, piston and a foot that has met a lot of rock.
    for (const z of [-6.4, 4.4]) {
      o.box(worn(navy, 1.2), s * 3.25, 0.62, z, 0.7, 0.5, 1.1, { ...steel, bevel: 0.08 })
      o.limb(tone(grey, 0.8), [s * 3.3, 0.8, z], [s * 4.3, 0.16, z], 0.16, 0.13, steel)
      o.limb(0x9aa0a8, [s * 3.1, 0.42, z + 0.28], [s * 4.12, 0.14, z + 0.2], 0.05, 0.05, steel)
      o.limb(0x9aa0a8, [s * 3.1, 0.42, z - 0.28], [s * 4.12, 0.14, z - 0.2], 0.05, 0.05, steel)
      o.tube(dark, s * 4.35, 0.08, z, 1.1, 0.16, 1.1, steel)
      o.tube(hazard, s * 4.35, 0.15, z, 0.7, 0.05, 0.7, soft)
      for (let i = 0; i < 4; i++)
        o.box(
          tone(grey, 0.7),
          s * 4.35 + Math.cos(i * 1.571) * 0.5,
          0.06,
          z + Math.sin(i * 1.571) * 0.5,
          0.24,
          0.12,
          0.24,
          steel,
        )
    }
    for (const z of [-7.6, 5.8]) {
      o.tube(dark, s * 2.2, 0.16, z, 0.5, 0.16, 0.5, steel)
      o.tube(0xfff0d0, s * 2.2, 0.075, z, 0.36, 0.03, 0.36, { glow: 3 })
    }
  }
  function engine(s: number) {
    const x = s * 7.2,
      y = f + 1.8
    // Pylon.
    o.at(s * 5.35, f + 1.5, 3.1, 0, 0, s * 0.12, () => slab(cream, 3.1, 0.42, 5, 3, 4))
    o.box(worn(stripe, 1.3), s * 5.4, f + 1.78, 1.2, 2.5, 0.08, 0.4, { ...plate, rot: [0, 0, s * 0.12] })
    o.limb(grey, [s * 3.9, f + 0.5, 1.4], [s * 6.2, f + 1.2, 1.9], 0.09, 0.09, steel)
    o.limb(grey, [s * 3.9, f + 0.5, 4.6], [s * 6.2, f + 1.2, 4.3], 0.09, 0.09, steel)
    o.at(x, y, 0, 0, 0, 0, () => {
      const drum = (color: number, z: number, d: number, long: number, fin: Finish = plate, top = 0.5) =>
        o.tube(color, 0, 0, z, d, long, d, { ...fin, rot: along, sides: 24, bevel: 0.05, top })
      const round = (n: number, draw: (a: number, i: number) => void, a0 = 0) => {
        for (let i = 0; i < n; i++) {
          const a = a0 + (i * 6.2832) / n
          o.at(0, 0, 0, 0, 0, a, () => draw(a, i))
        }
      }
      // Intake with a stopped fan.
      o.ring(worn(stripe, 1.25), 0, 0, -0.72, 1.12, 0.13, plate)
      drum(soot, -0.35, 2.05, 0.6, steel)
      round(11, () => o.box(0x3a3e45, 0, 0.55, -0.64, 0.24, 0.9, 0.05, { ...steel, rot: [0, 0.7, 0] }))
      o.cone(tone(stripe, 0.7), 0, 0, -0.82, 0.5, 0.5, 0.5, { ...plate, rot: [-1.571, 0, 0], sides: 14 })
      // Cowling in eight petals with open seams, then bare machinery.
      drum(dark, 0.55, 2.42, 2.1, steel)
      round(8, (_, i) =>
        o.box(i === 3 ? worn(navy, 1.1) : worn(cream), 0, 1.2, 0.5, 0.92, 0.13, 1.95, {
          ...plate,
          bevel: 0.05,
        }),
      )
      o.ring(worn(stripe, 1.3), 0, 0, 1.3, 1.26, 0.06, plate)
      drum(0x23262b, 2.2, 1.9, 1.6, steel)
      round(10, (a, i) => {
        o.tube([0x7a4426, 0x5c626b, 0x3b3f46][i % 3], 0, 1.02, 2.2, 0.16, 1.5, 0.16, {
          ...steel,
          rot: along,
          sides: 8,
        })
        if (i % 3 === 0)
          o.box(worn(grey), 0.2, 1.08, 1.8 + Math.abs(Math.sin(a * 3)) * 0.7, 0.3, 0.24, 0.4, {
            ...steel,
            bevel: 0.03,
          })
      })
      for (const z of [1.75, 2.65]) o.ring(0x3b3f46, 0, 0, z, 1.06, 0.05, steel)
      lamp(amber, 0, 1.13, 2.2, 0.14, 0.05, 0.14, 2)
      drum(dark, 3.95, 2.34, 1.9, steel)
      round(8, (_, i) => {
        o.box(worn(cream, 0.9), 0, 1.16, 3.95, 0.88, 0.13, 1.8, { ...plate, bevel: 0.05 })
        if (i % 2) for (let k = 0; k < 4; k++) o.box(soot, 0, 1.235, 3.5 + k * 0.26, 0.5, 0.02, 0.1, soft)
      })
      // Heat has taken the paint off the last third.
      drum(0x40332c, 5.2, 2.3, 0.7, { metal: 0.7, rough: 0.5 })
      drum(0x2b2526, 5.75, 2.22, 0.5, { metal: 0.75, rough: 0.45 })
      o.ring(0x5a3a2a, 0, 0, 5.52, 1.13, 0.05, steel)
      round(14, (_, i) =>
        o.box([0x1c1b1f, 0x2a2224, 0x23242e][i % 3], 0, 1.0, 6.45, 0.42, 0.07, 1.15, {
          metal: 0.8,
          rough: 0.4,
          rot: [0.1, 0, 0],
          bevel: 0.02,
        }),
      )
      drum(0x0c0b0c, 6.1, 1.7, 0.5, soft)
      o.ring(0xff6a24, 0, 0, 6.38, 0.66, 0.05, { glow: 1.5 })
      o.ring(0xff8a3a, 0, 0, 6.38, 0.3, 0.035, { glow: 1.1 })
      round(6, () => o.box(0x1a1a1c, 0, 0.45, 6.42, 0.07, 0.62, 0.06, steel))
      o.box(s < 0 ? 0xff4a3a : 0x43ff8a, s * 1.32, 0, 1, 0.1, 0.14, 0.4, { glow: 3 })
    })
  }
  // ---- Roof ----
  o.box(tone(navy, 0.6), 0, f + 3.62, -1, 7.5, 0.34, 17, { ...steel, bevel: 0.1 })
  for (let i = 0; i < 4; i++)
    for (let k = 0; k < 9; k++) {
      const q = r()
      if (q > 0.05)
        o.box(
          q > 0.9 ? worn(navy) : worn(cream),
          -2.55 + i * 1.7,
          f + 3.79,
          -8.55 + k * 1.89,
          1.66,
          0.05 + q * 0.05,
          1.85,
          { ...plate, bevel: 0.02 },
        )
    }
  o.box(worn(stripe, 1.35), 0, f + 3.87, -1.4, 1.1, 0.04, 4.2, plate)
  o.tube(tone(navy, 0.9), 0, f + 3.98, -4.6, 2.5, 0.34, 2.5, { ...steel, sides: 20 }) // pedestal of the dorsal gun
  o.ring(worn(stripe, 1.2), 0, f + 4.1, -4.6, 1.2, 0.05, { ...plate, rot: along })
  o.tube(tone(navy, 0.9), 0, f + 4.1, 3.6, 1.8, 0.5, 1.8, { ...steel, sides: 18 })
  for (const s of [-1, 1]) {
    // Radiators, ducts, rails.
    o.at(s * 2.35, f + 3.84, -0.9, 0, 0, 0, () => {
      o.box(dark, 0, 0.06, 0, 1.5, 0.14, 3.6, steel)
      for (let i = 0; i < 15; i++)
        o.box(worn(grey), 0, 0.2, -1.65 + i * 0.235, 1.36, 0.2, 0.06, {
          ...steel,
          rot: [0.35, 0, 0],
          bevel: 0.01,
        })
    })
    o.box(worn(cream, 0.85), s * 2.3, f + 4.02, 3.6, 1.35, 0.42, 2.9, { ...steel, bevel: 0.1 })
    o.at(s * 2.3, f + 4.22, 3.6, 0, 0, 0, () => gear(1.1, 2.6, 9, 0.2))
    o.at(s * 2.3, f + 4.0, 5.07, 0, 0, 0, () => vent(1.1, 0.3, 4))
    o.at(s * 1.5, f + 3.84, -7.6, 0, 0, 0, () => gear(2.4, 1.6, 9, 0.16))
    for (const [x, t, k] of [
      [1.25, 0.12, 0x7a4426],
      [1.43, 0.08, 0x4c5158],
    ] as P3[])
      o.tube(k, s * x, f + 3.93, 1.2, t, 9, t, { ...steel, rot: along, sides: 8 })
    for (let z = -8.6; z < 7; z += 1.55)
      o.limb(tone(grey, 0.9), [s * 3.25, f + 3.75, z], [s * 3.3, f + 4.02, z], 0.022, 0.022, {
        ...steel,
        plain: true,
        sides: 5,
      })
    o.tube(tone(grey, 0.9), s * 3.3, f + 4.02, -0.85, 0.045, 15.5, 0.045, { ...steel, rot: along, sides: 6 })
    o.limb(grey, [s * 3.1, f + 3.8, -6.4], [s * 3.4, f + 5.9, -5.7], 0.045, 0.014, steel)
  }
  // Comms mast, dish and a red light that still works.
  o.at(-1.1, f + 3.9, 6.2, 0, 0, 0, () => {
    o.tube(dark, 0, 0.2, 0, 0.6, 0.4, 0.6, steel).limb(grey, [0, 0.3, 0], [0, 1.9, 0], 0.07, 0.04, steel)
    for (const y of [0.9, 1.25, 1.6]) o.box(grey, 0, y, 0, 0.9 - y * 0.3, 0.035, 0.035, steel)
    lamp(0xff3a22, 0, 1.98, 0, 0.1, 0.1, 0.1, 3)
  })
  o.at(1.2, f + 4.25, 6.1, 0.7, 0.5, 0, () => {
    o.dome(worn(cream), 0, 0, 0, 1.5, -0.55, 1.5, plate).dome(
      tone(grey, 0.5),
      0,
      0.02,
      0,
      1.36,
      -0.42,
      1.36,
      steel,
    )
    for (const a of [0, 2.1, 4.2])
      o.limb(grey, [Math.cos(a) * 0.55, 0, Math.sin(a) * 0.55], [0, 0.55, 0], 0.016, 0.016, {
        ...steel,
        plain: true,
        sides: 5,
      })
    o.box(tone(stripe, 0.8), 0, 0.57, 0, 0.13, 0.13, 0.13, steel)
  })
  o.limb(grey, [1.2, f + 3.8, 6.2], [1.2, f + 4.1, 6.1], 0.12, 0.1, steel)
  // ---- Nose ----
  const chin = new T.Shape()
  for (const [i, [z, y]] of [
    [9.3, 0.25],
    [10.2, 0.3],
    [11.1, 0.85],
    [11.2, 1.25],
    [10.6, 1.8],
    [9.3, 2.1],
  ].entries())
    i ? chin.lineTo(z, y) : chin.moveTo(z, y)
  chin.closePath()
  const beak = new T.ExtrudeGeometry(chin, {
    depth: 3.5,
    bevelThickness: 0.07,
    bevelSize: 0.07,
    bevelSegments: 1,
  })
  o.mesh(beak, worn(cream, 1.1), -1.75, 0, 0, 1, 1, 1, { ...plate, rot: [0, Math.PI / 2, 0] })
  beak.dispose()
  o.box(tone(navy, 0.7), 0, f + 0.3, -9.75, 7.7, 1.05, 1, { ...steel, bevel: 0.2 })
  for (const s of [-1, 1]) {
    o.box(worn(cream), s * 2.85, f + 0.62, -9.95, 1.95, 0.5, 0.9, {
      ...plate,
      bevel: 0.12,
      rot: [-0.25, 0, 0],
    })
    o.box(worn(navy, 1.1), s * 2.85, f - 0.28, -10, 1.95, 0.4, 0.9, {
      ...plate,
      bevel: 0.1,
      rot: [0.3, 0, 0],
    })
    o.box(dark, s * 1.15, 1.5, -11.0, 0.66, 0.3, 0.3, { ...steel, bevel: 0.05 })
    o.box(0xfff0d0, s * 1.15, 1.5, -11.17, 0.52, 0.18, 0.04, { glow: 3.2, bevel: 0.02 })
    o.limb(dark, [s * 1.45, 0.75, -10.95], [s * 1.45, 0.75, -11.35], 0.06, 0.06, steel) // tow hooks
    o.limb(dark, [s * 1.45, 0.75, -11.35], [s * 1.2, 0.75, -11.35], 0.06, 0.05, steel)
    o.box(0x26282c, s * 0.6, f + 1.05, -9.78, 0.05, 0.06, 1.1, { ...steel, rot: [0, 0, s * 0.9] })
  }
  o.at(0, 1.02, -11.2, -0.1, Math.PI, 0, () => vent(1.5, 0.3, 4))
  o.at(0, 1.98, -10.28, -0.95, Math.PI, 0, () => stencil(o, 'GK', 0, 0, 0.1, 0.42, tone(navy, 0.9)))
  o.at(0, 0.58, -10.72, 0.55, Math.PI, 0, () => tape(o, 0, 0, 0.08, 3.1, 0.2))
  o.box(worn(cream), 0, f + 3.35, -9.55, 7.7, 0.5, 0.6, { ...plate, bevel: 0.12 })
  for (let i = 0; i < 5; i++)
    o.box(worn(cream), -3 + i * 1.5, f + 3.5, -9.95, 1.46, 0.12, 0.75, {
      ...plate,
      rot: [0.22, 0, 0],
      bevel: 0.03,
    }) // brow
  o.box(0xffb25e, 0, f + 3.16, -9.84, 5.6, 0.035, 0.05, { glow: 1.1 })
  for (const x of [-3.7, -1.25, 1.25, 3.7])
    o.box(x * x > 4 ? worn(cream) : tone(grey, 0.8), x, f + 1.95, -9.55, x * x > 4 ? 0.5 : 0.12, 2.4, 0.3, {
      ...plate,
      rot: [0.12, 0, 0],
    })
  for (const s of [-1, 1]) {
    const length = [1.25, 1.8, 3.1][gun],
      y = 1.6
    o.tube(dark, s * 2.6, y, -10.45, 1.02, 0.75, 1.02, { ...steel, rot: along })
    o.ring(worn(stripe, 1.2), s * 2.6, y, -10.84, 0.46, 0.05, plate)
    for (let i = 0; i < (gun === 1 ? 4 : 1); i++) {
      const x = s * 2.6 + (gun === 1 ? 0.23 * Math.cos((i * Math.PI) / 2) : 0),
        h = y + (gun === 1 ? 0.23 * Math.sin((i * Math.PI) / 2) : 0),
        d = [0.6, 0.21, 0.7][gun]
      o.tube(tone(grey, 0.9), x, h, -10.55 - length / 2, d, length, d, { ...steel, rot: along })
      o.tube(batteries[gun].color, x, h, -10.56 - length, d * 0.78, 0.06, d * 0.78, { glow: 2.4, rot: along })
    }
    if (gun === 2)
      for (let i = 0; i < 6; i++)
        o.ring(batteries[gun].color, s * 2.6, y, -11.15 - i * 0.4, 0.38, 0.065, { glow: 1.3 })
    // Rear wall beside the ramp.
    o.box(tone(navy, 0.6), s * 2.75, f + 1.7, 7.42, 2.4, 3.5, 0.24, steel)
    for (let i = 0; i < 2; i++)
      for (let k = 0; k < 4; k++)
        o.box(
          r() > 0.85 ? worn(navy, 1.1) : worn(cream),
          s * (2.3 + i * 1.02),
          f + 0.42 + k * 0.86,
          7.56,
          0.98,
          0.82,
          0.06 + r() * 0.05,
          { ...plate, bevel: 0.02 },
        )
    o.at(s * 1.7, f + 1.6, 7.62, 0, 0, Math.PI / 2, () => tape(o, 0, 0, 0, 3.2, 0.17, 0.08))
    o.limb(0x9aa0a8, [s * 1.9, f + 0.2, 7.66], [s * 1.9, f + 2.3, 7.66], 0.05, 0.05, steel)
    o.limb(dark, [s * 1.9, f + 1.3, 7.66], [s * 1.9, f + 3, 7.66], 0.085, 0.085, steel)
    o.at(s * 3, f + 2.25, 7.64, 0, 0, 0, () => vent(0.8, 0.5, 5))
    lamp(0xffc94d, s * 2.9, f + 3, 7.64, 0.6, 0.14, 0.08, 1.8)
    lamp(0xff3322, s * 3.55, f + 0.7, 7.64, 0.2, 0.5, 0.08, 2.2)
  }
  o.box(worn(cream), 0, f + 3.3, 7.42, 3.4, 0.5, 0.24, plate)
  o.at(0, f + 3.33, 7.56, 0, 0, 0, () => tape(o, 0, 0, 0, 3, 0.16))
  // ---- Belly ----
  for (let i = 0; i < 8; i++)
    o.box(i % 3 ? worn(navy, 1.1) : worn(grey), 0, 0.13, -7.4 + i * 1.85, 3.2, 0.1, 1.75, {
      ...steel,
      bevel: 0.03,
    })
  for (const s of [-1, 1]) {
    o.at(s * 1.9, 0.16, -4, Math.PI, 0, 0, () => gear(1, 4.5, 14, 0.14))
    o.at(s * 1.9, 0.16, 3.4, Math.PI, 0, 0, () => gear(1, 3, 9, 0.14))
  }
  // ---- Frames ----
  for (const s of [-1, 1]) {
    if (frame === 0) {
      // Kestrel: an honest workhorse. Tail fins, strap-on tanks and a tool rack.
      o.at(s * 7.2, f + 3.75, 4.9, 0.35, 0, -s * 0.12, () => {
        o.box(tone(navy, 0.7), 0, 0, 0, 0.16, 2, 2, { ...steel, bevel: 0.05 })
        for (let i = 0; i < 2; i++)
          for (let k = 0; k < 3; k++)
            o.box(
              k === 2 ? worn(stripe, 1.35) : worn(cream),
              0,
              -0.62 + k * 0.64,
              -0.5 + i,
              0.24,
              0.6,
              0.95,
              { ...plate, bevel: 0.03 },
            )
        o.box(soot, 0, 0.1, 1.06, 0.1, 1.5, 0.16, steel)
        lamp(0xff3a22, 0, 1.08, 0.5, 0.1, 0.08, 0.3)
      })
      for (const z of [-5.9, -3.9]) {
        o.tube(worn(z < -5 ? cream : stripe, 1.1), s * 4.65, f + 0.2, z, 1.05, 1.8, 1.05, {
          ...plate,
          rot: along,
          sides: 18,
          bevel: 0.2,
        })
        for (const k of [-0.5, 0.5]) o.ring(dark, s * 4.65, f + 0.2, z + k, 0.54, 0.035, steel)
        o.limb(grey, [s * 3.95, f + 0.1, z], [s * 4.3, f + 0.2, z], 0.09, 0.09, steel)
      }
    } else if (frame === 1) {
      // Merlin: swept blades, forward canards and a split tail.
      o.at(s * 5.1, f + 0.78, -1.5, 0, 0, 0, () => slab(cream, 2.2, 0.62, 4.6, 2, 4)) // wing root
      o.at(s * 8.25, f + 1.5, 0.9, 0, -s * 0.65, s * 0.16, () => {
        o.at(s * 1.27, 0, 0, 0, 0, 0, () => slab(cream, 10.3, 0.46, 3.9, 6, 3))
        o.box(tone(navy, 0.9), s * 1.27, 0, -1.98, 10.2, 0.34, 0.5, { ...steel, bevel: 0.12 })
        for (let i = 0; i < 5; i++)
          o.box(worn(navy, 1.2), s * (-2.8 + i * 2.05), 0.02, 2.02, 1.9, 0.2, 0.55, {
            ...steel,
            rot: [0.12, 0, 0],
          })
        o.box(worn(stripe, 1.35), s * 5.35, 0, 0, 0.76, 0.66, 3.96, plate)
        o.box(worn(stripe, 1.2), s * 4.4, 0, 0, 0.22, 0.64, 3.94, plate)
        o.at(s * 1.9, 0.27, 0.3, 0, 0, 0, () => gear(3, 1.6, 12, 0.14))
        o.at(s * 2.6, -0.5, -0.4, 0, 0, 0, () => {
          o.tube(worn(grey), 0, 0, 0, 0.62, 3.6, 0.62, { ...steel, rot: along, bevel: 0.15 }).cone(
            tone(stripe, 0.7),
            0,
            0,
            -2.1,
            0.6,
            0.8,
            0.6,
            { ...plate, rot: [-1.571, 0, 0] },
          )
        })
        o.box(worn(navy, 1.2), s * 6.32, 0.62, 0.27, 0.26, 1.48, 3.2, { ...plate, rot: [0.35, 0, -s * 0.3] })
        lamp(0x86ffd0, s * 6.46, 0.04, -1.3, 0.08, 0.13, 1.3, 2)
      })
      o.at(s * 6.35, f + 0.5, -6.2, 0, -s * 0.56, 0, () => slab(stripe, 4.2, 0.24, 1.9, 4, 2))
      o.at(s * 4.45, f + 0.5, -7.2, 0, 0, 0, () => slab(navy, 1.1, 0.4, 2, 1, 2))
      o.at(s * 7.6, f + 3.75, 5.4, 0.5, 0, -s * 0.5, () => {
        o.box(tone(navy, 0.9), 0, 0, 0, 0.24, 3, 3.4, { ...plate, bevel: 0.06 })
        for (let k = 0; k < 3; k++)
          o.box(k === 1 ? worn(stripe, 1.3) : worn(cream), 0, -0.95 + k * 0.95, 0, 0.34, 0.9, 3.1 - k * 0.5, {
            ...plate,
            bevel: 0.04,
          })
      })
    } else if (frame === 2) {
      // Atlas: four corrugated containers a side, held by a yellow cradle.
      o.box(tone(navy, 0.7), s * 6.8, f + 1.35, -1.9, 5.7, 2.2, 13, { ...steel, bevel: 0.4 })
      for (let i = 0; i < 4; i++) {
        const z = -7.15 + i * 3.5,
          col = [cream, stripe, navy, cream][(i + (s > 0 ? 1 : 0)) % 4],
          k = col === navy ? 1.5 : 1
        o.at(s * 7.25, f + 2.12, z, 0, 0, 0, () => {
          o.box(worn(col, k), 0, 0, 0, 5.1, 3.3, 2.9, { ...plate, bevel: 0.05 })
          for (let n = 0; n < 9; n++) {
            o.box(worn(col, k * 0.95), s * 2.58, 0, -1.28 + n * 0.32, 0.12, 2.9, 0.14, {
              ...plate,
              bevel: 0.03,
            })
            o.box(worn(col, k * 0.95), 0, 1.68, -1.28 + n * 0.32, 4.7, 0.1, 0.14, { ...plate, bevel: 0.03 })
          }
          for (const a of [-1, 1]) {
            for (const b of [-1, 1]) {
              o.box(tone(grey, 0.6), a * 2.55, 0, b * 1.45, 0.24, 3.5, 0.2, steel)
              o.box(tone(grey, 0.6), 0, a * 1.68, b * 1.45, 5.2, 0.2, 0.2, steel)
            }
          }
          o.at(s * 2.68, 0.55, 0, 0, (s * Math.PI) / 2, 0, () => {
            stencil(
              o,
              String(40 + i * 7 + (s > 0 ? 3 : 0)),
              0,
              0.1,
              0.02,
              0.75,
              tone(col === navy ? cream : navy, 0.8),
            )
            tape(o, 0, -1.75, 0.02, 2.4, 0.16)
          })
        })
        for (const x of [5.1, 7.2, 9.3])
          o.box(tone(hazard, 0.75), s * x, f + 4.02, z + 1.75, 0.3, 0.24, 0.5, { ...steel, bevel: 0.05 })
        o.box(tone(hazard, 0.75), s * 7.25, f + 4.0, z + 1.75, 5.5, 0.16, 0.26, steel)
        o.box(tone(hazard, 0.75), s * 10.02, f + 2.1, z + 1.75, 0.22, 3.9, 0.3, steel)
        lamp(0xffd38a, s * 10.15, f + 0.55, z + 1.75, 0.05, 0.3, 0.14, 2.1)
      }
      o.at(s * 7.25, f + 2.1, -8.66, 0, Math.PI, 0, () => {
        for (const x of [-1.2, 1.2]) {
          o.box(worn(cream), x, 0, 0, 2.3, 3, 0.08, plate)
          for (const k of [-0.5, 0.5])
            o.limb(grey, [x + k, -1.4, 0.1], [x + k, 1.4, 0.1], 0.04, 0.04, steel).box(
              tone(stripe, 0.8),
              x + k,
              -0.2,
              0.15,
              0.3,
              0.09,
              0.06,
              steel,
            )
        }
      })
    } else if (frame === 3) {
      // Nightjar: a low, sickle-shaped sweep with a luminous edge and twin sensor lances.
      o.at(0, f + 1.75, 0, 0, 0, s * 0.12, () => {
        const wing = new T.Shape()
        wing.moveTo(s * 4.1, -2.2)
        wing.quadraticCurveTo(s * 12.3, -3.4, s * 16.5, -11.7)
        wing.bezierCurveTo(s * 16.4, -1.5, s * 12.55, 4.8, s * 4.1, 5.5)
        wing.closePath()
        const panel = new T.ExtrudeGeometry(wing, {
          depth: 0.26,
          bevelThickness: 0.13,
          bevelSize: 0.14,
          bevelSegments: 1,
          curveSegments: 14,
        })
        for (const h of [0, 0.48])
          o.mesh(panel, tone(navy, h ? 0.9 : 0.6), 0, h, h * 0.44, 1, 1, 1, {
            ...plate,
            rot: along,
          })
        panel.dispose()
        // Scales over the sweep, each one its own shade.
        const lead = (u: number) => wing.curves[0].getPoint(u)
        for (let i = 0; i < 13; i++) {
          const a = lead(i / 13),
            b = lead((i + 1) / 13),
            e = wing.curves[1].getPoint(1 - (i + 0.5) / 13),
            cx = (a.x + b.x) / 2,
            cz = (a.y + b.y) / 2,
            deep = Math.hypot(e.x - cx, e.y - cz),
            turn = Math.atan2(e.x - cx, e.y - cz),
            n = Math.max(1, Math.round(deep / 1.5)),
            w = Math.hypot(b.x - a.x, b.y - a.y) * 0.9
          for (let k = 0; k < n; k++) {
            const u = (k + 0.62) / (n + 0.35)
            o.box(
              r() > 0.86 ? worn(stripe, 1.1) : worn(cream),
              cx + (e.x - cx) * u,
              0.6,
              cz + (e.y - cz) * u + 0.2,
              w,
              0.06 + r() * 0.05,
              (deep / (n + 0.35)) * 0.95,
              { ...plate, rot: [0, turn, 0], bevel: 0.02 },
            )
          }
        }
        const edge = wing.curves[1].getPoints(18)
        for (let i = 0; i < edge.length - 1; i++)
          o.limb(
            0x87f2ff,
            [edge[i].x, 0.56, edge[i].y + 0.25],
            [edge[i + 1].x, 0.56, edge[i + 1].y + 0.25],
            0.06,
            0.06,
            { glow: 1.8, sides: 5, plain: true },
          )
        o.box(worn(stripe, 1.3), s * 12.4, 0.14, -2.3, 1.15, 1.08, 8.3, { ...plate, rot: [0, -s * 0.5, 0] })
        o.at(s * 6.2, 0.62, 2, 0, 0, 0, () => gear(3.4, 2.6, 16, 0.16))
      })
      o.limb(tone(navy, 1.1), [s * 5.6, f + 2.55, 0.6], [s * 5.6, f + 2.55, -11.4], 0.66, 0.14, steel)
      for (let i = 0; i < 6; i++)
        o.ring(tone(grey, 0.9), s * 5.6, f + 2.55, -0.6 - i * 1.5, 0.64 - i * 0.07, 0.045, steel)
      o.limb(0xffd593, [s * 5.6, f + 2.55, -11.4], [s * 5.6, f + 2.55, -13], 0.08, 0.04, { glow: 2 })
      o.ring(0x87f2ff, s * 7.2, f + 1.8, 7.19, 0.9, 0.048, { glow: 2 })
      o.at(s * 10.65, f + 3.66, 2.45, 0, -s * 0.15, s * 0.48, () => {
        slab(navy, 6.8, 0.4, 2.2, 4, 2, steel)
        o.box(worn(stripe, 1.3), s * 2.57, 0, 0, 0.82, 0.56, 2.32, plate)
        o.box(0x87f2ff, 0, 0.045, 1.12, 6.56, 0.1, 0.12, { glow: 2 })
        o.box(tone(navy, 1.1), s * 3.34, 0.74, -0.4, 0.21, 1.8, 2.5, { ...steel, rot: [-0.42, 0, 0] })
        o.box(0x87f2ff, s * 3.34, 1.56, -0.72, 0.26, 0.1, 2.38, { glow: 2, rot: [-0.42, 0, 0] })
      })
      o.box(tone(navy, 1.1), s * 6.6, f + 4.3, 5.6, 0.25, 5.5, 1.85, { ...steel, rot: [0.6, 0, s * 0.52] })
      o.box(worn(stripe, 1.3), s * 5.3, f + 6.1, 6.8, 0.32, 0.6, 1.9, { ...plate, rot: [0.6, 0, s * 0.52] })
    } else {
      // Leviathan: a pair of induction rings, flight coils and long armoured pontoons.
      o.at(s * 9.05, f + 2.35, 1.1, 0, 0, 0, () => slab(navy, 9.9, 1.05, 3.2, 6, 2, steel))
      o.box(tone(navy, 0.7), s * 8.8, f + 2.6, -3.8, 3.1, 2.7, 15, { ...steel, bevel: 0.7 })
      for (let i = 0; i < 3; i++) {
        const z = -9.55 + i * 3.75
        o.at(s * 8.8, f + 2.9, z, 0, 0, 0, () => {
          o.box(worn(cream), 0, 0, 0, 3.5, 3.2, 3.4, { ...plate, bevel: 0.6 })
          for (const a of [-1, 1]) {
            o.box(worn(cream), 0, 1.6, a * 0.8, 2.2, 0.12, 1.5, { ...plate, bevel: 0.04 })
            o.box(worn(cream, 0.9), s * 1.76, 0.1, a * 0.8, 0.12, 1.8, 1.5, { ...plate, bevel: 0.04 })
            o.box(0x66ffff, s * 1.86, -0.25, a * 0.63, 0.05, 0.12, 0.96, { glow: 2.2 })
          }
          o.box(worn(stripe, 1.35), 0, 1.66, 0, 0.9, 0.15, 3.5, plate)
          o.at(0, 1.66, 0, 0, 0, 0, () => gear(2, 2.8, 8, 0.2))
          o.at(s * 1.8, -0.9, 0, 0, (s * Math.PI) / 2, 0, () => vent(2, 0.5, 4))
        })
      }
      o.at(s * 10.6, f + 3.85, 5.1, -0.12, 0, 0, () => {
        o.ring(tone(navy, 0.8), 0, 0, 0, 3.68, 0.6, steel)
        o.ring(worn(stripe, 1.3), 0, 0, 0.53, 3.68, 0.13, plate)
        o.ring(0x5df4ff, 0, 0, 0.29, 3.15, 0.1, { glow: 2.5 })
        o.ring(0x5df4ff, 0, 0, -0.44, 3.18, 0.07, { glow: 2.5 })
        for (let i = 0; i < 12; i++)
          o.at(0, 0, 0, 0, 0, (i * Math.PI) / 6, () => {
            o.box(worn(cream), 0, 3.88, 0, 1.68, 0.96, 1.6, { ...plate, bevel: 0.18 })
            o.box(tone(navy, 1), 0, 3.87, 0, 0.65, 1.01, 1.65, steel)
            for (const a of [-0.55, 0.55])
              o.box(worn(cream, 0.9), a, 4.38, 0, 0.5, 0.08, 1.3, { ...plate, bevel: 0.02 })
            o.tube(0x7a4426, 0.3, 4.42, 0, 0.12, 1.6, 0.12, { ...steel, rot: along, sides: 8 })
            o.box(0xffd095, 0, 3.87, 0.843, 0.14, 0.5, 0.04, { glow: 1.95 })
          })
      })
    }
  }
  return o.build()
}
// ---- Cabin furniture ----
const wall = 0x858070,
  low = 0x4a4f55,
  iron = 0x474c54
// A glass tube monitor. It faces +z of the current frame.
function crt(
  c: Clay,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  kind: 'text' | 'graph' | 'radar' | 'off',
  color = 0x55ff8c,
  seed = 1,
) {
  const r = rng(seed * 71 + 5),
    flat: Finish = { bevel: 0, glow: 1.05 }
  c.at(x, y, z, 0, 0, 0, () => {
    c.box(0x4b4a42, 0, 0, -0.13, w + 0.14, h + 0.13, 0.26, { ...plate, bevel: 0.04 })
    c.box(0x35342f, 0, 0, -0.32, w * 0.72, h * 0.72, 0.2, { ...plate, bevel: 0.06 })
    c.box(0x0b0c0c, 0, 0, 0.004, w + 0.03, h + 0.03, 0.02, { rough: 0.3, bevel: 0.01 })
    c.box(kind === 'off' ? 0x07090a : tone(color, 0.045), 0, 0, 0.014, w, h, 0.02, {
      glow: kind === 'off' ? 0 : 1,
      rough: 0.15,
      bevel: 0.02,
    })
    c.box(0x8a3a20, w / 2 - 0.03, -h / 2 - 0.035, 0.006, 0.03, 0.02, 0.02, { glow: 1.4, bevel: 0 })
    const ink = (k: number) => tone(color, k)
    if (kind === 'text') {
      const n = Math.floor(h / 0.045)
      for (let i = 0; i < n; i++) {
        let u = -w / 2 + 0.04 + (i % 5 && r() < 0.3 ? 0.06 : 0)
        const end = w / 2 - 0.04 - r() * w * 0.55
        while (u < end) {
          const l = 0.025 + r() * 0.085
          c.box(ink(i % 7 ? 0.42 : 0.9), u + l / 2, h / 2 - 0.035 - i * 0.043, 0.026, l, 0.017, 0.004, flat)
          u += l + 0.016
        }
      }
    } else if (kind === 'graph') {
      for (let i = 0; i < 5; i++)
        c.box(ink(0.14), 0, -h / 2 + 0.05 + (i * (h - 0.1)) / 4, 0.025, w - 0.06, 0.006, 0.003, flat)
      const n = Math.floor(w / 0.035)
      let v = 0.5
      for (let i = 0; i < n; i++) {
        v = Math.max(0.1, Math.min(0.95, v + (r() - 0.5) * 0.34))
        c.box(
          ink(0.75),
          -w / 2 + 0.03 + i * 0.035,
          -h / 2 + 0.03 + ((h - 0.08) * v) / 2,
          0.027,
          0.018,
          (h - 0.08) * v,
          0.004,
          flat,
        )
      }
    } else if (kind === 'radar') {
      const q = Math.min(w, h) / 2
      for (const k of [0.9, 0.6, 0.3]) c.ring(ink(0.4), 0, 0, 0.026, q * k, 0.005, { glow: 1 })
      c.box(ink(0.25), 0, 0, 0.026, q * 1.8, 0.006, 0.004, flat).box(
        ink(0.25),
        0,
        0,
        0.026,
        0.006,
        q * 1.8,
        0.004,
        flat,
      )
      c.box(ink(0.9), q * 0.25, q * 0.25, 0.028, q * 0.74, 0.008, 0.004, { ...flat, rot: [0, 0, 0.785] })
      for (let i = 0; i < 4; i++)
        c.box(ink(1), (r() - 0.5) * q * 1.3, (r() - 0.5) * q * 1.3, 0.029, 0.018, 0.018, 0.004, flat)
    }
  })
}
// A caged work light.
const cage = (c: Clay, x: number, y: number, z: number, color = amber, glow = 2.6) =>
  c.at(x, y, z, 0, 0, 0, () => {
    c.tube(iron, 0, 0.08, 0, 0.16, 0.05, 0.16, steel).tube(color, 0, 0, 0, 0.09, 0.13, 0.09, {
      glow,
      sides: 10,
    })
    for (let i = 0; i < 4; i++)
      c.box(dark, Math.cos(i * 1.571) * 0.07, -0.01, Math.sin(i * 1.571) * 0.07, 0.012, 0.17, 0.012, steel)
    c.ring(dark, 0, -0.07, 0, 0.065, 0.008, { ...steel, rot: along })
  })
const cable = (c: Clay, points: P3[], t = 0.018, color = 0x15161a) =>
  sweep(c, points, [t, t], color, { rough: 0.8, seg: 5, sub: 4 })
const sign = (c: Clay, x: number, y: number, z: number, w: number, h: number, color: number, turn = 0) =>
  c.box(color, x, y, z, w, h, 0.006, { ...soft, bevel: 0, rot: [0, 0, turn] })

function interior(c: Clay) {
  const r = rng(4711)
  const grimy = (hex: number, k = 1) => tone(hex, k * (0.72 + r() * 0.34))
  // ---- Floor: a grate down the middle over dark ducts, patched tread plates on both sides ----
  c.box(0x121417, 0, f - 0.02, -1, 7.4, 0.06, 16.7, { metal: 0.35, rough: 0.7 })
  for (const x of [-0.5, 0.45])
    c.tube(x < 0 ? 0x4a2c1a : 0x23272d, x, f + 0.008, -0.2, 0.3, 14.6, 0.03, {
      ...steel,
      rot: along,
      sides: 8,
    })
  for (let z = -7.9; z < 7.3; z += 0.17)
    c.box(0x4a4e54, 0, f + 0.022, z, 1.86, 0.026, 0.035, { ...steel, bevel: 0 })
  for (const x of [-0.93, -0.47, 0, 0.47, 0.93])
    c.box(0x53575d, x, f + 0.022, -0.3, 0.05, 0.03, 15.2, { ...steel, bevel: 0 })
  for (const s of [-1, 1]) {
    for (let i = 0; i < 10; i++)
      for (let k = 0; k < 2; k++) {
        const q = r()
        c.box(
          q > 0.93 ? 0x4b453e : grimy(0x5c6064),
          s * (1.6 + k * 1.33),
          f + 0.012,
          -8.5 + i * 1.66,
          1.3,
          0.022,
          1.62,
          { metal: 0.15, rough: 0.5 + q * 0.3, bevel: 0.01 },
        )
      }
    c.box(tone(hazard, 0.55), s * 1.01, f + 0.02, -0.3, 0.07, 0.024, 15.2, soft)
  }
  c.at(0, f + 0.032, 7.1, -Math.PI / 2, 0, 0, () => tape(c, 0, 0, 0.004, 3.1, 0.22, 0.012))
  // Stains nobody reports.
  for (const [x, z, a] of [
    [1.7, 1.4, 0.5],
    [-1.6, 3.1, 0.35],
    [2.2, -2.9, 0.4],
    [1.5, 5.3, 0.6],
  ] as P3[])
    for (let i = 0; i < 3; i++)
      c.tube(
        i ? 0x17130f : 0x1f1712,
        x + (r() - 0.5) * a,
        f + 0.0255 + i * 0.001,
        z + (r() - 0.5) * a,
        a * (0.5 + r()),
        0.004,
        a * (0.5 + r()),
        { rough: 0.35, sides: 14, bevel: 0 },
      )
  // ---- Walls ----
  const spans: [number, number][] = [
    [-8.6, 1.6],
    [-3.2, 2.2],
    [1.7, 3.2],
    [6.4, 2.4],
  ]
  for (const s of [-1, 1]) {
    c.box(0x1f2328, s * 3.66, f + 0.5, -1, 0.14, 1.0, 16.7, plate)
    c.box(0x1f2328, s * 3.66, f + 2.9, -1, 0.14, 1.0, 16.7, plate)
    for (const [z, d] of spans) {
      c.box(0x1f2328, s * 3.66, f + 1.7, z, 0.14, 1.5, d, plate)
      const n = Math.round(d / 0.8)
      for (let i = 0; i < n; i++)
        for (const [y, h] of [
          [1.42, 0.78],
          [2.13, 0.58],
        ])
          c.box(
            r() > 0.88 ? grimy(iron) : grimy(wall),
            s * 3.59,
            f + y,
            z - d / 2 + ((i + 0.5) * d) / n,
            0.05,
            h,
            d / n - 0.03,
            { ...plate, bevel: 0.015 },
          )
      for (const k of [-1, 1]) {
        c.box(iron, s * 3.56, f + 1.7, z + k * (d / 2 - 0.06), 0.16, 1.62, 0.12, steel)
        for (let y = 1.05; y < 2.4; y += 0.32)
          c.box(0x6d727a, s * 3.475, f + y, z + k * (d / 2 - 0.06), 0.02, 0.035, 0.035, steel)
      }
    }
    for (let i = 0; i < 11; i++) {
      const z = -8.6 + i * 1.52
      c.box(r() > 0.85 ? grimy(0x524a42) : grimy(low), s * 3.59, f + 0.48, z, 0.05, 0.84, 1.47, {
        ...plate,
        bevel: 0.02,
      })
      c.box(grimy(wall, 0.85), s * 3.59, f + 2.72, z, 0.05, 0.44, 1.47, { ...plate, bevel: 0.02 })
    }
    c.box(0xa8481f, s * 3.57, f + 0.95, -1, 0.05, 0.1, 16.6, plate)
    c.box(iron, s * 3.52, f + 2.47, -1, 0.14, 0.07, 16.6, steel)
    // Pipe run and cable tray under the ceiling.
    for (const [x, y, t, k] of [
      [3.36, 3.02, 0.15, 0x6e4023],
      [3.17, 3.15, 0.09, 0x565c65],
      [3.44, 2.82, 0.07, 0x7a2d1c],
      [3.02, 3.2, 0.055, 0x565c65],
    ] as [number, number, number, number][])
      c.tube(k, s * x, f + y, -1, t, 16.4, t, { ...steel, rot: along, sides: 9 })
    for (let z = -8.4; z < 7; z += 1.9) {
      c.box(iron, s * 3.3, f + 3.08, z, 0.5, 0.06, 0.1, steel)
      c.tube(0x6e4023, s * 3.36, f + 3.02, z + 0.5, 0.2, 0.1, 0.2, { ...steel, rot: along, sides: 9 })
    }
    c.box(grimy(wall), s * 2.7, f + 1.7, 7.24, 2.2, 3.4, 0.12, plate)
    c.box(grimy(low, 1.1), s * 2.7, f + 0.5, 7.17, 2.1, 0.9, 0.05, plate)
    c.at(s * 1.64, f + 1.6, 7.14, 0, Math.PI, Math.PI / 2, () => tape(c, 0, 0, 0, 3.2, 0.14, 0.1))
    // Work lights by the doors and above the benches.
    for (const z of [-7.95, -2.28, 3.14]) cage(c, s * 3.46, f + 2.36, z)
  }
  // ---- Ceiling ----
  c.box(0x23272c, 0, f + 3.42, -1, 7.4, 0.06, 16.7, plate)
  for (let i = 0; i < 9; i++)
    for (const x of [-1.9, 0, 1.9])
      if (r() > 0.14)
        c.box(grimy(iron, 0.9), x, f + 3.38, -8.4 + i * 1.86, 1.84, 0.03, 1.8, { ...steel, bevel: 0.01 })
  for (const z of [-6.2, -2, 0.2, 3.4, 5.2]) {
    c.box(grimy(iron), 0, f + 3.26, z, 7.3, 0.2, 0.2, steel)
    c.box(0x2a2e33, 0, f + 3.15, z, 7.3, 0.03, 0.28, steel)
    for (const s of [-1, 1])
      c.box(grimy(iron), s * 3.42, f + 2.9, z, 0.4, 0.9, 0.2, { ...steel, rot: [0, 0, s * 0.6] })
  }
  for (const z of [-5, -0.9, 4.3]) {
    c.box(0x2c3036, 0, f + 3.28, z, 1.9, 0.14, 0.42, steel)
    for (const k of [-0.09, 0.09])
      c.box(z === -0.9 && k > 0 ? 0x4a3a24 : 0xffb968, 0, f + 3.2, z + k, 1.7, 0.05, 0.07, {
        glow: z === -0.9 && k > 0 ? 0.15 : 2,
      })
    for (let i = 0; i < 9; i++)
      c.box(dark, -0.8 + i * 0.2, f + 3.17, z, 0.015, 0.02, 0.4, { ...steel, bevel: 0 })
  }
  // Ducts and loose cables.
  c.box(grimy(iron, 0.9), 1.95, f + 3.16, 1, 0.62, 0.34, 11.4, { ...steel, bevel: 0.04 })
  for (let z = -4.4; z < 6.6; z += 1.1) c.box(0x2a2e33, 1.95, f + 3.16, z, 0.67, 0.38, 0.05, steel)
  for (const z of [-2.9, 2.2])
    for (let i = 0; i < 5; i++) c.box(0x0f1113, 1.95, f + 2.985, z - 0.2 + i * 0.1, 0.44, 0.01, 0.05, soft)
  for (const [x, z, l, d] of [
    [-1.3, -5.6, 3.4, 0.28],
    [-1.55, -1.7, 2, 0.2],
    [-1.42, 0.4, 2.9, 0.34],
    [-1.6, 3.5, 1.6, 0.16],
    [1.35, 3.5, 1.7, 0.24],
  ] as [number, number, number, number][])
    for (const k of [0, 0.07])
      cable(
        c,
        [
          [x + k, f + 3.24, z],
          [x + k * 2, f + 3.22 - d * (1 + k * 2), z + l * 0.5],
          [x - k, f + 3.24, z + l],
        ],
        0.016 + k * 0.1,
        k ? 0x5e1f16 : 0x131417,
      )
  cable(
    c,
    [
      [-0.9, f + 3.3, 2.1],
      [-0.88, f + 2.9, 2.14],
      [-0.94, f + 2.72, 2.1],
    ],
    0.014,
  )
  // ---- Helm ----
  c.box(0x2e3339, 0, f + 0.42, -8.6, 4.7, 0.84, 0.95, { ...plate, bevel: 0.08 })
  for (let i = 0; i < 5; i++)
    c.box(grimy(wall, 0.9), -1.84 + i * 0.92, f + 0.42, -8.1, 0.86, 0.7, 0.05, { ...plate, bevel: 0.03 })
  c.at(-0.9, f + 0.42, -8.07, 0, 0, 0, () => {
    for (let i = 0; i < 5; i++) c.box(soot, 0, -0.15 + i * 0.07, 0.02, 0.5, 0.03, 0.02, soft)
  })
  c.box(0x1d2024, 0, f + 0.9, -8.45, 4.5, 0.1, 0.75, { ...plate, rot: [0.3, 0, 0] })
  for (const [x, kind, col] of [
    [-1.45, 'radar', 0x55ff8c],
    [-0.5, 'text', 0xffa33c],
    [0.5, 'graph', 0x55ff8c],
    [1.45, 'text', 0x55ff8c],
  ] as [number, 'radar' | 'text' | 'graph', number][])
    c.at(x, f + 0.93, -8.5, -1.18, 0, 0, () => crt(c, 0, 0, 0.03, 0.66, 0.34, kind, col, x * 10 + 30))
  for (const s of [-1, 1])
    c.at(s * 2.02, f + 1.27, -8.78, -0.1, -s * 0.55, 0, () =>
      crt(c, 0, 0, 0, 0.44, 0.34, s > 0 ? 'text' : 'graph', s > 0 ? 0x55ff8c : 0xffa33c, s + 6),
    )
  for (let i = 0; i < 26; i++)
    c.box(
      [0xff5a47, 0xffc94d, 0x74ff9c, 0x9aa0a8][i % 4],
      -2.1 + i * 0.168,
      f + 0.83,
      -8.1,
      0.05,
      0.04,
      0.05,
      { glow: i % 4 === 3 ? 0 : i % 3 ? 1.5 : 0.25, bevel: 0.008 },
    )
  for (let i = 0; i < 9; i++)
    c.limb(
      0x9aa0a8,
      [-1.9 + i * 0.11, f + 0.98, -8.2],
      [-1.9 + i * 0.11, f + 1.05, -8.17 - (i % 2) * 0.05],
      0.009,
      0.012,
      { ...steel, plain: true, sides: 5 },
    )
  // Overhead switches, above the sight line.
  c.at(0, f + 3.04, -8.35, 0.5, 0, 0, () => {
    c.box(0x2e3339, 0, 0.06, 0, 2.6, 0.12, 0.6, { ...plate, bevel: 0.03 })
    for (let i = 0; i < 20; i++)
      for (const k of [-0.16, 0.02, 0.2]) {
        const q = r()
        c.box(
          q > 0.8 ? 0xffa33c : q > 0.66 ? 0xff4a30 : 0x8d929a,
          -1.16 + i * 0.122,
          -0.015,
          k,
          0.035,
          0.04,
          0.05,
          { glow: q > 0.66 ? 1.8 : 0, bevel: 0.006 },
        )
      }
  })
  // Pilot seat: cracked leather, tape and a harness.
  const hide = 0x3a2a22
  c.box(hide, 0, f + 0.52, -6.75, 0.62, 0.16, 0.6, { ...soft, bevel: 0.06 })
  c.box(hide, 0, f + 1.02, -6.42, 0.6, 1.0, 0.13, { ...soft, bevel: 0.05, rot: [0.12, 0, 0] })
  c.box(tone(hide, 1.25), 0, f + 1.55, -6.36, 0.34, 0.2, 0.12, { ...soft, bevel: 0.05 })
  c.box(iron, 0, f + 1.0, -6.33, 0.44, 0.9, 0.05, { ...steel, rot: [0.12, 0, 0] })
  for (let i = 0; i < 4; i++)
    c.box(tone(hide, 0.7), 0, f + 0.72 + i * 0.2, -6.5 + i * 0.024, 0.5, 0.014, 0.02, {
      ...soft,
      rot: [0.12, 0, 0],
    })
  for (const s of [-1, 1]) {
    c.box(iron, s * 0.36, f + 0.72, -6.72, 0.07, 0.06, 0.5, steel).box(
      0x1a1a1c,
      s * 0.36,
      f + 0.77,
      -6.74,
      0.1,
      0.05,
      0.42,
      { ...soft, bevel: 0.02 },
    )
    c.box(0x8a7a50, s * 0.16, f + 1.06, -6.5, 0.05, 0.8, 0.015, { ...soft, rot: [0.12, 0, s * 0.06] })
  }
  c.box(0x9a9a94, 0.17, f + 0.86, -6.505, 0.2, 0.07, 0.014, { ...soft, rot: [0.12, 0, 0.5] })
  c.tube(grey, 0, f + 0.24, -6.7, 0.2, 0.48, 0.2, steel).tube(iron, 0, f + 0.04, -6.7, 0.7, 0.05, 0.7, steel)
  // The bear and the dead plant stay on the dash.
  c.ball(0xa8906c, -2.15, f + 1.0, -8.18, 0.12, 0.16, 0.12, soft).ball(
    0x6e4c30,
    -2.15,
    f + 1.13,
    -8.18,
    0.12,
    0.11,
    0.11,
    soft,
  )
  for (const s of [-1, 1]) c.ball(0x6e4c30, -2.15 + s * 0.045, f + 1.185, -8.18, 0.04, 0.04, 0.03, soft)
  c.tube(0x8a4a28, 1.98, f + 0.98, -8.2, 0.14, 0.15, 0.14, { ...soft, top: 0.58 })
  for (let i = 0; i < 6; i++)
    c.limb(
      0x5a5230,
      [1.98, f + 1.03, -8.2],
      [1.98 + Math.cos(i) * 0.13, f + 1.2 + (i % 2) * 0.05, -8.2 + Math.sin(i) * 0.1],
      0.009,
      0.004,
      { plain: true, sides: 5 },
    )
  c.tube(0xb9b3a4, 0.02, f + 0.98, -8.16, 0.09, 0.11, 0.09, { rough: 0.4 })
  // ---- Star map table ----
  c.tube(0x2b2f35, 0, f + 0.4, -3.4, 1.5, 0.8, 1.5, { ...plate, sides: 8 })
  for (let i = 0; i < 8; i++)
    c.at(0, f + 0.4, -3.4, 0, (i * Math.PI) / 4 + Math.PI / 8, 0, () => {
      c.box(grimy(wall, 0.85), 0, 0, 0.7, 0.46, 0.62, 0.04, { ...plate, bevel: 0.02 })
      if (i % 2) for (let k = 0; k < 4; k++) c.box(soot, 0, -0.16 + k * 0.08, 0.725, 0.28, 0.03, 0.01, soft)
      else c.box(0xa8481f, 0, 0.2, 0.725, 0.3, 0.06, 0.01, soft)
      c.box(amber, 0, 0.38, 0.79, 0.1, 0.02, 0.02, { glow: 1.5, bevel: 0 })
    })
  c.tube(iron, 0, f + 0.8, -3.4, 1.86, 0.1, 1.86, { ...steel, sides: 8 })
  c.tube(0x1a5b78, 0, f + 0.855, -3.4, 1.34, 0.03, 1.34, { glow: 0.7, sides: 24 })
  for (const k of [0.3, 0.52]) c.ring(0x4fd6ff, 0, f + 0.872, -3.4, k, 0.006, { glow: 1.4, rot: along })
  cable(
    c,
    [
      [0.5, f + 0.5, -2.85],
      [0.9, f + 0.06, -2.5],
      [1.5, f + 0.05, -2.1],
      [2.7, f + 0.07, -1.5],
      [3, f + 0.3, -1.3],
    ],
    0.03,
  )
  // ---- Weapon bench ----
  c.box(0x54402c, -3.08, f + 0.88, 1.2, 0.95, 0.1, 2.4, soft)
  c.box(0x3a3e44, -3.08, f + 0.935, 1.2, 0.9, 0.012, 2.3, { metal: 0.6, rough: 0.5 })
  for (const z of [0.1, 2.3]) c.box(iron, -3.08, f + 0.42, z, 0.85, 0.84, 0.08, steel)
  for (const [z, h, k] of [
    [0.5, 0.52, 0x4a5238],
    [1.15, 0.38, 0x5e3a22],
    [1.85, 0.6, 0x3d4148],
  ]) {
    c.box(k, -3.18, f + h / 2 + 0.02, z, 0.58, h, 0.56, { ...plate, bevel: 0.03 })
    c.box(tone(k, 0.6), -2.885, f + h / 2 + 0.02, z, 0.02, h * 0.3, 0.4, soft)
    c.box(0x8d929a, -2.88, f + h - 0.06, z, 0.03, 0.06, 0.1, steel)
  }
  c.box(iron, -3.52, f + 1.72, 1.2, 0.05, 1.2, 2.3, steel)
  for (let i = 0; i < 70; i++)
    c.box(0x1a1c20, -3.492, f + 1.25 + (i % 7) * 0.15, 0.2 + Math.floor(i / 7) * 0.22, 0.005, 0.03, 0.03, {
      bevel: 0,
    })
  for (let i = 0; i < 7; i++) {
    const z = 0.3 + i * 0.29
    c.limb(
      [0xa8481f, 0x8d929a, 0x3c5f7d][i % 3],
      [-3.44, f + 2.15, z],
      [-3.44, f + 1.75 - (i % 2) * 0.12, z],
      0.022,
      0.03,
      steel,
    )
    c.box(0x8d929a, -3.43, f + 1.68 - (i % 2) * 0.12, z, 0.04, 0.12, 0.09, steel)
  }
  c.box(0x8a2f22, -2.95, f + 1.01, 0.4, 0.34, 0.16, 0.3, { ...steel, bevel: 0.02 }).box(
    0x8d929a,
    -2.95,
    f + 1.12,
    0.4,
    0.04,
    0.03,
    0.2,
    steel,
  )
  c.tube(0x67d8ff, -3.15, f + 1.05, 2.05, 0.14, 0.22, 0.14, { glow: 1.1 }).tube(
    iron,
    -3.15,
    f + 1.17,
    2.05,
    0.16,
    0.05,
    0.16,
    steel,
  )
  c.tube(0x74ff9c, -3.35, f + 1.02, 1.85, 0.1, 0.16, 0.1, { glow: 0.9 }).tube(
    iron,
    -3.35,
    f + 1.11,
    1.85,
    0.12,
    0.04,
    0.12,
    steel,
  )
  c.box(0x3c4046, -2.95, f + 0.99, 1.35, 0.2, 0.1, 0.5, { ...steel, bevel: 0.02 }).tube(
    0x26292e,
    -2.95,
    f + 1.02,
    1.0,
    0.05,
    0.36,
    0.05,
    { ...steel, rot: along },
  )
  for (let i = 0; i < 9; i++)
    c.box(0x9aa0a8, -2.75 - r() * 0.5, f + 0.95, 0.7 + r() * 1.3, 0.03, 0.02, 0.03 + r() * 0.05, {
      ...steel,
      bevel: 0.004,
      rot: [0, r() * 3, 0],
    })
  c.limb(grey, [-3.4, f + 0.95, 0.5], [-3.1, f + 1.75, 0.8], 0.025, 0.022, steel)
  c.cone(0xa8481f, -3.02, f + 1.72, 0.86, 0.26, 0.2, 0.26, { ...plate, rot: [0.3, 0, -0.5] }).ball(
    0xffb968,
    -3.0,
    f + 1.66,
    0.88,
    0.1,
    0.1,
    0.1,
    { glow: 2.4 },
  )
  // ---- Comms: a bank of tubes ----
  c.box(0x2e3339, 3.2, f + 0.55, -1.2, 0.75, 1.1, 1.95, { ...plate, bevel: 0.07 })
  c.at(2.81, f + 0.5, -1.2, 0, -Math.PI / 2, 0, () => {
    for (const x of [-0.6, 0, 0.6])
      c.box(grimy(wall, 0.9), x, 0, 0, 0.56, 0.84, 0.04, { ...plate, bevel: 0.02 })
    for (let i = 0; i < 6; i++) c.box(soot, 0.6, -0.24 + i * 0.08, 0.02, 0.36, 0.035, 0.01, soft)
    c.box(0xa8481f, -0.6, 0.3, 0.02, 0.4, 0.07, 0.012, soft)
  })
  c.at(3.3, f + 1.5, -1.2, 0, -Math.PI / 2, 0, () => {
    crt(c, -0.44, 0.06, 0, 0.84, 0.62, 'radar', 0x55ff8c, 3)
    crt(c, 0.53, 0.17, 0, 0.66, 0.4, 'text', 0x55ff8c, 8)
    crt(c, 0.36, -0.2, 0.04, 0.3, 0.2, 'graph', 0xffa33c, 9)
    crt(c, 0.74, -0.2, 0.03, 0.3, 0.2, 'off', 0x55ff8c, 9)
    crt(c, 0.5, 0.66, -0.04, 0.5, 0.34, 'text', 0xffa33c, 11)
    sign(c, -0.5, -0.33, 0.01, 0.16, 0.05, 0xd8c9a0, 0.05)
  })
  for (let i = 0; i < 30; i++)
    c.box(
      i % 7 ? 0x8d8a7c : [0xff5a47, 0xffc94d][i % 2],
      2.92 + (i % 3) * 0.075,
      f + 1.115,
      -2.05 + Math.floor(i / 3) * 0.1,
      0.05,
      0.03,
      0.065,
      { glow: i % 7 ? 0 : 1.5, bevel: 0.01 },
    )
  c.limb(grey, [3.0, f + 1.1, -0.35], [2.8, f + 1.45, -0.45], 0.013, 0.01, steel).ball(
    dark,
    2.79,
    f + 1.47,
    -0.45,
    0.07,
    0.07,
    0.07,
  )
  cable(
    c,
    [
      [3.1, f + 1.1, -0.3],
      [2.95, f + 0.75, -0.2],
      [3.2, f + 0.3, -0.22],
      [3.5, f + 0.5, -0.1],
    ],
    0.014,
  )
  // ---- Clone pod ----
  c.tube(0x33383e, -3, f + 0.15, 4.4, 1.3, 0.3, 1.3, steel).tube(
    0x33383e,
    -3,
    f + 2.35,
    4.4,
    1.3,
    0.34,
    1.3,
    steel,
  )
  c.ring(0xa8481f, -3, f + 0.3, 4.4, 0.6, 0.03, { ...plate, rot: along }).ring(
    iron,
    -3,
    f + 2.2,
    4.4,
    0.6,
    0.04,
    { ...steel, rot: along },
  )
  c.tube(0x2fc49c, -3, f + 0.33, 4.4, 1.0, 0.05, 1.0, { glow: 1.1 })
  for (const s of [-1, 1]) {
    c.box(iron, -3.35, f + 1.2, 4.4 + s * 0.5, 0.12, 2, 0.12, steel)
    c.tube(0x6e4023, -3.4, f + 1.2, 4.4 + s * 0.68, 0.1, 2.3, 0.1, { ...steel, sides: 8 })
  }
  for (let i = 0; i < 5; i++)
    c.box([0x74ff9c, 0xffa33c][+(i > 2)], -2.37, f + 2.35, 4.24 + i * 0.08, 0.02, 0.06, 0.05, {
      glow: 1.5,
      bevel: 0,
    })
  cable(
    c,
    [
      [-3, f + 2.5, 4.4],
      [-2.95, f + 2.9, 4.1],
      [-3.2, f + 3.15, 3.6],
    ],
    0.05,
  )
  cable(
    c,
    [
      [-3.2, f + 2.5, 4.6],
      [-3.3, f + 2.85, 4.9],
      [-3.3, f + 3.1, 5.3],
    ],
    0.035,
    0x5e1f16,
  )
  // ---- Mixtape corner ----
  c.box(0x3f2c20, 3.28, f + 0.45, -4.8, 0.55, 0.9, 1.0, { ...soft, bevel: 0.03 })
  c.box(0x23262b, 3.24, f + 1.08, -4.8, 0.45, 0.36, 0.9, { ...plate, bevel: 0.04 })
  c.box(amber, 3.01, f + 0.98, -4.8, 0.02, 0.05, 0.6, { glow: 1.5, bevel: 0.005 })
  for (let i = 0; i < 9; i++)
    c.box(
      tone([0xe8643c, 0x4f7da8, 0xe9c04a, 0x58a06c, 0xb0538a][i % 5], 0.6),
      3.04,
      f + 0.5,
      -5.18 + i * 0.09,
      0.1,
      0.3,
      0.06,
      soft,
    )
  // ---- Cargo bay: marks, a net and straps ----
  for (const z of [2.45, 6.2]) c.box(tone(hazard, 0.6), 2.05, f + 0.027, z, 2.7, 0.01, 0.08, soft)
  for (const x of [0.72 + 0.35, 3.38]) c.box(tone(hazard, 0.6), x, f + 0.027, 4.3, 0.08, 0.01, 3.8, soft)
  c.box(iron, 3.45, f + 1.0, 4.2, 0.12, 0.06, 3.4, steel)
  c.at(3.5, f + 0.95, 1.95, 0, -Math.PI / 2, 0, () => {
    for (let i = 0; i < 4; i++)
      c.limb(
        0x8a7a50,
        [-0.1 + i * 0.05, 0, 0.02],
        [-0.14 + i * 0.06, -0.55 - (i % 2) * 0.1, 0.03],
        0.012,
        0.012,
        { plain: true, sides: 5 },
      )
  })
  // ---- Lockers, suits and the small things ----
  c.at(-3.57, f, -3.1, 0, Math.PI / 2, 0, () => {
    for (let i = 0; i < 3; i++)
      c.at(-0.56 + i * 0.56, 0, 0.14, 0, 0, 0, () => {
        c.box(grimy([0x3f4a44, 0x4a4438, 0x3f4a44][i]), 0, 1.02, 0, 0.54, 2, 0.28, { ...plate, bevel: 0.015 })
        c.box(tone(0x3f4a44, 0.5), 0, 1.02, 0.135, 0.47, 1.9, 0.012, plate)
        c.box(grimy([0x4b5850, 0x58503f, 0x4b5850][i]), i === 1 ? 0.02 : 0, 1.02, 0.15, 0.45, 1.86, 0.02, {
          ...plate,
          rot: [0, i === 1 ? -0.07 : 0, 0],
          bevel: 0.006,
        })
        for (let k = 0; k < 4; k++) c.box(soot, 0, 1.74 + k * 0.045, 0.163, 0.26, 0.018, 0.006, { bevel: 0 })
        c.box(0x8d929a, 0.16, 1.05, 0.17, 0.03, 0.14, 0.03, steel)
        stencil(c, String(i + 1), -0.12, 1.5, 0.163, 0.13, 0xb9b3a4)
      })
    sign(c, -0.56, 1.2, 0.307, 0.17, 0.13, 0xc9a23a, 0.1)
    c.ball(0x1a1a1a, -0.59, 1.215, 0.31, 0.02, 0.02, 0.006)
      .ball(0x1a1a1a, -0.53, 1.222, 0.31, 0.02, 0.02, 0.006)
      .box(0x1a1a1a, -0.56, 1.175, 0.311, 0.07, 0.01, 0.004, { bevel: 0, rot: [0, 0, 0.1] })
    sign(c, 0.58, 1.28, 0.307, 0.2, 0.06, 0xa8381f, -0.06)
    sign(c, 0.02, 0.8, 0.325, 0.14, 0.18, 0xb9b3a4, 0.08)
  })
  c.at(3.57, f, -3.15, 0, -Math.PI / 2, 0, () => {
    // Breaker cabinet with its door gone, and a first aid box.
    c.box(0x3a3e44, -0.35, 1.45, 0.08, 0.8, 1, 0.16, { ...plate, bevel: 0.02 }).box(
      0x15171a,
      -0.35,
      1.45,
      0.155,
      0.7,
      0.9,
      0.02,
      soft,
    )
    for (let i = 0; i < 18; i++) {
      const x = -0.62 + (i % 6) * 0.108,
        y = 1.72 - Math.floor(i / 6) * 0.25
      c.box(0x26292e, x, y, 0.17, 0.08, 0.17, 0.03, plate).box(
        i === 9 ? 0xff4a30 : 0x8d929a,
        x,
        y + (i === 9 ? -0.04 : 0.03),
        0.195,
        0.03,
        0.06,
        0.03,
        { glow: i === 9 ? 1.6 : 0, bevel: 0.005 },
      )
    }
    for (let i = 0; i < 4; i++)
      cable(
        c,
        [
          [-0.6 + i * 0.13, 0.98, 0.1],
          [-0.55 + i * 0.1, 0.6 - i * 0.05, 0.12],
          [-0.3 + i * 0.16, 0.1, 0.1],
        ],
        0.014,
        [0x5e1f16, 0x131417, 0x7a6a30, 0x131417][i],
      )
    c.box(0xa09c90, 0.5, 1.6, 0.09, 0.46, 0.36, 0.16, { ...plate, bevel: 0.03 })
      .box(0xa8281c, 0.5, 1.6, 0.175, 0.22, 0.07, 0.012, soft)
      .box(0xa8281c, 0.5, 1.6, 0.175, 0.07, 0.22, 0.012, soft)
    c.box(0x3f4a44, 0.5, 0.35, 0.14, 0.6, 0.6, 0.26, { ...plate, bevel: 0.03 }).box(
      0x8d929a,
      0.5,
      0.45,
      0.28,
      0.14,
      0.03,
      0.03,
      steel,
    )
    sign(c, 0.5, 1.15, 0.03, 0.3, 0.4, 0xb0a888, -0.03)
    for (let i = 0; i < 7; i++)
      c.box(0x3a362e, 0.48, 1.29 - i * 0.045, 0.036, 0.16 + (i % 3) * 0.03, 0.014, 0.003, { bevel: 0 })
  })
  // Two empty suits on hooks by the ramp. They sway in nobody's wind.
  for (const [s, z] of [
    [-1, 6.0],
    [-1, 6.55],
  ])
    c.at(s * 3.42, f + 1.25, z, 0, -s * -1.571, 0, () => {
      c.box(iron, 0, 0.88, -0.08, 0.3, 0.05, 0.05, steel).limb(
        iron,
        [0, 0.86, 0],
        [0, 0.7, 0.02],
        0.014,
        0.014,
        { ...steel, plain: true },
      )
      c.box(0xa34a20, 0, 0.3, 0, 0.42, 0.62, 0.17, { ...soft, bevel: 0.07 }).box(
        0xb9b3a4,
        0,
        0.36,
        0.09,
        0.2,
        0.16,
        0.03,
        { ...soft, bevel: 0.02 },
      )
      c.ball(0xb9b3a4, 0, 0.66, 0.02, 0.28, 0.26, 0.24, { rough: 0.5 }).ball(
        0x08090b,
        0,
        0.64,
        0.07,
        0.22,
        0.17,
        0.18,
        { rough: 0.1, metal: 0.5 },
      )
      for (const k of [-1, 1]) {
        c.limb(0xa34a20, [k * 0.2, 0.5, 0], [k * 0.25, 0.02, 0.03], 0.07, 0.055, soft).limb(
          0xa34a20,
          [k * 0.1, 0, 0],
          [k * 0.1, -0.72, 0.02],
          0.085,
          0.07,
          soft,
        )
        c.box(0x1f2124, k * 0.1, -0.84, 0.05, 0.12, 0.13, 0.24, { ...soft, bevel: 0.03 }).ball(
          0x1f2124,
          k * 0.255,
          -0.04,
          0.03,
          0.09,
          0.12,
          0.08,
          soft,
        )
      }
      c.box(0x26292e, 0, 0.05, 0, 0.4, 0.05, 0.19, soft)
    })
  // Extinguisher, mop bucket, crates and cans along the walls.
  c.tube(0x8a2418, 3.42, f + 0.62, 6.75, 0.2, 0.6, 0.2, { ...plate, bevel: 0.05 }).tube(
    dark,
    3.42,
    f + 0.97,
    6.75,
    0.07,
    0.12,
    0.07,
    steel,
  )
  c.at(3.57, f + 1.5, 6.4, 0, -Math.PI / 2, 0, () => {
    sign(c, -0.3, 0, 0.03, 0.34, 0.34, 0x8a2418)
    for (const k of [-0.2, 0.3]) tape(c, 0.45, k, 0.035, 0.7, 0.07, 0.006)
    stencil(c, 'EXIT', 0.45, 0.05, 0.035, 0.17, 0xb9b3a4)
  })
  for (const [x, z, w, h, k] of [
    [3.36, -6.3, 0.42, 0.42, 0x4a5238],
    [3.38, -6.78, 0.36, 0.3, 0x5e3a22],
    [3.37, -6.35, 0.36, 0.26, 0x3d4148],
    [-3.38, -6.65, 0.36, 0.36, 0x5e3a22],
  ].map((q, i) => (i === 2 ? [...q, 0.44] : [...q, 0]))) {
    const y = i0(x, z)
    c.box(k, x, f + y + h / 2 + 0.03, z, w, h, w * 1.05, { ...plate, bevel: 0.025 })
    c.box(tone(k, 0.6), x, f + y + h * 0.75, z, w + 0.012, 0.03, w * 1.05 + 0.012, soft)
  }
  for (const [x, z, k] of [
    [3.44, -2.35, 0x8a2418],
    [3.47, -2.22, 0x8d929a],
    [-3.47, 2.62, 0x3c5f7d],
    [3.46, 1.75, 0x8d929a],
    [-3.46, -6.2, 0xa88a30],
  ] as P3[])
    c.tube(k, x, f + 0.09, z, 0.07, 0.12, 0.07, { metal: 0.5, rough: 0.4 })
  // Posters, notices and stickers.
  c.at(3.56, f + 1.85, 2.45, 0, -Math.PI / 2, 0, () => {
    // The company wants you to know it cares.
    sign(c, 0, 0, 0, 0.6, 0.84, 0xa08a5c, 0.02)
    c.ball(0x9a3a1c, 0, 0.12, 0.004, 0.36, 0.36, 0.012, soft)
      .ball(0xa08a5c, 0, 0.12, 0.008, 0.26, 0.26, 0.014, soft)
      .ball(0x22262c, 0, 0.12, 0.012, 0.12, 0.12, 0.016, soft)
    stencil(c, 'GALAXY', 0, -0.2, 0.006, 0.1, 0x22262c)
    for (let i = 0; i < 2; i++)
      c.box(0x22262c, 0, -0.3 - i * 0.045, 0.006, 0.36 - i * 0.1, 0.014, 0.003, { bevel: 0 })
  })
  c.at(-3.56, f + 1.7, 2.85, 0, Math.PI / 2, 0, () => {
    sign(c, 0, 0.12, 0.004, 0.3, 0.38, 0xb0a888, -0.05)
    for (let i = 0; i < 6; i++)
      c.box(0x3a362e, -0.02, 0.24 - i * 0.045, 0.009, 0.14 + (i % 3) * 0.04, 0.012, 0.003, {
        bevel: 0,
        rot: [0, 0, -0.05],
      })
    sign(c, 0.02, -0.28, 0.004, 0.26, 0.26, hazard, 0.785)
    stencil(c, '!', 0.03, -0.28, 0.009, 0.2, soot)
  })
  for (const [x, y, z, k, a] of [
    [-3.56, 2.2, 5.5, hazard, 0.1],
    [3.56, 2.14, 1.55, 0x3c5f7d, -0.1],
    [3.56, 1.3, 1.9, 0xa8481f, 0.15],
    [-3.56, 1.2, 6.9, 0xb0a888, 0.06],
  ] as [number, number, number, number, number][])
    c.box(k, x, f + y, z, 0.006, 0.11, 0.17, { ...soft, bevel: 0, rot: [a, 0, 0] })
  // ---- Ramp controls, with a matching release switch outside ----
  c.box(0x2e3339, -1.95, 1.55, 7.72, 0.44, 0.72, 0.35, steel)
    .box(tone(hazard, 0.9), -1.95, 1.55, 7.9, 0.32, 0.46, 0.06, plate)
    .box(0xff5a47, -1.95, 1.55, 7.96, 0.19, 0.24, 0.09, { glow: 1.6 })
  c.box(0x2e3339, -1.95, f + 1.15, 6.95, 0.42, 0.7, 0.3, steel)
    .box(tone(hazard, 0.9), -1.95, f + 1.56, 6.95, 0.46, 0.1, 0.32, plate)
    .box(0xff5a47, -1.8, f + 1.36, 6.79, 0.08, 0.08, 0.03, { glow: 2 })
  c.at(-1.95, f + 1.72, 6.79, 0, Math.PI, 0, () => stencil(c, 'GATE', 0, 0, 0, 0.12, 0xd8cfbb))
  c.limb(iron, [-1.95, f + 0.8, 7.05], [-1.95, f, 7.05], 0.045, 0.045, steel)
  // ---- Gunner stations: a sight on a swivel arm between two ammo drums ----
  for (const [s, z] of [
    [-1, -1.2],
    [1, 0.95],
  ]) {
    c.box(0x2e3339, s * 3.32, f + 0.5, z, 0.5, 1, 0.9, { ...plate, bevel: 0.06 })
      .box(grimy(wall), s * 3.06, f + 0.5, z, 0.03, 0.8, 0.74, { ...plate, bevel: 0.01 })
      .box(0xa8481f, s * 3.04, f + 0.78, z, 0.02, 0.1, 0.7, soft)
    c.at(s * 3.035, f + 0.42, z, 0, (-s * Math.PI) / 2, 0, () =>
      stencil(c, s < 0 ? 'T1' : 'T2', 0, 0, 0, 0.26, 0x2b2f35),
    )
    c.box(0x22262c, s * 3.2, f + 1.04, z, 0.5, 0.08, 0.86, { ...plate, rot: [0, 0, s * 0.2] })
    for (const k of [-1, 1]) {
      c.tube(0x464f38, s * 3.34, f + 1.3, z + k * 0.3, 0.26, 0.42, 0.26, { ...steel, sides: 16 }).ring(
        tone(hazard, 0.9),
        s * 3.34,
        f + 1.42,
        z + k * 0.3,
        0.135,
        0.012,
        { ...plate, rot: along },
      )
      c.limb(
        grey,
        [s * 3.05, f + 1.06, z + k * 0.15],
        [s * 2.86, f + 1.12, z + k * 0.17],
        0.022,
        0.022,
        steel,
      ).limb(dark, [s * 2.86, f + 1.04, z + k * 0.17], [s * 2.84, f + 1.22, z + k * 0.17], 0.026, 0.024, soft)
    }
    c.limb(grey, [s * 3.34, f + 1.1, z], [s * 3.2, f + 1.62, z], 0.035, 0.03, steel).box(
      dark,
      s * 3.08,
      f + 1.66,
      z,
      0.3,
      0.3,
      0.4,
      { ...steel, bevel: 0.05 },
    )
    c.at(s * 2.925, f + 1.67, z, 0, (-s * Math.PI) / 2, 0, () => {
      c.box(0x0f3a22, 0, 0, 0, 0.3, 0.2, 0.012, { glow: 1, bevel: 0.004 })
      c.ring(0x55ff8c, 0, 0, 0.009, 0.06, 0.003, { glow: 1.3 })
        .box(0x55ff8c, 0, 0, 0.009, 0.24, 0.005, 0.003, { glow: 1, bevel: 0 })
        .box(0x55ff8c, 0, 0, 0.009, 0.005, 0.16, 0.003, { glow: 1, bevel: 0 })
    })
  }
  // ---- Shield relay beside the ramp ----
  c.box(0x2e3339, 2.35, f + 1.35, 7.12, 0.72, 0.86, 0.14, { ...steel, bevel: 0.03 }).box(
    0x17191d,
    2.35,
    f + 1.42,
    7.05,
    0.56,
    0.5,
    0.04,
    plate,
  )
  for (let i = 0; i < 4; i++)
    c.box(0x7de8ff, 2.17 + i * 0.12, f + 1.46, 7.02, 0.06, 0.34, 0.02, { glow: 0.5 + i * 0.35, bevel: 0.005 })
  c.box(tone(hazard, 0.9), 2.35, f + 1.06, 7.02, 0.3, 0.07, 0.09, { ...plate, bevel: 0.02 })
  for (const k of [-0.2, 0, 0.2])
    cable(
      c,
      [
        [2.35 + k, f + 1.75, 7.1],
        [2.4 + k * 1.3, f + 2.3, 7.08],
        [2.3 + k, f + 3.1, 7.12],
      ],
      0.03,
      k ? 0x131417 : 0x5e1f16,
    )
  // ---- Teleporter: everything that does not move ----
  c.at(pad.x, f, pad.z, 0, 0, 0, () => {
    c.tube(0x24282e, 0, 0.018, 0, 1.56, 0.036, 1.56, { ...steel, sides: 28, bevel: 0.01 })
    c.ring(0x6d727a, 0, 0.036, 0, 0.735, 0.022, { ...steel, rot: along })
    for (let i = 0; i < 16; i++)
      c.at(0, 0.038, 0, 0, (i * Math.PI) / 8, 0, () =>
        c.box(i % 2 ? 0x3c4148 : 0x555b63, 0, 0, 0.6, 0.2, 0.014, 0.16, { ...steel, bevel: 0.004 }),
      )
    for (let i = -4; i <= 4; i++)
      c.box(0x474c54, i * 0.1, 0.04, 0, 0.022, 0.01, 2 * Math.sqrt(Math.max(0, 0.2 - (i * 0.1) ** 2)), {
        ...steel,
        bevel: 0,
      })
    for (let i = 0; i < 4; i++)
      c.at(0, 0.03, 0, 0, i * 1.571 + 0.785, 0, () => tape(c, 0, 0.004, 0.84, 0.34, 0.03, 0.1))
  })
  c.at(-3.45, f, pad.z, 0, Math.PI / 2, 0, () => {
    // Local x runs along the wall, +z looks into the cabin.
    c.box(0x26292e, 0, 1.12, -0.05, 1.36, 2.16, 0.12, { ...plate, bevel: 0.03 })
    for (const s of [-1, 1]) {
      c.box(0x3d4249, s * 0.66, 1.05, 0.0, 0.2, 2.1, 0.24, { ...steel, bevel: 0.03 })
      // Copper wound by hand.
      for (let i = 0; i < 13; i++)
        c.ring(i % 5 === 4 ? 0x3c4148 : 0x9a5428, s * 0.66, 0.42 + i * 0.1, 0.02, 0.135, 0.03, {
          metal: 0.8,
          rough: 0.35,
          rot: along,
        })
      c.tube(0xb9b3a4, s * 0.66, 1.84, 0.02, 0.2, 0.2, 0.2, { rough: 0.3, sides: 12 }).tube(
        iron,
        s * 0.66,
        0.28,
        0.02,
        0.3,
        0.1,
        0.3,
        steel,
      )
      c.at(s * 0.66, 0.1, 0.13, 0, 0, 0, () => tape(c, 0, 0, 0, 0.2, 0.16, 0.012))
      cable(
        c,
        [
          [s * 0.66, 1.95, 0],
          [s * 0.55, 2.35, -0.04],
          [s * 0.72, 2.75, -0.08],
        ],
        0.035,
        s > 0 ? 0x5e1f16 : 0x131417,
      )
      c.limb(iron, [s * 0.3, 2.2, 0.06], [s * 0.1, 2.44, 0.78], 0.035, 0.03, steel)
    }
    c.box(0x3d4249, 0, 2.17, 0.02, 1.5, 0.2, 0.26, { ...steel, bevel: 0.05 })
    for (let i = 0; i < 7; i++)
      c.box(0x9a5428, -0.45 + i * 0.15, 2.17, 0.02, 0.06, 0.24, 0.3, { metal: 0.8, rough: 0.35, bevel: 0.02 })
    c.ring(0x555b63, 0, 1.14, 0.03, 0.53, 0.035, steel)
    // Emitter over the plate.
    c.tube(0x33383e, 0, 2.47, 0.9, 0.62, 0.12, 0.62, { ...steel, sides: 18 }).ring(
      0x9a5428,
      0,
      2.42,
      0.9,
      0.27,
      0.035,
      { metal: 0.8, rough: 0.35, rot: along },
    )
    cable(
      c,
      [
        [0.1, 2.52, 0.9],
        [0.2, 2.85, 0.7],
        [0.35, 3.0, 0.1],
        [0.3, 2.9, -0.08],
      ],
      0.03,
    )
    // Console: two buttons and a gauge.
    c.at(0.94, 1.15, 0.0, 0, 0, 0, () => {
      c.box(0x33383e, 0, 0, 0, 0.3, 0.62, 0.2, { ...plate, bevel: 0.03 }).box(
        0x1a1c20,
        0,
        0.02,
        0.1,
        0.25,
        0.52,
        0.02,
        { ...plate, bevel: 0.01 },
      )
      c.limb(iron, [0, -0.3, -0.03], [0, -1.15, -0.03], 0.035, 0.035, steel)
      for (const [y, k] of [
        [0.02, 0xffa33c],
        [-0.15, 0x4fb8ff],
      ]) {
        c.tube(0x6d727a, -0.045, y, 0.11, 0.13, 0.03, 0.13, { ...steel, rot: along }).tube(
          k,
          -0.045,
          y,
          0.135,
          0.095,
          0.04,
          0.095,
          { glow: 1.3, rot: along, bevel: 0.01 },
        )
        // Arrows: home, and out.
        const up = k === 0xffa33c ? 1 : -1
        c.box(0xb9b3a4, 0.075, y, 0.114, 0.014, 0.07, 0.004, { bevel: 0 })
        for (const a of [-1, 1])
          c.box(0xb9b3a4, 0.075 + a * 0.014, y + up * 0.026, 0.114, 0.012, 0.04, 0.004, {
            bevel: 0,
            rot: [0, 0, a * up * 0.8],
          })
      }
      c.box(0x0c0d0f, -0.095, 0.19, 0.112, 0.03, 0.1, 0.01, { bevel: 0 })
    })
  })
}
const i0 = (x: number, z: number) => (x === 3.37 && z === -6.35 ? 0.44 : 0) // the top crate rests on another
export function hull(): Hull {
  const root = new T.Group()
  const outer = clayMaterial({ detail: 0.75, wear: 0.85, rim: 0.14, rimColor: 0x6f8fd0 }),
    cabin = clayMaterial({ detail: 0.8, wear: 0.6 })
  const exterior = solid(root, shell(0, 0, 0), outer)
  let last = '0/0/0'
  const outfit = (frame: number, paint: number, gun: number) => {
    const key = [frame, paint, gun].join('/')
    if (key === last) return
    last = key
    exterior.geometry.dispose()
    exterior.geometry = shell(frame, paint, gun)
  }
  const c = new Clay()
  interior(c)
  solid(root, c, cabin)
  // ---- Teleporter: what moves and glows ----
  const light = (hex: number, extra: T.MeshBasicMaterialParameters = {}) =>
    new T.MeshBasicMaterial({ color: hex, fog: false, ...extra })
  const ring = new T.Group()
  ring.position.set(-3.38, f + 1.14, pad.z)
  ring.rotation.y = Math.PI / 2
  root.add(ring)
  const wheel = new Clay()
    .ring(0x9a5428, 0, 0, 0, 0.43, 0.03, { metal: 0.85, rough: 0.3 })
    .ring(0x3c4148, 0, 0, 0.01, 0.36, 0.018, steel)
  for (let i = 0; i < 9; i++)
    wheel.at(0, 0, 0, 0, 0, (i * 6.2832) / 9, () => {
      wheel.box(i % 3 ? 0x555b63 : 0xa8481f, 0, 0.43, 0.01, 0.1, 0.11, 0.1, { ...steel, bevel: 0.015 })
      if (i % 3 === 0) wheel.box(0x3c4148, 0, 0.2, 0, 0.03, 0.34, 0.03, steel)
    })
  wheel.tube(0x3c4148, 0, 0, 0.01, 0.16, 0.08, 0.16, { ...steel, rot: along })
  const rotor = solid(ring, wheel, cabin, false)
  const shine = light(0x58d8ff),
    parts: T.BufferGeometry[] = [0.66, 0.4].map((q) =>
      new T.TorusGeometry(q, 0.014, 6, 48).rotateX(Math.PI / 2).translate(pad.x, f + 0.046, pad.z),
    )
  parts.push(
    new T.TorusGeometry(0.47, 0.012, 6, 48).rotateY(Math.PI / 2).translate(-3.36, f + 1.14, pad.z),
    new T.CircleGeometry(0.22, 20).rotateX(Math.PI / 2).translate(-2.55, f + 2.405, pad.z),
  )
  const glow = new T.Mesh(mergeGeometries(parts), shine)
  const haze = light(0x58d8ff, {
    transparent: true,
    opacity: 0,
    blending: T.AdditiveBlending,
    depthWrite: false,
    side: T.DoubleSide,
  })
  haze.onBeforeCompile = (x) => {
    x.vertexShader =
      'varying float vRise;\n' +
      x.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvRise = uv.y;')
    x.fragmentShader =
      'varying float vRise;\n' +
      x.fragmentShader.replace(
        '#include <opaque_fragment>',
        'diffuseColor.a *= (.06 + .94 * pow(abs(vRise * 2. - 1.), 3.)) * (.6 + .4 * sin(vRise * 90.));\n#include <opaque_fragment>',
      )
  }
  const beam = new T.Mesh(new T.CylinderGeometry(0.3, 0.68, 2.34, 28, 1, true).translate(0, 1.21, 0), haze)
  beam.position.set(pad.x, f, pad.z)
  beam.visible = false
  beam.renderOrder = 6
  const signal = light(0x46ff7c),
    lamp = new T.Mesh(new T.SphereGeometry(0.045, 14, 10).translate(-3.34, f + 1.52, pad.z - 0.94), signal),
    gauge = new T.Mesh(new T.BoxGeometry(0.01, 0.1, 0.03).translate(0, 0.05, 0), signal)
  gauge.position.set(-3.33, f + 1.29, pad.z - 0.845)
  root.add(glow, beam, lamp, gauge)
  let before = 0
  const setTele = (charge: number, ready: number, t: number) => {
    const dt = Math.max(0, Math.min(0.1, t - before)),
      on = ready >= 1
    before = t
    rotor.rotation.z += dt * (on ? 0.5 : 0.08) + dt * charge * charge * 26
    const hum = on ? 0.55 + Math.sin(t * 1.7) * 0.12 : 0.05 + ready * 0.22
    shine.color
      .setHex(0x58d8ff)
      .lerp(white, charge * 0.6)
      .multiplyScalar(hum + charge * (3.2 + Math.sin(t * 47) * 0.9))
    beam.visible = charge > 0.01
    haze.opacity = charge * charge * (0.5 + Math.sin(t * 61) * 0.16)
    beam.scale.set(1 - charge * 0.12, 1, 1 - charge * 0.12)
    signal.color
      .setHex(on ? 0x46ff7c : 0xff3520)
      .multiplyScalar(on ? 1.6 : 0.6 + 1.3 * Math.max(0, Math.sin(t * 3.4)))
    gauge.scale.y = Math.max(0.04, Math.min(1, ready))
  }
  setTele(0, 1, 0)
  // ---- Moving parts ----
  const seats = [
    [-1, -1.2],
    [1, 0.95],
  ].map(([s, z]) => {
    const g = new T.Group()
    g.position.set(s * 3.05, f + 0.44, z)
    root.add(g)
    const b = new Clay()
      .limb(grey, [0, -0.1, 0], [-s * 0.7, 0, 0], 0.045, 0.045, steel)
      .box(0x4a1f17, -s * 0.72, 0.05, 0, 0.44, 0.1, 0.44, { ...soft, bevel: 0.04 })
      .box(0x4a1f17, -s * 0.95, 0.3, 0, 0.08, 0.34, 0.4, { ...soft, bevel: 0.03 })
    solid(g, b, cabin)
    return g
  })
  const lever = new T.Group()
  lever.position.set(-1.95, f + 1.15, 6.8)
  root.add(lever)
  solid(
    lever,
    new Clay()
      .limb(grey, [0, 0, 0], [0, 0.32, -0.14], 0.025, 0.025, steel)
      .ball(0xff4a3a, 0, 0.35, -0.15, 0.1, 0.1, 0.1, { rough: 0.3 }),
    cabin,
  )
  const stick = new T.Group()
  stick.position.set(0, f + 0.72, -7.85)
  root.add(stick)
  solid(
    stick,
    new Clay()
      .limb(grey, [0, 0, 0], [0, 0.26, 0.08], 0.03, 0.03, steel)
      .box(dark, 0, 0.32, 0.1, 0.44, 0.06, 0.06, plate)
      .box(dark, -0.2, 0.38, 0.1, 0.05, 0.14, 0.06, plate)
      .box(dark, 0.2, 0.38, 0.1, 0.05, 0.14, 0.06, plate),
    cabin,
  )
  const reels = [-0.2, 0.2].map((z) => {
    const g = new T.Group()
    g.position.set(3.0, f + 1.13, -4.8 + z)
    root.add(g)
    const q = new Clay().tube(0xd8dbe2, 0, 0, 0, 0.24, 0.03, 0.24, { ...steel, rot: [0, 0, Math.PI / 2] })
    for (let i = 0; i < 3; i++)
      q.box(0x2b303a, -0.02, Math.cos(i * 2.094) * 0.06, Math.sin(i * 2.094) * 0.06, 0.012, 0.05, 0.05)
    solid(g, q, cabin, false)
    return g
  })
  // Hologram above the table.
  const star = new T.Group()
  star.position.set(0, f + 1.45, -3.4)
  root.add(star)
  const holo = new T.MeshBasicMaterial({
    color: 0x4fd6ff,
    transparent: true,
    opacity: 0.5,
    blending: T.AdditiveBlending,
    depthWrite: false,
    fog: false,
  })
  const h = new T.Mesh(
    new T.IcosahedronGeometry(0.3, 2),
    new T.MeshBasicMaterial({
      color: 0x4fd6ff,
      wireframe: true,
      transparent: true,
      opacity: 0.4,
      blending: T.AdditiveBlending,
      depthWrite: false,
    }),
  )
  star.add(
    h,
    new T.Mesh(new T.TorusGeometry(0.46, 0.006, 6, 60).rotateX(1.3), holo),
    new T.Mesh(new T.TorusGeometry(0.6, 0.005, 6, 60).rotateX(1.8), holo),
  )
  // Ramp hinged at the floor edge. It doubles as the rear door.
  const ramp = new T.Group()
  ramp.position.set(0, f - 0.02, 7.45)
  root.add(ramp)
  const q = new Clay().box(0x2c3036, 0, -0.06, 2.05, 3.3, 0.1, 4.1, steel),
    rr = rng(31)
  for (let i = 0; i < 24; i++)
    q.box(0x4f545b, 0, 0.005, 0.14 + i * 0.166, 2.7, 0.026, 0.045, { ...steel, bevel: 0 })
  for (const x of [-1.36, -0.68, 0, 0.68, 1.36])
    q.box(0x5a5f66, x, 0.008, 2.05, 0.06, 0.03, 4, { ...steel, bevel: 0 })
  for (let i = 0; i < 6; i++)
    q.box(0x7a7f86, 0, 0.026, 0.45 + i * 0.62, 2.5, 0.022, 0.07, { ...steel, bevel: 0.006 }) // cleats
  for (const s of [-1, 1]) {
    q.at(s * 1.54, 0.0, 2.05, -Math.PI / 2, 0, Math.PI / 2, () => tape(q, 0, 0, 0, 4, 0.18, 0.05))
    for (let i = 0; i < 4; i++)
      q.box(0xffb25e, s * 1.62, 0.03, 0.5 + i * 1.02, 0.05, 0.05, 0.14, { glow: 2.2 })
    q.limb(0x9aa0a8, [s * 1.45, -0.13, 0.3], [s * 1.45, -0.13, 2.4], 0.035, 0.035, steel)
  }
  // The underside is the rear door when it is shut.
  q.at(0, -0.11, 2.05, Math.PI / 2, 0, 0, () => {
    for (let i = 0; i < 3; i++)
      for (let k = 0; k < 4; k++)
        q.box(
          tone(k === 3 ? 0x6f4a30 : 0x8d8a80, 0.5 + rr() * 0.25),
          -1.02 + i * 1.02,
          -1.5 + k * 1.0,
          0.01,
          0.98,
          0.96,
          0.05,
          { ...plate, bevel: 0.02 },
        )
    tape(q, 0, -1.9, 0.045, 2.9, 0.2)
    stencil(q, 'GK', 0, 0.55, 0.05, 0.8, 0x2b2f35)
    for (const s of [-1, 1]) q.box(iron, s * 1.1, 0.0, 0.05, 0.14, 3.4, 0.1, steel)
  })
  solid(ramp, q, cabin)
  const door = new T.Group()
  root.add(door)
  const glassMat = new T.MeshStandardMaterial({
    color: 0x9fd4e8,
    transparent: true,
    opacity: 0.12,
    roughness: 0.05,
    metalness: 0.2,
    depthWrite: false,
  })
  const panes: [number, number, number, number, number, number][] = [[0, f + 1.95, -9.55, 7.4, 2.2, 0.03]]
  for (const s of [-1, 1])
    for (const [z, d] of [
      [-6.05, 3.4],
      [-1, 2.2],
      [4.25, 1.9],
    ])
      panes.push([s * 3.8, f + 1.7, z, 0.03, 1.5, d])
  const g = new Clay()
  for (const [x, y, z, w, hh, d] of panes) g.box(0xffffff, x, y, z, w, hh, d, { bevel: 0 })
  const glass = new T.Mesh(g.build(), glassMat)
  glass.renderOrder = 5
  root.add(glass)
  // Clone pod glass.
  const tube = new T.Mesh(
    new T.CylinderGeometry(0.5, 0.5, 1.9, 20, 1, true),
    new T.MeshStandardMaterial({
      color: 0x7dffe0,
      emissive: 0x1f8f76,
      emissiveIntensity: 0.3,
      transparent: true,
      opacity: 0.2,
      side: T.DoubleSide,
      depthWrite: false,
    }),
  )
  tube.position.set(-3, f + 1.25, 4.4)
  root.add(tube)
  // Engine flames.
  const flame = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    side: T.DoubleSide,
    uniforms: { power: { value: 0 }, time: { value: 0 } },
    vertexShader:
      'varying vec2 v; uniform float power; void main(){ v = uv; vec3 p = position; p.xy *= mix(1., .25, uv.y * uv.y); p.z *= .4 + power * 2.6; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.); }',
    fragmentShader: `varying vec2 v; uniform float power, time;
      void main(){ float f = pow(1. - v.y, 1.6) * smoothstep(0., .1, v.y), w = .82 + .18 * sin(v.y * 40. - time * 60.) ;
      vec3 c = mix(vec3(.25,.55,1.), vec3(1.,.95,.85), f * f) * (1. + power * 3.); gl_FragColor = vec4(c * f * w * power * 1.6, 1.); }`,
  })
  const flames = [-1, 1].map((s) => {
    const geo = new T.CylinderGeometry(0.95, 0.95, 4, 20, 8, true).translate(0, 2, 0).rotateX(Math.PI / 2)
    const m = new T.Mesh(geo, flame)
    m.position.set(s * 7.2, f + 1.8, 7.05)
    m.frustumCulled = false
    root.add(m)
    return m
  })
  const turret = new T.Group()
  turret.position.set(0, f + 4.5, 3.6)
  root.add(turret)
  solid(
    turret,
    new Clay()
      .tube(0x3a3e44, 0, 0.12, 0, 1.1, 0.4, 1.1, { ...steel, sides: 16 })
      .ring(tone(hazard, 0.8), 0, 0.3, 0, 0.5, 0.03, { ...plate, rot: along })
      .box(0x4a4e55, 0, 0.5, 0.05, 0.62, 0.46, 0.9, { ...steel, bevel: 0.07 })
      .box(0x6d6a60, 0, 0.56, -0.42, 0.72, 0.5, 0.1, { ...plate, bevel: 0.03, rot: [-0.2, 0, 0] })
      .tube(0x464f38, 0.44, 0.48, 0.1, 0.4, 0.26, 0.4, { ...steel, rot: [0, 0, Math.PI / 2] })
      .tube(dark, -0.16, 0.5, -0.95, 0.12, 1.3, 0.12, { ...steel, rot: along })
      .tube(dark, 0.16, 0.5, -0.95, 0.12, 1.3, 0.12, { ...steel, rot: along })
      .tube(soot, -0.16, 0.5, -1.58, 0.18, 0.22, 0.18, { ...steel, rot: along })
      .tube(soot, 0.16, 0.5, -1.58, 0.18, 0.22, 0.18, { ...steel, rot: along })
      .box(0xff4a30, 0, 0.7, -0.48, 0.2, 0.05, 0.03, { glow: 2.4 }),
    cabin,
  )
  return {
    root,
    outfit,
    ramp,
    door,
    flames,
    reels,
    star,
    turret,
    cabin,
    glass,
    stick,
    seats,
    tele: { ring: rotor, glow, beam, lamp, gauge },
    setTele,
  }
}
export const closed = -Math.PI / 2 // ramp angle when it seals the ship
export const lowered = Math.atan2(f, 3.95)
