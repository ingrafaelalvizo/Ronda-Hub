import { useCallback, useEffect, useReducer, useRef, useState } from 'react'
import { Ambulance, Box, Clock, Coins, HeartPulse, Pill, Smile, Star, Zap } from 'lucide-react'
import type { GameProps } from '../../packages/game-sdk'
import { Stage, type World } from '../common/stage'
import {
  Banner,
  Coach,
  Count,
  Feed,
  Hud,
  Key,
  Modal,
  Prompts,
  Scores,
  Slot,
  Stars,
  useFeed,
} from '../common/ui'
import { careLabel, cond, meds, upgradeIds, upgrades } from './data'
import { Chart, Exam, Work, hex, placeOf } from './hud'
import { Game, inks } from './scene'
import { objects } from './objects'
import { rooms, type RoomId } from './map'
import { first, kitMax, type PatientView, type View } from './sim'
import './style.css'

const clock = (s: number) =>
  `${Math.floor(Math.max(0, s) / 60)}:${String(Math.floor(Math.max(0, s) % 60)).padStart(2, '0')}`
// Most urgent first.
const weight = (p: PatientView) =>
  (p.arrest ? 1000 : 0) +
  (p.trouble ? 200 : 0) +
  (p.asleep ? 150 : 0) +
  (p.vip ? 60 : 0) +
  (100 - p.hp) +
  (100 - p.mood) * 0.8
