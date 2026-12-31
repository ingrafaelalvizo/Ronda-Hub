import { useEffect, useRef, useState } from 'react'
import { CircleHelp, Coins, Crown, Gem, Spade, X, Zap } from 'lucide-react'
import type { GameProps } from '../../packages/game-sdk'
import { Sound } from '../common/audio'
import { Cards, Chip, Felt, Total } from './cards'
import {
  denominations,
  limit,
  minimum,
  money,
  moves,
  natural,
  profit,
  starting,
  value,
  type View,
  type Player,
  type Hand,
  type Choice,
} from './rules'
import './table.css'

const actions: [Choice, string, string][] = [
  ['hit', 'Hit', 'Draw one card'],
  ['stand', 'Stand', 'Keep this total'],
  ['double', 'Double', 'One card only'],
  ['split', 'Split', 'Make two hands'],
]
const wager = (p: Player) => p.hands.reduce((n, h) => n + h.bet, 0) || p.bet
const resultStyle = (n: number) => (n > 0 ? ' positive' : n < 0 ? ' negative' : '')
function stateText(h: Hand, split: boolean) {
  if (h.result) return h.result
  if (value(h.cards).total > 21) return 'Bust'
  if (!split && natural(h.cards)) return 'Blackjack'
  if (h.doubled) return 'Doubled'
  if (h.held) return 'Held'
  return ''
}

function Opponent({ player: q, s }: { player: Player; s: View }) {
  const turn = q.id === s.who
  return (
    <div className={'bj-seat' + (turn ? ' playing' : '')}>
      <div className="bj-name">
        <i>{q.name.slice(0, 1)}</i>
        <strong>{q.name}</strong>
        {q.bot && <small>Bot</small>}
        <b>{money(q.bank)}</b>
      </div>
      {q.hands.length > 0 && (
        <div className="bj-mini">
          {q.hands.map((h, i) => (
            <div key={i} className={turn && i === s.hand ? 'moving' : ''}>
              <Cards cards={h.cards} />
              <Total cards={h.cards} soft={false} />
            </div>
          ))}
        </div>
      )}
      <div className="bj-status">
        {turn ? (
          <strong>Playing</strong>
        ) : s.phase === 'bet' ? (
          q.bet ? (
            'Ready'
          ) : q.bank >= minimum ? (
            'Betting'
          ) : (
            'Out'
          )
        ) : s.phase === 'result' ? (
          <strong className={resultStyle(q.net)}>{q.hands.length ? profit(q.net) : 'Out'}</strong>
        ) : !q.hands.length ? (
          'Out'
        ) : q.hands.every((h) => h.held) ? (
          stateText(q.hands[0], q.hands.length > 1)
        ) : (
          'Waiting'
        )}
        {!!q.bet && <span>Bet {money(wager(q))}</span>}
      </div>
    </div>
  )
}

function Rules({ close, solo, timed }: { close: () => void; solo: boolean; timed: boolean }) {
  return (
    <div className="bj-overlay" onClick={close}>
      <section role="dialog" aria-label="How to play" onClick={(e) => e.stopPropagation()}>
        <button onClick={close} aria-label="Close rules">
          <X size={20} />
        </button>
        <h2>Closest to 21</h2>
        <p>
          Beat the dealer without going over 21. Aces count as 1 or 11. Jacks, queens and kings count as 10. A
          soft hand uses an ace as 11.
        </p>
        <p>
          <b>Hit</b> takes a card. <b>Stand</b> keeps your total. On two cards, <b>Double</b> adds an equal
          bet and exactly one more card.
        </p>
        <p>
          <b>Split</b> two cards of the same rank once for an extra bet. Play each hand in turn. Split aces
          draw one card each and stop.
        </p>
        <p>
          Dealer checks for blackjack, then draws to 17 and stands on soft 17. Win an even bet, tie for a
          refund, or win 3 to 2 for an unsplit two-card 21.
        </p>
        <p>
          Play money starts at $1,000 every match. Bet $10 to $500 in steps of $10.{' '}
          {solo ? 'Finish ahead to win.' : 'The biggest stack wins.'} Below $10, you sit out.
        </p>
        {timed && (
          <p>
            Friends have 30s to bet before an automatic $10 bet and 25s per decision before an automatic
            stand. The clock keeps running here.
          </p>
        )}
        <button className="bj-btn bright" onClick={close}>
          Back to table
        </button>
      </section>
    </div>
  )
}

