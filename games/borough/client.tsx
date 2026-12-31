import { useEffect, useState } from 'react'
import {
  Anchor,
  BookOpen,
  Clock4,
  Coins,
  Flag,
  Gavel,
  HandCoins,
  Landmark,
  LineChart,
  Map,
  Newspaper,
  Sailboat,
  Ship,
  Smile,
  Sparkles,
  Ticket,
  Trophy,
  X,
} from 'lucide-react'
import type { GameProps } from '../../packages/game-sdk'
import { Board, Effects, useHarborEffects } from './board'
import { Die, Mini, Piece } from './harbor'
import {
  district,
  districts,
  paints,
  pennants,
  places,
  price,
  owned,
  rent,
  rentFor,
  worth,
  goals,
  emotes,
  free,
  loanCost,
  loanSize,
  forecast,
  inSet,
  minBid,
  upgradeCost,
  callPrize,
  stake,
  fare,
  type Harbor,
  type Sailor,
} from './wharf'
import './wharf.css'

type Send = (type: string, fields?: Record<string, unknown>) => void
type Common = { s: Harbor; me: Sailor; send: Send }
const icons: Record<string, typeof Gavel> = {
  goal: Trophy,
  fest: Sparkles,
  loan: Landmark,
  sell: HandCoins,
  lap: Flag,
  call: Ticket,
  ship: Anchor,
  ferry: Ship,
  rent: Coins,
  card: Sparkles,
  buy: Map,
  build: Landmark,
  gavel: Gavel,
  deal: HandCoins,
}
const find = (s: Harbor, id: string) => s.sailors.find((p) => p.id === id)!
const secs = (until: number, now: number) => Math.max(0, Math.ceil((until - now) / 1000))

function Ledger({ s }: { s: Harbor }) {
  const y0 = Math.min(...s.graph.flat(), ...s.sailors.map((q) => worth(s, q))) - 15,
    y1 = Math.max(...s.graph.flat(), ...s.sailors.map((q) => worth(s, q))) + 15
  const points = [...s.graph, s.sailors.map((q) => worth(s, q))]
  const rank = s.sailors.slice().sort((a, b) => worth(s, b) - worth(s, a))
  return (
    <>
      <svg className="hh-graph" viewBox="0 0 340 90" aria-label="Net worth over time">
        {[10, 30, 50, 70].map((y) => (
          <path key={y} d={'M4 ' + y + 'H336'} stroke="#19384933" strokeDasharray="5 3" />
        ))}
        {s.sailors.map((q, i) => (
          <polyline
            key={q.id}
            fill="none"
            strokeWidth="3.5"
            stroke={pennants[i]}
            strokeLinejoin="round"
            points={points
              .map((v, j) =>
                [6 + (328 * j) / (points.length - 1), 85 - (80 * (v[i] - y0)) / (y1 - y0)].join(','),
              )
              .join(' ')}
          />
        ))}
      </svg>
      {rank.map((q) => (
        <div className="hh-line" key={q.id}>
          <i style={{ background: pennants[s.sailors.indexOf(q)] }} />
          {q.name}
          <b>¤{worth(s, q)}</b>
        </div>
      ))}
    </>
  )
}

