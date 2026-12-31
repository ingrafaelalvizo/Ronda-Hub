// Turns snapshots, prediction and input into the picture on screen.
import * as T from 'three'
import type { World as Stage } from '../common/stage'
import { clamp } from '../common/net'
import { Timeline } from '../common/predict'
import { cue, splat, type Fall, type Host } from './cues'
import { Draft } from './draft'
import { at, compile, solidTile, tile, type Chamber } from './format'
import { chambers } from './levels'
import { Gadgets, type Live, type Shown } from './gadgets'
import { Gates } from './gates'
import { Crew, Hero, clock, type Look } from './hero'
import { known, numberOf, type Link } from './link'
import { ids } from './machines'
import {
  across,
  bit,
  cell,
  emerge,
  extent,
  halfOf,
  idle,
  opening,
  upOf,
  type Gate,
  type Input,
  type Pose,
} from './move'
import { batch, room, structure, type Set as Scenery } from './set'
import { Shadow } from './shadow'
import { cap, Tags, type Piece } from './tags'
import { css, emoteFaces, portals, suits } from './theme'
import type { ActorRow, View } from './wire'

const lobby = compile({
  id: 'lobby',
  name: 'Paradox Lab',
  lead: '',
  tools: '',
  hue: 0x46d9ff,
  map: `
####################################
#                                  #
#                                  #
#                                  #
#                                  #
#                                  #
#                                  #
#                                  #
#                                  #
#                                  #
#                                  #
#                 S                #
####################################
####################################`,
})
const fov = 30,
  slope = Math.tan((fov / 2) * (Math.PI / 180))
const blankLook = (): Look => ({
  x: 0,
  y: 0,
  vx: 0,
  vy: 0,
  g: 0,
  face: 1,
  ground: true,
  climb: false,
  carry: false,
  push: false,
  stun: false,
  held: false,
  dead: false,
  ax: 1,
  ay: 0,
  armed: false,
  recording: false,
})
const fromFlags = (l: Look, f: number) => {
  l.g = f & 3
  l.face = f & 4 ? 1 : -1
  l.ground = !!(f & 8)
  l.climb = !!(f & 16)
  l.carry = !!(f & 32)
  l.push = !!(f & 64)
  l.stun = !!(f & 128)
  l.held = !!(f & 256)
  return l
}
type Bolt = {
  x: number
  y: number
  tx: number
  ty: number
  slot: number
  side: number
  hit?: [boolean, number, number]
  done: boolean
}
type Tumble = { hero: Hero; look: Look; life: number; slot: number; cause: number }
type CrateShow = { x: number; y: number; a: number; ox: number; oy: number; by: number }
export class Scene {
  private shadow?: Shadow
  private map?: Chamber
  private run = -1
  private key = ''
  private seen?: View
  private lastRequest = 0
  private room?: { scenery: Scenery; off: () => void; size: string }
  private built?: { scenery: Scenery; gadgets: Gadgets; off: () => void }
  private crew: Crew
  private gates: Gates
  private tags: Tags
  private heroes = new Map<string, Hero>()
  private falls: Tumble[] = []
  private bolts: Bolt[] = []
  private show: CrateShow[] = []
  private rows = new Map<number, ActorRow>()
  private ghosts = new Map<number, { line: Timeline<Record<string, number>>; row: ActorRow }>()
  private pings: { slot: number; x: number; y: number; at: number }[] = []
  private host: Host
  private draft: Draft
  private taps = 0
  private latched = false
  private pressedAt = 0
  private resetAt = 0
  private pad = { at: -9, x: 1, y: 0 }
  private cursor = new T.Vector3()
  private eye = { x: 0, y: 0, d: 24, zoom: 1, vx: 0, vy: 0, intro: 0, from: [0, 0] }
  private lamps: T.PointLight[]
  private now = 0
  private heat = 0.3
  private look = blankLook()
  private song = ''
  private rush = 0
  constructor(
    readonly w: Stage,
    readonly link: Link,
  ) {
    link.audio = w.audio
    w.camera.fov = fov
    w.camera.near = 1
    w.camera.far = 260
    w.camera.updateProjectionMatrix()
    w.shiftScale = 1.3
    w.shadowRadius = 19
    w.focus = new T.Vector3()
    Object.assign(w.look, {
      exposure: 1.08,
      saturation: 1.12,
      contrast: 1.07,
      bloom: 0.62,
      threshold: 1,
      ao: 0.9,
      aoRadius: 0.8,
      shafts: 0,
      vignette: 0.32,
    })
    w.light.color.setHex(0xffe9d2)
    w.light.intensity = 3.6
    w.hemi.color.setHex(0xa9c4ff)
    w.hemi.groundColor.setHex(0x4a3c66)
    w.hemi.intensity = 1.5
    this.crew = new Crew(w)
    this.gates = new Gates(w, clock)
    this.tags = new Tags(w)
    this.draft = new Draft(w, link)
    this.lamps = [0xffe2c4, 0xffffff, 0xffffff].map((c) => {
      const l = new T.PointLight(c, 0, 9, 1.7)
      w.scene.add(l)
      return l
    })
    this.host = {
      w,
      gates: this.gates,
      me: 0,
      hero: (slot) => this.heroes.get('a' + slot),
      fall: (f) => this.tumble(f),
      bolt: (slot, side, x, y, hit, nx, ny) => this.bolt(slot, side, x, y, hit, nx, ny),
    }
    this.listen()
    w.controller.signal.addEventListener(
      'abort',
      w.props.subscribe((e) => this.hear(e)),
    )
  }
  private get view() {
    return this.w.props.state as View
  }

