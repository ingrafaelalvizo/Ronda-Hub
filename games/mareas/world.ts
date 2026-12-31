// Backdrops of the three courses: light, water, landmarks and wildlife around the hole.
import * as T from 'three'
import { rng } from '../common/net'
import type { Root, World } from '../common/stage'
import { Clay } from './clay'
import { gust, sea } from './green'
import { crab } from './props'

export type Scene = { update: (dt: number, t: number, f: number, cheer: number) => void }
const noise = `
float h2(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h2(i), h2(i + vec2(1,0)), f.x), mix(h2(i + vec2(0,1)), h2(i + 1.), f.x), f.y); }`
function water(w: World, time: { value: number }, near: number, far: number, foam: number, rough: number) {
  const g = new T.CircleGeometry(420, 64).rotateX(-Math.PI / 2),
    m = new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.16, metalness: 0.05 })
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, {
      time,
      near: { value: new T.Color(near) },
      far: { value: new T.Color(far) },
      foam: { value: new T.Color(foam) },
    })
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vAt;')
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvAt = (modelMatrix * vec4(position, 1.)).xyz;',
      )
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>\nvarying vec3 vAt; uniform float time; uniform vec3 near, far, foam;${noise}
        float swell(vec2 p){ float t = time * ${(0.7 * rough).toFixed(2)};
          return n2(p * .32 + vec2(t * .5, t * .3)) * 1.1 + n2(p * .9 - vec2(t * .7, -t * .2)) * .45 + n2(p * 2.6 + t * .9) * .15; }`,
      )
      .replace(
        '#include <color_fragment>',
        `float away = length(vAt.xz - vec2(1., -12.)), top = swell(vAt.xz);
        vec3 c = mix(near, far, smoothstep(7., 46., away + top * 6.));
        c *= .84 + top * .2;
        float shore = smoothstep(17., 8., away);
        // Caustic net in the shallows
        vec2 q = vAt.xz * .75 + vec2(sin(vAt.z * .8 + time * .7), cos(vAt.x * .7 + time * .6)) * .35;
        float net = pow(1. - abs(n2(q + time * .12) * 2. - 1.), 7.);
        c += foam * net * .09 * shore;
        float crest = smoothstep(${(1.32 - rough * 0.1).toFixed(2)}, 1.42, top) * smoothstep(120., 20., away);
        c = mix(c, foam, crest * .7);
        diffuseColor.rgb = c;`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `float e = .12, fade = 1. / (1. + length(vViewPosition) * .03);
        vec2 slope = vec2(swell(vAt.xz + vec2(e, 0.)) - top, swell(vAt.xz + vec2(0., e)) - top) / e * .3 * fade;
        normal = normalize((viewMatrix * vec4(-slope.x, 1., -slope.y, 0.)).xyz);`,
      )
  }
  const mesh = new T.Mesh(g, m)
  mesh.position.set(0, sea, -12)
  mesh.receiveShadow = true
  w.scene.add(mesh)
}
function peep(c: Clay, fur: number, coat: number) {
  return c
    .orb(coat, 0, 0.26, 0, 0.42, 0.52, 0.38, undefined, 12)
    .orb(fur, 0, 0.62, 0, 0.4, 0.36, 0.36, undefined, 12)
    .orb(fur, -0.15, 0.79, 0, 0.12, 0.13, 0.08, undefined, 8)
    .orb(fur, 0.15, 0.79, 0, 0.12, 0.13, 0.08, undefined, 8)
    .orb(0x1b1720, -0.08, 0.65, 0.17, 0.06, 0.08, 0.04, undefined, 8)
    .orb(0x1b1720, 0.08, 0.65, 0.17, 0.06, 0.08, 0.04, undefined, 8)
    .orb(0xfff0d8, 0, 0.57, 0.16, 0.16, 0.1, 0.09, undefined, 8)
}
// Spectators on a raft. They bob, turn to the ball and jump when somebody scores.
function crowd(w: World, x: number, z: number, turn: number, deck: [number, number]) {
  const raft = w.group(w.scene, x, sea, z)
  raft.rotation.y = turn
  const c = new Clay()
  for (let row = 0; row < 3; row++) {
    for (let i = 0; i < 9; i++)
      c.box(i % 2 ? deck[0] : 0xc78746, (i - 4) * 0.62, 0.22 + row * 0.42, -row * 0.95, 0.6, 0.18, 0.9)
    c.box(0x7b4e2c, 0, 0.02 + row * 0.21, -row * 0.95, 5.5, 0.3 + row * 0.42, 0.7)
  }
  for (const s of [-1, 1]) c.rod(0xfff1d6, s * 2.95, 1.5, -2.2, 0.05, 3)
  for (let i = 0; i < 9; i++)
    c.add(
      new T.ConeGeometry(0.2, 0.34, 3),
      [deck[1], 0xffffff, 0xffc94a][i % 3],
      (i - 4) * 0.66,
      2.62 + ((i - 4) / 4) ** 2 * 0.24,
      -2.2,
      [Math.PI, 0, 0],
    )
  c.mesh(w, raft, { detail: 0.6 })
  const r = rng(77),
    fans = Array.from({ length: 13 }, (_, i) => {
      const row = i < 5 ? 0 : i < 9 ? 1 : 2,
        n = row ? i - (row === 1 ? 5 : 9) : i,
        g = w.group(raft, (n - (row ? 1.5 : 2)) * 1.08 + r() * 0.2, 0.31 + row * 0.42, -row * 0.95)
      peep(
        new Clay(),
        [0xf0a04b, 0x9c6b45, 0xd9dee8, 0x7f8aa3][i % 4],
        [0xff6a4d, 0x3f8fd0, 0xffc94a, 0x57b86b, 0xb57bff][i % 5],
      ).mesh(w, g, { rough: 0.8 })
      return { g, seed: r() * 9, y: g.position.y }
    })
  return (t: number, cheer: number) => {
    raft.position.y = sea + Math.sin(t * 0.9 + x) * 0.05
    raft.rotation.z = Math.sin(t * 0.7 + x) * 0.012
    for (const q of fans) {
      const hop = Math.abs(Math.sin(t * 8 + q.seed)) * cheer
      q.g.position.y = q.y + hop * 0.5
      q.g.scale.set(1, 1 + Math.sin(t * 2.2 + q.seed) * 0.025 - (cheer ? (0.4 - hop) * 0.1 * cheer : 0), 1)
      q.g.rotation.y = Math.sin(t * 0.5 + q.seed) * 0.35
    }
  }
}
function flock(w: World, n: number, color: number, tip: number, high: number, wide: number, tempo: number) {
  const birds = Array.from({ length: n }, (_, i) => {
    const g = w.group(w.scene)
    new Clay()
      .orb(color, 0, 0, 0, 0.26, 0.22, 0.8)
      .orb(color, 0, 0.1, 0.4, 0.22)
      .add(new T.ConeGeometry(0.05, 0.18, 6), 0xffa53c, 0, 0.09, 0.56, [Math.PI / 2])
      .mesh(w, g)
    const wings = [-1, 1].map((s) => {
      const q = w.group(g, s * 0.08, 0.05, 0)
      new Clay()
        .box(color, s * 0.42, 0, 0, 0.84, 0.03, 0.3, undefined, 0.015)
        .box(tip, s * 0.95, 0, -0.05, 0.34, 0.025, 0.2, undefined, 0.012)
        .mesh(w, q)
      return q
    })
    return { g, wings, seed: i * 2.4 }
  })
  return (t: number) => {
    for (const { g, wings, seed } of birds) {
      const a = t * tempo + seed,
        r = wide * (0.7 + 0.3 * Math.sin(seed * 3))
      g.position.set(Math.cos(a) * r, high + Math.sin(t * 0.6 + seed) * 1.4, -14 + Math.sin(a) * r * 0.8)
      g.rotation.set(0, -a, 0.3)
      const flap = Math.sin(t * 7 + seed) * (Math.sin(t * 0.7 + seed) > -0.1 ? 0.55 : 0.08)
      wings[0].rotation.z = -flap
      wings[1].rotation.z = flap
    }
  }
}
function boat(w: World, x: number, z: number, turn: number, hull: number, sail: number | null, size = 1) {
  const g = w.group(w.scene, x, sea, z)
  g.rotation.y = turn
  g.scale.setScalar(size)
  const shape = new T.CapsuleGeometry(0.85, 2.4, 6, 18).rotateX(Math.PI / 2),
    c = new Clay().add(shape, hull, 0, 0.1, 0, [], [1, 0.8, 1])
  c.box(0xc98f55, 0, 0.62, 0, 1.36, 0.1, 3.1, undefined, 0.05).ring(0xfff6e4, 0, 0.66, 0, 0.8, 0.07, [
    Math.PI / 2,
  ])
  if (sail !== null) {
    c.rod(0x8f5a2c, 0, 2.4, 0.2, 0.055, 3.7)
    const cut = new T.Shape([new T.Vector2(0, 0), new T.Vector2(1.7, 0.1), new T.Vector2(0, 3)])
    c.add(new T.ExtrudeGeometry(cut, { depth: 0.03, bevelEnabled: false }), sail, 0, 1.05, 0.1, [
      0,
      Math.PI / 2,
      0,
    ])
    c.add(
      new T.ExtrudeGeometry(cut, { depth: 0.03, bevelEnabled: false }),
      0xffffff,
      0,
      1.05,
      0.34,
      [0, -Math.PI / 2, 0],
      [0.7, 0.85, 1],
    )
  } else
    c.box(0xfff6e4, 0, 1.1, -0.4, 1, 0.9, 1.2, undefined, 0.1)
      .box(0x6fcbe8, 0, 1.22, 0.22, 0.8, 0.36, 0.06)
      .box(hull, 0, 1.6, -0.4, 1.2, 0.12, 1.4)
      .rod(0xffc94a, 0.2, 1.95, -0.6, 0.13, 0.6)
  c.mesh(w, g, { rough: 0.55 })
  return (t: number) => {
    g.position.y = sea + Math.sin(t * 0.9 + x) * 0.1
    g.rotation.z = Math.sin(t * 0.8 + z) * 0.06
    g.rotation.x = Math.sin(t * 0.65 + x * 2) * 0.04
  }
}
function tower(
  w: World,
  parent: Root,
  x: number,
  z: number,
  high: number,
  a: number,
  b: number,
  light: number,
) {
  const g = w.group(parent, x, sea, z),
    c = new Clay()
  for (let i = 0; i < 6; i++) {
    const r = 1.9 - i * 0.16
    c.rod(i % 2 ? a : b, 0, (i + 0.5) * high * 0.13, 0, r, high * 0.13, undefined, r - 0.16, 28)
  }
  const y = high * 0.78
  c.rod(0x26304a, 0, y + 0.1, 0, 1.35, 0.22, undefined, 1.35, 28)
  for (let i = 0; i < 10; i++)
    c.rod(
      0x26304a,
      Math.cos(i * 0.628) * 1.25,
      y + 0.5,
      Math.sin(i * 0.628) * 1.25,
      0.03,
      0.7,
      undefined,
      0.03,
      6,
    )
  c.ring(0x26304a, 0, y + 0.85, 0, 1.25, 0.035, [Math.PI / 2])
  c.rod(0x26304a, 0, y + 2.1, 0, 1.05, 0.9, undefined, 0.08, 24).orb(0xffc94a, 0, y + 2.65, 0, 0.22)
  for (let i = 0; i < 3; i++) c.box(0x26304a, 0, 1.6 + i * 2.4, 1.86 - i * 0.24, 0.42, 0.62, 0.1)
  c.mesh(w, g, { rough: 0.6 })
  new Clay().rod(0xffdf96, 0, y + 0.95, 0, 0.72, 1.5, undefined, 0.72, 20).mesh(w, g, { glow: light })
  return { g, y: y + 0.95 }
}
function rocks(w: World, color: number[], seed: number, list: [x: number, z: number, size: number][]) {
  const r = rng(seed),
    c = new Clay()
  for (const [x, z, s] of list)
    for (let i = 0; i < 6; i++) {
      const g = new T.IcosahedronGeometry(s * (0.45 + r() * 0.5), 1),
        p = g.getAttribute('position')
      for (let k = 0; k < p.count; k++) {
        const f = 0.86 + 0.22 * Math.sin(p.getX(k) * 5.3 + p.getY(k) * 7.1 + p.getZ(k) * 6.3)
        p.setXYZ(k, p.getX(k) * f, p.getY(k) * f * 0.75, p.getZ(k) * f)
      }
      g.computeVertexNormals()
      c.add(
        g,
        color[Math.floor(r() * color.length)],
        x + (r() - 0.5) * s * 1.7,
        sea + (r() - 0.2) * s * 0.4,
        z + (r() - 0.5) * s * 1.7,
        [0, r() * 6, 0],
      )
    }
  c.mesh(w, w.terrain, { rough: 0.95, detail: 0.9 })
}
function harbour(w: World, time: { value: number }): Scene {
  w.sky(0xffe3bd, 260, 60, { top: 0x4d9fe0, clouds: 0.55, ground: 0x5fb7b5, glow: 1.2 })
  w.light.color.setHex(0xffd397)
  w.light.intensity = 3.5
  w.hemi.color.setHex(0xe6f4ff)
  w.hemi.groundColor.setHex(0xc9a77a)
  w.hemi.intensity = 0.75
  w.light.position.set(-8, 10, 5)
  Object.assign(w.look, {
    exposure: 1,
    saturation: 1.02,
    contrast: 1.05,
    bloom: 0.35,
    shafts: 0.25,
    vignette: 0.26,
  })
  water(w, time, 0x43bdb8, 0x1f7da6, 0xf4fffb, 1)
  // Hill town across the bay
  const r = rng(41),
    town = new Clay(),
    lit = new Clay()
  for (let i = 0; i < 9; i++)
    town.orb(
      [0x6fb457, 0x86c262, 0x5da14e][i % 3],
      -44 + i * 11,
      sea - 1,
      -56 - (i % 3) * 7,
      24,
      12 + (i % 4) * 5,
      18,
      undefined,
      24,
    )
  for (let i = 0; i < 34; i++) {
    const x = -38 + (i % 17) * 4.7 + r() * 1.6,
      row = i < 17 ? 0 : 1,
      z = -44 - row * 5,
      y = row * 3.4 + 0.4,
      high = 2.4 + r() * 1.8,
      wall = [0xffe9c9, 0xffb59e, 0xffd77f, 0xa9dcd6, 0xffffff, 0xf39c88][Math.floor(r() * 6)]
    town.box(wall, x, y + high / 2 - 1, z, 3.1, high + 2, 3, undefined, 0.08)
    town.add(
      new T.ConeGeometry(2.5, 1.5, 4),
      [0xd9583f, 0xc74a3a, 0xe57a4d][i % 3],
      x,
      y + high + 0.72,
      z,
      [0, Math.PI / 4, 0],
      [1, 1, 0.95],
    )
    for (const s of [-0.75, 0.75])
      (r() < 0.4 ? lit : town).box(
        r() < 0.5 ? 0xffe6a0 : 0x4b7fa3,
        x + s,
        y + high * 0.55,
        z + 1.52,
        0.6,
        0.85,
        0.06,
      )
    if (i % 3 === 0) town.box([0xff6a4d, 0x3f8fd0][i % 2], x, y + 0.7, z + 1.9, 2.4, 0.1, 1, [0.35])
  }
  town.box(0xcdb795, 0, -0.3, -41.6, 86, 1.7, 3, undefined, 0.2)
  town.mesh(w, w.terrain, { rough: 0.85, detail: 0.5 })
  lit.mesh(w, w.terrain, { glow: 0.6 })
  tower(w, w.terrain, 17, -33, 13, 0xe8573f, 0xfff6e4, 1.6)
  rocks(w, [0xc9b496, 0xb49d7f, 0xd9c7a8], 5, [
    [17, -33, 3],
    [-14, -24, 1.4],
    [15, -13, 1.1],
    [-17, -5, 1.6],
    [19, 2, 1.7],
    [-11, -33, 1.6],
  ])
  // Moored jetty with crates
  const pier = new Clay()
  for (let i = 0; i < 26; i++)
    pier.box(i % 2 ? 0xc98f55 : 0xb67d45, -14.4, 0.1, -2 - i * 0.62, 2.6, 0.16, 0.58, undefined, 0.02)
  for (let i = 0; i < 6; i++)
    for (const s of [-1, 1])
      pier
        .rod(0x6d4427, -14.4 + s * 1.25, 0, -2.4 - i * 3, 0.13, 2.4)
        .orb(0xfff1d6, -14.4 + s * 1.25, 1.2, -2.4 - i * 3, 0.28, 0.12)
  for (let i = 0; i < 5; i++)
    pier.box(
      [0xe8573f, 0x3f8fb8, 0xd99a55][i % 3],
      -14.9 + (i % 2) * 0.9,
      0.6 + (i === 4 ? 0.8 : 0),
      -5 - i * 2.4,
      0.85,
      0.8,
      0.85,
      [0, i, 0],
      0.05,
    )
  pier.mesh(w, w.terrain, { rough: 0.8, detail: 0.7 })
  const boats = [
      boat(w, -11.8, -6, 0.2, 0xe8573f, null),
      boat(w, -18.4, -14, 2.9, 0x2f6fb0, 0xffd257, 1.1),
      boat(w, 15, -22, 0.8, 0xffffff, 0xff7d6b, 1.2),
      boat(w, 24, -8, 1.9, 0x1f8a86, 0xfff1d6, 1.4),
      boat(w, -27, -28, 1.2, 0xffc94a, 0xffffff, 1.5),
    ],
    fans = [
      crowd(w, 13.2, -6.5, -Math.PI / 2 + 0.15, [0xd9a35f, 0xff6a4d]),
      crowd(w, -10.2, -17.5, Math.PI / 2 - 0.1, [0xd9a35f, 0x3f8fd0]),
    ],
    gulls = flock(w, 7, 0xffffff, 0x4a5568, 8, 20, 0.16),
    crabs = [
      [-12.6, -20.6, 0.7],
      [15, -12.4, 0.8],
    ].map(([x, z, s], i) => {
      const g = w.group(w.scene, x, 0.35, z)
      return { g, z, act: crab(w, g, i ? 0xff8a4d : 0xf0523d, s) }
    })
  return {
    update(_, t, __, cheer) {
      boats.forEach((b) => b(t))
      fans.forEach((q) => q(t, cheer))
      gulls(t)
      for (const { g, z, act } of crabs) {
        g.position.z = z + Math.sin(t * 0.5) * 0.4
        act(t, Math.abs(Math.cos(t * 0.5)), cheer)
      }
      w.audio.loop('sea', 'sea', { gain: 0.16 })
      if (Math.random() < 0.0012) w.audio.play('swipe', { gain: 0.06, rate: 2.6 })
    },
  }
}
function storm(w: World, time: { value: number }): Scene {
  w.sky(0x3d4f78, 190, 34, {
    top: 0x141b3a,
    clouds: 0.75,
    ground: 0x18263f,
    sun: 0xc9d8ff,
    size: 0.05,
    stars: 0.6,
  })
  w.light.color.setHex(0xbfd0ff)
  w.light.intensity = 1.7
  w.hemi.color.setHex(0x9fb4f0)
  w.hemi.groundColor.setHex(0x2f3c5c)
  w.hemi.intensity = 1.25
  w.light.position.set(7, 10, 2)
  Object.assign(w.look, {
    exposure: 1.18,
    saturation: 1.1,
    contrast: 1.06,
    bloom: 0.75,
    threshold: 0.9,
    shafts: 0.1,
    vignette: 0.34,
  })
  water(w, time, 0x2b6f8e, 0x14294d, 0xcfe4ff, 1.8)
  const { g, y } = tower(w, w.terrain, -15, -30, 15, 0xc8443a, 0xe6eaf4, 4),
    top = new T.Vector3(g.position.x, sea + y, g.position.z)
  rocks(w, [0x434b63, 0x525b76, 0x363d53], 9, [
    [-15, -30, 4],
    [-11, -10, 1.8],
    [14, -16, 2.6],
    [17, -29, 3.4],
    [-19, -16, 2.4],
    [15, -2, 2],
    [0, -36, 3],
    [-12, 1, 1.5],
  ])
  const beam = w.group(w.scene, top.x, top.y, top.z)
  for (const s of [0, Math.PI]) {
    const cone = new T.Mesh(
      new T.CylinderGeometry(0.4, 5.5, 46, 28, 1, true)
        .translate(0, -23, 0)
        .rotateX(-Math.PI / 2 + 0.1)
        .rotateY(s),
      new T.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: T.DoubleSide,
        blending: T.AdditiveBlending,
        vertexShader:
          'varying float v; varying vec3 n, e; void main(){ v = uv.y; vec4 p = modelViewMatrix * vec4(position, 1.); n = normalize(normalMatrix * normal); e = normalize(-p.xyz); gl_Position = projectionMatrix * p; }',
        fragmentShader:
          'varying float v; varying vec3 n, e; void main(){ float a = pow(abs(dot(normalize(n), normalize(e))), 2.) * v * v; gl_FragColor = vec4(vec3(1., .86, .56) * a * .55, 1.); }',
      }),
    )
    cone.renderOrder = 30
    beam.add(cone)
  }
  const sweep = new T.SpotLight(0xffe0a0, 900, 60, 0.32, 0.8, 1.5)
  sweep.position.copy(top)
  w.scene.add(sweep, sweep.target)
  // Lanterns along the course
  const posts = new Clay(),
    lamps = new Clay()
  for (const [x, z] of [
    [-6.6, -3],
    [-6.8, -13],
    [-6.4, -22],
    [10, -4],
    [10.4, -13],
    [8.6, -23],
  ]) {
    posts
      .rod(0x6b5340, x, 0.5, z, 0.09, 3)
      .box(0x2c3348, x, 2.02, z, 0.42, 0.08, 0.42)
      .box(0x2c3348, x, 2.62, z, 0.5, 0.1, 0.5)
      .add(new T.ConeGeometry(0.3, 0.26, 4), 0x2c3348, x, 2.78, z, [0, Math.PI / 4])
    posts.add(new T.IcosahedronGeometry(0.95, 1), 0x4a5270, x, sea - 0.1, z, [1, 2, 0], [1.2, 0.8, 1.2])
    lamps.box(0xffb84d, x, 2.32, z, 0.3, 0.5, 0.3)
  }
  posts.mesh(w, w.terrain)
  lamps.mesh(w, w.terrain, { glow: 3.2 })
  for (const [x, z] of [
    [-5.6, -8],
    [9, -17],
  ]) {
    const l = new T.PointLight(0xffb566, 46, 15, 1.7)
    l.position.set(x, 3, z)
    w.scene.add(l)
  }
  const fans = [crowd(w, 13.6, -9, -Math.PI / 2 + 0.1, [0x8f7350, 0xffc14d])],
    ship = boat(w, 26, -40, 1.3, 0x7a3a34, 0xd8d2c4, 2.6),
    n = 420,
    rain = new T.LineSegments(
      new T.BufferGeometry(),
      new T.LineBasicMaterial({ color: 0xa9c4ff, transparent: true, opacity: 0.32 }),
    ),
    drops = new Float32Array(n * 6),
    r = rng(3),
    seeds = Array.from({ length: n }, () => [r() * 34 - 16, r() * 14, r() * 38 - 33, 0.8 + r() * 0.5])
  rain.geometry.setAttribute('position', new T.BufferAttribute(drops, 3))
  rain.frustumCulled = false
  w.scene.add(rain)
  let flash = 0,
    next = 7
  return {
    update(dt, t, f, cheer) {
      const wind = gust(f / 60)
      beam.rotation.y = -t * 0.45
      sweep.target.position.set(top.x + Math.sin(-t * 0.45) * -30, sea, top.z + Math.cos(-t * 0.45) * -30)
      ship(t)
      fans.forEach((q) => q(t, cheer))
      seeds.forEach(([x, y, z, v], i) => {
        const h = 13 - ((y + t * 15 * v) % 14),
          k = x + (13 - h) * 0.2 * wind
        drops.set([k, h, z, k - 0.09 * wind, h + 0.5, z], i * 6)
      })
      rain.geometry.getAttribute('position').needsUpdate = true
      if ((next -= dt) < 0) {
        next = 9 + Math.random() * 14
        flash = w.props.reducedMotion ? 0 : 1
        w.audio.play('thunder', { gain: 0.32 })
      }
      flash = Math.max(0, flash - dt * 2.6)
      w.hemi.intensity = 1.25 + flash * (0.6 + 0.4 * Math.sin(t * 70)) * 2.2
      w.audio.loop('sea', 'sea', { gain: 0.2 })
      w.audio.loop('rain', 'rain', { gain: 0.07 })
      w.audio.loop('wind', 'wind', { gain: 0.05 + wind * 0.06 })
    },
  }
}
function garden(w: World, time: { value: number }): Scene {
  w.sky(0x1f7fa8, 80, 12, { top: 0x6fd0e8, ground: 0x0d4c6e, sun: 0xeaffff, size: 0.2, glow: 1.6, haze: 0.8 })
  w.light.color.setHex(0xd8fbff)
  w.light.intensity = 2.3
  w.hemi.color.setHex(0xaef0ff)
  w.hemi.groundColor.setHex(0x3f6f9a)
  w.hemi.intensity = 0.8
  w.light.position.set(-4, 11, 3)
  Object.assign(w.look, {
    exposure: 0.98,
    saturation: 1.05,
    contrast: 1.04,
    bloom: 0.6,
    shafts: 0.6,
    vignette: 0.3,
  })
  // Sand floor with drifting caustics
  const bed = new T.Mesh(
      new T.PlaneGeometry(220, 220, 90, 90).rotateX(-Math.PI / 2),
      new T.MeshStandardMaterial({ roughness: 1 }),
    ),
    p = bed.geometry.getAttribute('position')
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      z = p.getZ(i),
      d = Math.hypot(x, z)
    p.setY(i, -3.4 + Math.sin(x * 0.21) * Math.cos(z * 0.17) * 0.7 + Math.max(0, d - 26) * 0.11)
  }
  bed.geometry.computeVertexNormals()
  bed.material.onBeforeCompile = (s) => {
    s.uniforms.time = time
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vAt;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt = position;')
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vAt; uniform float time;' + noise)
      .replace(
        '#include <color_fragment>',
        `vec2 q = vAt.xz * .55 + vec2(sin(vAt.z * .5 + time * .5), cos(vAt.x * .5 + time * .45)) * .5;
        float net = pow(1. - abs(n2(q + time * .1) * 2. - 1.), 6.) + .5 * pow(1. - abs(n2(q * 1.9 - time * .13) * 2. - 1.), 6.);
        diffuseColor.rgb = vec3(.3, .42, .46) * (.86 + .1 * sin(vAt.x * 3. + n2(vAt.xz) * 5.)) + vec3(.3, .75, .8) * net * .4;`,
      )
  }
  bed.position.z = -12
  bed.receiveShadow = true
  w.scene.add(bed)
  const r = rng(21),
    reef = new Clay(),
    kelp = new Clay()
  for (let i = 0; i < 60; i++) {
    const side = i % 2 ? 1 : -1,
      x = side * (9.5 + r() * 24) + 1.5,
      z = 6 - r() * 50,
      s = 0.7 + r() * 1.6,
      y = -3.3 + Math.max(0, Math.hypot(x, z + 12) - 26) * 0.11,
      hue = [0xff7f9f, 0xffa75e, 0xb27cff, 0x54d6c4, 0xffd35c, 0xff5f7a][Math.floor(r() * 6)]
    if (i % 4 === 0)
      for (let k = 0; k < 7; k++)
        reef.pill(
          hue,
          x + Math.cos(k * 0.9) * s * 0.45,
          y + s * (0.9 + (k % 3) * 0.3),
          z + Math.sin(k * 0.9) * s * 0.45,
          0.14 * s,
          s * (1.2 + (k % 3) * 0.5),
          [Math.sin(k) * 0.25, 0, Math.cos(k) * 0.25],
        )
    else if (i % 4 === 1)
      reef
        .orb(hue, x, y + s * 0.4, z, s * 1.9, s * 1.5, s * 1.9)
        .orb(0xffffff, x + s * 0.4, y + s * 0.9, z + s * 0.6, s * 0.2)
    else if (i % 4 === 2)
      for (let k = 0; k < 4; k++)
        reef.add(
          new T.CylinderGeometry(s * (0.9 - k * 0.12), s * 0.15, s * 0.3, 14),
          hue,
          x + Math.sin(k * 2) * 0.5,
          y + 0.5 + k * s * 0.5,
          z + Math.cos(k * 2) * 0.5,
        )
    else
      for (let k = 0; k < 5; k++)
        kelp.box(
          [0x2f9f6b, 0x4bbd72, 0x1f8560][k % 3],
          x + Math.sin(k * 2.4) * 0.6,
          y + 2.6 + (k % 3) * 0.8,
          z + Math.cos(k * 2.4) * 0.6,
          0.3,
          6 + (k % 3) * 1.6,
          0.06,
          [0, k, 0.06],
          0.03,
        )
  }
  reef.mesh(w, w.terrain, { rough: 0.7, detail: 0.6 })
  kelp.mesh(w, w.terrain, { rough: 0.6, sway: 0.5, detail: 0.2 })
  // Glass domes of the garden
  const glass = new T.MeshStandardMaterial({
    color: 0xc8f8ff,
    roughness: 0.04,
    metalness: 0.2,
    transparent: true,
    opacity: 0.22,
    depthWrite: false,
  })
  const inner = new Clay(),
    glow = new Clay()
  for (const [x, z, s] of [
    [-17, -30, 7],
    [18, -34, 8.5],
    [1, -48, 11],
    [-24, -10, 5],
    [22, -10, 5.5],
  ]) {
    const dome = new T.Mesh(new T.SphereGeometry(s, 36, 18, 0, Math.PI * 2, 0, Math.PI / 2), glass)
    dome.position.set(x, -3, z)
    w.terrain.add(dome)
    inner.ring(0xffe3ef, x, -2.8, z, s, 0.22, [Math.PI / 2])
    for (let k = 0; k < 4; k++)
      inner.add(new T.TorusGeometry(s, 0.08, 6, 40, Math.PI), 0xffe3ef, x, -3, z, [0, (k * Math.PI) / 4, 0])
    inner
      .rod(0x8a5a44, x, -1.6, z, s * 0.06, s * 0.6)
      .orb(0xff8fb8, x, s * 0.15, z, s * 0.7, s * 0.5, s * 0.7)
      .orb(0xffb7d0, x + s * 0.2, s * 0.3, z, s * 0.4, s * 0.35, s * 0.4)
    for (let k = 0; k < 6; k++)
      glow.orb(
        0xffe28a,
        x + Math.cos(k * 1.05) * s * 0.6,
        -2 + (k % 3) * 0.7,
        z + Math.sin(k * 1.05) * s * 0.6,
        0.3,
        0.3,
        0.3,
        undefined,
        8,
      )
  }
  inner.mesh(w, w.terrain, { rough: 0.6 })
  glow.mesh(w, w.terrain, { glow: 2.4 })
  // Fish schools share one geometry per color
  const schools = [0xffc23f, 0xff7a5c, 0x6fd8ff].map((color, k) => {
    const c = new Clay()
        .orb(color, 0, 0, 0, 0.16, 0.3, 0.52, undefined, 10)
        .add(new T.ConeGeometry(0.16, 0.24, 4), color, 0, 0, -0.33, [Math.PI / 2], [0.3, 1, 1])
        .orb(0x14202c, 0.07, 0.04, 0.16, 0.05, 0.05, 0.05, undefined, 6)
        .orb(0x14202c, -0.07, 0.04, 0.16, 0.05, 0.05, 0.05, undefined, 6),
      m = new T.InstancedMesh(
        c.geometry(),
        new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.35 }),
        16,
      )
    m.frustumCulled = false
    w.scene.add(m)
    return { m, k }
  })
  const jellies = Array.from({ length: 6 }, (_, i) => {
      const g = w.group(w.scene),
        color = [0xff9ad0, 0xa99cff, 0x7fe9e6][i % 3]
      new Clay()
        .add(new T.SphereGeometry(0.6, 18, 10, 0, 6.3, 0, 1.7), color)
        .mesh(w, g, { opacity: 0.55, glow: 0.9 })
      const legs = w.group(g)
      const c = new Clay()
      for (let k = 0; k < 7; k++)
        c.pill(color, Math.cos(k * 0.9) * 0.34, -0.7, Math.sin(k * 0.9) * 0.34, 0.025, 1.3)
      c.mesh(w, legs, { opacity: 0.5, glow: 0.7 })
      return { g, legs, x: (i % 2 ? 1 : -1) * (8 + i * 1.7) + 1, z: -4 - i * 5, seed: i * 1.9 }
    }),
    fans = [crowd(w, 13.4, -8, -Math.PI / 2 + 0.1, [0xf2c7a0, 0xff7fb0])],
    o = new T.Object3D()
  return {
    update(dt, t, _, cheer) {
      for (const { m, k } of schools) {
        for (let i = 0; i < 16; i++) {
          const a = t * (0.22 + k * 0.05) * (k % 2 ? -1 : 1) + k * 2 + (i % 4) * 0.07 + i * 0.02,
            rad = 13 + k * 4 + (i % 5) * 0.5,
            dir = k % 2 ? -1 : 1
          o.position.set(
            Math.cos(a) * rad + 1,
            0.4 + k * 1.3 + Math.sin(t + i) * 0.35 + (i % 3) * 0.4,
            -13 + Math.sin(a) * rad,
          )
          o.rotation.set(0, (dir > 0 ? 0 : Math.PI) - a + Math.sin(t * 9 + i) * 0.16, 0)
          o.updateMatrix()
          m.setMatrixAt(i, o.matrix)
        }
        m.instanceMatrix.needsUpdate = true
      }
      for (const j of jellies) {
        const k = Math.sin(t * 1.8 + j.seed)
        j.g.position.set(j.x + Math.sin(t * 0.2 + j.seed) * 1.5, 1.6 + Math.sin(t * 0.33 + j.seed) * 1.4, j.z)
        j.g.scale.set(1 + k * 0.12, 1 - k * 0.12, 1 + k * 0.12)
        j.legs.rotation.x = Math.sin(t * 1.8 + j.seed - 1) * 0.16
      }
      fans.forEach((q) => q(t, cheer))
      if (Math.random() < dt * 5)
        w.fx.emit(Math.random() * 26 - 12, -3, -Math.random() * 28, {
          sprite: 'ring',
          n: 1,
          color: 0xe2ffff,
          size: 0.1 + Math.random() * 0.14,
          life: 4,
          speed: 1.6,
          dir: [0, 1, 0],
          spread: 0.1,
          gravity: -0.2,
          add: 0.5,
          alpha: 0.6,
        })
      w.audio.loop('sea', 'sea', { gain: 0.1, tone: 0.5 })
      if (Math.random() < 0.004) w.audio.play('bubble', { gain: 0.12 })
    },
  }
}
export const backdrop = (w: World, course: number, time: { value: number }) =>
  [harbour, storm, garden][course](w, time)
