// Small interface parts shared by the workshop, the track table and the race.
import { useEffect, useRef, type ReactNode } from 'react'
import { hex, palettes } from './look'
import { medalNames, type SeatView, type Shelf } from './net'
import { kinds, place, spot, type Piece, type Theme } from './track'
import { dataOf, stages } from './tracks'
import type { Show } from './game'

// Calls back on every animation frame. Fast numbers bypass React.
export function useFrame(fn: () => void) {
  const ref = useRef(fn)
  ref.current = fn
  useEffect(() => {
    let id = 0
    const loop = () => {
      ref.current()
      id = requestAnimationFrame(loop)
    }
    loop()
    return () => cancelAnimationFrame(id)
  }, [])
}
export const Dot = ({ color }: { color: number }) => <i className="dot" style={{ background: hex(color) }} />
export const Medal = ({ n, size = 18 }: { n: number; size?: number }) => (
  <svg
    className={'medal m' + n}
    width={size}
    height={size}
    viewBox="0 0 20 20"
    role="img"
    aria-label={n ? medalNames[n] + ' medal' : 'No medal'}
  >
    <path d="M6 1h8l-2.4 6h-3.2z" className="band" />
    <circle cx="10" cy="12.4" r="6.4" />
    {n === 4 ? (
      <path d="M10 8.4l1.2 2.6 2.8.3-2.1 1.9.6 2.8-2.5-1.4-2.5 1.4.6-2.8L6 11.3l2.8-.3z" className="mark" />
    ) : (
      <circle cx="10" cy="12.4" r="3.9" className="mark" />
    )}
  </svg>
)
// Middle line of each piece in plan view, one list of points per lane
export type Line = [number, number, number][]
export function linesOf(pieces: Piece[]): { line: Line; k: number; by?: string }[] {
  return pieces.flatMap((p) => {
    const q = place(p),
      n = Math.max(
        2,
        Math.ceil(q.length / (q.kind.arc || q.kind.loop || q.kind.split || q.kind.side ? 3 : 10)),
      )
    return (q.kind.split ? [-1, 1] : [1]).map((lane) => ({
      k: p.k,
      by: p.by,
      line: Array.from({ length: n + 1 }, (_, i) => {
        const s = spot(q, (q.length * i) / n, 0, undefined, lane)
        return [s.x, s.y, s.z] as [number, number, number]
      }),
    }))
  })
}
export const path = (line: Line, to: (p: [number, number, number]) => [number, number]) =>
  line
    .map(
      (p, i) =>
        (i ? 'L' : 'M') +
        to(p)
          .map((v) => v.toFixed(1))
          .join(' '),
    )
    .join('')
