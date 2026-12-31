// Photo finish, podium and final standings.
import { Crown, Flag, SkipForward } from 'lucide-react'
import { Btn, Panel, Slot } from '../common/ui'
import { Clock, Dot, placeText } from './bits'
import type { Show } from './game'
import { lapText, type View } from './net'

export function Photo({ view }: { view: View }) {
  const first = view.seats.find((s) => s.id === view.results[0]?.id)
  return (
    <div className="photo">
      <div>
        <b>{view.award || `${first?.name} wins`}</b>
        {!!view.gap && (
          <span>
            {view.gap < 0.35
              ? `${first?.name} wins by ${view.gap.toFixed(3)} s`
              : `Ahead by ${view.gap.toFixed(3)} s`}
          </span>
        )}
      </div>
    </div>
  )
}
export function Podium({ show, view }: { show: Show; view: View }) {
  const final = view.phase === 'final',
    me = view.seats.find((s) => s.id === show.id),
    host = view.host === show.id,
    people = view.seats.filter((s) => !s.bot && s.here),
    last = view.round >= view.rounds
  const rows = final
    ? view.seats.map((s, i) => ({ s, place: i + 1, main: `${s.points}`, sub: s.car.name, points: 0 }))
    : view.results.flatMap((r) => {
        const s = view.seats.find((q) => q.id === r.id)
        return s
          ? [
              {
                s,
                place: r.place,
                main: r.time ? lapText(r.time) : 'Not finished',
                sub: r.notes.join(', ') || `Best lap ${lapText(r.best)}`,
                points: r.points,
              },
            ]
          : []
      })
  return (
    <>
      <Slot at="right" className="results">
        <Panel>
          <header className="big">
            <small>
              {final
                ? view.mode === 'party'
                  ? 'Track party'
                  : 'Grand prix'
                : view.mode === 'party'
                  ? `Round ${view.round} of ${view.rounds}`
                  : `Race ${view.round} of ${view.rounds}`}
            </small>
            <b>{final ? 'Final standings' : 'Results'}</b>
          </header>
          <ol>
            {rows.map(({ s, place, main, sub, points }, i) => (
              <li
                key={s.id}
                className={s.id === show.id ? 'is-me' : ''}
                style={{ animationDelay: i * 0.09 + 's' }}
              >
                <em>{final && place === 1 ? <Crown size={20} /> : place}</em>
                <Dot color={s.color} />
                <span>
                  <b>{s.name}</b>
                  <small>{sub}</small>
                </span>
                <strong>{main}</strong>
                {!final && <i>+{points}</i>}
              </li>
            ))}
          </ol>
          {!final && (
            <div className="cup">
              <small>Cup</small>
              {[...view.seats]
                .sort((a, b) => b.points - a.points)
                .map((s) => (
                  <span key={s.id}>
                    <Dot color={s.color} />
                    {s.points}
                  </span>
                ))}
            </div>
          )}
          <footer>
            <Btn
              tone={me?.ready ? 'plain' : 'primary'}
              size="large"
              on={me?.ready}
              icon={<Flag size={18} />}
              onClick={() => show.w.send({ type: 'ready', on: !me?.ready })}
            >
              {me?.ready
                ? 'Waiting for friends'
                : final
                  ? 'Finish'
                  : last
                    ? 'Standings'
                    : view.mode === 'party'
                      ? 'Next round'
                      : 'Next race'}
            </Btn>
            {host && people.length > 1 && (
              <Btn icon={<SkipForward size={16} />} onClick={() => show.w.send({ type: 'start' })}>
                Skip
              </Btn>
            )}
            <Clock show={show} until={view.until} />
          </footer>
        </Panel>
      </Slot>
      {final && rows[0] && (
        <div className="champion">
          <small>Champion</small>
          <b>{rows[0].s.name}</b>
          {me && rows[0].s.id !== me.id && (
            <span>You came {placeText(rows.findIndex((r) => r.s.id === me.id) + 1)}</span>
          )}
        </div>
      )}
    </>
  )
}
