import * as T from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { Root, World } from '../common/stage'

// Merges coloured primitives into one geometry and one draw call.
type Spin = [number, number, number]
type Vec = [number, number, number]
const base = {
  box: () => new T.BoxGeometry(1, 1, 1, 1, 1, 1),
  ball: () => new T.SphereGeometry(0.5, 14, 10),
  pebble: () => new T.IcosahedronGeometry(0.5, 1),
  pole: () => new T.CylinderGeometry(0.5, 0.5, 1, 14),
  taper: () => new T.CylinderGeometry(0.28, 0.5, 1, 10),
  cone: () => new T.ConeGeometry(0.5, 1, 9),
  pill: () => new T.CapsuleGeometry(0.5, 1, 5, 12).scale(1, 0.5, 1),
  hoop: () => new T.TorusGeometry(0.42, 0.08, 8, 28),
  half: () => new T.SphereGeometry(0.5, 14, 7, 0, Math.PI * 2, 0, Math.PI / 2),
}
export type Kind = keyof typeof base
const stock = new Map<Kind, T.BufferGeometry>()
const bare = (g: T.BufferGeometry) => {
  const o = g.index ? g.toNonIndexed() : g
  for (const k of Object.keys(o.attributes))
    if (!['position', 'normal', 'sway'].includes(k)) o.deleteAttribute(k)
  return o
}
const tone = new T.Color(),
  euler = new T.Euler(),
  turn = new T.Quaternion()
export class Forge {
  list: T.BufferGeometry[] = []
  at = new T.Matrix4()
  // `sway` marks how strongly the top of the part bends in the current.
  add(kind: Kind, color: number, p: Vec, s: Vec, r: Spin = [0, 0, 0], sway = 0) {
    if (!stock.has(kind)) stock.set(kind, bare(base[kind]()))
    return this.shape(stock.get(kind)!.clone(), color, p, s, r, sway)
  }
  shape(
    geometry: T.BufferGeometry,
    color: number,
    p: Vec = [0, 0, 0],
    s: Vec = [1, 1, 1],
    r: Spin = [0, 0, 0],
    sway = 0,
  ) {
    const paint = geometry.getAttribute('color') as T.BufferAttribute | undefined
    const g = paint ? geometry : bare(geometry)
    g.applyMatrix4(
      new T.Matrix4().compose(new T.Vector3(...p), turn.setFromEuler(euler.set(...r)), new T.Vector3(...s)),
    )
    g.applyMatrix4(this.at)
    const n = g.getAttribute('position').count
    if (!paint) {
      tone.setHex(color)
      const c = new Float32Array(n * 3)
      for (let i = 0; i < n; i++) c.set([tone.r, tone.g, tone.b], i * 3)
      g.setAttribute('color', new T.BufferAttribute(c, 3))
    }
    if (!g.getAttribute('sway'))
      g.setAttribute('sway', new T.BufferAttribute(new Float32Array(n).fill(sway), 1))
    this.list.push(g)
    return this
  }
  // Following parts are placed relative to this point.
  origin(x = 0, y = 0, z = 0, yaw = 0, scale = 1) {
    this.at.compose(
      new T.Vector3(x, y, z),
      turn.setFromEuler(euler.set(0, yaw, 0)),
      new T.Vector3(scale, scale, scale),
    )
    return this
  }
  build() {
    const g = mergeGeometries(this.list, false)!
    this.list.forEach((q) => q.dispose())
    this.list = []
    return g
  }
}

