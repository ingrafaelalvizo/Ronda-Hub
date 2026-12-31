import * as T from 'three'
import { courier, destroyScene, firearm, scenery } from './art'
import { effects, tether, circuit } from './effects'
import { GUNS, clamp, eye, hook, len, add, surface as wall, sub, unit, v, wired } from './shared'
import type { Actor, MapData, Vec } from './shared'

export type Preferences = {
  fov: number
  sensitivity: number
  aim: number
  assist: boolean
  vertical: number
  toggleAim: boolean
  invert: boolean
  shake: boolean
  flash: boolean
  quality: number
  saver: boolean
  reticle: string
  ghost: boolean
}
export const DEFAULTS: Preferences = {
  fov: 72,
  sensitivity: 1,
  aim: 0.62,
  assist: true,
  vertical: 1,
  toggleAim: false,
  invert: false,
  shake: true,
  flash: true,
  quality: 1,
  saver: false,
  reticle: 'cross',
  ghost: true,
}
function line(parent: T.Scene, color: number) {
  const geo = new T.BufferGeometry().setFromPoints([new T.Vector3(), new T.Vector3()])
  const m = new T.Line(geo, new T.LineBasicMaterial({ color, depthTest: true }))
  m.visible = false
  m.frustumCulled = false
  parent.add(m)
  return {
    set(a: Vec, b: Vec) {
      const p = geo.attributes.position
      p.setXYZ(0, a.x, a.y, a.z)
      p.setXYZ(1, b.x, b.y, b.z)
      p.needsUpdate = true
      m.visible = true
    },
    hide() {
      m.visible = false
    },
    dispose() {
      parent.remove(m)
      geo.dispose()
      m.material.dispose()
    },
  }
}
export function renderer(canvas: HTMLCanvasElement, map: MapData) {
  const engine = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
  const scene = new T.Scene(),
    overlay = new T.Scene()
  const camera = new T.PerspectiveCamera(72, 1, 0.09, 710),
    hands = new T.PerspectiveCamera(66, 1, 0.02, 4)
  const animate = scenery(scene, map),
    guns = [firearm(overlay, false), firearm(overlay, true)]
  const left = tether(scene, 0x01dac5),
    right = tether(scene, 0xff831c)
  const extension = line(scene, 0x01dac5),
    extension2 = line(scene, 0xff831c)
  const fx = effects(scene, overlay)
  const gates = circuit(scene)
  let drift = 0,
    bank = 0,
    eyeLevel = 1.62,
    lastYaw = 0,
    tilt = 0,
    aimSway = 0,
    lastPitch = 0,
    dip = 0,
    pace = 0
  let falling = 0,
    oldGun = 0,
    swapped = 0
  const stage = new T.Group()
  scene.add(stage)
  const ghost = courier(stage, 0, 1)
  ghost.root.traverse((child) => {
    if (!(child instanceof T.Mesh)) return
    const m = child.material
    m.vertexColors = false
    m.color.setHex(0x2afee8)
    m.transparent = true
    m.depthWrite = false
    m.opacity = 0.28
  })
  const actors = new Map<
    string,
    {
      model: ReturnType<typeof courier>
      wire: ReturnType<typeof line>
      wire2: ReturnType<typeof line>
      trail: ReturnType<typeof line>
      fallen: number
    }
  >()
  engine.autoClear = false
  let w = 0,
    h = 0,
    quality = 0,
    fireAt = -500,
    boltAt = -500,
    zoom = 0
  const surface = (x: Vec) => new T.Vector3(x.x, x.y, x.z).project(camera)
  function project(point: Vec) {
    const p = surface(point)
    return p.z > 1 || p.z < 0 ? null : { x: ((1 + p.x) * w) / 2, y: ((1 - p.y) * h) / 2 }
  }
  return {
    shoot(at: number, a: Vec, b: Vec, local: boolean, predicted = false) {
      const muzzle = new T.Vector3(0.21 - zoom * 0.16, -0.17 + zoom * 0.09, -0.74)
        .applyQuaternion(camera.quaternion)
        .add(camera.position)
      fx.trace(at, local ? muzzle : a, b)
      if (local && !predicted) fireAt = at
    },
    recoil(at: number) {
      fireAt = at
    },
    impact: fx.pop,
    bolt(at: number) {
      boltAt = at
    },
    project,
    render(
      time: number,
      me: Actor,
      others: Actor[],
      aim: boolean,
      prefs: Preferences,
      delta: number,
      bullet: number,
      paceCar: { p: Vec; yaw: number } | null,
    ) {
      if (w !== canvas.clientWidth || h !== canvas.clientHeight || quality !== prefs.quality) {
        w = canvas.clientWidth
        h = canvas.clientHeight
        quality = prefs.quality
        engine.setPixelRatio(Math.min(window.devicePixelRatio, 1.5) * quality)
        engine.setSize(w, h, false)
        camera.aspect = hands.aspect = w / (h || 1)
        hands.updateProjectionMatrix()
      }
      animate(time * 0.001)
      ghost.root.visible = !!paceCar && len(sub(paceCar.p, me.p)) > 1.7
      if (paceCar && ghost.root.visible) {
        ghost.root.position.copy(paceCar.p)
        ghost.root.rotation.y = paceCar.yaw
        ghost.legs[0].rotation.x = 0.54 * Math.sin(time * 0.013)
        ghost.legs[1].rotation.x = -ghost.legs[0].rotation.x
        ghost.shadow.visible = false
      }
      for (const [id, { model, wire, wire2, trail }] of actors) {
        if (!others.some((a) => a.id === id)) {
          stage.remove(model.root)
          destroyScene(model.root)
          wire.dispose()
          wire2.dispose()
          trail.dispose()
          actors.delete(id)
          continue
        }
        model.root.visible = false
        wire.hide()
        wire2.hide()
        trail.hide()
      }
      for (const a of others) {
        if (!a.hp && !actors.has(a.id)) continue
        if (!actors.has(a.id))
          actors.set(a.id, {
            model: courier(stage, a.team, a.skin),
            fallen: 0,
            wire: line(scene, 0x38fcee),
            wire2: line(scene, 0xffbb51),
            trail: line(scene, 0xff8a43),
          })
        const {
          model: { root, legs, scarf, body, shadow, arms },
          wire,
          wire2,
          trail,
        } = actors.get(a.id)!
        const rig = actors.get(a.id)!
        if (a.hp) rig.fallen = 0
        else if (!rig.fallen) rig.fallen = time
        const tumble = rig.fallen ? clamp((time - rig.fallen) / 740, 0, 1) : 0
        if (tumble >= 1) continue
        root.visible = true
        root.position.copy(a.p)
        root.rotation.set(0, a.yaw, 0, 'YXZ')
        const swing = wired(a) && !a.grounded
        const stride = a.grounded
          ? clamp(len(a.vel) / 9, 0, 1) * 0.65 * Math.sin(time * 0.014)
          : 0.45 + 0.16 * Math.cos(time * 0.006)
        root.scale.setScalar(1 - tumble ** 4)
        root.scale.y *= a.sliding ? 0.66 : 1
        legs[0].rotation.x = a.sliding ? 1.38 : stride + (swing ? 0.35 : 0)
        legs[1].rotation.x = a.sliding ? 1.11 : -stride
        const rush = clamp(len(a.vel) / 18, 0, 1)
        for (let j = 0; j < scarf.length; j++) {
          scarf[j].rotation.x =
            (j === 0 ? 0.91 - rush * 0.99 : 0) + (0.085 + 0.09 * rush) * Math.cos(time * 0.012 - j * 1.14)
          scarf[j].rotation.y = 0.13 * Math.sin(time * 0.009 - j * 0.77)
        }
        const lean = -0.07 * Math.abs(stride) + (swing ? 0.115 : 0)
        body.rotation.x = lean
        body.position.z = -1.4 * lean
        body.position.y = 0.017 * Math.sin(time * 0.003 + a.skin)
        arms[0].rotation.x = a.anchor ? 1.05 : a.pitch * 0.8
        arms[1].rotation.x = a.anchor2 ? 0.73 : a.pitch * 0.8
        arms[0].rotation.z = a.anchor ? -0.51 : 0
        arms[1].rotation.z = a.anchor2 ? 0.51 : 0
        shadow.visible = a.grounded && !tumble
        shadow.position.y = a.grounded && a.p.y < 0.01 && Math.hypot(a.p.x, a.p.z) < 8 ? 0.102 : 0.048
        if (tumble) {
          root.position.y += Math.sin(tumble * Math.PI) * 1.7
          root.rotation.x = tumble * 4.6
          root.rotation.z = tumble * 1.2
          continue
        }
        const hand = (side: number) =>
          add(eye(a), v(0.4 * side * Math.cos(a.yaw), 0.07, -0.4 * side * Math.sin(a.yaw)))
        if (a.anchor) wire.set(hand(-1), a.anchor)
        if (a.anchor2) wire2.set(hand(1), a.anchor2)
        if (!a.grounded && len(a.vel) > 9) trail.set(eye(a), add(eye(a), a.vel, -0.115))
      }
      const muzzle = time - fireAt,
        bolt = time - boltAt,
        cycle = GUNS[me.gun].cycle
      const kick = muzzle >= 0 && muzzle < 220 ? Math.sin(Math.PI * (muzzle / 220) ** 0.52) : 0

      const speed = Math.hypot(me.vel.x, me.vel.z)
      const response = 1 - Math.exp(-delta * 14)
      pace += Math.min(speed, 18) * delta * 1.6
      const fast = clamp((speed - 11) / 22, 0, 1)
      const bankTarget =
        (me.run * 0.092 +
          0.19 * Math.sin(Math.PI * clamp(me.roll / 0.4, 0, 1)) +
          clamp((me.vel.x * Math.cos(me.yaw) - me.vel.z * Math.sin(me.yaw)) * 0.006, -0.072, 0.072)) *
        (aim ? 0.04 : 1)
      bank += ((prefs.shake ? bankTarget : 0) - bank) * response
      drift +=
        ((prefs.shake && !aim ? (me.boosting || me.dash < 0.23 ? 1 : fast * 0.59) : 0) - drift) * response
      if (me.grounded && falling < -5) dip = clamp(-falling * 0.011, 0.04, 0.26)
      falling = me.vel.y
      dip *= Math.exp(-delta * 14)
      if (me.gun !== oldGun) {
        oldGun = me.gun
        swapped = 1
      }
      swapped = Math.max(0, swapped - delta * 5.8)
      tilt += (clamp((me.yaw - lastYaw) * 0.19, -0.07, 0.07) - tilt) * response
      aimSway += (clamp((me.pitch - lastPitch) * 0.21, -0.07, 0.07) - aimSway) * response
      lastYaw = me.yaw
      lastPitch = me.pitch
      eyeLevel += ((me.sliding ? 1 : 1.62) - eyeLevel) * (1 - Math.exp(-delta * 24))
      const sway = prefs.shake && me.grounded && !aim && !me.sliding ? Math.min(speed / 9, 1) : 0
      camera.position.set(
        me.p.x,
        me.p.y + eyeLevel + sway * 0.024 * Math.sin(pace * 1.22) - (prefs.shake ? dip : 0),
        me.p.z,
      )
      camera.rotation.set(me.pitch + (prefs.shake ? kick * 0.017 : 0), me.yaw, bank, 'YXZ')
      zoom += ((aim ? 1 : 0) - zoom) * (1 - Math.exp(-delta * 24))
      camera.fov = (prefs.fov + drift * 12 - bullet * 16) * (1 - zoom * (1 - GUNS[me.gun].zoom))
      camera.updateProjectionMatrix()
      const target = hook(map, me, !!me.anchor && !me.anchor2)
      left(time, camera, me.anchor, -1, me.boosting, me.length)
      right(time, camera, me.anchor2, 1, me.boosting, me.length2)
      if (me.anchor && me.tail) extension.set(me.anchor, me.tail)
      else extension.hide()
      if (me.anchor2 && me.tail2) extension2.set(me.anchor2, me.tail2)
      else extension2.hide()
      fx.draw(time, me, prefs.flash ? drift : 0, hands.aspect)
      const position = eye(me)
      gates(me.trial, time, prefs.shake)
      engine.clear()
      engine.render(scene, camera)
      if (me.hp && bullet === 0 && (zoom < 0.96 || me.gun === 1)) {
        guns.forEach((g, i) => (g.group.visible = i === me.gun))
        const { group, hammer, bolt: handle, casing, flare, hand } = guns[me.gun]
        const eject = (bolt - cycle * 0.21) * 0.001
        casing.visible = prefs.flash && eject >= 0 && eject < 0.33
        if (casing.visible) {
          casing.position.set(
            0.082 + eject * 1.34,
            0.05 + eject * 1.56 - 5.1 * eject ** 2,
            0.012 - eject * 0.12,
          )
          casing.rotation.set(eject * 23, 0.9, eject * 12.5)
        }
        flare.visible = prefs.flash && muzzle >= 0 && muzzle < 66
        if (flare.visible) {
          flare.rotation.z = muzzle * 0.029
          flare.scale.setScalar((me.gun ? 0.62 : 1) * (1 - (muzzle / 66) ** 2))
        }
        const rack = bolt >= 0 && bolt < cycle ? Math.sin((Math.PI * bolt) / cycle) : 0
        const reload = me.reloadAt
          ? Math.sin(Math.PI * clamp((me.reloadAt - time) / GUNS[me.gun].reload, 0, 1))
          : 0
        hammer.rotation.x = rack * 0.86
        handle.rotation.z = rack * 1.25
        handle.position.z = 0.056 + rack * 0.105
        const grasp = me.gun ? 0 : Math.min(1, rack * 2.1)
        hand.position.set(
          0.089 * grasp - 0.041 * rack,
          0.1 * grasp + 0.11 * rack,
          0.057 * grasp + 0.103 * rack,
        )
        hand.rotation.z = 0.17 * grasp
        const scope = me.gun === 0 ? 1 : 0
        group.position.set(
          0.235 * (1 - zoom) + sway * 0.014 * Math.sin(pace * 0.65) + tilt * 0.5,
          -0.265 +
            (0.193 - 0.04 * scope) * zoom +
            0.008 * sway * Math.sin(pace * 1.22) -
            reload * 0.13 -
            aimSway * 0.42 -
            drift * 0.035 -
            swapped * 0.22,
          -0.575 + kick * 0.047 - 0.04 * zoom,
        )
        group.rotation.set(
          kick * 0.14 + reload * 0.6 - rack * 0.1 - swapped * 0.47 + aimSway,
          (1 - zoom) * 0.19 + tilt,
          reload * 0.81 + 0.06 * rack + bank + drift * 0.2,
        )
        engine.clearDepth()
        engine.render(overlay, hands)
      }
      const exit = wired(me) && len(me.vel) > 2 ? project(add(position, me.vel, 0.47)) : null
      if (exit) {
        exit.x = clamp(exit.x, 30, w - 30)
        exit.y = clamp(exit.y, 75, h - 96)
      }
      const markers = others.flatMap((actor) => {
        if (!actor.hp) return []
        const head = eye(actor),
          p = project(add(head, v(0, 0.55)))
        if (!p || p.x < 18 || p.y < 55 || p.x > w - 18 || p.y > h - 88) return []
        const ray = sub(head, position),
          range = len(ray)
        if (range > (aim ? 126 : 88) || wall(map, position, unit(ray)) + 0.12 < range) return []
        return [
          {
            ...p,
            id: actor.id,
            range: Math.round(range),
            ally: !!(me.team && me.team === actor.team),
            hp: actor.hp,
          },
        ]
      })
      const snap = target.point && !(me.anchor && me.anchor2) ? project(target.point) : null
      const guide =
        snap && Math.hypot(snap.x - w / 2, snap.y - h / 2) > 24 && snap.y > 60 && snap.y < h - 78
          ? snap
          : null
      return { t: target.t, valid: !!target.point, exit, markers, drift, guide }
    },
    dispose() {
      destroyScene(scene)
      destroyScene(overlay)
      engine.dispose()
      engine.forceContextLoss()
    },
  }
}

