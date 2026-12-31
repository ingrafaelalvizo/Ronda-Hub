import { useLayoutEffect, useRef, type PointerEvent } from 'react'
import { download } from './play'
import type { Stroke } from './ink'
export function paint(ctx: CanvasRenderingContext2D, s: Stroke, w: number, h: number, pct = 1) {
  const p = s.points,
    end = Math.min(p.length, Math.max(2, Math.floor((p.length * pct) / 2) * 2))
  const x = (i: number) => (p[i] * w) / 1000,
    y = (i: number) => (p[i] * h) / 1000
  ctx.save()
  ctx.globalCompositeOperation = s.color === 'erase' ? 'destination-out' : 'source-over'
  ctx.strokeStyle = s.color
  ctx.lineCap = ctx.lineJoin = 'round'
  ctx.lineWidth = (s.width * w) / 900
  ctx.beginPath()
  ctx.moveTo(x(0), y(1))
  for (let i = 2; i < end - 2; i += 2)
    ctx.quadraticCurveTo(x(i), y(i + 1), (x(i) + x(i + 2)) / 2, (y(i + 1) + y(i + 3)) / 2)
  ctx.lineTo(x(end - 2) + 0.01, y(end - 1))
  ctx.stroke()
  ctx.restore()
}
type Props = {
  strokes: Stroke[]
  onAdd?: (s: Stroke) => void
  color?: string
  width?: number
  progress?: number
}
export default function Sketch({ strokes, onAdd, color = '#223344', width = 9, progress = 1 }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null),
    draft = useRef<Stroke | null>(null)
  const id = useRef(-1)
  function render() {
    const el = canvas.current
    if (!el) return
    const ctx = el.getContext('2d')!,
      w = el.width,
      h = el.height
    ctx.clearRect(0, 0, w, h)
    strokes.forEach((s, i) => {
      const pct = progress * strokes.length - i
      if (pct > 0) paint(ctx, s, w, h, pct)
    })
    if (draft.current) paint(ctx, draft.current, w, h)
  }
  useLayoutEffect(() => {
    render()
  }, [strokes, progress])
  function point(e: PointerEvent<HTMLCanvasElement>) {
    const p = draft.current?.points
    if (!onAdd || !p || id.current !== e.pointerId || p.length >= 480) return
    const r = e.currentTarget.getBoundingClientRect()
    const norm = (v: number) => Math.max(0, Math.min(1000, Math.round(v * 1000)))
    const x = norm((e.clientX - r.left) / r.width),
      y = norm((e.clientY - r.top) / r.height)
    if (p.length && Math.hypot(x - p.at(-2)!, y - p.at(-1)!) < 2) return
    p.push(x, y)
    render()
  }
  function stop(e: PointerEvent<HTMLCanvasElement>) {
    if (id.current !== e.pointerId || !draft.current) return
    const s = draft.current
    draft.current = null
    id.current = -1
    if (s.points.length) onAdd?.(s)
  }
  return (
    <canvas
      width="1600"
      height="1000"
      ref={canvas}
      aria-label="Drawing canvas"
      style={{
        display: 'block',
        width: '100%',
        height: '100%',
        cursor: onAdd ? 'crosshair' : 'default',
        touchAction: 'none',
        pointerEvents: onAdd ? 'auto' : 'none',
      }}
      onPointerDown={(e) => {
        if (e.button !== 0 || !onAdd || draft.current) return
        e.currentTarget.setPointerCapture(e.pointerId)
        id.current = e.pointerId
        draft.current = { color, width, points: [] }
        point(e)
      }}
      onPointerMove={point}
      onPointerUp={stop}
      onPointerCancel={stop}
      onLostPointerCapture={stop}
    />
  )
}
export function postcard(strokes: Stroke[], name: string) {
  const out = document.createElement('canvas'),
    paper = document.createElement('canvas')
  out.width = 1700
  out.height = 1190
  paper.width = 1600
  paper.height = 1000
  const ctx = out.getContext('2d')!,
    draw = paper.getContext('2d')!
  for (const stroke of strokes) paint(draw, stroke, 1600, 1000)
  ctx.fillStyle = '#fff5da'
  ctx.fillRect(0, 0, 1700, 1190)
  ctx.fillStyle = 'white'
  ctx.fillRect(50, 50, 1600, 1000)
  ctx.drawImage(paper, 50, 50)
  ctx.fillStyle = '#26223b'
  ctx.font = 'bold italic 50px Georgia'
  ctx.fillText('Ink Relay', 55, 1138)
  ctx.textAlign = 'right'
  ctx.fillText(name, 1645, 1138, 850)
  out.toBlob((blob) => {
    if (blob) download(blob, 'ink-relay-postcard.png')
  })
}
