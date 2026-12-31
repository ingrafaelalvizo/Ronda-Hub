import * as T from 'three'
import type { World } from '../common/stage'
import { Hand } from './hands'
import type { Person } from './people'
import type { View, PatientView } from './sim'
import { local } from './map'
import {
  roles,
  staff,
  shiftBoard,
  targets,
  spotsFor,
  kit,
  trays,
  type Target,
  type Role,
  type Duty,
  type Instrument,
} from './shift'

const colors = [0xe94261, 0xfe927f, 0xb64a75, 0xffb671]
const vec = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z)
const anchors: Record<Target, [Parameters<Person['bone']>[0], number, number, number]> = {
  eyeL: ['head', 0.058, 0.145, 0.165],
  eyeR: ['head', -0.058, 0.145, 0.165],
  armL: ['armL', 0.023, -0.175, 0.052],
  armR: ['armR', -0.023, -0.175, 0.052],
  legL: ['legL', 0, -0.22, 0.078],
  legR: ['legR', 0, -0.22, 0.078],
  head: ['head', 0, 0.047, 0.175],
  chest: ['chest', 0, 0.16, 0.16],
  heart: ['chest', 0.071, 0.058, 0.15],
  lung: ['chest', -0.071, 0.058, 0.15],
  kidney: ['spine', -0.073, 0.035, 0.15],
  stomach: ['spine', 0.073, 0.035, 0.15],
}
export class Clinic {
  tool: Instrument = 'grab'
  private hand: Hand
  private globe = new T.SphereGeometry(1, 16, 12)
  private boneImage = new T.MeshBasicMaterial({
    color: 0xaeffff,
    depthTest: false,
    depthWrite: false,
    transparent: true,
    opacity: 0.9,
  })
  private filmPlate = new T.MeshBasicMaterial({
    color: 0x082f58,
    depthTest: false,
    depthWrite: false,
    transparent: true,
    opacity: 0.67,
  })
  private box = new T.BoxGeometry(1, 1, 1)
  private paints = new Map<number, T.MeshStandardMaterial>()
  private current?: Person
  private board = document.createElement('canvas')
  private texture = new T.CanvasTexture(this.board)
  private signature = ''
  private patients = new WeakMap<Person, { key: string; items: T.Object3D[] }>()
  private tip = vec()
  private mx = 0
  private my = 0
  private nearest = -1
  private last = -10
  private held: T.Mesh
  private prop: T.Mesh
  private saw: T.Mesh
  private chair: T.Group
  private boardMesh: T.Mesh
  constructor(
    private w: World,
    material: T.Material,
  ) {
    this.hand = new Hand(w.scene, material)
    this.hand.wear(0x077e86)
    this.held = this.shape(this.hand.root, 0xff6570, 0.044, 0.06, 0.04)
    this.held.position.set(-0.025, 0.136, -0.125)
    this.saw = this.shape(this.hand.root, 0xb8dde0, 0.045, 0.008, 0.19, true)
    this.saw.position.set(-0.032, 0.15, -0.126)
    this.saw.rotation.x = 0.65
    for (let i = 0; i < 8; i++) {
      const tooth = this.shape(this.saw, 0xf1fafa, 0.2, 0.8, 0.056, true)
      tooth.position.set(-0.52, 0, i * 0.114 - 0.4)
      tooth.rotation.y = 0.6
    }
    this.prop = this.shape(w.scene, 0x6dd289, 0.028, 0.075, 0.03)
    this.chair = new T.Group()
    w.scene.add(this.chair)
    this.shape(this.chair, 0x156d77, 0.14, 0.9, 0.54, true).position.set(-0.18, 0.34, 0)
    this.shape(this.chair, 0x72c9c3, 0.16, 0.3, 0.53, true).position.set(-0.18, 0.72, 0)
    for (const sign of [-1, 1])
      this.shape(this.chair, 0x22546a, 0.55, 0.066, 0.075, true).position.set(0.12, 0.18, 0.337 * sign)
    this.board.width = 768
    this.board.height = 512
    this.texture.colorSpace = T.SRGBColorSpace
    this.boardMesh = new T.Mesh(
      new T.PlaneGeometry(2.12, 1.41),
      new T.MeshBasicMaterial({ map: this.texture, toneMapped: false }),
    )
    this.boardMesh.rotation.y = -Math.PI / 2
    this.boardMesh.position.set(shiftBoard.x, 1.56, shiftBoard.z)
    w.scene.add(this.boardMesh)
    w.canvas.parentElement?.addEventListener(
      'pointermove',
      (e) => {
        const r = w.canvas.getBoundingClientRect()
        this.mx = ((e.clientX - r.left) / r.width) * 2 - 1
        this.my = 1 - ((e.clientY - r.top) / r.height) * 2
      },
      { signal: w.controller.signal },
    )
  }
  private paint(color: number) {
    let m = this.paints.get(color)
    if (!m) {
      m = new T.MeshStandardMaterial({ color, roughness: 0.49 })
      this.paints.set(color, m)
    }
    return m
  }
  private shape(parent: T.Object3D, color: number, x: number, y: number, z: number, square = false) {
    const mesh = new T.Mesh(square ? this.box : this.globe, this.paint(color))
    mesh.scale.set(x, y, z)
    parent.add(mesh)
    return mesh
  }
  private write(v: View) {
    const key = v.crew.map((c) => c.name + c.duty.role).join(',')
    if (this.signature === key) return
    this.signature = key
    const c = this.board.getContext('2d')!
    c.fillStyle = '#23505e'
    c.fillRect(0, 0, 768, 512)
    c.fillStyle = '#fafaf4'
    c.fillRect(12, 12, 744, 488)
    c.fillStyle = '#14596a'
    c.font = 'bold 33px sans-serif'
    c.fillText('+   CODE BLUE    /    Shift board', 38, 68)
    roles.forEach((r, i) => {
      c.fillStyle = staff[r][3]
      c.font = 'bold 26px sans-serif'
      c.fillText(staff[r][0], 42, 136 + i * 89)
      const team = v.crew.filter((q) => q.duty.role === r)
      for (let j = 0; j < 2; j++) {
        c.fillStyle = team[j] ? '#144154' : '#869b9c'
        c.fillText(team[j]?.name ?? 'Open', 290 + 212 * j, 136 + i * 89, 195)
      }
      c.fillStyle = '#b6d5d6'
      c.fillRect(40, 164 + i * 89, 678, 2)
    })
    c.fillStyle = '#187684'
    c.font = 'bold 22px sans-serif'
    c.fillText('E   Change role here       /       T   Open from anywhere', 42, 473)
    this.texture.needsUpdate = true
  }
  reset(role: Role | '') {
    this.tool = role ? (trays[role][0] ?? 'grab') : 'grab'
    this.nearest = -1
  }
  decorate(person: Person, p: PatientView, v: View) {
    const a = p.chart
    if (!a) return
    if (a.owner === this.w.id) this.current = person
    const age = v.t - a.when
    const sideEffect = age < 6 ? a.effect : -1
    person.bone('head').scale.setScalar(sideEffect === 1 ? 1.48 : 1)
    for (const foot of ['footL', 'footR'] as const)
      person.bone(foot).scale.setScalar(sideEffect === 3 ? 0.38 : 1)
    if (sideEffect === 4 && !this.w.props.reducedMotion)
      person.root.position.y += Math.max(0, Math.sin(v.t * 9)) * 0.08
    if ((a.action === 'punch' || a.action === 'mallet') && age < 0.28 && !this.w.props.reducedMotion)
      person.root.position.x += Math.sin(age * 42) * 0.04
    for (const bone of ['armL', 'armR', 'legL', 'legR'] as const)
      person.bone(bone).scale.setScalar(a.missing.includes(bone) ? 0.001 : 1)
    const showOrgans = this.current === person && !v.run && ['grab', 'spare', 'patch'].includes(this.tool)
    const scan = this.current === person && a.action === 'scan' && age < 3.5 && !v.run
    const key = [
      a.missing,
      a.custom,
      a.bruises,
      a.patches,
      a.mess,
      showOrgans,
      sideEffect,
      scan && a.part,
    ].join('|')
    const prev = this.patients.get(person)
    if (prev?.key === key) return
    prev?.items.forEach((m) => m.removeFromParent())
    const items: T.Object3D[] = []
    this.patients.set(person, { key, items })
    const attach = (k: Target, color: number, x: number, y: number, z: number, square = false) => {
      const [name, dx, dy, dz] = anchors[k],
        m = this.shape(person.bone(name), color, x, y, z, square)
      m.position.set(dx, dy, dz)
      items.push(m)
      return m
    }
    if (scan && !a.missing.includes(a.part)) {
      const arm = a.part === 'armL' || a.part === 'armR'
      const [bone] = anchors[a.part]
      const length = arm ? 0.24 : 0.35
      const image = this.boneImage
      const draw = (key: typeof bone, len: number) => {
        const film = new T.Mesh(this.box, this.filmPlate)
        film.scale.set(0.16, len + 0.08, 0.024)
        film.position.y = -len / 2
        film.renderOrder = 201
        person.bone(key).add(film)
        items.push(film)
        const shaft = new T.Mesh(this.globe, image)
        shaft.scale.set(0.13, 0.42, 0.9)
        shaft.renderOrder = 202
        film.add(shaft)
        for (const sign of [-1, 1]) {
          const end = new T.Mesh(this.globe, image)
          end.scale.set(0.23, 0.085, 1)
          end.position.y = sign * 0.36
          end.renderOrder = 202
          film.add(end)
        }
      }
      draw(bone, length)
      draw(arm ? (a.part === 'armL' ? 'foreL' : 'foreR') : a.part === 'legL' ? 'shinL' : 'shinR', length)
    }
    for (const k of a.bruises) {
      const spot = attach(k, 0x794384, 0.053, 0.043, 0.02)
      if (k === 'head') spot.position.x = 0.07
    }
    for (const k of a.patches) attach(k, 0xffc780, 0.09, 0.044, 0.02, true).rotation.z = 0.4
    if (a.mess) {
      for (let i = 0; i < 7; i++) {
        const m = attach('chest', 0x79b835, 0.027, 0.06, 0.025)
        m.position.set(0.047 * Math.sin(i * 1.9), 0.14 - i * 0.045, 0.129)
      }
    }
    for (const k of ['eyeL', 'eyeR'] as const) {
      if (a.missing.includes(k)) attach(k, 0x284b5b, 0.054, 0.056, 0.029)
      else if (a.custom.includes(k)) {
        attach(k, 0x14e4e1, 0.04, 0.046, 0.022)
        attach(k, 0x06395a, 0.02, 0.027, 0.012).position.z += 0.017
      }
    }
    for (const k of a.custom)
      if (k.startsWith('arm') || k.startsWith('leg')) attach(k, 0x29c2cb, 0.075, 0.15, 0.07)
    if (showOrgans) {
      targets.slice(6, 10).forEach((k, i) => {
        const m = attach(
          k,
          a.missing.includes(k) ? 0x213746 : a.custom.includes(k) ? 0x20bdad : colors[i],
          0.056,
          0.072,
          0.038,
        )
        if (a.missing.includes(k)) return
        m.rotation.z = i % 2 ? 0.32 : -0.31
        this.shape(m, 0xffc196, 0.34, 0.57, 0.44).position.set(0.28, 0.58, 0.42)
      })
    }
  }

