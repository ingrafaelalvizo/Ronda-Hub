import { useEffect, useRef, type PointerEvent } from 'react'
import { along, followRadius, near, orbitBox, targetRadius, type Point } from './orbit'
import { colors, type Cue } from './chart'
import type { Performance } from './usePerformance'

function aim(e: PointerEvent<SVGSVGElement>) {
  const mat = e.currentTarget.getScreenCTM()
  if (!mat) return
  const { x, y } = new DOMPoint(e.clientX, e.clientY).matrixTransform(mat.inverse())
  return { x, y }
}

function Slide({ cue, elapsed, cursor }: { cue: Cue; elapsed: number; cursor?: Point }) {
  const { start, control, end } = cue.arc!
  const d = `M${start.x} ${start.y} Q${control.x} ${control.y} ${end.x} ${end.y}`
  const progress = (elapsed - cue.time) / cue.hold
  const head = along(cue.arc!, progress)
  const color = !cursor || near(cursor, head, followRadius) ? '#91ffe2' : '#ff8a90'
  return (
    <g className="lc-slide" fill="none" strokeLinecap="round">
      <path d={d} stroke={color} strokeWidth={70} opacity=".5" />
      <path d={d} stroke="#1e2242" strokeWidth={63} />
      <path d={d} stroke={color} strokeWidth={5} strokeDasharray="1 16" />
      <circle cx={end.x} cy={end.y} r={24} stroke={color} strokeWidth={4} />
      <circle cx={end.x} cy={end.y} r={10} fill={color} />
      {cursor && (
        <circle
          cx={end.x}
          cy={end.y}
          r={24 + Math.max(0, 1 - progress) * 65}
          stroke="white"
          strokeWidth={4}
        />
      )}
      {cursor && (
        <g transform={`translate(${head.x} ${head.y})`}>
          <circle r={followRadius} fill={color} fillOpacity=".16" stroke={color} strokeWidth={3} />
          <circle r={27} fill={color} stroke="white" strokeWidth={4} />
          <circle r={15} fill="#221834" />
        </g>
      )}
    </g>
  )
}

type Drag = { pointer: number; lane: number; cursor: Point }
export default function Orbit({ show }: { show: Performance }) {
  const { now, s, next, cues, holding, leadMs, windowMs, chart, trace } = show
  const drag = useRef<Drag | null>(null)
  const flash = useRef<{ at: number; center: Point } | null>(null)
  const traceNow = useRef(trace)
  traceNow.current = trace
  // Sample the held position at a bounded rate, even if the pointer is still.
  useEffect(() => {
    if (!holding) return
    const id = window.setInterval(() => {
      if (drag.current) traceNow.current(drag.current.cursor)
    }, 65)
    return () => window.clearInterval(id)
  }, [holding])
  function down(e: PointerEvent<SVGSVGElement>) {
    if (e.button !== 0 || !e.isPrimary) return
    const point = aim(e)
    if (!point) return
    const cue = show.press(0, point)
    if (!cue?.arc) return
    flash.current = { at: now, center: cue.arc.start }
    if (cue.hold) {
      drag.current = { pointer: e.pointerId, lane: cue.lane, cursor: point }
      e.currentTarget.setPointerCapture(e.pointerId)
    }
  }
  function lift(e: PointerEvent<SVGSVGElement>) {
    const active = drag.current
    if (!active || active.pointer !== e.pointerId) return
    drag.current = null
    show.up(active.lane, undefined, e.type === 'pointerup' ? aim(e) : undefined)
  }

  const elapsed = now - s.start
  const visible = cues
    .slice(next, next + 8)
    .map((cue, i) => ({ cue, i: next + i }))
    .filter(({ cue }) => cue.arc && cue.time >= elapsed - windowMs && cue.time <= elapsed + leadMs)
  const intro = Math.ceil(-elapsed / (chart?.interval ?? 1000))
  const burst = flash.current
  return (
    <svg
      className="lc-orbit"
      viewBox={orbitBox}
      aria-label="Orbit · tap numbered circles as the rings meet and follow curved notes"
      onPointerDown={down}
      onPointerMove={(e) => {
        const active = drag.current
        if (active?.pointer === e.pointerId) active.cursor = aim(e) ?? active.cursor
      }}
      onPointerUp={lift}
      onLostPointerCapture={lift}
      onPointerCancel={lift}
    >
      {intro > 0 && (
        <text className="lc-orbit-intro" x="500" y="230">
          Ready · {intro}
        </text>
      )}
      {visible.map(({ cue }, i) => {
        if (!i) return null
        const prev = visible[i - 1].cue
        const a = prev.hold ? prev.arc!.end : prev.arc!.start
        const b = cue.arc!.start
        return (
          <line
            key={cue.time}
            x1={a.x}
            y1={a.y}
            x2={b.x}
            y2={b.y}
            stroke="#d9beed"
            strokeOpacity=".45"
            strokeWidth="3"
            strokeDasharray="7 12"
          />
        )
      })}
      {visible
        .slice()
        .reverse()
        .map(({ cue, i }) => {
          const { x, y } = cue.arc!.start
          const wait = Math.max(0, cue.time - elapsed)
          const ready = wait <= windowMs
          const color = cue.hold ? '#91ffe2' : colors[Math.floor(i / 4) % colors.length]
          const opacity = Math.min(1, 0.4 + (leadMs - wait) / 550)
          return (
            <g key={cue.time} opacity={opacity}>
              {cue.hold > 0 && <Slide cue={cue} elapsed={elapsed} />}
              <g className="lc-target" data-ready={ready} transform={`translate(${x} ${y})`}>
                <circle
                  r={targetRadius + (62 * wait) / leadMs}
                  fill="none"
                  stroke={ready ? '#fff' : color}
                  strokeWidth={ready ? 8 : 3}
                />
                <circle r={targetRadius} fill={ready ? color : '#261d39'} stroke={color} strokeWidth="5" />
                <circle r={targetRadius - 9} fill="none" stroke={color} strokeOpacity=".4" strokeWidth="2" />
                <text fill={ready ? '#1a1530' : '#fff'}>{(i % 8) + 1}</text>
              </g>
            </g>
          )
        })}
      {holding?.arc && <Slide cue={holding} elapsed={elapsed} cursor={drag.current?.cursor} />}
      {burst && now - burst.at < 250 && (
        <circle
          cx={burst.center.x}
          cy={burst.center.y}
          r={45 + (now - burst.at) / 6}
          stroke="white"
          fill="none"
          strokeWidth="6"
          opacity={1 - (now - burst.at) / 250}
        />
      )}
    </svg>
  )
}
