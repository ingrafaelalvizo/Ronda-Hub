// Full-screen character editor: a live turntable on the left, every part, color, weapon and power on the right.
import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
} from 'react'
import { Dices, Lock, Paintbrush, Redo2, RotateCcw, Save, Undo2 } from 'lucide-react'
import {
  factions,
  guns,
  powers as powerInfo,
  roles,
  saber,
  type Faction,
  type Power,
  type Role,
  type Tool,
} from './data'
import { blades, colorSlots, partOptions, presetsFor, type ColorSlot, type Look, type PartKey } from './look'
import { isClosed } from './outfit-head'
import { Booth, type Motion, type Shot } from './wardrobe-view'
import {
  fitKit,
  fromHex,
  fromHsv,
  hex,
  label,
  partNames,
  powerFacts,
  randomColors,
  randomLook,
  readSaved,
  sameKit,
  schemes,
  showcase,
  slotNames,
  swatches,
  toHsv,
  writeSaved,
  type Kitted,
} from './wardrobe-state'
import './wardrobe.css'

const tabs = ['Presets', 'Body', 'Head', 'Outfit', 'Gear', 'Colors', 'Weapon', 'Powers'] as const
type Tab = (typeof tabs)[number]
const tabShot: Record<Tab, Shot> = {
  Presets: 'full',
  Body: 'full',
  Head: 'head',
  Outfit: 'full',
  Gear: 'back',
  Colors: 'full',
  Weapon: 'full',
  Powers: 'full',
}
const parts: Partial<Record<Tab, PartKey[]>> = {
  Body: ['species'],
  Head: ['helmet', 'face', 'hair', 'beard'],
  Outfit: ['torso', 'arms', 'legs', 'mark'],
  Gear: ['cape', 'pack', 'belt'],
}
const tileShot: Record<PartKey, Shot> = {
  species: 'head',
  face: 'face',
  hair: 'head',
  beard: 'face',
  helmet: 'head',
  torso: 'chest',
  arms: 'chest',
  legs: 'legs',
  cape: 'back',
  pack: 'back',
  belt: 'waist',
  mark: 'chest',
  hilt: 'tool',
}
const closeUp: Partial<Record<PartKey, Shot>> = {
  cape: 'back',
  pack: 'back',
  belt: 'waist',
  mark: 'chest',
  legs: 'legs',
}
const faceSlots: ColorSlot[] = ['skin', 'hair', 'eyes', 'visor']
// Takes away what would hide the part on its tile.
const bare: Partial<Record<PartKey, Partial<Look>>> = {
  species: { helmet: 'none' },
  face: { helmet: 'none' },
  hair: { helmet: 'none' },
  beard: { helmet: 'none' },
  torso: { cape: 'none' },
  arms: { cape: 'none' },
  legs: { cape: 'none' },
  belt: { cape: 'none' },
  mark: { cape: 'none' },
}
const moves: [Motion, string][] = [
  ['stand', 'Stand'],
  ['ready', 'Ready'],
  ['walk', 'Walk'],
  ['run', 'Run'],
  ['wave', 'Wave'],
  ['dance', 'Dance'],
]
const views: [Shot, string][] = [
  ['full', 'Full'],
  ['head', 'Head'],
  ['back', 'Back'],
]
type Props = {
  role: Role
  faction: Faction
  look: Look
  tool: Tool
  powers: [Power, Power]
  reducedMotion?: boolean
  locked?: boolean
  onChange(v: Kitted): void
}

