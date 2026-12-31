import { memo, useLayoutEffect, useRef } from 'react'
import { district, paints, pennants, tokens } from './wharf'

const list = (n: number) => Array.from({ length: n }, (_, i) => i)
const roof = ['#d14c36', '#5b4198', '#097b74', '#bc5819', '#4b7e23', '#245b93']
const ink = '#153947'
const cream = '#fff3c9'

function House({ i, level, night }: { i: number; level: number; night: boolean }) {
  const d = district(i),
    color = paints[d],
    floors = level + 1,
    height = 17 + level * 9
  const lit = night ? '#ffe565' : '#285462'
  return (
    <g transform={`translate(0,${-height})`}>
      <path d={`M-17 0H13V${height}H-17Z`} fill={['#ffebb3', '#f5c97b', '#ffe7c6'][i % 3]} />
      <path d={`M13 0L26 -6V${height - 6}L13 ${height}`} fill="#ba7951" />
      <path d={`M-17 1H13V${height}H-17Z`} fill="none" stroke="#663226" strokeOpacity=".36" />
      {list(floors).map((j) => (
        <g key={j} transform={'translate(0,' + (j * 9 + 3) + ')'}>
          {[-13, -4, 6].map((x) => (
            <rect key={x} x={x} width={5} height={6} rx="1" fill={lit} />
          ))}
          <path d="M16 -1L20 -3V3L16 5Z M22 -4L24 -5V1L22 2Z" fill={lit} />
        </g>
      ))}
      <g transform={'translate(0,' + (height - 11) + ')'}>
        <rect x="-5" y="1" width="7" height="10" fill="#713c37" />
        <rect x="-13" y="4" width="6" height="5" fill={lit} />
        <rect x="5" y="4" width="5" height="5" fill={lit} />
        {i % 3 === 0 &&
          list(8).map((k) => (
            <rect key={k} x={k * 4 - 18} y="-2" width="4.1" height="6" rx="1" fill={k % 2 ? cream : color} />
          ))}
      </g>
      {d === 1 && i !== 6 ? (
        <>
          <path d="M-15 3V-15L-1 -4V-15L13 -4L26 -10V-5L13 3Z" fill={color} />
          <path d="M17 -6L19 -24H24L25 -9Z" fill="#aa5441" />
          <path d="M18 -22H25" stroke="#f7dca9" strokeWidth="3" />
        </>
      ) : (
        <>
          <path d="M-21 2L-3 -13L15 2Z" fill={color} />
          <path d="M-3 -13L9 -19L29 -5L15 2Z" fill={roof[d]} />
          <path
            d="M-22 2L-3 -14L9 -20M-3 -14L15 2"
            fill="none"
            stroke="#fffde5"
            strokeOpacity=".8"
            strokeWidth="2"
          />
          <circle cx="-3" cy="-4" r="2.6" fill={lit} />
        </>
      )}
    </g>
  )
}
function Landmark({ i, level, night }: { i: number; level: number; night: boolean }) {
  const d = district(i),
    shade = roof[d],
    color = paints[d]
  const y = -17 - level * 9
  return (
    <>
      {i % 4 === 3 && (
        <g transform="translate(-23,-2) scale(.67)">
          <House i={i - 1} level={level} night={night} />
        </g>
      )}
      <House i={i} level={level} night={night} />
      <g transform={'translate(0,' + y + ')'}>
        {[1, 9, 15, 23].includes(i) && (
          <>
            <rect x="-9" y="-26" width="14" height="27" fill="#e6b66a" />
            <rect x="-8" y="-26" width="9" height="27" fill="#ffebc5" />
            <path d="M-12 -25L-3 -36L8 -25Z" fill={shade} />
            <circle cx="-3" cy="-19" r="4" fill={night ? '#ffda53' : cream} stroke={color} />
            <path d="M-3 -22V-19L0 -18" stroke={ink} strokeWidth="1.4" fill="none" />
          </>
        )}
        {i === 6 && (
          <g transform="translate(-3 -6)">
            <g className="hh-mill">
              {[0, 90, 180, 270].map((a) => (
                <path
                  key={a}
                  transform={'rotate(' + a + ')'}
                  d="M-1 0V-23H5V-8H1V0"
                  fill="#fff7d9"
                  stroke="#7d4f35"
                  strokeWidth="1.4"
                />
              ))}
            </g>
            <circle r="3" fill={shade} />
          </g>
        )}
        {[2, 10, 13, 18, 22].includes(i) && (
          <path d="M-3 -13V-29L15 -24L-3 -21Z" fill={shade} stroke={color} strokeWidth="2" />
        )}
        {i === 14 && <path d="M-25 2Q-4 -43 24 -6L23 2Q-3 -28 -21 6Z" fill={shade} />}
      </g>
      {[10, 11, 21, 22].includes(i) && (
        <g transform="translate(-14,0) scale(.42)">
          <Boat sail={i % 2 === 1} />
        </g>
      )}
    </>
  )
}
function Cypress({ x, y }: { x: number; y: number }) {
  return (
    <g transform={`translate(${x},${y})`}>
      <path d="M0 0V-17" stroke="#7e472b" strokeWidth="3" />
      <ellipse cy="-16" rx="6.3" ry="14" fill="#197260" />
      <ellipse cx="-2" cy="-19" rx="4.3" ry="11" fill="#7ead46" />
    </g>
  )
}

