// Plants with bark, branches and real leaf shapes. Every leaf comes from one picture drawn at start-up.
import * as T from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { clamp, rng } from '../common/net'
import { blend, sea, skin, tube, type Vec } from './forge'
import { weave } from './soil'

// ---- Leaf picture ----
const cell = 512,
  wide = 4,
  tall = 2
const cells = { broad: 0, fine: 1, palm: 2, fern: 3, banana: 4, arum: 5, blade: 6, flower: 7 }
type Cell = keyof typeof cells
type Ink = CanvasRenderingContext2D
const green = (l: number, warm = 0) =>
  `rgb(${Math.round(l * (0.93 + warm * 0.16))},${Math.round(l)},${Math.round(l * (0.86 - warm * 0.14))})`
// One leaf from its stalk at (x, y), pointing along `turn`.
const leaf = (
  c: Ink,
  x: number,
  y: number,
  turn: number,
  long: number,
  half: number,
  l: number,
  warm = 0,
) => {
  c.save()
  c.translate(x, y)
  c.rotate(turn)
  const g = c.createLinearGradient(0, -half, 0, half)
  g.addColorStop(0, green(l * 1.1, warm))
  g.addColorStop(0.49, green(l * 0.94, warm))
  g.addColorStop(0.51, green(l * 0.74, warm))
  g.addColorStop(1, green(l * 0.86, warm))
  c.fillStyle = g
  c.beginPath()
  c.moveTo(0, 0)
  c.bezierCurveTo(long * 0.25, -half * 1.35, long * 0.7, -half * 1.1, long, 0)
  c.bezierCurveTo(long * 0.7, half * 1.1, long * 0.25, half * 1.35, 0, 0)
  c.fill()
  c.strokeStyle = green(Math.min(255, l * 1.3), warm)
  c.lineWidth = Math.max(1, half * 0.09)
  c.beginPath()
  c.moveTo(0, 0)
  c.lineTo(long * 0.94, 0)
  if (half > 14)
    for (let i = 1; i < 7; i++)
      for (const s of [-1, 1]) {
        c.moveTo(long * i * 0.13, 0)
        c.lineTo(long * (i * 0.13 + 0.12), s * half * 0.8 * Math.sin(Math.PI * (0.15 + i * 0.12)))
      }
  c.stroke()
  c.restore()
}
const twig = (c: Ink, x: number, y: number, a: number, b: number, w: number) => {
  c.strokeStyle = 'rgb(104,84,60)'
  c.lineWidth = w
  c.beginPath()
  c.moveTo(x, y)
  c.quadraticCurveTo((x + a) / 2 + 12, (y + b) / 2, a, b)
  c.stroke()
}
const draw: Record<Cell, (c: Ink, r: () => number) => void> = {
  broad(c, r) {
    for (let i = 0; i < 9; i++) {
      const a = r() * 6.28
      twig(c, 256, 256, 256 + Math.cos(a) * 170, 256 + Math.sin(a) * 170, 5)
    }
    for (let i = 0; i < 74; i++) {
      const f = i / 74,
        a = r() * 6.28,
        d = Math.sqrt(1 - f * 0.94) * 158
      leaf(
        c,
        256 + Math.cos(a) * d,
        256 + Math.sin(a) * d,
        a + (r() - 0.5) * 1.5,
        62 + r() * 26,
        15 + r() * 6,
        105 + f * 95 + r() * 32,
        r() * 0.5,
      )
    }
  },
  fine(c, r) {
    for (let i = 0; i < 12; i++) {
      const a = r() * 6.28
      twig(c, 256, 256, 256 + Math.cos(a) * 190, 256 + Math.sin(a) * 190, 4)
    }
    for (let i = 0; i < 250; i++) {
      const f = i / 250,
        a = r() * 6.28,
        d = Math.sqrt(1 - f * 0.95) * 200 * (0.8 + r() * 0.2)
      leaf(
        c,
        256 + Math.cos(a) * d,
        256 + Math.sin(a) * d,
        a + (r() - 0.5) * 2,
        30 + r() * 16,
        8 + r() * 4,
        100 + f * 95 + r() * 38,
        r() * 0.6,
      )
    }
  },
  // Frond: the stalk runs up the middle, its root is at the bottom.
  palm(c, r) {
    for (let i = 0; i < 47; i++) {
      const f = i / 47,
        y = 500 - f * 470,
        long = 232 * Math.sin(Math.PI * (0.12 + f * 0.8)) ** 0.7
      for (const s of [-1, 1]) {
        const turn = s > 0 ? -0.55 - f * 0.5 : Math.PI + 0.55 + f * 0.5
        leaf(c, 256, y, turn + (r() - 0.5) * 0.1, long * (0.86 + r() * 0.2), 4.3, 120 + r() * 75, r() * 0.7)
      }
    }
    c.strokeStyle = green(205, 0.9)
    c.lineWidth = 8
    c.beginPath()
    c.moveTo(256, 512)
    c.lineTo(256, 20)
    c.stroke()
  },
  fern(c, r) {
    for (let i = 0; i < 30; i++) {
      const f = i / 30,
        y = 496 - f * 480,
        long = 225 * (f < 0.16 ? 0.45 + f * 3.4 : 1 - (f - 0.16) * 1.12)
      for (const s of [-1, 1]) {
        const turn = s > 0 ? -0.32 : Math.PI + 0.32,
          n = Math.max(3, Math.round(long / 13))
        for (let k = 0; k < n; k++) {
          const d = (k / n) * long,
            x = 256 + Math.cos(turn) * d,
            q = y + Math.sin(turn) * d
          for (const e of [-1, 1])
            leaf(c, x, q, turn + e * 1.05, (1 - k / n) * 15 + 6, 4.6, 118 + r() * 80, r() * 0.4)
        }
      }
    }
    c.strokeStyle = 'rgb(128,112,66)'
    c.lineWidth = 6
    c.beginPath()
    c.moveTo(256, 512)
    c.lineTo(256, 22)
    c.stroke()
  },
  banana(c, r) {
    c.save()
    c.translate(256, 506)
    c.rotate(-Math.PI / 2)
    leaf(c, 0, 0, 0, 500, 176, 165, 0.25)
    c.restore()
    c.lineWidth = 2
    for (let i = 0; i < 64; i++) {
      const y = 486 - i * 7.4
      c.strokeStyle = green(i % 2 ? 205 : 120, 0.3)
      c.globalAlpha = 0.35
      c.beginPath()
      c.moveTo(256, y)
      c.lineTo(60, y - 52)
      c.moveTo(256, y)
      c.lineTo(452, y - 52)
      c.stroke()
    }
    c.globalAlpha = 1
    // The wind tears the blade along its veins.
    c.globalCompositeOperation = 'destination-out'
    for (let i = 0; i < 17; i++) {
      const y = 450 - r() * 380,
        s = r() < 0.5 ? -1 : 1,
        d = 40 + r() * 110
      c.beginPath()
      c.moveTo(256 + s * d, y - d * 0.27)
      c.lineTo(256 + s * 220, y - 62 - r() * 6)
      c.lineTo(256 + s * 220, y - 46 + r() * 12)
      c.fill()
    }
    c.globalCompositeOperation = 'source-over'
    c.strokeStyle = green(225, 0.6)
    c.lineWidth = 12
    c.beginPath()
    c.moveTo(256, 512)
    c.lineTo(256, 40)
    c.stroke()
  },
  // A heart-shaped leaf with deep cuts, one to a card.
  arum(c, r) {
    const g = c.createRadialGradient(256, 330, 20, 256, 280, 270)
    g.addColorStop(0, green(190, 0.4))
    g.addColorStop(1, green(122, 0.05))
    c.fillStyle = g
    c.beginPath()
    c.moveTo(256, 400)
    c.bezierCurveTo(200, 540, 20, 470, 34, 320)
    c.bezierCurveTo(44, 170, 180, 120, 256, 10)
    c.bezierCurveTo(332, 120, 468, 170, 478, 320)
    c.bezierCurveTo(492, 470, 312, 540, 256, 400)
    c.fill()
    c.strokeStyle = green(232, 0.4)
    for (let i = 0; i < 7; i++)
      for (const s of [-1, 1]) {
        const y = 400 - i * 52
        c.lineWidth = 5 - i * 0.4
        c.beginPath()
        c.moveTo(256, y)
        c.quadraticCurveTo(256 + s * 120, y - 20, 256 + s * (215 - i * 20), y + 30 - i * 16)
        c.stroke()
      }
    c.lineWidth = 9
    c.beginPath()
    c.moveTo(256, 512)
    c.lineTo(256, 30)
    c.stroke()
    c.globalCompositeOperation = 'destination-out'
    for (let i = 0; i < 6; i++)
      for (const s of [-1, 1]) {
        const y = 372 - i * 50 + r() * 8,
          d = 92 - i * 6
        c.beginPath()
        c.moveTo(256 + s * d, y)
        c.quadraticCurveTo(256 + s * 170, y - 18, 256 + s * 256, y + 6)
        c.lineTo(256 + s * 256, y + 30)
        c.quadraticCurveTo(256 + s * 170, y + 6, 256 + s * d, y)
        c.fill()
      }
    c.globalCompositeOperation = 'source-over'
  },
  // A sheaf of long blades from the bottom edge.
  blade(c, r) {
    for (let i = 0; i < 46; i++) {
      const x = 256 + (r() - 0.5) * 150,
        lean = (x - 256) / 75 + (r() - 0.5) * 0.9,
        h = 250 + r() * 235,
        w = 7 + r() * 8,
        tipX = clamp(x + lean * 130, 8, 504)
      c.fillStyle = green(95 + (i / 46) * 90 + r() * 30, r())
      c.beginPath()
      c.moveTo(x - w, 512)
      c.quadraticCurveTo(x - w + lean * 24, 512 - h * 0.6, tipX, 512 - h)
      c.quadraticCurveTo(x + w + lean * 24, 512 - h * 0.6, x + w, 512)
      c.fill()
    }
  },
  flower(c, r) {
    for (let i = 0; i < 60; i++) {
      const a = r() * 6.28,
        d = Math.sqrt(1 - i / 64) * 175
      leaf(
        c,
        256 + Math.cos(a) * d,
        256 + Math.sin(a) * d,
        a + (r() - 0.5) * 1.6,
        54 + r() * 20,
        14,
        90 + i * 1.3 + r() * 25,
        0.2,
      )
    }
    for (let i = 0; i < 9; i++) {
      const a = i * 2.4,
        d = 40 + (i / 9) * 150,
        x = 256 + Math.cos(a) * d,
        y = 256 + Math.sin(a) * d,
        hue = [348, 22, 322][i % 3]
      for (let k = 0; k < 5; k++) {
        c.save()
        c.translate(x, y)
        c.rotate(k * 1.257 + i)
        const g = c.createRadialGradient(0, 0, 2, 18, 0, 34)
        g.addColorStop(0, `hsl(${hue},85%,34%)`)
        g.addColorStop(1, `hsl(${hue},88%,66%)`)
        c.fillStyle = g
        c.beginPath()
        c.ellipse(20, 0, 21, 15, 0, 0, 6.29)
        c.fill()
        c.restore()
      }
      c.fillStyle = 'rgb(255,222,96)'
      c.beginPath()
      c.arc(x, y, 7, 0, 6.29)
      c.fill()
    }
  },
}
let sheet: T.DataTexture | undefined
function leaves() {
  if (sheet) return sheet
  const w = cell * wide,
    h = cell * tall,
    data = new Uint8Array(w * h * 4),
    canvas = document.createElement('canvas')
  canvas.width = canvas.height = cell
  const c = canvas.getContext('2d', { willReadFrequently: true })!
  for (const [name, index] of Object.entries(cells)) {
    c.clearRect(0, 0, cell, cell)
    draw[name as Cell](c, rng(index * 91 + 7))
    const d = c.getImageData(0, 0, cell, cell).data,
      mean = [0, 0, 0, 0]
    for (let i = 0; i < d.length; i += 4)
      if (d[i + 3] > 128) for (let k = 0; k < 4; k++) mean[k] += k < 3 ? d[i + k] : 1
    // Gaps take the average colour, so edges stay green when the picture shrinks.
    for (let y = 0; y < cell; y++)
      for (let x = 0; x < cell; x++) {
        const s = (y * cell + x) * 4,
          t = (((Math.floor(index / wide) + 1) * cell - 1 - y) * w + (index % wide) * cell + x) * 4,
          a = d[s + 3]
        for (let k = 0; k < 3; k++) data[t + k] = a > 40 ? d[s + k] : mean[k] / mean[3]
        data[t + 3] = a
      }
  }
  sheet = new T.DataTexture(data, w, h)
  sheet.colorSpace = T.SRGBColorSpace
  sheet.magFilter = T.LinearFilter
  sheet.minFilter = T.LinearMipmapLinearFilter
  sheet.generateMipmaps = true
  sheet.anisotropy = 4
  sheet.needsUpdate = true
  return sheet
}

