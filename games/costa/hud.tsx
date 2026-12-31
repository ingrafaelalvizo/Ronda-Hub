import { useEffect, useMemo, useRef, useState } from 'react'
import type { GameProps } from '../../packages/game-sdk'
import { clamp, gap } from '../common/net'
import { Bar, Btn, Coach, Key, Prompts } from '../common/ui'
import { garage, tuneOf } from './cars'
import { track, place, type Driver } from './course'
import { angles, avenues, boroughs, cuts, gates } from './metro'
import { live } from './scene'
import type { RaceView } from './server'
export const clock = (v: number) => {
  const t = Math.max(0, v),
    s = t % 60
  return Math.floor(t / 60) + ':' + (s < 10 ? '0' : '') + s.toFixed(2)
}
const nth = (n: number) => n + (n === 1 ? 'st' : n === 2 ? 'nd' : n === 3 ? 'rd' : 'th')
export const nameOf = (p: GameProps, id: string, a: Driver[]) =>
  id === p.me.id
    ? 'You'
    : (p.players.find((v) => v.id === id)?.name ?? a.find((v) => v.id === id)?.bot ?? 'Driver')
const arc = (from: number, to: number, r: number) => {
  const at = (f: number) => {
    const a = ((135 + f * 270) * Math.PI) / 180
    return (100 + Math.cos(a) * r).toFixed(2) + ' ' + (100 + Math.sin(a) * r).toFixed(2)
  }
  return `M${at(from)}A${r} ${r} 0 ${(to - from) * 270 > 180 ? 1 : 0} 1 ${at(to)}`
}
const span = 0.75 * 2 * Math.PI * 84
// Redrawn every frame from the predicted car, so needle and speed never lag behind the picture.
export function Tach({ me }: { me: Driver }) {
  const speed = useRef<HTMLSpanElement>(null),
    gear = useRef<HTMLElement>(null),
    rev = useRef<SVGPathElement>(null),
    needle = useRef<SVGGElement>(null),
    cells = useRef<HTMLDivElement>(null)
  useEffect(() => {
    let id = 0,
      shown = 0
    const draw = () => {
      shown += (live.rpm / 8200 - shown) * 0.35
      const n = clamp(shown, 0, 1)
      if (speed.current) speed.current.textContent = String(Math.round(live.speed * 3.6))
      if (gear.current) gear.current.textContent = live.gear ? String(live.gear) : 'R'
      if (rev.current) {
        rev.current.style.strokeDasharray = n * span + ' 999'
        rev.current.style.stroke = n > 0.84 ? '#ff4b3e' : 'var(--ui-accent)'
      }
      needle.current?.setAttribute('transform', `rotate(${135 + n * 270} 100 100)`)
      cells.current?.childNodes.forEach((c, i) =>
        (c as HTMLElement).style.setProperty('--f', String(clamp((live.boost - i * 33.4) / 33.3, 0, 1))),
      )
      id = requestAnimationFrame(draw)
    }
    draw()
    return () => cancelAnimationFrame(id)
  }, [])
  const stage = me.turbo ? ['', 'Boost', 'Super boost', 'Overdrive'][me.level] : ''
  return (
    <div className={'tach' + (me.turbo ? ' is-hot' : '')}>
      <svg viewBox="0 0 200 200" aria-hidden="true">
        <path d={arc(0, 1, 84)} className="rail" />
        <path d={arc(0.84, 1, 84)} className="red" />
        <path ref={rev} d={arc(0, 1, 84)} className="rev" />
        {Array.from({ length: 9 }, (_, i) => (
          <g key={i} transform={`rotate(${135 + i * 33.75} 100 100)`}>
            <path d="M172 100h-9" className="tick" />
            <text x="152" y="100" transform={`rotate(${-135 - i * 33.75} 152 100)`}>
              {i}
            </text>
          </g>
        ))}
        <g ref={needle}>
          <path d="M126 98.6L182 100 126 101.4Z" className="needle" />
        </g>
      </svg>
      <div className="dial">
        <b ref={gear}>1</b>
        <span className="bignum" ref={speed}>
          0
        </span>
        <small>km/h</small>
        <em>{me.manual ? 'Manual' : 'Auto'}</em>
      </div>
      <div className={'nitro l' + (me.turbo ? me.level : 0)} ref={cells}>
        <i />
        <i />
        <i />
      </div>
      <div className="stage">
        {stage || (angles(me.boost) === 3 && me.boost > 67 ? 'Overdrive ready' : 'Nitro')}
      </div>
    </div>
  )
}
export function Standing({ p, s, me }: { p: GameProps; s: RaceView; me: Driver }) {
  const rows = s.order.map((id) => s.a.find((j) => j.id === id)).filter((j): j is Driver => !!j)
  const scale = p.options.arena === 'city' ? 0.19 : track(p.options.arena).length / 8000
  return (
    <ol className="cr-order">
      {rows.map((j) => {
        const metres = (j.pos - me.pos) * scale,
          seconds = metres / Math.max(22, me.speed)
        return (
          <li key={j.id} className={(j.id === me.id ? 'me' : '') + (j.bot ? ' bot' : '')}>
            <b>{nameOf(p, j.id, s.a)}</b>
            <span>
              {j.finish
                ? clock(j.finish)
                : j.id === me.id
                  ? ''
                  : (seconds > 0 ? '-' : '+') + Math.abs(seconds).toFixed(1)}
            </span>
          </li>
        )
      })}
    </ol>
  )
}
export function Place({ s, me, laps, sectors }: { s: RaceView; me: Driver; laps: number; sectors: number }) {
  return (
    <div className="cr-place">
      {s.a.length > 1 && (
        <strong key={me.place}>
          {me.place}
          <sup>{nth(me.place).slice(-2)}</sup>
        </strong>
      )}
      <div>
        <b>
          Lap {Math.min(me.lap + 1, laps)}/{laps}
        </b>
        <span className="time">{clock(s.phase === 'race' ? me.lapTime : 0)}</span>
        <i style={{ width: ((me.cp % sectors) / sectors) * 100 + '%' }} />
      </div>
    </div>
  )
}
export function RouteMap({ p, s, me }: { p: GameProps; s: RaceView; me: Driver }) {
  const { arena } = p.options,
    city = arena === 'city',
    course = city ? undefined : track(arena)
  const base = useMemo(
    () =>
      course ? (
        <polygon
          points={course.x
            .flatMap((x, i) => (i % 5 ? [] : [x.toFixed(0) + ',' + course.z[i].toFixed(0)]))
            .join(' ')}
          className="road"
        />
      ) : (
        <>
          {avenues.map((k) => (
            <path key={k} d={'M' + k + ' -262v524M-262 ' + k + 'h524'} className="street" />
          ))}
          <polygon points={gates.map((g) => g.join()).join(' ')} className="route" />
          {cuts.map((c) => (
            <path key={c.name} d={`M${c.a.join(' ')}L${c.b.join(' ')}`} className="cut" />
          ))}
        </>
      ),
    [course],
  )
  const [gx, gz] = gates[me.cp % gates.length]
  return (
    <svg
      className="route-map"
      viewBox={city ? '-282 -282 564 564' : '-400 -375 770 770'}
      aria-label="Course map"
    >
      {base}
      {city && <circle cx={gx} cy={gz} r="20" className="next" />}
      {[...s.a]
        .sort((a) => (a.id === me.id ? 1 : -1))
        .map((j) => {
          const v = course ? place(course, -j.z, j.x) : j
          const yaw = course ? (v as ReturnType<typeof place>).yaw + j.yaw : j.yaw
          return (
            <path
              key={j.id}
              d="M0 -24L18 17 0 9 -18 17Z"
              transform={`translate(${v.x.toFixed(1)} ${v.z.toFixed(1)}) rotate(${(-yaw * 180) / Math.PI}) scale(${j.id === me.id ? 1.35 : 1})`}
              className={j.id === me.id ? 'me' : j.bot ? 'bot' : 'friend'}
            />
          )
        })}
    </svg>
  )
}
export function NextGate({ me, laps }: { me: Driver; laps: number }) {
  const [x, z] = gates[me.cp % gates.length],
    [nx, nz] = gates[(me.cp + 1) % gates.length],
    left = Math.hypot(me.x - x, me.z - z),
    bearing = gap(Math.atan2(me.x - x, me.z - z), me.yaw),
    turn = Math.sin(Math.atan2(x - nx, z - nz) - Math.atan2(me.x - x, me.z - z)),
    last = me.cp === laps * gates.length - 1,
    cut = cuts.find((c) => c.gate === me.cp % gates.length)
  const near = left < Math.max(95, me.speed * 2.6) && Math.abs(turn) > 0.5 && !last && Math.abs(bearing) < 0.6
  const hot = near && me.speed > 33 && left < (me.speed ** 2 - 32 ** 2) / 44 + me.speed * 0.4 + 24
  const lost = Math.abs(bearing) > 2 && me.speed > 8 && left > 40
  const way = near ? (turn < 0 ? 90 : -90) : (-bearing * 180) / Math.PI
  return (
    <div className={'cr-next' + (hot ? ' hot' : '') + (lost ? ' lost' : '')}>
      <svg viewBox="0 0 40 40" style={{ rotate: way + 'deg' }}>
        <path d="M20 4L34 21H25V36H15V21H6Z" />
      </svg>
      <div>
        <b>
          {lost
            ? 'Turn around'
            : hot
              ? 'Brake'
              : near
                ? turn < 0
                  ? 'Right turn'
                  : 'Left turn'
                : boroughs[me.cp % gates.length]}
        </b>
        <span>
          {Math.round(left)} m{cut && left < 150 ? ' · Shortcut: ' + cut.name : ''}
        </span>
      </div>
    </div>
  )
}
export function Chain({ me }: { me: Driver }) {
  if (me.pot < 25 && !me.draft) return null
  const times = 1 + Math.min(6, me.chain) * 0.25
  return (
    <div className="cr-chain">
      {me.pot >= 25 && (
        <>
          <b>{Math.round(me.pot).toLocaleString('en-US')}</b>
          {times > 1 && <em key={times}>×{times.toFixed(2).replace(/0$/, '')}</em>}
          <span>{me.slide ? (Math.abs(me.slip) > 0.5 ? 'Wild drift' : 'Drift') : 'Chain'}</span>
          <i style={{ width: clamp(me.chainTime / 4, 0, 1) * 100 + '%' }} />
        </>
      )}
      {me.draft && <span className="draft">Slipstream</span>}
    </div>
  )
}
const shown = [0, 1, 2, 4, 5, 6, 3]
export function Showroom({ p, s, me }: { p: GameProps; s: RaceView; me: Driver }) {
  const { note, name } = garage[me.car],
    tune = tuneOf(me),
    list = shown.filter((n) => n !== 3 || me.custom),
    waiting = s.phase === 'garage'
  const people = s.a.filter((j) => !j.bot)
  return (
    <div className="cr-garage">
      <section>
        <header>
          <h2>{name}</h2>
          <p>{note}</p>
        </header>
        <div className="cars">
          {list.map((n) => (
            <button
              key={n}
              type="button"
              onClick={() => {
                live.world?.audio.play('wrench')
                p.send({ type: 'car', n })
              }}
              className={me.car === n ? 'chosen' : ''}
            >
              <i style={{ background: '#' + garage[n].paint.toString(16).padStart(6, '0') }} />
              {garage[n].name}
            </button>
          ))}
        </div>
        <div className="stats">
          <Bar label="Top speed" value={tune.top - 51} max={11} />
          <Bar label="Acceleration" value={tune.push - 0.85} max={0.24} />
          <Bar label="Grip" value={tune.grip - 0.86} max={0.24} />
          <Bar label="Drift" value={tune.slide - 0.8} max={0.4} />
          <Bar label="Weight" value={tune.mass - 0.55} max={0.85} />
        </div>
      </section>
      <footer>
        {waiting ? (
          <>
            <Btn
              tone="primary"
              size="large"
              k="Enter"
              disabled={me.ready}
              onClick={() => p.send({ type: 'ready' })}
            >
              {me.ready ? 'Ready' : 'Ready to race'}
            </Btn>
            <span>
              {people.filter((j) => j.ready).length}/{people.length} ready · starts in {Math.ceil(s.left)} s
            </span>
          </>
        ) : (
          <span className="go">
            <Key>W</Key>{' '}
            {p.options.mode === 'practice'
              ? 'Drive when you are ready'
              : 'Hold just before GO for a perfect start'}
          </span>
        )}
      </footer>
    </div>
  )
}
export function Lights({ left }: { left: number }) {
  if (left > 3.05 || left < -1) return null
  const n = Math.ceil(left)
  return (
    <div className={'race-go' + (left <= 0 ? ' go' : '')} key={Math.max(0, n)}>
      <div>
        {[3, 2, 1].map((k) => (
          <i key={k} className={left <= 0 || n <= k ? 'on' : ''} />
        ))}
      </div>
      <b>{left > 0 ? n : 'GO!'}</b>
    </div>
  )
}
export function Podium({ p, s, me }: { p: GameProps; s: RaceView; me: Driver }) {
  const rows = s.order.map((id) => s.a.find((j) => j.id === id)).filter((j): j is Driver => !!j),
    lead = rows[0]?.finish ?? 0
  return (
    <div className="cr-results">
      <section>
        <h2>{rows[0]?.id === me.id ? 'You win!' : nameOf(p, rows[0]?.id ?? '', s.a) + ' wins'}</h2>
        <ol>
          {rows.map((j, i) => (
            <li
              key={j.id}
              className={j.id === me.id ? 'me' : ''}
              style={{ animationDelay: 0.15 + i * 0.09 + 's' }}
            >
              <em>{i + 1}</em>
              <i style={{ background: '#' + garage[j.car].paint.toString(16).padStart(6, '0') }} />
              <b>
                {nameOf(p, j.id, s.a)}
                <small>{garage[j.car].name}</small>
              </b>
              <span>
                {j.finish ? (i ? '+' + (j.finish - lead).toFixed(2) : clock(j.finish)) : 'Not finished'}
              </span>
            </li>
          ))}
        </ol>
      </section>
      <section>
        <h3>Best moments</h3>
        <ul>
          {s.awards.map((a, i) => (
            <li
              key={a.title}
              className={a.id === me.id ? 'me' : ''}
              style={{ animationDelay: 0.5 + i * 0.12 + 's' }}
            >
              <span>{a.title}</span>
              <b>{a.value}</b>
              <small>{a.id === me.id ? 'You' : a.name}</small>
            </li>
          ))}
        </ul>
        <Btn
          tone="primary"
          size="large"
          k="Enter"
          disabled={me.ready}
          onClick={() => p.send({ type: 'ready' })}
        >
          Continue {Math.ceil(s.left)}
        </Btn>
      </section>
    </div>
  )
}
export function Lessons({
  me,
  city,
  free,
  items,
}: {
  me: Driver
  city: boolean
  free: boolean
  items: boolean
}) {
  const [age, set] = useState(0)
  const moving = me.speed > 3
  useEffect(() => {
    if (!moving) return
    const id = window.setInterval(() => set((v) => v + 1), 1000)
    return () => window.clearInterval(id)
  }, [moving])
  return (
    <>
      {age > 4 && (
        <Coach
          id="costa"
          steps={[
            { keys: 'W', text: 'Hold to accelerate. Follow the arrows on the road.', done: me.speed > 24 },
            { keys: 'Shift', text: 'Fire the nitro on a straight.', done: me.turbo },
            {
              keys: 'Space A D',
              text: 'Tap Space while turning to drift. Steer to hold the angle.',
              done: me.driftScore > 60,
            },
            {
              text: city ? 'Skim past traffic to earn nitro.' : 'Grab blue canisters to refill the nitro.',
              done: city ? me.closePasses > 0 : me.boost > 80,
            },
          ]}
        />
      )}
      <Prompts
        hold={age ? 4 : 60}
        list={[
          ['W S', 'Drive, brake'],
          ['A D', 'Steer'],
          ['Space', 'Drift'],
          ['Shift', 'Nitro'],
          ...((items ? [['F', 'Use item']] : []) as [string, string][]),
          ['C', 'Look back'],
          ['V', 'Camera'],
          ['R', 'Back to road'],
          ...((free
            ? [
                ['G', 'Road arrows'],
                ['M', 'Manual gears'],
              ]
            : []) as [string, string][]),
          ...((me.manual ? [['Q E', 'Shift gears']] : []) as [string, string][]),
        ]}
      />
    </>
  )
}