function Boat({ sail = false }: { sail?: boolean }) {
  return (
    <>
      <ellipse cy="4" rx="39" ry="6" fill="#053648" opacity=".32" />
      <path d="M-33 -6H34L26 4H-23Z" fill="#c84031" />
      <path d="M-32 -6H33" stroke={ink} strokeWidth="4" />
      {sail ? (
        <>
          <path d="M-3 -9H-31L-3 -57ZM0 -9H30L0 -51" fill={cream} />
          <path d="M-2 -8V-62" stroke="#6a4335" strokeWidth="2" />
          <path d="M-2 -62L17 -58L-2 -54" fill="#ee5446" />
        </>
      ) : (
        <>
          <rect x="-21" y="-22" width="40" height="13" rx="2" fill={cream} />
          <path d="M-13 -21V-30H7V-21ZM10 -22V-37H16V-22" fill="#f89e30" />
          <path d="M10 -37H16" stroke={ink} strokeWidth="4" />
          <path d="M-17 -16H17M-10 -26H6" stroke={ink} strokeWidth="5" strokeDasharray="5 3" />
          {[-17, 16].map((x) => (
            <circle key={x} cx={x} cy="-6" r="5" fill={ink} stroke={cream} strokeWidth="1.8" />
          ))}
        </>
      )}
      <path d="M-45 3H-22M18 4H35M-22 8H12" stroke="#c3fff4" strokeWidth="2" strokeLinecap="round" />
    </>
  )
}
function Beacon() {
  return (
    <>
      <path d="M-19 0L-10 -102H10L19 0" fill={cream} />
      <path d="M-15 -40H15L17 -21H-17ZM-12 -81H12L14 -61H-14Z" fill="#e94d36" />
      <path d="M4 -102H10L19 0H6Z" fill="#7a433a" opacity=".35" />
      <path d="M-5 0V-16Q0 -22 5 -16V0M-15 -101V-124H15V-101Z" fill={ink} />
      <rect x="-11" y="-121" width="22" height="17" rx="2" fill="#ffcf54" />
      <path d="M-18 -124L0 -140L18 -124Z" fill="#d94933" />
      <path d="M-19 -100H19M0 -137V-147M-5 -84V-95M-5 -46V-56" stroke={ink} strokeWidth="5" />
      <path className="hh-beam" d="M0 -113L470 -202V-95Z" fill="url(#hh-beam)" />
    </>
  )
}
function Pavilion() {
  return (
    <>
      <path d="M-24 -15V0M24 -15V0" stroke={ink} strokeWidth="4" />
      {list(8).map((k) => (
        <path key={k} d={`M0 -39L${k * 7 - 28} -12q3.5 7 7 0Z`} fill={k % 2 ? '#ea5d49' : cream} />
      ))}
      <path d="M0 -38V-49" stroke={ink} strokeWidth="2" />
      <path d="M0 -49L14 -45L0 -41" fill="#d33c2b" />
      <path d="M-22 -4H22V1H-22Z" fill="#8f412a" />
    </>
  )
}
export const Mini = memo(function Mini({ i, level, night }: { i: number; level: number; night: boolean }) {
  const dock = i % 4 === 0
  return (
    <svg viewBox={dock ? '-50 -72 100 85' : '-47 -63 94 73'} className="hh-mini" aria-hidden="true">
      <ellipse rx="40" ry="8" cy="2" fill="#512d2438" />
      {i === 4 || i === 16 ? (
        <g transform="scale(1.2)">
          <Boat sail={i === 16} />
        </g>
      ) : (
        <>
          <Cypress x={-26} y={-1} />
          {!dock && i % 2 === 0 && <Cypress x={-34} y={-3} />}
          {!dock ? (
            <g transform={`scale(${level >= 2 ? 0.78 : 1.1})`}>
              <Landmark i={i} level={level} night={night} />
            </g>
          ) : i === 0 ? (
            <g transform="translate(5,0) scale(.48)">
              <Beacon />
            </g>
          ) : i === 12 ? (
            <g transform="translate(0,-2)">
              <House i={3} level={2} night={night} />
              <path d="M-34 -41H31M20 -41V-12M14 -15Q21 -6 20 -15" fill="none" stroke={ink} strokeWidth="3" />
            </g>
          ) : (
            <Pavilion />
          )}
          <path d="M-34 1H28" fill="none" stroke="#875139" strokeWidth="3" />
          <path d="M29 1V-20" stroke={ink} strokeWidth="2.5" />
          <circle cx="29" cy="-21" r="3.5" fill={night ? '#ffd142' : '#ffefae'} stroke={ink} />
          {night && <circle cx="29" cy="-21" r="12" fill="#ffdf76" opacity=".27" />}
        </>
      )}
    </svg>
  )
})

