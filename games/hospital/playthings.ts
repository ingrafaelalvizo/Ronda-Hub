import * as T from 'three'
import { Clay, solid } from './clay'
import { Hand } from './hands'
import { objects, type ObjectKind } from './objects'
import type { View } from './sim'

const enamel = { rough: 0.23 }
const brass = { rough: 0.29, metal: 0.72 }
const black = 0x23313c
const cross = (c: Clay, z: number) => {
  c.box(0xffffff, 0, 0, z, 0.072, 0.024, 0.009)
  c.box(0xffffff, 0, 0, z, 0.024, 0.072, 0.009)
}

function model(kind: ObjectKind) {
  const c = new Clay()
  switch (kind) {
    case 'duck':
      c.ball(0xffca37, 0, -0.042, -0.012, 0.19, 0.13, 0.24, enamel)
      c.ball(0xffdc4a, 0, 0.043, 0.052, 0.147, 0.137, 0.15, enamel)
      c.ball(0xff812b, 0, 0.017, 0.126, 0.098, 0.035, 0.07, enamel)
      c.ball(0xffca37, 0, 0.002, -0.093, 0.088, 0.09, 0.085)
      for (const s of [-1, 1]) {
        c.ball(0xffdc4a, s * 0.083, -0.025, -0.024, 0.048, 0.08, 0.13)
        c.ball(black, s * 0.044, 0.055, 0.11, 0.021, 0.023, 0.019, enamel)
        c.ball(0xffffff, s * 0.044, 0.06, 0.118, 0.008, 0.008, 0.008)
      }
      c.tube(0x35a5b0, 0, 0.109, 0.048, 0.12, 0.038, 0.115)
      c.box(0xf8ffff, 0, 0.111, 0.105, 0.036, 0.011, 0.005)
      c.box(0xf8ffff, 0, 0.111, 0.105, 0.011, 0.031, 0.005)
      break
    case 'ball':
      c.ball(0x6269da, 0, 0, 0, 0.23, 0.23, 0.23)
      for (const a of [0, 1, 2]) c.ring(0xffc054, 0, 0, 0, 0.113, 0.005, { rot: [0, (a * Math.PI) / 3, 0] })
      c.ring(0xe5fcff, 0, 0, 0, 0.113, 0.009, { rot: [Math.PI / 2, 0, 0] })
      break
    case 'bell':
      c.tube(black, 0, -0.052, 0, 0.19, 0.032, 0.19)
      c.dome(0xfeb344, 0, -0.037, 0, 0.17, 0.155, 0.17, brass)
      c.tube(0x94acba, 0, 0.046, 0, 0.019, 0.034, 0.019, brass)
      c.tube(0xef4349, 0, 0.069, 0, 0.065, 0.014, 0.065, enamel)
      break
    case 'cup':
      c.tube(0xb5354f, 0, 0, 0, 0.156, 0.166, 0.156, enamel)
      c.tube(0x5e3728, 0, 0.083, 0, 0.14, 0.003, 0.14, enamel)
      c.ring(0xffede0, 0, 0.082, 0, 0.074, 0.005, { rot: [Math.PI / 2, 0, 0] })
      c.ring(0xb5354f, 0.084, 0, 0, 0.046, 0.012, enamel)
      cross(c, 0.078)
      break
    case 'heart':
      for (const s of [-1, 1])
        c.ball(0xf03e66, s * 0.028, 0, 0, 0.128, 0.2, 0.125, { rot: [0, 0, -s * 0.63] })
      cross(c, 0.058)
      break
    case 'bear':
      c.ball(0xb47347, 0, -0.051, 0, 0.167, 0.196, 0.134)
      c.ball(0xe6ae77, 0, -0.063, 0.049, 0.122, 0.136, 0.068)
      c.ball(0xbc7e51, 0, 0.075, 0, 0.211, 0.178, 0.163)
      for (const s of [-1, 1]) {
        c.ball(0xb47347, s * 0.082, 0.144, 0, 0.082, 0.08, 0.049)
        c.ball(0xe8ae77, s * 0.082, 0.144, 0.021, 0.045, 0.045, 0.018)
        c.ball(black, s * 0.041, 0.081, 0.073, 0.016, 0.02, 0.017, enamel)
        c.ball(0xb47347, s * 0.099, -0.026, 0.005, 0.065, 0.133, 0.06, { rot: [0, 0, s * 0.47] })
        c.ball(0xb47347, s * 0.068, -0.118, 0.034, 0.09, 0.086, 0.11)
      }
      c.ball(0xf4cea1, 0, 0.046, 0.075, 0.092, 0.072, 0.052)
      c.ball(black, 0, 0.058, 0.102, 0.028, 0.019, 0.014)
      c.ring(0xe9586e, 0, 0.004, 0, 0.064, 0.012, { rot: [Math.PI / 2, 0, 0] })
      c.box(0xfff7ed, 0, 0.16, 0.022, 0.115, 0.056, 0.08)
      c.box(0xe94d5d, 0, 0.16, 0.062, 0.036, 0.012, 0.004)
      c.box(0xe94d5d, 0, 0.16, 0.062, 0.012, 0.036, 0.004)
      break
  }
  return c
}

