import { useEffect, useRef, useState } from 'react'
import { Coins, Handshake, Minus, Mountain, Plus, Shield, Sword, TreePine, Wheat } from 'lucide-react'
import { Btn, Panel, Tabs } from '../common/ui'
import { nature, worth } from './bots'
import { Face, ink, type Mood } from './face'
import { tale } from './events'
import {
  agreement,
  canPay,
  combat,
  empirePower,
  labels,
  money,
  quote,
  lot,
  resources,
  rulers,
  scoutCost,
  side,
  span,
  stances,
  styles,
  titles,
  trainCost,
  type AttackStyle,
  type Clause,
  type Good,
  type MapCity,
  type Offer,
  type Raid,
  type Stance,
  type TownView,
} from './shared'

export type Send = (data: unknown) => void
export const goodIcon = { wood: TreePine, rock: Mountain, food: Wheat, coin: Coins }
export function Price({
  cost,
  stock,
}: {
  cost: Partial<Record<Good, number>>
  stock?: Record<Good, number>
}) {
  return (
    <span className="rc-price">
      {resources
        .filter((k) => cost[k])
        .map((k) => {
          const Icon = goodIcon[k]
          return (
            <i
              key={k}
              className={'is-' + k + (stock && stock[k] < cost[k]! ? ' is-short' : '')}
              title={labels[k]}
            >
              <Icon size={13} />
              {cost[k]}
            </i>
          )
        })}
    </span>
  )
}
function Step({
  value,
  set,
  min,
  max,
  label,
}: {
  value: number
  set: (n: number) => void
  min: number
  max: number
  label: string
}) {
  return (
    <span className="rc-step">
      <Btn
        size="small"
        aria-label={'Less ' + label}
        disabled={value <= min}
        onClick={() => set(value - 1)}
        icon={<Minus size={14} />}
      />
      <b>{value}</b>
      <Btn
        size="small"
        aria-label={'More ' + label}
        disabled={value >= max}
        onClick={() => set(value + 1)}
        icon={<Plus size={14} />}
      />
    </span>
  )
}
const Portraits = ({ list, value, set }: { list: MapCity[]; value: number; set: (n: number) => void }) => (
  <div className="rc-portraits" role="group" aria-label="City">
    {list.map((c) => (
      <button
        key={c.id}
        type="button"
        aria-pressed={c.id === value}
        onClick={() => set(c.id)}
        title={titles[c.id]}
      >
        <Face id={c.id} size={46} />
        <small>{rulers[c.id]}</small>
      </button>
    ))}
  </div>
)
export function RaidPanel({
  v,
  send,
  look,
  first,
}: {
  v: TownView
  send: Send
  look: (id: number) => void
  first?: number
}) {
  const rivals = v.all.filter((c) => !c.ally && !c.hidden && c.id === c.crown),
    c = v.mine
  const [to, setTo] = useState(first ?? rivals[0]?.id ?? -1),
    [lane, setLane] = useState(2),
    [style, setStyle] = useState<AttackStyle>('rush'),
    [men, setMen] = useState(2)
  const enemy = rivals.find((r) => r.id === to) ?? rivals[0]
  if (!enemy) return <p className="rc-note">Every city is on your side. Enjoy the quiet.</p>
  const spy = enemy.city,
    size = Math.max(1, Math.min(men, 8, Math.max(1, c.militia))),
    f = spy && combat(c, spy, lane, size, style, v.seconds)
  const safe = enemy.shieldUntil > v.seconds,
    barracks = empirePower(v, 'barracks') > 0,
    protectedByPact = v.deals.some(
      (d) => d.live && d.clause === 'shield' && (d.a === enemy.id || d.b === enemy.id),
    )
  const blocked = protectedByPact
    ? 'Mutual defense pact'
    : !barracks
      ? 'Build a barracks first'
      : c.attack
        ? 'Your raiders are on the road'
        : safe
          ? 'Protected for ' + (enemy.shieldUntil - v.seconds) + ' s'
          : !c.militia
            ? 'Train guards first'
            : !canPay(c, styles[style].cost)
              ? 'You need ' + money(styles[style].cost)
              : ''
  return (
    <>
      <Portraits
        list={rivals}
        value={enemy.id}
        set={(id) => {
          setTo(id)
          look(id)
        }}
      />
      <div className="rc-objective">
        <Shield size={15} />
        <b>{titles[enemy.id]}</b> {enemy.hearts === 1 ? 'Win to annex' : enemy.hearts + ' hits to annex'} ·{' '}
        {enemy.lands.length} {enemy.lands.length === 1 ? 'land' : 'lands'}
      </div>
      <div className="rc-row">
        <span>
          Guards <b>{c.militia}</b>
          {c.training.length > 0 && <small> +{c.training.length} in training</small>}
        </span>
        <Btn
          size="small"
          disabled={!barracks || !canPay(c, trainCost)}
          onClick={() => send({ type: 'train' })}
          k="G"
        >
          Train <Price cost={trainCost} stock={c.stock} />
        </Btn>
      </div>
      {!spy || !f ? (
        <div className="rc-fog">
          <p>Scout {titles[enemy.id]} to compare lanes for 45 seconds.</p>
          <Btn
            tone="primary"
            disabled={!canPay(c, scoutCost)}
            onClick={() => send({ type: 'scout', to: enemy.id })}
          >
            Send a scout <Price cost={scoutCost} stock={c.stock} />
          </Btn>
        </div>
      ) : (
        <>
          <h4>Lane</h4>
          <div className="rc-lanes">
            {(side(c.id) > 0 ? [0, 1, 2, 3, 4] : [4, 3, 2, 1, 0]).map((l) => {
              const g = combat(c, spy, l, size, style, v.seconds)
              return (
                <button key={l} type="button" aria-pressed={l === lane} onClick={() => setLane(l)}>
                  <b>{l + 1}</b>
                  <span className={g.attack > g.defense ? 'is-good' : 'is-bad'}>
                    <Shield size={13} /> {g.defense}
                  </span>
                </button>
              )
            })}
          </div>
          <h4>Troops</h4>
          <div className="rc-styles">
            {(Object.keys(styles) as AttackStyle[]).map((k) => (
              <button key={k} type="button" aria-pressed={k === style} onClick={() => setStyle(k)}>
                <b>{styles[k].name}</b>
                <small>{styles[k].tip}</small>
                <Price cost={styles[k].cost} stock={c.stock} />
              </button>
            ))}
          </div>
          <div className="rc-row">
            <span>Raiders</span>
            <Step
              value={size}
              set={setMen}
              min={1}
              max={Math.min(8, Math.max(1, c.militia))}
              label="raiders"
            />
          </div>
          <div className={'rc-odds ' + (f.attack > f.defense ? 'is-good' : 'is-bad')}>
            <span>
              Attack <b>{f.attack}</b>
            </span>
            <em>{f.attack > f.defense ? 'You would win' : 'You would lose'}</em>
            <span>
              Defense <b>{f.defense}</b>
            </span>
          </div>
          <small className="rc-note">They can still brace a lane while you march.</small>
        </>
      )}
      <Btn
        tone="danger"
        size="large"
        icon={<Sword size={18} />}
        disabled={!!blocked || !spy}
        onClick={() => send({ type: 'raid', to: enemy.id, lane, men: size, style })}
      >
        {blocked || (spy ? 'March on lane ' + (lane + 1) : 'Scout first')}
      </Btn>
    </>
  )
}
const lines: Record<ReturnType<typeof nature>, string[]> = {
  builder: [
    'My masons are watching your walls.',
    'Good neighbors, good bricks.',
    'Trade first, quarrel later.',
  ],
  raider: [
    'Nice granary. Shame about the fence.',
    'My riders are bored today.',
    'Pay me and I look elsewhere.',
  ],
  trader: ['Everything has a price. Even friendship.', 'I brought samples!', 'The river makes us all rich.'],
}
export function speech(c: MapCity, v: TownView): [string, Mood] {
  const deal = v.deals.find((t) => t.a === c.id || t.b === c.id)
  if (c.oath > v.seconds) return ['A promise is only ink, my friend.', 'sly']
  if (v.mine.oath > v.seconds && c.ai) return ['You broke your word. I do not sign with you.', 'angry']
  if (v.incoming.some((r) => r.from === c.id)) return ['Open the gates. We are almost there!', 'angry']
  if (deal?.live) return ['A pleasure, as always.', 'happy']
  if (deal && deal.a === c.id) return ['I have an offer for you.', 'happy']
  if (deal) return ['Hmm. Let me read the small letters.', 'calm']
  const pool = lines[nature(c.id)]
  return [pool[Math.floor(v.seconds / 30 + c.id) % pool.length], nature(c.id) === 'raider' ? 'sly' : 'calm']
}
const terms: Record<Clause, string> = {
  trade: 'Send goods now, then repeat the shipment. Both cities earn route gold.',
  pass: 'Use each other’s bridges. Cargo arrives in 8 s, not 20 s.',
  shield: 'No raids between you. You can put out each other’s fires.',
  union: 'Pool your scores for a shared victory. Keep separate treasuries and protect each other.',
}
function Deal({ t, v, send }: { t: Offer; v: TownView; send: Send }) {
  const mineFirst = t.a === v.mine.id,
    out = mineFirst ? { good: t.give, n: t.qty } : { good: t.take, n: t.get },
    into = mineFirst ? { good: t.take, n: t.get } : { good: t.give, n: t.qty }
  const strict = t.clause === 'shield' || t.clause === 'union'
  const [sure, setSure] = useState(false)
  return (
    <div className="rc-deal">
      <b>{agreement[t.clause]}</b>
      {t.clause === 'union' && <small>{terms.union}</small>}
      <span>
        {out.n > 0 && (
          <>
            You send <Price cost={{ [out.good]: out.n }} stock={t.live ? undefined : v.mine.stock} />{' '}
          </>
        )}
        {into.n > 0 && (
          <>
            You get <Price cost={{ [into.good]: into.n }} />
          </>
        )}
      </span>
      <small>
        {t.live
          ? (t.transit ? t.route + ' arrives in ' + Math.max(0, t.transit - v.seconds) + ' s · ' : '') +
            'ends in ' +
            Math.max(0, t.expires - v.seconds) +
            ' s'
          : 'Waiting for an answer · ' + Math.max(0, t.expires - v.seconds) + ' s'}
      </small>
      <div className="rc-row">
        {!t.live && !mineFirst && (
          <Btn tone="primary" size="small" sound="success" onClick={() => send({ type: 'sign', id: t.id })}>
            {t.clause === 'union' ? 'Accept alliance' : 'Sign'}
          </Btn>
        )}
        {t.live && mineFirst && t.clause === 'trade' && (
          <Btn
            tone="primary"
            size="small"
            disabled={!!t.transit}
            onClick={() => send({ type: 'shipment', id: t.id })}
          >
            Send again
          </Btn>
        )}
        <Btn
          size="small"
          tone={sure ? 'danger' : 'plain'}
          onClick={() => (t.live && !sure ? setSure(true) : send({ type: 'cancel', id: t.id }))}
        >
          {!t.live ? (mineFirst ? 'Withdraw' : 'Refuse') : sure ? 'Yes, break it' : 'Break treaty'}
        </Btn>
      </div>
      {sure && t.live && (
        <small className="is-bad">
          {strict ? 'Costs 4 gold and 15 happiness. Rulers distrust you for 90 s.' : 'Costs 4 gold.'}
        </small>
      )}
    </div>
  )
}
export function TreatyPanel({
  v,
  send,
  first,
  teams,
}: {
  v: TownView
  send: Send
  first?: number
  teams: boolean
}) {
  const others = v.all.filter((c) => c.id !== v.mine.id && !c.hidden && c.crown === c.id)
  const [to, setTo] = useState(first ?? others[0]?.id ?? -1),
    [clause, setClause] = useState<Clause>('trade'),
    [give, setGive] = useState<Good>('wood'),
    [take, setTake] = useState<Good>('food'),
    [qty, setQty] = useState(6),
    [get, setGet] = useState(6)
  useEffect(() => {
    if (first !== undefined) setTo(first)
  }, [first])
  const c = others.find((o) => o.id === to) ?? others[0]
  if (!c) return <p className="rc-note">No neighbors yet.</p>
  const [words, mood] = speech(c, v),
    deal = v.deals.find((t) => t.a === c.id || t.b === c.id),
    value = qty * worth[give] - get * worth[take],
    tone: Mood = value >= 0 ? 'happy' : value > -3 ? 'calm' : 'angry'
  return (
    <>
      <Portraits list={others} value={c.id} set={setTo} />
      <div className="rc-speech">
        <Face
          id={c.id}
          mood={deal ? mood : c.ai && qty + get > 0 ? (mood === 'angry' ? mood : tone) : mood}
          size={64}
        />
        <p>
          <b>{rulers[c.id]}</b> of {titles[c.id]}
          <q>{words}</q>
        </p>
      </div>
      {deal ? (
        <Deal key={deal.id} t={deal} v={v} send={send} />
      ) : (
        <>
          <Tabs
            value={clause}
            set={(k) => {
              setClause(k)
              if (k === 'union') {
                setQty(0)
                setGet(0)
              } else if (!qty && !get) {
                setQty(6)
                setGet(6)
              }
            }}
            list={(Object.keys(agreement) as Clause[])
              .filter(
                (k) => k !== 'union' || (!teams && !v.deals.some((d) => d.live && d.clause === 'union')),
              )
              .map((value) => ({
                value,
                label: { trade: 'Trade', pass: 'Passage', shield: 'Defense', union: 'Alliance' }[value],
              }))}
          />
          <small className="rc-note">{terms[clause]}</small>
          {(
            [
              ['You send', give, setGive, qty, setQty, v.mine.stock[give]],
              ['You get', take, setTake, get, setGet, 25],
            ] as const
          ).map(([label, good, setGood, n, setN, max]) => (
            <div className="rc-swap" key={label}>
              <span>{label}</span>
              <div>
                {resources.map((k) => {
                  const Icon = goodIcon[k]
                  return (
                    <button
                      key={k}
                      type="button"
                      aria-label={label + ' ' + labels[k]}
                      aria-pressed={k === good}
                      className={'is-' + k}
                      onClick={() => setGood(k)}
                    >
                      <Icon size={16} />
                    </button>
                  )
                })}
              </div>
              <Step value={n} set={setN} min={0} max={Math.min(25, Math.max(n, max))} label={label} />
            </div>
          ))}
          <Btn
            tone="primary"
            size="large"
            icon={<Handshake size={18} />}
            disabled={give === take || (clause === 'trade' && !qty && !get)}
            onClick={() => send({ type: 'offer', to: c.id, give, take, qty, get, clause, duration: 120 })}
          >
            {give === take ? 'Pick two different goods' : 'Send offer'}
          </Btn>
        </>
      )}
    </>
  )
}
export function MarketPanel({ v, send }: { v: TownView; send: Send }) {
  const past = useRef(v.prices),
    open = empirePower(v, 'market') > 0
  useEffect(() => {
    const id = window.setInterval(() => (past.current = now.current), 4000)
    return () => window.clearInterval(id)
  }, [])
  const now = useRef(v.prices)
  now.current = v.prices
  return (
    <>
      <p className="rc-note">
        {open
          ? 'All cities share these prices. Every purchase raises them.'
          : 'Build a workshop to trade here.'}
      </p>
      {(['wood', 'rock', 'food'] as const).map((k) => {
        const q = quote(v.prices[k]),
          Icon = goodIcon[k],
          drift = v.prices[k] - past.current[k]
        return (
          <div className="rc-stall" key={k}>
            <Icon size={20} className={'is-' + k} />
            <span>
              {lot} {labels[k].toLowerCase()}
              <small className={drift > 0.02 ? 'is-bad' : drift < -0.02 ? 'is-good' : ''}>
                {drift > 0.02 ? 'Rising' : drift < -0.02 ? 'Falling' : 'Steady'}
              </small>
            </span>
            <Btn
              size="small"
              sound="coin"
              disabled={!open || v.mine.stock.coin < q.buy}
              onClick={() => send({ type: 'buy', good: k })}
            >
              Buy −{q.buy}
            </Btn>
            <Btn
              size="small"
              sound="cash"
              disabled={!open || v.mine.stock[k] < lot}
              onClick={() => send({ type: 'sell', good: k })}
            >
              Sell +{q.sell}
            </Btn>
          </div>
        )
      })}
    </>
  )
}
export function Alarm({ raid, v, send, look }: { raid: Raid; v: TownView; send: Send; look: () => void }) {
  const left = Math.max(0, raid.arrive - v.seconds),
    { rally } = v.mine,
    set = rally.lane === raid.lane
  return (
    <div className="rc-alarm" role="alert">
      <Face id={raid.from} mood="angry" size={50} />
      <div>
        <strong>
          {titles[raid.from]} attacks lane {raid.lane + 1}
        </strong>
        <span>
          {raid.men} {raid.style ? styles[raid.style].name.toLowerCase() : 'raiders'}
          {raid.style ? '' : ', weapons unknown'} · {left} s
        </span>
        <div className="rc-row">
          {(Object.keys(stances) as Stance[]).map((k, i) => (
            <Btn
              key={k}
              size="small"
              on={set && rally.stance === k}
              tone={raid.style === stances[k].beats ? 'primary' : 'plain'}
              disabled={rally.ready > v.seconds}
              onClick={() => send({ type: 'rally', lane: raid.lane, stance: k })}
              k={['Z', 'X', 'C'][i]}
            >
              {stances[k].name}
            </Btn>
          ))}
          <Btn size="small" tone="ghost" onClick={look} k="F">
            Look
          </Btn>
        </div>
      </div>
    </div>
  )
}
export function Story({ v, send }: { v: TownView; send: Send }) {
  const e = v.mine.event,
    t = e && tale(e.id)
  if (!e || !t) return null
  return (
    <Panel className="rc-story" key={e.id + e.until}>
      <small>{t.who}</small>
      <h3>{t.title}</h3>
      <p>“{t.text}”</p>
      {(
        [
          ['accept', t.a],
          ['decline', t.b],
        ] as const
      ).map(([type, o], i) => (
        <Btn
          key={type}
          tone={i ? 'plain' : 'primary'}
          disabled={!!o.cost && !canPay(v.mine, o.cost)}
          onClick={() => send({ type })}
          k={i ? 'N' : 'Y'}
        >
          {o.label}
          <small>{o.note}</small>
        </Btn>
      ))}
      <i className="rc-fuse" />
    </Panel>
  )
}
export function MiniMap({
  v,
  cam,
  look,
}: {
  v: TownView
  cam: { x: number; z: number; yaw: number; dist: number }
  look: (x: number, z: number) => void
}) {
  const blocks = Math.max(2, Math.ceil(v.all.length / 2)),
    width = blocks * span + 6,
    flip = side(v.mine.id) < 0
  const view = useRef<SVGGElement>(null)
  useEffect(() => {
    let id = 0
    const draw = () => {
      view.current?.setAttribute(
        'transform',
        `translate(${cam.x} ${cam.z}) rotate(${(-cam.yaw * 180) / Math.PI}) scale(${cam.dist / 34})`,
      )
      id = requestAnimationFrame(draw)
    }
    draw()
    return () => cancelAnimationFrame(id)
  }, [cam])
  return (
    <svg
      className="rc-map"
      viewBox={`${-span / 2 - 3} -31 ${width} 62`}
      style={{ transform: flip ? 'rotate(180deg)' : undefined }}
      role="img"
      aria-label="Map of the river"
      onPointerDown={(e) => {
        const m = e.currentTarget.getScreenCTM()
        if (!m) return
        const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse())
        look(p.x, p.y)
      }}
    >
      <rect x="-20" y="-31" width={width + 20} height="62" fill="#b9c98a" />
      <path d={`M-20 0Q0 3 ${width / 3} 0T${width + 10} 0`} stroke="#5fa9b8" strokeWidth="10" fill="none" />
      {v.all
        .filter((c) => !c.hidden)
        .map((c) => (
          <g key={c.id} transform={`translate(${Math.floor(c.id / 2) * span} ${side(c.id) * 16})`}>
            <rect
              x="-9"
              y="-9"
              width="18"
              height="18"
              rx="3"
              fill={ink(c.crown)}
              stroke={c.crown === v.mine.id ? '#fff' : '#3b2a2088'}
              strokeWidth={c.crown === v.mine.id ? 2 : 1}
            />
            {c.crown === c.id && (
              <path
                d="M-5 3 L-6 -3 L-2 0 L0 -5 L2 0 L6 -3 L5 3 Z"
                fill="#fff1b0"
                stroke="#6d4a22"
                strokeWidth=".6"
              />
            )}
            {c.fires.length > 0 && <circle r="5" fill="#ff7a2a" className="rc-blink" />}
          </g>
        ))}
      {v.bridges.map((b) => (
        <rect
          key={b.id}
          x={b.id * span - 1.8}
          y="-6.5"
          width="3.6"
          height="13"
          fill={b.owner < 0 ? '#8d7a5c55' : ink(b.owner)}
          stroke="#3b2a20"
          strokeWidth=".6"
        />
      ))}
      {v.raids.map((r) => {
        const f = Math.min(1, (v.seconds - r.depart) / (r.arrive - r.depart)),
          a = [Math.floor(r.from / 2) * span, side(r.from) * 12],
          b = [Math.floor(r.to / 2) * span, side(r.to) * 8]
        return (
          <g key={r.from}>
            <line x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke="#c8372c" strokeDasharray="2 2" />
            <circle
              cx={a[0] + (b[0] - a[0]) * f}
              cy={a[1] + (b[1] - a[1]) * f}
              r="2.6"
              fill={ink(r.from)}
              stroke="#c8372c"
              strokeWidth="1.2"
            />
          </g>
        )
      })}
      <g ref={view}>
        <path d="M-12-7H12L8 6H-8Z" fill="#ffffff2e" stroke="#fff" strokeWidth="1" />
      </g>
    </svg>
  )
}
export function Finale({ v }: { v: TownView }) {
  const h = v.history ?? [],
    w = 560,
    high = 190,
    peak = Math.max(100, ...h.flat())
  const x = (i: number) => (i / Math.max(1, h.length - 1)) * w,
    y = (n: number) => high - (n / peak) * (high - 12),
    big = [...(v.moments ?? [])].filter((m) => m.kind !== 'build').slice(-14)
  const won = v.winners.includes(v.mine.id)
  return (
    <div className="rc-finale">
      <h2>
        {v.result.startsWith('Tie')
          ? 'The river is shared'
          : won
            ? 'Your crown rules the river'
            : titles[v.winners[0] ?? 0] + ' rules the river'}
      </h2>
      <p>{v.result}</p>
      <div className="rc-crowned">
        {v.winners.slice(0, 4).map((id) => (
          <Face key={id} id={id} mood="happy" size={72} />
        ))}
      </div>
      <svg viewBox={`0 0 ${w} ${high + 26}`} role="img" aria-label="Progress of each city over time">
        {v.seconds >= v.reveal && (
          <line
            x1={(w * v.reveal) / v.seconds}
            x2={(w * v.reveal) / v.seconds}
            y1="0"
            y2={high}
            stroke="#c99a3e"
            strokeDasharray="6 5"
          />
        )}
        {v.all.map((c) => (
          <polyline
            key={c.id}
            points={h.map((r, i) => x(i) + ',' + y(r[c.id] ?? 0)).join(' ')}
            fill="none"
            stroke={ink(c.id)}
            strokeWidth={c.id === v.mine.id ? 4.5 : 2.5}
            strokeLinejoin="round"
          />
        ))}
        {big.map((m, i) => (
          <g
            key={i}
            transform={`translate(${Math.min(w - 8, (m.t / Math.max(1, v.seconds)) * w)} ${high + 14})`}
          >
            <circle r="7" fill={ink(m.city)} stroke="#3b2a20" />
            <text textAnchor="middle" y="4" fontSize="10">
              {{ raid: '⚔', held: '⛨', pact: '✎', betray: '!', build: '⌂', quest: '★' }[m.kind]}
            </text>
          </g>
        ))}
      </svg>
      <ol>
        {(big.length ? big : (v.moments ?? [])).slice(-4).map((m, i) => (
          <li key={i}>
            <b>
              {Math.floor(m.t / 60)}:{String(m.t % 60).padStart(2, '0')}
            </b>{' '}
            {m.text}
          </li>
        ))}
      </ol>
    </div>
  )
}
