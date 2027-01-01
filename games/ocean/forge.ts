// Geometry and materials for everything in the sea.
import * as T from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { clamp } from '../common/net'

export type Vec = [number, number, number]
export type Paint = number | ((s: number, u: number, a: number) => number)
const tone = new T.Color()
const mix = (a: number, b: number, f: number) => a + (b - a) * f
// Colour from hex values without going through strings.
export const blend = (a: number, b: number, f: number) =>
  new T.Color(a).lerp(new T.Color(b), clamp(f, 0, 1)).getHex()
export const curve = (p: number[][], f: number) => {
  // Catmull-Rom through all columns.
  const n = p.length - 1,
    x = clamp(f, 0, 1) * n,
    i = Math.min(n - 1, Math.floor(x)),
    t = x - i
  const a = p[Math.max(0, i - 1)],
    b = p[i],
    c = p[i + 1],
    d = p[Math.min(n, i + 2)]
  return b.map(
    (_, k) =>
      0.5 *
      (2 * b[k] +
        (c[k] - a[k]) * t +
        (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t +
        (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t ** 3),
  )
}
// Smooth animal body. Control rings run from the nose (z = -0.5) to the tail: [z, half width, top, bottom, centre y].
export function loft(sections: number[][], paint: Paint, rows = 40, sides = 24) {
  const rings = sections.map((q) => (q.length < 5 ? [...q, 0] : q))
  const pos: number[] = [],
    tint: number[] = [],
    index: number[] = []
  for (let j = 0; j <= rows; j++) {
    const [z, w, up, down, y] = curve(rings, j / rows)
    for (let i = 0; i <= sides; i++) {
      const a = (i / sides) * Math.PI * 2,
        s = Math.cos(a)
      pos.push(Math.sin(a) * Math.max(0, w), y + s * Math.max(0, s > 0 ? up : down), z)
      tone.setHex(typeof paint === 'number' ? paint : paint(s, j / rows, a))
      tint.push(tone.r, tone.g, tone.b)
    }
  }
  const row = sides + 1
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < sides; i++) {
      const a = j * row + i
      index.push(a, a + row, a + 1, a + 1, a + row, a + row + 1)
    }
  return finish(pos, tint, index, row, rows + 1)
}
function finish(pos: number[], tint: number[], index: number[], row: number, rows: number) {
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  g.setAttribute('color', new T.Float32BufferAttribute(tint, 3))
  g.setIndex(index)
  g.computeVertexNormals()
  const n = g.getAttribute('normal'),
    v = new T.Vector3()
  for (let j = 0; j < rows; j++) {
    const a = j * row,
      b = a + row - 1
    v.set(n.getX(a) + n.getX(b), n.getY(a) + n.getY(b), n.getZ(a) + n.getZ(b)).normalize()
    n.setXYZ(a, v.x, v.y, v.z)
    n.setXYZ(b, v.x, v.y, v.z)
  }
  return g
}
// Lens-shaped fin that grows along +y. Sections: [span, leading z, trailing z, thickness].
export function fin(sections: number[][], paint: Paint, rows = 12, sides = 10) {
  const pos: number[] = [],
    tint: number[] = [],
    index: number[] = []
  for (let j = 0; j <= rows; j++) {
    // Rows crowd towards the tip, where the outline rounds off.
    const u = 1 - (1 - j / rows) ** 1.7,
      [y, lead, trail, thick] = curve(sections, u),
      round = u < 0.72 ? 1 : 0.12 + 0.88 * Math.sqrt(1 - ((u - 0.72) / 0.28) ** 2),
      mid = lead * 0.42 + trail * 0.58,
      half = (Math.abs(trail - lead) / 2) * round,
      centre = (lead + trail) / 2 + (mid - (lead + trail) / 2) * (1 - round)
    for (let i = 0; i <= sides; i++) {
      const a = (i / sides) * Math.PI * 2,
        c = Math.cos(a)
      // Thickest near the leading edge.
      pos.push(
        Math.sin(a) * Math.max(0.0004, thick) * (c < 0 ? 0.65 + 0.35 * (1 + c) : 1) * 0.5,
        y,
        centre - c * half,
      )
      tone.setHex(typeof paint === 'number' ? paint : paint(-c, u, a))
      tint.push(tone.r, tone.g, tone.b)
    }
  }
  const row = sides + 1
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < sides; i++) {
      const a = j * row + i
      index.push(a, a + 1, a + row, a + 1, a + row + 1, a + row)
    }
  return finish(pos, tint, index, row, rows + 1)
}
// Tapered tube through points, for branches, tentacles and ropes.
export function tube(
  points: Vec[],
  r0: number,
  r1: number,
  paint: Paint,
  sides = 7,
  rows = points.length * 3,
) {
  const path = new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p))),
    frames = path.computeFrenetFrames(rows),
    pos: number[] = [],
    tint: number[] = [],
    index: number[] = [],
    v = new T.Vector3()
  for (let j = 0; j <= rows; j++) {
    const u = j / rows,
      c = path.getPointAt(u),
      r = mix(r0, r1, u) * (j === rows ? 0.35 : 1)
    for (let i = 0; i <= sides; i++) {
      const a = (i / sides) * Math.PI * 2
      v.copy(c)
        .addScaledVector(frames.normals[j], Math.cos(a) * r)
        .addScaledVector(frames.binormals[j], Math.sin(a) * r)
      pos.push(v.x, v.y, v.z)
      tone.setHex(typeof paint === 'number' ? paint : paint(Math.cos(a), u, a))
      tint.push(tone.r, tone.g, tone.b)
    }
  }
  const row = sides + 1
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < sides; i++) {
      const a = j * row + i
      index.push(a, a + 1, a + row, a + 1, a + row + 1, a + row)
    }
  return finish(pos, tint, index, row, rows + 1)
}
const stock = {
  ball: () => new T.SphereGeometry(0.5, 18, 13),
  bead: () => new T.SphereGeometry(0.5, 8, 6),
  stone: () => new T.IcosahedronGeometry(0.5, 2),
  chip: () => new T.IcosahedronGeometry(0.5, 0),
  box: () => new T.BoxGeometry(1, 1, 1),
  pole: () => new T.CylinderGeometry(0.5, 0.5, 1, 14),
  cone: () => new T.ConeGeometry(0.5, 1, 12),
  disc: () => new T.CylinderGeometry(0.5, 0.42, 1, 20),
  ring: () => new T.TorusGeometry(0.42, 0.08, 8, 22),
  dome: () => new T.SphereGeometry(0.5, 20, 9, 0, Math.PI * 2, 0, Math.PI / 2),
}
export type Kit = keyof typeof stock
const euler = new T.Euler(),
  turn = new T.Quaternion()