const flat = (p: [number, number, number]): [number, number] => [p[0], p[2]]
const drawn = new Map<string, { d: string; box: string; start: [number, number] }>()
// Route of a track as one drawing with a tight frame
export function outline(key: string, pieces: Piece[]) {
  let o = drawn.get(key)
  if (!o) {
    const all = linesOf(pieces),
      pts = all.flatMap((l) => l.line),
      xs = pts.map((p) => p[0]),
      zs = pts.map((p) => p[2]),
      x = Math.min(...xs) - 16,
      z = Math.min(...zs) - 16,
      first = all.find((l) => kinds[l.k].start)?.line.at(-1)
    o = {
      d: all.map((l) => path(l.line, flat)).join(''),
      box: pts.length ? `${x} ${z} ${Math.max(...xs) - x + 16} ${Math.max(...zs) - z + 16}` : '0 0 100 100',
      start: first ? flat(first) : [0, 0],
    }
    if (drawn.size > 60) drawn.clear()
    drawn.set(key, o)
  }
  return o
}
export function Thumb({ show, track }: { show: Show; track: Pick<Shelf, 'id' | 'theme' | 'rev'> }) {
  const stage = stages.find((s) => s.id === track.id),
    data = stage ? dataOf(stage) : show.dataOf(track.id)?.data,
    missing = !data
  useEffect(() => {
    if (missing) show.w.send({ type: 'peek', track: track.id })
  }, [show, missing, track.id])
  const { grass } = palettes[track.theme],
    o = data && outline(track.id + '/' + track.rev, data.pieces)
  return (
    <span
      className="thumb"
      style={{ background: `linear-gradient(160deg, ${hex(grass[1])}, ${hex(grass[0])})` }}
    >
      {o && (
        <svg viewBox={o.box} aria-hidden="true">
          <path d={o.d} stroke="#fff" strokeWidth="24" />
          <path d={o.d} stroke="#343b4c" strokeWidth="15" />
          <circle cx={o.start[0]} cy={o.start[1]} r="12" />
        </svg>
      )}
    </span>
  )
}
// Small tilted drawing of one track piece
const icons = new Map<string, ReactNode>()
export function PieceIcon({ k, m = 0 }: { k: number; m?: number }) {
  const key = k + '/' + m
  if (!icons.has(key)) {
    const kind = kinds[k],
      tilt = ([x, y, z]: [number, number, number]): [number, number] => {
        const a = kind.loop ? 0.95 : kind.up || kind.lift || kind.group === 'height' ? 0.8 : 0.42
        return [
          x * Math.cos(a) - z * Math.sin(a),
          (x * Math.sin(a) + z * Math.cos(a)) * 0.62 - y * (kind.lift || kind.hazard ? 1.5 : 1),
        ]
      },
      piece = { k, x: 0, z: 0, y: kind.up && m ? kind.up : 0, d: 0, m, s: 0 },
      q = place(piece),
      lanes = kind.split ? [-1, 1] : [1],
      n = 28
    const runs: [number, number, number][][] = []
    for (const lane of lanes) {
      let run: [number, number, number][] = []
      for (let i = 0; i <= n; i++) {
        const s = spot(q, (q.length * i) / n, 0, undefined, lane)
        if (s.hole) {
          if (run.length) runs.push(run)
          run = []
        } else run.push([s.x, s.y, s.z])
      }
      runs.push(run)
    }
    const pts = runs.flat().map(tilt),
      xs = pts.map((p) => p[0]),
      ys = pts.map((p) => p[1]),
      w = Math.max(...xs) - Math.min(...xs),
      h = Math.max(...ys) - Math.min(...ys),
      s = Math.max(w, h * 1.3, 24) + 14,
      d = runs.map((r) => path(r, tilt)).join('')
    const tone = kind.boost
      ? '#18b7cc'
      : kind.hazard
        ? '#f0a500'
        : kind.gap || kind.loop
          ? '#e2401f'
          : '#49505f'
    icons.set(
      key,
      <svg
        className="piece"
        viewBox={`${(Math.max(...xs) + Math.min(...xs)) / 2 - s / 2} ${(Math.max(...ys) + Math.min(...ys)) / 2 - s / 2.6} ${s} ${s / 1.3}`}
        aria-hidden="true"
      >
        <path d={d} stroke={tone} strokeWidth={kind.narrow ? 6 : 10.5} />
        <path d={d} stroke="#fff" strokeWidth="1.1" strokeDasharray="3.4 3" />
      </svg>,
    )
  }
  return icons.get(key)
}
export const themeNames: Record<Theme, string> = {
  meadow: 'Meadow',
  canyon: 'Canyon',
  alpine: 'Snow',
  coast: 'Coast',
  autumn: 'Autumn',
}
export const placeText = (n: number) => ['', '1st', '2nd', '3rd'][n] ?? n + 'th'
// Seconds left until a server time, refreshed four times a second
export function Clock({ show, until, prefix = '' }: { show: Show; until: number; prefix?: string }) {
  const ref = useRef<HTMLSpanElement>(null)
  useFrame(() => {
    const left = Math.max(0, Math.ceil((until - show.w.props.now()) / 1000)),
      text = until ? `${prefix}${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}` : ''
    if (ref.current && ref.current.textContent !== text) ref.current.textContent = text
  })
  return <span ref={ref} className="clock" />
}
export const byline = (s: SeatView) =>
  !s.here
    ? 'Away'
    : s.ready
      ? 'Ready'
      : s.where === 'drive'
        ? 'Test driving'
        : s.where === 'edit'
          ? 'Building'
          : 'In the garage'
