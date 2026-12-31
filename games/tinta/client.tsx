import { useState, useEffect } from 'react'
import {
  ArrowRight,
  Download,
  Flag,
  EyeOff,
  Pause,
  Play,
  SkipForward,
  Bookmark,
  BookOpen,
  Check,
  Clock3,
  PencilLine,
} from 'lucide-react'
import type { GameProps } from '../../packages/game-sdk'
import { clock, useScene } from '../arts/play'
import { colors } from '../arts/ink'
import { awards, type InkState, type Page, modes, valid } from './model'
import Work, { type Props } from './Work'
import { Drawing } from './Sketch'
import { exportStory } from './paint'
import { challenges } from './prompts'
import { useDesk } from './audio'
import './tinta.css'

type Saved = { title: string; creature: boolean; pages: Page[] }
const storage = 'ink-relay:album:1'
function read(): Saved[] {
  try {
    const arr = JSON.parse(localStorage.getItem(storage) ?? '[]')
    if (Array.isArray(arr))
      return arr
        .slice(0, 8)
        .filter(
          (v) =>
            v &&
            typeof v.title === 'string' &&
            Array.isArray(v.pages) &&
            v.pages.length <= 5 &&
            v.pages.every(
              (p: Page) =>
                p &&
                typeof p.author === 'string' &&
                (!p.text || typeof p.text === 'string') &&
                (!p.strokes ||
                  (Array.isArray(p.strokes) && p.strokes.length <= 120 && p.strokes.every(valid))),
            ),
        )
  } catch {}
  return []
}
function Flipbook({
  pages,
  creature,
  progress = 1,
}: {
  pages: Page[]
  creature: boolean
  progress?: number
}) {
  return (
    <div className={creature ? 'ti-stack' : 'ti-flips'}>
      {pages.map((v, i) => (
        <div key={i} className="ti-frame">
          {v.strokes?.length ? (
            <Drawing strokes={v.strokes} progress={i === pages.length - 1 ? progress : 1} small />
          ) : (
            v.text || 'Missing page'
          )}
        </div>
      ))}
    </div>
  )
}
function Album({ p, hidden }: { p: Props; hidden: string[] }) {
  const { s, me, notify } = p,
    book = s.gallery!
  const [ballot, pick] = useState([-1, -1, -1]),
    [saved, refresh] = useState(read)
  const [old, open] = useState(-1)
  const index = book.findIndex((b) => b.pages.length)
  const pages = (saved[old]?.pages ?? book[index]?.pages ?? []).map((page) =>
    hidden.includes(page.author) ? { author: page.author, text: 'Content hidden' } : page,
  )
  const creature = saved[old]?.creature ?? p.options.mode === 2
  const title = saved[old]?.title ?? 'Ink Relay · ' + modes[Number(p.options.mode) || 0] + ' #' + (index + 1)
  function save() {
    const arr = [{ title, creature, pages }, ...saved].slice(0, 8)
    try {
      localStorage.setItem(storage, JSON.stringify(arr))
      refresh(arr)
      notify('Saved in the album on this device.')
    } catch {
      notify('No storage space. Download the image instead.')
    }
  }
  const over = s.mode === 'end'
  const labels = [
    creature
      ? 'Best creature'
      : p.options.mode === 3
        ? 'Closest copy'
        : p.options.mode === 1
          ? 'Cleverest clue'
          : awards[0],
    ...awards.slice(1),
  ]
  return (
    <div className="ti-note ti-album">
      <h1>{over ? 'The awards' : s.choice !== undefined ? 'Votes sent!' : 'Pick your favorites'}</h1>
      <div className="ti-row">
        {book.map((v, i) => (
          <button
            key={i}
            aria-pressed={i === index && old < 0}
            onClick={() => {
              open(-1)
              p.send({ type: 'story', value: i })
            }}
          >
            #{i + 1} {v.tail.score !== undefined ? v.tail.score + '%' : ''}
          </button>
        ))}
        {saved.length > 0 && (
          <select aria-label="Saved album" value={old} onChange={(e) => open(+e.target.value)}>
            <option value="-1">This round</option>
            {saved.map((v, i) => (
              <option key={i} value={i}>
                {v.title}
              </option>
            ))}
          </select>
        )}
      </div>
      <Flipbook creature={creature} pages={pages} />
      <div className="ti-row">
        {over && s.winner === -1 ? (
          <strong>No votes this time</strong>
        ) : (
          labels.map((v, i) =>
            over ? (
              <strong key={v}>
                ★ {v} · #{s.awards![i] + 1}
              </strong>
            ) : (
              <button
                key={v}
                disabled={s.choice !== undefined || old >= 0}
                aria-pressed={ballot[i] === index}
                onClick={() => pick(ballot.map((b, j) => (i === j ? index : b)))}
              >
                {v} {ballot[i] >= 0 ? '#' + (ballot[i] + 1) : ''}
              </button>
            ),
          )
        )}
        {!over && s.choice === undefined && (
          <button
            className="ti-action"
            disabled={ballot.every((i) => i < 0)}
            onClick={() => {
              const [index, funny, artist] = ballot.map((i) => (i < 0 ? ballot.find((v) => v >= 0) : i))
              p.send({ type: 'vote', index, funny, artist })
            }}
          >
            Cast votes <Check />
          </button>
        )}
      </div>
      {!over && s.choice === undefined && (
        <p>Choose a story number, then a prize. Empty prizes use your first pick.</p>
      )}
      <div className="ti-row">
        {old < 0 && (
          <button onClick={save}>
            <Bookmark />
            Save story
          </button>
        )}
        <button onClick={() => exportStory(pages, title, creature)}>
          <Download />
          Download image
        </button>
        {over && s.host === me.id && (
          <button className="ti-action" onClick={() => p.send({ type: 'done' })}>
            Results <ArrowRight />
          </button>
        )}
      </div>
    </div>
  )
}
function Reveal({ p, hidden, hide }: { p: Props; hidden: string[]; hide: (id: string) => void }) {
  const { s, me, send, time } = p,
    r = s.reveal!,
    page = r.pages.at(-1)!,
    author = page.author
  const host = s.host === me.id,
    creature = p.options.mode === 2
  const { tone, scratch } = useDesk(p)
  const [reactions, set] = useState<{ id: string; at: number; value: number }[]>([])
  const name = (id: string) => s.names[id] ?? 'Secret mail'
  const elapsed = r.paused ? r.elapsed : time - s.start
  const progress = p.reducedMotion ? 1 : Math.max(0, Math.min(1, elapsed / 2370))
  const beat = Math.floor(progress * (page.strokes?.length ?? 8))
  const labels = ['What a twist!', 'Love it!', 'Incredible!']
  useEffect(
    () =>
      p.subscribe((e) => {
        if (e.type === 'reaction' && !hidden.includes(e.id))
          set((v) => [...v.slice(-3), { id: e.id, at: p.now(), value: e.value }])
      }),
    [p.subscribe, hidden.join()],
  )
  useEffect(() => {
    if (!p.paused && !r.paused && progress < 1) {
      if (page.strokes) scratch(16)
      else tone(430 + beat * 36, 0.026, 0.071)
    }
  }, [beat, s.start])
  const go = (type: string) => {
    tone(347)
    send({ type, start: s.start })
  }
  const gone = hidden.includes(author)
  const heading = creature ? 'A creature emerges' : hidden.includes(r.head.author) ? 'Hidden' : r.head.text
  const caption = page.text || 'Page missing'
  return (
    <div className="ti-work ti-reveal">
      <aside>
        <small>{creature ? 'Folded paper' : 'It started with…'}</small>
        <h1>{heading}</h1>
        {r.pages.slice(1, -1).map((v, i) => (
          <p key={i}>
            {name(v.author)} · {hidden.includes(v.author) ? 'Hidden' : v.text || 'Illustration'}
          </p>
        ))}
        <div className="ti-row">
          {labels.map((v, i) => (
            <button
              key={v}
              onClick={() => {
                tone(480 + i * 120)
                send({ type: 'reaction', value: i })
              }}
            >
              {v}
            </button>
          ))}
        </div>
      </aside>
      <article>
        <div className="ti-page">
          {creature ? (
            <Flipbook
              creature
              pages={r.pages.map((v) => (hidden.includes(v.author) ? { author: '', text: 'Hidden' } : v))}
              progress={progress}
            />
          ) : gone ? (
            'Content hidden'
          ) : page.strokes?.length ? (
            <Drawing strokes={page.strokes} progress={progress} />
          ) : (
            <h2>{caption.slice(0, Math.ceil(caption.length * Math.min(1, progress * 1.5)))}</h2>
          )}
          {reactions
            .filter((v) => time - v.at < 1550)
            .map((v, i) => (
              <b
                className="ti-fly"
                style={{ left: 4 + i * 14 + '%', bottom: 8 + i * 12 + '%' }}
                key={v.at + v.id}
              >
                {name(v.id)} · {labels[v.value]}
              </b>
            ))}
        </div>
        <div className="ti-row ti-send">
          <strong>
            {name(author)} {page.score !== undefined ? ' · ' + page.score + '%' : ''}
            {page.challenge !== undefined ? ' · ' + challenges[page.challenge] : ''}
          </strong>
          {author && author !== me.id && !gone && (
            <>
              <button title="Hide work" onClick={() => hide(author)}>
                <EyeOff />
              </button>
              <button
                title="Report work"
                onClick={() => {
                  p.reportPlayer?.(author, 'Inappropriate drawing in Ink Relay')
                  hide(author)
                }}
              >
                <Flag />
              </button>
            </>
          )}
          {host && (
            <>
              <button title="Play or pause" onClick={() => go('pause')}>
                {r.paused ? <Play /> : <Pause />}
              </button>
              <button title="Skip story" onClick={() => go('skip')}>
                <SkipForward />
              </button>
              <button className="ti-action" onClick={() => go('next')}>
                Next <ArrowRight />
              </button>
            </>
          )}
        </div>
      </article>
    </div>
  )
}
export default function Tinta(p: GameProps) {
  const s = p.state as InkState
  const { time } = useScene(p, s?.mode === 'show' ? 24 : 5)
  const [blocked, hide] = useState<string[]>([])
  const hidden = [...blocked, ...(p.mutedIds ?? [])]
  if (!s) return null
  const props = { ...p, s, time }
  const working = s.mode === 'work'
  return (
    <section
      className={'ti' + (p.reducedMotion ? ' ti-still' : '') + (s.reveal ? ' ti-theatre' : '')}
      inert={p.paused}
    >
      <header>
        <b>
          <BookOpen /> Ink <em>Relay</em>
        </b>
        <div>
          {modes[Number(p.options.mode) || 0]} ·{' '}
          {working
            ? 'Page ' + (s.round + 1) + ' / ' + s.total
            : s.reveal
              ? 'Story ' + (s.reveal.chain + 1) + ' / ' + Object.keys(s.names).length
              : s.mode === 'vote'
                ? 'Gallery'
                : 'Awards'}
        </div>
        <div className="ti-people">
          {Object.entries(s.names).map(([id, name], i) => (
            <span key={id} title={name} className={s.ready.includes(id) ? 'sent' : ''}>
              <i style={{ background: colors[(i + 3) % colors.length] }}>
                {s.ready.includes(id) ? <Check /> : i % 2 ? '•ᴗ•' : '◕‿◕'}
              </i>
              <b>{name}</b>
              {s.points[id] > 0 && <strong>+{s.points[id]}</strong>}
              {working && !s.ready.includes(id) && <PencilLine />}
            </span>
          ))}
        </div>
        <strong className={s.end - time < 10000 ? 'urgent' : ''}>
          <Clock3 />
          {s.reveal?.paused ? 'Pause' : clock(s.end - time)}
        </strong>
      </header>
      {working && s.task && <Work key={s.round} {...props} />}
      {working && !s.task && <div className="ti-note">Watch the reveal when this round ends.</div>}
      {s.reveal && <Reveal p={props} hidden={hidden} hide={(id) => hide([...blocked, id])} />}
      {s.gallery && <Album p={props} hidden={hidden} />}
    </section>
  )
}
