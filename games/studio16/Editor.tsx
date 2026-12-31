import { memo, useEffect, useRef, useState, type PointerEvent } from 'react'
import { Copy, Scissors, Trash2, ZoomIn, ZoomOut } from 'lucide-react'
import {
  PPQ,
  COLORS,
  DRUMS,
  TRACKS,
  clamp,
  loopSize,
  quantize,
  split,
  tickRate,
  uid,
  type Clip,
  type Note,
  type Track,
} from './shared'
import type { Session } from './session'

const pct = (at: number, len: number) => (at * 100) / len + '%'
const Wave = memo(function Wave({ b, c, color }: { b?: AudioBuffer; c: Clip; color: string }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    if (!canvas.current || !b) return
    const ctx = canvas.current.getContext('2d')!
    const pcm = b.getChannelData(0)
    ctx.clearRect(0, 0, 900, 120)
    ctx.fillStyle = color
    const dx = (c.length * b.sampleRate) / 900
    for (let i = 0; i < 900; i++) {
      const at = Math.floor(c.offset * b.sampleRate + i * dx)
      let peak = 0
      for (let j = at; j < Math.min(at + dx, pcm.length); j++) peak = Math.max(peak, Math.abs(pcm[j]))
      ctx.fillRect(i, 60 - peak * 59, 1, Math.max(1, peak * 118))
    }
  }, [b, c, color])
  return (
    <canvas
      width="900"
      height="120"
      ref={canvas}
      style={{ width: '100%', height: '100%', display: 'block' }}
    />
  )
})

function Ruler({ x }: { x: Session }) {
  return (
    <div
      className="s16-ruler"
      title="Click to place playhead"
      onClick={(e) => {
        const { x: left, width } = e.currentTarget.getBoundingClientRect()
        x.transport('seek', Math.floor(((e.clientX - left) / width) * loopSize(x.p)))
      }}
    >
      {Array.from({ length: x.p.bars }, (_, i) => (
        <span key={i}>{i + 1}</span>
      ))}
    </div>
  )
}
export function Timeline({ x }: { x: Session }) {
  const p = x.p,
    len = loopSize(p)
  return (
    <div className="s16-timeline">
      <Ruler x={x} />
      <div className="s16-lanes">
        {p.tracks.map((t, i) => (
          <button
            key={i}
            className={i === x.track ? 'chosen' : ''}
            aria-label={'Edit ' + TRACKS[i]}
            onClick={() => x.choose(i)}
            style={{ color: COLORS[i], backgroundSize: pct(PPQ, len) + ' 100%' }}
          >
            {t.clips.map((c) => (
              <span key={c.id} style={{ left: pct(c.at, len), width: pct(c.length * tickRate(p), len) }}>
                <Wave b={x.bank.get(c.blob)} c={c} color={COLORS[i]} />
              </span>
            ))}
            {[...t.notes, ...(x.draft?.track === i ? x.draft.notes : [])].map((n) => (
              <i
                key={n.id}
                style={{
                  left: pct(n.at, len),
                  top: 80 - ((n.pitch % 24) / 24) * 74 + '%',
                  width: pct(n.duration, len),
                }}
              />
            ))}
            {!t.clips.length && !t.notes.length && !x.draft && i === x.track && (
              <small>{i < 6 ? 'Play and record or draw notes below' : 'Record or import audio'}</small>
            )}
          </button>
        ))}
        <div className="s16-playhead" style={{ left: pct(x.tick, len) }} />
      </div>
    </div>
  )
}