export class Playthings {
  private meshes: T.Mesh[] = []
  private grip: Hand
  private glow: T.Mesh
  private rig = new T.Group()
  distance = 0.57
  private spin = 0
  constructor(
    private scene: T.Scene,
    private material: T.Material,
  ) {
    scene.add(this.rig)
    this.grip = new Hand(this.rig, material)
    this.glow = new T.Mesh(
      new T.TorusGeometry(1, 0.045, 6, 30),
      new T.MeshBasicMaterial({ color: 0x70ffe9, toneMapped: false }),
    )
    this.glow.rotation.x = Math.PI / 2
    scene.add(this.glow)
  }
  update(
    v: View,
    cam: T.Camera,
    id: string,
    eye: boolean,
    color: number,
    turning: boolean,
    dt: number,
    slow: boolean,
  ) {
    this.rig.position.copy(cam.position)
    this.rig.quaternion.copy(cam.quaternion)
    this.grip.root.visible = this.glow.visible = false
    const me = v.crew.find((c) => c.id === id)
    const bob = slow ? 0 : Math.min(1, me?.speed ?? 0) * Math.sin(v.t * 12) * 0.009
    this.grip.wear(color)
    if (eye && !me?.carry && !me?.lead) {
      this.grip.hold('hand')
      this.grip.root.visible = true
      this.grip.root.position.set(0.215, -0.227 + bob, -0.39)
      this.grip.root.rotation.set(-0.9, 0.37, 0.23)
    }
    for (const [i, obj] of v.items.entries()) {
      const mesh = (this.meshes[i] ??= solid(this.scene, model(obj.kind), this.material))
      const r = objects[obj.kind].radius
      const pulse = Math.sin(Math.PI * Math.min(1, Math.max(0, v.t - obj.used) / 0.6))
      const squeeze = ['heart', 'duck', 'bell'].includes(obj.kind) ? pulse : 0
      mesh.scale.set(1 + squeeze * 0.12, 1 - squeeze * 0.28, 1 + squeeze * 0.12)
      mesh.visible = true
      if (obj.owner === id && eye) {
        if (turning) this.spin += dt * 3
        if (mesh.parent !== this.rig) {
          this.spin = 0
          this.rig.add(mesh)
        }
        const lift = obj.kind === 'cup' ? pulse * 0.13 : obj.kind === 'ball' ? -pulse * 0.52 : 0
        const close = obj.kind === 'bear' || obj.kind === 'cup' ? pulse : 0
        mesh.position.set(0.155 - close * 0.12, -0.082 + lift + bob, -this.distance + close * 0.17)
        mesh.rotation.set(obj.kind === 'cup' ? pulse * 0.65 : 0.11, this.spin - 0.28, pulse * 0.13)
        this.grip.root.position.copy(mesh.position)
        this.grip.root.position.y -= r + 0.009 + Math.min(0, lift)
        this.grip.root.position.z += 0.022
        this.grip.root.rotation.set(1.43, Math.PI, 0.12, 'YXZ')
        continue
      }
      if (mesh.parent !== this.scene) this.scene.add(mesh)
      const owner = v.crew.find((c) => c.id === obj.owner)
      if (owner) {
        mesh.visible = owner.id !== id || !v.run
        mesh.position.set(owner.x - 0.42 * Math.sin(owner.yaw), 1.19, owner.z - 0.42 * Math.cos(owner.yaw))
        mesh.rotation.set(0, owner.yaw, 0)
      } else {
        if (mesh.position.y === 0 || mesh.position.distanceToSquared(obj) > 1.4) mesh.position.copy(obj)
        else mesh.position.lerp(obj, 1 - Math.exp(-dt * 26))
        mesh.rotation.set(0, obj.yaw, 0)
        if (i === v.me?.grab) {
          this.glow.visible = true
          this.glow.position.copy(mesh.position)
          this.glow.position.y -= r - 0.012
          this.glow.scale.setScalar(r * 1.5 + (slow ? 0 : Math.sin(v.t * 5) * 0.012))
        }
      }
    }
  }
}
