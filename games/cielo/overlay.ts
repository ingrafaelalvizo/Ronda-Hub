// Flight symbols drawn on one canvas above the scene.
import * as T from 'three'
import { clamp, gap } from '../common/net'
import { forward, headingOf, lead, span, type Flight } from './flight'
import type { Own, Wire } from './jet'
import { archipelago, grid, heights, LIMIT, radarPoint, theatre, type Point } from './track'

const mint = '#c9ffe6',
  red = '#ff6a55',
  blue = '#6fdcff',
  gold = '#ffd45e'
export type Marks = {
  me: Flight
  own: Own
  jets: Wire[]
  threats: { p: Point; d: number }[]
  goal: (Point & { text: string }) | null
  aim: T.Vector3 | null
  chart: boolean
  ally: (j: Wire) => boolean
  hit: number // seconds since the last hit
  t: number
  sunset: boolean
  dead: boolean
}
export class Overlay {
  private g: CanvasRenderingContext2D
  private v = new T.Vector3()
  private w = 0
  private h = 0
  private terrain?: HTMLCanvasElement
  constructor(
    private el: HTMLCanvasElement,
    private camera: T.PerspectiveCamera,
  ) {
    this.g = el.getContext('2d')!
  }
  private project(p: Point) {
    const v = this.v.set(p.x, p.y, p.z).project(this.camera),
      behind = v.z > 1
    let x = v.x * (behind ? -1 : 1),
      y = -v.y * (behind ? -1 : 1)
    const off = behind || Math.abs(x) > 0.94 || Math.abs(y) > 0.9
    if (off) {
      const a = Math.atan2(y * this.h, x * this.w)
      x = Math.cos(a) * 0.62
      y = Math.sin(a) * 0.72
    }
    return {
      x: (x * 0.5 + 0.5) * this.w,
      y: (y * 0.5 + 0.5) * this.h,
      off,
      a: Math.atan2(y * this.h, x * this.w),
    }
  }
  private text(s: string, x: number, y: number, color: string, size = 13, align: CanvasTextAlign = 'center') {
    const { g } = this
    g.font = `600 ${size}px 'Barlow Condensed','Outfit Variable',sans-serif`
    g.textAlign = align
    g.lineWidth = 3
    g.strokeStyle = '#04101ab0'
    g.strokeText(s, x, y)
    g.fillStyle = color
    g.fillText(s, x, y)
  }
  private arrow(x: number, y: number, a: number, size: number, color: string) {
    const { g } = this
    g.save()
    g.translate(x, y)
    g.rotate(a)
    g.beginPath()
    g.moveTo(size, 0)
    g.lineTo(-size * 0.6, size * 0.7)
    g.lineTo(-size * 0.25, 0)
    g.lineTo(-size * 0.6, -size * 0.7)
    g.closePath()
    g.fillStyle = color
    g.strokeStyle = '#04101a'
    g.lineWidth = 2
    g.stroke()
    g.fill()
    g.restore()
  }
  draw(m: Marks) {
    const { g, el } = this,
      scale = Math.min(2, devicePixelRatio || 1),
      w = el.clientWidth,
      h = el.clientHeight
    if (this.w !== w || this.h !== h || el.width !== Math.round(w * scale)) {
      this.w = w
      this.h = h
      el.width = Math.round(w * scale)
      el.height = Math.round(h * scale)
    }
    g.setTransform(scale, 0, 0, scale, 0, 0)
    g.clearRect(0, 0, w, h)
    if (m.dead) return
    g.lineJoin = 'round'
    const { me, own } = m,
      n = forward(me)
    const ray = (d: Point, k = 420) => ({ x: me.x + d.x * k, y: me.y + d.y * k, z: me.z + d.z * k })
    for (const j of m.jets) {
      const ally = m.ally(j),
        focus = j.id === own.target,
        d = Math.hypot(j.x - me.x, j.y - me.y, j.z - me.z),
        p = this.project(j),
        color = ally ? blue : red
      if (d > 1300 && !focus) continue
      if (p.off) {
        if (!ally && (d < 700 || focus)) {
          this.arrow(p.x, p.y, p.a, focus ? 13 : 9, color)
          if (focus)
            this.text(Math.round(d) + ' m', p.x - Math.cos(p.a) * 26, p.y - Math.sin(p.a) * 26 + 4, color)
        }
        continue
      }
      const s = clamp(2600 / d, 7, 42)
      g.strokeStyle = color
      g.lineWidth = focus ? 2.2 : 1.4
      g.globalAlpha = focus ? 1 : 0.7
      g.beginPath()
      for (const [a, b] of [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ]) {
        g.moveTo(p.x + a * s, p.y + b * s * 0.55)
        g.lineTo(p.x + a * s, p.y + b * s)
        g.lineTo(p.x + a * s * 0.55, p.y + b * s)
      }
      g.stroke()
      g.globalAlpha = 1
      if (focus || d < 420 || ally) this.text(j.name, p.x, p.y - s - 6, color, 13)
      if (!focus) continue
      this.text(Math.round(d) + ' m', p.x, p.y + s + 15, color)
      g.fillStyle = '#04101a90'
      g.fillRect(p.x - 18, p.y + s + 19, 36, 4)
      g.fillStyle = color
      g.fillRect(p.x - 18, p.y + s + 19, 36 * (j.hp / 100), 4)
      if (own.scan > 0.02) {
        const done = own.scan >= 1,
          r = s + 8 + (1 - own.scan) * 44
        g.strokeStyle = done ? gold : mint
        g.lineWidth = done ? 3 : 2
        g.save()
        g.translate(p.x, p.y)
        g.rotate(done ? Math.PI / 4 : (1 - own.scan) * 2)
        g.strokeRect(-r * 0.75, -r * 0.75, r * 1.5, r * 1.5)
        g.restore()
        if (done) this.text('LOCK · E', p.x, p.y - s - 24, gold, 15)
      }
      if (d < 520 && !ally) {
        const q = this.project(lead(me, j, 850))
        if (!q.off) {
          g.strokeStyle = gold
          g.lineWidth = 2.2
          g.beginPath()
          g.arc(q.x, q.y, 9, 0, 7)
          g.moveTo(p.x, p.y)
          g.lineTo(q.x, q.y)
          g.globalAlpha = 0.9
          g.stroke()
          g.globalAlpha = 1
        }
      }
    }
    if (m.goal) {
      const p = this.project(m.goal)
      if (p.off) this.arrow(p.x, p.y, p.a, 14, gold)
      else {
        g.strokeStyle = gold
        g.lineWidth = 2.4
        g.beginPath()
        g.moveTo(p.x, p.y - 10)
        g.lineTo(p.x + 10, p.y)
        g.lineTo(p.x, p.y + 10)
        g.lineTo(p.x - 10, p.y)
        g.closePath()
        g.stroke()
      }
      this.text(m.goal.text + ' · ' + Math.round(span(me, m.goal)) + ' m', p.x, p.y - 18, gold, 14)
    }
    const c = this.project(ray(n))
    if (!c.off) {
      g.strokeStyle = own.overheat ? red : mint
      g.lineWidth = 2
      g.beginPath()
      for (const a of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
        g.moveTo(c.x + Math.cos(a) * 7, c.y + Math.sin(a) * 7)
        g.lineTo(c.x + Math.cos(a) * 15, c.y + Math.sin(a) * 15)
      }
      g.stroke()
      g.fillStyle = mint
      g.fillRect(c.x - 1.2, c.y - 1.2, 2.4, 2.4)
      if (own.heat > 25) {
        g.strokeStyle = own.heat > 75 ? red : gold
        g.lineWidth = 3
        g.beginPath()
        g.arc(c.x, c.y, 24, Math.PI * 0.75, Math.PI * (0.75 + 0.5 * (own.heat / 100)))
        g.stroke()
      }
      if (m.hit < 0.18) {
        g.strokeStyle = '#fff'
        g.lineWidth = 2.6
        g.beginPath()
        const k = 6 + m.hit * 30
        for (const a of [0.785, 2.356, 3.927, 5.498]) {
          g.moveTo(c.x + Math.cos(a) * k, c.y + Math.sin(a) * k)
          g.lineTo(c.x + Math.cos(a) * (k + 9), c.y + Math.sin(a) * (k + 9))
        }
        g.stroke()
      }
    }
    if (m.aim) {
      const p = this.project(ray(m.aim))
      if (!p.off) {
        g.strokeStyle = '#ffffffd0'
        g.lineWidth = 1.8
        g.beginPath()
        g.arc(p.x, p.y, 17, 0, 7)
        g.stroke()
      }
    }
    // Missile warnings circle the center and beat faster as they close in.
    for (const q of m.threats) {
      const p = this.project(q.p),
        a = Math.atan2(p.y - h / 2, p.x - w / 2),
        near = clamp(1 - q.d / 700, 0.15, 1),
        beat = 0.55 + 0.45 * Math.sin(m.t * (10 + near * 26))
      const r = Math.min(w, h) * 0.24
      g.strokeStyle = red
      g.globalAlpha = beat
      g.lineWidth = 5 + near * 9
      g.beginPath()
      g.arc(w / 2, h / 2, r, a - 0.12 - near * 0.2, a + 0.12 + near * 0.2)
      g.stroke()
      g.globalAlpha = 1
      this.text(
        Math.round(q.d) + ' m',
        w / 2 + Math.cos(a) * (r + 28),
        h / 2 + Math.sin(a) * (r + 28) + 5,
        red,
        16,
      )
    }
    if (m.chart) this.chart(m)
    else this.radar(m, w - 108, h - 112)
  }
  // Hold V for a north-up chart. Cache the actual collision surface rather
  // than drawing circular proxies over the caldera's navigable canyons.
  private chart(m: Marks) {
    const { g } = this
    const r = Math.min(176, this.w * 0.22, this.h * 0.245)
    const scale = (r - 12) / LIMIT
    const x = this.w - r - 22,
      y = this.h - r - 26
    if (!this.terrain) {
      const layer = document.createElement('canvas')
      const { n } = grid
      layer.width = layer.height = n
      const paint = layer.getContext('2d')!
      const pixels = paint.createImageData(n, n)
      const h = heights(archipelago(m.sunset))
      for (let i = 0; i < h.length; i++) {
        if (h[i] < 0) continue
        const v = Math.min(1, h[i] / 180),
          k = i * 4
        pixels.data[k] = m.sunset ? 130 + 90 * v : 55 + 104 * v
        pixels.data[k + 1] = m.sunset ? 76 + 74 * v : 116 + 68 * v
        pixels.data[k + 2] = 97 + 50 * v
        pixels.data[k + 3] = 235
      }
      paint.putImageData(pixels, 0, 0)
      this.terrain = layer
    }
    g.save()
    g.translate(x, y)
    const circle = (radius: number) => {
      g.beginPath()
      g.arc(0, 0, radius, 0, Math.PI * 2)
    }
    circle(r)
    g.fillStyle = '#061824eb'
    g.fill()
    g.lineWidth = 1.5
    g.strokeStyle = '#c9ffe67f'
    g.stroke()
    g.clip()
    const size = grid.half * scale
    g.drawImage(this.terrain, -size, -size, size * 2, size * 2)
    g.strokeStyle = '#c9ffe630'
    for (let d = 500; d < LIMIT; d += 500) {
      circle(d * scale)
      g.stroke()
    }
    g.beginPath()
    g.moveTo(0, -r + 15)
    g.lineTo(0, r - 15)
    g.moveTo(-r + 15, 0)
    g.lineTo(r - 15, 0)
    g.stroke()
    circle(LIMIT * scale)
    g.strokeStyle = m.me.returning ? red : '#90f4cb80'
    g.stroke()
    this.text('N', 0, -r + 13, mint, 13)
    for (const depot of theatre(m.sunset).depots) {
      const x = depot.x * scale,
        z = depot.z * scale
      g.fillStyle = '#5dffc4'
      g.fillRect(x - 1.5, z - 5, 3, 10)
      g.fillRect(x - 5, z - 1.5, 10, 3)
    }
    if (m.goal) {
      g.beginPath()
      g.arc(m.goal.x * scale, m.goal.z * scale, 6, 0, Math.PI * 2)
      g.strokeStyle = gold
      g.lineWidth = 2.5
      g.stroke()
    }
    for (const j of m.jets) {
      this.arrow(
        j.x * scale,
        j.z * scale,
        headingOf(forward(j)) - Math.PI / 2,
        j.id === m.own.target ? 9 : 6,
        m.ally(j) ? blue : red,
      )
    }
    const d = Math.max(1, Math.hypot(m.me.x, m.me.z) / LIMIT)
    this.arrow((m.me.x * scale) / d, (m.me.z * scale) / d, headingOf(forward(m.me)) - Math.PI / 2, 10, '#fff')
    g.restore()
    this.text('500 m rings   ·   + Resupply', x, y + r + 15, mint, 13)
  }
  private radar(m: Marks, x: number, y: number) {
    const { g } = this,
      me = { x: m.me.x, z: m.me.z, heading: headingOf(forward(m.me)) }
    g.save()
    g.translate(x - 86, y - 86)
    g.beginPath()
    g.arc(86, 86, 82, 0, 7)
    g.fillStyle = '#071a26c8'
    g.fill()
    g.strokeStyle = '#c9ffe66b'
    g.lineWidth = 1.5
    g.stroke()
    g.clip()
    g.fillStyle = '#5f9a7f55'
    for (const o of archipelago(m.sunset)) {
      if (o.kind === 'rim') continue
      const d = Math.hypot(o.x - me.x, o.z - me.z)
      if (d - o.size > 500) continue
      const b = Math.atan2(o.x - me.x, -(o.z - me.z)) - me.heading
      g.beginPath()
      g.arc(86 + Math.sin(b) * d * 0.144, 86 - Math.cos(b) * d * 0.144, o.size * 0.12, 0, 7)
      g.fill()
    }
    g.strokeStyle = '#c9ffe633'
    g.beginPath()
    g.arc(86, 86, 40, 0, 7)
    g.moveTo(86, 86)
    g.lineTo(52, 8)
    g.moveTo(86, 86)
    g.lineTo(120, 8)
    g.stroke()
    const dot = (p: { x: number; z: number }, color: string, s: number) => {
      const q = radarPoint(me, p)
      g.fillStyle = color
      g.beginPath()
      g.arc(q.x, q.y, s, 0, 7)
      g.fill()
      return q
    }
    for (const d of theatre(m.sunset).depots) dot(d, '#5dffc4', 3)
    if (m.goal) dot(m.goal, gold, 5)
    for (const q of m.threats) dot(q.p, '#fff', 2.5)
    for (const j of m.jets) {
      const q = radarPoint(me, j),
        a = gap(headingOf(forward(j)), me.heading)
      this.arrow(q.x, q.y, a - Math.PI / 2, j.id === m.own.target ? 8 : 6, m.ally(j) ? blue : red)
    }
    this.arrow(86, 86, -Math.PI / 2, 8, '#fff')
    g.restore()
  }
}
