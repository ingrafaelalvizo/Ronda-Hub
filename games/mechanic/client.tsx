import { useCallback, useEffect, useReducer, useRef, useState } from 'react'
import type { GameProps } from '../../packages/game-sdk'
import { Stage, type World } from '../common/stage'
import { Coach, Feed, Hud, Key, Prompts, Slot, type FeedItem } from '../common/ui'
import {
  Arrival,
  Belt,
  Closing,
  CrewList,
  Dial,
  Level,
  Manual,
  Report,
  RoleCard,
  Timer,
  Verdict,
  WorkOrder,
  hex,
} from './hud'
import { Play } from './play'
import type { View } from './sim'
import { mounted } from './rules'
import './freestyle.css'
import './style.css'

function Workbench({ g, v }: { g: Play; v: View }) {
  const pins = v.pins,
    index = g.pinIndex,
    current = pins?.[index],
    m = v.mods
  const engine = mounted(g.m ?? v)
  const set = (key: string) => g.w.send({ type: 'custom', key, n: v.n })
  return (
    <div className="cm-bench">
      <div>
        <button aria-pressed={!!pins} onClick={() => g.togglePins()}>
          <kbd>L</kbd> Highlight issues
        </button>
        <button aria-expanded={g.freestyle} onClick={() => g.toggleMods()}>
          <kbd>J</kbd> Freestyle
        </button>
      </div>
      {pins && (
        <button className="cm-readout" onClick={() => g.selectPin()}>
          {current ? (
            <>
              <strong>
                {index + 1} / {pins.length}
              </strong>{' '}
              {current.text}
              {pins.length > 1 && <kbd>N ›</kbd>}
            </>
          ) : (
            '✓ Inspection clear'
          )}
        </button>
      )}
      {g.freestyle && (
        <section>
          <header>
            Custom shop{' '}
            <button aria-label="Close freestyle" onClick={() => g.toggleMods()}>
              ×
            </button>
          </header>
          <div>
            <button
              disabled={!engine}
              aria-pressed={!!engine && m.motor === engine}
              onClick={() => set('motor')}
            >
              {engine && m.motor === engine ? 'Restore stock' : 'Sport motor'}
            </button>
            <button disabled={!engine} onClick={() => set('rev')}>
              Rev engine
            </button>
            {(['wing', 'neon', 'exhaust'] as const).map((k, i) => (
              <button key={k} aria-pressed={m[k]} onClick={() => set(k)}>
                {['Rear wing', 'Underglow', 'Flame pipes'][i]}
              </button>
            ))}
          </div>
          <p>
            {!engine
              ? 'Mount an engine to swap motors.'
              : m.motor
                ? 'Sport motor equipped. Fix faults for a faster drive.'
                : 'Custom parts leave the repair order intact.'}
          </p>
          {m.spill ? (
            <>
              <p className="cm-danger">Fuel spill! Driving will blow up the car.</p>
              <button onClick={() => set('flush')}>Flush spill</button>
            </>
          ) : (
            <>
              <p className="cm-danger">Gas can · Wrong port causes a blast</p>
              <div>
                <button disabled={!engine} onClick={() => set('oil')}>
                  Gas → Oil filler
                </button>
                <button onClick={() => set('cool')}>Gas → Radiator</button>
              </div>
            </>
          )}
        </section>
      )}
    </div>
  )
}
export default function Mechanic(p: GameProps) {
  const game = useRef<Play>(null),
    [, draw] = useReducer((n: number) => n + 1, 0),
    [world, setWorld] = useState<World>(),
    marks = useRef<HTMLDivElement>(null),
    aim = useRef<HTMLDivElement>(null)
  const build = useCallback((w: World) => {
    const g = new Play(w)
    game.current = g
    g.onUi = draw
    setWorld(w)
    // Labels follow things in the scene, so they move outside of React.
    g.onPaint = () => {
      const needle = aim.current?.querySelector<SVGGElement>('[data-needle]')
      if (needle) needle.style.transform = `rotate(${Math.min(156, g.dial.value) * 1.8 - 135}deg)`
      for (const el of marks.current?.children ?? []) {
        const { dataset, style } = el as HTMLElement,
          at =
            dataset.pin !== undefined
              ? undefined
              : dataset.ping
                ? g.pings.find((q) => String(q.id) === dataset.ping)?.pos
                : g.mark?.pos,
          s = dataset.pin !== undefined ? g.pinPosition(Number(dataset.pin)) : at && g.project(at)
        style.opacity = s ? '1' : '0'
        if (s) {
          const x = Math.max(2, Math.min(98, s.x))
          style.left = x + '%'
          style.setProperty('--dx', `${x < 16 ? (x - 2) * -3.57 : x > 84 ? -50 - (x - 84) * 3.57 : -50}%`)
          style.top = Math.max(12, Math.min(86, s.y)) + '%'
        }
      }
    }
    return g.frame
  }, [])
  const { subscribe } = p
  useEffect(() => subscribe((e) => game.current?.event(e)), [subscribe])
  const v = p.state as View,
    me = v.crew?.[p.me.id],
    g = game.current
  if (!me) return <Stage p={p} build={build} />
  const work = v.phase === 'work',
    solo = Object.keys(v.crew).length === 1,
    toast = g && g.now - g.toast.t < 2.4 ? g.toast : undefined,
    t = g?.target,
    grip = g?.grip,
    feed: FeedItem[] = v.notes.slice(-3).map((n) => ({ id: n.n, text: n.text, tone: n.tone }))
  const act = !t ? '' : t.id.startsWith('s:') ? 'Release or click to fit' : t.verb
  return (
    <div className="cm">
      <Stage p={p} build={build} />
      <Hud skin="paper" audio={world?.audio} accent="#d9482b">
        {work && (
          <>
            <Slot at="top-left">
              <WorkOrder v={v} page={g?.scanPage} />
              {g && <Workbench g={g} v={v} />}
              {!g?.freestyle && <Feed list={feed} />}
            </Slot>
            <Slot at="top">
              <Timer v={v} />
            </Slot>
            <Slot at="top-right">
              <CrewList v={v} me={p.me.id} />
              {g?.manual && v.read && <Manual v={v} />}
            </Slot>
            <Slot at="bottom-left">
              {!g?.freestyle && !me.held && !me.lead && <RoleCard c={me} />}
              <Belt v={v} c={g?.m?.crew[p.me.id] ?? me} play={g ?? undefined} />
            </Slot>
            <Slot at="bottom-right">
              {!g?.manual && !me.held && !me.lead && (
                <Coach
                  id="mechanic"
                  steps={[
                    { text: 'Walk around the car.', keys: 'W A S D', done: !!g?.did.has('walk') },
                    {
                      text: 'Take the ratchet from the red cart.',
                      keys: 'LMB',
                      done: !!g?.did.has('tool') || !me.verbs.includes('turn'),
                    },
                    {
                      text: 'Hold on a bolt and draw circles. Going left loosens, going right tightens.',
                      keys: 'LMB',
                      done: !!g?.did.has('bolt') || !me.verbs.includes('turn'),
                    },
                    {
                      text: 'Click a part to take it. Aim at its place and click to fit it.',
                      keys: 'LMB',
                      done: !!g?.did.has('fit') || !me.verbs.some((q) => q === 'heavy' || q === 'light'),
                    },
                  ]}
                />
              )}
              <Prompts
                list={[
                  ['LMB', 'Grab, hold to use'],
                  ['Q', 'Put down'],
                  ['RMB', me.held === 'brush' ? 'Color' : 'Turn part'],
                  ['1 2 3', 'Belt'],
                  ['G', 'Find props'],
                  ...(v.read ? ([['E', 'Manual']] as [string, string][]) : []),
                  ...(me.verbs.includes('xray') ? ([['F', 'X-ray']] as [string, string][]) : []),
                  ['C', 'Crouch'],
                  ...(solo ? [] : ([['T', 'Point']] as [string, string][])),
                ]}
              />
            </Slot>
            <div
              className={'cm-aim' + (t ? ' is-on' : '') + (grip ? ' is-held' : '') + (t?.why ? ' is-no' : '')}
              ref={aim}
            >
              <i />
              {t && !grip && t.id !== 'paint' && (
                <p>
                  <b>{t.name}</b>
                  <span>{t.why ?? act}</span>
                </p>
              )}
              {toast && <strong className={toast.bad ? '' : 'is-good'}>{toast.text}</strong>}
              {g?.dial.on && <Dial play={g} />}
              {g?.gauge.on && <Level play={g} />}
            </div>
            <div className="cm-marks" ref={marks} aria-hidden>
              {v.pins?.map((pin, i) => (
                <i
                  key={i}
                  data-pin={i}
                  className={'cm-beacon' + (i === g?.pinIndex ? ' selected' : '')}
                  title={pin.text}
                >
                  {i + 1}
                </i>
              ))}
              {g?.mark && !v.pins?.length && (
                <span className="cm-hint">
                  <i />
                  {g.mark.text}
                </span>
              )}
              {g?.pings
                .filter((q) => g.now - q.t < 5)
                .map((q) => (
                  <span key={q.id} data-ping={q.id} className="cm-ping" style={{ background: hex(q.color) }}>
                    <b>{q.name}</b> {q.text}
                  </span>
                ))}
            </div>
          </>
        )}
        {v.phase === 'intro' && (
          <Slot at="bottom-left">
            <Arrival v={v} me={me} />
          </Slot>
        )}
        {v.phase === 'drive' && g && <Verdict play={g} />}
        {(v.phase === 'intro' || v.phase === 'drive') && (
          <Slot at="bottom-right">
            <span className="cm-skip">
              <Key>Space</Key> Skip
            </span>
          </Slot>
        )}
        {v.phase === 'report' && (
          <Slot at="right">
            <Report v={v} me={me} send={p.send} />
          </Slot>
        )}
        {v.phase === 'end' && (
          <Slot at="center">
            <Closing v={v} me={me} send={p.send} />
          </Slot>
        )}
      </Hud>
    </div>
  )
}
