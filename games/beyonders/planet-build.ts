// Replays the building jobs of a ground with Clay. Every town and site becomes two meshes: its body and its fine parts.
import * as T from 'three'
import { rng } from '../common/net'
import { Clay } from '../galaxykeepers/clay'
import type { HullId, Side } from './data'
import { emblemGeometry, sideEmblem } from './emblems'
import type { Ground, Work } from './ground'
import { Kit, flag, type Fin } from './ground-kit'
import { matter, repaint, type Matter } from './matter'
import { sweep } from './planet-sweep'
import { warWorks } from './planet-war'
import { stillShip } from './ship'

export const sidePaint: Record<Side, number> = {
  republic: 0x3f8fff,
  separatist: 0xff3528,
  hunter: 0xf2b441,
  free: 0xd7e6c8,
  pirate: 0xff7a3a,
}
export type Lamp = {
  x: number
  y: number
  z: number
  color: number
  power: number
  group: string
  flag: boolean
}
type V3 = [number, number, number]
type Mark = { at: V3; size: number; rot: V3 }
const slice = 210
// Draws only the shapes numbered from `from` to `from + slice`, so a large town is spread over many frames.
class ClayKit extends Kit {
  body = new Clay()
  small = new Clay()
  parts = new Clay() // ladders, posts, sacks: gone in the distance
  lamps: Omit<Lamp, 'group'>[] = []
  marks: Mark[] = []
  hulls: { id: HullId; m: T.Matrix4 }[] = []
  from = 0
  slice = slice
  count = 0
  private tiny = 0
  at(x: number, y: number, z: number, yaw: number, draw: () => void) {
    return super.at(x, y, z, yaw, () => this.nest(x, y, z, 0, yaw, 0, 1, draw))
  }
  tilt(x: number, y: number, z: number, rx: number, ry: number, rz: number, draw: () => void, scale = 1) {
    return super.tilt(x, y, z, rx, ry, rz, () => this.nest(x, y, z, rx, ry, rz, scale, draw), scale)
  }
  private nest(
    x: number,
    y: number,
    z: number,
    rx: number,
    ry: number,
    rz: number,
    s: number,
    draw: () => void,
  ) {
    this.body.at(
      x,
      y,
      z,
      rx,
      ry,
      rz,
      () => {
        this.small.at(x, y, z, rx, ry, rz, () => void this.parts.at(x, y, z, rx, ry, rz, draw, s), s)
      },
      s,
    )
  }
  fine(draw: () => void) {
    this.tiny++
    draw()
    this.tiny--
  }
  private put(draw: (c: Clay) => void, size = 9) {
    const n = this.count++
    if (n >= this.from && n < this.from + this.slice)
      draw(this.tiny ? this.small : size < 2.2 ? this.parts : this.body)
    return this
  }
  // Thin strips and small parts need no rounded edges.
  box = (c: number, x: number, y: number, z: number, w: number, h: number, d = w, o?: Fin) =>
    this.put(
      (q) =>
        w + h + d - Math.max(w, h, d) < 0.75
          ? q.mesh(brick, c, x, y, z, w, h, d, o)
          : q.box(c, x, y, z, w, h, d, o),
      Math.max(w, h, d),
    )
  tube = (c: number, x: number, y: number, z: number, w: number, h: number, d = w, o?: Fin) =>
    this.put(
      (q) => q.tube(c, x, y, z, w, h, d, { sides: w < 0.3 ? 6 : w < 1 ? 8 : w > 8 ? 28 : 12, ...o }),
      Math.max(w, h, d),
    )
  ball = (c: number, x: number, y: number, z: number, w: number, h = w, d = w, o?: Fin) =>
    this.put(
      (q) =>
        Math.max(w, h, d) < 2.6
          ? q.mesh(Math.max(w, h, d) < 0.5 ? bead : nub, c, x, y, z, w, h, d, o)
          : q.ball(c, x, y, z, w, h, d, o),
      Math.max(w, h, d),
    )
  dome = (c: number, x: number, y: number, z: number, w: number, h = w, d = w, o?: Fin) =>
    this.put((q) => q.dome(c, x, y, z, w, h, d, o))
  cone = (c: number, x: number, y: number, z: number, w: number, h: number, d = w, o?: Fin) =>
    this.put((q) => q.cone(c, x, y, z, w, h, d, { sides: w > 3 ? 18 : 9, ...o }))
  gem = (c: number, x: number, y: number, z: number, w: number, h = w, d = w, o?: Fin) =>
    this.put((q) => q.gem(c, x, y, z, w, h, d, o), Math.max(w, h, d))
  ring = (c: number, x: number, y: number, z: number, r: number, t: number, o?: Fin) =>
    this.put((q) => q.ring(c, x, y, z, r, t, o))
  limb = (c: number, a: V3, b: V3, r0: number, r1 = r0, o?: Fin) =>
    this.put((q) => q.limb(c, a, b, r0, r1, { plain: true, sides: r0 < 0.12 ? 5 : 9, ...o }))
  curve = (c: number, points: V3[], radii: number[], o?: Fin & { seg?: number; flat?: number }) =>
    this.put((q) => void sweep(q, points, radii, c, { sub: 3, ...o }))
  block() {
    return this
  }
  emblem(x: number, y: number, z: number, size: number, yaw = 0, both = false) {
    const [wx, wz] = this.world(x, z)
    for (const back of both ? [0, Math.PI] : [0]) {
      const a = this.yaw + yaw + back
      this.marks.push({
        at: [wx + Math.sin(a) * 0.04, this.y + y, wz + Math.cos(a) * 0.04],
        size,
        rot: [0, a, 0],
      })
    }
    return this
  }
  hull(id: HullId, x: number, y: number, z: number, pitch: number, yaw: number, roll: number, size: number) {
    this.hulls.push({
      id,
      m: new T.Matrix4().compose(
        new T.Vector3(x, y, z),
        new T.Quaternion().setFromEuler(new T.Euler(-pitch, yaw, roll, 'YXZ')),
        new T.Vector3(size, size, size),
      ),
    })
  }
  lamp(x: number, y: number, z: number, color: number, power = 1) {
    const [wx, wz] = this.world(x, z)
    this.lamps.push({ x: wx, y: this.y + y, z: wz, color, power, flag: color === flag })
    return this
  }
}
const nub = new T.IcosahedronGeometry(0.5, 2),
  bead = new T.IcosahedronGeometry(0.5, 1),
  brick = new T.BoxGeometry(1, 1, 1)
