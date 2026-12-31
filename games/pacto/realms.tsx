import {
  Castle,
  Check,
  ChevronRight,
  Coins,
  Crown,
  Flag,
  Handshake,
  Heart,
  Hourglass,
  Map,
  Swords,
  Users,
} from 'lucide-react'
import { timeCode } from '../common/net'
import { Btn, Panel } from '../common/ui'
import { Face, ink } from './face'
import {
  firstBuilds,
  titles,
  rulers,
  mission,
  works,
  type Build,
  type MapCity,
  type TownView,
} from './shared'
import type { Send } from './panels'

function Hearts({ n }: { n: number }) {
  return (
    <span
      className="rc-hearts"
      aria-label={n + ' of 3 castle hearts'}
      title={n + ' successful raids left before annexation'}
    >
      {[1, 2, 3].map((i) => (
        <Heart
          key={i}
          size={12}
          fill={i <= n ? '#c84336' : '#d9c79e'}
          strokeWidth={1.6}
          color={i <= n ? '#8c2d23' : '#a99271'}
        />
      ))}
    </span>
  )
}

const instruction: Partial<Record<Build, string>> = {
  home: 'Place your free house on a glowing plot. Four settlers and a town hall will arrive.',
  field: 'Place a farm to feed your settlers. Farms beside each other produce more grain.',
  woodmill: 'Place a sawmill for a steady wood supply. Save wood for houses and the barracks.',
}

export function Founding({ v, choose, job }: { v: TownView; choose: (k: Build) => void; job?: Build }) {
  const home = v.mine,
    land = v.all[home.id],
    built = home.founded,
    next = firstBuilds.find((k) => !built.includes(k))
  return (
    <Panel className="rc-founding">
      <header>
        <Face id={home.id} size={44} mood="happy" />
        <div>
          <small>Private settlement</small>
          <strong>{titles[home.id]}</strong>
        </div>
      </header>
      <div className="rc-reveal-clock">
        <Hourglass size={16} />
        River opens in <b>{timeCode(v.reveal - v.seconds)}</b>
      </div>
      <p>
        {next
          ? instruction[next]
          : v.goal === 'wonder'
            ? 'Build a quarry, then spend stone on monuments.'
            : v.goal === 'guard'
              ? 'Stock 8 stone and 5 wood to build a bridge when the river opens.'
              : v.all.length === 1
                ? 'Gather supplies and build houses to welcome more settlers.'
                : 'Gather supplies and train guards at the barracks before other kingdoms appear.'}
      </p>
      {next ? (
        <div className="rc-free-list">
          {firstBuilds.map((k, i) => {
            const done = built.includes(k)
            return (
              <button
                key={k}
                type="button"
                disabled={done || (i > 0 && !built.includes('home'))}
                aria-pressed={job === k}
                onClick={() => choose(k)}
              >
                {done ? <Check size={16} /> : <kbd>{i + 1}</kbd>}
                {works[k].title}
                <span>{done ? 'Built' : 'Free'}</span>
              </button>
            )
          })}
        </div>
      ) : (
        <Wealth city={land} />
      )}
    </Panel>
  )
}
function Wealth({ city }: { city: MapCity }) {
  return (
    <div
      className="rc-wealth"
      title="Economy is your gold plus one point per three other goods. Each inhabitant adds one more point."
    >
      <div>
        <Coins size={17} />
        <b>{city.economy}</b>
        <small>Economy</small>
      </div>
      <span>+</span>
      <div>
        <Users size={17} />
        <b>{city.population}</b>
        <small>People</small>
      </div>
      <span>=</span>
      <div>
        <Crown size={17} />
        <b>{city.economy + city.population}</b>
        <small>Prosperity</small>
      </div>
    </div>
  )
}
const name = (t: MapCity) => (t.ai ? rulers[t.id] : t.owners.join(', ') || titles[t.id])
export function Rivals({ v, visit }: { v: TownView; visit: (id: number) => void }) {
  const capitals = v.all.filter((t) => !t.hidden && t.crown === t.id)
  const all = capitals.sort(
    (a, b) => b.score - a.score || b.economy + b.population - a.economy - a.population || a.id - b.id,
  )
  const standing = v.goal === 'standing',
    classic = v.goal === 'guard' || v.goal === 'wonder'
  return (
    <Panel className="rc-rivals">
      <header>
        <Crown size={17} />
        <strong>{standing ? 'Kingdoms' : mission[v.goal]}</strong>
        <span>{timeCode(v.limit - v.seconds)}</span>
      </header>
      <small className="rc-legend">
        {standing ? 'Most lands wins at time' : classic ? 'First to ' + v.target : 'Economy + people'}
      </small>
      {all.map((t) => {
        const mine = t.id === v.mine.id
        return (
          <button
            type="button"
            key={t.id}
            className={mine ? 'is-me' : ''}
            onClick={() => visit(t.id)}
            aria-label={'Visit ' + titles[t.id]}
            title={name(t)}
          >
            <Face id={t.id} size={32} mood={t.hearts === 1 ? 'angry' : t.ally ? 'happy' : 'calm'} />
            <span>
              <b>{titles[t.id]}</b>
              {!mine && t.ally && <Handshake size={13} />}
              <small>
                <Hearts n={t.hearts} />
                {mine ? 'You' : name(t)}
              </small>
            </span>
            <em>
              {t.score}
              {standing && <Flag size={13} />}
            </em>
            <ChevronRight size={13} />
          </button>
        )
      })}
      {all.length > 1 && !v.eliminated && <small className="rc-legend">Choose a ruler to ally or raid</small>}
    </Panel>
  )
}