// Arrow keys move through a set of choices, as in a native radio group.
function Choices({
  name,
  className = '',
  children,
}: {
  name: string
  className?: string
  children: ReactNode
}) {
  const keys = (e: KeyboardEvent<HTMLDivElement>) => {
    const list = [...e.currentTarget.querySelectorAll<HTMLElement>('[role=radio]')],
      i = list.indexOf(document.activeElement as HTMLElement)
    if (i < 0) return
    const wide = list.filter((n) => n.offsetTop === list[0].offsetTop).length,
      to = {
        ArrowRight: i + 1,
        ArrowLeft: i - 1,
        ArrowDown: i + wide,
        ArrowUp: i - wide,
        Home: 0,
        End: list.length - 1,
      }[e.key]
    if (to === undefined) return
    e.preventDefault()
    const next = list[Math.min(list.length - 1, Math.max(0, to))]
    next.focus()
    next.click()
  }
  return (
    <div role="radiogroup" aria-label={name} className={'bw-choices ' + className} onKeyDown={keys}>
      {children}
    </div>
  )
}
function Choice({
  on,
  first,
  className = '',
  children,
  onPick,
  ...rest
}: {
  on: boolean
  first?: boolean
  className?: string
  children: ReactNode
  title?: string
  style?: CSSProperties
  'aria-label'?: string
  onPick(): void
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={on}
      tabIndex={on || first ? 0 : -1}
      className={className}
      onClick={onPick}
      {...rest}
    >
      {children}
    </button>
  )
}
const Picture = ({ id }: { id: string }) => <canvas className="bw-pic" data-pic={id} aria-hidden />
function Slider({
  name,
  value,
  min,
  max,
  text,
  ends,
  onInput,
}: {
  name: string
  value: number
  min: number
  max: number
  text: string
  ends: [string, string]
  onInput(v: number): void
}) {
  return (
    <label className="bw-slider">
      <span>{name}</span>
      <output>{text}</output>
      <input
        type="range"
        min={min}
        max={max}
        step={0.01}
        value={value}
        aria-valuetext={text}
        style={{ '--at': (value - min) / (max - min) } as CSSProperties}
        onChange={(e) => onInput(+e.target.value)}
      />
      <small>{ends[0]}</small>
      <small>{ends[1]}</small>
    </label>
  )
}
const clamp = (v: number) => Math.min(1, Math.max(0, v))
function Picker({
  name,
  value,
  onInput,
}: {
  name: string
  value: number
  onInput(v: number, how: string): void
}) {
  // Hue and saturation survive a trip through black, so they live here and not in the color.
  const [hsv, setHsv] = useState(() => toHsv(value)),
    [text, setText] = useState(hex(value)),
    mine = useRef(value)
  useEffect(() => {
    if (mine.current === value) return
    mine.current = value
    setHsv(toHsv(value))
    setText(hex(value))
  }, [value])
  const put = (h: number, s: number, v: number, how = 'drag') => {
    const n = fromHsv(h, s, v)
    mine.current = n
    setHsv([h, s, v])
    setText(hex(n))
    onInput(n, how)
  }
  const [h, s, v] = hsv
  const drag = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.type === 'pointerdown') e.currentTarget.setPointerCapture(e.pointerId)
    else if (!e.currentTarget.hasPointerCapture(e.pointerId)) return
    const b = e.currentTarget.getBoundingClientRect()
    put(h, clamp((e.clientX - b.left) / b.width), clamp(1 - (e.clientY - b.top) / b.height))
  }
  const keys = (e: KeyboardEvent) => {
    const step = e.shiftKey ? 0.1 : 0.02,
      d = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] }[e.key]
    if (!d) return
    e.preventDefault()
    put(h, clamp(s + d[0]), clamp(v + d[1]))
  }
  return (
    <div className="bw-picker">
      <div
        className="bw-pad"
        role="slider"
        tabIndex={0}
        aria-label={`${name}: saturation and brightness`}
        aria-valuenow={Math.round(s * 100)}
        aria-valuetext={`${Math.round(s * 100)}% saturation, ${Math.round(v * 100)}% brightness`}
        style={{
          background: `linear-gradient(#0000, #000), linear-gradient(90deg, #fff, hsl(${h * 360} 100% 50%))`,
        }}
        onPointerDown={drag}
        onPointerMove={drag}
        onKeyDown={keys}
      >
        <i style={{ left: s * 100 + '%', top: (1 - v) * 100 + '%', background: hex(value) }} />
      </div>
      <input
        className="bw-hue"
        type="range"
        min={0}
        max={0.999}
        step={0.002}
        value={h}
        aria-label={`${name}: hue`}
        onChange={(e) => put(+e.target.value, s, v)}
      />
      <label className="bw-hex">
        <i style={{ background: hex(value) }} />
        <input
          value={text}
          spellCheck={false}
          maxLength={7}
          aria-label={`${name}: color code`}
          onChange={(e) => {
            setText(e.target.value)
            const n = fromHex(e.target.value)
            if (n !== null && e.target.value.replace('#', '').length === 6) put(...toHsv(n), 'code')
          }}
          onBlur={() => setText(hex(value))}
        />
      </label>
    </div>
  )
}
const best = { damage: 82, rate: 12, range: 320, shots: 1 / 0.011 }
function Meter({ name, value, text }: { name: string; value: number; text: string }) {
  return (
    <div className="bw-meter">
      <dt>{name}</dt>
      <dd>
        <i style={{ '--at': Math.max(0.03, Math.min(1, value)) } as CSSProperties} />
        {text}
      </dd>
    </div>
  )
}

