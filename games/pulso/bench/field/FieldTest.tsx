import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, Flag, Gauge, Pause, Play, RotateCcw, Trophy } from 'lucide-react'
import type { GameProps } from '../../../../packages/game-sdk'
import type { Sound } from '../../../common/audio'
import { catalog } from '../engine'
import { keys, target, type TestView } from './trial'
import {
  aerial,
  armTip,
  controls,
  distance,
  fixed,
  laneNames,
  line,
  obstacles,
  tasks,
  total,
  waypoints,
} from './course'
import { renderTest } from './render'
import './field.css'

const shortcuts: Record<string, number> = {
  KeyW: keys.w,
  ArrowUp: keys.w,
  KeyS: keys.s,
  ArrowDown: keys.s,
  KeyA: keys.a,
  ArrowLeft: keys.a,
  KeyD: keys.d,
  ArrowRight: keys.d,
  KeyE: keys.up,
  ShiftLeft: keys.up,
  KeyQ: keys.down,
  Space: keys.space,
}
function MapDial({ v }: { v: TestView }) {
  const { state: s, rig: r } = v
  const mark = target(r, s)
  if (!mark || fixed(r.kind) || r.kind === 'rocket') return null
  const scale = r.kind === 'robot' ? 1.43 : 1.09
  const direction = Math.atan2(mark.x - s.x, mark.z - s.z) - s.yaw
  return (
    <div className="cw-radar">
      <svg className="cw-map" viewBox="-50 -50 100 100" role="img" aria-label="Route radar">
        <circle r="46" stroke="#a8fff985" fill="#152937de" />
        <circle r="23" stroke="#ffffff24" fill="none" />
        <path d="M-45 0H45M0 -45V45" stroke="#ffffff26" />
        <g
          transform={
            'rotate(' +
            (-s.yaw * 180) / Math.PI +
            ') scale(' +
            scale +
            ') translate(' +
            -s.x +
            ' ' +
            s.z +
            ')'
          }
        >
          {waypoints(r.kind)
            .slice(s.progress + 1)
            .map((p, i) => (
              <circle key={i} cx={p.x} cy={-p.z} r="2.3" fill="#c6d6d988" />
            ))}
          {obstacles[r.kind]?.map((p, i) =>
            p.type === 'cargo' && p.z <= s.pushed ? null : (
              <rect key={i} x={p.x - p.w / 2} y={-p.z - p.d / 2} width={p.w} height={p.d} fill="#ff966b" />
            ),
          )}
          {v.peers.map((p) => (
            <circle key={p.tint} cx={p.x} cy={-p.z} r="2.2" fill="#b788fc" />
          ))}
        </g>
        <g transform={'rotate(' + (direction * 180) / Math.PI + ')'}>
          <circle cy={-Math.min(37, distance(s, mark) * scale)} r="4.4" stroke="#0e4747" fill="#aaffb1" />
          <path d="M0 -47L-4 -40H4Z" fill="#aaffb1" />
        </g>
        <path d="M0 -6L-5 5L0 3L5 5Z" fill="#ffce56" stroke="#5e4a11" />
      </svg>
      <strong>{distance(s, mark).toFixed(0)} m</strong>
    </div>
  )
}
function gauge(label: string, n: number, hot: boolean, unit = '%') {
  return (
    <div className={hot ? 'cw-alert' : ''}>
      <span>{label}</span>
      <b>
        {Math.round(n)}
        {unit}
      </b>
      <i>
        <em style={{ width: Math.min(100, n) + '%' }} />
      </i>
    </div>
  )
}
function info({ state: s, rig: r }: TestView) {
  const k = r.kind
  if (k === 'arm') {
    const mark = target(r, s)
    return [
      s.reach.toFixed(1) + ' m reach',
      !mark ? 'Loaded' : distance(armTip(s.yaw, s.reach), mark) < 1.5 ? 'Space now' : 'Align the claw',
    ]
  }
  if (k === 'factory')
    return [
      s.speed.toFixed(1) + '× belt',
      laneNames[s.lane] + ' · next ' + laneNames[line[(s.sent + 1) % line.length]],
    ]
  if (k === 'rocket')
    return [
      s.y.toFixed(1) + ' m',
      s.vy.toFixed(1) + ' m/s · ' + (s.x > 0 ? 'R ' : 'L ') + Math.abs(s.x).toFixed(1) + ' m',
    ]
  return [
    Math.abs(3.6 * s.speed).toFixed(0) + ' km/h',
    aerial(k)
      ? (k === 'sub' ? 'Depth ' : 'Altitude ') + Math.abs(s.y).toFixed(1) + ' m'
      : Math.round(s.distance) + ' m driven',
  ]
}
type Props = { p: GameProps; v: TestView; audio: Sound }
function Report({ v }: { v: TestView }) {
  const { rig: r, state: s } = v
  const energy = ((100 - s.energy) * r.capacity) / 360000
  const values = [
    ['Mass', r.mass + ' kg'],
    ['Balance offset', Math.round(Math.hypot(r.cx, r.cz) * 100) + ' cm'],
    ['Center of gravity', Math.round(r.cy * 100) + ' cm high'],
    ['Energy used', energy.toFixed(1) + ' Wh'],
    ['Fan', Math.round(r.cooling * 100) + '%'],
    ['Reinforcement', Math.round((r.armor - 1) * 100) + '%'],
  ]
  return (
    <>
      <dl className="cw-report">
        {values.map(([key, val]) => (
          <div key={key}>
            <dt>{key}</dt>
            <dd>{val}</dd>
          </div>
        ))}
      </dl>
      <small>
        {s.lostAt
          ? 'Detached module. Retry to restore the original assembly.'
          : s.heat > 76
            ? 'Mount and power a cooling fan to keep the motor running.'
            : s.integrity < 90
              ? 'Support beams increase impact resistance and add mass.'
              : r.kind === 'sub'
                ? 'Trim ballast to 160 kg for neutral buoyancy.'
                : s.result === 'pass'
                  ? 'Change the build on the bench and try to beat your time.'
                  : 'Test controls take over ignition and idle dials. Other throttle settings cap power.'}
      </small>
    </>
  )
}
export function FieldTest({ p, v, audio }: Props) {
  const { state: s, rig: r } = v,
    k = r.kind
  const canvas = useRef<HTMLCanvasElement>(null),
    latest = useRef({ v, p })
  const [error, fail] = useState(false)
  const prev = useRef(s)
  latest.current = { v, p }
  useEffect(() => {
    try {
      return renderTest(canvas.current!, () => latest.current.v, p.reducedMotion)
    } catch (e) {
      console.error(e)
      fail(true)
    }
  }, [p.reducedMotion])
  useEffect(() => {
    const buttons = new Set<string>()
    function send() {
      let mask = 0
      buttons.forEach((code) => (mask |= shortcuts[code]))
      latest.current.p.send({ type: 'pedals', mask })
    }
    function clear() {
      if (!buttons.size) return
      buttons.clear()
      send()
    }
    function key(e: KeyboardEvent) {
      if (latest.current.p.paused) return
      const down = e.type === 'keydown'
      const cmd =
        e.code === 'Escape' ? 'garage' : e.code === 'KeyR' ? 'retry' : e.code === 'KeyP' ? 'freeze' : ''
      if (!cmd && !shortcuts[e.code]) return
      if (
        e.ctrlKey ||
        e.altKey ||
        e.metaKey ||
        (e.target instanceof Element && e.target.closest('input,textarea,select,[contenteditable="true"]'))
      ) {
        clear()
        return
      }
      e.preventDefault()
      e.stopPropagation()
      if (e.repeat) return
      if (cmd) {
        if (down) {
          clear()
          latest.current.p.send({ type: cmd })
        }
      } else if (!latest.current.v.state.paused && !latest.current.v.state.result) {
        if (down) buttons.add(e.code)
        else buttons.delete(e.code)
        send()
      }
    }
    const id = setInterval(() => {
      if (buttons.size) send()
    }, 160)
    window.addEventListener('keydown', key, true)
    window.addEventListener('keyup', key, true)
    window.addEventListener('blur', clear)
    return () => {
      clearInterval(id)
      window.removeEventListener('keydown', key, true)
      window.removeEventListener('keyup', key, true)
      window.removeEventListener('blur', clear)
      clear()
    }
  }, [s.paused, p.paused, !!s.result])
  useEffect(() => {
    if (s.result && !prev.current.result) audio.play(s.result === 'pass' ? 'success' : 'fail')
    else if (s.integrity < prev.current.integrity) audio.play('crash', { gap: 0.6 })
    else if (s.progress > prev.current.progress) audio.play('coin')
    else if (s.held !== prev.current.held) audio.play('clank')
    else if (!prev.current.t && s.t) audio.play('go')
    prev.current = s
    audio.loop('testDrive', 'engine', {
      freq: 50 + Math.abs(s.speed) * 7 + s.throttle * 88,
      gain: !p.paused && s.t && !s.paused && !s.result ? 0.063 + s.throttle * 0.122 : 0,
    })
  }, [audio, s, p.paused])
  useEffect(() => () => audio.loop('testDrive', 'engine', { gain: 0 }), [audio])
  const garage = (
    <button onClick={() => p.send({ type: 'garage' })}>
      <ArrowLeft />
      Bench <kbd>Esc</kbd>
    </button>
  )
  const pause = (
    <button onClick={() => p.send({ type: 'freeze' })}>
      {s.paused ? <Play /> : <Pause />}
      {s.paused ? 'Resume' : 'Pause'} <kbd>P</kbd>
    </button>
  )
  const retry = (
    <button onClick={() => p.send({ type: 'retry' })}>
      <RotateCcw />
      Retry <kbd>R</kbd>
    </button>
  )
  const [primary, secondary] = info(v)
  return (
    <main className="wb cw-field">
      <header>
        {garage}
        <b>{catalog[k].label}</b>
        <span>
          {r.mass} kg · {(r.power / 1000).toFixed(2)} kW
        </span>
        <time>{s.t.toFixed(2)} s</time>
        {v.best !== undefined && <span>Best {v.best.toFixed(2)} s</span>}
        {!s.result && pause}
        {retry}
      </header>
      <section>
        <canvas ref={canvas} aria-label="3D proving ground" />
        <div className="cw-goal">
          <Flag />
          <div>
            <b>{v.goal}</b>
            <div className="cw-stages">
              {Array.from({ length: total(k) }, (_, i) => (
                <i key={i} data-lit={s.progress > i} />
              ))}
            </div>
          </div>
        </div>
        <MapDial v={v} />
        <div className="cw-readout">
          <Gauge />
          <b>{primary}</b>
          <span>{secondary}</span>
        </div>
        <div className="cw-health">
          {gauge('Pack', s.energy, s.energy < 20)}
          {gauge('Hull', s.integrity, s.integrity < 40)}
          {gauge('Heat', s.heat, s.heat > 82, '°C')}
        </div>
        {error || s.result || s.paused ? (
          <article role="status">
            {s.result === 'pass' ? <Trophy /> : <Gauge />}
            <h2>{error ? 'WebGL unavailable' : s.paused ? 'Test paused' : v.goal}</h2>
            {!error && (
              <p>
                {s.t.toFixed(2)} s · {Math.round(s.energy)}% charge left · {Math.round(s.integrity)}% hull
              </p>
            )}
            {k === 'factory' && s.sent > 0 && (
              <p>
                {Math.round((s.progress / s.sent) * 100)}% accuracy · {((60 * s.progress) / s.t).toFixed(1)}{' '}
                parcels/min
              </p>
            )}
            {!error && <Report v={v} />}
            <div>
              {garage}
              {!error && (s.paused ? pause : retry)}
            </div>
          </article>
        ) : !s.t ? (
          <div className="cw-tip">
            <b>{tasks[k]}</b>
            <span>Use the controls below to start · Tests keep your bench intact</span>
          </div>
        ) : s.until > s.t || s.heat > 82 ? (
          <div className="cw-tip">
            <b>{s.until > s.t ? s.message : 'Drive hot · coast to cool down'}</b>
          </div>
        ) : null}
      </section>
      <footer>
        {controls[k].split('  ·  ').map((item) => {
          const [key, ...rest] = item.split(' ')
          const double = rest[0]?.length === 1
          return (
            <div key={item}>
              <kbd>{key}</kbd>
              {double && <kbd>{rest[0]}</kbd>} {rest.slice(double ? 1 : 0).join(' ')}
            </div>
          )
        })}
      </footer>
    </main>
  )
}
