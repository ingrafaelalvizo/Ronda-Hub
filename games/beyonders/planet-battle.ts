// The war on the horizon: a storm sky lit from below, capital ships over the land, tracer fire, flashes and smoke.
// One screen quad and at most four instanced or merged meshes. All movement happens in the shaders.
import * as T from 'three'
import { rng } from '../common/net'
import { planets, type HullId, type PlanetId, type V3 } from './data'
import type { Ground } from './ground'
import { airs } from './planet-air'
import { groundTextures } from './planet-textures'
import { zones } from './planet-zones'
import { stillShip } from './ship'

// Everything in the sky shares these uniforms, so clouds cover ships and moons alike.
export type SkyUniforms = Record<
  | 'time'
  | 'soft'
  | 'sunDir'
  | 'sunTint'
  | 'top'
  | 'horizon'
  | 'glow'
  | 'cloudLit'
  | 'cloudDark'
  | 'cover'
  | 'fire'
  | 'flash'
  | 'bolt'
  | 'stars',
  { value: unknown }
>
export function skyUniforms(id: PlanetId): SkyUniforms {
  const a = airs[id],
    c = (v: number) => ({ value: new T.Color(v) })
  return {
    time: { value: 0 },
    soft: { value: groundTextures().soft },
    sunDir: { value: new T.Vector3(...a.dir).normalize() },
    sunTint: c(a.sun),
    top: c(a.top),
    horizon: c(a.horizon),
    glow: c(a.glow),
    cloudLit: c(a.cloud),
    cloudDark: c(a.shade),
    cover: { value: a.cover },
    fire: c(a.fire),
    flash: { value: new T.Vector4(0, 0, 1, 0) }, // direction and strength of the last explosion
    bolt: { value: 0 },
    stars: { value: a.stars },
  }
}
export const skyGlsl = /* glsl */ `
  uniform sampler2D soft; uniform vec3 sunDir, sunTint, top, horizon, glow, cloudLit, cloudDark, fire; uniform vec4 flash; uniform float time, cover, bolt, stars;
  vec3 airAt(vec3 d){
    float y = max(d.y, 0.), s = max(0., dot(d, sunDir));
    vec3 c = mix(horizon, top, pow(min(1., y * 1.1), .52));
    c += glow * (pow(s, 5.) * .26 + pow(s, 36.) * .42) * exp(-y * 2.2);
    return mix(c, horizon * .55, smoothstep(0., -.3, d.y));
  }
  // Thickness of the cloud deck in this direction.
  float deckAt(vec2 p){ float a = texture2D(soft, p * .021 + time * .00022).b, b = texture2D(soft, p * .067 + a * .07 - time * .0005).b; return a * .62 + b * .38; }
  vec2 deckPoint(vec3 d){ return d.xz / (max(d.y, 0.) + .11); }
  float bodyOf(float n){ return smoothstep(.62 - cover * .3, .74 - cover * .22, n); }
  float coverAt(vec3 d){ return bodyOf(deckAt(deckPoint(d))) * smoothstep(.0, .1, d.y); }`
const plateVertex = `varying vec3 dir; uniform mat4 cameraWorld, inverse; void main(){ vec4 v = inverse * vec4(position.xy, 1., 1.); dir = (cameraWorld * vec4(v.xyz / v.w, 0.)).xyz; gl_Position = vec4(position.xy, 1., 1.); }`