export function Wardrobe(p: Props) {
  const now: Kitted = { look: p.look, tool: p.tool, powers: p.powers },
    live = useRef(now),
    force = roles[p.role].tools[0] === 'saber'
  live.current = now
  const [tab, setTab] = useState<Tab>('Presets'),
    [slot, setSlot] = useState<ColorSlot>('primary'),
    [motion, setMotion] = useState<Motion>('stand'),
    [shot, setShot] = useState<Shot>('full'),
    [place, setPlace] = useState(0), // the power slot that the next click fills
    [saved, setSaved] = useState(readSaved),
    [note, setNote] = useState(''),
    [failed, setFailed] = useState(false),
    [, redraw] = useState(0)
  const canvas = useRef<HTMLCanvasElement>(null),
    panel = useRef<HTMLDivElement>(null),
    booth = useRef<Booth>(undefined),
    drawn = useRef(new WeakMap<HTMLCanvasElement, string>()),
    past = useRef<Kitted[]>([]),
    future = useRef<Kitted[]>([]),
    last = useRef({ tag: '', at: 0 })
  const ink = factions[p.faction].ink

  // Drags and sliders with the same tag count as one step.
  const commit = (v: Partial<Kitted>, tag = '') => {
    const next = { ...live.current, ...v },
      t = performance.now()
    if (sameKit(next, live.current)) return
    if (!tag || tag !== last.current.tag || t - last.current.at > 900)
      past.current = [...past.current.slice(-59), live.current]
    last.current = { tag, at: t }
    future.current = []
    setNote('')
    p.onChange(next)
  }
  const step = (from: typeof past, to: typeof past) => {
    const v = from.current.pop()
    if (!v) return
    to.current.push(live.current)
    last.current.tag = ''
    p.onChange(fitKit(v, p.role, p.faction))
    redraw((n) => n + 1)
  }
  const wear = (v: Partial<Look>, tag?: string) => commit({ look: { ...live.current.look, ...v } }, tag),
    paint = (k: ColorSlot, n: number, tag?: string) =>
      wear({ colors: { ...live.current.look.colors, [k]: n } }, tag)

  useLayoutEffect(() => {
    try {
      booth.current = new Booth(canvas.current!, live.current.look, live.current.tool, ink)
    } catch {
      setFailed(true)
      return
    }
    drawn.current = new WeakMap()
    return () => {
      booth.current?.dispose()
      booth.current = undefined
    }
  }, [ink])
  useEffect(() => booth.current?.set(p.look, p.tool), [p.look, p.tool, ink])
  useEffect(() => {
    const b = booth.current
    if (!b) return
    b.still = !!p.reducedMotion
    b.motion = motion
    b.show(shot, tab === 'Weapon' || (tab === 'Powers' && force))
  }, [p.reducedMotion, motion, shot, tab, force, ink])
  useEffect(
    () => booth.current?.perform(tab === 'Powers' ? showcase[p.powers[place]] : 'none'),
    [tab, place, p.powers, ink],
  )

  // Pictures on the tiles. Only those that would change are drawn again.
  const tiles = useMemo(() => {
    const out = new Map<string, { look: Look; tool: Tool | null; shot: Shot }>()
    if (tab === 'Presets') {
      for (const o of presetsFor(p.role))
        out.set('preset-' + o.id, { look: o.look, tool: null, shot: 'card' })
      saved.forEach(
        (s, i) =>
          s && out.set('saved-' + i, { look: fitKit(s, p.role, p.faction).look, tool: null, shot: 'card' }),
      )
    }
    for (const k of parts[tab] ?? [])
      for (const o of partOptions(k))
        out.set(k + '-' + o, { look: { ...p.look, ...bare[k], [k]: o }, tool: null, shot: tileShot[k] })
    if (tab === 'Weapon') {
      if (force)
        for (const o of partOptions('hilt'))
          out.set('hilt-' + o, { look: { ...p.look, hilt: o as Look['hilt'] }, tool: 'saber', shot: 'tool' })
      else for (const t of roles[p.role].tools) out.set('tool-' + t, { look: p.look, tool: t, shot: 'tool' })
    }
    return out
  }, [tab, p.look, p.role, p.faction, saved, force])
  const seen = useRef<Tab>(undefined)
  useEffect(() => {
    const quick = seen.current !== tab
    seen.current = tab
    const go = () => {
      const jobs = [...(panel.current?.querySelectorAll<HTMLCanvasElement>('[data-pic]') ?? [])].flatMap(
        (into) => {
          const t = tiles.get(into.dataset.pic!)
          if (!t) return []
          const key = JSON.stringify(t)
          if (drawn.current.get(into) === key) return []
          return [{ into, ...t, done: () => drawn.current.set(into, key) }]
        },
      )
      booth.current?.request(jobs)
    }
    const id = setTimeout(go, quick ? 0 : 220)
    return () => clearTimeout(id)
  }, [tiles, tab, ink])

  useEffect(() => {
    if (!note) return
    const id = setTimeout(() => setNote(''), 4000)
    return () => clearTimeout(id)
  }, [note])
  const open = (t: Tab) => {
    setTab(t)
    setShot(t === 'Colors' && faceSlots.includes(slot) ? 'head' : tabShot[t])
    if (t === 'Powers' || t === 'Weapon') setMotion('stand')
    panel.current?.scrollTo(0, 0)
  }
  const keys = (e: KeyboardEvent) => {
    if (!(e.ctrlKey || e.metaKey) || (e.target as HTMLElement).matches('.bw-hex input')) return
    const k = e.key.toLowerCase()
    if (k !== 'z' && k !== 'y') return
    e.preventDefault()
    e.stopPropagation()
    if (k === 'y' || e.shiftKey) step(future, past)
    else step(past, future)
  }
  const tabKeys = (e: KeyboardEvent<HTMLDivElement>) => {
    const i = tabs.indexOf(tab),
      to = {
        ArrowDown: i + 1,
        ArrowRight: i + 1,
        ArrowUp: i - 1,
        ArrowLeft: i - 1,
        Home: 0,
        End: tabs.length - 1,
      }[e.key]
    if (to === undefined) return
    e.preventDefault()
    const n = (to + tabs.length) % tabs.length
    open(tabs[n])
    ;(e.currentTarget.children[n] as HTMLElement).focus()
  }
  const pull = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.type === 'pointerdown') e.currentTarget.setPointerCapture(e.pointerId)
    else if (e.currentTarget.hasPointerCapture(e.pointerId)) booth.current?.spin(e.movementX * 0.011)
  }
  useEffect(() => {
    const el = canvas.current!,
      wheel = (e: WheelEvent) => {
        e.preventDefault()
        booth.current?.dolly(Math.exp(-e.deltaY * 0.0012))
      }
    el.addEventListener('wheel', wheel, { passive: false })
    return () => el.removeEventListener('wheel', wheel)
  }, [])

  const store = (i: number, v: Kitted | null) => {
    const next = saved.map((s, n) => (n === i ? v : s))
    setSaved(next)
    setNote(
      writeSaved(next)
        ? v
          ? `Saved in slot ${i + 1}.`
          : `Slot ${i + 1} is empty.`
        : 'This browser blocks storage, so the outfit lasts only until you close the page.',
    )
  }
  const section = (k: PartKey) => {
    const options = partOptions(k),
      hidden = (k === 'hair' || k === 'beard' || k === 'face') && isClosed(p.look)
    return (
      <section key={k}>
        <h3>{partNames[k]}</h3>
        {hidden && (
          <p className="bw-hint">
            Hidden while {label(p.look.helmet).toLowerCase()} headgear covers the face.
          </p>
        )}
        <Choices name={partNames[k]} className="bw-tiles">
          {options.map((o) => (
            <Choice
              key={o}
              on={p.look[k] === o}
              className="bw-tile"
              onPick={() => {
                wear({ [k]: o } as Partial<Look>)
                setShot(closeUp[k] ?? tabShot[tab])
              }}
            >
              <Picture id={k + '-' + o} />
              <span>{label(o)}</span>
            </Choice>
          ))}
        </Choices>
      </section>
    )
  }
  const pane: Record<Tab, () => ReactNode> = {
    Presets: () => (
      <>
        <section>
          <h3>Starting points</h3>
          <p className="bw-hint">Pick one, then change anything.</p>
          <Choices name="Starting points" className="bw-tiles is-tall">
            {presetsFor(p.role).map((o, i) => {
              const v = fitKit({ ...now, look: o.look }, p.role, p.faction)
              return (
                <Choice
                  key={o.id}
                  first={!i}
                  on={sameKit({ ...v, tool: p.tool, powers: p.powers }, now)}
                  className="bw-tile"
                  onPick={() => commit({ look: v.look })}
                >
                  <Picture id={'preset-' + o.id} />
                  <span>{o.name}</span>
                </Choice>
              )
            })}
          </Choices>
        </section>
        <section>
          <h3>Your outfits</h3>
          <div className="bw-slots">
            {saved.map((s, i) => (
              <div key={i} className="bw-slot" data-full={!!s || undefined}>
                {s ? (
                  <button
                    type="button"
                    className="bw-tile"
                    aria-label={`Wear outfit ${i + 1}`}
                    onClick={() => commit(fitKit(s, p.role, p.faction, now))}
                  >
                    <Picture id={'saved-' + i} />
                    <span>Wear</span>
                  </button>
                ) : (
                  <div className="bw-empty">Empty</div>
                )}
                <button
                  type="button"
                  className="bw-btn"
                  aria-label={`${s ? 'Replace' : 'Save'} outfit ${i + 1}`}
                  onClick={() => store(i, structuredClone(now))}
                >
                  <Save size={14} />
                  {s ? 'Replace' : 'Save'}
                </button>
              </div>
            ))}
          </div>
        </section>
      </>
    ),
    Body: () => (
      <>
        <section>
          <h3>Shape</h3>
          <Slider
            name="Height"
            value={p.look.height}
            min={0.85}
            max={1.15}
            text={`${Math.round(p.look.height * 100)}%`}
            ends={['Short', 'Tall']}
            onInput={(height) => wear({ height }, 'height')}
          />
          <Slider
            name="Build"
            value={p.look.build}
            min={0}
            max={1}
            text={`${Math.round(p.look.build * 100)}%`}
            ends={['Slim', 'Heavy']}
            onInput={(build) => wear({ build }, 'build')}
          />
          <Slider
            name="Wear"
            value={p.look.wear}
            min={0}
            max={1}
            text={`${Math.round(p.look.wear * 100)}%`}
            ends={['Factory new', 'Battered']}
            onInput={(w) => wear({ wear: w }, 'wear')}
          />
        </section>
        {section('species')}
      </>
    ),
    Head: () => <>{parts.Head!.map(section)}</>,
    Outfit: () => <>{parts.Outfit!.map(section)}</>,
    Gear: () => <>{parts.Gear!.map(section)}</>,
    Colors: () => (
      <>
        <section>
          <Choices name="What to paint" className="bw-paints">
            {colorSlots.map((k) => (
              <Choice
                key={k}
                on={slot === k}
                onPick={() => {
                  setSlot(k)
                  setShot(faceSlots.includes(k) ? 'head' : k === 'cape' ? 'back' : 'full')
                }}
              >
                <i style={{ background: hex(p.look.colors[k]) }} />
                <span>{slotNames[k][0]}</span>
              </Choice>
            ))}
          </Choices>
        </section>
        <section>
          <h3>{slotNames[slot][0]}</h3>
          <p className="bw-hint">{slotNames[slot][1]}</p>
          <Picker
            key={slot}
            name={slotNames[slot][0]}
            value={p.look.colors[slot]}
            onInput={(n, how) => paint(slot, n, how + slot)}
          />
          <Choices name={slotNames[slot][0] + ' swatches'} className="bw-swatches">
            {swatches[slot].map((n, i) => (
              <Choice
                key={n}
                first={!i}
                on={p.look.colors[slot] === n}
                aria-label={hex(n)}
                style={{ background: hex(n) }}
                onPick={() => paint(slot, n)}
              >
                {null}
              </Choice>
            ))}
          </Choices>
        </section>
        <section>
          <h3>Color sets</h3>
          <p className="bw-hint">Repaints the outfit and leaves skin, hair and eyes alone.</p>
          <div className="bw-schemes">
            {schemes.map((s) => (
              <button
                key={s.name}
                type="button"
                onClick={() => wear({ colors: { ...p.look.colors, ...s.colors } })}
              >
                <i>
                  {(['primary', 'secondary', 'accent', 'cape'] as const).map((k) => (
                    <b key={k} style={{ background: hex(s.colors[k]!) }} />
                  ))}
                </i>
                {s.name}
              </button>
            ))}
          </div>
        </section>
      </>
    ),
    Weapon: () =>
      force ? (
        <>
          <section>
            <h3>Blade</h3>
            <p className="bw-hint">{factions[p.faction].name} blades come in these colors.</p>
            <Choices name="Blade color" className="bw-blades">
              {blades[p.faction].map((b) => (
                <Choice
                  key={b.color}
                  on={p.look.blade === b.color}
                  style={{ '--blade': hex(b.color) } as CSSProperties}
                  onPick={() => wear({ blade: b.color })}
                >
                  <i />
                  <span>{b.name}</span>
                </Choice>
              ))}
            </Choices>
          </section>
          <section>
            <h3>Hilt</h3>
            <Choices name="Hilt" className="bw-tiles is-wide">
              {partOptions('hilt').map((o) => (
                <Choice
                  key={o}
                  on={p.look.hilt === o}
                  className="bw-tile"
                  onPick={() => wear({ hilt: o as Look['hilt'] })}
                >
                  <Picture id={'hilt-' + o} />
                  <span>{label(o)}</span>
                </Choice>
              ))}
            </Choices>
            <p className="bw-hint">
              Every hilt cuts for {saber.damage} and reaches {saber.reach} m. Choose by looks.
            </p>
          </section>
        </>
      ) : (
        <section>
          <h3>Weapon</h3>
          <Choices name="Weapon" className="bw-tools">
            {roles[p.role].tools.map((t) => {
              const g = guns[t as Exclude<Tool, 'saber'>]
              return (
                <Choice key={t} on={p.tool === t} onPick={() => commit({ tool: t })}>
                  <Picture id={'tool-' + t} />
                  <strong>{g.name}</strong>
                  <dl>
                    <Meter
                      name="Damage"
                      value={(g.damage * g.pellets) / best.damage}
                      text={g.pellets > 1 ? `${g.damage} × ${g.pellets}` : String(g.damage)}
                    />
                    <Meter name="Fire rate" value={g.rate / best.rate} text={g.rate + ' /s'} />
                    <Meter name="Range" value={g.range / best.range} text={g.range + ' m'} />
                    <Meter
                      name="Shots to overheat"
                      value={Math.sqrt(1 / g.heat / best.shots)}
                      text={String(Math.round(1 / g.heat))}
                    />
                  </dl>
                </Choice>
              )
            })}
          </Choices>
        </section>
      ),
    Powers: () => {
      const pool = roles[p.role].powers,
        fixed = pool.length <= 2
      return (
        <section>
          <h3>Powers</h3>
          <p className="bw-hint">
            {fixed
              ? 'You always carry both. Select one to see it.'
              : 'You carry two. Select a slot, then the power that goes in it.'}
          </p>
          {!fixed && (
            <Choices name="Power slot" className="bw-pair">
              {p.powers.map((o, i) => (
                <Choice key={i} on={place === i} onPick={() => setPlace(i)}>
                  <small>Slot {i + 1}</small>
                  <span>{powerInfo[o].name}</span>
                </Choice>
              ))}
            </Choices>
          )}
          <Choices name="Powers" className="bw-powers">
            {pool.map((o, i) => {
              const at = p.powers.indexOf(o)
              return (
                <Choice
                  key={o}
                  first={!i}
                  on={at === place}
                  onPick={() => {
                    if (fixed) return setPlace(Math.max(0, at))
                    if (at === place) return
                    const next = [...p.powers] as [Power, Power]
                    if (at >= 0) next[at] = next[place]
                    next[place] = o
                    commit({ powers: next })
                  }}
                >
                  <strong>{powerInfo[o].name}</strong>
                  {!fixed && at >= 0 && <em>Slot {at + 1}</em>}
                  <p>{powerInfo[o].text}</p>
                  <small>
                    {powerFacts(o)
                      .map(([a, b]) => `${a} ${b}`)
                      .join('  ·  ')}
                  </small>
                </Choice>
              )
            })}
          </Choices>
        </section>
      )
    },
  }
  return (
    <div className="bw" style={{ '--ink': ink } as CSSProperties} onKeyDown={keys}>
      <header className="bw-head">
        <h2>{roles[p.role].name}</h2>
        <p>{factions[p.faction].name}</p>
        {p.locked && (
          <p className="bw-lock">
            <Lock size={13} /> Your role is fixed until this match ends
          </p>
        )}
        <div className="bw-actions">
          <button
            type="button"
            className="bw-btn"
            disabled={!past.current.length}
            title="Undo (Ctrl+Z)"
            aria-label="Undo"
            onClick={() => step(past, future)}
          >
            <Undo2 size={16} />
          </button>
          <button
            type="button"
            className="bw-btn"
            disabled={!future.current.length}
            title="Redo (Ctrl+Y)"
            aria-label="Redo"
            onClick={() => step(future, past)}
          >
            <Redo2 size={16} />
          </button>
          <button type="button" className="bw-btn" onClick={() => commit({ look: randomColors(p.look) })}>
            <Paintbrush size={16} /> Random colors
          </button>
          <button
            type="button"
            className="bw-btn is-main"
            onClick={() => commit({ look: randomLook(p.role, p.faction) })}
          >
            <Dices size={16} /> Randomize
          </button>
        </div>
      </header>
      <div
        className="bw-tabs"
        role="tablist"
        aria-orientation="vertical"
        aria-label="Wardrobe"
        onKeyDown={tabKeys}
      >
        {tabs.map((t) => (
          <button
            key={t}
            type="button"
            role="tab"
            id={'bw-' + t}
            aria-selected={tab === t}
            aria-controls="bw-panel"
            tabIndex={tab === t ? 0 : -1}
            onClick={() => open(t)}
          >
            {t}
          </button>
        ))}
      </div>
      <div className="bw-stage">
        <canvas
          ref={canvas}
          tabIndex={0}
          role="img"
          aria-label="Your character. Drag or use the arrow keys to turn it, scroll to zoom."
          onPointerDown={pull}
          onPointerMove={pull}
          onKeyDown={(e) => {
            const d = { ArrowLeft: -0.25, ArrowRight: 0.25 }[e.key],
              z = { ArrowUp: 1.15, ArrowDown: 1 / 1.15 }[e.key]
            if (d) booth.current?.spin(d)
            if (z) booth.current?.dolly(z)
            if (d || z) e.preventDefault()
          }}
        />
        {failed && (
          <p className="bw-failed">
            The preview needs WebGL, which this browser has turned off. Your choices still count.
          </p>
        )}
        <div className="bw-bar">
          <Choices name="View" className="bw-seg">
            {views.map(([v, text]) => (
              <Choice key={v} first={v === 'full'} on={shot === v} onPick={() => setShot(v)}>
                {text}
              </Choice>
            ))}
          </Choices>
          <button
            type="button"
            className="bw-btn"
            title="Face forward"
            aria-label="Face forward"
            onClick={() => {
              if (booth.current) booth.current.turn = 0
              booth.current?.dolly(1 / booth.current.zoom)
            }}
          >
            <RotateCcw size={15} />
          </button>
          <Choices name="Movement" className="bw-seg">
            {moves.map(([v, text]) => (
              <Choice key={v} on={motion === v} onPick={() => setMotion(v)}>
                {text}
              </Choice>
            ))}
          </Choices>
        </div>
        <p className="bw-note" role="status">
          {note}
        </p>
      </div>
      <div
        ref={panel}
        className="bw-panel"
        id="bw-panel"
        role="tabpanel"
        aria-labelledby={'bw-' + tab}
        key={tab}
      >
        {pane[tab]()}
      </div>
    </div>
  )
}
