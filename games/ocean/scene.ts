// The browser side of the ocean: prediction, camera, animals, effects and sound.
import * as T from 'three'
import { clamp, gap } from '../common/net'
import { Predictor, Timeline } from '../common/predict'
import type { World } from '../common/stage'
import type { Sfx } from '../common/audio'
import { Zoo, type Beast } from './beasts'
import { Boats } from './boats'
import {
  biteWait,
  foodInfo,
  filterFeeder,
  isMega,
  kinds,
  lengthOf,
  radiusOf,
  rules,
  species,
  zoneInfo,
  type Food,
  type Kind,
  type Zone,
} from './data'
import { Settlements, shoreOf } from './land'
import { Meadow } from './meadow'
import { Remains, type Corpse } from './remains'
import { Flora, Pantry, ship, skyline, spear, web, type Bite, type Ship, type Shoal, type Web } from './flora'
import { aboard } from './dive'
import { Expedition } from './expedition'
import { sea } from './forge'
import { bits, Lock, look, pack, step, type Body, type Input } from './move'
import { Climate, Ground, Surface, swell } from './sea'
import { OceanSound, type Clip } from './sound'
import type { View } from './sim'
import { blocks, blocksAt, dens, floor, half, isles, snowLine, zoneAt } from './world'

export type Full = Extract<View, { board: unknown }>
type Row = Full['a'][number]
type Actor = {
  beast: Beast
  kind: Kind
  line: Timeline<Row & Record<string, unknown>>
  last: Row
  yaw: number
  turn: number
  bite: number
  flash: number
  gone: number
  g: number
  y: number
  bled: number
  breath: number
}
export type Mark = {
  id: string
  x: number
  y: number
  z: number
  text: string
  sub?: string
  tone: string
  hp?: number
  far?: boolean
  icon?: string
}
const flag = (f: number, b: number) => (f & b) !== 0
// One attack, from 1 down to 0: the jaws fly open, hang for a moment and snap shut.
const biteTime = 0.5
const chomp = (left: number) => {
  const a = 1 - left
  if (left <= 0) return 0
  if (a < 0.3) return 1 - (1 - a / 0.3) ** 2
  if (a < 0.46) return 1
  return Math.max(0, 1 - ((a - 0.46) / 0.13) ** 2)
}
const lunge = (left: number) => (left > 0 ? Math.sin(Math.min(1, (1 - left) / 0.7) * Math.PI) : 0)
// Where the species screen looks in every zone: place, depth and direction.
const showcase: Record<Zone, [number, number, number, number]> = {
  tropics: [-506, -5.8, 384, 0.6],
  open: [40, -9, 120, 0.4],
  antarctica: [-130, -6, -850, 0.3],
  fishing: [560, -6, 60, 0.2],
  jungle: [690, -5, 745, -1.9],
  sanctuary: [430, -5, 748, -2.47],
}
export class Game {
  readonly expedition: Expedition
  yaw = 0
  pitch = 0
  zoom = 1
  pick: Kind = 'fish'
  coats: Partial<Record<Kind, number>> = {}
  zone: Zone = 'tropics'
  onUi = () => {}
  onFeed = (_text: string, _tone: 'good' | 'bad' | 'info') => {}
  marks?: HTMLDivElement
  veil?: HTMLDivElement
  sensed: { t: number; list: [Food, number, number, number][] } = { t: -99, list: [] }
  arrival = { t: -99, text: '' }
  panel: '' | 'map' | 'specimen' = ''
  smelling = false
  private swimHeading?: { yaw: number; pitch: number }
  private relock = false
  private nextSense = 0
  private press = 0
  private zoomBoost = 1
  private shoreView = 0
  stage = { t: -99, mark: 0 }
  aimed = -99
  private pred = new Predictor<Body, Input>(step, (b) => ({ ...b }))
  private spare = 0
  private actors = new Map<number, Actor>()
  private mine?: {
    kind: Kind
    beast: Beast
    bite: number
    flash: number
    turn: number
    yaw: number
    g: number
    gape: number
  }
  private model?: { kind: Kind; beast: Beast }
  private ground: Ground
  private zoo: Zoo
  private warm: Kind[] = [...kinds]
  private surface: Surface
  private flora: Flora
  private meadow: Meadow
  private land: Settlements
  private remains: Remains
  private pantry: Pantry
  readonly climate: Climate
  private ships = new Map<number, Ship>()
  private nets = new Map<number, Web>()
  private spears = new Map<number, T.Mesh>()
  private inks = new Map<number, number>()
  private scent: T.Points
  private tags = new Map<string, HTMLElement>()
  private clock = 0
  private known = -1
  private bubble = 0
  readonly sound: OceanSound
  private boats: Boats
  private biteAt = -9
  private biteNext = 0
  private byaw?: number
  private helm = false
  private stroke = 0
  private wet = false
  private flying = false
  private rise = 0
  private view?: Full
  private camera = new T.Vector3()
  private leaps = 0
  private ready = false
  constructor(readonly w: World) {
    w.pointer = true
    w.sky(0x2fb9c4, 90, 1, { clouds: 0.001, stars: 0.001 })
    // The sky must draw behind the water and in front of nothing.
    w.skybox.mesh.renderOrder = -1000
    w.skybox.mesh.material.depthTest = false
    w.fx.mesh.renderOrder = 975 // the surface would paint over bubbles otherwise
    w.shadowRadius = 42
    w.camera.fov = 62
    w.camera.near = 0.08
    w.camera.far = 1300
    w.camera.updateProjectionMatrix()
    w.relight(0.42, 0.82, 0.3)
    Object.assign(w.look, {
      ao: 0.55,
      aoRadius: 0.7,
      aoFar: 60,
      bloom: 0.5,
      threshold: 1.05,
      vignette: 0.3,
      saturation: 1.12,
    })
    this.expedition = new Expedition(w)
    this.boats = new Boats(w)
    this.sound = new OceanSound(w)
    this.zoo = new Zoo(w)
    this.surface = new Surface(w)
    this.climate = new Climate(w, this.surface)
    this.ground = new Ground(w)
    this.flora = new Flora(w)
    this.meadow = new Meadow(w)
    this.land = new Settlements(w)
    this.remains = new Remains(w, this.zoo)
    skyline(w)
    this.ground.onChunk = (k, x, z) => this.flora.grow(k, x, z)
    this.ground.onDrop = (k) => this.flora.drop(k)
    this.pantry = new Pantry(w)
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.BufferAttribute(new Float32Array(80 * 3), 3))
    g.setAttribute('age', new T.BufferAttribute(new Float32Array(80), 1))
    this.scent = new T.Points(
      g,
      new T.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        depthTest: false,
        uniforms: { tide: sea.tide },
        vertexShader:
          'attribute float age; varying float a; uniform float tide; void main(){ a = 1. - age / 40.; vec4 p = modelViewMatrix * vec4(position + vec3(sin(tide + position.x) * .3, sin(tide * 1.3 + position.z) * .3, 0.), 1.); gl_Position = projectionMatrix * p; gl_PointSize = clamp(1100. / -p.z, 12., 90.); }',
        fragmentShader:
          'varying float a; void main(){ float d = length(gl_PointCoord - .5) * 2.; float v = smoothstep(1., 0., d); gl_FragColor = vec4(mix(vec3(.55, .01, .04), vec3(1.5, .09, .07), v * v), v * (.2 + .7 * a)); }',
      }),
    )
    this.scent.frustumCulled = false
    this.scent.renderOrder = 970
    w.scene.add(this.scent)
    w.onMove = (e) => {
      if (this.panel || (!this.freeLook && w.pointer && document.pointerLockElement !== w.canvas)) return
      const k = 0.0024
      this.yaw -= e.movementX * k
      this.pitch = clamp(this.pitch - e.movementY * k, -1.35, 1.35)
    }
    w.onWheel = (d) => (this.zoom = clamp(this.zoom * (d > 0 ? 1.12 : 0.89), 0.55, 2.2))
    w.onKey = (k) => {
      if (!this.me) return
      if (k === 'KeyM') return this.showPanel(this.panel === 'map' ? '' : 'map')
      if (this.panel) return
      if (k === 'Mouse0') this.press |= bits.bite
      if (k === 'KeyF') this.press |= bits.pin
      if (k === 'Mouse2') this.press |= bits.power
      if (kinds[this.me.k] === 'human') {
        if (k === 'KeyE') this.press |= bits.use
        if (k === 'KeyR') this.press |= bits.rest
        return
      }
      if (k === 'KeyQ') {
        this.smelling = !this.smelling
        this.nextSense = 0
        this.onUi()
      }
      if (k === 'KeyX') this.press |= bits.hush
      if (k === 'KeyV') this.toggleLook()
    }
    w.onPointer = (_, __, phase) => {
      if (phase === 'cancel') this.press = 0
    }
    w.padMap = [
      'Space',
      'ControlLeft',
      'KeyE',
      'KeyR',
      'Mouse0',
      'Mouse2',
      'ShiftLeft',
      'Mouse0',
      'KeyQ',
      'KeyM',
      'ShiftLeft',
      'KeyF',
      'KeyV',
      'KeyX',
      '',
      '',
    ]
  }
  get me() {
    return this.pred.state
  }
  get freeLook() {
    return !!this.swimHeading
  }
  toggleLook() {
    if (this.panel || !this.me || this.w.props.paused) return
    if (this.swimHeading) {
      this.yaw = this.swimHeading.yaw
      this.pitch = this.swimHeading.pitch
      this.swimHeading = undefined
    } else {
      // Freeze the movement frame, including for W/A/S/D already held.
      // Only the camera receives subsequent mouse deltas until V is tapped again.
      this.swimHeading = { yaw: this.yaw, pitch: this.pitch }
    }
    this.onUi()
  }
  showPanel(next: Game['panel']) {
    if (this.panel === next) return
    const wasOpen = !!this.panel
    this.panel = next
    this.w.reset()
    this.press = 0
    if (next && !wasOpen) {
      this.relock = document.pointerLockElement === this.w.canvas
      if (this.relock) document.exitPointerLock()
    } else if (!next && this.relock) {
      // Keyboard close is a user gesture. If the browser declines, the next
      // click in the water can still recapture the pointer through Stage.
      this.w.canvas.requestPointerLock()?.catch(() => {})
    }
    this.onUi()
  }
  close() {
    this.tags.forEach((t) => t.remove())
    this.tags.clear()
    this.sound.close()
    this.boats.close()
  }
  // A recording, or the built-in effect while it is still loading.
  private hear(clip: Clip, spare: Sfx, at?: { x: number; y?: number; z: number }, o: { gain?: number; rate?: number; range?: number; gap?: number } = {}) {
    if (!this.sound.play(clip, at, o)) this.w.sfx(spare, at, { ...o, gain: (o.gain ?? 1) * 0.5 })
  }
  private input(): Input {
    const w = this.w
    if (this.panel || w.props.paused) return { yaw: this.me!.yaw, pitch: this.me!.pitch, bits: 0 }
    let b = this.press
    if (w.throttle > 0.3) b |= bits.fwd
    if (w.throttle < -0.3) b |= bits.back
    if (w.steer < -0.3) b |= bits.left
    if (w.steer > 0.3) b |= bits.right
    if (w.key('ShiftLeft', 'ShiftRight')) b |= bits.run
    if (w.key('Space')) b |= bits.up
    if (w.key('ControlLeft', 'KeyC')) b |= bits.down
    if (w.key('Mouse0')) b |= bits.bite
    if (kinds[this.me!.k] !== 'human') {
      if (w.key('Mouse2')) b |= bits.power
      if (w.key('KeyF')) b |= bits.pin
      if (w.key('KeyX')) b |= bits.hush
    }
    if (w.key('KeyE')) b |= bits.use
    if (w.key('KeyR')) b |= bits.rest
    const facing = this.swimHeading ?? this
    return { yaw: facing.yaw, pitch: facing.pitch, bits: b }
  }
  event(e: any) {
    const { w } = this,
      v = this.view
    if (!v || !e) return
    const at = e.x !== undefined ? { x: e.x, y: e.y ?? 0, z: e.z } : undefined
    const mine = e.n === v.n
    const who = this.actors.get(e.n)
    switch (e.type) {
      case 'born':
        this.panel = ''
        this.smelling = false
        this.swimHeading = undefined
        this.sensed = { t: -99, list: [] }
        this.stage.t = this.arrival.t = this.aimed = -99
        this.press = 0
        this.yaw = e.yaw
        this.pitch = e.human ? -0.36 : 0
        this.pred = new Predictor<Body, Input>(step, (b) => ({ ...b }))
        this.byaw = undefined
        this.helm = false
        if (!e.human) this.hear('bubbles', 'bubble', undefined, { gain: 0.5 })
        break
      case 'photo':
        this.expedition.photo(e)
        break
      case 'snap':
        // Somebody's camera: a click and a flash in the blue.
        if (!at || mine) break
        this.hear('shutter', 'tap', at, { gain: 0.9, range: 26 })
        w.fx.emit(at.x, at.y - 0.05, at.z, { sprite: 'glow', n: 2, color: 0xeafcff, size: 0.9, grow: 1.6, life: 0.16, speed: 0, add: 1, hdr: 5, alpha: 0.9 })
        break
      case 'plunge':
        this.splash(at!, 4.5)
        break
      case 'dart':
        if (mine) {
          w.shake(0.08)
          w.audio.play('thud', { gain: 0.25 })
        }
        for (let i = 1; i < e.reach; i += 0.6)
          this.bubbles({ x: e.x + e.dx * i, y: e.y + e.dy * i, z: e.z + e.dz * i }, 2, 0.04)
        break
      case 'eat':
        if (at) this.puff(at, e.food === 'meat' ? 0xff8f8f : 0xe8ffd9, mine ? 9 : 5)
        this.hear('gulp', 'plop', mine ? undefined : at, { gain: mine ? 0.5 : 0.35, rate: mine ? this.voice() : 1, range: 24, gap: 0.24 })
        break
      case 'bite':
        if (mine) {
          // The jaws already moved when the button went down.
          if (this.clock - this.biteAt > 0.6) this.snap()
        } else if (who && !filterFeeder(who.kind)) who.bite = 1
        break
      case 'hit': {
        if (!at) break
        this.blood(at, clamp(e.d / 12, 2, 14))
        if (mine) {
          if (this.mine) this.mine.flash = 1
          w.look.hurt = 0.8
          w.shake(clamp(e.d / 60, 0.15, 0.6))
          this.hear('bone', 'bump', undefined, { gain: 0.65, rate: 0.8 })
        } else {
          if (who) who.flash = 1
          if (e.by === v.n) {
            w.shake(0.12)
            this.hear('bone', 'tap', undefined, { gain: 0.6, rate: this.voice() })
            this.pop(at, String(e.d))
          }
          if (e.by !== v.n) this.hear('bone', 'thud', at, { gain: 0.6, range: 45 })
        }
        break
      }
      case 'gulp':
        this.hear('gulp', 'plop', mine ? undefined : at, { gain: 0.8, rate: 0.72 })
        this.hear('bone', 'bump', mine ? undefined : at, { gain: 0.35, rate: 0.85 })
        if (at) this.blood(at, 8)
        break
      case 'death':
        if (at) {
          this.blood(at, 14 + e.size * 2, 1 + e.size * 0.3)
          this.hear('bubbles', 'splash', at, { gain: mine ? 0.8 : 0.5, rate: 0.7 })
        }
        break
      case 'picked':
        if (!at) break
        this.puff(at, 0xfff3df, 8)
        this.hear('bone', 'wood', at, { gain: 0.5, rate: 0.6, range: 45 })
        break
      case 'blow':
        if (at) this.spout(at, e.size, mine)
        break
      case 'ambush':
        this.arrival = { t: this.clock, text: 'Ambush · they never saw you' }
        w.shake(0.2)
        w.audio.play('thud', { gain: 0.45, rate: 0.7 })
        this.onUi()
        break
      case 'awake':
        this.arrival = { t: this.clock, text: 'Something ancient wakes up in you' }
        w.shake(0.8)
        this.hear('roar', 'crash', undefined, { gain: 1, rate: 0.45 })
        if (this.me) w.fx.burst('magic', this.me.x, this.me.y, this.me.z, { n: 90, speed: 9 })
        this.onUi()
        break
      case 'grab':
        w.sfx('bump', at, { gain: 0.45 })
        if (mine || e.t === v.n) w.shake(0.35)
        break
      case 'free':
        this.hear('swim', 'splash', at, { gain: 0.8, rate: 1.2 })
        break
      case 'cast':
        if (!at) break
        if (who && (filterFeeder(who.kind) || species[who.kind].ability === 'sting')) who.bite = 0
        if (filterFeeder((mine ? this.mine?.kind : who?.kind) ?? 'fish')) {
          w.fx.emit(at.x, at.y, at.z, {
            sprite: 'ring',
            n: 2,
            color: 0xe8ffff,
            size: 5,
            grow: 5,
            life: 0.8,
            speed: 0,
            alpha: 0.5,
          })
          this.bubbles(at, 50, 6)
          this.hear('big', 'splash', at, { gain: 1, rate: 0.65, range: 90 })
          w.shake(0.4)
        } else {
          this.bubbles(at, 12, 1.2)
          this.hear('swim', 'whoosh', mine ? undefined : at, { gain: 0.8, rate: 1.25 })
        }
        break
      case 'hide':
        w.sfx('wood', at, { gain: 0.6 })
        break
      case 'netted':
        w.sfx('swipe', at, { gain: 1, rate: 0.6 })
        if (mine) w.shake(0.4)
        break
      case 'tear':
        w.sfx('pencil', at, { gain: 1.4, rate: 0.6 })
        break
      case 'hauled':
        this.hear('big', 'splash', at, { gain: 0.9, range: 90 })
        w.fx.burst('splash', at!.x, 0.2, at!.z, { n: 90, area: 7, size: 0.12, speed: 9 })
        break
      case 'launch':
        w.sfx('shot', at, { gain: 0.5, rate: 0.7, range: 95 })
        break
      case 'aimed':
        this.aimed = this.clock
        w.audio.play('thud', { gain: 0.34, rate: 0.9 })
        this.onUi()
        break
      case 'bait':
        w.fx.burst('splash', at!.x, 0.1, at!.z, { n: 40, area: 6, size: 0.08 })
        this.hear('splash', 'plop', at, { gain: 0.8 })
        break
      case 'ram':
        w.sfx('crash', at, { range: 95 })
        w.fx.burst('splash', at!.x, 0.3, at!.z, { n: 140, area: 4, size: 0.13, speed: 11 })
        w.shake(0.7)
        break
      case 'sense':
        this.sensed = { t: this.clock, list: e.list }
        this.onUi()
        break
      case 'migration':
        this.arrival = { t: this.clock, text: `${e.stop} · Migration bonus` }
        w.audio.play('bubble', { gain: 0.16, rate: 0.65 })
        this.onUi()
        break
      case 'stage':
        this.stage = { t: this.clock, mark: e.mark }
        this.hear('bubbles', 'bubble', undefined, { gain: 0.6 })
        if (this.me) w.fx.burst('magic', this.me.x, this.me.y, this.me.z, { n: 40, speed: 5 })
        this.onUi()
        break
    }
  }
  private bubbles(p: { x: number; y: number; z: number }, n: number, area = 0.4) {
    if (p.y > -0.1) return
    this.w.fx.emit(p.x, p.y, p.z, {
      sprite: 'ring',
      n,
      color: 0xeaffff,
      size: 0.045,
      grow: 1.5,
      life: 1.5,
      speed: 1.1,
      spread: 0.9,
      dir: [0, 1, 0],
      gravity: -1.6,
      drag: 1.5,
      alpha: 0.6,
      area,
    })
  }
  private puff(p: { x: number; y: number; z: number }, color: number, n: number) {
    this.w.fx.emit(p.x, p.y, p.z, {
      sprite: 'glow',
      n,
      color,
      size: 0.1,
      grow: 0.4,
      life: 0.6,
      speed: 2,
      spread: 1,
      drag: 3,
      add: 0.6,
      hdr: 1.4,
    })
  }
  private blood(p: { x: number; y: number; z: number }, n: number, size = 0.6) {
    this.w.fx.emit(p.x, p.y, p.z, {
      sprite: 'smoke',
      n: Math.round(n),
      color: [0xc02532, 0x98161f],
      size,
      grow: 2.6,
      life: 1.7,
      speed: 1.3,
      spread: 1,
      drag: 2,
      alpha: 0.5,
      gravity: p.y > 0 ? 5 : 0,
    })
  }
  // The breath of a whale: a tall column for the giants, a quick puff for a dolphin.
  private spout(p: { x: number; z: number }, size: number, mine: boolean) {
    const { fx } = this.w,
      high = clamp(size * 0.34, 1.1, 9),
      big = size > 6
    for (const [n, speed, wide] of [
      [big ? 110 : 18, high * 1.4, 0.07],
      [big ? 80 : 12, high * 0.95, 0.2],
    ])
      fx.burst('splash', p.x, 0.5 + size * 0.03, p.z, {
        n,
        speed,
        area: 0.12 + size * 0.008,
        size: 0.07 + size * 0.0105,
        dir: [0, 1, 0],
        spread: wide,
      })
    fx.emit(p.x, high * 0.35, p.z, {
      sprite: 'smoke',
      n: big ? 20 : 5,
      color: 0xf4fdff,
      size: 0.25 + size * 0.028,
      grow: 2.8,
      life: 1.9,
      speed: high * 0.62,
      dir: [0.12, 1, 0],
      spread: 0.16,
      alpha: 0.38,
      area: 0.2 + size * 0.02,
    })
    this.sound.play('blow', mine ? undefined : { ...p, y: 0.3 }, { gain: big ? 0.8 : 0.4, rate: clamp(1.5 - size * 0.022, 0.75, 1.45), range: big ? 110 : 55, gap: 0.3 })
  }
  private pop(p: { x: number; y: number; z: number }, text: string) {
    this.floats.push({ ...p, text, t: 0 })
    if (this.floats.length > 14) this.floats.shift()
  }
  private floats: { x: number; y: number; z: number; text: string; t: number }[] = []

  frame = (dt: number, t: number) => {
    const { w } = this,
      v = w.props.state as Full
    this.clock += dt
    if (!v?.board) return
    this.view = v
    // Server time keeps schools in the same place for everybody.
    if (v.t !== this.known) {
      const drift = v.t - this.time
      this.time = Math.abs(drift) > 0.4 || this.known < 0 ? v.t : this.time + drift * 0.12
      this.known = v.t
      this.accept(v)
    }
    this.time += dt
    this.preload()
    sea.tide.value = this.time
    const live = !!v.me && !!this.pred.state
    if (live) this.play(dt)
    else this.browse(v, dt, t)
    const eye = w.camera.position,
      prime = (v.me?.body.g ?? 0) >= rules.prime,
      far = prime ? 135 : this.climate.mood.far
    this.climate.update(eye, (this.time / 480) % 1, dt, !this.ready, prime)
    if (live && this.climate.below && this.mine) {
      // The longer chase camera on a giant shouldn't fog out its own tail.
      const offset = Math.max(0, lengthOf(this.mine.kind, this.mine.g) - 8)
      const fog = w.scene.fog as T.Fog
      fog.near += offset
      fog.far += offset
    }
    if (!this.ready) {
      this.ground.update(eye.x, eye.z, 9)
      this.meadow.update(eye, this.climate.below, true)
      this.ready = true
    } else this.ground.update(eye.x, eye.z, 1)
    this.surface.mesh.position.set(Math.round(eye.x / 8) * 8, 0, Math.round(eye.z / 8) * 8)
    this.expedition.update(v, this.time, this.climate)
    this.boats.update(v, live ? this.pred.state : undefined, this.time, dt)
    this.flora.update(eye, this.climate.below, far)
    this.meadow.update(eye, this.climate.below)
    this.land.update(eye, this.climate.below, dt)
    this.remains.update((v.dead ?? []) as unknown as Corpse[], this.time, dt, this.climate.below ? (w.scene.fog as T.Fog).far : 170)
    this.crowd(v, dt)
    this.pantry.update(
      v.food as Bite[],
      v.schools as Shoal[],
      this.time,
      dt,
      live ? species[this.mine?.kind ?? 'fish'].eats : [],
    )
    this.fishery(v, dt)
    this.weather(v, dt)
    this.labels(v, dt)
    this.listen(v, dt)
    w.look.hurt = Math.max(0, w.look.hurt - dt * 1.6)
    w.look.fade = Math.max(0, w.look.fade - dt * 1.5)
  }
  // Builds one body per frame behind the first screen, drawn once as a speck so its shaders are ready.
  private speck?: { kind: Kind; beast: Beast }
  private preload() {
    if (this.speck) this.zoo.give(this.speck.kind, this.speck.beast)
    this.speck = undefined
    const kind = this.warm.pop()
    if (!kind) return
    const b = this.zoo.take(kind),
      c = this.w.camera
    this.speck = { kind, beast: b }
    b.root.scale.setScalar(0.002)
    b.root.position.copy(c.position).add(c.getWorldDirection(new T.Vector3()).multiplyScalar(1.2))
  }
  time = 0
  age = (t: number) => this.clock - t
  private accept(v: Full) {
    if (v.me) {
      if (!this.pred.state) this.yaw = v.me.body.yaw
      this.pred.confirm(v.me.body, v.ack)
      if (v.ack > this.pred.seq) this.pred.seq = v.ack
    } else if (this.pred.state) {
      this.pred = new Predictor<Body, Input>(step, (b) => ({ ...b }))
      if (this.mine) this.zoo.give(this.mine.kind, this.mine.beast)
      this.mine = undefined
      this.panel = ''
      this.smelling = false
      this.swimHeading = undefined
      this.w.look.fade = this.w.props.reducedMotion ? 0 : 1
      if (document.pointerLockElement) document.exitPointerLock()
      this.w.pointer = false
      this.onUi()
    }
    this.boats.accept(v)
    const here = new Set<number>()
    for (const r of v.a as Row[]) {
      here.add(r.n)
      let a = this.actors.get(r.n)
      const kind = kinds[r.k]
      if (a && a.kind !== kind) {
        this.zoo.give(a.kind, a.beast)
        a = undefined
      }
      if (!a) {
        a = {
          beast: this.zoo.take(kind),
          kind,
          line: new Timeline(110),
          last: r,
          yaw: r.yaw,
          turn: 0,
          bite: 0,
          flash: 0,
          gone: 0,
          g: r.g,
          y: 0,
          bled: 0,
          breath: Math.random() * 3,
        }
        this.actors.set(r.n, a)
      }
      a.last = r
      a.gone = 0
      a.line.push(r as Row & Record<string, unknown>)
    }
    for (const [n, a] of this.actors)
      if (!here.has(n) && ++a.gone > 4) {
        this.zoo.give(a.kind, a.beast)
        this.actors.delete(n)
      }
  }
  private play(dt: number) {
    const { w } = this
    w.pointer = true
    const i = this.input()
    if (this.smelling && this.clock >= this.nextSense) {
      this.nextSense = this.clock + 1.1
      w.send({ type: 'sense' })
    }
    this.spare = Math.min(this.spare + dt, 0.1)
    while (this.spare >= 1 / 60) {
      this.spare -= 1 / 60
      const before = this.pred.state!
      const casts = before.casts
      let command = i
      if (kinds[before.k] === 'human') {
        // Treat each tool change as a single pulse. A quick second press
        // needs a release tick even if there wasn't a render in between.
        const tools = bits.pin | bits.power
        const swap = this.press & i.bits & tools
        const release = before.held & tools
        command = { ...i, bits: (i.bits & ~tools) | (release ? 0 : swap) }
        this.press = release ? swap : 0
      } else this.press = 0
      const sent = this.pred.push(command)
      w.send({ type: 'move', key: pack(sent.seq, command) })
      const b = this.pred.state!
      if (b.camera && b.casts !== casts) {
        this.expedition.shutter(sent.seq)
        this.hear('shutter', 'tap', undefined, { gain: 0.7 })
      }
      if (b.leaps !== this.leaps) {
        this.leaps = b.leaps
        this.splash(b, b.vy, lengthOf(kinds[b.k], b.g))
      }
      // Coming down again.
      const out = b.leaps > 0 && b.air && !b.land
      if (this.flying && b.y <= 0 && !b.land) {
        this.splash(b, Math.max(3, -before.vy), lengthOf(kinds[b.k], b.g))
        w.shake(0.12 + lengthOf(kinds[b.k], b.g) * 0.025)
      }
      this.flying = out && b.y > 0
    }
    this.pred.settle(dt)
    const b = this.pred.view()!,
      kind = kinds[b.k],
      l = lengthOf(kind, b.g)
    if (!this.mine || this.mine.kind !== kind) {
      if (this.mine) this.zoo.give(this.mine.kind, this.mine.beast)
      this.mine = { kind, beast: this.zoo.take(kind), bite: 0, flash: 0, turn: 0, yaw: b.yaw, g: b.g, gape: 0 }
      this.camera.set(b.x, b.y, b.z)
      this.shoreView = b.land ? 1 : 0
      if (this.model) this.zoo.give(this.model.kind, this.model.beast)
      this.model = undefined
    }
    const m = this.mine
    if (kind === 'human') {
      m.beast.root.visible = false
      // The view swings with the boat, and lines up with the bow at the wheel.
      const deck = aboard(b)
      if (b.helm && !this.helm) {
        this.yaw = b.byaw!
        this.pitch = -0.1
      } else if (deck && this.byaw !== undefined) this.yaw += gap(b.byaw!, this.byaw)
      this.helm = !!b.helm
      this.byaw = deck ? b.byaw : undefined
      this.expedition.firstPerson(b, this.yaw, this.pitch, this.clock, deck ? this.boats.bob(b.x, b.z, this.time) : 0)
      if (!b.land) this.strokes(Math.hypot(b.vx, b.vy, b.vz), 1.8, dt)
      return
    }
    m.beast.paint(this.view?.me?.coat ?? 0)
    m.g += (b.g - m.g) * Math.min(1, dt * 3)
    const feeder = filterFeeder(kind),
      me = this.view?.me,
      aim = me?.mouth
    if (
      !feeder &&
      i.bits & bits.bite &&
      this.clock >= this.biteNext &&
      (me?.wait ?? 0) < 0.06 &&
      b.lock === Lock.free &&
      !b.tuck &&
      !b.rest &&
      !me?.grip
    ) {
      this.biteNext = this.clock + (aim?.food && !aim.animal ? rules.eatWait : biteWait(kind, b.g))
      this.snap()
    }
    const was = m.bite
    m.bite = feeder ? (i.bits & bits.bite ? 1 : 0) : Math.max(0, m.bite - dt / biteTime)
    if (!feeder && was > 0.44 && m.bite <= 0.44) this.hear('snap', 'swipe', undefined, { gain: 0.34, rate: this.voice() })
    // The mouth starts to open as something comes within reach.
    m.gape += ((feeder ? 0 : aim?.animal ? 0.34 : aim?.food ? 0.2 : 0) - m.gape) * Math.min(1, dt * 9)
    m.flash = Math.max(0, m.flash - dt * 4)
    const pace = Math.hypot(b.vx, b.vy, b.vz),
      leap = b.air && !b.land && !species[kind].flies && pace > 1
    if (!b.land && !b.air) this.strokes(pace, l, dt)
    this.place(m.beast, kind, m.g, leap ? { ...b, pitch: Math.asin(clamp(b.vy / pace, -0.95, 0.95)) } : b, m, dt, {
      speed: pace,
      run: !!(i.bits & bits.run) && !b.tired,
      land: b.land,
      air: b.air,
      rest: b.rest,
      tuck: b.tuck,
      dash: b.dash > 0,
      ghost: b.camo ? 0.72 : 0,
      bite: feeder ? m.bite : Math.max(chomp(m.bite), m.gape),
      lunge: feeder ? 0 : lunge(m.bite),
      flash: m.flash,
    })
    m.beast.root.visible = b.lock !== Lock.hidden
    // Camera orbits behind the animal and pulls back with speed.
    const run = b.dash > 0 ? 1.3 : i.bits & bits.run ? 1.12 : 1
    this.zoomBoost += (run - this.zoomBoost) * (1 - Math.exp(-6 * dt))
    this.shoreView += ((b.land ? 1 : 0) - this.shoreView) * (1 - Math.exp(-8 * dt))
    const size = lengthOf(kind, m.g),
      far =
        (0.64 + this.shoreView * 0.7 + size * (2.96 - 1.85 * Math.min(1, m.g))) *
        this.zoom *
        this.zoomBoost *
        (b.lock === Lock.hidden ? 2.2 : 1),
      d = look(this.yaw, this.pitch * 0.92)
    const k = 1 - Math.exp(-dt * 16)
    this.camera.x += (b.x - this.camera.x) * k
    this.camera.y += (b.y - this.camera.y) * k
    this.camera.z += (b.z - this.camera.z) * k
    if (Math.hypot(b.x - this.camera.x, b.z - this.camera.z) > 25) this.camera.set(b.x, b.y, b.z)
    const c = this.camera,
      lift = 0.14 + size * 0.24
    let x = c.x - d.x * far,
      y = c.y - d.y * far + lift + this.shoreView * 0.55,
      z = c.z - d.z * far
    for (let n = 0; n < 6; n++) {
      const f = floor(x, z) + 0.35,
        wall = blocksAt(x, z).some(
          (q) => Math.hypot(x - q.x, z - q.z) < q.r + 0.4 && y < q.top + 0.4 && y > q.low - 0.4,
        )
      if (y > f && !wall) break
      if (!wall && f - y < 1.4 + size * 0.5) {
        y = f
        break
      }
      x += (c.x - x) * 0.24
      y += (c.y + lift - y) * 0.24
      z += (c.z - z) * 0.24
    }
    const s = swell(x, z, sea.tide.value)
    // Follow a leap from above the water, where it can be seen.
    const leaping = b.air && !b.land && !species[kinds[b.k]].flies && b.y > 0
    this.rise += ((leaping ? 1 : 0) - this.rise) * Math.min(1, dt * (leaping ? 15 : 4))
    if (this.rise > 0.02) y = Math.max(y, y + (s + 1 + size * 0.3 - y) * this.rise)
    // Never leave the lens half in and half out of the water.
    if (Math.abs(y - s) < 0.22) y = s + (y > s ? 0.22 : -0.22)
    w.camera.position.set(x, y, z)
    sea.chase.value = Math.hypot(b.x - x, b.y - y, b.z - z)
    const air = this.rise
    w.camera.lookAt(
      c.x + d.x * size * (1 - air),
      c.y + (d.y * size + lift * 0.72) * (1 - air) + size * 0.05 * air,
      c.z + d.z * size * (1 - air),
    )
    w.shiftScale = 0.3 + size * 0.12
    const fov = 62 + (b.dash > 0 ? 9 : run > 1.05 && Math.hypot(b.vx, b.vz) > 3 ? 4 : 0)
    w.camera.fov += (fov - w.camera.fov) * Math.min(1, dt * 6)
    w.camera.updateProjectionMatrix()
    w.focus = new T.Vector3(b.x, b.y, b.z)
    w.shadowRadius = 26 + size * 3
    w.look.rush += ((b.dash > 0 ? 0.4 : 0) - w.look.rush) * Math.min(1, dt * 7)
    if (
      b.y < -0.2 &&
      (b.dash > 0 || (i.bits & bits.run && Math.hypot(b.vx, b.vy, b.vz) > 4)) &&
      (this.bubble += dt) > 0.05
    ) {
      this.bubble = 0
      this.bubbles({ x: b.x, y: b.y, z: b.z }, 2, l * 0.2)
    }
  }
  private place(
    o: Beast,
    kind: Kind,
    g: number,
    b: { x: number; y: number; z: number; yaw: number; pitch: number },
    s: { yaw: number; turn: number },
    dt: number,
    p: {
      speed: number
      armed?: boolean
      run: boolean
      land: boolean
      air: boolean
      rest: boolean
      tuck: boolean
      dash: boolean
      ghost: number
      bite: number
      lunge: number
      flash: number
    },
  ) {
    const l = lengthOf(kind, g),
      rate = gap(b.yaw, s.yaw) / Math.max(dt, 0.001)
    s.yaw = b.yaw
    s.turn += (clamp(rate / 3.2, -1, 1) - s.turn) * Math.min(1, dt * 6)
    o.root.position.set(b.x, b.y, b.z)
    if (p.lunge) {
      const d = look(b.yaw, b.pitch)
      o.root.position.addScaledVector(new T.Vector3(d.x, d.y, d.z), p.lunge * l * 0.1)
    }
    if (p.land && kind !== 'human')
      o.root.position.y -= radiusOf(kind, g) * (kind === 'crab' ? 0.35 : species[kind].flies ? 0.2 : kind === 'bear' || kind === 'crocodile' ? 0.02 : 0.3)
    o.root.scale.setScalar(l)
    // Lie along the slope when walking.
    let pitch = b.pitch,
      roll = species[kind].flies || kind === 'ray' ? -s.turn * 0.75 : -s.turn * 0.4
    if (p.land) {
      const e = Math.max(0.4, l * 0.5),
        d = look(b.yaw, 0),
        base = floor(b.x, b.z)
      if (Math.abs(b.y - base) < l + 0.5)
        pitch = clamp(
          Math.atan2(floor(b.x + d.x * e, b.z + d.z * e) - floor(b.x - d.x * e, b.z - d.z * e), 2 * e),
          -0.6,
          0.6,
        )
      else pitch = 0
      roll = 0
    } else if (kind === 'crab') pitch = 0
    // These two hang upright and lean by themselves.
    else if (kind === 'seahorse' || kind === 'jellyfish') pitch = 0
    else if (species[kind].flies && !p.air) pitch = 0
    if (kind === 'human' && p.land) pitch = 0
    o.tilt.rotation.x += (pitch - o.tilt.rotation.x) * Math.min(1, dt * 12)
    o.tilt.rotation.y = b.yaw
    const spin = kind === 'dolphin' && p.dash ? this.clock * 13 : roll
    o.tilt.rotation.z =
      kind === 'dolphin' && p.dash
        ? spin
        : o.tilt.rotation.z +
          Math.atan2(Math.sin(roll - o.tilt.rotation.z), Math.cos(roll - o.tilt.rotation.z)) *
            Math.min(1, dt * 8)
    o.act({
      t: this.clock,
      dt,
      speed: p.speed / Math.max(0.35, l),
      run: p.run,
      turn: s.turn,
      land: p.land,
      air: p.air,
      rest: p.rest,
      tuck: p.tuck,
      bite: p.bite,
      dash: p.dash,
      flash: p.flash * 0.7,
      ghost: p.ghost,
      climb: Math.sin(b.pitch),
      armed: p.armed,
    })
  }
  // Smaller animals bite and swallow at a higher pitch.
  private voice() {
    const m = this.mine
    return m ? clamp(1.45 - Math.log2(1 + lengthOf(m.kind, m.g)) * 0.2, 0.62, 1.4) : 1
  }
  private snap() {
    this.biteAt = this.clock
    if (this.mine) this.mine.bite = 0.94
  }
  // Water rushing past with every stroke.
  private strokes(speed: number, l: number, dt: number) {
    const effort = clamp(speed / 14, 0, 1)
    if (speed < 0.8) return
    this.stroke += dt * (0.5 + effort * 1.7)
    if (this.stroke < 1) return
    this.stroke = 0
    this.sound.play('swim', undefined, { gain: 0.1 + effort * 0.34, rate: clamp(1.35 - l * 0.06, 0.7, 1.3) + effort * 0.2 })
  }
  private splash(p: { x: number; z: number }, force: number, size = 1) {
    const { fx } = this.w,
      wide = 0.5 + size * 0.22,
      heavy = clamp(force * (0.6 + size * 0.16), 1, 22)
    fx.burst('splash', p.x, 0.1, p.z, {
      n: clamp(Math.round(heavy * 13), 16, 190),
      speed: 2.2 + force * 0.55 + size * 0.25,
      area: wide,
      size: 0.06 + size * 0.008,
      stretch: 0.03,
    })
    fx.burst('foam', p.x, 0.15, p.z, {
      n: clamp(Math.round(heavy * 2.4), 3, 30),
      speed: 1 + force * 0.25,
      area: wide,
      size: 0.45 + size * 0.1,
      alpha: 0.5,
      color: 0xf4ffff,
    })
    this.bubbles({ x: p.x, y: -0.6 - size * 0.15, z: p.z }, clamp(Math.round(heavy * 3), 8, 50), wide)
    const at = { x: p.x, y: 0, z: p.z }
    if (heavy > 6.5) this.hear('big', 'splash', at, { gain: clamp(heavy / 12, 0.55, 1.2), rate: clamp(1.15 - size * 0.05, 0.7, 1.1), range: 90 })
    else this.hear('splash', 'splash', at, { gain: clamp(heavy / 7, 0.3, 0.9), rate: clamp(1.25 - size * 0.08, 0.85, 1.25) })
  }
  // Species screen: a slow look at the nursery of the chosen zone.
  private browse(v: Full, dt: number, t: number) {
    const { w } = this
    w.pointer = false
    const s = species[this.pick],
      // Walkers pose on the shore, birds above it, everybody else in the water.
      where = s.flies ? 'sky' : ['bear', 'crocodile', 'penguin', 'crab'].includes(this.pick) ? 'shore' : 'sea',
      [x, depth, z, a] = where === 'sea' ? showcase[this.zone] : shoreOf(this.zone),
      bed = floor(x, z),
      full = { gull: 1.45, pelican: 1.7, crab: 1.1, seahorse: 1.5, jellyfish: 1.6, bear: 1.75, crocodile: 1.75, eel: 2.2, whale: 2.3, whaleShark: 2.3, swordfish: 2.4 }[this.pick as string] ?? 1.95,
      wide = w.camera.aspect > 1.25,
      // Long animals shrink to fit between the two panels.
      view = 3.17 * w.camera.aspect,
      room = view * (wide ? 1 - (clamp(innerWidth * 0.31, 300, 430) + clamp(innerWidth * 0.27, 280, 370) + 50) / innerWidth : 0.9),
      size = Math.min(full, room / 1.08),
      stand = where === 'shore' ? size * species[this.pick].girth : 0,
      y = where === 'shore' ? bed + stand : where === 'sky' ? Math.max(0, bed) + 3.2 : Math.max(Math.min(-2.6, bed + 3.4), depth)
    if (!this.model || this.model.kind !== this.pick) {
      if (this.model) this.zoo.give(this.model.kind, this.model.beast)
      this.model = { kind: this.pick, beast: this.zoo.take(this.pick) }
      this.entrance = 0
    }
    if (this.spot !== this.zone + where) {
      this.spot = this.zone + where
      this.ready = false
      w.look.fade = w.props.reducedMotion ? 0 : 0.7
    }
    this.entrance = Math.min(1, this.entrance + dt * 1.7)
    const arrive = (1 - this.entrance) ** 3 * (w.props.reducedMotion ? 0 : 1),
      drift = Math.sin(t * 0.13) * 0.1,
      d = look(a + drift, -0.05)
    sea.chase.value = 3.4
    w.camera.position.set(x - d.x * 3.4, y + 0.35 + (where === 'shore' ? 0.5 : 0), z - d.z * 3.4)
    // The animal stands between the catalogue on the left and its details on the right.
    const right = { x: Math.cos(a + drift), z: -Math.sin(a + drift) },
      side = wide ? 0.1 : 0,
      low = wide ? 0.05 : 0.75
    w.camera.lookAt(x + right.x * side, y - low, z + right.z * side)
    w.camera.fov += (50 - w.camera.fov) * Math.min(1, dt * 5)
    w.camera.updateProjectionMatrix()
    w.look.rush = 0
    w.focus = new T.Vector3(x, y, z)
    w.shadowRadius = 26
    const o = this.model.beast
    o.root.visible = true
    o.paint(this.coats[this.pick] ?? 0)
    o.root.scale.setScalar(size * (1 - arrive * 0.25))
    o.root.position.set(
      x + right.x * arrive * 2.6,
      y + (where === 'shore' ? 0 : Math.sin(t * 0.9) * 0.05),
      z + right.z * arrive * 2.6,
    )
    // Turned a little to the viewer, and by hand with a drag.
    const turn = a + 2.15 + Math.sin(t * 0.24) * 0.42 + this.spin
    if (this.pick === 'human') {
      // Keep the camera and mask in three-quarter view, with room for the fins.
      o.root.scale.setScalar(1.64)
      o.root.position.y += 0.22
      o.tilt.rotation.set(0.025, a + 2.26 + Math.sin(t * 0.57) * 0.2 + this.spin, 0)
    } else o.tilt.rotation.set(where === 'shore' ? 0 : Math.sin(t * 0.6) * 0.06, turn, 0)
    o.act({
      t: this.clock,
      dt,
      speed: where === 'shore' ? 0 : 0.9,
      run: false,
      turn: 0,
      land: where === 'shore',
      air: !!s.flies,
      rest: false,
      tuck: false,
      bite: filterFeeder(this.pick) ? Math.max(0, Math.sin(t * 0.5)) ** 6 : chomp(1 - ((t * 0.2) % 1) * 4),
      dash: false,
      flash: 0,
      ghost: 0,
      climb: 0,
    })
  }
  // Extra turn of the animal on the species screen.
  spin = 0
  private entrance = 1
  private spot = ''
  private crowd(v: Full, dt: number) {
    for (const [, a] of this.actors) {
      const r = (a.line.at() ?? a.last) as Row,
        l = lengthOf(a.kind, r.g)
      a.g += (r.g - a.g) * Math.min(1, dt * 3)
      const feeder = filterFeeder(a.kind),
        was = a.bite
      a.bite = feeder ? (flag(r.f, 64) ? 1 : 0) : Math.max(0, a.bite - dt / biteTime)
      if (!feeder && was > 0.44 && a.bite <= 0.44) this.hear('snap', 'swipe', r, { gain: 0.5, range: 30 })
      a.flash = Math.max(0, a.flash - dt * 4)
      const near = Math.hypot(
        r.x - this.w.camera.position.x,
        r.y - this.w.camera.position.y,
        r.z - this.w.camera.position.z,
      )
      a.beast.root.visible = near < (this.climate.below ? (this.w.scene.fog as T.Fog).far + l * 2 : 170)
      if (v.me?.dive && a.kind === 'human' && near < 0.65) a.beast.root.visible = false
      if (!a.beast.root.visible) continue
      a.beast.paint(a.last.coat)
      let at: { x: number; y: number; z: number; yaw: number; pitch: number } = r
      const rise = a.y ? (r.y - a.y) / Math.max(dt, 0.004) : 0
      // Leaping bodies point along their flight. People on deck ride the swell.
      if (flag(r.f, 512) && !flag(r.f, 8) && !species[a.kind].flies && r.v > 2)
        at = { ...r, pitch: Math.asin(clamp(rise / r.v, -0.95, 0.95)) }
      else if (a.kind === 'human' && flag(r.f, 8) && r.y > 2.5) at = { ...r, y: r.y + this.boats.bob(r.x, r.z, this.time) }
      this.place(a.beast, a.kind, a.g, at, a, dt, {
        speed: r.v,
        armed: a.last.armed,
        run: flag(r.f, 256),
        land: flag(r.f, 8),
        air: flag(r.f, 512),
        rest: flag(r.f, 4),
        tuck: flag(r.f, 2),
        dash: flag(r.f, 32),
        ghost: flag(r.f, 1) ? 0.95 : 0,
        bite: feeder ? a.bite : Math.max(chomp(a.bite), flag(r.f, 32) && species[a.kind].hunter ? 0.4 : 0),
        lunge: feeder ? 0 : lunge(a.bite),
        flash: a.flash,
      })
      // Leaping animals splash on the way out and back in.
      if (a.y < 0 !== r.y < 0 && a.y && near < 90 && !flag(r.f, 8) && (!species[a.kind].flies || r.y < 0))
        this.splash(r, Math.min(9, 3 + l), l)
      if (a.kind === 'human' && r.y < -0.5 && (a.breath -= dt) < 0) {
        a.breath = 2.6 + Math.random() * 2
        this.bubbles({ x: r.x, y: r.y + 0.1, z: r.z }, 9, 0.12)
        if (near < 18) this.sound.play('bubbles', r, { gain: 0.35, range: 20 })
      }
      if (flag(r.f, 32) && l > 1.5 && near < 30 && Math.random() < dt * 2)
        this.hear('swim', 'whoosh', r, { gain: 0.7, rate: 1.1, range: 34, gap: 0.5 })
      a.y = r.y
      if (flag(r.f, 16) && near < 42 && (a.bled += dt) > 0.22) {
        a.bled = 0
        this.blood(r, 2, 0.2 + l * 0.1)
      }
      if (flag(r.f, 256) && near < 40 && r.y < -0.3 && Math.random() < dt * 14) this.bubbles(r, 2, l * 0.2)
    }
    const b = this.pred.state
    if (v.me && b && v.me.bleed > 0 && (this.bled += dt) > 0.2) {
      this.bled = 0
      this.blood(b, 2, 0.15 + lengthOf(kinds[b.k], b.g) * 0.1)
    }
  }
  private bled = 0
  private fishery(v: Full, dt: number) {
    const { w } = this,
      seen = new Set<number>()
    for (const [id, x, z, yaw, stun, mark, aim] of v.sea.boats) {
      seen.add(id)
      let s = this.ships.get(id)
      if (!s) {
        s = ship(w, w.scene, id)
        s.root.position.set(x, 0, z)
        s.root.rotation.y = yaw
        this.ships.set(id, s)
      }
      const k = 1 - Math.exp(-dt * 6),
        p = s.root.position
      p.x += (x - p.x) * k
      p.z += (z - p.z) * k
      p.y = swell(p.x, p.z, this.time) * 0.8
      s.root.rotation.y += gap(yaw, s.root.rotation.y) * k
      s.hull.rotation.z =
        Math.sin(this.time * 1.1 + id) * 0.05 + (stun ? Math.sin(this.time * 2.4) * 0.22 : 0)
      s.hull.rotation.x = Math.cos(this.time * 0.8 + id) * 0.03 + (stun ? 0.12 : 0)
      const t = mark ? (mark === v.n ? this.pred.state : this.actors.get(mark)?.last) : undefined
      s.beam.visible = !!t && !stun
      const local = t
        ? Math.atan2(-(t.x - p.x), -(t.z - p.z)) - s.root.rotation.y
        : Math.sin(this.time * 0.4 + id) * 0.6
      s.man.rotation.y += gap(local, s.man.rotation.y) * Math.min(1, dt * 6)
      if (t) {
        const from = s.gun.getWorldPosition(new T.Vector3()),
          to = new T.Vector3(t.x, t.y, t.z)
        s.beam.position.copy(from)
        s.beam.lookAt(to)
        s.beam.rotateY(Math.PI)
        s.beam.scale.set(1, 1, from.distanceTo(to))
        ;(s.beam.material as T.MeshBasicMaterial).opacity =
          0.25 + 0.5 * (1 - Math.min(1, aim / 1.7)) + Math.sin(this.time * 30) * 0.1
        s.gun.rotation.x = clamp(
          Math.atan2(to.y - from.y, Math.hypot(to.x - from.x, to.z - from.z)),
          -1.2,
          0.3,
        )
      }
      if (stun && Math.random() < dt * 6) w.fx.burst('smoke', p.x, 2.6, p.z + 1, { n: 1, size: 0.9 })
      s.root.visible = true
    }
    for (const [id, s] of this.ships) if (!seen.has(id)) s.root.visible = s.beam.visible = false
    const nets = new Set<number>()
    for (const [id, x, z, yaw, left, full] of v.sea.nets) {
      nets.add(id)
      let n = this.nets.get(id)
      if (!n) this.nets.set(id, (n = web(w, w.scene)))
      n.root.position.set(x, 0, z)
      n.root.rotation.y = yaw
      n.root.visible = true
      // Sort of invisible, sometimes.
      n.u.seen.value =
        0.015 + 0.24 * Math.max(0, Math.sin(this.time * 0.35 + id * 2)) ** 2 + (full ? 0.35 : 0)
      n.u.pull.value += ((full ? clamp(1 - left / 17, 0, 1) : 0) - n.u.pull.value) * Math.min(1, dt * 2)
    }
    for (const [id, n] of this.nets)
      if (!nets.has(id)) {
        n.root.traverse((o) => o instanceof T.Mesh && o.geometry.dispose())
        n.root.removeFromParent()
        this.nets.delete(id)
      }
    const shots = new Set<number>()
    for (const [id, x, y, z, vx, vy, vz] of v.sea.spears) {
      shots.add(id)
      let s = this.spears.get(id)
      if (!s) {
        s = spear(w, w.scene)
        s.position.set(x, y, z)
        this.spears.set(id, s)
      }
      s.position.x += vx * dt + (x - s.position.x) * 0.1
      s.position.y += vy * dt + (y - s.position.y) * 0.1
      s.position.z += vz * dt + (z - s.position.z) * 0.1
      s.lookAt(s.position.x - vx, s.position.y - vy, s.position.z - vz)
      this.bubbles(s.position, 3, 0.1)
    }
    for (const [id, s] of this.spears)
      if (!shots.has(id)) {
        s.geometry.dispose()
        s.removeFromParent()
        this.spears.delete(id)
      }
  }
  private weather(v: Full, dt: number) {
    const { w } = this,
      eye = w.camera.position
    // Drifting specks give the water depth, spray and snow give the air life.
    if (this.climate.below && Math.random() < dt * 22) {
      const a = Math.random() * 6.28,
        d = 2 + Math.random() * 13
      w.fx.emit(eye.x + Math.cos(a) * d, eye.y + (Math.random() - 0.5) * 9, eye.z + Math.sin(a) * d, {
        sprite: 'glow',
        n: 1,
        color: 0xdffaf2,
        size: 0.035,
        grow: 1,
        life: 4,
        speed: 0.25,
        spread: 1,
        alpha: 0.5,
        add: 0.4,
      })
    }
    if (!this.climate.below && zoneAt(eye.x, eye.z) === 'antarctica' && Math.random() < dt * 40)
      w.fx.emit(
        eye.x + (Math.random() - 0.5) * 30,
        eye.y + 6 + Math.random() * 6,
        eye.z + (Math.random() - 0.5) * 30,
        {
          sprite: 'glow',
          n: 1,
          color: 0xffffff,
          size: 0.07,
          life: 4,
          speed: 1.5,
          dir: [0.7, -0.6, 0.2],
          spread: 0.2,
          gravity: 0.4,
          alpha: 0.9,
        },
      )
    for (const [id, x, y, z, r, age] of v.ink) {
      const last = this.inks.get(id) ?? -1
      if (last < 0) w.sfx('steam', { x, y, z }, { gain: 0.5, rate: 0.5 })
      if (this.clock - last > 0.28 || last < 0) {
        this.inks.set(id, this.clock)
        w.fx.emit(x, y, z, {
          sprite: 'smoke',
          n: last < 0 ? 16 : 3,
          color: [0x0b0a14, 0x17132a],
          size: r * 0.7,
          grow: 1.7,
          life: 1.6,
          speed: 0.7,
          spread: 1,
          drag: 1,
          alpha: 0.85 * clamp(1.3 - age / 9, 0, 1),
          area: r * 0.5,
        })
      }
    }
    if (this.inks.size > 80) this.inks.clear()
    const p = this.scent.geometry.getAttribute('position') as T.BufferAttribute,
      a = this.scent.geometry.getAttribute('age') as T.BufferAttribute
    v.scent.slice(0, 80).forEach(([, x, y, z, age], i) => {
      p.setXYZ(i, x, y, z)
      a.setX(i, age)
    })
    this.scent.geometry.setDrawRange(0, this.smelling ? v.scent.length : 0)
    p.needsUpdate = a.needsUpdate = true
  }
  // Names, food hints and floating numbers are plain elements over the canvas.
  private labels(v: Full, dt: number) {
    const box = this.marks
    if (!box) return
    const { w } = this,
      list: Mark[] = [],
      b = this.pred.state
    for (const [n, a] of this.actors) {
      if (!a.last.name || !a.beast.root.visible || flag(a.last.f, 1) || flag(a.last.f, 16384)) continue
      if (v.me?.dive && this.climate.below && a.beast.root.position.distanceTo(w.camera.position) > 6)
        continue
      const p = a.beast.root.position,
        l = lengthOf(a.kind, a.g)
      list.push({
        id: 'a' + n,
        x: p.x,
        y: p.y + l * 0.3 + 0.35,
        z: p.z,
        text: a.last.name,
        sub: isMega(a.kind, a.last.g) ? 'Megalodon' : undefined,
        tone: w.props.friendIds?.includes(a.last.id) ? 'friend' : 'name',
        hp: a.last.hp,
      })
    }
    if (b && this.smelling && this.clock - this.sensed.t < 3)
      for (const [i, [f, x, y, z]] of this.sensed.list.entries())
        list.push({
          id: 's' + i,
          x,
          y: y + 0.6,
          z,
          text: `${Math.round(Math.hypot(x - b.x, y - b.y, z - b.z))} m`,
          sub: foodInfo[f].name,
          tone: 'food',
          far: true,
        })
    for (const f of this.floats) {
      f.t += dt
      list.push({
        id: 'f' + f.x + f.z + f.text,
        x: f.x,
        y: f.y + f.t * 1.4,
        z: f.z,
        text: f.text,
        tone: 'dmg',
      })
    }
    this.floats = this.floats.filter((f) => f.t < 0.8)
    const rect = { x: w.canvas.clientWidth, y: w.canvas.clientHeight },
      foodLabels: { x: number; y: number }[] = [],
      q = new T.Vector3(),
      used = new Set<string>()
    for (const m of list) {
      q.set(m.x, m.y, m.z).applyMatrix4(w.camera.matrixWorldInverse)
      const behind = q.z > 0
      q.applyMatrix4(w.camera.projectionMatrix)
      let x = q.x,
        y = q.y
      const out = behind || Math.abs(x) > 0.93 || Math.abs(y) > 0.86
      if (out) {
        if (!m.far) continue
        if (behind) {
          x = -x
          y = -Math.abs(y) - 0.2
        }
        const k = Math.max(Math.abs(x) / 0.9, Math.abs(y) / 0.78, 0.001)
        x /= k
        y /= k
      }
      used.add(m.id)
      let el = this.tags.get(m.id)
      if (!el) {
        el = document.createElement('div')
        el.innerHTML = '<b></b><small></small><i><u></u></i>'
        box.append(el)
        this.tags.set(m.id, el)
      }
      if (el.className !== 'oc-mark is-' + m.tone) el.className = 'oc-mark is-' + m.tone
      let left = ((x + 1) / 2) * rect.x,
        top = ((1 - y) / 2) * rect.y
      if (m.tone === 'food') {
        // Nearby schools often project to the same edge when behind the camera.
        left = clamp(left, 58, rect.x - 58)
        top = clamp(top, 128, rect.y - 164)
        const direction = top > rect.y / 2 ? -1 : 1
        while (foodLabels.some((p) => Math.abs(p.x - left) < 100 && Math.abs(p.y - top) < 52))
          top += direction * 54
        foodLabels.push({ x: left, y: top })
      }
      el.style.transform = `translate(${left}px, ${top}px) translate(-50%, -100%)`
      const [name, sub, bar] = el.children as unknown as HTMLElement[]
      if (name.textContent !== m.text) name.textContent = m.text
      if (sub.textContent !== (m.sub ?? '')) sub.textContent = m.sub ?? ''
      bar.style.display = m.hp !== undefined && m.hp < 100 ? '' : 'none'
      ;(bar.firstChild as HTMLElement).style.width = (m.hp ?? 0) + '%'
    }
    for (const [id, el] of this.tags)
      if (!used.has(id)) {
        el.remove()
        this.tags.delete(id)
      }
    if (this.veil) {
      const me = v.me
      this.veil.style.setProperty('--blind', String(clamp((me?.blind ?? 0) / 2, 0, 1)))
      this.veil.style.setProperty('--poison', String(clamp((me?.poison ?? 0) / 2, 0, 1)))
      this.veil.style.setProperty('--hunt', String(me?.hunted ? 1 : 0))
      this.veil.style.setProperty('--low', String(me ? clamp(1 - me.hp / me.max / 0.45, 0, 1) : 0))
    }
  }
  private listen(v: Full, dt: number) {
    const { audio } = this.w,
      deep = this.climate.below,
      breath = v.me?.dive && deep ? (1 + Math.sin(this.clock * 1.55)) ** 2 * 0.25 : 0,
      b = this.me,
      surge = 0.5 + 0.32 * Math.sin(this.clock * 0.91) + 0.18 * Math.sin(this.clock * 1.43),
      speed = b ? clamp(Math.hypot(b.vx, b.vy, b.vz) / 16, 0, 1) : 0
    const own = this.sound.loaded,
      { engine } = this.boats
    // Synthesized water only fills in until the recordings arrive.
    audio.loop('sea', 'sea', {
      gain: own ? 0 : deep ? 0.12 + speed * 0.12 + breath * 0.045 : 0.12 + 0.1 * surge,
      freq: 1,
      tone: deep ? 0.32 + speed * 0.38 + breath * 0.17 : 0.85 + surge * 0.65,
    })
    audio.loop('wind', 'wind', { gain: deep ? 0 : 0.045 + 0.03 * surge, freq: 1 })
    this.sound.update(v, deep, dt)
    const depth = Math.max(0, -this.w.camera.position.y)
    this.sound.loop('under', deep ? 0.55 + speed * 0.3 : 0, { tone: 5200 * Math.exp(-depth / 45) + 500 + speed * 2500, rate: 0.94 + speed * 0.1 })
    // From just below, the waves are still a dull rumble overhead.
    this.sound.loop('waves', deep ? 0.3 * Math.exp(-depth / 5) : 0.5 * Math.exp(-Math.max(0, this.w.camera.position.y) / 40) + 0.08, {
      tone: deep ? 420 : 15000,
    })
    this.sound.loop('breath', v.me?.dive && deep ? 0.34 : 0, { tone: 5200 })
    const right = this.w.camera.matrixWorld.elements,
      ex = engine.x - this.w.camera.position.x,
      ez = engine.z - this.w.camera.position.z,
      far = Math.hypot(ex, ez)
    this.sound.loop('engine', engine.d < 110 ? 0.62 * (1 - Math.max(0, engine.d) / 110) ** 2 : 0, {
      rate: 0.85 + Math.min(1, Math.abs(engine.v) / 15) * 0.85,
      tone: deep ? 620 : 7000,
      pan: far > 5 ? clamp((ex * right[0] + ez * right[2]) / far, -0.8, 0.8) : 0,
    })
    if (deep !== this.wet && v.me) this.hear(deep ? 'bubbles' : 'splash', 'plop', undefined, { gain: 0.3, gap: 0.8 })
    this.wet = deep
  }
  // The place shown in the interface.
  here() {
    const p = this.pred.state ?? this.w.camera.position
    return zoneInfo[zoneAt(p.x, p.z)]
  }
  // The hiding place in reach, if this animal fits inside.
  den() {
    const b = this.pred.state,
      kind = b && kinds[b.k]
    if (!b || !kind || !species[kind].hides) return
    return dens.find(
      (d) => lengthOf(kind, b.g) < d.size && Math.hypot(d.x - b.x, d.y + 0.6 - b.y, d.z - b.z) < 3.4,
    )
  }
  // Pixels of the chart: depth and zone colours, drawn once.
  chart(size = 256) {
    if (this.paper) return this.paper
    const c = document.createElement('canvas')
    c.width = c.height = size
    const x = c.getContext('2d')!,
      img = x.createImageData(size, size),
      tint: Record<Zone, number[]> = {
        antarctica: [116, 178, 214],
        jungle: [66, 132, 92],
        tropics: [40, 178, 168],
        open: [22, 74, 128],
        fishing: [56, 104, 122],
        sanctuary: [92, 196, 150],
      }
    for (let j = 0; j < size; j++)
      for (let i = 0; i < size; i++) {
        const wx = ((i + 0.5) / size - 0.5) * half * 2,
          wz = ((j + 0.5) / size - 0.5) * half * 2,
          y = floor(wx, wz),
          k = clamp(1.15 + y / 110, 0.45, 1.15),
          q =
            y > 0
              ? zoneAt(wx, wz) === 'antarctica'
                ? [240, 248, 255]
                : zoneAt(wx, wz) === 'jungle' && y > 0.8
                  ? [58, 118, 58]
                  : y > 14 && isles.some((i) => i.look === 'volcano' && Math.hypot(i.x - wx, i.z - wz) < i.r)
                    ? [112, 74, 62]
                    : y > 3
                  ? [104, 150, 82]
                  : [238, 214, 158]
              : tint[zoneAt(wx, wz)].map((v) => v * k),
          at = (j * size + i) * 4
        img.data[at] = q[0]
        img.data[at + 1] = q[1]
        img.data[at + 2] = q[2]
        img.data[at + 3] = 255
      }
    x.putImageData(img, 0, 0)
    for (const b of blocks) {
      x.fillStyle = b.kind === 'floe' || b.kind === 'berg' ? '#f4fbff' : b.kind === 'deck' ? '#ffb23e' : '#6d6a63'
      x.beginPath()
      x.arc(
        (b.x / half / 2 + 0.5) * size,
        (b.z / half / 2 + 0.5) * size,
        Math.max(1.1, (b.r / half / 2) * size),
        0,
        7,
      )
      x.fill()
    }
    return (this.paper = c)
  }
  private paper?: HTMLCanvasElement
}
