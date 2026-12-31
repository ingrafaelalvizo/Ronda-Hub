// Driving interface. Fast values are written straight to the page once per frame.
import { ArrowLeft, Camera, RotateCcw } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Btn, Coach, Prompts, Slot } from '../common/ui'
import { Clock, Dot, Medal, outline, placeText, useFrame } from './bits'
import { hex } from './look'
import { lapText, medalNames, type View } from './net'
import { live, type Note, type Show } from './game'

const text = (el: Element | null | undefined, v: string) => {
  if (el && el.textContent !== v) el.textContent = v
}
function Map({ show, version }: { show: Show; version: number }) {
  const course = show.course,
    shape = useMemo(
      () => course && outline('live/' + show.shown + '/' + version, course.data.pieces),
      [course, show, version],
    )
  const dots = useRef<SVGGElement>(null)
  useFrame(() => {
    const g = dots.current
    if (!g) return
    while (g.childElementCount < live.cars.length)
      g.appendChild(document.createElementNS('http://www.w3.org/2000/svg', 'circle'))
    while (g.childElementCount > live.cars.length) g.lastElementChild!.remove()
    // The own car is drawn last, on top.
    const list = [...live.cars].sort((a, b) => Number(a.me) - Number(b.me))
    list.forEach((c, i) => {
      const e = g.children[i]
      e.setAttribute('cx', c.x.toFixed(1))
      e.setAttribute('cy', c.z.toFixed(1))
      e.setAttribute('fill', hex(c.color))
      e.setAttribute('class', c.me ? 'me' : '')
    })
  })
  if (!shape) return null
  const [, , w, h] = shape.box.split(' ').map(Number),
    r = Math.max(w, h) / 30
  return (
    <svg className="map" viewBox={shape.box} style={{ ['--r' as string]: r }} aria-label="Track map">
      <path d={shape.d} className="edge" strokeWidth={r * 2.1} />
      <path d={shape.d} className="road" strokeWidth={r * 1.1} />
      <rect
        x={shape.start[0] - r * 0.9}
        y={shape.start[1] - r * 0.9}
        width={r * 1.8}
        height={r * 1.8}
        className="line"
      />
      <g ref={dots} />
    </svg>
  )
}
const arc = (from: number, to: number, r = 78) => {
  const p = (a: number) => `${(100 + Math.cos(a) * r).toFixed(1)} ${(100 + Math.sin(a) * r).toFixed(1)}`
  return `M${p(from)}A${r} ${r} 0 ${to - from > Math.PI ? 1 : 0} 1 ${p(to)}`
}
const a0 = Math.PI * 0.75,
  a1 = Math.PI * 2.06,
  sweep = 78 * (a1 - a0)
