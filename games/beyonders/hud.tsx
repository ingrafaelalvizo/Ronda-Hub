// What you see while playing. Everything sits at the edges, goes quiet when nothing happens, and never asks React
// to draw at frame rate: heat, cooldowns, the compass and rings are written straight to the page.
import { memo, useEffect, useRef, useState, type ReactNode } from 'react'
import {
  ArrowUp,
  Coins,
  Flame,
  HardHat,
  Lock,
  MousePointerClick,
  Rocket,
  Shield,
  Skull,
  Wrench,
} from 'lucide-react'
import { clamp, gap } from '../common/net'
import { Banner, Count, Feed, type FeedItem } from '../common/ui'
import {
  factions,
  guns,
  hulls,
  isForce,
  planets,
  powers,
  rankOf,
  ranks,
  stations,
  type Faction,
  type Power,
  type Side,
  type StationId,
  type Tool,
} from './data'
import { decks } from './decks'
import { Downed } from './fallen'
import { ground } from './ground'
import type { Link } from './link'
import { isSeen, markSeen, put, useCalm, useFrame, usePick, usePrefs, useProfile, type Live } from './live'
import { keyName, keyOf, type ActionId } from './prefs'
import { tracked } from './scene'
import { Bound, Keys, goTo, gunName, ink, metres, number, pages, placeName, powerIcons, style } from './sheet'
import { Arm, Bust } from './sketch'
import { F, S, type View } from './wire'

type At = { live: Live; link: Link }
// A smooth heading would come from the scene. Until Link has one, the last view answers.
type More = Link & { yaw?: number }
const onPlanet = (v: View) => v.me.place.startsWith('planet:'),
  inStation = (v: View) => v.me.place.startsWith('station:'),
  inShip = (v: View) => v.me.place.startsWith('ship:')
const flying = (v: View) => !!v.me.seat && inShip(v)

// ---- Lower left: you ----
const Vitals = memo(function Vitals({ live, link }: At) {
  const box = useRef<HTMLDivElement>(null),
    p = useProfile(link)!,
    s = usePick(live, ({ me }) => ({
      hp: Math.max(0, Math.ceil(me.hp)),
      max: Math.round(me.max),
      bare: me.bare,
      empty: me.empty,
      rest: !!me.rest,
      shield: me.shield > 0,
      spent: me.energy < 97,
    }))
  useCalm(box, `${s.hp}/${s.bare}/${s.empty}/${s.spent}/${s.shield}`, 6)
  const k = clamp(s.hp / s.max, 0, 1),
    energy = useRef<HTMLDivElement>(null)
  useFrame(() => put(energy.current, '--f', clamp(live.v.me.energy / 100, 0, 1)))
  const fuel = isForce(p.role) ? 'Force' : p.role === 'hunter' ? 'Jetpack' : 'Suit power'
  return (
    <div
      ref={box}
      className={'by-vitals by-fade' + (k < 0.35 ? ' is-low' : '') + (s.shield ? ' is-shielded' : '')}
    >
      <div className="by-face">
        <Bust look={p.look} bare={s.bare} />
      </div>
      <div className="by-bars">
        <div className="by-chips2">
          {s.bare && (
            <span>
              <HardHat /> Helmet off
            </span>
          )}
          {s.empty && (
            <span>
              <ArrowUp className="is-drop" /> Weapon put down
            </span>
          )}
          {s.shield && (
            <span className="is-good">
              <Shield /> {p.role === 'cyborg' ? 'Overcharged' : 'Boosted'}
            </span>
          )}
        </div>
        <div className="by-hp" role="img" aria-label={`Health ${s.hp} of ${s.max}`}>
          <b>{s.hp}</b>
          <i style={style({ '--f': k })}>
            <s />
            <u />
          </i>
        </div>
        <div ref={energy} className="by-energy">
          <i />
          <span>{fuel}</span>
        </div>
      </div>
    </div>
  )
})

