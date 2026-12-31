import { useState, useEffect, useRef } from 'react'
import { RotateCcw, Undo2, Trash2, Disc3 } from 'lucide-react'
import type { GameProps } from '../../packages/game-sdk'
import { Bank, Rack, Timer, useTable } from '../casino/table'
import { minimum, money, profit, starting } from '../blackjack/rules'
import { Chip } from '../blackjack/cards'
import { type Table, bets, color, wager } from './rules'
import Wheel from './Wheel'
import './roulette.css'
export default function Roulette(props: GameProps) {
  const s = props.state as Table,
    me = s.players.find((p) => p.id === props.me.id)!
  const { sound, attrs } = useTable(props)
  const [selected, set] = useState(50)
  const [hover, aim] = useState('')
  const stake = wager(me.chips)
  const left = me.bank - stake
  const chip = selected > left ? 10 : selected
  const betting = s.phase === 'bet' && !me.locked && me.bank >= minimum
  const result = s.phase === 'result',
    spinning = s.phase === 'spin'
  const others = s.players.filter((p) => p !== me && !p.away)
  const prev = useRef(s.phase)
  useEffect(() => {
    if (s.phase !== prev.current) {
      if (result) sound.play(me.net > 0 ? 'cash' : 'bell')
      if (spinning) sound.play('whoosh')
      prev.current = s.phase
    }
  }, [s.phase])
  function send(type: string, key?: string, value?: number, power?: number) {
    if (props.paused) return
    sound.play(type === 'place' ? 'place' : type === 'undo' ? 'remove' : 'click', { rate: 1 + stake / 2500 })
    props.send({ type, key, value, power, round: s.round })
  }
  const spin = betting && stake ? (power: number) => send('spin', undefined, undefined, power) : undefined
  const hint = bets.get(hover)
  function space(key: string) {
    const bet = bets.get(key)!,
      n = key.startsWith('n') ? Number(key.slice(1)) : -1
    const amount = wager(me.chips.filter((c) => c.key === key))
    const other = others.reduce((sum, p) => sum + wager(p.chips.filter((c) => c.key === key)), 0)
    const hue = n >= 0 ? color(n) : key === 'red' || key === 'black' ? key : ''
    return (
      <button
        key={key}
        className="rl-space"
        data-key={key}
        data-color={hue}
        data-hit={result && bet.covers.includes(s.result)}
        data-hover={betting && hint?.covers.includes(n)}
        aria-label={'Bet ' + bet.label}
        title={bet.label + ' · ' + (bet.pays - 1) + ' to 1' + (other ? ' · Others ' + money(other) : '')}
        onFocus={() => aim(key)}
        onBlur={() => aim('')}
        onPointerEnter={() => aim(key)}
        onPointerLeave={() => aim('')}
        onClick={() => {
          if (betting && left >= chip) send('place', key, chip)
        }}
        onContextMenu={(e) => {
          e.preventDefault()
          if (betting && amount) send('undo', key)
        }}
        onDragOver={(e) => {
          if (betting) {
            e.preventDefault()
            aim(key)
          }
        }}
        onDrop={(e) => {
          e.preventDefault()
          if (betting) send('place', key, Number(e.dataTransfer.getData('text/plain')))
          aim('')
        }}
      >
        {key.startsWith('c') ? '2:1' : bet.label}
        {other > 0 && <small>{other}</small>}
        {amount > 0 && (
          <i key={amount}>
            <Chip amount={amount} />
          </i>
        )}
      </button>
    )
  }
  const headline = result ? (
    <>
      <b data-color={color(s.result)}>{s.result}</b> {color(s.result)}{' '}
      <strong className={me.net > 0 ? 'cs-win' : 'cs-loss'}>
        {me.bank < minimum ? money(starting) + ' next spin' : profit(me.net)}
      </strong>
    </>
  ) : spinning ? (
    stake ? (
      'No more bets'
    ) : (
      'Joining next spin'
    )
  ) : me.locked ? (
    'Bets locked'
  ) : !betting ? (
    'Sitting out'
  ) : stake ? (
    'Flick the wheel or press Spin'
  ) : (
    'Place your bets'
  )
  return (
    <div {...attrs} className="cs-game rl-room" data-phase={s.phase}>
      <div className="rl-top">
        <div className="cs-row">
          <Disc3 /> Spin {s.round} {!spinning && <Timer until={s.until} now={props.now} />}
        </div>
        <span className="rl-brand">Ronda Royale</span>
        <div className="rl-track">
          {s.history.length === 0
            ? 'European · Single zero'
            : s.history.slice(0, 6).map((n, i) => (
                <b key={i} data-color={color(n)}>
                  {n}
                </b>
              ))}
        </div>
      </div>
      <div className="rl-field">
        <div className="rl-stage">
          <Wheel s={s} now={props.now} sound={sound} spin={spin} still={props.reducedMotion} />
          <div className="rl-headline" aria-live="polite">
            {headline}
          </div>
        </div>
        <div className="rl-felt">
          <div className="rl-peers">
            {others.map((p) => (
              <span key={p.id}>
                {p.name.slice(0, 12)} <b>{result ? profit(p.net) : money(wager(p.chips))}</b>
                {p.locked ? ' ✓' : ''}
              </span>
            ))}
          </div>
          <div className="rl-board">
            {space('n0')}
            {[2, 1, 0].map((row) => (
              <div className="rl-line" key={row}>
                {Array.from({ length: 12 }, (_, k) => space('n' + (3 * k + row + 1)))}
                {space('c' + row)}
              </div>
            ))}
            <div className="rl-dozens">{[0, 1, 2].map((i) => space('d' + i))}</div>
            <div className="rl-outside">{['low', 'even', 'red', 'black', 'odd', 'high'].map(space)}</div>
          </div>
          <div className="rl-tip">
            {result ? (
              'Winning bets are lit in gold'
            ) : spinning ? (
              'Bets locked'
            ) : hint ? (
              <>
                {hint.label} · Pays {hint.pays - 1} to 1
              </>
            ) : (
              'Click or drag a chip to bet · Right-click to remove'
            )}
          </div>
        </div>
      </div>
      <div className="rl-dock">
        <Bank bank={s.phase === 'bet' ? left : me.bank} />
        <Rack
          value={chip}
          set={(n) => {
            set(n)
            sound.play('pick')
          }}
          disabled={!betting}
          bank={left}
          drag
        />
        <div className="rl-tools">
          <button disabled={!betting || !stake} onClick={() => send('undo')}>
            <Undo2 /> Undo
          </button>
          <button disabled={!betting || !stake} onClick={() => send('clear')}>
            <Trash2 /> Clear
          </button>
          <button
            disabled={!betting || !me.last.length || wager(me.last) > me.bank}
            onClick={() => send('repeat')}
          >
            <RotateCcw /> Rebet
          </button>
        </div>
        <div className="rl-stake">
          <small>Total bet</small>
          <b>{money(stake)}</b>
        </div>
        {result ? (
          <button className="cs-btn gold" disabled={me.locked} onClick={() => send('next')}>
            {me.locked ? 'Waiting' : 'Next spin'}
          </button>
        ) : (
          <button className="cs-btn gold" disabled={!spin} onClick={() => spin?.(0.4)}>
            {spinning ? 'Spinning…' : me.locked ? 'Waiting' : 'Spin'}
          </button>
        )}
      </div>
    </div>
  )
}
