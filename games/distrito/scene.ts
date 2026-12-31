import * as T from 'three'
import { lookSpeed, recoil, type Look } from './aim'
import { type World } from '../common/stage'
import { clamp, rng } from '../common/net'
import { Predictor } from '../common/predict'
import { callsign, kits, layout, trainAt, Unit } from './map'
import { armor, bases, solo, waypoint, type Core, type Flag } from './objectives'
import {
  bit,
  drive,
  eyes,
  Field,
  idle,
  pack,
  spread,
  traceRound,
  vector,
  type Input,
  type Shot,
} from './blocks'
import type { Bomb, Burst, Mark, Strike } from './server'
import { armory } from './guns'
import { squad } from './operator'
import { rubble } from './rubble'
import { storm } from './storm'
import { electric } from './power'
import { stormAt } from './weather'
import { Killcam } from './killcam'
import { spatial, step } from './sound'

const colors = [0x30cdf9, 0xff7839],
  taps: Record<string, number> = {
    Space: bit.jump,
    ControlLeft: bit.slide,
    ControlRight: bit.slide,
    KeyC: bit.slide,
    Mouse0: bit.fire,
    KeyQ: bit.grapple,
    KeyF: bit.strike,
    KeyX: bit.strike,
    KeyR: bit.reload,
    KeyG: bit.tool,
  }
