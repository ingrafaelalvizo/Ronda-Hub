import { useId, useState } from 'react'
import { clamp } from '../common/net'
import { cells, ports, alternate, destination } from './plans'

const d = Math.round
const rad = 180 / Math.PI
const heading = (v: number) => String(((d(v) % 360) + 360) % 360).padStart(3, '0')
function Tape({ value, alt = false, valid = true }: { value: number; alt?: boolean; valid?: boolean }) {
  const step = alt ? 100 : 10
  const base = Math.floor(value / step)
  return (
    <g transform={alt ? 'translate(216 0)' : ''}>
      <rect width="60" y="23" height="124" fill="#132937" />
      {valid &&
        [-3, -2, -1, 0, 1, 2, 3].map((n) => {
          const y = 84 + (value / step - base - n) * 20
          const v = (base + n) * step
          return y > 25 && y < 143 && v >= 0 ? (
            <g key={n}>
              <path d={alt ? 'M0 ' + y + 'h7' : 'M60 ' + y + 'h-7'} stroke="#94b7ce" strokeWidth="2" />
              <text x={alt ? 33 : 27} y={y + 4} fontSize="12" fill="#bcd3da">
                {v}
              </text>
            </g>
          ) : null
        })}
      <path
        d={alt ? 'M0 70H60V98H0V90L-6 84L0 78Z' : 'M0 70H60V78L66 84L60 90V98H0Z'}
        stroke="#edf5ff"
        fill="#030b10"
        strokeWidth="1.5"
      />
      <text x="30" y="90" fontWeight="bold" fontSize="17" fill={valid ? '#8df9ca' : '#ff9266'}>
        {valid ? d(value) : 'ERR'}
      </text>
    </g>
  )
}
export function Horizon({ s }: { s: any }) {
  const clip = useId()
  const roll = s.roll * rad
  const pitch = s.pitch * rad
  const speed = s.v * 1.944
  const vertical = d(s.vertical * 19.685) * 10
  return (
    <svg
      viewBox="0 0 276 174"
      className="fc-display"
      role="img"
      aria-label="Artificial horizon and flight instruments"
    >
      <defs>
        <clipPath id={clip}>
          <rect x="61" y="23" width="154" height="124" rx="3" />
        </clipPath>
      </defs>
      <g fontSize="12" fill="#a0ecff">
        <text x="30" y="16">
          KT
        </text>
        <text x="138" y="16" fill="#fff" fontSize="14">
          HDG {heading(s.yaw * rad)}°
        </text>
        <text x="246" y="16">
          FT
        </text>
      </g>
      <g clipPath={'url(#' + clip + ')'}>
        <g transform={'translate(138 84) rotate(' + -roll + ') translate(0 ' + pitch * 2.65 + ')'}>
          <rect x="-160" y="-180" width="320" height="180" fill="#296ba8" />
          <rect x="-160" y="0" width="320" height="180" fill="#995b31" />
          <path d="M-150 0H150" stroke="#eefaff" strokeWidth="2" />
          {[-30, -25, -20, -15, -10, -5, 5, 10, 15, 20, 25, 30].map((v) => {
            const w = v % 10 ? 12 : 25
            return (
              <g key={v} transform={'translate(0 ' + -v * 2.65 + ')'}>
                <path d={'M-' + w + ' 0H' + w} stroke="#fff" strokeWidth="1.2" />
                {!(v % 10) && (
                  <text x="37" y="3" fill="#fff" fontSize="10">
                    {Math.abs(v)}
                  </text>
                )}
              </g>
            )
          })}
        </g>
        <g transform="translate(138 84)">
          {[-60, -45, -30, -20, -10, 0, 10, 20, 30, 45, 60].map((v) => (
            <path
              key={v}
              d={v % 30 ? 'M0 -55V-50' : 'M0 -57V-48'}
              stroke="#fff"
              strokeWidth="2"
              transform={'rotate(' + v + ')'}
            />
          ))}
          <path d="M0 -50L-5 -41H5Z" fill="#ffe575" transform={'rotate(' + -roll + ')'} />
          {s.started && !s.assist && (
            <g stroke="#ff85f9" fill="none" strokeWidth="3">
              <path
                d="M-39 0H39"
                transform={'translate(0 ' + clamp((s.path - s.guidance) * 280, -36, 36) + ')'}
              />
              <path d="M0 -27V28" transform={'translate(' + clamp(-s.x * 0.52, -40, 40) + ' 0)'} />
            </g>
          )}
          <path d="M-56 0h32v6 M-4 0h8 M56 0h-32v6" stroke="#071222" strokeWidth="6" fill="none" />
          <path d="M-56 0h32v6 M-4 0h8 M56 0h-32v6" stroke="#ffdd58" strokeWidth="3" fill="none" />
        </g>
      </g>
      <Tape value={speed} />
      <Tape value={s.y * 3.281} valid={s.sensor} alt />
      <text x="54" y="165" fontSize="12" fill={s.stall ? '#ff7953' : '#f7d785'}>
        {s.stall ? 'STALL' : (s.y > 0 ? 'REF ' + d(s.goal * 1.944) : 'LIFT ' + d(s.rotation * 1.944)) + ' KT'}
      </text>
      <text x="194" y="165" fontSize="12" fill="#d5f5ff">
        V/S {vertical > 0 ? '+' : ''}
        {vertical} FPM
      </text>
    </svg>
  )
}

