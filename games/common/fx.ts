// GPU billboards for smoke, sparks, splashes and glows, plus camera-facing or ground-aligned ribbons.
import * as T from 'three'

const cells = { glow: 0, smoke: 1, spark: 2, ring: 3, star: 4, chip: 5, drop: 6, flame: 7 } as const
export type Sprite = keyof typeof cells
export type Emit = {
  sprite?: Sprite
  n?: number
  color?: number | number[] // one value is picked per particle
  to?: number // color at the end of life
  size?: number
  grow?: number // size multiplier at the end of life
  life?: number
  speed?: number
  dir?: [number, number, number]
  spread?: number // 0 follows dir, 1 is a full sphere
  gravity?: number
  drag?: number
  spin?: number
  area?: number // random start radius
  alpha?: number
  add?: number // 0 blends like paint, 1 adds light
  stretch?: number // seconds of motion drawn as a streak
  floor?: number // bounce height
  hdr?: number // brightness multiplier, over 1 blooms
}
// Tuned starting points. Spread one into `emit` and override what you need.
export const presets = {
  dust: { sprite: 'smoke', n: 8, color: [0xd8cbb4, 0xc4b49a], size: 0.5, grow: 2.6, life: 0.8, speed: 1.6, spread: 0.7, dir: [0, 1, 0], gravity: -0.4, drag: 2.4, alpha: 0.5 },
  smoke: { sprite: 'smoke', n: 6, color: [0x5b6068, 0x3f444d], to: 0x9298a3, size: 0.8, grow: 3.2, life: 1.8, speed: 1.4, spread: 0.45, dir: [0, 1, 0], gravity: -1.2, drag: 1.2, alpha: 0.6 },
  steam: { sprite: 'smoke', n: 5, color: 0xffffff, size: 0.35, grow: 4, life: 1, speed: 2.4, spread: 0.3, dir: [0, 1, 0], gravity: -1.5, drag: 1.8, alpha: 0.5 },
  fire: { sprite: 'flame', n: 10, color: [0xffc24a, 0xff7a2a], to: 0xd12f10, size: 0.7, grow: 0.3, life: 0.5, speed: 2, spread: 0.35, dir: [0, 1, 0], gravity: -3, drag: 1.5, add: 0.9, hdr: 2.6 },
  sparks: { sprite: 'spark', n: 18, color: [0xffe08a, 0xffb347], to: 0xff5a1f, size: 0.055, life: 0.55, speed: 8, spread: 0.8, dir: [0, 1, 0], gravity: 16, drag: 0.6, add: 1, stretch: 0.045, hdr: 4 },
  magic: { sprite: 'star', n: 14, color: [0x8df5ff, 0xffffff], size: 0.24, grow: 0.1, life: 0.9, speed: 3, spread: 1, gravity: 0, drag: 2.5, add: 1, spin: 5, hdr: 2.4 },
  splash: { sprite: 'drop', n: 22, color: [0xf2ffff, 0xbdf0ff], size: 0.16, life: 0.75, speed: 6, spread: 0.45, dir: [0, 1, 0], gravity: 15, drag: 0.4, alpha: 0.95, stretch: 0.02 },
  foam: { sprite: 'smoke', n: 5, color: 0xffffff, size: 0.45, grow: 2.2, life: 0.9, speed: 0.8, spread: 0.5, dir: [0, 1, 0], gravity: 0.6, drag: 2, alpha: 0.6 },
  confetti: { sprite: 'chip', n: 60, color: [0xff5d5d, 0xffc93c, 0x4fd1a5, 0x4aa8ff, 0xb57bff], size: 0.17, life: 2.6, speed: 8, spread: 0.55, dir: [0, 1, 0], gravity: 6, drag: 1.6, spin: 9 },
  shock: { sprite: 'ring', n: 1, color: 0xffffff, size: 0.6, grow: 8, life: 0.42, speed: 0, alpha: 0.8, add: 0.7, hdr: 1.6 },
  flash: { sprite: 'glow', n: 1, color: 0xfff1cc, size: 1.6, grow: 0.4, life: 0.12, speed: 0, add: 1, hdr: 5 },
  embers: { sprite: 'glow', n: 8, color: [0xffa047, 0xff6b2d], size: 0.07, grow: 0.2, life: 1.8, speed: 1.6, spread: 0.6, dir: [0, 1, 0], gravity: -0.9, drag: 0.8, add: 1, hdr: 4 },
  leaves: { sprite: 'chip', n: 5, color: [0x7cbf4a, 0xd98f3e, 0xc95b34], size: 0.14, life: 3, speed: 1.4, spread: 0.9, gravity: 1, drag: 1.4, spin: 4 },
} satisfies Record<string, Emit>
export type Preset = keyof typeof presets

