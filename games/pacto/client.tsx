import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import {
  Castle,
  Crown,
  PackageOpen,
  Droplets,
  Hammer,
  Handshake,
  House,
  Landmark,
  Megaphone,
  Pickaxe,
  Save,
  Shield,
  Smile,
  Sprout,
  Store,
  Swords,
  TowerControl,
  Trash2,
  TreePine,
  Users,
  Waypoints,
  X,
} from 'lucide-react'
import type { GameProps } from '../../packages/game-sdk'
import { Stage } from '../common/stage'
import { timeCode } from '../common/net'
import { Btn, Feed, Hud, Panel, Slot, useFeed } from '../common/ui'
import { Face, ink } from './face'
import {
  Alarm,
  Finale,
  MarketPanel,
  MiniMap,
  Price,
  RaidPanel,
  Story,
  TreatyPanel,
  goodIcon,
  type Send,
} from './panels'
import { Domains, Embassy, Founding, Rivals } from './realms'
import { Controls, builder } from './scene'
import {
  banners,
  bridgeCost,
  canPay,
  cap,
  cheers,
  firstBuilds,
  gathering,
  friends,
  idle,
  jobs,
  labels,
  levelCost,
  output,
  pitch,
  plot,
  preview,
  priceFor,
  producers,
  repairCost,
  resources,
  season,
  seasons,
  side,
  span,
  stances,
  storage,
  titles,
  works,
  type Banner,
  type Build,
  type Raid,
  type Stance,
  type TownView,
} from './shared'
import './style.css'

