import { useCallback, useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, Settings } from 'lucide-react'
import type { GameProps } from '../../packages/game-sdk'
import { Stage, type World } from '../common/stage'
import { Btn, Hud, useFeed } from '../common/ui'
import { CrewSheet } from './crew'
import { crewSize } from './crews'
import {
  factions,
  powers,
  rankOf,
  ranks,
  roles,
  type Faction,
  type Power,
  type Role,
  type Tool,
} from './data'
import { Fallen } from './fallen'
import { Light, Play, type Big } from './hud'
import { KitSheet } from './kit'
import { Link, type Panel } from './link'
import { Live, usePrefs } from './live'
import { presetsFor, type Look } from './look'
import { Arcade, Inspection, Missions, Shipyard, Shop } from './panels'
import { MapSheet } from './planetmap'
import { keyOf } from './prefs'
import { build as make } from './scene'
import { SettingsSheet } from './settings'
import { Sheet, goTo, number, pages } from './sheet'
import { Bust } from './sketch'
import { Wardrobe } from './wardrobe'
import type { Event, JobView, Profile, View } from './wire'
import './style.css'

const panels: Record<string, Panel> = {
  shipyard: 'yard',
  jobs: 'jobs',
  map: 'map',
  wardrobe: 'wardrobe',
  shop: 'shop',
  arcade: 'arcade',
  check: 'check',
  kit: 'kit',
  crew: 'crew',
}
type Kit = { look: Look; tool: Tool; powers: [Power, Power] }
// Progress of the other sides travels with the saved character.
type Saved = Profile & { sides?: Partial<Record<Faction, Profile>> }
const kitFor = (role: Role): Kit => ({
  look: presetsFor(role)[0].look,
  tool: roles[role].tools[0],
  powers: [roles[role].powers[0], roles[role].powers[1]],
})
const all = Object.keys(factions) as Faction[]

// The interface keeps its proportions on every screen. On top of that comes the player's own size setting.
function useScale() {
  const { hud } = usePrefs(),
    [size, set] = useState(() => [innerWidth, innerHeight])
  useEffect(() => {
    const on = () => set([innerWidth, innerHeight])
    window.addEventListener('resize', on)
    return () => window.removeEventListener('resize', on)
  }, [])
  const room = Math.min(size[0] / 1500, size[1] / 860)
  return Math.min(room * 1.06, Math.min(1.5, Math.max(0.9, room)) * hud)
}

function Enlist({
  p,
  v,
  saved,
  settings,
}: {
  p: GameProps
  v?: View
  saved: Saved | null
  settings: () => void
}) {
  const [step, go] = useState<'side' | 'look'>('side'),
    [role, pick] = useState<Role>(saved?.role ?? 'trooper')
  const past = (f: Faction): Profile | undefined => (saved?.faction === f ? saved : saved?.sides?.[f])
  const before = (r: Role): Kit => {
    const o = past(roles[r].faction)
    return o?.role === r
      ? { look: o.look, tool: o.gear.tool, powers: o.gear.powers as [Power, Power] }
      : kitFor(r)
  }
  const [kit, set] = useState<Kit>(() => before(role)),
    [crew, board] = useState<string>(),
    [sent, send] = useState(false)
  const faction = roles[role].faction,
    others = (v?.crew ?? []).filter((c) => c.id !== p.me.id && c.ready),
    sideOf = (captain: string) => others.find((c) => c.id === captain)?.faction,
    crews = (v?.crews ?? []).filter((c) => sideOf(c.captain)),
    mine = crews.filter((c) => c.members.length < crewSize),
    // Friends fly together unless somebody wants to go alone.
    chosen = crew === undefined ? mine[0] : mine.find((c) => c.id === crew)
  const choose = (r: Role) => {
    if (r === role) return
    pick(r)
    set(before(r))
  }
  const join = () => {
    send(true)
    p.send({ type: 'enlist', faction, role, ...kit, crew: chosen?.id })
    window.setTimeout(() => send(false), 2500)
  }
  if (step === 'look')
    return (
      <div className="by-create is-look">
        <Wardrobe
          key={role}
          role={role}
          faction={faction}
          look={kit.look}
          tool={kit.tool}
          powers={kit.powers}
          reducedMotion={p.reducedMotion}
          onChange={set}
        />
        <footer>
          <Btn icon={<ArrowLeft />} sound="back" onClick={() => go('side')}>
            Back
          </Btn>
          {mine.length > 0 && (
            <div className="by-with" role="radiogroup" aria-label="How you fly">
              <button type="button" role="radio" aria-checked={!chosen} onClick={() => board('')}>
                <b>Fly your own ship</b>
                <small>You can join a crew later</small>
              </button>
              {mine.slice(0, 3).map((c) => (
                <button
                  key={c.id}
                  type="button"
                  role="radio"
                  aria-checked={c === chosen}
                  onClick={() => board(c.id)}
                >
                  <b>{c.open ? `Join ${c.name}` : `Ask to join ${c.name}`}</b>
                  <small>
                    {others.find((o) => o.id === c.captain)?.name} leads {c.members.length}
                  </small>
                </button>
              ))}
            </div>
          )}
          <Btn tone="primary" size="large" disabled={sent} icon={<ArrowRight />} sound="power" onClick={join}>
            {sent ? 'Getting ready' : 'Enter the galaxy'}
          </Btn>
        </footer>
      </div>
    )
  return (
    <div className="by-create">
      <header>
        <h1 className="by-title">Beyonders</h1>
        <p>Choose who you fight for. Every side keeps its own rank, credits and ships.</p>
        <Btn tone="ghost" icon={<Settings />} onClick={settings}>
          Settings
        </Btn>
      </header>
      <div className="by-sides">
        {all.map((f) => {
          const o = past(f),
            names = others.filter((c) => c.faction === f).map((c) => c.name)
          return (
            <section
              key={f}
              className={f === faction ? 'is-on' : ''}
              style={{ '--c': factions[f].ink } as React.CSSProperties}
            >
              <h2>{factions[f].name}</h2>
              <p>{factions[f].goal}</p>
              <div className={factions[f].roles.length < 2 ? 'is-one' : ''}>
                {factions[f].roles.map((r) => (
                  <button key={r} type="button" aria-pressed={r === role} onClick={() => choose(r)}>
                    <Bust look={before(r).look} big />
                    <strong>{roles[r].name}</strong>
                    <span>{roles[r].text}</span>
                    <small>{roles[r].powers.map((n) => powers[n].name).join(', ')}</small>
                  </button>
                ))}
              </div>
              <em>
                {o && (
                  <b>
                    {ranks[rankOf(o.xp)]}, {number(o.credits)} credits
                  </b>
                )}
                {names.length
                  ? `${names.slice(0, 3).join(', ')}${names.length > 3 ? ` and ${names.length - 3} more` : ''} ${names.length > 1 ? 'are' : 'is'} here`
                  : o
                    ? ''
                    : factions[f].motto}
              </em>
            </section>
          )
        })}
      </div>
      <footer>
        <Btn tone="primary" size="large" icon={<ArrowRight />} onClick={() => go('look')}>
          Continue as {roles[role].name.toLowerCase()}
        </Btn>
      </footer>
    </div>
  )
}

