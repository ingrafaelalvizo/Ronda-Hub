import { useState } from 'react'
import { ChevronsDown, Star, Trophy, ArrowDownLeft, ArrowDown, ArrowDownRight } from 'lucide-react'
import type { GameProps } from '../../packages/game-sdk'
import { Bank, Rack, Timer, useTable } from '../casino/table'
import { money } from '../blackjack/rules'
import { type Match, done, factor, prize } from './rules'
import Board from './Board'
import './plinko.css'
export default function Plinko(props: GameProps) {
  const s = props.state as Match
  const me = s.players.find((p) => p.id === props.me.id)!
  const { sound, attrs } = useTable(props)
  const [lane, aim] = useState(1),
    [selected, set] = useState(50),
    [burst, count] = useState(1),
    [wild, risk] = useState(false)
  const stake = selected <= me.bank ? selected : 10
  const payoutMode = me.active[0]?.wild ?? wild
  const remaining = s.limit - me.sent
  const can = Math.min(remaining, Math.floor(me.bank / stake), 10 - me.active.length)
  const n = burst <= can ? burst : 1
  const choose = (l: number) => {
    sound.play('click')
    aim(l)
  }
  const order = s.players.filter((q) => !q.away).sort((a, b) => b.bank - a.bank)
  const finished = s.over || done(s, me)
  return (
    <div className="cs-game pl-room" {...attrs}>
      <div className="pl-main">
        <aside className="pl-panel">
          <div className="pl-sign">
            <Star fill="currentColor" />
            Plinko
            <Star fill="currentColor" />
          </div>
          <div className="pl-info">
            <strong>
              {remaining} <small>balls left</small>
            </strong>
            <div className="pl-meter">
              <i style={{ width: (remaining / s.limit) * 100 + '%' }} />
            </div>
            <Timer now={props.now} until={s.until} />
          </div>
          <div>
            <span>Launch lane</span>
            <div className="pl-switch">
              {[ArrowDownLeft, ArrowDown, ArrowDownRight].map((Icon, i) => (
                <button
                  key={i}
                  aria-label={['Left lane', 'Center lane', 'Right lane'][i]}
                  aria-pressed={lane === i}
                  onClick={() => choose(i)}
                >
                  <Icon size={21} />
                </button>
              ))}
            </div>
          </div>
          <div>
            <span>Payouts</span>
            <div className="pl-switch">
              {['Steady', 'Wild'].map((label, i) => (
                <button
                  key={label}
                  aria-pressed={payoutMode === !!i}
                  disabled={!!me.active.length}
                  onClick={() => {
                    risk(!!i)
                    sound.play('toggle')
                  }}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          <small>
            {payoutMode
              ? 'Side chutes can reach 75×. Center pays 0.1×.'
              : 'Side chutes can reach 10×. Center pays 0.5×.'}
          </small>
        </aside>
        <div className="pl-field">
          <Board
            players={s.players}
            me={me}
            lane={lane}
            choose={choose}
            wild={payoutMode}
            now={props.now}
            sound={sound}
            still={props.reducedMotion}
          />
        </div>
        <aside className="pl-record">
          <b className="cs-row">
            <Trophy size={20} />
            {order.length > 1 ? 'Standings' : 'Best bounce'}
          </b>
          {order.length > 1 ? (
            order.map((q) => (
              <div key={q.id} className={q === me ? 'pl-me' : ''}>
                <span>{q.name}</span>
                <b>{money(q.bank)}</b>
              </div>
            ))
          ) : (
            <strong>{me.best ? me.best + '×' : '—'}</strong>
          )}
          <b>Last drops</b>
          {!me.recent.length && <small>Pick a stake and drop a ball to get started.</small>}
          {me.recent.slice(0, order.length >= 4 ? 3 : 5).map((b) => (
            <div key={b.number}>
              <span>
                {money(b.stake)} · {factor(b)}×
              </span>
              <strong className={factor(b) > 1 ? 'cs-win' : ''}>{money(prize(b))}</strong>
            </div>
          ))}
        </aside>
      </div>
      <div className="pl-dock">
        <Bank bank={me.bank} />
        <Rack
          value={stake}
          set={(amount) => {
            sound.play('pick')
            set(amount)
          }}
          bank={me.bank}
          disabled={finished}
        />
        <div className="pl-count">
          <small>Balls per drop</small>
          <div className="pl-switch">
            {[1, 3, 5].map((i) => (
              <button
                key={i}
                aria-pressed={n === i}
                disabled={i > can || finished}
                onClick={() => {
                  count(i)
                  sound.play('click')
                }}
              >
                {i}
              </button>
            ))}
          </div>
        </div>
        {s.over ? (
          <button className="cs-btn gold" disabled={me.ready} onClick={() => props.send({ type: 'next' })}>
            {me.ready ? 'Waiting' : 'Final scores'}
          </button>
        ) : (
          <button
            className="cs-btn gold"
            disabled={can < 1}
            onClick={() => {
              sound.play('go')
              props.send({ type: 'drop', lane, stake, wild: payoutMode, count: n, sent: me.sent })
            }}
          >
            <ChevronsDown />
            {finished ? 'Waiting' : can < 1 ? 'In play' : 'Drop ' + n + ' · ' + money(n * stake)}
          </button>
        )}
      </div>
    </div>
  )
}
