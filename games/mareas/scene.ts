import * as T from 'three'
import { clamp, gap, inks } from '../common/net'
import { Ribbon, label } from '../common/fx'
import type { Sound } from '../common/audio'
import type { Root, World } from '../common/stage'
import { Caddie, type Mood } from './caddie'
import { Clay, canvasMap, discard } from './clay'
import { emotes, powers, skins, trails, type Power, type Skin } from './gear'
import {
  floor,
  holes,
  idle,
  inZone,
  limit,
  radius,
  sea,
  shoot,
  size,
  step,
  surface,
  type Ball,
  type Bump,
} from './green'
import { Sim, type Shown } from './sim'
import { buildGreen, type Green } from './turf'
import { heading, way, type Spot } from './way'
import { backdrop } from './world'
import type { View } from './server'

export type Local = {
  shots: number
  ready: boolean
  sunk: boolean
  wet: boolean
  rolling: boolean
  intro: boolean
  above: boolean
}
export type Note = { text: string; tone?: 'good' | 'bad' | 'info' }
// Bridge between the canvas and the React interface
export class Link {
  audio?: Sound
  power = 0.5
  angle = 0
  fire = () => {}
  use = () => {}
  above = () => {}
  onPower?: (p: number, held: boolean) => void
  onLocal?: (l: Local) => void
  onNote?: (n: Note) => void
  aimed = false
  turned = false
}
export const inkOf = (s: View, id: string) =>
  inks[
    Math.max(
      0,
      s.who.findIndex((q) => q.id === id),
    ) % inks.length
  ]
const tmp = new T.Vector3(),
  up = new T.Vector3(0, 1, 0)