// Collects coloured parts into one geometry. `sway` marks how far a part bends in the current.
export class Forge {
  private list: T.BufferGeometry[] = []
  add(kind: Kit, color: Paint, p: Vec, s: Vec, r: Vec = [0, 0, 0], sway = 0) {
    return this.shape(stock[kind](), p, s, r, color, sway)
  }
  shape(
    g: T.BufferGeometry,
    p: Vec = [0, 0, 0],
    s: Vec = [1, 1, 1],
    r: Vec = [0, 0, 0],
    color?: Paint,
    sway: number | ((x: number, y: number, z: number) => number) = 0,
  ) {
    const n = g.getAttribute('position').count,
      at = g.getAttribute('position')
    if (!g.getAttribute('color')) {
      const c = new Float32Array(n * 3)
      for (let i = 0; i < n; i++) {
        tone.setHex(
          typeof color === 'function'
            ? color(at.getY(i) * 2, at.getX(i) + 0.5, at.getZ(i))
            : (color ?? 0xffffff),
        )
        c.set([tone.r, tone.g, tone.b], i * 3)
      }
      g.setAttribute('color', new T.BufferAttribute(c, 3))
    }
    g.applyMatrix4(
      new T.Matrix4().compose(new T.Vector3(...p), turn.setFromEuler(euler.set(...r)), new T.Vector3(...s)),
    )
    if (s[0] * s[1] * s[2] < 0 && g.index) {
      // Mirrored parts need their winding flipped back.
      const q = g.index.array
      for (let i = 0; i < q.length; i += 3) {
        const k = q[i]
        q[i] = q[i + 1]
        q[i + 1] = k
      }
    }
    const move = new Float32Array(n)
    for (let i = 0; i < n; i++)
      move[i] = typeof sway === 'number' ? sway : sway(at.getX(i), at.getY(i), at.getZ(i))
    g.setAttribute('sway', new T.BufferAttribute(move, 1))
    g.deleteAttribute('uv')
    if (!g.index) g.setIndex([...Array(n).keys()])
    this.list.push(g)
    return this
  }
  // Mirrored pair on both sides of the body.
  pair(make: () => T.BufferGeometry, p: Vec, r: Vec = [0, 0, 0], s: Vec = [1, 1, 1]) {
    this.shape(make(), p, s, r)
    return this.shape(make(), [-p[0], p[1], p[2]], [-s[0], s[1], s[2]], [r[0], -r[1], -r[2]])
  }
  eyes(x: number, y: number, z: number, r: number, iris = 0x1b1d22, tilt = 0.25, ball: Kit = 'ball') {
    for (const s of [1, -1]) {
      this.add(ball, 0x0a0c10, [x * s, y, z], [r * 1.1, r * 2, r * 2])
      this.add(ball, iris, [x * s + s * r * 0.12, y, z - r * 0.05], [r * 1.05, r * 1.55, r * 1.55])
      this.add(ball, 0x05070a, [x * s + s * r * 0.26, y, z - r * 0.1], [r * 0.9, r * 1.0, r * 1.0])
      this.add(
        'bead',
        0xffffff,
        [x * s + s * r * 0.62, y + r * 0.42, z - r * (0.2 + tilt)],
        [r * 0.34, r * 0.46, r * 0.46],
      )
    }
    return this
  }
  build() {
    const g = mergeGeometries(this.list, false)
    if (!g) throw Error('Parts do not match')
    this.list.forEach((q) => q.dispose())
    this.list = []
    g.computeBoundingSphere()
    return g
  }
}

