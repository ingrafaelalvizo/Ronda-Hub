// The inside of a ship or station as meshes. Lives in ship space, so a moving ship can carry it.
import * as T from 'three'
import { Clay } from '../galaxykeepers/clay'
import { rng } from '../common/net'
import { stations, type DeckId, type Fit, type Paint, type Side, type SpotKind } from './data'
import { bayProps } from './deckbays'
import { cityProps } from './deckcity'
import { holoMaterial, screenMaterial, Sky } from './deckfx'
import { orb, shipProps, type Kit, type Screen } from './deckprops'
import { bake, Mask, shell, styles, type Bulb, type Shell } from './deckshell'
import { pack, shared, skin, type Air, type Roof, type Skin } from './deckskin'
import { decks, plans, sizeOf, type Plan } from './decks'
import { Parking } from './parking'
import { services } from './services'
import { stillShip } from './ship'
import { signGeometry, signMaterial, type Floor, type Mark } from './signs'
import type { BayView } from './wire'

const all = { ...shipProps, ...cityProps, ...bayProps }
type Room = {
  g: T.BufferGeometry
  name: string
  zone: number
  tile: string
  air: Air
  roof?: Roof
}
type Built = {
  rooms: Room[]
  holo?: T.BufferGeometry
  screens?: T.BufferGeometry
  marks: Mark[]
  floors: Floor[]
  signs?: T.BufferGeometry
  bulbs: Bulb[]
  mask: Mask
}
const cache = new Map<DeckId, Built>()
const clock = { value: 0 }
const tileSize = 40
const tileOf = (x: number, z: number) => Math.floor(x / tileSize) + ':' + Math.floor(z / tileSize)

