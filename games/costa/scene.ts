// Shared race scene: prediction, cars, camera, effects and sound for both worlds.
import * as T from 'three'
import type { Root, World } from '../common/stage'
import { clamp, gap } from '../common/net'
import { Ribbon, label } from '../common/fx'
import { Predictor } from '../common/predict'
import { car, type Rig } from './body'
import { line, find } from './bots'
import { tuneOf } from './cars'
import { coastCans, coastStep, track, place, target, type Driver } from './course'
import { cityCans, cityGrip, cityStep, gates, type Input } from './metro'
import { Kit, cycle, glowMaterial, neon, night, pool, Quads } from './kit'
import { crowd, traffic, trams } from './life'
import { shore } from './shore'
import { circuit } from './circuit'
import { arc } from './pickups'
import { town } from './town'
import type { RaceView } from './server'
type Spot = { x: number; y: number; z: number; yaw: number; pitch: number; bank: number }
// Values the interface reads between server packets.
export type Live = {
  speed: number
  rpm: number
  gear: number
  boost: number
  view: number
  line: boolean
  world?: World
  turn?: (n: number) => void
}
export const live: Live = { speed: 0, rpm: 900, gear: 1, boost: 0, view: 0, line: true }
const views = [
  { back: 6.9, up: 2.85, aim: 1.0 },
  { back: 8.8, up: 3.3, aim: 1.1 },
  { back: -0.35, up: 1.12, aim: 0.95 },
]
type Actor = {
  root: Root
  shield: T.Mesh
  shade: T.Mesh
  rig: Rig
  model: number
  err: { x: number; z: number; yaw: number }
  shown: { x: number; z: number; yaw: number }
  spin: number
  roll: number
  pitch: number
  dive: number
  speed: number
  damage: number
  height: number
  marks: Ribbon[]
  tag?: T.Sprite
}
export function scene(w: World) {
  const city = w.opts.arena === 'city',
    course = city ? undefined : track(w.opts.arena)
  const names = () => new Map(w.props.players.map((p) => [p.id, p.name]))
  live.world = w
  w.camera.near = 0.12
  w.camera.far = 2600
  w.shadowRadius = 62
  Object.assign(w.look, {
    bloom: 0.62,
    threshold: 1.05,
    contrast: 1.09,
    saturation: 1.14,
    vignette: 0.28,
    ao: 0.8,
    aoRadius: 1.3,
    aoFar: 90,
    shafts: 0.5,
  })
  const place3 = city ? town(w) : undefined,
    coast = course ? shore(w, course, w.opts.arena === 'cliff') : undefined
  const day = cycle(
    w,
    city ? 620 : 1500,
    city ? 60 : 150,
    city ? [0.8, -1] : w.opts.arena === 'cliff' ? [-0.8, 0.5] : [0.75, 0.6],
  )
  const moving = city ? traffic(w, place3!.parked, w.opts.traffic === 'live') : undefined,
    rails = city ? trams(w) : undefined,
    people = city ? crowd(w, place3!.walkers) : undefined
  const spot = (x: number, z: number, yaw: number): Spot => {
    if (!course) return { x, y: place3!.height(x, z) + 0.015, z, yaw, pitch: 0, bank: 0 }
    const p = place(course, -z, x),
      c = Math.cos(yaw),
      s = Math.sin(yaw)
    return {
      x: p.x,
      y: p.y + 0.045,
      z: p.z,
      yaw: p.yaw + yaw,
      pitch: p.grade * c + p.bank * s,
      bank: p.bank * c - p.grade * s,
    }
  }
  let racing = false
  const step = (j: Driver, input: Input, dt: number) => {
    if (!racing) return
    if (course) coastStep(j, input, tuneOf(j), dt, course)
    else cityStep(j, input, tuneOf(j), dt)
  }
  const mine = new Predictor<Driver, Input>(step, (s) => ({ ...s }), 1 / 60, ['x', 'z', 'yaw'])
  let packet: RaceView | undefined,
    frames = 0,
    age = 0,
    spare = 0,
    camYaw = 0,
    camAt = new T.Vector3(),
    ready = false,
    lean = 0,
    fov = 62,
    orbit = 0.6,
    finishAt = 0,
    wasTurbo = 0,
    lastGear = 1,
    skidLevel = 0,
    boostPunch = 0,
    lastPhase = ''
  const aim = new T.Vector3(),
    want = new T.Vector3()
  const actors = new Map<string, Actor>(),
    unseen: T.Object3D[] = []
  const flat = new T.Vector3(0, 1, 0)
  // Pieces shared by every car
  const poolMap = pool(),
    beamMaterial = glowMaterial(poolMap, 0.75),
    under = new T.MeshBasicMaterial({
      map: poolMap,
      color: 0x000000,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    })
  const beamShape = (() => {
    const q = new Quads(),
      g = w.group(w.scene)
    q.ground(-0.9, 0.03, -10.5, 5, 16, 0xfff0d4)
    q.ground(0.9, 0.03, -10.5, 5, 16, 0xfff0d4)
    q.ground(0, 0.03, 3.6, 4, 3.4, 0x4a0a06)
    const m = q.build(g, beamMaterial)
    g.removeFromParent()
    return m.geometry
  })()
  const bubble = new T.SphereGeometry(1, 20, 14)
  const aqua = new T.MeshBasicMaterial({
    color: 0x52eaff,
    transparent: true,
    opacity: 0.28,
    blending: T.AdditiveBlending,
    depthWrite: false,
  })
  const actor = (j: Driver): Actor => {
    const old = actors.get(j.id)
    if (old?.model === j.car) return old
    old?.root.removeFromParent()
    old?.marks.forEach((m) => m.dispose())
    const root = w.group(w.scene),
      paints = [0xf08a2c, 0x2fa89a, 0xd94f7a, 0xe8e4da, 0x5b6cf0, 0x9ac23c]
    // A second friend in the same model gets another paint.
    const { a } = w.props.state as RaceView,
      twin = j.bot
        ? 0
        : a
            .slice(
              0,
              a.findIndex((v) => v.id === j.id),
            )
            .filter((v) => !v.bot && v.car === j.car).length
    const rig = car(
      w,
      root,
      j.car,
      twin || j.bot ? paints[twin ? 5 - (twin % 6) : Number(j.id.slice(4)) % paints.length] : undefined,
    )
    root.rotation.order = 'YXZ'
    const glow = new T.Mesh(beamShape, beamMaterial)
    glow.renderOrder = 3
    root.add(glow)
    const shade = new T.Mesh(new T.PlaneGeometry(2.9, rig.shape.length + 1).rotateX(-Math.PI / 2), under)
    shade.position.y = 0.025
    shade.renderOrder = 1
    root.add(shade)
    const at = { x: j.x, z: j.z, yaw: j.yaw }
    const shield = new T.Mesh(bubble, aqua)
    shield.scale.set(1.8, 1.4, 2.91)
    shield.position.y = 0.78
    shield.layers.enable(1)
    root.add(shield)
    const o: Actor = {
      shield,
      shade,
      root,
      rig,
      model: j.car,
      err: { x: 0, z: 0, yaw: 0 },
      shown: old?.shown ?? at,
      spin: 0,
      roll: 0,
      pitch: 0,
      dive: 0,
      speed: j.speed,
      damage: j.damage,
      height: 0,
      marks: [-1, 1].map(
        () =>
          new Ribbon(w.scene, { color: 0x07080b, width: 0.27, life: 7, max: 90, normal: flat, alpha: 0.62 }),
      ),
    }
    if (j.id !== w.id) {
      o.tag = label(j.bot || names().get(j.id) || 'Driver', {
        size: 0.62,
        color: j.bot ? '#cfd8e6' : '#ffe08a',
      })
      w.scene.add(o.tag)
    }
    actors.set(j.id, o)
    return o
  }
  const lamp = new T.SpotLight(0xfff0d6, 0, 70, 0.52, 0.7, 1.4)
  w.scene.add(lamp, lamp.target)
  lamp.layers.enable(1)
  // Guide arrows on the road, next gate and nitro canisters
  const arrowShape = new T.BufferGeometry()
  arrowShape.setAttribute(
    'position',
    new T.Float32BufferAttribute(
      [
        0, 0, -0.9, -0.95, 0, 0.35, -0.95, 0, 0.95, 0, 0, -0.9, -0.95, 0, 0.95, 0, 0, -0.3, 0, 0, -0.9, 0, 0,
        -0.3, 0.95, 0, 0.95, 0, 0, -0.9, 0.95, 0, 0.95, 0.95, 0, 0.35,
      ],
      3,
    ),
  )
  const arrows = new T.InstancedMesh(
    arrowShape,
    new T.MeshBasicMaterial({
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      side: T.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -4,
    }),
    16,
  )
  arrows.frustumCulled = false
  arrows.renderOrder = 4
  w.scene.add(arrows)
  const cans = course ? coastCans(course) : cityCans
  const circuitFrame = course ? circuit(w, course, cans.length) : undefined
  const canister = new Kit(),
    core = new Kit()
  canister
    .tube(0x2b333f, 0, 0.52, 0, 0.24, 0.12, { sides: 14 })
    .tube(0x2b333f, 0, -0.52, 0, 0.24, 0.12, { sides: 14 })
    .tube(0xc8d0da, 0, 0.66, 0, 0.09, 0.2)
  core.tube(0x3fe0ff, 0, 0, 0, 0.23, 0.94, { sides: 16 })
  const shell = canister.geometry(),
    lit = core.geometry(),
    canPaint = new T.MeshStandardMaterial({ vertexColors: true, metalness: 0.6, roughness: 0.35 }),
    canGlow = neon(1.6, 3)
  const pick = cans.map(([x, z]) => {
    const g = w.group(w.scene),
      p = spot(x, z, 0)
    g.position.set(p.x, p.y + 1, p.z)
    for (const [s, m] of [
      [shell, canPaint],
      [lit, canGlow],
    ] as const) {
      const o = new T.Mesh(s, m)
      o.layers.enable(1)
      g.add(o)
    }
    return g
  })
  const gate = city
    ? (() => {
        const g = w.group(w.scene),
          m = new T.MeshBasicMaterial({
            color: 0x35e6ff,
            transparent: true,
            opacity: 0.13,
            depthWrite: false,
            side: T.DoubleSide,
            blending: T.AdditiveBlending,
          })
        m.onBeforeCompile = (s) => {
          s.vertexShader = s.vertexShader
            .replace('#include <common>', '#include <common>\nvarying float vUp;')
            .replace('#include <begin_vertex>', '#include <begin_vertex>\nvUp = position.y / 6.5;')
          s.fragmentShader = s.fragmentShader
            .replace('#include <common>', '#include <common>\nvarying float vUp;')
            .replace(
              '#include <opaque_fragment>',
              '#include <opaque_fragment>\ngl_FragColor.rgb *= 3.; gl_FragColor.a *= (1. - vUp) * (1. - vUp);',
            )
        }
        const o = new T.Mesh(new T.CylinderGeometry(11, 11, 6.5, 48, 1, true).translate(0, 3.25, 0), m)
        o.layers.enable(1)
        g.add(o)
        return g
      })()
    : undefined
  const ghost = { root: undefined as Root | undefined, x: 0, z: 0, yaw: 0 }
  w.padMap[0] = 'Space'
  w.padMap[1] = 'ShiftLeft'
  w.padMap[2] = 'KeyC'
  w.padMap[3] = 'KeyV'
  w.padMap[4] = 'KeyQ'
  w.padMap[5] = 'KeyE'
  w.padMap[6] = 'KeyS'
  w.padMap[7] = 'KeyW'
  w.padMap[8] = 'KeyR'
  w.padMap[11] = 'KeyF'
  w.onKey = (k) => {
    if (k === 'KeyR') {
      w.send({ type: 'reset' })
      w.audio.play('rewind', { gain: 0.4 })
      ready = false
    }
    if (k === 'KeyF') w.send({ type: 'item' })
    if (k === 'KeyV') live.view = (live.view + 1) % views.length
    if (k === 'KeyG') live.line = !live.line
    if (k === 'Enter') w.send({ type: 'ready' })
    if (['KeyQ', 'KeyE', 'KeyM'].includes(k))
      w.send({ type: 'shift', n: k === 'KeyQ' ? -1 : k === 'KeyE' ? 1 : 0 })
  }
  let hold = 0
  w.onPointer = (x, _y, phase) => {
    if (phase === 'down') hold = x
    if (phase === 'move' && w.key('Mouse0')) {
      orbit += (hold - x) * 2.2
      hold = x
    }
  }
  w.audio.music('race', 0.5)
  const stop = w.props.subscribe((e) => {
    if (e?.type !== 'race') return
    const self = e.id === w.id,
      a = actors.get(e.id),
      at = a?.root.position ?? w.camera.position
    const shake = (v: number) => self && w.shake(v)
    if (e.kind === 'go') w.audio.play('go')
    if (['shield', 'pulse', 'rocket', 'launch', 'slowed'].includes(e.kind)) {
      w.fx.burst('shock', at.x, at.y + 0.7, at.z, { size: e.kind === 'pulse' ? 2 : 0.55 })
      w.sfx(
        e.kind === 'shield' ? 'bubble' : e.kind === 'pulse' ? 'blast' : e.kind === 'slowed' ? 'thud' : 'dash',
        at,
        { range: 50 },
      )
      if (e.kind === 'slowed') shake(0.32)
    }
    if (e.kind === 'can' || e.kind === 'crate') {
      w.fx.burst('magic', at.x, at.y + 1, at.z, { n: 22, color: [0x55e8ff, 0xffffff] })
      if (self) w.audio.play('powerup', { gain: 0.6 })
    }
    if (e.kind === 'wall' || e.kind === 'crash') {
      const power = clamp(e.n / 30, 0.2, 1)
      w.fx.burst('sparks', at.x, at.y + 0.6, at.z, { n: 14 + power * 30, speed: 12 })
      w.fx.burst('smoke', at.x, at.y + 0.5, at.z, { n: 5 })
      w.sfx(power > 0.45 ? 'crash' : 'clank', at, { gain: 0.5 + power * 0.6 })
      shake(0.25 + power * 0.5)
      if (self) w.look.aberration = power
    }
    if (e.kind === 'shove') {
      w.fx.burst('sparks', at.x, at.y + 0.6, at.z, { n: 12 })
      w.sfx('clank', at, { gain: 0.8 })
      if (self || e.by === w.id) w.shake(0.22)
    }
    if (e.kind === 'takedown' || e.kind === 'wreck') {
      w.fx.burst('fire', at.x, at.y + 0.6, at.z, { n: 18, size: 1.2 })
      w.fx.burst('smoke', at.x, at.y + 1, at.z, { n: 14, size: 1.5 })
      w.fx.burst('shock', at.x, at.y + 0.5, at.z)
      w.sfx('blast', at, { range: 110 })
      if (e.by === w.id) w.audio.play('kill')
      shake(0.8)
    }
    if (!self) return
    if (e.kind === 'pass') {
      w.audio.play('whoosh', { rate: 1.3 })
      w.audio.play('alarm', { gain: 0.35, rate: 0.55 })
    }
    if (e.kind === 'gate') w.audio.play('beep', { gain: 0.5 })
    if (e.kind === 'lap' || e.kind === 'best') w.audio.play('success', { gain: 0.8 })
    if (e.kind === 'bank') w.audio.play('coin')
    if (e.kind === 'perfect') w.audio.play('dash')
    if (e.kind === 'finish') {
      w.audio.play('cheer')
      for (const k of [-1, 1]) w.fx.burst('confetti', at.x + k * 4, at.y + 4, at.z, { n: 70 })
    }
  })
  w.controller.signal.addEventListener('abort', () => {
    stop()
    place3?.close()
    day.close()
    if (live.world === w) live.world = undefined
  })
  const read = (): Input => ({
    steer: w.steer,
    gas: clamp(w.throttle, -1, 1),
    hand: !!w.key('Space'),
    nitro: !!w.key('ShiftLeft', 'ShiftRight'),
  })
  return (dt: number, t: number) => {
    const s = w.props.state as RaceView,
      server = s.a.find((j) => j.id === w.id)
    if (!server) return
    age += dt
    frames++
    // Draw everything once behind the showroom, so nothing is uploaded or compiled mid race.
    if (frames === 2)
      w.scene.traverse((o) => {
        if (o.frustumCulled) unseen.push(o)
        o.frustumCulled = false
      })
    if (frames === 4) unseen.splice(0).forEach((o) => (o.frustumCulled = true))
    racing = s.phase === 'race' || s.phase === 'podium'
    const auto = server.away
    if (s !== packet) {
      if (packet && packet.phase !== s.phase) ready = false
      packet = s
      age = 0
      if (server.car !== actors.get(w.id)?.model) ready = false
      mine.confirm(server, auto ? mine.seq : s.ack)
    }
    if (!w.props.paused && !auto) {
      spare = Math.min(0.12, spare + dt)
      const input = read()
      while (spare >= 1 / 60) {
        spare -= 1 / 60
        const { seq } = mine.push(input)
        w.send({
          type: 'drive',
          id: String(seq),
          x: input.steer,
          z: input.gas,
          key: (input.hand ? 'h' : '') + (input.nitro ? 'n' : ''),
        })
      }
    } else spare = 0
    mine.settle(dt)
    const me = (auto ? server : mine.view()) ?? server
    // Others are drawn at the same moment as the predicted car.
    const lead = (auto ? 0 : Math.min(0.25, Math.max(0, mine.seq - s.ack) / 60)) + (auto ? age : 0)
    const slow = s.slow ? 0.3 : 1
    const goal = racing
      ? 0.04 +
        0.96 * clamp(Math.max(...s.a.map((j) => j.pos)) / (Number(w.opts.laps) * (city ? 12000 : 8000)), 0, 1)
      : 0.02
    day.update(goal, dt, !ready && !lastPhase)
    if (lastPhase !== s.phase) {
      lastPhase = s.phase
      if (s.phase === 'podium') finishAt = t
    }
    // The showroom belongs to one car, so the rest of the grid stays out of the shot.
    const showroom =
      (!racing && !(s.phase === 'grid' && s.t > -2.2)) ||
      (w.opts.mode === 'practice' &&
        racing &&
        me.speed < 0.3 &&
        server.lapTime < 600 &&
        !server.cp &&
        !w.throttle)
    const visual: Driver[] = []
    const home = spot(me.x, me.z, me.yaw)
    for (const j of s.a) {
      const o = actor(j),
        own = j.id === w.id
      let x: number, z: number, yaw: number
      const fresh = own && !auto ? me : j
      if (own && !auto) {
        ;({ x, z, yaw } = me)
        const f = spare * slow
        if (racing) {
          x += me.vx * f
          z += me.vz * f
        }
      } else {
        const f = racing ? lead * slow : 0
        const tx = j.x + j.vx * f,
          tz = j.z + j.vz * f,
          ty = j.yaw + clamp(j.spin, -3, 3) * f
        const jump = Math.hypot(tx - o.shown.x, tz - o.shown.z) > 14
        const k = jump ? 1 : 1 - Math.exp(-dt * 13)
        // Move with the car first, then remove the remaining error.
        if (!jump && racing) {
          o.shown.x += j.vx * dt * slow
          o.shown.z += j.vz * dt * slow
          o.shown.yaw += clamp(j.spin, -3, 3) * dt * slow
        }
        x = o.shown.x + (tx - o.shown.x) * k
        z = o.shown.z + (tz - o.shown.z) * k
        yaw = o.shown.yaw + gap(ty, o.shown.yaw) * k
      }
      o.shown = { x, z, yaw }
      const p = spot(x, z, yaw)
      visual.push({
        ...j,
        x: p.x,
        z: p.z,
        yaw: p.yaw,
        vx: -Math.sin(p.yaw) * j.speed,
        vz: -Math.cos(p.yaw) * j.speed,
      })
      o.height += (p.y - o.height) * (Math.abs(p.y - o.height) > 2 ? 1 : Math.min(1, dt * 22))
      const { rig } = o,
        speed = fresh.speed
      const up = arc(fresh)
      o.shield.visible = fresh.barrier > 0
      o.shade.position.y = 0.025 - up
      o.root.position.set(p.x, o.height + up, p.z)
      o.root.rotation.set(p.pitch + (fresh.air ? (fresh.air - 0.46) * 0.28 : 0), p.yaw, p.bank)
      // Weight shift: the body squats, dives and leans on its springs.
      const push = clamp((speed - o.speed) / Math.max(dt, 0.004), -40, 25)
      o.speed = speed
      const lean0 = clamp(fresh.spin * speed * 0.0026 + fresh.slip * 0.06, -0.075, 0.075)
      o.dive += (clamp(push * 0.0014, -0.045, 0.03) - o.dive) * Math.min(1, dt * 9)
      o.roll += (lean0 - o.roll) * Math.min(1, dt * 8)
      const buzz = racing
        ? Math.sin(t * 47 + p.x) * Math.min(0.006, speed * 0.00012)
        : Math.sin(t * 60) * 0.0016 * (fresh.rpm / 3000)
      rig.body.rotation.set(o.dive, 0, -o.roll)
      rig.body.position.y = buzz + (fresh.impact ? Math.sin(fresh.impact * 40) * 0.03 : 0)
      o.spin -= (dt * slow * speed * (fresh.reverse ? -1 : 1)) / rig.shape.wheel
      for (const v of rig.wheels) {
        v.roll.rotation.x = v.front || !(own && w.key('Space')) ? o.spin : v.roll.rotation.x
        v.hub.rotation.y = v.front ? clamp(-fresh.turn * 0.42 - fresh.slip * 0.5, -0.6, 0.6) : 0
      }
      rig.brake.color
        .setHex(fresh.brake ? 0xff3a30 : 0xc4141c)
        .multiplyScalar(fresh.brake ? 6 : 1.5 + night.value * 1.4)
      rig.flames.forEach((f, k) => {
        // Drawn tiny during the first frames so the shader is ready before the first boost.
        f.visible = (racing && fresh.turbo) || frames < 5
        if (!fresh.turbo) return void f.scale.setScalar(0.001)
        const size =
          (0.75 + fresh.level * 0.22) * (0.85 + 0.15 * Math.sin(t * 90 + k * 2) + 0.12 * Math.sin(t * 143))
        f.scale.set(0.8 + fresh.level * 0.18, 0.8 + fresh.level * 0.18, size)
        ;(f.material as T.MeshBasicMaterial).color
          .setHex([0x2a9dff, 0x2a9dff, 0x8a5bff, 0xff5ac4][fresh.level])
          .multiplyScalar(3)
      })
      rig.head.color.setHex(0xfff0d2).multiplyScalar(1 + night.value * 3.6)
      o.root.visible =
        (own || !showroom) &&
        !(own && live.view === 2 && racing && !auto) &&
        !(fresh.safe && racing && t % 0.16 < 0.07 && fresh.speed < 30)
      if (j.damage > o.damage + 2)
        rig.dent(
          (Math.random() - 0.5) * 1.6,
          (Math.random() < 0.65 ? -1 : 1) * rig.shape.length * 0.42,
          (j.damage - o.damage) * 1.4,
        )
      else if (j.damage < o.damage - 20) rig.heal()
      o.damage = j.damage
      const near = (p.x - home.x) ** 2 + (p.z - home.z) ** 2 < 130 ** 2
      const cs = Math.cos(p.yaw),
        sn = Math.sin(p.yaw),
        tail = rig.shape.axles[1]
      const from = (x: number, z: number) => [p.x + cs * x + sn * z, p.z - sn * x + cs * z] as const
      const sliding = racing && fresh.skid > 3.4 && speed > 7
      o.marks.forEach((m, k) => {
        const [mx, mz] = from((k ? 1 : -1) * 0.86, tail)
        if (sliding && near && !fresh.air) m.push(mx, o.height + 0.03, mz, t, Math.min(1, fresh.skid / 9))
        else m.lift()
        m.update(t, w.camera)
      })
      if (!near || !racing || fresh.air) continue
      const rough = course ? Math.abs(j.x) > 8.6 : cityGrip(x, z) < 0.3
      const puddle = !course && cityGrip(x, z) === 0.45
      if (sliding && Math.random() < dt * 48)
        for (const k of [-1, 1]) {
          const [mx, mz] = from(k * 0.86, tail)
          w.fx.burst('smoke', mx, o.height + 0.25, mz, {
            n: 1,
            color: [0xd9dbe0, 0xb9bdc6],
            to: 0xf2f2f4,
            size: 0.75 + fresh.skid * 0.04,
            life: 1.1,
            alpha: 0.32,
            speed: 1,
            gravity: -0.8,
          })
        }
      if (speed > 14 && Math.random() < dt * (puddle ? 55 : rough ? 40 : 0))
        for (const k of [-1, 1]) {
          const [mx, mz] = from(k * 0.95, tail)
          if (rough) w.fx.burst('dust', mx, o.height + 0.2, mz, { n: 1, size: 0.9 })
          else
            w.fx.emit(mx, o.height + 0.12, mz, {
              sprite: 'drop',
              n: 4,
              color: 0xdfeaf5,
              size: 0.14,
              life: 0.5,
              speed: 7,
              dir: [k * cs * 0.7, 1, -k * sn * 0.7],
              spread: 0.25,
              gravity: 13,
              alpha: 0.8,
              stretch: 0.03,
            })
        }
      if (fresh.scrape > 0.6 && speed > 8 && Math.random() < dt * 50) {
        const [mx, mz] = from((Math.random() < 0.5 ? -1 : 1) * 1, (Math.random() - 0.5) * 3)
        w.fx.burst('sparks', mx, o.height + 0.5, mz, { n: 3 })
      }
      if (j.damage > 55 && Math.random() < dt * 12) {
        const [mx, mz] = from(0, -1.5)
        w.fx.burst('smoke', mx, o.height + 1, mz, { n: 1, size: 0.6 })
      }
      if (o.tag) {
        const d = o.root.position.distanceTo(w.camera.position)
        o.tag.position.set(p.x, o.height + 2.15 + d * 0.012, p.z)
        const k = clamp(d * 0.055, 0.7, 3.2),
          image = (o.tag.material.map as T.CanvasTexture).image as HTMLCanvasElement
        o.tag.scale.set((k * 0.62 * image.width) / 84, k * 0.62, 1)
        o.tag.visible = d < 110 && !showroom && s.phase === 'race'
      }
    }
    for (const [id, o] of actors)
      if (!s.a.some((j) => j.id === id)) {
        o.root.removeFromParent()
        o.tag?.removeFromParent()
        o.marks.forEach((m) => m.dispose())
        actors.delete(id)
      }
    // World
    place3?.frame(t)
    coast?.frame(t, dt, -me.z)
    moving?.(dt * slow, s.now + age * slow + lead, t, s.wrecks)
    rails?.(s.now + age)
    people?.(dt * slow, t, visual, w.camera.position, (x, z) =>
      w.sfx('jump', { x, z }, { rate: 1.5 + Math.random() * 0.5, range: 40 }),
    )
    circuitFrame?.(t, s.taken)
    pick.forEach((g, i) => {
      const gone = s.taken.includes(i)
      g.visible = !gone
      g.rotation.set(0.35, t * 2.4 + i, 0)
      g.position.y +=
        (spot(cans[i][0], cans[i][1], 0).y + 0.95 + Math.sin(t * 2.6 + i) * 0.13 - g.position.y) * 0.2
    })
    if (gate) {
      const [gx, gz] = gates[me.cp % gates.length]
      gate.position.set(gx, 0, gz)
      gate.visible = racing && !server.finish
    }
    // Guide arrows turn red where the current speed is too high.
    arrows.visible = live.line && racing && !auto && live.view < 3
    if (arrows.visible) {
      const m = new T.Matrix4(),
        q = new T.Quaternion(),
        c = new T.Color(),
        e = new T.Euler(0, 0, 0, 'YXZ')
      const at = city ? find(me.x, me.z) : 0
      for (let i = 0; i < arrows.count; i++) {
        const d = 14 + i * 6
        let x: number, y: number, z: number, limit: number
        if (city) {
          const k = (at + Math.round(d / 2)) % line.count
          x = line.x[k]
          z = line.z[k]
          y = 0.05
          limit = line.calm[k]
          e.set(0, line.yaw[k], 0)
        } else {
          const v = place(course!, -me.z + d, 0)
          ;({ x, y, z } = v)
          y += 0.09
          limit = target(course!, -me.z + d)
          e.set(v.grade, v.yaw, v.bank)
        }
        const over = clamp((me.speed - limit - Math.max(0, d - 14) * 0.22) / 8, 0, 1)
        c.setHSL(0.47 - over * 0.47, 0.95, 0.55).multiplyScalar(1.5)
        const size = 1.35 * Math.min(1, (arrows.count - i) / 5)
        m.compose(want.set(x, y, z), q.setFromEuler(e), new T.Vector3(size, 1, size))
        arrows.setMatrixAt(i, m)
        arrows.setColorAt(i, c)
      }
      arrows.instanceMatrix.needsUpdate = true
      arrows.instanceColor!.needsUpdate = true
    }
    if (s.ghost) {
      if (!ghost.root) {
        ghost.root = w.group(w.scene)
        ghost.root.rotation.order = 'YXZ'
        car(w, ghost.root, 0, undefined, true)
        ;[ghost.x, ghost.z] = city ? s.ghost : [s.ghost[1], -s.ghost[0]]
      }
      const [gx, gz, gy] = city
        ? s.ghost
        : [s.ghost[1], -s.ghost[0] - server.lap * course!.length, s.ghost[2] ?? 0]
      const f = Math.hypot(gx - ghost.x, gz - ghost.z) > 20 ? 1 : 1 - Math.exp(-dt * 9)
      ghost.x += (gx - ghost.x) * f
      ghost.z += (gz - ghost.z) * f
      ghost.yaw += gap(gy ?? 0, ghost.yaw) * f
      const p = spot(ghost.x, ghost.z, ghost.yaw)
      ghost.root.position.set(p.x, p.y, p.z)
      ghost.root.rotation.set(p.pitch, p.yaw, p.bank)
    }
    if (ghost.root) ghost.root.visible = !!s.ghost
    // Camera
    const own = actors.get(w.id)!,
      pos = own.root.position,
      facing = own.root.rotation.y,
      calm = w.props.reducedMotion
    w.focus ??= new T.Vector3()
    if (showroom) {
      // Showroom turntable
      if (!calm && !w.key('Mouse0')) orbit += dt * 0.32
      const a = facing + orbit,
        wide = w.camera.aspect < 1.5 ? 6.6 : 5.9
      want.set(pos.x + Math.sin(a) * wide, pos.y + 1.45, pos.z + Math.cos(a) * wide)
      w.camera.position.lerp(want, ready ? 1 - Math.exp(-dt * 7) : 1)
      aim.set(pos.x, pos.y + 0.42, pos.z)
      w.camera.up.set(0, 1, 0)
      w.camera.lookAt(aim)
      fov += (44 - fov) * (ready ? Math.min(1, dt * 5) : 1)
      camYaw = facing
      ready = true
      camAt.copy(w.camera.position)
    } else if (s.phase === 'podium') {
      const top = actors.get(s.order[0]) ?? own,
        a = (t - finishAt) * 0.35 + 2.4,
        f = 1 - Math.exp(-dt * 4)
      const v = top.root.position
      want.set(v.x + Math.sin(a) * 7, v.y + 1.9, v.z + Math.cos(a) * 7)
      w.camera.position.lerp(want, ready ? f : 1)
      if (w.camera.position.distanceTo(want) > 30) w.camera.position.copy(want)
      aim.lerp(v, ready ? 1 - Math.exp(-dt * 10) : 1)
      w.camera.up.set(0, 1, 0)
      w.camera.lookAt(aim.x, aim.y - 0.75, aim.z)
      fov += (50 - fov) * f
      ready = true
    } else {
      const v = views[live.view],
        hood = live.view === 2,
        rear = !!w.key('KeyC')
      const wantYaw = facing + clamp(me.slip, -0.8, 0.8) * -0.42
      camYaw += gap(wantYaw, camYaw) * (ready && !hood ? 1 - Math.exp(-dt * 7.5) : 1)
      boostPunch += ((me.turbo ? me.level : 0) - boostPunch) * Math.min(1, dt * 5)
      const look = rear ? camYaw + Math.PI : camYaw,
        sn = Math.sin(look),
        cs = Math.cos(look)
      let back = hood ? (rear ? 2.6 : v.back) : v.back + Math.min(1.2, me.speed * 0.018) + boostPunch * 0.35
      if (city)
        while (back > 1.5) {
          const near = (q: number) => Math.abs(q - Math.round(q / 84) * 84)
          if (
            Math.min(near(pos.x + sn * back), near(pos.z + cs * back)) < 14.6 ||
            cityGrip(pos.x, pos.z) === 0
          )
            break
          back -= 0.4
        }
      want.set(pos.x + sn * back, pos.y + v.up, pos.z + cs * back)
      if (course && !hood) {
        // Follow the road surface behind the car over crests.
        const under = place(course, -me.z - back * Math.cos(me.yaw), clamp(me.x, -8, 8))
        want.y = Math.max(want.y, under.y + 1.5)
      }
      const f = !ready || hood || rear ? 1 : 1 - Math.exp(-dt * 24)
      // Keep the camera locked to the car's own motion so only the offset is smoothed.
      camAt.lerp(want.clone().sub(pos), f)
      if (!ready) camAt.copy(want).sub(pos)
      w.camera.position.copy(pos).add(camAt)
      const far = hood ? 20 : 9
      aim.set(
        pos.x - sn * far,
        pos.y + v.aim + (course ? Math.sin(own.root.rotation.x) * (rear ? -far : far) * 0.8 : 0),
        pos.z - cs * far,
      )
      lean += ((calm ? 0 : clamp(me.spin * 0.024, -0.05, 0.05)) - lean) * Math.min(1, dt * 5)
      w.camera.up.set(0, 1, 0)
      w.camera.lookAt(aim)
      w.camera.rotateZ(lean)
      fov +=
        ((calm ? 64 : clamp(60 + me.speed * 0.26 + boostPunch * 3.2, 58, 88)) - fov) * Math.min(1, dt * 5)
      ready = true
    }
    w.camera.fov = fov
    w.camera.updateProjectionMatrix()
    // Low sun needs more slack than the shared default.
    w.light.shadow.normalBias = 0.16
    w.light.shadow.bias = -0.0012
    w.focus.set(pos.x - Math.sin(camYaw) * 34, pos.y, pos.z - Math.cos(camYaw) * 34)
    if (showroom) {
      // Key light for the showroom
      lamp.position.set(w.camera.position.x + 1.5, pos.y + 5, w.camera.position.z + 1.5)
      lamp.target.position.copy(pos)
      lamp.intensity = 65
    } else {
      lamp.position.set(pos.x - Math.sin(facing) * 1.6, pos.y + 0.75, pos.z - Math.cos(facing) * 1.6)
      lamp.target.position.set(pos.x - Math.sin(facing) * 22, pos.y - 0.4, pos.z - Math.cos(facing) * 22)
      lamp.intensity = night.value * 210
    }
    // Picture
    const rush = calm ? 0 : clamp((me.speed - 38) / 60, 0, 0.35) + boostPunch * 0.13
    w.look.rush += ((racing && !auto ? rush : 0) - w.look.rush) * Math.min(1, dt * 6)
    w.look.aberration = Math.max(0, w.look.aberration - dt * 2)
    w.look.bloom = 0.42 + night.value * 0.34
    if (racing && !auto && me.speed > 48 && !calm) w.shake(dt * 0.3)
    // Sound
    const A = w.audio,
      drive = !auto && racing
    if (!w.props.paused) {
      A.loop('engine', 'engine', {
        gain: 0.1 + clamp(w.throttle, 0, 1) * 0.13,
        freq: 28 + me.rpm * 0.0235,
        tone: 0.8 + w.throttle * 0.7,
      })
      const slip = me.skid > 3 && me.speed > 6 ? clamp(me.skid / 16, 0.15, 1) : 0
      skidLevel += (slip - skidLevel) * Math.min(1, dt * 12)
      A.loop('skid', 'skid', { gain: skidLevel * 0.24, freq: 520 + me.speed * 5 })
      A.loop('wind', 'wind', {
        gain: drive ? clamp((me.speed - 12) / 60, 0, 1) * 0.2 : 0.02,
        tone: 0.7 + me.speed * 0.02,
      })
      A.loop('road', 'roll', {
        gain: drive ? clamp(me.speed / 60, 0, 1) * 0.16 : 0,
        tone: 1 + me.speed * 0.01,
      })
      A.loop('nitro', 'rocket', { gain: me.turbo ? 0.16 + me.level * 0.06 : 0, freq: 70 + me.level * 25 })
      if (course) A.loop('sea', 'sea', { gain: 0.1, tone: 1 })
      const rival = s.a
        .filter((j) => j.id !== w.id)
        .map((j) => ({ j, d: actors.get(j.id)?.root.position.distanceTo(pos) ?? 99 }))
        .sort((a, b) => a.d - b.d)[0]
      if (rival)
        A.loop('rival', 'engine', {
          gain: clamp(1 - rival.d / 34, 0, 1) * 0.1,
          freq: 24 + rival.j.rpm * 0.021,
        })
      A.intensity =
        s.phase === 'garage'
          ? 0.25
          : clamp(
              0.45 +
                me.speed / 140 +
                (me.turbo ? 0.2 : 0) +
                (server.lap + 1 >= Number(w.opts.laps) ? 0.15 : 0),
              0,
              1,
            )
    }
    if (me.level > wasTurbo && !auto) {
      A.play('dash', { gain: 0.5 + me.level * 0.15, rate: 0.8 + me.level * 0.1 })
      w.shake(0.1 * me.level)
      w.fx.burst('shock', pos.x + Math.sin(facing) * 2.4, pos.y + 0.5, pos.z + Math.cos(facing) * 2.4, {
        size: 0.3,
      })
    }
    wasTurbo = me.level
    if (me.gear > lastGear && racing) A.play('steam', { gain: 0.25, rate: 1.5 })
    lastGear = me.gear
    Object.assign(live, { speed: me.speed, rpm: me.rpm, gear: me.reverse ? 0 : me.gear, boost: me.boost })
  }
}
