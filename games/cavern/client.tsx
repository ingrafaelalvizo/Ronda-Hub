import { useEffect, useMemo, useReducer, useRef, useState } from 'react'
import {
  BatteryCharging,
  Bomb,
  BriefcaseMedical,
  Cable,
  Candy,
  Cylinder,
  Flame,
  Hand as Fist,
  HeartPulse,
  Pickaxe,
  Skull,
  Slice,
  VenetianMask,
  WandSparkles,
  Wind,
  X,
  Zap,
} from 'lucide-react'
import type { GameProps } from '../../packages/game-sdk'
import { clamp } from '../common/net'
import { Stage } from '../common/stage'
import { Btn, Coach, Feed, Hud, Key, useFeed } from '../common/ui'
import {
  biomes,
  findIds,
  finds,
  items,
  itemIds,
  limits,
  minerals,
  mineralIds,
  type Find,
  type Hand,
  type Item,
  type Mineral,
} from './data'
import { Live } from './live'
import { suits } from './models'
import { build } from './scene'
import { sculptures } from './sculpted'
import type { View } from './sim'
import './style.css'

const icons: Record<string, typeof Fist> = {
  hands: Fist,
  pick: Pickaxe,
  knife: Slice,
  rope: Cable,
  flare: Flame,
  glow: WandSparkles,
  medkit: BriefcaseMedical,
  dynamite: Bomb,
  battery: BatteryCharging,
  mask: VenetianMask,
  filter: Wind,
  tank: Cylinder,
  ration: Candy,
}
const color = (i: number) => '#' + suits[i % suits.length].toString(16).padStart(6, '0')
const money = (n: number) => '$' + n.toLocaleString('en-US')
type Note = { id: number; f: Find; v: number; by?: string }