export default function Hospital(p: GameProps) {
  const game = useRef<Game>(null),
    [, draw] = useReducer((n: number) => n + 1, 0),
    [ready, setReady] = useState(false),
    marks = useRef<HTMLDivElement>(null),
    [feed, push] = useFeed(4.5, 4),
    seen = useRef(-1)
  const build = useCallback(
    (w: World) => {
      const g = new Game(w)
      game.current = g
      g.onUi = draw
      g.onTell = (text) => push(text, 'info')
      ;(window as unknown as { __cb?: Game }).__cb = g
      setReady(true)
      return g.frame
    },
    [push],
  )
  useEffect(
    () => () => {
      game.current?.close()
      game.current = null
    },
    [],
  )
  useEffect(() => {
    if (game.current) game.current.marks = marks.current ?? undefined
  })
  const v = p.state as View,
    g = game.current
  const notes = v?.notes
  useEffect(() => {
    if (!notes?.length) return
    if (seen.current < 0) seen.current = notes[notes.length - 1].n
    for (const n of notes) if (n.n > seen.current) push(n.text, n.tone)
    seen.current = Math.max(seen.current, notes[notes.length - 1].n)
  }, [notes, push])
  const me = v?.crew?.find((c) => c.id === p.me.id)
  return (
    <div className={'cb' + (v?.run && !p.paused ? ' is-working' : '')}>
      <Stage p={p} build={build} />
      <div className="cb-focus" aria-hidden />
      <div className="cb-marks" ref={marks} aria-hidden />
      {v?.crew && me && ready && g && (
        <Hud skin="candy" accent="#0b7f8c" className="cb-hud" audio={g.w.audio}>
          {v.over ? <Results v={v} me={p.me.id} /> : <Play p={p} v={v} g={g} me={me} feed={feed} />}
        </Hud>
      )}
    </div>
  )
}
function Play({
  p,
  v,
  g,
  me,
  feed,
}: {
  p: GameProps
  v: View
  g: Game
  me: View['crew'][number]
  feed: ReturnType<typeof useFeed>[0]
}) {
  const run = v.run,
    ask = v.me?.prompts ?? [],
    prompt = ask[0]
  const focus =
    v.patients.find((q) => q.id === (run?.patient || me.lead)) ??
    (prompt &&
      v.patients.find((q) => Math.hypot(q.x - prompt.x, q.z - prompt.z) < 0.4 && q.stage !== 'leave'))
  const waiting = v.patients.filter((q) =>
    run?.patient ? q.id === run.patient : q.need === 'rx' && q.site && !q.well,
  )
  const list = v.patients.filter((q) => q.stage !== 'leave' && !q.well).sort((a, b) => weight(b) - weight(a))
  const low = (Object.keys(v.kits) as (keyof View['kits'])[]).filter((k) => v.kits[k] <= 1)
  const steps = [
    {
      text: 'Walk around. Hold Shift to run',
      keys: 'W A S D',
      done: Math.hypot(v.me!.body.x - 3, v.me!.body.z - 2.5) > 3.5,
    },
    { text: 'Meet a waiting patient and lead them', keys: 'E', done: !!me.lead || !!run },
    {
      text: 'Bring them to a glowing bed',
      keys: 'E',
      done: !!run || v.patients.some((q) => q.site.startsWith('exam')),
    },
    {
      text: 'Read their chart and choose a treatment',
      keys: 'E',
      done: v.patients.some((q) => q.need !== 'exam') || v.cured > 0,
    },
    { text: 'Complete treatment and discharge your patient', done: v.cured > 0 },
  ]
  const prep = v.phase === 'prep'
  const held = v.items.find((it) => it.owner === me.id)
  const close = v.items[v.me?.grab ?? -1]
  return (
    <>
      <Slot at="top-left" gap={8}>
        <div className="cb-bar">
          <span className={v.left < 40 ? 'is-hot' : ''}>
            <Clock size={17} />
            <b>{clock(v.left)}</b>
          </span>
          <span>
            <Smile size={17} />
            <b>{v.cured}</b>/{v.target}
          </span>
          <span>
            <Coins size={17} />
            <b>
              $<Count value={v.money} />
            </b>
          </span>
          <span>
            <Star size={17} />
            <b>{Math.round(v.rep)}</b>%
          </span>
        </div>
        {focus && !(run?.op.kind === 'rx') && (
          <Chart p={focus} v={v} rx={focus.need === 'rx' && me.carry?.kind === 'med'} />
        )}
        {run?.op.kind === 'rx' && (
          <div className="cb-orders">
            {waiting.length ? (
              waiting.slice(0, 3).map((q) => <Chart key={q.id} p={q} v={v} rx />)
            ) : (
              <p className="cb-note">Nobody waits for medicine right now</p>
            )}
          </div>
        )}
      </Slot>
      <Slot at="top" gap={8} className="cb-top">
        {prep && !run ? (
          <div className="cb-prep">
            <strong>Doors open in {Math.ceil(v.left)}</strong>
            <span>
              <Key>Enter</Key> Open now
            </span>
          </div>
        ) : v.event && v.event.t < 5 && !run ? (
          <Banner
            id={v.event.kind}
            title={v.event.title[0]}
            sub={v.event.title[1]}
            tone={v.event.kind === 'vip' ? 'accent' : 'bad'}
          />
        ) : (
          <Alerts v={v} />
        )}
      </Slot>
      {!run && (
        <Slot at="top-right" gap={6} className="cb-list">
          {list.slice(0, 6).map((q) => (
            <div
              key={q.id}
              className={q.arrest ? 'is-red' : q.trouble || q.hp < 35 || q.mood < 25 ? 'is-hot' : ''}
            >
              <b>
                {first(q)}
                {q.site &&
                  ' · ' +
                    (rooms[q.site as RoomId]?.name ?? (q.site.startsWith('ward') ? 'Ward' : 'Emergency'))}
              </b>
              <span>
                {q.arrest
                  ? `Collapsed, ${q.arrest} s`
                  : q.asleep
                    ? 'Sleepwalking'
                    : q.trouble
                      ? 'Needs help in bed'
                      : q.op
                        ? 'Being treated'
                        : q.need === 'rest' && q.site.startsWith('ward')
                          ? q.heal >= 1
                            ? 'Ready to go home'
                            : 'Resting'
                          : q.plan[0]
                            ? careLabel[q.plan[0]]
                            : 'Examine first'}
              </span>
              <i>
                <u style={{ width: Math.max(0, q.mood) + '%' }} />
              </i>
            </div>
          ))}
          {list.length > 6 && <small>+{list.length - 6} more</small>}
        </Slot>
      )}
      <Slot at="left" gap={6} className="cb-carry">
        {me.carry?.kind === 'med' && !run && (
          <div>
            <Pill size={18} color={hex(meds[me.carry.med].color)} />
            <b>
              {me.carry.dose} {meds[me.carry.med].name}
            </b>
            <small>Give it to the patient</small>
          </div>
        )}
        {me.carry?.kind === 'box' && !run && (
          <div>
            <Box size={18} />
            <b>Supply box</b>
            <small>Refill an empty cart</small>
          </div>
        )}
        {me.coffee && (
          <div>
            <Zap size={18} />
            <b>Coffee</b>
            <small>Fast feet, shaky hands</small>
          </div>
        )}
        {me.tea && (
          <div>
            <HeartPulse size={18} />
            <b>Steady grip</b>
            <small>Very steady hands</small>
          </div>
        )}
        {!run &&
          low.map((k) => (
            <div key={k} className="is-hot">
              <Box size={18} />
              <b>
                {{ exam: 'Exam', theatre: 'Theatre', ward: 'Emergency' }[k]} cart: {v.kits[k]}/{kitMax}
              </b>
              <small>Fetch a box from Supply</small>
            </div>
          ))}
      </Slot>
      <Slot at="bottom-left" gap={8}>
        {!run && !held && <Coach id="hospital" steps={steps} />}
      </Slot>
      <Slot at="bottom-right" gap={8} className="cb-right">
        {run?.op.kind !== 'exam' && <Feed list={feed} />}
        {!run && (
          <Prompts
            list={
              held
                ? [
                    ['G', objects[held.kind].verb],
                    ['Q', 'Put down'],
                    ['LMB', 'Throw'],
                    ['R', 'Rotate'],
                    ['Wheel', 'Reach'],
                    ['V', 'View'],
                  ]
                : [
                    ['W A S D', 'Walk'],
                    ['Shift', 'Run'],
                    ['E', 'Interact'],
                    ['Q', 'Let go'],
                    ['G', 'Grab'],
                    ['V', g.eye ? 'Third person' : 'First person'],
                  ]
            }
          />
        )}
      </Slot>
      {!run && !g.ui.panel && (held || close) && (
        <div className="cb-object">
          <Key>G</Key>
          {held
            ? objects[held.kind].verb + ' · ' + objects[held.kind].name
            : 'Grab ' + objects[close.kind].name}
          {held && (
            <>
              <Key>Q</Key>Drop <Key>LMB</Key>Toss
            </>
          )}
        </div>
      )}
      {run ? (
        <>
          <Work v={v} g={g} />
          {run.op.kind === 'exam' && <Exam v={v} g={g} send={p.send} />}
        </>
      ) : (
        !g.ui.panel &&
        ask.length > 0 && (
          <div className="cb-ask">
            {ask.map((q) => (
              <div key={q.k + q.text} className={q.k === 'E' ? 'is-main' : ''}>
                <Key>{q.k}</Key>
                <span>
                  <b>{q.hold ? 'Hold: ' + q.text : q.text}</b>
                  {q.sub && <small>{q.sub}</small>}
                </span>
                {v.me?.hold && q.hold && <i style={{ transform: `scaleX(${v.me.hold.t})` }} />}
              </div>
            ))}
          </div>
        )
      )}
      {g.ui.panel === 'board' && <Board v={v} g={g} send={p.send} />}
    </>
  )
}
function Alerts({ v }: { v: View }) {
  const list: [string, string][] = []
  for (const q of v.patients)
    if (q.arrest && !q.op) list.push(['red', `${first(q)} needs CPR: ${q.arrest} s`])
  if (v.dark) list.push(['hot', 'Power cut: restart the generator'])
  if (v.broken)
    list.push([
      'hot',
      { xray: 'X-ray machine', theatre1: 'Theatre lamp', resus: 'Defibrillator' }[v.broken]! + ' is down',
    ])
  if (v.outbreak) list.push(['hot', `Outbreak: wear a mask, ${v.outbreak} s`])
  if (v.ambulance >= 0 && v.ambulance < 7) list.push(['hot', 'Ambulance at the east doors'])
  if (v.phase === 'closing') list.push(['hot', 'Doors closed: finish your patients'])
  if (!list.length) return null
  return (
    <div className="cb-alerts">
      {list.slice(0, 3).map(([tone, text]) => (
        <span key={text.replace(/\d+/, '')} className={'is-' + tone}>
          {text.startsWith('Amb') && <Ambulance size={16} />}
          {text}
        </span>
      ))}
    </div>
  )
}
function Board({ v, g, send }: { v: View; g: Game; send: GameProps['send'] }) {
  const close = () => g.open('')
  return (
    <div
      onKeyDownCapture={(e) => {
        if (['KeyE', 'KeyX'].includes(e.code) && !e.repeat) close()
      }}
    >
      <Modal wide title="Hospital board" close={close}>
        <div className="cb-board">
          <section>
            <h3>
              Upgrades{' '}
              <span>
                $<Count value={v.money} />
              </span>
            </h3>
            <div className="cb-shop">
              {upgradeIds
                .filter((id) => id !== 'nurse' || v.nurses.length > 0)
                .map((id) => {
                  const u = upgrades[id],
                    own = v.ups.includes(id)
                  return (
                    <button
                      key={id}
                      type="button"
                      disabled={own || v.money < u.cost}
                      className={own ? 'is-own' : ''}
                      onClick={() => send({ type: 'buy', key: id, id: '', n: 0 })}
                    >
                      <b>{u.name}</b>
                      <small>{u.note}</small>
                      <em>{own ? 'Installed' : '$' + u.cost}</em>
                    </button>
                  )
                })}
            </div>
          </section>
          <section>
            <h3>
              Patients <span>{v.patients.filter((q) => !q.well).length}</span>
            </h3>
            <div className="cb-files">
              {v.patients
                .filter((q) => !q.well)
                .map((q) => (
                  <div key={q.id}>
                    <b>{q.name}</b>
                    <small>{q.known ? cond(q.known).name : q.complaint}</small>
                    <span>
                      {q.plan[0] ? careLabel[q.plan[0]] : 'Examine first'}
                      {q.need && `, ${placeOf(q.need)}`}
                    </span>
                  </div>
                ))}
              {!v.patients.some((q) => !q.well) && <p>Nobody is waiting. Enjoy the quiet.</p>}
            </div>
            <h3>Carts</h3>
            <div className="cb-kits">
              {(['exam', 'theatre', 'ward'] as const).map((k) => (
                <span key={k} className={v.kits[k] < 2 ? 'is-hot' : ''}>
                  {{ exam: 'Exam', theatre: 'Theatre', ward: 'Emergency' }[k]}
                  <b>
                    {v.kits[k]}/{kitMax}
                  </b>
                </span>
              ))}
            </div>
          </section>
        </div>
      </Modal>
    </div>
  )
}
function Results({ v, me }: { v: View; me: string }) {
  const o = v.over!
  const line =
    o.stars >= 5
      ? 'Legendary shift'
      : o.stars === 4
        ? 'Excellent shift'
        : o.stars === 3
          ? 'Good shift'
          : o.stars === 2
            ? 'Rough shift'
            : 'What a day'
  return (
    <div className="cb-over">
      <div>
        <header>
          <small>Shift over</small>
          <h2>{line}</h2>
          <Stars n={o.stars} of={5} />
        </header>
        <div className="cb-sums">
          <span>
            <b>{o.cured}</b>cured, goal {o.target}
          </span>
          <span>
            <b>{o.quality}%</b>quality of care
          </span>
          <span>
            <b>{o.rep}%</b>reputation
          </span>
          <span>
            <b>${o.earned.toLocaleString('en')}</b>earned
          </span>
        </div>
        <div className="cb-ends">
          <Scores
            ranked
            rows={o.points.slice(0, 6).map((q) => ({
              id: q.id,
              name: q.name,
              value: q.points,
              sub: q.treated + ' treatments',
              me: q.id === me,
              color: hex(inks[q.i % 6]),
            }))}
          />
          <ul>
            {o.awards.map((a) => (
              <li key={a.title}>
                <b>{a.title}</b>
                <span>{a.name}</span>
                <small>{a.text}</small>
              </li>
            ))}
          </ul>
        </div>
        {(o.lost > 0 || o.left > 0) && (
          <p>
            {[
              o.left && `${o.left} left before treatment`,
              o.deaths && `${o.deaths} died`,
              o.lost > o.deaths && `${o.lost - o.deaths} moved to another hospital`,
            ]
              .filter(Boolean)
              .join(', ')}
          </p>
        )}
      </div>
    </div>
  )
}
