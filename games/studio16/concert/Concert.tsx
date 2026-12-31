import { Fragment, type CSSProperties, type PointerEvent, useState, useRef } from 'react'
import {
  AudioLines,
  BellRing,
  Check,
  CirclePlay,
  Crosshair,
  Drum,
  Guitar,
  HandHeart,
  MicVocal,
  Music2,
  Piano,
  Play,
  Radio,
  Repeat,
  Search,
  Square,
  Star,
  Volume2,
} from 'lucide-react'
import type { GameProps } from '../../../packages/game-sdk'
import { genres, setList, songMatches } from '../songbook'
import { DRUMS } from '../shared'
import { colors, difficulties, lanes, roles, openKeys } from './chart'
import { jam, songName, tally } from './show'
import Stage from './Stage'
import Orbit from './OrbitField'
import { usePerformance, type Performance } from './usePerformance'
import './style.css'

const icons = [Piano, Guitar, Guitar, Drum, AudioLines, BellRing]
const notes = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B', 'C']
const hue = (color: string) => ({ '--hue': color }) as CSSProperties
const seconds = (ms: number) => Math.max(0, Math.ceil(ms / 1000))
const clock = (ms: number) => Math.floor(seconds(ms) / 60) + ':' + String(seconds(ms) % 60).padStart(2, '0')
const roleName = (i: number) => roles[i]
const quantity = (n: number, name: string) => n + ' ' + name + (n === 1 ? '' : 's')
type Panel = { show: Performance; send: GameProps['send'] }

function Instruments({ show: { me, s }, send }: Panel) {
  if (!me) return null
  return (
    <div className="lc-seats">
      <h2>
        <span>1</span> Choose an instrument
      </h2>
      <div>
        {roles.map((role, i) => {
          const Icon = icons[i]
          const owner = s.players.find((m) => m.role === i)
          const mine = me.role === i
          const swap = owner?.wants === me.role
          const asking = me.wants === i
          return (
            <button
              key={role}
              style={hue(colors[i])}
              aria-pressed={mine}
              onClick={() => send({ type: 'role', role: i })}
            >
              <Icon size={25} />
              <span>
                <b>{role}</b>
                <small>
                  {mine
                    ? 'You'
                    : swap
                      ? 'Accept · ' + owner?.name
                      : asking
                        ? 'Swap requested'
                        : (owner?.name ?? 'Available')}
                </small>
              </span>
              {mine ? <Check size={16} /> : owner ? <Repeat size={15} /> : null}
            </button>
          )
        })}
      </div>
      {s.players.length > 1 && (
        <small>Select an occupied seat to request a swap. Both players must agree.</small>
      )}
      <fieldset className="lc-level" style={hue(colors[me.role])}>
        <legend>{roles[me.role]} difficulty</legend>
        {difficulties.map((difficulty) => (
          <button
            key={difficulty}
            aria-pressed={difficulty === me.difficulty}
            onClick={() => send({ type: 'difficulty', difficulty })}
          >
            {difficulty === 'Very hard' && <Crosshair aria-hidden size={16} />}
            {difficulty}
          </button>
        ))}
      </fieldset>
      <small>
        {me.difficulty === 'Easy'
          ? 'Fewer notes, slower lanes and generous timing.'
          : me.difficulty === 'Medium'
            ? 'Tap to the beat and sustain the long notes.'
            : me.difficulty === 'Hard'
              ? 'Fast runs, tighter timing and taps during holds.'
              : 'Orbit · Tap numbered circles on the beat. Hold and trace the curved notes.'}
      </small>
    </div>
  )
}