export const Port = memo(function Port({ tide, total }: { tide: number; total: number }) {
  const phase = tide / total
  const night = phase > 0.76
  const dusk = phase > 0.54
  return (
    <svg viewBox="0 0 600 470" preserveAspectRatio="xMidYMid slice" className="hh-port" aria-hidden="true">
      <defs>
        <linearGradient id="hh-sky" x2="0" y2="1">
          <stop stopColor={night ? '#102249' : dusk ? '#665182' : '#5fcbd8'} />
          <stop offset=".62" stopColor={night ? '#4f5b98' : dusk ? '#ff9274' : '#ffdf9f'} />
          <stop offset="1" stopColor={night ? '#c68d9d' : '#ffb560'} />
        </linearGradient>
        <linearGradient id="hh-water" x2=".2" y2="1">
          <stop stopColor={night ? '#535898' : '#5fc9b8'} />
          <stop offset="1" stopColor={night ? '#0a2c48' : '#087788'} />
        </linearGradient>
        <linearGradient id="hh-beam">
          <stop stopColor="#ffef9e" stopOpacity=".8" />
          <stop offset="1" stopColor="#ffe76f" stopOpacity="0" />
        </linearGradient>
        <radialGradient id="hh-sun">
          <stop offset=".53" stopColor="#fff6cc" />
          <stop offset=".54" stopColor="#fff0a5" stopOpacity=".4" />
          <stop offset="1" stopColor="#ffe176" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="600" height="280" fill="url(#hh-sky)" />
      <circle
        cx={420 - 130 * phase}
        cy={night ? 105 : 135 + phase * 86}
        r={night ? 48 : 105}
        fill="url(#hh-sun)"
      />
      {night &&
        list(52).map((i) => (
          <circle key={i} cx={(i * 257) % 599} cy={(i * 27) % 168} r={1 + (i % 2) * 0.5} fill="#fff9db" />
        ))}
      <g className="hh-drift" fill={night ? '#ffe6de44' : '#fffae5bf'}>
        {[
          [29, 83],
          [180, 142],
          [486, 58],
          [359, 103],
        ].map(([x, y], i) => (
          <path
            key={i}
            transform={`translate(${x},${y}) scale(${i % 2 ? 0.75 : 1})`}
            d="M-45 0Q-40 -10 -28 -9Q-21 -26 -6 -22Q21 -50 39 -15Q59 -15 63 -5L98 0Z"
          />
        ))}
      </g>
      <path
        d="M0 153Q24 154 82 180Q159 107 213 181Q251 154 314 211L420 162L436 174Q517 104 600 135V278H0Z"
        fill={night ? '#354974' : '#76a8a3'}
      />
      <path
        d="M0 183L56 173L134 215L224 184L338 242L457 193L507 204L600 152V276H0Z"
        fill={night ? '#243c5b' : '#36847d'}
      />
      <rect y="240" width="600" height="230" fill="url(#hh-water)" />
      {list(40).map((i) => (
        <rect
          key={i}
          x={344 + ((i * 61) % 91) - 130 * phase}
          y={242 + i * 5.5}
          width={14 + ((i * 47) % 67)}
          height="3.2"
          rx="2"
          fill="#ffe691"
          opacity={0.66 - i * 0.014}
        />
      ))}
      <path d="M330 246L407 218L600 182V269L362 258Z" fill="#206551" />
      {list(19).map((i) => (
        <g
          key={i}
          transform={`translate(${376 + i * 15},${245 - (i % 2 ? 25 : 0) - Math.floor(i / 6) * 3}) scale(${0.46 + (i % 4) * 0.06})`}
        >
          <House i={i} level={(i * 7) % 3} night={night} />
        </g>
      ))}
      <path d="M358 247L600 240V270L350 256Z" fill="#465960" />
      <path d="M350 247L600 240" stroke="#ffc393" strokeWidth="5" />
      <g transform="translate(516,242) scale(1.35)">
        <Landmark i={15} level={3} night={night} />
      </g>
      <path d="M0 202L123 221L201 264L91 290L0 310Z" fill="#217865" />
      <path d="M0 282L202 263L226 273L200 288L0 319Z" fill="#895440" />
      <path d="M0 282L202 263L226 273L0 302Z" fill="#f5c074" />
      {list(6).map((i) => (
        <g key={i} transform={`translate(${2 + i * 28},${256 - i * 3}) scale(1.2)`}>
          <Cypress x={0} y={1} />
        </g>
      ))}
      <g transform="translate(91,277) scale(1.2)">
        <Beacon />
      </g>
      <g transform="translate(141,265)">
        <House i={3} level={1} night={night} />
      </g>
      <g transform="translate(180,267) scale(.75)">
        <House i={9} level={0} night={night} />
      </g>
      <g className="hh-swell">
        {list(82).map((i) => (
          <rect
            key={i}
            x={(i * 517) % 593}
            y={284 + ((i * 53) % 183)}
            width={6 + (i % 17)}
            height="2.8"
            rx="2"
            fill="#ccfff0"
            opacity={0.32 + (i % 4) * 0.11}
          />
        ))}
      </g>
      <g className="hh-crossing">
        <g className="hh-bob">
          <Boat />
        </g>
      </g>
      <g transform="translate(391,382) scale(1.8)">
        <g className="hh-bob">
          <Boat sail />
        </g>
      </g>
      <g transform="translate(194,352) scale(-.7 .7)">
        <g className="hh-bob">
          <Boat sail />
        </g>
      </g>
      <path d="M0 374L95 400L158 462L212 470H0Z" fill="#165c52" />
      <path d="M600 364L532 410L488 435L472 470H600Z" fill="#174f4a" />
      {list(7).map((i) => (
        <g
          key={i}
          transform={`translate(${i % 2 ? 610 - i * 11 : i * 16},${404 + i * 12}) scale(${2.2 - i * 0.08})`}
        >
          <Cypress x={0} y={2} />
        </g>
      ))}
      <g className="hh-gulls">
        {list(5).map((i) => (
          <g key={i} transform={`translate(${i * 48 + 45},${78 + i * 8 + Math.sin(i * 1.3) * 24})`}>
            <path
              className="hh-wing"
              d="M-12 -5Q-6 -6 0 2Q4 -6 12 -4"
              stroke={night ? cream : ink}
              strokeWidth="2.8"
              fill="none"
              strokeLinecap="round"
              style={{ animationDelay: -i * 0.28 + 's' }}
            />
          </g>
        ))}
      </g>
    </svg>
  )
})

