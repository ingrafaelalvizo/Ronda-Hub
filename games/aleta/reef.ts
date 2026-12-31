import * as T from 'three'
import type { World } from '../common/stage'
import { rng } from '../common/net'
import { calls, kelp, pools, rocks, ship, tunnels } from './lagoon'
import { blade, cast, Forge, skin } from './forge'

const corals = [0xff6f61, 0xff9e4f, 0xf25f9c, 0xb673f2, 0xffd15c, 0x4fd6c1, 0xf98fb8]
type Floor = (x: number, z: number) => number
function coral(f: Forge, r: () => number, x: number, y: number, z: number, s: number) {
  const c = corals[Math.floor(r() * corals.length)],
    kind = Math.floor(r() * 5)
  f.origin(x, y - 0.1, z, r() * 6, s)
  if (kind === 0)
    for (let i = 0; i < 9; i++) {
      const a = i * 2.4,
        l = 0.6 + r() * 0.9,
        lean = 0.25 + r() * 0.5
      f.add(
        'taper',
        c,
        [Math.cos(a) * lean * 0.5, l / 2, Math.sin(a) * lean * 0.5],
        [0.24, l, 0.24],
        [Math.sin(a) * lean, 0, -Math.cos(a) * lean],
      )
      f.add(
        'ball',
        0xffe9d2,
        [Math.cos(a) * lean * 0.95, l * 0.97, Math.sin(a) * lean * 0.95],
        [0.17, 0.17, 0.17],
      )
    }
  if (kind === 1) {
    f.add('half', c, [0, 0, 0], [1.7, 1.5, 1.6])
    f.add('half', c, [0.8, 0, 0.5], [0.9, 0.8, 0.9])
    for (let i = 0; i < 6; i++)
      f.add(
        'hoop',
        0xffe2bd,
        [0, 0.2 + i * 0.08, 0],
        [1.9 - i * 0.24, 1.9 - i * 0.24, 0.5],
        [Math.PI / 2, 0, 0],
      )
  }
  if (kind === 2)
    for (let i = 0; i < 5; i++) {
      const h = 0.7 + r() * 0.9
      f.add('taper', c, [r() - 0.5, h / 2, r() - 0.5], [0.42, h, 0.42], [Math.PI, 0, 0])
    }
  if (kind === 3)
    for (let i = 0; i < 3; i++) {
      f.add(
        'pole',
        c,
        [i * 0.45 - 0.4, 0.35 + i * 0.3, i * 0.2],
        [1.5 - i * 0.25, 0.1, 1.4 - i * 0.25],
        [0.1, 0, 0.08],
      )
      f.add('taper', c, [i * 0.45 - 0.4, 0.2 + i * 0.15, i * 0.2], [0.3, 0.6 + i * 0.3, 0.3])
    }
  if (kind === 4)
    for (let i = 0; i < 4; i++)
      f.add(
        'ball',
        c,
        [i * 0.35 - 0.5, 0.65, 0],
        [0.8, 1.3 - Math.abs(i - 1.5) * 0.3, 0.09],
        [0, i * 0.4, i * 0.2 - 0.3],
      )
}
function palm(solid: Forge, leaf: Forge, r: () => number, x: number, y: number, z: number, s: number) {
  const yaw = r() * 6,
    lean = 0.16 + r() * 0.12
  solid.origin(x, y, z, yaw, s)
  let px = 0,
    py = 0
  for (let i = 0; i < 9; i++) {
    const a = lean * i * 0.32
    solid.add(
      'taper',
      i % 2 ? 0x8a6040 : 0x9c7049,
      [px, py + 0.22, 0],
      [0.42 - i * 0.02, 0.56, 0.42 - i * 0.02],
      [0, 0, -a],
    )
    px += Math.sin(a) * 0.46
    py += Math.cos(a) * 0.46
  }
  for (let i = 0; i < 3; i++)
    solid.add(
      'ball',
      0x7a4a2a,
      [px + Math.cos(i * 2.1) * 0.22, py - 0.12, Math.sin(i * 2.1) * 0.22],
      [0.3, 0.32, 0.3],
    )
  leaf.origin(x, y, z, yaw, s)
  const m = leaf.at.clone()
  for (let i = 0; i < 10; i++) {
    const turn = new T.Matrix4().makeRotationY((i * Math.PI) / 5 + r() * 0.3)
    leaf.at
      .copy(m)
      .multiply(new T.Matrix4().makeTranslation(px, py + 0.1, 0))
      .multiply(turn)
    const long = 2 + r() * 0.5
    leaf.shape(
      blade(long, 0.62, 2, 0.35),
      [0x3f9d4d, 0x57b84f, 0x2f8a55][i % 3],
      [0, 0, 0],
      [1, 1, 1],
      [0.62, 0, 0],
    )
  }
}
export function decorate(w: World, wreck: boolean, floor: Floor) {
  const r = rng(1977),
    { solid, leafy } = skin(w)
  const isles = rocks(wreck).filter((q) => q[2] > 1)
  let f = new Forge(),
    g = new Forge()
  const flush = () => {
    if (f.list.length) cast(w, w.scene, f, solid)
    if (g.list.length) cast(w, w.scene, g, leafy)
    f = new Forge()
    g = new Forge()
  }
  // Geometry is split by island and map tile, so the camera skips what it cannot see.
  isles.forEach(([x, z, d], n) => {
    const stone = [0x8d8378, 0xa3907c, 0x786f6c]
    const big = Math.round(4 + d)
    for (let i = 0; i < big; i++) {
      const a = i * 2.4 + n,
        q = d * (0.12 + r() * 0.5),
        s = d * (0.2 + r() * 0.22),
        u = x + Math.cos(a) * q,
        v = z + Math.sin(a) * q
      f.origin().add(
        'pebble',
        stone[i % 3],
        [u, floor(u, v) + s * 0.12, v],
        [s * 1.2, s * (0.8 + r() * 0.5), s],
        [r(), r() * 6, r()],
      )
      if (i % 2)
        f.add(
          'half',
          i % 4 ? 0x74ad4e : 0x8fc057,
          [u, floor(u, v) + s * 0.38, v],
          [s * 1.05, s * 0.5, s * 0.92],
          [0, r() * 6, 0],
        )
    }
    for (let i = 0; i < d * 5; i++) {
      const a = r() * 6.28,
        q = d * (0.3 + r() * 0.55),
        u = x + Math.cos(a) * q,
        v = z + Math.sin(a) * q
      g.origin(u, floor(u, v) - 0.05, v, r() * 6)
      for (const k of [-0.4, 0, 0.4])
        g.shape(
          blade(0.55 + r() * 0.4, 0.16, 0.7, 0.1, 3),
          r() > 0.5 ? 0x6fb345 : 0x93c84f,
          [0, 0, 0],
          [1, 1, 1],
          [0, k * 4, k],
        )
    }
    // Skirt of rocks and coral around the shore.
    for (let i = 0; i < d * 2.3; i++) {
      const a = r() * 6.28,
        q = d + 1.2 + r() * 4.2,
        u = x + Math.cos(a) * q,
        v = z + Math.sin(a) * q
      if (i % 3) coral(f, r, u, floor(u, v), v, 0.75 + r() * 0.65)
      else
        f.origin().add(
          'pebble',
          0x8a8580,
          [u, floor(u, v), v],
          [1 + r() * 1.3, 0.8 + r(), 1 + r()],
          [r(), r() * 6, r()],
        )
    }
    if (n % 4 === 2) {
      f.origin(x, d * 0.42, z)
      for (let i = 0; i < 5; i++)
        f.add('taper', i % 2 ? 0xe5533f : 0xfff4df, [0, i * 0.92, 0], [2.1 - i * 0.2, 0.96, 2.1 - i * 0.2])
      f.add('pole', 0x3a4658, [0, 4.25, 0], [1.9, 0.16, 1.9]).add(
        'cone',
        0xe5533f,
        [0, 5.75, 0],
        [1.6, 0.9, 1.6],
      )
      for (let i = 0; i < 8; i++)
        f.add(
          'pole',
          0x3a4658,
          [Math.cos(i * 0.785) * 0.85, 4.6, Math.sin(i * 0.785) * 0.85],
          [0.06, 0.7, 0.06],
        )
      w.part(w.scene, 0xffe08a, x, d * 0.42 + 4.85, z, 0.85, 0.95, 0.85, 'tube', { glow: 1.6 })
    } else
      for (let i = 0; i < 1 + (d > 3.5 ? 1 : 0); i++)
        palm(f, g, r, x + (r() - 0.5) * d * 0.7, 0.75, z + (r() - 0.5) * d * 0.7, 0.95 + r() * 0.35)
    if (n % 2) flush()
  })
  flush()
  for (let tx = -2; tx < 2; tx++)
    for (let tz = -2; tz < 2; tz++) {
      for (let i = 0; i < 15; i++) {
        const u = (tx + r()) * 33,
          v = (tz + r()) * 29,
          y = floor(u, v)
        if (y > -1.6) continue
        if (i % 4 === 3)
          f.origin().add(
            'pebble',
            0x7d8180,
            [u, y, v],
            [1 + r() * 2.2, 0.8 + r() * 1.4, 1 + r() * 1.6],
            [r(), r() * 6, r()],
          )
        else coral(f, r, u, y, v, 0.8 + r() * 0.9)
        g.origin(u + 1.5, y - 0.1, v + 1, r() * 6)
        for (let k = 0; k < 5; k++)
          g.shape(
            blade(0.8 + r() * 0.9, 0.2, 0.3, 0.7, 4),
            0x4d9a58,
            [r() - 0.5, 0, r() - 0.5],
            [1, 1, 1],
            [0, r() * 6, 0],
          )
      }
      flush()
    }
  // Kelp reaches the surface and lies on it. This is where divers hide.
  for (const [x, z, d] of kelp) {
    for (let i = 0; i < 36; i++) {
      const a = i * 2.4,
        q = d * Math.sqrt((i + 0.5) / 36) * 0.98,
        u = x + Math.cos(a) * q,
        v = z + Math.sin(a) * q,
        y = floor(u, v)
      g.origin(u, y - 0.2, v, r() * 6)
      g.shape(blade(-y + 0.45, 0.62, 0, 1.3, 7), [0x4f7f2c, 0x6f9a35, 0x3f7038][i % 3])
      g.origin(u, 0.04, v, a)
      g.shape(
        blade(1.7 + r() * 0.9, 0.55, 0.5, 0.3, 5),
        [0x86a83a, 0xa0b944, 0x6d9738][i % 3],
        [0, 0, 0],
        [1, 1, 1],
        [1.45, 0, 0],
      )
      if (i % 3 === 0) g.add('ball', 0xc7b64a, [0.2, 0.05, 0.3], [0.26, 0.26, 0.26], [0, 0, 0], 0.2)
    }
    flush()
  }
  // Perimeter: a rope of floats.
  for (const side of [-1, 1]) {
    for (let j = 0; j <= 60; j++) {
      const c = j % 2 ? 0xff6a3c : 0xfff3d2
      f.origin()
      f.add('ball', c, [side * 60, 0.05, (j / 60) * 104 - 52], [0.62, 0.5, 0.62])
      f.add('ball', c, [(j / 60) * 120 - 60, 0.05, side * 52], [0.62, 0.5, 0.62])
    }
    f.add('pole', 0xd8c49a, [side * 60, 0.03, 0], [0.09, 104, 0.09], [Math.PI / 2, 0, 0])
    f.add('pole', 0xd8c49a, [0, 0.03, side * 52], [0.09, 120, 0.09], [0, 0, Math.PI / 2])
  }
  flush()
  for (const q of tunnels) {
    f.origin(q.x, -0.9, q.z, q.angle).add('hoop', 0x9ff5dc, [0, 0, 0], [3.4, 3.4, 2.4])
    for (let i = 0; i < 8; i++)
      f.add('ball', 0xf7c65a, [Math.cos(i * 0.785) * 1.42, Math.sin(i * 0.785) * 1.42, 0], [0.42, 0.42, 0.42])
  }
  if (wreck) derelict(f)
  flush()
  const spin = pools.map((p) => {
    const m = new T.Mesh(
      new T.CircleGeometry(5.6, 48).rotateX(-Math.PI / 2),
      new T.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: { t: { value: 0 } },
        vertexShader:
          'varying vec2 u; void main(){ u = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
        fragmentShader: `varying vec2 u; uniform float t; void main(){ float r = length(u) / 5.6, a = atan(u.y, u.x);
          float s = smoothstep(.55, 1., sin(a * 3. + r * 9. + t * 2.6 + sin(a * 5. - t) * .3)) * smoothstep(1., .6, r) * smoothstep(.04, .3, r);
          float eye = smoothstep(.34, .0, r);
          gl_FragColor = vec4(mix(vec3(.85, 1., .98), vec3(.0, .1, .2), eye), max(s * .55, eye * .75)); }`,
      }),
    )
    m.position.set(p.x, 0.1, p.z)
    m.renderOrder = 3
    w.scene.add(m)
    return m
  })
  return (t: number) => {
    for (const m of spin) m.material.uniforms.t.value = t
  }
}
function derelict(f: Forge) {
  const wood = [0x6e4a33, 0x7d573b, 0x5d4030]
  const r = rng(77)
  rocks(true)
    .filter((q) => q[2] < 1)
    .forEach(([x, z], i) => {
      const du = (x - ship.x) * Math.sin(ship.angle) + (z - ship.z) * Math.cos(ship.angle),
        dv = (x - ship.x) * Math.cos(ship.angle) - (z - ship.z) * Math.sin(ship.angle)
      const top = 1.1 + Math.abs(du) * 0.14 + r() * 0.5
      f.origin(x, 0, z, ship.angle)
      // A rib and four strakes. The hull leans out toward the rail.
      const side = Math.sign(dv) || 1
      f.add('box', 0x4a3326, [0.1 * side, (top - 4) / 2, 0], [0.34, 4 + top, 0.34], [0, 0, -0.07 * side])
      for (let k = 0; k < 6; k++)
        f.add(
          'box',
          wood[(i + k) % 3],
          [side * (0.26 + k * 0.05), -2.6 + k * 0.72, 0],
          [0.14, 0.62, 1.5 + r() * 0.5],
          [r() * 0.08 - 0.04, 0, 0],
        )
      f.add('box', 0x94704b, [side * 0.5, top + 0.05, 0], [0.5, 0.16, 1.5])
      if (i % 3 === 0) f.add('half', 0x5fae7a, [side * 0.4, top * 0.3, 0.4], [0.6, 0.4, 0.8])
    })
  f.origin(ship.x, 0, ship.z, ship.angle)
  f.add('box', 0x4a3326, [0, -3.7, 0], [0.7, 0.5, 20])
  for (let i = 0; i < 9; i++)
    f.add('box', wood[i % 3], [0, -3.4, i * 2 - 8], [6.4, 0.18, 0.7], [0, r() * 0.1, r() * 0.06])
  // Stern deck, broken mast, crow's nest and torn sail.
  for (let i = 0; i < 9; i++)
    if (i !== 3)
      f.add(
        'box',
        wood[(i * 2) % 3],
        [0.55 * i - 2.2, 1.7 + r() * 0.12, -8.2 + r() * 0.5],
        [0.48, 0.16, 3 + r()],
        [0.08, 0, 0.04],
      )
  f.add('box', 0x74502f, [0, 2.5, -9.6], [4.6, 1.4, 0.24], [0.1, 0, 0])
  for (let i = 0; i < 6; i++) f.add('pole', 0xa27a50, [i * 0.9 - 2.25, 2.3, -6.6], [0.13, 0.9, 0.13])
  f.add('hoop', 0xb5854f, [0, 2.9, -7.2], [1.7, 1.7, 1.2], [0.3, 0, 0])
  f.add('pole', 0x7a5638, [1.4, 1.9, 3.4], [0.42, 11, 0.42], [0.98, 0, -0.42]).add(
    'pole',
    0x7a5638,
    [2.3, 3.4, 5.7],
    [0.2, 5, 0.2],
    [0, 0.4, 1.45],
  )
  f.add('taper', 0x8b6442, [3.4, 4.7, 7.4], [1.5, 0.9, 1.5], [0.98 + Math.PI, 0, -0.42])
  for (let i = 0; i < 4; i++)
    f.add(
      'ball',
      0xefe3c4,
      [1 + i * 0.8, 2.6 + (i % 2) * 0.2, 5.8 - i * 0.2],
      [1, 1.9 - i * 0.24, 0.12],
      [0.2, 0.3, 0.2 * i],
    )
  for (let i = 0; i < 5; i++)
    f.add('ball', 0xffcf4a, [Math.cos(i) * 0.7, -3.1, Math.sin(i * 2) * 0.7 + 3], [0.5, 0.35, 0.5])
}
export const flares = [...calls.slice(0, 3), [9, 11], [-9, -11]].map(([x, z]) => ({ x: x + 3.4, z: z - 2.2 }))
