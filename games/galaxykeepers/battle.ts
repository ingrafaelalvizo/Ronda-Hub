// Ship combat on screen: pirate ships, bolts, spilled cargo, the looting clamp and our own gun turrets.
import * as T from 'three'
import type { World } from '../common/stage'
import { Timeline } from '../common/predict'
import { Clay, clayMaterial, free, solid, type Finish } from './clay'
import { foeKinds, foes, guns, type FoeKind } from './data'
import type { V } from './ground'
import { joint, shape } from './models'
import { foeStates, pitchOf } from './raid'
import { layoutOf } from './layout'
import type { View } from './sim'
import { loft, sweep } from './sculpt'

const plate: Finish = { metal: 0.35, rough: 0.5 },
  steel: Finish = { metal: 0.7, rough: 0.4 }
const rust = 0x7a2f24,
  soot = 0x26282e,
  sand = 0xb49a72
type Craft = {
  g: T.Group
  flames: T.Mesh[]
  arm?: T.Group
  line: Timeline<Record<string, unknown>>
  row: number[]
  rel: T.Vector3
  drift: T.Vector3
  seen: boolean
  hit: number
  mat: ReturnType<typeof clayMaterial>
}
const flame = () =>
  new T.MeshBasicMaterial({
    color: new T.Color(0xff7a3a).multiplyScalar(2.6),
    transparent: true,
    opacity: 0.8,
    blending: T.AdditiveBlending,
    depthWrite: false,
    fog: false,
  })