function Ballot({ show: { s, me, audio, now }, send }: Panel) {
  const [query, search] = useState('')
  const [genre, chooseGenre] = useState('')
  const songs = setList(s.full)
  const { counts, selected, tied } = tally(s)
  const ballot = [undefined, ...songs]
    .map((song, i) => ({ song, count: counts[i] }))
    .filter(({ song }) => songMatches(song, genre, query))
  const host = s.owner === me?.id
  const voters = s.players.filter((m) => m.vote).length
  const left = seconds(s.voteDeadline - now)
  const ready = selected && (voters === s.players.length || !left)
  return (
    <aside className="lc-ballot">
      <h2>
        <span>2</span> Vote for a track{' '}
        <small>
          {voters}/{s.players.length} voted
        </small>
      </h2>
      <div className="lc-filters">
        <select value={genre} onChange={(e) => chooseGenre(e.target.value)} aria-label="Filter by genre">
          <option value="">All genres ({songs.length})</option>
          {genres.map((style) => (
            <option key={style} value={style}>
              {style} ({songs.filter((song) => song.genre === style).length})
            </option>
          ))}
        </select>
        <label className="lc-search">
          <Search size={17} />
          <input
            type="search"
            aria-label="Search tracks"
            placeholder="Search"
            value={query}
            onChange={(e) => search(e.target.value)}
          />
        </label>
      </div>
      <div className="lc-songs" key={genre + ':' + query}>
        {!ballot.length && <small>No matches. Try another title, style or BPM.</small>}
        {ballot.map(({ song, count }) => {
          const id = song?.id ?? jam
          const mine = me?.vote === id
          const playing = audio.current?.previewing === id
          return (
            <div className="lc-song" key={id} data-selected={mine}>
              {song ? (
                <button
                  className="lc-preview"
                  aria-label={'Preview ' + song.title}
                  aria-pressed={playing}
                  onClick={() => audio.current?.preview(song)}
                >
                  {playing ? (
                    <Square size={14} fill="currentColor" />
                  ) : (
                    <Play size={15} fill="currentColor" />
                  )}
                </button>
              ) : (
                <Music2 size={20} />
              )}
              <button
                className="lc-vote"
                aria-pressed={mine}
                onClick={() => send({ type: 'vote', song: id })}
              >
                <span>
                  <b>{songName(id)}</b>
                  <small>
                    {song
                      ? (genre || song.genre === song.composer
                          ? song.composer
                          : song.genre + ' · ' + song.composer) +
                        ' · ' +
                        song.bpm +
                        ' BPM · ' +
                        clock((song.beats * 60000) / song.bpm + s.players.length * 12000)
                      : 'Improvise together · No clock'}
                  </small>
                </span>
                <span className="lc-count">
                  {mine && <Check size={16} />}
                  {count || '–'}
                </span>
              </button>
            </div>
          )
        })}
      </div>
      <small>
        {!selected
          ? 'Preview a song or vote to jam freely.'
          : selected === jam && !tied
            ? 'Open jam uses free instruments at every difficulty.'
            : tied
              ? 'Tie · Host’s pick wins, then songbook order.'
              : 'Leading · ' + songName(selected)}
      </small>
      {host ? (
        <button className="lc-main" disabled={!ready} onClick={() => send({ type: 'start' })}>
          <CirclePlay size={20} />
          {ready
            ? 'Start ' + songName(selected)
            : !selected
              ? 'Vote to start'
              : 'Waiting for votes · ' + left + 's'}
        </button>
      ) : (
        <div className="lc-wait">The host starts the set</div>
      )}
    </aside>
  )
}