  // ── Input ───────────────────────────────────────────────────────────────────────────────────────────
  private listen() {
    const { w } = this
    w.padMap = [
      'Space',
      'KeyX',
      'KeyE',
      'KeyC',
      'KeyQ',
      'KeyF',
      'Mouse2',
      'Mouse0',
      'KeyR',
      '',
      'KeyT',
      'KeyG',
      'Digit1',
      'Digit3',
      'Digit2',
      'Digit6',
    ]
    w.onLook = (dx, dy) => {
      const l = Math.hypot(dx, dy) || 1
      this.pad = { at: this.now, x: dx / l, y: -dy / l }
    }
    w.onKey = (k) => {
      const v = this.view
      if (v?.phase === 'edit') return this.draft.key(k)
      const taps: Record<string, number> = {
        Space: bit.jump,
        Mouse0: bit.a,
        Mouse2: bit.b,
        KeyE: bit.use,
        KeyX: bit.erase,
        KeyC: bit.replay,
        KeyF: bit.flip,
      }
      if (taps[k]) this.taps |= taps[k]
      if ((k === 'KeyW' || k === 'ArrowUp') && !this.nearLadder()) this.taps |= bit.jump
      if (k === 'Mouse0' || k === 'Mouse2') this.trigger(k === 'Mouse0' ? 0 : 1)
      if (k === 'KeyQ') {
        this.pressedAt = this.now
        this.latched = !this.latched
      }
      if (k === 'KeyR') this.resetAt = this.now
      if (k === 'KeyT') w.send({ type: 'follow' })
      if (k === 'KeyG' || k === 'Mouse1') w.send({ type: 'ping', x: this.cursor.x, y: this.cursor.y })
      const n = /^Digit([1-6])$/.exec(k)
      if (n) w.send({ type: 'emote', n: Number(n[1]) - 1 })
      this.eye.intro = Math.min(this.eye.intro, 0.35)
    }
    w.onUp = (k) => {
      // A short press toggles recording, a long one records while held.
      if (k === 'KeyQ' && this.now - this.pressedAt > 0.32) this.latched = false
      if (k === 'KeyR' && this.resetAt) {
        if (this.now - this.resetAt < 0.35) w.send({ type: 'respawn' })
        this.resetAt = 0
      }
    }
    w.onWheel = (d) => {
      this.eye.zoom = clamp(this.eye.zoom * Math.exp(d * 0.0011), 0.5, 1.6)
    }
    w.onPointer = (_x, _y, phase, button) => {
      this.aimAt()
      if (this.view?.phase === 'edit') this.draft.pointer(this.cursor.x, this.cursor.y, phase, button)
    }
  }
  private nearLadder() {
    const p = this.shadow?.pose
    return (
      !!p &&
      !!this.map &&
      (p.climb > 0 ||
        [-0.3, 0.3].some((d) => cell(this.map!, Math.floor(p.x), Math.floor(p.y + d)) === tile.ladder))
    )
  }
  private aimAt() {
    ray.setFromCamera(tip.set(this.w.mx, this.w.my), this.w.camera)
    ray.ray.intersectPlane(plane, this.cursor)
  }
  private sample = (): Input => {
    const { w } = this,
      p = this.shadow!.pose
    if (w.props.paused || !p) return idle
    const held =
      (w.key('Space') ? bit.jump : 0) |
      (w.key('KeyW', 'ArrowUp') && !this.nearLadder() ? bit.jump : 0) |
      (w.key('Mouse0') ? bit.a : 0) |
      (w.key('Mouse2') ? bit.b : 0) |
      (w.key('KeyE') ? bit.use : 0) |
      (this.latched ? bit.record : 0)
    const b = held | this.taps
    this.taps = 0
    const stick = this.now - this.pad.at < 4
    const ax = stick ? this.pad.x * 6 : this.cursor.x - p.x,
      ay = stick ? this.pad.y * 6 : this.cursor.y - p.y
    return {
      b,
      x: w.steer,
      y: w.throttle,
      ax: clamp(Number.isFinite(ax) ? ax : 1, -80, 80),
      ay: clamp(Number.isFinite(ay) ? ay : 0, -80, 80),
    }
  }
  // Show the shot in the same frame as the click. The server confirms where it lands.
  private trigger(side: number) {
    const v = this.view,
      p = this.shadow?.view()
    if (
      !p ||
      !v ||
      !this.map?.tools.includes('p') ||
      p.carry ||
      p.stun > 0 ||
      p.dead > 0 ||
      p.held ||
      v.phase === 'ready'
    )
      return
    const hero = this.heroes.get('a' + this.host.me)
    if (!hero || this.bolts.some((b) => b.slot === this.host.me && !b.done && b.side === side && !b.hit))
      return
    const dx = this.now - this.pad.at < 4 ? this.pad.x * 9 : this.cursor.x - p.x,
      dy = this.now - this.pad.at < 4 ? this.pad.y * 9 : this.cursor.y - p.y,
      l = Math.hypot(dx, dy) || 1
    hero.recoil()
    const color = portals[this.host.me][side]
    this.w.fx.burst('flash', hero.tool.x, hero.tool.y, 0.3, { color, size: 1.1 })
    this.w.sfx('laser', undefined, { gain: 0.55, rate: side ? 0.9 : 1.15 })
    this.bolts.push({
      x: hero.tool.x,
      y: hero.tool.y,
      tx: p.x + (dx / l) * 40,
      ty: p.y + (dy / l) * 40,
      slot: this.host.me,
      side,
      done: false,
    })
    this.link.moved.shot = true
  }
  private bolt(slot: number, side: number, x: number, y: number, hit: boolean, nx: number, ny: number) {
    const flying = this.bolts.find((b) => b.slot === slot && b.side === side && !b.hit && !b.done)
    if (flying) {
      flying.tx = x
      flying.ty = y
      flying.hit = [hit, nx, ny]
      return
    }
    const hero = this.heroes.get('a' + slot),
      from = hero && !hero.hidden ? hero.tool : { x, y }
    hero?.recoil()
    this.w.sfx('laser', { x: from.x, y: from.y, z: 0 }, { gain: 0.4, rate: side ? 0.9 : 1.15 })
    this.bolts.push({ x: from.x, y: from.y, tx: x, ty: y, slot, side, hit: [hit, nx, ny], done: false })
  }

