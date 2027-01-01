import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react'
import { ArrowLeft, ArrowRight } from 'lucide-react'
import type { GameProps } from '../../packages/game-sdk'
import { Stage, type World } from '../common/stage'
import { Btn, Hud, Modal, useFeed } from '../common/ui'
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
import { Light, Play, type Big } from './hud'
import { Link, type Panel } from './link'
import { presetsFor, type Look } from './look'
import { Arcade, Crew, GalaxyMap, Help, Inspection, Missions, Shipyard, Shop } from './panels'
import { build as make } from './scene'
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
}
type Kit = { look: Look; tool: Tool; powers: [Power, Power] }
const kitFor = (role: Role): Kit => ({
  look: presetsFor(role)[0].look,
  tool: roles[role].tools[0],
  powers: [roles[role].powers[0], roles[role].powers[1]],
})
const all = Object.keys(factions) as Faction[]

function Enlist({ p, v, saved }: { p: GameProps; v?: View; saved: Profile | null }) {
  const [step, go] = useState<'side' | 'look'>('side'),
    [role, pick] = useState<Role>(saved?.role ?? 'trooper'),
    [kit, set] = useState<Kit>(() =>
      saved
        ? { look: saved.look, tool: saved.gear.tool, powers: saved.gear.powers as [Power, Power] }
        : kitFor('trooper'),
    ),
    [sent, send] = useState(false)
  const faction = roles[role].faction,
    mates = (v?.crew ?? []).filter((c) => c.id !== p.me.id && c.ready && c.faction === faction),
    lost = !!saved && saved.faction !== faction && saved.credits + saved.xp > 400
  const choose = (r: Role) => {
    if (r === role) return
    pick(r)
    set(
      saved?.role === r
        ? { look: saved.look, tool: saved.gear.tool, powers: saved.gear.powers as [Power, Power] }
        : kitFor(r),
    )
  }
  const join = (crew?: string) => {
    send(true)
    p.send({ type: 'enlist', faction, role, ...kit, crew })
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
          {mates.slice(0, 2).map((m) => (
            <Btn key={m.id} disabled={sent} onClick={() => join(m.id)}>
              Join {m.name}'s ship
            </Btn>
          ))}
          <Btn
            tone="primary"
            size="large"
            disabled={sent}
            icon={<ArrowRight />}
            sound="power"
            onClick={() => join()}
          >
            Launch
          </Btn>
        </footer>
      </div>
    )
  return (
    <div className="by-create">
      <h1 className="by-title">Beyonders</h1>
      <div className="by-sides">
        {all.map((f) => (
          <section
            key={f}
            className={f === faction ? 'is-on' : ''}
            style={{ '--c': factions[f].ink } as React.CSSProperties}
          >
            <h2>{factions[f].name}</h2>
            <p>{factions[f].goal}</p>
            {factions[f].roles.map((r) => (
              <button key={r} type="button" aria-pressed={r === role} onClick={() => choose(r)}>
                <strong>{roles[r].name}</strong>
                <span>{roles[r].text}</span>
                <small>{roles[r].powers.map((o) => powers[o].name).join(', ')}</small>
              </button>
            ))}
            <em>
              {v?.crew.filter((c) => c.faction === f && c.ready).length || ''}
              {v?.crew.some((c) => c.faction === f && c.ready) ? ' already flying' : factions[f].motto}
            </em>
          </section>
        ))}
      </div>
      <footer>
        {saved && !lost && (
          <span>
            Welcome back, {ranks[rankOf(saved.xp)].toLowerCase()}. {saved.credits.toLocaleString('en-US')}{' '}
            credits.
          </span>
        )}
        {lost && <span className="is-bad">Changing sides leaves your ships, rank and credits behind.</span>}
        <Btn tone="primary" size="large" icon={<ArrowRight />} onClick={() => go('look')}>
          Choose your look
        </Btn>
      </footer>
    </div>
  )
}