function skinMap(q: Skin) {
  const css = (n: number) => '#' + n.toString(16).padStart(6, '0')
  return canvasMap(256, 128, (g) => {
    g.fillStyle = css(q.a)
    g.fillRect(0, 0, 256, 128)
    g.fillStyle = g.strokeStyle = css(q.b)
    if (q.pattern === 'stripe') for (let i = 0; i < 6; i += 2) g.fillRect(i * 42.7, 0, 42.7, 128)
    if (q.pattern === 'half') g.fillRect(0, 42, 256, 44)
    if (q.pattern === 'dots')
      for (let i = 0; i < 18; i++) {
        g.beginPath()
        g.ellipse((i * 83) % 256, 24 + ((i * 37) % 84), 13, 11, 0, 0, 7)
        g.fill()
      }
    if (q.pattern === 'swirl') {
      g.lineWidth = 15
      for (let i = -2; i < 6; i++) {
        g.beginPath()
        for (let y = 0; y <= 128; y += 6) g.lineTo(i * 64 + y * 0.8 + Math.sin(y * 0.07) * 16, y)
        g.stroke()
      }
    }
    if (q.pattern === 'plain') {
      // Dimples and one mark make the roll readable
      g.fillStyle = '#0001'
      for (let y = 6; y < 128; y += 11)
        for (let x = (y % 22) / 2; x < 256; x += 11) {
          g.beginPath()
          g.arc(x, y, 3, 0, 7)
          g.fill()
        }
      g.fillStyle = q.metal ? '#8a5a12' : '#ff6a4d'
      g.fillRect(0, 60, 256, 8)
    }
  })
}
type Actor = {
  root: Root
  ball: T.Mesh<T.SphereGeometry, T.MeshStandardMaterial>
  skin: number
  caddie: Caddie
  trail?: Ribbon
  color: number
  name?: T.Sprite
  emote?: { s: T.Sprite; t: number }
  bubble: T.Mesh
  glow: T.Mesh
  sunk: number
  stood: Spot
  moved: number
  wave: number
  look: Shown
  warm: number // frames that draw hidden parts tiny, so their shaders are ready
}
export function makeScene(link: Link) {
  return (w: World) => {
    const first = w.s as View,
      course = Math.floor(first.at / 9),
      clock = { value: 0 }
    const back = backdrop(w, course, clock)
    w.camera.fov = 40
    w.camera.updateProjectionMatrix()
    w.shadowRadius = 17
    link.audio = w.audio
    w.audio.music(course === 0 ? 'ocean' : course === 1 ? 'lofi' : 'cozy', 0.75)
    let green: Green | undefined,
      built = -1,
      route: Spot[] = [],
      cheer = 0,
      yaw = 0,
      wantYaw = 0,
      pitch = 0.5,
      dist = 10.6,
      above = false,
      intro = 0,
      free = 0, // seconds since the player turned the camera
      drag: { x: number; y: number } | undefined,
      orbit: { x: number; y: number } | undefined,
      wasReady = false,
      localKey = '',
      ace = 0,
      lastShots = 0,
      t = 0
    const actors = new Map<string, Actor>(),
      focus = new T.Vector3(0, 0, -3),
      eye = new T.Vector3(0, 6, 7),
      gaze = new T.Vector3(),
      lookAt = new T.Vector3(0, 0, -4),
      at: Shown = { x: 0, y: 0, z: 0 },
      view = () => w.props.state as View
    const hear = (e: Bump) => {
      const b = e.b,
        mine = b.id === w.id,
        gain = (mine ? 1 : 0.45) * clamp(e.v / 7, 0.12, 1),
        spot = { x: b.x, y: b.y, z: b.z },
        play = (n: Parameters<World['sfx']>[0], g: number, rate = 1) =>
          w.sfx(n, spot, { gain: g, rate, range: 40 })
      if (e.k === 'rail') {
        play('wood', gain * 0.9, 1.15 + e.v * 0.03)
        if (e.v > 3) w.fx.burst('dust', b.x, b.y, b.z, { n: 3, size: 0.12, speed: 0.8, alpha: 0.35 })
      } else if (e.k === 'stone') play('tap', gain, 0.8)
      else if (e.k === 'kick') {
        play('pop', gain * 0.9, 0.8)
        green?.props
          .filter((p) => p.at && p.hit && Math.hypot(p.at.x - b.x, p.at.z - b.z) < 1)
          .forEach((p) => p.hit!(e.v))
        w.fx.burst('magic', b.x, b.y, b.z, { n: 7, size: 0.16 })
      } else if (e.k === 'land') {
        play('stepGrass', gain * 1.2)
        if (e.v > 2.4) w.fx.burst('dust', b.x, b.y - 0.1, b.z, { n: 5, size: 0.16, speed: 1, alpha: 0.4 })
      } else if (e.k === 'rim') play('clank', gain * 0.35, 1.9)
      else if (e.k === 'tube') {
        const cannon = holes[built]?.tracks[0]?.plan
        if (cannon?.k === 'tube' && cannon.look === 'cannon' && b.track < 0) {
          play('blast', 0.6)
          w.fx.burst('smoke', b.x, b.y, b.z, {
            n: 9,
            size: 0.4,
            color: [0xffffff, 0xdfe6ee],
            dir: [0, 0.6, -1],
            speed: 4,
          })
          w.fx.burst('flash', b.x, b.y, b.z)
          w.shake(0.35)
        } else play('whoosh', 0.35, 1.3)
      } else if (e.k === 'jet') {
        play('bubble', 0.8)
        w.fx.burst('splash', b.x, b.y, b.z, { n: 14 })
      } else if (e.k === 'ball') {
        play('snap', gain, 1.2)
        w.fx.burst('sparks', b.x, b.y + 0.1, b.z, { n: 6, size: 0.04, speed: 3 })
      } else if (e.k === 'splash') {
        play(course === 2 ? 'bubble' : 'splash', 0.7)
        w.fx.burst('splash', b.x, sea + 0.1, b.z, { n: 30 })
        w.fx.emit(b.x, sea + 0.06, b.z, {
          sprite: 'ring',
          n: 1,
          color: 0xffffff,
          size: 0.5,
          grow: 5,
          life: 0.8,
          speed: 0,
          alpha: 0.6,
        })
      } else if (e.k === 'cup') {
        play('plop', 0.9)
        for (const [i, r] of [1.5, 1.3, 1.7].entries())
          window.setTimeout(() => play('tap', 0.35 - i * 0.09, r), 60 + i * 75)
        w.fx.burst('confetti', b.x, b.y + 0.5, b.z, {
          n: b.shots === 1 ? 130 : 46,
          size: 0.1,
          speed: b.shots === 1 ? 8 : 5,
        })
        cheer = b.shots === 1 ? 1.6 : 1
        play(b.shots === 1 ? 'star' : 'success', 0.6)
        w.sfx('cheer', undefined, { gain: b.shots === 1 ? 0.5 : 0.22 })
        if (b.shots === 1 && mine) ace = w.props.reducedMotion ? 0 : 3.2
      }
    }
    const putt = (b: Ball) => {
      const fast = Math.hypot(b.vx, b.vz)
      w.sfx('wood', b, { gain: clamp(fast / 11, 0.2, 0.9), rate: 1.7, range: 40 })
      w.sfx('swipe', b, { gain: 0.2 + fast / 40, range: 30 })
      w.fx.burst('dust', b.x, b.y - 0.1, b.z, { n: Math.ceil(fast / 3), size: 0.14, speed: 1.2, alpha: 0.45 })
      actors.get(b.id)?.caddie.putt()
    }
    const sim = new Sim(w.id, w.opts.bump !== 'off' || w.opts.party === 'on', hear, putt)

    // Aim guide
    const dots = new T.InstancedMesh(
        new T.SphereGeometry(0.5, 10, 6),
        new T.MeshBasicMaterial({ transparent: true, opacity: 0.92, depthWrite: false }),
        40,
      ),
      band = new T.Mesh(
        new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(0, 0, 0.5),
        new T.MeshBasicMaterial({ transparent: true, opacity: 0.85, depthTest: false, side: T.DoubleSide }),
      ),
      halo = new T.Mesh(
        new T.RingGeometry(0.27, 0.33, 36).rotateX(-Math.PI / 2),
        new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, depthWrite: false }),
      )
    dots.frustumCulled = false
    dots.renderOrder = 12
    band.renderOrder = 11
    halo.renderOrder = 10
    w.scene.add(dots, band, halo)
    const m4 = new T.Matrix4(),
      q0 = new T.Quaternion(),
      v0 = new T.Vector3(),
      tint = new T.Color(),
      heat = (p: number) => tint.setHSL(0.36 - 0.36 * p, 0.95, 0.56)
    const ready = () => {
      const s = view(),
        b = sim.mine
      return s.phase === 'play' && !!b && idle(b) && b.shots < limit
    }
    const setPower = (p: number, held = false) => {
      link.power = clamp(p, 0.035, 1)
      link.onPower?.(link.power, held)
    }
    const fire = () => {
      if (!ready()) return
      intro = 0
      const n = sim.frame
      if (sim.shoot(link.angle, link.power)) {
        w.send({ type: 'shoot', x: link.angle, z: link.power, n })
        if (link.power > 0.85) w.shake(0.12)
      }
    }
    link.fire = fire
    link.use = () => {
      const s = view(),
        me = s.who.find((q) => q.id === w.id)
      if (me?.item && s.phase === 'play') w.send({ type: 'power' })
    }
    link.above = () => {
      above = !above
      intro = 0
    }
    w.onKey = (k) => {
      if (k.startsWith('Mouse')) return
      if (k === 'Space') {
        if (intro > 0) intro = 0
        else fire()
      }
      if (k === 'KeyV') link.above()
      if (k === 'KeyF') link.use()
      if (/^Digit[1-8]$/.test(k)) w.send({ type: 'emote', n: +k[5] - 1 })
    }
    window.addEventListener('keydown', (e) => e.code === 'Escape' && (drag = undefined), {
      signal: w.controller.signal,
    })
    const turn = (dx: number, dy: number) => {
      yaw += dx
      pitch = clamp(pitch + dy, 0.2, 1.35)
      free = 0
      link.turned = true
    }
    w.onLook = (dx, dy) => turn(dx * 0.0032, dy * 0.0024)
    w.onWheel = (d) => (dist = clamp(dist * Math.exp(d * 0.0011), 4, 20))
    w.onPointer = (x, y, phase, button) => {
      if (phase === 'cancel') return void (drag = orbit = undefined)
      if (phase === 'down') {
        if (intro > 0) intro = 0
        if (button === 0 && ready() && !above) drag = { x, y }
        else {
          drag = undefined
          orbit = { x, y }
        }
        return
      }
      if (orbit) {
        turn((x - orbit.x) * -1.5, (orbit.y - y) * 0.9)
        orbit = { x, y }
        if (phase === 'up') orbit = undefined
        return
      }
      if (!drag) return
      const dx = (x - drag.x) * w.camera.aspect,
        dy = drag.y - y,
        l = Math.hypot(dx, dy)
      const f = clamp((l - 0.03) / 0.85, 0, 1)
      if (l > 0.03) {
        link.angle = yaw + Math.atan2(-dx, dy)
        setPower(f ** 1.25, true)
      }
      if (phase === 'up') {
        drag = undefined
        link.onPower?.(link.power, false)
        if (f ** 1.25 >= 0.035) fire()
      }
    }
    const nameOf = (id: string) => w.props.players.find((p) => p.id === id)?.name ?? 'Player'
    const unsubscribe = w.props.subscribe((e) => {
      if (!e || typeof e !== 'object') return
      const a = actors.get(e.id),
        who = e.id === w.id ? 'You' : nameOf(e.id)
      if (e.type === 'emote' && a && emotes[e.n]) {
        if (a.emote) drop(a.emote.s)
        const s = label(emotes[e.n], {
          size: 0.95,
          stroke: '',
          font: "60px 'Segoe UI Emoji','Apple Color Emoji','Noto Color Emoji',sans-serif",
        })
        w.scene.add(s)
        a.emote = { s, t: 0 }
        if (e.n === 0) a.wave = 1.6
        w.audio.play('pop', { gain: 0.3 })
      }
      if (e.type === 'pearl') {
        const b = sim.balls.get(e.id)
        if (b) w.fx.burst('magic', b.x, b.y + 0.2, b.z, { n: 24 })
        w.audio.play('coin', { gain: e.id === w.id ? 0.7 : 0.25 })
        link.onNote?.({ text: who + (e.fresh ? ' found a new pearl' : ' picked up a pearl'), tone: 'good' })
      }
      if (e.type === 'crate') {
        w.fx.burst('magic', e.x, 0.6, e.z, { n: 16, color: powers[e.kind as Power]?.color })
        w.audio.play('powerup', { gain: e.id === w.id ? 0.5 : 0.15 })
      }
      if (e.type === 'power') {
        const p = powers[e.kind as Power]
        if (!p) return
        w.fx.burst('shock', e.x, 0.4, e.z, { color: p.color, grow: e.kind === 'gust' ? 22 : 8 })
        w.sfx(e.kind === 'gust' ? 'dash' : e.kind === 'swap' ? 'portal' : 'powerup', undefined, { gain: 0.5 })
        link.onNote?.({ text: who + ' used ' + p.name.toLowerCase(), tone: 'info' })
      }
    })
    w.controller.signal.addEventListener('abort', unsubscribe)
    const drop = (s: T.Sprite) => {
      s.removeFromParent()
      s.material.map?.dispose()
      s.material.dispose()
    }
    const actor = (id: string, n: number, color: number): Actor => {
      const root = w.group(w.scene),
        ball = new T.Mesh(new T.SphereGeometry(1, 32, 20), new T.MeshStandardMaterial({ roughness: 0.28 }))
      ball.castShadow = ball.receiveShadow = true
      const bubble = new T.Mesh(
          new T.SphereGeometry(0.42, 20, 14),
          new T.MeshStandardMaterial({
            color: 0xd8fbff,
            transparent: true,
            opacity: 0.3,
            roughness: 0.05,
            depthWrite: false,
          }),
        ),
        glow = new T.Mesh(
          new T.TorusGeometry(0.3, 0.03, 8, 30),
          new T.MeshBasicMaterial({ color: powers.magnet.color }),
        )
      root.add(ball, bubble)
      w.scene.add(glow)
      let name: T.Sprite | undefined
      if (id !== w.id) {
        name = label(nameOf(id), { size: 0.34, plate: '#0f2a33d0', stroke: '', color: '#fff' })
        w.scene.add(name)
      }
      return {
        root,
        ball,
        skin: -1,
        caddie: new Caddie(w, n, color),
        color,
        name,
        bubble,
        glow,
        sunk: -1,
        stood: { x: -0.6, z: -1.5 },
        moved: 0,
        wave: 0,
        look: { x: 0, y: 0, z: 0 },
        warm: 8,
      }
    }
    const remove = (a: Actor) => {
      a.caddie.dispose()
      a.trail?.dispose()
      if (a.name) drop(a.name)
      if (a.emote) drop(a.emote.s)
      discard(w, a.root)
      discard(w, a.glow)
    }
    const solid = (x: number, z: number) => {
      const h = holes[built]
      if (!floor(h, x, z, sim.frame / 60)) return undefined
      return surface.flat ? surface.y : h.height(x, z)
    }
    const drawActor = (b: Ball, n: number, s: View, dt: number) => {
      let a = actors.get(b.id)
      if (!a)
        actors.set(
          b.id,
          (a = actor(
            b.id,
            Math.max(
              0,
              s.who.findIndex((q) => q.id === b.id),
            ),
            inkOf(s, b.id),
          )),
        )
      const who = s.who.find((q) => q.id === b.id),
        h = holes[built],
        [skin, trail, hat] = who?.look ?? [0, 0, 0]
      if (skin !== a.skin) {
        a.skin = skin
        const q = skins[skin] ?? skins[0],
          m = a.ball.material
        m.map?.dispose()
        m.map = skinMap(q)
        m.metalness = q.metal ?? 0
        m.roughness = q.metal ? 0.22 : 0.3
        m.emissive.setHex(q.glow ? q.a : 0)
        m.emissiveIntensity = q.glow ?? 0
        m.needsUpdate = true
      }
      a.caddie.wear(hat)
      const c = trails[trail]
      if (trail && a.trail?.o.color !== c?.color) {
        a.trail?.dispose()
        a.trail = new Ribbon(w.scene, { color: c.color, width: 0.24, life: 0.55, alpha: 0.75, hdr: 1.25 })
      } else if (!trail) {
        a.trail?.dispose()
        a.trail = undefined
      }
      const p = sim.shown(b, a.look),
        r = size(b),
        speed = Math.hypot(b.vx, b.vy, b.vz)
      // Roll from the simulated spin
      const spin = Math.hypot(b.wx, b.wy, b.wz)
      if (spin > 0.01)
        a.ball.quaternion.premultiply(
          q0.setFromAxisAngle(v0.set(b.wx / spin, b.wy / spin, b.wz / spin), Math.min(0.9, spin * dt)),
        )
      if (b.sunk) {
        a.sunk = a.sunk < 0 ? 0 : a.sunk + dt
        p.x = h.x
        p.z = h.z
        p.y = h.y - Math.min(0.42, 0.1 + a.sunk * 2.6)
      } else a.sunk = -1
      let grow = a.ball.scale.x + (r - a.ball.scale.x) * (1 - Math.exp(-dt * 12))
      if (a.ball.scale.x === 1) grow = r
      a.ball.scale.setScalar(grow)
      const wet = b.water > 0
      a.root.position.set(p.x, wet ? sea + 0.1 + (0.95 - b.water) * 1.5 : p.y + (grow - r), p.z)
      a.warm = Math.max(0, a.warm - 1)
      a.bubble.visible = wet || a.warm > 0
      a.bubble.scale.setScalar(wet ? clamp((0.95 - b.water) * 5, 0.2, 1) : 0.001)
      a.glow.visible = (b.mag && !b.sunk) || a.warm > 0
      a.glow.scale.setScalar(b.mag ? 1 : 0.001)
      a.glow.position.set(p.x, p.y, p.z)
      a.glow.rotation.set(t * 5, t * 7, 0)
      if (a.trail) {
        if (speed > 0.8 && !wet && !b.sunk) a.trail.push(p.x, p.y, p.z, t, clamp(speed / 7, 0.25, 1))
        else a.trail.lift()
        a.trail.update(t, w.camera)
      }
      // Caddie
      const mine = b.id === w.id,
        still = b.still && !wet,
        done = b.sunk || (still && b.shots >= limit),
        dir = mine ? link.angle : heading(built, b)
      a.moved = still ? 0 : a.moved + dt
      a.wave = Math.max(0, a.wave - dt)
      let mood: Mood = 'watch'
      if (s.phase === 'awards') {
        const row = s.balls.findIndex((q) => q.id === b.id) - (s.balls.length - 1) / 2
        a.stood = { x: row * 0.85, z: -3 }
        mood = s.awards.some((q) => q.id === b.id) || s.balls.length === 1 ? 'cheer' : 'wave'
      } else if (b.sunk) {
        const k = n * 0.8 - 0.4
        a.stood = { x: h.x + Math.sin(k) * 1.05, z: h.z + Math.cos(k) * 1.05 - 0.2 }
        mood = a.sunk < 5 ? 'cheer' : 'watch'
      } else if (done) mood = 'sulk'
      else if (wet) mood = 'sulk'
      else if (still) {
        for (const side of [-0.62, 0.62, 0]) {
          a.stood = {
            x: b.x + Math.cos(dir) * side - Math.sin(dir) * (side ? 0.02 : 0.7),
            z: b.z + Math.sin(dir) * side + Math.cos(dir) * (side ? 0.02 : 0.7),
          }
          if (solid(a.stood.x, a.stood.z) !== undefined) break
        }
        mood = 'aim'
      } else if (
        a.moved > 0.8 &&
        Math.hypot(p.x - a.stood.x, p.z - a.stood.z) > 2.6 &&
        solid(p.x, p.z) !== undefined &&
        b.track < 0
      ) {
        const l = speed || 1
        a.stood = { x: p.x - (b.vx / l) * 1.7, z: p.z - (b.vz / l) * 1.7 }
      }
      if (a.wave > 0) mood = 'wave'
      const face =
          s.phase === 'awards'
            ? { x: a.stood.x, z: 9 }
            : mood === 'sulk'
              ? { x: w.camera.position.x, z: w.camera.position.z }
              : p,
        hidden = s.phase === 'replay' && s.clip?.id !== b.id
      const out = a.caddie.update(dt, t, a.stood, face, mood, solid, n * 1.3)
      a.caddie.root.visible = !hidden
      const head = out.y + 1.35 + (s.phase === 'awards' && n % 2 ? 0.36 : 0)
      if (a.name) {
        a.name.visible = !hidden && w.camera.position.distanceTo(tmp.set(out.x, head, out.z)) < 26
        a.name.position.set(out.x, head, out.z)
      }
      if (a.emote) {
        a.emote.t += dt
        const f = a.emote.t,
          k = f < 0.25 ? 1 + Math.sin(f * 12) * 0.4 : 1
        a.emote.s.position.set(out.x, head + 0.55 + f * 0.2, out.z)
        a.emote.s.scale.setScalar(clamp(f * 6, 0.05, 1) * k * 0.85)
        a.emote.s.material.opacity = clamp((2.4 - f) * 3, 0, 1)
        if (f > 2.4) {
          drop(a.emote.s)
          a.emote = undefined
        }
      }
    }
    const sample: Ball = { ...first.balls[0] }
    const guide = (b: Ball, s: View) => {
      const on = ready() && intro <= 0
      dots.visible = halo.visible = on
      band.visible = on && !!drag
      if (!on) return
      sim.shown(b, at)
      halo.position.set(at.x, at.y - radius + 0.025, at.z)
      halo.scale.setScalar(1 + Math.sin(t * 4) * 0.07)
      const hot = heat(link.power)
      band.material.color.copy(hot)
      band.position.set(at.x, at.y - 0.05, at.z)
      band.rotation.y = -link.angle
      band.scale.set(0.05 + link.power * 0.12, 1, 0.25 + link.power * 1.9)
      Object.assign(sample, b)
      shoot(sample, link.angle, link.power)
      const most = 2.6 + link.power * 7.5,
        spread = 0.36
      let n = 0,
        run = 0,
        next = 0.4,
        px = sample.x,
        pz = sample.z
      for (let f = 1; f < 150 && n < 40 && run < most; f++) {
        step(sample, s.at, (sim.frame + f) / 60, 1 / 60)
        run += Math.hypot(sample.x - px, sample.z - pz)
        px = sample.x
        pz = sample.z
        if (run >= next) {
          next += spread
          const k = (1 - run / most) ** 0.6
          m4.compose(
            v0.set(sample.x, sample.y - 0.09, sample.z),
            q0.identity(),
            tmp.set(0.17 * k + 0.02, 0.05, 0.17 * k + 0.02),
          )
          dots.setMatrixAt(n, m4)
          dots.setColorAt(n++, tint.setHSL(0.36 - 0.36 * link.power, 0.9, 0.62 + 0.3 * (1 - k)))
        }
        if (idle(sample) || sample.sunk || sample.water) break
      }
      dots.count = n
      dots.instanceMatrix.needsUpdate = true
      if (dots.instanceColor) dots.instanceColor.needsUpdate = true
    }
    const board = (i: number, order: number) => {
      if (green) discard(w, green.group)
      green = buildGreen(w, i, order)
      built = i
      route = way(i, { x: 0, z: -1.7 })
      yaw = wantYaw = link.angle = heading(i, { x: 0, z: -1.7 })
      above = false
      free = 99
      w.fx.clear()
      for (const a of actors.values()) a.stood = { x: -0.6, z: -1.5 }
    }
    let place = ''
    return (dt: number, now: number) => {
      const s = view()
      t = now
      clock.value = w.props.reducedMotion ? now * 0.4 : now
      const spot = s.at + s.phase
      if (spot !== place) {
        const fresh = s.at !== built
        place = spot
        if (fresh) board(s.at, s.hole)
        if (s.phase === 'play') {
          intro = w.props.reducedMotion || s.f > 90 ? 0 : 3
          setPower(0.5)
          lastShots = 0
        }
      }
      sim.update(s, dt)
      const h = holes[built],
        me = sim.mine,
        beat = sim.frame / 60
      green!.water.value = beat
      for (const p of green!.props) p.update(beat, dt)
      cheer = Math.max(0, cheer - dt * 0.42)
      if (s.phase === 'awards') cheer = Math.max(cheer, 0.7)
      back.update(dt, now, sim.frame, Math.min(1, cheer))

      // Flag, pearl and crates
      const near =
        [...sim.balls.values()].some((b) => !b.sunk && b.shots && Math.hypot(b.x - h.x, b.z - h.z) < 1.5) ||
        s.balls.some((b) => b.sunk)
      green!.flag.position.y +=
        ((near ? h.y + 1.5 : h.y - 0.5) - green!.flag.position.y) * (1 - Math.exp(-dt * 7))
      const cloth = green!.flag.getObjectByName('cloth') as T.Mesh,
        cp = cloth.geometry.getAttribute('position')
      for (let i = 0; i < cp.count; i++) {
        const x = cp.getX(i)
        cp.setZ(i, Math.sin(now * (course === 1 ? 9 : 4.5) - x * 5) * 0.13 * x)
      }
      cp.needsUpdate = true
      const who = s.who.find((q) => q.id === w.id)
      green!.pearl.visible = !who?.pearl
      green!.pearl.rotation.y = Math.sin(now * 0.8) * 0.4
      if (!who?.pearl && Math.random() < dt * 1.6)
        w.fx.burst('magic', h.pearl.x, h.height(h.pearl.x, h.pearl.z) + 0.35, h.pearl.z, {
          n: 1,
          size: 0.16,
          speed: 0.4,
        })
      s.crates.forEach((c, i) => {
        if (c.back > sim.frame || s.phase !== 'play') return
        const g = w.item('crate' + i, (g) => {
          new Clay()
            .box(0xffffff, 0, 0, 0, 0.62, 0.62, 0.62, undefined, 0.12)
            .mesh(w, g, { opacity: 0.28, rough: 0.05 })
          const mark = label('?', { size: 0.62, color: '#ffd64a', stroke: '#7a3b00' })
          mark.material.depthTest = false
          g.add(mark)
        })
        g.position.set(c.x, h.height(c.x, c.z) + 0.52 + Math.sin(now * 2.4 + i) * 0.08, c.z)
        g.rotation.y = now * 1.2 + i
      })
      for (const q of h.zones)
        if (q.k === 'wind' && Math.random() < dt * 26) {
          const [x, z, a, b] = q.box!
          w.fx.emit(
            x - a / 2 - 1 + Math.random() * 3,
            0.3 + Math.random() * 1.6,
            z + (Math.random() - 0.5) * b,
            {
              sprite: 'spark',
              n: 1,
              color: 0xe4eeff,
              size: 0.05,
              life: 0.8,
              speed: 9,
              dir: [1, 0, 0],
              spread: 0.03,
              gravity: 0,
              drag: 0,
              alpha: 0.5,
              add: 0.5,
              stretch: 0.13,
            },
          )
        } else if (q.k === 'boost' && me && inZone(q, me.x, me.z) && !me.still)
          w.fx.burst('embers', me.x, me.y, me.z, { n: 2 })

      // Aim from keys or stick
      const isReady = ready()
      if (isReady && !wasReady) {
        link.angle = heading(built, me!)
        const far = Math.hypot(h.x - me!.x, h.z - me!.z)
        setPower(me!.shots ? clamp(Math.sqrt((far + 0.5) / 32), 0.12, 0.85) : 0.5)
        if (free > 0.6) wantYaw = link.angle
        free = Math.max(free, 9)
        drag = undefined
        if (me!.shots) w.audio.play('tick', { gain: 0.4 })
      }
      wasReady = isReady
      if (isReady && !drag) {
        const fine = w.key('ShiftLeft', 'ShiftRight') ? 0.2 : 1,
          a = w.steer,
          b = w.throttle
        if (a) {
          link.angle += a * dt * 1.25 * fine
          wantYaw = link.angle
          free = 9
          intro = 0
          link.aimed = true
        }
        if (b) {
          setPower(link.power + b * dt * 0.5 * fine)
          intro = 0
        }
      }
      if (me && me.shots !== lastShots) {
        lastShots = me.shots
        link.aimed = true
      }
      const list = [...sim.balls.values()].filter((b) => s.balls.some((q) => q.id === b.id))
      list.forEach((b) =>
        drawActor(
          b,
          Math.max(
            0,
            s.balls.findIndex((q) => q.id === b.id),
          ),
          s,
          dt,
        ),
      )
      for (const [id, a] of actors) {
        const here = sim.balls.has(id)
        if (!s.balls.some((b) => b.id === id)) {
          remove(a)
          actors.delete(id)
        } else {
          a.root.visible = here
          if (!here) {
            a.caddie.root.visible = a.glow.visible = false
            if (a.name) a.name.visible = false
          }
        }
      }
      if (me) guide(me, s)
      else dots.visible = band.visible = halo.visible = false

      // Camera
      free += dt
      if (free > 1.2) yaw += gap(wantYaw, yaw) * (1 - Math.exp(-dt * 3.4))
      let star: Ball | undefined = me
      if (s.phase === 'replay' && s.clip) star = sim.balls.get(s.clip.id)
      else if (me && (me.sunk || (me.still && me.shots >= limit)) && s.phase === 'play') {
        const other = list
          .filter((b) => b !== me && !b.sunk)
          .sort((a, b) => Number(a.still) - Number(b.still))[0]
        if (other && (actors.get(me.id)?.sunk ?? 9) > 2.4) star = other
      }
      if (star) {
        sim.shown(star, at)
        tmp.set(at.x, star.sunk ? h.y : Math.max(at.y, -0.3), at.z)
        focus.lerp(tmp, 1 - Math.exp(-dt * (star.still ? 6 : 9)))
      }
      const small = w.camera.aspect < 1.2 ? 1.25 : 1
      let cy = yaw,
        cp2 = pitch,
        cd = dist * small,
        lead = 2.3,
        rate = 7
      gaze.copy(focus)
      if (intro > 0) {
        intro -= dt
        const f = clamp(intro / 3, 0, 1),
          k = (1 - Math.cos(f * Math.PI)) / 2,
          q = route[Math.min(route.length - 1, Math.floor(k * (route.length - 1)))]
        gaze.set(q.x, h.height(q.x, q.z), q.z)
        cd = dist + k * 2.5
        cp2 = pitch - k * 0.27
        cy = yaw + k * 0.6
        rate = 4
      } else if (s.phase === 'awards') {
        gaze.set(0, -0.35, -3)
        cy = Math.sin(now * 0.3) * 0.16
        cp2 = 0.2
        cd = 5 + s.balls.length * 0.5
        lead = 0
      } else if (s.phase === 'replay') {
        cy = yaw + Math.sin(now * 0.35) * 0.5
        cp2 = 0.34
        cd = 5.6
        lead = 1
      } else if (s.phase === 'card') {
        gaze.set(h.x, h.y - 1.1, h.z)
        cy = yaw + Math.sin(now * 0.2) * 0.5
        cp2 = 0.24
        cd = 9.5
        lead = 0
      } else if (above) {
        gaze.set(clamp(h.x * 0.5, -1, 3), 0, -9.8)
        cy = 0
        cp2 = 1.16
        cd = 33 * small
        lead = 0
      } else if (ace > 0) {
        ace -= dt
        cp2 = 0.36
        cd = 4.2
        cy = yaw + ace * 0.6
        lead = 0
      } else if (star?.sunk) {
        cd = 7
        cp2 = 0.5
        lead = 0
      } else if (star && star.track >= 0) cd = dist * 0.9
      gaze.x += Math.sin(cy) * lead
      gaze.z -= Math.cos(cy) * lead
      tmp.set(
        gaze.x - Math.sin(cy) * Math.cos(cp2) * cd,
        gaze.y + Math.sin(cp2) * cd,
        gaze.z + Math.cos(cy) * Math.cos(cp2) * cd,
      )
      if (orbit || drag) rate = 22
      const k = 1 - Math.exp(-dt * rate)
      if (eye.distanceTo(tmp) > 60) eye.copy(tmp)
      eye.lerp(tmp, k)
      w.camera.position.copy(eye)
      lookAt.lerp(gaze, k)
      w.camera.up.copy(up)
      w.camera.lookAt(lookAt)
      w.focus = (w.focus ?? new T.Vector3()).copy(above ? tmp.set(1, 0, -11) : lookAt)
      w.shadowRadius = above ? 21 : 15
      w.look.rush =
        w.props.reducedMotion || !me || me.still ? 0 : clamp((Math.hypot(me.vx, me.vz) - 9) / 14, 0, 0.35)
      const v = me && !me.still && !me.sunk && !me.water && Math.abs(me.vy) < 2 ? Math.hypot(me.vx, me.vz) : 0
      w.audio.loop('roll', 'roll', { gain: clamp(v / 12, 0, 1) * 0.16, tone: 0.8 + v * 0.12 })

      const local: Local = {
        shots: me?.shots ?? 0,
        ready: isReady,
        sunk: !!me?.sunk,
        wet: !!me?.water,
        rolling: !!me && !me.still,
        intro: intro > 0,
        above,
      }
      const key = Object.values(local).join()
      if (key !== localKey) {
        localKey = key
        link.onLocal?.(local)
      }
    }
  }
}
