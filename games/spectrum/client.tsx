import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from 'react'
import type { GameProps } from '../../packages/game-sdk'
import { ArrowLeft, ArrowRight, Shield, Waves, X, Zap, Sparkles, Send, Dices, Layers } from 'lucide-react'
import { Sound, type Sfx } from '../common/audio'
import {
  hues,
  colors,
  symbols,
  explain,
  legal,
  sparks,
  full,
  chaosInfo,
  throwables,
  emotes,
  type View,
  type Card,
  type Happening,
  type Flow,
  type Chaos,
} from './cards'
import { Critter, Face, River } from './river'
import './flow.css'

const smile = { laugh: '😂', wow: '😮', angry: '😡', love: '💖', cry: '😭', cool: '😎' }
const missile = { tomato: '🍅', fish: '🐟', confetti: '🎉' }
const style = (s: Record<string, number | string>) => s as CSSProperties
const teamName = (p: Flow) => (p.team === 0 ? 'Sun' : 'Moon')
type SendFn = (a: Record<string, unknown>) => void
const label = (c: Card) => (hues[c.h] ?? 'Prism') + ' ' + c.v
const sounds: Partial<Record<Happening['t'], Sfx>> = {
  deal: 'shuffle',
  draw: 'card',
  win: 'cheer',
  chaos: 'splash',
  sweep: 'splash',
  surge: 'powerup',
  throw: 'whoosh',
  emote: 'pop',
}

