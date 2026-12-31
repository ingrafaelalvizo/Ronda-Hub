import {
  Bird,
  Ear,
  EarOff,
  Fish,
  Heart,
  LifeBuoy,
  MoveDown,
  Radar,
  Rocket,
  Ship,
  Target,
  Volume2,
  Wind,
  type LucideIcon,
} from 'lucide-react'
import type { CSSProperties, ReactNode } from 'react'
import type { Player } from '../../packages/game-sdk'
import type { Sound } from '../common/audio'
import { distance, inks, timeCode } from '../common/net'
import { Banner, Coach, Countdown, Hud as Frame, Key, Slot } from '../common/ui'
import {
  bolts,
  bloomTime,
  eventAt,
  exit,
  kelp,
  pools,
  radius,
  rocks,
  stormAt,
  whaleTime,
  type Beacon,
  type Cache,
  type Point,
  type Swimmer,
} from './lagoon'
import './reef.css'

type View = {
  t: number
  boat: number
  goal: number
  spots: Beacon[]
  noise: (Point & { r?: number })[]
  a: Swimmer[]
  caches: Cache[]
  parts: (Point & { id: number })[]
  snacks: Point[]
  catches: number
  aboard: number
  total: number
  scan: boolean
  fear: number
}
const vars = (o: Record<string, string | number>) => o as CSSProperties
const closest = <P extends Point>(list: P[], me: Point) =>
  list.reduce<P | undefined>((m, p) => (!m || distance(p, me) < distance(m, me) ? p : m), undefined)

