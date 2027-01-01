import { useCallback, useEffect, useReducer, useRef, useState, type CSSProperties } from 'react'
import {
  Anchor,
  ArrowUp,
  Clock3,
  Droplet,
  Eye,
  EyeOff,
  Fish,
  HeartPulse,
  Activity,
  ChevronRight,
  Dna,
  Waves,
  Ruler,
  Sparkles,
  Gauge,
  Swords,
  Moon,
  Radar,
  Shell,
  Skull,
  Snowflake,
  Sun,
  Trophy,
  Utensils,
  Zap,
} from 'lucide-react'
import type { GameProps } from '../../packages/game-sdk'
import { Stage, type World } from '../common/stage'
import { Bar, Btn, Coach, Feed, Hud, Key, Modal, Prompts, Scores, Slot, useFeed } from '../common/ui'
import {
  attackOf,
  filterFeeder,
  foodInfo,
  kinds,
  lengthOf,
  paceOf,
  rules,
  species,
  staminaOf,
  zoneInfo,
  type Kind,
  type Zone,
} from './data'
import { an, damage, metres, Pick, Shape } from './picker'
import { paleSpots, pigments } from './coat'
import { destination, migrationAt, migrationRate, migrationZones, route, stopRadius } from './migration'
import { Investigator, InvestigatorCard, DiveGuide } from './investigator'
import { Lock } from './move'
import { Game, type Full } from './scene'
import { half, safe } from './world'
import './style.css'

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`
const stages = ['Baby', 'Young', 'Juvenile', 'Subadult', 'Full grown']
const stageOf = (g: number) =>
  g > rules.prime + 1e-4 ? 'Megalodon' : g >= rules.prime ? 'Prime' : stages[g >= 1 ? 4 : Math.floor(g * 4)]
const rate = (migrationRate * 100).toFixed(2)

export default function Client(p: GameProps) {
  const game = useRef<Game | null>(null),
    [, draw] = useReducer((n: number) => n + 1, 0),
    [ready, setReady] = useState(false),
    marks = useRef<HTMLDivElement>(null),
    veil = useRef<HTMLDivElement>(null)
  const build = useCallback((w: World) => {
    const g = new Game(w)
    game.current = g
    g.onUi = draw
    setReady(true)
    return g.frame
  }, [])
  useEffect(
    () => () => {
      game.current?.close()
      game.current = null
    },
    [],
  )
  useEffect(() => {
    if (!game.current) return
    game.current.marks = marks.current ?? undefined
    game.current.veil = veil.current ?? undefined
  })
  const { subscribe } = p
  useEffect(() => subscribe((e) => game.current?.event(e)), [subscribe])
  const v = p.state as Full,
    g = game.current
  return (
    <div className="oc">
      <Stage p={p} build={build} />
      <div className="oc-veil" ref={veil} />
      <div className="oc-marks" ref={marks} aria-hidden />
      <Hud skin="glass" accent="#ffcf5a" className="oc-hud" audio={g?.w.audio}>
        {ready &&
          g &&
          v.board &&
          (v.over ? (
            <Results v={v} id={p.me.id} />
          ) : v.me ? (
            <Play p={p} v={v} g={g} />
          ) : (
            <Pick p={p} v={v} g={g} draw={draw} />
          ))}
      </Hud>
    </div>
  )
}

// ---- Playing ----
function Play({ p, v, g }: { p: GameProps; v: Full; g: Game }) {
  useEffect(() => {
    const toggleSpecimen = (event: KeyboardEvent) => {
      if (
        event.code !== 'Tab' ||
        event.altKey ||
        event.ctrlKey ||
        event.metaKey ||
        (event.shiftKey && !document.pointerLockElement) ||
        g.w.props.paused ||
        (event.target as HTMLElement)?.closest?.('input, textarea, select, [contenteditable="true"]')
      )
        return
      event.preventDefault()
      event.stopPropagation()
      if (!event.repeat) g.showPanel(g.panel === 'specimen' ? '' : 'specimen')
    }
    window.addEventListener('keydown', toggleSpecimen, true)
    return () => window.removeEventListener('keydown', toggleSpecimen, true)
  }, [g])
  return v.me?.dive ? (
    <Investigator g={g} v={v}>
      <Atlas g={g} v={v} give={() => (p.send({ type: 'giveup' }), g.showPanel(''))} />
    </Investigator>
  ) : (
    <Creature p={p} v={v} g={g} />
  )
}

function Creature({ p, v, g }: { p: GameProps; v: Full; g: Game }) {
  const me = v.me!,
    b = me.body,
    kind = kinds[b.k],
    s = species[kind],
    [feed, push] = useFeed(6, 4),
    last = useRef(-1),
    here = g.here(),
    [moved, note] = useState({ x: b.x, z: b.z, ate: 0, ran: false, sensed: false })
  useEffect(() => {
    for (const q of v.notes)
      if (q.id > last.current) {
        if (last.current >= 0) push(q.text, q.tone as 'info')
        last.current = q.id
      }
    if (last.current < 0) last.current = 0
  }, [v.notes, push])
  const board = v.board.find((q) => q.id === p.me.id)!
  if (moved.ate === 0 && board.ate > 0) note({ ...moved, ate: board.ate })
  if (!moved.ran && b.st < staminaOf(kind, b.g) * 0.8 && !s.flies) note({ ...moved, ran: true })
  if (!moved.sensed && g.sensed.t > 0) note({ ...moved, sensed: true })
  const den = b.lock === Lock.free ? g.den() : undefined,
    hurt = me.hp < me.max * 0.75
  const meal = s.eats.map((f) => foodInfo[f].name).join(', ')
  const state: [string, string, typeof Eye][] = []
  const zone = b.lock === Lock.free && b.g < 1 && migrationAt(b)
  if (zone) state.push([`${zone.name} · Growing`, 'good', Radar])
  if (me.grace > 0.95) state.push(['Newborn shield', 'good', Shell])
  if (me.bleed > 0) state.push(['Bleeding', 'bad', Droplet])
  if (me.poison > 0) state.push(['Poisoned', 'bad', Skull])
  if (me.blind > 0) state.push(['Blinded', 'bad', EyeOff])
  if (b.hush) state.push(['Ambush · silent and hard to see', 'good', EyeOff])
  if (me.mega) state.push([b.g >= rules.mega ? 'Megalodon' : 'Turning into a megalodon', 'good', Skull])
  if (b.camo) state.push(['Invisible', 'good', EyeOff])
  if (b.tuck) state.push(['Tucked in', 'good', Shell])
  if (b.rest) state.push([hurt ? 'Resting, healing' : 'Resting', 'good', Moon])
  if (me.hunted) state.push(['Something is hunting you', 'bad', Eye])
  if (b.tired) state.push([s.flies ? 'Wings are tired, land' : 'Out of breath', 'bad', Zap])
  const prompts: [string, string][] = [
    ['WASD', s.flies ? 'Fly' : 'Swim'],
    ['Shift', 'Sprint'],
    ['Space Ctrl', s.flies ? 'Climb, dive' : 'Up, down'],
    ['LMB', filterFeeder(kind) ? 'Hold to gulp' : 'Bite or eat'],
    ['RMB', s.power],
    ['F', 'Pin'],
    ['X', b.hush ? 'Stop sneaking' : 'Ambush'],
    ['Q', g.smelling ? 'Scents on' : 'Scents'],
    ['R', 'Rest and heal'],
    ['M', 'Map'],
  ]
  if (s.hides) prompts.splice(6, 0, ['E', 'Hide in objects'])
  return (
    <>
      <Slot at="top-left">
        <button
          type="button"
          className="oc-look oc-open"
          aria-label="Open specimen"
          onClick={() => g.showPanel('specimen')}
        >
          <Dna size={17} /> Specimen <Key>Tab</Key>
        </button>
      </Slot>
      <div className="oc-coach">
        <Coach
          id="ocean"
          steps={[
            {
              text: 'Click the water, then steer with the mouse and swim forward.',
              keys: 'W',
              done: Math.hypot(b.x - moved.x, b.z - moved.z) > 7,
            },
            {
              text: 'Tap to track growth foods and the next migration zone. Tap again to stop.',
              keys: 'Q',
              done: moved.sensed,
            },
            {
              text: filterFeeder(kind)
                ? 'Swim through a krill cloud with your mouth open.'
                : `Bite when the prompt lights up. Grow on ${meal}.`,
              keys: 'LMB',
              done: moved.ate > 0,
            },
            {
              text: 'Sprint to escape. Stamina comes back when you slow down.',
              keys: 'Shift',
              done: moved.ran || !!s.flies,
            },
            { text: `${s.power}: ${s.note.toLowerCase()}.`, keys: 'RMB', done: b.casts > 0 || b.tuck },
            {
              text: 'Move silently to ambush others. Your first bite hits harder. Sprinting ends it.',
              keys: 'X',
              done: !!b.hush,
            },
            { text: 'Hurt? Stay still somewhere quiet and rest to heal.', keys: 'R', done: b.rest },
          ]}
        />
      </div>
      <Slot at="top" className="oc-top">
        {v.left >= 0 && (
          <span className={'oc-time' + (v.left < 60 ? ' is-late' : '')}>
            <Clock3 size={15} /> {clock(v.left)}
          </span>
        )}
        {(g.smelling && b.g < 1) || g.age(g.arrival.t) < 3 ? (
          <Trail g={g} v={v} />
        ) : (
          <div className="oc-zone" key={here.name} style={{ '--c': here.color } as CSSProperties}>
            <b>{here.name}</b>
            <span>
              {here.name === zoneInfo.sanctuary.name && b.g >= rules.closed
                ? 'You have outgrown this place'
                : here.note}
            </span>
          </div>
        )}
      </Slot>
      <Slot at="top-right" className="oc-side">
        <Feed list={feed} />
      </Slot>

      <div className="oc-states">
        {state.map(([text, tone, Icon]) => (
          <span key={text} className={'is-' + tone}>
            <Icon size={15} /> {text}
          </span>
        ))}
      </div>

      <Middle v={v} g={g} den={!!den} meal={meal} />
      {me.mouth && <BiteCue v={v} friends={p.friendIds} />}

      <Slot at="bottom-left" row className="oc-vitals" gap={8}>
        <Vital label="Health" Icon={HeartPulse} value={me.hp} max={me.max} color="#ff9b86" />
        <Vital label="Food" Icon={Utensils} value={me.food} max={100} color="#b9ef96" />
        <Vital
          label="Stamina"
          Icon={Zap}
          value={g.me?.st ?? b.st}
          max={staminaOf(kind, b.g)}
          color="#83e3ff"
        />
      </Slot>
      <Slot at="bottom" className="oc-bottom">
        <div className="oc-attacks">
          {!filterFeeder(kind) && <Jaws v={v} />}
          <Power g={g} kind={kind} />
        </div>
        <Prompts list={prompts} />
      </Slot>
      <Slot at="bottom-right" className="oc-corner">
        <button
          type="button"
          aria-pressed={g.freeLook}
          aria-label="Toggle free look"
          className="oc-look"
          onClick={() => g.toggleLook()}
        >
          <Key>V</Key>
          {g.freeLook ? 'Free look on' : 'Free look'}
        </button>
        <Mini g={g} v={v} />
      </Slot>
      {g.panel && (
        <div
          onKeyDownCapture={(event) => {
            // The shared dialog handles Escape and stops bubbling other keys.
            if (event.code !== 'KeyM' || event.repeat) return
            event.preventDefault()
            event.stopPropagation()
            g.showPanel(g.panel === 'map' ? '' : 'map')
          }}
        >
          {g.panel === 'map' ? (
            <Modal title="Ocean map" wide close={() => g.showPanel('')}>
              <Atlas g={g} v={v} give={() => (p.send({ type: 'giveup' }), g.showPanel(''))} />
            </Modal>
          ) : (
            <Modal
              title={
                <>
                  <Dna size={19} /> Specimen <Key>Tab</Key>
                </>
              }
              wide
              close={() => g.showPanel('')}
            >
              <Specimen v={v} p={p} g={g} />
            </Modal>
          )}
        </div>
      )}
    </>
  )
}
function Vital({
  label,
  Icon,
  value,
  max,
  color,
}: {
  label: string
  Icon: typeof HeartPulse
  value: number
  max: number
  color: string
}) {
  const ratio = Math.max(0, Math.min(1, value / max))
  return (
    <div
      className={'oc-vital' + (ratio <= 0.23 ? ' is-low' : '')}
      style={{ '--c': color } as CSSProperties}
      role="meter"
      aria-label={label}
      aria-valuemin={0}
      aria-valuenow={Math.min(value, max)}
      aria-valuemax={max}
    >
      <svg viewBox="0 0 64 64" aria-hidden>
        <circle cx="32" cy="32" r="30" fill="#031e29cc" />
        <g transform="rotate(130 32 32)" fill="none" strokeWidth="4" strokeLinecap="round">
          <circle cx="32" cy="32" r="26" pathLength="360" stroke="#ffffff30" strokeDasharray="280 360" />
          <circle
            cx="32"
            cy="32"
            r="26"
            pathLength="360"
            stroke="currentColor"
            strokeDasharray={280 * ratio + ' 360'}
          />
        </g>
      </svg>
      <Icon size={20} aria-hidden />
      <b>{label === 'Stamina' ? Math.max(0, value).toFixed(1) + 's' : Math.ceil(value)}</b>
      <small>{label}</small>
    </div>
  )
}

function Specimen({ v, p, g }: { v: Full; p: GameProps; g: Game }) {
  const me = v.me!,
    b = me.body,
    kind = kinds[b.k],
    s = species[kind],
    m = me.migration,
    path = route(m)
  const onDiet = me.meals - me.offDiet
  const diet = !me.meals
    ? 'No meals yet'
    : !me.offDiet
      ? 'Perfect diet'
      : onDiet / me.meals >= 0.6
        ? 'Good diet'
        : 'Poor diet'
  const stage = me.prime && b.g < rules.prime ? 'Maturing into Prime' : stageOf(b.g)
  const cruise = paceOf(kind, b.g)
  const progress = Math.floor(b.g * 100 + 1e-8),
    most = me.mega ? rules.mega : rules.prime
  const stats: [typeof Dna, string, string][] = [
    [Ruler, 'Length', metres(lengthOf(kind, b.g))],
    [Swords, 'Bite force', filterFeeder(kind) ? 'Filter feeder' : damage(kind, b.g) + ' dmg'],
    [Waves, 'Speed', cruise.toFixed(1) + ' m/s'],
    [Gauge, 'Sprint', (cruise * s.sprint).toFixed(1) + ' m/s'],
    [HeartPulse, 'Health', Math.ceil(me.hp) + ' / ' + me.max],
    [
      filterFeeder(kind) ? Activity : Zap,
      filterFeeder(kind) ? 'Tail slam' : 'Stamina',
      filterFeeder(kind) ? damage(kind, b.g) + ' dmg' : staminaOf(kind, b.g).toFixed(1) + ' s',
    ],
  ]
  const peers = v.board.filter((q) => q.id !== p.me.id)
  const primeHint = me.mega
    ? b.g >= rules.mega
      ? 'Megalodon. Nothing in this ocean is bigger than your bite.'
      : 'You brought down a giant. Growing on your own to ' + rules.mega * 100 + '%.'
    : b.g >= rules.prime
      ? 'Prime reached. Maximum size, strength and deep-water visibility.'
      : me.prime
        ? 'Automatic growth · ' +
          clock(Math.ceil(((rules.prime - b.g) * rules.primeTime) / (rules.prime - 1))) +
          ' to Prime'
        : me.offDiet
          ? 'An off-diet meal ended this attempt. Try again next life.'
          : b.g >= 1
            ? 'Adulthood reached before all requirements were met. Try again next life.'
            : 'Before adulthood, eat only preferred food and visit every stop on your route.'
  return (
    <div className="oc-specimen">
      <div className="oc-identity">
        <div>
          <span className="oc-eyebrow">
            {zoneInfo[m.zone].name} · {clock(me.age)} alive
          </span>
          <h3>{s.name}</h3>
          <strong>{stage}</strong>
        </div>
        <div className="oc-portrait">
          <Shape kind={kind} />
        </div>
        <div className="oc-growth-readout">
          <span className="oc-eyebrow">Growth</span>
          <b>
            {progress}
            <small>%</small>
          </b>
        </div>
        <div className={'oc-length' + (me.mega ? ' is-mega' : '')}>
          <div
            role="progressbar"
            aria-label="Growth"
            aria-valuemin={0}
            aria-valuemax={most * 100}
            aria-valuenow={progress}
          >
            <i style={{ width: (b.g / most) * 100 + '%' }} />
          </div>
          <span>Hatch</span>
          <span>{me.mega ? 'Prime · 150%' : 'Adult · 100%'}</span>
          <span>{me.mega ? 'Megalodon · 250%' : 'Prime · 150%'}</span>
        </div>
      </div>
      <div className="oc-traits">
        {stats.map(([Icon, label, val]) => (
          <div key={label}>
            <span>
              <Icon size={15} />
              {label}
            </span>
            <strong>{val}</strong>
          </div>
        ))}
      </div>
      <div className="oc-field">
        <section>
          <h4>
            <Utensils size={16} /> Preferred diet
          </h4>
          {me.coat === paleSpots && (
            <p className="is-warning">Cannibal · Pale spots last for the rest of this life.</p>
          )}
          <strong className={me.offDiet ? 'is-warning' : ''}>{diet}</strong>
          {me.meals > 0 && (
            <small>
              {' '}
              · {onDiet} of {me.meals} {me.meals === 1 ? 'meal' : 'meals'}
            </small>
          )}
          <p>{s.eats.map((f) => foodInfo[f].name).join(', ')}.</p>
          {s.hunts.length > 0 && (
            <p>
              <b>Prey</b> · {s.hunts.map((k) => species[k].name.toLowerCase()).join(', ')}
            </p>
          )}
        </section>
        <section>
          <h4>
            <Radar size={17} /> Migration · {m.stops.length} / {path.length}
          </h4>
          <div className="oc-route">
            {path.map((stop, i) => (
              <span
                key={stop.name}
                title={stop.name}
                className={m.stops.includes(i) ? 'done' : stop === destination(m) ? 'next' : ''}
              >
                {m.stops.includes(i) ? '✓' : i + 1}
              </span>
            ))}
          </div>
          {m.stops.length === path.length ? (
            <strong>Route complete</strong>
          ) : (
            <button onClick={() => g.showPanel('map')}>
              <Key>M</Key> {b.g >= 1 ? 'View map' : 'Next · ' + destination(m).name}{' '}
              <ChevronRight size={17} />
            </button>
          )}
        </section>
      </div>
      <footer className={'oc-prime' + (me.prime ? ' is-active' : '')}>
        <Sparkles size={21} />
        <b>{me.mega ? 'Megalodon' : 'Prime'}</b>
        <span>{primeHint}</span>
      </footer>
      {peers.length > 0 && (
        <div className="oc-schoolmates">
          <span className="oc-eyebrow">
            Other swimmers · {p.options.pvp === 'off' ? 'Player attacks off' : 'Friendly fire on'}
          </span>
          {peers.map((q) => (
            <span key={q.id}>
              {p.friendIds?.includes(q.id) && <b>★ Friend · </b>}
              {q.name} · {q.up ? species[q.kind].name : 'Choosing'} · {q.points} pts
            </span>
          ))}
        </div>
      )}
    </div>
  )
}
function Trail({ g, v }: { g: Game; v: Full }) {
  const m = v.me!.migration,
    b = g.me ?? v.me!.body,
    stop = destination(m),
    dx = stop.x - b.x,
    dz = stop.z - b.z,
    angle = Math.atan2(dx, -dz) + g.yaw
  return (
    <div className="oc-trail">
      {g.age(g.arrival.t) < 3 && <b>{g.arrival.text}</b>}
      {g.smelling && b.g < 1 && (
        <>
          <span>
            <ArrowUp size={19} style={{ transform: `rotate(${angle}rad)` }} />
            {stop.name} · {Math.ceil(Math.hypot(dx, dz))} m
          </span>
          <small>Enter the gold zone for a migration bonus</small>
        </>
      )}
    </div>
  )
}
function BiteCue({ v, friends }: { v: Full; friends?: string[] }) {
  const { body, mouth } = v.me!,
    { food, animal, biteId, pinId, pin, net, sameKind, body: carcass } = mouth!,
    kind = kinds[body.k]
  return (
    <div className="oc-bite">
      {food && (
        <span>
          <Key>LMB</Key>
          {filterFeeder(kind) ? 'Gulp' : 'Eat'} {carcass ? 'the carcass' : foodInfo[food].name}
          <b>
            {sameKind
              ? 'Cannibalism'
              : species[kind].eats.includes(food)
                ? body.g < 1
                  ? 'Growth'
                  : 'Diet'
                : 'Food only'}
          </b>
        </span>
      )}
      {animal && (
        <span>
          <Key>LMB</Key>Bite {species[animal].name.toLowerCase()}
          {sameKind && <b>Cannibalism</b>}
          {biteId && friends?.includes(biteId) && <b>★ Friend</b>}
        </span>
      )}
      {net && (
        <span>
          <Key>LMB</Key>Tear net
        </span>
      )}
      {pin && (
        <span>
          <Key>F</Key>Pin {pinId !== biteId && species[pin].name.toLowerCase()}
          {pin === kind && pinId !== biteId && <b>Cannibalism</b>}
          {pinId && friends?.includes(pinId) && <b>★ Friend</b>}
        </span>
      )}
    </div>
  )
}
function Jaws({ v }: { v: Full }) {
  const { wait, waitFull } = v.me!
  return (
    <div
      className={'oc-power' + (wait > 0 ? ' is-wait' : '')}
      style={{ '--f': 1 - wait / Math.max(0.1, waitFull) } as CSSProperties}
    >
      <Key>LMB</Key>
      <b>Bite</b>
      <span>{wait > 0.05 ? wait.toFixed(1) : 'Ready'}</span>
      <i />
    </div>
  )
}
function Power({ g, kind }: { g: Game; kind: Kind }) {
  const s = species[kind],
    b = g.me,
    left = b?.cool ?? 0
  return (
    <div
      className={'oc-power' + (left > 0 ? ' is-wait' : '')}
      style={{ '--f': 1 - left / s.cool } as CSSProperties}
    >
      <Key>RMB</Key>
      <b>{s.power}</b>
      <span>{left > 0.05 ? left.toFixed(1) : 'Ready'}</span>
      <i />
    </div>
  )
}
// One urgent thing at a time in the middle of the screen.
function Middle({ v, g, den, meal }: { v: Full; g: Game; den: boolean; meal: string }) {
  const me = v.me!,
    b = me.body,
    recent = (t: number, s: number) => g.time > 0 && g.age(t) < s
  if (b.lock === Lock.net)
    return (
      <div className="oc-mid is-bad" role="alert">
        <strong>Caught in a net</strong>
        <p>
          Mash <Key>Space</Key> <Key>A</Key> <Key>D</Key> to tear free before it is pulled up
        </p>
        <Bar value={me.struggle} tone="#ffcf5a" text={`${Math.ceil(me.haul)} s`} label="Tearing" />
      </div>
    )
  if (me.holder)
    return (
      <div className="oc-mid is-bad" role="alert">
        <strong>
          {me.holder === 'crab'
            ? 'A crab is pinching you'
            : `You are caught by ${an(species[me.holder as Kind].name)}`}
        </strong>
        <p>
          Mash <Key>Space</Key> <Key>A</Key> <Key>D</Key> to break loose
        </p>
        <Bar value={me.struggle} tone="#ffcf5a" />
      </div>
    )
  if (recent(g.aimed, 1.9))
    return (
      <div className="oc-mid is-bad" role="alert">
        <strong>Harpoon aimed at you</strong>
        <p>Dive or change direction now</p>
      </div>
    )
  if (recent(g.stage.t, 4))
    return (
      <div className="oc-mid is-good" role="status">
        <strong>{stageOf(g.stage.mark)}</strong>
        <p>
          {g.stage.mark === 0.5
            ? 'Too big for the sanctuary now. Stronger bite, more health'
            : g.stage.mark >= 1
              ? me.prime && g.stage.mark === 1
                ? 'Perfect diet and migration complete. Growing into Prime'
                : 'Stay alive and keep scoring'
              : 'Stronger, tougher and a little easier to spot'}
        </p>
      </div>
    )
  if (b.lock === Lock.hidden)
    return (
      <div className="oc-mid is-low">
        <p>
          Hidden. Nobody can see you. <Key>E</Key> to come out
        </p>
      </div>
    )
  if (me.grip)
    return (
      <div className="oc-mid is-low">
        <p>
          Pinned {an(species[me.grip as Kind].name)} · {me.pinLeft.toFixed(1)} s · <Key>E</Key> Release
        </p>
      </div>
    )
  if (den)
    return (
      <div className="oc-mid is-low">
        <p>
          <Key>E</Key> Hide inside
        </p>
      </div>
    )
  if (me.food < 12)
    return (
      <div className="oc-mid is-low is-bad">
        <p>
          Starving.{' '}
          {g.smelling ? (
            'Follow the green scents'
          ) : (
            <>
              Tap <Key>Q</Key>
            </>
          )}{' '}
          to find {meal}.
        </p>
      </div>
    )
  if (me.hp < me.max * 0.4 && !me.hunted && !b.rest)
    return (
      <div className="oc-mid is-low">
        <p>
          <Key>R</Key> Rest here to heal
        </p>
      </div>
    )
  if (g.smelling && g.age(g.sensed.t) < 3 && !g.sensed.list.length)
    return (
      <div className="oc-mid is-low">
        <p>No growth food nearby. Other food still satisfies hunger.</p>
      </div>
    )
  return null
}
const place = (n: number, size: number) => (n / half / 2 + 0.5) * size
function sketch(x: CanvasRenderingContext2D, g: Game, v: Full, size: number, zoom: number) {
  const b = g.me
  if (!b) return
  const s = size * zoom,
    ox = zoom > 1 ? size / 2 - place(b.x, s) : 0,
    oz = zoom > 1 ? size / 2 - place(b.z, s) : 0
  x.fillStyle = '#0b2f4d'
  x.fillRect(0, 0, size, size)
  x.imageSmoothingEnabled = true
  x.drawImage(g.chart(), ox, oz, s, s)
  x.strokeStyle = '#fff3b0'
  x.setLineDash([4, 4])
  x.lineWidth = 1.5
  x.beginPath()
  x.arc(ox + place(safe.x, s), oz + place(safe.z, s), (safe.r / half / 2) * s, 0, 7)
  x.stroke()
  x.setLineDash([])
  const dot = (px: number, pz: number, c: string, r: number, name?: string) => {
    let i = ox + place(px, s),
      j = oz + place(pz, s)
    if (zoom > 1) {
      const d = Math.hypot(i - size / 2, j - size / 2),
        most = size / 2 - 7
      if (d > most) {
        i = size / 2 + ((i - size / 2) / d) * most
        j = size / 2 + ((j - size / 2) / d) * most
      }
    }
    x.fillStyle = c
    x.strokeStyle = '#06202f'
    x.lineWidth = 2
    x.beginPath()
    x.arc(i, j, r, 0, 7)
    x.stroke()
    x.fill()
    if (name) {
      x.font = '600 13px system-ui'
      x.lineWidth = 3
      x.strokeText(name, i + r + 4, j + 4)
      x.fillText(name, i + r + 4, j + 4)
    }
  }
  for (const [, px, pz, , , owner] of v.sea.craft) if (owner !== v.n) dot(px, pz, '#ffe2a8', 3)
  if (v.me?.dive) dot(b.bx!, b.bz!, '#ffb24d', 6, 'Research boat')
  else if (v.me) {
    const m = v.me.migration,
      path = route(m),
      next = m.visited % path.length
    const active = destination(m)
    for (const zone of migrationZones) {
      const gold = zone === active && b.g < 1
      x.beginPath()
      x.arc(ox + place(zone.x, s), oz + place(zone.z, s), (stopRadius * s) / (2 * half), 0, Math.PI * 2)
      x.fillStyle = gold ? '#ffcc479c' : '#4be8c056'
      x.strokeStyle = gold ? '#ffcf5a' : '#85ffe9'
      x.lineWidth = gold ? 2.5 : 1.3
      x.fill()
      x.stroke()
    }
    if (zoom === 1 && b.g < 1) {
      x.save()
      x.setLineDash([5, 3])
      x.strokeStyle = '#ffe692'
      x.lineWidth = 2
      x.beginPath()
      x.moveTo(place(b.x, s), place(b.z, s))
      for (const stop of path.slice(next)) x.lineTo(place(stop.x, s), place(stop.z, s))
      x.stroke()
      x.restore()
      path.forEach((stop, i) => {
        dot(stop.x, stop.z, i === next ? '#ffcf5a' : m.stops.includes(i) ? '#73baad' : '#fff0c6', 10)
        x.fillStyle = '#06202f'
        x.font = '700 14px system-ui'
        x.textAlign = 'center'
        x.fillText(String(i + 1), place(stop.x, s), place(stop.z, s) + 5)
        x.textAlign = 'start'
      })
    } else if (g.smelling && b.g < 1) dot(active.x, active.z, '#ffcf5a', 5)
  }
  if (g.smelling && g.age(g.sensed.t) < 3)
    for (const [, px, , pz] of g.sensed.list) dot(px, pz, '#a8ff9a', zoom > 1 ? 4 : 5)
  for (const [, px, pz] of v.sea.boats) dot(px, pz, '#ff7d4d', 4)
  for (const q of v.pack) {
    const friend = g.w.props.friendIds?.includes(q.id)
    if (v.me?.dive && !friend) continue
    dot(
      q.x,
      q.z,
      friend ? '#66eaff' : q.kin ? '#8dffb0' : '#ffffff',
      friend ? 6 : zoom > 1 ? 4 : 5,
      zoom > 1 ? undefined : (friend ? '★ ' : '') + q.name,
    )
  }
  x.save()
  x.translate(ox + place(b.x, s), oz + place(b.z, s))
  if (g.freeLook) {
    x.save()
    x.rotate(-g.yaw)
    x.fillStyle = '#fff8'
    x.beginPath()
    x.moveTo(0, 0)
    x.arc(0, 0, 26, -2, -1.14)
    x.fill()
    x.restore()
  }
  x.rotate(-b.yaw)
  x.fillStyle = '#ffcf5a'
  x.strokeStyle = '#06202f'
  x.lineWidth = 2
  x.beginPath()
  x.moveTo(0, -10)
  x.lineTo(7, 7)
  x.lineTo(0, 3)
  x.lineTo(-7, 7)
  x.closePath()
  x.stroke()
  x.fill()
  x.restore()
}
function Mini({ g, v }: { g: Game; v: Full }) {
  const ref = useRef<HTMLCanvasElement>(null),
    at = useRef(0)
  useEffect(() => {
    if (performance.now() - at.current < 90) return
    at.current = performance.now()
    const x = ref.current?.getContext('2d')
    if (x) sketch(x, g, v, 148, 4.2)
  })
  const b = g.me,
    depth = b ? Math.max(0, -b.y) : 0
  return (
    <div className="oc-mini">
      <canvas ref={ref} width={148} height={148} />
      <span>
        <Key>M</Key>
      </span>
      <b>{b && b.y > 0.4 ? `${b.y.toFixed(0)} m up` : `${depth.toFixed(0)} m deep`}</b>
    </div>
  )
}
function Atlas({ g, v, give }: { g: Game; v: Full; give: () => void }) {
  const ref = useRef<HTMLCanvasElement>(null),
    at = useRef(0),
    m = v.me!.migration,
    path = route(m),
    body = v.me!.body,
    kind = kinds[body.k]
  useEffect(() => {
    if (performance.now() - at.current < 200) return
    at.current = performance.now()
    const x = ref.current?.getContext('2d')
    if (x) sketch(x, g, v, 480, 1)
  })
  const names: [Zone, number, number][] = [
    ['antarctica', 0, -1130],
    ['tropics', -760, 640],
    ['open', -60, 60],
    ['fishing', 820, -250],
    ['jungle', 1000, 900],
    ['sanctuary', 300, 1010],
  ]
  return (
    <div className="oc-atlas">
      <div>
        <canvas ref={ref} width={480} height={480} />
        {names.map(([z, x, y]) => (
          <span key={z} style={{ left: place(x, 100) + '%', top: place(y, 100) + '%' }}>
            {zoneInfo[z].name}
          </span>
        ))}
      </div>
      <ul>
        {v.me!.dive ? (
          <DiveGuide />
        ) : (
          <>
            <li className="oc-guide">
              <b>
                {body.g >= 1
                  ? v.me!.prime && body.g < rules.prime
                    ? 'Growing into Prime'
                    : stageOf(body.g)
                  : `Migration ${(m.visited % path.length) + 1}/${path.length} · ${destination(m).name}`}
              </b>
              {body.g < 1 && (
                <span>
                  Stay in any shaded circle for +{rate}% growth per second. Follow the numbers for an extra 4%
                  at each stop and 8% at the last.
                </span>
              )}
            </li>
            <li>
              <b>
                {metres(lengthOf(kind, body.g))} · {v.me!.max} health · {damage(kind, body.g)}{' '}
                {filterFeeder(kind) ? 'tail' : 'bite'} damage
              </b>
              <span>
                {paceOf(kind, body.g).toFixed(1)} m/s · {staminaOf(kind, body.g).toFixed(1)} s sprint
              </span>
            </li>
            <li>
              <b>Growth diet</b>
              <span>
                {species[kind].eats.map((f) => foodInfo[f].name).join(', ')}.{' '}
                {filterFeeder(kind)
                  ? 'Depleted krill need a minute to begin recovering.'
                  : 'Other food satisfies hunger.'}
              </span>
            </li>
            {(Object.keys(zoneInfo) as Zone[]).map((z) => (
              <li key={z} style={{ '--c': zoneInfo[z].color } as CSSProperties}>
                <b>{zoneInfo[z].name}</b> <em>{zoneInfo[z].risk}</em>
                <span>{zoneInfo[z].note}</span>
              </li>
            ))}
            <li className="is-key">
              <Anchor size={15} /> Boats appear when they are close
            </li>
            <li className="is-key">
              <Fish size={15} /> Cyan dots mark friends. Green dots mark your species.
            </li>
            <li className="is-key">
              <Radar size={15} /> Q toggles scents. V toggles free look. X moves silently for an ambush. M
              closes the map.
            </li>
            <li className="is-key">Pin with F when 20% longer. E releases your catch.</li>
          </>
        )}
        <li>
          <Btn size="small" onClick={give}>
            Start over with another character
          </Btn>
        </li>
      </ul>
    </div>
  )
}

function Results({ v, id }: { v: Full; id: string }) {
  const rows = [...v.board].sort((a, b) => b.points - a.points)
  const me = rows.find((r) => r.id === id)
  return (
    <div className="oc-end">
      <h1>
        <Trophy size={34} /> {rows.length > 1 ? `${rows[0].name} ruled the ocean` : 'The tide turns'}
      </h1>
      {me && (
        <p>
          {me.kind === 'human'
            ? `Photographed ${me.recorded ?? 0} species.`
            : `You grew to ${Math.round(me.peak * 100)}%.`}{' '}
          Kills: {me.kills}. Meals: {me.ate}. Longest life: {clock(me.longest)}.
        </p>
      )}
      <Scores
        ranked={rows.length > 1}
        rows={rows.map((r) => ({
          id: r.id,
          name: r.name,
          value: r.points,
          sub:
            r.kind === 'human'
              ? `Investigator · ${r.recorded ?? 0} species photographed`
              : `${species[r.kind].name}, ${Math.round(r.peak * 100)}% grown`,
          me: r.id === id,
        }))}
      />
    </div>
  )
}