export function Piece({ n }: { n: number }) {
  const color = pennants[n]
  const shape = [
    <g key="boat" transform="translate(0,14) scale(.75)">
      <Boat />
    </g>,
    <g key="crab" fill={color} stroke={ink} strokeWidth="3">
      <path d="M-11 8Q-25 8 -24 -9L-17 -4L-15 -13Q-7 -8 -11 8M11 8Q25 8 24 -9L17 -4L15 -13Q7 -8 11 8" />
      <ellipse cy="6" rx="15" ry="12" />
    </g>,
    <g key="keeper">
      <circle cy="1" r="18" fill="#ffcea1" />
      <path d="M-19 -7Q-28 -23 0 -23Q28 -23 19 -7Z" fill={cream} />
      <path d="M-19 -11H19V-6H-19Z" fill={ink} />
      <path d="M-16 5Q0 18 16 5Q13 22 0 21Q-13 22 -16 5" fill="#994e30" />
    </g>,
    <g key="octo" fill={color}>
      <circle r="19" cy="-3" />
      {list(4).map((i) => (
        <circle key={i} cx={i * 10 - 15} cy="13" r="6" />
      ))}
    </g>,
    <g key="gull">
      <ellipse cy="-2" rx="18" ry="20" fill={cream} />
      <path d="M-10 4L18 4Q2 24 -10 4" fill="#ff942d" />
    </g>,
    <g key="turtle" fill="#92d763">
      <ellipse rx="22" ry="16" cy="4" fill="#255743" />
      <circle r="14" cy="-2" />
      <ellipse rx="6" ry="4" cx="-12" cy="12" />
      <ellipse rx="6" ry="4" cx="12" cy="12" />
    </g>,
  ][n]
  return (
    <svg viewBox="-32 -32 64 64" aria-label={tokens[n]}>
      <circle r="29" fill={color} stroke={cream} strokeWidth="4" />
      <circle r="24" fill="#fff" opacity=".35" />
      <g className="hh-wiggle">
        {shape}
        {n !== 0 && (
          <g fill={ink} stroke="white" strokeWidth="1.2">
            <circle cx="-6" cy={n === 1 ? 1 : -2} r="3.5" />
            <circle cx="6" cy={n === 1 ? 1 : -2} r="3.5" />
          </g>
        )}
      </g>
    </svg>
  )
}