  // ── Events ──────────────────────────────────────────────────────────────────────────────────────────
  private hear(e: any) {
    const v = this.view
    if (!e || !v) return
    if (e.type === 'fx' && e.run === this.run && Array.isArray(e.l)) {
      for (const h of e.l) cue(this.host, h)
      if (e.l.some((h: unknown[]) => h[0] === 'crew'))
        this.link.onNote?.({ tone: 'good', text: 'Crew pads held. 10 seconds back' })
    }
    if (e.type === 'chamber' && (e.key === v.key || (e.key === 'edit' && v.phase === 'edit')))
      this.open(e.chamber, e.key, v)
    if (e.type === 'track' && e.run === this.run) this.shadow?.tracks.set(e.slot, e)
    if (e.type === 'emote') this.heroes.get('a' + e.slot)?.play(e.n, this.now)
    if (e.type === 'emote')
      this.w.sfx(['pop', 'powerup', 'cheer', 'bubble', 'powerdown', 'star'][e.n] as 'pop', undefined, {
        gain: 0.45,
      })
    if (e.type === 'ping') {
      this.pings = [...this.pings.filter((p) => p.slot !== e.slot), { ...e, at: this.now }]
      this.w.fx.burst('shock', e.x, e.y, 0.5, { color: suits[e.slot % 4], size: 0.6, grow: 6, life: 0.6 })
      this.w.sfx('sonar', undefined, { gain: 0.5 })
    }
    if (e.type === 'arrive') {
      this.link.onNote?.({
        slot: e.slot,
        tone: 'good',
        text: `finished ${['first', 'second', 'third', 'fourth'][e.place - 1] ?? 'later'} in ${e.time.toFixed(1)} s`,
      })
      this.w.sfx(e.slot === this.host.me ? 'success' : 'notify')
    }
  }
  private tumble(f: Fall) {
    const hero = new Hero()
    const look = {
      ...blankLook(),
      x: f.x,
      y: f.y,
      stun: true,
      ground: false,
      vx: clamp(f.vx * 0.4, -5, 5) + (Math.random() - 0.5) * 3,
      vy: f.cause === 0 ? 5 : 8,
    }
    if (f.cause === 5) return
    this.falls.push({ hero, look, life: 0.62, slot: f.slot, cause: f.cause })
  }

  // ── Chambers ────────────────────────────────────────────────────────────────────────────────────────
  private open(map: Chamber, key: string, v: View) {
    const { w } = this,
      size = map.w + 'x' + map.h + map.hue + (key === 'edit' ? 'e' : key + v.run)
    if (this.room?.size !== size) {
      this.room?.scenery.dispose()
      this.room?.off()
      const hue = new T.Color(map.hue),
        fog = new T.Color(0x0d1730).lerp(hue, 0.1)
      w.sky(fog.getHex(), 88, 27)
      w.relight(-0.34, 0.66, 0.76)
      let scenery!: Scenery
      const off = batch(
        w,
        () =>
          (scenery = room(
            w,
            map,
            map === lobby ? undefined : chambers.includes(map) ? numberOf(map.id) : '',
            clock,
            key === 'edit',
          )),
      )
      this.room = { scenery, off, size }
    }
    this.built?.scenery.dispose()
    this.built?.gadgets.dispose()
    this.built?.off()
    let scenery!: Scenery, gadgets!: Gadgets
    const off = batch(w, () => {
      scenery = structure(w, map, clock)
      gadgets = new Gadgets(w, map)
    })
    this.built = { scenery, gadgets, off }
    const fresh = key !== this.key || v.run !== this.run
    this.map = map
    this.key = key
    this.run = v.run
    this.link.map = map
    this.link.touch()
    // Editing changes the parts under the same key, so machines always start from the new document.
    this.shadow = new Shadow(map)
    this.shadow.note = this.note
    if (!fresh) return
    this.show = []
    this.rows.clear()
    this.ghosts.clear()
    this.falls = []
    this.bolts = []
    this.pings = []
    this.latched = false
    this.taps = 0
    this.heroes.clear()
    const exit = map.parts.find((p) => p.k === 'exit' || p.k === 'crown'),
      start = map.parts.find((p) => p.k === 'start')
    this.eye.from = exit ? [exit.x + 1, exit.y + 1] : [map.w / 2, map.h / 2]
    this.eye.intro = exit && key !== 'edit' && !w.props.reducedMotion && (v.world?.time ?? 0) < 0.5 ? 2.5 : 0
    this.eye.x = this.eye.intro ? this.eye.from[0] : (start?.x ?? map.w / 2)
    this.eye.y = this.eye.intro ? this.eye.from[1] : (start?.y ?? map.h / 2)
    this.eye.vx = this.eye.vy = 0
    this.eye.zoom = 1
  }
  private follow(v: View) {
    const key = v.phase === 'map' ? 'lobby' : v.phase === 'edit' ? 'edit' : v.key
    if (key === this.key && (v.run === this.run || key === 'edit' || key === 'lobby')) return
    if (key === 'lobby') return this.open(lobby, 'lobby', v)
    const map = key === 'edit' ? undefined : known(key)
    if (map) return this.open(map, key, v)
    if (this.now - this.lastRequest > 0.4) {
      this.lastRequest = this.now
      this.w.send({ type: 'need', what: 'chamber' })
    }
  }
  private note = (
    kind: 'jump' | 'land' | 'bounce' | 'warp' | 'turn' | 'bump',
    power: number,
    from?: Gate,
  ) => {
    const p = this.shadow!.pose!,
      hero = this.heroes.get('a' + this.host.me)
    this.sound(kind, power, p.x, p.y, p.g, hero, from)
    if (kind === 'warp') this.rush = Math.min(1, power / 22)
    if (kind === 'land' && power > 15) this.w.shake(0.16)
    if (kind === 'jump') this.link.moved.jump = true
  }
  private sound(kind: string, power: number, x: number, y: number, g: number, hero?: Hero, from?: Gate) {
    const { w } = this,
      [ux, uy] = upOf(g),
      fx = x - ux * 0.62,
      fy = y - uy * 0.62,
      at = { x, y, z: 0 }
    if (kind === 'jump') {
      w.fx.burst('dust', fx, fy, 0.2, {
        n: 5,
        size: 0.22,
        speed: 1.4,
        color: 0xb9c6dc,
        dir: [ux, uy, 0],
        alpha: 0.35,
      })
      w.sfx('jump', at, { gain: 0.5, rate: 1.1 })
    }
    if (kind === 'land') {
      w.fx.burst('dust', fx, fy, 0.2, {
        n: Math.min(14, Math.round(power * 0.8)),
        size: 0.26,
        speed: 1 + power * 0.12,
        color: 0xb9c6dc,
        dir: [ux, uy, 0],
        spread: 0.95,
        alpha: 0.4,
      })
      w.sfx('land', at, { gain: clamp(power / 18, 0.15, 0.8) })
    }
    if (kind === 'bounce') {
      w.fx.burst('splash', fx, fy, 0.2, { color: [0x7cc8ff, 0x1f9dff], n: 16, speed: 5, dir: [ux, uy, 0] })
      w.sfx('plop', at, { gain: 1, rate: 0.75 })
      hero?.pop(6)
    }
    if (kind === 'turn') {
      w.fx.burst('magic', x, y, 0.3, { n: 10, color: g > 1 ? 0xff7ac3 : 0x7cc8ff, speed: 2 })
      w.sfx('whoosh', at, { gain: 0.8, rate: 1.2 })
      hero?.pop(-3)
    }
    if (kind === 'bump') {
      w.sfx('bump', at, { gain: 0.35 })
      hero?.pop(-1.5)
    }
    if (kind === 'warp' && from?.to) {
      const [a, b] = portals[from.owner % 4]
      this.gates.pulse(from.owner, from.side)
      this.gates.pulse(from.owner, 1 - from.side)
      for (const [q, c] of [
        [from, a],
        [from.to, b],
      ] as const)
        w.fx.burst('magic', q.x + q.nx * 0.3, q.y + q.ny * 0.3, 0.2, {
          n: 14,
          color: [c, 0xffffff],
          speed: 3 + power * 0.3,
          dir: [q.nx, q.ny, 0],
          spread: 0.5,
        })
      w.sfx('portal', at, { gain: 0.8, rate: 1 + Math.random() * 0.1 })
      const bend = Math.atan2(from.to.ny, from.to.nx) - Math.atan2(-from.ny, -from.nx)
      if (from.nx * from.to.nx + from.ny * from.to.ny < 0.5)
        hero?.twist(Math.atan2(Math.sin(bend), Math.cos(bend)))
      hero?.pop(4)
    }
  }

