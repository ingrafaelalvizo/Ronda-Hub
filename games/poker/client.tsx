import { useEffect, useRef, useState } from 'react'
import { Crown, Layers, Spade, X } from 'lucide-react'
import type { GameProps } from '../../packages/game-sdk'
import { Avatar } from '../../apps/web/ui'
import { Card, Chip } from '../blackjack/cards'
import { money, profit, starting } from '../blackjack/rules'
import { Bank, Timer, useTable } from '../casino/table'
import { type Table, type Seat, options, best, categories, streets } from './rules'
import './poker.css'

function Pocket({ player, highlight = [] }: { player: Seat; highlight?: number[] }) {
  return (
    <div className="pk-pocket">
      {player.cards.map((c, i) => (
        <span className={highlight.includes(c) ? 'pk-made' : ''} key={i + '/' + c}>
          <Card card={c} order={i} />
        </span>
      ))}
    </div>
  )
}
function Opponent({ q, dealer, active }: { q: Seat; dealer: boolean; active: boolean }) {
  return (
    <div className={'pk-seat' + (active ? ' pk-acting' : '') + (q.folded ? ' pk-fold' : '')}>
      <Pocket player={q} />
      <div className="pk-id">
        <Avatar user={q} size={35} />
        <div>
          <b>
            {q.name}
            {q.bot && <small> Bot</small>}
          </b>
          <strong>{money(q.bank)}</strong>
        </div>
        {dealer && <i title="Dealer">D</i>}
      </div>
      <span className="pk-label">
        {q.award > 0 && <Crown size={15} />}
        {active ? 'Thinking…' : q.label}
        {q.award > 0 ? ' +' + money(q.award) : q.bet > 0 ? ' ' + money(q.bet) : ''}
      </span>
    </div>
  )
}
function Actions({ s, p, send }: { s: Table; p: Seat; send: (type: string, n?: number) => void }) {
  const { call, min, max, canRaise } = options(s, p)
  const [amount, set] = useState(min)
  return (
    <div className="pk-actions">
      <button className="cs-btn" onClick={() => send('fold')}>
        Fold
      </button>
      <button className="cs-btn gold" onClick={() => send('call')}>
        {call === 0 ? 'Check' : call === p.bank ? 'Call all in ' + money(call) : 'Call ' + money(call)}
      </button>
      {canRaise && (
        <>
          <div className="pk-range">
            <input
              aria-label="Raise amount"
              type="range"
              min={min}
              max={max}
              value={amount}
              onChange={(e) => set(+e.target.value)}
            />
            <div>
              {[
                min,
                Math.min(max, Math.max(min, s.price + s.players.reduce((n, q) => n + q.committed, 0) + call)),
                max,
              ].map((n, i) => (
                <button key={i} onClick={() => set(n)}>
                  {['Min', 'Pot', 'All in'][i]}
                </button>
              ))}
            </div>
          </div>
          <button className="cs-btn pk-raise" onClick={() => send('raise', amount)}>
            {amount === max ? 'All in ' : s.price ? 'Raise to ' : 'Bet '}
            {money(amount)}
          </button>
        </>
      )}
    </div>
  )
}
const examples = [
  'A K 9 7 4',
  'K K 8 5 3',
  'Q Q 9 9 7',
  '8 8 8 Q 3',
  '5 6 7 8 9',
  '5 J 7 9 K',
  '7 7 7 2 2',
  'Q Q Q Q 3',
  '9 10 J Q K',
]
export default function Poker(props: GameProps) {
  const s = props.state as Table
  const me = s.players.find((q) => q.id === props.me.id)!
  const index = s.players.indexOf(me)
  const others = [...s.players.slice(index + 1), ...s.players.slice(0, index)].filter((p) => p.cards.length)
  const { sound, attrs } = useTable(props)
  const [help, toggle] = useState(false)
  const previous = useRef(s)
  const active = s.players[s.actor]
  const result = s.phase === 'result'
  const net = me.award - me.committed
  const pot = s.players.reduce((n, p) => n + p.committed, 0)
  const made = me.cards.length ? best([...me.cards, ...s.board]) : null
  const highlight = made && !me.folded && s.board.length ? made.cards : []
  useEffect(() => {
    const old = previous.current
    if (s.round !== old.round) {
      sound.play('shuffle')
      if (old.phase === 'result' && old.players.find((p) => p.id === me.id)?.bank === 0)
        props.notify('Revived with ' + money(starting) + ' before blinds')
    } else if (result && old.phase !== s.phase) sound.play(net > 0 ? 'cash' : 'snap')
    else if (s.street !== old.street) sound.play('card')
    else if (s.turn !== old.turn) sound.play('place')
    if (active === me && s.turn !== old.turn) sound.play('notify')
    previous.current = s
  }, [s])
  function send(type: string, amount?: number) {
    if (props.paused) return
    sound.play(type === 'fold' ? 'card' : 'click')
    props.send({ type, amount, turn: s.turn, round: s.round })
  }
  const winners = s.players.filter((p) => p.award > 0 && !p.folded)
  return (
    <div className="cs-game pk-room" {...attrs}>
      <div className="pk-felt" />
      <div className="pk-top">
        <span className="cs-row">
          <Spade size={18} fill="currentColor" /> Hand {s.round}
        </span>
        <span>Blinds $10 / $20</span>
        <button className="cs-row" onClick={() => toggle(!help)}>
          <Layers size={16} /> Hand ranks
        </button>
      </div>
      <div className="pk-seats">
        {others.map((q) => (
          <Opponent key={q.id} q={q} dealer={q === s.players[s.dealer]} active={q === active} />
        ))}
      </div>
      <div className="pk-center">
        <div className="pk-pot">
          <div className="pk-stacks">
            {[10, 50, 100].map((n, i) => (
              <div key={n}>
                {Array.from({ length: Math.min(7, 1 + Math.floor(pot / (50 + i * 60))) }, (_, x) => (
                  <div key={x} style={{ bottom: x * 10 + '%' }}>
                    <Chip amount={n} />
                  </div>
                ))}
              </div>
            ))}
          </div>
          <b>Pot {money(pot)}</b>
        </div>
        <div className="pk-community" key={s.round}>
          {Array.from({ length: 5 }, (_, i) => (
            <div key={i} className={highlight.includes(s.board[i]) ? 'pk-made' : ''}>
              {s.board[i] != null ? <Card card={s.board[i]} order={i} /> : <Spade fill="currentColor" />}
            </div>
          ))}
        </div>
        <div className="pk-street" aria-live="polite">
          {result
            ? winners.map((p) => (p === me ? 'You' : p.name) + ' +' + money(p.award)).join(' · ')
            : s.phase === 'runout'
              ? 'All in'
              : streets[s.street]}
        </div>
      </div>
      <div className="pk-self">
        <div className="pk-name">
          <b>{index === s.dealer && <i title="Dealer">D</i>} You</b>
          <span>{!me.cards.length ? 'Joining next hand' : me.folded ? me.label : made?.title}</span>
        </div>
        <Pocket player={me} highlight={highlight} />
        <div>
          <b>{result ? 'Net' : 'In pot'}</b>
          <span className={result ? (net > 0 ? 'cs-win' : 'cs-loss') : ''}>
            {result ? profit(net) : money(me.committed)}
          </span>
        </div>
      </div>
      <div className="pk-dock">
        <Bank bank={me.bank} />
        {result ? (
          <div className="cs-row">
            <b role="status">
              {!me.bank
                ? 'Revive with ' + money(starting) + ' next hand'
                : me.award > 0 || me.folded
                  ? me.label
                  : 'Showdown'}
            </b>
            <button className="cs-btn gold" disabled={me.ready} onClick={() => send('next')}>
              {me.ready ? 'Waiting' : 'Next hand'}
            </button>
          </div>
        ) : active === me ? (
          <Actions key={s.turn} s={s} p={me} send={send} />
        ) : (
          <span>{active ? active.name + ' is playing' : 'Dealing the board…'}</span>
        )}
        <div className="pk-time">
          {active === me ? 'Your turn' : result ? 'Hand over' : 'Texas Hold’em'}
          {!active?.bot && <Timer until={s.until} now={props.now} />}
        </div>
      </div>
      {help && (
        <aside className="pk-help">
          <button aria-label="Close ranks" onClick={() => toggle(false)}>
            <X size={18} />
          </button>
          <b>Strongest first</b>
          {[...categories].reverse().map((name, i) => (
            <div key={name}>
              <span>{name}</span>
              <strong>
                {examples[8 - i]}
                {[0, 3].includes(i) ? ' ♠' : ''}
              </strong>
            </div>
          ))}
          <small>
            A flush needs one suit. Your best five cards can use both, one or neither of your private cards.
          </small>
        </aside>
      )}
    </div>
  )
}
