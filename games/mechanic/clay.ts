// Many primitives merged into one mesh with color, roughness, metalness and glow per vertex. Every loose part of
// the car stays a single draw call.
import * as T from 'three'
import { bevelBox, bevelTube } from '../common/render'
import type { V3 } from './data'

export type Finish = {
  rough?: number
  metal?: number
  glow?: number
  bevel?: number
  rot?: V3
  top?: number
  sides?: number
}
const box = bevelBox(),
  ball = new T.IcosahedronGeometry(0.5, 3),
  tubes = new Map<string, T.BufferGeometry>()
const tubeOf = (sides: number, top: number) => {
  const k = sides + '/' + top
  if (!tubes.has(k)) tubes.set(k, bevelTube(sides, top))
  return tubes.get(k)!
}
const v = new T.Vector3(),
  n = new T.Vector3(),
  c = new T.Color(),
  yAxis = new T.Vector3(0, 1, 0)
export class Clay {
  private pos: number[] = []
  private nor: number[] = []
  private col: number[] = []
  private surf: number[] = []
  private index: number[] = []
  private frame = new T.Matrix4()
  at(p: V3, rot: V3, draw: () => void, scale: number | V3 = 1) {
    const old = this.frame,
      s = typeof scale === 'number' ? new T.Vector3(scale, scale, scale) : new T.Vector3(...scale)
    this.frame = old
      .clone()
      .multiply(
        new T.Matrix4().compose(new T.Vector3(...p), new T.Quaternion().setFromEuler(new T.Euler(...rot)), s),
      )
    draw()
    this.frame = old
    return this
  }
  mesh(g: T.BufferGeometry, color: number, x = 0, y = 0, z = 0, w = 1, h = 1, d = 1, o: Finish = {}) {
    const m = this.frame
      .clone()
      .multiply(
        new T.Matrix4().compose(
          new T.Vector3(x, y, z),
          new T.Quaternion().setFromEuler(new T.Euler(...(o.rot ?? [0, 0, 0]))),
          new T.Vector3(w, h, d),
        ),
      )
    const nm = new T.Matrix3().getNormalMatrix(m),
      from = this.pos.length / 3,
      P = g.getAttribute('position'),
      N = g.getAttribute('normal'),
      I = g.getAttribute('inset')
    const bevel = Math.min(o.bevel ?? 0.008, 0.3 * Math.min(Math.abs(w), Math.abs(h), Math.abs(d)))
    c.setHex(color)
    for (let i = 0; i < P.count; i++) {
      v.fromBufferAttribute(P, i)
      if (I)
        v.set(v.x + (I.getX(i) * bevel) / w, v.y + (I.getY(i) * bevel) / h, v.z + (I.getZ(i) * bevel) / d)
      v.applyMatrix4(m)
      n.fromBufferAttribute(N, i).applyMatrix3(nm).normalize()
      this.pos.push(v.x, v.y, v.z)
      this.nor.push(n.x, n.y, n.z)
      this.col.push(c.r, c.g, c.b)
      this.surf.push(o.rough ?? 0.6, o.metal ?? 0, o.glow ?? 0)
    }
    if (g.index) for (let i = 0; i < g.index.count; i++) this.index.push(from + g.index.getX(i))
    else for (let i = 0; i < P.count; i++) this.index.push(from + i)
    return this
  }
  box = (color: number, x: number, y: number, z: number, w: number, h: number, d: number, o?: Finish) =>
    this.mesh(box, color, x, y, z, w, h, d, o)
  ball = (color: number, x: number, y: number, z: number, w: number, h = w, d = w, o?: Finish) =>
    this.mesh(ball, color, x, y, z, w, h, d, o)
  tube = (color: number, x: number, y: number, z: number, w: number, h: number, o: Finish = {}) =>
    this.mesh(tubeOf(o.sides ?? 18, o.top ?? 0.5), color, x, y, z, w, h, w, o)
  // Cylinder along x or z.
  barX = (color: number, x: number, y: number, z: number, w: number, l: number, o: Finish = {}) =>
    this.tube(color, x, y, z, w, l, { ...o, rot: [0, 0, -Math.PI / 2] })
  barZ = (color: number, x: number, y: number, z: number, w: number, l: number, o: Finish = {}) =>
    this.tube(color, x, y, z, w, l, { ...o, rot: [Math.PI / 2, 0, 0] })
  own(g: T.BufferGeometry, color: number, x = 0, y = 0, z = 0, o: Finish = {}) {
    this.mesh(g, color, x, y, z, 1, 1, 1, o)
    g.dispose()
    return this
  }
  ring = (
    color: number,
    x: number,
    y: number,
    z: number,
    r: number,
    t: number,
    o: Finish & { arc?: number } = {},
  ) => this.own(new T.TorusGeometry(r, t, 8, o.sides ?? 32, o.arc), color, x, y, z, o)
  lathe = (color: number, x: number, y: number, z: number, points: [number, number][], o: Finish = {}) =>
    this.own(
      new T.LatheGeometry(
        points.map((p) => new T.Vector2(...p)),
        o.sides ?? 28,
      ),
      color,
      x,
      y,
      z,
      o,
    )
  pipe = (color: number, points: V3[], r: number, o: Finish = {}) =>
    this.own(
      new T.TubeGeometry(
        new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p))),
        points.length * 6,
        r,
        o.sides ?? 10,
      ),
      color,
      0,
      0,
      0,
      o,
    )
  // Tapered limb with round ends.
  limb(color: number, a: V3, b: V3, r0: number, r1 = r0, o: Finish = {}) {
    const A = new T.Vector3(...a),
      d = new T.Vector3(...b).sub(A),
      g = new T.CylinderGeometry(r1, r0, d.length(), o.sides ?? 14, 1, true)
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(yAxis, d.normalize()))
    this.own(g, color, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, o)
    this.ball(color, ...a, r0 * 2, r0 * 2, r0 * 2, o)
    return this.ball(color, ...b, r1 * 2, r1 * 2, r1 * 2, o)
  }
  bolt(p: V3, n: V3, size = 0.026) {
    const q = new T.Euler().setFromQuaternion(
      new T.Quaternion().setFromUnitVectors(yAxis, new T.Vector3(...n).normalize()),
    )
    return this.at(p, [q.x, q.y, q.z], () => {
      this.tube(0xaeb4ba, 0, 0, 0, size * 1.45, size * 0.24, { metal: 0.9, rough: 0.35, bevel: 0.001 })
      this.tube(0xc9ced3, 0, size * 0.42, 0, size, size * 0.7, {
        metal: 0.9,
        rough: 0.3,
        sides: 6,
        bevel: 0.002,
      })
    })
  }
  build() {
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(this.pos, 3))
    g.setAttribute('normal', new T.Float32BufferAttribute(this.nor, 3))
    g.setAttribute('color', new T.Float32BufferAttribute(this.col, 3))
    g.setAttribute('surf', new T.Float32BufferAttribute(this.surf, 3))
    g.setIndex(this.index)
    return g
  }
}
export const clay = (draw: (c: Clay) => void) => {
  const q = new Clay()
  draw(q)
  return q.build()
}
export type ClayMat = T.MeshStandardMaterial & {
  userData: { grime: { value: number }; glow: { value: T.Color } }
}
// `grime` darkens and roughens old parts, `glow` lights a part up for hints and x-ray.
export function clayMaterial(o: { grime?: number; ghost?: boolean } = {}): ClayMat {
  const m = new T.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1 }) as ClayMat
  const grime = { value: o.grime ?? 0 },
    glow = { value: new T.Color(0) }
  m.userData.grime = grime
  m.userData.glow = glow
  if (o.ghost) {
    m.transparent = true
    m.opacity = 0.4
    m.depthWrite = false
    m.defines = { GHOST: 1 }
    glow.value.setRGB(0.15, 0.75, 1)
  }
  m.customProgramCacheKey = () => 'mechanic-clay' + (o.ghost ? 'g' : '')
  m.onBeforeCompile = (x) => {
    Object.assign(x.uniforms, { grime, glow })
    x.vertexShader = x.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nattribute vec3 surf; varying vec3 vSurf; varying vec3 vSpot;',
      )
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSurf = surf; vSpot = position;')
    x.fragmentShader = x.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vSurf; varying vec3 vSpot; uniform float grime; uniform vec3 glow;
        float ch(vec3 p){ p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
        float cn(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f);
          return mix(mix(mix(ch(i), ch(i + vec3(1,0,0)), f.x), mix(ch(i + vec3(0,1,0)), ch(i + vec3(1,1,0)), f.x), f.y),
            mix(mix(ch(i + vec3(0,0,1)), ch(i + vec3(1,0,1)), f.x), mix(ch(i + vec3(0,1,1)), ch(i + vec3(1,1,1)), f.x), f.y), f.z); }
        float spots;`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        spots = cn(vSpot * 13.) * .55 + cn(vSpot * 41.) * .45;
        diffuseColor.rgb *= 1. + (spots - .5) * .22;
        float old = smoothstep(.62 - grime * .42, .8 - grime * .2, spots) * grime;
        diffuseColor.rgb = mix(diffuseColor.rgb * (1. - grime * .35), vec3(.19, .085, .035) * (.5 + spots), old * .8);
        #ifdef GHOST
          diffuseColor.rgb = glow * .4;
        #endif`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        'float roughnessFactor = clamp(vSurf.x + (spots - .5) * .25 + grime * .3, .06, 1.);',
      )
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vSurf.y * (1. - old * .8);')
      .replace(
        '#include <emissivemap_fragment>',
        `totalEmissiveRadiance = vColor.rgb * vSurf.z;
        float rimv = 1. - abs(dot(normalize(vViewPosition), normal));
        totalEmissiveRadiance += glow * (.12 + rimv * rimv);
        #ifdef GHOST
          totalEmissiveRadiance = glow * (.25 + rimv * 1.6);
        #endif`,
      )
  }
  return m
}
export function solid(parent: T.Object3D, g: T.BufferGeometry, material: T.Material, shadow = true) {
  const m = new T.Mesh(g, material)
  m.castShadow = shadow
  m.receiveShadow = true
  parent.add(m)
  return m
}