export const tideClock = { value: 0 }
export const storm = { value: 0 }
// Everything in this game shares one material: water absorption by depth, caustics, kelp sway and body waves.
export function seaMaterial(
  o: { sway?: boolean; bend?: { value: T.Vector4 }; tune?: [number, number]; rough?: number } = {},
) {
  const m = new T.MeshStandardMaterial({ vertexColors: true, roughness: o.rough ?? 0.78 })
  if (o.sway) m.side = T.DoubleSide
  m.customProgramCacheKey = () => 'lagoon' + (o.sway ? 's' : '') + (o.bend ? 'b' + o.tune!.join() : '')
  m.onBeforeCompile = (s) => {
    s.uniforms.tide = tideClock
    s.uniforms.storm = storm
    if (o.bend) s.uniforms.bend = o.bend
    s.vertexShader = s.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vSea; uniform float tide; attribute float sway;
        ${o.bend ? 'uniform vec4 bend;' : ''}`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        ${
          o.sway
            ? `{ vec3 r = (modelMatrix * vec4(position, 1.)).xyz;
        transformed.x += sway * (sin(tide * 1.3 + r.x * .4 + r.y * .9) * .32 + sin(tide * 2.1 + r.z * .7) * .12);
        transformed.z += sway * cos(tide * 1.1 + r.z * .5 + r.y * .8) * .26; }`
            : ''
        }
        ${
          o.bend
            ? `{ float back = clamp((${o.tune![0].toFixed(2)} - position.z) * ${o.tune![1].toFixed(3)}, 0., 1.4);
        float wag = sin(bend.x - back * 3.1) * bend.y * back * back + bend.z * back * back;
        transformed.x += wag; }`
            : ''
        }`,
      )
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
        { vec4 q = vec4(transformed, 1.);
        #ifdef USE_INSTANCING
        q = instanceMatrix * q;
        #endif
        vSea = (modelMatrix * q).xyz; }`,
      )
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vSea; uniform float tide, storm; ${o.bend ? 'uniform vec4 bend;' : ''}
        float web(vec2 p){
          p += .35 * vec2(sin(p.y * 1.3 + tide * .7), cos(p.x * 1.1 - tide * .6));
          float a = abs(sin(p.x * 1.15 + tide * .5) + sin(p.y * 1.31 - tide * .44) + sin((p.x + p.y) * .83 + tide * .37));
          return pow(1. - clamp(a * .62, 0., 1.), 3.);
        }`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        float deepness = max(0., -vSea.y);
        vec3 gulf = mix(vec3(.012,.24,.36), vec3(.012,.07,.13), storm);
        diffuseColor.rgb = mix(diffuseColor.rgb, gulf, (1. - exp(-deepness * .27)) * .9);`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        if (deepness > .05) {
          float shine = web(vSea.xz * .95) + .6 * web(vSea.zx * 1.7 + 3.);
          totalEmissiveRadiance += diffuseColor.rgb * shine * vec3(.95,1.15,1.05) * .95 * (1. - storm * .85) * smoothstep(.05,.7,deepness) * exp(-deepness * .13);
        }
        ${o.bend ? 'totalEmissiveRadiance += vec3(1.,.95,.8) * bend.w;' : ''}`,
      )
  }
  return m
}
export type Skin = { solid: T.Material; leafy: T.Material }
const skins = new WeakMap<World, Skin>()
export function skin(w: World) {
  let s = skins.get(w)
  if (!s) skins.set(w, (s = { solid: seaMaterial(), leafy: seaMaterial({ sway: true }) }))
  return s
}
export const cast = (w: World, parent: Root, f: Forge, material: T.Material = skin(w).solid) =>
  w.mesh(parent, f.build(), material)

// Smooth animal body from cross sections: [z, half width, top, bottom, centre height].
export function loft(rings: number[][], color: (u: number, z: number) => number, sides = 18) {
  const pos: number[] = [],
    tint: number[] = [],
    index: number[] = []
  for (const [z, w, up, down, y] of rings)
    for (let i = 0; i <= sides; i++) {
      const a = (i / sides) * Math.PI * 2,
        s = Math.cos(a)
      pos.push(Math.sin(a) * w, y + s * (s > 0 ? up : down), z)
      tone.setHex(color(s, z))
      tint.push(tone.r, tone.g, tone.b)
    }
  const row = sides + 1
  for (let j = 0; j < rings.length - 1; j++)
    for (let i = 0; i < sides; i++) {
      const a = j * row + i
      index.push(a, a + 1, a + row, a + 1, a + row + 1, a + row)
    }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  g.setAttribute('color', new T.Float32BufferAttribute(tint, 3))
  g.setIndex(index)
  g.computeVertexNormals()
  const n = g.getAttribute('normal')
  // Weld the shading along the seam.
  for (let j = 0; j < rings.length; j++) {
    const a = j * row,
      b = a + sides
    const v = new T.Vector3(n.getX(a) + n.getX(b), n.getY(a) + n.getY(b), n.getZ(a) + n.getZ(b)).normalize()
    n.setXYZ(a, v.x, v.y, v.z)
    n.setXYZ(b, v.x, v.y, v.z)
  }
  return g.toNonIndexed()
}
// Flat fin from an outline of [z, y] points, with a soft edge.
export function fin(points: [number, number][], thick = 0.12) {
  const s = new T.Shape()
  s.moveTo(points[0][0], points[0][1])
  s.splineThru(points.slice(1).map(([x, y]) => new T.Vector2(x, y)))
  const g = new T.ExtrudeGeometry(s, {
    depth: thick * 0.4,
    bevelSize: thick * 0.3,
    bevelThickness: thick * 0.4,
    bevelSegments: 2,
    curveSegments: 14,
  })
  g.translate(0, 0, -thick * 0.2)
  g.rotateY(-Math.PI / 2)
  return g
}
// Tapered leaf that rises along y, curls by `droop` and bends more toward the tip.
export function blade(high: number, wide: number, droop = 0, sway = 1, steps = 6) {
  const pos: number[] = [],
    move: number[] = [],
    index: number[] = []
  for (let i = 0; i <= steps; i++) {
    const f = i / steps,
      w = wide * Math.sin(Math.PI * (0.14 + f * 0.86)) ** 0.7 * 0.5 + 0.004,
      y = droop ? (high * Math.sin(f * droop)) / droop : high * f,
      z = droop ? (high * (1 - Math.cos(f * droop))) / droop : 0
    pos.push(-w, y, z, 0, y + wide * 0.12, z, w, y, z)
    move.push(f * f * sway, f * f * sway, f * f * sway)
  }
  for (let i = 0; i < steps; i++)
    for (const k of [0, 1]) {
      const a = i * 3 + k
      index.push(a, a + 1, a + 3, a + 1, a + 4, a + 3)
    }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  g.setAttribute('sway', new T.Float32BufferAttribute(move, 1))
  g.setIndex(index)
  g.computeVertexNormals()
  return g
}
