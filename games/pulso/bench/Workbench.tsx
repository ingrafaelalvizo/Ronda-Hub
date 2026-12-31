import { useEffect, useState, useRef, type CSSProperties } from 'react'
import {
  ArrowRight,
  BookOpen,
  Check,
  CircuitBoard,
  Copy,
  Download,
  FolderOpen,
  Flag,
  Heart,
  Pause,
  Play,
  Redo2,
  RotateCcw,
  Save,
  Search,
  SkipForward,
  Trash2,
  Undo2,
  Upload,
  X,
} from 'lucide-react'
import type { GameProps } from '../../../packages/game-sdk'
import { Sound } from '../../common/audio'
import { catalog, type Part, type World } from './engine'
import { projects } from './projects'
import { titles, available } from './choices'
import { colors, type BenchView, type BenchAction } from './types'
import { Station } from './station'
import { Canvas, type Send } from './Canvas'
import { Assembly } from './Assembly'
import { PartArt, pigment } from './parts'
import { TestBay } from './TestBay'
import { FieldTest } from './field/FieldTest'
import { isMachine } from './field/machines'
import { tasks } from './field/course'
import './workshop.css'

function drawers(world: World) {
  return Object.entries(catalog).filter(([, s]) => world === 'sci' || !s.sci)
}
function Tools({ world, tool, choose }: { world: World; tool?: string; choose: (k: string) => void }) {
  const [search, filter] = useState(''),
    [group, show] = useState('All')
  const items = drawers(world)
  const filtered = items.filter(
    ([, s]) =>
      (group === 'All' || s.group === group) && s.label.toLowerCase().includes(search.trim().toLowerCase()),
  )
  return (
    <aside className="wb-tools">
      <div className="wb-headline">
        <b>Parts drawer</b>
        <span>{items.length}</span>
      </div>
      <label>
        <Search />
        <input
          aria-label="Find a part"
          placeholder="Find a part"
          value={search}
          onChange={(e) => {
            filter(e.target.value)
            show('All')
          }}
        />
      </label>
      <select aria-label="Part family" value={group} onChange={(e) => show(e.target.value)}>
        {['All', ...new Set(items.map(([, s]) => s.group))].map((g) => (
          <option key={g} value={g}>
            {g === 'All' ? 'All parts' : g}
          </option>
        ))}
      </select>
      <div className="wb-catalog">
        {filtered.map(([kind, spec]) => (
          <button
            key={kind}
            style={{ '--accent': pigment[spec.group] } as CSSProperties}
            aria-pressed={tool === kind}
            title={spec.info}
            onClick={() => choose(kind)}
          >
            <PartArt kind={kind} />
            {spec.label}
          </button>
        ))}
        {!filtered.length && <small>No matching parts</small>}
      </div>
      <small>Click to place · Shift to repeat</small>
    </aside>
  )
}