// Uniforms shared by every sea material.
export const sea = {
  tide: { value: 0 },
  sun: { value: 1 }, // daylight, 0 to 1
  clear: { value: 0.03 }, // absorption per metre of depth
  gulf: { value: new T.Color(0x0b3a58) },
  eye: { value: new T.Vector3() },
  chase: { value: 0 }, // distance to the animal the camera follows, 0 for none
  gloom: { value: 0.45 }, // how dark the haze gets when looking down
}
// A swimming stroke travels from the nose to the tail. Its height along the body is a + b v + c v²
// in body lengths, with v from 0 (nose) to 1 (tail). `k` is the phase it covers on the way.
export type Wave = { k: number; a: number; b: number; c: number; up?: boolean }
export type Flex = {
  bend: T.Vector4 // phase, amplitude, steering, flash
  head: T.Vector2 // lift of the head, spare
}
// Side and vertical offset of the body axis at z. The same sum runs in the vertex shader.
export function flex(f: Flex, w: Wave, z: number): [number, number] {
  const v = clamp(z + 0.5, 0, 1.15),
    stroke = (w.a + w.b * v + w.c * v * v) * f.bend.y * Math.sin(f.bend.x - v * w.k),
    c = v - 0.34,
    n = Math.max(0, 0.27 - v)
  return [(w.up ? 0 : stroke) + f.bend.z * c * c, (w.up ? stroke : 0) + (f.head.x * n * n) / (n + 0.08)]
}
export type Look = {
  sway?: boolean
  wave?: Wave
  flex?: Flex
  detail?: 'scales' | 'hide' | 'armor' | 'fur' // relief in the skin, seen up close
  skinned?: boolean // bones move the vertices before the swimming wave bends them
  shells?: boolean // extra layers of the surface, cut into strands of fur
  coat?: { value: T.Vector4 } // linear tint and pattern index shared by one body
  ghost?: { value: number } // camouflage, 0 to 1
  rough?: number
  metal?: number
  glow?: { value: number }
  coarse?: boolean // distant terrain that ducks under the detailed one
  side?: T.Side
}
// Strength of the relief: shading of the hollows, height, and the pixel size where it fades out.
const grain = {
  scales: ['.11', '.0019', '.0015', '.0065'],
  hide: ['.2', '.0016', '.0015', '.0065'],
  armor: ['.5', '.0038', '.003', '.012'],
  fur: ['.16', '.0034', '.002', '.009'],
}
// Mud dries on the flanks and algae grow on the back. Pits stay dark, and worn plate edges catch the light.
const grime = `
  float patchy = mottle(vSkin * 21.) * .6 + mottle(vSkin * 57.) * .4, low = smoothstep(.01, -.075, vSkin.y), inner = smoothstep(.2, .3, vColor.r - vColor.g);
  float mud = smoothstep(.46, .66, patchy + low * .2 - .1) * (1. - inner);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.15, .112, .07), mud * .55);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.055, .078, .024), smoothstep(.55, .78, mottle(vSkin * 15. + 7.)) * smoothstep(.0, .05, vSkin.y) * .55 * (1. - inner));
  diffuseColor.rgb *= .78 + .44 * patchy;
`
// Use rest coordinates so marks flex with the skin and never slide while swimming.
const markings = `
  if (coat.w > .5 || coat.r > .0) {
    vec3 pigment = diffuseColor.rgb;
    float lightness = dot(pigment, vec3(.26, .64, .10));
    float skin = smoothstep(.002, .025, lightness);
    if (coat.r > .0) {
      vec3 dyed = coat.rgb * (.48 + lightness * 1.8);
      pigment = mix(pigment, dyed, skin * .86 * (1. - .5 * smoothstep(.52, .85, lightness)));
    }
    if (coat.w > 3.5) pigment = mix(pigment, vec3(.83, .84, .79) * (.77 + lightness * .34), skin);
    vec3 p = vSkin;
    float grain = sin(27. * p.x + 16. * p.z) * sin(25. * p.y - p.z * 17.);
    float mark = 0.;
    if (coat.w == 1.) {
      mark = smoothstep(.15, .6, sin(p.z * 51. + p.y * 9. + grain));
    } else if (coat.w == 3.) {
      mark = smoothstep(.42, .87, sin(41. * p.y + 8. * p.z + 3.6 * grain));
    } else if (coat.w > 1.) {
      vec3 grid = p * 14. + .22 * sin(p.yzx * 22.);
      float bead = length(fract(grid) - .5);
      mark = 1. - smoothstep(.32, .41, bead);
    }
    diffuseColor.rgb = pigment * (1. - skin * mark * (coat.w > 3.5 ? .91 : .65));
  }
`

