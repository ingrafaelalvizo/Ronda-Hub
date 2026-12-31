// The Keepers' ship. A closed freighter with a walkable cabin that matches the colliders in ground.ts.
import * as T from 'three'
import { Clay, clayMaterial, solid, type ClayMaterial, type Finish } from './clay'
import { deck as f } from './ground'
import { batteries, liveries } from './data'

const steel: Finish = { metal: 0.6, rough: 0.45 },
  plate: Finish = { metal: 0.25, rough: 0.55 },
  soft: Finish = { rough: 0.9 }
const orange = 0xd9622b,
  dark = 0x2b303a,
  grey = 0x6d7480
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
}
// Replace only the exterior mesh. The walkable cabin and its moving parts remain intact.
function shell(frame: number, paint: number, gun: number) {
  const { body: cream, stripe: orange, trim: navy } = liveries[paint]
  const o = new Clay()
  o.box(cream, 0, 0.72, -1, 7.9, 0.9, 17.1, { ...plate, bevel: 0.2 }) // belly
  o.box(navy, 0, 0.3, -1, 5.2, 0.3, 14, plate)
  for (const s of [-1, 1]) {
    // Side walls with window gaps.
    o.box(cream, s * 3.86, f + 0.5, -1, 0.2, 1.0, 17, plate)
    o.box(cream, s * 3.86, f + 2.95, -1, 0.2, 1.1, 17, plate)
    for (const [z, d] of [
      [-8.6, 1.6],
      [-3.2, 2.2],
      [1.7, 3.2],
      [6.4, 2.4],
    ])
      o.box(cream, s * 3.86, f + 1.7, z, 0.2, 1.5, d, plate)
    o.box(orange, s * 3.93, f + 0.92, -1, 0.14, 0.24, 16.6, plate)
    o.box(navy, s * 3.92, f + 0.1, -1, 0.2, 0.5, 16.9, plate)
    // Engine nacelles on stub wings.
    o.box(cream, s * 5.4, f + 1.5, 3.2, 3.2, 0.42, 5.2, { ...plate, bevel: 0.15, rot: [0, 0, s * 0.12] })
    o.box(orange, s * 5.5, f + 1.75, 1.4, 2.6, 0.1, 0.5, { ...plate, rot: [0, 0, s * 0.12] })
    o.tube(cream, s * 7.2, f + 1.8, 3.2, 2.5, 6.4, 2.5, {
      ...plate,
      rot: [Math.PI / 2, 0, 0],
      sides: 20,
      bevel: 0.2,
    })
    o.tube(navy, s * 7.2, f + 1.8, -0.3, 2.1, 0.9, 2.1, { ...steel, rot: [Math.PI / 2, 0, 0], sides: 20 })
    o.ring(orange, s * 7.2, f + 1.8, 0.6, 1.26, 0.07, plate)
    o.tube(dark, s * 7.2, f + 1.8, 6.7, 2.05, 0.9, 2.05, { ...steel, rot: [Math.PI / 2, 0, 0], sides: 20 })
    o.ring(grey, s * 7.2, f + 1.8, 7.1, 0.98, 0.1, steel)
    // Fins and tail lights.
    if (frame === 1) {
      // Swept blades, forward canards and split tail.
      o.at(s * 8.25, f + 1.85, 0.9, 0, -s * 0.65, s * 0.16, () => {
        o.box(cream, 0, 0, 0, 12.9, 0.48, 3.9, { ...plate, bevel: 0.14 })
        o.box(navy, 0, 0, -1.95, 12.8, 0.3, 0.48, steel)
        o.box(orange, s * 5.35, 0, 0, 0.76, 0.51, 3.96, plate)
        o.box(navy, s * 6.32, 0.62, 0.27, 0.26, 1.48, 3.2, { ...plate, rot: [0.35, 0, -s * 0.3] })
        o.box(0x86ffd0, s * 6.46, 0.04, -1.3, 0.08, 0.13, 1.3, { glow: 2 })
      })
      o.box(orange, s * 5.35, f + 1.7, -6.2, 4.9, 0.28, 1.9, { ...plate, rot: [0, -s * 0.56, 0] })
      o.box(navy, s * 7.6, f + 3.75, 5.4, 0.28, 3, 3.4, { ...plate, rot: [0.5, 0, -s * 0.5] })
    } else if (frame === 2) {
      // Segmented armored sponsons and reinforced cargo racks.
      o.box(navy, s * 6.8, f + 1.65, -2.2, 5.7, 2.85, 14, { ...steel, bevel: 0.65 })
      for (let i = 0; i < 4; i++) {
        const z = -7.15 + i * 3.5
        o.box(cream, s * 7.25, f + 2.12, z, 5.3, 3.6, 3.28, { ...plate, bevel: 0.6 })
        o.box(orange, s * 7.25, f + 2.12, z, 5.42, 3.74, 0.66, plate)
        o.box(navy, s * 8.8, f + 4.03, z, 0.42, 0.4, 3.42, steel)
        o.box(navy, s * 5.65, f + 4.03, z, 0.42, 0.4, 3.42, steel)
        o.box(0xffd38a, s * 9.93, f + 2.6, z, 0.06, 0.12, 0.45, { glow: 2.1 })
      }
      for (const y of [1.4, 2.2, 3]) o.box(dark, s * 7.25, f + y, -8.86, 3.7, 0.34, 0.18, steel)
    } else if (frame === 3) {
      // A low, sickle-shaped forward sweep with a luminous leading edge and twin sensor lances.
      o.at(0, f + 1.75, 0, 0, 0, s * 0.12, () => {
        const wing = new T.Shape()
        wing.moveTo(s * 3.45, -2.1)
        wing.quadraticCurveTo(s * 12.3, -3.4, s * 16.5, -11.7)
        wing.bezierCurveTo(s * 16.4, -1.5, s * 12.55, 4.8, s * 3.45, 5.6)
        wing.closePath()
        const panel = new T.ExtrudeGeometry(wing, {
          depth: 0.26,
          bevelThickness: 0.13,
          bevelSize: 0.14,
          bevelSegments: 1,
          curveSegments: 14,
        })
        for (const h of [0, 0.48])
          o.mesh(panel, h ? cream : navy, 0, h, h * 0.44, 1, 1, 1, {
            ...plate,
            rot: [Math.PI / 2, 0, 0],
          })
        panel.dispose()
        const edge = wing.curves[1].getPoints(18)
        for (let i = 0; i < edge.length - 1; i++) {
          const a = edge[i],
            b = edge[i + 1]
          o.limb(0x87f2ff, [a.x, 0.56, a.y + 0.25], [b.x, 0.56, b.y + 0.25], 0.09, 0.09, {
            glow: 2,
            sides: 5,
            plain: true,
          })
        }
        o.box(orange, s * 12.4, 0.12, -2.3, 1.15, 1.08, 8.3, { ...plate, rot: [0, -s * 0.5, 0] })
        for (const h of [0, 1, 2])
          o.box(navy, s * (8.6 + h * 0.55), 0.61, h * -0.42, 0.32, 0.12, 3, { rot: [0, -s * 0.5, 0] })
      })
      o.limb(navy, [s * 5.6, f + 2.55, 0.6], [s * 5.6, f + 2.55, -11.4], 0.66, 0.14, steel)
      o.limb(0xffd593, [s * 5.6, f + 2.55, -11.4], [s * 5.6, f + 2.55, -13], 0.08, 0.04, { glow: 2 })
      o.ring(0x87f2ff, s * 7.2, f + 1.8, 7.19, 0.9, 0.048, { glow: 2 })
      o.at(s * 10.65, f + 3.66, 2.45, 0, -s * 0.15, s * 0.48, () => {
        o.box(navy, 0, 0, 0, 6.8, 0.42, 2.2, { ...steel, bevel: 0.18 })
        o.box(orange, s * 2.57, 0, 0, 0.82, 0.53, 2.32, plate)
        o.box(0x87f2ff, 0, 0.045, 1.12, 6.56, 0.12, 0.15, {glow:2})
        o.box(navy, s * 3.34, 0.74, -0.4, 0.21, 1.8, 2.5, { ...steel, rot: [-0.42, 0, 0] })
        o.box(0x87f2ff, s * 3.34, 1.56, -0.72, 0.26, 0.1, 2.38, { glow: 2, rot: [-0.42, 0, 0] })
      })
      o.box(navy, s * 6.6, f + 4.3, 5.6, 0.25, 5.5, 1.85, { ...steel, rot: [0.6, 0, s * 0.52] })
      o.box(orange, s * 5.3, f + 6.1, 6.8, 0.32, 0.6, 1.9, { ...plate, rot: [0.6, 0, s * 0.52] })
    } else if (frame === 4) {
      // A pair of induction rings, flight coils and long armored forward pontoons.
      o.box(navy, s * 8.7, f + 2.35, 1.1, 10.6, 1.12, 3.2, { ...steel, bevel: 0.28 })
      o.box(navy, s * 8.8, f + 2.6, -3.8, 3.1, 2.7, 15, { ...steel, bevel: 0.7 })
      for (let i = 0; i < 3; i++) {
        const z = -9.55 + i * 3.75
        o.box(cream, s * 8.8, f + 2.9, z, 3.66, 3.4, 3.52, { ...plate, bevel: 0.65 })
        o.box(orange, s * 8.8, f + 4.56, z, 0.95, 0.15, 3.56, plate)
        for (const a of [-1, 1])
          o.box(0x66ffff, s * 10.64, f + 2.7, z + a * 0.63, 0.06, 0.17, 0.96, { glow: 2.2 })
      }
      o.at(s * 10.6, f + 3.85, 5.1, -0.12, 0, 0, () => {
        o.ring(navy, 0, 0, 0, 3.68, 0.63, steel)
        o.ring(orange, 0, 0, 0.53, 3.68, 0.16, plate)
        o.ring(0x5df4ff, 0, 0, 0.29, 3.15, 0.14, { glow: 2.5 })
        o.ring(0x5df4ff, 0, 0, -0.44, 3.18, 0.09, { glow: 2.5 })
        for (let i = 0; i < 12; i++)
          o.at(0, 0, 0, 0, 0, (i * Math.PI) / 6, () => {
            o.box(cream, 0, 3.88, 0, 1.68, 0.96, 1.6, { ...plate, bevel: 0.21 })
            o.box(navy, 0, 3.87, 0, 0.65, 1.01, 1.65, steel)
            o.box(0xffd095, 0, 3.87, 0.843, 0.17, 0.62, 0.04, { glow: 1.95 })
          })
      })
    } else o.box(orange, s * 7.2, f + 3.7, 4.9, 0.16, 1.9, 2, { ...plate, rot: [0.35, 0, 0], bevel: 0.06 })
    o.box(s < 0 ? 0xff4a3a : 0x43ff8a, s * 8.5, f + 1.8, 1, 0.1, 0.14, 0.4, { glow: 3 })
    // Landing legs.
    for (const z of [-6.4, 4.4]) {
      o.limb(grey, [s * 3.3, 0.8, z], [s * 4.3, 0.12, z], 0.16, 0.13, steel)
      o.tube(dark, s * 4.35, 0.08, z, 1.1, 0.16, 1.1, steel)
    }
    // Antennas and roof kit.
    o.box(grey, s * 2.4, f + 3.95, 3.4, 1.4, 0.4, 3.2, { ...steel, bevel: 0.08 })
    o.limb(grey, [s * 1.7, f + 3.8, -6], [s * 2.1, f + 5.6, -5.4], 0.05, 0.02, steel)
  }
  o.box(cream, 0, f + 3.62, -1, 7.9, 0.36, 17, { ...plate, bevel: 0.12 })
  o.box(orange, 0, f + 3.83, -2.4, 1.5, 0.06, 12, plate)
  o.tube(navy, 0, f + 4.15, 3.6, 1.7, 0.5, 1.7, { ...steel, sides: 18 })
  // Nose around the windscreen.
  o.box(cream, 0, f + 0.3, -9.9, 7.9, 1.1, 1.2, { ...plate, bevel: 0.25 })
  o.box(navy, 0, f - 0.1, -10.5, 5.6, 0.7, 0.8, { ...plate, bevel: 0.2 })
  o.box(cream, 0, f + 3.35, -9.55, 7.9, 0.5, 0.6, { ...plate, bevel: 0.12 })
  for (const x of [-3.7, -1.25, 1.25, 3.7])
    o.box(x * x > 4 ? cream : grey, x, f + 1.95, -9.55, x * x > 4 ? 0.5 : 0.12, 2.4, 0.3, {
      ...plate,
      rot: [0.12, 0, 0],
    })
  for (const s of [-1, 1]) {
    const length = [1.25, 1.8, 3.1][gun],
      y = 1.6
    o.tube(dark, s * 2.6, y, -10.45, 1.02, 0.75, 1.02, { ...steel, rot: [Math.PI / 2, 0, 0] })
    for (let i = 0; i < (gun === 1 ? 4 : 1); i++) {
      const x = s * 2.6 + (gun === 1 ? 0.23 * Math.cos((i * Math.PI) / 2) : 0),
        h = y + (gun === 1 ? 0.23 * Math.sin((i * Math.PI) / 2) : 0),
        d = [0.6, 0.21, 0.7][gun]
      o.tube(grey, x, h, -10.55 - length / 2, d, length, d, { ...steel, rot: [Math.PI / 2, 0, 0] })
      o.tube(batteries[gun].color, x, h, -10.56 - length, d * 0.78, 0.06, d * 0.78, {
        glow: 2.4,
        rot: [Math.PI / 2, 0, 0],
      })
    }
    if (gun === 2)
      for (let i = 0; i < 6; i++)
        o.ring(batteries[gun].color, s * 2.6, y, -11.15 - i * 0.4, 0.38, 0.065, { glow: 1.3 })
    // Rear wall beside the ramp.
    o.box(cream, s * 2.75, f + 1.7, 7.42, 2.4, 3.5, 0.24, plate)
    o.box(orange, s * 1.72, f + 1.6, 7.56, 0.16, 3.2, 0.12, plate)
    o.box(0xffc94d, s * 2.9, f + 2.7, 7.56, 0.5, 0.18, 0.08, { glow: 1.6 })
  }
  o.box(cream, 0, f + 3.3, 7.42, 3.4, 0.5, 0.24, plate)
  return o.build()
}
export function hull(): Hull {
  const root = new T.Group()
  const outer = clayMaterial({ panels: true, detail: 0.5 }),
    cabin = clayMaterial({ detail: 0.45 })
  const exterior = solid(root, shell(0, 0, 0), outer)
  let last = '0/0/0'
  const outfit = (frame: number, paint: number, gun: number) => {
    const key = [frame, paint, gun].join('/')
    if (key === last) return
    last = key
    exterior.geometry.dispose()
    exterior.geometry = shell(frame, paint, gun)
  }
  // ---- Cabin ----
  const c = new Clay()
  c.box(0x4d5563, 0, f - 0.02, -1, 7.4, 0.06, 16.7, { metal: 0.35, rough: 0.6 })
  for (let z = -8; z < 7; z += 1.5) c.box(0x3b424e, 0, f + 0.012, z, 7.3, 0.02, 0.05, steel)
  c.box(orange, 0, f + 0.014, 1.5, 1.7, 0.02, 11, { rough: 0.95 }) // worn carpet runner
  c.box(0xe9a34a, 0, f + 0.018, 1.5, 1.3, 0.02, 10.6, { rough: 0.95 })
  for (const s of [-1, 1]) {
    c.box(0x8a8f98, s * 3.66, f + 0.5, -1, 0.14, 1.0, 16.7, plate)
    c.box(0xb9b3a4, s * 3.66, f + 2.9, -1, 0.14, 1.0, 16.7, plate)
    for (const [z, d] of [
      [-8.6, 1.6],
      [-3.2, 2.2],
      [1.7, 3.2],
      [6.4, 2.4],
    ]) {
      c.box(0xb9b3a4, s * 3.66, f + 1.7, z, 0.14, 1.5, d, plate)
      c.box(0x6d7480, s * 3.6, f + 1.7, z - d / 2 + 0.05, 0.2, 1.6, 0.1, steel)
      c.box(0x6d7480, s * 3.6, f + 1.7, z + d / 2 - 0.05, 0.2, 1.6, 0.1, steel)
    }
    c.box(orange, s * 3.58, f + 1.0, -1, 0.05, 0.12, 16.6, plate)
    // Pipes and ribs.
    c.tube(0xb56a3a, s * 3.35, f + 3.1, -1, 0.14, 16.4, 0.14, { ...steel, rot: [Math.PI / 2, 0, 0] })
    c.tube(0x7d8490, s * 3.14, f + 3.2, -1, 0.09, 16.4, 0.09, { ...steel, rot: [Math.PI / 2, 0, 0] })
    c.box(0xb9b3a4, s * 2.7, f + 1.7, 7.24, 2.2, 3.4, 0.12, plate)
    c.box(0x6d7480, s * 1.62, f + 1.6, 7.2, 0.16, 3.2, 0.2, steel)
  }
  for (const z of [-6.2, -2, 0.2, 3.4, 5.2]) {
    c.box(0x777f8b, 0, f + 3.3, z, 7.3, 0.16, 0.22, steel)
    for (const s of [-1, 1])
      c.box(0x777f8b, s * 3.42, f + 2.9, z, 0.4, 0.9, 0.2, { ...steel, rot: [0, 0, s * 0.6] })
  }
  c.box(0x8a8f98, 0, f + 3.42, -1, 7.4, 0.06, 16.7, plate)
  for (const [z, x] of [
    [-5, 0],
    [-0.9, 0],
    [4.3, 0],
  ]) {
    c.box(0x51586a, x, f + 3.32, z, 1.9, 0.1, 0.42, steel)
    c.box(0xffe6b8, x, f + 3.26, z, 1.7, 0.05, 0.26, { glow: 2.2 })
  }
  // Helm.
  c.box(0x3a4250, 0, f + 0.42, -8.6, 4.7, 0.84, 0.95, { ...plate, bevel: 0.08 })
  c.box(0x2b303a, 0, f + 0.9, -8.45, 4.5, 0.1, 0.75, { ...plate, rot: [0.3, 0, 0] })
  for (const [x, col] of [
    [-1.6, 0x5ce1ff],
    [-0.55, 0xffb347],
    [0.55, 0x74ff9c],
    [1.6, 0x5ce1ff],
  ])
    c.box(col, x, f + 0.965, -8.42, 0.8, 0.02, 0.36, { glow: 0.9, rot: [0.3, 0, 0], bevel: 0.01 })
  for (let i = 0; i < 16; i++)
    c.box([0xff5a47, 0xffc94d, 0x74ff9c, 0x5ce1ff][i % 4], -2.1 + i * 0.28, f + 0.9, -8.1, 0.07, 0.05, 0.05, {
      glow: i % 3 ? 1.8 : 0.4,
    })
  c.box(0x7a2f26, 0, f + 0.52, -6.75, 0.62, 0.16, 0.6, { ...soft, bevel: 0.06 }) // pilot seat
  c.box(0x7a2f26, 0, f + 1.02, -6.42, 0.6, 1.0, 0.15, { ...soft, bevel: 0.06, rot: [0.12, 0, 0] })
  c.box(0x8d3a2f, 0, f + 1.55, -6.36, 0.34, 0.2, 0.13, { ...soft, bevel: 0.05 })
  c.tube(grey, 0, f + 0.24, -6.7, 0.2, 0.48, 0.2, steel)
  // Lucky toys on the dash.
  c.ball(0xe8d5b5, -2, f + 1.05, -8.2, 0.12, 0.16, 0.12, soft)
  c.ball(0x8f6440, -2, f + 1.18, -8.2, 0.12, 0.11, 0.11, soft)
  // Star map table.
  c.tube(0x3a4250, 0, f + 0.4, -3.4, 1.5, 0.8, 1.5, { ...plate, sides: 8 })
  c.tube(0x6d7480, 0, f + 0.8, -3.4, 1.86, 0.1, 1.86, { ...steel, sides: 8 })
  c.tube(0x1a5b78, 0, f + 0.86, -3.4, 1.4, 0.03, 1.4, { glow: 1.1, sides: 24 })
  // Weapon bench.
  c.box(0x6e5236, -3.08, f + 0.88, 1.2, 0.95, 0.12, 2.4, soft)
  for (const z of [0.15, 2.25]) c.box(0x4b5160, -3.08, f + 0.42, z, 0.85, 0.84, 0.12, steel)
  c.box(0x7a4a2c, -3.3, f + 0.3, 1.2, 0.5, 0.5, 1.6, soft)
  c.box(0x4b5160, -3.5, f + 1.75, 1.2, 0.06, 1.2, 2.3, steel)
  for (let i = 0; i < 6; i++)
    c.limb(
      [0xd9622b, 0xb9bec9, 0x4f7da8][i % 3],
      [-3.42, f + 2.15, 0.35 + i * 0.34],
      [-3.42, f + 1.75 - (i % 2) * 0.12, 0.35 + i * 0.34],
      0.025,
      0.035,
      steel,
    )
  c.box(0xb9402f, -2.85, f + 1.0, 0.45, 0.36, 0.16, 0.3, steel)
  c.tube(0x67d8ff, -3.15, f + 1.05, 2.05, 0.16, 0.24, 0.16, { glow: 1.8 })
  c.tube(0xc46bff, -3.35, f + 1.02, 1.85, 0.12, 0.18, 0.12, { glow: 1.8 })
  c.limb(grey, [-3.4, f + 0.95, 0.5], [-3.1, f + 1.75, 0.8], 0.03, 0.025, steel)
  c.cone(0xffc94d, -3.02, f + 1.72, 0.86, 0.26, 0.2, 0.26, { ...plate, rot: [0.3, 0, -0.5] })
  // Comms console.
  c.box(0x3a4250, 3.2, f + 0.55, -1.2, 0.75, 1.1, 1.95, { ...plate, bevel: 0.07 })
  c.box(0x2b303a, 3.42, f + 1.55, -1.2, 0.3, 0.95, 1.9, { ...plate, bevel: 0.05 })
  c.box(0x2fd07a, 3.265, f + 1.58, -1.55, 0.02, 0.62, 0.9, { glow: 0.55, bevel: 0.005 })
  c.box(0x2f9fd0, 3.265, f + 1.58, -0.6, 0.02, 0.62, 0.7, { glow: 0.6, bevel: 0.005 })
  for (let i = 0; i < 12; i++)
    c.box(
      [0xffc94d, 0x74ff9c, 0xff5a47][i % 3],
      2.95 + (i % 3) * 0.1,
      f + 1.12,
      -1.95 + Math.floor(i / 3) * 0.42,
      0.05,
      0.03,
      0.09,
      { glow: i % 2 ? 1.6 : 0.3 },
    )
  c.limb(grey, [3.0, f + 1.1, -0.35], [2.8, f + 1.45, -0.45], 0.015, 0.012, steel)
  c.ball(dark, 2.79, f + 1.47, -0.45, 0.07, 0.07, 0.07)
  // Clone pod.
  c.tube(0x4b5160, -3, f + 0.15, 4.4, 1.3, 0.3, 1.3, steel)
  c.tube(0x4b5160, -3, f + 2.35, 4.4, 1.3, 0.34, 1.3, steel)
  c.tube(0x3df0c0, -3, f + 0.34, 4.4, 1.0, 0.06, 1.0, { glow: 1.8 })
  for (const s of [-1, 1]) c.box(0x6d7480, -3.35, f + 1.2, 4.4 + s * 0.5, 0.12, 2, 0.12, steel)
  c.limb(0x2b303a, [-3.4, f + 2.5, 4.4], [-3.4, f + 3.3, 3.6], 0.08, 0.08, soft)
  // Tape deck and record shelf.
  c.box(0x5a3a28, 3.28, f + 0.45, -4.8, 0.55, 0.9, 1.0, { ...soft, bevel: 0.03 })
  c.box(0x2b2f38, 3.24, f + 1.08, -4.8, 0.45, 0.36, 0.9, { ...plate, bevel: 0.04 })
  c.box(0xffb347, 3.01, f + 0.98, -4.8, 0.02, 0.05, 0.6, { glow: 1.8, bevel: 0.005 })
  for (let i = 0; i < 9; i++)
    c.box(
      [0xe8643c, 0x4f7da8, 0xe9c04a, 0x58a06c, 0xb0538a][i % 5],
      3.08,
      f + 0.5,
      -5.18 + i * 0.09,
      0.1,
      0.3,
      0.06,
      soft,
    )
  // Cargo bay marks, net and crates.
  c.box(0xe9b949, 2.05, f + 0.015, 4.2, 2.7, 0.012, 0.08, { rough: 0.9 })
  c.box(0xe9b949, 2.05, f + 0.015, 6.2, 2.7, 0.012, 0.08, { rough: 0.9 })
  for (const x of [0.72, 3.38]) c.box(0xe9b949, x, f + 0.015, 4.3, 0.08, 0.012, 3.8, { rough: 0.9 })
  c.box(0x6d7480, 3.45, f + 1.0, 4.2, 0.2, 0.08, 3.4, steel)
  // Bunk with a blanket on the left, above the clone pod corner.
  c.box(0x4b5160, -3.05, f + 0.45, -4.6, 1.0, 0.12, 2.1, steel)
  c.box(0xd8cfbb, -3.05, f + 0.56, -4.6, 0.92, 0.14, 2.0, { ...soft, bevel: 0.06 })
  c.box(0x3d6f8f, -3.0, f + 0.62, -4.2, 0.98, 0.1, 1.3, { ...soft, bevel: 0.05 })
  c.box(0xf1ead9, -3.1, f + 0.66, -5.35, 0.6, 0.14, 0.36, { ...soft, bevel: 0.06 })
  // Posters.
  c.box(0xe8643c, -3.57, f + 1.95, -3.05, 0.02, 0.8, 0.58, { ...soft, bevel: 0.005 })
  c.ball(0xffe08a, -3.56, f + 2.05, -3.05, 0.02, 0.36, 0.36, soft)
  c.box(0x2f7f8f, 3.57, f + 1.95, 1.3, 0.02, 0.9, 0.62, { ...soft, bevel: 0.005 })
  c.box(0xf3e8cf, 3.555, f + 1.75, 1.3, 0.02, 0.12, 0.46, { ...soft, bevel: 0.004 })
  c.gem(0xffc94d, 3.55, f + 2.08, 1.3, 0.03, 0.3, 0.26)
  // Ramp controls, with a matching release switch outside.
  c.box(0x3a4250, -1.95, 1.55, 7.72, 0.44, 0.72, 0.35, steel)
  c.box(0xe9b949, -1.95, 1.55, 7.9, 0.32, 0.46, 0.06, plate)
  c.box(0xff5a47, -1.95, 1.55, 7.96, 0.19, 0.24, 0.09, { glow: 1.6 })
  c.box(0x3a4250, -1.95, f + 1.15, 6.95, 0.42, 0.7, 0.3, steel)
  c.box(0xe9b949, -1.95, f + 1.56, 6.95, 0.46, 0.1, 0.32, plate)
  c.box(0xff5a47, -1.8, f + 1.36, 6.79, 0.08, 0.08, 0.03, { glow: 2 })
  // Hanging mug hooks and a plant.
  c.tube(0xb56a3a, 1.75, f + 1.04, -8.2, 0.16, 0.18, 0.16, { ...soft, top: 0.58 })
  for (let i = 0; i < 6; i++)
    c.limb(
      0x6f9a3b,
      [1.75, f + 1.1, -8.2],
      [1.75 + Math.cos(i) * 0.16, f + 1.36, -8.2 + Math.sin(i) * 0.12],
      0.012,
      0.004,
    )
  // Gunner stations: a sight on a swivel arm between two ammo drums.
  for (const [s, z] of [
    [-1, -1.2],
    [1, 0.95],
  ]) {
    c.box(0x3a4250, s * 3.32, f + 0.5, z, 0.5, 1, 0.9, { ...plate, bevel: 0.06 }).box(
      orange,
      s * 3.06,
      f + 0.5,
      z,
      0.03,
      0.86,
      0.12,
      plate,
    )
    c.box(0x2b303a, s * 3.2, f + 1.04, z, 0.5, 0.08, 0.86, { ...plate, rot: [0, 0, s * 0.2] })
    for (const k of [-1, 1]) {
      c.tube(0x5d6a4c, s * 3.34, f + 1.3, z + k * 0.3, 0.26, 0.42, 0.26, { ...steel, sides: 16 }).ring(
        0xe9b949,
        s * 3.34,
        f + 1.42,
        z + k * 0.3,
        0.135,
        0.012,
        { ...plate, rot: [Math.PI / 2, 0, 0] },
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
    c.box(0x86ffd0, s * 2.925, f + 1.67, z, 0.012, 0.2, 0.3, { glow: 0.9, bevel: 0.004 })
      .box(0x1c3a32, s * 2.917, f + 1.67, z, 0.008, 0.012, 0.3)
      .box(0x1c3a32, s * 2.917, f + 1.67, z, 0.008, 0.2, 0.012)
  }
  // Shield relay beside the ramp.
  c.box(0x3a4250, 2.35, f + 1.35, 7.12, 0.72, 0.86, 0.14, { ...steel, bevel: 0.03 }).box(
    0x23262d,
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
  c.box(0xe9b949, 2.35, f + 1.06, 7.02, 0.3, 0.07, 0.09, { ...plate, bevel: 0.02 })
  solid(root, c, cabin)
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
      .box(0x7a2f26, -s * 0.72, 0.05, 0, 0.44, 0.1, 0.44, { ...soft, bevel: 0.04 })
      .box(0x7a2f26, -s * 0.95, 0.3, 0, 0.08, 0.34, 0.4, { ...soft, bevel: 0.03 })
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
  const q = new Clay().box(0x7b828e, 0, -0.06, 2.05, 3.3, 0.12, 4.1, steel)
  for (let i = 0; i < 8; i++) q.box(0x4d5563, 0, 0.015, 0.4 + i * 0.48, 3, 0.03, 0.1, steel)
  for (const s of [-1, 1]) q.box(0xe9b949, s * 1.55, 0.02, 2.05, 0.12, 0.03, 4, { rough: 0.8 })
  for (const s of [-1, 1])
    for (let i = 0; i < 4; i++) q.box(0xffc26a, s * 1.6, 0.05, 0.5 + i * 1.02, 0.08, 0.06, 0.12, { glow: 2 })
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
      emissiveIntensity: 0.5,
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
      void main(){ float f = pow(1. - v.y, 1.6), w = .82 + .18 * sin(v.y * 40. - time * 60.) ;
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
      .tube(grey, 0, 0.15, 0, 0.9, 0.5, 0.9, steel)
      .box(dark, 0, 0.45, 0, 0.6, 0.5, 0.9, steel)
      .tube(grey, -0.16, 0.5, -0.9, 0.13, 1.3, 0.13, { ...steel, rot: [Math.PI / 2, 0, 0] })
      .tube(grey, 0.16, 0.5, -0.9, 0.13, 1.3, 0.13, { ...steel, rot: [Math.PI / 2, 0, 0] })
      .box(0xff5a47, 0, 0.62, -0.46, 0.2, 0.08, 0.03, { glow: 2.4 }),
    cabin,
  )
  return { root, outfit, ramp, door, flames, reels, star, turret, cabin, glass, stick, seats }
}
export const closed = -Math.PI / 2 // ramp angle when it seals the ship
export const lowered = Math.atan2(f, 3.95)
