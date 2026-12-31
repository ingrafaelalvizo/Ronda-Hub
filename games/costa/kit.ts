// Merged props, facades, water and the day cycle shared by the city and the coast.
import * as T from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import type { Root, World } from '../common/stage'
import { clamp } from '../common/net'
import { windClock } from '../common/render'
type Turn = { rx?: number; ry?: number; rz?: number; round?: number }
const dummy = new T.Object3D()
// Collects small shapes and merges them into one mesh with a color per vertex.
export class Kit {
  list: T.BufferGeometry[] = []
  // Every later shape is placed inside this frame.
  frame = new T.Matrix4()
  add(source: T.BufferGeometry, color: number, matrix?: T.Matrix4) {
    const g = source.index ? source.toNonIndexed() : source.clone()
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k)
    if (matrix) g.applyMatrix4(matrix)
    g.applyMatrix4(this.frame)
    const c = new T.Color(color),
      n = g.getAttribute('position').count,
      v = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) c.toArray(v, i * 3)
    g.setAttribute('color', new T.BufferAttribute(v, 3))
    this.list.push(g)
    source.dispose()
    return this
  }
  private at(x: number, y: number, z: number, o: Turn) {
    dummy.position.set(x, y, z)
    dummy.rotation.set(o.rx ?? 0, o.ry ?? 0, o.rz ?? 0, 'YXZ')
    dummy.scale.set(1, 1, 1)
    dummy.updateMatrix()
    return dummy.matrix.clone()
  }
  box(c: number, x: number, y: number, z: number, w: number, h: number, d: number, o: Turn = {}) {
    const g = o.round
      ? new RoundedBoxGeometry(w, h, d, 1, Math.min(o.round, w / 2.01, h / 2.01, d / 2.01))
      : new T.BoxGeometry(w, h, d)
    return this.add(g, c, this.at(x, y, z, o))
  }
  tube(
    c: number,
    x: number,
    y: number,
    z: number,
    r: number,
    h: number,
    o: Turn & { top?: number; sides?: number } = {},
  ) {
    return this.add(new T.CylinderGeometry(o.top ?? r, r, h, o.sides ?? 10), c, this.at(x, y, z, o))
  }
  ball(c: number, x: number, y: number, z: number, w: number, h: number, d: number, detail = 1) {
    return this.add(new T.IcosahedronGeometry(0.5, detail).scale(w, h, d), c, this.at(x, y, z, {}))
  }
  beam(c: number, a: number[], b: number[], w: number, h = w) {
    const from = new T.Vector3(...a),
      to = new T.Vector3(...b)
    dummy.position.copy(from).add(to).multiplyScalar(0.5)
    dummy.rotation.set(0, 0, 0)
    dummy.lookAt(to)
    dummy.updateMatrix()
    return this.add(new T.BoxGeometry(w, h, from.distanceTo(to)), c, dummy.matrix.clone())
  }
  geometry() {
    const g = mergeGeometries(this.list)
    this.list.forEach((v) => v.dispose())
    this.list = []
    return g
  }
  // Splits the result into square cells so distant parts can be culled.
  build(parent: Root, material: T.Material, cell = 0, layer = false) {
    const cells = new Map<string, T.BufferGeometry[]>()
    for (const g of this.list) {
      g.computeBoundingBox()
      const c = g.boundingBox!.getCenter(new T.Vector3()),
        k = cell ? Math.floor(c.x / cell) + ',' + Math.floor(c.z / cell) : ''
      cells.set(k, [...(cells.get(k) ?? []), g])
    }
    const out: T.Mesh[] = []
    for (const list of cells.values()) {
      const m = new T.Mesh(mergeGeometries(list), material)
      m.castShadow = !(material instanceof T.MeshBasicMaterial)
      m.receiveShadow = true
      if (layer) m.layers.enable(1)
      parent.add(m)
      out.push(m)
    }
    this.list.forEach((v) => v.dispose())
    this.list = []
    return out
  }
}
export const solid = (rough = 0.7, metal = 0) =>
  new T.MeshStandardMaterial({ vertexColors: true, roughness: rough, metalness: metal })
