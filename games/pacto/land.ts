import * as T from 'three'
import type { World } from '../common/stage'
import { rng } from '../common/net'
import { Flock, climate, toyMaterial } from './kit'
import { prop, type Prop } from './models'
import { pitch, side, span } from './shared'

const smooth = (a: number, b: number, v: number) => {
  const f = Math.min(1, Math.max(0, (v - a) / (b - a)))
  return f * f * (3 - 2 * f)
}
const hash = (x: number, z: number) => {
  const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453
  return s - Math.floor(s)
}
function noise(x: number, z: number) {
  const i = Math.floor(x),
    j = Math.floor(z),
    f = x - i,
    g = z - j,
    u = f * f * (3 - 2 * f),
    v = g * g * (3 - 2 * g)
  return (
    (hash(i, j) * (1 - u) + hash(i + 1, j) * u) * (1 - v) +
    (hash(i, j + 1) * (1 - u) + hash(i + 1, j + 1) * u) * v
  )
}
export const waterLevel = -0.32
export const bend = (x: number) => Math.sin(x * 0.11) * 0.45 + Math.sin(x * 0.043 + 1) * 0.35
// Height of the ground. Towns stand on level land, hills close the valley.
export function ground(x: number, z: number, blocks = 4) {
  const r = Math.abs(z - bend(x)),
    a = Math.abs(z)
  if (r < 5.6) return -1.5 + 1.5 * smooth(3.4, 5.6, r)
  const nearest = Math.min(blocks - 1, Math.max(0, Math.round(x / span))) * span,
    lx = Math.abs(x - nearest)
  const wild = Math.max(smooth(10.2, 13, lx), smooth(28.5, 34, a)) * smooth(6, 9, a)
  const far = Math.max(smooth(32, 62, a), smooth(16, 44, lx) * smooth(7, 20, a))
  return (
    wild * noise(x * 0.16, z * 0.16) * 1.1 +
    far * (noise(x * 0.055 + 9, z * 0.055) * 9 + noise(x * 0.13, z * 0.13) * 2)
  )
}
export class Land {
  tiers = { value: new Float32Array(8) }
  private flocks: Flock[] = []
  sheep: { x: number; z: number; yaw: number; next: number; walk: number }[] = []
  constructor(
    w: World,
    readonly towns: number,
    toy: T.Material,
  ) {
    const blocks = Math.max(2, Math.ceil(towns / 2)),
      x0 = -62,
      x1 = (blocks - 1) * span + 62,
      nx = Math.round((x1 - x0) / 0.85),
      nz = 170,
      z1 = 72
    const g = new T.PlaneGeometry(x1 - x0, z1 * 2, nx, nz).rotateX(-Math.PI / 2)
    g.translate((x0 + x1) / 2, 0, 0)
    const p = g.attributes.position
    for (let i = 0; i < p.count; i++) p.setY(i, ground(p.getX(i), p.getZ(i), blocks))
    g.computeVertexNormals()
    const m = new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92 })
    m.customProgramCacheKey = () => 'river-land'
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, {
        snow: climate.snow,
        wet: climate.wet,
        leafTone: climate.leaf,
        towns: { value: towns },
        tiers: this.tiers,
      })
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vAt; varying vec3 vN;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt = position; vN = normal;')
      s.fragmentShader = s.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
          varying vec3 vAt; varying vec3 vN; uniform float snow; uniform float wet; uniform vec3 leafTone; uniform float towns; uniform float tiers[8];
          float h2(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
          float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h2(i), h2(i + vec2(1,0)), f.x), mix(h2(i + vec2(0,1)), h2(i + vec2(1)), f.x), f.y); }
          vec2 cobble(vec2 p){ vec2 i = floor(p), f = fract(p); float d = 9., e = 9.; float id = 0.;
            for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(x, y); vec2 o = vec2(h2(i + g), h2(i + g + 7.3)) * .7 + .15;
              float l = length(g + o - f); if (l < d) { e = d; d = l; id = h2(i + g + 3.1); } else e = min(e, l); }
            return vec2(e - d, id); }`,
        )
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
          vec2 q = vAt.xz; float broad = n2(q * .22), fine = n2(q * 2.3), blade = n2(q * 11.);
          vec3 grass = mix(vec3(.105, .215, .065), vec3(.215, .315, .09), broad * .75 + fine * .25);
          grass *= leafTone * (.86 + .28 * blade);
          vec3 rock = mix(vec3(.3, .28, .25), vec3(.42, .39, .34), fine);
          vec3 c = mix(grass, rock, smoothstep(.86, .72, vN.y) * step(5., abs(q.y)));
          float bank = smoothstep(.12, -.12, vAt.y - fine * .06);
          c = mix(c, mix(vec3(.62, .48, .28), vec3(.72, .59, .37), blade), smoothstep(6.6, 5.7, abs(q.y) + fine * .5) * .85);
          c = mix(c, vec3(.16, .17, .12), smoothstep(-.3, -1.1, vAt.y));
          float k = clamp(floor(q.x / ${span}. + .5), 0., ceil(towns / 2.) - 1.), s = step(0., q.y), id = k * 2. + s;
          vec2 l = vec2(q.x - k * ${span}., abs(q.y) - 8.5);
          float rows = id < towns ? 3. + tiers[int(id)] : 0.;
          float paved = 0.;
          if (rows > 0.) {
            float ex = 2.5 * ${pitch.toFixed(2)}, ez = (rows - .5) * ${pitch.toFixed(2)};
            vec2 cell = abs(fract(l / ${pitch.toFixed(2)}) - .5) * ${pitch.toFixed(2)};
            float inside = step(abs(l.x), ex + .4) * step(-${(pitch / 2).toFixed(2)} - .4, l.y) * step(l.y, ez + .4);
            float street = max(smoothstep(.42, .32, cell.x), smoothstep(.42, .32, cell.y));
            street = max(street * inside, smoothstep(.5, .4, abs(abs(l.x) - ex)) * step(-${(pitch / 2).toFixed(2)} - .4, l.y) * step(l.y, ez + .4));
            street = max(street, smoothstep(.72, .6, abs(l.y + 2.05)) * step(abs(l.x), 12.6));
            float yard = inside * (1. - street);
            c = mix(c, mix(c, vec3(.33, .25, .14), .3 + .35 * fine), yard * .8);
            paved = street;
          } else paved = smoothstep(.6, .5, abs(abs(q.y) - 6.45)) * step(abs(l.x), 13.) * .0;
          if (paved > 0.) {
            vec2 b = cobble(q * 2.9);
            vec3 stone = mix(vec3(.36, .3, .23), vec3(.5, .43, .34), b.y) * smoothstep(.02, .16, b.x) + vec3(.17, .14, .08) * (1. - smoothstep(.02, .16, b.x));
            c = mix(c, stone, paved * .92);
          }
          c *= 1. - .28 * wet;
          float drift = smoothstep(.62, .82, vN.y) * (1. - paved * .55) * smoothstep(-.2, .05, vAt.y);
          c = mix(c, vec3(.86, .9, .97) * (.94 + .06 * blade), snow * drift * smoothstep(.1, .5, snow + fine * .4));
          diffuseColor.rgb = c;`,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, .45, wet * .7);',
        )
    }
    const land = w.mesh(w.scene, g, m)
    land.castShadow = false
    this.river(w, x0, x1)
    this.plant(w, toy, x0, x1, blocks)
  }
  private river(w: World, x0: number, x1: number) {
    const g = new T.PlaneGeometry(x1 - x0, 12.4, 1, 1).rotateX(-Math.PI / 2)
    g.translate((x0 + x1) / 2, waterLevel, 0)
    const m = new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.12, metalness: 0.05 })
    m.customProgramCacheKey = () => 'river-water'
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, { toyTime: climate.time, snow: climate.snow, night: climate.night })
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vAt;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt = position;')
      s.fragmentShader = s.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
          varying vec3 vAt; uniform float toyTime; uniform float snow; uniform float night;
          float h2(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
          float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h2(i), h2(i + vec2(1,0)), f.x), mix(h2(i + vec2(0,1)), h2(i + vec2(1)), f.x), f.y); }
          float wave(vec2 p){ return n2(p * vec2(.55, 1.5) - vec2(toyTime * .75, toyTime * .1)) * .6 + n2(p * vec2(1.7, 3.6) - vec2(toyTime * 1.35, -toyTime * .22)) * .3 + n2(p * 6. - vec2(toyTime * 1.9, 0.)) * .1; }`,
        )
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
          float mid = sin(vAt.x * .11) * .45 + sin(vAt.x * .043 + 1.) * .35;
          float off = abs(vAt.z - mid), wv = wave(vAt.xz);
          vec3 c = mix(vec3(.035, .2, .27), vec3(.13, .46, .45), smoothstep(1.2, 5.1, off + wv * .7));
          c += vec3(.12, .2, .2) * smoothstep(.62, .8, wv);
          float foam = smoothstep(.0, .16, sin((off - 5.05) * 7. + toyTime * 1.3 + wv * 5.) * .5 + .5 - (5.45 - off) * 1.7) * smoothstep(4.5, 5.2, off);
          float streak = smoothstep(.73, .8, n2(vAt.xz * vec2(.7, 5.) - vec2(toyTime * 1.1, 0.))) * .34;
          float crest = clamp(max(foam, streak), 0., 1.);
          c = mix(c, vec3(.85, .95, .95), crest);
          c = mix(c, vec3(.66, .78, .84), snow * (.25 + .5 * smoothstep(3.4, 5.4, off)));
          diffuseColor.rgb = c;`,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `#include <normal_fragment_maps>
          float e = .09; float a0 = wave(vAt.xz);
          vec3 bump = vec3(a0 - wave(vAt.xz + vec2(e, 0.)), .28, a0 - wave(vAt.xz + vec2(0., e)));
          normal = normalize((viewMatrix * vec4(normalize(bump), 0.)).xyz);`,
        )
    }
    const water = w.mesh(w.scene, g, m)
    water.castShadow = false
  }
  private plant(w: World, toy: T.Material, x0: number, x1: number, blocks: number) {
    const roll = rng(77)
    const flock = (name: Prop, max: number, shadow = true) => {
      const f = new Flock(w, prop(name), toy, max, shadow)
      f.begin()
      this.flocks.push(f)
      return f
    }
    const oak = flock('oak', 340),
      pine = flock('pine', 420),
      rock = flock('rock', 120),
      tuft = flock('tuft', 700, false),
      reed = flock('reed', 160, false)
    const clear = (x: number, z: number, gap: number) => {
      const k = Math.round(x / span),
        id = k * 2 + (z > 0 ? 1 : 0)
      if (k < 0 || id >= this.towns) return Math.abs(z) > 7
      return Math.abs(x - k * span) > 9.3 + gap || Math.abs(z) > 28.4 + gap
    }
    for (let i = 0; i < 2600; i++) {
      const x = x0 + 4 + roll() * (x1 - x0 - 8),
        z = (roll() * 2 - 1) * 66,
        a = Math.abs(z)
      if (a < 7.6 || !clear(x, z, 0.9)) continue
      // Groves with open meadows between them
      const grove = noise(x * 0.09 + 3, z * 0.09)
      const y = ground(x, z, blocks)
      const lx = Math.abs(x - Math.min(blocks - 1, Math.max(0, Math.round(x / span))) * span)
      // Keep the view over the back of each town low.
      const open = lx < 11 && a > 27 && a < 47
      if (grove > 0.45 && !open) {
        const size = 0.75 + roll() * 0.7
        if (y > 3.4 || noise(x * 0.05, z * 0.05 + 40) > 0.6)
          pine.put(x, y - 0.05, z, roll() * 6, size * 1.05, size * (1 + roll() * 0.3))
        else oak.put(x, y - 0.05, z, roll() * 6, size * 0.85, size * (0.8 + roll() * 0.25))
      } else if (roll() < 0.05) rock.put(x, y, z, roll() * 6, 0.6 + roll() * 0.9)
      else if (roll() < 0.6) tuft.put(x, y, z, roll() * 6, 0.8 + roll() * 0.7)
      else if (this.sheep.length < 26 && a < 46 && a > 9 && lx > 11)
        this.sheep.push({ x, z, yaw: roll() * 6, next: roll() * 6, walk: 0 })
    }
    for (let i = 0; i < 150; i++) {
      const x = x0 + roll() * (x1 - x0),
        s = roll() < 0.5 ? -1 : 1
      if (Math.abs(x - Math.round(x / span) * span) < 9.5 && roll() < 0.7) continue
      reed.put(x, -0.35, bend(x) + s * (5 + roll() * 0.45), roll() * 6, 0.7 + roll() * 0.5)
    }
    for (let id = 0; id < this.towns; id++)
      for (const dx of [-11.2, 11.2]) {
        // Two old trees frame each town
        const x = Math.floor(id / 2) * span + dx,
          z = side(id) * (12 + roll() * 10)
        oak.put(x, ground(x, z, blocks), z, roll() * 6, 0.85, 0.85)
      }
    this.flocks.forEach((f) => f.end())
  }
}
export { toyMaterial }