export default function Hollowdeep(p: GameProps) {
  const v = p.state as View,
    me = v?.me,
    live = useMemo(() => new Live(), [p.matchId]),
    scene = useMemo(() => build(live), [live])
  const [models, setModels] = useState<'wait' | 'ok' | 'fail'>('wait')
  useEffect(() => {
    if (models !== 'wait') return
    let on = true
    sculptures().then(
      () => on && setModels('ok'),
      () => on && setModels('fail'),
    )
    return () => void (on = false)
  }, [models])
  const [, redraw] = useReducer((n: number) => n + 1, 0)
  const [feed, push] = useFeed(4.5, 4)
  const [says, say] = useFeed(4.2, 2)
  const [note, setNote] = useState<Note>(),
    [page, setPage] = useState<string>(),
    [asking, ask] = useState(false),
    [shake, setShake] = useState(false)
  const count = useRef(0),
    tested = useRef(false),
    mined = useRef(false),
    queue = useRef<Note[]>([])
  useEffect(() => live.on(redraw), [live])
  useEffect(
    () =>
      p.subscribe((e) => {
        if (e.type === 'say') {
          say(e.text, e.tone)
          if (/test|works|holds|sound|fixed|slip|dud|leak|loose|jam/i.test(e.text)) tested.current = true
        } else if (e.type === 'find') {
          queue.current.push({ id: ++count.current, f: e.f, v: e.v, by: e.by })
          setNote((n) => n ?? queue.current.shift())
        } else if (e.type === 'got') {
          mined.current = true
          const name = e.m === 'relic' ? 'Relic' : minerals[e.m as Mineral].name
          push(e.v ? `${name} ${money(e.v)}` : `${name} picked up`, 'good')
        } else if (e.type === 'found')
          push(
            `${items[e.k as Item].name}${e.n > 1 ? ' ×' + e.n : ''}${items[e.k as Item].gear ? '. Not tested' : ''}`,
            'info',
          )
        else if (e.type === 'page') setPage(e.text)
        else if (e.type === 'down' && e.who !== p.me.id) push(`${e.name} is down!`, 'bad')
        else if ((e.type === 'dead' && e.who !== p.me.id) || e.type === 'lost')
          push(`${e.name} is gone. ${e.cause}`, 'bad')
        else if (e.type === 'saved')
          push(e.who === p.me.id ? `Saved by ${e.by}` : `${e.name} is back on their feet`, 'good')
        else if (e.type === 'groan') push('The rock above you groans', 'bad')
        else if (e.type === 'sealed') push('The way back fell in. Only down is left', 'bad')
        else if (e.type === 'rumble') {
          setShake(true)
          window.setTimeout(() => setShake(false), 7000)
        }
      }),
    [p.subscribe],
  )
  useEffect(() => {
    if (!note) return
    const id = window.setTimeout(() => setNote(queue.current.shift()), queue.current.length ? 2600 : 4600)
    return () => window.clearTimeout(id)
  }, [note])
  useEffect(() => {
    if (!page) return
    const id = window.setTimeout(() => setPage(undefined), 9000)
    return () => window.clearTimeout(id)
  }, [page])
  const up = me?.st === 'up'
  useEffect(() => {
    if (!up && live.pack) {
      live.pack = false
      live.tell()
    }
    if (!up) ask(false)
  }, [up, live])
  useEffect(() => {
    live.menu = asking
  }, [asking, live])
  const t = live.target,
    act = me?.act
  const depth = me ? Math.max(0, Math.round(-me.b.y)) : 0
  const friends = v.a ?? []
  return (
    <div className={`arc cv ${live.pack ? 'is-pack' : ''}`}>
      {models === 'ok' && <Stage p={p} build={scene} />}
      {models === 'fail' && (
        <div className="cv-load">
          The cave could not be loaded.
          <Btn onClick={() => setModels('wait')}>Try again</Btn>
        </div>
      )}
      {me && models !== 'fail' && (
        <Hud audio={live.audio} accent="#f4b860" className="cv-hud">
          {!live.ready && <div className="cv-load">Feeling for the walls…</div>}
          <Depth v={v} depth={depth} />
          {friends.length > 0 && <Team v={v} meY={me.b.y} />}
          <div className="cv-haul">
            <b>{money(v.worth!)}</b>
            <span>
              {v.found!.length} of {findIds.length} finds
            </span>
          </div>
          <div className="cv-feed">
            <Feed list={feed} />
          </div>
          {me.st === 'up' && !live.pack && (
            <>
              <i className={'cv-dot' + (t ? ' is-on' : '')} />
              {act && act.k !== 'helped' ? (
                <Work k={act.k} part={act.p} photo={t?.kind === 'sight' && t.photo} />
              ) : (
                t && (
                  <div className="cv-target">
                    {t.kind === 'ore' ? (
                      <>
                        <Key>LMB</Key>
                        <span>{live.hand === 'pick' ? t.text : `${t.text}. Take the pickaxe`}</span>
                      </>
                    ) : (
                      <>
                        {t.kind === 'bridge' ? null : t.kind === 'rope' && !t.time ? null : <Key>E</Key>}
                        <span>{t.text}</span>
                      </>
                    )}
                    {'test' in t && t.test && (
                      <em>
                        <Key>T</Key> {t.kind === 'bridge' ? 'Test the planks' : 'Test the rope'}
                      </em>
                    )}
                  </div>
                )
              )}
              <Belt v={v} live={live} />
              <Vitals v={v} />
              <Lines v={v} live={live} shake={shake} />
            </>
          )}
          <div className="cv-says">
            <Feed list={says} />
          </div>
          {me.st === 'up' && !live.pack && live.ready && (
            <div className="cv-coach">
              <Coach
                id="cavern"
                steps={[
                  {
                    text: 'Hold T to test the tool in your hand. Untested gear fails when you need it most',
                    keys: 'T',
                    done: tested.current,
                  },
                  {
                    text: 'Something shines in the wall. Hold left click to mine it',
                    keys: 'LMB',
                    done: mined.current,
                  },
                  { text: 'Dust drifts towards the way down. Follow it and go deeper', done: depth > 22 },
                  {
                    text: 'Shafts need a rope. Look at the orange ring on the edge and hold E',
                    keys: 'E',
                    done: v.ropes!.some((r) => r[2]) || depth > 60,
                  },
                  {
                    text: 'Open your pack. Choose the five tools on your belt there',
                    keys: 'Tab',
                    done: live.pack,
                  },
                ]}
              />
            </div>
          )}
          {note && !live.pack && !me.boom && me.st !== 'down' && (
            <div className="cv-find" key={note.id}>
              <small>{note.by && friends.length ? note.by + ' found' : 'Found'}</small>
              <strong>{finds[note.f][0]}</strong>
              <span>{finds[note.f][1]}</span>
              <b>+{money(note.v)}</b>
            </div>
          )}
          {page && (
            <button className="cv-page" onClick={() => setPage(undefined)}>
              {page}
            </button>
          )}
          {me.st === 'down' && <Down v={v} />}
          {me.st === 'dead' && !v.end && <Gone v={v} p={p} live={live} />}
          {live.pack && <Pack v={v} live={live} end={() => ask(true)} />}
          {asking && (
            <div className="cv-shade">
              <div className="cv-ask" role="dialog" aria-modal="true" aria-label="End the trip">
                <h2>End the trip here?</h2>
                <p>
                  You light a stick of dynamite and hold on to it.{' '}
                  {friends.some((f) => f.st !== 'dead')
                    ? 'Friends close to you will feel it too. They can go on without you.'
                    : `Your record stays at ${me.deep} m.`}
                </p>
                <footer>
                  <Btn
                    onClick={() => {
                      ask(false)
                      live.pack = false
                      live.tell()
                      live.lock()
                    }}
                  >
                    Keep going
                  </Btn>
                  <Btn
                    tone="danger"
                    icon={<Bomb />}
                    onClick={() => {
                      p.send({ type: 'end' })
                      ask(false)
                      live.pack = false
                      live.tell()
                      live.lock()
                    }}
                  >
                    Light it
                  </Btn>
                </footer>
              </div>
            </div>
          )}
          {v.end && <End v={v} me={p.me.id} live={live} />}
          {up && live.ready && !live.locked && !live.pack && !asking && !p.paused && !v.end && !t && (
            <div className="cv-click">Click to look around</div>
          )}
        </Hud>
      )}
    </div>
  )
}