// Unlit and bright enough to bloom. `night` raises the strength after sunset.
export const night = { value: 0 }
export function neon(day = 0.7, dark = 2.6, map?: T.Texture) {
  const m = new T.MeshBasicMaterial({
    vertexColors: true,
    map: map ?? null,
    transparent: !!map,
    depthWrite: !map,
  })
  if (map) m.alphaTest = 0.04
  m.onBeforeCompile = (s) => {
    s.uniforms.night = night
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float night;')
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>\ndiffuseColor.rgb *= mix(${day.toFixed(2)}, ${dark.toFixed(2)}, night);`,
      )
  }
  m.customProgramCacheKey = () => 'neon' + day + dark + !!map
  return m
}
export function canvas(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) {
  const el = document.createElement('canvas')
  el.width = w
  el.height = h
  draw(el.getContext('2d')!)
  const t = new T.CanvasTexture(el)
  t.colorSpace = T.SRGBColorSpace
  t.anisotropy = 8
  return t
}
export const pool = () =>
  canvas(128, 128, (g) => {
    const f = g.createRadialGradient(64, 64, 0, 64, 64, 64)
    f.addColorStop(0, '#ffff')
    f.addColorStop(0.35, '#fff8')
    f.addColorStop(1, '#fff0')
    g.fillStyle = f
    g.fillRect(0, 0, 128, 128)
  })
// Flat glow painted on the ground.
export function glowMaterial(map: T.Texture, strength = 1) {
  const m = new T.MeshBasicMaterial({
    map,
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -3,
  })
  m.onBeforeCompile = (s) => {
    s.uniforms.night = night
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float night;')
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>\ndiffuseColor.a *= night * ${strength.toFixed(2)};`,
      )
  }
  m.customProgramCacheKey = () => 'pool' + strength
  return m
}
// Textured rectangles for signs, decals and light pools.
export class Quads {
  pos: number[] = []
  uv: number[] = []
  col: number[] = []
  // Corner order: origin, +u, +u+v, +v.
  push(o: number[], u: number[], v: number[], tile = [0, 0, 1, 1], color = 0xffffff) {
    const p = (a: number, b: number) => [0, 1, 2].map((i) => o[i] + u[i] * a + v[i] * b),
      c = new T.Color(color)
    for (const [a, b] of [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 0],
      [1, 1],
      [0, 1],
    ]) {
      this.pos.push(...p(a, b))
      this.uv.push(tile[0] + (tile[2] - tile[0]) * a, tile[1] + (tile[3] - tile[1]) * b)
      this.col.push(c.r, c.g, c.b)
    }
  }
  ground(x: number, y: number, z: number, w: number, d: number, color: number, yaw = 0, tile?: number[]) {
    const c = Math.cos(yaw),
      s = Math.sin(yaw)
    const u = [c * w, 0, -s * w],
      v = [-s * d, 0, -c * d]
    this.push([x - u[0] / 2 - v[0] / 2, y, z - u[2] / 2 - v[2] / 2], u, v, tile, color)
  }
  build(parent: Root, material: T.Material, layer = false) {
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(this.pos, 3))
    g.setAttribute('uv', new T.Float32BufferAttribute(this.uv, 2))
    g.setAttribute('color', new T.Float32BufferAttribute(this.col, 3))
    g.computeVertexNormals()
    const m = new T.Mesh(g, material)
    if (layer) m.layers.enable(1)
    parent.add(m)
    return m
  }
}
export function instances(
  parent: Root,
  g: T.BufferGeometry,
  m: T.Material,
  list: T.Matrix4[],
  colors?: number[],
) {
  const o = new T.InstancedMesh(g, m, list.length)
  list.forEach((v, i) => o.setMatrixAt(i, v))
  const c = new T.Color()
  colors?.forEach((v, i) => o.setColorAt(i, c.setHex(v)))
  o.castShadow = o.receiveShadow = true
  o.computeBoundingSphere()
  parent.add(o)
  return o
}
// Large static sets split into square cells, so trees behind the camera cost nothing.
export function scatter(
  parent: Root,
  g: T.BufferGeometry,
  m: T.Material,
  list: T.Matrix4[],
  o: { colors?: number[]; layer?: boolean; cast?: boolean; cell?: number } = {},
) {
  const cells = new Map<string, number[]>(),
    size = o.cell ?? 170
  list.forEach((v, i) => {
    const k = Math.floor(v.elements[12] / size) + ',' + Math.floor(v.elements[14] / size)
    cells.set(k, [...(cells.get(k) ?? []), i])
  })
  for (const own of cells.values()) {
    const v = instances(
      parent,
      g,
      m,
      own.map((i) => list[i]),
      o.colors && own.map((i) => o.colors![i]),
    )
    v.castShadow = o.cast ?? true
    if (o.layer) v.layers.enable(1)
  }
}
export function matrix(x: number, y: number, z: number, yaw = 0, s = 1, tall = s) {
  dummy.position.set(x, y, z)
  dummy.rotation.set(0, yaw, 0)
  dummy.scale.set(s, tall, s)
  dummy.updateMatrix()
  return dummy.matrix.clone()
}
const noise = `float hash2(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash2(i), hash2(i + vec2(1,0)), f.x), mix(hash2(i + vec2(0,1)), hash2(i + vec2(1)), f.x), f.y); }`
export const noiseCode = noise
// Leaves and grass bend with the shared wind clock.
export function leafy(sway = 0.12) {
  const m = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, flatShading: true })
  m.onBeforeCompile = (s) => {
    s.uniforms.wind = windClock
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float wind;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        #ifdef USE_INSTANCING
          vec3 root = instanceMatrix[3].xyz;
        #else
          vec3 root = vec3(0.);
        #endif
        float lift = max(0., position.y - 1.5) * ${sway.toFixed(3)};
        transformed.x += sin(wind * 1.6 + root.x * .3 + position.y) * lift * .25;
        transformed.z += sin(wind * 2.1 + root.z * .3 + position.x) * lift * .18;`,
      )
  }
  m.customProgramCacheKey = () => 'leafy' + sway
  return m
}
export function water(deep: number, shallow: number) {
  const m = new T.MeshStandardMaterial({ color: deep, roughness: 0.16, metalness: 0.1 })
  m.onBeforeCompile = (s) => {
    s.uniforms.wind = windClock
    s.uniforms.shallow = { value: new T.Color(shallow) }
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vSea;')
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvSea = (modelMatrix * vec4(position, 1.)).xyz;',
      )
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>\nvarying vec3 vSea; uniform float wind; uniform vec3 shallow;\n${noise}
        float swell(vec2 p){ return noise2(p * .09 + wind * .22) * 1.6 + noise2(p * .31 - wind * .4) * .7 + noise2(p * 1.1 + wind * vec2(.7, -.5)) * .22; }`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        float seaFar = length(vSea - cameraPosition), seaFade = 1. / (1. + seaFar * .012);
        float wave = swell(vSea.xz);
        diffuseColor.rgb = mix(diffuseColor.rgb, shallow, smoothstep(.9, 2.1, wave) * .55);
        diffuseColor.rgb += smoothstep(1.86, 2.1, wave) * seaFade * .5;`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        vec2 seaE = vec2(.35 + seaFar * .004, 0.);
        vec3 seaN = normalize(vec3(wave - swell(vSea.xz + seaE.xy), seaE.x * (1.4 + seaFar * .01), wave - swell(vSea.xz + seaE.yx)));
        normal = normalize((viewMatrix * vec4(seaN, 0.)).xyz);`,
      )
  }
  m.customProgramCacheKey = () => 'sea'
  return m
}
// Windows, shop fronts and roofs drawn from metres along each wall. One material covers every building.
export function facade() {
  const m = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 })
  m.onBeforeCompile = (s) => {
    s.uniforms.night = night
    s.vertexShader = s.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nattribute vec4 wall; varying vec4 vWall; varying vec3 vSpot;',
      )
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWall = wall; vSpot = position;')
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>\nvarying vec4 vWall; varying vec3 vSpot; uniform float night;\n${noise}
        vec3 lamp = vec3(0.); float glassy = 0.;`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        {
          float kind = floor(vWall.w), seed = fract(vWall.w) * 57.; vec2 p = vWall.xy;
          float far = clamp(1. - max(fwidth(p.x), fwidth(p.y)) * .55, 0., 1.);
          diffuseColor.rgb *= .86 + .22 * noise2(p * .4 + seed);
          if (kind > 0.5) {
            vec2 size = kind < 1.5 ? vec2(2.6, 3.3) : kind < 2.5 ? vec2(5.2, 3.4) : kind < 3.5 ? vec2(1.7, 3.6) : vec2(4., 4.4);
            vec2 g = p / size, id = floor(g), f = fract(g);
            vec2 lo = kind < 1.5 ? vec2(.2, .26) : kind < 2.5 ? vec2(.03, .34) : kind < 3.5 ? vec2(.05, .06) : vec2(.05, .1);
            vec2 hi = kind < 1.5 ? vec2(.8, .86) : kind < 2.5 ? vec2(.97, .9) : kind < 3.5 ? vec2(.95, .94) : vec2(.95, .78);
            vec2 e = fwidth(g) * .75 + .004;
            vec2 a = smoothstep(lo - e, lo + e, f) * (1. - smoothstep(hi - e, hi + e, f));
            float pane = a.x * a.y, h = hash2(id + seed), shop = step(3.5, kind);
            if (vWall.z > .5) pane *= step(id.y, vWall.z - 1.5);
            float on = shop > .5 ? step(.14, h) : step(h, mix(.1, .46, night));
            vec3 tone = h * 7. - floor(h * 7.) < .72 ? vec3(1., .72, .4) : vec3(.62, .82, 1.);
            if (shop > .5) tone = h < .7 ? vec3(1., .8, .55) : h < .86 ? vec3(.72, .92, 1.) : vec3(1., .62, .72);
            float room = .55 + .45 * noise2(vec2(p.x * 2.2, p.y * 1.4) + id * 7.);
            vec3 inside = vec3(room);
            if (shop > .5) {
              // Shelves with goods under a bright ceiling strip
              vec2 q = vec2(p.x * 2.7, f.y * 5.2); float item = hash2(floor(q) + id * 3.);
              vec3 goods = .3 + .6 * (.5 + .5 * cos(6.28 * (item * 1.7 + vec3(0., .3, .6))));
              float full = step(.3, item) * step(fract(q.x), .82) * step(.14, fract(q.y)) * step(fract(q.y), .45 + item * .45) * step(f.y, .62);
              inside = mix(vec3(.34 + .4 * f.y), goods * .5, full * far * .7) * (.7 + .3 * room);
              inside += smoothstep(.68, .74, f.y) * .7;
              pane *= 1. - .9 * smoothstep(.44, .5, abs(fract(f.x * 2.) - .5)) * step(.3, seed / 57.);
            }
            float mull = kind > 1.5 && kind < 2.5 ? smoothstep(.0, .02, abs(fract(f.x * 3.) - .5) - .46) : 0.;
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.035, .055, .085), pane * (1. - mull));
            glassy = pane * (1. - mull);
            lamp = tone * inside * on * glassy * mix(shop > .5 ? .62 : .35, shop > .5 ? 1.25 : 1.2, night) * mix(.75, 1., far);
            if (kind < 1.5) diffuseColor.rgb *= 1. - .3 * smoothstep(.9, .92, f.y) * (1. - pane);
          }
        }`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, .12, glassy);',
      )
      .replace(
        '#include <emissivemap_fragment>',
        '#include <emissivemap_fragment>\ntotalEmissiveRadiance += lamp;',
      )
  }
  m.customProgramCacheKey = () => 'facade'
  return m
}
// Box building with wall data for `facade`. Kinds: 0 plain, 1 punched, 2 ribbon, 3 curtain, 4 shop.
export class Blocks {
  cells = new Map<string, { pos: number[]; nor: number[]; col: number[]; wall: number[] }>()
  constructor(private size = 84) {}
  box(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    color: number,
    kind: number,
    seed: number,
    yaw = 0,
  ) {
    const key = Math.floor(x / this.size) + ',' + Math.floor(z / this.size)
    let o = this.cells.get(key)
    if (!o) this.cells.set(key, (o = { pos: [], nor: [], col: [], wall: [] }))
    const c = new T.Color(color),
      cs = Math.cos(yaw),
      sn = Math.sin(yaw),
      floors = Math.floor(h / (kind === 1 ? 3.3 : kind === 2 ? 3.4 : 3.6))
    const face = (nx: number, nz: number, wide: number, deep: number) => {
      const ux = -nz,
        uz = nx
      // Centre the window grid on each wall.
      const cell = kind === 1 ? 2.6 : kind === 2 ? 5.2 : kind === 3 ? 1.7 : 4,
        shift = -wide / 2 + (Math.floor(wide / cell) * cell) / 2
      for (const [a, b] of [
        [-1, 0],
        [1, 0],
        [1, 1],
        [-1, 0],
        [1, 1],
        [-1, 1],
      ]) {
        const lx = nx * deep * 0.5 - (ux * a * wide) / 2,
          lz = nz * deep * 0.5 - (uz * a * wide) / 2
        o!.pos.push(x + lx * cs + lz * sn, y + b * h, z + lz * cs - lx * sn)
        o!.nor.push(nx * cs + nz * sn, 0, nz * cs - nx * sn)
        o!.col.push(c.r, c.g, c.b)
        o!.wall.push(
          (a * wide) / 2 - shift + 1000 * cell,
          b * h,
          kind && kind < 4 ? floors : 0,
          kind + (seed % 1) * 0.98,
        )
      }
    }
    face(0, 1, w, d)
    face(0, -1, w, d)
    face(1, 0, d, w)
    face(-1, 0, d, w)
    for (const [a, b] of [
      [-1, -1],
      [1, 1],
      [1, -1],
      [-1, -1],
      [-1, 1],
      [1, 1],
    ]) {
      const lx = (a * w) / 2,
        lz = (b * d) / 2
      o.pos.push(x + lx * cs + lz * sn, y + h, z + lz * cs - lx * sn)
      o.nor.push(0, 1, 0)
      o.col.push(c.r * 0.55, c.g * 0.55, c.b * 0.6)
      o.wall.push(lx, lz, 0, seed % 1)
    }
  }
  build(parent: Root, material: T.Material) {
    for (const o of this.cells.values()) {
      const g = new T.BufferGeometry()
      g.setAttribute('position', new T.Float32BufferAttribute(o.pos, 3))
      g.setAttribute('normal', new T.Float32BufferAttribute(o.nor, 3))
      g.setAttribute('color', new T.Float32BufferAttribute(o.col, 3))
      g.setAttribute('wall', new T.Float32BufferAttribute(o.wall, 4))
      const m = new T.Mesh(g, material)
      m.castShadow = m.receiveShadow = true
      m.layers.enable(1)
      parent.add(m)
    }
  }
}
// Static props never move, so their matrices are fixed once.
export function freeze(root: Root) {
  root.traverse((o) => {
    o.updateMatrix()
    o.matrixAutoUpdate = false
  })
}
const stops = [
  {
    k: 0,
    top: 0x4f86d8,
    horizon: 0xffb983,
    fog: 0xf6c3a0,
    sun: 0xffc489,
    power: 4.4,
    hemi: 1.75,
    sky: 0xb9cdf5,
    soil: 0x8a6a5c,
    high: 0.24,
    stars: 0,
    expose: 1.12,
  },
  {
    k: 0.42,
    top: 0x35509c,
    horizon: 0xff9560,
    fog: 0xe08e76,
    sun: 0xff9a55,
    power: 3.4,
    hemi: 1.45,
    sky: 0xa2a8e6,
    soil: 0x7a5250,
    high: 0.13,
    stars: 0,
    expose: 1.14,
  },
  {
    k: 0.6,
    top: 0x232a68,
    horizon: 0xe8627a,
    fog: 0x8a5a80,
    sun: 0xff7a66,
    power: 1.2,
    hemi: 1.05,
    sky: 0x7c80cf,
    soil: 0x4a3a58,
    high: 0.07,
    stars: 0.35,
    expose: 1.18,
  },
  {
    k: 0.76,
    top: 0x0f1640,
    horizon: 0x4a4384,
    fog: 0x32305f,
    sun: 0x8fa6ff,
    power: 0.7,
    hemi: 0.8,
    sky: 0x5d6cc0,
    soil: 0x2c2b4c,
    high: 0.5,
    stars: 0.8,
    expose: 1.22,
  },
  {
    k: 1,
    top: 0x060b20,
    horizon: 0x24305e,
    fog: 0x18213f,
    sun: 0x9fb4ff,
    power: 0.75,
    hemi: 0.72,
    sky: 0x5266bd,
    soil: 0x24264a,
    high: 0.62,
    stars: 1,
    expose: 1.25,
  },
]
// Golden hour at 0, neon night at 1. Ambient light is baked for every step up front, so a race never pays for it.
const steps = 12
export function cycle(w: World, far: number, near: number, heading: [number, number]) {
  let baked = -1,
    now = 0
  const c = new T.Color(),
    q = new T.Color()
  const mix = (a: number, b: number, f: number) => c.setHex(a).lerp(q.setHex(b), f).getHex()
  const read = (v: number) => {
    let i = 0
    while (i < stops.length - 2 && stops[i + 1].k < v) i++
    const a = stops[i],
      b = stops[i + 1],
      f = clamp((v - a.k) / (b.k - a.k), 0, 1)
    return {
      hue: (k: 'top' | 'horizon' | 'fog' | 'sun' | 'sky' | 'soil') => mix(a[k], b[k], f),
      n: (k: 'power' | 'hemi' | 'high' | 'stars' | 'expose') => a[k] + (b[k] - a[k]) * f,
      // The moon takes over on the other side once the sun is gone.
      moon: v > 0.68,
    }
  }
  const towards = (v: number) => {
    const { n, moon } = read(v),
      side = moon ? -1 : 1
    return new T.Vector3(heading[0] * side, n('high'), heading[1] * side).normalize()
  }
  const paint = (v: number) => {
    const { hue, n, moon } = read(v)
    w.skybox.set(hue('fog'), {
      top: hue('top'),
      horizon: hue('horizon'),
      ground: hue('fog'),
      sun: moon ? 0xcfdcff : hue('sun'),
      size: moon ? 0.022 : 0.045,
      clouds: 0.52,
      stars: n('stars'),
      glow: moon ? 0.4 : 1.2,
    })
    w.scene.fog!.color.setHex(hue('fog'))
  }
  w.sky(stops[0].fog, far, near, { clouds: 0.52, horizon: stops[0].fog })
  const maker = new T.PMREMGenerator(w.renderer),
    dome = new T.Scene(),
    { top, horizon, sunColor } = w.skybox.uniforms,
    sunDir = { value: new T.Vector3() }
  // Same gradient as the sky plus a skyline and cloud bands, which give paint and glass something to mirror.
  const air = new T.Mesh(
    new T.SphereGeometry(10, 32, 24),
    new T.ShaderMaterial({
      side: T.BackSide,
      uniforms: { top, horizon, sunColor, sunDir },
      vertexShader:
        'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `varying vec3 d; uniform vec3 top, horizon, sunColor, sunDir;
        void main(){ vec3 v = normalize(d); float a = atan(v.z, v.x);
          vec3 c = mix(horizon, top, pow(max(v.y, 0.), .55));
          float cloud = smoothstep(.3, .36, v.y) * smoothstep(.5, .42, v.y) * (.6 + .4 * sin(a * 3.)) + smoothstep(.7, .74, v.y) * .5;
          c += (horizon * .7 + .08) * cloud;
          c = mix(c, horizon * .22, smoothstep(.07 + .04 * sin(a * 7.) * sin(a * 3.), .0, v.y));
          c += sunColor * pow(max(0., dot(v, sunDir)), 24.) * 2.2; gl_FragColor = vec4(c, 1.); }`,
    }),
  )
  dome.add(air)
  const light = Array.from({ length: steps + 1 }, (_, i) => {
    paint(i / steps)
    sunDir.value.copy(towards(i / steps))
    return maker.fromScene(dome, 0.03, 0.1, 100, { size: 128 })
  })
  air.geometry.dispose()
  air.material.dispose()
  maker.dispose()
  w.sunDir = towards(0)
  return {
    update(goal: number, dt: number, jump = false) {
      now = jump ? goal : now + clamp(goal - now, -dt * 0.05, dt * 0.05)
      const { hue, n } = read(now)
      night.value = clamp((now - 0.34) / 0.36, 0, 1)
      w.light.color.setHex(hue('sun'))
      w.light.intensity = n('power')
      w.hemi.intensity = n('hemi')
      w.hemi.color.setHex(hue('sky'))
      w.hemi.groundColor.setHex(hue('soil'))
      w.look.exposure = n('expose')
      paint(now)
      const step = Math.round(now * steps)
      if (step === baked) return
      baked = step
      w.sunDir = towards(step / steps)
      w.pipe.sun.copy(w.sunDir)
      w.skybox.uniforms.sunDir.value.copy(w.sunDir)
      w.scene.environment = light[step].texture
      w.scene.environmentIntensity = 0.95
    },
    close: () => light.forEach((v) => v.dispose()),
  }
}
