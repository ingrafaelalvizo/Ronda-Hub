// The workshop and the street in front of it. Static pieces go through the kit batcher, moving ones are returned.
import * as T from 'three'
import type { World } from '../common/stage'
import { rng } from '../common/net'
import { clay, clayMaterial, solid } from './clay'
import { compressor, furniture, liftMax, machines, pallet, rail, railZ, room, stand } from './data'
import type { State } from './rules'

export const railY = 3.35
export const roadEnd = 104
export const lightZ = 58
type SignLook = {
  bg?: string
  fg?: string
  font?: string
  w?: number
  h?: number
  glow?: number
  border?: string
  draw?: (g: CanvasRenderingContext2D, w: number, h: number) => void
}
export function sign(text: string, width: number, height: number, o: SignLook = {}) {
  const canvas = document.createElement('canvas'),
    k = 220
  canvas.width = Math.round(width * k)
  canvas.height = Math.round(height * k)
  const g = canvas.getContext('2d')!,
    { width: cw, height: ch } = canvas
  if (o.bg) {
    g.fillStyle = o.bg
    g.fillRect(0, 0, cw, ch)
  }
  if (o.border) {
    g.strokeStyle = o.border
    g.lineWidth = ch * 0.04
    g.strokeRect(ch * 0.05, ch * 0.05, cw - ch * 0.1, ch * 0.9)
  }
  g.fillStyle = o.fg ?? '#fff'
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  const lines = text.split('\n')
  lines.forEach((l, i) => {
    let size = (ch / lines.length) * 0.72
    const font = o.font ?? "800 $px 'Barlow Condensed', sans-serif"
    g.font = font.replace('$', String(size))
    const wide = g.measureText(l).width
    if (wide > cw * 0.88) g.font = font.replace('$', String((size *= (cw * 0.88) / wide)))
    g.fillText(l, cw / 2, (ch / lines.length) * (i + 0.53))
  })
  o.draw?.(g, cw, ch)
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 8
  const m = new T.MeshStandardMaterial({ map, roughness: 0.6, transparent: !o.bg })
  if (o.glow)
    Object.assign(m, { emissive: new T.Color(0xffffff), emissiveMap: map, emissiveIntensity: o.glow })
  const mesh = new T.Mesh(new T.PlaneGeometry(width, height), m)
  mesh.receiveShadow = true
  return mesh
}
function put(
  w: World,
  m: T.Object3D,
  x: number,
  y: number,
  z: number,
  yaw = 0,
  parent: T.Object3D = w.scene,
) {
  m.position.set(x, y, z)
  m.rotation.y = yaw
  parent.add(m)
  return m
}
function floorTexture() {
  const c = document.createElement('canvas'),
    s = 1024
  c.width = c.height = s
  const g = c.getContext('2d')!,
    r = rng(9),
    px = (m: number) => (m / 12.4) * s
  g.fillStyle = '#8d9192'
  g.fillRect(0, 0, s, s)
  for (let i = 0; i < 2600; i++) {
    const v = 120 + r() * 46
    g.fillStyle = `rgba(${v},${v + 2},${v + 3},.16)`
    const q = 4 + r() * 44
    g.beginPath()
    g.ellipse(r() * s, r() * s, q, q * (0.4 + r() * 0.6), r() * 3, 0, 7)
    g.fill()
  }
  // Slab joints
  g.strokeStyle = '#5d6163'
  g.lineWidth = 2.4
  for (let i = 1; i < 5; i++) {
    g.beginPath()
    g.moveTo((i * s) / 5, 0)
    g.lineTo((i * s) / 5, s)
    g.moveTo(0, (i * s) / 5)
    g.lineTo(s, (i * s) / 5)
    g.stroke()
  }
  // Work bay in worn yellow paint. Canvas y runs with world z from -5.9.
  const X = (x: number) => px(x + 6.2),
    Z = (z: number) => px(z + 5.9)
  g.strokeStyle = '#e2b232'
  g.lineWidth = px(0.1)
  g.strokeRect(X(-2.05), Z(-2.75), px(4.1), px(5.6))
  g.save()
  g.beginPath()
  g.rect(X(-2.05), Z(3.0), px(4.1), px(0.3))
  g.clip()
  for (let i = -4; i < 30; i++) {
    g.fillStyle = i % 2 ? '#24272b' : '#e2b232'
    g.beginPath()
    const x = X(-2.05) + i * px(0.22)
    g.moveTo(x, Z(3.3))
    g.lineTo(x + px(0.22), Z(3.3))
    g.lineTo(x + px(0.44), Z(3))
    g.lineTo(x + px(0.22), Z(3))
    g.fill()
  }
  g.restore()
  // Old stains and scuffs
  for (let i = 0; i < 26; i++) {
    const x = X(-1.6 + r() * 3.4),
      y = Z(-2 + r() * 5.6),
      q = 8 + r() * 34,
      f = g.createRadialGradient(x, y, 0, x, y, q)
    f.addColorStop(0, `rgba(30,28,26,${0.16 + r() * 0.24})`)
    f.addColorStop(1, 'rgba(30,28,26,0)')
    g.fillStyle = f
    g.fillRect(x - q, y - q, q * 2, q * 2)
  }
  g.lineCap = 'round'
  for (let i = 0; i < 240; i++) {
    g.strokeStyle = `rgba(${r() > 0.5 ? '235,235,230' : '40,40,42'},${0.05 + r() * 0.12})`
    g.lineWidth = 0.6 + r() * 1.6
    const x = r() * s,
      y = r() * s
    g.beginPath()
    g.moveTo(x, y)
    g.quadraticCurveTo(x + r() * 40 - 20, y + r() * 40 - 20, x + r() * 90 - 45, y + r() * 90 - 45)
    g.stroke()
  }
  const t = new T.CanvasTexture(c)
  t.colorSpace = T.SRGBColorSpace
  t.anisotropy = 8
  return t
}
export type Garage = {
  root: T.Group
  update: (s: State, dt: number, t: number, hold: Record<string, number>) => void
  hook: T.Object3D
  signal: (go: boolean) => void
  stall: T.Group // fruit stand at the end of the road
  boxes: T.Mesh[]
}
export function buildGarage(w: World): Garage {
  const { terrain: g } = w,
    P = w.part.bind(w),
    mat = clayMaterial(),
    root = new T.Group()
  w.scene.add(root)
  // ---- Shell ----
  const floor = new T.Mesh(
    new T.PlaneGeometry(12.4, 12.4),
    new T.MeshStandardMaterial({ map: floorTexture(), roughness: 0.42, metalness: 0.05 }),
  )
  floor.rotation.x = -Math.PI / 2
  floor.position.set(0, 0.002, 0.3)
  floor.receiveShadow = true
  root.add(floor)
  const { x: X, z0, z1, h: H } = room,
    plaster = 0xe9e0cd,
    teal = 0x2f6f73,
    wood = 0xa9723f,
    dark = 0x2a2f36
  P(g, 0x6d7072, 0, -0.1, 0.3, 12.9, 0.2, 11.2)
  const wall = (x: number, z: number, ww: number, d: number) => {
    P(g, plaster, x, H / 2 + 0.55, z, ww, H - 1.1, d, 'box', { rough: 0.95, detail: 0.5 })
    P(g, teal, x, 0.55, z, ww + 0.02, 1.1, d + 0.02, 'box', { rough: 0.6, detail: 0.5 })
    P(g, 0xf0b23c, x, 1.13, z, ww + 0.03, 0.06, d + 0.03, 'box', { rough: 0.6 })
  }
  wall(-X - 0.15, 0.3, 0.3, 11)
  wall(X + 0.15, 0.3, 0.3, 11)
  wall(0, z0 - 0.15, 12.7, 0.3)
  wall(-4.6, z1 + 0.15, 3.5, 0.3)
  wall(4.6, z1 + 0.15, 3.5, 0.3)
  P(g, plaster, 0, 3.85, z1 + 0.15, 5.8, 0.75, 0.3)
  P(g, 0xd8dcdf, 0, 3.35, z1 + 0.05, 0.34, 5.8, 0.5, 'tube', { metal: 0.6, rough: 0.4 }).rotation.z =
    Math.PI / 2
  for (const s of [-1, 1]) {
    P(g, 0xf0b23c, s * 2.85, 1.75, z1 - 0.02, 0.1, 3.5, 0.12)
    for (let i = 0; i < 7; i++) P(g, dark, s * 2.85, 0.25 + i * 0.5, z1 - 0.025, 0.105, 0.22, 0.125)
  }
  // Roof with two long skylights
  const roof = (x: number, z: number, a: number, b: number) => P(g, 0xc9c2b2, x, H + 0.08, z, a, 0.16, b)
  roof(0, -4.6, 12.9, 1.4)
  roof(0, -0.75, 12.9, 1.9)
  roof(0, 4.6, 12.9, 2.6)
  for (const z of [-2.8, 1.75]) {
    roof(-4.75, z, 3.4, 2.2)
    roof(4.75, z, 3.4, 3.1)
    for (let i = -3; i <= 3; i++) P(g, dark, i * 0.95, H + 0.05, z, 0.05, 0.1, 3)
  }
  for (const z of [-3.95, -1.75, 0.2, 3.35]) {
    P(g, 0x7a4a34, 0, H - 0.18, z, 12.4, 0.2, 0.12, 'box', { rough: 0.8 })
    P(g, 0x7a4a34, 0, H - 0.55, z, 12.4, 0.1, 0.1)
    for (let i = -6; i <= 6; i++)
      P(g, 0x7a4a34, i * 0.95, H - 0.36, z, 0.06, 0.42, 0.06).rotation.z = i % 2 ? 0.6 : -0.6
  }
  // Windows on the left, light behind them
  for (const z of [-3.4, -0.9, 1.6]) {
    P(g, 0xdff1fa, -X - 0.01, 2.65, z, 0.05, 1.1, 1.7, 'box', { glow: 0.85, detail: 0 })
    for (const y of [2.08, 2.65, 3.22]) P(g, dark, -X + 0.03, y, z, 0.06, 0.05, 1.8)
    for (const o of [-0.88, -0.3, 0.3, 0.88]) P(g, dark, -X + 0.03, 2.65, z + o, 0.06, 1.2, 0.05)
  }

  // ---- Lamps ----
  for (const [x, z] of [
    [-3.6, 1.3],
    [3.7, 1.3],
    [0, -3.1],
  ] as const) {
    P(g, dark, x, H - 0.6, z, 0.02, 0.8, 0.02)
    P(g, 0x276b5a, x, 3.12, z, 0.62, 0.2, 0.62, 'cone', { rough: 0.4, flat: false })
    P(g, 0xffe2ae, x, 3.02, z, 0.24, 0.14, 0.24, 'orb', { glow: 3.2, detail: 0 })
    const l = new T.PointLight(0xffd9a0, 15, 9, 1.7)
    l.position.set(x, 2.85, z)
    w.scene.add(l)
  }

  // ---- Bench, tool wall and stand on the left ----
  const [bx0, bz0, bx1, bz1] = furniture.bench,
    bm = (bz0 + bz1) / 2,
    bl = bz1 - bz0
  P(g, wood, (bx0 + bx1) / 2, 0.88, bm, 0.88, 0.08, bl, 'box', { rough: 0.7 })
  for (const z of [bz0 + 0.1, bm, bz1 - 0.1]) P(g, 0x7f522c, -5.8, 0.42, z, 0.72, 0.84, 0.08)
  for (let i = 0; i < 3; i++) {
    P(g, 0xc93a2e, -5.78, 0.44, bz0 + 0.85 + i * 1.72, 0.74, 0.76, 1.36, 'box', { rough: 0.4, metal: 0.2 })
    for (let k = 0; k < 4; k++) {
      P(g, 0xe04a3a, -5.4, 0.16 + k * 0.185, bz0 + 0.85 + i * 1.72, 0.02, 0.16, 1.28, 'box', {
        rough: 0.35,
        metal: 0.2,
      })
      P(g, 0xd5dade, -5.38, 0.2 + k * 0.185, bz0 + 0.85 + i * 1.72, 0.02, 0.02, 0.7, 'box', {
        metal: 0.9,
        rough: 0.25,
      })
    }
  }
  P(g, 0x5a7f86, -X + 0.03, 1.75, bm, 0.04, 1.05, bl - 0.3, 'box', { rough: 0.8 })
  solid(
    root,
    clay((c) => {
      // Hand tools hang on the board.
      let z = bz0 + 0.45
      const x = -X + 0.075
      for (let i = 0; i < 9; i++, z += 0.17) {
        const l = 0.2 + i * 0.03
        c.box(0xc3c9ce, x, 1.98 - l / 2, z, 0.016, l, 0.03, { metal: 0.9, rough: 0.3 })
        c.barX(0xc3c9ce, x, 1.98, z, 0.06, 0.018, { metal: 0.9, rough: 0.3 })
        c.barX(0xc3c9ce, x, 1.98 - l, z, 0.055, 0.018, { metal: 0.9, rough: 0.3 })
      }
      for (let i = 0; i < 5; i++, z += 0.15) {
        c.tube([0xd8412f, 0xf0a51e, 0x2f7fd6, 0x3cc36a, 0xd8412f][i], x, 1.93, z, 0.045, 0.13, { rough: 0.4 })
        c.tube(0xc3c9ce, x, 1.76, z, 0.014, 0.22, { metal: 0.9, rough: 0.3 })
      }
      for (let i = 0; i < 3; i++, z += 0.26) {
        c.tube(wood, x, 1.62, z, 0.03, 0.34)
        c.box(0x8b929a, x + 0.01, 1.8, z, 0.05, 0.06, 0.16, { metal: 0.8, rough: 0.35 })
      }
      c.at([x + 0.03, 1.55, z + 0.1], [0, 0, 0], () => {
        c.ring(0x24282d, 0, 0.1, 0, 0.16, 0.014, { rot: [0, Math.PI / 2, 0], rough: 0.9 })
        c.ring(0x24282d, 0.02, 0.09, 0.02, 0.14, 0.014, { rot: [0, Math.PI / 2, 0], rough: 0.9 })
      })
      // On the bench: vise, paint cans, rags, mug, drawers of screws
      c.box(0x3f6f8f, -5.62, 1.0, 1.25, 0.2, 0.12, 0.16, { metal: 0.4, rough: 0.5 })
      c.box(0x3f6f8f, -5.44, 1.05, 1.25, 0.05, 0.14, 0.2, { metal: 0.4, rough: 0.5 })
      c.barX(0xc3c9ce, -5.36, 1.0, 1.25, 0.03, 0.16, { metal: 0.9, rough: 0.3 })
      for (let i = 0; i < 4; i++)
        c.tube([0xe8b23a, 0xd8412f, 0xe9ecef, 0x3f8f6f][i], -5.98, 1.0, -3.3 + i * 0.22, 0.17, 0.18, {
          metal: 0.5,
          rough: 0.4,
        })
      c.box(0xd05b4a, -5.6, 0.935, -2.4, 0.3, 0.03, 0.24, { rough: 1, rot: [0, 0.4, 0] })
      c.tube(0xf4f1e8, -5.52, 0.98, -1.5, 0.085, 0.1, { rough: 0.35 })
      c.ring(0xf4f1e8, -5.52, 0.98, -1.44, 0.028, 0.008, { rot: [0, Math.PI / 2, 0], rough: 0.35 })
      c.tube(0x3a2417, -5.52, 1.028, -1.5, 0.07, 0.004)
      for (let i = 0; i < 12; i++)
        c.box(
          [0xe9e2cf, 0xdfe7ea][i % 2],
          -6.02,
          1.02 + Math.floor(i / 4) * 0.13,
          0.15 + (i % 4) * 0.17,
          0.2,
          0.115,
          0.155,
          { rough: 0.5 },
        )
      // Radio
      const [rx, ry, rz] = machines.radio.p
      c.box(0xe8623a, rx - 0.12, ry - 0.12, rz, 0.16, 0.24, 0.44, { rough: 0.45, bevel: 0.03 })
      c.barX(0x23272c, rx - 0.035, ry - 0.12, rz + 0.1, 0.16, 0.02, { rough: 0.8 })
      c.box(0xffe9b8, rx - 0.035, ry - 0.07, rz - 0.1, 0.01, 0.06, 0.15, { glow: 0.9 })
      for (const o of [-0.15, -0.05])
        c.barX(0xf4f1e8, rx - 0.03, ry - 0.17, rz + o, 0.045, 0.03, { rough: 0.4 })
      c.limb(0xc3c9ce, [rx - 0.16, ry, rz - 0.18], [rx - 0.2, ry + 0.42, rz - 0.34], 0.006, 0.004, {
        metal: 0.9,
      })
      // Engine stand
      c.box(0xd8412f, stand.x, 0.05, railZ, 0.8, 0.07, 0.1, { rough: 0.45 })
      c.box(0xd8412f, stand.x - 0.32, 0.05, railZ, 0.08, 0.07, 0.95, { rough: 0.45 })
      c.box(0xd8412f, stand.x + 0.32, 0.05, railZ, 0.08, 0.07, 0.95, { rough: 0.45 })
      c.box(0xd8412f, stand.x, 0.34, railZ, 0.14, 0.6, 0.14, { rough: 0.45 })
      c.box(0x30353c, stand.x, 0.655, railZ, 0.5, 0.04, 0.6, { metal: 0.5, rough: 0.5 })
      for (const x of [-0.2, 0.2])
        for (const z of [-0.26, 0.26])
          c.box(0x30353c, stand.x + x, 0.74, railZ + z, 0.05, 0.14, 0.05, { metal: 0.5, rough: 0.5 })
      for (const x of [-0.32, 0.32])
        for (const z of [-0.45, 0.45]) c.barX(0x1b1c1f, stand.x + x, 0.035, railZ + z, 0.07, 0.04)
      // Kit table with a blue mat
      const [kx0, kz0, kx1, kz1, kh] = furniture.kit
      c.box(wood, (kx0 + kx1) / 2, kh - 0.03, (kz0 + kz1) / 2, kx1 - kx0, 0.06, kz1 - kz0, {
        rough: 0.7,
        bevel: 0.012,
      })
      c.box(0x2d6f86, (kx0 + kx1) / 2, kh + 0.001, (kz0 + kz1) / 2, kx1 - kx0 - 0.1, 0.006, kz1 - kz0 - 0.1, {
        rough: 0.95,
      })
      for (const x of [kx0 + 0.08, kx1 - 0.08])
        for (const z of [kz0 + 0.08, kz1 - 0.08]) c.box(0x7f522c, x, kh / 2 - 0.03, z, 0.07, kh - 0.06, 0.07)
      c.box(0x7f522c, (kx0 + kx1) / 2, 0.22, (kz0 + kz1) / 2, kx1 - kx0 - 0.1, 0.04, kz1 - kz0 - 0.12)
      for (let i = 0; i < 4; i++)
        c.box([0xb98a56, 0xa87a48][i % 2], kx0 + 0.45 + i * 0.6, 0.38, (kz0 + kz1) / 2, 0.42, 0.28, 0.4, {
          rough: 0.95,
        })
      // Tool cart
      const [cx0, cz0, cx1, cz1, chh] = furniture.cart
      c.box(0xc93a2e, (cx0 + cx1) / 2, 0.5, (cz0 + cz1) / 2, cx1 - cx0 - 0.04, 0.74, cz1 - cz0 - 0.04, {
        rough: 0.35,
        metal: 0.25,
        bevel: 0.02,
      })
      for (let k = 0; k < 4; k++) {
        c.box(0xe04a3a, (cx0 + cx1) / 2, 0.24 + k * 0.17, cz0 + 0.012, cx1 - cx0 - 0.1, 0.15, 0.02, {
          rough: 0.35,
          metal: 0.2,
        })
        c.box(0xd5dade, (cx0 + cx1) / 2, 0.28 + k * 0.17, cz0 - 0.002, 0.5, 0.016, 0.016, {
          metal: 0.9,
          rough: 0.25,
        })
      }
      c.box(0x23272c, (cx0 + cx1) / 2, chh - 0.012, (cz0 + cz1) / 2, cx1 - cx0, 0.024, cz1 - cz0, {
        rough: 0.9,
      })
      for (const x of [cx0 + 0.1, cx1 - 0.1])
        for (const z of [cz0 + 0.08, cz1 - 0.08]) c.barX(0x1b1c1f, x, 0.06, z, 0.12, 0.04)
      // Crate for the jugs
      const [q0, r0, q1, r1, qh] = furniture.crate
      for (let k = 0; k < 4; k++)
        for (const z of [r0 + 0.02, r1 - 0.02])
          c.box(0xb98a56, (q0 + q1) / 2, 0.07 + k * 0.125, z, q1 - q0, 0.1, 0.03, { rough: 0.9 })
      c.box(0xa87a48, (q0 + q1) / 2, qh - 0.015, (r0 + r1) / 2, q1 - q0, 0.03, r1 - r0, { rough: 0.9 })
      for (const x of [q0 + 0.02, q1 - 0.02])
        c.box(0xa87a48, x, 0.24, (r0 + r1) / 2, 0.03, 0.46, r1 - r0, { rough: 0.9 })
      // Pallet for the scrap engine
      for (let i = 0; i < 6; i++)
        c.box(0xb98a56, pallet.x, 0.155, railZ - 0.45 + i * 0.18, 0.84, 0.025, 0.13, { rough: 0.95 })
      for (const x of [-0.36, 0, 0.36])
        c.box(0x9c7142, pallet.x + x, 0.075, railZ, 0.08, 0.13, 1, { rough: 0.95 })
      // Shelves for the new parts
      const [sx0, sz0, sx1, sz1] = furniture.shelf,
        sm = (sx0 + sx1) / 2,
        sl = sz1 - sz0
      for (const y of [0.5, 1.03, 1.62, 2.15])
        c.box(0x4b6f8f, sm, y - 0.01, (sz0 + sz1) / 2, sx1 - sx0, 0.04, sl, { metal: 0.3, rough: 0.5 })
      for (const z of [sz0 + 0.04, (sz0 + sz1) / 2, sz1 - 0.04])
        for (const x of [sx0 + 0.04, sx1 - 0.04])
          c.box(0x3a5872, x, 1.1, z, 0.05, 2.2, 0.05, { metal: 0.3, rough: 0.5 })
      const r = rng(4)
      for (const y of [1.63, 2.16])
        for (let z = sz0 + 0.3; z < sz1 - 0.2; z += 0.36 + r() * 0.24) {
          const b = 0.22 + r() * 0.2
          c.box(
            [0xc79a62, 0xb5854d, 0xd9d2c0, 0x86a5b5, 0xd97a4a][Math.floor(r() * 5)],
            sm + 0.05,
            y + b / 2,
            z,
            0.44,
            b,
            0.24 + r() * 0.12,
            { rough: 0.95 },
          )
        }
      // Tyre rack
      const [tx0, tz0, tx1, tz1] = furniture.tyres
      c.box(0x3a5872, (tx0 + tx1) / 2, 0.05, (tz0 + tz1) / 2, tx1 - tx0, 0.08, tz1 - tz0, {
        metal: 0.3,
        rough: 0.5,
      })
      c.limb(0x3a5872, [5.75, 0.1, tz0 + 0.1], [5.75, 0.95, tz0 + 0.1], 0.025)
      c.limb(0x3a5872, [5.75, 0.1, tz1 - 0.1], [5.75, 0.95, tz1 - 0.1], 0.025)
      c.limb(0x3a5872, [5.75, 0.95, tz0 + 0.1], [5.75, 0.95, tz1 - 0.1], 0.025)
      for (let i = 0; i < 4; i++)
        c.ring(0x1b1c1f, 4.75, 0.1 + i * 0.19, -4.4, 0.24, 0.1, {
          rot: [Math.PI / 2, 0, 0],
          rough: 0.95,
          sides: 28,
        })
      // Scrap bin with a hoop
      const [n0, m0, n1, m1, nh] = furniture.bin
      for (const x of [n0 + 0.03, n1 - 0.03])
        c.box(0x3f7a4c, x, nh / 2, (m0 + m1) / 2, 0.06, nh, m1 - m0, { rough: 0.55, metal: 0.2 })
      for (const z of [m0 + 0.03, m1 - 0.03])
        c.box(0x3f7a4c, (n0 + n1) / 2, nh / 2, z, n1 - n0, nh, 0.06, { rough: 0.55, metal: 0.2 })
      c.box(0x26452e, (n0 + n1) / 2, 0.1, (m0 + m1) / 2, n1 - n0, 0.16, m1 - m0)
      for (const x of [n0, n1])
        c.box(0x356a41, x, nh, (m0 + m1) / 2, 0.1, 0.05, m1 - m0 + 0.1, { metal: 0.3 })
      for (const z of [m0, m1])
        c.box(0x356a41, (n0 + n1) / 2, nh, z, n1 - n0 + 0.1, 0.05, 0.1, { metal: 0.3 })
      // Compressor
      const [ax, , az] = compressor
      c.barX(0x2f6fb5, ax, 0.42, az - 0.4, 0.5, 1, { rough: 0.35, metal: 0.3, bevel: 0.05 })
      c.box(0x23272c, ax, 0.8, az - 0.4, 0.5, 0.2, 0.34, { rough: 0.5 })
      c.barZ(0x9aa1a8, ax + 0.32, 0.82, az - 0.4, 0.3, 0.08, { metal: 0.6, rough: 0.4 })
      for (const x of [-0.38, 0.38]) c.barX(0x1b1c1f, ax + x, 0.12, az - 0.4, 0.24, 0.07)
      c.ring(0xf0a51e, ax - 0.2, 0.86, az - 0.08, 0.17, 0.022, { rough: 0.7 })
      c.ring(0xf0a51e, ax - 0.2, 0.86, az - 0.05, 0.14, 0.022, { rough: 0.7 })
      // Sofa, table, drinks machine
      const [so0, sp0, so1, sp1] = furniture.sofa,
        ox = (so0 + so1) / 2
      c.box(0x7d5a3a, ox, 0.24, (sp0 + sp1) / 2 + 0.05, so1 - so0, 0.3, sp1 - sp0, {
        rough: 0.95,
        bevel: 0.05,
      })
      for (const k of [-0.5, 0.5])
        c.box(0x8f6a46, ox + k, 0.43, (sp0 + sp1) / 2 + 0.1, 0.95, 0.16, 0.66, { rough: 0.95, bevel: 0.06 })
      c.box(0x7d5a3a, ox, 0.68, sp0 + 0.12, so1 - so0, 0.62, 0.22, { rough: 0.95, bevel: 0.08 })
      for (const x of [so0 + 0.08, so1 - 0.08])
        c.box(0x6e4e31, x, 0.45, (sp0 + sp1) / 2 + 0.03, 0.2, 0.5, sp1 - sp0, { rough: 0.95, bevel: 0.07 })
      c.box(0xe0b64a, ox - 0.62, 0.62, sp0 + 0.36, 0.36, 0.34, 0.12, {
        rough: 1,
        bevel: 0.05,
        rot: [-0.35, 0.2, 0.1],
      })
      c.box(0xb8322c, -5.6, 0.98, -4.5, 0.86, 1.96, 0.8, { rough: 0.35, metal: 0.2, bevel: 0.03 })
      c.box(0xffd9a0, -5.6, 1.45, -4.09, 0.62, 0.7, 0.02, { glow: 0.9 })
      for (let i = 0; i < 9; i++)
        c.tube(
          [0xe8453a, 0x3cc36a, 0xf0a51e][i % 3],
          -5.8 + (i % 3) * 0.2,
          1.24 + Math.floor(i / 3) * 0.22,
          -4.06,
          0.08,
          0.14,
          { metal: 0.6, rough: 0.3 },
        )
      c.box(0x15181c, -5.6, 0.55, -4.09, 0.5, 0.16, 0.03)
      // Lockers
      for (let i = 0; i < 4; i++) {
        c.box([0x5c8a8c, 0x537d80][i % 2], -1.4 + i * 0.5, 0.95, -4.75, 0.48, 1.9, 0.45, {
          rough: 0.45,
          metal: 0.25,
          bevel: 0.012,
        })
        for (let k = 0; k < 4; k++)
          c.box(0x2a4a4c, -1.4 + i * 0.5, 1.6 - k * 0.045, -4.522, 0.26, 0.012, 0.004)
        c.box(0xd5dade, -1.24 + i * 0.5, 1.02, -4.515, 0.025, 0.12, 0.02, { metal: 0.9, rough: 0.3 })
      }
      // Oil drums, a rolling stool and exhaust pipes on the wall
      for (const [x, z, q, y] of [
        [4.75, -3.4, 0x2f6fb5, 0],
        [5.35, -4.55, 0xd8412f, 0],
      ] as const) {
        c.tube(q, x, 0.44 + y, z, 0.56, 0.86, { rough: 0.45, metal: 0.3, bevel: 0.02 })
        for (const k of [0.3, 0.58]) c.tube(q, x, k, z, 0.59, 0.03, { rough: 0.45, metal: 0.3 })
        c.tube(0x23272c, x + 0.12, 0.885, z, 0.07, 0.03)
      }
      c.tube(0x23272c, -4.7, 0.5, 0.7, 0.36, 0.08, { rough: 0.8, bevel: 0.03 })
      c.tube(0x9aa1a8, -4.7, 0.28, 0.7, 0.05, 0.4, { metal: 0.8, rough: 0.35 })
      for (let k = 0; k < 5; k++) {
        const a = (k / 5) * 6.283
        c.limb(
          0x9aa1a8,
          [-4.7, 0.09, 0.7],
          [-4.7 + Math.cos(a) * 0.22, 0.06, 0.7 + Math.sin(a) * 0.22],
          0.016,
        )
        c.ball(0x1b1c1f, -4.7 + Math.cos(a) * 0.23, 0.03, 0.7 + Math.sin(a) * 0.23, 0.055, 0.055, 0.055)
      }
      for (let k = 0; k < 3; k++)
        c.pipe(
          0xb9bfc5,
          [
            [0.7 + k * 0.18, 1.35, -4.9],
            [0.75 + k * 0.18, 1.8, -4.86],
            [0.66 + k * 0.18, 2.35, -4.88],
          ],
          0.035,
          { metal: 0.85, rough: 0.3 },
        )
      for (const [x, y] of [
        [3.55, 1.0],
        [4.25, 1.05],
      ] as const) {
        c.ring(0xc3c9ce, x, y, -4.93, 0.2, 0.025, { metal: 0.9, rough: 0.25 })
        for (let k = 0; k < 5; k++)
          c.box(0xc3c9ce, x, y, -4.93, 0.05, 0.38, 0.03, {
            metal: 0.9,
            rough: 0.25,
            rot: [0, 0, (k / 5) * Math.PI],
          })
      }
      // Extinguisher, cones, broom
      c.tube(0xd8261f, 5.98, 0.9, 4.1, 0.15, 0.42, { rough: 0.3 })
      c.tube(0x23272c, 5.98, 1.14, 4.1, 0.06, 0.08)
      for (const [x, z] of [
        [-2.6, 5.0],
        [-3.05, 5.15],
      ] as const) {
        c.box(0xf06a22, x, 0.02, z, 0.32, 0.04, 0.32, { rough: 0.7 })
        c.tube(0xf06a22, x, 0.27, z, 0.22, 0.48, { rough: 0.7, top: 0.1 })
        c.tube(0xf4f1e8, x, 0.3, z, 0.16, 0.09, { rough: 0.7, top: 0.4 })
      }
      c.limb(0xb98146, [-5.95, 0.2, 2.2], [-6.08, 1.5, 2.12], 0.014)
      c.box(0xd9b45a, -5.94, 0.12, 2.2, 0.06, 0.2, 0.34, { rough: 1, rot: [0, 0, 0.1] })
    }),
    mat,
  )

  // ---- Signs ----
  const S = (text: string, a: number, b: number, o: SignLook, x: number, y: number, z: number, yaw = 0) =>
    put(w, sign(text, a, b, o), x, y, z, yaw)
  P(g, 0x1f2a36, 1.1, 2.95, z0 + 0.02, 3.5, 0.72, 0.05)
  S(
    'GREASE & GLORY',
    3.3,
    0.6,
    { bg: '#1f2a36', fg: '#ff9a4d', font: "800 $px 'Outfit Variable', sans-serif", glow: 1.5 },
    1.1,
    2.95,
    z0 + 0.052,
  )
  S(
    'SCRAP',
    0.8,
    0.24,
    { bg: '#f0b23c', fg: '#23272c', border: '#23272c' },
    4.85,
    0.42,
    furniture.bin[1] - 0.012,
    Math.PI,
  )
  S('NEW PARTS', 1.5, 0.28, { bg: '#22303f', fg: '#ffd27a' }, X - 0.02, 2.62, -0.9, -Math.PI / 2)
  S(
    'YOU BREAK IT\nWE FIX IT',
    1.1,
    0.8,
    { bg: '#c93a2e', fg: '#fff4dc', border: '#fff4dc' },
    3.4,
    2.1,
    z0 + 0.03,
  )
  S(
    'RIGHTY TIGHTY\nLEFTY LOOSEY',
    1.3,
    0.62,
    { bg: '#f4ead0', fg: '#2f6f73', border: '#2f6f73' },
    -X + 0.03,
    1.75,
    2.75,
    Math.PI / 2,
  )
  S('ENGINE BUILD', 1.4, 0.2, { bg: '#2f6f73', fg: '#fff4dc' }, -3.9, 0.6, furniture.kit[1] - 0.012, Math.PI)
  S(
    'NO HORSING AROUND',
    0.9,
    0.56,
    { bg: '#f0b23c', fg: '#23272c', border: '#23272c' },
    4.4,
    1.9,
    z1 - 0.02,
    Math.PI,
  )
  S(
    '',
    0.62,
    0.62,
    {
      draw: (q, a) => {
        q.translate(a / 2, a / 2)
        q.fillStyle = '#fff8e6'
        q.beginPath()
        q.arc(0, 0, a * 0.47, 0, 7)
        q.fill()
        q.lineWidth = a * 0.05
        q.strokeStyle = '#23272c'
        q.stroke()
        for (let i = 0; i < 12; i++) {
          q.fillStyle = '#23272c'
          q.fillRect(-a * 0.012, -a * 0.41, a * 0.024, a * (i % 3 ? 0.05 : 0.1))
          q.rotate(Math.PI / 6)
        }
        q.fillRect(-a * 0.018, -a * 0.24, a * 0.036, a * 0.26)
        q.rotate(2)
        q.fillRect(-a * 0.012, -a * 0.35, a * 0.024, a * 0.38)
      },
    },
    -1.6,
    3.0,
    z0 + 0.03,
  )

  const plates = ['HONK 7', 'OLD-1', 'RUSTY', 'BR00M', '4GET IT', 'NO GAS']
  plates.forEach((p, i) =>
    S(
      p,
      0.44,
      0.15,
      {
        bg: ['#f4ead0', '#f0b23c', '#dfe7ea'][i % 3],
        fg: ['#22303f', '#23272c', '#a3231a'][i % 3],
        border: '#23272c',
      },
      1.6 + (i % 2) * 0.55,
      2.25 - Math.floor(i / 2) * 0.24,
      z0 + 0.03,
    ),
  )
  S(
    '0 DAYS\nSINCE LAST EXPLOSION',
    1.2,
    0.6,
    { bg: '#f4f1e8', fg: '#2a7040', border: '#2a7040' },
    X - 0.02,
    2.2,
    3.4,
    -Math.PI / 2,
  )
  // Warm bulbs on a sagging wire
  const bulbs = new T.InstancedMesh(
      new T.SphereGeometry(0.035, 10, 8),
      new T.MeshStandardMaterial({ color: 0xffd9a0, emissive: 0xffb45a, emissiveIntensity: 2.6 }),
      44,
    ),
    seat = new T.Matrix4()
  for (let i = 0; i < 44; i++) {
    const f = (i % 22) / 21,
      sag = Math.abs(Math.sin(f * Math.PI * 3)) * -0.2
    bulbs.setMatrixAt(
      i,
      seat.makeTranslation(
        i < 22 ? X - 0.12 : -5.9 + f * 11.8,
        3.3 + sag,
        i < 22 ? z0 + 0.2 + f * 10 : z0 + 0.12,
      ),
    )
  }
  root.add(bulbs)

  // ---- Moving machines ----
  const dyn = clayMaterial()
  const posts = new T.Group()
  root.add(posts)
  solid(
    posts,
    clay((c) => {
      for (const s of [1, -1]) {
        c.box(0x2f6fb5, s * 1.57, 1.45, -0.45, 0.26, 2.9, 0.3, { rough: 0.4, metal: 0.3, bevel: 0.02 })
        c.box(0x1e4a7c, s * 1.44, 1.45, -0.45, 0.03, 2.8, 0.16, { rough: 0.5 })
        c.box(0x23272c, s * 1.57, 0.03, -0.45, 0.5, 0.06, 0.62, { rough: 0.6 })
        for (let i = 0; i < 6; i++)
          c.box(i % 2 ? 0x23272c : 0xf0b23c, s * 1.57, 0.2 + i * 0.11, -0.298, 0.262, 0.11, 0.006)
      }
      // Pump box on the driver side post
      c.box(0x23272c, 1.55, 1.02, -0.24, 0.22, 0.42, 0.14, { rough: 0.45, bevel: 0.02 })
      c.box(0xf0b23c, 1.55, 1.24, -0.24, 0.23, 0.03, 0.15)
      // Hoist rail
      for (const x of [rail.min - 0.65, rail.max + 0.45]) {
        c.box(0xf0b23c, x, railY / 2 + 0.05, railZ, 0.14, railY + 0.1, 0.14, { rough: 0.45, metal: 0.2 })
        c.box(0x23272c, x, 0.02, railZ, 0.42, 0.04, 0.42)
      }
      const l = rail.max - rail.min + 1.4,
        m = (rail.max + rail.min) / 2 - 0.1
      c.box(0xf0b23c, m, railY + 0.14, railZ, l, 0.03, 0.17, { rough: 0.45, metal: 0.2 })
      c.box(0xe0a32e, m, railY + 0.05, railZ, l, 0.17, 0.03, { rough: 0.45, metal: 0.2 })
      c.box(0xf0b23c, m, railY - 0.03, railZ, l, 0.025, 0.17, { rough: 0.45, metal: 0.2 })
      // Crank post
      const [wx, wy, wz] = machines.winch.p
      c.box(0x23272c, wx, 0.03, wz - 0.16, 0.42, 0.06, 0.42)
      c.box(0xf0b23c, wx, 0.62, wz - 0.16, 0.12, 1.2, 0.12, { rough: 0.45, metal: 0.2 })
      c.box(0x30353c, wx, wy + 0.02, wz - 0.16, 0.24, 0.26, 0.2, { rough: 0.45, bevel: 0.02 })
      c.barX(0x9aa1a8, wx, wy + 0.06, wz - 0.16, 0.15, 0.26, { metal: 0.7, rough: 0.4 })
    }),
    dyn,
  )
  const cable = solid(
    posts,
    new T.CylinderGeometry(0.008, 0.008, 1, 6),
    new T.MeshStandardMaterial({ color: 0x3a3f46, metalness: 0.7, roughness: 0.4 }),
  )
  {
    const a = new T.Vector3(machines.winch.p[0], 1.25, machines.winch.p[2] - 0.16),
      b = new T.Vector3(-1.62, railY, railZ)
    cable.position.copy(a).lerp(b, 0.5)
    cable.scale.y = a.distanceTo(b)
    cable.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), b.sub(a).normalize())
  }
  const arms = new T.Group()
  root.add(arms)
  solid(
    arms,
    clay((c) => {
      for (const s of [1, -1]) {
        c.box(0xf0b23c, s * 1.46, 0.3, -0.45, 0.12, 0.5, 0.24, { rough: 0.45, metal: 0.3 })
        for (const z of [0.42, -1.0]) {
          c.limb(0xf0b23c, [s * 1.42, 0.17, -0.45], [s * 0.66, 0.17, z], 0.045, 0.036, {
            rough: 0.45,
            metal: 0.3,
          })
          c.tube(0x23272c, s * 0.66, 0.22, z, 0.13, 0.06, { rough: 0.9 })
        }
      }
    }),
    dyn,
  )
  const crank = new T.Group()
  crank.position.set(machines.winch.p[0], machines.winch.p[1], machines.winch.p[2] - 0.05)
  root.add(crank)
  solid(
    crank,
    clay((c) => {
      c.barZ(0xc3c9ce, 0, 0, 0, 0.05, 0.06, { metal: 0.9, rough: 0.3 })
      c.box(0xc3c9ce, 0, 0.07, 0.03, 0.026, 0.17, 0.016, { metal: 0.9, rough: 0.3 })
      c.barZ(0xd8412f, 0, 0.14, 0.09, 0.036, 0.11, { rough: 0.5 })
    }),
    dyn,
  )
  const pump = new T.Group()
  pump.position.set(1.5, 1.05, -0.17)
  root.add(pump)
  solid(
    pump,
    clay((c) => {
      c.limb(0xc3c9ce, [0, 0, 0], [0, 0.06, 0.24], 0.013, 0.013, { metal: 0.9, rough: 0.3 })
      c.limb(0xd8412f, [0, 0.06, 0.22], [0, 0.08, 0.34], 0.02, 0.02, { rough: 0.5 })
    }),
    dyn,
  )
  const valve = new T.Group()
  valve.position.set(...machines.drop.p)
  root.add(valve)
  solid(
    valve,
    clay((c) => {
      c.ring(0xd8412f, 0, 0, 0.02, 0.055, 0.011, { rough: 0.45 })
      c.box(0xd8412f, 0, 0, 0.02, 0.1, 0.014, 0.012)
      c.box(0xd8412f, 0, 0, 0.02, 0.014, 0.1, 0.012)
      c.barZ(0xc3c9ce, 0, 0, 0, 0.02, 0.06, { metal: 0.9 })
    }),
    dyn,
  )
  const trolley = new T.Group()
  root.add(trolley)
  solid(
    trolley,
    clay((c) => {
      c.box(0x30353c, 0, railY - 0.09, railZ, 0.26, 0.1, 0.22, { rough: 0.45, bevel: 0.015 })
      for (const x of [-0.09, 0.09])
        for (const z of [-0.06, 0.06])
          c.barZ(0x9aa1a8, x, railY + 0.005, railZ + z, 0.07, 0.03, { metal: 0.8, rough: 0.35 })
    }),
    dyn,
  )
  // Chain from instanced links
  const link = new T.TorusGeometry(0.017, 0.0052, 6, 12)
  link.scale(0.72, 1.35, 1)
  const chain = new T.InstancedMesh(
    link,
    new T.MeshStandardMaterial({ color: 0xaeb4ba, metalness: 0.85, roughness: 0.35 }),
    80,
  )
  chain.castShadow = true
  chain.frustumCulled = false
  root.add(chain)
  const hook = new T.Group()
  root.add(hook)
  const m4 = new T.Matrix4(),
    q0 = new T.Quaternion(),
    q1 = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), Math.PI / 2),
    one = new T.Vector3(1, 1, 1),
    spot = new T.Vector3()

  // ---- Life: fan, cat, radio needle ----
  const fan = new T.Group()
  fan.position.set(3.6, 3.5, -2.8)
  root.add(fan)
  solid(
    fan,
    clay((c) => {
      c.tube(0x23272c, 0, 0.1, 0, 0.14, 0.12)
      c.tube(0x23272c, 0, 0.4, 0, 0.03, 0.6)
      for (let i = 0; i < 4; i++)
        c.at([0, 0.08, 0], [0, (i * Math.PI) / 2, 0], () =>
          c.box(0x8a5a34, 0.45, 0, 0, 0.7, 0.014, 0.14, { rot: [0.18, 0, 0] }),
        )
    }),
    dyn,
  )
  const cat = new T.Group(),
    tail = new T.Group()
  cat.position.set(-3.05, 0.51, -4.36)
  cat.rotation.y = 0.5
  root.add(cat)
  solid(
    cat,
    clay((c) => {
      const fur: { rough: number } = { rough: 1 }
      c.ball(0xe09a4a, 0, 0.08, 0, 0.36, 0.19, 0.24, fur)
      c.ball(0xf4dfc0, 0.05, 0.05, 0.08, 0.22, 0.12, 0.12, fur)
      c.ball(0xe09a4a, 0.17, 0.1, 0.06, 0.15, 0.13, 0.14, fur)
      c.ball(0xf4dfc0, 0.225, 0.08, 0.09, 0.06, 0.05, 0.06, fur)
      for (const z of [0.02, 0.1])
        c.tube(0xe09a4a, 0.17, 0.175, z, 0.05, 0.06, { ...fur, top: 0.05, sides: 6 })
      for (const x of [-0.08, 0, 0.07])
        c.ring(0xb86f28, x - 0.02, 0.08, 0, 0.097, 0.008, { ...fur, rot: [0, Math.PI / 2, 0] })
    }),
    dyn,
  )
  tail.position.set(-0.16, 0.06, 0.02)
  cat.add(tail)
  solid(
    tail,
    clay((c) =>
      c.pipe(
        0xe09a4a,
        [
          [0, 0, 0],
          [-0.1, 0, 0.05],
          [-0.09, 0.0, 0.16],
          [0.0, 0.01, 0.2],
        ],
        0.022,
        { rough: 1 },
      ),
    ),
    dyn,
  )

  // ---- Street ----
  const street = buildStreet(w, mat)
  let turns = 0
  return {
    root,
    hook,
    ...street,
    update(s, dt, t, hold) {
      arms.position.y = s.lift
      trolley.position.x = s.u
      const top = railY - 0.12,
        low = s.hook + 0.15,
        n = Math.min(80, Math.max(1, Math.floor((top - low) / 0.037)))
      chain.count = n
      for (let i = 0; i < n; i++)
        chain.setMatrixAt(
          i,
          m4.compose(
            spot.set(s.u + hook.userData.sway * (i / n) || s.u, top - i * 0.037, railZ),
            i % 2 ? q0 : q1,
            one,
          ),
        )
      chain.instanceMatrix.needsUpdate = true
      crank.rotation.z = hold.winch !== undefined ? hold.winch : -(s.hook / 0.2) * Math.PI * 2
      turns += ((hold.pump ?? 0) - turns) * (1 - Math.exp(-dt * 18))
      pump.rotation.x = turns
      valve.rotation.z = (s.lift / liftMax) * 9
      fan.rotation.y = t * 1.9
      cat.scale.set(1, 1 + Math.sin(t * 1.7) * 0.025, 1)
      tail.rotation.y = Math.sin(t * 0.9) * 0.25 + Math.max(0, Math.sin(t * 0.37)) * Math.sin(t * 6) * 0.12
    },
  }
}