function Lot({ s, me, send, i, pinned }: { i: number; pinned: boolean } & Common) {
  const [swap, trade] = useState(-1)
  const [amount, bid] = useState(price(i) + 25)
  const lot = s.lots[i],
    owner = find(s, lot.owner),
    d = district(i),
    level = lot.level
  const here = inSet(s, me.id, d),
    mine = me.id === s.who
  const cost = me.coupon ? 0 : upgradeCost
  return (
    <article
      className={'hh-card' + (pinned ? ' pinned' : '')}
      style={{ borderColor: price(i) ? paints[d] : '#d8a355' }}
    >
      <div className="hh-deed">
        <Mini i={i} level={level} night={s.round / s.max > 0.76} />
        <div>
          <small>{price(i) ? districts[d] + ' · ' + here + '/3 owned' : 'Public dock'}</small>
          <h3>{places[i]}</h3>
          {price(i) ? (
            owner ? (
              <span>
                {owner === me ? 'Your lot' : owner.name} · Tier {level + 1} · Rent ¤{rent(s, i)}
              </span>
            ) : s.auction?.index === i ? (
              'Auction in progress'
            ) : (
              <span>
                Price ¤{price(i)} · Earn ¤{rentFor(s, i, 0, here + 1)} rent
              </span>
            )
          ) : i === 4 || i === 16 ? (
            'Collect ¤25 + ¤12 per lot. Cross for ¤15.'
          ) : i === 8 || i === 20 ? (
            'Draw an event card.'
          ) : (
            'Collect ¤65 in supplies.'
          )}
        </div>
      </div>
      {!!price(i) && pinned && (
        <p>Three in a district pay ×2.2 rent. {s.fest === d ? 'Festival · ×1.5' : ''}</p>
      )}
      {pinned && owner === me && level < 3 && (
        <button
          className="hh-primary"
          disabled={!mine || !s.permit || free(s, me) < cost}
          onClick={() => send('upgrade', { n: i })}
        >
          {!mine
            ? 'Upgrade on your turn'
            : !s.permit
              ? 'Permit used this turn'
              : 'Upgrade ¤' + cost + ' · Rent rises to ¤' + rentFor(s, i, level + 1, here)}
        </button>
      )}
      {pinned && owner && owner !== me && (
        <>
          {mine && s.haggle ? (
            <div className="hh-trade">
              <label>
                Cash{' '}
                <input
                  aria-label="Offer amount"
                  type="number"
                  min={swap < 0 ? price(i) : 0}
                  max={free(s, me)}
                  value={amount}
                  onChange={(e) => bid(+e.target.value)}
                />
              </label>
              <select aria-label="Add a property" value={swap} onChange={(e) => trade(+e.target.value)}>
                <option value="-1">Cash only</option>
                {owned(s, me.id).map((k) => (
                  <option key={k} value={k}>
                    + {places[k]}
                  </option>
                ))}
              </select>
              <button
                className="hh-primary"
                disabled={
                  !Number.isInteger(amount) || amount < (swap < 0 ? price(i) : 0) || amount > free(s, me)
                }
                onClick={() => send('bid', { n: i, swap, amount })}
              >
                Make offer
              </button>
            </div>
          ) : (
            <small>{mine ? 'Offer used this turn' : 'Make an offer on your turn.'}</small>
          )}
        </>
      )}
    </article>
  )
}

function Negotiation({ s, me, send, now }: Common & { now: number }) {
  const d = s.deal!,
    seller = me.id === d.seller,
    mine = me.id === d.to
  const [amount, change] = useState(Math.max(0, d.amount + (seller ? 25 : -25)))
  return (
    <article className="hh-card pinned">
      <small>
        Offer {d.round}/4 · {secs(d.until, now)}s
      </small>
      <h3>
        {places[d.index]} for ¤{d.amount}
        {d.swap >= 0 ? ' + ' + places[d.swap] : ''}
      </h3>
      <p>
        {find(s, d.buyer).name} buys from {find(s, d.seller).name}.
      </p>
      {mine ? (
        <>
          <div className="hh-trade">
            <button
              className="hh-primary"
              disabled={free(s, find(s, d.buyer)) < d.amount}
              onClick={() => send('accept')}
            >
              Accept
            </button>
            <button onClick={() => send('reject')}>Decline</button>
          </div>
          {d.round < 4 && (
            <div className="hh-trade">
              <label>
                Cash{' '}
                <input
                  value={amount}
                  aria-label="Counter amount"
                  type="number"
                  min={0}
                  step={5}
                  max={2000}
                  onChange={(e) => change(+e.target.value)}
                />
              </label>
              <button
                disabled={
                  amount === d.amount ||
                  !Number.isInteger(amount) ||
                  amount < 0 ||
                  amount > 2000 ||
                  (!seller && amount > free(s, me))
                }
                onClick={() => send('counter', { amount })}
              >
                Counter
              </button>
            </div>
          )}
        </>
      ) : (
        <>
          <p>Waiting for {find(s, d.to).name}…</p>
          {me.id === d.buyer && <button onClick={() => send('cancel')}>Withdraw</button>}
        </>
      )}
    </article>
  )
}

