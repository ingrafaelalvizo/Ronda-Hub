import * as T from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

export type Finish = { rough?: number; metal?: number; glow?: number; team?: boolean }
type Place = Finish & { rx?: number; ry?: number; rz?: number; b?: number; seg?: number }
export type P3 = [number, number, number]
const matrix = new T.Matrix4(),
  spin = new T.Quaternion(),
  turn = new T.Euler(),
  up = new T.Vector3(0, 1, 0)
// Builds one mesh from many painted parts, so a detailed model costs a single draw call.
export class Sculpt {
  private list: T.BufferGeometry[] = []
  constructor(private base: Finish = {}) {}
  private put(g: T.BufferGeometry, color: number, [x, y, z]: P3, q: T.Quaternion, o: Finish) {
    const f = { rough: 0.55, metal: 0.1, glow: 0, team: false, ...this.base, ...o }
    const part = g.index ? g.toNonIndexed() : g
    part.deleteAttribute('uv')
    part.applyMatrix4(matrix.compose(new T.Vector3(x, y, z), q, new T.Vector3(1, 1, 1)))
    const n = part.getAttribute('position').count,
      c = new T.Color(color),
      ink = new Float32Array(n * 3),
      gloss = new Float32Array(n * 4)
    for (let i = 0; i < n; i++) {
      ink.set([c.r, c.g, c.b], i * 3)
      gloss.set([f.rough, f.metal, f.glow, f.team ? 1 : 0], i * 4)
    }
    part.setAttribute('ink', new T.BufferAttribute(ink, 3))
    part.setAttribute('gloss', new T.BufferAttribute(gloss, 4))
    this.list.push(part)
    return this
  }
  private place(o: Place) {
    return spin.setFromEuler(turn.set(o.rx ?? 0, o.ry ?? 0, o.rz ?? 0)).clone()
  }
  box(c: number, x: number, y: number, z: number, w: number, h: number, d: number, o: Place = {}) {
    const b = Math.min(o.b ?? 0.008, w * 0.4, h * 0.4, d * 0.4),
      s = new T.Shape(),
      a = w / 2 - b,
      e = h / 2 - b
    s.moveTo(-a, -e)
    s.lineTo(a, -e)
    s.lineTo(a, e)
    s.lineTo(-a, e)
    const g = new T.ExtrudeGeometry(s, {
      depth: d - 2 * b,
      bevelEnabled: true,
      bevelSize: b,
      bevelThickness: b,
      bevelSegments: 1,
    })
    g.translate(0, 0, b - d / 2)
    return this.put(g, c, [x, y, z], this.place(o), o)
  }
  // Side profile given as z, y points and extruded across x.
  plate(c: number, points: number[][], width: number, o: Place = {}) {
    const s = new T.Shape(points.map(([z, y]) => new T.Vector2(z, y))),
      b = Math.min(o.b ?? 0.006, width * 0.4)
    const g = new T.ExtrudeGeometry(s, {
      depth: width - 2 * b,
      bevelEnabled: true,
      bevelSize: b * 0.8,
      bevelThickness: b,
      bevelSegments: 1,
    })
    g.translate(0, 0, b - width / 2).rotateY(-Math.PI / 2)
    return this.put(g, c, [0, 0, 0], this.place(o), o)
  }
  // Tapered rod between two points.
  limb(c: number, a: P3, b: P3, r1: number, r2 = r1, o: Place = {}) {
    const from = new T.Vector3(...a),
      d = new T.Vector3(...b).sub(from),
      g = new T.CylinderGeometry(r2, r1, d.length(), o.seg ?? 14)
    g.translate(0, d.length() / 2, 0)
    return this.put(g, c, a, new T.Quaternion().setFromUnitVectors(up, d.normalize()), o)
  }
  ball(c: number, x: number, y: number, z: number, rx: number, ry = rx, rz = rx, o: Place = {}) {
    const g = new T.SphereGeometry(1, o.seg ?? 16, 10)
    g.scale(rx, ry, rz)
    return this.put(g, c, [x, y, z], this.place(o), o)
  }
  ring(c: number, x: number, y: number, z: number, r: number, thick: number, o: Place = {}) {
    return this.put(new T.TorusGeometry(r, thick, 8, 28), c, [x, y, z], this.place(o), o)
  }
  build() {
    const g = mergeGeometries(this.list)
    this.list.forEach((p) => p.dispose())
    this.list = []
    return g
  }
}
// Reads the painted attributes. Instance color tints the parts flagged as team and the rim light.
export function paint(o: { rim?: number; team?: number } = {}) {
  const m = new T.MeshStandardMaterial(),
    team = new T.Color(o.team ?? 0xffffff)
  m.userData.team = team
  m.customProgramCacheKey = () => 'sculpt' + (o.rim ?? 0)
  // Raised in a blackout so visors and outlines carry the fight.
  const boost = (m.userData.boost = { value: 1 })
  m.onBeforeCompile = (s) => {
    s.uniforms.team = { value: team }
    s.uniforms.boost = boost
    s.vertexShader = s.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        attribute vec3 ink; attribute vec4 gloss; uniform vec3 team; varying vec3 vInk, vTeam, vGloss;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vTeam = team;
        #ifdef USE_INSTANCING_COLOR
          vTeam *= instanceColor.rgb;
        #endif
        vInk = mix(ink, vTeam, gloss.w); vGloss = gloss.xyz;`,
      )
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nuniform float boost; varying vec3 vInk, vTeam, vGloss;',
      )
      .replace('#include <color_fragment>', 'diffuseColor.rgb = vInk;')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vGloss.x;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vGloss.y;')
      .replace(
        '#include <emissivemap_fragment>',
        `totalEmissiveRadiance += vInk * vGloss.z * (.7 + .3 * boost);
        ${o.rim ? `totalEmissiveRadiance += vTeam * pow(1. - abs(dot(normalize(normal), normalize(vViewPosition))), 2.6) * boost * ${o.rim.toFixed(2)};` : ''}`,
      )
  }
  return m
}
export const ease = (p: number, a: number, b: number) => {
  const f = Math.min(1, Math.max(0, (p - a) / (b - a)))
  return f * f * (3 - 2 * f)
}
export class Spring {
  x = 0
  v = 0
  constructor(
    private k: number,
    private c: number,
  ) {}
  step(dt: number, to = 0) {
    for (let left = dt; left > 0; left -= 0.008) {
      const h = Math.min(left, 0.008)
      this.v += (this.k * (to - this.x) - this.c * this.v) * h
      this.x += this.v * h
    }
    return this.x
  }
}
