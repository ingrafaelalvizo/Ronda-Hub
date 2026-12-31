// Garage interface: ready-made cars, parts, paint and tuning around the turntable.
import {
  Brush,
  Car as CarIcon,
  CircleGauge,
  Cog,
  Disc3,
  Flag,
  Gauge as GaugeIcon,
  Pencil,
  Play,
  Save,
  SlidersHorizontal,
  Sparkles,
  Timer,
  Trophy,
  Wind,
  Wrench,
  Zap,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Btn, Coach, Modal, Panel, Slot, Tabs } from '../common/ui'
import { byline, Clock, Dot, Medal, Thumb, useFrame } from './bits'
import {
  bodies,
  decals,
  dials,
  engines,
  finishes,
  horns,
  paints,
  presets,
  rate,
  rims,
  slots,
  specOf,
  statNames,
  toppers,
  torqueAt,
  type Car,
  type Dial,
  type Look,
  type Slot as Part,
} from './car'
import { hex } from './look'
import { lapText, type Shelf, type View } from './net'
import type { Show } from './game'
import { stages } from './tracks'
import { launch, type Launch } from './trial'

const icons: Record<Part, ReactNode> = {
  body: <CarIcon size={19} />,
  engine: <Zap size={19} />,
  gearbox: <Cog size={19} />,
  tyre: <Disc3 size={19} />,
  spring: <Wrench size={19} />,
  aero: <Wind size={19} />,
  brake: <CircleGauge size={19} />,
}
type Tab = 'cars' | 'parts' | 'paint' | 'tune'
export function Garage({ show, view }: { show: Show; view: View }) {
  const seat = view.seats.find((s) => s.id === show.id)!
  const [tab, setTab] = useState<Tab>('cars'),
    [part, setPart] = useState<Part>('body'),
    [car, setLocal] = useState<Car>(seat.car),
    [base, setBase] = useState<Car>(seat.car),
    [hover, setHover] = useState<Car>(),
    [picker, setPicker] = useState(false),
    [test, setTest] = useState<Launch>()
  const timer = useRef(0),
    changed = useRef(0)
  // The server copy wins once our own changes have settled.
  useEffect(() => {
    if (performance.now() - changed.current > 900) setLocal(seat.car)
  }, [seat.car])
  const set = useCallback(
    (next: Car, now = true) => {
      changed.current = performance.now()
      setLocal(next)
      setHover(undefined)
      setTest(undefined)
      show.draft = next
      window.clearTimeout(timer.current)
      timer.current = window.setTimeout(() => show.w.send({ type: 'car', car: next }), now ? 0 : 160)
    },
    [show],
  )
  useEffect(
    () => () => {
      window.clearTimeout(timer.current)
      show.draft = undefined
    },
    [show],
  )
  const open = (t: Tab) => {
    setTab(t)
    show.studio.focus(t === 'parts' ? part : t === 'paint' ? 'paint' : t === 'tune' ? 'tune' : 'home')
  }
  const racing = view.mode === 'grand' || view.mode === 'party',
    host = view.host === show.id,
    pick =
      view.shelf.find((t) => t.id === (view.mode === 'grand' ? seat.vote : seat.track)) ??
      (view.mode === 'grand' ? undefined : view.shelf[0])
  const people = view.seats.filter((s) => !s.bot)
  return (
    <>
      <Slot at="top" row className="squad">
        {people.map((s) => (
          <span key={s.id} className={s.ready ? 'is-ready' : ''}>
            <Dot color={s.color} />
            <b>{s.name}</b>
            <small>{byline(s)}</small>
          </span>
        ))}
        {!!view.until && <Clock show={show} until={view.until} prefix="Starts in " />}
      </Slot>
      <Slot at="left" className="bench">
        <Panel className="build">
          <Tabs<Tab>
            value={tab}
            set={open}
            list={[
              { value: 'cars', label: 'Cars', icon: <CarIcon size={16} /> },
              { value: 'parts', label: 'Parts', icon: <Wrench size={16} /> },
              { value: 'paint', label: 'Paint', icon: <Brush size={16} /> },
              { value: 'tune', label: 'Tune', icon: <SlidersHorizontal size={16} /> },
            ]}
          />
          <div className="scroll" key={tab + part}>
            {tab === 'cars' && <Cars show={show} view={view} car={car} set={set} hover={setHover} />}
            {tab === 'parts' && (
              <>
                <div className="kinds">
                  {slots.map((s) => (
                    <Btn
                      key={s.key}
                      icon={icons[s.key]}
                      on={part === s.key}
                      tip={s.label}
                      sound="tab"
                      onClick={() => {
                        setPart(s.key)
                        show.studio.focus(s.key)
                      }}
                    />
                  ))}
                </div>
                <h4>{slots.find((s) => s.key === part)!.label}</h4>
                <div className="items">
                  {slots
                    .find((s) => s.key === part)!
                    .list.map((p, i) => (
                      <button
                        type="button"
                        key={p.name}
                        className={'item' + (car[part] === i ? ' is-on' : '')}
                        onPointerEnter={() => setHover({ ...car, [part]: i })}
                        onPointerLeave={() => setHover(undefined)}
                        onClick={(e) => {
                          show.w.audio.unlock()
                          if (car[part] !== i) {
                            show.w.audio.play(part === 'body' ? 'thud' : 'wrench', { gain: 0.8 })
                            set({ ...car, [part]: i })
                          }
                          if (e.detail) e.currentTarget.blur()
                        }}
                      >
                        <b>{p.name}</b>
                        <small>{p.note}</small>
                      </button>
                    ))}
                </div>
              </>
            )}
            {tab === 'paint' && <Paint show={show} car={car} set={set} />}
            {tab === 'tune' && <Tune car={car} set={set} />}
          </div>
        </Panel>
      </Slot>
      <Slot at="right" className="bench">
        <Data
          show={show}
          car={car}
          base={base}
          hover={hover}
          rename={(name) => set({ ...car, name }, false)}
          pin={() => setBase(car)}
          test={test}
          setTest={setTest}
        />
      </Slot>
      <Slot at="bottom" row className="launch">
        {view.mode !== 'party' && (
          <button
            type="button"
            className="circuit"
            onClick={() => {
              show.w.audio.play('click')
              setPicker(true)
            }}
          >
            {pick ? <Thumb show={show} track={pick} /> : <span className="thumb is-empty">?</span>}
            <span>
              <small>{view.mode === 'grand' ? `Race ${view.round} of ${view.rounds}` : 'Track'}</small>
              <b>{pick?.name ?? 'Vote for a track'}</b>
            </span>
          </button>
        )}
        {view.mode === 'party' && (
          <div className="circuit is-text">
            <span>
              <small>Track party</small>
              <b>{view.rounds} rounds, one shared track</b>
            </span>
          </div>
        )}
        <Btn
          icon={<GaugeIcon size={18} />}
          onClick={() => show.w.send({ type: 'go', to: 'drive', track: pick?.id ?? 'pond' })}
          tone={racing ? 'plain' : 'primary'}
          size={racing ? undefined : 'large'}
        >
          {racing ? 'Test drive' : 'Drive'}
        </Btn>
        <Btn icon={<Pencil size={18} />} onClick={() => show.w.send({ type: 'go', to: 'edit' })}>
          Build a track
        </Btn>
        {racing && (
          <Btn
            size="large"
            tone={seat.ready ? 'plain' : 'primary'}
            on={seat.ready}
            icon={<Flag size={20} />}
            sound={seat.ready ? 'toggle' : 'success'}
            onClick={() => show.w.send({ type: 'ready', on: !seat.ready })}
          >
            {seat.ready ? 'Ready!' : people.length > 1 ? 'Ready' : 'Race'}
          </Btn>
        )}
        {racing && host && people.length > 1 && seat.ready && (
          <Btn icon={<Play size={18} />} onClick={() => show.w.send({ type: 'start' })}>
            Start now
          </Btn>
        )}
        {!racing && host && (
          <Btn tone="ghost" icon={<Trophy size={18} />} onClick={() => show.w.send({ type: 'start' })}>
            Finish session
          </Btn>
        )}
      </Slot>
      <Slot at="bottom" className="tips">
        <Coach
          id="pista-garage"
          steps={[
            {
              text: 'Pick a car on the left. Each one is ready to race.',
              done: car.name !== 'All-rounder' || tab !== 'cars',
            },
            {
              text: 'Swap parts and watch the bars on the right change.',
              done: tab === 'parts' && JSON.stringify(car) !== JSON.stringify(base),
            },
            {
              text: racing
                ? 'Test drive it, or press Race when you like it.'
                : 'Press Drive to take it to the track.',
              done: seat.ready,
            },
          ]}
        />
      </Slot>
      {picker && <Picker show={show} view={view} close={() => setPicker(false)} />}
    </>
  )
}
type Set = (car: Car, now?: boolean) => void
function Cars({
  show,
  view,
  car,
  set,
  hover,
}: {
  show: Show
  view: View
  car: Car
  set: Set
  hover: (c?: Car) => void
}) {
  return (
    <>
      <div className="items">
        {presets.map((p) => (
          <button
            type="button"
            key={p.name}
            className={'item is-car' + (car.name === p.name ? ' is-on' : '')}
            onPointerEnter={() => hover(p.car)}
            onPointerLeave={() => hover(undefined)}
            onClick={(e) => {
              show.w.audio.unlock()
              show.w.audio.play('thud')
              show.studio.focus('home')
              set({ ...p.car })
              if (e.detail) e.currentTarget.blur()
            }}
          >
            <i
              style={{
                background: `linear-gradient(115deg, ${hex(paints[p.car.paint])} 62%, ${hex(paints[p.car.second])} 63%)`,
              }}
            />
            <b>{p.name}</b>
            <small>{p.note}</small>
          </button>
        ))}
      </div>
      <h4>Your garage</h4>
      <div className="slots">
        {Array.from({ length: 6 }, (_, n) => {
          const s = view.slots[n]
          return (
            <div key={n} className={s ? '' : 'is-empty'}>
              {s ? (
                <button
                  type="button"
                  onPointerEnter={() => hover(s)}
                  onPointerLeave={() => hover(undefined)}
                  onClick={() => (show.w.audio.play('thud'), set({ ...s }))}
                >
                  <i
                    style={{
                      background: `linear-gradient(115deg, ${hex(paints[s.paint])} 62%, ${hex(paints[s.second])} 63%)`,
                    }}
                  />
                  <b>{s.name}</b>
                </button>
              ) : (
                <span>Empty</span>
              )}
              <Btn
                size="small"
                tone="ghost"
                icon={<Save size={15} />}
                aria-label={'Save this car in place ' + (n + 1)}
                tip="Save here"
                onClick={() => {
                  show.w.send({ type: 'car', car })
                  show.w.send({ type: 'slot', n, act: 'save' })
                  show.say({ kind: 'feed', text: `${car.name} saved`, tone: 'good' })
                }}
              />
            </div>
          )
        })}
      </div>
    </>
  )
}
function Swatches({ value, set, label }: { value: number; set: (n: number) => void; label: string }) {
  return (
    <div className="swatches" role="radiogroup" aria-label={label}>
      {paints.map((c, i) => (
        <button
          type="button"
          key={c}
          role="radio"
          aria-checked={value === i}
          aria-label={`${label} ${i + 1}`}
          className={value === i ? 'is-on' : ''}
          style={{ background: hex(c) }}
          onClick={() => set(i)}
        />
      ))}
    </div>
  )
}
function Chips({ list, value, set }: { list: readonly string[]; value: number; set: (n: number) => void }) {
  return (
    <div className="chips">
      {list.map((t, i) => (
        <Btn key={t} size="small" on={value === i} onClick={() => set(i)}>
          {t}
        </Btn>
      ))}
    </div>
  )
}
function Paint({ show, car, set }: { show: Show; car: Car; set: Set }) {
  const [tones, setTones] = useState<'paint' | 'second' | 'metal'>('paint')
  const use = (k: Look, v: number, focus = 'paint') => {
    show.studio.focus(focus)
    set({ ...car, [k]: v })
  }
  return (
    <>
      <div className="chips is-three">
        {(
          [
            ['paint', 'Body'],
            ['second', 'Accent'],
            ['metal', 'Rims'],
          ] as const
        ).map(([k, t]) => (
          <Btn
            key={k}
            size="small"
            on={tones === k}
            onClick={() => (setTones(k), show.studio.focus(k === 'metal' ? 'tyre' : 'paint'))}
          >
            {t}
          </Btn>
        ))}
      </div>
      <Swatches
        label="Color"
        value={car[tones]}
        set={(n) => use(tones, n, tones === 'metal' ? 'tyre' : 'paint')}
      />
      <h4>Finish</h4>
      <Chips list={finishes} value={car.finish} set={(n) => use('finish', n)} />
      <h4>Decal</h4>
      <Chips list={decals} value={car.decal} set={(n) => use('decal', n)} />
      <label className="number">
        Race number
        <input
          type="range"
          min={0}
          max={99}
          value={car.number}
          onChange={(e) => set({ ...car, number: +e.target.value }, false)}
        />
        <b>{car.number}</b>
      </label>
      <h4>Rims</h4>
      <Chips list={rims} value={car.rim} set={(n) => use('rim', n, 'tyre')} />
      <h4>Topper</h4>
      <Chips list={toppers} value={car.topper} set={(n) => use('topper', n, 'look')} />
      <h4>Horn</h4>
      <Chips
        list={horns}
        value={car.horn}
        set={(n) => {
          use('horn', n, 'home')
          show.honk(n)
        }}
      />
    </>
  )
}
function Tune({ car, set }: { car: Car; set: Set }) {
  return (
    <div className="dials">
      {dials.map((d) => (
        <label key={d.key}>
          <span>
            <b>{d.label}</b>
            <em>{car[d.key as Dial]}</em>
          </span>
          <input
            type="range"
            min={0}
            max={100}
            step={1}
            value={car[d.key as Dial]}
            onChange={(e) => set({ ...car, [d.key]: +e.target.value }, false)}
            onDoubleClick={() => set({ ...car, [d.key]: 50 })}
          />
          <span className="ends">
            <small>{d.low}</small>
            <small>{d.high}</small>
          </span>
          <p>{d.note}</p>
        </label>
      ))}
    </div>
  )
}
function Data({
  show,
  car,
  base,
  hover,
  rename,
  pin,
  test,
  setTest,
}: {
  show: Show
  car: Car
  base: Car
  hover?: Car
  rename: (name: string) => void
  pin: () => void
  test?: Launch
  setTest: (l: Launch) => void
}) {
  const now = useMemo(() => rate(hover ?? car), [hover, car]),
    old = useMemo(() => rate(hover ? car : base), [hover, car, base]),
    same = now.values.every((v, i) => v === old.values[i])
  const chart = useMemo(() => {
    const s = specOf(hover ?? car),
      n = 40,
      t = Array.from({ length: n + 1 }, (_, i) => torqueAt(s, (s.redline * i) / n)),
      p = t.map((v, i) => (v * ((s.redline * i) / n) * Math.PI) / 30 / 745.7)
    const line = (list: number[], top: number) =>
      list
        .map((v, i) => `${i ? 'L' : 'M'}${((i / n) * 200).toFixed(1)} ${(76 - (v / top) * 70).toFixed(1)}`)
        .join('')
    return {
      power: line(p, 520),
      torque: line(t, 900),
      peak: Math.max(...p),
      at: (p.indexOf(Math.max(...p)) * s.redline) / n,
      torqueMax: Math.max(...t),
      redline: s.redline,
    }
  }, [hover, car])
  const marker = useRef<SVGLineElement>(null),
    read = useRef<HTMLSpanElement>(null)
  const busy = useRef(false)
  const [running, setRunning] = useState<'' | 'pull' | 'launch'>('')
  useFrame(() => {
    const s = show.studio,
      on = s.dyno > 0
    if (marker.current) {
      marker.current.style.opacity = on ? '1' : '0'
      const x = Math.min(200, (s.rpm / chart.redline) * 200).toFixed(1)
      marker.current.setAttribute('x1', x)
      marker.current.setAttribute('x2', x)
    }
    if (read.current)
      read.current.textContent = on
        ? s.kph
          ? `${Math.round(s.kph)} km/h`
          : `${Math.round(s.rpm / 50) * 50} rpm`
        : ''
    if (busy.current && !on) {
      busy.current = false
      setRunning('')
    }
  })
  const run = (kind: 'pull' | 'launch') => {
    show.w.audio.unlock()
    if (kind === 'launch') {
      const l = launch(car)
      setTest(l)
      show.studio.pull(l)
    } else show.studio.pull()
    busy.current = true
    setRunning(kind)
  }
  return (
    <Panel className="data">
      <input
        className="name"
        value={car.name}
        maxLength={20}
        aria-label="Car name"
        onChange={(e) => rename(e.target.value)}
      />
      <small className="sub">
        {bodies[(hover ?? car).body].name}, {engines[(hover ?? car).engine].name.toLowerCase()}
      </small>
      <div className="stats">
        {statNames.map((name, i) => {
          const v = now.values[i],
            d = v - old.values[i]
          return (
            <div key={name}>
              <span>{name}</span>
              <i>
                <u style={{ width: Math.min(v, old.values[i]) + '%' }} />
                {d !== 0 && (
                  <s
                    className={d > 0 ? 'up' : 'down'}
                    style={{ left: Math.min(v, old.values[i]) + '%', width: Math.abs(d) + '%' }}
                  />
                )}
              </i>
              <b className={d > 0 ? 'up' : d < 0 ? 'down' : ''}>
                {d ? (d > 0 ? '+' : '−') + Math.abs(d) : v}
              </b>
            </div>
          )
        })}
      </div>
      <div className="compare">
        <small>
          {hover
            ? 'Preview against your car'
            : same
              ? 'Changes show up in color'
              : 'Compared to the previous setup'}
        </small>
        {!same && !hover && (
          <button type="button" onClick={pin}>
            Reset
          </button>
        )}
      </div>
      <div className="chart">
        <svg viewBox="0 0 200 80" preserveAspectRatio="none" aria-hidden="true">
          {[20, 40, 60].map((y) => (
            <line key={y} x1="0" x2="200" y1={y} y2={y} className="grid" />
          ))}
          <path d={chart.torque} className="torque" />
          <path d={chart.power} className="power" />
          <line ref={marker} y1="0" y2="80" className="now" />
        </svg>
        <span ref={read} />
        <div>
          <small className="power">{Math.round(chart.peak)} hp</small>
          <small className="torque">{Math.round(chart.torqueMax)} Nm</small>
          <small>{Math.round(now.mass)} kg</small>
          <small>{Math.round(now.top)} km/h</small>
        </div>
      </div>
      <div className="weight">
        <small>Weight</small>
        <i>
          <u style={{ left: 100 - now.front * 100 + '%' }} />
        </i>
        <small>
          {Math.round(now.front * 100)} : {Math.round(100 - now.front * 100)}
        </small>
      </div>
      <div className="tests">
        <Btn size="small" icon={<GaugeIcon size={15} />} disabled={!!running} onClick={() => run('pull')}>
          Dyno pull
        </Btn>
        <Btn size="small" icon={<Timer size={15} />} disabled={!!running} onClick={() => run('launch')}>
          5 second test
        </Btn>
      </div>
      {test && running !== 'launch' && (
        <div className="result">
          <span>
            <b>{test.sprint ? test.sprint.toFixed(1) + ' s' : 'Over 5 s'}</b>
            <small>0 to 100</small>
          </span>
          <span>
            <b>{Math.round(test.end)}</b>
            <small>km/h at 5 s</small>
          </span>
          <span>
            <b>{Math.round(test.stop)} m</b>
            <small>to brake</small>
          </span>
        </div>
      )}
    </Panel>
  )
}
export function Picker({ show, view, close }: { show: Show; view: View; close: () => void }) {
  const seat = view.seats.find((s) => s.id === show.id)!,
    vote = view.mode === 'grand'
  const card = (t: Shelf) => {
    const on = vote ? seat.vote === t.id : seat.track === t.id
    return (
      <button
        type="button"
        key={t.id}
        disabled={!t.ok}
        className={'card' + (on ? ' is-on' : '')}
        onClick={() => {
          show.w.audio.play('pick')
          show.w.send(vote ? { type: 'pick', track: t.id } : { type: 'go', to: 'drive', track: t.id })
          close()
        }}
      >
        <Thumb show={show} track={t} />
        <span className="votes">
          {view.seats
            .filter((s) => vote && s.vote === t.id)
            .map((s) => (
              <Dot key={s.id} color={s.color} />
            ))}
        </span>
        <b>{t.name}</b>
        <small>{t.ok ? (stageNotes[t.id] ?? `${t.length} m, made here`) : 'Not a closed loop yet'}</small>
        <span className="best">
          <Medal n={t.mine?.medal ?? 0} />
          {t.mine ? lapText(t.mine.time) : 'No time yet'}
        </span>
        {t.top[0] && (
          <small className="top">
            Record {lapText(t.top[0].time)}, {t.top[0].name}
          </small>
        )}
      </button>
    )
  }
  return (
    <Modal wide title={vote ? 'Vote for the next track' : 'Choose a track'} close={close}>
      <div className="cards">{view.shelf.map(card)}</div>
      {view.shelf.length === 6 && (
        <p className="hint">
          <Sparkles size={16} /> Tracks you build and save appear here too.
        </p>
      )}
    </Modal>
  )
}
const stageNotes: Record<string, string> = Object.fromEntries(stages.map((s) => [s.id, s.note]))
