import { download } from '../arts/play'
import type { Stroke, Page } from './model'
type Ctx = CanvasRenderingContext2D
export function paper(w = 1280, h = 800) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  return c
}
function bucket(g: Ctx, s: Stroke) {
  const { width: w, height: h } = g.canvas
  const pixels = g.getImageData(0, 0, w, h),
    data = new Uint32Array(pixels.data.buffer)
  const x = Math.round((s.points[0] * (w - 1)) / 1000),
    y = Math.round((s.points[1] * (h - 1)) / 1000)
  const at = y * w + x,
    base = data[at],
    rgb = parseInt(s.color.slice(1), 16)
  const fill = (0xff000000 | ((rgb & 0xff) << 16) | (rgb & 0xff00) | (rgb >> 16)) >>> 0
  if (base === fill) return
  const queue = new Uint32Array(w * h)
  let end = 0
  function push(i: number) {
    if (data[i] !== base) return
    queue[end++] = i
    data[i] = fill
  }
  push(at)
  for (let i = 0; i < end; i++) {
    const j = queue[i]
    if (j % w) push(j - 1)
    if (j % w !== w - 1) push(j + 1)
    if (j >= w) push(j - w)
    if (j < data.length - w) push(j + w)
  }
  g.putImageData(pixels, 0, 0)
}
function mark(g: Ctx, s: Stroke, fraction: number) {
  const p = s.points,
    tool = s.tool
  const n = Math.min(p.length, Math.max(2, Math.ceil((fraction * p.length) / 2) * 2))
  const { width: w, height: h } = g.canvas
  const x = (i: number) => (p[i] * w) / 1000,
    y = (i: number) => (p[i] * h) / 1000
  const width = (s.width * w) / 900
  const a = x(0),
    b = y(1),
    c = x(n - 2),
    d = y(n - 1)
  const erase = s.color === 'erase' || tool === 'Eraser'
  g.globalCompositeOperation = erase ? 'destination-out' : 'source-over'
  g.lineCap = g.lineJoin = 'round'
  g.strokeStyle = g.fillStyle = erase ? 'black' : s.color
  g.lineWidth = width
  if (tool === 'Box' || tool === 'Oval' || tool === 'Line') {
    g.beginPath()
    if (tool === 'Box') g.rect(a, b, c - a, d - b)
    if (tool === 'Oval')
      g.ellipse((a + c) / 2, (b + d) / 2, Math.abs(c - a) / 2, Math.abs(d - b) / 2, 0, 0, Math.PI * 2)
    if (tool === 'Line') {
      g.moveTo(a, b)
      g.lineTo(c + 0.01, d)
    }
    g.stroke()
    return
  }
  const pressure = (i: number) => (s.pressure?.[i / 2] ?? 9) / 9
  let seed = 3 + p[0] * 317 + p[1] * 67
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  if (tool === 'Crayon' || tool === 'Spray') {
    const spray = tool === 'Spray'
    g.globalAlpha = spray ? 0.54 : 0.59
    for (let i = 0; i < n; i += 2) {
      const j = Math.max(0, i - 2),
        dx = x(i) - x(j),
        dy = y(i + 1) - y(j + 1)
      const size = Math.max(0.8, width * (spray ? 0.07 : 0.14))
      const count = Math.min(256, Math.ceil(13 + Math.hypot(dx, dy) * 2))
      for (let k = 0; k < count; k++) {
        const r = Math.sqrt(rand()) * width * (spray ? 1.65 : 0.56) * pressure(i),
          t = rand() * Math.PI * 2,
          u = rand()
        g.fillRect(x(j) + dx * u + r * Math.cos(t), y(j + 1) + dy * u + r * Math.sin(t), size, size)
      }
    }
    return
  }
  if (tool === 'Pencil') {
    g.lineWidth *= 0.45
    g.globalAlpha = 0.66
  }
  if (tool === 'Marker') {
    g.lineCap = 'square'
    g.globalAlpha = 0.55
    g.lineWidth *= 1.5
  }
  if (tool === 'Watercolour') {
    g.globalAlpha = 0.12
    g.lineWidth *= 1.7
  }
  g.beginPath()
  g.moveTo(a, b)
  for (let i = 2; i < n - 2; i += 2) {
    const ex = (x(i) + x(i + 2)) / 2,
      ey = (y(i + 1) + y(i + 3)) / 2
    g.quadraticCurveTo(x(i), y(i + 1), ex, ey)
    if (s.pressure && (!tool || tool === 'Ink' || erase)) {
      g.lineWidth = width * pressure(i)
      g.stroke()
      g.beginPath()
      g.moveTo(ex, ey)
    }
  }
  g.lineTo(c + 0.01, d)
  g.stroke()
  if (tool === 'Watercolour')
    for (let i = 1; i <= 4; i++) {
      g.lineWidth = width * (1.7 - i * 0.26)
      g.stroke()
    }
  if (tool === 'Pencil') {
    g.globalAlpha = 0.2
    for (let i = 0; i < n; i += 2)
      g.fillRect(x(i) + (rand() - 0.5) * width, y(i + 1) + (rand() - 0.5) * width, 1.6, 1.6)
  }
}
export function paint(g: Ctx, s: Stroke, pct = 1) {
  if (s.tool === 'Fill') {
    bucket(g, s)
    return
  }
  g.save()
  mark(g, s, pct)
  if (s.mirror) {
    g.translate(g.canvas.width, 0)
    g.scale(-1, 1)
    mark(g, s, pct)
  }
  g.restore()
}
export function render(el: HTMLCanvasElement, strokes: Stroke[], progress = 1) {
  const g = el.getContext('2d')!,
    temp = paper(el.width, el.height),
    layer = temp.getContext('2d', { willReadFrequently: true })!
  g.clearRect(0, 0, el.width, el.height)
  for (let z = 0; z <= 1; z++) {
    layer.clearRect(0, 0, el.width, el.height)
    strokes.forEach((s, i) => {
      const pct = progress * strokes.length - i
      if ((s.layer ?? 0) === z && pct > 0) paint(layer, s, pct)
    })
    g.drawImage(temp, 0, 0)
  }
}
export function exportStory(pages: Page[], title: string, creature: boolean) {
  const height = creature ? 397 : 566
  const out = paper(1000, 155 + pages.length * height),
    g = out.getContext('2d')!
  g.fillStyle = '#fff7d8'
  g.fillRect(0, 0, out.width, out.height)
  g.fillStyle = '#272442'
  g.font = '900 58px "Outfit Variable"'
  g.fillText(title, 63, 90, 880)
  g.textAlign = 'center'
  pages.forEach((v, i) => {
    const y = 133 + i * height
    g.fillStyle = '#fff'
    g.fillRect(55, y, 890, height - (creature ? 0 : 18))
    if (v.strokes?.length) {
      const image = paper()
      render(image, v.strokes)
      g.drawImage(image, creature ? 182 : 62, y, creature ? 636 : 876, creature ? 397 : 548)
    } else {
      g.fillStyle = '#272442'
      g.font = '700 39px "Outfit Variable"'
      const lines = (v.text || 'Missing page').match(/.{1,34}(?:\s|$)|.{1,34}/g) ?? []
      lines.forEach((line, k) =>
        g.fillText(line, 500, y + height * 0.5 + (k - (lines.length - 1) * 0.5) * 54, 808),
      )
    }
  })
  out.toBlob((b) => {
    if (b) download(b, 'ink-relay.png')
  })
}