// Cuts the mesh of a large room into tiles that can be hidden one by one.
function split(g: T.BufferGeometry): { g: T.BufferGeometry; tile: string }[] {
  g.computeBoundingBox()
  const b = g.boundingBox!
  if (b.max.x - b.min.x < 48 && b.max.z - b.min.z < 48) return [{ g, tile: '' }]
  const P = g.getAttribute('position').array,
    from = g.index!.array,
    lists = new Map<string, number[]>()
  for (let i = 0; i < from.length; i += 3) {
    const x = (P[from[i] * 3] + P[from[i + 1] * 3] + P[from[i + 2] * 3]) / 3,
      z = (P[from[i] * 3 + 2] + P[from[i + 1] * 3 + 2] + P[from[i + 2] * 3 + 2]) / 3,
      key = tileOf(x, z)
    let list = lists.get(key)
    if (!list) lists.set(key, (list = []))
    list.push(from[i], from[i + 1], from[i + 2])
  }
  const map = new Int32Array(P.length / 3)
  return [...lists].map(([tile, list]) => {
    map.fill(-1)
    const used: number[] = []
    for (let i = 0; i < list.length; i++) {
      const v = list[i]
      if (map[v] < 0) map[v] = used.push(v) - 1
      list[i] = map[v]
    }
    const out = new T.BufferGeometry()
    for (const name of ['position', 'normal', 'color', 'surf']) {
      const A = g.getAttribute(name).array,
        B = new Float32Array(used.length * 3)
      used.forEach((v, i) => {
        B[i * 3] = A[v * 3]
        B[i * 3 + 1] = A[v * 3 + 1]
        B[i * 3 + 2] = A[v * 3 + 2]
      })
      out.setAttribute(name, new T.BufferAttribute(B, 3))
    }
    out.setIndex(list)
    return { g: out, tile }
  })
}
// What people can do here, floating over the spot where they do it.
function guideMarks(id: DeckId, plan: Plan, marks: Mark[], floors: Floor[]) {
  const big = id in stations,
    size = big ? 0.62 : 0.24
  for (const s of decks[id].spots) {
    const q = services[s.kind],
      color = q && parseInt(q.color.slice(1), 16)
    if (!q || color === undefined) continue
    const flat = new T.Matrix4().makeRotationX(-Math.PI / 2).setPosition(s.x, 0.02, s.z)
    const up = (y: number) => new T.Matrix4().makeTranslation(s.x, y, s.z)
    marks.push({
      m: up(big ? 2.85 : 1.98),
      name: 'icon:' + s.kind,
      h: size * 1.5,
      rise: big ? 0.72 : 0,
      color,
      glow: 1.5,
      align: 0,
      float: true,
    })
    if (big)
      marks.push({ m: up(2.85), name: 'word:' + s.kind, h: 0.5, color, glow: 1.4, align: 0, float: true })
    const r = big ? 0.95 : 0.42
    for (let i = 0; i < 4; i++) {
      const a = i * 1.5708 + 0.45
      floors.push({
        pts: Array.from({ length: 7 }, (_, j) => ({
          x: s.x + Math.sin(a + j * 0.112) * r,
          z: s.z + Math.cos(a + j * 0.112) * r,
        })),
        color,
        w: big ? 0.09 : 0.035,
      })
    }
    if (big) marks.push({ m: flat, name: 'icon:' + s.kind, h: 0.9, color, glow: 0.45, align: 0 })
  }
  // Lines from the hangar fan out side by side and carry arrows and icons.
  const n = plan.ways.length
  plan.ways.forEach((way, i) => {
    const q = services[way.kind as SpotKind]
    if (!q) return
    const color = parseInt(q.color.slice(1), 16),
      off = (i - (n - 1) / 2) * 0.3,
      pts = shift(way.pts, off)
    floors.push({ pts, color, w: 0.11 })
    let run = 3 + i * 0.5
    for (let j = 1; j < pts.length; j++) {
      const a = pts[j - 1],
        b = pts[j],
        l = Math.hypot(b.x - a.x, b.z - a.z)
      for (; run < l; run += 12) {
        const t = run / l,
          yaw = Math.atan2(a.x - b.x, a.z - b.z),
          m = new T.Matrix4()
            .makeRotationFromEuler(new T.Euler(-Math.PI / 2, yaw, 0, 'YXZ'))
            .setPosition(a.x + (b.x - a.x) * t, 0.022, a.z + (b.z - a.z) * t)
        marks.push({ m, name: 'arrow', h: 0.62, color, glow: 0.75, align: 0 })
      }
      run -= l
    }
  })
}
// A line moved sideways, corners kept sharp.
function shift(pts: { x: number; z: number }[], off: number) {
  return pts.map((p, i) => {
    const a = pts[Math.max(0, i - 1)],
      b = pts[Math.min(pts.length - 1, i + 1)],
      u = Math.hypot(p.x - a.x, p.z - a.z) || 1,
      v = Math.hypot(b.x - p.x, b.z - p.z) || 1,
      ax = i ? (p.x - a.x) / u : (b.x - p.x) / v,
      az = i ? (p.z - a.z) / u : (b.z - p.z) / v,
      bx = i < pts.length - 1 ? (b.x - p.x) / v : ax,
      bz = i < pts.length - 1 ? (b.z - p.z) / v : az,
      nx = -(az + bz),
      nz = ax + bx,
      k = (off * 2) / Math.max(1, nx * nx + nz * nz)
    return { x: p.x + nx * k, z: p.z + nz * k }
  })
}
// Building a station takes a moment, so the result stays. Everything in it is shared by all views of the deck.
function construct(id: DeckId): Built {
  const old = cache.get(id)
  if (old) return old
  const d = decks[id],
    plan = plans[id],
    big = id in stations,
    s: Shell = shell(d, plan, big),
    holo = new Clay(),
    rand = rng(id.charCodeAt(0) * 977 + id.length),
    screens: Screen[] = [],
    marks: Mark[] = [],
    floors: Floor[] = []
  const at = new T.Matrix4(),
    local = new T.Matrix4(),
    euler = new T.Euler(),
    v = new T.Vector3()
  for (const p of plan.props) {
    const draw = all[p.kind]
    if (!draw) continue
    const q = sizeOf(p),
      y = p.y ?? 0,
      room = d.zones.findIndex((z) => Math.hypot(p.x - z.x, p.z - z.z) < (z.r ?? Math.max(z.w!, z.d!) / 2)),
      inside = d.zones.findIndex((z) =>
        z.r
          ? Math.hypot(p.x - z.x, p.z - z.z) < z.r && Math.hypot(p.x - z.x, p.z - z.z) > (z.r0 ?? 0)
          : Math.abs(p.x - z.x) < z.w! / 2 && Math.abs(p.z - z.z) < z.d! / 2,
      ),
      chunk = s.chunks[big ? Math.max(0, inside < 0 ? room : inside) : 0],
      c = chunk.clay,
      st = chunk.st
    at.makeRotationY(p.yaw ?? 0).setPosition(p.x, y, p.z)
    const place = (x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) =>
      at.clone().multiply(local.makeRotationFromEuler(euler.set(rx, ry, rz, 'YXZ')).setPosition(x, y, z))
    const kit: Kit = {
      c,
      h: holo,
      st,
      theme: plan.theme,
      rand,
      p,
      w: q?.w ?? p.w ?? 1,
      d: q?.d ?? p.d ?? 1,
      tall: q?.h ?? p.h ?? 1,
      screen: (x, y, z, w, h, kind, o = {}) =>
        screens.push({ m: place(x, y, z, o.rx, o.ry), w, h, kind, color: o.color ?? st.strip }),
      bulb: (x, y, z, color, power, range) => {
        v.set(x, y, z).applyMatrix4(at)
        s.bulbs.push({ x: v.x, y: v.y, z: v.z, color, power, range })
      },
      mark: (name, x, y, z, h, color, o = {}) =>
        marks.push({
          m: place(x, y, z, o.rx, o.ry, o.rz),
          name,
          h,
          color,
          glow: o.glow ?? 1,
          align: o.align ?? 0,
          w: o.w,
        }),
    }
    // Furniture gets coarse balls.
    for (const clay of [c, holo])
      clay.ball = (color, x, y2, z, w, h = w, d2 = w, o) => clay.mesh(orb, color, x, y2, z, w, h, d2, o)
    c.at(p.x, y, p.z, 0, p.yaw ?? 0, 0, () => holo.at(p.x, y, p.z, 0, p.yaw ?? 0, 0, () => draw(kit)))
  }
  guideMarks(id, plan, marks, floors)
  if (big)
    for (const q of d.spots) {
      const color = services[q.kind]?.color
      if (!color) continue
      for (const a of [0, Math.PI / 2])
        screens.push({
          m: new T.Matrix4().makeRotationY((q.yaw ?? 0) + a + 0.6).setPosition(q.x, 1.15, q.z),
          w: 1.9,
          h: 2.3,
          kind: 6,
          color: parseInt(color.slice(1), 16),
        })
    }
  // Ships are one mesh, stations one per room and tile so that most of them can be hidden.
  if (!big) {
    const one = s.chunks[0].clay
    for (const k of s.chunks.slice(1)) {
      if (k.clay.empty) continue
      const g = k.clay.build()
      one.mesh(g, 0xffffff, 0, 0, 0)
      g.dispose()
    }
    s.chunks.length = 1
    s.chunks[0].roof = undefined
  }
  if (plan.mouth)
    s.bulbs.push({
      x: plan.mouth.x,
      y: plan.mouth.h * 0.55,
      z: plan.mouth.z + 9,
      color: id === 'synod' ? 0xff8a68 : 0x9cc8ff,
      power: 1.15,
      range: 62,
    })
  const mask = new Mask(d, big)
  const out: Built = { rooms: [], bulbs: s.bulbs, marks, floors, mask }
  s.chunks.forEach((k, zone) => {
    if (k.clay.empty) return
    const roof = k.roof && { ...k.roof }
    if (roof && !roof.ox && !roof.oz) {
      // The reflection follows the lamps that really hang there.
      const l = plan.lamps.find((l) => l.x === 0 && Math.hypot(l.x - k.zone.x, l.z - k.zone.z) < 80)
      if (l) roof.oz = l.z
    }
    for (const { g, tile } of split(k.clay.build())) {
      const packed = pack(g, bake(g, s.bulbs, k.st, mask))
      packed.computeBoundingSphere()
      out.rooms.push({ g: packed, name: k.name, zone, tile, air: k.air, roof })
    }
  })
  if (!holo.empty) out.holo = holo.build()
  if (screens.length) {
    const P: number[] = [],
      U: number[] = [],
      K: number[] = [],
      C: number[] = [],
      I: number[] = [],
      col = new T.Color()
    screens.forEach((q, i) => {
      col.setHex(q.color)
      for (const [x, y] of [
        [0, 0],
        [1, 0],
        [1, 1],
        [0, 1],
      ]) {
        v.set((x - 0.5) * q.w, (y - 0.5) * q.h, 0).applyMatrix4(q.m)
        P.push(v.x, v.y, v.z)
        U.push(x, y)
        K.push(q.kind, q.w / q.h, (i * 7.31) % 10)
        C.push(col.r, col.g, col.b)
      }
      I.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3)
    })
    const g = (out.screens = new T.BufferGeometry())
    g.setAttribute('position', new T.Float32BufferAttribute(P, 3))
    g.setAttribute('uv', new T.Float32BufferAttribute(U, 2))
    g.setAttribute('kind', new T.Float32BufferAttribute(K, 3))
    g.setAttribute('color', new T.Float32BufferAttribute(C, 3))
    g.setIndex(I)
  }
  cache.set(id, out)
  return out
}