function Instrument({ show }: { show: Performance }) {
  const { me, press, up, active } = show
  const role = me?.role ?? 0
  const drums = role === 3
  const frets = role === 1 || role === 2
  const fingers = useRef(new Map<number, number>())
  function play(pointer: number, key: number) {
    const last = fingers.current.get(pointer)
    if (last === key) return
    if (last !== undefined) up(last)
    if (key < 0) {
      fingers.current.delete(pointer)
      return
    }
    fingers.current.set(pointer, key)
    press(key)
  }
  return (
    <div
      className={'lc-instrument ' + (drums ? 'lc-drums' : frets ? 'lc-strings' : 'lc-piano')}
      style={hue(colors[role])}
    >
      {openKeys(role).map((letter, i) => {
        const black = notes[i].endsWith('♯')
        const pos = notes.slice(0, i).filter((n) => !n.endsWith('♯')).length
        const style = black && !drums && !frets ? { left: pos * 12.5 - 4 + '%' } : undefined
        return (
          <button
            key={letter}
            className={black ? 'accidental' : ''}
            style={style}
            data-on={active(i)}
            data-piano-key={i}
            aria-label={(drums ? DRUMS : notes)[i] + ' · ' + letter}
            onPointerDown={(e: PointerEvent<HTMLButtonElement>) => {
              if (e.button !== 0) return
              e.currentTarget.setPointerCapture(e.pointerId)
              play(e.pointerId, i)
            }}
            onPointerMove={(e) => {
              if (!e.currentTarget.hasPointerCapture(e.pointerId)) return
              const target = document
                .elementFromPoint(e.clientX, e.clientY)
                ?.closest<HTMLButtonElement>('[data-piano-key]')
              if (target) play(e.pointerId, Number(target.dataset.pianoKey))
            }}
            onLostPointerCapture={(e) => play(e.pointerId, -1)}
            onClick={(e) => {
              if (!e.detail) {
                press(i)
                up(i)
              }
            }}
          >
            <span>{(drums ? DRUMS : notes)[i]}</span>
            <kbd>{letter}</kbd>
          </button>
        )
      })}
    </div>
  )
}

function Rhythm({ show }: { show: Performance }) {
  const { s, now, chart, next, cues, active, press, up, holding, windowMs, leadMs } = show
  const elapsed = now - s.start
  const upcoming = cues
    .slice(next, next + 12)
    .filter((n) => n.time >= elapsed - windowMs && n.time < elapsed + leadMs)
  if (holding) upcoming.unshift(holding)
  const percent = (ms: number) => (ms / leadMs) * 100 + '%'
  const intro = elapsed < 0 ? Math.ceil(-elapsed / (chart?.interval ?? 1000)) : 0
  return (
    <div className="lc-rhythm">
      {lanes.map((key, i) => (
        <button
          key={key}
          className="lc-lane"
          style={hue(['#ff9ca8', '#ffd071', '#7fe7d7', '#b7a4ff'][i])}
          data-on={active(i)}
          aria-label={'Play ' + key}
          onPointerDown={(e) => {
            if (e.button !== 0) return
            e.currentTarget.setPointerCapture(e.pointerId)
            press(i)
          }}
          onLostPointerCapture={() => up(i)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.repeat) {
              e.preventDefault()
              press(i)
            }
          }}
          onKeyUp={(e) => {
            if (e.key === 'Enter') up(i)
          }}
          onClick={(e) => {
            if (!e.detail) {
              press(i)
              up(i)
            }
          }}
        >
          <span className="lc-fall">
            {upcoming
              .filter((n) => n.lane === i)
              .map((n) => {
                const held = holding?.time === n.time
                const bottom = held ? 0 : n.time - elapsed
                const remaining = n.time + n.hold - elapsed - bottom
                return (
                  <Fragment key={n.time}>
                    {n.hold > 0 && (
                      <span
                        className="lc-tail"
                        data-held={held}
                        style={{ bottom: percent(bottom), height: percent(Math.max(0, remaining)) }}
                      />
                    )}
                    <i style={{ bottom: percent(bottom) }}>
                      {held ? (remaining <= windowMs ? 'Release' : 'Hold') : key}
                    </i>
                  </Fragment>
                )
              })}
          </span>
          <kbd>{key}</kbd>
        </button>
      ))}
      {intro > 0 && <strong className="lc-countdown">Ready · {intro}</strong>}
    </div>
  )
}

