// Shared interface parts. Wrap a game HUD in <Hud skin="…"> and override the --ui-* variables per game.
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type CSSProperties,
  type ReactNode,
} from 'react'
import { clamp } from './net'
import type { Sound } from './audio'
import './ui.css'

export type Skin = 'glass' | 'tech' | 'paper' | 'pixel' | 'candy'
const AudioRef = createContext<Sound | undefined>(undefined)
const css = (o: Record<string, string | number | undefined>) => o as CSSProperties
export function Hud({
  skin = 'glass',
  audio,
  accent,
  className = '',
  style,
  children,
}: {
  skin?: Skin
  audio?: Sound // enables hover and click sounds in every <Btn>
  accent?: string
  className?: string
  style?: CSSProperties
  children: ReactNode
}) {
  return (
    <AudioRef.Provider value={audio}>
      <div
        className={`ui ui-${skin} ${className}`}
        style={{ ...(accent ? css({ '--ui-accent': accent }) : {}), ...style }}
      >
        {children}
      </div>
    </AudioRef.Provider>
  )
}
type Spot =
  | 'top-left'
  | 'top'
  | 'top-right'
  | 'left'
  | 'center'
  | 'right'
  | 'bottom-left'
  | 'bottom'
  | 'bottom-right'
// Screen-edge anchor. Stacks children with consistent spacing and never blocks the scene.
export function Slot({
  at,
  row,
  gap = 8,
  className = '',
  style,
  children,
}: {
  at: Spot
  row?: boolean
  gap?: number
  className?: string
  style?: CSSProperties
  children: ReactNode
}) {
  return (
    <div className={`ui-slot ui-${at} ${row ? 'ui-row' : ''} ${className}`} style={{ gap, ...style }}>
      {children}
    </div>
  )
}
export function Panel({
  title,
  icon,
  aside,
  tone,
  className = '',
  style,
  children,
}: {
  title?: ReactNode
  icon?: ReactNode
  aside?: ReactNode
  tone?: 'accent' | 'danger' | 'quiet'
  className?: string
  style?: CSSProperties
  children?: ReactNode
}) {
  return (
    <section className={`ui-panel ${tone ? 'is-' + tone : ''} ${className}`} style={style}>
      {title !== undefined && (
        <header>
          {icon}
          <strong>{title}</strong>
          {aside !== undefined && <span>{aside}</span>}
        </header>
      )}
      {children}
    </section>
  )
}
export function Btn({
  k,
  icon,
  tone = 'plain',
  size,
  on,
  tip,
  children,
  onClick,
  sound = 'click',
  className = '',
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  k?: string // key cap
  icon?: ReactNode
  tone?: 'plain' | 'primary' | 'danger' | 'ghost'
  size?: 'small' | 'large'
  on?: boolean // pressed state
  tip?: string
  sound?: Parameters<Sound['play']>[0]
}) {
  const audio = useContext(AudioRef)
  return (
    <button
      type="button"
      {...rest}
      aria-pressed={on}
      data-tip={tip}
      aria-label={rest['aria-label'] ?? (children ? undefined : tip)}
      className={`ui-btn is-${tone} ${size ? 'is-' + size : ''} ${on ? 'is-on' : ''} ${className}`}
      onPointerEnter={(e) => {
        if (!rest.disabled) audio?.play('hover')
        rest.onPointerEnter?.(e)
      }}
      onClick={(e) => {
        audio?.unlock()
        audio?.play(sound)
        onClick?.(e)
        // Space and Enter belong to the game after a mouse click.
        if (e.detail) e.currentTarget.blur()
      }}
    >
      {icon}
      {children !== undefined && <span>{children}</span>}
      {k && <Key>{k}</Key>}
    </button>
  )
}
const glyph: Record<string, string> = { Up: '↑', Down: '↓', Left: '←', Right: '→', LMB: '◐', RMB: '◑' }
export const Key = ({ children }: { children: string }) => (
  <kbd className="ui-key">{glyph[children] ?? children}</kbd>
)
// Contextual controls. Shows for a while, then collapses to a small button. H toggles it.
export function Prompts({ list, hold = 14 }: { list: [keys: string, text: string][]; hold?: number }) {
  const [open, set] = useState(true)
  const text = list.map((l) => l.join()).join()
  useEffect(() => {
    set(true)
    const id = window.setTimeout(() => set(false), hold * 1000)
    return () => window.clearTimeout(id)
  }, [text, hold])
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.code === 'KeyH' && !e.repeat && !(e.target as Element)?.matches?.('input,textarea,select'))
        set((v) => !v)
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [])
  return (
    <div className={'ui-prompts' + (open ? '' : ' is-closed')}>
      {open &&
        list.map(([keys, text]) => (
          <span key={keys + text}>
            {keys.split(' ').map((k) => (
              <Key key={k}>{k}</Key>
            ))}
            {text}
          </span>
        ))}
      <button type="button" onClick={() => set(!open)}>
        <Key>H</Key>
        {open ? 'Hide' : 'Controls'}
      </button>
    </div>
  )
}
export function Bar({
  value,
  max = 1,
  tone,
  label,
  text,
  segments,
  ghost,
  className = '',
}: {
  value: number
  max?: number
  tone?: string // CSS color
  label?: ReactNode
  text?: ReactNode
  segments?: number
  ghost?: boolean // trailing damage indicator
  className?: string
}) {
  const f = clamp(value / max, 0, 1)
  return (
    <div className={'ui-bar ' + className} style={css({ '--f': f, '--tone': tone, '--n': segments })}>
      {(label !== undefined || text !== undefined) && (
        <div>
          <span>{label}</span>
          <b>{text}</b>
        </div>
      )}
      <i className={segments ? 'is-cut' : ''}>
        {ghost && <s />}
        <u />
      </i>
    </div>
  )
}
// Circular dial for speed, power and timers.
export function Gauge({
  value,
  max = 1,
  size = 132,
  sweep = 250,
  width = 9,
  tone,
  red,
  ticks = 0,
  children,
}: {
  value: number
  max?: number
  size?: number
  sweep?: number
  width?: number
  tone?: string
  red?: number // start of the warning zone, 0..1
  ticks?: number
  children?: ReactNode
}) {
  const r = 50 - width / 2 - 1,
    around = 2 * Math.PI * r,
    length = (around * sweep) / 360,
    f = clamp(value / max, 0, 1)
  const start = 90 + (360 - sweep) / 2
  return (
    <div className="ui-gauge" style={{ width: size, height: size }}>
      <svg viewBox="0 0 100 100">
        <g transform={`rotate(${start} 50 50)`} fill="none" strokeWidth={width} strokeLinecap="round">
          <circle className="rail" cx="50" cy="50" r={r} strokeDasharray={`${length} ${around}`} />
          {red !== undefined && (
            <circle
              className="red"
              cx="50"
              cy="50"
              r={r}
              strokeDasharray={`${length * (1 - red)} ${around}`}
              strokeDashoffset={-length * red}
            />
          )}
          <circle
            className="fill"
            cx="50"
            cy="50"
            r={r}
            style={{ stroke: tone }}
            strokeDasharray={`${Math.max(0.01, length * f)} ${around}`}
          />
          {Array.from({ length: ticks }, (_, i) => (
            <line
              key={i}
              x1={50 + r - width}
              x2={50 + r - width - 4}
              y1="50"
              y2="50"
              strokeWidth="1.3"
              transform={`rotate(${(sweep * i) / (ticks - 1)} 50 50)`}
            />
          ))}
        </g>
      </svg>
      <div>{children}</div>
    </div>
  )
}
// Number that rolls toward its new value.
export function Count({ value, digits = 0, className = '' }: { value: number; digits?: number; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null),
    shown = useRef(value)
  useEffect(() => {
    let id = 0
    const step = () => {
      const d = value - shown.current
      shown.current = Math.abs(d) < 0.5 * 10 ** -digits ? value : shown.current + d * 0.18
      if (ref.current)
        ref.current.textContent = shown.current.toLocaleString('en-US', {
          minimumFractionDigits: digits,
          maximumFractionDigits: digits,
        })
      if (shown.current !== value) id = requestAnimationFrame(step)
    }
    step()
    return () => cancelAnimationFrame(id)
  }, [value, digits])
  return <span ref={ref} className={'ui-count ' + className} />
}
export function Stat({ label, value, icon, tone }: { label: ReactNode; value: ReactNode; icon?: ReactNode; tone?: string }) {
  return (
    <div className="ui-stat" style={{ color: tone }}>
      {icon}
      <div>
        <small>{label}</small>
        <b>{value}</b>
      </div>
    </div>
  )
}
// Large announcement. Give it a new `id` to replay the entrance.
export function Banner({
  id,
  title,
  sub,
  tone,
  children,
}: {
  id: string | number
  title: ReactNode
  sub?: ReactNode
  tone?: 'good' | 'bad' | 'accent'
  children?: ReactNode
}) {
  return (
    <div key={id} className={'ui-banner ' + (tone ? 'is-' + tone : '')} role="status">
      <strong>{title}</strong>
      {sub && <span>{sub}</span>}
      {children && <div>{children}</div>}
    </div>
  )
}
export type FeedItem = { id: number; text: ReactNode; tone?: 'good' | 'bad' | 'info'; icon?: ReactNode }
// Queue of short messages. `const [feed, push] = useFeed()`
export function useFeed(seconds = 3.4, most = 5) {
  const [list, set] = useState<FeedItem[]>([]),
    next = useRef(0),
    timers = useRef<number[]>([])
  useEffect(() => () => timers.current.forEach(window.clearTimeout), [])
  const push = useCallback(
    (text: ReactNode, tone?: FeedItem['tone'], icon?: ReactNode) => {
      const id = ++next.current
      set((l) => [...l.slice(1 - most), { id, text, tone, icon }])
      timers.current = [
        ...timers.current.slice(-20),
        window.setTimeout(() => set((l) => l.filter((i) => i.id !== id)), seconds * 1000),
      ]
    },
    [seconds, most],
  )
  return [list, push] as const
}
export const Feed = ({ list }: { list: readonly FeedItem[] }) => (
  <div className="ui-feed" role="log">
    {list.map((i) => (
      <div key={i.id} className={i.tone ? 'is-' + i.tone : ''}>
        {i.icon}
        {i.text}
      </div>
    ))}
  </div>
)
// 3 · 2 · 1 · GO from a server countdown in seconds. Render while `left > -1`.
export function Countdown({ left, go = 'GO!' }: { left: number; go?: string }) {
  if (left <= -1 || left > 5) return null
  const text = left > 0 ? String(Math.ceil(left)) : go
  return (
    <div key={text} className={'ui-countdown' + (left <= 0 ? ' is-go' : '')}>
      {text}
    </div>
  )
}
export function Modal({
  title,
  close,
  wide,
  children,
  footer,
}: {
  title?: ReactNode
  close?: () => void
  wide?: boolean
  children: ReactNode
  footer?: ReactNode
}) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null
    ref.current?.focus()
    return () => before?.focus?.()
  }, [])
  // A button that disappears or gets disabled takes the focus with it, so Escape also works from outside.
  const latest = useRef(close)
  latest.current = close
  useEffect(() => {
    const esc = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !ref.current?.contains(e.target as Node)) latest.current?.()
    }
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [])
  return (
    <div
      className="ui-shade"
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) close?.()
      }}
    >
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        tabIndex={-1}
        className={'ui-modal' + (wide ? ' is-wide' : '')}
        onKeyDown={(e) => {
          if (e.key === 'Escape') close?.()
          e.stopPropagation()
        }}
      >
        {title !== undefined && (
          <header>
            <h2>{title}</h2>
            {close && (
              <Btn tone="ghost" size="small" aria-label="Close" onClick={close} sound="back">
                ✕
              </Btn>
            )}
          </header>
        )}
        <div className="ui-modal-body">{children}</div>
        {footer && <footer>{footer}</footer>}
      </div>
    </div>
  )
}
export function Tabs<V extends string | number>({
  value,
  set,
  list,
}: {
  value: V
  set: (v: V) => void
  list: { value: V; label: ReactNode; icon?: ReactNode; badge?: ReactNode }[]
}) {
  return (
    <div className="ui-tabs" role="tablist">
      {list.map((t) => (
        <Btn
          key={t.value}
          role="tab"
          aria-selected={t.value === value}
          on={t.value === value}
          icon={t.icon}
          sound="tab"
          onClick={() => set(t.value)}
        >
          {t.label}
          {t.badge !== undefined && <em>{t.badge}</em>}
        </Btn>
      ))}
    </div>
  )
}
export type Step = { text: ReactNode; done: boolean; keys?: string }
// Learn by doing. Shows the first unfinished step and remembers completion per game.
export function Coach({ id, steps }: { id: string; steps: Step[] }) {
  const store = 'ronda-coach-' + id
  const [hidden, hide] = useState(() => localStorage.getItem(store) === '1')
  const furthest = useRef(0)
  // Steps stay done even if their condition later reverts.
  while (furthest.current < steps.length && steps[furthest.current].done) furthest.current++
  const at = furthest.current,
    finished = at >= steps.length
  useEffect(() => {
    if (finished) localStorage.setItem(store, '1')
  }, [finished, store])
  if (hidden || finished) return null
  const step = steps[at]
  return (
    <div className="ui-coach" key={at}>
      <small>
        Tip {at + 1} of {steps.length}
      </small>
      <p>
        {step.keys?.split(' ').map((k) => (
          <Key key={k}>{k}</Key>
        ))}{' '}
        {step.text}
      </p>
      <button
        type="button"
        onClick={() => {
          localStorage.setItem(store, '1')
          hide(true)
        }}
      >
        Skip tips
      </button>
    </div>
  )
}
export type Row = { id: string; name: string; value: ReactNode; sub?: ReactNode; me?: boolean; color?: string; done?: boolean }
export function Scores({ title, rows, ranked }: { title?: ReactNode; rows: Row[]; ranked?: boolean }) {
  return (
    <div className="ui-scores">
      {title && <h3>{title}</h3>}
      {rows.map((r, i) => (
        <div key={r.id} className={(r.me ? 'is-me' : '') + (r.done ? ' is-done' : '')}>
          {ranked && <em>{i + 1}</em>}
          {r.color && <i style={{ background: r.color }} />}
          <span>
            {r.name}
            {r.sub && <small>{r.sub}</small>}
          </span>
          <b>{r.value}</b>
        </div>
      ))}
    </div>
  )
}
export const Stars = ({ n, of = 3 }: { n: number; of?: number }) => (
  <span className="ui-stars" aria-label={`${n} of ${of} stars`}>
    {Array.from({ length: of }, (_, i) => (
      <svg key={i} viewBox="0 0 24 24" className={i < n ? 'is-on' : ''} style={{ animationDelay: 0.25 + i * 0.22 + 's' }}>
        <path d="M12 1.8l3.1 6.5 7.1.9-5.2 4.9 1.3 7L12 17.7l-6.3 3.4 1.3-7L1.8 9.2l7.1-.9z" />
      </svg>
    ))}
  </span>
)