function atlas() {
  const s = 128,
    canvas = document.createElement('canvas')
  canvas.width = s * 4
  canvas.height = s * 2
  const g = canvas.getContext('2d')!
  const cell = (i: number, draw: () => void) => {
    g.save()
    g.translate((i % 4) * s + s / 2, Math.floor(i / 4) * s + s / 2)
    g.beginPath()
    g.rect(-s / 2, -s / 2, s, s)
    g.clip()
    draw()
    g.restore()
  }
  const radial = (r: number, stops: [number, string][], x = 0, y = 0) => {
    const f = g.createRadialGradient(x, y, 0, x, y, r)
    for (const [k, c] of stops) f.addColorStop(k, c)
    g.fillStyle = f
    g.fillRect(-s / 2, -s / 2, s, s)
  }
  cell(0, () => radial(62, [[0, '#ffff'], [0.18, '#fffd'], [0.45, '#fff5'], [1, '#fff0']]))
  cell(1, () => {
    // Overlapping puffs with a lit upper edge.
    let seed = 5
    const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647
    for (let i = 0; i < 46; i++) {
      const a = r() * 6.28,
        d = Math.sqrt(r()) * 32,
        q = 13 + r() * 15,
        x = Math.cos(a) * d,
        y = Math.sin(a) * d
      const v = Math.round(205 + 50 * Math.max(0, Math.min(1, 0.5 - y / 60 - x / 130)))
      const f = g.createRadialGradient(x - q * 0.2, y - q * 0.3, 0, x, y, q)
      f.addColorStop(0, `rgba(${v},${v},${v},.34)`)
      f.addColorStop(1, `rgba(${v - 40},${v - 40},${v - 34},0)`)
      g.fillStyle = f
      g.beginPath()
      g.arc(x, y, q, 0, 7)
      g.fill()
    }
  })
  cell(2, () => {
    g.scale(0.34, 1)
    radial(62, [[0, '#ffff'], [0.4, '#fffc'], [1, '#fff0']])
  })
  cell(3, () => radial(62, [[0.55, '#fff0'], [0.8, '#fff9'], [0.88, '#ffff'], [0.94, '#fff8'], [1, '#fff0']]))
  cell(4, () => {
    g.fillStyle = '#fff'
    g.beginPath()
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4,
        r = i % 2 ? 9 : 58
      g.lineTo(Math.cos(a) * r, Math.sin(a) * r)
    }
    g.fill()
    radial(26, [[0, '#ffff'], [1, '#fff0']])
  })
  cell(5, () => {
    g.fillStyle = '#fff'
    g.fillRect(-34, -24, 68, 48)
  })
  cell(6, () => {
    g.beginPath()
    g.arc(0, 0, 44, 0, 7)
    g.fillStyle = '#fffd'
    g.fill()
    g.beginPath()
    g.arc(-12, -14, 15, 0, 7)
    g.fillStyle = '#fff'
    g.fill()
  })
  cell(7, () => {
    const f = g.createRadialGradient(0, 18, 4, 0, 6, 54)
    f.addColorStop(0, '#fff')
    f.addColorStop(0.4, '#fffc')
    f.addColorStop(1, '#fff0')
    g.fillStyle = f
    g.beginPath()
    g.moveTo(0, -62)
    g.bezierCurveTo(26, -22, 46, 6, 34, 34)
    g.bezierCurveTo(22, 62, -22, 62, -34, 34)
    g.bezierCurveTo(-46, 6, -20, -18, 0, -62)
    g.fill()
  })
  const t = new T.CanvasTexture(canvas)
  t.colorSpace = T.NoColorSpace
  t.generateMipmaps = true
  t.minFilter = T.LinearMipmapLinearFilter
  return t
}
const stride = 20 // floats per particle on the CPU
export class Particles {
  readonly mesh: T.Mesh<T.InstancedBufferGeometry, T.ShaderMaterial>
  private data: Float32Array
  private count = 0
  private place: T.InstancedBufferAttribute
  private tint: T.InstancedBufferAttribute
  private motion: T.InstancedBufferAttribute
  private c = new T.Color()
  private d = new T.Color()
  density = 1
  constructor(
    scene: T.Scene,
    private max = 3000,
  ) {
    this.data = new Float32Array(max * stride)
    const quad = new T.PlaneGeometry(1, 1),
      geometry = new T.InstancedBufferGeometry()
    geometry.setAttribute('position', quad.getAttribute('position'))
    geometry.setAttribute('uv', quad.getAttribute('uv'))
    geometry.setIndex(quad.index)
    const attribute = (size: number) => {
      const a = new T.InstancedBufferAttribute(new Float32Array(max * size), size)
      a.setUsage(T.DynamicDrawUsage)
      return a
    }
    geometry.setAttribute('place', (this.place = attribute(4))) // xyz, size
    geometry.setAttribute('tint', (this.tint = attribute(4))) // premultiplied rgb, alpha
    geometry.setAttribute('motion', (this.motion = attribute(4))) // streak xyz, cell + rotation
    geometry.instanceCount = 0
    this.mesh = new T.Mesh(
      geometry,
      new T.ShaderMaterial({
        uniforms: { atlas: { value: atlas() } },
        transparent: true,
        depthWrite: false,
        blending: T.CustomBlending,
        blendSrc: T.OneFactor,
        blendDst: T.OneMinusSrcAlphaFactor,
        vertexShader: `attribute vec4 place, tint, motion; varying vec2 vUv; varying vec4 vTint;
          void main(){
            float cell = floor(motion.w / 10.), turn = motion.w - cell * 10.;
            vec4 view = modelViewMatrix * vec4(place.xyz, 1.);
            vec2 p = position.xy * place.w; vec3 streak = (modelViewMatrix * vec4(motion.xyz, 0.)).xyz; float len = length(streak.xy);
            if (len > .0001) { vec2 along = streak.xy / len; p = along * position.y * (place.w + len) + vec2(along.y, -along.x) * position.x * place.w; }
            else { float s = sin(turn), c = cos(turn); p = mat2(c, s, -s, c) * p; }
            view.xy += p; gl_Position = projectionMatrix * view;
            vUv = (vec2(mod(cell, 4.), 1. - floor(cell / 4.)) + uv) / vec2(4., 2.); vTint = tint;
          }`,
        fragmentShader: `uniform sampler2D atlas; varying vec2 vUv; varying vec4 vTint;
          void main(){ vec4 t = texture2D(atlas, vUv); if (t.a < .004) discard; gl_FragColor = vec4(vTint.rgb * t.rgb * t.a, vTint.a * t.a); }`,
      }),
    )
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = 50
    scene.add(this.mesh)
  }
  // `fx.burst('sparks', x, y, z, { n: 30, color: 0x55ddff })`
  burst(preset: Preset, x: number, y: number, z: number, o: Emit = {}) {
    this.emit(x, y, z, { ...presets[preset], ...o } as Emit)
  }
  emit(x: number, y: number, z: number, e: Emit) {
    const amount = e.n ?? 1,
      total = amount > 3 ? Math.max(1, Math.round(amount * this.density)) : amount
    const [dx, dy, dz] = e.dir ?? [0, 1, 0],
      long = Math.hypot(dx, dy, dz) || 1
    const spread = e.spread ?? 1,
      area = e.area ?? 0,
      life = e.life ?? 1
    for (let k = 0; k < total; k++) {
      // Replace the oldest slots after the pool fills up.
      const i = (this.count < this.max ? this.count++ : Math.floor(Math.random() * this.max)) * stride,
        d = this.data
      const a = Math.random() * 6.2832,
        u = Math.random() * 2 - 1,
        r = Math.sqrt(1 - u * u)
      let vx = (dx / long) * (1 - spread) + Math.cos(a) * r * spread,
        vy = (dy / long) * (1 - spread) + u * spread,
        vz = (dz / long) * (1 - spread) + Math.sin(a) * r * spread
      const m = ((e.speed ?? 0) * (0.45 + Math.random() * 0.75)) / (Math.hypot(vx, vy, vz) || 1)
      vx *= m
      vy *= m
      vz *= m
      const q = area * Math.sqrt(Math.random()),
        b = Math.random() * 6.2832
      d[i] = x + Math.cos(b) * q
      d[i + 1] = y
      d[i + 2] = z + Math.sin(b) * q
      d[i + 3] = vx
      d[i + 4] = vy
      d[i + 5] = vz
      d[i + 6] = 0
      d[i + 7] = life * (0.7 + Math.random() * 0.6)
      d[i + 8] = (e.size ?? 0.3) * (0.7 + Math.random() * 0.6)
      d[i + 9] = e.grow ?? 1
      const color = Array.isArray(e.color) ? e.color[Math.floor(Math.random() * e.color.length)] : (e.color ?? 0xffffff)
      d[i + 10] = color
      d[i + 11] = e.to ?? color
      d[i + 12] = e.gravity ?? 0
      d[i + 13] = e.drag ?? 0
      d[i + 14] = (e.spin ?? 0.6) * (Math.random() * 2 - 1)
      d[i + 15] = Math.random() * 6.28
      d[i + 16] = e.alpha ?? 1
      d[i + 17] = (e.add ?? 0) + cells[e.sprite ?? 'glow'] * 10
      d[i + 18] = (e.hdr ?? 1) + Math.min(0.5, e.stretch ?? 0) * 100 * 100
      d[i + 19] = e.floor ?? -1e9
    }
  }
  update(dt: number) {
    const d = this.data
    let n = 0
    for (let k = 0; k < this.count; k++) {
      const i = k * stride,
        age = (d[i + 6] += dt)
      if (age >= d[i + 7]) continue
      const j = n * stride
      if (i !== j) d.copyWithin(j, i, i + stride)
      const damp = Math.exp(-d[j + 13] * dt)
      d[j + 3] *= damp
      d[j + 4] = d[j + 4] * damp - d[j + 12] * dt
      d[j + 5] *= damp
      d[j] += d[j + 3] * dt
      d[j + 1] += d[j + 4] * dt
      d[j + 2] += d[j + 5] * dt
      if (d[j + 1] < d[j + 19]) {
        d[j + 1] = d[j + 19]
        d[j + 4] = Math.abs(d[j + 4]) * 0.35
      }
      d[j + 15] += d[j + 14] * dt
      const f = d[j + 6] / d[j + 7],
        packed = d[j + 18],
        stretch = Math.floor(packed / 100) / 100,
        hdr = packed - Math.floor(packed / 100) * 100
      const cell = Math.floor(d[j + 17] / 10),
        add = d[j + 17] - cell * 10
      const alpha = d[j + 16] * Math.min(1, f * 14) * (1 - f * f)
      this.c.setHex(d[j + 10])
      if (d[j + 11] !== d[j + 10]) this.c.lerp(this.d.setHex(d[j + 11]), f)
      this.place.setXYZW(n, d[j], d[j + 1], d[j + 2], d[j + 8] * (1 + (d[j + 9] - 1) * (1 - (1 - f) * (1 - f))))
      this.tint.setXYZW(n, this.c.r * alpha * hdr, this.c.g * alpha * hdr, this.c.b * alpha * hdr, alpha * (1 - add))
      const turn = ((d[j + 15] % 6.2832) + 6.2832) % 6.2832
      this.motion.setXYZW(n, d[j + 3] * stretch, d[j + 4] * stretch, d[j + 5] * stretch, cell * 10 + turn)
      n++
    }
    this.count = n
    this.mesh.geometry.instanceCount = n
    this.mesh.visible = n > 0
    if (!n) return
    for (const a of [this.place, this.tint, this.motion]) {
      a.clearUpdateRanges()
      a.addUpdateRange(0, n * 4)
      a.needsUpdate = true
    }
  }
  clear() {
    this.count = 0
  }
  dispose() {
    this.mesh.geometry.dispose()
    this.mesh.material.uniforms.atlas.value.dispose()
    this.mesh.material.dispose()
  }
}

