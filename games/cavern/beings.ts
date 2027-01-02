// Cavers and animals, posed by hand every frame.
import * as T from 'three'
import type { World } from '../common/stage'
import { clamp } from '../common/net'
import { dice, type Cave } from './cave'
import { suits } from './models'
import { jointsOf, sculpture, surface } from './sculpted'
import type { Hand } from './data'

const up = new T.Vector3(0, 1, 0)
const nothing = new T.BufferGeometry()
nothing.setAttribute('position', new T.Float32BufferAttribute([0, 0, 0, 0, 0, 0, 0, 0, 0], 3))
// What somebody holds. Empty hands hold nothing.
export const tools = (h: Hand | '', far = 0) => (!h || h === 'hands' ? nothing : sculpture(h, far))
const mix = (a: number, b: number, k: number) => a + (b - a) * k
// Cloth and plastic that has been through a few caves.
export const worn = (c: number, k = 0.52) => {
  const o = new T.Color(c),
    g = o.r * 0.3 + o.g * 0.5 + o.b * 0.2
  return o.lerp(new T.Color(g, g, g), 0.24).multiplyScalar(k)
}
export type Pose = {
  x: number
  y: number
  z: number
  yaw: number
  pitch: number
  h: number
  on: number
  swim: number
  air: number
  st: string
  stun: number
  lamp: number
  mask: number
  hand: Hand
  hits: number
  act?: string
  boom: number
}
// Where the joints sit in the model and how far its arms and legs stand out.
const lean = { arm: 0.42, leg: 0.1 },
  tall = 0.92,
  faces = [0xd9a07a, 0x8a5a3c, 0xf0c4a0, 0xb47a52]
