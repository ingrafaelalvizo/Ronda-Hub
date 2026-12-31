// Interface pieces for first person work: instructions, meters, the examination picker and vitals.
import { useEffect, useReducer, useRef } from 'react'
import { Activity, Droplet, Hammer, Hand, Moon, Stethoscope, Sun, Thermometer } from 'lucide-react'
import type { GameProps } from '../../packages/game-sdk'
import { Bar, Key } from '../common/ui'
import {
  backup,
  careLabel,
  clueKeys,
  cond,
  dose,
  orderFor,
  procedures,
  meds,
  needText,
  signs,
  tools,
  type Need,
} from './data'
import { major, pendulum, plan, rhythm, stepOf, titles, zoneOf, type Op, type StepDef } from './proc'
import type { Game } from './scene'
import { siteOf } from './map'
import { first, suits, type PatientView, type View } from './sim'

export const hex = (n: number) => '#' + n.toString(16).padStart(6, '0')
// Redraw a small tree with the predicted state, about 30 times a second.
function useTick() {
  const [, draw] = useReducer((n: number) => n + 1, 0)
  useEffect(() => {
    let id = 0,
      last = 0
    const loop = (t: number) => {
      id = requestAnimationFrame(loop)
      if (t - last < 30) return
      last = t
      draw()
    }
    id = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(id)
  }, [])
}
type Meter = { at: number; lo: number; hi: number; left: string; right: string; hot?: boolean }
function meterOf(o: Op, s: StepDef): Meter | undefined {
  const a = o.a
  switch (s.kind) {
    case 'angle': {
      const room = o.level === 0 ? 6 : o.level === 2 ? -2 : 1
      return {
        at: (a[0] ?? 45) / 90,
        lo: (s.pts[1][0] - room) / 90,
        hi: (s.pts[1][1] + room) / 90,
        left: 'Flat',
        right: 'Steep',
      }
    }
    case 'push': {
      const room = o.level === 0 ? 0.05 : 0
      return {
        at: a[0] ?? 0,
        lo: s.pts[1][0] - room,
        hi: s.pts[1][1] + room,
        left: 'Skin',
        right: 'Too deep',
      }
    }
    case 'plunge':
      return { at: a[1] ?? 0, lo: s.pts[1][0], hi: s.pts[1][1], left: 'Pressure', right: 'Too much' }
    case 'breath':
      return { at: a[0] ?? 0, lo: s.pts[1][0], hi: s.pts[1][1], left: 'Squeeze', right: 'Too much' }
    case 'shock':
      return { at: a[0] ?? 0, lo: 0.97, hi: 1, left: 'Charge', right: 'Ready' }
    case 'timing': {
      const z = zoneOf(o, s),
        w = s.r * (o.level === 0 ? 0.75 : 0.5)
      return { at: pendulum(o), lo: z - w, hi: z + w, left: '', right: '' }
    }
    case 'cpr': {
      // The marker reaches the green when the next push is due.
      const gap = o.st - (a[1] ?? -9),
        wide = o.level === 0 ? 0.07 : 0.02
      return gap > 1.5
        ? { at: 0, lo: 0.6, hi: 0.775, left: 'Push', right: '' }
        : {
            at: Math.min(1, gap / 0.8),
            lo: (0.48 - wide) / 0.8,
            hi: (0.62 + wide) / 0.8,
            left: 'Push',
            right: 'Too slow',
          }
    }
  }
}
const Trace = ({ wild }: { wild: number }) => {
  const ref = useRef<HTMLCanvasElement>(null),
    x = useRef(0)
  useEffect(() => {
    const c = ref.current,
      g = c?.getContext('2d')
    if (!c || !g) return
    const t = performance.now() / 1000
    for (let i = 0; i < 3; i++) {
      const at = t + i * 0.011,
        u = (at * 1.4) % 1
      const y =
        wild === 1
          ? Math.sin(at * 41) * 0.6 + Math.sin(at * 27) * 0.4
          : wild === 2
            ? u < 0.1
              ? 0.35
              : u < 0.2
                ? -0.2
                : 0
            : 0
      g.fillStyle = '#0d2530'
      g.fillRect(x.current, 0, 16, 60)
      g.fillStyle = wild === 1 ? '#5ff0a8' : '#ff8a7a'
      g.fillRect(x.current, 29 - y * 24, 3, 4)
      x.current = (x.current + 2) % 280
    }
  })
  return <canvas ref={ref} width={280} height={60} className="cb-trace" />
}
export function Work({ v, g }: { v: View; g: Game }) {
  useTick()
  const run = v.run,
    o = g.op
  if (!run || !o) return null
  const p = v.patients.find((q) => q.id === run.patient),
    s = stepOf(o),
    list = plan(o.kind, o.seed, o.level, o.site),
    aide = g.aide
  if (!s) return null
  const test = o.kind === 'exam' ? tools[g.tool] : undefined
  const recent = performance.now() / 1000 - g.slip.t < 1.4
  const big = major.includes(o.kind)
  const m = aide || s.tag === 'machine' ? undefined : meterOf(o, s)
  const next = list[o.at + 1]
  return (
    <>
      <div className="cb-breath" style={{ opacity: g.breath < 0.99 && o.kind !== 'rx' ? 1 : 0 }} aria-hidden>
        <i style={{ transform: `scaleX(${g.breath})` }} className={g.breath < 0.25 ? 'is-low' : ''} />
        <span>{g.steady ? 'Holding breath' : 'Catching breath'}</span>
      </div>
      {recent && !aide && (
        <div className="cb-slip" key={o.slips}>
          {g.slip.why}
        </div>
      )}
      {big && <Vitals o={o} aide={aide} nurse={!!run.nurse} />}
      <div className="cb-work">
        {m && (
          <div className={'cb-meter' + (m.at >= m.lo && m.at <= m.hi ? ' is-in' : '')}>
            <span>{m.left}</span>
            <div>
              <em style={{ left: m.lo * 100 + '%', width: (m.hi - m.lo) * 100 + '%' }} />
              <b style={{ left: Math.min(1, m.at) * 100 + '%' }} />
            </div>
            <span>{m.right}</span>
          </div>
        )}
        {o.kind === 'cpr' && s.kind === 'shock' && <Trace wild={rhythm(o)} />}
        <div className="cb-step">
          <header>
            <small>
              {titles[o.kind]}
              {p ? ' · ' + first(p) : ''}
            </small>
            {list.length > 1 && (
              <ol>
                {list.map((_, i) => (
                  <li key={i} className={i < o.at ? 'is-done' : i === o.at ? 'is-now' : ''}>
                    {i === o.at && <i style={{ width: Math.min(1, o.p) * 100 + '%' }} />}
                  </li>
                ))}
              </ol>
            )}
            <small className={o.slips ? 'is-bad' : ''} hidden={o.kind === 'exam'}>
              {o.slips === 0 ? 'No slips' : o.slips === 1 ? '1 slip' : o.slips + ' slips'}
            </small>
          </header>
          <strong>
            {aide
              ? 'You assist: ' + s.text.toLowerCase()
              : o.swap > 0 && s.tool !== 'none'
                ? 'Getting the next tool'
                : s.kind === 'pour'
                  ? `${o.dose} in the bag`
                  : test && p?.clues[test.key]
                    ? signs[test.key][p.clues[test.key]!]
                    : (test?.name ?? s.text)}
          </strong>
          <p>
            {aide
              ? big
                ? 'Soak up fluid with left mouse. Hold right mouse to pull the opening wide.'
                : o.kind === 'cpr'
                  ? 'Hold left mouse to squeeze the air bag. Hold F to charge the defibrillator.'
                  : 'Hold left mouse to keep the patient still.'
              : test && p?.clues[test.key]
                ? 'Choose another tool or start care.'
                : (test?.how ?? s.tip)}
          </p>
          <footer>
            {aide ? (
              <>
                {next && (
                  <span className={o.ready ? 'is-good' : ''}>
                    <Key>R</Key>
                    {o.ready ? 'Next tool ready' : 'Pass the next tool'}
                  </span>
                )}
                {big && (
                  <span>
                    <Key>F</Key>More sleep gas
                  </span>
                )}
              </>
            ) : (
              <>
                {s.kind === 'pour' ? (
                  <>
                    <span>
                      <Key>E</Key>
                      {p ? 'Give medicine' : 'Pack it'}
                    </span>
                    <span>
                      <Key>R</Key>Other bottle
                    </span>
                  </>
                ) : (
                  !['exam', 'rx', 'xray', 'cpr', 'fix', 'power'].includes(o.kind) && (
                    <span>
                      <Key>RMB</Key>Hold your breath
                    </span>
                  )
                )}
              </>
            )}
            <span>
              <Key>X</Key>Step away
            </span>
          </footer>
        </div>
      </div>
    </>
  )
}
const Vitals = ({ o, aide, nurse }: { o: Op; aide: boolean; nurse: boolean }) => (
  <div className="cb-vitals">
    <Bar
      value={o.gas}
      tone={o.gas < 0.3 ? '#e0483c' : '#5b7fe0'}
      label={
        <>
          <Moon size={14} /> Asleep
        </>
      }
      text={o.gas < 0.25 ? 'Waking up' : Math.round(o.gas * 100) + '%'}
    />
    <small className={o.gas < 0.35 ? 'is-hot' : ''}>
      <Key>F</Key> Tap for sleep gas
    </small>
    <Bar
      value={o.wet}
      tone={o.wet > 0.55 ? '#e0483c' : '#e58a9c'}
      label={
        <>
          <Droplet size={14} /> Fluid
        </>
      }
      text={o.wet > 0.55 ? 'Hard to see' : Math.round(o.wet * 100) + '%'}
    />
    <small className={o.wet > 0.5 ? 'is-hot' : ''}>
      <Key>{aide ? 'LMB' : 'Q'}</Key> Hold to soak it up
    </small>
    {(o.pull > 0.1 || nurse) && <small className="is-good">Held open: easier to reach</small>}
  </div>
)
const icons = [Stethoscope, Thermometer, Hammer, Sun, Hand]
export function Exam({ v, g, send }: { v: View; g: Game; send: GameProps['send'] }) {
  useTick()
  const run = v.run,
    o = g.op,
    p = v.patients.find((q) => q.id === run?.patient)
  if (!run || !o || !p || g.aide) return null
  const need = p.plan[0]
  const site = siteOf(p.site)
  const here = need && site && suits[need].includes(site.kind) && need !== 'rx' && need !== 'rest'
  const start = (key: string) => send({ type: 'procedure', key, id: p.id })
  const confirm = () => send({ type: 'order', key: orderFor(p.known), id: p.id })
  const required = tools.find((tool) => tool.key === p.check)
  const spot = need ? placeOf(need) : ''
  const noKits = site && site.kind !== 'xray' && !v.kits[site.kind === 'resus' ? 'ward' : site.kind]
  const blocked = site?.id === v.broken
  return (
    <>
      <div className="cb-tools" role="toolbar" aria-label="Examination tools">
        {tools.map((tool, i) => {
          const Icon = icons[i],
            result = p.clues[tool.key]
          return (
            <button
              key={tool.key}
              type="button"
              aria-label={tool.name}
              aria-pressed={g.tool === i}
              className={(g.tool === i ? 'is-on ' : '') + (result ? 'is-done' : '')}
              onClick={() => g.pickTool(i)}
            >
              <Key>{String(i + 1)}</Key>
              <Icon size={22} />
              <b>{tool.name}</b>
              <small>
                {result
                  ? signs[tool.key][result]
                  : !p.known && required === tool
                    ? 'Required check'
                    : tool.how}
              </small>
              <i style={{ width: Math.min(1, o.a[i] ?? 0) * 100 + '%' }} />
            </button>
          )
        })}
      </div>
      <aside className="cb-book" aria-label="Treatment orders">
        <header>
          <Activity size={17} />
          <strong>{first(p)}’s care</strong>
          <span>{p.hp} HP</span>
        </header>
        <div>
          {v.shift && p.known ? (
            <p>Exam complete. Press X to return to bedside.</p>
          ) : !need ? (
            <p>
              <b>Unknown condition</b>
              <br />
              Use the {required?.name.toLowerCase()} on the white rings to reveal the care plan.
            </p>
          ) : (
            <>
              <p>Recommended for {p.arrest ? 'collapse' : cond(p.known).name.toLowerCase()}</p>
              <button
                type="button"
                className="cb-recommended"
                onClick={() => {
                  if (here) start(need)
                  else if (p.need === 'exam') confirm()
                  else send({ type: 'quit' })
                }}
              >
                <b>{careLabel[need]}</b>
                <small>
                  {here
                    ? 'Start now'
                    : need === 'rx'
                      ? 'Fill at the pharmacy'
                      : p.site.startsWith('ward') && need === 'rest'
                        ? 'Continue observation'
                        : 'Move to the ' + spot}
                </small>
              </button>
              {need !== 'rest' && !here && (
                <button type="button" onClick={() => start(need)}>
                  <b>Use portable kit here</b>
                  <small>{need === 'rx' ? 'Prepare and give medicine now' : '15% lower care quality'}</small>
                </button>
              )}
              <p className="cb-risk" role="status">
                {blocked
                  ? 'Repair the machine first.'
                  : noKits
                    ? 'Cart empty. Bring a supply box.'
                    : 'Other procedures can hurt this patient. Completing one may cost a life.'}
              </p>
              <div className="cb-options">
                {procedures
                  .filter((key) => key !== need)
                  .map((key) => (
                    <button type="button" key={key} onClick={() => start(key)}>
                      <b>{careLabel[key]}</b>
                    </button>
                  ))}
              </div>
            </>
          )}
        </div>
      </aside>
    </>
  )
}
// Everything a doctor needs to know, in one card.
export function Chart({ p, v, rx }: { p: PatientView; v: View; rx?: boolean }) {
  const ill = p.known ? cond(p.known) : undefined,
    due = dose(p.weight),
    med = ill?.med,
    swap = med !== undefined && p.allergy === med
  return (
    <article className="cb-chart">
      <header>
        <strong>{p.name}</strong>
        {p.vip && <em>VIP</em>}
        <span>{p.weight} kg</span>
      </header>
      {ill ? <b>{ill.name}</b> : <q>{p.complaint}</q>}
      {p.allergy >= 0 && <p className="is-bad">Allergic to {meds[p.allergy].name}</p>}
      {rx && med !== undefined && (
        <p>
          {swap ? 'Use backup ' : ''}
          <b>
            {meds[swap ? backup(med) : med].name} · {due} {due === 1 ? 'pill' : 'pills'}
          </b>
        </p>
      )}
      {!rx && (
        <>
          {clueKeys.some((k) => p.clues[k]) && !ill && (
            <ul>
              {clueKeys
                .filter((k) => p.clues[k])
                .map((k) => (
                  <li key={k}>{signs[k][p.clues[k]!]}</li>
                ))}
            </ul>
          )}
          <div className="cb-plan">
            {(p.plan.length ? p.plan : [p.need]).map((n, i) => (
              <span key={n + i} className={i === 0 ? 'is-now' : ''}>
                {n === 'exam' && !p.known ? 'Examine first' : n ? careLabel[n] : 'All done'}
              </span>
            ))}
          </div>
          <div className="cb-life">
            <Activity size={14} />
            <i style={{ width: Math.max(0, p.hp) + '%' }} className={p.hp < 40 ? 'is-low' : ''} />
          </div>
        </>
      )}
    </article>
  )
}
export const placeOf = (n: string) => needText[n as Need]?.[1] ?? ''
