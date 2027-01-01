// Star map, weapon bench, comms map, shipyard, supplies and settings.
import { useState } from 'react'
import {
  Coins,
  Crown,
  Fuel,
  Gem,
  Hammer,
  HeartPulse,
  Lightbulb,
  Megaphone,
  Navigation,
  Package,
  Radar,
  ShipWheel,
  Undo2,
  Unlock,
  Wrench,
  Zap,
} from 'lucide-react'
import { Btn, Modal } from '../common/ui'
import {
  armory,
  batteries,
  battery,
  canReviveAtStation,
  frames,
  heroes,
  heroIds,
  items,
  liveries,
  maxLevel,
  mobs,
  mobIds,
  place,
  places,
  posts,
  power,
  recipes,
  spareMax,
  store,
  rules,
  upgradeCost,
  upgrades,
  weapons,
  type Cost,
  type WeaponId,
} from './data'
import { cell, inShip, inside, isInside, roomAt } from './ground'
import { pose } from './beasts'
import type { Game } from './scene'
import { sens, fovChoice } from './scene'
import type { View } from './sim'
import { gapTo, reach } from './space'
import { Lock } from './walk'

type P = { v: View; g: Game; id: string; send: (a: unknown) => void }
const hex = (n: number) => '#' + n.toString(16).padStart(6, '0')
const xs = places.map((q) => q.at[0]),
  zs = places.map((q) => q.at[2]),
  west = Math.min(...xs),
  east = Math.max(...xs),
  north = Math.min(...zs),
  south = Math.max(...zs)