// Strip that follows a moving point. Pass a normal for skid marks and wakes, or omit it to face the camera.
export class Ribbon {
  readonly mesh: T.Mesh<T.BufferGeometry, T.ShaderMaterial>
  private points: { p: T.Vector3; w: number; t: number; cut: boolean }[] = []
  constructor(
    scene: T.Object3D,
    readonly o: {
      color: number
      width?: number
      life?: number
      max?: number
      normal?: T.Vector3
      hdr?: number
      add?: boolean
      alpha?: number
    },
  ) {
    const max = (o.max ??= 60)
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.BufferAttribute(new Float32Array(max * 6), 3).setUsage(T.DynamicDrawUsage))
    g.setAttribute('fade', new T.BufferAttribute(new Float32Array(max * 4), 2).setUsage(T.DynamicDrawUsage))
    const index = []
    for (let i = 0; i < max - 1; i++) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2)
    g.setIndex(index)
    this.mesh = new T.Mesh(
      g,
      new T.ShaderMaterial({
        uniforms: { color: { value: new T.Color(o.color).multiplyScalar(o.hdr ?? 1) }, alpha: { value: o.alpha ?? 1 } },
        transparent: true,
        depthWrite: false,
        side: T.DoubleSide,
        blending: o.add ? T.AdditiveBlending : T.NormalBlending,
        polygonOffset: !!o.normal,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
        vertexShader:
          'attribute vec2 fade; varying vec2 f; void main(){ f = fade; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
        fragmentShader:
          'uniform vec3 color; uniform float alpha; varying vec2 f; void main(){ float e = 1. - pow(abs(f.y), 3.); gl_FragColor = vec4(color, alpha * f.x * e); }',
      }),
    )
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = o.normal ? 5 : 45
    scene.add(this.mesh)
  }
  // `width` scales this section. Call `lift()` before a new disconnected stroke.
  push(x: number, y: number, z: number, now: number, width = 1) {
    const last = this.points.at(-1)
    if (last && !last.cut && last.p.distanceToSquared(new T.Vector3(x, y, z)) < 0.0025) return
    this.points.push({ p: new T.Vector3(x, y, z), w: width, t: now, cut: false })
    if (this.points.length > this.o.max!) this.points.shift()
  }
  lift() {
    const last = this.points.at(-1)
    if (last) last.cut = true
  }
  update(now: number, camera: T.Camera) {
    const life = this.o.life ?? 0.5,
      list = this.points
    while (list.length && now - list[0].t > life) list.shift()
    this.mesh.visible = list.length > 1
    if (list.length < 2) return
    const pos = this.mesh.geometry.getAttribute('position') as T.BufferAttribute,
      fade = this.mesh.geometry.getAttribute('fade') as T.BufferAttribute
    const along = new T.Vector3(),
      side = new T.Vector3(),
      eye = new T.Vector3()
    list.forEach((q, i) => {
      const prev = list[i && !list[i - 1].cut ? i - 1 : i],
        next = list[!q.cut && i + 1 < list.length ? i + 1 : i]
      along.copy(next.p).sub(prev.p)
      if (this.o.normal) side.copy(along).cross(this.o.normal)
      else side.copy(along).cross(eye.copy(camera.position).sub(q.p))
      side.normalize().multiplyScalar((this.o.width ?? 0.2) * 0.5 * q.w)
      pos.setXYZ(i * 2, q.p.x + side.x, q.p.y + side.y, q.p.z + side.z)
      pos.setXYZ(i * 2 + 1, q.p.x - side.x, q.p.y - side.y, q.p.z - side.z)
      const a = q.cut ? 0 : Math.max(0, 1 - (now - q.t) / life) * Math.min(1, q.w * 1.5)
      fade.setXY(i * 2, a, 1)
      fade.setXY(i * 2 + 1, a, -1)
    })
    this.mesh.geometry.setDrawRange(0, (list.length - 1) * 6)
    pos.needsUpdate = fade.needsUpdate = true
  }
  dispose() {
    this.mesh.removeFromParent()
    this.mesh.geometry.dispose()
    this.mesh.material.dispose()
  }
}