const pips = [[4], [0, 8], [0, 4, 8], [0, 2, 6, 8], [0, 2, 4, 6, 8], [0, 2, 3, 5, 6, 8]]
const turns = [
  '',
  'rotateY(90deg)',
  'rotateX(90deg)',
  'rotateX(-90deg)',
  'rotateY(-90deg)',
  'rotateY(180deg)',
]
export function Die({ n, still }: { n: number; still: boolean }) {
  const die = useRef<HTMLSpanElement>(null)
  const facing = turns[n - 1].replace(/(-?\d+)deg/, (_, a) => -Number(a) + 'deg')
  useLayoutEffect(() => {
    if (still) return
    const el = die.current!
    // Three parabolic impacts. The final orientation always exposes the authoritative roll.
    const frames = list(46).map((i) => {
      const t = i / 45
      const u = t < 0.58 ? t / 0.58 : t < 0.85 ? (t - 0.58) / 0.27 : (t - 0.85) / 0.15
      const height = 4 * u * (1 - u) * (t < 0.58 ? 25 : t < 0.85 ? 9 : 3)
      return {
        transform: `translate(${(1 - t) * -36}px,${-height}px) rotateX(${-12 + (1 - t) ** 1.3 * 720}deg) rotateY(${-15 + (1 - t) ** 1.2 * 540}deg) ${facing}`,
      }
    })
    const roll = el.animate(frames, 670)
    return () => roll.cancel()
  }, [facing, still])
  return (
    <span
      className="hh-die"
      ref={die}
      aria-hidden="true"
      style={{ transform: 'rotateX(-12deg) rotateY(-15deg) ' + facing }}
    >
      {turns.map((rotation, i) => (
        <span key={i} data-front={i === n - 1} style={{ transform: rotation + ' translateZ(var(--half))' }}>
          {pips[i].map((k) => (
            <i key={k} style={{ gridColumn: (k % 3) + 1, gridRow: Math.floor(k / 3) + 1 }} />
          ))}
        </span>
      ))}
    </span>
  )
}
