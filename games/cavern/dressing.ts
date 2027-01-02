// Props, ropes, bridges and water of the strata around the caver.
import * as T from 'three'
import type { World } from '../common/stage'
import { clamp } from '../common/net'
import { deck, type Cave, type Prop, type PropKind } from './cave'
import { mineralIds, type Mineral } from './data'
import { lampOf, type Lamp } from './mesher'
import { oreShape, props } from './models'
import { waterMaterial } from './rock'

const up = new T.Vector3(0, 1, 0),
  m4 = new T.Matrix4(),
  q4 = new T.Quaternion(),
  r4 = new T.Quaternion(),
  v3 = new T.Vector3(),
  s3 = new T.Vector3()
type Plank = { mesh: T.InstancedMesh; id: number; fall: number; spots: { x: number; y: number; z: number; v: number; spin: number }[]; yaw: number }
type Layer = {
  n: number
  group: T.Group
  meshes: Map<number, { mesh: T.InstancedMesh; i: number }>
  lamps: (Lamp & { id: number; flicker: boolean })[]
  planks: Plank[]
  ropes: Map<number, T.Mesh>
  falls: { x: number; y: number; z: number; top: number }[]
  streams: { x: number; y: number; z: number }[]
  webs: T.Mesh[]
}
const upright: PropKind[] = ['frame', 'skeleton', 'mite', 'lantern', 'crate', 'cart', 'tent', 'fire', 'page', 'relic', 'loot', 'helmet']
const tones: Record<string, [number, number, number]> = {
  tite: [0x8a7860, 0x3f3833, 0xa9cfe0], mite: [0x857159, 0x3a3430, 0xa9cfe0], boulder: [0x71634f, 0x35302c, 0x93b9ca], icicle: [0xbfe4f2, 0xbfe4f2, 0xbfe4f2],
}
export class Dressing {
  layers = new Map<number, Layer>()
  private shapes = new Map<string, T.BufferGeometry>()
  private water = waterMaterial()
  private flow = waterMaterial(true)
  private ice: T.MeshStandardMaterial
  private web: T.MeshStandardMaterial
  private rope: T.MeshStandardMaterial
  private gone = new Set<number>()
  private moved = new Set<number>()
  constructor(
    private w: World,
    private cave: Cave,
    private material: T.Material,
  ) {
    this.ice = new T.MeshStandardMaterial({ color: 0xbfe6f5, roughness: 0.08, transparent: true, opacity: 0.72, emissive: 0x0a2430, emissiveIntensity: 0.35 })
    this.rope = new T.MeshStandardMaterial({ color: 0x9c8a68, roughness: 0.95 })
    const c = document.createElement('canvas')
    c.width = c.height = 256
    const g = c.getContext('2d')!
    g.strokeStyle = '#fff'
    g.translate(128, 128)
    for (let i = 0; i < 11; i++) {
      const a = (i / 11) * 6.28 + Math.sin(i * 3) * 0.12
      g.lineWidth = 1.3
      g.beginPath()
      g.moveTo(0, 0)
      g.lineTo(Math.cos(a) * 127, Math.sin(a) * 127)
      g.stroke()
    }
    for (let k = 1; k < 13; k++) {
      g.lineWidth = 0.9
      g.beginPath()
      for (let i = 0; i <= 11; i++) {
        const a = (i / 11) * 6.28 + Math.sin(i * 3) * 0.12,
          r = k * 9.6 * (0.94 + Math.sin(i * 5 + k) * 0.05)
        if (i) {
          const b = ((i - 0.5) / 11) * 6.28
          g.quadraticCurveTo(Math.cos(b) * r * 0.86, Math.sin(b) * r * 0.86, Math.cos(a) * r, Math.sin(a) * r)
        } else g.moveTo(Math.cos(a) * r, Math.sin(a) * r)
      }
      g.stroke()
    }
    const t = new T.CanvasTexture(c)
    this.web = new T.MeshStandardMaterial({ color: 0xdfe3e6, map: t, alphaMap: null, transparent: true, opacity: 0.5, side: T.DoubleSide, depthWrite: false, roughness: 0.6 })
  }
  private shape(k: string) {
    let g = this.shapes.get(k)
    if (!g) this.shapes.set(k, (g = k.startsWith('ore/') ? oreShape(k.slice(4) as Mineral) : props[k]()))
    return g
  }
  // One of everything, so no shader has to compile in the middle of a climb.
  samples() {
    const g = new T.BoxGeometry(1, 1, 1),
      paint = this.shape('limb'),
      many = (shape: T.BufferGeometry, m: T.Material, tinted: boolean) => {
        const o = new T.InstancedMesh(shape, m, 1)
        o.setMatrixAt(0, m4.identity())
        if (tinted) o.setColorAt(0, new T.Color(1, 1, 1))
        return o
      }
    return [
      new T.Mesh(paint, this.material), many(paint, this.material, true), many(paint, this.material, false), many(this.shape('icicle'), this.ice, true),
      ...[this.web, this.rope, this.water, this.flow].map((m) => new T.Mesh(g, m)),
    ]
  }
  update(y: number) {
    const s = this.cave.reach(y)
    for (const [n, l] of this.layers)
      if (Math.abs(n - s) > 2) {
        l.group.removeFromParent()
        l.group.traverse((o) => {
          if (o instanceof T.InstancedMesh) o.dispose()
          if (o.userData.own) (o as T.Mesh).geometry.dispose()
        })
        this.layers.delete(n)
      }
    // One new layer per frame keeps the descent smooth.
    for (const n of [s, s + 1, s - 1, s + 2]) if (n >= 0 && !this.layers.has(n)) return void this.layers.set(n, this.make(n))
  }
  private place(p: Prop, out: T.Matrix4) {
    const size = p.kind === 'frame' ? p.size * 0.98 : p.size
    if (p.kind === 'rail') {
      m4.lookAt(v3.set(0, 0, 0), s3.set(-p.n[0], -p.n[1], -p.n[2]), up)
      q4.setFromRotationMatrix(m4)
      return out.compose(v3.set(p.x, p.y - 0.02, p.z), q4, s3.set(1, 1, 1))
    }
    if (upright.includes(p.kind)) q4.setFromAxisAngle(up, p.turn)
    else q4.setFromUnitVectors(up, v3.set(...p.n)).multiply(r4.setFromAxisAngle(up, p.turn))
    const fat = p.kind === 'tite' || p.kind === 'icicle' ? 0.75 + p.seed * 0.9 : 1
    return out.compose(v3.set(p.x - p.n[0] * 0.05, p.y - p.n[1] * 0.05, p.z - p.n[2] * 0.05), q4, s3.set(size * fat, size, size * fat))
  }
  private make(n: number): Layer {
    const s = this.cave.strata[n],
      { props: list } = this.cave.dress(n),
      group = new T.Group()
    const l: Layer = { n, group, meshes: new Map(), lamps: [], planks: [], ropes: new Map(), falls: [], streams: [], webs: [] }
    const sets = new Map<string, Prop[]>()
    for (const p of list) {
      const k = p.kind === 'ore' ? 'ore/' + p.mineral : p.kind
      if (!sets.has(k)) sets.set(k, [])
      sets.get(k)!.push(p)
      const lamp = lampOf(p)
      if (lamp) l.lamps.push({ ...lamp, id: p.id, flicker: p.kind === 'lantern' || p.kind === 'fire' })
    }
    const b = s.biome === 'rock' ? 0 : s.biome === 'mine' ? 1 : 2,
      c = new T.Color()
    for (const [k, items] of sets) {
      if (k === 'web') {
        for (const p of items) {
          const g = new T.PlaneGeometry(1.7 * p.size, 1.7 * p.size),
            m = new T.Mesh(g, this.web)
          m.userData.own = true
          m.position.set(p.x + p.n[0] * 0.22, p.y + p.n[1] * 0.22, p.z + p.n[2] * 0.22)
          m.quaternion.setFromUnitVectors(new T.Vector3(0, 0, 1), v3.set(p.n[0] + Math.sin(p.turn) * 0.9, p.n[1] + Math.cos(p.turn) * 0.9, p.n[2] + 0.3).normalize())
          group.add(m)
        }
        continue
      }
      const mesh = new T.InstancedMesh(this.shape(k), k === 'icicle' ? this.ice : this.material, items.length)
      mesh.castShadow = k !== 'glowworm' && k !== 'mushroom' && k !== 'icicle'
      mesh.receiveShadow = true
      items.forEach((p, i) => {
        this.place(p, m4)
        mesh.setMatrixAt(i, m4)
        const tone = tones[k]
        if (k === 'shard') c.setHex(p.seed > 0.5 ? 0x8a6bff : 0x59d8ff)
        else if (tone) c.setHex(tone[b]).multiplyScalar(0.75 + p.seed * 0.5)
        else c.setHex(0xffffff)
        mesh.setColorAt(i, c)
        l.meshes.set(p.id, { mesh, i })
      })
      mesh.computeBoundingSphere()
      group.add(mesh)
    }
    for (const r of s.rooms) {
      if (!r.pool) continue
      const g = new T.CircleGeometry(r.pool.r * 1.22, 40)
      g.rotateX(-Math.PI / 2)
      const m = new T.Mesh(g, this.water)
      m.userData.own = true
      m.position.set(r.pool.x, r.pool.level, r.pool.z)
      m.renderOrder = 5
      m.receiveShadow = true
      group.add(m)
      if (r.kind === 'falls') this.fall(l, r.pool.x + r.pool.r * 0.35, r.pool.level, r.pool.z, r.y)
    }
    for (const k of s.links) if (k.stream) this.stream(l, k.path, k.r)
    for (const e of s.bridges) this.bridge(l, e.id)
    for (const d of s.drops) {
      const a = new T.Mesh(this.shape('anchor'), this.material)
      const at = new T.Vector3(...d.lip).lerp(v3.set(d.x, d.lip[1], d.z), 0.3)
      const f = this.cave.floorBelow(at.x, at.y + 0.5, at.z, 4)
      a.position.set(at.x, f ?? at.y, at.z)
      a.scale.setScalar(1.25)
      group.add(a)
      a.userData.anchor = true
      if (d.fixed === 'ladder') this.ladder(l, d.x, d.z, d.top + 0.9, d.bottom, Math.atan2(d.lip[0] - d.x, d.lip[2] - d.z))
    }
    this.w.scene.add(group)
    for (const id of this.gone) this.hide(l, id)
    for (const id of this.moved) this.scatter(l, id)
    return l
  }
  private ladder(l: Layer, x: number, z: number, top: number, bottom: number, yaw: number) {
    const long = top - bottom,
      count = Math.floor(long / 0.34),
      g = this.shape('limb'),
      m = new T.InstancedMesh(g, this.material, count + 2)
    const sx = Math.cos(yaw) * 0.24,
      sz = -Math.sin(yaw) * 0.24,
      bx = x - Math.sin(yaw) * 0.32,
      bz = z - Math.cos(yaw) * 0.32
    const c = new T.Color(0xb98a5a).multiplyScalar(4.5)
    for (let i = 0; i < 2; i++) {
      const k = i ? 1 : -1
      m.setMatrixAt(i, m4.compose(v3.set(bx + sx * k, bottom, bz + sz * k), q4.identity(), s3.set(0.07, long, 0.07)))
      m.setColorAt(i, c)
    }
    q4.setFromUnitVectors(up, v3.set(sx, 0, sz).normalize())
    for (let i = 0; i < count; i++) {
      m.setMatrixAt(i + 2, m4.compose(v3.set(bx - sx, bottom + 0.3 + i * 0.34, bz - sz), q4, s3.set(0.05, 0.48, 0.05)))
      m.setColorAt(i + 2, c)
    }
    m.computeBoundingSphere()
    m.castShadow = true
    l.group.add(m)
  }
  private stream(l: Layer, path: [number, number, number][], r: number[]) {
    const pts: { p: T.Vector3; w: number }[] = []
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1],
        b = path[i],
        d = Math.hypot(b[0] - a[0], b[2] - a[2]),
        n = Math.ceil(d / 0.7)
      for (let k = 0; k < n; k++) {
        const u = k / n,
          x = a[0] + (b[0] - a[0]) * u,
          y = a[1] + (b[1] - a[1]) * u,
          z = a[2] + (b[2] - a[2]) * u,
          f = this.cave.floorBelow(x, y, z, 8)
        if (f !== undefined) pts.push({ p: new T.Vector3(x, f + 0.1, z), w: (r[i - 1] + (r[i] - r[i - 1]) * u) * 0.85 })
      }
    }
    if (pts.length < 3) return
    const pos: number[] = [],
      uv: number[] = [],
      nor: number[] = [],
      idx: number[] = []
    let run = 0
    pts.forEach((o, i) => {
      const d = pts[Math.min(pts.length - 1, i + 1)].p.clone().sub(pts[Math.max(0, i - 1)].p).setY(0).normalize()
      if (i) run += o.p.distanceTo(pts[i - 1].p)
      for (let k = 0; k <= 4; k++) {
        const u = k / 4 - 0.5,
          x = o.p.x - d.z * u * 2 * o.w,
          z = o.p.z + d.x * u * 2 * o.w
        pos.push(x, o.p.y + Math.abs(u) * 0.05, z)
        nor.push(0, 1, 0)
        uv.push(k / 4, run)
        if (i && k) {
          const a = i * 5 + k
          idx.push(a - 6, a - 5, a - 1, a - 5, a, a - 1)
        }
      }
      if (i % 9 === 4) l.streams.push({ x: o.p.x, y: o.p.y, z: o.p.z })
    })
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
    g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3))
    g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
    g.setIndex(idx)
    const m = new T.Mesh(g, this.flow)
    m.userData.own = true
    m.renderOrder = 5
    l.group.add(m)
  }
  private fall(l: Layer, x: number, y: number, z: number, mid: number) {
    const t = this.cave.ray(x, mid, z, 0, 1, 0, 30)
    if (t === Infinity) return
    const top = mid + t + 0.3
    for (const [w, d, turn] of [[2.2, 0, 0.2], [1.5, 0.22, 0.5]]) {
      const g = new T.PlaneGeometry(w, top - y, 6, 12),
        p = g.getAttribute('position'),
        uv = g.getAttribute('uv')
      for (let i = 0; i < p.count; i++) {
        const u = p.getX(i) / w,
          k = (p.getY(i) + (top - y) / 2) / (top - y)
        p.setZ(i, Math.cos(u * 3) * 0.35 + (1 - k) * 0.5 + d)
        p.setX(i, p.getX(i) * (1.25 - k * 0.45))
        uv.setY(i, (1 - k) * (top - y))
      }
      g.computeVertexNormals()
      const m = new T.Mesh(g, this.flow)
      m.userData.own = true
      m.position.set(x, (top + y) / 2, z)
      m.rotation.y = turn
      m.renderOrder = 6
      l.group.add(m)
    }
    l.falls.push({ x, y, z, top })
  }
  private bridge(l: Layer, id: number) {
    const e = this.cave.bridges.get(id)!,
      yaw = Math.atan2(e.b[0] - e.a[0], e.b[2] - e.a[2]),
      spots: Plank['spots'] = []
    const at = (t: number, side: number, lift: number) => new T.Vector3(e.a[0] + (e.b[0] - e.a[0]) * t + Math.cos(yaw) * side, deck(e, t) + lift, e.a[2] + (e.b[2] - e.a[2]) * t - Math.sin(yaw) * side)
    for (let i = 0; i < e.planks; i++) {
      const t = (i + 0.5) / e.planks
      if (e.gap && t > e.gap[0] && t < e.gap[1]) continue
      if (e.rot > 0.45 && (i * 7919) % 11 === 3) continue
      const p = at(t, 0, -0.05)
      spots.push({ x: p.x, y: p.y, z: p.z, v: 0, spin: ((i * 37) % 10) / 10 - 0.5 })
    }
    const mesh = new T.InstancedMesh(this.plank(), this.material, spots.length)
    mesh.castShadow = mesh.receiveShadow = true
    mesh.frustumCulled = false
    const o: Plank = { mesh, id, fall: 0, spots, yaw }
    const c = new T.Color()
    spots.forEach((_, i) => mesh.setColorAt(i, c.setHex(0x6a4b30).multiplyScalar(0.55 + ((i * 31) % 10) / 14)))
    this.lay(o)
    l.group.add(mesh)
    l.planks.push(o)
    for (const side of [-0.62, 0.62])
      for (const lift of [0, 0.95]) {
        const pieces = e.gap ? [[0, e.gap[0]], [e.gap[1], 1]] : [[0, 1]]
        for (const [a, b] of pieces) {
          const pts = Array.from({ length: 12 }, (_, i) => {
            const t = a + ((b - a) * i) / 11
            return at(t, side, lift - (e.gap && ((a === 0 && i > 9) || (a > 0 && i < 2)) ? 0.5 : 0))
          })
          const g = new T.TubeGeometry(new T.CatmullRomCurve3(pts), 24, 0.022, 5),
            m = new T.Mesh(g, this.rope)
          m.userData.own = true
          m.userData.bridge = id
          l.group.add(m)
        }
      }
  }
  private board?: T.BufferGeometry
  private plank() {
    if (!this.board) {
      const g = new T.BoxGeometry(1.34, 0.055, 0.34),
        n = g.getAttribute('position').count
      g.setAttribute('color', new T.BufferAttribute(new Float32Array(n * 3).fill(1), 3))
      const f = new Float32Array(n * 2)
      for (let i = 0; i < n; i++) f[i * 2 + 1] = 0.85
      g.setAttribute('finish', new T.BufferAttribute(f, 2))
      this.board = g
    }
    return this.board
  }
  private lay(o: Plank) {
    o.spots.forEach((p, i) => {
      q4.setFromEuler(new T.Euler(p.spin * o.fall * 5, o.yaw + p.spin * 0.12, p.spin * 0.08 + p.spin * o.fall * 3))
      o.mesh.setMatrixAt(i, m4.compose(v3.set(p.x, p.y, p.z), q4, s3.set(1, 1, 1)))
    })
    o.mesh.instanceMatrix.needsUpdate = true
  }
  private hide(l: Layer, id: number) {
    const m = l.meshes.get(id)
    if (!m) return
    m.mesh.setMatrixAt(m.i, m4.makeScale(0, 0, 0))
    m.mesh.instanceMatrix.needsUpdate = true
  }
  private scatter(l: Layer, id: number) {
    const m = l.meshes.get(id)
    if (!m || this.gone.has(id)) return
    this.hide(l, id)
    const p = this.cave.prop(id)
    if (!p) return
    const o = new T.Mesh(this.shape('scattered'), this.material)
    o.position.set(p.x, p.y, p.z)
    o.rotation.y = p.turn
    o.userData.bones = id
    l.group.add(o)
  }
  // Apply what the server reported. Returns ids that went dark, so the rock around them can be lit again.
  sync(gone: number[], moved: number[]) {
    const dark: number[] = []
    for (const id of gone)
      if (!this.gone.has(id)) {
        this.gone.add(id)
        const l = this.layers.get(Math.floor(id / 1000))
        if (l) {
          this.hide(l, id)
          for (const o of l.group.children) if (o.userData.bones === id) o.visible = false
          const k = l.lamps.findIndex((o) => o.id === id)
          if (k >= 0) {
            l.lamps.splice(k, 1)
            dark.push(id)
          }
        }
      }
    for (const id of moved)
      if (!this.moved.has(id)) {
        this.moved.add(id)
        const l = this.layers.get(Math.floor(id / 1000))
        if (l) this.scatter(l, id)
      }
    return dark
  }
  animate(dt: number, t: number, ropes: [number, number, number][], broken: Set<number>, loads: Map<number, number>) {
    for (const l of this.layers.values()) {
      for (const o of l.planks) {
        if (broken.has(o.id)) {
          if (!o.fall)
            for (const c of l.group.children) if (c.userData.bridge === o.id) c.visible = false
          if (o.fall < 5) {
            o.fall += dt
            for (const p of o.spots) {
              if (o.fall < Math.abs(p.spin) * 0.7) continue
              p.v += dt * 11
              p.y -= p.v * dt
            }
            this.lay(o)
          } else o.mesh.visible = false
        }
      }
      for (const a of l.group.children) if (a.userData.anchor) a.visible = true
      const now = new Set(ropes.map((r) => r[0]))
      for (const [id, m] of l.ropes)
        if (!now.has(id)) {
          m.geometry.dispose()
          m.removeFromParent()
          l.ropes.delete(id)
        }
      for (const d of this.cave.strata[l.n].drops) {
        if (!now.has(d.id)) continue
        let m = l.ropes.get(d.id)
        if (!m) {
          const n = Math.ceil((d.top - d.bottom) / 0.8),
            f = this.cave.floorBelow(d.lip[0], d.lip[1] + 0.6, d.lip[2], 4) ?? d.lip[1]
          const pts = [new T.Vector3(d.lip[0], f + 0.1, d.lip[2]).lerp(v3.set(d.x, f + 0.1, d.z), 0.3), new T.Vector3(d.x, f + 0.12, d.z).lerp(v3.set(d.lip[0], f + 0.12, d.lip[2]), 0.35)]
          for (let i = 0; i <= n; i++) pts.push(new T.Vector3(d.x + Math.sin(i * 1.3) * 0.02, d.top - 0.3 - ((d.top - d.bottom - 0.3) * i) / n, d.z))
          m = new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts), n * 2 + 8, 0.02, 6), this.rope)
          m.castShadow = true
          l.group.add(m)
          l.ropes.set(d.id, m)
        }
        // A loaded rope trembles
        const k = loads.get(d.id) ?? 0
        m.position.set(Math.sin(t * 7) * 0.02 * k, 0, Math.cos(t * 6) * 0.02 * k)
      }
    }
  }
  lamps() {
    return [...this.layers.values()].flatMap((l) => l.lamps)
  }
  waters(x: number, y: number, z: number) {
    let fall = Infinity,
      stream = Infinity
    for (const l of this.layers.values()) {
      for (const f of l.falls) fall = Math.min(fall, Math.hypot(f.x - x, clamp(y, f.y, f.top) - y, f.z - z))
      for (const f of l.streams) stream = Math.min(stream, Math.hypot(f.x - x, f.y - y, f.z - z))
    }
    return { fall, stream }
  }
  mist(f: (x: number, y: number, z: number) => void) {
    for (const l of this.layers.values()) for (const o of l.falls) f(o.x, o.y, o.z + 0.6)
  }
}
export const oreKinds = mineralIds
