import { memo, useEffect, useRef } from 'react'
import { colors, symbols, type Card } from './cards'
import { Ban, ArrowLeftRight, CloudLightning, Sparkles } from 'lucide-react'

const range = (n: number) => Array.from({ length: n }, (_, i) => i)
const fills = ['#ff5b68', '#3587ff', '#ffb21a', '#02ca9f']
const actions: Partial<Record<string, typeof Ban>> = {
  Skip: Ban,
  Turn: ArrowLeftRight,
  Storm: CloudLightning,
  Wild: Sparkles,
}
export const Face = memo(function Face({ h, v }: { h: number; v: string }) {
  const Icon = actions[v]
  const number = Icon ? <Icon size="1em" strokeWidth={3} /> : v
  return (
    <span
      className={'cc-face' + (h < 0 ? ' wild' : '')}
      style={{ '--suit': fills[h] } as React.CSSProperties}
    >
      <svg className="cc-stars" viewBox="0 0 100 142" aria-hidden="true">
        {range(6).map((i) => (
          <path
            key={i}
            d={`M-5 ${68 + i * 7} Q31 ${96 + i * 6} 55 ${50 + i * 7} T108 ${18 + i * 8}`}
            fill="none"
            stroke="#fff"
            opacity=".38"
            strokeWidth={i === 3 ? 5 : 1.3}
          />
        ))}
        {[
          [72, 13],
          [82, 23],
          [16, 115],
          [25, 126],
          [56, 16],
          [35, 120],
        ].map(([x, y], i) => (
          <path
            key={i}
            transform={`translate(${x},${y}) scale(${i % 2 ? 0.56 : 1})`}
            fill="white"
            d="M0 -6Q0 0 -5 0Q0 0 0 6Q0 0 5 0Q0 0 0 -6"
          />
        ))}
      </svg>
      <span className="cc-pip">
        {number}
        <i>{symbols[h] ?? '✦'}</i>
      </span>
      <b className={Icon || v === '+2' ? 'action' : ''}>{number}</b>
      <span className="cc-pip">
        {number}
        <i>{symbols[h] ?? '✦'}</i>
      </span>
      {Icon && <em>{v}</em>}
    </span>
  )
})

