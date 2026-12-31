import * as T from 'three'
import {
  aerial,
  armTarget,
  armTip,
  at,
  bins,
  bounds,
  colors,
  distance,
  fixed,
  line,
  obstacles,
  palette,
  ringSize,
  terrain,
  waypoints,
  type Point,
} from './course'
import type { Machine } from './machines'
import { target, type TestView } from './trial'

const chalk = 0xfaf5d9,
  ink = 0x192e3b,
  steel = 0x617783,
  orange = 0xff642c,
  yellow = 0xffbd38,
  teal = 0x17e3b7

// Coordinates are in metres. Positive course distance looks down -Z.
export function yard(scene: T.Scene, k: Machine) {
  const sea = k === 'sub',
    desert = k === 'rover',
    stationary = fixed(k),
    rocket = k === 'rocket'
  const { half, start, end } = bounds(k)
  const mid = (end + start) / 2,
    d = end - start,
    width = half * 2
  const sky = sea ? 0x267b88 : desert ? 0xffd9a1 : 0x99d6ee
  scene.background = new T.Color(sky)
  scene.fog = new T.FogExp2(sky, sea ? 0.036 : 0.0085)
  scene.add(new T.HemisphereLight(sea ? 0xc2faff : 0xe6f7ff, desert ? 0xd8ac77 : 0x838a91, 1.89))
  const sun = new T.DirectionalLight(sea ? 0xd9fffb : 0xffe4b9, 2.31)
  sun.position.set(-32, 51, -25)
  scene.add(sun)
  const cube = new T.BoxGeometry(),
    tube = new T.CylinderGeometry(1, 1, 1, 18)
  const rings = new T.TorusGeometry(1, 0.046, 8, 40)
  const paints = new Map<number, T.Material>()
  function paint(c: number) {
    if (!paints.has(c))
      paints.set(
        c,
        [teal, 0xbcff6a].includes(c)
          ? new T.MeshBasicMaterial({ color: c })
          : new T.MeshStandardMaterial({ color: c, roughness: 0.72 }),
      )
    return paints.get(c)!
  }
  function group(g: T.Object3D, x = 0, y = 0, z = 0) {
    const node = new T.Group()
    g.add(node)
    node.position.set(x, y, -z)
    return node
  }
  function mesh(
    g: T.Object3D,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    c: number,
    shape: T.BufferGeometry = cube,
  ) {
    const node = new T.Mesh(shape, paint(c))
    node.position.set(x, y, -z)
    node.scale.set(w, h, d)
    g.add(node)
    return node
  }
  const batches = new Map<T.BufferGeometry, { matrix: T.Matrix4; color: T.Color }[]>()
  const dummy = new T.Object3D()
  function stamp(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    c: number,
    angle = 0,
    shape: T.BufferGeometry = cube,
    tilt = 0,
  ) {
    if (!batches.has(shape)) batches.set(shape, [])
    dummy.position.set(x, y, -z)
    dummy.rotation.set(0, -angle, tilt)
    dummy.scale.set(w, h, d)
    dummy.updateMatrix()
    batches.get(shape)!.push({ matrix: dummy.matrix.clone(), color: new T.Color(c) })
  }
  const floor = sea ? -17 : 0
  if (desert) {
    const sand = new T.PlaneGeometry(width + 10, d + 20, 100, 130)
    sand.rotateX(-Math.PI / 2)
    const pos = sand.attributes.position,
      shade = []
    for (let i = 0; i < pos.count; i++) {
      const y = terrain(k, pos.getX(i), mid - pos.getZ(i))
      pos.setY(i, y)
      shade.push(...new T.Color(0xe7aa6a).multiplyScalar(0.89 + 0.07 * y).toArray())
    }
    sand.setAttribute('color', new T.Float32BufferAttribute(shade, 3))
    sand.computeVertexNormals()
    const surface = new T.Mesh(sand, new T.MeshStandardMaterial({ vertexColors: true, flatShading: true }))
    surface.position.z = -mid
    scene.add(surface)
  } else {
    stamp(
      0,
      floor - 0.48,
      mid,
      width,
      0.95,
      d,
      sea ? 0x669688 : k === 'robot' || stationary ? 0x4d6572 : 0x405061,
    )
    for (let x = -half + 4; x < half; x += 4) stamp(x, floor, mid, 0.032, 0.024, d, sea ? 0x53999e : steel)
    for (let z = start + 4; z < end; z += 4) stamp(0, floor, z, width, 0.024, 0.032, sea ? 0x53999e : steel)
  }
  stamp(0, floor - 3, mid, 500, 1, 600, desert ? 0xc58153 : sea ? 0x357689 : 0x3b9eb5)
  for (const side of [-1, 1]) {
    if (!desert) {
      stamp(side * (half - 0.4), floor + 0.03, mid, 0.16, 0.04, d, yellow)
      stamp(side * half, floor + 0.44, mid, 0.46, 0.88, d, ink)
    }
    for (let z = start; z < end; z += 5) {
      const x = half * side,
        y = terrain(k, x, z)
      stamp(x, y + 1, z, 0.25, 2, 0.25, steel)
      stamp(x, y + 2, z, 0.29, 0.4, 0.29, orange)
      if (!sea && !desert) {
        stamp(x, y + 0.88, z, 0.49, 0.1, 3.9, chalk)
        if (z % 20 === 0) {
          stamp(x, y + 3, z, 0.13, 6, 0.13, ink)
          stamp(x - side * 0.87, y + 5.84, z, 1.8, 0.22, 0.47, steel)
          stamp(x - side * 1.21, y + 5.7, z, 0.94, 0.09, 0.38, chalk)
        }
      }
    }
  }
  // Terraced spires and harbour turbines frame the course, outside its bounds.
  const rotors: T.Group[] = []
  const spire = new T.CylinderGeometry(0.58, 1, 1, 7)
  for (let i = 0; i < 104; i++) {
    const theta = i * 2.4
    const amp = 10 + 31 * (0.5 + 0.5 * Math.sin(i * 42))
    const x = (half + 23 + amp) * Math.sin(theta),
      z = (d / 2 + 22 + amp) * Math.cos(theta) + mid
    const h = amp * 0.71
    stamp(x, h / 2 - 6 + floor, z, 11, h, 11, desert ? 0xad6949 : sea ? 0x406878 : 0x647d8a, theta, spire)
    stamp(x, h - 6 + floor, z, 6.44, 1, 6.44, desert ? 0xf5bb73 : sea ? 0x337477 : 0x70a98a, theta, spire)
    if (i % 13 === 0 && !sea) {
      stamp(x, h + 4, z, 0.65, 21, 0.65, chalk, 0, tube)
      const hub = group(scene, x, h + 14, z)
      mesh(hub, 0, 0, 0, 1, 1, 1, orange)
      for (let j = 0; j < 3; j++) {
        const blade = group(hub)
        blade.rotation.z = (j * Math.PI * 2) / 3
        mesh(blade, 0, 4.4, 0, 0.66, 8.8, 0.34, chalk)
        mesh(blade, 0, 8.7, 0, 0.7, 1.3, 0.38, orange)
      }
      rotors.push(hub)
    }
  }
  if (sea) {
    const water = new T.Mesh(
      new T.PlaneGeometry(180, d + 80),
      new T.MeshBasicMaterial({ color: 0x86ebf4, side: T.DoubleSide, transparent: true, opacity: 0.1 }),
    )
    water.rotation.x = Math.PI / 2
    water.position.set(0, 0.5, -mid)
    scene.add(water)
    for (let i = 0; i < 155; i++) {
      const x = 31 * Math.sin(i * 23.4),
        z = ((i * 7.76) % d) + start,
        h = 2 + Math.sin(i) * 1.53
      stamp(x, floor + h * 0.5, z, 0.28, h, 0.21, i % 4 ? 0x45b4a4 : 0xff9679, i, spire, 0.3 * Math.sin(i))
      stamp(x, 0.8, z, 1.8 + Math.cos(i), 0.035, 0.19, 0x87eddb, 0.22 * Math.cos(i))
    }
  }
  if (stationary) {
    // Safety islands, stock shelves and handling marks frame the two cells.
    for (const side of [-1, 1]) {
      stamp(side * 9, 0.04, 0.4, 0.11, 0.04, 18.2, yellow)
      stamp(0, 0.04, side * 9 + 0.4, 18, 0.04, 0.11, yellow)
      for (let j = -4; j <= 4; j++) {
        stamp(side * 9.39, 0.04, j * 1.86, 0.82, 0.04, 0.36, yellow, side * 0.63)
        stamp(j * 1.9, 0.04, 9.8, 0.87, 0.04, 0.42, yellow, -0.7)
      }
      for (let j = -1; j <= 2; j++) {
        const x = 11.55 * side,
          z = j * 3.64
        stamp(x, 0.13, z, 3.13, 0.26, 3.15, ink)
        for (let n = 0; n < 1 + ((j * j) % 3); n++) {
          stamp(x, 1.07 + n * 1.7, z, 2.87, 1.64, 2.86, j % 2 ? steel : 0x46758c)
          for (const s of [-1, 1]) stamp(x + s * 0.94, 1.07 + n * 1.7, z, 0.15, 1.69, 2.91, ink)
          stamp(x, 1.06 + n * 1.7, z - 1.44, 0.82, 0.44, 0.04, chalk)
        }
      }
      stamp(9 * side, 1.1, 9, 0.28, 2.24, 0.28, ink)
      stamp(9 * side, 2.38, 9, 0.31, 0.33, 0.31, teal)
    }
    for (let j = -2; j <= 2; j++) stamp(3.95 * j, 1.18, 13, 3.72, 2.36, 3.6, j % 2 ? ink : steel)
    if (k === 'arm') {
      for (let i = 0; i < 44; i++) {
        const angle = (i * Math.PI) / 22
        stamp(8 * Math.cos(angle), 0.03, 8 * Math.sin(angle), 0.19, 0.03, 0.65, steel, -angle)
      }
    }
  }
  if (rocket) {
    for (let y = 0; y <= 50; y += 2) {
      stamp(-6.15, y, 4, y % 10 === 0 ? 2 : 1, 0.12, 0.34, y === 30 ? teal : chalk)
    }
    stamp(-7, 25, 4, 0.4, 50, 0.4, steel)
    stamp(0, 30, 4, 26, 0.13, 0.1, teal)
    for (const a of [-1, 1]) stamp(3 * a, 0.02, 0, 0.08, 0.04, 8, yellow)
  }
  const cargo: { node: T.Group; z: number }[] = []
  for (const wall of obstacles[k] ?? []) {
    const { x, z, w, d, h, type } = wall
    if (type === 'cargo') {
      const node = group(scene, x, 0, z)
      for (let j = -2; j <= 2; j++) {
        mesh(node, j * 2.22, h / 2, 0, 2.18, h, d, orange)
        for (const a of [-1, 1]) mesh(node, j * 2.22 + 0.68 * a, h / 2, 0, 0.17, h + 0.06, d + 0.08, ink)
      }
      cargo.push({ node, z })
      continue
    }
    stamp(x, floor + h / 2, z, w, h, d, k === 'robot' ? 0x274758 : ink)
    stamp(
      x,
      floor + h - 0.17,
      z,
      w + 0.05,
      0.31,
      d + 0.05,
      type === 'hurdle' || k !== 'robot' ? orange : 0x76a4b3,
    )
    for (let j = -w / 2 + 0.6; j < w / 2 - 0.4; j += 1.54) {
      if (k !== 'robot')
        stamp(x + j, floor + h * 0.46, z, 0.56, Math.min(h * 0.67, 1.43), d + 0.11, yellow, 0, cube, -0.35)
    }
    if (h > 4) for (let y = 2; y < h - 1; y += 2) stamp(x, floor + y, z, w + 0.05, 0.24, d + 0.05, steel)
  }
  const gates: T.Group[] = []
  const pts = waypoints(k)
  if (!stationary)
    pts.forEach((dest, i) => {
      const x = dest.x,
        z = dest.z,
        ground = terrain(k, x, z)
      const last = i === pts.length - 1
      const node = group(scene, x, ground + 0.05, z)
      gates.push(node)
      if (rocket && !last) return
      if (last) {
        node.position.y = sea ? -0.17 : ground + 0.07
        mesh(node, 0, 0.03, 0, 4, 0.16, 4, ink, tube)
        mesh(node, 0, 0.12, 0, 3.72, 0.03, 3.72, teal, tube)
        mesh(node, 0, 0.16, 0, 3.44, 0.04, 3.44, 0x295966, tube)
        for (let j = -2; j <= 2; j++) mesh(node, 0, 0.2, 1.03 * j, 4.8, 0.04, 0.43, chalk)
      } else if (aerial(k)) {
        const size = ringSize(k)
        node.position.y = dest.y
        mesh(node, 0, 0, 0, size, size, size, sea ? yellow : teal, rings)
        for (const a of [-1, 1]) {
          mesh(node, a * size, 0, 0, 0.34, 0.81, 0.58, ink)
          mesh(node, a * size, 0, -0.31, 0.28, 0.57, 0.09, orange)
        }
        stamp(x, (ground + dest.y - size) / 2, z, 0.1, dest.y - size - ground, 0.1, steel)
      } else if (k === 'robot' || desert) {
        mesh(node, 0, 0.1, 0, 1.6, 0.15, 1.6, teal, tube)
        mesh(node, 0, 0.98, 0, 0.92, 1.72, 0.92, ink)
        mesh(node, 0, 1.76, 0, 0.84, 0.44, 0.84, yellow)
        for (let j = 0; j < 3; j++) mesh(node, 0, 0.55 + j * 0.36, 0, 0.99, 0.19, 0.99, teal)
      } else {
        for (const a of [-1, 1]) {
          mesh(node, a * 4.35, 2.8, 0, 0.58, 5.6, 0.56, ink)
          mesh(node, a * 4.35, 2.55, -0.31, 0.24, 4.75, 0.09, teal)
          mesh(node, a * 4.35, 0.54, 0, 0.81, 1.08, 0.82, orange)
        }
        mesh(node, 0, 5.56, 0, 9.27, 0.69, 0.59, ink)
        for (let j = -4; j <= 4; j++)
          mesh(node, j * 0.87, 5.56, -0.35, 0.53, 0.35, 0.18, j % 2 ? teal : chalk)
        mesh(node, 0, 0.02, 0, 8, 0.045, 0.27, teal)
      }
      if (!['car', 'rover', 'suit'].includes(k)) return
      const prev = pts[i - 1] ?? at(0, 0),
        dist = distance(prev, dest),
        angle = Math.atan2(x - prev.x, z - prev.z)
      for (let j = 1; j < dist - 2; j += 2.5) {
        const a = prev.x + Math.sin(angle) * j,
          b = prev.z + Math.cos(angle) * j
        stamp(a, terrain(k, a, b) + 0.051, b, 0.22, 0.073, 1.12, chalk, angle)
        if (k === 'car')
          for (const side of [-1, 1])
            stamp(
              a + Math.cos(angle) * 7 * side,
              0.04,
              b - Math.sin(angle) * 7 * side,
              0.35,
              0.05,
              2.3,
              j % 5 < 2 ? orange : chalk,
              angle,
            )
      }
    })
  const pointer = group(scene)
  for (const a of [-1, 1]) mesh(pointer, 0.33 * a, 0, 0, 0.9, 0.26, 0.29, 0xbcff6a).rotation.z = 0.58 * a
  const clawMark = group(scene),
    crate = group(scene),
    parcel = group(scene)
  const parcelBody = mesh(parcel, 0, 0.66, 0, 1.31, 1.29, 1.31, yellow)
  mesh(parcel, 0, 1.31, 0, 0.29, 0.04, 1.34, chalk)
  mesh(parcel, 0, 0.68, -0.665, 0.62, 0.39, 0.03, chalk)
  const laneMarks: T.Mesh[] = []
  if (k === 'arm') {
    mesh(clawMark, 0, 0.06, 0, 1.3, 1.3, 1.3, teal, rings).rotation.x = Math.PI / 2
    mesh(crate, 0, 0.56, 0, 1.17, 1.12, 1.17, orange)
    mesh(crate, 0, 0.56, 0, 0.24, 1.18, 1.21, ink)
    bins.forEach(({ x, z }, i) => {
      stamp(x, 0.08, z, 3.34, 0.16, 3.34, colors[i])
      for (const a of [-1, 1]) stamp(x + a * 1.55, 0.54, z, 0.23, 1, 0.23 + 3, colors[i])
    })
  } else if (k === 'factory') {
    stamp(0, 0.21, 2, 4, 0.42, 13, ink)
    for (let i = -4; i < 9; i++) stamp(0, 0.43, i, 3.69, 0.15, 0.82, steel)
    for (const a of [-1, 1]) stamp(a * 1.9, 0.61, 2, 0.2, 0.61, 13, yellow)
    stamp(-2.53, 0.35, 0, 1.4, 0.2, 0.25, orange)
    for (const a of [-1, 1]) stamp(a * 1.87, 1.63, 3, 0.26, 2.26, 0.42, yellow)
    stamp(0, 2.83, 3, 4, 0.36, 0.56, ink)
    stamp(0, 2.77, 2.71, 2.43, 0.13, 0.08, teal)
    for (let i = -3; i <= 3; i++) stamp(i * 0.39, 2.59, 3, 0.18, 0.14, 0.2, orange)
    for (let j = 0; j < 3; j++) {
      const x = (j - 1) * 4.1
      stamp(x, 0.36, -6.1, 3.8, 0.71, 3.3, palette[j])
      stamp(x, 0.73, -6.1, 3.3, 0.11, 2.85, ink)
      laneMarks.push(mesh(scene, x, 0.83, -6.1, 3.2, 0.12, 2.73, teal))
    }
  }
  const bubbles = sea
    ? Array.from({ length: 24 }, (_, i) =>
        mesh(scene, 0, 0, 0, 0.065, 0.065, 0.065, i % 3 ? 0x92dbe9 : 0x6ad8d3, rings),
      )
    : []
  for (const [shape, instances] of batches) {
    const batch = new T.InstancedMesh(
      shape,
      new T.MeshStandardMaterial({ roughness: 0.73 }),
      instances.length,
    )
    instances.forEach(({ matrix, color }, i) => {
      batch.setMatrixAt(i, matrix)
      batch.setColorAt(i, color)
    })
    scene.add(batch)
  }
  const ghosts = [0xf0b641, 0x61e7cd, 0xf28b83, 0xbbabfd].map((color) => {
    const node = group(scene)
    const material = new T.MeshBasicMaterial({ color, transparent: true, opacity: 0.38, depthWrite: false })
    node.add(new T.Mesh(cube, material))
    node.scale.set(1.8, 0.8, 3)
    return node
  })
  return (v: TestView, dt: number) => {
    const s = v.state,
      mark = target(v.rig, s)
    bubbles.forEach((p, i) => {
      const height = (i * 0.37 + s.t * 1.27) % 3
      const behind = 1.78 + height * 0.85
      p.position.set(
        s.x - Math.sin(s.yaw) * behind + Math.cos(i * 2.17) * 0.47,
        s.y + 0.52 + height,
        -s.z + Math.cos(s.yaw) * behind + Math.sin(i * 1.7) * 0.24,
      )
      p.rotation.y = -s.yaw
      p.visible = s.throttle > 0.1 && p.position.y < 0
    })
    if (!s.paused) for (const hub of rotors) hub.rotation.z += dt * 0.46
    cargo.forEach(({ node, z }) => {
      node.visible = z > s.pushed
      if (node.visible) node.position.y = s.reach > 0 ? s.reach * 0.17 : 0
    })
    gates.forEach((g, i) => (g.visible = i >= s.progress || i === gates.length - 1))
    pointer.visible = !!mark && !rocket
    if (mark) {
      const y = stationary
        ? 1.81
        : aerial(k)
          ? mark.y + ringSize(k) + 0.84
          : terrain(k, mark.x, mark.z) + (k === 'car' || k === 'suit' ? 6.67 : 2.95)
      pointer.position.set(mark.x, y + Math.sin(s.t * 4) * 0.21, -mark.z)
    }
    crate.visible = k === 'arm' && !!mark
    clawMark.visible = k === 'arm'
    if (k === 'arm' && mark) {
      const p = armTip(s.yaw, s.reach)
      clawMark.position.set(p.x, 0.05, -p.z)
      const c = s.held ? p : mark
      crate.position.set(c.x, s.held ? 0.53 : 0, -c.z)
      ;(crate.children[0] as T.Mesh).material = paint(colors[s.progress % 2])
    }
    parcel.visible = k === 'factory'
    if (k === 'factory') {
      parcelBody.material = paint(palette[line[s.sent % line.length]])
      parcel.position.set(
        (s.lane - 1) * 4.1 * Math.max(0, s.belt * 4 - 3),
        0.55 + Math.max(0, s.belt * 4 - 3) * 0.36,
        -8.24 + s.belt * 14.3,
      )
      laneMarks.forEach((m, i) => (m.visible = i === s.lane))
    }
    ghosts.forEach((g) => (g.visible = false))
    if (!stationary)
      for (const p of v.peers) {
        const g = ghosts[p.tint]
        g.visible = distance(s, p) > 0.95 || Math.abs(s.y - p.y) > 1
        g.position.set(p.x, p.y + 0.47, -p.z)
        g.rotation.y = -p.yaw
      }
  }
}
