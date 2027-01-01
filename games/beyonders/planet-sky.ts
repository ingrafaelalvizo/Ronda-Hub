// Sky bodies, weather, water and lava.
import * as T from 'three'
import type { Tier } from '../common/render'
import type { World } from '../common/stage'
import { planets, type PlanetId } from './data'
import type { Ground } from './ground'
import { heightGlsl } from './planet-terrain'
import { groundTextures } from './planet-textures'

const fog = () => T.UniformsUtils.clone(T.UniformsLib.fog) as Record<string, { value: unknown }>
type Body = {
  dir: [number, number, number]
  size: number
  color: number
  dark: number
  bands?: number
  ring?: number
  glow?: number
}
const bodies: Record<PlanetId, Body[]> = {
  solace: [
    { dir: [0.55, 0.42, -0.72], size: 0.34, color: 0xdfe8ef, dark: 0x9fb6c8, bands: 0.3, ring: 1 },
    { dir: [-0.75, 0.5, -0.5], size: 0.07, color: 0xf0ece0, dark: 0xb8b4a8 },
  ],
  kharat: [
    { dir: [0.18, 0.5, 0.62], size: 0.055, color: 0xffb070, dark: 0xff8040, glow: 1 },
    { dir: [-0.7, 0.35, -0.6], size: 0.16, color: 0xd9a07a, dark: 0xa86a4f, bands: 0.1 },
  ],
  veyra: [{ dir: [-0.5, 0.62, 0.6], size: 0.3, color: 0xcfe6c9, dark: 0x8fb59a, bands: 0.55 }],
  nerith: [],
  morrow: [{ dir: [-0.62, 0.4, 0.45], size: 0.42, color: 0xb04a2c, dark: 0x3a1410, bands: 0.25, ring: 1 }],
  hyoth: [
    { dir: [0.5, 0.5, -0.7], size: 0.24, color: 0xbfd6f0, dark: 0x5a76a8, bands: 0.4, ring: 1 },
    { dir: [0.05, 0.38, -0.92], size: 0.06, color: 0xe8eef8, dark: 0x8d9cb8 },
  ],
}
type Weather = {
  n: number
  box: number
  v: [number, number, number]
  size: number
  long: number
  color: number
  glow: number
  sway: number
  alpha: number
}
const weathers: Record<PlanetId, Weather[]> = {
  solace: [
    {
      n: 260,
      box: 34,
      v: [0.7, -0.12, 0.3],
      size: 0.028,
      long: 1,
      color: 0xfff6d0,
      glow: 0.5,
      sway: 0.5,
      alpha: 0.75,
    },
  ],
  kharat: [
    {
      n: 1500,
      box: 46,
      v: [9, -0.6, 4],
      size: 0.02,
      long: 10,
      color: 0xf3d3a0,
      glow: 0.1,
      sway: 0.5,
      alpha: 0.3,
    },
  ],
  veyra: [
    {
      n: 420,
      box: 36,
      v: [0.3, 0.1, 0.2],
      size: 0.035,
      long: 1,
      color: 0xa8ffcf,
      glow: 2.6,
      sway: 1.2,
      alpha: 0.9,
    },
  ],
  nerith: [
    {
      n: 3600,
      box: 34,
      v: [3, -21, 1.5],
      size: 0.011,
      long: 46,
      color: 0xcfe4ee,
      glow: 0.1,
      sway: 0,
      alpha: 0.3,
    },
  ],
  morrow: [
    {
      n: 700,
      box: 40,
      v: [1.4, 1.1, 0.6],
      size: 0.032,
      long: 1.6,
      color: 0xff7a2a,
      glow: 4,
      sway: 1.4,
      alpha: 1,
    },
    {
      n: 1100,
      box: 44,
      v: [1.2, -0.8, 0.5],
      size: 0.035,
      long: 1,
      color: 0x6a6062,
      glow: 0,
      sway: 0.8,
      alpha: 0.75,
    },
  ],
  hyoth: [
    {
      n: 3000,
      box: 40,
      v: [3.4, -2.2, 1.6],
      size: 0.026,
      long: 1.5,
      color: 0xf4faff,
      glow: 0.25,
      sway: 0.7,
      alpha: 0.85,
    },
  ],
}
const waters: Record<PlanetId, { deep: number; shallow: number; swell: number; clear: number }> = {
  solace: { deep: 0x1f5f78, shallow: 0x5fa59a, swell: 0.05, clear: 0.55 },
  kharat: { deep: 0, shallow: 0, swell: 0, clear: 1 },
  veyra: { deep: 0x1d4a3f, shallow: 0x4f8468, swell: 0.03, clear: 0.7 },
  nerith: { deep: 0x123a4a, shallow: 0x3f8f92, swell: 0.55, clear: 0.28 },
  morrow: { deep: 0, shallow: 0, swell: 0, clear: 1 },
  hyoth: { deep: 0, shallow: 0, swell: 0, clear: 1 },
}
// Small corrections to the shared sky colours so the ground stays readable.
const airs: Partial<Record<PlanetId, Partial<(typeof planets)['solace']['sky']>>> = {
  morrow: { top: 0x332630, horizon: 0xa56a50, clouds: 0, sun: 0xffb27a },
}
export class PlanetSky {
  root = new T.Group()
  private time = { value: 0 }
  private eye = { value: new T.Vector3() }
  private roof = { value: 0 } // 1 under a ceiling: nothing falls close to the eye
  private far = new T.Group()
  private bolt = 0
  private next = 9
  private covered = 0
  private check = 0
  private hemi: number