// ---- Materials ----
const cut = `uniform sampler2D leaves; varying vec3 vLeaf;
  vec4 foliage(){
    vec4 c = texture2D(leaves, vLeaf.xy);
    vec2 a = dFdx(vLeaf.xy) * vec2(2048., 1024.), b = dFdy(vLeaf.xy) * vec2(2048., 1024.);
    // Small pictures of leaves get thinner, so ask for less cover far away.
    c.a *= 1. + .3 * max(0., .5 * log2(max(dot(a, a), dot(b, b))));
    return c;
  }`
export function leafSkin() {
  const m = skin({ sway: true, rough: 0.66, side: T.DoubleSide }),
    base = m.onBeforeCompile,
    key = m.customProgramCacheKey
  m.customProgramCacheKey = () => 'leaf' + key()
  m.onBeforeCompile = (s, r) => {
    base.call(m, s, r)
    s.uniforms.leaves = { value: leaves() }
    s.uniforms.cloth = { value: weave() }
    s.uniforms.chase = sea.chase
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 leaf; varying vec3 vLeaf;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLeaf = leaf;')
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform sampler2D cloth; uniform float chase; ${cut}`)
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        float bark = 0., crest = 0.;
        {
          // Whatever stands right before the lens, or between it and the animal, dissolves.
          float d = distance(vSea, eye), aside = length(vViewPosition.xy) / max(.01, vViewPosition.z);
          float solid = smoothstep(.9, 2.8, d);
          if (d < chase) solid *= max(smoothstep(.16, .4, aside), smoothstep(chase * .82, chase, d));
          if (solid < fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))))) discard;
        }
        if (vLeaf.z > .5) {
          vec4 f = foliage();
          if (f.a < .5) discard;
          diffuseColor.rgb *= f.rgb * 1.7;
          diffuseColor.rgb = mix(vec3(dot(diffuseColor.rgb, vec3(.3, .6, .1))), diffuseColor.rgb, .8) * vec3(.94, 1., 1.04);
        } else {
          // Bark: long ridges, knots, and moss on the side that faces up.
          vec4 a = texture2D(cloth, vLeaf.xy * vec2(1.1, .16)), b = texture2D(cloth, vLeaf.xy * vec2(.45, .5));
          bark = 1.; crest = smoothstep(.02, .3, a.b) * .6 + a.g * .5;
          diffuseColor.rgb *= (.42 + .72 * crest) * (.72 + .5 * b.r);
          float moss = smoothstep(.5, 1., b.r * .7 + a.g * .25 + vUp.y * .45);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.085, .11, .035) * (.6 + .9 * a.g), moss * .75);
        }`,
      )
      .replace(
        '#include <normal_fragment_begin>',
        `#include <normal_fragment_begin>
        // Leaves take the normal of the whole crown on both sides.
        if (vLeaf.z > .5) normal = normalize(vNormal);`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        if (bark > .5) {
          vec3 sx = dFdx(vViewPosition), sy = dFdy(vViewPosition), r1 = cross(sy, normal), r2 = cross(normal, sx);
          float det = dot(sx, r1), h = crest * .05 * (1. - smoothstep(18., 60., distance(vSea, eye)));
          normal = normalize(abs(det) * normal - sign(det) * (dFdx(h) * r1 + dFdy(h) * r2));
        }`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        #if NUM_DIR_LIGHTS > 0
          if (vLeaf.z > .5) {
            // Sunlight shines through thin leaves.
            float through = max(0., dot(-normalize(vViewPosition), directionalLights[0].direction));
            totalEmissiveRadiance += diffuseColor.rgb * vec3(1.1, 1.15, .5) * (.05 + .5 * through * through * through) * sun;
          }
        #endif`,
      )
  }
  return m
}
// Shadows follow the outline of the leaves.
export function leafShade() {
  const m = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking, side: T.DoubleSide })
  m.customProgramCacheKey = () => 'leafshade'
  m.onBeforeCompile = (s) => {
    s.uniforms.leaves = { value: leaves() }
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 leaf; varying vec3 vLeaf;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLeaf = leaf;')
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\n${cut}`)
      .replace('#include <map_fragment>', 'if (vLeaf.z > .5 && foliage().a < .5) discard;')
  }
  return m
}

// ---- Builder ----
const up = new T.Vector3(0, 1, 0)
class Plant {
  private parts: T.BufferGeometry[] = []
  private pos: number[] = []
  private nor: number[] = []
  private tint: number[] = []
  private move: number[] = []
  private leaf: number[] = []
  private index: number[] = []
  private c = new T.Color()
  readonly r: () => number
  constructor(
    seed: number,
    readonly lite = false,
  ) {
    this.r = rng(seed)
  }
  wood(points: Vec[], r0: number, r1: number, color: number, sides = 8, rows = points.length * 3, sway = 0) {
    if (this.lite) {
      sides = Math.max(3, Math.round(sides * 0.5))
      rows = Math.max(2, Math.round(rows * 0.4))
    }
    const g = tube(points, r0, r1, color, sides, rows),
      n = g.getAttribute('position').count,
      at = new Float32Array(n * 3),
      move = new Float32Array(n).fill(sway)
    let long = 0
    for (let i = 1; i < points.length; i++)
      long += Math.hypot(...points[i].map((v, k) => v - points[i - 1][k]))
    for (let j = 0, k = 0; j <= rows; j++)
      for (let i = 0; i <= sides; i++, k++) {
        // Whole turns around the trunk keep the seam closed.
        at[k * 3] = ((i / sides) * Math.max(1, Math.round(r0 * 5))) / 1.1
        at[k * 3 + 1] = (j / rows) * long
      }
    g.setAttribute('leaf', new T.BufferAttribute(at, 3))
    g.setAttribute('sway', new T.BufferAttribute(move, 1))
    this.parts.push(g)
    return this
  }
  private point(p: T.Vector3, n: T.Vector3, u: number, v: number, k: Cell, sway: number) {
    this.pos.push(p.x, p.y, p.z)
    this.nor.push(n.x, n.y, n.z)
    this.tint.push(this.c.r, this.c.g, this.c.b)
    this.move.push(sway)
    const i = cells[k]
    this.leaf.push(((i % wide) + 0.01 + u * 0.98) / wide, (Math.floor(i / wide) + 0.01 + v * 0.98) / tall, 1)
  }
  // Flat picture of a twig full of leaves. `n` is the direction it is lit from.
  card(at: T.Vector3, face: T.Vector3, n: T.Vector3, size: number, k: Cell, color: number, sway = 0.15) {
    const a = new T.Vector3()
        .crossVectors(face, Math.abs(face.y) > 0.9 ? new T.Vector3(1, 0, 0) : up)
        .normalize(),
      b = new T.Vector3().crossVectors(a, face).normalize(),
      spin = this.r() * 6.28,
      x = a.clone().multiplyScalar(Math.cos(spin)).addScaledVector(b, Math.sin(spin)),
      y = a.multiplyScalar(-Math.sin(spin)).addScaledVector(b, Math.cos(spin)),
      base = this.pos.length / 3
    this.c.setHex(color)
    for (const [u, v] of [
      [0, 0],
      [1, 0],
      [0, 1],
      [1, 1],
    ])
      this.point(
        at
          .clone()
          .addScaledVector(x, (u - 0.5) * size)
          .addScaledVector(y, (v - 0.5) * size),
        n,
        u,
        v,
        k,
        sway,
      )
    this.index.push(base, base + 1, base + 2, base + 2, base + 1, base + 3)
  }
  // A cloud of twigs around a branch end: dark inside and below, bright on top.
  tuft(c: Vec, size: Vec, n: number, card: number, k: Cell, colors: [number, number], sway = 0.15) {
    const count = this.lite ? Math.max(3, Math.round(n * 0.3)) : n,
      big = this.lite ? card * 1.6 : card,
      d = new T.Vector3(),
      at = new T.Vector3(),
      face = new T.Vector3(),
      lit = new T.Vector3()
    for (let i = 0; i < count; i++) {
      const y = 1 - (2 * (i + 0.5)) / count,
        a = i * 2.39996 + this.r(),
        q = Math.sqrt(1 - y * y),
        deep = 0.62 + this.r() * 0.38
      d.set(Math.cos(a) * q, y, Math.sin(a) * q)
      at.set(c[0] + d.x * size[0] * deep, c[1] + d.y * size[1] * deep, c[2] + d.z * size[2] * deep)
      face
        .copy(d)
        .add(lit.set(this.r() - 0.5, this.r() * 0.9, this.r() - 0.5))
        .normalize()
      lit.copy(d).addScaledVector(up, 0.85).normalize()
      this.card(
        at,
        face,
        lit.clone(),
        big * (0.8 + this.r() * 0.45),
        k,
        blend(
          colors[0],
          colors[1],
          clamp(0.5 + d.y * 0.45 + (deep - 0.8) * 1.2 + (this.r() - 0.5) * 0.35, 0, 1),
        ),
        sway,
      )
    }
    return this
  }
  // A leaf that rises from `at`, arches over and droops. It folds along its middle.
  frond(
    at: Vec,
    turn: number,
    long: number,
    broad: number,
    rise: number,
    drop: number,
    k: Cell,
    color: number,
    { sway = 0.1, fold = 0.28, rows = 6, roll = 0 } = {},
  ) {
    const n = this.lite ? Math.max(2, Math.round(rows / 2)) : rows,
      c = Math.cos(turn),
      s = Math.sin(turn),
      base = this.pos.length / 3,
      p = new T.Vector3(),
      q = new T.Vector3()
    let h = 0,
      d = 0
    for (let j = 0; j <= n; j++) {
      const v = j / n,
        slope = rise - drop * v,
        l = Math.hypot(1, slope)
      for (const [u, w] of [
        [0, -1],
        [0.5, 0],
        [1, 1],
      ]) {
        const out = w * broad * 0.5,
          y = h - Math.abs(w) * broad * fold * (0.4 + v * 0.6) + out * roll
        p.set(at[0] + s * d + c * out, at[1] + y, at[2] + c * d - s * out)
        q.set((-slope / l) * s + w * c * 0.45, 1 / l, (-slope / l) * c - w * s * 0.45).normalize()
        this.c.setHex(blend(color, 0x23401c, (1 - v) * 0.35))
        this.point(p, q, u, v, k, sway * v * v + sway * 0.1)
      }
      h += (slope / l) * (long / n)
      d += (1 / l) * (long / n)
    }
    for (let j = 0; j < n; j++)
      for (const e of [0, 1]) {
        const a = base + j * 3 + e
        this.index.push(a, a + 1, a + 3, a + 3, a + 1, a + 4)
      }
    return this
  }
  build() {
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(this.pos, 3))
    g.setAttribute('color', new T.Float32BufferAttribute(this.tint, 3))
    g.setAttribute('normal', new T.Float32BufferAttribute(this.nor, 3))
    g.setAttribute('leaf', new T.Float32BufferAttribute(this.leaf, 3))
    g.setAttribute('sway', new T.Float32BufferAttribute(this.move, 1))
    g.setIndex(this.index)
    const all = mergeGeometries([...this.parts, g], false)
    if (!all) throw Error('Parts do not match')
    for (const q of this.parts) q.dispose()
    all.computeBoundingSphere()
    return all
  }
}

// ---- Species ----
const around = (a: number, d: number, y: number): Vec => [Math.cos(a) * d, y, Math.sin(a) * d]
// A forked limb. Returns where its twigs end.
const limb = (p: Plant, from: Vec, to: Vec, r: number, color: number, forks: number, lift = 0.5) => {
  const mid: Vec = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2 - lift * 0.6, (from[2] + to[2]) / 2],
    ends: Vec[] = [to]
  p.wood([from, mid, to], r, r * 0.45, color, 6, 6)
  for (let i = 0; i < forks; i++) {
    const a = Math.atan2(to[2] - from[2], to[0] - from[0]) + (i % 2 ? -1 : 1) * (0.55 + p.r() * 0.5),
      d = Math.hypot(to[0] - from[0], to[2] - from[2]) * (0.45 + p.r() * 0.25),
      end: Vec = [
        mid[0] + Math.cos(a) * d,
        mid[1] + lift + (to[1] - mid[1]) * 0.8 + p.r() * 0.4,
        mid[2] + Math.sin(a) * d,
      ]
    if (!p.lite)
      p.wood(
        [mid, [(mid[0] + end[0]) / 2, (mid[1] + end[1]) / 2, (mid[2] + end[2]) / 2], end],
        r * 0.5,
        r * 0.2,
        color,
        5,
        4,
      )
    ends.push(end)
  }
  return ends
}
type Make = (p: Plant) => unknown
const grown: Record<string, Make> = {
  // Giant of the jungle: plank roots, a clean pale trunk, and a flat crown in layers.
  kapok: (p) => {
    const bark = 0xa39580
    p.wood(
      [
        [0, -0.8, 0],
        [0.12, 2.5, 0.08],
        [-0.05, 6.5, 0.12],
        [0.05, 10, 0],
      ],
      0.62,
      0.3,
      bark,
      11,
      12,
    )
    for (let i = 0; i < 6; i++) {
      const a = i * 1.047 + p.r() * 0.4,
        d = 1.5 + p.r() * 0.7
      p.wood(
        [around(a, d, -0.5), around(a + 0.1, d * 0.5, 0.45), around(a, 0.38, 1.5), around(a, 0.2, 3)],
        0.17,
        0.2,
        bark,
        6,
        7,
      )
    }
    for (let i = 0; i < 7; i++) {
      const a = i * 0.9 + p.r() * 0.3,
        d = 2.5 + (i % 3) * 0.55,
        y = 9.1 + (i % 3) * 0.95
      for (const [k, e] of limb(p, [0, 6.9 + i * 0.35, 0], around(a, d, y), 0.17, bark, 2).entries())
        p.tuft(
          [e[0], e[1] + 0.25, e[2]],
          k ? [1.05, 0.55, 1.05] : [1.5, 0.72, 1.5],
          k ? 11 : 18,
          1.75,
          'broad',
          [0x2c4a22, 0x7fa048],
        )
      // Vines and moss hang from the crown.
      if (i % 2 === 0)
        p.frond([Math.cos(a) * d, y, Math.sin(a) * d], a, 4.6, 0.34, -3, 3, 'fern', 0x5d7a3a, {
          sway: 0.5,
          fold: 0,
          rows: 5,
        })
    }
    p.tuft([0, 11.3, 0], [2, 0.85, 2], 30, 1.6, 'broad', [0x35552a, 0x93b155])
  },
  // Strangler fig: many stems and hanging roots under a broad dark dome.
  fig: (p) => {
    const bark = 0x85745e
    for (let i = 0; i < 5; i++) {
      const a = i * 1.257
      p.wood(
        [around(a, 1, -0.5), around(a + 0.7, 0.42, 1.2), around(a + 1.5, 0.3, 3), around(a + 2.1, 0.5, 4.6)],
        0.3,
        0.17,
        bark,
        7,
        9,
      )
      const ends = limb(p, around(a + 2.1, 0.4, 4.2), around(a + 2.1, 2.9, 5.9 + (i % 2) * 0.6), 0.2, bark, 2)
      for (const [k, e] of ends.entries())
        p.tuft(
          [e[0], e[1] + 0.4, e[2]],
          k ? [1.1, 0.75, 1.1] : [1.5, 1, 1.5],
          k ? 11 : 18,
          1.55,
          'fine',
          [0x1e3a1d, 0x567a35],
        )
      for (let k = 0; k < 2; k++) {
        const q = around(a + 2.1 + k * 0.3, 1.5 + k * 0.7, 5)
        p.wood([q, [q[0] + 0.1, 2.5, q[2]], [q[0], -0.3, q[2] + 0.1]], 0.032, 0.022, 0x6f6049, 4, 4)
      }
    }
    p.tuft([0, 7, 0], [2, 1.1, 2], 34, 1.5, 'fine', [0x294a24, 0x6d913f])
  },
  // Coconut palm.
  palm: (p) => {
    p.wood(
      [
        [0, -0.4, 0],
        [0.12, 0.3, 0.03],
        [0.4, 2.2, 0.1],
        [0.95, 4.4, 0.12],
        [1.7, 6.3, 0],
      ],
      0.3,
      0.13,
      0xb09a7c,
      9,
      18,
    )
    const n = p.lite ? 11 : 19
    for (let i = 0; i < n; i++) {
      const f = i / n
      p.frond(
        [1.7, 6.25, 0],
        i * 2.4,
        2.9 + p.r() * 0.7,
        1.15,
        1.5 - f * 1.5,
        2.6 + f * 1.1,
        'palm',
        blend(0xa7bd59, 0x5f8a3c, f * 0.8 + p.r() * 0.2),
        { sway: 0.34, fold: 0.34, rows: 7 },
      )
    }
    // Dead fronds and nuts under the crown.
    for (let i = 0; i < 3; i++)
      p.frond([1.7, 6.1, 0], i * 2.1 + 0.6, 2.1, 0.7, -1.4, 3.4, 'palm', 0xa98652, { sway: 0.2, rows: 4 })
    if (!p.lite)
      for (let i = 0; i < 5; i++) {
        const q = around(i * 1.3, 0.24, 6.02)
        p.wood(
          [
            [q[0] + 1.7, q[1] + 0.17, q[2]],
            [q[0] * 1.15 + 1.7, q[1], q[2] * 1.15],
            [q[0] * 1.1 + 1.7, q[1] - 0.16, q[2] * 1.1],
          ],
          0.15,
          0.13,
          i % 2 ? 0x8a8a45 : 0x8a6840,
          7,
          4,
        )
      }
  },
  // Sea almond: tiers of branches like a pagoda.
  almond: (p) => {
    const bark = 0x8b7c6a
    p.wood(
      [
        [0, -0.4, 0],
        [0.1, 1.6, 0],
        [-0.05, 3.4, 0.08],
        [0, 5.3, 0],
      ],
      0.24,
      0.08,
      bark,
      8,
      9,
    )
    for (let t = 0; t < 3; t++)
      for (let i = 0; i < 5; i++) {
        const a = i * 1.257 + t * 0.6,
          d = 2.5 - t * 0.6
        for (const [k, e] of limb(
          p,
          [0, 2.1 + t * 1.15, 0],
          around(a, d, 2.7 + t * 1.2),
          0.09,
          bark,
          1,
          0.1,
        ).entries())
          p.tuft(e, k ? [0.7, 0.26, 0.7] : [0.95, 0.32, 0.95], k ? 7 : 11, 1.05, 'broad', [
            0x3a5c28,
            i === 1 ? 0xb0803a : 0x8fb04c,
          ])
      }
    p.tuft([0, 5.6, 0], [0.9, 0.5, 0.9], 12, 1, 'broad', [0x4a6c30, 0xa3c15a])
  },
  // Tree fern with a shaggy stem.
  treefern: (p) => {
    p.wood(
      [
        [0, -0.3, 0],
        [0.1, 1.2, 0.05],
        [0.02, 2.7, 0],
      ],
      0.17,
      0.13,
      0x5b452f,
      8,
      8,
    )
    const n = p.lite ? 9 : 15
    for (let i = 0; i < n; i++)
      p.frond(
        [0, 2.65, 0],
        i * 2.4,
        2 + p.r() * 0.4,
        0.95,
        1.1 - (i / n) * 0.9,
        1.9,
        'fern',
        blend(0x9cba52, 0x4d7a34, p.r()),
        { sway: 0.14, rows: 6 },
      )
    for (let i = 0; i < 4; i++)
      p.frond([0, 2.5, 0], i * 1.6, 1.3, 0.5, -1.6, 3, 'fern', 0x86643c, { rows: 3 })
  },
  banana: (p) => {
    for (let s = 0; s < 3; s++) {
      const a = s * 2.1,
        h = 2.3 - s * 0.55,
        [x, , z] = around(a, s ? 0.45 : 0, 0)
      p.wood(
        [
          [x, -0.2, z],
          [x * 1.1 + 0.04, h * 0.5, z],
          [x * 1.25, h, z * 1.2],
        ],
        0.16 - s * 0.03,
        0.08,
        0x9a9a58,
        8,
        5,
      )
      for (let i = 0; i < 7 - s; i++)
        p.frond(
          [x * 1.25, h - 0.1, z * 1.2],
          i * 2.4 + s,
          1.9 + p.r() * 0.5,
          0.78,
          2.3 - i * 0.24,
          2.9,
          'banana',
          blend(0xb9d268, 0x68933e, i / 7),
          { sway: 0.16, fold: 0.16, roll: (p.r() - 0.5) * 0.3 },
        )
    }
  },
  fern: (p) => {
    const n = p.lite ? 7 : 13
    for (let i = 0; i < n; i++)
      p.frond(
        [0, 0, 0],
        i * 2.4,
        0.85 + p.r() * 0.45,
        0.42,
        2 - (i / n) * 1.5,
        2.5,
        'fern',
        blend(0xa4c25c, 0x46702f, p.r()),
        { sway: 0.06, rows: 5 },
      )
  },
  // Elephant ears and split leaves on tall stalks.
  arum: (p) => {
    for (let i = 0; i < 9; i++) {
      const a = i * 2.4,
        h = 0.45 + (i % 4) * 0.26,
        d = 0.2 + (i % 3) * 0.2,
        e = around(a, d, h)
      if (!p.lite) p.wood([[0, -0.1, 0], [e[0] * 0.4, h * 0.6, e[2] * 0.4], e], 0.022, 0.014, 0x6f8c45, 4, 3)
      p.frond(
        e,
        Math.PI / 2 - a,
        0.8 + p.r() * 0.35,
        0.72,
        0.35,
        1.5,
        'arum',
        blend(0x8db053, 0x3d6a30, p.r()),
        { sway: 0.08, rows: 4, fold: 0.14, roll: (p.r() - 0.5) * 0.4 },
      )
    }
  },
  // Stilt roots stand in the water and hide small fish.
  mangrove: (p) => {
    const wood = 0x7d6a56
    p.wood(
      [
        [0, 1.1, 0],
        [0.18, 2.2, 0.05],
        [0, 3.4, 0.1],
        [0.1, 4.2, 0],
      ],
      0.2,
      0.09,
      wood,
      8,
      8,
    )
    for (let i = 0; i < 13; i++) {
      const a = i * 2.4,
        d = 0.75 + (i % 4) * 0.3,
        y = 1.1 + (i % 5) * 0.24
      p.wood(
        [[0, y, 0], around(a, d * 0.5, y + 0.05), around(a, d * 0.88, 0.45), around(a + 0.08, d, -2)],
        0.07,
        0.04,
        wood,
        5,
        8,
      )
    }
    for (let i = 0; i < 6; i++) {
      const a = i * 1.05
      for (const [k, e] of limb(
        p,
        [0.05, 2.5 + i * 0.25, 0],
        around(a, 1.35 + (i % 2) * 0.4, 3.6 + (i % 3) * 0.45),
        0.08,
        wood,
        1,
        0.2,
      ).entries())
        p.tuft(e, k ? [0.6, 0.42, 0.6] : [0.9, 0.58, 0.9], k ? 10 : 16, 0.95, 'broad', [0x2f4c23, 0x93ab4c])
    }
    p.tuft([0.1, 4.7, 0], [1, 0.6, 1], 16, 1, 'broad', [0x40602c, 0xa8bd58])
  },
  bush: (p) => {
    for (let i = 0; i < 5; i++) {
      const e = around(i * 1.3, 0.42, 0.55 + (i % 2) * 0.16)
      if (!p.lite) p.wood([[0, -0.1, 0], [e[0] * 0.5, 0.3, e[2] * 0.5], e], 0.03, 0.015, 0x6a5840, 4, 3)
      p.tuft(e, [0.48, 0.36, 0.48], 11, 0.7, i % 2 ? 'fine' : 'broad', [0x2e4a22, 0x87a549], 0.06)
    }
  },
  blossom: (p) => {
    for (let i = 0; i < 4; i++)
      p.tuft(
        around(i * 1.57, 0.28, 0.38 + (i % 2) * 0.16),
        [0.34, 0.28, 0.34],
        9,
        0.58,
        i % 3 ? 'flower' : 'broad',
        [0x6a7f4a, 0xb3bf85],
        0.05,
      )
  },
  reed: (p) => {
    for (let i = 0; i < 9; i++)
      p.frond(
        around(i * 2.4, 0.1 + i * 0.05, -0.5),
        i * 1.9,
        1.9 + p.r() * 0.7,
        0.55,
        5 + p.r() * 4,
        4,
        'blade',
        blend(0x8a9a4a, 0xc9c272, p.r()),
        { sway: 0.26, fold: 0.06, rows: 5 },
      )
  },
  scrub: (p) => {
    for (let i = 0; i < 9; i++)
      p.frond(
        [0, -0.05, 0],
        i * 2.4,
        0.9 + p.r() * 0.45,
        0.6,
        2.6 - i * 0.2,
        2.6,
        'blade',
        blend(0xb9ae62, 0x6f8a3c, p.r()),
        { sway: 0.14, fold: 0.1, rows: 4 },
      )
  },
  // A bleached, leafless tree on the edge of a volcano.
  snag: (p) => {
    const bark = 0xb3aca0
    p.wood(
      [
        [0, -0.3, 0],
        [0.15, 1.4, 0],
        [0, 3, 0.15],
        [0.3, 4.3, 0],
      ],
      0.2,
      0.05,
      bark,
      7,
      8,
    )
    for (let i = 0; i < 6; i++)
      limb(
        p,
        [0.06, 1.5 + i * 0.4, 0.05],
        around(i * 1.9, 1.3 - i * 0.1, 2.6 + i * 0.42),
        0.07,
        bark,
        2,
        0.15,
      )
  },
  log: (p) => {
    p.wood(
      [
        [-1.9, 0.2, 0],
        [0, 0.27, 0.12],
        [1.8, 0.18, -0.05],
      ],
      0.3,
      0.2,
      0x7a6449,
      10,
      9,
    )
    p.wood(
      [
        [0.6, 0.35, 0],
        [0.8, 0.8, 0.1],
        [0.75, 1.15, 0.2],
      ],
      0.09,
      0.05,
      0x7a6449,
      6,
      4,
    )
    for (let i = 0; i < 4; i++)
      p.frond([-1.2 + i * 0.75, 0.42, 0.05], i * 2.1, 0.5, 0.26, 1.6, 2.4, 'fern', 0x7da048, { rows: 3 })
  },
}
export const species = Object.keys(grown)
// The sparse version of a plant is for a distance, where its leaves are larger and fewer.
export const sprout = (kind: string, lite = false) => {
  const p = new Plant(kind.length * 31 + kind.charCodeAt(1), lite)
  grown[kind](p)
  return p.build()
}
