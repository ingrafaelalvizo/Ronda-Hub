import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { ArrowDown, ArrowUp, ChevronsUp, SlidersHorizontal, Move, ScanLine } from 'lucide-react'
import { clamp } from '../common/net'
import { EngineData, Horizon, Radar } from './Displays'
import './instruments.css'

type Choose = (type: string, key?: string, n?: number) => void
type MoveStick = (x: number, z: number) => void
type Press = PointerEvent<HTMLButtonElement>

// A short server timeout and pointer capture protect against stuck controls if a tab
// loses focus or the pilot changes seats before releasing the pointer.
export function useHold(change: (on: boolean) => void, every = 95) {
  const hold = useRef(0)
  const latest = useRef(change)
  latest.current = change
  function stop() {
    if (!hold.current) return
    window.clearInterval(hold.current)
    hold.current = 0
    latest.current(false)
  }
  useEffect(() => {
    window.addEventListener('blur', stop)
    return () => {
      stop()
      window.removeEventListener('blur', stop)
    }
  }, [])
  return {
    onPointerDown: (e: Press) => {
      if (e.button !== 0 || hold.current) return
      e.currentTarget.setPointerCapture(e.pointerId)
      latest.current(true)
      hold.current = window.setInterval(() => latest.current(true), every)
    },
    onLostPointerCapture: stop,
    onPointerUp: stop,
    onPointerCancel: stop,
  }
}

