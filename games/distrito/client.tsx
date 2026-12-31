import { useState, useEffect, useRef, useCallback } from 'react'
import { AimDialog } from './aim-dialog'
import { key, readLook, type Look } from './aim'
import type { GameProps } from '../../packages/game-sdk'
import { Stage, type World } from '../common/stage'
import { timeCode } from '../common/net'
import { callsign, kits, type Unit, limits } from './map'
import { reloadProgress } from './blocks'
import { armor, coreGoal, solo, waypoint } from './objectives'
import { levels } from './bots'
import { district } from './scene'
import { Relay } from './relay'
import type { Bearing, Honor, Kill, Mark } from './server'
import { ShieldPlus, Crosshair, Skull, Navigation2, RadioTower } from 'lucide-react'
import './style.css'
const causes: Record<string, string> = {
  blast: 'Frag bomb',
  breach: 'Wall charge',
  launch: 'Launch charge',
  barrel: 'Fuel barrel',
  rubble: 'Floor collapse',
  train: 'Freight train',
  strike: 'Thunderstrike',
  sky: 'Lightning',
  core: 'Core shock',
}
const nameOf = (p: GameProps, id: string) =>
  id.startsWith('ai') && id.length === 3
    ? callsign(id)
    : (p.players.find((q) => q.id === id)?.name ?? 'Rival')
