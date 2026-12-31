// Client scene: camera, prediction, people, first person work and feedback.
import * as T from 'three'
import { Clinic } from './clinic'
import type { World } from '../common/stage'
import { Predictor, Timeline } from '../common/predict'
import { clamp, rng } from '../common/net'
import { Clay, clayMaterial, solid, type ClayMaterial } from './clay'
import { careLabel, clueKeys, meds, type Need } from './data'
import { Field, frameOf, type Frame } from './field'
import { ambulanceModel, build, stretcherModel, wheelchairModel, type Building } from './hospital'
import { clear, local, siteOf, sites, spots } from './map'
import { Person, forget, scaleOf, type Act, type Look, type Mood, type State } from './people'
import { Playthings } from './playthings'
import {
  advance,
  bit,
  clone,
  drift,
  major,
  pack as packHand,
  pendulum,
  rhythm,
  stepOf,
  tidy as tidyHand,
  zoneOf,
  type Op,
  type Sample,
} from './proc'
import { first, suits, type PatientView, type View } from './sim'
import { pack as packStep, tidy as tidyStep, walk, type Body, type Step } from './walk'

const nurseInk = 0xd95f92
export const inks = [0x2fa8b8, 0xf0803c, 0x8a6be0, 0x4fae5c, 0xe0567f, 0xe8b02c]
const css = (n: number) => '#' + n.toString(16).padStart(6, '0')
const turn = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
const ease = (k: number) => k * k * (3 - 2 * k)
type Spot = { x: number; z: number; yaw: number; speed: number }
type Actor = {
  person: Person
  key: string
  line: Timeline<Spot>
  at: Spot
  seen: number
  held?: T.Object3D
  heldKey?: string
  ride?: T.Mesh
  rideKind?: number
  cover?: T.Mesh
  sneeze: number
  kick: number
  foot: number
}
type Pop = { type: string; kind: string; x: number; z: number; text?: string; who?: string }
export type Ui = { panel: '' | 'board' | 'roles' | 'cases' }
export class Game {
  b: Building
  field: Field
  items: Playthings
  clinic: Clinic
  readonly eye = true
  yaw = Math.PI
  pitch = 0.2
  tool = 0
  breath = 1
  steady = false
  slip = { why: '', t: -9 }
  flash = { text: '', t: -9 }
  ui: Ui = { panel: '' }
  onUi?: () => void
  onTell?: (text: string) => void
  marks?: HTMLElement
  hideMarks = false
  hand = { x: 0.35, y: -0.45 }
  op?: Op // what the player sees, predicted when it is theirs
  k = 0 // 0 third person, 1 first person
  private seq = 0
  private pred = new Predictor<Body, Step>(walk, (b) => ({ ...b }), 1 / 60, ['x', 'z'])
  private work?: Predictor<Op, Sample>
  private workKey = ''
  private slips = 0
  private at = 0
  private state?: View
  private acc = 0
  private actors = new Map<string, Actor>()
  private skin: ClayMaterial
  private frameTo?: Frame
  private shot = { at: new T.Vector3(), turn: new T.Quaternion(), fov: 50 }
  private gauges = new Map<string, HTMLElement>()
  private ambulance: T.Group
  private lights: T.Mesh[] = []
  private beacon: T.Mesh
  private arrow: T.Mesh
  private rings: T.Mesh[] = []
  private models: Record<string, T.BufferGeometry> = {}
  private dark = 0
  private beat = 0
  private traces: { ctx: CanvasRenderingContext2D; tex: T.CanvasTexture; x: number; site: string }[] = []
  private relock = false
  private down = false
  private second = false
  private t = 0
  constructor(readonly w: World) {
    w.scene.fog = null
    w.sky(0x8fd3f7, 150, 45, { clouds: 0.5, horizon: 0xdff1f8 })
    w.relight(0.42, 0.86, 0.5)
    w.light.color.set(0xfff0d8)
    w.light.intensity = 2.1
    w.hemi.color.set(0xffffff)
    w.hemi.groundColor.set(0xf2e0c8)
    w.hemi.intensity = 1.65
    w.shadowRadius = 13
    w.focus = new T.Vector3(3, 0, 3)
    w.pointer = true
    w.look.vignette = 0.16
    w.look.aoRadius = 0.5
    w.look.bloom = 0.32
    this.b = build(w)
    this.skin = clayMaterial({ rim: 0.12 })
    this.field = new Field(w, this.b.material)
    this.clinic = new Clinic(w, this.b.material)
    this.items = new Playthings(w.scene, this.b.material)
    this.ambulance = w.group(w.scene, 40, 0, -60)
    solid(this.ambulance, ambulanceModel(), this.b.material)
    for (const s of [-1, 1]) {
      const m = new T.Mesh(
        new T.BoxGeometry(0.34, 0.2, 0.62),
        new T.MeshStandardMaterial({
          color: s < 0 ? 0x3f7dff : 0xff3d3d,
          emissive: s < 0 ? 0x3f7dff : 0xff3d3d,
        }),
      )
      m.position.set(-1.5, 2.2, s * 0.48)
      this.ambulance.add(m)
      this.lights.push(m)
    }
    const glow = (color: number, g: T.BufferGeometry) => {
      const m = new T.Mesh(
        g,
        new T.MeshBasicMaterial({
          color,
          transparent: true,
          opacity: 0.8,
          depthWrite: false,
          toneMapped: false,
        }),
      )
      m.visible = false
      m.renderOrder = 6
      w.scene.add(m)
      return m
    }
    const ring = new T.RingGeometry(0.82, 1, 48).rotateX(-Math.PI / 2)
    this.beacon = glow(0xffffff, ring)
    this.arrow = glow(0xffffff, new T.ConeGeometry(0.17, 0.3, 4).rotateX(Math.PI))
    for (let i = 0; i < 6; i++) this.rings.push(glow(0x36d6a0, ring.clone()))
    for (const s of this.b.screens) {
      const canvas = document.createElement('canvas')
      canvas.width = 192
      canvas.height = 128
      const ctx = canvas.getContext('2d')!,
        tex = new T.CanvasTexture(canvas)
      tex.colorSpace = T.SRGBColorSpace
      ctx.fillStyle = '#0b1a24'
      ctx.fillRect(0, 0, 192, 128)
      ;(s.mesh.material as T.MeshBasicMaterial).map = tex
      this.traces.push({ ctx, tex, x: 0, site: s.site })
    }
    // Browsers hide the system cursor while the player turns the ward camera.
    document.addEventListener(
      'pointerlockchange',
      () => w.canvas.classList.toggle('cb-looking', document.pointerLockElement === w.canvas),
      { signal: w.controller.signal },
    )
    w.onMove = (e) => {
      if (this.busy || document.pointerLockElement !== w.canvas) return
      this.yaw = turn(this.yaw - e.movementX * 0.0024)
      this.pitch = clamp(this.pitch + e.movementY * 0.0019, -0.55, this.eye ? 1.4 : 1.05)
    }
    w.onPointer = (_x, _y, phase, button) => {
      if (phase === 'down' && button === 0 && !this.run && this.duty?.patient) this.clinic.use()
      if (button === 0 && phase === 'down' && this.run && this.k > 0.55) this.tap = true
      if (phase === 'cancel') this.tap = false
    }
    // Chorded mouse buttons don't always fire separate pointer events.
    w.canvas.addEventListener(
      'mousedown',
      (e) => {
        if (!this.run || w.props.paused) return
        if (e.button === 0 && this.k > 0.55) this.tap = true
        w.keys.add('Mouse' + e.button)
      },
      { signal: w.controller.signal },
    )
    window.addEventListener(
      'mouseup',
      (e) => {
        if (this.run) w.keys.delete('Mouse' + e.button)
      },
      { signal: w.controller.signal },
    )
    w.onWheel = (d) => {
      if (this.busy) return
      if (this.view.items.some((it) => it.owner === w.id))
        this.items.distance = clamp(this.items.distance + d * 0.0008, 0.42, 0.88)
    }
    w.onKey = (k) => this.press(k)
    w.props.subscribe((e: Pop) => {
      if (e?.type === 'pop') this.pop(e)
    })
    w.audio.music('cozy', 0.5)
  }
  close() {
    for (const a of this.actors.values()) a.person.dispose()
    this.clinic.dispose()
    this.field.dispose()
    forget()
  }
  get view() {
    return this.w.props.state as View
  }
  get run() {
    return this.view.run
  }
  get aide() {
    const r = this.run
    return !!r && r.doc !== this.w.id
  }
  // The cursor is free while hands are busy or a panel is open.
  get busy() {
    return !!this.run || !!this.ui.panel || !!this.view.over || this.assigned
  }
  get duty() {
    return this.view?.crew?.find((c) => c.id === this.w.id)?.duty
  }
  get assigned() {
    const d = this.duty
    return !!this.view?.shift && (!d?.role || !!d.patient || !!d.pharmacy || !!d.repair)
  }
  private act(type: string, key = '') {
    this.w.send({ type, key, id: '', n: 0 })
  }
  open(panel: Ui['panel']) {
    this.ui.panel = panel
    this.onUi?.()
  }
  private press(k: string) {
    const v = this.view
    if (!v.me || v.over) return
    if (this.run) {
      if (k === 'KeyX') this.act('quit')
      if (/^Digit[1-5]$/.test(k) && this.run.op.kind === 'exam') this.pickTool(+k[5] - 1)
      if (k === 'KeyF') this.w.sfx('steam', undefined, { gain: 0.4 })
      return
    }
    if (v.shift) {
      if (k === 'KeyT') {
        this.open(this.ui.panel === 'roles' ? '' : 'roles')
        return
      }
      if (!this.duty?.role) return
      if (this.assigned && !this.ui.panel) {
        if (k === 'KeyX') this.act('quit')
        return
      }
      if (k === 'KeyB') {
        this.open(this.ui.panel === 'cases' ? '' : 'cases')
        return
      }
    }
    if (this.ui.panel) {
      if (k === 'KeyE' || k === 'KeyX') this.open('')
      return
    }
    const holding = v.items.some((it) => it.owner === this.w.id)
    if (holding || (k === 'KeyG' && v.me.grab >= 0)) {
      const key = !holding
        ? 'grab'
        : k === 'Mouse0'
          ? 'toss'
          : k === 'KeyQ'
            ? 'drop'
            : k === 'KeyG' || k === 'Mouse2' || k === 'KeyE'
              ? 'use'
              : ''
      if (key) this.w.send({ type: 'item', key, n: v.me.grab, x: this.pitch, z: this.items.distance })
      if (k !== 'Enter') return
    }
    if (k === 'KeyE' || k === 'KeyQ' || k === 'KeyB') {
      const p = v.me.prompts.find((q) => q.k === k[3])
      if (p) this.w.sfx('tap', undefined, { gain: 0.5 })
      this.act('use', k[3])
    }
    if (k === 'Enter' && v.phase === 'prep') this.act('open')
  }
  pickTool(n: number) {
    if (this.tool === n) return
    this.tool = n
    this.w.sfx('pick', undefined, { gain: 0.6 })
    this.onUi?.()
  }
  // ---- Server events ----
  private pop(e: Pop) {
    const w = this.w,
      at = { x: e.x, y: 1.2, z: e.z },
      burst = (sprite: 'star' | 'smoke' | 'chip' | 'glow', color: number | number[], n = 12, y = 1.6) =>
        w.fx.emit(e.x, y, e.z, {
          sprite,
          color,
          n,
          size: sprite === 'chip' ? 0.07 : 0.14,
          life: 0.9,
          speed: 1.9,
          spread: 0.8,
          dir: [0, 1, 0],
          gravity: sprite === 'chip' ? 5 : -0.4,
          drag: 1.6,
          add: sprite === 'star' ? 1 : 0,
          spin: 4,
        })
    switch (e.kind) {
      case 'whiteboard':
        return this.open('roles')
      case 'board':
        return this.open('board')
      case 'tell':
        w.sfx('error', undefined, { gain: 0.5 })
        return this.onTell?.(e.text ?? '')
      case 'slip':
        return
      case 'clue':
        w.sfx('star', undefined, { gain: 0.6 })
        return
      case 'pass':
        return w.sfx('snap', undefined, { gain: 0.7 })
      case 'throw':
        return w.sfx('whoosh', at, { gain: 0.6, range: 10 })
      case 'bounce':
        return w.sfx('thud', at, { gain: 0.38, range: 8, rate: 1.7 })
      case 'play': {
        if (e.text === 'cup') return w.sfx('bubble', at, { range: 8 })
        if (e.text === 'bell') return w.sfx('bell', at, { range: 16 })
        if (e.text === 'ball') return w.sfx('thud', at, { rate: 1.9, range: 10 })
        if (e.text === 'duck') {
          burst('glow', 0x85defa, 10)
          return w.sfx('bubble', at, { rate: 1.9, range: 10 })
        }
        burst('star', [0xff90aa, 0xfdf2d9], 12)
        return w.sfx('success', at, { gain: 0.42, range: 9 })
      }
      case 'pick':
        return w.sfx('pick', at, { range: 14 })
      case 'place':
        burst('smoke', 0xffffff, 5, 0.3)
        return w.sfx('place', at, { range: 16 })
      case 'drink':
        return w.sfx('bubble', at, { range: 12 })
      case 'buy':
        burst('chip', [0xffd35c, 0x4fd1a5, 0xff7f9d], 30)
        return w.sfx('powerup', at)
      case 'heart':
        burst('star', [0xff9ab8, 0xffd0dc], 8)
        return w.sfx('success', at, { gain: 0.5, range: 18 })
      case 'cash':
        burst('chip', [0xffd35c, 0xffe9a0], 14)
        this.tag(e, e.text ?? '', 'cash')
        return w.sfx('cash', at, { range: 30 })
      case 'perfect':
        burst('star', [0xffe27a, 0xffffff], 22)
        this.tag(e, 'Perfect', 'good')
        return w.sfx('star', at, { range: 26 })
      case 'good':
        burst('star', [0x9ff0c8, 0xffffff], 12)
        if (e.text) this.tag(e, e.text, 'good')
        return w.sfx('success', at, { gain: 0.8, range: 26 })
      case 'bad':
        burst('smoke', 0xb8a0d0, 8)
        if (e.text) this.tag(e, e.text, 'bad')
        return w.sfx('fail', at, { range: 26 })
      case 'alarm':
        w.sfx('alarm')
        w.shake(0.25)
        if (e.text) this.tag(e, e.text, 'bad')
        return
      case 'event':
        return w.sfx('bell')
    }
  }
  private tag(e: Pop, text: string, tone: string) {
    if (!this.marks || this.hideMarks) return
    const el = document.createElement('div')
    el.className = 'cb-tag is-' + tone
    el.textContent = text
    const at = new T.Vector3(e.x, 2, e.z).project(this.w.camera)
    if (at.z > 1 || Math.abs(at.x) > 1 || Math.abs(at.y) > 1) return
    el.style.left = (at.x + 1) * 50 + '%'
    el.style.top = (1 - at.y) * 50 + '%'
    this.marks.append(el)
    window.setTimeout(() => el.remove(), 1500)
  }
  // ---- New snapshot ----
  private receive(v: View) {
    const old = this.state
    this.state = v
    const d = this.duty,
      prev = old?.crew.find((c) => c.id === this.w.id)?.duty
    if (d && (!prev || prev.version !== d.version || prev.role !== d.role)) {
      this.ui.panel = ''
      this.clinic.reset(d.role)
      if (v.me) this.yaw = v.me.body.yaw
      this.onUi?.()
    }
    const now = performance.now()
    if (v.me) {
      if (!old?.me) this.yaw = v.me.body.yaw
      // A reloaded page continues where the server left off.
      this.seq = Math.max(this.seq, v.me.ack)
      this.pred.confirm(v.me.body, v.me.ack)
      const r = v.run,
        key = r && r.doc === this.w.id ? [r.key, r.op.kind, r.op.seed].join() : ''
      if (key !== this.workKey) {
        this.workKey = key
        this.work = key ? new Predictor<Op, Sample>(advance, clone, 1 / 60, []) : undefined
        this.slips = r?.op.slips ?? 0
        this.at = r?.op.at ?? 0
        if (key) {
          const check = v.patients.find((p) => p.id === r?.patient)?.check
          this.tool = check ? clueKeys.indexOf(check) : 0
          this.breath = 1
        }
      }
      if (this.work && r) this.work.confirm(r.op, v.me.ack)
      if (r && !old?.run) {
        this.w.sfx('whoosh', undefined, { gain: 0.4 })
        this.hand = { x: 0.4, y: -0.5 }
      }
    }
    const push = (id: string, a: Spot) =>
      this.actors.get(id)?.line.push({ x: a.x, z: a.z, yaw: a.yaw, speed: a.speed }, now)
    for (const c of v.crew) push(c.id, c)
    for (const n of v.nurses) push(n.id, n)
    for (const p of v.patients) push(p.id, p)
    if (old && !old.over && v.over) {
      this.w.sfx('cheer')
      this.w.fx.burst('confetti', v.me?.body.x ?? 0, 2.2, v.me?.body.z ?? 0)
      this.ui.panel = ''
    }
    if (old && !old.dark && v.dark) this.w.sfx('powerdown')
    if (old?.dark && !v.dark) this.w.sfx('power')
    if (old && old.phase === 'prep' && v.phase === 'open') this.w.sfx('bell')
  }
  // ---- Fixed step ----
  private tick(v: View) {
    const w = this.w,
      r = v.run
    if (!r) {
      const free = !this.busy
      const step = tidyStep({
        mx: free ? w.steer : 0,
        mz: free ? w.throttle : 0,
        yaw: this.yaw,
        run: !!w.key('ShiftLeft', 'ShiftRight'),
      })
      this.pred.seq = this.seq
      this.seq = this.pred.push(step).seq
      this.act('walk', packStep(this.seq, step))
      return
    }
    // Keep the working tip responsive. Only smooth the wrist rotation in the renderer.
    const c = v.crew.find((q) => q.id === w.id)
    const goal = this.cursor(),
      h = this.hand,
      dt = 1 / 60
    const want = w.keys.has('Mouse2') && r.op.kind !== 'rx' && !this.aide
    this.steady = want && this.breath > 0.02 && (this.steady || this.breath > 0.25)
    this.breath = clamp(this.breath + (this.steady ? -dt / 3.6 : dt / 4.5), 0, 1)
    h.x = goal.x
    h.y = goal.y
    const delicate = !['exam', 'rx', 'xray', 'cpr', 'fix', 'power'].includes(r.op.kind),
      shake =
        (delicate ? 0.004 : 0.0015) *
        [0.55, 1, 1.45][v.level] *
        (c?.coffee ? 2.1 : 1) *
        (c?.tea ? 0.35 : 1) *
        (this.steady ? 0.15 : 1) *
        (this.breath < 0.15 && !this.steady ? 1.8 : 1)
    const t = this.t
    const jump = c?.sneeze ? Math.sin(t * 60) * 0.06 : 0
    const x =
        h.x +
        (Math.sin(t * 7.1) + Math.sin(t * 11.7 + 1) * 0.7 + Math.sin(t * 23.3 + 2) * 0.35) * shake +
        jump,
      y =
        h.y +
        (Math.sin(t * 6.3 + 3) + Math.sin(t * 13.1) * 0.7 + Math.sin(t * 21.7 + 4) * 0.35) * shake +
        jump
    const down = this.k > 0.55 && !w.props.paused
    const b =
      (down && (this.tap || w.keys.has('Mouse0')) ? bit.down : 0) |
      (w.keys.has('Mouse2') ? bit.steady : 0) |
      (w.keys.has('KeyQ') ? bit.suck : 0) |
      (w.keys.has('KeyF') ? bit.gas : 0) |
      (w.keys.has('KeyE') ? bit.go : 0) |
      (w.keys.has('KeyR') ? bit.back : 0)
    this.tap = false
    const sample = tidyHand({ x, y, b, k: this.tool })
    const seq = ++this.seq
    if (this.work?.state) {
      this.work.seq = seq - 1
      this.work.push(sample)
    }
    this.act('hand', packHand(seq, sample))
    this.down = !!(b & bit.down)
    this.second = !!(b & bit.steady)
  }
  private tap = false
  private ray = new T.Raycaster()
  private aimAt = { x: 0, y: -0.4 }
  // Cursor on the work plane.
  private cursor() {
    const f = this.frameTo
    if (!f || this.k < 0.5) return this.aimAt
    this.ray.setFromCamera(new T.Vector2(this.w.mx, this.w.my), this.w.camera)
    const op = this.op,
      [mx, my] = op ? drift(op) : [0, 0]
    const plane = new T.Plane(),
      point = new T.Vector3()
    let z = 0
    // Correct parallax for curved limbs and the beating heart.
    for (let n = 0; n < 3; n++) {
      point.copy(f.at).addScaledVector(f.out, z * f.k)
      const hit = this.ray.ray.intersectPlane(plane.setFromNormalAndCoplanarPoint(f.out, point), point)
      if (!hit) break
      hit.sub(f.at)
      const x = clamp(hit.dot(f.right) / f.k, -1.4, 1.4),
        y = clamp(hit.dot(f.up) / f.k, -1, 1)
      this.aimAt = { x, y }
      if (!op) break
      const next = this.field.contactHeight(op, x - mx, y - my)
      if (Math.abs(next - z) < 0.001) break
      z = next
    }
    return this.aimAt
  }
  // ---- Frame ----
  frame = (dt: number, t: number) => {
    const v = this.view,
      w = this.w
    if (!v?.crew) return
    this.t = t
    if (v !== this.state) this.receive(v)
    this.lock()
    this.acc = Math.min(this.acc + dt, 0.1)
    while (this.acc >= 1 / 60) {
      this.acc -= 1 / 60
      this.tick(v)
    }
    this.pred.settle(dt)
    const me = this.pred.view() ?? v.me?.body
    this.op = v.run
      ? (this.work?.view() ?? {
          ...v.run.op,
          ...(this.aide
            ? { hx: this.hand.x, hy: this.hand.y, hb: (this.down ? 1 : 0) | (this.second ? 2 : 0) }
            : {}),
        })
      : undefined
    this.feel(v, dt)
    this.people(v, me, dt, t)
    this.camera(v, me, dt)
    this.clinic.frame(v, this.duty, dt, t)
    this.items.update(
      v,
      w.camera,
      w.id,
      this.eye && !v.run && !v.over && !this.assigned && this.k < 0.2,
      inks[(v.crew.find((c) => c.id === w.id)?.i ?? 0) % 6],
      w.keys.has('KeyR'),
      dt,
      w.props.reducedMotion,
    )
    this.room(v, dt, t)
    this.guides(v, me, t)
    this.overlay(v, me)
    this.sound(v, t)
  }
  private lock() {
    const w = this.w,
      held = document.pointerLockElement === w.canvas
    w.pointer = !this.busy
    if (this.busy && held) {
      this.relock = true
      document.exitPointerLock()
    } else if (!this.busy && !held && this.relock && !w.props.paused) {
      this.relock = false
      try {
        w.canvas.requestPointerLock()?.catch(() => {})
      } catch {
        // The next click locks the pointer again.
      }
    }
  }
  // Instant answers to what the predicted hand does.
  private feel(v: View, dt: number) {
    const o = this.op,
      w = this.w
    if (!o || this.aide) return
    const s = stepOf(o),
      tip = this.field.tip
    if (o.slips > this.slips) {
      this.slip = { why: o.why, t: this.t }
      w.sfx('error', undefined, { gain: 0.7 })
      w.shake(0.22)
      const a = this.actors.get(v.run!.patient)
      if (a) a.kick = Math.max(a.kick, 0.01)
    }
    this.slips = Math.max(this.slips, o.slips)
    if (o.at > this.at && s) {
      this.flash = { text: s.text, t: this.t }
      w.sfx('success', undefined, { gain: 0.45 })
      w.fx.emit(tip.x, tip.y, tip.z, {
        sprite: 'star',
        n: 12,
        color: [0xffffff, 0x9ff5d0],
        size: 0.025,
        life: 0.6,
        speed: 0.4,
        spread: 1,
        add: 1,
        drag: 2,
      })
    }
    this.at = o.at
    if (!s) return
    const down = !!(o.b & 1),
      a = o.a
    if (s.kind === 'swab' && down && Math.random() < dt * 26)
      w.fx.emit(tip.x, tip.y, tip.z, {
        sprite: 'glow',
        n: 1,
        color: 0xffffff,
        size: 0.012,
        life: 0.4,
        speed: 0.12,
        spread: 1,
        add: 0.6,
      })
    if (s.kind === 'trace' && down && a[1])
      this.every('trace', 0.09, () =>
        w.sfx(s.tag === 'wrap' || s.tag === 'plaster' ? 'swipe' : 'tick', undefined, {
          gain: 0.25,
          rate: 0.7 + o.p * 0.5,
        }),
      )
    if (o.b & 4 && major.includes(o.kind))
      this.every('suck', 0.16, () => w.sfx('bubble', undefined, { gain: 0.35, rate: 1.4 }))
    if (s.kind === 'exam' && a.length) {
      if (this.tool === 0 && a[13] > 0.2 && down) {
        const beat =
          0.8 - (v.patients.find((p) => p.id === v.run?.patient)?.clues.chest === 'racing' ? 0.35 : 0)
        this.every('heart', beat, () => {
          w.sfx('thud', undefined, { gain: 0.25 + a[13] * 0.6, rate: 1.5 })
          window.setTimeout(() => w.sfx('thud', undefined, { gain: 0.15 + a[13] * 0.35, rate: 1.9 }), 170)
        })
      }
      if (this.tool === 1 && a[13] && down)
        this.every('temp', 0.3, () => w.sfx('beep', undefined, { gain: 0.2 }))
      if (this.tool === 2 && a[13]) this.every('hammer', 0.25, () => w.sfx('wood', undefined, { gain: 0.45 }))
    }
    if (s.kind === 'dots' || s.kind === 'suture' || s.kind === 'timing')
      this.change(
        'count',
        o.at * 100 + (s.kind === 'dots' ? a.reduce((n, q) => n + q, 0) : (a[0] ?? 0)),
        () => w.sfx('snap', undefined, { gain: 0.8 }),
      )
    if (s.kind === 'pour')
      this.change('pills', a[0] ?? 0, () => w.sfx('tap', undefined, { gain: 0.9, rate: 1.6 }))
    if (s.kind === 'cpr') {
      this.change('push', a[1] ?? 0, () => {
        w.sfx('thud', undefined, { gain: 0.8 })
        w.shake(0.12)
      })
      this.every('metro', 60 / 110, () => w.sfx('tick', undefined, { gain: 0.8 }))
    }
    if (s.kind === 'shock' && down && a[0] < 1)
      this.every('charge', 0.1, () => w.sfx('servo', undefined, { gain: 0.3, rate: 0.7 + a[0] }))
    if (s.kind === 'expose' && down) this.every('buzz', 0.12, () => w.sfx('relay', undefined, { gain: 0.5 }))
    const last = this.lastStep
    this.lastStep = s.kind
    if (last === 'shock' && s.kind !== 'shock') {
      w.sfx('relay')
      w.sfx('land')
      w.shake(0.5)
      w.fx.emit(tip.x, tip.y, tip.z, {
        sprite: 'glow',
        n: 1,
        color: 0xcfe8ff,
        size: 0.7,
        life: 0.18,
        speed: 0,
        add: 1,
        hdr: 3,
      })
    }
    if (last === 'expose' && s.kind === 'film') w.sfx('beep')
  }
  private lastStep = ''
  private timers = new Map<string, number>()
  private every(id: string, seconds: number, run: () => void) {
    if (this.t - (this.timers.get(id) ?? -9) < seconds) return
    this.timers.set(id, this.t)
    run()
  }
  private values = new Map<string, number>()
  private change(id: string, value: number, run: () => void) {
    const old = this.values.get(id)
    this.values.set(id, value)
    if (old !== undefined && value > old) run()
  }
  // ---- People ----
  private actor(id: string, look: Look) {
    const key = [look.seed, look.outfit, look.color, look.mark, look.vip].join()
    let a = this.actors.get(id)
    if (a && a.key !== key) {
      a.person.dispose()
      a.person = new Person(this.w.scene, look, this.skin)
      a.key = key
      a.held = undefined
      a.heldKey = ''
    }
    if (!a) {
      a = {
        person: new Person(this.w.scene, look, this.skin),
        key,
        line: new Timeline<Spot>(100, ['yaw']),
        at: { x: 0, z: 0, yaw: 0, speed: 0 },
        seen: 0,
        sneeze: 0,
        kick: 0,
        foot: 0,
      }
      this.actors.set(id, a)
    }
    a.seen = this.t
    return a
  }
  private model(name: string, make: () => Clay) {
    if (!this.models[name]) {
      this.models[name] = make().build()
      this.models[name].userData.shared = true
    }
    return this.models[name]
  }
  private hold(a: Actor, what: string) {
    if (a.heldKey === what) return
    a.held?.removeFromParent()
    a.held = undefined
    a.heldKey = what
    if (!what) return
    const g = this.model('hold-' + what, () => {
      const c = new Clay()
      if (what === 'box') {
        c.box(0xd9a35c, 0, 0, 0, 0.46, 0.3, 0.34, { rough: 0.9, bevel: 0.015 })
        c.box(0xf4e3c0, 0, 0.152, 0, 0.09, 0.006, 0.342)
        c.box(0xe8685c, 0, 0, 0.172, 0.14, 0.045, 0.006)
        c.box(0xe8685c, 0, 0, 0.172, 0.045, 0.14, 0.007)
      } else {
        c.box(0xd6e0e4, 0, 0, 0, 0.3, 0.02, 0.22, { metal: 0.6, rough: 0.3 })
        c.tube(+what.slice(3), 0.04, 0.07, 0, 0.08, 0.12, 0.08, { rough: 0.2 })
        c.tube(0xffffff, 0.04, 0.145, 0, 0.066, 0.035, 0.066)
        c.tube(0xbfe6f2, -0.08, 0.05, 0.02, 0.06, 0.09, 0.06, { rough: 0.1 })
      }
      return c
    })
    a.held = solid(a.person.root, g, this.b.material)
    a.held.position.set(what === 'box' ? 0 : -0.24, what === 'box' ? 1.06 : 1.16, 0.4)
  }
  private people(v: View, me: Body | undefined, dt: number, t: number) {
    const now = performance.now(),
      w = this.w,
      cam = w.camera.position
    const place = (a: Actor, s: Spot) => {
      const p = a.line.at(now) ?? s
      a.at = { x: p.x, z: p.z, yaw: p.yaw, speed: p.speed }
      return a.at
    }
    const near = (x: number, z: number) => Math.hypot(x - cam.x, z - cam.z)
    const eyes = (x: number, z: number, yaw: number) => {
      if (!me || Math.hypot(me.x - x, me.z - z) > 3.6) return undefined
      const d = turn(Math.atan2(me.x - x, me.z - z) - yaw)
      return Math.abs(d) < 1.7 ? d : undefined
    }
    for (const c of v.crew) {
      const a = this.actor(c.id, { seed: c.i * 5 + 3, age: 1, outfit: 'scrubs', color: inks[c.i % 6] }),
        mine = c.id === w.id && me,
        s = mine ? { x: me.x, z: me.z, yaw: me.yaw, speed: Math.hypot(me.vx, me.vz) } : place(a, c)
      if (mine) a.at = s
      a.sneeze = c.sneeze ? Math.min(1, a.sneeze + dt * 1.4) : 0
      const kind = c.kind,
        act: Act =
          kind === 'cpr'
            ? 'cpr'
            : kind === 'rx' || kind === 'fix' || kind === 'power'
              ? 'type'
              : kind
                ? 'operate'
                : v.over
                  ? 'cheer'
                  : c.ride
                    ? 'push'
                    : c.carry?.kind === 'box' || v.items.some((it) => it.owner === c.id)
                      ? 'carry'
                      : c.carry
                        ? 'tray'
                        : 'idle'
      const theatre = major.includes(kind as Op['kind'])
      a.person.root.position.set(s.x, 0, s.z)
      a.person.root.rotation.y = s.yaw + Math.PI
      a.person.bone('head').scale.setScalar(c.duty.effect === 1 ? 1.65 : 1)
      for (const foot of ['footL', 'footR'] as const)
        a.person.bone(foot).scale.setScalar(c.duty.effect === 3 ? 0.38 : 1)
      if (c.duty.effect === 4 && !w.props.reducedMotion)
        a.person.root.position.y += Math.max(0, Math.sin(t * 6)) * 0.18
      a.person.update(dt, t + c.i, {
        act,
        speed: s.speed,
        mood:
          c.duty.effect === 5
            ? 'laugh'
            : c.duty.effect === 8
              ? 'sleep'
              : v.over
                ? 'happy'
                : c.sneeze
                  ? 'pain'
                  : kind
                    ? 'focus'
                    : 'calm',
        mask: c.mask || theatre,
        cap: theatre,
        sneeze: a.sneeze || undefined,
        kick: kind === 'cpr' && !v.patients.find((p) => p.id === c.op)?.site ? 1 : 0,
        look: mine && !kind ? clamp(turn(this.yaw - me.yaw), -1, 1) * 0.6 : undefined,
      })
      this.hold(
        a,
        act === 'carry' && c.carry?.kind === 'box'
          ? 'box'
          : act === 'tray' && c.carry?.kind === 'med'
            ? 'med' + meds[c.carry.med].color
            : '',
      )
      const beside = !mine && this.k > 0.35 && kind === 'cpr' && c.op === v.run?.key,
        hidden = beside || (mine && (this.eye || this.k > 0.35 || cam.distanceTo(a.person.head) < 0.75))
      a.person.root.visible = !hidden
      this.steps(a, s, near(s.x, s.z), dt)
      if (c.sneeze && a.sneeze > 0.6 && a.sneeze - dt * 1.4 <= 0.6) {
        w.sfx('steam', { x: s.x, y: 1.5, z: s.z }, { rate: 1.6 })
        w.fx.emit(a.person.head.x, a.person.head.y, a.person.head.z, {
          sprite: 'smoke',
          n: 10,
          color: 0xd6f5b0,
          size: 0.12,
          grow: 3,
          life: 0.8,
          speed: 2,
          spread: 0.4,
          dir: [-Math.sin(s.yaw), 0, -Math.cos(s.yaw)],
          drag: 3,
          alpha: 0.5,
        })
      }
    }
    for (const n of v.nurses) {
      const a = this.actor(n.id, {
          seed: 101 + +n.id.slice(1) * 7,
          age: 1,
          outfit: 'nurse',
          color: nurseInk,
        }),
        s = place(a, n)
      const act: Act =
        n.act === 'cpr'
          ? 'cpr'
          : n.act === 'assist' || n.act === 'care' || n.act === 'send'
            ? 'operate'
            : n.act === 'fix' || n.act === 'gen'
              ? 'type'
              : n.ride
                ? 'push'
                : n.carry
                  ? 'carry'
                  : 'idle'
      a.person.root.position.set(s.x, 0, s.z)
      a.person.root.rotation.y = s.yaw + Math.PI
      a.person.update(dt, t, {
        act,
        speed: s.speed,
        mood: act === 'idle' ? 'happy' : 'calm',
        mask: n.act === 'assist' || v.outbreak > 0,
        look: eyes(s.x, s.z, s.yaw + Math.PI),
      })
      this.hold(a, n.carry ? 'box' : '')
      this.steps(a, s, near(s.x, s.z), dt)
    }
    for (const p of v.patients) this.patient(p, v, me, place, eyes, dt, t)
    for (const [id, a] of this.actors)
      if (t - a.seen > 0.2) {
        a.person.dispose()
        a.ride?.removeFromParent()
        a.cover?.removeFromParent()
        this.actors.delete(id)
        this.gauges.get(id)?.remove()
        this.gauges.delete(id)
      }
  }
  private steps(a: Actor, s: Spot, far: number, dt: number) {
    if (s.speed < 0.6 || far > 11) return
    a.foot += s.speed * dt
    const stride = s.speed > 4 ? 1.35 : 0.82
    if (a.foot > stride) {
      a.foot -= stride
      this.w.sfx('step', { x: s.x, y: 0, z: s.z }, { gain: a.at.speed > 4 ? 0.5 : 0.32, range: 12 })
    }
  }
  private patient(
    p: PatientView,
    v: View,
    me: Body | undefined,
    place: (a: Actor, s: Spot) => Spot,
    eyes: (x: number, z: number, yaw: number) => number | undefined,
    dt: number,
    t: number,
  ) {
    const site = siteOf(p.site),
      deep = site && ['ward', 'theatre', 'resus'].includes(site.kind)
    const r = rng(p.look * 31 + 7)
    r()
    const usual = p.vip ? 'suit' : p.age !== 0 && r() < 0.3 ? 'dress' : 'casual'
    const old = this.actors.get(p.id)
    const gown = !p.well && (deep || p.ride === 2 || old?.person.look.outfit === 'gown')
    const a = this.actor(p.id, {
        seed: p.look,
        age: p.age as 0 | 1 | 2,
        outfit: gown ? 'gown' : usual,
        mark: p.mark,
        vip: p.vip,
      }),
      k = scaleOf({ seed: p.look, age: p.age })
    let s = place(a, p)
    if (p.chart?.owner) a.at = s = { x: p.x, z: p.z, yaw: p.yaw, speed: 0 }
    // What I push stays right in front of me instead of trailing the network.
    if (me && p.lead === this.w.id && p.ride) {
      const ahead = p.ride === 2 ? 1.45 : 0.95
      s = {
        x: me.x - Math.sin(me.yaw) * ahead,
        z: me.z - Math.cos(me.yaw) * ahead,
        yaw: p.ride === 2 ? me.yaw + Math.PI : me.yaw,
        speed: Math.hypot(me.vx, me.vz),
      }
      a.at = s
    }
    const root = a.person.root,
      face = Math.PI + s.yaw
    let act: Act = p.asleep ? 'sleepwalk' : 'idle',
      y = 0
    if (p.pose === 'sit') {
      const q = local(s, 0.06, 0)
      root.position.set(q.x, 0.84 - 0.91 * k + 0.02 * k, q.z)
      root.rotation.y = s.yaw + Math.PI / 2
      act = 'perch'
    } else if (p.pose === 'lie' || p.pose === 'floor') {
      const top =
        p.pose === 'floor'
          ? 0.02
          : p.ride === 2
            ? 0.77
            : ({ theatre: 0.87, xray: 0.815, resus: 0.7, ward: 0.7, exam: 0.74 }[site?.kind ?? 'resus'] ??
              0.7)
      const q = local(s, 0, 0.86 * k)
      root.position.set(q.x, top + 0.1 * k, q.z)
      root.rotation.y = s.yaw
      act = p.pose === 'floor' ? 'floor' : 'lie'
      y = top
    } else {
      root.position.set(s.x, 0, s.z)
      root.rotation.y = face
      if (p.pose === 'seat') {
        act = 'sit'
        if (p.ride) root.position.y = 0.02
      }
    }
    const resting = p.need === 'rest' && site?.kind === 'ward'
    const mood: Mood =
      p.chart && v.t - p.chart.when < 2 && p.chart.action === 'punch'
        ? 'pain'
        : p.chart?.effect === 5 && v.t - p.chart.when < 6
          ? 'laugh'
          : p.chart?.effect === 8 && v.t - p.chart.when < 6
            ? 'sleep'
            : p.arrest
              ? 'sleep'
              : p.asleep
                ? 'sleep'
                : p.op && major.includes(p.op as Op['kind'])
                  ? 'sleep'
                  : p.well || p.heal >= 1
                    ? 'happy'
                    : p.trouble
                      ? 'pain'
                      : p.mark === 'laugh'
                        ? 'laugh'
                        : resting
                          ? p.look % 3
                            ? 'sleep'
                            : 'calm'
                          : p.hp < 45
                            ? 'pain'
                            : p.mood < 30
                              ? 'angry'
                              : p.mood < 60
                                ? 'sad'
                                : p.look % 4 === 0
                                  ? 'pain'
                                  : 'calm'
    if (a.kick > 0) a.kick = Math.max(0, a.kick - dt * 2.4)
    const hic = p.mark === 'hiccup' && Math.sin(t * 1.9 + p.look) > 0.985
    if (hic) root.position.y += 0.05
    const sneezes = p.mark === 'nose' && !p.well && !p.arrest ? Math.max(0, ((t + p.look * 3.7) % 9) - 8) : 0
    const state: State = {
      act,
      speed: ['walk', 'stand'].includes(p.pose) ? s.speed : 0,
      mood,
      ache: p.op || p.well || p.arrest ? undefined : p.mark,
      look: p.op === 'exam' ? 0 : eyes(s.x, s.z, root.rotation.y),
      talk: !!p.say && p.look % 2 === 0,
      kick: a.kick > 0 ? Math.sin(a.kick * Math.PI) : undefined,
      sneeze: sneezes || undefined,
      mask: v.outbreak > 0 && p.look % 3 === 0,
    }
    a.person.update(dt, t, state)
    this.clinic.decorate(a.person, p, v)
    root.visible = true
    if (p.arrest) root.position.y += Math.sin(t * 2) * 0.002
    // Wheelchair or stretcher
    const ride = p.stage === 'site' ? 0 : p.ride
    if (a.rideKind !== ride) {
      a.ride?.removeFromParent()
      a.ride = undefined
      a.rideKind = ride
      if (ride)
        a.ride = solid(
          this.w.scene,
          this.model('ride' + ride, ride === 2 ? stretcherModel : wheelchairModel),
          this.b.material,
        )
    }
    if (a.ride) {
      a.ride.position.set(s.x, 0, s.z)
      a.ride.rotation.y = ride === 2 ? s.yaw : face
      if (s.speed > 0.6)
        this.every('roll' + p.id, 0.22, () =>
          this.w.sfx('clank', { x: s.x, z: s.z }, { gain: 0.07, range: 9, rate: 1.7 }),
        )
    }
    const wrap = !p.chart && act === 'lie' && !['cpr', 'xray', 'exam'].includes(p.op) && site?.kind !== 'xray'
    if (wrap && !a.cover)
      a.cover = solid(
        this.w.scene,
        this.model('blanket', () => {
          const c = new Clay()
          c.box(0x7cc3d8, 0, 0.0, 0.36, 0.84, 0.26, 1.16, { rough: 1, bevel: 0.11 })
          c.box(0xffffff, 0, 0.012, -0.17, 0.85, 0.26, 0.2, { rough: 1, bevel: 0.1 })
          for (let i = 0; i < 3; i++)
            c.box(0xf5fbfd, 0, 0.012, 0.08 + i * 0.3, 0.842, 0.255, 0.06, { rough: 1, bevel: 0.02 })
          return c
        }),
        this.b.material,
      )
    if (a.cover) {
      a.cover.visible = wrap
      a.cover.position.set(s.x, y + 0.13 * k + Math.sin(t * 1.7 + p.look) * 0.004, s.z)
      a.cover.rotation.y = s.yaw
      a.cover.scale.set(p.ride === 2 ? 0.74 : 1, k, k)
    }
    if (p.trouble)
      this.every('t' + p.id, 0.7, () =>
        this.w.fx.emit(a.person.head.x, a.person.head.y + 0.25, a.person.head.z, {
          sprite: p.trouble === 'fever' ? 'smoke' : 'star',
          n: 3,
          color: p.trouble === 'fever' ? 0xffb0a0 : 0xffd35c,
          size: 0.09,
          life: 0.8,
          speed: 0.5,
          spread: 0.7,
          dir: [0, 1, 0],
          alpha: 0.7,
        }),
      )
    if (resting && mood === 'sleep')
      this.every('z' + p.id, 2.2, () =>
        this.w.fx.emit(a.person.head.x, a.person.head.y + 0.2, a.person.head.z, {
          sprite: 'glow',
          n: 1,
          color: 0xbfe0ff,
          size: 0.07,
          life: 1.6,
          speed: 0.25,
          spread: 0.2,
          dir: [0, 1, 0],
          alpha: 0.6,
        }),
      )
  }
  // ---- Camera ----
  private camera(v: View, me: Body | undefined, dt: number) {
    const cam = this.w.camera,
      op = this.op,
      slow = this.w.props.reducedMotion
    if (v.run && op) {
      const p = v.patients.find((q) => q.id === v.run!.patient)
      this.frameTo = frameOf(
        op,
        p && { ...p, scale: scaleOf({ seed: p.look, age: p.age }) },
        v.run.key === 'fix' ? v.broken : v.run.key,
      )
    }
    const on = !!v.run && !!op
    this.k = clamp(this.k + (on ? dt : -dt) / (slow ? 0.01 : 0.55), 0, 1)
    const body = me ?? spots.spawn,
      at = new T.Vector3(body.x, 1.6, body.z),
      rotation = new T.Quaternion().setFromEuler(new T.Euler(-this.pitch, this.yaw, 0, 'YXZ'))
    let fov = 70
    if (me?.run && !slow) fov += 4
    this.fov += (fov - this.fov) * Math.min(1, dt * 5)
    // First person
    const f = this.frameTo
    if (f && this.k > 0) {
      const flip = this.aide && f.out.y > 0.5 ? -1 : 1
      const to = f.at
          .clone()
          .addScaledVector(f.out, f.high)
          .addScaledVector(f.up, -f.back * flip),
        aim = f.at.clone().addScaledVector(f.up, f.look * flip),
        m = new T.Matrix4().lookAt(to, aim, f.up.clone().multiplyScalar(flip)),
        q = new T.Quaternion().setFromRotationMatrix(m)
      if (on) {
        // The cursor ray stays stable even near the edge of the work area.
        const rate = this.k < 1 && this.shot.fov === 0 ? 1 : 1 - Math.exp(-dt * 9)
        if (this.k < 0.06 || rate === 1) {
          this.shot.at.copy(to)
          this.shot.turn.copy(q)
          this.shot.fov = f.fov
        } else {
          this.shot.at.lerp(to, rate)
          this.shot.turn.slerp(q, rate)
          this.shot.fov += (f.fov - this.shot.fov) * rate
        }
      }
      const e = ease(this.k)
      at.lerp(this.shot.at, e)
      rotation.slerp(this.shot.turn, e)
      cam.fov = this.fov + (this.shot.fov - this.fov) * e
    } else cam.fov = this.fov
    cam.position.copy(at)
    cam.quaternion.copy(rotation)
    cam.updateProjectionMatrix()
    cam.updateMatrixWorld()
    const w = this.w,
      near = this.k > 0.6
    w.shadowRadius = near ? 2.2 : 13
    w.look.aoRadius = near ? 0.08 : 0.5
    if (near && f) w.focus!.copy(f.at)
    else w.focus!.set(body.x - Math.sin(this.yaw) * 4, 0, body.z - Math.cos(this.yaw) * 4)
    // Hands
    if (on && this.k > 0.25 && f && op) {
      const p = v.patients.find((q) => q.id === v.run!.patient),
        s = stepOf(op)
      if (s?.kind === 'timing')
        this.field.gauge(pendulum(op), zoneOf(op, s), s.r * (op.level === 0 ? 1.5 : 1))
      const ink = (id: string) => inks[(v.crew.find((c) => c.id === id)?.i ?? 0) % 6],
        [aid] = v.run!.aides
      this.field.update(op, f, p?.look ?? 1, dt, this.t, {
        helpers: !!aid,
        nurse: !!v.run!.nurse,
        tool: this.tool,
        sleeves: [ink(v.run!.doc), aid ? ink(aid) : nurseInk],
      })
    } else this.field.hide()
    // Under the drape there is only the work field.
    const mine = v.run?.patient ? this.actors.get(v.run.patient) : undefined
    if (mine) {
      mine.person.root.visible = !(this.k > 0.6 && major.includes(v.run!.op.kind))
      if (mine.cover && !mine.person.root.visible) mine.cover.visible = false
    }
  }
  private fov = 58
  // ---- Building ----
  private room(v: View, dt: number, t: number) {
    const w = this.w,
      { b } = this
    this.dark += ((v.dark ? 1 : 0) - this.dark) * Math.min(1, dt * (v.dark ? 9 : 3))
    const flick = v.dark && Math.sin(t * 31) > 0.96 ? 0.35 : 0,
      d = this.dark * (1 - flick)
    b.material.userData.glow.value = 1 - d * 0.97
    w.light.intensity = 2.1 - d * 1.75
    w.hemi.intensity = 1.65 - d * 1.27
    w.scene.environmentIntensity = 0.45 - d * 0.22
    w.look.exposure = 1 - d * 0.12
    w.look.saturation = 1 - d * 0.25
    b.second.visible = v.ups.includes('theatre')
    b.locked.visible = !b.second.visible
    b.beds.visible = v.ups.includes('beds')
    for (const id in b.lamps) b.lamps[id].visible = id !== 'theatre2' || b.second.visible
    b.arm.visible = !(this.k > 0.2 && v.run?.op.kind === 'xray')
    for (const o of b.doors) {
      let open = false
      for (const a of this.actors.values()) if (Math.hypot(a.at.x - o.x, a.at.z - o.z) < 2.1) open = true
      const was = o.open
      o.open = clamp(o.open + (open ? dt : -dt) * 3.2, 0, 1)
      if ((was === 0 && o.open > 0) || (was === 1 && o.open < 1))
        w.sfx('whoosh', { x: o.x, z: o.z }, { gain: 0.16, range: 9, rate: 1.4 })
      for (const m of o.leaf) {
        const off = m.userData.side * (o.width / 4 + ease(o.open) * (o.width / 2 - 0.1)),
          push = m.userData.side * 0.03
        if (o.axis === 'x') m.position.set(o.x + off, 0, o.z + push + 0.12)
        else m.position.set(o.x + push + 0.12, 0, o.z + off)
      }
    }
    if (v.broken && !v.dark) {
      const at = spots.broken[v.broken as keyof typeof spots.broken]
      this.every('spark', 0.9, () => {
        w.fx.burst('sparks', at.x, 1.4, at.z - 0.6, { n: 9, speed: 3, size: 0.03 })
        w.sfx('relay', { x: at.x, y: 1.4, z: at.z }, { range: 14 })
      })
    }
    this.van(v.ambulance, dt, t)
    this.ecg(v, t)
    w.audio.intensity = v.phase === 'prep' ? 0.3 : v.event || v.patients.some((p) => p.arrest) ? 0.95 : 0.55
  }
  private van(at: number, dt: number, t: number) {
    const g = this.ambulance
    g.visible = at >= 0 && at < 24
    if (!g.visible) {
      this.vanT = 0
      return
    }
    this.vanT = Math.abs(this.vanT - at) > 0.4 ? at : this.vanT + dt
    const s = this.vanT
    let x = 32.5,
      z = 9,
      yaw = Math.PI / 2
    if (s < 3.6) z = -75 + 84 * (1 - (1 - s / 3.6) ** 2)
    else if (s < 6) {
      const k = ease((s - 3.6) / 2.4)
      x = 32.5 - k * 4.2
      z = 9 - Math.sin(k * 1.57) * 4
      yaw = Math.PI / 2 + (k * Math.PI) / 2
    } else if (s < 18) {
      x = 28.3
      z = 5
      yaw = Math.PI
    } else {
      const k = Math.min(1, (s - 18) / 2),
        e = ease(k)
      x = 28.3 + e * 4.2
      yaw = Math.PI + (e * Math.PI) / 2
      z = 5 - e * 3 - Math.max(0, s - 20) ** 2 * 5
    }
    g.position.set(x, 0, z)
    g.rotation.y = yaw
    this.lights.forEach(
      (m, i) =>
        ((m.material as T.MeshStandardMaterial).emissiveIntensity =
          Math.sin(t * 13 + i * Math.PI) > 0 ? 5 : 0.2),
    )
    if (s < 9) this.every('siren', 0.62, () => this.w.sfx('alarm', { x, y: 2, z }, { range: 70, gain: 0.5 }))
  }
  private vanT = 0
  private ecg(v: View, t: number) {
    if (t - this.beat < 0.05) return
    this.beat = t
    const cam = this.w.camera.position
    for (const q of this.traces) {
      const s = siteOf(q.site)!
      if (Math.hypot(s.x - cam.x, s.z - cam.z) > 10) continue
      const p = v.patients.find((o) => o.site === q.site),
        g = q.ctx
      const color = p?.arrest ? '#ff6a5e' : '#5ff0a8'
      const rate = p ? 1 + (100 - p.hp) / 90 : 0,
        u = (t * rate) % 1
      const wave = !p
        ? 0
        : p.arrest
          ? (Math.sin(t * 40) + Math.sin(t * 27)) * 0.35
          : u < 0.06
            ? 1
            : u < 0.12
              ? -0.45
              : u > 0.3 && u < 0.42
                ? 0.25
                : 0
      g.fillStyle = '#0b1a24'
      g.fillRect(q.x, 0, 14, 92)
      g.fillRect(0, 92, 192, 36)
      g.fillStyle = p ? color : '#31505f'
      g.fillRect(q.x, 50 - wave * 32, 7, 6)
      g.fillRect(q.x, Math.min(50, 50 - wave * 32), 3, Math.abs(wave * 32))
      g.font = '700 30px "Space Grotesk Variable", monospace'
      g.fillText(p ? (p.arrest ? '--' : String(Math.round(62 + (100 - p.hp) * 0.7))) : '', 10, 119)
      if (p) {
        g.fillStyle = '#ffd35c'
        g.fillRect(86, 102, 96 * clamp(p.need === 'rest' ? p.heal : p.hp / 100, 0, 1), 12)
      }
      q.x = (q.x + 7) % 192
      q.tex.needsUpdate = true
    }
  }
  // Floor rings show where to go.
  private guides(v: View, me: Body | undefined, t: number) {
    const mine = v.crew.find((c) => c.id === this.w.id),
      p = v.me?.prompts[0],
      show = !!p && !v.run && !!me && this.k < 0.2 && !this.hideMarks
    this.beacon.visible = show
    if (show) {
      this.beacon.position.set(p.x, 0.03, p.z)
      this.beacon.scale.setScalar(0.62 + Math.sin(t * 5) * 0.04)
    }
    const led = v.patients.find((q) => q.id === mine?.lead)
    let n = 0
    if (led && me && !v.run && !this.hideMarks) {
      const need: Need = led.arrest ? 'cpr' : ((led.need || 'rest') as Need)
      let best = Infinity
      for (const s of sites) {
        if (
          !suits[need].includes(s.kind) ||
          (s.up && !v.ups.includes(s.up)) ||
          v.patients.some((q) => q.site === s.id)
        )
          continue
        if (n < this.rings.length) {
          const m = this.rings[n++],
            at = local(s, 1, 0),
            d = Math.hypot(at.x - me.x, at.z - me.z)
          m.visible = true
          m.position.set(at.x, 0.03, at.z)
          m.scale.setScalar(0.5 + ((t * 0.8) % 1) * 0.35)
          ;(m.material as T.MeshBasicMaterial).opacity = 0.95 - ((t * 0.8) % 1) * 0.7
          if (d < best) {
            best = d
            this.arrow.position.set(s.x, 2.05 + Math.sin(t * 4) * 0.09, s.z)
          }
        }
      }
    }
    this.arrow.visible = n > 0
    this.arrow.rotation.y = t * 2
    for (let i = n; i < this.rings.length; i++) this.rings[i].visible = false
  }
  // ---- Labels over heads ----
  private overlay(v: View, me: Body | undefined) {
    const box = this.marks
    if (!box) return
    box.style.opacity = this.busy || this.k > 0.3 || this.hideMarks || v.over ? '0' : '1'
    const cam = this.w.camera,
      at = new T.Vector3(),
      wide = box.clientWidth,
      tall = box.clientHeight
    const put = (id: string, html: () => string, key: string, far: number) => {
      const a = this.actors.get(id)
      let el = this.gauges.get(id)
      if (!a || !me) return
      at.copy(a.person.head)
      at.y += 0.42
      const d = at.distanceTo(cam.position)
      at.project(cam)
      const shown = d < far && at.z < 1 && Math.abs(at.x) < 1.05 && Math.abs(at.y) < 1.1
      if (!shown) {
        if (el) el.style.display = 'none'
        return
      }
      if (!el) {
        el = document.createElement('div')
        el.className = 'cb-mark'
        box.append(el)
        this.gauges.set(id, el)
      }
      if (el.dataset.key !== key) {
        el.dataset.key = key
        el.innerHTML = html()
      }
      el.style.display = ''
      el.style.zIndex = String(1000 - Math.round(d * 10))
      el.style.transform = `translate(${(((at.x + 1) / 2) * wide).toFixed(1)}px, ${(((1 - at.y) / 2) * tall).toFixed(1)}px) translate(-50%, -100%) scale(${clamp(1.12 - d * 0.03, 0.72, 1).toFixed(3)})`
      el.style.opacity = String(clamp((far - d) / 3, 0, 1))
    }
    const text = (s: string) => s.replace(/[&<>]/g, '')
    for (const c of v.crew)
      if (c.id !== this.w.id)
        put(c.id, () => `<b style="background:${css(inks[c.i % 6])}">${text(c.name)}</b>`, c.name, 26)
    for (const n of v.nurses) put(n.id, () => `<b class="is-nurse">${text(n.name)}</b>`, n.name, 6)
    // Only the closest speaker keeps a bubble, and only within the same room.
    const talker = v.patients
      .filter((p) => p.say && Math.hypot(p.x - (me?.x ?? 0), p.z - (me?.z ?? 0)) < 9)
      .sort((p, q) => Math.hypot(p.x - me!.x, p.z - me!.z) - Math.hypot(q.x - me!.x, q.z - me!.z))[0]
    for (const p of v.patients) {
      const say = p === talker ? p.say : '',
        urgent = p.arrest > 0,
        need = urgent
          ? 'CPR ' + p.arrest
          : p.trouble
            ? 'Help'
            : p.asleep
              ? 'Sleepwalking'
              : p.well
                ? p.stage === 'leave'
                  ? 'Going home'
                  : 'Cured'
                : p.need === 'rest' && p.site.startsWith('ward')
                  ? p.heal >= 1
                    ? 'Ready to go'
                    : 'Healing ' + Math.round(p.heal * 20) * 5 + '%'
                  : p.need
                    ? careLabel[p.plan[0] ?? p.need]
                    : ''
      const tone = urgent
          ? 'is-red'
          : p.trouble || p.hp < 35
            ? 'is-hot'
            : p.well || p.heal >= 1
              ? 'is-good'
              : '',
        level = Math.round(Math.max(0, p.mood) / 5) * 5,
        chief = p.stage !== 'leave' && p.need
      put(
        p.id,
        () =>
          (say ? `<q>${text(say)}</q>` : '') +
          `<span class="${tone}"><i>${text(first(p))}</i>${p.vip ? '<em>VIP</em>' : ''}${text(need)}</span>` +
          (chief && !urgent ? `<u style="--v:${level}%" class="${level < 35 ? 'is-low' : ''}"></u>` : ''),
        [say, tone, need, level, p.vip].join('|'),
        say || urgent ? 24 : 15,
      )
    }
  }
  private sound(v: View, t: number) {
    const op = this.op
    const loud = v.patients.filter((p) => p.stage === 'wait').length
    this.w.audio.loop('room', 'crowd', {
      gain: this.k > 0.5 ? 0.02 : 0.03 + Math.min(0.06, loud * 0.012),
      freq: 240,
    })
    if (op && major.includes(op.kind))
      this.every('pulse', 60 / (66 + op.stir * 60), () =>
        this.w.sfx('beep', undefined, { gain: 0.14, rate: 1.5 }),
      )
    if (op?.kind === 'cpr')
      this.every('pulse', 0.5, () =>
        this.w.sfx('beep', undefined, { gain: rhythm(op) === 1 ? 0.25 : 0.06, rate: 1 }),
      )
    for (const p of v.patients)
      if (p.arrest && !p.op && Math.floor(t * 1.2) !== Math.floor((t - 0.017) * 1.2)) {
        const a = this.actors.get(p.id)
        if (a) this.w.sfx('beep', { x: a.at.x, z: a.at.z }, { range: 40, rate: 1.3 })
      }
  }
}
