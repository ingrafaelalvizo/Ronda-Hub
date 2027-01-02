// The live preview of the wardrobe. One small renderer draws the turntable and, between frames, the option tiles.
import * as T from 'three'
import { Avatar, idle, stature, weaponShape, type Act, type Pose } from './avatar'
import { physics } from './ragdoll'
import { matter, repaint, type Matter } from './matter'
import { colorSlots, type Look } from './look'
import type { Tool } from './data'

export type Shot = 'full' | 'card' | 'head' | 'chest' | 'waist' | 'legs' | 'back' | 'face' | 'tool'
export type Motion = 'stand' | 'ready' | 'walk' | 'run' | 'wave' | 'dance'
type Job = { into: HTMLCanvasElement; look: Look; tool: Tool | null; shot: Shot; done?: () => void }
const { clamp, lerp } = T.MathUtils
// Height of the target as a share of the body, metres shown, turn.
const shots: Record<Shot, [at: number, tall: number, turn: number]> = {
  full: [0.47, 2.25, 0.42],
  card: [0.52, 2.02, 0.42],
  head: [0.915, 0.56, 0.5],
  face: [0.915, 0.4, 0.3],
  chest: [0.72, 0.92, 0.42],
  waist: [0.53, 0.72, 0.42],
  legs: [0.27, 1.12, 0.42],
  back: [0.55, 1.75, Math.PI - 0.55],
  tool: [0, 0, 0],
}
const fov = 24,
  half = Math.tan(T.MathUtils.degToRad(fov / 2))

function lights(scene: T.Scene, ink: number, shadow: boolean) {
  const sun = new T.DirectionalLight(0xfff1df, 3)
  sun.position.set(2.4, 4, -3.4)
  const rim = new T.DirectionalLight(ink, 2.1),
    fill = new T.DirectionalLight(0x9db8ff, 0.5)
  rim.position.set(-3, 2.6, 3.2)
  fill.position.set(-3.5, 1, -2)
  scene.add(new T.HemisphereLight(0xcfe0ff, 0x3d3a42, 1.25), sun, sun.target, rim, fill)
  if (!shadow) return
  sun.castShadow = true
  sun.shadow.mapSize.set(1024, 1024)
  Object.assign(sun.shadow.camera, { left: -1.7, right: 1.7, top: 2.2, bottom: -1.7, near: 0.5, far: 12 })
  sun.shadow.normalBias = 0.02
}
// A plinth with a measuring ring, drawn once.
function dial(ink: string) {
  const c = document.createElement('canvas'),
    g = c.getContext('2d')!
  c.width = c.height = 1024
  g.translate(512, 512)
  const glow = g.createRadialGradient(0, 0, 40, 0, 0, 510)
  glow.addColorStop(0, '#33363a')
  glow.addColorStop(0.55, '#1b1e21')
  glow.addColorStop(1, '#0c0e1000')
  g.fillStyle = glow
  g.fillRect(-512, -512, 1024, 1024)
  g.strokeStyle = ink
  for (const [r, w, a] of [
    [330, 3, 0.9],
    [352, 1.5, 0.35],
    [470, 1.5, 0.25],
  ]) {
    g.globalAlpha = a
    g.lineWidth = w
    g.beginPath()
    g.arc(0, 0, r, 0, 7)
    g.stroke()
  }
  for (let i = 0; i < 72; i++) {
    g.globalAlpha = i % 6 ? 0.3 : 0.85
    g.lineWidth = i % 6 ? 1.5 : 3
    g.beginPath()
    g.moveTo(0, 356)
    g.lineTo(0, i % 6 ? 368 : 384)
    g.stroke()
    g.rotate(Math.PI / 36)
  }
  const t = new T.CanvasTexture(c)
  t.colorSpace = T.SRGBColorSpace
  t.anisotropy = 4
  return t
}
function backdrop(ink: string, ground: string) {
  const c = document.createElement('canvas'),
    g = c.getContext('2d')!
  c.width = c.height = 256
  g.fillStyle = ground
  g.fillRect(0, 0, 256, 256)
  const a = g.createRadialGradient(128, 120, 8, 128, 120, 150)
  a.addColorStop(0, ink)
  a.addColorStop(1, '#0000')
  g.globalAlpha = 0.17
  g.fillStyle = a
  g.fillRect(0, 0, 256, 256)
  const t = new T.CanvasTexture(c)
  t.colorSpace = T.SRGBColorSpace
  return t
}

