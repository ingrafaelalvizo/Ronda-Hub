// The two coast roads: terrain grown around the course, road surface, rails, villages, tunnel and sea.
import * as T from 'three'
import type { World } from '../common/stage'
import { clamp, rng } from '../common/net'
import { edges, paved, place, type Course } from './course'
import { boards } from './town'
import {
  Blocks,
  Kit,
  Quads,
  facade,
  freeze,
  glowMaterial,
  leafy,
  matrix,
  neon,
  night,
  noiseCode,
  pool,
  scatter,
  solid,
  water,
} from './kit'
const smooth = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a), 0, 1)
  return t * t * (3 - 2 * t)
}
function asphalt() {
  const m = new T.MeshStandardMaterial({ color: 0x33353d, roughness: 0.7 })
  m.onBeforeCompile = (s) => {
    s.uniforms.night = night
    s.vertexShader = s.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nattribute vec2 lane; varying vec2 vLane; varying vec3 vRoad;',
      )
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLane = lane; vRoad = position;')
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>\nvarying vec2 vLane; varying vec3 vRoad; uniform float night;\n${noiseCode}
        float wet = 0.; float band(float v, float c, float h){ float e = fwidth(v) * .8 + .004; return smoothstep(c - h - e, c - h + e, v) * (1. - smoothstep(c + h - e, c + h + e, v)); }`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        {
          float x = vLane.x, a = abs(x); vec2 p = vRoad.xz;
          float fine = 1. / (1. + fwidth(x) * 10. + fwidth(vLane.y) * 5.), grain = noise2(p * 6.) * .5 + noise2(p * 21.) * .5;
          float edge = ${paved.toFixed(1)} + (noise2(vec2(vLane.y * .9, 3.)) - .5) * .5, off = smoothstep(edge - .1, edge + .25, a);
          diffuseColor.rgb *= .8 + .4 * noise2(p * .07) + (grain - .5) * .5 * fine;
          diffuseColor.rgb *= 1. - .2 * band(abs(a - 3.2), .8, .32);
          float ink = band(a,7.12,.075);
          float worn = smoothstep(.1, .5, noise2(p * 2.) * .6 + noise2(p * 8.) * .4);
          diffuseColor.rgb = mix(diffuseColor.rgb, a < 1. ? vec3(.92, .6, .16) : vec3(.84), ink * (.4 + .5 * worn));
          vec3 gravel = mix(vec3(.42, .33, .24), vec3(.62, .52, .4), noise2(p * 1.3)) * (.7 + .6 * mix(.5, grain, fine));
          diffuseColor.rgb = mix(diffuseColor.rgb, gravel, off);
          float stripe = step(2.,mod(vLane.y,4.));
          diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(.98,.055,.14),vec3(.97),stripe),band(a,7.9,.51));
          if(vLane.y<2.4)diffuseColor.rgb=mix(vec3(.035),vec3(.98),mod(floor(vLane.y/.8)+floor(x/.8),2.));
          wet = smoothstep(.42, .72, noise2(p * .06 + 3.)) * (1. - off) * (.45 + .4 * night);
          diffuseColor.rgb *= 1. - .35 * wet;
        }`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        '#include <roughnessmap_fragment>\nroughnessFactor = mix(.82, .16, wet);',
      )
  }
  m.customProgramCacheKey = () => 'coast road'
  return m
}
export function shore(w: World, c: Course, cliff: boolean) {
  const root = w.group(w.scene),
    rand = rng(cliff ? 91 : 407),
    pick = <V>(v: V[]) => v[Math.floor(rand() * v.length)]
  let area = 0
  for (let i = 0; i < c.count; i++) {
    const j = (i + 1) % c.count
    area += c.x[i] * c.z[j] - c.x[j] * c.z[i]
  }
  // `inland` is the lane sign that points to the middle of the island.
  const inland = area > 0 ? 1 : -1
  const probe: number[] = []
  for (let i = 0; i < c.count; i += 4) probe.push(i)
  const near = (x: number, z: number) => {
    let best = 0,
      least = Infinity
    for (const i of probe) {
      const d = (c.x[i] - x) ** 2 + (c.z[i] - z) ** 2
      if (d < least) {
        least = d
        best = i
      }
    }
    const lane = (x - c.x[best]) * Math.cos(c.yaw[best]) - (z - c.z[best]) * Math.sin(c.yaw[best])
    return { i: best, d: Math.sqrt(least), side: Math.sign(lane) * inland }
  }
  const hash = (x: number, z: number) => {
    const s = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453
    return s - Math.floor(s)
  }
  const noise = (x: number, z: number) => {
    const u = Math.floor(x),
      v = Math.floor(z),
      f = x - u,
      g = z - v,
      a = f * f * (3 - 2 * f),
      b = g * g * (3 - 2 * g)
    return (
      (hash(u, v) * (1 - a) + hash(u + 1, v) * a) * (1 - b) +
      (hash(u, v + 1) * (1 - a) + hash(u + 1, v + 1) * a) * b
    )
  }
  const mean = c.y.reduce((a, b) => a + b, 0) / c.count
  const ground = (x: number, z: number) => {
    const { i, d, side } = near(x, z),
      y = c.y[i],
      rough = noise(x * 0.045, z * 0.045),
      shelf = paved + 3 + Math.max(0, Math.abs(c.wide[i]))
    if (side > 0) {
      const hill =
        smooth(shelf + 5, 100, d) * (cliff ? 46 : 30) * (0.35 + rough) +
        smooth(shelf + 2, 26, d) * (cliff ? 7 : 2.5) * noise(x * 0.12, z * 0.12)
      return y - 0.75 + (mean - y) * smooth(30, 110, d) * 0.6 + hill
    }
    if (cliff) return y - 0.75 - (y + 9) * smooth(shelf + 1 + rough * 5, shelf + 17 + rough * 12, d)
    return y - 0.75 - (y + 5) * smooth(shelf + 3, 44 + rough * 30, d)
  }
  // Terrain
  const size = 900,
    n = 180,
    land = new T.PlaneGeometry(size, size, n, n).rotateX(-Math.PI / 2),
    p = land.getAttribute('position') as T.BufferAttribute
  for (let i = 0; i < p.count; i++) p.setY(i, ground(p.getX(i), p.getZ(i)))
  land.computeVertexNormals()
  const normal = land.getAttribute('normal'),
    tone = new Float32Array(p.count * 3),
    q = new T.Color()
  const grass = cliff ? [0x5d7a3e, 0x7b8c48, 0x46663a] : [0x6f9a45, 0x8fae52, 0x578441],
    rock = cliff ? [0x8a7768, 0x6e6058, 0xa28c78] : [0xb39a78, 0x9d8567, 0xc4ab86]
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      z = p.getZ(i),
      y = p.getY(i),
      f = noise(x * 0.07, z * 0.07),
      set = normal.getY(i) < 0.8 ? rock : y < (cliff ? 2 : 2.4) ? [0xecd6a4, 0xf4e2b8, 0xe0c690] : grass
    q.setHex(set[Math.floor(f * 2.99)]).multiplyScalar(0.8 + 0.35 * noise(x * 0.2, z * 0.2))
    q.toArray(tone, i * 3)
  }
  land.setAttribute('color', new T.BufferAttribute(tone, 3))
  const earth = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.94 })
  earth.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vLand;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLand = position;')
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vLand;\n${noiseCode}`)
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        { vec3 up = normalize(cross(dFdx(vLand), dFdy(vLand))); float steep = 1. - smoothstep(.55, .85, abs(up.y));
          float strata = noise2(vec2(vLand.x * .05 + vLand.z * .05, vLand.y * .8)), tuft = noise2(vLand.xz * 1.6) * .6 + noise2(vLand.xz * 5.) * .4;
          diffuseColor.rgb *= mix(.72 + .56 * tuft, .6 + .7 * strata, steep);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.24, .2, .17), smoothstep(1.6, -.6, vLand.y) * .6); }`,
      )
  }
  earth.customProgramCacheKey = () => 'earth'
  // Tiles share one vertex buffer and are culled on their own.
  const tile = 20,
    order = land.index!.array
  for (let a = 0; a < n; a += tile)
    for (let b = 0; b < n; b += tile) {
      const index: number[] = [],
        box = new T.Box3()
      for (let r = a; r < a + tile; r++)
        for (let k = (r * n + b) * 6; k < (r * n + b + tile) * 6; k++) {
          index.push(order[k])
          box.expandByPoint(new T.Vector3().fromBufferAttribute(p, order[k]))
        }
      const g = new T.BufferGeometry()
      for (const name of ['position', 'normal', 'color']) g.setAttribute(name, land.getAttribute(name))
      g.setIndex(index)
      g.boundingBox = box
      g.boundingSphere = box.getBoundingSphere(new T.Sphere())
      const o = new T.Mesh(g, earth)
      o.receiveShadow = o.castShadow = true
      root.add(o)
    }
  const sea = new T.Mesh(
    new T.PlaneGeometry(5200, 5200).rotateX(-Math.PI / 2),
    water(cliff ? 0x0a3a58 : 0x0e5a78, cliff ? 0x3a94aa : 0x4ecbc4),
  )
  sea.receiveShadow = true
  root.add(sea)
  // Strips that follow the road, cut into stretches for culling
  const chunk = 60
  const follow = (
    from: number,
    to: number,
    points: (s: number) => [lane: number, up: number][],
    material: T.Material,
    color?: number,
    lanes = false,
  ) => {
    for (let a = from; a < to; a += chunk) {
      const b = Math.min(to, a + chunk),
        pos: number[] = [],
        lane: number[] = [],
        index: number[] = []
      let m = 0
      for (let i = a; i <= b; i++) {
        const s = i * c.gap,
          list = points(s)
        m = list.length
        for (const [x, up] of list) {
          const v = place(c, s, x)
          pos.push(v.x, v.y + up, v.z)
          lane.push(x, s)
        }
        if (i < b)
          for (let k = 0; k < m - 1; k++) {
            const o = (i - a) * m + k
            index.push(o, o + 1, o + m, o + 1, o + m + 1, o + m)
          }
      }
      const g = new T.BufferGeometry()
      g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
      if (lanes) g.setAttribute('lane', new T.Float32BufferAttribute(lane, 2))
      if (color !== undefined) {
        const t = new T.Color(color)
        g.setAttribute(
          'color',
          new T.Float32BufferAttribute(
            pos.map((_, i) => [t.r, t.g, t.b][i % 3]),
            3,
          ),
        )
      }
      g.setIndex(index)
      g.computeVertexNormals()
      const mesh = new T.Mesh(g, material)
      mesh.receiveShadow = true
      mesh.castShadow = !lanes
      root.add(mesh)
    }
  }
  const all = c.count,
    side = (s: number, d: number) => (d < 0 ? edges(c, s).left - 1.25 : edges(c, s).right + 1.25),
    both = (m: T.MeshStandardMaterial) => ((m.side = T.DoubleSide), m)
  const plain = both(solid(0.7)),
    shiny = both(solid(0.4, 0.55))
  follow(
    0,
    all,
    (s) => {
      const l = side(s, -1) - 0.5,
        r = side(s, 1) + 0.5
      return [
        [l - 1.4, -4],
        [l, 0],
        [-paved, 0],
        [-3, 0.03],
        [3, 0.03],
        [paved, 0],
        [r, 0],
        [r + 1.4, -4],
      ]
    },
    asphalt(),
    undefined,
    true,
  )
  const sea1 = -inland
  follow(
    0,
    all,
    (s) => [
      [side(s, sea1), 0.42],
      [side(s, sea1) - sea1 * 0.07, 0.55],
      [side(s, sea1), 0.66],
      [side(s, sea1) - sea1 * 0.07, 0.78],
      [side(s, sea1), 0.9],
    ],
    shiny,
    0xc4cad2,
  )
  follow(
    0,
    all,
    (s) => [
      [side(s, inland), 0],
      [side(s, inland), 0.62],
      [side(s, inland) + inland * 0.45, 0.62],
      [side(s, inland) + inland * 0.45, -0.6],
    ],
    plain,
    cliff ? 0x8d8378 : 0xe9dcc4,
  )
  const stone = new Kit(),
    metal = new Kit(),
    glow = new Kit(),
    sign = new Quads(),
    pools = new Quads(),
    houses = new Blocks(260)
  const inTunnel = (s: number, pad = 0) => s > c.tunnel[0] - pad && s < c.tunnel[1] + pad
  const at = (s: number, lane: number) => place(c, s, lane)
  const lamp = new Kit(),
    bulbs = new Kit(),
    spots: T.Matrix4[] = [],
    trees: T.Matrix4[] = []
  lamp.tube(0x3a414d, 0, 3.4, 0, 0.09, 6.8, { top: 0.06, sides: 7 })
  lamp.beam(0x3a414d, [0, 6.7, 0], [0, 7, 2.1], 0.09)
  lamp.box(0x242a34, 0, 7, 2.3, 0.3, 0.13, 0.9, { round: 0.05 })
  bulbs.box(0xffd6a0, 0, 6.92, 2.35, 0.22, 0.05, 0.7)
  for (let i = 0; i < all; i++) {
    const s = i * c.gap,
      tilt = Math.abs(c.bend[i]) > 0.013
    if (i % 2 === 0) {
      const v = at(s, side(s, sea1) + sea1 * 0.08)
      metal.box(0x7e868f, v.x, v.y + 0.42, v.z, 0.12, 0.9, 0.12, { ry: v.yaw })
      if (i % 6 === 0) glow.box(0xff7a3a, v.x, v.y + 0.98, v.z, 0.1, 0.1, 0.06, { ry: v.yaw })
    }
    // Painted curbs through every real corner
    if (tilt)
      for (const d of [-1, 1]) {
        const v = at(s, d * (paved + 0.35))
        stone.box(i % 2 ? 0xd8402e : 0xf3efe4, v.x, v.y + 0.02, v.z, 0.75, 0.12, c.gap * 1.04, {
          ry: v.yaw,
          rx: v.grade,
        })
      }
    if (tilt && i % 5 === 0) {
      const d = Math.sign(c.bend[i]), // bends left when positive, so the board stands on the right
        v = at(s, side(s, d) + d * 0.55),
        cs = Math.cos(v.yaw),
        sn = Math.sin(v.yaw)
      sign.push(
        [v.x - cs * 1.5 + sn * 0.1, v.y + 0.95, v.z + sn * 1.5 + cs * 0.1],
        [cs * 3, 0, -sn * 3],
        [0, 1.15, 0],
        boards.tile(d > 0 ? 25 : 24),
      )
      metal.box(0x20252e, v.x, v.y + 1.3, v.z, 3.1, 1.6, 0.1, { ry: v.yaw })
    }
    if (i % 15 === 7 && !inTunnel(s, 6)) {
      const d = i % 30 === 7 ? 1 : -1,
        lane = side(s, d) + d * 0.7,
        v = at(s, lane),
        o = at(s, lane - d * 4)
      spots.push(matrix(v.x, v.y - 0.2, v.z, v.yaw - (d * Math.PI) / 2))
      pools.ground(o.x, o.y + 0.07, o.z, 13, 13, 0xffb970)
    }
    if (i % 3 === 0 && !inTunnel(s, 10)) {
      const d = cliff ? inland : pick([-1, 1]),
        lane = side(s, d) + d * (2.4 + rand() * (cliff ? 16 : 7)),
        v = at(s, lane),
        y = ground(v.x, v.z)
      if (near(v.x, v.z).d > paved + 3 + Math.max(0, c.wide[i] * -d))
        trees.push(matrix(v.x, y - 0.2, v.z, rand() * 6, 0.8 + rand() * 0.6))
    }
  }
  // Woods on the hills, villages above the road
  const roofs = cliff ? [0x4a5568, 0x5e4a42] : [0xc9573a, 0xb84a34, 0xd86f48],
    walls = cliff ? [0xe8e2d6, 0xc9bda9, 0x9fb0b8] : [0xf6e7cb, 0xf2b8a0, 0x9fd0cf, 0xf5cf7a, 0xffffff]
  for (let i = 0; i < 3800; i++) {
    const x = (rand() - 0.5) * 860,
      z = (rand() - 0.5) * 820,
      o = near(x, z)
    if (o.side < 0 || o.d < 23 || inTunnel(o.i * c.gap, 14)) continue
    const y = ground(x, z)
    if (o.d < 62 && noise(x * 0.018, z * 0.018) > 0.5) {
      if (i % 4) continue
      const h = 5 + Math.floor(rand() * 3) * 3.1,
        a = 8 + rand() * 4,
        b = 7 + rand() * 3,
        yaw = c.yaw[o.i]
      houses.box(x, y - 3, z, a, h + 3, b, pick(walls), 1, rand(), yaw)
      stone.frame = matrix(x, y + h, z, yaw)
      if (rand() > 0.3)
        stone.add(
          new T.CylinderGeometry(0.1, 0.72, 2.4, 4).rotateY(Math.PI / 4),
          pick(roofs),
          new T.Matrix4().makeScale(a * 1.04, 1, b * 1.04).setPosition(0, 1.1, 0),
        )
      else {
        stone.box(0xd8cdb8, 0, 0.3, 0, a + 0.3, 0.7, b + 0.3)
        stone.box(pick(roofs), a * 0.2, 1.7, 0, a * 0.5, 0.12, b * 0.8)
      }
      stone.frame = new T.Matrix4()
    } else if (trees.length < (cliff ? 1300 : 800))
      trees.push(matrix(x, y - 0.3, z, rand() * 6, 0.8 + rand() * 0.8))
  }
  // Trees
  const trunk = new Kit(),
    crown = new Kit()
  if (cliff) {
    trunk.tube(0x4e382b, 0, 1.4, 0, 0.24, 3, { top: 0.16, sides: 6 })
    for (let i = 0; i < 4; i++)
      crown.tube([0x2f5a3a, 0x376744, 0x3f7349, 0x4a7f50][i], 0, 2.6 + i * 1.55, 0, 2.2 - i * 0.45, 2.3, {
        top: 0.12,
        sides: 8,
        ry: i,
      })
  } else {
    for (let i = 0; i < 6; i++)
      trunk.beam(
        i % 2 ? 0x8a6a4c : 0x7a5b40,
        [i * i * 0.035, i * 1.15, 0],
        [(i + 1) ** 2 * 0.035, (i + 1) * 1.15, 0],
        0.32 - i * 0.022,
      )
    for (let k = 0; k < 11; k++) {
      const a = (k / 11) * Math.PI * 2,
        up = k % 2 ? 1 : 0.35
      // Folded leaf: a raised rib with two hanging sides
      const pos: number[] = [],
        index: number[] = []
      for (let i = 0; i <= 4; i++) {
        const r = i * 0.82,
          y = 6.9 + up * Math.sin(i * 0.8) * 0.9 - i * i * 0.1,
          half = [0.12, 0.36, 0.4, 0.27, 0.03][i]
        for (const d of [-1, 0, 1])
          pos.push(
            1.26 + Math.cos(a) * r - Math.sin(a) * half * d,
            y - (d ? half * 0.55 : 0),
            Math.sin(a) * r + Math.cos(a) * half * d,
          )
        const o = i * 3
        if (i < 4) for (const e of [o, o + 1]) index.push(e, e + 1, e + 3, e + 1, e + 4, e + 3)
      }
      const leaf = new T.BufferGeometry()
      leaf.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
      leaf.setIndex(index)
      leaf.computeVertexNormals()
      crown.add(leaf, k % 2 ? 0x4f8a3c : 0x5f9c45)
    }
    crown.ball(0x6b4a30, 1.26, 6.7, 0, 0.7, 0.5, 0.7)
  }
  scatter(root, trunk.geometry(), solid(0.9), trees)
  const leaves = leafy(cliff ? 0.05 : 0.1)
  leaves.side = T.DoubleSide
  scatter(root, crown.geometry(), leaves, trees, {
    colors: trees.map(() => pick([0xffffff, 0xffeccb, 0xe2f5cf])),
  })
  const steel = solid(0.5, 0.45)
  scatter(root, lamp.geometry(), steel, spots)
  scatter(root, bulbs.geometry(), neon(0.5, 4), spots, { cast: false })
  // Tunnel: arch lining, light bands and boulders over the top
  const first = Math.round(c.tunnel[0] / c.gap),
    last = Math.round(c.tunnel[1] / c.gap)
  const arch = (s: number, grow = 0): [number, number][] =>
    Array.from({ length: 13 }, (_, k) => {
      const a = (k / 12) * Math.PI,
        l = side(s, -1) - 0.25 - grow,
        r = side(s, 1) + 0.25 + grow
      return [(l + r) / 2 - (Math.cos(a) * (r - l)) / 2, Math.sin(a) ** 0.62 * (7.4 + grow)]
    })
  follow(first, last, (s) => arch(s), plain, 0x9a948b)
  follow(first, last, (s) => arch(s, 1.6), plain, cliff ? 0x75675b : 0xa58c6c)
  for (let i = first; i <= last; i++) {
    const s = i * c.gap
    if (i % 5 === 0 && i < last) {
      for (const d of [-1, 1]) {
        const v = at(s, d * 5)
        glow.box((i / 5) % 2 ? 0xfff0cf : 0xffb04a, v.x, v.y + 6.45, v.z, 0.4, 0.1, 4, { ry: v.yaw })
      }
      const v = at(s, 0)
      pools.ground(v.x, v.y + 0.06, v.z, 17, 11, 0xffdca8, v.yaw)
    }
    if (i % 2 === 0)
      for (let k = 0; k < 4; k++) {
        const d = k - 1.5,
          v = at(s, d * 7.5)
        stone.ball(
          pick(rock),
          v.x,
          v.y + 9 - Math.abs(d) * 3.4 + rand() * 1.2,
          v.z,
          10 + rand() * 4,
          4 + rand() * 2,
          9 + rand() * 4,
          1,
        )
      }
    if (i === first || i === last)
      for (let k = 0; k < 12; k++) {
        const [l0, u0] = arch(s, 0.7)[k],
          [l1, u1] = arch(s, 0.7)[k + 1],
          a = at(s, l0),
          b = at(s, l1)
        stone.beam(0xd3c7b2, [a.x, a.y + u0, a.z], [b.x, b.y + u1, b.z], 1.6, 1.8)
      }
  }
  // Start gantry and sector arches
  for (let k = 0; k < 8; k++) {
    const s = (k / 8) * c.length
    if (inTunnel(s, 12)) continue
    const v = at(s, 0),
      l = side(s, -1) - 0.6,
      r = side(s, 1) + 0.6,
      a = at(s, l),
      b = at(s, r),
      cs = Math.cos(v.yaw),
      sn = Math.sin(v.yaw),
      wide = r - l,
      tone = k ? 0x35d6e0 : 0xffc53a
    for (const o of [a, b]) {
      metal.box(0x262c38, o.x, o.y + 3.4, o.z, 0.5, 7.6, 0.5, { ry: v.yaw })
      glow.box(tone, o.x + sn * 0.27, o.y + 3.4, o.z + cs * 0.27, 0.16, 6.4, 0.06, { ry: v.yaw })
    }
    const mx = (a.x + b.x) / 2,
      mz = (a.z + b.z) / 2,
      top = Math.max(a.y, b.y) + 7
    metal.box(0x262c38, mx, top, mz, wide + 0.5, k ? 0.8 : 2.1, 0.7, { ry: v.yaw })
    glow.box(tone, mx, top - (k ? 0.45 : 1.12), mz, wide, 0.08, 0.5, { ry: v.yaw })
    const board = (width: number, high: number, up: number, t: number) =>
      sign.push(
        [mx - (cs * width) / 2 + sn * 0.4, top + up, mz + (sn * width) / 2 + cs * 0.4],
        [cs * width, 0, -sn * width],
        [0, high, 0],
        boards.tile(t),
      )
    if (!k) {
      board(wide - 1, 1.7, -0.85, 26)
      metal.box(0x0d1018, mx + sn * 0.43, top, mz + cs * 0.43, 7.4, 1.8, 0.05, { ry: v.yaw })
      sign.push(
        [mx - cs * 3.4 + sn * 0.48, top - 0.8, mz + sn * 3.4 + cs * 0.48],
        [cs * 6.8, 0, -sn * 6.8],
        [0, 1.6, 0],
        boards.tile(20),
      )
    }
  }
  // Sea side sights
  let beam: T.Object3D | undefined
  const far = [...probe].sort((a, b) => Math.hypot(c.x[b], c.z[b]) - Math.hypot(c.x[a], c.z[a]))[0]
  const v = at(far * c.gap, side(far * c.gap, sea1) + sea1 * (cliff ? 46 : 70))
  if (cliff) {
    stone.ball(0x7a6a5e, v.x, -2, v.z, 40, 26, 40, 2)
    for (let i = 0; i < 5; i++)
      stone.tube(i % 2 ? 0xd1402f : 0xf6f1e6, v.x, 12 + i * 5, v.z, 3.4 - i * 0.28, 5, {
        top: 3.12 - i * 0.28,
        sides: 18,
      })
    metal.tube(0x2a303b, v.x, 35.4, v.z, 2.9, 0.6, { sides: 18 })
    glow.tube(0xfff0c0, v.x, 37, v.z, 1.3, 2.4, { sides: 14 })
    stone.tube(0xd1402f, v.x, 39.4, v.z, 2.3, 2, { top: 0.1, sides: 18 })
    const cone = new T.Mesh(
      new T.CylinderGeometry(0.8, 11, 150, 20, 1, true).rotateX(Math.PI / 2).translate(0, 0, 75),
      new T.MeshBasicMaterial({
        color: 0xffe9b0,
        transparent: true,
        opacity: 0.07,
        blending: T.AdditiveBlending,
        depthWrite: false,
        side: T.DoubleSide,
      }),
    )
    cone.rotation.y = Math.PI
    beam = new T.Group()
    beam.position.set(v.x, 37, v.z)
    beam.add(cone)
    root.add(beam)
  }
  for (let i = 0; i < 40; i++) {
    const a = rand() * 6.28,
      r = 440 + rand() * 260
    stone.ball(
      pick(rock),
      Math.cos(a) * r,
      -3,
      Math.sin(a) * r,
      16 + rand() * 34,
      12 + rand() * 40,
      16 + rand() * 30,
      1,
    )
  }
  if (!cliff)
    for (let i = 0; i < 260; i++) {
      const s = rand() * c.length,
        o = at(s, side(s, sea1) + sea1 * (16 + rand() * 14)),
        y = ground(o.x, o.z),
        d = near(o.x, o.z)
      if (y < 0.4 || d.side > 0 || d.d < 16) continue
      stone.tube(0xf4efe2, o.x, y + 1, o.z, 0.05, 2.2, { sides: 5 })
      stone.tube(pick([0xe8503c, 0xf5b93a, 0x3a9fb0, 0xf6f1e6]), o.x, y + 2.2, o.z, 1.7, 0.7, {
        top: 0.05,
        sides: 8,
      })
      stone.box(pick([0xf4efe2, 0x59b6c4, 0xf0866a]), o.x + 1.2, y + 0.25, o.z + 0.8, 0.8, 0.12, 2, {
        ry: rand() * 6,
      })
    }
  const boats: T.Group[] = []
  for (let i = 0; i < 9; i++) {
    const g = w.group(
        w.scene,
        Math.cos(i * 0.7) * (470 + (i % 3) * 60),
        0,
        Math.sin(i * 0.7) * (450 + (i % 3) * 60),
      ) as T.Group,
      k = new Kit()
    k.ball(0xf4f0e6, 0, 0.4, 0, 4.4, 3.4, 15, 2)
    k.box(0x8a5a3a, 0, 1.5, 0, 2.6, 0.3, 8)
    k.beam(0xe8e4da, [0, 1, -1], [0, 17, -1], 0.2)
    const sail = new T.BufferGeometry()
    sail.setAttribute(
      'position',
      new T.Float32BufferAttribute(
        [0.1, 2.6, -0.7, 0.1, 16.6, -0.9, 1.4, 3, 6, 0.1, 2.6, -1.4, 0.1, 15, -1.2, 1, 2.4, -7],
        3,
      ),
    )
    sail.computeVertexNormals()
    k.add(sail, pick([0xffffff, 0xff8a5c, 0xfff0d0]))
    k.build(g, both(solid(0.6)))
    boats.push(g)
  }
  const birds = Array.from({ length: 12 }, () => {
    const g = w.group(w.scene),
      wing = new T.BufferGeometry()
    wing.setAttribute('position', new T.Float32BufferAttribute([0, 0, -0.25, 0, 0, 0.3, 1.5, 0.1, 0.15], 3))
    wing.computeVertexNormals()
    for (const d of [1, -1]) {
      const m = new T.Mesh(wing, new T.MeshStandardMaterial({ color: 0xffffff, side: T.DoubleSide }))
      m.scale.x = d
      g.add(m)
    }
    return g
  })
  houses.build(root, facade())
  stone.build(root, solid(0.86), 220)
  metal.build(root, steel, 220)
  const atlas = boards.atlas()
  glow.build(root, neon(0.8, 3), 300)
  sign.build(root, neon(0.8, 1.7, atlas))
  pools.build(root, glowMaterial(pool(), 0.32)).renderOrder = 2
  freeze(root)
  if (beam) beam.matrixAutoUpdate = true
  let spray = 0
  return {
    ground,
    frame(t: number, dt: number, s: number) {
      if (beam) beam.rotation.y = t * 0.5
      boats.forEach((b, i) => {
        b.position.y = Math.sin(t * 0.8 + i) * 0.35 - 0.2
        b.rotation.set(Math.sin(t * 0.7 + i * 2) * 0.03, i * 1.7, Math.sin(t * 0.6 + i) * 0.07 + 0.08)
      })
      birds.forEach((b, i) => {
        const a = t * (0.16 + (i % 4) * 0.02) + i * 0.6,
          o = at(s + 70, 0)
        b.position.set(
          o.x + Math.cos(a) * (26 + i * 3),
          o.y + 15 + (i % 5) * 2.4,
          o.z + Math.sin(a) * (26 + i * 3),
        )
        b.rotation.y = -a + Math.PI
        const f = Math.sin(t * 7 + i * 2) * 0.55 * (Math.sin(t * 0.7 + i) > -0.2 ? 1 : 0.15)
        b.children[0].rotation.z = f
        b.children[1].rotation.z = -f
      })
      // Waves break below the rail ahead of the car.
      spray -= dt
      if (spray < 0 && !w.props.reducedMotion) {
        spray = 0.22
        const k = s + 30 + Math.random() * 110,
          o = at(k, side(k, sea1) + sea1 * (cliff ? 17 + Math.random() * 8 : 44))
        w.fx.burst('foam', o.x, 0.4, o.z, {
          n: 7,
          size: 2.6,
          speed: cliff ? 9 : 2,
          spread: 0.35,
          gravity: cliff ? 7 : 1,
          area: 5,
          life: 1.5,
        })
      }
    },
    close() {},
  }
}
