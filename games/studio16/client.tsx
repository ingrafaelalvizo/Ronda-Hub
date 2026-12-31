import { useEffect, useReducer, useState, type CSSProperties } from 'react'
import {
  Piano,
  WandSparkles,
  Guitar,
  Drum,
  AudioWaveform,
  AudioLines,
  Mic,
  Play,
  Pause,
  Square,
  Repeat,
  Timer,
  Save,
  Download,
  Undo2,
  Redo2,
  SlidersHorizontal,
  Settings2,
  X,
  VolumeX,
  Users,
  Headphones,
  ChevronDown,
  ChevronUp,
  ListMusic,
  Radio,
  Upload,
  FolderOpen,
  Plus,
  Minus,
  MonitorSpeaker,
} from 'lucide-react'
import type { GameProps } from '../../packages/game-sdk'
import { Session } from './session'
import { peak } from './audio'
import { download } from './format'
import { TRACKS, COLORS, DRUMS, PPQ, clamp, position, loopSize, tickRate, type Mix } from './shared'
import { Roll, Timeline } from './Editor'
import Room from './Room'
import Concert from './concert/Concert'
import { patterns } from './shared'
import './studio.css'

const icons = [Piano, Guitar, Guitar, Drum, AudioWaveform, AudioLines, Mic, Mic]
const keyLabel = (code: string) => code.replace('Key', '').replace('Digit', '').replace('Semicolon', ';')
function Meter({ level }: { level: number }) {
  return (
    <span
      className="s16-meter"
      title={level >= 0.995 ? 'Clipping' : Math.round(20 * Math.log10(Math.max(0.00001, level))) + ' dB'}
    >
      <i
        style={{
          width: Math.min(100, Math.sqrt(level) * 100) + '%',
          background: level >= 0.995 ? '#ff675f' : undefined,
        }}
      />
    </span>
  )
}
function Rack({ x, edit }: { x: Session; edit: boolean }) {
  const levels = x.levels
  return (
    <div className="s16-rack">
      <div className="s16-rack-title">
        Tracks <b>08</b>
      </div>
      <div className="s16-tracks">
        {TRACKS.map((name, i) => {
          const Icon = icons[i],
            t = x.p.tracks[i]
          const musicians = x.props.players.filter((m) => x.s.artists[m.id]?.track === i)
          const recording = musicians.some((m) => x.s.artists[m.id]?.recording)
          return (
            <div
              className={'s16-strip ' + (x.track === i ? 'chosen' : '')}
              key={i}
              style={{ '--color': COLORS[i] } as CSSProperties}
            >
              <button
                onClick={() => x.choose(i)}
                aria-label={name}
                aria-pressed={x.track === i}
                title={musicians.map((m) => m.name).join(', ') || name}
              >
                <span className="s16-instrument">
                  <Icon />
                </span>
                <span>
                  <strong>{name}</strong>
                  {!edit && (
                    <small>
                      {recording
                        ? 'Recording…'
                        : musicians.map((m) => (m.id === x.me ? 'You' : m.name)).join(' · ') ||
                          (i >= 6
                            ? 'Audio'
                            : t.notes.length
                              ? t.notes.length + (t.notes.length === 1 ? ' note' : ' notes')
                              : 'Free play')}
                    </small>
                  )}
                </span>
              </button>
              {recording && <b className="s16-dot" />}
              {edit ? (
                <>
                  {(['mute', 'solo'] as const).map((k) => (
                    <button
                      key={k}
                      title={k === 'mute' ? 'Mute' : 'Solo'}
                      aria-pressed={t[k]}
                      onClick={() => x.send({ type: 'mix', index: i, mix: { [k]: !t[k] } })}
                    >
                      {k === 'mute' ? 'M' : 'S'}
                    </button>
                  ))}
                </>
              ) : (
                <Meter level={levels[i]} />
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}
function Keys({ x, active }: { x: Session; active: number[] }) {
  const drum = x.track === 3
  let white = 0
  return (
    <div className={drum ? 's16-pads' : 's16-keys'}>
      {x.mapping.slice(0, drum ? 8 : 17).map((code, i) => {
        const black = !drum && [1, 3, 6, 8, 10].includes(i % 12)
        const left = white - (black ? 0.33 : 0)
        if (!black) white++
        const pitch = x.base + i
        return (
          <button
            key={code}
            aria-label={'Play instrument ' + keyLabel(code)}
            className={(black ? 'black ' : '') + (active.includes(pitch) ? 'pressed' : '')}
            style={drum ? {} : { left: left * 10 + '%' }}
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId)
              x.play(pitch)
            }}
            onLostPointerCapture={() => x.off(pitch)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.repeat) x.play(pitch)
            }}
            onKeyUp={(e) => {
              if (e.key === 'Enter') x.off(pitch)
            }}
          >
            {drum && <b>{DRUMS[i]}</b>}
            <span>{keyLabel(code)}</span>
          </button>
        )
      })}
    </div>
  )
}
function UploadAudio({ x }: { x: Session }) {
  return (
    <label className="s16-file">
      <Upload /> Import
      <input
        type="file"
        accept="audio/*"
        disabled={x.locked || x.readOnly}
        onChange={(e) => {
          const file = e.target.files?.[0]
          if (file) void x.importSound(file)
          e.target.value = ''
        }}
      />
    </label>
  )
}
function Input({ x }: { x: Session }) {
  const mic = x.mic,
    level = peak(mic.level)
  return (
    <div className="s16-input">
      <div className="s16-tools">
        <button
          disabled={x.locked}
          aria-pressed={!!mic.stream}
          onClick={() => (mic.stream ? mic.close() : void x.openMic())}
        >
          <Mic />
          {mic.stream ? 'Disconnect' : 'Test input'}
        </button>
        <select
          title="Input device"
          value={x.input}
          disabled={x.locked}
          onChange={(e) => {
            x.input = e.target.value
            void x.openMic()
          }}
        >
          <option value="">Default</option>
          {x.devices.map((d, i) => (
            <option key={d.deviceId} value={d.deviceId}>
              {d.label || 'Input ' + (i + 1)}
            </option>
          ))}
        </select>
        <Meter level={level} />
        {level >= 0.995 && <strong>Clipping detected</strong>}
        <button
          title="Use headphones to avoid feedback"
          disabled={!mic.monitor}
          aria-pressed={Boolean(mic.monitor?.gain.value)}
          onClick={() => {
            if (mic.monitor) mic.monitor.gain.value = mic.monitor.gain.value ? 0 : x.props.volume
          }}
        >
          <Headphones /> Monitor
        </button>
        <label>
          Offset (ms){' '}
          <input
            type="number"
            min="-500"
            max="500"
            value={x.compensation}
            onChange={(e) => (x.compensation = clamp(+e.target.value, -500, 500))}
          />
        </label>
        <button
          title="Estimate from browser output latency"
          onClick={() => (x.compensation = Math.round(1000 * ((x.c.outputLatency || 0) + x.c.baseLatency)))}
        >
          Estimate
        </button>
      </div>
      <p>
        Recording shares your take with the room. Monitor locally using headphones. Failed uploads stay on
        this device for up to 24 hours and are cleared on return.
      </p>
    </div>
  )
}
function Tempo({ x }: { x: Session }) {
  const p = x.p
  const update = (bpm = p.bpm, bars = p.bars, meter = p.meter) =>
    x.send({ type: 'tempo', bpm: clamp(Math.round(bpm), 60, 200), bars, meter })
  return (
    <>
      <label>
        Tempo{' '}
        <input
          key={p.bpm}
          type="number"
          min="60"
          max="200"
          defaultValue={p.bpm}
          onBlur={(e) => update(+e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.currentTarget.blur()
          }}
        />{' '}
        BPM
      </label>
      <label>
        Bars
        <select value={p.bars} onChange={(e) => update(p.bpm, +e.target.value)}>
          {[2, 4, 8].map((n) => (
            <option key={n}>{n}</option>
          ))}
        </select>
      </label>
      <label>
        Time signature
        <select value={p.meter} onChange={(e) => update(p.bpm, p.bars, +e.target.value)}>
          {[3, 4].map((n) => (
            <option value={n} key={n}>
              {n}/4
            </option>
          ))}
        </select>
      </label>
      <label>
        <input type="checkbox" checked={x.count} onChange={() => (x.count = !x.count)} />
        One-bar count-in
      </label>
      <small>Tempo and meter changes restart the playhead. Notes outside the loop are kept.</small>
    </>
  )
}
function LiveAudio({ x }: { x: Session }) {
  const v = x.voice
  return (
    <>
      <small>
        Live audio between players in a private or friends room. Connecting may expose your network address to
        other players. This audio stays out of recordings and mixes.
      </small>
      {!v.available ? (
        <small>Live audio needs a private or friends room and WebRTC support.</small>
      ) : !v.session ? (
        <button className="primary" onClick={() => v.join()}>
          Join to listen
        </button>
      ) : (
        <>
          {v.live ? (
            <>
              <strong>{v.muted ? 'Mic muted' : 'Broadcasting live'}</strong>
              <Meter level={peak(v.level)} />
              <button onClick={() => v.toggle()}>{v.muted ? 'Unmute mic' : 'Mute mic'}</button>
              <button onClick={() => v.stopMic()}>Stop broadcast</button>
            </>
          ) : (
            !x.readOnly && (
              <>
                <label>
                  <input type="checkbox" checked={v.echo} onChange={(e) => (v.echo = e.target.checked)} />
                  Echo and noise cancellation
                </label>
                <button
                  className="primary"
                  disabled={v.waiting || !x.s.voice[x.me]}
                  onClick={() => void v.broadcast(x.input)}
                >
                  <Mic />
                  {v.waiting ? 'Connecting…' : 'Broadcast mic'}
                </button>
              </>
            )
          )}
          {v.peers.size === 0 && <small>Waiting for someone else to join.</small>}
          {Array.from(v.peers.values()).map((peer) => {
            const state = x.s.voice[peer.id]
            return (
              <div key={peer.id} className="s16-voice" data-state={peer.pc.connectionState}>
                <div className="s16-line">
                  <span>
                    {x.props.players.find((m) => m.id === peer.id)?.name} ·{' '}
                    {peer.failed
                      ? 'Offline'
                      : peer.pc.connectionState !== 'connected'
                        ? 'Connecting…'
                        : state?.muted
                          ? 'Muted'
                          : state?.live
                            ? 'Live'
                            : 'Listening'}
                  </span>
                  <button onClick={() => v.mutePeer(peer)}>{peer.paused ? 'Listen' : 'Mute'}</button>
                </div>
                <Meter level={peak(peer.level)} />
              </div>
            )
          })}
          <button onClick={() => v.leave()}>Leave channel</button>
        </>
      )}
      <small>
        Wear headphones. Choose Input 1 or 2. Some networks require TURN for live audio. Track recording is
        still available.
      </small>
    </>
  )
}
function Chain({ x, close }: { x: Session; close: () => void }) {
  const [pattern, setPattern] = useState(0)
  const [offset, setOffset] = useState(0)
  const chain = x.s.challenge
  const host = x.s.owner === x.me
  const run = (run: string) => {
    x.resume()
    x.send({ type: 'challenge', run })
  }
  const who = (id: string) => x.props.players.find((p) => p.id === id)?.name || 'Player'
  if (!chain)
    return (
      <>
        <p>
          One player records a two-bar sound. Another makes a beat from it. A third plays on top. Compare the
          original with the mix.
        </p>
        <small>
          This uses Input 1 and the sampler. The loop becomes two bars during the challenge. New takes are
          saved.
        </small>
        {host ? (
          <button className="primary" disabled={x.locked} onClick={() => run('start')}>
            Start challenge
          </button>
        ) : (
          <small>The owner can start with three musicians.</small>
        )}
      </>
    )
  const source = chain.first
  const compare = (
    <div className="s16-tools">
      <button aria-pressed={!!chain.original} onClick={() => run('original')}>
        First take
      </button>
      <button aria-pressed={!chain.original} onClick={() => run('mix')}>
        Mix
      </button>
    </div>
  )
  return (
    <>
      <b>1 · {source ? 'Recorded by ' + who(source.author) : 'Record a sound'}</b>
      {!source && (
        <>
          <small>
            Clap or tap a table. Press Record and wait for the loop to end. Only your input is recorded.
          </small>
          <button
            disabled={x.locked || x.readOnly}
            onClick={() => {
              x.choose(6)
              close()
            }}
          >
            Choose Input 1
          </button>
        </>
      )}
      <b>2 · {chain.beatBy ? 'Beat by ' + who(chain.beatBy) : 'Make a beat from the sound'}</b>
      {source &&
        !chain.beatBy &&
        (source.author === x.me ? (
          <small>A second player must choose a rhythm here.</small>
        ) : (
          <>
            <label>
              Pattern
              <select value={pattern} onChange={(e) => setPattern(+e.target.value)}>
                {patterns.map((p, i) => (
                  <option value={i} key={p.name}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Hit offset
              <input
                aria-label="Hit offset"
                type="range"
                min="0"
                max={Math.max(0, source.length - 0.02)}
                step=".01"
                value={offset}
                onChange={(e) => setOffset(+e.target.value)}
              />
              {offset.toFixed(2)} s
            </label>
            <button
              disabled={!x.bank.has(source.blob)}
              onClick={() => {
                x.resume()
                x.graph.play(x.p, 6, 60, 1, x.c.currentTime, undefined, {
                  ...source,
                  offset: source.offset + offset,
                  length: Math.min(0.22, source.length - offset),
                })
              }}
            >
              Preview hit
            </button>
            <small>Current sampler notes will become an earlier take.</small>
            <button
              className="primary"
              disabled={x.locked || x.readOnly}
              onClick={() => x.send({ type: 'beat', pattern, offset, rev: x.p.tracks[5].rev })}
            >
              Create beat
            </button>
          </>
        ))}
      <b>3 · {chain.instrumentBy ? 'Played by ' + who(chain.instrumentBy) : 'Add an instrumental part'}</b>
      {chain.beatBy && !chain.instrumentBy && (
        <small>
          A third player records piano, bass, guitar, drums or synth. Press Finish take when done.
        </small>
      )}
      {chain.instrumentBy && (
        <>
          <strong>Challenge complete!</strong>
          <small>Switch between versions for everyone.</small>
          {compare}
        </>
      )}
      {host && (
        <button disabled={x.locked} onClick={() => run('end')}>
          Back to free play
        </button>
      )}
    </>
  )
}
function Panel({ x, name, close }: { x: Session; name: string; close: () => void }) {
  const [title, setTitle] = useState(x.p.title)
  const p = x.p,
    t = x.t
  const mix = (m: Partial<Mix>) => x.send({ type: 'mix', index: x.track, mix: m })
  return (
    <div className="s16-panel" role="region" aria-label={name}>
      <div className="s16-paneltitle">
        <strong>{name}</strong>
        <button title="Close" onClick={close}>
          <X />
        </button>
      </div>
      {name === 'Tempo' && <Tempo x={x} />}
      {name === 'Relay challenge' && <Chain x={x} close={close} />}
      {name === 'Live audio' && <LiveAudio x={x} />}
      {name === 'Mixer' && (
        <>
          <strong style={{ color: COLORS[x.track] }}>{TRACKS[x.track]}</strong>
          <Meter level={peak(x.graph.channels[x.track].level)} />
          <div className="s16-tools">
            <button aria-pressed={t.mute} onClick={() => mix({ mute: !t.mute })}>
              Mute
            </button>
            <button aria-pressed={t.solo} onClick={() => mix({ solo: !t.solo })}>
              Solo
            </button>
          </div>
          {(['gain', 'pan', 'reverb', 'delay'] as const).map((k, i) => (
            <label key={k}>
              {['Gain', 'Pan', 'Reverb', 'Delay'][i]}{' '}
              <input
                type="range"
                min={k === 'pan' ? -100 : 0}
                max={k === 'gain' ? 150 : 100}
                value={Math.round(t[k] * 100)}
                onChange={(e) => mix({ [k]: +e.target.value / 100 })}
              />
              {Math.round(t[k] * 100)}%
            </label>
          ))}
          <small>Master · 3 dB headroom</small>
          <Meter level={peak(x.graph.master)} />
        </>
      )}
      {name === 'Session' && (
        <>
          <label>
            Project{' '}
            <input
              aria-label="Project name"
              maxLength={48}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </label>
          <button
            className="primary"
            disabled={!title.trim() || x.readOnly}
            onClick={() => {
              x.send({ type: 'save', title })
              close()
            }}
          >
            <Save />
            Save project
          </button>
          <small>
            {p.saved
              ? 'Last saved · ' + new Date(p.saved).toLocaleString('en-US')
              : 'Autosaved to the owner’s project.'}
          </small>
          {x.props.players.map((m) => (
            <div className="s16-line" key={m.id}>
              <span>
                {m.name} <small>{x.s.artists[m.id]?.ready ? 'Ready' : 'Loading'}</small>
              </span>
              {m.id === x.s.owner ? (
                'Owner'
              ) : x.me === x.s.owner ? (
                <button
                  onClick={() => x.send({ type: 'role', user: m.id, listener: !p.listeners.includes(m.id) })}
                >
                  {p.listeners.includes(m.id) ? 'Allow editing' : 'Make listener'}
                </button>
              ) : p.listeners.includes(m.id) ? (
                'Listener'
              ) : (
                'Editor'
              )}
            </div>
          ))}
          <small>
            Editors can play and modify all tracks. The owner can reopen private sessions by creating a room
            with the same profile.
          </small>
          {x.me === x.s.owner && (
            <button disabled={x.locked} onClick={() => x.send({ type: 'end' })}>
              Save and end session
            </button>
          )}
        </>
      )}
      {name === 'Export' && (
        <>
          <small>One full loop with effects tails. Excludes the metronome and local monitor.</small>
          <label>
            <input
              type="checkbox"
              checked={!!p.exportOK[x.me]}
              onChange={(e) => x.send({ type: 'consent', agree: e.target.checked })}
            />
            Let the party export my takes
          </label>
          {x.props.players
            .filter((m) => m.id !== x.me)
            .map((m) => (
              <small key={m.id}>
                {m.name} · {p.exportOK[m.id] ? 'Allowed' : 'No permission'}
              </small>
            ))}
          <button className="primary" disabled={x.rendering} onClick={() => void x.export('wav')}>
            <Download />
            {x.rendering ? 'Exporting…' : 'Stereo WAV mix'}
          </button>
          <button disabled={x.rendering} onClick={() => void x.export('track')}>
            WAV · {TRACKS[x.track]}
          </button>
          <button onClick={() => void x.export('midi')}>All notes · MIDI</button>
          <small>
            Local bank v1 · FluidR3 GM by Frank Wen, MIDI.js by Benjamin Gleitzman (CC BY 3.0) and SuperSonic
            (CC0).
          </small>
        </>
      )}
      {name === 'Keyboard and connection' && (
        <>
          <label>
            Playback
            <select value={x.mode} onChange={(e) => (x.mode = e.target.value)}>
              <option value="direct">Direct</option>
              <option value="jam">Synced jam</option>
            </select>
          </label>
          <small>
            {x.mode === 'jam'
              ? 'During playback, your friends’ notes start on the selected subdivision.'
              : 'You hear your own instrument immediately and friends with a small delay.'}{' '}
            For joint recording, choose different tracks and press Record. Takes keep their original timing.
          </small>
          {x.mode === 'jam' ? (
            <label>
              Friends’ input
              <select value={x.subdivision} onChange={(e) => (x.subdivision = e.target.value)}>
                <option value="beat">Next beat</option>
                <option value="bar">Next bar</option>
                <option value="loop">Next loop</option>
              </select>
            </label>
          ) : (
            <label>
              Latency
              <input
                type="range"
                min="0"
                max="250"
                value={x.latency}
                onChange={(e) => (x.latency = +e.target.value)}
              />
              {x.latency} ms
            </label>
          )}
          <small>
            RTT {x.props.ping} ms · Jitter {x.jitter} ms · Drift {x.clock.drift} ms
          </small>
          <button onClick={() => void x.midiOn()}>{x.midiReady ? 'MIDI connected' : 'Connect MIDI'}</button>
          <small>{x.rebind >= 0 ? 'Press the new key or Esc.' : 'Select a key to remap it.'}</small>
          <div className="s16-rebind">
            {x.mapping.map((code, i) => (
              <button key={code} aria-pressed={x.rebind === i} onClick={() => (x.rebind = i)}>
                {keyLabel(code)}
              </button>
            ))}
          </div>
          <button onClick={x.panic}>
            <VolumeX /> Panic · stop all voices
          </button>
        </>
      )}
    </div>
  )
}

function Desk(props: GameProps) {
  const [x, setSession] = useState<Session>()
  useEffect(() => {
    props.reportPending?.(
      x?.locked
        ? x.uploading
          ? 'Audio is uploading. Wait until the take is saved.'
          : 'Finish your take before leaving to keep it.'
        : '',
    )
  }, [x?.locked, x?.uploading])
  const [, draw] = useReducer((n) => n + 1, 0)
  const [edit, setEdit] = useState(false),
    [panel, setPanel] = useState('')
  const [expanded, expand] = useState(false)
  useEffect(() => {
    const live = new Session(props, draw)
    setSession(live)
    return () => live.dispose()
  }, [props.matchId])
  if (!x || x.stopped) return null
  x.props = props
  const { p, s, t } = x
  const pop = (name = '') => {
    x.rebind = -1
    setPanel(panel === name ? '' : name)
  }
  const tick = x.tick,
    at = position(s, props.now())
  const stamp =
    String(Math.floor(tick / (PPQ * p.meter)) + 1).padStart(2, '0') +
    ' · ' +
    ((Math.floor(tick / PPQ) % p.meter) + 1)
  const notes = Array.from(x.graph.voices)
    .filter((v) => v.start <= x.c.currentTime && v.end > x.c.currentTime)
    .map((v) => ({ track: v.index, pitch: v.pitch }))
  const master = peak(x.graph.master),
    recording = !!x.artist?.recording
  const performers = props.players.map((m) => ({
    name: m.name,
    avatar: m.avatar,
    track: s.artists[m.id]?.track ?? 0,
  }))
  const pending = x.pending
  const queued = x.mode === 'jam' ? x.upcoming : undefined
  const running = s.transport.playing || !!s.transport.waitingUntil
  return (
    <section
      className={'s16 ' + (edit ? 's16-edit ' : '') + (expanded && edit ? 's16-expand' : '')}
      style={{ '--color': COLORS[x.track] } as CSSProperties}
    >
      <div className="s16-toolbar">
        <div className="s16-switch">
          <button aria-pressed={!edit} onClick={() => setEdit(false)}>
            <MonitorSpeaker />
            Studio
          </button>
          <button aria-pressed={edit} onClick={() => setEdit(true)}>
            <ListMusic />
            Edit
          </button>
        </div>
        <div className="s16-tools">
          <button
            aria-label={running ? 'Pause' : 'Play'}
            title="Play / pause"
            className="s16-play"
            onClick={() => x.transport(running ? 'pause' : 'play')}
          >
            {running ? <Pause /> : <Play />}
          </button>
          <button
            aria-label="Stop"
            title="Stop"
            onClick={() => {
              if (recording) {
                void x.finish().then(() => x.transport('stop'))
              } else x.transport('stop')
            }}
          >
            <Square fill="currentColor" />
          </button>
          <button
            className={'s16-record ' + (recording ? 'on' : '')}
            disabled={x.readOnly || x.uploading}
            onClick={() => void x.record()}
          >
            <i />
            {recording ? 'Finish take' : 'Record'}
          </button>
          <output className="s16-clock">{at < 0 ? '− ' + Math.ceil(-at / PPQ) : stamp}</output>
          <button title="Loop" aria-pressed={s.transport.loop} onClick={() => x.transport('loop')}>
            <Repeat />
          </button>
          <button title="Metronome" aria-pressed={x.metronome} onClick={() => (x.metronome = !x.metronome)}>
            <Timer />
          </button>
          <button title="Tempo and meter" onClick={() => pop('Tempo')}>
            {p.bpm} BPM <small>{p.meter}/4</small>
            <ChevronDown />
          </button>
        </div>
        <div className="s16-tools">
          <button title="Undo" disabled={!s.undo} onClick={() => x.send({ type: 'history', redo: false })}>
            <Undo2 />
          </button>
          <button title="Redo" disabled={!s.redo} onClick={() => x.send({ type: 'history', redo: true })}>
            <Redo2 />
          </button>
          <button
            title="Save"
            className="s16-save"
            onClick={() => x.send({ type: 'save', title: p.title })}
            disabled={x.readOnly}
          >
            <Save />
            Save
          </button>
          <button title="Export" className="primary" onClick={() => pop('Export')}>
            <Download />
            Export
          </button>
        </div>
      </div>
      <div className="s16-body">
        <Rack x={x} edit={edit} />
        {edit ? (
          <Timeline x={x} />
        ) : (
          <div className="s16-room">
            <Room
              artists={performers}
              notes={notes}
              track={x.track}
              choose={x.choose}
              level={master}
              saved={Boolean(p.saved)}
            />
          </div>
        )}
        {panel && <Panel key={panel} name={panel} x={x} close={() => pop()} />}
      </div>
      <div className="s16-controls">
        <div className="s16-tools">
          <strong style={{ color: COLORS[x.track] }}>{TRACKS[x.track]}</strong>
          {x.track >= 5 && <UploadAudio x={x} />}
          {!edit && x.track < 6 && (
            <>
              {x.track !== 3 && (
                <>
                  <label>
                    Octave{' '}
                    <button title="Octave down" onClick={() => (x.octave = Math.max(-2, x.octave - 1))}>
                      <Minus />
                    </button>
                    {Math.floor(x.base / 12) - 1}
                    <button title="Octave up" onClick={() => (x.octave = Math.min(2, x.octave + 1))}>
                      <Plus />
                    </button>
                  </label>
                  <button
                    aria-pressed={x.sustain}
                    onClick={() => {
                      x.sustain = !x.sustain
                      if (!x.sustain) x.release()
                    }}
                  >
                    Sustain
                  </button>
                </>
              )}
              <label>
                Velocity{' '}
                <input
                  type="range"
                  min="1"
                  max="100"
                  value={x.velocity * 100}
                  onChange={(e) => (x.velocity = +e.target.value / 100)}
                />
              </label>
            </>
          )}
          <select
            title="Record mode"
            value={x.overdub ? 'add' : 'new'}
            onChange={(e) => (x.overdub = e.target.value === 'add')}
          >
            <option value="add">Overdub</option>
            <option value="new">New take</option>
          </select>
          {t.takes.length > 0 && (
            <select
              value=""
              title="Restore take"
              onChange={(e) => x.send({ type: 'take', index: x.track, rev: t.rev, take: +e.target.value })}
            >
              <option disabled value="">
                Takes
              </option>
              {t.takes.map((_, i) => (
                <option key={i} value={i}>
                  Previous {i + 1}
                </option>
              ))}
            </select>
          )}
          {edit && (
            <button title="Expand editor" onClick={() => expand(!expanded)}>
              {expanded ? <ChevronDown /> : <ChevronUp />}
            </button>
          )}
        </div>
        <div className="s16-tools">
          <button
            className={x.voice.live && !x.voice.muted ? 's16-onair' : ''}
            title="Live audio"
            aria-pressed={!!x.voice.session}
            onClick={() => pop('Live audio')}
          >
            <Radio />
            {x.voice.live ? (x.voice.muted ? 'Muted' : 'Live') : x.voice.session ? 'Listening' : 'Live audio'}
          </button>
          <button onClick={() => pop('Session')} title="Project and musicians">
            <Users />
            {props.players.length}
          </button>
          <button title="Keyboard and connection" onClick={() => pop('Keyboard and connection')}>
            <Settings2 />
          </button>
          <button onClick={() => pop('Mixer')}>
            <SlidersHorizontal />
            Mixer
          </button>
        </div>
      </div>
      {edit ? (
        <Roll x={x} key={x.track} />
      ) : x.track >= 6 ? (
        <Input x={x} />
      ) : (
        <Keys x={x} active={notes.filter((n) => n.track === x.track).map((n) => n.pitch)} />
      )}
      <div className="s16-footer">
        <button title="Project details" onClick={() => pop('Session')}>
          <FolderOpen />
          {p.title}
        </button>
        {s.challenge && (
          <button
            title="Relay challenge"
            onClick={() => pop('Relay challenge')}
            style={{ color: s.challenge ? '#ffbd76' : undefined }}
          >
            <WandSparkles />
            {s.challenge
              ? s.challenge.instrumentBy
                ? 'Compare mix'
                : s.challenge.beatBy
                  ? '3 · Instrument'
                  : s.challenge.first
                    ? '2 · Beat'
                    : '1 · Sound'
              : 'Relay challenge'}
          </button>
        )}
        {x.uploading ? (
          <span>Uploading audio…</span>
        ) : pending ? (
          <button onClick={() => download(pending.data, 'Recover ' + pending.name + '.wav')}>
            Download pending take
          </button>
        ) : s.transport.waitingUntil ? (
          <span>Waiting for party audio…</span>
        ) : queued ? (
          <span>
            {TRACKS[queued.index]} starts in{' '}
            {Math.ceil(((queued.start - x.c.currentTime) * tickRate(p)) / PPQ)} beats
          </span>
        ) : x.readOnly ? (
          'Listener'
        ) : x.c.state !== 'running' ? (
          <button onClick={x.resume}>Enable audio</button>
        ) : (
          <span>
            {x.fallback
              ? 'Partial bank · synth fallback'
              : x.ready < 1
                ? 'Loading sound bank ' + Math.round(100 * x.ready) + '%'
                : x.track < 6
                  ? 'Play the marked keys to start'
                  : 'Wear headphones while monitoring'}
          </span>
        )}
        <span>
          {Math.round(loopSize(p) / tickRate(p))} s · {p.bars} bars
        </span>
        <span>
          <Radio />
          {x.mode === 'jam' ? 'Jam' : 'Direct'} · {props.ping} ms
        </span>
        <span>
          {master > 0.995 ? 'Clipping!' : 'Master'}
          <Meter level={master} />
        </span>
      </div>
    </section>
  )
}
export default function StudioGame(props: GameProps) {
  if (typeof AudioContext === 'undefined' || typeof OfflineAudioContext === 'undefined')
    return (
      <div className="s16-center">
        <div>
          <h2>Web Audio is unavailable in this browser</h2>
          <p>Open Studio 16 in Chrome or Firefox to play, record and export music.</p>
          <button className="soft" onClick={props.leave}>
            Leave room
          </button>
        </div>
      </div>
    )
  if (props.state?.concert) return <Concert key={props.matchId} {...props} />
  return props.state?.project ? (
    <Desk key={props.matchId} {...props} />
  ) : (
    <div className="s16-center">Preparing studio…</div>
  )
}