function HandSpot({
  h,
  index,
  s,
  active,
  split,
}: {
  h: Hand
  index: number
  s: View
  active: boolean
  split: boolean
}) {
  const tag = stateText(h, split)
  return (
    <div className={'bj-spot' + (active ? ' moving' : '')}>
      <div className="bj-hand-label">
        {split ? 'Hand ' + (index + 1) : 'You'}
        <Total cards={h.cards} />
        {active && split && <Zap size={15} fill="currentColor" />}
      </div>
      <Cards cards={h.cards} />
      <div className={'bj-stake' + resultStyle(h.net || 0)}>
        {tag && <b>{tag}</b>}
        {s.phase === 'result' ? profit(h.net!) : (h.doubled ? '' : 'Bet ') + money(h.bet)}
      </div>
    </div>
  )
}

function BetSpot({ amount, locked }: { amount: number; locked: boolean }) {
  let left = amount
  const chips: number[] = []
  for (const denomination of [...denominations].reverse()) {
    while (left >= denomination) {
      left -= denomination
      chips.push(denomination)
    }
  }
  return (
    <div className="bj-bet">
      <div className="bj-stack" aria-hidden>
        <Coins />
        {chips.map((n, i) => (
          <div key={i} style={{ bottom: 24 + 5 * i + '%' }}>
            <Chip amount={n} />
          </div>
        ))}
      </div>
      <div>
        <span>{locked ? 'Bet placed' : 'Your bet'}</span>
        <strong>{money(amount)}</strong>
        <small>$10 min · $500 max</small>
      </div>
    </div>
  )
}

function Controls({
  s,
  me,
  amount,
  set,
  sound,
  send,
}: {
  s: View
  me: Player
  amount: number
  set: (n: number) => void
  sound: Sound
  send: (type: string, amount?: number) => void
}) {
  const current = s.players.find((q) => q.id === s.who)
  if (s.phase === 'result')
    return me.ready ? (
      <b>Waiting for the table…</b>
    ) : (
      <button className="bj-btn bright" onClick={() => send('next')}>
        {s.over ? 'Final scores' : 'Next deal'}
      </button>
    )
  if (s.phase === 'bet') {
    const max = limit(me.bank)
    if (me.bank < minimum) return <b>Below the minimum · watching this deal</b>
    if (me.bet) return <b>Waiting for other bets…</b>
    function place(n: number) {
      set(n)
      sound.play(n ? 'coin' : 'back', { gain: 0.48, rate: 0.8 + n / 900 })
    }
    return (
      <>
        <button className="bj-plain" disabled={!amount} onClick={() => place(0)}>
          Clear
        </button>
        {denominations.map((n) => (
          <button
            key={n}
            className="bj-add"
            disabled={amount + n > max}
            onClick={() => place(amount + n)}
            aria-label={'Add ' + money(n)}
          >
            <Chip amount={n} />
          </button>
        ))}
        <button className="bj-plain" disabled={amount === max} onClick={() => place(max)}>
          Max
        </button>
        <button
          className="bj-btn bright bj-deal"
          disabled={amount < minimum}
          onClick={() => send('bet', amount)}
        >
          Deal {money(amount)}
        </button>
      </>
    )
  }
  if (current !== me)
    return (
      <div className="bj-watch">
        <Spade size={19} fill="currentColor" />
        <strong>
          {current ? current.name + ' is playing' : s.phase === 'deal' ? 'Dealing…' : 'Dealer’s turn'}
        </strong>
      </div>
    )
  const legal = moves(me, s.hand)
  return (
    <>
      {actions.map(([action, label, hint]) => {
        const enabled = legal.includes(action)
        const needsChips = me.bank < me.hands[s.hand].bet
        const help = enabled
          ? hint
          : needsChips
            ? 'Need more chips'
            : action === 'double'
              ? 'Two cards only'
              : me.hands.length > 1
                ? 'Once per deal'
                : 'Pair only'
        return (
          <button
            key={action}
            disabled={!enabled}
            aria-label={label}
            className={'bj-btn ' + action}
            onClick={() => send(action)}
          >
            {label}
            <small>{help}</small>
          </button>
        )
      })}
    </>
  )
}

