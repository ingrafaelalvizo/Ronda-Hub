// Creatures, weapons and loot. Geometry is built once per kind and shared by every copy.
import * as T from 'three'
import { Clay, clayMaterial, solid, type ClayMaterial, type Finish } from './clay'
import { sweep } from './sculpt'
import { beast, stir, viewer } from './beasts'
import { makeHunter, moveHunter } from './hunters'
import { calm, moveQuiet, shapeQuiet } from './quiet'
import { items, type MobId, type WeaponId } from './data'

const cache = new Map<string, T.BufferGeometry>()
const fullGeometry = new WeakMap<T.BufferGeometry, T.BufferGeometry>()
const reduced = new WeakSet<T.Object3D>()

// At a distance a 2 cm patch of a limb covers only a few pixels. Collapse
// triangles within those patches while keeping the original vertex buffers,
// paint and articulated joints. All copies of one limb share the new index.
function distantGeometry(g: T.BufferGeometry) {
  if (!g.index || g.index.count < 1800 || !g.userData.shared) return g
  const key = 'lod/' + g.id
  const found = cache.get(key)
  if (found) return found
  const p = g.getAttribute('position'),
    grid = new Map<number, number>()
  const remap = new Uint32Array(p.count)
  for (let i = 0; i < p.count; i++) {
    const cell =
      Math.round(p.getX(i) * 50) + 1024 * (Math.round(p.getY(i) * 50) + 1024 * Math.round(p.getZ(i) * 50))
    const n = grid.get(cell)
    if (n === undefined) grid.set(cell, i)
    remap[i] = n ?? i
  }
  const indices: number[] = [],
    source = g.index.array
  for (let i = 0; i < source.length; i += 3) {
    const a = remap[source[i]],
      b = remap[source[i + 1]],
      c = remap[source[i + 2]]
    if (a !== b && b !== c && a !== c) indices.push(a, b, c)
  }
  if (!indices.length || indices.length > source.length * 0.85) {
    cache.set(key, g)
    return g
  }
  const coarse = new T.BufferGeometry()
  for (const [name, attribute] of Object.entries(g.attributes)) coarse.setAttribute(name, attribute)
  coarse.setIndex(indices)
  if (!g.boundingSphere) g.computeBoundingSphere()
  coarse.boundingSphere = g.boundingSphere
  coarse.userData.shared = true
  fullGeometry.set(coarse, g)
  cache.set(key, coarse)
  return coarse
}

export function actorDetail(root: T.Object3D, distance: number, threshold: number) {
  const was = reduced.has(root),
    far = distance > threshold + (was ? -0.45 : 0.45)
  if (was === far) return
  if (far) reduced.add(root)
  else reduced.delete(root)
  root.traverse((o) => {
    if (!(o instanceof T.Mesh)) return
    o.geometry = far ? distantGeometry(o.geometry) : (fullGeometry.get(o.geometry) ?? o.geometry)
  })
}
export const shape = (key: string, draw: (c: Clay) => void) => {
  let g = cache.get(key)
  if (!g) {
    const c = new Clay()
    draw(c)
    g = c.build()
    g.userData.shared = true
    cache.set(key, g)
  }
  return g
}
export const joint = (parent: T.Object3D, x: number, y: number, z: number) => {
  const g = new T.Group()
  g.position.set(x, y, z)
  parent.add(g)
  return g
}
const metal: Finish = { metal: 0.85, rough: 0.35 },
  cloth: Finish = { rough: 0.9 }

// ---- Weapons ---- Grip at the origin, muzzle toward -z.
export const muzzle: Record<WeaponId, number> = {
  bat: 0,
  stick: 0,
  blasters: 0.42,
  pistol: 0.225,
  scatter: 0.725,
  smg: 0.42,
  rifle: 0.965,
  sword: 0,
  knife: 0,
  none: 0,
}
// Where the lamp of each gun sits. It shines along -z. Blasters have the same one in each hand.
export const lamp: Partial<Record<WeaponId, [number, number, number]>> = {
  blasters: [0, -0.012, -0.262],
  pistol: [0, 0.006, -0.205],
  smg: [0.046, 0.075, -0.372],
  scatter: [0.05, 0.068, -0.585],
  rifle: [-0.052, 0.062, -0.575],
}
// Height of the line of sight above the grip.
export const sight: Partial<Record<WeaponId, number>> = {
  blasters: 0.15,
  pistol: 0.115,
  smg: 0.152,
  scatter: 0.128,
  rifle: 0.165,
}
const along: [number, number, number] = [Math.PI / 2, 0, 0]
// Flashlight on a rail: knurled body, flared head and a hot lens that faces forward.
function torch(c: Clay, [x, y, z]: [number, number, number], r: number, l: number) {
  const shell: Finish = { metal: 0.3, rough: 0.6 }
  c.tube(0x1c1f22, x, y, z + l * 0.58, r * 1.5, l * 0.8, r * 1.5, { ...shell, rot: along })
  for (let i = 0; i < 4; i++)
    c.tube(0x2b3034, x, y, z + l * (0.5 + i * 0.13), r * 1.66, l * 0.05, r * 1.66, {
      ...shell,
      rot: along,
      bevel: 0.001,
    })
  c.tube(0x23272b, x, y, z + l * 0.13, r * 2.15, l * 0.26, r * 2.15, { ...shell, rot: along, bevel: 0.002 })
  c.tube(0x8c9196, x, y, z + 0.004, r * 2.0, 0.008, r * 2.0, {
    metal: 0.9,
    rough: 0.2,
    rot: along,
    bevel: 0.001,
  })
  c.tube(0xfff0cf, x, y, z + 0.001, r * 1.62, 0.006, r * 1.62, {
    glow: 3.2,
    rough: 0.05,
    rot: along,
    bevel: 0.001,
  })
  c.ball(0xffffff, x, y, z - 0.001, r * 0.7, r * 0.7, 0.006, { glow: 5 })
  c.tube(0x3a3f43, x, y, z + l * 1.01, r * 1.1, 0.012, r * 1.1, { ...shell, rot: along, bevel: 0.002 })
}
// A tube that is open at both ends and shows its inner wall.
function pipe(
  c: Clay,
  color: number,
  x: number,
  y: number,
  z0: number,
  z1: number,
  r0: number,
  r1: number,
  o: Finish,
) {
  const g = new T.CylinderGeometry(r0, r1, Math.abs(z1 - z0), 22, 1, true)
  const place: Finish = { ...o, rot: along }
  // The cylinder's top ends up at the +z side.
  c.mesh(g, color, x, y, (z0 + z1) / 2, 1, 1, 1, place)
  const n = g.getAttribute('normal')
  for (let i = 0; i < n.count; i++) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i))
  const ix = g.index!
  for (let i = 0; i < ix.count; i += 3) {
    const a = ix.getX(i)
    ix.setX(i, ix.getX(i + 1))
    ix.setX(i + 1, a)
  }
  c.mesh(g, 0x08090a, x, y, (z0 + z1) / 2, 0.93, 1, 0.93, { rough: 0.9, rot: along })
  g.dispose()
}
// A pane that only shows from one side, so it never blocks the view through a sight.
function pane(c: Clay, color: number, x: number, y: number, z: number, r: number, back: boolean, o: Finish) {
  const g = new T.CircleGeometry(r, 24)
  c.mesh(g, color, x, y, z, 1, 1, 1, { ...o, rot: [0, back ? 0 : Math.PI, 0] })
  g.dispose()
}
const gunmetal: Finish = { metal: 0.3, rough: 0.76, bevel: 0.006 },
  worn: Finish = { metal: 0.5, rough: 0.5, bevel: 0.002 },
  polymer: Finish = { rough: 0.88, metal: 0, bevel: 0.008 }
