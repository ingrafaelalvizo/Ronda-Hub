// Six worlds, the lanes between them and who holds what.
import { useState } from 'react'
import { Hexagon, Navigation, Orbit, Radio, Star, Users } from 'lucide-react'
import { Btn } from '../common/ui'
import {
  dockRange,
  factions,
  orbitGate,
  orbitRange,
  planetIds,
  planets,
  stations,
  type PlanetId,
  type StationId,
} from './data'
import { usePick } from './live'
import { sector, stationOf } from './sector'
import { ink, number, type Page } from './sheet'
import type { View } from './wire'

// The world a player is on or near, when we can tell.
function whereIs(place: string, v: View): PlanetId | '' {
  const [kind, id] = place.split(':')
  return kind === 'planet' || kind === 'space'
    ? (id as PlanetId)
    : kind === 'station'
      ? stations[id as StationId].planet
      : v.s.some((s) => s.i === id)
        ? v.me.sector
        : ''
}
const globe: Record<PlanetId, [string, string, string]> = {
  solace: ['#8fd0ff', '#3c8a52', '#1b4b8f'],
  kharat: ['#ffe0a8', '#c98a4c', '#6d3a1e'],
  veyra: ['#c8f0cf', '#2f7a40', '#0d3a33'],
  nerith: ['#dff2f7', '#3a8799', '#0b2c48'],
  morrow: ['#ff9a5a', '#4a1f1a', '#120a0c'],
  hyoth: ['#ffffff', '#a8cfe6', '#3a6c96'],
}
const lanes: [PlanetId, PlanetId][] = [
  ['solace', 'veyra'],
  ['solace', 'hyoth'],
  ['solace', 'nerith'],
  ['nerith', 'morrow'],
  ['nerith', 'kharat'],
  ['kharat', 'hyoth'],
  ['kharat', 'morrow'],
  ['veyra', 'nerith'],
]
export function GalaxyBody({ live, link, send, close }: Page) {
  const here = usePick(live, (v) => v.me.sector),
    all = usePick(live, (v) => v.towns),
    list = usePick(live, (v) =>
      v.jobs.map((j) => ({ id: j.id, title: j.title, at: j.steps[j.now]?.at?.sector ?? null })),
    ),
    friends = usePick(live, (v) =>
      v.crew
        .filter((c) => c.id !== live.me && c.ready)
        .map((c) => [c.name, whereIs(c.place, v)] as const)
        .filter((c) => c[1]),
    ),
    war = usePick(live, (v) => v.war),
    [at, pick] = useState<PlanetId>(here),
    p = planets[at],
    st = stationOf(at),
    pilot = usePick(live, (v) => v.me.seat === 'pilot'),
    busy = usePick(live, (v) => !!v.me.jump),
    jobs = list.filter((j) => j.at === at)
  const course = (pos: [number, number, number], near: number, name: string) => {
    link.course = { at: pos, near, name, planet: at }
    close()
  }
  return (
    <div className="by-map">
      <svg viewBox="0 0 100 92" role="img" aria-label="Six worlds and the lanes between them">
        <defs>
          {planetIds.map((id) => (
            <radialGradient key={id} id={'by-' + id} cx="0.32" cy="0.3" r="0.85">
              <stop offset="0" stopColor={globe[id][0]} />
              <stop offset="0.45" stopColor={globe[id][1]} />
              <stop offset="1" stopColor={globe[id][2]} />
            </radialGradient>
          ))}
        </defs>
        {Array.from({ length: 90 }, (_, i) => (
          <circle
            key={i}
            cx={(i * 37.7) % 100}
            cy={(i * 53.3) % 92}
            r={0.08 + ((i * 7) % 5) * 0.045}
            fill="#dfeeff"
            opacity={0.25 + ((i * 3) % 5) * 0.12}
          />
        ))}
        {lanes.map(([a, b]) => (
          <line
            key={a + b}
            x1={planets[a].map[0]}
            y1={planets[a].map[1]}
            x2={planets[b].map[0]}
            y2={planets[b].map[1]}
            className="lane"
          />
        ))}
        {at !== here && (
          <line
            x1={planets[here].map[0]}
            y1={planets[here].map[1]}
            x2={p.map[0]}
            y2={p.map[1]}
            className="route"
          />
        )}
        {planetIds.map((id) => {
          const [x, y] = planets[id].map,
            towns = all.filter((t) => t.id.startsWith(id)),
            job = list.some((j) => j.at === id)
          return (
            <g
              key={id}
              className={'world' + (id === at ? ' is-on' : '')}
              onClick={() => pick(id)}
              role="button"
              tabIndex={0}
              aria-label={planets[id].name}
              onKeyDown={(e) => e.key === 'Enter' && pick(id)}
            >
              <circle cx={x} cy={y} r="8.6" fill="transparent" />
              {id === at && <circle cx={x} cy={y} r="7.4" className="pick" />}
              <circle cx={x} cy={y} r="5" fill={`url(#by-${id})`} />
              {towns.map((t, i) => (
                <circle
                  key={t.id}
                  cx={x - 2.6 + i * 2.6}
                  cy={y + 7.1}
                  r="0.75"
                  fill={ink[t.side]}
                  className={t.hot ? 'hot' : ''}
                />
              ))}
              {stationOf(id) && (
                <path d={`M${x + 5.6} ${y - 5.8}h2.2v2.2h-2.2z`} fill={ink[stations[stationOf(id)!].side]} />
              )}
              {job && <path d={`M${x} ${y - 10.4}l1.5 1.7-1.5 1.7-1.5-1.7z`} fill="#ffd25a" />}
              <text x={x} y={y + 11.4}>
                {planets[id].name}
              </text>
              {friends.some((f) => f[1] === id) && (
                <path d={`M${x - 8.4} ${y + 1.4}l1.5-3 1.5 3z`} fill="#a9e5b4" />
              )}
              {id === here && (
                <text x={x} y={y + 14.3} className="here">
                  You are here
                </text>
              )}
            </g>
          )
        })}
      </svg>
      <aside>
        <h2>{p.name}</h2>
        <p>{p.line}</p>
        <p className="by-note">{p.hazard}</p>
        <ul>
          {p.towns.map((name, i) => {
            const t = all.find((o) => o.id === at + ':' + i)
            return (
              <li key={name}>
                <i style={{ background: ink[t?.side ?? 'free'] }} />
                {name}
                <span>
                  {t?.hot
                    ? 'Under attack'
                    : t?.side === 'free'
                      ? 'Free town'
                      : t
                        ? factions[t.side as 'republic']?.name
                        : ''}
                </span>
              </li>
            )
          })}
        </ul>
        {friends
          .filter((f) => f[1] === at)
          .map(([name]) => (
            <p key={name} className="by-friend">
              <Users /> {name} is here
            </p>
          ))}
        {jobs.map((j) => (
          <p key={j.id} className="by-jobhere">
            <Star /> {j.title}
          </p>
        ))}
        {at === here ? (
          <div className="by-stack">
            {st && (
              <Btn
                icon={<Hexagon />}
                disabled={!pilot}
                onClick={() => course(stations[st].at, dockRange * 0.7, stations[st].name)}
              >
                Course to {stations[st].name}
              </Btn>
            )}
            <Btn
              icon={<Orbit />}
              disabled={!pilot}
              onClick={() => course(orbitGate, orbitRange * 0.5, p.name + ' orbit')}
            >
              Course to orbit
            </Btn>
            {sector(at).signals.map((s, i) => (
              <Btn key={s.id} icon={<Radio />} disabled={!pilot} onClick={() => course(s.at, 300, s.name)}>
                {link.profile?.eggs.includes(s.id) ? s.name : 'Unknown signal ' + (i + 1)}
              </Btn>
            ))}
          </div>
        ) : (
          <Btn
            tone="primary"
            size="large"
            icon={<Navigation />}
            disabled={!pilot || busy}
            sound="power"
            onClick={() => {
              link.course = undefined
              send({ type: 'jump', to: at })
              close()
            }}
          >
            Jump to {p.name}
          </Btn>
        )}
        {!pilot && <p className="by-note">Take the pilot's seat of a ship to set a course or jump.</p>}
        <dl className="by-score">
          <div>
            <dt style={{ color: ink.republic }}>Republic</dt>
            <dd>{war.republic} settlements</dd>
          </div>
          <div>
            <dt style={{ color: ink.separatist }}>Separatists</dt>
            <dd>{war.separatist} settlements</dd>
          </div>
          <div>
            <dt style={{ color: ink.hunter }}>Bounty Hunters</dt>
            <dd>{number(war.hunter)} credits earned</dd>
          </div>
        </dl>
      </aside>
    </div>
  )
}