export function Radar({ s }: { s: any }) {
  const [scale, setScale] = useState(1)
  const range = [8, 20, 40, 120][scale]
  const offset = 66 / (range * 1000)
  const course = 87 - s.x * offset
  const remain = s.length * (s.alt ? 0.65 : 1) - s.d
  const point = 87 - remain * offset
  const arrival = s.alt ? alternate : ports[destination(s.destination)]
  const clip = useId()
  return (
    <button
      className="fc-radar"
      aria-label={'Radar range ' + range + ' km · click to zoom'}
      title="Click for radar range"
      onClick={() => setScale((scale + 1) % 4)}
    >
      <svg viewBox="0 0 174 174" className="fc-display">
        <defs>
          <clipPath id={clip}>
            <circle cx="87" cy="87" r="66" />
          </clipPath>
        </defs>
        <g clipPath={'url(#' + clip + ')'}>
          <circle cx="87" cy="87" r="66" fill="#072127" />
          {s.weather === 'storm' &&
            cells(s.length).map(([a, b]) => (
              <g key={a} transform={'translate(0 ' + (87 - (b * s.length - s.d) * offset) + ')'}>
                <rect width="174" height={(b - a) * s.length * offset} fill="#cf972b" opacity=".67" />
                <rect x="42" width="97" height={(b - a) * s.length * offset} fill="#e66143" opacity=".78" />
              </g>
            ))}
          {[22, 44, 65].map((n) => (
            <circle key={n} cx="87" cy="87" r={n} fill="none" stroke="#4fa2a4" strokeWidth=".8" />
          ))}
          <path d="M20 87H154M87 20V154M38 38L136 136M38 136L136 38" stroke="#51848b" strokeDasharray="2 5" />
          <path d={'M' + course + ' 170V0'} stroke="#ff82ee" strokeWidth="2.1" />
          <path className="fc-sweep" d="M87 87V20A67 67 0 0 1 143 50Z" fill="#65ffc330" />
          <path
            d="M87 87V20"
            stroke="#fff"
            strokeDasharray="4 4"
            transform={'rotate(' + s.yaw * rad + ' 87 87)'}
          />
          <circle cx={course} cy={point} r="4" fill="#fff" stroke="#ec57df" />
          <path
            d="M87 76L89 83L97 89V91L89 89V94L91 97H83L85 94V89L77 91V89L85 83Z"
            transform={'rotate(' + s.yaw * rad + ' 87 87)'}
            fill="#ffd854"
            stroke="#683519"
            strokeWidth=".7"
          />
        </g>
        {Array.from({ length: 36 }, (_, i) => (
          <path
            key={i}
            d={i % 3 ? 'M87 19V22' : 'M87 18V25'}
            stroke="#9dd9df"
            transform={'rotate(' + i * 10 + ' 87 87)'}
          />
        ))}
        <g fontSize="12" fill="#fff">
          <text x="87" y="14">
            N
          </text>
          <text x="10" y="91">
            W
          </text>
          <text x="164" y="91">
            E
          </text>
          <text x="87" y="167">
            S
          </text>
          <text x="23" y="15" fill="#96fac5">
            {arrival.code}
          </text>
          <text x="146" y="15" fill="#8fe4f6">
            {d(Math.max(0, remain) / 1000)}km
          </text>
          <text x="27" y="167" fill="#96fac5">
            {range}km
          </text>
          <text x="148" y="167" fill="#8fe4f6">
            ZOOM
          </text>
        </g>
      </svg>
    </button>
  )
}

function Gauge({ v, n }: { v: number; n: number }) {
  const percent = clamp(v, 0, 1)
  const scale = percent * 230 - 115
  return (
    <svg className="fc-display" viewBox="0 0 92 78">
      <path d="M16 56 A33 33 0 1 1 76 56" fill="none" stroke="#4b6470" strokeWidth="5" />
      <path
        d="M16 56 A33 33 0 1 1 76 56"
        fill="none"
        stroke="#5be4ae"
        strokeWidth="5"
        pathLength="1"
        strokeDasharray={percent + ' 1'}
      />
      <path d="M74 25 A33 33 0 0 1 76 56" fill="none" stroke="#ffbf56" strokeWidth="4" />
      {[-115, -92, -69, -46, -23, 0, 23, 46, 69, 92, 115].map((v) => (
        <path key={v} d="M46 3V10" transform={'rotate(' + v + ' 46 42)'} stroke="#a3bdc4" strokeWidth="1.5" />
      ))}
      <path d="M46 42V12" transform={'rotate(' + scale + ' 46 42)'} stroke="#f5ffff" strokeWidth="2.2" />
      <circle cx="46" cy="42" r="4" fill="#b6e1e9" />
      <text x="46" y="59" fontSize="16" fill="#8df9ca">
        {d(v * 100)}%
      </text>
      <text x="46" y="73" fontSize="11" fill="#a6cad6">
        ENG {n}
      </text>
    </svg>
  )
}
export function EngineData({ s }: { s: any }) {
  return (
    <div className="fc-engines">
      <div>
        <Gauge n={1} v={s.fire ? 0 : s.thrust} />
        <Gauge n={2} v={s.thrust} />
      </div>
      <p>
        <span>FUEL</span>
        <b className={s.fuel < 15 ? 'fc-warning' : ''}>{s.fuel.toFixed(1)}%</b>
      </p>
      <i>
        <em style={{ width: s.fuel + '%' }} />
      </i>
      <p>
        <span>X WIND</span>
        <b>{s.wind.toFixed(1)} m/s</b>
      </p>
      <p>
        <span>ICE</span>
        <b className={s.ice > 8 ? 'fc-warning' : ''}>{s.antiIce ? 'HEAT' : d(s.ice) + '%'}</b>
      </p>
    </div>
  )
}