  use(index = this.nearest) {
    const w = this.w,
      v = w.props.state as View,
      d = v.crew.find((c) => c.id === w.id)?.duty
    if (!d?.patient || index < 0 || w.props.paused || v.run) return
    this.last = performance.now()
    w.sfx('tap')
    w.send({ type: 'instrument', id: d.patient, key: this.tool, n: index })
  }
  frame(v: View, d: Duty | undefined, dt: number, t: number) {
    this.write(v)
    const w = this.w,
      cam = w.camera,
      person = this.current
    this.current = undefined
    this.hand.root.visible = this.chair.visible = this.prop.visible = false
    if (!d || v.run || v.over) return
    if (d.pharmacy || d.repair) {
      const body = v.me!.body
      cam.position.set(body.x, 1.57, body.z)
      cam.rotation.set(-0.24, body.yaw, 0, 'YXZ')
      cam.updateMatrixWorld()
      return
    }
    const p = v.patients.find((q) => q.id === d.patient)
    if (!person || !p?.chart) return
    const sit = p.pose === 'sit'
    const at = local(p, sit ? 1.48 : 1.03, 0)
    this.chair.visible = sit
    this.chair.position.set(p.x, 0.82, p.z)
    this.chair.rotation.y = p.yaw
    cam.position.set(at.x, sit ? 1.47 : 2.03, at.z)
    cam.lookAt(p.x, sit ? 1.02 : 0.99, p.z)
    const panelFraction = Math.min(0.29, 278 / w.canvas.clientWidth)
    const field = (2 * Math.atan(1.07 / ((1 - panelFraction * 2) * cam.aspect * 1.44)) * 180) / Math.PI
    cam.fov = sit ? 61 : Math.max(57, Math.min(110, field))
    cam.updateProjectionMatrix()
    cam.updateMatrixWorld()
    person.root.updateMatrixWorld(true)
    const centre = vec(p.x, 1.1, p.z)
    const depth = cam.position.distanceTo(centre)
    const resting = Math.abs(this.mx) > 1 - panelFraction * 2 || Math.abs(this.my) > 0.83
    const aim = vec(resting ? 0.27 : this.mx, resting ? -0.32 : this.my, 0)
      .unproject(cam)
      .sub(cam.position)
      .normalize()
    this.tip.copy(cam.position).addScaledVector(aim, depth - 0.24)
    const keys = spotsFor(this.tool)
    let best = resting ? 0 : 0.145
    this.nearest = -1
    const buttons = w.canvas.parentElement?.querySelectorAll<HTMLElement>('.cb-point')
    keys.forEach((key, i) => {
      const [bone, x, y, z] = anchors[key]
      const at = person.bone(bone).localToWorld(vec(x, y, z))
      if (p.chart!.missing.includes(key) && /^(arm|leg)/.test(key)) {
        at.y -= sit ? 0.08 : 0
      }
      const pos = at.clone().project(cam)
      const el = buttons?.[i]
      if (el) {
        el.style.left = (1 + pos.x) * 50 + '%'
        el.style.top = (1 - pos.y) * 50 + '%'
      }
      const dist = Math.hypot((pos.x - this.mx) * cam.aspect, pos.y - this.my)
      if (dist < best) {
        this.nearest = i
        this.tip.copy(at)
        best = dist
      }
    })
    const age = (performance.now() - this.last) / 1000
    const pressing = w.keys.has('Mouse0') || age < 0.25
    this.tip.lerp(cam.position, pressing ? 0.025 : 0.135)
    const turn = cam.quaternion
      .clone()
      .multiply(new T.Quaternion().setFromEuler(new T.Euler(-0.18, 0.35, 0.72)))
    this.hand.root.visible = true
    this.hand.hold(kit[this.tool][2])
    this.hand.place(this.tip, turn)
    this.held.visible = this.tool === 'grab' && p.chart.action === 'grab' && v.t - p.chart.when < 3
    this.saw.visible = this.tool === 'saw'
    this.prop.visible = this.tool === 'pill' && d.pill >= 0
    this.prop.position.copy(this.tip)
    this.prop.rotation.z = t
    if (p.chart.mess && v.t - p.chart.when < 1.1 && p.chart.action === 'pill' && dt > 0) {
      const mouth = person.bone('head').localToWorld(vec(0, 0.04, 0.15))
      w.fx.emit(mouth.x, mouth.y, mouth.z, {
        sprite: 'chip',
        color: [0x88d742, 0xe2e943],
        size: 0.04,
        n: 2,
        life: 0.53,
        dir: [0.6, 0.35, 0.5],
        speed: 1.3,
        gravity: 4,
        spread: 0.36,
      })
    }
  }
  dispose() {
    this.texture.dispose()
    this.globe.dispose()
    this.boneImage.dispose()
    this.filmPlate.dispose()
    this.box.dispose()
    for (const m of this.paints.values()) m.dispose()
    this.hand.wear(0)
  }
}