function PerformanceArea({ show }: { show: Performance }) {
  const { s, me, now, solo, free, judge } = show
  if (!me) return null
  const improv = solo?.id === me.id
  const final = improv ? seconds(solo.end - now) : 0
  const own = s.solos.find((t) => t.id === me.id)
  const wait = own ? seconds(own.start - now) : 0
  const orbit = me.difficulty === 'Very hard'
  const slide = show.holding
  return (
    <div className="lc-play">
      <div className="lc-guide">
        <b style={{ color: colors[me.role] }}>
          {roles[me.role]}
          {!free && s.song !== jam && ' · ' + me.difficulty}
          {free && me.role !== 3 && (
            <span className="lc-octave">
              <button aria-label="Octave down" disabled={show.octave < 0} onClick={() => show.shift(-1)}>
                Z −
              </button>
              {show.octave > 0 ? '+1' : show.octave}
              <button aria-label="Octave up" disabled={show.octave > 0} onClick={() => show.shift(1)}>
                X +
              </button>
            </span>
          )}
        </b>
        <span>
          {free
            ? improv
              ? final <= 3
                ? 'Back to rhythm in ' + final + 's'
                : 'Your solo · Play freely for ' + final + 's'
              : 'Hold keys or click to play'
            : wait > 0 && wait <= 4
              ? 'Your solo in ' + wait + 's'
              : orbit
                ? 'Tap as rings meet · Trace and release at the end'
                : 'D F J K · Hold until the tail hits the line'}
        </span>
        {free ? (
          <b>{s.song === jam ? me.notes : me.soloNotes} notes</b>
        ) : slide?.arc ? (
          <b className="lc-hit">
            {now >= s.start + slide.time + slide.hold - show.windowMs ? 'Release' : 'Trace'}
          </b>
        ) : judge ? (
          <b
            className={judge.points || judge.text === 'Hold' || judge.text === 'Trace' ? 'lc-hit' : 'lc-miss'}
          >
            {judge.text} {judge.points ? '+' + judge.points : ''}
          </b>
        ) : (
          <b>{me.combo}×</b>
        )}
      </div>
      {free || s.song === jam ? (
        <Instrument show={show} />
      ) : orbit ? (
        <Orbit show={show} />
      ) : (
        <Rhythm show={show} />
      )}
    </div>
  )
}

function Band({ show, send }: Panel) {
  const { s, me, now, solo, cheer } = show
  const [confirm, setConfirm] = useState(false)
  const results = s.phase === 'results'
  const isJam = s.song === jam
  const host = me?.id === s.owner
  return (
    <aside className="lc-band">
      <div className="lc-score">
        <small>{isJam ? 'Notes played' : 'Band score'}</small>
        <b>{s.audience.toLocaleString()}</b>
        {!isJam && (
          <span>
            {me?.hits} / {me?.total} hits · {me?.perfect} perfect · {me?.best}× best
          </span>
        )}
      </div>
      <h2>
        {results ? 'Set recap' : 'On stage'}
        <small>{s.players.length} / 6</small>
      </h2>
      <div className="lc-roster">
        {s.players.map((m) => {
          const Icon = icons[m.role]
          const turn = s.solos.find((t) => t.id === m.id)
          return (
            <div key={m.id} data-live={m.id === solo?.id && !results} style={hue(colors[m.role])}>
              <Icon size={21} />
              <span>
                <b>
                  {m.name}
                  {m.id === me?.id ? ' · You' : ''}
                </b>
                <small>
                  {roleName(m.role)}{' '}
                  {isJam
                    ? ''
                    : results
                      ? '· ' + m.hits + ' hits · ' + m.soloNotes + ' solo notes'
                      : !turn
                        ? '· Guest'
                        : now < turn.start
                          ? '· Solo in ' + seconds(turn.start - now) + 's'
                          : now < turn.end
                            ? '· Solo!'
                            : '· ' + m.soloNotes + ' solo notes'}
                </small>
              </span>
              <strong>{m.points.toLocaleString()}</strong>
            </div>
          )
        })}
      </div>
      {results ? (
        host ? (
          <>
            <button className="lc-main" onClick={() => send({ type: 'encore' })}>
              <Repeat size={17} /> Vote again
            </button>
            <button className="lc-end" onClick={() => send({ type: 'finish' })}>
              Finish concert
            </button>
          </>
        ) : (
          <small>Waiting for the host</small>
        )
      ) : (
        <>
          <button className="lc-cheer" onClick={() => send({ type: 'cheer' })}>
            <HandHeart size={18} />
            {cheer ? cheer + ' cheers!' : 'Cheer · Space'}
          </button>
          {host &&
            (confirm ? (
              <div className="lc-confirm">
                <button onClick={() => setConfirm(false)}>Keep playing</button>
                <button onClick={() => send({ type: 'stop' })}>End now</button>
              </div>
            ) : (
              <button className="lc-end" onClick={() => setConfirm(true)}>
                End set
              </button>
            ))}
        </>
      )}
    </aside>
  )
}

