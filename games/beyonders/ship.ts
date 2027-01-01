// Every ship in the game. Geometry is built once per hull and shared. A ship costs two draw calls: one skinned hull
// whose rigid bones move wings, turrets and gear, and one additive pass for all its engine flames.
import * as T from 'three'
import { Clay } from '../galaxykeepers/clay'
import { hullSlot, matter, repaint, slot, type Matter } from './matter'
import { hulls, patterns, type HullId, type Paint, type V3 } from './data'
import { Yard, bare, dark, iron, lit, soot, steel } from './shipkit'
import { emblemGeometry } from './emblems'
import { aurora, talon, warden } from './ship-republic'
import { harrow, scarab, stiletto } from './ship-separatist'
import { corsair, jackal, nomad } from './ship-hunter'
import { citadel, hauler, leviathan, liner, raider, shuttle } from './ship-traffic'

export type ShipState = {
  thr: number // 0..1
  boost: number // 0..1
  hurt: number // 0 new .. 1 wrecked
  lost: number // bitmask of broken parts
  combat: boolean // wings open
  landed: boolean
  shieldHit: number // 0..1 flash
  turrets?: [yaw: number, pitch: number][]
}
type Bones = Record<string, T.Bone>
type Motion = { open: number; gear: number; thr: number; t: number }
export type HullDef = {
  panels: number // plate size in metres
  scale: number // pattern size in metres
  stands?: boolean // lands on its tail
  build: (y: Yard) => void
  move?: (b: Bones, k: Motion) => void
}
const defs: Record<HullId, HullDef> = {
  talon,
  warden,
  aurora,
  stiletto,
  scarab,
  harrow,
  jackal,
  nomad,
  corsair,
  hauler,
  shuttle,
  raider,
  liner,
  citadel,
  leviathan,
}
type Built = {
  geometry: T.BufferGeometry
  flames: T.BufferGeometry
  yard: Yard
  bones: { name: string; pivot: V3; part: number }[]
  half: T.Vector3
  centre: T.Vector3
  radius: number
  debris: (T.BufferGeometry | undefined)[]
}
const built = new Map<string, Built>()

