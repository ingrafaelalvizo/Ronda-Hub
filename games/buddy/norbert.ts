// Norbert, the plush crash-test dummy. Limbs and torso are soft tubes that stretch over the simulated parts.
import * as T from 'three'
import type { World } from '../common/stage'
import { P, type Face, type Look } from './data'
import { links, spec } from './doll'

const V3 = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z)
export const skins: Record<
  string,
  { body: number; light: number; trim: number; metal?: boolean; stripes?: boolean }
> = {
  teal: { body: 0x1fae9f, light: 0xfff0d0, trim: 0xff9d3c },
  pink: { body: 0xff6fa5, light: 0xfff2e6, trim: 0x6a5cff },
  lemon: { body: 0xf7c62f, light: 0xfffbe8, trim: 0x2f9be8 },
  plum: { body: 0x7a49c9, light: 0xffe3c9, trim: 0x49d17e },
  zebra: { body: 0xf4f1ec, light: 0xffd9c2, trim: 0xe8414f, stripes: true },
  gold: { body: 0xe9a91c, light: 0xffdf80, trim: 0xb06f12, metal: true },
}
// Knitted surface: height for the bump map and a soft color variation.
function knit(stripes: boolean) {
  const s = 256,
    make = (draw: (g: CanvasRenderingContext2D) => void, color: boolean) => {
      const c = document.createElement('canvas')
      c.width = c.height = s
      draw(c.getContext('2d')!)
      const t = new T.CanvasTexture(c)
      t.wrapS = t.wrapT = T.RepeatWrapping
      t.anisotropy = 4
      if (color) t.colorSpace = T.SRGBColorSpace
      return t
    }
  const stitch = (g: CanvasRenderingContext2D) => {
    g.lineCap = 'round'
    for (let y = 0; y < 16; y++)
      for (let x = 0; x < 8; x++) {
        const px = x * 32,
          py = y * 16
        g.lineWidth = 9
        g.beginPath()
        g.moveTo(px + 3, py)
        g.lineTo(px + 15, py + 13)
        g.lineTo(px + 29, py)
        g.stroke()
      }
  }
  const bump = make((g) => {
    g.fillStyle = '#555'
    g.fillRect(0, 0, s, s)
    g.strokeStyle = '#ddd'
    stitch(g)
  }, false)
  const map = make((g) => {
    g.fillStyle = '#dedede'
    g.fillRect(0, 0, s, s)
    g.strokeStyle = '#fff'
    stitch(g)
    if (stripes) {
      g.fillStyle = '#2b2733'
      for (let y = 0; y < 4; y++) {
        g.beginPath()
        g.moveTo(0, y * 64 + 6)
        for (let x = 0; x <= s; x += 16) g.lineTo(x, y * 64 + 6 + Math.sin((x / s) * 6.283 * 2) * 7)
        for (let x = s; x >= 0; x -= 16) g.lineTo(x, y * 64 + 34 + Math.sin((x / s) * 6.283 * 2 + 1) * 7)
        g.fill()
      }
    }
  }, true)
  return { bump, map }
}
// Tube through a few points with its own radius at each. Updated every frame.
export class Noodle {
  mesh: T.Mesh
  private pos: T.BufferAttribute
  private curve = new T.CatmullRomCurve3([], false, 'centripetal')
  constructor(
    parent: T.Object3D,
    material: T.Material,
    readonly segs = 14,
    readonly sides = 14,
    readonly flat = 1,
  ) {
    const g = new T.BufferGeometry(),
      n = (segs + 1) * (sides + 1),
      uv = new Float32Array(n * 2),
      index: number[] = []
    for (let i = 0; i <= segs; i++)
      for (let k = 0; k <= sides; k++) {
        uv.set([(k / sides) * 3, (i / segs) * 3], (i * (sides + 1) + k) * 2)
        if (i < segs && k < sides) {
          const a = i * (sides + 1) + k,
            b = a + sides + 1
          index.push(a, b, a + 1, b, b + 1, a + 1)
        }
      }
    this.pos = new T.BufferAttribute(new Float32Array(n * 3), 3).setUsage(T.DynamicDrawUsage)
    g.setAttribute('position', this.pos)
    g.setAttribute('uv', new T.BufferAttribute(uv, 2))
    g.setAttribute('normal', new T.BufferAttribute(new Float32Array(n * 3), 3).setUsage(T.DynamicDrawUsage))
    g.setIndex(index)
    this.mesh = new T.Mesh(g, material)
    this.mesh.castShadow = this.mesh.receiveShadow = true
    this.mesh.frustumCulled = false
    parent.add(this.mesh)
  }
  private p = V3()
  private d = V3()
  private side = V3()
  set(points: T.Vector3[], radii: number[]) {
    this.curve.points = points
    const { segs, sides, p, d, side } = this,
      normal = this.mesh.geometry.getAttribute('normal') as T.BufferAttribute
    for (let i = 0; i <= segs; i++) {
      const u = i / segs,
        k = u * (radii.length - 1),
        j = Math.min(radii.length - 2, Math.floor(k)),
        f = k - j,
        e = f * f * (3 - 2 * f)
      this.curve.getPoint(u, p)
      this.curve.getTangent(u, d)
      side.set(d.y, -d.x, 0)
      if (side.lengthSq() < 1e-6) side.set(1, 0, 0)
      side.normalize()
      // Round caps hide the open ends.
      const cap = Math.min(
          1,
          Math.sqrt(Math.max(0, Math.sin(Math.min(1, Math.min(u, 1 - u) * 5 + 0.04) * 1.5708))),
        ),
        r = (radii[j] + (radii[j + 1] - radii[j]) * e) * cap
      for (let q = 0; q <= sides; q++) {
        const a = (q / sides) * 6.28318,
          c = Math.cos(a),
          s = Math.sin(a),
          at = i * (sides + 1) + q
        this.pos.setXYZ(at, p.x + side.x * c * r, p.y + side.y * c * r, p.z + s * r * this.flat)
        normal.setXYZ(at, side.x * c, side.y * c, s / this.flat)
      }
    }
    this.pos.needsUpdate = normal.needsUpdate = true
  }
}
const decal = (w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) => {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const g = c.getContext('2d')!
  draw(g)
  const t = new T.CanvasTexture(c)
  t.colorSpace = T.SRGBColorSpace
  return t
}
export const target = () =>
  decal(128, 128, (g) => {
    g.translate(64, 64)
    for (let i = 0; i < 4; i++) {
      g.fillStyle = i % 2 ? '#22222a' : '#ffd23f'
      g.beginPath()
      g.moveTo(0, 0)
      g.arc(0, 0, 58, (i * Math.PI) / 2, ((i + 1) * Math.PI) / 2)
      g.fill()
    }
    g.lineWidth = 8
    g.strokeStyle = '#22222a'
    g.beginPath()
    g.arc(0, 0, 58, 0, 7)
    g.stroke()
  })

