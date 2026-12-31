import type { CSSProperties } from 'react'
import { Crown, Spade } from 'lucide-react'
import { rank, ranks, value } from './rules'

// Draw suit marks as paths so the faces also work without symbol fonts.
const suitMarks = [
  'M0 -10 C-1 -7 -10 -3 -10 2 C-10 8 -3 9 -1 5 Q-1 8 -4 10 H4 Q1 8 1 5 C3 9 10 8 10 2 C10 -3 1 -7 0 -10Z',
  'M0 10 C-2 7 -10 1 -10 -4 A5.4 5.4 0 0 1 0 -7 A5.4 5.4 0 0 1 10 -4 C10 1 2 7 0 10Z',
  'M-3.2 -1 A5 5 0 1 1 3.2 -1 A5 5 0 1 1 1 5 Q1 8 4 10 H-4 Q-1 8 -1 5 A5 5 0 1 1 -3.2 -1Z',
  'M0 -11 L8 0 0 11 -8 0Z',
]

const points: [number, number][][] = [
  [],
  [[50, 70]],
  [
    [50, 32],
    [50, 108],
  ],
  [
    [50, 32],
    [50, 70],
    [50, 108],
  ],
  [
    [33, 32],
    [67, 32],
    [33, 108],
    [67, 108],
  ],
]
// The outer columns and inner pips form the familiar symmetrical numbered cards.
for (let n = 5; n <= 10; n++) {
  const lines = n === 5 ? [32, 108] : n < 9 ? [32, 70, 108] : [29, 56, 84, 111]
  const extra = n === 5 || n === 9 ? [70] : n === 7 ? [51] : n === 8 ? [51, 89] : n === 10 ? [43, 97] : []
  points[n] = lines
    .flatMap(
      (y) =>
        [
          [33, y],
          [67, y],
        ] as [number, number][],
    )
    .concat(extra.map((y) => [50, y] as [number, number]))
}
export function Card({ card, order = 0 }: { card: number; order?: number }) {
  const index = rank(card)
  const suit = Math.floor(card / 13)
  const symbol = suitMarks[suit]
  const label = ranks[index]
  return (
    <span
      className={'bj-card' + (card < 0 ? ' bj-back' : '')}
      aria-label={card < 0 ? 'Face down' : label + ' of ' + ['spades', 'hearts', 'clubs', 'diamonds'][suit]}
      role="img"
      style={{ '--order': order } as CSSProperties}
    >
      {card < 0 ? (
        <i>
          <Spade fill="currentColor" />
        </i>
      ) : (
        <svg viewBox="0 0 100 140" fill={suit % 2 ? '#ce3247' : '#162742'} aria-hidden>
          {[0, 180].map((angle) => (
            <g key={angle} transform={'rotate(' + angle + ' 50 70)'} fontSize={20}>
              <text x="12.5" y="21" textLength={index === 9 ? 21 : undefined} lengthAdjust="spacingAndGlyphs">
                {label}
              </text>
              <path d={symbol} transform="translate(12.5 31) scale(.61)" />
            </g>
          ))}
          {index >= 10 || index === 0 ? (
            <g>
              <path fill="none" stroke="#d9ad55" strokeWidth="1.4" d="M50 17 84 69 50 123 16 69Z" />
              <path stroke="#d9ad55" strokeWidth="0.8" fill="#f8eacc" d="M50 24 79 69 50 116 21 69Z" />
              {index >= 10 && (
                <Crown
                  x={33}
                  y={38}
                  width={34}
                  height={30}
                  color="#a66719"
                  fill="#e7bb52"
                  strokeWidth={1.4}
                />
              )}
              <path
                d={symbol}
                transform={index === 0 ? 'translate(50 70) scale(2.3)' : 'translate(50 82) scale(1.45)'}
              />
            </g>
          ) : (
            points[index + 1].map(([x, y], i) => (
              <path
                key={i}
                d={symbol}
                transform={'translate(' + x + ' ' + y + ') scale(' + (y > 70 ? '-.84' : '.84') + ')'}
              />
            ))
          )}
        </svg>
      )}
    </span>
  )
}

export function Cards({ cards, hidden = false }: { cards: number[]; hidden?: boolean }) {
  const faces = hidden ? [...cards, -1] : cards
  const count = faces.length
  return (
    <div
      className="bj-cards"
      style={{ '--count': count, '--step': Math.min(0.77, 1.86 / Math.max(1, count - 1)) } as CSSProperties}
    >
      {faces.map((card, i) => (
        <Card key={i + '/' + card} card={card} order={i} />
      ))}
    </div>
  )
}
export function Total({ cards, soft = true }: { cards: number[]; soft?: boolean }) {
  const v = value(cards)
  return (
    <b className={'bj-total' + (v.total > 21 ? ' negative' : v.total === 21 ? ' positive' : '')}>
      {v.total > 21 ? 'Bust ' : soft && v.soft && v.total < 21 ? 'Soft ' : ''}
      {v.total}
    </b>
  )
}
export function Chip({ amount }: { amount: number }) {
  return (
    <span className="bj-chip" data-value={amount}>
      <b>{amount}</b>
    </span>
  )
}
export function Felt() {
  return (
    <svg className="bj-felt" viewBox="0 0 1440 790" preserveAspectRatio="none" aria-hidden>
      <defs>
        <pattern id="bj-cross" width="12" height="12" patternUnits="userSpaceOnUse">
          <path d="M0 0 12 12 M0 12 12 0" stroke="#ccecca" strokeOpacity=".055" strokeWidth="1" />
        </pattern>
        <linearGradient id="bj-brass">
          <stop stopColor="#93734a" />
          <stop offset=".45" stopColor="#ffdfa1" />
          <stop offset="1" stopColor="#a37b41" />
        </linearGradient>
      </defs>
      <path d="M0 0H1440V790H0Z" fill="url(#bj-cross)" />
      {[0, 1].map((i) => (
        <g
          key={i}
          transform={i ? 'translate(1440 0) scale(-1 1)' : undefined}
          stroke="url(#bj-brass)"
          fill="none"
        >
          <path d="M0 0V400Q0 744 720 744" strokeWidth="43" stroke="#131429" />
          <path d="M22 0V390Q22 720 720 720" strokeWidth="3" />
          <path d="M31 0V385Q31 712 720 712" strokeOpacity=".67" />
          <path d="M43 0V370Q43 699 720 699" strokeOpacity=".4" strokeDasharray="3 5" />
          <path d="M329 0 Q351 239 600 290 M337 0 Q360 233 608 286" strokeOpacity=".5" />
          <path d="M353 0Q369 212 589 273" strokeOpacity=".4" strokeDasharray="4 10" />
          <path d="M0 470Q180 410 430 440 L458 443 432 434Q210 393 0 452" strokeOpacity=".3" />
        </g>
      ))}
    </svg>
  )
}
