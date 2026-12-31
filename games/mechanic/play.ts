// First-person play: prediction, aiming, hand gestures, camera and gloves.
import * as T from 'three'
import type { World } from '../common/stage'
import { clamp, gap } from '../common/net'
import type { Emit } from '../common/fx'
import type { Sfx } from '../common/audio'
import { ImpactDriver, partSound } from './sound'
import {
  boltName,
  compressor,
  engineOf,
  fills,
  kinds,
  leadIds,
  leads,
  liftMax,
  machines,
  railZ,
  reach,
  roles,
  sealed,
  slots,
  sockets,
  swatches,
  widths,
  type Kind,
  type V3,
  type Verb,
} from './data'
import { hint, wireTo, type Task } from './plan'
import { Hand, Person, lookOf, type Pose } from './people'
import { Rig, lieQuat, slotQuat, type Hold } from './rig'
import {
  act,
  blockPos,
  boltIds,
  boltPos,
  broken,
  coast,
  exists,
  filled,
  fillPos,
  isOpen,
  leadPos,
  machinePos,
  mounted,
  partPos,
  slotPos,
  socketPos,
  splitBolt,
  torque,
  touch,
  whyNotOff,
  whyNotOn,
  whyNotTurn,
  type Op,
  type State,
} from './rules'
import type { View } from './sim'
import { alongN } from './models'
import { Cinema } from './cinema'
import { walk, type Walker } from './walk'
import type { BrushHit } from './paint'

export type Target = {
  id: string
  pos: T.Vector3
  n?: T.Vector3
  r: number
  name: string
  verb: string
  why?: string
}
type Grip = {
  kind: 'spin' | 'pull' | 'pump' | 'rail' | 'lid' | 'gun' | 'pour' | 'swing'
  id: string // control
  target: Target
  angle: number // handle on screen
  from: number // value when it started
  value: number
  dir: number // ratchet direction, 0 while undecided
  back: number
  sum: number
  t: number
  off: number
  popped?: boolean
}
export type Ping = { t: number; name: string; text: string; color: number; pos: T.Vector3; id: number }
const V = () => new T.Vector3(),
  a1 = V(),
  a2 = V(),
  a3 = V(),
  up = new T.Vector3(0, 1, 0),
  eul = new T.Euler(0, 0, 0, 'YXZ')
const v3 = (p: V3) => new T.Vector3(...p)
// Grip rotation of parts held in front of the chest, and how far apart the gloves sit.
const carry: Partial<Record<Kind, { rot: V3; wide: number; y?: number }>> = {
  wheel: { rot: [0, Math.PI / 2, 0], wide: 0.3 },
  disc: { rot: [0, Math.PI / 2, 0.2], wide: 0.16 },
  caliper: { rot: [0, 0.6, 0], wide: 0.07 },
  pads: { rot: [0, 0.7, 0], wide: 0.05 },
  battery: { rot: [0.15, 0, 0], wide: 0.14 },
  radiator: { rot: [0.1, 0, 0], wide: 0.42 },
  muffler: { rot: [0, Math.PI / 2, 0], wide: 0.2 },
  crank: { rot: [0, Math.PI / 2, 0], wide: 0.2 },
  piston: { rot: [0.2, 0.4, 0], wide: 0.055 },
  gasket: { rot: [0.9, 0, 0], wide: 0.16 },
  head: { rot: [0.25, Math.PI / 2, 0], wide: 0.2 },
  tbelt: { rot: [0, 0.3, 0], wide: 0.09 },
  cover: { rot: [0.4, Math.PI / 2, 0], wide: 0.2 },
  plug: { rot: [0.2, 0, 0.3], wide: 0.02 },
  belt: { rot: [0.2, 0.3, 0], wide: 0.13 },
  filter: { rot: [0.2, 0, 0], wide: 0.05 },
  tray: { rot: [0.35, 0, 0], wide: 0.32 },
  cat: { rot: [0.13, -0.12, 0], wide: 0.124 },
  mug: { rot: [0.18, -0.1, 0], wide: 0.072 },
  cone: { rot: [0.15, 0.28, 0], wide: 0.088 },
  ball: { rot: [0, 0, 0], wide: 0.083 },
}
const extras = ['scanner', 'brush', 'cat', 'mug', 'ball', 'lamp', 'blower', 'cone', '']
export class Play {
  rig: Rig
  cinema: Cinema
  m?: State
  view?: View
  me: Walker = { x: 0, z: 4, vx: 0, vz: 0 }
  yaw = 0
  pitch = -0.1
  target?: Target
  grip?: Grip
  mark?: { pos: T.Vector3; text: string }
  toast = { text: '', t: -9, bad: true }
  pings: Ping[] = []
  dial = { on: false, value: 0, lo: 0, hi: 0, name: '', known: false }
  gauge = { on: false, value: 0, name: '', lo: 0.8, hi: 1.05 }
  goggles = false
  manual = false
  scanPage = 0
  pinIndex = 0
  freestyle = false
  togglePins() {
    this.pinIndex = 0
    this.w.send({ type: 'locate', on: !this.view?.pins })
  }
  selectPin() {
    this.pinIndex = (this.pinIndex + 1) % Math.max(1, this.view?.pins?.length ?? 0)
    this.onUi()
  }
  toggleMods() {
    this.freestyle = !this.freestyle
    if (this.freestyle) {
      this.manual = false
      if (document.pointerLockElement === this.w.canvas) document.exitPointerLock()
    }
    this.onUi()
  }
  pinPosition(i: number) {
    const p = this.view?.pins?.[i]
    return p ? this.project(v3(p.at), true) : undefined
  }
  brushSize = 1
  private locate = -1
  private locateUntil = 0
  private contact?: BrushHit
  private previous?: BrushHit
  private sentPaint = 0
  ui = 0 // bumped when React should look again
  onUi = () => {}
  onPaint = () => {} // positions that change every frame
  did = new Set<'walk' | 'grab' | 'fit' | 'bolt' | 'tool' | 'machine'>()
  now = 0
  private seq = 0
  private pending: { s: number; op: Op }[] = []
  private hands: [Hand, Hand]
  private handRole = ''
  private born = false
  private eye = V()
  private lean = V()
  private leanK = 0
  private look = new T.Quaternion()
  private distance = 0.62
  private turnX = 0
  private turnY = 0
  private swayX = 0
  private swayY = 0
  private sentPose = 0
  private sentVal = 0
  private lastVal?: { id: string; v: number }
  private pressed = -1
  private cameFrom = { id: '', t: 0 } // so that letting go does not put it straight back
  private sticky = true
  private wind = 0
  private stepSound = 0
  private slip = 0
  private swing = 0
  private struck = false
  private people = new Map<
    string,
    { p: Person; role: string; x: number; z: number; yaw: number; speed: number; hose?: T.Mesh }
  >()
  private hintAge = 0
  private hintKey = ''
  private gunDir = 0
  private flow = 0
  private tilt = 0
  private clickAt = 0
  private driver: ImpactDriver
  private holdOf = new Map<string, Hold>()
  private hoses = new Map<string, T.InstancedMesh>()
  private gazed = { id: '', t: 0 }
  private station = -1
  constructor(readonly w: World) {
    this.driver = new ImpactDriver(w.audio)
    w.pointer = true
    w.camera.fov = 66
    w.camera.near = 0.03
    this.rig = new Rig(w)
    this.cinema = new Cinema(w, this.rig)
    this.hands = [
      new Hand(w.scene, -1, 0xf0b23c, 0x3f5f78, 'all'),
      new Hand(w.scene, 1, 0xf0b23c, 0x3f5f78, 'all'),
    ]
    w.onKey = (k) => this.down(k)
    w.onUp = (k) => this.up(k)
    w.onMove = (e) => this.move(e.movementX, e.movementY)
    w.onLook = undefined
    w.onWheel = (d) => {
      if (this.m && this.crew && this.tool === 'brush') {
        this.brushSize = clamp(this.brushSize - Math.sign(d), 0, widths.length - 1)
        this.onUi()
      } else this.distance = clamp(this.distance - Math.sign(d) * 0.05, 0.42, 0.95)
    }
    // Interior light: warm lamps, daylight through the roof and the big door.
    w.sky(0xcfe3ee, 260, 60, { top: 0x5d9bd6, clouds: 0.45, horizon: 0xdfe9ea })
    w.scene.environmentIntensity = 0.5
    w.hemi.intensity = 0.95
    w.hemi.color.setHex(0xfff1dc)
    w.hemi.groundColor.setHex(0x8a7a68)
    w.light.intensity = 4.6
    w.light.color.setHex(0xffe9c8)
    w.relight(0.32, 0.88, 0.5)
    w.shadowRadius = 8.5
    Object.assign(w.look, {
      exposure: 1,
      saturation: 1.12,
      contrast: 1.08,
      bloom: 0.5,
      ao: 1,
      aoRadius: 0.35,
      aoFar: 40,
      vignette: 0.26,
      shafts: 0.12,
      grain: 0.008,
    })
  }
  get id() {
    return this.w.id
  }
  get crew() {
    return this.m!.crew[this.id]
  }
  get held() {
    return this.m!.parts[this.crew.held]
  }
  get tool(): Kind | undefined {
    const p = this.held
    return p && kinds[p.k].tool ? p.k : undefined
  }
  can = (v: Verb) => this.crew.verbs.includes(v)