for (const g of [nub, bead, brick]) g.userData.shared = true
// Base, second and main color of an emblem on dark cloth.
const inks: Record<Side, number[]> = {
  republic: [0xdfe8ee, 0xdfe8ee, 0x4f8fdc],
  separatist: [0x131215, 0xd8443a, 0xb52a22],
  hunter: [0x1b1712, 0xf0d9a0, 0xe0a038],
  free: [0x1a1f1a, 0x8fb48a, 0xcfdcc0],
  pirate: [0xd9cfbb, 0x131215, 0xd06a30],
}
type Part = { mesh: T.Mesh; x: number; z: number; r: number; fine: number } // 0 always drawn, 1 near, 2 very near
export class PlanetBuild {
  root = new T.Group()
  lamps: Lamp[] = []
  private parts: Part[] = []
  private paint = new Map<string, Matter>()
  private marks = new Map<string, Mark[]>()
  private cloth = new Map<string, T.Mesh>() // emblems of a town, rebuilt when it changes hands
  private ink = new Map<Side, Matter>()
  private dead?: Matter
  private bulbs: T.PointLight[] = []
  private rest: Work[] = []
  reach = 1 // shorter on weak machines
  private clock = 0
  private picks: (Lamp | undefined)[] = []

  constructor(
    readonly g: Ground,
    lights: number,
  ) {
    for (let i = 0; i < lights; i++) {
      const l = new T.PointLight(0xffffff, 0, 22, 1.7)
      this.bulbs.push(l)
      this.root.add(l)
    }
  }
  private skin(group: string) {
    let m = this.paint.get(group)
    if (!m) {
      const ice = this.g.id === 'hyoth'
      m = matter({
        slots: [sidePaint.free],
        wear: this.g.id === 'solace' || this.g.id === 'nerith' ? 0.16 : 0.36,
        coat: ice ? 0xeef6fb : this.g.id === 'kharat' ? 0xe0b67c : 0x5f7a3c,
        coatAmount: ice ? 0.85 : this.g.id === 'kharat' ? 0.3 : this.g.id === 'veyra' ? 0.35 : 0,
      })
      m.userData.u.hurt.value = 0.46 // scorched by the fighting
      this.paint.set(group, m)
    }
    return m
  }
  private wreck() {
    if (!this.dead) {
      this.dead = matter({ panels: 1.2, wear: 1 })
      this.dead.userData.u.hurt.value = 0.52
    }
    return this.dead
  }
  // One box with the building material, to compile its program early.
  sample() {
    return new T.Mesh(new Clay().box(0xffffff, 0, 0, 0, 1, 1, 1).build(), this.skin('sample'))
  }
  *prepare(from: { x: number; z: number }): Generator<void> {
    // Nearest places first.
    const away = (w: Work) => Math.hypot(w.x - from.x, w.z - from.z),
      order = (a: Work, b: Work) => away(a) - away(b),
      war = warWorks(this.g).sort(order)
    this.rest = war.filter((w) => away(w) >= 330)
    yield* this.make([...this.g.works, ...war.filter((w) => away(w) < 330)].sort(order), slice)
  }
  // War props of distant places, in small bites while people already play.
  *later() {
    yield* this.make(this.rest, 70)
  }
  private *make(jobs: Work[], bite: number): Generator<void> {
    for (const w of jobs) {
      const k = new ClayKit((x, z) => this.g.height(x, z))
      k.slice = bite
      do {
        k.count = 0
        k.lamps = []
        k.marks = []
        k.hulls = []
        Object.assign(k, { x: w.x, y: w.y, z: w.z, yaw: w.yaw })
        w.draw(k, rng(w.seed))
        k.from += k.slice
        yield
      } while (k.from < k.count)
      for (const l of k.lamps) this.lamps.push({ ...l, group: w.group })
      if (k.marks.length) {
        this.marks.set(w.group, [...(this.marks.get(w.group) ?? []), ...k.marks])
        this.stitch(w.group)
      }
      if (k.hulls.length) {
        this.crash(w, k.hulls)
        yield
      }
      this.add(w, k.body, 0)
      yield
      this.add(w, k.parts, 1)
      yield
      this.add(w, k.small, 2)
      yield
    }
  }
  private add(w: Work, clay: Clay, fine: number) {
    if (clay.empty) return
    this.place(w, clay.build(), this.skin(w.group), fine)
  }
  // Dead fighters of one place become one mesh.
  private crash(w: Work, list: ClayKit['hulls']) {
    const out = {
        position: [] as number[],
        normal: [] as number[],
        color: [] as number[],
        surf: [] as number[],
      },
      index: number[] = [],
      v = new T.Vector3(),
      paint = {
        base: 0x8f8a80,
        second: 0x3f4247,
        accent: 0x7a2c20,
        glow: 0x111111,
        pattern: 'plain' as const,
        wear: 1,
        decal: 0,
      }
    for (const { id, m } of list) {
      const g = stillShip(id, paint, true),
        from = out.position.length / 3,
        P = g.getAttribute('position')
      for (const i of g.index!.array) index.push(i + from)
      for (let i = 0; i < P.count; i++) {
        out.position.push(...v.fromBufferAttribute(P, i).applyMatrix4(m).toArray())
        out.normal.push(...v.fromBufferAttribute(g.getAttribute('normal'), i).transformDirection(m).toArray())
        out.color.push(...v.fromBufferAttribute(g.getAttribute('color'), i).toArray())
        out.surf.push(g.getAttribute('surf').getX(i), g.getAttribute('surf').getY(i), 0)
      }
      g.dispose()
    }
    const g = new T.BufferGeometry()
    for (const [k, l] of Object.entries(out)) g.setAttribute(k, new T.Float32BufferAttribute(l, 3))
    g.setIndex(index)
    this.place(w, g, this.wreck(), 0)
  }
  private stitch(group: string) {
    const side = this.paint.get(group)?.userData.side as Side | undefined,
      list = this.marks.get(group)
    if (!side || !list) return
    let ink = this.ink.get(side)
    if (!ink) this.ink.set(side, (ink = matter({ slots: inks[side], wear: 0.6 })))
    const g = emblemGeometry(sideEmblem[side], list),
      old = this.cloth.get(group)
    if (old) {
      old.geometry.dispose()
      old.geometry = g
      old.material = ink
      return
    }
    const mesh = new T.Mesh(g, ink)
    mesh.receiveShadow = true
    this.cloth.set(group, mesh)
    this.root.add(mesh)
    g.computeBoundingSphere()
    const { center, radius } = g.boundingSphere!
    this.parts.push({ mesh, x: center.x, z: center.z, r: radius, fine: 2 })
  }
  private place(w: Work, g: T.BufferGeometry, skin: Matter, fine: number) {
    const mesh = new T.Mesh(g, skin)
    mesh.position.set(w.x, w.y, w.z)
    mesh.rotation.y = w.yaw
    mesh.castShadow = fine < 2
    mesh.receiveShadow = true
    mesh.updateMatrix()
    mesh.matrixAutoUpdate = false
    mesh.geometry.computeBoundingSphere()
    this.root.add(mesh)
    this.parts.push({ mesh, x: w.x, z: w.z, r: w.r, fine })
  }
  // Pads and camps fly the flag of the nearest town.
  private follow(town: string) {
    const { towns, works } = this.g,
      near = (w: Work) =>
        towns.reduce((a, b) => (Math.hypot(a.x - w.x, a.z - w.z) < Math.hypot(b.x - w.x, b.z - w.z) ? a : b))
          .id
    return works
      .filter((w) => w.group !== 'bridge' && !towns.some((t) => t.id === w.group) && near(w) === town)
      .map((w) => w.group)
  }
  banner(group: string, side: Side) {
    const skin = this.skin(group)
    if (skin.userData.side === side) return // asked every frame
    skin.userData.side = side
    repaint(skin, [sidePaint[side]])
    this.stitch(group)
    if (this.g.towns.some((t) => t.id === group)) for (const w of this.follow(group)) this.banner(w, side)
  }
  update(dt: number, eye: T.Vector3, far: number) {
    for (const p of this.parts) {
      const d = Math.hypot(p.x - eye.x, p.z - eye.z) - p.r
      p.mesh.visible = d < (p.fine ? (p.fine > 1 ? 70 : 150) * this.reach : far)
    }
    if ((this.clock -= dt) < 0) {
      this.clock = 0.35
      const close = this.lamps
        .map((l) => ({ l, d: (l.x - eye.x) ** 2 + (l.y - eye.y) ** 2 * 2 + (l.z - eye.z) ** 2 }))
        .filter((q) => q.d < 42 * 42)
        .sort((a, b) => a.d - b.d)
        .slice(0, this.bulbs.length)
        .map((q) => q.l)
      // Keep a lamp on the bulb it already has.
      const rest = close.filter((l) => !this.picks.includes(l))
      this.picks = this.bulbs.map((_, i) =>
        this.picks[i] && close.includes(this.picks[i]!) ? this.picks[i] : undefined,
      )
      for (let i = 0; i < this.picks.length; i++) this.picks[i] ??= rest.shift()
    }
    this.bulbs.forEach((b, i) => {
      const l = this.picks[i],
        same = l && Math.abs(b.position.x - l.x) + Math.abs(b.position.z - l.z) < 0.01
      if (!same) {
        b.intensity = Math.max(0, b.intensity - dt * 60)
        if (b.intensity > 0.2 || !l) return
        b.position.set(l.x, l.y, l.z)
      }
      b.color.setHex(
        l!.flag ? sidePaint[(this.paint.get(l!.group)?.userData.side as Side) ?? 'free'] : l!.color,
      )
      b.distance = 14 + l!.power * 5
      b.intensity += (l!.power * 9 - b.intensity) * Math.min(1, dt * 5)
    })
  }
  dispose() {
    for (const p of this.parts) p.mesh.geometry.dispose()
    for (const m of [...this.paint.values(), ...this.ink.values()]) m.dispose()
    this.dead?.dispose()
    this.root.removeFromParent()
  }
}
