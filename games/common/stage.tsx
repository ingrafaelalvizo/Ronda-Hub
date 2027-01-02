import * as T from 'three'
import { useEffect, useRef, useState } from 'react'
import type { GameProps } from '../../packages/game-sdk'
import { clamp, gap } from './net'
import { Sound, type Sfx } from './audio'
import { Particles } from './fx'
import {
  Pipeline,
  Sky,
  bevelBox,
  bevelTube,
  depthPatch,
  patch,
  readQuality,
  surface,
  tiers,
  windClock,
  type SkyLook,
  type Surface,
} from './render'
import './stage.css'

export type Root = T.Object3D
export type Frame = (dt: number, t: number) => void
export type Builder = (w: World) => Frame
const solids = () => ({
  box: bevelBox() as T.BufferGeometry,
  orb: new T.IcosahedronGeometry(0.5, 3) as T.BufferGeometry,
  gem: new T.IcosahedronGeometry(0.5) as T.BufferGeometry,
  tube: bevelTube(24) as T.BufferGeometry,
  cone: new T.CylinderGeometry(0.03, 0.5, 1, 8) as T.BufferGeometry,
  ring: new T.TorusGeometry(0.5, 0.026, 10, 64) as T.BufferGeometry,
})
const faceted = ['gem', 'cone']
const beveled = ['box', 'tube']
const reserved = ['Tab', 'Escape', 'F5', 'F11', 'F12']
// Standard gamepad buttons emulate the keys that each game already listens to.
const padKeys = [
  'Space', 'KeyC', 'KeyE', 'KeyF', 'KeyQ', 'KeyR', 'Mouse2', 'Mouse0',
  'KeyV', '', 'ShiftLeft', 'KeyG', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
]
export class World {
  scene = new T.Scene()
  camera = new T.PerspectiveCamera(55, 1, 0.035, 4000)
  renderer: T.WebGLRenderer
  terrain = new T.Group()
  shapes = solids()
  mats = new Map<string, T.MeshStandardMaterial>()
  audio = new Sound()
  fx: Particles
  pipe: Pipeline
  skybox: Sky
  // Point that shadows follow. Defaults to the ground in front of the camera.
  focus?: T.Vector3
  shadowRadius = 46
  sunDir?: T.Vector3
  padMap = [...padKeys]
  onLook?: (dx: number, dy: number) => void // right stick, in mouse pixels
  private stick = { x: 0, y: 0 }
  private padDown = new Set<string>()
  private depth = depthPatch()
  private trauma = 0
  private shift = new T.Vector3()
  private twist = 0
  nodes = new Map<string, Root>()
  visible = new Set<string>()
  light = new T.DirectionalLight(0xfff0d6, 3)
  hemi = new T.HemisphereLight(0xfff6e8, 0x95adcd, 1.25)
  keys = new Set<string>()
  aim = 0
  up = 0
  mx = 0
  my = 0
  onKey?: (k: string) => void
  onUp?: (k: string) => void
  onMove?: (e: PointerEvent) => void
  onWheel?: (d: number) => void
  onPointer?: (x: number, y: number, phase: 'down' | 'move' | 'up' | 'cancel', button: number) => void
  get ctx() {
    return this.audio.ctx
  }
  // Post-processing controls: exposure, saturation, bloom, vignette, rush, hurt and more.
  get look() {
    return this.pipe.look
  }
  private motor?: { drone: OscillatorNode; whine: OscillatorNode; level: GainNode; filter: BiquadFilterNode }
  private current?: GameProps['state']
  private prev?: GameProps['state']
  private sample?: GameProps['state']
  private received = 0
  pointer = false
  hold = false // the scene runs but is not drawn yet, for example while shaders compile
  controller = new AbortController()
  get props() {
    return this.get()
  }
  get id() {
    return this.props.me.id
  }
  get s() {
    return this.sample ?? this.props.state
  }
  // Only blend displayed transforms between snapshots. Rules, actions, scores and visibility use the latest packet.
  interpolate(now: number) {
    const state = this.props.state
    if (state !== this.current) {
      this.prev = this.current
      this.current = state
      this.received = now
    }
    const f = clamp((now - this.received) / 50, 0, 1)
    const old = this.prev
    if (!old || f === 1) {
      this.sample = state
      return
    }
    function blend(to: Record<string, number>, from?: Record<string, number>) {
      if (!from || !to) return to
      const v = { ...to }
      for (const k of ['x', 'y', 'z', 'd', 'yaw', 'heading', 'pitch', 'roll', 'lane', 'turn', 'pos', 'dir']) {
        if (!Number.isFinite(from[k]) || !Number.isFinite(to[k])) continue
        const delta = ['yaw', 'heading', 'dir'].includes(k) ? gap(to[k], from[k]) : to[k] - from[k]
        if (Math.abs(delta) < 12) v[k] = from[k] + delta * f
      }
      return v
    }
    this.sample = blend(state, old)
    for (const k of ['a', 'balls'])
      if (Array.isArray(state[k]) && Array.isArray(old[k]))
        this.sample[k] = state[k].map((o: { id: string }) =>
          typeof o === 'object' && o?.id
            ? blend(
                o as unknown as Record<string, number>,
                old[k].find((q: { id: string }) => q.id === o.id),
              )
            : o,
        )
  }
  get opts() {
    return this.props.options
  }
  get canvas() {
    return this.renderer.domElement
  }
  send = (data: unknown) => this.props.send(data)
  constructor(
    el: HTMLCanvasElement,
    readonly get: () => GameProps,
  ) {
    this.renderer = new T.WebGLRenderer({
      canvas: el,
      antialias: false,
      alpha: false,
      depth: false,
      stencil: false,
      powerPreference: 'high-performance',
    })
    this.pipe = new Pipeline(this.renderer)
    this.skybox = new Sky(this.scene)
    this.fx = new Particles(this.scene)
    this.light.position.set(-9, 14, 6)
    this.scene.add(this.camera, this.light, this.light.target, this.hemi, this.terrain)
    this.sky(0x9bdfff)
    this.pipe.onTier = () => this.tune()
    this.tune()
    window.addEventListener('ronda-quality', () => this.pipe.setQuality(readQuality()), {
      signal: this.controller.signal,
    })
    const opt = { signal: this.controller.signal }
    const key = (e: KeyboardEvent) => {
      if (
        this.props.paused ||
        reserved.includes(e.code) ||
        (e.ctrlKey && document.pointerLockElement !== el && !e.code.startsWith('Control')) ||
        e.metaKey ||
        e.altKey ||
        (e.target as HTMLElement)?.closest?.('input,select,textarea')
      )
        return
      e.preventDefault()
      if (!e.repeat) {
        this.unlock()
        this.keys.add(e.code)
        this.input()
        this.onKey?.(e.code)
      }
    }
    window.addEventListener('keydown', key, opt)
    window.addEventListener(
      'keyup',
      (e) => {
        if (this.keys.delete(e.code)) {
          this.input()
          if (!this.props.paused) this.onUp?.(e.code)
        }
      },
      opt,
    )
    window.addEventListener('blur', () => this.reset(), opt)
    document.addEventListener(
      'pointerlockchange',
      () => {
        if (this.pointer && document.pointerLockElement !== el) this.reset()
      },
      opt,
    )
    el.addEventListener('contextmenu', (e) => e.preventDefault(), opt)
    el.addEventListener(
      'wheel',
      (e) => {
        if (!this.props.paused) {
          e.preventDefault()
          this.onWheel?.(e.deltaY)
        }
      },
      { ...opt, passive: false },
    )
    const pointer = (e: PointerEvent, phase: 'down' | 'move' | 'up' | 'cancel') => {
      if (this.props.paused) return
      const rect = el.getBoundingClientRect()
      this.mx = ((e.clientX - rect.left) / rect.width) * 2 - 1
      this.my = 1 - ((e.clientY - rect.top) / rect.height) * 2
      this.onPointer?.(this.mx, this.my, phase, e.button)
    }
    const press = (button: number, down: boolean) => {
      const k = 'Mouse' + button
      if (down && this.keys.has(k)) return
      if (down) this.keys.add(k)
      else this.keys.delete(k)
      this.input()
      if (down) this.onKey?.(k)
      else if (!this.props.paused) this.onUp?.(k)
    }
    el.addEventListener(
      'pointerdown',
      (e) => {
        if (this.props.paused) return
        this.unlock()
        if (this.pointer && document.pointerLockElement !== el) {
          try {
            el.requestPointerLock()?.catch(() => {
              this.pointer = false
            })
          } catch {
            this.pointer = false
          }
          return
        }
        if (!this.pointer) el.setPointerCapture(e.pointerId)
        press(e.button, true)
        pointer(e, 'down')
      },
      opt,
    )
    el.addEventListener(
      'pointermove',
      (e) => {
        if (!this.props.paused) {
          // While one button is held, browsers report the others as moves. Without this, nobody could aim and fire.
          if (e.button >= 0 && e.pointerType === 'mouse')
            press(e.button, !!(e.buttons & [1, 4, 2, 8, 16][e.button]))
          this.onMove?.(e)
          pointer(e, 'move')
        }
      },
      opt,
    )
    el.addEventListener(
      'pointerup',
      (e) => {
        press(e.button, false)
        pointer(e, 'up')
      },
      opt,
    )
    el.addEventListener(
      'pointercancel',
      (e) => {
        this.reset()
        pointer(e, 'cancel')
      },
      opt,
    )
  }
  unlock() {
    this.audio.unlock()
  }
  private tune() {
    const spec = tiers[this.pipe.tier],
      { shadow } = this.light
    this.light.castShadow = true
    if (shadow.mapSize.x !== spec.shadow) {
      shadow.mapSize.set(spec.shadow, spec.shadow)
      shadow.map?.dispose()
      shadow.map = null
    }
    shadow.bias = -0.0004
    shadow.normalBias = 0.05
    shadow.radius = 2.2
    this.fx.density = spec.density
  }
  // Add 0.1 for a footstep, 0.5 for a crash. Respects reduced motion.
  shake(amount: number) {
    if (!this.props.reducedMotion) this.trauma = Math.min(1, this.trauma + amount)
  }
  // Positional one-shot. Volume and stereo follow the camera.
  sfx(name: Sfx, at?: { x: number; y?: number; z: number }, o: { gain?: number; rate?: number; range?: number } = {}) {
    if (!at) return this.audio.play(name, o)
    const v = new T.Vector3(at.x, at.y ?? 0, at.z).sub(this.camera.position),
      d = v.length(),
      range = o.range ?? 60
    if (d > range) return
    const right = new T.Vector3(1, 0, 0).applyQuaternion(this.camera.quaternion)
    this.audio.play(name, {
      ...o,
      gain: (o.gain ?? 1) * (1 - d / range) ** 1.5,
      pan: d > 1 ? clamp(v.dot(right) / d, -0.8, 0.8) : 0,
    })
  }
  poll() {
    const pad = navigator.getGamepads?.().find((g) => g?.connected && g.mapping === 'standard')
    if (!pad || this.props.paused || !document.hasFocus()) {
      for (const k of this.padDown) this.release(k)
      this.padDown.clear()
      this.stick.x = this.stick.y = 0
      return
    }
    const axis = (i: number) => {
      const v = pad.axes[i] || 0
      return Math.abs(v) < 0.14 ? 0 : Math.sign(v) * ((Math.abs(v) - 0.14) / 0.86) ** 1.4
    }
    this.stick.x = axis(0)
    this.stick.y = -axis(1)
    const lx = axis(2),
      ly = axis(3)
    if (lx || ly) {
      this.onLook?.(lx * 15, ly * 12)
      this.onMove?.({ movementX: lx * 15, movementY: ly * 12, clientX: 0, clientY: 0 } as PointerEvent)
    }
    pad.buttons.forEach((b, i) => {
      const k = this.padMap[i]
      if (!k) return
      if (b.pressed && !this.padDown.has(k)) {
        this.padDown.add(k)
        this.keys.add(k)
        this.input()
        this.onKey?.(k)
      } else if (!b.pressed && this.padDown.delete(k)) this.release(k)
    })
  }
  private release(k: string) {
    this.keys.delete(k)
    this.input()
    this.onUp?.(k)
  }
  engine(hz: number, effort: number, air = false) {
    const c = this.ctx
    if (!c) return
    if (!this.motor) {
      const drone = c.createOscillator(),
        whine = c.createOscillator(),
        level = c.createGain(),
        filter = c.createBiquadFilter()
      drone.type = air ? 'triangle' : 'sawtooth'
      whine.type = air ? 'sine' : 'triangle'
      level.gain.value = 0
      drone.connect(filter)
      whine.connect(filter)
      filter.connect(level).connect(c.destination)
      drone.start()
      whine.start()
      this.motor = { drone, whine, filter, level }
    }
    const t = c.currentTime,
      m = this.motor
    m.drone.frequency.setTargetAtTime(hz, t, 0.055)
    m.whine.frequency.setTargetAtTime(hz * (air ? 2.01 : 1.49), t, 0.08)
    m.filter.frequency.setTargetAtTime(132 + effort * 463, t, 0.08)
    m.level.gain.setTargetAtTime(
      (this.props.paused ? 0 : 1) * this.props.volume * clamp(effort, 0, 1) * 0.047,
      t,
      0.035,
    )
  }
  sound(pitch: number, time = 0.19, amp = 0.07) {
    const c = this.ctx
    if (!c || !this.props.volume) return
    const tone = c.createOscillator(),
      gain = c.createGain(),
      t = c.currentTime
    tone.type = pitch < 130 ? 'triangle' : 'sine'
    tone.frequency.value = pitch
    tone.frequency.exponentialRampToValueAtTime(Math.max(pitch * (pitch < 130 ? 0.28 : 1.35), 1), t + time)
    gain.gain.value = amp * this.props.volume
    gain.gain.exponentialRampToValueAtTime(0.0001, t + time)
    tone.connect(gain).connect(c.destination)
    tone.start()
    tone.stop(t + time)
  }
  reset() {
    for (const k of this.keys) this.onUp?.(k)
    this.keys.clear()
    this.input()
    this.onPointer?.(0, 0, 'cancel', 0)
  }
  key(...ks: string[]) {
    return ks.some((k) => this.keys.has(k)) ? 1 : 0
  }
  input() {
    const active = !this.props.paused
    this.send({
      type: 'input',
      keys: active ? [...this.keys] : [],
      x: active ? this.steer : 0,
      y: active ? this.throttle : 0,
      aim: this.aim,
      up: this.up,
    })
  }
  // Analog on a gamepad, -1, 0 or 1 on a keyboard.
  get steer() {
    return clamp(this.key('KeyD', 'ArrowRight') - this.key('KeyA', 'ArrowLeft') + this.stick.x, -1, 1)
  }
  get throttle() {
    return clamp(this.key('KeyW', 'ArrowUp') - this.key('KeyS', 'ArrowDown') + this.stick.y, -1, 1)
  }
  // Gradient sky, matching fog and image based light. `look` adds clouds, stars and a sun disc.
  sky(color: number, far = 560, near = 65, look: SkyLook = {}) {
    this.skybox.set(color, look)
    // Skip the shader cost behind geometry when it draws clouds. A game with its own dome covers the gradient.
    const rich = !!(look.clouds || look.stars)
    this.skybox.mesh.renderOrder = rich ? 900 : -1000
    this.skybox.mesh.material.depthTest = rich
    this.scene.fog = new T.Fog(look.horizon ?? color, near, far)
    this.scene.environmentIntensity = 0.55
    if (this.sunDir) this.relight()
  }
  // Apply a new sun direction and rebuild the ambient light. Costs a few milliseconds.
  relight(x?: number, y?: number, z?: number) {
    if (x !== undefined) this.sunDir = new T.Vector3(x, y, z)
    this.sunDir ??= this.light.position.clone()
    this.sunDir.normalize()
    this.pipe.sun.copy(this.sunDir)
    this.skybox.uniforms.sunDir.value.copy(this.sunDir)
    this.skybox.bake(this.renderer)
  }
  group(parent: Root = this.terrain, x = 0, y = 0, z = 0) {
    const g = new T.Group()
    g.position.set(x, y, z)
    parent.add(g)
    return g
  }
  part(
    p: Root,
    c: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    kind: keyof World['shapes'] = 'box',
    look?: Surface,
  ) {
    const obj = new T.Mesh(this.shapes[kind], this.mat(c, kind, look))
    obj.position.set(x, y, z)
    obj.scale.set(w, h, d)
    // Water planes and distant backdrops receive shadows without casting them.
    obj.castShadow = Math.max(w, d) < 260 && !look?.glow && (look?.opacity ?? 1) === 1
    obj.receiveShadow = true
    if (beveled.includes(kind)) obj.customDepthMaterial = this.depth
    p.add(obj)
    return obj
  }
  // Shared material by color and finish. `look` accepts rough, metal, glow, detail, bevel, sway and opacity.
  mat(color: number, kind: keyof World['shapes'] = 'box', look: Surface = {}) {
    const o: Surface = { flat: faceted.includes(kind), ...look, bevel: beveled.includes(kind) ? (look.bevel ?? 0.035) : 0 }
    const key = color + JSON.stringify(o)
    let m = this.mats.get(key)
    if (!m) {
      m = surface(color, o, tiers[this.pipe.tier].detail)
      m.userData.finish = o
      this.mats.set(key, m)
    }
    return m
  }
  // Mesh with a custom geometry that uses the shared finish and shadow setup.
  mesh(p: Root, geometry: T.BufferGeometry, material: T.Material | number, look?: Surface) {
    const m = new T.Mesh(geometry, typeof material === 'number' ? this.mat(material, 'orb', look) : material)
    m.castShadow = m.receiveShadow = true
    p.add(m)
    return m
  }
  // Batch all immobile parts by geometry, finish and map cell, with an individual color per instance.
  bake() {
    const groups = new Map<string, T.Mesh[]>(),
      keep: T.Object3D[] = []
    const parts = new Set(Object.values(this.shapes))
    this.terrain.updateMatrixWorld()
    const box = new T.Box3().setFromObject(this.terrain)
    const extent = box.isEmpty() ? 0 : Math.min(2400, Math.max(box.max.x - box.min.x, box.max.z - box.min.z))
    const cell = extent > 260 ? Math.max(90, extent / 9) : 1e9
    this.terrain.traverse((o) => {
      if (o instanceof T.Line || o instanceof T.Points || o instanceof T.Sprite || o instanceof T.Light) keep.push(o)
      if (!(o instanceof T.Mesh)) return
      const m = o.material as T.MeshStandardMaterial
      // Custom shaders, textures and geometries stay as authored.
      if (!parts.has(o.geometry) || !m.userData?.finish || o instanceof T.InstancedMesh || o.children.length) {
        keep.push(o)
        return
      }
      const { matrixWorld: { elements: e } } = o
      const big = Math.max(o.scale.x, o.scale.z) > cell
      const key = [
        o.geometry.id,
        JSON.stringify(m.userData.finish),
        o.castShadow,
        big ? 'big' : Math.floor(e[12] / cell) + ',' + Math.floor(e[14] / cell),
      ].join('/')
      if (!groups.has(key)) groups.set(key, [])
      groups.get(key)!.push(o)
    })
    for (const o of keep) {
      const { matrixWorld } = o
      o.removeFromParent()
      matrixWorld.decompose(o.position, o.quaternion, o.scale)
    }
    this.terrain.clear()
    this.terrain.position.set(0, 0, 0)
    this.terrain.rotation.set(0, 0, 0)
    this.terrain.scale.set(1, 1, 1)
    if (keep.length) this.terrain.add(...keep)
    const finishes = new Map<string, T.MeshStandardMaterial>()
    for (const objs of groups.values()) {
      const [first] = objs,
        source = first.material as T.MeshStandardMaterial,
        finish = source.userData.finish as Surface
      const glow = finish.glow ? source.color.getHex() : 0,
        key = JSON.stringify(finish) + glow
      let material = finishes.get(key)
      if (!material) {
        material = surface(0xffffff, { ...finish, glow: 0 }, tiers[this.pipe.tier].detail)
        if (finish.glow) {
          // Emission multiplies the instance color so one batch can hold many lights.
          material.emissive.setHex(0xffffff)
          material.emissiveIntensity = finish.glow
          const base = material.onBeforeCompile
          material.customProgramCacheKey = () => 'glow' + JSON.stringify(finish)
          material.onBeforeCompile = (s, r) => {
            base(s, r)
            s.fragmentShader = s.fragmentShader.replace(
              '#include <emissivemap_fragment>',
              '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= diffuseColor.rgb;',
            )
          }
        }
        finishes.set(key, material)
      }
      const m = new T.InstancedMesh(first.geometry, material, objs.length)
      objs.forEach((o, i) => {
        m.setMatrixAt(i, o.matrixWorld)
        m.setColorAt(i, (o.material as T.MeshStandardMaterial).color)
      })
      m.castShadow = first.castShadow
      m.receiveShadow = true
      if (first.customDepthMaterial) m.customDepthMaterial = this.depth
      m.computeBoundingSphere()
      m.matrixAutoUpdate = false
      this.terrain.add(m)
    }
    if (!this.sunDir) this.relight()
  }
  // Wind, shadows, particles, shake and post-processing. Stage calls this once per frame.
  present(dt: number, t: number) {
    windClock.value = t
    this.skybox.uniforms.time.value = this.props.reducedMotion ? 0 : t
    this.audio.volume(this.props.volume)
    if (this.props.paused) this.audio.hush()
    this.fx.update(dt)
    const camera = this.camera
    camera.updateMatrixWorld()
    const centre = this.focus?.clone() ?? this.ahead()
    // Snap to shadow texels so edges stay still while the camera moves.
    const { shadow } = this.light,
      dir = this.sunDir ?? this.light.position.clone().normalize(),
      r = this.shadowRadius,
      texel = (r * 2) / shadow.mapSize.x
    const side = new T.Vector3(0, 1, 0).cross(dir).normalize(),
      up = dir.clone().cross(side)
    const sx = centre.dot(side),
      sy = centre.dot(up)
    centre.addScaledVector(side, Math.round(sx / texel) * texel - sx)
    centre.addScaledVector(up, Math.round(sy / texel) * texel - sy)
    this.light.target.position.copy(centre)
    this.light.position.copy(centre).addScaledVector(dir, r * 3)
    if (shadow.camera.right !== r) {
      Object.assign(shadow.camera, { left: -r, right: r, top: r, bottom: -r, near: r * 0.1, far: r * 7 })
      shadow.camera.updateProjectionMatrix()
      shadow.normalBias = Math.max(0.03, texel * 1.4)
    }
    this.trauma = Math.max(0, this.trauma - dt * 1.7)
    const amp = this.trauma ** 2
    if (amp > 0.0001) {
      this.shift.copy(camera.position)
      this.twist = camera.rotation.z
      const near = Math.min(3, 0.35 + this.shiftScale)
      camera.position.x += Math.sin(t * 71) * amp * 0.22 * near
      camera.position.y += Math.sin(t * 83 + 1) * amp * 0.22 * near
      camera.rotation.z += Math.sin(t * 59 + 2) * amp * 0.035
    }
    this.pipe.render(this.scene, camera, dt, t)
    if (amp > 0.0001) {
      camera.position.copy(this.shift)
      camera.rotation.z = this.twist
    }
  }
  shiftScale = 0.65 // raise for distant cameras
  private ahead() {
    const d = this.camera.getWorldDirection(new T.Vector3())
    d.y = 0
    if (d.lengthSq() < 0.01) d.set(0, 0, -1)
    return this.camera.position.clone().addScaledVector(d.normalize(), this.shadowRadius * 0.72).setY(0)
  }
  item(id: string, make: (g: Root) => void) {
    let n = this.nodes.get(id)
    if (!n) {
      n = this.group(this.scene)
      make(n)
      this.nodes.set(id, n)
    }
    this.visible.add(id)
    n.visible = true
    return n
  }
  move(n: Root, x: number, y: number, z: number, dt: number, yaw?: number, rate = 25) {
    const f = !n.userData.placed ? 1 : 1 - Math.exp(-dt * rate)
    n.position.lerp(new T.Vector3(x, y, z), f)
    if (yaw !== undefined) n.rotation.y += gap(yaw, n.rotation.y) * f
    n.userData.placed = true
  }
  floorPoint(x: number, y: number, height = 0) {
    const ray = new T.Raycaster()
    ray.setFromCamera(new T.Vector2(x, y), this.camera)
    return ray.ray.intersectPlane(new T.Plane(new T.Vector3(0, 1, 0), -height), new T.Vector3())
  }
  close() {
    this.controller.abort()
    if (document.pointerLockElement === this.canvas) document.exitPointerLock()
    this.audio.close()
    this.fx.dispose()
    this.skybox.dispose()
    this.pipe.dispose()
    this.light.shadow.map?.dispose()
    this.scene.traverse((n) => {
      if (n instanceof T.Sprite) {
        n.material.map?.dispose()
        n.material.dispose()
      }
      if (n instanceof T.Mesh || n instanceof T.Line || n instanceof T.Points) {
        n.geometry.dispose()
        for (const m of [n.material].flat()) {
          m.map?.dispose()
          m.dispose()
        }
        if (n instanceof T.InstancedMesh) n.dispose()
      }
    })
    Object.values(this.shapes).forEach((s) => s.dispose())
    this.depth.dispose()
    this.mats.forEach((m) => m.dispose())
    this.renderer.dispose()
    this.renderer.forceContextLoss()
  }
}
export function Stage({ p, build }: { p: GameProps; build: Builder }) {
  const ref = useRef<HTMLCanvasElement>(null),
    latest = useRef(p)
  latest.current = p
  const [fail, set] = useState(false)
  useEffect(() => {
    let w: World | undefined,
      raf = 0,
      unsubscribe: (() => void) | undefined
    try {
      const a = (w = new World(ref.current!, () => latest.current))
      const frame = build(a)
      a.bake()
      unsubscribe = p.subscribe((e) => {
        if (e?.type === 'sfx' && Number.isFinite(e.note)) a.sound(e.note)
      })
      ;(window as unknown as { __stats?: () => unknown }).__stats = () => a.pipe.stats()
      let last = performance.now(),
        before = last,
        sent = 0,
        width = 0,
        height = 0,
        paused = false,
        failed = 0
      const render = (t: number) => {
        const x = a.canvas.clientWidth,
          y = a.canvas.clientHeight
        if (x && y && (width !== x || height !== y)) {
          width = x
          height = y
          a.pipe.resize(x, y)
          a.camera.aspect = x / y
          a.camera.updateProjectionMatrix()
        }
        if (a.props.paused && !paused) {
          a.reset()
          if (document.pointerLockElement === a.canvas) document.exitPointerLock()
        }
        paused = a.props.paused
        if (t - sent > 45) {
          sent = t
          a.input()
        }
        a.poll()
        a.visible.clear()
        a.interpolate(t)
        frame(clamp((t - last) / 1000, 0.0001, 0.08), t / 1000)
        last = t
        for (const [k, n] of a.nodes) if (!a.visible.has(k)) n.visible = false
        if (!a.hold) a.present(clamp((t - before) / 1000, 0.0001, 0.08), t / 1000)
        before = t
      }
      // One bad frame is reported and skipped. A lasting fault closes the scene.
      const draw = (t: number) => {
        try {
          render(t)
          failed = 0
        } catch (error) {
          last = before = t
          if (!failed++) reportError(error)
          if (failed > 60) return set(true)
        }
        raf = requestAnimationFrame(draw)
      }
      raf = requestAnimationFrame(draw)
    } catch (error) {
      console.error(error)
      set(true)
    }
    return () => {
      cancelAnimationFrame(raf)
      unsubscribe?.()
      w?.close()
    }
  }, [p.matchId, build])
  return fail ? (
    <div className="arc-failure">
      The 3D view stopped. It needs WebGL 2. <button onClick={p.leave}>Leave room</button>
    </div>
  ) : (
    <canvas className="arc-scene" ref={ref} />
  )
}