  // ---- State and prediction ----
  // Every snapshot replaces the model, then unconfirmed moves run again on top of it.
  receive(v: View) {
    if (v === this.view) return
    const first = !this.view || this.view.n !== v.n
    this.view = v
    const old = this.m
    this.m = structuredClone(v) as unknown as State
    for (const b of boltIds) this.m.bolts[b] ??= 0
    this.pending = first ? [] : this.pending.filter((p) => p.s > v.ack)
    if (first || !v.diagnostics) this.scanPage = 0
    if (first || v.phase !== 'work') {
      this.freestyle = false
      this.pinIndex = 0
    }
    if (this.pinIndex >= (v.pins?.length ?? 0)) this.pinIndex = 0
    for (const p of this.pending) act(this.m, this.id, p.op)
    if (this.lastVal && this.grip) act(this.m, this.id, ['val', this.lastVal.id, this.lastVal.v])
    touch(this.m)
    if (first) {
      this.pending = []
      this.driver.stop(false)
      this.grip = this.lastVal = undefined
      this.goggles = false
      this.locate = -1
      this.locateUntil = 0
      this.contact = this.previous = undefined
      this.pressed = -1
      this.sticky = true
      if (!old || v.phase === 'intro') {
        const c = v.crew[this.id]
        if (c && !this.born) {
          this.me.x = c.x
          this.me.z = c.z
          this.yaw = Math.atan2(c.x, c.z - 1)
          this.pitch = -0.16
          this.born = true
        }
      }
    }
    if (v.station !== this.station) {
      this.station = v.station
      this.w.audio.music((['lofi', 'cozy', 'party', null] as const)[v.station % 4], 0.5)
    }
  }
  do(op: Op, loud = true) {
    if (!this.m || this.m.phase !== 'work') return 'Wait'
    const why = act(this.m, this.id, op, (k, at, note) => this.effect(k, at, note))
    if (why) {
      if (loud) this.refuse(why)
      return why
    }
    if (op[0] === 'grab') this.did.add(kinds[this.m.parts[op[1]].k].tool ? 'tool' : 'grab')
    if (op[0] === 'grab' || op[0] === 'pull' || op[0] === 'stow') {
      this.locateUntil = 0
      this.turnX = this.turnY = 0
      this.previous = undefined
    }
    if (op[0] === 'place') this.did.add('fit')
    this.pending.push({ s: ++this.seq, op })
    this.w.send({ type: 'm', s: this.seq, o: op })
    this.onUi()
  }
  private set(id: string, v: number) {
    this.lastVal = { id, v }
    const why = act(this.m!, this.id, ['val', id, v], (k, at, note) => this.effect(k, at, note))
    if (why && this.now - this.toast.t > 0.8) this.refuse(why)
    return why
  }
  private flush(force = false) {
    const l = this.lastVal
    if (!l || (!force && this.now - this.sentVal < 0.04)) return
    this.sentVal = this.now
    const op: Op = ['val', l.id, +l.v.toFixed(4)]
    this.pending = this.pending.filter((p) => p.op[0] !== 'val' || p.op[1] !== l.id)
    this.pending.push({ s: ++this.seq, op })
    this.w.send({ type: 'm', s: this.seq, o: op })
  }
  refuse(why: string) {
    this.toast = { text: why, t: this.now, bad: true }
    this.w.audio.play('shopPlastic', { gain: 0.65, rate: 0.58, gap: 0.3 })
    this.onUi()
  }
  event(e: { type?: string; [k: string]: unknown }) {
    if (!this.m) return
    if (e.type === 'fx' && e.by !== this.id) this.effect(String(e.k), e.p as V3, e.note as string)
    else if (e.type === 'no') {
      this.pending = []
      this.refuse(String(e.why))
    } else if (e.type === 'back') {
      this.me.x = Number(e.x)
      this.me.z = Number(e.z)
      this.me.vx = this.me.vz = 0
    } else if (e.type === 'ping') {
      const p = e.p as V3
      this.pings = [
        ...this.pings.slice(-3),
        {
          t: this.now,
          name: String(e.name),
          text: String(e.text),
          color: Number(e.color),
          pos: v3(p),
          id: this.now,
        },
      ]
      this.w.sfx('pop', { x: p[0], y: p[1], z: p[2] }, { gain: 1.4 })
      this.onUi()
    } else if (e.type === 'role') {
      this.w.audio.play('powerup')
      this.onUi()
    }
  }
  // Sound and particles for every event, own or from the crew.
  effect(k: string, p: V3, note = '') {
    const { w } = this,
      at = { x: p[0], y: p[1], z: p[2] },
      heavy = note in kinds ? kinds[note as Kind].weight : 0.1,
      contact = partSound[note as Kind] ?? 'shopPlastic',
      rate = 1.18 - heavy * 0.5
    const spark = (n: number, o: Partial<Emit> = {}) =>
      w.fx.burst('sparks', p[0], p[1], p[2], { n, size: 0.02, speed: 3, ...o })
    const puff = (n: number, o: Partial<Emit> = {}) =>
      w.fx.burst('dust', p[0], p[1], p[2], { n, size: 0.14, speed: 0.6, alpha: 0.28, ...o })
    if (k === 'kaboom') {
      w.shake(0.6)
      w.audio.play('explosion')
      w.fx.burst('shock', ...p, { size: 1.4 })
      w.fx.burst('fire', p[0], p[1] + 0.55, p[2], { n: 48, speed: 5, size: 1.2, life: 0.7 })
      w.fx.burst('smoke', p[0], p[1] + 0.8, p[2], { n: 24, speed: 2, size: 1.25, life: 2 })
      spark(48, { speed: 6 })
    } else if (k === 'rev') {
      w.audio.play('shopIgnition', { rate: note === 'sport' ? 1.45 : 1 })
      w.shake(note === 'sport' ? 0.17 : 0.07)
      const flame = this.m?.mods.exhaust || note === 'sport'
      for (const x of [-0.48, 0.48])
        w.fx.burst(flame ? 'fire' : 'smoke', x, p[1] - 0.28, -2.24, {
          dir: [x * 0.1, 0.1, -1],
          speed: flame ? 5 : 1.8,
          n: 18,
          size: 0.36,
          life: 0.6,
        })
      spark(8)
    } else if (k === 'play') {
      if (note === 'cat') {
        w.sfx('pop', at, { rate: 0.9 })
        w.fx.burst('confetti', p[0], p[1], p[2], {
          n: 8,
          size: 0.017,
          speed: 0.8,
          color: [0xf65278, 0xffcc96],
        })
      } else if (note === 'mug') w.sfx('shopPour', at, { gain: 0.55, rate: 1.3 })
      else if (note === 'lamp') w.sfx('toggle', at)
      else if (note === 'blower') w.sfx('shopPressure', at, { gain: 0.9, rate: 1.35 })
    } else if (k === 'wash') w.sfx('splash', at)
    else if (k === 'grab') w.sfx(contact, at, { gain: 0.58, rate, range: 12 })
    else if (k === 'off') {
      w.sfx('shopThread', at, { gain: 0.9, rate })
      w.sfx(contact, at, { gain: 0.74, rate, range: 15 })
      puff(4)
    } else if (k === 'on') {
      w.sfx(contact, at, { gain: 0.94, rate, range: 18 })
      if (heavy > 0.3) w.sfx('shopSocket', at, { gain: 0.54 })
      if (heavy > 0.3) w.shake(0.12 * heavy)
      puff(5)
      const id = Object.keys(this.m!.parts).find(
        (i) =>
          this.m!.parts[i].k === note && Math.hypot(...partPos(this.m!, i).map((v, j) => v - p[j])) < 0.02,
      )
      if (id) this.rig.bump(id)
    } else if (k === 'aside') w.sfx(contact, at, { gain: 0.55, rate })
    else if (k === 'belt') w.sfx('shopSocket', at, { gain: 0.55 })
    else if (k === 'unplug') {
      w.sfx('shopPlastic', at, { rate: 1.23 })
    } else if (k === 'hose') {
      w.sfx('shopPressure', at)
      w.sfx('shopPour', at, { gain: 0.72 })
      w.fx.burst('splash', p[0], p[1], p[2], { n: 16, size: 0.035, speed: 1.6, color: [0x5fe07a, 0x9bf0a6] })
    } else if (k === 'spark') {
      spark(12)
      w.sfx('relay', at, { gain: 1.4 })
    } else if (k === 'plug') {
      w.sfx('shopSocket', at)
    } else if (k === 'snug') w.sfx('shopSocket', at, { rate: 0.85 })
    else if (k === 'snap') {
      w.sfx('shopShear', at)
      spark(18)
      w.shake(0.25)
      if (this.grip?.id.includes(':')) {
        this.toast = { text: 'Snapped! Too much torque', t: this.now, bad: true }
        this.release()
      }
    } else if (k === 'hit') {
      w.sfx('shopHammer', at, { rate, range: 23 })
      spark(6, { speed: 2 })
      w.fx.burst('dust', p[0], p[1], p[2], { n: 6, color: [0x8a4a22, 0x5e3218], size: 0.09, speed: 0.8 })
      w.shake(0.1)
    } else if (k === 'freed') {
      w.sfx('shopSteel', at, { rate: 0.7 })
      w.fx.burst('dust', p[0], p[1], p[2], { n: 16, color: [0x8a4a22, 0x5e3218], size: 0.2, speed: 1.2 })
    } else if (k === 'rip') {
      w.sfx('shopShear', at, { gain: 0.84, rate: 1.3 })
      spark(10)
      w.shake(0.2)
      this.toast = { text: 'You ripped off the ' + leads[note]?.name.toLowerCase(), t: this.now, bad: true }
    } else if (k === 'creak') w.audio.play('shopThread', { rate: 0.52, gain: 0.9, gap: 0.25 })
    else if (k === 'lifted') w.sfx('shopSteel', at, { rate: 0.7 })
    else if (k === 'seated') {
      w.sfx('thud', at, { gain: 1.4 })
      w.sfx('shopSteel', at, { rate: 0.6 })
      w.shake(0.25)
      puff(12, { size: 0.3 })
    } else if (k === 'bonk') w.sfx('shopSteel', at, { gain: 0.6, rate: 0.8 })
    else if (k === 'hydraulic') w.sfx('shopPressure', at)
    else if (k === 'slam') {
      w.sfx('thud', at, { gain: 1.2 })
      w.sfx('shopSteel', at, { gain: 0.85, rate: 0.7 })
    } else if (k === 'land')
      w.sfx(contact, at, {
        gain: 0.49 + heavy * 0.74,
        rate,
        range: 18,
      })
    else if (k === 'bin') {
      w.sfx('shopSteel', at, { rate: 0.77 })
      w.sfx('shopSocket', at, { rate: 1.32 })
      w.fx.burst('confetti', p[0], p[1] + 0.3, p[2], { n: 24, size: 0.05, speed: 3 })
    } else if (k === 'stick') w.sfx('shopSteel', at, { gain: 0.8, rate: 1.4 })
    else if (k === 'shake') w.sfx('whoosh', at)
    else if (k === 'found') w.sfx('sonar', at, { gain: 1.2 })
  }