// A ruler down the side. Every caver is a mark on it.
function Depth({ v, depth }: { v: View; depth: number }) {
  const deep = Math.round(v.deep!),
    floor = Math.max(60, Math.ceil((Math.max(deep, v.best!) + 25) / 50) * 50)
  const at = (m: number) => `${clamp(m / floor, 0, 1) * 100}%`
  return (
    <div className="cv-depth">
      <div className="cv-metres">
        <strong>{depth}</strong>
        <span>m deep</span>
      </div>
      <div className="cv-rule" aria-hidden="true">
        <u style={{ height: at(deep) }} />
        {v.best! > 0 && (
          <i className="is-best" style={{ top: at(v.best!) }}>
            <span>record {v.best}</span>
          </i>
        )}
        {v
          .a!.filter((o) => o.st !== 'dead')
          .map((o) => (
            <i key={o.id} style={{ top: at(-o.y), background: color(o.i) }} />
          ))}
        <i className="is-me" style={{ top: at(depth) }} />
      </div>
      {deep > v.best! && v.best! > 0 && <em>New record</em>}
    </div>
  )
}
function Team({ v, meY }: { v: View; meY: number }) {
  return (
    <div className="cv-team">
      {v.a!.map((o) => {
        const d = Math.round(o.y - meY)
        return (
          <div key={o.id} className={'is-' + o.st}>
            <i style={{ background: color(o.i) }} />
            <b>{o.name}</b>
            {o.st === 'dead' ? (
              <Skull />
            ) : o.st === 'down' ? (
              <em>{o.left} s</em>
            ) : (
              <span>{Math.abs(d) < 3 ? 'level' : d > 0 ? `${d} m up` : `${-d} m down`}</span>
            )}
            {o.st === 'up' && <u style={{ width: `${o.hp}%` }} />}
          </div>
        )
      })}
    </div>
  )
}
function Vitals({ v }: { v: View }) {
  const me = v.me!,
    air = me.mask ? 1 : me.air,
    mask = me.bag.find((s) => s.k === 'mask')
  const row = (k: string, Icon: typeof Fist, part: number, text: string, bad = part < 0.3) => (
    <div
      className={'cv-vital is-' + k + (bad ? ' is-bad' : '')}
      aria-label={`${text} ${Math.round(part * 100)}%`}
    >
      <Icon />
      <i>
        <u style={{ width: `${clamp(part, 0, 1) * 100}%` }} />
      </i>
      {bad && <span>{text}</span>}
    </div>
  )
  return (
    <div className="cv-vitals">
      {row('hp', HeartPulse, me.hp / 100, 'Health')}
      {row('energy', Zap, me.b.energy, 'Tired', me.b.energy < 0.15)}
      {me.breath < limits.breath - 0.5 && row('breath', Wind, me.breath / limits.breath, 'Hold your breath')}
      {air < 0.72 &&
        me.breath >= limits.breath - 0.5 &&
        row('air', Wind, air, 'Bad air. Wear a mask with X', air < 0.62)}
      {me.mask &&
        row('mask', Wind, (mask?.left ?? 0) / limits.filter, 'Filter almost gone', (mask?.left ?? 0) < 40)}
      {me.dark && (
        <div className="cv-vital is-lamp is-bad">
          <BatteryCharging />
          <span>
            <Key>R</Key>{' '}
            {me.bag.some((s) => s.k === 'battery') ? 'Change the lamp battery' : 'No battery left'}
          </span>
        </div>
      )}
      {me.kg > limits.carry && (
        <div className="cv-vital is-bad">
          <BriefcaseMedical />
          <span>Too heavy, {me.kg} kg</span>
        </div>
      )}
    </div>
  )
}
// Five places on the belt. The caver decides what hangs there.
function Belt({ v, live }: { v: View; live: Live }) {
  const me = v.me!
  return (
    <div className="cv-belt">
      {live.belt.map((k, i) => {
        const Icon = k && icons[k],
          s = k && me.bag.find((o) => o.k === k),
          flag = s && items[s.k].gear ? (!s.ok ? 'is-new' : s.bad ? 'is-broken' : '') : ''
        return (
          <div
            key={i}
            className={(k && live.hand === k ? 'is-on ' : '') + (s ? '' : 'is-none ') + flag}
            title={k ? items[k].name : 'Empty'}
          >
            <kbd>{i + 1}</kbd>
            {Icon && <Icon />}
            {s && s.n > 1 && <b>{s.n}</b>}
            {flag && <em>{flag === 'is-new' ? '?' : '!'}</em>}
          </div>
        )
      })}
      <span>{live.hand === 'hands' ? 'Empty hands' : items[live.hand].name}</span>
    </div>
  )
}
const works: Record<string, string> = {
  test: 'Testing',
  check: 'Testing',
  heal: 'Bandaging',
  battery: 'Changing the battery',
  friend: 'Helping',
  rope: 'Tying the rope',
  pull: 'Pulling the rope',
  skeleton: 'Moving bones',
  loot: 'Taking',
  page: 'Reading',
  relic: 'Taking',
  sight: 'Looking closer',
  thing: 'Taking',
  self: 'Patching yourself up',
}
function Work({ k, part, photo }: { k: string; part: number; photo?: boolean }) {
  return (
    <div className="cv-work">
      <svg viewBox="0 0 44 44">
        <circle cx="22" cy="22" r="18" />
        <circle cx="22" cy="22" r="18" strokeDasharray={`${part * 113} 113`} />
      </svg>
      <span>
        {k === 'sight'
          ? photo
            ? 'Holding still for the picture'
            : 'Brushing it clean'
          : (works[k] ?? 'Working')}
      </span>
    </div>
  )
}
// Short warnings, most urgent first.
function Lines({ v, live, shake }: { v: View; live: Live; shake: boolean }) {
  const me = v.me!
  const s = me.bag.find((o) => o.k === live.hand)
  let text: React.ReactNode,
    tone = ''
  const busy = me.act && me.act.k !== 'helped'
  if (me.boom) [text, tone] = [`${Math.ceil(me.boom)}`, 'is-boom']
  else if (shake)
    [text, tone] = [
      <>
        <Key>C</Key> The ground moves. Get low and hold on
      </>,
      'is-bad',
    ]
  else if (performance.now() - live.ice.at < 4200)
    [text, tone] = [
      live.ice.k > 0.62 ? (
        <>
          <Key>C</Key> It is about to break! Lie flat and crawl off
        </>
      ) : live.ice.k > 0.3 ? (
        <>
          <Key>C</Key> The ice is cracking. Get low, one at a time
        </>
      ) : (
        'The ice cracks under you'
      ),
      'is-bad',
    ]
  else if (v.swarms!.length && me.b.h < 1.1)
    [text, tone] = [
      <>
        <Key>Shift</Key> They are everywhere. Hurry through, or go back
      </>,
      'is-bad',
    ]
  else if (me.b.on)
    text = (
      <>
        <Key>W</Key> up <Key>S</Key> down <Key>Shift</Key> slide <Key>Space</Key> let go
      </>
    )
  else if (me.b.swim)
    text = (
      <>
        <Key>Space</Key> up <Key>C</Key> dive. Look where you want to swim
      </>
    )
  else if (busy) text = null
  else if (s && items[s.k].gear && !s.ok && localStorage.getItem('ronda-coach-cavern'))
    text = (
      <>
        <Key>T</Key> hold to test your {items[s.k].name.toLowerCase()}
      </>
    )
  else if (s && s.bad)
    [text, tone] = [
      <>
        <Key>T</Key> hold to repair. {items[s.k].gear}
      </>,
      'is-bad',
    ]
  else if (live.hand === 'medkit' && me.hp < 100)
    text = (
      <>
        <Key>LMB</Key> hold to bandage yourself
      </>
    )
  return text ? <div className={'cv-line ' + tone}>{text}</div> : null
}
function Down({ v }: { v: View }) {
  const me = v.me!,
    kit = me.bag.some((s) => s.k === 'medkit'),
    near = v.a!.filter((o) => o.st === 'up')
  return (
    <div className="cv-down">
      <small>You are down. {me.cause}</small>
      <strong>{Math.ceil(me.left)}</strong>
      {me.act?.k === 'helped' || me.act?.k === 'self' ? (
        <i>
          <u style={{ width: `${me.act.p * 100}%` }} />
        </i>
      ) : null}
      <p>
        {me.act?.k === 'helped' ? (
          'Someone is helping you'
        ) : kit ? (
          <>
            <Key>E</Key> Hold to use your first aid kit
          </>
        ) : near.length ? (
          'Shout with V. A friend has to reach you'
        ) : (
          'Nobody is coming'
        )}
      </p>
    </div>
  )
}
function Gone({ v, p, live }: { v: View; p: GameProps; live: Live }) {
  const o = v.a!.find((f) => f.id === v.me!.watch && f.st !== 'dead')
  return (
    <div className="cv-gone">
      <small>
        {v.me!.cause} at {v.me!.deep} m
      </small>
      {o ? (
        <p>
          With <b style={{ color: color(o.i) }}>{o.name}</b>
          {v.a!.filter((f) => f.st !== 'dead').length > 1 && (
            <>
              <Key>LMB</Key> next
            </>
          )}
        </p>
      ) : (
        <p>The cave goes quiet</p>
      )}
      {p.options.death === 'camp' && o && <small>You return when your friends reach a camp</small>}
      <span hidden>{live.follow}</span>
    </div>
  )
}