const Sky = memo(function Sky() {
  return (
    <>
      <defs>
        <linearGradient id="cc-sky" x2="0" y2="1">
          <stop stopColor="#071036" />
          <stop offset=".46" stopColor="#363070" />
          <stop offset="1" stopColor="#ffa2a4" />
        </linearGradient>
        <linearGradient id="cc-water" x2="0" y2="1">
          <stop stopColor="#796edd" />
          <stop offset=".18" stopColor="#1e407d" />
          <stop offset=".7" stopColor="#091939" />
          <stop offset="1" stopColor="#091128" />
        </linearGradient>
        <linearGradient id="cc-aurora" x2="0" y2="1">
          <stop stopColor="#6b68ff" stopOpacity="0" />
          <stop offset=".7" stopColor="#36ebf2" stopOpacity=".3" />
          <stop offset="1" stopColor="#66ffce" stopOpacity=".85" />
        </linearGradient>
        <path id="cc-pine" d="M0 -65L-10 -35L-5 -37L-15 -18L-8 -22L-19 0L18 0L8 -22L15 -18L5 -37L10 -35Z" />
        <radialGradient id="cc-moon">
          <stop offset=".32" stopColor="#fffddb" />
          <stop offset=".33" stopColor="#ffcec0" stopOpacity=".49" />
          <stop offset="1" stopColor="#ffada6" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="1200" height="241" fill="url(#cc-sky)" />
      <circle cx="947" cy="142" r="117" fill="url(#cc-moon)" />
      <g>
        <path fill="url(#cc-aurora)" d="M-40 -130H1240V62C975 -18 941 114 731 73S322 38 -40 140Z" />
        <path
          fill="url(#cc-aurora)"
          opacity=".6"
          d="M-40 -130H1240V27C1035 16 810 125 593 78S299 111 -40 75Z"
        />
      </g>
      {range(97).map((i) => (
        <circle
          key={i}
          cx={(i * 587) % 1196}
          cy={(i * i * 53) % 181}
          r={i % 5 === 0 ? 1.4 : 0.7}
          fill="#fff"
        />
      ))}
      <path
        d="M0 198L143 138L190 165L247 108L368 193L399 171L566 210L630 196L702 211L809 155L869 185L1008 150L1200 186V248H0Z"
        fill="#63539b"
      />
      <path
        d="M213 143L247 108L313 154L254 132L249 142L240 129ZM770 176L809 155L850 175L812 168L800 172L797 166Z"
        fill="#ffdeeb"
      />
      <rect y="226" width="1200" height="474" fill="url(#cc-water)" />
      {[0, 1].map((n) => (
        <g key={n} transform={n ? 'translate(1200,12) scale(-1,1)' : ''}>
          <path d="M0 115Q120 140 198 195L390 222L515 241L0 267Z" fill="#262b62" />
          <path d="M0 196L368 261L0 290Z" fill="#10173e" />
          <g fill="#10173e">
            {range(29).map((i) => (
              <use
                key={i}
                href="#cc-pine"
                transform={`translate(${i * 11},${223 + i * 1.4}) scale(${(1 - i / 34) * (0.68 + ((i * 53) % 12) / 12)})`}
              />
            ))}
          </g>
          {range(11).map((i) => (
            <rect
              key={i}
              x={16 + i * 26}
              y={224 + ((i * 17) % 24)}
              width="4"
              height="4"
              rx="2"
              fill="#ffde96"
            />
          ))}
        </g>
      ))}
      {range(102).map((i) => (
        <rect
          key={i}
          x={(i * 313) % 1200}
          y={235 + ((i * i * 23) % 460)}
          width={8 + (i % 23)}
          height="2"
          rx="1"
          fill="#adbcff"
          opacity=".21"
        />
      ))}
    </>
  )
})
function stream(c: Card, n: number) {
  const color = colors[c.h],
    path = 'M-125 451 C120 535 238 200 496 324 S863 571 1310 294'
  return (
    <g key={n} transform={n ? 'translate(1200 0) scale(-1 1)' : ''} fill="none" stroke={color}>
      <path d={path} strokeWidth={106} opacity=".1" />
      <path d={path} strokeWidth={58} opacity=".16" />
      {range(6).map((i) => (
        <g key={i} transform={`translate(0 ${i * 16 - 33})`}>
          <path d={path} opacity=".47" strokeWidth="1.5" />
        </g>
      ))}
    </g>
  )
}
// Cache the cubic stream once. Moving glints live on their own layer so the landscape never repaints.
const cubic = (a: number, b: number, c: number, d: number, t: number) =>
  a * (1 - t) ** 3 + 3 * b * (1 - t) ** 2 * t + 3 * c * (1 - t) * t * t + d * t ** 3
