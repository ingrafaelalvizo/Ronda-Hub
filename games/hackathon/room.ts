// The room around the monitor: rain, a city, a rack that blinks for real, and a cat with opinions.
import { Px, ramp, sheet, type PixelFrame, type PixelView } from '../common/pixel'
import { crews } from './shared'
// What the room reacts to.
export type Scene = { hacked: boolean; busy: number; leader: number; back: boolean }
export type Lean = 'in' | 'back'
// Where the monitor sits, in CSS pixels. The page and the scene share this.
export function monitorAt(lean: Lean, w: number, h: number) {
  const side = w < 1150 ? 134 : 172
  if (lean === 'in' || w < 1150) return { x: 8, y: 8, w: w - side - 14, h: h - 22, side }
  const mw = Math.min(w - side - 150, 1240)
  return {
    x: Math.round((w - side - mw) * 0.42),
    y: Math.round(h * 0.035),
    w: mw,
    h: Math.round(h * 0.86),
    side,
  }
}
const { ink, purple, wood, gold, leaf, steel, red, pink } = ramp
const catSheet = () =>
  sheet(
    26,
    14,
    4,
    (p, f) => {
      const fur = '#e8a35c',
        dark = '#b86f3c'
      // 0 and 1 sleep, 2 and 3 are wide awake.
      if (f < 2) {
        p.oval(13, 10, 10, 3 + (f ? 0 : 0.6), fur).oval(5, 8, 4, 3, fur)
        p.box(2, 4, 2, 2, fur).box(6, 4, 2, 2, fur).box(3, 8, 2, 1, dark).box(6, 8, 2, 1, dark)
        for (const x of [11, 15, 19]) p.box(x, 7, 1, 3, dark)
        p.box(20, 11, 5, 2, dark)
      } else {
        p.oval(14, 9, 9, 4, fur).oval(6, 5, 5, 4, fur).box(2, 0, 2, 3, fur).box(8, 0, 2, 3, fur)
        p.box(3, 4, 2, 3, '#f4ffd2')
          .box(7, 4, 2, 3, '#f4ffd2')
          .box(4, 5, 1, 1, '#1a1233')
          .box(8, 5, 1, 1, '#1a1233')
        for (const x of [12, 16, 20]) p.box(x, 5, 1, 3, dark)
        p.box(22, f === 2 ? 1 : 3, 2, 7, dark).box(22, f === 2 ? 0 : 2, 3, 2, dark)
      }
    },
    '#1a1030',
  )
