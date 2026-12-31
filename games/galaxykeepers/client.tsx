import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react'
import {
  ArrowUpFromLine,
  Backpack,
  Bot,
  Coins,
  Compass,
  Crosshair,
  Flashlight,
  Fuel,
  Gauge as Dial,
  Heart,
  LogOut,
  Radar,
  Rocket,
  RotateCcw,
  RotateCw,
  Settings,
  Shirt,
  Shield,
  Skull,
  Swords,
  Sword,
  Trophy,
  Zap,
} from 'lucide-react'
import type { GameProps } from '../../packages/game-sdk'
import { Stage, type World } from '../common/stage'
import { Bar, Btn, Coach, Count, Feed, Hud, Key, Modal, Prompts, Slot } from '../common/ui'
import {
  batteries,
  canReviveAtStation,
  guns,
  heroes,
  heroIds,
  isLab,
  emotes,
  items,
  place,
  posts,
  rules,
  tank,
  needsWeapon,
  weapons,
} from './data'
import { inShip, isInside } from './ground'
import { BenchPanel, CommsPanel, MapPanel, SettingsPanel, ShipPanel, StorePanel, YardPanel } from './panels'
import { Game } from './scene'
import type { View } from './sim'
import { gapTo, reach } from './space'
import { Lock } from './walk'
import { dyeOf, dyes, gearOf, headgear, validLook } from './wardrobe'
import './style.css'

const cooldown = (heat: number) => 'Cooling ' + (Math.max(0, heat - guns.resume) / guns.cool).toFixed(1) + 's'
const hex = (n: number) => '#' + n.toString(16).padStart(6, '0')
const clock = (s: number) =>
  `${Math.floor(Math.max(0, s) / 60)}:${String(Math.floor(Math.max(0, s) % 60)).padStart(2, '0')}`
export default function GalaxyKeepers(p: GameProps) {
  const game = useRef<Game>(null),
    [, draw] = useReducer((n: number) => n + 1, 0),
    [stage, setStage] = useState(false)
  const marks = useRef<HTMLDivElement>(null),
    veil = useRef<HTMLDivElement>(null),
    hits = useRef<HTMLDivElement>(null),
    prompt = useRef<HTMLDivElement>(null)
  const build = useCallback((w: World) => {
    const g = new Game(w)
    game.current = g
    g.onUi = draw
    setStage(true)
    return g.frame
  }, [])
  useEffect(
    () => () => {
      game.current?.close()
      game.current = null
    },
    [],
  )
  // The HUD elements exist after the first render, so hand them over every time.
  useEffect(() => {
    const g = game.current
    if (!g) return
    g.marks = marks.current ?? undefined
    g.veil = veil.current ?? undefined
    g.hits = hits.current ?? undefined
    g.prompt = prompt.current ?? undefined
  })
  const { subscribe } = p
  useEffect(() => subscribe((e) => e?.type === 'open' && game.current?.open(e.panel)), [subscribe])
  const v = p.state as View,
    me = v.crew?.find((c) => c.id === p.me.id),
    g = game.current
  if (!v.crew || !me) return <Stage p={p} build={build} />
  const send = p.send
  return (
    <div className="gk">
      <Stage p={p} build={build} />
      <div className="gk-veil" ref={veil} />
      <div className="gk-marks" ref={marks} aria-hidden />
      <div className="gk-hits" ref={hits} aria-hidden />
      <Hud skin="tech" accent="#ffb45a" className="gk-hud" audio={g?.w.audio}>
        {stage && g && (
          <>
            {v.phase === 'choose' ? (
              <Choose v={v} g={g} me={p.me.id} send={send} />
            ) : g.ui.panel === 'ship' && v.phase === 'space' ? (
              <ShipPanel v={v} g={g} id={p.me.id} send={send} />
            ) : (
              <Play p={p} v={v} g={g} prompt={prompt} />
            )}
            {g.ui.panel === 'map' && <MapPanel v={v} g={g} id={p.me.id} send={send} />}
            {g.ui.panel === 'bench' && <BenchPanel v={v} g={g} id={p.me.id} send={send} />}
            {g.ui.panel === 'comms' && <CommsPanel v={v} g={g} id={p.me.id} send={send} />}
            {g.ui.panel === 'yard' && <YardPanel v={v} g={g} id={p.me.id} send={send} />}
            {g.ui.panel === 'store' && <StorePanel v={v} g={g} id={p.me.id} send={send} />}
            {g.ui.panel === 'wardrobe' && (
              <Modal title="Field locker" close={() => g.resume()}>
                <div className="gk-wardrobe gk-locker">
                  <Uniform g={g} send={send} outfit={me.outfit} />
                  <Btn onClick={() => g.resume()}>Done</Btn>
                </div>
              </Modal>
            )}
            {g.ui.panel === 'emotes' && (
              <Modal title="Emotes" close={() => g.resume()}>
                <div className="gk-gear">
                  {emotes.map((action) => (
                    <Btn
                      key={action}
                      onClick={() => {
                        send({ type: 'emote', id: action })
                        g.resume()
                      }}
                    >
                      {action[0].toUpperCase() + action.slice(1)}
                    </Btn>
                  ))}
                </div>
              </Modal>
            )}
            {g.ui.panel === 'settings' && <SettingsPanel g={g} />}
          </>
        )}
      </Hud>
    </div>
  )
}