export default function Port(p: GameProps) {
  const s = p.state,
    me = s.a.find((q: Unit) => q.id === p.me.id) as Unit
  const [look, update] = useState(readLook)
  const [tuning, setTuning] = useState(false)
  const live = useRef(look)
  const build = useCallback((w: World) => district(w, () => live.current), [])
  const apply = (v: Look) => {
    live.current = v
    update(v)
    try {
      localStorage.setItem(key, JSON.stringify(v))
    } catch {
      /* Session only. */
    }
  }
  const available = !p.paused && !s.over && !!me
  useEffect(() => {
    if (!available) {
      setTuning(false)
      return
    }
    function toggle(e: KeyboardEvent) {
      if (e.code !== 'KeyO' || e.repeat || e.ctrlKey || e.altKey || e.metaKey) return
      if (
        (e.target as Element)?.closest?.(
          'input:not([type=range]):not([type=checkbox]),textarea,select,[contenteditable="true"]',
        )
      )
        return
      e.preventDefault()
      e.stopPropagation()
      setTuning((current) => !current)
    }
    window.addEventListener('keydown', toggle, true)
    return () => window.removeEventListener('keydown', toggle, true)
  }, [available])
  if (!me) return null
  const last = s.confirmed as Mark | undefined
  const elim = s.elimination as Mark | undefined
  const fatal = s.fatal as Kill | undefined
  const kill = !!last && elim?.n === last.n
  const reload = reloadProgress(me)
  const name =
    elim &&
    (p.players.find((q) => q.id === elim.target)?.name ??
      (elim.target.startsWith('ai') ? callsign(elim.target) : 'Rival'))
  const { x, z, title, task, pin } = waypoint(s, me),
    angle = Math.atan2(x - me.x, me.z - z) - me.aim
  const hill = solo(s.objective), // free for all
    core = s.objective === 'core',
    teamMode = s.objective === 'team',
    ctf = s.objective === 'ctf'
  const rank = (s.a as Unit[]).slice().sort((a, b) => b.hill - a.hill || b.kills - a.kills)
  const rival = rank.find((u) => u.id !== me.id)
  const resultSide = rank.find((u) => u.team === s.over?.winner)
  const pair = hill ? [me.team, rival?.team ?? -1] : [0, 1]
  const max = core ? coreGoal : hill ? 45 : ctf ? 3 : teamMode ? Math.max(10, ...s.score) : limits.score
  return (
    <div
      className={'arc port' + (p.reducedMotion ? ' port-calm' : '')}
      data-down={me.respawn > 0 || undefined}
      data-storm={me.volt >= 100 || undefined}
      style={{ '--unit': me.team && !hill ? '#ff8b52' : '#60efff' } as React.CSSProperties}
    >
      <Stage p={tuning ? { ...p, paused: true } : p} build={build} />
      <Relay p={p} me={me} settings={() => setTuning(true)} />
      {available && tuning && <AimDialog look={look} apply={apply} close={() => setTuning(false)} />}
      <div className="port-score">
        {pair.map((team, i) => (
          <div
            key={team}
            className={'port-team side' + i + (team >= 0 && team === s.owner ? ' holding' : '')}
            title={hill ? 'First to ' + max + ' seconds' : undefined}
          >
            {hill && <small>{i === 0 ? 'You' : rival ? nameOf(p, rival.id) : 'Rival'}</small>}
            <strong>
              {Math.floor(s.score[team] ?? 0)}
              {hill && <sub>/{max}</sub>}
            </strong>
            <i style={{ width: Math.min(100, ((s.score[team] ?? 0) / max) * 100) + '%' }} />
          </div>
        ))}
        <strong>{s.extra ? '+' + timeCode(s.t - limits.time) : timeCode(limits.time - s.t)}</strong>
      </div>
      <div className="port-zone">
        <RadioTower size={25} strokeWidth={1.8} />
        <div>
          <small>
            {hill ? 'Free for all' : me.team ? 'Copper' : 'Cobalt'} /{' '}
            {p.options.arena === 'rail' ? 'Central' : 'Dock 04'}
          </small>
          <strong>
            {title}
            {pin && (
              <>
                <em>{Math.round(Math.hypot(x - me.x, z - me.z))} m</em>
                <Navigation2
                  size={16}
                  fill="currentColor"
                  style={{ transform: 'rotate(' + angle + 'rad)' }}
                />
              </>
            )}
          </strong>
          <span>{s.extra ? 'Overtime · take the lead' : task}</span>
        </div>
      </div>
      <div className="port-aim">
        <i />
        <i />
        <i />
        <i />
        <b />
      </div>
      {!me.respawn && (
        <>
          {(s.bearings as Bearing[] | undefined)?.map((hit) => (
            <div
              key={hit.n}
              className="rd-incoming"
              style={{
                transform: 'translate(-50%,-50%) rotate(calc(' + hit.angle + 'rad - var(--rd-facing, 0rad)))',
                opacity: p.reducedMotion ? 1 : Math.min(1, (1 - s.t + hit.t) * 2.4),
              }}
            >
              <svg viewBox="0 0 160 160" width="100%">
                <path
                  d="M45 19 Q80 -2 115 19 Q80 7 45 19Z"
                  fill="#ff633f"
                  stroke="#ff4723"
                  strokeWidth={1 + 3 * hit.power}
                />
                <path d="M74 8L80 1L86 8Z" fill="#fff1d2" />
              </svg>
            </div>
          ))}
          {last && s.t - last.t < (kill ? 0.38 : 0.24) && (
            <svg
              key={'x' + last.n}
              className="rd-hit"
              data-hit={kill ? 'kill' : last.head ? 'head' : last.through ? 'pierce' : 'body'}
              viewBox="-26 -26 52 52"
              stroke="currentColor"
              fill="none"
              strokeWidth={kill ? 3.8 : 2.4}
            >
              <path d="M-14 -14L-7 -7M14 -14L7 -7M-14 14L-7 7M14 14L7 7" />
              {last.head && <path d="M-7 -14L0 -21L7 -14" />}
              {last.through && <path d="M-16 -6L-22 0L-16 6M16 -6L22 0L16 6" />}
              {kill && <path d="M-3 -3L3 3M3 -3L-3 3" />}
            </svg>
          )}
          {last && s.t - last.t < 0.48 && (
            <div key={'d' + last.n} className={'rd-damage' + (last.head ? ' critical' : '')}>
              <strong>{last.damage}</strong>
              {last.gain > 1 && <em>+{last.gain} charge</em>}
              {last.through && !kill && <span>Through cover</span>}
              {last.head && (
                <>
                  <Crosshair size={15} /> {!kill && 'Headshot'}
                </>
              )}
            </div>
          )}
          {elim && s.t - elim.t < 1.64 && (
            <div className="port-feedback" key={'k' + elim.n}>
              <b>
                <Skull size={19} /> Eliminated <em>{name}</em> <small>{elim.distance} m</small>
              </b>
              <section>
                {elim.head && <strong>Headshot</strong>}
                {elim.through && <strong>Through cover</strong>}
                {elim.tag && <strong>{elim.tag}</strong>}
                {elim.gain > 0 && <strong className="rd-gain">+{elim.gain} charge</strong>}
                {me.streak > 1 && (
                  <strong className="rd-streak">
                    {me.streak} kill streak{me.streak % 3 ? '' : ' · Full charge'}
                  </strong>
                )}
              </section>
            </div>
          )}
        </>
      )}
      {me.respawn > 0 && !s.over && (
        <>
          <div className="message">Respawn in {Math.ceil(me.respawn)}</div>
          {fatal?.by && (
            <div className="rd-killcam">
              <header>
                <b>Killcam</b> {nameOf(p, fatal.by)}{' '}
                <span>{causes[fatal.with] ?? kits[+fatal.with.slice(3)]?.name}</span>{' '}
                {fatal.head && <Crosshair size={16} />}
              </header>
              <footer>
                Respawn in {me.respawn.toFixed(1)} s <kbd>Space</kbd> Skip
              </footer>
            </div>
          )}
        </>
      )}
      <div className="rd-feed">
        {(s.feed as Kill[]).map((k) => (
          <div key={k.n} className={k.by === me.id || k.hit === me.id ? 'mine' : ''}>
            {k.by && <b className={'side' + (hill ? Number(k.by !== me.id) : k.team)}>{nameOf(p, k.by)}</b>}
            {k.assist && <small>+ {nameOf(p, k.assist)}</small>}
            <span>
              {causes[k.with] ?? kits[+k.with.slice(3)]?.name.split(' · ')[1]}
              {k.head && <Crosshair size={13} />}
            </span>
            <b className={'side' + (hill ? Number(k.hit !== me.id) : k.by ? 1 - k.team : 2)}>
              {nameOf(p, k.hit)}
            </b>
          </div>
        ))}
      </div>
      {!s.over && (
        <div className="rd-kits">
          {kits.map((k, i) => (
            <button
              key={k.name}
              type="button"
              className={i === me.next ? 'on' : ''}
              onClick={() => p.send({ type: 'kit', n: i })}
            >
              <kbd>{i + 1}</kbd>
              <b>{k.name}</b>
              <span>{k.note}</span>
              <em>{k.tool}</em>
            </button>
          ))}
          <button type="button" onClick={() => p.send({ type: 'skin', n: (me.skin + 1) % armor.length })}>
            <kbd>H</kbd>
            <b>{armor[me.skin]?.name}</b>
            <span>Change armor</span>
            <em className="rd-suits">
              {armor.map((item, i) => (
                <i
                  key={item.name}
                  style={{
                    background: '#' + item.hex.toString(16),
                    outline: me.skin === i ? '1px solid white' : undefined,
                  }}
                />
              ))}
            </em>
          </button>
          {p.options.mode === 'practice' && (
            <button
              type="button"
              className="bots"
              onClick={() => p.send({ type: 'bots', n: (s.skill + 1) % 3 })}
            >
              <kbd>B</kbd>
              <b>{levels[s.skill].name}</b>
              <span>Bot difficulty</span>
            </button>
          )}
        </div>
      )}
      <div className={'rd-board' + (s.over ? ' over' : '')}>
        {s.over && (
          <h2>
            {s.over.winner < 0
              ? 'Draw'
              : (hill
                  ? resultSide
                    ? nameOf(p, resultSide.id)
                    : 'Leader'
                  : s.over.winner
                    ? 'Copper'
                    : 'Cobalt') + ' wins'}
          </h2>
        )}
        {hill ? (
          <div className="rd-standings">
            <section>
              <h3>
                {core ? 'Storm Core' : 'King of the hill'}{' '}
                <strong>{core ? 'Core time' : 'Control'} · K / D / A</strong>
              </h3>
              {rank.map((u, i) => (
                <p key={u.id} className={u.id === me.id ? 'me' : ''}>
                  <span>
                    {i + 1}. {nameOf(p, u.id)}
                  </span>
                  <b>{Math.floor(u.hill)}s</b> · <b>{u.kills}</b>/<b>{u.deaths}</b>/<b>{u.assists}</b>
                </p>
              ))}
            </section>
          </div>
        ) : (
          <div>
            {[0, 1].map((team) => (
              <section key={team} className={'side' + team}>
                <h3>
                  {team ? 'Copper' : 'Cobalt'}{' '}
                  <strong>
                    {Math.floor(s.score[team])} {ctf ? 'flags' : teamMode ? 'kills' : 'pts'}
                  </strong>
                </h3>
                {(s.a as Unit[])
                  .filter((u) => u.team === team)
                  .sort((q, r) =>
                    teamMode
                      ? r.kills - q.kills
                      : ctf
                        ? r.flags - q.flags || r.score - q.score
                        : r.score - q.score,
                  )
                  .map((u) => (
                    <p key={u.id} className={u.id === me.id ? 'me' : ''}>
                      <span>{nameOf(p, u.id)}</span>
                      {ctf && <strong>{u.flags} ⚑</strong>}
                      <b>{u.kills}</b>/<b>{u.deaths}</b>/<b>{u.assists}</b>
                    </p>
                  ))}
              </section>
            ))}
          </div>
        )}
        {s.over && (
          <footer>
            {(s.over.honors as Honor[]).map((h) => (
              <article key={h.title}>
                <small>{h.title}</small>
                <b>{nameOf(p, h.id)}</b>
                <span>{h.value}</span>
              </article>
            ))}
          </footer>
        )}
      </div>
      <div className={'port-vitals' + (me.hp <= 35 ? ' critical' : '')}>
        <ShieldPlus size={28} />
        <div>
          <strong>{Math.ceil(me.hp)}</strong>
          <span className="port-life">
            <i style={{ width: me.hp + '%' }} />
          </span>
        </div>
        <section>
          <Skull size={19} />
          {me.kills}
        </section>
      </div>
      <div className="port-ammo">
        <section>
          <strong>
            {me.ammo}
            <small> / {kits[me.kit].max}</small>
          </strong>
          <div>
            {me.reload > 0 ? (
              <>
                {me.kit === 1 ? 'Loading' : me.reloadFrom ? 'Tactical' : 'Full reload'} ·{' '}
                {me.reload.toFixed(1)}s{me.kit === 1 && me.ammo > 0 && <small>Tap fire to interrupt</small>}
              </>
            ) : (
              kits[me.kit].name
            )}
            {me.next !== me.kit && <small>Next · {kits[me.next].name}</small>}
          </div>
        </section>
        <div className="port-rounds">
          {Array.from({ length: kits[me.kit].max }, (_, i) => (
            <i
              key={i}
              style={{
                opacity:
                  i < me.ammo
                    ? 1
                    : me.reload > 0 &&
                        me.kit !== 1 &&
                        i < me.reloadFrom + (kits[me.kit].max - me.reloadFrom) * reload
                      ? 0.68
                      : 0.24,
              }}
            />
          ))}
        </div>
      </div>
    </div>
  )
}