export function sounds() {
  let ctx: AudioContext | undefined
  let fx: ReturnType<typeof mix> | undefined
  function tone(hz: number, to: number, duration: number, gain: number, type: OscillatorType, delay = 0) {
    if (!ctx || ctx.state !== 'running') return
    const node = ctx.createOscillator(),
      amp = ctx.createGain(),
      t = ctx.currentTime + delay
    node.type = type
    node.frequency.setValueAtTime(hz, t)
    node.frequency.exponentialRampToValueAtTime(to, t + duration)
    amp.gain.setValueAtTime(0.0001, t)
    amp.gain.linearRampToValueAtTime(gain, t + 0.004)
    amp.gain.exponentialRampToValueAtTime(0.0001, t + duration)
    node.connect(amp).connect(fx!.limiter)
    node.start(t)
    node.stop(t + duration + 0.01)
  }
  return {
    async unlock() {
      if (typeof AudioContext === 'undefined') return false
      try {
        ctx ??= new AudioContext()
        fx ??= mix(ctx)
        await ctx.resume()
        return ctx.state === 'running'
      } catch {
        return false
      }
    },
    travel(a: Actor, gain: number) {
      fx?.update(a, gain)
    },
    play(event: string, volume: number, streak = 1) {
      if (!volume) return
      if (event === 'release' || event === 'dash') {
        const dash = event === 'dash'
        fx?.noise(dash ? 210 : 750, dash ? 7200 : 3410, 0.37, 0.34 * volume)
        tone(dash ? 115 : 246, dash ? 470 : 740, 0.19, 0.11 * volume, 'triangle')
      } else if (event === 'gate') {
        const hz = 330 * 2 ** (streak / 6)
        tone(hz, hz, 0.32, 0.12 * volume, 'triangle')
        tone(hz * 1.5, hz * 1.5, 0.38, 0.13 * volume, 'sine', 0.068)
        fx?.noise(3300, 800, 0.29, 0.16 * volume)
      } else if (event === 'boost') {
        fx?.noise(140, 5100, 0.67, 0.51 * volume)
        tone(89, 348, 0.39, 0.15 * volume, 'triangle')
      } else if (event === 'land' || event === 'slide') {
        fx?.noise(1280, 140, event === 'slide' ? 0.42 : 0.18, 0.38 * volume)
        tone(107, 28, 0.14, 0.23 * volume, 'sine')
      } else if (event === 'wall' || event === 'pad') {
        fx?.noise(630, 2200, 0.22, 0.42 * volume)
        tone(210, event === 'pad' ? 770 : 410, 0.22, 0.11 * volume, 'triangle')
      } else if (event === 'shot' || event === 'pistol') {
        fx?.noise(3200, 146, 0.25, 0.75 * volume)
        fx?.noise(1450, 65, 0.49, 0.36 * volume, 0.061)
        tone(event === 'shot' ? 149 : 252, 41, 0.34, 0.34 * volume, 'sine')
        tone(320, 34, 0.34, 0.46 * volume, 'triangle')
        tone(2200, 120, 0.13, 0.16 * volume, 'sawtooth')
      } else if (event === 'hook') {
        tone(320, 1320, 0.18, 0.067 * volume, 'sine')
        fx?.noise(6250, 920, 0.35, 0.25 * volume)
        tone(1560, 840, 0.05, 0.097 * volume, 'square', 0.089)
      } else if (event === 'reload' || event === 'bolt') {
        tone(1150, 280, 0.084, 0.09 * volume, 'square')
        tone(880, 252, 0.09, 0.07 * volume, 'square', 0.15)
      } else if (event === 'kill' || event === 'refill') {
        tone(290, 59, 0.35, 0.24 * volume, 'triangle')
        const shift = 2 ** (Math.min(7, streak - 1) / 12)
        const melody = streak > 2 ? [392, 587, 784, 988, 1568] : [494, 740, 988]
        melody.forEach((hz, i) => tone(hz * shift, hz * shift, 0.39, 0.12 * volume, 'sine', i * 0.054))
        if (streak > 1) fx?.noise(500, 3300, 0.43, 0.22 * volume)
      } else if (event === 'damage') tone(181, 55, 0.16, 0.15 * volume, 'triangle')
      else if (event === 'head') {
        fx?.noise(4850, 1330, 0.12, 0.65 * volume)
        tone(1976, 1650, 0.17, 0.17 * volume, 'sine')
        tone(2960, 2390, 0.26, 0.09 * volume, 'sine', 0.024)
      } else tone(664, 331, 0.18, 0.15 * volume, 'sine')
    },
    dispose() {
      void ctx?.close()
    },
  }
}

