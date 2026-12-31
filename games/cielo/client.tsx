import { useCallback, useEffect, useRef, useState } from 'react'
import { Flame, Gauge as Speed, Mountain, Shield, SlidersHorizontal, Sparkles, Zap } from 'lucide-react'
import type { GameProps } from '../../packages/game-sdk'
import { timeCode } from '../common/net'
import { Stage, type World } from '../common/stage'
import {
  Banner,
  Bar,
  Btn,
  Coach,
  Feed,
  Hud,
  Modal,
  Prompts,
  Scores,
  Slot,
  Stars,
  useFeed,
} from '../common/ui'
import type { Own, SkyFX, Wire } from './jet'
import { defaults, ranges, readControls, saveControls, type Cockpit, type FlightSettings } from './controls'
import { scene } from './scene'
import { aircraft, archipelago, heightAt, LIMIT, medal, missions } from './track'
import './flight.css'

const MATCH = 180
type Task = {
  n: number
  t: number
  done: boolean
  value: number
  medal: number
  record: boolean
  left: number
  spotted: number
  best: Record<string, number>
}
const how: Record<string, string> = {
  guns: 'guns',
  missile: 'a missile',
  swarm: 'a swarm',
  rail: 'the rail lance',
  flak: 'flak',
  ram: 'a mid-air crash',
}
const fresh = <V,>(list: readonly V[], n: number) => list[n % list.length]

function FlightPanel({ cockpit, close }: { cockpit: Cockpit; close: () => void }) {
  const [values, setValues] = useState(cockpit.settings)
  const change = (patch: Partial<FlightSettings>) => {
    const next = { ...values, ...patch }
    setValues(next)
    cockpit.settings = next
    saveControls(next)
  }
  return (
    <Modal
      title="Flight settings"
      close={close}
      footer={
        <>
          <Btn onClick={() => change(defaults)}>Reset defaults</Btn>
          <Btn tone="primary" onClick={close}>
            Back to flight
          </Btn>
        </>
      }
    >
      <div className="sky-controls">
        <p>The match stays live. Your jet holds course while you adjust the controls.</p>
        {(Object.keys(ranges) as (keyof typeof ranges)[]).map((key) => {
          const [label, min, max, step] = ranges[key]
          return (
            <label key={key}>
              {label}
              <output>{key === 'field' ? values.field + '°' : Math.round(values[key] * 100) + '%'}</output>
              <input
                type="range"
                aria-label={label}
                min={min}
                max={max}
                step={step}
                value={values[key]}
                onChange={(e) => change({ [key]: e.currentTarget.valueAsNumber })}
              />
            </label>
          )
        })}
        <label>
          Invert vertical aim
          <input
            type="checkbox"
            checked={values.invert}
            onChange={(e) => change({ invert: e.target.checked })}
          />
        </label>
        <label>
          Reduce camera roll and shake
          <input
            type="checkbox"
            checked={values.stable}
            onChange={(e) => change({ stable: e.target.checked })}
          />
        </label>
        <p>Hold Z to zoom or V for the full radar. Click the sky to steer with your mouse.</p>
      </div>
    </Modal>
  )
}