const fronts = [0xe8a77c, 0xf0cf8f, 0x9cc3b8, 0xd98f86, 0xc7b8d6, 0xe6e0d2, 0x8fb2cf, 0xc9d29a]
function buildStreet(w: World, mat: T.Material) {
  const { terrain: g } = w,
    P = w.part.bind(w),
    r = rng(77),
    grass = 0x68804c
  P(g, grass, 0, -0.16, 70, 260, 0.2, 260, 'box', { bevel: 0, detail: 0.6 })
  P(g, 0x8b8f92, 0, -0.05, 9.2, 7.2, 0.12, 7.4)
  P(g, 0x51565c, 0, -0.045, 63, 8.4, 0.1, 104, 'box', { bevel: 0, detail: 0.5, rough: 0.85 })
  for (const z of [lightZ, roadEnd + 6.5])
    P(g, 0x51565c, 0, -0.045, z, 150, 0.102, 9, 'box', { bevel: 0, detail: 0.5, rough: 0.85 })
  for (const s of [-1, 1])
    for (const [a, b] of [
      [13, lightZ - 4.6],
      [lightZ + 4.6, roadEnd + 2],
    ]) {
      P(g, 0xc4bfb3, s * 5.6, -0.01, (a + b) / 2, 2.6, 0.16, b - a, 'box', { rough: 0.95 })
      P(g, 0xe4dfd2, s * 4.28, 0, (a + b) / 2, 0.14, 0.18, b - a)
    }
  for (let z = 14; z < roadEnd; z += 5)
    if (Math.abs(z - lightZ) > 7) P(g, 0xf3efe2, 0, 0.008, z, 0.16, 0.01, 2.2, 'box', { bevel: 0, detail: 0 })
  for (const s of [-1, 1])
    for (let i = 0; i < 7; i++)
      P(g, 0xf3efe2, -3.4 + i * 1.12, 0.009, lightZ + s * 5.6, 0.6, 0.01, 1.9, 'box', { bevel: 0, detail: 0 })
  // Shops and houses
  const house = (x: number, z: number, yaw: number, i: number) => {
    const q = w.group(g, x, 0, z)
    q.rotation.y = yaw
    const c = fronts[(i * 5 + 2) % fronts.length],
      wide = 6.2 + r() * 2.2,
      h = 3.6 + Math.floor(r() * 2.4) * 2.9,
      roofColor = [0x9a4b3a, 0x5d6b78, 0x6d5140][i % 3]
    P(q, c, 0, h / 2, 0, wide, h, 6, 'box', { rough: 0.95, detail: 0.5 })
    P(q, 0xf4eee0, 0, h + 0.06, 0, wide + 0.35, 0.24, 6.35)
    if (i % 2) {
      P(q, roofColor, 0, h + 0.55, 1.55, wide + 0.5, 0.18, 3.9).rotation.x = 0.42
      P(q, roofColor, 0, h + 0.55, -1.55, wide + 0.5, 0.18, 3.9).rotation.x = -0.42
    }
    P(q, 0x4a5a66, 0, 0.35, 3.01, wide - 0.5, 0.7, 0.08)
    P(q, 0xaed3e2, 0.6, 1.55, 3.02, wide - 2.3, 1.5, 0.06, 'box', { rough: 0.08, metal: 0.5, detail: 0 })
    P(q, 0x6b4630, -wide / 2 + 0.85, 1.15, 3.03, 1, 2.3, 0.1)
    P(q, [0xd8412f, 0x2f7f86, 0xe3a22c][i % 3], 0.4, 2.62, 3.55, wide - 1.6, 0.1, 1.2).rotation.x = 0.3
    for (let k = 0; 5.4 + k * 2.9 < h; k++)
      for (const x of [-1.7, 0, 1.7]) {
        P(q, 0xf4eee0, x, 4.45 + k * 2.9, 3.01, 1.05, 1.45, 0.08)
        P(q, 0x86b4c8, x, 4.45 + k * 2.9, 3.05, 0.85, 1.25, 0.05, 'box', {
          rough: 0.08,
          metal: 0.5,
          detail: 0,
        })
      }
  }
  let i = 0
  for (const s of [-1, 1])
    for (let z = 17.5; z < roadEnd + 1; z += 9.4, i++)
      if (Math.abs(z - lightZ) > 7.4) house(s * 10.6, z, s < 0 ? Math.PI / 2 : -Math.PI / 2, i)
  for (let x = -34; x <= 34; x += 9.2, i++) house(x, roadEnd + 15.5, Math.PI, i)
  for (const s of [-1, 1])
    for (let x = 24; x < 70; x += 10, i++) {
      house(s * x, lightZ - 9, 0, i)
      house(s * x, lightZ + 9, Math.PI, i + 3)
    }
  // Trees, lamps and bins
  for (const s of [-1, 1])
    for (let z = 15.5; z < roadEnd; z += 8.6) {
      if (Math.abs(z - lightZ) < 6.5) continue
      const k = 0.85 + r() * 0.4,
        q = w.group(g, s * 5.35, 0, z + r())
      P(q, 0x7a5236, 0, 1.1 * k, 0, 0.2, 2.2 * k, 0.2, 'tube')
      for (const [x, y, d, e] of [
        [0, 2.9, 0, 1.9],
        [0.5, 2.5, 0.3, 1.3],
        [-0.45, 2.6, -0.35, 1.35],
        [0.1, 3.6, -0.1, 1.25],
      ])
        P(
          q,
          [0x5b8a48, 0x6a9a50, 0x4d7a42][Math.floor(r() * 3)],
          x * k,
          y * k,
          d * k,
          e * k,
          e * 0.9 * k,
          e * k,
          'orb',
          { sway: 0.05, rough: 0.95, detail: 0.7 },
        )
    }
  for (const s of [-1, 1])
    for (let z = 20; z < roadEnd; z += 17) {
      if (Math.abs(z - lightZ) < 7) continue
      P(g, 0x2e4a4c, s * 4.6, 1.9, z, 0.1, 3.8, 0.1, 'tube', { metal: 0.4 })
      P(g, 0x2e4a4c, s * 4.3, 3.8, z, 0.7, 0.08, 0.1)
      P(g, 0xfff0c8, s * 4.02, 3.72, z, 0.3, 0.12, 0.16, 'box', { glow: 0.5 })
    }
  // Outer wall of the garage and its sign
  P(g, 0xb9533c, 0, 4.75, 5.95, 12.9, 1.1, 0.4, 'box', { rough: 0.9, detail: 0.6 })
  P(g, 0xf4eee0, 0, 5.36, 5.98, 13.2, 0.16, 0.6)
  put(
    w,
    sign('GREASE & GLORY   CAR MECHANICS', 7.6, 0.72, { bg: '#22303f', fg: '#ffd27a', border: '#ffd27a' }),
    0,
    4.75,
    6.17,
  )
  // Shop front: windows, planters, lamps, tyres and a price list
  for (const s of [-1, 1]) {
    P(g, 0x2a2f36, s * 4.6, 2.2, 5.93, 1.9, 1.3, 0.08)
    P(g, 0x9cc7d6, s * 4.6, 2.2, 5.96, 1.74, 1.14, 0.06, 'box', { rough: 0.06, metal: 0.5, detail: 0 })
    P(g, 0xf4eee0, s * 4.6, 2.2, 6, 0.05, 1.14, 0.03)
    P(g, 0xd8412f, s * 4.6, 3.05, 6.35, 2.2, 0.07, 0.9).rotation.x = 0.35
    P(g, 0x7f522c, s * 4.6, 0.25, 6.25, 1.9, 0.44, 0.44)
    for (let i = 0; i < 6; i++)
      P(
        g,
        [0xe8645a, 0xf0c23c, 0xf4eee0][i % 3],
        s * 4.6 - 0.75 + i * 0.3,
        0.62 + (i % 2) * 0.06,
        6.25,
        0.24,
        0.24,
        0.24,
        'orb',
      )
    for (let i = 0; i < 7; i++) P(g, 0x5b8a48, s * 4.6 - 0.8 + i * 0.27, 0.48, 6.25, 0.3, 0.22, 0.34, 'orb')
    P(g, 0x23272c, s * 3.15, 3.35, 6.2, 0.1, 0.1, 0.5)
    P(g, 0xffe2ae, s * 3.15, 3.24, 6.42, 0.26, 0.2, 0.26, 'orb', { glow: 1.4 })
  }
  for (let i = 0; i < 3; i++)
    P(g, 0x1b1c1f, 3.35, 0.12 + i * 0.22, 6.4, 0.66, 0.21, 0.66, 'tube', { rough: 0.95 })
  put(w, sign('OPEN', 0.8, 0.34, { bg: '#1f2a36', fg: '#6fe08a', glow: 1.4 }), 4.6, 2.2, 6.03)
  put(
    w,
    sign('BRAKES  OIL  TYRES\nENGINES  EXPLOSIONS', 1.5, 0.6, {
      bg: '#f4ead0',
      fg: '#2f6f73',
      border: '#2f6f73',
    }),
    -4.6,
    1.25,
    5.99,
  )

  // Fences next to the driveway
  for (const s of [-1, 1])
    for (let i = 0; i < 14; i++) {
      P(g, 0xefe8d8, s * (6.6 + i * 0.55), 0.5, 11.6, 0.12, 1, 0.05)
      if (i % 5 === 0)
        for (const y of [0.3, 0.75]) P(g, 0xe0d7c4, s * (7.7 + i * 0.55), y, 11.64, 2.7, 0.09, 0.05)
      if (i < 9) P(g, 0x4d7a42, s * (7 + i * 0.95), 0.55, 12.6, 1.2, 1.1, 1, 'orb', { rough: 0.95 })
    }
  // Traffic light over the crossing
  const post = new T.Group()
  post.position.set(4.7, 0, lightZ + 5)
  w.scene.add(post)
  solid(
    post,
    clay((c) => {
      c.tube(0x3a4149, 0, 2.5, 0, 0.16, 5, { metal: 0.4 })
      c.box(0x3a4149, -2.3, 4.95, 0, 4.7, 0.1, 0.1, { metal: 0.4 })
      c.box(0x1c2025, -4.2, 4.4, 0, 0.42, 1.12, 0.3, { bevel: 0.03 })
      for (const y of [4.75, 4.4, 4.05]) c.barZ(0x101316, -4.2, y, -0.2, 0.3, 0.12)
    }),
    mat,
  )
  const bulbs = [0xff2d22, 0xffb52e, 0x37e06a].map((c, k) => {
    const m = solid(
      post,
      new T.CircleGeometry(0.12, 20),
      new T.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0.1 }),
      false,
    )
    m.position.set(-4.2, 4.75 - k * 0.35, -0.262)
    m.rotation.y = Math.PI
    return m
  })
  // Fruit stand that waits for a car without brakes
  const stall = new T.Group()
  stall.position.set(0, 0, roadEnd + 9)
  w.scene.add(stall)
  const boxes: T.Mesh[] = []
  solid(
    stall,
    clay((c) => {
      for (const x of [-1.9, 1.9]) for (const z of [-0.5, 0.7]) c.box(0x8a5a34, x, 1.2, z, 0.09, 2.4, 0.09)
      for (let k = 0; k < 8; k++)
        c.box(k % 2 ? 0xf7f1e2 : 0xd8412f, -1.83 + k * 0.523, 2.5, 0, 0.523, 0.05, 1.9, {
          rot: [0.2, 0, 0],
          bevel: 0.004,
        })
    }),
    mat,
  )
  put(
    w,
    sign('MELONS', 1.8, 0.42, { bg: '#f7f1e2', fg: '#3f8f4c', border: '#3f8f4c' }),
    0,
    2.05,
    -0.58,
    Math.PI,
    stall,
  )
  const crate = clay((c) => {
    c.box(0xb98a56, 0, 0, 0, 0.9, 0.36, 0.6, { rough: 0.9, bevel: 0.01 })
    for (const y of [-0.09, 0.09]) c.box(0x9c7142, 0, y, -0.303, 0.92, 0.05, 0.01)
  })
  const fruit = [0x4c9b45, 0xe8a22c, 0xd8412f].map((q) =>
    clay((c) => {
      for (let k = 0; k < 9; k++)
        c.ball(
          q,
          -0.3 + (k % 3) * 0.3,
          Math.floor(k / 3) * 0.02,
          -0.18 + Math.floor(k / 3) * 0.18,
          0.24,
          0.23,
          0.24,
          { rough: 0.45 },
        )
    }),
  )
  for (let k = 0; k < 8; k++) {
    const x = -1.45 + (k % 4) * 0.96,
      y = 0.2 + Math.floor(k / 4) * 0.42
    const m = solid(stall, crate, mat)
    m.position.set(x, y, -0.25 + Math.floor(k / 4) * 0.12)
    boxes.push(m)
    if (k < 4) continue
    const f = solid(stall, fruit[k % 3], mat)
    f.position.set(x, y + 0.26, -0.13)
    boxes.push(f)
  }
  return {
    stall,
    boxes,
    signal(go: boolean) {
      bulbs.forEach(
        (b, k) =>
          ((b.material as T.MeshStandardMaterial).emissiveIntensity = k === (go ? 2 : 0) ? 3.4 : 0.06),
      )
    },
  }
}
