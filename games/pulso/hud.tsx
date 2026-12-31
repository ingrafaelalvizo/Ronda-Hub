// Everything around the edges: hotbar, tickets, goals, run controls and the signal inspector.
import { type ReactNode, useEffect, useState } from 'react'
import type { GameProps } from '../../packages/game-sdk'
import { Btn, Coach, Hud, Key, Prompts, Slot, type Step } from '../common/ui'
import { icon, parcelIcon } from './art'
import { Glyph, type GlyphName } from './glyphs'
import { K, categories, cycle, def, filters, fit, lookText, notes, paces, settingText } from './parts'
import type { Want } from './sim'
import type { Desk } from './desk'
import { Board, Layouts, OverDuel, OverRush, PickUpgrade, Results } from './panels'
import { names } from './manifest'
import { tricks, upgrades } from './trucks'

export const seconds = (beats: number) => (beats / 3).toFixed(beats < 300 ? 1 : 0) + 's'
export const PartIcon = ({ k, v = 0 }: { k: number; v?: number }) => (
  <img className="cw-part" src={icon(k, v)} alt="" draggable={false} />
)
export const ParcelIcon = ({ k }: { k: number }) => (
  <img className="cw-parcel" src={parcelIcon(k)} alt={lookText(k)} draggable={false} />
)

