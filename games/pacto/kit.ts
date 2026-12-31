import * as T from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { World } from '../common/stage'

// Every toy is one merged mesh with painted vertices. `kind` tells the shader what each part does.
export const Paint = {
  solid: 0,
  window: 1, // lights up at dusk
  leaf: 2, // sways, follows the season
  cloth: 3, // team color, flaps
  crop: 4, // sways, ripens and is cut in winter
  team: 5,
  legL: 6,
  legR: 7,
  armL: 8,
  armR: 9,
  glow: 10,
  shirt: 11, // instance color without cloth motion
} as const
type Turn = { rx?: number; ry?: number; rz?: number; kind?: number; c?: number }
export const climate = {
  time: { value: 0 },
  snow: { value: 0 },
  night: { value: 0 },
  wet: { value: 0 },
  leaf: { value: new T.Color(1, 1, 1) },
  crop: { value: new T.Color(1, 1, 1) },
  ripe: { value: 0.5 },
}
function chamfer(w: number, h: number, d: number, b: number) {
  const x = w / 2,
    y = h / 2,
    z = d / 2
  b = Math.min(b, x * 0.6, y * 0.6, z * 0.6)
  const out: number[] = []
  const quad = (a: number[], e: number[], f: number[], g: number[]) =>
    out.push(...a, ...e, ...f, ...a, ...f, ...g)
  // Faces, then edges, then corners. Winding is fixed against the outward direction.
  const fix = (pts: number[][], n: number[]) => {
    const [p, q, r] = pts
    const u = [q[0] - p[0], q[1] - p[1], q[2] - p[2]],
      v = [r[0] - p[0], r[1] - p[1], r[2] - p[2]]
    const c =
      (u[1] * v[2] - u[2] * v[1]) * n[0] +
      (u[2] * v[0] - u[0] * v[2]) * n[1] +
      (u[0] * v[1] - u[1] * v[0]) * n[2]
    const l = c < 0 ? [...pts].reverse() : pts
    if (l.length === 4) quad(l[0], l[1], l[2], l[3])
    else out.push(...l[0], ...l[1], ...l[2])
  }
  const S = [-1, 1]
  for (const s of S) {
    fix(
      [
        [s * x, -y + b, -z + b],
        [s * x, y - b, -z + b],
        [s * x, y - b, z - b],
        [s * x, -y + b, z - b],
      ],
      [s, 0, 0],
    )
    fix(
      [
        [-x + b, s * y, -z + b],
        [x - b, s * y, -z + b],
        [x - b, s * y, z - b],
        [-x + b, s * y, z - b],
      ],
      [0, s, 0],
    )
    fix(
      [
        [-x + b, -y + b, s * z],
        [x - b, -y + b, s * z],
        [x - b, y - b, s * z],
        [-x + b, y - b, s * z],
      ],
      [0, 0, s],
    )
    for (const t of S) {
      fix(
        [
          [s * x, t * (y - b), -z + b],
          [s * x, t * (y - b), z - b],
          [s * (x - b), t * y, z - b],
          [s * (x - b), t * y, -z + b],
        ],
        [s, t, 0],
      )
      fix(
        [
          [s * x, -y + b, t * (z - b)],
          [s * x, y - b, t * (z - b)],
          [s * (x - b), y - b, t * z],
          [s * (x - b), -y + b, t * z],
        ],
        [s, 0, t],
      )
      fix(
        [
          [-x + b, s * y, t * (z - b)],
          [x - b, s * y, t * (z - b)],
          [x - b, s * (y - b), t * z],
          [-x + b, s * (y - b), t * z],
        ],
        [0, s, t],
      )
      for (const r of S)
        fix(
          [
            [s * x, t * (y - b), r * (z - b)],
            [s * (x - b), t * y, r * (z - b)],
            [s * (x - b), t * (y - b), r * z],
          ],
          [s, t, r],
        )
    }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(out, 3))
  g.computeVertexNormals()
  return g
}
const euler = new T.Euler(),
  turn = new T.Quaternion(),
  matrix = new T.Matrix4(),
  tone = new T.Color()