function headline(s: View, me: Player, solo: boolean) {
  if (s.phase === 'result') {
    if (s.over) {
      if (solo)
        return me.bank === starting
          ? 'Broke even'
          : me.bank > starting
            ? 'You won the match!'
            : 'Dealer wins the match'
      const leaders = s.players.filter((p) => !p.away).sort((a, b) => b.bank - a.bank)
      if (leaders[1]?.bank === leaders[0].bank) return 'Tied for first · ' + money(leaders[0].bank)
      return leaders[0] === me ? 'You won the table!' : leaders[0].name + ' wins the table'
    }
    if (!me.hands.length) return 'Deal complete'
    if (me.hands[0].result === 'Blackjack') return 'Blackjack! ' + profit(me.net)
    return me.net > 0
      ? 'You won ' + money(me.net)
      : me.net < 0
        ? 'Dealer wins · ' + profit(me.net)
        : 'Even · bet returned'
  }
  if (s.phase === 'bet')
    return me.bet ? 'Your bet is in' : me.bank >= minimum ? 'Place your bet' : 'Watching the table'
  if (s.phase === 'dealer') {
    const total = value(s.dealer).total
    if (natural(s.dealer)) return 'Dealer blackjack'
    return total > 21 ? 'Dealer busts!' : 'Dealer shows ' + total
  }
  if (s.phase === 'deal') return 'Cards on the table'
  if (s.who === me.id) return me.hands.length > 1 ? 'Your turn · hand ' + (s.hand + 1) : 'Your turn'
  if (me.hands.length === 1) return stateText(me.hands[0], false) || 'Waiting for your turn'
  return 'Playing the table'
}