export default function Sky(p: GameProps) {
  const s = p.state,
    all = s.a as Wire[],
    me = all.find((j) => j.id === p.me.id),
    own = s.me as Own | null
  const [feed, push] = useFeed(4.5, 4),
    [note, setNote] = useState<{
      id: number
      title: string
      sub?: string
      tone?: 'good' | 'bad' | 'accent'
    }>()
  const [list, setList] = useState(false),
    [panel, setPanel] = useState(false),
    [cockpit] = useState<Cockpit>(() => ({ settings: readControls(), open: false })),
    build = useCallback((w: World) => scene(w, cockpit), [cockpit]),
    seen = useRef(-1),
    done = useRef({ turn: false, burn: false, gun: false, missile: false, flare: false })
  useEffect(() => {
    const events = s.events as SkyFX[],
      call = (id?: string) => (id === p.me.id ? 'You' : (all.find((j) => j.id === id)?.name ?? 'Someone'))
    const first = seen.current < 0
    for (const e of events) {
      if (e.n <= seen.current) continue
      seen.current = e.n
      if (first) continue
      const mine = e.id === p.me.id
      if (e.kind === 'down') {
        const [way, ...tags] = e.tags ?? [],
          good = e.to === p.me.id
        if (!e.to) push(call(e.id) + (mine ? ' hit the ground' : ' hits the deck'), mine ? 'bad' : undefined)
        else
          push(
            `${call(e.to)} › ${call(e.id)} · ${how[way] ?? 'maneuver kill'}`,
            good ? 'good' : mine ? 'bad' : undefined,
          )
        if (good) {
          const streak = tags.find((v) => v.startsWith('x'))
          const title = tags.includes('revenge')
            ? 'Revenge'
            : streak
              ? (['', '', 'Double', 'Triple', 'Quad'][+streak.slice(1)] ?? 'Unstoppable')
              : 'Splash one'
          setNote({
            id: e.n,
            title,
            sub: call(e.id) + ' is down' + (tags.includes('low') ? ' at wave height' : ''),
            tone: 'good',
          })
        } else if (tags.includes('+' + p.me.id))
          setNote({ id: e.n, title: 'Assist', sub: call(e.id) + ' is down' })
        else if (e.to && !mine && e.n % 3 === 0)
          push(
            <>
              “{fresh(['Good splash.', 'That one is mine.', 'Who is next?', 'Scratch one.'], e.n)}” ·{' '}
              {call(e.to)}
            </>,
          )
      } else if (e.kind === 'launch' && e.to === p.me.id && e.n % 2)
        push(
          <>
            “Fox {e.tags?.[0] === 'heat' ? 'two' : 'three'}!” · {e.id === 'sam' ? 'Missile site' : call(e.id)}
          </>,
          'bad',
        )
      else if (e.kind === 'dodge' && mine) setNote({ id: e.n, title: 'Missile dodged', tone: 'accent' })
      else if (e.kind === 'arch' && mine)
        setNote({ id: e.n, title: 'Threaded it', sub: 'Arch +25', tone: 'accent' })
      else if (e.kind === 'depot' && mine) setNote({ id: e.n, title: 'Repaired and rearmed', tone: 'good' })
      else if (e.kind === 'cargo') push('Transport at ' + Math.round(((e.v ?? 0) / 420) * 100) + '%', 'bad')
      else if (e.kind === 'wave') push('More raiders inbound', 'bad')
    }
    if (first) seen.current = Math.max(0, seen.current)
  }, [s]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!note) return
    const id = window.setTimeout(() => setNote(undefined), 1800)
    return () => window.clearTimeout(id)
  }, [note])
  useEffect(() => {
    if (!list) return
    if (document.pointerLockElement) document.exitPointerLock()
  }, [list])
  const task = s.task as Task | null
  const settingsOpen = panel && !s.over && !task?.done
  useEffect(() => {
    cockpit.open = !!(settingsOpen || list)
    if (!settingsOpen) setPanel(false)
  }, [cockpit, settingsOpen, list])
  useEffect(() => {
    if (task?.done && document.pointerLockElement) document.exitPointerLock()
  }, [task?.done])
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.repeat || e.ctrlKey || e.altKey || e.metaKey || p.paused || s.over || task?.done) return
      if (e.code === 'KeyO' && !list) {
        e.preventDefault()
        setPanel((v) => !v)
      }
      if (e.code === 'KeyM' && task && !panel) setList((v) => !v)
    }
    window.addEventListener('keydown', key, true)
    return () => window.removeEventListener('keydown', key, true)
  }, [!!task, task?.done, p.paused, !!s.over, list, panel])
  if (!me || !own) return null

  const model = aircraft[me.model],
    escort = p.options.mode === 'escort',
    sunset = p.options.arena === 'sunset',
    f = own.f,
    d = done.current
  d.turn ||= Math.abs(f.wr) > 0.8 || Math.abs(f.wp) > 0.5
  d.burn ||= f.burn
  d.gun ||= own.heat > 12
  d.missile ||= own.ammo.heat < 2 || own.ammo.radar < 1
  d.flare ||= own.flare > 0
  const ahead = f.y + f.vy * 1.6,
    low =
      !me.dead && (ahead < 5 || ahead < heightAt(archipelago(sunset), f.x + f.vx * 1.6, f.z + f.vz * 1.6) + 4)
  const edge = LIMIT - Math.hypot(f.x, f.z)
  const outbound = edge < Math.max(130, f.v * 2.2) && f.x * f.vx + f.z * f.vz > 0
  const warning =
    me.dead || s.over || task?.done
      ? ''
      : own.threat
        ? own.threat < 130
          ? 'Roll now · Q or R'
          : own.threatKind === 'radar'
            ? 'Long missile · break line of sight'
            : own.flare
              ? 'Missile · turn hard'
              : 'Missile · F for flares'
        : f.returning
          ? 'Turning back to the fight'
          : low
            ? 'Pull up'
            : f.stall
              ? 'Stall · nose down, full throttle'
              : own.overheat
                ? 'Gun overheated'
                : task && task.n === 3 && task.spotted > 0.1
                  ? 'Too high · stay below 60 m'
                  : outbound
                    ? 'Turn inward · ' + Math.max(0, Math.round(edge)) + ' m to edge'
                    : own.spiked
                      ? 'Someone is locking you'
                      : ''
  const rows = [...all]
    .sort((a, b) => b.score - a.score)
    .map((j) => ({
      id: j.id,
      name: j.name,
      value: j.score,
      sub: `${j.kills} kills · ${j.assists} assists`,
      me: j.id === me.id,
      color: s.sides
        ? j.team
          ? '#ff6a55'
          : '#4fb4ff'
        : '#' + aircraft[j.model].hue.toString(16).padStart(6, '0'),
    }))
  const rank = rows.findIndex((r) => r.me) + 1,
    choose = !s.over && !task?.done && (s.t < 15 || me.dead > 0),
    left = MATCH - s.t
  const special = own.special >= 100
  const pick = (n: number) => {
    p.send({ type: 'mission', n })
    setList(false)
  }
  const missionName = task && missions[task.n]
  return (
    <div className="arc jets">
      <Stage p={settingsOpen || list ? { ...p, paused: true } : p} build={build} />
      <Hud skin="tech" accent="#8ff5cf" className="sky-hud">
        <Slot at="top">
          <div className="sky-top">
            {task && missionName ? (
              <>
                <b>{missionName.name}</b>
                <strong>
                  {task.n === 2
                    ? timeCode(90 - task.t)
                    : task.n === 4
                      ? timeCode(60 - task.t)
                      : task.t.toFixed(1) + ' s'}
                </strong>
                {task.left > 0 && <span>{task.left} left</span>}
                {task.n === 2 && <span>Transport {Math.round(s.freight / 4.2)}%</span>}
              </>
            ) : s.sides ? (
              <>
                <b className="azure">Azure {s.sides[0]}</b>
                <strong>{timeCode(left)}</strong>
                <b className="crimson">{s.sides[1]} Crimson</b>
              </>
            ) : (
              <>
                <b>{me.score} pts</b>
                <strong>{timeCode(left)}</strong>
                <span>
                  {rank} of {rows.length}
                </span>
              </>
            )}
          </div>
          {escort && (
            <div className="sky-cargo">
              <Bar
                value={s.freight}
                max={420}
                tone="#ffd45e"
                label={me.team ? 'Destroy the transport' : 'Protect the transport'}
              />
            </div>
          )}
          {warning && <div className={'sky-warning' + (own.threat || low ? ' hot' : '')}>{warning}</div>}
        </Slot>
        <Slot at="top-left">
          <Feed list={feed} />
        </Slot>
        <Slot at="bottom-left">
          {!me.dead && !s.over && (
            <div className="sky-jet">
              <header>
                <b>{model.name}</b>
                <span>
                  <Speed size={14} /> {Math.round(f.v * 9)} <small>km/h</small>
                </span>
                <span>
                  <Mountain size={14} /> {Math.round(f.y)} <small>m</small>
                </span>
              </header>
              <Bar
                value={me.hp}
                max={100}
                segments={10}
                tone={me.hp < 35 ? '#ff6a55' : '#8ff5cf'}
                label={
                  <>
                    <Shield size={13} /> Hull
                  </>
                }
              />
              <Bar
                value={f.boost}
                max={100}
                tone="#ffb14a"
                label={
                  <>
                    <Flame size={13} /> Burner
                  </>
                }
              />
              <div className="sky-arms">
                <span className={own.weapon === 'heat' ? 'on' : ''}>
                  Heat <b>{own.ammo.heat || Math.ceil(own.reload.heat) + 's'}</b>
                </span>
                <span className={own.weapon === 'radar' ? 'on' : ''}>
                  Long <b>{own.ammo.radar || Math.ceil(own.reload.radar) + 's'}</b>
                </span>
                <span className={own.flare ? '' : 'on'}>
                  <Sparkles size={13} /> <b>{own.flare ? Math.ceil(own.flare) + 's' : 'Flares'}</b>
                </span>
                <span className={special ? 'ready' : ''}>
                  <Zap size={13} /> {model.special} <b>{special ? 'G' : own.special + '%'}</b>
                </span>
              </div>
            </div>
          )}
        </Slot>
        <Slot at="top-right">
          {!s.over && !task?.done && !list && !panel && (
            <Btn
              size="small"
              className="sky-settings"
              k="O"
              icon={<SlidersHorizontal size={15} />}
              onClick={() => setPanel(true)}
            >
              Flight settings
            </Btn>
          )}
          {choose && !list && (
            <div className="sky-pick">
              {aircraft.map((m, n) => (
                <Btn
                  key={m.code}
                  k={String(n + 1)}
                  on={n === me.model}
                  tip={m.note}
                  onClick={() => p.send({ type: 'model', n })}
                >
                  {m.name} · {m.role}
                </Btn>
              ))}
            </div>
          )}
          {!s.over && !task?.done && (
            <Coach
              id="cielo"
              steps={[
                {
                  keys: '← → ↑',
                  text: 'Steer, or click and fly with the mouse',
                  done: d.turn,
                },
                { keys: 'Shift', text: 'Light the afterburner', done: d.burn },
                { keys: 'Space', text: 'Fire at the gold lead circle', done: d.gun },
                { keys: 'E', text: 'Launch when the box turns gold', done: d.missile },
                { keys: 'F', text: 'Drop flares when a missile comes', done: d.flare },
              ]}
            />
          )}
        </Slot>
        {settingsOpen && <FlightPanel cockpit={cockpit} close={() => setPanel(false)} />}
        <Slot at="bottom">
          {!s.over && !task?.done && (
            <>
              <Prompts
                list={[
                  ['W S', 'Throttle'],
                  ['X', 'Brake, drift in a turn'],
                  ['Q R', 'Roll'],
                  ['C', 'Swap missile'],
                  task?.n === 0
                    ? ['T', s.training ? 'Call raiders' : 'Send raiders away']
                    : ['T', 'Next target'],
                  ['B', 'Look back'],
                  ...(task ? [['M', 'Missions'] as [string, string]] : []),
                ]}
              />
            </>
          )}
        </Slot>
        {note && !s.over && !me.dead && (
          <Banner id={note.id} title={note.title} sub={note.sub} tone={note.tone} />
        )}
        {me.dead > 0 && !s.over && !task?.done && (
          <div className="sky-dead">
            <h2>
              {me.by ? 'Shot down by ' + (all.find((j) => j.id === me.by)?.name ?? 'a rival') : 'You crashed'}
            </h2>
            <p>Back in {Math.ceil(me.dead)}</p>
          </div>
        )}
        {s.over > 0 && (
          <div className="sky-end">
            <h2>
              {s.winner < 0
                ? s.sides
                  ? 'Draw'
                  : rows[0].name + ' rules the sky'
                : (s.winner ? 'Crimson' : 'Azure') + ' wins'}
            </h2>
            <div>
              <Scores ranked rows={rows.slice(0, 8)} />
              {s.highlights.length > 0 && (
                <ul>
                  {s.highlights.map((h: { id: string; name: string; title: string; text: string }) => (
                    <li key={h.title}>
                      <small>{h.title}</small>
                      <b>{h.name}</b>
                      <span>{h.text}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}
        {task && missionName && (list || task.done) && (
          <Modal
            wide
            title={task.done && !list ? (task.medal ? 'Mission complete' : 'Mission failed') : 'Missions'}
            close={task.done ? undefined : () => setList(false)}
            footer={
              <>
                <Btn onClick={() => p.send({ type: 'finish' })}>End session</Btn>
                <Btn tone="primary" onClick={() => pick(task.n)}>
                  Fly again
                </Btn>
                {task.done && task.n < missions.length - 1 && (
                  <Btn onClick={() => pick(task.n + 1)}>Next mission</Btn>
                )}
              </>
            }
          >
            {task.done && (
              <div className="sky-result">
                <Stars n={task.medal} />
                <strong>
                  {task.value}
                  {missionName.unit}
                </strong>
                <span>{task.record ? 'New best' : missionName.tip}</span>
              </div>
            )}
            <div className="sky-missions">
              {missions.map((m, n) => {
                const best = task.best[+sunset + ':' + n]
                return (
                  <button
                    type="button"
                    key={m.name}
                    className={n === task.n ? 'on' : ''}
                    onClick={() => pick(n)}
                  >
                    <b>{m.name}</b>
                    <span>{m.brief}</span>
                    <small>
                      {best === undefined
                        ? 'Not flown'
                        : `Best ${best}${m.unit} · ${['No medal', 'Bronze', 'Silver', 'Gold'][medal(n, best)]}`}{' '}
                      · gold {m.more ? 'from' : 'under'} {m.medals[0]}
                      {m.unit}
                    </small>
                  </button>
                )
              })}
            </div>
          </Modal>
        )}
      </Hud>
    </div>
  )
}
