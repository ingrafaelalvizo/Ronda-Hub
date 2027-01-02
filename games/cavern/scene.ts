import * as T from 'three'
import type { Frame, World } from '../common/stage'
import { clamp } from '../common/net'
import { Predictor, Timeline } from '../common/predict'
import { Beasts, Body as Figure, tools, worn, type Pose } from './beings'
import { Cave, type V } from './cave'
import { B, itemIds, items, mineralIds, sights, type Hand, type Item, type Mineral } from './data'
import { Dressing } from './dressing'
import { look, type Near, type Thing } from './focus'
import { Climb, Hands } from './hands'
import { handy, type Live } from './live'
import { rock, suits } from './models'
import { cookie, flicker, Glare, shareLamps } from './light'
import { clock, mirror, rockMaterial, stirs, Terrain } from './rock'
import { sculpture, surface } from './sculpted'
import type { View } from './sim'
import { Ears } from './sound'
import { body, step, type Body, type Dyn, type Move } from './walk'

const tick = 1 / 60
const busy = ['mine', 'check', 'battery']
// What the caver can hold right now: bare hands and whatever hangs on the belt.
export const holdable = (v: View, live: Live): Hand[] => [
  ...live.belt.filter((k): k is Item => !!k && handy(k) && !!v.me?.bag.some((s) => s.k === k)),
  'hands',
]