export function buildRoom(v: PixelView): PixelFrame {
  const cat = catSheet(),
    back = document.createElement('canvas').getContext('2d')!,
    drops = Array.from({ length: 70 }, (_, i) => ({
      x: (i * 37.7) % 150,
      y: (i * 53.3) % 110,
      v: 90 + (i % 7) * 18,
    })),
    beads = Array.from({ length: 16 }, (_, i) => ({
      x: (i * 29.3) % 140,
      y: (i * 17.1) % 92,
      v: 2 + (i % 5) * 2,
    })),
    towers = Array.from({ length: 11 }, (_, i) => ({
      x: i * 14,
      w: 11 + ((i * 7) % 6),
      h: 22 + ((i * 31) % 44),
    })),
    led = Array.from({ length: 60 }, (_, i) => ({
      x: (i * 11) % 6,
      y: Math.floor(i / 6),
      f: 1.5 + ((i * 7) % 9),
      p: i * 1.7,
    }))
  let size = '',
    alarm = 0,
    glow = { r: 200, g: 170, b: 255 }
  v.grade = { bloom: 1.05, vignette: 0.42, saturation: 1.12, contrast: 1.06, scan: 0, warmth: 0.6 }
  const paint = (w: number, h: number) => {
    back.canvas.width = w
    back.canvas.height = h
    const p = new Px(back),
      R = w
    p.box(0, 0, w, h, '#2b1f4e')
    for (let y = 0; y < h; y += 9)
      for (let x = (y / 9) % 2 ? -9 : 0; x < w; x += 18) {
        const k = (x * 13 + y * 7) % 11
        p.box(x, y, 17, 8, k < 2 ? '#33255c' : k < 4 ? '#2f2256' : '#2c2050').box(x, y, 17, 1, '#3a2b66')
      }
    p.dither(0, 0, w, 40, '#1f1540', 2).dither(0, 40, w, 24, '#1f1540', 1)
    // Window frame, sill with a cactus, curtain.
    const wx = R - 158
    p.box(wx - 5, 3, 156, 104, wood[0]).block(wx - 4, 4, 154, 102, wood, 1)
    p.box(wx, 8, 146, 94, '#141032')
    // Shelf between window and rack.
    p.block(R - 146, 124, 82, 4, wood, 2).box(R - 144, 128, 78, 2, '#1a1233')
    const books = [purple[3], gold[2], red[2], ramp.mint[2], pink[2], steel[2], gold[3]]
    books.forEach((c, i) =>
      p
        .box(R - 142 + i * 6, 124 - 11 - ((i * 5) % 5), 5, 11 + ((i * 5) % 5), c)
        .box(R - 142 + i * 6, 124 - 8, 5, 1, '#ffffff33'),
    )
    p.block(R - 94, 115, 9, 9, ramp.brick, 2)
      .oval(R - 90, 108, 4, 7, leaf[3])
      .box(R - 91, 102, 1, 12, leaf[4])
      .box(R - 88, 105, 1, 1, pink[4])
    p.block(R - 80, 112, 12, 12, steel, 2).box(R - 78, 114, 8, 6, '#1a1233')
    // Poster.
    p.box(R - 138, 142, 30, 40, '#1a1233')
      .box(R - 137, 143, 28, 38, '#ff9f6b')
      .oval(R - 123, 158, 8, 8, '#ffe7b0')
    p.oval(R - 128, 163, 6, 4, '#5a2f6b')
      .oval(R - 118, 163, 6, 4, '#5a2f6b')
      .box(R - 124, 157, 3, 12, '#2a1c40')
    p.box(R - 133, 174, 20, 2, '#2a1c40').box(R - 129, 177, 12, 1, '#2a1c40')
    // Rack.
    const rx = R - 54
    p.box(rx - 2, 130, 50, h - 130, '#0f0a20').block(rx, 132, 46, h - 132, ink, 2)
    p.box(rx + 3, 136, 40, h - 150, '#0c081a')
    for (let i = 0; i < 9; i++)
      p.block(rx + 5, 139 + i * 11, 36, 9, i % 3 === 1 ? purple : steel, 1)
        .box(rx + 8, 143 + i * 11, 12, 1, ink[0])
        .box(rx + 8, 145 + i * 11, 12, 1, ink[0])
    // Desk.
    p.box(0, h - 14, w, 14, wood[1])
      .box(0, h - 14, w, 2, wood[3])
      .box(0, h - 12, w, 1, wood[2])
    for (let x = 0; x < w; x += 23) p.box(x, h - 9 + (x % 3), 14, 1, wood[0])
    // Left corner: a tall plant.
    p.block(4, h - 34, 20, 20, ramp.brick, 2)
    for (let i = 0; i < 7; i++)
      p.line(14, h - 34, 14 + (i - 3) * 7, h - 74 - ((i * 13) % 18), leaf[2 + (i % 2)], 2).oval(
        14 + (i - 3) * 7,
        h - 76 - ((i * 13) % 18),
        4,
        7,
        leaf[2 + (i % 3)],
      )
  }
  return (dt, t) => {
    const s = v.s as Scene,
      { g, glow: lit } = v,
      w = v.w,
      h = v.h,
      R = w,
      calm = v.props.reducedMotion
    if (size !== w + 'x' + h) {
      size = w + 'x' + h
      paint(w, h)
    }
    v.cam.x = w / 2
    v.cam.y = h / 2
    const hacked = s.hacked
    alarm += ((hacked ? 1 : 0) - alarm) * Math.min(1, dt * 3)
    g.drawImage(back.canvas, 0, 0)
    // City and rain behind the glass.
    const wx = R - 158
    g.save()
    g.beginPath()
    g.rect(wx, 8, 146, 94)
    g.clip()
    const p = v.px
    p.box(wx, 8, 146, 94, '#1a1550').box(wx, 50, 146, 30, '#33206a').box(wx, 74, 146, 28, '#5b2d7c')
    p.oval(wx + 112, 26, 9, 9, '#ffe9c0').oval(wx + 108, 24, 8, 8, '#1a1550')
    for (const [i, b] of towers.entries()) {
      p.box(wx + b.x, 102 - b.h, b.w, b.h, i % 2 ? '#150f33' : '#1d1542')
      for (let y = 0; y < b.h - 6; y += 6)
        for (let x = 2; x < b.w - 2; x += 4)
          if ((i * 5 + y * 3 + x * 7 + Math.floor(t * 0.15 + i)) % 5 < 2)
            ((v.glow.fillStyle = i % 3 ? '#ffd27a' : '#7ce0ff'),
              v.glow.fillRect(wx + b.x + x, 105 - b.h + y, 2, 2))
    }
    if (!calm)
      for (const d of drops) {
        d.y = (d.y + d.v * dt) % 100
        p.box(wx + ((d.x + d.y * 0.18) % 146), 8 + d.y, 1, 5, '#8fa8ff55')
      }
    for (const b of beads) {
      if (!calm) b.y = (b.y + b.v * dt) % 94
      p.box(wx + b.x, 8 + b.y, 1, 3, '#c5d4ff88')
    }
    g.restore()
    p.box(wx + 72, 8, 3, 94, wood[1]).box(wx, 54, 146, 3, wood[1])
    // The rack works as hard as the network does.
    const rx = R - 54,
      busy = s.busy
    for (const l of led) {
      const on = Math.sin(t * l.f * (0.8 + busy * 0.6) + l.p) > 0.1
      if (!on) continue
      const row = l.y % 9
      lit.fillStyle =
        alarm > 0.5 && (l.x + row) % 2
          ? '#ff5a5a'
          : l.x % 3 === 0
            ? '#ffc857'
            : l.x % 3 === 1
              ? '#6ff0a8'
              : '#6fd0ff'
      lit.fillRect(rx + 24 + l.x * 3, 142 + row * 11 + (l.y > 8 ? 2 : 0), 1, 1)
    }
    // Neon moth above the rack.
    const hum = calm ? 1 : Math.sin(t * 31) > 0.97 || Math.sin(t * 2.3) > 0.995 ? 0.35 : 1
    lit.globalAlpha = hum
    lit.strokeStyle = '#ff8fd0'
    lit.lineWidth = 1.4
    const mx = R - 84,
      my = 158
    lit.beginPath()
    for (const k of [-1, 1]) {
      lit.moveTo(mx, my)
      lit.bezierCurveTo(mx + k * 6, my - 16, mx + k * 20, my - 14, mx + k * 16, my - 2)
      lit.bezierCurveTo(mx + k * 20, my + 10, mx + k * 6, my + 12, mx, my + 2)
      lit.moveTo(mx, my - 6)
      lit.lineTo(mx + k * 5, my - 13)
    }
    lit.stroke()
    lit.globalAlpha = 1
    // The cat sleeps on the warm rack until something goes wrong.
    v.sprite(cat, alarm > 0.5 ? 2 + (Math.floor(t * 6) % 2) : Math.floor(t * 0.8) % 2, rx + 8, 119)
    // Mug.
    const dx = R - 92
    p.block(dx, h - 25, 12, 12, ramp.mint, 3)
      .box(dx + 12, h - 22, 3, 6, ramp.mint[2])
      .box(dx + 2, h - 25, 8, 1, wood[0])
    if (!calm && Math.random() < dt * 5)
      v.burst(dx + 6, h - 27, {
        n: 1,
        colors: ['#ffffff66', '#ffffff33', '#ffffff11'],
        speed: 3,
        angle: -1.57,
        spread: 0.6,
        life: 1.6,
        drag: 0.4,
        gravity: -9,
        up: 5,
        size: 2,
      })
    // Light: the screen takes the color of whoever leads.
    const hex = crews[s.leader] ?? '#b79cff',
      to = {
        r: parseInt(hex.slice(1, 3), 16),
        g: parseInt(hex.slice(3, 5), 16),
        b: parseInt(hex.slice(5, 7), 16),
      }
    glow = {
      r: glow.r + (to.r - glow.r) * dt * 2,
      g: glow.g + (to.g - glow.g) * dt * 2,
      b: glow.b + (to.b - glow.b) * dt * 2,
    }
    const tone =
      '#' +
      [glow.r, glow.g, glow.b]
        .map((n) =>
          Math.round(Math.max(0, Math.min(255, n)))
            .toString(16)
            .padStart(2, '0'),
        )
        .join('')
    const m = monitorAt(s.back ? 'back' : 'in', v.canvas.clientWidth, v.canvas.clientHeight),
      k = 1 / v.scale
    v.ambient = [0.5 + alarm * 0.1, 0.44 - alarm * 0.1, 0.62 - alarm * 0.12]
    v.light((m.x + m.w) * k, (m.y + m.h * 0.45) * k, 130, tone, 0.85)
    v.light((m.x + m.w / 2) * k, (m.y + m.h) * k, 220, tone, 0.7, 0.3)
    v.light(m.x * k, h * 0.5, 90, tone, 0.6)
    v.light(R - 88, h - 40, 80, '#ffb35c', 0.9)
    v.light(mx, my, 60, '#ff6fc0', 0.75 * hum)
    v.light(rx + 32, 190, 50, alarm > 0.5 ? '#ff4040' : '#58e0b0', 0.6)
    v.light(wx + 73, 40, 100, '#6a78ff', 0.55)
    if (alarm > 0.05)
      v.light(R - 40, 120, 170, '#ff3a3a', alarm * (calm ? 0.45 : 0.45 + 0.4 * Math.sin(t * 7)))
  }
}