export function MapPanel({ v, g, id, send }: P) {
  const captain = v.captain === id,
    s = v.ship,
    [sel, set] = useState(s.dest),
    p = place(sel)!,
    bounty = v.bounties.find((b) => b.place === sel)
  const X = (n: number) => 7 + ((n - west) / (east - west)) * 86,
    Z = (n: number) => 7 + ((n - north) / (south - north)) * 82
  const cost = Math.ceil((Math.max(0, gapTo(s, p) - reach(p)) / 53) * 0.27),
    who = v.crew.find((c) => c.id === v.captain)?.name ?? 'The captain',
    pilots = v.crew.filter((c) => !c.bot)
  return (
    <Modal title="Star map" wide close={() => g.resume()}>
      <div className="gk-map">
        <div className="gk-sky">
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
            <line x1={X(s.x)} y1={Z(s.z)} x2={X(p.at[0])} y2={Z(p.at[2])} vectorEffect="non-scaling-stroke" />
          </svg>
          {places.map((q) => (
            <button
              key={q.id}
              type="button"
              className={
                `is-${q.biome} is-${q.kind}` +
                (q.id === sel ? ' is-on' : '') +
                (q.id === s.dest ? ' is-dest' : '')
              }
              style={{ left: X(q.at[0]) + '%', top: Z(q.at[2]) + '%' }}
              onClick={() => {
                g.w.audio.play('tick')
                set(q.id)
              }}
            >
              <i />
              <b>{q.name}</b>
              {q.kind === 'danger' && <small>{'◆'.repeat(q.tier)}</small>}
            </button>
          ))}
          <span
            className="gk-you"
            style={{
              left: X(s.x) + '%',
              top: Z(s.z) + '%',
              transform: `translate(-50%,-50%) rotate(${-s.yaw}rad)`,
            }}
          >
            <Navigation size={20} />
          </span>
        </div>
        <aside>
          <h3>{p.name}</h3>
          <p>{p.note}</p>
          {p.kind === 'danger' ? (
            <>
              <dl>
                <dt>Danger</dt>
                <dd>
                  {['', 'Low', 'High', 'Deadly', 'Forbidden'][p.tier]}. Loot is worth{' '}
                  {['', '1×', '1.45×', '1.95×', '2.6×'][p.tier]}
                </dd>
                <dt>Hazard</dt>
                <dd>{p.hazard}</dd>
                <dt>Bounty</dt>
                <dd>
                  {bounty?.done ? 'Collected' : bounty ? `${bounty.name} · ${bounty.value} credits` : 'None'}
                </dd>
              </dl>
              <ul>
                {p.mobs.map(([k]) => (
                  <li key={k}>
                    <b>{mobs[k].name}</b> {mobs[k].tip}
                  </li>
                ))}
              </ul>
              <small>Landing uses one of your {v.cycles} cycles when you leave</small>
            </>
          ) : (
            <dl>
              <dt>Safe</dt>
              <dd>
                {p.kind === 'market'
                  ? 'Sell loot, upgrade the ship, buy supplies'
                  : p.kind === 'mine'
                    ? 'Free alloy and crystal, once per expedition'
                    : 'Fills the tank for credits'}
              </dd>
            </dl>
          )}
          <p className={'gk-cost' + (cost > s.fuel ? ' is-bad' : '')}>
            <Fuel size={16} /> About {cost} of {Math.round(s.fuel)} fuel
          </p>
          <Btn k="B" disabled={v.phase !== 'space'} onClick={() => g.open('ship')}>
            Ship & turrets
          </Btn>
          {captain ? (
            <>
              <Btn
                tone="primary"
                sound="go"
                disabled={v.phase !== 'space'}
                onClick={() => {
                  send({ type: 'course', id: sel })
                  send({ type: 'helm', id: 'auto' })
                  g.resume()
                }}
              >
                Autopilot there
              </Btn>
              <Btn
                disabled={v.phase !== 'space'}
                onClick={() => {
                  send({ type: 'course', id: sel })
                  g.resume()
                }}
              >
                Set the course only
              </Btn>
              {pilots.length > 1 && (
                <div className="gk-helm">
                  <small>
                    <ShipWheel size={14} /> Who may fly
                  </small>
                  {pilots.map((c) => (
                    <Btn
                      key={c.id}
                      size="small"
                      on={v.ship.helm === c.id || (!v.ship.helm && c.id === v.captain)}
                      onClick={() => send({ type: 'helm', id: c.id })}
                    >
                      {c.id === id ? 'Me' : c.name}
                    </Btn>
                  ))}
                </div>
              )}
              {s.fuel <= 8 && (
                <Btn onClick={() => send({ type: 'tow' })}>Call a tow to a fuel station (50 credits)</Btn>
              )}
            </>
          ) : (
            <p className="gk-hint">
              <Crown size={16} /> {who} sets the course. Point at a world and talk it over
            </p>
          )}
        </aside>
      </div>
    </Modal>
  )
}
export function ShipPanel({ v, g, id, send }: P) {
  const ship = v.ship,
    me = v.crew.find((c) => c.id === id)!,
    captain = v.captain === id,
    edit = captain && !v.raid,
    busy = me.bag.some((q) => items[q.kind].big)
  return (
    <Modal title="Ship & turrets" close={() => g.resume()}>
      <div className="gk-outfit">
        <div className="gk-spec">
          <b>{frames[ship.frame].detail}</b>
          <Btn
            size="small"
            onClick={() => {
              g.previewAngle += Math.PI / 2
            }}
          >
            Rotate
          </Btn>
        </div>
        <small>{frames[ship.frame].name} · Change ship at the Halo Bazaar shipyard</small>
        <div className="gk-colors">
          {liveries.map((q, n) => (
            <button
              key={q.name}
              title={q.name}
              aria-label={q.name}
              type="button"
              aria-pressed={ship.paint === n}
              disabled={!edit}
              style={{
                background: `linear-gradient(120deg, ${hex(q.body)} 56%, ${hex(q.stripe)} 56% 72%, ${hex(q.trim)} 72%)`,
              }}
              onClick={() => send({ type: 'outfit', id: 'paint', n })}
            />
          ))}
          <span>{liveries[ship.paint].name}</span>
        </div>
        {ship.guns.map((index, post) => {
          const gun = battery(post, index),
            who = v.crew.find((q) => q.lock === Lock.seat && q.post === post),
            available = post > 0 && (!who || who.bot) && me.lock === Lock.free && !busy
          return (
            <section key={post}>
              <div className="gk-spec">
                <b>{post ? posts[post] : 'Nose guns'}</b>
                {available ? (
                  <Btn
                    size="small"
                    tone="primary"
                    aria-label={`Man ${posts[post].toLowerCase()}`}
                    onClick={() => {
                      send({ type: 'station', n: post })
                      g.resume()
                    }}
                  >
                    {who ? 'Replace AI' : 'Take turret'}
                  </Btn>
                ) : (
                  <span>{who?.name ?? (post ? 'Free' : 'Pilot')}</span>
                )}
              </div>
              <div className="gk-choices">
                {batteries.map((q, n) => (
                  <Btn
                    key={q.name}
                    size="small"
                    on={index === n}
                    disabled={!edit}
                    aria-label={`${post ? posts[post] : 'Nose guns'} · ${q.name}`}
                    onClick={() => send({ type: 'outfit', id: 'gun', key: String(post), n })}
                  >
                    {q.name}
                  </Btn>
                ))}
              </div>
              <small>
                {gun.damage} damage · {gun.delay} s interval · {Math.round(gun.heat * 100)}% heat
              </small>
            </section>
          )
        })}
        <p>
          {busy
            ? 'Drop your large item to take a turret.'
            : me.lock === Lock.seat
              ? 'Press E to leave your station before changing seats.'
              : 'Take a turret, aim with the mouse and fire with left click. Press E to return.'}
        </p>
        <small>
          {v.raid
            ? 'Refitting is locked during combat.'
            : !captain
              ? 'The captain outfits the ship.'
              : 'Changes apply immediately to the whole crew.'}{' '}
          {!v.hard && 'Pirates appear on Hardcore.'}
        </small>
      </div>
    </Modal>
  )
}
const Price = ({ c, v }: { c: Cost; v: View }) => (
  <span className="gk-price">
    {c.alloy > 0 && (
      <em className={v.alloy < c.alloy ? 'is-bad' : ''}>
        <Hammer size={13} /> {c.alloy}
      </em>
    )}
    {c.crystal > 0 && (
      <em className={v.crystal < c.crystal ? 'is-bad' : ''}>
        <Gem size={13} /> {c.crystal}
      </em>
    )}
  </span>
)
export function BenchPanel({ v, g, id, send }: P) {
  const me = v.crew.find((c) => c.id === id)!,
    rocky = me.hero === 'rocky',
    human = v.crew.some((c) => c.hero === 'rocky' && !c.bot),
    may = rocky || !human,
    [to, set] = useState(id),
    [tools, showTools] = useState(false),
    t = v.crew.find((c) => c.id === to) ?? me
  const cost = upgradeCost(t.level)
  const personal = t.id === id || t.bot
  const atShip = t.lock === Lock.free && inShip(t)
  // Ammo is sold for guns this crew member owns, one pack at a time.
  const ammo = (key: WeaponId) => {
    const pack = weapons[key].pack,
      left = t.ammo[key]
    if (!pack || left === undefined || !personal || !atShip) return null
    const full = left >= spareMax(key) + pack.cells
    return (
      <Btn
        size="small"
        icon={<Package size={15} />}
        aria-label={`Buy ${weapons[key].name} ammo`}
        disabled={full || v.credits < pack.price}
        onClick={() => send({ type: 'ammo', id: key, key: t.id })}
      >
        {full ? 'Ammo full' : `+${pack.box} ammo · ${pack.price} cr`}
      </Btn>
    )
  }
  const loaded = t.ammo[t.weapon]
  return (
    <Modal title="Weapon bench" wide close={() => g.resume()}>
      <div className="gk-bench">
        <p className="gk-stock">
          <Coins size={16} /> {v.credits} crew credits · <Hammer size={16} /> {v.alloy} alloy{' '}
          <Gem size={16} /> {v.crystal} crystal
          <span>
            {may ? 'Materials pay for tools and upgrades' : 'Rocky builds tools and upgrades weapons'}
          </span>
        </p>
        <nav>
          {v.crew.map((c) => (
            <Btn
              key={c.id}
              on={c.id === t.id}
              onClick={() => set(c.id)}
              style={{ '--c': hex(heroes[c.hero].color) } as React.CSSProperties}
            >
              {c.id === id ? 'Me' : c.name}
            </Btn>
          ))}
        </nav>
        <section className="gk-tune">
          <div>
            <small>{t.name} carries</small>
            <h3>{weapons[t.weapon].name}</h3>
            <p>
              {t.weapon === 'none'
                ? 'Buy a weapon or save credits and travel light'
                : `Level ${t.level} · ${Math.round(weapons[t.weapon].damage * power(t.level) * (weapons[t.weapon].pellets > 1 ? weapons[t.weapon].pellets : 1))} damage`}
              {loaded !== undefined && (
                <b className={loaded <= weapons[t.weapon].pack!.cells ? 'is-low' : ''}>
                  {loaded ? ` · ${loaded} rounds` : ' · No ammo'}
                </b>
              )}
            </p>
          </div>
          {ammo(t.weapon)}
          {t.weapon !== 'none' && (
            <Btn
              tone="primary"
              icon={<Wrench size={16} />}
              sound="wrench"
              disabled={!may || t.level >= maxLevel || v.alloy < cost.alloy || v.crystal < cost.crystal}
              onClick={() => send({ type: 'tune', id: t.id })}
            >
              {t.level >= maxLevel ? 'Fully upgraded' : `Upgrade to level ${t.level + 1}`}
              {t.level < maxLevel && <Price c={cost} v={v} />}
            </Btn>
          )}
          <Btn size="small" onClick={() => showTools(!tools)}>
            {tools ? 'Weapons' : 'Build tools'}
          </Btn>
        </section>
        {!tools && !personal ? (
          <p className="gk-hint">
            Players choose their own weapons. Select yourself or an AI crewmate to buy equipment.
          </p>
        ) : !tools && !atShip ? (
          <p className="gk-hint">Wait until {t.name} is back aboard and off duty.</p>
        ) : !tools ? (
          <div className="gk-armory">
            {armory.map(({ id: key, price }) => {
              const w = weapons[key],
                equipped = t.weapon === key,
                owned = t.owned.includes(key)
              return (
                <div key={key} className={equipped ? 'is-equipped' : ''}>
                  <div>
                    <b>{w.name}</b>
                    <small>{w.note}</small>
                  </div>
                  <span>
                    {w.damage}
                    {w.pellets > 1 ? ' × ' + w.pellets : ''} dmg
                    <small>
                      {w.pack
                        ? owned
                          ? t.ammo[key] + ' rounds left'
                          : `${w.pack.cells} + ${w.pack.spare} rounds`
                        : w.range + ' m reach'}
                    </small>
                  </span>
                  <div className="gk-buy">
                    {owned && !equipped && ammo(key)}
                    <Btn
                      size="small"
                      sound="cash"
                      aria-label={(equipped ? 'Equipped ' : owned ? 'Equip ' : 'Buy ') + w.name}
                      disabled={equipped || (!owned && v.credits < price)}
                      onClick={() => send({ type: 'arm', id: key, key: t.id })}
                    >
                      {equipped ? 'Equipped' : owned ? 'Equip' : 'Buy · ' + price + ' cr'}
                    </Btn>
                  </div>
                </div>
              )
            })}
            <small>
              Purchased weapons stay with this crew member for the expedition, with the rounds left in them.
              Every departure prints free rounds until each gun holds two magazines.
            </small>
          </div>
        ) : (
          <div className="gk-recipes">
            {recipes.map((r) => {
              const full = t.bag.length >= heroes[t.hero].slots
              return (
                <article key={r.id}>
                  <h4>{r.name}</h4>
                  <p>{r.note}</p>
                  <Btn
                    size="small"
                    sound="hammer"
                    disabled={!may || full || v.alloy < r.alloy || v.crystal < r.crystal}
                    onClick={() => send({ type: 'craft', id: r.id, key: t.id })}
                  >
                    {full ? 'Bag full' : 'Build'} {!full && <Price c={r} v={v} />}
                  </Btn>
                </article>
              )
            })}
          </div>
        )}
        {tools && !v.alloy && (
          <p className="gk-hint">
            Out of alloy. Quarry Moon has plenty, and ore glitters near every landing site
          </p>
        )}
      </div>
    </Modal>
  )
}
export function CommsPanel({ v, g, id, send }: P) {
  const lv = g.map,
    me = v.crew.find((c) => c.id === id)!,
    tech = me.hero === 'tech',
    away = v.crew.filter((c) => !inShip(c) && c.lock !== Lock.dead).length
  const here = lv.rooms[isInside(me.x) ? roomAt(lv, me.x, me.z) : 0]?.level ?? 1,
    [floor, setFloor] = useState(here)
  if (v.phase !== 'ground' || !lv.rooms.length)
    return (
      <Modal title="Ship computer" close={() => g.resume()}>
        <p className="gk-hint">The computer finds a facility after you land on a dangerous world</p>
      </Modal>
    )
  const shown = lv.rooms.filter((q) => q.level === floor)
  const x0 = Math.min(...shown.map((q) => q.x)) - cell / 2,
    x1 = Math.max(...shown.map((q) => q.x)) + cell / 2,
    z0 = Math.min(...shown.map((q) => q.z)) - cell / 2,
    z1 = Math.max(...shown.map((q) => q.z)) + cell / 2
  const w = x1 - x0,
    d = z1 - z0
  const joined = [...lv.links].flatMap(([a, list]) =>
    list.filter((b) => b > a).map((b) => [lv.rooms[a], lv.rooms[b]] as const),
  )
  const chambers = lv.rooms.map((q, i) => {
    if (i !== q.chamber) return
    const tiles = lv.rooms.filter((r) => r.chamber === i),
      xs = tiles.map((r) => r.x),
      zs = tiles.map((r) => r.z),
      pad = q.type === 'hall' ? 2.6 : 4.7
    return {
      x: Math.min(...xs) - pad,
      y: Math.min(...zs) - pad,
      width: Math.max(...xs) - Math.min(...xs) + pad * 2,
      height: Math.max(...zs) - Math.min(...zs) + pad * 2,
    }
  })
  return (
    <Modal title="Ship computer" wide close={() => g.resume()}>
      <div className="gk-comms">
        <nav>
          {Array.from({ length: lv.ground.descents.length + 1 }, (_, i) => (
            <Btn key={i} size="small" on={floor === i + 1} onClick={() => setFloor(i + 1)}>
              Level {i + 1}
            </Btn>
          ))}
        </nav>
        <svg
          viewBox={`${x0 - 2} ${z0 - 5} ${w + 4} ${d + 8}`}
          role="img"
          aria-label={`Map of level ${floor}`}
        >
          {joined.map(([a, b], i) => (
            <line key={i} x1={a.x} y1={a.z} x2={b.x} y2={b.z} className="way" />
          ))}
          {lv.rooms.map((q, i) => (
            <g
              key={i}
              className={
                'room is-' +
                q.type +
                (v.decoyWait ? '' : ' can') +
                (!v.power || v.dark.includes(i) || q.light === 'off' ? ' is-dark' : '')
              }
              onClick={(event) => {
                if (v.decoyWait) return
                // Large chambers share one outline. Place the decoy in the clicked cell.
                const transform = event.currentTarget.getScreenCTM()
                if (!transform) return
                const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(transform.inverse())
                const tile = roomAt(lv, point.x, point.y)
                send({ type: 'remote', id: 'decoy', n: lv.rooms[tile]?.chamber === i ? tile : i })
              }}
            >
              {chambers[i] && <rect {...chambers[i]} rx={0.8} />}
              {q.type === 'stairs' && (
                <text x={q.x} y={q.z + 0.8}>
                  ↓ L{q.level + 1}
                </text>
              )}
              {q.type === 'vault' && (
                <text x={q.x} y={q.z + 0.8}>
                  Vault
                </text>
              )}
              {i === 0 && (
                <text x={q.x} y={q.z + 0.8}>
                  Entrance
                </text>
              )}
            </g>
          ))}
          {lv.gates.map((q, i) => (
            <circle key={i} cx={q.in.x} cy={q.in.z} r={0.9} className="exit" />
          ))}
          {lv.doors.map((q, i) => (
            <g
              key={i}
              className={'door' + (v.doors[i] ? ' is-open' : '') + (v.doors[i] && !tech ? ' is-fixed' : '')}
              onClick={() =>
                (!v.doors[i] || tech) && send({ type: 'remote', id: v.doors[i] ? 'seal' : 'door', n: i })
              }
            >
              <circle cx={q.x} cy={q.z} r={1.7} />
              {!v.doors[i] && (
                <path
                  d={`M${q.x - 0.7} ${q.z - 0.1}h1.4v1h-1.4zM${q.x - 0.4} ${q.z - 0.1}v-.5a.4.4 0 0 1 .8 0v.5`}
                />
              )}
            </g>
          ))}
          {(v.items as [number, string, number, number, number, number][])
            .filter((q) => isInside(q[2]))
            .map((q) => (
              <rect
                key={q[0]}
                x={q[2] - 0.35}
                y={q[4] - 0.35}
                width={0.7}
                height={0.7}
                className={'loot' + (q[1] === 'bounty' ? ' is-bounty' : '')}
              />
            ))}
          {!v.power && lv.breaker && (
            <path
              className="spark"
              d={`M${lv.breaker.x + 0.4} ${lv.breaker.z - 1.8}l-1.5 2h1.1l-.5 1.8 1.7-2.2h-1.1z`}
            >
              <title>Breaker box</title>
            </path>
          )}
          {/* Comms cannot see the Gloam. A Skinwalker shows up as a crewmate without a name. */}
          {v.mobs
            .filter((m) => m[7] === pose)
            .map((m) => (
              <g
                key={m[0] as number}
                style={
                  {
                    '--c': hex(heroes[heroIds[(m[10] as number) - 1] ?? 'quill'].color),
                  } as React.CSSProperties
                }
                className="mate"
              >
                <circle cx={m[2] as number} cy={m[4] as number} r={0.95} />
                <text x={m[2] as number} y={(m[4] as number) - 1.4}>
                  ?
                </text>
              </g>
            ))}
          {v.mobs
            .filter(
              (m) =>
                isInside(m[2] as number) && m[7] !== 8 && m[7] !== pose && mobIds[m[1] as number] !== 'shade',
            )
            .map((m) => (
              <circle
                key={m[0] as number}
                cx={m[2] as number}
                cy={m[4] as number}
                r={m[9] ? 1.1 : 0.7}
                className="mob"
              >
                <title>{mobs[mobIds[m[1] as number]].name}</title>
              </circle>
            ))}
          {v.crew
            .filter((c) => isInside(c.x) && c.lock !== Lock.dead)
            .map((c) => (
              <g
                key={c.id}
                style={{ '--c': hex(heroes[c.hero].color) } as React.CSSProperties}
                className={'mate' + (c.lock === Lock.down ? ' is-down' : '')}
              >
                <circle cx={c.x} cy={c.z} r={0.95} />
                <text x={c.x} y={c.z - 1.4}>
                  {c.name}
                </text>
              </g>
            ))}
        </svg>
        <aside>
          <p>
            {tech
              ? 'You can use this computer from anywhere.'
              : me.hero === 'rocky'
                ? 'You reach the computer from anywhere.'
                : 'Guide the crew from here. Tech has more options.'}
          </p>
          <Btn
            icon={<Lightbulb size={16} />}
            disabled={v.lightWait > 0 || !v.power}
            onClick={() => send({ type: 'remote', id: 'lights' })}
          >
            {!v.power
              ? 'No power. Reset the breaker'
              : v.lights > 0
                ? `Lights on · ${Math.ceil(v.lights)}`
                : v.lightWait
                  ? `Lights ready in ${v.lightWait}`
                  : 'Turn all lights on'}
          </Btn>
          {tech && (
            <>
              <Btn
                icon={<Radar size={16} />}
                disabled={v.scanWait > 0}
                onClick={() => send({ type: 'remote', id: 'scan' })}
              >
                {v.reveal > 0
                  ? `Scan running · ${Math.ceil(v.reveal)}`
                  : v.scanWait
                    ? `Scan ready in ${v.scanWait}`
                    : 'Scan for movement'}
              </Btn>
              <Btn
                icon={<Zap size={16} />}
                disabled={v.patchWait > 0 || (!!v.power && !v.dark.length)}
                onClick={() => send({ type: 'remote', id: 'patch' })}
              >
                {v.power && !v.dark.length
                  ? 'Power is stable'
                  : v.patchWait
                    ? `Reroute ready in ${v.patchWait}`
                    : 'Reroute the power'}
              </Btn>
              <Btn
                icon={<Undo2 size={16} />}
                disabled={!!v.tele.mode || v.tele.wait > 0 || !away}
                onClick={() => send({ type: 'teleport', key: 'back' })}
              >
                {v.tele.mode
                  ? 'Teleporter charging'
                  : v.tele.wait
                    ? `Teleporter ready in ${v.tele.wait}`
                    : away
                      ? 'Recall someone at random'
                      : 'Everyone is aboard'}
              </Btn>
            </>
          )}
          <p>
            <Megaphone size={16} />{' '}
            {v.decoyWait
              ? `Decoy ready in ${v.decoyWait}`
              : 'Click a room to play a decoy noise. Listeners love it'}
          </p>
          <p>
            <Unlock size={16} />{' '}
            {tech ? 'Click a door to open it or seal it shut' : 'Click a lock to open that door'}
          </p>
          <p>
            Amber stairs connect {lv.ground.descents.length + 1} levels. The vault is on the lowest floor.
          </p>
          <ul>
            <li className="k-mob">Creature</li>
            <li className="k-loot">Loot</li>
            <li className="k-exit">Exit</li>
            <li className="k-dark">No light</li>
          </ul>
          <small>
            {Math.max(0, v.crew.filter((c) => isInside(c.x)).length)} of the crew inside,{' '}
            {Math.round(Math.max(0, inside ? v.mobs.filter((m) => isInside(m[2] as number)).length : 0))}{' '}
            creatures
          </small>
        </aside>
      </div>
    </Modal>
  )
}
export function YardPanel({ v, g, id, send }: P) {
  const fix = Math.ceil((100 - v.ship.hull) * 0.5)
  return (
    <Modal title="Shipyard" wide close={() => g.resume()}>
      <p className="gk-stock">
        <Coins size={16} /> {v.credits} credits{' '}
        <span>Money spent here does not touch the quota you already paid</span>
      </p>
      <h3>Change ship</h3>
      {id !== v.captain && <p className="gk-hint">Only the captain can change the hull.</p>}
      <div className="gk-hulls">
        {frames.map((f, n) => (
          <Btn
            key={f.name}
            on={n === v.ship.frame}
            disabled={id !== v.captain || n === v.ship.frame}
            onClick={() => send({ type: 'outfit', id: 'frame', n })}
          >
            <svg viewBox="0 0 96 48" aria-hidden="true">
              <path
                fill="currentColor"
                fillRule="evenodd"
                d={
                  [
                    'M48 2 55 10 58 22 68 26 70 14 80 14 83 40 68 40 68 34 58 35 56 44 40 44 38 35 28 34 28 40 13 40 16 14 26 14 28 26 38 22 41 10Z',
                    'M48 1 54 15 88 36 88 42 62 35 60 44 36 44 34 35 8 42 8 36 42 15Z',
                    'M37 6 59 6 61 12 82 12 87 24 87 38 80 44 65 44 65 39 31 39 31 44 16 44 9 38 9 24 14 12 35 12Z',
                    'M48 2 L58 15 Q76 17 94 4 Q85 31 62 36 L56 44 H40 L34 36 Q11 31 2 4 Q20 17 38 15 Z',
                    'M48 2 58 10 62 20H68V27H62L56 44H40L34 27H28V20H34L38 10Z M1 24a15 20 0 1 0 30 0a15 20 0 1 0 -30 0 M8 24a8 13 0 1 0 16 0a8 13 0 1 0 -16 0 M65 24a15 20 0 1 0 30 0a15 20 0 1 0 -30 0 M72 24a8 13 0 1 0 16 0a8 13 0 1 0 -16 0',
                    'M40 12 33 1 28 2 25 15A20 17 0 0 0 28 42Q48 50 68 42A20 17 0 0 0 73 20L79 18V5Q75 0 71 5V15L67 12 63 2 58 1 52 12Z M42 28a6 5 0 1 0 12 0a6 5 0 1 0 -12 0',
                  ][n]
                }
              />
              <path d="M48 11 53 21 43 21Z" fill="#172837" />
              <path d="M41 44h14" stroke="#7df8fb" strokeWidth="3" />
            </svg>
            <b>{f.name}</b>
            {f.dlc && <span className="gk-pack">Free DLC</span>}
            <small>{n === v.ship.frame ? 'Current ship' : f.detail}</small>
          </Btn>
        ))}
      </div>
      <div className="gk-recipes">
        {upgrades.map((u, i) => {
          const now = v.up[i],
            price = u.price[now]
          return (
            <article key={u.id}>
              <h4>{u.name}</h4>
              <p>{u.note}</p>
              <i className="gk-pips">
                {u.price.map((_, k) => (
                  <em key={k} className={k < now ? 'is-on' : ''} />
                ))}
              </i>
              <Btn
                size="small"
                sound="cash"
                disabled={!price || v.credits < price}
                onClick={() => send({ type: 'yard', id: u.id })}
              >
                {price ? `Upgrade · ${price}` : 'Complete'}
              </Btn>
            </article>
          )
        })}
      </div>
      <Btn
        icon={<Wrench size={16} />}
        disabled={fix < 1 || v.credits < fix}
        onClick={() => send({ type: 'repair' })}
      >
        {fix < 1 ? 'Hull is fine' : `Repair the hull · ${fix}`}
      </Btn>
    </Modal>
  )
}
export function StorePanel({ v, g, id, send }: P) {
  const me = v.crew.find((c) => c.id === id)!
  const note: Record<string, string> = {
    medkit: 'Heals 70 health',
    stun: 'Freezes creatures for 5 s',
    alloy: 'For the weapon bench',
    crystal: 'For the weapon bench',
  }
  return (
    <Modal title="Supplies & recovery" close={() => g.resume()}>
      <p className="gk-stock">
        <Coins size={16} /> {v.credits} credits <HeartPulse size={16} /> Bag {me.bag.length} of{' '}
        {heroes[me.hero].slots}
      </p>
      {v.rescueDebt > 0 && <p>{v.rescueDebt} credits owed on next salvage sale</p>}
      <div className="gk-recipes">
        {v.crew.filter(canReviveAtStation).map((c) => {
          const price = c.recovery === 'aboard' ? 0 : rules.cloneFee
          return (
            <article key={c.id}>
              <h4>{c.name}</h4>
              <p>{price ? 'Lost on a mission' : 'Body recovered'}</p>
              <Btn
                size="small"
                sound="cash"
                disabled={v.credits < price}
                onClick={() => send({ type: 'revive', id: c.id })}
              >
                Revive · {price || 'Free'}
              </Btn>
            </article>
          )
        })}
        {store.map((q) => (
          <article key={q.id}>
            <h4>{q.name}</h4>
            <p>{note[q.id]}</p>
            <Btn
              size="small"
              sound="cash"
              disabled={v.credits < q.price}
              onClick={() => send({ type: 'buy', id: q.id })}
            >
              Buy · {q.price}
            </Btn>
          </article>
        ))}
      </div>
    </Modal>
  )
}
export function SettingsPanel({ g }: { g: Game }) {
  const [s, setS] = useState(sens()),
    [f, setF] = useState(fovChoice())
  return (
    <Modal title="Game settings" close={() => g.resume()}>
      <div className="gk-set">
        <label>
          Mouse sensitivity <b>{s.toFixed(2)}</b>
          <input
            type="range"
            min="0.2"
            max="3"
            step="0.05"
            value={s}
            onChange={(e) => (setS(+e.target.value), localStorage.setItem('gk-sens', e.target.value))}
          />
        </label>
        <label>
          Field of view <b>{f}°</b>
          <input
            type="range"
            min="60"
            max="95"
            step="1"
            value={f}
            onChange={(e) => (setF(+e.target.value), localStorage.setItem('gk-fov', e.target.value))}
          />
        </label>
        <Btn onClick={() => g.open('medals')}>Achievements</Btn>
        <Btn on={g.ui.third} onClick={() => (g.ui = { ...g.ui, third: !g.ui.third }) && g.onUi()}>
          {g.ui.third ? 'Third person' : 'First person'}
        </Btn>
      </div>
    </Modal>
  )
}