export class Body {
  root = new T.Group()
  lamp = new T.Object3D()
  private joint: Record<string, T.Object3D> = {}
  private cur: Record<string, number> = {}
  private bulb: T.Mesh
  private dark: T.Mesh
  private tool = new T.Mesh(new T.BufferGeometry(), undefined)
  private held: Hand | '' = ''
  private beam: T.Mesh
  private skin: T.SkinnedMesh
  private parts: [T.Mesh, string][] = []
  private paints: T.Material[]
  private far = 0
  private walk = 0
  private last = new T.Vector3()
  private speed = 0
  private swing = 9
  private hits = 0
  private seed: number
  constructor(i: number, material: T.Material, beam: T.Material) {
    this.seed = i * 7.3
    const color = suits[i % suits.length],
      cloth = surface({ tint: worn(color), wet: 0.45 }),
      face = surface({ tint: worn(faces[i % 4], 0.75), wet: 0.3 }),
      // Helmets come in white, yellow or the color of the suit
      shell = surface({ tint: worn([0xf2f2f2, color, 0xe0a51a][(i * 7) % 3], 0.5), wet: 0.4 })
    this.paints = [cloth, face, shell]
    const mesh = (p: T.Object3D, name: string, m: T.Material) => {
      const o = new T.Mesh(sculpture(name), m)
      o.castShadow = o.receiveShadow = true
      p.add(o)
      this.parts.push([o, name])
      return o
    }
    // Every joint remembers where it stood when the suit was modelled
    const rest = new Map<string, T.Matrix4>(),
      bone = (
        name: string,
        p: T.Object3D,
        x: number,
        y: number,
        z: number,
        model: [number, number, number],
        turn = 0,
      ) => {
        const o = new T.Bone()
        o.rotation.order = 'YXZ'
        o.position.set(x, y, z)
        p.add(o)
        rest.set(
          name,
          new T.Matrix4()
            .makeRotationZ(turn)
            .setPosition(...model)
            .invert(),
        )
        return (this.joint[name] = o)
      }
    this.root.rotation.order = 'YXZ'
    // The model faces +z. Cavers look along -z at yaw 0.
    const hips = bone('hip', this.root, 0, tall, 0, [0, tall, 0]),
      body = new T.Group()
    body.rotation.y = Math.PI
    hips.add(body)
    bone('hips', body, 0, 0, 0, [0, tall, 0])
    const torso = bone('torso', body, 0, 0, 0, [0, tall, 0]),
      head = bone('head', torso, 0, 1.5 - tall, 0.02, [0, 1.5, 0.02])
    for (const s of [-1, 1]) {
      const n = s < 0 ? 'L' : 'R',
        out = s * lean.arm,
        wide = s * lean.leg,
        down = (x: number, y: number, a: number, l: number): [number, number, number] => [
          x + Math.sin(a) * l,
          y - Math.cos(a) * l,
          0,
        ]
      const arm = bone('arm' + n, torso, s * 0.205, 1.43 - tall, 0, [s * 0.205, 1.43, 0], out),
        fore = bone('fore' + n, arm, 0, -0.28, 0, down(s * 0.205, 1.43, out, 0.28), out)
      if (s < 0) {
        this.tool.material = material
        this.tool.position.set(0, -0.348, 0)
        this.tool.rotation.set(-Math.PI / 2, Math.PI, 0, 'ZYX')
        this.tool.castShadow = true
        fore.add(this.tool)
      }
      const leg = bone('leg' + n, body, s * 0.1, 0, 0, [s * 0.1, tall, 0], wide)
      bone('shin' + n, leg, 0, -0.43, 0, down(s * 0.1, tall, wide, 0.43), wide)
    }
    const names = jointsOf('caver')
    this.skin = new T.SkinnedMesh(sculpture('caver'), cloth)
    this.skin.castShadow = this.skin.receiveShadow = true
    this.skin.boundingSphere = new T.Sphere(new T.Vector3(0, 0.9, 0), 1.6)
    this.root.add(this.skin)
    this.skin.bind(
      new T.Skeleton(
        names.map((n) => this.joint[n] as T.Bone),
        names.map((n) => rest.get(n)!),
      ),
      new T.Matrix4(),
    )
    mesh(head, 'head/face', face)
    mesh(head, 'head/helmet', shell)
    this.bulb = mesh(head, 'head/bulb', material)
    this.bulb.castShadow = false
    this.dark = mesh(head, 'mask', material)
    this.dark.position.set(0, 0.085, 0.075)
    this.dark.rotation.y = Math.PI
    this.lamp.position.set(0, 0.237, 0.17)
    head.add(this.lamp)
    const cone = new T.ConeGeometry(3.1, 9, 24, 1, true)
    cone.translate(0, -4.5, 0)
    cone.rotateX(-Math.PI / 2)
    this.beam = new T.Mesh(cone, beam)
    this.beam.renderOrder = 20
    this.lamp.add(this.beam)
  }
  dispose() {
    this.beam.geometry.dispose()
    this.skin.skeleton.dispose()
    for (const m of this.paints) m.dispose()
  }
  // Friends at a distance use lighter models.
  detail(d: number) {
    const far = d < 5 ? 0 : d < 16 ? 1 : 2
    if (far === this.far) return
    this.far = far
    this.skin.geometry = sculpture('caver', Math.min(1, far))
    for (const [m, name] of this.parts) m.geometry = sculpture(name, far)
    this.tool.geometry = tools(this.held || 'hands', far)
  }
  update(p: Pose, dt: number, t: number) {
    const { root, joint: j } = this
    const moved =
      Math.hypot(p.x - this.last.x, p.z - this.last.z, p.on || p.swim ? p.y - this.last.y : 0) /
      Math.max(dt, 0.001)
    this.speed += (Math.min(7, moved) - this.speed) * Math.min(1, dt * 9)
    this.last.set(p.x, p.y, p.z)
    root.position.set(p.x, p.y, p.z)
    root.rotation.y = p.yaw
    this.walk += dt * (1.6 + this.speed * 2.6) * (this.speed > 0.15 ? 1 : 0)
    if (p.hits !== this.hits) {
      this.hits = p.hits
      this.swing = 0
    }
    this.swing += dt
    if (p.hand !== this.held) {
      this.held = p.hand
      this.tool.geometry = tools(p.hand, this.far)
    }
    this.bulb.visible = this.beam.visible = !!p.lamp && p.st !== 'dead'
    this.dark.visible = !!p.mask
    const w = this.walk,
      s = Math.sin(w),
      c = Math.cos(w),
      go = clamp(this.speed / 3, 0, 1)
    const o: Record<string, number> = {
      y: tall + Math.abs(c) * 0.035 * go,
      tip: 0.06 * go,
      roll: 0,
      torso: 0.05 + Math.sin(t * 1.7 + this.seed) * 0.012,
      twist: s * 0.1 * go,
      head: 0,
      armL: -s * 0.55 * go - 0.35,
      armR: s * 0.55 * go,
      foreL: -0.9,
      foreR: -0.35 - go * 0.35,
      outL: 0.05,
      outR: -0.05,
      legL: s * 0.62 * go,
      legR: -s * 0.62 * go,
      shinL: Math.max(0, c) * 0.9 * go,
      shinR: Math.max(0, -c) * 0.9 * go,
      splay: 0,
    }
    const bent = clamp((1.72 - p.h) / 0.67, 0, 1),
      flat = clamp((1.0 - p.h) / 0.4, 0, 1)
    if (p.st !== 'up') {
      // On the back, moving less and less
      const k = p.st === 'down' ? Math.sin(t * 1.3 + this.seed) : 0.3
      Object.assign(o, {
        y: 0.16,
        tip: -1.5,
        torso: 0,
        twist: 0,
        roll: k * 0.06,
        armL: -0.5 - k * 0.3,
        armR: 0.3,
        outL: 1 + k * 0.15,
        outR: -1.3,
        foreL: -0.7,
        foreR: -0.3,
        legL: 0.1 + k * 0.1,
        legR: -0.35,
        shinL: 0.35 + k * 0.1,
        shinR: 0.95,
        splay: 0.25,
        head: 0.25 + k * 0.1,
      })
    } else if (p.stun) {
      Object.assign(o, {
        y: 0.2,
        tip: 1.35,
        torso: 0.1,
        armL: -2.2,
        armR: -1.8,
        outL: 0.5,
        outR: -0.5,
        foreL: -0.5,
        legL: 0.2,
        legR: -0.2,
        shinL: 0.5,
        shinR: 0.9,
      })
    } else if (p.on) {
      const k = Math.sin(p.y * 3.4)
      Object.assign(o, {
        y: 0.78,
        tip: -0.15,
        torso: 0.2,
        armL: -2.5 + k * 0.35,
        armR: -2.5 - k * 0.35,
        outL: -0.12,
        outR: 0.12,
        foreL: -0.7 - k * 0.3,
        foreR: -0.7 + k * 0.3,
        legL: -0.9 + k * 0.4,
        legR: -0.9 - k * 0.4,
        shinL: 1.3,
        shinR: 1.3,
      })
    } else if (p.swim) {
      Object.assign(o, {
        y: 0.55,
        tip: 1.15 - p.pitch * 0.6,
        torso: -0.1,
        head: -0.8,
        armL: -2.1 + s * 0.9,
        armR: -2.1 - s * 0.9,
        outL: 0.5 + c * 0.3,
        outR: -0.5 - c * 0.3,
        foreL: -0.4,
        foreR: -0.4,
        legL: Math.sin(t * 6) * 0.35,
        legR: -Math.sin(t * 6) * 0.35,
        shinL: 0.25,
        shinR: 0.25,
      })
    } else if (p.air)
      Object.assign(o, {
        armL: -1.1,
        armR: -0.9,
        outL: 0.8,
        outR: -0.8,
        legL: -0.5,
        legR: 0.25,
        shinL: 0.9,
        shinR: 0.7,
        tip: 0.15,
      })
    else if (bent > 0.05) {
      // Crouch, then all fours
      o.y = mix(mix(tall, 0.52, bent), 0.34, flat)
      o.tip = mix(bent * 0.55, 1.42, flat)
      o.torso = mix(0.15 * bent, 0, flat)
      o.head = mix(-0.5 * bent, -1.05, flat)
      o.legL = mix(mix(o.legL, -1.5 + s * 0.3 * go, bent), -1.1 + s * 0.55 * go, flat)
      o.legR = mix(mix(o.legR, -1.1 - s * 0.3 * go, bent), -1.1 - s * 0.55 * go, flat)
      o.shinL = mix(mix(o.shinL, 1.7, bent), 1.45, flat)
      o.shinR = mix(mix(o.shinR, 1.7, bent), 1.45, flat)
      o.armL = mix(o.armL, -1.55 - s * 0.5 * go, flat)
      o.armR = mix(o.armR, -1.55 + s * 0.5 * go, flat)
      o.foreL = mix(o.foreL, -0.25, flat)
      o.foreR = mix(o.foreR, -0.25, flat)
    }
    if (p.st === 'up' && p.act && p.act !== 'helped') {
      const k = Math.sin(t * 9) * 0.16
      Object.assign(o, { armL: -1.15 + k, armR: -1.15 - k, foreL: -0.8, foreR: -0.8, outL: -0.2, outR: 0.2 })
      if (p.act === 'friend' || p.act === 'skeleton')
        Object.assign(o, { y: 0.52, tip: 0.7, legL: -1.5, legR: -0.6, shinL: 1.6, shinR: 1.7 })
    }
    if (p.boom) Object.assign(o, { armL: -2.9 + Math.sin(t * 20) * 0.1, foreL: -0.1 })
    if (this.swing < 0.45 && p.st === 'up') {
      const k = this.swing / 0.45,
        v = k < 0.35 ? k / 0.35 : 1 - (k - 0.35) / 0.65
      o.armL = mix(-2.8, -0.7, k < 0.35 ? 0 : Math.min(1, (k - 0.35) * 4))
      o.foreL = -0.5 - v * 0.5
      o.twist = -0.3 * v
    }
    const f = 1 - Math.exp(-dt * 13)
    for (const k in o)
      this.cur[k] =
        this.cur[k] === undefined
          ? o[k]
          : mix(this.cur[k], o[k], k.startsWith('leg') || k.startsWith('shin') ? Math.min(1, f * 1.6) : f)
    const q = this.cur
    j.hip.position.y = q.y
    j.hip.rotation.set(-q.tip, 0, q.roll)
    j.torso.rotation.set(q.torso, q.twist, 0)
    j.head.rotation.set(clamp(-p.pitch * (p.st === 'up' ? 0.75 : 0) + q.head, -1.3, 1.1), 0, 0)
    for (const n of ['L', 'R']) {
      j['arm' + n].rotation.set(q['arm' + n], 0, -q['out' + n])
      j['fore' + n].rotation.set(q['fore' + n], 0, 0)
      j['leg' + n].rotation.set(q['leg' + n], 0, (n === 'L' ? -1 : 1) * q.splay)
      j['shin' + n].rotation.set(q['shin' + n], 0, 0)
    }
  }
}

