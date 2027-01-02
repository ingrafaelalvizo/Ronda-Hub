// Client scene: prediction, cameras, lights, effects and sound. React draws the panels on top.
import * as T from 'three'
import type { World } from '../common/stage'
import { Predictor, Timeline } from '../common/predict'
import { gap } from '../common/net'
import { lightning, moods, weatherOf } from './biomes'
import { Battle } from './battle'
import { pose, roar } from './beasts'

import { Clay, clayMaterial, free, gates, mist, solid } from './clay'
import { cosmos, sunDir, sunWorld, type Cosmos } from './cosmos'
import {
  batteries,
  foes,
  foeKinds,
  heroes,
  heroIds,
  isLab,
  improvised,
  resistsClubs,
  items as itemKinds,
  level as upLevel,
  mobIds,
  mobs as mobKinds,
  place,
  rules,
  weapons,
  type HeroId,
  type MobId,
  type WeaponId,
} from './data'
import { Dread } from './dread'
import { Exterior, gust } from './exterior'
import { Giants, shaft } from './giants'
import { cell, deck, generate, inShip, isInside, roomAt, space, type Level, type V } from './ground'
import { closed, hull, lowered, type Hull } from './hull'
import { animate, damageSuit, forearm, hero, muzzleOf, outfitHero, uniformColour, type Rig } from './heroes'
import { Ragdoll, type Terrain } from './ragdoll'
import { costumeOf } from './wardrobe'
import { actorDetail, crawl, dropModels, item, monster, muzzle, sight, weapon, type Monster } from './models'
import { layoutOf } from './layout'
import { pitchOf } from './raid'
import { indoor, type Indoor } from './rooms'
import type { MateView, View } from './sim'
import { expeditionMusic, gaits, huntCalls, weatherGain } from './sound'
import { entry, gapTo, reach, turnRate, type Ship } from './space'
import { Stash } from './stash'
import { outdoor, visibleScenery, type Glow, type Outdoor } from './surface'
import { choose, type Option } from './use'
import { bit, dry, eyeOf, Lock, look as gaze, mounted, pack, step, type Body, type Input } from './walk'

export type PanelName =
  | ''
  | 'map'
  | 'ship'
  | 'bench'
  | 'comms'
  | 'wardrobe'
  | 'emotes'
  | 'yard'
  | 'store'
  | 'settings'
  | 'tele'
  | 'medals'
export type Ui = {
  panel: PanelName
  third: boolean
  locked: boolean
  option?: Option
  near: string // world in landing range
  watch: string // spectated crew member
  pick: HeroId // highlighted in the hero screen
  zone: 'space' | 'ground' | 'inside'
  scope: boolean // looking through the rifle scope
}
type Mate = {
  rig: Rig
  line: Timeline<Record<string, unknown>>
  last: MateView
  hp: number
  step: number
  doll?: Ragdoll
  fell: number // seconds on the floor
  crawls: boolean
  push?: V
}
type Mob = {
  m: Monster
  line: Timeline<Record<string, unknown>>
  row: View['mobs'][number]
  dead: number
  clear: boolean
  mask?: Rig
  high: boolean
  gone: number // metres walked since its last audible step
  x?: number
  z?: number
}
const ghostMat = () =>
  new T.MeshBasicMaterial({
    color: 0xff7a3a,
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
    depthFunc: T.GreaterDepth,
    blending: T.AdditiveBlending,
    fog: false,
  })
const clampTo = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v))
const smooth = (a: number, b: number, v: number) => {
  const t = clampTo((v - a) / (b - a), 0, 1)
  return t * t * (3 - 2 * t)
}
const tmp = new T.Vector3()
const shotSound = (id: WeaponId): ['blast' | 'rifle' | 'laser', number, number] =>
  id === 'scatter'
    ? ['blast', 0.9, 1]
    : id === 'rifle'
      ? ['blast', 0.8, 1.45]
      : id === 'smg'
        ? ['rifle', 0.42, 1.35]
        : id === 'pistol'
          ? ['rifle', 0.5, 0.95]
          : ['laser', 0.42, 1]
const recoil = (id: WeaponId) =>
  (({ rifle: 0.034, scatter: 0.042, pistol: 0.014, smg: 0.0065 }) as Record<string, number>)[id] ?? 0.004