const neutral: Record<string, Paint> = Object.fromEntries(
  (
    [
      ['republic', 0xe4e8ec, 0x6f7b88, 0x2b62b8, 0x58b4ff, 0.25, 2],
      ['separatist', 0x4c4f56, 0x23252a, 0xa3231d, 0xff4a2a, 0.35, 4],
      ['hunter', 0xa9a79c, 0x6d5a44, 0xb5672c, 0x6fc4ff, 0.6, 3],
      ['free', 0xc9c2b2, 0x5f6a72, 0xd08a2c, 0xffb765, 0.45, 1],
      ['pirate', 0x7a5a48, 0x3a3634, 0xc8b12c, 0xff7a2a, 0.85, 8],
    ] as const
  ).map(([side, base, second, accent, glow, wear, decal]) => [
    side,
    { base, second, accent, glow, pattern: 'plain', wear, decal },
  ]),
)
const home: Partial<Record<DeckId, string>> = {
  concord: 'republic',
  synod: 'separatist',
  lantern: 'hunter',
  warden: 'republic',
  aurora: 'republic',
  scarab: 'separatist',
  harrow: 'separatist',
  nomad: 'hunter',
  corsair: 'hunter',
  hauler: 'free',
}
const want = new T.Vector3(),
  nearest = new Int32Array(4),
  reach = new Float32Array(4)