function Portfolio({ s, me, send, inspect }: Common & { inspect: (i: number) => void }) {
  const funds = free(s, me)
  return (
    <>
      <h3>Your portfolio · ¤{worth(s, me)}</h3>
      <p>
        ¤{funds} free · {me.loans} loans · {me.done.length} completed contracts
      </p>
      <div className="hh-trade">
        <button disabled={me.loans >= 2} onClick={() => send('loan')}>
          Borrow ¤{loanSize}
        </button>
        <button disabled={!me.loans || funds < loanCost} onClick={() => send('repay')}>
          Repay ¤{loanCost}
        </button>
      </div>
      <p>Each loan takes ¤{loanCost} off your net worth.</p>
      {owned(s, me.id).map((i) => (
        <button key={i} className="hh-line" onClick={() => inspect(i)}>
          <i style={{ background: paints[district(i)] }} />
          {places[i]} · Tier {s.lots[i].level + 1}
          <b>Rent ¤{rent(s, i)}</b>
        </button>
      ))}
      <h4>Private contracts</h4>
      {me.goals.map((g) => (
        <div key={g} className="hh-line">
          {goals[g].text} · {goals[g].have(s, me)}/{goals[g].need}
          <b>+¤{goals[g].pay}</b>
        </div>
      ))}
    </>
  )
}

