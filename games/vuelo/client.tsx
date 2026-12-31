import { useEffect, useRef, useState } from 'react'
import {
  Plane,
  Armchair,
  Users,
  ChevronDown,
  Radio,
  Map as MapIcon,
  Eye,
  Wind,
  Briefcase,
  Award,
  HeartPulse,
  Bell,
  Check,
  ArrowUp,
  ArrowDown,
} from 'lucide-react'
import type { GameProps } from '../../packages/game-sdk'
import { Stage } from '../common/stage'
import { clamp, distance, timeCode } from '../common/net'
import { ports, destination, alternate } from './plans'
import { Cockpit } from './Cockpit'
import { GuidanceStrip, WeatherNotice } from './GuidanceStrip'
import { repairPoints } from './systems'
import { SystemsPanel } from './SystemsPanel'
import { Chart } from './FlightPanel'
import { AirlineDesk } from './AirlineDesk'
import { airframes, logos } from './airline'
import { run } from './scene'
import { CabinActions, CabinGuide } from './CabinActions'
import {
  stations,
  seatName,
  seatPos,
  roles,
  crewDuties,
  type CrewDuty,
  requests,
  nearestSeat,
  sector,
  sectors,
  verbs,
  nearestJob,
  signals,
  liveries,
  type Walker,
  type Job,
} from './cabin'
import './style.css'

