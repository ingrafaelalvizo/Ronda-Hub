// First person work field: the draped opening, the arm, the film, the pill tray. Local axes of `root` match the
// procedure plane: x right, y away from the surgeon, z out of the skin.
import * as T from 'three'
import type { World } from '../common/stage'
import { Clay, clayMaterial, solid, type ClayMaterial } from './clay'
import { meds } from './data'
import { Hand } from './hands'
import { siteOf, spots, stationOf } from './map'
import {
  along,
  beating,
  bottles,
  cellAt,
  cells,
  drift,
  examSpots,
  lengthOf,
  major,
  plan,
  reach,
  stepOf,
  type Kind,
  type Op,
  type Pt,
  type StepDef,
  type Tool,
} from './proc'

export type Frame = {
  at: T.Vector3
  right: T.Vector3
  up: T.Vector3
  out: T.Vector3
  k: number
  high: number
  back: number
  look: number
  fov: number
}
type PatientLike = {
  x: number
  z: number
  yaw: number
  site: string
  ride: number
  pose: string
  look: number
  scale: number
}
const V = (x: number, y: number, z: number) => new T.Vector3(x, y, z)
const turned = (yaw: number, x: number, z: number) =>
  V(x * Math.cos(yaw) + z * Math.sin(yaw), 0, -x * Math.sin(yaw) + z * Math.cos(yaw))
