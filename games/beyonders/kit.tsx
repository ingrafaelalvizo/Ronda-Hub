// Your character: the live model, weapons and powers, what you carry, and your ship.
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Gem, Rocket, Shirt, ShoppingBag, Swords, UserRound } from 'lucide-react'
import { Btn } from '../common/ui'
import {
  factions,
  guns,
  hulls,
  isForce,
  maxLevel,
  planetIds,
  planets,
  powers,
  rankOf,
  ranks,
  roles,
  saber,
  shipGuns,
  upgradeIds,
  upgrades,
  type Gun,
  type Power,
  type ShipGun,
  type Tool,
} from './data'
import { specOf } from './flight'
import { usePick, useProfile, type Live } from './live'
import {
  Bound,
  Dots,
  Meter,
  Sheet,
  Sub,
  gunName,
  number,
  placeName,
  powerIcons,
  style,
  type Page,
} from './sheet'
import { Arm, ShipPic } from './sketch'
import { powerFacts } from './wardrobe-state'
import { Booth } from './wardrobe-view'
import type { Profile } from './wire'

// The turntable. Its canvas lives and dies with the effect, so the browser gets its 3D context back at once.
function Model({
  profile,
  tool,
  drawn,
  still,
  bare,
}: {
  profile: Profile
  tool: Tool
  drawn: boolean
  still: boolean
  bare: boolean
}) {
  const host = useRef<HTMLDivElement>(null),
    booth = useRef<Booth>(undefined),
    [failed, fail] = useState(false),
    ink = factions[profile.faction].ink
  const look = bare ? { ...profile.look, helmet: 'none' as const } : profile.look
  useLayoutEffect(() => {
    const c = document.createElement('canvas')
    host.current!.append(c)
    try {
      booth.current = new Booth(c, look, tool, ink)
    } catch {
      fail(true)
    }
    return () => {
      c.remove()
      booth.current?.dispose()
      booth.current = undefined
    }
  }, [ink])
  useEffect(() => booth.current?.set(look, tool), [profile, bare, tool])
  useEffect(() => {
    const b = booth.current
    if (!b) return
    b.still = still
    b.show('full', drawn)
  }, [drawn, still])
  return (
    <div
      ref={host}
      className="by-model"
      role="img"
      aria-label="Your character. Drag to turn it."
      onPointerDown={(e) => e.currentTarget.setPointerCapture(e.pointerId)}
      onPointerMove={(e) => {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) booth.current?.spin(e.movementX * 0.011)
      }}
    >
      {failed && <p className="by-note">The model needs a second 3D view, which this browser refused.</p>}
    </div>
  )
}
const Stat = ({ name, value }: { name: string; value: string }) => (
  <div>
    <dt>{name}</dt>
    <dd>{value}</dd>
  </div>
)
function Character({ live, profile, look }: { live: Live; profile: Profile; look: () => void }) {
  const me = usePick(live, (v) => ({
      hp: Math.ceil(v.me.hp),
      max: Math.round(v.me.max),
      energy: Math.round(v.me.energy / 5) * 5,
      place: placeName(v.me.place, v, live.me),
      xp: v.me.xp,
    })),
    role = roles[profile.role],
    rank = rankOf(me.xp),
    from = 260 * rank * rank,
    to = 260 * (rank + 1) ** 2,
    last = rank === ranks.length - 1,
    s = profile.stats,
    fuel = isForce(profile.role) ? 'Force' : profile.role === 'hunter' ? 'Jetpack' : 'Suit power'
  return (
    <div className="by-who">
      <div>
        <h2>{live.v.crew.find((c) => c.id === live.me)?.name ?? role.name}</h2>
        <p style={{ color: factions[profile.faction].ink }}>
          {role.name}, {factions[profile.faction].name}
        </p>
      </div>
      <div className="by-rank">
        <b>{ranks[rank]}</b>
        <span>{last ? 'The highest rank' : `${number(to - me.xp)} experience to ${ranks[rank + 1]}`}</span>
        <i style={style({ '--f': last ? 1 : (me.xp - from) / (to - from) })} />
        <ol>
          {ranks.map((r, i) => (
            <li key={r} className={i < rank ? 'is-done' : i === rank ? 'is-now' : ''}>
              {r}
            </li>
          ))}
        </ol>
      </div>
      <div className="by-pair">
        <Meter name="Health" value={me.hp / me.max} text={`${me.hp} of ${me.max}`} />
        <Meter name={fuel} value={me.energy / 100} text={me.energy + '%'} />
      </div>
      <dl className="by-stats">
        <Stat name="Missions finished" value={number(s.jobs ?? 0)} />
        <Stat name="Enemies beaten" value={number(s.kills ?? 0)} />
        <Stat name="Ships destroyed" value={number(s.ships ?? 0)} />
        <Stat name="Settlements won" value={number(s.towns ?? 0)} />
        <Stat name="Relics" value={`${profile.relics.length} of 18`} />
        <Stat name="Secrets found" value={number(profile.eggs.length)} />
        <Stat name="Running speed" value={role.run + ' m/s'} />
        <Stat name="Now at" value={me.place} />
      </dl>
      <Btn icon={<Shirt />} onClick={look}>
        Change your look <Bound id="look" />
      </Btn>
    </div>
  )
}
const about: Record<Tool, string> = {
  rifle: 'Steady at any distance. The one to trust.',
  pistols: 'Two light guns. Quick to fire and quick to cool.',
  repeater: 'A storm of light shots. Runs long before it overheats, then cools slowly.',
  sniper: 'One shot, far away. Every shot heats it a lot.',
  scatter: 'Eight bolts at once. Terrible news up close, harmless from afar.',
  saber: 'Cuts anything in reach, throws shots back and never overheats.',
}
const shots = (g: Gun) => Math.round(1 / g.heat)
function Loadout({
  live,
  profile,
  send,
  at,
  pick,
}: {
  live: Live
  profile: Profile
  send: (d: unknown) => void
  at: Tool
  pick: (t: Tool) => void
}) {
  const r = roles[profile.role],
    now = profile.gear.tool,
    [slot, fill] = useState<0 | 1>(0),
    away = usePick(live, (v) => v.me.empty),
    last = useRef(0),
    fixed = r.powers.length <= 2
  const wear = (tool: Tool, pair: [Power, Power]) => {
    // The server takes one change every 0.4 seconds.
    const go = () => send({ type: 'look', look: profile.look, tool, powers: pair }),
      left = Math.max(0, last.current + 450 - performance.now())
    last.current = performance.now() + left
    if (left) window.setTimeout(go, left)
    else go()
  }
  const put = (p: Power) => {
    const pair = [...profile.gear.powers] as [Power, Power],
      other = pair.indexOf(p)
    if (other === slot) return
    if (other >= 0) pair[other] = pair[slot]
    pair[slot] = p
    wear(now, pair)
  }
  const g = at === 'saber' ? undefined : guns[at],
    e = now === 'saber' ? undefined : guns[now]
  return (
    <div className="by-load">
      <section>
        <h3>Weapons</h3>
        <div className={'by-racks' + (r.tools.length < 2 ? ' is-one' : '')} role="group" aria-label="Weapons">
          {r.tools.map((t) => (
            <button
              key={t}
              type="button"
              aria-pressed={t === at}
              onClick={() => pick(t)}
              onDoubleClick={() => t !== now && wear(t, profile.gear.powers)}
            >
              <Arm tool={t} look={profile.look} w={150} h={50} tint={t === now ? '#ffd28a' : '#cfcbc0'} />
              <span>{gunName(t)}</span>
              {t === now && <em>Equipped</em>}
            </button>
          ))}
        </div>
        <div className="by-armcard">
          <header>
            <strong>{gunName(at)}</strong>
            {at !== now && (
              <Btn tone="primary" size="small" disabled={away} onClick={() => wear(at, profile.gear.powers)}>
                {away ? 'Pick your weapon up first' : 'Equip'}
              </Btn>
            )}
          </header>
          <p>{about[at]}</p>
          {g ? (
            <div>
              <Meter
                name="Damage"
                value={(g.damage * g.pellets) / 100}
                now={e && (e.damage * e.pellets) / 100}
                text={g.pellets > 1 ? `${g.damage} × ${g.pellets}` : String(g.damage)}
              />
              <Meter name="Shots a second" value={g.rate / 12} now={e && e.rate / 12} text={String(g.rate)} />
              <Meter
                name="Range"
                value={Math.sqrt(g.range / 320)}
                now={e && Math.sqrt(e.range / 320)}
                text={g.range + ' m'}
              />
              <Meter
                name="Shots to overheat"
                value={Math.sqrt(shots(g) / 96)}
                now={e && Math.sqrt(shots(e) / 96)}
                text={String(shots(g))}
              />
              <Meter
                name="Time to cool"
                value={g.vent / 3}
                now={e && e.vent / 3}
                text={g.vent.toFixed(1) + ' s'}
                less
              />
            </div>
          ) : (
            <div>
              <Meter name="Damage" value={saber.damage / 100} text={String(saber.damage)} />
              <Meter name="Cuts a second" value={saber.rate / 12} text={String(saber.rate)} />
              <Meter name="Reach" value={saber.reach / 10} text={saber.reach + ' m'} />
              <Meter name="Thrown" value={saber.throwDamage / 100} text={String(saber.throwDamage)} />
            </div>
          )}
          <small>
            <Bound id="draw" /> draws and holsters it. <Bound id="drop" /> puts it down.
          </small>
        </div>
      </section>
      <section>
        <h3>Powers</h3>
        <div className="by-slots2" role="group" aria-label="Power slots">
          {profile.gear.powers.map((p, i) => {
            const Icon = powerIcons[p]
            return (
              <button
                key={i}
                type="button"
                aria-pressed={!fixed && slot === i}
                disabled={fixed}
                onClick={() => fill(i as 0)}
              >
                <Bound id={i ? 'power2' : 'power1'} />
                <Icon />
                <span>{powers[p].name}</span>
              </button>
            )
          })}
        </div>
        <p className="by-note">
          {fixed ? 'A Force wielder always carries both.' : 'Choose a slot, then the power that goes in it.'}
        </p>
        <ul className="by-powers">
          {r.powers.map((p) => {
            const Icon = powerIcons[p],
              on = profile.gear.powers.indexOf(p)
            return (
              <li key={p}>
                <button type="button" disabled={fixed} aria-pressed={on >= 0} onClick={() => put(p)}>
                  <Icon />
                  <b>{powers[p].name}</b>
                  {on >= 0 && <Bound id={on ? 'power2' : 'power1'} />}
                  <span>{powers[p].text}</span>
                  <small>
                    {powerFacts(p)
                      .map(([a, b]) => `${a} ${b}`)
                      .join(' · ')}
                  </small>
                </button>
              </li>
            )
          })}
        </ul>
      </section>
    </div>
  )
}
export const gear = [
  { id: 'armor', name: 'Armor plates', text: '+15 health for each level', price: 350 },
  { id: 'cell', name: 'Power cell', text: 'Energy comes back faster', price: 300 },
  {
    id: 'stash',
    name: 'Heat sinks',
    text: 'Shots heat your gun 10% less, and room for 6 more crates',
    price: 250,
  },
]
function Inventory({ live, profile }: { live: Live; profile: Profile }) {
  const me = usePick(live, ({ me }) => ({ credits: me.credits, cargo: me.cargo, captives: me.captives })),
    room = 12 + 6 * (profile.stats.stash ?? 0),
    owned = (Object.keys(shipGuns) as ShipGun[])
      .filter((g) => shipGuns[g].price)
      .flatMap((g) => profile.fits.filter((f) => profile.stats[f.hull + ':' + g]).map((f) => [g, f] as const))
  return (
    <div className="by-inv">
      <section className="by-money">
        <h3>Credits</h3>
        <b>{number(me.credits)}</b>
        <p>Spend them at the outfitter and the shipyard of any friendly station.</p>
      </section>
      <section>
        <h3>In the hold of your ship</h3>
        <div className="by-crates" role="img" aria-label={`${me.cargo} of ${room} crates`}>
          {Array.from({ length: room }, (_, i) => (
            <i key={i} className={i < me.cargo ? 'is-on' : ''} />
          ))}
        </div>
        <p>
          <strong>
            {me.cargo} of {room} crates.
          </strong>{' '}
          {me.cargo
            ? `Worth about ${number(me.cargo * 70)} credits to a merchant in any town, or on the black market. You lose them if the ship goes down.`
            : 'Take goods from freighters, vaults and wrecks, then sell them to a merchant.'}
        </p>
      </section>
      <section>
        <h3>Prisoners</h3>
        <p>
          <strong>{me.captives ? `${me.captives} in your cells.` : 'Nobody in your cells.'}</strong>{' '}
          {me.captives
            ? 'Bring them where your mission says.'
            : 'Weaken a target, then hold the use key next to them.'}
        </p>
      </section>
      <section className="is-wide">
        <h3>
          Relics <small>{profile.relics.length} of 18</small>
        </h3>
        <div className="by-relics">
          {planetIds.map((id) => (
            <div key={id}>
              <span>
                {[0, 1, 2].map((n) => (
                  <Gem key={n} className={profile.relics.includes(`relic:${id}:${n}`) ? 'is-on' : ''} />
                ))}
              </span>
              {planets[id].name}
            </div>
          ))}
        </div>
        <p>Three old things are hidden on every world. Each one is worth 250 credits when you find it.</p>
      </section>
      <section className="is-wide">
        <h3>Gear you bought</h3>
        <ul className="by-gear">
          {gear.map((o) => (
            <li key={o.id}>
              <b>{o.name}</b>
              <Dots n={profile.stats[o.id] ?? 0} of={3} />
              <span>{o.text}</span>
            </li>
          ))}
          {owned.map(([g, f]) => (
            <li key={g + f.hull}>
              <b>{shipGuns[g].name}</b>
              <em>{f.gun === g ? 'Mounted' : 'In store'}</em>
              <span>For the {f.name}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}
function Ship({ live, profile }: { live: Live; profile: Profile }) {
  const fit = profile.fits[profile.active],
    h = hulls[fit.hull],
    spec = specOf(fit),
    state = usePick(live, (v) => {
      const bay = v.bays.find((b) => b.o === live.me),
        s = v.s.find((o) => o.i === v.me.own)
      return {
        where: bay
          ? `On pad ${bay.pad + 1}, ${placeName(v.me.place, v)}`
          : v.me.ship === v.me.own && v.me.own
            ? 'You are aboard'
            : s
              ? 'Nearby'
              : 'Waiting for you',
        hull: bay ? bay.h : s ? s.h : 1,
      }
    })
  return (
    <div className="by-myship">
      <section>
        <ShipPic fit={fit} w={560} h={250} />
        <h2>{fit.name}</h2>
        <p>
          {h.name}, {h.kind.toLowerCase()}. {h.text}
        </p>
        <dl className="by-stats">
          <Stat name="Where" value={state.where} />
          <Stat name="Condition" value={Math.round(state.hull * 100) + '%'} />
          <Stat name="Crew" value={h.turrets ? `You and ${h.turrets} on turrets` : 'One seat'} />
          <Stat name="Weapon" value={shipGuns[fit.gun].name} />
        </dl>
      </section>
      <section>
        <h3>Performance</h3>
        <Meter name="Speed" value={spec.speed / 330} text={number(spec.speed) + ' m/s'} />
        <Meter name="Boost" value={spec.boost / 880} text={number(spec.boost) + ' m/s'} />
        <Meter name="Hull" value={Math.sqrt(spec.hp / 4600)} text={number(spec.hp)} />
        <Meter name="Shield" value={Math.sqrt(spec.shield / 2300)} text={number(spec.shield)} />
        <h3>Parts</h3>
        <ul className="by-gear">
          {upgradeIds.map((u) => (
            <li key={u}>
              <b>{upgrades[u].name}</b>
              <Dots n={fit.levels[u]} of={maxLevel} />
            </li>
          ))}
        </ul>
        {profile.fits.length > 1 && (
          <p>
            You also own{' '}
            {profile.fits
              .filter((f) => f !== fit)
              .map((f) => `${f.name} (${hulls[f.hull].name})`)
              .join(', ')}
            .
          </p>
        )}
        <p className="by-note">Change ships, parts and paint at a shipyard.</p>
      </section>
    </div>
  )
}
type Tab = 'who' | 'load' | 'bag' | 'ship'
export function KitSheet({ live, link, send, close, still }: Page & { still: boolean }) {
  const profile = useProfile(link)!,
    [tab, set] = useState<Tab>('who'),
    [at, pick] = useState<Tool>(profile.gear.tool),
    bare = usePick(live, (v) => v.me.bare),
    cargo = usePick(live, (v) => v.me.cargo + v.me.captives),
    body = tab === 'who' || tab === 'load'
  return (
    <Sheet title="Character" nav="kit" link={link} send={send} close={close}>
      <div className={'by-kit' + (body ? '' : ' is-plain')}>
        {body && (
          <Model
            profile={profile}
            tool={tab === 'load' ? at : profile.gear.tool}
            drawn={tab === 'load'}
            still={still}
            bare={bare}
          />
        )}
        <div className="by-kitbody">
          <Sub
            label="Character"
            value={tab}
            set={set}
            list={[
              { value: 'who', label: 'You', icon: UserRound },
              { value: 'load', label: 'Weapons and powers', icon: Swords },
              { value: 'bag', label: 'Inventory', icon: ShoppingBag, count: cargo },
              { value: 'ship', label: 'Ship', icon: Rocket },
            ]}
          />
          <div className="by-page" role="tabpanel" key={tab}>
            {tab === 'who' && <Character live={live} profile={profile} look={() => link.open('wardrobe')} />}
            {tab === 'load' && <Loadout live={live} profile={profile} send={send} at={at} pick={pick} />}
            {tab === 'bag' && <Inventory live={live} profile={profile} />}
            {tab === 'ship' && <Ship live={live} profile={profile} />}
          </div>
        </div>
      </div>
    </Sheet>
  )
}