// Bright edges where the finish has rubbed off.
const scuff = (c: Clay, x: number, y: number, z: number, w: number, h: number, d: number) =>
  c.box(0x8a8f92, x, y, z, w, h, d, { ...worn, bevel: 0.0008 })
function rail(c: Clay, y: number, z0: number, z1: number, w = 0.026) {
  const n = Math.round(Math.abs(z1 - z0) / 0.022)
  c.box(0x1d2023, 0, y, (z0 + z1) / 2, w * 0.72, 0.008, Math.abs(z1 - z0), gunmetal)
  for (let i = 0; i < n; i++)
    c.box(0x1a1d1f, 0, y + 0.007, z0 + ((z1 - z0) * (i + 0.5)) / n, w, 0.008, 0.012, {
      ...gunmetal,
      bevel: 0.0015,
    })
}
// Grip with a raked back, side panels and a trigger in its guard.
function handle(c: Clay, color: number, y: number, h: number, w = 0.044, rake = 0.24) {
  c.at(0, y, 0.01, rake, 0, 0, () => {
    c.box(color, 0, -h / 2, 0, w, h, 0.064, { ...polymer, bevel: 0.014 })
    for (const s of [-1, 1])
      for (let i = 0; i < 6; i++)
        c.box(0x141516, s * w * 0.5, -h * 0.22 - i * h * 0.105, 0.0, 0.004, h * 0.05, 0.042, {
          rough: 0.95,
          bevel: 0.001,
        })
    c.box(0x17181a, 0, -h - 0.002, 0.0, w * 1.06, 0.012, 0.068, { ...polymer, bevel: 0.004 })
  })
}
function trigger(c: Clay, y: number, z: number) {
  c.limb(0x52565a, [0, y, z + 0.012], [0, y - 0.03, z + 0.004], 0.005, 0.004, { ...worn, plain: true })
  const g: [number, number, number][] = [
    [0, y, z - 0.034],
    [0, y - 0.034, z - 0.034],
    [0, y - 0.046, z - 0.014],
    [0, y - 0.045, z + 0.026],
  ]
  sweep(c, g, [0.0055, 0.0055, 0.0055, 0.0055], 0x17191c, {
    metal: 0.6,
    rough: 0.5,
    seg: 6,
    sub: 3,
    up: [1, 0, 0],
  })
}
function firearm(c: Clay, kind: WeaponId, glow: number, level: number) {
  const mark = { glow: 1.5 + level * 0.4, rough: 0.2 },
    at = lamp[kind]!
  if (kind === 'pistol') {
    // Slide, frame, hammer and three-dot sights.
    c.box(0x383d41, 0, 0.082, -0.09, 0.041, 0.044, 0.25, { ...gunmetal, bevel: 0.007 })
    c.box(0x1f2225, 0, 0.049, -0.078, 0.037, 0.028, 0.222, polymer)
    c.box(0x101113, 0.0205, 0.088, -0.07, 0.002, 0.024, 0.058, { rough: 0.5, metal: 0.5, bevel: 0.001 })
    c.box(0xa0834a, 0.0212, 0.088, -0.07, 0.002, 0.016, 0.046, { metal: 0.95, rough: 0.3, bevel: 0.001 })
    for (const s of [-1, 1]) {
      for (let i = 0; i < 6; i++)
        c.box(0x191b1e, s * 0.0207, 0.082, 0.024 - i * 0.008, 0.002, 0.034, 0.0035, {
          rough: 0.8,
          bevel: 0.0005,
        })
      for (let i = 0; i < 3; i++)
        c.box(0x191b1e, s * 0.0207, 0.082, -0.178 - i * 0.008, 0.002, 0.03, 0.0035, {
          rough: 0.8,
          bevel: 0.0005,
        })
      scuff(c, s * 0.0185, 0.1035, -0.1, 0.0025, 0.0018, 0.2)
      c.box(0x4a4e52, s * 0.02, 0.052, 0.008, 0.004, 0.007, 0.034, worn)
    }
    c.tube(0x8c9196, 0, 0.083, -0.2165, 0.021, 0.008, 0.021, { ...worn, rot: along, bevel: 0.001 })
    c.tube(0x050505, 0, 0.083, -0.2185, 0.0135, 0.008, 0.0135, { rough: 1, rot: along, bevel: 0.001 })
    c.box(0x1b1d1f, 0, 0.109, -0.2, 0.0045, 0.012, 0.012, { ...gunmetal, bevel: 0.001 })
    c.ball(glow, 0, 0.111, -0.1935, 0.0042, 0.0042, 0.003, mark)
    for (const s of [-1, 1]) {
      c.box(0x1b1d1f, s * 0.0085, 0.109, 0.02, 0.01, 0.012, 0.012, { ...gunmetal, bevel: 0.001 })
      c.ball(glow, s * 0.0085, 0.111, 0.027, 0.004, 0.004, 0.003, mark)
    }
    c.box(0x2e3336, 0, 0.088, 0.041, 0.01, 0.026, 0.014, { ...gunmetal, bevel: 0.003, rot: [0.5, 0, 0] })
    handle(c, 0x222526, 0.045, 0.118, 0.038, 0.26)
    trigger(c, 0.037, -0.05)
    c.box(0x1f2225, at[0], 0.03, -0.16, 0.022, 0.014, 0.05, gunmetal)
    torch(c, at, 0.0135, 0.075)
  } else if (kind === 'smg') {
    c.box(0x32373a, 0, 0.072, -0.09, 0.052, 0.072, 0.3, { ...gunmetal, bevel: 0.01 })
    c.box(0x232628, 0, 0.032, -0.062, 0.044, 0.036, 0.17, polymer)
    // Shroud with cooling holes around a stubby barrel.
    c.tube(0x2a2e32, 0, 0.075, -0.3, 0.046, 0.15, 0.046, { ...gunmetal, rot: along })
    for (let i = 0; i < 4; i++)
      for (let k = 0; k < 4; k++) {
        const a = k * 1.571 + 0.785
        c.ball(
          0x060607,
          Math.cos(a) * 0.0215,
          0.075 + Math.sin(a) * 0.0215,
          -0.25 - i * 0.032,
          0.013,
          0.013,
          0.017,
          { rough: 1 },
        )
      }
    c.tube(0x3d4144, 0, 0.075, -0.392, 0.028, 0.045, 0.028, { ...worn, rot: along, bevel: 0.003 })
    c.tube(0x050505, 0, 0.075, -0.4135, 0.015, 0.006, 0.015, { rough: 1, rot: along, bevel: 0.001 })
    // Curved magazine.
    for (let i = 0; i < 6; i++)
      c.at(0, 0.012 - i * 0.032, -0.108 - i * i * 0.0018, i * 0.055, 0, 0, () => {
        c.box(i % 2 ? 0x282d30 : 0x303538, 0, -0.016, 0, 0.029, 0.036, 0.05, { ...gunmetal, bevel: 0.004 })
      })
    c.at(0, -0.184, -0.165, 0.34, 0, 0, () => c.box(0x1b1d1f, 0, 0, 0, 0.034, 0.012, 0.056, polymer))
    c.box(0x232628, 0, 0.025, -0.106, 0.038, 0.04, 0.062, gunmetal)
    handle(c, 0x1f2223, 0.03, 0.115, 0.038, 0.2)
    trigger(c, 0.018, -0.042)
    // Folding stock in wire.
    for (const s of [-1, 1]) {
      c.limb(0x41464a, [s * 0.022, 0.09, 0.05], [s * 0.022, 0.082, 0.235], 0.0058, 0.0058, {
        ...worn,
        plain: true,
      })
      c.limb(0x41464a, [s * 0.022, 0.082, 0.235], [s * 0.019, 0.002, 0.245], 0.0058, 0.0058, {
        ...worn,
        plain: true,
      })
      scuff(c, s * 0.0265, 0.106, -0.09, 0.002, 0.002, 0.27)
    }
    c.box(0x1b1d1f, 0, 0.04, 0.247, 0.05, 0.1, 0.014, polymer)
    c.box(0x272b2e, 0, 0.082, 0.055, 0.052, 0.044, 0.022, gunmetal)
    // Bolt handle, ejection port and sights.
    c.box(0x0c0d0e, 0.0262, 0.084, -0.08, 0.002, 0.026, 0.07, { rough: 0.7, bevel: 0.001 })
    c.limb(0x52565a, [-0.026, 0.092, -0.14], [-0.052, 0.096, -0.143], 0.006, 0.007, { ...worn, plain: true })
    rail(c, 0.111, -0.2, 0.02)
    c.ring(0x202325, 0, 0.14, 0.012, 0.015, 0.0035, gunmetal)
    c.box(0x202325, 0, 0.125, 0.012, 0.012, 0.014, 0.01, gunmetal)
    for (const s of [-1, 1])
      c.box(0x202325, s * 0.0115, 0.118, -0.345, 0.0035, 0.042, 0.012, { ...gunmetal, bevel: 0.001 })
    c.box(0x202325, 0, 0.113, -0.345, 0.003, 0.034, 0.006, { ...gunmetal, bevel: 0.001 })
    c.ball(glow, 0, 0.132, -0.342, 0.0045, 0.0045, 0.0045, mark)
    c.box(0x202325, 0.033, 0.075, -0.325, 0.022, 0.02, 0.05, gunmetal)
    torch(c, at, 0.0145, 0.085)
  } else if (kind === 'scatter') {
    const wood = 0x4a2f1f,
      oil: Finish = { rough: 0.5, bevel: 0.012 }
    c.box(0x33373a, 0, 0.066, -0.1, 0.056, 0.078, 0.25, { ...gunmetal, bevel: 0.012 })
    // Barrel over magazine tube.
    c.tube(0x3f4448, 0, 0.09, -0.47, 0.036, 0.5, 0.036, { ...gunmetal, rot: along, metal: 0.5 })
    c.tube(0x3f4346, 0, 0.09, -0.712, 0.041, 0.022, 0.041, { ...worn, rot: along })
    c.tube(0x050505, 0, 0.09, -0.7215, 0.026, 0.006, 0.026, { rough: 1, rot: along, bevel: 0.001 })
    c.tube(0x2e3336, 0, 0.048, -0.43, 0.034, 0.42, 0.034, { ...gunmetal, rot: along })
    c.tube(0x383b3e, 0, 0.048, -0.645, 0.037, 0.026, 0.037, { ...worn, rot: along })
    c.box(0x272b2e, 0, 0.07, -0.6, 0.046, 0.086, 0.022, gunmetal)
    // Ribbed pump, darkened by years of hands.
    c.box(wood, 0, 0.044, -0.37, 0.062, 0.056, 0.17, { ...oil, bevel: 0.018 })
    for (let i = 0; i < 8; i++)
      c.box(0x24150d, 0, 0.04, -0.304 - i * 0.019, 0.065, 0.05, 0.006, { rough: 0.8, bevel: 0.016 })
    // Stock.
    c.at(0, 0.055, 0.03, 0.13, 0, 0, () => {
      c.box(wood, 0, -0.01, 0.06, 0.042, 0.06, 0.12, { ...oil, bevel: 0.018 })
      c.box(wood, 0, -0.022, 0.2, 0.045, 0.1, 0.2, { ...oil, bevel: 0.018 })
      c.box(0x181818, 0, -0.022, 0.308, 0.046, 0.108, 0.022, { rough: 0.95, bevel: 0.008 })
      c.box(0x6d4a30, 0.0215, 0.02, 0.19, 0.002, 0.004, 0.16, { rough: 0.6, bevel: 0.001 })
    })
    handle(c, wood, 0.035, 0.098, 0.04, 0.5)
    trigger(c, 0.03, -0.048)
    // Shells ready on the side saddle.
    c.box(0x1a1c1e, -0.0305, 0.07, -0.1, 0.006, 0.052, 0.17, { rough: 0.9, bevel: 0.002 })
    for (let i = 0; i < 5; i++) {
      const z = -0.036 - i * 0.032
      c.tube(i === 3 ? 0x3c4a2c : 0x7a2018, -0.0445, 0.082, z, 0.0215, 0.056, 0.0215, {
        rough: 0.55,
        bevel: 0.002,
        sides: 12,
      })
      c.tube(0xa98644, -0.0445, 0.046, z, 0.0225, 0.018, 0.0225, {
        metal: 0.95,
        rough: 0.3,
        bevel: 0.002,
        sides: 12,
      })
    }
    c.box(0x0b0c0d, 0.0283, 0.078, -0.095, 0.002, 0.032, 0.085, { rough: 0.7, bevel: 0.001 })
    c.box(0x8c9196, 0.029, 0.078, -0.088, 0.002, 0.02, 0.055, worn)
    for (const s of [-1, 1]) scuff(c, s * 0.024, 0.1045, -0.1, 0.002, 0.002, 0.21)
    rail(c, 0.107, -0.19, -0.02, 0.022)
    c.box(0x202325, 0, 0.113, -0.69, 0.005, 0.014, 0.014, { ...gunmetal, bevel: 0.001 })
    c.ball(glow, 0, 0.121, -0.688, 0.007, 0.007, 0.007, mark)
    c.box(0x202325, 0.026, 0.06, -0.535, 0.03, 0.022, 0.04, gunmetal)
    torch(c, at, 0.0165, 0.1)
  } else if (kind === 'rifle') {
    const olive = 0x27281f
    c.box(0x303337, 0, 0.066, -0.11, 0.05, 0.068, 0.32, { ...gunmetal, bevel: 0.009 })
    c.box(0x25272a, 0, 0.03, -0.09, 0.044, 0.034, 0.2, gunmetal)
    // Free-floating barrel inside a slotted handguard.
    c.tube(0x41464a, 0, 0.07, -0.66, 0.027, 0.5, 0.027, { ...gunmetal, rot: along })
    c.box(olive, 0, 0.066, -0.4, 0.05, 0.056, 0.28, { ...polymer, bevel: 0.014 })
    for (const s of [-1, 1])
      for (let i = 0; i < 5; i++)
        c.box(0x08090a, s * 0.0245, 0.07, -0.295 - i * 0.05, 0.004, 0.016, 0.034, { rough: 1, bevel: 0.0015 })
    // Muzzle brake.
    c.tube(0x383d40, 0, 0.07, -0.905, 0.042, 0.1, 0.042, { ...gunmetal, rot: along })
    for (let i = 0; i < 3; i++)
      for (const s of [-1, 1])
        c.box(0x050505, s * 0.017, 0.07, -0.878 - i * 0.026, 0.014, 0.018, 0.012, { rough: 1, bevel: 0.001 })
    c.tube(0x52565a, 0, 0.07, -0.9575, 0.038, 0.008, 0.038, { ...worn, rot: along })
    c.tube(0x050505, 0, 0.07, -0.9605, 0.018, 0.006, 0.018, { rough: 1, rot: along, bevel: 0.001 })
    // Magazine.
    c.at(0, 0.02, -0.15, 0.1, 0, 0, () => {
      c.box(0x2a2d30, 0, -0.062, 0, 0.031, 0.13, 0.074, { ...gunmetal, bevel: 0.006 })
      for (const z of [-0.018, 0.0, 0.018])
        c.box(0x1d1f22, 0, -0.062, z, 0.0335, 0.1, 0.005, { ...gunmetal, bevel: 0.001 })
      c.box(0x18191b, 0, -0.131, 0, 0.036, 0.012, 0.08, polymer)
    })
    handle(c, 0x222325, 0.026, 0.118, 0.04, 0.24)
    trigger(c, 0.014, -0.042)
    // Skeleton stock with a cheek rest.
    c.box(olive, 0, 0.078, 0.15, 0.036, 0.034, 0.21, { ...polymer, bevel: 0.012 })
    c.box(olive, 0, 0.106, 0.16, 0.034, 0.018, 0.13, { ...polymer, bevel: 0.007 })
    c.limb(olive, [0, 0.03, 0.06], [0, -0.018, 0.24], 0.017, 0.015, { ...polymer, plain: true })
    c.box(olive, 0, 0.03, 0.262, 0.038, 0.13, 0.032, { ...polymer, bevel: 0.01 })
    c.box(0x121212, 0, 0.03, 0.286, 0.04, 0.136, 0.018, { rough: 0.95, bevel: 0.006 })
    rail(c, 0.1045, -0.52, 0.03)
    // Scope: the tube is hollow, so the crew can look through it.
    const y = sight.rifle!,
      tube: Finish = { metal: 0.3, rough: 0.55 }
    pipe(c, 0x1b1d1f, 0, y, 0.03, -0.015, 0.0255, 0.0225, tube)
    pipe(c, 0x222526, 0, y, -0.015, -0.17, 0.0185, 0.0185, tube)
    pipe(c, 0x1b1d1f, 0, y, -0.17, -0.215, 0.0185, 0.031, tube)
    pipe(c, 0x1b1d1f, 0, y, -0.215, -0.28, 0.031, 0.031, tube)
    for (const [z, r] of [
      [0.03, 0.0245],
      [-0.28, 0.0298],
    ])
      c.ring(0x303337, 0, y, z, r, 0.0026, gunmetal)
    c.ring(0x303337, 0, y, -0.004, 0.0245, 0.0032, { rough: 0.9 })
    pane(c, 0x4a2a78, 0, y, -0.272, 0.029, false, { rough: 0.03, metal: 0.9, glow: 0.16 })
    pane(c, 0x1f6a78, 0.006, y + 0.008, -0.2735, 0.014, false, { rough: 0.03, metal: 0.8, glow: 0.4 })
    for (const r of [0, 1.571])
      c.box(glow, 0, y, -0.16, 0.036, 0.0007, 0.0007, { glow: 2.2, rot: [0, 0, r], bevel: 0.0001 })
    for (const [x, h] of [
      [0, 1],
      [0.03, 0],
    ])
      c.tube(0x2a2d30, x, y + h * 0.028, -0.092, 0.021, 0.02, 0.021, {
        ...gunmetal,
        rot: h ? [0, 0, 0] : [0, 0, Math.PI / 2],
      })
    for (const z of [-0.045, -0.142]) {
      c.ring(0x25272a, 0, y, z, 0.0205, 0.0042, gunmetal)
      c.box(0x25272a, 0, y - 0.034, z, 0.024, 0.032, 0.02, gunmetal)
    }
    c.limb(0x52565a, [0.024, 0.08, -0.03], [0.058, 0.064, -0.014], 0.0052, 0.0052, { ...worn, plain: true })
    c.ball(0x202325, 0.061, 0.062, -0.012, 0.02, 0.02, 0.02, gunmetal)
    c.box(0x0b0c0d, 0.0254, 0.078, -0.1, 0.002, 0.024, 0.08, { rough: 0.7, bevel: 0.001 })
    for (const s of [-1, 1]) scuff(c, s * 0.0215, 0.0995, -0.12, 0.002, 0.002, 0.28)
    c.box(glow, 0.0252, 0.046, -0.05, 0.002, 0.005, 0.03, { ...mark, bevel: 0.001 })
    c.box(0x202325, at[0] * 0.62, at[1], -0.525, 0.024, 0.02, 0.045, gunmetal)
    torch(c, at, 0.0165, 0.1)
  } else {
    // Sidearms of the star crew: heavier plates, caged emitters and heat scars.
    c.box(0x383d43, 0, 0.055, -0.1, 0.062, 0.082, 0.3, { ...gunmetal, bevel: 0.014 })
    c.box(0x6e241c, 0, 0.105, -0.085, 0.05, 0.03, 0.235, { rough: 0.52, metal: 0.35, bevel: 0.01 })
    for (const s of [-1, 1]) {
      c.box(0x262a2e, s * 0.033, 0.05, -0.14, 0.01, 0.05, 0.16, { ...gunmetal, bevel: 0.004 })
      for (let i = 0; i < 4; i++)
        c.box(0x0a0b0c, s * 0.0385, 0.05, -0.09 - i * 0.032, 0.003, 0.032, 0.012, { rough: 1, bevel: 0.001 })
      c.tube(0x44494c, s * 0.0185, 0.066, -0.32, 0.027, 0.17, 0.027, { ...worn, rot: along })
      c.tube(0x222527, s * 0.0185, 0.066, -0.39, 0.035, 0.05, 0.035, { ...gunmetal, rot: along })
      c.tube(0x060606, s * 0.0185, 0.066, -0.414, 0.017, 0.006, 0.017, { rough: 1, rot: along, bevel: 0.001 })
      c.tube(glow, s * 0.0185, 0.066, -0.355, 0.0285, 0.007, 0.0285, { ...mark, rot: along, bevel: 0.001 })
      scuff(c, s * 0.024, 0.1185, -0.085, 0.002, 0.002, 0.2)
      c.box(0x202325, s * 0.0125, 0.128, 0.018, 0.008, 0.02, 0.014, gunmetal)
    }
    c.box(0x2e3338, 0, 0.066, -0.275, 0.078, 0.034, 0.05, { ...gunmetal, bevel: 0.008 })
    c.box(glow, 0, 0.1215, -0.1, 0.011, 0.005, 0.13, mark)
    c.box(0x202325, 0, 0.128, -0.2, 0.006, 0.018, 0.012, gunmetal)
    c.limb(0x8a4a2a, [0.036, 0.085, 0.02], [0.04, 0.045, -0.24], 0.005, 0.005, {
      rough: 0.5,
      metal: 0.6,
      plain: true,
    })
    handle(c, 0x261f1c, 0.025, 0.125, 0.044, 0.28)
    trigger(c, 0.018, -0.045)
    c.box(0x202325, 0, 0.01, -0.215, 0.022, 0.02, 0.05, gunmetal)
    torch(c, at, 0.014, 0.08)
  }
}
export function weapon(kind: WeaponId, level: number, material: T.Material) {
  const glow = [0x67d8ff, 0x67d8ff, 0x8dff8a, 0xffc94d, 0xff6bd6][level] ?? 0x67d8ff
  const g = shape('w/' + kind + level, (c) => {
    const lit = { glow: 2.4 + level * 0.5 }
    if (kind === 'bat' || kind === 'stick') {
      const bat = kind === 'bat',
        wood = bat ? 0xc18b5a : 0x966039,
        axis: [number, number, number] = [Math.PI / 2, 0, 0]
      c.tube(wood, 0, 0, -0.18, 0.047, 0.66, bat ? 0.076 : 0.052, { rot: axis, ...cloth })
      if (bat) {
        c.tube(wood, 0, 0, -0.65, 0.081, 0.45, 0.105, { rot: axis, ...cloth })
        c.ball(wood, 0, 0, -0.89, 0.104, 0.104, 0.095)
        for (const z of [-0.65, -0.68]) c.tube(0x9f3128, 0, 0, z, 0.099, 0.018, 0.099, { rot: axis })
        c.tube(wood, 0, 0, 0.15, 0.071, 0.03, 0.071, { rot: axis })
      } else {
        c.limb(wood, [0, 0, -0.48], [-0.048, 0, -0.82], 0.034, 0.026)
        c.limb(wood, [-0.028, 0, -0.64], [0.075, 0.015, -0.72], 0.024, 0.013)
      }
      for (let j = 0; j < 8; j++)
        c.tube(j % 2 ? 0x303639 : 0x454b50, 0, 0, 0.11 - 0.033 * j, 0.058, 0.033, 0.058, { rot: axis })
    } else if (lamp[kind]) firearm(c, kind, glow, level)
    else if (kind === 'sword') {
      c.tube(0x2b2320, 0, 0, 0.02, 0.036, 0.2, 0.036, { rot: [Math.PI / 2, 0, 0], ...cloth })
      c.box(0xc8a24c, 0, 0, -0.1, 0.17, 0.035, 0.05, metal)
      c.box(0xd5dbe6, 0, 0, -0.52, 0.07, 0.014, 0.8, { metal: 0.9, rough: 0.18, bevel: 0.006 })
      c.box(0xd5dbe6, 0, 0, -0.95, 0.05, 0.012, 0.1, {
        metal: 0.9,
        rough: 0.18,
        rot: [0, Math.PI / 4, 0],
        bevel: 0.004,
      })
      c.box(level > 1 ? glow : 0x7f8896, 0, 0.001, -0.5, 0.014, 0.018, 0.7, level > 1 ? lit : metal)
      c.ball(0x4fc26b, 0, 0, 0.13, 0.05, 0.05, 0.05, { glow: 0.8 })
    } else if (kind === 'knife') {
      c.tube(0x3a2a22, 0, 0, 0.03, 0.04, 0.15, 0.04, { rot: [Math.PI / 2, 0, 0], ...cloth })
      c.box(0x8b2f2a, 0, 0, -0.06, 0.09, 0.03, 0.025, metal)
      c.box(0xcfd5df, 0, 0.01, -0.22, 0.016, 0.06, 0.3, { metal: 0.9, rough: 0.2, bevel: 0.006 })
      c.box(0xcfd5df, 0, 0.0, -0.385, 0.012, 0.035, 0.07, { metal: 0.9, rough: 0.2, bevel: 0.004 })
      if (level > 1) c.box(glow, 0, 0.034, -0.22, 0.018, 0.01, 0.27, lit)
    }
  })
  const m = new T.Mesh(g, material)
  m.castShadow = true
  return m
}

