import * as T from 'three'
import type { Builder, World } from '../common/stage'
import { clamp } from '../common/net'
import type { Sound } from '../common/audio'
import { Flock, climate, toyMaterial } from './kit'
import { Land, ground } from './land'
import { Life, cloth } from './life'
import { building } from './models'
import {
  labels,
  land as plotsOpen,
  output,
  pitch,
  plot,
  producers,
  season,
  side,
  span,
  type Build,
  type Tile,
  type TownView,
} from './shared'

export type Pin = { el: HTMLElement; x: number; y: number; z: number; until?: number }
export type Spot = { town: number; index: number }
// Bridge between the scene and the interface.
export class Controls {
  build?: Build
  selected = -1
  town = 0
  hover?: Spot
  audio?: Sound
  pins = new Map<string, Pin>()
  layer?: HTMLElement
  camera = { x: 0, z: 0, yaw: 0, dist: 34 }
  ready = () => {}
  pick = (_s?: Spot) => {}
  place = (_index: number, _town: number) => {}
  cancel = () => {}
  key = (_code: string) => {}
  hovered = (_s?: Spot) => {}
  look = (_x: number, _z: number, _dist?: number, _turn?: number) => {}
  home = () => {}
  event = (_e: Record<string, unknown>) => {}
  float(text: string, x: number, y: number, z: number, tone = '') {
    if (!this.layer || this.layer.childElementCount > 26) return
    const el = document.createElement('div')
    el.className = 'rc-float ' + tone
    el.innerHTML = '<span></span>'
    el.firstElementChild!.textContent = text
    this.layer.append(el)
    this.pins.set('float' + Math.random(), { el, x, y, z, until: performance.now() + 1700 })
  }
}
const seasons = {
  leaf: [
    new T.Color(1.12, 1.1, 0.95),
    new T.Color(0.95, 1.02, 0.85),
    new T.Color(1.75, 0.98, 0.5),
    new T.Color(1.05, 0.88, 0.75),
  ],
  crop: [
    new T.Color(0.62, 0.95, 0.4),
    new T.Color(0.95, 1.02, 0.6),
    new T.Color(1.12, 0.92, 0.5),
    new T.Color(0.7, 0.55, 0.42),
  ],
  ripe: [0.35, 0.75, 1, 0.08],
}
// Sky, sun and fill for four moments of the match, which lasts one long day.
const hours = [
  { at: 0, horizon: 0xf6dcb8, top: 0x5a9ad2, sun: 0xffe2b0, power: 3.1, fill: 1.05, el: 0.62, az: 0.9 },
  { at: 0.35, horizon: 0xcfe6ee, top: 0x3f8fd0, sun: 0xfff2d8, power: 3.5, fill: 1.15, el: 0.98, az: 0.35 },
  { at: 0.7, horizon: 0xf7c58d, top: 0x5b82bd, sun: 0xffc987, power: 3.2, fill: 0.95, el: 0.55, az: -0.75 },
  { at: 1, horizon: 0xd98a78, top: 0x35437f, sun: 0xffb684, power: 2.5, fill: 0.95, el: 0.3, az: -1.15 },
]
function horn(w: World, low: number, urgent: boolean) {
  const c = w.ctx
  if (!c || !w.props.volume) return
  const notes = urgent ? [1, 1, 1.5] : [1, 1.5]
  notes.forEach((n, i) => {
    const o = c.createOscillator(),
      g = c.createGain(),
      f = c.createBiquadFilter(),
      t = c.currentTime + i * 0.28
    o.type = 'sawtooth'
    o.frequency.setValueAtTime(low * n * 0.96, t)
    o.frequency.linearRampToValueAtTime(low * n, t + 0.07)
    f.type = 'lowpass'
    f.frequency.value = low * 5
    g.gain.setValueAtTime(0.0001, t)
    g.gain.linearRampToValueAtTime(0.09 * w.props.volume, t + 0.05)
    g.gain.exponentialRampToValueAtTime(0.0001, t + (i === notes.length - 1 ? 0.95 : 0.3))
    o.connect(f).connect(g).connect(c.destination)
    o.start(t)
    o.stop(t + 1)
  })
}
type Shown = { kind: Tile | '?'; level: number; born: number }
export const builder =
  (ctl: Controls): Builder =>
  (w) => {
    let v = w.props.state as unknown as TownView
    const me = v.mine.id
    const toy = toyMaterial(),
      towns = v.all.length < 4 && w.opts.rivals === 'fill' ? 4 : v.all.length
    const scenery = new Land(w, towns, toy),
      life = new Life(w, scenery, toy)
    const houses = new Map<string, Flock>(),
      shown = new Map<string, Shown>()
    const model = (kind: Exclude<Tile, ''>, level: number) => {
      const key = kind + level
      let f = houses.get(key)
      if (!f) {
        houses.set(
          key,
          (f = new Flock(w, building(kind, level), toy, kind === 'home' || kind === 'field' ? 90 : 48)),
        )
        f.begin()
      }
      return f
    }
    // Pads mark free land while building, plus one for the cursor and one for the selection.
    const pad = (color: number, opacity: number) => {
      const m = new T.Mesh(
        new T.PlaneGeometry(pitch - 0.7, pitch - 0.7).rotateX(-Math.PI / 2),
        new T.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false }),
      )
      m.visible = false
      w.scene.add(m)
      return m
    }
    const free = Array.from({ length: 30 }, () => pad(0xfff0a8, 0.32)),
      cursor = pad(0x8dff9a, 0.55)
    const ring = w.mesh(
      w.scene,
      new T.TorusGeometry(1.95, 0.05, 6, 4).rotateX(Math.PI / 2).rotateY(Math.PI / 4),
      0xffe08a,
      { glow: 1.4 },
    )
    ring.castShadow = false

    const s = side(me),
      base: [number, number] = [Math.floor(me / 2) * span, s * 12.5]
    const goal = { x: base[0], z: base[1], yaw: s > 0 ? 0 : Math.PI, dist: 33 }
    const cam = { x: base[0], z: 0, yaw: goal.yaw + 0.5, dist: 62 }
    w.camera.fov = 42
    w.camera.near = 0.5
    w.camera.updateProjectionMatrix()
    w.look.ao = 0.9
    w.look.aoRadius = 0.7
    w.look.bloom = 0.4
    w.look.saturation = 1.12
    w.look.shafts = 0.2
    w.shiftScale = 1.6
    w.focus = new T.Vector3()
    const limitX = Math.max(1, Math.ceil(towns / 2) - 1) * span
    ctl.look = (x, z, dist, turn) => {
      goal.x = x
      goal.z = z
      if (dist) goal.dist = dist
      if (turn !== undefined) goal.yaw = (s > 0 ? 0 : Math.PI) + turn
    }
    ctl.home = () => Object.assign(goal, { x: base[0], z: base[1], yaw: s > 0 ? 0 : Math.PI, dist: 33 })
    ctl.audio = w.audio

    const owned = (spot: Spot | undefined): spot is Spot =>
      !!spot && !v.eliminated && v.all[spot.town]?.crown === me
    const spotAt = (x: number, y: number): Spot | undefined => {
      const p = w.floorPoint(x, y, 0.5)
      if (!p) return
      const k = Math.round(p.x / span),
        town = k * 2 + (p.z > 0 ? 1 : 0),
        c = v.all[town]
      if (!c || c.hidden) return
      const col = Math.round((p.x - k * span) / pitch) + 2,
        row = Math.round((Math.abs(p.z) - 8.5) / pitch)
      if (col < 0 || col > 4 || row < 0 || row * 5 >= plotsOpen(c)) return
      return { town, index: row * 5 + col }
    }
    let grab: { p: T.Vector3; x: number; y: number; moved: boolean; button: number; yaw: number } | undefined
    const painted = new Set<number>()
    let inside = false
    w.canvas.addEventListener('pointerleave', () => (inside = false), { signal: w.controller.signal })
    w.canvas.addEventListener('pointerenter', () => (inside = true), { signal: w.controller.signal })
    const drags = () => ctl.build === 'road' || ctl.build === 'wall'
    w.onPointer = (x, y, phase, button) => {
      if (phase === 'cancel') {
        grab = undefined
        return
      }
      inside = true
      const spot = spotAt(x, y)
      if (spot?.town !== ctl.hover?.town || spot?.index !== ctl.hover?.index) {
        ctl.hover = spot
        ctl.hovered(spot)
      }
      if (phase === 'down') {
        const p = w.floorPoint(x, y)
        if (!p) return
        grab = { p, x, y, moved: false, button, yaw: goal.yaw }
        painted.clear()
        if (button === 0 && drags() && owned(spot) && !v.all[spot.town].look[spot.index]) {
          painted.add(spot.town * 30 + spot.index)
          ctl.place(spot.index, spot.town)
        }
      } else if (phase === 'move' && grab) {
        if (Math.hypot(x - grab.x, y - grab.y) > 0.018) grab.moved = true
        if (!grab.moved) return
        if (grab.button === 2) goal.yaw = grab.yaw - (x - grab.x) * 2.2
        else if (painted.size) {
          if (
            owned(spot) &&
            !painted.has(spot.town * 30 + spot.index) &&
            !v.all[spot.town].look[spot.index]
          ) {
            painted.add(spot.town * 30 + spot.index)
            ctl.place(spot.index, spot.town)
          }
        } else {
          const p = w.floorPoint(x, y)
          if (p) {
            goal.x += clamp(grab.p.x - p.x, -6, 6)
            goal.z += clamp(grab.p.z - p.z, -6, 6)
            cam.x = goal.x
            cam.z = goal.z
            place()
          }
        }
      } else if (phase === 'up' && grab) {
        if (!grab.moved && !painted.size) {
          if (grab.button === 2) ctl.cancel()
          else if (ctl.build && owned(spot) && !v.all[spot.town].look[spot.index])
            ctl.place(spot.index, spot.town)
          else ctl.pick(spot)
        }
        grab = undefined
      }
    }
    w.onWheel = (d) => {
      const before = w.floorPoint(w.mx, w.my)
      const next = clamp(goal.dist * Math.exp(d * 0.0011), 13, 74)
      if (before && next < goal.dist) {
        // Zoom toward the cursor
        const f = 1 - next / goal.dist
        goal.x += (before.x - goal.x) * f
        goal.z += (before.z - goal.z) * f
      }
      goal.dist = next
    }
    w.onKey = (k) => {
      if (k === 'Space') ctl.home()
      ctl.key(k)
    }
    w.onLook = (dx, dy) => {
      goal.yaw -= dx * 0.003
      goal.dist = clamp(goal.dist * (1 + dy * 0.002), 13, 74)
    }
    function place() {
      const el = 0.52 + clamp((cam.dist - 13) / 60, 0, 1) * 0.45,
        flat = Math.cos(el) * cam.dist
      const x = cam.x + Math.sin(cam.yaw) * flat,
        z = cam.z + Math.cos(cam.yaw) * flat
      w.camera.position.set(x, Math.max(ground(x, z) + 2, Math.sin(el) * cam.dist), z)
      w.camera.lookAt(cam.x, 0.6, cam.z)
      w.camera.updateMatrixWorld()
    }

    let second = v.seconds,
      since = 0,
      sky = -99,
      beat = -1,
      rain = 0,
      danger = false
    const sunColor = new T.Color(),
      mixed = new T.Color(),
      point = new T.Vector3()
    const hour = (p: number) => {
      let i = 0
      while (i < hours.length - 2 && p > hours[i + 1].at) i++
      return [
        hours[i],
        hours[i + 1],
        clamp((p - hours[i].at) / (hours[i + 1].at - hours[i].at), 0, 1),
      ] as const
    }
    function atmosphere(now: number, dt: number, time: number) {
      const p = clamp(now / v.limit, 0, 1),
        [a, b, f] = hour(p)
      sunColor.setHex(a.sun).lerp(mixed.setHex(b.sun), f)
      const damp = 1 - rain * 0.45
      w.light.color.copy(sunColor)
      w.light.intensity = (a.power + (b.power - a.power) * f) * damp
      w.hemi.intensity = a.fill + (b.fill - a.fill) * f
      climate.time.value = w.props.reducedMotion ? 0 : time
      climate.night.value = clamp((p - 0.68) / 0.24, 0, 1)
      w.look.exposure = 1.02 - climate.night.value * 0.06
      if (Math.abs(now - sky) > 7) {
        sky = now
        const horizon = mixed.setHex(a.horizon).lerp(new T.Color(b.horizon), f).getHex(),
          top = mixed.setHex(a.top).lerp(new T.Color(b.top), f).getHex(),
          el = a.el + (b.el - a.el) * f,
          az = a.az + (b.az - a.az) * f
        w.sky(horizon, 185, 62, { top, clouds: 0.5, sun: sunColor.getHex(), ground: 0x4a5a34 })
        w.relight(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el) * 0.8)
      }
      const at = p * 4,
        i = Math.min(3, Math.floor(at)),
        n = Math.min(3, i + 1),
        k = clamp((at - i - 0.75) * 4, 0, 1)
      climate.leaf.value.copy(seasons.leaf[i]).lerp(seasons.leaf[n], k)
      climate.crop.value.copy(seasons.crop[i]).lerp(seasons.crop[n], k)
      climate.ripe.value = seasons.ripe[i] + (seasons.ripe[n] - seasons.ripe[i]) * k
      climate.snow.value = i === 3 ? 1 : i === 2 ? k : 0
      const wetSpell = i !== 3 && i !== 1 && Math.sin(Math.floor(now / 26) * 12.9 + 4) > 0.45
      rain += ((wetSpell ? 1 : 0) - rain) * Math.min(1, dt * 0.5)
      climate.wet.value = rain
      if (rain > 0.2 && !w.props.reducedMotion)
        w.fx.emit(cam.x, 13, cam.z, {
          sprite: 'drop',
          n: 7,
          area: 24,
          color: 0xcfe6f5,
          size: 0.055,
          life: 0.62,
          speed: 24,
          dir: [0.1, -1, 0],
          spread: 0,
          alpha: 0.4 * rain,
          stretch: 0.03,
        })
      if (climate.snow.value > 0.3 && !w.props.reducedMotion && Math.random() < 0.7)
        w.fx.emit(cam.x, 10, cam.z, {
          sprite: 'glow',
          n: 2,
          area: 26,
          color: 0xffffff,
          size: 0.12,
          life: 7,
          speed: 1.6,
          dir: [0.3, -1, 0.1],
          spread: 0.25,
          alpha: 0.85,
        })
      if (climate.snow.value > 0 && climate.snow.value < 0.9 && Math.random() < 0.3)
        w.fx.burst('leaves', cam.x + (Math.random() - 0.5) * 30, 3, cam.z + (Math.random() - 0.5) * 30, {
          n: 1,
        })
    }
    function town(time: number, dt: number) {
      for (const c of v.all) {
        if (c.hidden) continue
        const cx = Math.floor(c.id / 2) * span
        if (Math.abs(cx - cam.x) > 34 + cam.dist * 0.9) continue
        const yaw = side(c.id) > 0 ? Math.PI : 0,
          own = c.crown === me && !v.eliminated,
          near = Math.abs(cx - cam.x) < 20
        for (let i = 0; i < plotsOpen(c); i++) {
          const kind = c.look[i],
            key = c.id + ':' + i,
            [x, z] = plot(c.id, i),
            level = kind === 'wonder' ? 0 : c.levels[i]
          let was = shown.get(key)
          if (!was || was.kind !== kind || was.level !== level) {
            const fresh = was && kind && was.kind !== '?' && kind !== '?'
            shown.set(key, (was = { kind, level, born: fresh ? time : -99 }))
            if (fresh && near) {
              w.sfx('place', { x, z }, { range: 80 })
              w.fx.burst('dust', x, 0.2, z, { n: 14, area: 1.4, size: 0.6 })
            }
          }
          if (!kind) {
            if (own) life.flock('stakes').put(x, 0, z, 0, 1, 1, cloth[c.crown])
            continue
          }
          const age = time - was.born,
            rise = age / 2.6
          let tall = 1,
            wide = 1
          if (rise < 1) {
            // Rises in three steps behind scaffolding, then settles
            const f = clamp(rise * 1.15, 0, 1),
              stage = Math.floor(f * 3) / 3 + (1 - (1 - ((f * 3) % 1)) ** 3) / 3
            tall = Math.max(0.05, Math.min(1, stage))
            life.flock('scaffold').put(x, 0, z, yaw)
            if (near && Math.random() < dt * 5) {
              w.sfx('hammer', { x, z }, { gain: 0.5, range: 70 })
              w.fx.burst('dust', x + Math.random() - 0.5, tall * 1.5, z + Math.random() - 0.5, {
                n: 2,
                size: 0.25,
              })
            }
          } else if (rise < 1.2) {
            const k = (rise - 1) / 0.2
            tall = 1 + Math.sin(k * Math.PI * 2) * 0.09 * (1 - k)
            wide = 1 - Math.sin(k * Math.PI * 2) * 0.05 * (1 - k)
            if (age - dt < 2.6 && near) {
              w.fx.burst('dust', x, 0.15, z, { n: 12, area: 1.6, size: 0.5 })
              if (own) w.audio.play(kind === 'wonder' ? 'star' : 'success', { gain: 0.45 })
              if (kind === 'wonder') w.fx.burst('confetti', x, 3, z)
            }
          }
          if (kind === '?') {
            life.flock('shroud').put(x, 0, z, yaw, 1, 1, cloth[c.crown])
            continue
          }
          const broken = c.city?.broken.includes(i),
            fire = c.fires.find((f) => f.index === i)
          model(kind, level).put(
            x,
            0,
            z,
            yaw,
            wide,
            tall * (broken ? 0.86 : 1),
            cloth[c.crown],
            0,
            0,
            0,
            broken ? 0.85 : fire ? 0.4 : 0,
            broken ? 0.05 : 0,
          )
          const turn = yaw ? -1 : 1
          if (kind === 'field' && level && rise > 1)
            life
              .flock('sails')
              .spin(x - 0.62 * turn, 1.65, z + 0.06 * turn, yaw, time * 1.1 + i, 0.95, cloth[c.crown])
          if (kind === 'woodmill' && rise > 1)
            life
              .flock('saw')
              .spin(x - 0.05 * turn, 0.62, z - 0.2 * turn, yaw + Math.PI / 2, broken ? 0 : time * 9, 0.9)
          if (fire) {
            if (Math.random() < 0.55)
              w.fx.burst(
                'fire',
                x + (Math.random() - 0.5) * 1.5,
                0.7 + Math.random(),
                z + (Math.random() - 0.5) * 1.2,
                { n: 2, size: 0.55 + fire.heat * 0.14 },
              )
            if (Math.random() < 0.12) w.fx.burst('smoke', x, 2, z, { n: 1, size: 0.9 })
          } else if (near && rise > 1 && w.props.reducedMotion !== true) {
            if ((kind === 'home' || kind === 'hall' || kind === 'market') && Math.random() < dt * 0.9)
              w.fx.emit(x + 0.5 * turn, 1.9 + level * 0.4, z - 0.2 * turn, {
                sprite: 'smoke',
                n: 1,
                color: 0xe6e2da,
                size: 0.22,
                grow: 4,
                life: 3,
                speed: 0.6,
                dir: [0.35, 1, 0.1],
                spread: 0.12,
                gravity: -0.15,
                alpha: 0.32,
              })
            if (kind === 'woodmill' && Math.random() < dt * 2)
              w.fx.emit(x, 0.7, z, {
                sprite: 'chip',
                n: 1,
                color: 0xe5c08a,
                size: 0.07,
                life: 0.8,
                speed: 1.6,
                gravity: 5,
              })
            if (cam.dist < 40 && Math.random() < dt * 0.05 && producers[kind])
              w.sfx(
                kind === 'mine'
                  ? 'hammer'
                  : kind === 'woodmill'
                    ? 'wood'
                    : kind === 'market'
                      ? 'coin'
                      : 'swipe',
                { x, z },
                { gain: 0.22, range: 55 },
              )
          }
        }
      }
    }
    // Ghost of the chosen building and the glow under free plots.
    function plan(time: number) {
      const { build, hover } = ctl
      const selected = v.all[ctl.town] ?? v.all[me]
      const site = owned(hover) ? v.all[hover.town] : selected
      let n = 0
      if (build && !v.eliminated)
        for (let i = 0; i < plotsOpen(site); i++) {
          if (site.look[i]) continue
          const [x, z] = plot(site.id, i),
            m = free[n++]
          m.position.set(x, 0.07, z)
          ;(m.material as T.MeshBasicMaterial).opacity = 0.25 + Math.sin(time * 4 + i) * 0.07
        }
      free.forEach((m, i) => (m.visible = i < n))
      cursor.visible = !!hover && (owned(hover) || !build)
      if (hover) {
        const [x, z] = plot(hover.town, hover.index),
          taken = owned(hover) && !!site.look[hover.index]
        cursor.position.set(x, 0.1, z)
        const paint = cursor.material as T.MeshBasicMaterial
        paint.color.setHex(build ? (taken ? 0xff6a55 : 0x7dff8c) : 0xffffff)
        paint.opacity = build ? 0.55 : 0.2
        if (build && !taken && owned(hover))
          model(build, 0).put(
            x,
            0.12 + Math.sin(time * 5) * 0.05,
            z,
            side(site.id) > 0 ? Math.PI : 0,
            0.97,
            0.97,
            cloth[me],
          )
      }
      ring.visible = ctl.selected >= 0
      if (ring.visible) {
        const [x, z] = plot(selected.id, ctl.selected)
        ring.position.set(x, 0.16 + Math.sin(time * 4) * 0.04, z)
      }
    }
    function pins() {
      const { clientWidth: width, clientHeight: height } = w.canvas,
        now = performance.now()
      for (const [k, p] of ctl.pins) {
        if (p.until && p.until < now) {
          p.el.remove()
          ctl.pins.delete(k)
          continue
        }
        point.set(p.x, p.y, p.z).project(w.camera)
        const hidden = point.z > 1 || Math.abs(point.x) > 1.15 || Math.abs(point.y) > 1.2
        p.el.style.visibility = hidden ? 'hidden' : 'visible'
        if (!hidden)
          p.el.style.transform = `translate(${(((point.x + 1) / 2) * width).toFixed(1)}px, ${(((1 - point.y) / 2) * height).toFixed(1)}px)`
      }
    }
    function harvest() {
      const year = season(v.seconds, v.limit)
      const site = v.all[ctl.town]?.city ?? v.mine
      if (v.eliminated) return
      site.plots.forEach((p, i) => {
        const n = output(site, i, year),
          job = producers[p]
        if (!n || !job) return
        const [x, z] = plot(site.id, i)
        ctl.float('+' + n + ' ' + labels[job.good].toLowerCase(), x, 1.9, z, 'is-' + job.good)
      })
    }
    ctl.event = (e) => {
      const town = Number(e.town ?? e.to ?? e.from ?? 0),
        x = Math.floor(town / 2) * span,
        z = side(town) * 12
      if (e.type === 'horn') horn(w, e.to === me ? 165 : 220, e.to === me)
      else if (e.type === 'water') {
        const [px, pz] = plot(town, Number(e.index) || 0)
        w.fx.burst('splash', px, 1.6, pz, { n: 26, speed: 4 })
        w.fx.burst('steam', px, 1, pz)
        w.sfx('splash', { x: px, z: pz }, { range: 90 })
      } else if (e.type === 'banner') {
        w.fx.burst(e.kind === 'valor' ? 'magic' : 'confetti', x, 4, z, { n: 70, area: 5 })
        w.sfx(e.kind === 'valor' ? 'powerup' : 'cheer', { x, z }, { range: 90 })
        if (town === me && e.kind === 'harvest') harvest()
      } else if (e.type === 'quest') {
        w.fx.burst('confetti', x, 5, z, { n: 60, area: 4 })
        w.audio.play(town === me ? 'success' : 'notify')
      } else if (e.type === 'fanfare') {
        horn(w, 262, true)
        for (const id of v.winners)
          w.fx.burst('confetti', Math.floor(id / 2) * span, 6, side(id) * 14, { n: 120, area: 8 })
      } else if (e.type === 'betray') w.audio.play('thunder', { gain: 0.6 })
      else if (e.type === 'pact') w.audio.play('bell', { gain: 0.6 })
      else if (e.type === 'skirmish') w.sfx('clank', { x: Number(e.bridge) * span, z: 0 }, { range: 90 })
      else if (e.type === 'decree') w.audio.play('notify')
    }
    place()
    ctl.ready()
    return (dt, time) => {
      v = w.props.state as unknown as TownView
      if (v.seconds !== second) {
        second = v.seconds
        since = 0
        if (second % 6 === 0) harvest()
      }
      since = Math.min(1, since + dt)
      const now = second + (v.locked ? 1 : since)
      // Hidden settlements stay wild grass until the river opens.
      v.all.forEach((c) => (scenery.tiers.value[c.id] = c.hidden ? -3 : c.tier))

      const speed = goal.dist * 0.85 * dt
      let px = w.steer,
        pz = -w.throttle
      if (inside && document.hasFocus() && !grab && !w.props.paused) {
        if (Math.abs(w.mx) > 0.992) px += Math.sign(w.mx)
        if (Math.abs(w.my) > 0.988) pz -= Math.sign(w.my)
      }
      const c = Math.cos(goal.yaw),
        n = Math.sin(goal.yaw)
      goal.x = clamp(goal.x + (px * c + pz * n) * speed, -16, limitX + 16)
      goal.z = clamp(goal.z + (pz * c - px * n) * speed, -34, 34)
      if (v.phase === 'settle') {
        goal.x = clamp(goal.x, base[0] - 10, base[0] + 10)
        goal.z = clamp(goal.z, base[1] - 10, base[1] + 10)
        goal.dist = Math.min(goal.dist, 44)
      }
      goal.yaw += (w.key('KeyE') - w.key('KeyQ')) * dt * 1.5
      const f = 1 - Math.exp(-dt * (v.seconds < 3 ? 2.6 : 9))
      cam.x += (goal.x - cam.x) * f
      cam.z += (goal.z - cam.z) * f
      cam.dist += (goal.dist - cam.dist) * f
      cam.yaw += (goal.yaw - cam.yaw) * f
      place()
      Object.assign(ctl.camera, cam)
      w.focus!.set(cam.x, 0, cam.z)
      w.shadowRadius = clamp(cam.dist * 0.85, 18, 46)

      atmosphere(now, dt, time)
      houses.forEach((h) => h.begin())
      life.begin()
      town(time, dt)
      plan(time)
      life.update(v, now, dt, time, w.focus!, cam.dist)
      life.end()
      houses.forEach((h) => h.end())
      pins()

      const tick = Math.floor(time * 2)
      if (tick !== beat) {
        beat = tick
        const fight = v.raids.some((r) => (r.to === me || r.from === me) && r.arrive - now < 9)
        if (fight !== danger || tick % 20 === 0)
          w.audio.music(fight ? 'battle' : 'medieval', fight ? 0.9 : 0.6)
        danger = fight
        const close = clamp(1.3 - cam.dist / 60, 0.15, 1),
          crowd = v.all[clamp(Math.round(cam.x / span) * 2 + (cam.z > 0 ? 1 : 0), 0, v.all.length - 1)]
        w.audio.loop('town', 'crowd', { gain: close * Math.min(0.09, crowd.people * 0.0022) })
        w.audio.loop('river', 'sea', { gain: 0.07 * clamp(1.2 - Math.abs(cam.z) / 26, 0.15, 1) })
        w.audio.loop('rain', 'rain', { gain: rain * 0.12 })
        const flames = v.all.reduce((k, c) => k + c.fires.length, 0)
        w.audio.loop('fire', 'fire', { gain: Math.min(0.16, flames * 0.07) })
      }
    }
  }