export default function Concert(p: GameProps) {
  const show = usePerformance(p)
  const { s, me, now, audio, solo, song, chart, pulses } = show
  const vote = s.phase === 'vote',
    results = s.phase === 'results'
  const current = s.players.find((m) => m.id === solo?.id)
  const title = vote ? 'Soundcheck' : s.title
  const remaining = s.end - now
  const common = { show, send: p.send }
  return (
    <div className={'s16-live lc-' + s.phase} inert={p.paused}>
      <div className="lc-shell">
        <header>
          <div>
            <span>
              <Radio size={15} /> Live concert
            </span>
            <h1>{title}</h1>
          </div>
          {audio.current?.locked && (
            <button className="lc-audio" onClick={() => audio.current?.unlock()}>
              <Volume2 size={17} /> Enable sound
            </button>
          )}
          {results ? (
            <strong>Set complete</strong>
          ) : vote ? (
            <span>
              <MicVocal size={18} /> Studio 16
            </span>
          ) : (
            <strong>{song ? song.bpm + ' BPM · ' + clock(remaining) : clock(now - s.start)}</strong>
          )}
        </header>
        <main>
          <div className="lc-left">
            <Stage
              show={s}
              now={now}
              reduced={p.reducedMotion}
              interval={chart?.interval ?? 600}
              notes={pulses}
              cheering={!!show.cheer}
            />
            {vote ? (
              <>
                <div className="lc-banner">
                  <Star size={18} />{' '}
                  {me?.difficulty === 'Very hard'
                    ? 'Aim with your mouse or touch the circles.'
                    : 'Play D F J K or tap the lanes.'}{' '}
                  Each musician gets a 12s solo.
                </div>
                <Instruments {...common} />
              </>
            ) : results ? (
              <div className="lc-recap">
                <Star size={32} />
                <h2>
                  {s.song === jam
                    ? 'Jam complete'
                    : me?.total && me.perfect === me.total
                      ? 'Perfect set!'
                      : 'Take a bow!'}
                </h2>
                <p>
                  {s.song === jam
                    ? me?.notes + ' notes played'
                    : me?.difficulty +
                      ' · ' +
                      quantity(me?.perfect ?? 0, 'perfect hit') +
                      ' · ' +
                      quantity(me?.holds ?? 0, 'hold') +
                      ' · ' +
                      quantity(me?.soloNotes ?? 0, 'solo note')}{' '}
                  · {me?.cheers} cheers sent
                </p>
              </div>
            ) : (
              <>
                <div className="lc-banner" data-on={current?.id === me?.id}>
                  <Star size={18} />
                  {s.song === jam
                    ? 'Open jam · Play together until the host ends the set'
                    : current
                      ? current.name + ' · ' + roles[current.role] + ' solo'
                      : s.solos[0]?.start > now
                        ? 'Ensemble · Everyone gets a solo'
                        : 'Finale · Finish together'}
                  {s.end > 0 && <progress max={s.end - s.start} value={Math.max(0, now - s.start)} />}
                </div>
                <PerformanceArea show={show} />
              </>
            )}
          </div>
          {vote ? <Ballot {...common} /> : <Band {...common} />}
        </main>
      </div>
    </div>
  )
}