const tops: Record<string, number> = { theatre: 0.87, xray: 0.815, resus: 0.7, ward: 0.7, exam: 0.74 }
// Plane, camera height, distance and lens for each kind of work.
export function frameOf(op: Op, p: PatientLike | undefined, station: string): Frame {
  const s = stepOf(op) ?? plan(op.kind, op.seed, op.level, op.site).at(-1)!
  if (!p) {
    const st = stationOf(station) ?? spots.broken[station as keyof typeof spots.broken] ?? spots.spawn
    if (op.kind === 'rx') {
      if (s.tag === 'pills')
        return {
          at: V(st.x, 0.99, 0.2),
          right: V(1, 0, 0),
          up: V(0, 0, -1),
          out: V(0, 1, 0),
          k: 0.26,
          high: 0.5,
          back: 0.42,
          look: 0.02,
          fov: 46,
        }
      return {
        at: V(st.x, 1.42, -0.12),
        right: V(1, 0, 0),
        up: V(0, 1, 0),
        out: V(0, 0, 1),
        k: 0.42,
        high: 1.02,
        back: 0,
        look: 0,
        fov: 46,
      }
    }
    // Machines are worked on straight ahead of the player.
    return {
      at: V(st.x, 1.25, st.z - 0.62),
      right: V(1, 0, 0),
      up: V(0, 1, 0),
      out: V(0, 0, 1),
      k: 0.32,
      high: 0.72,
      back: 0.05,
      look: 0,
      fov: 48,
    }
  }
  const site = siteOf(p.site),
    top = p.pose === 'floor' ? 0.02 : p.ride === 2 ? 0.77 : tops[site?.kind ?? 'resus'],
    // The surgeon looks from local +x toward -x, so the head is on the right.
    right = turned(p.yaw, 0, -1),
    up = turned(p.yaw, -1, 0),
    out = V(0, 1, 0),
    body = (x: number, y: number, z: number) => V(p.x, y, p.z).add(turned(p.yaw, x, z))
  if (op.kind === 'rx') {
    // A portable rack and counting tray sit between the doctor and the bed.
    return s.tag === 'pills'
      ? { at: body(0.65, top + 0.45, 0), right, up, out, k: 0.26, high: 0.5, back: 0.42, look: 0.02, fov: 46 }
      : {
          at: body(0.57, top + 0.68, 0),
          right,
          up: V(0, 1, 0),
          out: turned(p.yaw, 1, 0),
          k: 0.42,
          high: 1.02,
          back: 0,
          look: 0,
          fov: 46,
        }
  }
  if (op.kind === 'exam') {
    const face = turned(p.yaw, 1, 0),
      base = p.pose === 'sit' ? 0.84 - 0.91 * p.scale : 0
    if (p.pose === 'sit')
      return {
        at: body(0.34, base + 1.07 * p.scale, 0),
        right,
        up: V(0, 1, 0),
        out: face,
        k: 0.98 * p.scale,
        high: 1.68 * p.scale,
        back: -0.09,
        look: -0.065,
        fov: 56,
      }
    // Lying patients are examined from above, turned so that the head is at the top.
    return {
      at: body(0, top + 0.3, 0.86 * p.scale - 1.07 * p.scale),
      right: turned(p.yaw, 1, 0),
      up: turned(p.yaw, 0, -1),
      out,
      k: 0.98 * p.scale,
      high: 1.68 * p.scale,
      back: 0.12,
      look: -0.065,
      fov: 56,
    }
  }
  const lean = (deg: number) => {
    const q = new T.Quaternion().setFromAxisAngle(right, T.MathUtils.degToRad(deg))
    return { up: up.clone().applyQuaternion(q), out: out.clone().applyQuaternion(q) }
  }
  if (op.kind === 'cpr')
    return {
      at: body(0, top + 0.245 * p.scale, (0.86 - 1.27) * p.scale),
      right,
      up,
      out,
      k: 0.3 * p.scale,
      high: 0.66,
      back: 0.44,
      look: 0.05,
      fov: 54,
    }
  if (op.kind === 'xray') {
    const z = op.site === 'leg' ? 0.86 - 0.45 : op.site === 'toy' ? 0.86 - 1.05 : 0.86 - 1.12,
      x = op.site === 'leg' ? -0.1 : op.site === 'arm' ? 0.2 : 0
    if (s.tag === 'film')
      return {
        at: body(0.35, 1.32, z * p.scale),
        right,
        up: V(0, 1, 0),
        out: turned(p.yaw, 1, 0),
        k: 0.36,
        high: 0.82,
        back: 0,
        look: 0,
        fov: 50,
      }
    return {
      at: body(x, top + 0.26, z * p.scale),
      right,
      up,
      out,
      k: 0.42,
      high: 0.86,
      back: 0.5,
      look: 0,
      fov: 50,
    }
  }
  if (major.includes(op.kind)) {
    const z = (op.kind === 'eye' ? 0.86 - 1.63 : op.kind === 'heart' ? 0.86 - 1.27 : 0.86 - 1.08) * p.scale
    return {
      at: body(0, top + 0.31, z),
      right,
      ...lean(9),
      k: 0.2,
      high: 0.5,
      back: 0.34,
      look: 0.012,
      fov: 37,
    }
  }
  // Arm work happens on a padded rest between the surgeon and the patient.
  return {
    at: body(site?.kind === 'exam' ? 0.66 : 0.52, site?.kind === 'exam' ? 1.08 : top + 0.36, 0),
    right,
    ...lean(20),
    k: 0.21,
    high: 0.52,
    back: 0.35,
    look: 0.03,
    fov: 37,
  }
}
const skinTones = [0xf6cfb2, 0xeebb95, 0xd99e74, 0xb97a50, 0x8f5a3a, 0x6b4230, 0xf3c6a5, 0xc98d62]
const mix = (a: number, b: number, k: number) => new T.Color(a).lerp(new T.Color(b), k).getHex()
// Who is at the table. Sleeves match the scrubs: the doctor's, then the helper's.
type Work = { helpers: boolean; nurse: boolean; tool: number; sleeves: [number, number] }
export class Field {
  readonly root = new T.Group()
  readonly right: Hand
  readonly left: Hand
  readonly mate: Hand
  private parts = new T.Group()
  private key = ''
  private skin = 0xf6cfb2
  private wash?: { tex: T.DataTexture; mesh: T.Mesh }
  private sheets: { g: T.BufferGeometry; base: Float32Array; side: number }[] = []
  private opening = 0
  private refs: Record<string, T.Object3D> = {}
  private lists: Record<string, T.InstancedMesh> = {}
  private film?: { canvas: HTMLCanvasElement; tex: T.CanvasTexture; done: boolean }
  private wet: T.Mesh
  private spin = 0
  private see: ClayMaterial
  private tilt = new T.Quaternion()
  tip = new T.Vector3()
  constructor(
    private w: World,
    private material: ClayMaterial,
  ) {
    w.scene.add(this.root)
    this.root.add(this.parts)
    this.root.visible = false
    this.right = new Hand(w.scene, material)
    this.left = new Hand(w.scene, material, true)
    this.mate = new Hand(w.scene, material)
    this.see = clayMaterial({ opacity: 0.45 })
    this.see.depthWrite = false
    this.wet = new T.Mesh(
      new T.CircleGeometry(1, 40),
      new T.MeshPhysicalMaterial({
        color: 0xc9304c,
        roughness: 0.06,
        transparent: true,
        opacity: 0.9,
        clearcoat: 1,
      }),
    )
    this.wet.visible = false
    this.root.add(this.wet)
  }
  hide() {
    this.root.visible = this.right.root.visible = this.left.root.visible = this.mate.root.visible = false
  }
  private clear() {
    for (const o of [...this.parts.children]) {
      o.traverse((n) => {
        if (n instanceof T.Mesh) {
          n.geometry.dispose()
          for (const m of [n.material].flat() as T.Material[])
            if (m !== this.material && m !== this.see) m.dispose()
          if (n instanceof T.InstancedMesh) n.dispose()
        }
      })
      o.removeFromParent()
    }
    this.wash?.tex.dispose()
    this.film?.tex.dispose()
    this.wash = this.film = undefined
    this.sheets = []
    this.refs = {}
    this.lists = {}
    this.opening = 0
  }
  private add(name: string, draw: (c: Clay) => void, material: T.Material = this.material, shadow = true) {
    const c = new Clay()
    draw(c)
    const m = solid(this.parts, c, material, shadow)
    this.refs[name] = m
    return m
  }
  private many(name: string, g: T.BufferGeometry, color: number, n: number, glow = 0) {
    const m = new T.InstancedMesh(
      g,
      new T.MeshStandardMaterial({ color, roughness: 0.5, emissive: color, emissiveIntensity: glow }),
      n,
    )
    m.count = 0
    m.frustumCulled = false
    m.castShadow = false
    this.parts.add(m)
    this.lists[name] = m
    return m
  }
  private put(
    name: string,
    x: number,
    y: number,
    z: number,
    size: number | [number, number, number] = 1,
    turn = 0,
  ) {
    const m = this.lists[name]
    if (!m || m.count >= m.instanceMatrix.count) return
    const s = typeof size === 'number' ? V(size, size, size) : V(...size)
    m.setMatrixAt(
      m.count++,
      new T.Matrix4().compose(V(x, y, z), new T.Quaternion().setFromAxisAngle(V(0, 0, 1), turn), s),
    )
    m.instanceMatrix.needsUpdate = true
  }
  // ---- Dioramas ----
  private build(op: Op, look: number) {
    this.clear()
    let r = look * 733 + 5
    for (let i = 0; i < 6; i++) r = (Math.imul(r, 1664525) + 1013904223) >>> 0
    this.skin = skinTones[Math.floor((r / 4294967296) * 8) % 8]
    const { kind } = op
    if (kind === 'rx') this.shelf()
    else if (kind === 'eye') {
      this.add('mask', (c) => {
        c.box(0x217787, 0, 0, -0.29, 4, 3, 0.25, { bevel: 0.09 })
        c.ball(this.skin, 0, 0, -0.16, 1.8, 1.34, 0.28)
        c.ball(0xfffaf2, 0, 0, -0.072, 1.23, 0.78, 0.14)
        c.ball(0x2b898b, 0, 0, -0.014, 0.63, 0.63, 0.035)
        c.ball(0x142b43, 0, 0, -0.005, 0.35, 0.35, 0.025)
        c.ball(0xe2ffff, -0.095, 0.081, 0.011, 0.077, 0.077, 0.013)
      })
      this.add('cloud', (c) => c.ball(0xb6cbd6, 0, 0, 0.011, 0.53, 0.43, 0.018))
    } else if (major.includes(kind)) this.belly(op)
    else if (['shot', 'drip', 'stitch', 'cast', 'splinter', 'therapy'].includes(kind)) this.limb(op)
    else if (kind === 'xray') this.xray()
    else if (kind === 'fix' || kind === 'power') this.machine(op)
    this.many('contact', new T.TorusGeometry(1, 0.12, 6, 26), 0x81fff1, 1, 0.95)
    this.many('dash', new T.BoxGeometry(1, 1, 1), 0x2f6fd0, 60, 0.35)
    this.many('goal', new T.TorusGeometry(1, 0.16, 8, 32), 0xffffff, 14, 0.9)
    this.many('dot', new T.SphereGeometry(1, 14, 10), 0x35d08a, 16, 0.9)
    this.many('thread', new T.CapsuleGeometry(1, 1, 4, 8), 0x3d62d8, 24, 0.15)
    this.many('leak', new T.SphereGeometry(1, 16, 12), 0xe0304e, 8, 0.25)
    if (plan(op.kind, op.seed, op.level, op.site).some((s) => s.kind === 'swab')) this.washing(op)
  }
  private washing(op: Op) {
    const s = plan(op.kind, op.seed, op.level, op.site).find((q) => q.kind === 'swab')!
    const tex = new T.DataTexture(new Uint8Array(11 * 7 * 4), 11, 7)
    tex.magFilter = tex.minFilter = T.LinearFilter
    tex.needsUpdate = true
    const g = new T.PlaneGeometry((s.pts[1][0] * 2 * 11) / 9, (s.pts[1][1] * 2 * 7) / 5, 24, 12)
    if (!major.includes(op.kind)) {
      // Lie on the round limb.
      const P = g.getAttribute('position')
      for (let i = 0; i < P.count; i++) P.setZ(i, this.crown(op, P.getY(i) + s.pts[0][1]) + 0.006)
    }
    const m = new T.Mesh(
      g,
      new T.MeshStandardMaterial({
        map: tex,
        transparent: true,
        roughness: 0.12,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
      }),
    )
    m.position.set(s.pts[0][0], s.pts[0][1], major.includes(op.kind) ? 0.012 : 0)
    m.renderOrder = 2
    this.parts.add(m)
    this.wash = { tex, mesh: m }
  }
  // Height of the limb surface at a distance from its middle line.
  private crown(op: Op, y: number) {
    const ry = op.kind === 'splinter' ? 0.25 : op.kind === 'shot' ? 0.4 : 0.31,
      rz = op.kind === 'splinter' ? 0.22 : op.kind === 'shot' ? 0.33 : 0.25
    const u = Math.min(1, Math.abs(y) / ry)
    return rz * (Math.pow(Math.max(0, 1 - u ** 2.6), 1 / 2.6) - 1)
  }
  private limb(op: Op) {
    const skin = this.skin,
      pink = mix(skin, 0xe8604c, 0.24)
    this.add('rest', (c) => {
      c.box(0x3f8fa8, 0, 0, -0.68, 3.1, 1.75, 0.24, { rough: 0.85, bevel: 0.09 })
      c.box(0x9fd8d6, 0, 0, -0.55, 2.7, 1.35, 0.06, { rough: 1, bevel: 0.03 })
      for (let i = 0; i < 7; i++)
        c.box(0xb4e4e0, -1.1 + i * 0.37, 0, -0.52, 0.03, 1.3, 0.02, { rough: 1, bevel: 0.01 })
    })
    const pad = { rough: 0.55, seg: 40 }
    const ring = (x: number, ry: number, rz: number, y = 0, z = -rz) => ({
      at: [x, y, z] as [number, number, number],
      rx: ry,
      rz,
      flat: 2.6,
    })
    const arm = (c: Clay) => {
      if (op.kind === 'splinter') {
        // One finger in close-up, the others curled behind it
        c.loft(
          skin,
          [
            ring(-1.55, 0.3, 0.27),
            ring(-1.0, 0.27, 0.245),
            ring(-0.55, 0.265, 0.235),
            ring(-0.1, 0.25, 0.22),
            ring(0.4, 0.25, 0.22),
            ring(0.7, 0.225, 0.19, 0, -0.205),
            ring(0.86, 0.15, 0.12, 0, -0.2),
            ring(0.92, 0.05, 0.05, 0, -0.2),
          ],
          pad,
        )
        for (const x of [-0.62, -0.58, -0.54]) c.limb(pink, [x, -0.2, -0.05], [x, 0.2, -0.05], 0.012, 0.012)
        c.loft(
          skin,
          [
            ring(-1.55, 0.26, 0.24, 0.56, -0.34),
            ring(-0.7, 0.24, 0.22, 0.56, -0.34),
            ring(-0.35, 0.2, 0.18, 0.55, -0.36),
            ring(-0.22, 0.09, 0.08, 0.55, -0.36),
          ],
          pad,
        )
        c.loft(
          skin,
          [
            ring(-1.55, 0.26, 0.24, -0.56, -0.34),
            ring(-0.8, 0.24, 0.22, -0.56, -0.34),
            ring(-0.5, 0.2, 0.18, -0.55, -0.36),
            ring(-0.38, 0.09, 0.08, -0.55, -0.36),
          ],
          pad,
        )
        return
      }
      if (op.kind === 'shot') {
        c.loft(
          skin,
          [
            ring(-1.7, 0.4, 0.33),
            ring(-0.7, 0.4, 0.33),
            ring(0, 0.41, 0.33),
            ring(0.6, 0.39, 0.32),
            ring(1.1, 0.33, 0.29),
            ring(1.7, 0.31, 0.27),
          ],
          pad,
        )
        c.loft(
          0xf4f1ea,
          [
            ring(-1.75, 0.5, 0.4, 0, -0.36),
            ring(-0.85, 0.47, 0.38, 0, -0.35),
            ring(-0.78, 0.49, 0.4, 0, -0.35),
          ],
          { rough: 1, seg: 32 },
        )
        return
      }
      const leg = (op.kind === 'cast' && op.site === 'leg') || (op.kind === 'therapy' && op.site === 'numb')
      c.loft(
        skin,
        [
          ring(-1.7, 0.36, 0.3),
          ring(-1.1, 0.34, 0.28),
          ring(-0.4, 0.32, 0.255),
          ring(0.2, 0.31, 0.25),
          ring(0.75, 0.26, 0.21),
          ring(1.02, 0.225, 0.17),
        ],
        pad,
      )
      if (leg) {
        c.loft(
          skin,
          [
            ring(0.95, 0.24, 0.2),
            ring(1.15, 0.3, 0.26),
            ring(1.3, 0.26, 0.4, 0, -0.16),
            ring(1.42, 0.2, 0.36, 0, -0.12),
          ],
          pad,
        )
        for (let i = 0; i < 5; i++)
          c.ball(
            skin,
            1.38,
            -0.16 + i * 0.08,
            0.2 - Math.abs(i - 1) * 0.03,
            0.12,
            0.085 + (i ? 0 : 0.03),
            0.13,
            { rough: 0.55 },
          )
      } else {
        c.loft(
          skin,
          [
            ring(0.98, 0.22, 0.165),
            ring(1.1, 0.26, 0.15, 0, -0.155),
            ring(1.35, 0.3, 0.13, 0, -0.15),
            ring(1.55, 0.27, 0.11, 0, -0.15),
          ],
          pad,
        )
        for (let i = 0; i < 4; i++)
          c.limb(skin, [1.5, -0.2 + i * 0.135, -0.13], [1.86, -0.24 + i * 0.16, -0.1], 0.066, 0.055)
        c.limb(skin, [1.12, -0.2, -0.13], [1.4, -0.48, -0.06], 0.075, 0.06)
        c.ball(pink, 1.35, -0.02, -0.03, 0.32, 0.36, 0.05, { rough: 0.7 })
      }
      c.loft(
        0xf4f1ea,
        [
          ring(-1.78, 0.44, 0.38, 0, -0.33),
          ring(-1.22, 0.42, 0.35, 0, -0.31),
          ring(-1.15, 0.44, 0.37, 0, -0.31),
        ],
        { rough: 1, seg: 32 },
      )
    }
    if (op.kind === 'cast') {
      // The skin turns to glass while the bone is being set.
      this.add('glass', arm, this.see, false).renderOrder = 4
      this.add('solid', arm)
      const bone = (c: Clay, dir: number) => {
        c.loft(
          0xfff6df,
          [
            ring(0, 0.075, 0.07, 0, -0.24),
            ring(dir * 0.35, 0.065, 0.06, 0, -0.24),
            ring(dir * 1.0, 0.08, 0.07, 0, -0.24),
            ring(dir * 1.2, 0.12, 0.1, 0, -0.24),
          ],
          { rough: 0.35, glow: 0.45 },
        )
        for (const [y, l] of [
          [-0.05, 0.05],
          [0.0, 0.08],
          [0.045, 0.035],
        ])
          c.cone(0xfff6df, -dir * l * 0.3, y, -0.24, 0.055, 0.1, 0.06, {
            rot: [0, 0, (dir * Math.PI) / 2],
            glow: 0.5,
            sides: 6,
          })
      }
      this.add('boneA', (c) => bone(c, -1), this.material, false)
      this.add('boneB', (c) => bone(c, 1), this.material, false)
      const band = new T.TorusGeometry(1, 0.13, 10, 40)
      band.rotateY(Math.PI / 2)
      this.many('wrapA', band, 0xf3ead8, 26)
      this.many('wrapB', band.clone(), [0xff7f9d, 0x4fb8e8, 0x7dcb6a, 0xffc14f, 0xa98bea][op.seed % 5], 26)
      return
    }
    this.add('arm', arm)
    if (op.kind === 'drip') {
      this.add(
        'veins',
        (c) => {
          const at = plan(op.kind, op.seed, op.level, op.site)[1].pts[0]
          const tone = mix(skin, 0x3b6fc4, 0.42)
          c.wire(
            tone,
            [
              [-1.1, at[1] * 0.4, -0.012],
              [at[0] - 0.35, at[1] - 0.05, -0.018],
              [at[0], at[1], -0.012],
              [at[0] + 0.3, at[1] + 0.06, -0.018],
              [1, 0.02, -0.02],
            ],
            0.02,
            { rough: 0.6 },
            50,
          )
          c.wire(
            tone,
            [
              [-0.9, -0.12, -0.03],
              [-0.1, -0.13, -0.034],
              [0.5, -0.06, -0.02],
              [0.95, 0.0, -0.02],
            ],
            0.013,
            { rough: 0.6 },
            40,
          )
        },
        this.see,
        false,
      )
    }
    if (op.kind === 'splinter') {
      const list = plan(op.kind, op.seed, op.level, op.site).filter((s) => s.kind === 'extract')
      list.forEach((s, i) => {
        this.add('splinter' + i, (c) => {
          c.limb(0x9a6a3a, [0, 0, 0], [0.02, -0.2, -0.1], 0.026, 0.006, { sides: 7, rough: 0.9 })
          c.limb(0x9a6a3a, [0, 0, 0], [-0.025, 0.07, 0.07], 0.027, 0.017, { sides: 7, rough: 0.9 })
          c.limb(0xc79a62, [-0.008, 0.01, 0.022], [-0.03, 0.07, 0.085], 0.011, 0.008, {
            sides: 5,
            rough: 0.9,
          })
        })
        this.add('mark' + i, (c) =>
          c.ball(
            mix(skin, 0xe0484a, 0.55),
            s.pts[0][0],
            s.pts[0][1] - 0.04,
            this.crown(op, s.pts[0][1]) - 0.012,
            0.15,
            0.13,
            0.03,
            { rough: 0.5 },
          ),
        )
      })
    }
    if (op.kind === 'stitch') this.sheetPair(op, 1.2, 0.27, 0.13, (y) => this.crown(op, y) + 0.004)
  }
  // Two skin halves that meet on the incision. Moving their inner edge opens and closes the wound.
  private sheetPair(op: Op, wide: number, tall: number, _gape: number, height: (y: number) => number) {
    const line = this.line(op),
      nx = 44,
      ny = 9,
      edge = line[line.length - 1][0]
    const yAt = (x: number) => {
      if (x <= line[0][0] || x >= edge) return x < 0 ? line[0][1] : line[line.length - 1][1]
      return along(line, ((x - line[0][0]) / (edge - line[0][0])) * lengthOf(line))[1]
    }
    for (const side of [1, -1]) {
      const pos: number[] = [],
        col: number[] = [],
        surf: number[] = [],
        index: number[] = [],
        a = new T.Color(this.skin),
        c = new T.Color()
      for (let j = -3; j <= ny; j++)
        for (let i = 0; i <= nx; i++) {
          const x = -wide + (2 * wide * i) / nx,
            u = Math.max(0, j) / ny,
            y0 = yAt(x),
            y = y0 + side * u ** 1.5 * (tall - side * y0)
          // Negative rows fold down into the opening.
          pos.push(x, y, height(y) + (j < 0 ? j * 0.07 : 0))
          c.copy(a)
          col.push(c.r, c.g, c.b)
          surf.push(j < 0 ? 0.25 : 0.55, 0, 0, 0)
        }
      const w = nx + 1
      for (let j = 0; j < ny + 3; j++)
        for (let i = 0; i < nx; i++) {
          const k = j * w + i
          if (side > 0) index.push(k, k + 1, k + w, k + 1, k + w + 1, k + w)
          else index.push(k, k + w, k + 1, k + 1, k + w, k + w + 1)
        }
      const g = new T.BufferGeometry()
      g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
      g.setAttribute('color', new T.Float32BufferAttribute(col, 3))
      g.setAttribute('surf', new T.Float32BufferAttribute(surf, 4))
      g.setIndex(index)
      g.computeVertexNormals()
      const m = solid(this.parts, g, this.material)
      m.frustumCulled = false
      this.sheets.push({ g, base: new Float32Array(pos), side })
    }
  }
  private line(op: Op): Pt[] {
    const list = plan(op.kind, op.seed, op.level, op.site),
      cut = list.find((s) => s.tag === 'cut')
    if (cut) return cut.pts
    const seam = list.find((s) => s.tag === 'seam')!,
      mid: Pt[] = []
    for (let i = 0; i < seam.pts.length; i += 2)
      mid.push([(seam.pts[i][0] + seam.pts[i + 1][0]) / 2, (seam.pts[i][1] + seam.pts[i + 1][1]) / 2])
    return [[-0.46, mid[0][1]], ...mid, [0.46, mid[mid.length - 1][1]]]
  }
  private spread(open: number) {
    const w = 0.46,
      plain = new T.Color(this.skin),
      pink = new T.Color(mix(this.skin, 0xff6f7d, 0.62)),
      c = new T.Color()
    for (const s of this.sheets) {
      const P = s.g.getAttribute('position') as T.BufferAttribute,
        C = s.g.getAttribute('color') as T.BufferAttribute
      for (let i = 0; i < P.count; i++) {
        const x = s.base[i * 3],
          y = s.base[i * 3 + 1],
          z = s.base[i * 3 + 2],
          u = Math.min(1, Math.abs(x) / w),
          lens = Math.sqrt(Math.max(0, 1 - u ** 2.4)) * open,
          row = Math.floor(i / 45),
          fade = row < 3 ? 1 : Math.exp(-((row - 3) / 9) * 2.6),
          sore = row < 3 ? 0.99 - row * 0.13 : Math.max(0, 0.5 - ((row - 3) / 9) * 5)
        c.copy(plain).lerp(pink, sore * Math.min(1, lens * 60))
        C.setXYZ(i, c.r, c.g, c.b)
        P.setXYZ(
          i,
          x,
          y + s.side * lens * fade,
          z + (row < 3 ? 0 : lens * 0.16 * Math.exp(-(((row - 4) / 2.2) ** 2))),
        )
      }
      P.needsUpdate = C.needsUpdate = true
      s.g.computeVertexNormals()
      // The closed part of the line must not show a crease.
      const N = s.g.getAttribute('normal') as T.BufferAttribute
      for (let i = 3 * 45; i < 4 * 45; i++)
        if (Math.abs(P.getY(i) - s.base[i * 3 + 1]) < 0.004)
          N.setXYZ(i, N.getX(i + 90), N.getY(i + 90), N.getZ(i + 90))
    }
  }
  private belly(op: Op) {
    // Drape with a window
    const shape = new T.Shape(),
      r = (g: T.Path | T.Shape, w: number, h: number, c: number) => {
        g.moveTo(-w + c, -h)
        g.lineTo(w - c, -h)
        g.quadraticCurveTo(w, -h, w, -h + c)
        g.lineTo(w, h - c)
        g.quadraticCurveTo(w, h, w - c, h)
        g.lineTo(-w + c, h)
        g.quadraticCurveTo(-w, h, -w, h - c)
        g.lineTo(-w, -h + c)
        g.quadraticCurveTo(-w, -h, -w + c, -h)
      }
    r(shape, 0.98, 0.66, 0.24)
    const hole = new T.Path()
    r(hole, 0.8, 0.5, 0.2)
    shape.holes.push(hole)
    const hem = new T.ExtrudeGeometry(shape, {
      depth: 0.05,
      bevelSize: 0.02,
      bevelThickness: 0.02,
      bevelSegments: 3,
      curveSegments: 10,
    })
    this.add('drape', (c) => {
      c.mesh(hem, 0x5cc4b6, 0, 0, 0.0, 1, 1, 1, { rough: 0.95 })
      // Cloth falling over the body, with soft folds
      const n = 64,
        rows = 8,
        pos: number[] = [],
        index: number[] = []
      for (let j = 0; j <= rows; j++)
        for (let i = 0; i <= n; i++) {
          const a = (i / n) * Math.PI * 2,
            u = j / rows,
            e = 0.42,
            cx = Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** e,
            cy = Math.sign(Math.sin(a)) * Math.abs(Math.sin(a)) ** e
          pos.push(
            cx * (0.93 + u * 3.2),
            cy * (0.62 + u * 1.0),
            0.03 - u ** 1.7 * (0.5 + 0.55 * Math.abs(cy)) + Math.sin(a * 11 + u * 4) * 0.035 * u,
          )
        }
      for (let j = 0; j < rows; j++)
        for (let i = 0; i < n; i++) {
          const k = j * (n + 1) + i
          index.push(k, k + n + 1, k + 1, k + 1, k + n + 1, k + n + 2)
        }
      const g = new T.BufferGeometry()
      g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
      g.setIndex(index)
      g.computeVertexNormals()
      c.mesh(g, 0x49b3a6, 0, 0, 0, 1, 1, 1, { rough: 0.95 })
      g.dispose()
    })
    hem.dispose()
    this.sheetPair(op, 0.86, 0.56, 0.2, (y) => -0.035 * (y / 0.5) ** 2)
    // The inside: a warm bowl with soft toy organs
    const inside = (c: Clay) => {
      const bowl = new T.SphereGeometry(1, 36, 14, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2)
      bowl.rotateX(Math.PI / 2)
      const I = bowl.index!
      for (let i = 0; i < I.count; i += 3) {
        const a = I.getX(i)
        I.setX(i, I.getX(i + 1))
        I.setX(i + 1, a)
      }
      bowl.computeVertexNormals()
      c.mesh(bowl, 0xe2607a, 0, 0, -0.06, 0.62, 0.42, 0.5, { rough: 0.5, glow: 0.14 })
      bowl.dispose()
      if (op.kind === 'heart') {
        for (const s of [-1, 1]) {
          for (let i = 0; i < 3; i++)
            c.wire(
              0xffe3d2,
              [
                [s * 0.54, 0.24 - i * 0.2, -0.14],
                [s * 0.38, 0.26 - i * 0.2, -0.24],
                [s * 0.26, 0.22 - i * 0.2, -0.4],
              ],
              0.045,
              { rough: 0.4, glow: 0.12 },
            )
          c.ball(0xffa9b8, s * 0.34, 0.02, -0.4, 0.3, 0.5, 0.3, { rough: 0.35, glow: 0.12 })
        }
        return
      }
      const tones = [0xff9fae, 0xffb39a, 0xffa3c0]
      const coil = (y: number, z: number, k: number) => {
        const pts: [number, number, number][] = []
        for (let i = 0; i <= 14; i++)
          pts.push([-0.5 + i * 0.072, y + Math.sin(i * 1.5 + k) * 0.075, z + Math.cos(i * 1.5 + k) * 0.03])
        c.wire(tones[k % 3], pts, 0.066, { rough: 0.28, glow: 0.13 }, 70)
      }
      coil(0.22, -0.37, 0)
      coil(-0.24, -0.37, 1)
      coil(0.05, -0.47, 2)
      coil(-0.1, -0.45, 3)
    }
    this.add('inside', inside, this.material, false)
    if (op.kind === 'heart') {
      this.add(
        'heart',
        (c) => {
          const g = new T.SphereGeometry(1, 40, 30),
            P = g.getAttribute('position')
          for (let i = 0; i < P.count; i++) {
            let x = P.getX(i),
              y = P.getY(i)
            const z = P.getZ(i)
            // Heart outline: a notch on top, a point below
            const notch = Math.exp(-((x / 0.28) ** 2)) * Math.max(0, y)
            y = y * (y > 0 ? 0.92 : 1.18) - notch * 0.36 + Math.abs(x) * 0.16
            x *= y > 0 ? 1.04 : 1 - Math.min(0.62, -y * 0.5)
            P.setXYZ(i, x * 0.25, y * 0.235, z * 0.16)
          }
          g.computeVertexNormals()
          c.mesh(g, 0xf0415c, 0, 0, 0, 1, 1, 1, { rough: 0.22, glow: 0.22 })
          g.dispose()
          c.wire(
            0xff8f9c,
            [
              [-0.1, 0.18, 0.03],
              [-0.12, 0.3, 0.0],
              [-0.04, 0.4, -0.06],
            ],
            0.045,
            { rough: 0.3, glow: 0.12 },
          )
          c.wire(
            0x7fa8f0,
            [
              [0.08, 0.18, 0.03],
              [0.12, 0.31, 0.0],
              [0.24, 0.36, -0.06],
            ],
            0.04,
            { rough: 0.3, glow: 0.12 },
          )
          c.ball(0xffc4c8, -0.12, 0.1, 0.115, 0.09, 0.05, 0.03, {
            rough: 0.1,
            glow: 0.3,
            rot: [0.3, -0.5, 0.6],
          })
        },
        this.material,
        false,
      )
      const crack = plan(op.kind, op.seed, op.level, op.site).find((s) => s.tag === 'crack')!
      this.add(
        'crack',
        (c) =>
          c.wire(
            0x5c0f22,
            crack.pts.map(([x, y]) => [x, y, 0.158 - (x * x + y * y) * 1.6]),
            0.012,
            { rough: 0.9 },
            40,
          ),
        this.material,
        false,
      )
      this.add(
        'glue',
        (c) =>
          c.wire(
            0xffd76a,
            crack.pts.map(([x, y]) => [x, y, 0.166 - (x * x + y * y) * 1.6]),
            0.015,
            { rough: 0.15, glow: 0.7 },
            60,
          ),
        this.material,
        false,
      )
    }
    if (op.kind === 'toy') {
      const what = op.seed % 3
      this.add('toy', (c) => {
        if (what === 0) {
          c.ball(0xffd23c, 0, 0, 0, 0.17, 0.13, 0.12, { rough: 0.25 })
          c.ball(0xffd23c, 0.055, 0.07, 0.03, 0.105, 0.1, 0.1, { rough: 0.25 })
          c.box(0xff8a2c, 0.118, 0.065, 0.035, 0.045, 0.02, 0.05, { bevel: 0.008 })
          c.ball(0x1b1b22, 0.075, 0.09, 0.075, 0.018)
          c.cone(0xffd23c, -0.09, 0.02, 0, 0.06, 0.08, 0.06, { rot: [0, 0, 1] })
        } else if (what === 1) {
          c.box(0xe8483c, 0, 0, 0, 0.21, 0.1, 0.06, { rough: 0.25, bevel: 0.02 })
          c.box(0xbfe6f4, -0.01, 0, 0.045, 0.11, 0.085, 0.05, { rough: 0.1, bevel: 0.018 })
          for (const x of [-0.065, 0.065])
            for (const y of [-0.055, 0.055]) c.tube(0x23262d, x, y, -0.01, 0.055, 0.025, 0.055)
        } else {
          c.ring(0xf5c542, -0.055, 0, 0, 0.045, 0.014, { metal: 0.6, rough: 0.25 })
          c.box(0xf5c542, 0.05, 0, 0, 0.13, 0.022, 0.018, { metal: 0.6, rough: 0.25, bevel: 0.004 })
          for (const x of [0.07, 0.1])
            c.box(0xf5c542, x, -0.025, 0, 0.018, 0.035, 0.018, { metal: 0.6, rough: 0.25, bevel: 0.004 })
        }
      })
      this.add('lane', (c) => this.lane(c, op, 'toy'), this.see, false)
    }
    if (op.kind === 'appendix') {
      this.add(
        'toy',
        (c) => {
          // A grumpy little troublemaker
          c.wire(
            0xff5a4f,
            [
              [0, -0.05, 0],
              [0.012, 0.0, 0.012],
              [-0.006, 0.055, 0.02],
              [0.02, 0.1, 0.022],
            ],
            0.036,
            { rough: 0.25, glow: 0.35 },
            24,
          )
          for (const s of [-1, 1]) {
            c.ball(0xffffff, 0.006 + s * 0.017, 0.07, 0.054, 0.023, 0.027, 0.014)
            c.ball(0x1b1b22, 0.007 + s * 0.016, 0.068, 0.061, 0.011, 0.014, 0.006)
            c.limb(
              0x8f1f24,
              [0.006 + s * 0.007, 0.085, 0.062],
              [0.006 + s * 0.028, 0.096, 0.056],
              0.0038,
              0.0038,
            )
          }
          c.wire(
            0x8f1f24,
            [
              [-0.008, 0.04, 0.055],
              [0.006, 0.047, 0.058],
              [0.02, 0.04, 0.055],
            ],
            0.0036,
          )
        },
        this.material,
        false,
      )
      this.add('lane', (c) => this.lane(c, op, 'appendix'), this.see, false)
    }
    for (const [k, side] of [
      ['hookA', 1],
      ['hookB', -1],
    ] as const)
      this.add(k, (c) => {
        const look = { metal: 0.6, rough: 0.3, bevel: 0.006 }
        c.box(0xf2f5f7, 0, 0, -0.04, 0.12, 0.012, 0.12, look)
        c.box(0xf2f5f7, 0, side * 0.04, 0.022, 0.12, 0.08, 0.012, look)
        c.limb(0xf2f5f7, [0, side * 0.07, 0.026], [0, side * 0.42, 0.075], 0.014, 0.014, look)
      })
  }
  private lane(c: Clay, op: Op, tag: string) {
    const s = plan(op.kind, op.seed, op.level, op.site).find((q) => q.tag === tag)!,
      w = reach({ ...op, wet: 0, pull: 0, dark: false }, s)
    for (const side of [-1, 1]) {
      const pts: [number, number, number][] = []
      s.pts.forEach((p, i) => {
        const q = s.pts[Math.min(s.pts.length - 1, i + 1)],
          o = s.pts[Math.max(0, i - 1)],
          l = Math.hypot(q[0] - o[0], q[1] - o[1])
        pts.push([
          p[0] - (side * (q[1] - o[1]) * (w + 0.055)) / l,
          p[1] + (side * (q[0] - o[0]) * (w + 0.055)) / l,
          0.02,
        ])
      })
      c.wire(0xffe9a8, pts, 0.012, { glow: 1.1 }, 50)
    }
  }
  private xray() {
    this.add(
      'beam',
      (c) => {
        c.box(0xfff2b4, 0, 0, 0, 0.62, 0.46, 0.006, { glow: 0.5, bevel: 0 })
      },
      this.see,
      false,
    )
    this.add(
      'cross',
      (c) => {
        c.box(0x23303c, 0, 0, 0.006, 0.62, 0.008, 0.002, { bevel: 0 })
        c.box(0x23303c, 0, 0, 0.006, 0.008, 0.46, 0.002, { bevel: 0 })
        for (const [x, y, w, h] of [
          [0, 0.23, 0.62, 0.012],
          [0, -0.23, 0.62, 0.012],
          [0.31, 0, 0.012, 0.46],
          [-0.31, 0, 0.012, 0.46],
        ])
          c.box(0xffc93c, x, y, 0.006, w, h, 0.004, { glow: 1.2, bevel: 0 })
      },
      this.material,
      false,
    )
    this.add('viewer', (c) => {
      c.box(0x2d3644, 0, 0, -0.07, 2.5, 1.62, 0.1, { rough: 0.4, bevel: 0.04 })
      c.box(0xeef4f8, 0, -0.95, -0.07, 0.5, 0.35, 0.06, { rough: 0.4 })
    }).visible = false
    const canvas = document.createElement('canvas')
    canvas.width = 1024
    canvas.height = 640
    const tex = new T.CanvasTexture(canvas)
    tex.colorSpace = T.SRGBColorSpace
    const m = new T.Mesh(
      new T.PlaneGeometry(2.36, 1.475),
      new T.MeshBasicMaterial({ map: tex, toneMapped: false }),
    )
    m.visible = false
    this.parts.add(m)
    this.refs.film = m
    this.film = { canvas, tex, done: false }
  }
  private expose(op: Op) {
    const f = this.film!,
      g = f.canvas.getContext('2d')!,
      crack = plan(op.kind, op.seed, op.level, op.site)[2].pts[0]
    const X = (x: number) => 512 + x * (1024 / 2.36),
      Y = (y: number) => 320 - y * (1024 / 2.36)
    let seed = op.seed * 31 + 7
    const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647
    g.filter = 'none'
    g.fillStyle = '#050a10'
    g.fillRect(0, 0, 1024, 640)
    g.save()
    g.filter = `blur(${(1.4 + op.blur * 9).toFixed(1)}px)`
    const flesh = g.createLinearGradient(0, 120, 0, 520)
    flesh.addColorStop(0, '#0a141d')
    flesh.addColorStop(0.5, '#28465a')
    flesh.addColorStop(1, '#0a141d')
    g.lineCap = 'round'
    g.lineJoin = 'round'
    // Bone with a dense rim and soft marrow
    const bone = (pts: [number, number][], w0: number, w1: number) => {
      for (const [k, color] of [
        [1, '#c9e6f2'],
        [0.7, '#8fb6c9'],
        [0.36, '#6e97ad'],
      ] as const)
        for (let i = 0; i < pts.length - 1; i++) {
          g.strokeStyle = color
          g.lineWidth = (w0 + ((w1 - w0) * i) / pts.length) * k
          g.beginPath()
          g.moveTo(...pts[i])
          g.lineTo(...pts[i + 1])
          g.stroke()
        }
    }
    const knob = (x: number, y: number, a: number, b: number) => {
      const q = g.createRadialGradient(x, y, 2, x, y, a)
      q.addColorStop(0, '#7fa9bd')
      q.addColorStop(0.72, '#9cc3d4')
      q.addColorStop(0.93, '#d5eef7')
      q.addColorStop(1, '#d5eef700')
      g.fillStyle = q
      g.beginPath()
      g.ellipse(x, y, a, b, 0, 0, 7)
      g.fill()
    }
    if (op.site === 'toy') {
      g.fillStyle = '#1b3342'
      g.beginPath()
      g.ellipse(512, 330, 440, 300, 0, 0, 7)
      g.fill()
      for (let i = 0; i < 6; i++) knob(512 + (i - 2.5) * 0, 40 + i * 112, 62, 44)
      for (const s of [-1, 1])
        for (let i = 0; i < 3; i++) {
          g.strokeStyle = '#6f97ab'
          g.lineWidth = 24
          g.beginPath()
          g.moveTo(512 + s * 60, 40 + i * 80)
          g.quadraticCurveTo(512 + s * 330, 10 + i * 84, 512 + s * 400, 150 + i * 84)
          g.stroke()
        }
      knob(290, 610, 150, 90)
      knob(734, 610, 150, 90)
      g.filter = `blur(${(0.6 + op.blur * 5).toFixed(1)}px)`
      g.fillStyle = '#f4fdff'
      g.strokeStyle = '#f4fdff'
      g.translate(X(crack[0]), Y(crack[1]))
      g.scale(1.15, 1.15)
      const what = op.seed % 3
      g.beginPath()
      if (what === 0) {
        g.ellipse(-4, 12, 34, 22, 0, 0, 7)
        g.arc(20, -14, 19, 0, 7)
        g.rect(36, -16, 18, 8)
        g.fill()
      } else if (what === 1) {
        g.roundRect(-40, -8, 80, 24, 8)
        g.roundRect(-20, -24, 40, 20, 8)
        g.arc(-22, 20, 10, 0, 7)
        g.arc(22, 20, 10, 0, 7)
        g.fill()
      } else {
        g.lineWidth = 10
        g.arc(-22, 0, 16, 0, 7)
        g.moveTo(-6, 0)
        g.lineTo(42, 0)
        g.moveTo(32, 0)
        g.lineTo(32, 14)
        g.moveTo(42, 0)
        g.lineTo(42, 14)
        g.stroke()
      }
    } else {
      const leg = op.site === 'leg'
      g.fillStyle = flesh
      g.fillRect(0, leg ? 130 : 160, 1024, leg ? 400 : 340)
      const cx = X(crack[0]),
        cy = Y(crack[1]),
        jog = 9 + r() * 5
      const main = (y: number, w: number, broken: boolean) => {
        if (!broken)
          return bone(
            [
              [90, y],
              [340, y - 4],
              [680, y - 4],
              [930, y],
            ],
            w,
            w,
          )
        g.save()
        g.beginPath()
        g.rect(0, 0, cx, 640)
        g.clip()
        bone(
          [
            [70, y],
            [cx + 60, y],
          ],
          w,
          w,
        )
        g.restore()
        g.save()
        g.beginPath()
        g.rect(cx, 0, 1024, 640)
        g.clip()
        bone(
          [
            [cx - 60, y + jog],
            [954, y + 3],
          ],
          w,
          w,
        )
        g.restore()
        // The break itself: a dark zigzag through both edges
        g.strokeStyle = '#0c1a26'
        g.lineWidth = 7
        g.beginPath()
        g.moveTo(cx - 9, y - w * 0.62)
        g.lineTo(cx + 9, y - w * 0.2)
        g.lineTo(cx - 8, y + w * 0.16)
        g.lineTo(cx + 7, y + w * 0.72)
        g.stroke()
      }
      main(cy, leg ? 92 : 70, true)
      main(cy + (leg ? 118 : 104), leg ? 40 : 52, false)
      knob(60, cy + 20, 110, 96)
      knob(66, cy + 100, 70, 62)
      knob(968, cy + 24, 96, 88)
      // Harmless look-alikes: faint vessels and growth lines
      g.strokeStyle = '#3d6479'
      g.lineWidth = 2.5
      for (let i = 0; i < 3; i++) {
        const x = 200 + r() * 620
        if (Math.abs(x - cx) < 90) continue
        g.beginPath()
        g.moveTo(x, cy - 24)
        g.quadraticCurveTo(x + 14, cy, x + 4, cy + 24)
        g.stroke()
      }
    }
    g.restore()
    // Grain and labels
    const img = g.getImageData(0, 0, 1024, 640)
    for (let i = 0; i < img.data.length; i += 4) {
      const n = (Math.random() - 0.5) * 16
      img.data[i] += n
      img.data[i + 1] += n
      img.data[i + 2] += n
    }
    g.putImageData(img, 0, 0)
    g.fillStyle = '#bfe6f4'
    g.font = '700 26px "Space Grotesk Variable", monospace'
    g.fillText('L', 34, 48)
    g.fillText('ST. WOBBLE', 830, 606)
    f.tex.needsUpdate = true
    f.done = true
  }
  private shelf() {
    this.add('rack', (c) => {
      c.box(0xf4efe4, 0, 0.08, -0.32, 2.5, 1.34, 0.05, { rough: 0.8, bevel: 0.01 })
      for (const y of [0.13, -0.43])
        c.box(0xc99f6d, 0, y, -0.13, 2.5, 0.05, 0.38, { rough: 0.5, bevel: 0.015 })
      for (const x of [-1.25, 1.25])
        c.box(0xc99f6d, x, 0.05, -0.13, 0.05, 1.4, 0.38, { rough: 0.5, bevel: 0.015 })
    })
    bottles.forEach(([x, y], i) => {
      const color = meds[i].color
      this.add('bottle' + i, (c) => {
        c.tube(color, 0, -0.02, 0, 0.26, 0.3, 0.26, { rough: 0.18 })
        c.dome(color, 0, 0.13, 0, 0.26, 0.12, 0.26, { rough: 0.18 })
        c.tube(0xffffff, 0, 0.215, 0, 0.2, 0.07, 0.2, { rough: 0.5 })
      })
      const canvas = document.createElement('canvas')
      canvas.width = 256
      canvas.height = 128
      const g = canvas.getContext('2d')!
      g.fillStyle = '#fffdf6'
      g.fillRect(0, 0, 256, 128)
      g.fillStyle = '#' + color.toString(16).padStart(6, '0')
      g.fillRect(0, 0, 256, 14)
      g.fillStyle = '#1f2c36'
      g.textAlign = 'center'
      let size = 54
      do g.font = `800 ${size--}px "Outfit Variable", sans-serif`
      while (g.measureText(meds[i].name).width > 205)
      g.fillText(meds[i].name, 128, 74)
      size = 28
      do g.font = `600 ${size--}px "Outfit Variable", sans-serif`
      while (g.measureText(meds[i].use).width > 212)
      g.fillText(meds[i].use, 128, 110)
      const tex = new T.CanvasTexture(canvas)
      tex.colorSpace = T.SRGBColorSpace
      tex.anisotropy = 8
      const label = new T.Mesh(
        new T.CylinderGeometry(0.132, 0.132, 0.19, 24, 1, true, -0.82, 1.64),
        new T.MeshStandardMaterial({ map: tex, roughness: 0.8 }),
      )
      label.position.y = -0.03
      this.refs['bottle' + i].add(label)
      this.refs['bottle' + i].position.set(x, y - 0.03, 0)
    })
    this.add('tray', (c) => {
      c.box(0x5fb8a8, 0, 0, -0.06, 2.0, 1.15, 0.05, { rough: 0.5, bevel: 0.03 })
      for (const [x, y, w, h] of [
        [0, 0.56, 2, 0.05],
        [0, -0.56, 2, 0.05],
        [0.98, 0, 0.05, 1.15],
        [-0.98, 0, 0.05, 1.15],
      ])
        c.box(0x4aa090, x, y, 0, w, h, 0.12, { rough: 0.5, bevel: 0.02 })
    }).visible = false
    this.add('pills', () => {}, this.material)
    const pill = new T.CapsuleGeometry(0.045, 0.085, 6, 14)
    pill.rotateZ(Math.PI / 2)
    this.many('pill', pill, 0xffffff, 10, 0.05).castShadow = true
  }
  private machine(op: Op) {
    this.add('box', (c) => {
      c.box(op.kind === 'power' ? 0xe7a53b : 0xdfe7ea, 0, -0.02, -0.16, 2.1, 1.3, 0.28, {
        rough: 0.45,
        bevel: 0.06,
      })
      c.box(0x26303c, 0, 0.12, -0.012, 1.8, 0.42, 0.03, { rough: 0.3, bevel: 0.02 })
      for (const x of [-0.94, 0.94])
        for (const y of [-0.56, 0.52])
          c.tube(0x8fa2aa, x, y, -0.01, 0.07, 0.03, 0.07, {
            rot: [Math.PI / 2, 0, 0],
            metal: 0.8,
            rough: 0.3,
          })
      for (let i = 0; i < 3; i++)
        c.tube(0x8fa2aa, -0.4 + i * 0.4, -0.36, 0.0, 0.2, 0.05, 0.2, {
          rot: [Math.PI / 2, 0, 0],
          sides: 6,
          metal: 0.8,
          rough: 0.3,
        })
      for (let i = 0; i < 6; i++) c.box(0x26303c, 0.62, -0.26 - i * 0.045, -0.005, 0.36, 0.018, 0.02)
    })
    this.add(
      'zone',
      (c) => c.box(0x35d08a, 0, 0, 0.02, 1, 0.34, 0.02, { glow: 0.9, bevel: 0 }),
      this.material,
      false,
    )
    this.add(
      'marker',
      (c) => c.box(0xffffff, 0, 0, 0.045, 0.035, 0.44, 0.03, { glow: 1.6, bevel: 0.01 }),
      this.material,
      false,
    )
  }
  // ---- Every frame ----
  update(op: Op, f: Frame, look: number, dt: number, t: number, o: Work) {
    const key = [op.kind, op.seed, op.level, op.site, look].join()
    if (key !== this.key) {
      this.key = key
      this.build(op, look)
    }
    const s = stepOf(op)
    this.right.wear(o.sleeves[0])
    this.left.wear(o.sleeves[0])
    this.mate.wear(o.sleeves[1])
    this.root.visible = true
    this.root.position.copy(f.at)
    this.root.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(f.right, f.up, f.out))
    this.root.scale.setScalar(f.k)
    const [mx, my] = drift(op)
    this.parts.position.set(mx, my, 0)
    for (const k in this.lists) this.lists[k].count = 0
    if (this.refs.cloud) this.refs.cloud.scale.setScalar(op.at < 2 ? 1 : op.at === 2 ? 1 - op.p : 0)
    if (s) this.dress(op, s, dt, t)
    if (op.kind === 'exam' && s && op.a[o.tool] < 1) {
      const points =
        [
          [examSpots.chest[s.pts[0][0]]],
          [examSpots.temp],
          examSpots.reflex,
          examSpots.eyes,
          Object.values(examSpots.touch).slice(0, 6),
        ][o.tool] ?? []
      points.forEach(([x, y], i) => {
        if (o.tool < 3 || op.a[6 + i] < 1) this.put('goal', x, y, 0.015, o.tool === 3 ? 0.033 : 0.067)
      })
    }
    this.hands(op, s, f, dt, t, o)
  }
  private dress(op: Op, s: StepDef, dt: number, t: number) {
    const list = plan(op.kind, op.seed, op.level, op.site),
      a = op.a,
      pulse = 0.5 + 0.5 * Math.sin(t * 5),
      isMajor = major.includes(op.kind)
    // Antiseptic
    if (this.wash) {
      const data = this.wash.tex.image.data as Uint8Array,
        done = op.at > list.findIndex((q) => q.kind === 'swab'),
        white = op.kind === 'cast'
      // One clear texel all around keeps the edge soft.
      for (let i = 0; i < 77; i++) {
        const cx = (i % 11) - 1,
          cy = Math.floor(i / 11) - 1,
          inside = cx >= 0 && cx < 9 && cy >= 0 && cy < 5,
          to = !inside
            ? 0
            : done
              ? this.sheets.length
                ? 0
                : 50
              : s.kind === 'swab' && a[cy * 9 + cx]
                ? 135
                : 0
        data[i * 4] = white ? 255 : 240
        data[i * 4 + 1] = white ? 255 : 164
        data[i * 4 + 2] = white ? 255 : 60
        data[i * 4 + 3] += Math.round((to - data[i * 4 + 3]) * Math.min(1, dt * 10))
      }
      this.wash.tex.needsUpdate = true
      this.wash.mesh.visible = !(white && op.at < 3)
      if (s.kind === 'swab')
        for (let i = 0; i < cells; i++) {
          if (a[i]) continue
          const p = cellAt(s, i)
          this.put(
            'dash',
            p[0],
            p[1],
            (isMajor ? 0 : this.crown(op, p[1])) + 0.02,
            [0.018, 0.018, 0.006],
            0.78,
          )
        }
    }
    const color = (name: string, hex: number) => {
      const m = this.lists[name].material as T.MeshStandardMaterial
      m.color.setHex(hex)
      m.emissive.setHex(hex)
    }
    const height = (x: number, y: number) => this.contactHeight(op, x, y)
    if (s.kind === 'trace' && !['wrap', 'plaster'].includes(s.tag ?? '')) {
      const l = lengthOf(s.pts),
        n = Math.round(l / 0.045)
      color('dash', s.tag === 'crack' ? 0xffd76a : s.open ? 0xffe9a8 : 0x3a63d8)
      for (let i = 0; i <= n; i++) {
        const d = (l * i) / n
        if (d < (a[0] ?? 0)) continue
        const p = along(s.pts, d),
          q = along(s.pts, Math.min(l, d + 0.01))
        this.put(
          'dash',
          p[0],
          p[1],
          height(p[0], p[1]),
          [0.026, 0.011, 0.006],
          Math.atan2(q[1] - p[1], q[0] - p[0]),
        )
      }
      const p = along(s.pts, a[0] ?? 0)
      color('goal', a[1] ? 0x35d08a : 0xffffff)
      this.put('goal', p[0], p[1], height(p[0], p[1]) + 0.01, 0.045 + pulse * 0.008)
    }
    if (s.kind === 'dots' || s.kind === 'hold') {
      color('goal', 0xffffff)
      s.pts.forEach((p, i) => {
        if (s.kind === 'dots' && a[i]) return
        const z = s.tag === 'jab' || s.tag === 'neck' ? 0.02 : height(p[0], p[1])
        this.put('goal', p[0], p[1], z + 0.02, (s.kind === 'hold' ? s.r * 0.8 : 0.055) + pulse * 0.012)
      })
    }
    if (s.tag === 'leaks')
      s.pts.forEach((p, i) => {
        if (a[i]) this.put('thread', p[0], p[1], 0.02, [0.014, 0.05, 0.014], 0.6 + i)
        else {
          this.put('leak', p[0], p[1], -0.02, 0.035 + 0.02 * beating(op.t))
          if (beating(op.t) > 0.85 && Math.random() < 0.35) {
            const at = this.world(p[0], p[1], 0.03)
            this.w.fx.emit(at.x, at.y, at.z, {
              sprite: 'drop',
              n: 2,
              color: 0xf04a66,
              size: 0.012,
              life: 0.35,
              speed: 0.55,
              spread: 0.3,
              gravity: 3.5,
              alpha: 0.95,
            })
          }
        }
      })
    // Stitches: the active one and the finished ones
    const seams = list.map((q, i) => ({ q, i })).filter(({ q, i }) => q.kind === 'suture' && i <= op.at)
    for (const { q, i } of seams) {
      if (q.tag === 'mend' && op.at > i + 1) continue
      const n = i < op.at ? q.n : (a[0] ?? 0)
      for (let k = 0; k < q.pts.length / 2; k++) {
        const [x0, y0] = q.pts[k * 2],
          [x1, y1] = q.pts[k * 2 + 1],
          z = q.tag === 'mend' ? 0.06 : isMajor ? 0.022 : this.crown(op, y0) + 0.03
        if (k < n)
          this.put(
            'thread',
            (x0 + x1) / 2,
            (y0 + y1) / 2,
            z,
            [0.008, Math.hypot(x1 - x0, y1 - y0) * 0.42, 0.012],
            Math.atan2(y1 - y0, x1 - x0) + Math.PI / 2,
          )
        if (i === op.at && k === (a[0] ?? 0)) {
          color('dot', 0x35d08a)
          this.put('dot', ...((a[1] ? [x1, y1] : [x0, y0]) as Pt), z + 0.012, 0.02 + pulse * 0.007)
          color('goal', 0xffffff)
          this.put('goal', ...((a[1] ? [x1, y1] : [x0, y0]) as Pt), z + 0.012, 0.045 + pulse * 0.008)
          this.put('goal', ...((a[1] ? [x0, y0] : [x1, y1]) as Pt), z + 0.008, 0.028)
          if (a[1])
            this.put(
              'thread',
              (x0 + op.x - this.parts.position.x) / 2,
              (y0 + op.y - this.parts.position.y) / 2,
              z + 0.02,
              [0.006, Math.hypot(op.x - x0, op.y - y0) * 0.45, 0.006],
              Math.atan2(op.y - y0, op.x - x0) + Math.PI / 2,
            )
        }
        if (i === op.at && k > (a[0] ?? 0)) {
          this.put('goal', x0, y0, z + 0.006, 0.02)
          this.put('goal', x1, y1, z + 0.006, 0.02)
        }
      }
    }
    // Opening
    if (this.sheets.length) {
      const cut = list.findIndex((q) => q.tag === 'cut'),
        seam = list.findIndex((q) => q.tag === 'seam'),
        wide = isMajor ? 0.27 + op.pull * 0.05 : 0.075
      let open = isMajor ? (op.at > cut ? wide : op.at === cut ? 0.012 * Math.min(1, op.p * 4) : 0) : wide
      if (op.at === seam) open *= 1 - (a[0] ?? 0) / s.n
      if (op.at > seam) open = 0
      const before = this.opening
      this.opening += (open - this.opening) * Math.min(1, dt * 6)
      if (Math.abs(before - this.opening) > 1e-5 || !before) this.spread(Math.max(0.0004, this.opening))
      const inside = this.opening > 0.03
      for (const k of ['inside', 'heart', 'toy']) if (this.refs[k]) this.refs[k].visible = inside
      for (const [k, side] of [
        ['hookA', 1],
        ['hookB', -1],
      ] as const) {
        const g = this.refs[k]
        if (!g) continue
        g.visible = inside && op.at < seam
        g.position.set(-0.24, side * this.opening * 0.8, 0.01)
      }
      this.wet.visible = isMajor && inside && op.wet > 0.03
      if (this.wet.visible) {
        this.wet.scale.set(0.3 + op.wet * 0.2, 0.14 + op.wet * 0.14, 1)
        this.wet.position.set(this.parts.position.x, this.parts.position.y - 0.02, -0.42 + op.wet * 0.4)
      }
    } else this.wet.visible = false
    // Heart
    if (this.refs.heart) {
      const live = op.at < 5 || op.at > 5 || (a[0] ?? 0) > 0,
        b = live ? beating(op.t) : 0
      this.refs.heart.position.set(0, 0, -0.12)
      this.refs.heart.scale.set(1 + b * 0.07, 1 + b * 0.09, 1 + b * 0.12)
      const show = this.refs.heart.visible
      const glue = this.refs.glue as T.Mesh,
        n = glue.geometry.index!.count
      const done = op.at > 3 ? 1 : op.at === 3 ? op.p : 0
      glue.visible = show && done > 0
      glue.geometry.setDrawRange(0, Math.floor((n * done) / 3) * 3)
      this.refs.crack.visible = show && op.at <= 3
      this.refs.glue.position.z = this.refs.crack.position.z = -0.12 + b * 0.02
    }
    // Things that come out
    if (this.refs.toy) {
      const at = list.findIndex((q) => q.kind === 'extract'),
        g = this.refs.toy
      g.visible &&= op.at <= at
      const home = list[at].pts[0]
      if (op.at === at && a.length)
        g.position.set(a[2], a[3], a[0] ? 0.1 : -0.08 + Math.min(0.12, a[1] * 0.3))
      else g.position.set(home[0], home[1], -0.12)
      g.rotation.z = Math.sin(t * 3) * 0.05
      this.refs.lane.visible = op.at === at
      if (op.at === at && !a[0])
        this.put('goal', g.position.x, g.position.y, g.position.z + 0.1, 0.085 + pulse * 0.012)
      if (op.at === at) {
        const end = list[at].pts.at(-1)!
        color('dot', 0x35d08a)
        this.put('dot', end[0], end[1], 0.03, 0.03 + pulse * 0.01)
      }
    }
    for (let i = 0; this.refs['splinter' + i]; i++) {
      const at = list.findIndex((q) => q.kind === 'extract' && q.n === i),
        g = this.refs['splinter' + i],
        q = list[at]
      g.visible = op.at <= at
      const here = op.at === at && a.length
      const x = here ? a[2] : q.pts[0][0],
        y = here ? a[3] : q.pts[0][1]
      g.position.set(x, y, this.crown(op, q.pts[0][1]) + 0.03 + (here ? Math.min(0.15, a[1] * 0.35) : 0))
      if (op.at === at && !a[0])
        this.put('goal', x - 0.02, y + 0.06, g.position.z + 0.08, 0.06 + pulse * 0.01)
      if (op.at === at) {
        color('dot', 0x35d08a)
        const end = q.pts.at(-1)!
        this.put('dot', end[0], end[1], 0.02, 0.025 + pulse * 0.01)
      }
    }
    // Needle work
    if (['angle', 'push', 'plunge', 'vein'].includes(s.kind)) {
      const p = s.pts[0],
        z = this.crown(op, p[1]) + 0.02
      if (s.kind === 'vein') {
        const found = a[0] ?? 0
        color('goal', found > 0.8 ? 0x35d08a : 0x6fa8ff)
        if (found > 0.05) this.put('goal', p[0], p[1], z, 0.05 + found * 0.03 * (0.6 + beating(op.t) * 0.7))
      } else {
        color('goal', 0xffffff)
        this.put('goal', p[0], p[1], z, 0.05)
      }
    }
    // Bones and plaster
    if (this.refs.boneB) {
      const setting = op.at === 0,
        b = this.refs.boneB
      this.refs.glass.visible = this.refs.boneA.visible = b.visible = setting
      this.refs.solid.visible = !setting
      if (setting) {
        b.position.set(a.length ? a[0] + 0.01 : s.pts[0][0], a.length ? a[1] : s.pts[0][1], 0)
        b.rotation.z = (a.length ? a[1] : s.pts[0][1]) * 0.5
        color('goal', a[2] > 0 ? 0x35d08a : 0xffffff)
        if (!a[3]) this.put('goal', 0.45, b.position.y, 0.03, 0.13 + pulse * 0.02)
      }
      for (const [name, tag, at] of [
        ['wrapA', 'wrap', 1],
        ['wrapB', 'plaster', 2],
      ] as const) {
        const f = op.at > at ? 1 : op.at === at ? Math.min(1, op.p) : 0,
          n = Math.round(f * 24)
        for (let i = 0; i < n; i++) {
          const u = tag === 'plaster' ? 1 - i / 23 : i / 23,
            grow = at === 2 ? 1.09 : 1.03
          this.put(name, -0.58 + u * 1.16, 0, -0.27, [
            0.5,
            (0.335 - u * 0.05) * grow,
            (0.275 - u * 0.04) * grow,
          ])
        }
      }
      if (s.tag === 'wrap' || s.tag === 'plaster') {
        const p = along(s.pts, a[0] ?? 0),
          n = along(s.pts, (a[0] ?? 0) + 0.16)
        color('goal', a[1] ? 0x35d08a : 0xffffff)
        this.put('goal', p[0], p[1], 0.07, 0.09 + pulse * 0.01)
        color('dot', 0x35d08a)
        this.put('dot', n[0], n[1], 0.07, 0.026)
        color('dash', 0x3a63d8)
        const l = lengthOf(s.pts)
        for (let i = 0; i < 58; i++) {
          const d = (l * i) / 57
          if (d < (a[0] ?? 0)) continue
          const q = along(s.pts, d)
          this.put('dash', q[0], q[1], 0.06, [0.014, 0.014, 0.006])
        }
      }
    }
    // X-ray
    if (this.film) {
      const show = s.tag === 'film'
      if (show && !this.film.done) this.expose(op)
      this.refs.film.visible = this.refs.viewer.visible = show
      this.refs.beam.visible = this.refs.cross.visible = !show
      if (!show) {
        const x = s.kind === 'aim' ? (a[0] ?? -0.7) : s.pts[0][0],
          y = s.kind === 'aim' ? (a[1] ?? 0.42) : s.pts[0][1]
        this.refs.beam.position.set(x, y, 0)
        this.refs.cross.position.set(x, y, 0)
        color('goal', s.kind === 'expose' ? 0x35d08a : 0xffffff)
        this.put('goal', s.pts[0][0], s.pts[0][1], 0.02, 0.1 + pulse * 0.015)
      }
    }
    // Pharmacy
    if (this.refs.tray) {
      const pour = s.tag === 'pills'
      this.refs.rack.visible = !pour
      this.refs.tray.visible = pour
      for (let i = 0; i < 10; i++) {
        const b = this.refs['bottle' + i],
          near = !pour && Math.abs(op.x - bottles[i][0]) < 0.17 && Math.abs(op.y - bottles[i][1]) < 0.2
        b.visible = !pour
        b.scale.setScalar(b.scale.x + ((near ? 1.12 : 1) - b.scale.x) * Math.min(1, dt * 14))
        b.position.z = (b.scale.x - 1) * 0.8
      }
      if (pour) {
        color('pill', meds[Math.max(0, op.pick)].color)
        for (let i = 0; i < (a[0] ?? 0); i++)
          this.put(
            'pill',
            -0.55 + (i % 4) * 0.36,
            0.12 - Math.floor(i / 4) * 0.34,
            0.02,
            1,
            Math.sin(i * 12.9) * 1.4,
          )
      }
    }
    // Machines
    if (this.refs.marker) {
      const u = 0.82
      this.refs.marker.position.set(-u + this.spin * 2 * u, 0.12, 0)
      this.refs.zone.position.set(-u + this.mid * 2 * u, 0.12, 0)
      this.refs.zone.scale.x = this.span * 2 * u
    }
  }
  mid = 0.5
  span = 0.2
  // Gauge values of the timing step, shared with the HUD.
  gauge(at: number, mid: number, span: number) {
    this.spin = at
    this.mid = mid
    this.span = span
  }
  world(x: number, y: number, z = 0) {
    return this.root.localToWorld(V(x + this.parts.position.x, y + this.parts.position.y, z))
  }
  private basis(f: Frame, turn: number, lift: number, aide = false) {
    // Hand space to world: fingers point away from the player, the back of the hand faces the camera.
    const m = new T.Matrix4().makeBasis(
      aide ? f.right.clone().negate() : f.right,
      aide ? f.up.clone().negate() : f.up,
      f.out,
    )
    return new T.Quaternion()
      .setFromRotationMatrix(m)
      .multiply(new T.Quaternion().setFromEuler(new T.Euler(0, 0, turn)))
      .multiply(new T.Quaternion().setFromEuler(new T.Euler(lift, 0, 0)))
  }
  // Shared by the pointer ray, the rendered guide and the instrument tip.
  contactHeight(op: Op, x: number, y: number) {
    const s = stepOf(op)
    if (!s) return 0
    if (op.kind === 'heart' && s.tag === 'crack') return 0.08 - (x * x + y * y) * 1.6
    if (s.tag === 'mend') return 0.06
    if (major.includes(op.kind)) return 0.03
    if (['shot', 'drip', 'stitch', 'splinter', 'cast', 'therapy'].includes(op.kind))
      return this.crown(op, y) + 0.025
    return 0
  }
  private hands(op: Op, s: StepDef | undefined, f: Frame, dt: number, t: number, o: Work) {
    const down = !!(op.b & 1),
      kind = op.kind
    let tool: Tool =
      kind === 'exam'
        ? (['scope', 'thermo', 'hammer', 'light', 'hand'] as const)[o.tool]
        : (s?.tool ?? 'none')
    if (op.swap > 0) tool = 'none'
    const flat = ['scope', 'pad', 'hand', 'none', 'thermo', 'hammer'].includes(tool)
    // The hand hovers until the button goes down, and drops away while it fetches the next tool.
    const upright = kind === 'exam' || f.out.y < 0.5,
      drop = op.swap > 0 ? Math.sin(Math.min(1, op.swap / 0.35) * 1.57) : 0
    const x = op.x - this.parts.position.x,
      y = op.y - this.parts.position.y
    const surface = this.contactHeight(op, x, y)
    const precise =
      major.includes(kind) || ['therapy', 'stitch', 'splinter', 'cast', 'drip', 'shot'].includes(kind)
    if (precise && !op.swap && s && !['angle', 'push', 'plunge'].includes(s.kind))
      this.put('contact', x, y, surface + 0.012, down ? 0.018 : 0.03)
    const hover = down ? 0 : kind === 'exam' ? 0.035 : precise ? 0.025 : 0.09,
      depth = s?.kind === 'push' ? -(op.a[0] ?? 0) * 0.1 : s?.kind === 'plunge' ? -0.06 : 0
    const tip = V(op.x, op.y - drop * 0.9, surface + hover + depth + (kind === 'cpr' && down ? -0.12 : 0))
    if (s && ['push', 'plunge'].includes(s.kind))
      tip.set(
        s.pts[0][0] + this.parts.position.x,
        s.pts[0][1] + this.parts.position.y,
        surface + depth + 0.02,
      )
    if (s?.kind === 'angle')
      tip.set(s.pts[0][0] + this.parts.position.x, s.pts[0][1] + this.parts.position.y, surface + 0.03)
    const at = this.root.localToWorld(tip)
    this.tip.copy(at)
    let lift = flat ? -0.25 : 0.12
    if (s?.kind === 'angle') lift = 0.72 - T.MathUtils.degToRad(op.a[0] ?? 45)
    else if (s && ['push', 'plunge'].includes(s.kind))
      lift =
        0.72 -
        T.MathUtils.degToRad(
          plan(kind, op.seed, op.level, op.site).find((q) => q.kind === 'angle')!.pts[1][0] + 8,
        )
    else if (tool === 'hammer') lift = down ? -0.5 : 0.35
    const want = this.basis(f, 0.5 + (upright ? 0.1 : 0) - op.x * 0.25, lift)
    this.tilt.slerp(want, Math.min(1, dt * 18))
    this.right.root.visible = true
    if (kind === 'cpr' && s && ['cpr'].includes(s.kind)) tool = 'hand'
    this.right.hold(tool)
    this.right.place(this.tip, this.tilt)
    // The other hand: steadies the field, stacks for compressions, or holds the suction tube.
    const l = this.left.root
    l.visible = !upright || kind === 'rx'
    if (kind === 'rx' && s?.tag !== 'pills') l.visible = false
    if (l.visible) {
      const press = kind === 'cpr' && s?.kind === 'cpr'
      const suck = !!(op.b & 4)
      this.left.hold(suck ? 'light' : 'none')
      const rest = press
        ? V(op.x + 0.05, op.y - 0.12, (down ? -0.12 : 0.09) + 0.1)
        : suck
          ? V(-0.15 + Math.sin(t * 9) * 0.05, -0.05, 0.02)
          : V(
              kind === 'cpr' ? -0.75 : -0.92,
              -0.42 + Math.sin(t * 1.3) * 0.01,
              major.includes(kind) ? 0.1 : kind === 'cpr' ? 0 : 0.02,
            )
      const w = this.root.localToWorld(rest)
      const p = l.userData.at as T.Vector3 | undefined
      const now = p ? p.lerp(w, Math.min(1, dt * (press ? 32 : 10))) : (l.userData.at = w)
      this.left.place(now, this.basis(f, press ? -0.55 : -0.62, press ? -0.3 : -0.2))
    }
    // A helper's hand comes from the far side.
    const m = this.mate.root
    m.visible = o.helpers || (o.nurse && major.includes(kind))
    if (m.visible) {
      const pulls = op.hb & 2 || o.nurse
      this.mate.hold(o.helpers && !pulls ? 'light' : 'clamp')
      const p =
        o.helpers && !pulls
          ? V(op.hx, op.hy, op.hb & 1 ? 0.0 : 0.12)
          : V(0.34 + Math.sin(t) * 0.01, 0.3, 0.05)
      const w = this.root.localToWorld(p),
        q = m.userData.at as T.Vector3 | undefined
      const now = q ? q.lerp(w, Math.min(1, dt * 14)) : (m.userData.at = w)
      this.mate.place(now, this.basis(f, 0.45, 0.05, true))
    }
  }
  dispose() {
    this.clear()
  }
}