type Look2 = {
  lid: number
  brow: number
  lift: number
  mouth: Mouth
  pupil: number
  eyes?: 'spiral' | 'x' | 'wide'
}
type Mouth =
  'smile' | 'grin' | 'scream' | 'o' | 'grit' | 'wobble' | 'flat' | 'tongue' | 'sad' | 'sleep' | 'mad'
const looks: Record<Face, Look2> = {
  calm: { lid: 0.16, brow: 0.05, lift: 0, mouth: 'smile', pupil: 1 },
  happy: { lid: 0.02, brow: 0.16, lift: 0.05, mouth: 'grin', pupil: 1.25 },
  scared: { lid: 0, brow: 0.5, lift: 0.09, mouth: 'wobble', pupil: 0.62, eyes: 'wide' },
  hurt: { lid: 0.62, brow: -0.4, lift: -0.04, mouth: 'scream', pupil: 0.8 },
  dizzy: { lid: 0.2, brow: 0.3, lift: 0.02, mouth: 'tongue', pupil: 1, eyes: 'spiral' },
  zapped: { lid: 0, brow: 0.3, lift: 0.14, mouth: 'grit', pupil: 0.4, eyes: 'wide' },
  frozen: { lid: 0.3, brow: 0.5, lift: 0.03, mouth: 'grit', pupil: 0.8 },
  burning: { lid: 0, brow: 0.55, lift: 0.12, mouth: 'scream', pupil: 0.5, eyes: 'wide' },
  giggle: { lid: 0.86, brow: 0.2, lift: 0.08, mouth: 'grin', pupil: 1 },
  asleep: { lid: 1, brow: 0.05, lift: -0.02, mouth: 'sleep', pupil: 1 },
  angry: { lid: 0.34, brow: -0.55, lift: -0.06, mouth: 'mad', pupil: 0.85 },
  flat: { lid: 0, brow: 0.2, lift: 0.1, mouth: 'flat', pupil: 0.7, eyes: 'wide' },
  apart: { lid: 0.1, brow: 0.3, lift: 0.02, mouth: 'o', pupil: 1, eyes: 'x' },
  pie: { lid: 0.1, brow: 0.1, lift: 0, mouth: 'flat', pupil: 1 },
}
function paint(g: CanvasRenderingContext2D, m: Mouth) {
  const w = 256,
    h = 176
  g.clearRect(0, 0, w, h)
  g.lineCap = g.lineJoin = 'round'
  g.strokeStyle = '#3a1420'
  g.lineWidth = 11
  const open = (path: () => void, tongue = 0, teeth = true) => {
    g.save()
    g.beginPath()
    path()
    g.closePath()
    g.fillStyle = '#5c1226'
    g.fill()
    g.clip()
    if (teeth) {
      g.fillStyle = '#fffaf0'
      g.fillRect(50, 14, 156, 32)
    }
    if (tongue) {
      g.fillStyle = '#ff6f86'
      g.beginPath()
      g.ellipse(128, 160, 52, tongue, 0, 0, 7)
      g.fill()
    }
    g.restore()
    g.beginPath()
    path()
    g.closePath()
    g.stroke()
  }
  const line = (path: () => void) => {
    g.beginPath()
    path()
    g.stroke()
  }
  if (m === 'smile') line(() => (g.moveTo(74, 70), g.quadraticCurveTo(128, 124, 182, 70)))
  else if (m === 'grin')
    open(
      () => (
        g.moveTo(58, 46),
        g.quadraticCurveTo(128, 62, 198, 46),
        g.quadraticCurveTo(186, 158, 128, 158),
        g.quadraticCurveTo(70, 158, 58, 46)
      ),
      44,
    )
  else if (m === 'scream') open(() => g.ellipse(128, 92, 54, 72, 0, 0, 7), 52)
  else if (m === 'o') open(() => g.ellipse(128, 90, 27, 32, 0, 0, 7), 0, false)
  else if (m === 'sad') line(() => (g.moveTo(80, 112), g.quadraticCurveTo(128, 62, 176, 112)))
  else if (m === 'mad')
    line(() => (g.moveTo(78, 104), g.quadraticCurveTo(110, 74, 142, 88), g.lineTo(180, 84)))
  else if (m === 'flat') line(() => (g.moveTo(86, 92), g.lineTo(170, 92)))
  else if (m === 'sleep') open(() => g.ellipse(134, 92, 17, 14, 0, 0, 7), 0, false)
  else if (m === 'wobble')
    line(
      () => (
        g.moveTo(66, 92),
        g.quadraticCurveTo(82, 68, 98, 92),
        g.quadraticCurveTo(114, 116, 130, 92),
        g.quadraticCurveTo(146, 68, 162, 92),
        g.quadraticCurveTo(178, 116, 192, 92)
      ),
    )
  else if (m === 'tongue') {
    line(() => (g.moveTo(74, 78), g.quadraticCurveTo(128, 108, 182, 78)))
    g.fillStyle = '#ff6f86'
    g.beginPath()
    g.moveTo(134, 94)
    g.quadraticCurveTo(138, 158, 160, 152)
    g.quadraticCurveTo(184, 146, 172, 84)
    g.fill()
    g.lineWidth = 8
    g.stroke()
  } else {
    g.fillStyle = '#fffaf0'
    g.beginPath()
    g.roundRect(64, 62, 128, 54, 20)
    g.fill()
    g.stroke()
    g.lineWidth = 6
    for (const x of [96, 128, 160]) line(() => (g.moveTo(x, 64), g.lineTo(x, 114)))
    line(() => (g.moveTo(66, 89), g.lineTo(190, 89)))
  }
}
export type Mark = 'bruise' | 'patch' | 'splat' | 'staple' | 'cream'

