// Grass around the camera: thousands of blades that bend in the wind and thin out with distance.
import * as T from 'three'
import { clamp, rng } from '../common/net'
import type { World } from '../common/stage'
import { blend, skin } from './forge'
import { built, isleAt } from './land'
import { patch } from './soil'
import { floor, noise } from './world'

const size = 12.5,
  steps = 5, // matches the grid of the ground, so blades stand exactly on it
  density = { low: 1.3, medium: 2.6, high: 3.8, ultra: 6.5 },
  range = { low: 24, medium: 34, high: 40, ultra: 56 }
// One clump of blades. `position` holds the blade shape, `tip` its height from 0 to 1.
function clump() {
  const r = rng(5),
    pos: number[] = [],
    nor: number[] = [],
    tip: number[] = [],
    index: number[] = []
  for (let k = 0; k < 11; k++) {
    const a = r() * 6.28,
      d = Math.sqrt(r()) * 0.27,
      face = r() * 6.28,
      h = 0.55 + r() * 0.5,
      bow = 0.16 + r() * 0.4,
      w = 0.012 + r() * 0.011,
      base = pos.length / 3
    for (let j = 0; j < 3; j++) {
      const f = j / 2,
        out = bow * f * f * h
      for (const s of j === 2 ? [0] : [-1, 1]) {
        pos.push(
          Math.cos(a) * d + Math.cos(face) * out - Math.sin(face) * s * w * (1 - f * 0.35),
          h * f * (1 - bow * 0.25 * f),
          Math.sin(a) * d + Math.sin(face) * out + Math.cos(face) * s * w * (1 - f * 0.35),
        )
        // Blades share the light of the ground, with a little roundness.
        nor.push(-Math.sin(face) * s * 0.4, 1, Math.cos(face) * s * 0.4)
        tip.push(f, -Math.sin(face) * s, Math.cos(face) * s)
      }
    }
    index.push(base, base + 1, base + 2, base + 2, base + 1, base + 3, base + 2, base + 3, base + 4)
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3))
  g.setAttribute('tip', new T.Float32BufferAttribute(tip, 3))
  g.setAttribute('color', new T.Float32BufferAttribute(new Array(pos.length).fill(1), 3))
  g.setIndex(index)
  return g
}
function bladeSkin(reach: number) {
  const m = skin({ rough: 0.78, side: T.DoubleSide }),
    base = m.onBeforeCompile,
    key = m.customProgramCacheKey
  m.customProgramCacheKey = () => 'blade' + reach + key()
  m.onBeforeCompile = (s, r) => {
    base.call(m, s, r)
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 tip; varying float vTip;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vTip = tip.x;
        vec3 root = instanceMatrix[3].xyz; float away = distance(root, eye), seed = fract(root.x * 7.13 + root.z * 3.71);
        // Blades get wider with distance and shrink into the ground at the rim. They make room for the lens.
        transformed.xz += tip.yz * (1. - tip.x) * min(.05, away * .0009);
        float grow = (1. - smoothstep(${(reach * 0.6).toFixed(1)}, ${reach.toFixed(1)}, away + seed * 7.)) * smoothstep(.5, 2.2, away);
        transformed *= grow;`,
      )
      .replace(
        '#include <project_vertex>',
        `{
          float gust = sin(tide * 1.1 - root.x * .16 - root.z * .11) * .5 + .5;
          gust = gust * gust * .5 + .14 * sin(tide * 4.3 + root.x * 1.7 + seed * 6.) + .12;
          float k = vTip * vTip * grow * length(instanceMatrix[1].xyz) * gust;
          transformed += (inverse(mat3(instanceMatrix)) * vec3(k * .42, -k * .1, k * .24));
        }
        #include <project_vertex>`,
      )
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vTip;')
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        diffuseColor.rgb *= mix(vec3(.5, .5, .42), vec3(1.28, 1.24, 1.02), vTip);`,
      )
      .replace(
        '#include <normal_fragment_begin>',
        '#include <normal_fragment_begin>\nnormal = normalize(vNormal);',
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        #if NUM_DIR_LIGHTS > 0
          float through = max(0., dot(-normalize(vViewPosition), directionalLights[0].direction));
          totalEmissiveRadiance += diffuseColor.rgb * vTip * (.04 + .6 * through * through * through) * sun;
        #endif`,
      )
  }
  return m
}
type Tile = { mesh: T.InstancedMesh; n: number; x: number; z: number }
export class Meadow {
  private shape = clump()
  private tiles = new Map<string, Tile | null>()
  private spare: T.InstancedMesh[] = []
  private max: number
  private reach: number
  private paint: T.Material
  constructor(readonly w: World) {
    const tier = w.pipe.tier
    this.reach = range[tier]
    this.max = Math.round(size * size * density[tier])
    this.paint = bladeSkin(this.reach)
    w.controller.signal.addEventListener('abort', () => this.shape.dispose())
  }
  private sow(i: number, j: number): Tile | null {
    const x0 = i * size,
      z0 = j * size,
      d = size / steps,
      n = steps + 1,
      high = new Float32Array(n * n),
      lush = new Float32Array(n * n),
      tint: T.Color[] = []
    let any = 0
    for (let b = 0, k = 0; b < n; b++)
      for (let a = 0; a < n; a++, k++) {
        const x = x0 + a * d,
          z = z0 + b * d,
          y = (high[k] = floor(x, z))
        tint.push(new T.Color(0))
        if (y < 0.7) continue
        const s = patch(x, z, y, Math.hypot(floor(x + 1, z) - y, floor(x, z + 1) - y))
        lush[k] = s.turf * (1 - s.rock)
        tint[k].setHex(s.color)
        any = Math.max(any, lush[k])
      }
    if (any < 0.2) return null
    const wild = isleAt(x0 + size / 2, z0 + size / 2)?.look === 'jungle',
      r = rng((Math.imul(i, 7349) + Math.imul(j, 9151)) >>> 0),
      mesh = this.spare.pop() ?? new T.InstancedMesh(this.shape, this.paint, this.max),
      m = new T.Matrix4(),
      q = new T.Quaternion(),
      e = new T.Euler(),
      v = new T.Vector3(),
      s = new T.Vector3(),
      c = new T.Color(),
      dry = new T.Color(0x9a9150),
      cramped = [0, size].some((a) => [0, size].some((b) => built(x0 + a, z0 + b)))
    let count = 0
    for (let k = 0; k < this.max; k++) {
      const a = r() * steps,
        b = r() * steps,
        luck = r(),
        spin = r() * 6.28,
        big = r(),
        i0 = Math.min(steps - 1, Math.floor(a)),
        j0 = Math.min(steps - 1, Math.floor(b)),
        f = a - i0,
        g = b - j0,
        o = j0 * n + i0,
        // The same two triangles per square as the ground.
        [p0, p1, p2, w1, w2] = f + g < 1 ? [o, o + 1, o + n, f, g] : [o + n + 1, o + n, o + 1, 1 - f, 1 - g],
        mix = (u: ArrayLike<number>) => u[p0] + (u[p1] - u[p0]) * w1 + (u[p2] - u[p0]) * w2,
        x = x0 + a * d,
        z = z0 + b * d,
        tuft = noise(x * 0.33, z * 0.33),
        keep = mix(lush) * (wild ? 0.25 + tuft * 0.95 : 0.5 + tuft * 0.8)
      if (keep < 0.18 + luck * 0.55 || (cramped && built(x, z) && luck > 0.25)) continue
      const tall =
        (0.3 + tuft * 0.5) * (0.65 + big * 0.6) * clamp(0.35 + mix(lush), 0.4, 1) * (wild ? 0.85 : 0.78)
      m.compose(
        v.set(x, mix(high) - 0.03, z),
        q.setFromEuler(e.set((r() - 0.5) * 0.3, spin, (r() - 0.5) * 0.3)),
        s.set(0.8 + big * 0.5, tall, 0.8 + big * 0.5),
      )
      mesh.setMatrixAt(count, m)
      c.copy(tint[p0]).lerp(tint[p1], w1)
      if (wild) c.lerp(dry.setHex(blend(0x3c5429, 0x6c7d42, tuft)), 0.75)
      else
        c.lerp(
          dry.setHex(blend(0x718048, 0xaa9f66, clamp(noise(x * 0.05 + 9, z * 0.05) * 1.6 - 0.5, 0, 1))),
          0.45,
        )
      mesh.setColorAt(count++, c.multiplyScalar(0.95 + luck * 0.4))
    }
    mesh.count = count
    mesh.instanceMatrix.needsUpdate = true
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    mesh.boundingSphere = new T.Sphere(
      new T.Vector3(x0 + size / 2, (Math.min(...high) + Math.max(...high)) / 2, z0 + size / 2),
      size * 0.75 + (Math.max(...high) - Math.min(...high)) / 2,
    )
    mesh.receiveShadow = true
    this.w.scene.add(mesh)
    return { mesh, n: count, x: x0 + size / 2, z: z0 + size / 2 }
  }
  update(eye: T.Vector3, below: boolean, rush = false) {
    const ci = Math.floor(eye.x / size),
      cj = Math.floor(eye.z / size),
      span = Math.ceil(this.reach / size),
      shown = !below && eye.y < 60
    let budget = rush ? 99 : 1
    if (shown)
      for (let ring = 0; ring <= span && budget > 0; ring++)
        for (let i = -ring; i <= ring && budget > 0; i++)
          for (let j = -ring; j <= ring && budget > 0; j++) {
            if (Math.max(Math.abs(i), Math.abs(j)) !== ring) continue
            const key = ci + i + ',' + (cj + j)
            if (this.tiles.has(key)) continue
            const t = this.sow(ci + i, cj + j)
            this.tiles.set(key, t)
            if (t) budget--
          }
    for (const [key, t] of this.tiles) {
      const [i, j] = key.split(',').map(Number),
        far = Math.max(Math.abs(i - ci), Math.abs(j - cj))
      if (far > span + 1) {
        if (t) {
          t.mesh.removeFromParent()
          this.spare.push(t.mesh)
        }
        this.tiles.delete(key)
      } else if (t) {
        const d = Math.max(0, Math.hypot(t.x - eye.x, t.z - eye.z) - size * 0.7)
        t.mesh.visible = shown && d < this.reach
        // Instances are in random order, so drawing fewer thins the meadow evenly.
        t.mesh.count = Math.round(t.n * clamp(1.15 - (d / this.reach) * 0.95, 0.25, 1))
      }
    }
  }
}