export class Kit {
  private parts: T.BufferGeometry[] = []
  private seed = 5
  random() {
    return (this.seed = (this.seed * 16807) % 2147483647) / 2147483647
  }
  add(raw: T.BufferGeometry, color: number, x: number, y: number, z: number, o: Turn = {}) {
    const g = raw.index ? raw.toNonIndexed() : raw
    if (g !== raw) raw.dispose()
    g.deleteAttribute('uv')
    matrix.compose(
      new T.Vector3(x, y, z),
      turn.setFromEuler(euler.set(o.rx ?? 0, o.ry ?? 0, o.rz ?? 0)),
      new T.Vector3(1, 1, 1),
    )
    g.applyMatrix4(matrix)
    const n = g.attributes.position.count,
      col = new Float32Array(n * 3),
      kind = new Float32Array(n).fill(o.kind ?? 0)
    tone.setHex(color).multiplyScalar(0.95 + this.random() * 0.1)
    for (let i = 0; i < n; i++) {
      // Contact shading keeps small parts grounded on every quality tier.
      const f = 0.78 + 0.22 * Math.min(1, Math.max(0, g.attributes.position.getY(i) / 0.45))
      col[i * 3] = tone.r * f
      col[i * 3 + 1] = tone.g * f
      col[i * 3 + 2] = tone.b * f
    }
    g.setAttribute('color', new T.BufferAttribute(col, 3))
    g.setAttribute('kind', new T.BufferAttribute(kind, 1))
    this.parts.push(g)
    return this
  }
  box(c: number, x: number, y: number, z: number, w: number, h: number, d: number, o: Turn = {}) {
    return this.add(chamfer(w, h, d, o.c ?? 0.03), c, x, y, z, o)
  }
  rod(
    c: number,
    x: number,
    y: number,
    z: number,
    r: number,
    h: number,
    o: Turn & { top?: number; n?: number } = {},
  ) {
    return this.add(new T.CylinderGeometry(o.top ?? r, r, h, o.n ?? 8), c, x, y, z, o)
  }
  ball(c: number, x: number, y: number, z: number, w: number, h = w, d = w, o: Turn & { n?: number } = {}) {
    return this.add(new T.IcosahedronGeometry(0.5, o.n ?? 1).scale(w, h, d), c, x, y, z, o)
  }
  // Uneven boulder or foliage clump.
  lump(c: number, x: number, y: number, z: number, w: number, h = w, d = w, o: Turn = {}) {
    const g = new T.IcosahedronGeometry(0.5, 1),
      p = g.attributes.position
    for (let i = 0; i < p.count; i++) {
      const a = p.getX(i),
        b = p.getY(i),
        e = p.getZ(i),
        f = 1 + 0.16 * Math.sin(a * 9 + x * 3) * Math.cos(b * 8 + e * 7 + z)
      p.setXYZ(i, a * f * w, b * f * h, e * f * d)
    }
    g.computeVertexNormals()
    return this.add(g, c, x, y, z, o)
  }
  // Pitched roof made from rows of tiles. The ridge runs along x.
  roof(
    c: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    o: { ry?: number; rows?: number } = {},
  ) {
    const rows = o.rows ?? 4,
      slope = Math.atan2(h, d / 2),
      length = Math.hypot(h, d / 2),
      ry = o.ry ?? 0
    const cos = Math.cos(ry),
      sin = Math.sin(ry)
    for (const s of [-1, 1])
      for (let r = 0; r < rows; r++) {
        const f = (r + 0.5) / rows,
          lz = s * (d / 2) * (1 - f),
          ly = h * f + 0.04
        const g = chamfer(w, 0.09, length / rows + 0.07, 0.02)
        g.rotateX(s * (slope - 0.1))
        g.translate(0, ly, lz)
        this.add(g, r % 2 ? c : shade(c, 0.9), x, y, z, { ry })
      }
    const wall = new T.BufferGeometry(),
      a = w / 2 - 0.12
    const tri: number[] = []
    for (const s of [-1, 1]) {
      const v = [
        [s * a, 0, -d / 2 + 0.12],
        [s * a, h - 0.04, 0],
        [s * a, 0, d / 2 - 0.12],
      ]
      for (const p of s > 0 ? v : v.reverse()) tri.push(...p)
    }
    wall.setAttribute('position', new T.Float32BufferAttribute(tri, 3))
    wall.computeVertexNormals()
    this.add(wall, 0xf0dcb4, x, y, z, { ry })
    return this.add(
      chamfer(w + 0.06, 0.11, 0.14, 0.03),
      shade(c, 0.78),
      x + sin * 0,
      y + h + 0.05,
      z + cos * 0,
      { ry },
    )
  }
  // Window with a frame and a sill. `ry` is the wall direction.
  window(x: number, y: number, z: number, ry = 0, w = 0.3, h = 0.36) {
    const dx = Math.sin(ry) * 0.025,
      dz = Math.cos(ry) * 0.025
    this.box(0x6b4630, x, y, z, w + 0.1, h + 0.1, 0.05, { ry })
    return this.box(0x4d6d86, x + dx, y, z + dz, w, h, 0.05, { ry, kind: Paint.window })
  }
  flag(x: number, y: number, z: number, h = 1, w = 0.6, tall = 0.36) {
    this.rod(0x7a5536, x, y + h / 2, z, 0.03, h, { n: 5 })
    this.ball(0xf2c84e, x, y + h + 0.03, z, 0.1, 0.1, 0.1, { n: 0 })
    const g = new T.PlaneGeometry(w, tall, 6, 1).translate(w / 2 + 0.03, 0, 0)
    const back = g
      .clone()
      .rotateY(Math.PI)
      .translate(w + 0.06, 0, -0.012)
    for (const p of [g, back]) this.add(p, 0xffffff, x, y + h - tall / 2 - 0.05, z, { kind: Paint.cloth })
    return this
  }
  done() {
    const g = mergeGeometries(this.parts)!
    this.parts.forEach((p) => p.dispose())
    this.parts = []
    return g
  }
}
export const shade = (c: number, f: number) => new T.Color(c).multiplyScalar(f).getHex()