export function Embassy({
  v,
  id,
  teams,
  send,
  orders,
}: {
  v: TownView
  id: number
  teams: boolean
  send: Send
  orders: (page: 'treaty' | 'raid') => void
}) {
  const home = v.mine,
    t = v.all[id]
  if (!t || t.hidden || t.crown !== t.id) return <p>That kingdom has fallen.</p>
  const deal = v.deals.find((d) => d.a === id || d.b === id)
  const pact = v.deals.some((d) => d.live && d.clause === 'union')
  const blocked = deal?.live && (deal.clause === 'shield' || deal.clause === 'union')
  const more = t.economy + t.population - v.all[home.id].economy - v.all[home.id].population
  return (
    <>
      <div className="rc-speech">
        <Face id={id} size={60} mood={t.ally ? 'happy' : t.hearts === 1 ? 'angry' : 'calm'} />
        <div>
          <strong>{name(t)}</strong>
          <div className="rc-castle">
            <Hearts n={t.hearts} /> <Map size={14} /> {t.lands.length}{' '}
            {t.lands.length === 1 ? 'land' : 'lands'}
          </div>
        </div>
      </div>
      <Wealth city={t} />
      <p className="rc-note">
        {more === 0
          ? 'Your kingdoms are equally prosperous.'
          : Math.abs(more) + ' prosperity ' + (more > 0 ? 'ahead of' : 'behind') + ' your kingdom.'}{' '}
        {t.ally
          ? 'Your ally shares vision and victory.'
          : 'Each successful raid removes one heart. Take the last heart to claim every land.'}
      </p>
      {t.shieldUntil > v.seconds && <b className="is-good">Protected for {t.shieldUntil - v.seconds}s</b>}
      {!teams && !t.ally && !pact && !deal && (
        <Btn
          tone="primary"
          icon={<Handshake size={18} />}
          onClick={() =>
            send({
              type: 'offer',
              to: id,
              clause: 'union',
              give: 'wood',
              take: 'food',
              qty: 0,
              get: 0,
              duration: 120,
            })
          }
        >
          Invite to ally
        </Btn>
      )}
      {!t.ally && !blocked && (
        <Btn tone="danger" icon={<Swords size={18} />} onClick={() => orders('raid')}>
          Plan a raid
        </Btn>
      )}
      <Btn icon={<Handshake size={17} />} onClick={() => orders('treaty')}>
        {deal
          ? deal.live
            ? 'View treaty'
            : deal.a === home.id
              ? 'Offer sent · review'
              : 'Review offer'
          : 'Negotiate a treaty'}
      </Btn>
    </>
  )
}

export function Domains({
  v,
  active,
  select,
}: {
  v: TownView
  active: number
  select: (id: number) => void
}) {
  const lands = v.all.filter((t) => t.crown === v.mine.id && !t.hidden)
  if (lands.length < 2) return null
  return (
    <div className="rc-domains" aria-label="Your lands">
      {lands.map((t) => (
        <button
          type="button"
          key={t.id}
          aria-pressed={active === t.id}
          onClick={() => select(t.id)}
          title="Build here using the shared treasury"
        >
          {t.id === v.mine.id ? <Castle size={15} /> : <Flag size={15} fill={ink(v.mine.id)} />}{' '}
          {titles[t.id]}{' '}
          <small>
            <Users size={12} /> {t.people}
          </small>
        </button>
      ))}
    </div>
  )
}
