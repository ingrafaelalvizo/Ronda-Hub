import type { GameProps } from '../../packages/game-sdk'
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import {
  ChevronRight,
  Eye,
  Gem,
  Magnet,
  Shirt,
  Shuffle,
  Smile,
  Trophy,
  Weight,
  Wind,
  Droplet,
} from 'lucide-react'
import { Stage } from '../common/stage'
import { timeCode } from '../common/net'
import {
  Banner,
  Btn,
  Coach,
  Feed,
  Hud,
  Modal,
  Panel,
  Prompts,
  Scores,
  Slot,
  Tabs,
  useFeed,
} from '../common/ui'
import { courses } from './course'
import { emotes, hats, pearls, powers, route, skins, trails, verdict, type Look, type Power } from './gear'
import { holes, limit } from './green'
import { Link, inkOf, makeScene, type Local } from './scene'
import type { View } from './server'
import './mareas.css'

const css = (n: number) => '#' + n.toString(16).padStart(6, '0')
const icons: Record<Power, typeof Magnet> = {
  magnet: Magnet,
  brake: Droplet,
  giant: Weight,
  swap: Shuffle,
  gust: Wind,
}
const blank: Local = {
  shots: 0,
  ready: false,
  sunk: false,
  wet: false,
  rolling: false,
  intro: true,
  above: false,
}

