// Screens of one place or moment: missions, shipyard, outfitter, ID checks and the arcade.
import { useEffect, useRef, useState } from 'react'
import {
  Check,
  Coins,
  Crosshair,
  Gauge as Dial,
  MapPin,
  Paintbrush,
  Radio,
  Rocket,
  Shield,
  Snowflake,
  Swords,
  Wrench,
  X,
  type LucideIcon,
} from 'lucide-react'
import { Btn, Tabs } from '../common/ui'
import {
  factions,
  fleet,
  hulls,
  maxLevel,
  patterns,
  planets,
  shipGuns,
  upgradeIds,
  upgradePrice,
  upgrades,
  type Fit,
  type HullId,
  type ShipGun,
} from './data'
import { emblemNames } from './emblems'
import { specOf } from './flight'
import { gear } from './kit'
import { usePick, useProfile } from './live'
import { Portrait } from './portrait'
import { tracked } from './scene'
import { Dots, Empty, Sheet, number, type Page } from './sheet'
import type { JobView } from './wire'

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
export function Missions({ live, link, send, close, offers }: Page & { offers: JobView[] }) {
  const jobs = usePick(live, (v) => v.jobs),
    t = usePick(live, (v) => tracked(v)?.id),
    f = factions[link.profile!.faction]
  return (
    <Sheet title="Missions" nav="jobs" link={link} send={send} close={close}>
      <div className="by-two by-jobs">
        <section>
          <h2>In progress</h2>
          {!jobs.length && <Empty>Nothing yet. Take one from the board.</Empty>}
          {jobs.map((j) => (
            <JobCard key={j.id} j={j} on={j.id === t}>
              {j.id !== t && (
                <Btn size="small" icon={<Crosshair />} onClick={() => send({ type: 'track', id: j.id })}>
                  Track
                </Btn>
              )}
              <Btn size="small" icon={<X />} onClick={() => send({ type: 'dropjob', id: j.id })}>
                Drop
              </Btn>
            </JobCard>
          ))}
        </section>
        <section>
          <h2>{link.profile!.faction === 'hunter' ? 'Contracts' : `${f.name} board`}</h2>
          {jobs.length >= 4 && <p className="by-note">Four at a time. Finish or drop one first.</p>}
          {!offers.length && <Empty>The board is being updated.</Empty>}
          {offers.map((j) => (
            <JobCard key={j.id} j={j}>
              <Btn
                size="small"
                tone="primary"
                disabled={jobs.length >= 4}
                onClick={() => send({ type: 'job', id: j.id })}
              >
                Take it
              </Btn>
            </JobCard>
          ))}
        </section>
      </div>
    </Sheet>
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
export function Shipyard({ live, link, send, close }: Page) {
  const pr = useProfile(link)!,
    docked = usePick(live, (v) => v.me.place.startsWith('station:')),
    purse = usePick(live, (v) => v.me.credits),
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
          <Coins /> {number(purse)}
        </span>
        <Btn tone="ghost" size="small" onClick={close} aria-label="Close" sound="back">
          <X />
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
                disabled={!docked || (!have && purse < shipGuns[g].price)}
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
                <Dots n={l} of={maxLevel} />
                <Btn
                  size="small"
                  tone={l < maxLevel ? 'primary' : 'plain'}
                  disabled={!docked || l >= maxLevel || purse < price}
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
            disabled={!docked || (!owned(look) && purse < h.price)}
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
const icons = { armor: Shield, cell: Dial, stash: Snowflake } as Record<string, LucideIcon>
export function Shop({ live, link, send, close }: Page) {
  const pr = useProfile(link)!,
    purse = usePick(live, (v) => v.me.credits)
  return (
    <Sheet
      size="small"
      title="Outfitter"
      close={close}
      aside={
        <span className="by-cash">
          <Coins /> {number(purse)}
        </span>
      }
    >
      <div className="by-shop">
        {gear.map(({ id, name, text, price }) => {
          const l = pr.stats[id] ?? 0,
            cost = price * (l + 1),
            Icon = icons[id]
          return (
            <div key={id} className="by-part">
              <Icon />
              <strong>{name}</strong>
              <small>{text}</small>
              <Dots n={l} of={3} />
              <Btn
                size="small"
                tone="primary"
                disabled={l >= 3 || purse < cost}
                sound="cash"
                onClick={() => send({ type: 'shop', item: id })}
              >
                {l >= 3 ? 'Best' : number(cost) + ' cr'}
              </Btn>
            </div>
          )
        })}
        <p className="by-note">
          Weapons and powers of your role are free. Change them in the character menu.
        </p>
        <Btn icon={<Swords />} onClick={() => link.open('kit')}>
          Weapons and powers
        </Btn>
      </div>
    </Sheet>
  )
}
export function Inspection({ live, send, close }: Page) {
  const c = usePick(live, (v) => v.check ?? null)
  if (!c) return null
  const row = (label: string, value: string) => (
    <div key={label}>
      <small>{label}</small>
      <b>{value}</b>
    </div>
  )
  return (
    <Sheet size="wide" title={'Inspection: ' + c.ship} close={close}>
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
    </Sheet>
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
    <Sheet size="small" title="Rock Hopper '88" close={close}>
      <canvas ref={ref} width={160} height={220} className="by-arcade" />
      <p className="by-note">Best score {best}. Move with A and D.</p>
    </Sheet>
  )
}
