// The frame that every menu shares, and the small parts they all use: key caps, icons and meters.
import { useEffect, useRef, type CSSProperties, type ReactNode } from 'react'
import {
  Backpack,
  BatteryCharging,
  Bomb,
  Bot,
  Cable,
  Dna,
  Flame,
  Ghost,
  Grab,
  Map as MapIcon,
  Radar,
  Rocket,
  ScrollText,
  Settings,
  ShieldHalf,
  Snowflake,
  Syringe,
  Users,
  Wind,
  X,
  Zap,
  ZapOff,
  type LucideIcon,
} from 'lucide-react'
import {
  guns,
  planets,
  stations,
  type PlanetId,
  type Power,
  type Side,
  type StationId,
  type Tool,
} from './data'
import type { Link, Panel } from './link'
import { usePrefs, type Live } from './live'
import { keyName, type ActionId } from './prefs'
import type { View } from './wire'

export const style = (o: Record<string, string | number | undefined>) => o as CSSProperties
export const ink: Record<Side, string> = {
  republic: '#8fc1f5',
  separatist: '#f5806f',
  hunter: '#eebf63',
  free: '#d3d2c6',
  pirate: '#e58f55',
}
export const sideNames: Record<Side, string> = {
  republic: 'The Republic',
  separatist: 'The Separatists',
  hunter: 'Bounty Hunters',
  free: 'Free people',
  pirate: 'Pirates',
}
export const powerIcons: Record<Power, LucideIcon> = {
  push: Wind,
  freeze: Snowflake,
  lightning: Zap,
  choke: Grab,
  stim: Syringe,
  shield: ShieldHalf,
  grenade: Bomb,
  scan: Radar,
  nanites: Dna,
  overcharge: BatteryCharging,
  sentry: Bot,
  emp: ZapOff,
  rocket: Rocket,
  flame: Flame,
  whip: Cable,
  decoy: Ghost,
}
export const gunName = (t: Tool) => (t === 'saber' ? 'Saber' : guns[t].name)
export const number = (n: number) => Math.round(n).toLocaleString('en-US')
export const metres = (n: number) =>
  n >= 1000 ? (n / 1000).toFixed(1) + ' km' : Math.round(n < 100 ? n : n / 5) * (n < 100 ? 1 : 5) + ' m'
export function placeName(place: string, v: View, me = '') {
  const [kind, id] = place.split(':')
  if (kind === 'planet') return planets[id as PlanetId]?.name ?? ''
  if (kind === 'station') return stations[id as StationId]?.name ?? ''
  if (kind === 'space') return 'In space'
  const s = v.s.find((o) => o.i === id) ?? v.bays.find((o) => o.i === id)
  return s ? (s.i === v.me.own && me ? 'Your ship' : s.u) : 'In space'
}

// ---- Key caps ---- 'LMB', 'RMB' and 'Wheel' show a mouse. An action shows the key the player chose.
const Mouse = ({ part }: { part: 'L' | 'R' | 'M' | '' }) => (
  <svg viewBox="0 0 14 19" className="by-mouse" aria-hidden>
    <rect x="1" y="1" width="12" height="17" rx="6" />
    {part === 'L' && <path className="on" d="M7 1.4v7H1.4V7A5.6 5.6 0 0 1 7 1.4z" />}
    {part === 'R' && <path className="on" d="M7 1.4v7h5.6V7A5.6 5.6 0 0 0 7 1.4z" />}
    {part === 'M' && <rect className="on" x="5.6" y="4" width="2.8" height="5.4" rx="1.4" />}
  </svg>
)
export function Key({ k }: { k: string }) {
  if (k === 'LMB' || k === 'RMB' || k === 'Wheel' || k === 'Mouse')
    return (
      <kbd
        className="by-key is-mouse"
        aria-label={
          { LMB: 'Left mouse button', RMB: 'Right mouse button', Wheel: 'Mouse wheel', Mouse: 'Mouse' }[k]
        }
      >
        <Mouse part={k === 'LMB' ? 'L' : k === 'RMB' ? 'R' : k === 'Wheel' ? 'M' : ''} />
      </kbd>
    )
  return <kbd className="by-key">{k}</kbd>
}
export const Bound = ({ id }: { id: ActionId }) => <Key k={keyName(usePrefs().keys[id])} />
// 'W A S D', 'LMB' or '@vent' for a key that can be changed.
export const Keys = ({ k }: { k: string }) => (
  <span className="by-keys">
    {k
      .split(' ')
      .map((o) => (o[0] === '@' ? <Bound key={o} id={o.slice(1) as ActionId} /> : <Key key={o} k={o} />))}
  </span>
)
export function Meter({
  name,
  value,
  now,
  text,
  less,
}: {
  name: string
  value: number // 0..1
  now?: number // the equipped one, to compare
  text: string
  less?: boolean // lower is better
}) {
  const a = Math.max(0.02, Math.min(1, value)),
    b = now === undefined ? a : Math.max(0.02, Math.min(1, now)),
    d = Math.abs(a - b) < 0.008 ? 0 : a > b ? 1 : -1
  return (
    <div className={'by-meter' + (d ? (d > 0 !== !!less ? ' is-up' : ' is-down') : '')}>
      <span>{name}</span>
      <i style={style({ '--a': Math.min(a, b), '--b': Math.max(a, b) })} />
      <b>{text}</b>
    </div>
  )
}
export const Dots = ({ n, of }: { n: number; of: number }) => (
  <span className="by-dots" role="img" aria-label={`Level ${n} of ${of}`}>
    {Array.from({ length: of }, (_, i) => (
      <i key={i} className={i < n ? 'is-on' : ''} />
    ))}
  </span>
)
export const Empty = ({ children }: { children: ReactNode }) => <p className="by-empty">{children}</p>

