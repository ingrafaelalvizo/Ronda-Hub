// The small games: six locks and the paw you whack to throw a thief out.
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Cloud,
  Feather,
  Flower,
  Heart,
  Leaf,
  Moon,
  PawPrint,
  Star,
  Sun,
  X,
} from 'lucide-react'
import type { Sfx } from '../common/audio'
import {
  duration,
  echoBeat,
  echoDelay,
  inTarget,
  lap,
  margin,
  names,
  preview,
  task,
  validate,
  type Answer,
  type Puzzle,
  type Task,
} from './puzzles'

const signs = [Star, Heart, Leaf, Moon, Feather, Sun, Flower, Cloud]
const labels = ['Star', 'Heart', 'Leaf', 'Moon', 'Feather', 'Sun', 'Flower', 'Cloud']
const colors = ['#ffd462', '#ff8b80', '#86deb0', '#a7b6ff', '#e7adff', '#ffae70', '#ff9bcf', '#84ddff']
const arrows: Record<number, [typeof ArrowUp, string]> = {
  1: [ArrowRight, 'right'],
  [-1]: [ArrowLeft, 'left'],
  3: [ArrowDown, 'down'],
  [-3]: [ArrowUp, 'up'],
}
type Props = {
  puzzle: Puzzle
  clock: () => number
  paused: boolean
  calm: boolean
  note?: string // shown while the next board loads
  play: (s: Sfx, rate?: number) => void
  submit: (a: Answer) => void
}
export function Lock(p: Props) {
  return <Board key={p.puzzle.seed + '/' + p.puzzle.started} {...p} />
}
function Board({ puzzle: p, clock, paused, calm, note, play, submit }: Props) {
  const t = useMemo(() => task(p), [p]),
    [now, tick] = useState(clock),
    [picks, setPicks] = useState<number[]>([]),
    [bad, setBad] = useState(-1),
    done = useRef(false),
    retry = useRef(0),
    age = now - p.started,
    left = Math.max(0, duration(p) - age),
    live = age >= 0 && left > 0,
    watching = t.kind === 'echo' && age < preview,
    beat = Math.floor((age - echoDelay) / echoBeat),
    lit =
      t.kind === 'echo' && watching && age > echoDelay && (age - echoDelay) % echoBeat < 420
        ? (t.pattern[beat] ?? -1)
        : -1
  useEffect(() => {
    let id = requestAnimationFrame(function loop() {
      id = requestAnimationFrame(loop)
      tick(clock())
    })
    return () => cancelAnimationFrame(id)
  }, [clock])
  useEffect(() => {
    if (lit >= 0) play('pick', 0.8 + lit * 0.2)
  }, [lit])
  useEffect(() => () => window.clearTimeout(retry.current), [])
  function finish(a: Answer) {
    if (done.current) return
    done.current = true
    if (validate(p, a, clock())) play('snap')
    submit(a)
    // The server swaps the board or opens the machine. If the answer got lost, let the player try again.
    retry.current = window.setTimeout(() => {
      done.current = false
      setPicks([])
    }, 1500)
  }
  function stop() {
    if (!live) return
    finish({ picks: [], elapsed: Math.round(clock() - p.started) })
  }
  function pick(n: number) {
    if (!live || watching || done.current || t.kind === 'orbit') return
    if (t.kind === 'trail') return finish({ picks: [n] })
    if (t.kind !== 'echo' && picks.includes(n)) {
      if (t.kind === 'twin') setPicks([])
      return
    }
    // Forgive a slip on boards where the right next step is plain to see.
    if (
      (t.kind === 'spell' && t.tiles[n] !== t.word[picks.length]) ||
      (t.kind === 'stack' && t.tiles.some((v, i) => !picks.includes(i) && v < t.tiles[n]))
    ) {
      setBad(n)
      window.setTimeout(() => setBad(-1), 260)
      play('error')
      return
    }
    const next = [...picks, n],
      need = t.kind === 'twin' ? 2 : t.kind === 'echo' ? t.pattern.length : t.tiles.length
    setPicks(next)
    play('type', 1 + next.length * 0.08)
    if (next.length === need) finish({ picks: next })
  }
  const key = useRef((_: KeyboardEvent) => {})
  key.current = (e) => {
    if (
      paused ||
      e.repeat ||
      e.ctrlKey ||
      e.altKey ||
      e.metaKey ||
      (e.target as Element)?.closest?.('input,textarea,select')
    )
      return
    if (t.kind === 'orbit') {
      if (e.code !== 'Space' && e.code !== 'Enter') return
      e.preventDefault()
      return stop()
    }
    let n = /^[1-9]$/.test(e.key) ? +e.key - 1 : -1
    if (t.kind === 'spell') n = t.tiles.findIndex((c, i) => c === e.key.toUpperCase() && !picks.includes(i))
    if (
      n >= 0 &&
      n <
        (t.kind === 'trail' ? 9 : t.kind === 'echo' ? 4 : t.kind === 'twin' ? t.icons.length : t.tiles.length)
    ) {
      e.preventDefault()
      pick(n)
    }
  }
  useEffect(() => {
    const f = (e: KeyboardEvent) => key.current(e)
    window.addEventListener('keydown', f)
    return () => window.removeEventListener('keydown', f)
  }, [])
  return (
    <section
      className="hk-lock"
      data-puzzle={p.kind}
      data-live={live}
      data-hot={(live && left < 3500) || undefined}
      aria-label="Lock puzzle"
    >
      <div className="time">
        <i style={{ transform: `scaleX(${live ? left / duration(p) : 1})` }} />
      </div>
      {age < 0 ? (
        <p className={'wait' + (note ? ' bad' : '')}>{note || 'Get ready…'}</p>
      ) : (
        <>
          <h3>{t.kind === 'echo' && !watching ? 'Now repeat the 4 lights' : names[p.kind]}</h3>
          <Body
            t={t}
            age={age}
            picks={picks}
            bad={bad}
            lit={lit}
            watching={watching}
            calm={calm}
            pick={pick}
            stop={stop}
          />
        </>
      )}
    </section>
  )
}
function Body({
  t,
  age,
  picks,
  bad,
  lit,
  watching,
  calm,
  pick,
  stop,
}: {
  t: Task
  age: number
  picks: number[]
  bad: number
  lit: number
  watching: boolean
  calm: boolean
  pick: (n: number) => void
  stop: () => void
}) {
  if (t.kind === 'orbit') {
    const hot = inTarget(t.center, age),
      angle = ((age % lap) / lap) * 360
    return (
      <div className="orbit" data-hot={hot}>
        <svg viewBox="0 0 108 108" role="img" aria-label="A dot moving around a ring with a green zone">
          <g transform="rotate(-90 54 54)">
            <circle cx="54" cy="54" r="42" fill="none" stroke="#52478a" strokeWidth="10" />
            <circle
              cx="54"
              cy="54"
              r="42"
              fill="none"
              stroke="#7bf0a4"
              strokeWidth="13"
              pathLength={lap}
              strokeDasharray={margin * 2 + ' ' + lap}
              transform={`rotate(${((t.center - margin) / lap) * 360} 54 54)`}
            />
            <circle
              cx="96"
              cy="54"
              r="8"
              fill="#ffcf56"
              stroke="#1a122a"
              strokeWidth="2.5"
              transform={`rotate(${calm ? Math.round(angle / 10) * 10 : angle} 54 54)`}
            />
          </g>
        </svg>
        <button type="button" onClick={stop}>
          Stop<kbd>Space</kbd>
        </button>
      </div>
    )
  }
  if (t.kind === 'trail')
    return (
      <>
        <div className="arrows" role="img" aria-label={t.steps.map((d) => arrows[d][1]).join(', ')}>
          <Star fill="#ffd462" color="#ffd462" />
          {t.steps.map((d, i) => {
            const I = arrows[d][0]
            return <I key={i} strokeWidth={3.4} />
          })}
        </div>
        <div className="grid three">
          {Array.from({ length: 9 }, (_, i) => (
            <button
              key={i}
              type="button"
              data-index={i}
              aria-label={'Square ' + (i + 1)}
              className={i === t.start ? 'start' : ''}
              onClick={() => pick(i)}
            >
              {i === t.start && <Star fill="#ffd462" color="#ffd462" />}
            </button>
          ))}
        </div>
      </>
    )
  if (t.kind === 'echo')
    return (
      <div className={'grid two' + (watching ? ' watch' : '')}>
        {[0, 1, 2, 3].map((i) => (
          <button
            key={i}
            type="button"
            data-index={i}
            disabled={watching}
            aria-label={'Light ' + (i + 1)}
            data-lit={lit === i}
            style={{ '--tint': colors[[1, 2, 3, 0][i]] } as CSSProperties}
            onClick={() => pick(i)}
            className="pad"
          />
        ))}
        <div className="dots">
          {t.pattern.map((_, i) => (
            <i key={i} className={i < picks.length ? 'on' : ''} />
          ))}
        </div>
      </div>
    )
  if (t.kind === 'twin')
    return (
      <div className="grid four">
        {t.icons.map((n, i) => {
          const I = signs[n]
          return (
            <button
              key={i}
              type="button"
              data-index={i}
              aria-label={labels[n]}
              aria-pressed={picks.includes(i)}
              onClick={() => pick(i)}
            >
              <I color={colors[n]} fill={colors[n] + '55'} strokeWidth={2.4} />
            </button>
          )
        })}
      </div>
    )
  return (
    <>
      {t.kind === 'spell' ? (
        <div className="word">
          {[...t.word].map((c, i) => (
            <b key={i} className={i < picks.length ? 'on' : i === picks.length ? 'next' : ''}>
              {c}
            </b>
          ))}
        </div>
      ) : (
        <div className="order">
          Smallest
          <ArrowRight />
          Largest
        </div>
      )}
      <div className="grid five">
        {t.tiles.map((c, i) => (
          <button
            key={i}
            type="button"
            data-index={i}
            aria-label={String(c)}
            aria-pressed={picks.includes(i)}
            className={bad === i ? 'bad' : ''}
            onClick={() => pick(i)}
          >
            {c}
          </button>
        ))}
      </div>
    </>
  )
}
export function Whack({
  paws,
  hits,
  color,
  name,
  where,
  paused,
  hit,
  stop,
  play,
}: {
  paws: number[]
  hits: number
  color: string
  name: string
  where: string
  paused: boolean
  hit: (n: number) => void
  stop: () => void
  play: (s: Sfx, rate?: number) => void
}) {
  const [at, set] = useState(hits),
    [miss, setMiss] = useState(-1)
  useEffect(() => set(hits), [hits])
  const press = (n: number) => {
    if (n !== paws[at]) {
      setMiss(n)
      window.setTimeout(() => setMiss(-1), 200)
      return play('tap')
    }
    play('bump', 1 + at * 0.2)
    set(at + 1)
    hit(n)
  }
  const key = useRef((_: KeyboardEvent) => {})
  key.current = (e) => {
    if (paused || e.repeat || !/^[1-9]$/.test(e.key)) return
    e.preventDefault()
    press(+e.key - 1)
  }
  useEffect(() => {
    const f = (e: KeyboardEvent) => key.current(e)
    window.addEventListener('keydown', f)
    return () => window.removeEventListener('keydown', f)
  }, [])
  return (
    <section className="hk-whack" style={{ '--c': color } as CSSProperties}>
      <h3>Whack {name}’s paw!</h3>
      <p>
        {where} · {Math.min(3, at)} of 3
      </p>
      <div className="holes">
        {Array.from({ length: 9 }, (_, i) => (
          <button
            key={i}
            type="button"
            data-index={i}
            aria-label={i === paws[at] ? 'Paw' : 'Empty hole'}
            className={
              (i === paws[at] ? 'paw' : '') +
              (paws.indexOf(i) >= 0 && paws.indexOf(i) < at ? ' hit' : '') +
              (miss === i ? ' miss' : '')
            }
            onPointerDown={() => press(i)}
          >
            {i === paws[at] ? (
              <PawPrint fill="currentColor" key={at} />
            ) : paws.indexOf(i) >= 0 && paws.indexOf(i) < at ? (
              <X />
            ) : null}
          </button>
        ))}
      </div>
      <button type="button" className="quiet" onClick={stop}>
        Never mind
      </button>
    </section>
  )
}