// ---- Lower right: weapon and powers ----
function PowerDial({ live, id, n, action }: { live: Live; id: Power; n: 0 | 1; action: ActionId }) {
  const ref = useRef<HTMLDivElement>(null),
    text = useRef<HTMLElement>(null),
    was = useRef(0),
    Icon = powerIcons[id],
    p = powers[id],
    low = usePick(live, (v) => v.me.energy < Math.min(p.cost, 20))
  useFrame(() => {
    const left = Math.max(0, live.v.me.cool[n] - live.late),
      el = ref.current
    if (!el) return
    put(el, '--k', p.cool > 1 ? clamp(1 - left / p.cool, 0, 1) : 1)
    const busy = left > 0.05 && p.cool > 1
    if (text.current) {
      const t = busy ? (left < 1 ? left.toFixed(1) : String(Math.ceil(left))) : ''
      if (text.current.textContent !== t) text.current.textContent = t
    }
    if (busy !== el.classList.contains('is-cool')) {
      el.classList.toggle('is-cool', busy)
      el.classList.toggle('is-ready', !busy && was.current > 0.05)
    }
    was.current = left
  })
  return (
    <div ref={ref} className={'by-dial' + (low ? ' is-short' : '')} aria-label={p.name}>
      <svg viewBox="0 0 48 48" aria-hidden>
        <circle cx="24" cy="24" r="21" />
        <circle className="on" cx="24" cy="24" r="21" pathLength="100" transform="rotate(-90 24 24)" />
      </svg>
      <Icon />
      <em ref={text} />
      <Bound id={action} />
    </div>
  )
}
function Heat({ live, link, tool }: At & { tool: Exclude<Tool, 'saber'> }) {
  const ref = useRef<HTMLDivElement>(null),
    hint = useRef<HTMLSpanElement>(null),
    mode = useRef('')
  useFrame(() => {
    const el = ref.current,
      me = live.v.me
    if (!el) return
    const v = me.vent,
      hot = clamp(link.hot || me.hot, 0, 1),
      next = v ? 'vent' : hot >= 0.995 ? 'over' : hot > 0.72 ? 'high' : hot > 0.02 ? 'warm' : 'cold'
    put(el, '--h', hot)
    if (v) {
      put(el, '--p', clamp(v[0] + live.late / guns[tool].vent, 0, 1))
      put(el, '--a', v[1])
      put(el, '--b', v[2])
      const at = v[0] + live.late / guns[tool].vent
      el.classList.toggle('is-now', at >= v[1] && at <= v[2])
    }
    if (next === mode.current) return
    mode.current = next
    el.dataset.mode = next
    if (hint.current)
      hint.current.textContent =
        next === 'vent'
          ? `Press ${keyName(keyOf('vent'))} in the bright window`
          : next === 'over'
            ? 'Overheated'
            : next === 'high'
              ? `${keyName(keyOf('vent'))} cools the gun`
              : ''
  })
  return (
    <div ref={ref} className="by-heatbar" data-mode="cold">
      <i>
        <u />
        <s />
        <b />
      </i>
      <span ref={hint} />
    </div>
  )
}
const Weapon = memo(function Weapon({ live, link }: At) {
  const box = useRef<HTMLDivElement>(null),
    p = useProfile(link)!,
    s = usePick(live, ({ me }) => ({
      empty: !me.tool,
      tool: me.tool ?? p.gear.tool,
      busy: me.hot > 0.02 || !!me.vent || me.cool[0] > 0 || me.cool[1] > 0,
      seat: !!me.seat,
    })),
    tool = s.tool
  useCalm(box, `${s.empty}/${tool}/${s.busy}/${p.gear.powers}`, s.busy ? 3600 : 5)
  if (s.seat) return null
  return (
    <div ref={box} className="by-arms by-fade">
      <div className="by-dials">
        <PowerDial live={live} id={p.gear.powers[0]} n={0} action="power1" />
        <PowerDial live={live} id={p.gear.powers[1]} n={1} action="power2" />
      </div>
      <div className={'by-gun' + (s.empty ? ' is-away' : '')}>
        <strong>{s.empty ? 'Hands free' : gunName(tool)}</strong>
        {!s.empty && <Arm tool={tool} look={p.look} tint="#ece8de" />}
        {s.empty ? (
          <small>Your weapon lies where you left it</small>
        ) : tool === 'saber' ? (
          <div
            className="by-blade"
            style={style({ '--blade': '#' + p.look.blade.toString(16).padStart(6, '0') })}
          />
        ) : (
          <Heat live={live} link={link} tool={tool} />
        )}
      </div>
    </div>
  )
})