// ------------------------------------------------------------ animals
type Row = [
  id: number,
  kind: string,
  size: number,
  x: number,
  y: number,
  z: number,
  nx: number,
  ny: number,
  nz: number,
  fx: number,
  fy: number,
  fz: number,
  mood: string,
]
type Foot = { at: T.Vector3; from: T.Vector3; to: T.Vector3; t: number }
type Spider = {
  mesh: T.Mesh
  feet: Foot[]
  pos: T.Vector3
  n: T.Vector3
  f: T.Vector3
  old: T.Vector3
  rear: number
  dead: number
}
const a3 = new T.Vector3(),
  b3 = new T.Vector3(),
  c3 = new T.Vector3(),
  m4 = new T.Matrix4(),
  q4 = new T.Quaternion()
export class Beasts {
  group = new T.Group()
  private limbs: T.InstancedMesh
  private segments: T.InstancedMesh
  private bugs: T.InstancedMesh
  private bats: T.InstancedMesh
  private count = 0
  private spiders = new Map<number, Spider>()
  private worms = new Map<
    number,
    { trail: T.Vector3[]; normals: T.Vector3[]; head: T.Mesh; pos: T.Vector3; n: T.Vector3; f: T.Vector3 }
  >()
  private small = new Map<number, { mesh: T.Mesh; pos: T.Vector3; n: T.Vector3; f: T.Vector3 }>()
  private places = Array.from({ length: 150 }, () => ({
    p: new T.Vector3(0, -1e4, 0),
    n: new T.Vector3(0, 1, 0),
    d: new T.Vector3(1, 0, 0),
  }))
  private beat = 0
  private flock?: { x: number; y: number; z: number; t: number }
  private shapes = {
    spider: sculpture('beast/spider'),
    head: sculpture('beast/head'),
    cricket: sculpture('beast/cricket'),
    olm: sculpture('beast/olm'),
  }
  constructor(
    private w: World,
    private cave: Cave,
    private material: T.Material,
  ) {
    const many = (g: T.BufferGeometry, n: number) => {
      const m = new T.InstancedMesh(g, material, n)
      m.count = 0
      m.frustumCulled = false
      m.castShadow = true
      this.group.add(m)
      return m
    }
    this.limbs = many(sculpture('beast/leg', 1), 700)
    this.segments = many(sculpture('beast/segment'), 160)
    this.bugs = many(sculpture('beast/bug'), 150)
    this.bats = many(sculpture('beast/bat'), 70)
    w.scene.add(this.group)
  }
  private limb(a: T.Vector3, b: T.Vector3, r: number) {
    if (this.count >= 700) return
    c3.subVectors(b, a)
    const l = c3.length() || 0.001
    q4.setFromUnitVectors(up, c3.divideScalar(l))
    m4.compose(a, q4, new T.Vector3(r, l, r))
    this.limbs.setMatrixAt(this.count++, m4)
  }
  private basis(mesh: T.Object3D, pos: T.Vector3, n: T.Vector3, f: T.Vector3, size: number) {
    // z is forward, y is away from the rock
    const z = a3.copy(f).addScaledVector(n, -f.dot(n))
    if (z.lengthSq() < 1e-4) z.set(n.y, n.z, n.x)
    z.normalize()
    const x = b3.crossVectors(n, z).normalize()
    m4.makeBasis(x, n, z)
    mesh.quaternion.setFromRotationMatrix(m4)
    mesh.position.copy(pos)
    mesh.scale.setScalar(size)
  }
  startle(x: number, y: number, z: number) {
    this.flock = { x, y, z, t: 0 }
  }
  update(rows: Row[], swarms: [number, number][], eye: T.Vector3, dt: number, t: number) {
    this.count = 0
    const seen = new Set<number>()
    let segment = 0
    for (const [id, kind, size, x, y, z, nx, ny, nz, fx, fy, fz, mood] of rows) {
      seen.add(id)
      if (kind === 'spider' || kind === 'matriarch')
        this.spider(
          id,
          size,
          a3.set(x, y, z).clone(),
          new T.Vector3(nx, ny, nz),
          new T.Vector3(fx, fy, fz),
          mood,
          dt,
          t,
        )
      else if (kind === 'centipede')
        segment = this.worm(
          id,
          size,
          new T.Vector3(x, y, z),
          new T.Vector3(nx, ny, nz),
          new T.Vector3(fx, fy, fz),
          dt,
          t,
          segment,
        )
      else {
        let s = this.small.get(id)
        if (!s) {
          const mesh = new T.Mesh(this.shapes[kind as 'olm'], this.material)
          this.group.add(mesh)
          this.small.set(
            id,
            (s = {
              mesh,
              pos: new T.Vector3(x, y, z),
              n: new T.Vector3(nx, ny, nz),
              f: new T.Vector3(fx, fy, fz),
            }),
          )
        }
        const k = 1 - Math.exp(-dt * 10)
        s.pos.lerp(a3.set(x, y, z), k)
        s.n.lerp(a3.set(nx, ny, nz), k).normalize()
        s.f.lerp(a3.set(fx, fy, fz), k)
        this.basis(s.mesh, s.pos, s.n, s.f, size)
        if (mood === 'flee') s.mesh.position.addScaledVector(s.n, Math.abs(Math.sin(t * 9 + id)) * 0.45)
        if (kind === 'olm') s.mesh.rotateY(Math.sin(t * 2.4 + id) * 0.2)
      }
    }
    for (const map of [this.spiders, this.worms, this.small] as Map<
      number,
      { mesh?: T.Mesh; head?: T.Mesh }
    >[])
      for (const [id, s] of map)
        if (!seen.has(id)) {
          ;(s.mesh ?? s.head)!.removeFromParent()
          map.delete(id)
        }
    this.limbs.count = this.count
    this.limbs.instanceMatrix.needsUpdate = true
    this.segments.count = segment
    this.segments.instanceMatrix.needsUpdate = true
    this.swarm(swarms, eye, dt, t)
    this.fly(dt, t)
  }
  private spider(
    id: number,
    size: number,
    to: T.Vector3,
    tn: T.Vector3,
    tf: T.Vector3,
    mood: string,
    dt: number,
    t: number,
  ) {
    let s = this.spiders.get(id)
    if (!s) {
      const mesh = new T.Mesh(this.shapes.spider, this.material)
      mesh.castShadow = true
      this.group.add(mesh)
      const feet = Array.from({ length: 8 }, () => ({
        at: to.clone(),
        from: to.clone(),
        to: to.clone(),
        t: 1,
      }))
      this.spiders.set(
        id,
        (s = {
          mesh,
          feet,
          pos: to.clone(),
          n: tn.clone(),
          f: tf.clone(),
          old: to.clone(),
          rear: 0,
          dead: 0,
        }),
      )
    }
    const k = 1 - Math.exp(-dt * 11)
    s.old.copy(s.pos)
    s.pos.lerp(to, k)
    s.n.lerp(tn, 1 - Math.exp(-dt * 7)).normalize()
    s.f.lerp(tf, k)
    const dead = mood === 'dead'
    s.dead += ((dead ? 1 : 0) - s.dead) * Math.min(1, dt * 3)
    s.rear += ((mood === 'rear' ? 1 : mood === 'lunge' ? -0.3 : 0) - s.rear) * Math.min(1, dt * 9)
    const breathe = Math.sin(t * 2.2 + id) * 0.02
    this.basis(s.mesh, s.pos, s.n, s.f, size)
    s.mesh.translateY((breathe + s.rear * 0.22 - s.dead * 0.1) * size)
    s.mesh.rotateX(-s.rear * 0.5)
    if (s.dead > 0.05) s.mesh.rotateZ(s.dead * 2.9)
    s.mesh.updateMatrixWorld()
    const e = s.mesh.matrixWorld,
      speed = s.pos.distanceTo(s.old) / Math.max(dt, 0.001)
    for (let i = 0; i < 8; i++) {
      const side = i < 4 ? -1 : 1,
        r = i % 4,
        fan = [0.95, 0.35, -0.3, -0.95][r],
        foot = s.feet[i]
      const hip = new T.Vector3(side * 0.2, 0.06, 0.26 - r * 0.13).applyMatrix4(e)
      const lifted = s.rear > 0.25 && r === 0
      const rest = new T.Vector3(
        side * Math.cos(fan) * (1.55 - s.dead * 1.1),
        lifted ? 1 : -0.3,
        Math.sin(fan) * 1.5 * (1 - s.dead * 0.7) + 0.15,
      ).applyMatrix4(e)
      if (!lifted && !dead) {
        // Put the foot on the rock
        const d = this.cave.field(rest.x, rest.y, rest.z),
          g = this.cave.normal(rest.x, rest.y, rest.z, [0, 0, 0], 0.3, false)
        rest.x -= g[0] * clamp(d, -size, size)
        rest.y -= g[1] * clamp(d, -size, size)
        rest.z -= g[2] * clamp(d, -size, size)
      }
      const gap = foot.at.distanceTo(rest)
      if (lifted || dead) foot.at.lerp(rest, Math.min(1, dt * 12))
      else if (foot.t >= 1) {
        const other = s.feet[(i + 4) % 8].t < 1 || (r > 0 && s.feet[i - 1].t < 0.5)
        if (gap > size * 0.55 && (!other || gap > size * 1.3)) {
          foot.from.copy(foot.at)
          foot.to
            .copy(rest)
            .addScaledVector(a3.subVectors(s.pos, s.old).divideScalar(Math.max(dt, 0.001)), 0.07)
          foot.t = gap > size * 4 ? 1 : 0
          if (foot.t === 1) foot.at.copy(rest)
          if (Math.random() < 0.25 && speed > 0.4)
            this.w.sfx('caveSkitter', foot.at, { gain: 0.32, rate: 1.5 / size, range: 26 })
        }
      } else {
        foot.t = Math.min(1, foot.t + dt * (7 + speed * 1.6))
        foot.at
          .lerpVectors(foot.from, foot.to, foot.t)
          .addScaledVector(s.n, Math.sin(foot.t * Math.PI) * 0.3 * size)
      }
      const knee = new T.Vector3()
          .lerpVectors(hip, foot.at, 0.36)
          .addScaledVector(s.n, (0.82 - s.dead * 0.5) * size),
        ankle = new T.Vector3().lerpVectors(knee, foot.at, 0.62).addScaledVector(s.n, 0.1 * size)
      this.limb(hip, knee, 0.085 * size)
      this.limb(knee, ankle, 0.062 * size)
      this.limb(ankle, foot.at, 0.034 * size)
    }
  }
  private worm(
    id: number,
    size: number,
    to: T.Vector3,
    tn: T.Vector3,
    tf: T.Vector3,
    dt: number,
    t: number,
    at: number,
  ) {
    let s = this.worms.get(id)
    if (!s) {
      const head = new T.Mesh(this.shapes.head, this.material)
      head.castShadow = true
      this.group.add(head)
      this.worms.set(
        id,
        (s = { trail: [], normals: [], head, pos: to.clone(), n: tn.clone(), f: tf.clone() }),
      )
    }
    const k = 1 - Math.exp(-dt * 9)
    s.pos.lerp(to, k)
    s.n.lerp(tn, k).normalize()
    s.f.lerp(tf, k)
    const gap = 0.3 * size
    if (!s.trail.length || s.trail[0].distanceTo(s.pos) > gap) {
      s.trail.unshift(s.pos.clone())
      s.normals.unshift(s.n.clone())
      s.trail.length = Math.min(s.trail.length, 30)
      s.normals.length = s.trail.length
    }
    this.basis(s.head, s.pos, s.n, s.f, size)
    let front = s.pos
    for (let i = 0; i < s.trail.length - 1 && at < 160; i++) {
      // Each plate follows the path of the one before.
      const u = clamp(s.trail[0].distanceTo(s.pos) / gap, 0, 1),
        p = new T.Vector3().lerpVectors(s.trail[i + 1], s.trail[i], u),
        n = s.normals[i]
      const z = new T.Vector3().subVectors(front, p).normalize(),
        x = new T.Vector3().crossVectors(n, z).normalize(),
        taper = size * (1 - Math.max(0, i - 18) * 0.06)
      m4.makeBasis(x, n, z).scale(a3.setScalar(taper)).setPosition(p)
      this.segments.setMatrixAt(at++, m4)
      for (const side of [-1, 1]) {
        const swing = Math.sin(t * 9 - i * 0.75 + (side > 0 ? 0.5 : 0)) * 0.16
        const hip = p.clone().addScaledVector(x, side * 0.2 * taper),
          toe = p
            .clone()
            .addScaledVector(x, side * 0.58 * taper)
            .addScaledVector(z, swing * taper)
            .addScaledVector(n, -0.26 * taper),
          bend = hip
            .clone()
            .lerp(toe, 0.5)
            .addScaledVector(n, 0.16 * taper)
        this.limb(hip, bend, 0.05 * taper)
        this.limb(bend, toe, 0.03 * taper)
      }
      front = p
    }
    return at
  }
  // Little legs on every wall of a crawlway.
  private swarm(list: [number, number][], eye: T.Vector3, dt: number, t: number) {
    let n = 0
    this.beat++
    for (const [id, at] of list) {
      const l = this.cave.links.get(id)
      if (!l) continue
      const per = Math.floor(150 / list.length)
      for (let i = 0; i < per && n < 150; i++, n++) {
        const r = dice(id * 31 + i),
          o = this.places[n]
        if ((this.beat + i) % 3 === 0 || o.p.y < -9000) {
          const pace = (r() - 0.5) * 2,
            u = at + (r() - 0.5) * 3.6 + Math.sin(t * (0.6 + r()) + i) * 0.5,
            angle = r() * 6.28 + t * pace * 0.7
          let left = Math.max(0, u),
            k = 1
          for (; k < l.path.length - 1; k++) {
            const d = Math.hypot(
              l.path[k][0] - l.path[k - 1][0],
              l.path[k][1] - l.path[k - 1][1],
              l.path[k][2] - l.path[k - 1][2],
            )
            if (left < d) break
            left -= d
          }
          const a = l.path[k - 1],
            b = l.path[k],
            d = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]),
            f = clamp(left / d, 0, 1)
          const dx = (b[0] - a[0]) / d,
            dz = (b[2] - a[2]) / d,
            c: [number, number, number] = [
              a[0] + (b[0] - a[0]) * f,
              a[1] + (b[1] - a[1]) * f,
              a[2] + (b[2] - a[2]) * f,
            ]
          const v: [number, number, number] = [Math.cos(angle) * dz, Math.sin(angle), -Math.cos(angle) * dx],
            hit = Math.min(2, this.cave.ray(...c, ...v, 2)) - 0.02
          const g = this.cave.normal(
            c[0] + v[0] * hit,
            c[1] + v[1] * hit,
            c[2] + v[2] * hit,
            [0, 0, 0],
            0.15,
            false,
          )
          b3.set(c[0] + v[0] * hit, c[1] + v[1] * hit, c[2] + v[2] * hit)
          if (o.p.y > -9000) o.d.subVectors(b3, o.p)
          o.p.copy(b3)
          o.n.set(...g)
        }
        const z = a3.copy(o.d).addScaledVector(o.n, -o.d.dot(o.n))
        if (z.lengthSq() < 1e-6) z.set(o.n.y, o.n.z, o.n.x)
        z.normalize()
        const x = c3.crossVectors(o.n, z).normalize(),
          size = (0.45 + r() * 0.75) * clamp(eye.distanceTo(o.p) * 1.6 - 0.35, 0, 1)
        m4.makeBasis(x, o.n, z).scale(b3.setScalar(size)).setPosition(o.p)
        this.bugs.setMatrixAt(n, m4)
      }
    }
    if (!list.length) for (const o of this.places) o.p.y = -1e4
    this.bugs.count = n
    this.bugs.visible = n > 0 && eye.distanceTo(this.places[0].p) < 50
    this.bugs.instanceMatrix.needsUpdate = true
  }
  private fly(dt: number, t: number) {
    const f = this.flock
    this.bats.count = 0
    if (!f) return
    f.t += dt
    if (f.t > 6) {
      this.flock = undefined
      return
    }
    for (let i = 0; i < 70; i++) {
      const r = dice(i + 7),
        a = r() * 6.28 + f.t * (2 + r() * 2) * (r() < 0.5 ? 1 : -1),
        d = 1 + f.t * (1.5 + r() * 2.5),
        y =
          f.y +
          Math.sin(f.t * 2 + i) * 1.3 -
          Math.sin(Math.min(1, f.t / 2) * 3.14) * 4 +
          Math.max(0, f.t - 3) * 3
      const flap = Math.sin(t * 38 + i * 2) * 0.9
      m4.compose(
        a3.set(f.x + Math.cos(a) * d, y, f.z + Math.sin(a) * d),
        q4.setFromEuler(new T.Euler(0, -a, flap * 0.5)),
        b3.set(0.75 + Math.abs(flap) * 0.5, 1, 1),
      )
      this.bats.setMatrixAt(i, m4)
    }
    this.bats.count = 70
    this.bats.instanceMatrix.needsUpdate = true
  }
}
