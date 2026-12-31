// Pixel-art stage. Games draw into low-resolution 2D layers. WebGL adds lights, bloom and crisp scaling.
import { useEffect, useRef, useState } from 'react'
import type { GameProps } from '../../packages/game-sdk'
import { Sound } from './audio'
import { clamp } from './net'
import './stage.css'

type G = CanvasRenderingContext2D
// Hue-shifted ramps from dark to light. Index with ramp.wood[2]. Shared ramps keep scenes coherent.
export const ramp = {
  ink: ['#0d0b1a', '#191530', '#272145', '#3a3160', '#544a7d', '#776d9e'],
  steel: ['#1d2438', '#313d57', '#4c5d79', '#71869c', '#9fb3bf', '#d5e2e1'],
  wood: ['#2b1720', '#4a2830', '#74403a', '#a2614a', '#cb8b5c', '#ecbd80'],
  brick: ['#2f1428', '#5a2236', '#8c3541', '#bb5349', '#de7f5b', '#f5b380'],
  leaf: ['#10262e', '#1b4440', '#2c6a4b', '#4d9550', '#86bd58', '#c9e07a'],
  water: ['#131f45', '#1d3b70', '#25639a', '#3495bd', '#63c8d4', '#b3f0e4'],
  gold: ['#4a2130', '#824032', '#c06f34', '#eda33c', '#fcd35c', '#fff3a8'],
  red: ['#360f2b', '#6b1a38', '#a82a41', '#dd4a48', '#f77f5e', '#ffc095'],
  pink: ['#3a164a', '#6f2467', '#ae3c82', '#e0629a', '#f79ab5', '#ffd4d6'],
  purple: ['#1f1445', '#3a2273', '#5e3aa3', '#8a5fce', '#b993ea', '#e6cbf9'],
  skin: ['#4d2432', '#7f4540', '#b36f53', '#dc9c70', '#f3c597', '#ffe5c4'],
  paper: ['#5b4a56', '#8a7674', '#b9a693', '#dccdb0', '#f2e8cd', '#fffbe9'],
  mint: ['#0e2c3b', '#13535a', '#1c8377', '#36b58f', '#76e0a5', '#cbfbc8'],
} as const
export type Sheet = { image: HTMLCanvasElement; w: number; h: number; n: number; flash?: HTMLCanvasElement }
// Draw helpers that stay on whole pixels.
export class Px {
  constructor(readonly g: G) {}
  box(x: number, y: number, w: number, h: number, color: string) {
    this.g.fillStyle = color
    this.g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h))
    return this
  }
  dot(x: number, y: number, color: string) {
    return this.box(x, y, 1, 1, color)
  }
  frame(x: number, y: number, w: number, h: number, color: string) {
    return this.box(x, y, w, 1, color).box(x, y + h - 1, w, 1, color).box(x, y, 1, h, color).box(x + w - 1, y, 1, h, color)
  }
  // Rounded block with a lit top-left and shaded bottom-right. `r` is a ramp and `k` its middle tone.
  block(x: number, y: number, w: number, h: number, r: readonly string[], k = 2) {
    this.box(x + 1, y, w - 2, h, r[k]).box(x, y + 1, w, h - 2, r[k])
    this.box(x + 1, y, w - 2, 1, r[Math.min(5, k + 2)]).box(x, y + 1, 1, h - 2, r[Math.min(5, k + 1)])
    return this.box(x + 1, y + h - 1, w - 2, 1, r[Math.max(0, k - 2)]).box(x + w - 1, y + 1, 1, h - 2, r[Math.max(0, k - 1)])
  }
  line(x: number, y: number, x2: number, y2: number, color: string, t = 1) {
    const n = Math.max(Math.abs(x2 - x), Math.abs(y2 - y), 1)
    for (let i = 0; i <= n; i++) this.box(x + ((x2 - x) * i) / n, y + ((y2 - y) * i) / n, t, t, color)
    return this
  }
  oval(x: number, y: number, rx: number, ry: number, color: string) {
    for (let i = -Math.floor(ry); i <= ry; i++) {
      const r = Math.round(rx * Math.sqrt(Math.max(0, 1 - (i * i) / (ry * ry || 1))))
      this.box(x - r, y + i, r * 2 + 1, 1, color)
    }
    return this
  }
  // Checkerboard transition between two tones. `amount` 0..4 selects density.
  dither(x: number, y: number, w: number, h: number, color: string, amount = 2) {
    this.g.fillStyle = color
    const bayer = [0, 2, 3, 1]
    for (let i = 0; i < w; i++)
      for (let j = 0; j < h; j++)
        if (bayer[((x + i) & 1) + ((y + j) & 1) * 2] < amount) this.g.fillRect(x + i, y + j, 1, 1)
    return this
  }
  // Multi-line sprite map. Each character indexes `colors`, spaces stay clear.
  map(x: number, y: number, rows: string[], colors: Record<string, string>, flip = false) {
    rows.forEach((row, j) => {
      for (let i = 0; i < row.length; i++) {
        const c = colors[row[flip ? row.length - 1 - i : i]]
        if (c) this.dot(x + i, y + j, c)
      }
    })
    return this
  }
}
// Prerender an animation strip once. Frames get a one-pixel outline when `outline` is set.
export function sheet(w: number, h: number, n: number, draw: (p: Px, frame: number) => void, outline?: string): Sheet {
  const image = document.createElement('canvas')
  image.width = w * n
  image.height = h
  const g = image.getContext('2d')!
  for (let i = 0; i < n; i++) {
    const cell = document.createElement('canvas')
    cell.width = w
    cell.height = h
    draw(new Px(cell.getContext('2d')!), i)
    if (outline) {
      const mask = document.createElement('canvas')
      mask.width = w
      mask.height = h
      const m = mask.getContext('2d')!
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) m.drawImage(cell, dx, dy)
      m.globalCompositeOperation = 'source-in'
      m.fillStyle = outline
      m.fillRect(0, 0, w, h)
      g.drawImage(mask, i * w, 0)
    }
    g.drawImage(cell, i * w, 0)
  }
  const flash = document.createElement('canvas')
  flash.width = image.width
  flash.height = h
  const f = flash.getContext('2d')!
  f.drawImage(image, 0, 0)
  f.globalCompositeOperation = 'source-in'
  f.fillStyle = '#fff'
  f.fillRect(0, 0, flash.width, h)
  return { image, w, h, n, flash }
}
type Bit = {
  x: number; y: number; z: number; vx: number; vy: number; vz: number; t: number; life: number
  colors: readonly string[]; size: number; gravity: number; drag: number; glow: boolean
}
export type Burst = {
  n?: number; colors?: readonly string[]; speed?: number; up?: number; life?: number; size?: number
  gravity?: number; drag?: number; glow?: boolean; area?: number; angle?: number; spread?: number; z?: number
}
const reserved = ['Tab', 'Escape', 'F5', 'F11', 'F12']
const padKeys = [
  'Space', 'KeyC', 'KeyE', 'KeyF', 'KeyQ', 'KeyR', 'Mouse2', 'Mouse0',
  'KeyV', '', 'ShiftLeft', 'KeyG', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
]
export class PixelView {
  w = 480
  h = 270
  // World layers. `g` is lit. `glow` ignores darkness and blooms. `top` draws above lighting (labels, cursors).
  g: G
  glow: G
  top: G
  px: Px
  audio = new Sound()
  cam = { x: 0, y: 0 } // world position of the screen center
  ambient: [number, number, number] = [1, 1, 1]
  grade = { bloom: 0.9, vignette: 0.32, saturation: 1.08, contrast: 1.05, scan: 0, warmth: 0 }
  keys = new Set<string>()
  mouse = { x: 0, y: 0, down: false, right: false, over: false } // world pixels
  onKey?: (k: string) => void
  onUp?: (k: string) => void
  onPointer?: (phase: 'down' | 'move' | 'up' | 'cancel', button: number, e: PointerEvent | undefined) => void
  onWheel?: (d: number) => void
  padMap = [...padKeys]
  stick = { x: 0, y: 0 }
  scale = 3
  private lights: G
  private bits: Bit[] = []
  private trauma = 0
  private ox = 0
  private oy = 0
  private gl: WebGL2RenderingContext
  private textures: WebGLTexture[] = []
  private program: WebGLProgram
  private uniforms = new Map<string, WebGLUniformLocation | null>()
  private small: G
  private stop = new AbortController()
  private padDown = new Set<string>()
  get props() {
    return this.get()
  }
  get s() {
    return this.props.state
  }
  get id() {
    return this.props.me.id
  }
  send = (data: unknown) => this.props.send(data)
  constructor(
    readonly canvas: HTMLCanvasElement,
    readonly get: () => GameProps,
    readonly tall = 270, // logical height. Width follows the window
  ) {
    const layer = () => document.createElement('canvas').getContext('2d')!
    this.g = layer()
    this.glow = layer()
    this.top = layer()
    this.lights = layer()
    this.small = layer()
    this.px = new Px(this.g)
    const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'high-performance' })
    if (!gl) throw Error('WebGL 2 unavailable')
    this.gl = gl
    const compile = (type: number, text: string) => {
      const s = gl.createShader(type)!
      gl.shaderSource(s, '#version 300 es\nprecision highp float;' + text)
      gl.compileShader(s)
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(s) || 'shader')
      return s
    }
    const p = (this.program = gl.createProgram()!)
    gl.attachShader(p, compile(gl.VERTEX_SHADER, 'out vec2 uv; void main(){ vec2 p = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.; uv = vec2(p.x, 1. - p.y); gl_Position = vec4(p * 2. - 1., 0, 1); }'))
    gl.attachShader(
      p,
      compile(
        gl.FRAGMENT_SHADER,
        `in vec2 uv; out vec4 color; uniform sampler2D base, light, glow, blur, top; uniform vec2 size, screen; uniform vec3 ambient; uniform float bloom, vignette, saturation, contrast, scan, warmth;
        vec2 crisp(vec2 u){ vec2 p = u * size, w = max(fwidth(p), 1e-5), s = floor(p + .5); return (s + clamp((p - s) / w, -.5, .5)) / size; }
        void main(){
          vec2 u = crisp(uv);
          vec3 b = texture(base, u).rgb, l = ambient + texture(light, uv).rgb * 2.2;
          vec3 c = b * mix(l, l * vec3(1.04, 1., .95), warmth);
          vec4 g = texture(glow, u); c = mix(c, g.rgb, g.a);
          vec4 halo = texture(blur, uv); c += halo.rgb * halo.a * bloom;
          float y = dot(c, vec3(.2126, .7152, .0722)); c = mix(vec3(y), c, saturation);
          c = mix(c, c * c * (3. - 2. * c), (contrast - 1.) * 2.);
          vec2 q = uv - .5; c *= 1. - vignette * smoothstep(.14, .62, dot(q, q));
          c *= 1. - scan * .16 * (.5 + .5 * cos(uv.y * size.y * 6.2831853));
          vec4 t = texture(top, u); c = mix(c, t.rgb, t.a);
          color = vec4(c, 1);
        }`,
      ),
    )
    gl.linkProgram(p)
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(p) || 'link')
    gl.useProgram(p)
    ;['base', 'light', 'glow', 'blur', 'top'].forEach((name, i) => {
      const t = gl.createTexture()!
      this.textures.push(t)
      gl.activeTexture(gl.TEXTURE0 + i)
      gl.bindTexture(gl.TEXTURE_2D, t)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
      gl.uniform1i(gl.getUniformLocation(p, name), i)
    })
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false)
    this.listen()
  }
  private listen() {
    const o = { signal: this.stop.signal },
      el = this.canvas
    window.addEventListener(
      'keydown',
      (e) => {
        if (
          this.props.paused || e.ctrlKey || e.metaKey || e.altKey || reserved.includes(e.code) ||
          (e.target as Element)?.closest?.('input,textarea,select')
        )
          return
        e.preventDefault()
        if (e.repeat) return
        this.audio.unlock()
        this.keys.add(e.code)
        this.onKey?.(e.code)
      },
      o,
    )
    window.addEventListener('keyup', (e) => this.keys.delete(e.code) && !this.props.paused && this.onUp?.(e.code), o)
    window.addEventListener('blur', () => this.reset(), o)
    const track = (e: PointerEvent) => {
      const r = el.getBoundingClientRect()
      this.mouse.x = ((e.clientX - r.left) / r.width) * this.w + this.ox
      this.mouse.y = ((e.clientY - r.top) / r.height) * this.h + this.oy
    }
    el.addEventListener('pointerenter', () => (this.mouse.over = true), o)
    el.addEventListener('pointerleave', () => (this.mouse.over = false), o)
    el.addEventListener('contextmenu', (e) => e.preventDefault(), o)
    el.addEventListener(
      'pointerdown',
      (e) => {
        if (this.props.paused) return
        this.audio.unlock()
        el.setPointerCapture(e.pointerId)
        track(e)
        if (e.button === 2) this.mouse.right = true
        else this.mouse.down = true
        this.onPointer?.('down', e.button, e)
      },
      o,
    )
    window.addEventListener(
      'pointermove',
      (e) => {
        track(e)
        if (!this.props.paused) this.onPointer?.('move', e.button, e)
      },
      o,
    )
    const end = (phase: 'up' | 'cancel') => (e: PointerEvent) => {
      track(e)
      this.mouse.down = this.mouse.right = false
      this.onPointer?.(phase, e.button, e)
    }
    window.addEventListener('pointerup', end('up'), o)
    window.addEventListener('pointercancel', end('cancel'), o)
    el.addEventListener(
      'wheel',
      (e) => {
        if (this.props.paused) return
        e.preventDefault()
        this.onWheel?.(e.deltaY)
      },
      { ...o, passive: false },
    )
  }
  reset() {
    for (const k of [...this.keys]) {
      this.keys.delete(k)
      this.onUp?.(k)
    }
    this.mouse.down = this.mouse.right = false
    this.onPointer?.('cancel', 0, undefined)
  }
  key(...k: string[]) {
    return k.some((c) => this.keys.has(c)) ? 1 : 0
  }
  get steer() {
    return clamp(this.key('KeyD', 'ArrowRight') - this.key('KeyA', 'ArrowLeft') + this.stick.x, -1, 1)
  }
  // Positive points down the screen.
  get climb() {
    return clamp(this.key('KeyS', 'ArrowDown') - this.key('KeyW', 'ArrowUp') + this.stick.y, -1, 1)
  }
  private poll() {
    const pad = navigator.getGamepads?.().find((p) => p?.connected && p.mapping === 'standard')
    if (!pad || this.props.paused || !document.hasFocus()) {
      this.stick.x = this.stick.y = 0
      return
    }
    const axis = (i: number) => (Math.abs(pad.axes[i] || 0) < 0.18 ? 0 : pad.axes[i])
    this.stick.x = axis(0)
    this.stick.y = axis(1)
    pad.buttons.forEach((b, i) => {
      const k = this.padMap[i]
      if (!k) return
      if (b.pressed && !this.padDown.has(k)) {
        this.padDown.add(k)
        this.keys.add(k)
        this.onKey?.(k)
      } else if (!b.pressed && this.padDown.delete(k)) {
        this.keys.delete(k)
        this.onUp?.(k)
      }
    })
  }
  resize() {
    const w = this.canvas.clientWidth,
      h = this.canvas.clientHeight,
      ratio = Math.min(devicePixelRatio, 2)
    if (!w || !h) return false
    const pw = Math.round(w * ratio),
      ph = Math.round(h * ratio)
    if (this.canvas.width === pw && this.canvas.height === ph) return true
    this.canvas.width = pw
    this.canvas.height = ph
    this.h = this.tall
    this.w = Math.ceil((this.tall * w) / h)
    this.scale = h / this.tall
    for (const g of [this.g, this.glow, this.top]) {
      g.canvas.width = this.w
      g.canvas.height = this.h
      g.imageSmoothingEnabled = false
    }
    this.lights.canvas.width = this.w >> 1
    this.lights.canvas.height = this.h >> 1
    this.small.canvas.width = this.w >> 2
    this.small.canvas.height = this.h >> 2
    this.gl.viewport(0, 0, pw, ph)
    return true
  }
  // Clear layers and move them into world space. Stage calls begin and end around the frame callback.
  begin(dt: number, t: number) {
    this.poll()
    this.audio.volume(this.props.volume)
    if (this.props.paused) this.audio.hush()
    this.trauma = Math.max(0, this.trauma - dt * 2)
    const k = this.props.reducedMotion ? 0 : this.trauma ** 2 * 5
    const px = this.mouse.x - this.ox,
      py = this.mouse.y - this.oy
    this.ox = Math.round(this.cam.x - this.w / 2 + Math.sin(t * 77) * k)
    this.oy = Math.round(this.cam.y - this.h / 2 + Math.sin(t * 91 + 2) * k)
    this.mouse.x = px + this.ox
    this.mouse.y = py + this.oy
    for (const g of [this.g, this.glow, this.top]) {
      g.setTransform(1, 0, 0, 1, 0, 0)
      g.globalAlpha = 1
      g.globalCompositeOperation = 'source-over'
      g.clearRect(0, 0, this.w, this.h)
      g.translate(-this.ox, -this.oy)
    }
    const l = this.lights
    l.setTransform(1, 0, 0, 1, 0, 0)
    l.globalCompositeOperation = 'source-over'
    l.fillStyle = '#000'
    l.fillRect(0, 0, l.canvas.width, l.canvas.height)
    l.globalCompositeOperation = 'lighter'
    l.setTransform(0.5, 0, 0, 0.5, -this.ox / 2, -this.oy / 2)
    this.tickBits(dt)
  }
  // Screen bounds in world pixels, for culling tiles.
  get view() {
    return { x: this.ox, y: this.oy, r: this.ox + this.w, b: this.oy + this.h }
  }
  // CSS position inside the stage for DOM labels.
  toScreen(x: number, y: number) {
    return { x: (x - this.ox) * this.scale, y: (y - this.oy) * this.scale }
  }
  light(x: number, y: number, r: number, color = '#ffd9a0', power = 1, squash = 1) {
    const g = this.lights
    if (x + r < this.ox || x - r > this.ox + this.w || y + r < this.oy || y - r > this.oy + this.h) return
    g.save()
    g.translate(x, y)
    g.scale(1, squash)
    const f = g.createRadialGradient(0, 0, 0, 0, 0, r)
    f.addColorStop(0, color)
    f.addColorStop(0.35, color + '80')
    f.addColorStop(1, color + '00')
    g.globalAlpha = clamp(power, 0, 1) * 0.5
    g.fillStyle = f
    g.fillRect(-r, -r, r * 2, r * 2)
    g.restore()
  }
  sprite(
    s: Sheet,
    frame: number,
    x: number,
    y: number,
    o: { flip?: boolean; to?: G; alpha?: number; flash?: boolean; rot?: number; sx?: number; sy?: number } = {},
  ) {
    const g = o.to ?? this.g,
      f = ((Math.floor(frame) % s.n) + s.n) % s.n,
      image = o.flash ? s.flash! : s.image
    if (o.alpha !== undefined) g.globalAlpha = o.alpha
    if (o.flip || o.rot || o.sx || o.sy) {
      // Rotation and squash pivot on the sprite center.
      g.save()
      g.translate(Math.round(x + s.w / 2), Math.round(y + s.h / 2))
      if (o.rot) g.rotate(o.rot)
      g.scale((o.flip ? -1 : 1) * (o.sx ?? 1), o.sy ?? 1)
      g.drawImage(image, f * s.w, 0, s.w, s.h, -s.w / 2, -s.h / 2, s.w, s.h)
      g.restore()
    } else g.drawImage(image, f * s.w, 0, s.w, s.h, Math.round(x), Math.round(y), s.w, s.h)
    g.globalAlpha = 1
  }
  // Pixel particles with fake height. Colors run from birth to death.
  burst(x: number, y: number, o: Burst = {}) {
    const n = o.n ?? 8
    for (let i = 0; i < n && this.bits.length < 900; i++) {
      const a = (o.angle ?? 0) + (Math.random() - 0.5) * (o.spread ?? 6.283),
        v = (o.speed ?? 30) * (0.35 + Math.random() * 0.8),
        q = (o.area ?? 0) * Math.sqrt(Math.random()),
        b = Math.random() * 6.283
      this.bits.push({
        x: x + Math.cos(b) * q,
        y: y + Math.sin(b) * q,
        z: o.z ?? 0,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v,
        vz: (o.up ?? 0) * (0.5 + Math.random() * 0.7),
        t: 0,
        life: (o.life ?? 0.5) * (0.6 + Math.random() * 0.7),
        colors: o.colors ?? ['#ffffff'],
        size: o.size ?? 1,
        gravity: o.gravity ?? 0,
        drag: o.drag ?? 2,
        glow: !!o.glow,
      })
    }
  }
  private tickBits(dt: number) {
    for (const b of this.bits) {
      b.t += dt
      const k = Math.exp(-b.drag * dt)
      b.vx *= k
      b.vy *= k
      b.vz -= b.gravity * dt
      b.x += b.vx * dt
      b.y += b.vy * dt
      b.z += b.vz * dt
      if (b.z < 0) {
        b.z = 0
        b.vz *= -0.4
      }
    }
    this.bits = this.bits.filter((b) => b.t < b.life)
  }
  // Call where particles belong in the draw order. The stage draws any remaining ones on top.
  private drawn = false
  drawBits() {
    this.drawn = true
    for (const b of this.bits) {
      const f = b.t / b.life,
        g = b.glow ? this.glow : this.g,
        q = Math.max(1, Math.round(b.size * (1 - f * 0.6)))
      g.fillStyle = b.colors[Math.min(b.colors.length - 1, Math.floor(f * b.colors.length))]
      g.fillRect(Math.round(b.x - q / 2), Math.round(b.y - b.z - q / 2), q, q)
    }
  }
  shake(v: number) {
    this.trauma = Math.min(1, this.trauma + v)
  }
  end() {
    if (!this.drawn) this.drawBits()
    this.drawn = false
    const { gl } = this,
      s = this.small
    // Repeated half-size draws give a wide, cheap blur.
    s.setTransform(1, 0, 0, 1, 0, 0)
    s.globalCompositeOperation = 'copy'
    s.imageSmoothingEnabled = true
    s.imageSmoothingQuality = 'high'
    s.filter = 'blur(2.2px)'
    s.drawImage(this.glow.canvas, 0, 0, s.canvas.width, s.canvas.height)
    s.filter = 'none'
    const u = (k: string) => {
      if (!this.uniforms.has(k)) this.uniforms.set(k, gl.getUniformLocation(this.program, k))
      return this.uniforms.get(k)!
    }
    ;[this.g, this.lights, this.glow, s, this.top].forEach((c, i) => {
      gl.activeTexture(gl.TEXTURE0 + i)
      gl.bindTexture(gl.TEXTURE_2D, this.textures[i])
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c.canvas)
    })
    gl.uniform2f(u('size'), this.w, this.h)
    gl.uniform3f(u('ambient'), ...this.ambient)
    for (const [k, v] of Object.entries(this.grade)) gl.uniform1f(u(k), v)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
  }
  close() {
    this.stop.abort()
    this.audio.close()
    this.textures.forEach((t) => this.gl.deleteTexture(t))
    this.gl.deleteProgram(this.program)
    this.gl.getExtension('WEBGL_lose_context')?.loseContext()
  }
}
export type PixelFrame = (dt: number, t: number) => void
// `build` runs once per match and returns the frame callback. Keep it outside the component.
export function PixelStage({
  p,
  build,
  tall = 270,
  view,
}: {
  p: GameProps
  build: (v: PixelView) => PixelFrame
  tall?: number
  view?: (v: PixelView | undefined) => void // access for DOM overlays
}) {
  const ref = useRef<HTMLCanvasElement>(null),
    latest = useRef(p)
  latest.current = p
  const [fail, set] = useState(false)
  useEffect(() => {
    let v: PixelView | undefined,
      raf = 0
    try {
      const a = (v = new PixelView(ref.current!, () => latest.current, tall))
      a.resize()
      const frame = build(a)
      view?.(a)
      let last = performance.now()
      const loop = (now: number) => {
        raf = requestAnimationFrame(loop)
        if (!a.resize()) return
        const dt = clamp((now - last) / 1000, 0.0001, 0.08)
        last = now
        a.begin(dt, now / 1000)
        frame(dt, now / 1000)
        a.end()
      }
      raf = requestAnimationFrame(loop)
    } catch (e) {
      console.error(e)
      set(true)
    }
    return () => {
      cancelAnimationFrame(raf)
      view?.(undefined)
      v?.close()
    }
  }, [p.matchId, build, tall])
  return fail ? (
    <div className="arc-failure">
      WebGL 2 is required. <button onClick={p.leave}>Leave room</button>
    </div>
  ) : (
    <canvas className="arc-scene" ref={ref} />
  )
}