// ---- Upper left: objective and crew ----
const Quest = memo(function Quest({ live }: { live: Live }) {
  const box = useRef<HTMLDivElement>(null),
    q = usePick(live, (v) => {
      const j = tracked(v),
        s = j?.steps[j.now]
      if (!j || !s) return null
      const here = s.at && s.at.place === v.me.place
      return {
        id: j.id,
        title: j.title,
        text: s.text,
        need: s.need,
        have: s.have,
        n: j.now + 1,
        of: j.steps.length,
        far: here
          ? metres(Math.hypot(s.at!.x - v.me.x, s.at!.z - v.me.z))
          : s.at
            ? placeName(s.at.place, v)
            : '',
      }
    })
  useCalm(box, q ? `${q.id}/${q.n}/${q.have}` : '', 9)
  if (!q) return null
  return (
    <div ref={box} className="by-quest by-fade" key={q.id + q.n}>
      <strong>{q.title}</strong>
      <p>
        {q.text}
        {q.need > 1 && (
          <b>
            {q.have}/{q.need}
          </b>
        )}
      </p>
      <small>
        {q.far && <em>{q.far}</em>}
        {q.of > 1 && `Step ${q.n} of ${q.of}`}
      </small>
    </div>
  )
})
const Mates = memo(function Mates({ live, link }: At) {
  const box = useRef<HTMLDivElement>(null),
    list = usePick(live, (v) => {
      const crew = v.crews.find((c) => c.id === v.me.crewId),
        rows = v.crew
          .filter((c) => c.id !== live.me && c.ready && c.faction === link.profile?.faction)
          .map((c) => {
            const a = v.a.find((o) => o.i === c.id),
              flat = c.hp <= 0 || !!(a && a.f & F.down)
            return {
              id: c.id,
              name: c.name,
              hp: Math.round(c.hp * 20) / 20,
              down: flat && !(a && a.f & F.dead),
              dead: !!(a && a.f & F.dead),
              aid: !!a?.aid,
              mate: !!crew?.members.includes(c.id),
              captain: crew?.captain === c.id,
              place:
                c.place === v.me.place && a
                  ? metres(Math.hypot(a.x - v.me.x, a.z - v.me.z))
                  : c.seat === 'pilot'
                    ? 'Flying'
                    : c.seat?.startsWith('gun')
                      ? 'On a turret'
                      : placeName(c.place, v),
            }
          })
      // Crew first, and anyone who needs help before everyone else.
      return rows.sort((a, b) => +b.down - +a.down || +b.mate - +a.mate).slice(0, 7)
    }),
    since = useRef(new Map<string, number>())
  useCalm(box, list.map((m) => `${m.id}${m.hp}${m.down}${m.dead}`).join(), 7)
  const now = performance.now()
  for (const m of list)
    if (!m.down) since.current.delete(m.id)
    else if (!since.current.has(m.id)) since.current.set(m.id, now)
  if (!list.length) return null
  return (
    <div ref={box} className="by-mates by-fade">
      {list.map((m) => {
        const dress = live.looks.get(m.id)
        return (
          <div
            key={m.id}
            className={(m.down ? 'is-down' : m.dead ? 'is-dead' : '') + (m.mate ? ' is-crew' : '')}
          >
            <span className="by-face is-tiny">{dress && <Bust look={dress.look} />}</span>
            <b>{m.name}</b>
            <small>
              {m.dead ? (
                'Lost'
              ) : m.aid ? (
                'Being helped'
              ) : m.down ? (
                <Left since={since.current.get(m.id)!} />
              ) : (
                m.place
              )}
            </small>
            <i style={style({ '--f': m.hp })} />
          </div>
        )
      })}
    </div>
  )
})
// Counts a friend's 30 seconds from the moment we saw them fall.
function Left({ since }: { since: number }) {
  const ref = useRef<HTMLSpanElement>(null)
  useFrame(() => {
    const t = `Down, ${Math.max(0, Math.ceil(30 - (performance.now() - since) / 1000))} s`
    if (ref.current && ref.current.textContent !== t) ref.current.textContent = t
  })
  return <span ref={ref} />
}

