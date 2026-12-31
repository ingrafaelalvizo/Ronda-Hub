import * as T from 'three'
import type { World } from '../common/stage'
import { clamp } from '../common/net'
import { airliner } from './jet'
import { interior } from './interior'
import { route } from './route'
import { seatPos, moveCabin, type Walker } from './cabin'
import { binFor, binSide, binZ, luggage, juice } from './galley'

export function run(w: World) {
  const landscape = route(w, w.s.length)
  const root = w.group(w.scene)
  const jet = airliner(w, root)
  const inside = interior(w, root)
  const panel = w.canvas.parentElement!
  const pos = new T.Vector3()
  let prediction: Walker | undefined
  let lastStep = -1,
    lastBins = 0,
    lastMake = 0,
    lastStumble = 0,
    lastDish = 0,
    lastJob = 0,
    lastService = 0,
    lastFix = '',
    lastPhase = '',
    lastFire = 0,
    lastPower = 0,
    lastAdvisory = '',
    lastFlash = false,
    lastShear = false,
    stallAt = -1,
    resolved = 0,
    iceAlarm = false
  w.padMap[0] = 'KeyT'
  w.focus = new T.Vector3()
  w.shadowRadius = 51
  w.look.bloom = 0.21
  w.look.saturation = 1.11
  w.audio.music('ocean', 0.28)
  panel.addEventListener('pointerdown', () => w.unlock(), { signal: w.controller.signal })
  let rail = -1
  panel.addEventListener(
    'pointerdown',
    (e) => {
      if (w.props.paused || !(e.target as Element)?.closest('[data-rail]')) return
      rail = e.pointerId
      w.keys.add('Space')
      w.input()
    },
    { signal: w.controller.signal },
  )
  const letGo = (e: PointerEvent) => {
    if (rail !== e.pointerId) return
    rail = -1
    w.keys.delete('Space')
    w.input()
  }
  window.addEventListener('pointerup', letGo, { signal: w.controller.signal })
  window.addEventListener('pointercancel', letGo, { signal: w.controller.signal })
  const sound = (s: any, cabin: boolean, me: Walker) => {
    const a = w.audio
    a.loop('storm', 'rain', { gain: s.rain * (cabin ? 0.09 : 0.3) })
    if (!iceAlarm && s.ice >= 8) a.play('alarm', { gain: 0.48 })
    iceAlarm = s.ice >= 8
    a.intensity = s.rain > 0.42 || s.fire || !s.bus || s.squall > 0 ? 0.91 : 0.19
    a.loop('breeze', 'wind', {
      gain: ((cabin ? 0.08 : 0.24) * s.v) / 150 + s.wx.shear * 0.24,
      freq: 130 + s.v,
    })
    a.loop('turbine', 'jet', { gain: s.thrust * (cabin ? 0.12 : 0.25), freq: 34 + s.thrust * 60 })
    a.loop('pressurise', 'hum', { gain: cabin ? 0.084 : 0, freq: 72 })
    a.loop('people', 'crowd', { gain: cabin ? 0.08 : 0, freq: 135 })
    a.loop('cart', 'roll', {
      gain: cabin && me.cart && !me.stumble && (w.steer || w.throttle) ? 0.21 : 0,
      freq: 66,
    })
    a.loop('taxi', 'roll', { gain: s.y === 0 ? Math.min(0.3, s.v * 0.004) : 0, freq: 40 + s.v })
    a.loop('fire', 'fire', { gain: s.fire && !cabin ? 0.18 : 0, freq: 125 })
    if (w.props.paused) return
    if (!lastFlash && s.wx.flash > 0) a.play('thunder', { gain: cabin ? 0.16 : 0.35 })
    lastFlash = s.wx.flash > 0
    if (!lastShear && s.wx.shear > 0) {
      a.play('alarm', { gain: 0.44 })
      w.shake(0.18)
    }
    lastShear = s.wx.shear > 0
    if (s.stall && !s.landed && s.elapsed > stallAt) {
      a.play('alarm', { gain: 0.52 })
      stallAt = s.elapsed + 1.7
    }
    const key = s.advisory ? s.advisory.system + ':' + s.advisory.active : ''
    if (key && key !== lastAdvisory && !s.fire) a.play(s.advisory.active ? 'alarm' : 'notify', { gain: 0.6 })
    if (s.resolved > resolved) a.play('star', { gain: 0.44 })
    resolved = s.resolved
    lastAdvisory = key
    const step = Math.floor(me.steps * 1.54)
    if (cabin && step !== lastStep) a.play('step', { gain: 0.48 })
    lastStep = step
    if (cabin) {
      if (s.openBins.length !== lastBins)
        a.play(s.openBins.length > lastBins ? 'snap' : 'clank', { gain: 0.5 })
      if (me.making && me.making !== lastMake)
        a.play(me.making === juice ? 'splash' : 'steam', { gain: 0.53 })
      if (me.stumble > lastStumble) a.play('thud', { gain: 0.55 })
      if (me.dish && me.dish !== lastDish) a.play('bell', { gain: 0.34 })
    }
    lastBins = s.openBins.length
    lastMake = me.making
    lastStumble = me.stumble
    lastDish = me.dish
    if (s.jobs.length > lastJob) a.play('notify')
    if (s.service > lastService) a.play('star', { gain: 0.45 })
    if (s.fire && !lastFire) {
      a.play('alarm')
      w.shake(0.27)
    }
    if (s.phase !== lastPhase || lastFix !== s.broadcast) {
      if (s.landed) {
        a.play('cheer')
        a.play('success')
        a.play('land')
        w.shake(0.34)
        for (const side of [-1, 1])
          w.fx.burst('steam', s.x + side * 4.65, 0.44, -s.d + 3, { n: 24, speed: 4, life: 2, size: 1.75 })
      } else if (s.started) {
        a.play('bell', { gain: 0.25 })
        const c = w.ctx
        if (c && w.props.volume) {
          for (let i = 0; i < 8; i++) {
            const o = c.createOscillator(),
              gain = c.createGain(),
              filter = c.createBiquadFilter(),
              t = c.currentTime + 0.42 + i * 0.115
            o.type = 'sawtooth'
            o.frequency.setValueAtTime(118 + Math.sin(i * 1.84) * 18, t)
            o.frequency.linearRampToValueAtTime(123 - i * 2, t + 0.11)
            filter.type = 'bandpass'
            filter.frequency.value = 770 + Math.sin(i * 3.7) * 225
            gain.gain.setValueAtTime(0, t)
            gain.gain.linearRampToValueAtTime(w.props.volume * 0.037, t + 0.02)
            gain.gain.linearRampToValueAtTime(0, t + 0.13)
            o.connect(filter).connect(gain).connect(c.destination)
            o.start(t)
            o.stop(t + 0.14)
          }
        }
      }
    }
    if (lastPower !== s.gear + s.flaps * 2) a.play('servo', { gain: 0.37 })
    lastPower = s.gear + s.flaps * 2
    lastJob = s.jobs.length
    lastService = s.service
    lastFire = s.fire
    lastPhase = s.phase
    lastFix = s.broadcast
  }
  let orbit = -1.05,
    elevation = 0.259,
    zoom = 64,
    prev = '',
    pitch = -0.13,
    azimuth = 0,
    moving = 0,
    seated = -1
  const view = () => panel.dataset.view || 'deck'
  let start: { x: number; y: number } | undefined
  const cycle = () => panel.querySelector<HTMLButtonElement>('[data-cycle]')?.click()
  const opt = { signal: w.controller.signal }
  w.canvas.addEventListener(
    'pointerdown',
    (e) => {
      start = view() === 'jet' && !e.button ? { x: e.clientX, y: e.clientY } : undefined
    },
    opt,
  )
  w.canvas.addEventListener(
    'pointermove',
    (e) => {
      if (start && Math.hypot(e.clientX - start.x, e.clientY - start.y) > 4) start = undefined
    },
    opt,
  )
  w.canvas.addEventListener(
    'pointerup',
    () => {
      if (start && !w.props.paused && view() === 'jet') cycle()
      start = undefined
    },
    opt,
  )
  w.canvas.addEventListener(
    'pointercancel',
    () => {
      start = undefined
    },
    opt,
  )
  const look = (dx: number, dy: number) => {
    const e = { movementX: dx, movementY: dy }
    moving = 3
    if (view() === 'jet') {
      orbit -= e.movementX * 0.006
      elevation = clamp(elevation + e.movementY * 0.005, -0.46, 1.25)
    } else {
      azimuth -= e.movementX * 0.005
      if (view() === 'deck') azimuth = clamp(azimuth, -1.46, 1.46)
      pitch = clamp(pitch - e.movementY * 0.005, -1.08, 1.13)
    }
  }
  w.onMove = (e) => {
    if (w.key('Mouse0')) look(e.movementX, e.movementY)
  }
  w.onLook = look
  w.onWheel = (d) => (zoom = clamp(zoom + d * 0.03, 37, 127))
  w.onKey = (key) => {
    if (key.startsWith('Mouse')) return
    if (key === 'KeyC') {
      cycle()
      return
    }
    if (view() === 'jet') return
    if (key === 'KeyV') {
      panel.querySelector<HTMLButtonElement>('[data-walk]')?.click()
      return
    }
    if (key === 'KeyM') {
      panel.querySelector<HTMLButtonElement>('[data-chart]')?.click()
      return
    }

    if (view() === 'cabin') {
      if (key === 'KeyE') panel.querySelector<HTMLButtonElement>('[data-action]')?.click()
      if (key === 'KeyQ') panel.querySelector<HTMLButtonElement>('[data-bin]')?.click()
      if (key === 'KeyR' && seated < 0) azimuth += Math.PI
      if (key === 'KeyF') w.send({ type: 'seat' })
      if (key === 'KeyB') w.send({ type: 'belt' })
    } else w.send({ type: 'key', key })
  }
  return (dt: number, t: number) => {
    const s = w.s,
      v = view(),
      outside = v === 'jet',
      deck = v === 'deck'
    const me = (s.a as Walker[]).find((q) => q.id === w.id)
    if (!me) return
    const cabin = v === 'cabin'
    if (prev !== v) {
      azimuth = cabin ? me.yaw : 0
      pitch = cabin ? -0.12 : -0.14
      prev = v
      prediction = undefined
      w.aim = azimuth
      w.padMap[0] = cabin ? 'KeyE' : 'KeyT'
      w.padMap[1] = cabin ? 'KeyF' : 'KeyB'
      w.padMap[2] = cabin ? 'KeyB' : 'KeyP'
      w.padMap[3] = 'KeyC'
      w.padMap[4] = cabin ? 'ShiftLeft' : 'KeyR'
      w.padMap[5] = 'KeyI'
      w.padMap[6] = cabin ? 'Space' : 'Mouse2'
      if (cabin && Math.abs(me.z + 17.7) < 0.4) azimuth = Math.PI
      w.reset()
      w.camera.fov = outside ? 48 : deck ? 70 : 83
      w.camera.near = outside ? 0.78 : 0.078
      w.camera.updateProjectionMatrix()
    }
    if (deck && !w.key('Mouse0')) {
      moving = Math.max(0, moving - dt)
      if (!moving) {
        const reset = 1 - Math.exp(-dt * 4)
        azimuth += reset * -azimuth
        pitch += reset * (-0.14 - pitch)
      }
    }
    if (cabin) {
      if (me.seat !== seated) {
        if (me.seat >= 0) {
          azimuth = me.x < 0 ? 0.58 : -0.58
          pitch = -0.13
        } else azimuth = Math.PI
        seated = me.seat
      }
      azimuth += dt * 2.17 * (w.key('ArrowLeft') - w.key('ArrowRight'))
      pitch = clamp(pitch + dt * 1.43 * (w.key('ArrowUp') - w.key('ArrowDown')), -1.16, 1.11)
      w.aim = azimuth
    }
    sound(s, cabin, me)
    w.engine(
      29 + s.thrust * 53 + s.v * 0.072,
      s.started ? 0.17 + s.thrust * (outside ? 0.68 : 0.38) : 0,
      true,
    )
    jet.hull.visible = outside
    inside.cabin.visible = !outside
    root.position.set(s.x, s.y + 5.065, -s.d)
    root.rotation.set(s.pitch, -s.yaw, -s.roll, 'YXZ')
    w.focus!.copy(root.position)
    jet.update(dt, t, s)
    w.camera.position.copy(root.position)
    w.camera.quaternion.copy(root.quaternion)
    if (outside) {
      // Chase camera stays level against the horizon, including during coordinated turns.
      moving = Math.max(0, moving - dt)
      if (s.started && !moving && !w.key('Mouse0')) {
        orbit *= Math.exp(-dt * 0.38)
        elevation += (0.233 - elevation) * dt * 0.74
      }
      w.camera.rotation.set(
        -Math.max(-Math.asin(Math.min(0.9, s.y / zoom)), elevation),
        -s.yaw + orbit,
        0,
        'YXZ',
      )
      w.camera.translateZ(zoom)
      w.camera.translateY(2.6 - Math.min(2.9, s.y * 0.03))
    } else {
      if (deck) {
        w.camera.translateX(s.pilot === w.id ? -0.799 : 0.799)
        w.camera.translateY(0.848)
        w.camera.translateZ(-22.54)
      } else {
        if (
          !prediction ||
          prediction.seat !== me.seat ||
          Math.hypot(me.x - prediction.x, me.z - prediction.z) > 1.25
        )
          prediction = { ...me }
        else {
          const factor = 1 - Math.exp(-dt * 12)
          prediction.x += (me.x - prediction.x) * factor
          prediction.z += (me.z - prediction.z) * factor
        }
        if (!w.props.paused && me.seat === -1) {
          prediction.cart = me.cart
          prediction.stumble = me.stumble
          moveCabin(
            prediction,
            { x: w.steer, y: w.throttle, aim: azimuth, up: 0, keys: [...w.keys], t },
            dt,
            s.roll,
            s.bump,
          )
        }
        w.camera.translateX(prediction.x)
        w.camera.translateY(
          (me.seat >= 0 ? 0.694 : 0.853) + (w.props.reducedMotion ? 0 : Math.sin(me.steps * 6) * 0.021),
        )
        if (!w.props.reducedMotion && me.stumble) w.camera.translateY(-0.48 * Math.sin(me.stumble * 2.85))
        w.camera.translateZ(prediction.z - (me.seat >= 0 ? 0.128 : 0))
      }
      w.camera.rotateY(azimuth)
      w.camera.rotateX(pitch)
      if (!w.props.reducedMotion) {
        if (cabin) w.camera.rotateZ(-me.slide * 0.038 + 0.19 * Math.sin(me.stumble * 2.85))
        w.camera.translateY(0.043 * s.bump * (cabin && me.braced ? 0.23 : 1))
      }
      w.camera.updateMatrixWorld()
      root.updateWorldMatrix(true, false)
      for (const el of panel.querySelectorAll<HTMLElement>('[data-tag]')) {
        const seat = Number(el.dataset.tag)
        const at = seatPos(seat)
        const bag = s.jobs.find((j: { seat: number; kind: number }) => j.seat === seat && j.kind === luggage)
        if (bag) {
          const bin = binFor(seat)
          pos.set(
            binSide(bin) * (bag.holder || bag.packed ? 1.48 : 1.15),
            bag.holder || bag.packed ? 1.48 : -0.24,
            binZ(bin),
          )
        } else pos.set(at.x, 1.09, at.z)
        pos.applyMatrix4(root.matrixWorld).project(w.camera)
        el.style.visibility =
          pos.z > 1 || pos.z < 0 || Math.abs(pos.x) > 0.88 || Math.abs(pos.y) > 0.7 ? 'hidden' : 'visible'
        el.style.left = (pos.x + 1) * 50 + '%'
        el.style.top = (1 - pos.y) * 50 + '%'
      }
    }
    if (!w.props.reducedMotion && s.rain > 0.2) {
      w.camera.rotateZ(s.rain * (0.004 * Math.sin(t * 4) + 0.003 * Math.sin(t * 14)))
      w.camera.translateY(0.021 * Math.sin(t * 5) * s.rain)
    }
    inside.update(s, t, deck || (cabin && me.z < -18))
    landscape(s, w.props.reducedMotion ? 0 : t, outside)
  }
}
