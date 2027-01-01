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
import { markings, paleSpots, pigments } from './coat'
import { destination, migrationAt, migrationRate, migrationZones, route, stopRadius } from './migration'
import { Investigator, InvestigatorCard, DiveGuide } from './investigator'
import { Lock } from './move'
import { Game, type Full } from './scene'
import { half, safe } from './world'
import './style.css'

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`
const stages = ['Baby', 'Young', 'Juvenile', 'Subadult', 'Full grown']
const stageOf = (g: number) => (g >= rules.prime ? 'Prime' : stages[g >= 1 ? 4 : Math.floor(g * 4)])
const an = (name: string) => (/^[aeiou]/i.test(name) ? 'an ' : 'a ') + name.toLowerCase()
const metres = (n: number) => (n < 1 ? Math.round(n * 100) + ' cm' : n.toFixed(1) + ' m')
const rate = (migrationRate * 100).toFixed(2)
const damage = (k: Kind, g: number) => Number(attackOf(k, g).toFixed(1))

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

// ---- Choosing an animal ----
const deaths: Record<string, string> = {
  drowned: 'Your air ran out',
  net: 'The net came up with you inside',
  starved: 'You ran out of food',
  'bled out': 'You bled out',
  poisoned: 'The poison finished you',
  'gave up': 'You let go',
  harpooned: 'A harpoon found you',
  'overheated in the tropics': 'The tropics are too hot for a penguin',
  'froze over Antarctica': 'Antarctica is too cold for a seagull',
}
function CoatPicker({ g, draw }: { g: Game; draw: () => void }) {
  const id = g.coats[g.pick] ?? 0,
    pigment = id % pigments.length,
    pattern = Math.floor(id / pigments.length)
  const choose = (color: number, marking: number) => {
    g.coats[g.pick] = color + marking * pigments.length
    draw()
  }
  return (
    <aside className="oc-coat" aria-label="Creature appearance">
      <span>
        Color <b>{pigments[pigment][0]}</b>
      </span>
      <div role="group" aria-label="Color">
        {pigments.map(([name, color], i) => (
          <button
            key={name}
            type="button"
            aria-pressed={i === pigment}
            title={name}
            aria-label={name}
            style={{ backgroundColor: color }}
            onClick={() => choose(i, pattern)}
          />
        ))}
      </div>
      <span>
        Pattern <b>{markings[pattern]}</b>
      </span>
      <div role="group" aria-label="Pattern">
        {markings.map((name, i) => (
          <button
            key={name}
            type="button"
            aria-pressed={i === pattern}
            title={name}
            aria-label={name}
            onClick={() => choose(pigment, i)}
          />
        ))}
      </div>
    </aside>
  )
}

function Pick({ p, v, g, draw }: { p: GameProps; v: Full; g: Game; draw: () => void }) {
  const saved = v.saved
  const initialized = useRef(false)
  useEffect(() => {
    if (!saved || initialized.current) return
    initialized.current = true
    g.pick = saved.kind
    g.zone = saved.zone
    if (saved.coat >= 0) g.coats[saved.kind] = saved.coat
    draw()
  }, [g, saved, draw])
  const s = species[g.pick],
    zone = s.spawns.includes(g.zone) ? g.zone : s.spawns[0],
    mine = v.board.find((b) => b.id === p.me.id),
    grave = v.grave,
    others = v.board.filter((b) => b.id !== p.me.id && b.up)
  g.zone = zone
  const choose = (k: Kind) => {
    g.pick = k
    g.zone = species[k].spawns[0]
    g.w.audio.unlock()
    g.w.audio.play('card')
    draw()
  }
  return (
    <div className="oc-pick">
      {g.pick !== 'human' && <CoatPicker g={g} draw={draw} />}
      {saved && (
        <aside className="oc-resume" aria-label="Saved creature">
          <small>Saved creature · {zoneInfo[saved.zone].name}</small>
          <button type="button" onClick={() => p.send({ type: 'resume' })}>
            Resume {species[saved.kind].name} · {Math.round(saved.growth / 100)}%
          </button>
          <span>
            {saved.coat === paleSpots
              ? 'Pale spots'
              : pigments[saved.coat % pigments.length][0] +
                ' · ' +
                markings[Math.floor(saved.coat / pigments.length)]}
          </span>
          <small>Hatching a new animal replaces this save at the next checkpoint.</small>
        </aside>
      )}
      <header>
        {grave ? (
          <>
            <h1>{deaths[grave.cause] ?? (grave.by ? `${grave.by} got you` : 'You did not make it')}</h1>
            {grave.kind === 'human' ? (
              <p>
                Survey ended · {mine?.recorded ?? 0} species photographed · {mine?.points ?? 0} points
              </p>
            ) : (
              <p>
                Your {species[grave.kind].name.toLowerCase()} grew to {Math.round(grave.g * 100)}%. Best so
                far: {Math.round((mine?.peak ?? 0) * 100)}%,{' '}
                {v.board.find((b) => b.id === p.me.id)?.points ?? 0} points.
              </p>
            )}
          </>
        ) : (
          <>
            <h1>Who will you be?</h1>
            <p>
              {g.pick === 'human'
                ? 'Document the reef. Return to the boat before your supplies run out.'
                : 'Eat your growth foods or stay in a migration zone to grow bigger and stronger.'}
            </p>
          </>
        )}
      </header>
      {g.pick === 'human' ? (
        <InvestigatorCard
          waiting={!!grave && grave.wait > 0}
          start={() => p.send({ type: 'spawn', key: 'human', id: 'tropics' })}
        />
      ) : (
        <section className="oc-about">
          <small>{s.title}</small>
          <h2>{s.name}</h2>
          <p>{s.line}</p>
          <dl>
            <dt>Difficulty</dt>
            <dd aria-label={s.hard + ' of 5'}>
              {[1, 2, 3, 4, 5].map((n) => (
                <i key={n} className={n <= s.hard ? 'is-on' : ''} />
              ))}
            </dd>
            <dt>Size</dt>
            <dd>
              {metres(lengthOf(g.pick, rules.baby))} to {metres(s.size)}
            </dd>
            <dt>{filterFeeder(g.pick) ? 'Tail damage' : 'Bite damage'}</dt>
            <dd>
              {damage(g.pick, rules.baby)} to {damage(g.pick, 1)}
            </dd>
            <dt>Growth diet</dt>
            <dd>{s.eats.map((f) => foodInfo[f].name).join(', ')}</dd>
            <dt>{s.power}</dt>
            <dd>{s.note}</dd>
          </dl>
          <div className="oc-zones" role="radiogroup" aria-label="Where to hatch">
            {s.spawns.map((z) => (
              <button
                key={z}
                type="button"
                role="radio"
                aria-checked={z === zone}
                className={z === zone ? 'is-on' : ''}
                style={{ '--c': zoneInfo[z].color } as CSSProperties}
                onClick={() => {
                  g.zone = z
                  g.w.audio.play('tab')
                  draw()
                }}
              >
                <b>{zoneInfo[z].name}</b>
                <span>{zoneInfo[z].risk}</span>
              </button>
            ))}
          </div>
          <Btn
            tone="primary"
            size="large"
            sound="go"
            disabled={!!grave && grave.wait > 0}
            onClick={() => p.send({ type: 'spawn', key: g.pick, id: zone, n: g.coats[g.pick] ?? 0 })}
          >
            Hatch as {an(s.name)}
          </Btn>
        </section>
      )}
      <footer>
        {kinds.map((k) => {
          const who = others.filter((o) => o.kind === k)
          return (
            <button
              key={k}
              type="button"
              className={k === g.pick ? 'is-on' : ''}
              aria-pressed={k === g.pick}
              onClick={() => choose(k)}
              onDoubleClick={() => p.send({ type: 'spawn', key: k, id: zone, n: g.coats[k] ?? 0 })}
            >
              <Shape kind={k} />
              <b>{species[k].name}</b>
              {who.length > 0 && (
                <em title={who.map((o) => o.name).join(', ')}>{who.map((o) => o.name).join(', ')}</em>
              )}
            </button>
          )
        })}
      </footer>
    </div>
  )
}
// Side silhouettes, nose to the left.
const paths: Record<Kind, string> = {
  human:
    'M5 19L12 17L16 15C12 10 15 6 20 6S27 10 25 14L29 13L27 7L41 6L43 11L39 12L48 14L54 8L59 8L53 19L42 18L50 24L55 30L43 28L33 20L27 20L18 18L6 26ZM4 16H12V24H4Z',
  tang: 'M3 16Q8 11 13 8C22 -2 37 4 44 12L55 5L53 16L55 27L44 20C34 30 17 33 7 19Z',
  tuna: 'M2 16Q8 11 17 10L24 3L23 10L34 9L41 5L39 11L47 14L57 3L53 16L57 29L47 18L38 20L40 25L32 21Q16 24 2 16Z',
  lionfish:
    'M2 14L10 10L9 1L15 9L18 0L21 7L28 0L28 8L37 2L34 10L44 14Q54 6 55 16T44 20L33 24L35 30L23 24L15 31L14 23L6 21Z',
  whaleShark:
    'M1 16Q1 10 9 10L24 8L30 2L32 8L41 12L47 10L48 14L51 14L58 3L55 16L58 24L50 18L36 20L27 22L19 30L18 23L6 22Q1 22 1 16Z',
  fish: 'M4 16C12 7 28 6 40 14l13-8-4 10 4 10-13-8C28 26 12 25 4 16z',
  turtle: 'M3 14c3-4 8-4 10-1C18 5 38 4 47 15l9 2-9 3c-4 1-8 2-12 2l-7 8-6-1 3-7c-5 0-9-1-12-4-4 2-8 0-10-4z',
  crab: 'M16 20c0-6 6-9 14-9s14 3 14 9-6 8-14 8-14-2-14-8zM15 16C6 16 4 8 9 3l1 6 5-4c3 5 2 9 2 11zM45 16c9 0 11-8 6-13l-1 6-5-4c-3 5-2 9-2 11zM14 23l-9 5M16 26l-7 5M46 23l9 5M44 26l7 5',
  octopus:
    'M20 14C20 5 26 1 32 2s10 6 8 13c8 3 14 1 17-3 1 8-5 11-12 10 4 5 9 5 12 4-5 6-13 4-17-1 0 4 1 6 3 7-7 1-9-4-10-8-2 5-6 8-12 7 4-2 5-5 5-8-5 5-13 6-18 1 5 0 9-1 11-5-7 1-13-2-13-9 4 5 9 5 14 4z',
  ray: 'M4 16C16 6 30 2 38 3c-1 6 0 9 4 12l17 1-17 1c-4 3-5 6-4 12C30 30 16 26 4 16z',
  penguin: 'M6 11c4-4 8-5 12-4 12-2 27 2 33 9l6 5-8 1c-9 5-22 6-31 2l-6 7-1-9c-3-3-3-6-2-9z',
  monkSeal:
    'M3 13Q4 5 14 8L20 12C33 9 46 12 51 18L59 15L56 20L59 24L50 22Q36 28 25 24L16 31L16 23Q7 20 3 13Z',
  seal: 'M3 15c3-5 9-7 15-5 13-3 27 1 34 7l6-3-2 6 2 5-7-3c-9 4-18 5-26 3l-4 6-6 1 2-8c-7-2-12-5-14-9z',
  dolphin:
    'M2 18l7-3C15 9 23 8 28 9l7-6 0 8c8 2 13 5 17 7l7-4-3 7 1 7-7-4c-9 3-17 4-24 2l-6 6-2-7c-5-1-8-3-11-5z',
  shark:
    'M2 15C10 9 20 8 27 9l8-7 1 9c7 1 12 3 16 5l7-10-2 11 1 6-7-4c-7 3-13 4-20 4l-9 7 1-8C14 21 6 19 2 15z',
  orca: 'M2 17C8 9 18 7 26 8l6-8 4 10c8 1 13 4 17 7l7-5-3 7 2 6-8-3c-8 4-15 5-22 4l-3 6-7-1 1-7C13 24 5 22 2 17z',
  whale: 'M1 14C10 5 32 5 44 13l6 1 9-6-3 8 1 6-8-3c-7 4-14 6-20 6l-6 6-3-6C10 25 3 21 1 14z',
  gull: 'M6 15l7-3C22 6 24 1 40 1c-6 4-8 7-9 11 7 1 14 3 24 7-10 3-23 5-32 3-5-1-8-3-10-5z',
}
const Shape = ({ kind }: { kind: Kind }) => (
  <svg viewBox="0 0 60 32" aria-hidden>
    <path d={paths[kind]} />
  </svg>
)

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
  if (b.camo) state.push(['Invisible', 'good', EyeOff])
  if (b.tuck) state.push(['Tucked in', 'good', Shell])
  if (b.rest) state.push([hurt ? 'Resting, healing' : 'Resting', 'good', Moon])
  if (me.hunted) state.push(['Something is hunting you', 'bad', Eye])
  if (kind === 'penguin' && here.name === zoneInfo.tropics.name) state.push(['Overheating', 'bad', Sun])
  if (kind === 'gull' && here.name === zoneInfo.antarctica.name) state.push(['Freezing', 'bad', Snowflake])
  if (b.tired) state.push([s.flies ? 'Wings are tired, land' : 'Out of breath', 'bad', Zap])
  const prompts: [string, string][] = [
    ['WASD', s.flies ? 'Fly' : 'Swim'],
    ['Shift', 'Sprint'],
    ['Space Ctrl', s.flies ? 'Climb, dive' : 'Up, down'],
    ['LMB', filterFeeder(kind) ? 'Hold to gulp' : 'Bite or eat'],
    ['RMB', s.power],
    ['F', 'Pin'],
    ['Q', g.smelling ? 'Scents on' : 'Scents'],
    ['R', 'Rest and heal'],
    ['M', 'Map'],
  ]
  if (s.hides) prompts.splice(5, 0, ['E', 'Hide in objects'])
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
  const progress = Math.floor(b.g * 100 + 1e-8)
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
  const primeHint =
    b.g >= rules.prime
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
        <div className="oc-length">
          <div
            role="progressbar"
            aria-label="Growth"
            aria-valuemin={0}
            aria-valuemax={150}
            aria-valuenow={progress}
          >
            <i style={{ width: (b.g / rules.prime) * 100 + '%' }} />
          </div>
          <span>Hatch</span>
          <span>Adult · 100%</span>
          <span>Prime · 150%</span>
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
        <b>Prime</b>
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
    { food, animal, biteId, pinId, pin, net, sameKind } = mouth!,
    kind = kinds[body.k]
  return (
    <div className="oc-bite">
      {food && (
        <span>
          <Key>LMB</Key>
          {filterFeeder(kind) ? 'Gulp' : 'Eat'} {foodInfo[food].name}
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
    ['antarctica', 0, -700],
    ['tropics', -555, 490],
    ['open', 90, 120],
    ['fishing', 610, -110],
    ['sanctuary', 330, 590],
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
              <Radar size={15} /> Q toggles scents. V toggles free look. M closes the map.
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
