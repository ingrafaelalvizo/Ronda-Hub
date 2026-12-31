import { useEffect, useState } from 'react'
import {
  Eraser,
  Undo2,
  Redo2,
  Trash2,
  Send,
  ZoomIn,
  ZoomOut,
  Hand,
  Grid3X3,
  FlipHorizontal2,
  Pipette,
  PaintBucket,
  RectangleHorizontal,
  Circle,
  Minus,
  Layers,
  MoveHorizontal,
  MoveVertical,
  RotateCw,
  Dices,
} from 'lucide-react'
import type { GameProps } from '../../packages/game-sdk'
import { colors } from '../arts/ink'
import { tools, type Stroke, type Tool, type InkState } from './model'
import { challenges, prompts } from './prompts'
import Sketch, { Drawing } from './Sketch'
import { useDesk } from './audio'
export type Props = GameProps & { s: InkState; time: number }
export function Blob({ happy = false, worried = false }: { happy?: boolean; worried?: boolean }) {
  return (
    <svg
      className="ti-blob"
      viewBox="0 0 134 114"
      aria-hidden="true"
      stroke="#282644"
      strokeWidth="4"
      strokeLinecap="round"
    >
      <ellipse cx="69" cy="102" rx="47" ry="6" opacity=".26" />
      <path
        fill="#272641"
        d="M26 78Q10 52 42 34Q50 23 48 7Q65 22 62 32Q91 21 101 44Q116 50 107 71Q127 79 116 92Q107 99 82 94Q64 111 47 96Q20 101 14 94Q5 81 26 78Z"
      />
      <path fill="none" stroke="#7574ac" d="M32 55Q33 43 47 42M37 63l2 -2" />
      <g className="ti-blink" stroke="#fffaf0" strokeWidth="6">
        <path d="M54 57v8M86 57v8" />
      </g>
      <path
        stroke="#fff"
        d={worried ? 'M60 80q9 -13 19 0' : happy ? 'M57 73Q69 103 82 73Z' : 'M61 74q8 9 16 0'}
        fill={happy ? '#ef7663' : 'none'}
      />
      <path stroke="#fd9288" strokeWidth="7" d="M38 73h9M94 73h9" />
      <path d="M94 21L112 6L122 28L108 38Z" fill="#ffcf55" />
    </svg>
  )
}
type Pen = Tool | 'Picker' | 'Pan'
const choices = ['Animals', 'Food', 'Magic', 'Anything']
const ideas = [
  /cat|bear|turtle|octopus|frog|rabbit|duck|goat|penguins|whale|cow/i,
  /pudding|taco|pizza|strawberry|soup|milk|pancake|coffee|cheese/i,
  /witch|ghost|dragon|vampire|moon|star|planet|shadow|sun/i,
  /./,
]
const extras = [PaintBucket, Minus, RectangleHorizontal, Circle, Eraser, Pipette, Hand]
const labels: Pen[] = ['Fill', 'Line', 'Box', 'Oval', 'Eraser', 'Picker', 'Pan']
function transform(lines: Stroke[], layer: number, action: string) {
  return lines.map((s) => {
    if ((s.layer ?? 0) !== layer) return s
    const points: number[] = []
    for (let i = 0; i < s.points.length; i += 2) {
      const x = s.points[i],
        y = s.points[i + 1]
      if (action === 'rotate')
        points.push(
          Math.round(500 - (y - 500) * 0.625),
          Math.min(1000, Math.max(0, Math.round(500 + (x - 500) * 1.6))),
        )
      else points.push(action === 'flip' ? 1000 - x : x, action === 'vertical' ? 1000 - y : y)
    }
    return { ...s, points }
  })
}
export default function Work(p: Props) {
  const { s, me, send, notify, paused, time } = p,
    task = s.task!,
    draw = task.draw
  const { tone, scratch } = useDesk(p)
  const speed = p.options.mode === 1,
    creature = p.options.mode === 2,
    copy = p.options.mode === 3
  const [text, write] = useState(task.draft?.text ?? '')
  const [lines, put] = useState<Stroke[]>(task.draft?.strokes ?? [])
  const [undo, back] = useState<Stroke[][]>([]),
    [redo, forward] = useState<Stroke[][]>([])
  const [color, ink] = useState(task.challenge === 1 ? '#4f82ec' : colors[0]),
    [width, pen] = useState(9)
  const [tool, pick] = useState<Pen>('Ink'),
    [layer, setLayer] = useState(0)
  const [mirror, reflect] = useState(false),
    [grid, show] = useState(false),
    [zoom, scale] = useState(1)
  const [category, select] = useState(3),
    [idea, swap] = useState(task.suggestion)
  const done = s.ready.includes(me.id)
  const studying = copy && time < s.start + 5500
  const live = speed && draw
  function update(t: string, next: Stroke[], history = true) {
    if (paused || done) return
    if (
      next.length > (task.challenge === 0 ? 3 : 120) ||
      JSON.stringify(next).length > 56000 ||
      next.filter((s) => s.tool === 'Fill').length > 8
    ) {
      notify('Page full. Undo a stroke to keep drawing.')
      return
    }
    if (history && draw) {
      back([...undo.slice(-39), lines])
      forward([])
    }
    write(t)
    put(next)
    send({ type: 'draft', round: s.round, text: t, strokes: next })
  }
  function submit() {
    if (paused || done || !(draw ? lines.length : text.trim()) || studying) return
    tone(430)
    send({ type: 'send', round: s.round, strokes: lines, text })
    if (speed && !draw) write('')
  }
  function step(right = false) {
    const from = right ? redo : undo
    if (!from.length) return
    back(right ? [...undo, lines] : undo.slice(0, -1))
    forward(right ? redo.slice(0, -1) : [...redo, lines])
    update('', from.at(-1)!, false)
    tone(right ? 500 : 345)
  }
  function choose(c: string) {
    if (task.challenge === 1 && c !== '#4f82ec') return
    ink(c)
    if (['Picker', 'Eraser', 'Pan'].includes(tool)) pick('Ink')
    tone(530)
  }
  useEffect(() => {
    if (!draw || paused || done || studying) return
    function keys(e: KeyboardEvent) {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return
      const k = e.key.toLowerCase()
      if (e.ctrlKey || e.metaKey) {
        if (k === 'z' || k === 'y') {
          e.preventDefault()
          step(k === 'y' || e.shiftKey)
        }
        return
      }
      if (k === 'e') pick('Eraser')
      if (k === 'b') pick('Ink')
      if (k === 'g') show(!grid)
      if (k === 'h') pick('Pan')
      if (k === '[' || k === ']') pen(Math.max(1, Math.min(64, width + (k === '[' ? -2 : 2))))
    }
    window.addEventListener('keydown', keys)
    return () => window.removeEventListener('keydown', keys)
  }, [draw, paused, done, studying, grid, lines, undo, redo, width])
  function reroll(i: number) {
    const pool = prompts.filter((t) => ideas[i].test(t) && t !== idea)
    swap(pool[Math.floor(Math.random() * pool.length)])
    select(i)
    tone(414)
  }
  if (done)
    return (
      <div className="ti-note">
        <Blob happy />
        <h1>{task.feedback ?? 'Page sent!'}</h1>
        <p>Pick a sticker for the group while the other pages come in.</p>
        <div className="ti-row">
          {['Star', 'Heart', 'Rocket', 'Cat'].map((v, i) => (
            <button
              key={v}
              onClick={() => {
                send({ type: 'sticker', value: i })
                tone(370 + 100 * i)
              }}
            >
              {['★', '♥', '🚀', '🐱'][i]} {v} · {s.stickers[i]}
            </button>
          ))}
        </div>
      </div>
    )
  if (studying)
    return (
      <div className="ti-note ti-study">
        <h1>Remember this picture · {Math.ceil((s.start + 5500 - time) / 1000)}</h1>
        <p>Draw it from memory when the page turns.</p>
        <div className="ti-page">{task.study && <Drawing strokes={task.study} />}</div>
      </div>
    )
  const prompt = copy
    ? 'Draw from memory'
    : creature
      ? ['Draw the head', 'Draw the body', 'Draw the legs'][s.round]
      : draw
        ? task.previous?.text || 'Lost in the mail. Improvise!'
        : speed
          ? 'Guess the word'
          : s.round
            ? 'What’s happening?'
            : 'Start a story'
  const danger = s.end - time < 10000
  const blocked = p.mutedIds?.includes(task.previous?.author ?? '')
  return (
    <div className={'ti-work ' + (draw ? 'ti-draw' : '')}>
      <aside>
        <div className="ti-prompt">
          <div>
            <small>
              {creature
                ? 'Match the red marks'
                : live
                  ? 'Draw live for your friends'
                  : draw
                    ? 'Your assignment'
                    : speed
                      ? 'Live drawing'
                      : s.round
                        ? 'Describe this sketch'
                        : 'Write something silly'}
            </small>
            <h1>{blocked ? 'Hidden prompt' : prompt}</h1>
          </div>
          <Blob worried={danger} happy={!!lines.length} />
        </div>
        {draw ? (
          <>
            {task.challenge !== undefined && (
              <strong className="ti-rule">{challenges[task.challenge]}</strong>
            )}
            <div className="ti-case">
              <div className="ti-row ti-tools">
                {tools.slice(0, 6).map((t, i) => (
                  <button
                    key={t}
                    title={t}
                    aria-label={t}
                    aria-pressed={tool === t}
                    onClick={() => {
                      pick(t)
                      tone(372 + i * 45)
                    }}
                  >
                    <i
                      style={{
                        backgroundColor: ['#465896', '#f7b834', '#f77859', '#e55f83', '#35a792', '#9081c5'][
                          i
                        ],
                      }}
                    />
                  </button>
                ))}
              </div>
              <div className="ti-row ti-tools">
                {labels.map((t, i) => {
                  const Icon = extras[i]
                  return (
                    <button
                      key={t}
                      title={t}
                      aria-label={t}
                      disabled={t === 'Picker' && task.challenge === 1}
                      aria-pressed={tool === t}
                      onClick={() => {
                        pick(t)
                        tone(370 + i * 31)
                      }}
                    >
                      <Icon />
                    </button>
                  )
                })}
              </div>
              <div className="ti-row ti-width">
                <b>{tool}</b>
                <input
                  aria-label="Brush width"
                  type="range"
                  min="1"
                  max="64"
                  value={width}
                  onChange={(e) => pen(+e.target.value)}
                />
                <span>{width}</span>
              </div>
              <div className="ti-colors">
                {colors.map((c, i) => (
                  <button
                    key={c}
                    disabled={task.challenge === 1 && c !== '#4f82ec'}
                    style={{ backgroundColor: c }}
                    aria-label={'Ink ' + (i + 1)}
                    aria-pressed={color === c}
                    onClick={() => choose(c)}
                  />
                ))}
                <input
                  type="color"
                  title="Custom ink"
                  aria-label="Custom ink"
                  disabled={task.challenge === 1}
                  value={color}
                  onChange={(e) => choose(e.target.value)}
                />
              </div>
              <div className="ti-row ti-layers">
                <Layers />
                {['Paper', 'Top layer'].map((t, i) => (
                  <button key={t} aria-pressed={layer === i} onClick={() => setLayer(i)}>
                    {t}
                  </button>
                ))}
                <button title="Mirror strokes" aria-pressed={mirror} onClick={() => reflect(!mirror)}>
                  <FlipHorizontal2 />
                </button>
              </div>
              <div className="ti-row ti-tools">
                {[MoveHorizontal, MoveVertical, RotateCw].map((Icon, i) => (
                  <button
                    key={i}
                    title={['Flip layer horizontally', 'Flip layer vertically', 'Rotate layer'][i]}
                    onClick={() => update('', transform(lines, layer, ['flip', 'vertical', 'rotate'][i]))}
                  >
                    <Icon />
                  </button>
                ))}
                <button title="Reference grid (G)" aria-pressed={grid} onClick={() => show(!grid)}>
                  <Grid3X3 />
                </button>
                <button title="Undo" disabled={!undo.length} onClick={() => step()}>
                  <Undo2 />
                </button>
                <button title="Redo" disabled={!redo.length} onClick={() => step(true)}>
                  <Redo2 />
                </button>
                <button
                  title="Clear layer"
                  disabled={!lines.length}
                  onClick={() =>
                    update(
                      '',
                      lines.filter((s) => (s.layer ?? 0) !== layer),
                    )
                  }
                >
                  <Trash2 />
                </button>
              </div>
            </div>
          </>
        ) : speed ? (
          <>
            <h2>{task.hint}</h2>
            <p>{s.names[task.artist!]} is drawing. Guess quickly to earn more points.</p>
            <strong>{task.feedback}</strong>
          </>
        ) : s.round ? (
          <p>Describe the picture in one sentence. The next artist only gets your words.</p>
        ) : (
          <>
            <p>Pick a theme, roll an idea or write your own.</p>
            <div className="ti-row">
              {choices.map((v, i) => (
                <button key={v} aria-pressed={category === i} onClick={() => reroll(i)}>
                  {v}
                </button>
              ))}
            </div>
            <div className="ti-idea">
              <button title="Another idea" onClick={() => reroll(category)}>
                <Dices />
              </button>
              <button onClick={() => update(idea, [])}>Use “{idea}”</button>
            </div>
          </>
        )}
      </aside>
      <article>
        {draw ? (
          <Sketch
            lines={lines}
            add={(s) => update('', [...lines, s])}
            tool={tool}
            width={width}
            color={color}
            layer={layer}
            zoom={zoom}
            scale={scale}
            grid={grid}
            mirror={mirror}
            choose={choose}
            paused={paused}
            scratch={scratch}
            creature={creature ? s.round : undefined}
          />
        ) : s.round || speed ? (
          <div className="ti-page">
            {blocked ? (
              'Hidden sketch'
            ) : task.previous?.strokes?.length ? (
              <Drawing strokes={task.previous.strokes} />
            ) : (
              <h2>{speed ? 'Waiting for the first stroke…' : 'Missing drawing · invent a story'}</h2>
            )}
          </div>
        ) : (
          <div className="ti-post">
            <div className="ti-stamp">
              Ink
              <br />
              Express
            </div>
            <h2>For the next artist…</h2>
            <p>{text || 'Once upon a time'}</p>
            <Blob happy={!!text.trim()} />
          </div>
        )}
        <div className="ti-row ti-send">
          {draw ? (
            <>
              <span>{live ? 'Live' : lines.length + ' strokes · Private draft'}</span>
              <div className="ti-row">
                <button title="Zoom out" disabled={zoom === 1} onClick={() => scale(zoom - 0.5)}>
                  <ZoomOut />
                </button>
                <button title="Reset zoom" onClick={() => scale(1)}>
                  {Math.round(zoom * 100)}%
                </button>
                <button title="Zoom in" disabled={zoom === 4} onClick={() => scale(zoom + 0.5)}>
                  <ZoomIn />
                </button>
              </div>
            </>
          ) : (
            <input
              maxLength={110}
              aria-label="Your prompt"
              value={text}
              placeholder={speed ? 'Guess a word' : 'Write a sentence'}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.nativeEvent.isComposing) submit()
              }}
              onChange={(e) => update(e.target.value, [])}
            />
          )}
          {!live ? (
            <button
              className="ti-action"
              disabled={paused || !(draw ? lines.length : text.trim())}
              onClick={submit}
            >
              {speed ? 'Guess' : 'Send page'} <Send />
            </button>
          ) : (
            <strong>Keep drawing until they guess</strong>
          )}
        </div>
      </article>
    </div>
  )
}
