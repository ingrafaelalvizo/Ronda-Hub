// Flat marks drawn over the 3D picture: targets, waypoints, lead points, radar and crosshair. One canvas, no layout work.
import * as T from 'three'
import { clamp } from '../common/net'

export type Mark = {
  p: T.Vector3
  kind: 'foe' | 'ship' | 'job' | 'nav' | 'lead' | 'town' | 'spot' | 'mate' | 'lock'
  color: string
  text?: string
  sub?: string
  size?: number // world radius for the bracket
  hp?: number
  shield?: number
  edge?: boolean // keep on the screen edge when out of view
  lockT?: number
  faint?: boolean
}
export type Blip = { x: number; y: number; up: number; color: string; big?: boolean }
const v = new T.Vector3()
export class Overlay {
  readonly canvas = document.createElement('canvas')
  private g = this.canvas.getContext('2d')!
  private w = 0
  private h = 0
  private k = 1
  constructor(parent: HTMLElement) {
    this.canvas.className = 'by-overlay'
    parent.append(this.canvas)
  }
  begin(w: number, h: number) {
    const k = Math.min(2, devicePixelRatio)
    if (w !== this.w || h !== this.h || k !== this.k) {
      this.w = w
      this.h = h
      this.k = k
      this.canvas.width = Math.round(w * k)
      this.canvas.height = Math.round(h * k)
    }
    this.g.setTransform(k, 0, 0, k, 0, 0)
    this.g.clearRect(0, 0, w, h)
    this.g.lineCap = 'round'
    this.g.textAlign = 'center'
    this.g.textBaseline = 'middle'
  }
  private text(s: string, x: number, y: number, size: number, color: string, bold = true) {
    const { g } = this
    g.font = `${bold ? 700 : 600} ${size}px 'Outfit Variable','Nunito Sans Variable',sans-serif`
    g.lineWidth = 3
    g.strokeStyle = '#04070cb8'
    g.strokeText(s, x, y)
    g.fillStyle = color
    g.fillText(s, x, y)
  }
  marks(list: Mark[], camera: T.PerspectiveCamera) {
    const { g, w, h } = this,
      cx = w / 2,
      cy = h / 2,
      tall = h / 2 / Math.tan((camera.fov * Math.PI) / 360)
    for (const m of list) {
      v.copy(m.p).applyMatrix4(camera.matrixWorldInverse)
      const depth = -v.z
      let x = cx + (v.x / Math.abs(depth || 1e-3)) * tall,
        y = cy - (v.y / Math.abs(depth || 1e-3)) * tall
      const pad = 46,
        out = depth < 0 || x < pad || x > w - pad || y < pad + 20 || y > h - pad - 60
      if (out) {
        if (!m.edge) continue
        let dx = x - cx,
          dy = y - cy
        if (depth < 0 && Math.hypot(dx, dy) < 1) dy = 1
        const s = Math.min((cx - pad) / Math.abs(dx || 1e-3), (cy - pad - 34) / Math.abs(dy || 1e-3))
        dx *= s
        dy *= s
        x = cx + dx
        y = cy + dy
        const a = Math.atan2(dy, dx)
        g.save()
        g.translate(x, y)
        g.rotate(a)
        g.fillStyle = m.color
        g.globalAlpha = 0.9
        g.beginPath()
        g.moveTo(13, 0)
        g.lineTo(-5, -8)
        g.lineTo(-1, 0)
        g.lineTo(-5, 8)
        g.fill()
        g.restore()
        if (m.kind === 'job' || m.kind === 'nav')
          this.text(m.sub ?? '', x - Math.cos(a) * 24, y - Math.sin(a) * 22, 12, m.color)
        continue
      }
      g.globalAlpha = m.faint ? 0.5 : 1
      const r = clamp(((m.size ?? 0) / Math.max(1, depth)) * tall, 11, 130)
      g.strokeStyle = m.color
      g.lineWidth = 1.8
      if (m.kind === 'foe' || m.kind === 'ship' || m.kind === 'mate' || m.kind === 'lock') {
        const l = Math.max(5, r * 0.32)
        g.beginPath()
        for (const [sx, sy] of [
          [-1, -1],
          [1, -1],
          [1, 1],
          [-1, 1],
        ]) {
          g.moveTo(x + sx * r, y + sy * (r - l))
          g.lineTo(x + sx * r, y + sy * r)
          g.lineTo(x + sx * (r - l), y + sy * r)
        }
        g.stroke()
        if (m.kind === 'lock') {
          // The ring closes while the missile locks.
          const k = m.lockT ?? 1
          g.lineWidth = 2.6
          g.beginPath()
          g.arc(x, y, r + 8 + (1 - k) * 34, -Math.PI / 2, -Math.PI / 2 + k * Math.PI * 2)
          g.stroke()
        }
        if (m.hp !== undefined) {
          const b = Math.max(34, r * 1.5)
          const bar = (yy: number, f: number, c: string) => {
            g.fillStyle = '#03070bb0'
            g.fillRect(x - b / 2 - 1, yy - 1, b + 2, 5)
            g.fillStyle = c
            g.fillRect(x - b / 2, yy, b * clamp(f, 0, 1), 3)
          }
          bar(y + r + 7, m.shield ?? 0, '#69c6ff')
          bar(y + r + 13, m.hp, m.hp > 0.5 ? '#c9f2b0' : m.hp > 0.25 ? '#ffcf5a' : '#ff6650')
        }
        if (m.text) this.text(m.text, x, y - r - 11, 12.5, m.color)
        if (m.sub) this.text(m.sub, x, y + r + (m.hp !== undefined ? 26 : 12), 11, '#d5e2ec', false)
      } else if (m.kind === 'lead') {
        g.lineWidth = 2
        g.beginPath()
        g.arc(x, y, 9, 0, 6.3)
        g.moveTo(x - 2, y)
        g.lineTo(x + 2, y)
        g.stroke()
      } else {
        // Diamonds for places, filled for the tracked job.
        const s = m.kind === 'job' ? 8 : 5.5
        g.beginPath()
        g.moveTo(x, y - s)
        g.lineTo(x + s, y)
        g.lineTo(x, y + s)
        g.lineTo(x - s, y)
        g.closePath()
        g.fillStyle = m.kind === 'job' ? m.color : '#05090ecc'
        g.fill()
        g.stroke()
        if (m.text) this.text(m.text, x, y - s - 11, m.kind === 'job' ? 13.5 : 12, m.color)
        if (m.sub) this.text(m.sub, x, y + s + 11, 11, '#d5e2ec', false)
      }
      g.globalAlpha = 1
    }
  }
  // Flying: the nose, the stick and the line between them.
  flight(sx: number, sy: number, hot: boolean, boost: boolean) {
    const { g, w, h } = this,
      cx = w / 2,
      cy = h / 2,
      r = h * 0.31,
      x = cx + sx * r,
      y = cy + sy * r
    g.strokeStyle = '#cfe6f555'
    g.lineWidth = 1.4
    g.beginPath()
    g.moveTo(cx - 11, cy)
    g.lineTo(cx - 4, cy)
    g.moveTo(cx + 4, cy)
    g.lineTo(cx + 11, cy)
    g.moveTo(cx, cy + 4)
    g.lineTo(cx, cy + 9)
    g.stroke()
    const l = Math.hypot(x - cx, y - cy)
    if (l > 22) {
      g.setLineDash([2, 7])
      g.beginPath()
      g.moveTo(cx + ((x - cx) / l) * 15, cy + ((y - cy) / l) * 15)
      g.lineTo(x - ((x - cx) / l) * 15, y - ((y - cy) / l) * 15)
      g.stroke()
      g.setLineDash([])
    }
    const c = hot ? '#ff7a62' : '#e9f6ff'
    g.strokeStyle = '#04070c90'
    g.lineWidth = 4.5
    for (let i = 0; i < 2; i++) {
      g.beginPath()
      for (const a of [0.5, 2.07, 3.64, 5.21]) {
        g.moveTo(x + Math.cos(a) * 12, y + Math.sin(a) * 12)
        g.arc(x, y, 12, a, a + 0.57)
      }
      g.moveTo(x + 1, y)
      g.arc(x, y, 1, 0, 6.3)
      g.stroke()
      g.strokeStyle = c
      g.lineWidth = boost ? 1.4 : 2.2
    }
  }
  cross(
    kind: 'cross' | 'circle' | 'dot' | 'saber' | 'none',
    spread: number,
    hit: number,
    kill: number,
    hot: boolean,
  ) {
    const { g, w, h } = this,
      x = w / 2,
      y = h / 2
    const line = (pass: number) => {
      g.strokeStyle = pass ? (hot ? '#ff7a62' : '#f4fbff') : '#04070ca0'
      g.lineWidth = pass ? 2 : 4.5
      g.beginPath()
      if (kind === 'circle') {
        const r = 9 + spread * 24
        for (let i = 0; i < 4; i++) {
          const s = i * (Math.PI / 2) + 0.35
          g.moveTo(x + Math.cos(s) * r, y + Math.sin(s) * r)
          g.arc(x, y, r, s, s + 0.87)
        }
      } else if (kind === 'cross') {
        const a = 5 + spread * 26,
          b = a + 7
        for (const [dx, dy] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ]) {
          g.moveTo(x + dx * a, y + dy * a)
          g.lineTo(x + dx * b, y + dy * b)
        }
      } else if (kind === 'saber') g.arc(x, y, 7, 0.4, 2.74)
      g.moveTo(x + 1, y)
      g.arc(x, y, 1, 0, 6.3)
      g.stroke()
    }
    line(0)
    line(1)
    const k = Math.max(hit, kill)
    if (k > 0) {
      g.globalAlpha = k
      g.strokeStyle = kill > 0 ? '#ff5a46' : '#ffffff'
      g.lineWidth = kill > 0 ? 3 : 2
      g.beginPath()
      for (const [dx, dy] of [
        [1, 1],
        [-1, 1],
        [1, -1],
        [-1, -1],
      ]) {
        g.moveTo(x + dx * 9, y + dy * 9)
        g.lineTo(x + dx * (16 + (1 - k) * 5), y + dy * (16 + (1 - k) * 5))
      }
      g.stroke()
      g.globalAlpha = 1
    }
  }
  // Gun heat curls around the crosshair. While it cools, a bright window shows when to press again.
  heat(k: number, vent: [number, number, number] | undefined, t: number) {
    if (k < 0.02 && !vent) return
    const { g, w, h } = this,
      x = w / 2,
      y = h / 2,
      r = 34,
      from = Math.PI * 0.28,
      span = -Math.PI * 0.56,
      arc = (a: number, b: number, color: string, width: number, alpha = 1) => {
        g.globalAlpha = alpha
        g.strokeStyle = color
        g.lineWidth = width
        g.beginPath()
        g.arc(x, y, r, from + span * a, from + span * b, true)
        g.stroke()
      }
    g.lineCap = 'butt'
    arc(0, 1, '#04070c', 7, 0.5)
    if (vent) {
      arc(vent[1], vent[2], '#9ff3ff', 5, 0.95)
      arc(0, Math.max(0.001, vent[0]), '#ff8a4c', 3, 0.8)
      const at = from + span * vent[0]
      g.globalAlpha = 1
      g.strokeStyle = '#ffffff'
      g.lineWidth = 3
      g.beginPath()
      g.moveTo(x + Math.cos(at) * (r - 7), y + Math.sin(at) * (r - 7))
      g.lineTo(x + Math.cos(at) * (r + 7), y + Math.sin(at) * (r + 7))
      g.stroke()
    } else {
      const hot = k > 0.75
      arc(
        0,
        k,
        hot ? '#ff5a3c' : k > 0.45 ? '#ffb057' : '#d8ecf5',
        hot ? 5 : 3.5,
        hot ? 0.8 + Math.sin(t * 22) * 0.2 : 0.75,
      )
    }
    g.globalAlpha = 1
    g.lineCap = 'round'
  }
  // Arcs that point to whoever shot.
  hurts(list: { a: number; k: number }[]) {
    const { g, w, h } = this
    for (const o of list) {
      g.globalAlpha = o.k
      g.strokeStyle = '#ff4a36'
      g.lineWidth = 6
      g.beginPath()
      g.arc(w / 2, h / 2, h * 0.2, o.a - 0.32, o.a + 0.32)
      g.stroke()
    }
    g.globalAlpha = 1
  }
  radar(blips: Blip[], reach: string) {
    const { g, w, h } = this,
      r = 62,
      x = w - r - 26,
      y = h - r - 46
    g.fillStyle = '#050b12a8'
    g.beginPath()
    g.ellipse(x, y, r, r, 0, 0, 6.3)
    g.fill()
    g.strokeStyle = '#8fc7e84a'
    g.lineWidth = 1
    for (const k of [1, 0.66, 0.33]) {
      g.beginPath()
      g.arc(x, y, r * k, 0, 6.3)
      g.stroke()
    }
    g.beginPath()
    g.moveTo(x, y)
    g.lineTo(x - r * 0.62, y - r * 0.78)
    g.moveTo(x, y)
    g.lineTo(x + r * 0.62, y - r * 0.78)
    g.stroke()
    for (const b of blips) {
      const bx = x + b.x * r,
        by = y + b.y * r,
        up = clamp(b.up, -0.5, 0.5) * r * 0.5
      g.strokeStyle = b.color
      g.globalAlpha = 0.5
      g.beginPath()
      g.moveTo(bx, by)
      g.lineTo(bx, by - up)
      g.stroke()
      g.globalAlpha = 1
      g.fillStyle = b.color
      const s = b.big ? 3.6 : 2.3
      g.fillRect(bx - s, by - up - s, s * 2, s * 2)
    }
    g.fillStyle = '#ffffff'
    g.beginPath()
    g.moveTo(x, y - 5)
    g.lineTo(x + 4, y + 4)
    g.lineTo(x - 4, y + 4)
    g.fill()
    this.text(reach, x, y + r + 13, 11, '#a9bfce', false)
  }
  scope(k: number) {
    if (k < 0.5) return
    const { g, w, h } = this,
      r = h * 0.43
    g.globalAlpha = (k - 0.5) * 2
    g.fillStyle = '#020407'
    g.beginPath()
    g.rect(0, 0, w, h)
    g.arc(w / 2, h / 2, r, 0, 6.3, true)
    g.fill()
    g.strokeStyle = '#9fe0ff'
    g.lineWidth = 1.2
    g.beginPath()
    g.arc(w / 2, h / 2, r, 0, 6.3)
    for (let i = -6; i <= 6; i++) {
      g.moveTo(w / 2 + i * r * 0.14, h / 2 - 5)
      g.lineTo(w / 2 + i * r * 0.14, h / 2 + 5)
    }
    g.moveTo(w / 2 - r, h / 2)
    g.lineTo(w / 2 - 14, h / 2)
    g.moveTo(w / 2 + 14, h / 2)
    g.lineTo(w / 2 + r, h / 2)
    g.moveTo(w / 2, h / 2 + 14)
    g.lineTo(w / 2, h / 2 + r)
    g.stroke()
    g.globalAlpha = 1
  }
  dispose() {
    this.canvas.remove()
  }
}
