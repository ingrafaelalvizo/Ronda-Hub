import { useState, type CSSProperties } from 'react'
import {
  Activity,
  HeartPulse,
  Wrench,
  Pill,
  Stethoscope,
  Users,
  X,
  Armchair,
  Bed,
  ClipboardList,
  ArrowRight,
  ArrowLeft,
  Check,
  Zap,
  Hand,
  Hammer,
  Scissors,
  Pipette,
  ScanLine,
  Syringe,
  Sparkles,
  CirclePlus,
  Bandage,
  Settings2,
  Flashlight,
  Monitor,
  Radio,
  Gauge,
} from 'lucide-react'
import type { GameProps } from '../../packages/game-sdk'
import { Feed, Slot, Key, useFeed, Prompts } from '../common/ui'
import type { Game } from './scene'
import { objects } from './objects'
import { Exam, Work, hex } from './hud'
import { careLabel, meds, procedures, cond } from './data'
import type { View, PatientView } from './sim'
import {
  roles,
  staff,
  projects,
  kit,
  trays,
  effects,
  spotsFor,
  parts,
  requestName,
  nursing,
  type Fault,
  type Role,
} from './shift'
import './shift.css'
const icons = { surgeon: Stethoscope, nurse: HeartPulse, pharmacist: Pill, maintenance: Wrench }
const devices = { gen: Zap, lights: Flashlight, tools: Settings2, xray: ScanLine, computer: Monitor }
const tools = {
  grab: Pipette,
  saw: Scissors,
  spare: CirclePlus,
  patch: Bandage,
  mallet: Hammer,
  punch: Hand,
  swab: Sparkles,
  jab: Syringe,
  scan: ScanLine,
  pill: Pill,
}
type Props = { g: Game; v: View; p: GameProps; me: View['crew'][number]; feed: ReturnType<typeof useFeed>[0] }
const clock = (t: number) => Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0')
const message = (q: PatientView) =>
  q.well ? 'Cured' : !q.known ? 'Mystery · Examine' : requestName(q.chart!)