const vertexHead = /* glsl */ `#include <common>
attribute float kind; attribute vec3 iTint; attribute vec4 iAnim;
uniform float toyTime; uniform float ripe;
varying float vKind; varying vec3 vTint; varying vec3 vToy; varying float vUp; varying float vChar;
vec3 swing(vec3 p, float hip, float a){ float c = cos(a), s = sin(a); p.y -= hip; p.yz = mat2(c, s, -s, c) * p.yz; p.y += hip; return p; }`
const vertexBody = /* glsl */ `#include <begin_vertex>
vKind = kind; vTint = iTint; vChar = iAnim.w;
{
  #ifdef USE_INSTANCING
    vec3 root = instanceMatrix[3].xyz; vec3 wn = mat3(instanceMatrix) * normal;
  #else
    vec3 root = modelMatrix[3].xyz; vec3 wn = normal;
  #endif
  vUp = normalize(wn).y; vToy = position + root;
  float beat = sin(iAnim.x) * iAnim.y;
  if (kind == 2.) { float g = sin(toyTime * 1.6 + root.x * .4 + root.z * .3 + position.y) * .035 * position.y; transformed.xz += vec2(g, g * .6); }
  else if (kind == 3.) { float f = max(0., position.x - .02); transformed.z += sin(toyTime * 6. - position.x * 7. + root.x) * .13 * min(1., abs(f) * 2.2); }
  else if (kind == 4.) { transformed.y *= mix(.35, 1., ripe); float g = sin(toyTime * 2. + root.x + root.z * .7 + position.x * 1.4 + position.z) * .09 * position.y; transformed.x += g; }
  else if (kind == 6.) transformed = swing(transformed, .27, beat);
  else if (kind == 7.) transformed = swing(transformed, .27, -beat);
  else if (kind == 8.) transformed = swing(transformed, .5, iAnim.z > 0. ? -iAnim.z : -beat * .9);
  else if (kind == 9.) transformed = swing(transformed, .5, iAnim.z != 0. ? -abs(iAnim.z) : beat * .9);
}`
const fragmentHead = /* glsl */ `#include <common>
uniform float snow; uniform float night; uniform float wet; uniform vec3 leafTone; uniform vec3 cropTone;
varying float vKind; varying vec3 vTint; varying vec3 vToy; varying float vUp; varying float vChar;
float grit(vec3 p){ return fract(sin(dot(floor(p), vec3(12.9, 78.2, 37.7))) * 43758.5); }`
const fragmentBody = /* glsl */ `#include <color_fragment>
float glowing = 0.;
if (vKind > 1.5 && vKind < 2.5) diffuseColor.rgb *= leafTone;
else if (vKind > 3.5 && vKind < 4.5) diffuseColor.rgb *= cropTone;
else if ((vKind > 2.5 && vKind < 3.5) || (vKind > 4.5 && vKind < 5.5) || vKind > 10.5) diffuseColor.rgb *= vTint;
if (vKind > .5 && vKind < 1.5) glowing = night * step(.28, grit(vToy * .9)) * 1.7;
if (vKind > 9.5 && vKind < 10.5) glowing = .6 + night * 1.6;
diffuseColor.rgb *= .955 + .09 * grit(vToy * 11.);
diffuseColor.rgb *= 1. - .16 * wet;
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.045, .036, .03), clamp(vChar, 0., 1.) * (.62 + .3 * grit(vToy * 4.)));
float frost = snow * smoothstep(.3, .72, vUp) * step(vKind, 5.5) * (1. - step(.5, glowing));
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.93, .96, 1.), frost * .92);`
export function toyMaterial() {
  const m = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, metalness: 0 })
  m.customProgramCacheKey = () => 'river-toy'
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, {
      toyTime: climate.time,
      snow: climate.snow,
      night: climate.night,
      wet: climate.wet,
      leafTone: climate.leaf,
      cropTone: climate.crop,
      ripe: climate.ripe,
    })
    s.vertexShader = s.vertexShader
      .replace('#include <common>', vertexHead)
      .replace('#include <begin_vertex>', vertexBody)
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', fragmentHead)
      .replace('#include <color_fragment>', fragmentBody)
      .replace(
        '#include <emissivemap_fragment>',
        '#include <emissivemap_fragment>\ntotalEmissiveRadiance += (vKind < 5. ? vec3(1., .66, .27) : diffuseColor.rgb) * glowing;',
      )
  }
  return m
}
const white = new T.Color(1, 1, 1)
// Instanced toys of one shape, rewritten every frame without allocations.
export class Flock {
  mesh: T.InstancedMesh
  private n = 0
  private tint: T.InstancedBufferAttribute
  private anim: T.InstancedBufferAttribute
  constructor(
    w: World,
    geometry: T.BufferGeometry,
    material: T.Material,
    readonly max: number,
    shadow = true,
  ) {
    this.tint = new T.InstancedBufferAttribute(new Float32Array(max * 3), 3)
    this.anim = new T.InstancedBufferAttribute(new Float32Array(max * 4), 4)
    geometry.setAttribute('iTint', this.tint)
    geometry.setAttribute('iAnim', this.anim)
    this.mesh = new T.InstancedMesh(geometry, material, max)
    this.mesh.castShadow = shadow
    this.mesh.receiveShadow = true
    this.mesh.frustumCulled = false
    this.mesh.count = 0
    w.scene.add(this.mesh)
  }
  begin() {
    this.n = 0
  }
  put(
    x: number,
    y: number,
    z: number,
    yaw = 0,
    scale = 1,
    tall = scale,
    tint = white,
    phase = 0,
    stride = 0,
    arm = 0,
    char = 0,
    lean = 0,
  ) {
    if (this.n >= this.max) return
    const i = this.n++,
      m = this.mesh.instanceMatrix.array,
      o = i * 16,
      c = Math.cos(yaw),
      s = Math.sin(yaw),
      cl = Math.cos(lean),
      sl = Math.sin(lean)
    // yaw * lean about local x * scale
    m[o] = c * scale
    m[o + 1] = 0
    m[o + 2] = -s * scale
    m[o + 3] = 0
    m[o + 4] = s * sl * tall
    m[o + 5] = cl * tall
    m[o + 6] = c * sl * tall
    m[o + 7] = 0
    m[o + 8] = s * cl * scale
    m[o + 9] = -sl * scale
    m[o + 10] = c * cl * scale
    m[o + 11] = 0
    m[o + 12] = x
    m[o + 13] = y
    m[o + 14] = z
    m[o + 15] = 1
    const t = this.tint.array,
      a = this.anim.array
    t[i * 3] = tint.r
    t[i * 3 + 1] = tint.g
    t[i * 3 + 2] = tint.b
    a[i * 4] = phase
    a[i * 4 + 1] = stride
    a[i * 4 + 2] = arm
    a[i * 4 + 3] = char
  }
  // Spins about the local z axis, for sails and wheels.
  spin(x: number, y: number, z: number, yaw: number, angle: number, scale = 1, tint = white) {
    if (this.n >= this.max) return
    const i = this.n
    this.put(x, y, z, yaw, scale, scale, tint)
    const m = this.mesh.instanceMatrix.array,
      o = i * 16,
      c = Math.cos(yaw),
      s = Math.sin(yaw),
      ca = Math.cos(angle) * scale,
      sa = Math.sin(angle) * scale
    m[o] = c * ca
    m[o + 1] = sa
    m[o + 2] = -s * ca
    m[o + 4] = -c * sa
    m[o + 5] = ca
    m[o + 6] = s * sa
  }
  end() {
    this.mesh.count = this.n
    this.mesh.visible = this.n > 0
    if (!this.n) return
    for (const a of [this.mesh.instanceMatrix, this.tint, this.anim]) {
      a.clearUpdateRanges()
      a.addUpdateRange(0, this.n * a.itemSize)
      a.needsUpdate = true
    }
  }
}