// ---- Upper right ----
const who = (h: Side) => (h in factions ? factions[h as Faction].name : h === 'pirate' ? 'Pirates' : 'Locals')
const Purse = memo(function Purse({ live, link, war }: At & { war: boolean }) {
  const box = useRef<HTMLDivElement>(null),
    s = usePick(live, ({ me, war: w }) => ({
      credits: me.credits,
      xp: me.xp,
      heat: me.heat,
      captives: me.captives,
      war: war ? [w.republic, w.separatist, w.hunter] : [],
    })),
    rank = rankOf(s.xp),
    from = 260 * rank * rank,
    to = 260 * (rank + 1) ** 2
  useCalm(box, `${s.credits}/${s.xp}/${s.heat}/${s.captives}`, 6)
  return (
    <div ref={box} className="by-purse by-fade">
      <b>
        <Count value={s.credits} /> <small>credits</small>
      </b>
      <span>
        {ranks[rank]}
        {rank < ranks.length - 1 && <i style={style({ '--f': clamp((s.xp - from) / (to - from), 0, 1) })} />}
      </span>
      {s.war.length > 0 && (
        <p className="by-war" aria-label="Settlements held, and hunter earnings">
          <em style={{ color: ink.republic }}>{s.war[0]}</em>
          <em style={{ color: ink.separatist }}>{s.war[1]}</em>
          <em style={{ color: ink.hunter }}>
            <Coins /> {number(s.war[2])}
          </em>
        </p>
      )}
      {s.heat.length > 0 && (
        <p className="by-hunted">
          <Skull />
          <span>Hunted by {s.heat.map(who).join(', ')}</span>
        </p>
      )}
      {s.captives > 0 && link.profile && (
        <p>
          <Lock /> {s.captives} {s.captives > 1 ? 'prisoners' : 'prisoner'} aboard
        </p>
      )}
    </div>
  )
})

