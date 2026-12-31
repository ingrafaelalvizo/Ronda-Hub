// First-person gloves with real fingers, and the cartoon people everybody else sees.
import * as T from 'three'
import { clay, clayMaterial, solid } from './clay'
import type { RoleId } from './data'

const Z = new T.Vector3(0, 0, 1)
const v1 = new T.Vector3(),
  v2 = new T.Vector3()

// ---- Gloves. Fingers point to -z, the palm looks down ----
export type Pose = 'open' | 'relax' | 'grip' | 'pinch' | 'cup' | 'fist'
const poses: Record<Pose, [finger: number, tip: number, thumb: number]> = {
  open: [0.12, 0.18, 0.25],
  relax: [0.5, 0.55, 0.45],
  cup: [0.55, 0.6, 0.35],
  grip: [1.15, 1.25, 0.95],
  pinch: [0.85, 0.75, 0.9],
  fist: [1.45, 1.5, 1.1],
}
export class Hand {
  root = new T.Group()
  arm = new T.Group()
  pos = new T.Vector3()
  quat = new T.Quaternion()
  private fingers: T.Group[][] = []
  private thumb: T.Group[] = []
  private curl = [0.5, 0.5, 0.4]
  constructor(
    scene: T.Object3D,
    readonly side: 1 | -1, // 1 is the right hand
    glove: number,
    sleeve: number,
    role: RoleId,
  ) {
    const mat = clayMaterial(),
      rough = { rough: 0.85 },
      pad = role === 'magnet' ? 0xc9ced3 : role === 'muscle' ? 0x3c8f45 : 0x2b2f36,
      metal = role === 'magnet' ? { metal: 0.9, rough: 0.25 } : rough
    scene.add(this.root, this.arm)
    const s = side
    solid(
      this.root,
      clay((c) => {
        c.box(glove, 0, 0, 0.005, 0.082, 0.034, 0.092, { ...rough, bevel: 0.014 })
        c.box(glove, 0, 0.004, 0.05, 0.074, 0.036, 0.04, { ...rough, bevel: 0.014 })
        c.box(pad, 0, -0.016, 0, 0.066, 0.008, 0.072, { ...metal, bevel: 0.003 })
        c.box(pad, 0, 0.0185, 0.0, 0.05, 0.006, 0.05, { ...rough, bevel: 0.002 })
        for (let i = 0; i < 4; i++) c.ball(pad, -0.03 + i * 0.02, 0.016, -0.04, 0.02, 0.014, 0.02, metal)
        c.tube(sleeve, 0, 0.004, 0.078, 0.066, 0.03, { ...rough, rot: [Math.PI / 2, 0, 0], bevel: 0.008 })
      }),
      mat,
      false,
    )
    const bone = (parent: T.Object3D, r: number, l: number, tip: boolean) => {
      const g = new T.Group()
      parent.add(g)
      solid(
        g,
        clay((c) => {
          c.limb(glove, [0, 0, 0], [0, 0, -l], r, r * 0.92, { ...rough, sides: 9 })
          if (tip) c.ball(pad, 0, -r * 0.35, -l, r * 1.6, r * 1.5, r * 1.9, metal)
        }),
        mat,
        false,
      )
      return g
    }
    for (let i = 0; i < 4; i++) {
      const l = [0.031, 0.035, 0.033, 0.026][i],
        a = bone(this.root, 0.0105, l, false)
      a.position.set((-0.03 + i * 0.02) * s, 0.002, -0.042)
      const b = bone(a, 0.0098, l * 0.86, true)
      b.position.z = -l
      this.fingers.push([a, b])
    }
    const a = bone(this.root, 0.0125, 0.034, false)
    a.position.set(-0.038 * s, -0.004, 0.018)
    const b = bone(a, 0.0115, 0.026, true)
    b.position.z = -0.034
    this.thumb = [a, b]
    solid(
      this.arm,
      clay((c) => {
        c.limb(sleeve, [0, 0, 0.03], [0, 0, 0.95], 0.036, 0.075, { rough: 0.95 })
        c.tube(role === 'all' ? 0x2b3a4a : pad, 0, 0, 0.035, 0.082, 0.026, {
          rough: 0.8,
          rot: [Math.PI / 2, 0, 0],
          bevel: 0.008,
        })
      }),
      mat,
      false,
    )
  }
  // Ease toward a pose. `elbow` keeps the sleeve pointing out of the picture.
  update(
    dt: number,
    at: T.Vector3,
    rot: T.Quaternion,
    pose: Pose,
    elbow: T.Vector3,
    size: number,
    rate = 22,
  ) {
    const k = 1 - Math.exp(-dt * rate)
    this.pos.lerp(at, k)
    this.quat.slerp(rot, k)
    this.root.position.copy(this.pos)
    this.root.quaternion.copy(this.quat)
    this.root.scale.setScalar(size)
    const want = poses[pose]
    for (let i = 0; i < 3; i++) this.curl[i] += (want[i] - this.curl[i]) * (1 - Math.exp(-dt * 16))
    this.fingers.forEach(([a, b], i) => {
      a.rotation.set(
        -this.curl[0] * (0.92 + i * 0.05),
        (0.09 - i * 0.05) * -this.side * (1 - Math.min(1, this.curl[0])),
        0,
      )
      b.rotation.x = -this.curl[1]
    })
    this.thumb[0].rotation.set(-0.35 - this.curl[2] * 0.35, this.side * (0.95 - this.curl[2] * 0.7), 0, 'YXZ')
    this.thumb[1].rotation.set(-this.curl[2] * 0.4, -this.side * this.curl[2] * 0.5, 0)
    v1.set(0, 0.004, 0.072).multiplyScalar(size).applyQuaternion(this.quat).add(this.pos)
    this.arm.position.copy(v1)
    this.arm.quaternion.setFromUnitVectors(Z, v2.copy(elbow).sub(v1).normalize())
    this.arm.scale.setScalar(Math.sqrt(size))
    // Long reaches still need the sleeve to run all the way to the off-camera elbow.
    this.arm.scale.z = Math.max(this.arm.scale.z, v1.distanceTo(elbow) / 0.95)
  }
  snap(at: T.Vector3, rot: T.Quaternion) {
    this.pos.copy(at)
    this.quat.copy(rot)
  }
  show(on: boolean) {
    this.root.visible = this.arm.visible = on
  }
}