function Power({ link, ready }: { link: Link; ready: boolean }) {
  const bar = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const paint = (p: number, held: boolean) => {
      const el = bar.current
      if (!el) return
      el.style.setProperty('--p', String(p))
      el.classList.toggle('is-held', held)
      el.querySelector('input')!.value = String(Math.round(p * 100))
      el.querySelector('b')!.textContent = Math.round(p * 100) + '%'
    }
    link.onPower = paint
    paint(link.power, false)
    return () => {
      link.onPower = undefined
    }
  }, [link])
  return (
    <div className="tc-dock" ref={bar}>
      <label>
        <span>Power</span>
        <input
          type="range"
          aria-label="Power"
          min="4"
          max="100"
          disabled={!ready}
          onInput={(e) => {
            link.power = +e.currentTarget.value / 100
            link.onPower?.(link.power, false)
          }}
        />
        <b>50%</b>
      </label>
      <Btn
        tone="primary"
        size="large"
        aria-label="Putt"
        disabled={!ready}
        onClick={() => link.fire()}
        sound="tap"
      >
        Putt
      </Btn>
    </div>
  )
}
function Swatch({ kind, n }: { kind: number; n: number }) {
  if (kind === 0) {
    const s = skins[n]
    return (
      <i
        className={'tc-ball is-' + s.pattern}
        style={{ '--a': css(s.a), '--b': css(s.b) } as CSSProperties}
      />
    )
  }
  if (kind === 1)
    return (
      <i className="tc-trail" style={{ '--a': n ? css(trails[n].color) : 'transparent' } as CSSProperties} />
    )
  return <i className={'tc-hat hat-' + n} />
}
function Locker({
  look,
  found,
  send,
  close,
}: {
  look: Look
  found: number
  send: (l: Look) => void
  close: () => void
}) {
  const [tab, set] = useState(0)
  const list = [skins, trails, hats][tab]
  return (
    <Modal title="Your style" close={close}>
      <p className="tc-found">
        <Gem size={17} /> {found} of 27 pearls found. Every hole hides one.
      </p>
      <Tabs
        value={tab}
        set={set}
        list={[
          { value: 0, label: 'Ball' },
          { value: 1, label: 'Trail' },
          { value: 2, label: 'Hat' },
        ]}
      />
      <div className="tc-grid">
        {list.map((q, n) => (
          <button
            key={q.name}
            className={look[tab] === n ? 'is-on' : ''}
            aria-pressed={look[tab] === n}
            disabled={q.need > found}
            onClick={() => send(look.map((v, i) => (i === tab ? n : v)) as Look)}
          >
            <Swatch kind={tab} n={n} />
            <span>{q.name}</span>
            <small>
              {q.need > found
                ? q.need + (q.need === 1 ? ' pearl' : ' pearls')
                : look[tab] === n
                  ? 'Wearing'
                  : 'Ready'}
            </small>
          </button>
        ))}
      </div>
    </Modal>
  )
}
function Card({
  s,
  list,
  names,
  me,
  next,
}: {
  s: View
  list: number[]
  names: (id: string) => string
  me: string
  next: () => void
}) {
  const total = (id: string) => s.balls.find((b) => b.id === id)?.points ?? 0,
    rows = [...s.who].sort((a, b) => total(a.id) - total(b.id)),
    played = s.hole + 1,
    par = list.slice(0, played).reduce((v, h) => v + holes[h].par, 0),
    waiting = s.ready.includes(me)
  return (
    <div className="tc-card">
      <header>
        <strong>Scorecard</strong>
        <span>{played === list.length ? 'Round complete' : 'Hole ' + played + ' of ' + list.length}</span>
      </header>
      <table>
        <thead>
          <tr>
            <th>Hole</th>
            {list.map((_, i) => (
              <th key={i} className={i === s.hole ? 'is-now' : ''}>
                {i + 1}
              </th>
            ))}
            <th>Total</th>
          </tr>
          <tr className="is-par">
            <th>Par</th>
            {list.map((h) => (
              <td key={h}>{holes[h].par}</td>
            ))}
            <td>{par}</td>
          </tr>
        </thead>
        <tbody>
          {rows.map((w, r) => (
            <tr
              key={w.id}
              className={w.id === me ? 'is-me' : ''}
              style={{ animationDelay: 0.15 + r * 0.12 + 's' }}
            >
              <th>
                <i style={{ background: css(inkOf(s, w.id)) }} />
                {names(w.id)}
              </th>
              {list.map((h, i) => {
                const n = w.card[i]
                if (n === undefined) return <td key={h}>·</td>
                const d = n - holes[h].par
                return (
                  <td key={h} className={i === s.hole ? 'is-new' : ''}>
                    <em className={n === 1 ? 'is-ace' : d < 0 ? 'is-under' : d > 0 ? 'is-over' : ''}>{n}</em>
                  </td>
                )
              })}
              <td className="is-sum">
                {total(w.id)}
                <small>
                  {total(w.id) === par ? 'E' : (total(w.id) > par ? '+' : '−') + Math.abs(total(w.id) - par)}
                </small>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <Btn tone="primary" disabled={waiting} icon={<ChevronRight size={18} />} onClick={next}>
        {waiting
          ? 'Waiting for ' + (s.balls.length - s.ready.length)
          : played === list.length
            ? 'Finish'
            : 'Next hole'}
      </Btn>
    </div>
  )
}
export default function Golf(p: GameProps) {
  const s = p.state as View,
    me = s.balls.find((b) => b.id === p.me.id),
    mine = s.who.find((w) => w.id === p.me.id)
  const link = useMemo(() => new Link(), [p.matchId]),
    build = useMemo(() => makeScene(link), [link])
  const [local, setLocal] = useState(blank),
    [feed, push] = useFeed(3.6, 4),
    [locker, openLocker] = useState(false),
    [talk, setTalk] = useState(false)
  useEffect(() => {
    link.onLocal = setLocal
    link.onNote = (n) => push(n.text, n.tone)
    return () => {
      link.onLocal = link.onNote = undefined
    }
  }, [link, push])
  // Announce finished rivals once
  const seen = useRef(new Set<string>())
  const names = (id: string) => p.players.find((q) => q.id === id)?.name ?? 'Player'
  useEffect(() => {
    for (const b of s.balls) {
      const key = s.hole + b.id
      if (!b.sunk || s.phase !== 'play' || b.id === p.me.id || seen.current.has(key)) continue
      seen.current.add(key)
      push(names(b.id) + ' · ' + verdict(b.shots, holes[s.at].par, true), b.shots === 1 ? 'good' : 'info')
    }
  })
  if (!me || !mine) return null
  const h = holes[s.at],
    list = route(p.options.course, p.options.holes),
    shots = Math.max(me.shots, local.shots),
    found = pearls(mine.mask),
    left = (s.until - s.f) / 60,
    playing = s.phase === 'play',
    sunk = me.sunk || local.sunk,
    out = !sunk && !local.rolling && shots >= limit,
    item = mine.item ? powers[mine.item] : undefined,
    Icon = mine.item ? icons[mine.item] : Magnet,
    skip = () => p.send({ type: 'skip' })
  const rivals = [...s.balls].sort((a, b) => a.points - b.points),
    top = rivals.filter((b) => b.points === rivals[0].points).map((b) => names(b.id)),
    winner =
      rivals.length < 2
        ? 'Round finished'
        : top.length > 1
          ? 'Tie: ' + top.slice(0, 3).join(', ')
          : top[0] + ' wins the round'
  return (
    <div className="arc links tc">
      <Stage build={build} p={p} />
      {!p.reducedMotion && <div className="tc-tilt" />}
      <Hud skin="paper" audio={link.audio} className={'at-' + courses[Math.floor(s.at / 9)].id}>
        {playing && (
          <>
            <Slot at="top-left">
              <div className="info tc-hole">
                <em>{s.hole + 1}</em>
                <div>
                  <strong>{h.name}</strong>
                  <span>
                    Hole {s.hole + 1} of {list.length} · Par {h.par}
                  </span>
                  <span className="tc-strokes">
                    {shots} / {limit} strokes
                    <i className={left < 15 ? 'is-late' : ''}>{timeCode(left)}</i>
                  </span>
                </div>
              </div>
              <Feed list={feed} />
            </Slot>
            <Slot at="top-right">
              {s.balls.length > 1 && (
                <Panel className="tc-board">
                  <Scores
                    rows={rivals.map((b) => {
                      const w = s.who.find((q) => q.id === b.id)
                      return {
                        id: b.id,
                        name: names(b.id),
                        value: b.points,
                        me: b.id === p.me.id,
                        color: css(inkOf(s, b.id)),
                        done: b.sunk,
                        sub: b.sunk
                          ? 'In the cup'
                          : b.shots >= limit && b.still
                            ? 'Out of shots'
                            : (w?.item ? powers[w.item].name + ' · ' : '') + b.shots + ' this hole',
                      }
                    })}
                  />
                </Panel>
              )}
              <div className="tc-tools">
                <Btn
                  size="small"
                  icon={<Eye size={17} />}
                  k="V"
                  on={local.above}
                  tip="Whole hole"
                  aria-label="Whole hole"
                  onClick={() => link.above()}
                />
                <Btn
                  size="small"
                  icon={<Shirt size={17} />}
                  tip="Your style"
                  aria-label="Your style"
                  onClick={() => openLocker(true)}
                />
                <Btn
                  size="small"
                  icon={<Smile size={17} />}
                  on={talk}
                  tip="Emotes, keys 1 to 8"
                  aria-label="Emotes"
                  onClick={() => setTalk(!talk)}
                />
              </div>
              {talk && (
                <div className="tc-emotes">
                  {emotes.map((e, n) => (
                    <button
                      key={e}
                      aria-label={'Emote ' + (n + 1)}
                      onClick={() => p.send({ type: 'emote', n })}
                    >
                      {e}
                      <small>{n + 1}</small>
                    </button>
                  ))}
                </div>
              )}
            </Slot>
            <Slot at="top">
              {!local.intro && (
                <Coach
                  id="mareas-2"
                  steps={[
                    {
                      text: 'Drag back anywhere on the screen, then let go to putt.',
                      done: shots > 0 || s.hole > 0,
                    },
                    {
                      text: 'Drag with the right button to look around. The wheel zooms.',
                      done: link.turned || s.hole > 0,
                    },
                    { text: 'Walls are your friends. Bank the ball into the cup.', done: sunk || s.hole > 0 },
                  ]}
                />
              )}
            </Slot>
            <Slot at="bottom">
              {!sunk && !out && (
                <Power link={link} ready={!me.sunk && !out && !local.rolling && !local.wet} />
              )}
            </Slot>
            <Slot at="bottom-left">
              <Prompts
                hold={10}
                list={[
                  ['← →', 'Aim'],
                  ['↑ ↓', 'Power'],
                  ['Shift', 'Fine'],
                  ['Space', 'Putt'],
                  ['Esc', 'Cancel'],
                ]}
              />
            </Slot>
            {p.options.party === 'on' && (
              <Slot at="bottom-right">
                <button
                  className={'tc-power' + (item ? ' is-full' : '')}
                  disabled={!item}
                  style={{ '--c': item ? css(item.color) : undefined } as CSSProperties}
                  onClick={(e) => {
                    link.use()
                    e.currentTarget.blur()
                  }}
                >
                  {item ? <Icon size={26} /> : <b>?</b>}
                  <span>
                    <strong>{item ? item.name : 'No power-up'}</strong>
                    <small>{item ? item.text : 'Roll through a glass box'}</small>
                  </span>
                  {item && <kbd className="ui-key">F</kbd>}
                </button>
              </Slot>
            )}
            {local.intro ? (
              <div className="tc-intro" key={s.hole}>
                <small>{courses[Math.floor(s.at / 9)].name}</small>
                <strong>{h.name}</strong>
                <span>{h.hint}</span>
              </div>
            ) : sunk ? (
              <Banner
                id={'sunk' + s.hole}
                title={verdict(shots, h.par, true)}
                sub={
                  s.balls.length > 1 && s.balls.some((b) => !b.sunk)
                    ? 'Watching the others'
                    : shots + (shots === 1 ? ' stroke' : ' strokes')
                }
                tone="good"
              />
            ) : out ? (
              <Banner id={'out' + s.hole} title="Out of shots" sub="That hole counts as 10" tone="bad" />
            ) : local.wet ? (
              <Banner id={'wet' + shots} title="Splash!" sub="Back to your last spot" />
            ) : null}
          </>
        )}
        {s.phase === 'card' && <Card s={s} list={list} names={names} me={p.me.id} next={skip} />}
        {s.phase === 'replay' && s.clip && (
          <div className="tc-film">
            <div>
              <small>Shot of the round</small>
              <strong>{names(s.clip.id)}</strong>
              <span>
                {h.name} · {verdict(s.clip.shots, h.par, true)}
              </span>
            </div>
            <Btn disabled={s.ready.includes(p.me.id)} onClick={skip}>
              Skip
            </Btn>
          </div>
        )}
        {s.phase === 'awards' && (
          <div className="tc-awards">
            <header>
              <Trophy size={26} />
              <strong>{winner}</strong>
              <span>{rivals[0].points} strokes</span>
            </header>
            <div>
              {s.awards.map((a, i) => (
                <section
                  key={a.title}
                  style={{ animationDelay: 0.4 + i * 0.45 + 's', borderColor: css(inkOf(s, a.id)) }}
                >
                  <small>{a.title}</small>
                  <strong>{names(a.id)}</strong>
                  <span>{a.note}</span>
                </section>
              ))}
            </div>
            <Btn tone="primary" disabled={s.ready.includes(p.me.id)} onClick={skip}>
              Done
            </Btn>
          </div>
        )}
        {locker && (
          <Locker
            look={mine.look}
            found={found}
            close={() => openLocker(false)}
            send={([x, z, n]) => p.send({ type: 'look', x, z, n })}
          />
        )}
      </Hud>
    </div>
  )
}
