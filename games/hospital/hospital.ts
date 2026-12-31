// The building: floors, walls, glass, furniture, garden and signs, merged per room.
import * as T from 'three'
import type { World } from '../common/stage'
import { Clay, Pat, clayMaterial, solid, type ClayMaterial } from './clay'
import {
  local,
  props,
  rooms,
  sites,
  sizes,
  wallHeight,
  walls,
  type Prop,
  type RoomId,
  type Wall,
} from './map'

const mix = (a: number, b: number, k: number) => new T.Color(a).lerp(new T.Color(b), k).getHex()
const white = 0xf6f3ec,
  steel = { metal: 0.75, rough: 0.32 },
  satin = { rough: 0.45 }
const floors: Partial<Record<RoomId, [number, Pat]>> = {
  theatre1: [0xbfe0d8, Pat.tile],
  theatre2: [0xc0dbe4, Pat.tile],
  xray: [0xd0d3ea, Pat.tile],
  supply: [0xe6dcc4, Pat.tile],
  staff: [0xc99f6d, Pat.wood],
  plant: [0xb9bcc0, Pat.tile],
  ward: [0xd9b382, Pat.wood],
  exam1: [0xd8e6ee, Pat.tile],
  exam2: [0xdedcee, Pat.tile],
  pharmacy: [0xd6e8da, Pat.tile],
  resus: [0xf0dcd6, Pat.tile],
  waiting: [0xd7ad7a, Pat.wood],
  kids: [0xf3d2dc, Pat.tile],
}
export type Building = {
  material: ClayMaterial
  glass: T.MeshStandardMaterial
  doors: { x: number; z: number; axis: 'x' | 'z'; width: number; leaf: T.Mesh[]; open: number }[]
  screens: { mesh: T.Mesh; site: string }[]
  second: T.Group
  locked: T.Group
  beds: T.Group
  lamps: Record<string, T.Group>
  arm: T.Group
}
export function build(w: World): Building {
  const material = clayMaterial()
  const glass = new T.MeshStandardMaterial({
    color: 0xcfeaf2,
    roughness: 0.06,
    metalness: 0.1,
    transparent: true,
    opacity: 0.22,
    depthWrite: false,
  })
  const root = w.group(w.scene)
  const panes = new Clay(),
    signs = new Signs()
  for (const id in rooms) floorOf(root, material, id as RoomId)
  // Walls go into a few long meshes, one per wall line.
  const doors: Building['doors'] = []
  for (const line of walls) {
    const c = new Clay()
    wall(c, panes, line)
    solid(root, c, material)
    for (const [at, width, kind] of line.gaps)
      if (kind === 'door') {
        const x = line.axis === 'x' ? at : line.at,
          z = line.axis === 'x' ? line.at : at
        doors.push({
          x,
          z,
          axis: line.axis,
          width,
          leaf: leaves(root, glass, material, line, width),
          open: 0,
        })
      }
  }
  const see = solid(root, panes, glass, false)
  see.renderOrder = 5
  // Furniture by room, so the camera culls what it does not face.
  const byRoom = new Map<string, Clay>()
  const second = w.group(w.scene),
    locked = w.group(w.scene),
    beds = w.group(w.scene)
  const extra = new Clay(),
    bedClay = new Clay()
  for (const p of props) {
    const late = sites.find((s) => s.up && Math.hypot(s.x - p.x, s.z - p.z) < 2)
    let c: Clay
    if (late) c = late.up === 'theatre' ? extra : bedClay
    else {
      const id =
        Object.entries(rooms).find(([, r]) => p.x > r.x0 && p.x < r.x1 && p.z > r.z0 && p.z < r.z1)?.[0] ??
        'out'
      if (!byRoom.has(id)) byRoom.set(id, new Clay())
      c = byRoom.get(id)!
    }
    furnish(c, p)
  }
  const decor = byRoom.get('waiting')!
  decorate(decor, byRoom, signs)
  for (const c of byRoom.values()) solid(root, c, material)
  solid(second, extra, material)
  solid(beds, bedClay, material)
  const tape = new Clay()
  shutter(tape)
  solid(locked, tape, material)
  outside(root, material)
  signs.build(root)
  const lamps: Record<string, T.Group> = {}
  for (const s of sites.filter((q) => q.kind === 'theatre'))
    lamps[s.id] = lamp(s.id === 'theatre2' ? second : root, material, s.x, s.z)
  const arm = w.group(w.scene, -0.4, 0, -10.2)
  xrayHead(arm, material)
  const screens: Building['screens'] = []
  for (const s of sites.filter((q) => ['ward', 'resus', 'theatre'].includes(q.kind))) {
    const at = s.kind === 'theatre' ? local(s, -1.2, -1.4) : local(s, -0.95, -0.75)
    const m = new T.Mesh(new T.PlaneGeometry(0.42, 0.28), new T.MeshBasicMaterial({ color: 0xffffff }))
    m.position.set(at.x, 1.39, at.z)
    m.rotation.y = s.yaw + (s.kind === 'theatre' ? 2.3 : 2.5) - Math.PI / 2 - 0.35
    m.translateZ(0.062)
    ;(s.up === 'theatre' ? second : s.up ? beds : root).add(m)
    screens.push({ mesh: m, site: s.id })
  }
  return { material, glass, doors, screens, second, locked, beds, lamps, arm }
}
function floorOf(root: T.Object3D, material: T.Material, id: RoomId) {
  const r = rooms[id],
    c = new Clay(),
    x = (r.x0 + r.x1) / 2,
    z = (r.z0 + r.z1) / 2,
    w = r.x1 - r.x0,
    d = r.z1 - r.z0
  const [color, pat] = floors[id] ?? [0xe4e6e2, Pat.tile]
  c.box(color, x, -0.05, z, w, 0.1, d, { pat, bevel: 0, rough: pat === Pat.wood ? 0.42 : 0.34 })
  const line = (tint: number, x0: number, z0: number, x1: number, z1: number) =>
    c.box(
      tint,
      (x0 + x1) / 2,
      0.003,
      (z0 + z1) / 2,
      Math.abs(x1 - x0) + 0.09,
      0.006,
      Math.abs(z1 - z0) + 0.09,
      { bevel: 0, rough: 0.35 },
    )
  if (id === 'corridor') {
    // Colored guide lines from the hall to each department.
    line(rooms.resus.tint, 3.4, -2.6, 16.5, -2.6)
    line(rooms.resus.tint, 16.5, -2.6, 16.5, -1)
    line(rooms.xray.tint, 2.6, -3.2, 0.5, -3.2)
    line(rooms.xray.tint, 0.5, -3.2, 0.5, -5)
    line(rooms.theatre1.tint, 2.2, -2.9, -19, -2.9)
    line(rooms.theatre1.tint, -19, -2.9, -19, -5)
    line(rooms.ward.tint, 1.8, -2.6, -17, -2.6)
    line(rooms.ward.tint, -17, -2.6, -17, -1)
    line(rooms.supply.tint, 3, -3.2, 8, -3.2)
    line(rooms.supply.tint, 8, -3.2, 8, -5)
  }
  if (id === 'hall') {
    line(rooms.resus.tint, 3.4, 6, 3.4, -1)
    line(rooms.xray.tint, 2.6, 6, 2.6, -1)
    line(rooms.theatre1.tint, 2.2, 6, 2.2, -1)
    line(rooms.ward.tint, 1.8, 6, 1.8, -1)
    line(rooms.supply.tint, 3, 6, 3, -1)
  }
  if (id === 'waiting') {
    c.box(0x6fb1b8, 0, 0.006, 12.9, 3.1, 0.012, 1.7, { bevel: 0.004, rough: 1 })
    c.box(0x86c3c7, 0, 0.01, 12.9, 2.8, 0.012, 1.4, { bevel: 0.004, rough: 1 })
    for (const k of [-7.1, 7.2]) {
      c.box(0xefe3cf, k, 0.006, 11.95, 5.4, 0.012, 1.5, { bevel: 0.004, rough: 1 })
      c.box(k < 0 ? 0xe2895f : 0x79b58d, k, 0.009, 11.95, 5, 0.012, 1.15, { bevel: 0.004, rough: 1 })
    }
  }
  if (id === 'staff') {
    c.box(0xd9785a, 13, 0.006, -9, 2.9, 0.012, 3, { rough: 1, bevel: 0.004 })
    c.box(0xf0c9a0, 13, 0.01, -9, 2.4, 0.012, 2.5, { rough: 1, bevel: 0.004 })
  }
  if (id === 'kids')
    for (let i = 0; i < 24; i++)
      c.box(
        [0xf29a7a, 0x8fd0c0, 0xf6d47c, 0xa9b4ec][(i * 7) % 4],
        13 + (i % 6) * 0.75,
        0.008,
        10.7 + Math.floor(i / 6) * 0.75,
        0.73,
        0.016,
        0.73,
        { rough: 1, bevel: 0.01 },
      )
  const f = solid(root, c, material, false)
  f.receiveShadow = true
  // Ceiling with light panels. It casts no shadow, so daylight fills the rooms.
  const top = new Clay()
  top.box(0xffffff, x, wallHeight + 0.04, z, w, 0.08, d, { bevel: 0, rough: 0.95, glow: 0.3 })
  const nx = Math.max(1, Math.round(w / 3.4)),
    nz = Math.max(1, Math.round(d / 3.4))
  for (let i = 0; i < nx; i++)
    for (let j = 0; j < nz; j++) {
      const lx = r.x0 + (w * (i + 0.5)) / nx,
        lz = r.z0 + (d * (j + 0.5)) / nz
      top.box(0xdfe5e8, lx, wallHeight - 0.012, lz, 1.34, 0.05, 0.74, { bevel: 0.01 })
      top.box(0xfff8ea, lx, wallHeight - 0.034, lz, 1.22, 0.03, 0.62, { bevel: 0.008, glow: 1.5 })
    }
  solid(root, top, material, false)
}
const tintAt = (x: number, z: number) => {
  for (const k in rooms) {
    const r = rooms[k as RoomId]
    if (x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1) return r.tint
  }
}
function wall(c: Clay, panes: Clay, line: Wall) {
  const across = line.axis === 'x'
  const cuts = [line.from, line.to]
  for (const k in rooms) {
    const r = rooms[k as RoomId]
    for (const e of across ? [r.x0, r.x1] : [r.z0, r.z1]) if (e > line.from && e < line.to) cuts.push(e)
  }
  for (const [at, width] of line.gaps) cuts.push(at - width / 2, at + width / 2)
  const list = [...new Set(cuts)].sort((a, b) => a - b)
  const slab = (
    color: number,
    a: number,
    b: number,
    y0: number,
    y1: number,
    side: number,
    thick = 0.1,
    push = 0,
    o = {},
  ) => {
    const mid = (a + b) / 2,
      off = line.at + side * (0.05 + push)
    if (across) c.box(color, mid, (y0 + y1) / 2, off, b - a, y1 - y0, thick, { bevel: 0, rough: 0.8, ...o })
    else c.box(color, off, (y0 + y1) / 2, mid, thick, y1 - y0, b - a, { bevel: 0, rough: 0.8, ...o })
  }
  for (let i = 0; i < list.length - 1; i++) {
    const a = list[i],
      b = list[i + 1],
      mid = (a + b) / 2
    if (b - a < 0.02) continue
    const gap = line.gaps.find(([at, width]) => Math.abs(mid - at) < width / 2)
    const spans: [number, number][] = !gap
      ? [[0, wallHeight]]
      : gap[2] === 'door'
        ? [[2.25, wallHeight]]
        : gap[2] === 'arch'
          ? [[2.55, wallHeight]]
          : gap[2] === 'hatch'
            ? [
                [0, 1.05],
                [2.2, wallHeight],
              ]
            : [
                [0, line.outer ? 0.85 : 1.15],
                [2.35, wallHeight],
              ]
    for (const side of [-1, 1]) {
      const px = across ? mid : line.at + side * 0.4,
        pz = across ? line.at + side * 0.4 : mid,
        tint = tintAt(px, pz)
      for (const [y0, y1] of spans) {
        if (tint === undefined) {
          slab(0xf1e4d0, a, b, y0, y1, side)
          if (y0 === 0) slab(0xc98f6a, a, b, 0, Math.min(0.45, y1), side, 0.03, 0.06)
          continue
        }
        const low = mix(tint, 0xffffff, 0.42),
          cut = 1.02
        if (y0 < cut) {
          slab(low, a, b, y0, Math.min(cut, y1), side)
          slab(mix(tint, 0x2b3a44, 0.35), a, b, 0, 0.1, side, 0.02, 0.055)
          if (y1 > cut)
            slab(mix(tint, 0xffffff, 0.05), a, b, cut - 0.05, cut + 0.03, side, 0.03, 0.055, { rough: 0.5 })
        }
        if (y1 > cut) slab(white, a, b, Math.max(cut, y0), y1, side)
      }
    }
    if (!gap) continue
    // Frame and glass
    const [at, width, kind] = gap,
      trim = kind === 'window' && line.outer ? 0xffffff : 0xdde5e8,
      base = kind === 'window' ? (line.outer ? 0.85 : 1.15) : kind === 'hatch' ? 1.05 : 0,
      top = kind === 'door' ? 2.25 : kind === 'arch' ? 2.55 : kind === 'hatch' ? 2.2 : 2.35
    const bar = (u: number, y: number, wide: number, high: number, deep = 0.26) =>
      across
        ? c.box(trim, u, y, line.at, wide, high, deep, satin)
        : c.box(trim, line.at, y, u, deep, high, wide, satin)
    bar(at - width / 2, (base + top) / 2, 0.08, top - base)
    bar(at + width / 2, (base + top) / 2, 0.08, top - base)
    bar(at, top, width + 0.08, 0.08)
    if (kind === 'window' || kind === 'hatch') {
      bar(at, base, width + 0.16, 0.07, kind === 'hatch' ? 0.6 : 0.34)
      if (kind === 'window') {
        const n = Math.max(1, Math.round(width / 1.3))
        for (let k = 1; k < n; k++)
          bar(at - width / 2 + (width * k) / n, (base + top) / 2, 0.05, top - base, 0.12)
        if (across)
          panes.box(0xffffff, at, (base + top) / 2, line.at, width, top - base, 0.02, {
            bevel: 0,
            rough: 0.05,
          })
        else
          panes.box(0xffffff, line.at, (base + top) / 2, at, 0.02, top - base, width, {
            bevel: 0,
            rough: 0.05,
          })
      }
    }
  }
}
function leaves(root: T.Object3D, glass: T.Material, material: T.Material, line: Wall, width: number) {
  return [-1, 1].map((side) => {
    const g = new Clay(),
      f = new Clay(),
      w = width / 2 - 0.03
    g.box(0xffffff, 0, 1.12, 0, w - 0.08, 2.1, 0.02, { bevel: 0 })
    for (const x of [-w / 2 + 0.03, w / 2 - 0.03]) f.box(0xdfe7ea, x, 1.12, 0, 0.06, 2.2, 0.05, satin)
    for (const y of [0.05, 1.0, 2.2]) f.box(0xdfe7ea, 0, y, 0, w, 0.07, 0.045, satin)
    f.box(0x58b7c2, 0, 1.32, 0, w - 0.1, 0.05, 0.026, { bevel: 0 })
    const m = solid(root, f, material, false)
    const pane = solid(m, g, glass, false)
    pane.renderOrder = 5
    m.userData.side = side
    m.rotation.y = line.axis === 'x' ? 0 : Math.PI / 2
    return m
  })
}
// ---- Furniture ----
function monitor(c: Clay, x: number, y: number, z: number, yaw = 0) {
  c.at(x, y, z, 0, yaw, 0, () => {
    c.box(0x2b303b, 0, 0, 0, 0.5, 0.33, 0.05, satin)
    c.box(0x4fc3d9, 0, 0.005, 0.027, 0.45, 0.27, 0.006, { glow: 0.75, bevel: 0 })
    c.box(0xffffff, -0.1, 0.05, 0.032, 0.18, 0.02, 0.002, { glow: 0.9, bevel: 0 })
    c.box(0xffffff, -0.06, 0.0, 0.032, 0.26, 0.015, 0.002, { glow: 0.7, bevel: 0 })
    c.box(0xffc861, 0.13, -0.06, 0.032, 0.09, 0.05, 0.002, { glow: 0.9, bevel: 0 })
    c.box(0x2b303b, 0, -0.2, -0.02, 0.05, 0.12, 0.03, satin)
    c.box(0x2b303b, 0, -0.26, 0, 0.22, 0.02, 0.14, satin)
  })
}
const leaf = [0x4f9a55, 0x66b161, 0x3f8450]
function pot(c: Clay, tall: boolean, seed: number) {
  c.tube(seed % 2 ? 0xf2efe6 : 0xd9835f, 0, 0.18, 0, 0.36, 0.36, 0.36, { top: 0.58, rough: 0.6 })
  c.tube(0x5a4030, 0, 0.35, 0, 0.34, 0.03, 0.34)
  const n = tall ? 9 : 12
  if (tall) c.limb(0x8a6a48, [0, 0.3, 0], [0.03, 1.15, 0.02], 0.028, 0.02)
  for (let i = 0; i < n; i++) {
    const a = i * 2.4 + seed,
      up = tall ? 1.1 + (i % 3) * 0.1 : 0.42 + (i % 4) * 0.1,
      l = tall ? 0.5 : 0.26 + (i % 3) * 0.05
    c.at(0, up, 0, 0, a, 0, () =>
      c.ball(leaf[i % 3], l * 0.5, tall ? 0.02 : 0.1, 0, l, 0.035, tall ? 0.13 : 0.12, {
        rot: [0, 0, tall ? -0.35 + (i % 3) * 0.35 : 0.75],
        rough: 0.6,
      }),
    )
  }
}
const packs = [0xe8685c, 0x4aa8d8, 0xf5b942, 0x67b77b, 0xffffff, 0x9a86d8, 0xf08a5a, 0xdfe9ee]
function goods(c: Clay, w: number, y: number, z: number, seed: number, h = 0.26) {
  let x = -w / 2 + 0.08,
    i = seed
  while (x < w / 2 - 0.12) {
    i++
    const k = 0.1 + ((i * 37) % 9) * 0.016,
      tall = h * (0.55 + ((i * 53) % 10) * 0.045),
      color = packs[(i * 5 + seed) % packs.length]
    if (i % 4 === 0) c.tube(color, x + k / 2, y + tall / 2, z, k * 0.95, tall, k * 0.95, satin)
    else {
      c.box(color, x + k / 2, y + tall / 2, z, k, tall, 0.2, { bevel: 0.008, rough: 0.7 })
      c.box(0xffffff, x + k / 2, y + tall * 0.55, z + 0.101, k * 0.7, tall * 0.35, 0.003, { bevel: 0 })
    }
    x += k + 0.025
  }
}
function furnish(c: Clay, p: Prop) {
  const [w, d] = sizes[p.kind],
    seed = Math.abs(Math.round(p.x * 7 + p.z * 13))
  c.at(p.x, 0, p.z, 0, p.yaw, 0, () => {
    switch (p.kind) {
      case 'examBed':
        c.box(0xe9eef0, 0, 0.32, 0, 0.62, 0.52, 1.7, { rough: 0.5, bevel: 0.03 })
        for (const z of [-0.5, 0, 0.5]) c.box(0xcfdadd, 0.312, 0.32, z, 0.012, 0.38, 0.46, { bevel: 0.006 })
        for (const z of [-0.5, 0, 0.5]) c.box(0x8fa2aa, 0.322, 0.44, z, 0.012, 0.02, 0.14, steel)
        c.box(0x4d9fb5, 0, 0.66, 0.08, 0.8, 0.14, 1.84, { rough: 0.5, bevel: 0.05 })
        c.box(0x4d9fb5, 0, 0.74, -0.82, 0.74, 0.12, 0.42, { rough: 0.5, bevel: 0.05, rot: [-0.32, 0, 0] })
        c.box(0xffffff, 0, 0.735, 0.1, 0.56, 0.012, 1.7, { rough: 0.95, bevel: 0.002 })
        break
      case 'table':
        c.box(0x9fb1b8, 0, 0.06, 0.1, 0.62, 0.12, 1.1, steel)
        c.tube(0xb9c7cc, 0, 0.4, 0.1, 0.34, 0.64, 0.42, steel)
        c.box(0x7d8f97, 0, 0.72, 0, 0.62, 0.06, 1.96, steel)
        c.box(0x2f6f7a, 0, 0.8, 0, 0.68, 0.11, 2.02, { rough: 0.55, bevel: 0.04 })
        c.box(0xdff1ee, 0, 0.87, -0.82, 0.42, 0.08, 0.3, { rough: 0.95, bevel: 0.035 })
        break
      case 'xrayBed':
        c.box(0xe8ecf2, 0, 0.35, 0, 0.5, 0.62, 1.3, { rough: 0.4, bevel: 0.05 })
        c.box(0x5b66b8, 0, 0.3, 0.655, 0.4, 0.3, 0.02, { bevel: 0.01 })
        c.box(0xf4f6fa, 0, 0.72, 0, 0.9, 0.1, 2.2, { rough: 0.35, bevel: 0.04 })
        c.box(0x3b4152, 0, 0.79, 0, 0.8, 0.05, 2.06, { rough: 0.7, bevel: 0.02 })
        break
      case 'gurney':
      case 'wardBed': {
        const tint = p.kind === 'gurney' ? 0xe8685c : 0x7fb86a
        for (const x of [-1, 1])
          for (const z of [-1, 1]) {
            c.tube(0x3c434d, x * 0.36, 0.06, z * 0.8, 0.11, 0.05, 0.11, { rot: [0, 0, Math.PI / 2] })
            c.tube(0xb8c4ca, x * 0.36, 0.26, z * 0.8, 0.04, 0.34, 0.04, steel)
          }
        c.box(0xd9e1e4, 0, 0.44, 0, 0.86, 0.09, 2, satin)
        c.box(0xffffff, 0, 0.6, 0.02, 0.9, 0.2, 1.94, { rough: 0.95, bevel: 0.07 })
        c.box(0xf7fbff, 0, 0.75, -0.72, 0.62, 0.13, 0.36, { rough: 0.95, bevel: 0.06 })
        c.box(mix(tint, 0xffffff, 0.2), 0, 0.72, -1.02, 0.98, 0.72, 0.06, { rough: 0.5, bevel: 0.03 })
        c.box(mix(tint, 0xffffff, 0.2), 0, 0.6, 1.02, 0.98, 0.46, 0.06, { rough: 0.5, bevel: 0.03 })
        for (const x of [-1, 1]) {
          c.limb(0xc9d3d8, [x * 0.47, 0.88, -0.6], [x * 0.47, 0.88, 0.1], 0.014, 0.014, steel)
          for (const z of [-0.58, -0.25, 0.08])
            c.limb(0xc9d3d8, [x * 0.47, 0.5, z], [x * 0.47, 0.88, z], 0.01, 0.01, steel)
        }
        c.box(0xffffff, 0.1, 0.66, 1.056, 0.24, 0.3, 0.012, { bevel: 0.006 })
        c.box(tint, 0.1, 0.8, 1.064, 0.12, 0.03, 0.012, { bevel: 0.004 })
        break
      }
      case 'night':
        c.box(0xf3ece0, 0, 0.32, 0, 0.48, 0.6, 0.42, { rough: 0.6 })
        c.box(0xc99f6d, 0, 0.64, 0, 0.52, 0.04, 0.45, { rough: 0.5 })
        for (const y of [0.22, 0.45]) c.box(0x8fa2aa, 0, y, 0.215, 0.14, 0.02, 0.015, steel)
        if (seed % 2) {
          c.tube(0xbfe6f2, 0.1, 0.72, 0, 0.09, 0.14, 0.09, { rough: 0.1 })
          c.ball(0xf0706a, 0.08, 0.86, 0.02, 0.09)
          c.ball(0xf6c04d, 0.15, 0.84, -0.02, 0.08)
          c.ball(0xf4a6c8, 0.1, 0.9, -0.03, 0.08)
        } else {
          c.tube(0xffe9c0, -0.08, 0.8, 0, 0.18, 0.14, 0.18, { top: 0.36, glow: 0.7 })
          c.tube(0xb9b2a6, -0.08, 0.69, 0, 0.05, 0.08, 0.05)
        }
        break
      case 'seat': {
        const tint = p.z < 11 ? 0x56a5b0 : 0xe99a62
        for (const x of [-0.24, 0.24])
          for (const z of [-0.2, 0.2]) c.tube(0x9aa7ad, x, 0.2, z, 0.035, 0.4, 0.035, steel)
        c.box(tint, 0, 0.44, -0.02, 0.58, 0.11, 0.54, { rough: 0.75, bevel: 0.045 })
        c.box(tint, 0, 0.76, 0.24, 0.58, 0.54, 0.09, { rough: 0.75, bevel: 0.045, rot: [0.12, 0, 0] })
        for (const x of [-0.31, 0.31])
          c.box(0xb98a58, x, 0.62, -0.02, 0.05, 0.04, 0.42, { rough: 0.5, bevel: 0.015 })
        break
      }
      case 'reception':
        c.box(0xf4efe4, 0, 0.5, 0, w, 1, d * 0.72, { rough: 0.5, bevel: 0.06 })
        for (let i = 0; i < 17; i++)
          c.box(i % 2 ? 0xc99f6d : 0xb98a58, -w / 2 + 0.22 + i * 0.297, 0.47, d * 0.37, 0.25, 0.82, 0.03, {
            rough: 0.55,
            bevel: 0.01,
          })
        c.box(0x4fb3bd, 0, 1.03, 0.04, w + 0.1, 0.07, d, { rough: 0.3, bevel: 0.03 })
        c.box(0x9ff0ec, 0, 0.08, d * 0.385, w - 0.3, 0.03, 0.02, { glow: 1.1, bevel: 0 })
        monitor(c, -1.2, 1.33, -0.1, Math.PI)
        monitor(c, 1.8, 1.33, -0.05, 0.12)
        c.box(0xffffff, 0.2, 1.08, 0.12, 0.3, 0.02, 0.22, { rot: [0, 0.2, 0], bevel: 0.004 })
        c.tube(0xe8685c, 0.75, 1.13, 0.1, 0.09, 0.12, 0.09)
        c.ball(0xf6c14f, -2.1, 1.12, 0.12, 0.13, 0.08, 0.13, steel)
        break
      case 'shelf':
      case 'rack': {
        const h = 2.05
        for (const x of [-w / 2 + 0.03, w / 2 - 0.03]) c.box(0xe9ecec, x, h / 2, 0, 0.05, h, d, satin)
        c.box(0xdfe5e6, 0, h / 2, -d / 2 + 0.015, w, h, 0.03, { rough: 0.7, bevel: 0 })
        for (let i = 0; i < 5; i++) {
          c.box(0xf7f7f4, 0, 0.1 + i * 0.46, 0, w, 0.035, d, satin)
          if (i < 4) goods(c, w - 0.1, 0.12 + i * 0.46, 0.05, seed + i * 11, 0.36)
        }
        break
      }
      case 'cabinet':
        c.box(0xf2f5f5, 0, 0.45, 0, w, 0.88, d * 0.94, { rough: 0.45, bevel: 0.02 })
        c.box(0x8fcdd2, 0, 0.92, 0, w + 0.04, 0.05, d, { rough: 0.3 })
        for (const y of [0.24, 0.5, 0.76]) {
          c.box(0xffffff, 0, y, d * 0.475, w - 0.08, 0.22, 0.012, { bevel: 0.006 })
          c.box(0x8fa2aa, 0, y + 0.05, d * 0.49, 0.2, 0.018, 0.02, steel)
        }
        goods(c, w - 0.2, 0.945, 0, seed, 0.2)
        break
      case 'counter':
        c.box(0xf2f6f2, 0, 0.45, 0, w, 0.88, d * 0.9, { rough: 0.45 })
        c.box(0x54b87a, 0, 0.92, 0, w + 0.06, 0.06, d, { rough: 0.3 })
        for (let i = 0; i < 6; i++)
          c.box(0xdcebe0, -w / 2 + 0.4 + i * 0.76, 0.46, d * 0.455, 0.7, 0.7, 0.014, { bevel: 0.01 })
        for (const x of [-1.1, 1.1]) {
          c.box(0xdfe5e6, x, 0.965, 0.05, 0.46, 0.025, 0.34, steel)
          c.box(0x2f3440, x + 0.5, 1.0, -0.05, 0.22, 0.1, 0.2, satin)
        }
        monitor(c, 0, 1.24, -0.12, 0)
        break
      case 'plant':
        pot(c, false, seed)
        break
      case 'palm':
        c.at(0, 0, 0, 0, 0, 0, () => pot(c, true, seed), 1.25)
        break
      case 'sink':
        c.box(0xf4f6f6, 0, 0.42, 0, w, 0.82, d * 0.9, { rough: 0.4 })
        c.box(0xffffff, 0, 0.86, 0, w + 0.04, 0.08, d, { rough: 0.15, bevel: 0.03 })
        c.dome(0xb9c8ce, 0, 0.905, 0.04, 0.4, -0.12, 0.3, { rough: 0.2 })
        c.wire(
          0xc6d1d6,
          [
            [0, 0.88, -0.18],
            [0, 1.12, -0.18],
            [0, 1.16, -0.08],
            [0, 1.1, -0.02],
          ],
          0.014,
          steel,
        )
        c.tube(0x7fd0d8, 0.28, 1.0, -0.12, 0.07, 0.18, 0.07, { rough: 0.3 })
        c.box(0xdaf2f4, 0, 1.62, -d / 2 + 0.02, 0.6, 0.7, 0.02, { rough: 0.05, metal: 0.6 })
        break
      case 'cart':
        for (const x of [-1, 1])
          for (const z of [-1, 1])
            c.tube(0x3c434d, x * 0.33, 0.05, z * 0.18, 0.08, 0.04, 0.08, { rot: [0, 0, Math.PI / 2] })
        c.box(0xf5f7f8, 0, 0.5, 0, 0.76, 0.8, 0.44, { rough: 0.4, bevel: 0.025 })
        for (const y of [0.26, 0.44, 0.62, 0.8]) {
          c.box(
            [0xe8685c, 0x4aa8d8, 0xf5b942, 0x67b77b][Math.round(y * 5.5) % 4],
            0,
            y,
            0.226,
            0.68,
            0.14,
            0.014,
            { bevel: 0.01, rough: 0.5 },
          )
          c.box(0xffffff, 0, y, 0.238, 0.16, 0.02, 0.014, steel)
        }
        c.box(0xdfe7ea, 0, 0.92, 0, 0.8, 0.04, 0.48, steel)
        break
      case 'sofa': {
        const tint = p.x > 15 ? 0xf08ab0 : p.z > 0 ? 0x7fb0c8 : 0x4f9c93
        c.box(tint, 0, 0.27, 0, w, 0.34, d, { rough: 0.95, bevel: 0.08 })
        for (const x of [-0.46, 0.46])
          c.box(mix(tint, 0xffffff, 0.14), x, 0.47, 0.06, 0.88, 0.17, 0.64, { rough: 0.95, bevel: 0.07 })
        c.box(tint, 0, 0.62, -0.32, w, 0.6, 0.22, { rough: 0.95, bevel: 0.09 })
        for (const x of [-1, 1])
          c.box(tint, x * (w / 2 - 0.1), 0.44, 0.02, 0.2, 0.44, d - 0.06, { rough: 0.95, bevel: 0.08 })
        c.box(0xf6c14f, 0.62, 0.66, -0.12, 0.38, 0.36, 0.14, {
          rough: 1,
          bevel: 0.07,
          rot: [-0.25, 0.1, 0.12],
        })
        break
      }
      case 'lowTable':
        c.box(0xc08f5c, 0, 0.4, 0, w, 0.05, d, { rough: 0.45 })
        for (const x of [-1, 1])
          for (const z of [-1, 1])
            c.tube(0x8a6238, x * (w / 2 - 0.08), 0.19, z * (d / 2 - 0.08), 0.05, 0.38, 0.05)
        c.box(0x4aa8d8, -0.25, 0.435, 0.05, 0.22, 0.012, 0.3, { rot: [0, 0.3, 0], bevel: 0.003 })
        c.box(0xe8685c, -0.22, 0.448, 0.04, 0.22, 0.012, 0.3, { rot: [0, -0.2, 0], bevel: 0.003 })
        c.box(0xf5b942, 0.28, 0.435, -0.06, 0.22, 0.012, 0.3, { rot: [0, 0.9, 0], bevel: 0.003 })
        c.tube(0xffffff, 0.05, 0.47, -0.12, 0.1, 0.1, 0.1)
        for (let i = 0; i < 5; i++)
          c.ball(
            leaf[i % 3],
            0.05 + Math.cos(i * 1.3) * 0.05,
            0.57,
            -0.12 + Math.sin(i * 1.3) * 0.05,
            0.1,
            0.12,
            0.05,
          )
        break
      case 'kitchen':
        c.box(0xf0e6d6, 0, 0.44, 0, w, 0.86, d * 0.92, { rough: 0.5 })
        for (let i = 0; i < 6; i++)
          c.box(0xe08a62, -w / 2 + 0.38 + i * 0.73, 0.45, d * 0.465, 0.68, 0.72, 0.014, { bevel: 0.012 })
        c.box(0x6b4a34, 0, 0.9, 0, w + 0.04, 0.05, d, { rough: 0.3 })
        c.box(0xf0e6d6, 0, 1.95, -0.14, w, 0.7, 0.34, { rough: 0.5 })
        for (let i = 0; i < 6; i++)
          c.box(0xe08a62, -w / 2 + 0.38 + i * 0.73, 1.95, 0.037, 0.68, 0.62, 0.014, { bevel: 0.012 })
        // Coffee machine and teapot
        c.box(0x2d323d, -1, 1.12, -0.04, 0.42, 0.4, 0.34, { rough: 0.3 })
        c.box(0xc7d1d6, -1, 1.2, 0.135, 0.34, 0.12, 0.02, steel)
        c.box(0xff6a4a, -0.88, 1.21, 0.15, 0.03, 0.03, 0.01, { glow: 1.6, bevel: 0 })
        c.tube(0xf7f2ea, -1, 0.99, 0.14, 0.09, 0.1, 0.09)
        c.ball(0x7fc6a4, 1.2, 1.03, 0.02, 0.26, 0.22, 0.26, { rough: 0.25 })
        c.wire(
          0x7fc6a4,
          [
            [1.31, 1.02, 0.02],
            [1.4, 1.05, 0.02],
            [1.43, 1.13, 0.02],
          ],
          0.018,
          { rough: 0.25 },
        )
        c.ring(0x7fc6a4, 1.07, 1.03, 0.02, 0.06, 0.012, { rough: 0.25 })
        for (let i = 0; i < 3; i++)
          c.tube([0xf2b63c, 0x4aa8d8, 0xe8685c][i], 0.62 + i * 0.12, 0.98, 0.06, 0.085, 0.1, 0.085, {
            rough: 0.3,
          })
        break
      case 'fridge':
        c.box(0xe6f0f2, 0, 0.95, 0, w, 1.88, d, { rough: 0.28, bevel: 0.05 })
        c.box(0xc3d2d6, 0, 1.22, d / 2 + 0.003, w - 0.04, 0.015, 0.012, { bevel: 0 })
        for (const y of [1.45, 0.95]) c.box(0x8fa2aa, -w / 2 + 0.1, y, d / 2 + 0.03, 0.025, 0.3, 0.03, steel)
        for (let i = 0; i < 4; i++)
          c.box(
            packs[i],
            0.02 + (i % 2) * 0.14,
            1.5 + Math.floor(i / 2) * 0.13,
            d / 2 + 0.008,
            0.09,
            0.09,
            0.01,
            { bevel: 0.004, rot: [0, 0, i * 0.2 - 0.3] },
          )
        break
      case 'generator':
        c.box(0xe7a53b, 0, 0.62, 0, 2.1, 0.92, 1.05, { rough: 0.5, bevel: 0.06 })
        c.box(0x343a44, 0, 0.09, 0, 2.36, 0.18, 1.2, { rough: 0.6 })
        for (let i = 0; i < 7; i++)
          c.box(0x3b3f47, -0.75 + i * 0.14, 0.62, 0.53, 0.05, 0.6, 0.02, { bevel: 0.008 })
        c.box(0x2d323d, 0.62, 0.74, 0.535, 0.62, 0.5, 0.03, satin)
        c.ring(0xffffff, 0.48, 0.8, 0.56, 0.09, 0.012, satin)
        c.ring(0xffffff, 0.76, 0.8, 0.56, 0.09, 0.012, satin)
        c.ball(0xff4a3a, 0.62, 0.58, 0.56, 0.07, 0.07, 0.05, { glow: 1.2 })
        c.tube(0x8b949c, -0.7, 1.5, -0.2, 0.18, 0.9, 0.18, steel)
        c.limb(0x8b949c, [-0.7, 1.9, -0.2], [-0.7, 3.05, -0.2], 0.09, 0.09, steel)
        break
      case 'console':
        c.box(0xe8ecf2, 0, 0.44, 0, w, 0.86, d * 0.85, { rough: 0.45 })
        c.box(0x5b66b8, 0, 0.93, 0.02, w + 0.04, 0.06, d, { rot: [0.16, 0, 0], rough: 0.4 })
        for (let i = 0; i < 9; i++)
          c.box(packs[i % 7], -0.4 + (i % 5) * 0.12, 0.99, 0.12 + Math.floor(i / 5) * 0.1, 0.06, 0.03, 0.05, {
            glow: 0.4,
          })
        monitor(c, -0.3, 1.3, -0.12, 0)
        monitor(c, 0.32, 1.3, -0.12, -0.2)
        break
      case 'booth':
        c.box(0x7f8bd0, 0, 0.55, 0, w, 1.1, d, { rough: 0.5 })
        for (const x of [-w / 2 + 0.04, 0, w / 2 - 0.04]) c.box(0xdfe7ea, x, 1.6, 0, 0.06, 1.1, d, satin)
        c.box(0xdfe7ea, 0, 2.15, 0, w, 0.07, d, satin)
        c.box(0xbfd4ea, 0, 1.6, 0, w, 1.04, 0.02, { rough: 0.05, metal: 0.4 })
        break
      case 'xrayArm':
        c.box(0xe8ecf2, 0, 1.2, 0, 0.42, 2.4, 0.4, { rough: 0.35, bevel: 0.06 })
        c.box(0x5b66b8, 0, 1.5, 0.21, 0.2, 1.4, 0.02, { bevel: 0.01 })
        break
      case 'tank':
        c.box(0xc99f6d, 0, 0.38, 0, w, 0.74, d, { rough: 0.5 })
        c.box(0x6fd6e8, 0, 1.08, 0, w - 0.06, 0.62, d - 0.08, { rough: 0.05, glow: 0.35 })
        c.box(0x2d323d, 0, 1.42, 0, w, 0.07, d, satin)
        c.box(0xf0d9a4, 0, 0.8, 0, w - 0.05, 0.08, d - 0.05, { rough: 1 })
        break
      case 'toys':
        c.box(0xd9b382, 0, 0.32, 0, 0.9, 0.05, 0.7, { rough: 0.5 })
        for (const x of [-1, 1])
          for (const z of [-1, 1]) c.tube(0xe8685c, x * 0.36, 0.15, z * 0.26, 0.06, 0.3, 0.06)
        for (let i = 0; i < 7; i++)
          c.box(packs[i], -0.25 + (i % 4) * 0.13, 0.4 + Math.floor(i / 4) * 0.11, 0.05, 0.11, 0.11, 0.11, {
            rot: [0, i, 0],
            bevel: 0.012,
          })
        c.ball(0xf5b942, 0.55, 0.13, 0.5, 0.26, 0.26, 0.26, { rough: 0.4 })
        c.ball(0xb98a5c, -0.58, 0.24, -0.3, 0.34, 0.36, 0.28, { rough: 1 })
        c.ball(0xb98a5c, -0.58, 0.5, -0.28, 0.25, 0.24, 0.23, { rough: 1 })
        for (const x of [-1, 1])
          c.ball(0xb98a5c, -0.58 + x * 0.09, 0.61, -0.28, 0.09, 0.09, 0.06, { rough: 1 })
        c.ball(0xf3dcb8, -0.58, 0.48, -0.17, 0.12, 0.09, 0.07, { rough: 1 })
        c.ball(0x1c1c22, -0.58, 0.505, -0.135, 0.03, 0.025, 0.02)
        for (const x of [-1, 1]) c.ball(0x1c1c22, -0.58 + x * 0.05, 0.545, -0.17, 0.02, 0.024, 0.02)
        break
      case 'statue': {
        // Climbing rocket
        c.tube(0xffffff, 0, 0.95, 0, 0.8, 1.3, 0.8, { rough: 0.35 })
        c.dome(0xe8685c, 0, 1.6, 0, 0.8, 1.3, 0.8, { rough: 0.35 })
        c.ring(0x4aa8d8, 0, 1.25, 0.39, 0.17, 0.035)
        c.ball(0x9fe3f2, 0, 1.25, 0.37, 0.32, 0.32, 0.08, { rough: 0.05, glow: 0.2 })
        for (let i = 0; i < 4; i++)
          c.at(0, 0, 0, 0, (i * Math.PI) / 2 + 0.78, 0, () =>
            c.box(0xe8685c, 0.5, 0.42, 0, 0.32, 0.6, 0.07, { bevel: 0.03, rot: [0, 0, -0.25] }),
          )
        c.tube(0xf5b942, 0, 0.18, 0, 0.6, 0.3, 0.6, { top: 0.34 })
        break
      }
      case 'vending': {
        const tint = p.n ? 0x4aa8d8 : 0xe8685c
        c.box(tint, 0, 0.98, 0, w, 1.94, d, { rough: 0.4, bevel: 0.05 })
        c.box(0x26303c, -0.1, 1.2, d / 2, 0.66, 1.1, 0.03, { rough: 0.1 })
        for (let i = 0; i < 4; i++)
          for (let j = 0; j < 4; j++)
            c.box(
              packs[(i * 3 + j + p.n) % 8],
              -0.34 + j * 0.16,
              0.86 + i * 0.25,
              d / 2 + 0.016,
              0.1,
              0.15,
              0.012,
              { glow: 0.5, bevel: 0.01 },
            )
        c.box(0xdfe7ea, 0.36, 1.25, d / 2 + 0.005, 0.16, 0.36, 0.02, steel)
        c.box(0x1c222c, -0.1, 0.36, d / 2, 0.6, 0.2, 0.03, { rough: 0.3 })
        break
      }
      case 'gas':
        c.box(0xdfe8ec, 0, 0.55, 0, w, 0.92, d, { rough: 0.35, bevel: 0.03 })
        for (const x of [-1, 1])
          c.tube(x < 0 ? 0x4aa8d8 : 0x67b77b, x * 0.18, 0.6, -d / 2 - 0.06, 0.17, 1.1, 0.17, { rough: 0.3 })
        c.tube(0x9fe3f2, 0.18, 1.2, 0.05, 0.14, 0.34, 0.14, { rough: 0.05 })
        monitor(c, -0.12, 1.32, 0, -Math.PI / 2 + 0.6)
        c.wire(
          0x7fb8c8,
          [
            [0.2, 0.9, 0.3],
            [0.1, 0.7, 0.55],
            [0.2, 0.86, 0.85],
          ],
          0.02,
          { rough: 0.6 },
        )
        break
      case 'tray':
        c.tube(0xb8c4ca, 0, 0.42, 0, 0.05, 0.84, 0.05, steel)
        c.box(0x9aa7ad, 0, 0.04, 0, 0.5, 0.05, 0.36, steel)
        c.box(0xd6e0e4, 0, 0.86, 0, w, 0.03, d, steel)
        c.box(0x9fdccf, 0, 0.88, 0, w - 0.06, 0.012, d - 0.06, { rough: 1, bevel: 0.002 })
        for (let i = 0; i < 6; i++)
          c.box(0xe8eef0, -0.25 + i * 0.1, 0.892, 0, 0.018, 0.012, 0.3 - (i % 3) * 0.05, steel)
        break
      case 'ecg':
        c.tube(0xb8c4ca, 0, 0.65, 0, 0.045, 1.3, 0.045, steel)
        for (let i = 0; i < 4; i++)
          c.at(0, 0, 0, 0, (i * Math.PI) / 2, 0, () =>
            c.box(0x5a646e, 0.14, 0.05, 0, 0.24, 0.035, 0.04, satin),
          )
        c.at(
          0,
          1.39,
          0,
          0,
          -Math.PI / 2 - 0.35 + (p.x < -14 && p.z < -5 ? 2.3 : p.x < -4 && p.z < -5 ? 2.3 : 2.5),
          0,
          () => c.box(0xe6edf0, 0, 0, 0, 0.5, 0.37, 0.12, { rough: 0.4, bevel: 0.03 }),
        )
        break
      case 'defib':
        for (const x of [-1, 1])
          c.tube(0x3c434d, x * 0.22, 0.05, 0, 0.09, 0.05, 0.3, { rot: [0, 0, Math.PI / 2] })
        c.box(0xe8685c, 0, 0.45, 0, 0.56, 0.72, 0.44, { rough: 0.4 })
        for (const y of [0.24, 0.44, 0.64]) c.box(0xffffff, 0, y, 0.225, 0.48, 0.15, 0.012, { bevel: 0.01 })
        c.box(0xf5c542, 0, 0.93, 0, 0.42, 0.22, 0.32, { rough: 0.4, bevel: 0.03 })
        c.box(0x233038, 0, 0.95, 0.165, 0.24, 0.12, 0.01, { glow: 0, rough: 0.1 })
        c.box(0x63f0a8, 0, 0.95, 0.172, 0.2, 0.012, 0.004, { glow: 1.4, bevel: 0 })
        break
      case 'screen':
        for (const z of [-1.08, 0, 1.08]) c.tube(0xb8c4ca, 0, 0.95, z, 0.035, 1.9, 0.035, steel)
        for (let i = 0; i < 18; i++)
          c.box(
            i % 2 ? 0xa9dcd8 : 0xbfe8e4,
            (i % 2) * 0.03 - 0.015,
            1.02,
            -1.0 + i * 0.118,
            0.03,
            1.55,
            0.12,
            { rough: 0.95, bevel: 0.01 },
          )
        break
      case 'desk':
        c.box(0xd9b382, 0, 0.74, 0, w, 0.05, d, { rough: 0.45 })
        for (const x of [-1, 1])
          c.box(0xf4f1ea, x * (w / 2 - 0.2), 0.36, 0, 0.36, 0.7, d - 0.08, { rough: 0.6 })
        monitor(c, 0.2, 1.04, -0.1, 0)
        c.box(0xffffff, -0.35, 0.775, 0.1, 0.22, 0.012, 0.3, { rot: [0, 0.2, 0], bevel: 0.003 })
        c.tube(0x4aa8d8, -0.6, 0.83, -0.18, 0.08, 0.13, 0.08)
        for (let i = 0; i < 3; i++)
          c.limb(packs[i], [-0.6, 0.86, -0.18], [-0.62 + i * 0.03, 0.98, -0.2], 0.005, 0.005)
        break
      case 'bin':
        c.tube(0xf5c542, 0, 0.27, 0, 0.36, 0.52, 0.36, { top: 0.56, rough: 0.5 })
        c.tube(0x3c434d, 0, 0.55, 0, 0.4, 0.05, 0.4)
        break
      case 'drip':
        c.tube(0xb8c4ca, 0, 0.98, 0, 0.03, 1.9, 0.03, steel)
        for (let i = 0; i < 5; i++)
          c.at(0, 0, 0, 0, (i * Math.PI * 2) / 5, 0, () =>
            c.box(0x8fa2aa, 0.12, 0.05, 0, 0.24, 0.03, 0.03, satin),
          )
        c.limb(0xb8c4ca, [-0.12, 1.92, 0], [0.12, 1.92, 0], 0.008, 0.008, steel)
        c.box(0xbfe8f4, 0.1, 1.72, 0, 0.13, 0.26, 0.04, { rough: 0.08, bevel: 0.02 })
        c.box(0x4aa8d8, 0.1, 1.72, 0.022, 0.08, 0.08, 0.004, { bevel: 0 })
        c.wire(
          0xd8eef4,
          [
            [0.1, 1.6, 0],
            [0.08, 1.2, 0.05],
            [0.02, 1, 0.03],
            [0.03, 0.8, 0.02],
          ],
          0.006,
        )
        break
      case 'lockers':
        for (let i = 0; i < 4; i++) {
          c.box([0x5fb8c4, 0xe99a62, 0x7fb86a, 0x8d8be0][i], -w / 2 + 0.3 + i * 0.6, 0.98, 0, 0.58, 1.94, d, {
            rough: 0.45,
          })
          c.box(0xffffff, -w / 2 + 0.3 + i * 0.6, 1.62, d / 2 + 0.004, 0.24, 0.1, 0.01, { bevel: 0.004 })
          c.box(0x8fa2aa, -w / 2 + 0.5 + i * 0.6, 1, d / 2 + 0.02, 0.025, 0.16, 0.03, steel)
        }
        break
      case 'dining':
        c.box(0xd9b382, 0, 0.74, 0, w, 0.05, d, { rough: 0.45, bevel: 0.02 })
        for (const x of [-1, 1])
          for (const z of [-1, 1]) c.tube(0x8a6238, x * 0.78, 0.36, z * 0.4, 0.06, 0.72, 0.06)
        for (const [x, tint] of [
          [-0.5, 0xe8685c],
          [0.3, 0x4aa8d8],
        ] as const) {
          c.tube(tint, x, 0.82, 0.15, 0.09, 0.11, 0.09)
          c.tube(0xffffff, x + 0.2, 0.775, -0.1, 0.24, 0.02, 0.24, { rough: 0.2 })
        }
        c.ring(0xe8a45c, 0.5, 0.8, -0.1, 0.055, 0.03, { rot: [Math.PI / 2, 0, 0] })
        c.ring(0xf4a6c8, 0.5, 0.815, -0.1, 0.055, 0.026, { rot: [Math.PI / 2, 0, 0] })
        break
      case 'panel':
        c.box(0x8d979f, 0, 1.2, 0, w, 1.8, d, { rough: 0.5, metal: 0.4 })
        for (let i = 0; i < 8; i++)
          c.ball(
            i % 3 ? 0x63f0a8 : 0xffb84a,
            -0.35 + (i % 4) * 0.23,
            1.7 - Math.floor(i / 4) * 0.2,
            d / 2,
            0.06,
            0.06,
            0.04,
            { glow: 1.2 },
          )
        c.box(0xf5c542, 0, 0.9, d / 2 + 0.01, 0.6, 0.36, 0.02, { bevel: 0.01 })
    }
  })
}
function shutter(c: Clay) {
  // Second theatre while it is closed: a construction corner.
  for (let i = 0; i < 4; i++)
    c.box(i % 2 ? 0xf5b942 : 0x2d323d, -10.4 + i * 0.93, 0.95, -5.35, 0.9, 0.12, 0.05, { rot: [0, 0, 0.0] })
  for (const x of [-10.7, -7.4]) c.box(0xf5b942, x, 0.5, -5.4, 0.08, 1, 0.4)
  for (let i = 0; i < 5; i++)
    c.box(0xb98a58, -12.5 + i * 0.2, 0.2 + i * 0.22, -11, 1.2, 0.2, 0.9, { rot: [0, i * 0.13, 0] })
  c.tube(0x8fa2aa, -6, 0.3, -10, 0.4, 0.6, 0.4, { top: 0.6 })
  c.box(0xdfe5e6, -8, 0.6, -12.5, 1.6, 1.2, 0.8, { rough: 1, bevel: 0.05 })
  for (const z of [-0.6, 0.6])
    for (const x of [-0.5, 0.5])
      c.limb(0xe99a62, [-9 + x, 0, -9 + z], [-9 + x * 0.4, 1.9, -9 + z * 0.2], 0.03, 0.03)
}
function lamp(root: T.Object3D, material: T.Material, x: number, z: number) {
  const g = new T.Group()
  g.position.set(x - 0.3, 0, z)
  const c = new Clay()
  c.tube(0xe9eef0, 0, 3.02, 0, 0.36, 0.1, 0.36, satin)
  c.limb(0xe9eef0, [0, 3, 0], [0, 2.72, 0], 0.03, 0.03, satin)
  for (const [a, y, l] of [
    [0.5, 2.6, 0.62],
    [2.9, 2.68, 0.66],
  ] as const) {
    const ex = Math.cos(a) * l,
      ez = Math.sin(a) * l
    c.limb(0xe9eef0, [0, 2.72, 0], [ex, y + 0.06, ez], 0.025, 0.02, satin)
    c.at(ex, y, ez, Math.sin(a) * 0.22, 0, -Math.cos(a) * 0.22, () => {
      c.tube(0xf4f8f8, 0, 0, 0, 0.56, 0.09, 0.56, { top: 0.36, ...satin })
      for (let i = 0; i < 7; i++)
        c.ball(
          0xf4fbff,
          i ? Math.cos(i * 1.047) * 0.16 : 0,
          -0.04,
          i ? Math.sin(i * 1.047) * 0.16 : 0,
          0.11,
          0.05,
          0.11,
          { glow: 2.4 },
        )
    })
  }
  solid(g, c, material, false)
  root.add(g)
  return g
}
function xrayHead(g: T.Object3D, material: T.Material) {
  const c = new Clay()
  c.limb(0xdfe5ee, [0, 1.95, -1.85], [0, 1.95, -0.1], 0.07, 0.06, satin)
  c.tube(0x5b66b8, 0, 1.9, 0, 0.3, 0.34, 0.3, { rough: 0.35 })
  c.box(0xe8ecf2, 0, 1.68, 0, 0.36, 0.16, 0.36, { rough: 0.3, bevel: 0.03 })
  c.box(0xfff3b0, 0, 1.595, 0, 0.2, 0.015, 0.2, { glow: 1.6, bevel: 0 })
  solid(g, c, material)
}
function decorate(waiting: Clay, all: Map<string, Clay>, signs: Signs) {
  // Clock above the desk
  waiting.tube(0xffffff, 0.2, 2.45, 6.13, 0.5, 0.05, 0.5, { rot: [Math.PI / 2, 0, 0], rough: 0.4 })
  waiting.ring(0x2f6f7a, 0.2, 2.45, 6.16, 0.25, 0.022)
  waiting.limb(0x22303a, [0.2, 2.45, 6.17], [0.2, 2.6, 6.17], 0.009, 0.007)
  waiting.limb(0xe8685c, [0.2, 2.45, 6.175], [0.31, 2.4, 6.175], 0.007, 0.005)
  signs.add('St. Wobble Hospital', -4.5, 2.35, 6.12, 0, 4.4, 0.56, '#ffffff', '#2f7f8a')
  signs.add('Reception', -4.4, 1.72, 6.12, 0, 1.6, 0.3, '#2f6f7a', '')
  const over: [RoomId, number, number, number][] = [
    ['theatre1', -19, -4.88, 0],
    ['theatre2', -9, -4.88, 0],
    ['xray', 0.5, -4.88, 0],
    ['supply', 8, -4.88, 0],
    ['staff', 14.5, -4.88, 0],
    ['plant', 20, -4.88, 0],
    ['ward', -17, -1.12, Math.PI],
    ['exam1', -8, -1.12, Math.PI],
    ['exam2', -2, -1.12, Math.PI],
    ['resus', 16.5, -1.12, Math.PI],
    ['ward', -10.88, 10, Math.PI / 2],
    ['resus', 10.88, 7.5, -Math.PI / 2],
    ['kids', 10.88, 11.6, -Math.PI / 2],
    ['pharmacy', 4.88, 1, -Math.PI / 2],
    ['pharmacy', 8, 6.12, 0],
  ]
  for (const [id, x, z, yaw] of over) {
    const arch = id === 'kids'
    signs.add(
      rooms[id].name,
      x,
      arch ? 2.8 : 2.62,
      z,
      yaw,
      Math.max(1.3, rooms[id].name.length * 0.19),
      0.36,
      '#ffffff',
      '#' + mix(rooms[id].tint, 0x1f2c36, 0.38).toString(16).padStart(6, '0'),
    )
  }
  const posters: [string, string, number, number, number, number, number][] = [
    ['Wash your hands', '#4aa8d8', -10.88, 1.75, 7.9, Math.PI / 2, 0],
    ['Wear a helmet', '#e8685c', -1.2, 1.75, 6.12, 0, 1],
    ['Eat a carrot', '#f0953f', 10.88, 1.75, 9.4, -Math.PI / 2, 2],
    ['Do not swallow ducks', '#5a63c8', -4.88, 1.75, 2.4, Math.PI / 2, 3],
    ['Smile, it is free', '#54b87a', -10.88, 1.75, 2.6, Math.PI / 2, 4],
    ['Bones are important', '#6f7fd0', 4.88, 1.75, -8, -Math.PI / 2, 5],
    ['Coffee is not a vitamin', '#b9683c', 11.12, 1.8, -11.6, Math.PI / 2, 0],
    ['Sleep is medicine', '#5b8f50', -11.12, 1.75, 7, -Math.PI / 2, 4],
  ]
  for (const [text, color, x, y, z, yaw, art] of posters) signs.poster(text, color, x, y, z, yaw, art)
  // Mask dispenser and hand gel in the hall
  const hall = all.get('hall') ?? new Clay()
  hall.box(0xffffff, 1.16, 1.3, 3, 0.12, 0.42, 0.5, { rough: 0.35, bevel: 0.03 })
  hall.box(0x7fd0e8, 1.23, 1.22, 3, 0.03, 0.14, 0.36, { rough: 0.9 })
  hall.box(0xe8685c, 1.225, 1.42, 3, 0.012, 0.09, 0.09, { bevel: 0.004 })
  hall.box(0xffffff, 1.16, 1.2, 1.4, 0.1, 0.3, 0.16, { rough: 0.35 })
  hall.box(0xc99f6d, 4.75, 0.45, 4.2, 0.4, 0.06, 1.5, { rough: 0.5 })
  for (const z of [3.6, 4.8]) hall.box(0x8a6238, 4.75, 0.22, z, 0.34, 0.42, 0.06)
  all.set('hall', hall)
  signs.add('Masks', 1.13, 1.72, 3, Math.PI / 2, 0.6, 0.2, '#ffffff', '#2f9cb8')
}
function outside(root: T.Object3D, material: T.Material) {
  const c = new Clay()
  const flat = (color: number, x0: number, z0: number, x1: number, z1: number, y = -0.08, o = {}) =>
    c.box(color, (x0 + x1) / 2, y - 0.1, (z0 + z1) / 2, x1 - x0, 0.2, z1 - z0, {
      bevel: 0,
      rough: 0.95,
      ...o,
    })
  flat(0x8cc66f, -90, -80, 90, 90, -0.12)
  flat(0xd9d2c4, -4, 14, 4, 27, -0.01, { pat: Pat.tile })
  flat(0xd9d2c4, -60, 27, 60, 30, -0.02, { pat: Pat.tile })
  flat(0x6d737c, -90, 30, 90, 38, -0.06)
  flat(0x6d737c, 22.1, 1.6, 34, 8.4, -0.03)
  flat(0x6d737c, 29, -80, 36, 30, -0.05)
  for (let i = 0; i < 24; i++) c.box(0xf2f2ea, -58 + i * 5, -0.055, 34, 2, 0.012, 0.16, { bevel: 0 })
  for (let i = 0; i < 18; i++) c.box(0xf2f2ea, 32.5, -0.045, -60 + i * 5, 0.16, 0.012, 2, { bevel: 0 })
  for (const z of [2, 8]) c.box(0xf5d34a, 26, -0.025, z, 7, 0.012, 0.12, { bevel: 0 })
  // Canopies
  c.box(0x4fb3bd, 0, 2.95, 15.6, 5, 0.18, 3, { rough: 0.5 })
  for (const x of [-2.2, 2.2]) c.tube(0xe9eef0, x, 1.43, 16.8, 0.14, 2.86, 0.14, satin)
  c.box(0xe8685c, 24, 3.15, 5, 3.8, 0.18, 6, { rough: 0.5 })
  for (const z of [2.3, 7.7]) c.tube(0xe9eef0, 25.6, 1.55, z, 0.14, 3.1, 0.14, satin)
  // Hedges, flowers, trees
  for (const s of [-1, 1]) {
    c.box(0x5a9a50, s * 13.5, 0.3, 26.2, 18, 0.75, 0.8, { rough: 1, bevel: 0.2 })
    for (let i = 0; i < 9; i++)
      c.nub(
        [0xf08ab0, 0xf6c14f, 0xffffff][i % 3],
        s * (4.7 + (i % 2) * 0.3),
        0.18,
        15.2 + i * 1.25,
        0.3,
        0.3,
        0.3,
        { rough: 1 },
      )
    c.box(0x5a9a50, s * 4.85, 0.06, 20.4, 0.9, 0.3, 11.6, { rough: 1, bevel: 0.1 })
  }
  const tree = (x: number, z: number, k: number) => {
    c.limb(0x7a5638, [x, -0.2, z], [x, 1.7 * k, z], 0.17 * k, 0.12 * k)
    for (let i = 0; i < 6; i++)
      c.nub(
        [0x5fa653, 0x6fb75f, 0x529648][i % 3],
        x + Math.cos(i * 2.2) * 0.75 * k * (i ? 1 : 0),
        (2.4 + (i % 3) * 0.45) * k,
        z + Math.sin(i * 2.2) * 0.75 * k * (i ? 1 : 0),
        1.9 * k,
        1.7 * k,
        1.9 * k,
        { rough: 1 },
      )
  }
  const spots: [number, number, number][] = [
    [-9, 20, 1.2],
    [-15, 22, 1.4],
    [-21, 18, 1.1],
    [9, 21, 1.3],
    [16, 19, 1.2],
    [21, 22.5, 1.3],
    [-31, 4, 1.5],
    [-29, -6, 1.3],
    [-32, 12, 1.2],
    [-20, -20, 1.4],
    [-8, -19, 1.2],
    [4, -21, 1.5],
    [15, -19, 1.3],
    [40, -12, 1.4],
    [41, 4, 1.3],
    [39, 15, 1.5],
    [-38, 20, 1.6],
    [28, 24, 1.1],
  ]
  for (const [x, z, k] of spots) tree(x, z, k)
  // Town
  for (let i = 0; i < 26; i++) {
    const front = i < 14,
      x = front ? -62 + i * 9.4 : i % 2 ? 48 + (i % 3) * 3 : -52 - (i % 3) * 3,
      z = front ? 48 + (i % 3) * 3 : -50 + (i - 14) * 7,
      h = 6 + ((i * 47) % 9),
      wd = 7.6
    c.box([0xf0c9a0, 0xe8a88a, 0xbcd3dc, 0xf2e2c0, 0xcfd8b8][i % 5], x, h / 2 - 0.2, z, wd, h, 7, {
      rough: 0.95,
      bevel: 0.1,
    })
    c.box(0x8a6a5c, x, h - 0.1, z, wd + 0.4, 0.4, 7.4)
    for (let a = 0; a < 3; a++)
      for (let b = 0; b < Math.floor(h / 2.4); b++)
        c.box(
          0xbfe0ee,
          x + (front ? -2.2 + a * 2.2 : Math.sign(-x) * 3.82),
          1.4 + b * 2.3,
          z + (front ? -3.52 : -2.2 + a * 2.2),
          front ? 1.1 : 0.06,
          1.3,
          front ? 0.06 : 1.1,
          { rough: 0.1, bevel: 0 },
        )
  }
  // Parked cars
  for (const [x, z, tint, yaw] of [
    [-12, 32, 0x4aa8d8, 0],
    [-20, 32, 0xf5b942, 0],
    [12, 32, 0xffffff, 0],
    [30.4, -14, 0x67b77b, Math.PI / 2],
  ] as const)
    c.at(x, 0, z, 0, yaw, 0, () => {
      c.box(tint, 0, 0.52, 0, 3.9, 0.56, 1.7, { rough: 0.3, bevel: 0.18 })
      c.box(mix(tint, 0xffffff, 0.15), -0.15, 0.98, 0, 2.1, 0.56, 1.5, { rough: 0.3, bevel: 0.2 })
      c.box(0x2a3a48, -0.15, 1.0, 0, 2.0, 0.36, 1.53, { rough: 0.05, bevel: 0.06 })
      for (const a of [-1.2, 1.2])
        for (const b of [-0.8, 0.8])
          c.tube(0x23262d, a, 0.3, b, 0.62, 0.22, 0.62, { rot: [Math.PI / 2, 0, 0] })
    })
  solid(root, c, material)
}
export function ambulanceModel() {
  const c = new Clay()
  c.box(0xffffff, 0.5, 1.45, 0, 3.7, 2, 2.1, { rough: 0.35, bevel: 0.12 })
  c.box(0xffffff, -1.95, 1.0, 0, 1.4, 1.15, 2, { rough: 0.35, bevel: 0.18 })
  c.box(0xffffff, -1.55, 1.72, 0, 1, 0.72, 1.9, { rough: 0.35, bevel: 0.2 })
  c.box(0x27384a, -1.98, 1.76, 0, 0.3, 0.58, 1.7, { rough: 0.05, rot: [0, 0, 0.35], bevel: 0.05 })
  for (const s of [-1, 1]) {
    c.box(0x27384a, -1.5, 1.72, s * 0.955, 0.66, 0.5, 0.02, { rough: 0.05, bevel: 0.04 })
    c.box(0xe8685c, 0.1, 1.16, s * 1.055, 4.4, 0.28, 0.02, { bevel: 0 })
    c.box(0xe8685c, 0.6, 1.85, s * 1.055, 0.62, 0.2, 0.025, { bevel: 0 })
    c.box(0xe8685c, 0.6, 1.85, s * 1.055, 0.2, 0.62, 0.026, { bevel: 0 })
    c.ball(0xfff6cf, -2.63, 0.92, s * 0.72, 0.1, 0.24, 0.3, { glow: 1 })
  }
  c.box(0x3c434d, 0, 0.42, 0, 4.9, 0.2, 2, { rough: 0.6 })
  for (const x of [-1.65, 1.45])
    for (const s of [-1, 1]) {
      c.tube(0x23262d, x, 0.42, s * 0.92, 0.82, 0.28, 0.82, { rot: [Math.PI / 2, 0, 0] })
      c.tube(0xd6dde0, x, 0.42, s * 1.065, 0.42, 0.02, 0.42, { rot: [Math.PI / 2, 0, 0], ...steel })
    }
  for (const s of [-1, 1]) c.box(0xdbe6ec, 2.362, 1.42, s * 0.5, 0.03, 1.6, 0.92, { rough: 0.3 })
  return c
}
export function stretcherModel() {
  const c = new Clay()
  for (const x of [-1, 1]) {
    for (const z of [-1, 1])
      c.tube(0x3c434d, x * 0.27, 0.07, z * 0.7, 0.14, 0.05, 0.14, { rot: [0, 0, Math.PI / 2] })
    c.limb(0xc9d3d8, [x * 0.27, 0.12, -0.7], [x * 0.27, 0.62, 0.55], 0.017, 0.017, steel)
    c.limb(0xc9d3d8, [x * 0.27, 0.12, 0.7], [x * 0.27, 0.62, -0.55], 0.017, 0.017, steel)
    c.limb(0xe8685c, [x * 0.33, 0.86, -0.35], [x * 0.33, 0.86, 0.35], 0.016, 0.016)
  }
  c.box(0xc9d3d8, 0, 0.64, 0, 0.62, 0.05, 1.92, steel)
  c.box(0xf5b942, 0, 0.71, 0.02, 0.6, 0.11, 1.88, { rough: 0.8, bevel: 0.045 })
  c.box(0xffffff, 0, 0.79, -0.74, 0.46, 0.09, 0.3, { rough: 1, bevel: 0.04 })
  c.wire(
    0xc9d3d8,
    [
      [-0.24, 0.68, -0.98],
      [-0.22, 0.9, -1.14],
      [0.22, 0.9, -1.14],
      [0.24, 0.68, -0.98],
    ],
    0.016,
    steel,
  )
  return c
}
export function wheelchairModel() {
  const c = new Clay()
  for (const x of [-1, 1]) {
    c.ring(0x2a2f38, x * 0.31, 0.31, -0.1, 0.29, 0.024, { rot: [0, Math.PI / 2, 0] })
    c.ring(0xc9d3d8, x * 0.345, 0.31, -0.1, 0.25, 0.01, { rot: [0, Math.PI / 2, 0], ...steel })
    for (let i = 0; i < 4; i++)
      c.at(x * 0.31, 0.31, -0.1, (i * Math.PI) / 4, 0, 0, () =>
        c.limb(0xc9d3d8, [0, -0.28, 0], [0, 0.28, 0], 0.005, 0.005, steel),
      )
    c.tube(0x2a2f38, x * 0.24, 0.09, 0.42, 0.17, 0.04, 0.17, { rot: [0, 0, Math.PI / 2] })
    c.limb(0xc9d3d8, [x * 0.25, 0.92, -0.27], [x * 0.25, 0.42, -0.2], 0.014, 0.014, steel)
    c.limb(0xc9d3d8, [x * 0.25, 0.42, -0.2], [x * 0.25, 0.42, 0.3], 0.014, 0.014, steel)
    c.limb(0xc9d3d8, [x * 0.25, 0.42, 0.3], [x * 0.2, 0.12, 0.45], 0.014, 0.014, steel)
    c.limb(0x2a2f38, [x * 0.25, 0.9, -0.27], [x * 0.25, 0.92, -0.42], 0.02, 0.02)
    c.box(0x3f6f8a, x * 0.27, 0.66, 0.04, 0.06, 0.04, 0.34, { bevel: 0.015 })
    c.box(0xc9d3d8, x * 0.12, 0.12, 0.5, 0.16, 0.02, 0.15, steel)
  }
  c.box(0x3f8fa8, 0, 0.44, 0.04, 0.46, 0.05, 0.46, { rough: 0.9, bevel: 0.02 })
  c.box(0x3f8fa8, 0, 0.68, -0.24, 0.46, 0.42, 0.035, { rough: 0.9, bevel: 0.015, rot: [0.1, 0, 0] })
  return c
}
// All lettering shares one canvas.
class Signs {
  private list: {
    draw: (g: CanvasRenderingContext2D) => void
    w: number
    h: number
    place: T.Matrix4
    size: [number, number]
  }[] = []
  private put(
    x: number,
    y: number,
    z: number,
    yaw: number,
    size: [number, number],
    h: number,
    draw: (g: CanvasRenderingContext2D, w: number, h: number) => void,
  ) {
    const w = Math.round((h * size[0]) / size[1])
    const place = new T.Matrix4().compose(
      new T.Vector3(x, y, z),
      new T.Quaternion().setFromEuler(new T.Euler(0, yaw, 0)),
      new T.Vector3(1, 1, 1),
    )
    this.list.push({ draw: (g) => draw(g, w, h), w, h, place, size })
  }
  add(
    text: string,
    x: number,
    y: number,
    z: number,
    yaw: number,
    w: number,
    h: number,
    ink: string,
    fill: string,
  ) {
    this.put(x, y, z, yaw, [w, h], 72, (g, cw, ch) => {
      if (fill) {
        g.fillStyle = fill
        g.beginPath()
        g.roundRect(1, 1, cw - 2, ch - 2, 18)
        g.fill()
      }
      g.fillStyle = ink
      g.textAlign = 'center'
      g.textBaseline = 'middle'
      let size = 46
      do g.font = `700 ${size--}px "Outfit Variable", sans-serif`
      while (g.measureText(text).width > cw - 34 && size > 12)
      g.fillText(text, cw / 2, ch / 2 + 3)
    })
  }
  poster(text: string, color: string, x: number, y: number, z: number, yaw: number, art: number) {
    this.put(x, y, z, yaw, [0.75, 1.05], 260, (g, w, h) => {
      g.fillStyle = '#fffdf7'
      g.fillRect(0, 0, w, h)
      g.fillStyle = color
      g.fillRect(9, 9, w - 18, h - 82)
      g.save()
      g.translate(w / 2, 92)
      g.fillStyle = '#fff'
      g.strokeStyle = '#fff'
      g.lineWidth = 11
      g.lineCap = 'round'
      g.beginPath()
      if (art === 0) {
        g.moveTo(0, -48)
        g.bezierCurveTo(44, 8, 36, 44, 0, 44)
        g.bezierCurveTo(-36, 44, -44, 8, 0, -48)
        g.fill()
      } else if (art === 1) {
        g.arc(0, 14, 46, Math.PI, 0)
        g.fill()
        g.fillRect(-60, 14, 120, 13)
      } else if (art === 2) {
        g.moveTo(-26, -20)
        g.lineTo(26, -20)
        g.lineTo(0, 58)
        g.fill()
        for (const a of [-18, 0, 18]) g.fillRect(a - 5, -56, 10, 34)
      } else if (art === 3) {
        g.arc(-4, 16, 34, 0, 7)
        g.arc(24, -20, 22, 0, 7)
        g.fill()
        g.fillStyle = '#ffc23c'
        g.fillRect(42, -22, 24, 11)
      } else if (art === 4) {
        g.arc(0, 0, 46, 0, 7)
        g.fill()
        g.strokeStyle = color
        g.beginPath()
        g.arc(0, 2, 25, 0.35, 2.8)
        g.stroke()
        g.fillStyle = color
        for (const a of [-16, 16]) g.fillRect(a - 5, -22, 10, 14)
      } else {
        g.rotate(-0.7)
        g.fillRect(-42, -9, 84, 18)
        for (const [a, b] of [
          [-46, -11],
          [-46, 11],
          [46, -11],
          [46, 11],
        ]) {
          g.beginPath()
          g.arc(a, b, 16, 0, 7)
          g.fill()
        }
      }
      g.restore()
      g.fillStyle = '#28343e'
      g.textAlign = 'center'
      const words = text.split(' ')
      let line = '',
        row = 0
      g.font = '700 23px "Outfit Variable", sans-serif'
      for (const word of [...words, '']) {
        const next = line ? line + ' ' + word : word
        if (!word || g.measureText(next).width > w - 20) {
          g.fillText(line, w / 2, h - 44 + row * 27)
          row++
          line = word
        } else line = next
      }
    })
  }
  build(root: T.Object3D) {
    const W = 1024
    let x = 0,
      y = 0,
      tall = 0
    const spots = this.list.map((s) => {
      if (x + s.w > W) {
        x = 0
        y += tall + 4
        tall = 0
      }
      const at = [x, y]
      x += s.w + 4
      tall = Math.max(tall, s.h)
      return at
    })
    const H = 2 ** Math.ceil(Math.log2(y + tall)),
      canvas = document.createElement('canvas')
    canvas.width = W
    canvas.height = H
    const g = canvas.getContext('2d')!,
      pos: number[] = [],
      uv: number[] = [],
      index: number[] = [],
      v = new T.Vector3()
    const paint = () => {
      g.clearRect(0, 0, W, H)
      this.list.forEach((s, i) => {
        g.save()
        g.translate(spots[i][0], spots[i][1])
        g.beginPath()
        g.rect(0, 0, s.w, s.h)
        g.clip()
        s.draw(g)
        g.restore()
      })
    }
    paint()
    this.list.forEach((s, i) => {
      const [sx, sy] = spots[i],
        n = pos.length / 3
      for (const [a, b] of [
        [-0.5, -0.5],
        [0.5, -0.5],
        [0.5, 0.5],
        [-0.5, 0.5],
      ]) {
        v.set(a * s.size[0], b * s.size[1], 0).applyMatrix4(s.place)
        pos.push(v.x, v.y, v.z)
        uv.push((sx + (a + 0.5) * s.w) / W, 1 - (sy + (0.5 - b) * s.h) / H)
      }
      index.push(n, n + 1, n + 2, n, n + 2, n + 3)
    })
    const geometry = new T.BufferGeometry()
    geometry.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
    geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
    geometry.setIndex(index)
    geometry.computeVertexNormals()
    const map = new T.CanvasTexture(canvas)
    map.colorSpace = T.SRGBColorSpace
    map.anisotropy = 8
    const m = new T.Mesh(
      geometry,
      new T.MeshStandardMaterial({ map, transparent: true, roughness: 0.7, alphaTest: 0.02 }),
    )
    m.receiveShadow = true
    root.add(m)
    // The webfont may arrive after the first paint.
    void document.fonts?.load('700 40px "Outfit Variable"').then(() => {
      paint()
      map.needsUpdate = true
    })
  }
}
