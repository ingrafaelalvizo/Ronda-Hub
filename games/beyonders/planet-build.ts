// Replays the building jobs of a ground with Clay. Every town and site becomes two meshes: its body and its fine parts.
import * as T from 'three'
import { rng } from '../common/net'
import { Clay } from '../galaxykeepers/clay'
import type { Side } from './data'
import type { Ground, Work } from './ground'
import { Kit, flag, type Fin } from './ground-kit'
import { matter, repaint, type Matter } from './matter'
import { sweep } from './planet-sweep'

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
const slice = 210
// Draws only the shapes numbered from `from` to `from + slice`, so a large town is spread over many frames.
class ClayKit extends Kit {
  body = new Clay()
  small = new Clay()
  lamps: Omit<Lamp, 'group'>[] = []
  from = 0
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
    this.body.at(x, y, z, rx, ry, rz, () => void this.small.at(x, y, z, rx, ry, rz, draw, s), s)
  }
  fine(draw: () => void) {
    this.tiny++
    draw()
    this.tiny--
  }
  private put(draw: (c: Clay) => void) {
    const n = this.count++
    if (n >= this.from && n < this.from + slice) draw(this.tiny ? this.small : this.body)
    return this
  }
  // Thin strips and small parts need no rounded edges.
  box = (c: number, x: number, y: number, z: number, w: number, h: number, d = w, o?: Fin) =>
    this.put((q) =>
      w + h + d - Math.max(w, h, d) < 0.75
        ? q.mesh(brick, c, x, y, z, w, h, d, o)
        : q.box(c, x, y, z, w, h, d, o),
    )
  tube = (c: number, x: number, y: number, z: number, w: number, h: number, d = w, o?: Fin) =>
    this.put((q) => q.tube(c, x, y, z, w, h, d, { sides: w < 0.3 ? 6 : w < 1 ? 8 : w > 8 ? 28 : 12, ...o }))
  ball = (c: number, x: number, y: number, z: number, w: number, h = w, d = w, o?: Fin) =>
    this.put((q) =>
      Math.max(w, h, d) < 2.6
        ? q.mesh(Math.max(w, h, d) < 0.5 ? bead : nub, c, x, y, z, w, h, d, o)
        : q.ball(c, x, y, z, w, h, d, o),
    )
  dome = (c: number, x: number, y: number, z: number, w: number, h = w, d = w, o?: Fin) =>
    this.put((q) => q.dome(c, x, y, z, w, h, d, o))
  cone = (c: number, x: number, y: number, z: number, w: number, h: number, d = w, o?: Fin) =>
    this.put((q) => q.cone(c, x, y, z, w, h, d, { sides: w > 3 ? 18 : 9, ...o }))
  gem = (c: number, x: number, y: number, z: number, w: number, h = w, d = w, o?: Fin) =>
    this.put((q) => q.gem(c, x, y, z, w, h, d, o))
  ring = (c: number, x: number, y: number, z: number, r: number, t: number, o?: Fin) =>
    this.put((q) => q.ring(c, x, y, z, r, t, o))
  limb = (c: number, a: V3, b: V3, r0: number, r1 = r0, o?: Fin) =>
    this.put((q) => q.limb(c, a, b, r0, r1, { plain: true, sides: r0 < 0.12 ? 5 : 9, ...o }))
  curve = (c: number, points: V3[], radii: number[], o?: Fin & { seg?: number; flat?: number }) =>
    this.put((q) => void sweep(q, points, radii, c, { sub: 3, ...o }))
  block() {
    return this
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
type Part = { mesh: T.Mesh; x: number; z: number; r: number; fine: boolean }
export class PlanetBuild {
  root = new T.Group()
  lamps: Lamp[] = []
  private parts: Part[] = []
  private paint = new Map<string, Matter>()
  private bulbs: T.PointLight[] = []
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
      this.paint.set(group, m)
    }
    return m
  }
  // One box with the building material, to compile its program early.
  sample() {
    return new T.Mesh(new Clay().box(0xffffff, 0, 0, 0, 1, 1, 1).build(), this.skin('sample'))
  }
  *prepare(from: { x: number; z: number }): Generator<void> {
    // Nearest places first.
    const jobs = [...this.g.works].sort(
      (a, b) => Math.hypot(a.x - from.x, a.z - from.z) - Math.hypot(b.x - from.x, b.z - from.z),
    )
    for (const w of jobs) {
      const k = new ClayKit((x, z) => this.g.height(x, z))
      do {
        k.count = 0
        k.lamps = []
        Object.assign(k, { x: w.x, y: w.y, z: w.z, yaw: w.yaw })
        w.draw(k, rng(w.seed))
        k.from += slice
        yield
      } while (k.from < k.count)
      for (const l of k.lamps) this.lamps.push({ ...l, group: w.group })
      this.add(w, k.body, false)
      yield
      this.add(w, k.small, true)
      yield
    }
  }
  private add(w: Work, clay: Clay, fine: boolean) {
    if (clay.empty) return
    const mesh = new T.Mesh(clay.build(), this.skin(w.group))
    mesh.position.set(w.x, w.y, w.z)
    mesh.rotation.y = w.yaw
    mesh.castShadow = !fine
    mesh.receiveShadow = true
    mesh.updateMatrix()
    mesh.matrixAutoUpdate = false
    mesh.geometry.computeBoundingSphere()
    this.root.add(mesh)
    this.parts.push({ mesh, x: w.x, z: w.z, r: w.r, fine })
  }
  banner(group: string, side: Side) {
    const skin = this.skin(group)
    if (skin.userData.side === side) return // asked every frame
    skin.userData.side = side
    repaint(skin, [sidePaint[side]])
  }
  update(dt: number, eye: T.Vector3, far: number) {
    for (const p of this.parts) {
      const d = Math.hypot(p.x - eye.x, p.z - eye.z) - p.r
      p.mesh.visible = d < (p.fine ? 90 : far)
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
    for (const m of this.paint.values()) m.dispose()
    this.root.removeFromParent()
  }
}
