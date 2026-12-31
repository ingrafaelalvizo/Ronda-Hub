import * as T from 'three'
import { Ribbon } from '../common/fx'
import type { Root, World } from '../common/stage'
import { accents, airframes, colors, logos, type Airline } from './airline'

export const white = 0xf2f8fc,
  red = 0xf34e36,
  ink = 0x0b2842,
  sky = 0x47c3c6,
  steel = 0x889db4,
  night = 0x081a2c,
  gold = 0xffbb56
const alloy = 0xd3e0ed
// Compress the several thousand repeating details into a handful of draws per section.
export function batch(group: Root) {
  const sets = new Map<T.BufferGeometry, T.Mesh[]>()
  group.updateMatrixWorld(true)
  const inverse = group.matrixWorld.clone().invert()
  group.traverse((obj) => {
    if (obj instanceof T.Mesh && !(obj instanceof T.InstancedMesh)) {
      if (!sets.has(obj.geometry)) sets.set(obj.geometry, [])
      sets.get(obj.geometry)!.push(obj)
    }
  })
  group.clear()
  for (const [geo, items] of sets) {
    const buf = new T.InstancedMesh(geo, new T.MeshLambertMaterial({ flatShading: true }), items.length)
    items.forEach((m, i) => {
      buf.setMatrixAt(i, new T.Matrix4().multiplyMatrices(inverse, m.matrixWorld))
      buf.setColorAt(i, (m.material as T.MeshLambertMaterial).color)
    })
    buf.computeBoundingSphere()
    group.add(buf)
  }
}
export function label(
  p: Root,
  text: string,
  color: string,
  x: number,
  y: number,
  z: number,
  width: number,
  height: number,
  yaw = 0,
  bg = '',
) {
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 128
  const c = canvas.getContext('2d')!
  if (bg) {
    c.fillStyle = bg
    c.fillRect(0, 0, 512, 128)
  }
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.fillStyle = color
  c.font = 'italic 900 98px Arial'
  c.fillText(text, 256, 68, 491)
  const tex = new T.CanvasTexture(canvas)
  tex.colorSpace = T.SRGBColorSpace
  tex.anisotropy = 4
  const mesh = new T.Mesh(
    new T.PlaneGeometry(width, height),
    new T.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, side: T.DoubleSide }),
  )
  mesh.position.set(x, y, z)
  mesh.rotation.y = yaw
  p.add(mesh)
  return mesh
}
export function repaintLabel(sign: ReturnType<typeof label>, text: string, color: string, emblem = false) {
  const tex = sign.material.map!
  const canvas = tex.image as HTMLCanvasElement
  const c = canvas.getContext('2d')!
  c.clearRect(0, 0, canvas.width, canvas.height)
  c.fillStyle = color
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  if (emblem) c.scale(4, 1)
  c.font = emblem ? '118px "Segoe UI Symbol", sans-serif' : 'italic 900 98px Arial'
  c.fillText(text, emblem ? 64 : 256, 68, emblem ? 122 : 491)
  c.resetTransform()
  tex.needsUpdate = true
}
function strip(p: Root, sections: number[][][], color: number) {
  const pos: number[] = []
  const n = sections[0].length
  for (let i = 0; i < sections.length - 1; i++)
    for (let j = 0; j < n; j++) {
      const a = sections[i],
        b = sections[i + 1],
        k = (j + 1) % n
      pos.push(...a[j], ...a[k], ...b[k], ...a[j], ...b[k], ...b[j])
    }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  geo.computeVertexNormals()
  const m = new T.Mesh(
    geo,
    new T.MeshStandardMaterial({
      color,
      side: T.DoubleSide,
      roughness: color === alloy ? 0.27 : 0.35,
      metalness: color === alloy ? 0.42 : 0.14,
    }),
  )
  m.receiveShadow = m.castShadow = true
  p.add(m)
  return m
}
// Longitudinal stations define the pressure hull and each nacelle.
function shell(p: Root, sections: number[][], color: number) {
  return strip(
    p,
    sections.map(([z, r, y = 0, aspect = 1]) =>
      Array.from({ length: 36 }, (_, i) => {
        const t = (i / 18) * Math.PI
        return [Math.cos(t) * r, y + Math.sin(t) * r * aspect, z]
      }),
    ),
    color,
  )
}
function aerofoil(p: Root, pts: number[][], color: number) {
  return strip(
    p,
    pts.map(([x, y, z, width, h]) => [
      [x, y, z - width * 0.47],
      [x, y + h * 0.45, z - width * 0.35],
      [x, y + h * 0.57, z - width * 0.18],
      [x, y + h * 0.45, z + width * 0.08],
      [x, y + 0.02, z + width * 0.53],
      [x, y - h * 0.32, z],
      [x, y - h * 0.25, z - width * 0.4],
    ]),
    color,
  )
}
export function airliner(w: World, root: Root) {
  const b = w.part.bind(w)
  const hull = w.group(root),
    wings = w.group(root),
    gear = w.group(root),
    panels = w.group(hull),
    paint = w.group(hull),
    stripes = w.group(hull),
    tail = w.group(hull)
  const names: ReturnType<typeof label>[] = []
  const marks: ReturnType<typeof label>[] = []
  const codes: ReturnType<typeof label>[] = []
  const engines: Root[] = []
  const spars: Root[] = [],
    ailerons: Root[] = [],
    elevators: Root[] = []
  const smoke = new T.Vector3()
  let nextPuff = 0,
    lastPaint = ''
  const trails = [-1, 1].map(
    () => new Ribbon(w.scene, { color: 0xfff8e4, width: 1.37, life: 1.12, max: 120, alpha: 0.43 }),
  )
  const beacon = b(hull, 0xff3d1f, 0, 3.04, 3, 0.42, 0.23, 0.38, 'orb', { glow: 5 })
  shell(
    hull,
    [
      [-28.85, 0.01, -0.55],
      [-28.5, 0.98, -0.52, 0.88],
      [-27.7, 1.65, -0.42, 0.85],
      [-26.6, 2.22, -0.32, 0.87],
      [-25.1, 2.62, -0.13, 0.94],
      [-23, 2.83],
      [-20, 2.97],
      [-16, 3],
      [15.7, 3],
      [18, 2.88, 0.08],
      [22, 2.3, 0.46],
      [26, 1.39, 1.01],
      [28.9, 0.61, 1.34],
      [30.6, 0.24, 1.55],
      [30.8, 0.005, 1.58],
    ],
    white,
  )
  shell(
    hull,
    [
      [-26.2, 0.01, -1.3],
      [-24, 1.76, -1.42, 0.58],
      [-20, 2.7, -1.19, 0.67],
      [-15, 2.79, -1.2, 0.68],
      [13.5, 2.79, -1.2, 0.68],
      [18, 2.51, -1.08, 0.7],
      [23, 1.37, -0.62, 0.69],
      [27, 0.01, 0.32],
    ],
    ink,
  )
  // Fin and wrap-around tail blaze.
  const fin = w.group(hull, 0, 1.1, 0)
  fin.rotation.z = Math.PI / 2
  aerofoil(
    fin,
    [
      [0, 0, 21, 14, 0.87],
      [2, 0, 22, 11, 0.69],
      [9.8, 0, 26.4, 4.6, 0.33],
      [10.1, 0, 26.5, 4.3, 0.28],
      [10.23, 0, 26.51, 4.25, 0],
    ],
    red,
  )
  const fans: Root[] = [],
    flaps: Root[] = [],
    lights: Root[] = []
  for (const side of [-1, 1]) {
    const spar = w.group(wings)
    const fixtures = w.group(spar)
    spars.push(spar)
    const sideView = (side * Math.PI) / 2
    names.push(label(hull, 'CLOUDLINE', '#103d5b', side * 2.942, 1.11, -11.2, 8.7, 1.16, sideView))
    codes.push(label(hull, 'CL • 067', '#163852', side * 2.942, 1.11, 12.4, 3.3, 0.7, sideView))
    marks.push(label(hull, '', '#ffffff', side * 0.38, 8.2, 25.6, 3.96, 3.96, sideView))
    for (let k = 0; k < 3; k++) {
      b(
        tail,
        k === 1 ? gold : white,
        0.31 * side,
        9.3 - k * 0.96,
        26.9 - k * 1.05,
        0.11,
        0.53,
        2.18 + k * 0.34,
      ).rotation.x = 0.43
    }
    for (let n = 0; n < 57; n++) {
      const z = -18.6 + n * 0.654
      if ([-17, -0.95, 16].some((a) => Math.abs(z - a) < 0.87)) continue
      const x = side * (3.01 - 0.04 * Math.max(0, Math.abs(z) - 16))
      b(panels, steel, x, 0.16, z, 0.14, 0.55, 0.429, 'orb')
      b(panels, ink, x + side * 0.027, 0.16, z, 0.145, 0.485, 0.36, 'orb')
      b(panels, 0x487d99, x + side * 0.093, 0.237, z, 0.035, 0.14, 0.259)
    }
    for (const [n, z] of [-17, -0.95, 16].entries()) {
      b(panels, steel, side * 3, 0.04, z, 0.085, 2.03, 1.11)
      b(panels, white, side * 3.05, 0.04, z, 0.065, 1.94, 1.03)
      b(panels, ink, side * 3.085, 0.37, z, 0.06, 0.45, 0.32, 'orb')
      b(paint, red, side * 3.09, -0.06, z - 0.14, 0.034, 0.08, 0.29)
      b(panels, gold, side * 3.09, -0.26, z, 0.03, 0.12, 0.34)
      if (n === 0) b(paint, red, side * 3.06, 0.68, z + 1, 0.043, 1.22, 0.36).rotation.x = 0.3
    }
    for (let k = 0; k < 2; k++) {
      b(
        k ? stripes : paint,
        k ? gold : red,
        side * (2.87 - k * 0.082),
        -0.94 - k * 0.307,
        0,
        0.09,
        k ? 0.14 : 0.44,
        34.3,
      )
      b(
        k ? stripes : paint,
        k ? gold : red,
        side * (2.8 - k * 0.085),
        -0.44 - k * 0.307,
        18.41,
        0.078,
        k ? 0.15 : 0.45,
        3.17,
      ).rotation.set(-0.34, -side * 0.155, 0, 'YXZ')
    }
    for (const [x, y, z, angle, span] of [
      [0.88, 0.92, -26.6, 0.42, 1.88],
      [2.06, 0.92, -25.67, 1.03, 1.32],
      [2.51, 0.91, -24.48, 1.36, 1.06],
    ]) {
      b(panels, ink, side * x, y, z, span, 0.94, 0.16).rotation.set(0.55, -side * angle, 0, 'YXZ')
      b(panels, 0x2d637d, side * (x + 0.04), y + 0.15, z - 0.015, span * 0.89, 0.37, 0.17).rotation.set(
        0.55,
        -side * angle,
        0,
        'YXZ',
      )
    }
    b(panels, steel, 2.755 * side, 0.36, -22.78, 0.11, 0.16, 0.88)
    // Main spar, upturned wingtip, control surfaces and horizontal stabiliser.
    aerofoil(
      spar,
      [
        [side * 0.35, -0.85, 0.28, 13.3, 1.15],
        [side * 7.7, -0.68, 2.22, 9.7, 0.96],
        [side * 15, 0.01, 4.29, 6.57, 0.61],
        [side * 28.55, 1.7, 8.91, 2.1, 0.18],
        [side * 28.63, 1.7, 8.91, 2.1, 0.01],
      ],
      alloy,
    )
    aerofoil(
      spar,
      [
        [side * 28.45, 1.62, 8.9, 2.08, 0.19],
        [side * 29.34, 2.57, 9.55, 1.71, 0.19],
        [side * 29.8, 4.45, 10.36, 0.87, 0.12],
        [side * 29.8, 4.48, 10.36, 0.85, 0.01],
      ],
      red,
    )
    aerofoil(
      wings,
      [
        [0, 1.5, 22.42, 6.32, 0.55],
        [side * 10.8, 2.78, 26.28, 1.91, 0.21],
        [side * 10.87, 2.8, 26.28, 1.88, 0],
      ],
      white,
    )
    b(paint, red, side * 10.39, 2.76, 26.24, 0.53, 0.17, 1.99).rotation.y = -side * 0.4
    for (let i = 0; i < 4; i++)
      b(fixtures, steel, side * (5.9 + 3.1 * i), -1.01 + 0.265 * i, 5.45 + 0.36 * i, 0.48, 0.64, 4.21, 'orb')
    const flap = w.group(spar, side * 10, -0.39, 6.43)
    b(flap, 0xb7c9d9, 0, 0, 0.79, 13.8, 0.22, 1.63).rotation.set(0, -side * 0.117, side * 0.078, 'YXZ')
    flaps.push(flap)
    const aileron = w.group(spar, side * 21, 0.79, 8.12)
    b(aileron, 0xb2c6da, 0, 0, 0.43, 10.8, 0.16, 0.94).rotation.set(0, -side * 0.164, side * 0.117, 'YXZ')
    ailerons.push(aileron)
    const elevator = w.group(hull, side * 5.79, 2.13, 25.8)
    b(elevator, alloy, 0, 0, 0.54, 8.3, 0.125, 0.97).rotation.set(0, -side * 0.13, side * 0.117, 'YXZ')
    elevators.push(elevator)
    for (let i = 0; i < 3; i++) {
      b(fixtures, 0x94acbe, side * (7 + 5 * i), -0.21 + i * 0.52, 2.15 + i * 1.61, 0.07, 0.08, 7.5 - i * 1.35)
      b(
        fixtures,
        0xa0b4ca,
        side * (6 + 3 * i),
        -0.26 + i * 0.28,
        0.7 + i * 1.24,
        3,
        0.055,
        0.08,
      ).rotation.set(0, -side * 0.32, side * 0.09, 'YXZ')
    }
    b(spar, 0xfff7c7, side * 5.2, -0.65, -4.1, 0.54, 0.27, 0.58, 'orb', { glow: 3 })
    for (let k = 0; k < 3; k++)
      b(fixtures, steel, side * (10 + 6.8 * k), -0.32 + 0.68 * k, 2.2 + 2.29 * k, 6, 0.04, 0.11).rotation.set(
        0,
        -side * 0.394,
        side * 0.103,
        'YXZ',
      )
    b(spar, side < 0 ? 0xff2614 : 0x17dc82, side * 29.56, 3.95, 9.71, 0.31, 0.24, 0.51, 'orb', { glow: 2 })
    const light = b(spar, white, side * 28.6, 1.7, 8.2, 0.44, 0.48, 0.71, 'orb', { glow: 6 })
    lights.push(light)
    // Turbofan with stepped intake lip, black core and rotating vanes.
    const engine = w.group(spar, side * 9.39, -2.32, -1.26)
    engines.push(engine)
    const fan = w.group(engine, 0, 0, -2.36)
    fans.push(fan)
    b(fixtures, steel, side * 9.39, -1.24, 0.99, 0.88, 1.54, 5.75).rotation.x = -0.18
    shell(
      engine,
      [
        [-2.64, 1.5],
        [-2.21, 1.62],
        [0.64, 1.57],
        [1.77, 1.36],
      ],
      red,
    )
    shell(
      engine,
      [
        [-2.25, 1.61],
        [-2.69, 1.56],
        [-2.82, 1.47],
        [-2.81, 1.31],
        [-2.54, 1.21],
      ],
      alloy,
    )
    shell(
      engine,
      [
        [1.73, 1.36],
        [1.94, 1.28],
        [1.95, 0.98],
        [2.81, 0.93],
        [3.59, 0.66],
      ],
      steel,
    )
    for (const [z, r, c] of [
      [-2.34, 2.55, night],
      [1.96, 2.5, ink],
      [3.56, 1.34, night],
      [3.69, 0.83, steel],
    ])
      b(engine, c, 0, 0, z, r, 0.17, r, 'tube').rotation.x = Math.PI / 2
    for (let i = 0; i < 19; i++) {
      const t = i * 0.3307
      b(
        fan,
        i % 2 ? 0x5a6978 : 0x394354,
        Math.sin(t) * 0.741,
        Math.cos(t) * 0.741,
        -0.134,
        0.11,
        0.92,
        0.12,
      ).rotation.z = -t + 0.38
    }
    b(fan, alloy, 0, 0, -0.23, 0.51, 0.51, 0.43, 'orb')
    batch(fan)
    batch(fixtures)
  }
  batch(panels)
  batch(tail)
  // World materials are shared by color. Keep custom liveries local to the aircraft.
  const body = new T.MeshStandardMaterial({ color: red })
  const trim = new T.MeshStandardMaterial({ color: gold })
  for (const item of paint.children) if (item instanceof T.Mesh) item.material = body
  for (const item of stripes.children) if (item instanceof T.Mesh) item.material = trim
  const accent: T.MeshStandardMaterial[] = []
  wings.traverse((o) => {
    if (o instanceof T.Mesh && o.material.color.getHex() === red) accent.push(o.material)
  })
  hull.traverse((o) => {
    if (o instanceof T.Mesh && o.material.color?.getHex() === red) accent.push(o.material)
  })
  const paints = [red, 0x088e9c, 0x753b9a, 0xf8a21b]
  for (const [x, z] of [
    [0, -18],
    [-4.65, 3],
    [4.65, 3],
  ]) {
    const strut = w.group(gear, x, -0.98, z)
    b(strut, steel, 0, -1.65, 0, 0.32, 3.31, 0.32, 'tube')
    b(strut, alloy, 0, -2.28, 0.49, 0.17, 1.95, 0.21).rotation.x = -0.53
    for (const side of [-1, 1])
      for (const n of x ? [-0.72, 0.72] : [0]) {
        b(strut, night, side * 0.38, -3.45, n, 1.27, 0.56, 1.27, 'tube').rotation.z = 1.57
        b(strut, steel, side * 0.38, -3.45, n, 0.71, 0.59, 0.71, 'tube').rotation.z = 1.57
      }
  }
  batch(gear)
  return {
    hull,
    wings,
    update: (dt: number, t: number, s: any) => {
      const a: Airline | null = s.airline
      const signature = a ? [a.name, a.color, a.accent, a.logo, a.active].join('/') : String(s.paint)
      if (lastPaint !== signature) {
        lastPaint = signature
        for (const mat of accent) mat.color.set(a ? colors[a.color] : paints[s.paint])
        tail.visible = !a
        if (a) {
          trim.color.set(accents[a.accent])
          for (const name of names) repaintLabel(name, a.name.toUpperCase(), '#103d5b')
          for (const code of codes) repaintLabel(code, airframes[a.active].code, '#163852')
          for (const mark of marks) repaintLabel(mark, logos[a.logo], accents[a.accent], true)
          for (const spar of spars) spar.scale.x = a.active === 1 ? 1.13 : 1
          for (const engine of engines) engine.scale.setScalar(a.active === 2 ? 1.14 : 1)
        }
      }
      gear.scale.y += ((s.gear ? 1 : 0.14) - gear.scale.y) * (1 - Math.exp(-dt * 2.6))
      gear.visible = hull.visible && gear.scale.y > 0.155
      beacon.visible = s.beacon && (w.props.reducedMotion || t % 1.8 < 0.2)
      for (let i = 0; i < 2; i++) {
        const side = i * 2 - 1,
          spar = spars[i],
          trail = trails[i]
        const flex =
          s.y > 0
            ? 0.042 * s.lift +
              (w.props.reducedMotion ? 0 : 0.003 * Math.sin(t * 4.3 + i * 0.2) + 0.022 * s.bump)
            : 0
        spar.rotation.z += (side * flex - spar.rotation.z) * (1 - Math.exp(-dt * 4.6))
        ailerons[i].rotation.x = -side * s.roll * 0.58 - (s.brake ? 0.44 : 0)
        elevators[i].rotation.x = -s.pitch * 1.2
        if (s.y > 96 && hull.visible && s.v > 80) {
          smoke.set(side * 28.46, 1.71, 9.4)
          spar.localToWorld(smoke)
          trail.push(smoke.x, smoke.y, smoke.z, t, Math.min(1, (s.y - 96) * 0.01))
        } else trail.lift()
        trail.update(t, w.camera)
      }
      if (s.fire && t >= nextPuff) {
        nextPuff = t + 0.035
        smoke.set(-9.3, -2.27, 2.37)
        spars[0].localToWorld(smoke)
        w.fx.burst('smoke', smoke.x, smoke.y, smoke.z, { n: 3, life: 1.12, size: 2.7, area: 1.3, speed: 5 })
        if (s.fire === 1)
          w.fx.burst('fire', smoke.x, smoke.y, smoke.z, { n: 6, life: 0.16, size: 2.9, area: 1.2, speed: 4 })
      }
      for (const fan of fans) fan.rotation.z += dt * (3 + s.thrust * 48)
      for (const flap of flaps) flap.rotation.x += ((s.flaps ? 0.37 : 0) - flap.rotation.x) * dt * 2
      for (const light of lights) light.visible = s.wingLights && (w.props.reducedMotion || t % 1.4 < 0.17)
    },
  }
}