// Smooth value noise.
const mottle = `float pick(vec3 p){ p = fract(p * vec3(.1031, .103, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
  float mottle(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
    return mix(mix(mix(pick(i), pick(i + vec3(1,0,0)), f.x), mix(pick(i + vec3(0,1,0)), pick(i + vec3(1,1,0)), f.x), f.y),
      mix(mix(pick(i + vec3(0,0,1)), pick(i + vec3(1,0,1)), f.x), mix(pick(i + vec3(0,1,1)), pick(i + vec3(1,1,1)), f.x), f.y), f.z); }`
// Height of the skin in body-length units: overlapping scales, or folds and scratches in a smooth hide.
const relief = {
  scales: `float relief(vec3 p){
    vec2 q = vec2(p.z * 62., p.y * 54. + p.x * 12.);
    vec2 f = abs(fract(vec2(q.x + q.y, q.x - q.y) * .5) - .5) * 2.;
    return smoothstep(0., .55, min(1. - f.x, 1. - f.y) + .12) * (.84 + .16 * fract((q.x + q.y) * .5));
  }`,
  hide: `float relief(vec3 p){
    float a = sin(p.z * 120. + sin(p.y * 70.) * 2.) * sin(p.y * 150. + sin(p.z * 60. + p.x * 40.) * 2.);
    float b = sin(p.z * 310. + p.y * 90.) * sin(p.y * 330. - p.x * 210.);
    float scratch = smoothstep(.985, 1., sin(p.z * 23. + p.y * 61. + sin(p.z * 9.) * 3.));
    return .5 + .22 * a + .14 * b - .35 * scratch;
  }`,
  // Crocodile skin: keeled plates in rows on the back, wide tiles on belly and tail, pebbles elsewhere.
  armor: `${mottle}
  float tiles(vec2 q, float soft){
    q.y += .5 * mod(floor(q.x), 2.);
    vec2 f = abs(fract(q) - .5) * 2.;
    f = f * f * f;
    float e = clamp(1. - (f.x + f.y - f.x * f.y * .6), 0., 1.);
    return smoothstep(0., soft, e) * (.86 + .14 * e);
  }
  float pebbles(vec3 p){
    vec3 c = floor(p), f = p - c; float a = 9., b = 9.;
    for (int i = 0; i < 27; i++) {
      vec3 o = vec3(i % 3, (i / 3) % 3, i / 9) - 1.;
      vec3 h = fract(sin(vec3(dot(c + o, vec3(127.1, 311.7, 74.7)), dot(c + o, vec3(269.5, 183.3, 246.1)), dot(c + o, vec3(113.5, 271.9, 124.6)))) * 43758.5);
      float d = length(o + .15 + h * .7 - f);
      if (d < a) { b = a; a = d; } else b = min(b, d);
    }
    return smoothstep(0., .5, b - a) * (.7 + .3 * (1. - a));
  }
  float relief(vec3 p){
    float a = atan(abs(p.x), p.y + .012), limb = smoothstep(.118, .135, abs(p.x)) * step(-.3, p.z), tail = smoothstep(.1, .17, p.z);
    float back = (1. - smoothstep(.95, 1.25, a)) * smoothstep(-.262, -.235, p.z), belly = smoothstep(2.05, 2.3, a);
    float fine = mix(pebbles(p * vec3(132., 132., 104.)), .58, smoothstep(.15, .55, length(fwidth(p)) * 118.));
    float keel = exp(-pow((fract(a * 3.1) - .5) * 5., 2.));
    float plate = tiles(vec2(p.z * 43., a * 3.1), .7) * (.72 + .28 * keel) * (.9 + .1 * fine);
    float wide = tiles(vec2(p.z * 52., a * 4.4), .6) * .92;
    float h = mix(fine, plate, back * (1. - tail));
    h = mix(h, wide, max(belly * smoothstep(-.3, -.27, p.z), tail));
    return mix(h, fine, limb);
  }`,
  fur: `${mottle}
  float relief(vec3 p){
    vec3 q = vec3(p.x * 70., p.y * 70. + p.z * 22., p.z * 17.);
    return .25 + .5 * mottle(q) + .35 * mottle(q * vec3(2.6, 2.6, 1.7));
  }`,
}