  // ── Frame ───────────────────────────────────────────────────────────────────────────────────────────
  frame = (dt: number, t: number) => {
    const v = this.view,
      { w } = this
    if (!v) return
    this.now = t
    clock.value = t
    this.host.me = v.slot
    this.follow(v)
    if (!this.map || !this.built) return
    const { shadow } = this
    this.aimAt()
    if (v !== this.seen) {
      if (shadow && v.world && v.run === this.run && v.phase !== 'map') this.ingest(shadow, v)
      this.seen = v
    }
    if (shadow) {
      shadow.frozen = v.phase === 'ready' || v.phase === 'score' || v.phase === 'end' || this.eye.intro > 0.4
      if (v.world && v.phase !== 'edit') {
        const m = shadow.drive(dt, this.sample)
        if (m) w.send(m)
      }
      shadow.settle(dt)
    }
    this.heroesFrame(v, dt, t)
    this.machinesFrame(v, dt, t)
    this.boltsFrame(dt)
    this.camera(v, dt)
    this.overlay(v, t)
    this.ambience(v, dt)
    this.room?.scenery.update(t, dt)
    this.built.scenery.update(t, dt)
    this.draft.frame(v, this.cursor.x, this.cursor.y, this.map, dt, t)
    const hold = this.resetAt && v.phase === 'play' ? clamp((t - this.resetAt - 0.35) / 0.6, 0, 1) : 0
    if (hold >= 1) {
      this.resetAt = 0
      w.send({ type: 'restart' })
    }
    if (Math.abs(hold - this.link.hold) > 0.04 || (!hold && this.link.hold)) {
      this.link.hold = hold
      this.link.touch()
    }
    w.focus!.set(this.eye.x, this.eye.y, -0.5)
    w.look.rush = this.rush * 0.5
    w.look.aberration = this.rush * 0.6
    this.rush *= Math.exp(-dt * 6)
  }
  private ingest(shadow: Shadow, v: View) {
    const world = v.world!,
      old = shadow.world,
      { parts } = this.map!
    shadow.confirm(world)
    this.w.audio.intensity = this.heat
    // Machines that changed since the last snapshot.
    if (old)
      parts.forEach((p, i) => {
        const a = old.state[i],
          b = world.state[i],
          at = { x: p.x + (p.w ?? 1) / 2, y: p.y + (p.h ?? 1) / 2, z: 0 }
        if (p.k === 'plate' && a !== b) {
          this.w.sfx('snap', at, { gain: 0.8, rate: b ? 1 : 0.8 })
          if (b) this.w.fx.burst('dust', at.x, p.y + 0.15, 0.5, { n: 5, size: 0.2 })
        }
        if (p.k === 'door' && ((a === 0 && b > 0) || (a === 1 && b < 1)))
          this.w.sfx('servo', at, { gain: 1, rate: b > a ? 0.8 : 0.6 })
        if (p.k === 'door' && a > 0 && b === 0) this.w.sfx('thud', at, { gain: 0.4, rate: 1.3 })
        if (p.k === 'sensor' && !a !== !b) this.w.sfx(b ? 'power' : 'powerdown', at, { gain: 0.5, rate: 1.5 })
        if (p.k === 'timer' && b > 0 && Math.ceil(a) !== Math.ceil(b) && b < a)
          this.w.sfx('tick', at, { gain: 1, rate: b < 2 ? 1.3 : 1 })
      })
    for (const row of world.a) {
      const was = this.rows.get(row[0])
      this.rows.set(row[0], row)
      if (!was || row[0] === v.slot || row[8] > 0) continue
      const hero = this.heroes.get('a' + row[0]),
        [ux, uy] = upOf(row[5] & 3),
        rise = row[3] * ux + row[4] * uy,
        fell = was[3] * ux + was[4] * uy
      if (was[5] & 8 && !(row[5] & 8) && rise > 5) this.sound('jump', rise, row[1], row[2], row[5] & 3, hero)
      if (!(was[5] & 8) && row[5] & 8 && fell < -3)
        this.sound('land', -fell, row[1], row[2], row[5] & 3, hero)
      if (was[13] !== row[13] && was[8] <= 0) {
        const near = shadow.gates
          .filter((g) => g.to)
          .sort((a, b) => Math.hypot(a.x - was[1], a.y - was[2]) - Math.hypot(b.x - was[1], b.y - was[2]))[0]
        if (near) this.sound('warp', 8, row[1], row[2], 0, hero, near)
      }
    }
    for (const row of v.ghosts) {
      let g = this.ghosts.get(row[0])
      if (!g || g.row[13] !== row[13]) this.ghosts.set(row[0], (g = { line: new Timeline(80), row }))
      g.row = row
      g.line.push({ x: row[1], y: row[2] })
    }
    for (const slot of this.ghosts.keys()) if (!v.ghosts.some((r) => r[0] === slot)) this.ghosts.delete(slot)
    for (const e of world.e)
      if (shadow.tracks.get(e[0])?.serial !== e[1] && this.now - this.lastRequest > 0.4) {
        this.lastRequest = this.now
        this.w.send({ type: 'need', what: 'track' })
      }
    const mine = world.me,
      { moved } = this.link
    if (shadow.pose?.carry) moved.grab = true
    if (mine?.used[0]) moved.echo = true
    if (this.latched && this.now - this.pressedAt > 0.6 && !mine?.rec) this.latched = false
  }
  private hero(id: string) {
    let h = this.heroes.get(id)
    if (!h) this.heroes.set(id, (h = new Hero()))
    return h
  }
  private heroesFrame(v: View, dt: number, t: number) {
    const { crew, shadow, look } = this,
      armed = !!this.map!.tools.includes('p')
    crew.begin()
    if (v.phase === 'map') {
      const n = v.who.length
      v.who.forEach(([, slot], i) => {
        const x = 18 + (i - (n - 1) / 2) * 1.5 + 6,
          h = this.hero('a' + slot)
        Object.assign(look, blankLook(), {
          x,
          y: 2.66,
          ax: this.cursor.x - x,
          ay: this.cursor.y - 2.9,
          face: this.cursor.x > x ? 1 : -1,
        })
        h.pose(look, dt, t)
        crew.draw(h, suits[slot % 4], suits[slot % 4])
      })
    } else if (shadow?.world && v.phase !== 'edit') {
      const p = shadow.view()
      if (p) {
        const h = this.hero('a' + v.slot)
        this.fromPose(p, this.sampleAim(p))
        look.armed = armed
        look.recording = !!shadow.world.me?.rec
        h.z = 0.06
        h.pose(look, dt, t)
        this.steps(h, look)
        this.draw(h, v.slot, p.x, p.y, p.g, shadow.gates)
        if (Math.abs(p.vx) > 2) this.link.moved.run = true
      }
      for (const [slot, r] of shadow.others) {
        const s = slot !== v.slot && shadow.friendAt(slot)
        if (!s) continue
        const h = this.hero('a' + slot)
        fromFlags(look, r.row[5])
        Object.assign(look, {
          x: s.x,
          y: s.y,
          vx: s.vx,
          vy: s.vy,
          ax: s.ax,
          ay: s.ay,
          dead: r.row[8] > 0,
          armed,
          recording: r.row[9] > 0,
        })
        h.z = -0.1 - slot * 0.11
        h.pose(look, dt, t)
        this.steps(h, look)
        this.draw(h, slot, s.x, s.y, look.g, shadow.gates)
      }
      const f = Math.min(1, shadow.acc * 60)
      for (const { row, n } of shadow.echoes) {
        const a = shadow.echo(row[0], n - 1),
          b = shadow.echo(row[0], n)
        if (!a || !b) continue
        const jump = Math.hypot(b.x - a.x, b.y - a.y) > 0.7,
          k = jump ? 1 : f,
          h = this.hero('e' + row[0])
        fromFlags(look, b.flags)
        Object.assign(look, {
          x: a.x + (b.x - a.x) * k,
          y: a.y + (b.y - a.y) * k,
          vx: b.vx,
          vy: b.vy,
          ax: look.face,
          ay: 0,
          dead: false,
          armed: false,
          recording: false,
        })
        h.z = -0.25
        h.pose(look, dt, t)
        crew.draw(h, suits[row[0] % 4], suits[row[0] % 4], true)
      }
      for (const [slot, g] of this.ghosts) {
        const s = g.line.at()
        if (!s) continue
        const h = this.hero('g' + slot)
        fromFlags(look, g.row[5])
        Object.assign(look, {
          x: s.x,
          y: s.y,
          vx: g.row[3],
          vy: g.row[4],
          ax: g.row[6],
          ay: g.row[7],
          dead: g.row[8] > 0,
          armed: false,
          recording: false,
        })
        h.z = -0.3
        h.pose(look, dt, t)
        crew.draw(h, suits[slot % 4], suits[slot % 4], true)
      }
    }
    for (const f of this.falls) {
      f.life -= dt
      f.look.vy -= 26 * dt
      f.look.x += f.look.vx * dt
      f.look.y += f.look.vy * dt
      f.hero.z = 0.9
      f.hero.pose(f.look, dt, t)
      crew.draw(f.hero, suits[f.slot % 4], suits[f.slot % 4])
      if (f.life <= 0) {
        this.w.fx.burst('smoke', f.look.x, f.look.y, 0.8, {
          n: 8,
          color: 0xffffff,
          to: 0xc9d4e8,
          size: 0.45,
          life: 0.5,
          speed: 2.4,
          spread: 1,
        })
        this.w.sfx('pop', { x: f.look.x, y: f.look.y, z: 0 }, { gain: 0.5, rate: 0.7 })
      }
    }
    this.falls = this.falls.filter((f) => f.life > 0)
    crew.end()
  }
  private sampleAim(p: Pose) {
    const stick = this.now - this.pad.at < 4
    return stick ? [this.pad.x, this.pad.y] : [this.cursor.x - p.x, this.cursor.y - p.y]
  }
  private fromPose(p: Pose, [ax, ay]: number[]) {
    Object.assign(this.look, {
      x: p.x,
      y: p.y,
      vx: p.vx,
      vy: p.vy,
      g: p.g,
      face: p.face,
      ground: p.on > 0,
      climb: p.climb > 0,
      carry: p.carry > 0,
      push: !!p.push,
      stun: p.stun > 0,
      held: p.held > 0,
      dead: p.dead > 0,
      ax,
      ay,
    })
  }
  private steps(h: Hero, l: Look) {
    if (!h.stepped || h.hidden) return
    const [ux, uy] = upOf(l.g)
    this.w.sfx('stepMetal', { x: l.x, y: l.y, z: 0 }, { gain: 0.24, range: 34 })
    this.w.fx.burst('dust', l.x - ux * 0.62, l.y - uy * 0.62, 0.2, {
      n: 1,
      size: 0.16,
      speed: 0.7,
      color: 0xb9c6dc,
      alpha: 0.25,
    })
  }
  // While a body crosses a portal, its other half already shows at the exit.
  private draw(h: Hero, slot: number, x: number, y: number, g: number, gates: Gate[]) {
    const color = suits[slot % 4]
    this.crew.draw(h, color, color)
    const [hx, hy] = halfOf(g)
    for (const a of gates) {
      if (!a.to) continue
      const { d, o } = across(a, x, y)
      if (d < -0.1 || d > (a.nx ? hx : hy) + 0.12 || Math.abs(o) + (a.nx ? hy : hx) > opening + 0.12) continue
      this.crew.draw(h, color, color, false, shift(a, a.to))
      return
    }
  }
  private machinesFrame(v: View, dt: number, t: number) {
    const { shadow } = this,
      { gadgets } = this.built!,
      map = this.map!
    const live: Live = {
      state: shadow?.motion.state ?? [],
      extra: shadow?.motion.extra ?? [],
      on: shadow?.motion.on ?? {},
      machine: shadow?.machine ?? [],
      zone: v.zone,
    }
    if (v.phase === 'edit') live.zone = map.parts.findIndex((p) => p.k === 'crown')
    gadgets.update(live, dt, t)
    const crates: Shown[] = [],
      kinds = map.parts.filter((p) => ['cube', 'mirror', 'hang', 'ball'].includes(p.k))
    const playing = shadow?.world && v.phase !== 'edit' && v.phase !== 'map'
    if (!playing)
      for (const p of kinds)
        crates.push({ kind: p.k, x: p.x + 0.5, y: p.y + 0.45, a: 0, flip: 1, lift: false, power: 0 })
    else
      shadow!.crates.forEach((c, i) => {
        let { x, y } = shadow!.crateAt(i),
          a = c.a
        if (c.by) {
          const h = this.heroes.get((c.by >= ids.echo ? 'e' : 'a') + (c.by % 100))
          if (h && !h.hidden) {
            const up = tmp.set(0, 1.06, 0).applyQuaternion(h.root.quaternion)
            x = h.root.position.x + up.x
            y = h.root.position.y + up.y
            a = h.root.rotation.z
          }
        }
        const s = (this.show[i] ??= { x, y, a, ox: 0, oy: 0, by: c.by })
        if (s.by !== c.by) {
          s.ox = s.x - x
          s.oy = s.y - y
          if (Math.hypot(s.ox, s.oy) > 2.6) s.ox = s.oy = 0
          s.by = c.by
        }
        const k = Math.exp(-dt * 17)
        s.ox *= k
        s.oy *= k
        s.x = x + s.ox
        s.y = y + s.oy
        s.a = a
        const plate = c.by
          ? -1
          : map.parts.findIndex(
              (p) =>
                p.k === 'plate' &&
                Math.abs(s.x - p.x - p.w! / 2) < p.w! / 2 + 0.15 &&
                Math.abs(s.y - 0.45 - p.y) < 0.3,
            )
        const item: Shown = {
          kind: kinds[i]?.k ?? 'cube',
          x: s.x,
          y: s.y,
          a,
          flip: c.flip,
          lift: c.by > 0,
          power: plate >= 0 && live.state[plate] ? 0x7dffb2 : 0,
        }
        crates.push(item)
        if (c.by) return
        const { hw } = extent({ kind: item.kind, body: { a } })
        for (const g of shadow!.gates) {
          if (!g.to) continue
          const { d, o } = across(g, s.x, s.y)
          if (d < -0.2 || d > hw + 0.1 || Math.abs(o) > opening - 0.2) continue
          const out = emerge(g, g.to, s.x, s.y, 0.45, -d)
          crates.push({ ...item, x: out.x, y: out.y, twin: true })
          break
        }
      })
    gadgets.drawCrates(crates, t)
    const orbs = playing
      ? shadow!.world!.o.map(([, x, y, vx, vy]) => ({ x: x + vx * this.since(), y: y + vy * this.since() }))
      : []
    gadgets.drawOrbs(orbs, t)
    if (orbs.length && Math.random() < dt * 40) {
      const o = orbs[Math.floor(Math.random() * orbs.length)]
      this.w.fx.emit(o.x, o.y, 0, {
        sprite: 'glow',
        n: 1,
        color: 0xffc94a,
        size: 0.16,
        grow: 0.1,
        life: 0.4,
        speed: 0.5,
        gravity: 0,
        add: 1,
        hdr: 3,
      })
    }
    const gates = playing ? shadow!.gates : []
    this.gates.update(gates, dt, t)
    const actors = playing
      ? [...this.heroes].flatMap(([id, h]) => {
          if (h.hidden || id[0] === 'g' || (id === 'a' + v.slot && shadow!.world!.me!.shield > 0)) return []
          return [
            {
              id: 0,
              x: h.root.position.x,
              y: h.root.position.y,
              hx: id[0] === 'e' ? 0.37 : 0.27,
              hy: id[0] === 'e' ? 0.71 : 0.61,
            },
          ]
        })
      : []
    const boxes = live.machine.filter(
      (m, i) => m && !(map.parts[i].k === 'door' && live.state[i] > 0.97),
    ) as NonNullable<Live['machine'][number]>[]
    const blockers = crates
      .filter((c) => !c.lift && !c.twin)
      .map((c) => {
        const { hw } = extent({ kind: c.kind, body: { a: c.a } })
        return { x: c.x, y: c.y, hx: hw, hy: hw, mirror: c.kind === 'mirror' ? c.flip : 0 }
      })
    const ends = gadgets.drawBeams(live, gates, boxes, blockers, actors, t)
    for (const [x, y] of ends)
      if (Math.random() < dt * 34)
        this.w.fx.burst('sparks', x, y, 0.1, { n: 2, speed: 3, life: 0.3, color: [0xffb09a, 0xff5a3a] })
    this.lights(v, gates)
  }
  private since() {
    return Math.min(0.12, (this.shadow?.lead ?? 0) / 60)
  }
  private lights(v: View, gates: Gate[]) {
    const [near, a, b] = this.lamps,
      hero = this.heroes.get('a' + v.slot)
    if (hero && !hero.hidden) near.position.set(hero.root.position.x, hero.root.position.y + 0.8, 2.6)
    near.intensity = hero && !hero.hidden ? 9 : 0
    const mine = gates.filter((g) => g.owner === v.slot)
    const list = mine.length ? mine : gates.slice(0, 2)
    for (const [i, l] of [a, b].entries()) {
      const g = list[i]
      l.intensity = g ? 16 : 0
      if (!g) continue
      l.position.set(g.x + g.nx * 0.8, g.y + g.ny * 0.8, 0.7)
      l.color.setHex(portals[g.owner % 4][g.side])
    }
  }
  private boltsFrame(dt: number) {
    for (const b of this.bolts) {
      const dx = b.tx - b.x,
        dy = b.ty - b.y,
        l = Math.hypot(dx, dy),
        go = 75 * dt,
        color = portals[b.slot % 4][b.side]
      const n = Math.ceil(Math.min(l, go) / 0.28)
      for (let i = 0; i < n; i++)
        this.w.fx.emit(b.x + (dx / (l || 1)) * i * 0.28, b.y + (dy / (l || 1)) * i * 0.28, 0.1, {
          sprite: 'glow',
          n: 1,
          color: i % 3 ? color : 0xffffff,
          size: 0.24,
          grow: 0.1,
          life: 0.16,
          speed: 0.2,
          gravity: 0,
          add: 1,
          hdr: 4,
        })
      // Unconfirmed bolts wait at the first wall.
      const stop =
        !b.hit &&
        solidTile[at(this.map!, Math.floor(b.x), Math.floor(b.y))] &&
        at(this.map!, Math.floor(b.x), Math.floor(b.y)) !== tile.glass
      if (l <= go || (stop && !b.hit)) {
        if (b.hit) splat(this.host, b.slot, b.side, b.tx, b.ty, ...b.hit)
        b.done = !!b.hit || !stop
        continue
      }
      b.x += (dx / l) * go
      b.y += (dy / l) * go
    }
    this.bolts = this.bolts.filter((b) => !b.done)
    if (this.bolts.length > 8) this.bolts.shift()
  }

