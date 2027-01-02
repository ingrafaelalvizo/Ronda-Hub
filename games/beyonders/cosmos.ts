// Everything in a sector that is not a ship: painted sky, the planet, the sun, rocks, oddities, dust and hyperspace.
import * as T from 'three'
import { Clay } from '../galaxykeepers/clay'
import { rng } from '../common/net'
import type { World } from '../common/stage'
import { orbitGate, planetDir, planets, stations, type Biome, type PlanetId } from './data'
import { matter, type Matter } from './matter'
import { debris, Fleet, scrapSkin, Sight } from './planet-fleet'
import { dome, nebulae, paintNebula, paintPlanet } from './skies'
import { sector, stationOf, type Signal } from './sector'
import { ShipModel } from './ship'
import { StationModel } from './station'

// Sunlight in the frame of the planet picture: x right, y up, z toward the ship.
const suns: Record<PlanetId, [number, number, number]> = {
  solace: [-0.72, 0.36, 0.6],
  kharat: [0.8, 0.3, 0.42],
  veyra: [-0.55, 0.5, 0.66],
  nerith: [0.66, 0.42, 0.34],
  morrow: [0.84, 0.34, -0.36],
  hyoth: [-0.9, 0.16, -0.12],
}
const glowOf: Record<Biome, number> = {
  meadow: 0xfff3dc,
  desert: 0xffe2b0,
  forest: 0xfff0c8,
  ocean: 0xe6f0ff,
  lava: 0xffb58a,
  ice: 0xdceaff,
}
const wide: Record<PlanetId, number> = {
  solace: 0.62,
  kharat: 0.66,
  veyra: 0.56,
  nerith: 0.7,
  morrow: 0.78,
  hyoth: 0.6,
}
const far = new T.Vector3(...planetDir).normalize(),
  right = new T.Vector3(0, 1, 0).cross(far).negate().normalize(),
  up = right.clone().cross(far).normalize()
export const sunOf = (id: PlanetId) => {
  const [x, y, z] = suns[id]
  return new T.Vector3().addScaledVector(right, x).addScaledVector(up, y).addScaledVector(far, -z).normalize()
}
// Points and quads at infinity turn with the camera and never move with it.
const sky =
  'vec4 atInfinity(vec3 d){ vec4 v = projectionMatrix * vec4(mat3(modelViewMatrix) * d, 1.); return vec4(v.xy, v.w * .99999, v.w); }'

