// Car bodies lofted from a few cross sections. Hood, glass and lamps are separate so they can open, break and shine.
import * as T from 'three'
import { clay, clayMaterial, solid, type Clay, type Finish } from './clay'
import { axle, type Style, type V3 } from './data'

type Key = [z: number, v: number]
type Plan = {
  half: Key[] // half width
  belt: Key[] // shoulder height
  top: Key[] // hood and deck height in the middle
  floor: Key[]
  roof: number
  roofHalf: number
  roofZ: [front: number, rear: number]
  tail: number // where the rear glass meets the body
  nose: 'round' | 'grille' | 'flat'
  bump: number // bumper colour
}
const plans: Record<Style, Plan> = {
  hatch: {
    half: [
      [-2.1, 0.74],
      [-1.95, 0.84],
      [-1.32, 0.925],
      [0, 0.89],
      [1.32, 0.925],
      [1.85, 0.85],
      [2.06, 0.74],
      [2.16, 0.62],
    ],
    belt: [
      [-2.1, 0.86],
      [-1.3, 0.96],
      [0, 0.93],
      [0.72, 0.92],
      [1.6, 0.89],
      [2.05, 0.81],
      [2.16, 0.7],
    ],
    top: [
      [-2.1, 0.92],
      [-1.3, 1.0],
      [0.5, 0.98],
      [0.74, 0.98],
      [1.5, 0.97],
      [1.95, 0.925],
      [2.16, 0.76],
    ],
    floor: [
      [-2.1, 0.34],
      [-1.9, 0.26],
      [-0.8, 0.22],
      [0.8, 0.22],
      [1.9, 0.26],
      [2.16, 0.34],
    ],
    roof: 1.45,
    roofHalf: 0.62,
    roofZ: [0.08, -1.35],
    tail: -1.95,
    nose: 'round',
    bump: 0x2a2d32,
  },
  muscle: {
    half: [
      [-2.14, 0.82],
      [-1.9, 0.9],
      [-1.32, 0.935],
      [0, 0.885],
      [1.32, 0.935],
      [1.9, 0.9],
      [2.1, 0.85],
      [2.18, 0.8],
    ],
    belt: [
      [-2.14, 0.86],
      [-1.3, 0.97],
      [-0.4, 0.88],
      [0.72, 0.9],
      [1.6, 0.9],
      [2.1, 0.84],
      [2.18, 0.78],
    ],
    top: [
      [-2.14, 0.9],
      [-1.3, 0.99],
      [0.5, 0.95],
      [0.74, 0.97],
      [1.5, 0.98],
      [2.02, 0.93],
      [2.18, 0.82],
    ],
    floor: [
      [-2.14, 0.36],
      [-1.9, 0.27],
      [-0.8, 0.22],
      [0.8, 0.22],
      [1.9, 0.26],
      [2.18, 0.34],
    ],
    roof: 1.34,
    roofHalf: 0.58,
    roofZ: [-0.08, -0.95],
    tail: -1.62,
    nose: 'grille',
    bump: 0xd4d9dd,
  },
  van: {
    half: [
      [-2.14, 0.86],
      [-1.9, 0.92],
      [-1.32, 0.93],
      [0, 0.92],
      [1.32, 0.93],
      [1.9, 0.88],
      [2.1, 0.8],
      [2.18, 0.7],
    ],
    belt: [
      [-2.14, 1.0],
      [-1.3, 1.02],
      [0, 1.0],
      [0.72, 0.97],
      [1.6, 0.92],
      [2.06, 0.82],
      [2.18, 0.7],
    ],
    top: [
      [-2.14, 1.02],
      [0.5, 1.02],
      [0.74, 1.0],
      [1.5, 0.99],
      [1.98, 0.92],
      [2.18, 0.76],
    ],
    floor: [
      [-2.14, 0.32],
      [-1.9, 0.27],
      [-0.8, 0.24],
      [0.8, 0.24],
      [1.9, 0.27],
      [2.18, 0.34],
    ],
    roof: 1.74,
    roofHalf: 0.78,
    roofZ: [0.25, -2.0],
    tail: -2.1,
    nose: 'flat',
    bump: 0xe8e4da,
  },
}
// Smooth interpolation through the keys.
function read(keys: Key[], z: number) {
  let i = 0
  while (i < keys.length - 2 && keys[i + 1][0] < z) i++
  const [a, b] = [keys[i], keys[i + 1]],
    t = Math.max(0, Math.min(1, (z - a[0]) / (b[0] - a[0]))),
    p = keys[i - 1] ?? a,
    q = keys[i + 2] ?? b,
    d = b[0] - a[0],
    m0 = ((b[1] - p[1]) / (b[0] - p[0] || 1)) * d,
    m1 = ((q[1] - a[1]) / (q[0] - a[0] || 1)) * d
  return (
    (2 * t ** 3 - 3 * t * t + 1) * a[1] +
    (t ** 3 - 2 * t * t + t) * m0 +
    (-2 * t ** 3 + 3 * t * t) * b[1] +
    (t ** 3 - t * t) * m1
  )
}
const bay = { z0: 0.72, z1: 2.04 }
// Half cross section from the sill to the centre line.
function section(p: Plan, z: number): [number, number][] {
  const w = read(p.half, z),
    b = read(p.belt, z),
    t = read(p.top, z),
    f = read(p.floor, z),
    h = b - f
  return [
    [w * 0.86, f],
    [w * 0.95, f + 0.035],
    [w * 0.975, f + h * 0.2],
    [w * 0.985, f + h * 0.38],
    [w, f + h * 0.55],
    [w * 1.005, f + h * 0.68],
    [w * 0.995, f + h * 0.8],
    [w * 0.985, f + h * 0.9],
    [w * 0.965, b],
    [w * 0.9, b + (t - b) * 0.42],
    [w * 0.78, b + (t - b) * 0.68],
    [w * 0.5, b + (t - b) * 0.92],
    [w * 0.25, t - (t - b) * 0.02],
    [0, t],
  ]
}
const shoulder = 9
type Cut = (z: number, j: number) => boolean
function loft(p: Plan, zs: number[], keep: Cut, lift = 0) {
  const pos: number[] = [],
    uv: number[] = [],
    index: number[] = [],
    m = 14
  for (const side of [1, -1])
    for (const z of zs) {
      // Unroll this section from the centre line down each side. Hood UVs stay put as it opens.
      const points = section(p, z)
      let distance = 0
      const arc = points.map(() => 0)
      for (let i = m - 2; i >= 0; i--) {
        distance += Math.hypot(points[i][0] - points[i + 1][0], points[i][1] - points[i + 1][1])
        arc[i] = distance
      }
      points.forEach(([x, y], i) => {
        pos.push(x * side, y + lift, z)
        uv.push(...paintUV(z, side * arc[i]))
      })
    }
  for (const [k, side] of [1, -1].entries())
    for (let i = 0; i < zs.length - 1; i++)
      for (let j = 0; j < m - 1; j++) {
        if (!keep((zs[i] + zs[i + 1]) / 2, j)) continue
        const a = k * zs.length * m + i * m + j,
          b = a + 1,
          c = a + m,
          d = c + 1
        if (side > 0) index.push(a, b, c, b, d, c)
        else index.push(a, c, b, b, c, d)
      }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  g.setIndex(index)
  g.computeVertexNormals()
  return g
}
// The top 780 pixels wrap the sides and roof. Nose and tail occupy separate islands underneath.
const paintUV = (z: number, across: number) => [(512 + z * 200) / 1024, (390 + across * 200) / 1024]
function panelUV(g: T.BufferGeometry, end?: number) {
  const pos = g.getAttribute('position'),
    uv: number[] = []
  for (let i = 0; i < pos.count; i++) {
    if (end === undefined) uv.push(...paintUV(pos.getZ(i), pos.getX(i)))
    else uv.push(((end > 0 ? 260 : 760) + pos.getX(i) * 200) / 1024, (780 + pos.getY(i) * 200) / 1024)
  }
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
}
const steps = (a: number, b: number, n: number) =>
  Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n)