// ---- People ----
export type Look = {
  skin: number
  suit: number
  shirt: number
  hair: number
  hat?: 'cap' | 'none' | 'bun' | 'beanie'
  role?: RoleId
  smile?: boolean
}
const skins = [0xf0c19a, 0xc98d62, 0x8f5c3c, 0xf3d1b3, 0xa97048],
  hairs = [0x3a2418, 0x1c1a1c, 0xb5622e, 0xd9b45a, 0x8a8f96]
export const lookOf = (seed: number, suit: number, role?: RoleId): Look => ({
  skin: skins[seed % skins.length],
  hair: hairs[(seed * 3) % hairs.length],
  suit,
  shirt: 0xf1ead8,
  hat: role ? 'cap' : (['bun', 'none', 'beanie', 'cap'] as const)[seed % 4],
  role,
})
export type Act = {
  speed?: number // walking speed for the legs
  low?: boolean
  pitch?: number
  right?: T.Vector3 // world targets for the hands
  left?: T.Vector3
  sit?: boolean
  cheer?: number
  sad?: number
  mouth?: number
}
export class Person {
  root = new T.Group()
  body = new T.Group()
  head = new T.Group()
  private legs: T.Group[] = []
  private shins: T.Group[] = []
  private arms: { up: T.Mesh; low: T.Mesh; hand: T.Mesh; at: T.Vector3 }[] = []
  private eyes: T.Mesh
  private mouth: T.Mesh
  private stride = 0
  private skate: boolean
  readonly mat = clayMaterial()
  constructor(
    scene: T.Object3D,
    readonly look: Look,
  ) {
    const { skin, suit, shirt, hair, role } = look,
      cloth = { rough: 0.95 },
      mat = this.mat
    this.skate = role === 'skater'
    scene.add(this.root)
    this.root.add(this.body)
    this.body.position.y = 0.86
    solid(
      this.body,
      clay((c) => {
        c.ball(suit, 0, 0.02, 0, 0.36, 0.26, 0.26, cloth)
        c.limb(suit, [0, 0.04, 0], [0, 0.34, 0], 0.165, 0.17, cloth)
        c.limb(shirt, [0, 0.36, 0], [0, 0.44, 0], 0.166, 0.12, cloth)
        c.limb(shirt, [-0.15, 0.42, 0], [0.15, 0.42, 0], 0.075, 0.075, cloth)
        for (const s of [-1, 1]) {
          c.box(suit, s * 0.09, 0.42, -0.12, 0.05, 0.22, 0.02, { ...cloth, rot: [0.25, 0, 0] })
          c.box(suit, s * 0.09, 0.42, 0.12, 0.05, 0.22, 0.02, { ...cloth, rot: [-0.25, 0, 0] })
          c.barZ(0xe0b64a, s * 0.09, 0.34, -0.168, 0.03, 0.01, { metal: 0.7, rough: 0.3 })
        }
        c.box(suit, 0, 0.27, -0.155, 0.2, 0.16, 0.04, { ...cloth, bevel: 0.015 })
        c.box(new T.Color(suit).multiplyScalar(0.75).getHex(), 0, 0.26, -0.178, 0.13, 0.09, 0.012, cloth)
        c.tube(0x5a3d26, 0, 0.0, 0, 0.35, 0.045, cloth)
        c.tube(skin, 0, 0.5, 0, 0.1, 0.1)
        if (role === 'hose') {
          c.box(0xf0a51e, 0, 0.26, 0.2, 0.24, 0.3, 0.1, { rough: 0.5, bevel: 0.03 })
          c.ring(0xf0a51e, 0, 0.28, 0.27, 0.09, 0.02, { rough: 0.7 })
        }
        if (role === 'boss') {
          c.box(0xd8412f, 0, 0.33, -0.172, 0.04, 0.2, 0.012, cloth)
          c.box(0xf4f1e8, 0.13, 0.2, -0.17, 0.05, 0.07, 0.01)
        }
      }),
      mat,
    )
    this.head.position.y = 0.66
    this.body.add(this.head)
    solid(
      this.head,
      clay((c) => {
        c.ball(skin, 0, 0, 0, 0.27, 0.29, 0.27, { rough: 0.75 })
        c.ball(skin, 0, -0.01, -0.138, 0.052, 0.046, 0.05, { rough: 0.7 })
        for (const s of [-1, 1]) {
          c.ball(skin, s * 0.134, -0.01, 0, 0.045, 0.07, 0.05, { rough: 0.75 })
          c.ball(0xffffff, s * 0.05, 0.03, -0.114, 0.056, 0.064, 0.036, { rough: 0.3 })
          c.box(hair, s * 0.052, 0.083, -0.125, 0.06, 0.014, 0.02, { rough: 1, rot: [0, 0, s * -0.12] })
          c.ball(0xe58f78, s * 0.085, -0.035, -0.1, 0.045, 0.03, 0.02, { rough: 0.9 })
        }
        c.ball(hair, 0, 0.05, 0.03, 0.285, 0.24, 0.265, { rough: 1 })
        if (look.hat === 'bun') c.ball(hair, 0, 0.17, 0.08, 0.13, 0.12, 0.13, { rough: 1 })
        if (look.hat === 'cap') {
          c.lathe(
            suit,
            0,
            0.06,
            0,
            [
              [0, 0.115],
              [0.06, 0.11],
              [0.115, 0.075],
              [0.142, 0.02],
              [0.145, -0.01],
            ],
            cloth,
          )
          c.box(suit, 0, 0.062, -0.17, 0.18, 0.016, 0.13, { ...cloth, bevel: 0.006, rot: [0.12, 0, 0] })
          c.ball(0xf4f1e8, 0, 0.115, -0.125, 0.06, 0.05, 0.02)
        }
        if (look.hat === 'beanie')
          c.lathe(
            0xd8412f,
            0,
            0.05,
            0,
            [
              [0, 0.13],
              [0.06, 0.122],
              [0.118, 0.08],
              [0.145, 0.02],
              [0.15, 0],
              [0.15, -0.03],
              [0.14, -0.03],
            ],
            cloth,
          )
        if (role === 'goggles') {
          c.box(0x23272c, 0, 0.03, -0.13, 0.22, 0.09, 0.06, { rough: 0.4, bevel: 0.02 })
          for (const s of [-1, 1])
            c.barZ(0x58d3ff, s * 0.055, 0.03, -0.165, 0.076, 0.02, { glow: 1.1, rough: 0.1 })
          c.ring(0x23272c, 0, 0.03, 0, 0.14, 0.012, { rot: [Math.PI / 2, 0, 0] })
        }
        if (role === 'boss') {
          c.limb(0x8a5a34, [0.02, -0.075, -0.14], [0.06, -0.085, -0.23], 0.012)
          c.ball(0xff6b2a, 0.062, -0.086, -0.236, 0.02, 0.02, 0.02, { glow: 1.4 })
        }
      }),
      mat,
    )
    this.eyes = solid(
      this.head,
      clay((c) => {
        for (const s of [-1, 1]) {
          c.ball(0x1b1d22, s * 0.05, 0, 0, 0.03, 0.036, 0.014, { rough: 0.15 })
          c.ball(0xffffff, s * 0.05 - 0.006, 0.009, -0.006, 0.009, 0.009, 0.006, { glow: 0.6 })
        }
      }),
      mat,
      false,
    )
    this.eyes.position.set(0, 0.03, -0.131)
    this.mouth = solid(
      this.head,
      clay((c) => c.ball(0x5a201d, 0, 0, 0, 0.07, 0.03, 0.02, { rough: 0.5 })),
      mat,
      false,
    )
    this.mouth.position.set(0, -0.068, -0.121)
    for (const s of [-1, 1]) {
      const leg = new T.Group(),
        shin = new T.Group()
      leg.position.set(s * 0.09, -0.02, 0)
      shin.position.y = -0.38
      this.body.add(leg)
      leg.add(shin)
      solid(
        leg,
        clay((c) => c.limb(suit, [0, 0, 0], [0, -0.38, 0], 0.085, 0.07, cloth)),
        mat,
      )
      solid(
        shin,
        clay((c) => {
          c.limb(suit, [0, 0, 0], [0, -0.32, 0], 0.07, 0.066, cloth)
          c.tube(new T.Color(suit).multiplyScalar(0.8).getHex(), 0, -0.34, 0, 0.145, 0.05, cloth)
          c.box(0x4a3020, 0, -0.415, -0.035, 0.11, 0.09, 0.24, { rough: 0.7, bevel: 0.03 })
          if (this.skate) {
            c.box(0xe9ecef, 0, -0.44, -0.03, 0.06, 0.02, 0.24)
            for (const z of [-0.12, -0.03, 0.06])
              for (const x of [-0.035, 0.035]) c.barX(0xffd23f, x, -0.465, z, 0.05, 0.025, { rough: 0.5 })
          } else c.box(0x23272c, 0, -0.455, -0.035, 0.115, 0.02, 0.25, { rough: 0.95 })
        }),
        mat,
      )
      this.legs.push(leg)
      this.shins.push(shin)
      const glove = role === 'magnet' ? 0xe0392c : role === 'muscle' ? 0x5fd068 : 0xf0b23c,
        big = role === 'muscle' ? 2.3 : 1
      const up = solid(
          scene,
          clay((c) => c.limb(shirt, [0, 0, 0], [0, 0, 0.27], 0.062, 0.052, cloth)),
          mat,
        ),
        low = solid(
          scene,
          clay((c) => c.limb(shirt, [0, 0, 0], [0, 0, 0.25], 0.052, 0.045, cloth)),
          mat,
        ),
        hand = solid(
          scene,
          clay((c) => {
            c.ball(glove, 0, 0, 0.02, 0.1 * big, 0.07 * big, 0.11 * big, { rough: 0.85 })
            for (let i = 0; i < 4; i++)
              c.limb(
                glove,
                [(-0.033 + i * 0.022) * big, 0, 0.05 * big],
                [(-0.036 + i * 0.024) * big, -0.02 * big, 0.105 * big],
                0.014 * big,
                0.012 * big,
                { rough: 0.85 },
              )
            c.limb(
              glove,
              [-s * 0.045 * big, 0, 0.01],
              [-s * 0.07 * big, -0.01, 0.055 * big],
              0.016 * big,
              0.013 * big,
              { rough: 0.85 },
            )
            if (role === 'magnet')
              c.own(new T.TorusGeometry(0.05, 0.018, 8, 18, Math.PI), 0xc9ced3, 0, 0.045, 0.02, {
                metal: 0.9,
                rough: 0.25,
                rot: [Math.PI / 2, 0, 0],
              })
          }),
          mat,
        )
      this.arms.push({ up, low, hand, at: new T.Vector3() })
    }
  }
  update(dt: number, t: number, a: Act) {
    const speed = a.speed ?? 0,
      go = Math.min(1, speed / 3)
    this.stride += dt * speed * (this.skate ? 1.5 : 3.3)
    const s = Math.sin(this.stride),
      bob = Math.abs(Math.cos(this.stride)) * 0.03 * go,
      low = a.low ? 0.32 : 0
    const cheer = a.cheer ?? 0,
      hop = Math.abs(Math.sin(t * 7)) * 0.16 * cheer
    this.body.position.y +=
      ((a.sit ? 0.45 : 0.86 - low) + bob + hop - this.body.position.y) * (1 - Math.exp(-dt * 16))
    this.body.rotation.x = a.sit ? 0.12 : -go * 0.12 - low * 0.9 + (a.sad ?? 0) * -0.16
    this.body.scale.y = 1 + Math.sin(t * 2.1) * 0.008
    this.legs.forEach((l, i) => {
      l.visible = !a.sit // nobody sees them behind the door
      const k = i ? 1 : -1,
        bend = low * 3.2
      l.rotation.x = a.sit ? 1.35 : k * s * 0.72 * go + bend * 0.75 + this.body.rotation.x * -1
      this.shins[i].rotation.x = a.sit ? -1.2 : -Math.max(0, k * -s) * 0.9 * go - bend * 1.15
    })
    this.head.rotation.x = Math.max(
      -0.7,
      Math.min(0.7, (a.pitch ?? 0) * 0.8 - this.body.rotation.x + (a.sad ?? 0) * -0.35),
    )
    this.head.rotation.z = Math.sin(t * 1.3) * 0.02 + Math.sin(t * 7) * 0.1 * cheer
    this.eyes.scale.y = (t * 0.31 + this.look.hair * 0.00001) % 1 > 0.965 ? 0.1 : 1
    this.mouth.scale.set(1 - (a.sad ?? 0) * 0.4, 0.55 + (a.mouth ?? 0) * 2.4 + cheer * 1.5, 1)
    this.root.updateMatrixWorld(true)
    this.arms.forEach((arm, i) => {
      const k = i ? 1 : -1,
        shoulder = v1.set(k * 0.19, 0.41, 0).applyMatrix4(this.body.matrixWorld)
      const goal = i ? a.right : a.left
      const to = v2
      if (goal) to.copy(goal)
      else if (cheer)
        to.set(k * 0.3, 0.85 + Math.sin(t * 9 + i) * 0.08, -0.12).applyMatrix4(this.body.matrixWorld)
      else to.set(k * 0.24, -0.06, -0.06 + k * s * -0.26 * go).applyMatrix4(this.body.matrixWorld)
      arm.at.lerp(to, arm.at.lengthSq() ? 1 - Math.exp(-dt * 16) : 1)
      const reach = new T.Vector3().copy(arm.at).sub(shoulder),
        d = Math.min(0.515, reach.length())
      reach.normalize()
      const end = new T.Vector3().copy(shoulder).addScaledVector(reach, d),
        out = new T.Vector3(k, -0.9, 0.35).applyQuaternion(this.root.quaternion)
      out.addScaledVector(reach, -out.dot(reach)).normalize()
      const half = Math.sqrt(Math.max(0.0004, 0.26 * 0.26 - (d / 2) ** 2)),
        elbow = new T.Vector3()
          .copy(shoulder)
          .addScaledVector(reach, d / 2)
          .addScaledVector(out, half)
      aim(arm.up, shoulder, elbow)
      aim(arm.low, elbow, end)
      arm.hand.position.copy(end)
      arm.hand.quaternion.copy(arm.low.quaternion)
    })
  }
  // World position of a hand, for the thing it holds.
  palm(i: 0 | 1) {
    return this.arms[i].hand
  }
  show(on: boolean) {
    this.root.visible = on
    for (const a of this.arms) a.up.visible = a.low.visible = a.hand.visible = on
  }
  soot() {
    this.mat.userData.grime.value = 1
  }
  remove() {
    const list: T.Object3D[] = [this.root, ...this.arms.flatMap((a) => [a.up, a.low, a.hand])]
    for (const o of list) {
      o.traverse((m) => m instanceof T.Mesh && m.geometry.dispose())
      o.removeFromParent()
    }
    this.mat.dispose()
  }
}
function aim(m: T.Mesh, a: T.Vector3, b: T.Vector3) {
  m.position.copy(a)
  m.quaternion.setFromUnitVectors(Z, new T.Vector3().copy(b).sub(a).normalize())
}