function Uniform({ g, send, outfit }: { g: Game; send: GameProps['send']; outfit: number }) {
  const wear = (color: number, gear: number) => {
    const n = color + gear * dyes.length
    send({ type: 'appearance', n })
    localStorage.setItem('gk.appearance', String(n))
    g.w.audio.play('card')
  }
  const dye = dyeOf(outfit),
    gear = gearOf(outfit)

  return (
    <>
      {' '}
      <div>Color · {dyes[dye][0]}</div>
      <div className="gk-swatches">
        {dyes.map(([name, color], i) => (
          <button
            key={name}
            aria-label={name}
            title={name}
            aria-pressed={dye === i}
            style={{ background: color ? hex(color) : undefined }}
            onClick={() => wear(i, gear)}
          />
        ))}
      </div>
      <div>Headgear</div>
      <div className="gk-gear">
        {headgear.map((name, i) => (
          <button key={name} aria-pressed={gear === i} onClick={() => wear(dye, i)}>
            {name}
          </button>
        ))}
      </div>
    </>
  )
}
// ---- Hero screen ----
function Choose({ v, g, me, send }: { v: View; g: Game; me: string; send: GameProps['send'] }) {
  const mine = v.crew.find((c) => c.id === me)!
  const humans = v.crew.filter((c) => !c.bot)
  const [styling, setStyling] = useState(false)
  useEffect(() => {
    const saved = Number(localStorage.getItem('gk.appearance'))
    if (saved && validLook(saved)) g.w.send({ type: 'appearance', n: saved })
  }, [g])
  useEffect(() => {
    g.fitting = styling
    g.turntable = 0
    return () => {
      g.fitting = false
    }
  }, [g, styling])
  const dye = dyeOf(mine.outfit)
  useEffect(() => {
    if (g.ui.pick !== mine.hero) {
      g.ui = { ...g.ui, pick: mine.hero }
      g.onUi()
    }
  }, [g, mine.hero])
  const h = heroes[mine.hero],
    lab = isLab(mine.hero)
  const takenByOther = (id: typeof mine.hero) =>
    !isLab(id) &&
    humans.filter((c) => c.id !== me && c.hero === id).length >=
      (id === 'quill' || humans.length <= 5 ? 1 : 2)
  const alt = heroIds.find((id) => isLab(id) !== lab && !takenByOther(id))
  return (
    <div className={'gk-choose' + (styling ? ' is-fitting' : '')}>
      <header>
        <h1>GalaxyKeepers</h1>
        <p>
          Land on wild worlds, grab loot, get everyone home alive. Sell it at Halo Bazaar before the Guild
          takes your ship.
        </p>
        {!styling && (
          <div className="gk-line">
            <Btn disabled={!alt} onClick={() => alt && g.pick(alt)}>
              {lab ? 'Star crew · Free DLC' : 'Lab crew'}
            </Btn>
            <Btn onClick={() => setStyling(true)}>
              <Shirt size={17} /> Customize
            </Btn>
          </div>
        )}
      </header>
      {styling ? (
        <aside className="gk-wardrobe" style={{ '--c': hex(dyes[dye][1] || h.color) } as React.CSSProperties}>
          <small>Customize</small>
          <h2>{h.name}</h2>
          <Uniform g={g} outfit={mine.outfit} send={send} />
          <div className="gk-turntable">
            <Btn
              aria-label="Turn left"
              onClick={() => {
                g.turntable -= Math.PI / 4
              }}
            >
              <RotateCcw size={18} />
            </Btn>
            <Btn onClick={() => setStyling(false)}>Done</Btn>
            <Btn
              aria-label="Turn right"
              onClick={() => {
                g.turntable += Math.PI / 4
              }}
            >
              <RotateCw size={18} />
            </Btn>
          </div>
        </aside>
      ) : (
        <aside style={{ '--c': hex(h.color) } as React.CSSProperties}>
          <small>
            {lab ? 'Lab crew' : 'Free DLC'} · {h.role}
          </small>
          <h2>{h.name}</h2>
          <p>{h.line}</p>
          <ul>
            {h.perks.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
          <div className="gk-stats">
            <Bar label="Health" value={h.hp} max={185} tone="#ff7b6b" />
            <Bar label="Speed" value={h.run} max={9.4} tone="#7de8ff" />
            <Bar label="Jump" value={h.jump + (mine.hero === 'quill' ? 6 : 0)} max={13.4} tone="#ffd85c" />
            <Bar label="Bag" value={h.slots} max={6} segments={6} tone="#9dff9c" />
          </div>
          <p className="gk-kit">
            <Sword size={16} /> <b>Unarmed</b> Buy at the bench or find a stick or bat inside.
          </p>
          <p className="gk-kit">
            <Zap size={16} /> <b>{h.skill}</b> {h.skillNote}
          </p>
        </aside>
      )}
      <footer>
        <div className="gk-cards">
          {heroIds
            .filter((id) => isLab(id) === lab)
            .map((id) => {
              const who = humans.filter((c) => c.hero === id),
                taken = takenByOther(id)
              return (
                <button
                  key={id}
                  type="button"
                  className={'gk-card' + (mine.hero === id ? ' is-on' : '')}
                  style={{ '--c': hex(heroes[id].color) } as React.CSSProperties}
                  disabled={taken}
                  onClick={() => {
                    g.w.audio.unlock()
                    g.w.audio.play('card')
                    g.pick(id)
                  }}
                >
                  <b>{heroes[id].name}</b>
                  <small>{heroes[id].role}</small>
                  <span>
                    {who.length ? (
                      who.map((c) => (c.id === me ? 'You' : c.name) + (c.picked ? ' ✓' : '')).join(', ')
                    ) : v.crew.some((c) => c.bot && c.hero === id) ? (
                      <>
                        <Bot size={14} /> AI crewmate
                      </>
                    ) : (
                      'Free'
                    )}
                  </span>
                </button>
              )
            })}
        </div>
        <Btn
          tone="primary"
          size="large"
          disabled={mine.picked}
          sound="go"
          onClick={() => send({ type: 'ready' })}
        >
          {mine.picked ? 'Waiting for the crew' : 'Join the crew'} · {Math.ceil(v.left)}
        </Btn>
      </footer>
    </div>
  )
}

// ---- Play ----
function objective(v: View, me: View['crew'][number], cargo: number, carried: number): [string, string] {
  const at = place(v.at),
    captain = v.captain === me.id
  if (me.lock === Lock.down) {
    if (v.phase === 'launch' && !inShip(me))
      return ['Crawl aboard!', 'Ramp closes in ' + Math.ceil(v.left) + 's']
    return v.crew.some((c) => c.lock < Lock.down)
      ? ['Call for help', `A crewmate must hold E for ${rules.revive}s before the timer ends`]
      : [
          'Emergency tow to Halo Bazaar',
          inShip(me) ? 'Stay aboard for free revival' : 'Crawl aboard for free revival',
        ]
  }
  if (me.dragging)
    return [
      'Dragging ' + v.crew.find((c) => c.id === me.dragging)?.name,
      'Bring them inside the ship for free station revival · G to release',
    ]
  if (v.crew.some(canReviveAtStation) && v.phase === 'ground' && v.at === 'halo')
    return ['Revive your crew', 'Press E at Supplies on the station']
  if (!me.battery && !inShip(me)) return ['Flashlight depleted', 'Return to the ship to recharge']
  if (v.phase === 'landing') return ['Landing on ' + at?.name, at?.note ?? '']
  if (v.phase === 'launch') return ['Get aboard!', 'The ramp closes in ' + Math.ceil(v.left) + ' s']
  if (v.phase === 'space' && v.raid) {
    const r = v.raid,
      thief = r.foes.some((f) => f[10] > 0)
    if (r.warn > 0) return ['Pirates inbound', `Contact in ${Math.ceil(r.warn)}. Press B to take a turret`]
    if (r.clamp) return ['They clamped the hold!', 'Shoot the clamp off or shake it with hard turns']
    if (thief) return ['A thief has your cargo', 'Chase it down before it jumps']
    if (r.foes.length)
      return [
        'Fight off the pirates',
        `${r.foes.length} ${r.foes.length === 1 ? 'ship' : 'ships'} left. Destroyed ships drop loot`,
      ]
    if (r.pods.length) return ['Collect the spilled cargo', 'Fly close and the beam pulls it in']
  }
  if (v.phase === 'space') {
    const dest = place(v.ship.dest)!,
      who = v.crew.find((c) => c.id === v.captain)?.name ?? 'The captain'
    if (v.cycles <= 0)
      return ['Sell your cargo at Halo Bazaar', `${v.paid + cargo} of ${v.quota} credits ready`]
    if (v.ship.pilot === me.id) return ['Fly to ' + dest.name, dest.note]
    if (v.ship.auto) return ['Autopilot to ' + dest.name, dest.note]
    if (me.weapon === 'none' && !v.ship.pilot)
      return ['Buy gear or travel light', 'E at the weapon bench on the left · M for the star map']
    if (captain) return ['Choose where to go', 'Take the helm, or press M for the star map']
    return [
      v.ship.pilot ? 'Flying to ' + dest.name : `${who} picks the next world`,
      'Craft at the bench or look around',
    ]
  }
  if (at?.kind === 'market' && v.cycles <= 0 && v.paid < v.quota)
    return v.paid + cargo + carried >= v.quota
      ? ['Sell now to pay the quota', 'The Appraiser is straight ahead']
      : [`${v.quota - v.paid} credits short`, 'Sell what you have. Leaving now ends the expedition']
  if (at?.kind === 'market')
    return cargo + carried > 0
      ? ['Sell to the Appraiser', 'Straight ahead from the ramp']
      : ['Change ships at the shipyard', 'Left of the Appraiser · E at the cockpit to leave']
  if (at?.kind === 'mine') return ['Mine alloy and crystal', 'Use them for tools and weapon upgrades']
  const bounty = v.bounties.find((b) => b.place === v.at)
  if (carried > 0 && !isInside(me.x)) return ['Bring the loot to the ship', 'Drop it at the cargo bay']
  if (isInside(me.x) && !v.power)
    return ['The power is out', 'Find the breaker box, or keep to your flashlight']
  if (isInside(me.x))
    return [
      'Facility · Level ' + (1 + Math.round(Math.max(0, -me.y) / 4)),
      bounty && !bounty.done
        ? 'Follow amber stairs to the vault · ' + bounty.name
        : 'Search lockers, crates and drawers. Green leads out',
    ]
  return [
    'Find the main entrance',
    bounty && !bounty.done ? `Bounty: ${bounty.name}, ${bounty.value} credits` : 'Follow the lamps',
  ]
}
function Play({
  p,
  v,
  g,
  prompt,
}: {
  p: GameProps
  v: View
  g: Game
  prompt: React.RefObject<HTMLDivElement | null>
}) {
  const me = v.crew.find((c) => c.id === p.me.id)!,
    h = heroes[me.hero],
    b = g.body
  const aboard = (v.items as [number, string, number, number, number, number][])
    .filter((q) => inShip({ x: q[2], y: q[3], z: q[4] }))
    .reduce((a, q) => a + q[5], 0)
  const carried = me.bag.reduce((a, q) => a + q.value, 0)
  const at = place(v.at),
    danger = v.phase === 'ground' && at?.kind === 'danger',
    left = rules.day - v.day,
    seat = me.lock === Lock.seat,
    post = seat ? me.post : 0,
    pilot = seat && !post
  const [title, sub] = danger && g.facingChasm()
    ? ['Chasm · No revival', 'Run straight across and press Space at the striped edge']
    : objective(v, me, aboard, carried)
  const helper = me.lock === Lock.down && v.crew.find((c) => c.helps === me.id)
  const unarmedSkill = me.weapon === 'none' && needsWeapon(me.hero),
    cool = b?.cool ?? 0,
    pack = weapons[me.weapon].pack,
    charging = b?.recharge ?? 0,
    near = place(g.ui.near)
  const feed = useMemo(() => v.notes.map((n) => ({ id: n.n, text: n.text, tone: n.tone })), [v.notes])
  if (v.over) return <Over v={v} me={p.me.id} />
  const holster: [string, string][] =
    me.weapon === 'none'
      ? []
      : [
          [
            'R',
            me.holstered ? 'Draw weapon' : pack && b && b.cells < pack.cells ? 'Holster & charge' : 'Holster',
          ],
        ]
  const keys: [string, string][] = pilot
    ? [
        ['W S', 'Throttle'],
        ['LMB', 'Nose guns'],
        ['B', 'Ship & guns'],
        ['Shift', 'Boost'],
        ['X', 'Autopilot'],
        ['M', 'Star map'],
        ['V', 'View'],
        ['E', 'Leave the helm'],
      ]
    : post
      ? [
          ['Mouse', 'Aim'],
          ['LMB', 'Fire'],
          ['E', 'Leave the turret'],
        ]
      : v.phase === 'space'
        ? [
            ['WASD', 'Move'],
            ['B', 'Ship & turrets'],
            ['U', 'Outfit'],
            ['J', 'Emotes'],
            ...holster,
            ['M', 'Star map'],
            ['E', 'Use'],
            ['V', 'View'],
          ]
        : [
            ['WASD', 'Move'],
            ['Shift', 'Run'],
            ['C', 'Crouch'],
            ['Z', v.me && v.me.scanAge < 6 ? 'Scan · ' + Math.ceil(6 - v.me.scanAge) + 's' : 'Scan'],
            ['J', 'Emotes'],
            ...(aboard ? ([['U', 'Outfit']] as [string, string][]) : []),
            ...holster,
            ...(!me.holstered
              ? ([
                  ['LMB', me.weapon === 'none' ? 'No weapon' : 'Attack'],
                  ['Q', unarmedSkill ? 'Requires weapon' : h.skill],
                ] as [string, string][])
              : []),
            ['F', 'Light'],
            ['G', 'Drop'],
            ['T', 'Ping'],
            ...(me.hero === 'rocky' ? ([['M', 'Comms map']] as [string, string][]) : []),
          ]
  return (
    <>
      <Slot at="top-left" className="gk-left">
        <section className="gk-quota">
          <div>
            <small>
              Quota {Math.min(v.term + 1, v.terms)}
              {v.terms < 99 ? ` of ${v.terms}` : ''}
            </small>
            <b>
              <Count value={v.paid} /> / {v.quota}
            </b>
          </div>
          <i>
            <s style={{ width: `${Math.min(100, ((v.paid + aboard) / v.quota) * 100)}%` }} />
            <u style={{ width: `${Math.min(100, (v.paid / v.quota) * 100)}%` }} />
          </i>
          <p>
            <span title="Cycles left">
              {Array.from({ length: rules.cycles }, (_, i) => (
                <em key={i} className={i < v.cycles ? 'is-on' : ''} />
              ))}
              {v.cycles} {v.cycles === 1 ? 'cycle' : 'cycles'}
            </span>
            <span title="Credits">
              <Coins size={14} /> <Count value={v.credits} />
            </span>
            <span title="Value in the cargo bay">
              <Backpack size={14} /> <Count value={aboard} /> aboard
            </span>
          </p>
        </section>
        <ul className="gk-crew">
          {v.crew.map((c) => (
            <li
              key={c.id}
              className={
                (c.lock === Lock.down ? 'is-down' : c.lock === Lock.dead ? 'is-dead' : '') +
                (c.id === p.me.id ? ' is-me' : '')
              }
              style={{ '--c': hex(heroes[c.hero].color) } as React.CSSProperties}
            >
              <span>
                {c.name}
                {c.bot && <Bot size={12} aria-label="AI" />}
              </span>
              <em>
                {c.lock === Lock.dead
                  ? c.recovery === 'abyss'
                    ? 'No revival'
                    : c.recovery === 'aboard'
                      ? 'Dead · Aboard'
                      : c.recovery === 'field'
                        ? 'Dead · Field'
                        : 'Dead · Lost'
                  : c.lock === Lock.down
                    ? `Down · ${Math.ceil(c.bleed)}s`
                    : c.lock === Lock.held && !c.giantGrab
                      ? 'Caught'
                      : c.lock === Lock.seat
                        ? c.post
                          ? 'Turret'
                          : 'Pilot'
                        : v.phase !== 'ground'
                          ? ''
                          : inShip(c)
                            ? 'Ship'
                            : isInside(c.x)
                              ? 'Inside'
                              : 'Outside'}
              </em>
              <i>
                <u
                  style={{ width: `${(c.lock === Lock.down ? c.bleed / rules.bleed : c.hp / c.max) * 100}%` }}
                />
              </i>
            </li>
          ))}
        </ul>
      </Slot>
      {me.lock !== Lock.dead && (
        <Slot at="top" className="gk-goal">
          <strong key={title}>{title}</strong>
          <span>{sub}</span>
          {danger && (
            <div className={'gk-clock' + (left < 60 ? ' is-late' : v.day > rules.dusk ? ' is-dusk' : '')}>
              <i style={{ '--d': Math.min(1, v.day / rules.day) } as React.CSSProperties} />
              {v.day < rules.dusk
                ? `Dusk in ${clock(rules.dusk - v.day)}`
                : v.day < rules.night
                  ? `Nightfall in ${clock(rules.night - v.day)}`
                  : `Night · ship leaves in ${clock(left)}`}
            </div>
          )}
        </Slot>
      )}
      <Slot at="right" className="gk-feed">
        <Feed list={feed} />
      </Slot>
      {pilot && v.phase === 'space' && (
        <div className="gk-fly">
          <Flight v={v} />
          {near && (
            <p className="gk-land">
              <Key>Space</Key> {near.kind === 'fuel' ? 'Refuel at ' : 'Land on '} {near.name}
              {near.kind === 'danger' && <small>Tier {near.tier} danger</small>}
            </p>
          )}
        </div>
      )}
      {!!post && v.phase === 'space' && (
        <div className="gk-fly">
          <Gunner v={v} post={post} />
        </div>
      )}
      {!seat && me.lock < Lock.down && (
        <Slot at="bottom" className="gk-dock">
          <div className="gk-bag">
            {Array.from({ length: h.slots }, (_, i) => {
              const q = me.bag[i]
              return (
                <span
                  key={i}
                  className={(q ? 'is-full' : '') + (q && i === v.me!.sel ? ' is-sel' : '')}
                  style={q ? ({ '--c': hex(items[q.kind].tint) } as React.CSSProperties) : undefined}
                >
                  <kbd>{i + 1}</kbd>
                  {q && (
                    <>
                      <b>{items[q.kind].name}</b>
                      <small>
                        {q.value ? q.value + ' cr' : items[q.kind].use ? 'Press ' + (i + 1) : 'Take home'}
                      </small>
                    </>
                  )}
                </span>
              )
            })}
          </div>
          <div className="gk-body">
            <span className={'gk-hp' + (me.hp / me.max < 0.35 ? ' is-low' : '')}>
              <Heart size={18} /> <b>{me.hp}</b>
              <i>
                <u style={{ width: `${(me.hp / me.max) * 100}%` }} />
              </i>
              <i className="gk-run">
                <u style={{ width: `${(b?.stamina ?? 1) * 100}%` }} className={b?.tired ? 'is-tired' : ''} />
              </i>
            </span>
            <span className={'gk-arm' + (pack ? ' has-pack' : '')}>
              {me.weapon === 'none' ? <Shield size={18} /> : <Crosshair size={18} />}
              <b>{me.holstered ? 'Holstered' : weapons[me.weapon].name}</b>
              {me.weapon !== 'none' && <small>Lv {me.level}</small>}
              {pack && b && (
                <strong
                  className={'gk-cells' + (charging ? ' charging' : '')}
                  title="Holster to top up early"
                >
                  {charging ? 'Charging ' + charging.toFixed(1) + 's' : b.cells + ' / ' + pack.cells}
                  <i>
                    <u
                      style={{
                        width: (charging ? 1 - charging / pack.seconds : b.cells / pack.cells) * 100 + '%',
                      }}
                    />
                  </i>
                </strong>
              )}
            </span>
            <span
              className={'gk-skill' + (unarmedSkill || cool || me.holstered ? '' : ' is-ready')}
              style={{ '--f': 1 - cool / h.cool } as React.CSSProperties}
            >
              <Key>{me.holstered ? 'R' : 'Q'}</Key> <b>{me.holstered ? 'Draw weapon' : h.skill}</b>
              <small>
                {unarmedSkill
                  ? 'Equip weapon'
                  : me.holstered
                    ? weapons[me.weapon].name
                    : cool
                      ? Math.ceil(cool) + ' s'
                      : 'Ready'}
              </small>
            </span>
            {me.hero === 'quill' && (
              <span className="gk-boost" title="Boot boosters">
                <ArrowUpFromLine size={16} />
                <i>
                  <u style={{ width: `${(b?.boost ?? 1) * 100}%` }} />
                </i>
              </span>
            )}
            <span className={'gk-cell' + (!me.light ? ' is-off' : '') + (me.battery <= 20 ? ' is-low' : '')}>
              <Flashlight size={16} />
              <b>{me.battery}%</b>
              <small>
                {inShip(me) && me.battery < 100
                  ? 'Charging'
                  : !me.battery
                    ? 'Return to ship'
                    : me.light
                      ? 'Light on'
                      : 'Light off'}
              </small>
            </span>
          </div>
        </Slot>
      )}
      {me.lock < Lock.down && !g.ui.panel && (seat || !me.holstered) && (
        <div className={'gk-aim' + (seat ? ' is-gun' : '')} aria-hidden>
          <i />
        </div>
      )}
      {g.ui.option && !g.ui.panel && !seat && me.lock < Lock.down && (
        <div className="gk-use" ref={prompt}>
          {g.ui.option.id === 'nothing' ? null : <Key>E</Key>}
          <span>
            {g.ui.option.label}
            {g.ui.option.hold > 0 && <small>Hold</small>}
          </span>
          {g.ui.option.hold > 0 && <i />}
        </div>
      )}
      {v.phase === 'ground' && v.me && v.me.scanAge < 4 && (
        <div className="gk-scan" aria-hidden>
          <i />
          <b />
        </div>
      )}
      {me.lock === Lock.free && v.me?.resisted && <div className="gk-big is-bad">Weapon too weak · Run!</div>}
      {me.lock === Lock.held && !me.giantGrab && (
        <div className="gk-big is-bad">A Snare has you! Attack to struggle, crew can shoot it</div>
      )}
      {me.lock === Lock.down && (
        <div className="gk-big is-bad">
          <Heart size={22} />
          Down · Bleeding out in {Math.ceil(me.bleed)}s
          <small>
            {helper
              ? helper.name + ' is reviving you'
              : v.crew.some((c) => c.lock < Lock.down)
                ? 'WASD to crawl · T to ping the crew'
                : 'WASD to crawl'}
          </small>
        </div>
      )}
      {me.lock === Lock.dead && (
        <div className="gk-big gk-spectating">
          <Skull size={22} /> Dead · {g.ui.watch ? 'Watching ' + g.ui.watch : 'Emergency recall'}
          <small>
            {g.ui.watch ? 'Click or Space to cycle · ' : ''}
            {me.recovery === 'abyss'
              ? 'Lost in a chasm · No revival this run'
              : me.recovery === 'aboard'
                ? 'Body aboard · Free revival at Halo Bazaar'
                : me.recovery === 'field'
                  ? 'Crew can drag your body aboard for free revival at Halo Bazaar'
                  : 'Revival costs ' + rules.cloneFee + ' credits at Halo Bazaar Supplies'}
          </small>
        </div>
      )}
      {me.lock !== Lock.dead && !g.ui.locked && !g.ui.panel && !p.paused && (
        <div className="gk-click">Click to look around</div>
      )}
      <Slot at="bottom-right" className="gk-help">
        {me.lock < Lock.down && <Prompts list={keys} />}
        <Btn
          size="small"
          tone="ghost"
          icon={<Settings size={16} />}
          aria-label="Game settings"
          onClick={() => g.open('settings')}
        />
      </Slot>
      {!post &&
        !v.raid &&
        me.lock < Lock.down &&
        (danger || v.phase === 'space' || (v.phase !== 'ground' && at?.kind === 'danger')) && (
          <Slot at="left" className="gk-coach">
            <Coach
              id="galaxykeepers"
              steps={[
                {
                  text: 'Start unarmed. Press E at the weapon bench to buy gear for yourself or a bot.',
                  keys: 'WASD E',
                  done: !!b && Math.hypot(b.x, b.z - 2) > 3,
                },
                {
                  text:
                    v.captain === me.id
                      ? 'You choose the course. Open the star map, pick Mossgrave and start the autopilot'
                      : 'The captain chooses a world. Ask for the helm if you want to fly',
                  keys: 'M',
                  done: v.phase !== 'space' || seat || v.ship.auto,
                },
                {
                  text: 'Follow the lamps to the main entrance and go inside',
                  keys: 'E',
                  done: isInside(me.x),
                },
                {
                  text: 'Hold E at lockers, drawers and crates. Many are empty and the noise carries',
                  keys: 'E',
                  done: v.searched.some(Boolean),
                },
                {
                  text: 'Fill your bag. The best loot hides deep in the dark',
                  keys: 'E',
                  done: me.bag.some((q) => q.value > 0),
                },
                {
                  text: 'Green arrows lead out. Carry the loot to the cargo bay in the ship',
                  keys: 'E',
                  done: aboard > 0,
                },
                {
                  text: 'The red lever controls the door. Press E at the cockpit to leave',
                  keys: 'E',
                  done: v.phase === 'launch',
                },
                { text: 'Sell the cargo at Halo Bazaar to pay the quota', done: v.sold > 0 },
              ]}
            />
          </Slot>
        )}
    </>
  )
}
function Flight({ v }: { v: View }) {
  const s = v.ship,
    dest = place(s.dest)!,
    full = tank(v.up)
  return (
    <div className="gk-dash">
      <span>
        <Dial size={18} />
        <b>{Math.round(Math.abs(s.speed))}</b>
        <small>{s.boost ? 'Boost' : `Throttle ${Math.round(s.throttle * 100)}%`}</small>
      </span>
      <span className={s.fuel < 20 ? 'is-low' : ''}>
        <Fuel size={18} />
        <b>{Math.round(s.fuel)}</b>
        <i>
          <u style={{ width: `${(s.fuel / full) * 100}%` }} />
        </i>
      </span>
      <span className={s.hull < 35 ? 'is-low' : ''}>
        <Shield size={18} />
        <b>{s.hull}</b>
        <i>
          <u style={{ width: `${s.hull}%` }} />
          {v.hard && <s style={{ width: `${s.shield}%` }} />}
        </i>
      </span>
      <span className={v.ship.hot[0] ? 'is-low' : ''}>
        <Crosshair size={18} />
        <b>{v.ship.hot[0] ? cooldown(s.heat[0]) : batteries[s.guns[0]].name}</b>
        <i className="is-heat">
          <u style={{ width: `${v.ship.heat[0] * 100}%` }} />
        </i>
      </span>
      <span>
        <Compass size={18} />
        <b>{dest.name}</b>
        <small>{Math.max(0, Math.round(gapTo(s, dest) - reach(dest)))} km</small>
      </span>
    </div>
  )
}
function Gunner({ v, post }: { v: View; post: number }) {
  const s = v.ship,
    c = v.raid?.clamp
  return (
    <div className="gk-dash">
      <span className={s.hot[post] ? 'is-low' : ''}>
        <Crosshair size={18} />
        <b>{s.hot[post] ? cooldown(s.heat[post]) : posts[post]}</b>
        <small>{batteries[s.guns[post]].name}</small>
        <i className="is-heat">
          <u style={{ width: `${s.heat[post] * 100}%` }} />
        </i>
      </span>
      <span className={s.shield < 20 ? 'is-low' : ''}>
        <Shield size={18} />
        <b>Hull {s.hull}</b>
        <i>
          <u style={{ width: `${s.hull}%` }} />
          <s style={{ width: `${s.shield}%` }} />
        </i>
      </span>
      <span>
        {v.raid ? <Swords size={18} /> : <Radar size={18} />}
        <b>
          {c ? `Clamp ${Math.round(c.hp * 100)}%` : v.raid ? `${v.raid.foes.length} hostile` : 'All clear'}
        </b>
        <small>
          {c
            ? 'On the tail. Shoot it off'
            : v.raid
              ? 'Aim at the green ring'
              : v.hard
                ? 'Watch for pirates'
                : 'Gunnery practice'}
        </small>
      </span>
    </div>
  )
}
function Over({ v, me }: { v: View; me: string }) {
  const o = v.over!
  return (
    <Modal title={o.title} wide>
      <div className={'gk-over' + (o.win ? ' is-win' : '')}>
        {o.win ? <Rocket size={44} /> : <LogOut size={44} />}
        <p>{o.text}</p>
        <div>
          {o.honors.map((q) => (
            <article key={q.title} className={q.id === me ? 'is-me' : ''}>
              <Trophy size={18} />
              <small>{q.title}</small>
              <b>{q.name}</b>
              <span>{q.value}</span>
            </article>
          ))}
        </div>
      </div>
    </Modal>
  )
}
