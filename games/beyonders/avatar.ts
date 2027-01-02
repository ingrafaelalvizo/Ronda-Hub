// Characters. One skinned mesh per character, plus one billboard mesh for saber blades and jet flames.
import * as T from 'three'
import { matter, repaint, type Matter } from './matter'
import type { Tool } from './data'
import { colorSlots, partKeys, type Look } from './look'
import { arms, bulk, drawBody } from './outfit-body'
import { drawHead } from './outfit-head'
import { drawCape, drawGun, drawHilt, drawPack, edges, pieces, type Edge } from './outfit-gear'
import { Motion, reach, saberHand, idle, type Act, type Chain, type Kit2, type Pose } from './motion'
import { freeDoll, physics, points, sample, takeDoll, type Ragdoll } from './ragdoll'
import { B, bind, Kit, names, type P3 } from './rig'

export { idle, type Act, type Pose }
const { clamp, lerp, smoothstep: ss } = T.MathUtils
// ---- Shared geometry ---- Kept while any character uses it, then for a while longer.
type Shape = { g: T.BufferGeometry; users: number; pivot: P3 }
const shapes = new Map<string, Shape>()
function take(key: string, make: () => { g: T.BufferGeometry; pivot: P3 }) {
  let s = shapes.get(key)
  if (!s) shapes.set(key, (s = { ...make(), users: 0 }))
  s.users++
  if (shapes.size > 90)
    for (const [k, old] of shapes)
      if (!old.users) {
        old.g.dispose()
        shapes.delete(k)
        if (shapes.size <= 60) break
      }
  return s
}
const silhouette = (l: Look) => partKeys.map((k) => l[k]).join('/')
function weapon(k: Kit, l: Look, tool: Tool | null) {
  if (!tool) return
  k.to('weapR')
  if (tool === 'saber') {
    drawHilt(k, l.hilt)
    if (l.hilt === 'twin') drawHilt(k.to('weapL'), 'twin')
  } else {
    drawGun(k, tool)
    if (tool === 'pistols') drawGun(k.to('weapL'), 'pistols')
  }
}
// `bust` keeps the head sharp and the rest cheap, for portraits.
// `bare` shows the face and hangs a solid helmet on its own bone.
export function sculpt(l: Look, tool: Tool | null, lite = false, bust = false, bare = false) {
  const k = new Kit(lite || bust)
  drawBody(k, l)
  drawCape(k, l)
  drawPack(k, l)
  k.lite = lite
  drawHead(k, l, bare)
  weapon(k, l, tool)
  return { g: k.build(), pivot: k.pivot }
}
// A weapon on its own, for shop windows and the wardrobe.
export function weaponShape(l: Look, tool: Tool) {
  const k = new Kit()
  weapon(k, l, tool)
  return k.build()
}
export const stature = (l: Look) =>
  l.height * ({ elder: 0.66, amphibian: 1.02, droid: 1.03 }[l.species as string] ?? 1)