// ---- Top: compass ----
type Spot = {
  a: number
  c: string
  kind: 'town' | 'pad' | 'job' | 'pin' | 'mate' | 'down' | 'spot'
  text?: string
  d: number
}
const around = (v: View, x: number, z: number) => ({
  a: Math.atan2(x - v.me.x, -(z - v.me.z)),
  d: Math.hypot(x - v.me.x, z - v.me.z),
})
export function bearings(v: View, link: Link, me: string): Spot[] {
  const out: Spot[] = [],
    add = (x: number, z: number, c: string, kind: Spot['kind'], text?: string) =>
      out.push({ ...around(v, x, z), c, kind, text })
  if (onPlanet(v)) {
    const g = ground(v.me.sector)
    for (const t of g.towns)
      add(t.x, t.z, ink[v.towns.find((o) => o.id === t.id)?.side ?? 'free'], 'town', t.name)
    add(g.pad.x, g.pad.z, '#ece8de', 'pad')
    const pin = link.pin
    if (pin) add(pin.x, pin.z, '#8fe3ff', 'pin')
  } else if (inStation(v)) {
    const plan = decks[v.me.place.slice(8) as StationId],
      bay = v.bays.find((b) => b.o === me),
      pad = bay && plan.pads?.[bay.pad]
    if (pad) add(pad.board.x, pad.board.z, '#ece8de', 'pad')
    for (const s of plan.spots)
      if (s.kind === 'jobs' || s.kind === 'shop' || s.kind === 'shipyard') add(s.x, s.z, '#b9b6aa', 'spot')
  }
  for (const c of v.crew) {
    if (c.id === me || c.place !== v.me.place) continue
    const a = v.a.find((o) => o.i === c.id)
    if (a) add(a.x, a.z, a.f & F.down ? '#ff6a52' : '#a9e5b4', a.f & F.down ? 'down' : 'mate')
  }
  const j = tracked(v),
    s = j?.steps[j.now]
  if (s?.at && s.at.place === v.me.place) add(s.at.x, s.at.z, '#ffd25a', 'job')
  return out
}
const names = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW']
const Compass = memo(function Compass({ live, link }: At) {
  const ref = useRef<HTMLCanvasElement>(null),
    yaw = useRef(NaN),
    old = useRef(''),
    list = useRef<Spot[]>([]),
    seen = useRef<View>(undefined)
  useFrame((_, dt) => {
    const c = ref.current,
      v = live.v
    if (!c) return
    const want = (link as More).yaw ?? v.me.yaw
    yaw.current = Number.isNaN(yaw.current)
      ? want
      : yaw.current + gap(want, yaw.current) * Math.min(1, dt * 14)
    if (seen.current !== v) {
      seen.current = v
      list.current = bearings(v, link, live.me)
    }
    const k = Math.min(2, devicePixelRatio) * 1.2,
      w = 460,
      h = 42,
      key =
        yaw.current.toFixed(3) +
        list.current.map((s) => s.kind + s.a.toFixed(2) + Math.round(s.d / 5) + s.c).join()
    if (key === old.current) return
    old.current = key
    if (c.width !== Math.round(w * k)) {
      c.width = Math.round(w * k)
      c.height = Math.round(h * k)
    }
    const g = c.getContext('2d')!,
      heading = -yaw.current,
      reach = 1.15,
      X = (a: number) => w / 2 + (gap(a, heading) / reach) * (w / 2),
      fade = (x: number) => clamp(1.25 - Math.abs(x / (w / 2) - 1) * 1.25, 0, 1)
    g.setTransform(k, 0, 0, k, 0, 0)
    g.clearRect(0, 0, w, h)
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.shadowColor = '#000c'
    g.shadowBlur = 3
    for (let i = 0; i < 48; i++) {
      const a = (i / 48) * Math.PI * 2,
        x = X(a),
        big = i % 6 === 0
      if (Math.abs(gap(a, heading)) > reach) continue
      g.globalAlpha = fade(x) * (big ? 1 : 0.45)
      if (big) {
        g.font = `700 ${i % 12 ? 13 : 17}px 'Barlow Condensed', sans-serif`
        g.fillStyle = '#ece8de'
        g.fillText(names[i / 6], x, 12)
      } else {
        g.fillStyle = '#ece8de'
        g.fillRect(x - 0.5, 9, 1, i % 2 ? 4 : 7)
      }
    }
    for (const s of list.current) {
      const off = gap(s.a, heading),
        edge = Math.abs(off) > reach
      if (edge && s.kind !== 'job' && s.kind !== 'down' && s.kind !== 'pin') continue
      const x = edge ? w / 2 + Math.sign(off) * (w / 2 - 9) : X(s.a),
        y = 30
      g.globalAlpha = edge ? 0.9 : Math.max(0.25, fade(x))
      g.fillStyle = g.strokeStyle = s.c
      g.lineWidth = 1.6
      g.beginPath()
      if (s.kind === 'job') {
        g.moveTo(x, y - 7)
        g.lineTo(x + 6, y)
        g.lineTo(x, y + 7)
        g.lineTo(x - 6, y)
        g.fill()
      } else if (s.kind === 'pin') {
        g.arc(x, y - 2, 4.6, Math.PI * 0.85, Math.PI * 0.15)
        g.lineTo(x, y + 7)
        g.closePath()
        g.fill()
      } else if (s.kind === 'down') {
        g.fillRect(x - 1.5, y - 6, 3, 12)
        g.fillRect(x - 6, y - 1.5, 12, 3)
      } else if (s.kind === 'mate') {
        g.moveTo(x, y + 4)
        g.lineTo(x - 4.5, y - 4)
        g.lineTo(x + 4.5, y - 4)
        g.fill()
      } else if (s.kind === 'pad') {
        g.arc(x, y, 4.6, 0, 6.3)
        g.stroke()
        g.fillRect(x - 1, y - 1, 2, 2)
      } else if (s.kind === 'town') {
        g.rect(x - 3.6, y - 3.6, 7.2, 7.2)
        g.stroke()
      } else g.fillRect(x - 1.5, y - 1.5, 3, 3)
    }
    g.globalAlpha = 1
    g.shadowBlur = 0
    g.fillStyle = ink[link.profile?.faction ?? 'free']
    g.beginPath()
    g.moveTo(w / 2 - 5, 0)
    g.lineTo(w / 2 + 5, 0)
    g.lineTo(w / 2, 5)
    g.fill()
  })
  return <canvas ref={ref} className="by-compass" aria-hidden />
})
// The name of a place, when you walk into it.
const Where = memo(function Where({ live, link }: At) {
  const [name, set] = useState<{ id: number; title: string; sub: string }>(),
    last = useRef('')
  useEffect(() => {
    let n = 0
    const look = () => {
      const v = live.v
      let title = '',
        sub = ''
      if (inStation(v)) {
        title = link.aboard
        sub = stations[v.me.place.slice(8) as StationId].name
      } else if (onPlanet(v)) {
        const g = ground(v.me.sector),
          town = g.towns.find((t) => Math.hypot(t.x - v.me.x, t.z - v.me.z) < t.r + 10),
          site = g.sites.find((t) => Math.hypot(t.x - v.me.x, t.z - v.me.z) < t.r + 12)
        if (town) {
          const s = v.towns.find((t) => t.id === town.id)?.side ?? 'free'
          title = town.name
          sub = s === 'free' ? 'Free town' : 'Held by ' + sideText(s)
        } else if (site) {
          title = site.name
          sub = isSeen(v.me.sector, site.id) ? planets[v.me.sector].name : 'New place on your map'
          markSeen(v.me.sector, site.id)
        }
      }
      if (title === last.current) return
      last.current = title
      if (title) set({ id: ++n, title, sub })
    }
    const id = window.setInterval(look, 500)
    return () => window.clearInterval(id)
  }, [live, link])
  if (!name) return null
  return (
    <p key={name.id} className="by-where" role="status">
      <b>{name.title}</b>
      <span>{name.sub}</span>
    </p>
  )
})
const sideText = (s: Side) =>
  s in factions ? 'the ' + factions[s as Faction].name : s === 'pirate' ? 'pirates' : 'locals'