  constructor(
    readonly w: World,
    readonly g: Ground,
    height: T.DataTexture,
    tier: Tier,
  ) {
    const p = planets[g.id],
      s = { ...p.sky, ...airs[g.id] },
      sun = new T.Vector3(...p.light.dir).normalize()
    w.sky(s.horizon, s.fog, s.fog * (g.id === 'veyra' ? 0.03 : 0.1), {
      top: s.top,
      horizon: s.horizon,
      ground: s.ground,
      sun: s.sun,
      clouds: s.clouds,
      stars: s.stars,
      glow: g.id === 'nerith' ? 0.4 : 1,
      size: g.id === 'nerith' ? 0.001 : 0.045,
    })
    const ash = g.id === 'morrow'
    w.light.color.setHex(ash ? 0xffc39a : p.light.color)
    w.light.intensity = p.light.power * (ash ? 1.25 : 1)
    w.hemi.color.setHex(ash ? 0xa39aa8 : p.light.hemi)
    w.hemi.groundColor.setHex(ash ? 0x6e4a42 : p.light.ground)
    w.hemi.intensity = this.hemi = ash ? 1.9 : g.id === 'hyoth' ? 0.95 : 0.85
    w.relight(sun.x, sun.y, sun.z)
    for (const b of bodies[g.id]) this.far.add(this.body(b, sun, s.horizon))
    if (g.id === 'hyoth') this.far.add(this.aurora())
    if (ash) this.far.add(this.smoke(s.top, s.horizon))
    this.root.add(this.far)
    const density = tier === 'low' ? 0.35 : tier === 'medium' ? 0.6 : 1
    for (const q of weathers[g.id]) this.root.add(this.weather(q, density))
    if (g.water !== null) this.root.add(g.lava ? this.lava(height) : this.water(height, sun, s))
  }
  private body(b: Body, sun: T.Vector3, sky: number) {
    const m = new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: b.glow ? T.AdditiveBlending : T.NormalBlending,
      uniforms: {
        color: { value: new T.Color(b.color) },
        dark: { value: new T.Color(b.dark) },
        sky: { value: new T.Color(sky) },
        sun: { value: sun },
        info: { value: new T.Vector4(b.bands ?? 0, b.ring ?? 0, b.glow ?? 0, 0) },
        map: { value: groundTextures().soft },
      },
      vertexShader:
        'varying vec2 vUv; varying vec3 vDir; varying vec3 vX, vY, vZ; void main(){ vUv = uv * 2. - 1.; vDir = mat3(modelMatrix) * position + modelMatrix[3].xyz - cameraPosition; vX = normalize(modelMatrix[0].xyz); vY = normalize(modelMatrix[1].xyz); vZ = normalize(modelMatrix[2].xyz); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `varying vec2 vUv; varying vec3 vDir, vX, vY, vZ; uniform vec3 color, dark, sky, sun; uniform vec4 info; uniform sampler2D map;
        void main(){
          vec2 p = vUv * 2.2; float r = length(p);
          if (info.z > .5) { float d = smoothstep(.55, .42, r); gl_FragColor = vec4(mix(color, vec3(1.), d * .8) * (d * 6. + pow(max(0., 1. - r / 2.2), 3.) * .7), 1.); return; }
          vec3 n = vec3(p, sqrt(max(0., 1. - r * r))), w = n.x * vX + n.y * vY + n.z * vZ;
          float aa = fwidth(r), body = 1. - smoothstep(1. - aa * 1.5, 1., r);
          vec2 q = vec2(atan(n.x, n.z) * .5, n.y);
          vec4 a = texture2D(map, q * vec2(.35, .8) + info.x), b = texture2D(map, vec2(q.x * .2 + a.b * .1, q.y * 2.4));
          float tone = mix(a.b, b.b * .7 + .5 * fract(q.y * 3.1), info.x);
          float lit = smoothstep(-.15, .7, dot(w, sun));
          vec3 c = mix(dark, color, smoothstep(.25, .7, tone)) * (.12 + lit);
          float alpha = body * mix(.35, .95, lit);
          if (info.y > .5) {
            vec2 e = vec2(p.x * .94 + p.y * .34, (p.y * .94 - p.x * .34) * 4.2); float d = length(e), band = smoothstep(1.32, 1.4, d) * (1. - smoothstep(2., 2.08, d));
            float line = band * (.35 + .65 * texture2D(map, vec2(d * .55, .3)).b) * .75; bool front = p.y * .94 - p.x * .34 < 0.;
            if (front || r > 1.) { c = mix(c, color * .95, line); alpha = max(alpha, line); }
          }
          float up = normalize(vDir).y; c = mix(c, sky, .28 + .5 * (1. - smoothstep(0., .35, up)));
          gl_FragColor = vec4(c, alpha * smoothstep(-.02, .12, up));
        }`,
    })
    const mesh = new T.Mesh(new T.PlaneGeometry(2.2, 2.2), m),
      d = new T.Vector3(...b.dir).normalize()
    mesh.position.copy(d).multiplyScalar(3000)
    mesh.scale.setScalar(b.size * 3000 * (b.ring ? 1 : 1))
    mesh.lookAt(0, 0, 0)
    mesh.renderOrder = -20
    mesh.frustumCulled = false
    return mesh
  }
  // Banks of smoke, lit from below by the lava.
  private smoke(top: number, horizon: number) {
    const m = new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: T.BackSide,
      uniforms: {
        time: this.time,
        map: { value: groundTextures().soft },
        top: { value: new T.Color(top) },
        horizon: { value: new T.Color(horizon) },
      },
      vertexShader:
        'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `varying vec3 d; uniform float time; uniform sampler2D map; uniform vec3 top, horizon;
        void main(){
          vec3 n = normalize(d); vec2 p = n.xz / (n.y + .16) * .16 + time * .0006;
          float a = texture2D(map, p).b, b = texture2D(map, p * 2.7 + a * .12 - time * .0009).b, c = texture2D(map, p * 7.1 + b * .1).b;
          float thick = a * .6 + b * .3 + c * .14, body = smoothstep(.42, .66, thick);
          float under = smoothstep(.78, .46, thick) * (1. - smoothstep(0., .5, n.y));
          vec3 col = mix(top * .55 + vec3(.012, .009, .01), horizon * 1.25 + vec3(.1, .02, 0.), under * .85);
          gl_FragColor = vec4(col, body * smoothstep(.02, .16, n.y) * .92);
        }`,
    })
    const mesh = new T.Mesh(new T.SphereGeometry(3100, 32, 12, 0, Math.PI * 2, 0, Math.PI / 2), m)
    mesh.renderOrder = -18
    mesh.frustumCulled = false
    return mesh
  }
  private aurora() {
    const g = new T.CylinderGeometry(2600, 2900, 1500, 64, 1, true, 2.2, 3.4)
    const m = new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: T.BackSide,
      blending: T.AdditiveBlending,
      uniforms: { time: this.time, map: { value: groundTextures().soft } },
      vertexShader:
        'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `varying vec2 vUv; uniform float time; uniform sampler2D map;
        void main(){
          vec3 c = vec3(0.);
          for (int i = 0; i < 3; i++) {
            float k = float(i), x = vUv.x * (2.2 + k * .7) + k * .37 + time * .0025 * (1. + k);
            float fold = texture2D(map, vec2(x * .45, .1 + k * .3 + time * .0015)).b, rays = texture2D(map, vec2(x * 7., k * .3)).b;
            float low = .2 + k * .13 + sin(x * 5.3 + time * .03 + k * 2.) * .07 + sin(x * 13. - time * .02) * .028 + (fold - .5) * .1, y = vUv.y - low;
            float v = smoothstep(0., .09, y) * exp(-max(0., y) * (5. - k)) * (.35 + rays * 1.1) * smoothstep(.34, .6, texture2D(map, vec2(x * .16 + .2, k * .31 + time * .0012)).b + .06);
            c += mix(vec3(.15, 1., .55), vec3(.45, .25, 1.), smoothstep(.05, .45, y)) * v * (.75 - k * .15);
          }
          gl_FragColor = vec4(c * smoothstep(0., .1, vUv.x) * smoothstep(1., .9, vUv.x) * .8, 1.);
        }`,
    })
    const mesh = new T.Mesh(g, m)
    mesh.position.y = 1150
    mesh.renderOrder = -19
    mesh.frustumCulled = false
    return mesh
  }
  private weather(q: Weather, density: number) {
    const g = new T.InstancedBufferGeometry(),
      n = Math.round(q.n * density),
      seed = new Float32Array(n * 4)
    for (let i = 0; i < seed.length; i++) seed[i] = Math.random()
    g.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3))
    g.setIndex([0, 1, 2, 0, 2, 3])
    g.setAttribute('seed', new T.InstancedBufferAttribute(seed, 4))
    g.instanceCount = n
    const m = new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      uniforms: {
        time: this.time,
        eye: this.eye,
        roof: this.roof,
        box: { value: q.box },
        v: { value: new T.Vector3(...q.v) },
        size: { value: new T.Vector4(q.size, q.long, q.sway, q.alpha) },
        color: { value: new T.Color(q.color).multiplyScalar(1 + q.glow) },
      },
      vertexShader: `attribute vec4 seed; uniform float time, box, roof; uniform vec3 eye, v; uniform vec4 size; varying vec2 vUv; varying float vA;
        void main(){
          vec3 p = seed.xyz * box + v * time * (.75 + seed.w * .5);
          p += vec3(sin(time * .9 + seed.w * 40.), sin(time * .6 + seed.x * 40.) * .5, cos(time * .8 + seed.y * 40.)) * size.z * .6;
          p = mod(p - eye + box * .5, box) - box * .5;
          float d = length(p); vA = size.w * (1. - smoothstep(box * .34, box * .5, d)) * smoothstep(.3, 1.4, d);
          if (roof > .01) vA *= smoothstep(7., 12., d) * (1. - roof) + (1. - roof) * .0;
          vec3 dir = normalize(v), look = normalize(p), right = normalize(cross(look, dir)), up = size.y > 3. ? dir : normalize(cross(right, look));
          float s = size.x * (.6 + seed.w * .8);
          vec3 at = eye + p + right * position.x * s + up * position.y * s * size.y;
          vUv = position.xy; gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.);
          if (vA < .01) gl_Position = vec4(2., 2., 2., 1.);
        }`,
      fragmentShader:
        'uniform vec3 color; varying vec2 vUv; varying float vA; void main(){ float a = 1. - smoothstep(.25, 1., length(vUv)); gl_FragColor = vec4(color, a * vA); }',
    })
    const mesh = new T.Mesh(g, m)
    mesh.frustumCulled = false
    mesh.renderOrder = 30
    return mesh
  }
  // Rings around the eye: dense close by, a kilometre wide at the rim.
  private disc(reach: number) {
    const g = new T.BufferGeometry(),
      rings = 46,
      spokes = 72,
      pos: number[] = [],
      index: number[] = []
    for (let j = 0; j <= rings; j++)
      for (let i = 0; i < spokes; i++) {
        const r = ((Math.exp((j / rings) * 5.4) - 1) / (Math.exp(5.4) - 1)) * reach + j * 0.35,
          a = ((i + (j % 2) * 0.5) / spokes) * 6.28319
        pos.push(Math.cos(a) * r, 0, Math.sin(a) * r)
      }
    for (let j = 0; j < rings; j++)
      for (let i = 0; i < spokes; i++) {
        const k = (i + 1) % spokes,
          a = j * spokes + i,
          b = j * spokes + k,
          c = a + spokes,
          d = b + spokes
        if (j % 2) index.push(a, b, d, a, d, c)
        else index.push(a, b, c, b, d, c)
      }
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
    g.setIndex(index)
    return g
  }
  private water(height: T.DataTexture, sun: T.Vector3, s: { top: number; horizon: number; sun: number }) {
    const q = waters[this.g.id]
    const m = new T.ShaderMaterial({
      transparent: true,
      fog: true,
      side: T.DoubleSide,
      uniforms: {
        ...fog(),
        heightMap: { value: height },
        map: { value: groundTextures().soft },
        time: this.time,
        eye: this.eye,
        sun: { value: sun },
        deep: { value: new T.Color(q.deep) },
        shallow: { value: new T.Color(q.shallow) },
        top: { value: new T.Color(s.top) },
        horizon: { value: new T.Color(s.horizon) },
        glint: { value: new T.Color(s.sun).multiplyScalar(planets[this.g.id].light.power) },
        info: { value: new T.Vector4(this.g.water!, q.swell, q.clear, 0) },
      },
      vertexShader: `uniform vec3 eye; uniform vec4 info; uniform float time; varying vec3 vWorld; varying float vDepth, vCrest; varying vec3 vN;
        #include <fog_pars_vertex>
        ${heightGlsl}
        void main(){
          vec2 p = position.xz + floor(eye.xz / 4.) * 4.; float d = length(position.xz);
          vDepth = max(abs(p.x), abs(p.y)) < 1278. ? info.x - heightAt(p) : 30.;
          float amp = info.y * smoothstep(.3, 5., vDepth) * (1. - smoothstep(180., 620., d)), y = 0.; vec2 g = vec2(0.);
          vec2 k[4]; k[0] = vec2(.11, .05); k[1] = vec2(-.07, .17); k[2] = vec2(.31, -.19); k[3] = vec2(.24, .42);
          for (int i = 0; i < 4; i++) { float l = length(k[i]), a = amp * (i < 2 ? 1. : .3), ph = dot(k[i], p) + time * sqrt(9.8 * l); y += sin(ph) * a; g += k[i] * cos(ph) * a; }
          vN = vec3(-g.x, 1., -g.y); vCrest = amp > .1 ? y / amp : 0.;
          vWorld = vec3(p.x, info.x + y, p.y);
          vec4 mvPosition = viewMatrix * vec4(vWorld, 1.); gl_Position = projectionMatrix * mvPosition;
          #include <fog_vertex>
        }`,
      fragmentShader: `uniform sampler2D map; uniform vec3 eye, sun, deep, shallow, top, horizon, glint; uniform vec4 info; uniform float time; varying vec3 vWorld, vN; varying float vCrest;
        #include <common>
        #include <fog_pars_fragment>
        ${heightGlsl}
        void main(){
          vec2 p = vWorld.xz; vec3 view = cameraPosition - vWorld; float dist = length(view); view /= dist;
          float depth = max(abs(p.x), abs(p.y)) < 1278. ? vWorld.y - heightAt(p) : 30.;
          vec4 a = texture2D(map, p * .09 + vec2(time * .021, time * .013)), b = texture2D(map, p.yx * .031 - vec2(time * .011, -time * .017)), c = texture2D(map, p * .43 + vec2(-time * .05, time * .04));
          float fine = 1. - smoothstep(20., 90., dist);
          vec2 w = (a.xy + b.xy - 1.) * mix(.5, .16, smoothstep(60., 500., dist)) + (c.xy - .5) * .35 * fine;
          vec3 n = normalize(normalize(vN) + vec3(w.x, 0., w.y)); bool below = !gl_FrontFacing && cameraPosition.y < vWorld.y; if (below) n = -n;
          float f = .03 + .97 * pow(1. - max(0., dot(n, view)), 5.); vec3 r = reflect(-view, n);
          vec3 sky = mix(horizon, top, pow(clamp(r.y, 0., 1.), .55));
          float thick = depth / max(.25, abs(view.y) * .8 + .2), body = 1. - exp(-max(0., thick) * info.z);
          vec3 col = mix(shallow, deep, body) * (.5 + .5 * max(0., dot(n, sun)) ) * (.75 + .5 * dot(horizon, vec3(.33)));
          col += shallow * max(0., vCrest) * .25 * info.y;
          col = mix(col, sky, f * (below ? .2 : .85));
          float spec = pow(max(0., dot(r, sun)), mix(420., 90., smoothstep(30., 400., dist))); col += glint * spec * 1.6;
          // Foam: a broken edge on the shore and streaks on crests
          float lace = a.b * .6 + c.b * .5, edge = 1. - smoothstep(0., .5 + .25 * sin(time * .8 + b.b * 12.), depth);
          float surf = (1. - smoothstep(.4, 2.4, depth)) * smoothstep(.72, 1., sin(depth * 4.5 + time * 1.1 + b.b * 7.)) * .6;
          float foam = max(smoothstep(.45, .7, lace * .6 + edge * .6), surf * smoothstep(.4, .7, lace)) * step(-.3, depth) * step(depth, 3.);
          foam = max(foam, smoothstep(.75, 1.9, vCrest + lace * 1.1 - .4) * smoothstep(.1, .5, info.y) * smoothstep(.5, .75, lace) * .9);
          col = mix(col, vec3(.86, .92, .94) * (.55 + .6 * dot(horizon, vec3(.33))), foam * .85);
          float alpha = clamp(max(body * 1.15, max(f, foam)), 0., 1.) * smoothstep(-.02, .12, depth);
          gl_FragColor = vec4(col, alpha);
          #include <fog_fragment>
        }`,
    })
    const mesh = new T.Mesh(this.disc(2300), m)
    mesh.frustumCulled = false
    mesh.renderOrder = 5
    return mesh
  }
  private lava(height: T.DataTexture) {
    const m = new T.ShaderMaterial({
      fog: true,
      uniforms: {
        ...fog(),
        heightMap: { value: height },
        map: { value: groundTextures().rock },
        soft: { value: groundTextures().soft },
        time: this.time,
        eye: this.eye,
        level: { value: this.g.water! },
      },
      vertexShader: `uniform vec3 eye; uniform float level; varying vec3 vWorld;
        #include <fog_pars_vertex>
        void main(){ vWorld = vec3(position.x + eye.x, level, position.z + eye.z); vec4 mvPosition = viewMatrix * vec4(vWorld, 1.); gl_Position = projectionMatrix * mvPosition;
          #include <fog_vertex>
        }`,
      fragmentShader: `uniform sampler2D map, soft; uniform float time; varying vec3 vWorld;
        #include <common>
        #include <fog_pars_fragment>
        ${heightGlsl}
        void main(){
          vec2 p = vWorld.xz; float d = distance(cameraPosition, vWorld), depth = max(abs(p.x), abs(p.y)) < 1278. ? vWorld.y - heightAt(p) : 9.;
          vec2 flow = (texture2D(soft, p * .006).xy - .5) * 2.; float t1 = fract(time * .03), t2 = fract(time * .03 + .5);
          vec4 a = mix(texture2D(map, p * .017 + flow * t1), texture2D(map, p * .017 + .37 + flow * t2), abs(t1 * 2. - 1.));
          vec4 b = mix(texture2D(map, p * .058 + flow * t1 * 1.4), texture2D(map, p * .058 + .61 + flow * t2 * 1.4), abs(t1 * 2. - 1.));
          float n = texture2D(soft, p * .013 + time * .003).b;
          float crust = smoothstep(.34, .62, a.b * .6 + b.b * .3 + n * .3 - .08) * smoothstep(0., 1.6, depth);
          float heat = (1. - crust) * (.75 + .25 * sin(time * 1.3 + n * 30.)) + (1. - smoothstep(0., 1.1, depth)) * .5;
          vec3 col = mix(vec3(.9, .07, .008), vec3(1., .46, .07), smoothstep(.25, .95, heat)) * heat * 3.6;
          col += vec3(.035, .026, .026) * crust * (.6 + b.a);
          gl_FragColor = vec4(col, 1.);
          #include <fog_fragment>
        }`,
    })
    const mesh = new T.Mesh(this.disc(2300), m)
    mesh.frustumCulled = false
    mesh.renderOrder = 21
    return mesh
  }
  update(dt: number, t: number, eye: T.Vector3) {
    this.time.value = t
    this.eye.value.copy(eye)
    this.far.position.copy(eye)
    if ((this.check -= dt) < 0) {
      this.check = 0.3
      this.covered = this.g.ray(eye.x, eye.y, eye.z, 0, 1, 0, 26) < 25.5 ? 1 : 0
    }
    this.roof.value += (this.covered - this.roof.value) * Math.min(1, dt * 5)
    if (this.g.id === 'nerith' && !this.w.props.reducedMotion) {
      if ((this.next -= dt) < 0) {
        this.next = 7 + Math.random() * 16
        this.bolt = 1
      }
      this.bolt = Math.max(0, this.bolt - dt * 2.4)
      const k = this.bolt * (0.6 + 0.4 * Math.sin(t * 60))
      this.w.hemi.intensity = this.hemi * (1 + Math.max(0, k) * 2.2)
    }
  }
  dispose() {
    this.root.traverse((o) => {
      if (!(o instanceof T.Mesh)) return
      o.geometry.dispose()
      ;(o.material as T.Material).dispose()
    })
    this.root.removeFromParent()
  }
}