export default function Blackjack(p: GameProps) {
  const s = p.state as View
  const me = s.players.find((q) => q.id === p.me.id)!
  const others = s.players.filter((q) => q !== me && !q.away)
  const mine = s.who === me.id
  const solo = s.players.length === 1
  const [sound] = useState(() => new Sound())
  const [rules, show] = useState(false)
  const [amount, set] = useState(() => Math.min(me.last, limit(me.bank)))
  const [now, tick] = useState(() => p.now())
  const last = useRef(s)
  useEffect(() => {
    sound.music('lofi', 0.58)
    const timer = window.setInterval(() => tick(p.now()), 200)
    const dismiss = (e: KeyboardEvent) => {
      if (e.key === 'Escape') show(false)
    }
    window.addEventListener('keydown', dismiss)
    return () => {
      clearInterval(timer)
      window.removeEventListener('keydown', dismiss)
      sound.close()
    }
  }, [sound])
  useEffect(() => {
    sound.volume(p.paused ? 0 : p.volume)
  }, [p.paused, p.volume, sound])
  useEffect(() => {
    const prev = last.current
    last.current = s
    if (s.round !== prev.round) set(Math.min(me.last, limit(me.bank)))
    if (s.phase === 'result' && prev.phase !== 'result') {
      sound.play(me.net > 0 ? 'success' : me.net < 0 ? 'back' : 'snap')
      if (me.net > 0) sound.play('cash')
    } else if (s.phase === 'deal' && prev.phase === 'bet') sound.play('shuffle')
    else if (s.dealer.length !== prev.dealer.length || s.turn !== prev.turn) sound.play('card')
    if (mine && prev.who !== me.id) sound.play('notify')
  }, [s, sound])
  function send(type: string, amount?: number) {
    if (p.paused || rules) return
    sound.play(type === 'bet' ? 'cash' : 'click', { gain: 0.6 })
    p.send({ type, amount, turn: s.turn, round: s.round })
  }
  const timed =
    s.multiplayer &&
    (s.phase === 'bet' ||
      s.phase === 'result' ||
      (s.phase === 'play' && !s.players.find((q) => q.id === s.who)?.bot))
  const remaining = Math.max(0, Math.ceil((s.until - now) / 1000))
  const waiting = s.phase === 'bet' && !me.bet && me.bank >= minimum
  const title = headline(s, me, solo)
  const settled = s.phase === 'result'
  const net = settled ? me.net : me.bank + (me.hands.length ? wager(me) : 0) - starting
  return (
    <div
      className={'bj-table' + (p.reducedMotion ? ' still' : '')}
      data-phase={s.phase}
      data-seats={others.length}
      inert={p.paused}
      onPointerDownCapture={() => sound.unlock()}
      onKeyDownCapture={() => sound.unlock()}
    >
      <Felt />
      <div className="bj-meta">
        <span>
          <Gem size={17} />
          Deal {s.round} / {s.rounds}
        </span>
        <button onClick={() => show(true)}>
          <CircleHelp size={17} />
          How to play
        </button>
      </div>
      <div className="bj-field" key={s.round}>
        <div className="bj-dealer">
          <div className="bj-hand-label">
            <Crown size={17} /> Dealer
            {!!s.dealer.length && <Total cards={s.dealer} soft={s.dealer.length > 1} />}
          </div>
          <Cards cards={s.dealer.length ? s.dealer : [-1, -1]} hidden={s.dealer.length === 1} />
        </div>
        <div className="bj-center">
          <div className="bj-brand">
            <small>♦</small> BLACKJACK <small>♦</small>
          </div>
          <div className="bj-note">Pays 3 to 2 · Dealer stands on 17</div>
        </div>
        <div className="bj-me">
          {s.phase === 'bet' && me.bank >= minimum ? (
            <BetSpot amount={me.bet || amount} locked={!!me.bet} />
          ) : (
            me.hands.map((h, i) => (
              <HandSpot
                key={i}
                index={i}
                active={mine && s.hand === i}
                split={me.hands.length > 1}
                s={s}
                h={h}
              />
            ))
          )}
        </div>
        <div className={'bj-prompt' + (mine || waiting ? ' action' : '')} role="status">
          {mine && <Zap size={18} fill="currentColor" />}
          <strong key={title}>{title}</strong>
          {timed && (
            <span className={remaining <= 5 ? 'negative' : ''}>
              {mine ? 'Stand in ' : waiting ? '$10 in ' : ''}
              {remaining}s
            </span>
          )}
        </div>
      </div>
      <div className="bj-others">
        {others.map((q) => (
          <Opponent key={q.id} player={q} s={s} />
        ))}
      </div>
      <div className="bj-dock">
        <div className={'bj-bank' + (settled && me.net > 0 ? ' paid' : '')}>
          <Coins size={28} />
          {settled && me.net > 0 && <span aria-hidden>{profit(me.net)}</span>}
          <div>
            <small>Play money</small>
            <b>{money(me.bank)}</b>
          </div>
        </div>
        <div className="bj-controls">
          <Controls s={s} me={me} amount={amount} set={set} sound={sound} send={send} />
        </div>
        <div className="bj-stats">
          <div>
            <small>Hands won</small>
            <b>{me.wins}</b>
          </div>
          <div>
            <small>{settled ? 'This deal' : 'Match net'}</small>
            <b className={resultStyle(net)}>{profit(net)}</b>
          </div>
        </div>
      </div>
      {rules && <Rules close={() => show(false)} solo={solo} timed={s.multiplayer} />}
    </div>
  )
}