// ---- Blades and flames ----
const quads = 6
function beamGeometry() {
  const corner: number[] = [],
    id: number[] = [],
    index: number[] = []
  for (let i = 0; i < quads; i++) {
    for (const [x, y] of [
      [-1, 0],
      [1, 0],
      [1, 1],
      [-1, 1],
    ]) {
      corner.push(x, y, 0)
      id.push(i)
    }
    index.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3)
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(corner, 3))
  g.setAttribute('id', new T.Float32BufferAttribute(id, 1))
  g.setIndex(index)
  return g
}
let quadShape: T.BufferGeometry | undefined
class Beams {
  a = Array.from({ length: quads }, () => new T.Vector3())
  b = Array.from({ length: quads }, () => new T.Vector3())
  // Radius, halo size, 1 for flames, strength.
  k = Array.from({ length: quads }, () => new T.Vector4())
  tint = { value: new T.Color() }
  time = { value: 0 }
  mesh: T.Mesh
  constructor() {
    quadShape ??= beamGeometry()
    const m = new T.ShaderMaterial({
      uniforms: {
        a: { value: this.a },
        b: { value: this.b },
        k: { value: this.k },
        tint: this.tint,
        time: this.time,
      },
      vertexShader: /* glsl */ `
        attribute float id; uniform vec3 a[${quads}], b[${quads}]; uniform vec4 k[${quads}];
        varying vec2 vP; flat varying vec2 vA, vB; flat varying vec4 vK;
        void main(){
          int i = int(id + .5); vK = k[i];
          if (vK.w < .01) { gl_Position = vec4(2., 2., 2., 1.); return; }
          vec3 A = (viewMatrix * vec4(a[i], 1.)).xyz, C = (viewMatrix * vec4(b[i], 1.)).xyz;
          vec2 d = C.xy - A.xy; float l = length(d); d = l > 1e-4 ? d / l : vec2(0., 1.);
          vec3 p = mix(A, C, position.y); float pad = vK.x + vK.y;
          p.xy += d * pad * (position.y * 2. - 1.) + vec2(-d.y, d.x) * pad * position.x;
          p.z += vK.x * .8; vP = p.xy; vA = A.xy; vB = C.xy;
          gl_Position = projectionMatrix * vec4(p, 1.);
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 tint; uniform float time; varying vec2 vP; flat varying vec2 vA, vB; flat varying vec4 vK;
        void main(){
          vec2 q = vP - vA, e = vB - vA; float h = clamp(dot(q, e) / max(dot(e, e), 1e-6), 0., 1.), d = length(q - e * h);
          if (vK.z > .5) {
            float r = vK.x * mix(1., .12, h), body = smoothstep(r * 1.5, 0., d) * (1. - h * .8);
            vec3 c = mix(vec3(.55, .8, 1.6), vec3(1.7, .65, .16), smoothstep(.05, .55, h)) * 2.6 + vec3(2.5) * smoothstep(r * .6, 0., d) * (1. - h);
            gl_FragColor = vec4(c * body * vK.w, 0.);
          } else {
            float pulse = .96 + .04 * sin(time * 53. + h * 9.);
            float core = smoothstep(vK.x, vK.x * .55, d), halo = exp(-max(0., d - vK.x * .6) / (vK.y * .2));
            halo *= smoothstep(vK.x + vK.y, vK.x + vK.y * .4, d);
            vec3 c = mix(vec3(1.), tint, .1) * 1.25 * core + tint * halo * 1.9 * pulse * (1. - core * .6);
            gl_FragColor = vec4(c, core) * vK.w;
          }
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      blending: T.CustomBlending,
      blendSrc: T.OneFactor,
      blendDst: T.OneMinusSrcAlphaFactor,
      blendEquation: T.AddEquation,
    })
    this.mesh = new T.Mesh(quadShape, m)
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = 20
    this.mesh.visible = false
  }
  set(i: number, r: number, halo: number, flame: number, power: number) {
    this.k[i].set(r, halo, flame, power)
  }
  dispose() {
    ;(this.mesh.material as T.Material).dispose()
  }
}

const inverse = (at: P3) => new T.Matrix4().makeTranslation(-at[0], -at[1], -at[2])
const world = new T.Matrix4(),
  one = new T.Vector3(1, 1, 1),
  nil = new T.Vector3(1e-4, 1e-4, 1e-4)
// Bones are kept out of the scene graph. Their matrices live in the space of the mesh, so moving a character around costs
// one matrix, and bones are sent to the graphics card only after a new pose.
class Skeleton extends T.Skeleton {
  dirty = true
  update() {
    if (!this.dirty && this.boneTexture) return
    this.dirty = false
    super.update()
  }
}
class Puppet {
  root = new T.Group()
  protected inner = new T.Group()
  protected bones = names.map(() => new T.Bone())
  protected skeleton: Skeleton
  protected mesh: T.SkinnedMesh
  protected beams = new Beams()
  protected shape: Shape
  protected look: Look
  protected tool: Tool | null
  private key = ''
  material: Matter
  blades: { base: T.Vector3; tip: T.Vector3 }[] = []
  private store = Array.from({ length: 4 }, () => ({ base: new T.Vector3(), tip: new T.Vector3() }))
  constructor(
    look: Look,
    tool: Tool | null,
    private make: (l: Look, tool: Tool | null) => { g: T.BufferGeometry; pivot: P3 },
    protected tag: string,
  ) {
    this.look = look
    this.tool = tool
    this.material = matter({ wear: look.wear, rim: 0.12 })
    this.key = this.name(look, tool)
    this.shape = take(this.key, () => make(look, tool))
    this.skeleton = new Skeleton(
      this.bones,
      names.map((n) => inverse(n === 'lids' ? this.shape.pivot : bind[n])),
    )
    this.mesh = new T.SkinnedMesh(this.shape.g, this.material)
    this.mesh.bindMode = T.DetachedBindMode
    this.mesh.bind(this.skeleton, new T.Matrix4())
    this.mesh.castShadow = this.mesh.receiveShadow = true
    this.mesh.boundingSphere = new T.Sphere(new T.Vector3(0, 0.9, 0), 2.1)
    this.inner.add(this.mesh)
    this.root.add(this.inner, this.beams.mesh)
    this.beams.mesh.matrixWorldAutoUpdate = false
    this.paint()
  }
  private name(l: Look, tool: Tool | null) {
    return this.tag + silhouette(l) + '/' + tool
  }
  private paint() {
    repaint(
      this.material,
      colorSlots.map((c) => this.look.colors[c]),
    )
    this.material.userData.u.wear.value = this.look.wear
    this.beams.tint.value.setHex(this.look.blade)
  }
  protected change(look: Look, tool: Tool | null) {
    const key = this.name(look, tool)
    this.look = look
    this.tool = tool
    if (key !== this.key) {
      const old = this.shape
      this.key = key
      this.shape = take(key, () => this.make(look, tool))
      old.users--
      this.mesh.geometry = this.shape.g
      this.skeleton.boneInverses[B.lids].copy(inverse(this.shape.pivot))
      this.skeleton.dirty = true
    }
    this.paint()
  }
  // Copies a solved pose into the bones.
  protected put(c: Chain) {
    for (let i = 0; i < names.length; i++) {
      const b = this.bones[i]
      b.matrixWorld.compose(c.pos[i], c.quat[i], b.scale)
    }
    this.skeleton.dirty = true
  }
  protected world(bone: number) {
    return world.multiplyMatrices(this.mesh.matrixWorld, this.bones[bone].matrixWorld)
  }
  protected refreshBlades(power: number, t: number, lit: boolean, off = power) {
    const list = this.tool === 'saber' ? edges[this.look.hilt] : none
    this.blades.length = 0
    this.beams.time.value = t
    let n = this.blade(list, B.weapR, power, t, lit, 0)
    if (this.look.hilt === 'twin') n = this.blade(list, B.weapL, off, t, lit, n)
    for (let i = n; i < 4; i++) this.beams.set(i, 0, 0, 0, 0)
    return power > 0.02 && list.length > 0
  }
  private blade(list: Edge[], bone: number, on: number, t: number, lit: boolean, n: number) {
    if (!list.length) return n
    const m = this.world(bone)
    for (const e of list) {
      const s = this.store[n]
      s.base.fromArray(e.at).applyMatrix4(m)
      s.tip
        .set(
          e.at[0] + e.dir[0] * e.len * on,
          e.at[1] + e.dir[1] * e.len * on,
          e.at[2] + e.dir[2] * e.len * on,
        )
        .applyMatrix4(m)
      this.beams.a[n].copy(s.base)
      this.beams.b[n].copy(s.tip)
      this.beams.set(n, e.r * (0.72 + Math.sin(t * 61 + n) * 0.02), 0.085, 0, on > 0.02 ? 1 : 0)
      if (lit && on > 0.3) this.blades.push(s)
      n++
    }
    return n
  }
  hand(side: -1 | 1, out = new T.Vector3()) {
    return out.set(-side * 0.02, -0.1, 0).applyMatrix4(this.world(side < 0 ? B.handL : B.handR))
  }
  dispose() {
    this.shape.users--
    this.skeleton.dispose()
    this.material.dispose()
    this.beams.dispose()
    this.root.removeFromParent()
  }
}
const none: Edge[] = []

// ---- Loose weapons ---- They slip out of the hand, tumble and come to rest on their side.
const wv = new T.Vector3(),
  wq = new T.Quaternion(),
  wr = new T.Quaternion(),
  flat = new T.Quaternion(),
  sideways = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 0, 1), Math.PI / 2),
  Y = new T.Vector3(0, 1, 0)
class Loose {
  mesh: T.Mesh
  private shape: Shape
  private v = new T.Vector3()
  private spin = new T.Vector3()
  private age = 0
  still = false
  constructor(look: Look, tool: Tool, material: T.Material, at: T.Matrix4, v: T.Vector3) {
    this.shape = takeWeapon(look, tool)
    this.mesh = new T.Mesh(this.shape.g, material)
    this.mesh.castShadow = this.mesh.receiveShadow = true
    at.decompose(this.mesh.position, this.mesh.quaternion, this.mesh.scale)
    this.v.copy(v).add(wv.set((Math.random() - 0.5) * 0.8, 0.7, (Math.random() - 0.5) * 0.8))
    this.spin.set((Math.random() - 0.5) * 7, (Math.random() - 0.5) * 7, (Math.random() - 0.5) * 9)
  }
  update(dt: number) {
    if (this.still) return
    const { position: p, quaternion: q } = this.mesh,
      floor = physics.floor(p.x, p.z, p.y + 0.3) + 0.035 * this.mesh.scale.y,
      step = Math.min(dt, 0.05)
    this.age += step
    this.v.y -= 12.5 * step
    p.addScaledVector(this.v, step)
    const w = this.spin.length()
    if (w > 0.01) q.premultiply(wq.setFromAxisAngle(wv.copy(this.spin).divideScalar(w), w * step)).normalize()
    if (p.y > floor) return
    p.y = floor
    if (this.v.y < -1.6) this.v.y *= -0.22
    else this.v.y = 0
    this.v.x *= Math.exp(-step * 9)
    this.v.z *= Math.exp(-step * 9)
    this.spin.multiplyScalar(Math.exp(-step * 14))
    // Roll onto the nearer side.
    wv.set(0, 0, -1).applyQuaternion(q)
    const yaw = Math.atan2(-wv.x, -wv.z)
    flat.setFromAxisAngle(Y, yaw).multiply(wr.copy(sideways))
    wr.copy(flat).multiply(wq.setFromAxisAngle(wv.set(0, 0, 1), Math.PI))
    q.slerp(Math.abs(q.dot(flat)) > Math.abs(q.dot(wr)) ? flat : wr, 1 - Math.exp(-step * 13))
    if (this.age > 2.5) this.still = true
  }
  dispose() {
    this.shape.users--
    this.mesh.removeFromParent()
  }
}
// Weapon alone, with its grip at the origin.
export function takeWeapon(l: Look, tool: Tool): Shape {
  return take('arm/' + tool + (tool === 'saber' ? l.hilt : ''), () => {
    const k = new Kit()
    k.to('weapR')
    if (tool === 'saber') drawHilt(k, l.hilt)
    else drawGun(k, tool)
    const g = k.build(),
      at = bind.weapR
    g.translate(-at[0], -at[1], -at[2])
    g.computeBoundingSphere()
    return { g, pivot: k.pivot }
  })
}

type Detail = { lite?: boolean; bust?: boolean; bare?: boolean }
const tagOf = (o: Detail) => (o.lite ? 'lite/' : o.bust ? 'bust/' : '') + (o.bare ? 'bare/' : '')
const was = new Float64Array(points * 3),
  now = new Float64Array(points * 3),
  drift = new T.Vector3()
export class Avatar extends Puppet {
  height = 1.8
  // Set by the crowd: loose parts of droids (1 head, 2 left arm, 4 right arm) and whether the body may use a ragdoll.
  loose = 0
  cheap = false
  // How hard the body hit the floor in this frame, for sound and dust.
  knock = 0
  private motion = new Motion()
  private kit: Kit2 = { tool: null, hilt: 'classic', pivot: [0, 0, 0], back: 0.15, thigh: false }
  private yaw = 0
  private spin = 0
  private act: Act = 'none'
  private o: Detail
  private doll?: Ragdoll
  private limp = false // fallen: by ragdoll, or by a clip when `doll` was never there
  private settled = false
  private gun?: Loose
  private armed = true // the weapon is still on the body
  private go = { x: 0, z: 0, yaw: 0 }
  private px = NaN
  private pz = 0
  private py = 0
  private v = new T.Vector3()
  private sore = 0
  constructor(look: Look, tool: Tool | null, o: Detail = {}) {
    super(look, tool, (l, w) => sculpt(l, w, o.lite, o.bust, o.bare), tagOf(o))
    this.o = o
    this.fit()
    this.pose(idle, 0.016, 0)
    this.motion.snap()
  }
  get lite() {
    return !!this.o.lite
  }
  // Recolors in place. Geometry changes only when a part does.
  set(look: Look, tool: Tool | null) {
    if (tool !== this.tool) this.motion.blend(0.2)
    this.change(look, tool)
    this.fit()
  }
  // Swaps the model for a cheaper or a finer one. The motion goes on.
  setLite(lite: boolean) {
    if (lite === this.lite) return
    this.o.lite = lite
    this.detail()
  }
  private detail() {
    const o = this.o
    this.tag = tagOf(o)
    this.change(this.look, this.tool)
    this.kit.pivot = this.shape.pivot
  }
  private fit() {
    const l = this.look,
      k = stature(l)
    this.height = 1.8 * k
    this.inner.scale.setScalar(k)
    this.kit.tool = this.tool
    this.kit.hilt = l.hilt
    this.kit.pivot = this.shape.pivot
    this.kit.back =
      0.125 +
      bulk[l.torso] +
      (l.cape === 'none' || l.cape === 'kama' ? 0 : 0.035) +
      (l.pack === 'none' ? 0 : l.pack === 'rucksack' ? 0.17 : 0.1)
    const b = l.build - 0.4,
      trunk = 1 + b * 0.26,
      limb = 1 + b * 0.34
    this.motion.wide = 1 + b * 0.2
    for (const n of ['hips', 'waist', 'chest'] as const) this.bones[B[n]].scale.set(trunk, 1, 1 + b * 0.36)
    for (const n of ['armL', 'armR', 'thighL', 'thighR'] as const) this.bones[B[n]].scale.set(limb, 1, limb)
    for (const n of ['foreL', 'foreR', 'shinL', 'shinR'] as const)
      this.bones[B[n]].scale.set(1 + b * 0.24, 1, 1 + b * 0.24)
    for (const n of ['cape1', 'cape2', 'cape3'] as const) this.bones[B[n]].scale.set(trunk, 1, 1)
  }
  private arm(on: boolean) {
    if (on === this.armed) return
    this.armed = on
    for (const b of [B.weapL, B.weapR]) this.bones[b].scale.copy(on ? one : nil)
  }
  // ---- Falling ----
  private fall(p: Pose, dt: number, t: number) {
    const { root, motion: m } = this,
      k = this.inner.scale.x,
      at = root.position,
      yaw = root.rotation.y
    this.limp = true
    this.settled = false
    const first = !Number.isFinite(this.px),
      c = Math.cos(yaw),
      s = Math.sin(yaw),
      quick = m.pace > 1.5 && m.mode === 'go',
      // Runners fall the way they run, everybody else away from the shooter in front.
      lx = quick ? p.dx : (Math.random() - 0.5) * 0.9,
      lz = quick ? p.dz : 1
    if (first || this.cheap) {
      const hit = first ? undefined : physics.near(at.x, at.y, at.z)
      // Shot in the back: onto the face.
      const front = hit && !hit.r ? -hit.dx * s - hit.dz * c > 0.2 : quick && p.dz < 0
      return m.drop(front ? 'front' : Math.random() < 0.3 ? 'side' : 'back')
    }
    const drawn = m.draw > 0.5
    // The server stops a body at once, the fall keeps its speed.
    drift.copy(this.v).multiplyScalar(0.62)
    sample(m, at.x - drift.x * dt, this.py, at.z - drift.z * dt, this.yaw, k, was)
    m.update({ ...p, dead: false, down: m.mode === 'down', speed: 0 }, dt, t, this.kit, k, 0)
    sample(m, at.x, at.y, at.z, yaw, k, now)
    const doll = takeDoll()
    if (drawn && this.tool) {
      this.put(m)
      root.updateWorldMatrix(true, true)
      this.gun = new Loose(this.look, this.tool, this.material, this.world(B.weapR), drift)
      root.parent?.add(this.gun.mesh)
      this.arm(false)
    }
    if (!doll) return m.drop(quick && p.dz < 0 ? 'front' : 'back')
    const l = this.look
    doll.start(now, was, dt, {
      k,
      wide: m.wide,
      pack: l.pack === 'none' ? 0 : l.pack === 'rucksack' ? 0.15 : 0.11,
      loose: this.loose,
    })
    const fx = lx * c + lz * s,
      fz = -lx * s + lz * c
    if (quick) doll.trip(fx, fz)
    else doll.buckle(-s, -c, 1)
    doll.strike(at.x, at.y, at.z, fx, fz)
    m.limp()
    this.doll = doll
  }
  private rise() {
    this.limp = this.settled = false
    this.loose = 0
    this.arm(true)
    if (this.doll) freeDoll(this.doll)
    this.doll = undefined
    this.gun?.dispose()
    this.gun = undefined
  }
  // True while nothing on the body moves any more.
  get asleep() {
    return this.settled && (!this.gun || this.gun.still)
  }
  pose(p: Pose, dt: number, t: number) {
    const step = clamp(dt, 0.0005, 0.1),
      m = this.motion,
      { position: at } = this.root,
      yaw = this.root.rotation.y,
      dead = !!p.dead && p.down
    this.knock = 0
    if (!dead && this.limp) this.rise()
    if (dead && !this.limp) this.fall(p, step, t)
    this.gun?.update(step)
    if (this.settled) return this.remember(at, yaw)
    if (this.doll) {
      const d = this.doll
      d.home(at.x, at.z)
      d.step(step)
      this.knock = d.knocks
      d.write(m, at.x, at.y, at.z, yaw)
      m.bodyPos.set(0, 0, 0)
      m.bodyQuat.identity()
      m.slack(step)
      m.finish(p, step, t, this.kit, 0, false)
      if (!d.awake) {
        freeDoll(d)
        this.doll = undefined
        this.settled = true
      }
    } else {
      const turn = Math.atan2(Math.sin(yaw - this.yaw), Math.cos(yaw - this.yaw)),
        known = Number.isFinite(this.px),
        k = this.inner.scale.x
      this.spin += (clamp(turn / step, -9, 9) - this.spin) * (1 - Math.exp(-step * 10))
      // How far the root moved, in its own frame.
      const dx = known ? (at.x - this.px) / k : 0,
        dz = known ? (at.z - this.pz) / k : 0,
        c = Math.cos(this.yaw),
        s = Math.sin(this.yaw)
      this.go.x = dx * c - dz * s
      this.go.z = dx * s + dz * c
      this.go.yaw = known ? turn : 0
      if (Math.hypot(this.go.x, this.go.z) > 1.5) m.snap()
      if (m.fine && !p.air && p.sit === 'none' && physics.terrain) this.ground(p, k)
      else m.rise[0] = m.rise[1] = 0
      if (p.hurt > this.sore + 0.3) {
        const hit = physics.near(at.x, at.y, at.z, 0, 0.35)
        if (hit)
          m.hit(
            hit.dx * Math.cos(yaw) - hit.dz * Math.sin(yaw),
            hit.dx * Math.sin(yaw) + hit.dz * Math.cos(yaw),
          )
      }
      this.sore = p.hurt
      m.update(p, step, t, this.kit, k, this.spin, this.go)
      if (this.limp && m.done) this.settled = true
    }
    if (!this.limp && Number.isFinite(this.px)) {
      drift.set((at.x - this.px) / step, 0, (at.z - this.pz) / step).clampLength(0, 7.5)
      this.v.lerp(drift, 1 - Math.exp(-step * 20))
    }
    this.remember(at, yaw)
    // The face appears while both hands hold the helmet.
    const bare = m.cap > 0
    if (bare !== !!this.o.bare && this.look.species !== 'droid') {
      this.o.bare = bare
      this.detail()
    }
    this.put(m)
    this.inner.position.copy(m.bodyPos)
    this.inner.quaternion.copy(m.bodyQuat)
    this.act = p.act
    const heat = this.material.userData.u.heat
    heat.value += ((p.heat ?? 0) - heat.value) * (1 - Math.exp(-step * 9))
    this.root.updateWorldMatrix(true, true)
    let on = this.refreshBlades(m.ignite, t, m.lit, m.ignite * m.offhand)
    // Jet flames under the pack, or under the boots without one.
    for (let i = 0; i < 2; i++) {
      this.beams.set(4 + i, 0.042, 0.05, 1, p.jet ? 1 : 0)
      if (!p.jet) continue
      const s = i ? 1 : -1,
        pack = this.look.pack === 'jetpack',
        bone = this.world(pack ? B.chest : i ? B.footR : B.footL),
        z =
          0.122 +
          bulk[this.look.torso] +
          (this.look.cape === 'none' || this.look.cape === 'kama' ? 0 : 0.03) +
          0.045,
        len = 0.34 + Math.sin(t * 47 + i * 2) * 0.05 + Math.sin(t * 31 + i) * 0.04
      this.beams.a[4 + i].set(pack ? s * 0.088 : 0, pack ? -0.1 : -0.09, pack ? z : 0).applyMatrix4(bone)
      this.beams.b[4 + i]
        .set(pack ? s * 0.088 : 0, (pack ? -0.1 : -0.09) - len, pack ? z + 0.03 : 0)
        .applyMatrix4(bone)
      on = true
    }
    this.beams.mesh.visible = on
  }
  private remember(at: T.Vector3, yaw: number) {
    this.px = at.x
    this.py = at.y
    this.pz = at.z
    this.yaw = yaw
  }
  // Steps and slopes under each foot.
  private ground(p: Pose, k: number) {
    const { position: at, rotation } = this.root,
      c = Math.cos(rotation.y),
      s = Math.sin(rotation.y),
      m = this.motion
    for (let i = 0; i < 2; i++) {
      const f = m.pos[i ? B.footR : B.footL],
        x = (f.x * c + f.z * s) * k + at.x,
        z = (-f.x * s + f.z * c) * k + at.z
      m.rise[i] = (physics.floor(x, z, at.y + 0.4) - at.y) / k
    }
    void p
  }
  // Takes the lost weapon along when a body sinks into the ground.
  sink(d: number) {
    if (this.gun) this.gun.mesh.position.y -= d
  }
  // Crowds further away skip feet and fingers.
  set fine(on: boolean) {
    this.motion.fine = on
  }
  // Distance to a wall behind the back, 0 for none.
  set wall(d: number) {
    this.motion.back = d
  }
  head(out = new T.Vector3()) {
    return out.set(0, 0.12, 0).applyMatrix4(this.world(B.head))
  }
  muzzle(out = new T.Vector3()) {
    if (this.act === 'rocket' || this.act === 'flame' || this.act === 'whip')
      return out.set(0, -0.16, 0).applyMatrix4(this.world(B.handL))
    if (!this.tool || this.tool === 'saber') return this.hand(1, out)
    const left = this.tool === 'pistols' && this.motion.left
    return out.fromArray(pieces[this.tool].muzzle).applyMatrix4(this.world(left ? B.weapL : B.weapR))
  }
  dispose() {
    if (this.doll) freeDoll(this.doll)
    this.doll = undefined
    this.gun?.dispose()
    super.dispose()
  }
}

// ---- First person ---- Shoulders stay below the camera. Everything is solved in camera space.
const wantG = [new T.Vector3(), new T.Vector3()],
  wantD = [new T.Vector3(), new T.Vector3()],
  hint = new T.Vector3(),
  turn = new T.Quaternion(),
  tmp = new T.Vector3(),
  up = new T.Vector3(),
  side = new T.Vector3(),
  back = new T.Vector3(),
  basis = new T.Matrix4(),
  tilt = new T.Quaternion().setFromAxisAngle(new T.Vector3(1, 0, 0), Math.PI / 2)
function armsOnly(l: Look, tool: Tool | null) {
  const k = new Kit()
  arms(k, l, 'L')
  arms(k, l, 'R')
  weapon(k, l, tool)
  return { g: k.build(), pivot: k.pivot }
}
type Cut = [number, P3, P3]
const cuts: Record<'swing1' | 'swing2' | 'swing3', Cut[]> = {
  swing1: [
    [0, [0.17, -0.24, -0.42], [-0.3, 0.84, -0.44]],
    [0.07, [0.34, 0.02, -0.34], [0.42, 0.86, 0.2]],
    [0.16, [0.12, -0.08, -0.56], [0.1, 0.5, -0.86]],
    [0.24, [-0.16, -0.26, -0.48], [-0.86, -0.1, -0.5]],
    [0.34, [-0.28, -0.36, -0.36], [-0.88, -0.45, 0.1]],
    [0.5, [0.17, -0.24, -0.42], [-0.3, 0.84, -0.44]],
  ],
  swing2: [
    [0, [0.17, -0.24, -0.42], [-0.3, 0.84, -0.44]],
    [0.07, [-0.24, -0.16, -0.38], [-0.9, 0.2, 0.3]],
    [0.16, [-0.04, -0.15, -0.55], [-0.4, 0.12, -0.9]],
    [0.24, [0.22, -0.13, -0.48], [0.8, 0.2, -0.55]],
    [0.34, [0.38, -0.14, -0.3], [0.85, 0.4, 0.3]],
    [0.5, [0.17, -0.24, -0.42], [-0.3, 0.84, -0.44]],
  ],
  swing3: [
    [0, [0.17, -0.24, -0.42], [-0.3, 0.84, -0.44]],
    [0.09, [0.06, 0.12, -0.32], [0, 0.8, 0.6]],
    [0.18, [0.04, 0.02, -0.54], [0, 0.75, -0.66]],
    [0.26, [0.01, -0.24, -0.58], [-0.05, -0.1, -1]],
    [0.36, [0.0, -0.4, -0.45], [-0.1, -0.7, -0.7]],
    [0.54, [0.17, -0.24, -0.42], [-0.3, 0.84, -0.44]],
  ],
}
const shoulders: P3 = [0.2, -0.34, 0.06],
  slapAt = 0.3,
  slapEvery = 0.85
// Seconds since the last slap on the vents.
const slap = (t: number) => (t < slapAt ? 0 : (t - slapAt) % slapEvery)
const away = new T.Vector3()
// Nobody sees the shoulders in first person, so they follow when a hand has to reach further than an arm.
function follow(c: Chain, arm: number, to: T.Vector3) {
  away.subVectors(c.pos[arm], to)
  const d = away.length()
  if (d > 0.5) c.pos[arm].copy(to).addScaledVector(away, 0.5 / d)
}
// Glass in the sight. The reticle is drawn by angle, so it sits on the target whatever the eye or the gun does.
function sightGlass() {
  const m = new T.ShaderMaterial({
    uniforms: { tint: { value: new T.Color() }, on: { value: 0 }, round: { value: 1 } },
    vertexShader: `varying vec3 vP, vA, vU; varying vec2 vQ; void main(){ vec4 p = modelViewMatrix * vec4(position, 1.); vP = p.xyz; vQ = position.xy;
      mat3 m = mat3(modelViewMatrix); vA = normalize(m * vec3(0., 0., -1.)); vU = normalize(m * vec3(0., 1., 0.)); gl_Position = projectionMatrix * p; }`,
    fragmentShader: `uniform vec3 tint; uniform float on, round; varying vec3 vP, vA, vU; varying vec2 vQ;
      void main(){
        float edge = round > .5 ? length(vQ) : max(abs(vQ.x), abs(vQ.y));
        if (edge > 1.) discard;
        vec3 d = normalize(vP), A = normalize(vA), U = normalize(vU), R = cross(A, U);
        vec2 q = vec2(dot(d, R), dot(d, U)) / max(.01, dot(d, A));
        float l = length(q), w = fwidth(l) + 1e-5;
        float mark = smoothstep(w * 1.6, w * .6, abs(l - .0125));
        vec2 a = abs(q);
        mark *= step(.0045, min(a.x, a.y)); // four arcs
        float tick = max(smoothstep(w * 1.4, w * .5, a.x) * step(.0165, a.y) * step(a.y, .0225) * step(q.y, 0.), smoothstep(w * 1.4, w * .5, a.y) * step(.0165, a.x) * step(a.x, .0225));
        mark = max(mark, tick) * on;
        float rim = smoothstep(.8, 1., edge);
        gl_FragColor = vec4(tint * (mark * 1.9 + .01 + rim * .03), .03 + rim * .1);
        #include <colorspace_fragment>
      }`,
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    blending: T.CustomBlending,
    blendSrc: T.OneFactor,
    blendDst: T.OneMinusSrcAlphaFactor,
  })
  const o = new T.Mesh(new T.PlaneGeometry(2, 2), m)
  o.renderOrder = 19
  return o
}
export class Hands extends Puppet {
  private glass = sightGlass()
  private glassAt = new T.Matrix4()
  private c = {
    pos: names.map((n) => new T.Vector3().fromArray(bind[n])),
    quat: names.map(() => new T.Quaternion()),
  }
  private g = [new T.Vector3(0.17, -0.7, -0.3), new T.Vector3(-0.17, -0.7, -0.3)]
  private d = [new T.Vector3(0, 0, -1), new T.Vector3(0, 0, -1)]
  private draw = 0
  private ignite = 0
  private aim = 0
  private kick = 0
  private left = false
  private phase = 0
  private act: Act = 'none'
  constructor(look: Look, tool: Tool | null) {
    super(look, tool, armsOnly, 'hands/')
    this.mesh.frustumCulled = false
    this.mesh.castShadow = false
    this.glass.matrixAutoUpdate = false
    this.inner.add(this.glass)
    this.fit()
    this.pose(idle, 0.016, 0)
  }
  set(look: Look, tool: Tool | null) {
    this.change(look, tool)
    this.fit()
  }
  private fit() {
    const m = this.tool && this.tool !== 'saber' ? pieces[this.tool] : undefined,
      g = m?.glass,
      u = this.glass.material.uniforms
    this.glass.visible = !!g
    if (!g) return
    this.glassAt.makeScale(g[0], g[1], 1).setPosition(0, m.sight[1], g[2])
    u.round.value = g[0] === g[1] ? 1 : 0
    u.tint.value.setHex(this.look.colors.accent).lerp(new T.Color(0xffffff), 0.25)
  }
  dispose() {
    this.glass.geometry.dispose()
    this.glass.material.dispose()
    super.dispose()
  }
  pose(p: Pose, dt: number, t: number) {
    const step = clamp(dt, 0.0005, 0.1),
      near = (r: number) => 1 - Math.exp(-r * step),
      tool = this.tool,
      c = this.c
    if (p.held === 'freeze') return
    const gone =
      p.down ||
      p.held !== 'none' ||
      p.act === 'lightning' ||
      p.act === 'cheer' ||
      p.act === 'dance' ||
      p.act === 'beam' ||
      !tool
    const out = p.drawn && !gone
    this.draw = clamp(this.draw + (out ? step * 4.2 : -step * 5), 0, 1)
    const lit = tool === 'saber' && out && this.draw > 0.5
    this.ignite = clamp(this.ignite + (lit ? step * 6 : -step * 7), 0, 1)
    this.aim += ((p.aim ? 1 : 0) - this.aim) * near(16)
    if (p.kick > this.kick + 0.25) this.left = !this.left
    this.kick += (p.kick - this.kick) * near(p.kick > this.kick ? 70 : 16)
    const walk = p.air ? 0 : Math.min(1, p.speed / 4),
      run = ss(p.speed, 5.2, 7.4) * (1 - this.aim)
    this.phase += step * (1.1 + p.speed * 0.21)
    const bx = Math.sin(this.phase * 6.283) * 0.011 * walk,
      by =
        -Math.abs(Math.cos(this.phase * 6.283)) * 0.014 * walk +
        Math.sin(t * 1.5) * 0.0025 +
        clamp(-p.vy * 0.006, -0.05, 0.05) * (p.air ? 1 : 0),
      a = this.aim,
      hide = -0.55 * (1 - ss(this.draw, 0, 0.9))
    let rate = 17
    const pair = tool === 'pistols' || (tool === 'saber' && this.look.hilt === 'twin'),
      swing = tool === 'saber' && (p.act === 'swing1' || p.act === 'swing2' || p.act === 'swing3')
    if (swing) {
      for (let i = 0; i < 2; i++) this.cut(cuts[p.act as 'swing1'], Math.max(0, p.actT - i * 0.06), i)
      rate = 46
    } else if (tool === 'saber') {
      wantG[0].set(0.17, -0.24, -0.42)
      wantD[0].set(-0.3, 0.84, -0.44)
      if (this.look.hilt === 'staff') wantD[0].set(-0.82, 0.5, -0.3)
      if (p.act === 'block') {
        wantG[0].set(0.17, -0.1, -0.5)
        wantD[0].set(-0.9, 0.42, -0.12)
        rate = 26
      }
      wantG[0].lerp(tmp.set(0.3, -0.3, -0.3), run)
      wantD[0].lerp(tmp.set(0.5, 0.45, 0.4), run)
      wantG[1].set(-wantG[0].x - 0.05, wantG[0].y - 0.03, wantG[0].z + 0.03)
      wantD[1].set(-wantD[0].x, wantD[0].y, wantD[0].z)
    } else {
      // The sight line of the gun lies on the line of sight of the eye.
      const m = pieces[(tool ?? 'rifle') as 'rifle']
      wantG[0].set(
        lerp(pair ? 0.17 : 0.155, -m.sight[0], a),
        lerp(tool === 'repeater' ? -0.25 : pair ? -0.2 : -0.2, -m.sight[1], a),
        lerp(pair ? -0.43 : -0.33, -m.eye - m.sight[2], a),
      )
      wantD[0].set(lerp(-0.045, 0, a), lerp(0.02, 0, a), -1)
      wantG[0].lerp(tmp.set(0.16, -0.25, -0.3), run)
      wantD[0].lerp(tmp.set(-0.72, 0.2, -0.65), run * (pair ? 0.5 : 1))
      wantG[1].set(lerp(-wantG[0].x, -0.15, a), wantG[0].y - a * 0.075, wantG[0].z + a * 0.04)
      wantD[1].set(lerp(-wantD[0].x, 0.12, a), wantD[0].y + a * 0.06, wantD[0].z)
      if (p.act === 'reload') {
        // Tilt the vents up and toward the free hand.
        const u = ss(p.actT, 0, 0.22)
        wantG[0].lerp(tmp.set(pair ? 0.14 : 0.1, -0.19 + Math.sin(p.actT * 23) * 0.0015, -0.35), u)
        wantD[0].lerp(tmp.set(-0.3, 0.3, -0.9), u)
        wantG[1].lerp(tmp.set(-0.14, -0.22, -0.34), u)
        wantD[1].lerp(tmp.set(0.3, 0.34, -0.88), u)
        // Each slap rattles the gun.
        const jolt = Math.exp(-slap(p.actT) * 16) * (p.actT > slapAt ? 1 : 0)
        wantG[0].y -= jolt * 0.012
        wantG[0].x += jolt * 0.01
      }
      const r = pair && this.left ? 0 : this.kick,
        l = pair && this.left ? this.kick : 0
      wantG[0].z += r * 0.035 * (1 - a * 0.5)
      wantD[0].y += r * lerp(0.06, 0.008, a)
      wantG[1].z += l * 0.035
      wantD[1].y += l * 0.06
      if (r || l) rate = 50
    }
    for (let i = 0; i < 2; i++) {
      wantG[i].x += bx * (1 - a * 0.95)
      wantG[i].y += by * (1 - a * 0.95) + hide
      this.g[i].lerp(wantG[i], near(rate))
      this.d[i].lerp(wantD[i].normalize(), near(rate)).normalize()
    }
    const gesture = [
      'push',
      'freeze',
      'choke',
      'throw',
      'rocket',
      'flame',
      'whip',
      'stim',
      'interact',
      'hail',
      'lightning',
      'wave',
      'cheer',
      'talk',
    ].includes(p.act)
    for (const i of [0, 1]) {
      const s = i ? -1 : 1,
        arm = i ? B.armL : B.armR,
        w = i ? B.weapL : B.weapR,
        uses = !!tool && (i === 0 || pair)
      c.pos[arm].set(s * shoulders[0], shoulders[1], shoulders[2])
      const g = tmp.copy(this.g[i])
      hint.set(s * 0.8, -0.7, 0.2)
      if (i === 1 && gesture) this.gesture(p, t, s)
      else if (p.held === 'cuffed') {
        g.set(s * 0.05, -0.27 + by, -0.4)
        reach(c, s, g, null, hint, 0.8)
      } else if (uses) {
        const d = this.d[i]
        back.copy(d).negate()
        up.set(0, 1, 0)
        if (Math.abs(up.dot(back)) > 0.97) up.set(0, 0, 1)
        side.crossVectors(up, back).normalize()
        up.crossVectors(back, side)
        c.quat[w].setFromRotationMatrix(basis.makeBasis(side, up, back))
        follow(c, arm, g)
        if (tool === 'saber') saberHand(d, c.pos[arm], g, turn)
        else turn.copy(c.quat[w]).multiply(tilt)
        reach(c, s, this.g[i], turn, hint, 1)
        c.pos[w]
          .set(-s * 0.024, -0.088, 0)
          .applyQuaternion(c.quat[arm + 2])
          .add(c.pos[arm + 2])
      } else if (
        i === 1 &&
        tool &&
        this.draw > 0.1 &&
        !(tool === 'saber' && (run > 0.5 || this.look.hilt === 'curved'))
      )
        this.support(p)
      else {
        // Empty hands swing into view while moving, one after the other.
        const pump = Math.sin(this.phase * 6.283 * 0.5 + (i ? 3.14 : 0)),
          lift = tool ? run : Math.max(run, walk * 0.45)
        g.set(
          s * lerp(0.24, tool ? 0.24 : 0.2, run),
          lerp(-0.72, tool ? -0.34 : -0.25, lift) + pump * (tool ? 0.05 : 0.07) * walk,
          tool ? -0.3 : lerp(-0.3, -0.44, lift) - pump * 0.09 * walk,
        )
        reach(c, s, g, null, hint, 0.9)
      }
    }
    if (!uses(tool, pair)) c.pos[B.weapL].set(0, -9, 0)
    this.put(c)
    this.act = p.act
    this.glass.matrix.multiplyMatrices(this.bones[B.weapR].matrixWorld, this.glassAt)
    this.glass.material.uniforms.on.value = ss(a, 0.5, 0.95)
    const heat = this.material.userData.u.heat
    heat.value += ((p.heat ?? 0) - heat.value) * near(9)
    this.root.updateWorldMatrix(true, true)
    this.beams.mesh.visible = this.refreshBlades(this.ignite, t, lit)
  }
  // Place of the gun in the right hand, in the space of the camera rig.
  weapon() {
    return this.bones[B.weapR].matrixWorld
  }
  private cut(keys: Cut[], t: number, i: number) {
    let n = 1
    while (n < keys.length - 1 && keys[n][0] < t) n++
    const [t0, g0, d0] = keys[n - 1],
      [t1, g1, d1] = keys[n],
      u = clamp((t - t0) / (t1 - t0), 0, 1),
      s = i ? -1 : 1
    wantG[i].set(s * lerp(g0[0], g1[0], u), lerp(g0[1], g1[1], u), lerp(g0[2], g1[2], u))
    wantD[i].set(s * lerp(d0[0], d1[0], u), lerp(d0[1], d1[1], u), lerp(d0[2], d1[2], u))
  }
  private support(p: Pose) {
    const c = this.c,
      tool = this.tool!
    if (tool === 'saber') {
      back.set(0, 0, 1).applyQuaternion(c.quat[B.weapR])
      tmp.copy(c.pos[B.weapR]).addScaledVector(back, this.look.hilt === 'staff' ? -0.15 : 0.088)
      follow(c, B.armL, tmp)
      saberHand(back.negate(), c.pos[B.armL], tmp, turn)
      reach(c, -1, tmp, turn, hint, 1)
      return
    }
    const fore = pieces[tool].fore
    if (!fore) return
    tmp.fromArray(fore)
    if (p.act === 'reload') {
      // Slap the vents open, then hold them while the heat leaves.
      const u = p.actT,
        off = ss(u, 0.05, 0.2) * (1 - ss(u, slapAt - 0.06, slapAt)),
        again = Math.sin(Math.min(1, slap(u) / 0.3) * Math.PI) * (u > slapAt + slapEvery ? 1 : 0),
        out = Math.max(off, again * 0.45)
      tmp.lerp(up.set(-0.036, 0.055, -0.2), ss(u, 0, 0.16))
      tmp.x -= out * 0.13
      tmp.y += out * 0.05
      tmp.z += out * 0.05
    }
    tmp.applyQuaternion(c.quat[B.weapR]).add(c.pos[B.weapR])
    back.set(0, 0, 1).applyQuaternion(c.quat[B.weapR])
    side.set(0, 1, 0).applyQuaternion(c.quat[B.weapR])
    up.crossVectors(back, side)
    turn.setFromRotationMatrix(basis.makeBasis(side, up, back))
    follow(c, B.armL, tmp)
    reach(c, -1, tmp, turn, hint, 0.8)
  }
  private gesture(p: Pose, t: number, s: number) {
    const u = p.actT,
      c = this.c,
      thrust = ss(u, 0.04, 0.15)
    let curl = 0.1
    back.set(0, 0, -1)
    up.set(0.15, 1, 0)
    tmp.set(-0.13, -0.1, lerp(-0.3, -0.58, thrust))
    if (p.act === 'freeze') curl = 0.35 + Math.sin(t * 23) * 0.04
    else if (p.act === 'choke') {
      curl = 0.6 + Math.sin(t * 17) * 0.04
      tmp.set(-0.12, -0.08 + Math.min(0.08, u * 0.2), -0.52)
      up.set(0.3, 0.7, -0.4)
    } else if (p.act === 'lightning') {
      tmp.set(s * 0.15 + Math.sin(t * 41) * 0.006, -0.12 + Math.sin(t * 37) * 0.006, -0.5)
      up.set(0.2, 0.75, -0.6)
      curl = 0.3
      this.mirror(t)
      c.pos[B.armL].set(-shoulders[0], shoulders[1], shoulders[2])
      tmp.set(s * 0.15 + Math.sin(t * 41) * 0.006, -0.12 + Math.sin(t * 37) * 0.006, -0.5)
      back.set(0, 0, -1)
      up.set(0.2, 0.75, -0.6)
      hint.set(-0.8, -0.7, 0.2)
    } else if (p.act === 'rocket' || p.act === 'flame' || p.act === 'whip') {
      tmp.set(-0.15, -0.14, lerp(-0.3, -0.5, thrust) + Math.exp(-u * 9) * 0.08)
      side.set(0, 1, 0)
      up.set(0, 0, 1)
      back.crossVectors(side, up)
      turn.setFromRotationMatrix(basis.makeBasis(side, up, back))
      return reach(c, -1, tmp, turn, hint, 1, 0.3)
    } else if (p.act === 'throw') {
      const a = ss(u, 0.13, 0.26)
      tmp.set(lerp(-0.34, -0.05, a), lerp(0.1, -0.2, a), lerp(-0.2, -0.55, a))
      curl = u < 0.22 ? 0.8 : 0.1
    } else if (p.act === 'stim' || p.act === 'hail') {
      tmp.set(-0.2, lerp(-0.5, -0.2, thrust), -0.3)
      return reach(c, -1, tmp, null, hint, 1)
    } else if (p.act === 'interact') {
      tmp.set(-0.08 + Math.sin(t * 8) * 0.03, -0.24 + Math.abs(Math.sin(t * 11)) * 0.02, -0.5)
      back.set(0, -0.8, -0.5).normalize()
      up.set(0.1, 0.2, -1)
      curl = 0.3
    } else if (p.act === 'wave') tmp.set(-0.2 + Math.sin(t * 9) * 0.06, 0.02, -0.5)
    // Open palm toward `back`, fingers toward `up`.
    side.copy(back).multiplyScalar(1)
    up.negate()
    up.addScaledVector(side, -up.dot(side)).normalize()
    back.crossVectors(side, up)
    turn.setFromRotationMatrix(basis.makeBasis(side, up, back))
    follow(c, B.armL, tmp)
    reach(c, -1, tmp, turn, hint, curl, 0.5)
  }
  private mirror(t: number) {
    const c = this.c
    c.pos[B.armR].set(shoulders[0], shoulders[1], shoulders[2])
    tmp.set(0.15 + Math.sin(t * 39 + 1) * 0.006, -0.12 + Math.sin(t * 35 + 2) * 0.006, -0.5)
    side.set(0, 0, 1)
    up.set(0.2, -0.75, 0.6)
    up.addScaledVector(side, -up.dot(side)).normalize()
    back.crossVectors(side, up)
    turn.setFromRotationMatrix(basis.makeBasis(side, up, back))
    hint.set(0.8, -0.7, 0.2)
    reach(c, 1, tmp, turn, hint, 0.3, 0.5)
  }
  muzzle(out = new T.Vector3()) {
    if (this.act === 'rocket' || this.act === 'flame' || this.act === 'whip')
      return out.set(0, -0.16, 0).applyMatrix4(this.world(B.handL))
    if (!this.tool || this.tool === 'saber') return this.hand(1, out)
    const left = this.tool === 'pistols' && this.left
    return out.fromArray(pieces[this.tool].muzzle).applyMatrix4(this.world(left ? B.weapL : B.weapR))
  }
}
const uses = (tool: Tool | null, pair: boolean) => !!tool && pair