// ---- Creatures ----
export type Monster = {
  root: T.Group
  body: T.Group
  head: T.Group
  limbs: T.Group[]
  lows: T.Group[]
  bits: T.Group[]
  material: ClayMaterial
  kind: MobId
  elite: boolean
  ghost: T.Mesh[]
  a: {
    phase: number
    x: number
    z: number
    speed: number
    flash: number
    last: number
    next: number // when it twitches or changes its mind, twitches left and two random targets
    burst: number
    frame: number // last stop-motion frame
    jx: number
    jy: number
    seed: number
  }
}
const gilt: [number, number, number] = [1.35, 1.1, 0.72]
export const part = (m: { material: T.Material }, parent: T.Object3D, key: string, draw: (c: Clay) => void) =>
  solid(parent, shape('m/' + key, draw), m.material)
export function monster(kind: MobId, elite: boolean): Monster {
  const material = clayMaterial({
    rim: elite ? 0.9 : 0.1,
    rimColor: elite ? 0xffc34d : 0x9fb7ff,
    detail: 0.9,
  })
  if (elite) material.userData.tint.value.setRGB(...gilt)
  const root = new T.Group(),
    size = joint(root, 0, 0, 0),
    m: Monster = {
      root,
      body: joint(size, 0, 0, 0),
      head: new T.Group(),
      limbs: [],
      lows: [],
      bits: [],
      material,
      kind,
      elite,
      ghost: [],
      a: {
        phase: Math.random() * 9,
        x: 0,
        z: 0,
        speed: 0,
        flash: 0,
        last: 1,
        next: 0,
        burst: 0,
        frame: -1,
        jx: 0,
        jy: 0,
        seed: Math.random(),
      },
    }
  if (elite) size.scale.setScalar(1.35)
  if (calm.has(kind)) shapeQuiet(m)
  else if (kind === 'hart' || kind === 'bearer') makeHunter(m)
  else beast(m)
  root.traverse((o) => {
    if (o instanceof T.Mesh)
      o.onBeforeRender = (_r, _s, camera) => void viewer.setFromMatrixPosition(camera.matrixWorld)
  })
  return m
}
const chase = 2,
  wind = 3,
  strike = 4,
  rest = 5,
  stun = 6,
  freeze = 11
