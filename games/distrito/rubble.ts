import * as T from 'three'
import type { World } from '../common/stage'
import { surface } from '../common/render'
import { vector, type Block, type Field } from './blocks'
import { material, spatial, strikes } from './sound'

const palette = [
  0x4b8f9e, 0xb0673c, 0x94455c, 0x4a8d80, 0x5d72a3, 0x8d5564, 0x6c7f9e, 0x4d86a2, 0x39828b, 0xad6841,
  0x4c6996, 0x866585,
]
const dummy = new T.Object3D(),
  hidden = new T.Matrix4().makeScale(0, 0, 0)
type Bit = {
  p: T.Vector3
  v: T.Vector3
  r: T.Euler
  w: T.Vector3
  s: T.Vector3
  c: T.Color
  age: number
  floor: number
  rest: boolean
}
// Destructible buildings, falling debris, rebar in fresh holes, bullet holes and tracers.
export function rubble(w: World, field: Field) {
  const kinds = {
    wall: surface(0xffffff, { rough: 0.74, detail: 0.7, bevel: 0.018 }),
    steel: surface(0xffffff, { rough: 0.45, metal: 0.45, detail: 0.5, bevel: 0 }),
    neon: new T.MeshBasicMaterial(),
    glass: new T.MeshStandardMaterial({
      transparent: true,
      opacity: 0.3,
      roughness: 0.08,
      metalness: 0.3,
      depthWrite: false,
    }),
  }
  type Kind = keyof typeof kinds
  const parts: Record<Kind, { b: Block; m: T.Matrix4; c: T.Color }[]> = {
    wall: [],
    steel: [],
    neon: [],
    glass: [],
  }
  // Offsets and sizes are fractions of the block.
  function add(kind: Kind, b: Block, color: number, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1, hdr = 1) {
    dummy.position.set(b.x + b.w * x, b.y + b.h * y, b.z + b.d * z)
    dummy.rotation.set(0, 0, 0)
    dummy.scale.set(b.w * sx, b.h * sy, b.d * sz)
    dummy.updateMatrix()
    parts[kind].push({ b, m: dummy.matrix.clone(), c: new T.Color(color).multiplyScalar(hdr) })
  }
  for (const b of field.blocks) {
    if (b.kind === 'cargo') continue
    const base = palette[b.building % palette.length] ?? 0x5b7488,
      neon = b.building % 2 ? 0xff9b51 : 0x4fe3ff,
      wide = b.w > b.d,
      low = b.y - b.level * 6
    const face = (
      kind: Kind,
      c: number,
      a: number,
      y: number,
      sa: number,
      sy: number,
      deep: number,
      hdr = 1,
    ) => (wide ? add(kind, b, c, a, y, 0, sa, sy, deep, hdr) : add(kind, b, c, 0, y, a, deep, sy, sa, hdr))
    if (b.kind === 'panel') {
      const tone = new T.Color(base).multiplyScalar(0.86 + ((b.i * 37) % 11) * 0.026).getHex()
      add('wall', b, low < 1.4 ? new T.Color(tone).multiplyScalar(0.6).getHex() : tone)
      if (low < 1) face('steel', 0x1b2838, 0, -0.4, 1.001, 0.2, 1.24)
      if (low > 2 && low < 3) face('steel', 0x2b3b52, 0, 0.44, 1.001, 0.1, 1.3)
      if (low > 4.6) face('neon', neon, 0, -0.38, 0.9, 0.045, 1.25, 1.6)
      if (low > 1.5 && low < 3 && b.i % 9 === 0) face('neon', 0xffb347, 0, 0, 0.32, 0.2, 1.1, 1.3)
    } else if (b.kind === 'stair') {
      add('steel', b, 0x223443, 0, -0.04 / b.h, 0, 1, 1 - 0.08 / b.h, 1)
      add('steel', b, 0x607487, 0, 0.5 - 0.04 / b.h, 0, 1.01, 0.08 / b.h, 1)
      for (const k of [-0.42, 0.42])
        add('neon', b, 0xffbb5c, k, 0.5, Math.sign(b.z) * 0.45, 0.11, 0.036 / b.h, 0.16)
    } else if (b.kind === 'column') {
      add('steel', b, 0x32465c)
      add('steel', b, 0x18222f, 0, -0.42, 0, 1.25, 0.16, 1.25)
      add('steel', b, 0xe0a030, 0, -0.33, 0, 1.12, 0.02, 1.12)
      add('neon', b, neon, 0, 0.42, 0, 1.12, 0.012, 1.12, 1.6)
    } else if (b.kind === 'deck') {
      add('wall', b, (b.i * 7) % 3 ? 0x5f6f7a : 0x55646f)
      if (b.i % 3 === 0) add('neon', b, 0xffe2b0, 0, -0.54, 0, 0.5, 0.1, 0.07, 1.5)
    } else if (b.kind === 'window') {
      add('glass', b, b.i % 3 === 1 ? 0x6fd0ea : 0xb4f0ff, 0, 0, 0, 1, 1, 0.5)
      for (const k of [-0.49, 0, 0.49]) face('steel', 0x1f3145, k, 0, 0.02, 1, 1.05)
      face('steel', 0x1f3145, 0, -0.48, 1, 0.04, 1.15)
    } else if (b.kind === 'skylight') {
      add('glass', b, 0x8feaff)
      for (const k of [-0.25, 0.25]) add('steel', b, 0x2a4660, k, 0, 0, 0.016, 1.3, 1)
      for (const k of [-0.49, 0.49]) add('neon', b, 0x6ff5ff, 0, 0, k, 1, 1.2, 0.012, 1.3)
    } else if (b.kind === 'canister') {
      add('steel', b, 0xc7371f, 0, 0, 0, 0.92, 0.94, 0.92)
      for (const y of [-0.44, 0, 0.44]) add('steel', b, 0x6e1a10, 0, y, 0, 1, 0.07, 1)
      add('neon', b, 0xffc24a, 0, 0.22, 0, 0.95, 0.12, 0.95, 1.4)
    } else {
      add('steel', b, b.h < 1.2 ? 0x2c3d52 : 0x3a4d61)
      add('steel', b, base, 0, 0.44, 0, 1.03, 0.12, 1.04)
      if (b.h < 1.2) for (const k of [-0.28, 0.2]) add('neon', b, neon, k, 0.7, 0, 0.26, 0.42, 0.06, 0.7)
      else if (b.h < 2.5) add('neon', b, 0xffb84d, 0, 0.1, 0, 1.005, 0.03, 1.005)
    }
  }
  const owned = new Map<number, [T.InstancedMesh, number][]>(),
    plain = new T.BoxGeometry()
  for (const kind of Object.keys(kinds) as Kind[]) {
    const solid = kind === 'wall' || kind === 'steel',
      m = new T.InstancedMesh(plain, kinds[kind], parts[kind].length)
    parts[kind].forEach((p, i) => {
      m.setMatrixAt(i, p.m)
      m.setColorAt(i, p.c)
      if (!owned.has(p.b.i)) owned.set(p.b.i, [])
      owned.get(p.b.i)!.push([m, i])
    })
    m.frustumCulled = false
    m.castShadow = kind === 'wall'
    m.receiveShadow = solid
    w.scene.add(m)
  }
  const pool = (g: T.BufferGeometry, m: T.Material, n: number) => {
    const mesh = new T.InstancedMesh(g, m, n)
    // One zero-size copy compiles the shader during loading, not on the first shot.
    mesh.count = 1
    mesh.setMatrixAt(0, hidden)
    mesh.frustumCulled = false
    mesh.setColorAt(0, new T.Color(1, 1, 1))
    w.scene.add(mesh)
    return mesh
  }
  const rock = new T.BoxGeometry(1, 1, 1, 1, 1, 1).toNonIndexed(),
    pos = rock.getAttribute('position')
  for (let i = 0; i < pos.count; i++) {
    const [x, y, z] = [pos.getX(i), pos.getY(i), pos.getZ(i)],
      k = 0.8 + 0.4 * Math.abs(Math.sin(x * 12 + y * 7 + z * 23))
    pos.setXYZ(i, x * k, y * k, z * k)
  }
  rock.computeVertexNormals()
  const heap = pool(rock, new T.MeshStandardMaterial({ roughness: 0.85, flatShading: true }), 420)
  heap.castShadow = true
  const rods = pool(
    new T.CylinderGeometry(0.018, 0.018, 1, 5),
    new T.MeshStandardMaterial({ color: 0x8a5236, roughness: 0.6, metalness: 0.6 }),
    500,
  )
  const hole = new T.MeshBasicMaterial({
    color: 0x080a0d,
    transparent: true,
    opacity: 0.85,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -4,
  })
  const holes = pool(new T.CircleGeometry(0.055, 7), hole, 140)
  const streak = pool(
    plain,
    new T.MeshBasicMaterial({ blending: T.AdditiveBlending, transparent: true, depthWrite: false }),
    60,
  )
  streak.layers.set(1)
  const bits: Bit[] = [],
    marks: { b: number; m: T.Matrix4 }[] = [],
    lines: { a: T.Vector3; d: T.Vector3; l: number; at: number; c: T.Color; w: number }[] = [],
    down = vector(0, -1, 0)
  let stubs = 0
  function shed(b: Block, from: T.Vector3 | null, n: number, scale = 1) {
    const glass = b.kind === 'window' || b.kind === 'skylight',
      color = glass ? 0xbdeeff : b.kind === 'deck' ? 0x6d7b84 : (palette[b.building] ?? 0x5b7488)
    for (let i = 0; i < n; i++) {
      const p = new T.Vector3(
        b.x + b.w * (Math.random() - 0.5),
        b.y + b.h * (Math.random() - 0.5),
        b.z + b.d * (Math.random() - 0.5),
      )
      const v = new T.Vector3((Math.random() - 0.5) * 3, Math.random() * 2, (Math.random() - 0.5) * 3)
      if (from)
        v.add(
          p
            .clone()
            .sub(from)
            .setLength(3 + Math.random() * 5),
        )
      const s = (0.14 + Math.random() * 0.3) * scale
      bits.push({
        p,
        v,
        r: new T.Euler(Math.random() * 6, Math.random() * 6, 0),
        w: new T.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(13),
        s: glass ? new T.Vector3(s * 0.8, 0.02, s * 0.6) : new T.Vector3(s * 1.3, s * 0.7, s),
        c: new T.Color(color).multiplyScalar(0.65 + Math.random() * 0.5),
        age: Math.random() * 3,
        floor: NaN,
        rest: false,
      })
    }
    while (bits.length > 420) bits.shift()
  }
  let born = 0
  return {
    // Neon on the buildings follows the power grid.
    dim(dark: number) {
      kinds.neon.color.setScalar(1 - dark * 0.88)
    },
    // Hides broken blocks and throws their pieces. `quiet` skips the show for late joiners.
    crumble(list: Block[], from: T.Vector3 | null, quiet: boolean) {
      let dust = 0
      for (const b of list) {
        for (const [m, i] of owned.get(b.i) ?? []) {
          m.setMatrixAt(i, hidden)
          m.instanceMatrix.needsUpdate = true
        }
        if (b.kind === 'panel' || b.kind === 'deck')
          for (let k = 0; k < 2; k++) {
            const i = stubs++ % 500
            dummy.position.set(b.x + (k - 0.5) * b.w * 0.5, b.y - b.h * 0.42, b.z + (k - 0.5) * b.d * 0.5)
            if (b.kind === 'panel' && low(b) > 1) dummy.position.y = b.y + b.h * 0.45
            dummy.rotation.set((Math.random() - 0.5) * 1.1, 0, (Math.random() - 0.5) * 1.1)
            dummy.scale.set(1, 0.35 + Math.random() * 0.3, 1)
            dummy.updateMatrix()
            rods.setMatrixAt(i, dummy.matrix)
            rods.count = Math.max(rods.count, i + 1)
            rods.instanceMatrix.needsUpdate = true
          }
        if (quiet) continue
        shed(b, from, list.length > 25 ? 3 : 6, b.kind === 'deck' ? 1.7 : 1)
        if (dust++ < 14 && b.kind !== 'window')
          w.fx.burst('dust', b.x, b.y, b.z, {
            n: 4,
            color: [0x8d9aa8, 0x6f7d8c],
            size: 1,
            life: 1.4,
            area: 0.7,
            alpha: 0.4,
          })
      }
      for (const b of bits) b.rest = false
      const gone = new Set(list.map((b) => b.i))
      for (let i = marks.length - 1; i >= 0; i--) if (gone.has(marks[i].b)) marks.splice(i, 1)
    },
    impact(end: { x: number; y: number; z: number }, d: T.Vector3, b: Block, sound: boolean) {
      const n = new T.Vector3(end.x - b.x, end.y - b.y, end.z - b.z),
        k = [Math.abs(n.x) / b.w, Math.abs(n.y) / b.h, Math.abs(n.z) / b.d],
        axis = k.indexOf(Math.max(...k)),
        glass = b.kind === 'window' || b.kind === 'skylight',
        wall = b.kind === 'panel' || b.kind === 'deck'
      n.set(axis === 0 ? Math.sign(n.x) : 0, axis === 1 ? Math.sign(n.y) : 0, axis === 2 ? Math.sign(n.z) : 0)
      const dir: [number, number, number] = [n.x - d.x * 0.3, n.y + 0.3, n.z - d.z * 0.3]
      if (wall) w.fx.burst('dust', end.x, end.y, end.z, { n: 3, color: 0x9aa7b3, size: 0.25, life: 0.6, dir })
      // Sparks this close to the lens would fill the screen.
      const near = Math.min(1, w.camera.position.distanceTo(end as T.Vector3) / 4)
      if (!wall || b.i % 2)
        w.fx.burst('sparks', end.x, end.y, end.z, {
          n: wall ? 4 : 9,
          size: 0.055 * near,
          speed: 8 * near,
          dir,
          spread: 0.55,
          color: glass ? 0xc8f6ff : 0xffd080,
        })
      if (wall) shed({ ...b, x: end.x, y: end.y, z: end.z, w: 0.1, h: 0.1, d: 0.1 }, null, 1, 0.3)
      if (sound) spatial(w, field, strikes[material(b)], end, 38, 0.44)
      if (glass) return
      dummy.position.set(end.x + n.x * 0.012, end.y + n.y * 0.012, end.z + n.z * 0.012)
      dummy.up.set(0, axis === 1 ? 0 : 1, axis === 1 ? 1 : 0)
      dummy.scale.setScalar(0.7 + Math.random() * 0.7)
      dummy.lookAt(end.x + n.x, end.y + n.y, end.z + n.z)
      dummy.updateMatrix()
      dummy.up.set(0, 1, 0)
      marks.push({ b: b.i, m: dummy.matrix.clone() })
      if (marks.length > 140) marks.shift()
    },
    tracer(a: T.Vector3, end: { x: number; y: number; z: number }, color: number, width = 1) {
      const d = new T.Vector3(end.x, end.y, end.z).sub(a),
        l = d.length()
      if (l < 1.5) return
      lines.push({
        a: a.clone(),
        d: d.divideScalar(l),
        l,
        at: 0,
        c: new T.Color(color).multiplyScalar(4),
        w: width,
      })
      if (lines.length > 60) lines.shift()
    },
    update(dt: number) {
      for (let i = bits.length - 1; i >= 0; i--) if ((bits[i].age += dt) > 15) bits.splice(i, 1)
      bits.forEach((q, i) => {
        if (!q.rest) {
          q.floor =
            Number.isNaN(q.floor) || q.v.y < 0
              ? field.probe({ ...q.p, y: q.p.y + 0.15 }, down, 60).end.y
              : q.floor
          q.floor = Math.max(0, q.floor)
          q.v.y -= 21 * dt
          q.p.addScaledVector(q.v, dt)
          q.r.x += q.w.x * dt
          q.r.z += q.w.z * dt
          if (q.p.y < q.floor + q.s.y * 0.4) {
            q.p.y = q.floor + q.s.y * 0.4
            q.v.set(q.v.x * 0.5, -q.v.y * 0.28, q.v.z * 0.5)
            q.w.multiplyScalar(0.45)
            if (q.v.lengthSq() < 0.5) {
              q.rest = true
              q.v.set(0, 0, 0)
            }
          }
        }
        dummy.position.copy(q.p)
        dummy.rotation.copy(q.r)
        dummy.scale.copy(q.s).multiplyScalar(Math.min(1, (15 - q.age) * 1.5))
        dummy.updateMatrix()
        heap.setMatrixAt(i, dummy.matrix)
        heap.setColorAt(i, q.c)
      })
      if (++born < 4) return
      heap.count = bits.length
      marks.forEach((q, i) => holes.setMatrixAt(i, q.m))
      holes.count = marks.length
      for (let i = lines.length - 1; i >= 0; i--)
        if ((lines[i].at += dt * 245) > lines[i].l + 9) lines.splice(i, 1)
      lines.forEach((q, i) => {
        const head = Math.min(q.at + 3, q.l),
          tail = Math.min(Math.max(0, q.at - 9), head - 0.01)
        dummy.position.copy(q.a).addScaledVector(q.d, (head + tail) / 2)
        dummy.scale.set(0.024 * q.w, 0.024 * q.w, head - tail)
        dummy.lookAt(q.a.x + q.d.x * 200, q.a.y + q.d.y * 200, q.a.z + q.d.z * 200)
        dummy.updateMatrix()
        streak.setMatrixAt(i, dummy.matrix)
        streak.setColorAt(i, q.c)
      })
      streak.count = lines.length
      for (const m of [heap, holes, streak]) {
        m.instanceMatrix.needsUpdate = true
        m.instanceColor!.needsUpdate = true
      }
    },
  }
}
const low = (b: Block) => b.y - b.level * 6