// ---- Menus ----
export const pages: { id: Panel; name: string; icon: LucideIcon; key?: ActionId }[] = [
  { id: 'kit', name: 'Character', icon: Backpack, key: 'kit' },
  { id: 'map', name: 'Map', icon: MapIcon, key: 'map' },
  { id: 'jobs', name: 'Missions', icon: ScrollText, key: 'jobs' },
  { id: 'crew', name: 'Crew', icon: Users, key: 'crew' },
  { id: 'settings', name: 'Settings', icon: Settings },
]
export function goTo(link: Link, send: (d: unknown) => void, id: Panel) {
  if (id === 'jobs' && link.panel !== 'jobs') send({ type: 'board' })
  link.open(id)
}
export type Page = { live: Live; link: Link; send: (d: unknown) => void; close: () => void }
// A menu that leaves the game visible around it. With `nav` it is one page of the field pad.
export function Sheet({
  title,
  nav,
  link,
  send,
  close,
  aside,
  size = 'full',
  children,
  footer,
}: {
  title: ReactNode
  nav?: Panel
  link?: Link
  send?: (d: unknown) => void
  close?: () => void
  aside?: ReactNode
  size?: 'full' | 'wide' | 'small'
  children: ReactNode
  footer?: ReactNode
}) {
  const ref = useRef<HTMLDivElement>(null),
    latest = useRef(close)
  latest.current = close
  useEffect(() => {
    const was = document.activeElement as HTMLElement | null
    ref.current?.focus({ preventScroll: true })
    const esc = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return
      e.preventDefault()
      latest.current?.()
    }
    window.addEventListener('keydown', esc)
    return () => {
      window.removeEventListener('keydown', esc)
      was?.focus?.({ preventScroll: true })
    }
  }, [])
  const tabKeys = (e: React.KeyboardEvent<HTMLElement>) => {
    const to = { ArrowRight: 1, ArrowLeft: -1 }[e.key]
    if (!to) return
    e.preventDefault()
    const list = [...e.currentTarget.querySelectorAll<HTMLElement>('button')]
    list[(list.indexOf(document.activeElement as HTMLElement) + to + list.length) % list.length]?.focus()
  }
  return (
    <div
      className="by-shade"
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) close?.()
      }}
    >
      <div ref={ref} className={`by-sheet is-${size}`} role="dialog" aria-modal="true" tabIndex={-1}>
        <header>
          {nav && link && send ? (
            <nav aria-label="Menus" onKeyDown={tabKeys}>
              {pages.map(({ id, name, icon: Icon, key }) => (
                <button
                  key={id}
                  type="button"
                  aria-current={id === nav ? 'page' : undefined}
                  onClick={() => goTo(link, send, id)}
                >
                  <Icon />
                  <span>{name}</span>
                  {key && <Bound id={key} />}
                </button>
              ))}
            </nav>
          ) : (
            <h2>{title}</h2>
          )}
          {aside && <div className="by-aside">{aside}</div>}
          {close && (
            <button type="button" className="by-close" onClick={close} aria-label="Close">
              <Key k="Esc" />
              <X />
            </button>
          )}
        </header>
        <div className="by-body2">{children}</div>
        {footer && <footer>{footer}</footer>}
      </div>
    </div>
  )
}
// A second row of tabs inside a page.
export function Sub<V extends string>({
  value,
  set,
  list,
  label,
}: {
  value: V
  set: (v: V) => void
  list: { value: V; label: string; icon?: LucideIcon; count?: number }[]
  label: string
}) {
  return (
    <div
      className="by-sub"
      role="tablist"
      aria-label={label}
      onKeyDown={(e) => {
        const to = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]
        if (!to) return
        e.preventDefault()
        const n = (list.findIndex((t) => t.value === value) + to + list.length) % list.length
        set(list[n].value)
        ;(e.currentTarget.children[n] as HTMLElement).focus()
      }}
    >
      {list.map(({ value: v, label: text, icon: Icon, count }) => (
        <button
          key={v}
          type="button"
          role="tab"
          aria-selected={v === value}
          tabIndex={v === value ? 0 : -1}
          onClick={() => set(v)}
        >
          {Icon && <Icon />}
          {text}
          {!!count && <em>{count}</em>}
        </button>
      ))}
    </div>
  )
}