export class DeckView {
  root = new T.Group()
  // Where a player's ship stands in the hangar, if this is a station.
  readonly bay?: { at: T.Vector3; r: number; yaw: number }
  private built: Built
  private uniforms: ReturnType<typeof shared>
  private skins: Skin[] = []
  private rooms: { mesh: T.Mesh; zone: number; tile: string }[] = []
  private glow = { value: 1 }
  private extra: { dispose(): void }[] = []
  private lamps: T.PointLight[] = []
  private model?: T.Object3D
  private base = new T.Color(1, 1, 1)
  private big: boolean
  private parking?: Parking
  private sky?: Sky
  private seen = new Map<number, Set<string>>() // what can be seen from each 4 m cell
  private cell = NaN
  private wait = 0
  // False while no window or hangar mouth is in sight, so nothing outside needs to be drawn.
  outside = true
  constructor(
    readonly id: DeckId,
    paint?: Paint,
    o: { side?: Side } = {},
  ) {
    const plan = plans[id],
      st = styles[plan.theme],
      p = paint ?? neutral[o.side ?? home[id] ?? 'free']
    this.big = id in stations
    const built = (this.built = construct(id))
    this.uniforms = shared(clock, [p.base, p.second, p.accent, p.glow])
    const made = new Map<string, Skin>(),
      mouth = plan.mouth && {
        ...plan.mouth,
        color: id === 'synod' ? 0x6a2a20 : id === 'lantern' ? 0x5a4a3c : 0x35506e,
        power: 0.9,
      }
    for (const r of built.rooms) {
      const open = r.roof && r.roof.sx === 24 ? mouth : undefined,
        key = JSON.stringify([r.air, r.roof, !!open])
      let mat = made.get(key)
      if (!mat) {
        made.set(key, (mat = skin(this.uniforms, r.air, { roof: r.roof, mouth: open })))
        this.skins.push(mat)
      }
      const mesh = new T.Mesh(r.g, mat)
      mesh.name = r.name
      mesh.matrixAutoUpdate = false
      this.rooms.push({ mesh, zone: r.zone, tile: r.zone + '/' + r.tile })
      this.root.add(mesh)
    }
    const put = (g: T.BufferGeometry | undefined, mat: T.Material, order: number) => {
      this.extra.push(mat)
      if (!g) return
      const m = new T.Mesh(g, mat)
      m.renderOrder = order
      this.root.add(m)
      return m
    }
    const air = { haze: new T.Color(st.haze), thick: st.thick }
    built.signs ??= signGeometry(built.marks, built.floors)
    put(built.signs, signMaterial(this.glow, air), 1)!.frustumCulled = false
    if (built.screens) put(built.screens, screenMaterial(clock, this.glow), 4)
    if (built.holo) put(built.holo, holoMaterial(clock, this.glow), 4)
    for (const q of plan.props)
      if (q.kind === 'yardholo') {
        const g = stillShip(id === 'concord' ? 'warden' : id === 'synod' ? 'scarab' : 'corsair', p, true)
        g.center()
        g.computeBoundingSphere()
        this.extra.push(g)
        this.model = put(g, holoMaterial(clock, this.glow), 5)!
        this.model.scale.setScalar(2.5 / g.boundingSphere!.radius)
        this.model.position.set(q.x, 2.5, q.z)
      }
    for (let i = 0; i < 4; i++) {
      const l = new T.PointLight(0xffffff, 0, 12, 1.6)
      this.lamps.push(l)
      this.root.add(l)
    }
    if (plan.bay)
      this.bay = { at: new T.Vector3(plan.bay.x, 0, plan.bay.z), r: plan.bay.r, yaw: plan.bay.yaw }
    if (plan.mouth) {
      this.sky = new Sky(clock, plan.mouth, plan.theme)
      this.root.add(this.sky.root)
    }
  }
  // Ships that stand in this hangar. Cheap when nothing changed. `mine` is the id of the viewer's own ship.
  setBays(bays: BayView[], fitOf: (id: string) => Fit | undefined, mine?: string) {
    if (!decks[this.id].pads) return
    this.parking ??= new Parking(
      this.root,
      decks[this.id],
      this.built.bulbs,
      this.uniforms,
      plans[this.id].theme,
    )
    this.parking.set(bays, fitOf, mine)
  }
  // Hides every room that no line of sight reaches from around `eye`.
  private cull(eye: T.Vector3) {
    const i = Math.floor(eye.x / 4),
      j = Math.floor(eye.z / 4),
      key = i * 8192 + j
    if (key === this.cell) return
    this.cell = key
    let set = this.seen.get(key)
    if (!set) {
      set = new Set()
      const { mask, rooms } = this.built,
        { panes } = plans[this.id],
        add = (zone: number, x: number, z: number) => {
          for (const p of panes)
            if (Math.abs(x - p.x) < p.w / 2 + 2 && Math.abs(z - p.z) < p.d / 2 + 2) set!.add('*')
          set!.add(zone + '/').add(zone + '/' + tileOf(x, z))
        }
      for (const [x, z] of [
        [eye.x, eye.z],
        [i * 4 + 0.2, j * 4 + 0.2],
        [i * 4 + 3.8, j * 4 + 0.2],
        [i * 4 + 3.8, j * 4 + 3.8],
        [i * 4 + 0.2, j * 4 + 3.8],
      ])
        if (mask.wall(x, z) > 0) mask.look(x, z, 420, add)
      // Outside the walls there is no telling, so everything stays.
      if (!set.size)
        for (const r of [...rooms, { zone: '*', tile: '' }])
          set.add(r.zone === '*' ? '*' : r.zone + '/' + r.tile)
      if (this.seen.size > 1500) this.seen.clear()
      this.seen.set(key, set)
    }
    for (const r of this.rooms) r.mesh.visible = set.has(r.tile)
    this.outside = set.has('*')
    if (this.sky) this.sky.root.visible = this.outside
    this.parking?.see((zone) => set!.has(zone + '/'))
  }
  // `eye` is in deck space. Real lights follow it to the nearest lamps, for people and for shine on metal.
  update(dt: number, t: number, s: { power: number; alarm: number; hurt: number; eye: T.Vector3 }) {
    clock.value = t
    const u = this.uniforms,
      sick = s.hurt > 0.35 ? (Math.sin(t * 31) * Math.sin(t * 7.3) > 1.25 - s.hurt ? 0.35 : 1) : 1,
      power = (0.14 + 0.86 * s.power) * sick,
      beat = s.alarm * (0.5 + 0.5 * Math.sin(t * 5))
    this.base.setRGB(1 + beat * 0.5, 1 - s.alarm * 0.45 - beat * 0.3, 1 - s.alarm * 0.5 - beat * 0.3)
    u.lamps.value.copy(this.base).multiplyScalar(power)
    u.power.value = (0.2 + 0.8 * s.power) * sick
    u.hurt.value = s.hurt * 0.55
    this.glow.value = Math.max(0.06, s.power) * sick
    if (this.big) this.cull(s.eye)
    const { bulbs } = this.built
    if ((this.wait -= dt) <= 0) {
      this.wait = 0.12
      nearest.fill(-1)
      reach.fill(Infinity)
      for (let n = 0; n < bulbs.length; n++) {
        const b = bulbs[n],
          x = b.x - s.eye.x,
          y = (b.y - s.eye.y) * 0.5,
          z = b.z - s.eye.z,
          l = x * x + y * y + z * z
        if (l >= reach[3]) continue
        let i = 3
        for (; i && reach[i - 1] > l; i--) {
          reach[i] = reach[i - 1]
          nearest[i] = nearest[i - 1]
        }
        reach[i] = l
        nearest[i] = n
      }
      this.pick.set(nearest)
    }
    const k = Math.min(1, dt * 5)
    for (let i = 0; i < 4; i++) {
      const l = this.lamps[i],
        q = bulbs[this.pick[i]]
      if (!q) continue
      // A lamp moves while it is dark, so nothing pops.
      want.set(q.x, Math.max(1.4, q.y - 0.25), q.z)
      const far = l.position.distanceTo(want),
        aim =
          far > 0.1 && l.intensity > 0.05 ? 0 : q.power * (this.big ? 9 : 3.2) * power * Math.max(1, q.y / 8)
      l.intensity += (aim - l.intensity) * (far > 0.1 ? Math.min(1, k * 2.4) : k)
      if (far > 0.1 && l.intensity <= 0.06) l.position.copy(want)
      l.distance = q.range * 1.3
      l.color.setHex(q.color).multiply(this.base)
    }
    if (this.model) this.model.rotation.y = t * 0.35
    this.parking?.update(dt, t, s.eye)
  }
  private pick = new Int32Array(4).fill(-1)
  dispose() {
    for (const m of [...this.skins, ...this.extra]) m.dispose()
    for (const l of this.lamps) l.dispose()
    this.parking?.dispose()
    this.sky?.dispose()
    this.root.removeFromParent()
  }
}
// For tests and benches.
export const deckStats = (id: DeckId) => {
  const b = construct(id)
  return {
    tris: b.rooms.reduce((n, r) => n + r.g.index!.count / 3, 0),
    rooms: b.rooms.length,
    bulbs: b.bulbs.length,
  }
}