function mix(ctx: AudioContext) {
  const limiter = ctx.createDynamicsCompressor()
  limiter.threshold.value = -10
  limiter.knee.value = 9
  limiter.ratio.value = 7
  limiter.attack.value = 0.003
  limiter.connect(ctx.destination)
  const buffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate),
    data = buffer.getChannelData(0)
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
  function noise(freq: number, end: number, duration: number, gain: number, delay = 0) {
    if (!gain) return
    const node = ctx.createBufferSource(),
      amp = ctx.createGain(),
      filter = ctx.createBiquadFilter(),
      t = ctx.currentTime + delay
    node.buffer = buffer
    node.connect(filter).connect(amp).connect(limiter)
    filter.type = 'bandpass'
    filter.Q.value = 0.75
    filter.frequency.setValueAtTime(freq, t)
    filter.frequency.exponentialRampToValueAtTime(end, t + duration)
    amp.gain.setValueAtTime(gain, t)
    amp.gain.exponentialRampToValueAtTime(0.0001, t + duration)
    node.start(t, Math.random())
    node.stop(t + duration)
  }
  const wind = ctx.createBufferSource(),
    filter = ctx.createBiquadFilter(),
    amp = ctx.createGain()
  wind.buffer = buffer
  wind.loop = true
  wind.connect(filter).connect(amp).connect(limiter)
  filter.frequency.value = 450
  amp.gain.value = 0
  wind.start()
  const motor = ctx.createOscillator(),
    engine = ctx.createGain()
  motor.type = 'triangle'
  motor.frequency.value = 82
  motor.connect(engine).connect(limiter)
  engine.gain.value = 0
  motor.start()
  let nextStep = 0,
    nextBell = 7
  return {
    limiter,
    noise,
    update(a: Actor, gain: number) {
      const t = ctx.currentTime,
        speed = len(a.vel),
        rush = clamp((speed - 9) / 28, 0, 1)
      if (t > nextBell && gain) {
        nextBell = t + 17
        for (const harmonic of [1, 2.01, 3.42]) {
          const bell = ctx.createOscillator(),
            tail = ctx.createGain()
          bell.frequency.value = 392 * harmonic
          tail.gain.setValueAtTime((0.024 * gain) / harmonic, t)
          tail.gain.exponentialRampToValueAtTime(0.0001, t + 2.3)
          bell.connect(tail).connect(limiter)
          bell.start()
          bell.stop(t + 2.4)
        }
      }
      motor.frequency.setTargetAtTime(82 + rush * 170 + (wired(a) ? 38 : 0), t, 0.075)
      engine.gain.setTargetAtTime((a.boosting ? 0.062 : wired(a) ? 0.018 * rush : 0) * gain, t, 0.045)
      filter.frequency.setTargetAtTime(360 + 1100 * rush + (a.boosting ? 620 : 0), t, 0.05)
      amp.gain.setTargetAtTime(
        (rush * 0.11 + (a.boosting ? 0.12 : 0) + (a.sliding ? 0.08 : 0)) * gain,
        t,
        0.085,
      )
      if (t > nextStep && speed > 4 && a.grounded && !a.sliding) {
        nextStep = t + Math.max(0.21, 2.8 / speed)
        noise(1050, 110, 0.136, 0.23 * gain)
        noise(340, 80, 0.082, 0.22 * gain, 0.023)
      }
    },
  }
}