function starfield() {
  const r = rng(77),
    n = 2600,
    dir = new Float32Array(n * 3),
    look = new Float32Array(n * 3),
    tint = new Float32Array(n * 3),
    c = new T.Color()
  for (let i = 0; i < n; i++) {
    const z = r() * 2 - 1,
      a = r() * 6.283,
      k = Math.sqrt(1 - z * z)
    dir.set([Math.cos(a) * k, z, Math.sin(a) * k], i * 3)
    look.set([0.55 + r() ** 9 * 3.8, r() * 6.28, 0.5 + r() * 2.5], i * 3)
    c.setHSL(r() < 0.3 ? 0.07 : 0.6, 0.2 + r() * 0.5, 0.78)
    tint.set([c.r, c.g, c.b], i * 3)
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.BufferAttribute(dir, 3))
  g.setAttribute('look', new T.BufferAttribute(look, 3))
  g.setAttribute('tint', new T.BufferAttribute(tint, 3))
  const m = new T.Points(
    g,
    new T.ShaderMaterial({
      uniforms: { time: { value: 0 }, tall: { value: 800 } },
      vertexShader: `attribute vec3 look, tint; varying vec3 c; uniform float time, tall; ${sky}
        void main(){ gl_Position = atInfinity(position); float tw = .82 + .18 * sin(time * look.z + look.y); gl_PointSize = look.x * tall / 420.; c = tint * tw * (.7 + look.x * .9); }`,
      fragmentShader: `varying vec3 c; void main(){ float d = length(gl_PointCoord - .5); gl_FragColor = vec4(c * exp(-d * d * 22.) * 1.5, 1.); }`,
      blending: T.AdditiveBlending,
      depthTest: false,
      depthWrite: false,
    }),
  )
  m.frustumCulled = false
  m.renderOrder = -890
  // The same stars as lines, pulled away from the point ahead while the hyperdrive winds up.
  const line = new Float32Array(n * 6),
    end = new Float32Array(n * 2)
  for (let i = 0; i < n; i++) {
    line.set(dir.subarray(i * 3, i * 3 + 3), i * 6)
    line.set(dir.subarray(i * 3, i * 3 + 3), i * 6 + 3)
    end[i * 2 + 1] = 1
  }
  const lg = new T.BufferGeometry()
  lg.setAttribute('position', new T.BufferAttribute(line, 3))
  lg.setAttribute('end', new T.BufferAttribute(end, 1))
  const streak = new T.LineSegments(
    lg,
    new T.ShaderMaterial({
      uniforms: { ahead: { value: new T.Vector3(0, 0, -1) }, pull: { value: 0 } },
      vertexShader: `attribute float end; uniform vec3 ahead; uniform float pull; varying float a; ${sky}
        void main(){ a = (1. - end) * min(1., pull * 2.); gl_Position = atInfinity(normalize(position - ahead * pull * end * 1.6 * (1. + dot(position, ahead)))); }`,
      fragmentShader: `varying float a; void main(){ gl_FragColor = vec4(vec3(1.1, 1.6, 2.6) * a, 1.); }`,
      blending: T.AdditiveBlending,
      depthTest: false,
      depthWrite: false,
    }),
  )
  streak.frustumCulled = false
  streak.renderOrder = -885
  streak.visible = false
  return { m, streak }
}
// A flat picture at infinity.
function plate(fragment: string, uniforms: Record<string, T.IUniform>, order: number, add: boolean) {
  const m = new T.Mesh(
    new T.PlaneGeometry(2, 2),
    new T.ShaderMaterial({
      uniforms: {
        at: { value: new T.Vector3() },
        x: { value: new T.Vector3() },
        y: { value: new T.Vector3() },
        size: { value: 1 },
        ...uniforms,
      },
      vertexShader: `varying vec2 vUv; uniform vec3 at, x, y; uniform float size; ${sky} void main(){ vUv = uv; gl_Position = atInfinity(at + (x * position.x + y * position.y) * size); }`,
      fragmentShader: fragment,
      depthTest: false,
      depthWrite: false,
      blending: add ? T.AdditiveBlending : T.CustomBlending,
      blendSrc: T.OneFactor,
      blendDst: T.OneMinusSrcAlphaFactor,
      side: T.DoubleSide,
    }),
  )
  m.frustumCulled = false
  m.renderOrder = order
  return m
}
const dustBox = 220
function dustfield() {
  const n = 620,
    p = new Float32Array(n * 6),
    end = new Float32Array(n * 2),
    r = rng(5)
  for (let i = 0; i < n; i++) {
    const v = [r() * dustBox, r() * dustBox, r() * dustBox]
    p.set([...v, ...v], i * 6)
    end[i * 2 + 1] = 1
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.BufferAttribute(p, 3))
  g.setAttribute('end', new T.BufferAttribute(end, 1))
  const m = new T.LineSegments(
    g,
    new T.ShaderMaterial({
      uniforms: {
        eye: { value: new T.Vector3() },
        vel: { value: new T.Vector3() },
        tint: { value: new T.Color(0x9fc4e8) },
        k: { value: 0 },
      },
      vertexShader: `attribute float end; uniform vec3 eye, vel; uniform float k; varying float a;
        void main(){ vec3 d = mod(position - eye, ${dustBox}.) - ${dustBox / 2}.; float l = length(d); d -= vel * end * .035;
          a = smoothstep(${dustBox / 2}., 30., l) * smoothstep(4., 16., l) * k * (1. - end * .8);
          gl_Position = projectionMatrix * vec4(mat3(modelViewMatrix) * d, 1.); }`,
      fragmentShader: `varying float a; uniform vec3 tint; void main(){ gl_FragColor = vec4(tint * a, 1.); }`,
      blending: T.AdditiveBlending,
      depthWrite: false,
    }),
  )
  m.frustumCulled = false
  return m
}
function hyperspace() {
  const g = new T.CylinderGeometry(70, 70, 1400, 40, 1, true)
  g.rotateX(Math.PI / 2)
  const m = new T.Mesh(
    g,
    new T.ShaderMaterial({
      uniforms: { time: { value: 0 }, k: { value: 0 } },
      side: T.BackSide,
      depthWrite: false,
      vertexShader: `varying vec2 vUv; varying float z; void main(){ vUv = uv; z = position.z; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
      fragmentShader: `varying vec2 vUv; varying float z; uniform float time, k;
        float h(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
        float n(vec2 p, float w){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); vec2 o = vec2(1., 0.);
          #define H(q) h(vec2(mod((q).x, w), (q).y))
          return mix(mix(H(i), H(i + o.xy), f.x), mix(H(i + o.yx), H(i + o.xx), f.x), f.y); }
        void main(){ float a = vUv.x, d = -z;
          float tw = d * .0006 + time * .05;
          float s = n(vec2((a + tw) * 90., d * .006 - time * 11.), 90.), m = n(vec2((a + tw * .7) * 34., d * .0032 - time * 6.), 34.), b = n(vec2((a - tw) * 9., d * .0016 - time * 2.4), 9.);
          float line = pow(s, 7.) * 3.2 + pow(m, 4.) * 1.1;
          vec3 c = mix(vec3(.015, .05, .22), vec3(.1, .42, 1.25), b) * (.35 + m * .9) + vec3(.65, .95, 1.6) * line;
          float end = smoothstep(120., 690., d); c = mix(c, vec3(1.3, 2.1, 3.4), end * end * .9);
          gl_FragColor = vec4(c * k, 1.); }`,
    }),
  )
  m.frustumCulled = false
  m.renderOrder = -800
  m.visible = false
  return m
}
const rockShapes: T.BufferGeometry[] = []
function rockShape(kind: number, far = false) {
  const key = kind * 2 + (far ? 1 : 0)
  if (rockShapes[key]) return rockShapes[key]
  const g = new T.IcosahedronGeometry(1, far ? 3 : 7),
    p = g.getAttribute('position') as T.BufferAttribute,
    r = rng(90 + kind * 7),
    pits = Array.from({ length: 11 }, () => ({
      v: new T.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).normalize(),
      s: 0.16 + r() * 0.34,
    })),
    flat = new T.Vector3(1, 0.62 + r() * 0.3, 0.72 + r() * 0.25),
    v = new T.Vector3()
  const wave = (x: number, y: number, z: number, f: number) =>
    Math.sin(x * f + kind * 2) * Math.cos(y * f * 1.3 + kind) * Math.sin(z * f * 0.9 + 1 + kind)
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize()
    let k =
      1 + wave(v.x, v.y, v.z, 2.6) * 0.3 + wave(v.y, v.z, v.x, 6) * 0.1 + wave(v.z, v.x, v.y, 14) * 0.035
    for (const o of pits) {
      const d = v.distanceTo(o.v) / o.s
      if (d < 1.25) k += d < 1 ? (d * d - 1) * 0.16 * o.s * 3 : Math.sin(((d - 1) / 0.25) * Math.PI) * 0.03
    }
    v.multiply(flat).multiplyScalar(k)
    p.setXYZ(i, v.x, v.y, v.z)
  }
  g.computeVertexNormals()
  const c = new Clay().mesh(g, 0xffffff, 0, 0, 0, 1, 1, 1, { rough: 0.95 })
  g.dispose()
  const out = c.build(),
    q = out.getAttribute('position'),
    color = out.getAttribute('color') as T.BufferAttribute
  for (let i = 0; i < q.count; i++) {
    const l = Math.hypot(q.getX(i) / flat.x, q.getY(i) / flat.y, q.getZ(i) / flat.z),
      k = T.MathUtils.clamp(
        0.34 + (l - 0.8) * 1.3 + wave(q.getX(i), q.getY(i), q.getZ(i), 23) * 0.06,
        0.14,
        0.8,
      )
    color.setXYZ(i, k, k, k)
  }
  return (rockShapes[key] = out)
}
const spare = new T.Object3D()
const rockTint: Record<Biome, number> = {
  meadow: 0x84817d,
  desert: 0x907459,
  forest: 0x727e70,
  ocean: 0x72808d,
  lava: 0x6e5a56,
  ice: 0x8d9eab,
}
export class Oddity {
  root = new T.Group()
  private ship?: ShipModel
  private spin = 0.05
  private mesh?: T.Mesh<T.BufferGeometry, Matter>
  private arm?: T.Object3D
  constructor(readonly s: Signal) {
    const c = new Clay(),
      steel = 0x8f979d,
      dark = 0x24282c,
      metal = { rough: 0.45, metal: 0.7 },
      lamp = { glow: 3, rough: 1 }
    this.root.position.set(...s.at)
    if (s.model === 'derelict') {
      this.ship = new ShipModel('hauler', {
        base: 0x6a665f,
        second: 0x4a4641,
        accent: 0x6b3a24,
        glow: 0x223040,
        pattern: 'split',
        wear: 1,
        decal: 0,
      })
      this.root.add(this.ship.root)
      this.ship.root.rotation.set(0.5, 0.8, 1.1)
      this.spin = 0.012
      return
    }
    if (s.model === 'probe') {
      c.tube(0xc9a85a, 0, 0, 0, 4, 2.2, 4, { ...metal, sides: 8 })
      c.dome(0xe8e2d4, 0, 1.1, 0, 9, 2.4, 9, { rough: 0.5, rot: [Math.PI, 0, 0] }).limb(
        steel,
        [0, 0, 0],
        [0, 4.4, 0],
        0.16,
        0.05,
        metal,
      )
      for (const k of [-1, 1]) {
        c.limb(steel, [k * 2, 0, 0], [k * 13, 0.6, 0], 0.1, 0.06, metal)
        for (let i = 0; i < 4; i++)
          c.box(0x1b2f5e, k * (5 + i * 2.3), 0.3, 0, 2, 0.08, 3.4, { rough: 0.2, metal: 0.4 })
      }
      c.ball(0x8df5ff, 0, -1.5, 0, 0.9, 0.9, 0.9, lamp)
    }
    if (s.model === 'buoy') {
      c.tube(0xe07a2a, 0, 0, 0, 3.2, 6, 3.2, metal)
        .cone(steel, 0, 4.6, 0, 3, 3.4, 3, metal)
        .cone(steel, 0, -4.6, 0, 3, 3.4, 3, { ...metal, rot: [Math.PI, 0, 0] })
      for (let i = 0; i < 3; i++)
        c.ring(dark, 0, -2 + i * 2, 0, 1.75, 0.2, { ...metal, rot: [Math.PI / 2, 0, 0] })
      c.limb(steel, [0, 6, 0], [0, 12, 0], 0.12, 0.04, metal)
        .ball(0xff5a3a, 0, 12, 0, 0.7, 0.7, 0.7, lamp)
        .ball(0xffd25a, 0, -6.6, 0, 0.8, 0.8, 0.8, lamp)
    }
    if (s.model === 'monolith') {
      c.box(0x030304, 0, 0, 0, 40, 90, 10, { rough: 0.06, metal: 0.9, bevel: 0.05 })
      this.spin = 0
    }
    if (s.model === 'pod') {
      c.tube(0xb7b2a6, 0, 0, 0, 4.4, 7, 4.4, { ...metal, sides: 10, rot: [Math.PI / 2, 0, 0] }).ball(
        0xb7b2a6,
        0,
        0,
        -3.5,
        4.3,
        4.3,
        3,
        metal,
      )
      c.ball(0x0b1c26, 0, 1.2, -3.6, 2.2, 1.6, 2, { rough: 0.05, metal: 0.5 }).ball(
        0xffc66a,
        0,
        1.1,
        -3.4,
        1.6,
        1,
        1.4,
        { glow: 1.4 },
      )
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * 6.283 + 0.785
        c.box(0xd0502a, Math.cos(a) * 2.5, Math.sin(a) * 2.5, 2.6, 1.3, 1.3, 2.4, {
          ...metal,
          rot: [0, 0, a],
        })
      }
    }
    if (s.model === 'bones') {
      // Spine and ribs curled in a wide arc.
      const bone = { rough: 0.85 },
        at = (k: number) => {
          const a = k * 3.6 - 1.8
          return [Math.sin(a) * 190, Math.sin(k * 5) * 26, Math.cos(a) * 190 - 60] as [number, number, number]
        }
      for (let i = 0; i < 46; i++) {
        const k = i / 46,
          p = at(k),
          q = at(k + 1 / 46),
          fat = 4 + Math.sin(k * Math.PI) * 9,
          yaw = Math.atan2(q[0] - p[0], q[2] - p[2])
        c.limb(0xcfc3a6, p, q, fat * 0.42, fat * 0.4, bone).ball(
          0xbdb092,
          ...p,
          fat * 1.15,
          fat * 1.3,
          fat * 1.15,
          bone,
        )
        if (i > 5 && i < 34 && i % 2)
          c.at(...p, 0, yaw, 0, () => {
            const r = Math.sin(((i - 5) / 29) * Math.PI) * 44 + 8
            for (const s of [-1, 1]) {
              c.limb(0xc8bb9c, [0, 0, 0], [s * r * 0.8, -r * 0.28, 0], 2.2, 1.9, bone)
              c.limb(0xc8bb9c, [s * r * 0.8, -r * 0.28, 0], [s * r * 0.7, -r * 1.1, 0], 1.9, 1.2, bone)
              c.limb(0xc8bb9c, [s * r * 0.7, -r * 1.1, 0], [s * r * 0.2, -r * 1.45, 0], 1.2, 0.4, bone)
            }
          })
      }
      const e = at(1.02)
      c.at(...e, 0.3, 2.1, 0, () => {
        c.ball(0xd6caac, 0, 4, 0, 34, 26, 48, bone).ball(0xcabd9e, 0, -2, 34, 22, 14, 44, bone)
        for (const s of [-1, 1]) {
          c.ball(0x0a0908, s * 11, 7, 15, 9, 9, 11, { rough: 1 }).ball(
            0x6fd8ff,
            s * 11,
            7,
            17,
            1.4,
            1.4,
            1.4,
            { glow: 2.5 },
          )
          for (let i = 0; i < 7; i++)
            c.cone(0xe8dfc6, s * 7.5, -9, 22 + i * 4.4, 2, 7, 2, { ...bone, rot: [Math.PI, 0, 0] })
        }
      })
      this.spin = 0.004
    }
    if (s.model === 'drifter') {
      c.ball(0xe6e3da, 0, 0, 0, 0.62, 0.8, 0.42, { rough: 0.8 })
        .ball(0xe6e3da, 0, 0.62, 0, 0.5, 0.5, 0.5, { rough: 0.6 })
        .ball(0x120c08, 0, 0.63, -0.12, 0.38, 0.34, 0.34, { rough: 0.05, metal: 0.8 })
      c.box(0xbdb8aa, 0, 0.1, 0.3, 0.5, 0.66, 0.26, { rough: 0.7 })
      for (const s of [-1, 1])
        c.limb(0xdedace, [s * 0.16, -0.36, 0], [s * 0.24, -0.82, -0.06], 0.12, 0.1, { rough: 0.8 }).limb(
          0xdedace,
          [s * 0.24, -0.82, -0.06],
          [s * 0.2, -1.26, 0.1],
          0.1,
          0.09,
          { rough: 0.8 },
        )
      c.limb(0xdedace, [-0.34, 0.26, 0], [-0.66, -0.1, 0.05], 0.1, 0.08, { rough: 0.8 }).ball(
        0xff7a3a,
        0.1,
        0.12,
        -0.24,
        0.07,
        0.07,
        0.05,
        lamp,
      )
      const a = new Clay()
        .limb(0xdedace, [0, 0, 0], [0.3, 0.42, 0], 0.1, 0.08, { rough: 0.8 })
        .ball(0xcfcabb, 0.34, 0.5, 0, 0.16, 0.2, 0.12, { rough: 0.8 })
      this.arm = new T.Mesh(a.build(), matter({ wear: 0.4 }))
      this.arm.position.set(0.32, 0.26, 0)
      this.root.add(this.arm)
      this.root.scale.setScalar(s.name.includes('sentinel') ? 9 : 5)
      this.spin = 0.1
    }
    this.mesh = new T.Mesh(c.build(), matter({ wear: s.model === 'monolith' ? 0 : 0.6, rim: 0.2 }))
    this.mesh.castShadow = true
    this.root.add(this.mesh)
  }
  update(dt: number, t: number) {
    this.root.rotation.y += this.spin * dt
    this.root.rotation.x += this.spin * 0.4 * dt
    if (this.arm) this.arm.rotation.z = Math.sin(t * 2.6) * 0.5
    this.ship?.update(
      { thr: 0, boost: 0, hurt: 1, lost: 5, combat: false, landed: false, shieldHit: 0 },
      dt,
      t,
    )
    if (this.mesh)
      this.mesh.material.userData.u.power.value =
        this.s.model === 'bones' ? 0.4 + 0.6 * Math.max(0, Math.sin(t * 2.2)) : Math.sin(t * 3) > 0 ? 1 : 0.15
  }
  dispose() {
    this.root.removeFromParent()
    this.ship?.dispose()
    this.root.traverse((o) => {
      if (!(o instanceof T.Mesh) || this.ship) return
      o.geometry.dispose()
      o.material.dispose()
    })
  }
}
type Plate = ReturnType<typeof plate>
export class Cosmos {
  root = new T.Group()
  id?: PlanetId
  warp = 0 // 0..1 while the hyperdrive charges
  tunnel = 0 // 0..1 inside hyperspace
  station?: StationModel
  private back: ReturnType<typeof dome>
  private stars: T.Points<T.BufferGeometry, T.ShaderMaterial>
  private streak: T.LineSegments<T.BufferGeometry, T.ShaderMaterial>
  private planet: Plate
  private sun: Plate
  private dust: T.LineSegments<T.BufferGeometry, T.ShaderMaterial>
  private tube: T.Mesh<T.BufferGeometry, T.ShaderMaterial>
  private gate: T.Group
  private rocks: { m: T.InstancedMesh; low: T.InstancedMesh; list: ReturnType<typeof sector>['rocks'] }[] = []
  private odd: Oddity[] = []
  private art = new Map<PlanetId, { planet: T.WebGLRenderTarget; nebula: T.WebGLRenderTarget }>()
  private stone?: Matter
  private scrap?: Matter
  private scraps: ReturnType<typeof debris> = []
  private sight = new Sight()
  private fleet = new Fleet()
  private things = new T.Group()
  constructor(private w: World) {
    const blank = new T.Texture(),
      { m, streak } = starfield()
    this.back = dome(blank)
    this.stars = m
    this.streak = streak
    this.planet = plate(
      'varying vec2 vUv; uniform sampler2D map; void main(){ gl_FragColor = texture2D(map, vUv); }',
      { map: { value: blank } },
      -870,
      false,
    )
    this.sun = plate(
      `varying vec2 vUv; uniform vec3 tint; void main(){ vec2 p = vUv * 2. - 1.; float d = length(p), a = atan(p.y, p.x);
        float core = smoothstep(.055, .04, d) * 14.; float glow = .035 / (d * d * 6. + .012) * smoothstep(1., .25, d);
        float ray = pow(max(0., sin(a * 3. + 1.) * sin(a * 7.)), 6.) * .16 / (d * 4. + .2) * smoothstep(1., .1, d);
        gl_FragColor = vec4(tint * (core + glow + ray), 1.); }`,
      { tint: { value: new T.Color() } },
      -880,
      true,
    )
    this.dust = dustfield()
    this.tube = hyperspace()
    this.gate = this.gateway()
    this.things.add(this.gate)
    this.root.add(
      this.back,
      this.stars,
      this.streak,
      this.sun,
      this.planet,
      this.fleet.root,
      this.tube,
      this.things,
      this.dust,
    )
    w.scene.add(this.root)
  }
  // A wide ring of beacons marks where crews can beam down.
  private gateway() {
    const g = new T.Group(),
      c = new Clay()
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * 6.283,
        x = Math.cos(a) * 340,
        y = Math.sin(a) * 340
      c.at(x, y, 0, 0, 0, a, () => {
        c.box(0x6a747c, 0, 0, 0, 16, 7, 12, { rough: 0.5, metal: 0.6, bevel: 1 }).box(
          0x2a3036,
          -6,
          0,
          0,
          8,
          10,
          7,
          { rough: 0.5, metal: 0.5, bevel: 0.8 },
        )
        c.box(0x7fe3ff, -9, 0, 0, 2, 5, 5, { glow: 3 })
          .limb(0x8a949c, [8, 0, 0], [26, 0, 0], 0.5, 0.2, { metal: 0.7 })
          .ball(0xff6a4a, 26, 0, 0, 2, 2, 2, { glow: 3 })
      })
    }
    const ring = new T.Mesh(c.build(), matter({ wear: 0.5, panels: 3, rim: 0.2 }))
    const halo = new T.Mesh(
      new T.RingGeometry(300, 326, 96, 1),
      new T.ShaderMaterial({
        uniforms: { time: { value: 0 } },
        vertexShader:
          'varying vec3 p; void main(){ p = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
        fragmentShader: `varying vec3 p; uniform float time; void main(){ float a = atan(p.y, p.x), r = (length(p) - 300.) / 26.; float s = step(.5, fract(a * 9.5493 * 1. - time * .6)) * .6 + .25; gl_FragColor = vec4(vec3(.25, .8, 1.3) * s * r * r * .8, 1.); }`,
        blending: T.AdditiveBlending,
        side: T.DoubleSide,
        transparent: true,
        depthWrite: false,
      }),
    )
    halo.name = 'halo'
    g.add(ring, halo)
    g.position.set(...orbitGate)
    g.lookAt(0, 0, 4000)
    return g
  }
  // Paint a sector before the ship gets there. Costs one frame, so it runs under the hyperspace tunnel.
  prepare(id: PlanetId) {
    let a = this.art.get(id)
    if (a) return a
    const low = this.w.pipe.tier === 'low',
      [x, y, z] = suns[id]
    a = {
      planet: paintPlanet(
        this.w.renderer,
        planets[id].biome,
        low ? 768 : 1280,
        new T.Vector3(x, y, z).normalize(),
      ),
      nebula: paintNebula(this.w.renderer, id, low ? 1024 : 2048),
    }
    this.art.set(id, a)
    if (this.art.size > 2) {
      const [old, art] = [...this.art].find(([k]) => k !== id && k !== this.id)!
      art.planet.dispose()
      art.nebula.dispose()
      this.art.delete(old)
    }
    return a
  }
  enter(id: PlanetId) {
    if (this.id === id) return
    this.id = id
    const a = this.prepare(id),
      sun = sunOf(id),
      biome = planets[id].biome
    this.back.material.uniforms.map.value = a.nebula.texture
    const p = this.planet.material.uniforms
    p.map.value = a.planet.texture
    p.at.value.copy(far)
    p.x.value.copy(right)
    p.y.value.copy(up)
    const s = this.sun.material.uniforms,
      side = new T.Vector3(0, 1, 0).cross(sun).normalize()
    s.at.value.copy(sun)
    s.x.value.copy(side)
    s.y.value.copy(sun).cross(side)
    s.size.value = 0.62
    s.tint.value.setHex(glowOf[biome])
    this.station?.dispose()
    this.station = undefined
    const st = stationOf(id)
    if (st) {
      this.station = new StationModel(st)
      this.station.root.position.set(...stations[st].at)
      this.things.add(this.station.root)
    }
    for (const o of this.odd) o.dispose()
    this.odd = sector(id).signals.map((v) => new Oddity(v))
    for (const o of this.odd) this.things.add(o.root)
    for (const r of this.rocks) {
      for (const m of [r.m, r.low]) {
        m.removeFromParent()
        m.dispose()
      }
    }
    for (const { m } of this.scraps) {
      m.removeFromParent()
      m.dispose()
    }
    this.scrap ??= scrapSkin()
    this.scraps = debris(id, sector(id).rocks, this.scrap)
    this.things.add(...this.scraps.map((s) => s.m))
    this.fleet.enter(id, sun, glowOf[biome], nebulae[id].b)
    this.stone ??= matter({ wear: 0, rim: 0.12 })
    this.stone.color.setHex(rockTint[biome])
    this.rocks = []
    for (let k = 0; k < 4; k++) {
      const list = sector(id).rocks.filter((r) => r.kind === k)
      if (!list.length) continue
      const [m, low] = [false, true].map((far) => {
        const q = new T.InstancedMesh(rockShape(k, far), this.stone, list.length)
        q.receiveShadow = true
        q.frustumCulled = false
        this.things.add(q)
        return q
      })
      this.rocks.push({ m, low, list })
    }
    this.turn(0)
  }
  light() {
    const { w } = this,
      id = this.id ?? 'solace',
      biome = planets[id].biome,
      n = nebulae[id],
      a = new T.Color(n.a),
      b = new T.Color(n.b)
    w.skybox.mesh.visible = false
    w.sky(0x05070c, 4e5, 3e5, {
      top: a.clone().multiplyScalar(0.5).getHex(),
      horizon: b.clone().multiplyScalar(0.34).getHex(),
      ground: a.clone().multiplyScalar(0.3).getHex(),
      sun: glowOf[biome],
    })
    const s = sunOf(id)
    w.light.color.setHex(glowOf[biome])
    w.light.intensity = 4.2
    w.hemi.color.copy(b).lerp(new T.Color(0xffffff), 0.3)
    w.hemi.groundColor.copy(a)
    w.hemi.intensity = 0.4
    w.relight(s.x, s.y, s.z)
  }
  // Only what the camera can see is drawn, and far rocks use a coarse shape.
  private turn(t: number) {
    const o = spare,
      { sight } = this
    sight.aim(this.w.camera)
    for (const { m, low, list } of this.rocks) {
      let a = 0,
        b = 0
      for (const r of list) {
        const d = sight.to(r.x, r.y, r.z, r.r * 1.6)
        if (d < 0) continue
        o.position.set(r.x, r.y, r.z)
        o.rotation.set(r.x + t * r.spin, r.z + t * r.spin * 0.7, r.y)
        o.scale.setScalar(r.r)
        o.updateMatrix()
        if (d < r.r * 30) m.setMatrixAt(a++, o.matrix)
        else low.setMatrixAt(b++, o.matrix)
      }
      m.count = a
      low.count = b
      m.visible = a > 0
      low.visible = b > 0
      m.instanceMatrix.needsUpdate = low.instanceMatrix.needsUpdate = true
    }
    for (const s of this.scraps) s.pick(sight)
  }
  update(dt: number, t: number, eye: T.Vector3, vel: T.Vector3, heading: T.Quaternion) {
    const inside = this.tunnel > 0.01
    this.back.visible =
      this.stars.visible =
      this.planet.visible =
      this.fleet.root.visible =
      this.sun.visible =
      this.dust.visible =
      this.things.visible =
        !inside
    this.tube.visible = inside
    if (inside) {
      this.tube.position.copy(eye)
      this.tube.quaternion.copy(heading)
      this.tube.material.uniforms.time.value = t
      this.tube.material.uniforms.k.value = this.tunnel
      this.streak.visible = false
      return
    }
    this.stars.material.uniforms.time.value = t
    this.fleet.update(t, eye)
    this.stars.material.uniforms.tall.value = this.w.canvas.clientHeight
    this.streak.visible = this.warp > 0.01
    if (this.streak.visible) {
      this.streak.material.uniforms.pull.value = this.warp ** 2
      this.streak.material.uniforms.ahead.value.set(0, 0, -1).applyQuaternion(heading)
    }
    // The planet swells a little near the gate, which is as close as ships get.
    const near = T.MathUtils.clamp(
      1 - Math.hypot(eye.x - orbitGate[0], eye.y - orbitGate[1], eye.z - orbitGate[2]) / 12000,
      0,
      1,
    )
    this.planet.material.uniforms.size.value = wide[this.id ?? 'solace'] * (1 + near * near * 0.75)
    const d = this.dust.material.uniforms
    d.eye.value.copy(eye)
    d.vel.value.copy(vel)
    d.k.value = 0.16 + Math.min(0.9, vel.length() / 420)
    const halo = this.gate.getObjectByName('halo') as T.Mesh<T.BufferGeometry, T.ShaderMaterial>
    halo.material.uniforms.time.value = t
    this.gate.rotation.z += dt * 0.01
    this.turn(t)
    for (const o of this.odd) {
      o.root.visible = o.root.position.distanceToSquared(eye) < 3600 ** 2
      if (o.root.visible) o.update(dt, t)
    }
    this.station?.update(dt, t)
  }
  show(on: boolean) {
    this.root.visible = on
  }
}