type View = 'jet' | 'deck' | 'cabin'
const views = ['jet', 'deck', 'cabin'] as const
const d = Math.round
export default function Flight(p: GameProps) {
  const s = p.state,
    id = p.me.id,
    owner = s.pilot === id,
    send = p.send
  const me = s.a.find((q: Walker) => q.id === id) as Walker
  const [mode, set] = useState<View>(me?.walk ? 'cabin' : me?.exterior ? 'jet' : 'deck'),
    [show, toggle] = useState(false),
    [chart, setChart] = useState(false)
  const dest = ports[destination(s.destination)],
    arrival = s.alt ? alternate : dest
  const captain = useRef(owner)
  const [hangar, setHangar] = useState(false)
  useEffect(() => {
    if (s.started) setHangar(false)
  }, [s.started])
  useEffect(() => {
    if (owner && !captain.current) set('deck')
    captain.current = owner
  }, [owner])
  if (!me) return null
  const viewAs = (v: View) => {
    if (p.paused) return
    set(v)
    toggle(false)
    setChart(false)
    send({ type: 'view', key: v })
  }
  const cabin = mode === 'cabin'
  const remain = s.length * (s.alt ? 0.65 : 1) - s.d
  const other = p.players.filter((u) => u.id !== id && s.roles[u.id])

  const station = stations
    .filter((x) => distance(x, me) < 2.05)
    .sort((a, b) => distance(a, me) - distance(b, me))[0]
  const seat = me.seat >= 0 ? me.seat : nearestSeat(me, s.a)
  const job = nearestJob(me, s.jobs)
  const jobs: Job[] = s.jobs
  const role = s.roles[id]
  const allowed = (who: string) => owner || who === role || !Object.values(s.roles).includes(who)
  const name = p.players.find((u) => u.id === s.pilot)?.name || '—'
  const choose = (type: string, key = '', n = 0) => {
    if (!p.paused) send({ type, key, n })
  }
  const btn = (label: string, type: string, key = '', chosen = false) => (
    <button key={label} className={chosen ? 'chosen' : ''} onClick={() => choose(type, key)}>
      {label}
    </button>
  )
  const viewLabel = s.assist ? 'Director' : s.guided ? 'Hand-flying' : s.stabilise ? 'Level' : 'Manual'
  const nearPower = station?.action === 'reset'
  const atRadio = station?.action === 'radio'
  const medical = job?.kind === 7 && (!me.carrying || (me.dish && !me.cart))
  const group = sector(me.z)
  const buckle = s.squall > 0 && !(s.belts & (1 << group))
  const stationKey = nearPower && s.fire === 2 ? 'foam' : nearPower && s.leak ? 'crossfeed' : station?.action
  const useful =
    stationKey === 'reset'
      ? !s.bus || !s.sensor
      : stationKey === 'radio'
        ? !s.radio && s.bus
        : stationKey === 'check'
          ? !s.check
          : stationKey === 'supplies'
            ? !me.carrying || (me.dish > 0 && !me.cart)
            : true
  const action = job && !medical ? 'service' : buckle ? 'belt' : useful ? stationKey : undefined
  const prompt =
    action === 'service'
      ? verbs[job!.kind]
      : action === 'belt'
        ? 'Buckle ' + sectors[group].toLowerCase()
        : action === 'foam'
          ? 'Extinguish fire'
          : action === 'crossfeed'
            ? 'Open cross-feed'
            : station?.label
  const aid = () => {
    if (!action) return
    if (action === 'cockpit') viewAs('deck')
    else choose(action)
  }
  const outside = mode === 'jet' && !s.landed
  const visibleView = outside ? 'jet' : cabin ? 'cabin' : 'deck'
  return (
    <div className="arc regional cl" data-view={visibleView} data-still={p.reducedMotion}>
      <Stage p={hangar ? { ...p, paused: true } : p} build={run} />
      {hangar && !outside && !s.started && <AirlineDesk p={p} close={() => setHangar(false)} />}
      <button hidden data-cycle onClick={() => viewAs(outside ? 'deck' : 'jet')} aria-label="Change view" />
      <button hidden data-walk onClick={() => viewAs(cabin ? 'deck' : 'cabin')} aria-label="Toggle cabin" />
      {!outside && (
        <>
          <section className="cl-itin">
            <header>
              <b>ALB</b>
              <div className="cl-track">
                <i style={{ width: clamp((100 * s.d) / (s.length * (s.alt ? 0.65 : 1)), 0, 100) + '%' }}>
                  <Plane size={17} />
                </i>
              </div>
              <b>{arrival.code}</b>
            </header>
            <strong className="cl-destination">{arrival.name}</strong>
            <div className="cl-leg">
              <strong>{s.phase}</strong>
              <span>{timeCode(s.elapsed)}</span>
            </div>
            <div className="cl-weather">
              <span>{(Math.max(0, remain) / 1000).toFixed(1)} km</span>
              <Wind size={14} />
              {s.weather === 'wind' || s.weather === 'storm'
                ? !s.started
                  ? s.weather === 'storm'
                    ? 'Storms'
                    : 'Crosswind'
                  : s.wind.toFixed(1) + ' m/s'
                : s.weather === 'cloud'
                  ? 'Cloudy'
                  : 'Clear'}
            </div>
          </section>
          <div className="cl-info">
            <div className="cl-view" role="group" aria-label="Camera">
              {views.map((v, i) => {
                const Icon = [Plane, Eye, Armchair][i]
                return (
                  <button
                    key={v}
                    className={visibleView === v ? 'active-camera' : ''}
                    onClick={() => viewAs(v)}
                    title={
                      ['Exterior · C or click to return', 'First-person flight deck', 'Walk the cabin · V'][i]
                    }
                  >
                    <Icon size={16} />
                    <span>{['Exterior · C', 'Cockpit', 'Cabin · V'][i]}</span>
                  </button>
                )
              })}
              <button data-chart aria-pressed={chart} onClick={() => setChart(!chart)} title="Route map (M)">
                <MapIcon size={16} />
                <span>Map</span>
              </button>
              {!s.started && (
                <button className="air-toggle" onClick={() => setHangar(true)} title="Airline and fleet">
                  <Briefcase size={16} />
                  <span>Airline</span>
                  {!!s.pitches.length && <b>{s.pitches.length}</b>}
                </button>
              )}
            </div>
            {s.warning && <div className="cl-warn">{s.warning}</div>}

            {s.offer === id && (
              <button className="cl-launch" onClick={() => choose('accept')}>
                Take control from {name}
              </button>
            )}
            {s.broadcast && s.elapsed < s.until && (
              <div className="cl-voice">
                <Radio size={15} />
                {s.broadcast}
              </div>
            )}
          </div>
          {chart && <Chart s={s} close={() => setChart(false)} />}
          <aside className="cl-side">
            <button className="cl-tab" aria-expanded={show} onClick={() => toggle(!show)}>
              <Users size={17} />
              Crew · {role}
              <ChevronDown size={16} />
            </button>
            {!show && (
              <div className="cl-feel">
                <HeartPulse size={15} />
                {d(s.comfort)}% <Bell size={14} />
                {s.service} served
              </div>
            )}

            {show && (
              <section>
                {s.advisory && (
                  <button className="fc-back" onClick={() => toggle(false)}>
                    {s.advisory.active ? 'Open alert' : 'System risk'} · {Math.ceil(s.advisory.seconds)}s
                  </button>
                )}
                <div className="cl-row">
                  <strong>{airframes[s.airline?.active ?? 0].code}</strong>
                  <span>{viewLabel}</span>
                </div>
                <p>Captain · {name}</p>
                {s.airline && (
                  <p>
                    {logos[s.airline.logo]} {s.airline.name} · {s.airline.credits} cr
                  </p>
                )}
                {owner ? (
                  <>
                    <p>
                      Relief crew ·{' '}
                      {s.readyAt > s.elapsed && s.started ? Math.ceil(s.readyAt - s.elapsed) + 's' : 'Ready'}
                    </p>
                    <div className="cl-buttons">
                      {Object.entries(crewDuties)
                        .filter(([key]) => !s.school || key === 'standby' || key === 'weather')
                        .map(([key, label]) => btn(label, 'duty', key, s.support === key))}
                    </div>
                    <small>
                      {s.support === 'weather'
                        ? 'Crew manages wing heat, the belt sign and speed in wind shear.'
                        : s.support === 'safety'
                          ? 'Crew secures a section every three seconds in turbulence.'
                          : s.support === 'service'
                            ? 'Crew answers a passenger call every nine seconds.'
                            : 'Pick one extra duty. Switching takes three seconds.'}
                    </small>
                    {other.map((q) => (
                      <div key={q.id} className="fc-member">
                        <p>{q.name}</p>
                        <select
                          aria-label={'Assign role to ' + q.name}
                          value={s.roles[q.id]}
                          onChange={(e) => {
                            if (!p.paused) send({ type: 'assign', id: q.id, key: e.target.value })
                            e.target.blur()
                          }}
                        >
                          {roles.slice(1).map((v) => (
                            <option key={v}>{v}</option>
                          ))}
                        </select>
                        <button onClick={() => !p.paused && send({ type: 'offer', id: q.id })}>
                          {s.offer === q.id ? 'Waiting for ' : 'Hand over to '}
                          {q.name}
                        </button>
                      </div>
                    ))}
                    {!cabin && (
                      <>
                        <p>Stick sensitivity</p>
                        <div className="cl-buttons">
                          {[65, 100, 135].map((n) => (
                            <button
                              key={n}
                              className={Math.round(s.stick * 100) === n ? 'chosen' : ''}
                              onClick={() => choose('handling', '', n)}
                            >
                              {n}%
                            </button>
                          ))}
                          {btn('Invert pitch', 'key', 'invert', s.invert)}
                        </div>
                      </>
                    )}
                  </>
                ) : (
                  <select
                    value={role}
                    aria-label="Crew role"
                    onChange={(e) => {
                      choose('role', e.target.value)
                      e.target.blur()
                    }}
                  >
                    {roles.slice(1).map((v) => (
                      <option key={v}>{v}</option>
                    ))}
                  </select>
                )}
                <p>Intercom</p>
                <div className="cl-buttons">{signals.map((v) => btn(v, 'ping', v))}</div>
                <p>
                  Relief · {crewDuties[s.support as CrewDuty]} · {s.delegated} tasks
                </p>
                {!cabin && <>{s.a.length === 1 && !!s.request && btn('Send cabin assistance', 'service')}</>}
                {allowed('Dispatch') &&
                  s.d < s.length * 0.65 - 6400 &&
                  btn(s.alt ? 'Resume ' + dest.name : 'Divert to Faro', 'alt', '', s.fuel < 12 && !s.alt)}
                <p>
                  {d(s.comfort)}% comfort · {s.service} served · {s.bestChain} streak
                </p>
                {other.map((q) => (
                  <small key={q.id}>
                    {q.name} · {s.roles[q.id]}
                  </small>
                ))}
                <p>
                  {s.career.landings} landings · Best {s.career.best}
                </p>
                {!s.started && owner && !s.airline && (
                  <div className="cl-buttons">
                    {liveries.map((v, n) => (
                      <button
                        key={v}
                        className={s.paint === n ? 'chosen' : ''}
                        disabled={n > s.career.landings}
                        onClick={() => choose('paint', '', n)}
                      >
                        {v}
                        {n > s.career.landings ? ' · ' + n + ' wins' : ''}
                      </button>
                    ))}
                  </div>
                )}
                <p>
                  {cabin
                    ? 'WASD walk · Shift run · Drag to look · R turn around · F sit · E help · B buckle · Q bin · Hold Space to brace'
                    : 'J hand-fly · ↑/↓ set path · P director or manual · R level · W/S thrust · ←/→ bank · Q/E rudder · B brake · [ ] trim · G gear · F flaps · Y retry final'}
                </p>
              </section>
            )}
          </aside>
          {!s.landed && !show && (
            <SystemsPanel
              s={s}
              me={me}
              choose={choose}
              nearPower={nearPower}
              atRadio={atRadio}
              deck={() => viewAs('deck')}
            />
          )}
          {!s.landed && (
            <div className="cl-log">
              <WeatherNotice s={s} role={role} deck={!cabin} choose={choose} />
              {!s.check &&
                s.y < 8 &&
                (!cabin ? (
                  <button onClick={() => choose('check')}>
                    <Check size={15} /> Secure the cabin
                  </button>
                ) : (
                  <div className="cl-notice">Check the rear doors · right aisle</div>
                ))}
              {cabin && !s.school && s.elapsed < 20 && !jobs.length && (
                <div className="cl-notice">
                  Press E near a call. Prepare orders and push a trolley from the rear left galley.
                </div>
              )}

              {s.started && s.elapsed - s.logTime < 5 && (
                <div className="cl-notice">
                  <Radio size={15} />
                  {s.log}
                </div>
              )}
              {s.squall > 0 && (
                <div className="cl-belts">
                  <strong>
                    {s.squall > 7 ? 'Buckle up · ' + Math.ceil(s.squall - 7) + 's' : 'Turbulence'}
                  </strong>
                  <div>
                    {sectors.map((v, i) => (
                      <small key={v} className={s.belts & (1 << i) ? 'secured' : ''}>
                        {!!(s.belts & (1 << i)) && <Check size={12} />}
                        {v}
                      </small>
                    ))}
                  </div>
                  {!cabin ? (
                    <button onClick={() => viewAs('cabin')}>Walk cabin</button>
                  ) : buckle && me.seat === -1 ? (
                    <button onClick={() => choose('belt')}>
                      <kbd>B</kbd> Buckle {sectors[group].toLowerCase()}
                    </button>
                  ) : null}
                </div>
              )}
              {cabin && <CabinGuide me={me} jobs={jobs} />}
              {!!jobs.length && (
                <div className="cl-tasks">
                  {jobs.map((j) => {
                    const at = seatPos(j.seat)
                    const Arrow = (at.z - me.z) * Math.cos(me.yaw) < 0 ? ArrowUp : ArrowDown
                    return (
                      <button
                        key={j.seat}
                        onClick={() => (cabin ? choose('service') : viewAs('cabin'))}
                        disabled={cabin && (job !== j || me.seat >= 0 || !!me.stumble)}
                      >
                        <b>{seatName(j.seat)}</b>
                        <span>{requests[j.kind]}</span>
                        {cabin ? (
                          <>
                            <Arrow size={14} />
                            {d(distance(at, me))}m
                          </>
                        ) : (
                          <Briefcase size={14} />
                        )}
                        <i style={{ width: (100 * (j.until - s.elapsed)) / (j.until - j.started) + '%' }} />
                      </button>
                    )
                  })}
                </div>
              )}
            </div>
          )}
          {cabin && !s.landed ? (
            <>
              {jobs.map((j) => (
                <span key={j.seat} className="cl-pin" data-tag={j.seat}>
                  {seatName(j.seat)}
                </span>
              ))}
              <CabinActions
                s={s}
                me={me}
                job={job}
                seat={seat}
                action={action}
                prompt={prompt}
                aid={aid}
                choose={choose}
              />
            </>
          ) : (
            <>
              {!s.landed && (
                <Cockpit
                  s={s}
                  owner={owner}
                  choose={choose}
                  settings={() => toggle(!show)}
                  move={(x, z) => {
                    if (!p.paused) p.send({ type: 'yoke', x, z })
                  }}
                />
              )}
              {(!s.landed || (!me.exterior && !me.walk)) && (
                <GuidanceStrip s={s} owner={owner} remaining={remain} code={arrival.code} choose={choose} />
              )}
            </>
          )}
          {s.landed && (
            <div className="cl-report">
              <Award size={36} />
              <header>{s.medal} landing</header>
              <strong>
                {arrival.name} · {s.quality}/100 · {s.touch.toFixed(1)} m/s
              </strong>
              <div>
                {s.handLanding ? 'Hand landing +50' : s.assist ? 'Auto land' : 'Final approach'}
                {s.rotated && ' · Rotation +25'}
              </div>
              {s.retries > 0 && <div>Approach attempts · {s.retries + 1}</div>}
              {!!(s.resolved + s.missed) && (
                <div>
                  Alerts cleared · {s.resolved}/{s.resolved + s.missed} · +{s.resolved * repairPoints} points
                </div>
              )}
              <p>{s.report}</p>
              <b>{s.award}</b>
              {s.airline && !s.school && (
                <b>
                  {s.airline.name} · +{s.earned} credits · {s.airline.credits} total
                </b>
              )}
              {s.school ? (
                <small>Landing school · Practice only</small>
              ) : (
                <small>
                  {s.career.landings} {s.career.landings === 1 ? 'landing' : 'landings'} · Best{' '}
                  {s.career.best}
                  {!s.airline && liveries[s.career.landings]
                    ? ' · Unlocked ' + liveries[s.career.landings]
                    : ''}
                </small>
              )}
            </div>
          )}
        </>
      )}
    </div>
  )
}