// ---- Centre ----
// The scene picks the prompt every frame. React only hears about a new one.
export const Ask = memo(function Ask({ link }: { link: Link }) {
  const [p, set] = useState(link.prompt),
    ring = useRef<HTMLDivElement>(null),
    now = useRef('')
  useFrame(() => {
    const q = link.panel ? undefined : link.prompt,
      key = q ? q.key + q.text + (q.press ?? '') : ''
    if (key !== now.current) {
      now.current = key
      set(q)
    }
    put(ring.current, '--k', q?.on ?? 0)
  })
  if (!p) return null
  return (
    <div ref={ring} className={'by-ask' + (p.need > 0.25 ? ' is-hold' : '') + (p.key ? '' : ' is-note')}>
      <span hidden={!p.key}>
        <svg viewBox="0 0 48 48" aria-hidden>
          <circle cx="24" cy="24" r="21" />
          <circle className="on" cx="24" cy="24" r="21" pathLength="100" transform="rotate(-90 24 24)" />
        </svg>
        <Bound id={p.press === 'H' ? 'beam' : 'aid'} />
      </span>
      {p.text}
    </div>
  )
})
const Jump = memo(function Jump({ live }: { live: Live }) {
  const ref = useRef<HTMLDivElement>(null),
    s = usePick(live, ({ me }) =>
      me.jump ? { to: me.jump[0], stage: me.jump[1], pilot: me.seat === 'pilot' } : null,
    )
  useFrame(() => live.v.me.jump && put(ref.current, '--f', live.v.me.jump[2]))
  if (!s) return null
  return (
    <div ref={ref} className="by-jump" role="status">
      <strong>{s.stage ? 'Hyperspace' : 'Hyperdrive charging'}</strong>
      <span>{planets[s.to].name}</span>
      <i />
      {!s.stage && s.pilot && (
        <small>
          <Bound id="draw" /> Cancel
        </small>
      )}
    </div>
  )
})

// ---- Flying ----
const Gauge = ({
  icon,
  k,
  text,
  tone,
  warn,
}: {
  icon: ReactNode
  k: number
  text: ReactNode
  tone: string
  warn?: boolean
}) => (
  <div
    className={'by-gauge' + (warn ? ' is-low' : '')}
    style={style({ '--f': clamp(k, 0, 1), '--tone': tone })}
  >
    {icon}
    <i />
    <b>{text}</b>
  </div>
)
const Cockpit = memo(function Cockpit({ live, link }: At) {
  const speed = useRef<HTMLElement>(null),
    thr = useRef<HTMLElement>(null),
    c = usePick(live, (v) => {
      const s = v.s.find((o) => o.i === v.me.ship),
        o = v.cool
      if (!s || !o) return null
      return {
        k: s.k,
        name: s.u,
        pilot: v.me.seat === 'pilot',
        flags: s.f & (S.disabled | S.dying | S.docked),
        shield: Math.round(o.shield * 100),
        hull: Math.round(o.hull * 100),
        fuel: Math.round(o.fuel * 2) / 2,
        missiles: o.missiles,
        repair: Math.ceil(o.repair),
        lock: o.lock ? (o.lockT >= 1 ? 2 : 1) : 0,
      }
    }),
    auto = usePick(live, () => link.auto)
  useFrame(() => {
    const t = String(Math.round(link.speed))
    if (speed.current && speed.current.textContent !== t) speed.current.textContent = t
    const s = live.v.s.find((o) => o.i === live.v.me.ship)
    if (s) put(thr.current, '--f', s.t)
    speed.current?.parentElement?.classList.toggle('is-boost', link.boost)
  })
  if (!c) return null
  return (
    <div className={'by-dash' + (c.pilot ? '' : ' is-gunner')}>
      {auto && c.pilot && (
        <em>
          Autopilot to {auto} <Keys k="Z" />
        </em>
      )}
      {c.flags & S.disabled ? (
        <strong>Systems down. Repair with R</strong>
      ) : c.flags & S.dying ? (
        <strong>Hull failing. Get out!</strong>
      ) : null}
      <div>
        <section>
          <Gauge icon={<Shield />} k={c.shield / 100} text={c.shield} tone="#8cc7ff" />
          <Gauge icon={<Wrench />} k={c.hull / 100} text={c.hull} tone="#ece8de" warn={c.hull < 35} />
        </section>
        {c.pilot && (
          <section className="by-speed">
            <b ref={speed}>0</b>
            <small>m/s</small>
            <i ref={thr} />
          </section>
        )}
        {c.pilot && (
          <section>
            <Gauge
              icon={<Flame />}
              k={c.fuel / hulls[c.k].fuel}
              text={c.fuel.toFixed(0) + ' s'}
              tone="#ffb04a"
            />
            <p>
              <span>
                <Rocket /> {c.missiles}
              </span>
              <span className={c.repair > 0 ? 'is-off' : ''}>
                <Wrench /> {c.repair > 0 ? c.repair + ' s' : <Keys k="R" />}
              </span>
              {c.lock > 0 && (
                <span className={c.lock > 1 ? 'is-hot' : ''}>
                  <Lock /> {c.lock > 1 ? 'Locked' : 'Locking'}
                </span>
              )}
            </p>
          </section>
        )}
      </div>
    </div>
  )
})