function Yoke({ s, move, owner }: { s: any; move: MoveStick; owner: boolean }) {
  const origin = useRef({ x: 0, y: 0 })
  const input = useRef({ x: 0, z: 0 })
  const [active, setActive] = useState(false)
  const hold = useHold((on) => {
    if (!on) {
      setActive(false)
      input.current = { x: 0, z: 0 }
    }
    move(input.current.x, input.current.z)
  }, 67)
  return (
    <button
      className="fc-yoke"
      disabled={!owner}
      aria-label="Drag to fly"
      title={'Drag sideways to turn, up to ' + (s.invert ? 'descend' : 'climb') + '. Release to centre.'}
      {...hold}
      onPointerDown={(e) => {
        if (e.button !== 0) return
        origin.current = { x: e.clientX, y: e.clientY }
        input.current = { x: 0, z: 0 }
        setActive(true)
        hold.onPointerDown(e)
      }}
      onPointerMove={(e) => {
        if (!e.currentTarget.hasPointerCapture(e.pointerId)) return
        const rect = e.currentTarget.getBoundingClientRect()
        input.current = {
          x: clamp((e.clientX - origin.current.x) / (rect.width * 0.34), -1, 1),
          z: clamp((origin.current.y - e.clientY) / (rect.height * 0.34), -1, 1),
        }
      }}
    >
      <Horizon s={s} />
      {active && (
        <span
          className="fc-position"
          style={{ left: 50 + input.current.x * 30 + '%', top: 50 - input.current.z * 30 + '%' }}
        />
      )}
    </button>
  )
}
function Power({ s, choose, owner }: { s: any; choose: Choose; owner: boolean }) {
  const [local, setLocal] = useState<number | null>(null)
  const last = useRef(0)
  const setting = local ?? Math.round(s.power * 100)
  function change(e: Press, force = false) {
    const rect = e.currentTarget.getBoundingClientRect()
    const target = clamp(Math.round(100 * (1 - (e.clientY - rect.top - 16) / (rect.height - 32))), 0, 100)
    setLocal(target)
    if (force || e.timeStamp - last.current > 43) {
      last.current = e.timeStamp
      choose('throttle', '', target)
    }
  }
  return (
    <div className="fc-power">
      <header>
        THRUST <b>{setting}%</b>
      </header>
      <button
        className="fc-lever"
        disabled={!owner}
        role="slider"
        aria-label="Thrust"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={setting}
        aria-orientation="vertical"
        title="Drag up for more thrust · W / S"
        onPointerDown={(e) => {
          if (e.button !== 0) return
          e.currentTarget.setPointerCapture(e.pointerId)
          change(e, true)
        }}
        onPointerMove={(e) => {
          if (e.currentTarget.hasPointerCapture(e.pointerId)) change(e)
        }}
        onPointerUp={(e) => {
          if (e.currentTarget.hasPointerCapture(e.pointerId)) change(e, true)
        }}
        onLostPointerCapture={() => setLocal(null)}
      >
        <span className="fc-scale">
          {[100, 75, 50, 25, 0].map((n) => (
            <i key={n}>{n}</i>
          ))}
        </span>
        <span className="fc-rails">
          <i style={{ top: 100 - setting + '%' }}>
            <b>1</b>
            <b>2</b>
          </i>
        </span>
      </button>
    </div>
  )
}
export function Cockpit({
  s,
  owner,
  choose,
  move,
  settings,
}: {
  s: any
  owner: boolean
  choose: Choose
  move: MoveStick
  settings: () => void
}) {
  const brake = useHold((down) => choose('brake', '', down ? 1 : 0))
  const up = useHold((down) => down && choose('key', 'BracketRight'), 150)
  const down = useHold((down) => down && choose('key', 'BracketLeft'), 150)
  const trim = Math.round(s.trim / 0.008)
  const key = (key: string) => () => choose('key', 'Key' + key)
  function toggle(letter: string, text: string, on: boolean, title: string, disabled = false) {
    return (
      <button
        disabled={!owner || disabled}
        title={title + ' · ' + letter}
        aria-pressed={on}
        onClick={key(letter)}
      >
        <i />
        {text}
      </button>
    )
  }
  return (
    <section className="fc-console" aria-label="Flight deck">
      <div className="fc-ap fc-block">
        <header>
          <span>FLIGHT MODE</span>
          <button aria-label="Open handling settings" title="Crew and handling" onClick={settings}>
            <SlidersHorizontal size={14} />
          </button>
        </header>
        <button className="fc-rated" disabled={!owner} onClick={key('T')} title="Full or idle thrust · T">
          <ChevronsUp size={16} />
          {!s.started
            ? s.school
              ? 'Start final'
              : 'Take off'
            : s.power > 0.5
              ? 'Idle thrust'
              : 'Full thrust'}
        </button>
        {toggle('P', s.assist ? 'Director on' : 'Director off', s.assist, 'Toggle automatic guidance')}
        {!s.flight ? (
          <button disabled={!owner} onClick={key('H')}>
            Begin arrival
          </button>
        ) : (
          toggle('R', 'Level hold', s.stabilise, 'Fly with gentle steering')
        )}
        <div className="fc-trim">
          <button aria-label="Trim down" title="Hold for nose down" disabled={!owner || s.assist} {...down}>
            <ArrowDown size={15} />
          </button>
          <span>
            TRIM<b>{s.assist ? 'AUTO' : (trim > 0 ? '+' : '') + trim}</b>
          </span>
          <button aria-label="Trim up" title="Hold for nose up" disabled={!owner || s.assist} {...up}>
            <ArrowUp size={15} />
          </button>
        </div>
      </div>
      <div className="fc-frame fc-horizon">
        <header>
          <span>{s.assist ? 'DIRECTOR' : s.guided ? 'HAND FLY' : s.stabilise ? 'LEVEL' : 'MANUAL'}</span>
          {owner ? (
            <>
              <Move size={12} />
              DRAG TO FLY
            </>
          ) : (
            <>OBSERVER</>
          )}
        </header>
        <Yoke s={s} move={move} owner={owner} />
      </div>
      <div className="fc-frame fc-navigation">
        <header>
          <ScanLine size={13} />
          <span>RADAR</span>
          {s.weather === 'storm' ? 'WX' : 'NAV'}
        </header>
        <Radar s={s} />
      </div>
      <div className="fc-frame fc-system">
        <header>
          <span>TURBINES</span>
          {s.fire ? 'WARN' : 'N1'}
        </header>
        <EngineData s={s} />
      </div>
      <Power s={s} owner={owner} choose={choose} />
      <div className="fc-switches fc-block">
        <header>AIRFRAME</header>
        {toggle('G', s.gear ? 'Gear down' : 'Gear up', s.gear, 'Landing gear', s.y <= 2)}
        {toggle('F', s.flaps ? 'Flaps out' : 'Flaps in', s.flaps, 'Flaps')}
        {toggle('L', 'Lights', s.lights, 'Cabin lights')}
        {toggle('I', 'Anti-ice', s.antiIce, 'Wing heaters')}
        <button
          className="fc-brake"
          aria-pressed={s.brake}
          {...brake}
          disabled={!owner}
          title="Hold brake · B"
        >
          Hold brake
        </button>
      </div>
    </section>
  )
}
