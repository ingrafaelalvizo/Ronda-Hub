import { useState, useEffect, useRef, useMemo } from 'react'
import {
  Clapperboard,
  Mic,
  Download,
  Play,
  RotateCw,
  Check,
  Trash,
  Send,
  Captions,
  Music,
  Film as Reel,
  Star,
  Volume2,
} from 'lucide-react'
import type { GameProps } from '../../packages/game-sdk'
import { clock, useScene, download } from '../arts/play'
import { type Film, duration, scripts, pads, tracks, modes } from './model'
import { encode, decode, save, SoundStage, filters, mix, level } from './audio'
import Scene from './Scene'
import Shorts from './Shorts'
import './cabina.css'

type Print = { film: number; lines: string[]; roles: number[]; track: number; at: number }
const storage = 'dub-club:prints:1'
function library(): Print[] {
  try {
    const v = JSON.parse(localStorage.getItem(storage) || '[]')
    if (Array.isArray(v))
      return v
        .slice(0, 5)
        .filter(
          (p) =>
            p &&
            Number.isInteger(p.film) &&
            scripts[p.film] &&
            Array.isArray(p.lines) &&
            p.lines.length >= 6 &&
            p.lines.length <= 11 &&
            p.lines.every((l: unknown) => typeof l === 'string' && l.length <= 90) &&
            Array.isArray(p.roles) &&
            p.roles.length === p.lines.length &&
            p.roles.every((r: number) => Number.isInteger(r) && r >= 0 && r <= 5) &&
            Number.isFinite(p.at) &&
            tracks[p.track],
        )
  } catch {}
  return []
}
async function poster(screen: SVGSVGElement, title: string, caption: string, cast: string) {
  const svg = screen.cloneNode(true) as SVGSVGElement
  svg.setAttribute('width', '1000')
  svg.setAttribute('height', '560')
  const img = new Image()
  img.src =
    'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(svg))
  await img.decode()
  const page = document.createElement('canvas')
  page.width = 1100
  page.height = 1000
  const g = page.getContext('2d')!
  g.fillStyle = '#211930'
  g.fillRect(0, 0, 1100, 1000)
  g.drawImage(img, 50, 185)
  g.fillStyle = '#ffcd73'
  g.textAlign = 'center'
  g.font = '900 97px "Barlow Condensed"'
  g.fillText(title, 550, 129, 996)
  g.font = 'bold 35px "Outfit Variable"'
  g.fillStyle = '#fff2cd'
  g.fillText('“' + caption + '”', 550, 823, 980)
  g.font = '600 24px "Outfit Variable"'
  g.fillStyle = '#fa917f'
  g.fillText(cast, 550, 898, 960)
  g.fillStyle = '#ffcd73'
  g.fillText('★   DUB CLUB   ★', 550, 955)
  page.toBlob((b) => {
    if (b) download(b, 'dub-club-poster.png')
  })
}
export default function Cabina(p: GameProps) {
  return p.state ? <Booth {...p} s={p.state} /> : null
}
function Booth(p: GameProps & { s: Film }) {
  const { s, me, players, send } = p
  const { time, sound } = useScene(p, 24)
  const [audio] = useState(() => new SoundStage(p.volume))
  const screen = useRef<HTMLDivElement>(null)
  const [selected, choose] = useState(() =>
    Math.max(
      0,
      s.lines.findIndex((c) => c.owner === me.id),
    ),
  )
  const [listen, accept] = useState(false),
    [clean, hide] = useState(false),
    [director, open] = useState(false)
  const [speech, edit] = useState<Record<number, string>>({})
  const [busy, setBusy] = useState(false),
    [countdown, count] = useState(0),
    [start, play] = useState(0)
  const [take, put] = useState<{ index: number; pcm: Int16Array }>()
  const [begin, trim] = useState(0),
    [end, cut] = useState(100),
    [filter, effect] = useState(0)
  const [received, store] = useState<Record<number, { version: number; pcm: Int16Array }>>({})
  const [cheer, setCheer] = useState({ at: 0, label: '' })
  const [archive, show] = useState(false),
    [prints, refresh] = useState(library)
  const [replay, setReplay] = useState<{ print: Print; start: number }>()
  const activePrint = s.phase === 'edit' ? replay : undefined
  const film = activePrint?.print.film ?? Number(p.options.film),
    movie = scripts[film]
  const battle = p.options.mode === 2,
    host = s.host === me.id,
    ready = s.ready.includes(me.id)
  const screening = s.phase === 'screen' || !!activePrint,
    vote = s.phase === 'vote'
  const pos = time - (activePrint?.start ?? s.start),
    roles = activePrint?.print.roles ?? s.roles
  const idx = screening ? Math.max(0, Math.min(roles.length - 1, Math.floor(pos / duration))) : selected
  const role = roles[idx],
    cue = s.lines[idx] ?? s.lines[0],
    mine = cue.owner === me.id
  const actor = movie.actors[role % 2]
  const text =
    activePrint?.print.lines[idx] ?? (mine && !screening && !vote ? speech[idx] : undefined) ?? cue.caption
  const can = mine && !ready && !busy && !vote && !screening && !p.paused && time < s.until
  const ms = screening ? pos - idx * duration : start ? time - start : 0
  const playing = screening || (!!start && ms < duration)
  const track = activePrint?.print.track ?? s.track
  const local = useMemo(
    () => (take?.index === idx ? mix(take.pcm, begin / 100, end / 100, filter) : undefined),
    [take, idx, begin, end, filter],
  )
  const remote =
    !activePrint &&
    listen &&
    cue.voiced &&
    !p.mutedIds?.includes(cue.owner) &&
    received[idx]?.version === cue.version
      ? received[idx].pcm
      : undefined
  const pcm = screening || vote ? remote : (local ?? remote)
  const previewSource = useRef<Int16Array | undefined>(undefined)
  useEffect(() => {
    if (previewSource.current && previewSource.current !== pcm) {
      if (!screening) {
        audio.stop()
        play(0)
      }
      previewSource.current = undefined
    }
  }, [pcm, screening, audio])
  const beat = Math.floor(pos / 500)
  const progress = playing
    ? Math.min(1, Math.max(0, ms / duration))
    : p.reducedMotion
      ? 0
      : (time % duration) / duration
  const openMouth =
    playing && ms >= 0 && pcm
      ? level(pcm, ms)
      : Math.max(0, Math.sin(progress * Math.max(12, text.length) * 3)) * (progress < 0.8 ? 0.86 : 0)
  const label = (id: string) => players.find((x) => x.id === id)?.name ?? (battle ? 'Mystery writer' : 'Cast')
  const stats = vote ? (s.votes.some(Boolean) ? s.votes : s.cheers) : []
  const award = stats.indexOf(Math.max(...stats))
  useEffect(() => () => audio.close(), [audio])
  useEffect(() => {
    audio.volume = p.paused ? 0 : p.volume
    if (audio.master) audio.master.gain.value = audio.volume
    if (p.paused) {
      audio.cancel()
      audio.stop()
    }
  }, [p.volume, p.paused, audio])
  useEffect(() => {
    p.reportPending?.(
      busy
        ? 'Recording a line. Leaving will discard your take.'
        : take
          ? 'Leaving will discard your local take.'
          : '',
    )
    return () => p.reportPending?.('')
  }, [busy, take])
  useEffect(
    () =>
      p.subscribe((e) => {
        if (e.type === 'audio' && listen)
          store((v) => ({ ...v, [e.index]: { pcm: decode(e.pcm), version: e.version } }))
        if (e.type === 'cheer')
          setCheer({ at: p.now(), label: label(e.id) + '  ' + ['Bravo!', 'Ha ha!', '★'][e.value] })
      }),
    [listen, p.subscribe, p.players],
  )
  useEffect(() => {
    if (!listen) {
      audio.stop()
      store({})
    }
  }, [listen, audio])
  useEffect(() => {
    if (!listen) return
    function requestMissing() {
      s.lines.forEach((v, i) => {
        if (v.voiced && !p.mutedIds?.includes(v.owner) && received[i]?.version !== v.version)
          send({ type: 'listen', index: i })
      })
    }
    requestMissing()
    const retry = setTimeout(requestMissing, 920)
    return () => clearTimeout(retry)
  }, [listen, s.lines, p.mutedIds, received])
  useEffect(() => {
    if (!screening || !remote || ms < 0 || p.paused) return
    audio.play(remote, ms / 1000)
    return () => audio.stop()
  }, [screening, idx, remote, ms < 0, p.paused])
  useEffect(() => {
    if (!screening || beat < 0 || p.paused) return
    audio.melody(track, beat)
    if (beat % 10 === 0 && !activePrint) audio.melody(s.pads[idx] + 1, 0, true)
    if (activePrint && pos >= roles.length * duration) setReplay(undefined)
  }, [screening, beat])
  useEffect(() => {
    if (s.phase !== 'edit') {
      audio.cancel()
      audio.stop()
      play(0)
      setReplay(undefined)
      show(false)
      open(false)
      if (vote) {
        choose(battle ? (s.ownEnding === 5 ? 6 : 5) : 0)
        audio.stop()
      }
    }
  }, [s.phase])
  function select(i: number) {
    if (busy || screening) return
    choose(i)
    play(0)
    audio.stop()
  }
  function act(type: string, extra = {}) {
    if (!p.paused) send({ type, index: idx, version: cue.version, ...extra })
  }
  async function record() {
    if (!can || !s.privateRoom || battle) return
    setBusy(true)
    play(0)
    try {
      const buffer = await audio.capture(
        () => {
          count(0)
          play(p.now())
        },
        () => {
          act('busy', { value: true })
          count(p.now() + 1500)
        },
      )
      if (!audio.disposed) {
        put({ index: idx, pcm: buffer })
        trim(0)
        cut(100)
        effect(0)
      }
    } catch (e) {
      if (!audio.disposed)
        p.notify(
          e instanceof Error && e.message.includes('HTTPS')
            ? e.message
            : 'Recording stopped. You can still use captions.',
        )
    } finally {
      if (!audio.disposed) {
        send({ type: 'busy', index: idx, version: cue.version, value: false })
        setBusy(false)
        play(0)
        count(0)
      }
    }
  }
  function preview() {
    audio.open()
    audio.stop()
    previewSource.current = pcm
    if (pcm) audio.play(pcm)
    else audio.foley(film, role)
    audio.melody(s.pads[idx] + 1, 0, true)
    play(time)
  }
  function savePrint() {
    const list = [
      { film, lines: s.lines.map((c) => c.caption), roles: s.roles, track, at: Date.now() },
      ...prints,
    ].slice(0, 5)
    try {
      localStorage.setItem(storage, JSON.stringify(list))
      refresh(list)
      p.notify('Saved on this device with captions only.')
    } catch {
      p.notify('No room to save this premiere.')
    }
  }
  const Art = film > 1 ? Shorts : Scene
  const stamp = activePrint
    ? 'Local replay'
    : screening
      ? 'On air'
      : vote
        ? 'Applause'
        : busy
          ? 'Mic booth'
          : 'Rehearsal'
  const words = text.split(' ')
  return (
    <section className={'cb' + (p.reducedMotion ? ' cb-still' : '')} inert={p.paused}>
      <header>
        <span>
          <Clapperboard /> Dub Club <em>{modes[Number(p.options.mode) || 0]}</em>
        </span>
        <div className="cb-row">
          {s.phase === 'edit' && prints.length > 0 && !screening && (
            <button disabled={busy} onClick={() => show(!archive)}>
              <Reel />
              My premieres
            </button>
          )}
          <b className={screening || busy ? 'cb-on' : ''}>● {stamp}</b>
          <strong>{clock(s.until - time)}</strong>
        </div>
      </header>
      <main>
        <article>
          <div className="cb-title">
            <h1>{movie.name}</h1>
            <span>
              {movie.year} &nbsp; / &nbsp; {roles.length * 5}s
            </span>
          </div>
          <div className="cb-screen" ref={screen}>
            <Art
              film={film}
              frame={role}
              t={screening ? Math.max(0, pos) : time}
              reduced={p.reducedMotion}
              progress={progress}
              open={openMouth}
            />
            <div className="cb-counter">
              {idx + 1} / {roles.length} · {actor}
            </div>
            {((screening && ms < 0) || countdown > time) && (
              <div className="cb-count">{Math.ceil((countdown > time ? countdown - time : -ms) / 500)}</div>
            )}
            {busy && start > 0 && (
              <strong className="cb-rec">● Recording {Math.max(0, 3 - ms / 1000).toFixed(1)}</strong>
            )}
            {!clean && (
              <div className="cb-caption">
                <span>
                  {words.map((word, i) => (
                    <b key={i} className={playing && i / words.length <= progress * 1.55 ? 'lit' : ''}>
                      {word}{' '}
                    </b>
                  ))}
                </span>
              </div>
            )}
            {time - cheer.at < 1600 && (
              <strong key={cheer.at} className="cb-cheer">
                {cheer.label}
              </strong>
            )}
            <i style={{ width: (playing ? progress * 100 : 0) + '%' }} />
          </div>
          {screening ? (
            <div className="cb-seats">
              {players.map((x, i) => (
                <span key={x.id} style={{ animationDelay: i * 0.16 + 's' }}>
                  <i style={{ background: ['#ec8576', '#92ced1', '#efcb6a'][i % 3] }}>•ᴗ•</i>
                  {x.name}
                </span>
              ))}
              <b>🍿</b>
            </div>
          ) : (
            <div className="cb-strip">
              {s.lines.map((v, i) =>
                battle && (vote ? i < 5 : i >= 5 && v.owner !== me.id) ? null : (
                  <button
                    key={i}
                    disabled={busy}
                    aria-label={'Line ' + (i + 1)}
                    aria-pressed={idx === i}
                    onClick={() => select(i)}
                  >
                    <b>
                      {battle && i >= 5 ? 'Ending ' + (i - 4) : i + 1 + ' · ' + movie.actors[s.roles[i] % 2]}
                    </b>
                    <span>
                      {v.voiced ? <Mic /> : <Captions />}
                      {v.owner === me.id ? 'You' : !v.owner && i < 5 ? 'Script' : label(v.owner)}
                    </span>
                  </button>
                ),
              )}
            </div>
          )}
        </article>
        <aside>
          {archive ? (
            <>
              <h2>My premieres</h2>
              <p>Caption replays saved on this device. Your room timer keeps running.</p>
              {prints.map((q, i) => (
                <button
                  key={i}
                  onClick={() => {
                    audio.open()
                    show(false)
                    setReplay({ print: q, start: p.now() })
                  }}
                >
                  <Play />
                  {scripts[q.film].name} · {new Date(q.at).toLocaleDateString()}
                </button>
              ))}
              <button onClick={() => show(false)}>Back to booth</button>
            </>
          ) : screening ? (
            <>
              <small>Now playing</small>
              <h2>{actor}</h2>
              <p>
                {activePrint
                  ? 'Saved caption reel'
                  : battle && idx >= 5
                    ? 'Ending ' + (idx - 4)
                    : label(cue.owner) + ' · ' + (remote ? 'Room take' : 'Captions')}
              </p>
              <div className="cb-wave">
                {Array.from({ length: 42 }, (_, i) => (
                  <i
                    key={i}
                    style={{ height: 6 + Math.abs(Math.sin(i * 8 + progress * 10)) * openMouth * 37 }}
                  />
                ))}
              </div>
              {activePrint ? (
                <button onClick={() => setReplay(undefined)}>Back to booth</button>
              ) : (
                <>
                  <small className="cb-marquee">Applause</small>
                  <div className="cb-row">
                    {['Bravo', 'Ha ha', '★'].map((t, i) => (
                      <button
                        key={t}
                        onClick={() => {
                          sound()
                          act('react', { value: i })
                        }}
                      >
                        {t}
                      </button>
                    ))}
                  </div>
                </>
              )}
            </>
          ) : vote ? (
            <>
              <small>Pick a favorite on the reel</small>
              <h2>{battle ? 'Best ending' : 'Best line'}</h2>
              <button onClick={preview}>
                <Play />
                Replay line
              </button>
              <button
                className="cb-red"
                disabled={s.selected !== undefined || idx === s.ownEnding}
                onClick={() => {
                  sound()
                  act('vote')
                }}
              >
                <Star />
                {idx === s.ownEnding
                  ? 'Your ending'
                  : s.selected === undefined
                    ? 'Vote for ' + (battle ? 'ending ' + (idx - 4) : 'line ' + (idx + 1))
                    : 'Vote cast'}
              </button>
              {stats[award] > 0 && (
                <strong>
                  ★ {s.votes.some(Boolean) ? 'Best performance' : 'Crowd favorite'} ·{' '}
                  {label(s.lines[award].owner)} · #{award + 1}
                </strong>
              )}
              <div className="cb-row">
                <button
                  onClick={() =>
                    void poster(
                      screen.current!.querySelector('svg')!,
                      movie.name,
                      text,
                      players.map((x) => x.name).join(' • '),
                    ).catch(() => p.notify('Could not export poster.'))
                  }
                >
                  <Download />
                  Poster
                </button>
                <button onClick={savePrint}>Save captions</button>
              </div>
              {host && (
                <div className="cb-row">
                  <button onClick={() => act('again')}>
                    <RotateCw />
                    Encore
                  </button>
                  <button onClick={() => act('done')}>Results</button>
                </div>
              )}
            </>
          ) : (
            <>
              <small>
                {mine ? 'Your line' : label(cue.owner)} · Cue {idx + 1}
              </small>
              <h2>{actor}</h2>
              <p>
                {ready
                  ? 'Waiting for the cast…'
                  : battle
                    ? 'Write the final joke. Everyone votes after the screening.'
                    : s.mood
                      ? 'Secret direction · ' + s.mood
                      : !mine
                        ? 'Pick a cue marked “You” to dub.'
                        : p.options.mode === 3
                          ? 'Other takes stay hidden until showtime.'
                          : 'Rewrite the caption or perform it.'}
              </p>
              {s.privateRoom ? (
                <textarea
                  aria-label="Caption"
                  maxLength={90}
                  value={text}
                  disabled={!can}
                  onChange={(e) => edit({ ...speech, [idx]: e.target.value })}
                />
              ) : (
                <select
                  aria-label="Caption"
                  disabled={!can}
                  value={text}
                  onChange={(e) => edit({ ...speech, [idx]: e.target.value })}
                >
                  {movie.lines[role].map((t) => (
                    <option key={t}>{t}</option>
                  ))}
                </select>
              )}
              <div className="cb-row">
                <button disabled={busy} onClick={preview}>
                  <Play />
                  Rehearse
                </button>
                {mine && text.trim() !== cue.caption ? (
                  <button
                    disabled={!can || !text.trim()}
                    onClick={() => {
                      act('caption', { value: text })
                      sound()
                    }}
                  >
                    <Check />
                    Apply
                  </button>
                ) : (
                  s.privateRoom &&
                  mine &&
                  !battle && (
                    <button disabled={!can} onClick={() => void record()}>
                      <Mic />
                      {busy ? 'Preparing…' : local ? 'Retake' : 'Record 3 seconds'}
                    </button>
                  )
                )}
              </div>
              {!s.privateRoom && (
                <p>Public rooms use script lines. Recording requires a private or friends room.</p>
              )}
              {local && mine && (
                <>
                  <small>Private take · trim before sharing</small>
                  <div className="cb-wave">
                    {Array.from({ length: 54 }, (_, i) => (
                      <i key={i} style={{ height: 4 + level(local, (i * local.length) / 864) * 35 }} />
                    ))}
                  </div>
                  <div className="cb-row">
                    <input
                      aria-label="Trim start"
                      type="range"
                      min={0}
                      max={end - 8}
                      value={begin}
                      onChange={(e) => trim(+e.target.value)}
                    />
                    <input
                      aria-label="Trim end"
                      type="range"
                      min={begin + 8}
                      max={100}
                      value={end}
                      onChange={(e) => cut(+e.target.value)}
                    />
                  </div>
                  <div className="cb-row">
                    <select
                      aria-label="Voice effect"
                      value={filter}
                      onChange={(e) => effect(+e.target.value)}
                    >
                      {filters.map((t, i) => (
                        <option key={t} value={i}>
                          {t}
                        </option>
                      ))}
                    </select>
                    <button
                      disabled={!can}
                      onClick={() => {
                        act('voice', { pcm: encode(local) })
                        sound()
                      }}
                    >
                      <Send />
                      Share with room
                    </button>
                    <button title="Download my take" onClick={() => save(local, idx)}>
                      <Download />
                    </button>
                  </div>
                </>
              )}
              {mine && cue.voiced && (
                <button disabled={!can} onClick={() => act('clear')}>
                  <Trash />
                  Withdraw audio
                </button>
              )}
              {host && !ready && (
                <>
                  <button aria-expanded={director} onClick={() => open(!director)}>
                    <Music />
                    Director · {tracks[track]} {director ? '−' : '+'}
                  </button>
                  {director && (
                    <>
                      <select
                        aria-label="Music"
                        value={track}
                        onChange={(e) => {
                          audio.open()
                          act('music', { value: +e.target.value })
                          audio.melody(+e.target.value, 0)
                        }}
                      >
                        {tracks.map((t, i) => (
                          <option key={t} value={i}>
                            {t}
                          </option>
                        ))}
                      </select>
                      {(!battle || idx < 5) && (
                        <div className="cb-row">
                          {pads.map((t, i) => (
                            <button
                              key={t}
                              aria-pressed={s.pads[idx] === i}
                              onClick={() => {
                                audio.open()
                                audio.melody(i + 1, 0, true)
                                act('pad', { value: s.pads[idx] === i ? -1 : i })
                              }}
                            >
                              {t}
                            </button>
                          ))}
                        </div>
                      )}
                    </>
                  )}
                </>
              )}
              <button
                className="cb-red"
                disabled={
                  busy ||
                  (!ready &&
                    s.lines.some(
                      (v, i) =>
                        v.owner === me.id && speech[i] !== undefined && speech[i].trim() !== v.caption,
                    ))
                }
                onClick={() => {
                  audio.open()
                  sound(450)
                  act('ready', { value: !ready })
                }}
              >
                <Clapperboard />
                {ready ? 'Keep editing' : 'Ready for premiere'} · {s.ready.length}/{players.length}
              </button>
            </>
          )}
          <label>
            <input type="checkbox" checked={!clean} onChange={() => hide(!clean)} />
            Show captions
          </label>
          {s.privateRoom && !battle && !activePrint && (
            <label>
              <input
                type="checkbox"
                checked={listen}
                onChange={() => {
                  audio.open()
                  accept(!listen)
                }}
              />
              <Volume2 size={16} />
              Listen to shared voices
            </label>
          )}
        </aside>
      </main>
    </section>
  )
}