// A curved panel between four corners. `bulge` pushes the middle out.
function pane(a: V3, b: V3, c: V3, d: V3, bulge: V3, n = 8) {
  const pos: number[] = [],
    index: number[] = []
  const mix = (p: V3, q: V3, t: number) => p.map((v, i) => v + (q[i] - v) * t) as V3
  for (let i = 0; i <= n; i++)
    for (let j = 0; j <= n; j++) {
      const u = i / n,
        v = j / n,
        p = mix(mix(a, b, u), mix(d, c, u), v),
        k = 4 * u * (1 - u) * (0.6 + 1.6 * v * (1 - v))
      pos.push(p[0] + bulge[0] * k, p[1] + bulge[1] * k, p[2] + bulge[2] * k)
    }
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++) {
      const q = i * (n + 1) + j
      index.push(q, q + n + 1, q + 1, q + 1, q + n + 1, q + n + 2)
    }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  g.setIndex(index)
  g.computeVertexNormals()
  return g
}
export type Body = {
  root: T.Group
  hood: T.Group
  paint: T.MeshPhysicalMaterial
  lamps: {
    head: T.MeshStandardMaterial
    tail: T.MeshStandardMaterial
    blink: T.MeshStandardMaterial
    dash: T.MeshStandardMaterial
  }
  wheelYaw: T.Group // steering wheel
  glass: T.Mesh[]
  door: T.Vector3 // driver seat, for the people
}
// Round wheel arches are cut in the shader, so the panels need no special topology.
function archCut(m: T.Material, key: string) {
  m.customProgramCacheKey = () => 'arch' + key
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vAt;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt = position;')
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vAt;')
      .replace(
        '#include <clipping_planes_fragment>',
        `#include <clipping_planes_fragment>
        if (vAt.y > .1 && abs(vAt.x) > .5 && (distance(vAt.yz, vec2(.35, ${axle.toFixed(3)})) < .405 || distance(vAt.yz, vec2(.35, -${axle.toFixed(3)})) < .405)) discard;`,
      )
  }
  return m
}
const chrome: Finish = { metal: 0.95, rough: 0.12 }
export function carBody(style: Style, color: number, plate: string): Body {
  const p = plans[style],
    root = new T.Group()
  const paint = new T.MeshPhysicalMaterial({
    color,
    roughness: 0.38,
    metalness: 0.25,
    clearcoat: 1,
    clearcoatRoughness: 0.05,
    side: T.DoubleSide,
  })
  archCut(paint, 'paint')
  const inner = new T.MeshStandardMaterial({
    color: new T.Color(color).multiplyScalar(0.42),
    roughness: 0.7,
    metalness: 0.2,
    side: T.DoubleSide,
  })
  const nose = p.half.at(-1)![0],
    rear = p.half[0][0]
  const cabin: Cut = (z, j) => j >= shoulder && z < 0.62 && z > p.tail + 0.06,
    open: Cut = (z, j) => j >= shoulder && z > bay.z0 && z < bay.z1
  const zs = [
    ...steps(rear, p.tail, 5),
    ...steps(p.tail, -1, 9).slice(1),
    ...steps(-1, bay.z0, 12).slice(1),
    ...steps(bay.z0, bay.z1, 14).slice(1),
    ...steps(bay.z1, nose, 6).slice(1),
  ]
  solid(
    root,
    loft(p, zs, (z, j) => !cabin(z, j) && !open(z, j)),
    paint,
  )
  // Nose and tail caps
  for (const z of [nose, rear]) {
    const s = section(p, z),
      shape = new T.Shape(s.map(([x, y]) => new T.Vector2(x, y)))
    for (const [x, y] of [...s].reverse()) shape.lineTo(-x, y)
    const g = new T.ShapeGeometry(shape)
    g.translate(0, 0, z)
    panelUV(g, z)
    solid(root, g, paint)
  }
  // Hood, hinged at the windscreen
  const hood = new T.Group()
  hood.position.set(0, 0.97, bay.z0 + 0.02)
  root.add(hood)
  const skin = loft(p, steps(bay.z0 + 0.012, bay.z1 + 0.014, 14), (_, j) => j >= shoulder, 0.007)
  skin.translate(0, -0.97, -(bay.z0 + 0.02))
  solid(hood, skin, paint)
  const under = loft(p, steps(bay.z0 + 0.03, bay.z1 - 0.03, 8), (_, j) => j >= shoulder + 1, -0.018)
  under.translate(0, -0.97, -(bay.z0 + 0.02))
  solid(hood, under, inner)
  const grey = clayMaterial()
  solid(
    hood,
    clay((c) => {
      for (const s of [-1, 1])
        c.box(0x3a3f46, s * 0.3, -0.07, 0.6, 0.05, 0.02, 0.95, { rot: [0.05, s * 0.18, 0] })
      c.box(0x3a3f46, 0, -0.06, 0.3, 0.9, 0.02, 0.05)
      c.box(0x3a3f46, 0, -0.1, 1.02, 0.9, 0.02, 0.05)
      if (style === 'muscle') {
        c.box(0x202327, 0, 0.045, 0.62, 0.34, 0.07, 0.5, { bevel: 0.03, rough: 0.5 })
        c.box(0x0c0d0f, 0, 0.05, 0.875, 0.28, 0.045, 0.01)
      }
    }),
    grey,
  )

  // Greenhouse
  const at = (z: number): [number, number] => [
    read(p.half, z) * 0.9,
    read(p.belt, z) + (read(p.top, z) - read(p.belt, z)) * 0.42 + 0.012,
  ]
  const [fw, fy] = at(0.62),
    [rw, ry] = at(p.tail + 0.05),
    [zf, zr] = p.roofZ,
    r = p.roof,
    h = p.roofHalf,
    glassMat = new T.MeshPhysicalMaterial({
      color: 0x9fc6d4,
      roughness: 0.04,
      metalness: 0,
      transparent: true,
      opacity: 0.26,
      clearcoat: 1,
      clearcoatRoughness: 0.02,
      side: T.DoubleSide,
      depthWrite: false,
    })
  const glass: T.Mesh[] = []
  const window = (g: T.BufferGeometry) => {
    const m = solid(root, g, glassMat, false)
    m.renderOrder = 8
    glass.push(m)
  }
  window(
    pane(
      [-fw * 0.96, fy, 0.62],
      [fw * 0.96, fy, 0.62],
      [h * 0.97, r - 0.03, zf],
      [-h * 0.97, r - 0.03, zf],
      [0, 0.0, 0.09],
    ),
  )
  window(
    pane(
      [-rw * 0.96, ry, p.tail + 0.05],
      [rw * 0.96, ry, p.tail + 0.05],
      [h * 0.97, r - 0.03, zr],
      [-h * 0.97, r - 0.03, zr],
      [0, 0, -0.06],
    ),
  )
  const roof = pane(
    [h + 0.02, r - 0.03, zf + 0.03],
    [-h - 0.02, r - 0.03, zf + 0.03],
    [-h - 0.02, r - 0.03, zr - 0.02],
    [h + 0.02, r - 0.03, zr - 0.02],
    [0, 0.055, 0],
    10,
  )
  panelUV(roof)
  solid(root, roof, paint)
  const lining = roof.clone()
  lining.setIndex([...lining.index!.array].reverse())
  lining.computeVertexNormals()
  lining.translate(0, -0.012, 0)
  solid(root, lining, new T.MeshStandardMaterial({ color: 0xcfc6b4, roughness: 0.95 }), false)
  const mid = style === 'van' ? -0.42 : (zf + zr) / 2 - 0.05
  const pillars = new T.Group()
  root.add(pillars)
  const post = (a: V3, b: V3, w: number, d: number) => {
    const m = new T.Mesh(new T.BoxGeometry(w, 1, d), paint),
      A = new T.Vector3(...a),
      B = new T.Vector3(...b)
    m.geometry.deleteAttribute('uv')
    m.position.copy(A).add(B).multiplyScalar(0.5)
    m.scale.y = A.distanceTo(B) + 0.03
    m.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), B.sub(A).normalize())
    m.castShadow = m.receiveShadow = true
    pillars.add(m)
  }
  for (const s of [1, -1]) {
    const [mw, my] = at(mid)
    post([s * fw, fy - 0.02, 0.6], [s * h, r - 0.035, zf], 0.045, 0.06)
    post([s * mw, my - 0.02, mid], [s * h, r - 0.035, mid], 0.04, 0.09)
    post([s * rw, ry - 0.02, p.tail + 0.07], [s * h, r - 0.035, zr], 0.05, style === 'muscle' ? 0.2 : 0.12)
    post([s * h, r - 0.035, zf + 0.03], [s * h, r - 0.035, zr - 0.03], 0.055, 0.05)
    // Sills under the windows
    post([s * fw, fy - 0.012, 0.62], [s * mw, my - 0.012, mid], 0.05, 0.03)
    post([s * mw, my - 0.012, mid], [s * rw, ry - 0.012, p.tail + 0.05], 0.05, 0.03)
    const van = style === 'van'
    // The driver window is rolled down so that the key can be reached.
    if (s < 0)
      window(
        pane(
          [s * fw, fy, 0.56],
          [s * mw, my, mid + 0.05],
          [s * h, r - 0.05, mid + 0.05],
          [s * h, r - 0.05, zf],
          [s * 0.02, 0, 0],
        ),
      )
    if (van) {
      const g = pane(
        [s * mw, my, mid - 0.05],
        [s * rw, ry, p.tail + 0.1],
        [s * h, r - 0.05, zr],
        [s * h, r - 0.05, mid - 0.05],
        [s * 0.03, 0, 0],
      )
      solid(root, g, paint)
    } else
      window(
        pane(
          [s * mw, my, mid - 0.05],
          [s * rw, ry, p.tail + 0.12],
          [s * h, r - 0.05, zr],
          [s * h, r - 0.05, mid - 0.05],
          [s * 0.02, 0, 0],
        ),
      )
  }

  // Everything that never moves: bay walls, floor pan, bumpers, seats, suspension
  const trim = p.bump
  const bw = (z: number) => read(p.half, z)
  solid(
    root,
    clay((c) => {
      const dark = new T.Color(color).multiplyScalar(0.38).getHex(),
        flat: Finish = { rough: 0.65, metal: 0.2 }
      // Engine bay
      for (const s of [1, -1]) {
        c.box(dark, s * 0.625, 0.66, 1.2, 0.02, 0.45, 0.96, flat)
        c.box(dark, s * 0.625, 0.6, 1.86, 0.02, 0.34, 0.36, flat)
        c.box(dark, s * 0.71, 0.88, 1.2, 0.19, 0.02, 0.96, flat)
        c.box(dark, s * 0.7, 0.835, 1.86, 0.17, 0.02, 0.38, { ...flat, rot: [0.24, 0, 0] })
        c.box(0x2b2f36, s * 0.53, 0.5, 1.3, 0.15, 0.05, 0.62, { metal: 0.5, rough: 0.6 })
        c.box(0x2b2f36, s * 0.33, 0.51, 1.3, 0.3, 0.04, 0.09, { metal: 0.5, rough: 0.6 })
        // Struts, arms and hubs
        c.tube(0x30353c, s * 0.655, 0.62, axle, 0.09, 0.42, { rough: 0.5 })
        for (let i = 0; i < 6; i++)
          c.ring(0xe0a63a, s * 0.655, 0.52 + i * 0.05, axle, 0.06, 0.008, {
            rough: 0.5,
            rot: [Math.PI / 2, 0.12, 0],
          })
        c.limb(0x2b2f36, [s * 0.3, 0.27, axle], [s * 0.66, 0.25, axle], 0.024, 0.024, { metal: 0.5 })
        c.limb(0x2b2f36, [s * 0.3, 0.27, axle - 0.3], [s * 0.66, 0.25, axle], 0.02, 0.02, { metal: 0.5 })
        c.barX(0x59626b, s * 0.69, 0.33, axle, 0.15, 0.06, { metal: 0.6 })
        c.barX(0x59626b, s * 0.72, 0.33, -axle, 0.2, 0.1, { metal: 0.6 })
        c.limb(0x2b2f36, [s * 0.5, 0.33, -axle], [s * 0.55, 0.62, -axle - 0.1], 0.035, 0.035)
        // Inner wheel wells
        for (const z of [axle, -axle]) {
          const g = new T.CylinderGeometry(0.42, 0.42, 0.34, 28, 1, true, -Math.PI * 0.5, Math.PI)
          g.rotateZ(Math.PI / 2)
          g.rotateX(Math.PI)
          const inside = g.index!
          for (let i = 0; i < inside.count; i += 3) {
            const t = inside.getX(i)
            inside.setX(i, inside.getX(i + 1))
            inside.setX(i + 1, t)
          }
          const nm = g.getAttribute('normal')
          for (let i = 0; i < nm.count; i++) nm.setXYZ(i, -nm.getX(i), -nm.getY(i), -nm.getZ(i))
          c.own(g, 0x15171a, s * 0.755, 0.35, z, { rough: 0.95 })
          c.own(
            new T.TorusGeometry(0.405, 0.014, 8, 40, Math.PI * 0.98),
            style === 'van' ? 0x2a2d32 : new T.Color(color).multiplyScalar(0.72).getHex(),
            s * (bw(z) * 0.995),
            0.35,
            z,
            {
              rough: 0.5,
              rot: [0, Math.PI / 2, 0],
            },
          )
        }
        c.limb(0x9aa1a8, [s * 0.94, 0.62, 0.12], [s * 0.94, 0.62, 0.22], 0.012, 0.012, chrome)
        c.box(0x111316, s * 0.905, 0.3, 0, 0.03, 0.06, 1.7, { rough: 0.8 })
        // Mirrors
        c.limb(0x202327, [s * 0.86, fy + 0.02, 0.46], [s * 0.98, fy + 0.07, 0.44], 0.012, 0.012)
        c.box(style === 'muscle' ? 0xd4d9dd : 0x202327, s * 1.03, fy + 0.1, 0.44, 0.12, 0.09, 0.05, {
          bevel: 0.02,
          rough: 0.35,
        })
        c.box(0xbfd6e2, s * 1.03, fy + 0.1, 0.412, 0.1, 0.07, 0.004, { metal: 0.9, rough: 0.05 })
        // Seats
        c.box(0x33383f, s * 0.36, 0.52, -0.22, 0.46, 0.14, 0.5, { rough: 0.9, bevel: 0.05 })
        c.box(0x33383f, s * 0.36, 0.84, -0.5, 0.46, 0.6, 0.13, {
          rough: 0.9,
          bevel: 0.05,
          rot: [-0.18, 0, 0],
        })
        c.box(0x33383f, s * 0.36, 1.18, -0.57, 0.24, 0.13, 0.09, { rough: 0.9, bevel: 0.035 })
        c.box(0xb0463a, s * 0.36, 0.86, -0.425, 0.2, 0.5, 0.012, { rough: 0.9, rot: [-0.18, 0, 0] })
      }
      c.box(dark, 0, 0.7, 0.7, 1.26, 0.54, 0.025, flat)
      c.box(0x3a3f46, 0, 0.775, 2.03, 1.2, 0.05, 0.05, { rough: 0.5 })
      c.box(0x3a3f46, 0, 0.36, 2.04, 1.2, 0.07, 0.09, { rough: 0.5 })
      c.box(0x2b2f36, 0, 0.29, 0.95, 1.1, 0.05, 0.1, { metal: 0.4 })
      // Coil pack, fuse box, washer bottle, brake fluid
      c.box(0x23272c, -0.5, 0.74, 0.905, 0.1, 0.09, 0.24, { rough: 0.45, bevel: 0.012 })
      ;[0xe8483c, 0xf6c945, 0x4fbf67, 0x4a9ff0].forEach((q, i) =>
        c.tube(q, -0.49, 0.795, 0.98 - i * 0.05, 0.026, 0.03, { rough: 0.5 }),
      )
      c.box(0x23272c, 0.14, 0.72, 0.76, 0.16, 0.1, 0.08, { rough: 0.45, bevel: 0.012 })
      c.box(0xeef1e6, -0.49, 0.68, 1.78, 0.17, 0.22, 0.2, { rough: 0.35, bevel: 0.03 })
      c.box(0x4a9ff0, -0.49, 0.63, 1.78, 0.172, 0.1, 0.202, { rough: 0.3, bevel: 0.03 })
      c.tube(0x3f7fd9, -0.49, 0.8, 1.78, 0.07, 0.03)
      c.box(0x1f2329, 0.47, 0.64, 1.62, 0.2, 0.2, 0.34, { rough: 0.6, bevel: 0.03 })
      c.box(0x30353c, 0.47, 0.75, 1.62, 0.21, 0.02, 0.35, { rough: 0.5 })
      c.box(0x30353c, 0.44, 0.59, 0.92, 0.27, 0.02, 0.2, { rough: 0.6 })
      // Floor pan, tunnel and exhaust pipe
      c.box(0x24272c, 0, 0.3, -0.62, 1.5, 0.05, 2.62, { rough: 0.85 })
      c.box(0x24272c, 0, 0.38, -1.95, 1.3, 0.16, 0.24, { rough: 0.85 })
      c.box(0x1c1f23, 0, 0.27, -0.3, 0.26, 0.05, 2, { rough: 0.8 })
      for (const z of [0.3, -0.5]) c.box(0x33383f, 0, 0.265, z, 1.3, 0.03, 0.08, { rough: 0.7 })
      c.pipe(
        0x7f868d,
        [
          [-0.2, 0.44, 1.1],
          [0.02, 0.27, 0.9],
          [0.3, 0.235, 0.6],
          [0.36, 0.235, -0.6],
          [0.36, 0.3, -1.4],
        ],
        0.027,
        { metal: 0.8, rough: 0.45 },
      )
      c.barX(0x30353c, 0, 0.33, -axle, 0.08, 1.4, { metal: 0.5 })
      c.ball(0x3a3f46, 0, 0.33, -axle, 0.24, 0.24, 0.26, { metal: 0.5 })
      c.barZ(0x59626b, 0, 0.3, -0.3, 0.06, 1.9, { metal: 0.6, rough: 0.5 })
      // Dashboard
      c.box(0x24272c, 0, 0.9, 0.52, 1.4, 0.16, 0.3, { rough: 0.8, bevel: 0.05 })
      c.box(0x15171a, 0.36, 0.99, 0.42, 0.36, 0.07, 0.12, { rough: 0.7, bevel: 0.03 })
      c.box(0x3a2d24, 0, 0.72, -1.05, 1.3, 0.4, 0.14, { rough: 0.9, bevel: 0.05 })
      // Bumpers
      const fz = nose - 0.02,
        bz = rear + 0.02
      if (style === 'hatch') {
        c.box(trim, 0, 0.42, fz - 0.03, 1.36, 0.16, 0.16, { rough: 0.7, bevel: 0.05 })
        c.box(trim, 0, 0.48, bz, 1.5, 0.2, 0.14, { rough: 0.7, bevel: 0.05 })
        c.box(0x101214, 0, 0.62, fz + 0.012, 0.7, 0.1, 0.02, { rough: 0.6 })
        for (let i = 0; i < 4; i++)
          c.box(0x3a3f46, 0, 0.585 + i * 0.023, fz + 0.025, 0.66, 0.006, 0.012, chrome)
      } else if (style === 'muscle') {
        c.box(trim, 0, 0.47, fz + 0.03, 1.72, 0.1, 0.12, { ...chrome, bevel: 0.035 })
        c.box(trim, 0, 0.5, bz - 0.03, 1.72, 0.1, 0.12, { ...chrome, bevel: 0.035 })
        c.box(0x0d0e10, 0, 0.67, fz + 0.012, 1.42, 0.2, 0.03, { rough: 0.6 })
        for (let i = 0; i < 7; i++) c.box(0x9aa1a8, 0, 0.59 + i * 0.027, fz + 0.03, 0.8, 0.006, 0.012, chrome)
        c.box(0xd8412f, 0, 0.67, fz + 0.04, 0.09, 0.07, 0.012, { rough: 0.4 })
        c.box(0x0d0e10, 0, 0.72, bz - 0.008, 1.4, 0.14, 0.02)
      } else {
        c.box(trim, 0, 0.45, fz + 0.01, 1.62, 0.13, 0.13, { rough: 0.4, bevel: 0.04 })
        c.box(trim, 0, 0.42, bz - 0.02, 1.72, 0.13, 0.13, { rough: 0.4, bevel: 0.04 })
        c.box(0x101214, 0, 0.63, fz + 0.012, 0.74, 0.14, 0.02)
        for (let i = 0; i < 5; i++)
          c.box(0xb7bdc4, 0, 0.575 + i * 0.027, fz + 0.025, 0.7, 0.007, 0.012, chrome)
      }
      // Lamp housings
      for (const s of [1, -1]) lampRing(c, style, s, fz)
      // Wipers
      for (const x of [-0.38, 0.12])
        c.limb(0x111316, [x, fy + 0.025, 0.63], [x + 0.36, fy + 0.13, 0.545], 0.007, 0.005)
    }),
    grey,
  )
  if (style === 'muscle') stripes(root, p)

  const lamp = (tint: number, glow = 0) =>
    new T.MeshStandardMaterial({ color: tint, emissive: tint, emissiveIntensity: glow, roughness: 0.15 })
  const lamps = {
    head: lamp(0xfff4d8, 0.12),
    tail: lamp(0xd8161a, 0.18),
    blink: lamp(0xff9a1e, 0.15),
    dash: lamp(0x8df0ff, 0),
  }
  const front = nose - 0.02,
    back = rear - 0.004
  const disc = (m: T.Material, x: number, y: number, z: number, rx: number, ry = rx) => {
    const g = new T.SphereGeometry(1, 20, 12)
    const q = solid(root, g, m, false)
    q.scale.set(rx, ry, 0.035)
    q.position.set(x, y, z)
  }
  const slab = (m: T.Material, x: number, y: number, z: number, a: number, b: number) => {
    const q = solid(root, new T.BoxGeometry(a, b, 0.03), m, false)
    q.position.set(x, y, z)
  }
  for (const s of [1, -1]) {
    if (style === 'hatch') {
      disc(lamps.head, s * 0.5, 0.64, front + 0.012, 0.095)
      slab(lamps.blink, s * 0.56, 0.49, front + 0.055, 0.12, 0.035)
      slab(lamps.tail, s * 0.6, 0.76, back, 0.16, 0.2)
      slab(lamps.blink, s * 0.6, 0.63, back, 0.16, 0.05)
    } else if (style === 'muscle') {
      disc(lamps.head, s * 0.6, 0.67, front + 0.03, 0.078)
      slab(lamps.blink, s * 0.5, 0.4, front + 0.05, 0.14, 0.04)
      for (const i of [0, 1, 2]) slab(lamps.tail, s * (0.36 + i * 0.14), 0.72, back - 0.012, 0.11, 0.09)
      slab(lamps.blink, s * 0.18, 0.72, back - 0.012, 0.1, 0.05)
    } else {
      disc(lamps.head, s * 0.5, 0.63, front + 0.016, 0.1)
      slab(lamps.blink, s * 0.5, 0.49, front + 0.07, 0.11, 0.035)
      slab(lamps.tail, s * 0.78, 0.82, back, 0.09, 0.26)
      slab(lamps.blink, s * 0.78, 0.65, back, 0.09, 0.06)
    }
  }
  const gauge = solid(root, new T.PlaneGeometry(0.28, 0.05), lamps.dash, false)
  gauge.position.set(0.36, 0.995, 0.355)
  gauge.rotation.set(0.25, Math.PI, 0, 'YXZ')
  const wheelYaw = new T.Group()
  wheelYaw.position.set(0.36, 0.97, 0.26)
  wheelYaw.rotation.order = 'YXZ'
  wheelYaw.rotation.x = 0.42
  root.add(wheelYaw)
  solid(
    wheelYaw,
    clay((c) => {
      c.ring(0x15171a, 0, 0, 0, 0.17, 0.014, { rough: 0.6 })
      c.box(0x24272c, 0, 0, 0, 0.32, 0.03, 0.014)
      c.box(0x24272c, 0, -0.08, 0, 0.03, 0.16, 0.014)
      c.barZ(0x30353c, 0, 0, 0.005, 0.08, 0.03)
    }),
    grey,
  )
  plateSign(root, plate, nose + (style === 'muscle' ? 0.105 : 0.07), 0.45, 0)
  plateSign(
    root,
    plate,
    rear - 0.075 + (style === 'hatch' ? 0.02 : 0),
    style === 'hatch' ? 0.5 : 0.62,
    Math.PI,
  )
  return { root, hood, paint, lamps, wheelYaw, glass, door: new T.Vector3(0.36, 0.6, -0.3) }
}
function lampRing(c: Clay, style: Style, s: number, z: number) {
  const [x, y, r] =
    style === 'hatch' ? [0.5, 0.64, 0.1] : style === 'muscle' ? [0.6, 0.67, 0.085] : [0.5, 0.63, 0.106]
  c.barZ(0x15171a, s * x, y, z - 0.01, r * 2.05, 0.05, { rough: 0.5 })
  c.ring(0xd4d9dd, s * x, y, z + (style === 'muscle' ? 0.03 : 0.016), r, 0.011, chrome)
}
function stripes(root: T.Group, p: Plan) {
  // Two racing stripes that follow the hood, roof and deck.
  const m = new T.MeshPhysicalMaterial({
    color: 0xf4f1e8,
    roughness: 0.4,
    clearcoat: 1,
    clearcoatRoughness: 0.08,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    side: T.DoubleSide,
  })
  const strip = (parent: T.Object3D, zs: number[], y: (z: number) => number, oy = 0, oz = 0) => {
    for (const s of [1, -1]) {
      const pos: number[] = [],
        index: number[] = []
      zs.forEach((z, i) => {
        pos.push(s * 0.07, y(z) + oy, z + oz, s * 0.21, y(z) - 0.002 + oy, z + oz)
        if (i) index.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2, i * 2 - 1, i * 2 + 1)
      })
      const g = new T.BufferGeometry()
      g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
      g.setIndex(index)
      g.computeVertexNormals()
      solid(parent, g, m, false)
    }
  }
  const top = (z: number) => read(p.top, z) + 0.004
  strip(root, steps(-2.13, p.tail + 0.04, 8), top)
  strip(root, steps(p.roofZ[1] - 0.02, p.roofZ[0] + 0.02, 8), (z) => {
    const u = (z - p.roofZ[1]) / (p.roofZ[0] - p.roofZ[1])
    return p.roof - 0.025 + 0.055 * (0.6 + 1.6 * u * (1 - u)) * 0.97
  })
}
function plateSign(root: T.Group, text: string, z: number, y: number, yaw: number) {
  const canvas = document.createElement('canvas')
  canvas.width = 256
  canvas.height = 64
  const g = canvas.getContext('2d')!
  g.fillStyle = '#f4f1e6'
  g.fillRect(0, 0, 256, 64)
  g.strokeStyle = '#2b3a55'
  g.lineWidth = 6
  g.strokeRect(5, 5, 246, 54)
  g.fillStyle = '#22304a'
  g.font = "800 42px 'Barlow Condensed', sans-serif"
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.fillText(text, 128, 35)
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  const m = new T.Mesh(new T.PlaneGeometry(0.36, 0.09), new T.MeshStandardMaterial({ map, roughness: 0.5 }))
  m.position.set(0, y, z)
  m.rotation.y = yaw
  root.add(m)
}
