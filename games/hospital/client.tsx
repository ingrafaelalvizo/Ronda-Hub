import { useCallback, useEffect, useReducer, useRef, useState } from 'react'
import { ShiftHUD } from './ShiftHUD'
import './shift.css'
import type { GameProps } from '../../packages/game-sdk'
import { Stage, type World } from '../common/stage'
import { Count, Hud, Modal, Scores, Stars, useFeed } from '../common/ui'
import { careLabel, cond, upgradeIds, upgrades } from './data'
import { hex, placeOf } from './hud'
import { Game, inks } from './scene'
import { first, kitMax, type PatientView, type View } from './sim'
import './style.css'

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
          {v.over ? (
            <Results v={v} me={p.me.id} />
          ) : g.ui.panel === 'board' ? (
            <Board v={v} g={g} send={p.send} />
          ) : (
            <ShiftHUD p={p} v={v} g={g} me={me} feed={feed} />
          )}
        </Hud>
      )}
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
          <small>Choose a new role when the next shift starts.</small>
        </header>
        <div className="cb-sums">
          <span>
            <b>{o.cured + (v.shift?.repairs ?? 0)}</b>jobs, goal {o.target}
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
            rows={o.points.slice(0, 8).map((q) => ({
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
