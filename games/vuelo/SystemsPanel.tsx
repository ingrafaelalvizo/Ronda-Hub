import {
  Circle,
  Diamond,
  Star,
  Triangle,
  Radio,
  Zap,
  Package,
  Fuel,
  Gauge,
  Fan,
  BellRing,
} from 'lucide-react'
import { responsible, type Advisory, type System } from './systems'
import type { Walker } from './cabin'
const labels = {
  fuel: 'Fuel',
  power: 'Power',
  radio: 'Radio',
  cargo: 'Cargo',
  engine: 'Engine',
  sensor: 'Sensors',
}
const symbols = [Star, Diamond, Triangle, Circle]
const names = ['Star', 'Diamond', 'Triangle', 'Circle']

export function SystemsPanel({
  s,
  me,
  choose,
  deck,
  nearPower,
  atRadio,
}: {
  s: any
  me: Walker
  choose: (type: string, key?: string) => void
  deck: () => void
  nearPower: boolean
  atRadio: boolean
}) {
  const a = s.advisory as Advisory | null
  const captain = s.pilot === me.id
  const officer = s.roles[me.id] === 'First officer'
  const engineer = s.roles[me.id] === 'Engineer'
  const support = responsible(s, me.id, 'Engineer') || (me.walk && nearPower)
  const assist = captain && !me.walk
  const canFoam =
    engineer || (me.walk && nearPower) || (assist && (s.a.length === 1 || s.elapsed - s.fireAt > 14))
  const code = s.code
  const relayed = s.broadcast === 'Tower code ' + code && s.until > s.elapsed
  const codes = code
    ? [code, String(((Number(code) + 72) % 900) + 100), String(((Number(code) + 414) % 900) + 100)].sort()
    : []
  const match = responsible(s, me.id, 'Dispatch')
  const unassigned = a && !Object.values(s.roles).includes(a.role)
  const owner = a?.role === s.roles[me.id] || (captain && unassigned)
  const time = a ? Math.max(0, Math.ceil(a.seconds)) : 0
  const panel = (type: System, Icon: typeof Fuel, value: string, failed: boolean, low = false) => {
    const warning =
      (a?.system === type && !a.active) || (type === 'radio' && !a?.active && a?.system === 'power')
    return (
      <div key={type} className={failed ? 'fc-red' : warning || low ? 'fc-amber' : ''}>
        <Icon size={15} />
        <span>{labels[type]}</span>
        <b>{warning ? '! ' + time + 's' : value}</b>
        {warning && <i style={{ width: (100 * time) / 14 + '%' }} />}
      </div>
    )
  }
  const btn = (label: string, type: string) => <button onClick={() => choose(type)}>{label}</button>
  function task() {
    if (s.fire === 1)
      return assist ? (
        btn('Isolate engine', 'isolate')
      ) : captain ? (
        <button onClick={deck}>Return to cockpit</button>
      ) : (
        'Captain to isolate engine'
      )
    if (s.fire === 2) return canFoam ? btn('Discharge foam', 'foam') : 'Foam at front left panel'
    if (s.leak) return support ? btn('Open cross-feed', 'crossfeed') : 'Engineer or front left panel'
    if (!s.bus || !s.sensor) return support ? btn('Reset breaker', 'reset') : 'Engineer or front left panel'
    if (!s.radio && code)
      return (
        <>
          <div>
            {captain && !relayed && s.a.length > 1 && s.elapsed - s.faultAt < 12
              ? 'Ask crew for tower code'
              : 'Tower code ' + code}
          </div>
          {!captain && btn('Relay code', 'relay')}
          {(assist || officer || (me.walk && atRadio)) && (
            <div className="cl-readback">
              {codes.map((c) => (
                <button key={c} onClick={() => choose('code', c)}>
                  {c}
                </button>
              ))}
            </div>
          )}
        </>
      )
    if (s.cargo)
      return (
        <>
          <div>{match ? 'Repeat the symbols in order' : 'Dispatch to match symbols'}</div>
          <div className="fc-pattern">
            {Array.from(s.cargo as string).map((v, i) => {
              const Icon = symbols[Number(v)]
              return (
                <Icon
                  key={i}
                  aria-label={names[Number(v)]}
                  size={17}
                  className={i < s.matched ? 'done' : i === s.matched ? 'next' : ''}
                />
              )
            })}
          </div>
          {match && (
            <div className="cl-readback">
              {symbols.map((Icon, i) => (
                <button key={i} aria-label={'Match ' + names[i]} onClick={() => choose('match', String(i))}>
                  <Icon size={16} />
                </button>
              ))}
            </div>
          )}
        </>
      )
    return null
  }
  return (
    <section className="fc-watch" aria-label="System status">
      {a && (
        <div className={'fc-alert ' + (a.active ? 'fc-red' : 'fc-amber')} role="status">
          <strong>
            <BellRing size={14} />
            {s.fire ? 'Left engine' : labels[a.system]} {a.active ? 'alert' : 'risk'} <b>{time}s</b>
          </strong>
          <div>
            {owner ? 'Your station' : unassigned ? 'Crew support' : a.role} ·{' '}
            {a.active ? 'backup in ' + time + 's' : 'stand by'}
          </div>
          {a.active && task()}
        </div>
      )}
      <div className="fc-health">
        {panel('fuel', Fuel, s.fuel.toFixed(0) + '%', s.leak, s.fuel < 18)}
        {panel('power', Zap, s.bus ? '28V' : 'OFF', !s.bus)}
        {panel('radio', Radio, s.radio ? 'OK' : 'OUT', !s.radio)}
        {panel('cargo', Package, s.cargo ? 'SOS' : 'OK', !!s.cargo)}
        {panel('sensor', Gauge, s.sensor ? 'OK' : 'ERR', !s.sensor)}
        {panel('engine', Fan, s.fire ? 'HOT' : 'OK', !!s.fire)}
      </div>
    </section>
  )
}