function Dash() {
  const speed = useRef<HTMLElement>(null),
    gear = useRef<HTMLElement>(null),
    needle = useRef<SVGPathElement>(null),
    boost = useRef<HTMLElement>(null),
    box = useRef<HTMLDivElement>(null)
  useFrame(() => {
    text(speed.current, String(Math.round(live.speed)))
    text(gear.current, live.gear)
    needle.current?.setAttribute('stroke-dasharray', `${(sweep * Math.min(1, live.rpm)).toFixed(1)} 600`)
    if (boost.current) boost.current.style.transform = `scaleX(${live.boost.toFixed(3)})`
    box.current?.classList.toggle('is-red', live.rpm > 0.93)
    box.current?.classList.toggle('is-burst', live.burst)
    box.current?.classList.toggle('is-full', live.boost > 0.98)
  })
  return (
    <div className="dash" ref={box}>
      <svg viewBox="0 0 200 200" aria-hidden="true">
        <path d={arc(a0, a1)} className="rail" />
        <path d={arc(a0 + (a1 - a0) * 0.86, a1)} className="limit" />
        <path d={arc(a0, a1)} className="fill" ref={needle} />
        {Array.from({ length: 9 }, (_, i) => {
          const a = a0 + ((a1 - a0) * i) / 8
          return (
            <line
              key={i}
              x1={100 + Math.cos(a) * 64}
              y1={100 + Math.sin(a) * 64}
              x2={100 + Math.cos(a) * 58}
              y2={100 + Math.sin(a) * 58}
            />
          )
        })}
      </svg>
      <b ref={speed}>0</b>
      <small>km/h</small>
      <em ref={gear}>1</em>
      <span className="boost">
        <i ref={boost} />
        <small>Boost</small>
      </span>
    </div>
  )
}
function Times({ show, view }: { show: Show; view: View }) {
  const time = useRef<HTMLElement>(null),
    best = useRef<HTMLElement>(null)
  useFrame(() => {
    text(time.current, live.time ? lapText(live.time).slice(0, -1) : '0:00.00')
    text(best.current, live.best ? lapText(live.best) : '-:--.---')
  })
  const seat = view.seats.find((s) => s.id === show.id),
    t = view.phase === 'shop' ? view.shelf.find((s) => s.id === seat?.track) : undefined,
    goal = t?.medals.length ? [3, 2, 1, 0].find((i) => !t.mine || t.mine.time > t.medals[i]) : undefined
  return (
    <div className="times">
      <b ref={time} />
      <span>
        Best <i ref={best} />
      </span>
      {t?.mine && (
        <span>
          <Medal n={t.mine.medal} size={16} /> Record <i>{lapText(t.mine.time)}</i>
        </span>
      )}
      {t && goal !== undefined && (
        <span>
          <Medal n={4 - goal} size={16} /> {medalNames[4 - goal]} <i>{lapText(t.medals[goal])}</i>
        </span>
      )}
    </div>
  )
}
function Order({ show, view }: { show: Show; view: View }) {
  const [rows, set] = useState<string[]>([])
  const place = useRef<HTMLElement>(null),
    lap = useRef<HTMLElement>(null)
  useFrame(() => {
    const next = live.order.map((o) => o.id)
    if (next.join() !== rows.join()) set(next)
    text(place.current, String(show.finished?.place ?? live.place))
    text(lap.current, `Lap ${Math.min(Math.max(1, live.lap), view.laps)} of ${view.laps}`)
  })
  return (
    <div className="order">
      <div className="place">
        <b ref={place} />
        <span>
          <small>of {rows.length || view.seats.length}</small>
          <i ref={lap} />
        </span>
      </div>
      <ol>
        {rows.map((id, i) => {
          const s = view.seats.find((q) => q.id === id)
          return (
            s && (
              <li key={id} className={id === show.id ? 'is-me' : ''}>
                <em>{i + 1}</em>
                <Dot color={s.color} />
                {s.name}
              </li>
            )
          )
        })}
      </ol>
    </div>
  )
}
function Middle({ show }: { show: Show }) {
  const drift = useRef<HTMLDivElement>(null),
    wrong = useRef<HTMLDivElement>(null),
    dark = useRef<HTMLDivElement>(null)
  const [split, set] = useState<{ id: number; text: string; tone: string }>()
  useEffect(() => {
    let n = 0,
      timer = 0
    const off = show.hear((e: Note) => {
      if (e.kind !== 'split') return
      set({ id: ++n, text: e.text, tone: e.tone })
      window.clearTimeout(timer)
      timer = window.setTimeout(() => set(undefined), 1900)
    })
    return () => {
      off()
      window.clearTimeout(timer)
    }
  }, [show])
  const turned = useRef(0)
  useFrame(() => {
    if (drift.current) {
      const on = live.drift > 25
      drift.current.classList.toggle('is-on', on)
      if (on) text(drift.current.firstElementChild, String(Math.round(live.drift)))
    }
    turned.current = live.wrong ? turned.current + 1 : 0
    wrong.current?.classList.toggle('is-on', turned.current > 50)
    dark.current?.classList.toggle('is-on', live.out)
  })
  return (
    <>
      {split && (
        <div key={split.id} className={'split is-' + split.tone}>
          {split.text}
        </div>
      )}
      <div className="wrong" ref={wrong}>
        Wrong way
      </div>
      <div className="drift" ref={drift}>
        <b>0</b>
        <small>Drift</small>
      </div>
    </>
  )
}
function Lamps() {
  const ref = useRef<HTMLDivElement>(null)
  useFrame(() => {
    const el = ref.current
    if (!el) return
    const h = live.hold,
      n = h <= 0 ? 5 : h > 180 ? 0 : h > 135 ? 1 : h > 90 ? 2 : h > 45 ? 3 : 4
    if (el.dataset.n !== String(n)) el.dataset.n = String(n)
    // The gantry above the road shows the same lamps, but not in every view.
    el.classList.toggle('is-out', live.view < 2)
  })
  return (
    <div className="lamps" ref={ref} data-n="6">
      {[1, 2, 3, 4].map((i) => (
        <i key={i} />
      ))}
      <b>Go!</b>
    </div>
  )
}
export function Race({ show, view }: { show: Show; view: View }) {
  const racing = show.scene === 'race' || show.scene === 'watch',
    seat = view.seats.find((s) => s.id === show.id),
    track = view.shelf.find((t) => t.id === (racing ? view.stage : seat?.track)),
    done = show.finished
  const [steps, set] = useState([false, false, false]),
    [started, start] = useState(show.scene === 'drive')
  useFrame(() => {
    const now = [live.speed > 60, live.drift > 40, live.burst].map((v, i) => v || steps[i])
    if (now.join() !== steps.join()) set(now)
    if (!started && live.hold <= 0 && live.time > 0.3) start(true)
  })
  return (
    <div className="race">
      <Slot at="top-left">
        {racing ? (
          <Order show={show} view={view} />
        ) : (
          <div className="where">
            <small>Test drive</small>
            <b>{track?.name ?? (seat?.track === 'party' ? 'Party track' : view.draft.name)}</b>
          </div>
        )}
      </Slot>
      <Slot at="top-right">
        <Times show={show} view={view} />
        {view.phase === 'race' && !!view.until && (
          <div className="left">
            <Clock show={show} until={view.until} prefix="Race ends in " />
          </div>
        )}
      </Slot>
      <Slot at="bottom-left">
        <Map show={show} version={show.version} />
      </Slot>
      {show.scene !== 'watch' && (
        <Slot at="bottom-right">
          <Dash />
        </Slot>
      )}
      <Middle show={show} />
      {show.scene === 'race' && <Lamps />}
      {show.scene === 'watch' && (
        <div className="note">
          <b>Race in progress</b>
          <span>You join on the next one.</span>
        </div>
      )}
      {done && show.scene === 'race' && (
        <div className="note">
          <b>{placeText(done.place)}</b>
          <span>{lapText(done.time)}</span>
        </div>
      )}
      {show.scene === 'drive' && (
        <Slot at="top" row className="tools">
          <Btn
            icon={<ArrowLeft size={17} />}
            k="Enter"
            onClick={() => show.w.send({ type: 'go', to: 'garage' })}
          >
            Garage
          </Btn>
          {seat?.track === 'draft' && (
            <Btn onClick={() => show.w.send({ type: 'go', to: 'edit' })}>Back to building</Btn>
          )}
          <Btn
            icon={<RotateCcw size={16} />}
            onClick={() => show.w.send({ type: 'go', to: 'drive', track: seat?.track })}
          >
            Restart
          </Btn>
          <Btn icon={<Camera size={16} />} aria-label="Change camera" onClick={() => show.key('KeyC')} />
        </Slot>
      )}
      <Slot at="bottom" className="tips">
        {started && (
          <Coach
            id="pista-drive"
            steps={[
              { keys: 'W', text: 'to drive, A and D to steer.', done: steps[0] },
              {
                keys: 'Space',
                text: 'in a corner starts a drift. Drifts fill the boost bar.',
                done: steps[1],
              },
              { keys: 'Shift', text: 'burns boost.', done: steps[2] },
            ]}
          />
        )}
        <Prompts
          hold={6}
          list={[
            ['W A S D', 'Drive'],
            ['Space', 'Drift'],
            ['Shift', 'Boost'],
            ['R', 'Reset'],
            ['C', 'Camera'],
            ['B', 'Look back'],
            ['G', 'Horn'],
          ]}
        />
      </Slot>
    </div>
  )
}
