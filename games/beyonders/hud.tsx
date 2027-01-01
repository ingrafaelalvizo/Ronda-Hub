// Gauges and messages while playing.
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { Coins, Flame, Handshake, Heart, Lock, Rocket, Shield, Users, Wrench, Zap } from 'lucide-react'
import { Banner, Bar, Count, Feed, Key, Slot, type FeedItem } from '../common/ui'
import {
  factions,
  guns,
  hulls,
  planets,
  powers,
  rankOf,
  ranks,
  stations,
  type Faction,
  type StationId,
} from './data'
import type { Link } from './link'
import { tracked } from './scene'
import { S, type View } from './wire'

const style = (o: Record<string, string | number>) => o as CSSProperties
export function placeName(place: string, v: View) {
  const [kind, id] = place.split(':')
  if (kind === 'planet') return planets[id as keyof typeof planets].name
  if (kind === 'station') return stations[id as StationId].name
  const s = v.s.find((o) => o.i === id)
  return s?.u ?? 'In space'
}
function Ring({ k, size = 46 }: { k: number; size?: number }) {
  const r = 20
  return (
    <svg className="by-ring" viewBox="0 0 46 46" width={size} height={size}>
      <circle cx="23" cy="23" r={r} />
      <circle
        className="on"
        cx="23"
        cy="23"
        r={r}
        strokeDasharray={`${k * 125.7} 126`}
        transform="rotate(-90 23 23)"
      />
    </svg>
  )
}
export function Ask({ link }: { link: Link }) {
  // The scene picks the prompt every frame. Reading it ten times a second is enough here.
  const [, beat] = useState(0)
  useEffect(() => {
    const id = window.setInterval(() => beat((n) => n + 1), 60)
    return () => window.clearInterval(id)
  }, [])
  const p = link.prompt
  if (!p || link.panel) return null
  return (
    <div className={'by-ask' + (p.on !== undefined ? ' is-on' : '')}>
      <span>
        <Ring k={p.on ?? 0} />
        <b>{p.press ?? 'E'}</b>
      </span>
      {p.text}
    </div>
  )
}
const Skill = ({
  k,
  name,
  cool,
  full,
  low,
}: {
  k: string
  name: string
  cool: number
  full: number
  low: boolean
}) => (
  <div
    className={'by-skill' + (cool > 0 ? ' is-cool' : '') + (low ? ' is-low' : '')}
    style={style({ '--k': full ? cool / full : 0 })}
  >
    <Key>{k}</Key>
    <span>{name}</span>
    {cool > 0 && <em>{cool < 1 ? cool.toFixed(1) : Math.ceil(cool)}</em>}
  </div>
)
function Foot({ v, link }: { v: View; link: Link }) {
  const me = v.me,
    p = link.profile!,
    gun = p.gear.tool === 'saber' ? undefined : guns[p.gear.tool]
  const fuel = p.role === 'hunter' ? 'Jetpack' : p.role === 'seer' || p.role === 'dread' ? 'Force' : 'Suit'
  return (
    <>
      <Slot at="bottom-left" className="by-body">
        <div className="by-vitals">
          <Bar
            value={me.hp}
            max={me.max}
            ghost
            tone={me.hp < me.max * 0.35 ? 'var(--ui-bad)' : '#d9f0e0'}
            label={<Heart />}
            text={Math.ceil(me.hp)}
          />
          <Bar value={me.energy} max={100} tone="var(--ui-accent)" label={fuel} />
        </div>
        <div className="by-skills">
          {p.gear.powers.map((g, i) => (
            <Skill
              key={g}
              k={i ? 'G' : 'Q'}
              name={powers[g].name}
              cool={me.cool[i]}
              full={powers[g].cool}
              low={me.energy < Math.min(powers[g].cost, 20)}
            />
          ))}
        </div>
      </Slot>
      {gun && !me.seat && (
        <div className={'by-ammo' + (me.mag <= gun.mag * 0.25 ? ' is-low' : '')}>
          <b>{me.reload > 0 ? '··' : me.mag}</b>
          <span>
            / {gun.mag}
            <small>{me.reload > 0 ? 'Reloading' : gun.name}</small>
          </span>
        </div>
      )}
    </>
  )
}
function Cockpit({ v, link }: { v: View; link: Link }) {
  const c = v.cool,
    s = v.s.find((o) => o.i === v.me.ship)
  if (!c || !s) return null
  const h = hulls[s.k],
    pilot = v.me.seat === 'pilot',
    broken = s.f & (S.disabled | S.dying)
  return (
    <Slot at="bottom" className="by-dash">
      {link.auto && pilot && (
        <em className="by-auto">
          Autopilot to {link.auto} <Key>Z</Key>
        </em>
      )}
      <div>
        <section>
          <Bar value={c.shield} tone="#69c6ff" label={<Shield />} text={Math.round(c.shield * 100)} />
          <Bar
            value={c.hull}
            ghost
            tone={c.hull < 0.35 ? 'var(--ui-bad)' : '#dfeadb'}
            label={<Wrench />}
            text={Math.round(c.hull * 100)}
          />
        </section>
        {pilot && (
          <section className={'by-speed' + (link.boost ? ' is-boost' : '')}>
            <b>{Math.round(link.speed)}</b>
            <small>m/s</small>
            <i style={style({ '--f': s.t })} />
          </section>
        )}
        <section>
          {pilot ? (
            <>
              <Bar
                value={c.fuel}
                max={h.fuel}
                tone="#ffb35c"
                label={<Flame />}
                text={c.fuel.toFixed(0) + ' s'}
              />
              <p>
                <Rocket /> {c.missiles}
                <span className={c.repair > 0 ? 'is-off' : ''}>
                  <Wrench /> {c.repair > 0 ? Math.ceil(c.repair) : 'R'}
                </span>
                {c.lock && (
                  <span className={c.lockT >= 1 ? 'is-hot' : ''}>
                    <Lock /> {c.lockT >= 1 ? 'Locked' : 'Locking'}
                  </span>
                )}
              </p>
            </>
          ) : (
            <p>
              <Zap /> Turret
              <span>
                <Key>F</Key> Leave
              </span>
            </p>
          )}
        </section>
      </div>
      {broken ? (
        <strong className="by-alarm">
          {s.f & S.dying ? 'Hull failing. Get out!' : 'Systems down. Repair with R'}
        </strong>
      ) : null}
    </Slot>
  )
}
export function Quest({ v }: { v: View }) {
  const j = tracked(v)
  if (!j) return null
  return (
    <div className="by-quest" key={j.id}>
      <strong>{j.title}</strong>
      {j.steps.slice(j.now, j.now + 1).map((s) => (
        <p key={s.text}>
          {s.text}
          {s.need > 1 && (
            <b>
              {s.have}/{s.need}
            </b>
          )}
        </p>
      ))}
      <small>
        Step {j.now + 1} of {j.steps.length} · {j.pay} cr
      </small>
    </div>
  )
}
export function War({ v }: { v: View }) {
  return (
    <div className="by-war" title="Settlements held, and hunter earnings">
      {(['republic', 'separatist'] as Faction[]).map((f) => (
        <span key={f} style={{ color: factions[f].ink }}>
          <i style={{ background: factions[f].ink }} />
          {v.war[f]}
        </span>
      ))}
      <span style={{ color: factions.hunter.ink }}>
        <Coins />
        {v.war.hunter}
      </span>
    </div>
  )
}
export type Big = { id: number; title: string; sub: string; tone?: 'good' | 'bad' | 'accent' }
const hints: [string, string][][] = [
  [
    ['W S', 'Throttle'],
    ['A D', 'Roll, tap twice to dodge'],
    ['Shift', 'Boost'],
    ['LMB', 'Fire'],
    ['RMB', 'Lock, then missile'],
    ['Z', 'Autopilot'],
    ['M', 'Map and jump'],
    ['H', 'Hail a ship'],
    ['V', 'View'],
    ['F', 'Leave the seat'],
  ],
  [
    ['W A S D', 'Move'],
    ['Space', 'Jump'],
    ['LMB', 'Attack'],
    ['RMB', 'Aim or block'],
    ['Q G', 'Powers'],
    ['E', 'Interact'],
    ['H', 'Hold to beam up'],
    ['V', 'View'],
    ['J', 'Missions'],
    ['U', 'Wardrobe'],
  ],
  [
    ['W S', 'Drive'],
    ['A D', 'Steer'],
    ['Shift', 'Boost'],
    ['LMB', 'Mounted gun'],
    ['F', 'Get off'],
  ],
]
function Hints({ kind }: { kind: number }) {
  const [on, set] = useState(true)
  useEffect(() => {
    set(true)
    const id = window.setTimeout(() => set(false), 16000)
    return () => window.clearTimeout(id)
  }, [kind])
  if (!on) return null
  return (
    <div className="by-hints">
      {hints[kind].map(([k, text]) => (
        <span key={text}>
          {k.split(' ').map((o) => (
            <Key key={o}>{o}</Key>
          ))}
          {text}
        </span>
      ))}
    </div>
  )
}
export function Play({
  v,
  link,
  feed,
  big,
  me,
}: {
  v: View
  link: Link
  feed: readonly FeedItem[]
  big?: Big
  me: string
}) {
  const seat = v.me.seat,
    flying = !!seat && v.me.place.startsWith('ship:'),
    p = link.profile!,
    f = factions[p.faction]
  const mates = v.crew.filter((c) => c.id !== me && c.ready)
  return (
    <>
      <Slot at="top-left" className="by-left">
        <Quest v={v} />
        {mates.length > 0 && (
          <div className="by-mates">
            {mates.map((c) => (
              <div key={c.id} style={style({ '--c': c.faction ? factions[c.faction].ink : '#fff' })}>
                <b>{c.name}</b>
                <small>{placeName(c.place, v)}</small>
                <i style={style({ '--f': c.hp })} />
              </div>
            ))}
          </div>
        )}
      </Slot>
      <Slot at="top-right" className="by-right">
        <div className="by-purse">
          <b>
            <Count value={v.me.credits} /> <small>credits</small>
          </b>
          <span style={{ color: f.ink }}>{ranks[rankOf(v.me.xp)]}</span>
        </div>
        <War v={v} />
        {v.me.heat.length > 0 && (
          <p className="by-heat">
            Wanted by{' '}
            {v.me.heat
              .map((h) =>
                h in factions
                  ? 'the ' + factions[h as Faction].name
                  : h === 'pirate'
                    ? 'pirates'
                    : 'the locals',
              )
              .join(' and ')}
          </p>
        )}
        {v.me.captives > 0 && (
          <p className="by-held">
            <Handshake /> {v.me.captives} prisoner{v.me.captives > 1 ? 's' : ''} aboard
          </p>
        )}
        <Feed list={feed} />
      </Slot>
      {v.me.jump && (
        <div className="by-jump">
          <strong>{v.me.jump[1] ? 'Hyperspace' : 'Hyperdrive charging'}</strong>
          <span>{planets[v.me.jump[0]].name}</span>
          <i style={style({ '--f': v.me.jump[2] })} />
          {!v.me.jump[1] && seat === 'pilot' && (
            <small>
              <Key>X</Key> Cancel
            </small>
          )}
        </div>
      )}
      {flying ? <Cockpit v={v} link={link} /> : <Foot v={v} link={link} />}
      {!flying && link.aboard && <span className="by-room">{link.aboard}</span>}
      {v.me.down > 0 && (
        <div className="by-down">
          <strong>You are down</strong>
          <p>
            {mates.length ? 'A friend can hold E to revive you.' : 'Your ship will collect you.'}{' '}
            {Math.ceil(v.me.down)} s
          </p>
        </div>
      )}
      <Hints kind={flying ? 0 : seat ? 2 : 1} />
      <Ask link={link} />
      {big && <Banner id={big.id} title={big.title} sub={big.sub} tone={big.tone} />}
    </>
  )
}
// White light for beams and jumps, driven straight from the scene without React.
export function Light({ link }: { link: Link }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    let id = 0,
      old = -1
    const step = () => {
      if (ref.current && link.beam !== old) ref.current.style.opacity = String((old = link.beam))
      id = requestAnimationFrame(step)
    }
    step()
    return () => cancelAnimationFrame(id)
  }, [link])
  return <div ref={ref} className="by-light" />
}
export const Title = ({ children }: { children: ReactNode }) => <h1 className="by-title">{children}</h1>
export { Users }