function hullOf(kind: FoeKind, c: Clay) {
  const lie: [number, number, number] = [-Math.PI / 2, 0, 0] // loft axis along the nose
  const seam = (a: number, y: number) =>
    Math.abs(Math.sin(y * 2.4)) < 0.1 ? soot : Math.abs(Math.sin(a)) > 0.92 ? shadeOf(rust) : rust
  if (kind === 'raider') {
    loft(
      c,
      [
        { y: -4.2, w: 0.75, d: 0.7 },
        { y: -2.5, w: 1.15, d: 0.95 },
        { y: 0.4, w: 0.95, d: 0.8, n: 2.4 },
        { y: 3.4, w: 0.42, d: 0.35, z: -0.15 },
        { y: 5.2, w: 0.1, d: 0.1, z: -0.25 },
      ],
      { color: seam, ...plate, seg: 26, sub: 5, round: [0.3, 1] },
      [0, 0, 0],
      lie,
    )
    c.ball(0x111418, 0, 0.62, -0.9, 0.95, 0.75, 2.3, { rough: 0.08, metal: 0.6 }).ball(
      0xffb04a,
      0,
      0.72,
      -0.5,
      0.4,
      0.4,
      0.5,
      { glow: 0.9 },
    )
    for (const s of [-1, 1]) {
      // Forward swept blades with bone hooks.
      loft(
        c,
        [
          { y: 0, w: 0.16, d: 1.7 },
          { y: 2.6, w: 0.11, d: 1.15, z: -1 },
          { y: 5, w: 0.05, d: 0.45, z: -2.8 },
        ],
        { color: (_a, y) => (y > 3.4 ? sand : y > 2.9 ? soot : rust), ...plate, seg: 18, round: [0, 1] },
        [s * 0.7, 0, 1.2],
        [0, 0, s * -1.42],
      )
      sweep(
        c,
        [
          [s * 5.5, 0.8, -1.6],
          [s * 5.9, 0.4, -3],
          [s * 5.3, 0, -4.2],
        ],
        [0.16, 0.13, 0.01],
        sand,
        { rough: 0.8 },
      )
      c.tube(soot, s * 1.25, -0.25, 3.1, 1.15, 2.6, 1.15, {
        ...steel,
        rot: [Math.PI / 2, 0, 0],
        sides: 14,
      }).ring(sand, s * 1.25, -0.25, 4.4, 0.56, 0.07, steel)
      c.tube(soot, s * 1.6, -0.35, -2.2, 0.2, 3.4, 0.2, { ...steel, rot: [Math.PI / 2, 0, 0] }).ball(
        0xff4a2e,
        s * 1.6,
        -0.35,
        -3.9,
        0.18,
        0.18,
        0.18,
        { glow: 2.4 },
      )
    }
    c.box(sand, 0, 1.5, 2.6, 0.12, 1.5, 1.5, { ...plate, rot: [0.5, 0, 0], bevel: 0.05 })
  } else if (kind === 'skiff') {
    loft(
      c,
      [
        { y: -4.4, w: 1.5, d: 1.2 },
        { y: -2.6, w: 2.5, d: 1.75, n: 2.7 },
        { y: 1.4, w: 2.4, d: 1.7, n: 2.7 },
        { y: 3.4, w: 1.4, d: 1.1, z: 0.1 },
        { y: 4.4, w: 0.7, d: 0.6, z: 0.2 },
      ],
      {
        color: (a, y) => (y > 1.6 ? soot : Math.floor((y + a * 0.6) * 1.4) % 4 === 0 ? sand : 0x5a4a36),
        ...plate,
        seg: 28,
        sub: 5,
        round: [0.3, 0.7],
      },
      [0, 0, 0],
      lie,
    )
    c.ball(0x10151a, 0, 0.9, -2.7, 1.7, 1, 1.7, { rough: 0.08, metal: 0.6 })
    for (const s of [-1, 1]) {
      // Netted holds bulging with other people's cargo.
      c.box(0x3d4250, s * 2.7, -0.1, 0.6, 1.3, 1.9, 4, { ...steel, bevel: 0.2 })
      for (let i = 0; i < 5; i++)
        c.box(
          [0xd9622b, 0x4f7da8, 0xc9a14a, 0x6f7a58, 0x9c4a34][i],
          s * (2.9 + (i % 2) * 0.35),
          0.75 + (i % 3) * 0.24,
          -0.8 + i * 0.7,
          0.7,
          0.55,
          0.62,
          { ...plate, rot: [i, i * 0.7, 0], bevel: 0.05 },
        )
      for (let i = 0; i < 6; i++)
        c.limb(sand, [s * 2.1, 1, -1.2 + i * 0.7], [s * 3.4, -0.6, -1.2 + i * 0.7], 0.035, 0.035, {
          rough: 1,
        })
      c.tube(soot, s * 1.5, 0.1, 4, 1.5, 1.8, 1.5, { ...steel, rot: [Math.PI / 2, 0, 0], sides: 14 })
      sweep(
        c,
        [
          [s * 1.1, 0.2, -3.6],
          [s * 1.5, 0.1, -4.8],
          [s * 0.5, 0, -5.6],
        ],
        [0.2, 0.16, 0.02],
        sand,
        { rough: 0.8 },
      )
    }
    c.ball(0xffd34a, 0, 1.75, 0.6, 0.4, 0.3, 0.4, { glow: 2.4 })
  } else {
    loft(
      c,
      [
        { y: -8, w: 1.8, d: 1.5 },
        { y: -5, w: 2.9, d: 2.2, n: 2.5 },
        { y: 0, w: 2.4, d: 1.9, n: 2.4 },
        { y: 5, w: 1.5, d: 1.4 },
        { y: 8.4, w: 0.8, d: 0.9, z: 0.4 },
      ],
      { color: seam, ...plate, seg: 32, sub: 6, round: [0.3, 0.8] },
      [0, 0, 0],
      lie,
    )
    // Skull ram on the prow.
    c.ball(sand, 0, 0.35, -8.6, 1.9, 1.9, 2.1, { rough: 0.8 }).box(sand, 0, -0.7, -8.9, 1.1, 0.5, 1.3, {
      rough: 0.8,
      bevel: 0.1,
    })
    for (const s of [-1, 1]) {
      c.ball(0xff4a2e, s * 0.46, 0.5, -9.45, 0.5, 0.5, 0.35, { glow: 2.4 })
      sweep(
        c,
        [
          [s * 0.7, 1, -8.3],
          [s * 2.2, 1.7, -8.6],
          [s * 2.7, 2.5, -10.2],
        ],
        [0.32, 0.24, 0.02],
        sand,
        { rough: 0.8 },
      )
      loft(
        c,
        [
          { y: 0, w: 0.3, d: 3 },
          { y: 4, w: 0.2, d: 2, z: 1 },
          { y: 7.4, w: 0.08, d: 0.9, z: 3 },
        ],
        { color: (_a, y) => (y > 4.6 ? sand : y > 4 ? soot : rust), ...plate, seg: 18, round: [0, 1] },
        [s * 2, 0.2, 2.5],
        [0, 0, s * -1.3],
      )
      loft(
        c,
        [
          { y: 0, w: 0.2, d: 2 },
          { y: 3.6, w: 0.08, d: 0.8, z: 2 },
        ],
        { color: rust, ...plate, seg: 14, round: [0, 1] },
        [s * 1.4, 1.2, 4],
        [0, 0, s * -0.45],
      )
      for (const z of [-3.4, 0.8])
        c.tube(soot, s * 2.6, -0.4, z, 0.36, 2.6, 0.36, { ...steel, rot: [Math.PI / 2, 0, 0] }).ball(
          0x3d4250,
          s * 2.5,
          -0.4,
          z + 0.9,
          1,
          1,
          1.1,
          steel,
        )
      c.tube(soot, s * 1.7, 0, 7.6, 2.1, 2.4, 2.1, { ...steel, rot: [Math.PI / 2, 0, 0], sides: 16 }).ring(
        sand,
        s * 1.7,
        0,
        8.8,
        1.05,
        0.12,
        steel,
      )
    }
    c.box(soot, 0, 2.2, 2.4, 1.8, 1.4, 3, { ...plate, bevel: 0.3 })
    for (let i = 0; i < 4; i++) c.box(0xffb04a, 0, 2.4, 0.9, 1.4, 0.24, 0.1, { glow: 1.6 })
  }
}
const shadeOf = (hex: number) => new T.Color(hex).multiplyScalar(0.72).getHex()
const jets: Record<FoeKind, [number, number, number, number][]> = {
  raider: [
    [-1.25, -0.25, 4.4, 0.5],
    [1.25, -0.25, 4.4, 0.5],
  ],
  skiff: [
    [-1.5, 0.1, 4.9, 0.65],
    [1.5, 0.1, 4.9, 0.65],
  ],
  corsair: [
    [-1.7, 0, 8.8, 0.95],
    [1.7, 0, 8.8, 0.95],
  ],
}
export type Mark = { key: string; at: T.Vector3; cls: string; text: string; color: string; edge: boolean }
export class Battle {
  root = new T.Group() // in star system coordinates
  private craft = new Map<number, Craft>()
  private pods = new Map<number, { g: T.Group; to: T.Vector3 }>()
  private podGeo?: T.BufferGeometry
  private podMat = clayMaterial({ detail: 0.4, rim: 0.4 })
  private bolts: { p: T.Vector3; v: T.Vector3; d: T.Vector3; t: number; foe: boolean }[] = []
  private rods = [0xff5a3a, 0x86ffd0].map((c) => {
    const m = new T.InstancedMesh(
      new T.CylinderGeometry(0.1, 0.1, 1, 6).rotateX(Math.PI / 2),
      new T.MeshBasicMaterial({
        color: new T.Color(c).multiplyScalar(3),
        fog: false,
        blending: T.AdditiveBlending,
        transparent: true,
        depthWrite: false,
      }),
      96,
    )
    m.frustumCulled = false
    m.count = 0
    this.root.add(m)
    return m
  })
  private cable: T.Mesh<T.TubeGeometry, T.ShaderMaterial>
  private claw = new T.Group()
  private bubble: T.Mesh<T.SphereGeometry, T.ShaderMaterial>
  readonly guns: { base: T.Group; yoke: T.Group; kick: number }[] = []
  private last = new T.Vector3()
  private raid?: View['raid']
  constructor(
    private w: World,
    ship: T.Object3D,
    private skin: T.Material,
  ) {
    this.cable = new T.Mesh(
      new T.TubeGeometry(new T.LineCurve3(new T.Vector3(), new T.Vector3(0, 0, 1)), 24, 0.09, 6),
      new T.ShaderMaterial({
        uniforms: { time: { value: 0 }, sag: { value: 0 }, span: { value: 1 } },
        vertexShader:
          'varying float u; uniform float sag, time; void main(){ u = position.z; vec3 p = position; float b = sin(u * 3.1416); p.y -= b * sag; p.x += sin(u * 9. + time * 7.) * b * .25; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.); }',
        fragmentShader:
          'varying float u; uniform float time, span; void main(){ float q = smoothstep(.7, 1., sin(u * span * .7 - time * 11.)); gl_FragColor = vec4(mix(vec3(.16, .13, .1), vec3(3., 1.5, .3), q), 1.); }',
      }),
    )
    this.cable.frustumCulled = false
    this.cable.visible = this.claw.visible = false
    solid(
      this.claw,
      shape('foe/claw', (c) => {
        c.tube(soot, 0, 0, 0.4, 1, 1.2, 1, { ...steel, rot: [Math.PI / 2, 0, 0], sides: 10 }).ball(
          0xffd34a,
          0,
          0,
          0.6,
          0.6,
          0.6,
          0.6,
          { glow: 2 },
        )
        for (let i = 0; i < 4; i++) {
          const a = i * 1.571 + 0.785
          sweep(
            c,
            [
              [Math.cos(a) * 0.4, Math.sin(a) * 0.4, 0],
              [Math.cos(a) * 1.5, Math.sin(a) * 1.5, -0.5],
              [Math.cos(a) * 1.3, Math.sin(a) * 1.3, -1.9],
            ],
            [0.2, 0.18, 0.04],
            sand,
            { rough: 0.6 },
          )
        }
      }),
      this.podMat,
    )
    ship.add(this.cable, this.claw)
    this.bubble = new T.Mesh(
      new T.SphereGeometry(1, 40, 24),
      new T.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: T.DoubleSide,
        blending: T.AdditiveBlending,
        uniforms: {
          at: { value: new T.Vector3(0, 1, 0) },
          age: { value: 9 },
          tone: { value: new T.Color(0x67c8ff) },
        },
        vertexShader:
          'varying vec3 o, n, w; void main(){ o = normalize(position); vec4 p = modelViewMatrix * vec4(position, 1.); n = normalMatrix * normal; w = p.xyz; gl_Position = projectionMatrix * p; }',
        fragmentShader: `varying vec3 o, n, w; uniform vec3 at, tone; uniform float age;
          void main(){ float d = acos(clamp(dot(normalize(o), normalize(at)), -1., 1.)), f = exp(-age * 3.);
          float ring = smoothstep(.16, 0., abs(d - age * 2.4)) * f, core = smoothstep(.7, 0., d) * f;
          vec2 h = vec2(atan(o.x, o.z) * 9., o.y * 12.); float cells = smoothstep(.75, 1., max(abs(sin(h.x + step(.0, sin(h.y)) * 1.57)), abs(sin(h.y))));
          float e = pow(1. - abs(dot(normalize(n), normalize(w))), 3.);
          gl_FragColor = vec4(tone * (ring * 1.6 + core * (.5 + cells) + e * f * .5), 1.); }`,
      }),
    )
    this.bubble.scale.set(12, 7.4, 13.5)
    this.bubble.position.set(0, 2.4, -1)
    this.bubble.visible = false
    this.bubble.renderOrder = 30
    ship.add(this.bubble)
    // Two gun turrets on the hull.
    for (const i of [1, 2]) {
      const up = i === 1 ? 1 : -1,
        base = joint(ship, 0, 0, 0),
        yoke = joint(base, 0, 0, 0)
      yoke.rotation.order = 'YXZ'
      solid(
        base,
        shape('gun/base' + i, (c) => {
          c.tube(0x6d7480, 0, -0.62 * up, 0, 2.1, 0.36, 2.1, { ...steel, sides: 20 }).ring(
            0xd9622b,
            0,
            -0.42 * up,
            0,
            0.98,
            0.06,
            { ...plate, rot: [Math.PI / 2, 0, 0] },
          )
        }),
        skin,
      )
      solid(
        yoke,
        shape('gun/yoke', (c) => {
          c.ball(0xd8cfbb, 0, -0.1, 0.1, 1.5, 1, 1.5, plate).box(0x2b303a, 0, 0.16, -0.42, 0.7, 0.36, 0.6, {
            ...steel,
            bevel: 0.06,
          })
          for (const s of [-1, 1]) {
            c.box(0x6d7480, s * 0.52, 0, -0.55, 0.3, 0.36, 1.1, { ...steel, bevel: 0.05 }).tube(
              0x4b5160,
              s * 0.52,
              0,
              -1.7,
              0.17,
              1.7,
              0.17,
              { ...steel, rot: [Math.PI / 2, 0, 0] },
            )
            for (let k = 0; k < 4; k++) c.ring(0x2b303a, s * 0.52, 0, -1.2 - k * 0.24, 0.11, 0.025, steel)
            c.tube(0x2b303a, s * 0.52, 0, -2.55, 0.25, 0.3, 0.25, { ...steel, rot: [Math.PI / 2, 0, 0] }).box(
              0xff7a3a,
              s * 0.52,
              0.2,
              -0.5,
              0.05,
              0.03,
              0.7,
              { glow: 1.8 },
            )
          }
          c.box(0x86ffd0, 0, 0.36, -0.7, 0.24, 0.02, 0.05, { glow: 2 })
        }),
        skin,
      )
      this.guns.push({ base, yoke, kick: 0 })
    }
    this.dock(layoutOf(0).mounts)
  }
  // Move the turrets to the mounts of another hull.
  dock(mounts: V[]) {
    this.guns.forEach((g, i) => g.base.position.copy(mounts[i + 1]))
  }
  sync(v: View['raid'], now: number) {
    this.raid = v
    const live = new Set<number>()
    for (const r of (v?.foes ?? []) as number[][]) {
      const [id, kind, x, y, z, yaw, pitch, roll] = r
      live.add(id)
      let q = this.craft.get(id)
      if (!q) {
        const name = foeKinds[kind],
          g = new T.Group(),
          mat = clayMaterial({ detail: 0.6, rim: 0.5, rimColor: 0xff9a6a })
        g.rotation.order = 'YXZ'
        solid(
          g,
          shape('foe/' + name, (c) => hullOf(name, c)),
          mat,
          false,
        )
        const f = flame()
        q = {
          g,
          line: new Timeline(80),
          row: r,
          rel: new T.Vector3(),
          drift: new T.Vector3(),
          seen: false,
          hit: 0,
          mat,
          flames: jets[name].map(([a, b, c, s]) => {
            const m = new T.Mesh(
              new T.ConeGeometry(s, 1, 12, 1, true).rotateX(Math.PI / 2).translate(0, 0, 0.5),
              f,
            )
            m.position.set(a, b, c)
            g.add(m)
            return m
          }),
        }
        this.root.add(g)
        this.craft.set(id, q)
      }
      q.row = r
      q.line.push({ x, y, z, yaw, pitch, roll }, now)
    }
    for (const [id, q] of this.craft)
      if (!live.has(id)) {
        free(q.g)
        this.craft.delete(id)
      }
    const cans = new Set<number>()
    for (const [id, x, y, z, full] of (v?.pods ?? []) as number[][]) {
      cans.add(id)
      let q = this.pods.get(id)
      if (!q) {
        const g = new T.Group()
        this.podGeo ??= new Clay()
          .box(0x6d7480, 0, 0, 0, 1.5, 1.2, 1.9, { ...steel, bevel: 0.16 })
          .box(0xffc94d, 0, 0, 0, 1.56, 0.24, 1.96, { glow: 1.4 })
          .build()
        this.podGeo.userData.shared = true
        g.add(new T.Mesh(this.podGeo, this.podMat))
        g.scale.setScalar(full ? 1 : 0.6)
        g.position.set(x, y, z)
        this.podMat.userData.shared = true
        this.root.add(g)
        this.pods.set(id, (q = { g, to: new T.Vector3() }))
      }
      q.to.set(x, y, z)
    }
    for (const [id, q] of this.pods)
      if (!cans.has(id)) {
        free(q.g)
        this.pods.delete(id)
      }
  }
  // Muzzle flash and bolt. Positions arrive relative to the ship, directions in system space.
  shoot(rel: V, dir: V, foe: boolean, ship: V, sv: T.Vector3) {
    if (this.bolts.length > 180) this.bolts.shift()
    const d = new T.Vector3(dir.x, dir.y, dir.z)
    this.bolts.push({
      p: new T.Vector3(ship.x + rel.x, ship.y + rel.y, ship.z + rel.z),
      v: d
        .clone()
        .multiplyScalar(foe ? guns.foeBolt : guns.bolt)
        .add(sv),
      d,
      t: 0,
      foe,
    })
  }
  shield(world: T.Vector3, block: boolean) {
    const u = this.bubble.material.uniforms
    u.at.value.copy(world).sub(this.bubble.position).divide(this.bubble.scale)
    u.age.value = 0
    u.tone.value.setHex(block ? 0x67c8ff : 0xff6a3a)
  }
  flash(id: number) {
    const q = this.craft.get(id)
    if (q) q.hit = 1
  }
  // Which craft is closest to a point, for hits that arrive without a name.
  near(world: T.Vector3) {
    let best = 0,
      d = 26
    for (const [id, q] of this.craft) {
      const l = q.g.getWorldPosition(new T.Vector3()).distanceTo(world)
      if (l < d) ((d = l), (best = id))
    }
    return best
  }
  update(dt: number, t: number, ship: V, seats: { yaw: number; pitch: number; post: number }[]) {
    const at = new T.Vector3(ship.x, ship.y, ship.z),
      jump = at.distanceTo(this.last) > 60
    this.last.copy(at)
    for (const q of this.craft.values()) {
      const p = q.line.at() as
        { x: number; y: number; z: number; yaw: number; pitch: number; roll: number } | undefined
      if (!p) continue
      const rel = new T.Vector3(p.x, p.y, p.z).sub(at)
      if (q.seen && !jump)
        q.drift.lerp(rel.clone().sub(q.rel).divideScalar(Math.max(dt, 0.004)), 1 - Math.exp(-dt * 7))
      q.rel.copy(rel)
      q.seen = true
      q.g.position.set(p.x, p.y, p.z)
      q.g.rotation.set(p.pitch, p.yaw, p.roll)
      const warp = foeStates[q.row[9]] === 'warp'
      q.g.scale.set(1, 1, warp ? 3.4 : 1)
      const hard = ['run', 'flee', 'pass', 'warp'].includes(foeStates[q.row[9]])
      for (const f of q.flames) f.scale.set(1, 1, (hard ? 5.5 : 3.4) * (0.85 + Math.random() * 0.3))
      q.hit = Math.max(0, q.hit - dt * 6)
      q.mat.userData.flash.value = q.hit * 0.55
      if (q.row[8] < 0.5 && Math.random() < dt * 26) {
        const w = q.g.getWorldPosition(new T.Vector3())
        this.w.fx.emit(w.x, w.y, w.z, {
          sprite: q.row[8] < 0.28 && Math.random() < 0.4 ? 'flame' : 'smoke',
          n: 1,
          color: q.row[8] < 0.28 ? 0xff8a4a : 0x55555c,
          size: 2,
          grow: 2.4,
          life: 1.1,
          speed: 2,
          spread: 1,
          alpha: 0.5,
        })
      }
    }
    for (const q of this.pods.values()) {
      q.g.position.lerp(q.to, 1 - Math.exp(-dt * 11))
      q.g.rotation.set(t * 0.8, t * 1.1, 0)
    }
    // Bolts.
    const n = [0, 0],
      m = new T.Matrix4(),
      z = new T.Vector3(0, 0, 1)
    this.bolts = this.bolts.filter((b) => (b.t += dt) < (b.foe ? 1.7 : 0.75))
    for (const b of this.bolts) {
      b.p.addScaledVector(b.v, dt)
      const k = b.foe ? 0 : 1
      if (n[k] >= 96) continue
      this.rods[k].setMatrixAt(
        n[k]++,
        m.compose(
          b.p,
          new T.Quaternion().setFromUnitVectors(z, b.d),
          new T.Vector3(b.foe ? 2.2 : 1.5, b.foe ? 2.2 : 1.5, b.foe ? 5 : 9),
        ),
      )
    }
    this.rods.forEach((r, k) => {
      r.count = n[k]
      r.instanceMatrix.needsUpdate = true
    })
    // Clamp and cable, in ship space.
    const c = this.raid?.clamp,
      thief = c && this.craft.get(c.foe)
    this.cable.visible = this.claw.visible = !!thief
    if (thief) {
      const parent = this.claw.parent!,
        from = new T.Vector3(0, 2, 9.4),
        to = parent.worldToLocal(thief.g.localToWorld(new T.Vector3(0, -0.4, -5.4)))
      this.claw.position.copy(from)
      this.claw.rotation.z = Math.sin(t * 21) * 0.07
      this.cable.position.copy(from).add(new T.Vector3(0, 0, 0.8))
      const d = to.sub(this.cable.position),
        l = d.length()
      this.cable.quaternion.setFromUnitVectors(z, d.normalize())
      this.cable.scale.set(1, 1, l)
      const u = this.cable.material.uniforms
      u.time.value = t
      u.span.value = l
      u.sag.value = Math.max(0, 5 - l * 0.09)
    }
    const age = this.bubble.material.uniforms.age
    age.value += dt
    this.bubble.visible = age.value < 1.3
    this.guns.forEach((g, i) => {
      const s = seats.find((q) => q.post === i + 1),
        e = 1 - Math.exp(-dt * 22),
        yaw = s?.yaw ?? (i ? Math.PI : 0) + Math.sin(t * 0.2) * 0.4,
        pitch = s ? pitchOf(i + 1, s.pitch) : 0
      g.yoke.rotation.y +=
        Math.atan2(Math.sin(yaw - g.yoke.rotation.y), Math.cos(yaw - g.yoke.rotation.y)) * e
      g.yoke.rotation.x += (pitch - g.yoke.rotation.x) * e
      g.kick = Math.max(0, g.kick - dt * 9)
      g.yoke.children[0].position.z = g.kick * 0.16
    })
  }
  // Labels for the pilot and the gunners. `aim` is the view direction, used to pick one target for the lead marker.
  marks(aim: T.Vector3 | undefined, eye: T.Vector3, all: boolean): Mark[] {
    const out: Mark[] = [],
      r = this.raid
    if (!r) return out
    let best: Craft | undefined,
      score = 0.8
    for (const [id, q] of this.craft) {
      if (all && r.clamp?.foe === id) continue // the clamp has its own label
      const kind = foeKinds[q.row[1]],
        p = q.g.getWorldPosition(new T.Vector3()),
        thief = q.row[10] > 0
      out.push({
        key: 'f' + id,
        at: p.clone().add(new T.Vector3(0, foes[kind].size * 0.55, 0)),
        cls: 'is-foe',
        text: `${thief ? 'Thief' : foes[kind].name} · ${Math.round(p.distanceTo(eye))} m`,
        color: thief ? '#ffd34a' : '#ff5a47',
        edge: all,
      })
      if (!aim) continue
      const s = p.sub(eye).normalize().dot(aim)
      if (s > score) ((score = s), (best = q))
    }
    if (best && aim) {
      // Where to shoot so that the bolt and the target meet.
      const time = best.rel.length() / guns.bolt,
        lead = best.rel.clone().addScaledVector(best.drift, time),
        at = this.root.parent!.localToWorld(lead.add(this.last))
      out.push({ key: 'lead', at, cls: 'is-lead', text: '', color: '#86ffd0', edge: false })
    }
    if (r.clamp && all)
      out.push({
        key: 'clamp',
        at: this.claw.getWorldPosition(new T.Vector3()).add(new T.Vector3(0, 2, 0)),
        cls: 'is-foe',
        text: `Clamp ${Math.round(r.clamp.hp * 100)}%`,
        color: '#ffd34a',
        edge: true,
      })
    for (const [id, q] of this.pods)
      if (all && q.g.scale.x === 1)
        out.push({
          key: 'q' + id,
          at: q.g.getWorldPosition(new T.Vector3()).add(new T.Vector3(0, 1.4, 0)),
          cls: 'is-goal',
          text: 'Cargo',
          color: '#ffd85c',
          edge: true,
        })
    return out
  }
  prepare() {
    return foeKinds.map((k) => () => void shape('foe/' + k, (c) => hullOf(k, c)))
  }
  close() {
    for (const q of this.craft.values()) free(q.g)
    for (const q of this.pods.values()) free(q.g)
    this.podGeo?.dispose()
    this.podMat.dispose()
  }
}
