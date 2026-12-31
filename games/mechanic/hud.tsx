// Everything drawn over the garage: work order, torque dial, shop manual, crew, report.
import type { CSSProperties, ReactNode } from 'react'
import { Btn, Count, Key, Stars } from '../common/ui'
import { classNames, kinds, roles, swatches, verbText, widths, wireColors, type Class } from './data'
import { headlines } from './inspect'
import type { Play } from './play'
import type { Crew } from './rules'
import type { View } from './sim'

export const hex = (n: number) => '#' + n.toString(16).padStart(6, '0')
export const clock = (s: number) =>
  `${Math.floor(Math.max(0, s) / 60)}:${String(Math.floor(Math.max(0, s) % 60)).padStart(2, '0')}`
const wires = ['#e23b32', '#e9b824', '#3fae58', '#3f86e0']

export function WorkOrder({ v, page = 0 }: { v: View; page?: number }) {
  if (v.diagnostics) {
    const n = v.diagnostics.length,
      pages = Math.ceil(n / 4),
      active = page % Math.max(1, pages)
    return (
      <section className="cm-order cm-diagnostics" aria-label="Live diagnostics">
        <header>
          <b>Live scan</b>
          <span>{n ? n + (n === 1 ? ' fault' : ' faults') : 'All clear'}</span>
        </header>
        <ul>
          {v.diagnostics.slice(active * 4, active * 4 + 4).map((line, i) => (
            <li key={i}>{line}</li>
          ))}
        </ul>
        {pages > 1 && (
          <small>
            V · Next page ({active + 1}/{pages})
          </small>
        )}
        {!n && <p>Ready for a test drive</p>}
      </section>
    )
  }
  const found = Object.values(v.parts).filter((p) => p.bad && p.seen)
  const lines = [
    ...new Map(
      found.map((p) => [
        p.k,
        p.k === 'block' ? v.parts.b?.at === 'engine' : p.at === 'bin' || (!p.at && !p.by),
      ]),
    ).entries(),
  ]
  return (
    <section className="cm-order" aria-label="Work order">
      <header>
        <b>{v.car.name}</b>
        <span>
          {v.n + 1} of {v.of}
        </span>
      </header>
      <ul>
        {v.car.says.map((t) => (
          <li key={t}>“{t}”</li>
        ))}
      </ul>
      {lines.length > 0 && (
        <ol>
          {lines.map(([k, out]) => (
            <li key={k} className={out ? 'is-out' : ''}>
              {k === 'block' ? 'Dead engine' : 'Worn ' + kinds[k].name.toLowerCase()}
            </li>
          ))}
        </ol>
      )}
      <p className="cm-find">G · Find scanner, brush &amp; more</p>
    </section>
  )
}
export function Timer({ v }: { v: View }) {
  const f = v.limit ? v.left / v.limit : 1
  return (
    <div className={'cm-timer' + (v.left < 30 ? ' is-low' : f < 0.35 ? ' is-warm' : '')} role="timer">
      <b>{clock(Math.ceil(v.left))}</b>
      <i>
        <u style={{ transform: `scaleX(${f})` }} />
      </i>
    </div>
  )
}
export function CrewList({ v, me }: { v: View; me: string }) {
  const list = Object.values(v.crew)
  return (
    <div className="cm-crew">
      <div className="cm-till">
        $<Count value={v.money} />
      </div>
      {list.length > 1 &&
        list.map((c) => (
          <div key={c.id} style={{ '--c': hex(roles[c.role].color) } as CSSProperties}>
            <b>{c.id === me ? 'You' : c.name}</b>
            <span>{roles[c.role].name}</span>
          </div>
        ))}
    </div>
  )
}
export function RoleCard({ c }: { c: Crew }) {
  if (c.role === 'all') return null
  const r = roles[c.role]
  return (
    <section className="cm-role" style={{ '--c': hex(r.color) } as CSSProperties}>
      <h3>{r.name}</h3>
      <p>
        {r.does} {r.catch}
      </p>
      <ul>
        {c.verbs.map((q) => (
          <li key={q}>{verbText[q]}</li>
        ))}
      </ul>
    </section>
  )
}
// Torque wrench dial next to the crosshair. The needle is moved every frame from outside.
const arc = (a: number, b: number, r: number) => {
  const p = (d: number) => {
    const t = ((d * 1.8 - 225) * Math.PI) / 180
    return `${50 + Math.cos(t) * r} ${50 + Math.sin(t) * r}`
  }
  return `M ${p(a)} A ${r} ${r} 0 ${(b - a) * 1.8 > 180 ? 1 : 0} 1 ${p(b)}`
}
export function Dial({ play }: { play: Play }) {
  const d = play.dial
  return (
    <div className="cm-dial">
      <svg viewBox="0 0 100 100" aria-hidden>
        <circle cx="50" cy="50" r="48" className="face" />
        <path d={arc(0, 150, 40)} className="rail" />
        {d.known && <path d={arc(Math.max(0, d.lo), d.hi, 40)} className="zone" />}
        {Array.from({ length: 16 }, (_, i) => (
          <line
            key={i}
            x1="50"
            x2="50"
            y1="15"
            y2={i % 5 ? 18.5 : 22}
            transform={`rotate(${i * 18 - 135} 50 50)`}
          />
        ))}
        {[0, 50, 100, 150].map((n) => {
          const t = ((n * 1.8 - 225) * Math.PI) / 180
          return (
            <text key={n} x={50 + Math.cos(t) * 23} y={53 + Math.sin(t) * 23}>
              {n}
            </text>
          )
        })}
        <g data-needle>
          <path d="M 48.4 54 L 50 14 L 51.6 54 z" className="needle" />
        </g>
        <circle cx="50" cy="50" r="4" className="hub" />
      </svg>
      <b>{d.name}</b>
      <span>{d.known ? `Green is ${Math.max(0, Math.round((d.lo + d.hi) / 2))}` : 'Ask the manual'}</span>
    </div>
  )
}
export function Level({ play }: { play: Play }) {
  const g = play.gauge,
    y = (v: number) => 100 - (v / 1.4) * 100
  return (
    <div className="cm-level">
      <i>
        <s style={{ top: y(g.hi) + '%', height: y(g.lo) - y(g.hi) + '%' }} />
        <u
          style={{
            height: Math.min(100, (g.value / 1.4) * 100) + '%',
            background: g.name === 'Oil' ? '#e0a030' : '#55cf74',
          }}
        />
      </i>
      <b>{g.name}</b>
    </div>
  )
}
export function Belt({ v, c, play }: { v: View; c: Crew; play?: Play }) {
  const held = play?.m?.parts[c.held] ?? v.parts[c.held],
    color = play?.rig.brushColor ?? 0
  const help =
    held &&
    {
      cat: 'Click to pet · Q to set down',
      mug: 'Click to sip · Q to set down',
      lamp: 'Click to switch ' + (held.lit ? 'off' : 'on'),
      blower: 'Click to dry spills or blow loose objects',
      ball: 'Hold and release to throw',
      cone: 'Click to drop · Hold to throw',
      gun: 'Right click flips direction',
    }[held.k as string]
  return (
    <div className="cm-belt">
      {c.belt.map((id, i) => (
        <span key={i} className={id ? 'is-full' : ''}>
          <Key>{String(i + 1)}</Key>
          {v.parts[id] ? kinds[v.parts[id].k].name : 'Belt'}
        </span>
      ))}
      {held && <b>{kinds[held.k].name}</b>}
      {help && <em>{help}</em>}
      {c.lead === 'scanner' && <b>Diagnostic cable · Click the front port</b>}
      {held?.k === 'brush' && play && (
        <em className="cm-palette">
          <span>
            {[...swatches, undefined].map((q, i) => (
              <i
                key={i}
                className={i === color ? 'is-active' : ''}
                style={{ background: q === undefined ? '#fff' : hex(q) }}
              >
                {q === undefined ? '×' : ''}
              </i>
            ))}
            {color === swatches.length ? 'Erase' : 'Paint'} · {widths[play.brushSize]} px
          </span>
          Hold to draw · RMB color · Wheel size
          <br />
          Backspace to wash{Object.keys(v.crew).length === 1 && ' · Clock paused'}
        </em>
      )}
    </div>
  )
}
const help: [string, string][] = [
  ['Wheels', 'Loosen all four nuts. Fit, thread by hand, then torque.'],
  ['Brakes', 'Wheel, caliper, pads, disc. Rusted disc? Hit it with the hammer.'],
  ['Battery', 'Red goes on plus, black goes on minus.'],
  ['Hoses', 'Open a hose and the coolant runs out. Fill it up again.'],
  ['Oil', 'Lift the car, put the tray below, open the plug, swap the filter, close, fill.'],
  ['Exhaust', 'Lift the car. Hammer the rust, then unbolt.'],
]
const swap: [string, string][] = [
  [
    'Out',
    'Pull fuel, loom, hoses and plug wires. Hook on. Lift until the chain is tight. Undo the mounts. Crank it up, walk it over the pallet, lower it.',
  ],
  ['Build', 'Crank, pistons, gasket, head, timing belt, cover, plugs, drive belt.'],
  [
    'In',
    'Hoist it over the bay and lower it. Mounts, hoses, fuel, loom, plug wires. Then fill oil and coolant.',
  ],
]
export function Manual({ v }: { v: View }) {
  const has = new Set<Class>(['wheel', 'battery', 'radiator', 'caliper', 'plug', 'muffler', 'sump', 'engine'])
  if (v.parts.b) has.add('head').add('cover')
  const mark = Math.round((v.camTo * 180) / Math.PI / 90) % 4
  return (
    <section className="cm-manual" aria-label="Shop manual">
      <h3>Shop manual</h3>
      <div className="cm-specs">
        {[...has].map((c) => (
          <span key={c}>
            {classNames[c]}
            <b>{v.spec[c]}</b>
          </span>
        ))}
      </div>
      <div className="cm-pages">
        <figure>
          <figcaption>Plug wires, front of the car first</figcaption>
          <div className="cm-wires">
            {[0, 1, 2, 3].map((cyl) => {
              const w = v.fire.indexOf(cyl)
              return (
                <span key={cyl} style={{ background: wires[w] }}>
                  {wireColors[w]}
                </span>
              )
            })}
          </div>
        </figure>
        {v.parts.b && (
          <figure>
            <figcaption>Cam mark points {['up', 'left', 'down', 'right'][mark]}</figcaption>
            <svg viewBox="0 0 40 40" className="cm-cam" aria-hidden>
              <circle cx="20" cy="20" r="15" />
              <path d="M 20 4 l 4 8 h -8 z" transform={`rotate(${-mark * 90} 20 20)`} />
            </svg>
          </figure>
        )}
      </div>
      <dl>
        {(v.parts.b ? swap : help).map(([a, b]) => (
          <div key={a}>
            <dt>{a}</dt>
            <dd>{b}</dd>
          </div>
        ))}
      </dl>
      <p>Symptoms point to: {[...new Set(v.car.maybe)].join('; ')}.</p>
    </section>
  )
}
export function Arrival({ v, me }: { v: View; me: Crew }) {
  return (
    <div className="cm-arrival">
      <small>
        Car {v.n + 1} of {v.of}
      </small>
      <h2>{v.car.name}</h2>
      {v.car.says.map((t) => (
        <blockquote key={t}>“{t}”</blockquote>
      ))}
      <cite>{v.car.owner}</cite>
      {me.role !== 'all' && (
        <p style={{ '--c': hex(roles[me.role].color) } as CSSProperties}>
          <b>{roles[me.role].name}.</b> {roles[me.role].does}
        </p>
      )}
    </div>
  )
}
export function Verdict({ play }: { play: Play }) {
  const d = play.cinema.verdict
  return (
    <>
      <div className="cm-bars" />
      {d && play.cinema.card && (
        <div className={'cm-cause' + (d.fx === 'purr' ? ' is-good' : '')}>
          <h2>{headlines[d.fx]}</h2>
          {d.cause && <p>{d.cause}</p>}
        </div>
      )}
    </>
  )
}
const Ready = ({ v, me, send, label }: { v: View; me: Crew; send: (d: unknown) => void; label: string }) => {
  const list = Object.values(v.crew),
    n = list.filter((c) => c.ready).length
  return (
    <Btn tone="primary" size="large" disabled={me.ready} onClick={() => send({ type: 'ready' })}>
      {me.ready ? `Waiting ${n}/${list.length}` : label}
    </Btn>
  )
}
export function Report({ v, me, send }: { v: View; me: Crew; send: (d: unknown) => void }) {
  const d = v.done[v.done.length - 1]
  if (!d) return null
  const r = d.verdict,
    row = (a: ReactNode, b: ReactNode, key = String(a)) => (
      <div key={key}>
        <dt>{a}</dt>
        <dd>{b}</dd>
      </div>
    )
  return (
    <section className={'cm-report' + (r.fx === 'purr' ? ' is-good' : '')} aria-label="Inspection report">
      <header>
        <small>
          {d.owner}, {d.name}
        </small>
        <h2>{headlines[r.fx]}</h2>
        <HalfStars n={r.stars} />
      </header>
      {r.faults.length ? (
        <ul>
          {r.faults.slice(0, 7).map((f) => (
            <li key={f.text} className={f.text === r.cause ? 'is-main' : ''}>
              <span>{f.text}</span>
              <b>-{f.stars}</b>
            </li>
          ))}
          {r.faults.length > 7 && <li>And {r.faults.length - 7} more</li>}
        </ul>
      ) : (
        <p>Every bolt in the green. Nothing left behind.</p>
      )}
      <dl>
        {row('Job', '$' + r.base)}
        {r.tip > 0 && row('Tip for speed', '$' + r.tip)}
        {r.cost > 0 && row('Wasted parts', '-$' + r.cost)}
        {row('Paid', '$' + r.pay)}
        {row('Time', `${clock(d.used)} of ${clock(d.limit)}`)}
      </dl>
      <Ready v={v} me={me} send={send} label={v.n + 1 < v.of ? 'Next car' : 'Close up shop'} />
    </section>
  )
}
export const HalfStars = ({ n }: { n: number }) => (
  <span className="cm-stars">
    <Stars n={Math.floor(n)} of={5} />
    <b>{n} of 5</b>
  </span>
)
export function Closing({ v, me, send }: { v: View; me: Crew; send: (d: unknown) => void }) {
  return (
    <section className="cm-report cm-closing" aria-label="Shift results">
      <header>
        <small>Shift over</small>
        <h2>${v.money} earned</h2>
        {v.best > 0 && <p>{v.money >= v.best ? 'New shop record' : `Shop record $${v.best}`}</p>}
      </header>
      <ul>
        {v.done.map((d, i) => (
          <li key={i}>
            <i style={{ background: hex(d.paint) }} />
            <span>
              {d.name}
              <small>{headlines[d.verdict.fx]}</small>
            </span>
            <em>{d.verdict.stars} of 5</em>
            <b>${d.verdict.pay}</b>
          </li>
        ))}
      </ul>
      <Ready v={v} me={me} send={send} label="Done" />
    </section>
  )
}