export default function Beyonders(p: GameProps) {
  const link = useMemo(() => new Link(), []),
    live = useMemo(() => new Live(link, p.me.id), [link, p.me.id]),
    [, draw] = useReducer((n: number) => n + 1, 0),
    [world, setWorld] = useState<World>(),
    [feed, push] = useFeed(4.5, 4),
    [big, shout] = useState<Big>(),
    [offers, stock] = useState<JobView[]>([]),
    [lore, tale] = useState<{ title: string; text: string; pay: number }>(),
    [setup, showSetup] = useState(false),
    next = useRef(0),
    scale = useScale()
  const build = useCallback(
    (w: World) => {
      const frame = make(link)(w)
      // State changes during the first render are not allowed, so hand the world over right after it.
      queueMicrotask(() => setWorld(w))
      return frame
    },
    [link],
  )
  useEffect(
    () =>
      link.on(() => {
        draw()
        live.tell()
      }),
    [link, live],
  )
  const { subscribe, send: dispatch } = p,
    sender = useRef(dispatch)
  sender.current = dispatch
  // Stable, so menus and gauges do not redraw with every packet.
  const send = useCallback((d: unknown) => sender.current(d), []),
    close = useCallback(() => link.open(''), [link]),
    openSetup = useCallback(() => showSetup(true), []),
    closeSetup = useCallback(() => showSetup(false), [])
  useEffect(() => {
    let timer = 0
    const announce = (title: string, sub: string, tone?: Big['tone']) => {
      shout({ id: ++next.current, title, sub, tone })
      window.clearTimeout(timer)
      timer = window.setTimeout(() => shout(undefined), 4200)
    }
    const stop = subscribe((e: Event) => {
      switch (e?.type) {
        case 'note':
          if (e.big) announce(e.big, e.text, e.tone === 'good' ? 'good' : e.tone === 'bad' ? 'bad' : 'accent')
          else push(e.text, e.tone === 'war' ? 'info' : e.tone)
          world?.sfx(e.tone === 'good' ? 'success' : e.tone === 'bad' ? 'error' : 'notify', undefined, {
            gain: 0.45,
          })
          return
        case 'look':
          live.looks.set(e.id, e)
          return live.tell()
        case 'pay':
          push(`+${e.n} credits · ${e.why}`, 'good')
          world?.sfx('coin', undefined, { gain: 0.5 })
          return
        case 'open':
          if (panels[e.panel]) {
            if (e.panel === 'jobs') send({ type: 'board' })
            link.open(panels[e.panel])
          }
          return
        case 'board':
          return stock(e.jobs)
        case 'lore':
          tale(e)
          world?.sfx('powerup', undefined, { gain: 0.5 })
          return link.open('lore')
        case 'verdict':
          announce(e.right ? 'Good call' : 'Wrong call', e.text, e.right ? 'good' : 'bad')
          world?.sfx(e.right ? 'success' : 'fail')
      }
    })
    return () => {
      stop()
      window.clearTimeout(timer)
    }
  }, [subscribe, link, live, push, world, send])
  const v = p.state as View | undefined,
    ready = !!v?.me?.ready && !!link.profile,
    dead = ready && v!.me.dead !== undefined
  if (v?.me) live.take(v)
  useLayoutEffect(() => live.tell(), [live, v])
  // The captain left or the check ended.
  useEffect(() => {
    if (link.panel === 'check' && !v?.check) close()
  })
  // Being knocked out or beamed away closes whatever is open.
  const gone = !!v?.me && (v.me.down > 0 || dead || !!v.me.beam)
  useEffect(() => {
    if (gone) close()
  }, [gone, close])
  useEffect(() => {
    if (!dead && ready) showSetup(false)
  }, [dead, ready])
  // The key that opened a menu also closes it, and the other menu keys switch to their page.
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (!link.panel || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return
      if ((e.target as Element)?.matches?.('input:not([type=range]):not([type=checkbox]), textarea, select'))
        return
      const to = pages.find((o) => o.key && keyOf(o.key) === e.code)?.id
      if (!to || !pages.some((o) => o.id === link.panel)) return
      e.preventDefault()
      e.stopImmediatePropagation()
      if (to === link.panel) close()
      else goTo(link, send, to)
    }
    window.addEventListener('keydown', on, true)
    return () => window.removeEventListener('keydown', on, true)
  }, [link, close, send])
  const at = { live, link, send, close },
    { hudFade } = usePrefs(),
    full = link.panel === 'wardrobe',
    // Before choosing a side there is no profile in use, so the accent is the color of old brass.
    accent = link.profile && ready ? factions[link.profile.faction].ink : '#e9c079'
  return (
    <div className="by">
      <Stage p={p} build={build} />
      <Light link={link} />
      <Hud
        skin="tech"
        accent={accent}
        audio={world?.audio}
        className="by-hud"
        style={{ '--z': scale, '--fade': hudFade } as React.CSSProperties}
      >
        {!ready
          ? world &&
            v?.me && (
              <Enlist
                key={link.profile ? 'back' : 'new'}
                p={p}
                v={v}
                saved={link.profile}
                settings={openSetup}
              />
            )
          : full && <Closet p={p} profile={link.profile!} close={close} />}
        <div className="by-zoom">
          {ready && (
            <>
              {link.panel !== 'yard' && !full && !dead && (
                <Play
                  live={live}
                  link={link}
                  send={send}
                  feed={feed}
                  big={big}
                  war={p.options.goal === 'war'}
                />
              )}
              {dead && <Fallen live={live} link={link} send={send} settings={openSetup} />}
              {link.panel === 'kit' && <KitSheet {...at} still={p.reducedMotion} />}
              {link.panel === 'map' && <MapSheet {...at} />}
              {link.panel === 'jobs' && <Missions {...at} offers={offers} />}
              {link.panel === 'yard' && <Shipyard {...at} />}
              {link.panel === 'shop' && <Shop {...at} />}
              {link.panel === 'crew' && <CrewSheet {...at} />}
              {link.panel === 'check' && <Inspection {...at} />}
              {link.panel === 'arcade' && <Arcade close={close} />}
              {(link.panel === 'help' || link.panel === 'settings' || link.panel === 'menu') && (
                <SettingsSheet link={link} send={send} close={close} start="controls" />
              )}
              {link.panel === 'lore' && lore && (
                <Sheet size="small" title={lore.title} close={close}>
                  <p className="by-lore">{lore.text}</p>
                  {lore.pay > 0 && <p className="by-note">Worth {lore.pay} credits.</p>}
                </Sheet>
              )}
              {v!.over && (
                <Sheet
                  size="small"
                  title={
                    v!.over.winner ? `The ${factions[v!.over.winner].name} won the war` : 'The war is over'
                  }
                  footer={
                    <Btn tone="primary" onClick={p.leave}>
                      Leave the galaxy
                    </Btn>
                  }
                >
                  <p className="by-lore">
                    {v!.over.winner === link.profile?.faction
                      ? 'Your side holds the lanes.'
                      : 'The lanes belong to somebody else now.'}
                  </p>
                </Sheet>
              )}
            </>
          )}
          {setup && (!ready || dead) && (
            <SettingsSheet link={link} send={send} close={closeSetup} alone start="controls" />
          )}
        </div>
      </Hud>
    </div>
  )
}
function Closet({ p, profile, close }: { p: GameProps; profile: Profile; close: () => void }) {
  const [kit, set] = useState<Kit>({
    look: profile.look,
    tool: profile.gear.tool,
    powers: profile.gear.powers as [Power, Power],
  })
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && close()
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [close])
  return (
    <div className="by-create is-look">
      <Wardrobe
        role={profile.role}
        faction={profile.faction}
        {...kit}
        reducedMotion={p.reducedMotion}
        onChange={set}
      />
      <footer>
        <Btn sound="back" onClick={close}>
          Cancel
        </Btn>
        <Btn
          tone="primary"
          size="large"
          onClick={() => {
            p.send({ type: 'look', ...kit })
            close()
          }}
        >
          Wear it
        </Btn>
      </footer>
    </div>
  )
}
