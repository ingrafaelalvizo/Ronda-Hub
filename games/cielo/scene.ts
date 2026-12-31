import * as T from 'three'
import type { World } from '../common/stage'
import { clamp } from '../common/net'
import { Ribbon } from '../common/fx'
import { Predictor } from '../common/predict'
import { fighter, wingTip, type Animate } from './airframe'
import { fly, forward, idle, pack, right, ROLL, unit, type Flight, type Stick } from './flight'
import { aimScale, type Cockpit } from './controls'
import { avoid } from './pilot'
import type { Own, Rocket, SkyFX, Wire } from './jet'
import { Overlay } from './overlay'
import { aircraft, cargoAt, heightAt, archipelago, theatre, type Point } from './track'
import { world } from './world'

type State = {
  a: Wire[]
  rockets: Rocket[]
  events: SkyFX[]
  t: number
  me: Own | null
  cargo: number
  freight: number
  over: number
  task: { n: number; done: boolean } | null
}
const DELAY = 0.1,
  STEP = 1 / 60
const numbers = ['x', 'y', 'z', 'vx', 'vy', 'vz', 'v', 'wp', 'wr', 'rollTimer'] as const
type Shard = { mesh: T.Mesh; v: T.Vector3; spin: T.Vector3; age: number; fire: number }