  // ── Camera ──────────────────────────────────────────────────────────────────────────────────────────
  private camera(v: View, dt: number) {
    const { eye, w } = this,
      map = this.map!,
      { camera } = w,
      aspect = camera.aspect,
      p = this.shadow?.view()
    const fit = Math.max((map.h + 1.5) / (2 * slope), (map.w + 1) / (2 * slope * aspect))
    let d = Math.min(21.5, fit) * eye.zoom,
      x = map.w / 2,
      y = map.h / 2
    if (v.phase === 'map') {
      d = 19
      x = 18 + 3.6
      y = 6
    } else if (v.phase === 'edit') {
      const s = this.draft.view(map, fit, aspect, dt)
      x = s.x
      y = s.y
      d = s.d * eye.zoom
    } else if (v.phase === 'clear' && p) {
      // The results cover the right side, so the winner moves to the left.
      d = 13
      x = p.x + d * slope * aspect * 0.42
      y = p.y + 0.9
    } else if (v.mode === 'party') d = fit * 0.99 * Math.min(1, eye.zoom)
    else if (p) {
      const reach = w.props.reducedMotion ? 0 : 1
      x = p.x + clamp((this.cursor.x - p.x) * 0.16, -2.6, 2.6) * reach + clamp(p.vx * 0.16, -2, 2) * reach
      y = p.y + 0.8 + clamp((this.cursor.y - p.y) * 0.1, -1.4, 1.4) * reach + clamp(p.vy * 0.05, -1, 0.6)
    }
    if (eye.intro > 0) {
      eye.intro -= dt
      const f = clamp(1 - (eye.intro - 0.15) / 1.9, 0, 1),
        e = f * f * (3 - 2 * f)
      x = eye.from[0] + (x - eye.from[0]) * e
      y = eye.from[1] + (y - eye.from[1]) * e
      d *= 0.82 + 0.18 * e
    }
    const hh = d * slope,
      hw = hh * aspect,
      keep = (n: number, half: number, size: number, m: number) =>
        size + 2 * m < 2 * half ? size / 2 : clamp(n, half - m, size - half + m)
    if (v.phase !== 'map') {
      x = keep(x, hw, map.w, v.phase === 'clear' ? 12 : 0.6)
      y = keep(y, hh, map.h, 0.8)
    }
    const k = 1 - Math.exp(-dt * (eye.intro > 0 ? 30 : 7.5))
    eye.x += (x - eye.x) * k
    eye.y += (y - eye.y) * k
    eye.d += (d - eye.d) * (1 - Math.exp(-dt * 5))
    camera.position.set(eye.x, eye.y + eye.d * 0.055, eye.d)
    camera.lookAt(eye.x, eye.y, 0)
  }