export function crawl(
  m: Monster,
  o: { state: number; st: number; hp: number; rope: number; extra?: number; high?: boolean },
  dt: number,
  t: number,
) {
  const a = m.a,
    p = m.root.position,
    k = 1 - Math.exp(-dt * 12)
  const v = Math.min(14, Math.hypot(p.x - a.x, p.z - a.z) / Math.max(dt, 0.004))
  a.x = p.x
  a.z = p.z
  a.speed += (v - a.speed) * (1 - Math.exp(-dt * 8))
  if (o.hp < a.last) a.flash = 1
  a.last = o.hp
  a.flash = Math.max(0, a.flash - dt * 7)
  m.material.userData.flash.value = a.flash * 0.65
  // Anger shows as a faint warmth.
  if (m.kind === 'brute' || m.kind === 'stalker') {
    const hot = o.extra ? 0.3 : 0,
      c = m.material.userData.tint.value,
      [r, g, b] = m.elite ? gilt : [1, 1, 1]
    c.r += (r + hot - c.r) * k
    c.g += (g - hot * 0.3 - c.g) * k
    c.b += (b - hot * 0.5 - c.b) * k
  }
  const s = o.state,
    run = Math.min(1.2, a.speed / 5)
  if (s !== freeze) a.phase += dt * (1.5 + a.speed * 2.1)
  const ph = a.phase,
    wound = s === wind ? Math.min(1, o.st * 3.2) : 0,
    hit = s === rest || s === strike ? Math.max(0, 1 - o.st * 3.5) : 0
  if (s === freeze && m.kind !== 'stalker') return
  const wobble = s === stun ? Math.sin(t * 12) * 0.08 : 0
  m.body.rotation.z = wobble
  const beat = { s, run, ph, wound, hit, k, bold: o.extra ?? 0, high: !!o.high, st: o.st, rope: o.rope }
  if (calm.has(m.kind)) return moveQuiet(m, beat, t)
  if (m.kind === 'hart' || m.kind === 'bearer') return moveHunter(m, ph, run, wound, hit, t, s === chase, k)
  stir(m, beat, t)
}