export function skin(o: Look = {}) {
  const m = new T.MeshStandardMaterial({
    vertexColors: true,
    roughness: o.rough ?? 0.72,
    metalness: o.metal ?? 0,
    side: o.side ?? T.FrontSide,
  })
  if (o.ghost) m.transparent = true
  const wave = o.wave && o.flex ? o.wave : undefined,
    grit = o.detail && grain[o.detail]
  // The stroke is a uniform, so that all species share a few programs. Each program takes 0.3 s to compile.
  m.customProgramCacheKey = () =>
    [
      'ocean',
      o.sway,
      wave && (wave.up ? 'up' : 'side'),
      !!o.coat,
      !!o.ghost,
      !!o.glow,
      !!o.flex,
      o.detail,
      o.coarse,
      o.skinned,
      o.shells,
    ].join('/')
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, {
      tide: sea.tide,
      sun: sea.sun,
      clear: sea.clear,
      gulf: sea.gulf,
      eye: sea.eye,
      gloom: sea.gloom,
    })
    if (o.flex) {
      s.uniforms.bend = { value: o.flex.bend }
      s.uniforms.head = { value: o.flex.head }
    }
    if (wave) s.uniforms.stride = { value: new T.Vector4(wave.k, wave.a, wave.b, wave.c) }
    if (o.coat) s.uniforms.coat = o.coat
    if (o.ghost) s.uniforms.ghost = o.ghost
    if (o.glow) s.uniforms.glow = o.glow
    s.vertexShader = s.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vSea; varying vec3 vUp; uniform float tide; uniform vec3 eye;
        ${o.coat || o.detail ? 'varying vec3 vSkin;' : ''}
        ${o.sway ? 'attribute float sway;' : ''}
        ${o.shells ? 'attribute float fur, shell; varying float vShell, vFur;' : ''}
        ${
          wave
            ? `uniform vec4 bend, stride; uniform vec2 head;
        vec2 flex(float z){
          float v = clamp(z + .5, 0., 1.15), stroke = (stride.y + stride.z * v + stride.w * v * v) * bend.y * sin(bend.x - v * stride.x);
          float c = v - .34, n = max(0., .27 - v);
          return vec2(${wave.up ? '0.' : 'stroke'} + bend.z * c * c, ${wave.up ? 'stroke' : '0.'} + head.x * n * n / (n + .08));
        }`
            : ''
        }`,
      )
      .replace(
        '#include <beginnormal_vertex>',
        `#include <beginnormal_vertex>
        ${
          wave && !o.skinned
            ? `{ vec2 slope = (flex(position.z + .01) - flex(position.z - .01)) * 50.; objectNormal.z -= dot(objectNormal.xy, slope); }`
            : ''
        }`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        ${o.coat || o.detail ? 'vSkin = position;' : ''}
        ${
          o.sway
            ? `{ vec4 r = vec4(position, 1.);
          #ifdef USE_INSTANCING
          r = instanceMatrix * r;
          #endif
          r = modelMatrix * r;
          transformed.x += sway * (sin(tide * 1.2 + r.x * .35 + r.y * .6) * .3 + sin(tide * 2. + r.z * .6) * .1);
          transformed.z += sway * cos(tide + r.z * .4 + r.y * .55) * .24; }`
            : ''
        }
        ${wave && !o.skinned ? 'transformed.xy += flex(position.z);' : ''}
        ${
          o.shells
            ? `vShell = shell; vFur = fur;
          // Strands lean back and down, and stir in the wind.
          vec3 comb = vec3(sin(tide * 1.7 + position.z * 14.) * .16, -.42, .78 + .14 * sin(tide * 2.3 + position.y * 20.));
          transformed += (normal * shell + (comb - normal * dot(comb, normal)) * shell * shell * .8) * fur;`
            : ''
        }`,
      )
      .replace(
        '#include <skinnormal_vertex>',
        `#include <skinnormal_vertex>
        ${wave && o.skinned ? '{ vec2 slope = (flex(position.z + .01) - flex(position.z - .01)) * 50.; objectNormal.z -= dot(objectNormal.xy, slope); }' : ''}`,
      )
      .replace(
        '#include <skinning_vertex>',
        `#include <skinning_vertex>
        ${wave && o.skinned ? 'transformed.xy += flex(transformed.z);' : ''}`,
      )
      .replace(
        '#include <project_vertex>',
        `
        { vec4 q = vec4(transformed, 1.); vec3 up = objectNormal;
        #ifdef USE_INSTANCING
        q = instanceMatrix * q; up = mat3(instanceMatrix) * up;
        #endif
        vSea = (modelMatrix * q).xyz; vUp = normalize(mat3(modelMatrix) * up);
        ${o.coarse ? 'float near = 1. - smoothstep(96., 128., distance(vSea.xz, eye.xz)); transformed.y -= near * 7.;' : ''} }
        #include <project_vertex>`,
      )
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vSea; varying vec3 vUp; uniform float tide, sun, clear, gloom; uniform vec3 gulf, eye;
        ${o.flex ? 'uniform vec4 bend;' : ''} ${o.ghost ? 'uniform float ghost;' : ''} ${o.glow ? 'uniform float glow;' : ''}
        ${o.coat || o.detail ? 'varying vec3 vSkin;' : ''} ${o.coat ? 'uniform vec4 coat;' : ''}
        ${o.detail ? relief[o.detail] : ''}
        ${o.shells ? 'varying float vShell, vFur;' : ''}
        float web(vec2 p){
          p += .4 * vec2(sin(p.y * 1.2 + tide * .7), cos(p.x * 1.05 - tide * .6));
          float a = abs(sin(p.x * 1.1 + tide * .5) + sin(p.y * 1.27 - tide * .44) + sin((p.x + p.y) * .8 + tide * .37));
          return pow(1. - clamp(a * .6, 0., 1.), 3.);
        }`,
      )
      .replace(
        '#include <fog_fragment>',
        `
        #ifdef USE_FOG
          // Same gradient as the sky below the horizon, so distant ground melts into it.
          float haze = smoothstep(fogNear, fogFar, vFogDepth), drop = smoothstep(0., -.22, normalize(vSea - eye).y);
          gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor * mix(1., gloom, drop), haze);
        #endif`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        ${o.coat ? markings : ''}
        ${
          o.shells
            ? `if (vShell > .01) {
          if (vFur < .002) discard;
          vec3 cell = vSkin * 205.; float id = pick(floor(cell) + 3.);
          if (id < vShell * .82 || length(fract(cell) - .5) > .78 * (1.06 - vShell)) discard;
          diffuseColor.rgb *= (.8 + .34 * vShell) * (.9 + .2 * id);
        } else diffuseColor.rgb *= mix(1., .74, smoothstep(.0, .012, vFur));`
            : ''
        }
        ${
          grit
            ? `float crisp = 1. - smoothstep(${grit[2]}, ${grit[3]}, length(fwidth(vSkin))), sheen = crisp > .01 ? relief(vSkin) : .6;
        ${o.detail === 'armor' ? grime : ''}
        diffuseColor.rgb *= 1. + (sheen - .6) * ${grit[0]} * crisp;`
            : ''
        }
        float sunk = max(0., -vSea.y);
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * gulf * 2.6 + gulf * .1, 1. - exp(-sunk * clear));
        // Broad, slowly drifting pools of shadow in the trench. Keep the same
        // world-space pattern across the animals, bones and rock beneath them.
        if (sunk > 36.) {
          vec2 flow = vSea.xz + vec2(tide * 1.38, tide * .42);
          float shadeBand = sin(dot(flow,vec2(.107,.057))) + .72 * sin(flow.y * .193 - flow.x * .037);
          diffuseColor.rgb *= 1. - .58 * smoothstep(.55,1.64,shadeBand) * smoothstep(36.,64.,sunk);
        }
        ${o.ghost ? 'diffuseColor.a = 1. - ghost;' : ''}`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        ${
          grit
            ? `if (crisp > .01) {
          vec3 sx = dFdx(vViewPosition), sy = dFdy(vViewPosition);
          float size = length(sx) / max(length(dFdx(vSkin)), 1e-6), h = sheen * size * ${grit[1]} * crisp;
          vec3 r1 = cross(sy, normal), r2 = cross(normal, sx); float det = dot(sx, r1);
          normal = normalize(abs(det) * normal - sign(det) * (dFdx(h) * r1 + dFdy(h) * r2));
        }`
            : ''
        }`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        ${o.detail === 'armor' ? 'roughnessFactor = clamp(mix(.72, .34, sheen * (1. - mud * .7)) + mud * .2, .2, 1.);' : ''}`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        if (sunk > .02) {
          float shine = web(vSea.xz * .62) + .55 * web(vSea.zx * 1.15 + 3.);
          totalEmissiveRadiance += diffuseColor.rgb * shine * vec3(.9,1.1,1.) * 1.35 * sun * smoothstep(-.25,.7,vUp.y) * smoothstep(.02,.8,sunk) * exp(-sunk * .055);
        }
        ${o.flex ? 'totalEmissiveRadiance += vec3(1.,.25,.15) * bend.w;' : ''}
        ${o.glow ? 'totalEmissiveRadiance += diffuseColor.rgb * glow;' : ''}
        // Colours above 1 shine by themselves, such as the eyes of a hunter at night.
        ${o.skinned ? 'totalEmissiveRadiance += max(vec3(0.), vColor.rgb - .9) * .9;' : ''}
        ${
          o.ghost
            ? `{ float rim = pow(1. - abs(dot(normalize(vNormal), normalize(vViewPosition))), 2.5);
          totalEmissiveRadiance += vec3(.35,.85,.8) * rim * ghost * .5; diffuseColor.a = max(diffuseColor.a, rim * .45 * step(.01, ghost)); }`
            : ''
        }`,
      )
  }
  return m
}
