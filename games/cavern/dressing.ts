// Props, ropes, bridges and water of the strata around the caver.
import * as T from 'three'
import type { World } from '../common/stage'
import { clamp } from '../common/net'
import { deck, type Cave, type Pool, type Prop, type PropKind, type Sheet, type V } from './cave'
import { Crowd, type Item } from './crowd'
import { mineralIds, sights } from './data'
import { Decals, sizes } from './decals'
import { lampOf, lift, type Lamp } from './mesher'
import { rock, variants } from './models'
import { sculpture } from './sculpted'
import { iceMaterial, rockMaterial, waterMaterial, type Terrain } from './rock'

const up = new T.Vector3(0, 1, 0),
  m4 = new T.Matrix4(),
  q4 = new T.Quaternion(),
  r4 = new T.Quaternion(),
  v3 = new T.Vector3(),
  s3 = new T.Vector3(),
  e3 = new T.Euler(),
  slot = new T.Color()
type Plank = {
  mesh: T.InstancedMesh
  id: number
  fall: number
  spots: { x: number; y: number; z: number; v: number; spin: number }[]
  yaw: number
}
type Layer = {
  n: number
  group: T.Group
  paintings: Prop[]
  lamps: (Lamp & { id: number; flicker: boolean })[]
  planks: Plank[]
  ropes: Map<number, T.Mesh>
  falls: { x: number; y: number; z: number; top: number }[]
  streams: { x: number; y: number; z: number }[]
  webs: T.Mesh[]
  sheets: { mesh: T.Mesh; of: Sheet; cracked: number }[]
}
const upright: PropKind[] = [
  'frame',
  'skeleton',
  'mite',
  'lantern',
  'crate',
  'cart',
  'tent',
  'fire',
  'page',
  'relic',
  'loot',
  'helmet',
]
// Loose rock takes the surface of the walls around it.
const rocky = ['tite', 'mite', 'boulder', 'icicle']
// What a prop looks like.
const model = (p: Prop) =>
  p.kind === 'ore'
    ? 'ore/' + p.mineral
    : p.kind === 'sight'
      ? 'find/' + p.sight
      : p.kind === 'bones'
        ? 'prop/scattered'
        : p.kind === 'lantern' && p.seed <= 0.3
          ? 'prop/out'
          : 'prop/' + p.kind