function rainfall(w: World) {
  const random = rng(831),
    rain = new Float32Array(5200 * 3),
    clock = { value: 0 }
  for (let i = 0; i < rain.length; i += 6) {
    const x = random() * 48 - 24,
      y = random() * 13,
      z = random() * 48 - 24
    rain.set([x, y, z, x - 0.035, y + 0.36, z], i)
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.BufferAttribute(rain, 3))
  const drops = new T.LineSegments(
    g,
    new T.LineBasicMaterial({ color: 0xc8eaff, transparent: true, opacity: 0.3 }),
  )
  drops.frustumCulled = false
  drops.layers.set(1)
  drops.material.onBeforeCompile = (s) => {
    s.uniforms.stormTime = clock
    // Both endpoints wrap together to avoid frame-long streaks at roof height.
    s.vertexShader =
      'uniform float stormTime;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        `float tip=mod(float(gl_VertexID),2.);
        float h=mod(position.y-tip*.36-stormTime,13.);
        vec3 transformed=vec3(position.x-.093*h,h+tip*.36,position.z);`,
      )
  }
  w.scene.add(drops)
  return { drops, clock }
}
function freight(w: World) {
  const g = w.group(w.scene),
    b = w.part.bind(w, g)
  for (let i = -1; i <= 1; i++) {
    const x = i * 10.7
    b(0xc4ced6, x, 1.75, 0, 10.2, 2.7, 2.3, 'box', { rough: 0.35, metal: 0.4 })
    b(0xe8743a, x, 1, 0, 10.24, 0.34, 2.34)
    b(0x15202e, x, 0.3, 0, 9.6, 0.5, 1.9)
    b(0xbfeaff, x, 2.15, 0, 8.6, 0.7, 2.36, 'box', { glow: 1.6 })
  }
  for (const d of [-1, 1]) b(0xfff3d0, d * 15.85, 1.3, 0, 0.1, 0.35, 1.6, 'box', { glow: 5 })
  return g
}
export function district(w: World, settings: () => Look) {
  const rail = w.opts.arena === 'rail',
    field = new Field(rail),
    atmosphere = storm(w, rail, layout(rail)),
    { drops, clock } = rainfall(w),
    works = rubble(w, field),
    train = rail ? freight(w) : null
  const raw = () => w.props.state,
    own = () => (raw().a as Unit[]).find((u) => u.id === w.id),
    root = w.canvas.parentElement!,
    signal = w.controller.signal
  const team = own()?.team ?? 0,
    hill = solo(raw().objective),
    volts = electric(w),
    seed: number = raw().seed ?? 0,
    guns = armory(w, colors[hill ? 0 : team]),
    crew = squad(w, field, colors)
  const nameOf = (id: string) =>
    id.length === 3 && id.startsWith('ai')
      ? callsign(id)
      : (w.props.players.find((p) => p.id === id)?.name ?? 'Rival')
  w.camera.layers.enable(1)
  w.pointer = true
  w.shadowRadius = 34
  w.look.aoRadius = 0.6
  const flare = new T.PointLight(0xffb060, 0, 16)
  w.scene.add(flare)
  const brass = new T.InstancedMesh(
    new T.CylinderGeometry(0.011, 0.011, 0.045, 7),
    w.mat(0xd9b25a, 'orb', { metal: 0.9, rough: 0.3 }),
    40,
  )
  brass.frustumCulled = false
  brass.count = 1
  brass.setMatrixAt(0, new T.Matrix4().makeScale(0, 0, 0))
  w.scene.add(brass)
  const casings: { p: T.Vector3; v: T.Vector3; t: number; floor: number }[] = [],
    dummy = new T.Object3D()
  const pin = document.createElement('div')
  pin.className = 'rd-pin'
  root.append(pin)
  signal.addEventListener('abort', () => pin.remove(), { once: true })
  const cross = () => root.querySelector<HTMLElement>('.port-aim')
  const recording = new Killcam()

  // The game sends its own sequenced moves instead of the shared keyboard packet.
  w.input = () => {}
  let pressed = 0
  const engage = (yes: boolean) => root.classList.toggle('rd-engaged', yes)
  w.canvas.addEventListener('pointerdown', () => engage(true), { signal })
  // The first click asks for the mouse. A second press can arrive before the browser grants it, so keep it.
  let asked = false
  const early = new Set<number>()
  const press = (button: number) => {
    w.keys.add('Mouse' + button)
    pressed |= button === 2 ? bit.ads : bit.fire
  }
  // A browser that refuses the lock still plays, without mouse capture.
  const settle = (e: Event) => {
    const ready = e.type === 'pointerlockerror' || document.pointerLockElement === w.canvas
    engage(ready)
    if (ready) early.forEach(press)
    early.clear()
    asked = false
  }
  document.addEventListener('pointerlockchange', settle, { signal })
  document.addEventListener('pointerlockerror', settle, { signal })
  // Pointer events only fire on the first button down and last button up.
  // Listen for each physical button as well so ADS and fire can overlap.
  w.canvas.addEventListener(
    'mousedown',
    (e) => {
      if (w.props.paused || (e.button !== 0 && e.button !== 2)) return
      if (w.pointer && document.pointerLockElement !== w.canvas) {
        if (asked) early.add(e.button)
        asked = true
        return
      }
      press(e.button)
    },
    { signal },
  )
  window.addEventListener(
    'mouseup',
    (e) => {
      early.delete(e.button)
      w.keys.delete('Mouse' + e.button)
    },
    { signal },
  )
  const scoreboard = (e: KeyboardEvent, on: boolean) => {
    if (e.code === 'KeyM') {
      if (on && !w.props.paused && document.pointerLockElement === w.canvas) root.classList.add('rd-full-map')
      else root.classList.remove('rd-full-map')
      return
    }
    if (
      e.code !== 'Tab' ||
      w.props.paused ||
      (e.target as Element)?.closest?.('input,textarea,select,[role=dialog]')
    )
      return
    if (!root.classList.contains('rd-engaged')) return
    e.preventDefault()
    root.classList.toggle('rd-tab', on)
  }
  window.addEventListener('keydown', (e) => scoreboard(e, true), { signal })
  window.addEventListener('keyup', (e) => scoreboard(e, false), { signal })
  window.addEventListener('blur', () => root.classList.remove('rd-full-map', 'rd-tab'), { signal })
  // Ctrl slides, so keep the game keys working while it is held.
  window.addEventListener(
    'keydown',
    (e) => {
      if (!e.ctrlKey || e.metaKey || e.altKey || w.props.paused || !w.key('ControlLeft', 'ControlRight'))
        return
      if (document.pointerLockElement === w.canvas || !/^(Key[WASDFGRECQX]|Space|Digit[1-4])$/.test(e.code))
        return
      if ((e.target as HTMLElement)?.closest?.('input,select,textarea,[contenteditable="true"]')) return
      e.preventDefault()
      if (e.repeat || w.keys.has(e.code)) return
      w.keys.add(e.code)
      w.onKey?.(e.code)
    },
    { signal, capture: true },
  )
  let kicked = 0,
    drift = 0,
    recovery = 0.13,
    turnX = 0,
    turnY = 0
  const look = (x: number, y: number) => {
    w.aim += x
    w.up = clamp(w.up - y, -1.4, 1.4)
    turnX += x
    turnY += y
    if (y > 0) kicked = Math.max(0, kicked - y)
    if (x * drift < 0) drift = Math.sign(drift) * Math.max(0, Math.abs(drift) - Math.abs(x))
  }
  w.onMove = (e) => {
    if (document.pointerLockElement !== w.canvas && w.pointer) return
    const pref = settings(),
      k = lookSpeed(pref, guns.aim, kits[own()?.kit ?? 0].zoom)
    look(e.movementX * k, e.movementY * k * (pref.invert ? -1 : 1))
  }
  w.onKey = (key) => {
    engage(true)
    if (key === 'Space' && own()?.respawn) {
      recording.skip()
      w.keys.delete(key)
      return
    }
    pressed |= taps[key] ?? 0
    if (/^Digit[1-4]$/.test(key)) w.send({ type: 'kit', n: +key[5] - 1 })
    if (key === 'KeyV') guns.inspect()
    if (key === 'KeyH') w.send({ type: 'skin', n: ((own()?.skin ?? 0) + 1) % armor.length })
    if (key === 'KeyB' && w.opts.mode === 'practice') w.send({ type: 'bots', n: (raw().skill + 1) % 3 })
  }
  w.aim = own()?.aim ?? 0

  let climate = stormAt(raw().t ?? 0, seed),
    strikeLight = 0,
    clockNow = 0
  const flat = (u: Unit) => Object.assign(new Unit(), u),
    shots: Shot[] = []
  let live = false
  const predictor = new Predictor<Unit, Input>(
    (u, i, dt) =>
      drive(
        u,
        field,
        i,
        dt,
        () => {},
        (s) => live && shots.push(s),
        climate,
      ),
    (u) => ({ ...u }) as Unit,
  )
  const tracks = new Map<string, { serial: number; travelled: number; grounded: boolean; vy: number }>()
  let state: unknown,
    first = true,
    left = 0,
    rendered = 0,
    lastBurst = -1,
    hurtSeen = 0,
    markSeen = 0,
    killSeen = 0,
    deaths = own()?.deathCount ?? 0,
    alive = true,
    eye = 1.65,
    footing = 0,
    roll = 0,
    fov = settings().fov,
    stepped = 0,
    grounded = true,
    fall = 0,
    dip = 0,
    dipSpeed = 0,
    sliding = false,
    lastFocus = '',
    replaySerial = 0,
    wasTool = 0,
    thunder = false,
    holding = 0
  const nameTeam = (id: string) => (raw().a as Unit[]).find((u) => u.id === id)?.team ?? -1
  function boom(e: Burst) {
    const { x, y, z } = e,
      quiet = w.props.reducedMotion,
      near = clamp(
        1 - Math.hypot(x - w.camera.position.x, y - w.camera.position.y, z - w.camera.position.z) / 34,
        0,
        1,
      )
    if (e.kind === 'capture') {
      w.fx.burst('shock', x, 0.3, z, { color: colors[+e.owner], size: 2, life: 0.8 })
      w.fx.burst('confetti', x, 2, z, { n: 40, color: [colors[+e.owner], 0xffffff] })
      return w.audio.play(+e.owner === team ? 'success' : 'fail')
    }
    if (e.kind === 'pulse') {
      w.fx.burst('shock', x, y, z, { color: 0x7dfcff, size: 3, grow: 12, life: 0.7 })
      return w.sfx('sonar', e, { range: 70 })
    }
    if (e.kind === 'bolt') {
      const mine = e.owner === w.id
      volts.bolt(
        e,
        e.links,
        !e.owner ? 0xc9b2ff : mine ? 0x8ff3ff : hill || nameTeam(e.owner) !== team ? 0xffa07a : 0x8ff3ff,
        clockNow,
      )
      strikeLight = Math.max(strikeLight, quiet ? 0.12 : 0.25 + near * 0.85)
      if (!quiet) {
        w.fx.burst('flash', x, y + 0.6, z, { size: 11, color: 0xd9f4ff })
        w.fx.burst('sparks', x, y + 0.2, z, { n: 46, speed: 17, spread: 1, color: [0xffffff, 0x7fe9ff] })
        w.fx.burst('smoke', x, y, z, { n: 8, size: 1.5, area: 1.6 })
      }
      w.fx.burst('shock', x, y + 0.15, z, { size: 1.2, grow: 8, color: 0x9ff0ff, life: 0.35, alpha: 0.4 })
      if (y < 1) w.fx.burst('splash', x, y + 0.1, z, { n: 30, speed: 9 })
      w.shake(0.12 + near * 0.8)
      w.sfx('blast', e, { range: 110, rate: 0.72 })
      return w.sfx('thunder', e, { range: 260, rate: 1.25, gain: 1 })
    }
    if (e.kind === 'zap') {
      w.fx.burst('shock', x, y, z, { size: 0.8, grow: 7, color: 0x7ff2ff, life: 0.45 })
      w.fx.burst('sparks', x, y, z, { n: 22, speed: 9, color: [0xffffff, 0x6fe8ff] })
      return w.sfx('laser', e, { rate: 0.6, range: 60 })
    }
    if (e.kind === 'core') {
      w.fx.burst('shock', x, y, z, { size: 1, grow: 9, color: 0x7ff2ff, life: 0.6 })
      if (e.owner === w.id) return w.audio.play('powerup')
      return w.sfx('portal', e, { range: 90 })
    }
    if (e.kind === 'glass') return w.sfx('glass', e, { gain: 0.8 })
    if (e.kind === 'rock') return w.sfx('thud', e, { gain: 0.7, range: 40 })
    if (e.kind === 'fall') {
      w.shake(near * 0.5)
      return w.sfx('crash', e, { rate: 0.6, range: 80 })
    }
    const launch = e.kind === 'launch'
    w.fx.burst('flash', x, y, z, { size: 7, color: launch ? 0x8df5ff : 0xffe0a0 })
    w.fx.burst('shock', x, y, z, { size: 1.4, color: launch ? 0x8df5ff : 0xffc890 })
    w.fx.burst('sparks', x, y, z, { n: 34, speed: 15, spread: 1 })
    if (!launch) {
      w.fx.burst('fire', x, y, z, { n: 16, size: 1.7, speed: 6, spread: 0.9 })
      w.fx.burst('smoke', x, y, z, { n: 10, size: 1.7, area: 1 })
    }
    flare.position.set(x, y + 0.5, z)
    flare.intensity = quiet ? 20 : 160
    w.shake(near * 0.75)
    w.sfx(launch ? 'blast' : 'explosion', e, { range: 95 })
  }
  function report(u: Unit, local: boolean) {
    const sound = u.kit === 1 || u.kit === 2 ? 'rifle' : 'shot',
      rate = [1, 0.7, 0.92, 1.25][u.kit]
    if (local) w.audio.play(sound, { rate, gain: [0.75, 1, 0.95, 0.6][u.kit], gap: 0 })
    else spatial(w, field, sound, eyes(u), u.kit === 2 ? 130 : 85, 0.95, rate)
  }
  function shoot(s: Shot) {
    const u = predictor.state!,
      kit = kits[u.kit],
      quiet = w.props.reducedMotion
    const kick = recoil(u.kit, s.serial, u.heat, guns.aim > 0.5)
    guns.fire(u.kit, quiet, kick.yaw)
    const climb = Math.min(kick.pitch, 1.4 - w.up)
    w.up += climb
    w.aim += kick.yaw
    kicked += climb
    drift += kick.yaw
    recovery = kick.recovery
    const muzzle = guns.at(u.kit).clone()
    s.rays.forEach((ray, i) => {
      const hit = traceRound(field, s.origin, ray, u.kit)
      if (s.rays.length === 1 || i % 2 === 0) works.tracer(muzzle, hit.end, 0xffd9a0)
      if (hit.through) works.impact(hit.through.end, new T.Vector3(ray.x, ray.y, ray.z), hit.through.b, i < 2)
      if (hit.b) works.impact(hit.end, new T.Vector3(ray.x, ray.y, ray.z), hit.b, i < 2)
    })
    flare.position.copy(w.camera.position).add(new T.Vector3(0.3, 0, -1).applyQuaternion(w.camera.quaternion))
    flare.intensity = quiet ? 0 : 26 * kit.kick
    w.shake(0.05 * kit.kick)
    report(u, true)
    if (u.kit === 1)
      window.setTimeout(() => !signal.aborted && w.audio.play('reload', { gain: 0.5, rate: 1.1 }), 170)
    const right = new T.Vector3(1, 0.7, 0.1).applyQuaternion(w.camera.quaternion)
    casings.push({
      p: guns.at(u.kit, true).clone(),
      t: 0,
      floor: field.probe(s.origin, vector(0, -1, 0), 40).end.y,
      v: right.multiplyScalar(1.6 + Math.random()).add(new T.Vector3(u.vx, u.vy * 0.5, u.vz)),
    })
    if (casings.length > 40) casings.shift()
  }
  function receive() {
    const s = raw(),
      me = own()
    state = s
    const gone = field.broken === s.broken ? [] : field.decode(s.ruin)
    if (gone.length) {
      const source = (s.bursts as Burst[]).findLast((e) =>
        ['blast', 'breach', 'barrel', 'rock'].includes(e.kind),
      )
      works.crumble(gone, source ? new T.Vector3(source.x, source.y, source.z) : null, first)
    }
    for (const e of s.bursts as Burst[]) {
      if (e.n > lastBurst && !first) boom(e)
      lastBurst = Math.max(lastBurst, e.n)
    }
    first = false
    if (me) predictor.confirm(flat(me), me.ack)
    recording.push(s.a, s.t, s.fatal, settings().killcam && !s.over)
    if (s.incoming && s.incoming.n > hurtSeen) {
      hurtSeen = s.incoming.n
      const { angle, power } = s.incoming
      w.look.hurt = w.props.reducedMotion ? 0.2 : power
      w.shake(0.29 * power)
      guns.land(1.8 * power)
      w.audio.play('bump', { gain: power, pan: Math.sin(angle - w.aim) * 0.8 })
    }
    const mark = s.confirmed as Mark | undefined
    if (mark && mark.n > markSeen) {
      markSeen = mark.n
      const kill = s.elimination?.n === mark.n && s.elimination.n > killSeen
      if (kill) killSeen = mark.n
      w.audio.play(kill ? 'kill' : 'hit', { rate: mark.head ? 1.35 : 1 })
      w.fx.burst('sparks', mark.x, mark.y - 0.5, mark.z, {
        n: kill ? 26 : 8,
        color: [colors[hill ? 1 : 1 - team], 0xffffff],
      })
      if (kill && !w.props.reducedMotion) {
        // Charge leaps from the target back to the shooter.
        const p = me ? eyes(me) : mark
        volts.spark(mark, { x: p.x, y: p.y - 0.5, z: p.z }, 0x7ff2ff, clockNow, 0.2, 0.014)
        w.fx.burst('shock', mark.x, mark.y - 0.6, mark.z, { size: 0.6, grow: 6, color: 0xbff8ff, life: 0.35 })
      }
    }
  }
  const charge = (i: number) =>
    w.item('charge' + i, (g) => {
      w.part(g, 0x222c38, 0, 0, 0, 0.24, 0.24, 0.24, 'orb', { metal: 0.6, rough: 0.35 })
      w.part(g, 0xff7a2a, 0, 0, 0, 0.27, 0.08, 0.27, 'tube', { glow: 4 })
    })
  let frames = 0,
    ready = false,
    hooked = false,
    casts = own()?.casts ?? 0,
    warned = '',
    wade = 0
  return (dt: number, t: number) => {
    clockNow = t
    if (w.props.state !== state) receive()
    const s = raw(),
      quiet = w.props.reducedMotion
    climate = stormAt(s.t, seed)
    let u = predictor.state
    if (!u || !own()) return
    if (deaths !== u.deathCount || (!alive && u.respawn <= 0)) {
      if (u.respawn <= 0) {
        w.aim = own()!.aim
        w.up = kicked = drift = 0
      } else w.audio.play('powerdown')
      deaths = u.deathCount
      alive = u.respawn <= 0
    }
    look(dt * (w.key('ArrowRight') - w.key('ArrowLeft')) * 2.8, 0)
    // Fixed steps for the local operator. Each one goes to the server with the time shown on screen.
    left = Math.min(left + dt, 0.12)
    live = true
    while (left >= 1 / 60) {
      left -= 1 / 60
      let bits = pressed
      pressed = 0
      const active = !w.props.paused && u.respawn <= 0
      for (const k of w.keys) bits |= taps[k] ?? 0
      if (w.key('ShiftLeft', 'ShiftRight')) bits |= bit.sprint
      if (w.key('Mouse2')) bits |= bit.ads
      if (bits & bit.tool && !wasTool && (u.charge <= 0 || u.core) && active) {
        guns.toss()
        w.audio.play('whoosh', { gain: 0.6 })
      }
      wasTool = bits & bit.tool
      if (bits & bit.fire && !u.ammo && u.cd <= 0) w.audio.play('empty', { gap: 0.2 })
      const input: Input = active
        ? {
            x: Math.round(w.steer * 100) / 100,
            y: Math.round(w.throttle * 100) / 100,
            aim: Math.round(Math.atan2(Math.sin(w.aim), Math.cos(w.aim)) * 1e4) / 1e4,
            up: Math.round(w.up * 1e4) / 1e4,
            bits,
            t: rendered,
          }
        : idle(u)
      const { seq } = predictor.push(input)
      w.send({ type: 'move', key: pack(seq, input) })
      u = predictor.state!
      if (!(bits & bit.fire) || ((u.kit === 1 || u.kit === 2) && u.cd < kits[u.kit].delay - 0.085)) {
        const back = Math.min(kicked, kicked * recovery + 0.0004)
        const offset = Math.sign(drift) * Math.min(Math.abs(drift), Math.abs(drift) * recovery + 0.00016)
        w.up = clamp(w.up - back * 0.82, -1.4, 1.4)
        w.aim -= offset * 0.78
        kicked -= back
        drift -= offset
      }
    }
    live = false
    predictor.settle(dt)
    const local = predictor.view()!
    local.x += local.vx * left
    local.z += local.vz * left
    if (!local.grounded) local.y += local.vy * left
    if (!settings().killcam || local.respawn <= 0) recording.skip()
    const frame = recording.view()
    const me = frame.focus ?? local,
      replay = !!frame.focus
    const shown = frame.time,
      others = frame.units.filter((q) => q.id !== me.id)
    root.classList.toggle('rd-replaying', replay)
    if (replay) root.style.setProperty('--rd-progress', String(frame.progress))
    if (s.bearings?.length) root.style.setProperty('--rd-facing', w.aim + 'rad')
    if (lastFocus !== me.id) {
      lastFocus = me.id
      tracks.clear()
      replaySerial = me.serial
      dip = dipSpeed = stepped = roll = 0
      footing = me.y
      grounded = me.grounded
      fall = me.vy
      sliding = me.slide > 0
    }
    for (const id of tracks.keys()) if (!others.some((q) => q.id === id)) tracks.delete(id)
    for (const q of others) {
      let o = tracks.get(q.id)
      if (!o) tracks.set(q.id, (o = { serial: q.serial, travelled: 0, grounded: q.grounded, vy: q.vy }))
      if (q.serial > o.serial && q.firePoint && q.respawn <= 0) {
        report(q, false)
        const tip = crew.muzzle(q.id)
        if (tip && tip.lengthSq()) {
          works.tracer(tip, q.firePoint, q.team === team ? 0x9fe8ff : 0xffa070, 1.4)
          if (!quiet) w.fx.burst('flash', tip.x, tip.y, tip.z, { size: 0.9 })
          const p = eyes(q),
            d = new T.Vector3(q.firePoint.x - p.x, q.firePoint.y - p.y, q.firePoint.z - p.z)
          const distance = d.length()
          if (distance > 0.1) {
            d.normalize()
            const hit = traceRound(field, p, d, q.kit, distance + 0.04)
            if (hit.through) works.impact(hit.through.end, d, hit.through.b, true)
            if (hit.b) works.impact(hit.end, d, hit.b, true)
            // A near miss cracks on the side where the projectile passed.
            const ear = w.camera.position
            const pass = new T.Vector3(ear.x - p.x, ear.y - p.y, ear.z - p.z).dot(d)
            if (pass > 2 && pass < distance) {
              const closest = new T.Vector3(p.x, p.y, p.z).addScaledVector(d, pass)
              if (closest.distanceTo(ear) < 2.2) spatial(w, field, 'swipe', closest, 2.3, 0.84, 1.35)
            }
          }
        }
      }
      o.serial = q.serial
      if (q.respawn <= 0 && q.grounded && q.slide <= 0 && Math.hypot(q.x - me.x, q.z - me.z) < 26) {
        o.travelled += q.move * dt
        if (!o.grounded && o.vy < -3) {
          spatial(w, field, 'land', q, 29, Math.min(1, -o.vy / 15))
          step(w, field, q, 0.8)
          o.travelled = 0
        } else if (o.travelled > 2.05) {
          step(w, field, q, q.ads ? 0.34 : 0.83)
          o.travelled %= 2.05
        }
      }
      o.grounded = q.grounded
      o.vy = q.vy
    }
    rendered = shown
    for (const shot of shots.splice(0)) shoot(shot)
    // Camera
    const down = me.respawn > 0,
      smooth = (rate: number) => 1 - Math.exp(-dt * rate),
      sprint = replay ? me.move > 6.5 : !!w.key('ShiftLeft', 'ShiftRight')
    if (!down && !grounded && me.grounded && fall < -2) {
      const force = Math.min(1, -fall / 18) * (me.slide > 0 ? 0.5 : 1)
      guns.land(3.5 * force)
      dipSpeed = 5.5 * force
      w.audio.play('land', { gain: force, rate: 1.14 - 0.45 * force })
      const wet = step(w, field, me, force, true) === 'wet'
      if (!quiet)
        w.fx.burst(wet ? 'splash' : 'dust', me.x, me.y + 0.05, me.z, { n: Math.ceil(force * 12), speed: 3 })
      stepped = 0
    }
    if (!down && grounded && !me.grounded && me.vy > 5) w.audio.play('jump', { gain: 0.6 })
    if (!down && !grounded && me.vy - fall > 5 && me.vy > 4) w.audio.play('dash', { gain: 0.58 })
    if (!sliding && me.slide > 0) w.audio.play('whoosh', { gain: 0.55 })
    sliding = me.slide > 0
    w.audio.loop('slide', 'roll', { gain: sliding ? Math.min(0.48, me.move / 20) : 0, tone: 670, freq: 100 })
    // Critically damped head dip. This offsets the view only, never aim input.
    const falloff = Math.exp(-17 * dt),
      v = dipSpeed + 17 * dip
    dip = (dip + v * dt) * falloff
    dipSpeed = (dipSpeed - 17 * v * dt) * falloff
    footing =
      grounded && me.grounded && Math.abs(me.y - footing) < 0.65
        ? footing + (me.y - footing) * smooth(21)
        : me.y
    grounded = me.grounded
    fall = me.vy
    stepped += !down && me.grounded && !sliding ? me.move * dt : 0
    if (stepped > 2.05) {
      stepped %= 2.05
      step(w, field, me, me.ads ? 0.39 : sprint ? 0.82 : 0.63, true)
    }
    eye += ((me.slide > 0 ? 0.88 : 1.65) - eye) * smooth(20)
    const lean = quiet
      ? 0
      : (replay ? 0 : clamp(-turnX * 0.5, -0.04, 0.04) - w.steer * 0.012) - (sliding ? 0.07 : 0)
    roll += (lean - roll) * smooth(10)
    if (down) {
      const back = new T.Vector3(me.x - Math.sin(w.aim) * 3.4, me.y + 2.5, me.z + Math.cos(w.aim) * 3.4)
      w.camera.position.lerp(back, smooth(5))
      w.camera.lookAt(me.x, me.y + 0.5, me.z)
    } else {
      const bob =
        me.grounded && sprint && !me.ads && !sliding
          ? 0.018 * Math.min(1, me.move / 7) * Math.sin((stepped * Math.PI) / 2.05)
          : 0
      w.camera.position.set(me.x, footing + eye + (quiet ? 0 : bob - dip * (me.ads ? 0.28 : 1)), me.z)
      w.camera.rotation.set(replay ? me.up : w.up, replay ? -me.aim : -w.aim, roll, 'YXZ')
    }
    const want =
      settings().fov * (1 - (guns.aim * kits[me.kit].zoom) / 76) +
      (quiet ? 0 : (sprint && !me.ads && me.move > 6.5 ? 5 : 0) + (me.slide > 0 ? 4 : 0))
    fov += (want - fov) * smooth(16)
    if (Math.abs(w.camera.fov - fov) > 0.01) {
      w.camera.fov = fov
      w.camera.updateProjectionMatrix()
    }
    w.camera.updateMatrixWorld()
    if (replay && me.serial > replaySerial && me.firePoint) {
      replaySerial = me.serial
      guns.fire(me.kit, quiet, recoil(me.kit, me.serial, me.heat, me.ads).yaw)
      works.tracer(guns.at(me.kit).clone(), me.firePoint, 0xffcd87)
      report(me, true)
    }
    for (const sound of guns.update(dt, t, me, replay ? 0 : turnX, replay ? 0 : turnY, sprint, quiet))
      w.audio.play(sound, { gain: 0.7 })
    turnX = turnY = 0
    crew.update(dt, t, [...others, me], me, nameOf, climate.dark)
    // Cables, circles and the core
    const hand = new T.Vector3(-0.3, -0.24, -0.62).applyQuaternion(w.camera.quaternion).add(w.camera.position)
    for (const q of [...others, me]) {
      if (q.hook <= 0 || q.respawn > 0) continue
      const from = q.id === me.id && !down ? hand : (crew.hand(q.id) ?? eyes(q))
      volts.cable(from, q, q.team === team ? 0x6ff0ff : 0xff9a5c)
    }
    if (!replay) {
      if (me.hook > 0 && !hooked) {
        guns.toss()
        w.audio.play('laser', { rate: 1.5, gain: 0.7 })
        w.audio.play('dash', { gain: 0.5 })
      }
      if (me.hook <= 0 && hooked) w.audio.play('whoosh', { gain: 0.6, rate: 1.2 })
      hooked = me.hook > 0
      if (me.casts > casts) {
        w.audio.play('portal', { rate: 0.7 })
        w.audio.play('laser', { rate: 0.4, gain: 0.8 })
      }
      casts = me.casts
      const full = me.volt >= 99.5
      if (full && !ready) w.audio.play('powerup', { rate: 1.2 })
      ready = full
    }
    w.audio.loop('cable', 'beam', { gain: me.hook > 0 ? 0.2 : 0, freq: 130 + me.move * 7 })
    const core = s.core as Core | null
    if (core) {
      const mine = core.carrier === me.id && !down,
        holder = others.find((q) => q.id === core.carrier)
      const orbit = quiet ? 0.8 : t * 2.1
      volts.core(
        mine
          ? new T.Vector3(-0.44, -0.27, -0.8).applyQuaternion(w.camera.quaternion).add(w.camera.position)
          : holder
            ? {
                x: holder.x + Math.sin(orbit) * 0.62,
                y: holder.y + 1.55 + 0.12 * Math.sin(orbit * 1.7),
                z: holder.z + Math.cos(orbit) * 0.62,
              }
            : core,
        !!core.carrier,
        mine,
        mine || holder?.team === team,
        t,
        quiet,
      )
      const d = Math.hypot(core.x - me.x, core.y - me.y, core.z - me.z)
      w.audio.loop('core', 'electric', {
        gain: s.over ? 0 : mine ? 0.09 : clamp(1 - d / 26, 0, 1) * 0.2,
        freq: 92,
      })
    } else if (s.objective === 'core') volts.core(null, false, false, false, t, quiet)
    volts.marks(s.strikes as Strike[], s.t, t, team, w.id, climate.water)
    volts.update(dt, t)
    // Announce events with their own sound.
    const soon = climate.wait <= 5 ? 'soon' + climate.next : climate.kind ? 'on' + climate.kind : ''
    if (soon && soon !== warned && !s.over) {
      if (soon.startsWith('soon')) w.audio.play('alarm', { gain: 0.5 })
      else
        w.audio.play(
          climate.kind === 'blackout' ? 'powerdown' : climate.kind === 'flood' ? 'splash' : 'thunder',
          {
            gain: 0.9,
            rate: climate.kind === 'flood' ? 0.5 : 1,
          },
        )
    }
    warned = soon
    // Boots and flood water
    wade += dt * me.move
    if (climate.water > 0.12 && me.grounded && me.y < climate.water && wade > 1.5 && !down) {
      wade = 0
      w.audio.play('splash', { gain: 0.24, rate: 1.3 })
      if (!quiet)
        w.fx.burst('splash', me.x + me.vx * 0.12, climate.water, me.z + me.vz * 0.12, { n: 7, speed: 2.5 })
    }
    if (!quiet)
      for (const q of others)
        if (
          q.respawn <= 0 &&
          q.grounded &&
          q.move > 4 &&
          q.y < 0.2 &&
          !q.dry &&
          Math.random() < dt * (climate.water > 0.1 ? 9 : 4)
        )
          w.fx.burst('splash', q.x, climate.water + 0.04, q.z, { n: climate.water > 0.1 ? 6 : 3, speed: 2 })
    works.update(dt)
    flare.intensity *= Math.exp(-dt * 16)
    w.look.hurt *= Math.exp(-dt * 4)
    w.look.rush =
      quiet || me.ads
        ? 0
        : clamp(
            (me.hook > 0 ? 0.12 : 0) + (Math.hypot(me.vx, me.vy, me.vz) - 7) / 32 + (sliding ? 0.08 : 0),
            0,
            0.32,
          )
    w.look.vignette = 0.24 + (guns.aim > 0.8 && me.kit === 2 ? 0.5 : 0) + (me.hp < 35 && !down ? 0.25 : 0)
    casings.forEach((c, i) => {
      c.t += dt
      c.v.y -= 14 * dt
      c.p.addScaledVector(c.v, dt)
      if (c.p.y < c.floor + 0.012) {
        c.p.y = c.floor + 0.012
        if (c.v.y < -2) w.audio.play('tick', { gain: 0.12, rate: 2.2 })
        c.v.set(c.v.x * 0.4, -c.v.y * 0.35, c.v.z * 0.4)
      }
      dummy.position.copy(c.p)
      dummy.rotation.set(Math.min(c.t, 0.8) * 25, c.p.x, Math.PI / 2)
      dummy.scale.setScalar(Math.min(1, 0.22 + c.t * 1.6))
      dummy.updateMatrix()
      brass.setMatrixAt(i, dummy.matrix)
    })
    brass.count = Math.max(casings.length, frames < 4 ? 1 : 0)
    brass.instanceMatrix.needsUpdate = true
    // Draw a charge once while loading so the first throw never stalls.
    if (++frames < 4) {
      for (const g of [charge(0), w.item('warm', (g) => void w.part(g, 0x222c38, 0, 0, 0, 1, 1, 1))]) {
        g.scale.setScalar(0.001)
        g.position.set(0, 0, -3).applyQuaternion(w.camera.quaternion).add(w.camera.position)
      }
    }
    for (const [i, b] of (s.bombs as Bomb[]).entries()) {
      const g = charge(i)
      g.position.lerp(new T.Vector3(b.x, b.y, b.z), g.userData.id === b.id ? smooth(30) : 1)
      g.userData.id = b.id
      g.scale.setScalar(b.fuse < 0.45 && Math.sin(t * 40) > 0 ? 1.35 : 1)
      if (!b.stuck) g.rotation.x += dt * 9
    }
    const marker = waypoint(s, me)
    const zx = marker.x,
      zz = marker.z,
      owner = s.owner as number
    if (s.objective === 'ctf') {
      for (const flag of s.flags as Flag[]) {
        const c = colors[flag.team]
        const base = w.item('pad' + flag.team, (g) => {
          w.part(g, c, 0, 0.06, 0, 5.3, 5.3, 1, 'ring', { glow: 1.3 }).rotation.x = Math.PI / 2
          w.part(g, 0x172432, 0, 0.12, 0, 1.45, 0.24, 1.45, 'tube', { metal: 0.4 })
          w.part(g, c, 0, 0.25, 0, 0.98, 0.05, 0.98, 'tube', { glow: 1 })
        })
        const [bx, bz] = bases[flag.team]
        base.position.set(bx, 0, bz)
        if (flag.carrier === me.id) continue
        const mast = w.item('flag' + flag.team, (g) => {
          w.part(g, 0x47586b, 0, 1.4, 0, 0.07, 2.8, 0.07, 'tube', { metal: 0.7 })
          w.part(g, c, 0, 2.85, 0, 0.22, 0.22, 0.22, 'gem', { glow: 2 })
          for (let j = 0; j < 9; j++) {
            const cloth = w.part(
              g,
              c,
              0.09 + j * 0.17,
              2.18 - j * 0.019,
              0.09 * Math.sin(j * 0.62),
              0.19,
              0.92,
              0.045,
              'box',
              { glow: 0.65 },
            )
            cloth.rotation.y = -0.34 * Math.cos(j * 0.62)
          }
          w.part(g, 0xf0faff, 0.64, 2.12, 0.15, 0.33, 0.33, 0.09, 'box', { glow: 1.5 }).rotation.z = 0.78
        })
        const carrier = others.find((u) => u.id === flag.carrier)
        mast.position.set(
          carrier?.x ?? flag.x,
          (carrier?.y ?? flag.y) + (carrier?.slide && carrier.slide > 0 ? 0.25 : carrier ? 1 : 0),
          carrier?.z ?? flag.z,
        )
        mast.scale.setScalar(carrier ? 0.64 : 1)
        mast.rotation.y = -w.aim + (quiet ? 0 : 0.16 * Math.sin(t * 2.8))
      }
    } else if (marker.pin && s.objective !== 'core') {
      const relay = w.item('relay' + owner, (g) => {
        const c =
          owner >= 0 ? colors[hill ? (owner === team ? 0 : 1) : owner] : owner === -2 ? 0xff4a5e : 0xf4c750
        w.part(g, c, 0, 0.06, 0, 9.4, 9.4, 2, 'ring', { glow: 2 }).rotation.x = Math.PI / 2
        w.part(g, 0x1b2736, 0, 0.2, 0, 1.2, 0.4, 1.2, 'tube', { metal: 0.5 })
        const top = w.group(g, 0, 2.5, 0)
        top.name = 'top'
        w.part(g, 0x2c3b4e, 0, 1.1, 0, 0.16, 1.9, 0.16, 'tube', { metal: 0.6 })
        w.part(top, c, 0, 0, 0, 0.44, 0.44, 0.44, 'gem', { glow: 1.7 })
        for (const k of [1, 1.6]) w.part(top, c, 0, 0, 0, k, k, 1.6, 'ring', { glow: 1.6 }).rotation.x = k
        const beam = w.mesh(
          g,
          new T.CylinderGeometry(0.5, 0.5, 40, 16, 1, true),
          new T.MeshBasicMaterial({
            color: c,
            transparent: true,
            opacity: 0.13,
            depthWrite: false,
            side: T.DoubleSide,
            blending: T.AdditiveBlending,
          }),
        )
        beam.castShadow = false
        beam.position.y = 20
      })
      relay.position.set(zx, 0, zz)
      relay.getObjectByName('top')!.rotation.set(quiet ? 0 : t * 0.7, quiet ? 0 : t * 1.3, 0)
    }
    const at = new T.Vector3(zx, s.core ? s.core.y + 1.7 : 3.4, zz).project(w.camera),
      far = Math.hypot(zx - me.x, zz - me.z),
      behind = at.z > 1
    // Read layout before updating the HUD. Replacing text every frame otherwise
    // forces layout even if the rounded distance hasn't changed.
    const width = w.canvas.clientWidth,
      height = w.canvas.clientHeight
    pin.style.display =
      replay ||
      !marker.pin ||
      far < 7 ||
      s.over ||
      (guns.aim > 0.6 && !behind && Math.abs(at.x) < 0.17 && Math.abs(at.y) < 0.16)
        ? 'none'
        : ''
    const label = marker.pin + ' · ' + Math.round(far) + ' m'
    if (pin.textContent !== label) pin.textContent = label
    const px = clamp(behind ? -Math.sign(at.x || 1) : at.x, -0.9, 0.9),
      py = clamp(behind ? -0.3 : at.y, -0.3, 0.55)
    pin.style.transform = `translate(${((px + 1) / 2) * width}px, ${((1 - py) / 2) * height}px) translate(-50%, -50%)`
    // Crosshair follows the real cone of fire.
    const aimer = cross()
    if (aimer) {
      const cone = (spread(me) / Math.tan(((w.camera.fov / 2) * Math.PI) / 180)) * height * 0.5
      aimer.style.setProperty('--cone', clamp(cone, 3, 90).toFixed(1) + 'px')
      aimer.style.opacity = down ? '0' : guns.aim > 0.6 && me.kit !== 2 ? '0.45' : '1'
    }
    // Weather, train and sound bed
    const covered = !!field.probe(eyes(me), vector(0, 1, 0), 25).b
    const weather = atmosphere(t, s.t, dt, covered, climate, strikeLight)
    strikeLight = 0
    if (!quiet) clock.value += dt * (9 + weather.rain * 5)
    works.dim(climate.dark)
    drops.position.set(me.x, me.y, me.z)
    drops.scale.set(1, 1 + (climate.kind === 'downpour' ? climate.power * 0.7 : 0), 1)
    drops.visible = !covered && !quiet
    drops.material.opacity =
      0.11 +
      (climate.kind === 'downpour' ? climate.power * 0.24 : 0) +
      Math.min(1.3, weather.rain) * 0.22 +
      weather.flash * 0.11
    drops.geometry.setDrawRange(0, 2 * Math.round(1500 * weather.rain))
    if (weather.thunder && !thunder) w.audio.play('thunder', { gain: covered ? 0.45 : 0.8 })
    thunder = weather.thunder
    if (train) {
      const m = trainAt(shown + 0.09)
      train.visible = m.near
      train.position.set(m.x, 8.15, m.z)
      const d = Math.hypot(m.x - me.x, m.z - me.z)
      w.audio.loop('train', 'roll', { gain: m.near ? clamp(1 - d / 70, 0, 1) : 0, freq: 90 })
      if (m.near && !m.on) w.audio.play('alarm', { gain: 0.35, gap: 1 })
      if (m.on && d < 26) w.shake(dt * 1.2)
    }
    w.audio.loop('rain', 'rain', { gain: (covered ? 0.052 : 0.155) * weather.rain })
    w.audio.loop('flood', 'sea', { gain: climate.water * 0.5, freq: 80 })
    w.audio.loop('wind', 'wind', {
      gain: clamp((Math.hypot(me.vx, me.vy, me.vz) - 9) / 60, 0, 0.35),
      freq: 60,
    })
    w.audio.music('battle', 0.55)
    const heat = Math.abs(s.signal) / 7
    holding += ((far < 14 || heat > 0.5 || s.extra ? 0.55 + heat * 0.45 : 0.3) - holding) * smooth(1)
    w.audio.intensity = holding
  }
}