function useEffects(p: GameProps, s: View) {
  const [sound] = useState(() => new Sound())
  const [recent, set] = useState<Happening[]>([])
  const serial = useRef(s.events.at(-1)?.n ?? 0)
  useEffect(() => {
    sound.music('ocean', 0.78)
    return () => sound.close()
  }, [sound])
  useEffect(() => {
    sound.volume(p.paused ? 0 : p.volume)
    sound.intensity = s.pending || s.rush || s.players.some((a) => a.count === 1) ? 0.88 : 0.47
  }, [p.paused, p.volume, s, sound])
  useEffect(() => {
    const fresh = s.events.filter((e) => e.n > serial.current)
    if (!fresh.length) return
    serial.current = fresh.at(-1)!.n
    set((prev) => [...prev, ...fresh].slice(-12))
    for (const e of fresh) {
      if (e.t === 'play') {
        sound.play('snap', { gain: 0.5 })
        sound.play('card')
        if (e.spark || e.jump) sound.play('star', { rate: 1 + Math.min(6, e.x ?? 0) * 0.14 })
      } else sound.play(sounds[e.t] ?? 'notify', { gain: 0.66 })
    }
  }, [s.events, sound])
  useEffect(() => {
    if (!recent.length) return
    const t = setTimeout(() => set([]), 1900)
    return () => clearTimeout(t)
  }, [recent])
  return { sound, recent }
}
function Seat({
  q,
  s,
  me,
  now,
  open,
  recent,
}: {
  q: Flow
  s: View
  me: Flow
  now: number
  open: () => void
  recent: Happening[]
}) {
  const turn = s.phase === 'play' && q.id === s.who
  const cards = q.count + (q.count === 1 ? ' card' : ' cards')
  const e = recent.findLast(
    (e) => e.who === q.id && ['call', 'emote', 'play', 'block', 'surge', 'catch', 'sweep'].includes(e.t),
  )
  const text =
    e?.t === 'call'
      ? 'Last card!'
      : e?.t === 'catch'
        ? 'Caught!'
        : e?.t === 'sweep'
          ? '+' + e.x
          : e?.t === 'block'
            ? 'Blocked!'
            : e?.t === 'emote'
              ? smile[e.k as keyof typeof smile]
              : e?.jump
                ? 'Jump!'
                : e?.spark
                  ? 'Spark!'
                  : e?.t === 'surge'
                    ? 'Surge!'
                    : ''
  const many = Math.min(10, q.count)
  return (
    <button
      data-seat={q.id}
      className={'cc-seat' + (turn ? ' current' : '') + (q.count < 3 ? ' low' : '') + (text ? ' happy' : '')}
      onClick={open}
      aria-label={
        (q === me ? 'Your emotes' : 'Throw something to ' + q.name) +
        ' · ' +
        cards +
        (turn ? ' · playing now' : '')
      }
      style={style({
        '--timer': Math.max(0, Math.min(1, (s.until - now) / s.span)) * 360 + 'deg',
        '--team': s.teams ? (q.team ? '#88dfff' : '#ffcd50') : '#fff',
      })}
    >
      <span className="cc-ring">
        <Critter n={q.avatar} />
        {q.shield && <Shield fill="#327ad7" />}
      </span>
      {q !== me && (
        <span className="cc-fan" aria-hidden="true">
          {Array.from({ length: many }, (_, i) => (
            <i
              key={i}
              style={{ transform: 'rotate(' + (i - (many - 1) / 2) * Math.min(15, 91 / many) + 'deg)' }}
            />
          ))}
        </span>
      )}
      <span className="cc-name">
        <b>
          {s.teams ? (q.team ? '☾ ' : '☀ ') : ''}
          {q === me ? 'You' : q.name}
        </b>
      </span>
      <span className="cc-count" key={q.count} title={cards}>
        <Layers aria-hidden size={16} strokeWidth={2.5} />
        <b>{q.count}</b>
        <span>{q.count === 1 ? 'card' : 'cards'}</span>
      </span>
      {text && (
        <span key={e!.n} className="cc-say">
          {text}
        </span>
      )}
    </button>
  )
}
function Palette({ choose }: { choose: (h: number) => void }) {
  return (
    <div className="cc-palette">
      {colors.map((color, i) => (
        <button
          key={color}
          style={{ background: color }}
          aria-label={hues[i]}
          title={hues[i]}
          onClick={() => choose(i)}
        >
          {symbols[i]}
        </button>
      ))}
    </div>
  )
}
function Results({ s, me, send }: { s: View; me: Flow; send: SendFn }) {
  const winner = s.players.find((q) => q.id === s.winner)
  const rank = s.players.filter((p) => !p.away).sort((a, b) => b.wins - a.wins || b.points - a.points)
  return (
    <div className="cc-veil" role="dialog" aria-label="Round results">
      <section>
        <Sparkles size={30} />
        <h2>
          {winner
            ? (s.teams ? 'Team ' + teamName(winner) : winner.name) + ' wins round ' + s.round
            : 'Time’s up'}
        </h2>
        {s.over && s.rounds > 1 && (
          <p>Match winner · {s.teams ? 'Team ' + teamName(rank[0]) : rank[0].name}</p>
        )}
        {rank.map((p) => (
          <div key={p.id} className="cc-rank">
            <b>
              {s.teams ? teamName(p) + ' · ' : ''}
              {p.name}
            </b>{' '}
            {p.wins} won · {p.points} pts
          </div>
        ))}
        {s.awards.map((a) => (
          <p key={a.title}>
            {s.players.find((q) => q.id === a.id)?.name} · <b>{a.title}</b> · {a.text}
          </p>
        ))}
        {winner === me ? (
          <button className="cc-go" onClick={() => send({ type: 'skip' })}>
            {s.over ? 'Match results' : 'Next deal'}
          </button>
        ) : (
          <p>{s.over ? 'Match results' : 'Next deal'} in a moment…</p>
        )}
      </section>
    </div>
  )
}