export type Flight = {
  hull: HullId
  az: number
  up: number
  far: number
  yaw: number
  roll?: number
  pitch?: number
  size: number
  burn: number
}
// Ships above the battlefield. `az` is measured from the first look a crew gets after landing.
const flights: Record<PlanetId, Flight[]> = {
  solace: [
    { hull: 'leviathan', az: -0.42, up: 0.27, far: 1900, yaw: 1.05, size: 1.5, burn: 0 },
    { hull: 'citadel', az: 0.62, up: 0.15, far: 2600, yaw: -1.2, size: 1.3, burn: 0.7 },
    { hull: 'harrow', az: -0.12, up: 0.2, far: 1500, yaw: 1.3, size: 1.6, burn: 0 },
    { hull: 'aurora', az: 2.6, up: 0.2, far: 1500, yaw: 0.5, size: 1.8, burn: 0.4 },
    { hull: 'leviathan', az: 3.5, up: 0.14, far: 2700, yaw: -0.7, size: 1.3, burn: 0 },
  ],
  kharat: [
    { hull: 'leviathan', az: 0.5, up: 0.2, far: 2100, yaw: -1.25, size: 1.5, burn: 0 },
    { hull: 'harrow', az: 0.16, up: 0.17, far: 1700, yaw: -1.5, size: 1.8, burn: 0 },
    { hull: 'citadel', az: -1.2, up: 0.1, far: 2600, yaw: 0.9, roll: 0.2, size: 1.2, burn: 1 },
    { hull: 'leviathan', az: 2.9, up: 0.16, far: 2700, yaw: 0.7, size: 1.3, burn: 0 },
  ],
  veyra: [{ hull: 'leviathan', az: 0.4, up: 0.5, far: 1700, yaw: 1.1, size: 1.6, burn: 0 }],
  nerith: [
    { hull: 'citadel', az: 0.5, up: 0.17, far: 2000, yaw: -1.1, size: 1.4, burn: 0.35 },
    { hull: 'leviathan', az: -0.66, up: 0.2, far: 2300, yaw: 0.9, size: 1.4, burn: 0 },
    { hull: 'aurora', az: 0.14, up: 0.13, far: 1500, yaw: -1.5, size: 1.6, burn: 0 },
    { hull: 'leviathan', az: 2.7, up: 0.16, far: 2600, yaw: 0.4, size: 1.3, burn: 0 },
  ],
  morrow: [
    { hull: 'leviathan', az: 0.36, up: 0.28, far: 1800, yaw: -1.15, size: 1.7, burn: 0 },
    { hull: 'leviathan', az: -0.6, up: 0.17, far: 2500, yaw: 1.2, size: 1.4, burn: 0 },
    { hull: 'harrow', az: -0.1, up: 0.19, far: 1500, yaw: 1.4, size: 1.8, burn: 0 },
    { hull: 'citadel', az: 2.4, up: 0.12, far: 2500, yaw: 0.8, roll: -0.25, size: 1.3, burn: 1 },
  ],
  hyoth: [
    { hull: 'citadel', az: -0.5, up: 0.22, far: 2100, yaw: 1.2, size: 1.5, burn: 0.3 },
    { hull: 'leviathan', az: 0.6, up: 0.15, far: 2600, yaw: -0.95, size: 1.4, burn: 0 },
    { hull: 'harrow', az: 2.8, up: 0.2, far: 1700, yaw: 0.6, size: 1.7, burn: 0 },
  ],
}
const paint = (id: HullId) =>
  id === 'citadel' || id === 'aurora'
    ? { base: 0xa9afb4, second: 0x5b646d, accent: 0x2b62b8, glow: 0x8fd0ff }
    : { base: 0x3c3f45, second: 0x1c1e22, accent: 0x7a1c18, glow: 0xff5a30 }