export default function Beyonders(p: GameProps) {
  const link = useMemo(() => {
      const l = new Link()
      l.sense = Math.min(2.5, Math.max(0.3, Number(localStorage.getItem('ronda-beyonders-sense')) || 1))
      return l
    }, []),
    [, draw] = useReducer((n: number) => n + 1, 0),
    [world, setWorld] = useState<World>(),
    [feed, push] = useFeed(4.5, 4),
    [big, shout] = useState<Big>(),
    [offers, stock] = useState<JobView[]>([]),
    [lore, tale] = useState<{ title: string; text: string; pay: number }>(),
    next = useRef(0)
  const build = useCallback(
    (w: World) => {
      const frame = make(link)(w)
      // State changes during the first render are not allowed, so hand the world over right after it.
      queueMicrotask(() => setWorld(w))
      return frame
    },
    [link],
  )
  useEffect(() => link.on(draw), [link])
  const { subscribe } = p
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
        case 'pay':
          push(`+${e.n} credits · ${e.why}`, 'good')
          world?.sfx('coin', undefined, { gain: 0.5 })
          return
        case 'open':
          if (panels[e.panel]) link.open(panels[e.panel])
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
  }, [subscribe, link, push, world])
  const v = p.state as View | undefined,
    ready = !!v?.me?.ready && !!link.profile,
    close = useCallback(() => link.open(''), [link])
  // The captain left or the check ended.
  useEffect(() => {
    if (link.panel === 'check' && !v?.check) close()
  })
  // Being knocked out or beamed away closes whatever is open.
  const gone = !!v?.me && (v.me.down > 0 || !!v.me.beam)
  useEffect(() => {
    if (gone) close()
  }, [gone, close])
  const at = v ? { v, link, send: p.send, close } : undefined
  return (
    <div className="by">
      <Stage p={p} build={build} />
      <Light link={link} />
      {/* Before choosing a side there is no profile yet, so the accent falls back to gold. */}
      <Hud
        skin="tech"
        accent={link.profile && ready ? factions[link.profile.faction].ink : '#f7c96b'}
        audio={world?.audio}
        className="by-hud"
      >
        {!ready || !at ? (
          world && v?.me && <Enlist key={link.profile ? 'back' : 'new'} p={p} v={v} saved={link.profile} />
        ) : (
          <>
            {link.panel !== 'yard' && <Play v={at.v} link={link} feed={feed} big={big} me={p.me.id} />}
            {link.panel === 'map' && <GalaxyMap {...at} />}
            {link.panel === 'jobs' && <Missions {...at} offers={offers} />}
            {link.panel === 'yard' && <Shipyard {...at} />}
            {link.panel === 'shop' && <Shop {...at} />}
            {link.panel === 'crew' && <Crew {...at} me={p.me.id} />}
            {link.panel === 'check' && <Inspection {...at} />}
            {link.panel === 'arcade' && <Arcade close={close} />}
            {link.panel === 'help' && <Help close={close} link={link} />}
            {link.panel === 'lore' && lore && (
              <Modal title={lore.title} close={close}>
                <p className="by-lore">{lore.text}</p>
                {lore.pay > 0 && <p className="by-note">Worth {lore.pay} credits.</p>}
              </Modal>
            )}
            {link.panel === 'wardrobe' && link.profile && (
              <Closet p={p} profile={link.profile} close={close} />
            )}
            {at.v.over && (
              <Modal
                title={
                  at.v.over.winner ? `The ${factions[at.v.over.winner].name} won the war` : 'The war is over'
                }
                footer={
                  <Btn tone="primary" onClick={p.leave}>
                    Leave the galaxy
                  </Btn>
                }
              >
                <p className="by-lore">
                  {at.v.over.winner === link.profile?.faction
                    ? 'Your side holds the lanes.'
                    : 'The lanes belong to somebody else now.'}
                </p>
              </Modal>
            )}
          </>
        )}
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