  // ---- Input ----
  private down(k: string) {
    const m = this.m
    if (!m) return
    if (m.phase !== 'work') {
      if (k === 'Space' || k === 'Enter' || k === 'Mouse0') this.w.send({ type: 'ready' })
      return
    }
    if (k === 'KeyL') return this.togglePins()
    if (k === 'KeyJ') return this.toggleMods()
    if (k === 'KeyN' && this.view?.pins) return this.selectPin()
    if (k === 'Mouse0') return this.press()
    if (k === 'KeyG') {
      this.locate = (this.locate + 1) % extras.length
      this.locateUntil = this.now + 9
      this.w.audio.play('tap')
      this.onUi()
    }
    if (k === 'KeyV' && this.view?.diagnostics) {
      this.scanPage = (this.scanPage + 1) % Math.max(1, Math.ceil(this.view.diagnostics.length / 4))
      this.onUi()
    }
    if (this.tool === 'brush') {
      if (k === 'Mouse2') {
        this.rig.brushColor = (this.rig.brushColor + 1) % (swatches.length + 1)
        this.previous = undefined
        this.w.audio.play('pop', { gain: 0.46 })
        this.onUi()
      }
      if (k === 'Backspace') this.do(['wash'])
    }
    if (k === 'Mouse2' && this.tool === 'gun') {
      this.gunDir = this.gunDir === 1 ? -1 : 1
      this.w.audio.play('shopSocket', { rate: this.gunDir === 1 ? 1.32 : 1, gain: 0.55 })
      this.onUi()
    }
    if (/^Digit[123]$/.test(k)) this.do(['stow', Number(k[5]) - 1])
    if (k === 'KeyQ') this.putDown(0)
    if (k === 'KeyE' || k === 'KeyR') {
      this.manual = !this.manual
      this.w.audio.play('paper')
      this.onUi()
    }
    if (k === 'KeyF') {
      if (!this.can('xray')) return this.refuse('Only the goggles can see hidden faults')
      this.goggles = !this.goggles
      this.w.audio.play(this.goggles ? 'power' : 'powerdown', { gain: 0.6 })
      this.onUi()
    }
    if (k === 'Space' && this.crew.role === 'magnet') this.do(['shake'])
    if (k === 'KeyT' || k === 'Mouse1') this.callOut()
  }
  private callOut() {
    const t = this.target ?? this.pick(true),
      p = t?.pos ?? this.eye.clone().addScaledVector(this.forward(a1), 2)
    this.w.send({ type: 'ping', id: t?.id ?? '', p: [p.x, p.y, p.z] })
  }
  private up(k: string) {
    if (k !== 'Mouse0') return
    this.previous = undefined
    if (this.grip) return this.release()
    if (!this.m || this.pressed < 0) return
    const long = this.now - this.pressed
    this.pressed = -1
    const c = this.crew
    if (c.lead) {
      if (this.sticky || long >= 0.28) return this.plugOrDrop()
      this.sticky = true
      return
    }
    if (!this.held || this.tool) return
    // A quick click keeps the part in the hands. A second click or a held button lets go of it.
    const back = this.target?.id === this.cameFrom.id && this.now - this.cameFrom.t < 1
    if (!this.sticky && (long < 0.28 || back)) {
      this.sticky = true
      return
    }
    const t = this.target
    if (t?.id.startsWith('s:') && !t.why) {
      this.do(['place', t.id.slice(2)])
      return
    }
    if (t?.why && t.id.startsWith('s:')) {
      this.sticky = true
      return this.refuse(t.why)
    }
    this.putDown(this.wind)
  }
  private plugOrDrop() {
    const t = this.target,
      id = this.crew.lead
    if (t?.id.startsWith('k:') && !(t.id === this.cameFrom.id && this.now - this.cameFrom.t < 1.2)) {
      if (!t.why && !this.do(['plug', t.id.slice(2)])) return
      if (t.why) this.refuse(t.why)
    }
    if (id && id !== 'scanner' && this.crew.lead) this.do(['loose'])
  }
  private paint() {
    const hit = this.contact,
      prev = this.previous
    if (!hit) {
      this.previous = undefined
      return
    }
    if (prev && (this.now - this.sentPaint < 0.04 || Math.hypot(hit.x - prev.x, hit.y - prev.y) < 3)) return
    this.sentPaint = this.now
    if (this.do(['paint', hit.x, hit.y, this.rig.brushColor, this.brushSize, prev ? 1 : 0])) {
      this.pressed = -1
      return
    }
    this.previous = hit
    this.w.audio.play('paper', { gain: 0.4, rate: 0.7, gap: 0.13 })
  }
  private press() {
    const t = this.target,
      m = this.m!
    this.pressed = this.now
    this.wind = 0
    if (this.crew.lead) {
      // A new press is a deliberate reconnect, even just after pulling the cable free.
      this.cameFrom = { id: '', t: 0 }
      this.sticky = true
      return
    }
    if (this.tool === 'brush') return this.paint()
    if (this.held && ['cat', 'mug', 'lamp', 'blower'].includes(this.held.k)) {
      this.pressed = -1
      this.do(['play'])
      return
    }
    if (this.held && !this.tool) return
    if (this.tool === 'hammer') {
      this.swing = 1
      this.struck = false
      if (!t || t.id.startsWith('p:')) return
    }
    if (!t) {
      // Whatever sticks to the magnet can be plucked off.
      const stuck = Object.keys(m.parts).find((i) => m.parts[i].stuck && m.parts[i].by === this.id)
      if (stuck && !this.held) this.sticky = !this.do(['grab', stuck])
      this.pressed = -1
      return
    }
    if (t.why) return this.refuse(t.why)
    const [kind, key] = [t.id.slice(0, 2), t.id.slice(2)]
    const start = (g: Partial<Grip> & Pick<Grip, 'kind' | 'id'>, value: number) => {
      this.clickAt = 0
      this.grip = {
        target: t,
        angle: -Math.PI / 2,
        from: value,
        value,
        dir: 0,
        back: 0,
        sum: 0,
        t: 0,
        off: 0,
        ...g,
      }
      this.do(['use', g.id], false)
      this.onUi()
    }
    if (kind === 'p:') {
      this.cameFrom = { id: 's:' + m.parts[key].at, t: this.now }
      if (!this.do(['grab', key])) this.sticky = kinds[m.parts[key].k].tool ?? false
      this.pressed = kinds[m.parts[key].k].tool || ['mug', 'cat'].includes(m.parts[key].k) ? -1 : this.now
      this.gunDir = 0
    } else if (kind === 'l:') {
      const l = m.leads[key]
      if (!l.at) {
        if (!this.do(['pull', key])) this.sticky = false
      } else {
        if (this.held) this.asideFor(t)
        if (!this.held) start({ kind: 'pull', id: t.id }, 0)
      }
    } else if (kind === 'b:') {
      const v = m.bolts[key] ?? 0
      if (this.tool) this.w.audio.play('shopSocket', { gain: 0.64 })
      if (this.tool === 'gun') {
        const dir = this.gunDir || (v > 0.5 ? -1 : 1)
        start({ kind: 'gun', id: key, dir }, v)
      } else start({ kind: 'spin', id: key }, v)
    } else if (kind === 'f:') start({ kind: 'pour', id: key }, 0)
    else if (kind === 'm:') {
      if (key === 'laptop') {
        if (m.leads.scanner.at) {
          this.scanPage = 0
          this.toast = { text: 'Live results on your work order', t: this.now, bad: false }
          this.w.audio.play('sonar')
        } else if (!this.do(['pull', 'scanner'])) this.sticky = false
        return
      }
      if (key === 'radio') {
        this.w.send({ type: 'radio' })
        this.w.audio.play('toggle')
        return
      }
      if (key === 'rail') {
        start({ kind: 'rail', id: 'rail' }, m.u)
        this.grip!.off = this.handAt(t.pos.distanceTo(this.eye), a1).x - m.u
        return
      }
      if (this.held) this.asideFor(t)
      const value =
        { lift: m.lift, drop: m.lift, winch: m.hook, hood: m.hood, key: m.key, cama: m.cam.a, camb: m.cam.b }[
          key
        ] ?? 0
      this.did.add('machine')
      start({ kind: key === 'lift' ? 'pump' : key === 'hood' ? 'lid' : 'spin', id: key }, value)
    }
  }
  // Tools end up right next to the work when a hand is needed.
  private asideFor(t: Target) {
    if (!this.tool) return
    const d = a1.set(this.me.x - t.pos.x, 0, this.me.z - t.pos.z).normalize()
    this.do([
      'drop',
      clamp(t.pos.x + d.x * 0.16, this.me.x - 1.1, this.me.x + 1.1),
      Math.max(0.4, t.pos.y + 0.12),
      clamp(t.pos.z + d.z * 0.16, this.me.z - 1.1, this.me.z + 1.1),
      0,
      0,
      0,
    ])
  }
  private putDown(power: number) {
    const c = this.crew
    if (c.lead) return void this.do(['loose'])
    if (!c.held) return
    const at = this.handAt(this.distance, a1),
      f = this.forward(a2),
      s = 1.2 + power * 7.5
    if (power > 0.15) this.w.audio.play('whoosh', { gain: 0.5 + power * 0.6 })
    this.do([
      'drop',
      at.x,
      at.y,
      at.z,
      f.x * (power ? s : 0.3) + this.me.vx * 0.6,
      f.y * (power ? s : 0) + power * 1.8,
      f.z * (power ? s : 0.3) + this.me.vz * 0.6,
    ])
    this.wind = 0
  }
  private release() {
    const g = this.grip
    if (!g) return
    this.driver.stop(!this.w.props.paused)
    this.flush(true)
    this.grip = this.lastVal = undefined
    this.pressed = -1
    this.do(['free'], false)
    if (g.id === 'key' && this.m!.key < 1) this.do(['val', 'key', 0], false)
    this.onUi()
  }
  private move(dx: number, dy: number) {
    const mirror = this.mirrored ? -1 : 1
    dx = clamp(dx, -220, 220) * mirror
    dy = clamp(dy, -220, 220)
    const g = this.grip
    if (!g || g.kind === 'rail' || g.kind === 'gun') {
      if (this.w.key('Mouse2') && this.held && !this.tool) {
        this.turnX += dx * 0.008
        this.turnY += dy * 0.008
        return
      }
      const k = g ? 0.0011 : 0.0021
      this.yaw -= dx * k
      this.pitch = clamp(this.pitch - dy * k, -1.5, 1.5)
      this.swayX += dx
      this.swayY += dy
      return
    }
    this.gesture(g, dx * mirror, dy)
  }
  get mirrored() {
    return this.crew?.role === 'goggles'
  }
  // Mouse motion becomes hand motion on whatever is gripped.
  private gesture(g: Grip, dx: number, dy: number) {
    const m = this.m!
    if (g.kind === 'spin') {
      const R = 74,
        x = Math.cos(g.angle) * R + dx,
        y = Math.sin(g.angle) * R + dy
      if (Math.hypot(x, y) < 12) return
      const a = Math.atan2(y, x)
      let d = gap(a, g.angle)
      d = clamp(d, -1.1, 1.1)
      g.angle += d
      g.sum += d
      if (g.id === 'winch' || g.id === 'drop' || g.id.startsWith('cam') || g.id === 'key') {
        if (g.id === 'winch') {
          this.tick(d, 0.5, 'shopRatchet', 0.87, 0.69)
          if (this.set('winch', m.hook + (d / 6.2832) * 0.2)) g.sum = 0
        } else if (g.id === 'drop') {
          this.tick(d, 0.9, 'shopPressure', 0.52, 0.81)
          this.set('drop', m.lift - Math.abs(d) * 0.075)
        } else if (g.id === 'key') {
          this.set('key', clamp(m.key + d * 0.42, 0, 1))
        } else {
          this.tick(d, 0.35, 'shopThread')
          this.set(g.id, m.cam[g.id[3] as 'a' | 'b'] + d)
        }
        return
      }
      const [key] = splitBolt(g.id),
        def = slots[key]
      // The first clear movement sets the ratchet. Going back only clicks.
      if (!g.dir && Math.abs(g.sum) > 0.4) {
        g.dir = Math.sign(g.sum)
        if (!def.hand) this.w.audio.play('shopRatchet', { gain: 0.7 })
      }
      if (g.dir && !def.hand && Math.sign(d) !== g.dir) {
        g.back += Math.abs(d)
        this.tick(d, 0.19, 'shopRatchet', 0.78)
        if (g.back > 5) {
          g.dir = -g.dir
          g.back = 0
        }
        return
      }
      g.back = Math.max(0, g.back - Math.abs(d))
      const v = m.bolts[g.id] ?? 0,
        q = torque(v)
      // Tight bolts answer slower, so the green zone can be hit by feel.
      const gain = v < 1 ? 1 / 12.566 : (1 / 7.85) * (d > 0 ? 1 / (1 + q * 0.004) : 1.35),
        next = Math.max(0, v + d * gain)
      this.tick(d, v < 1 ? 0.5 : 0.35, 'shopThread', def.hand ? 0.38 : 0.58 + q / 360, 0.82 + q / 250)
      this.set(g.id, next)
      if (v > 0.03 && next <= 0.03) this.w.audio.play('shopSocket', { rate: 1.26 })
      if (g.sum * g.dir > 4) this.did.add('bolt')
      return
    }
    if (g.kind === 'pull') {
      if (g.popped) return
      g.sum = Math.hypot((g.off += dx), (g.value += dy))
      if (Math.abs(g.sum - g.back) > 14) {
        g.back = g.sum
        this.w.audio.play('shopThread', { gain: 0.5, rate: 0.64 + g.sum / 230, gap: 0.055 })
      }
      if (g.sum > 105) {
        const id = g.target.id.slice(2)
        g.popped = true
        this.cameFrom = { id: 'k:' + this.m!.leads[id].at, t: this.now }
        this.grip = undefined
        this.do(['free'], false)
        if (!this.do(['pull', id])) this.sticky = true
        this.pressed = this.now
      }
      return
    }
    if (g.kind === 'pump') {
      const before = g.off
      g.off = clamp(g.off + dy / 170, 0, 1)
      const stroke = g.off - before
      if (stroke > 0 && !this.set('lift', Math.min(liftMax, m.lift + stroke * 0.24)))
        this.tick(stroke * 6, 2.4, 'shopPump', 0.92, 0.92 + m.lift * 0.12)
      return
    }
    if (g.kind === 'lid') {
      const v = clamp(m.hood - dy / 300, 0, 1)
      if (v > 0.97 && m.hood <= 0.97) this.w.audio.play('shopSocket', { gain: 0.82, rate: 0.65 })
      this.set('hood', v)
      return
    }
    if (g.kind === 'pour') g.off = clamp(g.off + dy / 230, 0, 1)
  }
  private tick(d: number, every: number, name: Sfx, gain = 0.6, rate = 1) {
    this.clickAt += Math.abs(d)
    if (this.clickAt < every) return
    this.clickAt = 0
    this.w.audio.play(name, { gain, rate, gap: 0.02 })
  }