const hulls = new Map<HullId, T.BufferGeometry>()
export function* warmHulls(list: Flight[]): Generator<void> {
  for (const f of list)
    if (!hulls.has(f.hull)) {
      hulls.set(f.hull, stillShip(f.hull, { ...paint(f.hull), pattern: 'plain', wear: 1, decal: 0 }, true))
      yield
    }
}
// All ships of one sky in one mesh, each vertex in place around the eye.
export function mergeHulls(list: Flight[], heading: number) {
  for (const _ of warmHulls(list)) void _
  const parts = list.map((f) => {
      const a = heading + f.az,
        at = new T.Vector3(Math.sin(a) * Math.cos(f.up), Math.sin(f.up), Math.cos(a) * Math.cos(f.up)),
        big = f.hull === 'aurora' || f.hull === 'harrow' ? 3.2 : 1
      return {
        g: hulls.get(f.hull)!,
        burn: f.burn,
        m: new T.Matrix4().compose(
          at.multiplyScalar(f.far),
          new T.Quaternion().setFromEuler(
            new T.Euler(f.pitch ?? 0.03, a + f.yaw + Math.PI / 2, f.roll ?? 0, 'YXZ'),
          ),
          new T.Vector3(1, 1, 1).multiplyScalar(f.size * big),
        ),
      }
    }),
    count = parts.reduce((n, p) => n + p.g.getAttribute('position').count, 0),
    pos = new Float32Array(count * 3),
    nor = new Float32Array(count * 3),
    col = new Float32Array(count * 3),
    info = new Float32Array(count * 2),
    index: number[] = [],
    v = new T.Vector3(),
    nm = new T.Matrix3()
  let n = 0
  for (const { g, m, burn } of parts) {
    const P = g.getAttribute('position'),
      N = g.getAttribute('normal'),
      S = g.getAttribute('surf')
    nm.getNormalMatrix(m)
    for (const i of g.index!.array) index.push(i + n)
    for (let i = 0; i < P.count; i++) {
      v.fromBufferAttribute(P, i)
        .applyMatrix4(m)
        .toArray(pos, (n + i) * 3)
      v.fromBufferAttribute(N, i)
        .applyMatrix3(nm)
        .normalize()
        .toArray(nor, (n + i) * 3)
      info[(n + i) * 2] = Math.min(4, S.getZ(i))
      info[(n + i) * 2 + 1] = burn
    }
    col.set(g.getAttribute('color').array as Float32Array, n * 3)
    n += P.count
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.BufferAttribute(pos, 3))
  g.setAttribute('normal', new T.BufferAttribute(nor, 3))
  g.setAttribute('color', new T.BufferAttribute(col, 3))
  g.setAttribute('info', new T.BufferAttribute(info, 2))
  g.setIndex(index)
  return g
}
const far = 1900
const quad = [-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]
export function instanced(list: Record<string, { size: number; data: number[] }>) {
  const g = new T.InstancedBufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(quad, 3))
  g.setIndex([0, 1, 2, 0, 2, 3])
  for (const [k, { size, data }] of Object.entries(list)) {
    g.setAttribute(k, new T.InstancedBufferAttribute(new Float32Array(data), size))
    g.instanceCount = data.length / size
  }
  return g
}
// Bolts that fly from `from` to `to`, and explosions at `from`. look: period, phase, kind (0 blast, 1 red, 2 blue), size.
export const sparkMaterial = (u: Record<string, T.IUniform>) =>
  new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    uniforms: u,
    vertexShader: `attribute vec3 from, to; attribute vec4 look; uniform float time; varying vec2 vUv; varying vec4 vC;
          float h1(float n){ return fract(sin(n * 91.3) * 4375.85); }
          void main(){
            vUv = position.xy; float turn = time / look.x + look.y, k = fract(turn), id = floor(turn); vec3 p;
            if (look.z > .5) {
              // Volleys: quick bolts for a while, then silence.
              float q = fract(k * 3.), at = mix(-.05, 1.05, q); vec3 way = to - from, d = normalize(way);
              p = from + way * at; vec3 side = normalize(cross(d, normalize(p)));
              p += side * position.x * look.w + d * position.y * min(length(p) * .016, length(way) * .07);
              float on = step(.35, h1(id + look.y * 50.)) * smoothstep(0., .03, q) * smoothstep(1., .97, q);
              vC = vec4(look.z < 1.5 ? vec3(4.2, .5, .22) : vec3(.5, 2., 4.2), on);
            } else {
              vec3 f = normalize(from), side = normalize(cross(vec3(0., 1., 0.), f)), up = cross(f, side);
              float grow = look.w * (.4 + .6 * pow(k, .25)); p = from + (side * position.x + up * position.y) * grow;
              vC = vec4(vec3(3.6, 1.7, .7), exp(-k * look.x * 3.4) + .35 * exp(-k * look.x * 1.1)); vC.a *= step(.2, h1(id + look.y * 9.));
            }
            gl_Position = vC.a < .01 ? vec4(2., 2., 2., 1.) : projectionMatrix * modelViewMatrix * vec4(p, 1.);
            vUv.x += look.z > .5 ? 10. : 0.;
          }`,
    fragmentShader: `varying vec2 vUv; varying vec4 vC;
          void main(){ float a; if (vUv.x > 5.) { vec2 q = vec2(vUv.x - 10., vUv.y); a = (1. - q.x * q.x) * smoothstep(1., .2, abs(q.y)); } else { float d = length(vUv); a = pow(max(0., 1. - d), 2.2) * 1.2; }
            gl_FragColor = vec4(vC.rgb * a * vC.a, 1.); }`,
  })