  // ── Interface in the world ──────────────────────────────────────────────────────────────────────────
  private overlay(v: View, t: number) {
    const { tags, shadow } = this,
      crowd = v.who.length > 1
    tags.begin(this.link.overlay)
    const names = new Map(this.w.props.players.map((p) => [p.id, p.name]))
    for (const [id, slot] of v.who) {
      const h = this.heroes.get('a' + slot)
      if (!h || h.hidden || v.phase === 'edit') continue
      const { x, y } = h.root.position,
        lifted = this.show.some((s) => s.by === ids.actor + slot)
      if (crowd)
        tags.pin(
          'n' + slot,
          'name',
          [names.get(id) ?? '?'],
          x,
          y + (lifted ? 1.8 : 1.02),
          slot !== v.slot && v.phase === 'play',
          `--c:${css(suits[slot % 4])}`,
        )
      if (t - h.emoteAt < 2.4 && h.emote >= 0)
        tags.pin('e' + slot, 'emote', [emoteFaces[h.emote]], x + 0.55, y + 1.5)
    }
    for (const [slot] of this.ghosts) {
      const h = this.heroes.get('g' + slot),
        who = v.who.find((q) => q[1] === slot)
      if (h && !h.hidden && who)
        tags.pin(
          'g' + slot,
          'name',
          [names.get(who[0]) ?? '?'],
          h.root.position.x,
          h.root.position.y + 1.02,
          false,
          `--c:${css(suits[slot % 4])};opacity:.75`,
        )
    }
    this.pings = this.pings.filter((p) => t - p.at < 4)
    for (const p of this.pings)
      tags.pin('p' + p.slot, 'ping', [], p.x, p.y, true, `--c:${css(suits[p.slot % 4])}`)
    const me = shadow?.world?.me,
      p = shadow?.view()
    if (me && p && p.dead <= 0 && (v.phase === 'play' || v.phase === 'ready')) {
      if (me.rec)
        tags.pin(
          'rec',
          'rec',
          [(12 - me.rec / 60).toFixed(0)],
          p.x,
          p.y + 1.65,
          false,
          `--f:${(1 - me.rec / 720).toFixed(3)}`,
        )
      if (v.phase === 'play' && this.eye.intro <= 0) {
        const hint = this.hint(p)
        if (hint) tags.pin('hint', 'hint', hint[0], hint[1], hint[2])
      }
    }
    if (v.phase === 'edit')
      for (const [slot, x, y] of v.cursors ?? [])
        tags.pin(
          'c' + slot,
          'cursor',
          [names.get(v.who.find((q) => q[1] === slot)?.[0] ?? '') ?? '?'],
          x,
          y,
          false,
          `--c:${css(suits[slot % 4])}`,
        )
    tags.end()
  }
  // What the use key would do right now.
  private hint(p: Pose): [Piece[], number, number] | undefined {
    const map = this.map!,
      shadow = this.shadow!
    if (p.held) return [[cap('Space'), 'Hop off'], p.x, p.y + 1.3]
    if (p.carry) {
      const mirror = shadow.crates.some(
        (c, i) => c.by === ids.actor + this.host.me && shadow.kinds[i] === 'mirror',
      )
      return [
        [cap('E'), 'Drop', cap('◐'), 'Throw', ...(mirror ? [cap('F'), 'Turn mirror'] : [])],
        p.x,
        p.y + 2.05,
      ]
    }
    let best = 1.45,
      out: [Piece[], number, number] | undefined
    const near = (x: number, y: number, far = best) => {
      const d = Math.hypot(x - p.x, y - p.y)
      if (d >= far) return false
      best = d
      return true
    }
    map.parts.forEach((q, i) => {
      if (q.k === 'crew' && shadow.motion.state[i] === 2 && near(q.x + 0.5, p.y, 0.8))
        out = [['A friend on the other pad saves 10 s'], q.x + 0.5, q.y + 2.05]
      if ((q.k === 'lever' || q.k === 'timer') && near(q.x + 0.5, q.y + 0.6))
        out = [[cap('E'), q.k === 'lever' ? 'Pull' : 'Press'], q.x + 0.5, q.y + 1.75]
    })
    shadow.crates.forEach((c, i) => {
      if (!c.by && near(c.x, c.y))
        out = [[cap('E'), 'Grab'], c.x, c.y + 0.95 + (shadow.kinds[i] === 'ball' ? -0.1 : 0)]
    })
    for (const [slot] of shadow.others) {
      const f = shadow.friendAt(slot)
      if (slot !== this.host.me && f && near(f.x, f.y, Math.min(best, 1.1)))
        out = [[cap('E'), 'Lift friend'], f.x, f.y + 1.45]
    }
    if (out) return out
    if (!p.climb && this.nearLadder()) return [[cap('W'), 'Climb'], Math.floor(p.x) + 0.5, p.y + 1.3]
  }

