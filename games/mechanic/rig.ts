// Draws the State: car, engines, every part, bolt, hose and puddle. Knows nothing about input.
import * as T from 'three'
import type { World } from '../common/stage'
import { carBody, type Body } from './body'
import { clay, clayMaterial, solid, type ClayMat } from './clay'
import {
  bay,
  engineOf,
  furniture,
  kinds,
  leadIds,
  leads,
  sealed,
  slots,
  sockets,
  swatches,
  type Kind,
} from './data'
import { Paintwork } from './paint'
import { buildGarage, type Garage } from './garage'
import { alongN, shape } from './models'
import { boltIds, broken, exists, filled, hoodAngle, partAt, splitBolt, type Part, type State } from './rules'

const plates = ['GR3ASE', 'OIL-1', 'HONK 4', 'VROOM', 'NO B8K', 'R3PAIR', 'CLUNK', 'SKR-RT']
const tmp = new T.Vector3(),
  turnQ = new T.Quaternion(),
  m4 = new T.Matrix4(),
  one = new T.Vector3(1, 1, 1),
  Yaxis = new T.Vector3(0, 1, 0)
// How a part sits in its slot and how it lies on a table.
const right = new T.Quaternion().setFromAxisAngle(Yaxis, Math.PI)
export function slotQuat(key: string, out = new T.Quaternion()) {
  const d = slots[key]
  if (/^(wheel|disc|caliper|pads)[FR]R$/.test(key)) return out.copy(right)
  if (d.accepts === 'plug') return alongN(d.n, out)
  return out.identity()
}
const lying: Partial<Record<Kind, [number, number, number]>> = {
  wheel: [0, 0, Math.PI / 2],
  disc: [0, 0, Math.PI / 2],
  caliper: [0, 0, Math.PI / 2],
  pads: [0, 0, Math.PI / 2],
  plug: [Math.PI / 2, 0, 0],
  piston: [Math.PI / 2, 0, 0],
  tbelt: [Math.PI / 2, 0, 0],
  belt: [Math.PI / 2, 0, 0],
  ratchet: [0, 0, Math.PI / 2],
  gun: [0, 0, Math.PI / 2],
  hammer: [Math.PI / 2, 0, 0],
  blower: [0, 0, Math.PI / 2],
}
const euler = new T.Euler()
export function lieQuat(p: Part, out = new T.Quaternion()) {
  const [x, y, z] = p.k === 'wheel' && p.fresh && p.still && p.y > 0.4 ? [0, 0, 0] : (lying[p.k] ?? [0, 0, 0])
  out.setFromEuler(euler.set(x, y, z))
  const spin = !p.still && !p.by && p.k !== 'cat' ? p.a * 0.6 : 0
  if (spin) out.premultiply(turnQ.setFromAxisAngle(tmp.set(1, 0, 0.4).normalize(), spin))
  return out.premultiply(turnQ.setFromAxisAngle(Yaxis, p.a))
}
// Fixed topology tube that only rewrites its vertices.
class Cable {
  mesh: T.Mesh
  private key = ''
  private pos: T.BufferAttribute
  private nor: T.BufferAttribute
  constructor(
    parent: T.Object3D,
    color: number,
    readonly r: number,
    readonly n = 14,
    readonly m = 7,
  ) {
    const g = new T.BufferGeometry(),
      index: number[] = []
    this.pos = new T.BufferAttribute(new Float32Array((n + 1) * m * 3), 3)
    this.nor = new T.BufferAttribute(new Float32Array((n + 1) * m * 3), 3)
    g.setAttribute('position', this.pos)
    g.setAttribute('normal', this.nor)
    for (let i = 0; i < n; i++)
      for (let j = 0; j < m; j++) {
        const a = i * m + j,
          b = i * m + ((j + 1) % m)
        index.push(a, b, a + m, b, b + m, a + m)
      }
    g.setIndex(index)
    this.mesh = solid(parent, g, new T.MeshStandardMaterial({ color, roughness: 0.6 }))
    this.mesh.frustumCulled = false
  }
  draw(a: T.Vector3, b: T.Vector3, c: T.Vector3, d: T.Vector3) {
    const key = [a, b, c, d].map((v) => v.x.toFixed(3) + v.y.toFixed(3) + v.z.toFixed(3)).join()
    if (key === this.key) return
    this.key = key
    const p = new T.Vector3(),
      t = new T.Vector3(),
      u = new T.Vector3(0, 0, 1),
      s = new T.Vector3(),
      w = new T.Vector3()
    for (let i = 0; i <= this.n; i++) {
      const f = i / this.n,
        g = 1 - f
      p.copy(a)
        .multiplyScalar(g * g * g)
        .addScaledVector(b, 3 * g * g * f)
        .addScaledVector(c, 3 * g * f * f)
        .addScaledVector(d, f * f * f)
      t.copy(b)
        .sub(a)
        .multiplyScalar(g * g)
        .addScaledVector(s.copy(c).sub(b), 2 * g * f)
        .addScaledVector(s.copy(d).sub(c), f * f)
        .normalize()
      s.copy(u).cross(t)
      if (s.lengthSq() < 0.001) s.set(1, 0, 0)
      s.normalize()
      u.copy(t).cross(s).normalize()
      for (let j = 0; j < this.m; j++) {
        const q = (j / this.m) * Math.PI * 2
        w.copy(s).multiplyScalar(Math.cos(q)).addScaledVector(u, Math.sin(q))
        this.pos.setXYZ(i * this.m + j, p.x + w.x * this.r, p.y + w.y * this.r, p.z + w.z * this.r)
        this.nor.setXYZ(i * this.m + j, w.x, w.y, w.z)
      }
    }
    this.pos.needsUpdate = this.nor.needsUpdate = true
  }
}
export type Piece = { mesh: T.Mesh; id: string; kind: Kind; pos: T.Vector3; rot: T.Quaternion; home: string }
// Where held things are, given by the player code.
export type Hold = { pos: T.Vector3; rot: T.Quaternion; rate: number }
// Accessories share the chassis transform during repairs and the drive.
function accessories(car: T.Group) {
  const wing = new T.Group(),
    glow = new T.Group(),
    tips = new T.Group(),
    motor = new T.Group()
  car.add(wing, glow, tips, motor)
  const graphite = new T.MeshStandardMaterial({ color: 0x293142, roughness: 0.34 })
  const alloy = new T.MeshStandardMaterial({ color: 0xd9dfe3, metalness: 0.48 })
  const orange = new T.MeshStandardMaterial({ color: 0xf64719 })
  const bright = new T.MeshBasicMaterial({ color: 0x37ffec })
  function bar(
    parent: T.Group,
    material: T.Material,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
  ) {
    const mesh = new T.Mesh(new T.BoxGeometry(w, h, d), material)
    mesh.position.set(x, y, z)
    parent.add(mesh)
    return mesh
  }
  bar(wing, graphite, 0, 1.22, -1.99, 1.92, 0.075, 0.34).rotation.x = -0.18
  bar(wing, orange, 0, 1.2, -2.15, 1.93, 0.04, 0.04)
  bar(motor, orange, 0, 0.324, 0, 0.278, 0.082, 0.56)
  for (let i = -2; i <= 2; i++) bar(motor, alloy, 0, 0.372, 0.091 * i, 0.16, 0.012, 0.037)
  for (const k of [-1, 1]) {
    bar(wing, graphite, k * 0.54, 0.98, -1.95, 0.08, 0.49, 0.15).rotation.x = -0.22
    bar(wing, orange, k * 0.94, 1.21, -1.97, 0.048, 0.21, 0.47)
    bar(glow, bright, k * 0.91, 0.195, 0, 0.045, 0.04, 2.45)
    const light = new T.PointLight(0x1fffe8, 3, 1.7)
    light.position.set(k * 0.86, 0.16, 0)
    glow.add(light)
    for (let i = 0; i < 2; i++) {
      const pipe = new T.Mesh(new T.CylinderGeometry(0.062, 0.064, 0.46, 12, 1, true), alloy)
      pipe.position.set(k * (0.435 + i * 0.13), 0.24, -2.14)
      pipe.rotation.x = Math.PI / 2
      tips.add(pipe)
    }
  }
  return { wing, glow, tips, motor }
}
export class Rig {
  garage: Garage
  car = new T.Group()
  private extras = accessories(this.car)
  body!: Body
  paintwork?: Paintwork
  brushColor = 0
  private bristles = new T.Mesh(new T.BoxGeometry(0.086, 0.026, 0.038), new T.MeshStandardMaterial())
  private lamp = new T.SpotLight(0xffeab8, 0, 7, 0.36, 0.6, 1.6)
  private tail: T.Mesh
  private port: T.Mesh
  engines: Record<string, { root: T.Group; block: T.Mesh; cam?: T.Mesh; swing: T.Vector2; v: T.Vector2 }> = {}
  pieces = new Map<string, Piece>()
  mats: Record<'clean' | 'used' | 'worn' | 'hot' | 'ghost' | 'scan', ClayMat>
  hot = '' // target id that glows
  ghostKey = ''
  scan: string[] = []
  xray = false
  frozen = false // the cutscene moves things itself
  wild = new Set<string>() // pieces the cutscene throws around
  gone = new Set<string>() // slots whose bolts flew away
  private stamp = ''
  private bolts: T.InstancedMesh
  private ghost: T.Mesh
  private scans: T.Mesh[] = []
  private cables: Record<string, { cable: Cable; end: T.Mesh; pos: T.Vector3; rot: T.Quaternion }> = {}
  private puddles: T.Mesh[] = []
  private nudge = new Map<string, number>()
  private binned = new Map<string, number>()
  constructor(readonly w: World) {
    this.garage = buildGarage(w)
    w.scene.add(this.car)
    this.mats = {
      clean: clayMaterial(),
      used: clayMaterial({ grime: 0.22 }),
      worn: clayMaterial({ grime: 0.85 }),
      hot: clayMaterial(),
      ghost: clayMaterial({ ghost: true }),
      scan: clayMaterial({ ghost: true }),
    }
    this.mats.scan.depthTest = false
    this.mats.scan.opacity = 0.75
    this.port = solid(
      this.car,
      clay((c) => {
        c.box(0x18313d, 0, 0, -0.065, 0.153, 0.104, 0.13)
        c.box(0x33ffdc, 0, 0, 0, 0.13, 0.09, 0.012, { glow: 1.2 })
        c.box(0x0c1823, 0, 0, 0.005, 0.103, 0.064, 0.014)
      }),
      this.mats.clean,
    )
    this.port.position.set(...sockets.port.p)
    this.tail = solid(
      w.scene,
      clay((c) => {
        c.pipe(
          0xe99342,
          [
            [0, 0, 0],
            [-0.104, 0.003, 0.05],
            [-0.085, 0.005, 0.16],
            [0, 0.015, 0.2],
          ],
          0.022,
          { rough: 1 },
        )
        c.ball(0xffe3ba, 0, 0.015, 0.2, 0.047)
      }),
      this.mats.clean,
    )
    this.tail.position.set(-0.163, -0.015, 0.017)
    this.bristles.position.z = -0.185
    this.lamp.position.z = -0.138
    this.lamp.target.position.set(0, 0, -1)
    const boltMat = clayMaterial()
    this.bolts = new T.InstancedMesh(shape('bolt'), boltMat, boltIds.length)
    this.bolts.castShadow = true
    this.bolts.frustumCulled = false
    w.scene.add(this.bolts)
    this.ghost = solid(w.scene, shape('disc'), this.mats.ghost, false)
    this.ghost.visible = false
    this.ghost.renderOrder = 20
    for (let i = 0; i < 6; i++) {
      const m = new T.Mesh(
        new T.CircleGeometry(1, 40),
        new T.MeshStandardMaterial({
          color: 0x0c0a08,
          roughness: 0.04,
          metalness: 0.3,
          transparent: true,
          opacity: 0.9,
          polygonOffset: true,
          polygonOffsetFactor: -3,
        }),
      )
      m.rotation.x = -Math.PI / 2
      m.receiveShadow = true
      m.visible = false
      w.scene.add(m)
      this.puddles.push(m)
    }
    for (const id of leadIds) {
      if (id === 'hook') continue
      const l = leads[id],
        fat = /^(top|bot)/.test(id),
        cable = new Cable(
          this.car,
          id === 'black' ? 0x2a2d33 : l.color,
          fat ? 0.024 : l.family === 'spark' ? 0.0075 : l.family === 'batt' ? 0.011 : 0.01,
        ),
        mat = clayMaterial()
      if (!fat) mat.color.setHex(id === 'black' ? 0x3a3f47 : l.color)
      const end = solid(
        this.car,
        shape(fat ? 'hoseend' : l.family === 'batt' ? 'clamp' : l.family === 'spark' ? 'boot' : 'plughead'),
        mat,
      )
      this.cables[id] = { cable, end, pos: new T.Vector3(...l.rest), rot: new T.Quaternion() }
      if (id === 'scanner') end.scale.setScalar(2)
    }
    solid(this.garage.hook, shape('hook'), this.mats.clean)
    this.garage.hook.userData.sway = 0
  }
  // Swap in the next car.
  load(s: State) {
    const stamp = s.n + '/' + s.car.seed
    if (stamp === this.stamp) return
    this.stamp = stamp
    this.gone.clear()
    this.wild.clear()
    if (this.body) {
      this.car.remove(this.body.root)
      this.body.root.traverse((o) => {
        if (!(o instanceof T.Mesh)) return
        o.geometry.dispose()
        for (const m of [o.material].flat()) {
          m.map?.dispose()
          m.dispose()
        }
      })
    }
    for (const p of this.pieces.values()) p.mesh.removeFromParent()
    this.pieces.clear()
    this.binned.clear()
    this.nudge.clear()
    for (const e of Object.values(this.engines)) e.root.removeFromParent()
    this.engines = {}
    this.body = carBody(s.car.style, s.car.paint, plates[s.car.seed % plates.length])
    this.paintwork = new Paintwork(this.body)
    this.car.add(this.body.root)
    this.car.position.set(0, 0, 0)
    this.car.rotation.set(0, 0, 0)
    for (const id of ['a', 'b']) {
      if (!s.parts[id]) continue
      const root = new T.Group()
      const swap = !!s.parts.b,
        block = solid(
          root,
          shape(id === 'b' ? 'block' : swap ? 'dead' : 'whole'),
          id === 'b' ? this.mats.clean : swap ? this.mats.worn : this.mats.used,
        )
      const cam = id === 'b' ? solid(root, shape('camwheel'), this.mats.clean) : undefined
      cam?.position.set(0, 0.24, 0.315)
      this.engines[id] = { root, block, cam, swing: new T.Vector2(), v: new T.Vector2() }
    }
  }
  // Short push that makes a part jump when something clicks into it.
  bump(id: string, amount = 1) {
    this.nudge.set(id, amount)
  }
  private place(o: T.Object3D, parent: T.Object3D) {
    if (o.parent === parent) return
    if (o.parent) parent.attach(o)
    else parent.add(o)
  }
  update(s: State, dt: number, t: number, holds: Map<string, Hold>, turnsOf: Record<string, number>) {
    const { car } = this
    this.w.camera.updateMatrixWorld()
    if (!this.frozen) {
      car.position.y = s.lift
      this.body.hood.rotation.x = -hoodAngle(s.hood)
    }
    const { wing, glow, tips, motor } = this.extras
    wing.visible = s.mods.wing
    glow.visible = s.mods.neon
    tips.visible = s.mods.exhaust
    const engine = this.engines[s.mods.motor]
    motor.visible = !!engine
    if (engine && motor.parent !== engine.root) engine.root.add(motor)
    if (!engine) motor.removeFromParent()
    if (s.phase === 'work' && s.mods.spill && Math.random() < dt * 5)
      this.w.fx.burst('smoke', 0, s.lift + 1, 1.5, { n: 2, size: 0.42, color: 0x613735, life: 1.6, speed: 1 })
    this.garage.update(s, dt, t, turnsOf)
    this.paintwork?.draw(s.paintwork)
    this.port.visible = s.phase === 'work'
    // Engines
    for (const [id, e] of Object.entries(this.engines)) {
      if (this.frozen && s.parts[id].at === 'engine') continue
      const p = s.parts[id],
        inCar = p.at === 'engine'
      this.place(e.root, inCar ? car : this.w.scene)
      if (inCar) tmp.set(...bay)
      else tmp.set(p.x, p.y, p.z)
      const far = e.root.position.distanceTo(tmp),
        dx = tmp.x - e.root.position.x
      e.root.position.lerp(tmp, far > 1.5 ? 1 : 1 - Math.exp(-dt * 20))
      // Pendulum on the chain
      const free = !p.at
      e.v.x += (-e.swing.x * 26 + (free ? dx * 34 : 0)) * dt
      e.v.multiplyScalar(Math.exp(-dt * (free ? 1.6 : 14)))
      e.swing.x += e.v.x * dt
      e.root.rotation.set(0, free ? Math.sin(t * 0.8) * 0.02 : 0, e.swing.x * 0.5)
      if (e.cam) {
        e.cam.visible = filled(s, id + '.head')
        e.cam.rotation.z = -(s.cam[id as 'a'] ?? 0)
      }
      this.garage.hook.userData.sway =
        s.load === id ? e.swing.x * 0.3 : (this.garage.hook.userData.sway as number) * 0.98
    }
    car.updateMatrixWorld()
    for (const e of Object.values(this.engines)) e.root.updateMatrixWorld()
    // Parts
    for (const [id, p] of Object.entries(s.parts)) {
      if (p.k === 'block') continue
      let q = this.pieces.get(id)
      if (!q) {
        q = {
          mesh: solid(this.w.scene, shape(p.k === 'wheel' && p.bad ? 'flat' : p.k), this.mats.clean),
          id,
          kind: p.k,
          pos: new T.Vector3(p.x, p.y, p.z),
          rot: lieQuat(p),
          home: '',
        }
        q.mesh.position.copy(q.pos)
        q.mesh.quaternion.copy(q.rot)
        if (p.k === 'cat') q.mesh.add(this.tail)
        if (p.k === 'lamp') q.mesh.add(this.lamp, this.lamp.target)
        if (p.k === 'brush') q.mesh.add(this.bristles)
        this.pieces.set(id, q)
      }
      if (this.frozen && ((p.at && p.at !== 'bin') || this.wild.has(id))) continue
      const { mesh } = q,
        d = slots[p.at]
      mesh.geometry = shape(p.k === 'wheel' && p.bad ? 'flat' : p.k)
      const key = 'p:' + id
      if (
        this.hot === key ||
        (p.k === 'plug' && this.hot === `b:${p.at}:0`) ||
        (p.k === 'filter' && this.hot === `b:${p.at}:0`)
      ) {
        this.mats.hot.userData.grime.value = p.bad ? 0.85 : p.fresh || p.at.startsWith('b.') ? 0 : 0.22
        mesh.material = this.mats.hot
      } else
        mesh.material = p.bad
          ? this.mats.worn
          : p.fresh || kinds[p.k].tool || kinds[p.k].prop || id.startsWith('b-')
            ? this.mats.clean
            : this.mats.used
      let rate = 20
      if (p.at === 'bin') {
        const since = this.binned.get(id) ?? t
        this.binned.set(id, since)
        q.pos.set((furniture.bin[0] + furniture.bin[2]) / 2, 0.32, (furniture.bin[1] + furniture.bin[3]) / 2)
        rate = 9
        this.place(mesh, this.w.scene)
      } else if (d) {
        this.place(mesh, d.engine ? this.engines[engineOf(p.at)].root : car)
        q.pos.set(...d.p)
        slotQuat(p.at, q.rot)
        if (d.bolts.length && (d.cls === 'plug' || d.hand)) {
          const v = Math.min(1, s.bolts[p.at + ':0'] ?? 0)
          q.pos.addScaledVector(tmp.set(...d.n), (1 - v) * (d.hand ? 0.03 : 0.024))
          q.rot.multiply(turnQ.setFromAxisAngle(Yaxis, (d.hand ? 1 : -1) * v * 12.566))
        }
      } else {
        this.place(mesh, this.w.scene)
        const h = holds.get(id)
        if (h) {
          q.pos.copy(h.pos)
          q.rot.copy(h.rot)
          rate = h.rate
        } else if (!p.by) {
          q.pos.set(p.x, p.y, p.z)
          lieQuat(p, q.rot)
          rate = p.still ? 16 : 30
        }
      }
      const k =
        q.home === p.at + p.by && mesh.position.distanceToSquared(q.pos) > 9 ? 1 : 1 - Math.exp(-dt * rate)
      if (q.home !== p.at + p.by) q.home = p.at + p.by
      mesh.position.lerp(q.pos, k)
      mesh.quaternion.slerp(q.rot, k)
      if (p.k === 'lamp') this.lamp.intensity = p.lit && !s.crew[p.by]?.belt.includes(id) ? 14 : 0
      if (p.k === 'brush') this.bristles.material.color.setHex(swatches[this.brushColor] ?? s.car.paint)
      if (p.k === 'cat') {
        const happy = s.t - (p.played ?? -3) < 1.6
        this.tail.rotation.y = Math.sin(t * (happy ? 12 : 1.5)) * (happy ? 0.5 : 0.25)
        mesh.scale.y = 1 + Math.sin(t * (happy ? 16 : 2.2)) * 0.035
      }
      const n = this.nudge.get(id)
      if (n) {
        const left = n - dt * 5
        if (left <= 0) {
          this.nudge.delete(id)
          mesh.scale.setScalar(1)
        } else {
          this.nudge.set(id, left)
          mesh.scale.setScalar(1 + Math.sin(left * Math.PI) * 0.07)
        }
      }
    }
    this.fasten(s)
    if (!this.frozen) this.wire(s, dt, holds)
    // Hook
    const { hook } = this.garage,
      hh = holds.get('hook')
    if (hh) hook.position.lerp(hh.pos, 1 - Math.exp(-dt * 25))
    else
      hook.position.lerp(tmp.set(s.u + (hook.userData.sway as number), s.hook, 1.3), 1 - Math.exp(-dt * 22))
    // Ghost
    const g = slots[this.ghostKey]
    this.ghost.visible = !!g?.accepts && !this.frozen
    if (g?.accepts) {
      this.ghost.geometry = shape(g.accepts)
      this.place(this.ghost, g.engine ? this.engines[engineOf(this.ghostKey)].root : car)
      this.ghost.position.set(...g.p)
      slotQuat(this.ghostKey, this.ghost.quaternion)
      this.ghost.scale.setScalar(1.01)
      this.mats.ghost.opacity = 0.42 + Math.sin(t * 6) * 0.14
    }
    // Goggles
    let n = 0
    if (this.xray)
      for (const id of this.scan) {
        const m = (this.scans[n] ??= solid(this.w.scene, shape('disc'), this.mats.scan, false)),
          at = id.startsWith('b:') ? splitBolt(id.slice(2)) : undefined
        if (at) {
          const [key, i] = at,
            b = slots[key].bolts[i]
          m.geometry = shape('bolt')
          m4.compose(tmp.set(...b.p), alongN(b.n), one)
          if (slots[key].engine) m4.premultiply(this.engines[engineOf(key)].root.matrixWorld)
          else m4.premultiply(car.matrixWorld)
          m4.decompose(m.position, m.quaternion, m.scale)
          m.scale.setScalar(1.9)
        } else if (s.parts[id]?.k === 'block') {
          m.geometry = shape('dead')
          this.engines[id].root.matrixWorld.decompose(m.position, m.quaternion, m.scale)
        } else {
          const q = this.pieces.get(id)
          if (!q) continue
          m.geometry = q.mesh.geometry
          q.mesh.updateWorldMatrix(true, false)
          q.mesh.matrixWorld.decompose(m.position, m.quaternion, m.scale)
        }
        m.renderOrder = 30
        m.visible = true
        n++
      }
    for (; n < this.scans.length; n++) this.scans[n].visible = false
    this.puddles.forEach((m, i) => {
      const p = s.puddles[i]
      m.visible = !!p
      if (!p) return
      const mat = m.material as T.MeshStandardMaterial
      mat.color.setHex(p.k === 'oil' ? 0x0b0908 : 0x4fd06a)
      mat.opacity = p.k === 'oil' ? 0.92 : 0.6
      m.position.set(p.x, 0.008 + i * 0.0006, p.z)
      m.scale.set(p.r, p.r * (0.82 + ((i * 37) % 10) / 40), 1)
      m.rotation.z = i * 1.3
    })
  }
  private fasten(s: State) {
    const c = new T.Color()
    boltIds.forEach((id, i) => {
      const [key, k] = splitBolt(id),
        d = slots[key],
        v = s.bolts[id] ?? 0
      if (
        d.cls === 'plug' ||
        d.hand ||
        this.gone.has(key) ||
        !exists(s, key) ||
        sealed(key) ||
        !filled(s, key) ||
        (key === 'engine' && !partAt(s, 'engine'))
      ) {
        this.bolts.setMatrixAt(i, m4.makeScale(0, 0, 0))
        return
      }
      const b = d.bolts[k],
        out = (1 - Math.min(1, v)) * 0.034
      alongN(b.n, turnQ)
      const spin = new T.Quaternion().setFromAxisAngle(Yaxis, -v * 12.566)
      m4.compose(
        tmp.set(...b.p).addScaledVector(new T.Vector3(...b.n), v === broken ? -0.006 : out),
        turnQ.multiply(spin),
        one,
      )
      m4.premultiply(d.engine ? this.engines[engineOf(key)].root.matrixWorld : this.car.matrixWorld)
      this.bolts.setMatrixAt(i, m4)
      const hot = this.hot === 'b:' + id
      this.bolts.setColorAt(
        i,
        v === broken ? c.setHex(0xff5a4a) : hot ? c.setRGB(3.2, 2.1, 0.7) : c.setHex(0xffffff),
      )
    })
    this.bolts.instanceMatrix.needsUpdate = true
    if (this.bolts.instanceColor) this.bolts.instanceColor.needsUpdate = true
  }
  private wire(s: State, dt: number, holds: Map<string, Hold>) {
    const inv = this.car.matrixWorld.clone().invert(),
      n = new T.Vector3()
    for (const id in this.cables) {
      const q = this.cables[id],
        l = s.leads[id],
        def = leads[id],
        k = sockets[l.at],
        h = holds.get(id)
      if (id === 'scanner') {
        q.end.visible = q.cable.mesh.visible = s.phase === 'work'
        if (!q.end.visible) continue
      }
      if (h) {
        tmp.copy(h.pos).applyMatrix4(inv)
        n.set(0, 1, 0).applyQuaternion(h.rot)
      } else if (k) {
        n.set(...k.n).normalize()
        tmp.set(...k.p)
        if (k.engine) tmp.add(this.engines[l.at[0]].root.position)
      } else {
        tmp.set(...def.rest)
        if (id === 'scanner') tmp.y -= s.lift
        n.set(0.1, 0.5, 0.8).normalize()
      }
      q.pos.lerp(tmp, 1 - Math.exp(-dt * (h ? 30 : 16)))
      q.rot.slerp(turnQ.setFromUnitVectors(Yaxis, n), 1 - Math.exp(-dt * 16))
      q.end.position.copy(q.pos)
      q.end.quaternion.copy(q.rot)
      const hot = this.hot === 'l:' + id
      ;(q.end.material as ClayMat).userData.glow.value.setRGB(hot ? 1.6 : 0, hot ? 1.0 : 0, hot ? 0.3 : 0)
      const root = new T.Vector3(...def.root),
        spark = def.family === 'spark',
        lift = /^(top|bot)/.test(id) ? 0.05 : spark ? 0.015 : 0.05,
        up = new T.Vector3(0, 1, 0).applyQuaternion(q.rot)
      if (id === 'scanner') {
        root.y -= s.lift
        const parked = !l.at && !l.by
        q.cable.draw(
          root,
          root.clone().add(new T.Vector3(0.32, 0.11, 0.12)),
          q.pos.clone().add(new T.Vector3(0, parked ? 0.08 : -0.54, 0.23)),
          q.pos,
        )
        continue
      }
      q.cable.draw(
        root,
        root.clone().add(new T.Vector3(0, lift, 0)),
        q.pos.clone().addScaledVector(up, spark ? 0.04 : lift + 0.04),
        q.pos.clone().addScaledVector(up, 0.018),
      )
    }
  }
  // Paint the glow of hot parts once per frame.
  pulse(t: number) {
    const k = 0.75 + Math.sin(t * 8) * 0.25
    this.mats.hot.userData.glow.value.setRGB(1.5 * k, 0.95 * k, 0.25 * k)
    this.mats.scan.userData.glow.value.setRGB(2, 0.2, 0.1)
  }
}