type Smoke = { x: number; y: number; z: number; w: number; h: number; seed: number; heat: number }

export class Battle {
  sky = new T.Group() // follows the eye
  land = new T.Group() // stays on the ground
  smokes: Smoke[] = []
  private dome: T.Mesh<T.BufferGeometry, T.ShaderMaterial>
  private ships: T.Mesh<T.BufferGeometry, T.ShaderMaterial>
  private blasts: { dir: T.Vector3; every: number; seed: number }[] = []
  private heading: number
  private air = { fogColor: { value: new T.Color() }, fogRange: { value: new T.Vector2(1, 2) } }
  constructor(
    readonly g: Ground,
    readonly u: SkyUniforms,
  ) {
    const t = g.towns[0]
    this.heading = Math.atan2(t.x - g.pad.x, t.z - g.pad.z)
    this.dome = new T.Mesh(
      new T.PlaneGeometry(2, 2),
      new T.ShaderMaterial({
        uniforms: {
          ...u,
          cameraWorld: { value: new T.Matrix4() },
          inverse: { value: new T.Matrix4() },
        },
        vertexShader: plateVertex,
        fragmentShader: `varying vec3 dir; ${skyGlsl}
          float h2(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
          void main(){
            vec3 d = normalize(dir), c = airAt(d); float y = d.y, s = max(0., dot(d, sunDir));
            if (stars > 0. && y > 0.) {
              vec2 g = d.xz / (y + .35) * 90., cell = floor(g); float h = h2(cell);
              c += vec3(.8, .9, 1.) * step(.978, h) * smoothstep(.4, 0., length(fract(g) - .5)) * stars * (.6 + .4 * sin(time * 2. + h * 60.)) * smoothstep(.02, .3, y);
            }
            c += sunTint * smoothstep(.99905, .9994, s) * 5.;
            if (y > 0.) {
              vec2 p = deckPoint(d); float n = deckAt(p), e = texture2D(soft, p * .19 + n * .2).b;
              float fine = n + (e - .5) * .16, body = bodyOf(fine) * smoothstep(0., .1, y);
              // Light comes in from the side of the sun, fire from below.
              float lit = clamp(.42 + (fine - deckAt(p + sunDir.xz * .9) - (e - .5) * .1) * 5.5, 0., 1.);
              vec3 cloud = mix(cloudDark, cloudLit, lit * lit * (.35 + .65 * smoothstep(-.2, .9, s)));
              cloud += glow * pow(s, 7.) * (.25 + lit * .7);
              cloud = mix(cloud, horizon, (1. - smoothstep(.02, .3, y)) * .6);
              float near = max(0., dot(d, flash.xyz));
              cloud += fire * flash.w * pow(near, 9.) * (.25 + fine) * 1.3 + vec3(.55, .7, 1.) * bolt * (.25 + pow(near, 5.) * 2.2) * fine;
              c = mix(c, cloud, body * .96);
            }
            // The glow of burning land behind the hills.
            c += fire * (.05 + .05 * sin(time * .7 + d.x * 5.) + flash.w * .5 * pow(max(0., dot(d, flash.xyz)), 24.)) * exp(-abs(y) * 16.);
            gl_FragColor = vec4(c, 1.);
          }`,
        depthWrite: false,
        depthFunc: T.LessEqualDepth,
      }),
    )
    this.dome.frustumCulled = false
    this.dome.renderOrder = 900
    this.dome.onBeforeRender = (_r, _s, camera) => {
      const q = this.dome.material.uniforms
      q.cameraWorld.value.copy(camera.matrixWorld)
      q.inverse.value.copy((camera as T.PerspectiveCamera).projectionMatrixInverse)
    }
    this.land.add(this.dome)
    this.ships = new T.Mesh(new T.BufferGeometry(), this.hull())
    this.ships.frustumCulled = false
    this.ships.renderOrder = 890
    this.sky.add(this.ships, this.sparks())
    this.plumes()
    this.land.add(this.smoke(), this.flames())
  }
  *prepare(): Generator<void> {
    yield* warmHulls(flights[this.g.id])
    this.ships.geometry.dispose()
    this.ships.geometry = mergeHulls(flights[this.g.id], this.heading)
  }
  private hull() {
    return new T.ShaderMaterial({
      uniforms: this.u,
      vertexShader: `attribute vec3 color; attribute vec2 info; varying vec3 vC, vN, vP; varying vec2 vI;
        void main(){ vC = color; vN = normal; vP = position; vI = info; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
      fragmentShader: `varying vec3 vC, vN, vP; varying vec2 vI; ${skyGlsl}
        void main(){
          vec3 n = normalize(vN), d = normalize(vP), sky = airAt(d);
          vec3 q = abs(n); vec2 uv = q.y > max(q.x, q.z) ? vP.xz : q.x > q.z ? vP.zy : vP.xy;
          float skin = texture2D(soft, uv * .006).a, plate = texture2D(soft, uv * .03).b;
          vec3 c = vC * (.55 + .6 * plate) * (top * .7 + horizon * (.35 + .3 * n.y) + sunTint * max(0., dot(n, sunDir)) * 1.9);
          c += fire * vC * max(0., -n.y) * (.03 + flash.w * .16) * min(1., dot(horizon, vec3(3.)));
          // Rows of lit windows and the wounds of battle.
          float rows = step(.82, fract(uv.y * .09)) * step(.55, fract(uv.x * .047 + floor(uv.y * .09) * .37)) * step(q.y, .7);
          c += vec3(1., .8, .55) * rows * .22 * step(.45, skin) + vC * min(vI.x, 1.) * 1.1;
          float wound = vI.y * smoothstep(.5, .6, skin * .6 + plate * .5);
          c = mix(c, vec3(.01), wound * .7) + fire * wound * (.5 + .5 * sin(time * 3. + vP.x * .05)) * smoothstep(.6, .68, skin * .6 + plate * .5) * 2.4;
          float thick = .5 - .26 * smoothstep(.05, .5, d.y);
          c = mix(c, sky, clamp(thick + coverAt(d) * .28, 0., .85));
          gl_FragColor = vec4(c, 1.);
        }`,
    })
  }
  // Tracer fire between the ships and the ground, and explosions along the horizon.
  private sparks() {
    const r = rng(planets[this.g.id].seed + 9),
      war = airs[this.g.id].war,
      from: number[] = [],
      to: number[] = [],
      look: number[] = [],
      list = flights[this.g.id],
      dir = (az: number, up: number): V3 => {
        const a = this.heading + az
        return [Math.sin(a) * Math.cos(up) * far, Math.sin(up) * far, Math.cos(a) * Math.cos(up) * far]
      }
    for (let i = 0; i < Math.round(64 * war); i++) {
      const f = list[Math.floor(r() * list.length)],
        foe = list[Math.floor(r() * list.length)],
        land = foe === f || Math.abs(foe.az - f.az) > 1.6 || r() < 0.55,
        a = dir(f.az + (r() - 0.5) * 0.2, f.up - 0.01),
        b = land ? dir(f.az + (r() - 0.5) * 1.1, 0.004) : dir(foe.az + (r() - 0.5) * 0.16, foe.up + 0.02),
        up = land && r() < 0.5,
        red = f.hull === 'leviathan' || f.hull === 'harrow'
      from.push(...(up ? b : a))
      to.push(...(up ? a : b))
      look.push(1.6 + r() * 3.4, r(), (up ? !red : red) ? 1 : 2, 1.5 + r() * 1.6)
    }
    for (let i = 0; i < Math.round(18 * war); i++) {
      const sky = r() < 0.4,
        f = list[Math.floor(r() * list.length)],
        p = sky
          ? dir(f.az + (r() - 0.5) * 0.3, f.up + (r() - 0.5) * 0.08)
          : dir(r() * 6.28, 0.006 + r() * 0.02),
        every = 4 + r() * 9,
        seed = r()
      from.push(...p)
      to.push(0, 0, 0)
      look.push(every, seed, 0, sky ? 16 + r() * 26 : 50 + r() * 90)
      this.blasts.push({ dir: new T.Vector3(...p).normalize(), every, seed })
    }
    const g = instanced({
        from: { size: 3, data: from },
        to: { size: 3, data: to },
        look: { size: 4, data: look },
      }),
      m = sparkMaterial(this.u),
      mesh = new T.Mesh(g, m)
    mesh.frustumCulled = false
    mesh.renderOrder = -15
    return mesh
  }
  // Where the land burns: the edges of every front, wrecks, two roofs per town and a few far fires.
  private plumes() {
    const { g } = this,
      r = rng(planets[g.id].seed + 77),
      add = (x: number, z: number, w: number, h: number, heat: number) => {
        const y = Math.max(g.height(x, z), g.water ?? -99)
        this.smokes.push({ x, y, z, w, h, seed: r(), heat })
      }
    for (const f of zones(g).fronts)
      for (let i = 0; i < (f.wreck ? 2 : 3); i++) {
        const a = f.yaw + 1.2 + i * 2.1 + r(),
          d = f.r * (f.wreck ? 0.3 : 0.75)
        add(f.x + Math.sin(a) * d, f.z + Math.cos(a) * d, 9 + r() * 8, 90 + r() * 110, 1)
      }
    for (const t of g.towns) {
      const a = r() * 6.28
      add(t.x + Math.sin(a) * t.r * 0.72, t.z + Math.cos(a) * t.r * 0.72, 6 + r() * 4, 80 + r() * 50, 0.3)
    }
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * 6.28 + r() * 0.5,
        d = 1250 + r() * 500
      add(Math.sin(a) * d, Math.cos(a) * d, 46 + r() * 50, 330 + r() * 260, 0.8)
    }
  }
  private smoke() {
    const at: number[] = [],
      look: number[] = []
    for (const s of this.smokes) {
      at.push(s.x, s.y, s.z)
      look.push(s.w, s.h, s.seed, s.heat)
    }
    const g = instanced({ at: { size: 3, data: at }, look: { size: 4, data: look } }),
      rows = 9
    // Rows of cells, so a column can bend and widen.
    g.setAttribute(
      'position',
      new T.Float32BufferAttribute(
        Array.from({ length: rows * 2 }, (_, i) => [
          (i % 2) * 2 - 1,
          (Math.floor(i / 2) / (rows - 1)) * 2 - 1,
          0,
        ]).flat(),
        3,
      ),
    )
    g.setIndex(Array.from({ length: rows - 1 }, (_, i) => [0, 1, 3, 0, 3, 2].map((q) => q + i * 2)).flat())
    const m = new T.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: { ...this.u, ...this.air },
        vertexShader: `attribute vec3 at; attribute vec4 look; uniform float time; uniform vec2 fogRange; varying vec2 vUv; varying vec3 vI; varying vec2 vSeed;
          void main(){
            float h = position.y * .5 + .5; vec2 away = at.xz - cameraPosition.xz; float d = length(away); away /= max(d, .1);
            vec2 wind = vec2(.82, .57) * look.y * .34 * h * h;
            float w = look.x * (.35 + 2.7 * pow(h, .75));
            vec3 p = at + vec3(wind.x - away.y * position.x * w, h * look.y - 1.5, wind.y + away.x * position.x * w);
            vUv = vec2(position.x, h); vSeed = vec2(look.z * 7., look.y / look.x);
            // Close to a fire the column thins out, so nobody fights inside a flat picture.
            vI = vec3(smoothstep(14., 46., d), clamp((d - fogRange.x) / (fogRange.y - fogRange.x), 0., 1.), look.w);
            gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
          }`,
        fragmentShader: `varying vec2 vUv, vSeed; varying vec3 vI; uniform vec3 fogColor; ${skyGlsl}
          void main(){
            float y = vUv.y, rise = time * .035;
            vec2 q = vec2(vUv.x * (.3 + y * .9) + vSeed.x, y * vSeed.y * .34 * (1. - y * .42) - rise);
            float side = 1. - vUv.x * vUv.x, a = texture2D(soft, q * .45).b, b = texture2D(soft, q * 1.25 + vec2(a * .22, -rise * .6)).b;
            float n = a * .6 + b * .42, edge = 1. - abs(vUv.x + (a - .5) * 1.3 + (b - .5) * .5);
            float body = smoothstep(.2, .62, n * 1.05 * smoothstep(0., .62, edge) + .06) * smoothstep(1., .3, y) * smoothstep(0., .03, y) * smoothstep(.02, .6, side);
            float lit = clamp(.5 + (b - .5) * 2. + vUv.x * sign(sunDir.x) * .15, 0., 1.);
            vec3 c = mix(vec3(.012, .011, .012), horizon * .55 + sunTint * .06, lit * (.25 + y * .55));
            c += fire * vI.z * exp(-y * 44.) * (.9 + .5 * sin(time * 9. + vSeed.x * 40.)) * (.4 + b) * 1.5;
            c = mix(c, fogColor, vI.y * .82);
            gl_FragColor = vec4(c, body * vI.x * (.9 - vI.y * .35));
          }`,
      }),
      mesh = new T.Mesh(g, m)
    mesh.frustumCulled = false
    mesh.renderOrder = 25
    return mesh
  }
  // Open flames at the foot of each column.
  private flames() {
    const at: number[] = [],
      look: number[] = [],
      r = rng(planets[this.g.id].seed + 31)
    for (const s of this.smokes) {
      if (s.heat < 1) continue
      for (let i = 0; i < 9; i++) {
        const a = r() * 6.28,
          d = Math.sqrt(r()) * 3.4,
          x = s.x + Math.sin(a) * d,
          z = s.z + Math.cos(a) * d
        at.push(x, Math.max(this.g.height(x, z), this.g.water ?? -99), z)
        look.push(0.5 + r() * 0.7, 1.1 + r() * 1.9, r())
      }
    }
    const m = new T.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: T.AdditiveBlending,
        uniforms: this.u,
        vertexShader: `attribute vec3 at, look; varying vec2 vUv; varying float vS, vA;
          void main(){ vec2 away = at.xz - cameraPosition.xz; float d = length(away); away /= max(d, .1); vUv = position.xy; vS = look.z; vA = smoothstep(1., 3., d) * smoothstep(240., 150., d);
            vec3 p = at + vec3(-away.y * position.x * look.x, (position.y * .5 + .48) * look.y, away.x * position.x * look.x);
            gl_Position = vA < .01 ? vec4(2., 2., 2., 1.) : projectionMatrix * viewMatrix * vec4(p, 1.); }`,
        fragmentShader: `varying vec2 vUv; varying float vS, vA; uniform sampler2D soft; uniform float time; uniform vec3 fire;
          void main(){ float y = vUv.y * .5 + .5; vec2 q = vec2(vUv.x * .16 + vS * 5., y * .2 - time * .42 - vS);
            float n = texture2D(soft, q).b * .6 + texture2D(soft, q * 2.3).b * .5;
            float a = smoothstep(.25, .75, n * 1.25 + .28 - y * .85 - abs(vUv.x) * (.55 + y * .6));
            gl_FragColor = vec4(mix(fire, vec3(1., .78, .4), a) * a * a * 3.4 * smoothstep(0., .1, y) * vA, 1.); }`,
      }),
      mesh = new T.Mesh(instanced({ at: { size: 3, data: at }, look: { size: 3, data: look } }), m)
    mesh.frustumCulled = false
    mesh.renderOrder = 26
    return mesh
  }
  update(t: number, fog?: T.Fog) {
    this.u.time.value = t
    if (fog) {
      // The air of the local mood also colours the edge of the sky.
      ;(this.u.horizon.value as T.Color).copy(fog.color)
      this.air.fogColor.value.copy(fog.color)
      this.air.fogRange.value.set(fog.near, fog.far)
    }
    const f = this.u.flash.value as T.Vector4
    f.w = 0
    for (const b of this.blasts) {
      const k = (t / b.every + b.seed) % 1,
        on = Math.exp(-k * b.every * 2.6)
      if (on > f.w) f.set(b.dir.x, b.dir.y, b.dir.z, on)
    }
  }
  dispose() {
    for (const group of [this.sky, this.land])
      group.traverse((o) => {
        if (!(o instanceof T.Mesh)) return
        o.geometry.dispose()
        ;(o.material as T.Material).dispose()
      })
    this.sky.removeFromParent()
    this.land.removeFromParent()
  }
}
