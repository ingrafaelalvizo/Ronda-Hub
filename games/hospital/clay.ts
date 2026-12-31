// Merged models. A room, a prop or a person is one mesh with color, finish and floor pattern per vertex.
import * as T from 'three'
import { bevelBox, bevelTube } from '../common/render'

export const enum Pat {
  plain,
  tile,
  wood,
  dots,
}
export type Finish = {
  rough?: number
  metal?: number
  glow?: number
  bevel?: number
  rot?: [number, number, number]
  top?: number
  sides?: number
  pat?: Pat
}
export type V3 = [number, number, number]
export type Skin = (x: number, y: number, z: number) => [bone: number, other: number, share: number]
const base = {
  box: bevelBox(),
  ball: new T.SphereGeometry(0.5, 20, 14),
  bead: new T.SphereGeometry(0.5, 14, 9),
  nub: new T.IcosahedronGeometry(0.5, 1),
  dome: new T.SphereGeometry(0.5, 20, 10, 0, 6.2832, 0, Math.PI / 2),
}
const tubes = new Map<string, T.BufferGeometry>()
const tube = (sides: number, top: number) => {
  const k = sides + '/' + top
  if (!tubes.has(k)) tubes.set(k, bevelTube(sides, top))
  return tubes.get(k)!
}
const v = new T.Vector3(),
  n = new T.Vector3(),
  c = new T.Color(),
  e = new T.Euler(),
  q = new T.Quaternion(),
  s = new T.Vector3(),
  p = new T.Vector3()
