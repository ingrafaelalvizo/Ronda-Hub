import { useLayoutEffect, useRef, useState, memo, type PointerEvent } from 'react'
import { paint, paper, render } from './paint'
import type { Stroke, Tool } from './model'

export const Drawing = memo(function Drawing({
  strokes,
  progress = 1,
  small = false,
}: {
  strokes: Stroke[]
  progress?: number
  small?: boolean
}) {
  const ref = useRef<HTMLCanvasElement>(null)
  useLayoutEffect(() => {
    if (ref.current) render(ref.current, strokes, progress)
  }, [strokes, progress])
  return <canvas ref={ref} width={small ? 480 : 1280} height={small ? 300 : 800} aria-label="Illustration" />
})
type Props = {
  lines: Stroke[]
  add: (stroke: Stroke) => void
  tool: Tool | 'Picker' | 'Pan'
  layer: number
  color: string
  width: number
  choose: (v: string) => void
  mirror: boolean
  grid: boolean
  zoom: number
  scale: (v: number) => void
  creature?: number
  scratch: (speed: number) => void
  paused: boolean
}
const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v))
export default function Sketch({
  lines,
  add,
  tool,
  layer,
  color,
  width,
  choose,
  mirror,
  grid,
  zoom,
  scale,
  creature,
  scratch,
  paused,
}: Props) {
  const ref = useRef<HTMLCanvasElement>(null)
  const [cache] = useState(() => [paper(), paper(), paper()])
  const [offset, pan] = useState({ x: 0, y: 0 })
  const drag = useRef<{ id: number; stroke?: Stroke; dx: number; dy: number } | undefined>(undefined)
  function draw(s?: Stroke) {
    const el = ref.current
    if (!el) return
    const g = el.getContext('2d')!
    g.clearRect(0, 0, el.width, el.height)
    for (let i = 0; i < 2; i++) {
      const layer = cache[i]
      if (s && i === s.layer && s.tool !== 'Fill') {
        const temp = cache[2],
          ctx = temp.getContext('2d')!
        ctx.clearRect(0, 0, el.width, el.height)
        ctx.drawImage(layer, 0, 0)
        paint(ctx, s)
        g.drawImage(temp, 0, 0)
      } else g.drawImage(layer, 0, 0)
    }
  }
  useLayoutEffect(() => {
    for (const el of cache.slice(0, 2))
      el.getContext('2d', { willReadFrequently: true })!.clearRect(0, 0, el.width, el.height)
    for (const s of lines) paint(cache[s.layer ?? 0].getContext('2d')!, s)
    draw(drag.current?.stroke)
  }, [lines])
  useLayoutEffect(() => {
    if (paused) {
      drag.current = undefined
      draw()
    }
  }, [paused])
  useLayoutEffect(() => {
    pan({ x: 0, y: 0 })
  }, [zoom])
  function point(e: globalThis.PointerEvent, r: DOMRect) {
    return [
      Math.round(clamp(((e.clientX - r.left) * 1000) / r.width, 0, 1000)),
      Math.round(clamp(((e.clientY - r.top) * 1000) / r.height, 0, 1000)),
    ]
  }
  function move(e: PointerEvent<HTMLCanvasElement>) {
    const d = drag.current
    if (paused || !d || d.id !== e.pointerId) return
    const r = e.currentTarget.getBoundingClientRect()
    const s = d.stroke
    if (!s) {
      const mx = (r.width - r.width / zoom) / 2,
        my = mx * 0.625
      pan({ x: clamp(e.clientX - d.dx, -mx, mx), y: clamp(e.clientY - d.dy, -my, my) })
      return
    }
    const raw = e.nativeEvent,
      samples = raw.getCoalescedEvents?.() ?? []
    let distance = 0
    for (const event of samples.length ? samples : [raw]) {
      const [x, y] = point(event, r),
        p = s.points
      const step = Math.hypot(x - p.at(-2)!, y - p.at(-1)!)
      if (step < 2 || s.tool === 'Fill') continue
      distance += step
      if (['Line', 'Box', 'Oval'].includes(s.tool!)) p.splice(2, 2, x, y)
      else {
        if (p.length >= 960) {
          s.points = p.filter((_, i) => i % 4 < 2)
          if (s.pressure) s.pressure = s.pressure.filter((_, i) => !(i % 2))
        }
        s.points.push(x, y)
        s.pressure?.push(Math.max(2, Math.round(event.pressure * 15)))
      }
    }
    if (distance > 0) scratch(distance)
    const predicted = raw.getPredictedEvents?.().at(0)
    if (predicted && s.tool === 'Ink' && raw.type === 'pointermove') {
      const [x, y] = point(predicted, r)
      if (Math.hypot(x - s.points.at(-2)!, y - s.points.at(-1)!) < 25) {
        draw({ ...s, points: [...s.points, x, y] })
        return
      }
    }
    draw(s)
  }
  function down(e: PointerEvent<HTMLCanvasElement>) {
    if (paused || drag.current || (e.button !== 0 && e.button !== 1)) return
    const el = e.currentTarget,
      [x, y] = point(e.nativeEvent, el.getBoundingClientRect())
    if (tool === 'Picker') {
      const px = el
        .getContext('2d')!
        .getImageData(
          Math.min(el.width - 1, Math.floor((x * el.width) / 1000)),
          Math.min(el.height - 1, Math.floor((y * el.height) / 1000)),
          1,
          1,
        ).data
      choose(
        px[3] ? '#' + [...px.slice(0, 3)].map((n) => n.toString(16).padStart(2, '0')).join('') : '#ffffff',
      )
      return
    }
    el.setPointerCapture(e.pointerId)
    const stroke: Stroke | undefined =
      tool === 'Pan' || e.button === 1
        ? undefined
        : {
            points: [x, y],
            color: tool === 'Eraser' ? 'erase' : color,
            width,
            tool,
            layer,
            mirror: mirror && tool !== 'Fill',
            pressure:
              e.pointerType === 'pen' && !['Line', 'Box', 'Oval', 'Fill'].includes(tool)
                ? [Math.max(2, Math.round(e.pressure * 15))]
                : undefined,
          }
    drag.current = { id: e.pointerId, stroke, dx: e.clientX - offset.x, dy: e.clientY - offset.y }
    if (stroke) {
      draw(stroke)
      scratch(5)
    }
  }
  function finish(e: PointerEvent<HTMLCanvasElement>) {
    const d = drag.current
    if (!d || e.pointerId !== d.id) return
    if (e.type === 'pointerup') move(e)
    drag.current = undefined
    if (d.stroke && !paused && e.type !== 'pointercancel') add(d.stroke)
    draw()
  }
  return (
    <div
      className="ti-page"
      onWheel={(e) => {
        if (!paused) scale(clamp(zoom - Math.sign(e.deltaY) * 0.5, 1, 4))
      }}
    >
      <div
        className={'ti-surface' + (grid ? ' grid' : '')}
        style={{ transform: 'translate(' + offset.x + 'px,' + offset.y + 'px) scale(' + zoom + ')' }}
      >
        <canvas
          width="1280"
          height="800"
          aria-label="Drawing canvas"
          ref={ref}
          style={{ cursor: tool === 'Pan' ? 'grab' : 'crosshair' }}
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={finish}
          onPointerCancel={finish}
          onLostPointerCapture={finish}
        />
        {mirror && <div className="ti-axis" />}
        {creature !== undefined && (
          <>
            {creature > 0 && <div className="ti-seam top" />}
            {creature < 2 && <div className="ti-seam bottom" />}
          </>
        )}
      </div>
    </div>
  )
}
