import type { GameProps } from '../../packages/game-sdk'
import {
  Bomb,
  CloudLightning,
  CloudRain,
  LightbulbOff,
  LockKeyhole,
  MousePointer2,
  RadioTower,
  Umbrella,
  Waves,
  Zap,
} from 'lucide-react'
import { edge, kits, layout, storm, zones, type Unit } from './map'
import type { Burst, Bomb as Charge, Strike } from './server'
import { stormAt, stormInfo } from './weather'

import { grappleCost, houses } from './blocks'
import {
  bases,
  coreGoal,
  coreEdge,
  home,
  stands,
  titles,
  type Core,
  type Flag,
  type Objective,
} from './objectives'

const mapBounds = [-edge - 1, -edge - 1, 2 * edge + 2, 2 * edge + 2].join(' ')
const streets = [false, true].map((rail) =>
  layout(rail).map(([x, z, w, h], i) => (
    <rect key={i} x={x - w / 2} y={z - h / 2} width={w} height={h} fill="#354e62" />
  )),
)
const icons = { downpour: CloudRain, flood: Waves, lightning: CloudLightning, blackout: LightbulbOff }
const goals: Record<Objective, string> = {
  core: 'Grab the glowing core and hold it for ' + coreGoal + ' seconds. Everyone can see you.',
  hill: 'Stand alone on the marked hill for 45 seconds.',
  ctf: 'Bring the enemy flag back to your base three times.',
  team: 'Your squad needs more eliminations than theirs.',
  control: 'Hold the marked relay for 7 seconds to score.',
}
// Storm charge, its two powers and the gadget.
function Powers({ me, rain }: { me: Unit; rain: string }) {
  const full = me.volt >= storm.strike,
    cost = grappleCost(me),
    dry = me.dry && !me.core
  return (
    <div className={'rd-volt' + (full ? ' full' : '') + (dry ? ' dry' : '')} data-testid="storm-charge">
      <header>
        {dry ? <Umbrella size={15} /> : <Zap size={15} fill="currentColor" />}
        <b>{full ? 'Thunderstrike ready' : dry ? 'Sheltered' : me.core ? 'Core charging' : rain}</b>
        <strong>{Math.floor(me.volt)}</strong>
      </header>
      <div
        className="rd-cell"
        role="meter"
        aria-label="Storm charge"
        aria-valuenow={Math.floor(me.volt)}
        aria-valuemin={0}
        aria-valuemax={100}
      >
        <i style={{ width: me.volt + '%' }} />
        {[25, 50, 75].map((n) => (
          <em key={n} style={{ left: n + '%' }} />
        ))}
      </div>
      <footer>
        <span className={me.volt >= cost ? 'on' : ''}>
          <kbd>Q</kbd> Grapple <small>{cost}</small>
        </span>
        <span className={full ? 'on' : ''}>
          <kbd>F</kbd> Thunderstrike <small>100</small>
        </span>
        <span className={me.core || me.charge <= 0 ? 'on' : ''}>
          <kbd>G</kbd> {me.core ? 'Throw core' : kits[me.kit].tool}
          {!me.core && me.charge > 0 && <small>{Math.ceil(me.charge)}s</small>}
        </span>
      </footer>
    </div>
  )
}
export function Relay({ p, me, settings }: { p: GameProps; me: Unit; settings: () => void }) {
  const s = p.state,
    [x, z] = zones[s.zone],
    last = (s.bursts as Burst[]).find((e) => e.kind === 'capture')
  const hill = s.objective === 'hill',
    ctf = s.objective === 'ctf',
    team = s.objective === 'team',
    core = s.core as Core | null,
    sky = stormAt(s.t, s.seed ?? 0),
    soon = sky.wait <= 5 && !sky.kind
  const kind = sky.kind ?? (soon ? sky.next : null),
    Icon = kind && icons[kind]
  const above =
    !me.dry &&
    me.respawn <= 0 &&
    (s.strikes as Strike[]).some(
      (q) => (q.owner === '' || q.team !== me.team) && Math.hypot(q.x - me.x, q.z - me.z) < q.r + 0.6,
    )
  const bounds = core ? [-74, -74, 148, 148].join(' ') : mapBounds,
    k = core ? 0.5 : 1
  const status = (f: Flag) => (home(f) ? 'Home' : f.carrier ? 'Taken' : 'Dropped')
  const danger = (s.bombs as Charge[]).some(
    (q) => q.team !== me.team && q.kind !== 'pulse' && Math.hypot(me.x - q.x, me.y - q.y, me.z - q.z) < 8,
  )
  return (
    <>
      {ctf ? (
        <div className="rd-meter">
          <section>
            YOUR FLAG <strong>{status(s.flags[me.team])}</strong>
          </section>
          <small>Their flag · {status(s.flags[1 - me.team])}</small>
        </div>
      ) : hill || team || core ? null : (
        <div className="rd-meter">
          <section>
            <RadioTower size={14} /> {s.extra ? 'OVERTIME' : s.owner === -2 ? 'CONTESTED' : 'UPLINK'}{' '}
            <strong>{Math.floor((Math.abs(s.signal) * 100) / 7)}%</strong>
          </section>
          <span>
            <i
              style={{
                width: (Math.abs(s.signal) * 100) / 7 + '%',
                background: s.signal > 0 ? '#ff884b' : '#42f6ff',
              }}
            />
          </span>
          <small>Lock for 7s · +10 team score</small>
        </div>
      )}
      <div className="rd-map">
        <svg viewBox={bounds}>
          <defs>
            <pattern id="rd-grid" width="12" height="12" patternUnits="userSpaceOnUse">
              <path d="M0 12V0H12" stroke="#527192" strokeWidth=".54" fill="none" />
            </pattern>
          </defs>
          <rect x={-edge} y={-edge} width={2 * edge} height={2 * edge} fill="url(#rd-grid)" />
          {streets[Number(p.options.arena === 'rail')]}
          {houses(p.options.arena === 'rail').map(([a, b], i) => (
            <rect
              x={a - 8}
              y={b - 8}
              width="16"
              height="16"
              key={i}
              fill="#456078"
              stroke="#6787a3"
              strokeWidth=".7"
            />
          ))}
          {ctf &&
            (s.flags as Flag[]).map((f) => (
              <g key={f.team}>
                <circle
                  cx={bases[f.team][0]}
                  cy={bases[f.team][1]}
                  r="9"
                  fill="none"
                  stroke={f.team === me.team ? '#52f0ff' : '#ff8c42'}
                  strokeWidth="2.5"
                />
                <path
                  d="M0 4V-14L15-8L0-3"
                  transform={'translate(' + f.x + ' ' + f.z + ')'}
                  strokeWidth="2.5"
                  fill={f.team === me.team ? '#52f0ff' : '#ff8c42'}
                  stroke="#fff"
                />
              </g>
            ))}
          {core && (
            <>
              <circle
                r={coreEdge}
                fill="none"
                stroke="#6fe9ff"
                strokeWidth=".8"
                strokeDasharray="3 3"
                opacity=".7"
              />
              {stands.map(([a, b]) => (
                <circle key={a} cx={a} cy={b} r="2.4" fill="none" stroke="#8fb6cc" strokeWidth=".8" />
              ))}
              <circle
                cx={core.x}
                cy={core.z}
                r="7"
                fill={core.carrier && core.carrier !== me.id ? '#ff8a3c55' : '#5cf0ff55'}
              />
              <circle cx={core.x} cy={core.z} r="3.4" fill="#eaffff" />
            </>
          )}
          {(s.strikes as Strike[]).map((q) => (
            <circle key={q.id} cx={q.x} cy={q.z} r={q.r} fill="#c9a2ff66" stroke="#e8d8ff" strokeWidth=".8" />
          ))}
          {!team && !ctf && !core && (
            <>
              <circle cx={x} cy={z} r="13" stroke="#ffca5e" fill="#ffb94544" strokeWidth="1.5" />
              <text textAnchor="middle" x={x} y={z + 3} fontSize="16" fill="#fff3a1">
                {String.fromCharCode(65 + s.zone)}
              </text>
            </>
          )}
          {(s.a as Unit[]).map(
            (q) =>
              q.id !== me.id &&
              q.respawn <= 0 &&
              (q.team === me.team || q.cd > 0 || q.marked > 0) && (
                <circle
                  key={q.id}
                  cx={q.x}
                  cy={q.z}
                  r={4 * k}
                  fill={q.team === me.team ? '#59eeff' : '#ff683d'}
                />
              ),
          )}
          <g
            transform={
              'translate(' +
              me.x +
              ' ' +
              me.z +
              ') rotate(' +
              (me.aim * 180) / Math.PI +
              ') scale(' +
              k * 1.3 +
              ')'
            }
          >
            <path d="M0 0L-12 -18Q0 -24 12 -18Z" fill="#dcf8ff44" />
            <path d="M0 -6L-4 4L0 2L4 4Z" fill="white" stroke="#111c25" strokeWidth="1" />
          </g>
        </svg>
      </div>
      {!s.over && me.respawn <= 0 && (
        <Powers me={me} rain={sky.kind === 'downpour' ? 'Downpour charge' : 'Charging in the rain'} />
      )}
      {kind && Icon && !s.over && me.respawn <= 0 && (
        <div className={'rd-storm ' + kind + (soon ? ' soon' : '')} role="status">
          <Icon size={22} />
          <div>
            <b>
              {soon ? stormInfo[kind].name + ' in ' + Math.max(1, Math.ceil(sky.wait)) : stormInfo[kind].name}
            </b>
            <span>{soon ? stormInfo[kind].warn : stormInfo[kind].tip}</span>
          </div>
          {!soon && <strong>{Math.ceil(sky.left)}</strong>}
        </div>
      )}
      {!s.over && me.respawn <= 0 && !me.deathCount && (
        <div className="rd-intro">
          <h2>{titles[s.objective as Objective]}</h2>
          <p>{goals[s.objective as Objective]}</p>
          <small>Rain fills your charge. Roofs stop it.</small>
        </div>
      )}
      {above && (
        <div className="rd-alert sky">
          <CloudLightning size={20} /> Lightning above you · Move
        </div>
      )}
      {danger && !above && (
        <div className="rd-alert">
          <Bomb size={20} /> Blast radius
        </div>
      )}
      {last && (
        <div className="rd-alert success">
          <LockKeyhole size={20} />{' '}
          {Number(last.owner) === me.team
            ? ctf
              ? 'Flag secured +1'
              : 'Link secured +10'
            : ctf
              ? 'Enemy captured +1'
              : 'Enemy linked +10'}
        </div>
      )}
      <div className="rd-welcome">
        <MousePointer2 size={18} /> Click to engage{' '}
        <small>WASD move · Left fire · Right aim · Q grapple · F Thunderstrike · M map</small>
        {!s.over && (
          <button type="button" onClick={settings}>
            <kbd>O</kbd> Aim settings
          </button>
        )}
      </div>
    </>
  )
}