function download(s: BenchView) {
  const a = document.createElement('a')
  const url = URL.createObjectURL(
    new Blob([JSON.stringify({ name: s.name, board: s.board, project: s.project })], {
      type: 'application/json',
    }),
  )
  a.href = url
  a.download = s.name.replace(/[^a-zA-Z0-9 -]/g, '') + '.json'
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1500)
}
type Panel = 'library' | 'projects' | 'help' | 'results' | 'finish' | 'reveal'
function Sheet({
  s,
  ui,
  mode,
  send,
  close,
  readonly,
}: {
  s: BenchView
  ui: GameProps
  mode: Panel
  send: Send
  close: () => void
  readonly: boolean
}) {
  const [name, rename] = useState(s.name),
    [append, merge] = useState(false),
    [seed, select] = useState('kit')
  const [confirm, ask] = useState<number>()
  const upload = useRef<HTMLInputElement>(null)
  const input = async (file?: File) => {
    if (!file) return
    try {
      if (file.size > 150000) throw new Error()
      send({ type: 'import', data: JSON.parse(await file.text()), append })
      close()
    } catch {
      ui.notify('Choose a Circuit Works blueprint file.')
    }
  }
  const label = {
    library: 'Blueprints',
    projects: 'Projects',
    help: 'Quick guide',
    finish: 'Finish workshop?',
    reveal: 'Reveal all builds?',
    results: 'Close the vote?',
  }[mode]
  return (
    <div
      className="wb-shade"
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) close()
      }}
    >
      <section role="dialog" aria-label={label} className="wb-sheet">
        <div className="wb-headline">
          <h2>{label}</h2>
          <button onClick={close} aria-label="Close panel">
            <X />
          </button>
        </div>
        {mode === 'library' ? (
          <>
            {!readonly && (
              <form
                onSubmit={(e) => {
                  e.preventDefault()
                  send({ type: 'name', name })
                }}
              >
                <input
                  aria-label="Invention name"
                  maxLength={32}
                  value={name}
                  onChange={(e) => rename(e.target.value)}
                />
                <button type="submit">Rename</button>
              </form>
            )}
            <div className="wb-line">
              <button onClick={() => download({ ...s, name })}>
                <Download />
                Export file
              </button>
              {!readonly && (
                <>
                  <button onClick={() => upload.current?.click()}>
                    <Upload />
                    Import file
                  </button>
                  <input
                    type="file"
                    accept=".json"
                    ref={upload}
                    hidden
                    onChange={(e) => void input(e.target.files?.[0])}
                  />
                  <label>
                    <input type="checkbox" checked={append} onChange={(e) => merge(e.target.checked)} />
                    Insert as a module
                  </label>
                </>
              )}
            </div>
            {s.slots.length > 0 && !readonly ? (
              <>
                <small>
                  Host library · Save before leaving. Insert a design to reuse its parts and wiring.
                </small>
                <div className="wb-slots">
                  {s.slots.map((v, i) => (
                    <div key={i}>
                      <span>
                        {i + 1}. {v || 'Empty slot'}
                      </span>
                      {v && (
                        <button
                          onClick={() => {
                            send({ type: append ? 'insert' : 'open', slot: i })
                            close()
                          }}
                        >
                          {append ? 'Insert' : 'Open'}
                        </button>
                      )}
                      <button
                        onClick={() => {
                          if (v && confirm !== i) return ask(i)
                          if (name !== s.name) send({ type: 'name', name })
                          send({ type: 'save', slot: i })
                          close()
                        }}
                      >
                        <Save />
                        {v && confirm === i ? 'Overwrite?' : 'Save'}
                      </button>
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <small>Export a blueprint to keep your own copy and bring it to another bench.</small>
            )}
          </>
        ) : mode === 'projects' ? (
          <>
            <div className="wb-line">
              {[
                ['kit', 'Guided kit'],
                ['demo', 'Working example'],
                ['blank', 'From scratch'],
              ].map(([k, v]) => (
                <button aria-pressed={seed === k} key={k} onClick={() => select(k)}>
                  {v}
                </button>
              ))}
            </div>
            <small>
              Opens on {s.versus ? 'your private' : 'the shared'} bench. Undo brings back the previous design.
            </small>
            <div className="wb-projects">
              {Object.keys(titles)
                .filter((k) => available(k, s.world))
                .map((k) => (
                  <button
                    key={k}
                    onClick={() => {
                      send({ type: 'project', key: k, seed })
                      close()
                    }}
                  >
                    <b>{titles[k]}</b>
                    <span>{projects[k]?.brief ?? 'Start with a clean mat and combine any parts.'}</span>
                  </button>
                ))}
            </div>
          </>
        ) : mode === 'help' ? (
          <>
            <h3>Assemble in 3D</h3>
            <p>
              Place a plate or car, then click its deck to attach a battery, motor or control. Drag the base
              to carry everything. Press R to turn a part. Drag the mat to orbit, right drag to pan.
            </p>
            <p>
              Select a part and choose an output arrow below the model. Pick a second part and click a lit
              input. Click a connected input to unplug it. Click switches to operate them.
            </p>
            <h3>Field test</h3>
            <p>
              Use Field test on a powered machine to try a copy on its own course. Select a chassis if you
              built several. Test controls take over ignition and idle drive dials. Other throttle settings
              cap power. Mounted parts change mass and balance. Separate overlapping parts, add a powered fan
              to manage heat or fit support beams to take bigger hits.
            </p>
            <h3>Wiring view</h3>
            <p>
              Pick a part and click the mat. Drag its frame to move it. Select one socket on the right, then a
              matching color on the left. Click an input with the right mouse button to unplug it.
            </p>
            <p>
              Orange carries power, yellow carries signals and violet carries motor power. Blue and green
              carry camera feeds and the local network. The return path is shared. Logic chips use a built-in
              supply.
            </p>
            <h3>Make it move</h3>
            <p>
              Press Space to run. Click a switch, sensor or push button to operate it. Select a part to tune
              its values. The test bay follows a connected instrument or vehicle. This is a simplified
              simulation.
            </p>
            <p>
              Drag the mat to pan, scroll to zoom, F to fit, Del to remove and Ctrl + Z to undo. Use
              Blueprints to keep or combine designs.
            </p>
            <button className="wb-primary" onClick={close}>
              Got it
            </button>
          </>
        ) : (
          <>
            <p>
              {mode === 'finish'
                ? 'Save or export any designs you want to keep before leaving.'
                : mode === 'reveal'
                  ? 'Everyone stops editing and can test the inventions and vote.'
                  : 'Count the votes already cast and show the results.'}
            </p>
            <button
              className="wb-primary"
              onClick={() => {
                send({ type: mode })
                close()
              }}
            >
              Confirm
            </button>
          </>
        )}
      </section>
    </div>
  )
}

function Detail({
  s,
  n,
  send,
  readOnly,
  testing,
}: {
  s: BenchView
  n: Part
  send: Send
  readOnly: boolean
  testing: boolean
}) {
  const spec = catalog[n.kind],
    r = s.readings[n.id],
    knob = spec.knob
  const [v, change] = useState(n.value)
  useEffect(() => change(n.value), [n.value])
  return (
    <div className="wb-detail">
      <div className="wb-headline">
        <b>{spec.label}</b>
        <small>#{n.id}</small>
      </div>
      <p>{spec.info}</p>
      {r?.warn && <p className="wb-warn">{r.warn}</p>}
      {knob && (
        <label>
          <span className="wb-headline">
            {knob[0]}
            <b>
              {v} {knob[4]}
            </b>
          </span>
          <input
            type="range"
            min={knob[1]}
            max={knob[2]}
            step={knob[3]}
            value={v}
            disabled={readOnly}
            onChange={(e) => {
              change(+e.target.value)
              send({ type: 'value', id: n.id, value: +e.target.value })
            }}
          />
        </label>
      )}
      {spec.toggle && (
        <button disabled={readOnly} aria-pressed={n.on} onClick={() => send({ type: 'flip', id: n.id })}>
          {spec.toggle} {n.kind === 'button' ? '' : n.on ? '· On' : '· Off'}
        </button>
      )}
      {r &&
        spec.outputs.map((key, i) => (
          <div className="wb-headline" key={key}>
            <small>{key}</small>
            <code>{Number((r.out[i] ?? 0).toFixed(3))}</code>
          </div>
        ))}
      {!readOnly && !testing && (
        <div className="wb-line">
          <button onClick={() => send({ type: 'copy', id: n.id })}>
            <Copy />
            Copy
          </button>
          <button onClick={() => send({ type: 'remove', id: n.id })}>
            <Trash2 />
            Remove
          </button>
        </div>
      )}
    </div>
  )
}

function showTime(until: number, now: number) {
  const v = Math.max(0, Math.ceil((until - now) / 1000))
  return Math.floor(v / 60) + ':' + String(v % 60).padStart(2, '0')
}

export function Workbench(p: GameProps) {
  const [assembly, make3d] = useState(true)
  const live = p.state as BenchView
  const [chosen, select] = useState<number>(),
    [tool, choose] = useState<string>(),
    [fit, reframe] = useState(0)
  const [panel, open] = useState<Panel>(),
    [audio] = useState(() => new Sound())
  const [trial, tryOut] = useState<Station>(),
    [, render] = useState(0)
  const showing = live.phase === 'exhibit' || live.phase === 'results'
  const station = showing ? trial : undefined
  const s = station
    ? {
        ...live,
        ...station.plan,
        readings: station.readings,
        elapsed: station.elapsed,
        running: station.running,
        passed: station.passed,
        hint: undefined,
      }
    : live
  const mine = s.makers.find((m) => m.id === p.me.id),
    host = s.owner === p.me.id
  const readonly = s.phase !== 'build' || !!mine?.ready
  const locked = readonly && !station
  const n = s.board.parts.find((q) => q.id === chosen)
  const project = projects[s.project]
  const tip = s.hint
  const others = s.makers.filter((m) => m.online)
  const last = useRef(false)
  function focus(id?: number) {
    select(id)
    choose(undefined)
  }
  function send(a: BenchAction) {
    if (p.paused) return
    if (station && ['flip', 'value', 'run', 'step', 'reset'].includes(a.type)) {
      if (a.type === 'run') station.running = !station.running
      else if (a.type === 'reset') {
        station.running = false
        station.reset()
      } else if (a.type === 'step') {
        station.running = false
        station.step()
      } else station.edit(p.me.id, a)
      render((i) => i + 1)
    } else p.send({ ...a, epoch: s.epoch })
    if (a.type === 'cursor') return
    if (a.type === 'look') tryOut(undefined)
    if (a.type === 'remove') focus()
    audio.play(
      a.type === 'wire'
        ? 'snap'
        : a.type === 'place'
          ? 'place'
          : a.type === 'remove'
            ? 'remove'
            : a.type === 'vote'
              ? 'star'
              : 'click',
    )
  }
  useEffect(() => {
    if (!trial) return
    const timer = setInterval(() => {
      if (!p.paused && trial.running) {
        trial.step()
        render((i) => i + 1)
      }
    }, 1000 / 30)
    return () => clearInterval(timer)
  }, [trial, p.paused])
  useEffect(() => {
    focus()
    open(undefined)
    tryOut(undefined)
  }, [s.epoch, s.viewing, s.phase])
  useEffect(() => {
    const stop = p.subscribe((e) => {
      if (e?.type === 'note') p.notify(e.text)
    })
    const wake = () => audio.unlock()
    window.addEventListener('keydown', wake)
    window.addEventListener('pointerdown', wake)
    return () => {
      stop()
      window.removeEventListener('keydown', wake)
      window.removeEventListener('pointerdown', wake)
      audio.close()
    }
  }, [audio, p.notify, p.subscribe])
  useEffect(() => {
    audio.volume(p.volume)
    if (s.passed && !last.current) audio.play('success')
    last.current = s.passed
    const siren = live.field
      ? undefined
      : s.board.parts.find((q) => q.kind === 'siren' && s.readings[q.id]?.active)
    const motor = live.field
      ? undefined
      : s.board.parts.find((q) => q.kind === 'motor' && s.readings[q.id]?.active)
    audio.loop('spin', 'engine', {
      freq: 50 + Math.abs((motor && s.readings[motor.id]?.scene?.rpm) || 0) / 50,
      gain: motor && s.running && !p.paused ? 0.18 : 0,
    })
    audio.loop('alert', 'engine', {
      freq: (siren?.value ?? 200) + (Math.round(s.elapsed * 4) % 2 ? 0 : 60),
      gain: siren && s.running && !p.paused ? 0.13 : 0,
    })
  }, [s, p.volume, p.paused, audio])
  useEffect(() => {
    if (live.field) return
    const key = (e: KeyboardEvent) => {
      if (p.paused || e.repeat) return
      if (e.key === 'Escape') {
        open(undefined)
        focus()
        return
      }
      if (panel || (e.target as Element)?.closest?.('input,select,textarea')) return
      if (e.code === 'KeyF' && !e.ctrlKey) reframe((i) => i + 1)
      else if (locked) return
      else if (e.code === 'Space') send({ type: 'run' })
      else if (e.code === 'Delete' && n && !station) send({ type: 'remove', id: n.id })
      else if ((e.metaKey || e.ctrlKey) && e.code === 'KeyZ' && !station)
        send({ type: e.shiftKey ? 'redo' : 'undo' })
      else return
      e.preventDefault()
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  })
  if (live.field) return <FieldTest v={live.field} p={p} audio={audio} />
  const machine = n && isMachine(n.kind) ? n : s.board.parts.find((q) => isMachine(q.kind))
  const named = (id: number) => catalog[s.board.parts.find((q) => q.id === id)!.kind].label
  const best = Math.max(...s.makers.map((m) => m.total))
  const leaders = s.makers.filter((m) => m.total === best)
  const drawing = {
    p,
    s,
    send,
    tool,
    cancel: () => choose(undefined),
    selected: chosen,
    pick: focus,
    fit,
    tip: showing ? undefined : tip,
    readonly: readonly || !!panel,
    trial: !!station,
  }
  return (
    <main className={'wb' + (p.reducedMotion ? ' wb-calm' : '')}>
      <header className="wb-toolbar">
        <div className="wb-logo">
          <CircuitBoard />
          <div>
            <b>{s.name}</b>
            <small>
              {s.world === 'sci' ? 'Sci-fi' : 'Real world'} ·{' '}
              {showing ? 'Showcase' : s.versus ? 'Private bench' : others.length > 1 ? 'Co-op' : 'Workshop'}
            </small>
          </div>
        </div>
        {!readonly && (
          <>
            <button onClick={() => open('projects')}>
              <BookOpen />
              Projects
            </button>
            <button aria-label="Undo" disabled={!s.undo} onClick={() => send({ type: 'undo' })}>
              <Undo2 />
            </button>
            <button aria-label="Redo" disabled={!s.redo} onClick={() => send({ type: 'redo' })}>
              <Redo2 />
            </button>
          </>
        )}
        {!showing && (
          <button onClick={() => open('library')}>
            <FolderOpen />
            Blueprints
          </button>
        )}
        <div className="wb-testButtons">
          {!locked && (
            <>
              <button
                className="wb-primary"
                aria-label={s.running ? 'Pause simulation' : 'Run simulation'}
                onClick={() => send({ type: 'run' })}
              >
                {s.running ? <Pause /> : <Play />}
                {s.running ? 'Pause' : 'Run'}
              </button>
              <button title="Step 1/30 second" aria-label="Step" onClick={() => send({ type: 'step' })}>
                <SkipForward />
              </button>
              <button
                title="Reset simulation"
                aria-label="Reset simulation"
                onClick={() => send({ type: 'reset' })}
              >
                <RotateCcw />
              </button>
            </>
          )}
          {showing && (
            <button
              className="wb-gold"
              onClick={() => {
                if (trial) return tryOut(undefined)
                const local = new Station(
                  structuredClone({ name: s.name, project: s.project, board: s.board }),
                  s.world,
                )
                local.running = true
                tryOut(local)
              }}
            >
              {trial ? 'Exit test' : 'Test a copy'}
            </button>
          )}
        </div>
        {s.until > 0 && <b>{showTime(s.until, p.now())}</b>}
        {s.versus && !showing && (
          <button className="wb-gold" onClick={() => send({ type: 'ready' })}>
            {mine?.ready ? 'Keep editing' : 'Ready'} · {others.filter((m) => m.ready).length}/{others.length}
          </button>
        )}
        {s.phase === 'review' && host && (
          <button className="wb-gold" onClick={() => send({ type: 'continue' })}>
            Keep building
          </button>
        )}
        {host && (!s.versus || s.phase === 'results') && (
          <button onClick={() => open('finish')}>Finish</button>
        )}
        <button onClick={() => open('help')} aria-label="Workshop help">
          ?
        </button>
      </header>
      <div className="wb-studio">
        {showing ? (
          <aside className="wb-showcase">
            <h3>{s.phase === 'results' ? 'Gallery results' : 'Pick a favorite'}</h3>
            <p>
              {s.phase === 'results'
                ? leaders.length > 1
                  ? 'Tied for first · ' + leaders.map((m) => m.name).join(' & ')
                  : leaders[0]?.name + ' wins the vote!'
                : 'Test a private copy of any invention. All entries are eligible.'}
            </p>
            {s.makers.map((m) => (
              <button
                key={m.id}
                aria-pressed={m.id === s.viewing}
                onClick={() => send({ type: 'look', player: m.id })}
              >
                <b>{m.title}</b>
                <small>
                  {m.name} {m.id === p.me.id ? '· You' : ''}
                </small>
                {s.phase === 'results' && (
                  <span>
                    {best > 0 && m.total === best ? '★ ' : ''}
                    {m.total} {m.total === 1 ? 'vote' : 'votes'}
                  </span>
                )}
              </button>
            ))}
            {s.phase === 'exhibit' && (
              <>
                <button className="wb-gold" onClick={() => send({ type: 'vote', player: s.viewing })}>
                  <Heart />
                  {s.votesFor === s.viewing ? 'Voted' : 'Vote for this'}
                </button>
                <small>
                  {others.filter((m) => m.voted).length} / {others.length} voted
                </small>
                {host && others.some((m) => m.voted) && (
                  <button onClick={() => open('results')}>Close vote</button>
                )}
              </>
            )}
          </aside>
        ) : (
          <Tools
            world={s.world}
            tool={tool}
            choose={(k) => {
              if (!readonly) {
                select(undefined)
                choose(k === tool ? undefined : k)
              }
            }}
          />
        )}
        <div className="wb-viewer">
          <div className="wb-modes">
            <button aria-pressed={assembly} onClick={() => make3d(true)}>
              3D assembly
            </button>
            <button aria-pressed={!assembly} onClick={() => make3d(false)}>
              Wiring
            </button>
          </div>
          {assembly ? (
            <Assembly
              {...drawing}
              fallback={() => {
                make3d(false)
                p.notify('WebGL unavailable. Wiring view is open.')
              }}
            />
          ) : (
            <Canvas {...drawing} />
          )}
        </div>
        <aside className="wb-right">
          {machine && isMachine(machine.kind) && !readonly && (
            <>
              <button
                className="wb-gold"
                onClick={() => send({ type: 'drive', id: machine.id })}
                title="Test controls take over ignition and idle dials. Other dial settings cap drive power."
              >
                <Flag />
                Field test · {catalog[machine.kind].label}
              </button>
              <small>{tasks[machine.kind]}</small>
            </>
          )}
          <TestBay s={s} part={n} />
          {n ? (
            <>
              <button className="wb-projectBack" onClick={() => focus()}>
                ← Project guide
              </button>
              <Detail s={s} n={n} key={n.id} send={send} readOnly={locked} testing={!!station} />
            </>
          ) : (
            <>
              <div className="wb-headline">
                <b>{s.passed ? 'Test passed' : (project?.name ?? 'Free build')}</b>
                {s.passed && <Check />}
              </div>
              <p>
                {project?.brief ??
                  'Mix parts, connect matching sockets and try the result. Save modules under Blueprints.'}
              </p>
              {tip && !showing && !s.passed && (
                <div className="wb-route">
                  <b>Next cable</b>
                  <span>
                    {named(tip.from)} ·{' '}
                    {catalog[s.board.parts.find((p) => p.id === tip.from)!.kind].outputs[tip.out]}
                  </span>
                  <span>
                    <ArrowRight />
                    {named(tip.to)} ·{' '}
                    {catalog[s.board.parts.find((p) => p.id === tip.to)!.kind].inputs[tip.input]}
                  </span>
                  <button disabled={readonly} onClick={() => send({ type: 'wire', wire: tip })}>
                    Connect this pair
                  </button>
                </div>
              )}
              {project && (
                <ol>
                  {project.steps.map((t) => (
                    <li key={t}>{t}</li>
                  ))}
                </ol>
              )}
              {!project && <button onClick={() => open('help')}>Wiring guide</button>}
            </>
          )}
        </aside>
      </div>
      <footer className="wb-foot">
        <span>
          <i className={s.running ? 'on' : ''} />
          {s.running ? 'Live' : 'Paused'} · {s.elapsed.toFixed(1)} s
        </span>
        <span>
          {s.board.parts.length} parts · {s.board.wires.length} cables
        </span>
        <span>
          {showing
            ? station
              ? 'Testing locally'
              : 'Live exhibit'
            : mine?.ready
              ? 'Waiting for friends'
              : s.phase === 'review'
                ? 'Time is up'
                : tip
                  ? 'Join the highlighted sockets'
                  : s.passed
                    ? '✓ Test passed'
                    : assembly
                      ? 'R to rotate · Scroll to zoom · F to fit'
                      : 'Drag mat to pan · Scroll to zoom · F to fit'}
        </span>
        {s.versus && !showing && host && others.length >= 2 ? (
          <button onClick={() => open('reveal')}>Reveal now</button>
        ) : (
          <span>
            {others.map((m) => (
              <i key={m.id} title={m.name} style={{ background: colors[m.tint] }} />
            ))}
            {others.length} {others.length === 1 ? 'maker' : 'makers'}
          </span>
        )}
      </footer>
      {panel && (
        <Sheet mode={panel} s={s} ui={p} send={send} close={() => open(undefined)} readonly={readonly} />
      )}
    </main>
  )
}