// Small animals are never quite still.
const alive = (p: Prop): Item['move'] => {
  const s = p.seed * 40,
    a = (x: number, y: number, z: number, turn: number, k = 1) =>
      m4.compose(v3.set(x, y, z), q4.setFromEuler(e3.set(0, turn, 0)), s3.setScalar(k))
  switch (p.sight) {
    case 'whip':
      // Stands still, then shifts its weight
      return (o, t) =>
        void o.multiply(
          a(
            0,
            Math.sin(t * 1.1 + s) * 0.004,
            0,
            Math.sin(t * 0.5 + s) * 0.05 + Math.sin(Math.max(0, Math.sin(t * 0.37 + s) - 0.9) * 90) * 0.06,
          ),
        )
    case 'harvest':
      // They bob together when something comes near
      return (o, t) =>
        void o.multiply(
          a(0, 0, 0, 0).scale(
            v3.set(
              1 + Math.sin(t * 9 + s) * 0.012,
              1 + Math.sin(t * 9 + s) * 0.22 * Math.max(0, Math.sin(t * 0.6 + s)),
              1 + Math.cos(t * 9 + s) * 0.012,
            ),
          ),
        )
    case 'beetle': {
      // Runs a few steps, stops, turns
      return (o, t) => {
        const u = t * 0.35 + s,
          run = Math.floor(u) + Math.min(1, (u % 1) * 2.2),
          b = run * 2.1
        o.multiply(a(Math.cos(b) * 0.12, 0, Math.sin(b) * 0.12, -b))
      }
    }
    case 'isopod':
      return (o, t) =>
        void o.multiply(
          a(Math.sin(t * 0.13 + s) * 0.03, 0, Math.cos(t * 0.11 + s) * 0.03, Math.sin(t * 0.2 + s) * 0.12),
        )
    case 'lantern':
      return (o, t) =>
        void o.multiply(
          a(Math.sin(t * 0.3 + s) * 0.008, 0, ((t * 0.02 + s) % 0.3) - 0.15, Math.sin(t * 0.7 + s) * 0.05),
        )
    case 'moths':
      return (o, t) =>
        void o.multiply(a(0, 0, 0, Math.sin(t * 55) * 0.012 * Math.max(0, Math.sin(t * 0.43 + s) * 8 - 7)))
    case 'snail':
      return (o, t) => void o.multiply(a(0, 0, ((t * 0.004 + s) % 0.24) - 0.12, Math.sin(t * 0.1 + s) * 0.2))
  }
}
// The braided sheath of a caving rope, muddy, with one tracer yarn.
const weave = () => {
  const c = document.createElement('canvas'),
    n = 128
  c.width = c.height = n
  const g = c.getContext('2d')!,
    d = g.createImageData(n, n)
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const a = (x + y) / 16,
        b = (x - y + n) / 16,
        over = (Math.floor(a) + Math.floor(b)) % 2,
        q = over ? a % 1 : b % 1,
        across = over ? b % 1 : a % 1,
        k =
          (0.35 + 0.65 * Math.sin(q * Math.PI)) *
          (0.8 + 0.2 * Math.sin(across * Math.PI)) *
          (0.86 + Math.random() * 0.28) *
          (0.8 + 0.2 * Math.sin(x * 0.049 + Math.sin(y * 0.098) * 1.5)),
        tracer = over && Math.floor(a) % 8 === 3,
        i = (y * n + x) * 4
      d.data[i] = (tracer ? 120 : 150) * k
      d.data[i + 1] = (tracer ? 44 : 138) * k
      d.data[i + 2] = (tracer ? 34 : 112) * k
      d.data[i + 3] = 255
    }
  g.putImageData(d, 0, 0)
  const t = new T.CanvasTexture(c)
  t.colorSpace = T.SRGBColorSpace
  t.wrapS = t.wrapT = T.RepeatWrapping
  t.anisotropy = 8
  return t
}
const cord = (pts: T.Vector3[], n: number, r: number, cut: number) => {
  const curve = new T.CatmullRomCurve3(pts),
    g = new T.TubeGeometry(curve, n, r, cut),
    uv = g.getAttribute('uv'),
    k = curve.getLength() / (r * 6.283)
  for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * k)
  return g
}
export class Dressing {
  layers = new Map<number, Layer>()
  private water = waterMaterial()
  private flow = waterMaterial('stream')
  private sheet = waterMaterial('fall')
  private lid = iceMaterial()
  private leaf = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, side: T.DoubleSide })
  private rocks = {
    calcite: rockMaterial({ flow: 1, hue: 0.5 }),
    stone: rockMaterial({ hue: 0.42 }),
    mine: rockMaterial({ mine: 1 }),
    ice: rockMaterial({ ice: 1 }),
  }
  private ice: T.MeshStandardMaterial
  private web: T.MeshStandardMaterial
  private rope: T.MeshStandardMaterial
  private crowd: Crowd
  private stones: Record<'calcite' | 'stone' | 'mine' | 'ice' | 'glass', Crowd>
  private decals: Decals
  private gone = new Set<number>()
  private moved = new Set<number>()
  constructor(
    private w: World,
    private cave: Cave,
    private material: T.Material,
  ) {
    this.crowd = new Crowd(material)
    w.scene.add(this.crowd.group)
    this.decals = new Decals(w.scene)
    this.ice = new T.MeshStandardMaterial({
      color: 0xbfe6f5,
      roughness: 0.08,
      transparent: true,
      opacity: 0.72,
      emissive: 0x0a2430,
      emissiveIntensity: 0.35,
    })
    const pile = (m: T.Material) => {
      const c = new Crowd(m, rock)
      w.scene.add(c.group)
      return c
    }
    this.stones = {
      calcite: pile(this.rocks.calcite),
      stone: pile(this.rocks.stone),
      mine: pile(this.rocks.mine),
      ice: pile(this.rocks.ice),
      glass: pile(this.ice),
    }
    const sheath = weave()
    this.rope = new T.MeshStandardMaterial({ map: sheath, bumpMap: sheath, bumpScale: 1.5, roughness: 0.95 })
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
    this.web = new T.MeshStandardMaterial({
      color: 0xdfe3e6,
      map: t,
      alphaMap: null,
      transparent: true,
      opacity: 0.5,
      side: T.DoubleSide,
      forceSinglePass: true,
      depthWrite: false,
      roughness: 0.6,
    })
  }
  // What nobody meets in the first seconds. It stays hidden until its shaders are ready.
  private get rare() {
    return [this.web, this.rope, this.flow, this.sheet, this.lid, this.ice]
  }
  reveal(on: boolean) {
    for (const m of this.rare) m.visible = on
  }
  // One of everything, so no shader has to compile in the middle of a climb.
  samples(late: boolean) {
    const g = new T.BoxGeometry(1, 1, 1),
      paint = sculpture('prop/anchor', 2),
      size = g.getAttribute('position').count,
      many = (shape: T.BufferGeometry, m: T.Material, tinted: boolean) => {
        const o = new T.InstancedMesh(shape, m, 1)
        o.setMatrixAt(0, m4.identity())
        if (tinted) o.setColorAt(0, new T.Color(1, 1, 1))
        return o
      }
    for (const k of ['deep', 'side'])
      g.setAttribute(k, new T.BufferAttribute(new Float32Array(size * 3).fill(0.5), 3))
    g.setAttribute('color', new T.BufferAttribute(new Float32Array(size * 3).fill(0.5), 3))
    if (late) return [many(rock('icicle', 2), this.ice, true), ...this.rare.map((m) => new T.Mesh(g, m))]
    return [
      many(g, this.rocks.stone, true),
      many(g, this.leaf, false),
      new T.Mesh(paint, this.material),
      many(paint, this.material, true),
      many(paint, this.material, false),
      new T.Mesh(g, this.decals.chalk),
      new T.Mesh(g, this.water),
    ]
  }
  update(y: number) {
    const s = this.cave.reach(y)
    for (const [n, l] of this.layers)
      if (Math.abs(n - s) > 2 || n < this.cave.low) {
        l.group.removeFromParent()
        l.group.traverse((o) => {
          if (o instanceof T.InstancedMesh) o.dispose()
          if (o.userData.own) (o as T.Mesh).geometry.dispose()
        })
        this.crowd.drop(n)
        for (const c of Object.values(this.stones)) c.drop(n)
        for (const p of l.paintings) this.decals.drop(p.id)
        this.layers.delete(n)
      }
    // One new layer per frame keeps the descent smooth.
    for (const n of [s, s + 1, s - 1, s + 2])
      if (n >= this.cave.low && !this.layers.has(n)) return void this.layers.set(n, this.make(n))
  }
  private place(p: Prop, out: T.Matrix4) {
    const size = p.kind === 'frame' ? p.size * 0.98 : p.size
    if (p.kind === 'rail') {
      m4.lookAt(v3.set(0, 0, 0), s3.set(-p.n[0], -p.n[1], -p.n[2]), up)
      q4.setFromRotationMatrix(m4)
      return out.compose(v3.set(p.x, p.y - 0.02, p.z), q4, s3.set(1, 1, 1))
    }
    const sight = p.sight && sights[p.sight],
      out2 =
        upright.includes(p.kind) || rocky.includes(p.kind)
          ? 0
          : sight && sight.on !== 'floor'
            ? this.proud(p) + (p.sight === 'iceman' ? 0.1 : 0)
            : sight && !sight.alive
              ? this.proud(p)
              : lift(this.cave, p.x, p.y, p.z, p.n)
    if (upright.includes(p.kind)) q4.setFromAxisAngle(up, p.turn)
    else if (sight?.on === 'wall') {
      // y leaves the rock, z points up
      const y = new T.Vector3(...p.n).normalize(),
        z = new T.Vector3(0, 1, 0).addScaledVector(y, -y.y).normalize()
      q4.setFromRotationMatrix(m4.makeBasis(new T.Vector3().crossVectors(y, z), y, z)).multiply(
        r4.setFromAxisAngle(up, sight.alive ? p.turn : (p.seed - 0.5) * 0.5),
      )
    } else q4.setFromUnitVectors(up, v3.set(...p.n)).multiply(r4.setFromAxisAngle(up, p.turn))
    const fat = p.kind === 'tite' || p.kind === 'icicle' ? 0.75 + p.seed * 0.9 : 1
    return out.compose(
      v3.set(p.x, p.y, p.z).addScaledVector(s3.set(...p.n), sight ? out2 - 0.005 : out2 - 0.05),
      q4,
      s3.set(size * fat, size, size * fat),
    )
  }
  // How far a slab has to stand out so that the uneven rock around does not swallow it.
  private proud(p: Prop) {
    const n = new T.Vector3(...p.n).normalize(),
      a = new T.Vector3(n.y, n.z, n.x).cross(n).normalize(),
      b = new T.Vector3().crossVectors(n, a),
      wide =
        {
          fishbed: 0.4,
          ribs: 1,
          tusk: 0.6,
          raptor: 0.4,
          iceman: 0.4,
          tracks: 0.5,
          moths: 0.2,
          whip: 0.16,
          harvest: 0.16,
          lantern: 0.14,
          snail: 0.06,
          amber: 0.1,
          tooth: 0.12,
          trilobite: 0.14,
        }[p.sight as 'amber'] ?? 0.26,
      list: number[] = []
    for (let i = 0; i < 9; i++) {
      const u = i ? Math.cos(i * 0.785) * wide * p.size : 0,
        v = i ? Math.sin(i * 0.785) * wide * p.size : 0,
        x = p.x + a.x * u + b.x * v,
        y = p.y + a.y * u + b.y * v,
        z = p.z + a.z * u + b.z * v
      list.push(lift(this.cave, x, y, z, p.n) - this.cave.field(x, y, z))
    }
    list.sort((c, d) => d - c)
    return clamp((list[1] + list[2] + list[3]) / 3, lift(this.cave, p.x, p.y, p.z, p.n), 0.22)
  }
  private make(n: number): Layer {
    const s = this.cave.strata[n],
      { props: list } = this.cave.dress(n),
      group = new T.Group()
    const l: Layer = {
      n,
      group,
      paintings: [],
      lamps: [],
      planks: [],
      ropes: new Map(),
      falls: [],
      streams: [],
      webs: [],
      sheets: [],
    }
    const home = s.biome === 'mine' ? 'mine' : s.biome === 'ice' ? 'ice' : 'calcite'
    for (const p of list) {
      const k = p.kind
      if (p.sight === 'hands' || p.sight === 'hunt') l.paintings.push(p)
      else if (k === 'web') {
        const m = new T.Mesh(new T.PlaneGeometry(1.7 * p.size, 1.7 * p.size), this.web)
        m.userData.own = true
        m.position.set(p.x + p.n[0] * 0.22, p.y + p.n[1] * 0.22, p.z + p.n[2] * 0.22)
        m.quaternion.setFromUnitVectors(
          new T.Vector3(0, 0, 1),
          v3.set(p.n[0] + Math.sin(p.turn) * 0.9, p.n[1] + Math.cos(p.turn) * 0.9, p.n[2] + 0.3).normalize(),
        )
        group.add(m)
      } else if (rocky.includes(k)) {
        const tint =
            k === 'icicle'
              ? new T.Color(0xbfe4f2).multiplyScalar(0.75 + p.seed * 0.5)
              : new T.Color().setScalar(0.5 + p.seed * 0.32),
          of = k === 'icicle' ? 'glass' : k === 'boulder' && home === 'calcite' ? 'stone' : home
        this.stones[of].add({
          id: p.id,
          layer: n,
          kind: variants[k] ? k + (Math.floor(p.seed * 97) % variants[k]) : k,
          at: this.place(p, new T.Matrix4()),
          tint,
        })
      } else if (!this.gone.has(p.id))
        this.crowd.add({
          id: p.id,
          layer: n,
          kind: model(p),
          at: this.place(p, new T.Matrix4()),
          tint: k === 'shard' ? new T.Color(p.seed > 0.5 ? 0x8a6bff : 0x59d8ff) : undefined,
          move: p.sight && alive(p),
        })
      const lamp = lampOf(p)
      if (lamp) l.lamps.push({ ...lamp, id: p.id, flicker: p.kind === 'lantern' || p.kind === 'fire' })
    }
    for (const r of s.rooms) {
      if (!r.pool) continue
      const m = new T.Mesh(this.basin(r.pool, s.biome === 'ice', r.kind === 'falls'), this.water)
      m.userData.own = true
      m.position.set(r.pool.x, r.pool.level, r.pool.z)
      m.renderOrder = 5
      m.receiveShadow = true
      group.add(m)
      if (r.kind === 'falls') this.fall(l, r.pool.x + r.pool.r * 0.35, r.pool.level, r.pool.z, r.y)
    }
    for (const e of s.sheets) this.cover(l, e)
    if (!n) this.ferns(group)
    for (const k of s.links) if (k.stream) this.stream(l, k.path, k.r)
    for (const e of s.bridges) this.bridge(l, e.id)
    for (const d of s.drops) {
      const at = new T.Vector3(...d.lip).lerp(v3.set(d.x, d.lip[1], d.z), 0.3)
      const f = this.cave.floorBelow(at.x, at.y + 0.5, at.z, 4)
      this.crowd.add({
        id: -d.id - 1,
        layer: n,
        kind: 'prop/anchor',
        at: new T.Matrix4().compose(
          v3.set(at.x, f ?? at.y, at.z),
          q4.setFromAxisAngle(up, Math.atan2(d.x - d.lip[0], d.z - d.lip[2])),
          s3.setScalar(1.25),
        ),
      })
      if (d.fixed === 'ladder')
        this.ladder(l, d.x, d.z, d.top + 0.9, d.bottom, Math.atan2(d.lip[0] - d.x, d.lip[2] - d.z))
    }
    this.w.scene.add(group)
    for (const id of this.moved) this.scatter(id)
    return l
  }
  private cover(l: Layer, e: Sheet) {
    const crust = e.kind === 'crust',
      rings = 9,
      cut = 40,
      pos = [0, 0, 0],
      deep = [1, crust ? 1 : 0.2, 0],
      idx: number[] = []
    for (let i = 1; i <= rings; i++)
      for (let j = 0; j < cut; j++) {
        const a = (j / cut) * Math.PI * 2,
          u = i / rings,
          // Snow reaches past the hole and lies down on the ground around it.
          r = e.r * u * (crust ? 1.28 + Math.sin(a * 3 + e.id) * 0.08 + Math.sin(a * 7) * 0.04 : 1.03)
        pos.push(
          Math.cos(a) * r,
          crust ? (u > 0.72 ? -(((u - 0.72) / 0.28) ** 1.5) * 0.3 : -0.03 * (1 - u)) : 0,
          Math.sin(a) * r,
        )
        deep.push(crust ? Math.min(1, (1 - u) * 4) : 1, crust ? 1 : 0.2 + Math.max(0, u - 0.6), 0)
        const c = 1 + (i - 1) * cut + j,
          d = 1 + (i - 1) * cut + ((j + 1) % cut)
        if (i === 1) idx.push(0, d, c)
        else idx.push(c - cut, d - cut, c, c, d - cut, d)
      }
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
    g.setAttribute('deep', new T.Float32BufferAttribute(deep, 3))
    g.setIndex(idx)
    g.computeVertexNormals()
    const mesh = new T.Mesh(g, this.lid)
    mesh.userData.own = true
    mesh.position.set(e.x, e.y, e.z)
    mesh.renderOrder = 6
    mesh.receiveShadow = true
    l.group.add(mesh)
    l.sheets.push({ mesh, of: e, cracked: 0 })
  }
  // Ice shows how much it has taken. Broken lake ice stays as floes, a snow crust is gone.
  stress(cracks: [id: number, k: number][], broken: Set<number>, t: number) {
    for (const l of this.layers.values())
      for (const s of l.sheets) {
        const gone = broken.has(s.of.id),
          k = gone ? 2 : (cracks.find((c) => c[0] === s.of.id)?.[1] ?? 0)
        if (gone) {
          s.mesh.visible = s.of.kind === 'lake'
          s.mesh.position.y = s.of.y - 0.03 + Math.sin(t * 0.9) * 0.02
          s.mesh.rotation.z = Math.sin(t * 0.7) * 0.006
        }
        if (k === s.cracked) continue
        s.cracked = k
        const a = s.mesh.geometry.getAttribute('deep') as T.BufferAttribute
        for (let i = 0; i < a.count; i++) a.setZ(i, k)
        a.needsUpdate = true
      }
  }
  // Green things live where the daylight still reaches.
  private ferns(group: T.Group) {
    const pos: number[] = [],
      nor: number[] = [],
      col: number[] = []
    for (let f = 0; f < 8; f++) {
      const a = (f / 8) * Math.PI * 2 + Math.sin(f * 5) * 0.3,
        long = 0.75 + ((f * 37) % 10) / 28,
        c = Math.cos(a),
        s = Math.sin(a),
        at = (u: number, side: number, lift = 0) => {
          const r = Math.sin(u * 1.9) * 0.62 * long,
            h = (u * 0.62 - u * u * 0.52) * long + lift
          return [c * r - s * side, h, s * r + c * side]
        }
      for (let i = 1; i < 15; i++) {
        const u = i / 15,
          w = 0.17 * long * Math.sin(Math.min(1, u * 1.5 + 0.18) * Math.PI * 0.93) ** 0.8
        for (const k of [1, -1]) {
          for (const p of [at(u, 0), at(u + 0.1, k * w, -0.035), at(u + 0.055, 0)]) {
            pos.push(...p)
            nor.push(c * 0.25, 0.94, s * 0.25)
            const g = 0.55 + u * 0.55
            col.push(0.03 * g, 0.046 * g, 0.012 * g)
          }
        }
      }
    }
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
    g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3))
    g.setAttribute('color', new T.Float32BufferAttribute(col, 3))
    const spots: T.Matrix4[] = [],
      n: [number, number, number] = [0, 0, 0]
    for (let i = 0; i < 150 && spots.length < 70; i++) {
      // Half of them hang in the shaft, half grow in the light below it.
      const a = i * 2.4,
        high = i % 2,
        y = high ? 5.5 - (i % 23) * 0.33 : -6,
        r = high ? 0 : 0.5 + ((i * 7) % 30) / 8
      const o = [2 + Math.cos(a) * r, y, 1 + Math.sin(a) * r],
        d = high ? [Math.cos(a), -0.25, Math.sin(a)] : [0, -1, 0],
        t = this.cave.ray(o[0], o[1], o[2], d[0], d[1], d[2], 7)
      if (t === Infinity) continue
      const at = o.map((v, k) => v + d[k] * (t + 0.03))
      this.cave.normal(at[0], at[1], at[2], n)
      if (high ? n[1] < -0.6 : n[1] < 0.6) continue
      q4.setFromUnitVectors(up, v3.set(n[0], n[1] + 0.7, n[2]).normalize()).multiply(
        r4.setFromAxisAngle(up, i * 1.7),
      )
      spots.push(
        new T.Matrix4().compose(v3.set(at[0], at[1], at[2]), q4, s3.setScalar(0.5 + ((i * 13) % 10) / 13)),
      )
    }
    const m = new T.InstancedMesh(g, this.leaf, spots.length)
    spots.forEach((o, i) => m.setMatrixAt(i, o))
    m.castShadow = m.receiveShadow = true
    m.computeBoundingSphere()
    m.userData.own = true
    group.add(m)
  }
  // The surface of a pool. Every point knows how deep it is, so the shore fades and the middle turns murky.
  private basin(p: Pool, clear: boolean, fall: boolean) {
    const rings = [0, 0.2, 0.38, 0.54, 0.68, 0.79, 0.88, 0.96, 1.04, 1.13, 1.22],
      cut = 36,
      pos: number[] = [],
      deep: number[] = [],
      idx: number[] = []
    rings.forEach((k, i) => {
      for (let j = 0; j < cut; j++) {
        const a = (j / cut) * Math.PI * 2,
          x = Math.cos(a) * p.r * k,
          z = Math.sin(a) * p.r * k,
          open = this.cave.field(p.x + x, p.level - 0.02, p.z + z)
        pos.push(x, 0, z)
        deep.push(
          open <= 0.03
            ? Math.max(-0.4, open)
            : Math.min(9, this.cave.ray(p.x + x, p.level - 0.02, p.z + z, 0, -1, 0, 9)),
          clear ? 1 : 0,
          fall ? clamp(1.25 - Math.hypot(x - p.r * 0.35, z) / 2.4, 0, 1) : 0,
        )
        if (!i) continue
        const c = i * cut + j,
          d = i * cut + ((j + 1) % cut)
        idx.push(c, c - cut, d, d, c - cut, d - cut)
      }
    })
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
    g.setAttribute(
      'normal',
      new T.Float32BufferAttribute(
        pos.map((_, i) => (i % 3 === 1 ? 1 : 0)),
        3,
      ),
    )
    g.setAttribute('uv', new T.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2))
    g.setAttribute('deep', new T.Float32BufferAttribute(deep, 3))
    g.setIndex(idx)
    return g
  }
  private ladder(l: Layer, x: number, z: number, top: number, bottom: number, yaw: number) {
    const long = top - bottom,
      count = Math.floor(long / 0.34),
      g = sculpture('prop/pole'),
      m = new T.InstancedMesh(g, this.material, count + 2)
    const sx = Math.cos(yaw) * 0.24,
      sz = -Math.sin(yaw) * 0.24,
      bx = x - Math.sin(yaw) * 0.32,
      bz = z - Math.cos(yaw) * 0.32
    for (let i = 0; i < 2; i++) {
      const k = i ? 1 : -1
      m.setMatrixAt(
        i,
        m4.compose(v3.set(bx + sx * k, bottom, bz + sz * k), q4.identity(), s3.set(0.07, long, 0.07)),
      )
    }
    q4.setFromUnitVectors(up, v3.set(sx, 0, sz).normalize())
    for (let i = 0; i < count; i++) {
      m.setMatrixAt(
        i + 2,
        m4.compose(v3.set(bx - sx, bottom + 0.3 + i * 0.34, bz - sz), q4, s3.set(0.05, 0.48, 0.05)),
      )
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
        if (f !== undefined)
          pts.push({ p: new T.Vector3(x, f + 0.13, z), w: (r[i - 1] + (r[i] - r[i - 1]) * u) * 0.95 })
      }
    }
    if (pts.length < 3) return
    // Water does not follow every bump of the bed.
    const raw = pts.map((o) => o.p.y)
    pts.forEach((o, i) => {
      let s = 0,
        n = 0
      for (let k = -3; k <= 3; k++)
        if (raw[i + k] !== undefined) {
          s += raw[i + k] * (4 - Math.abs(k))
          n += 4 - Math.abs(k)
        }
      o.p.y = Math.max(s / n, raw[i] - 0.1)
    })
    const pos: number[] = [],
      uv: number[] = [],
      nor: number[] = [],
      deep: number[] = [],
      side: number[] = [],
      idx: number[] = [],
      cut = 8,
      clear = this.cave.strata[l.n].biome === 'ice' ? 1 : 0
    let run = 0
    pts.forEach((o, i) => {
      const d = pts[Math.min(pts.length - 1, i + 1)].p.clone().sub(pts[Math.max(0, i - 1)].p),
        fall = d.y / (Math.hypot(d.x, d.z) || 1)
      d.setY(0).normalize()
      if (i) run += o.p.distanceTo(pts[i - 1].p)
      for (let k = 0; k <= cut; k++) {
        const u = k / cut - 0.5,
          x = o.p.x - d.z * u * 2 * o.w,
          z = o.p.z + d.x * u * 2 * o.w
        pos.push(x, o.p.y, z)
        const e = Math.hypot(1, fall)
        nor.push((-d.x * fall) / e, 1 / e, (-d.z * fall) / e)
        side.push(-d.z, 0, d.x)
        uv.push(u * 2 * o.w, run)
        const bed = this.cave.floorBelow(x, o.p.y + 0.7, z, 2)
        // The ends sink into the chambers instead of stopping at an edge
        deep.push(
          (bed === undefined ? 0.2 : o.p.y - bed) * Math.min(1, (i + 0.3) / 3, (pts.length - 0.7 - i) / 3),
          clear,
          clamp(-fall * 1.6, 0, 1),
        )
        if (i && k) {
          const a = i * (cut + 1) + k
          idx.push(a - cut - 2, a - cut - 1, a - 1, a - cut - 1, a, a - 1)
        }
      }
      if (i % 9 === 4) l.streams.push({ x: o.p.x, y: o.p.y, z: o.p.z })
    })
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
    g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3))
    g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
    g.setAttribute('deep', new T.Float32BufferAttribute(deep, 3))
    g.setAttribute('side', new T.Float32BufferAttribute(side, 3))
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
    for (const [w, d, turn] of [
      [2.4, 0, 0.2],
      [1.7, 0.2, 0.5],
      [1.3, -0.25, -0.5],
    ]) {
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
      g.setAttribute('deep', new T.BufferAttribute(new Float32Array(p.count * 3).fill(0.5), 3))
      const m = new T.Mesh(g, this.sheet)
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
    const at = (t: number, side: number, lift: number) =>
      new T.Vector3(
        e.a[0] + (e.b[0] - e.a[0]) * t + Math.cos(yaw) * side,
        deck(e, t) + lift,
        e.a[2] + (e.b[2] - e.a[2]) * t - Math.sin(yaw) * side,
      )
    for (let i = 0; i < e.planks; i++) {
      const t = (i + 0.5) / e.planks
      if (e.gap && t > e.gap[0] && t < e.gap[1]) continue
      if (e.rot > 0.45 && (i * 7919) % 11 === 3) continue
      const p = at(t, 0, -0.05)
      spots.push({ x: p.x, y: p.y, z: p.z, v: 0, spin: ((i * 37) % 10) / 10 - 0.5 })
    }
    const mesh = new T.InstancedMesh(sculpture('prop/plank', 1), this.material, spots.length)
    mesh.castShadow = mesh.receiveShadow = true
    mesh.frustumCulled = false
    const o: Plank = { mesh, id, fall: 0, spots, yaw }
    const c = new T.Color()
    spots.forEach((_, i) => mesh.setColorAt(i, c.setScalar(0.3 + ((i * 31) % 10) / 22)))
    this.lay(o)
    l.group.add(mesh)
    l.planks.push(o)
    for (const side of [-0.62, 0.62])
      for (const lift of [0, 0.95]) {
        const pieces = e.gap
          ? [
              [0, e.gap[0]],
              [e.gap[1], 1],
            ]
          : [[0, 1]]
        for (const [a, b] of pieces) {
          const pts = Array.from({ length: 12 }, (_, i) => {
            const t = a + ((b - a) * i) / 11
            return at(t, side, lift - (e.gap && ((a === 0 && i > 9) || (a > 0 && i < 2)) ? 0.5 : 0))
          })
          const g = cord(pts, 24, 0.022, 6),
            m = new T.Mesh(g, this.rope)
          m.userData.own = true
          m.userData.bridge = id
          l.group.add(m)
        }
      }
  }
  private lay(o: Plank) {
    o.spots.forEach((p, i) => {
      q4.setFromEuler(
        new T.Euler(p.spin * o.fall * 5, o.yaw + p.spin * 0.12, p.spin * 0.08 + p.spin * o.fall * 3),
      )
      o.mesh.setMatrixAt(i, m4.compose(v3.set(p.x, p.y, p.z), q4, s3.set(1, 1, 1)))
    })
    o.mesh.instanceMatrix.needsUpdate = true
  }
  // Bones that somebody pushed aside
  private scatter(id: number) {
    const p = !this.gone.has(id) && this.cave.prop(id)
    if (!p || !this.crowd.has(id)) return
    this.crowd.add({
      id,
      layer: p.s,
      kind: 'prop/scattered',
      at: new T.Matrix4().compose(v3.set(p.x, p.y, p.z), q4.setFromAxisAngle(up, p.turn), s3.setScalar(1)),
    })
  }
  // Apply what the server reported. Returns ids that went dark, so the rock around them can be lit again.
  sync(gone: number[], moved: number[]) {
    const dark: number[] = []
    for (const id of gone)
      if (!this.gone.has(id)) {
        this.gone.add(id)
        this.crowd.remove(id)
        const l = this.layers.get(Math.floor(id / 1000))
        if (l) {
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
        this.scatter(id)
      }
    return dark
  }
  animate(
    dt: number,
    t: number,
    ropes: [number, number, number][],
    broken: Set<number>,
    loads: Map<number, number>,
  ) {
    for (const l of this.layers.values()) {
      for (const o of l.planks) {
        if (broken.has(o.id)) {
          if (!o.fall) for (const c of l.group.children) if (c.userData.bridge === o.id) c.visible = false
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
          const pts = [
            new T.Vector3(d.lip[0], f + 0.1, d.lip[2]).lerp(v3.set(d.x, f + 0.1, d.z), 0.3),
            new T.Vector3(d.x, f + 0.12, d.z).lerp(v3.set(d.lip[0], f + 0.12, d.lip[2]), 0.35),
          ]
          for (let i = 0; i <= n; i++)
            pts.push(
              new T.Vector3(
                d.x + Math.sin(i * 1.3) * 0.02,
                d.top - 0.3 - ((d.top - d.bottom - 0.3) * i) / n,
                d.z,
              ),
            )
          m = new T.Mesh(cord(pts, n * 2 + 8, 0.0135, 10), this.rope)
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
  // Everything that was sculpted, and paint on the rock once the rock is there.
  draw(camera: T.PerspectiveCamera, t: number, terrain: Terrain) {
    this.crowd.update(camera, t)
    for (const c of Object.values(this.stones)) c.update(camera, t)
    for (const l of this.layers.values())
      for (const p of l.paintings) {
        if (
          this.decals.has(p.id) ||
          Math.hypot(p.x - camera.position.x, p.y - camera.position.y, p.z - camera.position.z) > 22
        )
          continue
        const walls = terrain.around(p.x, p.y, p.z, 1.6)
        if (!walls) continue
        const k = p.sight as keyof typeof sizes
        this.decals.put(
          p.id,
          walls,
          v3.set(p.x, p.y, p.z).clone(),
          new T.Vector3(...p.n),
          up,
          sizes[k][0],
          sizes[k][1],
          1.5,
          k,
        )
        return
      }
  }
  // Chalk arrows point where their painter was looking.
  chalk(
    list: { id: number; at: V; n: V; yaw: number; color: number }[],
    camera: T.Vector3,
    terrain: Terrain,
  ) {
    for (const m of list) {
      const key = -1e6 - m.id,
        far = Math.hypot(m.at[0] - camera.x, m.at[1] - camera.y, m.at[2] - camera.z)
      if (far > 30) {
        if (this.decals.has(key)) this.decals.drop(key)
        continue
      }
      if (far > 24 || this.decals.has(key)) continue
      const walls = terrain.around(...m.at, 0.5)
      if (!walls) continue
      this.decals.put(
        key,
        walls,
        new T.Vector3(...m.at),
        new T.Vector3(...m.n),
        new T.Vector3(-Math.sin(m.yaw), 0.0001, -Math.cos(m.yaw)),
        0.5,
        0.5,
        0.7,
        'chalk',
        m.color,
      )
      return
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