export default function ColorCurrent(p: GameProps) {
  const s = p.state as View,
    me = s.players.find((q) => q.id === p.me.id)!,
    turn = s.players.find((q) => q.id === s.who)!,
    mine = me === turn
  const [now, tick] = useState(() => p.now()),
    [key, pick] = useState(-1),
    [wild, setWild] = useState(-1)
  const [menu, open] = useState(''),
    [target, aim] = useState('')
  const [drag, setDrag] = useState<{ x: number; y: number; card: Card }>()
  const press = useRef<{ x: number; y: number; moved: boolean } | undefined>(undefined)
  const root = useRef<HTMLDivElement>(null)
  const { sound, recent } = useEffects(p, s)
  const yourTurn = mine && s.phase === 'play'
  useEffect(() => {
    if (yourTurn) sound.play('notify', { gain: 0.78 })
  }, [yourTurn, sound])
  const c = s.hand.find((c) => c.key === key)
  const lanes = (a: Card) => [0, 1].filter((i) => legal(s, me.id, a, i))
  const moves = s.hand.filter((a) => lanes(a).length)
  const order = s.players.filter((q) => !q.away)
  const others = [...order.slice(order.indexOf(me) + 1), ...order.slice(0, order.indexOf(me))]
  const catchable = others.find((q) => q.call && now >= q.call.from && q.team !== me.team)
  const { kind, at } = s.chaos
  const reset = () => {
    pick(-1)
    setWild(-1)
    open('')
    setDrag(undefined)
    press.current = undefined
  }
  const send: SendFn = (a) => {
    if (p.paused) return
    sound.play('click', { gain: 0.46 })
    p.send(a)
    reset()
  }
  useEffect(() => {
    const timer = window.setInterval(() => tick(p.now()), 180)
    const cancel = () => {
      setDrag(undefined)
      press.current = undefined
    }
    const escape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') reset()
    }
    window.addEventListener('blur', cancel)
    window.addEventListener('keydown', escape)
    return () => {
      clearInterval(timer)
      window.removeEventListener('blur', cancel)
      window.removeEventListener('keydown', escape)
    }
  }, [p.now])
  useEffect(() => {
    reset()
  }, [s.round, p.paused, s.phase])
  useEffect(() => {
    pick(-1)
    setWild(-1)
    setDrag(undefined)
    press.current = undefined
    open((last) => (last === 'surge' ? '' : last))
  }, [s.steps])
  useEffect(() => {
    if (p.reducedMotion || !root.current) return
    for (const e of recent) {
      if (e.t !== 'throw') continue
      const obj = root.current.querySelector<HTMLElement>('[data-shot="' + e.n + '"]')
      if (!obj || obj.dataset.sent) continue
      const seat = (id: string) =>
        root.current!.querySelector('[data-seat="' + CSS.escape(id) + '"] .cc-ring')?.getBoundingClientRect()
      const from = seat(e.who),
        to = seat(e.to!)
      if (!from || !to) continue
      obj.dataset.sent = '1'
      const x = from.x + from.width / 2,
        y = from.y + from.height / 2,
        dx = to.x + to.width / 2 - x,
        dy = to.y + to.height / 2 - y
      obj.style.left = x + 'px'
      obj.style.top = y + 'px'
      obj.animate(
        [
          { transform: 'scale(.5)', opacity: 1 },
          {
            transform: `translate(${dx * 0.5}px,${dy * 0.5 + (Math.abs(dy) < 100 ? 95 : -50)}px) rotate(315deg) scale(1.6)`,
            opacity: 1,
            offset: 0.38,
          },
          { transform: `translate(${dx}px,${dy}px) rotate(690deg)`, opacity: 1, offset: 0.75 },
          { transform: `translate(${dx}px,${dy}px) scale(2.4)`, opacity: 0 },
        ],
        { duration: 820 },
      )
    }
  }, [recent, p.reducedMotion])
  function play(a: Card, lane: number, h?: number) {
    if (!legal(s, me.id, a, lane)) return
    if (a.h < 0 && h === undefined) {
      pick(a.key)
      setWild(lane)
      return
    }
    send({ type: 'play', key: a.key, lane, h })
  }
  function select(a: Card) {
    if (press.current?.moved) {
      press.current = undefined
      return
    }
    if (a === c && lanes(a).length) return play(a, lanes(a)[0])
    sound.play('pick', { gain: 0.55 })
    pick(a.key)
    setWild(-1)
    open('')
  }
  function slide(e: PointerEvent<HTMLButtonElement>, a: Card) {
    const start = press.current
    if (start && e.currentTarget.hasPointerCapture(e.pointerId)) {
      if (!start.moved && Math.hypot(e.clientX - start.x, e.clientY - start.y) < 7) return
      start.moved = true
      setDrag({ x: e.clientX, y: e.clientY, card: a })
      return
    }
    if (p.reducedMotion) return
    const rect = e.currentTarget.getBoundingClientRect()
    const x = (e.clientX - rect.left) / rect.width,
      y = (e.clientY - rect.top) / rect.height
    e.currentTarget.style.setProperty(
      '--tilt',
      `perspective(540px) rotateY(${(x - 0.5) * 21}deg) rotateX(${(0.5 - y) * 18}deg)`,
    )
    e.currentTarget.style.setProperty('--glint', x * 100 + '%')
  }
  const choice = drag?.card ?? c
  const pending = s.pending
  const hint = choice
    ? pending && mine && choice.v !== '+2'
      ? 'Play this card and draw ' + pending
      : explain(choice.v)
    : mine
      ? pending
        ? 'Stack a +2 or take ' + pending + ' cards'
        : moves.length
          ? 'Drag a glowing card to a current or click twice'
          : 'No match · Draw to pass'
      : moves.length
        ? 'Identical card! Jump in now.'
        : 'Jump in with an identical card'
  const message = recent.findLast((e) => e.t === 'chaos')
  const FlowIcon = s.direction > 0 ? ArrowRight : ArrowLeft
  const latest = recent.findLast((e) => e.t === 'play')
  const origin = others.findIndex((q) => q.id === latest?.who)
  return (
    <div
      ref={root}
      inert={p.paused}
      className={'cc-table' + (p.reducedMotion ? ' still' : '')}
      data-mine={yourTurn}
      onPointerDownCapture={() => sound.unlock()}
      onKeyDownCapture={() => sound.unlock()}
    >
      <River top={s.top} direction={s.direction} still={p.paused || p.reducedMotion} />
      <div className="cc-row">
        <div className="cc-brand">
          <FlowIcon /> {s.direction > 0 ? 'Clockwise' : 'Counterclockwise'}
        </div>
        <div className="cc-friends">
          {others.map((q) => (
            <Seat
              key={q.id}
              q={q}
              s={s}
              me={me}
              now={now}
              recent={recent}
              open={() => {
                aim(q.id)
                open('throw')
              }}
            />
          ))}
        </div>
        <button className="cc-status" onClick={() => open('rules')}>
          <Dices size={18} /> {chaosInfo[kind][0]} in {at - s.steps}
        </button>
      </div>
      <main>
        <aside className="cc-turn">
          <span>
            <FlowIcon size={19} /> {Math.max(0, Math.ceil((s.until - now) / 1000))}s · Round {s.round}/
            {s.rounds}
          </span>
          <strong aria-live="polite" aria-atomic="true">
            {mine ? 'Your turn' : turn.name + '’s turn'}
          </strong>
          <p aria-live="polite">{s.log[0]}</p>
          <button onClick={() => open('rules')}>How to play</button>
        </aside>
        <div className="cc-pair">
          {s.top.map((a, i) => {
            const yes = !!choice && legal(s, me.id, choice, i)
            const spark = yes && sparks(choice!, s.top, i)
            const last = latest?.lane === i
            return (
              <button
                key={i}
                data-lane={i}
                style={style({ '--glow': colors[a.h] })}
                disabled={!yes}
                aria-label={'Play on current ' + (i + 1)}
                onClick={() => choice && play(choice, i)}
              >
                <span
                  key={a.key}
                  style={
                    last && origin >= 0
                      ? style({
                          '--from-x': (origin - (others.length - 1) / 2) * 11 + (i ? -8 : 8) + 'vw',
                          '--from-y': '-31dvh',
                        })
                      : undefined
                  }
                  className={
                    'cc-landing' +
                    (last ? ' landed' : '') +
                    (last && latest.spark ? ' spark' : '') +
                    (s.winner && last ? ' finisher' : '')
                  }
                >
                  <Face h={a.h} v={a.v} />
                </span>
                <span className="cc-target">
                  {yes
                    ? spark
                      ? 'Spark · Play again'
                      : mine
                        ? 'Play here'
                        : 'Jump in'
                    : symbols[a.h] + ' ' + hues[a.h]}
                </span>
              </button>
            )
          })}
        </div>
        <aside className="cc-stock">
          <button
            className="cc-deck"
            disabled={!mine || s.phase !== 'play'}
            onClick={() => send({ type: 'draw' })}
          >
            <Waves size={35} />
            <b>{pending ? 'Take +' + pending : 'Draw & pass'}</b>
            <small>{s.stock} left</small>
          </button>
        </aside>
      </main>
      <div className="cc-guide">
        {yourTurn && (
          <strong key={s.steps} className="cc-cue">
            <Zap size={17} fill="currentColor" />
            Your turn
          </strong>
        )}
        {me.call ? (
          <button className="cc-go" onClick={() => send({ type: 'call' })}>
            Call last card!
          </button>
        ) : catchable ? (
          <button className="cc-go" onClick={() => send({ type: 'catch', to: catchable.id })}>
            Catch {catchable.name} · +2
          </button>
        ) : wild >= 0 && c ? (
          <>
            <b>Choose a color</b>
            <Palette choose={(h) => play(c, wild, h)} />
            <button aria-label="Cancel" onClick={reset}>
              <X />
            </button>
          </>
        ) : message?.k ? (
          <span>{chaosInfo[message.k as Chaos].join(' · ')}</span>
        ) : (
          <span>{hint}</span>
        )}
      </div>
      <div className="cc-hand">
        {s.hand.map((a, i) => {
          const f = (i - (s.hand.length - 1) / 2) / Math.max(3, (s.hand.length - 1) / 2)
          const active = moves.includes(a)
          return (
            <button
              key={a.key}
              className={(active ? 'playable ' : '') + (drag?.card.key === a.key ? 'dragged' : '')}
              disabled={!active && !(mine && me.flow === full && s.hand.length > 1)}
              aria-label={label(a)}
              aria-pressed={c === a}
              title={label(a) + ' · ' + explain(a.v)}
              style={style({
                '--delay': Math.min(i, 10) * 36 + 'ms',
                '--angle': f * 8 + 'deg',
                '--rise': f * f * 1.6 + 'vh',
                '--slot':
                  (i - (s.hand.length - 1) / 2) * Math.min(9.2, 64 / Math.max(1, s.hand.length - 1)) + 'vw',
              })}
              onPointerDown={(e) => {
                if (!e.isPrimary || e.button !== 0) return
                press.current = { x: e.clientX, y: e.clientY, moved: false }
                e.currentTarget.setPointerCapture(e.pointerId)
              }}
              onPointerMove={(e) => slide(e, a)}
              onPointerLeave={(e) => e.currentTarget.style.removeProperty('--tilt')}
              onPointerCancel={() => {
                setDrag(undefined)
                press.current = undefined
              }}
              onPointerUp={(e) => {
                if (!press.current?.moved) return
                setDrag(undefined)
                const target = document
                  .elementFromPoint(e.clientX, e.clientY)
                  ?.closest<HTMLElement>('[data-lane]')
                if (target) play(a, Number(target.dataset.lane))
              }}
              onClick={() => select(a)}
            >
              <Face h={a.h} v={a.v} />
            </button>
          )
        })}
      </div>
      <div className="cc-self">
        <Seat q={me} me={me} s={s} now={now} recent={recent} open={() => open('emote')} />
      </div>
      <button
        className="cc-surge"
        aria-label="Flow and surge"
        onClick={() => open('surge')}
        data-on={me.flow === full}
      >
        <Zap size={19} fill="currentColor" />
        {me.flow === full ? 'Surge!' : 'Flow ' + me.flow + '/' + full}
        <i style={{ width: (100 * me.flow) / full + '%' }} />
      </button>
      {menu && (
        <div className="cc-veil" role="dialog" aria-label={menu} onClick={reset}>
          <section onClick={(e) => e.stopPropagation()}>
            <button className="cc-close" onClick={reset} aria-label="Close">
              <X />
            </button>
            {menu === 'rules' ? (
              <>
                <h2>Empty your hand first</h2>
                <p>
                  Drag to a current, or pick a card and click a matching current. Click twice to use the first
                  match. A number matching both gives another turn.
                </p>
                <p>
                  Jump in out of turn with an identical card. Stack +2s to send the pile along. Call your last
                  card before a rival catches you.
                </p>
                <p>
                  Play or draw to earn flow. At eight, use a surge before playing. Tap an avatar for
                  reactions.
                </p>
                <h3>
                  {chaosInfo[kind][0]} in {at - s.steps} turns
                </h3>
                <p>{chaosInfo[kind][1]}</p>
                {s.teams && <p>Team {teamName(me)} · Your team wins when one of you finishes.</p>}
              </>
            ) : menu === 'emote' ? (
              <>
                <h2>Say something</h2>
                <div className="cc-options">
                  {emotes.map((k) => (
                    <button key={k} aria-label={k} onClick={() => send({ type: 'emote', k })}>
                      {smile[k]}
                    </button>
                  ))}
                </div>
              </>
            ) : menu === 'throw' ? (
              <>
                <h2>Send to {others.find((q) => q.id === target)?.name}</h2>
                <div className="cc-options">
                  {throwables.map((k) => (
                    <button key={k} aria-label={k} onClick={() => send({ type: 'throw', to: target, k })}>
                      {missile[k]}
                    </button>
                  ))}
                </div>
              </>
            ) : (
              <>
                <h2>
                  Surge · {me.flow}/{full}
                </h2>
                {me.flow < full || !mine ? (
                  <p>
                    Earn flow by drawing, playing and jumping in. Spend eight on your turn to block an attack,
                    recolor a current or give a rival a card.
                  </p>
                ) : (
                  <>
                    <button
                      className="cc-go"
                      disabled={me.shield}
                      onClick={() => send({ type: 'surge', kind: 'shield' })}
                    >
                      <Shield /> Block the next attack
                    </button>
                    {s.top.map((t, lane) => (
                      <div key={lane} className="cc-repaint">
                        Recolor {label(t)}{' '}
                        <Palette choose={(h) => send({ type: 'surge', kind: 'paint', lane, h })} />
                      </div>
                    ))}
                    {c && me.count > 1 ? (
                      <>
                        <p>Give {label(c)} to</p>
                        {others
                          .filter((q) => q.team !== me.team)
                          .map((q) => (
                            <button
                              key={q.id}
                              className="cc-go"
                              disabled={q.count >= 24}
                              onClick={() => send({ type: 'surge', kind: 'gift', key: c.key, to: q.id })}
                            >
                              <Send size={16} />
                              {q.name}
                            </button>
                          ))}
                      </>
                    ) : (
                      <p>Select a card first to give it to a rival. Keep at least one.</p>
                    )}
                  </>
                )}
              </>
            )}
          </section>
        </div>
      )}
      {drag && (
        <div className="cc-drag" style={{ left: drag.x, top: drag.y }}>
          <Face h={drag.card.h} v={drag.card.v} />
        </div>
      )}
      {recent
        .filter((e) => e.t === 'throw')
        .map((e) => (
          <span className="cc-shot" data-shot={e.n} key={e.n}>
            {missile[e.k as keyof typeof missile]}
          </span>
        ))}
      {s.phase === 'finale' && <Results s={s} me={me} send={send} />}
    </div>
  )
}