// ---- Loot ----
export function item(kind: string, material: T.Material) {
  if (kind === 'bat' || kind === 'stick') return weapon(kind, 1, material)
  const tint = items[kind]?.tint ?? 0xffffff
  return new T.Mesh(
    shape('i/' + kind, (c) => {
      switch (kind) {
        case 'tape':
          c.box(tint, 0, 0.12, 0, 0.36, 0.24, 0.12, { rough: 0.5 })
          c.box(0x2a2d35, 0, 0.15, -0.055, 0.28, 0.1, 0.03)
          for (const s of [-1, 1])
            c.tube(0xd8dbe2, s * 0.075, 0.15, -0.07, 0.07, 0.02, 0.07, { rot: [Math.PI / 2, 0, 0], ...metal })
          c.box(0x67d8ff, 0, 0.055, -0.06, 0.2, 0.025, 0.02, { glow: 1.6 })
          c.limb(0x2a2d35, [-0.13, 0.24, 0], [0.13, 0.24, 0], 0.014)
          break
        case 'coil':
          c.tube(0x5c616c, 0, 0.17, 0, 0.17, 0.34, 0.17, metal)
          for (let i = 0; i < 5; i++)
            c.ring(tint, 0, 0.06 + i * 0.055, 0, 0.11, 0.024, { ...metal, rot: [Math.PI / 2, 0, 0] })
          c.ball(0x67d8ff, 0, 0.36, 0, 0.1, 0.1, 0.1, { glow: 2 })
          break
        case 'idol':
          c.box(tint, 0, 0.05, 0, 0.24, 0.1, 0.2, { ...metal, rough: 0.25 })
          c.ball(tint, 0, 0.2, 0, 0.22, 0.25, 0.18, { ...metal, rough: 0.25 })
          c.ball(tint, 0, 0.37, 0, 0.17, 0.16, 0.16, { ...metal, rough: 0.25 })
          for (const s of [-1, 1]) {
            c.ball(0x7be8ff, s * 0.04, 0.38, -0.07, 0.035, 0.035, 0.03, { glow: 2.4 })
            c.limb(tint, [s * 0.1, 0.25, 0], [s * 0.05, 0.16, -0.1], 0.028, 0.022, { ...metal, rough: 0.25 })
            c.cone(tint, s * 0.07, 0.47, 0, 0.05, 0.1, 0.05, { ...metal, rot: [0, 0, s * -0.4] })
          }
          break
        case 'orb':
          c.tube(0x6b4a34, 0, 0.05, 0, 0.26, 0.1, 0.26, { top: 0.42 })
          c.ball(tint, 0, 0.24, 0, 0.3, 0.3, 0.3, { rough: 0.08, glow: 0.35 })
          c.cone(0x3f7d4a, 0.02, 0.24, 0, 0.12, 0.17, 0.12, { glow: 0.3 })
          break
        case 'head':
          c.box(tint, 0, 0.17, 0, 0.28, 0.28, 0.26, metal)
          c.box(0x23262d, 0, 0.19, -0.125, 0.22, 0.09, 0.03)
          for (const s of [-1, 1]) {
            c.ball(0xff5d3b, s * 0.055, 0.19, -0.14, 0.05, 0.05, 0.03, { glow: 2.4 })
            c.tube(0x5c616c, s * 0.16, 0.17, 0, 0.09, 0.05, 0.09, { ...metal, rot: [0, 0, Math.PI / 2] })
          }
          c.limb(0x5c616c, [0.05, 0.3, 0], [0.09, 0.45, 0], 0.01)
          c.ball(0xff5d3b, 0.09, 0.45, 0, 0.035, 0.035, 0.035, { glow: 2 })
          break
        case 'mug':
          for (const [x, z, col] of [
            [-0.1, 0, 0xe9e2d0],
            [0.1, 0.05, 0x5fa8c9],
            [0.01, -0.12, 0xd8734a],
          ]) {
            c.tube(col, x, 0.08, z, 0.13, 0.16, 0.13, { rough: 0.3 })
            c.ring(col, x + 0.075, 0.08, z, 0.04, 0.012, { rough: 0.3 })
          }
          break
        case 'gem':
          c.gem(tint, 0, 0.16, 0, 0.28, 0.36, 0.26, { glow: 0.9 })
          c.gem(tint, 0.13, 0.09, 0.05, 0.15, 0.2, 0.14, { glow: 0.9 })
          c.gem(0x4a4454, -0.02, 0.04, 0, 0.34, 0.12, 0.3)
          break
        case 'lamp':
          c.tube(0x4a4e58, 0, 0.05, 0, 0.18, 0.1, 0.18, { ...metal, top: 0.36 })
          c.tube(tint, 0, 0.25, 0, 0.13, 0.32, 0.13, { glow: 1.5, rough: 0.1, top: 0.36 })
          c.tube(0x4a4e58, 0, 0.43, 0, 0.1, 0.06, 0.1, metal)
          break
        case 'egg':
          c.ball(tint, 0, 0.33, 0, 0.5, 0.66, 0.5, { rough: 0.45, glow: 0.12 })
          for (let i = 0; i < 11; i++)
            c.ball(
              0x5d8a3e,
              Math.cos(i * 2.4) * 0.21,
              0.16 + i * 0.035,
              Math.sin(i * 2.4) * 0.21,
              0.11,
              0.09,
              0.11,
              { rough: 0.5 },
            )
          c.ring(0x8a6b45, 0, 0.06, 0, 0.23, 0.06, { rot: [Math.PI / 2, 0, 0] })
          break
        case 'core':
          for (const y of [0.06, 0.6]) c.tube(0x545a66, 0, y, 0, 0.46, 0.12, 0.46, metal)
          c.tube(tint, 0, 0.33, 0, 0.3, 0.44, 0.3, { glow: 2.6 })
          for (let i = 0; i < 4; i++)
            c.box(0x7d8492, Math.cos(i * 1.57) * 0.2, 0.33, Math.sin(i * 1.57) * 0.2, 0.05, 0.5, 0.05, metal)
          break
        case 'chest':
          c.box(tint, 0, 0.24, 0, 0.78, 0.4, 0.54, { rough: 0.7 })
          c.box(tint, 0, 0.5, 0, 0.8, 0.18, 0.56, { rough: 0.7, bevel: 0.07 })
          for (const x of [-0.3, 0.3]) c.box(0x6d727d, x, 0.33, 0, 0.09, 0.58, 0.6, metal)
          c.box(0xe9b949, 0, 0.42, -0.29, 0.12, 0.14, 0.05, metal)
          break
        case 'bounty':
          c.box(0x3d4350, 0, 0.06, 0, 0.5, 0.12, 0.5, metal)
          c.gem(tint, 0, 0.42, 0, 0.36, 0.52, 0.36, { glow: 2.4 })
          for (let i = 0; i < 4; i++)
            c.limb(
              0xc9a13f,
              [Math.cos(i * 1.57 + 0.78) * 0.26, 0.1, Math.sin(i * 1.57 + 0.78) * 0.26],
              [Math.cos(i * 1.57 + 0.78) * 0.13, 0.7, Math.sin(i * 1.57 + 0.78) * 0.13],
              0.025,
              0.015,
              metal,
            )
          c.ring(tint, 0, 0.42, 0, 0.32, 0.018, { glow: 2, rot: [Math.PI / 2, 0, 0] })
          break
        case 'tag':
          c.box(0xc9ced8, 0, 0.05, 0, 0.14, 0.02, 0.24, metal)
          c.box(tint, 0, 0.065, 0, 0.08, 0.02, 0.12, { glow: 2.4 })
          break
        case 'medkit':
          c.box(0xf0ede6, 0, 0.12, 0, 0.36, 0.24, 0.16, { rough: 0.5 })
          c.box(tint, 0, 0.12, -0.08, 0.05, 0.14, 0.02, { glow: 1.4 })
          c.box(tint, 0, 0.12, -0.08, 0.14, 0.05, 0.02, { glow: 1.4 })
          break
        case 'stun':
          c.ball(0x3d4350, 0, 0.12, 0, 0.2, 0.2, 0.2, metal)
          c.ring(tint, 0, 0.12, 0, 0.1, 0.02, { glow: 2.6, rot: [Math.PI / 2, 0, 0] })
          c.tube(0x8d939f, 0, 0.24, 0, 0.06, 0.07, 0.06, metal)
          break
        case 'mine':
          // Shock mine: a squat plate on claws, a coil and three contact prongs.
          c.tube(0x3a3f45, 0, 0.045, 0, 0.3, 0.05, 0.3, { ...metal, rough: 0.5 })
          c.tube(0x23272c, 0, 0.08, 0, 0.22, 0.04, 0.22, { ...metal, rough: 0.5 })
          for (let i = 0; i < 3; i++)
            c.ring(0xa86a35, 0, 0.1 + i * 0.016, 0, 0.066 - i * 0.008, 0.0085, {
              metal: 0.9,
              rough: 0.35,
              rot: [Math.PI / 2, 0, 0],
            })
          c.tube(tint, 0, 0.115, 0, 0.06, 0.06, 0.06, { glow: 2.2 })
          for (let i = 0; i < 3; i++) {
            const a = i * 2.094,
              x = Math.cos(a),
              z = Math.sin(a)
            c.limb(0x5c6269, [x * 0.12, 0.05, z * 0.12], [x * 0.19, 0.008, z * 0.19], 0.014, 0.008, metal)
            c.limb(0x8d939f, [x * 0.08, 0.09, z * 0.08], [x * 0.1, 0.2, z * 0.1], 0.006, 0.004, metal)
            c.ball(tint, x * 0.1, 0.204, z * 0.1, 0.018, 0.018, 0.018, { glow: 2.6 })
            c.box(
              0xc9952c,
              Math.cos(a + 1.05) * 0.126,
              0.072,
              Math.sin(a + 1.05) * 0.126,
              0.05,
              0.006,
              0.024,
              {
                rough: 0.6,
                rot: [0, -a - 1.05 + Math.PI / 2, 0],
              },
            )
          }
          break
        case 'dome':
          c.tube(0x4a5161, 0, 0.05, 0, 0.32, 0.1, 0.32, metal)
          c.dome(tint, 0, 0.1, 0, 0.24, 0.24, 0.24, { glow: 1.6 })
          break
        default:
          c.gem(tint, 0, 0.15, 0, 0.3)
      }
    }),
    material,
  )
}
export function dropModels() {
  for (const g of new Set(cache.values())) g.dispose()
  cache.clear()
}