export class Game {
  ui: Ui = {
    panel: '',
    third: false,
    locked: false,
    near: '',
    watch: '',
    pick: 'tech',
    zone: 'space',
    scope: false,
  }
  onUi = () => {}
  marks?: HTMLElement // layer for name tags and direction markers
  veil?: HTMLElement
  hits?: HTMLElement
  prompt?: HTMLElement
  yaw = 0
  pitch = 0
  private level: Level = space()
  private cabin = this.level
  private get plan() {
    return layoutOf(this.cabin.frame)
  }
  private aboard = (p: V) => inShip(p, this.cabin.frame)
  private key = ''
  private pred = new Predictor<Body, Input>(
    (b, i, dt) => step(b, i, dt, this.level.ground),
    (b) => ({ ...b }),
  )
  private acc = 0
  private seen?: View
  private lastFx = -1
  private lock = false
  private lockFailed = false
  private crew = new Map<string, Mate>()
  private mobs = new Map<number, Mob>()
  private loot = new Map<number, { mesh: T.Mesh; kind: string; x: number; y: number; z: number }>()
  private bolts = new Map<number, { mesh: T.Mesh; to: T.Vector3 }>()
  private zones = new Map<number, { mesh: T.Object3D; kind: string }>()
  private line = new Timeline<Record<string, unknown>>(80)
  private ship: Hull = hull()
  private stars: Cosmos = cosmos()
  private out?: Outdoor
  private rooms?: Indoor
  private stash?: Stash
  private giants: Giants
  private exterior = new Exterior()
  private battle: Battle
  private dread: Dread
  private bright = 1 // how lit the room around the camera is, eased like an eye adapting
  private trigger = 0
  private usePress = false
  private reloadPress = false
  private pulled = false // the trigger was down during the last step
  previewAngle = 0
  fitting = false
  turntable = 0
  private orbit = 0
  private actors = new T.Group()
  private lineup = new Map<HeroId, Rig>()
  private lamps: { light: T.PointLight; glow?: Glow; power: number }[] = []
  private torch = new T.SpotLight(0xfff1d6, 0, 34, 0.62, 1, 1)
  // Light that bounces off whatever the flashlight hits.
  private spill: Glow = { x: 0, y: 0, z: 0, color: 0xfff1dc, power: 3.6, range: 9 }
  private bolt = 0
  private pull = 0 // how hard the nearest world draws the ship in
  private beams: T.SpotLight[] = []
  private cones: ReturnType<typeof shaft>[] = [] // the visible part of a crewmate's flashlight
  private lootMat = clayMaterial({ rim: 0.21, detail: 0.7, wear: 0.58 })
  private seenMat = ghostMat()
  private hand = new T.Group()
  private handKey = ''
  private grips: T.Object3D[] = []
  private handMat = clayMaterial({ detail: 0.2, rim: 0.035 })
  private streaks: T.LineSegments
  private specks: Float32Array
  private tracers: { m: T.Mesh; t: number; life: number }[] = []
  private rings: { m: T.Mesh; t: number }[] = []
  private worldY = 0
  private shipY = 0
  private white = 0
  private dusk = -1
  private skyKey = ''
  private bob = 0
  private eyeY = 0
  private kick = 0
  private sway = new T.Vector2()
  private hurtAt = -9
  private roll = 0
  private stepAt = 0
  private spectate = 0
  private air = 0
  private songKey: ReturnType<typeof expeditionMusic> = null
  private fov = 74
  private tags = new Map<string, HTMLElement>()
  private wasSeat = false
  private crewOffset = 0
  constructor(readonly w: World) {
    this.giants = new Giants(w)
    w.scene.add(this.exterior.root)
    this.battle = new Battle(w, this.ship.root, this.ship.cabin)
    this.dread = new Dread(w)
    this.stars.root.add(this.battle.root)
    w.scene.add(this.actors, this.ship.root, this.stars.root, this.stars.sky, this.hand, this.giants.root)
    w.camera.near = 0.03
    w.camera.far = 6000
    w.shadowRadius = 34
    for (let i = 0; i < 7; i++) {
      const light = new T.PointLight(0xffffff, 0, 10, 1.7)
      w.scene.add(light)
      this.lamps.push({ light, power: 0 })
    }
    const t = this.torch
    t.castShadow = true
    t.shadow.bias = -0.002
    t.shadow.normalBias = 0.03
    t.shadow.camera.near = 0.2
    t.shadow.needsUpdate = true // the map must exist before any lit draw, even while the lamp is off
    w.scene.add(t, t.target)
    for (let i = 0; i < 3; i++) {
      const s = new T.SpotLight(0xfff0d8, 0, 26, 0.46, 0.75, 1)
      w.scene.add(s, s.target)
      this.beams.push(s)
      const cone = shaft(0xfff0d8, 0.05, 2.5, 5.5, 0.13)
      cone.visible = false
      w.scene.add(cone)
      this.cones.push(cone)
    }
    // Speed streaks around the ship.
    const n = 260
    this.specks = new Float32Array(n * 3).map(() => (Math.random() - 0.5) * 240)
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.BufferAttribute(new Float32Array(n * 6), 3))
    this.streaks = new T.LineSegments(
      g,
      new T.LineBasicMaterial({
        color: 0xaecbff,
        transparent: true,
        opacity: 0.55,
        blending: T.AdditiveBlending,
        depthWrite: false,
        fog: false,
      }),
    )
    this.streaks.frustumCulled = false
    w.scene.add(this.streaks)
    w.onMove = (e) => this.turn(e.movementX, e.movementY)
    w.onKey = (k) => this.press(k)
    w.onWheel = (d) => this.scroll(d)
    // Panels keep their key presses to themselves, so close them before they see M.
    window.addEventListener('keydown', this.panelKey, true)
    ;(window as unknown as { __gk?: Game }).__gk = this
  }
  private panelKey = (e: KeyboardEvent) => {
    if (
      (e.code !== 'KeyM' &&
        !(e.code === 'KeyJ' && this.ui.panel === 'emotes') &&
        !(e.code === 'KeyL' && this.ui.panel === 'medals') &&
        !(e.code === 'KeyU' && this.ui.panel === 'wardrobe') &&
        !(e.code === 'KeyB' && this.ui.panel === 'ship')) ||
      e.repeat ||
      !this.ui.panel ||
      this.ui.panel === 'settings' ||
      this.w.props.paused
    )
      return
    e.preventDefault()
    e.stopImmediatePropagation()
    this.resume()
  }
  get v(): View {
    return this.w.props.state as View
  }
  get id() {
    return this.w.id
  }
  get me() {
    return this.v.crew.find((c) => c.id === this.id)
  }
  get body() {
    return this.pred.state
  }
  get map() {
    return this.level
  }
  private set(o: Partial<Ui>) {
    let change = false
    for (const k in o) if (this.ui[k as keyof Ui] !== o[k as keyof Ui]) change = true
    if (!change) return
    this.ui = { ...this.ui, ...o }
    this.onUi()
  }
  open(panel: PanelName) {
    if (this.me && this.me.lock >= Lock.down && panel && panel !== 'settings' && panel !== 'medals') return
    if (this.v.over || this.v.phase === 'choose')
      panel = panel === 'settings' || panel === 'medals' ? panel : ''
    this.set({ panel })
    if (panel) {
      this.usePress = false
      if (document.pointerLockElement) document.exitPointerLock()
      this.w.sfx('tab')
    }
  }
  // Close a panel and take the mouse back. Must run inside a click or key handler.
  resume() {
    this.set({ panel: '' })
    this.w.keys.clear()
    if (!this.lockFailed && !this.w.props.paused) this.w.canvas.requestPointerLock?.()?.catch?.(() => {})
  }
  pick(id: HeroId) {
    this.set({ pick: id })
    this.w.send({ type: 'hero', id })
  }
  private turn(dx: number, dy: number) {
    if (this.ui.panel || this.v.phase === 'choose') return
    if (!this.ui.locked && !this.lockFailed) return
    const s = (sens() * 0.0021) / (this.body?.aim ? (weapons[this.body.weapon].zoom ?? 1) * 0.85 : 1)
    this.yaw -= dx * s
    this.pitch = clampTo(this.pitch - dy * s, -1.45, 1.45)
    this.sway.x += dx * 0.0004
    this.sway.y += dy * 0.0004
    const b = this.body
    if (b?.lock !== Lock.seat) return
    if (b.post) return void (this.pitch = pitchOf(b.post, this.pitch))
    this.yaw = clampTo(this.yaw, -0.85, 0.85)
    this.pitch = clampTo(this.pitch, -0.8, 0.8)
  }
  private scroll(d: number) {
    const me = this.me
    if (!me?.bag.length || this.ui.panel) return
    const n = (this.v.me!.sel + (d > 0 ? 1 : me.bag.length - 1)) % me.bag.length
    this.w.send({ type: 'slot', n })
    this.w.sfx('tick', undefined, { gain: 0.5 })
  }
  private press(k: string) {
    const v = this.v,
      b = this.body,
      send = this.w.send
    if (v.phase === 'choose' || v.over || !b) return
    if (this.ui.panel) return
    if (b.lock === Lock.dead) {
      if (k === 'Mouse0' || k === 'Space') this.spectate++
      return
    }
    if (b.lock === Lock.down) {
      if (k === 'KeyT') send({ type: 'ping' })
      return
    }
    // A quick press and release may fall between two fixed simulation steps.
    if (k === 'KeyE') this.usePress = true
    if (b.lock === Lock.free) {
      if (k === 'KeyZ' && v.phase === 'ground') send({ type: 'scan' })
      if (k === 'KeyJ' && !b.busy) this.open('emotes')
      if (k === 'KeyU' && this.aboard(b)) this.open('wardrobe')
    }
    if (k === 'KeyL') this.open('medals')
    if (k === 'KeyV') this.set({ third: !this.ui.third })
    if (b.lock === Lock.free && b.weapon !== 'none') {
      if (k === 'KeyR' && weapons[b.weapon].pack && !b.holstered) this.reloadPress = true
      else if (k === 'KeyR' || k === 'KeyQ') send({ type: 'holster' })
    }
    if (k === 'KeyB' && v.phase === 'space') this.open('ship')
    if (k === 'KeyM') {
      if (v.phase === 'space') this.open('map')
      else if (v.phase === 'ground' && (b.hero === 'rocky' || b.hero === 'tech' || this.aboard(b)))
        this.open('comms')
      else if (v.phase === 'ground')
        this.w.props.notify(
          'Only Tech can use the computer from here. Everyone else needs the console in the ship',
        )
    }
    if (k === 'KeyT') send({ type: 'ping' })
    if (k === 'KeyF' && b.lock !== Lock.seat) {
      if (!this.me?.battery && !mounted(b))
        return this.w.props.notify('Battery empty · Recharge aboard the ship')
      send({ type: 'light' })
      this.w.sfx('toggle')
    }
    if (k === 'KeyG' && b.lock !== Lock.seat) send({ type: 'drop' })
    if (b.lock === Lock.seat && !b.post) {
      if (k === 'Space') send({ type: 'land' })
      if (k === 'KeyX') send({ type: 'helm', id: 'auto' })
    }
    const n = Number(k.replace('Digit', '')) - 1
    if (k.startsWith('Digit') && n >= 0 && n < (this.me?.bag.length ?? 0)) {
      const q = this.me!.bag[n]
      send(itemKinds[q.kind]?.use ? { type: 'item', n } : { type: 'slot', n })
    }
  }

  // ---- Level ----
  private syncLevel(v: View) {
    const world = v.phase === 'ground' || v.phase === 'launch',
      scenery = world || v.phase === 'landing'
    if (v.ship.frame !== this.cabin.frame) {
      this.cabin = space(v.ship.frame)
      this.battle.dock(this.plan.mounts)
    }
    const key = scenery ? `${v.at}/${v.seed}/${v.size}/${v.ship.frame}` : ''
    if (key !== this.key) {
      this.key = key
      if (this.out) free(this.out.root)
      if (this.rooms) free(this.rooms.root)
      this.stash?.close()
      this.out = this.rooms = this.stash = undefined
      this.dusk = -1
      this.wall = undefined
      if (key) {
        this.wall = generate(v.at, v.seed, v.size, v.ship.frame)
        this.out = outdoor(this.wall)
        this.out.root.visible = false
        this.w.scene.add(this.out.root)
        this.warm(this.out.root)
        // One slow step per frame, hidden by the clouds.
        const wall = this.wall,
          step = (run: () => void) => () => this.wall === wall && run()
        this.chores.unshift(
          step(() => {
            if (!wall.rooms.length) return
            this.rooms = indoor(wall)
            this.rooms.root.visible = false
            this.w.scene.add(this.rooms.root)
            this.warm(this.rooms.root)
          }),
          step(() => {
            if (!wall.caches.length) return
            this.stash = new Stash(wall)
            this.w.scene.add(this.stash.root)
          }),
        )
        this.w.renderer.shadowMap.needsUpdate = true
        // Sculpt this world's creatures one per frame, long before the first one shows up.
        if (this.wall.caches.length)
          for (const k of new Set<MobId>([
            ...(place(v.at)?.mobs ?? []).map((m) => m[0]),
            'shade',
            'skinner',
            'moth',
            'maw',
            'hart',
          ]))
            this.chores.push(() => free(monster(k, false).root))
      }
    }
    this.level = world && this.wall ? this.wall : this.cabin
    v.doors.forEach((d, i) => (this.level.ground.open[i] = !!d))
    this.level.ground.rampOpen = v.rampOpen
  }
  // Compile shaders in the background while the ship is still in the clouds, so doors open without a freeze.
  private warm(...roots: (T.Object3D | undefined)[]) {
    const { camera, scene, pipe } = this.w
    pipe.compile(roots, camera, scene)
  }
  private wall?: Level
  private chores: (() => void)[] = [] // slow preparation, one step per frame

  // Warm the common shader variants on a few sample meshes. Building an
  // entire throwaway planet here used to stall the character picker.
  private pins: T.Object3D[] = []
  private prepare() {
    const sample = new Clay().gem(0xffffff, 0, 0, 0, 1).build()
    this.pins = [
      new T.Mesh(sample, this.lootMat),
      new T.Mesh(sample, clayMaterial({ panels: true })),
      new T.InstancedMesh(sample, clayMaterial(), 1),
      new T.InstancedMesh(sample, clayMaterial({ sway: 0.2 }), 1),
      new T.Mesh(sample, new T.MeshBasicMaterial({ vertexColors: true })),
    ]
    const sampleGiant = this.v.phase === 'choose'
    if (sampleGiant) this.giants.sync([[-1, ...Array(19).fill(0)]])
    this.warm(...this.pins, this.stars.root, this.giants.root, this.battle.root, this.exterior.root)
    if (sampleGiant) this.giants.sync([])
    for (const step of this.battle.prepare()) this.chores.push(step)
  }

  // ---- Frame ----
  private frames = 0
  frame = (dt: number, t: number) => {
    // The first picture waits until its shaders are ready. The menu stays responsive meanwhile.
    if (++this.frames === 1) this.w.hold = true
    if (this.frames === 2)
      void this.w.pipe.prepare(this.w.scene, this.w.camera, this.w.scene).then(() => (this.w.hold = false))
    if (this.frames === 20) this.prepare()
    else this.chores.shift()?.()
    const { w } = this,
      v = this.v
    if (!v?.crew) return
    if (v !== this.seen) this.snapshot(v)
    const want = !this.ui.panel && v.phase !== 'choose' && !v.over
    if (this.lock && !w.pointer && want) this.lockFailed = true
    if (want !== this.lock || (this.lockFailed && w.pointer)) {
      this.lock = want
      w.pointer = want && !this.lockFailed
    }
    const locked = document.pointerLockElement === w.canvas || this.lockFailed
    if (locked !== this.ui.locked) this.set({ locked })
    this.simulate(dt, v)
    this.pred.settle(dt)
    const b = this.pred.view()
    this.place(dt, t, v, b)
    this.effects(v, t)
    this.draw(dt, t, v, b)
    this.view(dt, t, v, b)
    this.mood(dt, t, v, b)
    this.light(dt, t, v)
    this.audio(dt, v, b)
    this.labels(v, b)
  }
  private snapshot(v: View) {
    const first = !this.seen
    if (this.ui.panel === 'ship' && (v.phase !== 'space' || v.over)) this.set({ panel: '' })
    this.seen = v
    this.syncLevel(v)
    this.ship.outfit(v.ship.frame, v.ship.paint, v.ship.guns[0])
    this.battle.guns.forEach((g, i) => {
      const gun = v.ship.guns[i + 1]
      g.yoke.scale.set(gun === 1 ? 1.2 : 1, 1, gun === 2 ? 1.45 : 1)
    })
    this.giants.sync(v.giants as number[][])
    const now = performance.now()
    this.line.push({ ...v.ship } as unknown as Record<string, unknown>, now)
    this.battle.sync(v.raid, now)
    if (v.me) {
      const old = this.pred.state
      const far = old ? Math.hypot(old.x - v.me.body.x, old.z - v.me.body.z) : 99
      if (v.me.body.lock >= Lock.down && this.ui.panel && this.ui.panel !== 'settings')
        this.set({ panel: '' })
      this.pred.confirm(v.me.body as Body, v.me.ack)
      if (!old) {
        this.yaw = v.me.body.yaw
        this.pitch = 0
      }
      if (far > 30) this.eyeY = this.pred.state!.y
    }
    const live = new Set<string>()
    for (const c of v.crew) {
      live.add(c.id)
      let m = this.crew.get(c.id)
      if (m && m.last.hero !== c.hero) {
        free(m.rig.root)
        this.crew.delete(c.id)
        m = undefined
      }
      if (!m) {
        m = { rig: hero(c.hero), line: new Timeline(95), last: c, hp: c.hp, step: 0, fell: 0, crawls: false }
        m.rig.root.rotation.order = 'YXZ'
        this.actors.add(m.rig.root)
        this.crew.set(c.id, m)
      }
      if (Math.hypot(m.last.x - c.x, m.last.z - c.z) > 12) m.line = new Timeline(95)
      m.last = c
      outfitHero(m.rig, c.hero, c.outfit)
      damageSuit(m.rig, c.torn)
      m.line.push({ x: c.x, y: c.y, z: c.z, yaw: c.yaw, pitch: c.pitch, vx: c.vx, vz: c.vz }, now)
    }
    for (const [id, m] of this.crew)
      if (!live.has(id)) {
        free(m.rig.root)
        this.crew.delete(id)
      }
    const beasts = new Set<number>()
    for (const row of v.mobs) {
      const [id, kind, x, y, z, yaw] = row as [number, number, number, number, number, number]
      beasts.add(id)
      let q = this.mobs.get(id)
      if (!q) {
        const m = monster(mobIds[kind], !!row[9])
        m.root.traverse((o) => {
          if (o instanceof T.Mesh) m.ghost.push(o)
        })
        m.ghost = m.ghost.map((o) => {
          const g = new T.Mesh(o.geometry, this.seenMat)
          g.renderOrder = 40
          g.visible = false
          o.add(g)
          return g
        })
        q = { m, line: new Timeline(95), row, dead: 0, clear: false, high: false, gone: 0 }
        this.actors.add(m.root)
        this.mobs.set(id, q)
      }
      if (Math.hypot((q.row[2] as number) - x, (q.row[4] as number) - z) > 9) q.line = new Timeline(95)
      q.row = row
      q.line.push({ x, y, z, yaw }, now)
      // A posing Skinwalker looks like the crewmate it copied.
      const skin = q.m.kind === 'skinner' && row[7] === pose ? (row[10] as number) : 0
      if (skin && !q.mask) {
        q.mask = hero(heroIds[skin - 1])
        outfitHero(q.mask, heroIds[skin - 1], v.crew[row[11]]?.outfit ?? 0)
        q.mask.root.rotation.order = 'YXZ'
        this.actors.add(q.mask.root)
      } else if (!skin && q.mask) {
        free(q.mask.root)
        q.mask = undefined
      }
    }
    for (const [id, q] of this.mobs)
      if (!beasts.has(id)) {
        this.seenMat.userData.shared = true
        free(q.m.root)
        if (q.mask) free(q.mask.root)
        this.mobs.delete(id)
      }
    const goods = new Set<number>()
    for (const [id, kind, x, y, z] of v.items as [number, string, number, number, number, number][]) {
      goods.add(id)
      let q = this.loot.get(id)
      if (!q) {
        const mesh = item(kind, this.lootMat)
        mesh.castShadow = mesh.receiveShadow = true
        mesh.rotation.y = id * 2.4
        mesh.position.set(x, y, z)
        this.actors.add(mesh)
        q = { mesh, kind, x, y, z }
        this.loot.set(id, q)
      }
      q.x = x
      q.y = y
      q.z = z
    }
    for (const [id, q] of this.loot)
      if (!goods.has(id)) {
        q.mesh.removeFromParent()
        this.loot.delete(id)
      }
    const flying = new Set<number>()
    for (const [id, kind, x, y, z] of v.shots as [number, string, number, number, number][]) {
      flying.add(id)
      let q = this.bolts.get(id)
      if (!q) {
        const mesh = new T.Mesh(
          new T.IcosahedronGeometry(kind === 'acid' ? 0.2 : 0.14, 1),
          new T.MeshBasicMaterial({
            color: new T.Color(kind === 'acid' ? 0x9dff4a : 0x67d8ff).multiplyScalar(2.4),
          }),
        )
        mesh.position.set(x, y, z)
        this.actors.add(mesh)
        q = { mesh, to: new T.Vector3() }
        this.bolts.set(id, q)
      }
      q.to.set(x, y, z)
    }
    for (const [id, q] of this.bolts)
      if (!flying.has(id)) {
        free(q.mesh)
        this.bolts.delete(id)
      }
    const areas = new Set<number>()
    for (const [id, kind, x, y, z, r] of v.zones as [
      number,
      string,
      number,
      number,
      number,
      number,
      number,
    ][]) {
      areas.add(id)
      if (this.zones.has(id)) continue
      const g = new T.Group()
      g.position.set(x, y, z)
      if (kind === 'dome') {
        g.add(
          new T.Mesh(
            new T.SphereGeometry(r, 32, 16, 0, 6.2832, 0, 1.6),
            new T.ShaderMaterial({
              transparent: true,
              depthWrite: false,
              side: T.DoubleSide,
              blending: T.AdditiveBlending,
              uniforms: { time: { value: 0 } },
              vertexShader:
                'varying vec3 n, w, o; void main(){ o = position; n = normalize(normalMatrix * normal); w = (modelViewMatrix * vec4(position, 1.)).xyz; gl_Position = projectionMatrix * vec4(w, 1.); }',
              fragmentShader:
                'varying vec3 n, w, o; uniform float time; void main(){ float e = pow(1. - abs(dot(normalize(n), normalize(w))), 2.); float s = smoothstep(.93, 1., sin(o.y * 7. - time * 4.)); gl_FragColor = vec4(vec3(.45, .55, 1.6) * (e * 1.4 + .08 + s * .3), 1.); }',
            }),
          ),
        )
      } else {
        solid(
          g,
          new Clay()
            .tube(0x3d4350, 0, 0.05, 0, 0.42, 0.1, 0.42, { metal: 0.7, rough: 0.4 })
            .ring(0x67d8ff, 0, 0.1, 0, 0.14, 0.02, { glow: 3, rot: [Math.PI / 2, 0, 0] }),
          clayMaterial(),
        )
      }
      this.actors.add(g)
      this.zones.set(id, { mesh: g, kind })
    }
    for (const [id, q] of this.zones)
      if (!areas.has(id)) {
        free(q.mesh)
        this.zones.delete(id)
      }
    this.out?.nodes.forEach((n, i) => (n.visible = v.ore[i] > 0))
    if (first) this.lastFx = v.fx.at(-1)?.n ?? -1
  }
  private input(v: View): Input {
    const { w } = this,
      b = this.body!
    const still = b.lock === Lock.dead || !!this.ui.panel || w.props.paused || v.phase === 'choose'
    let bits = 0
    if (!still) {
      const free = this.ui.locked
      if (w.key('Space') && b.lock !== Lock.seat) bits |= bit.jump
      if (w.key('ShiftLeft', 'ShiftRight')) bits |= bit.run
      if (w.key('KeyC', 'ControlLeft')) bits |= bit.crouch
      if (free && !v.me?.giantGrab && w.key('Mouse0')) bits |= bit.fire
      if (free && !v.me?.giantGrab && w.key('Mouse2')) bits |= bit.aim
      if (this.usePress || w.key('KeyE')) bits |= bit.use
      if (this.reloadPress) bits |= bit.reload
    }
    this.usePress = this.reloadPress = false
    return { mx: still ? 0 : w.steer, mz: still ? 0 : w.throttle, yaw: this.yaw, pitch: this.pitch, bits }
  }
  facingChasm() {
    const b = this.body
    if (!b?.ground || b.lock !== Lock.free) return false
    const gap = this.level.ground.chasmAt(b.x, b.z, 3)
    return !!gap && Math.abs(gap.y - b.y) < 1 && Math.sign(b.x - gap.x) * Math.sin(this.yaw) > 0.4
  }
  private simulate(dt: number, v: View) {
    if (!this.body || v.over) return
    this.acc = Math.min(0.1, this.acc + dt)
    while (this.acc >= 1 / 60) {
      this.acc -= 1 / 60
      const b = this.body,
        seat = b.lock === Lock.seat
      if (seat && !this.wasSeat)
        ((this.yaw = b.post === 2 ? Math.PI : 0), (this.pitch = b.post === 2 ? -0.45 : 0))
      this.wasSeat = seat
      const i = this.input(v),
        shots = b.shots,
        charging = b.recharge > 0,
        ground = b.ground,
        fall = b.vy
      // The ship turns under the pilot, so the view offset shrinks by the same amount.
      if (seat && !b.post && v.phase === 'space') {
        this.yaw -= turnRate(this.yaw) / 60
        this.pitch -= turnRate(this.pitch, 0.8) / 60
      }
      if (v.phase !== 'ground') i.bits &= seat ? ~bit.aim : ~(bit.fire | bit.aim)
      this.trigger = seat && i.bits & bit.fire ? 1 : 0
      const sent = this.pred.push(i)
      this.w.send({ type: 'move', key: pack(sent.seq, i) })
      const a = this.body!
      if (a.shots !== shots) this.fire(a)
      if (charging && !a.recharge && !seat && !a.holstered)
        this.w.sfx('relay', undefined, { gain: 0.32, rate: 1.3 })
      if (!charging && a.recharge && !seat) this.w.sfx('reload', undefined, { gain: 0.6 })
      const pull = !!(i.bits & bit.fire) && !a.lock && !a.holstered && !a.busy
      if (pull && !this.pulled && dry(a)) {
        this.w.sfx('empty', undefined, { gain: 1.3 })
        this.kick = Math.max(this.kick, 0.12)
      }
      this.pulled = pull
      if (!ground && a.ground && fall < -5) {
        this.w.sfx('land', undefined, { gain: 0.6 })
        this.kick = Math.max(this.kick, 0.4)
        this.bob = -0.1
      }
      if (ground && !a.ground && a.vy > 3)
        this.w.sfx('jump', undefined, { gain: 0.35, rate: a.hero === 'rocky' ? 1.4 : 1 })
      if (!ground && a.vy > fall + 4) {
        this.w.sfx('steam', undefined, { gain: 0.9 })
        this.jets(a, 12)
      }
      if (a.hero === 'quill' && !a.ground && a.jump && a.boost < 0.56 && a.boost > 0 && a.vy > fall)
        this.jets(a, 2)
      // Footsteps.
      if (a.ground && !a.lock) {
        this.stepAt += (Math.hypot(a.vx, a.vz) / 60) * (a.crouch ? 0.7 : 1)
        if (this.stepAt > (a.hero === 'rocky' ? 1.3 : 2.1)) {
          this.stepAt = 0
          this.w.sfx(
            this.aboard(a) || isInside(a.x) || v.at === 'halo' ? 'stepMetal' : 'stepGrass',
            undefined,
            {
              gain: a.crouch ? 0.12 : a.run ? 0.5 : 0.3,
              rate: a.hero === 'daxer' ? 0.75 : a.hero === 'rocky' ? 1.5 : 1,
            },
          )
        }
      }
    }
  }
  private jets(b: V, n: number) {
    this.w.fx.burst('fire', b.x, this.feet(b) + 0.05, b.z, { n, size: 0.3, dir: [0, -1, 0], speed: 4 })
  }
  private feet = (b: V) => b.y + (this.aboard(b) ? this.shipY : this.worldY)
  // Instant feedback for my own weapon. Hits arrive with the next snapshot.
  private fire(b: Body) {
    const w = weapons[b.weapon]
    this.kick = 1
    if (w.melee) return this.w.sfx('swipe', undefined, { gain: 0.8, rate: 1.1 })
    const [name, gain, rate] = shotSound(b.weapon)
    this.w.sfx(name, undefined, { gain, rate: rate * (0.96 + Math.random() * 0.08) })
    this.pitch = clampTo(this.pitch + recoil(b.weapon) * (b.aim ? 0.6 : 1), -1.45, 1.45)
    this.yaw += (Math.random() - 0.5) * recoil(b.weapon) * 0.6
  }

  // ---- Ship and world placement ----
  private place(dt: number, t: number, v: View, b?: Body) {
    const s = (this.line.at() ?? v.ship) as unknown as Ship,
      root = this.stars.root
    let h = 0,
      show = v.phase === 'ground' || v.phase === 'launch'
    let dive = 0
    if (v.phase === 'landing') {
      const u = 1 - v.left / rules.landing
      dive = smooth(0, 0.42, u)
      show = u > 0.42
      h = show ? (1 - smooth(0.42, 1, u)) ** 2 * 230 : 0
      this.white = Math.max(this.white, smooth(0.28, 0.42, u) * (1 - smooth(0.42, 0.62, u)))
      this.w.shake(dt * (1.2 + 2.2 * smooth(0.2, 0.5, u) * (1 - u)))
    }
    if (v.phase === 'launch') {
      const u = 1 - v.left / rules.launch
      h = smooth(0.62, 1.25, u) ** 2 * 420
      this.w.shake(dt * (0.8 + u * 2))
      if (u > 0.86) this.white = Math.max(this.white, (u - 0.86) * 6)
    }
    const mine = !b || this.aboard(b) || b.lock === Lock.dead || v.phase === 'landing'
    this.worldY = mine ? -h : 0
    this.shipY = mine ? 0 : h
    this.ship.root.position.y = this.shipY
    if (this.out) {
      this.out.root.position.y = this.worldY
      this.out.root.visible = show
    }
    // Turn the star system around the ship.
    const q = new T.Quaternion().setFromEuler(new T.Euler(s.pitch, s.yaw, s.roll, 'YXZ')).invert()
    const starry = !show || v.at === 'halo' || v.at === 'quarry'
    root.visible = !show
    if (show) q.identity()
    root.quaternion.copy(q)
    const at = new T.Vector3(s.x, s.y, s.z)
    if (dive) {
      const p = place(v.at)
      if (p) at.lerp(tmp.set(...p.at), dive * (1 - (p.size * 1.05) / Math.max(p.size * 1.06, gapTo(s, p))))
    }
    root.position.copy(at.negate().applyQuaternion(q))
    this.stars.sky.quaternion.copy(q)
    this.stars.sky.visible = starry
    this.w.skybox.mesh.visible = !starry
    sunWorld.copy(sunDir).applyQuaternion(q)
    this.stars.update(dt, t, v.pods)
    // Close to a world the hull starts to shudder, then the ship goes in by itself.
    let pull = 0
    if (v.phase === 'space')
      for (const id of this.stars.worlds.keys()) {
        const p = place(id)!
        if (entry(p)) pull = Math.max(pull, 1 - smooth(entry(p), entry(p) + 110, gapTo(s, p)))
      }
    this.pull += (pull - this.pull) * Math.min(1, dt * 3)
    if (this.pull > 0.05) this.w.shake(dt * this.pull * 1.5)
    // Streaks.
    const speed = show ? 0 : s.speed,
      P = this.streaks.geometry.getAttribute('position') as T.BufferAttribute
    this.streaks.visible = !show && Math.abs(speed) > 4
    if (this.streaks.visible) {
      const fx = -Math.sin(s.yaw) * Math.cos(s.pitch),
        fy = Math.sin(s.pitch),
        fz = -Math.cos(s.yaw) * Math.cos(s.pitch),
        long = 0.03 + (s.boost ? 0.1 : 0)
      for (let i = 0; i < this.specks.length; i += 3) {
        const wrap = (a: number, c: number) => ((((a - c + 120) % 240) + 240) % 240) - 120
        tmp
          .set(wrap(this.specks[i], s.x), wrap(this.specks[i + 1], s.y), wrap(this.specks[i + 2], s.z))
          .applyQuaternion(q)
        P.setXYZ((i / 3) * 2, tmp.x, tmp.y, tmp.z)
        const d = new T.Vector3(fx, fy, fz).applyQuaternion(q).multiplyScalar(speed * long)
        P.setXYZ((i / 3) * 2 + 1, tmp.x + d.x, tmp.y + d.y, tmp.z + d.z)
      }
      P.needsUpdate = true
      ;(this.streaks.material as T.LineBasicMaterial).opacity = clampTo(speed / 160, 0.1, 0.7)
    }
    this.ship.seats.forEach((g, i) => {
      const on = v.crew.some((c) => c.lock === Lock.seat && c.post === i + 1)
      g.rotation.z += ((on ? 0 : i ? 1.45 : -1.45) - g.rotation.z) * Math.min(1, dt * 7)
    })
    this.battle.root.visible = !show
    this.battle.update(
      dt,
      t,
      s,
      v.crew
        .filter((c) => c.lock === Lock.seat && c.post)
        .map((c) => (c.id === this.id ? { yaw: this.yaw, pitch: this.pitch, post: c.post } : c)),
    )
    // Moving parts of the ship.
    const k = 1 - Math.exp(-dt * 3.4),
      u = v.phase === 'launch' ? 1 - v.left / rules.launch : 0
    const down = v.rampOpen && (v.phase === 'ground' || (v.phase === 'launch' && u < 0.66))
    this.ship.ramp.rotation.x += ((down ? lowered : closed) - this.ship.ramp.rotation.x) * k
    const power =
      v.phase === 'landing'
        ? 0.9
        : v.phase === 'launch'
          ? 0.35 + u * 0.9
          : v.phase === 'ground'
            ? 0
            : 0.12 + s.throttle * 0.5 + (s.boost ? 0.6 : 0)
    const m = this.ship.flames[0].material as T.ShaderMaterial
    m.uniforms.power.value += (power - m.uniforms.power.value) * k
    m.uniforms.time.value = t
    if ((v.phase === 'launch' || v.phase === 'landing') && show && h < 26 && Math.random() < dt * 50)
      for (const x of [-7.2, 7.2])
        this.w.fx.burst('dust', x + Math.random() * 4 - 2, this.worldY + 0.3, 5 + Math.random() * 5, {
          n: 2,
          size: 1.6,
          speed: 6,
          life: 1.2,
        })
    this.ship.star.scale.setScalar(0.62)
    this.ship.star.rotation.y = t * 0.5
    const beam = v.tele
    this.ship.setTele(beam.mode ? 1 - beam.t / rules.charge : 0, 1 - beam.wait / rules.teleport, t)
    this.ship.star.position.y = deck + 1.45 + Math.sin(t * 1.4) * 0.03
    for (const r of this.ship.reels) r.rotation.x += v.music ? dt * 5 : 0
    this.ship.turret.visible = upLevel(v.up, 'turret') > 0
    this.ship.turret.rotation.y = Math.sin(t * 0.6) * 1.2 + Math.PI
    const pilot = v.crew.find((c) => c.id === v.ship.pilot)
    this.ship.stick.rotation.z +=
      ((pilot ? clampTo(pilot.yaw, -0.85, 0.85) * 0.6 : 0) - this.ship.stick.rotation.z) * k
    this.white = Math.max(0, this.white - dt * 0.9)
    if (this.veil) this.veil.style.opacity = String(clampTo(this.white, 0, 1))
  }

  // ---- Actors ----
  private lift = 0
  // What a falling body can land on and slide against.
  private terrain: Terrain = {
    floor: (x, y, z) => this.level.ground.floor(x, z, y - this.lift + 0.1, 0.04) + this.lift,
    hit: (x, y, z, r) => !!this.level.ground.hit(x, y - this.lift - r * 0.6, z, r, r * 1.2),
  }
  // Somebody who goes down falls with the blow. They stay limp until they crawl or get revived.
  private limp(m: Mate, limp: boolean, p: V & { yaw: number; vx: number; vz: number }, dt: number, v: View) {
    if (!limp) {
      m.doll?.stop()
      m.doll = undefined
      m.fell = 0
      m.crawls = false
      m.push = undefined
      return false
    }
    m.fell += dt
    const held = v.crew.some((q) => q.dragging === m.last.id),
      y = this.feet(p)
    if (!m.doll) {
      if (m.crawls && !held && m.last.lock !== Lock.dead) return false
      m.crawls = false
      m.doll = new Ragdoll(m.rig, { x: p.x, y, z: p.z, yaw: p.yaw }, m.push ?? { x: p.vx, y: 0, z: p.vz })
    } else if (m.push) m.doll.nudge(m.push.x, m.push.y, m.push.z)
    m.push = undefined
    const at = m.rig.root.position,
      off = Math.hypot(at.x - p.x, at.z - p.z)
    if (off > 4 || Math.abs(at.y - y) > 4) m.doll.shift(p.x - at.x, y - at.y, p.z - at.z)
    if (held) m.doll.drag(p.x, y + 0.85, p.z)
    this.lift = y - p.y
    m.doll.update(dt, this.terrain)
    if (!held && m.last.lock === Lock.down && m.fell > 1.1 && Math.hypot(p.vx, p.vz) > 0.25) {
      m.doll.stop()
      m.doll = undefined
      m.crawls = true
      return false
    }
    return true
  }
  private draw(dt: number, t: number, v: View, b?: Body) {
    const choosing = v.phase === 'choose',
      tier = this.w.pipe.tier
    const detail = tier === 'low' ? 3.5 : tier === 'medium' ? 5 : tier === 'high' ? 7 : 10
    const group = choosing ? heroIds.filter((h) => isLab(h) === isLab(this.ui.pick)) : []
    heroIds.forEach((h) => {
      const i = group.indexOf(h),
        mid = (group.length - 1) / 2
      // The optional roster is built only when opened.
      let r = this.lineup.get(h)
      if (!r) {
        if (i < 0) return
        r = hero(h)
        this.actors.add(r.root)
        this.lineup.set(h, r)
      }
      const on = this.ui.pick === h
      r.root.visible = choosing && i >= 0 && (!this.fitting || on)
      if (!r.root.visible) return
      actorDetail(r.root, on ? 0 : 4.9, detail)
      outfitHero(r, h, on ? (this.me?.outfit ?? 0) : 0)
      const z = r.root.position.z || 2.3
      if (this.fitting) {
        r.root.position.set(0, deck, 1.35)
        r.root.rotation.y +=
          (this.turntable - r.root.rotation.y) * (this.w.props.reducedMotion ? 1 : 1 - Math.exp(-dt * 9))
      } else {
        r.root.position.set((mid - i) * 1.02, deck, z + ((on ? 1.35 : 2.3) - z) * Math.min(1, dt * 7))
        r.root.rotation.y = (i - mid) * -0.13
      }
      animate(
        r,
        {
          vx: 0,
          vz: 0,
          yaw: 0,
          pitch: 0,
          ground: true,
          crouch: false,
          lock: 0,
          shots: 0,
          weapon: 'none',
          level: 2,
          busy: false,
          helping: false,
          hero: h,
          gaze: on ? { yaw: 0, pitch: 0 } : undefined,
        },
        dt,
        t + i,
      )
    })
    const inHere = this.ui.zone === 'inside'
    for (const [id, m] of this.crew) {
      const c = m.last,
        mine = id === this.id
      const p =
        mine && b
          ? { x: b.x, y: b.y, z: b.z, yaw: this.yaw, pitch: this.pitch, vx: b.vx, vz: b.vz }
          : (m.line.at() as {
              x: number
              y: number
              z: number
              yaw: number
              pitch: number
              vx: number
              vz: number
            })
      if (!p) continue
      const first =
        mine &&
        !c.gesture &&
        this.ui.panel !== 'wardrobe' &&
        !this.ui.third &&
        c.lock !== Lock.dead &&
        c.lock !== Lock.down &&
        c.lock !== Lock.seat
      const r = m.rig.root
      const corpse = c.lock === Lock.dead && (c.recovery === 'field' || c.recovery === 'aboard')
      r.visible = !choosing && (c.lock !== Lock.dead || corpse) && !first && isInside(p.x) === inHere
      if (mine && b && c.lock === Lock.seat && !this.ui.third) r.visible = false
      if (!mine && Math.hypot(p.x - this.w.camera.position.x, p.z - this.w.camera.position.z) < 0.5)
        r.visible = false
      if (!r.visible) continue
      const seat = c.lock === Lock.seat
      if (this.limp(m, corpse || c.lock === Lock.down, p, dt, v)) {
        const far = r.position.distanceTo(this.w.camera.position)
        actorDetail(r, far, detail)
        m.rig.face.root.visible = far < detail * 1.65
        m.hp = c.hp
        m.rig.material.userData.flash.value = Math.max(0, m.rig.material.userData.flash.value - dt * 4)
        continue
      }
      r.position.set(p.x, this.feet(p) + (seat ? -0.02 : 0), seat && !c.post ? -6.72 : p.z)
      r.rotation.y = seat ? [0, Math.PI / 2, -Math.PI / 2][c.post] : p.yaw
      const far = r.position.distanceTo(this.w.camera.position)
      actorDetail(r, far, detail)
      m.rig.face.root.visible = far < detail * 1.65
      if (!mine && c.ground && !c.lock && far < 30) {
        m.step += Math.hypot(p.vx, p.vz) * dt * (c.crouch ? 0.6 : 1)
        if (m.step > 2.1) {
          m.step = 0
          this.w.sfx(
            this.aboard(p) || isInside(p.x) || v.at === 'halo' ? 'stepMetal' : 'stepGrass',
            r.position,
            {
              ...gaits.crew,
              gain: c.crouch ? 0.15 : 0.5,
            },
          )
        }
      }
      const lock = corpse ? Lock.down : c.lock
      animate(
        m.rig,
        {
          vx: p.vx,
          vz: p.vz,
          yaw: p.yaw,
          pitch: seat ? 0 : p.pitch,
          ground: mine && b ? b.ground : c.ground,
          crouch: mine && b ? b.crouch : c.crouch,
          lock,
          shots: mine && b ? b.shots : c.shots,
          weapon:
            corpse || c.dragging || c.holstered || c.gesture || (c.bot && v.phase === 'space')
              ? 'none'
              : c.weapon,
          gesture: c.gesture,
          level: c.level,
          busy: !!c.dragging || c.bag.some((q) => itemKinds[q.kind]?.big),
          helping: 'helps' in c || 'digs' in c,
          hero: c.hero,
          fear: c.fear,
          hurt: c.hp < m.hp,
          aim: mine && b ? b.aim : c.aim,
          gaze:
            c.gesture === 'talk' || c.gesture === 'listen'
              ? { yaw: 0, pitch: p.pitch * 0.5 }
              : far < 14 && !c.bot
                ? this.gazeOf(id, p)
                : undefined,
        },
        dt,
        t,
      )
      m.hp = c.hp
      if (seat) m.rig.hips.position.y = m.rig.tall * 0.62 + 0.2
      m.rig.material.userData.flash.value = Math.max(0, m.rig.material.userData.flash.value - dt * 4)
      this.carry(m, c)
    }
    // Creatures.
    const sensing = v.reveal > 0 || this.me?.hero === 'root'
    for (const q of this.mobs.values()) {
      const p = q.line.at() as { x: number; y: number; z: number; yaw: number } | undefined
      if (!p) continue
      const r = q.m.root,
        d = b ? Math.hypot(p.x - b.x, p.z - b.z) : 99
      r.visible = isInside(p.x) === inHere && d < 90
      if (r.visible) this.tread(q, p, d)
      const state = q.row[7] as number
      if (q.mask) {
        const k = q.mask,
          copy = v.crew[q.row[11]]
        k.root.visible = r.visible
        r.visible = false
        k.root.position.set(p.x, p.y + this.worldY, p.z)
        k.root.rotation.y = p.yaw
        if (!k.root.visible) continue
        actorDetail(k.root, d, detail)
        k.face.root.visible = d < detail * 1.65
        const old = k.root.userData as { x?: number; z?: number }
        const vx = (p.x - (old.x ?? p.x)) / Math.max(dt, 0.004),
          vz = (p.z - (old.z ?? p.z)) / Math.max(dt, 0.004)
        Object.assign(old, { x: p.x, z: p.z })
        animate(
          k,
          {
            vx,
            vz,
            yaw: p.yaw,
            pitch: 0,
            ground: true,
            crouch: false,
            lock: 0,
            shots: 0,
            weapon: !copy || copy.holstered ? 'none' : copy.weapon,
            level: copy?.level ?? 1,
            busy: false,
            helping: false,
            hero: heroIds[(q.row[10] as number) - 1],
          },
          dt,
          t,
        )
        continue
      }
      if (!r.visible) continue
      r.position.set(p.x, p.y + this.worldY, p.z)
      actorDetail(r, d, detail * 1.35)
      r.rotation.y = p.yaw
      q.high =
        q.m.kind === 'skinner' &&
        state !== roar &&
        p.y >
          this.level.ground.floor(p.x, p.z, this.level.ground.elevation(p.x, p.z) + 0.6, 0.3) +
            (q.high ? 1 : 1.7)
      if (q.row[10] === 1 && q.m.kind === 'brute' && Math.random() < dt * 20)
        this.w.fx.emit(p.x, p.y + 2.2 + this.worldY, p.z, {
          sprite: 'smoke',
          n: 1,
          color: 0xc9b8b0,
          size: 0.4,
          grow: 2,
          life: 0.8,
          speed: 1.6,
          dir: [0, 1, 0],
          spread: 0.5,
          alpha: 0.35,
        })
      const victim = q.m.kind === 'lurker' && state === 7 ? 1.7 : 1
      crawl(
        q.m,
        {
          state,
          st: q.row[8] as number,
          hp: q.row[6] as number,
          rope: victim,
          extra: q.row[10] as number,
          high: q.high,
        },
        dt,
        t,
      )
      const seen = sensing && d < (this.me?.hero === 'root' ? 60 : 45)
      // The glow is only for creatures behind something, otherwise it would tint what is in plain view.
      if (seen && Math.floor(t * 8 + (q.row[0] as number)) !== q.dead) {
        q.dead = Math.floor(t * 8 + (q.row[0] as number))
        const c = this.w.camera.position
        q.clear = this.level.ground.sees(
          { x: c.x, y: c.y - this.worldY, z: c.z },
          { x: p.x, y: p.y + mobKinds[q.m.kind].height * 0.6, z: p.z },
        )
      }
      for (const g of q.m.ghost) g.visible = seen && !q.clear
      if (state === 9 && Math.random() < 0.4)
        this.w.fx.burst(
          'dust',
          p.x + Math.random() * 2 - 1,
          p.y + 0.1 + this.worldY,
          p.z + Math.random() * 2 - 1,
          { n: 2 },
        )
    }
    for (const q of this.loot.values()) {
      const m = q.mesh
      m.visible =
        isInside(q.x) === inHere && !choosing && (!b || Math.hypot(q.x - b.x, q.z - b.z) < (inHere ? 40 : 70))
      if (!m.visible) continue
      m.position.lerp(
        tmp.set(
          q.x,
          q.y + (improvised(q.kind) ? 0.045 : 0) + (this.aboard(q) ? this.shipY : this.worldY),
          q.z,
        ),
        1 - Math.exp(-dt * 20),
      )
      // Catch the eye when loot is close.
      if (b && !this.aboard(q) && Math.random() < dt * 0.9 && Math.hypot(q.x - b.x, q.z - b.z) < 7)
        this.w.fx.emit(m.position.x, m.position.y + 0.35, m.position.z, {
          sprite: 'star',
          n: 1,
          color: itemKinds[q.kind].tint,
          size: 0.16,
          grow: 0.1,
          life: 0.8,
          speed: 0.4,
          area: 0.25,
          gravity: -0.4,
          add: 1,
          spin: 3,
          hdr: 2.4,
        })
    }
    for (const q of this.bolts.values()) {
      q.mesh.position.lerp(q.to, 1 - Math.exp(-dt * 22))
      if (Math.random() < 0.8)
        this.w.fx.emit(q.mesh.position.x, q.mesh.position.y, q.mesh.position.z, {
          sprite: 'glow',
          n: 1,
          color: (q.mesh.material as T.MeshBasicMaterial).color.getHex(),
          size: 0.22,
          grow: 0.2,
          life: 0.35,
          speed: 0.4,
          add: 1,
          hdr: 1.4,
        })
    }
    for (const q of this.zones.values()) {
      const m = q.mesh.children[0] as T.Mesh,
        u = (m.material as T.ShaderMaterial).uniforms
      if (u?.time) u.time.value = t
    }
    this.out?.aliens.forEach((a, i) => {
      a.root.position.y = (a.root.scale.x > 1.24 ? 0.3 : 0) + Math.abs(Math.sin(t * 1.7 + i)) * 0.03
      const close = b && Math.hypot(a.root.position.x - b.x, a.root.position.z - b.z) < 7
      const to = close
        ? gap(Math.atan2(-(b!.x - a.root.position.x), -(b!.z - a.root.position.z)), a.root.rotation.y)
        : Math.sin(t * 0.5 + i * 2) * 0.5
      a.head.rotation.y += (clampTo(to, -1.1, 1.1) - a.head.rotation.y) * Math.min(1, dt * 4)
      a.head.rotation.z = Math.sin(t * 1.3 + i) * 0.06
    })
    this.rooms?.spin.forEach((o) => v.power && (o.rotation.y = t * 1.4))
    this.rooms?.beacons.forEach((o) => (o.g.rotation.y = t * 2.6 + o.room))
    this.stash?.update(dt, t, v.searched, !!v.power, this.w.camera.position, inHere)
    const show = !!this.out && v.phase !== 'landing' && this.ui.zone === 'ground'
    this.giants.update(
      dt,
      t,
      show,
      (x, z) => this.level.ground.height(x, z),
      smooth(rules.dusk, rules.night, v.day),
      this.worldY,
      this.ui.third ? undefined : v.me?.gripper,
    )
    this.rooms?.doors.forEach(
      (d, i) =>
        (d.position.y +=
          (this.wall!.doors[i].y + (v.doors[i] ? 2.72 : 0) - d.position.y) * Math.min(1, dt * 4)),
    )
    this.tracers = this.tracers.filter((q) => {
      q.t += dt
      const m = q.m.material as T.MeshBasicMaterial
      m.opacity = 1 - q.t / q.life
      if (q.t < q.life) return true
      free(q.m)
      return false
    })
    this.rings = this.rings.filter((q) => {
      q.t += dt
      q.m.scale.setScalar(1 + q.t * 3)
      ;(q.m.material as T.MeshBasicMaterial).opacity = 1 - q.t / 2
      if (q.t < 2) return true
      free(q.m)
      return false
    })
  }
  // Something walks in there. You usually hear it before you see it.
  private tread(q: Mob, p: V, d: number) {
    const gone = Math.hypot(p.x - (q.x ?? p.x), p.z - (q.z ?? p.z)),
      gait = q.mask ? gaits.crew : gaits[q.m.kind]
    q.x = p.x
    q.z = p.z
    if (!gait || gone > 2 || d > gait.range) return
    if ((q.gone += gone) < gait.stride) return
    q.gone = 0
    this.w.sfx(gait.sound, { x: p.x, y: p.y + this.worldY, z: p.z }, gait)
  }
  // Eyes go to whatever is close: a creature first, then a crewmate.
  private gazeOf(id: string, p: V & { yaw: number }) {
    let best: V | undefined,
      d = 9
    const see = (q: V, bonus = 0) => {
      const l = Math.hypot(q.x - p.x, q.z - p.z) - bonus
      if (l < d) ((d = l), (best = q))
    }
    for (const m of this.mobs.values())
      if (!m.mask && (m.row[7] as number) !== 8)
        see({ x: m.row[2] as number, y: (m.row[3] as number) + 1, z: m.row[4] as number }, 5)
    if (!best)
      for (const [k, m] of this.crew)
        if (k !== id && m.last.lock !== Lock.dead)
          see({ x: m.last.x, y: m.last.y + heroes[m.last.hero].height * 0.85, z: m.last.z }, 3)
    if (!best) return
    const yaw = gap(Math.atan2(-(best.x - p.x), -(best.z - p.z)), p.yaw)
    if (Math.abs(yaw) > 1.7) return
    return {
      yaw,
      pitch: Math.atan2(best.y - p.y - heroes[this.crew.get(id)!.last.hero].height * 0.9, Math.max(0.6, d)),
    }
  }
  // Big loot is visible in the carrier's arms.
  private carry(m: Mate, c: MateView) {
    const big = c.bag.find((q) => itemKinds[q.kind]?.big),
      have = m.rig.root.userData.big as T.Mesh | undefined
    if (have && have.userData.id !== big?.id) {
      have.removeFromParent()
      m.rig.root.userData.big = undefined
    }
    if (big && !m.rig.root.userData.big) {
      const o = item(big.kind, this.lootMat)
      o.userData.id = big.id
      o.position.set(0, m.rig.tall * 0.35, -0.42 * Math.min(1.1, m.rig.tall / 0.84) - 0.12)
      m.rig.chest.add(o)
      m.rig.root.userData.big = o
    }
  }

  // ---- Camera ----
  private view(dt: number, t: number, v: View, b?: Body) {
    const { camera } = this.w
    const zone =
      v.phase !== 'ground' && v.phase !== 'launch' ? 'space' : b && isInside(b.x) ? 'inside' : 'ground'
    let fov = 74 + (fovChoice() - 74)
    this.hand.visible = false
    camera.up.set(0, 1, 0)
    if (this.ui.panel !== 'ship' && camera.view?.enabled) camera.clearViewOffset()
    if (this.ui.panel === 'ship') {
      // Frame the fitted hull in the portion of the canvas left clear by the controls.
      const { clientWidth: width, clientHeight: height } = this.w.canvas,
        portrait = width < 720,
        side = portrait ? 0 : Math.min(400, width * 0.48),
        bottom = portrait ? height * 0.56 : 0,
        d = 39 / Math.min(1 - bottom / height, (width - side) / height)
      this.orbit +=
        (this.previewAngle - this.orbit) * (this.w.props.reducedMotion ? 1 : 1 - Math.exp(-dt * 6))
      const a = 2.42 + this.orbit
      camera.position.set(Math.sin(a) * d * 0.83, 2.5 + d * 0.55, Math.cos(a) * d * 0.83)
      camera.lookAt(0, 2.5, -1)
      camera.setViewOffset(width, height, side / 2, bottom / 2, width, height)
      fov = 46
    } else if (v.phase === 'choose' && this.fitting) {
      const { clientWidth: width, clientHeight: height } = this.w.canvas,
        side = Math.min(width * 0.44, 332),
        size = heroes[this.ui.pick].height
      camera.position.set(0, deck + size * 0.62, 1.35 - size * 1.87)
      camera.lookAt(0, deck + size * 0.5, 1.35)
      camera.setViewOffset(width, height, side / 2, Math.min(75, height * 0.135), width, height)
      fov = 45
      this.set({ zone: 'space' })
    } else if (v.phase === 'choose') {
      camera.position.set(Math.sin(t * 0.25) * 0.25, deck + 1.55, -2.35 + Math.sin(t * 0.2) * 0.08)
      camera.lookAt(-0.72, deck + 0.78, 2.4)
      fov = 60
      this.set({ zone: 'space' })
    } else if (v.over || !b) {
      const a = t * 0.12
      camera.position.set(Math.sin(a) * 30, 12 + Math.sin(t * 0.2) * 3, Math.cos(a) * 30)
      camera.lookAt(0, 3, 0)
    } else if (b.lock === Lock.dead) {
      const humans = v.crew.filter((c) => !c.bot && c.lock !== Lock.dead)
      const list = humans.length ? humans : v.crew.filter((c) => c.lock !== Lock.dead),
        c = list[this.spectate % Math.max(1, list.length)],
        m = c && this.crew.get(c.id),
        p = m?.line.at() as V | undefined
      this.set({
        watch: c?.name ?? '',
        zone: p && isInside(p.x) ? 'inside' : zone === 'inside' ? 'ground' : zone,
      })
      const o = p ?? { x: 0, y: deck, z: 0 }
      this.behind(new T.Vector3(o.x, this.feet(o) + 1.6, o.z), this.yaw, this.pitch, 3.4, 0, dt)
    } else {
      this.set({ zone, watch: '' })
      const seat = b.lock === Lock.seat
      if (seat && b.post) {
        // Just above the breeches, looking down the barrels.
        const m = this.plan.mounts[b.post]
        camera.rotation.set(this.pitch, this.yaw, 0, 'YXZ')
        camera.position
          .set(0, b.post === 1 ? 0.92 : 0.66, 0.25 + this.battle.guns[b.post - 1].kick * 0.03)
          .applyQuaternion(camera.quaternion)
          .add(tmp.set(m.x, m.y + this.shipY, m.z))
        fov -= this.trigger * 2
      } else if (seat && v.phase === 'space') {
        // The mouse aims; the ship follows. Chase view keeps the horizon calmer than the ship.
        const s = (this.line.at() ?? v.ship) as unknown as Ship
        this.roll += (s.roll - this.roll) * Math.min(1, dt * 6)
        const e = new T.Euler(this.pitch, this.yaw, -this.roll * 0.55, 'YXZ')
        if (this.ui.third) camera.position.copy(this.plan.eye)
        else {
          const d = new T.Vector3(0, 0, 1).applyEuler(new T.Euler(this.pitch * 0.9, this.yaw * 0.9, 0, 'YXZ'))
          camera.position
            .set(0, deck + 2, 0)
            .addScaledVector(d, 27 + v.ship.speed * 0.03)
            .add(tmp.set(0, 6.5, 0))
        }
        camera.quaternion.setFromEuler(e)
        fov += (v.ship.boost ? 14 : 0) + v.ship.throttle * 4
      } else {
        const y = this.feet(b)
        this.eyeY += (b.ground ? clampTo((y - this.eyeY) * Math.min(1, dt * 16), -1, 1) : y - this.eyeY) || 0
        if (Math.abs(this.eyeY - y) > 0.7) this.eyeY = y
        const run = Math.hypot(b.vx, b.vz)
        this.air += ((b.ground ? run : 0) - this.air) * Math.min(1, dt * 8)
        this.bob += (0 - this.bob) * Math.min(1, dt * 9)
        const calm = this.w.props.reducedMotion ? 0 : 1,
          ph = this.walked(dt),
          eye =
            this.eyeY + eyeOf(b) + this.bob + Math.sin(ph * 2) * 0.012 * Math.min(5, this.air) * 0.5 * calm
        if (v.me?.gripper && !this.w.props.reducedMotion) {
          const face = this.giants.eyeOf(v.me.gripper)
          if (face) {
            const d = face.sub(new T.Vector3(b.x, eye, b.z))
            const k = 1 - Math.exp(-dt * 4.2)
            this.yaw += gap(Math.atan2(-d.x, -d.z), this.yaw) * k
            this.pitch += (Math.atan2(d.y, Math.hypot(d.x, d.z)) - this.pitch) * k
          }
        }
        const down = b.lock === Lock.down
        this.crewOffset += ((down ? 1 : 0) - this.crewOffset) * Math.min(1, dt * 5)
        const doll = this.crew.get(this.id)
        if (doll?.doll) this.lying.lerp(doll.rig.root.position, 1 - Math.exp(-dt * 7))
        else this.lying.set(b.x, this.eyeY, b.z)
        if (this.ui.third || down || this.me?.gesture || this.ui.panel === 'wardrobe')
          this.behind(
            new T.Vector3(this.lying.x, this.lying.y + eye - this.eyeY + 0.12, this.lying.z),
            this.yaw,
            down ? Math.min(this.pitch, 0.1) - 0.38 : this.pitch,
            down ? 2.4 : b.hero === 'rocky' ? 2.2 : 3.1,
            b.hero === 'rocky' ? 0.3 : 0.5,
            dt,
          )
        else {
          camera.position.set(b.x + Math.cos(ph) * 0.006 * this.air * calm, eye, b.z)
          camera.rotation.set(
            this.pitch + this.kick * 0.012,
            this.yaw,
            clampTo((b.vx * Math.cos(b.yaw) - b.vz * Math.sin(b.yaw)) * -0.0022, -0.03, 0.03) * calm,
            'YXZ',
          )
          if (!v.me?.giantGrab && !this.ui.scope) this.weaponView(dt, t, v, b)
        }
        fov += b.run ? 5 : 0
        if (b.aim)
          fov = (Math.atan(Math.tan((fov * Math.PI) / 360) / weapons[b.weapon].zoom!) * 360) / Math.PI
        if (calm) fov -= this.dread.jolt ** 2 * 16
      }
    }
    this.set({ scope: !!b?.aim && b.weapon === 'rifle' && !this.ui.third && !b.lock })
    this.fov += (fov - this.fov) * Math.min(1, dt * (b?.aim ? 16 : 10))
    if (Math.abs(camera.fov - this.fov) > 0.05) {
      camera.fov = this.fov
      camera.updateProjectionMatrix()
    }
    this.stars.sky.position.copy(camera.position)
    this.w.focus = new T.Vector3(camera.position.x, 0, camera.position.z).addScaledVector(
      camera.getWorldDirection(tmp).setY(0).normalize(),
      v.phase === 'ground' ? 14 : 0,
    )
    this.kick = Math.max(0, this.kick - dt * 6)
  }
  private phase = 0
  private walked(dt: number) {
    return (this.phase += dt * (this.air * 1.3 + 0.2))
  }
  private behind(at: T.Vector3, yaw: number, pitch: number, far: number, side: number, dt: number) {
    const { camera } = this.w,
      d = gaze(yaw, pitch),
      g = this.level.ground,
      sx = Math.cos(yaw) * side,
      sz = -Math.sin(yaw) * side
    const base = { x: at.x, y: at.y - this.worldY, z: at.z }
    const s = Math.hypot(sx, sz),
      room = s
        ? Math.max(0, Math.min(s, g.cast(base, { x: sx / s, y: 0, z: sz / s }, s + 0.25) - 0.25)) / s
        : 0
    at.x += sx * room
    at.z += sz * room
    const back = g.cast({ x: at.x, y: base.y, z: at.z }, { x: -d.x, y: -d.y, z: -d.z }, far + 0.3) - 0.3
    const l = clampTo(Math.min(far, back), 0.25, far)
    this.zoom += (l - this.zoom) * (l < this.zoom ? 1 : Math.min(1, dt * 5))
    camera.position.set(at.x - d.x * this.zoom, at.y - d.y * this.zoom, at.z - d.z * this.zoom)
    camera.rotation.set(pitch, yaw, 0, 'YXZ')
  }
  private zoom = 3
  private lying = new T.Vector3()
  // First-person hands. Drawn small and near the lens so walls never cut them.
  private weaponView(dt: number, t: number, v: View, b: Body) {
    const c = this.me
    if (!c) return
    const big = c.bag.find((q) => itemKinds[q.kind]?.big),
      busy = v.me?.hold ? 'work' : ''
    if ((b.holstered || b.weapon === 'none') && !big && !busy && b.lock !== Lock.held) return
    uniformColour(this.handMat, c.hero, c.outfit)
    this.handMat.userData.torn.value = c.torn
    const costume = isLab(c.hero) ? costumeOf(c.outfit) : 0
    const key = `${c.hero}${costume}/${b.holstered ? 'none' : b.weapon}/${c.level}/${big?.id ?? ''}`
    if (key !== this.handKey) {
      this.handKey = key
      for (const g of this.grips) free(g)
      this.grips = []
      for (const s of [-1, 1]) {
        const g = new T.Group()
        g.add(forearm(c.hero, s, this.handMat, costume))
        const armed =
          !b.holstered &&
          b.weapon !== 'none' &&
          !big &&
          (s > 0 || b.weapon === 'blasters' || b.weapon === 'knife')
        if (armed) {
          const o = weapon(b.weapon, c.level, this.handMat)
          o.receiveShadow = false
          if (b.weapon === 'sword') o.rotation.set(0.85, 0.12, 0)
          if (b.weapon === 'knife') o.rotation.set(0.35, s * 0.15, 0)
          g.add(o)
        }
        g.traverse((o) => (o.castShadow = false))
        this.hand.add(g)
        this.grips.push(g)
      }
      if (big) {
        const g = new T.Group(),
          o = item(big.kind, this.handMat)
        o.position.set(0, -0.46, -0.62)
        o.scale.setScalar(0.8)
        g.add(o)
        this.hand.add(g)
        this.grips.push(g)
      }
    }
    this.hand.visible = true
    const { camera } = this.w,
      k = 0.3,
      calm = this.w.props.reducedMotion ? 0.3 : 1
    this.sway.multiplyScalar(Math.exp(-dt * 9))
    this.hand.position.copy(camera.position).addScaledVector(camera.getWorldDirection(tmp), 0.05)
    this.hand.quaternion.copy(camera.quaternion)
    this.hand.scale.setScalar(k)
    const bx = Math.cos(this.phase) * 0.006 * this.air * calm,
      by = Math.abs(Math.sin(this.phase)) * -0.008 * this.air * calm
    const [L, R] = this.grips
    const ranged = !weapons[b.weapon].melee,
      twin = b.weapon === 'blasters',
      cycle = weapons[b.weapon].pack?.seconds ?? 1,
      low = b.recharge
        ? 0.14 * calm * Math.sin((Math.PI * b.recharge) / cycle)
        : b.run && !this.kick
          ? 0.1
          : 0,
      q = this.kick
    const mine = (s: number) => (twin ? (b.shots % 2 === (s > 0 ? 1 : 0) ? q : 0) : q)
    const pose = (
      g: T.Object3D,
      s: number,
      x: number,
      y: number,
      z: number,
      rx: number,
      ry: number,
      rz: number,
    ) => {
      const e = 1 - Math.exp(-dt * 24)
      g.position.lerp(
        tmp.set(
          x + bx * s - this.sway.x * 1.6,
          y + by + this.sway.y * 1.4 + Math.sin(t * 1.6 + s) * 0.004,
          z,
        ),
        e,
      )
      g.rotation.x += (rx - g.rotation.x) * e
      g.rotation.y += (ry - g.rotation.y) * e
      g.rotation.z += (rz - g.rotation.z) * e
    }
    if (big) {
      pose(L, -1, -0.3, -0.42, -0.62, 0.3, -0.35, 0.2)
      pose(R, 1, 0.3, -0.42, -0.62, 0.3, 0.35, -0.2)
    } else if (busy) {
      const wobble = Math.sin(t * 16) * 0.05
      pose(L, -1, -0.18, -0.26 + wobble, -0.62, 0.35, -0.3, 0.2)
      pose(R, 1, 0.18, -0.26 - wobble, -0.62, 0.35, 0.3, -0.2)
    } else if (ranged) {
      // Aiming brings the gun to the middle of the screen.
      const e = b.aim ? 1 : 0,
        x = twin ? 0.27 - e * 0.1 : 0.27 - e * 0.27,
        y = (e ? (twin ? -0.22 : -(sight[b.weapon] ?? 0.165)) : -0.25) - low
      pose(R, 1, x, y, -0.56 + mine(1) * 0.12, mine(1) * 0.3 - low * 4, 0.04 - e * 0.04, 0)
      // Elbows out while aiming, so the sleeve stays clear of the sights.
      const elbow = (g: T.Object3D, to: number) =>
        (g.children[0].rotation.y += (to - g.children[0].rotation.y) * Math.min(1, dt * 14))
      elbow(R, e * 0.55)
      elbow(L, twin ? -e * 0.55 : 0)
      if (twin) pose(L, -1, -x, y, -0.56 + mine(-1) * 0.12, mine(-1) * 0.3 - low * 4, -0.04, 0)
      else if (b.weapon === 'pistol') pose(L, -1, x - 0.1, y - 0.07, -0.5, 0.35, -0.5, 0.3)
      else {
        // The free hand holds the fore-end.
        const reach = b.weapon === 'scatter' ? 0.42 : b.weapon === 'rifle' ? 0.36 : 0.27
        pose(L, -1, x - 0.02, y - 0.035, -0.56 - reach + q * 0.12, 0.35 + q * 0.2 - low * 4, -0.5, 0.3)
      }
    } else {
      // Swing: the blade crosses the screen, alternating direction.
      const f = b.shots % 2 ? 1 : -1,
        cut = Math.sin(Math.min(1, q) * Math.PI)
      pose(
        R,
        1,
        0.33 - cut * 0.42 * (f > 0 ? 1 : 0.7),
        -0.28 + cut * 0.16 * f - low,
        -0.6 - cut * 0.16,
        0.1 - cut * 1.2,
        cut * 1.1,
        0.12 + cut * 1.2 * f,
      )
      const knives = b.weapon === 'knife'
      pose(
        L,
        -1,
        -0.33 + (knives ? cut * 0.3 * (f < 0 ? 1 : 0) : 0),
        -0.31 - low,
        -0.6,
        knives ? 0.1 - cut : 0.2,
        knives ? -cut : 0,
        knives ? -0.2 : -0.1,
      )
    }
  }

  // ---- Atmosphere ----
  private mood(dt: number, t: number, v: View, b?: Body) {
    const { w } = this,
      fog = w.scene.fog as T.Fog,
      zone = this.ui.zone,
      biome = this.wall?.biome ?? 'market',
      m = moods[biome],
      show = !!this.out?.root.visible
    if (this.out) this.out.root.visible = show && zone !== 'inside'
    if (this.out?.root.visible) visibleScenery(this.out, w.camera)
    if (this.rooms) this.rooms.root.visible = zone === 'inside'
    this.ship.root.visible = zone !== 'inside'
    const planet = show && place(v.at)?.kind === 'danger'
    const night = planet ? smooth(rules.dusk - 30, rules.night, v.day) : 0
    const weather = planet ? weatherOf(biome, v.seed) : 'clear',
      rough = weather === 'storm' ? 1.6 : 1
    const wind = w.props.reducedMotion ? 0.35 : gust(v.t) * rough
    const clouds = planet ? Math.min(1, m.clouds + 0.21) : m.clouds
    const key = show ? biome : 'space'
    if (key !== this.skyKey) {
      this.skyKey = key
      this.dusk = -1
      if (show) {
        w.sky(m.sky, m.fog[1], m.fog[0], {
          horizon: m.horizon,
          top: m.sky,
          ground: m.ground[2],
          clouds,
          stars: m.stars,
          sun: m.sun,
          glow: 0.7,
        })
        w.relight(...(m.dir as [number, number, number]))
      } else {
        w.sky(0x0a0e1c, 1e6, 1e5, { horizon: 0x141a30, ground: 0x07080f })
        w.relight(...sunWorld.toArray())
      }
    }
    // Night falls by repainting the sky only. Baking its light again would stutter.
    if (show && (Math.abs(night - this.dusk) > 0.004 || (night === 1 && this.dusk !== 1))) {
      this.dusk = night
      const c = (a: number, k: number) =>
        new T.Color(a).lerp(new T.Color(m.night).multiplyScalar(k), night).getHex()
      w.skybox.set(c(m.sky, 0.14), {
        horizon: c(m.horizon, 0.56),
        top: c(m.sky, 0.14),
        ground: c(m.ground[2], 0.07),
        clouds: clouds * (1 - night * 0.98),
        stars: m.stars * (1 - night) + night * 0.25,
        sun: new T.Color(m.sun).multiplyScalar(1 - night).getHex(),
        glow: 0.7 * (1 - night),
      })
      w.sunDir!.set(m.dir[0], Math.max(0.16, m.dir[1] * (1 - night * 0.6)), m.dir[2]).normalize()
      w.pipe.sun.copy(w.sunDir!)
      w.skybox.uniforms.sunDir.value.copy(w.sunDir!)
    }
    const inside = zone === 'inside',
      cabin = !!b && this.aboard(b) && !inside
    if (inside) {
      // Eyes adapt slowly, so stepping into a black room really is black for a moment.
      const here = this.wall ? roomAt(this.wall, w.camera.position.x, w.camera.position.z) : 0,
        want = this.shine(here, t, v, false)
      this.bright += (want - this.bright) * (1 - Math.exp(-dt * (want < this.bright ? 5 : 2)))
      const hall = this.wall?.rooms[here]?.type === 'hall'
      const c = new T.Color(m.dark)
      const sharp = this.me ? heroes[this.me.hero].sight : 1
      fog.color.copy(c).multiplyScalar((0.014 + this.bright * 0.026) * sharp)
      fog.near = 3
      fog.far = Math.max(20, 35 - 3.4 * ((this.wall?.rooms[here]?.level ?? 1) - 1)) * (1 + (sharp - 1) * 0.5)
      mist.value.z = 0
      // Keep a full cell of margin for walls shared with the next room.
      const reach = (fog.far + cell) ** 2
      this.rooms?.clusters.forEach((cluster, i) => {
        const room = this.wall!.rooms[i]
        cluster.visible = (room.x - w.camera.position.x) ** 2 + (room.z - w.camera.position.z) ** 2 < reach
      })
      const fill = this.bright * (hall ? 0.55 : 1)
      w.scene.environmentIntensity = 0.004 + fill * 0.022
      w.light.intensity = 0
      w.hemi.color.copy(c)
      w.hemi.groundColor.copy(c).multiplyScalar(0.46)
      w.hemi.intensity = 0.066 * sharp ** 1.6 + fill * 0.25
    } else if (show) {
      const f = w.skybox.uniforms.horizon.value as T.Color
      fog.color.copy(f)
      fog.near = m.fog[0] * (1 - night * 0.6)
      fog.far = m.fog[1] * (1 - night * 0.42)
      if (planet && !cabin) {
        fog.near *= 0.7
        fog.far = Math.max(27, fog.far * (0.84 - 0.12 * wind))
        fog.color.multiplyScalar(0.8)
        const sharp = this.me ? 1 + (heroes[this.me.hero].sight - 1) * 0.5 : 1
        fog.far *= (weather === 'fog' ? 0.62 : weather === 'storm' ? 0.82 : 1) * sharp
        // Fog pools in the hollows and breathes with the wind.
        mist.value.set(
          this.worldY - 0.6,
          0.24,
          (weather === 'fog' ? 0.95 : biome === 'pines' ? 0.9 : 0.72) * (0.86 + 0.14 * Math.sin(v.t * 0.11)),
        )
      } else mist.value.z = 0
      // Lightning whitens the fog itself.
      const bolt =
        planet && !w.props.reducedMotion && (weather === 'storm' || biome === 'storm')
          ? lightning(v.t, v.seed)
          : 0
      if (bolt > 0 && !this.bolt) {
        const far = 0.7 + Math.random() * 1.6
        window.setTimeout(
          () => w.sfx('thunder', undefined, { gain: (cabin ? 0.3 : 0.75) / far, rate: 1.05 - far * 0.2 }),
          far * 900,
        )
      }
      this.bolt = bolt
      if (bolt) fog.color.lerp(new T.Color(0x9fb2c8), bolt * 0.55)
      w.scene.environmentIntensity = (cabin ? 0.25 : planet ? 0.39 : 0.55) * (1 - night * 0.975)
      w.light.color.setHex(m.sun).lerp(new T.Color(0x7f9ad8), night)
      w.light.intensity = m.sunPower * (1 - night * 0.983)
      w.hemi.color.setHex(m.hemi[0])
      w.hemi.groundColor.setHex(m.hemi[1])
      w.hemi.intensity = m.hemi[2] * (1 - night * 0.97) * (cabin ? 0.75 : 1) + this.bolt * 1.5
    } else {
      mist.value.z = 0
      fog.near = 1e5
      fog.far = 1e6
      w.sunDir = sunWorld.clone()
      w.scene.environmentIntensity = 0.3
      w.light.color.setHex(0xfff2e0)
      w.light.intensity = 3
      w.hemi.color.setHex(0x8fa6e0)
      w.hemi.groundColor.setHex(0x3a3444)
      w.hemi.intensity = v.phase === 'choose' ? 1.5 : 0.7
    }
    if (biome === 'market' && show) w.scene.environmentIntensity = 0.4
    // Sun shadows change slowly in the cabin. Keep moving flashlights
    // independent so their beam always follows the crosshair.
    const shadow = w.light.shadow,
      tier = w.pipe.tier
    const interval = tier === 'ultra' ? 0 : show ? 1 / 38 : 1 / 20
    shadow.autoUpdate = !inside && (!shadow.map || t - this.lastSun >= interval)
    if (shadow.autoUpdate) this.lastSun = t
    if (!shadow.map) shadow.needsUpdate = true
    const { look } = w
    const fear = this.dread.fear
    look.exposure = inside
      ? 1.13 - this.bright * 0.13
      : cabin && v.phase !== 'choose' && b.lock !== Lock.seat
        ? 0.89
        : 1
    look.vignette = Math.min(0.85, (inside ? 0.44 : 0.26) + fear * 0.24 + this.dread.jolt * 0.3)
    look.bloom = inside ? 0.39 : 0.5
    look.ao = 0.9
    look.shafts = show && !inside ? 0.35 * (1 - night) : 0
    look.saturation = (inside ? 0.91 : planet && !cabin ? 0.94 : 1.08) - fear * 0.24
    look.aberration = this.w.props.reducedMotion ? 0 : Math.max(0, fear - 0.5) * 0.5 + this.dread.jolt * 1.1
    look.grain = inside ? 0.022 + fear * 0.03 : 0.012
    const hp = this.me ? this.me.hp / this.me.max : 1,
      since = t - this.hurtAt
    look.hurt = clampTo(
      Math.max(
        since < 0.5 ? (0.5 - since) * 1.5 : 0,
        hp < 0.35 && this.me?.lock !== Lock.dead ? 0.2 + Math.sin(t * 5) * 0.1 : 0,
        this.me?.lock === Lock.down ? 0.5 : 0,
      ),
      0,
      1,
    )
    if (this.me?.lock === Lock.down) look.saturation = 0.45
    look.rush = this.w.props.reducedMotion
      ? 0
      : Math.max(v.ship.boost && b?.lock === Lock.seat ? 0.4 : 0, show ? 0 : this.pull * 0.45)
    for (const p of this.out?.pools ?? []) {
      p.uniforms.time.value = t
      p.uniforms.day.value = 1 - night * 0.97
    }
    this.exterior.update(
      planet && !inside && !cabin && v.phase === 'ground',
      v,
      w.camera.position,
      fog.color,
      this.worldY,
      (x, z) => this.level.ground.height(x, z),
      !!w.props.reducedMotion,
      tier === 'low',
      (biome === 'pines' ? 1.7 : biome === 'storm' || biome === 'void' ? 1.35 : 1.1) *
        (weather === 'fog' ? 1.7 : 1),
    )
    // Weather near the camera.
    if (show && !inside && m.air !== 'none' && !cabin && v.phase !== 'choose') {
      const c = w.camera.position,
        n = dt * 60 * (m.air === 'rain' ? 5 : 1.4) * (weather === 'storm' ? 1.9 : 1),
        ash = biome === 'void' ? [0x5b6ba8, 0x14161e] : [0xff7a2e, 0x55494a],
        spore = biome === 'flesh' ? [0xff8a6a, 0xb8403a] : [0x74ffd8, 0xd08cff],
        dust = biome === 'pines' ? 0x9aa3a5 : biome === 'rust' ? 0xb0683a : 0xd8c190
      for (let i = 0; i < Math.floor(n + Math.random()); i++) {
        const x = c.x + (Math.random() - 0.5) * 34,
          z = c.z + (Math.random() - 0.5) * 34
        if (m.air === 'rain')
          w.fx.emit(x, c.y + 9, z, {
            sprite: 'spark',
            n: 1,
            color: 0xbfe0d0,
            size: 0.035,
            life: 0.7,
            speed: 19,
            dir: [0.075 + wind * 0.22, -1, 0],
            spread: 0.02,
            stretch: 0.035,
            alpha: 0.35,
            add: 0.4,
            gravity: 3,
          })
        else if (m.air === 'snow')
          w.fx.emit(x, c.y + 5 * Math.random() + 1, z, {
            sprite: 'glow',
            n: 1,
            color: 0xffffff,
            size: 0.06,
            life: 3.4,
            speed: 1.6 + wind * 1.6,
            dir: [0.7 + wind * 0.7, -0.8, 0.2],
            spread: 0.3,
            alpha: 0.8,
          })
        else if (m.air === 'ash')
          w.fx.emit(x, c.y - 1 + Math.random() * 5, z, {
            sprite: 'glow',
            n: 1,
            color: Math.random() < 0.4 ? ash[0] : ash[1],
            size: 0.05,
            life: 3,
            speed: 1.1 + wind,
            dir: [0.4 + wind * 0.7, 0.6, 0.1],
            spread: 0.5,
            alpha: 0.8,
            add: 0.5,
            hdr: 2,
          })
        else if (m.air === 'spore')
          w.fx.emit(x, c.y - 1.4 + Math.random() * 4, z, {
            sprite: 'glow',
            n: 1,
            color: spore[i % 2],
            size: 0.06,
            grow: 0.3,
            life: 4,
            speed: 0.4 + wind,
            dir: [1, 0.3, 0.1],
            spread: 0.75,
            gravity: -0.05,
            add: 1,
            hdr: 2.2,
          })
        else if (Math.random() < 0.35)
          w.fx.emit(x, c.y - 1 + Math.random() * 3, z, {
            sprite: 'smoke',
            n: 1,
            color: dust,
            size: 1.6,
            grow: 2,
            life: 2.6,
            speed: 3.4 + wind * 2,
            dir: [1, 0.05, 0.3],
            spread: 0.1,
            alpha: 0.1,
          })
      }
    }
    if (inside && this.me?.light && Math.random() < dt * 4) {
      // Stale smoke hangs in the beam.
      const d = gaze(this.yaw, this.pitch),
        r = 3 + Math.random() * 6
      w.fx.emit(
        w.camera.position.x + d.x * r + (Math.random() - 0.5) * 2,
        w.camera.position.y + d.y * r - 0.4,
        w.camera.position.z + d.z * r + (Math.random() - 0.5) * 2,
        {
          sprite: 'smoke',
          n: 1,
          color: m.lamp,
          size: 1.5,
          grow: 1,
          life: 4,
          speed: 0.16,
          spread: 1,
          gravity: 0,
          alpha: 0.028,
        },
      )
    }
    if (inside && Math.random() < dt * 9) {
      const c = w.camera.position
      w.fx.emit(c.x + (Math.random() - 0.5) * 8, 0.4 + Math.random() * 2.6, c.z + (Math.random() - 0.5) * 8, {
        sprite: 'glow',
        n: 1,
        color: 0xcfd8e6,
        size: 0.025,
        life: 5,
        speed: 0.12,
        spread: 1,
        gravity: 0,
        alpha: 0.5,
      })
    }
  }
  private light(dt: number, t: number, v: View) {
    const cam = this.w.camera.position,
      zone = this.ui.zone,
      show = !!this.wall && zone !== 'space'
    if (zone === 'inside' && this.rooms) {
      for (const l of this.rooms.lamps)
        if (this.rooms.clusters[l.room].visible)
          l.mat.color.copy(l.hue).multiplyScalar(0.012 + this.shine(l.room, t, v) * 2.65)
      for (const q of this.rooms.shafts) {
        if (!this.rooms.clusters[q.room].visible) continue
        const k = this.shine(q.room, t, v)
        q.mesh.visible = k > 0.1
        q.mesh.material.uniforms.power.value = k * (this.wall!.rooms[q.room].light === 'red' ? 0.32 : 0.135)
      }
    }
    const night = show ? smooth(140, rules.night, v.day) : 1
    const list: { g: Glow; d: number; p: number }[] = []
    const add = (g: Glow, dy: number, k: number) => {
      const d = Math.hypot(g.x - cam.x, g.y + dy - cam.y, g.z - cam.z)
      if (d < g.range + 32 && k > 0.02) list.push({ g, d: d - g.range * 0.5, p: g.power * k })
    }
    if (zone === 'inside') {
      const here = this.wall ? roomAt(this.wall, cam.x, cam.z) : -1
      const near = new Set([here, ...(this.wall?.links.get(here) ?? [])])
      for (const g of this.rooms?.glows ?? []) {
        if (g.room === undefined || near.has(g.room)) add(g, 0, g.wired ? this.shine(g.room!, t, v) : 1)
      }
    } else {
      // Red alert while pirates are around.
      const cabin = v.phase === 'choose' ? 1.5 : v.raid ? 0.36 : 0.62
      for (const g of this.plan.lamps) add(g, this.shipY, cabin)
      if (v.raid) add(this.plan.alert, this.shipY, 0.55 + Math.sin(t * 5) * 0.45)
      if (show)
        for (const g of this.out?.glows ?? [])
          add(g, this.worldY, v.at === 'halo' || v.at === 'quarry' ? 1 : 0.25 + night)
    }
    const carried = this.me
    if (zone === 'inside' && this.wall && carried?.light && carried.lock < Lock.dead) {
      const d = gaze(this.yaw, this.pitch)
      Object.assign(this.spill, { x: cam.x + d.x * 0.9, y: cam.y + d.y * 0.9 - 0.2, z: cam.z + d.z * 0.9 })
      this.spill.room = roomAt(this.wall, this.spill.x, this.spill.z)
      if (this.spill.room < 0) this.spill.room = undefined
      list.push({ g: this.spill, d: -99, p: this.spill.power * heroes[carried.hero].sight })
    }
    list.sort((a, b) => a.d - b.d)
    const best = list.slice(0, this.lamps.length),
      k = 1 - Math.exp(-dt * 9)
    for (const l of this.lamps)
      if (l.glow && !best.some((q) => q.g === l.glow)) if ((l.power *= 1 - k) < 0.3) l.glow = undefined
    for (const q of best) {
      let l = this.lamps.find((o) => o.glow === q.g)
      if (!l) {
        l = this.lamps.find((o) => !o.glow)
        if (!l) continue
        l.glow = q.g
        l.power = 0
      }
      l.power += (q.p - l.power) * (this.wall?.rooms.length && zone === 'inside' ? Math.min(1, k * 3) : k)
      const isShip = this.plan.lamps.includes(q.g) || q.g === this.plan.alert
      l.light.position.set(q.g.x, q.g.y + (isShip ? this.shipY : this.worldY), q.g.z)
      l.light.color.setHex(q.g.color)
      l.light.distance = q.g.range
    }
    this.lamps.forEach((l, i) => {
      l.light.intensity = l.glow ? l.power : 0
      this.gate(i, l.glow && zone === 'inside' ? l.glow.room : undefined, l.light.position, v)
    })
    // Flashlights.
    const boost = 1 + upLevel(v.up, 'lamp') * 0.3,
      me = this.me,
      b = this.body
    const useful = (p?: V) => (v.phase === 'ground' || v.phase === 'launch') && !!p && !this.aboard(p)
    const on = me?.light && me.lock < Lock.dead && useful(b)
    const lens = b && mounted(b) ? (weapons[b.weapon].light ?? 1) : 1,
      keen = me ? 1 + (heroes[me.hero].sight - 1) * 0.5 : 1
    this.torch.intensity = on ? 36 * boost * lens * keen : 0
    this.torch.distance = 33 * boost * lens * keen
    // A scope light is a tight spot; a pistol light is a wide one.
    this.torch.angle += ((b?.aim ? 0.4 : lens > 1.15 ? 0.6 : 0.78) - this.torch.angle) * Math.min(1, dt * 10)
    // Respect automatic quality drops without compiling a second shader.
    const mapSize = this.w.pipe.tier === 'low' ? 512 : this.w.pipe.tier === 'medium' ? 768 : 1024
    const shadow = this.torch.shadow
    if (shadow.mapSize.x !== mapSize) {
      shadow.mapSize.set(mapSize, mapSize)
      shadow.map?.dispose()
      shadow.map = null
      shadow.needsUpdate = true
    }
    shadow.autoUpdate = !!on
    if (b) {
      const d = gaze(this.yaw, this.pitch),
        y = this.eyeY + eyeOf(b)
      const side = b.aim ? 0.03 : 0.22,
        out = mounted(b) ? 0.3 : 0
      this.torch.position.set(
        b.x + Math.cos(this.yaw) * side + d.x * out,
        y - 0.16 + d.y * out,
        b.z - Math.sin(this.yaw) * side + d.z * out,
      )
      this.torch.target.position.set(b.x + d.x * 12, y + d.y * 12, b.z + d.z * 12)
    }
    if (on && zone === 'inside' && b && Math.random() < dt * 30) {
      // Dust that drifts through my own beam.
      const d = gaze(this.yaw, this.pitch),
        r = 1.2 + Math.random() * 5.5,
        q = r * 0.34
      this.w.fx.emit(
        cam.x + d.x * r + (Math.random() - 0.5) * q,
        cam.y + d.y * r + (Math.random() - 0.5) * q,
        cam.z + d.z * r + (Math.random() - 0.5) * q,
        {
          sprite: 'glow',
          n: 1,
          color: 0xfff0d8,
          size: 0.012 + r * 0.004,
          life: 2.2,
          speed: 0.1,
          spread: 1,
          gravity: 0,
          alpha: 0.32,
          add: 1,
        },
      )
    }
    this.gate(7, undefined, this.torch.position, v)
    type Beam = V & { yaw: number; pitch: number }
    const others: { c: MateView; p: Beam }[] = []
    for (const c of v.crew) {
      if (
        c.id === this.id ||
        !c.light ||
        c.lock >= Lock.dead ||
        !useful(c) ||
        isInside(c.x) !== (zone === 'inside')
      )
        continue
      const p = this.crew.get(c.id)?.line.at() as Beam | undefined
      if (p) others.push({ c, p })
    }
    if (zone === 'inside') {
      for (const q of this.mobs.values()) {
        if (!q.mask) continue
        const c = v.crew[q.row[11]]
        if (!c?.light) continue
        const p = q.mask.root.position
        others.push({ c, p: { x: p.x, y: p.y - this.worldY, z: p.z, yaw: q.mask.root.rotation.y, pitch: 0 } })
      }
    }
    others.sort((a, c) => Math.hypot(a.p.x - cam.x, a.p.z - cam.z) - Math.hypot(c.p.x - cam.x, c.p.z - cam.z))
    this.beams.forEach((s, i) => {
      const c = others[i]?.c,
        p = others[i]?.p
      const giant = i === 2 && zone === 'ground' ? this.giants.lamp : undefined,
        cone = this.cones[i]
      cone.visible = !!p && !giant
      s.intensity = giant ? (giant.hunt ? 240 : 95) : p ? 11 * boost : 0
      s.distance = giant ? 60 : 26
      s.angle = giant ? 0.24 : 0.46
      s.decay = giant ? 1.6 : 1
      s.color.setHex(giant ? (giant.hunt ? 0xff4a30 : 0xffe2a0) : 0xfff0d8)
      if (giant) {
        s.position.copy(giant.from)
        s.target.position.copy(giant.to)
        return this.gate(8 + i, undefined, s.position, v)
      }
      if (!p) return
      const h = heroes[c.hero].height * 0.8,
        d = gaze(p.yaw, p.pitch)
      s.position.set(p.x + d.x * 0.35, this.feet(p) + h, p.z + d.z * 0.35)
      s.target.position.set(p.x + d.x * 10, this.feet(p) + h + d.y * 10, p.z + d.z * 10)
      cone.position.copy(s.position)
      cone.quaternion.setFromUnitVectors(tmp.set(0, -1, 0), new T.Vector3(d.x, d.y, d.z))
      this.gate(
        8 + i,
        this.wall && zone === 'inside' ? roomAt(this.wall, p.x, p.z) : undefined,
        s.position,
        v,
      )
    })
  }

  // Brightness of a room's own lamps right now, 0 to about 1.
  private shine(n: number, t: number, v: View, blink = true) {
    const q = this.wall?.rooms[n]
    if (!q) return 0
    if (v.dark.includes(n)) return 0
    if (!v.power) return q.light === 'red' ? 0.45 + (blink ? Math.sin(t * 5 + n) * 0.2 : 0) : 0
    if (v.lights > 0) return 1
    if (q.light === 'on') return 1
    if (q.light === 'off') return 0
    if (q.light === 'red') return 0.55 + (blink ? Math.sin(t * 4 + n) * 0.28 : 0)
    if (!blink) return 0.4
    // Failing tubes: long dark gaps, then a stutter.
    const k = Math.sin(t * 0.9 + n * 2.7) + Math.sin(t * 2.3 + n)
    return k < -0.55 ? 0.02 : Math.sin(t * 31 + n * 7) * Math.sin(t * 13.7 + n) > 0.42 ? 0.12 : 0.85
  }
  // Tell the shader which room a light belongs to and which of its doorways are open.
  private gate(slot: number, room: number | undefined, at: V, v: View) {
    const q = room === undefined || room < 0 ? undefined : this.wall?.rooms[room],
      box = gates.box.value[slot]
    if (!q) return void (box.w = 0)
    box.set(q.x, q.z, cell / 2 - 0.02, q.type === 'stairs' ? 2 : 1)
    gates.from.value[slot].set(
      clampTo(at.x, q.x - cell / 2 + 0.3, q.x + cell / 2 - 0.3),
      at.y,
      clampTo(at.z, q.z - cell / 2 + 0.3, q.z + cell / 2 - 0.3),
      q.y,
    )
    const links = this.wall!.links.get(room!) ?? [],
      open = (dx: number, dz: number) => {
        const x = q.x + (dx * cell) / 2,
          z = q.z + (dz * cell) / 2
        const adjacent = links.find(
          (k) =>
            Math.hypot(this.wall!.rooms[k].x - q.x - dx * cell, this.wall!.rooms[k].z - q.z - dz * cell) < 1,
        )
        if (adjacent === undefined) return 0
        if (this.wall!.rooms[adjacent].chamber === q.chamber) return 2
        const d = this.wall!.doors.findIndex((o) => Math.hypot(o.x - x, o.z - z) < 1.5)
        return d < 0 || v.doors[d] ? 1 : 0
      }
    gates.side.value[slot].set(open(1, 0), open(-1, 0), open(0, 1), open(0, -1))
  }

  // ---- Effects ----
  private tracer(from: T.Vector3, to: T.Vector3, color: number, width: number, life: number) {
    const l = from.distanceTo(to)
    if (l < 0.2) return
    const m = new T.Mesh(
      new T.CylinderGeometry(width, width, l, 5, 1, true).rotateX(Math.PI / 2),
      new T.MeshBasicMaterial({
        color: new T.Color(color).multiplyScalar(3),
        transparent: true,
        blending: T.AdditiveBlending,
        depthWrite: false,
        fog: false,
      }),
    )
    m.position.copy(from).lerp(to, 0.5)
    m.lookAt(to)
    this.w.scene.add(m)
    this.tracers.push({ m, t: 0, life })
  }
  private pulse(x: number, y: number, z: number, r: number, color: number) {
    const m = new T.Mesh(
      new T.RingGeometry(r * 0.94, r, 48).rotateX(-Math.PI / 2),
      new T.MeshBasicMaterial({
        color: new T.Color(color).multiplyScalar(0.9),
        transparent: true,
        blending: T.AdditiveBlending,
        depthWrite: false,
        side: T.DoubleSide,
        fog: false,
      }),
    )
    m.position.set(x, y, z)
    this.w.scene.add(m)
    this.rings.push({ m, t: 0 })
  }
  // World position of a crew member's muzzle.
  private barrel(id: string | undefined, right: boolean, kind: WeaponId, fallback: V) {
    if (id === this.id && !this.ui.third) {
      const g = this.grips[right || kind !== 'blasters' ? 1 : 0]
      if (g && this.hand.visible) return g.localToWorld(new T.Vector3(0, 0.075, -muzzle[kind]))
    }
    const m = id && this.crew.get(id)
    if (m && m.rig.root.visible) return muzzleOf(m.rig, right || kind !== 'blasters', muzzle[kind])
    return new T.Vector3(fallback.x, fallback.y - 0.2, fallback.z)
  }
  private effects(v: View, t: number) {
    const { w } = this,
      fx = w.fx
    for (const f of v.fx) {
      if (f.n <= this.lastFx) continue
      this.lastFx = f.n
      const mine = f.id === this.id,
        dy = this.aboard(f) ? this.shipY : this.worldY,
        x = f.x,
        y = f.y + dy,
        z = f.z,
        at = { x, y, z },
        here = isInside(x) === (this.ui.zone === 'inside')
      if (f.k === 'telecharge') {
        w.sfx('power', at, { gain: 0.9, rate: f.a ? 0.8 : 1.1, range: 40 })
        w.sfx('servo', at, { gain: 0.6, rate: 0.5, range: 40 })
        continue
      }
      if (f.k === 'warp') {
        const near = mine || here
        if (near) {
          fx.burst('flash', x, y + 1, z, { size: 3.4, color: 0x8fffd6, life: 0.22 })
          fx.burst('magic', x, y + 0.9, z, { n: 70, color: [0x8fffd6, 0xffffff, 0x4fb8ff], speed: 5 })
          fx.burst('shock', x, y + 0.9, z, { size: 1.3, color: 0x6fe8ff })
          w.sfx('portal', mine ? undefined : at, { rate: f.a ? 1.3 : 0.8 })
          w.sfx('relay', mine ? undefined : at, { gain: 0.7, rate: 0.6 })
        }
        if (mine && f.a) {
          this.eyeY = y
          this.white = 1
          w.shake(0.5)
          this.set({ panel: '' })
        }
        continue
      }
      if ((f.k === 'gate' || f.k === 'banish') && mine) {
        this.yaw = f.a ?? this.yaw
        this.pitch = 0
        this.white = 0
        this.eyeY = y
        if (this.veil) this.veil.dataset.dark = '1'
        this.white = 1
        window.setTimeout(() => this.veil && delete this.veil.dataset.dark, 900)
        if (f.k === 'gate') {
          w.sfx('servo', undefined, { rate: 0.6 })
          w.sfx('clank', undefined, { gain: 0.7, rate: 0.7 })
        }
        continue
      }
      if (this.raidFx(f, mine, v)) continue
      if (!here && !mine) continue
      const kind = Object.keys(weapons)[f.b ?? 0] as WeaponId
      switch (f.k) {
        case 'shot': {
          const from = this.barrel(f.id, f.a === 1, kind, f),
            color = kind === 'blasters' ? 0xff6a3a : 0xffdca0
          for (const e of f.to ?? []) {
            const to = new T.Vector3(e.x, e.y + dy, e.z)
            this.tracer(from, to, color, kind === 'blasters' ? 0.016 : 0.007, kind === 'rifle' ? 0.14 : 0.07)
            fx.burst('sparks', to.x, to.y, to.z, {
              n: kind === 'scatter' ? 3 : 5,
              color,
              speed: 4,
              life: 0.3,
            })
          }
          fx.burst('flash', from.x, from.y, from.z, { size: kind === 'scatter' ? 0.8 : 0.4, color })
          if (!mine) w.sfx(shotSound(kind)[0], at, { gain: 0.6, rate: shotSound(kind)[2], range: 55 })
          break
        }
        case 'zap':
        case 'turret':
          for (const e of f.to ?? [])
            this.tracer(
              new T.Vector3(x, y, z),
              new T.Vector3(e.x, e.y + dy, e.z),
              f.k === 'zap' ? 0x9fb4ff : 0xff5a47,
              0.02,
              0.16,
            )
          w.sfx(f.k === 'zap' ? 'relay' : 'rifle', at, { gain: 0.4 })
          break
        case 'beam': {
          const from = this.barrel(f.id, true, 'blasters', f),
            e = f.to![0],
            to = new T.Vector3(e.x, e.y + dy, e.z)
          this.tracer(from, to, 0xff8a3a, 0.1, 0.4)
          this.tracer(from, to, 0xfff0d0, 0.04, 0.5)
          fx.burst('sparks', to.x, to.y, to.z, { n: 30 })
          fx.burst('shock', to.x, to.y, to.z, { size: 1 })
          w.sfx('blast', at, { gain: 1, rate: 0.8 })
          if (mine) (w.shake(0.35), (this.kick = 1.6))
          break
        }
        case 'slash': {
          if (!mine) w.sfx('swipe', at, { gain: 0.6 })
          break
        }
        case 'hit': {
          const q = this.mobs.get(f.b ?? 0),
            acid = q?.m.kind === 'spitter' || q?.m.kind === 'skitter'
          fx.burst('splash', x, y, z, { n: 9, color: acid ? 0xa8ff5a : 0xb8324a, size: 0.09, speed: 4 })
          w.sfx('hit', at, { gain: 0.5 })
          if (mine) {
            w.sfx('tap', undefined, { gain: 0.35, rate: 1.6 })
            this.hitMark(f.a ?? 0, false, x, y, z)
          }
          break
        }
        case 'die':
          fx.burst('splash', x, y + 0.7, z, { n: 40, color: [0x8a2a4a, 0xb8324a], size: 0.16, speed: 7 })
          fx.burst('smoke', x, y + 0.5, z, { n: 8, color: 0x5a3a4a })
          if (f.a) fx.burst('magic', x, y + 1.2, z, { n: 40, color: 0xffd85c })
          w.sfx('kill', at)
          w.sfx('plop', at, { rate: 0.6 })
          if (mine) this.hitMark(0, true, x, y, z)
          break
        case 'friendly':
          // `mine` is the shooter here. The victim gets the usual hurt feedback.
          if (mine) {
            w.sfx('error', undefined, { gain: 0.8 })
            this.hitMark(f.a ?? 0, false, x, y + 1.3, z, true)
          }
          break
        case 'ammo':
          w.sfx('reload', mine ? undefined : at, { gain: mine ? 0.9 : 0.5 })
          if (mine) w.sfx('cash', undefined, { gain: 0.5 })
          break
        case 'grip':
          if (mine) {
            this.hurtAt = t
            if (!w.props.reducedMotion) w.shake(0.18)
          }
          break
        case 'wound': {
          // A brief spray on impact. In first person keep the center of the view clear.
          const close = mine && !this.ui.third
          const point = close
            ? w.camera.localToWorld(new T.Vector3(Math.random() < 0.5 ? -0.38 : 0.38, -0.37, -0.69))
            : new T.Vector3(x, y + 1.13, z)
          fx.burst('splash', point.x, point.y, point.z, {
            n: close ? 5 : 9,
            color: [0xb92b26, 0x822125],
            size: close ? 0.032 : 0.115,
            speed: close ? 1.8 : 3.8,
            gravity: close ? 9 : 12,
            spread: 0.7,
            life: close ? 0.29 : 0.53,
            alpha: 0.86,
          })
          break
        }
        case 'hurt':
          if (mine) {
            this.hurtAt = t
            w.shake(Math.min(0.7, 0.2 + (f.b ?? 0) / 90))
            w.sfx('bump', undefined, { gain: 1 })
            this.arrow(f.a ?? 0)
          } else {
            const m = f.id && this.crew.get(f.id)
            if (m) m.rig.material.userData.flash.value = 0.6
            w.sfx('thud', at, { gain: 0.6 })
          }
          break
        case 'down': {
          fx.burst('dust', x, y + 0.3, z)
          const m = f.id && this.crew.get(f.id),
            k = Math.min(7, f.b ?? 2)
          if (m) m.push = { x: -Math.sin(f.a ?? 0) * k, y: 0.8 + k * 0.28, z: -Math.cos(f.a ?? 0) * k }
          w.sfx(mine ? 'fail' : 'alarm', undefined, { gain: 0.7 })
          break
        }
        case 'dead':
          w.sfx('powerdown', undefined, { gain: 0.8 })
          fx.burst('smoke', x, y + 0.6, z, { n: 12 })
          break
        case 'up':
        case 'heal':
        case 'clone':
          fx.burst('magic', x, y + 1, z, { n: 26, color: [0x7dffb0, 0xffffff] })
          w.sfx('powerup', at)
          break
        case 'swing':
        case 'grab':
          w.sfx('whoosh', at, { rate: 0.7, gain: 0.8 })
          break
        case 'cry': {
          const call = huntCalls[mobIds[f.b ?? -1]]
          if (call) w.sfx(call, at, { range: 35 })
          break
        }
        case 'spit':
          w.sfx('bubble', at, { rate: 0.7 })
          break
        case 'splat':
          fx.burst('splash', x, y, z, { n: 18, color: [0x9dff4a, 0x5fae2a], speed: 4 })
          w.sfx('plop', at)
          break
        case 'reveal':
          fx.burst('dust', x, y + 0.5, z)
          w.sfx('wood', at, { rate: 0.6 })
          break
        case 'warn':
          this.pulse(x, y + 0.12, z, 2.6, 0xff5a3a)
          w.sfx('thud', at, { rate: 0.5 })
          break
        case 'burst':
          fx.burst('dust', x, y + 0.3, z, { n: 40, size: 1.4, speed: 9 })
          w.sfx('crash', at, { rate: 0.7 })
          w.shake(0.4)
          break
        case 'charge':
          w.sfx('whoosh', at, { rate: 0.46, gain: 0.52, range: 28 })
          break
        case 'crash':
          fx.burst('dust', x, y + 0.6, z, { n: 20, size: 1 })
          w.sfx('crash', at)
          w.shake(0.25)
          break
        case 'land':
          w.sfx('powerup', undefined, { rate: 0.6 })
          w.sfx('whoosh', undefined, { rate: 0.4, gain: 1.2 })
          break
        case 'touchdown':
          w.sfx('crash', undefined, { rate: 0.5, gain: 0.8 })
          w.sfx('steam', undefined, { gain: 1 })
          w.shake(0.7)
          for (let i = 0; i < 22; i++)
            fx.burst('dust', Math.cos(i) * 7, 0.4, Math.sin(i) * 9, { n: 4, size: 1.5, speed: 5, life: 1.5 })
          break
        case 'launch':
          w.sfx('alarm', undefined, { gain: 0.8 })
          w.sfx('power', undefined, { rate: 0.6 })
          break
        case 'fuel':
        case 'buy':
          w.sfx('cash', at)
          break
        case 'sell':
          w.sfx('cash')
          w.sfx('coin')
          fx.burst('confetti', x, y + 1.4, z, { color: [0xffd85c, 0xffb43a], n: 40 })
          break
        case 'quota':
          w.sfx('success')
          w.sfx('cheer')
          fx.burst('confetti', x, y + 1.6, z, { n: 120 })
          break
        case 'night':
          w.sfx('thunder', undefined, { gain: 0.16, rate: 0.53 })
          break
        case 'ore':
          fx.burst('sparks', x, y + 0.7, z, { n: 24, color: f.b ? 0x9fe8ff : 0xffd08a })
          w.sfx('hammer', at)
          w.sfx('pick', at)
          break
        case 'mine':
          w.sfx('place', at)
          break
        case 'sense':
          for (let i = 1; i < 4; i++) this.pulse(x, y + 0.15, z, i * 1.6, 0xb8ff7a)
          w.sfx('sonar', at)
          break
        case 'throw':
          w.sfx('whoosh', at)
          break
        case 'dome':
          fx.burst('shock', x, y + 0.6, z, { size: 2.4, color: 0x8d9bff })
          w.sfx('portal', at)
          break
        case 'boom':
          fx.burst('flash', x, y + 0.5, z, { size: 5, color: 0x9fe4ff, life: 0.2 })
          fx.burst('shock', x, y + 0.5, z, { size: 2, color: 0x67d8ff })
          fx.burst('sparks', x, y + 0.4, z, { n: 40, color: [0x67d8ff, 0xffffff] })
          w.sfx('explosion', at, { rate: 1.3 })
          break
        case 'pick':
        case 'stow':
          w.sfx(f.k === 'stow' ? 'place' : 'pick', at)
          break
        case 'pod':
          w.sfx('coin')
          w.sfx('clank')
          break
        case 'tape':
          w.sfx('toggle', at)
          break
        case 'door':
          w.sfx('servo', at)
          w.sfx('clank', at)
          fx.burst('sparks', x, y + 0.6, z)
          break
        case 'craft':
          fx.burst('sparks', x, y, z, { n: 40 })
          w.sfx('wrench', at)
          w.sfx('hammer', at, { rate: 1.2 })
          break
        case 'drop':
          w.sfx('thud', at, { gain: 0.5 })
          break
        case 'ping': {
          const c = v.crew.find((q) => q.id === f.id)
          this.pulse(x, y + 0.06, z, 0.5, c ? heroes[c.hero].color : 0xffffff)
          this.pings.push({
            x: f.x,
            y: f.y,
            z: f.z,
            until: t + 5,
            name: c?.name ?? '',
            color: c ? heroes[c.hero].color : 0xffffff,
          })
          w.sfx('notify', undefined, { gain: 0.5 })
          break
        }
        case 'power':
          w.sfx('power')
          w.sfx('relay')
          break
        case 'blackout':
          w.sfx('powerdown', undefined, { gain: 1, rate: 0.7 })
          w.sfx('clank', undefined, { gain: 0.8, rate: 0.4 })
          break
        case 'lampout':
          fx.burst('sparks', x, y, z, { n: 34, color: [0xffd9a0, 0xffffff] })
          w.sfx('glass', at, { gain: 0.9, rate: 0.8 })
          w.sfx('powerdown', at, { gain: 0.7, rate: 1.4 })
          break
        case 'rummage':
          w.sfx((['wood', 'clank', 'card'] as const)[Math.floor(Math.random() * 3)], at, {
            gain: 0.4,
            rate: 0.8 + Math.random() * 0.4,
            range: 24,
          })
          break
        case 'search':
          w.sfx(f.a === 0 ? 'wood' : 'clank', at, { gain: 0.7 })
          fx.burst('dust', x, y + 0.7, z, { n: 6 })
          if ((f.a ?? 0) > 1) {
            fx.burst('magic', x, y + 0.9, z, { n: 14, color: 0xffd85c })
            w.sfx('star', at, { gain: 0.6 })
          }
          if (f.a === -1) {
            fx.burst('splash', x, y + 0.7, z, { n: 24, color: 0xa8ff5a })
            w.sfx('alarm', at, { rate: 1.6, gain: 0.5 })
          }
          if (mine) this.found(f.a ?? 0)
          break
        case 'dusk':
          w.sfx('thunder', undefined, { rate: 0.56, gain: 0.22 })
          break
        case 'shed':
          fx.burst('splash', x, y + 1, z, { n: 60, color: [0xc48f78, 0x8c3a3c], size: 0.2, speed: 7 })
          w.sfx('plop', at, { rate: 0.4, gain: 0.28 })
          w.sfx('whoosh', at, { rate: 0.46, gain: 0.42, range: 27 })
          break
        case 'dustfall':
          fx.burst('dust', x, y, z, { n: 12, dir: [0, -1, 0] })
          this.pulse(x, this.worldY + 0.1, z, 1.7, 0xff5a3a)
          w.sfx('wood', at, { rate: 0.7 })
          break
        case 'slam':
          fx.burst('dust', x, y + 0.2, z, { n: 26, speed: 6 })
          w.sfx('crash', at, { rate: 0.9, gain: 0.9 })
          w.shake(0.25)
          break
        case 'rage':
          this.pulse(x, y + 0.15, z, 2, 0xff3a1c)
          fx.burst('steam', x, y + 1.8, z, { n: 14 })
          w.sfx('thud', at, { rate: 0.63, gain: 0.33, range: 27 })
          if (mobIds[f.b ?? -1] === 'brute') w.sfx('hornbackGrowl', at, { rate: 0.83, range: 36 })
          w.shake(0.2)
          break
        case 'tired':
          w.sfx('steam', at, { rate: 0.6 })
          break
        case 'yelp':
          w.sfx('skitterRasp', at, { rate: 1.19, gain: 0.68, range: 24 })
          break
        case 'lost':
          w.sfx('mothWings', at, { rate: 0.82, gain: 0.52, range: 28 })
          break
        case 'bash':
          fx.burst('dust', x, y, z, { n: 10 })
          w.sfx('crash', at, { rate: 0.6, gain: 1 })
          break
        case 'screech':
          w.sfx('mothWings', at, { range: 40 })
          break
        case 'horn':
          if (mine) w.sfx('whoosh', at, { rate: 0.4, gain: 0.14, range: 44 })
          break
        case 'giantlost':
          break
        case 'foot':
          this.giants.warn(x, y, z, f.a ?? 3, f.b ?? 1.9)
          break
        case 'stomp': {
          const d = Math.hypot(x - w.camera.position.x, z - w.camera.position.z),
            k = Math.max(0, 1 - d / 32)
          if (k) w.sfx('thud', at, { rate: 0.36, gain: f.a ? 0.34 : 0.13, range: 32 })
          if (k && !w.props.reducedMotion) w.shake(k * k * 0.17)
          this.bob -= k * k * 0.023
          if (f.a)
            for (let i = 0; i < 14; i++)
              fx.burst('dust', x + Math.cos(i * 0.45) * 3, y + 0.3, z + Math.sin(i * 0.45) * 3, {
                n: 4,
                size: 1.7,
                speed: 6,
                life: 1.3,
              })
          break
        }
        case 'sign': {
          // Knocking, a slammed door, something running, or a cart that rolls by itself.
          const play = (list: [Parameters<typeof w.sfx>[0], number, number, number][]) => {
            for (const [name, wait, gain, rate] of list)
              window.setTimeout(
                () => this.ui.zone === 'inside' && w.sfx(name, at, { gain, rate, range: 62 }),
                wait,
              )
          }
          if (f.a === 0) play([0, 620, 1240].map((ms) => ['thud', ms, 1.3, 1.25]))
          else if (f.a === 1)
            play([
              ['servo', 0, 0.5, 0.4],
              ['crash', 700, 0.9, 0.7],
            ])
          else if (f.a === 2)
            play(Array.from({ length: 9 }, (_, i) => ['stepMetal', i * 165, 1.5 - i * 0.12, 1.15]))
          else
            play([
              ['clank', 0, 0.9, 0.5],
              ['clank', 480, 0.5, 0.62],
              ['wood', 1500, 0.9, 0.5],
            ])
          break
        }
        case 'scare':
          if (mine) this.dread.scare()
          break
        case 'decoy':
          w.sfx('stepMetal', at, { rate: 0.64, gain: 0.75, range: 80 })
          break
        case 'thump':
          if (!mine) w.sfx('land', at, { gain: 0.6 })
          fx.burst('dust', x, y + 0.05, z, { n: 5 })
          break
        case 'bang':
          w.sfx('crash')
          w.shake(0.8)
          fx.burst('sparks', x, y, z, { n: 40, area: 2 })
          break
        case 'tow':
          this.white = 1
          w.sfx('portal')
      }
    }
  }
  // Fighting in space. Positions arrive relative to the ship in system space. Returns true for its own events.
  private raidFx(f: View['fx'][number], mine: boolean, v: View) {
    const { w } = this,
      fx = w.fx
    if (
      ![
        'raid',
        'ambush',
        'clear',
        'clamp',
        'unclamp',
        'spark',
        'rob',
        'jump',
        'bolt',
        'hot',
        'foehit',
        'foedie',
        'hulled',
        'relay',
      ].includes(f.k)
    )
      return false
    const s = (this.line.at() ?? v.ship) as unknown as Ship,
      p = this.stars.root.localToWorld(new T.Vector3(s.x + f.x, s.y + f.y, s.z + f.z)),
      seat = this.body?.lock === Lock.seat,
      far = { range: 420 }
    switch (f.k) {
      case 'raid':
        w.sfx('alarm', undefined, { rate: 0.8 })
        w.sfx('alarm', undefined, { rate: 0.6, gain: 0.7 })
        break
      case 'ambush':
        w.sfx('thunder', undefined, { rate: 1.3 })
        w.sfx('portal', undefined, { rate: 0.6 })
        break
      case 'clear':
        w.sfx('success')
        break
      case 'jump':
        fx.burst('flash', p.x, p.y, p.z, { size: 16, color: 0x9fc4ff, life: 0.3 })
        w.sfx('portal', p, { ...far, rate: 1.4 })
        break
      case 'bolt': {
        const c = v.crew.find((q) => q.id === f.id),
          sv = new T.Vector3(
            -Math.sin(s.yaw) * Math.cos(s.pitch),
            Math.sin(s.pitch),
            -Math.cos(s.yaw) * Math.cos(s.pitch),
          ).multiplyScalar(s.speed)
        this.battle.shoot(f, f.to![0], !!f.b, s, sv)
        if (f.b) {
          w.sfx('laser', p, { ...far, rate: 0.6, gain: 0.5 })
          break
        }
        if (c?.post) this.battle.guns[c.post - 1].kick = 1
        const gun = v.ship.guns[c?.post ?? 0]
        fx.burst('flash', p.x, p.y, p.z, {
          size: c?.post && mine ? 0.45 : 0.9,
          color: batteries[gun].color,
          life: 0.05,
        })
        w.sfx('laser', undefined, {
          rate: [1.25, 1.65, 0.68][gun] + Math.random() * 0.1,
          gain: mine ? 0.42 : 0.13,
        })
        if (mine) this.kick = 0.5
        break
      }
      case 'hot':
        w.sfx('steam', undefined, { gain: mine ? 1 : 0.3 })
        if (mine) w.sfx('empty')
        break
      case 'foehit':
        fx.burst('sparks', p.x, p.y, p.z, { n: 12, size: 0.5, speed: 16, color: [0xffd08a, 0xff7a3a] })
        this.battle.flash(this.battle.near(p))
        w.sfx('hit', p, { ...far, gain: 0.5 })
        if (mine) this.hitMark(f.a ?? 0, false, p.x, p.y, p.z)
        break
      case 'foedie': {
        const k = foes[foeKinds[f.b ?? 0]].size / 8
        fx.burst('flash', p.x, p.y, p.z, { size: 26 * k, color: 0xffc27a, life: 0.25 })
        fx.burst('shock', p.x, p.y, p.z, { size: 9 * k, color: 0xff9a5a })
        fx.burst('fire', p.x, p.y, p.z, { n: 40, size: 5 * k, speed: 16, life: 1.2 })
        fx.burst('sparks', p.x, p.y, p.z, { n: 60, size: 0.8, speed: 40, life: 1.3 })
        fx.emit(p.x, p.y, p.z, {
          sprite: 'chip',
          n: 26,
          color: 0x7a2f24,
          size: 1.1 * k,
          life: 2.6,
          speed: 22,
          spread: 1,
          gravity: 0,
          spin: 6,
        })
        fx.burst('smoke', p.x, p.y, p.z, { n: 16, size: 6 * k, speed: 7, color: 0x3a3438, life: 2 })
        w.sfx('explosion', p, { range: 700, gain: 1.4 })
        w.sfx('blast', p, { range: 700, rate: 0.7 })
        if (mine) this.hitMark(0, true, p.x, p.y, p.z)
        break
      }
      case 'hulled':
        this.battle.shield(p, !!f.b)
        w.sfx(f.b ? 'relay' : 'crash', undefined, { gain: f.b ? 0.5 : 0.8, rate: f.b ? 0.7 : 0.9 })
        w.shake(f.b ? 0.12 : 0.4)
        if (!f.b)
          fx.burst('sparks', (Math.random() - 0.5) * 5, deck + 2.6 + this.shipY, Math.random() * 10 - 6, {
            n: 20,
            area: 0.4,
          })
        break
      case 'clamp':
        w.sfx('crash', undefined, { rate: 0.6 })
        w.sfx('clank', undefined, { rate: 0.5 })
        w.shake(0.7)
        break
      case 'unclamp':
        w.sfx('clank', undefined, { rate: 1.2 })
        w.sfx('steam')
        break
      case 'spark':
        fx.burst('sparks', 0, 2, 9.6, { n: 14, size: 0.4, speed: 9 })
        w.sfx('hit', undefined, { gain: 0.35, rate: 1.4 })
        if (mine) this.hitMark(f.a ?? 0, false, 0, 2, 9.6)
        break
      case 'rob':
        w.sfx('swipe', undefined, { rate: 0.5 })
        w.sfx('fail', undefined, { gain: seat ? 0.6 : 0.8 })
        fx.burst('smoke', this.plan.hold[0], deck + 0.8 + this.shipY, 5, { n: 10 })
        break
      case 'relay':
        w.sfx('power')
        const relay = this.cabin.spots.find((q) => q.id === 'relay')!
        fx.burst('sparks', relay.x, relay.y + this.shipY, relay.z, { n: 20, color: 0x7de8ff })
    }
    return true
  }
  // Result of my own search, floating at the crosshair.
  private found(a: number) {
    if (!this.hits) return
    const d = document.createElement('em')
    d.textContent = a < 0 ? 'A nest!' : a > 1 ? 'Something valuable' : a ? 'Scrap' : 'Empty'
    d.className = a < 0 ? 'is-bad' : a > 1 ? 'is-good' : ''
    this.hits.append(d)
    window.setTimeout(() => d.remove(), 1300)
  }
  pings: (V & { until: number; name: string; color: number })[] = []
  private hitMark(n: number, kill: boolean, x: number, y: number, z: number, friend = false) {
    const el = this.hits
    if (!el) return
    el.classList.remove('is-on', 'is-kill')
    void el.offsetWidth
    el.classList.add('is-on')
    el.classList.toggle('is-friend', friend)
    if (kill) return el.classList.add('is-kill')
    // Floating number at the impact.
    const p = tmp.set(x, y, z).project(this.w.camera)
    if (p.z > 1 || !this.marks) return
    const d = document.createElement('i')
    d.className = 'gk-dmg'
    d.textContent = String(n)
    d.style.left = 50 + p.x * 50 + (Math.random() - 0.5) * 3 + '%'
    d.style.top = 50 - p.y * 50 + '%'
    this.marks.append(d)
    window.setTimeout(() => d.remove(), 700)
  }
  private arrow(a: number) {
    if (!this.hits) return
    const d = document.createElement('b')

    // Angle between the view direction and the attacker, clockwise on screen.
    const rel = gap(a, Math.atan2(-Math.sin(this.yaw), -Math.cos(this.yaw)))
    d.style.transform = `rotate(${-rel}rad)`
    this.hits.append(d)
    window.setTimeout(() => d.remove(), 900)
  }

  // ---- Labels and prompt ----
  private labels(v: View, b?: Body) {
    const root = this.marks
    if (!root) return
    const scanSlots: { x: number; y: number }[] = []
    const alive = new Set<string>(),
      cam = this.w.camera,
      now = performance.now() / 1000,
      zone = this.ui.zone
    const put = (
      key: string,
      x: number,
      y: number,
      z: number,
      cls: string,
      text: string,
      color = '',
      edge = false,
    ) => {
      tmp.set(x, y, z).project(cam)
      let px = tmp.x,
        py = tmp.y
      const off = tmp.z > 1 || Math.abs(px) > 0.94 || py < -0.86 || py > (edge ? 0.6 : 0.68)
      if (off && !edge) return
      if (off) {
        // Slide to the screen edge in the right direction.
        if (tmp.z > 1) {
          px = -px
          py = -py
        }
        const k = Math.max(Math.abs(px) / 0.9, py > 0 ? py / 0.6 : -py / 0.6, 0.0001)
        px /= k
        py /= k
      }
      if (cls === 'is-scan') {
        const width = this.w.canvas.clientWidth || 1200,
          height = this.w.canvas.clientHeight || 700
        const x = (px * width) / 2
        let y = Math.min((-py * height) / 2, height / 2 - 124)
        for (let i = 0; i < 8; i++) {
          if (this.prompt && Math.abs(x) < 215 && y > height * 0.07 - 5 && y < height * 0.07 + 72)
            y = height * 0.07 - 6
          if (!scanSlots.some((p) => Math.abs(x - p.x) < 172 && Math.abs(y - p.y) < 30)) break
          y -= 31
        }
        if (y < 95 - height / 2) return
        scanSlots.push({ x, y })
        py = (-2 * y) / height
      }
      alive.add(key)
      let el = this.tags.get(key)
      if (!el) {
        el = document.createElement('div')
        el.append(document.createElement('i'), document.createElement('span'))
        root.append(el)
        this.tags.set(key, el)
      }
      const c = 'gk-tag ' + cls + (off ? ' is-off' : '')
      if (el.className !== c) el.className = c
      if (el.lastElementChild!.textContent !== text) el.lastElementChild!.textContent = text
      if (color) el.style.setProperty('--c', color)
      el.style.left = 50 + px * 50 + '%'
      el.style.top = 50 - py * 50 + '%'
    }
    const hex = (n: number) => '#' + n.toString(16).padStart(6, '0')
    // A spectator's body can be hundreds of metres away from the watched player.
    const quiet = v.phase === 'choose' || !!v.over || !!this.ui.panel || b?.lock === Lock.dead
    if (!quiet && b) {
      const d = (p: V) => Math.hypot(p.x - b.x, p.y - b.y, p.z - b.z)
      const pilot = b.lock === Lock.seat
      if (!pilot && v.phase === 'ground' && v.me && v.me.scanAge < 4) {
        const radius = Math.min(20, v.me.scanAge * 22)
        const mark = (id: string, kind: string, value: number, p: V) => {
          if (Math.abs(p.y - b.y) > 3 || Math.hypot(p.x - b.x, p.z - b.z) > radius) return
          const label = value > 0 ? itemKinds[kind].name + '  ·  ' + value + ' cr' : itemKinds[kind].name
          put('scan' + id, p.x, p.y + 0.65, p.z, 'is-scan', label, value ? '#6fffea' : '#ffc477')
        }
        for (const { n, value, kind } of v.me.readings) {
          const q = this.level.caches[n]
          if (q) mark('c' + n, kind, value, q)
        }
        for (const [id, kind, x, y, z, value] of v.items as [
          number,
          string,
          number,
          number,
          number,
          number,
        ][])
          mark('f' + id, kind, value, { x, y, z })
      }
      if (improvised(b.weapon) && !b.holstered && !pilot) {
        for (const row of v.mobs) {
          const [id, index, x, y, z] = row
          if (
            mobIds[index] !== 'shade' &&
            (resistsClubs(mobIds[index]) || row[9]) &&
            Math.hypot(x - b.x, y - b.y, z - b.z) < 6 &&
            this.level.ground.sees({ x: b.x, y: b.y + eyeOf(b), z: b.z }, { x, y: y + 1, z })
          )
            put('armor' + id, x, y + mobKinds[mobIds[index]].height + 0.25, z, 'is-bad', 'Weapon too weak')
        }
      }
      // Copy the exact crew identity, including when multiple people picked one hero.
      for (const [id, q] of this.mobs) {
        if (q.m.kind === 'shade' && q.row[7] === 3 && q.m.root.visible) {
          const p = q.m.root.position
          if (
            this.level.ground.sees({ x: b.x, y: b.y + eyeOf(b), z: b.z }, { x: p.x, y: p.y + 1.65, z: p.z })
          )
            put('gloam' + id, p.x, p.y + 1.2, p.z, 'is-bad', 'Flash F × ' + (3 - q.row[11]))
        }
        const like = q.mask && v.crew[q.row[11]]
        if (!like || !q.mask!.root.visible || pilot) continue
        const p = q.mask!.root.position,
          far = d(p)
        const name = far > 14 ? like.name + ' · ' + Math.round(far) + ' m' : like.name
        put(
          'm' + id,
          p.x,
          p.y + heroes[like.hero].height + 0.3,
          p.z,
          'is-crew',
          name,
          hex(heroes[like.hero].color),
        )
      }
      for (const c of v.crew) {
        if (c.id === this.id || pilot) continue
        const m = this.crew.get(c.id),
          p = (m?.line.at() as V | undefined) ?? c
        const body = c.lock === Lock.dead
        if (isInside(p.x) !== (zone === 'inside') || (body && c.recovery !== 'field')) continue
        const far = d(p),
          down = body || c.lock === Lock.down,
          caught = c.lock === Lock.held
        const chat = far < 9 && !down && !caught && this.aboard(b) && c.line
        const h = down ? 0.9 : heroes[c.hero].height + 0.3
        const text = body
          ? c.name + ' · Dead · ' + (v.crew.some((q) => q.dragging === c.id) ? 'In tow' : 'Recover body')
          : down
            ? `${c.name} is down · ${Math.ceil(c.bleed)} s`
            : caught
              ? c.giantGrab
                ? `A giant has ${c.name}`
                : `${c.name} is caught! Help them break free`
              : far > 14
                ? `${c.name} · ${Math.round(far)} m`
                : c.name
        put(
          'c' + c.id,
          p.x,
          this.feet(p) + h,
          p.z,
          down || caught ? 'is-bad' : chat ? 'is-chat' : 'is-crew',
          chat || text,
          hex(heroes[c.hero].color),
          down || caught,
        )
      }
      if (v.phase === 'space') {
        const s = (this.line.at() ?? v.ship) as unknown as Ship
        const seat = b.lock === Lock.seat,
          aim = seat ? this.w.camera.getWorldDirection(new T.Vector3()) : undefined
        for (const q of this.battle.marks(aim, this.w.camera.position, seat))
          put(q.key, q.at.x, q.at.y, q.at.z, q.cls, q.text, q.color, q.edge)
        for (const [id, g] of this.stars.worlds) {
          const p = place(id)!,
            far = gapTo(s, p),
            goal = v.ship.dest === id
          if (!pilot && !goal) continue
          g.getWorldPosition(tmp)
          put(
            'w' + id,
            tmp.x,
            tmp.y + p.size * 0.9,
            tmp.z,
            goal ? 'is-goal' : 'is-world',
            `${p.name} · ${Math.max(0, Math.round(far - reach(p)))} km`,
            goal ? '#ffd85c' : p.kind === 'fuel' ? '#ffb45a' : p.kind === 'danger' ? '#ff8f7a' : '#7de8ff',
            goal,
          )
        }
        const near =
          [...this.stars.worlds.keys()].find((id) => gapTo(v.ship, place(id)!) < reach(place(id)!)) ?? ''
        this.set({ near })
      } else if (v.phase === 'ground' || v.phase === 'launch') {
        if (zone === 'ground' && v.phase === 'ground') {
          const helm = this.plan.seats[0].at
          if (this.aboard(b) && Math.hypot(b.x - helm[0], b.z - helm[1]) > 3.2)
            put('cockpit', helm[0], deck + 1.8, helm[1], 'is-world', 'Cockpit · Leave', '#7de8ff')
          if (!this.aboard(b) && !v.rampOpen && Math.hypot(b.x, b.z - 8) < 12)
            put('release', -1.95, 2.15, 7.95, 'is-goal', 'Open ship door', '#ffd85c')
        }
        if (zone === 'ground' && !this.aboard(b)) {
          const far = Math.hypot(b.x, b.z - 10)
          if (far > 9 || v.phase === 'launch')
            put(
              'ship',
              0,
              deck + 5 + this.shipY,
              0,
              v.phase === 'launch' ? 'is-bad' : 'is-goal',
              `Ship · ${Math.round(far)} m`,
              '#7de8ff',
              true,
            )
        }
        if (zone === 'ground' && !this.aboard(b))
          for (const [i, g] of this.level.gates.entries())
            put(
              'g' + i,
              g.out.x,
              g.out.y + (i ? 4.4 : 7.4),
              g.out.z,
              'is-world',
              `${g.name} · ${Math.round(d(g.out))} m`,
              '#ffd85c',
              !i,
            )
        if (zone === 'ground')
          for (const s of this.level.spots)
            if (['sell', 'yard', 'store'].includes(s.id))
              put(
                's' + s.id,
                s.x,
                2.7,
                s.z + (s.id === 'sell' ? 1 : 0),
                'is-world',
                s.id === 'sell' ? 'Appraiser' : s.id === 'yard' ? 'Shipyard' : 'Supplies',
                '#ffd85c',
              )
        for (const q of this.loot.values())
          if (
            (q.kind === 'bounty' || q.kind === 'tag') &&
            !this.aboard(q) &&
            isInside(q.x) === (zone === 'inside') &&
            d(q) < 26
          )
            put(
              'l' + q.mesh.id,
              q.x,
              this.feet(q) + 1,
              q.z,
              'is-goal',
              q.kind === 'bounty' ? 'Bounty' : 'Crew tag',
              '#ffd85c',
            )
      }
      this.pings = this.pings.filter((p) => p.until > now)
      this.pings.forEach(
        (p, i) =>
          isInside(p.x) === (zone === 'inside') &&
          put(
            'p' + i,
            p.x,
            p.y + 0.4 + (this.aboard(p) ? this.shipY : this.worldY),
            p.z,
            'is-ping',
            p.name,
            hex(p.color),
            true,
          ),
      )
      // Interaction prompt.
      const o =
        this.ui.panel || b.lock === Lock.down
          ? undefined
          : choose(
              {
                phase: v.phase,
                level: this.level,
                ship: v.ship,
                ore: v.ore,
                searched: v.searched,
                outage: !v.power || v.dark.length > 0,
                raid: !!v.raid,
                gunner: (post, id) =>
                  v.crew.find((c) => c.lock === Lock.seat && c.post === post && c.id !== id && !c.bot)
                    ?.name ?? '',
                loot: (v.items as [number, string, number, number, number][]).map(([id, kind, x, y, z]) => ({
                  id,
                  kind,
                  x,
                  y,
                  z,
                })),
                people: v.crew.map((c) => ({
                  id: c.id,
                  name: c.name,
                  hero: c.hero,
                  lock: c.lock,
                  recovery: c.recovery,
                  dragging: c.dragging,
                  x: c.x,
                  y: c.y,
                  z: c.z,
                })),
                helmFree: (id) => {
                  const pilot = v.crew.find((c) => c.id === v.ship.pilot)
                  if (pilot && pilot.id !== id) return pilot.name + ' is flying'
                  return id === v.captain || id === v.ship.helm
                    ? ''
                    : 'Ask ' +
                        (v.crew.find((c) => c.id === v.captain)?.name ?? 'the captain') +
                        ' for the helm'
                },
              },
              this.id,
              b,
            )
      if (o?.id !== this.ui.option?.id || o?.label !== this.ui.option?.label) this.set({ option: o })
      if (this.prompt)
        this.prompt.style.setProperty(
          '--f',
          String(o?.hold && v.me?.hold === o.id ? Math.min(1, v.me.held / o.hold) : 0),
        )
    }
    for (const [k, el] of this.tags)
      if (!alive.has(k)) {
        el.remove()
        this.tags.delete(k)
      }
  }

  // ---- Sound ----
  private audio(dt: number, v: View, b?: Body) {
    const a = this.w.audio,
      zone = this.ui.zone,
      out = this.wall && zone === 'ground' ? moods[this.wall.biome] : undefined,
      cabin = this.ui.watch ? this.aboard(this.w.camera.position) : !!b && this.aboard(b)
    const s = v.ship
    // Nothing plays inside a facility. Every step, shot and voice rings through the corridors instead.
    const floor =
      this.wall?.rooms[roomAt(this.wall, this.w.camera.position.x, this.w.camera.position.z)]?.level ?? 1
    a.hall = zone === 'inside' ? Math.min(1, 0.55 + floor * 0.11) : 0
    a.loop('ship', 'hum', { gain: zone === 'inside' ? 0 : cabin || v.phase === 'space' ? 0.16 : 0, freq: 55 })
    const burn =
      v.phase === 'landing'
        ? 0.6
        : v.phase === 'launch'
          ? 0.3 + 0.5 * (1 - v.left / rules.launch)
          : v.phase === 'space'
            ? 0.06 + s.throttle * 0.2 + (s.boost ? 0.25 : 0)
            : 0
    a.loop('jets', 'rocket', {
      gain: zone === 'inside' ? 0 : burn,
      freq: 60 + s.throttle * 30 + (s.boost ? 25 : 0),
    })
    for (const k of ['rain', 'wind', 'fire', 'hum'] as const)
      a.loop('air' + k, k, {
        gain:
          out?.loop === k && this.wall!.biome !== 'market' && this.wall!.biome !== 'moon'
            ? weatherGain[k] * (cabin ? 0.3 : 1)
            : 0,
        freq: k === 'hum' ? 82 : 60,
      })
    const wind = gust(v.t)
    a.loop('breeze', 'wind', {
      gain: out && out.air !== 'none' && !cabin && v.phase === 'ground' ? 0.036 + 0.088 * wind : 0,
      freq: 49 + wind * 26,
    })
    a.loop('cable', 'electric', { gain: v.raid?.clamp ? 0.2 : 0, freq: 70 })
    const scared = v.me?.dread ?? 0
    this.dread.update(
      dt,
      performance.now() / 1000,
      v.phase === 'ground' && !cabin && !v.over && this.me!.lock < Lock.dead ? scared : 0,
      zone === 'inside',
      this.w.camera.position,
      this.yaw,
      !!b && Math.hypot(b.vx, b.vz) > 1,
    )
    const next = expeditionMusic(v, zone, cabin)
    if (next !== this.songKey) {
      this.songKey = next
      a.music(next, next === 'wastes' ? 0.68 : next === 'battle' ? 0.75 : 0.9)
    }
    a.intensity = next === 'battle' ? 0.9 : next === 'party' ? 0.8 : 0.4
  }
  private lastSun = -1
  close() {
    window.removeEventListener('keydown', this.panelKey, true)
    this.giants.close()
    this.exterior.close()
    this.battle.close()
    for (const r of this.lineup.values()) free(r.root)
    for (const r of this.pins) free(r)
    dropModels()
    delete (window as unknown as { __gk?: Game }).__gk
  }
}
const read = (k: string, d: number, a: number, b: number) => {
  const v = Number(localStorage.getItem(k) ?? d)
  return Number.isFinite(v) ? clampTo(v, a, b) : d
}
export const sens = () => read('gk-sens', 1, 0.2, 3)
export const fovChoice = () => read('gk-fov', 74, 60, 95)
export { mobKinds }
