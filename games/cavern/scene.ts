import * as T from 'three'
import type { Frame, World } from '../common/stage'
import { clamp } from '../common/net'
import { Predictor, Timeline } from '../common/predict'
import { Beasts, Body as Figure, toolbox, type Pose } from './beings'
import { Cave, type V } from './cave'
import { B, itemIds, items, mineralIds, type Hand, type Item, type Mineral } from './data'
import { Dressing } from './dressing'
import { look, type Near, type Thing } from './focus'
import type { Live } from './live'
import { oreShape, paint, props, sculpt, suits } from './models'
import { clock, Terrain } from './rock'
import type { View } from './sim'
import { Ears } from './sound'
import { body, step, type Body, type Dyn, type Move } from './walk'

const tick = 1 / 60
const busy = ['mine', 'check', 'battery']
export const order: Hand[] = ['pick', 'knife', 'rope', 'flare', 'glow', 'medkit', 'dynamite', 'hands']
// What the caver can hold right now, in the order of the number keys.
export const holdable = (v: View) => order.filter((h) => h === 'hands' || v.me?.bag.some((s) => s.k === h))

export function build(live: Live) {
  return (w: World): Frame => {
    const view = () => w.props.state as View
    const cave = new Cave(view().seed)
    const ears = new Ears(w, cave)
    live.audio = w.audio
    live.send = w.send
    w.pointer = true
    w.sky(0x020304, 48, 3)
    w.scene.environmentIntensity = 0.12
    w.skybox.mesh.visible = false
    w.scene.background = new T.Color(0x010203)
    w.light.visible = false
    w.hemi.color.setHex(0x8fa6c4)
    w.hemi.groundColor.setHex(0x2c241c)
    w.hemi.intensity = 0.05
    w.camera.fov = 74
    w.camera.near = 0.03
    w.camera.far = 140
    w.camera.updateProjectionMatrix()
    w.scene.add(w.camera)
    Object.assign(w.look, { shafts: 0, vignette: 0.42, bloom: 0.9, threshold: 0.85, exposure: 1.25, saturation: 1.04, contrast: 1.07, grain: 0.03, aoFar: 24, ao: 0.7 })
    const paintwork = paint()
    const terrain = new Terrain(w.scene, cave)
    const dressing = new Dressing(w, cave, paintwork)
    const beasts = new Beasts(w, cave, paintwork)
    const tools = toolbox()
    w.controller.signal.addEventListener('abort', () => {
      terrain.dispose()
      ears.dispose()
    })

    // ---------------------------------------------------------- light
    const lamp = new T.SpotLight(0xfff0d6, 0, 52, 0.7, 0.9, 1.05)
    lamp.castShadow = true
    lamp.shadow.mapSize.set(1024, 1024)
    lamp.shadow.camera.near = 0.2
    lamp.shadow.bias = -0.0012
    lamp.shadow.normalBias = 0.03
    lamp.shadow.radius = 3
    const halo = new T.PointLight(0xffe9cc, 0, 7, 1.8)
    w.scene.add(lamp, lamp.target, halo)
    const others = [0, 1].map(() => {
      const l = new T.SpotLight(0xffe7c0, 0, 30, 0.6, 0.9, 1.6)
      w.scene.add(l, l.target)
      return l
    })
    const pool = [0, 1, 2, 3].map(() => {
      const l = new T.PointLight(0xffffff, 0, 10, 1.7)
      w.scene.add(l)
      return { l, key: '', want: 0, flicker: false }
    })
    const day = new T.PointLight(0x9fc4ff, 0, 22, 1.5)
    day.position.set(2, -1.5, 1)
    w.scene.add(day)
    const beam = new T.ShaderMaterial({
      transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide,
      uniforms: { color: { value: new T.Color(0xffe8c4) }, power: { value: 0.16 } },
      vertexShader: 'varying float v; varying vec3 n, e; void main(){ v = uv.y; vec4 p = modelViewMatrix * vec4(position, 1.); n = normalize(normalMatrix * normal); e = normalize(-p.xyz); gl_Position = projectionMatrix * p; }',
      fragmentShader: 'uniform vec3 color; uniform float power; varying float v; varying vec3 n, e; void main(){ float k = pow(clamp(v, 0., 1.), 2.2) * pow(clamp(abs(dot(normalize(n + 1e-5), e)), 1e-4, 1.), 1.6) * power; gl_FragColor = vec4(color * k, k); }',
    })
    // The last daylight falls through the hole above the first chamber.
    const sun = new T.Mesh(new T.CylinderGeometry(1.5, 2.5, 15, 24, 1, true), beam.clone())
    const sunlight = sun.material as T.ShaderMaterial
    sunlight.uniforms.color.value = new T.Color(0xa9ccff)
    sunlight.uniforms.power.value = 0.34
    sunlight.fragmentShader = sunlight.fragmentShader.replace('pow(clamp(v, 0., 1.), 2.2)', '(.25 + .75 * v) * smoothstep(0., .25, v)')
    sun.position.set(2, 0, 1)
    const hole = new T.Mesh(new T.CircleGeometry(2.3, 24), new T.MeshBasicMaterial({ color: new T.Color(2.2, 3, 4.2) }))
    hole.rotation.x = Math.PI / 2
    hole.position.set(2, 7.9, 1)
    w.scene.add(sun, hole)

    // ---------------------------------------------------------- movement
    const dyn: Dyn = { broken: new Set(), moved: new Set(), ropes: new Set() }
    const gone = new Set<number>()
    let act = ''
    const slow = (m: Move): Move => (act && !busy.includes(act) ? { ...m, mx: m.mx * 0.15, my: m.my * 0.15, b: m.b & ~(B.jump | B.run) } : m)
    const predictor = new Predictor<Body, Move>((s, m, dt) => step(s, slow(m), dt, cave, dyn, view().me?.st !== 'up'), (s) => ({ ...s }), tick)
    let yaw = view().me?.b.yaw ?? 0,
      pitch = 0,
      left = 0,
      outbox: [number, number, number, number, number, number][] = [],
      crouch = false,
      craters = 0,
      last: View | undefined
    const before = new T.Vector3(),
      now = new T.Vector3()
    w.onMove = (e) => {
      if (live.pack || live.menu || (document.pointerLockElement !== w.canvas && e.clientX)) return
      yaw -= e.movementX * 0.0021
      pitch = clamp(pitch - e.movementY * 0.0021, -1.48, 1.48)
    }
    // The bench looks around without a mouse.
    if (import.meta.env?.DEV) Object.assign(window, { __aim: (y: number, p: number) => ([yaw, pitch] = [y, p]) })
    live.lock = () => {
      w.pointer = true
      try {
        w.canvas.requestPointerLock()?.catch?.(() => {})
      } catch {
        // The next click on the scene asks again
      }
    }
    const pack = (open: boolean) => {
      live.pack = open
      live.hover = ''
      w.audio.play(open ? 'paper' : 'back')
      if (open) document.exitPointerLock()
      else live.lock()
      w.pointer = !open
      live.tell()
    }
    window.addEventListener(
      'keydown',
      (e) => {
        if (e.code === 'Tab' && !w.props.paused && !(e.target as Element)?.closest?.('input,textarea')) {
          e.preventDefault()
          if (!e.repeat && view().me?.st === 'up' && !live.menu) pack(!live.pack)
        } else if (e.code === 'Escape' && live.pack) pack(false)
      },
      { signal: w.controller.signal },
    )
    document.addEventListener(
      'pointerlockchange',
      () => {
        live.locked = document.pointerLockElement === w.canvas
        live.tell()
      },
      { signal: w.controller.signal },
    )
    const hold = (h: Hand) => {
      live.hand = h
      w.send({ type: 'hand', key: h })
      w.audio.play('pick', { gain: 0.5 })
      live.tell()
    }
    w.onKey = (k) => {
      const v = view()
      if (v.me?.st === 'dead') {
        if (k === 'Mouse0' || k === 'Space' || k === 'KeyD') follow(1)
        if (k === 'Mouse2' || k === 'KeyA') follow(-1)
        return
      }
      if (live.menu || live.pack) return
      const n = k.startsWith('Digit') ? +k.slice(5) : 0
      const list = holdable(v)
      if (n && list[n - 1]) hold(list[n - 1])
      if (k === 'KeyF') {
        w.send({ type: 'lamp' })
        w.audio.play('toggle', { gain: 0.6 })
      }
      if (k === 'KeyR') w.send({ type: 'battery' })
      if (k === 'KeyX') w.send({ type: 'mask' })
      if (k === 'KeyG') w.send({ type: 'mark' })
      if (k === 'KeyV') w.send({ type: 'shout' })
      if (k === 'KeyQ') hold(list[(list.indexOf(live.hand) + 1) % list.length])
      if (k === 'KeyC' || k === 'ControlLeft') crouch = true
    }
    w.onUp = (k) => {
      if (k === 'KeyC' || k === 'ControlLeft') crouch = false
    }
    w.onWheel = (d) => {
      const list = holdable(view())
      if (!live.pack && !live.menu && view().me?.st === 'up') hold(list[(list.indexOf(live.hand) + (d > 0 ? 1 : -1) + list.length) % list.length])
    }
    const follow = (d: number) => {
      const list = view().a!.filter((o) => o.st !== 'dead')
      if (!list.length) return
      const i = list.findIndex((o) => o.id === live.follow)
      live.follow = list[(i + d + list.length) % list.length].id
      w.send({ type: 'watch', id: live.follow })
      live.tell()
    }

    // ---------------------------------------------------------- people and things
    const figures = new Map<string, { f: Figure; line: Timeline<Record<string, unknown>>; hits: number; step: number; old: T.Vector3 }>()
    const figure = (id: string, i: number) => {
      let o = figures.get(id)
      if (!o) {
        const f = new Figure(i, paintwork, beam, tools)
        w.scene.add(f.root)
        figures.set(id, (o = { f, line: new Timeline(110), hits: 0, step: 0, old: new T.Vector3() }))
      }
      return o
    }
    const loose = new Map<number, { m: T.Mesh; to: T.Vector3; k: string }>()
    const oreShapes = new Map<string, T.BufferGeometry>()
    const ore = (m: string) => {
      let g = oreShapes.get(m)
      if (!g) oreShapes.set(m, (g = m === 'relic' ? props.relic() : oreShape(m as Mineral)))
      return g
    }
    const stone = props.boulder(),
      arrow = sculpt([
        { s: 'box', c: 0xffffff, at: [0, 0, 0], size: [0.05, 0.42, 0.006], glow: 0.18 },
        { s: 'box', c: 0xffffff, at: [0.075, 0.13, 0], size: [0.045, 0.2, 0.006], turn: [0, 0, 0.75], glow: 0.18 },
        { s: 'box', c: 0xffffff, at: [-0.075, 0.13, 0], size: [0.045, 0.2, 0.006], turn: [0, 0, -0.75], glow: 0.18 },
      ])
    const marks = new T.InstancedMesh(arrow, paintwork, 130)
    marks.frustumCulled = false
    marks.count = 0
    w.scene.add(marks)

    // ---------------------------------------------------------- hands
    const hand = new T.Group()
    // The lamp sits right above the hands, so they take only a little of its light.
    const close = paint()
    close.color.setScalar(0.065)
    w.camera.add(hand)
    const arm = new T.Group(),
      tool = new T.Mesh(tools('pick'), close)
    hand.add(arm)
    arm.scale.setScalar(0.72)
    let sleeve: T.Mesh | undefined
    arm.add(tool)
    let swing = 9,
      shown: Hand | '' = '',
      raise = 0,
      bob = 0,
      stride = 0,
      cooldown = 0
    const sway = new T.Vector2()

    // Gloves on the rope while climbing
    const fist = sculpt([
      { s: 'orb', c: 0x33383d, at: [0, 0, 0], size: [0.1, 0.115, 0.1] },
      ...[0, 1, 2, 3].map((k) => ({ s: 'orb' as const, c: 0x2b3034, at: [-0.035, 0.04 - k * 0.027, -0.03] as V, size: [0.07, 0.03, 0.06] as V })),
      { s: 'tube', c: 0xc4672c, at: [0.05, -0.11, 0.045], size: [0.085, 0.17, 0.085], turn: [-0.3, 0, 0.4] },
    ])
    const grips = [0, 1].map(() => {
      const m = new T.Mesh(fist, close)
      m.visible = false
      w.scene.add(m)
      return m
    })

    // ---------------------------------------------------------- the mat with everything in the pack
    const mat = new T.Group()
    mat.visible = false
    w.camera.add(mat)
    mat.position.set(0, -0.06, -1.02)
    mat.rotation.x = -0.28
    const blanket = new T.Mesh(new T.PlaneGeometry(1.62, 0.96, 24, 14), new T.MeshStandardMaterial({ color: 0x3a342c, roughness: 0.95 }))
    {
      const p = blanket.geometry.getAttribute('position')
      for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 9) * 0.006 + Math.sin(p.getY(i) * 13 + p.getX(i) * 4) * 0.006 - 0.03)
      blanket.geometry.computeVertexNormals()
    }
    mat.add(blanket)
    const candle = new T.PointLight(0xffd9a8, 0, 3.2, 1.5)
    candle.position.set(-0.25, 0.3, 0.62)
    candle.position.applyEuler(mat.rotation).add(mat.position)
    // Always part of the scene. A changing number of lights would rebuild every shader.
    w.camera.add(candle)
    const laid = new Map<string, T.Mesh>()
    const corner = new T.Vector3()
    const spread = (v: View, dt: number, t: number) => {
      mat.visible = live.pack
      const wide = w.camera.aspect
      mat.scale.setScalar(clamp(wide / 1.75, 0.3, 1))
      mat.position.x = wide > 1.9 ? 0 : wide > 1 ? -0.13 : 0
      candle.intensity = live.pack ? 0.95 + Math.sin(t * 9) * 0.05 : 0
      if (!live.pack || !v.me) return
      const list: { key: string; g: T.BufferGeometry; size: number }[] = []
      for (const k of itemIds) if (v.me.bag.some((s) => s.k === k)) list.push({ key: k, g: tools(k), size: k === 'pick' ? 0.3 : k === 'knife' ? 0.55 : k === 'rope' || k === 'tank' ? 0.55 : k === 'medkit' ? 0.62 : 0.72 })
      for (const m of mineralIds) if (v.me.ore[m]) list.push({ key: m, g: ore(m), size: 0.24 })
      const keys = new Set(list.map((l) => l.key))
      for (const [k, m] of laid) {
        m.visible = keys.has(k)
        if (!keys.has(k)) live.spots.delete(k)
      }
      const cols = 7
      list.forEach((l, i) => {
        let m = laid.get(l.key)
        if (!m) {
          m = new T.Mesh(l.g, paintwork)
          mat.add(m)
          laid.set(l.key, m)
        }
        const row = Math.floor(i / cols),
          x = -0.66 + (i % cols) * 0.22,
          y = 0.29 - row * 0.28,
          on = live.hover === l.key
        const s = m.scale.x + (l.size * (on ? 1.22 : 1) - m.scale.x) * Math.min(1, dt * 14)
        m.scale.setScalar(s)
        m.position.set(x, y - (l.key === 'pick' ? 0.06 : 0.02), 0.02 + (on ? 0.05 : 0))
        m.rotation.set(0, on ? Math.sin(t * 2) * 0.5 : ((i * 37) % 9) * 0.05 - 0.2, ((i * 53) % 9) * 0.04 - 0.16)
        mat.localToWorld(corner.set(x, y, 0.03)).project(w.camera)
        live.spots.set(l.key, { x: (corner.x * 0.5 + 0.5) * w.canvas.clientWidth, y: (0.5 - corner.y * 0.5) * w.canvas.clientHeight, s: 1, show: true })
      })
    }

    // ---------------------------------------------------------- news from the server
    const at = (e: { x: number; y: number; z: number }) => ({ x: e.x, y: e.y, z: e.z })
    const quiet = () => w.props.reducedMotion
    let shaking = 0,
      force = 0,
      grief = 0
    const off = w.props.subscribe((e) => {
      const me = w.props.me.id
      if (!e || typeof e !== 'object') return
      const p = e.x !== undefined ? at(e) : undefined
      switch (e.type) {
        case 'chip': {
          w.sfx('cavePick', p, { range: 46 })
          w.fx.burst('sparks', e.x, e.y, e.z, { n: 9, speed: 4 })
          w.fx.emit(e.x, e.y, e.z, { sprite: 'chip', n: 7, color: [0x8a7a66, 0x5b5148], size: 0.05, life: 0.7, speed: 3, gravity: 11 })
          if (e.n >= e.of) {
            w.sfx('caveGem', p, { range: 60 })
            w.fx.burst('magic', e.x, e.y, e.z, { n: 22 })
          }
          if (Math.hypot(e.x - now.x, e.z - now.z) < 3) w.shake(0.07)
          break
        }
        case 'clink':
          w.sfx('cavePick', p, { gain: 0.5, range: 40, rate: 0.85 })
          w.fx.burst('sparks', e.x, e.y, e.z, { n: 5, speed: 3 })
          break
        case 'stab':
          w.sfx('hit', p)
          w.fx.emit(e.x, e.y, e.z, { sprite: 'drop', n: 12, color: [0xa9c46a, 0x6f8a3a], size: 0.06, life: 0.7, speed: 4, gravity: 12 })
          break
        case 'squeal':
          w.sfx('caveSqueal', p, { rate: 1.1 / e.s, range: 70 })
          break
        case 'hiss':
          w.sfx('caveHiss', p, { rate: 1.05 / Math.sqrt(e.s), range: 50, gain: e.far ? 0.5 : 1.1 })
          break
        case 'chirp':
          w.sfx('caveSkitter', p, { rate: 1.7, range: 20, gain: 0.5 })
          break
        case 'bats':
          w.sfx('caveBats', p, { range: 80, gain: 1.4 })
          beasts.startle(e.x, e.y, e.z)
          break
        case 'swarm':
          w.sfx('caveSkitter', p, { range: 30, gain: 1.4 })
          break
        case 'creak':
          w.sfx('caveCreak', p, { gain: 0.7 + (e.loud ?? 0) * 0.6, range: 40 })
          break
        case 'bridge':
        case 'snap':
          w.sfx('caveSnap', p, { range: 90, gain: 1.3 })
          w.sfx('wood', p, { range: 90 })
          break
        case 'snapped':
          w.sfx('clank', p)
          break
        case 'dust': {
          const n = Math.ceil((e.t as number) * 8)
          for (let i = 0; i < n; i++) window.setTimeout(() => w.fx.emit(e.x, e.y - 0.2, e.z, { sprite: 'smoke', n: 1, color: 0x8d8071, size: 0.14, grow: 3, life: 1.3, speed: 0.5, gravity: 1.6, alpha: 0.4, area: 0.2 }), i * 110)
          w.fx.emit(e.x, e.y - 0.2, e.z, { sprite: 'chip', n: 6, color: 0x8d8071, size: 0.035, life: 1.6, speed: 0.4, gravity: 9, area: 0.25 })
          w.sfx('caveRocks', p, { gain: 0.25, rate: 1.7, range: 20 })
          break
        }
        case 'knock':
          if (e.k === 'rock') {
            w.sfx('caveRocks', p, { range: 50, gain: 0.8 })
            w.fx.burst('dust', e.x, e.y, e.z, { n: 10, size: 0.35 })
          } else w.sfx('tap', p, { range: 25 })
          break
        case 'bonk':
          w.sfx('thud', p, { gain: 1.3 })
          if (e.who === me) w.shake(0.7)
          break
        case 'land':
          if (e.who !== me) w.sfx(e.v > 9 ? 'thud' : 'caveStep', p, { range: 30 })
          break
        case 'trip':
          w.sfx('land', p)
          break
        case 'bite':
          w.sfx('caveSnap', p, { rate: 1.6, gain: 0.8 })
          if (e.who === me) w.shake(0.55)
          break
        case 'rumble':
          live.quakeAt = performance.now() + 2600
          force = e.p
          w.audio.play('caveRumble', { gain: 0.6 + e.p * 0.3 })
          live.tell()
          break
        case 'quake':
          shaking = e.t
          force = e.p
          w.audio.play('caveQuake', { gain: 0.5 + e.p * 0.3 })
          break
        case 'blast':
          w.sfx('explosion', p, { range: 220, gain: 0.85 })
          w.fx.burst('flash', e.x, e.y, e.z, { size: 7, life: 0.2 })
          w.fx.burst('fire', e.x, e.y, e.z, { n: 40, size: 1.5, speed: 7, spread: 1 })
          w.fx.burst('smoke', e.x, e.y, e.z, { n: 26, size: 1.8, speed: 4, spread: 1, life: 3.5 })
          w.fx.emit(e.x, e.y, e.z, { sprite: 'chip', n: 50, color: [0x6e6255, 0x40382f], size: 0.14, life: 1.8, speed: 13, gravity: 13 })
          w.shake(clamp(1.3 - Math.hypot(e.x - now.x, e.y - now.y, e.z - now.z) / 30, 0, 1))
          break
        case 'fuse':
          w.sfx('caveFuse', p)
          break
        case 'throw':
          w.sfx('swipe', p, { gain: 0.6, range: 20 })
          break
        case 'bones':
          w.sfx('caveBones', p, { range: 30 })
          w.fx.burst('dust', e.x, e.y, e.z, { n: 9, size: 0.3 })
          break
        case 'rope':
          w.sfx('caveScrape', p, { rate: 0.8 })
          break
        case 'start':
          w.sfx('caveScrape', p, { gain: 0.5, range: 14 })
          break
        case 'tested':
          w.sfx(e.ok ? 'snap' : 'caveCreak', p, { gain: 0.8, range: 18 })
          break
        case 'chalk':
          w.sfx('caveChalk', p, { range: 18 })
          break
        case 'lamp':
          w.sfx('glass', p, { gain: 0.8 })
          w.fx.burst('sparks', e.x, e.y + 1.5, e.z, { n: 14 })
          break
        case 'light':
          w.sfx('relay', p)
          break
        case 'shout':
          w.sfx('caveShout', p, { range: 120, gain: 1.2, rate: 0.85 + ((e.who.charCodeAt(0) % 7) / 20) })
          break
        case 'down':
        case 'dead':
          w.sfx('caveHurt', p, { range: 90, rate: e.type === 'dead' ? 0.7 : 1 })
          if (e.type === 'dead') grief = 1
          break
        case 'saved':
          w.sfx('success', p, { gain: 0.6 })
          break
        case 'hurt':
          w.audio.play('caveHurt', { gain: clamp(e.n / 25, 0.25, 1) })
          w.look.hurt = clamp(0.25 + e.n / 45, 0, 1)
          w.shake(clamp(e.n / 60, 0.05, 0.6))
          break
        case 'got':
          w.audio.play(e.v ? 'coin' : 'pop', { gain: 0.6 })
          break
        case 'found':
          w.audio.play('pick')
          break
        case 'find':
          w.audio.play('caveGem', { gain: 0.8, rate: 0.5 })
          break
        case 'ate':
        case 'healed':
          w.audio.play('powerup', { gain: 0.5 })
          break
        case 'gasp':
          w.audio.play('caveGasp')
          break
        case 'page':
          w.audio.play('paper')
      }
    })
    w.controller.signal.addEventListener('abort', off)

    // ---------------------------------------------------------- state
    const sync = (v: View) => {
      if (!v.me) return
      if (v.craters!.length > craters) {
        const fresh = v.craters!.slice(craters).map(([x, y, z, r]) => ({ x, y, z, r }))
        for (const c of fresh) cave.dig(c)
        terrain.dig(fresh)
        craters = v.craters!.length
      }
      for (const id of v.broken!) dyn.broken.add(id)
      for (const id of v.moved!) dyn.moved.add(id)
      for (const id of v.gone!) gone.add(id)
      dyn.ropes = new Set(v.ropes!.map((r) => r[0]))
      for (const id of dressing.sync(v.gone!, v.moved!)) {
        const p = cave.prop(id)
        if (p) terrain.dim(id, p.x, p.y, p.z)
      }
      act = v.me.act?.k ?? ''
      cave.reach(Math.min(v.me.b.y, ...v.a!.map((o) => o.y)))
      predictor.confirm(v.me.b, v.me.ack)
      if (v.me.hand !== live.hand && !busyHand) live.hand = v.me.hand
      const t = performance.now()
      for (const o of v.a!) figure(o.id, o.i).line.push(o as unknown as Record<string, unknown>, t)
      for (const [id, o] of figures)
        if (id !== w.id && !v.a!.some((q) => q.id === id)) {
          o.f.root.removeFromParent()
          o.f.dispose()
          figures.delete(id)
        }
      const seen = new Set<number>()
      for (const [id, k, item, n, x, y, z] of v.things!) {
        seen.add(id)
        let o = loose.get(id)
        if (!o) {
          const g = k === 'rock' ? stone : k === 'ore' ? ore(item) : tools((k === 'item' ? item : k) as Hand)
          const m = new T.Mesh(g, paintwork)
          m.castShadow = k === 'rock'
          m.scale.setScalar(k === 'rock' ? n * 1.7 : k === 'ore' ? 0.5 : 1)
          m.rotation.set(id % 3, id % 5, k === 'rock' ? id % 7 : 1.4)
          m.position.set(x, y, z)
          w.scene.add(m)
          loose.set(id, (o = { m, to: new T.Vector3(), k }))
        }
        o.to.set(x, y, z)
      }
      for (const [id, o] of loose)
        if (!seen.has(id)) {
          o.m.removeFromParent()
          loose.delete(id)
        }
      if (v.marks!.length !== marks.count) {
        const c = new T.Color(),
          m = new T.Matrix4(),
          z = new T.Vector3(),
          y = new T.Vector3(),
          x = new T.Vector3()
        v.marks!.slice(0, 130).forEach((k, i) => {
          z.set(k[4], k[5], k[6])
          // Point where the painter was looking
          y.set(-Math.sin(k[7]), 0.0001, -Math.cos(k[7])).addScaledVector(z, -(-Math.sin(k[7]) * z.x - Math.cos(k[7]) * z.z)).normalize()
          x.crossVectors(y, z)
          m.makeBasis(x, y, z).setPosition(k[1], k[2], k[3])
          marks.setMatrixAt(i, m)
          marks.setColorAt(i, c.setHex(suits[k[8] % suits.length]))
        })
        marks.count = Math.min(130, v.marks!.length)
        marks.instanceMatrix.needsUpdate = true
        if (marks.instanceColor) marks.instanceColor.needsUpdate = true
      }
    }
    const busyHand = false
    const warm = new T.Group()
    warm.add(...dressing.samples(), new T.Mesh(blanket.geometry, blanket.material), new T.Mesh(tools('pick'), close), new T.Mesh(new T.CylinderGeometry(1, 1, 1, 6, 1, true), beam))
    warm.traverse((o) => {
      o.frustumCulled = false
      o.castShadow = o.receiveShadow = true
    })
    warm.scale.setScalar(1e-4)
    warm.position.set(0, 0, -1)
    w.camera.add(warm)
    w.hold = true
    let frames = 0
    const eyeAt = new T.Vector3(),
      dir = new T.Vector3(),
      look3 = new T.Vector3()
    let lampAt = 0,
      choose = 0,
      tilt = 0,
      seenOnce = false,
      boomAt = 0,
      dry = 1,
      gazed = 6,
      drawn = 0,
      motes = 0,
      ghost = new T.Vector3()
    before.set(view().me?.b.x ?? 0, view().me?.b.y ?? 0, view().me?.b.z ?? 0)
    now.copy(before)

    return (dt, t) => {
      const v = view()
      if (++frames === 2) void w.pipe.prepare(w.scene, w.camera, w.scene).then(() => (w.hold = false))
      if (!w.hold && warm.parent && (drawn += 1) > 12) warm.removeFromParent()
      if (v !== last) {
        last = v
        sync(v)
      }
      if (!v.me) return
      clock.value = t
      const me = v.me,
        dead = me.st === 'dead',
        mine = predictor.state
      predictor.settle(dt)
      // ---- fixed steps
      left += dt
      if (left > 0.12) left = 0.12
      const free = !live.pack && !live.menu && !w.props.paused && !dead
      while (left >= tick) {
        left -= tick
        const k = (b: number, ...keys: string[]) => (free && w.key(...keys) ? b : 0)
        const m: Move = {
          mx: free ? Math.round(w.steer * 100) / 100 : 0,
          my: free ? Math.round(w.throttle * 100) / 100 : 0,
          yaw: Math.round(yaw * 1e4) / 1e4,
          pitch: Math.round(pitch * 1e4) / 1e4,
          b: k(B.jump, 'Space') | k(B.run, 'ShiftLeft', 'ShiftRight') | (free && crouch ? B.low : 0) | k(B.use, 'KeyE') | k(B.hit, 'Mouse0') | k(B.test, 'KeyT'),
        }
        before.copy(now)
        const ground = mine?.ground
        const { seq } = predictor.push(m)
        outbox.push([seq, m.mx, m.my, m.yaw, m.pitch, m.b])
        const s = predictor.view()
        if (s) now.set(s.x, s.y, s.z)
        if (mine?.hit) {
          const hard = mine.hit
          mine.hit = 0
          if (!ground) {
            w.sfx(hard > 9 ? 'thud' : 'land', undefined, { gain: clamp(hard / 11, 0.3, 1.2) })
            tilt = clamp(hard / 30, 0, 0.35)
            w.fx.burst('dust', now.x, now.y + 0.05, now.z, { n: 6, size: 0.25 })
          }
        }
        if (outbox.length >= 2) {
          w.send({ type: 'move', s: outbox })
          outbox = []
        }
      }
      const b = predictor.state
      if (!b) return
      if (before.distanceTo(now) > 3) before.copy(now)
      const f = left / tick
      eyeAt.lerpVectors(before, now, clamp(f, 0, 1))
      const speed = Math.hypot(b.vx, b.vz)

      // ---- steps and bob
      if (b.ground && speed > 0.4 && !dead) {
        const wet = (cave.water(b.x, b.y + 0.12, b.z) ?? -1e9) > b.y + 0.1
        bob += dt * (3.4 + speed * 1.75)
        if (Math.floor(bob / Math.PI) !== stride) {
          stride = Math.floor(bob / Math.PI)
          w.audio.play(wet ? 'caveWade' : b.h < 0.95 ? 'caveScrape' : 'caveStep', { gain: clamp(0.3 + speed * 0.1, 0.3, 0.9) })
          if (speed > 4) w.fx.emit(eyeAt.x, eyeAt.y + 0.05, eyeAt.z, { sprite: 'smoke', n: 1, color: 0x8d8071, size: 0.16, grow: 2.5, life: 0.8, speed: 0.4, alpha: 0.22 })
        }
      }
      if (b.on && Math.abs(b.vy) > 0.5) {
        bob += dt * 5
        if (Math.floor(bob / Math.PI) !== stride) {
          stride = Math.floor(bob / Math.PI)
          w.audio.play('caveScrape', { gain: 0.35, rate: 1.2 })
        }
      }

      // ---- camera
      const cam = w.camera
      const target = dead ? v.a!.find((o) => o.id === me.watch && o.st !== 'dead') : undefined
      if (dead) {
        const o = target && figures.get(target.id)
        if (o) ghost.copy(o.f.root.position)
        else ghost.copy(now)
        if (target && live.follow !== target.id) {
          live.follow = target.id
          live.tell()
        }
        dir.set(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch))
        const gap = Math.min(2.8, cave.ray(ghost.x, ghost.y + 1, ghost.z, -dir.x, -dir.y, -dir.z, 2.8) - 0.25)
        look3.copy(ghost).setY(ghost.y + 1.1).addScaledVector(dir, -Math.max(0.4, gap))
        if (cam.position.distanceTo(look3) > 9) cam.position.copy(look3)
        cam.position.lerp(look3, 1 - Math.exp(-dt * 11))
        cam.rotation.set(pitch, yaw, 0, 'YXZ')
      } else {
        const low = me.st === 'down' ? 0.3 : b.stun > 0 ? 0.42 : b.h - 0.14
        lampAt += (low - lampAt) * (seenOnce ? 1 - Math.exp(-dt * 12) : 1)
        seenOnce = true
        const k = quiet() ? 0 : clamp(speed / 5, 0, 1) * (b.ground ? 1 : 0)
        cam.position.set(eyeAt.x, eyeAt.y + lampAt + Math.abs(Math.sin(bob)) * 0.055 * k - 0.02 * k, eyeAt.z)
        cam.position.x += Math.cos(yaw) * Math.cos(bob) * 0.03 * k
        cam.position.z -= Math.sin(yaw) * Math.cos(bob) * 0.03 * k
        if (b.on) {
          // Lean back so the rope runs in front of the face
          cam.position.x += Math.sin(yaw) * 0.42
          cam.position.z += Math.cos(yaw) * 0.42
        }
        grips.forEach((g, i) => {
          g.visible = !!b.on && !live.pack
          const k = bob / Math.PI + i * 0.5,
            part = k - Math.floor(k)
          // One hand holds while the other reaches
          g.position.set(eyeAt.x + (i ? 0.025 : -0.025) * Math.cos(yaw), eyeAt.y + 1.42 + (b.vy > 0.3 ? 1 : -1) * (0.16 - Math.min(1, part * 1.6) * 0.32) * (Math.abs(b.vy) > 0.3 ? 1 : i ? 0.9 : -0.5), eyeAt.z)
          g.rotation.set(0, yaw + (i ? 0.25 : Math.PI * 2 - 0.25), 0)
          g.scale.set(i ? 1 : -1, 1, 1)
        })
        tilt *= Math.exp(-dt * 6)
        const roll = me.st === 'down' ? 0.42 : b.stun > 0 ? 0.35 : -w.steer * 0.012 * k
        cam.rotation.set(pitch - tilt, yaw, cam.rotation.z + (roll - cam.rotation.z) * Math.min(1, dt * 7), 'YXZ')
      }
      const fov = b.h < 0.95 && !dead ? 70 : b.h > 1.5 && speed > 4.4 ? 78 : 74
      cam.fov += (fov - cam.fov) * Math.min(1, dt * 5)
      cam.updateProjectionMatrix()
      cam.updateMatrixWorld()
      cam.getWorldDirection(dir)
      const focus = dead ? ghost : eyeAt

      // ---- stream the cave
      terrain.update(cam.position.x, cam.position.y, cam.position.z, dt)
      dressing.update(focus.y)
      const loads = new Map<number, number>()
      for (const o of v.a!) if (o.on) loads.set(o.on, 1)
      if (b.on) loads.set(b.on, 1)
      dressing.animate(dt, t, v.ropes!, dyn.broken, loads)
      if (!live.ready && terrain.ready(focus.x, focus.y, focus.z)) {
        live.ready = true
        live.tell()
      }

      // ---- friends
      const at2 = performance.now()
      const near: { p: T.Vector3; q: T.Quaternion; d: number }[] = []
      for (const [id, o] of figures) {
        if (id === w.id) continue
        const s = o.line.at(at2) as unknown as (Pose & { id: string }) | undefined
        if (!s) continue
        o.f.update(s, dt, t)
        o.f.root.visible = cam.position.distanceTo(o.f.root.position) < 60
        const move = o.f.root.position.distanceTo(o.old)
        o.old.copy(o.f.root.position)
        if (!s.air && !s.swim && s.st === 'up' && move < 1) {
          o.step += move
          if (o.step > (s.h < 1 ? 0.7 : 1.35)) {
            o.step = 0
            w.sfx(s.h < 1 ? 'caveScrape' : 'caveStep', o.old, { range: 26, gain: 0.8 })
          }
        }
        if (s.boom) w.fx.burst('sparks', s.x, s.y + 2.1, s.z, { n: 2, speed: 3 })
        if (s.lamp && s.st !== 'dead') {
          const p = new T.Vector3(),
            q = new T.Quaternion()
          o.f.lamp.getWorldPosition(p)
          o.f.lamp.getWorldQuaternion(q)
          near.push({ p, q, d: p.distanceTo(cam.position) })
        }
      }
      if (dead || me.st === 'dead') {
        const own = figure(w.id, me.i)
        own.f.root.visible = dead
        own.f.update({ x: me.b.x, y: me.b.y, z: me.b.z, yaw: me.b.yaw, pitch: 0, h: 0.6, on: 0, swim: 0, air: 0, st: 'dead', stun: 0, lamp: 0, mask: 0, hand: 'hands', hits: 0, boom: 0 }, dt, t)
      } else if (figures.has(w.id)) figures.get(w.id)!.f.root.visible = false
      near.sort((a, c) => a.d - c.d)
      others.forEach((l, i) => {
        const o = near[i]
        l.intensity = o ? 46 * clamp(1.5 - o.d / 42, 0, 1) : 0
        if (!o) return
        l.position.copy(o.p)
        l.target.position.copy(o.p).add(look3.set(0, 0, 1).applyQuaternion(o.q))
        l.target.updateMatrixWorld()
      })

      // ---- own lamp, with a flicker when the air is bad
      const lit = me.lamp && !dead
      const nervous = shaking > 0 ? 0.72 + Math.sin(t * 47) * 0.28 : Math.sin(t * 0.7) > 0.997 ? 0.5 : 1
      // Eyes adapt: a wall right in front would burn out, a far one would vanish.
      if (lit) gazed += (clamp(cave.ray(cam.position.x, cam.position.y, cam.position.z, dir.x, dir.y, dir.z, 24), 0.4, 24) - gazed) * Math.min(1, dt * 5)
      lamp.intensity += ((lit ? 7 + 32 * clamp(gazed / 12, 0, 1) : 0) * nervous * (live.pack ? 0.07 : 1) - lamp.intensity) * Math.min(1, dt * 22)
      lamp.position.copy(cam.position).addScaledVector(up, 0.13)
      lamp.position.x += Math.cos(yaw) * 0.06
      lamp.position.z -= Math.sin(yaw) * 0.06
      look3.copy(dir)
      lamp.target.position.lerp(look3.multiplyScalar(4).add(cam.position), 1 - Math.exp(-dt * 16))
      lamp.target.updateMatrixWorld()
      halo.position.copy(cam.position)
      halo.intensity = dead ? 0.7 : lit ? 0.5 : 0.055
      day.intensity = 26 * clamp(1 - Math.abs(focus.y + 4) / 26, 0, 1)
      sun.visible = hole.visible = focus.y > -30

      // ---- other lights share four lamps
      if ((choose -= dt) <= 0) {
        choose = 0.2
        const list: { key: string; x: number; y: number; z: number; r: number; c: V; flicker: boolean; d: number }[] = []
        for (const l of dressing.lamps()) {
          const d = Math.hypot(l.x - focus.x, l.y - focus.y, l.z - focus.z)
          if (d < l.r + 12) list.push({ key: 'p' + l.id, ...l, d: d - l.r })
        }
        for (const [id, o] of loose)
          if (o.k === 'glow' || o.k === 'flare') {
            const row = v.things!.find((q) => q[0] === id),
              on = o.k === 'glow' || (row && row[7])
            if (on) list.push({ key: 't' + id, x: o.to.x, y: o.to.y + 0.25, z: o.to.z, r: o.k === 'glow' ? 7 : 17, c: o.k === 'glow' ? [0.16, 0.85, 0.2] : [3.4, 0.55, 0.28], flicker: o.k === 'flare', d: o.to.distanceTo(focus) - (o.k === 'glow' ? 8 : 20) })
          }
        list.sort((a, c) => a.d - c.d)
        const top = list.slice(0, pool.length)
        for (const p of pool) if (!top.some((o) => o.key === p.key)) p.key = ''
        for (const o of top) {
          const slot = pool.find((p) => p.key === o.key) ?? pool.find((p) => !p.key)!
          if (slot.key !== o.key) slot.l.intensity = 0
          slot.key = o.key
          slot.l.position.set(o.x, o.y, o.z)
          const power = Math.max(...o.c)
          slot.l.color.setRGB(o.c[0] / power, o.c[1] / power, o.c[2] / power)
          slot.l.distance = o.r * 1.5
          slot.want = power * o.r * 1.1
          slot.flicker = o.flicker
        }
      }
      for (const p of pool) p.l.intensity += ((p.key ? p.want * (p.flicker ? 0.82 + Math.sin(t * 13 + p.l.position.x) * 0.1 + Math.sin(t * 31) * 0.08 : 1) : 0) - p.l.intensity) * Math.min(1, dt * 12)

      // ---- things on the move
      for (const o of loose.values()) {
        const d = o.m.position.distanceTo(o.to)
        o.m.position.lerp(o.to, 1 - Math.exp(-dt * 18))
        if (d > 0.05) {
          o.m.rotation.x += dt * 7
          o.m.rotation.y += dt * 4
        }
        if (o.k === 'flare' && Math.random() < 0.6) w.fx.emit(o.m.position.x, o.m.position.y + 0.1, o.m.position.z, { sprite: 'glow', n: 2, color: [0xff5a30, 0xffb080], size: 0.06, life: 0.5, speed: 2.4, gravity: 4, add: 1, hdr: 5 })
        if (o.k === 'dynamite') w.fx.emit(o.m.position.x, o.m.position.y + 0.2, o.m.position.z, { sprite: 'spark', n: 2, color: 0xffc060, size: 0.04, life: 0.3, speed: 3, gravity: 6, add: 1, hdr: 5 })
      }
      beasts.update(v.mobs as never, v.swarms as never, cam.position, dt, t)

      // ---- what is in front of us
      if (me.st === 'up') {
        const info: Near = {
          cave, gone, moved: dyn.moved, broken: dyn.broken,
          ropes: new Map(v.ropes!.map(([i, s, m]) => [i, { tested: s > 0, bad: s === 2, mine: !!m }])),
          sound: new Set(v.sound!.map((s) => s[0])),
          others: v.a!, things: v.things!.map((q) => ({ id: q[0], k: q[1], item: q[2], n: q[3], x: q[4], y: q[5], z: q[6], v: 0, t: 0 }) as Thing),
          hand: live.hand, has: (i: Item) => me.bag.some((s) => s.k === i),
        }
        const next = look(info, { ...b, yaw, pitch, x: eyeAt.x, y: eyeAt.y, z: eyeAt.z })
        if (next?.id !== live.target?.id || next?.text !== live.target?.text) {
          live.target = next
          live.tell()
        }
      } else if (live.target) {
        live.target = undefined
        live.tell()
      }

      // ---- hands
      if (!sleeve) {
        const c = new T.Color(suits[me.i % suits.length])
        sleeve = new T.Mesh(
          sculpt([
            { s: 'tube', c: c.getHex(), at: [0, -0.33, 0], size: [0.115, 0.44, 0.115] },
            { s: 'tube', c: 0x24282c, at: [0, -0.1, 0], size: [0.125, 0.06, 0.125] },
            { s: 'orb', c: 0x33383d, at: [0, -0.01, 0.005], size: [0.085, 0.115, 0.09] },
            ...[0, 1, 2, 3].map((k) => ({ s: 'orb' as const, c: 0x2b3034, at: [-0.03, 0.035 - k * 0.027, 0.03] as V, size: [0.075, 0.03, 0.05] as V })),
            { s: 'orb', c: 0x2b3034, at: [0.035, 0.02, 0.025], size: [0.035, 0.08, 0.04], turn: [0, 0, 0.5] },
          ]),
          close,
        )
        sleeve.scale.setScalar(0.86)
        sleeve.rotation.set(0.95, 0.12, 0.12)
        arm.add(sleeve)
      }
      const shownHand: Hand = me.boom ? 'dynamite' : act === 'battery' ? 'battery' : live.hand
      if (shownHand !== shown) {
        raise = 1
        shown = shownHand
        tool.geometry = tools(shownHand)
      }
      raise = Math.max(0, raise - dt * 5)
      cooldown = Math.max(0, cooldown - dt)
      swing += dt
      const strikes = live.hand === 'pick' || live.hand === 'knife' || live.hand === 'hands'
      if (free && me.st === 'up' && !b.stun && w.key('Mouse0') && strikes && !cooldown && !me.boom) {
        cooldown = live.hand === 'pick' ? 0.62 : live.hand === 'knife' ? 0.42 : 0.5
        swing = 0
        w.audio.play('swipe', { gain: 0.35, rate: live.hand === 'pick' ? 0.8 : 1.2 })
      }
      const q = swing / (live.hand === 'pick' ? 0.5 : 0.34),
        lift = q < 0.3 ? q / 0.3 : 0,
        chop = q >= 0.3 && q < 1 ? Math.sin(((q - 0.3) / 0.7) * Math.PI) : 0
      const work = act && act !== 'helped' ? Math.sin(t * 11) : 0
      sway.x += (clamp(-w.steer * 0.01, -0.02, 0.02) - sway.x) * Math.min(1, dt * 6)
      hand.visible = me.st === 'up' && !live.pack && !dead && !(b.on && !me.boom)
      const walkSway = quiet() ? 0 : clamp(speed / 5, 0, 1)
      hand.position.set(0.27 + sway.x + Math.cos(bob) * 0.012 * walkSway, -0.25 - raise * 0.3 - Math.abs(Math.sin(bob)) * 0.016 * walkSway + work * 0.018 + (me.boom ? 0.07 : 0), -0.5 - chop * 0.16)
      const grip = live.hand === 'pick' ? 0.28 : live.hand === 'knife' ? 0.7 : 0.1
      hand.rotation.set(grip * -0.4 + lift * 0.75 - chop * 1.15 + work * 0.08, 0.2 - chop * 0.25, 0.08 + chop * 0.35)
      tool.rotation.set(live.hand === 'knife' ? -0.9 : 0, live.hand === 'pick' ? 1.25 : -0.5, 0)
      if (me.boom) {
        corner.set(0.02, 0.33, 0).applyMatrix4(tool.matrixWorld)
        w.fx.emit(corner.x, corner.y, corner.z, { sprite: 'spark', n: 3, color: [0xffe08a, 0xff9040], size: 0.012, life: 0.25, speed: 1.4, gravity: 3, add: 1, hdr: 5 })
        if ((boomAt -= dt) <= 0) {
          boomAt = 0.95
          w.audio.play('caveFuse', { gain: 0.8 })
        }
      }
      spread(v, dt, t)

      // ---- air, water and fear
      const level = cave.water(cam.position.x, cam.position.y, cam.position.z),
        under = level !== undefined && cam.position.y < level
      const w3 = cave.where(focus.x, focus.y + 0.8, focus.z),
        biome = w3.room?.biome ?? w3.link?.biome ?? 'rock',
        gas = !!w3.room?.gas
      dry += ((under ? 0 : 1) - dry) * Math.min(1, dt * 12)
      const fog = w.scene.fog as T.Fog,
        tone = under ? 0x03191f : gas ? 0x0a0c04 : biome === 'ice' ? 0x040b11 : biome === 'mine' ? 0x0a0705 : 0x060606
      look3.set(((tone >> 16) & 255) / 255, ((tone >> 8) & 255) / 255, (tone & 255) / 255)
      const glowFog = !terrain.ready(focus.x, focus.y, focus.z) ? 0 : lit || under ? 1 : 0.35
      fog.color.r += (look3.x * glowFog - fog.color.r) * Math.min(1, dt * 3)
      fog.color.g += (look3.y * glowFog - fog.color.g) * Math.min(1, dt * 3)
      fog.color.b += (look3.z * glowFog - fog.color.b) * Math.min(1, dt * 3)
      fog.near = under ? 0.2 : 2
      fog.far += ((under ? 12 : gas ? 20 : 46) - fog.far) * Math.min(1, dt * 4)
      ;(w.scene.background as T.Color).copy(fog.color)
      const weak = me.st === 'down' ? 1 : clamp(1 - me.hp / 45, 0, 1),
        choke = dead ? 0 : clamp(0.62 - (me.mask ? 1 : me.air), 0, 0.5) * 1.6 + clamp(1 - me.breath / 9, 0, 1) * 0.7
      w.look.hurt = Math.max(0, w.look.hurt - dt * 1.7, weak * 0.28 * (0.75 + Math.sin(t * 4.5) * 0.25))
      w.look.vignette = 0.42 + choke * 0.5 + weak * 0.2 + (me.mask && !dead ? 0.16 : 0) + (live.pack ? 0.1 : 0)
      w.look.saturation = 1.04 - weak * 0.5 - choke * 0.4 - grief * 0.5
      w.look.aberration = quiet() ? 0 : clamp(choke * 0.7 + (under ? 0.25 : 0), 0, 1)
      w.look.fade = live.ready ? Math.max(0, w.look.fade - dt * 0.6) : 1
      grief = Math.max(0, grief - dt * 0.25)
      if (shaking > 0) {
        shaking -= dt
        w.shake(dt * (2.1 + force * 2.4))
        if (Math.random() < dt * 26) {
          const a = Math.random() * 6.28,
            d = Math.random() * 7,
            x = focus.x + Math.cos(a) * d,
            z = focus.z + Math.sin(a) * d,
            h = cave.ray(x, focus.y + 1, z, 0, 1, 0, 24)
          if (h < 24 && h > 0.3) w.fx.emit(x, focus.y + 1 + h - 0.1, z, { sprite: 'smoke', n: 2, color: 0x857868, size: 0.22, grow: 3.4, life: 1.9, speed: 0.4, gravity: 2.2, alpha: 0.32 })
        }
      }
      // Specks drift with the draught, and the draught goes down.
      if (lit && !under && (motes -= dt) <= 0) {
        motes = 0.045
        const way = w3.room && cave.strata[w3.room.s]?.links.concat(cave.strata[w3.room.s + 1]?.links ?? []).find((l) => l.from === w3.room!.id && !cave.rooms.get(l.to)?.side && !l.alt)
        const p = way?.path[1]
        const g: V = p ? [p[0] - focus.x, p[1] - focus.y, p[2] - focus.z] : [0, -0.2, 0]
        const d = 1.2 + Math.random() * 6,
          s = d * 0.5
        w.fx.emit(cam.position.x + dir.x * d + (Math.random() - 0.5) * s, cam.position.y + dir.y * d + (Math.random() - 0.5) * s, cam.position.z + dir.z * d + (Math.random() - 0.5) * s, {
          sprite: 'glow', n: 1, color: biome === 'ice' ? 0xcfeaff : 0xffe6c0, size: 0.011, grow: 0.6, life: 2.6, speed: 0.55, dir: g, spread: 0.45, gravity: 0, alpha: 0.5, add: 1, hdr: 0.7,
        })
      }
      if (under && Math.random() < dt * 5) w.fx.emit(cam.position.x + dir.x * 0.4, cam.position.y - 0.2, cam.position.z + dir.z * 0.4, { sprite: 'ring', n: 2, color: 0xbfe9f0, size: 0.009, life: 1.6, speed: 0.5, gravity: -2.4, alpha: 0.6 })
      if (Math.random() < dt * 9) dressing.mist((x, y, z) => Math.hypot(x - focus.x, z - focus.z) < 30 && w.fx.burst('foam', x, y + 0.1, z, { n: 2, size: 0.55, area: 1.3, alpha: 0.07, life: 1.8 }))
      ears.update({ v, body: b, focus, under, lit, biome, room: w3.room, link: w3.link, shaking, water: dressing.waters(focus.x, focus.y, focus.z), choke, weak, dead }, dt, t)
    }
  }
}
const up = new T.Vector3(0, 1, 0)
export { body }