const icons = {
  home: House,
  field: Sprout,
  woodmill: TreePine,
  mine: Pickaxe,
  market: Store,
  road: Waypoints,
  barracks: Swords,
  tower: TowerControl,
  wall: Shield,
  wonder: Landmark,
}
type Page = 'embassy' | 'raid' | 'treaty' | 'market' | 'banner' | 'menu'
const face = (mood: number) => (mood >= 75 ? '😄' : mood >= 50 ? '🙂' : mood >= 35 ? '😐' : '😠')
// Element that follows a point of the world.
function Pinned({
  ctl,
  id,
  x,
  y,
  z,
  children,
  className = '',
}: {
  ctl: Controls
  id: string
  x: number
  y: number
  z: number
  children: ReactNode
  className?: string
}) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    ctl.pins.set(id, { el: ref.current!, x, y, z })
    return () => void ctl.pins.delete(id)
  }, [ctl, id, x, y, z])
  return (
    <div ref={ref} className={'rc-pin ' + className}>
      <div>{children}</div>
    </div>
  )
}
function Stocks({ v, town }: { v: TownView; town: number }) {
  const c = v.all[town]?.city ?? v.mine,
    free = idle(c)
  return (
    <div className="rc-stocks">
      {resources.map((k) => {
        const Icon = goodIcon[k],
          low = v.mine.net[k] < 0 && c.stock[k] < -v.mine.net[k] * 4
        return (
          <div
            key={k}
            className={(low ? 'is-low ' : '') + 'is-' + k}
            data-tip={labels[k] + ', change every 6 s. Room for ' + storage(v.mine)}
          >
            <Icon size={20} />
            <b key={c.stock[k]}>{c.stock[k]}</b>
            <small className={v.mine.net[k] < 0 ? 'is-bad' : ''}>
              {c.stock[k] >= storage(v.mine)
                ? 'full'
                : (v.mine.net[k] >= 0 ? '+' : '−') + Math.abs(v.mine.net[k])}
            </small>
          </div>
        )
      })}
      <div
        data-tip={free ? free + ' without work' : 'People and housing'}
        className={c.people > 0 && c.people >= cap(c) ? 'is-low' : ''}
      >
        <Users size={20} />
        <b>{c.people}</b>
        <small>/{cap(c)}</small>
        {free > 0 && <em>{free} idle</em>}
      </div>
      {c.founded.includes('home') && (
        <div
          data-tip="Happiness. Over 75 grows faster, under 35 works slower"
          className={c.mood < 35 ? 'is-low' : ''}
        >
          <i>{face(c.mood)}</i>
          <b>{c.mood}</b>
        </div>
      )}
      <div data-tip="Guards at home">
        <Shield size={20} />
        <b>{v.mine.militia}</b>
        {v.mine.training.length > 0 && <small>+{v.mine.training.length}</small>}
      </div>
    </div>
  )
}
function Inspect({
  v,
  town,
  index,
  send,
  close,
}: {
  v: TownView
  town: number
  index: number
  send: Send
  close: () => void
}) {
  const c = v.all[town]?.city ?? v.mine,
    tile = c.plots[index]
  if (!tile) return null
  const level = c.levels[index] + 1,
    job = producers[tile],
    broken = c.broken.includes(index),
    year = season(v.seconds, v.limit),
    title = tile === 'hall' ? 'Town hall' : works[tile].title
  const top = tile === 'wonder' || level >= 3,
    capped = tile !== 'hall' && level >= c.tier
  const friend = friends[tile]
  return (
    <Panel className="rc-inspect">
      <header>
        <strong>{title}</strong>
        <span className="rc-pips">
          {[1, 2, 3].map((n) => (
            <i key={n} className={n <= level ? 'is-on' : ''} />
          ))}
        </span>
        <Btn size="small" tone="ghost" aria-label="Close" onClick={close} icon={<X size={15} />} />
      </header>
      {broken ? (
        <>
          <p>Burned out. It does nothing until you repair it.</p>
          <Btn
            tone="primary"
            icon={<Hammer size={15} />}
            disabled={!canPay(c, repairCost)}
            onClick={() => send({ type: 'repair', town, index })}
          >
            Repair <Price cost={repairCost} stock={c.stock} />
          </Btn>
        </>
      ) : (
        <>
          <p>
            {job ? (
              <>
                <b>
                  +{output(c, index, year)} {labels[job.good].toLowerCase()}
                </b>{' '}
                every 6 s.
                {friend && ' Likes a ' + works[friend[0]].title.toLowerCase() + ' next door.'}
              </>
            ) : tile === 'hall' ? (
              c.tier < 3 ? (
                'The next level opens a new row of land and better buildings.'
              ) : (
                'The pride of the river.'
              )
            ) : tile === 'home' ? (
              'Room for ' + 4 * level + ' people.'
            ) : tile === 'barracks' ? (
              v.mine.training.length + ' of 4 in training.'
            ) : (
              works[tile].hint + '.'
            )}
          </p>
          {job && (
            <div className="rc-crew">
              <span>Workers</span>
              {[1, 2, 3].map((n) => (
                <button
                  key={n}
                  type="button"
                  aria-label={n + ' workers'}
                  aria-pressed={c.crew[index] >= n}
                  disabled={n - c.crew[index] > idle(c)}
                  onClick={() => send({ type: 'staff', town, index, crew: c.crew[index] === n ? n - 1 : n })}
                >
                  <Users size={15} />
                </button>
              ))}
              <small>{c.crew[index] > 2 ? 'Overtime, less happiness' : idle(c) + ' free'}</small>
            </div>
          )}
          <div className="rc-row">
            {tile === 'barracks' && (
              <Btn tone="primary" onClick={() => send({ type: 'train' })} k="G">
                Train guard
              </Btn>
            )}
            {!top && (
              <Btn
                tone="primary"
                disabled={capped || !canPay(c, levelCost(level))}
                onClick={() => send({ type: 'upgrade', town, index })}
                k="U"
              >
                {capped ? (
                  'Needs a better hall'
                ) : (
                  <>
                    Upgrade <Price cost={levelCost(level)} stock={c.stock} />
                  </>
                )}
              </Btn>
            )}
            {tile !== 'hall' && (
              <Btn
                tone="ghost"
                aria-label="Clear plot"
                tip="Clear plot"
                icon={<Trash2 size={15} />}
                onClick={() => {
                  send({ type: 'clear', town, index })
                  close()
                }}
              />
            )}
          </div>
        </>
      )}
    </Panel>
  )
}
export default function Client(p: GameProps) {
  const v = p.state as unknown as TownView,
    c = v.mine
  const [district, focus] = useState(c.id)
  const site = (!v.eliminated && v.all[district]?.crown === c.id && v.all[district].city) || c
  const initial = !site.founded.includes('home')
  const settle = v.phase === 'settle',
    playing = !v.eliminated && !v.locked
  const nextFree = firstBuilds.find((k) => !site.founded.includes(k))
  const wait = Math.max(0, c.gatherAt - v.seconds)
  const ctl = useMemo(() => new Controls(), []),
    build3d = useMemo(() => builder(ctl), [ctl])
  const [ready, setReady] = useState(false),
    [job, setJob] = useState<Build>(),
    [selected, select] = useState(-1),
    [hover, setHover] = useState(-1),
    [page, open] = useState<Page>(),
    [friend, meet] = useState<number>(),
    [bubble, setBubble] = useState<{ town: number; text: string; n: number }>(),
    [feed, push] = useFeed(4.2, 4)
  const latest = useRef(v)
  latest.current = v
  const { send } = p
  const gather = () => {
    if (wait || !c.founded.includes('home') || !playing) return
    send({ type: 'gather' })
    ctl.audio?.play('success')
  }

  const choose = useCallback(
    (next?: Build) => {
      setJob(next)
      ctl.build = next
      if (next) {
        select(-1)
        open(undefined)
      }
    },
    [ctl],
  )
  const look = (id: number) => ctl.look(Math.floor(id / 2) * span, side(id) * 13, 34)
  const visit = (id: number) => {
    const town = v.all[id]
    if (!town || town.hidden) return
    choose()
    select(-1)
    look(id)
    if (town.crown === c.id || !playing) {
      open(undefined)
      if (playing) focus(id)
    } else {
      meet(town.crown)
      open('embassy')
    }
  }
  const pickBuild = (k: Build) => {
    if (!playing || (initial && k !== 'home')) return
    if (friend != null && page && page !== 'menu') look(site.id)
    choose(job === k && k !== nextFree ? undefined : k)
  }
  // The next free building follows each confirmed placement, even in shared cities.
  useEffect(() => {
    if (playing && nextFree) choose(nextFree)
  }, [site.id, nextFree, playing, choose])
  useEffect(() => {
    if (!playing) {
      choose()
      open(undefined)
      select(-1)
    }
  }, [playing, choose])
  const oldPhase = useRef(v.phase),
    oldLands = useRef(v.all.filter((t) => t.crown === c.id && !t.hidden).map((t) => t.id))
  useEffect(() => {
    const previous = oldPhase.current
    oldPhase.current = v.phase
    if (previous === 'settle' && v.phase === 'river') {
      ctl.audio?.play('star')
      push('The river opens · choose a ruler to ally or raid', 'good')
      // Pull back only when the builder is idle. Keep an active placement under the cursor.
      if (!job && selected < 0 && !page && !p.reducedMotion)
        ctl.look((Math.ceil(v.all.length / 2) - 1) * span * 0.5, 0, Math.min(73, 51 + v.all.length * 2), 0)
    }
    const lands = v.all.filter((t) => t.crown === c.id && !t.hidden).map((t) => t.id)
    const added = lands.find((t) => !oldLands.current.includes(t))
    if (playing && added !== undefined && added !== c.id) {
      push(titles[added] + ' joined your kingdom · build on either bank', 'good')
      ctl.audio?.play('star')
      if (!job) visit(added)
    }
    oldLands.current = lands
  }, [v.phase, v.all, c.id, playing])

  // Close to the threatened gate, turned so the walls do not hide the fight.
  const watch = (r: Raid) =>
    ctl.look(Math.floor(r.to / 2) * span + (r.lane - 2) * pitch, side(r.to) * 6, 17, 1.15)
  const show = (next: Page) => {
    if (!playing || (settle && (next === 'raid' || next === 'treaty'))) return
    open((old) => (old === next ? undefined : next))
    choose()
    select(-1)
  }
  ctl.town = site.id
  ctl.selected = selected
  ctl.ready = () => setReady(true)
  ctl.cancel = () => {
    choose()
    select(-1)
    open(undefined)
  }
  ctl.hovered = (s) => setHover(s?.town === site.id ? s.index : -1)
  ctl.place = (index, town) => {
    const target = latest.current.all[town]
    if (!job || !playing || target?.crown !== c.id || !target.city) return
    if (!canPay(c, priceFor(target.city, job))) {
      ctl.audio?.play('error')
      push('Not enough materials for a ' + works[job].title.toLowerCase(), 'bad')
      return
    }
    ctl.audio?.play('place')
    focus(town)
    send({ type: 'build', town, index, plan: job })
    if (job !== 'road' && job !== 'wall') choose()
  }
  ctl.pick = (s) => {
    if (!playing) return
    if (job) return choose()
    if (!s) return select(-1)
    const town = v.all[s.town]
    if (town.fires.some((f) => f.index === s.index))
      return send({ type: 'douse', to: s.town, index: s.index })
    if (town.crown === c.id) {
      focus(town.id)
      ctl.audio?.play('tap')
      select(town.look[s.index] ? s.index : -1)
      open(undefined)
    } else {
      visit(s.town)
    }
  }
  const raid = v.incoming[0]
  ctl.key = (k) => {
    if (k === 'Space') {
      visit(c.id)
      return
    }
    if (!playing) return
    if (k === 'KeyH') return gather()
    const n = k.startsWith('Digit') ? (Number(k.slice(5)) + 9) % 10 : -1
    if (n >= 0) return pickBuild(jobs[n])
    if (k === 'KeyR') show('raid')
    else if (k === 'KeyT') show('treaty')
    else if (k === 'KeyM') show('market')
    else if (k === 'KeyB') show('banner')
    else if (k === 'KeyG') send({ type: 'train' })
    else if (k === 'KeyU' && selected >= 0) send({ type: 'upgrade', town: site.id, index: selected })
    else if (k === 'KeyY') send({ type: 'accept' })
    else if (k === 'KeyN') send({ type: 'decline' })
    else if (k === 'KeyF' && raid) watch(raid)
    else if (raid && ['KeyZ', 'KeyX', 'KeyC'].includes(k))
      send({
        type: 'rally',
        lane: raid.lane,
        stance: (Object.keys(stances) as Stance[])[['KeyZ', 'KeyX', 'KeyC'].indexOf(k)],
      })
  }
  useEffect(
    () =>
      p.subscribe((e) => {
        const now = latest.current,
          mine = now.mine.id
        if (
          now.phase === 'settle' &&
          e.type !== 'error' &&
          [e.town, e.to, e.from, e.a, e.b].some((x) => x != null && Number(x) !== mine)
        )
          return
        ctl.event(e)
        if (e.type === 'error') {
          push(String(e.message), 'bad')
          ctl.audio?.play('error')
        } else if (e.type === 'betray')
          push(titles[Number(e.from)] + ' broke its word to ' + titles[Number(e.to)], 'bad')
        else if (e.type === 'pact')
          push(titles[Number(e.a)] + ' and ' + titles[Number(e.b)] + ' signed a treaty', 'info')
        else if (e.type === 'quest')
          push(
            Number(e.town) === mine
              ? 'Royal order filled. +18 gold'
              : titles[Number(e.town)] + ' filled the royal order',
            Number(e.town) === mine ? 'good' : 'info',
          )
        else if (e.type === 'horn' && e.to !== mine)
          push(titles[Number(e.from)] + ' marches on ' + titles[Number(e.to)], 'info')
        else if (e.type === 'cheer')
          setBubble({ town: Number(e.town), text: cheers[Number(e.n)] ?? '', n: Math.random() })
      }),
    [p.subscribe, ctl, push],
  )
  const last = v.battles.at(-1)
  const seen = useRef(last?.id ?? 0)
  useEffect(() => {
    if (!last || last.id <= seen.current) return
    seen.current = last.id
    if (last.to === c.id)
      push(
        last.won
          ? v.eliminated
            ? 'Your castle has fallen'
            : titles[last.from] + ' took a castle heart'
          : 'Lane ' + (last.lane + 1) + ' held! ' + last.defense + ' against ' + last.attack,
        last.won ? 'bad' : 'good',
      )
    else if (last.from === c.id)
      push(
        last.won
          ? v.all[last.to]?.crown === c.id
            ? 'Kingdom conquered!'
            : 'Raid won · one castle heart taken'
          : 'Raid repelled. ' + last.attack + ' against ' + last.defense,
        last.won ? 'good' : 'bad',
      )
  }, [last, c.id, push])
  const offers = v.deals.filter((t) => !t.live && t.b === c.id)
  const offered = useRef(0)
  useEffect(() => {
    const t = offers.at(-1)
    if (t && t.id > offered.current) {
      offered.current = t.id
      ctl.audio?.play('paper')
    }
  })
  const year = season(v.seconds, v.limit),
    ghost = job && hover >= 0 && !site.plots[hover] ? preview(site, hover, job, year) : undefined
  const mineBridge = v.bridges[Math.floor(c.id / 2)],
    bannerLeft = Math.max(0, c.bannerAt - v.seconds)
  const hint = job
    ? ghost
      ? [
          producers[job] && `+${ghost.own} ${labels[producers[job]!.good].toLowerCase()}`,
          ghost.gain - ghost.own > 0 && `+${ghost.gain - ghost.own} for neighbors`,
          ghost.housing > 0 && `+${ghost.housing} housing`,
          !producers[job] && !ghost.gain && !ghost.housing && works[job].hint,
        ]
          .filter(Boolean)
          .join(' · ')
      : initial
        ? 'Click any glowing plot to welcome four settlers'
        : works[job].hint
    : ''
  return (
    <div className="arc river">
      <Stage p={p} build={build3d} />
      <div className="rc-pins" ref={(el) => void (ctl.layer = el ?? undefined)}>
        {ready &&
          v.all
            .filter((t) => !t.hidden)
            .map((t) => (
              <Pinned
                key={t.id}
                ctl={ctl}
                id={'town' + t.id}
                x={Math.floor(t.id / 2) * span}
                y={4.8}
                z={side(t.id) * 12}
                className="rc-plate"
              >
                {bubble?.town === t.id && (
                  <span className="rc-cheer" key={bubble.n}>
                    {bubble.text}
                  </span>
                )}
                <b style={{ background: ink(t.crown) }}>
                  {titles[t.id]}
                  {t.crown !== t.id ? ' · ' + titles[t.crown] : ''}
                </b>
                {t.shieldUntil > v.seconds && <Shield size={14} />}
              </Pinned>
            ))}
        {ready &&
          v.all.flatMap((t) =>
            t.fires.map((f) => {
              const [x, z] = plot(t.id, f.index),
                help =
                  t.crown === c.id ||
                  t.ally ||
                  v.deals.some((d) => d.live && d.clause === 'shield' && (d.a === t.id || d.b === t.id))
              return help ? (
                <Pinned
                  key={t.id + ':' + f.index}
                  ctl={ctl}
                  id={'fire' + t.id + ':' + f.index}
                  x={x}
                  y={2.6}
                  z={z}
                  className="rc-fire"
                >
                  <button type="button" onClick={() => send({ type: 'douse', to: t.id, index: f.index })}>
                    <Droplets size={18} /> {f.heat} · {Math.max(0, f.until - v.seconds)} s
                  </button>
                </Pinned>
              ) : null
            }),
          )}
        {ready && raid && (
          <Pinned
            ctl={ctl}
            id="lane"
            x={Math.floor(c.id / 2) * span + (raid.lane - 2) * pitch}
            y={1.4}
            z={side(c.id) * 6}
            className="rc-target"
          >
            <Swords size={18} /> Lane {raid.lane + 1}
          </Pinned>
        )}
      </div>
      <Hud skin="paper" audio={ctl.audio} accent={ink(c.id)} className="rc-ui">
        <Slot at="top-left">
          {playing && <Stocks v={v} town={site.id} />}
          {v.eliminated && !v.locked && (
            <Panel className="rc-defeat">
              <strong>Your castle has fallen</strong>
              <span>
                {titles[c.crown]} rules {titles[c.id]}. Watch the remaining kingdoms.
              </span>
            </Panel>
          )}
          {playing && (
            <div className="rc-summary">
              <div className="rc-season">
                <b>{seasons[year]}</b>
                <span>{['Fields sprout', 'Farms +20%', 'Harvest, farms +35%', 'Farms −30%'][year]}</span>
                <small>
                  {settle ? 'Settlement ' + timeCode(v.reveal - v.seconds) : timeCode(v.limit - v.seconds)}
                </small>
              </div>
              {c.founded.includes('home') && (
                <button
                  className="rc-gather"
                  type="button"
                  onClick={gather}
                  disabled={!!wait}
                  aria-label="Gather supplies"
                >
                  <PackageOpen size={18} /> <kbd>H</kbd> {wait ? 'Gather in ' + wait + 's' : 'Gather'}{' '}
                  <Price cost={gathering} />
                </button>
              )}
            </div>
          )}
          {playing && <Domains v={v} active={site.id} select={visit} />}
          {v.quest && playing && !settle && (
            <Panel className="rc-quest">
              <Crown size={18} />
              <span>
                <b>
                  Royal order · {v.quest.need} {labels[v.quest.good].toLowerCase()}
                </b>
                <small>First city gets 18 gold and fame · {v.quest.until - v.seconds} s</small>
              </span>
              <Btn
                tone="primary"
                size="small"
                disabled={c.stock[v.quest.good] < v.quest.need}
                onClick={() => send({ type: 'deliver' })}
              >
                {Math.min(c.stock[v.quest.good], v.quest.need)}/{v.quest.need}
              </Btn>
            </Panel>
          )}
          {playing && <Story v={v} send={send} />}
        </Slot>
        <Slot at="top" className="rc-news">
          {raid && !v.locked && <Alarm raid={raid} v={v} send={send} look={() => watch(raid)} />}
          <Feed list={feed} />
        </Slot>
        <Slot at="top-right">
          {!page &&
            !v.locked &&
            (settle ? <Founding v={v} job={job} choose={choose} /> : <Rivals v={v} visit={visit} />)}
          {offers.length > 0 && !page && (
            <Btn
              className="rc-letter"
              onClick={() => {
                meet(offers[0].a)
                show('treaty')
              }}
              icon={<Face id={offers[0].a} mood="happy" size={34} />}
            >
              {titles[offers[0].a]} {offers[0].clause === 'union' ? 'invites you to ally' : 'sent an offer'}
            </Btn>
          )}
          {page && !v.locked && (
            <Panel
              key={page}
              className="rc-page"
              title={
                {
                  embassy: titles[friend ?? 0],
                  raid: 'Raid',
                  treaty: 'Treaties',
                  market: 'River market',
                  banner: 'Raise the banner',
                  menu: 'City council',
                }[page]
              }
              aside={
                <Btn
                  size="small"
                  tone="ghost"
                  aria-label="Close"
                  onClick={() => open(undefined)}
                  icon={<X size={16} />}
                  sound="back"
                />
              }
            >
              {page === 'embassy' && friend !== undefined && (
                <Embassy v={v} id={friend} send={send} teams={p.options.mode === 'teams'} orders={show} />
              )}
              {page === 'raid' && <RaidPanel v={v} send={send} look={look} first={friend} />}
              {page === 'treaty' && (
                <TreatyPanel v={v} send={send} first={friend} teams={p.options.mode === 'teams'} />
              )}
              {page === 'market' && <MarketPanel v={v} send={send} />}
              {page === 'banner' && (
                <>
                  <p className="rc-note">
                    {bannerLeft ? 'Ready in ' + bannerLeft + ' s' : 'Choose one. The next banner takes 70 s.'}
                  </p>
                  {(Object.keys(banners) as Banner[]).map((k) => (
                    <Btn
                      key={k}
                      disabled={!!bannerLeft}
                      onClick={() => {
                        send({ type: 'banner', kind: k })
                        open(undefined)
                      }}
                    >
                      {banners[k].name}
                      <small>{banners[k].tip}</small>
                    </Btn>
                  ))}
                </>
              )}
              {page === 'menu' && (
                <>
                  {!settle && (
                    <div className="rc-cheers">
                      {cheers.map((e, n) => (
                        <button
                          key={e}
                          type="button"
                          aria-label={'Send ' + e}
                          onClick={() => send({ type: 'cheer', n })}
                        >
                          {e}
                        </button>
                      ))}
                    </div>
                  )}
                  {settle ? (
                    <p className="rc-note">Bridges can be built after the river opens.</p>
                  ) : (
                    <>
                      <h4>
                        Bridge {Math.floor(c.id / 2) + 1}{' '}
                        {mineBridge?.owner >= 0 && '· ' + titles[mineBridge.owner]}
                      </h4>
                      {mineBridge && mineBridge.owner < 0 ? (
                        <Btn
                          disabled={!canPay(c, bridgeCost)}
                          onClick={() => send({ type: 'bridge', to: mineBridge.id, men: 0 })}
                        >
                          Build the bridge <Price cost={bridgeCost} stock={c.stock} />
                        </Btn>
                      ) : (
                        v.bridges
                          .filter((b) => b.owner >= 0)
                          .map((b) => (
                            <div className="rc-row" key={b.id}>
                              <span>
                                Bridge {b.id + 1}, {b.guards} guards
                              </span>
                              <Btn
                                size="small"
                                disabled={!c.militia}
                                onClick={() => send({ type: 'bridge', to: b.id, men: 1 })}
                              >
                                {b.owner === c.id ? 'Post 1' : 'Attack with 1'}
                              </Btn>
                              <Btn
                                size="small"
                                disabled={c.militia < 2}
                                onClick={() =>
                                  send({ type: 'bridge', to: b.id, men: Math.min(8, c.militia) })
                                }
                              >
                                All
                              </Btn>
                            </div>
                          ))
                      )}
                    </>
                  )}
                  <h4>Match</h4>
                  <div className="rc-row">
                    <Btn
                      size="small"
                      icon={<Save size={15} />}
                      disabled={!v.canSave || !!v.ballot}
                      onClick={() => send({ type: 'save' })}
                    >
                      Save city
                    </Btn>
                    {v.hasSave && (
                      <Btn size="small" disabled={!!v.ballot} onClick={() => send({ type: 'resume' })}>
                        Load saved city
                      </Btn>
                    )}
                  </div>
                  <h4>Chronicle</h4>
                  <ul className="rc-log">
                    {c.logs.slice(0, 6).map((l, i) => (
                      <li key={l + i}>{l}</li>
                    ))}
                  </ul>
                </>
              )}
            </Panel>
          )}
        </Slot>
        <Slot at="bottom-left">
          {!settle && (
            <div className="rc-mapbox">
              <MiniMap
                v={v}
                cam={ctl.camera}
                look={(x, z) => {
                  const id = Math.round(x / span) * 2 + (z > 0 ? 1 : 0)
                  if (v.all[id] && Math.abs(z) > 5) visit(id)
                  else ctl.look(x, z)
                }}
              />
            </div>
          )}
        </Slot>
        {playing && (
          <Slot at="bottom">
            {selected >= 0 && (
              <Inspect
                key={site.id + ':' + selected}
                v={v}
                town={site.id}
                index={selected}
                send={send}
                close={() => select(-1)}
              />
            )}
            {job && (
              <div className="rc-hint">
                <b>{works[job].title}</b> {hint}
              </div>
            )}
            <div className="rc-bar" role="toolbar" aria-label="Build">
              {(initial ? firstBuilds : jobs).map((k, i) => {
                const Icon = icons[k],
                  cost = priceFor(site, k),
                  ok = canPay(c, cost),
                  free = Object.keys(cost).length === 0
                return (
                  <button
                    key={k}
                    type="button"
                    aria-label={'Build ' + works[k].title}
                    aria-pressed={job === k}
                    disabled={initial && k !== 'home'}
                    title={
                      initial && k !== 'home'
                        ? 'Place your house to unlock'
                        : works[k].title + ' · ' + works[k].hint
                    }
                    className={free ? 'is-free' : ok ? '' : 'is-poor'}
                    onPointerEnter={() => ctl.audio?.play('hover')}
                    onClick={(e) => {
                      ctl.audio?.unlock()
                      ctl.audio?.play('card')
                      pickBuild(k)
                      if (e.detail) e.currentTarget.blur()
                    }}
                  >
                    <kbd>{(i + 1) % 10}</kbd>
                    <Icon size={24} />
                    <b>{works[k].title}</b>
                    {free ? <small>Free</small> : <Price cost={cost} stock={c.stock} />}
                  </button>
                )
              })}
            </div>
          </Slot>
        )}
        {playing && (
          <Slot at="bottom-right">
            {!page && settle && (
              <div className="rc-navigation">
                <kbd>WASD</kbd> Move · <kbd>Q E</kbd> Turn · <kbd>Space</kbd> Home
              </div>
            )}
            <div className="rc-acts">
              {(
                [
                  ['raid', Swords, 'Raid', 'R'],
                  ['treaty', Handshake, 'Treaties', 'T'],
                  ['market', Store, 'Market', 'M'],
                  ['banner', Megaphone, bannerLeft ? bannerLeft + ' s' : 'Banner', 'B'],
                  ['menu', Smile, 'Council', ''],
                ] as const
              )
                .filter(([k]) => !settle || !['raid', 'treaty'].includes(k))
                .map(([k, Icon, name, key]) => (
                  <button
                    key={k}
                    type="button"
                    aria-pressed={page === k}
                    className={(k === 'banner' && !bannerLeft ? 'is-ready ' : '') + 'is-' + k}
                    onClick={(e) => {
                      ctl.audio?.unlock()
                      ctl.audio?.play('paper')
                      show(k)
                      if (e.detail) e.currentTarget.blur()
                    }}
                  >
                    <Icon size={22} />
                    <b>{name}</b>
                    {key && <kbd>{key}</kbd>}
                  </button>
                ))}
            </div>
          </Slot>
        )}
        {v.ballot && (
          <Slot at="center">
            <Panel
              title={v.ballot.type === 'save' ? 'Save this city?' : 'Load the saved city?'}
              icon={<Castle size={18} />}
            >
              <p>{v.ballot.voters.length} agreed. Everyone must accept.</p>
              <div className="rc-row">
                <Btn
                  tone="primary"
                  disabled={v.ballot.voters.includes(p.me.id)}
                  onClick={() => send({ type: 'yes' })}
                >
                  Agree
                </Btn>
                <Btn onClick={() => send({ type: 'no' })}>Decline</Btn>
              </div>
            </Panel>
          </Slot>
        )}
        {v.locked && (
          <Slot at="center">
            <Finale v={v} />
          </Slot>
        )}
      </Hud>
    </div>
  )
}