// Torn plating and hot wires where a part used to be.
function stump(y: Yard, i: number, size: number) {
  const { at } = y.parts[i],
    to = new T.Vector3(...at).multiplyScalar(-0.45)
  y.on('stump' + i, [at[0] + to.x, at[1] + to.y, at[2] + to.z * 0.2], -1, () => {
    const c = y.c,
      [x, v, z] = [at[0] + to.x, at[1] + to.y, at[2] + to.z * 0.2]
    for (let n = 0; n < (y.lite ? 3 : 11); n++) {
      const r = y.rand,
        a = r() * 6.28,
        k = size * (0.5 + r() * 0.8)
      const spike = new T.ConeGeometry(k * 0.2, k, 3)
      c.mesh(
        spike,
        n % 3 ? soot : iron,
        x + Math.cos(a) * size * 0.3 * r(),
        v + Math.sin(a) * size * 0.25 * r(),
        z + (r() - 0.5) * size,
        1,
        1,
        1,
        {
          ...bare,
          rot: [r() * 3, r() * 3, Math.sign(at[0] || 1) * -1.2 + r() - 0.5],
        },
      )
      spike.dispose()
    }
    if (!y.lite)
      for (let n = 0; n < 4; n++)
        y.chip(
          0xff7a22,
          x + (y.rand() - 0.5) * size * 0.5,
          v + (y.rand() - 0.5) * size * 0.3,
          z + (y.rand() - 0.5) * size * 0.8,
          size * 0.07,
          size * 0.07,
          size * 0.07,
          lit(4),
        )
  })
}
// Long open cones behind each nozzle. `reach` runs from the nozzle to the tip.
function flameGeometry(y: Yard) {
  const p: number[] = [],
    n: number[] = [],
    d: number[] = [],
    own: number[] = [],
    idx: number[] = [],
    seg = y.lite ? 6 : 10,
    steps = y.lite ? 2 : 5
  for (const e of y.engines)
    for (const core of y.lite ? [1] : [1, 0.5]) {
      const start = p.length / 3
      for (let j = 0; j <= steps; j++)
        for (let i = 0; i <= seg; i++) {
          const a = (i / seg) * Math.PI * 2,
            t = j / steps,
            r = e.r * core * (1 - t * 0.72) * (1 + Math.sin(t * 3.1) * 0.18)
          p.push(e.at[0] + Math.cos(a) * r, e.at[1] + Math.sin(a) * r, e.at[2] - e.r * 0.3)
          n.push(Math.cos(a), Math.sin(a), 0.1)
          d.push(t, e.long ?? e.r, core)
          own.push(e.part ?? -1)
        }
      for (let j = 0; j < steps; j++)
        for (let i = 0; i < seg; i++) {
          const a = start + j * (seg + 1) + i,
            b = a + seg + 1
          idx.push(a, b, a + 1, a + 1, b, b + 1)
        }
    }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3))
  g.setAttribute('normal', new T.Float32BufferAttribute(n, 3))
  g.setAttribute('reach', new T.Float32BufferAttribute(d, 3))
  g.setAttribute('own', new T.Float32BufferAttribute(own, 1))
  g.setIndex(idx)
  return g
}
function build(id: HullId, lite: boolean): Built {
  const key = id + (lite ? '/lite' : ''),
    old = built.get(key)
  if (old) return old
  const y = new Yard(lite)
  defs[id].build(y)
  y.parts.forEach((_, i) => stump(y, i, Math.min(hulls[id].radius * 0.13, 9)))
  const bones = y.bones.filter((b) => !b.clay.empty || b.name === 'hull'),
    made = bones.map((b) => b.clay.build())
  let corners = 0,
    size = 0
  for (const g of made) {
    corners += g.getAttribute('position').count
    size += g.index!.count
  }
  const geometry = new T.BufferGeometry()
  for (const name of ['position', 'normal', 'color', 'surf']) {
    const all = new Float32Array(corners * 3)
    let o = 0
    for (const g of made) {
      all.set(g.getAttribute(name).array, o)
      o += g.getAttribute(name).array.length
    }
    geometry.setAttribute(name, new T.BufferAttribute(all, 3))
  }
  const skin = new Uint8Array(corners * 4),
    weight = new Uint8Array(corners * 4),
    index = corners > 65535 ? new Uint32Array(size) : new Uint16Array(size)
  let v = 0,
    n = 0
  made.forEach((g, b) => {
    const count = g.getAttribute('position').count,
      from = g.index!.array
    for (let i = 0; i < count; i++) {
      skin[(v + i) * 4] = b
      weight[(v + i) * 4] = 255
    }
    for (let i = 0; i < from.length; i++) index[n + i] = from[i] + v
    v += count
    n += from.length
    g.dispose()
  })
  geometry.setAttribute('skinIndex', new T.BufferAttribute(skin, 4))
  geometry.setAttribute('skinWeight', new T.BufferAttribute(weight, 4, true))
  geometry.setIndex(new T.BufferAttribute(index, 1))
  geometry.computeBoundingBox()
  geometry.userData.shared = true
  const half = geometry.boundingBox!.getSize(new T.Vector3()).multiplyScalar(0.5),
    flames = flameGeometry(y)
  flames.userData.shared = true
  const out: Built = {
    geometry,
    flames,
    yard: y,
    half,
    centre: geometry.boundingBox!.getCenter(new T.Vector3()),
    radius: half.length() * 1.15,
    bones: bones.map(({ name, pivot, part }) => ({ name, pivot, part })),
    debris: [],
  }
  // The sculpting buffers are large. Only the anchors are needed from here on.
  for (const b of y.bones) b.clay = undefined as unknown as Clay
  built.set(key, out)
  return out
}
function flameMaterial() {
  return new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    blending: T.AdditiveBlending,
    uniforms: {
      thr: { value: 0 },
      boost: { value: 0 },
      time: { value: 0 },
      tint: { value: new T.Color() },
      gone: { value: [0, 0, 0, 0] },
    },
    vertexShader: `attribute vec3 reach; attribute float own; uniform float gone[4]; uniform float thr, boost, time; varying vec2 vAt; varying float vEdge;
      void main(){
        float flick = 1. + .09 * sin(time * 47. + position.x * 3.) + .06 * sin(time * 83. + position.y * 5.);
        float far = reach.y * (1.2 + thr * 5.5 + boost * 9.) * flick * mix(.62, 1., step(.9, reach.z));
        vec3 p = position; p.z += reach.x * far; vAt = vec2(reach.x, reach.z);
        vec4 mv = modelViewMatrix * vec4(p, 1.); vec3 n = normalize(normalMatrix * normal);
        vEdge = abs(dot(n, normalize(-mv.xyz))); gl_Position = projectionMatrix * mv;
        if (own > -.5 && gone[int(own + .5)] > .5) gl_Position = vec4(2., 2., 2., 1.); }`,
    fragmentShader: `uniform vec3 tint; uniform float thr, boost; varying vec2 vAt; varying float vEdge;
      void main(){
        float fall = pow(max(0., 1. - vAt.x), 2.1), k = fall * smoothstep(.02, .95, vEdge) * (.25 + thr * .9 + boost * .8);
        vec3 c = mix(tint, vec3(1.), (vAt.y < .9 ? .7 : .1) * fall) * (vAt.y < .9 ? 3.2 : 1.1);
        gl_FragColor = vec4(c * k, 1.); }`,
  })
}
let bubble: T.SphereGeometry | undefined
function bubbleMaterial() {
  return new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    uniforms: { hit: { value: 0 }, time: { value: 0 } },
    vertexShader: `varying vec3 vN, vV, vP; void main(){ vP = normal; vec4 mv = modelViewMatrix * vec4(position, 1.); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `varying vec3 vN, vV, vP; uniform float hit, time;
      float hex(vec2 p){ p.x *= 1.1547; p.y += mod(floor(p.x), 2.) * .5; p = abs(mod(p, 1.) - .5); return abs(max(p.x * 1.5 + p.y, p.y * 2.) - 1.); }
      void main(){ vec2 uv = vec2(atan(vP.x, vP.z) * 7., vP.y * 11.); float rim = pow(1. - abs(dot(vN, vV)), 2.2);
        float cell = smoothstep(.12, 0., hex(uv)); float wave = .6 + .4 * sin(vP.y * 9. - time * 14.);
        gl_FragColor = vec4(vec3(.25, .65, 1.6) * (rim * 1.1 + cell * .35 * wave) * hit, 1.); }`,
  })
}
const colors = (p: Paint) => [p.base, p.second, p.accent, p.glow]

export class ShipModel {
  root = new T.Group()
  guns: T.Vector3[]
  turretAt: T.Vector3[]
  engines: T.Vector3[]
  eye: T.Vector3
  parts: { name: string; at: T.Vector3 }[]
  private body = new T.Group() // tilts when a tail-sitter lands
  private mesh: T.SkinnedMesh<T.BufferGeometry, Matter>
  private flame: T.Mesh<T.BufferGeometry, T.ShaderMaterial>
  private emblem?: T.Mesh
  private shield?: T.Mesh<T.BufferGeometry, T.ShaderMaterial>
  private bones: Bones = {}
  private data: Built
  private def: HullDef
  private open = 0
  private speed = 0
  private gear = 0
  private seat?: T.Group
  private decal = 0
  constructor(
    readonly hull: HullId,
    paint: Paint,
    private o: { lite?: boolean } = {},
  ) {
    const def = (this.def = defs[hull]),
      data = (this.data = build(hull, !!o.lite)),
      { yard } = data
    const v = (p: V3) => new T.Vector3(...p)
    this.guns = yard.guns.map(v)
    this.turretAt = yard.turretAt.map(v)
    this.engines = yard.engines.map((e) => v(e.at))
    this.eye = v(yard.eye)
    this.parts = yard.parts.map((p) => ({ name: p.name, at: v(p.at) }))
    const m = matter({ slots: colors(paint), panels: def.panels, scale: def.scale, rim: 0.12 })
    this.mesh = new T.SkinnedMesh(data.geometry, m)
    this.mesh.castShadow = this.mesh.receiveShadow = !o.lite
    const list = data.bones.map((b) => {
      const bone = new T.Bone()
      bone.position.set(...b.pivot)
      bone.name = b.name
      return (this.bones[b.name] = bone)
    })
    const inverse = data.bones.map((b) =>
      new T.Matrix4().makeTranslation(-b.pivot[0], -b.pivot[1], -b.pivot[2]),
    )
    list.forEach((bone, i) => {
      const yaw = bone.name.startsWith('pitch') ? this.bones['yaw' + bone.name.slice(5)] : undefined
      if (yaw) bone.position.sub(v(data.bones.find((b) => b.name === yaw.name)!.pivot))
      ;(yaw ?? this.mesh).add(bone)
      if (data.bones[i].name.startsWith('stump')) bone.scale.setScalar(1e-4)
    })
    this.mesh.bind(new T.Skeleton(list, inverse), new T.Matrix4())
    // Skinned meshes would measure every vertex to find this.
    this.mesh.boundingSphere = new T.Sphere(data.centre.clone(), data.radius)
    this.flame = new T.Mesh(data.flames, flameMaterial())
    this.flame.frustumCulled = false
    this.body.add(this.mesh, this.flame)
    this.root.add(this.body)
    this.repaint(paint)
  }
  set shadow(on: boolean) {
    this.mesh.castShadow = on && !this.o.lite
  }
  repaint(p: Paint) {
    const u = this.mesh.material.userData.u
    repaint(this.mesh.material, colors(p))
    u.pattern.value = patterns.indexOf(p.pattern)
    u.wear.value = p.wear
    this.flame.material.uniforms.tint.value.setHex(p.glow)
    if (this.o.lite || p.decal === this.decal) return
    this.decal = p.decal
    this.emblem?.geometry.dispose()
    this.emblem?.removeFromParent()
    this.emblem = undefined
    const at = this.data.yard.emblems
    if (!p.decal || !at.length) return
    this.emblem = new T.Mesh(emblemGeometry(p.decal, at), this.mesh.material)
    this.emblem.receiveShadow = true
    this.body.add(this.emblem)
  }
  update(s: ShipState, dt: number, t: number) {
    const { bones: b } = this
    // A light spring gives the wings their snap.
    this.speed += ((s.combat && !s.landed ? 1 : 0) - this.open) * 90 * dt - this.speed * 12 * dt
    this.open += this.speed * dt
    this.gear += ((s.landed ? 1 : 0) - this.gear) * (1 - Math.exp(-dt * 2.2))
    const k = { open: this.open, gear: this.gear, thr: s.thr, t }
    this.def.move?.(b, k)
    if (this.def.stands) this.body.rotation.x = this.gear * (Math.PI / 2)
    for (let i = 0; b['gear' + i]; i++) {
      const leg = b['gear' + i],
        out = Math.max(1e-4, T.MathUtils.smoothstep(this.gear, 0.05, 0.9))
      leg.scale.set(out > 0.01 ? 1 : 1e-4, out, out > 0.01 ? 1 : 1e-4)
    }
    for (let i = 0; b['yaw' + i]; i++) {
      const [yaw, pitch] = s.turrets?.[i] ?? [0, 0]
      b['yaw' + i].rotation.y = yaw
      if (b['pitch' + i]) b['pitch' + i].rotation.x = pitch
    }
    this.data.bones.forEach((d) => {
      if (d.part >= 0) b[d.name].scale.setScalar(s.lost & (1 << d.part) ? 1e-4 : 1)
      else if (d.name.startsWith('stump'))
        b[d.name].scale.setScalar(s.lost & (1 << +d.name.slice(5)) ? 1 : 1e-4)
    })
    const u = this.mesh.material.userData.u
    u.hurt.value = s.hurt
    u.flash.value = 0
    u.power.value =
      (0.75 + s.thr * 0.5 + s.boost * 0.6) *
      (s.hurt > 0.7 ? 0.7 + 0.3 * Math.sin(t * 31) * Math.sin(t * 7) : 1)
    const f = this.flame.material.uniforms
    f.thr.value = s.thr
    f.boost.value = s.boost
    f.time.value = t
    for (let i = 0; i < 4; i++) f.gone.value[i] = (s.lost >> i) & 1
    this.flame.visible = s.thr + s.boost > 0.01
    if (s.shieldHit > 0.01) {
      if (!this.shield) {
        bubble ??= new T.SphereGeometry(1, 32, 20)
        this.shield = new T.Mesh(bubble, bubbleMaterial())
        this.shield.position.copy(this.data.centre)
        this.shield.scale.copy(this.data.half).multiplyScalar(1.35).addScalar(1)
        this.shield.renderOrder = 5
        this.body.add(this.shield)
      }
      this.shield.visible = true
      this.shield.material.uniforms.hit.value = s.shieldHit
      this.shield.material.uniforms.time.value = t
    } else if (this.shield) this.shield.visible = false
  }
  // A copy of a broken piece, centred on itself so it can tumble. Shares geometry and paint with the ship.
  debris(i: number): T.Object3D {
    const g = new T.Group(),
      p = this.parts[i]
    if (!p) return g
    const { geometry, bones, debris } = this.data
    if (!debris[i]) {
      const keep = new Set(bones.flatMap((b, n) => (b.part === i ? [n] : []))),
        skin = geometry.getAttribute('skinIndex').array,
        from = geometry.index!.array,
        index: number[] = []
      for (let n = 0; n < from.length; n += 3)
        if (keep.has(skin[from[n] * 4])) index.push(from[n], from[n + 1], from[n + 2])
      const cut = new T.BufferGeometry()
      for (const name of ['position', 'normal', 'color', 'surf'])
        cut.setAttribute(name, geometry.getAttribute(name))
      cut.setIndex(index)
      cut.boundingSphere = new T.Sphere(p.at.clone(), this.data.radius)
      cut.userData.shared = true
      debris[i] = cut
    }
    const m = new T.Mesh(debris[i], this.mesh.material)
    m.position.copy(p.at).negate()
    m.castShadow = true
    g.add(m)
    return g
  }
  // Canopy and dashboard for ships without an interior, in ship space around `eye`.
  cockpit(): T.Group {
    if (this.seat) return this.seat
    const g = (this.seat = new T.Group()),
      c = new Clay(),
      side = hulls[this.hull].side,
      B = slot(hullSlot.base),
      A = slot(hullSlot.accent)
    const screen = side === 'separatist' ? 0xff5136 : side === 'hunter' ? 0xffb347 : 0x62c8ff
    const frame = side === 'separatist' ? 0x17181b : side === 'hunter' ? 0x3a3129 : 0x3c434b
    const metal = { rough: 0.55, metal: 0.4, bevel: 0.012 }
    // Dark glass with a few live traces. The frame around it stays readable in any light.
    const display = (x: number, y: number, z: number, w: number, h: number, tilt: number, seed: number) =>
      c.at(x, y, z, tilt, 0, 0, () => {
        c.box(steel, 0, 0, -0.006, w + 0.03, h + 0.03, 0.014, { ...metal, bevel: 0.006 }).box(
          0x0a1a22,
          0,
          0,
          0.002,
          w,
          h,
          0.012,
          { rough: 0.15, metal: 0.2, bevel: 0.003 },
        )
        for (let i = 0; i < 11; i++) {
          const k = Math.abs(Math.sin(seed * 9.1 + i * 2.3))
          c.box(
            screen,
            -w * 0.44 + (i * w * 0.5) / 10,
            -h * 0.4 + (k * h * 0.7) / 2,
            0.01,
            w * 0.026,
            k * h * 0.7,
            0.003,
            { ...lit(1.1), bevel: 0 },
          )
        }
        for (let i = 0; i < 5; i++)
          c.box(
            i === seed % 5 ? 0xffd25a : screen,
            w * 0.28,
            h * (0.34 - i * 0.17),
            0.01,
            w * (0.3 - Math.abs(Math.sin(i * 3 + seed)) * 0.16),
            h * 0.05,
            0.003,
            { ...lit(0.9), bevel: 0 },
          )
      })
    // Dashboard: a hooded centre block with two angled wings.
    c.box(frame, 0, -0.62, -0.98, 1.1, 0.34, 0.4, { ...metal, rot: [0.3, 0, 0] })
    c.box(dark, 0, -0.44, -1.1, 1.24, 0.06, 0.36, { ...metal, rot: [0.16, 0, 0] })
    for (const s of [-1, 1]) {
      c.at(s * 0.72, -0.62, -0.72, 0, s * -0.75, 0, () => {
        c.box(frame, 0, 0, 0, 0.66, 0.36, 0.34, { ...metal, rot: [0.34, 0, 0] })
        display(0, 0.1, 0.2, 0.46, 0.2, -0.55, s + 3)
        for (let i = 0; i < 5; i++)
          c.box(
            i === 2 ? 0xffd25a : i % 2 ? screen : 0xff5a4a,
            -0.2 + i * 0.1,
            0.16,
            0.055,
            0.045,
            0.02,
            0.03,
            { ...lit(1.6), bevel: 0.004 },
          )
      })
      // Side consoles and the sill of the canopy.
      c.box(frame, s * 0.78, -0.72, 0.1, 0.34, 0.3, 1.5, metal)
      c.box(B, s * 0.93, -0.42, 0, 0.12, 0.2, 2.1, { rough: 0.5, metal: 0.3, bevel: 0.03 })
      c.box(A, s * 0.93, -0.3, 0, 0.13, 0.03, 2.1, { rough: 0.5, bevel: 0.008 })
      for (let i = 0; i < 9; i++)
        c.box(
          i % 4 === 1 ? 0xffd25a : i % 4 === 3 ? 0xff5a4a : steel,
          s * (0.72 + (i % 3) * 0.07),
          -0.55,
          -0.35 + Math.floor(i / 3) * 0.13,
          0.035,
          0.03,
          0.05,
          i % 4 === 1 || i % 4 === 3 ? { ...lit(1.5), bevel: 0.004 } : { ...metal, bevel: 0.005 },
        )
    }
    display(0, -0.5, -0.74, 0.44, 0.22, -0.5, 7)
    for (const s of [-1, 1])
      c.ring(screen, s * 0.36, -0.5, -0.74, 0.07, 0.006, { ...lit(1.1), rot: [-0.5, 0, 0] }).limb(
        0xffd25a,
        [s * 0.36, -0.5, -0.735],
        [s * 0.36 + 0.03, -0.455, -0.76],
        0.004,
        0.002,
        lit(1.4),
      )
    // Stick.
    c.limb(dark, [0, -0.95, -0.38], [0, -0.6, -0.42], 0.022, 0.018, metal)
    c.box(dark, 0, -0.57, -0.42, 0.05, 0.13, 0.06, { ...metal, bevel: 0.018 })
    c.ball(0xff4030, 0, -0.5, -0.43, 0.025, 0.02, 0.025, lit(1.5))
    // Canopy frame, shaped per hull.
    const bar = (a: V3, b: V3, r = 0.022) => c.limb(frame, a, b, r, r, { ...metal, sides: 6 })
    if (this.hull === 'stiletto') {
      // A round eye with spokes.
      c.at(0, -0.02, -0.95, 0, 0, 0, () => {
        c.ring(frame, 0, 0, 0, 0.86, 0.045, metal).ring(frame, 0, 0, -0.45, 0.42, 0.028, metal)
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * 6.283 + 0.393
          bar(
            [Math.cos(a) * 0.86, Math.sin(a) * 0.86, 0],
            [Math.cos(a) * 0.42, Math.sin(a) * 0.42, -0.45],
            0.02,
          )
        }
      })
      for (let i = 0; i < 7; i++) {
        const a = (i / 6) * Math.PI
        bar(
          [Math.cos(a) * 0.86, Math.sin(a) * 0.86 - 0.02, -0.95],
          [Math.cos(a) * 0.95, Math.sin(a) * 0.95 - 0.02, 0.7],
          0.03,
        )
      }
    } else {
      const top = this.hull === 'jackal' ? 0.86 : 0.62,
        w = this.hull === 'jackal' ? 0.6 : 0.46
      for (const s of [-1, 1]) {
        bar([s * 0.93, -0.32, -0.85], [s * w, top * 0.74, -0.42])
        bar([s * w, top * 0.74, -0.42], [s * w, top, 0.5])
        bar([s * 0.3, -0.4, -1.5], [s * w, top * 0.74, -0.42])
        bar([s * 0.93, -0.32, 0.45], [s * w, top, 0.5], 0.028)
        bar([s * 0.93, -0.32, -0.85], [s * 0.3, -0.4, -1.5])
      }
      bar([-w, top * 0.74, -0.42], [w, top * 0.74, -0.42])
      bar([-w, top, 0.5], [w, top, 0.5], 0.03)
    }
    const m = new T.Mesh(c.build(), this.mesh.material)
    m.receiveShadow = true
    m.position.copy(this.eye)
    g.add(m)
    return g
  }
  // Draw the hull or only the flames. Hidden while its crew looks out from inside.
  show(hull: boolean) {
    this.mesh.visible = hull
    if (this.emblem) this.emblem.visible = hull
  }
  // Height of `root` above the ground when the ship stands on its gear or its tail.
  get rest() {
    const { half, centre } = this.data
    return this.def.stands ? centre.z + half.z : half.y - centre.y
  }
  get half() {
    return this.data.half
  }
  dispose() {
    this.root.removeFromParent()
    this.mesh.skeleton.dispose()
    this.mesh.material.dispose()
    this.flame.material.dispose()
    this.emblem?.geometry.dispose()
    this.shield?.material.dispose()
    this.seat?.traverse((o) => o instanceof T.Mesh && o.geometry.dispose())
  }
}
// A still copy of a hull with its paint written into the vertices: parked in a hangar, standing on its gear, or as a
// hologram. Floor level is y = 0.
export function stillShip(id: HullId, paint: Paint, lite = false): T.BufferGeometry {
  const { geometry: g, bones, half, centre } = build(id, lite),
    skin = g.getAttribute('skinIndex').array,
    from = g.index!.array,
    index: number[] = [],
    P = (g.getAttribute('position').array as Float32Array).slice(),
    N = (g.getAttribute('normal').array as Float32Array).slice(),
    C = (g.getAttribute('color').array as Float32Array).slice(),
    hue = colors(paint).map((c) => new T.Color(c)),
    unit = 0.000303527
  for (let n = 0; n < from.length; n += 3)
    if (!bones[skin[from[n] * 4]].name.startsWith('stump')) index.push(from[n], from[n + 1], from[n + 2])
  for (let i = 0; i < C.length; i += 3) {
    if (C[i] < 0.002) continue
    const a = C[i + 1] / C[i] / unit,
      b = C[i + 2] / C[i] / unit
    if (a > 10.6 || b < 0.6 || b > 4.6) continue
    const c = hue[Math.round(b) - 1],
      k = (0.4 + 0.1 * Math.round(a)) * C[i]
    C[i] = c.r * k
    C[i + 1] = c.g * k
    C[i + 2] = c.b * k
  }
  const stands = defs[id].stands,
    lift = stands ? centre.z + half.z : half.y - centre.y
  for (let i = 0; i < P.length; i += 3) {
    if (stands)
      for (const v of [P, N]) {
        const y = v[i + 1]
        v[i + 1] = -v[i + 2]
        v[i + 2] = y
      }
    P[i + 1] += lift
  }
  const out = new T.BufferGeometry()
  out.setAttribute('position', new T.BufferAttribute(P, 3))
  out.setAttribute('normal', new T.BufferAttribute(N, 3))
  out.setAttribute('color', new T.BufferAttribute(C, 3))
  out.setAttribute('surf', g.getAttribute('surf'))
  out.setIndex(index)
  return out
}
// Box around a hull, for cameras and collisions.
export const hullSize = (id: HullId) => build(id, true).half.clone()
export const shipStats = (id: HullId, lite = false) => build(id, lite).geometry.index!.count / 3