// ---- First minutes and reminders ----
const shelf = 'ronda-beyonders-guide'
const readDone = (): string[] => {
  try {
    const l = JSON.parse(localStorage.getItem(shelf) ?? '[]')
    return Array.isArray(l) ? l : []
  } catch {
    return []
  }
}
const Guide = memo(function Guide({ live, link }: At) {
  const [done, set] = useState(readDone),
    arrows = useRef<Record<string, HTMLElement | null>>({}),
    { hints } = usePrefs(),
    place = usePick(live, (v) => (inStation(v) && !v.me.down && !v.me.dead ? v.me.place : ''))
  const spots = () => {
    const v = live.v
    if (!inStation(v)) return {}
    const plan = decks[v.me.place.slice(8) as StationId],
      bay = v.bays.find((b) => b.o === live.me),
      pad = bay && plan.pads?.[bay.pad],
      of = (kind: string) => plan.spots.find((s) => s.kind === kind)
    return { ship: pad?.board ?? of('hangar') ?? of('exit'), jobs: of('jobs'), shop: of('shop') } as Record<
      string,
      { x: number; z: number } | undefined
    >
  }
  const finish = (id: string) =>
    set((l) => {
      if (l.includes(id)) return l
      const n = [...l, id]
      try {
        localStorage.setItem(shelf, JSON.stringify(n))
      } catch {}
      return n
    })
  useEffect(
    () =>
      link.on(() => {
        if (link.panel === 'jobs') finish('jobs')
        if (link.panel === 'shop') finish('shop')
      }),
    [link],
  )
  const last = useRef(0)
  useFrame((t) => {
    if (t - last.current < 0.06 || !place) return
    last.current = t
    const v = live.v,
      all = spots()
    for (const [id, p] of Object.entries(all)) {
      const el = arrows.current[id]
      if (!p || !el) continue
      const { a, d } = around(v, p.x, p.z)
      el.style.rotate = (gap(a, -((link as More).yaw ?? v.me.yaw)) * 180) / Math.PI + 'deg'
      const text = el.parentElement!.querySelector('small')!,
        s = metres(d)
      if (text.textContent !== s) text.textContent = s
      if (d < 7 && id === 'ship') finish('ship')
    }
  })
  const steps = (
    [
      ['ship', 'Your ship stands on its pad'],
      ['jobs', 'Take a mission at the desk'],
      ['shop', 'Buy gear at the outfitter'],
    ] as const
  ).filter(([id]) => !done.includes(id))
  if (!hints || !place || !steps.length) return null
  return (
    <div className="by-guide">
      <strong>First steps</strong>
      {steps.map(([id, text]) => (
        <p key={id}>
          <i ref={(el) => void (arrows.current[id] = el)}>
            <ArrowUp />
          </i>
          <span>{text}</span>
          <small />
        </p>
      ))}
    </div>
  )
})
const hints: Record<string, [string, string][]> = {
  fly: [
    ['W S', 'Throttle'],
    ['A D', 'Roll. Tap twice to dodge'],
    ['RMB', 'Lock, then launch a missile'],
    ['Z', 'Autopilot'],
    ['@map', 'Galaxy map and jumps'],
    ['F', 'Leave the seat'],
  ],
  turret: [
    ['LMB', 'Fire'],
    ['F', 'Leave the turret'],
  ],
  drive: [
    ['W S', 'Drive'],
    ['A D', 'Steer'],
    ['Shift', 'Boost'],
    ['F', 'Get off'],
  ],
  gun: [
    ['LMB', 'Fire'],
    ['RMB', 'Aim'],
    ['@vent', 'Cool your gun'],
    ['@kit', 'Character and weapons'],
    ['@help', 'Every control'],
  ],
  saber: [
    ['LMB', 'Strike'],
    ['RMB', 'Block'],
    ['Space', 'Leap'],
    ['@kit', 'Character and powers'],
    ['@help', 'Every control'],
  ],
}
const Hints = memo(function Hints({ kind, busy }: { kind: string; busy: boolean }) {
  const on = usePrefs().hints,
    [shown, show] = useState('')
  useEffect(() => {
    // Each situation explains itself once per visit.
    const key = 'by-hint-' + kind
    if (!on || busy || sessionStorage.getItem(key)) return show('')
    show(kind)
    const id = window.setTimeout(() => {
      sessionStorage.setItem(key, '1')
      show('')
    }, 15000)
    return () => window.clearTimeout(id)
  }, [kind, on, busy])
  if (!shown) return null
  return (
    <div className="by-hints">
      {hints[shown].map(([k, text]) => (
        <span key={text}>
          <Keys k={k} />
          {text}
        </span>
      ))}
    </div>
  )
})
// While the mouse is free, the menus are one click away.
const Dock = memo(function Dock({ link, send }: { link: Link; send: (d: unknown) => void }) {
  const [free, set] = useState(() => !document.pointerLockElement)
  useEffect(() => {
    let id = 0
    const on = () => {
      window.clearTimeout(id)
      if (document.pointerLockElement) set(false)
      else id = window.setTimeout(() => set(true), 250)
    }
    document.addEventListener('pointerlockchange', on)
    return () => {
      window.clearTimeout(id)
      document.removeEventListener('pointerlockchange', on)
    }
  }, [])
  if (!free) return null
  return (
    <div className="by-dock">
      {pages.map(({ id, name, icon: Icon, key }) => (
        <button key={id} type="button" onClick={() => goTo(link, send, id)}>
          <Icon />
          <span>{name}</span>
          {key && <Bound id={key} />}
        </button>
      ))}
      <p>
        <MousePointerClick /> Click the picture to play
      </p>
    </div>
  )
})