export function scene(w: World, cockpit: Cockpit) {
  const sunset = w.opts.arena === 'sunset',
    solo = w.opts.mode === 'practice',
    teams = w.opts.mode !== 'duel',
    land = archipelago(sunset),
    place = theatre(sunset)
  w.camera.near = 0.4
  w.camera.far = 5200
  w.shadowRadius = 70
  w.shiftScale = 1.6
  Object.assign(w.look, {
    bloom: 0.5,
    ao: 0.35,
    vignette: 0.26,
    shafts: sunset ? 0.5 : 0.3,
    saturation: 1.14,
    exposure: sunset ? 1.05 : 1,
  })
  const scenery = world(w, sunset),
    canvas = document.createElement('canvas')
  canvas.className = 'sky-marks'
  w.canvas.after(canvas)
  w.controller.signal.addEventListener('abort', () => canvas.remove())
  const overlay = new Overlay(canvas, w.camera)
  w.padMap = [
    'KeyE',
    'KeyF',
    'KeyG',
    'KeyT',
    'KeyX',
    'ShiftLeft',
    'KeyX',
    'Mouse0',
    'KeyB',
    'KeyV',
    'KeyC',
    'KeyZ',
    'KeyW',
    'KeyS',
    'KeyQ',
    'KeyR',
  ]
  w.pointer = true

  const predictor = new Predictor<Flight, Stick>(fly, (f) => ({ ...f }), STEP),
    frames: State[] = [],
    ribbons = new Map<string, Ribbon>(),
    shards: Shard[] = [],
    chutes: { g: T.Object3D; born: number }[] = [],
    aim = new T.Vector3(0, 0, -1),
    look = new T.Vector3(0, 0, -1),
    lift = new T.Vector3(0, 1, 0),
    a = new T.Vector3(),
    b = new T.Vector3(),
    q = new T.Quaternion()
  let latest: State | undefined,
    clock = 0,
    synced = false,
    spare = 0,
    mouse = false,
    roll = 0,
    seen = -1,
    hit = 9,
    dead = false,
    beat = 0,
    shot = 0,
    fov = cockpit.settings.field,
    focus = 0,
    padX = 0,
    padY = 0,
    last: Flight | undefined,
    wasBurn = false,
    wreck: Point | undefined
  const zoom = () => !!w.key('Mouse2', 'KeyZ')
  const steerAim = (dx: number, dy: number, rate: number) => {
    if ((!dx && !dy) || w.props.paused || dead || w.key('KeyB')) return
    if (!mouse && last) aim.copy(forward(last) as T.Vector3)
    mouse = true
    const settings = cockpit.settings
    const scale = rate * aimScale(settings, zoom())
    a.crossVectors(look, lift).normalize()
    aim
      .addScaledVector(a, dx * scale)
      .addScaledVector(lift, dy * scale * (settings.invert ? 1 : -1))
      .normalize()
    // Bound movement in camera space so a fast flick doesn't hide the
    // guidance circle, even through zoom or on a narrower screen.
    const limit = Math.max(0.12, ((fov * Math.PI) / 360) * 0.84 * Math.min(1, w.camera.aspect))
    const c = aim.dot(look)
    if (c < Math.cos(limit)) {
      aim.addScaledVector(look, -c).setLength(Math.sin(limit)).addScaledVector(look, Math.cos(limit))
    }
  }
  w.onMove = (e) => {
    if (!e.pointerType) {
      // The stage polls the right stick once per frame, as a rate.
      padX = e.movementX
      padY = e.movementY
    } else if (document.pointerLockElement === w.canvas) {
      steerAim(e.movementX, e.movementY, cockpit.settings.sensitivity)
    }
  }
  w.onKey = (key) => {
    if (/^Digit[123]$/.test(key)) w.send({ type: 'model', n: +key[5] - 1 })
    if (key === 'KeyQ' || key === 'KeyR') roll = key === 'KeyR' ? 1 : -1
    if (['KeyF', 'KeyE', 'KeyT', 'KeyC', 'KeyG'].includes(key)) w.send({ type: 'key', key })
    if (key === 'KeyC') w.audio.play('relay')
  }
  const stick = (): Stick => {
    if (w.props.paused) {
      mouse = false
      roll = 0
      const input = idle()
      if (cockpit.open && last) {
        const n = forward(last)
        input.aim = avoid({ land, sunset }, last, unit(n.x, clamp((180 - last.y) * 0.007, -0.1, 0.4), n.z))
      }
      return input
    }
    const arrows = w.key('ArrowUp') - w.key('ArrowDown'),
      power = w.key('KeyW') - w.key('KeyS'),
      // The left stick shares the throttle getter. Only its analog part steers.
      analog = power || arrows ? 0 : -w.throttle,
      x = w.steer,
      y = clamp(arrows + analog, -1, 1)
    if (x || y) mouse = false
    const s = {
      x,
      y,
      power,
      burn: !!w.key('ShiftLeft', 'ShiftRight'),
      brake: !!w.key('KeyX'),
      roll,
      aim: mouse ? { x: aim.x, y: aim.y, z: aim.z } : null,
    }
    roll = 0
    // Predict from the same rounded numbers that the server receives.
    return {
      ...s,
      x: +s.x.toFixed(2),
      y: +s.y.toFixed(2),
      aim: s.aim && unit(+s.aim.x.toFixed(3), +s.aim.y.toFixed(3), +s.aim.z.toFixed(3)),
    }
  }
  function ribbon(id: string, color: number, width: number, life: number, alpha = 0.6, add = false) {
    let r = ribbons.get(id)
    if (!r)
      ribbons.set(
        id,
        (r = new Ribbon(w.scene, { color, width, life, alpha, add, max: 90, hdr: add ? 2.5 : 1 })),
      )
    return r
  }
  function explode(p: Point, big = 1) {
    const { fx } = w
    fx.burst('flash', p.x, p.y, p.z, { size: 26 * big, life: 0.16 })
    fx.burst('fire', p.x, p.y, p.z, {
      n: Math.round(26 * big),
      size: 6 * big,
      speed: 20 * big,
      spread: 1,
      life: 0.7,
      area: 2,
    })
    fx.burst('smoke', p.x, p.y, p.z, {
      n: Math.round(16 * big),
      size: 7 * big,
      speed: 11 * big,
      spread: 1,
      life: 3,
      area: 2,
      color: [0x34343a, 0x55525a],
    })
    fx.burst('sparks', p.x, p.y, p.z, {
      n: Math.round(46 * big),
      size: 0.35,
      speed: 70 * big,
      spread: 1,
      life: 1.1,
      stretch: 0.05,
    })
    fx.burst('shock', p.x, p.y, p.z, { size: 6 * big, grow: 9, life: 0.5 })
    w.sfx(big > 0.8 ? 'explosion' : 'blast', p, { range: 1100 })
  }
  function splash(p: Point, big = 1) {
    w.fx.burst('splash', p.x, 0.5, p.z, {
      n: Math.round(40 * big),
      size: 1.4 * big,
      speed: 30 * big,
      life: 1.4,
      gravity: 26,
      area: 4 * big,
    })
    w.fx.burst('foam', p.x, 0.6, p.z, { n: Math.round(8 * big), size: 7 * big, life: 2.2 })
    w.sfx('splash', p, { range: 600 })
  }
  function breakUp(e: SkyFX, color: number) {
    explode(e, 1.25)
    const v = new T.Vector3(e.tip?.x ?? 0, e.tip?.y ?? 0, e.tip?.z ?? 0)
    for (let i = 0; i < 9; i++) {
      const mesh = w.part(
        w.scene,
        i % 3 ? 0x515d68 : color,
        e.x,
        e.y,
        e.z,
        0.6 + Math.random() * 2.6,
        0.25,
        0.8 + Math.random() * 3,
      )
      shards.push({
        mesh,
        age: 0,
        fire: i < 4 ? 1 : 0,
        v: v
          .clone()
          .multiplyScalar(0.45 + Math.random() * 0.4)
          .add(a.randomDirection().multiplyScalar(24)),
        spin: new T.Vector3().randomDirection().multiplyScalar(4 + Math.random() * 9),
      })
    }
    if (e.y > 24) {
      const g = w.group(w.scene, e.x, e.y + 6, e.z)
      w.mesh(
        g,
        new T.SphereGeometry(3.4, 16, 8, 0, 6.3, 0, 1.3),
        new T.MeshStandardMaterial({ color, side: T.DoubleSide, roughness: 0.9 }),
      )
      for (const [x, z] of [
        [-2.6, 0],
        [2.6, 0],
        [0, 2.6],
        [0, -2.6],
      ]) {
        const cord = w.part(g, 0xe8e8e8, x / 2, -1.6, z / 2, 0.05, 5.2, 0.05)
        cord.rotation.set(-z * 0.2, 0, x * 0.2)
      }
      w.part(g, 0x3b4c3e, 0, -4.4, 0, 0.7, 1.5, 0.6)
      w.part(g, 0xf0c33c, 0, -3.4, 0, 0.65, 0.65, 0.65, 'orb')
      chutes.push({ g, born: clock })
    }
  }
  function react(e: SkyFX, s: State) {
    const mine = e.id === w.id,
      who = s.a.find((j) => j.id === e.id)
    if (e.kind === 'down') {
      breakUp(e, aircraft[who?.model ?? 0].hue)
      if (e.y < 8) splash(e, 2)
      if (mine) {
        w.shake(1)
        wreck = { x: e.x, y: Math.max(12, e.y), z: e.z }
      }
      if (e.to === w.id) w.audio.play('kill', { gain: 1.4 })
    } else if (e.kind === 'hit') {
      w.fx.burst('sparks', e.x, e.y, e.z, { n: 9, size: 0.2, speed: 24, spread: 1 })
      if (mine) {
        hit = 0
        w.audio.play('hit', { gap: 0.04 })
      }
      if (e.to === w.id) {
        w.shake(clamp((e.v ?? 6) / 40, 0.12, 0.7))
        w.audio.play((e.v ?? 0) > 20 ? 'crash' : 'clank', { gap: 0.05 })
        w.look.hurt = w.props.reducedMotion ? 0.25 : clamp(0.35 + (e.v ?? 0) / 60, 0, 0.9)
      }
    } else if (e.kind === 'boom') explode(e, e.tags?.[0] === 'mini' ? 0.4 : 0.7)
    else if (e.kind === 'flak') {
      explode(e, 1.5)
      w.fx.burst('sparks', e.x, e.y, e.z, {
        n: 90,
        size: 0.5,
        speed: 95,
        spread: 1,
        life: 0.8,
        stretch: 0.06,
      })
    } else if (e.kind === 'flare') {
      for (let i = 0; i < 9; i++)
        w.fx.burst('embers', e.x, e.y - 1, e.z, {
          n: 3,
          size: 1.1,
          speed: 34,
          spread: 1,
          life: 1.9,
          gravity: 12,
          hdr: 7,
          color: [0xfff1c0, 0xffa94a],
        })
      w.fx.burst('smoke', e.x, e.y, e.z, {
        n: 8,
        size: 2.5,
        speed: 16,
        spread: 1,
        color: 0xf0eee8,
        to: 0xffffff,
      })
      w.sfx('steam', e, { range: 400 })
    } else if (e.kind === 'dodge' && e.tip) explode(e.tip, 0.35)
    else if (e.kind === 'launch') {
      w.sfx('dash', e, { range: 700, gain: 1.6 })
      if (e.to === w.id) w.audio.play('alarm')
    } else if (e.kind === 'rail' && e.tip) {
      const beam = w.part(
        w.scene,
        0x9fe8ff,
        (e.x + e.tip.x) / 2,
        (e.y + e.tip.y) / 2,
        (e.z + e.tip.z) / 2,
        0.7,
        0.7,
        a.set(e.x - e.tip.x, e.y - e.tip.y, e.z - e.tip.z).length(),
        'box',
        { glow: 9, bevel: 0 },
      )
      beam.castShadow = false
      beam.lookAt(e.tip.x, e.tip.y, e.tip.z)
      shards.push({ mesh: beam, v: new T.Vector3(), spin: new T.Vector3(), age: 0, fire: -1 })
      w.sfx('laser', e, { range: 1200, gain: 2.4, rate: 0.5 })
    } else if (e.kind === 'special') w.sfx('power', e, { range: 500 })
    else if (e.kind === 'gate' && mine) {
      w.fx.burst('magic', e.x, e.y, e.z, { n: 40, size: 1.6, speed: 40, life: 0.9 })
      w.audio.play('powerup')
    } else if (e.kind === 'arch' && mine) w.audio.play('star')
    else if (e.kind === 'depot' && mine) w.audio.play('reload')
    else if (e.kind === 'ram') explode(e, 0.6)
  }
  const blend = (s: Wire, t: Wire | undefined, f: number): Wire => {
    if (!t || (t.x - s.x) ** 2 + (t.z - s.z) ** 2 > 3600) return t ?? s
    const o = { ...t }
    for (const k of numbers) o[k] = s[k] + (t[k] - s[k]) * f
    if (t.rollTimer > s.rollTimer) o.rollTimer = t.rollTimer
    const m = s.qx * t.qx + s.qy * t.qy + s.qz * t.qz + s.qw * t.qw < 0 ? -1 : 1
    for (const k of ['qx', 'qy', 'qz', 'qw'] as const) o[k] = s[k] + (t[k] * m - s[k]) * f
    const l = 1 / Math.hypot(o.qx, o.qy, o.qz, o.qw)
    for (const k of ['qx', 'qy', 'qz', 'qw'] as const) o[k] *= l
    return o
  }
  const gateLook = new T.MeshBasicMaterial({ color: new T.Color(2.4, 1.5, 0.35) }),
    gateIdle = new T.MeshBasicMaterial({ color: 0x9fdcff, transparent: true, opacity: 0.55 })

  return (dt: number, t: number) => {
    const s = w.props.state as State
    if (padX || padY) {
      steerAim(padX, padY, dt * 60 * cockpit.settings.controller)
      padX = padY = 0
    }
    if (s !== latest) {
      latest = s
      frames.push(s)
      if (frames.length > 14) frames.shift()
      if (!synced || Math.abs(s.t - clock) > 0.5) clock = s.t
      synced = true
      clock += (s.t - clock) * 0.08
      if (s.me) predictor.confirm(s.me.f, s.me.ack)
      if (s.me && s.me.ack > predictor.seq) predictor.seq = s.me.ack + 1
      for (const e of s.events)
        if (e.n > seen) {
          if (seen >= 0) react(e, s)
        }
      seen = Math.max(seen, 0, ...s.events.map((e) => e.n))
    }
    clock += dt
    const now = clock - DELAY
    let i = frames.length - 1
    while (i > 0 && frames[i].t > now) i--
    const from = frames[i],
      to = frames[i + 1] ?? from,
      f = to === from ? 0 : clamp((now - from.t) / (to.t - from.t), 0, 1)
    const mine = s.a.find((j) => j.id === w.id)
    if (!mine || !s.me) return
    spare = Math.min(spare + dt, 0.1)
    while (spare >= STEP) {
      spare -= STEP
      if (mine.dead) continue
      const input = stick(),
        item = predictor.push(input)
      w.send({ type: 'fly', key: pack(item.seq, input), x: now })
    }
    predictor.settle(dt)
    const flight = predictor.view()
    if (!flight) return
    if (mine.dead && !dead) dead = true
    if (!mine.dead && dead) {
      dead = false
      wreck = undefined
      mouse = false
      predictor.state = { ...s.me.f }
      const n = forward(s.me.f)
      look.set(n.x, n.y, n.z)
      aim.copy(look)
      lift.set(0, 1, 0)
    }
    // Render between fixed steps.
    const me = {
      ...flight,
      x: flight.x + flight.vx * spare,
      y: flight.y + flight.vy * spare,
      z: flight.z + flight.vz * spare,
    }
    last = me
    const others = from.a
        .filter((j) => j.id !== w.id)
        .map((j) =>
          blend(
            j,
            to.a.find((k) => k.id === j.id),
            f,
          ),
        ),
      jets: Wire[] = [{ ...mine, ...me, g: me.overload, model: mine.model }, ...others],
      quiet = w.props.reducedMotion || cockpit.settings.stable
    const ally = (j: Wire) => teams && j.team === mine.team
    for (const j of jets) {
      const own = j.id === w.id,
        color = own ? aircraft[j.model].hue : teams ? (j.team ? 0xd8322f : 0x2b86e0) : aircraft[j.model].hue
      if (j.dead) {
        for (const d of ['L', 'R']) ribbons.get(j.id + d)?.lift()
        continue
      }
      const g = w.item(
        j.id + ':' + j.model + ':' + color,
        (r) => (r.userData.animate = fighter(w, r, j.model, color)),
      )
      g.position.set(j.x, j.y, j.z)
      g.quaternion.set(j.qx, j.qy, j.qz, j.qw)
      if (j.rollTimer > 0) {
        const k = 1 - j.rollTimer / ROLL
        g.rotateZ(j.rollDir * k * k * (3 - 2 * k) * Math.PI * 2)
      }
      if (j.shield > 0 && !own) g.visible = Math.sin(t * 30) > -0.4
      ;(g.userData.animate as Animate)(j, t, solo ? 0 : clamp(1 - (s.t - 0.6) / 1.6, 0, 1))
      const [tx, tz] = wingTip(j.model)
      for (const d of [-1, 1]) {
        a.set(tx * d, 0, tz)
          .applyQuaternion(g.quaternion)
          .add(g.position)
        const r = ribbon(j.id + (d < 0 ? 'L' : 'R'), 0xffffff, 0.75, 1.1, 0.55)
        const vapor = clamp((j.g - 3.4) / 4, 0, 1) + j.drift * 0.6 + (j.burn ? 0.18 : 0)
        if (vapor > 0.05) r.push(a.x, a.y, a.z, t, Math.min(1, vapor))
        else r.lift()
      }
      if (j.g > 6.4 && Math.random() < dt * 40)
        w.fx.emit(j.x, j.y + 0.6, j.z, {
          sprite: 'smoke',
          size: 4,
          grow: 1.6,
          life: 0.22,
          color: 0xffffff,
          alpha: 0.35,
        })
      const n = forward(j)
      if (j.hp < 60 && Math.random() < dt * 34)
        w.fx.burst('smoke', j.x - n.x * 4, j.y, j.z - n.z * 4, {
          n: 1,
          size: 2,
          life: 1.8,
          color: j.hp < 35 ? 0x26262b : 0x7d8087,
          speed: 2,
        })
      if (j.hp < 35 && Math.random() < dt * 40)
        w.fx.burst('fire', j.x - n.x * 3, j.y + 0.4, j.z - n.z * 3, { n: 1, size: 2.2, life: 0.35 })
      if (
        j.y < 17 &&
        j.y > heightAt(land, j.x, j.z) &&
        heightAt(land, j.x, j.z) < 0 &&
        Math.random() < dt * 60
      ) {
        const k = 1 - j.y / 17,
          side = right(j)
        for (const d of [-1, 1])
          w.fx.burst('splash', j.x - n.x * 9 + side.x * d * 3, 0.5, j.z - n.z * 9 + side.z * d * 3, {
            n: 3,
            size: 0.9 * k + 0.4,
            speed: 16 * k + 5,
            life: 0.9,
            gravity: 22,
            dir: [side.x * d, 1.4, side.z * d],
          })
        w.fx.burst('foam', j.x - n.x * 7, 0.5, j.z - n.z * 7, { n: 1, size: 4, life: 1.6 })
      }
      if (
        j.gun ||
        (own && (w.key('Space') || w.key('Mouse0')) && !s.me.overheat && !w.props.paused && !s.over)
      ) {
        const due = own ? (shot += dt) > 0.088 : Math.random() < dt * 11
        if (due) {
          if (own) shot = 0
          a.set(j.x + n.x * 7, j.y + n.y * 7 - 0.4, j.z + n.z * 7)
          const v: [number, number, number] = [n.x * 850 + j.vx, n.y * 850 + j.vy, n.z * 850 + j.vz]
          w.fx.emit(a.x, a.y, a.z, {
            sprite: 'spark',
            size: 0.5,
            life: 0.5,
            speed: 980,
            dir: v,
            spread: 0.002,
            add: 1,
            hdr: 6,
            stretch: 0.018,
            color: ally(j) || own ? 0xffe48a : 0xff8a6a,
          })
          w.fx.burst('flash', a.x, a.y, a.z, { size: 2.6, life: 0.05 })
          w.sfx('rifle', own ? undefined : a, {
            gain: own ? 0.42 : 0.6,
            rate: j.model === 2 ? 0.75 : 1.15,
            range: 450,
          })
          if (own && !quiet) w.shake(0.05)
        }
      }
      if (j.charge > 0)
        w.fx.burst('magic', j.x + n.x * 8, j.y + n.y * 8, j.z + n.z * 8, { n: 2, size: 1.2, speed: 6 })
    }
    for (const r of from.rockets) {
      const next = to.rockets.find((k) => k.n === r.n) ?? r,
        p = { x: r.x + (next.x - r.x) * f, y: r.y + (next.y - r.y) * f, z: r.z + (next.z - r.z) * f },
        small = r.kind === 'mini' ? 0.6 : r.kind === 'radar' ? 1.25 : 1
      const g = w.item('rocket' + (r.n % 24) + small, (q) => {
        w.part(q, 0xf2f2ee, 0, 0, 0, 0.42 * small, 3 * small, 0.42 * small, 'tube').rotation.x = Math.PI / 2
        w.part(q, 0xe2543c, 0, 0, 1.6 * small, 0.42 * small, 0.6, 0.42 * small, 'orb')
        w.part(q, 0xffa24a, 0, 0, -1.9 * small, 0.6, 0.6, 1.8, 'orb', { glow: 8 }).castShadow = false
      })
      g.position.set(p.x, p.y, p.z)
      g.lookAt(p.x + r.dx, p.y + r.dy, p.z + r.dz)
      ribbon('m' + (r.n % 24), 0xf4f1ea, 1.5 * small, 1.5, 0.7).push(p.x, p.y, p.z, t)
    }
    for (const r of ribbons.values()) r.update(t, w.camera)

    for (let k = shards.length - 1; k >= 0; k--) {
      const o = shards[k]
      o.age += dt
      if (o.fire < 0) o.mesh.scale.x = o.mesh.scale.y = 0.7 * Math.max(0.01, 1 - o.age / 0.4)
      else {
        o.v.y -= 26 * dt
        o.mesh.position.addScaledVector(o.v, dt)
        o.mesh.rotation.x += o.spin.x * dt
        o.mesh.rotation.y += o.spin.y * dt
        if (o.fire && Math.random() < dt * 26)
          w.fx.burst('smoke', o.mesh.position.x, o.mesh.position.y, o.mesh.position.z, {
            n: 1,
            size: 1.8,
            life: 1.5,
            speed: 1,
          })
      }
      const sunk = o.fire >= 0 && o.mesh.position.y < 0
      if (sunk) splash(o.mesh.position, 0.6)
      if (sunk || o.age > (o.fire < 0 ? 0.4 : 7)) {
        o.mesh.removeFromParent()
        shards.splice(k, 1)
      }
    }
    for (let k = chutes.length - 1; k >= 0; k--) {
      const { g, born } = chutes[k]
      g.position.y -= 7 * dt
      g.position.x += Math.sin(t * 0.6 + born) * dt * 2
      g.rotation.z = Math.sin(t * 1.3 + born) * 0.22
      if (g.position.y < 4 || clock - born > 25) {
        g.traverse((o) => {
          if (o instanceof T.Mesh && !Object.values(w.shapes).includes(o.geometry)) o.geometry.dispose()
        })
        g.removeFromParent()
        chutes.splice(k, 1)
      }
    }

    // Objectives
    let goal: (Point & { text: string }) | null = null
    const gates = s.task?.n === 0 ? place.course : s.task?.n === 3 ? place.low : null
    if (gates && !s.task!.done)
      for (let k = mine.gate; k < Math.min(gates.length, mine.gate + 3); k++) {
        const p = gates[k],
          before: Point = gates[k - 1] ?? { x: 0, y: 83, z: 423 },
          active = k === mine.gate
        const g = w.item('gate' + s.task!.n + ':' + k + active, (r) => {
          const m = new T.Mesh(
            new T.TorusGeometry(p.r - 1, active ? 1 : 0.5, 8, 48),
            active ? gateLook : gateIdle,
          )
          r.add(m)
          for (let d = 0; active && d < 8; d++) {
            const c = w.part(
              r,
              0xffffff,
              Math.sin(d * 0.785) * (p.r + 1.4),
              Math.cos(d * 0.785) * (p.r + 1.4),
              0,
              2,
              3.4,
              1.4,
            )
            c.rotation.z = -d * 0.785
          }
          r.position.set(p.x, p.y, p.z)
          r.lookAt(before.x, before.y, before.z)
        })
        if (active) {
          g.rotateZ(dt * 0.5)
          goal = { ...p, text: 'Gate ' + (k + 1) + ' of ' + gates.length }
        }
      }
    if (s.cargo >= 0 && s.freight > 0) {
      const at = s.cargo + (clock - s.t),
        p = cargoAt(at, sunset)
      const g = w.item('transport', (r) => {
        const part = w.part.bind(w, r)
        part(0xf1efe6, 0, 0, 0, 9, 46, 9, 'tube').rotation.x = Math.PI / 2
        part(0xf1efe6, 0, 0, -23, 9, 9, 14, 'orb')
        part(0xf1efe6, 0, 1, 25, 7.6, 7.6, 16, 'orb')
        part(0x15303f, 0, 2.4, -27.4, 6, 1.6, 3, 'box', { rough: 0.1 })
        part(0xf0a32c, 0, 0.4, 0, 9.15, 2.2, 40)
        part(0xd7dadb, 0, 3.6, 0, 66, 0.9, 7)
        part(0xf0a32c, 0, 10, 28, 1, 14, 8)
        part(0xd7dadb, 0, 16, 29, 24, 0.8, 5)
        for (const x of [-24, -13, 13, 24]) {
          part(0x5d6b76, x, 1.8, -4, 3.4, 9, 3.4, 'tube').rotation.x = Math.PI / 2
          r.userData.props = [...(r.userData.props ?? []), part(0x23282d, x, 1.8, -8.8, 11, 0.7, 0.3)]
        }
      })
      g.position.set(p.x, p.y, p.z)
      g.rotation.set(0, -p.heading, -0.12, 'YXZ')
      for (const o of g.userData.props as T.Object3D[]) o.rotation.z = t * 17
      if (s.freight < 280 && Math.random() < dt * 30)
        w.fx.burst(
          s.freight < 140 ? 'fire' : 'smoke',
          p.x + Math.cos(p.heading) * 13,
          p.y,
          p.z + Math.sin(p.heading) * 13,
          { n: 2, size: 4, life: 1.6 },
        )
      goal = { ...p, text: mine.team ? 'Destroy transport' : 'Protect transport' }
    }

    // Camera
    const n = forward(me),
      back = !!w.key('KeyB') && !mine.dead,
      ease = (k: number) => 1 - Math.exp(-dt * k)
    if (mine.dead && wreck) {
      const killer = others.find((j) => j.id === mine.by && !j.dead)
      if (killer && mine.dead < 1.9) {
        const k = forward(killer)
        a.set(killer.x - k.x * 24 + 5, killer.y + 7, killer.z - k.z * 24)
        w.camera.position.lerp(a, ease(7))
        w.camera.up.set(0, 1, 0)
        w.camera.lookAt(killer.x, killer.y, killer.z)
      } else {
        a.set(
          wreck.x - look.x * 42,
          Math.max(12, heightAt(land, wreck.x, wreck.z) + 14, wreck.y + 14),
          wreck.z - look.z * 42,
        )
        w.camera.position.lerp(a, ease(3))
        w.camera.up.set(0, 1, 0)
        w.camera.lookAt(wreck.x, wreck.y, wreck.z)
      }
      const eye = w.camera.position
      eye.y = Math.max(eye.y, 4, heightAt(land, eye.x, eye.z) + 6)
      w.look.saturation += (0.55 - w.look.saturation) * ease(4)
    } else {
      w.look.saturation += (1.14 - w.look.saturation) * ease(4)
      if (mouse)
        a.copy(aim)
          .lerp(b.set(n.x, n.y, n.z), 0.25)
          .normalize()
      else {
        a.set(n.x, n.y, n.z)
        aim.copy(a)
      }
      look.lerp(a, ease(mouse ? 5 : 7)).normalize()
      q.set(me.qx, me.qy, me.qz, me.qw)
      b.set(0, 1, 0).applyQuaternion(q)
      const steep = Math.abs(look.y) ** 3,
        world = b.y < 0 ? 0.12 : (1 - steep) * (quiet ? 1 : 0.62)
      b.multiplyScalar(1 - world)
      b.y += world
      lift.lerp(b, ease(5))
      lift.addScaledVector(look, -lift.dot(look))
      if (lift.lengthSq() < 0.001) lift.set(0, 1, 0)
      lift.normalize()
      focus += ((zoom() ? 1 : 0) - focus) * ease(11)
      const rush = clamp((me.v - 95) / 70, 0, 1),
        dist = 17 + rush * 5 - focus * 5
      b.copy(look).multiplyScalar(back ? -1 : 1)
      w.camera.position.set(me.x, me.y, me.z).addScaledVector(b, -dist).addScaledVector(lift, 4.6)
      const floor = Math.max(0, heightAt(land, w.camera.position.x, w.camera.position.z)) + 2
      if (w.camera.position.y < floor) w.camera.position.y = floor
      w.camera.up.copy(lift)
      a.copy(w.camera.position).add(b)
      w.camera.lookAt(a)
      w.look.rush = quiet ? 0 : rush * 0.55 + (me.burn ? 0.2 : 0)
      if (!quiet && (me.burn || me.stall)) w.shake(dt * 1.75)
      const field = cockpit.settings.field
      const wide = quiet ? 0 : rush * 13 + (me.burn ? 4 : 0)
      fov += (field * (1 - 0.46 * focus) + wide * (1 - focus) - fov) * ease(10)
      // Streaks of haze sell the speed in open air.
      if (!quiet && Math.random() < dt * me.v * 0.32) {
        b.randomDirection().multiplyScalar(26)
        w.fx.emit(me.x + n.x * 110 + b.x, me.y + n.y * 110 + b.y, me.z + n.z * 110 + b.z, {
          sprite: 'spark',
          size: 0.12,
          life: 0.9,
          color: sunset ? 0xffb084 : 0xffffff,
          alpha: 0.35,
          speed: 60,
          dir: [-n.x, -n.y, -n.z],
          spread: 0.01,
          stretch: 0.09,
        })
      }
    }
    if (Math.abs(w.camera.fov - fov) > 0.01) {
      w.camera.fov = fov
      w.camera.updateProjectionMatrix()
    }
    w.focus = (w.focus ?? new T.Vector3()).set(me.x, me.y, me.z)
    w.look.hurt = Math.max(0, w.look.hurt - dt * 1.4)
    scenery(dt, t)

    // Sound
    const alive = !mine.dead && !w.props.paused
    w.audio.loop('jet', 'jet', { gain: alive ? 0.3 + me.throttle * 0.12 : 0, freq: 70 + me.v * 0.9 })
    w.audio.loop('burn', 'rocket', { gain: alive && me.burn ? 0.42 : 0, freq: 92 })
    w.audio.loop('wind', 'wind', {
      gain: alive ? clamp(me.v / 420 + me.overload / 40, 0, 0.5) : 0,
      freq: 70 + me.v,
    })
    if (me.burn && !wasBurn && alive) {
      w.audio.play('dash', { gain: 1.4, rate: 0.7 })
      if (!quiet) w.shake(0.35)
    }
    wasBurn = me.burn
    if (!s.over) w.audio.music('battle', 0.5)
    w.audio.intensity = clamp(
      0.3 + (s.me.threat ? 0.5 : 0) + (s.me.target ? 0.2 : 0) + (mine.hp < 40 ? 0.2 : 0),
      0,
      1,
    )
    const threats = from.rockets
      .filter((r) => r.lock === w.id)
      .map((r) => ({ p: r, d: Math.hypot(r.x - me.x, r.y - me.y, r.z - me.z) }))
    beat -= dt
    if (beat < 0 && alive) {
      const near = Math.min(...threats.map((r) => r.d))
      if (threats.length) {
        beat = clamp(near / 900, 0.07, 0.42)
        w.audio.play('beep', { rate: 1.7, gain: 0.8 })
        if (near < 160 && !quiet) w.shake(0.12)
      } else if (s.me.scan > 0.05) {
        beat = s.me.scan >= 1 ? 0.13 : 0.3
        w.audio.play('tick', { rate: s.me.scan >= 1 ? 1.5 : 0.9, gain: 1.2 })
      } else if (me.stall) {
        beat = 0.4
        w.audio.play('error')
      } else beat = 0.1
    }
    hit += dt
    w.camera.updateMatrixWorld()
    overlay.draw({
      me,
      own: s.me,
      jets: others.filter((j) => !j.dead),
      threats,
      goal,
      aim: mouse ? aim : null,
      chart: !!w.key('KeyV'),
      ally,
      hit,
      t,
      sunset,
      dead: !!mine.dead || s.over > 0 || !!s.task?.done,
    })
  }
}