function Tool({
  k,
  icon: Icon,
  name,
  left,
  full,
  on,
  dim,
}: {
  k: string
  icon: LucideIcon
  name: string
  left: number
  full: number
  on?: boolean
  dim?: boolean
}) {
  const wait = left > 0.05
  return (
    <div
      className={'reef-tool' + (wait ? ' is-wait' : '') + (on ? ' is-on' : '') + (dim ? ' is-dim' : '')}
      style={vars({ '--f': wait ? left / full : 0 })}
    >
      <i>
        <Icon size={23} strokeWidth={2.4} />
        {wait && <b>{Math.ceil(left)}</b>}
      </i>
      <Key>{k}</Key>
      <span>{name}</span>
    </div>
  )
}
// Edge-of-view pointer around the swimmer.
function Pointer({ me, to, tone, children }: { me: Point; to?: Point; tone: string; children: ReactNode }) {
  if (!to) return null
  const d = distance(me, to)
  if (d < 11) return null
  const a = Math.atan2(to.x - me.x, to.z - me.z)
  return (
    <div className="reef-pointer" style={vars({ '--x': Math.sin(a), '--y': Math.cos(a), '--tone': tone })}>
      <svg viewBox="-12 -12 24 24" style={{ rotate: Math.PI - a + 'rad' }}>
        <path d="M0-10 8 6 0 2-8 6z" />
      </svg>
      <span>
        {children}
        {Math.round(d)} m
      </span>
    </div>
  )
}
function Dial({ me }: { me: Swimmer }) {
  const arc = (from: number, to: number, r = 40) => {
    const p = (f: number) => {
      const a = f * Math.PI * 2 - Math.PI / 2
      return (Math.cos(a) * r).toFixed(2) + ' ' + (Math.sin(a) * r).toFixed(2)
    }
    return `M${p(from)}A${r} ${r} 0 ${to - from > 0.5 ? 1 : 0} 1 ${p(to)}`
  }
  return (
    <div className="reef-dial" key={me.zone}>
      <svg viewBox="-50 -50 100 100">
        <circle r="40" />
        <path className="is-good" d={arc(me.zone, me.zone + 0.17)} />
        <path className="is-great" d={arc(me.zone, me.zone + 0.055)} />
        <line y1="-29" y2="-49" style={{ rotate: me.ring + 'turn' }} />
      </svg>
      <Key>Space</Key>
    </div>
  )
}
export default function Hud({
  s,
  me,
  audio,
  players,
  wreck,
}: {
  s: View
  me: Swimmer
  audio?: Sound
  players: Player[]
  wreck: boolean
}) {
  const hunter = me.shark,
    gull = me.lost || me.safe,
    fixed = s.spots.filter((b) => b.done === 1).length,
    end = s.boat ? Math.min(180, s.boat + 38) : 180,
    left = Math.max(0, end - s.t),
    live = s.a.filter((q) => !q.lost && !q.safe),
    foe = closest(
      live.filter((q) => q.shark !== hunter),
      me,
    ),
    down = closest(
      live.filter((q) => q.bleed > 0 && q.id !== me.id && !q.shark),
      me,
    ),
    todo = closest(
      s.spots.filter((b) => b.done < 1),
      me,
    ),
    crate = closest(s.parts, me),
    heard = closest(s.noise, me),
    saving = !hunter && down && distance(down, me) < 3.2,
    fixing = !hunter && !s.boat && todo && distance(todo, me) < 3.3
  const team = s.a.filter((q) => !q.shark && q.id !== me.id)
  const who = (id: string) => players.find((p) => p.id === id)?.name ?? 'Bot'

  let prompt: { k?: string; text: string; f?: number; tone?: string } | undefined
  if (s.t >= 3) {
    if (me.lost)
      prompt =
        me.wind || s.boat
          ? { text: 'Help your crew: spot the shark and bomb it' }
          : { text: 'Catch ' + (3 - me.snack) + ' golden fish to swim again' }
    else if (me.safe) prompt = { text: 'You are safe. Annoy the shark from above' }
    else if (me.stun) prompt = { text: 'Stunned', f: 1 - me.stun / 3.6, tone: 'bad' }
    else if (me.bleed) {
      const alone = !live.some((q) => !q.shark && !q.bleed)
      prompt =
        alone && !me.wind
          ? { k: 'E', text: 'Hold to catch your breath', f: me.rescue / 1.22, tone: 'bad' }
          : { text: 'Hold on! ' + Math.ceil(me.bleed) + ' s', f: me.rescue / 1.22, tone: 'bad' }
    } else if (hunter) {
      if (me.dive) prompt = { k: 'Space', text: 'Breach' }
      else if (foe && !me.emerge && !me.leap && !me.cooldownBite && distance(foe, me) < 5)
        prompt = { k: 'E', text: foe.bleed ? 'Finish' : 'Bite' }
    } else if (saving)
      prompt = { k: 'E', text: 'Hold to revive and tow', f: down.rescue / 1.22, tone: 'good' }
    else if (fixing)
      prompt = {
        k: 'E',
        text: me.part >= 0 ? 'Fit the battery' : me.working >= 0 ? 'Repairing' : 'Hold to repair',
        f: todo.done,
        tone: 'good',
      }
    else if (me.part >= 0) prompt = { text: 'Take the battery to a beacon' }
    else if (!s.boat && crate && distance(crate, me) < 2.8) prompt = { k: 'E', text: 'Carry battery' }
  }
  const age = (from: number, long = 3.4) => s.t >= from && s.t < from + long
  const banner = age(0, 4.2) ? (
    <Banner
      id="role"
      tone={hunter ? 'bad' : 'accent'}
      title={hunter ? 'You are the shark' : 'Fix ' + s.goal + ' beacons'}
      sub={
        hunter
          ? 'Listen for noise and catch every diver'
          : 'Then reach the lifeboat. Something is hunting you'
      }
    />
  ) : s.boat && age(s.boat) ? (
    <Banner
      id="boat"
      tone={hunter ? 'bad' : 'good'}
      title="The lifeboat is here"
      sub={hunter ? 'Frenzy! Stop them at the north dock' : 'Swim north! It leaves in 38 seconds'}
    />
  ) : age(eventAt.jelly) ? (
    <Banner id="jelly" title="Jellyfish bloom" sub="They sting everyone" />
  ) : age(eventAt.whale) ? (
    <Banner id="whale" title="Whale passing" sub="Its song hides all noise. Ride its wake" />
  ) : !s.boat && age(stormAt) ? (
    <Banner id="storm" title="Storm" sub="Lightning reveals everyone" />
  ) : null
  const noise = me.loud > 0.8 ? 3 : me.loud > 0.5 ? 2 : me.loud > 0.1 ? 1 : 0
  return (
    <Frame audio={audio} accent="#ffd35c" className="reef-hud">
      {me.blind > 0 && <div className="reef-splat" style={{ opacity: Math.min(1, me.blind) }} />}
      <Slot at="top" className="reef-top">
        <div className={'reef-clock' + (left < 20 ? ' is-late' : '')}>
          <strong>{timeCode(left)}</strong>
          <div className="reef-lamps">
            {s.boat ? (
              <em>
                <Ship size={17} /> {s.aboard} aboard
              </em>
            ) : (
              Array.from({ length: s.goal }, (_, i) => <i key={i} className={i < fixed ? 'is-on' : ''} />)
            )}
          </div>
        </div>
      </Slot>
      <Slot at="top-left" gap={6}>
        {!hunter && !gull && (
          <div className="reef-hearts" aria-label={me.health + ' of 3 hearts'}>
            {[1, 2, 3].map((n) => (
              <Heart key={n} size={27} className={me.health >= n ? 'is-on' : ''} />
            ))}
          </div>
        )}
        {hunter && (
          <div className="reef-catch">
            <Fish size={22} /> {s.catches} of {s.total}
          </div>
        )}
        {team.map((q) => (
          <div key={q.id} className={'reef-mate' + (q.bleed ? ' is-down' : q.lost ? ' is-out' : '')}>
            <i style={{ background: '#' + inks[q.paint % inks.length].toString(16).padStart(6, '0') }} />
            {who(q.id)}
            <em>
              {q.safe
                ? 'Aboard'
                : q.lost
                  ? 'Gull'
                  : q.bleed
                    ? Math.ceil(q.bleed) + ' s'
                    : '♥'.repeat(Math.max(0, q.health))}
            </em>
          </div>
        ))}
      </Slot>
      {banner}
      <Countdown left={3 - s.t} go={hunter ? 'Hunt!' : 'Swim!'} />
      {s.t >= 3 && !me.bleed && (
        <>
          {!hunter && !gull && (
            <Pointer me={me} to={s.boat ? exit : todo} tone={s.boat ? '#8dffa8' : '#ffd35c'}>
              {null}
            </Pointer>
          )}
          {!hunter && (
            <Pointer me={me} to={down} tone="#ff9bd0">
              {null}
            </Pointer>
          )}
          {!hunter && (
            <Pointer me={me} to={foe} tone="#ff6a5e">
              {null}
            </Pointer>
          )}
          {hunter && (
            <Pointer
              me={me}
              to={foe ?? heard ?? (s.boat ? exit : undefined)}
              tone={foe ? '#ff6a5e' : '#ffd76a'}
            >
              {null}
            </Pointer>
          )}
          {me.lost && (
            <Pointer me={me} to={closest(s.snacks, me)} tone="#ffd65a">
              {null}
            </Pointer>
          )}
        </>
      )}
      <div className="reef-near">
        {me.until > s.t && (
          <p key={me.fx + me.until} className="reef-toast">
            {me.fx}
          </p>
        )}
        {me.ring > 0 && <Dial me={me} />}
      </div>
      {prompt && (
        <div className={'reef-prompt' + (prompt.tone ? ' is-' + prompt.tone : '')}>
          <span>
            {prompt.k && <Key>{prompt.k}</Key>}
            {prompt.text}
          </span>
          {prompt.f !== undefined && (
            <b>
              <i style={{ width: Math.min(100, Math.max(0, prompt.f * 100)) + '%' }} />
            </b>
          )}
        </div>
      )}
      <Slot at="bottom" row gap={12} className="reef-tools">
        {gull ? (
          <>
            <Tool k="Space" icon={Volume2} name="Squawk" left={me.skill} full={8} />
            <Tool k="Q" icon={MoveDown} name="Bomb" left={me.charge} full={9} />
          </>
        ) : hunter ? (
          <>
            <Tool k="E" icon={Fish} name="Bite" left={me.cooldownBite} full={1.07} dim={!!me.emerge} />
            <Tool k="Q" icon={MoveDown} name="Dive" left={me.charge} full={12} on={!!me.dive} />
            <Tool
              k="Space"
              icon={Rocket}
              name={me.dive ? 'Breach' : 'Charge'}
              left={me.dive ? 0 : me.skill}
              full={4.1}
              on={!!me.dive}
            />
            <Tool k="F" icon={Radar} name="Sonar" left={me.cooldown} full={14} on={!!me.scan} />
          </>
        ) : (
          <>
            <Tool
              k="Q"
              icon={Target}
              name="Harpoon"
              left={me.charge}
              full={16}
              on={!me.charge && !!foe && distance(foe, me) < radius}
            />
            <Tool k="Space" icon={Bird} name="Decoy" left={me.ring ? 0 : me.skill} full={9} />
            <Tool k="F" icon={LifeBuoy} name="Raft" left={me.raft ? 0 : me.tired} full={19} on={!!me.raft} />
            <Tool k="C" icon={Wind} name="Sprint" left={0} full={1} on={me.sprint} dim={me.air < 0.18} />
          </>
        )}
      </Slot>
      {!hunter && !gull && (
        <div className="reef-self">
          <div
            className={'reef-air' + (me.air < 0.25 ? ' is-low' : '')}
            style={{ opacity: me.air > 0.98 ? 0 : 1 }}
          >
            <i style={{ width: me.air * 100 + '%' }} />
          </div>
          <div className={'reef-noise n' + noise}>
            {me.hid ? <EarOff size={16} /> : <Ear size={16} />}
            {me.hid ? 'Hidden' : ['Silent', 'Quiet', 'Loud', 'Very loud'][noise]}
          </div>
        </div>
      )}
      {hunter && me.guard > 0 && !me.stun && (
        <div className="reef-self reef-guard">Stun proof {Math.ceil(me.guard)} s</div>
      )}
      <div className="reef-coach" hidden={gull || me.bleed > 0}>
        <Coach
          id={hunter ? 'aleta-shark-2' : 'aleta-crew-2'}
          steps={
            hunter
              ? [
                  {
                    text: 'Swim. Yellow ripples are noise',
                    keys: 'W A S D',
                    done: s.t > 7 && Math.hypot(me.vx, me.vz) > 6,
                  },
                  { text: 'Dive, then breach out of the water', keys: 'Q Space', done: me.leap > 0 },
                  { text: 'Bite a diver', keys: 'E', done: me.score >= 45 },
                ]
              : [
                  { text: 'Swim to the yellow arrow', keys: 'W A S D', done: !!fixing || fixed > 0 },
                  {
                    text: 'Hold to repair. Hit the dial in the green for a boost',
                    keys: 'E',
                    done: fixed > 0,
                  },
                  {
                    text: 'Swim quietly or hide in kelp when your heart beats',
                    keys: 'Shift',
                    done: me.silent,
                  },
                  {
                    text: 'Shoot the shark up close. Wait for its attack for a longer stun',
                    keys: 'Q',
                    done: me.charge > 0,
                  },
                ]
          }
        />
      </div>
      <svg className="reef-map" viewBox="-62 -54 124 108" aria-label="Lagoon map">
        {kelp.map(([x, z, d], i) => (
          <circle key={i} cx={x} cy={z} r={d} fill="#7fb04a99" />
        ))}
        {pools.map((q) => (
          <circle key={q.x} cx={q.x} cy={q.z} r={3.4} fill="none" stroke="#bdf4ff88" strokeWidth="1" />
        ))}
        {rocks(wreck).map(([x, z, d], i) => (
          <circle key={i} cx={x} cy={z} r={d} fill={d < 1 ? '#c79a6a' : '#f0dba8'} />
        ))}
        {s.t > eventAt.jelly && s.t < eventAt.jelly + bloomTime && (
          <rect x={-102 + (s.t - eventAt.jelly) * 4.1} y="-54" width="38" height="108" fill="#ff86d038" />
        )}
        {s.t > eventAt.whale && s.t < eventAt.whale + whaleTime && (
          <path d="M32-54C22-10 24 20 30 54" stroke="#9fd8ff77" strokeWidth="5" fill="none" />
        )}
        {!hunter &&
          s.caches.map((c) => (
            <rect
              key={c.x}
              x={c.x - 1.5}
              y={c.z - 1.5}
              width="3"
              height="3"
              rx=".6"
              fill={c.kind === 'med' ? '#ff8b8b' : '#74d0ff'}
            />
          ))}
        {!hunter &&
          !s.boat &&
          s.parts.map((c) => (
            <rect key={c.id} x={c.x - 1.8} y={c.z - 1.3} width="3.6" height="2.6" fill="#7dffb0" />
          ))}
        {s.snacks.map((c, i) => (
          <circle key={i} cx={c.x} cy={c.z} r="2.2" fill="#ffd65a" />
        ))}
        {!s.boat &&
          s.spots.map((q) => (
            <g key={q.x} transform={`translate(${q.x} ${q.z})`}>
              <circle
                r="3.1"
                fill="#0b2a3f"
                stroke={q.done === 1 ? '#7dffb0' : '#ffd35c'}
                strokeWidth="1.3"
              />
              {q.done === 1 && <circle r="1.7" fill="#7dffb0" />}
            </g>
          ))}
        {s.boat > 0 && <rect x="-5" y={exit.z - 2.5} width="10" height="5" rx="2" fill="#8dffa8" />}
        {s.noise.map((n, i) => (
          <circle key={i} cx={n.x} cy={n.z} className="reef-ping" r="5" />
        ))}
        {s.a
          .filter((q) => !q.safe)
          .map((q) => (
            <path
              key={q.id}
              transform={`translate(${q.x} ${q.z}) rotate(${180 - (q.dir * 180) / Math.PI}) scale(${q.id === me.id ? 1.25 : 1})`}
              d="M0-4 3 3.4 0 1.8-3 3.4z"
              fill={q.shark ? '#ff5648' : q.bleed ? '#ff9bd0' : q.lost ? '#ffffff88' : '#ffffff'}
              stroke={q.id === me.id ? '#ffd35c' : '#0b2a3f'}
              strokeWidth={q.id === me.id ? 1.2 : 0.7}
            />
          ))}
      </svg>
      {bolts(s.boat).some((b) => s.t >= b && s.t < b + 1) && (
        <span className="reef-sr" role="status">
          Lightning reveals everyone
        </span>
      )}
    </Frame>
  )
}
