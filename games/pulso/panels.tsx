// Dialogs: level board, results, upgrades, final scores and saved layouts.
import { useState } from 'react'
import type { GameProps } from '../../packages/game-sdk'
import { Btn, Modal, Scores } from '../common/ui'
import { crewRamps } from './art'
import { bits } from './campaign'
import { Glyph, type GlyphName } from './glyphs'
import { levels, unlocked } from './levels'
import type { Desk } from './desk'
import { upgrades } from './trucks'
import { seconds } from './hud'

const marks: [GlyphName, string][] = [
  ['clock', 'Time'],
  ['cog', 'Parts'],
  ['bolt', 'Energy'],
]
export function Board({ desk, close, solo }: { desk: Desk; close: () => void; solo: boolean }) {
  const { s } = desk,
    done = levels.filter((_, i) => s.progress[i] >= 0).map((l) => l.id),
    total = s.progress.reduce((n: number, v: number) => n + bits(Math.max(0, v)), 0)
  return (
    <Modal title={`Order book  ${total}/${levels.length * 3}`} close={close} wide>
      <div className="cw-board">
        {levels.map((l, i) => {
          const open = unlocked(done, i),
            stars = s.progress[i]
          return (
            <button
              key={l.id}
              type="button"
              disabled={!open}
              className={(i === s.level ? 'is-here ' : '') + (stars >= 0 ? 'is-done' : '')}
              onClick={() => {
                if (i !== s.level) desk.send({ type: 'level', n: i })
                close()
              }}
            >
              <b>{open ? i + 1 : <Glyph n="lock" />}</b>
              <strong>{l.name}</strong>
              <span>
                {marks.map(([g], n) => (
                  <i key={g} className={stars >= 0 && stars & (1 << n) ? 'is-on' : ''}>
                    <Glyph n={g} />
                  </i>
                ))}
              </span>
            </button>
          )
        })}
      </div>
      {!solo && <p className="cw-note">The host moves the crew right away. Others ask for a vote.</p>}
    </Modal>
  )
}
export function Results({
  desk,
  close,
  levels: open,
}: {
  desk: Desk
  close: () => void
  levels: () => void
}) {
  const { s, level } = desk,
    r = s.result
  if (!r) return null
  const n = bits(r.stars),
    last = s.level === levels.length - 1
  const rows = (['time', 'cost', 'energy'] as const).map((key, i) => {
    const show = (v: number) => (key === 'time' ? seconds(v) : String(v)),
      before = r.before?.[key]
    return {
      key,
      i,
      now: show(r[key]),
      goal: show(level.goals[key]),
      before: before === undefined ? '-' : show(before),
      better: before !== undefined && r[key] < before,
    }
  })
  return (
    <div className="cw-results" role="dialog" aria-label="Shift results">
      <header>
        <small>{level.name}</small>
        <strong>{['Shipped!', 'Nicely done', 'Great shift', 'Flawless shift'][n]}</strong>
      </header>
      <div className="cw-stars">
        {marks.map(([g, name], i) => (
          <span
            key={g}
            className={r.stars & (1 << i) ? 'is-on' : ''}
            style={{ animationDelay: 0.3 + i * 0.25 + 's' }}
          >
            <Glyph n="star" />
            <small>{name}</small>
          </span>
        ))}
      </div>
      <table>
        <thead>
          <tr>
            <th />
            <th>This run</th>
            <th>Goal</th>
            <th>Best before</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((q) => (
            <tr key={q.key} className={r.stars & (1 << q.i) ? 'is-on' : ''}>
              <th>
                <Glyph n={marks[q.i][0]} />
              </th>
              <td>
                {q.now}
                {q.better && <em>new best</em>}
              </td>
              <td>{q.goal}</td>
              <td>{q.before}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <footer>
        <Btn onClick={() => desk.send({ type: 'reset' })} icon={<Glyph n="back" />}>
          Improve it
        </Btn>
        <Btn onClick={close}>Look around</Btn>
        {last ? (
          <Btn tone="primary" onClick={open} icon={<Glyph n="map" />}>
            Order book
          </Btn>
        ) : (
          <Btn
            tone="primary"
            onClick={() => desk.send({ type: 'level', n: s.level + 1 })}
            icon={<Glyph n="play" />}
            sound="go"
          >
            Next order
          </Btn>
        )}
      </footer>
    </div>
  )
}
const art: Record<string, GlyphName> = {
  boots: 'step',
  oil: 'cog',
  coffee: 'clock',
  heart: 'heart',
  toes: 'flag',
  tips: 'star',
}
export function PickUpgrade({ desk }: { desk: Desk }) {
  const { s } = desk,
    votes = new Map<string, number>(s.votes)
  return (
    <div className="cw-results is-wide" role="dialog" aria-label="Choose an upgrade">
      <header>
        <small>
          Shift {s.shift} done, next one in {s.left}
        </small>
        <strong>Pick an upgrade</strong>
      </header>
      <div className="cw-cards">
        {s.offer.map((id: string, i: number) => {
          const u = upgrades.find((q) => q.id === id)!
          return (
            <button
              key={id}
              type="button"
              aria-pressed={votes.get(desk.props.me.id) === i}
              onClick={() => {
                desk.sound?.play('card')
                desk.send({ type: 'pick', n: i })
              }}
            >
              <Glyph n={art[id]} />
              <strong>{u.name}</strong>
              <span>{u.text}</span>
              <div>
                {s.crew
                  .filter((c: any) => votes.get(c.id) === i)
                  .map((c: any) => (
                    <i key={c.id} style={{ background: crewRamps[c.slot % 4][4] }} title={c.name} />
                  ))}
              </div>
            </button>
          )
        })}
      </div>
    </div>
  )
}
const Ending = ({ desk, p, again }: { desk: Desk; p: GameProps; again: string }) => (
  <footer>
    <Btn onClick={() => p.send({ type: 'finish' })}>End game</Btn>
    <Btn tone="primary" onClick={() => desk.send({ type: 'again' })} icon={<Glyph n="back" />} sound="go">
      {again}
    </Btn>
  </footer>
)
export function OverRush({ desk, p }: { desk: Desk; p: GameProps }) {
  const { s } = desk,
    best = s.score > s.record
  return (
    <div className="cw-results" role="dialog" aria-label="Rush hour results">
      <header>
        <small>
          Shift {s.shift}, {s.sent} trucks sent
        </small>
        <strong>{best ? 'New record' : 'Doors closed'}</strong>
      </header>
      <div className="cw-total">
        <b>{s.score}</b>
        <small>{best ? 'Before: ' + s.record : 'Record: ' + s.record}</small>
      </div>
      <Scores
        rows={s.crew.map((c: any) => ({
          id: c.id,
          name: c.name,
          me: c.id === p.me.id,
          color: crewRamps[c.slot % 4][4],
          sub: `${c.built} built, ${c.carried} carried`,
          value: c.kicked + ' fixed',
        }))}
      />
      <Ending desk={desk} p={p} again="Open again" />
    </div>
  )
}
export function OverDuel({ desk, p }: { desk: Desk; p: GameProps }) {
  const { s } = desk,
    won = s.winner === desk.team,
    left = Math.max(s.sides[0].done, s.sides[1].done) < s.total
  return (
    <div className="cw-results" role="dialog" aria-label="Versus results">
      <header>
        <small>
          {s.sides[0].done} to {s.sides[1].done} trucks
        </small>
        <strong>
          {left ? 'The other side went home' : won ? 'You shipped it first' : 'They shipped it first'}
        </strong>
      </header>
      <Scores
        rows={s.crew.map((c: any) => ({
          id: c.id,
          name: c.name,
          me: c.id === p.me.id,
          color: crewRamps[c.slot % 4][4],
          sub: `${c.built} built, ${c.carried} carried`,
          value: s.sides[c.team].done + ' trucks',
        }))}
      />
      <Ending desk={desk} p={p} again="Rematch" />
    </div>
  )
}
export function Layouts({ desk, close }: { desk: Desk; close: () => void }) {
  const { s } = desk,
    [name, set] = useState('')
  const load = (data: object) => {
    desk.send(data)
    close()
  }
  return (
    <Modal title="Layouts" close={close} wide>
      <label className="cw-name">
        Name for the next save
        <input value={name} maxLength={18} onChange={(e) => set(e.target.value)} placeholder="Layout" />
      </label>
      <div className="cw-saves">
        {s.slots.map((q: { name: string; n: number } | null, n: number) => (
          <div key={n} className={q ? '' : 'is-empty'}>
            <strong>{q?.name ?? 'Empty shelf'}</strong>
            <small>{q ? q.n + ' parts' : ' '}</small>
            <span>
              {q && (
                <Btn size="small" tone="primary" onClick={() => load({ type: 'slot', key: 'load', n })}>
                  Load
                </Btn>
              )}
              <Btn size="small" onClick={() => desk.send({ type: 'slot', key: 'save', n, name })}>
                {q ? 'Replace' : 'Save here'}
              </Btn>
            </span>
          </div>
        ))}
      </div>
      <div className="cw-saves">
        <div>
          <strong>Music line</strong>
          <small>Parcels play a tune</small>
          <span>
            <Btn size="small" onClick={() => load({ type: 'sample', key: 'music' })}>
              Load
            </Btn>
          </span>
        </div>
        <div>
          <strong>Sorting hall</strong>
          <small>Four colours, five trucks</small>
          <span>
            <Btn size="small" onClick={() => load({ type: 'sample', key: 'hall' })}>
              Load
            </Btn>
          </span>
        </div>
      </div>
      <p className="cw-note">Loading replaces what is on the floor for everybody.</p>
    </Modal>
  )
}