export default function HarborGame(p: GameProps) {
  const s = p.state as Harbor,
    me = find(s, p.me.id),
    turn = find(s, s.who),
    mine = turn === me
  const [now, tick] = useState(() => p.now())
  const [hover, preview] = useState(-1),
    [chosen, select] = useState(-1),
    [tab, open] = useState('')
  const { beats, sound, unlock } = useHarborEffects(p, s)
  const focus = chosen >= 0 ? chosen : hover
  const funds = free(s, me),
    a = s.auction,
    d = s.deal
  const offer = !!d && (d.buyer === me.id || d.seller === me.id)
  const canCall = (!mine || s.action !== 'move') && !me.call && funds >= stake
  const left = secs(s.until, now)
  const reset = () => {
    open('')
    select(-1)
    preview(-1)
  }
  const inspect = (i: number) => {
    open('')
    select(i === chosen ? -1 : i)
    preview(-1)
    sound.play('paper', { gain: 0.8 })
  }
  const send: Send = (type, fields = {}) => {
    if (p.paused) return
    sound.play('click', { gain: 0.55 })
    p.send({ type, ...fields })
    if (!['raise', 'loan', 'repay', 'emote'].includes(type)) reset()
  }
  useEffect(() => {
    const timer = window.setInterval(() => tick(p.now()), 250)
    const esc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') reset()
    }
    window.addEventListener('keydown', esc)
    return () => {
      clearInterval(timer)
      window.removeEventListener('keydown', esc)
    }
  }, [p.now])
  useEffect(() => {
    if (offer) reset()
  }, [offer])
  useEffect(() => {
    if (s.over) reset()
  }, [!!s.over])
  const tabs = [
    ['Holdings', Landmark],
    ['Standings', LineChart],
    ['News', Newspaper],
    ['Rules', BookOpen],
  ] as const
  const common = { s, me, send }
  return (
    <div
      inert={p.paused}
      className={'hh' + (p.reducedMotion ? ' still' : '')}
      onPointerDownCapture={unlock}
      onKeyDownCapture={unlock}
    >
      <Board s={s} focus={focus} select={inspect} hover={preview} still={p.reducedMotion}>
        {s.over ? (
          <article className="hh-card pinned">
            <h3>{s.sailors.slice().sort((a, b) => worth(s, b) - worth(s, a))[0].name} wins the harbor</h3>
            <Ledger s={s} />
            {s.over.awards.map((q) => (
              <div className="hh-line" key={q.title}>
                {q.title} · {find(s, q.who).name}
                <b>{q.text}</b>
              </div>
            ))}
            <button
              className="hh-primary"
              disabled={s.over.ready.includes(me.id)}
              onClick={() => send('done')}
            >
              Results · {secs(s.over.until, now)}s
            </button>
          </article>
        ) : offer ? (
          <Negotiation key={d!.round} {...common} now={now} />
        ) : (
          <>
            {tab ? (
              <article className="hh-card pinned">
                {tab === 'Holdings' ? (
                  <Portfolio {...common} inspect={inspect} />
                ) : tab === 'Standings' ? (
                  <>
                    <h3>Net worth</h3>
                    <Ledger s={s} />
                  </>
                ) : tab === 'News' ? (
                  <>
                    <h3>Shipping news</h3>
                    {s.history.map((h) => {
                      const Icon = icons[h.icon] ?? Anchor
                      return (
                        <p className="hh-news" key={h.id}>
                          <Icon size={17} />
                          {h.text}
                        </p>
                      )
                    })}
                  </>
                ) : tab === 'Rules' ? (
                  <>
                    <h3>Own the waterfront</h3>
                    <p>
                      The richest captain after {s.max} tides wins. Cash, lots and buildings count. Debts come
                      off your total.
                    </p>
                    <p>
                      Pick a die to sail. Buy vacant lots, or pass for a live auction. Each lap pays ¤120. The
                      trailing captain can earn an extra die.
                    </p>
                    <p>
                      Click any lot to upgrade or make an offer once each turn. Two in a district pay ×1.4
                      rent, three pay ×2.2. Festivals add 50%. Next up · {districts[s.next]}.
                    </p>
                    <p>
                      Check Holdings for private contracts and loans. While others sail, guess their die. A
                      correct call pays ¤20. A miss costs ¤15.
                    </p>
                  </>
                ) : (
                  <>
                    <h3>Send a reaction</h3>
                    <div className="hh-emotes">
                      {emotes.map((e, n) => (
                        <button
                          key={n}
                          onClick={() => {
                            send('emote', { n })
                            reset()
                          }}
                        >
                          {e}
                        </button>
                      ))}
                    </div>
                  </>
                )}
              </article>
            ) : focus !== -1 ? (
              <Lot key={focus} {...common} i={focus} pinned={chosen !== -1} />
            ) : null}
            {(tab || chosen !== -1) && (
              <button aria-label="Close card" className="hh-close" onClick={reset}>
                <X size={21} />
              </button>
            )}
          </>
        )}
      </Board>
      <aside className="hh-cabinet">
        <header>
          <span>
            <Anchor size={20} />
            Tide {s.round} / {s.max}
          </span>
          <b>¤{funds} free</b>
        </header>
        <div className="hh-orders">
          <section className="hh-title">
            <h2>{s.over ? 'Season complete' : mine ? 'Your turn' : turn.name + '’s turn'}</h2>
            {!s.over && (
              <span className={left < 7 ? 'urgent' : ''}>
                <Clock4 size={17} />
                {left}s
              </span>
            )}
          </section>
          {!s.over && (
            <div className="hh-clock">
              <i style={{ width: Math.min(100, (left / 30) * 100) + '%' }} />
            </div>
          )}
          {s.over ? (
            <p>Highest net worth wins.</p>
          ) : offer ? (
            <p>Review the trade over the bay.</p>
          ) : s.action === 'move' ? (
            <>
              <p>
                {mine
                  ? 'Pick a die to sail'
                  : me.call
                    ? 'You called ' + me.call + '.'
                    : canCall
                      ? 'Call their sail · Win ¤' + callPrize + ' or pay ¤' + stake
                      : 'Watch the next sail'}
              </p>
              <div className="hh-dice" key={s.roll}>
                {s.dice.map((n, j) => {
                  const f = forecast(s, turn.id, n)
                  return (
                    <button
                      key={n}
                      disabled={!mine && !canCall}
                      aria-label={
                        mine ? 'Sail ' + n + ' to ' + places[f.i] : 'Call ' + (n > 3 ? 'long' : 'short')
                      }
                      onPointerEnter={() => preview(f.i)}
                      onPointerLeave={() => preview(-1)}
                      onClick={() =>
                        mine ? send('sail', { n }) : send('call', { call: n > 3 ? 'long' : 'short' })
                      }
                    >
                      <Die n={n} still={p.reducedMotion} />
                      <span>
                        <b>{!mine ? (n > 3 ? 'Long' : 'Short') : places[f.i]}</b>
                        <small>{mine ? (f.lap ? '+¤120 · ' : '') + f.text : places[f.i] + ' · ' + n}</small>
                      </span>
                      {j === 2 && <Sparkles size={16} />}
                    </button>
                  )
                })}
              </div>
            </>
          ) : mine ? (
            <div className="hh-action">
              <p>
                {s.action === 'buy'
                  ? places[me.pos] +
                    ' · Earn ¤' +
                    rentFor(s, me.pos, 0, inSet(s, me.id, district(me.pos)) + 1) +
                    ' rent'
                  : s.ferry
                    ? 'Cross to the opposite ferry?'
                    : s.permit
                      ? 'Pick a lot to upgrade or trade.'
                      : 'Permit used. You can still trade.'}
              </p>
              {s.action === 'buy' && (
                <button className="hh-primary" disabled={funds < price(me.pos)} onClick={() => send('buy')}>
                  Buy {places[me.pos]} · ¤{price(me.pos)}
                </button>
              )}
              {s.ferry && (
                <button className="hh-primary" disabled={funds < fare} onClick={() => send('ferry')}>
                  Take ferry · ¤{fare}
                </button>
              )}
              {s.lots[me.pos].owner === me.id && s.permit && s.lots[me.pos].level < 3 && (
                <button
                  disabled={!me.coupon && funds < upgradeCost}
                  onClick={() => send('upgrade', { n: me.pos })}
                >
                  Upgrade {places[me.pos]} · ¤{me.coupon ? 0 : upgradeCost}
                </button>
              )}
              <button className={s.action === 'buy' ? '' : 'hh-primary'} onClick={() => send('end')}>
                {s.action === 'buy' ? 'Pass to auction' : 'End turn'}
              </button>
            </div>
          ) : (
            <div className="hh-action">
              <p>
                {turn.name} landed on {places[turn.pos]}.{' '}
                {me.call
                  ? 'You called ' + me.call + '.'
                  : canCall
                    ? 'Guess the next sail for ¤20. Miss and pay ¤15.'
                    : ''}
              </p>
              {canCall && (
                <div className="hh-trade">
                  <button onClick={() => send('call', { call: 'short' })}>Short · 1–3</button>
                  <button onClick={() => send('call', { call: 'long' })}>Long · 4–6</button>
                </div>
              )}
            </div>
          )}
        </div>
        {a && (
          <div className="hh-auction">
            <div className="hh-title">
              <b>
                <Gavel size={17} /> {places[a.index]} · {secs(a.until, now)}s
              </b>
              <small>{a.leader ? find(s, a.leader).name + ' ¤' + a.high : 'Open bids'}</small>
            </div>
            <div className="hh-trade">
              <button
                className="hh-primary"
                disabled={me.id === a.leader || minBid(a) > funds}
                onClick={() => send('raise', { amount: minBid(a) })}
              >
                Bid ¤{minBid(a)}
              </button>
              <button
                disabled={me.id === a.leader || minBid(a) + 20 > funds}
                onClick={() => send('raise', { amount: minBid(a) + 20 })}
              >
                Bid ¤{minBid(a) + 20}
              </button>
            </div>
          </div>
        )}
        <div className="hh-standings">
          <h4>
            <span>Captains</span>
            <span>Net worth</span>
          </h4>
          {s.sailors.map((q, i) => {
            const bubble = beats.findLast((b) => b.k === 'say' && b.who === q.id)
            return (
              <div key={q.id} data-holder={i} className={'hh-score' + (q === turn ? ' now' : '')}>
                <Piece n={i} />
                <div>
                  <b>
                    {q === me ? 'You' : q.name}
                    {q.away ? ' · Away' : q.bot ? ' · Bot' : ''}
                  </b>
                  <small>
                    ¤{q.cash} cash · {owned(s, q.id).length === 1 ? '1 lot' : owned(s, q.id).length + ' lots'}
                  </small>
                </div>
                <strong>¤{worth(s, q)}</strong>
                {bubble?.k === 'say' && <span key={bubble.serial}>{bubble.text}</span>}
              </div>
            )
          })}
        </div>
        <button className="hh-last" onClick={() => open('News')} aria-live="polite">
          <Sailboat size={18} />
          {s.history[0]?.text}
        </button>
        <nav>
          {tabs.map(([name, Icon]) => (
            <button
              key={name}
              aria-pressed={tab === name}
              onClick={() => {
                select(-1)
                open(name === tab ? '' : name)
              }}
            >
              <Icon size={18} />
              {name}
            </button>
          ))}
          <button aria-label="React" onClick={() => open('React')}>
            <Smile size={21} />
          </button>
        </nav>
      </aside>
      <Effects beats={beats} s={s} still={p.reducedMotion} />
    </div>
  )
}