  // ── Sound bed ───────────────────────────────────────────────────────────────────────────────────────
  private ambience(v: View, dt: number) {
    const { audio } = this.w,
      map = this.map!,
      p = this.shadow?.pose
    const song =
      v.phase === 'edit' || v.phase === 'map'
        ? 'space'
        : v.mode === 'race'
          ? 'race'
          : v.mode === 'party'
            ? 'party'
            : 'puzzle'
    if (song !== this.song) {
      this.song = song
      audio.music(song, song === 'puzzle' ? 0.9 : 0.75)
    }
    if (this.w.props.paused) return
    // Layers join as switches light up, and when an echo is recording.
    const drivers = map.parts.filter((q) => q.to),
      lit = drivers.filter((q) => this.shadow?.motion.on[q.to!]).length,
      exit = map.parts.find((q) => q.k === 'exit')
    const close = p && exit ? clamp(1 - Math.hypot(exit.x - p.x, exit.y - p.y) / 30, 0, 1) : 0
    const goal =
      v.phase === 'clear'
        ? 0.1
        : v.mode === 'race' || v.mode === 'party'
          ? 0.8
          : 0.2 +
            (drivers.length ? (lit / drivers.length) * 0.35 : 0.2) +
            close * 0.3 +
            (this.shadow?.world?.me?.rec ? 0.2 : 0)
    this.heat += (goal - this.heat) * (1 - Math.exp(-dt * 0.8))
    audio.intensity = clamp(this.heat, 0, 1)
    audio.loop('hum', 'hum', { gain: 0.07, freq: 55 })
    const near = (k: string) => {
      let g = 0,
        pan = 0
      map.parts.forEach((q) => {
        if (q.k !== k || !p) return
        const d = Math.hypot(q.x + (q.w ?? 1) / 2 - p.x, q.y - p.y),
          n = clamp(1 - d / 15, 0, 1) ** 2
        if (n > g) {
          g = n
          pan = clamp((q.x - p.x) / 14, -0.7, 0.7)
        }
      })
      return { gain: g, pan }
    }
    const beam = near('laser'),
      fan = near('fan'),
      belt = near('belt'),
      field = near('field')
    audio.loop('beam', 'beam', { ...beam, gain: beam.gain * 0.09, freq: 120 })
    audio.loop('fan', 'wind', { ...fan, gain: fan.gain * 0.3, tone: 1.2 })
    audio.loop('belt', 'conveyor', { ...belt, gain: belt.gain * 0.12, freq: 70 })
    audio.loop('field', 'electric', { ...field, gain: field.gain * 0.07, freq: 64 })
    audio.loop('air', 'wind', {
      gain: p && !p.on ? clamp((Math.hypot(p.vx, p.vy) - 9) / 16, 0, 1) * 0.25 : 0,
      tone: 1.8,
    })
  }
}
const tmp = new T.Vector3(),
  tip = new T.Vector2(),
  ray = new T.Raycaster(),
  plane = new T.Plane(new T.Vector3(0, 0, 1), 0),
  moveTo = new T.Matrix4()
// Rigid motion from one portal to its twin. Equal walls turn the body around instead of mirroring it.
function shift(a: Gate, b: Gate) {
  const same = a.nx * b.nx + a.ny * b.ny > 0.5,
    s = same ? 1 : -1
  const n = [-b.nx, -b.ny],
    t = [-b.ny * s, b.nx * s]
  // Columns are the images of the world axes.
  const xx = a.nx * n[0] - a.ny * t[0],
    xy = a.nx * n[1] - a.ny * t[1],
    yx = a.ny * n[0] + a.nx * t[0],
    yy = a.ny * n[1] + a.nx * t[1]
  moveTo.set(
    xx,
    yx,
    0,
    b.x - xx * a.x - yx * a.y,
    xy,
    yy,
    0,
    b.y - xy * a.x - yy * a.y,
    0,
    0,
    same ? -1 : 1,
    0,
    0,
    0,
    0,
    1,
  )
  return moveTo
}