export function ShiftHUD({ g, v, p, me, feed }: Props) {
  const d = me.duty,
    r = d.role,
    a = v.shift!
  const [tab, select] = useState<'tools' | 'operations'>('tools')
  const [toolIndex, pick] = useState(0)
  const who = v.patients.find((q) => q.id === d.patient),
    f = a.faults.find((q) => q.id === d.repair)
  const panel = g.ui.panel
  const waiting = v.patients
    .filter((q) => q.chart && !q.chart.owner && q.stage !== 'leave')
    .sort((x, y) => Number(y.chart?.role === r) - Number(x.chart?.role === r))
  const held = v.items.find((it) => it.owner === me.id),
    near = v.items[v.me!.grab]
  const act = (type: string, key = '', id = d.patient, n = 0, x = 0) => {
    if (!p.paused) {
      p.send({ type, key, id, n, x })
      g.w.sfx('tap')
    }
  }
  const call = (type: string, key = '', id = '', n = 0) => {
    select('tools')
    pick(0)
    act(type, key, id, n)
  }
  const feedback = (
    <Slot at="bottom-right">
      <Feed list={feed} />
    </Slot>
  )
  const filter = d.effect >= 0 && (
    <div className={'cb-effect fx' + d.effect}>
      <span>
        {effects[d.effect]} · {Math.ceil(d.until - v.t)}s
      </span>
    </div>
  )
  if (v.run)
    return (
      <>
        <Work v={v} g={g} />
        {v.run.op.kind === 'exam' && <Exam v={v} g={g} send={p.send} />}
        <button className="cb-back" onClick={() => act('quit')}>
          X · Bedside
        </button>
        {filter}
      </>
    )
  if (!r || panel === 'roles')
    return (
      <div className="cb-veil">
        <section className="cb-board" aria-label="Staff whiteboard">
          <header>
            <div>
              <small>
                <Activity size={16} /> CODE BLUE &nbsp; / &nbsp; STAFF WHITEBOARD
              </small>
              <h1>{r ? 'Change roles' : 'Choose your role'}</h1>
            </div>
            {r ? (
              <button className="cb-chip" onClick={() => g.open('')}>
                <X /> Close
              </button>
            ) : (
              <b>
                <Users size={18} /> {v.crew.length} / 8
              </b>
            )}
          </header>
          <p>Two people per role. Only staffed departments get new cases.</p>
          <div className="cb-roles">
            {roles.map((role, i) => {
              const members = v.crew.filter((c) => c.duty.role === role),
                Icon = icons[role],
                [name, desc, place, color] = staff[role],
                full = members.length >= 2 && r !== role
              return (
                <button
                  key={role}
                  style={{ '--ink': color } as CSSProperties}
                  aria-label={name}
                  disabled={full}
                  onClick={() => (r === role ? g.open('') : call('role', role))}
                >
                  <span>
                    <Icon size={28} />
                    <small>
                      0{i + 1} &nbsp; {place}
                    </small>
                    <em>{members.length}/2</em>
                  </span>
                  <strong>{name}</strong>
                  <span>{desc}</span>
                  <footer>
                    {r === role
                      ? 'On duty'
                      : full
                        ? 'Full'
                        : members.map((c) => c.name).join(' + ') || 'Join department'}
                    {!full && <ArrowRight size={17} />}
                  </footer>
                </button>
              )
            })}
          </div>
          <footer>
            <b>T</b> Switch any time. Active patients return to the waiting room.
          </footer>
        </section>
        {feedback}
      </div>
    )
  const Icon = icons[r],
    prompt = v.me?.prompts[0]
  const roster = (
    <div className="cb-team">
      {v.crew
        .filter((c) => c.duty.role)
        .map((c) => (
          <button
            key={c.id}
            disabled={d.pill < 0 || c.duty.cooldown > v.t || Math.hypot(c.x - me.x, c.z - me.z) > 2.6}
            onClick={() => act('dose', '', c.id, d.pill)}
          >
            {c === me ? 'Take it myself' : 'Give to ' + c.name}
            {c.duty.cooldown > v.t
              ? ' · cooling down'
              : Math.hypot(c.x - me.x, c.z - me.z) > 2.6
                ? ' · move closer'
                : ''}
          </button>
        ))}
    </div>
  )
  const shelf = (
    <>
      <h3>
        <Pill /> {d.pill < 0 ? 'Choose a capsule' : meds[d.pill].name + ' in hand'}
      </h3>
      <div className="cb-pills">
        {meds.map((m, i) => (
          <button key={m.name} aria-pressed={d.pill === i} onClick={() => act('stock', '', d.patient, i)}>
            <i style={{ background: 'linear-gradient(90deg,' + hex(m.color) + ' 52%,#fff 52%)' }} />
            <span>
              {m.name}
              <small>{m.use}</small>
            </span>
          </button>
        ))}
      </div>
      {d.pill >= 0 && <button onClick={() => act('stock', '', '', -1)}>Return pill</button>}
    </>
  )
  if (f) return <Circuit f={f} act={act} feedback={feedback} />
  if (d.pharmacy)
    return (
      <div className="cb-veil">
        <section className="cb-board cb-dispensary">
          <header>
            <h2>Pharmacy</h2>
            <button onClick={() => act('quit')}>
              <X /> Leave shelf
            </button>
          </header>
          {shelf}
          <p>Pick a capsule to carry. Give it to someone nearby for an eight-second surprise.</p>
          {roster}
        </section>
        {feedback}
      </div>
    )
  if (who?.chart) {
    const chart = who.chart
    const gear = trays[r]
    const tool = gear[toolIndex] ?? gear[0]
    g.clinic.tool = tool
    const ops = tab === 'operations' && r !== 'pharmacist'
    const use = (i: number) => g.clinic.use(i)
    return (
      <div className="cb-care">
        <aside className="cb-glass cb-diagnosis">
          <small>
            {staff[r][0]} · {clock(v.left)}
          </small>
          <h2>{who.name}</h2>
          <p>{who.known ? cond(who.known).name : who.complaint}</p>
          <strong className={who.well ? 'cb-win' : ''}>
            {who.well ? '✓ Cured · win recorded' : message(who)}
          </strong>
          {!who.well && chart.role !== r && <small>Refer to {staff[chart.role][0]}</small>}
          <button onClick={() => act('procedure', 'exam')}>
            <Stethoscope /> Examine
          </button>
          {r === 'surgeon' && (
            <div className="cb-pair">
              {(['sit', 'lie'] as const).map((pose, i) => (
                <button key={pose} aria-pressed={who.pose === pose} onClick={() => act('pose', pose)}>
                  {i ? <Bed /> : <Armchair />}
                  {i ? 'Bed' : 'Chair'}
                </button>
              ))}
            </div>
          )}
          {chart.log.length > 0 && (
            <div className="cb-log" role="status">
              {chart.log.slice(-3).map((t, i) => (
                <span key={i}>{t}</span>
              ))}
            </div>
          )}
        </aside>
        <aside className="cb-glass cb-instruments">
          {r === 'pharmacist' ? (
            shelf
          ) : (
            <>
              <div className="cb-pair">
                <button aria-pressed={!ops} onClick={() => select('tools')}>
                  Freestyle
                </button>
                <button aria-pressed={ops} onClick={() => select('operations')}>
                  Procedures
                </button>
              </div>
              {ops ? (
                <>
                  <p>Choose a guided procedure</p>
                  {procedures
                    .filter((k) => k !== 'rx' && (r === 'surgeon' || nursing.includes(k)))
                    .map((k) => (
                      <button
                        key={k}
                        className={k === chart.request ? 'cb-primary' : ''}
                        onClick={() => act('procedure', k)}
                      >
                        {careLabel[k]}
                        {k === chart.request && <Check />}
                      </button>
                    ))}
                </>
              ) : (
                <>
                  <p>{kit[tool][1]}. Click a ring on the patient.</p>
                  <div className="cb-toolgrid">
                    {gear.map((k, i) => {
                      const Glyph = tools[k]
                      return (
                        <button
                          key={k}
                          aria-pressed={tool === k}
                          onClick={() => {
                            pick(i)
                            g.w.sfx('pick')
                          }}
                        >
                          <Glyph />
                          {kit[k][0]}
                        </button>
                      )
                    })}
                  </div>
                </>
              )}
            </>
          )}
        </aside>
        {!ops &&
          spotsFor(tool).map((key, i) => (
            <button
              className="cb-point"
              aria-label={kit[tool][0] + ' · ' + parts[key]}
              key={key}
              onClick={() => use(i)}
            >
              <span>{parts[key]}</span>
            </button>
          ))}
        <div className="cb-release">
          <button onClick={() => act('send', 'wait')}>
            <ArrowLeft /> Waiting room
          </button>
          {r === 'pharmacist' && (
            <button className="cb-primary" disabled={d.pill < 0} onClick={() => use(0)}>
              Give pill
            </button>
          )}
          <button className={who.well ? 'cb-primary' : ''} onClick={() => act('send', 'home')}>
            Send home <ArrowRight />
          </button>
        </div>
        {filter}
        {feedback}
      </div>
    )
  }

  const cases = (
    <div className="cb-queue">
      {r === 'maintenance'
        ? a.faults.map((f) => {
            const M = devices[f.id]
            return (
              <button key={f.id} disabled={!!f.owner} onClick={() => call('repair', f.id, '', f.serial)}>
                <M />
                <span>
                  {projects[f.id][0]}
                  <small>
                    {projects[f.id][1]} · {f.owner ? 'In repair' : 'Offline'}
                  </small>
                </span>
                <ArrowRight />
              </button>
            )
          })
        : waiting.map((q) => (
            <button key={q.id} onClick={() => call('claim', '', q.id)}>
              <span>
                {q.name}
                <small>
                  {staff[q.chart!.role][0]} ·{' '}
                  {a.faults.some((f) => f.id === 'computer')
                    ? 'Computer offline · Check bedside'
                    : message(q)}
                </small>
              </span>
              <ArrowRight />
            </button>
          ))}
      {!(r === 'maintenance' ? a.faults.length : waiting.length) && (
        <p>{r === 'maintenance' ? 'All systems online' : 'No patients waiting'}</p>
      )}
    </div>
  )
  if (panel === 'cases')
    return (
      <div className="cb-veil">
        <section className="cb-board cb-dispatch">
          <header>
            <h2>{r === 'maintenance' ? 'Repair tickets' : 'Waiting room'}</h2>
            <button onClick={() => g.open('')}>
              <X /> Close
            </button>
          </header>
          <p>Pick a {r === 'maintenance' ? 'machine' : 'patient'} to go straight to work.</p>
          {r === 'pharmacist' && (
            <>
              <button className="cb-primary" onClick={() => call('shelf')}>
                Open pharmacy
              </button>
              {roster}
            </>
          )}
          {cases}
          <h3>
            <Users /> On duty
          </h3>
          <p>
            {v.crew
              .map((c) => c.name + ' · ' + (c.duty.role ? staff[c.duty.role][0] : 'Choosing'))
              .join('  /  ')}
          </p>
        </section>
      </div>
    )
  return (
    <>
      <div className="cb-shiftbar">
        <div className="cb-bar">
          <Icon />
          <b>{staff[r][0]}</b>
          <span>{clock(v.left)}</span>
          <span>
            {v.cured + a.repairs}/{v.target} jobs
          </span>
          <span>${v.money}</span>
        </div>
        <div>
          <button onClick={() => g.open('roles')}>
            <Key>T</Key> Whiteboard
          </button>
          <button onClick={() => g.open('cases')}>
            <Key>B</Key>
            {r === 'maintenance' ? 'Repairs' : 'Patients'}
          </button>
          {r === 'pharmacist' && (
            <button onClick={() => call('shelf')}>
              <Pill /> Pharmacy
            </button>
          )}
        </div>
        {r === 'pharmacist' && d.pill >= 0 && (
          <div className="cb-glass">
            <b>Carrying {meds[d.pill].name}</b>
            {roster}
          </div>
        )}
      </div>
      <aside className="cb-glass cb-live">
        <h3>
          <ClipboardList />
          {r === 'maintenance' ? 'Repairs' : 'Waiting room'}
        </h3>
        {cases}
      </aside>
      <div className="cb-walkhelp">
        <Prompts
          list={
            held
              ? [
                  ['G', 'Use'],
                  ['R', 'Rotate'],
                  ['Q', 'Drop'],
                  ['LMB', 'Toss'],
                ]
              : [
                  ['WASD', 'Walk'],
                  ['E', 'Interact'],
                  ['G', 'Grab'],
                  ['B', 'Dispatch'],
                  ['T', 'Roles'],
                ]
          }
        />
      </div>
      {prompt && (
        <div className="cb-ask">
          <div className="is-main">
            <Key>E</Key>
            <b>{prompt.text}</b>
          </div>
        </div>
      )}
      {(held || near) && (
        <div className="cb-object">
          <Key>G</Key>
          {held
            ? objects[held.kind].verb + ' · ' + objects[held.kind].name
            : 'Grab ' + objects[near.kind].name}
        </div>
      )}
      {filter}
      {feedback}
    </>
  )
}
function Circuit({
  f,
  act,
  feedback,
}: {
  f: Fault
  act: (type: string, key?: string, id?: string, n?: number, x?: number) => void
  feedback: React.ReactNode
}) {
  const [title, room, , , task] = projects[f.id],
    M = devices[f.id]
  const colors = ['#5eeab4', '#ffd055', '#ef929b', '#70c7ff', '#b69aff']
  const dial = (f.seq[f.step] + f.serial) % 5
  const [pos, set] = useState((dial + 2) % 5)
  const [error, miss] = useState(false)
  return (
    <div className="cb-veil">
      <section className="cb-circuit">
        <header>
          <M size={32} />
          <div>
            <small>{room} / Service panel</small>
            <h2>{title}</h2>
          </div>
          <button onClick={() => act('quit')}>
            <X /> Close
          </button>
        </header>
        <div className="cb-signal">
          <Activity />
          <strong>{task}</strong>
          <b>
            {f.step} / {f.seq.length}
          </b>
        </div>
        <div className="cb-wires">
          {f.seq.map((n, i) => (
            <span
              key={i}
              style={{ '--wire': colors[n] } as CSSProperties}
              className={i === f.step ? 'live' : i < f.step ? 'lit' : ''}
            >
              {i < f.step ? '✓' : n + 1}
            </span>
          ))}
        </div>
        <div className="cb-dial">
          <button aria-label="Turn dial" onClick={() => set((pos + 1) % 5)}>
            <i style={{ transform: 'rotate(' + (pos * 60 - 120) + 'deg)' }} />
          </button>
          <div>
            <strong>1 &nbsp; Tune to {dial + 1}</strong>
            <input
              aria-label="Tune frequency"
              type="range"
              min="1"
              max="5"
              step="1"
              value={pos + 1}
              onChange={(e) => {
                set(+e.target.value - 1)
                miss(false)
              }}
            />
            <b>
              {pos + 1} {pos === dial ? '· Locked' : '· Turn the dial'}
            </b>
          </div>
        </div>
        <strong>2 &nbsp; Press contact {f.seq[f.step] + 1}</strong>
        <div className="cb-contacts">
          {colors.map((color, n) => (
            <button
              key={n}
              disabled={dial !== pos}
              style={{ '--wire': color } as CSSProperties}
              onClick={() => {
                miss(n !== f.seq[f.step])
                if (n === f.seq[f.step]) act('relay', String(f.step), String(f.serial), n, pos)
              }}
            >
              {n + 1}
            </button>
          ))}
        </div>
        <small role="status">
          {error
            ? 'Wrong contact · follow the highlighted number'
            : 'Match every signal to restart the machine'}
        </small>
      </section>
      {feedback}
    </div>
  )
}