  // ---- Aiming ----
  forward(out: T.Vector3) {
    return out.set(
      -Math.sin(this.yaw) * Math.cos(this.pitch),
      Math.sin(this.pitch),
      -Math.cos(this.yaw) * Math.cos(this.pitch),
    )
  }
  private handAt(d: number, out: T.Vector3) {
    this.forward(out)
    return out.multiplyScalar(d).add(this.eye)
  }
  private targets(all: boolean): Target[] {
    const m = this.m!,
      c = this.crew,
      out: Target[] = [],
      p = this.held,
      tool = this.tool
    const add = (id: string, pos: V3, r: number, name: string, verb: string, n?: V3, why?: string) =>
      out.push({ id, pos: v3(pos), r, name, verb, n: n && v3(n).normalize(), why })
    const nearby = (q: V3) => Math.hypot(q[0] - this.eye.x, q[2] - this.eye.z) < reach + 0.2
    if (c.lead && !all) {
      const f = leads[c.lead].family
      for (const k in sockets) {
        const s = sockets[k]
        if (s.family !== f || (s.engine && !m.parts[k[0]])) continue
        const taken = Object.values(m.leads).some((l) => l.at === k),
          why = taken
            ? 'Something is already there'
            : s.on && slots[s.on] && !filled(m, s.on)
              ? 'The part is missing'
              : s.engine && c.lead !== 'hook' && m.parts[k[0]].at !== 'engine'
                ? 'The engine is not in the car'
                : undefined
        add(
          'k:' + k,
          socketPos(m, k),
          f === 'hook' || f === 'scanner' ? 0.3 : 0.075,
          leads[c.lead].name,
          f === 'scanner' ? 'Connect and scan' : 'Connect',
          f === 'hook' ? undefined : s.n,
          why,
        )
      }
      return out
    }
    if (p && !tool && !all) {
      for (const k in slots) {
        const d = slots[k]
        if (d.accepts !== p.k || !exists(m, k) || filled(m, k)) continue
        const pos = slotPos(m, k)
        if (nearby(pos)) add('s:' + k, pos, 0.3, kinds[p.k].name, 'Fit', d.n, whyNotOn(m, k))
      }
      return out
    }
    if (tool === 'oil' || tool === 'cool') {
      const e = mounted(m)
      if (isOpen(m) && (tool === 'cool' ? filled(m, 'radiator') : e))
        add('f:' + tool, fillPos(m, tool, e || 'a'), 0.16, fills[tool].name, 'Hold and tilt', [0, 1, 0])
    }
    const bolts = tool === 'ratchet' || tool === 'gun' || !tool || all
    if (bolts)
      for (const id of boltIds) {
        const [k, i] = splitBolt(id),
          d = slots[k]
        if (!exists(m, k) || sealed(k) || !filled(m, k) || (!tool && !d.hand && !all) || (d.hand && tool))
          continue
        const pos = boltPos(m, k, i)
        if (!nearby(pos)) continue
        const v = m.bolts[id] ?? 0
        if (d.hand && v < 0.02) continue
        add(
          'b:' + id,
          pos,
          d.cls === 'wheel' ? 0.06 : 0.052,
          boltName[d.cls],
          v > 0.95 ? 'Turn' : 'Tighten',
          d.n,
          whyNotTurn(m, c, id),
        )
      }
    // A plain look at bolts with empty hands still says what they need.
    if (!tool && !all)
      for (const id of boltIds) {
        const [k, i] = splitBolt(id),
          d = slots[k]
        if (d.hand || !exists(m, k) || sealed(k) || !filled(m, k) || d.cls === 'plug') continue
        const pos = boltPos(m, k, i)
        if (nearby(pos))
          add(
            'b:' + id,
            pos,
            0.028,
            boltName[d.cls],
            'Turn',
            d.n,
            this.can('turn') ? 'Needs the ratchet' : 'Not your job',
          )
      }
    for (const [id, q] of Object.entries(m.parts)) {
      if (q.at === 'bin' || (q.by && !(q.stuck && q.by !== this.id)) || q.k === 'block') continue
      if (sealed(q.at)) continue
      const d = kinds[q.k],
        s = slots[q.at],
        pos = q.by ? ([m.crew[q.by]?.x ?? 0, 1.1, m.crew[q.by]?.z ?? 0] as V3) : partPos(m, id)
      if (!nearby(pos)) continue
      if (
        s &&
        s.zone !== 'side' &&
        s.zone !== 'under' &&
        s.engine &&
        m.parts[engineOf(q.at)].at === 'engine' &&
        !isOpen(m)
      )
        continue
      if (tool === 'hammer' && q.k === 'cat') continue
      if (tool === 'hammer' && q.rust && s) {
        const cover = s.over.find((o) => filled(m, o))
        add('p:' + id, pos, 0.2, d.name, 'Hit it', s.n, cover ? 'Something is in the way' : undefined)
        continue
      }
      if (tool && !d.tool && !all && !s && q.still && q.fresh) continue
      const why = !d.prop && !this.can(d.verb) ? 'Not your job' : s ? whyNotOff(m, q.at) : undefined,
        size =
          {
            wheel: 0.27,
            disc: 0.15,
            battery: 0.14,
            radiator: 0.2,
            muffler: 0.17,
            head: 0.18,
            crank: 0.17,
            cover: 0.14,
            tray: 0.24,
            oil: 0.15,
            cool: 0.15,
            gun: 0.11,
            belt: 0.1,
            tbelt: 0.12,
            cat: 0.195,
            cone: 0.2,
            ball: 0.11,
            brush: 0.126,
            mug: 0.095,
            lamp: 0.1,
            blower: 0.13,
          }[q.k as string] ?? 0.075
      add(
        'p:' + id,
        pos,
        size,
        (q.bad ? 'Worn ' : '') + (q.bad ? d.name.toLowerCase() : d.name),
        'Take',
        s?.n,
        why,
      )
    }
    for (const id of leadIds) {
      const l = m.leads[id]
      if (l.by) continue
      const pos = leadPos(m, id)
      if (!nearby(pos) || (id !== 'hook' && id !== 'scanner' && !isOpen(m))) continue
      const why =
        id === 'scanner'
          ? undefined
          : id === 'hook'
            ? !this.can('heavy') && !this.can('wire')
              ? 'Not your job'
              : m.load && !m.parts[m.load].at
                ? 'The engine is hanging on it'
                : undefined
            : !this.can('wire')
              ? 'Not your job'
              : undefined
      add(
        'l:' + id,
        pos,
        id === 'hook' ? 0.14 : leads[id].family === 'spark' ? 0.045 : 0.06,
        leads[id].name,
        l.at ? 'Hold and pull' : 'Take',
        id === 'hook' || id === 'scanner' ? undefined : [0, 1, 0],
        why,
      )
    }
    for (const id in machines) {
      const q = machines[id]
      if (id === 'hood' && m.lift > 0.5) continue
      if (id === 'drop' && m.lift < 0.01) continue
      const pos = machinePos(m, id)
      if (!nearby(pos)) continue
      const machine = ['lift', 'drop', 'winch'].includes(id)
      add(
        'm:' + id,
        pos,
        id === 'laptop' ? 0.32 : id === 'hood' ? 0.2 : 0.11,
        q.name,
        {
          lift: 'Hold and pump',
          drop: 'Hold and turn',
          winch: 'Hold and crank',
          hood: m.hood > 0.5 ? 'Pull down' : 'Lift',
          key: 'Hold and turn',
          radio: 'Next station',
          laptop: m.leads.scanner.at ? 'Read scan' : 'Take diagnostic cable',
        }[id]!,
        id === 'hood' ? undefined : q.n,
        machine && !this.can('machine') ? 'Not your job' : undefined,
      )
    }
    if (m.load && !m.parts[m.load].at)
      add(
        'm:rail',
        blockPos(m, m.load),
        0.34,
        'Hanging engine',
        'Hold and walk',
        undefined,
        this.can('heavy') ? undefined : 'Not your job',
      )
    if (m.parts.b && filled(m, 'b.head') && !filled(m, 'b.tbelt'))
      add('m:camb', machinePos(m, 'camb'), 0.1, 'Cam wheel', 'Hold and turn', [0, 0, 1])
    return out
  }
  private aim() {
    const before = this.target
    this.contact = this.tool === 'brush' ? this.rig.paintwork?.hit(this.eye, this.forward(a1)) : undefined
    if (this.contact)
      this.target = { id: 'paint', pos: this.contact.point, r: 0.05, name: 'Bodywork', verb: 'Hold to paint' }
    else if (this.held && kinds[this.held.k].prop && !['ball', 'cone'].includes(this.held.k))
      this.target = undefined
    else this.target = this.pick()
    if (before?.id !== this.target?.id || before?.why !== this.target?.why) this.onUi()
  }
  private pick(all = false): Target | undefined {
    const f = this.forward(a1)
    let best: Target | undefined,
      low = 1e9
    for (const t of this.targets(all)) {
      const d = a2.copy(t.pos).sub(this.eye),
        along = d.dot(f)
      if (along < 0.12 || along > reach) continue
      if (t.n && d.normalize().dot(t.n) > -0.06) continue
      const off = a2.copy(t.pos).sub(this.eye).addScaledVector(f, -along).length()
      const r = t.r + along * 0.012
      if (off > r) continue
      const score =
        off / r +
        along * 0.12 +
        (t.r > 0.1 ? 0.7 : 0) +
        (t.why === 'Not your job' ? 0.35 : 0) +
        (this.target?.id === t.id ? -0.2 : 0)
      if (score < low) {
        low = score
        best = t
      }
    }
    return best
  }