const streamPoints = range(1800).map((i) => {
  const t = (i % 900) / 900
  return i < 900
    ? [cubic(-125, 120, 238, 496, t), cubic(451, 535, 200, 324, t)]
    : [cubic(496, 754, 863, 1310, t), cubic(324, 448, 571, 294, t)]
})
export const River = memo(function River({
  top,
  direction,
  still,
}: {
  top: Card[]
  direction: number
  still: boolean
}) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const phase = useRef([0, 0])
  useEffect(() => {
    const g = canvas.current?.getContext('2d')
    if (!g) return
    let frame = 0,
      last = 0
    const motion = !still && !matchMedia('(prefers-reduced-motion: reduce)').matches
    const draw = (now: number) => {
      if (motion) frame = requestAnimationFrame(draw)
      if (last && now - last < 15) return
      const dt = last ? Math.min(0.06, (now - last) / 1000) : 0
      last = now
      g.clearRect(0, 0, 1200, 360)
      g.lineCap = 'round'
      for (let lane = 0; lane < 2; lane++) {
        const card = top[lane]
        phase.current[lane] += dt * direction * (lane ? -1 : 1) * (65 + (Number(card.v) || 7) * 5)
        g.save()
        g.translate(lane ? 1200 : 0, -197)
        if (lane) g.scale(-1, 1)
        g.strokeStyle = colors[card.h]
        for (let i = 0; i < 6; i++) {
          g.beginPath()
          const y = i * 16 - 33
          g.lineWidth = i % 2 ? 3 : 5
          for (let n = 0; n < 22; n++) {
            const step = Math.floor(phase.current[lane] * (1 + i * 0.12)) + n * 81 + i * 32
            const index = ((step % 1800) + 1800) % 1800
            const a = streamPoints[index],
              b = streamPoints[Math.min(1799, index + (n % 2 ? 5 : i % 2 ? 25 : 1))]
            g.moveTo(a[0], a[1] + y)
            g.lineTo(b[0], b[1] + y)
          }
          g.stroke()
        }
        g.restore()
      }
      g.fillStyle = '#fff'
      for (let i = 0; i < 31; i++) {
        const t = (now * 0.00028 + i * 0.18) % 1
        g.globalAlpha = Math.sin(t * Math.PI) * 0.85
        g.beginPath()
        g.arc((i * 127) % 1200, 90 + ((i * 59) % 245) - t * 72, 1 + (i % 3), 0, Math.PI * 2)
        g.fill()
      }
      g.globalAlpha = 1
    }
    draw(performance.now())
    return () => cancelAnimationFrame(frame)
  }, [top, direction, still])
  return (
    <div className="cc-river" aria-hidden="true">
      <svg viewBox="0 0 1200 700" preserveAspectRatio="none">
        <Sky />
        {top.map((c, i) => stream(c, i))}
      </svg>
      <canvas width={1200} height={360} ref={canvas} />
    </div>
  )
})

const fur = ['#ff9766', '#7acbff', '#ae93ff', '#ffd634', '#a0edb3', '#ff84aa', '#86e8e9', '#f2cba6']
export function Critter({ n }: { n: number }) {
  return (
    <svg className="cc-critter" viewBox="0 0 100 100" aria-hidden="true">
      <circle r="48" cx="50" cy="50" fill="#141736" />
      <g fill={fur[n % 8]} stroke="#131937" strokeWidth="3.5">
        {n % 3 === 0 ? (
          <path d="M13 46L14 7L41 30M87 46L86 7L59 30" />
        ) : n % 3 === 1 ? (
          <>
            <circle cx="23" cy="27" r="17" />
            <circle cx="77" cy="27" r="17" />
          </>
        ) : (
          <path d="M33 35Q13 2 29 4Q39 4 42 31M67 35Q87 2 71 4Q61 4 58 31" />
        )}
        <path d="M13 46C22 10 78 10 87 46Q104 89 50 89Q-4 89 13 46Z" stroke="none" />
      </g>
      <ellipse cx="50" cy="61" rx="31" ry="24" fill="#fff5e8" />
      <g fill="#111537" className="cc-eyes" style={{ animationDelay: -n * 0.87 + 's' }}>
        <ellipse cx="35" cy="54" rx="5" ry="7" />
        <ellipse cx="65" cy="54" rx="5" ry="7" />
      </g>
      <g fill="#ff9799">
        <ellipse cx="28" cy="65" rx="6" ry="3.5" />
        <ellipse cx="72" cy="65" rx="6" ry="3.5" />
      </g>
      <path d="M43 65Q50 75 57 65" fill="none" stroke="#181434" strokeWidth="4" strokeLinecap="round" />
      <path className="cc-laugh" d="M39 64Q50 85 61 64Z" fill="#d44659" stroke="#181434" strokeWidth="2" />
      <path
        className="cc-sweat"
        d="M81 27Q67 44 81 46Q95 44 81 27"
        fill="#76dfff"
        stroke="#122540"
        strokeWidth="2"
      />
    </svg>
  )
}
