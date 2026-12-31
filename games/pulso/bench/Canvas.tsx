import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type PointerEvent } from 'react'
import { Crosshair, Minus, Plus, TriangleAlert, MousePointer2 } from 'lucide-react'
import type { GameProps } from '../../../packages/game-sdk'
import { catalog, portType, type Part, type Wire } from './engine'
import { PartArt, pigment } from './parts'
import { colors, type BenchAction, type BenchView } from './types'

type Point = { x: number; y: number }
type Port = { id: number; i: number; out: boolean }
type Hand = Point & { at: number }
type Drag = { anchor: Point; start: Point; id?: number; ghost?: Point }
export type Send = (a: BenchAction) => void
const textColor: Record<string, string> = {
  power: '#ff895f',
  signal: '#ffd15c',
  shaft: '#b5a2ff',
  video: '#71ceff',
  lan: '#74e1b0',
}
const portColor = (name: string) => textColor[portType(name)]
const offset = (n: number, i: number) => (i - (n - 1) / 2) * (n === 4 ? 24 : n === 3 ? 26 : 28)
function pin(p: Part, out: boolean, i: number) {
  const s = catalog[p.kind]
  return { x: p.x + (out ? 82 : -82), y: p.y + offset((out ? s.outputs : s.inputs).length, i) }
}
function curve(a: Point, b: Point) {
  const u = Math.max(46, Math.abs(b.x - a.x) * 0.45)
  return (
    'M' + a.x + ',' + a.y + ' C' + (a.x + u) + ',' + a.y + ' ' + (b.x - u) + ',' + b.y + ' ' + b.x + ',' + b.y
  )
}
const grid = (n: number) => Math.round(n / 8) * 8
const pos = (p: Point) => ({ left: p.x, top: p.y })
export type BenchProps = {
  p: GameProps
  s: BenchView
  send: Send
  pick: (id: number) => void
  tool?: string
  cancel: () => void
  selected?: number
  fit: number
  tip?: Wire
  readonly: boolean
  trial?: boolean
}
export function Canvas({ p, s, send, pick, tool, cancel, selected, fit, tip, readonly, trial }: BenchProps) {
  const root = useRef<HTMLDivElement>(null),
    last = useRef(0)
  const [cam, aim] = useState({ x: 0, y: 0, z: 1 }),
    [drag, move] = useState<Drag>(),
    [pointer, point] = useState<Point>(),
    [first, start] = useState<Port>()
  const [hands, update] = useState<Record<string, Hand>>({})
  const parts = s.board.parts.map((n) => (drag?.id === n.id && drag.ghost ? { ...n, ...drag.ghost } : n))
  const find = (id: number) => parts.find((v) => v.id === id)
  function autosize() {
    const el = root.current!
    const xs = parts.map((n) => n.x),
      ys = parts.map((n) => n.y)
    const ax = parts.length ? Math.min(...xs) : 0,
      bx = parts.length ? Math.max(...xs) : 0
    const ay = parts.length ? Math.min(...ys) : 0,
      by = parts.length ? Math.max(...ys) : 0
    const z = Math.max(
      0.12,
      Math.min(1.18, el.clientWidth / (bx - ax + 238), (el.clientHeight - 32) / (by - ay + 208)),
    )
    aim({ x: el.clientWidth / 2 - ((ax + bx) * z) / 2, y: el.clientHeight / 2 - ((ay + by) * z) / 2 - 6, z })
  }
  const resizeFit = useRef(autosize)
  resizeFit.current = autosize
  useLayoutEffect(() => {
    autosize()
    move(undefined)
    start(undefined)
  }, [fit, s.epoch, s.viewing])
  useEffect(() => {
    const resize = new ResizeObserver(() => resizeFit.current())
    resize.observe(root.current!)
    return () => resize.disconnect()
  }, [])
  useEffect(() => {
    start(undefined)
  }, [tool])
  useEffect(() => {
    if (p.paused) {
      move(undefined)
      start(undefined)
    }
  }, [p.paused])
  useEffect(() => {
    const ends = p.subscribe((e) => {
      if (e.type === 'hand' && e.id !== p.me.id)
        update((old) => ({ ...old, [e.id]: { x: e.x, y: e.y, at: Date.now() } }))
    })
    const clear = setInterval(
      () =>
        update((old) =>
          Object.values(old).some((h) => Date.now() - h.at > 2500)
            ? Object.fromEntries(Object.entries(old).filter(([, h]) => Date.now() - h.at < 2500))
            : old,
        ),
      600,
    )
    return () => {
      ends()
      clearInterval(clear)
    }
  }, [p.subscribe, p.me.id])
  useEffect(() => {
    const input = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        start(undefined)
        move(undefined)
        cancel()
      }
    }
    window.addEventListener('keydown', input)
    return () => window.removeEventListener('keydown', input)
  })
  const screen = (e: { clientX: number; clientY: number }) => {
    const b = root.current!.getBoundingClientRect()
    return { x: e.clientX - b.left, y: e.clientY - b.top }
  }
  const world = (e: { clientX: number; clientY: number }) => {
    const pt = screen(e)
    return { x: (pt.x - cam.x) / cam.z, y: (pt.y - cam.y) / cam.z }
  }
  function zoom(
    by: number,
    anchor = { x: root.current!.clientWidth / 2, y: root.current!.clientHeight / 2 },
  ) {
    aim((c) => {
      const z = Math.max(0.12, Math.min(2.4, c.z * by))
      return { z, x: anchor.x - ((anchor.x - c.x) * z) / c.z, y: anchor.y - ((anchor.y - c.y) * z) / c.z }
    })
  }
  function connect(port: Port) {
    if (readonly) return
    cancel()
    if (!first || first.out === port.out) {
      start(first?.id === port.id && first.i === port.i ? undefined : port)
      return
    }
    const [src, dest] = port.out ? [port, first] : [first, port]
    send({ type: 'wire', wire: { from: src.id, out: src.i, to: dest.id, input: dest.i } })
    start(undefined)
  }
  function down(e: PointerEvent, n?: Part) {
    if (p.paused || e.button === 2 || (e.target as Element).closest('button,input,select')) return
    e.stopPropagation()
    const at = world(e)
    if (n && e.button === 0) {
      pick(n.id)
      if (readonly) return
    } else if (tool && e.button === 0 && !readonly) {
      send({ type: 'place', kind: tool, x: grid(at.x), y: grid(at.y) })
      if (!e.shiftKey) cancel()
      return
    } else if (first) {
      start(undefined)
      return
    }
    root.current!.setPointerCapture(e.pointerId)
    move({ anchor: screen(e), start: n && e.button === 0 ? n : cam, id: e.button === 0 ? n?.id : undefined })
  }
  const trace = (e: PointerEvent) => {
    const at = world(e)
    point(at)
    if (!p.paused && !s.versus && !readonly && performance.now() - last.current > 85 && s.makers.length > 1) {
      send({ type: 'cursor', ...at })
      last.current = performance.now()
    }
    if (!drag) return
    const pt = screen(e),
      x = pt.x - drag.anchor.x,
      y = pt.y - drag.anchor.y
    if (drag.id == null) aim({ ...cam, x: drag.start.x + x, y: drag.start.y + y })
    else if (Math.abs(x) + Math.abs(y) > 3)
      move({ ...drag, ghost: { x: grid(drag.start.x + x / cam.z), y: grid(drag.start.y + y / cam.z) } })
  }
  function lead(w: Wire, guide = false) {
    const a = find(w.from),
      b = find(w.to)
    if (!a || !b) return null
    const color = portColor(catalog[a.kind].outputs[w.out])
    const hot = s.running && !!s.readings[a.id]?.out[w.out]
    const d = curve(pin(a, true, w.out), pin(b, false, w.input))
    return (
      <g className={guide ? 'is-guide' : ''} key={(guide ? 'g' : 'w') + w.to + '-' + w.input}>
        <path d={d} stroke="#0c1f22" strokeWidth="10" />
        <path d={d} stroke={color} strokeWidth="6" />
        {hot && !guide && (
          <path className="wb-flow" d={d} stroke="#fff7dc" strokeWidth="2.5" strokeDasharray="6 19" />
        )}
      </g>
    )
  }
  const source = first && find(first.id)
  const linked =
    first && source
      ? (first.out ? catalog[source.kind].outputs : catalog[source.kind].inputs)[first.i]
      : undefined
  return (
    <div
      ref={root}
      className={'wb-mat' + (tool ? ' placing' : '') + (drag ? ' dragging' : '')}
      style={{
        backgroundPosition: cam.x + 'px ' + cam.y + 'px',
        backgroundSize: [32, 32, 160, 160].map((x) => x * cam.z + 'px ' + x * cam.z + 'px').join(','),
      }}
      onPointerDown={(e) => down(e)}
      onPointerMove={trace}
      onPointerLeave={() => point(undefined)}
      onPointerUp={() => {
        if (drag?.id != null && drag.ghost) send({ type: 'move', id: drag.id, ...drag.ghost })
        move(undefined)
      }}
      onPointerCancel={() => move(undefined)}
      onContextMenu={(e) => {
        e.preventDefault()
        start(undefined)
        cancel()
      }}
      onWheel={(e) => zoom(e.deltaY > 0 ? 0.88 : 1 / 0.88, screen(e))}
    >
      {!parts.length && !tool && (
        <div className="wb-blank">
          <Plus />
          Pick a part, then click the mat
        </div>
      )}
      <div
        className="wb-world"
        style={{ transform: 'translate(' + cam.x + 'px,' + cam.y + 'px) scale(' + cam.z + ')' }}
      >
        <svg className="wb-cables" width="1" height="1" fill="none">
          {s.board.wires.map((w) => lead(w))}
          {tip && !first && lead(tip, true)}
          {first && source && pointer && (
            <path
              d={
                first.out
                  ? curve(pin(source, true, first.i), pointer)
                  : curve(pointer, pin(source, false, first.i))
              }
              stroke={portColor(linked!)}
              strokeWidth="4"
              strokeDasharray="6 6"
            />
          )}
        </svg>
        {parts.map((n) => {
          const spec = catalog[n.kind],
            r = s.readings[n.id]
          const ports = (keys: string[], out: boolean) =>
            keys.map((key, i) => {
              const w = !out && s.board.wires.find((w) => w.to === n.id && w.input === i)
              const active = first?.id === n.id && first.i === i && first.out === out
              const hint =
                tip && (out ? tip.from === n.id && tip.out === i : tip.to === n.id && tip.input === i)
              const dim = linked && (first?.out === out || portType(key) !== portType(linked))
              return (
                <button
                  key={i}
                  type="button"
                  className={
                    'wb-jack ' +
                    (out ? 'out' : 'in') +
                    (active ? ' active' : hint && !first ? ' hint' : '') +
                    (dim && !active ? ' dim' : '')
                  }
                  title={key + (w ? ' · Right click to disconnect' : '')}
                  data-input={!out ? i : undefined}
                  data-output={out ? i : undefined}
                  aria-label={spec.label + ' ' + (out ? 'out ' : 'in ') + key + ' ' + (i + 1)}
                  style={{ top: 58 + offset(keys.length, i), '--jack': portColor(key) } as CSSProperties}
                  onClick={() => connect({ id: n.id, i, out })}
                  onContextMenu={(e) => {
                    e.preventDefault()
                    if (w && !readonly) send({ type: 'cut', to: n.id, input: i })
                  }}
                >
                  <i />
                  {key}
                </button>
              )
            })
          return (
            <div
              className={
                'wb-piece' +
                (n.id === selected ? ' current' : '') +
                (r?.active ? ' live' : '') +
                (drag?.id === n.id ? ' lifted' : '')
              }
              key={n.id}
              data-part={n.id}
              data-kind={n.kind}
              style={{ ...pos(n), '--accent': pigment[spec.group] } as CSSProperties}
              onPointerDown={(e) => down(e, n)}
            >
              <div className="wb-label">
                {spec.label}
                {r?.warn ? <TriangleAlert /> : <i />}
              </div>
              <button
                className="wb-device"
                aria-label={spec.label + ' ' + (spec.toggle ?? 'inspect')}
                title={spec.toggle ? spec.toggle + ' · click to operate' : spec.info}
                onClick={() => {
                  pick(n.id)
                  if (spec.toggle && (!readonly || trial)) send({ type: 'flip', id: n.id })
                }}
              >
                <PartArt kind={n.kind} r={r} on={n.on} value={n.value} />
              </button>
              <div className="wb-read">
                {r?.label || (spec.toggle ? (n.on ? 'ON' : 'OFF') : spec.knob ? n.value + spec.knob[4] : '—')}
              </div>
              {ports(spec.inputs, false)}
              {ports(spec.outputs, true)}
            </div>
          )
        })}
        {tool && pointer && (
          <div className="wb-ghost" style={pos(pointer)}>
            <PartArt kind={tool} />
          </div>
        )}
        {Object.entries(hands).map(([id, h]) => {
          const person = s.makers.find((m) => m.id === id)
          return (
            person?.online && (
              <div key={id} className="wb-hand" style={{ ...pos(h), color: colors[person.tint] }}>
                <MousePointer2 fill="currentColor" />
                {person.name}
              </div>
            )
          )
        })}
      </div>
      <div className="wb-zoom">
        <button aria-label="Zoom out" onClick={() => zoom(0.8)}>
          <Minus />
        </button>
        <span>{Math.round(cam.z * 100)}%</span>
        <button aria-label="Zoom in" onClick={() => zoom(1.25)}>
          <Plus />
        </button>
        <button aria-label="Fit design" title="Fit design · F" onClick={autosize}>
          <Crosshair />
        </button>
      </div>
      {(linked || tool) && (
        <button
          className="wb-hint"
          onClick={() => {
            start(undefined)
            cancel()
          }}
        >
          {linked
            ? 'Choose a ' + portType(linked) + ' ' + (first?.out ? 'input' : 'output')
            : 'Place ' + catalog[tool!].label}{' '}
          · Esc
        </button>
      )}
    </div>
  )
}