export type Big = { id: number; title: string; sub: string; tone?: 'good' | 'bad' | 'accent' }
export const Play = memo(function Play({
  live,
  link,
  send,
  feed,
  big,
  war,
}: At & { send: (d: unknown) => void; feed: readonly FeedItem[]; big?: Big; war: boolean }) {
  const s = usePick(live, (v) => ({
      fly: flying(v),
      seat: v.me.seat ?? '',
      down: v.me.down > 0 && v.me.dead === undefined,
      space: inShip(v),
      guide: inStation(v),
    })),
    p = useProfile(link)!,
    open = usePick(live, () => !!link.panel),
    saber = p.gear.tool === 'saber'
  const kind = s.fly ? (s.seat === 'pilot' ? 'fly' : 'turret') : s.seat ? 'drive' : saber ? 'saber' : 'gun'
  return (
    <div
      className={
        'by-play' + (s.down ? ' is-down' : '') + (open ? ' is-behind' : '') + (s.guide ? ' is-indoors' : '')
      }
    >
      {!s.space && !s.down && (
        <div className="by-top">
          <Compass live={live} link={link} />
          <Where live={live} link={link} />
        </div>
      )}
      <div className="by-left">
        <Quest live={live} />
        <Mates live={live} link={link} />
        <Guide live={live} link={link} />
      </div>
      <div className="by-right">
        <Purse live={live} link={link} war={war} />
        <Feed list={feed} />
      </div>
      <Jump live={live} />
      {s.fly ? (
        <Cockpit live={live} link={link} />
      ) : (
        <>
          <Vitals live={live} link={link} />
          <Weapon live={live} link={link} />
        </>
      )}
      {s.down ? <Downed live={live} link={link} send={send} /> : <Ask link={link} />}
      {!s.down && <Hints kind={kind} busy={s.guide && !s.seat} />}
      {!s.down && <Dock link={link} send={send} />}
      {big && <Banner id={big.id} title={big.title} sub={big.sub} tone={big.tone} />}
    </div>
  )
})
// White light for beams and jumps, driven straight from the scene.
export function Light({ link }: { link: Link }) {
  const ref = useRef<HTMLDivElement>(null),
    old = useRef(-1)
  useFrame(() => {
    if (ref.current && link.beam !== old.current)
      ref.current.style.opacity = String((old.current = link.beam))
  })
  return <div ref={ref} className="by-light" />
}
