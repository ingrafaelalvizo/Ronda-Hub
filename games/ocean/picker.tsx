// The species screen: a catalogue, the living animal in the middle and its details.
import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react'
import { Leaf, MapPin, RotateCcw, Sparkles, Utensils } from 'lucide-react'
import type { GameProps } from '../../packages/game-sdk'
import { Btn } from '../common/ui'
import {
  attackOf,
  foodInfo,
  hpOf,
  kinds,
  lengthOf,
  paceOf,
  rules,
  species,
  staminaOf,
  zoneInfo,
  zones,
  type Kind,
  type Zone,
} from './data'
import { markings, paleSpots, pigments } from './coat'
import { InvestigatorCard } from './investigator'
import type { Full, Game } from './scene'
import { half } from './world'
import './picker.css'

export const an = (name: string) => (/^[aeiou]/i.test(name) ? 'an ' : 'a ') + name.toLowerCase()
export const metres = (n: number) => (n < 1 ? Math.round(n * 100) + ' cm' : n.toFixed(1) + ' m')
export const damage = (k: Kind, g: number) => Number(attackOf(k, g).toFixed(1))

// ---- Choosing an animal ----
const deaths: Record<string, string> = {
  drowned: 'Your air ran out',
  net: 'The net came up with you inside',
  starved: 'You ran out of food',
  'bled out': 'You bled out',
  poisoned: 'The poison finished you',
  'gave up': 'You let go',
  harpooned: 'A harpoon found you',
}
const groups: [string, Kind[]][] = [
  [
    'Reef',
    [
      'fish',
      'tang',
      'lionfish',
      'seahorse',
      'eel',
      'octopus',
      'crab',
      'turtle',
      'ray',
      'jellyfish',
      'grouper',
    ],
  ],
  ['Open sea', ['tuna', 'bluefin', 'swordfish', 'dolphin', 'shark']],
  ['Giants', ['orca', 'whale', 'whaleShark']],
  ['Shore and ice', ['penguin', 'monkSeal', 'seal', 'bear', 'crocodile', 'gull', 'pelican']],
]
const order = groups.flatMap(([, list]) => list).concat('human')
// Where the button for each zone sits on the small chart.
const pins: Record<Zone, [number, number]> = {
  antarctica: [0, -1080],
  tropics: [-760, 560],
  open: [-120, -60],
  fishing: [800, -200],
  jungle: [930, 760],
  sanctuary: [250, 880],
}
const sprintOf = (k: Kind) => paceOf(k, 1) * species[k].sprint
const traits: [string, (k: Kind) => number, (k: Kind) => string][] = [
  ['Size', (k) => Math.sqrt(species[k].size), (k) => metres(species[k].size)],
  ['Health', (k) => Math.sqrt(hpOf(k, 1)), (k) => String(hpOf(k, 1))],
  ['Attack', (k) => Math.sqrt(attackOf(k, 1)), (k) => String(damage(k, 1))],
  ['Sprint', sprintOf, (k) => sprintOf(k).toFixed(0) + ' m/s'],
  ['Stamina', (k) => staminaOf(k, 1), (k) => staminaOf(k, 1).toFixed(0) + ' s'],
]
const tops = traits.map(([, of]) => Math.max(...order.filter((k) => k !== 'human').map(of)))

function CoatPicker({ g, draw }: { g: Game; draw: () => void }) {
  const id = g.coats[g.pick] ?? 0,
    pigment = id % pigments.length,
    pattern = Math.floor(id / pigments.length)
  const choose = (color: number, marking: number) => {
    g.coats[g.pick] = color + marking * pigments.length
    draw()
  }
  return (
    <div className="oc-coat" role="group" aria-label="Creature appearance">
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
      <span>
        {pigments[pigment][0]} · {markings[pattern]}
      </span>
    </div>
  )
}

function ZoneChart({ g, draw }: { g: Game; draw: () => void }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const x = ref.current?.getContext('2d')
    if (x) x.drawImage(g.chart(), 0, 0, 168, 168)
  }, [g])
  const home = species[g.pick].spawns,
    here = zoneInfo[g.zone]
  return (
    <div className="oc-hatch">
      <div className="oc-chart" role="radiogroup" aria-label="Where to hatch">
        <canvas ref={ref} width={168} height={168} aria-hidden />
        {zones.map((z) => (
          <button
            key={z}
            type="button"
            role="radio"
            aria-checked={z === g.zone}
            aria-label={zoneInfo[z].name}
            title={zoneInfo[z].name}
            className={home.includes(z) ? 'is-home' : ''}
            style={
              {
                '--c': zoneInfo[z].color,
                left: (pins[z][0] / half / 2 + 0.5) * 100 + '%',
                top: (pins[z][1] / half / 2 + 0.5) * 100 + '%',
              } as CSSProperties
            }
            onClick={() => {
              g.zone = z
              g.w.audio.play('tab')
              draw()
            }}
          />
        ))}
      </div>
      <div className="oc-where" style={{ '--c': here.color } as CSSProperties}>
        <small>
          <MapPin size={14} /> Hatch in
        </small>
        <b>{here.name}</b>
        <em>{here.risk}</em>
        <p>{here.note}</p>
        {home.includes(g.zone) && (
          <small>
            <Leaf size={14} /> Natural home
          </small>
        )}
      </div>
    </div>
  )
}