// The pack is a real blanket in the scene. These buttons float over its items.
function Pack({ v, live, end }: { v: View; live: Live; end: () => void }) {
  const me = v.me!,
    box = useRef<HTMLDivElement>(null),
    [pick, set] = useState<string>(''),
    [drag, setDrag] = useState<{ k: Item; x: number; y: number; on: boolean }>()
  // Drag something from the blanket to the belt
  const pulled = !!drag,
    held = useRef(drag)
  held.current = drag
  useEffect(() => {
    if (!pulled) return
    const move = (e: PointerEvent) =>
        setDrag(
          (d) =>
            d && {
              ...d,
              x: e.clientX,
              y: e.clientY,
              on: d.on || Math.hypot(e.clientX - d.x, e.clientY - d.y) > 8,
            },
        ),
      drop = (e: PointerEvent) => {
        const to = document
          .elementsFromPoint(e.clientX, e.clientY)
          .map((o) => o.closest<HTMLElement>('[data-slot]'))
          .find(Boolean)
        if (held.current?.on && to) live.hang(held.current.k, +to.dataset.slot!)
        setDrag(undefined)
      }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', drop)
    window.addEventListener('pointercancel', drop)
    return () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', drop)
      window.removeEventListener('pointercancel', drop)
    }
  }, [pulled, live])
  const Ghost = drag?.on && icons[drag.k]
  useEffect(() => {
    let id = 0
    const place = () => {
      for (const el of box.current?.children ?? []) {
        const s = live.spots.get((el as HTMLElement).dataset.key!)
        if (s) (el as HTMLElement).style.transform = `translate(${s.x}px, ${s.y}px) translate(-50%, -50%)`
      }
      id = requestAnimationFrame(place)
    }
    place()
    return () => cancelAnimationFrame(id)
  }, [live])
  const list = [
    ...itemIds.flatMap((k) =>
      me.bag
        .filter((s) => s.k === k)
        .map((s) => ({
          key: k as string,
          n: s.n,
          flag: items[k].gear ? (!s.ok ? '?' : s.bad ? '!' : '') : '',
        })),
    ),
    ...mineralIds.filter((m) => me.ore[m]).map((m) => ({ key: m as string, n: me.ore[m]!, flag: '' })),
  ]
  const chosen = list.find((l) => l.key === pick)
  const gear = chosen && (items as Record<string, (typeof items)[Item]>)[chosen.key],
    gem = chosen && (minerals as Record<string, (typeof minerals)[Mineral]>)[chosen.key]
  const s = me.bag.find((o) => o.k === pick)
  const close = () => {
    live.pack = false
    live.tell()
    live.lock()
  }
  const use = (k: string) => {
    if (k === 'mask') live.send({ type: 'mask' })
    else if (k === 'battery') live.send({ type: 'battery' })
    else if (gear?.held) {
      live.hand = k as Hand
      live.send({ type: 'hand', key: k })
      close()
    } else live.send({ type: 'use', key: k })
  }
  return (
    <div className="cv-pack">
      <header>
        <h2>Your pack</h2>
        <span className={me.kg > limits.carry ? 'is-bad' : ''}>
          {me.kg} of {limits.carry} kg
        </span>
      </header>
      <div className="cv-spots" ref={box}>
        {list.map((l) => (
          <button
            key={l.key}
            data-key={l.key}
            className={(pick === l.key ? 'is-on ' : '') + (l.flag ? 'is-flag' : '')}
            aria-label={
              (items as Record<string, { name: string }>)[l.key]?.name ?? minerals[l.key as Mineral].name
            }
            onPointerEnter={() => (live.hover = l.key)}
            onPointerLeave={() => (live.hover = '')}
            onFocus={() => (live.hover = l.key)}
            onClick={() => {
              live.audio?.play('click')
              set(l.key)
            }}
            onDoubleClick={() => use(l.key)}
            onPointerDown={(e) => {
              if (!(l.key in items)) return
              e.currentTarget.releasePointerCapture(e.pointerId)
              setDrag({ k: l.key as Item, x: e.clientX, y: e.clientY, on: false })
            }}
          >
            {l.n > 1 && <b>{l.n}</b>}
            {l.flag && <em>{l.flag}</em>}
          </button>
        ))}
      </div>
      <aside>
        {chosen ? (
          <>
            <h3>
              {gear?.name ?? gem?.name}
              {chosen.n > 1 && <small>×{chosen.n}</small>}
            </h3>
            <p>{gear?.use ?? `Worth ${money(gem!.value)} each, ${gem!.weight} kg`}</p>
            {gear?.gear && (
              <p className={'cv-state ' + (s?.ok ? (s.bad ? 'is-bad' : 'is-good') : 'is-new')}>
                {!s?.ok ? 'Not tested. It may fail' : s.bad ? gear.gear : 'Tested, works'}
              </p>
            )}
            {me.act?.k === 'check' && (
              <i className="cv-bar">
                <u style={{ width: `${me.act.p * 100}%` }} />
              </i>
            )}
            <div>
              {gear && pick !== 'filter' && (
                <Btn tone="primary" onClick={() => use(pick)}>
                  {pick === 'mask'
                    ? me.mask
                      ? 'Take off'
                      : 'Wear'
                    : pick === 'ration'
                      ? 'Eat'
                      : pick === 'battery'
                        ? 'Put in lamp'
                        : gear.held
                          ? 'Hold'
                          : 'Use'}
                </Btn>
              )}
              {pick === 'filter' && (
                <Btn tone="primary" onClick={() => use('filter')}>
                  Put in mask
                </Btn>
              )}
              {gear?.gear && (!s?.ok || s.bad) && (
                <Btn onClick={() => live.send({ type: 'test', key: pick })}>{s?.ok ? 'Repair' : 'Test'}</Btn>
              )}
              <Btn tone="ghost" onClick={() => live.send({ type: 'drop', key: pick })}>
                Drop one
              </Btn>
            </div>
          </>
        ) : (
          <p>
            Pick something from the blanket, or drag it onto your belt. A question mark means nobody tested
            it.
          </p>
        )}
        <h3 className="cv-journal">Journal</h3>
        <ul>
          {findIds
            .filter((f) => v.found!.includes(f))
            .map((f) => (
              <li key={f} title={finds[f][1]}>
                {finds[f][0]} <span>{money(finds[f][2])}</span>
              </li>
            ))}
          <li className="is-dim">{findIds.length - v.found!.length} more to find</li>
        </ul>
      </aside>
      <div className="cv-hang">
        <p>{gear ? `Choose a place for the ${gear.name.toLowerCase()}` : 'On your belt'}</p>
        <div>
          {live.belt.map((k, i) => {
            const Icon = k && icons[k]
            return (
              <span key={i}>
                <button
                  data-slot={i}
                  className={
                    (k && !me.bag.some((o) => o.k === k) ? 'is-none ' : '') +
                    (drag?.on || gear ? 'is-open' : '')
                  }
                  aria-label={`Place ${i + 1}: ${k ? items[k].name : 'empty'}`}
                  onClick={() => {
                    live.audio?.play('click')
                    if (gear && pick !== k) live.hang(pick as Item, i)
                    else if (k) set(k)
                  }}
                >
                  <kbd>{i + 1}</kbd>
                  {Icon && <Icon />}
                </button>
                {k && (
                  <button
                    className="cv-off"
                    aria-label={`Take the ${items[k].name.toLowerCase()} off the belt`}
                    onClick={() => live.unhang(i)}
                  >
                    <X />
                  </button>
                )}
              </span>
            )
          })}
        </div>
      </div>
      {Ghost && (
        <i className="cv-ghost" style={{ left: drag!.x, top: drag!.y }}>
          <Ghost />
        </i>
      )}
      <footer>
        <Btn k="Tab" onClick={close}>
          Close
        </Btn>
        <Btn tone="danger" icon={<Bomb />} onClick={end}>
          End the trip
        </Btn>
      </footer>
    </div>
  )
}
function End({ v, me, live }: { v: View; me: string; live: Live }) {
  useEffect(() => {
    live.over = true
    document.exitPointerLock()
    return () => {
      live.over = false
    }
  }, [live])
  const rows = [...v.end!.all].sort((a, b) => b.points - a.points),
    who = (id: string) =>
      id === me
        ? { name: 'You', i: v.me!.i }
        : (v.a!.find((o) => o.id === id) ?? { name: 'Left the cave', i: 0 })
  return (
    <div className="cv-shade cv-end">
      <div>
        <small>{v.end!.record && v.best! > 0 ? 'New record' : 'The trip is over'}</small>
        <strong>{Math.round(v.deep!)} m</strong>
        <p>
          {money(v.worth!)} and {v.found!.length} {v.found!.length === 1 ? 'find' : 'finds'}.{' '}
          {v.end!.record
            ? v.best
              ? `The old record was ${v.best} m`
              : 'This is the depth to beat'
            : `The record is ${v.best} m`}
        </p>
        <table>
          <tbody>
            {rows.map((r) => {
              const o = who(r.id)
              return (
                <tr key={r.id}>
                  <td>
                    <i style={{ background: color(o.i) }} />
                    {o.name}
                  </td>
                  <td>{r.points} m</td>
                  <td>{r.detail.replace(' found', '')}</td>
                  <td>{r.cause || 'Left'}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
        <p>Another cave is waiting in {v.end!.in} s</p>
      </div>
    </div>
  )
}
export const biomeName = (b: keyof typeof biomes) => biomes[b].name