function AudioEditor({ x }: { x: Session }) {
  const [id, select] = useState('')
  const [cut, setCut] = useState(50)
  const t = x.t,
    c = t.clips.find((c) => c.id === id) ?? t.clips[0],
    rate = tickRate(x.p),
    len = loopSize(x.p)
  if (!c)
    return (
      <div className="s16-center">Record an input or import audio from the instrument.</div>
    )
  const source = x.bank.get(c.blob)
  const update = (clips: Clip[]) =>
    x.edit({ notes: t.notes, clips: t.clips.flatMap((a) => (a.id === c.id ? clips : [a])) })
  return (
    <div className="s16-audioeditor">
      <div className="s16-tools">
        <select aria-label="Clip" value={c.id} onChange={(e) => select(e.target.value)}>
          {t.clips.map((v, i) => (
            <option key={v.id} value={v.id}>
              Clip {i + 1}
            </option>
          ))}
        </select>
        <label>
          Position (ms){' '}
          <input
            type="number"
            min="0"
            max={Math.floor(((len - 1) * 1000) / rate)}
            value={Math.round((c.at * 1000) / rate)}
            onChange={(e) =>
              update([
                { ...c, at: clamp(Math.round((e.target.valueAsNumber * rate) / 1000) || 0, 0, len - 1) },
              ])
            }
          />
        </label>
        <label>
          Start (ms){' '}
          <input
            type="number"
            min="0"
            step="10"
            value={Math.round(c.offset * 1000)}
            onChange={(e) => {
              const offset = clamp(+e.target.value / 1000, 0, c.length + c.offset - 0.002)
              update([{ ...c, offset, length: c.length + c.offset - offset }])
            }}
          />
        </label>
        <label>
          Length (ms){' '}
          <input
            type="number"
            min="2"
            step="10"
            value={Math.round(c.length * 1000)}
            onChange={(e) =>
              update([
                { ...c, length: clamp(+e.target.value / 1000, 0.002, (source?.duration ?? 40) - c.offset) },
              ])
            }
          />
        </label>
        <label>
          Fade{' '}
          <input
            type="range"
            min="0"
            max="1"
            step=".005"
            value={c.fade}
            onChange={(e) => update([{ ...c, fade: +e.target.value }])}
          />
        </label>
        <button title="Split at cursor" onClick={() => update(split(c, (c.length * cut) / 100, x.p))}>
          <Scissors />
        </button>
        <button
          title="Duplicate clip"
          onClick={() => update([c, { ...c, id: uid(), at: Math.round(c.at + c.length * rate) % len }])}
        >
          <Copy />
        </button>
        <button title="Delete clip" onClick={() => update([])}>
          <Trash2 />
        </button>
      </div>
      <div
        className="s16-wave"
        title="Choose a split point"
        onClick={(e) =>
          setCut(
            (100 * (e.clientX - e.currentTarget.getBoundingClientRect().x)) / e.currentTarget.clientWidth,
          )
        }
      >
        <Wave c={c} b={source} color={COLORS[x.track]} />
        <div className="s16-playhead" style={{ left: cut + '%' }} />
      </div>
    </div>
  )
}
const labels = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B']
const noteName = (pitch: number) => labels[pitch % 12] + (Math.floor(pitch / 12) - 1)
type Drag = {
  startX: number
  startY: number
  ids: string[]
  draft: Note[]
  original: Track
  resize: boolean
  scale: number
  base: number
  rev: number
}
export function Roll({ x }: { x: Session }) {
  const [zoom, setZoom] = useState(1),
    [snap, setSnap] = useState(PPQ / 4),
    [strength, setStrength] = useState(100),
    [selected, pick] = useState<string[]>([])
  const [drag, setDrag] = useState<Drag>()
  const roll = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const area = roll.current
    if (area) area.scrollTop = Math.max(0, (108 - x.base - 4) * 16 - area.clientHeight / 2)
  }, [x.track, x.base])
  const p = x.p,
    t = x.t,
    len = loopSize(p)
  if (x.track >= 6) return <AudioEditor x={x} />
  const candidates = t.notes.filter((n) => selected.includes(n.id))
  const map = (fn: (n: Note) => Note[]) =>
    x.edit({ clips: t.clips, notes: t.notes.flatMap((n) => (selected.includes(n.id) ? fn(n) : [n])) })
  const grid = (tick: number) => clamp(Math.round(tick / snap) * snap, 0, len - 1)
  const top = x.track === 3 ? 47 : 108
  const height = (x.track === 3 ? 8 : 97) * 16
  const press = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 || x.locked || x.readOnly) return
    const { width, left, top: y } = e.currentTarget.getBoundingClientRect()
    const hit = (e.target as HTMLElement).closest('[data-note]') as HTMLElement | null
    const id = hit?.dataset.note
    if (id) {
      const ids = e.shiftKey
        ? selected.includes(id)
          ? selected.filter((k) => k !== id)
          : [...selected, id]
        : selected.includes(id)
          ? selected
          : [id]
      pick(ids)
      if (e.shiftKey) return
      e.currentTarget.setPointerCapture(e.pointerId)
      const bounds = hit!.getBoundingClientRect()
      setDrag({
        startX: e.clientX,
        startY: e.clientY,
        ids,
        original: t,
        draft: t.notes,
        resize: e.clientX > bounds.right - Math.min(6, bounds.width * 0.35),
        scale: len / width,
        base: x.track,
        rev: t.rev,
      })
    } else {
      const pitch = top - Math.floor((e.clientY - y) / 16)
      const at = grid(((e.clientX - left) / width) * len)
      const note = {
        author: x.me,
        pitch,
        at,
        id: uid(),
        original: at,
        duration: snap === 1 ? PPQ / 4 : snap,
        velocity: x.velocity,
      }
      x.graph.play(p, x.track, pitch, x.velocity, x.c.currentTime, 0.2)
      x.edit({ notes: [...t.notes, note], clips: t.clips })
      pick([note.id])
    }
  }
  const move = (e: PointerEvent) => {
    if (!drag) return
    const delta = (e.clientX - drag.startX) * drag.scale,
      dy = Math.round((e.clientY - drag.startY) / 16)
    const draft = drag.original.notes.map((n) => {
      if (!drag.ids.includes(n.id)) return n
      if (drag.resize) return { ...n, duration: clamp(grid(n.duration + delta), 24, len) }
      const at = grid(n.at + delta)
      return { ...n, at, original: at, pitch: clamp(n.pitch - dy, x.track === 3 ? 40 : 12, top) }
    })
    setDrag({ ...drag, draft })
  }
  const finish = () => {
    if (drag?.draft !== drag?.original.notes && drag)
      x.edit({ notes: drag.draft, clips: drag.original.clips }, drag.base, drag.rev)
    setDrag(undefined)
  }
  return (
    <div className="s16-roll">
      <div className="s16-tools">
        <b>Notes</b>
        <button title="Zoom out" onClick={() => setZoom(Math.max(1, zoom / 2))}>
          <ZoomOut />
        </button>
        <button title="Zoom in" onClick={() => setZoom(Math.min(8, zoom * 2))}>
          <ZoomIn />
        </button>
        <select title="Grid" value={snap} onChange={(e) => setSnap(+e.target.value)}>
          <option value="1">Free play</option>
          {[4, 8, 16, 32].map((v) => (
            <option key={v} value={(PPQ * 4) / v}>
              1/{v}
            </option>
          ))}
        </select>
        <label>
          Strength {strength}%{' '}
          <input type="range" value={strength} onChange={(e) => setStrength(+e.target.value)} />
        </label>
        <button
          disabled={snap === 1 || !t.notes.length}
          title="Quantize selection or track"
          onClick={() =>
            x.edit({
              clips: t.clips,
              notes: t.notes.map((n) =>
                candidates.length && !selected.includes(n.id) ? n : quantize(n, snap, strength / 100, len),
              ),
            })
          }
        >
          Quantize
        </button>
        {candidates.length > 0 ? (
          <>
            <label>
              Velocity
              <input
                type="range"
                min="1"
                max="100"
                value={Math.round(candidates[0].velocity * 100)}
                onChange={(e) => map((n) => [{ ...n, velocity: +e.target.value / 100 }])}
              />
            </label>
            <button
              title="Duplicate selection"
              onClick={() =>
                map((n) => {
                  const at = (n.at + n.duration) % len
                  return [n, { ...n, id: uid(), at, original: at }]
                })
              }
            >
              <Copy />
            </button>
            <button title="Delete selection" onClick={() => map(() => [])}>
              <Trash2 />
            </button>
          </>
        ) : (
          <small>Click to add · Drag to move or stretch · Shift to multi-select</small>
        )}
      </div>
      <div
        ref={roll}
        className="s16-roll-window"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Delete' || e.key === 'Backspace') {
            e.preventDefault()
            map(() => [])
          }
        }}
      >
        <div style={{ height, width: zoom * 100 + '%', display: 'flex' }}>
          <div className="s16-pitches">
            {Array.from({ length: height / 16 }, (_, i) => (
              <span key={i}>{x.track === 3 ? DRUMS[7 - i] : noteName(top - i)}</span>
            ))}
          </div>
          <div
            className="s16-grid"
            style={{ backgroundSize: pct(snap === 1 ? PPQ / 4 : snap, len) + ' 16px' }}
            onPointerDown={press}
            onPointerMove={move}
            onPointerUp={finish}
            onPointerCancel={() => setDrag(undefined)}
            onContextMenu={(e) => {
              e.preventDefault()
              const id = (e.target as HTMLElement).dataset.note
              if (id) x.edit({ clips: t.clips, notes: t.notes.filter((n) => n.id !== id) })
            }}
          >
            {(drag?.draft ?? t.notes).map((n) => (
              <i
                key={n.id}
                data-note={n.id}
                className={selected.includes(n.id) ? 'picked' : ''}
                style={{
                  top: (top - n.pitch) * 16 + 1,
                  left: pct(n.at, len),
                  width: pct(n.duration, len),
                  opacity: 0.55 + n.velocity * 0.45,
                }}
              />
            ))}
            <div className="s16-playhead" style={{ left: pct(x.tick, len) }} />
          </div>
        </div>
      </div>
    </div>
  )
}