export function Pick({ p, v, g, draw }: { p: GameProps; v: Full; g: Game; draw: () => void }) {
  const saved = v.saved,
    initialized = useRef(false),
    grid = useRef<HTMLDivElement>(null),
    drag = useRef(0),
    [group, setGroup] = useState('All')
  useEffect(() => {
    if (!saved || initialized.current) return
    initialized.current = true
    g.pick = saved.kind
    g.zone = saved.zone
    if (saved.coat >= 0) g.coats[saved.kind] = saved.coat
    draw()
  }, [g, saved, draw])
  const s = species[g.pick],
    human = g.pick === 'human',
    mine = v.board.find((b) => b.id === p.me.id),
    grave = v.grave,
    waiting = !!grave && grave.wait > 0,
    others = v.board.filter((b) => b.id !== p.me.id && b.up),
    shown = groups.find(([name]) => name === group)?.[1] ?? order
  const choose = (k: Kind) => {
    if (k === g.pick) return
    g.pick = k
    g.zone = species[k].spawns[0]
    g.spin = 0
    g.w.audio.unlock()
    g.w.audio.play('card')
    draw()
  }
  const hatch = (k: Kind) =>
    !waiting &&
    p.send({ type: 'spawn', key: k, id: g.zone, n: k === 'human' ? undefined : (g.coats[k] ?? 0) })
  // Arrow keys walk through the cards.
  const walk = (e: KeyboardEvent) => {
    const cards = [...(grid.current?.querySelectorAll('button') ?? [])],
      at = cards.indexOf(document.activeElement as HTMLButtonElement),
      wide = cards.filter((c) => c.offsetTop === cards[0].offsetTop).length,
      step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -wide, ArrowDown: wide }[e.key]
    if (at < 0 || !step) return
    e.preventDefault()
    const next = cards[at + step]
    next?.focus()
    next?.click()
  }
  const turn = (e: PointerEvent) => {
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) return
    g.spin += (e.clientX - drag.current) * 0.011
    drag.current = e.clientX
  }
  return (
    <div className="oc-pick">
      <div
        className="oc-stage"
        aria-hidden
        title="Drag to turn"
        onPointerDown={(e) => {
          drag.current = e.clientX
          e.currentTarget.setPointerCapture(e.pointerId)
        }}
        onPointerMove={turn}
      />
      <section className="oc-book" aria-label="Species">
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
                  far: {Math.round((mine?.peak ?? 0) * 100)}%, {mine?.points ?? 0} points.
                </p>
              )}
            </>
          ) : (
            <>
              <h1>Who will you be?</h1>
              <p>Every animal can hatch and swim anywhere.</p>
            </>
          )}
        </header>
        <nav aria-label="Habitat">
          {['All', ...groups.map(([name]) => name)].map((name) => (
            <button
              key={name}
              type="button"
              aria-pressed={name === group}
              onClick={() => {
                setGroup(name)
                g.w.audio.play('tab')
              }}
            >
              {name}
            </button>
          ))}
        </nav>
        <div className="oc-cards" ref={grid} onKeyDown={walk}>
          {shown.map((k) => {
            const who = others.filter((o) => o.kind === k).map((o) => o.name)
            return (
              <button
                key={k}
                type="button"
                className={(k === g.pick ? 'is-on' : '') + (k === 'human' ? ' is-human' : '')}
                aria-pressed={k === g.pick}
                aria-label={species[k].name}
                onClick={() => choose(k)}
                onDoubleClick={() => hatch(k)}
              >
                <Shape kind={k} />
                <b>{species[k].name}</b>
                {who.length > 0 && <em title={who.join(', ')}>{who.join(', ')}</em>}
              </button>
            )
          })}
        </div>
      </section>
      <div className="oc-plinth">
        {saved && (
          <aside className="oc-resume" aria-label="Saved creature">
            <button type="button" onClick={() => p.send({ type: 'resume' })}>
              <RotateCcw size={17} /> Resume {species[saved.kind].name} · {Math.round(saved.growth / 100)}%
            </button>
            <small>
              {zoneInfo[saved.zone].name} ·{' '}
              {saved.coat === paleSpots
                ? 'Pale spots'
                : pigments[saved.coat % pigments.length][0] +
                  ' · ' +
                  markings[Math.floor(saved.coat / pigments.length)]}
              . A new animal replaces this save.
            </small>
          </aside>
        )}
        {!human && <CoatPicker g={g} draw={draw} />}
      </div>
      {human ? (
        <InvestigatorCard waiting={waiting} start={() => hatch('human')} />
      ) : (
        <section className="oc-about" aria-label={s.name}>
          <small>{s.title}</small>
          <h2>{s.name}</h2>
          <p>{s.line}</p>
          <ul className="oc-bars">
            {traits.map(([label, of, text], i) => (
              <li key={label}>
                <span>{label}</span>
                <i>
                  <u style={{ width: Math.max(4, (of(g.pick) / tops[i]) * 100) + '%' }} />
                </i>
                <b>{text(g.pick)}</b>
              </li>
            ))}
            <li aria-label={`Difficulty ${s.hard} of 5`}>
              <span>Difficulty</span>
              <i className="is-steps">
                {[1, 2, 3, 4, 5].map((n) => (
                  <u key={n} className={n <= s.hard ? 'is-on' : ''} />
                ))}
              </i>
              <b>{['Easy', 'Easy', 'Medium', 'Hard', 'Expert'][s.hard - 1]}</b>
            </li>
          </ul>
          <dl>
            <dt>
              <Utensils size={16} /> Diet
            </dt>
            <dd>{s.eats.map((f) => foodInfo[f].name).join(', ')}</dd>
            <dt>
              <Sparkles size={16} /> {s.power}
            </dt>
            <dd>{s.note}</dd>
          </dl>
          <ZoneChart g={g} draw={draw} />
          <Btn tone="primary" size="large" sound="go" disabled={waiting} onClick={() => hatch(g.pick)}>
            Hatch as {an(s.name)}
          </Btn>
        </section>
      )}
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
  swordfish:
    'M0 15.4L17 14Q21 9 28 8.5L32 1L35 8.6Q44 10 49 14L58 4L54 16L58 28L49 18Q40 23 30 22.6L26 28L24 22Q18 20 16 16.6Z',
  bluefin:
    'M1 16Q7 7 20 6L25 2L29 6Q40 8 48 14.5L57 2L53 16L57 30L48 17.5Q40 25 29 26L24 30L21 26Q7 25 1 16Z',
  grouper:
    'M2 17Q6 9 15 6Q19 1 32 2L42 6Q46 9 49 12L58 8Q56 16 58 25L49 20Q45 25 38 26L33 31L29 27Q12 28 6 22L9 19Z',
  seahorse:
    'M19 7L27 6Q29 1 34 2L37 5Q41 8 38 13L43 15Q44 20 39 21Q37 25 33 25Q30 28 33 29Q36 29 35 26Q40 27 37 30Q31 33 28 28Q27 24 30 21Q27 16 31 11L27 9L19 9Z',
  eel: 'M2 12Q7 7 14 9Q22 12 28 19Q34 24 41 17Q48 9 58 13Q50 13 45 21Q37 30 27 26Q20 23 15 18Q9 17 4 16L9 14Z',
  jellyfish:
    'M17 14Q18 2 30 2T43 14Q40 16 37 14Q34 16 30 14Q26 16 23 14Q20 16 17 14ZM20 17Q18 23 21 30L23 30Q20 23 22 17ZM27 17Q25 23 28 31L30 31Q28 23 29 17ZM32 17Q34 23 31 30L33 30Q36 23 34 17ZM38 17Q42 22 38 29L40 29Q44 22 40 17Z',
  bear: 'M2 13Q6 8 12 8L15 5L18 8Q26 4 38 6Q51 6 54 15L55 29L47 29L45 21L32 21L30 29L22 29L20 20Q16 19 13 17L5 17Z',
  crocodile:
    'M1 18L16 15L19 12L23 14L27 11L30 14L34 11L37 14L41 12L44 15Q53 15 59 21Q50 19 44 21L46 27L40 27L38 22L26 22L24 27L18 27L18 21L2 21Z',
  pelican:
    'M2 15L18 9Q19 4 24 5Q28 7 25 11Q25 14 29 14Q37 9 50 12L58 14L48 19Q42 24 33 24L32 30L30 30L30 24Q21 22 20 13Q12 22 2 15Z',
  gull: 'M6 15l7-3C22 6 24 1 40 1c-6 4-8 7-9 11 7 1 14 3 24 7-10 3-23 5-32 3-5-1-8-3-10-5z',
}
export const Shape = ({ kind }: { kind: Kind }) => (
  <svg viewBox="0 0 60 32" aria-hidden>
    <path d={paths[kind]} />
  </svg>
)
