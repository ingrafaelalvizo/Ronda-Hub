// Every research and tour boat in view: hull, wheel, wake, and the swell underneath.
import * as T from 'three'
import { clamp, gap } from '../common/net'
import { Timeline } from '../common/predict'
import type { Root, World } from '../common/stage'
import { toDeck, yacht } from './dive'
import { skin } from './forge'
import type { Body } from './move'
import type { Full } from './scene'
import { swell } from './sea'
import { boatWheel, researchBoat, wheelAt } from './vessel'

type Row = { x: number; z: number; yaw: number; v: number }
type Boat = {
  root: Root
  wheel: T.Mesh
  line: Timeline<Row & Record<string, unknown>>
  gone: number
  now: Row
  last: number // heading of the previous frame
  heel: number
  foam: number
}
export class Boats {
  private list = new Map<number, Boat>()
  private geometry = new Map<number, T.BufferGeometry>()
  private paint?: T.Material
  // The loudest engine around: distance and speed.
  engine = { d: 999, v: 0, x: 0, z: 0 }
  constructor(private w: World) {}
  accept(v: Full) {
    const here = new Set<number>()
    for (const [id, x, z, yaw, speed, owner] of v.sea.craft) {
      if (owner && owner === v.n) continue
      here.add(id)
      this.get(id, { x, z, yaw, v: speed }).line.push({ x, z, yaw, v: speed })
    }
    for (const [id, b] of this.list) {
      if (here.has(id) || id === -1) b.gone = 0
      else if (++b.gone > 4) {
        b.root.removeFromParent()
        this.list.delete(id)
      }
    }
  }
  private get(id: number, at: Row) {
    let b = this.list.get(id)
    if (b) return b
    const w = this.w,
      root = w.group(w.scene),
      livery = id === -1 || id >= 1000 ? 0 : 1 + (id % 4)
    let hull = this.geometry.get(livery)
    if (!hull) this.geometry.set(livery, (hull = researchBoat(false, livery)))
    this.paint ??= skin()
    w.mesh(root, hull, this.paint as T.MeshStandardMaterial)
    const wheel = w.mesh(root, boatWheel(), this.paint as T.MeshStandardMaterial)
    wheel.position.set(wheelAt.x, wheelAt.y, wheelAt.z)
    wheel.rotation.order = 'XYZ'
    b = { root, wheel, line: new Timeline(110), gone: 0, now: at, last: at.yaw, heel: 0, foam: 0 }
    this.list.set(id, b)
    return b
  }
  // `own` is the predicted body of an investigator, so their boat answers at once.
  update(v: Full, own: Body | undefined, t: number, dt: number) {
    const eye = this.w.camera.position
    if (own?.bx !== undefined) {
      const at = { x: own.bx, z: own.bz!, yaw: own.byaw!, v: own.bv! }
      this.get(-1, at).now = at
    } else if (this.list.has(-1)) {
      this.list.get(-1)!.root.removeFromParent()
      this.list.delete(-1)
    }
    this.engine.d = 999
    for (const [id, b] of this.list) {
      const r = id === -1 ? b.now : ((b.line.at() as Row | undefined) ?? b.now)
      b.now = r
      const turn = clamp(gap(r.yaw, b.last) / Math.max(dt, 0.001), -1, 1)
      b.last = r.yaw
      b.heel += ((turn * clamp(r.v / 10, -1, 1.5) * 0.16) - b.heel) * Math.min(1, dt * 3)
      b.root.position.set(r.x, lift(r.x, r.z, t), r.z)
      b.root.rotation.set(
        Math.sin(t * 0.83 + id) * 0.012 + clamp(r.v, -4, 15) * 0.0028,
        r.yaw,
        Math.sin(t * 1.07 + id * 2) * 0.016 + b.heel,
        'YXZ',
      )
      b.wheel.rotation.set(-0.5, 0, 0)
      b.wheel.rotateZ(b.heel * 14)
      const d = Math.hypot(r.x - eye.x, r.z - eye.z)
      b.root.visible = d < 260
      const loud = d - Math.abs(r.v) * 1.5
      if (Math.abs(r.v) > 0.25 && loud < this.engine.d) Object.assign(this.engine, { d: loud, v: r.v, x: r.x, z: r.z })
      if (d < 120 && Math.abs(r.v) > 1.2 && (b.foam += dt * Math.abs(r.v)) > 1.1) {
        b.foam = 0
        this.wake(r)
      }
    }
  }
  private wake(r: Row) {
    const sin = Math.sin(r.yaw),
      cos = Math.cos(r.yaw),
      at = (x: number, z: number) => [r.x + x * cos + z * sin, r.z - x * sin + z * cos] as const,
      big = clamp(Math.abs(r.v) / 12, 0.2, 1.2)
    for (const s of [-1, 1]) {
      const [x, z] = at(s * 1.5, yacht.stern - 0.3),
        [bx, bz] = at(s * 1.6, -yacht.bow + 1.6)
      this.w.fx.emit(x, 0.1, z, { sprite: 'smoke', n: 2, color: 0xf4ffff, size: 0.45, grow: 2.2, life: 1.5, speed: 0.5, spread: 1, drag: 1, alpha: 0.2 * big, area: 0.5 })
      if (r.v > 3) this.w.fx.burst('splash', bx, 0.25, bz, { n: Math.round(5 * big), speed: 2.2 * big, area: 0.35, size: 0.06 })
    }
  }
  // How far the deck under somebody is raised by the waves.
  bob(x: number, z: number, t: number) {
    for (const b of this.list.values()) {
      const p = toDeck({ bx: b.now.x, bz: b.now.z, byaw: b.now.yaw }, x, z)
      if (Math.abs(p.x) < yacht.beam + 0.5 && p.z > -yacht.bow - 0.5 && p.z < yacht.stern + 0.5) return lift(b.now.x, b.now.z, t)
    }
    return 0
  }
  close() {
    this.list.clear()
    this.geometry.forEach((g) => g.dispose())
    this.paint?.dispose()
  }
}
const lift = (x: number, z: number, t: number) => swell(x, z, t) * 0.55