// Waxed cotton with mud on it, for the things in the pack.
const canvas = () => {
  const c = document.createElement('canvas'),
    n = 512
  c.width = c.height = n
  const g = c.getContext('2d')!,
    d = g.createImageData(n, n)
  const soft = (x: number, y: number) =>
    Math.sin(x * 0.011 + Math.sin(y * 0.017) * 2) * 0.5 +
    Math.sin(y * 0.021 + Math.sin(x * 0.013 + 2) * 1.7) * 0.5
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const thread = ((x + y) % 4 < 2 ? 1 : 0.86) * (0.9 + Math.random() * 0.2),
        mud = clamp(soft(x, y) * 0.8 + soft(x * 3.1, y * 3.3) * 0.5 - 0.25, 0, 1),
        hem = Math.min(x, y, n - 1 - x, n - 1 - y),
        k = thread * (hem < 11 ? 0.78 : 1) * (hem === 11 ? 0.55 : 1),
        i = (y * n + x) * 4
      d.data[i] = (92 - mud * 30) * k
      d.data[i + 1] = (88 - mud * 36) * k
      d.data[i + 2] = (66 - mud * 34) * k
      d.data[i + 3] = 255
    }
  g.putImageData(d, 0, 0)
  const t = new T.CanvasTexture(c)
  t.colorSpace = T.SRGBColorSpace
  t.anisotropy = 4
  return t
}
export function build(live: Live) {
  return (w: World): Frame => {
    const view = () => w.props.state as View
    shareLamps(w.controller.signal)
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
    Object.assign(w.look, {
      shafts: 0,
      vignette: 0.42,
      bloom: 0.9,
      threshold: 0.85,
      exposure: 1.25,
      saturation: 1.04,
      contrast: 1.07,
      grain: 0.03,
      aoFar: 24,
      ao: 0.7,
    })
    const paintwork = surface({ wet: 0.3 })
    const terrain = new Terrain(w.scene, cave)
    const dressing = new Dressing(w, cave, paintwork)
    const beasts = new Beasts(w, cave, paintwork)
    w.controller.signal.addEventListener('abort', () => {
      terrain.dispose()
      ears.dispose()
    })

    // ---------------------------------------------------------- light
    const disc = cookie(),
      glare = new Glare(w.scene)
    w.controller.signal.addEventListener('abort', () => {
      disc.dispose()
      glare.dispose()
    })
    const lamp = new T.SpotLight(0xfff7ec, 0, 60, 0.9, 0.35, 1.15)
    lamp.map = disc
    lamp.castShadow = true
    lamp.shadow.mapSize.set(1024, 1024)
    lamp.shadow.camera.near = 0.15
    lamp.shadow.bias = -0.0008
    lamp.shadow.normalBias = 0.022
    lamp.shadow.radius = 2
    // The wall in front throws light back into the room.
    const halo = new T.PointLight(0xffe9cc, 0, 7, 1.8),
      bounce = new T.PointLight(0xffe2bd, 0, 16, 1.25)
    w.scene.add(lamp, lamp.target, halo, bounce)
    let power = 1,
      haze = 0,
      nearFriend = 0
    const others = [0, 1].map((i) => {
      const l = new T.SpotLight(0xffecd0, 0, 34, 0.85, 0.5, 1.35)
      if (!i) {
        l.map = disc
        l.castShadow = true
        l.shadow.mapSize.set(1024, 1024)
        l.shadow.camera.near = 0.2
        l.shadow.bias = -0.001
        l.shadow.normalBias = 0.03
        l.shadow.autoUpdate = false
        // The map has to exist before the first draw
        l.shadow.needsUpdate = true
      }
      w.scene.add(l, l.target)
      return l
    })
    const pool = [0, 1, 2, 3].map(() => {
      const l = new T.PointLight(0xffffff, 0, 10, 1.7)
      w.scene.add(l)
      return { l, key: '', want: 0, flicker: false }
    })
    const day = new T.PointLight(0xa9c0dc, 0, 24, 1.3)
    day.position.set(2, -1.5, 1)
    const sky = new T.SpotLight(0xdde6f5, 0, 26, 0.3, 0.9, 0.6)
    sky.position.set(2, 7.4, 1)
    sky.target.position.set(1.6, -10, 0.7)
    w.scene.add(day, sky, sky.target)
    const beam = new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      side: T.DoubleSide,
      uniforms: { color: { value: new T.Color(0xffe8c4) }, power: { value: 0.16 } },
      vertexShader:
        'varying float v; varying vec3 n, e; void main(){ v = uv.y; vec4 p = modelViewMatrix * vec4(position, 1.); n = normalize(normalMatrix * normal); e = normalize(-p.xyz); gl_Position = projectionMatrix * p; }',
      fragmentShader:
        'uniform vec3 color; uniform float power; varying float v; varying vec3 n, e; void main(){ float k = pow(clamp(v, 0., 1.), 2.2) * pow(clamp(abs(dot(normalize(n + 1e-5), e)), 1e-4, 1.), 1.6) * power; gl_FragColor = vec4(color * k, k); }',
    })
    // The last daylight falls through the hole above the first chamber.
    const sun = new T.Mesh(new T.CylinderGeometry(1.5, 3.3, 18, 40, 1, true), beam.clone())
    const sunlight = sun.material as T.ShaderMaterial
    sunlight.uniforms.color.value = new T.Color(0xc4dbff)
    sunlight.uniforms.power.value = 0.13
    sunlight.uniforms.clock = clock
    // Mist turns slowly in the shaft
    sunlight.vertexShader = sunlight.vertexShader
      .replace('varying float v;', 'varying float v; varying vec3 o;')
      .replace('v = uv.y;', 'v = uv.y; o = position;')
    sunlight.fragmentShader = sunlight.fragmentShader
      .replace(
        'uniform vec3 color;',
        'uniform vec3 color; uniform float clock; varying vec3 o; float s3(vec3 p){ return sin(p.x + sin(p.y * .7 + clock * .11)) * sin(p.y * .6 - clock * .07 + sin(p.z)) * sin(p.z + p.x * .5); }',
      )
      .replace('vec4(color * k, k)', 'vec4(color * k, 1.)')
      .replace(
        'pow(clamp(v, 0., 1.), 2.2)',
        '(.3 + .7 * v) * smoothstep(0., .3, v) * (.8 + .35 * s3(o * 1.3) + .2 * s3(o * 3.1 + 4.))',
      )
    sun.position.set(1.8, -1.1, 0.85)
    const hole = new T.Mesh(
      new T.CircleGeometry(2.3, 24),
      new T.MeshBasicMaterial({ color: new T.Color(2.2, 3, 4.2) }),
    )
    hole.rotation.x = Math.PI / 2
    hole.position.set(2, 7.9, 1)
    w.scene.add(sun, hole)

    // ---------------------------------------------------------- movement
    const dyn: Dyn = { broken: new Set(), moved: new Set(), ropes: new Set() }
    const gone = new Set<number>()
    let act = ''
    const slow = (m: Move): Move =>
      act && !busy.includes(act) ? { ...m, mx: m.mx * 0.15, my: m.my * 0.15, b: m.b & ~(B.jump | B.run) } : m
    const predictor = new Predictor<Body, Move>(
      (s, m, dt) => step(s, slow(m), dt, cave, dyn, view().me?.st !== 'up'),
      (s) => ({ ...s }),
      tick,
    )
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
    if (import.meta.env?.DEV)
      Object.assign(window, { __aim: (y: number, p: number) => ([yaw, pitch] = [y, p]), __ears: ears })
    live.lock = () => {
      if (live.over) return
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
      ears.play('zip', undefined, { rate: open ? 1.05 : 0.9 })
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
        if (live.locked && live.over) document.exitPointerLock()
        live.tell()
      },
      { signal: w.controller.signal },
    )
    let asked = -1e9,
      before2: Hand = 'hands'
    const hold = (h: Hand) => {
      if (h === live.hand) return
      before2 = live.hand
      live.hand = h
      asked = performance.now()
      w.send({ type: 'hand', key: h })
      ears.play(h === 'rope' ? 'clip' : h === 'pick' ? 'tap' : 'rustle', undefined, { gain: 0.6 })
      live.tell()
    }
    w.onKey = (k) => {
      const v = view()
      if (v.me?.st === 'dead') {
        if (k === 'Mouse0' || k === 'Space' || k === 'KeyD') follow(1)
        if (k === 'Mouse2' || k === 'KeyA') follow(-1)
        return
      }
      const n = k.startsWith('Digit') ? +k.slice(5) : 0
      if (live.pack && n && (itemIds as string[]).includes(live.hover)) {
        live.hang(live.hover as Item, n - 1)
        ears.play('clip', undefined, { gain: 0.6 })
      }
      if (live.menu || live.pack) return
      const list = holdable(v, live),
        slot = live.belt[n - 1]
      if (slot && v.me?.bag.some((s) => s.k === slot)) {
        // The same key puts the tool away again
        if (handy(slot)) hold(live.hand === slot ? 'hands' : slot)
        else if (slot === 'battery' || slot === 'mask') w.send({ type: slot })
        else w.send({ type: 'use', key: slot })
      }
      if (k === 'KeyH') hold(live.hand === 'hands' ? (before2 === 'hands' ? list[0] : before2) : 'hands')
      if (k === 'KeyF') {
        w.send({ type: 'lamp' })
        ears.play('click')
        hands.do('lamp')
      }
      if (k === 'KeyR') w.send({ type: 'battery' })
      if (k === 'KeyX') {
        w.send({ type: 'mask' })
        if (v.me?.bag.some((s) => s.k === 'mask')) hands.do('mask')
      }
      if (k === 'KeyG') {
        w.send({ type: 'mark' })
        hands.do('mark')
      }
      if (k === 'KeyV') w.send({ type: 'shout' })
      if (k === 'KeyQ') hold(list[(list.indexOf(live.hand) + 1) % list.length])
      if (k === 'KeyC' || k === 'ControlLeft') crouch = true
    }
    w.onUp = (k) => {
      if (k === 'KeyC' || k === 'ControlLeft') crouch = false
    }
    w.onWheel = (d) => {
      const list = holdable(view(), live)
      if (!live.pack && !live.menu && view().me?.st === 'up')
        hold(list[(list.indexOf(live.hand) + (d > 0 ? 1 : -1) + list.length) % list.length])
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
    const figures = new Map<
      string,
      {
        f: Figure
        line: Timeline<Record<string, unknown>>
        hits: number
        step: number
        old: T.Vector3
        gaze: number
        look: number
        power: number
      }
    >()
    const figure = (id: string, i: number) => {
      let o = figures.get(id)
      if (!o) {
        const f = new Figure(i, paintwork, beam)
        w.scene.add(f.root)
        figures.set(
          id,
          (o = {
            f,
            line: new Timeline(110),
            hits: 0,
            step: 0,
            old: new T.Vector3(),
            gaze: 3,
            power: 0.4,
            look: Math.random() * 0.3,
          }),
        )
      }
      return o
    }
    const loose = new Map<number, { m: T.Mesh; to: T.Vector3; k: string }>()
    const ore = (m: string) => sculpture(m === 'relic' ? 'prop/relic' : 'ore/' + m)
    const stone = rock('boulder0', 1),
      rubble = rockMaterial({ hue: 0.42 })

    // ---------------------------------------------------------- hands
    const hands = new Hands(suits[(view().me?.i ?? 0) % suits.length]),
      climb = new Climb(w.scene, hands.material)
    w.camera.add(hands.root)
    w.controller.signal.addEventListener('abort', () => hands.dispose())
    let swing = 9,
      bob = 0,
      stride = 0,
      cooldown = 0

    // ---------------------------------------------------------- the mat with everything in the pack
    const mat = new T.Group()
    mat.visible = false
    w.camera.add(mat)
    mat.position.set(0, 0.01, -0.98)
    mat.rotation.x = -0.22
    const blanket = new T.Mesh(
      new T.PlaneGeometry(1.66, 1.06, 60, 40),
      new T.MeshStandardMaterial({ map: canvas(), roughness: 0.92 }),
    )
    {
      const p = blanket.geometry.getAttribute('position')
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i),
          y = p.getY(i),
          fold = Math.abs(Math.sin(x * 3.8 + 0.5)) ** 9
        p.setZ(
          i,
          Math.sin(x * 9 + y * 3) * 0.007 +
            Math.sin(y * 13 + x * 4) * 0.006 +
            Math.sin(x * 31 - y * 23) * 0.0016 +
            fold * 0.012 -
            0.035,
        )
        // The edge is not cut straight
        if (Math.abs(x) > 0.82) p.setX(i, x + Math.sin(y * 17) * 0.012)
        if (Math.abs(y) > 0.52) p.setY(i, y + Math.sin(x * 13) * 0.01)
      }
      blanket.geometry.computeVertexNormals()
    }
    mat.add(blanket)
    const candle = new T.PointLight(0xffd9a8, 0, 3.2, 1.5)
    const wick = new T.Vector3(-0.25, 0.3, 0.62).applyEuler(mat.rotation).add(mat.position)
    // Always part of the scene. A changing number of lights would rebuild every shader.
    w.scene.add(candle)
    let flash = 0
    const laid = new Map<string, { m: T.Mesh; k: number; mid: T.Vector3 }>()
    // How things lie on the blanket
    const rest: Record<string, V> = {
      pick: [0, 1.57, 0.42],
      knife: [0, 0.25, 0.3],
      mask: [-0.35, Math.PI, 0],
      filter: [1.1, 0, 0.2],
      flare: [0, 0, 0.35],
      glow: [0, 0, -0.35],
      battery: [0, 0.2, 0.25],
      dynamite: [0, 0, 0.18],
      tank: [0, 0.4, 0.2],
    }
    const lay = (key: string, g: T.BufferGeometry) => {
      const m = new T.Mesh(g, paintwork),
        box = new T.Box3(),
        size = new T.Vector3()
      m.rotation.set(...(rest[key] ?? ([0.1, 0.25, 0.08] as V)))
      m.updateMatrixWorld()
      box.setFromObject(m, true).getSize(size)
      const o = {
        m,
        k: Math.min(0.185 / size.x, 0.235 / size.y, key in items ? 1.5 : 0.9),
        mid: box.getCenter(new T.Vector3()),
      }
      m.scale.setScalar(0.001)
      mat.add(m)
      laid.set(key, o)
      return o
    }
    const corner = new T.Vector3()
    const spread = (v: View, dt: number, t: number) => {
      mat.visible = live.pack
      const wide = w.camera.aspect
      mat.scale.setScalar(clamp(wide / 1.75, 0.3, 1))
      mat.position.x = wide > 1.9 ? 0 : wide > 1 ? -0.13 : 0
      // One light is both the candle and the flash of a camera
      if (live.pack) {
        candle.position.copy(wick).applyMatrix4(w.camera.matrixWorld)
        candle.distance = 3.2
        candle.intensity = 0.95 + Math.sin(t * 9) * 0.05
      } else {
        candle.distance = 26
        candle.intensity = flash * 190
      }
      flash = Math.max(0, flash - dt * 5.5)
      if (!live.pack || !v.me) return
      const list: { key: string; g: () => T.BufferGeometry }[] = []
      for (const k of itemIds) if (v.me.bag.some((s) => s.k === k)) list.push({ key: k, g: () => tools(k) })
      for (const m of mineralIds) if (v.me.ore[m]) list.push({ key: m, g: () => ore(m) })
      const keys = new Set(list.map((l) => l.key))
      for (const [k, o] of laid) {
        o.m.visible = keys.has(k)
        if (!keys.has(k)) live.spots.delete(k)
      }
      const cols = 7
      list.forEach((l, i) => {
        const o = laid.get(l.key) ?? lay(l.key, l.g()),
          { m } = o,
          x = -0.66 + (i % cols) * 0.22,
          y = 0.29 - Math.floor(i / cols) * 0.28,
          on = live.hover === l.key,
          s = m.scale.x + (o.k * (on ? 1.2 : 1) - m.scale.x) * Math.min(1, dt * 14),
          turn = rest[l.key]?.[1] ?? 0.25
        m.scale.setScalar(s)
        m.position.set(x - o.mid.x * s, y - o.mid.y * s, 0.035 + (on ? 0.05 : 0) - o.mid.z * s)
        m.rotation.y = turn + (on ? Math.sin(t * 2) * 0.35 : 0)
        mat.localToWorld(corner.set(x, y, 0.03)).project(w.camera)
        live.spots.set(l.key, {
          x: (corner.x * 0.5 + 0.5) * w.canvas.clientWidth,
          y: (0.5 - corner.y * 0.5) * w.canvas.clientHeight,
          s: 1,
          show: true,
        })
      })
    }

    // ---------------------------------------------------------- news from the server
    const at = (e: { x: number; y: number; z: number }) => ({ x: e.x, y: e.y, z: e.z })
    const quiet = () => w.props.reducedMotion
    const shards = (x: number, y: number, z: number, n: number, size: number) =>
      w.fx.emit(x, y, z, {
        sprite: 'chip',
        n,
        color: [0xd8f0fa, 0x9ccbe0, 0xf4fbff],
        size,
        life: 1.1,
        speed: 2.6,
        gravity: 9,
        area: size * 3,
      })
    let shaking = 0,
      force = 0,
      grief = 0
    const off = w.props.subscribe((e) => {
      const me = w.props.me.id
      if (!e || typeof e !== 'object') return
      const p = e.x !== undefined ? at(e) : undefined
      switch (e.type) {
        case 'chip': {
          // The sound waits for the pickaxe to come down
          const wait =
            Math.hypot(e.x - now.x, e.y - now.y - 1, e.z - now.z) < 3 ? clamp(0.25 - swing, 0, 0.25) : 0
          ears.play('pick', p, { delay: wait })
          if (e.n >= e.of) ears.play('gem', p, { delay: wait })
          window.setTimeout(() => {
            w.fx.burst('sparks', e.x, e.y, e.z, { n: 9, speed: 4 })
            w.fx.emit(e.x, e.y, e.z, {
              sprite: 'chip',
              n: 7,
              color: [0x8a7a66, 0x5b5148],
              size: 0.05,
              life: 0.7,
              speed: 3,
              gravity: 11,
            })
            if (e.n >= e.of) w.fx.burst('magic', e.x, e.y, e.z, { n: 22 })
            if (wait) w.shake(0.07)
          }, wait * 1000)
          break
        }
        case 'clink':
          ears.play(e.ice ? 'crack' : 'clink', p, { delay: clamp(0.25 - swing, 0, 0.25) })
          window.setTimeout(
            () =>
              e.ice ? shards(e.x, e.y, e.z, 9, 0.1) : w.fx.burst('sparks', e.x, e.y, e.z, { n: 5, speed: 3 }),
            clamp(0.25 - swing, 0, 0.25) * 1000,
          )
          break
        case 'crack':
          // Every step adds to it. The higher the note, the closer the end
          ears.play('crack', p, { gain: 0.7 + e.p * 0.7, rate: 0.86 + e.p * 0.3, range: 50 })
          if (e.p > 0.45) ears.play('split', p, { gain: e.p * 0.5, delay: 0.12, range: 70 })
          shards(e.x, e.y + 0.05, e.z, 4 + Math.round(e.p * 8), 0.05)
          if (Math.hypot(e.x - now.x, e.y - now.y, e.z - now.z) < 6) {
            live.ice = { k: e.p, at: performance.now() }
            w.shake(0.05 + e.p * 0.16)
            live.tell()
          }
          break
        case 'ice': {
          const lake = cave.sheets.get(e.id)?.kind === 'lake',
            d = Math.hypot(e.x - now.x, e.y - now.y, e.z - now.z)
          ears.play('split', p, { gain: 1.6, range: 140 })
          ears.play('crack', p, { gain: 1.4, rate: 0.7, delay: 0.05 })
          ears.play(lake ? 'splash' : 'rocks', p, { gain: 1.2, delay: 0.22 })
          for (let i = 0; i < 9; i++)
            shards(
              e.x + (Math.random() - 0.5) * e.r * 1.5,
              e.y + 0.1,
              e.z + (Math.random() - 0.5) * e.r * 1.5,
              8,
              0.07,
            )
          if (!lake)
            w.fx.emit(e.x, e.y, e.z, {
              sprite: 'smoke',
              n: 34,
              color: 0xb9c8d2,
              size: 0.34,
              grow: 3.4,
              life: 2.4,
              speed: 1.3,
              gravity: 1.2,
              alpha: 0.1,
              area: e.r,
            })
          live.ice = { k: 0, at: -1e9 }
          if (d < e.r + 3) w.shake(0.75)
          break
        }
        case 'photo':
          ears.play('shutter', p)
          if (Math.hypot(e.x - now.x, e.y - now.y, e.z - now.z) < 5) hands.do('flash')
          if (!quiet()) {
            candle.position.set(e.x, e.y, e.z).lerp(look3.set(now.x, now.y + 1.4, now.z), 0.55)
            flash = 1
          }
          break
        case 'brushed':
          ears.play('brush', p)
          w.fx.emit(e.x, e.y, e.z, {
            sprite: 'smoke',
            n: 10,
            color: 0xa39682,
            size: 0.2,
            grow: 2.2,
            life: 1.4,
            speed: 0.5,
            gravity: 0.6,
            alpha: 0.3,
            area: 0.3,
          })
          break
        case 'groan':
          ears.play('groan', undefined, { gain: 0.9 })
          ears.play('rumble', undefined, { gain: 0.45, delay: 0.8 })
          break
        case 'sealed':
          ears.play('collapse', { x: now.x, y: e.y, z: now.z }, { gain: 1.3 })
          shaking = Math.max(shaking, clamp(3.2 - e.gap / 30, 0.8, 3))
          force = 0.55
          break
        case 'stab':
          ears.play('mud', p, { rate: 1.3, gain: 1.3 })
          w.fx.emit(e.x, e.y, e.z, {
            sprite: 'drop',
            n: 12,
            color: [0xa9c46a, 0x6f8a3a],
            size: 0.06,
            life: 0.7,
            speed: 4,
            gravity: 12,
          })
          break
        case 'squeal':
          ears.play('squeal', p, { rate: 1.1 / e.s })
          break
        case 'hiss':
          ears.play('hiss', p, { rate: 1.05 / Math.sqrt(e.s), gain: e.far ? 0.5 : 1.1 })
          break
        case 'chirp':
          ears.play('skitter', p, { rate: 1.5, range: 20, gain: 0.5 })
          break
        case 'bats':
          ears.play('bats', p)
          beasts.startle(e.x, e.y, e.z)
          break
        case 'swarm':
          ears.play('chitter', p, { range: 30, gain: 1.6 })
          break
        case 'creak':
          ears.play('creak', p, { gain: 0.8 + (e.loud ?? 0) * 0.6 })
          break
        case 'bridge':
        case 'snap':
          ears.play('snap', p)
          ears.play('tug', p, { range: 60 })
          break
        case 'snapped':
          ears.play('clink', p, { rate: 0.7 })
          break
        case 'dust': {
          const n = Math.ceil((e.t as number) * 8)
          for (let i = 0; i < n; i++)
            window.setTimeout(
              () =>
                w.fx.emit(e.x, e.y - 0.2, e.z, {
                  sprite: 'smoke',
                  n: 1,
                  color: 0x8d8071,
                  size: 0.14,
                  grow: 3,
                  life: 1.3,
                  speed: 0.5,
                  gravity: 1.6,
                  alpha: 0.4,
                  area: 0.2,
                }),
              i * 110,
            )
          w.fx.emit(e.x, e.y - 0.2, e.z, {
            sprite: 'chip',
            n: 6,
            color: 0x8d8071,
            size: 0.035,
            life: 1.6,
            speed: 0.4,
            gravity: 9,
            area: 0.25,
          })
          ears.play('pebble', p, { gain: 0.8 })
          break
        }
        case 'knock':
          if (e.k === 'rock') {
            ears.play('rocks', p)
            w.fx.burst('dust', e.x, e.y, e.z, { n: 10, size: 0.35 })
          } else ears.play('clink', p, { gain: 0.5, rate: 1.3 })
          break
        case 'bonk':
          ears.play('thump', p, { gain: 1.3 })
          if (e.who === me) w.shake(0.7)
          break
        case 'land':
          if (e.who !== me) ears.play(e.v > 9 ? 'thump' : 'rock', p)
          break
        case 'trip':
          ears.play('thump', p, { gain: 0.8 })
          break
        case 'bite':
          ears.play('bones', p, { rate: 0.8 })
          ears.play('hiss', p, { rate: 1.3, gain: 0.6 })
          if (e.who === me) w.shake(0.55)
          break
        case 'rumble':
          live.quakeAt = performance.now() + 2600
          force = e.p
          ears.play('rumble', undefined, { gain: 0.7 + e.p * 0.3 })
          live.tell()
          break
        case 'quake':
          shaking = e.t
          force = e.p
          ears.play('quake', undefined, { gain: 0.7 + e.p * 0.35 })
          break
        case 'blast':
          ears.blast(e)
          w.fx.burst('flash', e.x, e.y, e.z, { size: 7, life: 0.2 })
          w.fx.burst('fire', e.x, e.y, e.z, { n: 40, size: 1.5, speed: 7, spread: 1 })
          w.fx.burst('smoke', e.x, e.y, e.z, { n: 26, size: 1.8, speed: 4, spread: 1, life: 3.5 })
          w.fx.emit(e.x, e.y, e.z, {
            sprite: 'chip',
            n: 50,
            color: [0x6e6255, 0x40382f],
            size: 0.14,
            life: 1.8,
            speed: 13,
            gravity: 13,
          })
          w.shake(clamp(1.3 - Math.hypot(e.x - now.x, e.y - now.y, e.z - now.z) / 30, 0, 1))
          break
        case 'fuse':
          ears.play('ignite', p, { gain: 0.8 })
          break
        case 'throw':
          w.sfx('swipe', p, { gain: 0.6, range: 20 })
          if (
            Math.hypot(e.x - now.x, e.y - now.y, e.z - now.z) < 1 &&
            (live.hand === e.k || e.k === 'dynamite')
          )
            hands.do('throw')
          break
        case 'bones':
          ears.play('bones', p)
          w.fx.burst('dust', e.x, e.y, e.z, { n: 9, size: 0.3 })
          break
        case 'rope':
          ears.play('tug', p)
          ears.play('clip', p, { delay: 0.35 })
          break
        case 'start':
          ears.play('rustle', p, { range: 14 })
          break
        case 'tested':
          ears.play(e.ok ? 'clip' : 'tap', p)
          if (!e.ok) ears.play('creak', p, { gain: 0.5, range: 18 })
          break
        case 'chalk':
          ears.play('chalk', p)
          break
        case 'lamp':
          w.sfx('glass', p, { gain: 0.8 })
          w.fx.burst('sparks', e.x, e.y + 1.5, e.z, { n: 14 })
          break
        case 'light':
          ears.play('click', p)
          break
        case 'shout':
          ears.shout(e, e.who)
          break
        case 'down':
        case 'dead':
          ears.play('hurt', p, { range: 90, gain: 1.2, rate: e.type === 'dead' ? 0.78 : 1 })
          ears.play('thump', p, { delay: 0.25 })
          if (e.type === 'dead') grief = 1
          break
        case 'saved':
          ears.play('gasp', p)
          ears.play('rustle', p, { delay: 0.5 })
          break
        case 'hurt':
          ears.play('hurt', undefined, { gain: clamp(e.n / 25, 0.3, 1) })
          w.look.hurt = clamp(0.25 + e.n / 45, 0, 1)
          w.shake(clamp(e.n / 60, 0.05, 0.6))
          break
        case 'got':
          ears.play(e.v ? 'gem' : 'rustle', undefined, { gain: 0.5, rate: 1.2 })
          ears.play('zip', undefined, { gain: 0.5, delay: 0.2 })
          break
        case 'found':
          ears.play('rustle')
          break
        case 'find':
          ears.play('chalk', undefined, { gain: 0.9 })
          break
        case 'ate':
          hands.do('eat')
          ears.play('rustle')
          break
        case 'healed':
          ears.play('rustle')
          ears.play('exhale', undefined, { gain: 0.5, delay: 0.5 })
          break
        case 'gasp':
          ears.play('gasp')
          break
        case 'page':
          w.audio.play('paper')
      }
    })
    w.controller.signal.addEventListener('abort', off)

    // ---------------------------------------------------------- state
    let chalk: Parameters<typeof dressing.chalk>[0] = [],
      suit = -1
    // Where the way up used to be
    const heap = new T.Group()
    w.scene.add(heap)
    const pile = () => {
      for (const o of heap.children) (o as T.InstancedMesh).dispose()
      heap.clear()
      const frost = new T.Color(0.6, 0.86, 1.05)
      for (const { at, r, up } of cave.rubble) {
        const cold = cave.strata[cave.low].biome === 'ice',
          n = 30,
          o = new T.InstancedMesh(stone, rubble, n),
          q = new T.Quaternion(),
          m = new T.Matrix4(),
          c = new T.Color()
        for (let i = 0; i < n; i++) {
          const a = i * 2.4,
            d = Math.sqrt((i + 0.5) / n) * r * 1.05
          q.setFromEuler(new T.Euler(i * 1.7, i * 2.9, i))
          m.compose(
            new T.Vector3(
              at[0] + Math.cos(a) * d,
              at[1] + (up ? Math.sin(i * 7) * 0.4 : Math.sin(i * 3.1) * r * 0.8),
              at[2] + Math.sin(a) * d,
            ),
            q,
            new T.Vector3().setScalar(r * (0.4 + ((i * 37) % 10) / 20)),
          )
          o.setMatrixAt(i, m)
          c.setScalar(0.45 + ((i * 13) % 10) / 28)
          if (cold) c.multiply(frost)
          o.setColorAt(i, c)
        }
        o.castShadow = o.receiveShadow = true
        o.computeBoundingSphere()
        heap.add(o)
      }
    }
    const sync = (v: View) => {
      if (!v.me) return
      if (v.low! > cave.low) {
        cave.reach(v.me.b.y)
        const gate = cave.strata[v.low!].rooms[0]
        cave.forget(v.low!)
        terrain.forget(v.low!, gate.y - 4)
        pile()
      }
      if (suit !== v.me.i) hands.color(worn(suits[(suit = v.me.i) % suits.length], 0.8))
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
      if (v.me.hand !== live.hand && performance.now() - asked > 700) live.hand = v.me.hand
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
          const m = new T.Mesh(g, k === 'rock' ? rubble : paintwork)
          m.castShadow = true
          m.scale.setScalar(k === 'rock' ? n * 1.7 : k === 'ore' ? 0.5 : 1.15)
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
      chalk = v.marks!.map((k) => ({
        id: k[0],
        at: [k[1], k[2], k[3]] as V,
        n: [k[4], k[5], k[6]] as V,
        yaw: k[7],
        color: suits[k[8] % suits.length],
      }))
    }
    // Shaders compile in two goes: what stands around the start, then the rest while you already walk.
    const model = new Figure(0, paintwork, beam),
      tiny = (...list: T.Object3D[]) => {
        const g = new T.Group()
        g.add(...list)
        g.traverse((o) => {
          o.frustumCulled = false
          o.castShadow = o.receiveShadow = true
        })
        g.scale.setScalar(1e-4)
        g.position.set(0, 0, -1)
        return g
      },
      warm = tiny(
        ...dressing.samples(false),
        new T.Mesh(stone, terrain.material),
        new T.Mesh(new T.CylinderGeometry(1, 1, 1, 6, 1, true), beam),
        model.root,
      ),
      later = tiny(
        ...dressing.samples(true),
        new T.Mesh(blanket.geometry, blanket.material),
        new T.Mesh(stone, rubble),
      )
    dressing.reveal(false)
    w.camera.add(warm)
    w.hold = true
    let stage: 'start' | 'rest' | 'touch' | 'done' = 'start',
      touched = 0
    if (import.meta.env?.DEV)
      Object.assign(window, { __lab: { w, terrain, dressing, beasts, lamp, others, hands } })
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
      if (++frames === 2) void w.pipe.prepare(w.scene, w.camera, w.scene, 45_000).then(() => (w.hold = false))
      if (!w.hold && warm.parent && (drawn += 1) > 12) {
        warm.removeFromParent()
        model.dispose()
      }
      if (stage === 'start' && live.ready && !warm.parent) {
        stage = 'rest'
        void w.pipe.prepare(later, w.camera, w.scene, 45_000).then(() => {
          stage = 'touch'
          dressing.reveal(true)
          w.camera.add(later)
        })
      } else if (stage === 'touch' && (touched += 1) > 3) {
        stage = 'done'
        later.removeFromParent()
      }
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
          b:
            k(B.jump, 'Space') |
            k(B.run, 'ShiftLeft', 'ShiftRight') |
            (free && crouch ? B.low : 0) |
            k(B.use, 'KeyE') |
            k(B.hit, 'Mouse0') |
            k(B.test, 'KeyT'),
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
            if (hard > 5) ears.play('thump', undefined, { gain: clamp(hard / 13, 0.35, 1.2) })
            if (hard > 1.5) ears.step(mine, true, clamp(hard / 5, 0.5, 1.4))
            tilt = clamp(hard / 30, 0, 0.35)
            if (hard > 2) hands.do('land')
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
        bob += dt * (3.4 + speed * 1.75)
        if (Math.floor(bob / Math.PI) !== stride) {
          stride = Math.floor(bob / Math.PI)
          ears.step(b, true, clamp(0.35 + speed * 0.13, 0.4, 1))
          if (speed > 4)
            w.fx.emit(eyeAt.x, eyeAt.y + 0.05, eyeAt.z, {
              sprite: 'smoke',
              n: 1,
              color: 0x8d8071,
              size: 0.16,
              grow: 2.5,
              life: 0.8,
              speed: 0.4,
              alpha: 0.22,
            })
        }
      }
      if (b.on && Math.abs(b.vy) > 0.5) {
        bob += dt * 5
        if (Math.floor(bob / Math.PI) !== stride) {
          stride = Math.floor(bob / Math.PI)
          ears.play('climb')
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
        climb.update(false, 0, 0, 0, 0, 0, 0, cam)
        const gap = Math.min(2.8, cave.ray(ghost.x, ghost.y + 1, ghost.z, -dir.x, -dir.y, -dir.z, 2.8) - 0.25)
        look3
          .copy(ghost)
          .setY(ghost.y + 1.1)
          .addScaledVector(dir, -Math.max(0.4, gap))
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
        const line = b.on ? cave.drops.get(b.on) : undefined
        climb.update(
          !!b.on && !live.pack && !me.boom,
          line?.x ?? eyeAt.x,
          eyeAt.y + 1.4,
          line?.z ?? eyeAt.z,
          yaw,
          bob / Math.PI / 2,
          Math.abs(b.vy) > 0.3 ? Math.sign(b.vy) : 0,
          cam,
        )
        tilt *= Math.exp(-dt * 6)
        const roll = me.st === 'down' ? 0.42 : b.stun > 0 ? 0.35 : -w.steer * 0.012 * k
        cam.rotation.set(
          pitch - tilt,
          yaw,
          cam.rotation.z + (roll - cam.rotation.z) * Math.min(1, dt * 7),
          'YXZ',
        )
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
      dressing.draw(cam, t, terrain)
      dressing.chalk(chalk, cam.position, terrain)
      const loads = new Map<number, number>()
      for (const o of v.a!) if (o.on) loads.set(o.on, 1)
      if (b.on) loads.set(b.on, 1)
      dressing.animate(dt, t, v.ropes!, dyn.broken, loads)
      dressing.stress(v.cracks ?? [], dyn.broken, t)
      if (!live.ready && !w.hold && terrain.ready(focus.x, focus.y, focus.z)) {
        live.ready = true
        live.tell()
      }

      // ---- friends
      const at2 = performance.now()
      const near: { p: T.Vector3; q: T.Quaternion; d: number; power: number }[] = []
      for (const [id, o] of figures) {
        if (id === w.id) continue
        const s = o.line.at(at2) as unknown as (Pose & { id: string }) | undefined
        if (!s) continue
        o.f.update(s, dt, t)
        const away = cam.position.distanceTo(o.f.root.position)
        o.f.root.visible = away < 60
        o.f.detail(away)
        const move = o.f.root.position.distanceTo(o.old)
        o.old.copy(o.f.root.position)
        if (!s.air && !s.swim && s.st === 'up' && move < 1) {
          o.step += move
          if (o.step > (s.h < 1 ? 0.7 : 1.35)) {
            o.step = 0
            ears.step({ x: s.x, y: s.y, z: s.z, h: s.h }, false)
          }
        }
        if (s.boom) w.fx.burst('sparks', s.x, s.y + 2.1, s.z, { n: 2, speed: 3 })
        if (s.lamp && s.st !== 'dead') {
          const p = new T.Vector3(),
            q = new T.Quaternion()
          o.f.lamp.getWorldPosition(p)
          o.f.lamp.getWorldQuaternion(q)
          // Their eyes adapt as well. Close walls need little light
          if ((o.look -= dt) <= 0) {
            o.look = 0.3
            look3.set(0, 0, 1).applyQuaternion(q)
            o.gaze = clamp(cave.ray(p.x, p.y, p.z, look3.x, look3.y, look3.z, 14), 0.5, 14)
          }
          o.power += (clamp(o.gaze / 9, 0.04, 1) - o.power) * Math.min(1, dt * 5)
          near.push({
            p,
            q,
            d: p.distanceTo(cam.position),
            power: o.power * flicker(v.t, v.a!.find((a) => a.id === id)?.i ?? 0, -s.y),
          })
        }
      }
      if (dead || me.st === 'dead') {
        const own = figure(w.id, me.i)
        own.f.root.visible = dead
        own.f.update(
          {
            x: me.b.x,
            y: me.b.y,
            z: me.b.z,
            yaw: me.b.yaw,
            pitch: 0,
            h: 0.6,
            on: 0,
            swim: 0,
            air: 0,
            st: 'dead',
            stun: 0,
            lamp: 0,
            mask: 0,
            hand: 'hands',
            hits: 0,
            boom: 0,
          },
          dt,
          t,
        )
      } else if (figures.has(w.id)) figures.get(w.id)!.f.root.visible = false
      near.sort((a, c) => a.d - c.d)
      others.forEach((l, i) => {
        const o = near[i]
        l.intensity = o ? (i ? 26 : 66) * o.power * clamp(1.5 - o.d / 42, 0, 1) : 0
        if (!o) return
        // A friend's shadows move every other frame, and only while they can be seen
        if (!i && o.d < 26 && (nearFriend ^= 1)) l.shadow.needsUpdate = true
        l.position.copy(o.p)
        l.target.position.copy(o.p).add(look3.set(0, 0, 1).applyQuaternion(o.q))
        l.target.updateMatrixWorld()
      })

      haze += (glare.update(near, cam.position) - haze) * Math.min(1, dt * 8)

      // ---- own lamp. Its contact is not the best
      const lit = me.lamp && !dead
      power = (shaking > 0 ? 0.72 + Math.sin(t * 47) * 0.28 : 1) * flicker(v.t, me.i, -focus.y)
      ears.buzz(lit ? power : 1)
      // Eyes adapt: a wall right in front would burn out, a far one would vanish.
      if (lit) {
        const ahead = (drop: number) =>
          clamp(
            cave.ray(cam.position.x, cam.position.y, cam.position.z, dir.x, dir.y - drop, dir.z, 24),
            0.4,
            24,
          )
        let open = ahead(0) * 0.6 + ahead(0.32) * 0.4
        // A friend right in front counts as a wall too
        for (const [id, o] of figures) {
          if (id === w.id) continue
          look3
            .copy(o.f.root.position)
            .setY(clamp(cam.position.y, o.f.root.position.y, o.f.root.position.y + 1.6))
            .sub(cam.position)
          const d = look3.length()
          if (d < 4 && look3.dot(dir) > d * (d < 1.5 ? 0.6 : 0.86))
            open = Math.min(open, Math.max(0.5, d * 1.5))
        }
        gazed += (open - gazed) * Math.min(1, dt * 5)
      }
      const full = lit ? clamp(8.5 * gazed ** 1.12, 8, 140) : 0
      lamp.intensity += (full * power * (live.pack ? 0.07 : 1) - lamp.intensity) * Math.min(1, dt * 30)
      // Above and left of the eyes, so every ledge shows its shadow,
      // but never inside the roof of a crawl.
      const gap = clamp(
        (cave.field(cam.position.x, cam.position.y + 0.1, cam.position.z) - 0.05) / 0.3,
        0.05,
        1,
      )
      lamp.position.copy(cam.position).addScaledVector(up, 0.17 * gap)
      lamp.position.x -= Math.cos(yaw) * 0.13 * gap
      lamp.position.z += Math.sin(yaw) * 0.13 * gap
      look3.copy(dir)
      lamp.target.position.lerp(look3.multiplyScalar(4).add(cam.position), 1 - Math.exp(-dt * 16))
      lamp.target.updateMatrixWorld()
      halo.position.copy(cam.position)
      halo.intensity = dead ? 0.7 : lit ? 0.25 * power + 0.05 : 0.055
      const here = cave.where(focus.x, focus.y + 0.8, focus.z),
        kind = here.room?.biome ?? here.link?.biome
      if (kind === 'ice') bounce.color.setRGB(0.62, 0.86, 1)
      else if (kind === 'mine') bounce.color.setRGB(1, 0.74, 0.5)
      else bounce.color.setRGB(1, 0.88, 0.72)
      bounce.position.copy(cam.position).addScaledVector(dir, Math.max(0.3, gazed * 0.62))
      bounce.distance = 8 + gazed * 1.6
      bounce.intensity = lamp.intensity * (kind === 'ice' ? 0.07 : 0.045)
      mirror.value
        .copy(bounce.color)
        .multiplyScalar(lamp.intensity * 0.0016 + haze * 0.02 + day.intensity * 0.0012)
      // Whoever stands in the water stirs it
      stirs.value.forEach((o, i) => {
        const a = i ? v.a!.filter((q) => q.id !== w.id)[i - 1] : undefined
        if (!i) o.set(eyeAt.x, eyeAt.y, eyeAt.z, dead ? 0 : 0.25 + clamp(speed / 3, 0, 1))
        else if (a && a.st !== 'dead') o.set(a.x, a.y, a.z, 0.8)
        else o.w = 0
      })
      day.intensity = 15 * clamp(1 - Math.abs(focus.y + 4) / 26, 0, 1)
      sky.intensity = 42 * clamp(1 - Math.abs(focus.y + 4) / 30, 0, 1)
      sun.visible = hole.visible = focus.y > -30

      // ---- other lights share four lamps
      if ((choose -= dt) <= 0) {
        choose = 0.2
        const list: {
          key: string
          x: number
          y: number
          z: number
          r: number
          c: V
          flicker: boolean
          d: number
        }[] = []
        for (const l of dressing.lamps()) {
          const d = Math.hypot(l.x - focus.x, l.y - focus.y, l.z - focus.z)
          if (d < l.r + 12) list.push({ key: 'p' + l.id, ...l, d: d - l.r })
        }
        for (const [id, o] of loose)
          if (o.k === 'glow' || o.k === 'flare') {
            const row = v.things!.find((q) => q[0] === id),
              on = o.k === 'glow' || (row && row[7])
            if (on)
              list.push({
                key: 't' + id,
                x: o.to.x,
                y: o.to.y + 0.25,
                z: o.to.z,
                r: o.k === 'glow' ? 7 : 17,
                c: o.k === 'glow' ? [0.16, 0.85, 0.2] : [3.4, 0.55, 0.28],
                flicker: o.k === 'flare',
                d: o.to.distanceTo(focus) - (o.k === 'glow' ? 8 : 20),
              })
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
      for (const p of pool)
        p.l.intensity +=
          ((p.key
            ? p.want *
              (p.flicker ? 0.82 + Math.sin(t * 13 + p.l.position.x) * 0.1 + Math.sin(t * 31) * 0.08 : 1)
            : 0) -
            p.l.intensity) *
          Math.min(1, dt * 12)

      // ---- things on the move
      for (const o of loose.values()) {
        const d = o.m.position.distanceTo(o.to)
        o.m.position.lerp(o.to, 1 - Math.exp(-dt * 18))
        if (d > 0.05) {
          o.m.rotation.x += dt * 7
          o.m.rotation.y += dt * 4
        }
        if (o.k === 'flare' && Math.random() < 0.6)
          w.fx.emit(o.m.position.x, o.m.position.y + 0.1, o.m.position.z, {
            sprite: 'glow',
            n: 2,
            color: [0xff5a30, 0xffb080],
            size: 0.06,
            life: 0.5,
            speed: 2.4,
            gravity: 4,
            add: 1,
            hdr: 5,
          })
        if (o.k === 'dynamite')
          w.fx.emit(o.m.position.x, o.m.position.y + 0.2, o.m.position.z, {
            sprite: 'spark',
            n: 2,
            color: 0xffc060,
            size: 0.04,
            life: 0.3,
            speed: 3,
            gravity: 6,
            add: 1,
            hdr: 5,
          })
      }
      beasts.update(v.mobs as never, v.swarms as never, cam.position, dt, t)

      // ---- what is in front of us
      if (me.st === 'up') {
        const info: Near = {
          cave,
          gone,
          moved: dyn.moved,
          broken: dyn.broken,
          ropes: new Map(v.ropes!.map(([i, s, m]) => [i, { tested: s > 0, bad: s === 2, mine: !!m }])),
          sound: new Set(v.sound!.map((s) => s[0])),
          others: v.a!,
          things: v.things!.map(
            (q) =>
              ({ id: q[0], k: q[1], item: q[2], n: q[3], x: q[4], y: q[5], z: q[6], v: 0, t: 0 }) as Thing,
          ),
          hand: live.hand,
          has: (i: Item) => me.bag.some((s) => s.k === i),
          seen: new Set(v.seen),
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
      cooldown = Math.max(0, cooldown - dt)
      swing += dt
      const strikes = live.hand === 'pick' || live.hand === 'knife' || live.hand === 'hands'
      if (free && me.st === 'up' && !b.stun && w.key('Mouse0') && strikes && !cooldown && !me.boom) {
        cooldown = live.hand === 'pick' ? 0.62 : live.hand === 'knife' ? 0.42 : 0.5
        swing = 0
        w.audio.play('swipe', { gain: 0.35, rate: live.hand === 'pick' ? 0.8 : 1.2 })
      }
      hands.update(
        {
          hand: live.hand,
          act: act === 'helped' ? '' : act,
          photo: live.target?.kind === 'sight' && live.target.photo,
          swing,
          walk: bob,
          speed,
          run: speed > 4.2 && b.h > 1.5,
          air: !b.ground && !b.swim,
          low: clamp((1.72 - b.h) / 1.1, 0, 1),
          swim: !!b.swim,
          steer: w.steer,
          yaw,
          pitch,
          wall: cave.ray(cam.position.x, cam.position.y - 0.1, cam.position.z, dir.x, dir.y, dir.z, 1.2),
          boom: !!me.boom,
          hide: me.st !== 'up' || live.pack || dead || (!!b.on && !me.boom),
          calm: quiet(),
          light: lamp.intensity,
        },
        dt,
        t,
      )
      if (me.boom) {
        hands.point(corner, 0, 0.19, 0)
        w.fx.emit(corner.x, corner.y, corner.z, {
          sprite: 'spark',
          n: 3,
          color: [0xffe08a, 0xff9040],
          size: 0.012,
          life: 0.25,
          speed: 1.4,
          gravity: 3,
          add: 1,
          hdr: 5,
        })
        if ((boomAt -= dt) <= 0) {
          boomAt = 0.95
          ears.play('fuse')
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
        tone = under
          ? 0x03191f
          : gas
            ? 0x0a0c04
            : biome === 'ice'
              ? 0x040b11
              : biome === 'mine'
                ? 0x0a0705
                : 0x060606
      look3.set(((tone >> 16) & 255) / 255, ((tone >> 8) & 255) / 255, (tone & 255) / 255)
      // Friends' lamps hang in the mist
      look3.addScalar(haze * 0.016)
      const glowFog = !terrain.ready(focus.x, focus.y, focus.z) ? 0 : lit || under ? 1 : 0.35
      fog.color.r += (look3.x * glowFog - fog.color.r) * Math.min(1, dt * 3)
      fog.color.g += (look3.y * glowFog - fog.color.g) * Math.min(1, dt * 3)
      fog.color.b += (look3.z * glowFog - fog.color.b) * Math.min(1, dt * 3)
      fog.near = under ? 0.2 : 2
      fog.far += ((under ? 12 : gas ? 20 : 46) - fog.far) * Math.min(1, dt * 4)
      ;(w.scene.background as T.Color).copy(fog.color)
      const weak = me.st === 'down' ? 1 : clamp(1 - me.hp / 45, 0, 1),
        choke = dead
          ? 0
          : clamp(0.62 - (me.mask ? 1 : me.air), 0, 0.5) * 1.6 + clamp(1 - me.breath / 9, 0, 1) * 0.7
      w.look.hurt = Math.max(0, w.look.hurt - dt * 1.7, weak * 0.28 * (0.75 + Math.sin(t * 4.5) * 0.25))
      w.look.vignette =
        0.42 + choke * 0.5 + weak * 0.2 + (me.mask && !dead ? 0.16 : 0) + (live.pack ? 0.1 : 0)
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
          if (h < 24 && h > 0.3)
            w.fx.emit(x, focus.y + 1 + h - 0.1, z, {
              sprite: 'smoke',
              n: 2,
              color: 0x857868,
              size: 0.22,
              grow: 3.4,
              life: 1.9,
              speed: 0.4,
              gravity: 2.2,
              alpha: 0.32,
            })
        }
      }
      // Specks drift with the draught, and the draught goes down.
      if (lit && !under && (motes -= dt) <= 0) {
        motes = 0.045
        const way =
          w3.room &&
          cave.strata[w3.room.s]?.links
            .concat(cave.strata[w3.room.s + 1]?.links ?? [])
            .find((l) => l.from === w3.room!.id && !cave.rooms.get(l.to)?.side && !l.alt)
        const p = way?.path[1]
        const g: V = p ? [p[0] - focus.x, p[1] - focus.y, p[2] - focus.z] : [0, -0.2, 0]
        const d = 1.2 + Math.random() * 6,
          s = d * 0.5
        w.fx.emit(
          cam.position.x + dir.x * d + (Math.random() - 0.5) * s,
          cam.position.y + dir.y * d + (Math.random() - 0.5) * s,
          cam.position.z + dir.z * d + (Math.random() - 0.5) * s,
          {
            sprite: 'glow',
            n: 1,
            color: biome === 'ice' ? 0xcfeaff : 0xffe6c0,
            size: 0.011,
            grow: 0.6,
            life: 2.6,
            speed: 0.55,
            dir: g,
            spread: 0.45,
            gravity: 0,
            alpha: 0.5,
            add: 1,
            hdr: 0.7,
          },
        )
      }
      if (under && Math.random() < dt * 5)
        w.fx.emit(cam.position.x + dir.x * 0.4, cam.position.y - 0.2, cam.position.z + dir.z * 0.4, {
          sprite: 'ring',
          n: 2,
          color: 0xbfe9f0,
          size: 0.009,
          life: 1.6,
          speed: 0.5,
          gravity: -2.4,
          alpha: 0.6,
        })
      if (Math.random() < dt * 9)
        dressing.mist(
          (x, y, z) =>
            Math.hypot(x - focus.x, z - focus.z) < 30 &&
            w.fx.burst('foam', x, y + 0.1, z, { n: 2, size: 0.55, area: 1.3, alpha: 0.07, life: 1.8 }),
        )
      ears.update(
        { v, body: b, focus, under, lit, biome, room: w3.room, link: w3.link, shaking, choke, weak, dead },
        dt,
        t,
      )
    }
  }
}
const up = new T.Vector3(0, 1, 0)
export { body }
