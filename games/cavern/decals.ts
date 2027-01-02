// Paint on rock: old pictures and chalk. Drawn on a canvas and cut from the same triangles as the wall.
import * as T from 'three'
import { DecalGeometry } from 'three/examples/jsm/geometries/DecalGeometry.js'
import { dice, noise } from './cave'

type Draw = (g: CanvasRenderingContext2D, w: number, h: number) => void
const S = 1024
// A stencilled hand: the palm stays clean while pigment is blown around it.
const handAt = (
  g: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  turn: number,
  flip: boolean,
  fingers: number,
) => {
  g.save()
  g.translate(x, y)
  g.rotate(turn)
  g.scale(flip ? -size : size, size)
  g.lineCap = g.lineJoin = 'round'
  g.beginPath()
  g.ellipse(0, 0, 0.3, 0.36, 0, 0, 7)
  g.fill()
  g.lineWidth = 0.3
  g.beginPath()
  g.moveTo(0, 0.2)
  g.lineTo(0.02, 0.75)
  g.stroke()
  for (let i = 0; i < fingers; i++) {
    const u = i / (fingers - 1),
      a = -0.42 + u * 0.8,
      l = 0.8 - Math.abs(u - 0.42) * 0.35
    g.lineWidth = 0.135
    g.beginPath()
    g.moveTo(Math.sin(a) * 0.25, -Math.cos(a) * 0.25)
    g.lineTo(Math.sin(a) * l, -Math.cos(a) * l)
    g.stroke()
  }
  g.lineWidth = 0.15
  g.beginPath()
  g.moveTo(-0.2, 0.05)
  g.quadraticCurveTo(-0.45, -0.05, -0.56, -0.28)
  g.stroke()
  g.restore()
}
const hands: Draw = (g, w, h) => {
  const r = dice(31)
  const list = Array.from({ length: 13 }, (_, i) => ({
    x: w * (0.14 + ((i * 0.381) % 1) * 0.72),
    y: h * (0.2 + ((i * 0.617) % 1) * 0.6),
    s: 92 + r() * 34,
    a: (r() - 0.5) * 0.9,
    f: r() > 0.5,
    n: i === 6 ? 6 : i === 9 ? 3 : 5,
    c: ['#8f2f18', '#7a2412', '#2a1d17', '#a5552a'][Math.floor(r() * 4)],
    old: r(),
  }))
  for (const o of list) {
    // Spray
    for (let i = 0; i < 1900; i++) {
      const a = r() * 6.283,
        d = o.s * (0.35 + Math.abs(r() + r() + r() - 1.5) * 1.05)
      g.globalAlpha = (0.05 + r() * 0.3) * (1 - o.old * 0.45) * Math.max(0, 1.5 - d / o.s)
      g.fillStyle = o.c
      g.beginPath()
      g.arc(o.x + Math.cos(a) * d, o.y + Math.sin(a) * d, 1.5 + r() * r() * 9, 0, 7)
      g.fill()
    }
    g.globalAlpha = 1
    g.globalCompositeOperation = 'destination-out'
    handAt(g, o.x, o.y, o.s * 0.9, o.a, o.f, o.n)
    g.globalCompositeOperation = 'source-over'
  }
}
// Animals in ochre and charcoal, and the small people who run from something without a shape.
const hunt: Draw = (g, w, h) => {
  const r = dice(8)
  const body = (x: number, y: number, k: number, c: string, kind: number) => {
    const dir = -1
    g.save()
    g.translate(x, y)
    g.scale(k * dir, k)
    g.fillStyle = c
    g.strokeStyle = '#1d1512'
    g.lineCap = g.lineJoin = 'round'
    g.globalAlpha = 0.82
    g.beginPath()
    g.moveTo(-1, 0.02)
    g.bezierCurveTo(-0.95, -0.35, -0.5, -0.38, -0.2, -0.42)
    g.bezierCurveTo(0.15, kind ? -0.86 : -0.5, 0.55, kind ? -0.72 : -0.5, 0.72, -0.42)
    g.bezierCurveTo(0.95, -0.52, 1.24, -0.28, 1.26, -0.02)
    g.bezierCurveTo(1.16, 0.1, 1, 0.02, 0.86, 0.1)
    g.bezierCurveTo(0.6, 0.3, 0.3, 0.32, 0, 0.3)
    g.bezierCurveTo(-0.5, 0.34, -0.9, 0.36, -1, 0.02)
    g.fill()
    g.lineWidth = 0.035
    g.stroke()
    g.lineWidth = 0.085
    for (const [a, b] of [
      [-0.82, -0.12],
      [-0.64, 0.18],
      [0.34, -0.14],
      [0.58, 0.2],
    ]) {
      g.beginPath()
      g.moveTo(a, 0.2)
      g.quadraticCurveTo(a + b * 0.4, 0.5, a + b * 1.5, 0.84)
      g.stroke()
    }
    g.lineWidth = 0.045
    for (const s of [0, 0.1]) {
      g.beginPath()
      g.moveTo(1.02 - s, -0.4)
      if (kind) g.bezierCurveTo(1.1 - s, -0.62, 1.34 - s, -0.66, 1.38 - s, -0.86)
      else g.bezierCurveTo(0.96 - s, -0.8, 0.7 - s, -0.92, 0.62 - s, -1.24)
      g.stroke()
    }
    g.beginPath()
    g.moveTo(-0.99, 0)
    g.quadraticCurveTo(-1.2, 0.1, -1.18, 0.42)
    g.stroke()
    g.restore()
  }
  body(w * 0.66, h * 0.34, 150, '#6a2f14', 1)
  body(w * 0.4, h * 0.27, 105, '#541d0e', 0)
  body(w * 0.83, h * 0.62, 88, '#6f431c', 0)
  const man = (x: number, y: number, k: number, lean: number) => {
    g.save()
    g.translate(x, y)
    g.rotate(lean)
    g.scale(k, k)
    g.strokeStyle = g.fillStyle = '#211714'
    g.globalAlpha = 0.85
    g.lineCap = 'round'
    g.lineWidth = 0.13
    const line = (...p: number[]) => {
      g.beginPath()
      g.moveTo(p[0], p[1])
      for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1])
      g.stroke()
    }
    line(0, -0.5, 0, 0.1)
    line(0, 0.1, -0.35, 0.4, -0.3, 0.8)
    line(0, 0.1, 0.38, 0.35, 0.7, 0.5)
    line(0, -0.4, -0.42, -0.62, -0.7, -0.5)
    line(0, -0.4, 0.4, -0.3, 0.62, -0.62)
    g.lineWidth = 0.05
    if (r() > 0.4) line(0.2, -1, 1.05, -0.2)
    g.beginPath()
    g.ellipse(0, -0.72, 0.15, 0.19, 0, 0, 7)
    g.fill()
    g.restore()
  }
  for (let i = 0; i < 7; i++)
    man(w * (0.2 + i * 0.075), h * (0.72 + Math.sin(i * 2.3) * 0.055), 46 + r() * 14, -0.3 - r() * 0.2)
  // What they run from: taller than the herd, too many legs
  g.globalAlpha = 0.9
  g.strokeStyle = g.fillStyle = '#120d0c'
  g.lineCap = 'round'
  g.beginPath()
  g.ellipse(w * 0.9, h * 0.83, 46, 34, 0.3, 0, 7)
  g.fill()
  for (let i = 0; i < 9; i++) {
    const a = -2.9 + i * 0.36
    g.lineWidth = 7 - i * 0.3
    g.beginPath()
    g.moveTo(w * 0.9, h * 0.83)
    g.quadraticCurveTo(
      w * 0.9 + Math.cos(a) * 105,
      h * 0.83 + Math.sin(a) * 150,
      w * 0.9 + Math.cos(a) * 190,
      h * 0.9 + Math.sin(a) * 40,
    )
    g.stroke()
  }
}
const arrow: Draw = (g, w, h) => {
  g.strokeStyle = '#fff'
  g.lineCap = g.lineJoin = 'round'
  for (let i = 0; i < 5; i++) {
    g.globalAlpha = 0.55
    g.lineWidth = w * 0.045
    const j = () => (Math.sin(i * 9.1 + g.lineWidth) * w) / 60
    g.beginPath()
    g.moveTo(w * 0.5 + j(), h * 0.94)
    g.quadraticCurveTo(w * 0.47, h * 0.5, w * 0.5 + j() * 0.5, h * 0.08)
    g.stroke()
    g.beginPath()
    g.moveTo(w * 0.2 + j(), h * 0.38)
    g.lineTo(w * 0.5, h * 0.07 + j())
    g.lineTo(w * 0.81 - j(), h * 0.4)
    g.stroke()
  }
}
// Rock eats paint: it flakes off in patches and never reaches the pores.
function picture(draw: Draw, w: number, h: number, wear: number) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const g = c.getContext('2d')!
  draw(g, w, h)
  const d = g.getImageData(0, 0, w, h),
    p = d.data
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4
      if (!p[i + 3]) continue
      const big = noise(x * 0.011, y * 0.011, 3) * 0.6 + noise(x * 0.034, y * 0.034, 8) * 0.4,
        fine = noise(x * 0.17, y * 0.17, 1) * 0.5 + noise(x * 0.43, y * 0.43, 5) * 0.5,
        edge = Math.min(x, y, w - x, h - y) / (w * 0.06)
      p[i + 3] *= Math.max(0, Math.min(1, 0.95 + (big * 1.1 + fine * 0.9) * wear)) * Math.min(1, edge)
    }
  g.putImageData(d, 0, 0)
  const t = new T.CanvasTexture(c)
  t.colorSpace = T.SRGBColorSpace
  t.anisotropy = 8
  return t
}
export const sizes = { hands: [1.9, 1.35], hunt: [2.9, 1.95] } as const
export class Decals {
  private made = new Map<number, T.Mesh[]>()
  private art: Partial<Record<keyof typeof sizes, T.MeshStandardMaterial>> = {}
  readonly chalk: T.MeshStandardMaterial
  constructor(private scene: T.Object3D) {
    this.chalk = this.material(picture(arrow, 256, 256, 1.5))
  }
  private material(map: T.Texture) {
    return new T.MeshStandardMaterial({
      map,
      transparent: true,
      depthWrite: false,
      roughness: 0.95,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4,
    })
  }
  has = (id: number) => this.made.has(id)
  ids = () => this.made.keys()
  // `walls` are the pieces of rock the picture may touch. `up` is the top of the picture.
  put(
    id: number,
    walls: T.Mesh[],
    at: T.Vector3,
    n: T.Vector3,
    up: T.Vector3,
    w: number,
    h: number,
    deep: number,
    what: keyof typeof sizes | 'chalk',
    color = 0xffffff,
  ) {
    const z = n.clone().normalize(),
      x = new T.Vector3().crossVectors(up, z).normalize(),
      y = new T.Vector3().crossVectors(z, x),
      turn = new T.Euler().setFromRotationMatrix(new T.Matrix4().makeBasis(x, y, z))
    let m = this.chalk
    if (what === 'chalk') {
      m = this.chalk.clone()
      m.color.setHex(color).lerp(new T.Color(0xffffff), 0.35)
    } else {
      m = this.art[what] ??= this.material(
        picture(
          what === 'hands' ? hands : hunt,
          S,
          Math.round((S * sizes[what][1]) / sizes[what][0]),
          what === 'hands' ? 0.75 : 1.4,
        ),
      )
      // Ochre that sank into the stone
      m.color.setHex(0xa39a90)
      m.opacity = 0.84
    }
    const list: T.Mesh[] = []
    for (const o of walls) {
      const g = new DecalGeometry(o, at, turn, new T.Vector3(w, h, deep))
      if (!g.getAttribute('position')?.count) continue
      const e = new T.Mesh(g, m)
      e.receiveShadow = true
      e.renderOrder = 1
      this.scene.add(e)
      list.push(e)
    }
    this.made.set(id, list)
  }
  drop(id: number) {
    for (const m of this.made.get(id) ?? []) {
      m.geometry.dispose()
      m.removeFromParent()
    }
    this.made.delete(id)
  }
}
