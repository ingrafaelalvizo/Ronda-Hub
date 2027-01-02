// Pictures for deep space. Planets and nebulae are painted once into textures, so a huge world costs one quad per frame.
import * as T from 'three'
import { rng } from '../common/net'
import type { Biome, PlanetId } from './data'

// Random values come from a small table: compiling the same noise as pure math took the graphics driver half a minute.
// Each texel holds four neighbors, so one smooth sample needs two reads.
let table: T.Data3DTexture | undefined
function lattice() {
  if (table) return table
  const n = 64,
    r = rng(90210),
    v = new Uint8Array(n * n * n).map(() => Math.floor(r() * 256)),
    at = (x: number, y: number, z: number) => v[(x & 63) + (y & 63) * n + z * n * n],
    d = new Uint8Array(n * n * n * 4)
  for (let z = 0, i = 0; z < n; z++)
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        d[i++] = at(x, y, z)
        d[i++] = at(x + 1, y, z)
        d[i++] = at(x, y + 1, z)
        d[i++] = at(x + 1, y + 1, z)
      }
  table = new T.Data3DTexture(d, n, n, n)
  table.needsUpdate = true
  return table
}
const noise = /* glsl */ `
precision highp sampler3D; uniform sampler3D lattice;
float h3(vec3 p){ p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float n3(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f); ivec3 c = ivec3(i) & 63;
  vec4 v = mix(texelFetch(lattice, c, 0), texelFetch(lattice, ivec3(c.xy, (c.z + 1) & 63), 0), f.z);
  vec2 w = mix(v.xz, v.yw, f.x); return mix(w.x, w.y, f.y); }
float fbm(vec3 p){ float s = 0., a = .5; for (int i = 0; i < 7; i++) { s += a * n3(p); p = p * 2.03 + 11.7; a *= .5; } return s; }
float ridge(vec3 p){ float s = 0., a = .5; for (int i = 0; i < 6; i++) { s += a * (1. - abs(n3(p) * 2. - 1.)); p = p * 2.1 + 5.3; a *= .5; } return s; }`
const vert = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`

// Land below 0, cloud cover, colors from deep to peak, air color and a hint of city lights or lava.
const faces: Record<
  Biome,
  {
    kind: number
    sea: number
    clouds: number
    c: [number, number, number, number]
    air: number
    night: number
    seed: number
  }
> = {
  meadow: {
    kind: 0,
    sea: 0.5,
    clouds: 0.62,
    c: [0x0b2f63, 0x2f6b3a, 0x8a8a4c, 0xe9eef0],
    air: 0x6fb4ff,
    night: 0xffc873,
    seed: 3.1,
  },
  desert: {
    kind: 1,
    sea: 0,
    clouds: 0.18,
    c: [0x8a4f2a, 0xc98a4c, 0xe3b877, 0xf3dfb5],
    air: 0xffc78a,
    night: 0xffa050,
    seed: 9.7,
  },
  forest: {
    kind: 0,
    sea: 0.4,
    clouds: 0.55,
    c: [0x0c3340, 0x174a2a, 0x2f6d33, 0x86a06a],
    air: 0x8fe0c0,
    night: 0x9dffb0,
    seed: 17.3,
  },
  ocean: {
    kind: 2,
    sea: 0.72,
    clouds: 0.95,
    c: [0x06243f, 0x0f4f66, 0x2b7f8a, 0xbcd6d8],
    air: 0x9fd0ea,
    night: 0x9fe0ff,
    seed: 27.9,
  },
  lava: {
    kind: 3,
    sea: 0,
    clouds: 0.3,
    c: [0x0c090a, 0x1d1516, 0x3a2724, 0x59413a],
    air: 0xff6a35,
    night: 0xff4a10,
    seed: 41.5,
  },
  ice: {
    kind: 4,
    sea: 0.3,
    clouds: 0.38,
    c: [0x2c5d86, 0x8fb9d4, 0xd6e8f2, 0xffffff],
    air: 0xa8d8ff,
    night: 0x8fd8ff,
    seed: 55.2,
  },
}
function bake(
  r: T.WebGLRenderer,
  w: number,
  h: number,
  fragment: string,
  uniforms: Record<string, T.IUniform>,
) {
  const target = new T.WebGLRenderTarget(w, h, {
      type: T.HalfFloatType,
      depthBuffer: false,
      generateMipmaps: false,
      minFilter: T.LinearFilter,
    }),
    material = new T.ShaderMaterial({
      vertexShader: vert,
      fragmentShader: fragment,
      uniforms: { ...uniforms, lattice: { value: lattice() } },
      depthTest: false,
      depthWrite: false,
      blending: T.NoBlending,
    }),
    quad = new T.Mesh(new T.PlaneGeometry(2, 2), material),
    old = r.getRenderTarget()
  quad.frustumCulled = false
  r.setRenderTarget(target)
  r.render(quad, new T.Camera())
  r.setRenderTarget(old)
  quad.geometry.dispose()
  material.dispose()
  return target
}
export function paintPlanet(r: T.WebGLRenderer, biome: Biome, size: number, sun: T.Vector3) {
  const f = faces[biome]
  return bake(
    r,
    size,
    size,
    `varying vec2 vUv; uniform vec3 c0, c1, c2, c3, air, night, sun; uniform float sea, cover, seed; uniform int kind; ${noise}
    void main(){
      vec2 p = (vUv * 2. - 1.) * 1.13; float d = length(p), edge = fwidth(d);
      vec3 col = vec3(0.); float a = 0.;
      float lit0 = clamp(dot(normalize(vec3(p, .35)), sun) * .7 + .45, 0., 1.);
      // Air glows outside the disc, strongest on the sunny side.
      float glow = exp(-max(0., d - 1.) * 30.) * step(1. - edge, d) * lit0;
      col = air * glow * .7; a = glow * .6;
      if (d < 1.) {
        vec3 n = vec3(p, sqrt(1. - d * d)), q = n; float t = seed;
        q.xz = mat2(cos(t), -sin(t), sin(t), cos(t)) * q.xz; q.xy = mat2(.92, -.39, .39, .92) * q.xy;
        float e = .0035; vec3 s = q * 1.9 + seed, warp = vec3(fbm(s), fbm(s + 3.), fbm(s + 7.));
        float base = fbm(s + warp * 1.1), high = base, rough = ridge(q * 4. + seed);
        if (kind == 1) high = base * .6 + .25 * n3(vec3(q.x * 3., q.y * 26. + warp.x * 9., q.z * 3.)) + rough * .16;
        if (kind == 2) high = base * .82 + .06;
        if (kind == 3) high = base * .7 + rough * .3;
        float up = fbm((q + e) * 1.9 + seed + warp * 1.1) + .22 * ridge((q + e) * 4. + seed), slope = (base + .22 * rough - up) / e;
        float land = smoothstep(sea - .008, sea + .008, high);
        float k = clamp((high - sea) / max(.12, .78 - sea), 0., 1.);
        vec3 ground = mix(mix(c1, c2, smoothstep(.05, .5, k + (n3(q * 30.) - .5) * .25)), c3, smoothstep(.55, .95, k + (rough - .5) * .4));
        if (kind == 0 || kind == 2) ground = mix(ground, c3, smoothstep(.8, .93, abs(q.y) + (rough - .5) * .2));
        vec3 water = mix(c0 * .55, c0 * 1.5, smoothstep(sea - .16, sea, high));
        vec3 albedo = mix(water, ground, land);
        float l = dot(n, sun), day = smoothstep(-.08, .32, l);
        float shade = max(0., l) * (1. + clamp(slope * .035, -.45, .45) * land);
        col = mix(vec3(dot(albedo, vec3(.3, .6, .1))), albedo, .72) * (shade * 1.05 + .005);
        // Sun glint on water.
        vec3 hv = normalize(sun + vec3(0., 0., 1.)); col += vec3(1., .9, .75) * pow(max(0., dot(n, hv)), 60.) * (1. - land) * .22 * step(.01, sea);
        // Cloud bands and storms with their own shadow.
        vec3 cp = q * 2.6 + vec3(0., seed * 3., 0.); cp += vec3(fbm(cp * 1.2), 0., fbm(cp * 1.2 + 5.)) * 1.3;
        float cl = smoothstep(1.02 - cover * .62, 1.3 - cover * .55, fbm(vec3(cp.x, cp.y * 2.3, cp.z)) + .34 * fbm(cp * 5.));
        float cs = smoothstep(1.02 - cover * .62, 1.3 - cover * .55, fbm(vec3(cp.x, cp.y * 2.3, cp.z) + sun * .05) + .34 * fbm(cp * 5.));
        col *= 1. - cs * .4;
        vec3 mist = kind == 3 ? vec3(.16, .1, .09) : kind == 1 ? vec3(.62, .47, .34) : kind == 2 ? vec3(.36, .42, .48) : vec3(.6, .63, .68);
        col = mix(col, mist * (max(0., l) * 1.45 + .01), cl * (kind == 3 ? .7 : .88));
        if (kind == 3) {
          float crack = smoothstep(.73, .86, ridge(q * 5. + warp * .9 + seed)) * smoothstep(.42, .6, fbm(q * 3. + 9.));
          float vein = smoothstep(.8, .93, ridge(q * 11. + warp * 1.6 + seed));
          col += night * crack * (1. - cl * .8) * (.12 + 1.5 * pow(rough, 3.) + vein * 1.2) + vec3(1., .5, .15) * crack * vein * .8;
        } else {
          // Towns burn on the dark side.
          float town = smoothstep(.62, .78, fbm(q * 9. + 21.)) * step(.74, h3(floor(q * 210.))) * land;
          col += night * town * (1. - day) * (1. - cl) * .8;
          // Burning fronts, with smoke drifting off them
          float front = smoothstep(.56, .68, fbm(q * 5.5 + 33.)) * smoothstep(.5, .6, fbm(q * 1.7 + 50.)) * (kind == 2 ? .5 : land);
          col *= 1. - front * .5; col += vec3(1., .3, .06) * front * smoothstep(.6, .9, ridge(q * 17. + 3.)) * (.25 + .9 * (1. - day)) * (1. - cl * .7);
        }
        float rim = pow(1. - n.z, 3.2);
        col = mix(col, air * (max(0., l + .12) * .85), clamp(rim * 1.05, 0., .92));
        a = 1.; float soft = smoothstep(1., 1. - edge * 2., d); col = mix(air * glow * .7 + col * .2, col, soft);
      }
      gl_FragColor = vec4(col, a);
    }`,
    {
      c0: { value: new T.Color(f.c[0]) },
      c1: { value: new T.Color(f.c[1]) },
      c2: { value: new T.Color(f.c[2]) },
      c3: { value: new T.Color(f.c[3]) },
      air: { value: new T.Color(f.air) },
      night: { value: new T.Color(f.night) },
      sun: { value: sun },
      sea: { value: f.sea },
      cover: { value: f.clouds },
      seed: { value: f.seed },
      kind: { value: f.kind },
    },
  )
}
export const nebulae: Record<PlanetId, { a: number; b: number; dust: number; power: number; seed: number }> =
  {
    solace: { a: 0x1c3a66, b: 0xc09470, dust: 0.9, power: 0.5, seed: 2.2 },
    kharat: { a: 0x54301c, b: 0xd09a5c, dust: 0.94, power: 0.5, seed: 13.1 },
    veyra: { a: 0x123f38, b: 0x8fae80, dust: 0.92, power: 0.44, seed: 24.7 },
    nerith: { a: 0x1f3050, b: 0x8c9fbc, dust: 0.9, power: 0.46, seed: 37.4 },
    morrow: { a: 0x521a16, b: 0xd06a3e, dust: 0.96, power: 0.5, seed: 48.8 },
    hyoth: { a: 0x261f52, b: 0x6f86c0, dust: 0.97, power: 0.4, seed: 61.5 },
  }
export function paintNebula(r: T.WebGLRenderer, id: PlanetId, width: number) {
  const n = nebulae[id]
  return bake(
    r,
    width,
    width / 2,
    `varying vec2 vUv; uniform vec3 a, b; uniform float dust, power, seed; ${noise}
    void main(){
      float lon = (vUv.x - .5) * 6.2831853, lat = (vUv.y - .5) * 3.14159265;
      vec3 d = vec3(sin(lon) * cos(lat), sin(lat), -cos(lon) * cos(lat)), axis = normalize(vec3(.35, .84, -.4));
      float band = exp(-pow(dot(d, axis) * 2.3, 2.));
      vec3 p = d * 2.2 + seed, w = vec3(fbm(p), fbm(p + 4.), fbm(p + 8.));
      float gas = pow(fbm(p + w * 1.6), 2.2), veil = pow(fbm(p * 2.1 - w * 1.2 + 3.), 3.);
      // Wide banks of dust with torn lanes through the brightest gas.
      float bank = fbm(p * .9 + w * .8 + 20.), lane = ridge(p * 1.25 + w * 1.9 + 5.);
      float dark = clamp(smoothstep(.4, .62, bank) * .85 + smoothstep(.66, .86, lane) * (.35 + band), 0., 1.);
      vec3 c = a * gas * (1.1 + band * 1.6) + b * veil * (.7 + band * 2.2);
      c *= mix(1., .05, dark * dust); c *= power;
      // Glowing edges where light leaks around a bank
      c += b * power * .5 * smoothstep(.1, .45, dark) * smoothstep(.8, .45, dark) * pow(gas + veil, 1.4) * (.3 + band);
      c += vec3(.55, .6, .72) * band * pow(fbm(d * 9. + 2.), 2.) * .1 * (1. - dark * dust);
      // Faint stars that never twinkle. The bright ones are separate points.
      float cell = h3(floor(d * 420.)); c += vec3(.8, .88, 1.) * step(.9965, cell) * (cell - .9965) * 90. * (1. - dark * dust * .8);
      gl_FragColor = vec4(c * .55 + vec3(.0006, .0008, .0014), 1.);
    }`,
    {
      a: { value: new T.Color(n.a) },
      b: { value: new T.Color(n.b) },
      dust: { value: n.dust },
      power: { value: n.power },
      seed: { value: n.seed },
    },
  )
}
// Backdrop that samples the painted nebula by direction.
export function dome(map: T.Texture) {
  const m = new T.Mesh(
    new T.PlaneGeometry(2, 2),
    new T.ShaderMaterial({
      glslVersion: T.GLSL3,
      uniforms: {
        map: { value: map },
        cameraWorld: { value: new T.Matrix4() },
        inverse: { value: new T.Matrix4() },
        fade: { value: 1 },
      },
      vertexShader: `out vec3 dir; uniform mat4 cameraWorld, inverse; void main(){ vec4 v = inverse * vec4(position.xy, 1., 1.); dir = (cameraWorld * vec4(v.xyz / v.w, 0.)).xyz; gl_Position = vec4(position.xy, 1., 1.); }`,
      fragmentShader: `in vec3 dir; out vec4 color; uniform sampler2D map; uniform float fade; void main(){ vec3 d = normalize(dir); vec2 uv = vec2(atan(d.x, -d.z) / 6.2831853 + .5, asin(clamp(d.y, -1., 1.)) / 3.14159265 + .5); color = vec4(textureLod(map, uv, 0.).rgb * fade, 1.); }`,
      depthWrite: false,
      depthFunc: T.LessEqualDepth,
    }),
  )
  m.frustumCulled = false
  m.renderOrder = -900
  m.onBeforeRender = (_r, _s, camera) => {
    const u = m.material.uniforms
    // Inside a moving ship the sky turns instead of the room.
    u.cameraWorld.value.copy(m.matrixWorld).invert().multiply(camera.matrixWorld)
    u.inverse.value.copy((camera as T.PerspectiveCamera).projectionMatrixInverse)
  }
  return m
}
