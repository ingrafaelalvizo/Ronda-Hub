import { RotateCcw, PlaneLanding, PlaneTakeoff, Wind } from 'lucide-react'
import { approachLights, degrees } from './guidance'
import { useHold } from './Cockpit'

const round = Math.round
const knots = (speed: number) => round(speed * 1.944) + ' kt'
const angle = (v: number) => (v * degrees).toFixed(1) + '°'

function instruction(s: any, final: boolean, remaining: number) {
  const climb = s.invert ? '↓' : '↑'
  const lower = s.invert ? '↑' : '↓'
  if (!s.y) {
    if (s.v >= s.rotation - 1) return s.assist ? 'Rotating' : climb + ' Rotate now'
    if (s.power < 0.65 && s.v < 40) return 'W · Add thrust'
    return 'Rotate at ' + knots(s.rotation)
  }
  if (s.stall) return 'W · Power up, lower nose'
  if (final && remaining < 4600 && !s.gear) return 'G · Lower gear'
  if (final && remaining < 4600 && !s.flaps) return 'F · Extend flaps'
  if (!final && s.y > 22 && s.gear) return 'G · Raise gear'
  if (!final && s.v > 94 && s.flaps) return 'F · Retract flaps'
  if (s.assist) return final ? 'Auto land · ' + knots(s.goal) : 'Director flying'
  if (!s.guided) return 'Target path ' + angle(s.guidance)
  const error = s.guidance - (s.manual + s.trim)
  if (Math.abs(error) < 0.006) return s.phase === 'Flare' ? 'Hold flare' : 'Hold path'
  const up = error > 0
  const cue = s.phase === 'Flare' && up ? 'Flare' : up ? 'Raise' : 'Lower'
  return (up ? climb : lower) + ' ' + cue + ' to ' + angle(s.guidance)
}

export function GuidanceStrip({
  s,
  owner,
  remaining,
  code,
  choose,
}: {
  s: any
  owner: boolean
  remaining: number
  code: string
  choose: (type: string, key?: string, n?: number) => void
}) {
  const final = s.phase === 'Approach' || s.phase === 'Flare' || s.school
  const brake = useHold((down) => choose('brake', '', down ? 1 : 0))
  const start = !s.started
  const fly = s.guided ? 'Director' : 'Hand-fly'
  const Icon = final ? PlaneLanding : PlaneTakeoff
  const pinpoint = approachLights(s.y - s.glide, remaining)
  const correction = Math.abs(s.x) < 5 ? 'On course' : (s.x > 0 ? '← ' : '→ ') + round(Math.abs(s.x)) + ' m'
  const slope =
    pinpoint === 2 ? 'On slope' : (pinpoint < 2 ? 'Low ' : 'High ') + round(Math.abs(s.y - s.glide)) + ' m'
  if (s.landed)
    return (
      <div className="fc-guide fc-rollout">
        <strong>Rollout</strong>
        <span>
          {knots(s.v)} · {round(s.run)} m
        </span>
        {owner && (
          <>
            <button aria-pressed={s.reverse} disabled={s.v <= 8} onClick={() => choose('key', 'KeyT')}>
              T · Reverse
            </button>
            <button aria-pressed={s.brake} disabled={!s.v} {...brake}>
              B · Brake
            </button>
          </>
        )}
      </div>
    )
  return (
    <div className="fc-guide" aria-label="Flight guidance">
      {owner && (
        <button
          onClick={() => choose('key', 'KeyJ')}
          title="Hand-fly the path with automatic speed and course support. Hold the up arrow to rotate."
        >
          <Icon size={16} />
          {fly} · J
        </button>
      )}
      {start ? (
        <span>
          {s.school ? 'Tap ↑/↓ to adjust path · Practice only' : 'Hold ↑ to rotate. Crew holds speed.'}
        </span>
      ) : (
        <>
          {final ? (
            <span className="fc-slope">
              <b>{code} 36</b>
              <span className="fc-papi" aria-label={slope} title="Two red, two white when on slope">
                {[0, 1, 2, 3].map((n) => (
                  <i key={n} className={n < pinpoint ? 'white' : ''} />
                ))}
              </span>
              <span>{slope}</span> <span>{correction}</span>
            </span>
          ) : (
            <span className="fc-speed">
              {knots(s.v)} · {s.y > 0 ? round(s.y * 3.281) + ' ft' : round(1380 - s.d) + ' m left'}
            </span>
          )}
          <strong>{instruction(s, final, remaining)}</strong>
          {s.guided && <span className="fc-path">Path {angle(s.manual + s.trim)}</span>}
          {owner && final && remaining < 7400 && (
            <button
              className="fc-retry"
              onClick={() => choose('key', 'KeyY')}
              title="Go around and restart the approach"
            >
              <RotateCcw size={14} />
              Retry · Y
            </button>
          )}
        </>
      )}
    </div>
  )
}

export function WeatherNotice({
  s,
  role,
  deck,
  choose,
}: {
  s: any
  role: string
  deck: boolean
  choose: (type: string, key?: string) => void
}) {
  if ((!s.wx.name && !s.wipers) || s.landed) return null
  const heaters = s.wx.name === 'Thunderstorm'
  const captain = role === 'Captain' && deck
  if (!s.wx.name && !captain) return null
  return (
    <div className="fc-wx" role="status">
      <strong>
        <Wind size={15} />
        {s.wx.name || 'Clear of rain'} {s.wx.eta ? '· ' + s.wx.eta + 's' : ''}
      </strong>
      {heaters ? (
        s.antiIce ? (
          'Wing heaters on'
        ) : role === 'Engineer' || captain ? (
          <button onClick={() => (role === 'Engineer' ? choose('weatherHeat') : choose('key', 'KeyI'))}>
            Heat wings
          </button>
        ) : (
          'Call for wing heat'
        )
      ) : s.wx.name === 'Wind shear' ? (
        'Watch for sink and a wind shift'
      ) : (
        s.wx.fog > 0 && 'Use the slope lights'
      )}
      {captain && (heaters || s.wipers) && (
        <button aria-pressed={s.wipers} onClick={() => choose('key', 'KeyK')}>
          K · {s.wipers ? 'Park wipers' : 'Start wipers'}
        </button>
      )}
    </div>
  )
}
