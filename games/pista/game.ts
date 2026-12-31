// Runs the 3D side: picks the scene for the current phase, feeds cars, camera, sound and the live numbers of the HUD.
import * as T from 'three'
import { label } from '../common/fx'
import type { World } from '../common/stage'
import { Actor } from './actor'
import { clamp, specOf, type Car } from './car'
import { compile, type Course } from './course'
import { Driver, views } from './drive'
import { Editor } from './edit'
import { Land } from './land'
import { Bag, drum, pose, slab } from './mesh'
import { carKeys, lapText, medalNames, type CarSnap, type Event, type SeatView, type View } from './net'
import { progress, type Body } from './physics'
import { ghostStep } from './save'
import { Studio } from './studio'
import { spot, type TrackData } from './track'
import { dataOf, stages } from './tracks'

export type Tone = 'good' | 'bad' | 'info'
export type Note =
  | { kind: 'feed'; text: string; tone?: Tone }
  | { kind: 'big'; text: string; sub?: string; tone?: 'good' | 'bad' | 'accent' }
  | { kind: 'split'; text: string; tone: Tone }
export const live = {
  speed: 0,
  gear: '',
  rpm: 0,
  boost: 0,
  burst: false,
  place: 1,
  count: 1,
  lap: 0,
  laps: 0,
  time: 0,
  best: 0,
  hold: 0,
  drift: 0,
  banked: 0,
  out: false,
  wrong: false,
  scene: '' as Scene | '',
  view: 0,
  cars: [] as { id: string; x: number; z: number; color: number; me: boolean }[],
  order: [] as { id: string; prog: number; done: boolean }[],
  hit: 0,
}
export type Scene = 'studio' | 'drive' | 'race' | 'watch' | 'photo' | 'podium' | 'edit' | 'build'
type Shot = { t: number; list: CarSnap[] }
const flash = new T.Color(1, 1, 1)
// Width of a name tag compared to its height
export const wide = (s: T.Sprite) => (s.material.map!.image as HTMLCanvasElement).width / 84
export class Show {
  land: Land
  studio: Studio
  editor: Editor
  driver?: Driver
  actors = new Map<string, Actor>()
  scene: Scene = 'studio'
  course?: Course
  shown = ''
  private tracks = new Map<string, { rev: number; data: TrackData; old: Map<number, TrackData> }>()
  private names = new Map<string, T.Sprite>()
  private ghosts: { actor: Actor; ghost: number[]; name: string }[] = []
  private ghostList: Extract<Event, { type: 'ghosts' }>['list'] = []
  private ghostSkin = new T.MeshStandardMaterial({
    color: 0x9fe8ff,
    transparent: true,
    opacity: 0.32,
    roughness: 0.3,
    emissive: 0x2b9fc9,
    emissiveIntensity: 0.5,
    depthWrite: false,
  })
  private me?: { body: Body; ack: number; run: number; track: string; rev: number; at: number }
  private tape: Shot[] = []
  private photo?: { at: number; shots: Shot[]; line: number }
  private photoAt = 0
  private stand?: T.Group
  private standKey = ''
  private lamp = -1
  private song = ''
  private heat = 0.3
  private cheer = 0.25
  private splits: number[] = []
  private bestSplits = new Map<string, number[]>()
  private gate = -1
  private driftPeak = 0
  private bigHit = 0
  private lastLap = 0
  private asked = 0
  private listeners = new Set<(n: Note) => void>()
  private watchers = new Set<() => void>()
  version = 0
  panels = { left: 330, right: 290 }
  finished?: { place: number; time: number }
  constructor(readonly w: World) {
    this.land = new Land(w)
    this.studio = new Studio(w, this.land.finishes, this.seat?.car ?? this.view.seats[0]?.car)
    this.editor = new Editor(this)
    w.padMap = [
      'Space',
      '',
      'ShiftLeft',
      'KeyR',
      'KeyQ',
      'KeyE',
      '',
      '',
      'KeyC',
      'Enter',
      '',
      'KeyB',
      'ArrowUp',
      'ArrowDown',
      '',
      '',
    ]
    w.onKey = (k) => this.key(k)
    w.onWheel = (d) => (this.scene === 'studio' ? this.studio.wheel(d) : this.editor.wheel(d))
    let grab: [number, number] | undefined
    w.onPointer = (x, y, phase, button) => {
      if (this.scene === 'edit' || this.scene === 'build') return this.editor.pointer(x, y, phase, button)
      if (phase === 'down') grab = [x, y]
      else if (phase === 'move' && grab) {
        if (this.scene === 'studio') this.studio.drag(x - grab[0], y - grab[1])
        grab = [x, y]
      } else grab = undefined
    }
    w.onLook = (dx, dy) => {
      if (this.scene === 'studio') this.studio.drag(dx / 500, -dy / 400)
      else this.editor.look(dx, dy)
    }
    w.focus = new T.Vector3()
    w.shadowRadius = 60
    w.send({ type: 'sync' })
    // Everything the outdoor scene needs is compiled now, behind the loading screen.
    this.land.set(compile(dataOf(stages[0])), this.owner)
    w.renderer.compile(w.scene, w.camera)
  }
  get view() {
    return this.w.props.state as View
  }
  get id() {
    return this.w.id
  }
  get seat(): SeatView | undefined {
    return this.view.seats.find((s) => s.id === this.id)
  }
  // Plain observers for React
  hear(fn: (n: Note) => void) {
    this.listeners.add(fn)
    return () => void this.listeners.delete(fn)
  }
  watch = (fn: () => void) => {
    this.watchers.add(fn)
    return () => void this.watchers.delete(fn)
  }
  touch() {
    this.version++
    this.watchers.forEach((f) => f())
  }
  say(n: Note) {
    this.listeners.forEach((f) => f(n))
  }
  owner = (id: string) => this.view.seats.find((s) => s.id === id)?.color
  dataOf(id: string) {
    return this.tracks.get(id)
  }
  // Server messages
  event(raw: unknown) {
    const e = raw as Event,
      { w } = this
    if (!e || typeof e !== 'object') return
    const name = (id: string) => this.view.seats.find((s) => s.id === id)?.name ?? 'Someone'
    if (e.type === 'cars') this.cars(e.t, e.list)
    else if (e.type === 'me') {
      this.me = { ...e, at: performance.now() }
    } else if (e.type === 'track') {
      const t = this.tracks.get(e.id) ?? { rev: 0, data: e.data, old: new Map() }
      t.rev = e.rev
      t.data = e.data
      t.old.set(e.rev, e.data)
      if (t.old.size > 60) t.old.delete(t.old.keys().next().value!)
      this.tracks.set(e.id, t)
      if (e.id === 'draft' || e.id === 'party') this.editor.changed(e.id, e.data)
      this.touch()
    } else if (e.type === 'ghosts') {
      this.ghostList = e.list
      this.raise()
      this.touch()
    } else if (e.type === 'lap') {
      if (e.id === this.id) {
        const best = e.best ? 'Best lap' : 'Lap time'
        this.say({
          kind: 'big',
          text: lapText(e.time),
          sub: e.medal ? `${medalNames[e.medal]} medal` : best,
          tone: e.medal || e.record ? 'good' : 'accent',
        })
        w.audio.play(e.record || e.medal > 2 ? 'success' : 'star')
        if (e.record) {
          this.say({ kind: 'feed', text: 'New personal record', tone: 'good' })
          this.burst()
        }
        this.cheer = 1
      } else if (e.record)
        this.say({ kind: 'feed', text: `${name(e.id)} set ${lapText(e.time)}`, tone: 'info' })
    } else if (e.type === 'done') {
      if (e.id === this.id) {
        this.finished = { place: e.place, time: e.time }
        w.audio.play('cheer', { gain: 0.8 })
        w.audio.play(e.place === 1 ? 'success' : 'star')
        this.burst()
      } else
        this.say({
          kind: 'feed',
          text: `${name(e.id)} finished ${['', '1st', '2nd', '3rd'][e.place] ?? e.place + 'th'}`,
          tone: 'info',
        })
      if (e.place === 1) this.photoAt = performance.now()
      this.cheer = 1.2
    } else if (e.type === 'bump') {
      const a = this.actors.get(e.a)
      if (a?.root.visible) {
        const mine = e.a === this.id || e.b === this.id,
          hard = clamp(e.v / 14, 0.1, 1)
        w.sfx(e.v > 6 ? 'crash' : 'bump', a.look, { gain: hard, range: 70 })
        w.fx.burst('sparks', a.look.x, a.look.y + 0.3, a.look.z, { n: Math.round(8 + hard * 18) })
        if (mine) w.shake(0.12 + hard * 0.35)
      }
    } else if (e.type === 'near') {
      this.say({ kind: 'split', text: 'Close pass', tone: 'good' })
      w.audio.play('whoosh', { gain: 0.7 })
    } else if (e.type === 'trap') {
      if (e.by === this.id) {
        this.say({ kind: 'feed', text: `Your trap caught ${name(e.id)}  +1`, tone: 'good' })
        w.audio.play('coin')
      } else if (e.id === this.id)
        this.say({ kind: 'feed', text: `Caught by ${name(e.by)}'s trap`, tone: 'bad' })
    } else if (e.type === 'kit') this.editor.placed(e.by, e.kit)
    else if (e.type === 'horn') this.horn(e.id)
    else if (e.type === 'cursor') this.editor.cursor(e.c)
    else if (e.type === 'warn') {
      this.say({ kind: 'feed', text: e.text, tone: 'bad' })
      w.audio.play('error')
      this.editor.refused()
    } else if (e.type === 'info') this.say({ kind: 'feed', text: e.text, tone: 'info' })
  }
  private horn(id: string) {
    const s = this.view.seats.find((q) => q.id === id),
      a = this.actors.get(id)
    if (s) this.honk(s.car.horn, a && this.scene !== 'studio' ? a.look : undefined)
  }
  honk(n: number, at?: { x: number; y: number; z: number }) {
    const { w } = this,
      [name, rate, times] = (
        [
          ['notify', 0.62, 2],
          ['pop', 0.7, 3],
          ['alarm', 0.34, 1],
          ['plop', 0.9, 3],
          ['powerup', 0.8, 1],
          ['servo', 1.8, 3],
        ] as const
      )[n]
    for (let i = 0; i < times; i++)
      window.setTimeout(
        () =>
          at
            ? w.sfx(name, at, { rate: rate * (1 + (i % 2) * 0.12), gain: 1.3, range: 110 })
            : w.audio.play(name, { rate, gap: 0 }),
        i * 130,
      )
  }
  private cars(t: number, list: number[][]) {
    const now = performance.now(),
      snaps = list.map((a) => Object.fromEntries(carKeys.map((k, i) => [k, a[i]])) as CarSnap)
    for (const s of snaps) {
      const seat = this.view.seats.find((q) => q.n === s.n)
      if (!seat) continue
      let a = this.actors.get(seat.id)
      if (!a)
        this.actors.set(
          seat.id,
          (a = new Actor(this.w, this.land.finishes, seat.id, seat.car, this.land.group)),
        )
      a.receive(s, now)
    }
    this.tape.push({ t: now, list: snaps })
    if (this.tape.length > 170) this.tape.shift()
    if (this.photoAt && now - this.photoAt > 900) {
      this.photo = { at: this.photoAt, shots: this.tape.filter((q) => q.t > this.photoAt - 1500), line: t }
      this.photoAt = 0
    }
  }
  // Scene selection
  private pick(v: View): Scene {
    const s = this.seat
    if (v.phase === 'shop')
      return !s || s.where === 'garage' ? 'studio' : s.where === 'edit' ? 'edit' : 'drive'
    if (v.phase === 'build') return 'build'
    if (v.phase === 'photo') return this.photo ? 'photo' : 'watch'
    if (v.phase === 'race') return s?.where === 'race' ? 'race' : 'watch'
    return 'podium'
  }
  private wanted(v: View): { id: string; rev?: number } | undefined {
    if (this.scene === 'edit') return { id: 'draft' }
    if (this.scene === 'build') return { id: 'party' }
    if (this.scene === 'drive')
      return this.me && this.me.track === this.seat?.track
        ? { id: this.me.track, rev: this.me.rev }
        : undefined
    if (this.scene === 'studio') return
    return { id: v.stage, rev: v.revs[v.stage] }
  }
  // Compiles and shows a course when it differs from the one on screen.
  private load(id: string, rev?: number) {
    const t = this.tracks.get(id),
      need = rev ?? t?.rev,
      key = id + '/' + need
    if (this.shown === key) return true
    const data = need !== undefined ? t?.old.get(need) : undefined
    if (!data) {
      const now = performance.now()
      if (now - this.asked > 700) {
        this.asked = now
        this.w.send({ type: 'peek', track: id })
      }
      return false
    }
    this.course = compile(data)
    this.land.set(this.course, this.owner)
    this.land.mood(this.course.data.theme)
    this.shown = key
    if (this.driver) this.driver.course = this.course
    this.touch()
    return true
  }
  private enter(scene: Scene) {
    const { w } = this,
      before = this.scene
    this.scene = scene
    const indoor = scene === 'studio'
    this.studio.group.visible = indoor
    this.land.group.visible = !indoor
    w.fx.clear()
    w.audio.hush()
    w.look.rush = w.look.fade = w.look.hurt = 0
    if (indoor) {
      this.studio.mood()
      w.shadowRadius = 17
      w.focus!.set(0, 0, -3)
      this.studio.focus('home')
    } else {
      w.shadowRadius = 62
      w.camera.clearViewOffset()
      w.scene.environmentIntensity = 0.55
      if (this.course) this.land.mood(this.course.data.theme)
    }
    if (scene === 'edit' || scene === 'build') this.editor.enter(scene)
    else if (before === 'edit' || before === 'build') this.editor.leave()
    if (scene !== 'race' && scene !== 'drive') this.driver = undefined
    if (scene === 'race' || scene === 'drive') {
      this.finished = undefined
      this.photo = undefined
      this.splits = []
      this.gate = -1
      this.lamp = -1
      this.lastLap = 0
      this.driftPeak = 0
    }
    if (scene === 'drive' || scene === 'race') this.raise()
    this.touch()
  }
  update(dt: number, t: number) {
    const v = this.view,
      { w } = this,
      next = this.pick(v)
    if (next !== this.scene || !live.scene) this.enter(next)
    live.scene = this.scene
    const want = this.wanted(v)
    let ready = true
    if (want)
      ready =
        this.scene === 'edit' || this.scene === 'build'
          ? this.editor.ready(() => this.load(want.id))
          : this.load(want.id, want.rev)
    this.sounds()
    this.cheer += (0.2 - this.cheer) * Math.min(1, dt * 0.45)
    if (this.scene === 'studio') {
      const s = this.seat
      if (s) this.studio.dress(this.draft ?? s.car)
      this.studio.guests(v.seats.filter((o) => !o.bot && o.id !== this.id).slice(0, 5))
      this.studio.update(dt, t, this.panels)
      for (const a of this.actors.values()) a.root.visible = false
      return
    }
    if (!ready || !this.course) {
      w.look.fade = 1
      return
    }
    w.look.fade += (0 - w.look.fade) * Math.min(1, dt * 6)
    this.crew(v, dt, t)
    const me = this.actors.get(this.id)
    if (this.scene === 'race' || this.scene === 'drive') this.drive(v, dt, t, me)
    else if (this.scene === 'watch') this.spectate(dt)
    else if (this.scene === 'photo') this.replay(v, dt)
    else if (this.scene === 'podium') this.ceremony(v, dt, t)
    else this.editor.update(dt, t)
    const hot = this.scene === 'podium' ? this.stand?.position : (me?.look ?? this.lead()?.look)
    this.land.update(t, hot, this.cheer)
    this.land.road.update(this.clock(), t)
  }
  private clock() {
    const b = this.driver?.body
    if (b) return Math.max(0, b.clock)
    return (performance.now() / 1000) * 60
  }
  private lead() {
    const s = [...(live.order ?? [])][0]
    return s ? this.actors.get(s.id) : undefined
  }
  // Which cars belong on this track, their motion and their name tags
  private crew(v: View, dt: number, t: number) {
    const now = performance.now(),
      at = this.shown.split('/')[0]
    const lead = clamp((this.w.props.ping || 30) / 2000 + 0.02, 0.02, 0.12)
    for (const [id, a] of this.actors) {
      const s = v.seats.find((q) => q.id === id)
      if (!s) {
        a.dispose()
        this.actors.delete(id)
        this.names.get(id)?.removeFromParent()
        this.names.delete(id)
        continue
      }
      a.dress(s.car)
      if (this.scene === 'photo' || this.scene === 'podium') continue
      const active =
        (s.where === 'race' || s.where === 'drive') && s.track === at && !!a.fresh && now - a.fresh.t < 1200
      a.root.visible = active
      if (!active) {
        a.silence()
        a.erase()
        this.tag(id, s, false)
        continue
      }
      if (id !== this.id || !this.driver) {
        a.follow(now, dt, id === this.id ? 0 : lead)
        a.draw(dt, t)
        a.effects(dt, t, this.course)
        a.voice(false, 1)
        this.tag(id, s, id !== this.id && this.scene !== 'edit')
      }
    }
  }
  private tag(id: string, s: SeatView, on: boolean) {
    let n = this.names.get(id)
    if (!on) {
      if (n) n.visible = false
      return
    }
    if (!n) {
      n = label(s.name, {
        size: 0.62,
        color: '#fffaf0',
        plate: '#' + s.color.toString(16).padStart(6, '0') + 'dd',
        stroke: '',
      })
      this.w.scene.add(n)
      this.names.set(id, n)
    }
    const a = this.actors.get(id)!,
      d = this.w.camera.position.distanceTo(a.root.position)
    n.visible = a.root.visible && d > 5 && d < 130
    n.position.copy(a.root.position)
    n.position.y += a.tall + 0.95
    const k = clamp(d / 22, 0.8, 3)
    n.scale.set(0.62 * k * wide(n), 0.62 * k, 1)
  }
  private drive(v: View, dt: number, t: number, actor?: Actor) {
    const { w, me } = this
    if (!actor || !me || !this.course) return
    if (!this.driver) this.driver = new Driver(w, actor, this.course)
    const d = this.driver
    if (me.at) {
      if (me.run !== d.run) {
        this.gate = -1
        this.splits = []
        this.finished = undefined
        this.driftPeak = 0
      }
      d.confirm(me.body, me.ack, me.run)
      me.at = 0
    }
    d.near([...this.actors.values()].filter((a) => a.root.visible))
    const hit0 = d.state?.hit ?? 0
    const b = d.update(dt, !w.props.paused && !this.finished)
    if (!b) return
    actor.draw(dt, t)
    actor.effects(dt, t, this.course)
    actor.voice(true, 1)
    const hold = b.hold
    // Opening flight over the grid, then the usual camera
    if (hold > 185) this.flight(b, 1 - (hold - 185) / 145)
    else if (this.finished) this.orbit(actor, t, 0.35)
    else d.camera(dt, !!w.key('KeyB', 'Mouse1'))
    w.focus!.set(actor.look.x, actor.look.y, actor.look.z).addScaledVector(
      w.camera.getWorldDirection(new T.Vector3()).setY(0).normalize(),
      30,
    )
    if (this.scene === 'race') this.lights(hold)
    else this.land.road.lights(b.clock < 60 ? 5 : 0)
    // Impacts felt in the prediction
    const hit = d.state?.hit ?? 0
    if (hit > 2.2 && hit !== hit0 && t - this.bigHit > 0.12) {
      this.bigHit = t
      const k = clamp(hit / 16, 0.12, 1)
      w.shake(k * 0.7)
      w.audio.play(hit > 9 ? 'crash' : 'bump', { gain: 0.3 + k * 0.7 })
      w.look.aberration = 0
      const p = actor.look
      w.fx.burst('sparks', p.x, p.y, p.z, { n: Math.round(6 + k * 20) })
    }
    w.look.hurt = 0
    w.look.fade = b.out > 0 ? clamp(1 - b.out / 14, 0, 1) : w.look.fade
    this.score(b)
    const n = this.course.gates.length
    if (b.gate !== this.gate) {
      if (this.gate >= 0 && n) this.pass(b, v)
      this.gate = b.gate
    }
    live.speed = actor.speed * 3.6
    live.gear = b.gear < 0 ? 'R' : actor.spec.cvt ? 'D' : String(b.gear + 1)
    live.rpm = b.rpm / actor.spec.redline
    live.boost = b.boost / 100
    live.burst = !!b.burst
    live.lap = Math.max(1, b.lap)
    live.laps = this.scene === 'race' ? v.laps : 0
    live.time = b.lap ? Math.max(0, b.clock - b.lapAt) / 60 : 0
    live.best = b.best
    live.hold = hold
    live.out = b.out > 0
    live.view = d.view
    live.hit = hit
    const s = this.course.way[b.at],
      x = actor.look
    live.wrong = !!s && actor.speed > 6 && x.vx * s.tx + x.vz * s.tz < -actor.speed * 0.5 && !this.finished
    this.order(v, b)
    this.haunt(b, dt, t)
    this.heat +=
      (clamp(
        0.35 +
          actor.speed / 130 +
          (live.place < 3 ? 0.15 : 0) +
          (live.laps && live.lap >= live.laps ? 0.25 : 0),
        0,
        1,
      ) -
        this.heat) *
      Math.min(1, dt * 0.6)
    w.audio.intensity = hold > 0 ? 0.2 : this.heat
  }
  private lights(hold: number) {
    const n = hold <= 0 ? 5 : hold > 180 ? 0 : hold > 135 ? 1 : hold > 90 ? 2 : hold > 45 ? 3 : 4
    if (n === this.lamp) return
    this.land.road.lights(n)
    if (this.lamp >= 0 && n) this.w.audio.play(n === 5 ? 'go' : 'beep')
    if (n === 5) this.cheer = 1
    this.lamp = n
  }
  private pass(b: Body, v: View) {
    const id = this.shown,
      mine = this.bestSplits.get(id)
    if (b.lap !== this.lastLap) {
      // A finished lap keeps its splits when it is the best one so far.
      if (this.lastLap > 0 && b.last && b.last <= (b.best || 1e9))
        this.bestSplits.set(id, [...this.splits, b.last])
      if (v.laps && this.scene === 'race' && b.lap === v.laps && v.laps > 1) {
        this.say({ kind: 'big', text: 'Final lap', tone: 'accent' })
        this.w.audio.play('bell')
      }
      this.splits = []
      this.lastLap = b.lap
      return
    }
    this.w.audio.play('tick', { gain: 1.4 })
    const n = this.splits.push(b.split) - 1,
      old = mine?.[n]
    if (old)
      this.say({
        kind: 'split',
        text: `${b.split < old ? '−' : '+'}${Math.abs(b.split - old).toFixed(2)}`,
        tone: b.split < old ? 'good' : 'bad',
      })
  }
  private score(b: Body) {
    live.drift = b.drift > 25 ? b.drift : 0
    if (b.drift > this.driftPeak) this.driftPeak = b.drift
    else if (this.driftPeak > 60 && b.drift < this.driftPeak * 0.35) {
      live.banked = Math.round(this.driftPeak)
      if (this.driftPeak > 160) {
        this.say({
          kind: 'split',
          text: `${this.driftPeak > 420 ? 'Insane drift' : this.driftPeak > 260 ? 'Great drift' : 'Drift'} ${Math.round(this.driftPeak)}`,
          tone: 'good',
        })
        this.w.audio.play('coin', { gain: 0.6 })
        this.cheer = Math.max(this.cheer, 0.8)
      }
      this.driftPeak = 0
    }
    if (!b.drift) this.driftPeak = 0
  }
  private order(v: View, mine?: Body) {
    const at = this.shown.split('/')[0],
      list = v.seats.filter(
        (s) => (s.where === 'race' || s.where === 'drive') && s.track === at && this.actors.get(s.id)?.fresh,
      )
    live.order = list
      .map((s) => ({
        id: s.id,
        prog:
          s.id === this.id && mine && this.course && !this.finished
            ? progress(mine, this.course)
            : this.actors.get(s.id)!.fresh!.s.prog,
        done: this.actors.get(s.id)!.look.done,
      }))
      .sort((a, b) => b.prog - a.prog)
    live.place = Math.max(1, live.order.findIndex((o) => o.id === this.id) + 1)
    live.count = live.order.length
    live.cars = list.map((s) => {
      const { look } = this.actors.get(s.id)!
      return { id: s.id, x: look.x, z: look.z, color: s.color, me: s.id === this.id }
    })
  }
  // Ghost cars of the best laps
  private raise() {
    this.ghosts.forEach((g) => g.actor.dispose())
    this.ghosts = []
    if (this.scene !== 'drive') return
    const mine = this.ghostList.find((g) => g.uid === this.id),
      rest = this.ghostList.filter((g) => g !== mine)
    for (const g of [mine, ...rest].slice(0, 3)) {
      if (!g?.ghost.length) continue
      const actor = new Actor(this.w, this.land.finishes, 'ghost' + g.uid, g.car, this.land.group)
      actor.root.traverse((n) => {
        if (!(n instanceof T.Mesh)) return
        n.material = this.ghostSkin
        n.castShadow = n.receiveShadow = false
        n.renderOrder = 8
      })
      this.ghosts.push({ actor, ghost: g.ghost, name: g.name })
    }
  }
  private haunt(b: Body, dt: number, t: number) {
    const f = (b.clock - b.lapAt) / 6
    for (const { actor, ghost } of this.ghosts) {
      const n = ghost.length / ghostStep,
        i = Math.floor(f)
      const on = b.lap > 0 && i >= 0 && i < n - 1
      actor.root.visible = on
      if (!on) continue
      const p = (k: number, j: number) => ghost[k * ghostStep + j],
        o = actor.look,
        u = f - i
      o.vx = ((p(i + 1, 0) - p(i, 0)) / 100) * 10
      o.vz = ((p(i + 1, 2) - p(i, 2)) / 100) * 10
      o.x = (p(i, 0) + (p(i + 1, 0) - p(i, 0)) * u) / 100
      o.y = (p(i, 1) + (p(i + 1, 1) - p(i, 1)) * u) / 100
      o.z = (p(i, 2) + (p(i + 1, 2) - p(i, 2)) * u) / 100
      qa.set(p(i, 3), p(i, 4), p(i, 5), p(i, 6))
        .normalize()
        .slerp(qb.set(p(i + 1, 3), p(i + 1, 4), p(i + 1, 5), p(i + 1, 6)).normalize(), u)
      o.qx = qa.x
      o.qy = qa.y
      o.qz = qa.z
      o.qw = qa.w
      o.spin = Math.hypot(o.vx, o.vz) / actor.model.radius
      o.c = [0.1, 0.1, 0.1, 0.1]
      actor.draw(dt, t)
      actor.root.visible = Math.hypot(o.x - b.x, o.z - b.z) > 3
    }
  }
  // Cameras that are not in the car
  private flight(b: Body, f: number) {
    const cam = this.w.camera,
      yaw = b.gd,
      e = f * f * (3 - 2 * f),
      start = this.course!.pieces.find((p) => p.kind.start)
    if (!start) return
    const c = spot(start, 18, 0),
      a = yaw + Math.PI * (1.15 - e * 1.15) + 0.5,
      r = 34 - e * 14
    cam.up.set(0, 1, 0)
    cam.position.set(c.x + Math.sin(a) * r, c.y + 15 - e * 10.5, c.z + Math.cos(a) * r)
    cam.lookAt(c.x, c.y + 1.4, c.z)
    cam.fov = 52
    cam.updateProjectionMatrix()
    this.w.look.rush = 0
    this.driver?.cut()
  }
  private orbit(a: Actor, t: number, speed: number) {
    const cam = this.w.camera,
      o = a.look,
      yaw = t * speed
    cam.up.set(0, 1, 0)
    cam.position.lerp(vec.set(o.x + Math.sin(yaw) * 9, o.y + 3.2, o.z + Math.cos(yaw) * 9), 0.06)
    cam.lookAt(o.x, o.y + 0.6, o.z)
    cam.fov += (50 - cam.fov) * 0.05
    cam.updateProjectionMatrix()
    this.w.look.rush = 0
  }
  private spectate(dt: number) {
    this.order(this.view)
    const a = this.lead()
    if (!a) return
    const cam = this.w.camera,
      o = a.look,
      back = vec.set(o.vx, 0, o.vz)
    if (back.lengthSq() < 4) back.set(0, 0, -1).applyQuaternion(a.root.quaternion)
    back.setY(0).normalize()
    cam.up.set(0, 1, 0)
    cam.position.lerp(
      new T.Vector3(o.x - back.x * 10 + back.z * 3, o.y + 4.4, o.z - back.z * 10 - back.x * 3),
      1 - Math.exp(-dt * 3),
    )
    cam.lookAt(o.x, o.y + 0.8, o.z)
    cam.fov = 56
    cam.updateProjectionMatrix()
    this.w.focus!.set(o.x, o.y, o.z)
    this.lights(a.fresh?.s.hold ?? 0)
  }
  // Slow-motion replay of the finish line
  private slow = 0
  private replay(v: View, dt: number) {
    const p = this.photo!,
      { w } = this,
      before = this.slow
    const from = p.shots[0]?.t ?? 0,
      line = p.at - from
    if (!this.replaying) {
      this.replaying = true
      this.slow = Math.max(0, line - 900)
    }
    const near = Math.abs(this.slow - line)
    this.slow += dt * 1000 * (near < 260 ? 0.14 : 0.62)
    let i = p.shots.length - 1
    while (i > 0 && p.shots[i].t - from > this.slow) i--
    const a = p.shots[i],
      b = p.shots[Math.min(p.shots.length - 1, i + 1)],
      f = clamp((this.slow - (a.t - from)) / Math.max(1, b.t - a.t), 0, 1)
    for (const [id, actor] of this.actors) {
      const n = v.seats.find((s) => s.id === id)?.n,
        x = a.list.find((s) => s.n === n),
        y = b.list.find((s) => s.n === n)
      actor.root.visible = !!x
      const tag = this.names.get(id)
      if (tag) tag.visible = false
      actor.silence()
      if (!x || !y) continue
      const o = actor.look
      o.x = x.x + (y.x - x.x) * f
      o.y = x.y + (y.y - x.y) * f
      o.z = x.z + (y.z - x.z) * f
      qa.set(x.qx, x.qy, x.qz, x.qw)
        .normalize()
        .slerp(qb.set(y.qx, y.qy, y.qz, y.qw).normalize(), f)
      o.qx = qa.x
      o.qy = qa.y
      o.qz = qa.z
      o.qw = qa.w
      o.spin = x.spin * 0.2
      o.safe = false
      actor.draw(dt, 0)
    }
    if (before < line && this.slow >= line) {
      w.look.flash.copy(flash)
      w.look.hurt = 1
      w.audio.play('snap', { rate: 0.7 })
      w.audio.play('cheer')
      this.burst()
    } else w.look.hurt *= Math.exp(-dt * 5)
    const g = this.course!.gates[0],
      cam = w.camera
    if (!g) return
    const e = clamp(this.slow / Math.max(1, line + 600), 0, 1)
    cam.up.set(0, 1, 0)
    cam.position.set(
      g.x + g.rx * (g.half - 0.9) + g.tx * (3.6 - e * 2),
      g.y + 1.5 + e * 0.5,
      g.z + g.rz * (g.half - 0.9) + g.tz * (3.6 - e * 2),
    )
    cam.lookAt(g.x - g.tx * 1.4, g.y + 0.7, g.z - g.tz * 1.4)
    cam.fov = 50 - e * 8
    cam.updateProjectionMatrix()
    w.focus!.set(g.x, g.y, g.z)
    w.look.rush = 0
    this.cheer = 1.1
  }
  private replaying = false
  private ceremony(v: View, dt: number, t: number) {
    const { w } = this,
      start = this.course!.pieces.find((p) => p.kind.start)
    this.replaying = false
    if (!start) return
    const final = v.phase === 'final',
      ids = final ? v.seats.map((s) => s.id) : v.results.map((r) => r.id),
      key = this.shown + ids.join()
    const p = spot(start, 24, 0),
      yaw = Math.atan2(-p.tx, -p.tz)
    if (key !== this.standKey) {
      this.strike()
      this.standKey = key
      const bag = new Bag(),
        spots = [
          [0, 1.5],
          [-3.7, 1],
          [3.7, 0.65],
        ]
      spots.forEach(([x, h], i) => {
        const c = [0xffc52e, 0xc9d3de, 0xd98f4c][i]
        bag.put(slab(3.3, h, 5.6, 0.12, 2), 0xfdf6e6, pose(x, h / 2, 0))
        bag.put(slab(3.36, 0.16, 5.66, 0.06, 2), c, pose(x, h - 0.05, 0))
        bag.put(slab(1.5, h * 0.66, 0.1, 0.04), c, pose(x, h * 0.46, 2.83))
        for (let n = 0; n <= i; n++)
          bag.put(slab(0.13, h * 0.4, 0.06, 0.02), 0x23262e, pose(x + (n - i / 2) * 0.26, h * 0.46, 2.9))
      })
      for (const e of [-1, 1]) bag.put(drum(0.5, 0.6, 1.1, 18, 0.1), 0xf0452c, pose(e * 6, 0.5, 2.4))
      this.stand = new T.Group()
      const m = new T.Mesh(bag.build(), this.land.finishes.list.toy)
      m.castShadow = m.receiveShadow = true
      this.stand.add(m)
      this.stand.position.set(p.x, p.y, p.z)
      this.stand.rotation.y = yaw
      this.land.group.add(this.stand)
      w.audio.play('success')
      w.audio.play('cheer')
    }
    this.names.forEach((n) => (n.visible = false))
    for (const s of v.seats) {
      if (!this.actors.has(s.id))
        this.actors.set(s.id, new Actor(w, this.land.finishes, s.id, s.car, this.land.group))
      const a = this.actors.get(s.id)!,
        i = ids.indexOf(s.id)
      a.silence()
      a.root.visible = i >= 0 && i < 6
      if (i < 0 || i > 5) continue
      const [x, y, z] = [
        [0, 1.5, 0],
        [-3.7, 1, 0],
        [3.7, 0.65, 0],
        [-3.4, 0, -8],
        [0, 0, -8.6],
        [3.4, 0, -8],
      ][i]
      const jump = i < 3 ? Math.max(0, Math.sin(t * 5 + i * 2)) * 0.16 * (i ? 0.6 : 1) : 0
      vec.set(x, y + jump, z).applyAxisAngle(T.Object3D.DEFAULT_UP, yaw)
      a.root.position.set(p.x + vec.x, p.y + vec.y, p.z + vec.z)
      a.root.rotation.set(0, yaw + Math.PI + (i < 3 ? Math.sin(t * 0.7 + i) * 0.14 : 0), 0)
      a.model.key.rotation.z += dt * 3
      a.model.lights(false, 0)
    }
    if (Math.random() < dt * 3.2) {
      const e = Math.random() < 0.5 ? -1 : 1
      vec.set(e * 6, 1.2, 2.4).applyAxisAngle(T.Object3D.DEFAULT_UP, yaw)
      w.fx.burst('confetti', p.x + vec.x, p.y + vec.y, p.z + vec.z, { n: 34, speed: 13, spread: 0.3 })
    }
    const cam = w.camera,
      a = yaw + Math.sin(t * 0.22) * 0.55
    cam.up.set(0, 1, 0)
    cam.position.set(p.x + Math.sin(a) * 14.5, p.y + 4.1, p.z + Math.cos(a) * 14.5)
    vec.set(-3.4, 1.35, 0).applyAxisAngle(T.Object3D.DEFAULT_UP, yaw)
    cam.lookAt(p.x - vec.x * 0.9, p.y + 1.2, p.z - vec.z * 0.9)
    cam.fov = 46
    cam.updateProjectionMatrix()
    w.focus!.set(p.x, p.y, p.z)
    w.look.rush = w.look.hurt = 0
    this.cheer = 0.9
  }
  private strike() {
    this.stand?.traverse((n) => n instanceof T.Mesh && n.geometry.dispose())
    this.stand?.removeFromParent()
    this.stand = undefined
    this.standKey = ''
  }
  burst() {
    const g = this.course?.gates[0]
    if (!g || this.scene === 'studio') return
    for (const e of [-1, 1])
      this.w.fx.burst('confetti', g.x + g.rx * (g.half + 1) * e, g.y + 3, g.z + g.rz * (g.half + 1) * e, {
        n: 60,
        speed: 11,
      })
  }
  private sounds() {
    const { w } = this
    const song =
      this.scene === 'studio'
        ? 'lofi'
        : this.scene === 'edit'
          ? 'puzzle'
          : this.scene === 'build' || this.scene === 'podium'
            ? 'party'
            : 'race'
    if (song !== this.song) {
      this.song = song
      w.audio.music(song, song === 'race' ? 0.85 : 0.7)
      w.audio.intensity = song === 'party' ? 0.7 : 0.45
    }
    if (this.scene !== 'studio')
      w.audio.loop('crowd', 'crowd', { gain: clamp(this.cheer, 0, 1.2) * 0.12, tone: 1 })
    if (this.stand && this.scene !== 'podium') this.strike()
  }
  // Optimistic look of the car while the server confirms a change.
  draft?: Car
  key(k: string) {
    const { w, scene } = this
    if (scene === 'drive' || scene === 'race') {
      if (k === 'KeyC') {
        const d = this.driver
        if (!d) return
        d.view = (d.view + 1) % views.length
        d.cut()
        w.audio.play('tab')
        this.say({ kind: 'feed', text: `${views[d.view]} view` })
      } else if (k === 'KeyG') w.send({ type: 'horn' })
      else if (k === 'Enter' && scene === 'drive') w.send({ type: 'go', to: 'garage' })
    } else if (scene === 'edit' || scene === 'build') this.editor.key(k)
    else if (k === 'KeyG') w.send({ type: 'horn' })
  }
  specNow() {
    return specOf(this.draft ?? this.seat!.car)
  }
  dispose() {
    this.actors.forEach((a) => a.dispose())
    this.ghosts.forEach((g) => g.actor.dispose())
    this.studio.dispose()
    this.editor.dispose()
    this.strike()
    this.ghostSkin.dispose()
  }
}
const vec = new T.Vector3(),
  qa = new T.Quaternion(),
  qb = new T.Quaternion()
