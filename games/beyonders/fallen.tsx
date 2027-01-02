// Going down, waiting for help, and the choice after death.
import { memo, useEffect, useRef, useState } from 'react'
import { RotateCcw, Shuffle } from 'lucide-react'
import { bleedOut, factions, roles, stations } from './data'
import type { Link } from './link'
import { put, useFrame, usePick, type Live } from './live'
import { Key, metres } from './sheet'
import { Bust } from './sketch'
import { F } from './wire'

// The simulation writes things without a name as a sentence start: "The planet itself".
const named = (by: string) => by.replace(/^(The|Your) /, (w) => w.toLowerCase())
const friendly = new Set(['player', 'trooper', 'cyborg', 'bot', 'sentry', 'seer', 'dread', 'hunter', 'thug'])
export const Downed = memo(function Downed({
  live,
  link,
  send,
}: {
  live: Live
  link: Link
  send: (d: unknown) => void
}) {
  const ring = useRef<HTMLDivElement>(null),
    secs = useRef<HTMLElement>(null),
    quit = useRef<HTMLButtonElement>(null),
    held = useRef(0),
    asked = useRef(false),
    s = usePick(live, (v) => {
      if (v.me.aid) return { aid: v.me.aid[0], name: '', far: '', n: 0 }
      let name = '',
        best = 120,
        n = 0
      for (const a of v.a) {
        if (a.s !== link.profile?.faction || !friendly.has(a.k) || a.f & (F.down | F.dead | F.captive))
          continue
        const d = Math.hypot(a.x - v.me.x, a.z - v.me.z)
        if (d < 120) n++
        // A player counts as closer than a soldier, they know who you are.
        const w = a.k === 'player' ? d * 0.5 : d
        if (w < best) {
          best = w
          name = a.u ?? 'A soldier'
        }
      }
      const near = v.a.find((a) => name && (a.u ?? 'A soldier') === name && a.s === link.profile?.faction)
      return {
        aid: '',
        name,
        far: near ? metres(Math.round(Math.hypot(near.x - v.me.x, near.z - v.me.z) / 2) * 2) : '',
        n,
      }
    })
  useFrame((_, dt) => {
    const me = live.v.me,
      left = Math.max(0, me.down - live.late)
    put(ring.current, '--k', me.aid ? me.aid[1] : left / bleedOut)
    const t = String(Math.ceil(left))
    if (secs.current && secs.current.textContent !== t) secs.current.textContent = t
    if (held.current > 0) {
      held.current += dt
      if (held.current > 1.3 && !asked.current) {
        asked.current = true
        send({ type: 'giveup' })
      }
    }
    put(quit.current, '--k', Math.min(1, held.current / 1.3))
  })
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
        if (e.code !== 'Enter' || e.repeat) return
        e.preventDefault()
        held.current = 0.001
      },
      off = (e: KeyboardEvent) => {
        if (e.code === 'Enter') held.current = 0
      }
    window.addEventListener('keydown', on)
    window.addEventListener('keyup', off)
    return () => {
      window.removeEventListener('keydown', on)
      window.removeEventListener('keyup', off)
    }
  }, [])
  const stop = () => void (held.current = 0)
  return (
    <>
      <div className="by-blood" />
      <div className={'by-downed' + (s.aid ? ' is-helped' : '')} role="status">
        <div ref={ring} className="by-count">
          <svg viewBox="0 0 48 48" aria-hidden>
            <circle cx="24" cy="24" r="21" />
            <circle className="on" cx="24" cy="24" r="21" pathLength="100" transform="rotate(-90 24 24)" />
          </svg>
          <b ref={secs} />
        </div>
        <div>
          <strong>{s.aid ? `${s.aid} is helping you up` : 'You are down'}</strong>
          <p>
            {s.aid
              ? 'Stay close and hold on.'
              : s.name
                ? `Nearest help: ${s.name}, ${s.far}. Crawl to them.`
                : 'Nobody is near. Crawl out of sight.'}
          </p>
          {!s.aid && (
            <button
              ref={quit}
              type="button"
              onPointerDown={() => (held.current = 0.001)}
              onPointerUp={stop}
              onPointerLeave={stop}
            >
              <Key k="Enter" /> Hold to give up
            </button>
          )}
        </div>
      </div>
    </>
  )
})
export const Fallen = memo(function Fallen({
  live,
  link,
  send,
  settings,
}: {
  live: Live
  link: Link
  send: (d: unknown) => void
  settings: () => void
}) {
  const [asked, ask] = useState(''),
    first = useRef<HTMLButtonElement>(null),
    p = link.profile!,
    f = factions[p.faction],
    s = usePick(live, ({ me }) => ({ by: me.by ?? '', credits: me.credits, captives: me.captives }))
  const choose = (type: 'respawn' | 'reenlist') => {
    if (asked) return
    ask(type)
    send({ type })
    // If the answer gets lost, the choice comes back.
    window.setTimeout(() => ask(''), 3000)
  }
  const latest = useRef(choose)
  latest.current = choose
  useEffect(() => {
    if (document.pointerLockElement) document.exitPointerLock()
    first.current?.focus({ preventScroll: true })
    const born = performance.now()
    const on = (e: KeyboardEvent) => {
      // The Enter that gave up must not also choose.
      if (e.repeat || link.panel || performance.now() - born < 500) return
      const to = { Digit1: 'respawn', Numpad1: 'respawn', Digit2: 'reenlist', Numpad2: 'reenlist' }[e.code]
      if (!to) return
      e.preventDefault()
      e.stopPropagation()
      latest.current(to as 'respawn')
    }
    window.addEventListener('keydown', on, true)
    return () => window.removeEventListener('keydown', on, true)
  }, [link])
  const keys = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Enter' && e.repeat) return e.preventDefault()
    const to = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]
    if (!to) return
    const list = [...e.currentTarget.querySelectorAll<HTMLElement>('button')]
    e.preventDefault()
    list[(list.indexOf(document.activeElement as HTMLElement) + to + list.length) % list.length]?.focus()
  }
  return (
    <div className="by-fallen" role="dialog" aria-modal="true" aria-label="You died">
      <div className="by-fallenbox">
        <div className="by-epitaph">
          <span className="by-face">
            <Bust look={p.look} big />
          </span>
          <div>
            <h1>You fell in battle</h1>
            <p>{s.by ? `Killed by ${named(s.by)}.` : 'Nobody could reach you in time.'}</p>
            <small>
              You keep your rank, ships and gear.
              {s.captives > 0 && ' Your prisoners stay aboard your ship.'}
            </small>
          </div>
        </div>
        <div className="by-ways" onKeyDown={keys}>
          <button ref={first} type="button" disabled={!!asked} onClick={() => choose('respawn')}>
            <Key k="1" />
            <RotateCcw />
            <strong>{asked === 'respawn' ? 'On your way' : 'Return to the station'}</strong>
            <span>
              Wake up at {stations[f.home].name} as the same {roles[p.role].name.toLowerCase()}.
              {s.credits > 0 && ` The clinic takes ${Math.min(50, s.credits)} credits.`}
            </span>
          </button>
          <button type="button" disabled={!!asked} onClick={() => choose('reenlist')}>
            <Key k="2" />
            <Shuffle />
            <strong>{asked === 'reenlist' ? 'One moment' : 'Choose another side or character'}</strong>
            <span>Your progress with the {f.name} is kept. Come back to it whenever you like.</span>
          </button>
        </div>
        <button type="button" className="by-quietbtn" onClick={settings}>
          Settings
        </button>
      </div>
    </div>
  )
})