export class Norbert {
  root = new T.Group()
  cloth: T.MeshPhysicalMaterial
  trim: T.MeshStandardMaterial
  cream: T.MeshPhysicalMaterial
  slots: T.Group[] = []
  private arms: Noodle[] = []
  private legs: Noodle[] = []
  private ends: Noodle[] = []
  private torso: Noodle
  private bones: Noodle[] = []
  private ears: { n: Noodle; p: T.Vector3[]; v: T.Vector3[]; k: number }[] = []
  private headIn = new T.Group()
  private eyes: { g: T.Group; pupil: T.Mesh; lid: T.Mesh; brow: T.Mesh; swirl: T.Mesh }[] = []
  private mouth: { g: CanvasRenderingContext2D; map: T.CanvasTexture; mesh: T.Mesh; now?: Mouth }
  private buttons: T.Object3D[] = []
  private mitts: T.Object3D[] = []
  private shoes: T.Object3D[] = []
  private stubs: T.Mesh[] = []
  private belly = new T.Group()
  private pieFace: T.Object3D
  private ice: T.Mesh
  private marks: { o: T.Object3D; kind: Mark }[] = []
  private wearing: Partial<Look> = {}
  private clothes: Partial<Record<keyof Look, T.Object3D>> = {}
  private tex = { plain: knit(false), zebra: knit(true) }
  private blink = 2
  private open = 0
  private yaw = 0
  private tilt = 0
  private shape = { lid: 0, brow: 0, lift: 0, pupil: 1 }
  private swirlTex: Record<'spiral' | 'x', T.Texture>
  private tint = new T.Color()
  talk = 0 // seconds of mouth movement left
  at = V3() // head position for the speech bubble
  constructor(private w: World) {
    const { root } = this
    w.scene.add(root)
    const plush = (color: number) =>
      new T.MeshPhysicalMaterial({
        color,
        roughness: 0.94,
        map: this.tex.plain.map,
        bumpMap: this.tex.plain.bump,
        bumpScale: 1.6,
        sheen: 0.7,
        sheenRoughness: 0.45,
        sheenColor: new T.Color(0xffffff),
      })
    this.cloth = plush(0x1fae9f)
    this.cream = plush(0xfff0d0)
    this.cream.sheen = 0.3
    this.trim = new T.MeshStandardMaterial({ color: 0xff9d3c, roughness: 0.7 })
    for (let i = 0; i < 11; i++) {
      const g = new T.Group()
      this.slots.push(g)
      root.add(g)
    }
    this.legs = [0, 1].map(() => new Noodle(root, this.cloth, 12, 14))
    this.torso = new Noodle(root, this.cloth, 20, 24, 0.84)
    this.arms = [0, 1].map(() => new Noodle(root, this.cloth, 14, 14))
    this.ends = [0, 1, 2, 3].map(() => new Noodle(root, this.cloth, 8, 14))
    const white = new T.MeshBasicMaterial({ color: 0xf4fbff, depthTest: false, transparent: true })
    for (let i = 0; i < 5; i++) {
      const b = new Noodle(root, white, 8, 6)
      b.mesh.renderOrder = 20
      b.mesh.castShadow = false
      b.mesh.visible = false
      this.bones.push(b)
    }
    const ball = new T.SphereGeometry(1, 28, 20),
      dark = new T.MeshStandardMaterial({ color: 0x23202c, roughness: 0.35 }),
      disc = new T.CircleGeometry(1, 28),
      mark = new T.MeshStandardMaterial({ map: target(), roughness: 0.8, transparent: true })
    // Shoulder and hip targets, the badge of his trade.
    for (const [i, x] of [
      [P.armL, -0.1],
      [P.armR, 0.1],
    ] as const) {
      const m = new T.Mesh(disc, mark)
      m.scale.setScalar(0.13)
      m.position.set(x, 0, 0.2)
      this.slots[i].add(m)
    }
    // Hands with a thumb.
    for (const i of [P.foreL, P.foreR]) {
      const g = new T.Group(),
        k = i === P.foreL ? -1 : 1,
        palm = new T.Mesh(ball, this.trim),
        thumb = new T.Mesh(ball, this.trim),
        cuff = new T.Mesh(new T.TorusGeometry(0.15, 0.05, 10, 22), this.cream)
      palm.scale.set(0.235, 0.215, 0.19)
      palm.position.x = 0.35 * k
      thumb.scale.set(0.08, 0.13, 0.09)
      thumb.position.set(0.3 * k, 0.17, 0.06)
      thumb.rotation.z = -0.5 * k
      cuff.position.x = 0.17 * k
      cuff.rotation.y = Math.PI / 2
      g.add(palm, thumb, cuff)
      g.traverse((o) => (o.castShadow = true))
      this.slots[i].add(g)
      this.mitts.push(g)
    }
    for (const i of [P.shinL, P.shinR]) {
      const g = new T.Group(),
        k = i === P.shinL ? -1 : 1,
        shoe = new T.Mesh(ball, this.trim),
        toe = new T.Mesh(ball, this.cream),
        sole = new T.Mesh(ball, dark)
      shoe.scale.set(0.27, 0.18, 0.32)
      shoe.position.set(0.05 * k, -0.24, 0.1)
      toe.scale.set(0.2, 0.13, 0.16)
      toe.position.set(0.06 * k, -0.27, 0.31)
      sole.scale.set(0.285, 0.07, 0.345)
      sole.position.set(0.05 * k, -0.345, 0.11)
      g.add(shoe, toe, sole)
      g.traverse((o) => (o.castShadow = true))
      this.slots[i].add(g)
      this.shoes.push(g)
    }
    // Cotton shows where a limb came off.
    for (let i = 0; i < links.length; i++) {
      const m = new T.Mesh(
        new T.IcosahedronGeometry(0.16, 2),
        new T.MeshStandardMaterial({ color: 0xffffff, roughness: 1 }),
      )
      m.visible = false
      root.add(m)
      this.stubs.push(m)
    }
    // Tummy patch and buttons.
    const tummy = new T.Mesh(ball, this.cream)
    tummy.scale.set(0.4, 0.44, 0.13)
    tummy.position.set(0, 0.04, 0.37)
    this.belly.add(tummy)
    ;[0.34, 0.08, -0.18].forEach((y, i) => {
      const b = new T.Group(),
        m = new T.MeshStandardMaterial({ color: [0xe8414f, 0xffd23f, 0x3b8eea][i], roughness: 0.4 }),
        rim = new T.Mesh(new T.CylinderGeometry(0.085, 0.085, 0.05, 20), m)
      rim.rotation.x = Math.PI / 2
      b.add(rim)
      for (const [x, z] of [
        [-1, 1],
        [1, 1],
        [1, -1],
        [-1, -1],
      ]) {
        const h = new T.Mesh(ball, dark)
        h.scale.set(0.014, 0.014, 0.01)
        h.position.set(x * 0.027, z * 0.027, 0.026)
        b.add(h)
      }
      b.position.set(0, y, 0.505 - Math.abs(y - 0.06) * 0.09)
      this.belly.add(b)
      this.buttons.push(b)
    })
    this.slots[P.belly].add(this.belly)

    // Head.
    const head = this.slots[P.head],
      h = this.headIn
    head.add(h)
    const skull = new T.Mesh(new T.SphereGeometry(0.53, 40, 30), this.cloth)
    skull.scale.set(1.06, 0.98, 0.94)
    skull.castShadow = skull.receiveShadow = true
    const muzzle = new T.Mesh(ball, this.cream)
    muzzle.scale.set(0.36, 0.26, 0.17)
    muzzle.position.set(0, -0.19, 0.38)
    muzzle.castShadow = true
    const nose = new T.Mesh(ball, new T.MeshStandardMaterial({ color: 0xe0485c, roughness: 0.25 }))
    nose.scale.set(0.085, 0.06, 0.06)
    nose.position.set(0, -0.045, 0.545)
    h.add(skull, muzzle, nose)
    const blush = new T.MeshBasicMaterial({
      map: decal(64, 64, (g) => {
        const f = g.createRadialGradient(32, 32, 2, 32, 32, 30)
        f.addColorStop(0, '#ff6f7ecc')
        f.addColorStop(1, '#ff6f7e00')
        g.fillStyle = f
        g.fillRect(0, 0, 64, 64)
      }),
      transparent: true,
      depthWrite: false,
      opacity: 0.7,
    })
    for (const k of [-1, 1]) {
      const b = new T.Mesh(disc, blush)
      b.scale.setScalar(0.12)
      b.position.set(k * 0.4, -0.14, 0.37)
      b.rotation.y = k * 0.75
      h.add(b)
    }
    const swirl = (kind: 'spiral' | 'x') =>
      decal(128, 128, (g) => {
        g.translate(64, 64)
        g.strokeStyle = '#2a2233'
        g.lineWidth = kind === 'x' ? 20 : 9
        g.lineCap = 'round'
        g.beginPath()
        if (kind === 'x') (g.moveTo(-32, -32), g.lineTo(32, 32), g.moveTo(32, -32), g.lineTo(-32, 32))
        else for (let i = 0; i < 90; i++) g.lineTo(Math.cos(i * 0.2) * i * 0.56, Math.sin(i * 0.2) * i * 0.56)
        g.stroke()
      })
    this.swirlTex = { spiral: swirl('spiral'), x: swirl('x') }
    const eyeWhite = new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.22 })
    const lidShape = new T.SphereGeometry(1.1, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2)
    for (const k of [-1, 1]) {
      const g = new T.Group(),
        white = new T.Mesh(ball, eyeWhite),
        pupil = new T.Mesh(ball, dark),
        glint = new T.Mesh(ball, new T.MeshBasicMaterial({ color: 0xffffff })),
        lid = new T.Mesh(lidShape, this.cloth),
        sw = new T.Mesh(
          disc,
          new T.MeshBasicMaterial({ map: this.swirlTex.spiral, transparent: true, depthWrite: false }),
        )
      white.scale.set(0.17, 0.2, 0.1)
      pupil.scale.set(0.075, 0.085, 0.04)
      pupil.position.z = 0.085
      glint.scale.set(0.3, 0.3, 0.3)
      glint.position.set(0.35, 0.4, 0.85)
      pupil.add(glint)
      lid.scale.set(0.17, 0.2, 0.1)
      sw.scale.setScalar(0.16)
      sw.position.z = 0.115
      sw.visible = false
      const brow = new T.Mesh(new T.CapsuleGeometry(0.032, 0.17, 4, 10), dark)
      brow.rotation.z = Math.PI / 2
      g.add(white, pupil, lid, sw)
      g.position.set(k * 0.195, 0.13, 0.41)
      g.rotation.y = k * 0.24
      brow.position.set(k * 0.2, 0.42, 0.42)
      h.add(g, brow)
      this.eyes.push({ g, pupil, lid, brow, swirl: sw })
    }
    const c = document.createElement('canvas')
    c.width = 256
    c.height = 176
    const map = new T.CanvasTexture(c)
    map.colorSpace = T.SRGBColorSpace
    // A patch of a sphere, so the mouth follows the curve of the muzzle.
    const mouth = new T.Mesh(
      new T.SphereGeometry(0.4, 20, 14, Math.PI / 2 - 0.72, 1.44, Math.PI / 2 - 0.5, 1),
      new T.MeshStandardMaterial({ map, transparent: true, roughness: 0.6, depthWrite: false }),
    )
    mouth.position.set(0, -0.235, 0.168)
    mouth.renderOrder = 2
    h.add(mouth)
    this.mouth = { g: c.getContext('2d')!, map, mesh: mouth }
    // Tuft.
    for (let i = -1; i <= 1; i++) {
      const t = new T.Mesh(new T.ConeGeometry(0.06, 0.3, 10), this.trim)
      t.position.set(i * 0.075, 0.6 - Math.abs(i) * 0.035, 0.04)
      t.rotation.z = -i * 0.55
      t.castShadow = true
      h.add(t)
    }
    for (const k of [-1, 1]) {
      const p = [0, 1, 2, 3].map(() => V3())
      this.ears.push({ n: new Noodle(root, this.cloth, 10, 12, 0.5), p, v: p.map(() => V3()), k })
    }
    const pie = new T.Group(),
      tin = new T.Mesh(
        new T.SphereGeometry(0.47, 24, 12),
        new T.MeshStandardMaterial({ color: 0xfffaf0, roughness: 0.6 }),
      )
    tin.scale.set(1, 0.92, 0.42)
    pie.add(tin)
    for (let i = 0; i < 9; i++) {
      const b = new T.Mesh(ball, tin.material)
      b.scale.setScalar(0.1 + (i % 3) * 0.03)
      b.position.set(Math.cos(i * 0.7) * 0.4, Math.sin(i * 0.7) * 0.37 - 0.05, 0.08)
      pie.add(b)
    }
    pie.position.set(0, -0.02, 0.43)
    pie.visible = false
    h.add((this.pieFace = pie))
    this.ice = new T.Mesh(
      new T.IcosahedronGeometry(1, 1),
      new T.MeshPhysicalMaterial({
        color: 0x9fe3ff,
        roughness: 0.08,
        transparent: true,
        opacity: 0.42,
        flatShading: true,
        depthWrite: false,
        clearcoat: 1,
        emissive: 0x2a7fb0,
        emissiveIntensity: 0.25,
      }),
    )
    this.ice.visible = false
    this.ice.renderOrder = 8
    root.add(this.ice)
    this.dress({ skin: 'teal', hat: '', face: '', body: '' })
  }
  dress(look: Look) {
    const { w } = this
    if (look.skin !== this.wearing.skin) {
      const s = skins[look.skin] ?? skins.teal,
        t = s.stripes ? this.tex.zebra : this.tex.plain
      this.cloth.userData.base = s.body
      this.cream.userData.base = s.light
      this.trim.userData.base = s.trim
      this.cloth.map = t.map
      for (const m of [this.cloth, this.cream]) {
        m.metalness = s.metal ? 0.9 : 0
        m.userData.rough = s.metal ? 0.3 : 0.94
        m.sheen = s.metal ? 0 : 0.7
        m.bumpScale = s.metal ? 0.7 : 1.6
      }
      this.trim.metalness = s.metal ? 0.9 : 0
      this.trim.roughness = s.metal ? 0.3 : 0.7
      this.cloth.needsUpdate = true
    }
    for (const slot of ['hat', 'face', 'body'] as const) {
      if (look[slot] === this.wearing[slot]) continue
      this.clothes[slot]?.removeFromParent()
      this.clothes[slot] = undefined
      if (!look[slot]) continue
      const g = garment(w, look[slot])
      ;(slot === 'body'
        ? this.slots[look.body === 'tutu' || look.body === 'ring' ? P.belly : P.chest]
        : this.headIn
      ).add(g)
      this.clothes[slot] = g
    }
    this.wearing = { ...look }
  }
  // Marks sit on the front of a part, near where the hit landed.
  mark(part: number, kind: Mark, x = 0, y = 0) {
    const slot = this.slots[part]
    if (!slot) return
    const wide = part === P.head ? 0.36 : part === P.belly || part === P.chest ? 0.34 : 0.1,
      z = part === P.head ? 0.5 : part === P.belly ? 0.47 : part === P.chest ? 0.42 : 0.17
    const px = T.MathUtils.clamp(x, -wide, wide),
      py = T.MathUtils.clamp(y, -wide, wide)
    const m = new T.Mesh(markShape, markMaterial(kind, this.marks.length))
    const s =
      { bruise: 0.17, patch: 0.15, splat: 0.24, staple: 0.07, cream: 0.2 }[kind] *
      (0.8 + Math.random() * 0.45)
    m.scale.set(s, s, 1)
    m.position.set(
      px,
      py,
      z - (px * px + py * py) * (part === P.head ? 0.95 : 0.6) + this.marks.length * 0.0004,
    )
    m.rotation.set(-py * 1.1, px * 1.1, Math.random() * 6.28)
    m.renderOrder = 1
    ;(part === P.head ? this.headIn : slot).add(m)
    this.marks.push({ o: m, kind })
    if (this.marks.length > 26) this.marks.shift()!.o.removeFromParent()
  }
  clean(all = false) {
    const keep: typeof this.marks = []
    this.marks.forEach((m, i) => {
      if (all || i % 3 !== 2) m.o.removeFromParent()
      else keep.push(m)
    })
    this.marks = keep
  }
  button(i: number) {
    return this.buttons[i]
  }
  // `d` holds x, y and angle of every part. `off` has a bit per loose joint.
  update(
    dt: number,
    t: number,
    o: {
      d: number[]
      off: number
      scale: number
      squash: number
      face: Face
      hp: number
      st: number[]
      look: T.Vector3
    },
  ) {
    const { d, off, scale: s, face } = o,
      [burn, wet, cold, frozen, soot] = o.st
    const z = [0.06, 0, 0, 0.16, 0.24, 0.16, 0.24, -0.02, 0, -0.02, 0]
    const at = (i: number, x = 0, y = 0, dz = 0) => {
      const a = d[i * 3 + 2],
        c = Math.cos(a),
        q = Math.sin(a)
      return V3(d[i * 3] + (x * c - y * q) * s, d[i * 3 + 1] + (x * q + y * c) * s, (z[i] + dz) * s)
    }
    const q = o.squash,
      wide = 1 + (1 - q) * 0.6,
      bx = d[P.belly * 3]
    this.root.scale.set(wide, q, 1 + (1 - q) * 0.25)
    this.root.position.set(bx - bx * wide, 0, 0)
    this.slots.forEach((g, i) => {
      g.position.copy(at(i))
      g.rotation.z = d[i * 3 + 2]
      g.scale.setScalar(s)
    })
    const loose = (i: number) => !!(off & (1 << i))
    // Torso from seat to neck. When the waist tears, both halves still draw as one sagging tube.
    const r = (v: number[]) => v.map((n) => n * s)
    this.torso.set(
      [
        at(P.belly, 0, -0.44),
        at(P.belly, 0, -0.1),
        at(P.chest, 0, -0.16),
        at(P.chest, 0, 0.22),
        at(P.chest, 0, 0.42),
      ],
      r([0.3, 0.57, 0.54, 0.44, 0.2]),
    )
    for (const k of [0, 1]) {
      const sign = k ? 1 : -1,
        up = k ? P.armR : P.armL,
        fore = up + 1,
        root = loose(k ? 4 : 2) ? at(up, -0.28 * sign, 0) : at(P.chest, 0.36 * sign, 0.12, 0.08),
        tip = at(fore, 0.24 * sign, 0),
        long = root.distanceTo(tip) / s,
        thin = T.MathUtils.clamp(1.25 - long * 0.24, 0.66, 1.06)
      const elbow = loose(k ? 5 : 3)
        ? at(up, 0.3 * sign, 0)
        : at(up, 0.3 * sign, 0).lerp(at(fore, -0.25 * sign, 0), 0.5)
      const torn = loose(k ? 5 : 3)
      this.arms[k].set(
        torn ? [root, at(up), elbow] : [root, at(up), elbow, at(fore), tip],
        r((torn ? [0.2, 0.18, 0.15] : [0.2, 0.18, 0.165, 0.155, 0.13]).map((n) => n * (torn ? 1 : thin))),
      )
      // A torn forearm or shin gets a tube of its own.
      this.ends[k].mesh.visible = torn
      if (torn) this.ends[k].set([at(fore, -0.25 * sign, 0), at(fore), tip], r([0.15, 0.155, 0.13]))
      const thigh = k ? P.legR : P.legL,
        shin = thigh + 1,
        hip = loose(k ? 8 : 6) ? at(thigh, 0, 0.25) : at(P.belly, 0.24 * sign, -0.26, -0.04),
        knee = loose(k ? 9 : 7) ? at(thigh, 0, -0.25) : at(thigh, 0, -0.25).lerp(at(shin, 0, 0.22), 0.5),
        foot = at(shin, 0, -0.2)
      const lean = T.MathUtils.clamp(1.2 - (hip.distanceTo(foot) / s) * 0.22, 0.66, 1.06)
      const split = loose(k ? 9 : 7)
      this.legs[k].set(
        split ? [hip, at(thigh), knee] : [hip, at(thigh), knee, at(shin), foot],
        r((split ? [0.24, 0.22, 0.18] : [0.24, 0.22, 0.19, 0.175, 0.16]).map((n) => n * (split ? 1 : lean))),
      )
      this.ends[k + 2].mesh.visible = split
      if (split) this.ends[k + 2].set([at(shin, 0, 0.22), at(shin), foot], r([0.18, 0.175, 0.16]))
      if (this.bones[0].mesh.visible) {
        this.bones[k].set([root, elbow, tip], r([0.06, 0.035, 0.06]))
        this.bones[k + 2].set([hip, knee, foot], r([0.06, 0.035, 0.06]))
      }
    }
    if (this.bones[0].mesh.visible)
      this.bones[4].set([at(P.belly, 0, -0.3), at(P.chest), at(P.head, 0, 0)], r([0.07, 0.05, 0.16]))
    links.forEach(([, child, x, y], i) => {
      const m = this.stubs[i]
      m.visible = loose(i)
      if (!m.visible) return
      m.position.copy(at(child, (x - spec[child].x) * 0.86, (y - spec[child].y) * 0.86))
      m.scale.setScalar(s * (i === 1 ? 2 : 1))
    })

    // Face.
    const want = looks[face],
      sh = this.shape,
      f = 1 - Math.exp(-dt * 18)
    this.blink -= dt
    if (this.blink < -0.13) this.blink = 1.5 + Math.random() * 3.5
    const blink = this.blink < 0 && face !== 'asleep' ? 1 : 0
    sh.lid += (Math.max(want.lid, blink) - sh.lid) * (blink ? 1 - Math.exp(-dt * 50) : f)
    sh.brow += (want.brow - sh.brow) * f
    sh.lift += (want.lift - sh.lift) * f
    sh.pupil += (want.pupil - sh.pupil) * f
    const head = at(P.head),
      a = d[P.head * 3 + 2]
    this.at.copy(head)
    const dead = face === 'apart' || face === 'asleep' || face === 'frozen'
    const lx = dead ? 0 : T.MathUtils.clamp((o.look.x - head.x) / 5, -1, 1),
      ly = dead ? 0 : T.MathUtils.clamp((o.look.y - head.y) / 5, -1, 1),
      c = Math.cos(a),
      n = Math.sin(a),
      ex = lx * c + ly * n,
      ey = -lx * n + ly * c
    this.yaw += (ex * 0.55 - this.yaw) * (1 - Math.exp(-dt * 7))
    this.tilt += (-ey * 0.34 - this.tilt) * (1 - Math.exp(-dt * 7))
    this.headIn.rotation.set(this.tilt + (face === 'asleep' ? 0.3 : 0), this.yaw, 0)
    this.eyes.forEach((e, i) => {
      const k = i ? 1 : -1,
        strange = want.eyes === 'spiral' || want.eyes === 'x'
      e.pupil.visible = !strange
      e.swirl.visible = strange
      if (strange) {
        ;(e.swirl.material as T.MeshBasicMaterial).map = this.swirlTex[want.eyes as 'spiral' | 'x']
        e.swirl.rotation.z = want.eyes === 'x' ? 0 : -t * 7
      }
      const jit = face === 'zapped' || face === 'scared' ? (Math.random() - 0.5) * 0.014 : 0
      e.pupil.position.set(ex * 0.07 + jit, ey * 0.085 + jit, 0.085)
      e.pupil.scale.set(0.075 * sh.pupil, 0.085 * sh.pupil, 0.04)
      e.g.scale.setScalar(want.eyes === 'wide' ? 1.17 : 1)
      // The lid is half a shell. Turning it forward closes the eye.
      e.lid.rotation.x = -0.5 + sh.lid * 2.05
      e.brow.position.y = 0.41 + sh.lift
      e.brow.rotation.z = Math.PI / 2 + k * -sh.brow
    })
    const m = this.mouth
    this.talk = Math.max(0, this.talk - dt)
    const speak =
      this.talk > 0 &&
      (want.mouth === 'smile' || want.mouth === 'flat' || want.mouth === 'mad' || want.mouth === 'sad')
        ? Math.sin(t * 26) > 0
          ? 'o'
          : want.mouth
        : want.mouth
    if (m.now !== speak) {
      m.now = speak
      paint(m.g, speak)
      m.map.needsUpdate = true
    }
    this.open +=
      ((this.talk > 0
        ? 0.72 + Math.abs(Math.sin(t * 22)) * 0.55
        : face === 'burning' || face === 'hurt'
          ? 1 + Math.sin(t * 40) * 0.08
          : 1) -
        this.open) *
      0.5
    m.mesh.scale.y = this.open
    this.pieFace.visible = o.st[5] > 0
    this.buttons.forEach((b, i) => (b.visible = o.hp > [0.72, 0.46, 0.2][i]))

    // Ears lag behind the head.
    const g = 15 * s
    for (const e of this.ears) {
      const base = at(P.head, 0.3 * e.k * Math.cos(this.yaw), 0.42, 0)
      const out = at(P.head, 0.66 * e.k * Math.cos(this.yaw), 0.52, -0.04),
        len = 0.25 * s
      if (e.p[0].distanceTo(base) > 3) e.p.forEach((p, i) => p.copy(base).add(V3(e.k * i * 0.2, -i * 0.1)))
      e.p[0].copy(base)
      e.p[1].lerp(out, 1 - Math.exp(-dt * 30))
      for (let i = 2; i < 4; i++) {
        const p = e.p[i],
          v = e.v[i],
          was = p.clone()
        v.y -= g * dt
        v.multiplyScalar(Math.exp(-dt * 3.4))
        p.addScaledVector(v, dt)
        const dir = p.clone().sub(e.p[i - 1]),
          l = dir.length() || 1
        p.copy(e.p[i - 1]).addScaledVector(dir, len / l)
        p.z = base.z - 0.04
        v.copy(p).sub(was).divideScalar(dt).clampLength(0, 30)
      }
      e.n.set(e.p, r([0.1, 0.17, 0.2, 0.11]))
    }

    // Condition shows on the cloth.
    const shock = face === 'zapped' && Math.sin(t * 70) > -0.2 && !this.w.props.reducedMotion
    for (const b of this.bones) b.mesh.visible = shock
    for (const mat of [this.cloth, this.cream, this.trim]) {
      this.tint.setHex(mat.userData.base)
      if (shock) this.tint.setHex(0x0c1d4d)
      else {
        this.tint.multiplyScalar(1 - soot * 0.72)
        if (cold > 0 || frozen > 0) this.tint.lerp(ice, Math.min(0.7, cold * 0.6 + (frozen > 0 ? 0.6 : 0)))
        if (wet > 0) this.tint.multiplyScalar(1 - wet * 0.22)
      }
      mat.color.lerp(this.tint, shock ? 1 : 1 - Math.exp(-dt * 9))
      if (mat.userData.rough) mat.roughness = mat.userData.rough - wet * 0.45
      mat.emissive.setHex(shock ? 0x2f9dff : burn > 0 ? 0xff5a10 : 0)
      mat.emissiveIntensity = shock ? 0.9 : burn * 0.16
    }
    this.ice.visible = frozen > 0
    if (this.ice.visible) {
      const c = at(P.chest)
      this.ice.position.copy(c).add(V3(0, -0.15 * s, 0.1))
      this.ice.rotation.z = d[P.chest * 3 + 2]
      this.ice.scale.set(1.5 * s, 2.15 * s, 0.95 * s)
    }
  }
}
const ice = new T.Color(0xa9e6ff)
const markShape = new T.PlaneGeometry(2, 2)
const markMaterials = new Map<string, T.MeshStandardMaterial>()
function markMaterial(kind: Mark, seed: number) {
  const key = kind + (seed % 3)
  let m = markMaterials.get(key)
  if (m) return m
  const map = decal(96, 96, (g) => {
    g.translate(48, 48)
    if (kind === 'bruise') {
      const f = g.createRadialGradient(0, 0, 4, 0, 0, 44)
      f.addColorStop(0, '#5b2a8fcc')
      f.addColorStop(0.55, '#7a3f9d88')
      f.addColorStop(1, '#8a5ca000')
      g.fillStyle = f
      g.fillRect(-48, -48, 96, 96)
    } else if (kind === 'patch') {
      g.fillStyle = ['#f2b233', '#e85d75', '#5aa9e6'][seed % 3]
      g.beginPath()
      g.roundRect(-34, -34, 68, 68, 8)
      g.fill()
      g.fillStyle = '#ffffff55'
      for (let i = -24; i < 30; i += 16) g.fillRect(i, -34, 6, 68)
      g.strokeStyle = '#2b2733'
      g.lineWidth = 4
      for (let i = -28; i <= 28; i += 14)
        for (const [x, y, v] of [
          [i, -34, 1],
          [i, 34, 1],
          [-34, i, 0],
          [34, i, 0],
        ]) {
          g.beginPath()
          g.moveTo(x - (v ? 0 : 7), y - (v ? 7 : 0))
          g.lineTo(x + (v ? 0 : 7), y + (v ? 7 : 0))
          g.stroke()
        }
    } else if (kind === 'staple') {
      g.fillStyle = '#d5dbe6'
      g.fillRect(-36, -8, 72, 16)
      g.fillStyle = '#7c8496'
      g.fillRect(-36, 4, 72, 4)
    } else {
      g.fillStyle = kind === 'splat' ? '#d8342b' : '#fff7e6'
      g.beginPath()
      for (let i = 0; i <= 40; i++) {
        const a = (i / 40) * 6.283,
          r = 26 + Math.sin(a * 5 + seed) * 9 + Math.sin(a * 9 + seed * 2) * 6
        g.lineTo(Math.cos(a) * r, Math.sin(a) * r)
      }
      g.fill()
      if (kind === 'splat') {
        g.fillStyle = '#ffe08a'
        for (let i = 0; i < 7; i++) {
          g.beginPath()
          g.ellipse(Math.cos(i * 2.1) * 14, Math.sin(i * 2.1) * 13, 3, 2, i, 0, 7)
          g.fill()
        }
      }
    }
  })
  m = new T.MeshStandardMaterial({
    map,
    transparent: true,
    depthWrite: false,
    roughness: 0.7,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  })
  markMaterials.set(key, m)
  return m
}
// Hats, face pieces and outfits, authored around the head or torso center.
export function garment(w: World, id: string) {
  const g = new T.Group(),
    part = w.part.bind(w, g),
    lathe = (pts: [number, number][], color: number, o = {}) =>
      w.mesh(
        g,
        new T.LatheGeometry(
          pts.map(([x, y]) => new T.Vector2(x, y)),
          32,
        ),
        color,
        o,
      )
  switch (id) {
    case 'cone': {
      const c = w.mesh(g, new T.ConeGeometry(0.26, 0.62, 28), 0xff4f7b, { rough: 0.5 })
      c.position.y = 0.72
      for (let i = 0; i < 9; i++)
        part(
          [0xffe14d, 0x54d6ff, 0xffffff][i % 3],
          Math.cos(i * 2.4) * (0.22 - i * 0.02),
          0.5 + i * 0.05,
          Math.sin(i * 2.4) * (0.22 - i * 0.02),
          0.07,
          0.07,
          0.07,
          'orb',
        )
      part(0xffe14d, 0, 1.05, 0, 0.16, 0.16, 0.16, 'orb')
      g.rotation.z = -0.16
      break
    }
    case 'chef': {
      const band = part(0xffffff, 0, 0.55, 0, 0.72, 0.28, 0.72, 'tube')
      band.castShadow = true
      for (let i = 0; i < 7; i++)
        part(
          0xffffff,
          Math.cos(i * 0.9) * 0.27,
          0.82 + (i % 2) * 0.05,
          Math.sin(i * 0.9) * 0.27,
          0.44,
          0.4,
          0.44,
          'orb',
        )
      part(0xffffff, 0, 0.92, 0, 0.55, 0.4, 0.55, 'orb')
      break
    }
    case 'cowboy': {
      lathe(
        [
          [0, 0.94],
          [0.2, 0.98],
          [0.3, 0.9],
          [0.34, 0.5],
          [0.5, 0.45],
          [0.82, 0.56],
          [0.84, 0.53],
          [0.5, 0.41],
          [0.3, 0.42],
        ],
        0x9a5b2e,
        { rough: 0.8 },
      )
      part(0x4a2410, 0, 0.55, 0, 0.71, 0.1, 0.71, 'tube')
      part(0xffd23f, 0, 0.56, 0.36, 0.14, 0.14, 0.04, 'gem', { metal: 0.8, rough: 0.3 })
      g.rotation.z = 0.1
      break
    }
    case 'traffic': {
      const c = w.mesh(g, new T.CylinderGeometry(0.07, 0.34, 0.86, 28), 0xff6a1f, { rough: 0.5 })
      c.position.y = 0.86
      const s = w.mesh(g, new T.CylinderGeometry(0.17, 0.25, 0.2, 28), 0xffffff, { rough: 0.4 })
      s.position.y = 0.88
      part(0xff6a1f, 0, 0.44, 0, 0.84, 0.08, 0.84)
      break
    }
    case 'propeller': {
      for (let i = 0; i < 6; i++) {
        const m = w.mesh(
          g,
          new T.SphereGeometry(0.47, 8, 12, (i * Math.PI) / 3, Math.PI / 3, 0, 1.25),
          [0xe8414f, 0xffd23f, 0x3b8eea][i % 3],
          { rough: 0.7 },
        )
        m.position.y = 0.2
      }
      part(0x3b8eea, 0, 0.36, 0.42, 0.62, 0.05, 0.34)
      part(0xffffff, 0, 0.72, 0, 0.05, 0.14, 0.05, 'tube')
      const p = w.group(g, 0, 0.8, 0)
      w.part(p, 0xffd23f, 0.24, 0, 0, 0.44, 0.03, 0.13)
      w.part(p, 0xe8414f, -0.24, 0, 0, 0.44, 0.03, 0.13)
      p.onBeforeRender = () => {}
      p.userData.spin = true
      break
    }
    case 'crown': {
      const pts = new T.Shape()
      pts.moveTo(-1, 0)
      const band = w.mesh(g, new T.CylinderGeometry(0.36, 0.32, 0.18, 32, 1, true), 0xffc933, {
        metal: 0.35,
        rough: 0.3,
        glow: 0.12,
      })
      band.position.y = 0.52
      ;(band.material as T.Material).side = T.DoubleSide
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * 6.283,
          c = w.mesh(g, new T.ConeGeometry(0.1, 0.26, 4), 0xffc933, { metal: 0.35, rough: 0.3, glow: 0.12 })
        c.position.set(Math.sin(a) * 0.35, 0.72, Math.cos(a) * 0.35)
        part(
          [0xe8414f, 0x3b8eea, 0x49d17e][i % 3],
          Math.sin(a) * 0.36,
          0.52,
          Math.cos(a) * 0.36,
          0.1,
          0.1,
          0.1,
          'gem',
          { rough: 0.1, glow: 0.3 },
        )
      }
      g.rotation.z = -0.1
      break
    }
    case 'shades':
      for (const k of [-1, 1]) {
        part(0x14141c, k * 0.2, 0.13, 0.53, 0.33, 0.22, 0.05, 'box', { rough: 0.08, metal: 0.4, bevel: 0.05 })
        part(0x14141c, k * 0.45, 0.16, 0.3, 0.04, 0.05, 0.5)
      }
      part(0x14141c, 0, 0.18, 0.54, 0.12, 0.05, 0.04)
      break
    case 'moustache':
      for (const k of [-1, 1]) {
        const m = w.mesh(g, new T.CapsuleGeometry(0.065, 0.2, 6, 14), 0x4a2410, { rough: 0.9 })
        m.position.set(k * 0.13, -0.125, 0.55)
        m.rotation.z = k * 1.22
        part(0x4a2410, k * 0.28, -0.075, 0.5, 0.09, 0.09, 0.09, 'orb')
      }
      break
    case 'clown':
      part(0xff2d3c, 0, -0.04, 0.6, 0.27, 0.27, 0.27, 'orb', { rough: 0.15 })
      break
    case 'monocle': {
      const m = w.mesh(g, new T.TorusGeometry(0.19, 0.026, 10, 32), 0xffc933, { metal: 0.9, rough: 0.25 })
      m.position.set(0.21, 0.13, 0.53)
      for (let i = 0; i < 7; i++)
        part(0xffc933, 0.38 + Math.sin(i * 0.5) * 0.05, 0.05 - i * 0.07, 0.45, 0.03, 0.05, 0.03, 'orb', {
          metal: 0.9,
        })
      break
    }
    case 'tie': {
      const s = new T.Shape()
      s.moveTo(-0.05, 0.3)
      for (const [x, y] of [
        [0.05, 0.3],
        [0.08, 0.2],
        [0.13, -0.4],
        [0, -0.56],
        [-0.13, -0.4],
        [-0.08, 0.2],
      ])
        s.lineTo(x, y)
      const m = w.mesh(
        g,
        new T.ExtrudeGeometry(s, { depth: 0.03, bevelSize: 0.01, bevelThickness: 0.01, bevelSegments: 2 }),
        0xd8342b,
        { rough: 0.5 },
      )
      m.position.set(0, -0.02, 0.47)
      m.rotation.x = -0.06
      for (let i = 0; i < 3; i++)
        part(0xffd23f, 0, 0.1 - i * 0.18, 0.52, 0.15 + i * 0.02, 0.035, 0.02).rotation.z = 0.5
      for (const k of [-1, 1]) part(0xffffff, k * 0.13, 0.28, 0.36, 0.22, 0.1, 0.06).rotation.z = k * 0.5
      break
    }
    case 'tutu':
      for (let i = 0; i < 26; i++) {
        const a = (i / 26) * 6.283,
          m = part(
            i % 2 ? 0xff9fce : 0xffc4e1,
            Math.sin(a) * 0.72,
            -0.12 + (i % 2) * 0.07,
            Math.cos(a) * 0.62,
            0.3,
            0.05,
            0.5,
            'orb',
            { rough: 1 },
          )
        m.rotation.set(0.24, a, 0)
      }
      part(0xff5fa2, 0, 0, 0, 1.16, 0.12, 1, 'tube')
      break
    case 'cape': {
      const s = new T.PlaneGeometry(1.5, 1.9, 8, 10),
        p = s.getAttribute('position')
      for (let i = 0; i < p.count; i++) {
        const v = (0.95 - p.getY(i)) / 1.9
        p.setX(i, p.getX(i) * (0.52 + v * 0.7))
        p.setZ(i, Math.sin(p.getX(i) * 9) * 0.08 * v - v * 0.26)
      }
      s.computeVertexNormals()
      const m = w.mesh(
        g,
        s,
        new T.MeshStandardMaterial({ color: 0xd8283c, roughness: 0.6, side: T.DoubleSide }),
      )
      m.position.set(0, -0.68, -0.44)
      for (const k of [-1, 1])
        part(0xffd23f, k * 0.3, 0.27, 0.3, 0.14, 0.14, 0.08, 'orb', { metal: 0.8, rough: 0.3 })
      break
    }
    case 'ring': {
      const m = w.mesh(g, new T.TorusGeometry(0.66, 0.2, 16, 40), 0xffd23f, { rough: 0.25 })
      m.rotation.x = Math.PI / 2 - 0.12
      m.position.y = -0.05
      part(0xffd23f, 0.5, 0.3, 0.6, 0.36, 0.34, 0.34, 'orb', { rough: 0.25 })
      part(0xff8a1f, 0.56, 0.27, 0.8, 0.2, 0.09, 0.16, 'orb', { rough: 0.3 })
      for (const k of [-1, 1])
        part(0x1b1b24, 0.53 + k * 0.09, 0.37, 0.75, 0.06, 0.06, 0.05, 'orb', { rough: 0.1 })
      break
    }
  }
  return g
}