type Order = { w: Want[]; g: number[]; at: number; seq: boolean; note: number; open: number; shut: boolean }
function Ticket({ o, n, wait }: { o: Order; n: number; wait?: [number, number] }) {
  const f = wait ? wait[0] / wait[1] : 1,
    full = o.w.length > 0 && o.w.every((w, i) => o.g[i] >= w.n)
  return (
    <div className={'cw-ticket' + (full ? ' is-full' : '') + (wait && f < 0.3 ? ' is-late' : '')}>
      <small>Truck {n + 1}</small>
      <div>
        {o.w.map((w, i) => (
          <span
            key={i}
            className={
              (o.g[i] >= w.n ? 'is-done' : '') + (o.seq && o.at % o.w.length === i ? ' is-next' : '')
            }
            title={lookText(w.k) + ((w.lo ?? 0) > 4 ? ', heavy' : (w.hi ?? 99) < 5 ? ', light' : '')}
          >
            <ParcelIcon k={w.k} />
            <b>{o.g[i] >= w.n ? <Glyph n="check" /> : w.n - o.g[i]}</b>
            {(w.lo ?? 0) > 4 && <em>5kg+</em>}
            {(w.hi ?? 99) < 5 && <em>1-4kg</em>}
          </span>
        ))}
      </div>
      {o.seq && <small>Strictly in turns</small>}
      {o.note >= 0 && <small className="is-note">Guard wants {notes[o.note]}</small>}
      {wait && !full && <i style={{ width: f * 100 + '%' }} />}
    </div>
  )
}
function Goals({ desk }: { desk: Desk }) {
  const { s, level } = desk,
    built = desk.plan.cells.reduce((n, p) => n + (p && !p.f ? def(p.k).cost : 0), 0) + s.hands,
    { time, cost, energy } = s.result ?? { time: s.clock, cost: built, energy: s.energy }
  const rows: [GlyphName, string, number, string, string][] = [
    ['clock', 'Time', time / level.goals.time, seconds(time), seconds(level.goals.time)],
    ['cog', 'Parts', cost / level.goals.cost, String(cost), String(level.goals.cost)],
    ['bolt', 'Energy', energy / level.goals.energy, String(energy), String(level.goals.energy)],
  ]
  return (
    <div className="cw-goals">
      {rows.map(([g, name, f, now, goal]) => (
        <div key={g} className={f > 1 ? 'is-over' : ''} data-tip={name + ' star: stay within ' + goal}>
          <Glyph n={g} />
          <b>{now}</b>
          <span>/ {goal}</span>
          <i style={{ width: Math.min(100, f * 100) + '%' }} />
        </div>
      ))}
    </div>
  )
}
// Name, one sentence, live signal and the setting of the part under the pointer.
function Inspector({ desk }: { desk: Desk }) {
  const { tool, picked, plan } = desk,
    held = tool.t === 'part' ? tool : undefined,
    c = held ? -1 : picked >= 0 ? picked : desk.hover,
    p = held ? undefined : plan.cells[c]
  if (!held && !p) return null
  const k = held?.k ?? p!.k,
    v = held?.v ?? p!.v,
    d = def(k),
    snap = desk.snaps.at(-1),
    jam = snap?.st.get(c)?.[0] ?? 0,
    live = p ? (snap?.sig.get(c) ?? 0) : 0,
    open = picked >= 0 || !!held,
    set = (n: number) => {
      if (held) desk.tool = { ...held, v: fit(k, n) }
      else desk.do({ t: 'tune', c, v: fit(k, n) })
      desk.touch()
    }
  const wire = (from: number) => (from < 0 ? 0 : (snap?.sig.get(from) ?? 0))
  return (
    <section className={'cw-inspect' + (picked >= 0 ? ' is-open' : '')}>
      <header>
        <PartIcon k={k} v={v} />
        <strong>{d.name}</strong>
        {d.cost > 0 && (
          <span>
            <Glyph n="cog" />
            {d.cost}
          </span>
        )}
      </header>
      <p>
        {jam === 3
          ? 'A cat is asleep on it. Click to pet it.'
          : jam === 2
            ? 'Broken. Click to kick it, three times.'
            : jam === 1
              ? 'Junk got stuck in it. Click to kick it out.'
              : k === K.tunnel && p && !desk.linked(c)
                ? 'No partner in line within six tiles.'
                : d.tip}
      </p>
      {p && (d.ins.length > 0 || d.out) && (
        <ul>
          {d.ins.map((name, i) => {
            const from = i ? p.b : p.a
            return (
              <li key={name} className={wire(from) ? 'is-on' : ''}>
                <span>{name}</span>
                <b>{from < 0 ? 'no wire' : wire(from) || 'off'}</b>
              </li>
            )
          })}
          {d.out && (
            <li className={'is-out' + (live ? ' is-on' : '')}>
              <span>{d.out}</span>
              <b>{live || (['weight', 'held', 'inside'].includes(d.out) ? 0 : 'off')}</b>
            </li>
          )}
        </ul>
      )}
      {d.range && !(k === K.sorter && p && p.a >= 0) && (
        <div className="cw-setting">
          <small>{d.setting}</small>
          {open && k !== K.chute ? (
            <Setting k={k} v={v} set={set} />
          ) : (
            <b>
              {settingText(k, v)} <Key>T</Key>
            </b>
          )}
          {open && k === K.chute && (
            <>
              <Stepper text={settingText(k, v).split(',')[0]} by={(n) => set(cycle(k, v, n))} />
              <Stepper
                text={'every ' + paces[Math.floor(v / 10)] + ' beats'}
                by={(n) => set((v % 10) + ((Math.floor(v / 10) + n + 4) % 4) * 10)}
              />
            </>
          )}
        </div>
      )}
    </section>
  )
}
const Stepper = ({ text, by }: { text: ReactNode; by: (n: number) => void }) => (
  <div className="cw-stepper">
    <Btn size="small" onClick={() => by(-1)} aria-label="Previous">
      -
    </Btn>
    <b>{text}</b>
    <Btn size="small" onClick={() => by(1)} aria-label="Next">
      +
    </Btn>
  </div>
)
function Setting({ k, v, set }: { k: number; v: number; set: (n: number) => void }) {
  const list = k === K.sorter || k === K.scanner ? filters : undefined
  if (list || k === K.painter || k === K.lamp)
    return (
      <div className="cw-choices">
        {Array.from({ length: def(k).range![1] - def(k).range![0] + 1 }, (_, i) => i + def(k).range![0]).map(
          (n) => (
            <button
              key={n}
              type="button"
              aria-pressed={n === v}
              title={settingText(k, n)}
              onClick={() => set(n)}
              className={'cw-chip is-' + settingText(k, n).replace(' ', '-')}
            >
              {n === 0 && list ? '?' : ''}
            </button>
          ),
        )}
        <b>{settingText(k, v)}</b>
      </div>
    )
  if (k === K.compare)
    return (
      <>
        <Stepper text={settingText(k, v)} by={(n) => set(cycle(k, v, n))} />
        <div className="cw-stepper">
          {['≥', '<', '='].map((op, i) => (
            <Btn
              key={op}
              size="small"
              on={Math.floor(v / 100) === i}
              onClick={() => set(i * 100 + (v % 100))}
            >
              {op}
            </Btn>
          ))}
        </div>
      </>
    )
  return <Stepper text={settingText(k, v)} by={(n) => set(cycle(k, v, n))} />
}
function Hotbar({ desk }: { desk: Desk }) {
  const list = desk.shelf(),
    tool = desk.tool
  const tabs = categories.filter((c) => desk.shelf(c.id).length)
  return (
    <div className="cw-bar">
      <nav>
        {tabs.map((c) => (
          <button
            key={c.id}
            type="button"
            className={'is-' + c.id}
            aria-pressed={c.id === desk.cat}
            onClick={() => {
              desk.cat = c.id
              desk.sound?.play('tab')
              desk.touch()
            }}
          >
            {c.name}
            <Key>{c.key}</Key>
          </button>
        ))}
      </nav>
      <div className={'is-' + desk.cat}>
        <button
          type="button"
          className="cw-slot"
          aria-pressed={tool.t === 'hand'}
          data-tip="Hand: carry, wire, inspect"
          onClick={() => desk.drop()}
        >
          <Glyph n="hand" />
          <kbd>Q</kbd>
        </button>
        {list.map((kind, i) => {
          const k = K[kind],
            on = tool.t === 'part' && tool.k === k
          return (
            <button
              key={kind}
              type="button"
              className="cw-slot"
              aria-pressed={on}
              aria-label={def(k).name}
              data-tip={def(k).name}
              onClick={() => desk.choose(k)}
            >
              <PartIcon k={k} v={on ? tool.v : (def(k).start ?? 0)} />
              {i < 9 && <kbd>{i + 1}</kbd>}
            </button>
          )
        })}
      </div>
    </div>
  )
}
function Run({ desk }: { desk: Desk }) {
  const { s, mode } = desk
  const can = mode === 'team' || mode === 'sandbox'
  return (
    <div className="cw-run">
      {mode === 'team' &&
        (s.phase === 'plan' ? (
          <Btn
            tone="primary"
            size="large"
            icon={<Glyph n="play" />}
            k="Enter"
            onClick={() => desk.start()}
            sound="go"
          >
            Start shift
          </Btn>
        ) : (
          <Btn
            size="large"
            icon={<Glyph n="back" />}
            onClick={() => desk.send({ type: 'reset' })}
            sound="back"
          >
            Start over
          </Btn>
        ))}
      {mode === 'rush' && s.phase === 'plan' && (
        <Btn
          tone="primary"
          size="large"
          icon={<Glyph n="play" />}
          k="Enter"
          onClick={() => desk.start()}
          sound="go"
        >
          Open doors
        </Btn>
      )}
      <div className="cw-tools">
        {mode !== 'vs' && (
          <Btn
            on={s.paused}
            icon={<Glyph n={s.paused ? 'play' : 'pause'} />}
            tip={s.paused ? 'Resume (Space)' : 'Pause (Space)'}
            onClick={() => desk.send({ type: 'pause', on: !s.paused })}
          />
        )}
        {can && (
          <Btn
            icon={<Glyph n="step" />}
            disabled={!s.paused}
            tip="One beat (N)"
            onClick={() => desk.send({ type: 'step' })}
          />
        )}
        {can &&
          [1, 2, 4].map((n) => (
            <Btn
              key={n}
              on={s.speed === n}
              tip={'Speed ' + n + 'x'}
              onClick={() => desk.send({ type: 'speed', n })}
            >
              {n}x
            </Btn>
          ))}
        <Btn icon={<Glyph n="undo" />} tip="Undo (Ctrl+Z)" onClick={() => desk.send({ type: 'undo' })} />
        <Btn icon={<Glyph n="redo" />} tip="Redo (Ctrl+Y)" onClick={() => desk.send({ type: 'redo' })} />
        <Btn
          icon={<Glyph n="copy" />}
          on={desk.tool.t === 'copy' || desk.tool.t === 'paste'}
          tip="Copy an area (B)"
          onClick={() => desk.key('KeyB', false)}
        />
      </div>
    </div>
  )
}
function Hints({ desk }: { desk: Desk }) {
  const { hints } = desk.level,
    n = desk.hint
  if (desk.mode !== 'team' || !hints.length) return null
  const next = (by: number) => {
    desk.hint = by
    desk.touch()
  }
  if (!n)
    return (
      <Btn size="small" icon={<Glyph n="bulb" />} onClick={() => next(1)}>
        Hint
      </Btn>
    )
  return (
    <div className="cw-hint" key={n}>
      <small>
        Hint {n} of {hints.length}
      </small>
      <p>
        {hints[n - 1]}
        {n === hints.length && ' The ghost shows one way.'}
      </p>
      <span>
        {n < hints.length && (
          <Btn size="small" onClick={() => next(n + 1)}>
            Tell me more
          </Btn>
        )}
        <Btn size="small" onClick={() => next(0)}>
          Hide
        </Btn>
      </span>
    </div>
  )
}
function RushTop({ desk }: { desk: Desk }) {
  const { s } = desk
  return (
    <div className="cw-rush">
      <div className="cw-score">
        <small>Shift {s.shift}</small>
        <b>{s.score}</b>
        {s.streak > 1 && <em>x{(1 + Math.min(10, s.streak - 1) * 0.1).toFixed(1)}</em>}
      </div>
      <div className="cw-hearts" aria-label={s.hearts + ' missed trucks left'}>
        {Array.from({ length: Math.max(3, s.hearts) }, (_, i) => (
          <span key={i} className={i < s.hearts ? 'is-on' : ''}>
            <Glyph n="heart" />
          </span>
        ))}
      </div>
      <div className={'cw-clock' + (s.phase === 'run' && s.left <= 12 ? ' is-late' : '')}>
        <Glyph n="clock" />
        {s.phase === 'plan' ? 'Doors in ' + s.left : s.left > 0 ? s.left : 'Last trucks'}
      </div>
      {s.have.length > 0 && (
        <div className="cw-have">
          {s.have.map((id: string) => upgrades.find((u) => u.id === id)?.name).join(', ')}
        </div>
      )}
    </div>
  )
}
function DuelTop({ desk }: { desk: Desk }) {
  const { s } = desk
  return (
    <div className="cw-duel">
      {[0, 1].map((t) => (
        <div key={t} className={(t ? 'is-right' : '') + (t === desk.team ? ' is-mine' : '')}>
          <strong>
            {s.crew
              .filter((c: any) => c.team === t)
              .map((c: any) => c.name.slice(0, 12))
              .join(' + ') || 'Nobody'}
          </strong>
          <span>
            {Array.from({ length: s.total }, (_, i) => (
              <i key={i} className={i < s.sides[t].done ? 'is-on' : ''} />
            ))}
          </span>
        </div>
      ))}
      <b>{s.phase === 'plan' ? s.left : 'vs'}</b>
    </div>
  )
}
function Tricks({ desk }: { desk: Desk }) {
  const { s } = desk,
    mine = s.sides[desk.team]
  if (s.phase === 'plan') {
    const ready = s.ready.includes(desk.props.me.id)
    return (
      <Btn
        tone="primary"
        size="large"
        icon={<Glyph n="flag" />}
        k="Enter"
        disabled={ready}
        onClick={() => desk.start()}
        sound="go"
      >
        {ready ? 'Waiting for others' : 'Ready'}
      </Btn>
    )
  }
  if (!mine) return null
  return (
    <div className="cw-tricks">
      <small>
        Tricks left: <b>{mine.charges}</b>
      </small>
      <div>
        {tricks.map((t, n) => (
          <Btn
            key={t.id}
            size="small"
            tip={t.text}
            disabled={!mine.charges}
            onClick={() => desk.send({ type: 'trick', n })}
            sound="laser"
          >
            {t.name}
          </Btn>
        ))}
      </div>
    </div>
  )
}
const emoteNames = ['Wave', 'Love it', 'Ha!', 'Watch out', 'Huh?', 'La la']
export function Overlay({ desk, p }: { desk: Desk; p: GameProps }) {
  const { s, mode } = desk
  const [panel, open] = useState<'levels' | 'layouts' | ''>(''),
    [seen, dismiss] = useState(false)
  useEffect(() => {
    open('')
    dismiss(false)
  }, [s.level, s.phase])
  const level = mode === 'team',
    solo = s.crew.length < 2
  const steps: Step[] = level
    ? [
        {
          keys: '1',
          text: 'Take the belt and drag from the chute to the truck.',
          done: desk.coach.belt || s.level > 0,
        },
        {
          keys: 'Enter',
          text: 'Start the shift and watch it roll.',
          done: desk.coach.start || s.phase !== 'plan',
        },
        {
          keys: 'Q',
          text: 'Empty hand: click a parcel to pick it up, click again to throw.',
          done: desk.coach.grab,
        },
        { text: 'Drag from the yellow plug of a scanner to a machine to wire them.', done: desk.coach.wire },
      ]
    : [
        { text: 'Pick a belt below and drag it across the floor.', done: desk.coach.belt },
        {
          keys: 'Q',
          text: 'Empty hand: click a parcel to pick it up, click again to throw.',
          done: desk.coach.grab,
        },
      ]
  const prompts: [string, string][] =
    desk.tool.t === 'part'
      ? [
          ['R', 'Turn'],
          ...(def(desk.tool.k).flips ? [['F', 'Mirror'] as [string, string]] : []),
          ...(def(desk.tool.k).range ? [['T', 'Setting'] as [string, string]] : []),
          ['R-click', 'Remove'],
          ['Q', 'Hand'],
        ]
      : [
          ['Click', 'Carry, wire'],
          ['R-click', 'Remove'],
          ['Q', 'Pick part'],
          ['B', 'Copy'],
          ['G', 'Emote'],
          ['E', 'Bell'],
        ]
  const over = s.phase === 'over',
    tips = !desk.hint && !['over', 'done', 'pick'].includes(s.phase) && (
      <Coach id={'pulso-' + (level ? 'team' : 'free')} steps={steps} />
    )
  return (
    <Hud skin="pixel" audio={desk.sound}>
      <Slot at="top-left" gap={12}>
        {level && (
          <button type="button" className="cw-title" onClick={() => open('levels')}>
            <b>{s.level + 1}</b>
            <span>
              <strong>{names[s.level]}</strong>
              <small>{desk.level.idea}</small>
            </span>
            <Glyph n="map" />
          </button>
        )}
        {mode === 'rush' && <RushTop desk={desk} />}
        {mode === 'sandbox' && (
          <Btn icon={<Glyph n="save" />} onClick={() => open('layouts')}>
            Layouts
          </Btn>
        )}
        {desk.team !== 0 && tips}
        <Hints key={desk.level.id} desk={desk} />
      </Slot>
      <Slot at="top" row gap={10} className="cw-tickets">
        {mode === 'vs' ? (
          <DuelTop desk={desk} />
        ) : (
          (s.od as Order[]).map((o, i) =>
            o.w.length && !(o.shut && mode === 'rush') ? (
              <Ticket key={i} o={o} n={i} wait={mode === 'rush' ? s.trucks[i] : undefined} />
            ) : null,
          )
        )}
      </Slot>
      <Slot at="top-right" gap={10}>
        {level && <Goals desk={desk} />}
        {desk.team === 0 && tips}
        {s.ask && (
          <div className="cw-ask">
            <p>
              {s.crew.find((c: any) => c.id === s.ask.by)?.name ?? 'Someone'} wants to play {names[s.ask.n]}.
            </p>
            {s.ask.yes.includes(p.me.id) ? (
              <small>Waiting for the others</small>
            ) : (
              <Btn size="small" tone="primary" onClick={() => p.send({ type: 'level', n: s.ask.n })}>
                Sure
              </Btn>
            )}
          </div>
        )}
        {s.paused && <div className="cw-paused">Paused. Building still works.</div>}
      </Slot>
      <Slot at="bottom-left" gap={10}>
        {mode === 'vs' && !over && <Tricks desk={desk} />}
        <Run desk={desk} />
      </Slot>
      <Slot at="bottom" gap={8}>
        {desk.emoting && (
          <div className="cw-emotes">
            {emoteNames.map((name, n) => (
              <Btn key={name} size="small" k={String(n + 1)} onClick={() => desk.emote(n)}>
                {name}
              </Btn>
            ))}
          </div>
        )}
        <Hotbar desk={desk} />
      </Slot>
      <Slot at="bottom-right" gap={10}>
        <Inspector desk={desk} />
        <Prompts list={prompts} />
      </Slot>
      {panel === 'levels' && <Board desk={desk} close={() => open('')} solo={solo} />}
      {panel === 'layouts' && <Layouts desk={desk} close={() => open('')} />}
      {level && s.phase === 'done' && !seen && !panel && (
        <Results desk={desk} close={() => dismiss(true)} levels={() => open('levels')} />
      )}
      {mode === 'rush' && s.phase === 'pick' && <PickUpgrade desk={desk} />}
      {mode === 'rush' && over && <OverRush desk={desk} p={p} />}
      {mode === 'vs' && over && <OverDuel desk={desk} p={p} />}
    </Hud>
  )
}