export type Ring = { at: V3; rx: number; rz: number; flat?: number }
export class Clay {
  private pos: number[] = []
  private nor: number[] = []
  private col: number[] = []
  private surf: number[] = []
  private index: number[] = []
  private bones: number[] = []
  private weights: number[] = []
  private frame = new T.Matrix4()
  skin?: Skin
  // Draw inside a moved and turned frame.
  at(x: number, y: number, z: number, rx: number, ry: number, rz: number, draw: () => void, scale = 1) {
    const old = this.frame
    this.frame = old
      .clone()
      .multiply(
        new T.Matrix4().compose(
          new T.Vector3(x, y, z),
          new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz)),
          new T.Vector3(scale, scale, scale),
        ),
      )
    draw()
    this.frame = old
    return this
  }
  mesh(g: T.BufferGeometry, color: number, x = 0, y = 0, z = 0, w = 1, h = 1, d = 1, o: Finish = {}) {
    const [rx, ry, rz] = o.rot ?? [0, 0, 0]
    const m = this.frame
      .clone()
      .multiply(new T.Matrix4().compose(p.set(x, y, z), q.setFromEuler(e.set(rx, ry, rz)), s.set(w, h, d)))
    const nm = new T.Matrix3().getNormalMatrix(m),
      from = this.pos.length / 3
    const P = g.getAttribute('position'),
      N = g.getAttribute('normal'),
      I = g.getAttribute('inset')
    const bevel = Math.min(o.bevel ?? 0.02, 0.3 * Math.min(Math.abs(w), Math.abs(h), Math.abs(d)))
    c.setHex(color)
    for (let i = 0; i < P.count; i++) {
      v.fromBufferAttribute(P, i)
      if (I) {
        v.x += (I.getX(i) * bevel) / Math.abs(w)
        v.y += (I.getY(i) * bevel) / Math.abs(h)
        v.z += (I.getZ(i) * bevel) / Math.abs(d)
      }
      v.applyMatrix4(m)
      n.fromBufferAttribute(N, i).applyMatrix3(nm).normalize()
      this.pos.push(v.x, v.y, v.z)
      this.nor.push(n.x, n.y, n.z)
      this.col.push(c.r, c.g, c.b)
      this.surf.push(o.rough ?? 0.62, o.metal ?? 0, o.glow ?? 0, o.pat ?? 0)
      if (this.skin) {
        const [a, b, share] = this.skin(v.x, v.y, v.z)
        this.bones.push(a, b, 0, 0)
        this.weights.push(1 - share, share, 0, 0)
      }
    }
    if (g.index) for (let i = 0; i < g.index.count; i++) this.index.push(from + g.index.getX(i))
    else for (let i = 0; i < P.count; i++) this.index.push(from + i)
    return this
  }
  box = (color: number, x: number, y: number, z: number, w: number, h: number, d: number, o?: Finish) =>
    this.mesh(base.box, color, x, y, z, w, h, d, o)
  ball = (color: number, x: number, y: number, z: number, w: number, h = w, d = w, o?: Finish) =>
    this.mesh(Math.max(w, h, d) < 0.13 ? base.bead : base.ball, color, x, y, z, w, h, d, o)
  nub = (color: number, x: number, y: number, z: number, w: number, h = w, d = w, o?: Finish) =>
    this.mesh(base.nub, color, x, y, z, w, h, d, o)
  dome = (color: number, x: number, y: number, z: number, w: number, h = w, d = w, o?: Finish) =>
    this.mesh(base.dome, color, x, y, z, w, h, d, o)
  tube = (color: number, x: number, y: number, z: number, w: number, h: number, d = w, o: Finish = {}) =>
    this.mesh(tube(o.sides ?? 18, o.top ?? 0.5), color, x, y, z, w, h, d, o)
  cone = (color: number, x: number, y: number, z: number, w: number, h: number, d = w, o: Finish = {}) =>
    this.mesh(tube(o.sides ?? 12, 0.03), color, x, y, z, w, h, d, o)
  ring(
    color: number,
    x: number,
    y: number,
    z: number,
    r: number,
    t: number,
    o: Finish = {},
    arc = Math.PI * 2,
  ) {
    const g = new T.TorusGeometry(r, t, 8, 28, arc)
    this.mesh(g, color, x, y, z, 1, 1, 1, o)
    g.dispose()
    return this
  }
  // Tapered limb between two points with round ends.
  limb(color: number, a: V3, b: V3, r0: number, r1 = r0, o: Finish = {}) {
    const A = new T.Vector3(...a),
      d = new T.Vector3(...b).sub(A),
      l = d.length()
    const g = new T.CylinderGeometry(r1, r0, l, o.sides ?? 10, 1, true)
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), d.normalize()))
    this.mesh(g, color, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, 1, 1, 1, o)
    g.dispose()
    this.mesh(base.nub, color, ...a, r0 * 2, r0 * 2, r0 * 2, o)
    return this.mesh(base.nub, color, ...b, r1 * 2, r1 * 2, r1 * 2, o)
  }
  // Bent tube through points.
  wire(color: number, points: V3[], r: number, o: Finish = {}, steps = points.length * 5) {
    const g = new T.TubeGeometry(new T.CatmullRomCurve3(points.map((k) => new T.Vector3(...k))), steps, r, 7)
    this.mesh(g, color, 0, 0, 0, 1, 1, 1, o)
    g.dispose()
    return this
  }
  // Smooth body between rings. `flat` above 2 squares the outline.
  loft(color: number, rings: Ring[], o: Finish & { cap?: boolean; seg?: number } = {}) {
    const seg = o.seg ?? (rings.every((r) => Math.max(r.rx, r.rz) < 0.1) ? 12 : 18),
      pos: number[] = [],
      index: number[] = [],
      up = new T.Vector3(),
      side = new T.Vector3(),
      front = new T.Vector3()
    rings.forEach((r, i) => {
      const a = rings[Math.max(0, i - 1)].at,
        b = rings[Math.min(rings.length - 1, i + 1)].at
      up.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize()
      front.set(0, 0, 1)
      if (Math.abs(up.z) > 0.9) front.set(0, -Math.sign(up.z), 0)
      side.crossVectors(up, front).normalize()
      front.crossVectors(side, up)
      for (let k = 0; k <= seg; k++) {
        const t = (k / seg) * Math.PI * 2,
          e = 2 / (r.flat ?? 2),
          cx = Math.sign(Math.cos(t)) * Math.abs(Math.cos(t)) ** e * r.rx,
          cz = Math.sign(Math.sin(t)) * Math.abs(Math.sin(t)) ** e * r.rz
        pos.push(
          r.at[0] + side.x * cx + front.x * cz,
          r.at[1] + side.y * cx + front.y * cz,
          r.at[2] + side.z * cx + front.z * cz,
        )
      }
    })
    const w = seg + 1
    for (let i = 0; i < rings.length - 1; i++)
      for (let k = 0; k < seg; k++) {
        const a = i * w + k
        index.push(a, a + 1, a + w, a + 1, a + w + 1, a + w)
      }
    const caps = (i: number, flip: boolean) => {
      const from = pos.length / 3
      for (let k = 0; k <= seg; k++) pos.push(...pos.slice((i * w + k) * 3, (i * w + k) * 3 + 3))
      const mid = pos.length / 3
      pos.push(...rings[i].at)
      for (let k = 0; k < seg; k++)
        index.push(mid, ...(flip ? [from + k + 1, from + k] : [from + k, from + k + 1]))
    }
    if (o.cap !== false) {
      caps(0, false)
      caps(rings.length - 1, true)
    }
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
    g.setIndex(index)
    // The winding above faces inward for this frame, so flip it before computing normals.
    const I = g.index!
    for (let i = 0; i < I.count; i += 3) {
      const a = I.getX(i)
      I.setX(i, I.getX(i + 1))
      I.setX(i + 1, a)
    }
    g.computeVertexNormals()
    // Weld the seam normals.
    const N = g.getAttribute('normal')
    for (let i = 0; i < rings.length; i++) {
      const a = i * w,
        b = a + seg
      n.set(N.getX(a) + N.getX(b), N.getY(a) + N.getY(b), N.getZ(a) + N.getZ(b)).normalize()
      N.setXYZ(a, n.x, n.y, n.z)
      N.setXYZ(b, n.x, n.y, n.z)
    }
    this.mesh(g, color, 0, 0, 0, 1, 1, 1, o)
    g.dispose()
    return this
  }
  build() {
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(this.pos, 3))
    g.setAttribute('normal', new T.Float32BufferAttribute(this.nor, 3))
    g.setAttribute('color', new T.Float32BufferAttribute(this.col, 3))
    g.setAttribute('surf', new T.Float32BufferAttribute(this.surf, 4))
    if (this.bones.length) {
      g.setAttribute('skinIndex', new T.Uint16BufferAttribute(this.bones, 4))
      g.setAttribute('skinWeight', new T.Float32BufferAttribute(this.weights, 4))
    }
    g.setIndex(this.index)
    return g
  }
}
export type ClayMaterial = T.MeshStandardMaterial & {
  userData: { tint: { value: T.Color }; glow: { value: number } }
}
// One program for the whole game. `glow` scales every light panel, so a power cut switches them off.
export function clayMaterial(o: { rim?: number; side?: T.Side; opacity?: number } = {}): ClayMaterial {
  const m = new T.MeshStandardMaterial({
    vertexColors: true,
    roughness: 1,
    metalness: 1,
    side: o.side ?? T.FrontSide,
    transparent: o.opacity !== undefined,
    opacity: o.opacity ?? 1,
  }) as ClayMaterial
  const tint = { value: new T.Color(0xffffff) },
    glow = { value: 1 },
    rim = { value: o.rim ?? 0 }
  m.userData.tint = tint
  m.userData.glow = glow
  m.customProgramCacheKey = () => 'hospital'
  m.onBeforeCompile = (x) => {
    Object.assign(x.uniforms, { tint, glowing: glow, rim })
    x.vertexShader = x.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nattribute vec4 surf; varying vec4 vSurf; varying vec3 vSpot;',
      )
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvSurf = surf; vSpot = (modelMatrix * vec4(transformed, 1.)).xyz;',
      )
    x.fragmentShader = x.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec4 vSurf; varying vec3 vSpot; uniform vec3 tint; uniform float glowing, rim;
        float hh(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
        float gRough;`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        diffuseColor.rgb *= tint; gRough = vSurf.x;
        if (vSurf.w > .5) {
          float soft = 1. / (1. + 60. * max(fwidth(vSpot.x), fwidth(vSpot.z)));
          if (vSurf.w < 1.5) {
            vec2 q = vSpot.xz / .6, f = abs(fract(q) - .5); float h = hh(floor(q));
            float line = smoothstep(.488, .496, max(f.x, f.y));
            diffuseColor.rgb *= 1. + (h - .5) * .05 - line * .16 * soft; gRough += (h - .5) * .1 + line * .3;
          } else if (vSurf.w < 2.5) {
            vec2 q = vec2(vSpot.x / 1.5, vSpot.z / .17); q.x += hh(vec2(floor(q.y), 1.)) * 3.; float h = hh(floor(q));
            vec2 f = abs(fract(q) - .5); float line = max(smoothstep(.46, .49, f.y), smoothstep(.494, .498, f.x));
            float grain = hh(floor(vec2(vSpot.x * 9., vSpot.z * 160.)));
            diffuseColor.rgb *= .92 + h * .16 + (grain - .5) * .05 * soft - line * .22 * soft; gRough += h * .12;
          } else {
            vec2 q = vSpot.xy * 14. + vSpot.z * 9.; float d = length(fract(q) - .5);
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.), (1. - smoothstep(.16, .22, d)) * .55 * soft);
          }
        }`,
      )
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(gRough, .04, 1.);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vSurf.y;')
      .replace(
        '#include <emissivemap_fragment>',
        `totalEmissiveRadiance = vColor.rgb * vSurf.z * glowing;
        float facing = 1. - abs(dot(normalize(vViewPosition), normal));
        totalEmissiveRadiance += diffuseColor.rgb * rim * facing * facing;`,
      )
  }
  return m
}
export function solid(
  parent: T.Object3D,
  clay: Clay | T.BufferGeometry,
  material: T.Material,
  shadow = true,
) {
  const m = new T.Mesh(clay instanceof Clay ? clay.build() : clay, material)
  m.castShadow = shadow
  m.receiveShadow = true
  parent.add(m)
  return m
}
export function free(root: T.Object3D) {
  root.traverse((o) => {
    if (o instanceof T.Mesh && !o.geometry.userData.shared) o.geometry.dispose()
    if (o instanceof T.SkinnedMesh) o.skeleton.dispose()
  })
  root.removeFromParent()
}