export class Booth {
  act: Act = 'none'
  motion: Motion = 'stand'
  still = false
  zoom = 1
  turn = 0 // dragged by the user, on top of the shot
  private shot: Shot = 'full'
  private r: T.WebGLRenderer
  private scene = new T.Scene()
  private tiles = new T.Scene()
  private cam = new T.PerspectiveCamera(fov, 1, 0.05, 40)
  private lens = new T.PerspectiveCamera(fov, 1, 0.02, 40)
  private hero: Avatar
  private extra = new Map<string, Avatar>() // models that pose for tiles
  private prop: T.Mesh<T.BufferGeometry, Matter>
  private propKey = ''
  private jobs: Job[] = []
  private raf = 0
  private last = 0
  private time = 0
  private clock = 0
  private view = { at: 0.5, tall: 2.25, turn: 0.42, k: 1 }
  private p: Pose = { ...idle }
  private look: Look
  private tool: Tool
  private drawn = false
  private watch: ResizeObserver
  private size = [1, 1]
  private textures: T.Texture[]
  private dirty = 8 // frames still to draw when motion is reduced
  constructor(
    private canvas: HTMLCanvasElement,
    look: Look,
    tool: Tool,
    ink: string,
    ground = '#0c0e10',
  ) {
    this.look = look
    this.tool = tool
    this.r = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
    this.r.setPixelRatio(Math.min(2, devicePixelRatio || 1))
    this.r.toneMapping = T.ACESFilmicToneMapping
    this.r.toneMappingExposure = 1.05
    this.r.shadowMap.enabled = true
    this.r.shadowMap.type = T.PCFShadowMap
    this.textures = [dial(ink), backdrop(ink, ground)]
    const color = new T.Color(ink).getHex()
    lights(this.scene, color, true)
    lights(this.tiles, color, false)
    this.scene.background = this.textures[1]
    this.tiles.background = new T.Color(0x16191c)
    const floor = new T.Mesh(
      new T.CircleGeometry(1.5, 64),
      new T.MeshStandardMaterial({
        map: this.textures[0],
        transparent: true,
        roughness: 0.7,
        emissive: 0xffffff,
        emissiveMap: this.textures[0],
        emissiveIntensity: 0.35,
      }),
    )
    floor.rotation.x = -Math.PI / 2
    floor.receiveShadow = true
    this.scene.add(floor)
    this.hero = new Avatar(look, tool)
    this.scene.add(this.hero.root)
    this.prop = new T.Mesh(new T.BufferGeometry(), matter({ rim: 0.12 }))
    this.prop.visible = false
    this.tiles.add(this.prop)
    this.view.k = stature(look)
    this.watch = new ResizeObserver(() => this.fit())
    this.watch.observe(canvas.parentElement!)
    this.fit()
    this.raf = requestAnimationFrame(this.frame)
  }
  private fit() {
    const box = this.canvas.parentElement!
    this.size = [Math.max(2, box.clientWidth), Math.max(2, box.clientHeight)]
    this.r.setSize(this.size[0], this.size[1], false)
    this.cam.aspect = this.size[0] / this.size[1]
    this.cam.updateProjectionMatrix()
    this.wake()
  }
  wake() {
    this.dirty = 8
  }
  set(look: Look, tool: Tool) {
    this.look = look
    this.tool = tool
    this.hero.set(look, tool)
    this.wake()
  }
  show(shot: Shot, drawn: boolean) {
    if (shot !== this.shot) {
      this.turn = 0
      this.zoom = 1
    }
    this.shot = shot
    this.drawn = drawn
    this.wake()
  }
  perform(act: Act) {
    this.act = act
    this.clock = 0
    this.wake()
  }
  // Tiles are drawn one per frame so the turntable never stops.
  request(jobs: Job[]) {
    this.jobs = jobs
  }
  private frame = (now: number) => {
    this.raf = requestAnimationFrame(this.frame)
    const dt = Math.min(0.05, (now - this.last) / 1000 || 0.016)
    this.last = now
    const job = this.jobs.shift()
    if (job?.into.isConnected) this.tile(job)
    else if (this.still && this.dirty <= 0) return
    this.dirty--
    if (!this.still) this.time += dt
    this.clock += dt
    this.pose(dt)
    const s = shots[this.shot],
      v = this.view,
      f = this.still ? 1 : 1 - Math.exp(-dt * 7)
    v.at = lerp(v.at, s[0], f)
    v.tall = lerp(v.tall, s[1] / this.zoom, f)
    v.turn = lerp(v.turn, s[2] + this.turn, this.still ? 1 : 1 - Math.exp(-dt * 11))
    v.k = lerp(v.k, stature(this.look), f)
    this.aim(this.cam, v.at, v.tall, v.k, this.cam.aspect)
    this.hero.root.rotation.y = v.turn
    this.r.setRenderTarget(null)
    this.r.setScissorTest(false)
    this.r.setViewport(0, 0, this.size[0], this.size[1])
    this.r.render(this.scene, this.cam)
  }
  private aim(cam: T.PerspectiveCamera, at: number, tall: number, k: number, aspect: number) {
    // Short characters are shown a little larger than life, so tiles stay readable.
    const y = at * 1.8 * k,
      far = (Math.max(tall, (tall * 0.55) / aspect) * lerp(1, k, tall > 1.5 ? 0.35 : 1)) / (2 * half)
    cam.position.set(0, y + far * 0.06, -far)
    cam.lookAt(0, y, 0)
  }
  private pose(dt: number) {
    const p = this.p,
      m = this.motion
    Object.assign(p, idle)
    p.drawn = this.drawn || m === 'ready'
    p.speed = m === 'walk' ? 1.5 : m === 'run' ? 6 : 0
    p.dz = p.speed ? -1 : 0
    if (this.act !== 'none') {
      const loop = this.act === 'lightning' || this.act === 'choke' || this.act === 'flame' ? 2.6 : 1.9,
        t = this.still ? 0.3 : this.clock % loop
      if (t < loop - 0.8) {
        p.act = this.act
        p.actT = t
      }
    } else if (m === 'wave' || m === 'dance') {
      p.act = m
      p.actT = this.clock % 3
    }
    // Without motion the pose settles at once.
    // The feet must find this stage, not the hills of the planet the player stands on.
    const terrain = physics.terrain
    physics.terrain = undefined
    for (let i = this.still ? 12 : 1; i > 0; i--) this.hero.pose(p, this.still ? 0.05 : dt, this.time)
    physics.terrain = terrain
  }
  private tile({ into, look, tool, shot, done }: Job) {
    const ratio = this.r.getPixelRatio(),
      w = Math.round(into.clientWidth * Math.min(1.5, ratio)),
      h = Math.round(into.clientHeight * Math.min(1.5, ratio))
    if (!w || !h) return
    if (into.width !== w) into.width = w
    if (into.height !== h) into.height = h
    for (const a of this.extra.values()) a.root.visible = false
    this.prop.visible = shot === 'tool'
    this.lens.aspect = w / h
    this.lens.updateProjectionMatrix()
    if (shot === 'tool' && tool) {
      const key = tool + '/' + look.hilt
      if (key !== this.propKey) {
        this.prop.geometry.dispose()
        this.prop.geometry = weaponShape(look, tool)
        this.prop.geometry.computeBoundingBox()
        this.propKey = key
      }
      repaint(
        this.prop.material,
        colorSlots.map((c) => look.colors[c]),
      )
      const box = this.prop.geometry.boundingBox!,
        mid = box.getCenter(new T.Vector3()),
        span = box.getSize(new T.Vector3()),
        far = Math.max((span.z * 1.12) / this.lens.aspect, span.y * 1.5) / (2 * half) + span.x
      this.lens.position.set(mid.x + far * 0.94, mid.y + far * 0.26, mid.z - far * 0.22)
      this.lens.lookAt(mid)
    } else {
      const kind = shot === 'head' || shot === 'face' ? 'bust' : 'lite'
      let a = this.extra.get(kind)
      if (!a) {
        this.extra.set(kind, (a = new Avatar(look, tool, { [kind]: true })))
        this.tiles.add(a.root)
      } else a.set(look, tool)
      a.root.visible = true
      const s = shots[shot]
      a.root.rotation.y = s[2]
      const terrain = physics.terrain
      physics.terrain = undefined
      for (let i = 0; i < 4; i++) a.pose(idle, 0.1, 2)
      physics.terrain = terrain
      this.aim(this.lens, s[0], s[1], stature(look), this.lens.aspect)
    }
    const cw = w / ratio,
      ch = h / ratio,
      y = this.size[1] - ch
    this.r.setScissorTest(true)
    this.r.setViewport(0, y, cw, ch)
    this.r.setScissor(0, y, cw, ch)
    this.r.render(this.tiles, this.lens)
    into.getContext('2d')!.drawImage(this.canvas, 0, 0, w, h, 0, 0, w, h)
    into.dataset.ready = ''
    done?.()
  }
  spin(dx: number) {
    this.turn += dx
    this.wake()
  }
  dolly(by: number) {
    this.zoom = clamp(this.zoom * by, 0.75, 3)
    this.wake()
  }
  dispose() {
    cancelAnimationFrame(this.raf)
    this.watch.disconnect()
    this.hero.dispose()
    this.extra.forEach((a) => a.dispose())
    this.prop.geometry.dispose()
    this.prop.material.dispose()
    this.textures.forEach((t) => t.dispose())
    for (const s of [this.scene, this.tiles])
      s.traverse((o) => {
        if (o instanceof T.DirectionalLight) o.shadow.map?.dispose()
        if (o instanceof T.Mesh && !(o instanceof T.SkinnedMesh)) {
          o.geometry.dispose()
          ;(o.material as T.Material).dispose()
        }
      })
    // A later renderer on this canvas gets the same context, so leave its upload settings as they were.
    const gl = this.r.getContext()
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false)
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false)
    this.r.dispose()
    // Browsers keep only a few 3D contexts alive and drop the oldest, which would be the game. Free this one now,
    // unless the canvas is still on the page and about to be used again.
    setTimeout(() => {
      if (!this.canvas.isConnected) this.r.forceContextLoss()
    })
  }
}
