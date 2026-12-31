// The star system seen from the ship: nebula dome, worlds, stations, asteroids and salvage pods.
import * as T from 'three'
import { rng } from '../common/net'
import { Clay, clayMaterial, solid } from './clay'
import { places, type Biome, type Place } from './data'
import { pods, rocks } from './space'

const noise = /* glsl */ `
float h3(vec3 p){ p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float n3(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f);
  return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y),
  mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z); }
float fbm(vec3 p){ float a = .5, s = 0.; for (int i = 0; i < 5; i++) { s += a * n3(p); p = p * 2.03 + 7.1; a *= .5; } return s; }`
export const sunDir = new T.Vector3(0.62, 0.34, 0.5).normalize() // in system space
export const sunWorld = sunDir.clone() // turned with the system around the ship
export function dome() {
  const m = new T.Mesh(
    new T.SphereGeometry(3000, 40, 24),
    new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      depthTest: false,
      uniforms: { sun: { value: sunDir }, dim: { value: 1 } },
      vertexShader:
        'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `varying vec3 d; uniform vec3 sun; uniform float dim; ${noise}
        float field(vec3 p, float size, float cut){ vec3 c = floor(p * size), f = fract(p * size) - .5; float r = h3(c);
          vec3 o = (vec3(h3(c + 3.1), h3(c + 7.7), h3(c + 13.3)) - .5) * .6; return step(cut, r) * smoothstep(.16, .0, length(f - o)) * (.4 + 1.6 * h3(c + 21.)); }
        void main(){ vec3 p = normalize(d);
          float band = exp(-pow(dot(p, normalize(vec3(.35, .9, -.2))) * 2.6, 2.));
          float a = fbm(p * 2.6 + 4.), b = fbm(p * 5.2 - 2.), cl = smoothstep(.42, .82, a * .75 + b * .35);
          vec3 neb = mix(vec3(.16, .03, .26), vec3(.02, .22, .34), smoothstep(.3, .7, b));
          neb = mix(neb, vec3(.75, .24, .2), smoothstep(.55, .85, fbm(p * 3.4 + 11.)) * .55);
          vec3 c = vec3(.006, .008, .018) + neb * cl * (.35 + band * .95) ;
          c *= 1. - .75 * smoothstep(.5, .75, fbm(p * 7. + 30.)) * band;
          float s = field(p, 90., .93) + field(p, 180., .9) * .6 + field(p, 46., .975) * 2.2;
          c += s * mix(vec3(.7, .85, 1.3), vec3(1.4, 1., .75), h3(floor(p * 90.))) * 1.1 * (1. + band);
          float g = max(0., dot(p, sun)); c += vec3(1.6, 1.2, .8) * (pow(g, 900.) * 12. + pow(g, 40.) * .32 + pow(g, 6.) * .05);
          gl_FragColor = vec4(c * dim, 1.); }`,
    }),
  )
  m.renderOrder = -900
  m.frustumCulled = false
  return m
}
const looks: Record<Biome, [number, number, number, number, number]> = {
  // low, mid, high, air, kind
  jungle: [0x112828, 0x27412c, 0x5e7751, 0x8baf98, 0],
  frost: [0x3f7fa8, 0xbfe2ee, 0xffffff, 0x9fe4ff, 1],
  cinder: [0x1c1412, 0x4a2a20, 0x7a4430, 0xff8a4a, 2],
  violet: [0x101a1c, 0x294442, 0x647970, 0xa1bbad, 3],
  bones: [0x54442f, 0xa8946b, 0xe4d7b2, 0xffdc9a, 4],
  moon: [0x4d4f57, 0x7f828b, 0xb4b6bd, 0x9aa4b8, 5],
  market: [0, 0, 0, 0, 0],
}
function globe(p: Place) {
  const [low, mid, high, air, kind] = looks[p.biome],
    g = new T.Group()
  const col = (v: number) => ({ value: new T.Color(v) })
  const m = new T.Mesh(
    new T.SphereGeometry(p.size, 64, 40),
    new T.ShaderMaterial({
      uniforms: {
        low: col(low),
        mid: col(mid),
        high: col(high),
        air: col(air),
        sun: { value: sunWorld },
        time: { value: 0 },
        seed: { value: p.at[0] * 0.01 },
      },
      vertexShader:
        'varying vec3 o, n, w; void main(){ o = normalize(position); n = normalize(mat3(modelMatrix) * normal); w = (modelViewMatrix * vec4(position, 1.)).xyz; n = normalize(normalMatrix * normal); gl_Position = projectionMatrix * vec4(w, 1.); }',
      fragmentShader: `varying vec3 o, n, w; uniform vec3 low, mid, high, air, sun; uniform float time, seed; ${noise}
        void main(){ vec3 p = o * 2.4 + seed; float a = fbm(p + fbm(p * 1.7) * 1.2), b = fbm(o * 9. + seed);
          ${kind === 5 ? 'float cr = 0.; for (int i = 0; i < 3; i++) { float s = 3. + float(i) * 4.; vec3 c = floor(o * s) + .5; float r = h3(c + seed); float d = length(o * s - c) ; cr += smoothstep(.45, .36, d) * step(.35, r) * .3 - smoothstep(.1, .0, abs(d - .42)) * .22 * step(.35, r); } a -= cr;' : ''}
          vec3 c = mix(low, mid, smoothstep(.38, .52, a)); c = mix(c, high, smoothstep(.55, .78, a + b * .2)); c *= .75 + b * .5;
          vec3 light = vec3(0.);
          ${kind === 2 ? 'float cracks = smoothstep(.05, .0, abs(fbm(o * 6. + 3.) - .5)); light += vec3(3.2, .75, .12) * cracks * (.7 + .3 * sin(time + a * 20.));' : ''}
          ${kind === 3 ? 'light += high * smoothstep(.62, .8, fbm(o * 11.)) * .7;' : ''}
          ${kind === 0 ? 'float cloud = smoothstep(.52, .72, fbm(o * 4. + vec3(time * .01, 0., 3.))); c = mix(c, vec3(.92, .97, .95), cloud * .75);' : ''}
          ${kind === 1 ? 'c = mix(c, vec3(.28, .5, .62), smoothstep(.03, .0, abs(fbm(o * 5.) - .5)) * .8);' : ''}
          ${kind === 4 ? 'c *= .72 + .4 * smoothstep(.3, .7, sin(o.y * 34. + b * 7.) * .5 + .5);' : ''}
          vec3 N = normalize(n + (vec3(fbm(o * 14.), fbm(o * 14. + 9.), fbm(o * 14. + 17.)) - .5) * .35), S = normalize((viewMatrix * vec4(sun, 0.)).xyz);
          float lit = max(0., dot(N, S)), rim = pow(1. - max(0., dot(normalize(-w), n)), 3.);
          gl_FragColor = vec4(c * (lit * 2.1 + .03) + light + air * rim * (.12 + 1.1 * max(0., dot(n, S) + .25)), 1.); }`,
    }),
  )
  g.add(m)
  const halo = new T.Mesh(
    new T.SphereGeometry(p.size * 1.09, 48, 32),
    new T.ShaderMaterial({
      side: T.BackSide,
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      uniforms: { air: col(air), sun: { value: sunWorld } },
      vertexShader:
        'varying vec3 n, w; void main(){ n = normalize(normalMatrix * normal); w = (modelViewMatrix * vec4(position, 1.)).xyz; gl_Position = projectionMatrix * vec4(w, 1.); }',
      fragmentShader: `varying vec3 n, w; uniform vec3 air, sun; void main(){ vec3 S = normalize((viewMatrix * vec4(sun, 0.)).xyz); float e = max(0., dot(normalize(w), n)); float k = smoothstep(0., .42, e) * smoothstep(.0, .3, e);
        gl_FragColor = vec4(air * pow(k, 2.) * .9 * max(.05, dot(n, S) + .45), 1.); }`,
    }),
  )
  if (p.biome !== 'moon') g.add(halo)
  if (p.biome === 'violet' || p.biome === 'bones') {
    const ring = new T.Mesh(
      new T.RingGeometry(p.size * 1.35, p.size * 2.05, 90, 1).rotateX(-1.15),
      new T.ShaderMaterial({
        side: T.DoubleSide,
        transparent: true,
        depthWrite: false,
        uniforms: { c: col(high) },
        vertexShader:
          'varying vec3 o; void main(){ o = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
        fragmentShader: `varying vec3 o; uniform vec3 c; ${noise} void main(){ float r = length(o); float k = n3(vec3(r * .5, 0., 0.)) * .7 + n3(vec3(r * 2.1, 3., 0.)) * .4; gl_FragColor = vec4(c * .75 * (.5 + k), smoothstep(.35, .8, k) * .7); }`,
      }),
    )
    g.add(ring)
  }
  return { g, spin: m }
}
function station(p: Place, mat: T.Material) {
  const g = new T.Group(),
    turn = new T.Group(),
    c = new Clay(),
    r = rng(p.name.length * 991)
  const steel = { metal: 0.6, rough: 0.5 }
  if (p.kind === 'market') {
    // A ring city around a spindle.
    c.ring(0x7f8694, 0, 0, 0, 46, 5.4, { ...steel, rot: [Math.PI / 2, 0, 0] })
    c.ring(0xd9622b, 0, 5.2, 0, 46, 0.9, { rot: [Math.PI / 2, 0, 0], rough: 0.6 })
    c.ring(0xffc26a, 0, 0, 0, 51.6, 0.5, { rot: [Math.PI / 2, 0, 0], glow: 2.6 })
    c.tube(0x6a7180, 0, 0, 0, 15, 46, 15, { ...steel, sides: 16 })
    c.tube(0x8f96a4, 0, 25, 0, 8, 18, 8, { ...steel, sides: 12 })
    c.ball(0x5ce1ff, 0, 36, 0, 6, 6, 6, { glow: 2.2 })
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3
      c.limb(0x7f8694, [0, 0, 0], [Math.cos(a) * 46, 0, Math.sin(a) * 46], 2, 1.7, steel)
    }
    for (let i = 0; i < 70; i++) {
      const a = r() * 6.28,
        h = 3 + r() * 11,
        q = 43 + r() * 6
      c.box(
        [0x8b7f74, 0x6e7788, 0xa0907c, 0x586274][i % 4],
        Math.cos(a) * q,
        4 + h / 2,
        Math.sin(a) * q,
        2.4 + r() * 2.4,
        h,
        2.4 + r() * 2.4,
        { ...steel, rot: [0, -a, 0] },
      )
      c.box(
        [0xffc26a, 0x5ce1ff, 0xff6bd6, 0x74ff9c][i % 4],
        Math.cos(a) * (q + 1.9),
        3 + h * 0.7,
        Math.sin(a) * (q + 1.9),
        0.4,
        h * 0.35,
        1.4,
        { glow: 2.4, rot: [0, -a, 0] },
      )
    }
  } else {
    c.tube(0x8f96a4, 0, 0, 0, 9, 16, 9, { ...steel, sides: 14 })
    c.ring(0xd9622b, 0, 0, 0, 15, 1, { rot: [Math.PI / 2, 0, 0], rough: 0.6 })
    for (let i = 0; i < 4; i++) {
      const a = i * 1.571
      c.limb(0x6a7180, [0, 0, 0], [Math.cos(a) * 15, 0, Math.sin(a) * 15], 0.8, 0.8, steel)
      c.tube(0xd8cfbb, Math.cos(a) * 15, 0, Math.sin(a) * 15, 6, 11, 6, { ...steel, sides: 14 })
      c.ring(0xffc26a, Math.cos(a) * 15, 3.4, Math.sin(a) * 15, 3.1, 0.24, {
        rot: [Math.PI / 2, 0, 0],
        glow: 2.6,
      })
    }
    c.box(0xffc26a, 0, 13, 0, 13, 4.4, 1, { glow: 1.7 })
    c.box(0x2b303a, 0, 13, 0, 12, 3.4, 1.3)
    // F U E L in blocks.
    const font = ['1110010011000100', '1010101010101010', '1110100011101000', '1000100010001110']
    font.forEach((l, i) =>
      [...l].forEach(
        (b, k) =>
          b === '1' &&
          [-1, 1].forEach((s) =>
            c.box(
              0xff8a3a,
              s * (-4.2 + i * 2.8 + (k % 4) * 0.55),
              14 - Math.floor(k / 4) * 0.65,
              s * 0.72,
              0.5,
              0.6,
              0.2,
              { glow: 3 },
            ),
          ),
      ),
    )
    c.limb(0x6a7180, [0, 8, 0], [0, 11, 0], 0.5, 0.5, steel)
  }
  solid(turn, c, mat, false)
  g.add(turn)
  return { g, spin: turn }
}
export type Cosmos = {
  root: T.Group
  sky: T.Mesh
  update: (dt: number, t: number, taken: number[]) => void
  worlds: Map<string, T.Group>
}
export function cosmos(): Cosmos {
  const root = new T.Group(),
    worlds = new Map<string, T.Group>(),
    spins: T.Object3D[] = [],
    mat = clayMaterial({ detail: 0.5 }),
    sky = dome()
  for (const p of places) {
    const q = p.kind === 'market' || p.kind === 'fuel' ? station(p, mat) : globe(p)
    q.g.position.set(...p.at)
    root.add(q.g)
    worlds.set(p.id, q.g)
    spins.push(q.spin)
  }
  // Five boulder shapes with pushed-in noise.
  const stone = clayMaterial({ flat: true, detail: 0.9 })
  const m4 = new T.Matrix4(),
    e = new T.Euler(),
    q4 = new T.Quaternion()
  for (let k = 0; k < 5; k++) {
    const r = rng(300 + k),
      geo = new T.IcosahedronGeometry(1, 3),
      P = geo.getAttribute('position')
    const dents = Array.from({ length: 9 }, () => new T.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).normalize())
    const v = new T.Vector3()
    for (let i = 0; i < P.count; i++) {
      v.fromBufferAttribute(P, i)
      let s = 1
      for (const d of dents) s -= Math.max(0, v.dot(d) - 0.72) * 0.9
      s += (Math.sin(v.x * 7 + k) * Math.cos(v.y * 6) + Math.sin(v.z * 9)) * 0.04
      v.multiplyScalar(s)
      P.setXYZ(i, v.x, v.y * 0.86, v.z)
    }
    geo.computeVertexNormals()
    const c = new Clay()
    c.mesh(geo, [0x7a6a5c, 0x6b6670, 0x85705a, 0x5d6170, 0x7b6d72][k], 0, 0, 0, 1, 1, 1, { rough: 0.95 })
    const list = rocks.filter((o) => o.n === k),
      mesh = new T.InstancedMesh(c.build(), stone, list.length)
    list.forEach((o, i) =>
      mesh.setMatrixAt(
        i,
        m4.compose(
          new T.Vector3(o.x, o.y, o.z),
          q4.setFromEuler(e.set(o.x, o.y, o.z)),
          new T.Vector3(o.r, o.r, o.r),
        ),
      ),
    )
    mesh.frustumCulled = false
    root.add(mesh)
  }
  const pod = new Clay()
    .tube(0xd9622b, 0, 0, 0, 1.8, 3.2, 1.8, { rough: 0.5, metal: 0.3 })
    .tube(0xd8cfbb, 0, 0, 0, 1.94, 0.9, 1.94, { rough: 0.5 })
    .ring(0x74ff9c, 0, 0, 0, 1.7, 0.12, { rot: [Math.PI / 2, 0, 0], glow: 3 })
    .build()
  const beam = new T.MeshBasicMaterial({
    color: 0x74ff9c,
    transparent: true,
    opacity: 0.2,
    blending: T.AdditiveBlending,
    depthWrite: false,
    fog: false,
    side: T.DoubleSide,
  })
  const cans = pods.map((p) => {
    const g = new T.Group()
    g.position.set(p.x, p.y, p.z)
    const m = new T.Mesh(pod, mat)
    g.add(m, new T.Mesh(new T.CylinderGeometry(0.4, 0.4, 60, 8, 1, true), beam))
    root.add(g)
    return g
  })
  return {
    root,
    sky,
    worlds,
    update(dt, t, taken) {
      for (const s of spins) {
        s.rotation.y += dt * 0.012
        const u = ((s as T.Mesh).material as T.ShaderMaterial)?.uniforms
        if (u?.time) u.time.value = t
      }
      cans.forEach((c, i) => {
        c.visible = !taken[i]
        c.children[0].rotation.set(t * 0.4 + i, t * 0.6, 0)
      })
    },
  }
}