// Crisp world-space text. Use for names, damage numbers and signs.
export function label(
  text: string,
  o: { color?: string; size?: number; font?: string; stroke?: string; plate?: string } = {},
) {
  const canvas = document.createElement('canvas'),
    g = canvas.getContext('2d')!
  const font = o.font ?? "800 56px 'Outfit Variable','Nunito Sans Variable',sans-serif"
  g.font = font
  canvas.width = Math.ceil(g.measureText(text).width + 44)
  canvas.height = 84
  g.font = font
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  if (o.plate) {
    g.fillStyle = o.plate
    g.beginPath()
    g.roundRect(2, 4, canvas.width - 4, 76, 24)
    g.fill()
  }
  if (o.stroke !== '') {
    g.strokeStyle = o.stroke ?? '#101523d9'
    g.lineWidth = 11
    g.lineJoin = 'round'
    g.strokeText(text, canvas.width / 2, 44)
  }
  g.fillStyle = o.color ?? '#fff'
  g.fillText(text, canvas.width / 2, 44)
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  const s = new T.Sprite(new T.SpriteMaterial({ map, depthWrite: false, fog: false }))
  s.scale.set(((o.size ?? 0.5) * canvas.width) / 84, o.size ?? 0.5, 1)
  s.renderOrder = 60
  return s
}
