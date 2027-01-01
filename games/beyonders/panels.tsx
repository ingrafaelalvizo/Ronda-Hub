// Screens that open over the game: galaxy map, missions, shipyard, shop, crew, ID checks and secrets.
import { useEffect, useRef, useState } from 'react'
import {
  Check,
  Coins,
  Crosshair,
  Gauge as Dial,
  Hexagon,
  MapPin,
  Navigation,
  Orbit,
  Paintbrush,
  Radio,
  Rocket,
  Shield,
  Star,
  Wrench,
  X,
} from 'lucide-react'
import { Btn, Key, Modal, Tabs } from '../common/ui'
import {
  factions,
  fleet,
  hulls,
  maxLevel,
  orbitGate,
  orbitRange,
  patterns,
  planetIds,
  planets,
  shipGuns,
  stations,
  upgradeIds,
  upgradePrice,
  upgrades,
  dockRange,
  type Fit,
  type HullId,
  type PlanetId,
  type ShipGun,
  type Side,
} from './data'
import { emblemNames } from './emblems'
import { specOf } from './flight'
import type { Link } from './link'
import { tracked } from './scene'
import { sector, stationOf } from './sector'
import { Portrait } from './portrait'
import type { JobView, View } from './wire'

type P = { v: View; link: Link; send: (d: unknown) => void; close: () => void }
const ink: Record<Side, string> = {
  republic: '#7fbdff',
  separatist: '#ff8276',
  hunter: '#f7c96b',
  free: '#d5dee4',
  pirate: '#ff9a5e',
}
const globe: Record<PlanetId, [string, string, string]> = {
  solace: ['#8fd0ff', '#3c8a52', '#1b4b8f'],
  kharat: ['#ffe0a8', '#c98a4c', '#6d3a1e'],
  veyra: ['#c8f0cf', '#2f7a40', '#0d3a33'],
  nerith: ['#dff2f7', '#3a8799', '#0b2c48'],
  morrow: ['#ff9a5a', '#4a1f1a', '#120a0c'],
  hyoth: ['#ffffff', '#a8cfe6', '#3a6c96'],
}
const lanes: [PlanetId, PlanetId][] = [
  ['solace', 'veyra'],
  ['solace', 'hyoth'],
  ['solace', 'nerith'],
  ['nerith', 'morrow'],
  ['nerith', 'kharat'],
  ['kharat', 'hyoth'],
  ['kharat', 'morrow'],
  ['veyra', 'nerith'],
]
export function GalaxyMap({ v, link, send, close }: P) {
  const here = v.me.sector,
    [at, pick] = useState<PlanetId>(here),
    p = planets[at],
    st = stationOf(at),
    pilot = v.me.seat === 'pilot',
    jobs = v.jobs.filter((j) => j.steps[j.now]?.at?.sector === at)
  const course = (pos: [number, number, number], near: number, name: string) => {
    link.course = { at: pos, near, name, planet: at }
    close()
  }
  return (
    <Modal wide title="Galaxy map" close={close}>
      <div className="by-map">
        <svg viewBox="0 0 100 92" role="img" aria-label="Six worlds and the lanes between them">
          <defs>
            {planetIds.map((id) => (
              <radialGradient key={id} id={'by-' + id} cx="0.32" cy="0.3" r="0.85">
                <stop offset="0" stopColor={globe[id][0]} />
                <stop offset="0.45" stopColor={globe[id][1]} />
                <stop offset="1" stopColor={globe[id][2]} />
              </radialGradient>
            ))}
          </defs>
          {Array.from({ length: 90 }, (_, i) => (
            <circle
              key={i}
              cx={(i * 37.7) % 100}
              cy={(i * 53.3) % 92}
              r={0.08 + ((i * 7) % 5) * 0.045}
              fill="#dfeeff"
              opacity={0.25 + ((i * 3) % 5) * 0.12}
            />
          ))}
          {lanes.map(([a, b]) => (
            <line
              key={a + b}
              x1={planets[a].map[0]}
              y1={planets[a].map[1]}
              x2={planets[b].map[0]}
              y2={planets[b].map[1]}
              className="lane"
            />
          ))}
          {at !== here && (
            <line
              x1={planets[here].map[0]}
              y1={planets[here].map[1]}
              x2={p.map[0]}
              y2={p.map[1]}
              className="route"
            />
          )}
          {planetIds.map((id) => {
            const [x, y] = planets[id].map,
              towns = v.towns.filter((t) => t.id.startsWith(id)),
              job = v.jobs.some((j) => j.steps[j.now]?.at?.sector === id)
            return (
              <g
                key={id}
                className={'world' + (id === at ? ' is-on' : '')}
                onClick={() => pick(id)}
                role="button"
                tabIndex={0}
                aria-label={planets[id].name}
                onKeyDown={(e) => e.key === 'Enter' && pick(id)}
              >
                <circle cx={x} cy={y} r="8.6" fill="transparent" />
                {id === at && <circle cx={x} cy={y} r="7.4" className="pick" />}
                <circle cx={x} cy={y} r="5" fill={`url(#by-${id})`} />
                {towns.map((t, i) => (
                  <circle
                    key={t.id}
                    cx={x - 2.6 + i * 2.6}
                    cy={y + 7.1}
                    r="0.75"
                    fill={ink[t.side]}
                    className={t.hot ? 'hot' : ''}
                  />
                ))}
                {stationOf(id) && (
                  <path
                    d={`M${x + 5.6} ${y - 5.8}h2.2v2.2h-2.2z`}
                    fill={ink[stations[stationOf(id)!].side]}
                  />
                )}
                {job && <path d={`M${x} ${y - 10.4}l1.5 1.7-1.5 1.7-1.5-1.7z`} fill="#ffd25a" />}
                <text x={x} y={y + 11.4}>
                  {planets[id].name}
                </text>
                {id === here && (
                  <text x={x} y={y + 14.3} className="here">
                    You are here
                  </text>
                )}
              </g>
            )
          })}
        </svg>
        <aside>
          <h3>{p.name}</h3>
          <p>{p.line}</p>
          <p className="by-note">{p.hazard}</p>
          <ul>
            {p.towns.map((name, i) => {
              const t = v.towns.find((o) => o.id === at + ':' + i)
              return (
                <li key={name}>
                  <i style={{ background: ink[t?.side ?? 'free'] }} />
                  {name}
                  <span>
                    {t?.hot
                      ? 'Under attack'
                      : t?.side === 'free'
                        ? 'Free town'
                        : t
                          ? factions[t.side as 'republic']?.name
                          : ''}
                  </span>
                </li>
              )
            })}
          </ul>
          {jobs.map((j) => (
            <p key={j.id} className="by-jobhere">
              <Star /> {j.title}
            </p>
          ))}
          {at === here ? (
            <div className="by-stack">
              {st && (
                <Btn
                  icon={<Hexagon />}
                  disabled={!pilot}
                  onClick={() => course(stations[st].at, dockRange * 0.7, stations[st].name)}
                >
                  Course to {stations[st].name}
                </Btn>
              )}
              <Btn
                icon={<Orbit />}
                disabled={!pilot}
                onClick={() => course(orbitGate, orbitRange * 0.5, p.name + ' orbit')}
              >
                Course to orbit
              </Btn>
              {sector(at).signals.map((s, i) => (
                <Btn key={s.id} icon={<Radio />} disabled={!pilot} onClick={() => course(s.at, 300, s.name)}>
                  {link.profile?.eggs.includes(s.id) ? s.name : 'Unknown signal ' + (i + 1)}
                </Btn>
              ))}
            </div>
          ) : (
            <Btn
              tone="primary"
              size="large"
              icon={<Navigation />}
              disabled={!pilot || !!v.me.jump}
              sound="power"
              onClick={() => {
                link.course = undefined
                send({ type: 'jump', to: at })
                close()
              }}
            >
              Jump to {p.name}
            </Btn>
          )}
          {!pilot && <p className="by-note">Take the pilot's seat to set a course.</p>}
        </aside>
      </div>
    </Modal>
  )
}
function JobCard({ j, children, on }: { j: JobView; children?: React.ReactNode; on?: boolean }) {
  return (
    <article className={'by-job' + (on ? ' is-on' : '')}>
      <header>
        <strong>{j.title}</strong>
        <b>{j.pay} cr</b>
      </header>
      <p>{j.brief}</p>
      <small>
        <MapPin /> {planets[j.planet].name} · {j.steps.length === 1 ? 'One step' : j.steps.length + ' steps'}
      </small>
      {on && (
        <ol>
          {j.steps.map((s, i) => (
            <li key={i} className={i < j.now ? 'is-done' : i === j.now ? 'is-now' : ''}>
              {i < j.now ? <Check /> : <i />}
              {s.text}
              {s.need > 1 && ` ${Math.min(s.have, s.need)}/${s.need}`}
            </li>
          ))}
        </ol>
      )}
      <footer>{children}</footer>
    </article>
  )
}
export function Missions({ v, link, send, close, offers }: P & { offers: JobView[] }) {
  const t = tracked(v),
    f = factions[link.profile!.faction]
  return (
    <Modal wide title={link.profile!.faction === 'hunter' ? 'Contracts' : 'Missions'} close={close}>
      <div className="by-jobs">
        <section>
          <h3>Your crew's jobs</h3>
          {!v.jobs.length && <p className="by-note">Nothing yet. Take one from the board.</p>}
          {v.jobs.map((j) => (
            <JobCard key={j.id} j={j} on={j.id === t?.id}>
              {j.id !== t?.id && (
                <Btn size="small" icon={<Crosshair />} onClick={() => send({ type: 'track', id: j.id })}>
                  Track
                </Btn>
              )}
              <Btn size="small" tone="ghost" icon={<X />} onClick={() => send({ type: 'dropjob', id: j.id })}>
                Drop
              </Btn>
            </JobCard>
          ))}
        </section>
        <section>
          <h3>{f.name} board</h3>
          {offers.map((j) => (
            <JobCard key={j.id} j={j}>
              <Btn
                size="small"
                tone="primary"
                disabled={v.jobs.length >= 4}
                onClick={() => send({ type: 'job', id: j.id })}
              >
                Take it
              </Btn>
            </JobCard>
          ))}
        </section>
      </div>
    </Modal>
  )
}
const swatches = [
  0xf2f4f5, 0xc9ced2, 0x8d959b, 0x4a5056, 0x1d2024, 0x0d0f12, 0x7c1d1a, 0xc23028, 0xe8632c, 0xf0a63a,
  0xf5d65a, 0x6f8f3a, 0x2f7a4c, 0x1f8f8a, 0x2f8fd6, 0x2350a8, 0x4a3aa0, 0x8a4ab8, 0xd05a9a, 0xe9a8b8,
  0xa9825a, 0x6e4b30, 0xd8c9a4, 0x5b6b4a,
]
const hex = (n: number) => '#' + n.toString(16).padStart(6, '0')
function Swatch({ value, set, label }: { value: number; set: (n: number) => void; label: string }) {
  return (
    <div className="by-swatch">
      <span>{label}</span>
      <div>
        {swatches.map((c) => (
          <button
            key={c}
            type="button"
            style={{ background: hex(c) }}
            aria-label={label + ' ' + hex(c)}
            aria-pressed={c === value}
            onClick={() => set(c)}
          />
        ))}
        <input
          type="color"
          aria-label={label + ', any color'}
          value={hex(value)}
          onChange={(e) => set(parseInt(e.target.value.slice(1), 16))}
        />
      </div>
    </div>
  )
}
const Rate = ({ label, now, next, top }: { label: string; now: number; next?: number; top: number }) => (
  <div className="by-rate">
    <span>{label}</span>
    <i style={{ '--a': now / top, '--b': (next ?? now) / top } as React.CSSProperties} />
    <b>{Math.round(next ?? now)}</b>
  </div>
)
export function Shipyard({ v, link, send, close }: P) {
  const pr = link.profile!,
    docked = v.me.place.startsWith('station:'),
    fit = pr.fits[pr.active],
    [tab, set] = useState<'ships' | 'guns' | 'parts' | 'paint'>('ships'),
    [look, view] = useState<HullId>(fit.hull),
    [paint, color] = useState(fit.paint),
    [name, rename] = useState(fit.name)
  const owned = (h: HullId) => pr.fits.find((f) => f.hull === h),
    shown: Fit =
      tab === 'ships' && look !== fit.hull
        ? (owned(look) ?? {
            ...fit,
            hull: look,
            name: hulls[look].name,
            paint: { ...fit.paint },
            levels: { engine: 0, tank: 0, shield: 0, armor: 0, power: 0 },
          })
        : { ...fit, paint }
  useEffect(() => {
    color(fit.paint)
    rename(fit.name)
    view(fit.hull)
  }, [fit])
  useEffect(() => {
    link.preview = shown
  })
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && close()
    window.addEventListener('keydown', esc)
    return () => {
      window.removeEventListener('keydown', esc)
      link.preview = undefined
    }
  }, [link, close])
  const h = hulls[shown.hull],
    spec = specOf(shown),
    now = specOf(fit)
  const saved = JSON.stringify(paint) === JSON.stringify(fit.paint) && name === fit.name
  return (
    <div className="by-yard" role="dialog" aria-label="Shipyard">
      <header>
        <h2>Shipyard</h2>
        <span>
          <Coins /> {v.me.credits.toLocaleString('en-US')}
        </span>
        <Btn tone="ghost" size="small" onClick={close} aria-label="Close" sound="back">
          ✕
        </Btn>
      </header>
      <Tabs
        value={tab}
        set={set}
        list={[
          { value: 'ships', label: 'Ships', icon: <Rocket /> },
          { value: 'guns', label: 'Weapons', icon: <Crosshair /> },
          { value: 'parts', label: 'Parts', icon: <Wrench /> },
          { value: 'paint', label: 'Paint', icon: <Paintbrush /> },
        ]}
      />
      <div className="by-yardbody">
        {tab === 'ships' &&
          fleet(pr.faction).map((id) => (
            <button
              key={id}
              type="button"
              className={'by-pick' + (id === look ? ' is-on' : '')}
              onClick={() => view(id)}
            >
              <strong>{owned(id)?.name ?? hulls[id].name}</strong>
              <small>
                {hulls[id].kind} · {hulls[id].turrets ? `crew of ${1 + hulls[id].turrets}` : 'one seat'}
              </small>
              <p>{hulls[id].text}</p>
              <em>
                {fit.hull === id
                  ? 'In use'
                  : owned(id) || !hulls[id].price
                    ? 'Yours'
                    : hulls[id].price.toLocaleString('en-US') + ' cr'}
              </em>
            </button>
          ))}
        {tab === 'guns' &&
          (Object.keys(shipGuns) as ShipGun[]).map((g) => {
            const have = !shipGuns[g].price || !!pr.stats[fit.hull + ':' + g]
            return (
              <button
                key={g}
                type="button"
                className={'by-pick' + (fit.gun === g ? ' is-on' : '')}
                disabled={!docked || (!have && v.me.credits < shipGuns[g].price)}
                onClick={() => send({ type: 'yard', do: 'gun', gun: g })}
              >
                <strong>{shipGuns[g].name}</strong>
                <p>{shipGuns[g].text}</p>
                <small>
                  {shipGuns[g].damage} damage · {shipGuns[g].rate} per second
                </small>
                <em>{fit.gun === g ? 'Mounted' : have ? 'Yours' : shipGuns[g].price + ' cr'}</em>
              </button>
            )
          })}
        {tab === 'parts' &&
          upgradeIds.map((u) => {
            const l = fit.levels[u],
              price = upgradePrice(u, l)
            return (
              <div key={u} className="by-part">
                <strong>{upgrades[u].name}</strong>
                <small>{upgrades[u].text}</small>
                <span>
                  {Array.from({ length: maxLevel }, (_, i) => (
                    <i key={i} className={i < l ? 'is-on' : ''} />
                  ))}
                </span>
                <Btn
                  size="small"
                  tone={l < maxLevel ? 'primary' : 'plain'}
                  disabled={!docked || l >= maxLevel || v.me.credits < price}
                  sound="wrench"
                  onClick={() => send({ type: 'yard', do: 'upgrade', up: u })}
                >
                  {l >= maxLevel ? 'Best' : price + ' cr'}
                </Btn>
              </div>
            )
          })}
        {tab === 'paint' && (
          <>
            <label className="by-name">
              Ship name
              <input value={name} maxLength={24} onChange={(e) => rename(e.target.value)} />
            </label>
            <Swatch label="Hull" value={paint.base} set={(base) => color({ ...paint, base })} />
            <Swatch label="Second" value={paint.second} set={(second) => color({ ...paint, second })} />
            <Swatch label="Stripe" value={paint.accent} set={(accent) => color({ ...paint, accent })} />
            <Swatch label="Engine glow" value={paint.glow} set={(glow) => color({ ...paint, glow })} />
            <div className="by-chips">
              {patterns.map((o) => (
                <Btn
                  key={o}
                  size="small"
                  on={paint.pattern === o}
                  onClick={() => color({ ...paint, pattern: o })}
                >
                  {o}
                </Btn>
              ))}
            </div>
            <div className="by-chips">
              {emblemNames.map((o, i) => (
                <Btn
                  key={o}
                  size="small"
                  on={paint.decal === i}
                  onClick={() => color({ ...paint, decal: i })}
                >
                  {o}
                </Btn>
              ))}
            </div>
            <label className="by-name">
              Wear
              <input
                type="range"
                min="0"
                max="1"
                step="0.05"
                value={paint.wear}
                onChange={(e) => color({ ...paint, wear: +e.target.value })}
              />
            </label>
          </>
        )}
      </div>
      <footer>
        <div className="by-rates">
          <Rate label="Speed" now={now.speed} next={spec.speed} top={330} />
          <Rate label="Boost" now={now.boost} next={spec.boost} top={880} />
          <Rate label="Hull" now={now.hp} next={spec.hp} top={4600} />
          <Rate label="Shield" now={now.shield} next={spec.shield} top={2300} />
        </div>
        {tab === 'ships' && look !== fit.hull && (
          <Btn
            tone="primary"
            size="large"
            disabled={!docked || (!owned(look) && v.me.credits < h.price)}
            sound="cash"
            onClick={() => send({ type: 'yard', do: 'hull', hull: look })}
          >
            {owned(look) || !h.price ? 'Fly the ' + h.name : `Buy for ${h.price.toLocaleString('en-US')} cr`}
          </Btn>
        )}
        {tab === 'paint' && (
          <Btn
            tone="primary"
            size="large"
            disabled={!docked || saved}
            sound="steam"
            onClick={() => send({ type: 'yard', do: 'paint', paint, name })}
          >
            {saved ? 'Painted' : 'Paint it'}
          </Btn>
        )}
        {!docked && <p className="by-note">Dock at a station to change your ship.</p>}
      </footer>
    </div>
  )
}
const wares = [
  { id: 'armor', name: 'Armor plates', text: '+15 health', price: 350, icon: Shield },
  {
    id: 'cell',
    name: 'Power cell',
    text: 'Powers, jetpack and Force recover faster',
    price: 300,
    icon: Dial,
  },
  { id: 'stash', name: 'Spare magazines', text: 'More shots before you reload', price: 250, icon: Crosshair },
]
export function Shop({ v, link, send, close }: P) {
  return (
    <Modal title="Outfitter" close={close}>
      <div className="by-shop">
        {wares.map(({ id, name, text, price, icon: Icon }) => {
          const l = link.profile!.stats[id] ?? 0,
            cost = price * (l + 1)
          return (
            <div key={id} className="by-part">
              <Icon />
              <strong>{name}</strong>
              <small>{text}</small>
              <span>
                {[0, 1, 2].map((i) => (
                  <i key={i} className={i < l ? 'is-on' : ''} />
                ))}
              </span>
              <Btn
                size="small"
                tone="primary"
                disabled={l >= 3 || v.me.credits < cost}
                sound="cash"
                onClick={() => send({ type: 'shop', item: id })}
              >
                {l >= 3 ? 'Best' : cost + ' cr'}
              </Btn>
            </div>
          )
        })}
        <p className="by-note">You have {v.me.credits.toLocaleString('en-US')} credits.</p>
      </div>
    </Modal>
  )
}
export function Crew({ v, link, send, close, me }: P & { me: string }) {
  return (
    <Modal title="Crew" close={close}>
      <div className="by-crew">
        {v.crew.map((c) => {
          const same = c.faction === link.profile!.faction
          return (
            <div
              key={c.id}
              style={{ '--c': c.faction ? factions[c.faction].ink : '#fff' } as React.CSSProperties}
            >
              <i />
              <b>{c.name}</b>
              <small>{c.faction ? factions[c.faction].name : 'Choosing a side'}</small>
              {c.id !== me && c.ready && (
                <Btn
                  size="small"
                  disabled={!same}
                  tip={same ? 'Beam to their ship' : 'Only for your own faction'}
                  onClick={() => {
                    send({ type: 'crew', id: c.id })
                    close()
                  }}
                >
                  Join their ship
                </Btn>
              )}
            </div>
          )
        })}
        <p className="by-note">
          One of you flies and the others take the turrets. Ships with one seat have no room for a crew.
        </p>
        <div className="by-chips">
          {[
            ['1', 'Wave'],
            ['2', 'Cheer'],
            ['3', 'Dance'],
            ['4', 'Salute'],
          ].map(([k, t]) => (
            <span key={k}>
              <Key>{k}</Key> {t}
            </span>
          ))}
        </div>
      </div>
    </Modal>
  )
}
export function Inspection({ v, send, close }: P) {
  const c = v.check
  if (!c) return null
  const row = (label: string, value: string) => (
    <div key={label}>
      <small>{label}</small>
      <b>{value}</b>
    </div>
  )
  return (
    <Modal wide title={'Inspection: ' + c.ship} close={close}>
      <div className="by-check">
        <section className="by-person">
          <Portrait seed={c.captain.face} />
          <h3>The captain</h3>
          {row('Says their name is', c.captain.name)}
          {row('Species', c.captain.species)}
          {row('Registry painted on the hull', c.captain.reg)}
        </section>
        <section className="by-card">
          <header>
            Pilot's card <em>Lane authority</em>
          </header>
          <Portrait seed={c.card.face} small />
          <div>
            {row('Name', c.card.name)}
            {row('Species', c.card.species)}
            {row('Registry', c.card.reg)}
            {row('Permit', c.card.permit)}
            {row('Valid until day', String(c.card.expires))}
            {row('From and to', c.card.from + ' → ' + c.card.to)}
          </div>
          <footer>Today is day {c.today}</footer>
        </section>
        <section className="by-cargo">
          <h3>Cargo</h3>
          <p>The manifest lists</p>
          <ul>
            {c.manifest.map((m, i) => (
              <li key={i}>{m}</li>
            ))}
          </ul>
          <p>You found</p>
          <ul>
            {c.seen.map((m, i) => (
              <li key={i} className={m === null ? 'is-off' : ''}>
                {m ?? 'Crate not opened'}
              </li>
            ))}
            {c.secret && <li className="is-bad">A hidden compartment</li>}
          </ul>
        </section>
      </div>
      <div className="by-verdict">
        <p>Compare the card with the captain, the date and the crates. Something wrong means an arrest.</p>
        <Btn icon={<Radio />} onClick={close}>
          Keep looking
        </Btn>
        <Btn
          tone="danger"
          size="large"
          onClick={() => {
            send({ type: 'verdict', v: 'arrest' })
            close()
          }}
        >
          Arrest
        </Btn>
        <Btn
          tone="primary"
          size="large"
          onClick={() => {
            send({ type: 'verdict', v: 'clear' })
            close()
          }}
        >
          Let them go
        </Btn>
      </div>
    </Modal>
  )
}
// The machine in the corner of every station. Dodge rocks, collect stars.
export function Arcade({ close }: { close: () => void }) {
  const ref = useRef<HTMLCanvasElement>(null),
    [best, set] = useState(() => +(localStorage.getItem('ronda-beyonders-arcade') ?? 0))
  useEffect(() => {
    const c = ref.current!,
      g = c.getContext('2d')!,
      keys = new Set<string>()
    let id = 0,
      last = performance.now(),
      x = 80,
      vx = 0,
      score = 0,
      dead = 0,
      things: { x: number; y: number; r: number; star: boolean; v: number }[] = [],
      next = 0
    const on = (e: KeyboardEvent) => {
        keys.add(e.code)
        if (dead && e.code === 'Space') ((dead = 0), (score = 0), (things = []))
      },
      off = (e: KeyboardEvent) => void keys.delete(e.code)
    window.addEventListener('keydown', on, true)
    window.addEventListener('keyup', off, true)
    const step = (t: number) => {
      const dt = Math.min(0.05, (t - last) / 1000)
      last = t
      if (!dead) {
        const dir =
          (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) -
          (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0)
        vx += (dir * 130 - vx) * Math.min(1, dt * 9)
        x = Math.max(8, Math.min(152, x + vx * dt))
        score += dt * 10
        if ((next -= dt) < 0) {
          next = Math.max(0.12, 0.5 - score * 0.0012)
          things.push({
            x: Math.random() * 160,
            y: -12,
            r: 4 + Math.random() * 8,
            star: Math.random() < 0.2,
            v: 60 + Math.random() * 50 + score * 0.12,
          })
        }
        for (const o of things) o.y += o.v * dt
        for (const o of things)
          if (Math.hypot(o.x - x, o.y - 196) < (o.star ? 11 : o.r + 4)) {
            if (o.star) ((score += 25), (o.y = 999))
            else {
              dead = t
              set((b) => {
                const n = Math.max(b, Math.floor(score))
                localStorage.setItem('ronda-beyonders-arcade', String(n))
                return n
              })
            }
          }
        things = things.filter((o) => o.y < 240)
      }
      g.fillStyle = '#07060f'
      g.fillRect(0, 0, 160, 220)
      for (let i = 0; i < 40; i++) {
        g.fillStyle = i % 3 ? '#3a3a6a' : '#8a8ac0'
        g.fillRect((i * 47) % 160, (i * 83 + t * (0.02 + (i % 3) * 0.02)) % 220, 1, 1)
      }
      for (const o of things) {
        g.fillStyle = o.star ? '#ffd84a' : '#8a5a7a'
        if (o.star) g.fillRect(o.x - 3, o.y - 3, 6, 6)
        else {
          g.beginPath()
          for (let i = 0; i < 7; i++)
            g.lineTo(o.x + Math.cos(i * 0.9) * o.r * (0.8 + (i % 2) * 0.25), o.y + Math.sin(i * 0.9) * o.r)
          g.fill()
        }
      }
      g.fillStyle = dead ? '#ff5a4a' : '#7ff0ff'
      g.beginPath()
      g.moveTo(x, 188)
      g.lineTo(x + 7, 204)
      g.lineTo(x, 200)
      g.lineTo(x - 7, 204)
      g.fill()
      g.font = '700 11px monospace'
      g.fillStyle = '#fff'
      g.fillText(String(Math.floor(score)), 6, 14)
      if (dead) {
        g.textAlign = 'center'
        g.fillText('Press Space', 80, 110)
        g.textAlign = 'left'
      }
      id = requestAnimationFrame(step)
    }
    id = requestAnimationFrame(step)
    return () => {
      cancelAnimationFrame(id)
      window.removeEventListener('keydown', on, true)
      window.removeEventListener('keyup', off, true)
    }
  }, [])
  return (
    <Modal title="Rock Hopper '88" close={close}>
      <canvas ref={ref} width={160} height={220} className="by-arcade" />
      <p className="by-note">Best score {best}. Move with A and D.</p>
    </Modal>
  )
}
const help: [string, [string, string][]][] = [
  [
    'Flying',
    [
      ['Mouse', 'Steer'],
      ['W S', 'Throttle'],
      ['A D', 'Roll. Tap twice for a barrel roll'],
      ['Shift', 'Boost'],
      ['C', 'Drift'],
      ['LMB', 'Fire'],
      ['RMB', 'Lock a target, then launch a missile'],
      ['T', 'Lock the target ahead'],
      ['R', 'Repair'],
      ['Z', 'Autopilot to your job or course'],
      ['M', 'Galaxy map and hyperspace'],
      ['H', 'Hail the ship ahead'],
      ['E', 'Hold to board, dock, scan or beam down'],
      ['V', 'Cockpit or chase view'],
      ['F', 'Leave the seat'],
    ],
  ],
  [
    'On foot',
    [
      ['W A S D', 'Move'],
      ['Shift', 'Run'],
      ['C', 'Crouch'],
      ['Space', 'Jump. Hunters hold it to fly'],
      ['LMB', 'Attack'],
      ['RMB', 'Aim, or block with a saber'],
      ['Q G', 'Your two powers'],
      ['R', 'Reload'],
      ['X', 'Draw or put away'],
      ['E', 'Interact'],
      ['H', 'Hold to beam up'],
      ['V', 'First or third person'],
      ['J', 'Missions'],
      ['U', 'Wardrobe'],
      ['P', 'Crew'],
      ['1 2 3 4', 'Emotes'],
    ],
  ],
]
export function Help({ close, link }: { close: () => void; link: Link }) {
  const [sense, set] = useState(link.sense)
  return (
    <Modal wide title="Controls" close={close}>
      <div className="by-help">
        {help.map(([title, list]) => (
          <section key={title}>
            <h3>{title}</h3>
            {list.map(([k, t]) => (
              <p key={t}>
                <span>
                  {k.split(' ').map((o) => (
                    <Key key={o}>{o}</Key>
                  ))}
                </span>
                {t}
              </p>
            ))}
          </section>
        ))}
      </div>
      <label className="by-name">
        Mouse speed
        <input
          type="range"
          min="0.3"
          max="2.5"
          step="0.1"
          value={sense}
          onChange={(e) => {
            link.sense = +e.target.value
            set(link.sense)
            localStorage.setItem('ronda-beyonders-sense', String(link.sense))
          }}
        />
      </label>
    </Modal>
  )
}