  // ---- Frame ----
  frame = (dt: number, t: number) => {
    const { w } = this
    this.now = t
    this.receive(w.props.state as View)
    const m = this.m
    if (!m?.crew[this.id]) {
      this.driver.stop(false)
      this.hands.forEach((h) => h.show(false))
      return
    }
    if (w.props.paused && this.grip) this.release()
    for (const p of Object.values(m.parts)) coast(m, p, dt)
    const work = m.phase === 'work' || (m.phase === 'intro' && m.t > 3.4)
    this.gear()
    if (work) this.play(m, dt, t)
    else if (this.grip) this.release()
    this.rig.load(m)
    this.cinema.update(this.view!, m, dt, t)
    const holds = (this.holdOf = this.holds(m, t))
    this.rig.scan = this.view!.scan
    this.rig.xray = this.goggles && this.can('xray') && m.phase === 'work'
    this.rig.pulse(t)
    this.rig.hot = work
      ? (this.grip?.target.id ?? (this.target && !this.target.why ? this.target.id : ''))
      : ''
    this.rig.ghostKey =
      work && this.target?.id.startsWith('s:') && !this.target.why ? this.target.id.slice(2) : ''
    const g = this.grip
    this.rig.update(m, dt, t, holds, {
      ...(g?.id === 'winch' ? { winch: -g.angle - Math.PI / 2 } : {}),
      pump:
        g?.kind === 'pump'
          ? g.off * 0.75
          : Object.values(m.crew).some((c) => c.use === 'lift' && c.id !== this.id)
            ? 0.4 + Math.sin(t * 9) * 0.35
            : 0,
    })
    this.others(m, dt, t)
    this.gloves(dt, t, work)
    w.canvas.style.transform = this.mirrored && work ? 'scaleX(-1)' : ''
    const look = w.look
    look.saturation += ((this.rig.xray ? 0.25 : 1.12) - look.saturation) * (1 - Math.exp(-dt * 9))
    look.exposure += ((this.rig.xray ? 0.7 : 1) - look.exposure) * (1 - Math.exp(-dt * 9))
    if (!this.cinema.active) {
      w.shadowRadius = 8.5
      w.focus = a1.set(clamp(this.me.x * 0.5, -2, 2), 0, clamp(this.me.z * 0.5, -1, 2)).clone()
    }
    this.onPaint()
    w.audio.intensity = m.phase === 'work' ? (m.left < 45 ? 0.95 : 0.55) : 0.35
    if (m.phase === 'work' && m.left < 10 && Math.ceil(m.left) !== Math.ceil(m.left + dt))
      w.audio.play('tap', { gain: 1.2, rate: 1.4 })
  }
  private gear() {
    const role = this.crew.role
    if (role === this.handRole) return
    this.handRole = role
    this.hands.forEach((h) => {
      h.root.removeFromParent()
      h.arm.removeFromParent()
    })
    const glove = {
      all: 0xf0b23c,
      magnet: 0xe0392c,
      muscle: 0x5fd068,
      goggles: 0x58b8e8,
      skater: 0xffd23f,
      hose: 0xb07cf0,
      boss: 0xf4ead8,
    }[role]
    this.hands = [
      new Hand(this.w.scene, -1, glove, 0x3f5f78, role),
      new Hand(this.w.scene, 1, glove, 0x3f5f78, role),
    ]
  }
  private play(m: State, dt: number, t: number) {
    const { w, me } = this,
      c = this.crew,
      g = this.grip
    // Legs
    const busy = g && g.kind !== 'rail' && g.kind !== 'gun',
      low = !!w.key('KeyC', 'ControlLeft'),
      side = this.mirrored ? -1 : 1,
      load = this.held ? kinds[this.held.k].weight : 0
    const res = walk(
      m,
      me,
      c.role,
      busy ? 0 : w.steer * side,
      busy ? 0 : w.throttle,
      this.yaw,
      { low, load },
      dt,
    )
    const speed = Math.hypot(me.vx, me.vz)
    if (res.wet && speed > 1.6 && t - this.slip > 2.5) {
      this.slip = t
      w.audio.play('swipe')
      w.shake(0.3)
      this.toast = { text: 'Slippery!', t, bad: true }
    }
    if (res.bump > 3.2) {
      w.audio.play('bump', { gap: 0.3 })
      w.shake(0.16)
    }
    this.stepSound += speed * dt
    if (this.stepSound > (c.role === 'skater' ? 1.6 : 0.85)) {
      this.stepSound = 0
      w.audio.play(c.role === 'skater' ? 'swipe' : 'step', { gain: c.role === 'skater' ? 0.25 : 0.4 })
    }
    if (t - this.sentPose > 0.045) {
      this.sentPose = t
      w.send({
        type: 'p',
        p: [+me.x.toFixed(3), +me.z.toFixed(3), +this.yaw.toFixed(3), +this.pitch.toFixed(3), low ? 1 : 0],
      })
    }
    // Eyes
    const walkBob =
      Math.sin(this.stepSound * 7.4) * 0.012 * Math.min(1, speed / 3) * (w.props.reducedMotion ? 0 : 1)
    a1.set(
      me.x,
      (low ? 1.02 : 1.6) +
        walkBob -
        (t - this.slip < 0.6 ? Math.sin(((t - this.slip) / 0.6) * Math.PI) * 0.3 : 0),
      me.z,
    )
    this.eye.x = a1.x
    this.eye.z = a1.z
    this.eye.y += (a1.y - this.eye.y) * (this.eye.y ? 1 - Math.exp(-dt * 14) : 1)
    if (speed > 2) this.did.add('walk')
    if (!g) this.aim()
    else {
      g.t += dt
      const now = this.fresh(g.target)
      if (now) g.target.pos.copy(now)
      if (g.target.pos.distanceTo(this.eye) > reach + 0.5) this.release()
    }
    if (this.grip) this.work(this.grip, m, dt)
    if (this.tool === 'brush' && this.pressed >= 0 && w.key('Mouse0') && !w.props.paused) this.paint()
    this.flush()
    this.swingHammer(m, dt)
    // Charge a throw while the button stays down.
    if (this.pressed >= 0 && this.held && !this.tool && this.sticky && w.key('Mouse0'))
      this.wind = clamp((t - this.pressed - 0.3) / 0.9, 0, 1)
    // The hook drags the trolley along.
    if (c.lead === 'hook') {
      // Pointing at a lifting eye brings the hoist right above it.
      const eye = this.target?.id.startsWith('k:') ? this.target.pos.x : undefined
      this.set('rail', eye ?? this.handAt(this.distance, a1).x)
      this.flush()
    } else if (this.lastVal?.id === 'rail' && !this.grip) this.lastVal = undefined
    this.dials(m)
    this.inspect(m, dt)
    this.guide(m, dt)
    this.camera(dt)
  }
  private fresh(t: Target): T.Vector3 | undefined {
    const m = this.m!,
      key = t.id.slice(2)
    if (t.id.startsWith('b:')) {
      const [k, i] = splitBolt(key)
      return v3(boltPos(m, k, i))
    }
    if (t.id === 'm:rail') return v3(blockPos(m, m.load || 'a'))
    if (t.id.startsWith('m:')) return v3(machinePos(m, key))
    if (t.id.startsWith('l:')) return v3(leadPos(m, key))
  }
  private work(g: Grip, m: State, dt: number) {
    const { w } = this
    if (g.kind === 'gun') {
      const v = m.bolts[g.id] ?? 0,
        q = torque(v)
      if (v === broken || (g.dir < 0 && v <= 0)) {
        if (v !== broken) this.w.audio.play('shopSocket', { rate: 1.26 })
        return this.release()
      }
      const rate = v < 1 ? 2.2 : g.dir < 0 ? 1.4 : 0.34 * (0.75 + 0.5 * Math.random())
      this.set(g.id, Math.max(0, v + g.dir * rate * dt))
      if (this.grip !== g) return // A sheared bolt already released the gun.
      this.driver.turn(dt, v >= 1, q)
      if (v >= 1) w.shake(0.03)
      if (Math.random() < 0.25 && v >= 1)
        w.fx.burst('sparks', g.target.pos.x, g.target.pos.y, g.target.pos.z, { n: 2, size: 0.014, speed: 2 })
      return
    }
    if (g.kind === 'rail') {
      const x = this.handAt(clamp(this.eye.distanceTo(g.target.pos), 0.6, 1.9), a1).x - g.off,
        to = m.u + clamp((x - m.u) * 6, -1.9, 1.9) * dt
      this.set('rail', Math.abs(x) < 0.13 && Math.abs(m.u) < 0.2 ? m.u - m.u * Math.min(1, dt * 12) : to)
      if (Math.abs(to - m.u) > 0.001) this.tick(to - m.u, 0.12, 'shopRatchet', 0.54, 0.6)
      return
    }
    if (g.kind === 'pump') return
    if (g.kind === 'pour') {
      this.flow = clamp((g.off - 0.32) / 0.68, 0, 1)
      if (!this.flow) return
      const id = g.id as 'oil' | 'cool'
      const now = this.now
      g.sum += this.flow * dt * 0.24
      if (now - this.sentVal > 0.05) {
        this.sentVal = now
        this.do(['pour', id, +g.sum.toFixed(4)], false)
        g.sum = 0
      }
      this.w.audio.play('shopPour', {
        gain: 0.32 + this.flow * 0.5,
        gap: 0.23 - this.flow * 0.12,
        rate: id === 'oil' ? 0.76 : 1.1,
      })
      return
    }
    if (g.id === 'key') {
      const v = m.key
      if (v > 0.3) this.w.audio.play('shopStarter', { gap: 0.29, rate: 0.78, gain: 0.81 })
      // Let the key fall back unless the hand keeps turning it.
      if (g.t > 0.2 && v < 1) this.set('key', Math.max(0, v - dt * 0.12))
      this.flush()
    }
  }
  private swingHammer(m: State, dt: number) {
    if (!this.swing) return
    this.swing = Math.max(0, this.swing - dt * 3.2)
    if (this.struck || this.swing > 0.55) return
    this.struck = true
    const t = this.target
    if (t?.id.startsWith('p:') && this.tool === 'hammer') {
      this.do(['hit', t.id.slice(2)])
      this.rig.bump(t.id.slice(2), 0.8)
      if (!m.parts[t.id.slice(2)]?.rust) this.toast = { text: 'It came loose', t: this.now, bad: false }
    } else this.w.audio.play('swipe', { gain: 0.6 })
  }
  private dials(m: State) {
    const id =
        this.grip?.id.includes(':') && this.grip.kind !== 'pull'
          ? this.grip.id
          : this.target?.id.startsWith('b:') && this.tool
            ? this.target.id.slice(2)
            : '',
      d = this.dial
    d.on = !!id && !slots[splitBolt(id)[0]].hand
    if (d.on) {
      const { cls } = slots[splitBolt(id)[0]],
        c = m.spec[cls]
      d.value = torque(m.bolts[id] ?? 0)
      d.known = c !== undefined
      d.lo = (c ?? 0) - m.zone
      d.hi = (c ?? 0) + m.zone
      d.name = boltName[cls]
    }
    const jug = this.tool === 'oil' || this.tool === 'cool' ? this.tool : undefined,
      e = mounted(m)
    this.gauge.on = !!jug && this.target?.id === 'f:' + jug
    if (this.gauge.on) {
      this.gauge.value = jug === 'oil' ? (e ? m.oil[e] : 0) : m.cool
      this.gauge.name = jug === 'oil' ? 'Oil' : 'Coolant'
      this.gauge.lo = 0.8
      this.gauge.hi = jug === 'oil' ? 1.05 : 1.1
    }
  }
  // Looking closely at a worn part puts it on the work order.
  private inspect(m: State, dt: number) {
    if (m.phase !== 'work') return
    const f = this.forward(a1)
    let id = ''
    for (const [k, p] of Object.entries(m.parts)) {
      if (p.seen || !slots[p.at]) continue
      const hidden = this.view!.scan.includes(k)
      if (!(hidden && this.goggles) && !(p.bad && !kinds[p.k].hidden)) continue
      const bay = slots[p.at].zone === 'bay'
      if (bay && !isOpen(m) && !this.goggles) continue
      const d = a2.set(...partPos(m, k)).sub(this.eye),
        l = d.length()
      if (l < 2.3 && d.dot(f) / l > 0.96) id = k
    }
    if (id !== this.gazed.id) this.gazed = { id, t: 0 }
    else if (id && (this.gazed.t += dt) > 0.5) {
      this.w.send({ type: 'found', id })
      this.gazed.t = -1
    }
  }
  hintTask?: Task
  private guide(m: State, dt: number) {
    const h = this.view!.hint
    this.hintTask = h
    this.mark = undefined
    if (this.crew.lead === 'scanner') {
      if (this.target?.id !== 'k:port')
        this.mark = { pos: v3(socketPos(m, 'port')), text: 'Click the turquoise port to scan' }
      return
    }
    const extra = extras[this.locate]
    if (extra && this.now < this.locateUntil) {
      if (this.target?.id === (extra === 'scanner' ? 'm:laptop' : 'p:' + extra)) return
      if (extra === 'scanner') {
        this.mark = { pos: v3(machines.laptop.p), text: 'Garage computer' }
      } else {
        const p = m.parts[extra],
          c = m.crew[p.by]
        const pos = c ? new T.Vector3(c.x, 1.3, c.z) : v3(partPos(m, extra))
        this.mark = {
          pos,
          text: kinds[p.k].name + (c ? ' · ' + (c.id === this.id ? 'In hand or belt' : c.name) : ''),
        }
      }
      return
    }
    if (this.held && kinds[this.held.k].prop) return
    // While something is in the hands the server hint may be a beat behind.
    const here = h && this.held && !this.tool ? hint(m, this.crew, h ? [h] : []) : h
    const key = here ? here.do + here.id + here.text : ''
    this.hintAge = key === this.hintKey ? this.hintAge + dt : 0
    this.hintKey = key
    const wait = m.level === 'easy' ? 0.2 : m.level === 'normal' ? 7 : 1e9
    if (!here || this.hintAge < wait || this.grip) return
    let p: V3 | undefined
    if (here.do === 'out' || here.do === 'tight') {
      const [k, i] = splitBolt(here.id)
      const needs = slots[k].hand ? '' : 'ratchet'
      const tool =
        needs && this.tool !== 'ratchet' && this.tool !== 'gun' ? this.nearestTool(m, 'ratchet') : undefined
      p = tool ?? boltPos(m, k, i)
    } else if (here.do === 'hit')
      p = this.tool === 'hammer' ? partPos(m, here.id) : this.nearestTool(m, 'hammer')
    else if (here.do === 'pour')
      p =
        this.tool === here.id
          ? fillPos(m, here.id as 'oil', mounted(m) || 'a')
          : this.nearestTool(m, here.id as Kind)
    else if (here.do === 'grab') p = partPos(m, here.id)
    else if (here.do === 'clear') p = this.crew.held ? [4.85, 0.9, 4.8] : partPos(m, here.id)
    else if (here.do === 'place')
      p = this.crew.held && this.held?.k === m.parts[here.id]?.k ? slotPos(m, here.at!) : partPos(m, here.id)
    else if (here.do === 'pull') p = leadPos(m, here.id)
    else if (here.do === 'plug')
      p = this.crew.lead ? socketPos(m, here.at ?? wireTo(m, here.id)) : leadPos(m, here.id)
    else if (here.do === 'rail') p = blockPos(m, m.load || 'a')
    else if (here.id in machines || here.do === 'cam') p = machinePos(m, here.id)
    if (p) this.mark = { pos: v3(p), text: here.text }
  }
  private nearestTool(m: State, k: Kind): V3 | undefined {
    let best: V3 | undefined,
      low = 99
    for (const [id, p] of Object.entries(m.parts)) {
      if (p.k !== k || p.by) continue
      const at = partPos(m, id),
        d = Math.hypot(at[0] - this.me.x, at[2] - this.me.z)
      if (d < low) {
        low = d
        best = at
      }
    }
    return best
  }
  private camera(dt: number) {
    const { camera } = this.w,
      g = this.grip,
      close = g && g.kind !== 'rail' && g.kind !== 'gun'
    this.leanK += ((close ? 1 : 0) - this.leanK) * (1 - Math.exp(-dt * (close ? 9 : 7)))
    if (close) {
      // Lean the head in along the axis of the work.
      const to = a2.copy(this.eye).sub(g.target.pos).normalize()
      if (g.target.n) to.addScaledVector(g.target.n, g.kind === 'spin' ? 0.75 : 0.2).normalize()
      const big =
        g.kind === 'lid'
          ? 1.5
          : g.id === 'lift' || g.id === 'drop'
            ? 0.85
            : g.id === 'winch'
              ? 0.95
              : g.id === 'key'
                ? 0.55
                : g.id.startsWith('cam')
                  ? 0.62
                  : g.kind === 'pour'
                    ? 0.95
                    : 0.56
      this.lean.lerp(to.multiplyScalar(big).add(g.target.pos), this.leanK < 0.05 ? 1 : 1 - Math.exp(-dt * 12))
      if (g.id === 'winch') a3.copy(g.target.pos).lerp(a3.set(m0(this.m!).x, m0(this.m!).y, railZ), 0.35)
      else a3.copy(g.target.pos)
      camera.up.set(0, 1, 0)
      const q = new T.Quaternion().setFromRotationMatrix(
        new T.Matrix4().lookAt(
          this.lean,
          a3,
          Math.abs(a2.copy(a3).sub(this.lean).normalize().y) > 0.97
            ? a2.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw))
            : up,
        ),
      )
      this.look.slerp(q, this.leanK < 0.05 ? 1 : 1 - Math.exp(-dt * 12))
    }
    eul.set(this.pitch, this.yaw, 0)
    camera.quaternion.setFromEuler(eul)
    camera.position.copy(this.eye)
    const k = this.leanK * this.leanK * (3 - 2 * this.leanK)
    if (k > 0.002) {
      camera.position.lerp(this.lean, k)
      camera.quaternion.slerp(this.look, k)
    }
    const fov = 66 - k * 8
    if (Math.abs(camera.fov - fov) > 0.05) {
      camera.fov = fov
      camera.updateProjectionMatrix()
    }
    this.swayX *= Math.exp(-dt * 9)
    this.swayY *= Math.exp(-dt * 9)
  }
  // Pose of everything in anybody's hands.
  private holds(m: State, t: number) {
    const out = new Map<string, Hold>(),
      { camera } = this.w,
      c = this.crew,
      q = camera.quaternion
    const p = this.held
    if (p && m.phase === 'work') {
      const d = kinds[p.k],
        clumsy = c.role === 'muscle' ? 1 : 0,
        wob = clumsy * 0.05
      if (d.tool && p.k !== 'tray') out.set(c.held, this.toolPose(p.k, t))
      else {
        const g = carry[p.k] ?? { rot: [0, 0, 0], wide: 0.1 },
          w0 = d.weight
        const pos = V().set(
          this.swayX * -0.0006 * (1 + w0) + Math.sin(t * 5.3) * wob,
          -0.2 - w0 * 0.05 + this.swayY * 0.0005 * (1 + w0) + Math.cos(t * 4.1) * wob,
          -this.distance - (g.wide > 0.25 ? 0.12 : 0) + this.wind * 0.22,
        )
        pos.y += this.wind * 0.12
        const sip = p.k === 'mug' ? Math.sin(Math.min(1, (m.t - (p.played ?? -2)) / 1.25) * Math.PI) : 0
        if (p.k === 'mug') pos.lerp(a1.set(0.02, -0.09, -0.166), sip)
        if (p.k === 'cat') pos.y += 0.074
        pos.applyQuaternion(q).add(camera.position)
        const rot = new T.Quaternion()
          .setFromEuler(new T.Euler(...g.rot))
          .premultiply(
            new T.Quaternion().setFromEuler(
              new T.Euler(this.turnY, this.turnX, this.swayX * -0.0012 - Math.sin(t * 6) * wob, 'YXZ'),
            ),
          )
        rot.premultiply(q)
        if (sip) rot.multiply(new T.Quaternion().setFromAxisAngle(a1.set(1, 0, 0), 0.64 * sip))
        const s = this.target
        if (s?.id.startsWith('s:') && !s.why && !this.wind) {
          // Pull toward the socket like a magnet, hovering on the way it will slide in.
          const key = s.id.slice(2),
            to = v3(slotPos(m, key)).addScaledVector(a1.set(...slots[key].from), 0.42)
          pos.lerp(to, 0.72)
          rot.slerp(slotQuat(key), 0.85)
        }
        out.set(c.held, { pos, rot, rate: 26 - w0 * 15 })
      }
    }
    if (c.lead && m.phase === 'work') {
      const s = this.target,
        pos = V()
          .set(0.05, -0.1, c.lead === 'hook' ? -0.62 : -0.5)
          .applyQuaternion(q)
          .add(camera.position),
        rot = new T.Quaternion()
      if (s?.id.startsWith('k:') && !s.why) {
        const k = sockets[s.id.slice(2)]
        pos.lerp(a1.copy(s.pos).addScaledVector(a2.set(...k.n), 0.05), 0.78)
        alongN(k.n, rot)
      } else if (c.lead !== 'hook')
        rot.setFromUnitVectors(up, a1.set(0, 0.6, 0.8).applyQuaternion(q).normalize())
      out.set(c.lead, { pos, rot, rate: 26 })
    }
    const g = this.grip
    if (g?.kind === 'pull') {
      // A connector stretches with the hand before it pops.
      const pos = g.target.pos.clone(),
        k = Math.min(1, g.sum / 105)
      pos
        .addScaledVector(a1.set(g.off, -g.value, 0).normalize().applyQuaternion(q), k * 0.03)
        .addScaledVector(a2.set(0, 1, 0), k * 0.03)
      pos.x += Math.sin(t * 60) * 0.0015 * k
      const id = g.target.id.slice(2),
        k0 = sockets[m.leads[id]?.at]
      if (id !== 'hook') out.set(id, { pos, rot: k0 ? alongN(k0.n) : new T.Quaternion(), rate: 30 })
    }
    // Hands of the others and what sticks to the magnet
    let n = 0
    for (const [id, x] of Object.entries(m.parts)) {
      if (!x.by || out.has(id)) continue
      const who = m.crew[x.by]
      if (!who) continue
      if (who.id === this.id) {
        const i = n++
        const pos = V()
          .set(
            [-0.26, 0.3, -0.12][i % 3],
            [-0.24, -0.2, -0.33][i % 3] - (who.belt.includes(id) ? 0.6 : 0),
            -0.42,
          )
          .applyQuaternion(q)
          .add(camera.position)
        out.set(id, { pos, rot: lieQuat(x).premultiply(q), rate: 14 })
        continue
      }
      const f = this.people.get(who.id)
      if (!f) continue
      if (x.stuck || who.belt.includes(id)) {
        const k = x.stuck ? n++ : who.belt.indexOf(id),
          a = f.yaw + (x.stuck ? k * 2.1 : 1.2 + k * 0.5)
        out.set(id, {
          pos: V().set(
            f.x + Math.sin(a) * 0.2,
            x.stuck ? 1.05 + (k % 3) * 0.16 : 0.86,
            f.z + Math.cos(a) * 0.2,
          ),
          rot: lieQuat(x),
          rate: 14,
        })
      } else {
        const h = f.p.palm(1).position.clone()
        if (!kinds[x.k].tool) h.lerp(f.p.palm(0).position, 0.5)
        h.addScaledVector(a1.set(-Math.sin(f.yaw), 0, -Math.cos(f.yaw)), 0.1)
        const rot = new T.Quaternion().setFromAxisAngle(up, f.yaw)
        if (!kinds[x.k].tool)
          rot.multiply(new T.Quaternion().setFromEuler(new T.Euler(...(carry[x.k]?.rot ?? [0, 0, 0]))))
        const u =
          who.use.includes(':') && slots[splitBolt(who.use)[0]] && exists(m, splitBolt(who.use)[0])
            ? splitBolt(who.use)
            : undefined
        if (u) {
          h.set(...boltPos(m, u[0], u[1]))
          alongN(slots[u[0]].bolts[u[1]].n, rot).multiply(new T.Quaternion().setFromAxisAngle(up, t * 5))
        }
        out.set(id, { pos: h, rot, rate: 20 })
      }
    }
    for (const id of leadIds) {
      const by = m.leads[id].by
      if (!by || by === this.id) continue
      const f = this.people.get(by)
      if (f)
        out.set(id, {
          pos: f.p
            .palm(1)
            .position.clone()
            .add(a1.set(0, 0.04, 0)),
          rot: new T.Quaternion(),
          rate: 20,
        })
    }
    return out
  }
  private toolPose(k: Kind, t: number): Hold {
    const { camera } = this.w,
      q = camera.quaternion,
      g = this.grip,
      s = this.target,
      pos = V(),
      rot = new T.Quaternion()
    const idle: Partial<Record<Kind, [V3, V3]>> = {
      brush: [
        [0.2, -0.16, -0.5],
        [0.55, 0.4, 0.65],
      ],
      lamp: [
        [0.26, -0.15, -0.56],
        [0.22, 0.36, 0],
      ],
      blower: [
        [0.245, -0.2, -0.52],
        [0.19, 0.28, -0.17],
      ],
      ratchet: [
        [0.2, -0.2, -0.52],
        [1.25, 0.35, 0.1],
      ],
      gun: [
        [0.21, -0.19, -0.56],
        [-1.45, 0.05, 0],
      ],
      hammer: [
        [0.24, -0.26, -0.5],
        [-0.25, 0, -0.25],
      ],
      oil: [
        [0.2, -0.22, -0.52],
        [0.1, 0.3, 0],
      ],
      cool: [
        [0.2, -0.22, -0.52],
        [0.1, 0.3, 0],
      ],
    }
    const [ip, ir] = idle[k] ?? [
      [0.2, -0.2, -0.5],
      [0, 0, 0],
    ]
    pos
      .set(ip[0] - this.swayX * 0.0005, ip[1] + this.swayY * 0.0005 + Math.sin(t * 1.9) * 0.004, ip[2])
      .applyQuaternion(q)
      .add(camera.position)
    rot.setFromEuler(new T.Euler(...ir)).premultiply(q)
    if (k === 'brush' && this.contact) {
      const near = this.pressed >= 0
      // Keep the ferrule above the panel while only the bristles touch it.
      rot.setFromEuler(new T.Euler(-0.26, 0.76, 0.65)).premultiply(q)
      pos.copy(this.contact.point).addScaledVector(a1.set(0, 0, 1).applyQuaternion(rot), near ? 0.203 : 0.26)
      return { pos, rot, rate: near ? 60 : 24 }
    }
    if (k === 'blower' && this.m!.t - (this.held?.played ?? -1) < 0.22) {
      pos.addScaledVector(a1.set(0, 0, 1).applyQuaternion(q), 0.045)
      const tip = a1.set(0, 0.058, -0.242).applyQuaternion(rot).add(pos),
        d = a2.set(0, 0, -1).applyQuaternion(rot)
      this.w.fx.emit(tip.x, tip.y, tip.z, {
        sprite: 'smoke',
        n: 3,
        size: 0.052,
        life: 0.29,
        speed: 6.5,
        dir: [d.x, d.y, d.z],
        spread: 0.13,
        gravity: 0,
        color: 0xbce6f4,
        alpha: 0.42,
      })
    }
    const bolt =
      g?.id.includes(':') && g.kind !== 'pull' ? g.target : s?.id.startsWith('b:') && !s.why ? s : undefined
    if ((k === 'ratchet' || k === 'gun') && bolt) {
      const n = bolt.n ?? up,
        v = this.m!.bolts[bolt.id.slice(2)] ?? 0,
        seat = V()
          .copy(bolt.pos)
          .addScaledVector(n, 0.014 + (1 - Math.min(1, v)) * 0.034)
      const fit = alongN([n.x, n.y, n.z], new T.Quaternion())
      if (k === 'ratchet') {
        // The handle follows the hand on the screen.
        const a = g?.kind === 'spin' ? g.angle : Math.PI * 0.3,
          dir = a1.set(Math.cos(a), -Math.sin(a), 0).applyQuaternion(q)
        dir.addScaledVector(n, -dir.dot(n)).normalize()
        const base = a2.set(0, 0, 1).applyQuaternion(fit)
        fit.premultiply(new T.Quaternion().setFromUnitVectors(base, dir))
      } else {
        const dir = a1.set(0.25, -1, 0.2).applyQuaternion(q)
        dir.addScaledVector(n, -dir.dot(n)).normalize()
        fit.premultiply(new T.Quaternion().setFromUnitVectors(a2.set(0, 0, 1).applyQuaternion(fit), dir))
        if (g)
          seat.addScaledVector(a3.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5), 0.004)
      }
      if (g) return { pos: seat, rot: fit, rate: 60 }
      pos.lerp(seat.addScaledVector(n, 0.05), 0.75)
      rot.slerp(fit, 0.8)
      return { pos, rot, rate: 24 }
    }
    if (k === 'hammer') {
      const s0 = this.swing,
        arc = s0 > 0.55 ? (1 - s0) / 0.45 : s0 / 0.55,
        back = s0 > 0.85 ? (s0 - 0.85) / 0.15 : 0
      if (s?.id.startsWith('p:') && s0)
        pos.lerp(a1.copy(s.pos).sub(camera.position).multiplyScalar(0.72).add(camera.position), arc * 0.9)
      rot.multiply(new T.Quaternion().setFromAxisAngle(a1.set(1, 0, 0), 0.5 * back - arc * 1.35))
    }
    if (k === 'oil' || k === 'cool') {
      const f = s?.id === 'f:' + k ? s : undefined
      const want = g?.kind === 'pour' ? g.off : 0
      this.tilt += (want - this.tilt) * 0.3
      if (!want) this.flow = 0
      if (f) {
        // The spout stays over the hole while the bottom swings up.
        const yaw = Math.atan2(this.eye.x - f.pos.x, this.eye.z - f.pos.z),
          a = 0.35 + this.tilt * 1.5
        rot.setFromEuler(new T.Euler(-a, yaw, 0, 'YXZ'))
        const spout = a1.set(0, 0.14, -0.05).applyQuaternion(rot)
        pos
          .copy(f.pos)
          .sub(spout)
          .add(a2.set(Math.sin(yaw) * 0.02, 0.16, Math.cos(yaw) * 0.02))
        if (this.flow > 0.02)
          for (let i = 0; i < 3; i++) {
            const y = Math.random()
            this.w.fx.emit(
              f.pos.x + Math.sin(yaw) * 0.02,
              f.pos.y + 0.02 + y * 0.15,
              f.pos.z + Math.cos(yaw) * 0.02,
              {
                sprite: 'drop',
                n: 1,
                size: 0.018 + this.flow * 0.022,
                life: 0.12,
                speed: 0.3,
                dir: [0, -1, 0],
                spread: 0.05,
                gravity: 6,
                color: k === 'oil' ? 0xd89a2a : 0x4fd06a,
                stretch: 0.05,
                alpha: 0.95,
              },
            )
          }
        return { pos, rot, rate: 18 }
      }
    }
    return { pos, rot, rate: 24 }
  }
  private gloves(dt: number, t: number, work: boolean) {
    const { camera } = this.w,
      q = camera.quaternion,
      c = this.crew,
      g = this.grip,
      big = c.role === 'muscle' ? 1.75 : 1
    this.hands.forEach((h) => h.show(work && !this.cinema.active))
    if (!work) return
    // Pouring lifts the hands, so the sleeves swing out to the sides to keep the view free.
    const out: V3 = g?.kind === 'pour' ? [0.95, -0.5, -0.15] : [0.42, -0.62, 0.3]
    const elbow = [-1, 1].map((s) =>
      V()
        .set(s * out[0], out[1], out[2])
        .applyQuaternion(q)
        .add(camera.position),
    )
    const world = (x: number, y: number, z: number) =>
      V().set(x, y, z).applyQuaternion(q).add(camera.position)
    const quat = (x: number, y: number, z: number) =>
      new T.Quaternion().setFromEuler(new T.Euler(x, y, z, 'YXZ')).premultiply(q)
    const breathe = Math.sin(t * 1.8) * 0.004
    let r = {
        pos: world(0.25 - this.swayX * 0.0004, -0.235 + breathe, -0.46),
        rot: quat(0.3, 0.12, -0.3),
        pose: 'relax' as Pose,
        rate: 16,
      },
      l = {
        pos: world(-0.25 - this.swayX * 0.0004, -0.235 - breathe, -0.46),
        rot: quat(0.3, -0.12, 0.3),
        pose: 'relax' as Pose,
        rate: 16,
      }
    const tracked = (id: string) => this.rig.pieces.get(id)?.mesh
    const p = this.held,
      mesh = p && tracked(c.held)
    if (p && mesh) {
      const at = mesh.position,
        rq = mesh.quaternion,
        on = (v: V3, e: V3): { pos: T.Vector3; rot: T.Quaternion } => ({
          pos: V()
            .set(...v)
            .applyQuaternion(rq)
            .add(at),
          rot: new T.Quaternion().setFromEuler(new T.Euler(...e, 'YXZ')).premultiply(rq),
        })
      if (p.k === 'ratchet') r = { ...on([0, 0.075, 0.2], [0, Math.PI / 2, 0]), pose: 'grip', rate: 60 }
      else if (p.k === 'brush' || p.k === 'lamp')
        r = { ...on([0.038, 0.012, 0.057], [0, 0, -1.1]), pose: 'grip', rate: 60 }
      else if (p.k === 'blower')
        r = { ...on([0.025, -0.008, 0.018], [0.15, 0, -1.55]), pose: 'grip', rate: 60 }
      else if (p.k === 'mug') r = { ...on([0.087, 0.002, 0.014], [0.25, 0, -1.39]), pose: 'grip', rate: 48 }
      else if (p.k === 'gun') r = { ...on([0, 0.165, 0.115], [0, 0, 0]), pose: 'grip', rate: 60 }
      else if (p.k === 'hammer')
        r = { ...on([0, 0.0, 0.028], [Math.PI / 2, 0, Math.PI / 2]), pose: 'grip', rate: 60 }
      else if (p.k === 'oil' || p.k === 'cool') {
        r = { ...on([0, 0.15, 0.01], [0, 0, 0]), pose: 'grip', rate: 40 }
        if (g?.kind === 'pour')
          l = { ...on([-0.075, -0.08, 0.04], [0, 0, -Math.PI / 2]), pose: 'cup', rate: 30 }
      } else {
        const wide = (carry[p.k]?.wide ?? 0.1) * 0.98,
          side = V().set(1, 0, 0).applyQuaternion(q),
          two = wide > 0.09 || kinds[p.k].weight > 0.2
        r = {
          pos: V()
            .copy(at)
            .addScaledVector(side, wide + 0.018 * big)
            .add(a1.set(0, -0.02, 0.02).applyQuaternion(q)),
          rot: quat(0.25, 0.12, two ? -1.35 : -0.9),
          pose: two ? 'cup' : 'pinch',
          rate: 34,
        }
        if (two)
          l = {
            pos: V()
              .copy(at)
              .addScaledVector(side, -wide - 0.018 * big)
              .add(a1.set(0, -0.02, 0.02).applyQuaternion(q)),
            rot: quat(0.25, -0.12, 1.35),
            pose: 'cup',
            rate: 34,
          }
      }
      if (p.k === 'cat') {
        const age = this.m!.t - (p.played ?? -2)
        if (age < 1.18) {
          const f = Math.max(0, Math.min(1, age / 1.18))
          r = {
            ...on(
              [0.17 - Math.sin(f * Math.PI) * 0.19, 0.165 + 0.026 * Math.cos(f * Math.PI * 2), 0.063],
              [0.04, 0.75, -0.05],
            ),
            pose: 'open',
            rate: 20,
          }
        }
      }
      if (g?.kind === 'spin' && this.tool === 'ratchet')
        l = {
          pos: V()
            .copy(g.target.pos)
            .addScaledVector(g.target.n ?? up, 0.1)
            .add(a1.set(-0.07, 0, 0.03).applyQuaternion(q)),
          rot: quat(0.1, -0.6, 0.5),
          pose: 'pinch',
          rate: 20,
        }
    } else if (c.lead) {
      const lead =
        c.lead === 'hook' ? this.rig.garage.hook.position : (this.holdOf.get(c.lead)?.pos ?? this.eye)
      r = {
        pos: V()
          .copy(lead)
          .add(a1.set(0.03, 0.02, 0.06).applyQuaternion(q)),
        rot: quat(0.1, 0.2, -0.5),
        pose: 'pinch',
        rate: 34,
      }
    } else if (g) {
      const at = g.target.pos,
        lift = a1.set(Math.cos(g.angle), -Math.sin(g.angle), 0)
      if (g.kind === 'pull')
        r = {
          pos: V()
            .copy(this.holdOf.get(g.target.id.slice(2))?.pos ?? at)
            .add(a1.set(0.02, 0.035, 0.05).applyQuaternion(q)),
          rot: quat(-0.2, 0.1, -0.4),
          pose: 'pinch',
          rate: 40,
        }
      else if (g.id === 'winch')
        r = {
          pos: V()
            .copy(at)
            .add(a2.set(lift.x * 0.14, lift.y * 0.14, 0.04)),
          rot: quat(0.2, 0, -0.3),
          pose: 'grip',
          rate: 50,
        }
      else if (g.kind === 'pump')
        r = { pos: V().set(1.5, 1.13 - g.off * 0.2, 0.12), rot: quat(0.3, 0, -0.3), pose: 'grip', rate: 40 }
      else if (g.kind === 'lid') {
        r = {
          pos: V()
            .copy(at)
            .add(a1.set(0.26, 0.0, 0.03)),
          rot: quat(0.5, 0, 0.2),
          pose: 'cup',
          rate: 34,
        }
        l = {
          pos: V()
            .copy(at)
            .add(a1.set(-0.26, 0.0, 0.03)),
          rot: quat(0.5, 0, -0.2),
          pose: 'cup',
          rate: 34,
        }
      } else if (g.kind === 'rail') {
        const s = a1.set(1, 0, 0).applyQuaternion(q)
        r = {
          pos: V()
            .copy(at)
            .addScaledVector(s, 0.22)
            .add(a2.set(0, 0.05, 0.12).applyQuaternion(q)),
          rot: quat(0.3, 0.2, -1.2),
          pose: 'open',
          rate: 30,
        }
        l = {
          pos: V()
            .copy(at)
            .addScaledVector(s, -0.22)
            .add(a2.set(0, 0.05, 0.12).applyQuaternion(q)),
          rot: quat(0.3, -0.2, 1.2),
          pose: 'open',
          rate: 30,
        }
      } else if (g.id === 'key')
        r = {
          pos: V()
            .copy(at)
            .add(a1.set(0.01, -0.01, 0.06).applyQuaternion(q)),
          rot: quat(0, 0, -0.5 - g.sum),
          pose: 'pinch',
          rate: 40,
        }
      else {
        const rad = g.id.startsWith('cam') ? 0.075 : g.id === 'drop' ? 0.055 : 0.045
        r = {
          pos: V()
            .copy(at)
            .add(lift.multiplyScalar(rad).applyQuaternion(q))
            .add(a2.set(0, 0, 0.045).applyQuaternion(q)),
          rot: quat(0.15, 0, -g.angle * 0.25 - 0.6),
          pose: 'pinch',
          rate: 40,
        }
      }
    } else if (this.target && !this.target.why && this.target.pos.distanceTo(this.eye) < 1.9) {
      // Reach out before grabbing.
      const to = V().copy(this.target.pos).sub(camera.position),
        d = Math.min(0.62, to.length() * 0.6)
      r.pos.lerp(
        to
          .normalize()
          .multiplyScalar(d)
          .add(camera.position)
          .add(a1.set(0.05, -0.04, 0).applyQuaternion(q)),
        0.6,
      )
      r.rot = quat(0.1, 0.12, -0.3)
      r.pose = 'open'
    }
    this.hands[1].update(dt, r.pos, r.rot, r.pose, elbow[1], big, r.rate)
    this.hands[0].update(dt, l.pos, l.rot, l.pose, elbow[0], big, l.rate)
  }

  // ---- The rest of the crew ----
  private others(m: State, dt: number, t: number) {
    for (const [id, o] of this.people)
      if (!m.crew[id]) {
        o.p.remove()
        this.hoses.get(id)?.removeFromParent()
        this.hoses.delete(id)
        this.people.delete(id)
      }
    for (const c of Object.values(m.crew)) {
      if (c.role === 'hose')
        this.airHose(c.id, c.id === this.id ? this.me.x : c.x, c.id === this.id ? this.me.z : c.z)
      else if (this.hoses.has(c.id)) this.hoses.get(c.id)!.visible = false
      if (c.id === this.id) continue
      let o = this.people.get(c.id)
      if (!o || o.role !== c.role) {
        o?.p.remove()
        const suit = c.role === 'all' ? c.color : roles[c.role].color
        o = {
          p: new Person(
            this.w.scene,
            lookOf(
              c.name.length * 7 + c.name.charCodeAt(0),
              new T.Color(suit).lerp(new T.Color(0x2a3a4a), 0.25).getHex(),
              c.role,
            ),
          ),
          role: c.role,
          x: c.x,
          z: c.z,
          yaw: c.yaw,
          speed: 0,
        }
        this.people.set(c.id, o)
      }
      const k = 1 - Math.exp(-dt * 13),
        ox = o.x,
        oz = o.z
      o.x += (c.x - o.x) * k
      o.z += (c.z - o.z) * k
      o.yaw += gap(c.yaw, o.yaw) * k
      o.speed += (Math.hypot(o.x - ox, o.z - oz) / dt - o.speed) * 0.2
      o.p.root.position.set(o.x, 0, o.z)
      o.p.root.rotation.y = o.yaw
      o.p.show(!this.cinema.active)
      const f = a1.set(
        -Math.sin(c.yaw) * Math.cos(c.pitch),
        Math.sin(c.pitch),
        -Math.cos(c.yaw) * Math.cos(c.pitch),
      )
      let right: T.Vector3 | undefined, left: T.Vector3 | undefined
      const part = m.parts[c.held]
      if (c.use) {
        const key = c.use
        let at: V3 | undefined
        if (/:\d$/.test(key) && slots[splitBolt(key)[0]] && exists(m, splitBolt(key)[0]))
          at = boltPos(m, ...splitBolt(key))
        else if (key in machines) at = machinePos(m, key)
        else if (key === 'rail' && m.load) at = blockPos(m, m.load)
        else if (key.startsWith('l:') && leads[key.slice(2)]) at = leadPos(m, key.slice(2))
        if (at) {
          right = v3(at)
          right.x += Math.cos(t * 9) * 0.05
          right.y += Math.sin(t * 9) * 0.05
        }
      }
      if (part && !right) {
        const d = kinds[part.k].tool ? 0.34 : 0.42
        right = V()
          .set(o.x, 1.18, o.z)
          .addScaledVector(f, d)
          .add(a2.set(Math.cos(o.yaw), 0, -Math.sin(o.yaw)).multiplyScalar(kinds[part.k].tool ? 0.2 : 0.13))
        if (!kinds[part.k].tool)
          left = right.clone().add(a2.set(Math.cos(o.yaw), 0, -Math.sin(o.yaw)).multiplyScalar(-0.26))
      } else if (c.lead && !right) right = V().set(o.x, 1.25, o.z).addScaledVector(f, 0.45)
      o.p.update(dt, t + c.name.length, { speed: o.speed, low: c.low, pitch: c.pitch, right, left })
    }
  }
  // Air hose as a hanging chain of discs from the compressor to the belt.
  private airHose(id: string, x: number, z: number) {
    let h = this.hoses.get(id)
    if (!h) {
      h = new T.InstancedMesh(
        new T.CapsuleGeometry(0.022, 0.1, 3, 8),
        new T.MeshStandardMaterial({ color: 0xf0a51e, roughness: 0.6 }),
        90,
      )
      h.castShadow = true
      h.frustumCulled = false
      this.w.scene.add(h)
      this.hoses.set(id, h)
    }
    h.visible = true
    const a = a1.set(compressor[0] - 0.2, 0.86, compressor[2]),
      b = a2.set(x, 0.85, z),
      m4 = new T.Matrix4(),
      p = V(),
      n = V(),
      d = Math.hypot(b.x - a.x, b.z - a.z),
      slack = clamp(1 - d / 6.7, 0, 1),
      nx = (b.z - a.z) / (d || 1),
      nz = -(b.x - a.x) / (d || 1)
    const spot = (f: number, o: T.Vector3) => {
      const y = Math.max(
        0.03,
        a.y + (b.y - a.y) * f - Math.sin(f * Math.PI) * 1.4 * Math.min(1, slack * 4 + 0.25),
      )
      const s = Math.sin(f * Math.PI * 4) * slack * 0.9 * Math.sin(f * Math.PI)
      return o.set(a.x + (b.x - a.x) * f + nx * s, y, a.z + (b.z - a.z) * f + nz * s)
    }
    for (let i = 0; i < 90; i++) {
      spot(i / 90, p)
      spot((i + 1) / 90, n).sub(p)
      m4.compose(
        p.addScaledVector(n, 0.5),
        new T.Quaternion().setFromUnitVectors(up, n.clone().normalize()),
        a3.set(1, n.length() / 0.12, 1),
      )
      h.setMatrixAt(i, m4)
    }
    h.instanceMatrix.needsUpdate = true
  }
  // Screen position in percent, for labels.
  project(p: T.Vector3, edge = false): { x: number; y: number } | undefined {
    const q = a1.copy(p).project(this.w.camera)
    if (q.z > 1) {
      if (edge || (p === this.mark?.pos && (this.crew.lead === 'scanner' || this.now < this.locateUntil)))
        return { x: q.x < 0 !== this.mirrored ? 97 : 3, y: 50 }
      return
    }
    return { x: (this.mirrored ? 1 - (q.x + 1) / 2 : (q.x + 1) / 2) * 100, y: ((1 - q.y) / 2) * 100 }
  }
}
const m0 = (s: State) => {
  const p = s.parts[s.load]
  return p ? { x: s.load && p.at === 'engine' ? 0 : p.x, y: s.hook - 0.4 } : { x: s.u, y: s.hook }
}
