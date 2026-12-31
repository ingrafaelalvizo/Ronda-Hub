import { scripts } from './model'
const seq = (n: number) => Array.from({ length: n }, (_, i) => i)
const schemes = [
  ['#14142c', '#66587e', '#eedcb5', '#2d243f', '#b68b66', '#c2f5f5', '#e35f56'],
  ['#ff8851', '#ffdc82', '#fff1bb', '#722d31', '#6ba66d', '#ffda94', '#b52735'],
  ['#1e4e6c', '#99c29a', '#fff0be', '#24323e', '#edb068', '#a6c965', '#d04f3d'],
  ['#181348', '#692197', '#ffce69', '#200d46', '#25f3da', '#fc60af', '#8649e9'],
]
function SetPiece({ film: f, t, frame: k }: { film: number; t: number; frame: number }) {
  const [, , sun, ink] = schemes[f - 2]
  if (f === 2)
    return (
      <>
        <circle cx="760" cy="123" r="82" fill={sun} />
        {seq(18).map((i) => (
          <g
            key={i}
            transform={
              'translate(' + (1140 - ((i * 91 + t * 0.06) % 1270)) + ' ' + (100 + ((i * 63) % 161)) + ')'
            }
          >
            <path d="M0 360V20H26V0H38V20H93V360" fill="#282541" />
            {seq(12).map((j) => (
              <rect
                key={j}
                x={(j % 3) * 24 + 13}
                y={35 + Math.floor(j / 3) * 30}
                width="12"
                height="18"
                fill={j % 5 === i % 3 ? sun : '#524a63'}
              />
            ))}
          </g>
        ))}
        <path fill="none" stroke={ink} strokeWidth="44" d="M0 0H1000V375H0ZM520 0V370" />
        {seq(32).map((i) => (
          <path
            key={i}
            d={'M' + i * 34 + ' ' + ((i * 87 + t * 0.42) % 350) + 'l-19 32'}
            stroke="#fff"
            strokeWidth="2"
            opacity=".36"
          />
        ))}
        <path d="M390 0H650L880 550H90Z" fill="#fff5c4" opacity=".17" />
        <path d="M406 0H637L580 52H457Z" fill={sun} />
        {seq(2).map((i) => (
          <rect
            key={i}
            x={i * 681 - 40}
            y="251"
            rx="55"
            width="397"
            height="300"
            fill="#703545"
            stroke={ink}
            strokeWidth="13"
          />
        ))}
      </>
    )
  if (f === 3)
    return (
      <>
        <circle cx="488" cy="154" r="108" fill={sun} />
        {seq(15).map((i) => (
          <rect
            key={i}
            x={((i * 279 - t * 0.017) % 1300) - 140}
            y={18 + i * 19}
            width={80 + i * 10}
            height={4 + (i % 5)}
            rx="4"
            fill="#fff3c4"
            opacity=".55"
          />
        ))}
        <path
          d="M-50 340L93 224L135 65H267L295 259L411 325L663 235L710 127H868L890 200L1100 275V600H-50"
          fill="#dc6743"
        />
        <path
          d="M135 65H267L295 259L411 325L222 278L184 112ZM690 236L710 127H868L819 150L790 251"
          fill="#af4140"
        />
        <path d="M0 293Q200 280 590 315T1050 303V600H-40Z" fill="#eeac57" />
        {seq(16).map((i) => (
          <path
            key={i}
            transform={
              'translate(' +
              (((131 * i) % 1110) - 60) +
              ' ' +
              (277 + i * 9) +
              ') scale(' +
              ((i % 4) + 1) * 0.37 +
              ')'
            }
            fill="none"
            stroke="#934537"
            strokeLinecap="round"
            strokeWidth="9"
            d="M0 0v-60M0 -20Q-20 -20-20 -40M0 -33Q15 -33 15 -50"
          />
        ))}
        <g
          transform={'translate(' + (((t * 0.18) % 1250) - 100) + ' 397) rotate(' + t * 0.3 + ')'}
          stroke="#a85b35"
          strokeWidth="3"
          fill="none"
        >
          {seq(8).map((i) => (
            <ellipse key={i} rx="32" ry="15" transform={'rotate(' + i * 24 + ')'} />
          ))}
        </g>
      </>
    )
  if (f === 4)
    return (
      <>
        {seq(18).map((i) => (
          <path
            key={i}
            d={'M' + (i * 68 - 100) + ' 520l' + ((i % 3) * 42 - 46) + ' -600'}
            stroke={i % 2 ? '#285862' : '#3e706a'}
            strokeWidth={22 + (i % 5) * 16}
            opacity=".6"
          />
        ))}
        <path d="M420 -60H880L459 560H-50Z" fill="#fff690" opacity=".15" />
        {seq(50).map((i) => (
          <circle
            key={i}
            cx={((i * 137) % 1200) - 90}
            cy={i % 2 ? 470 + i * 2 : (i % 5) * 8}
            r={30 + (i % 8) * 9}
            fill={['#26605c', '#234858', '#558954', '#829e52'][i % 4]}
          />
        ))}
        {seq(45).map((i) => (
          <circle
            key={i}
            cx={((i * 67) % 1000) + Math.sin(t * 0.001 + i) * 22}
            cy={550 - ((i * 59 + t * 0.029) % 560)}
            r={(i % 5) + 1}
            fill={sun}
            opacity={0.65 + 0.33 * Math.sin(i + t * 0.004)}
          />
        ))}
        <path d="M0 410Q408 319 1000 410V560H0Z" fill="#719649" />
        {seq(18).map((i) => (
          <g
            key={i}
            transform={
              'translate(' +
              ((i * 131) % 1050) +
              ' ' +
              (427 + i * 7) +
              ') rotate(' +
              Math.sin(t * 0.002 + i) * 16 +
              ')'
            }
          >
            <path d="M0 30V-14" stroke="#f6cf89" strokeWidth="12" />
            <path d="M-25 0Q0 -63 25 0Z" fill="#ef6942" />
            <circle r="4" cy="-15" fill={sun} />
          </g>
        ))}
      </>
    )
  return (
    <>
      {seq(14).map((i) => (
        <g key={i}>
          <path
            d={'M500 276L' + (i * 230 - 960) + ' 590M-60 ' + (280 + i * i * 2) + 'H1060'}
            stroke="#bf67fb"
            strokeWidth="3"
          />
          <rect
            x={i * 77}
            y={267 - Math.sin(i + t * 0.006) * 45}
            width="57"
            height={60 + Math.sin(i + t * 0.006) * 45}
            fill={i % 2 ? '#ff5ad0' : '#31f9ec'}
            opacity=".6"
          />
        </g>
      ))}
      {seq(9).map((i) => (
        <path
          key={i}
          d={'M500 90L' + (i * 196 - 360 + Math.cos(t * 0.003) * 168) + ' 560'}
          stroke={i % 2 ? '#fa56ed' : '#44eaff'}
          strokeWidth={k > 3 ? 14 : 4}
          opacity=".62"
        />
      ))}
      <g transform={'translate(500 108) rotate(' + t * 0.05 + ')'}>
        <circle r="83" fill="#fa84fb" stroke="#fff" strokeWidth="5" />
        {seq(7).map((i) => (
          <ellipse key={i} rx={10 + i * 12} ry="80" fill="none" stroke="#712693" strokeWidth="4" />
        ))}
        <path d="M-80 0H80M-65 36H65M-65 -36H65" stroke="#fff" strokeWidth="7" />
      </g>
    </>
  )
}
function Star({
  f,
  r,
  t,
  open,
  active,
  beat,
}: {
  f: number
  r: number
  t: number
  open: number
  active: boolean
  beat: number
}) {
  const [, , light, ink, a, b, trim] = schemes[f - 2],
    fill = r ? b : a
  const blink = (t + 832 * r) % 3712 < 132,
    bounce = Math.sin(t * 0.005 + r * 2)
  const x = r ? 756 : 244,
    y = 263 + bounce * (f === 5 ? 30 : 9) - beat * (active ? 14 : 30)
  return (
    <g
      transform={
        'translate(' +
        x +
        ' ' +
        y +
        ') scale(' +
        (r ? -1 : 1) +
        ' 1) rotate(' +
        (bounce * (active ? 6 : 2) + (active ? 4 : -4) - beat * 9) +
        ')'
      }
      stroke={ink}
      strokeWidth={f === 5 ? 10 : 7}
      strokeLinejoin="round"
      strokeLinecap="round"
    >
      <ellipse cy="190" rx="124" ry="16" fill={ink} opacity=".3" stroke="none" />
      {[-1, 1].map((i) => (
        <g key={i} transform={'translate(' + i * 48 + ' 120) rotate(' + i * bounce * 12 + ')'}>
          <path d="M0 0V49" strokeWidth="32" />
          <rect x="-23" y="36" width="57" height="26" rx="12" fill={trim} />
        </g>
      ))}
      <path d="M-75 44L-89 133Q0 156 83 133L71 40" fill={f === 2 ? ink : trim} />
      <path d="M-54 61L0 108L54 61M0 108V135" fill={light} />
      {f === 2 ? (
        r ? (
          <path
            d="M-112 104Q-158 -135 2 -125Q138 -132 117 102L80 73L48 103L12 72L-36 101L-66 79Z"
            fill={fill}
          />
        ) : (
          <>
            <ellipse rx="115" ry="98" fill={fill} />
            <path d="M-144 -112L-100 -157H77L124 -108L84 -60H-98Z" fill={trim} />
            <path d="M-99 -69Q22 -21 143 -67L106 -83H-98" fill={ink} />
            <circle cy="-111" r="23" fill={light} />
          </>
        )
      ) : f === 3 ? (
        r ? (
          <>
            <path
              d="M-78 -71Q-149 -213 -88 -197Q-57 -197 -38 -85M8 -80Q67 -214 88 -184Q121 -157 58 -60"
              fill={fill}
            />
            <ellipse rx="119" ry="91" fill={fill} />
            <path d="M-144 -76Q-90 -53-80 -133L32 -142L73 -78L140 -92Q96 -32 -144 -76" fill="#af6136" />
          </>
        ) : (
          <>
            <rect x="-95" y="-140" width="190" height="230" rx="89" fill={fill} />
            {[-1, 1].map((i) => (
              <path
                key={i}
                d={'M' + i * 65 + ' -70l' + i * 45 + ' -33M' + i * 82 + ' -32l' + i * 42 + ' -19'}
                stroke={ink}
              />
            ))}
            <path d="M-68 55L14 114L92 55L-69 38Z" fill={trim} />
            <path d="M-43 -125L-75 -174L-36 -163L-24 -191L-10 -158L14 -174L-8 -125" fill={light} />
          </>
        )
      ) : f === 4 ? (
        r ? (
          <>
            <path d="M-65 -60L-131 -162L-35 -112L-13 -168L49 -81L126 -123L95 -23" fill="#ffc862" />
            <path d="M-111 23Q-142 -135 -17 -104Q80 -92 95 -24Q182 -18 140 42Q78 106 -50 69Z" fill={fill} />
            <path d="M75 -7L94 -10M116 2L131 -3" stroke="#476845" />
          </>
        ) : (
          <>
            <circle r="105" fill={fill} />
            <path d="M-134 -56Q-72 -126 22 -205Q51 -106 138 -60Q80 -24 -134 -56" fill="#b4cb63" />
            <path d="M20 -201L-49 -65M20 -201L78 -67" fill="none" stroke="#769b49" />
          </>
        )
      ) : (
        <>
          <path d="M0 -80V-152" strokeWidth="14" />
          <rect x="-22" y="-175" width="44" height="41" fill={light} />
          <rect x="-130" y="-98" width="260" height="184" rx={r ? 60 : 15} fill={fill} />
          <path d="M-110 41H110" stroke="#fff" strokeWidth="4" />
          <rect x="-155" y="-38" width="38" height="79" fill={trim} />
          <rect x="120" y="-38" width="38" height="79" fill={trim} />
        </>
      )}
      <g transform="translate(15 -5)">
        {[-1, 1].map((i) => (
          <g key={i} transform={'translate(' + i * 43 + ' 0)'}>
            <ellipse rx="23" ry={blink ? 1 : 29} fill="#fffdec" />
            {!blink && (
              <>
                <ellipse cx={8 + bounce * 3} cy="3" rx="10" ry="17" fill={ink} />
                <circle cx="12" cy="-4" r="5" fill="white" stroke="none" />
              </>
            )}
            <path d={'M-17 -38q16 ' + (-6 - (active ? 15 : 4) * beat) + ' 34 -1'} fill="none" />
            <ellipse cx={i * 20} cy="33" rx="14" ry="7" fill="#ff836f" stroke="none" />
          </g>
        ))}
        <path
          d={'M-21 36Q-3 ' + (44 - open * 8) + ' 24 35Q1 ' + (55 + open * 54) + ' -21 36'}
          fill={open > 0.15 ? '#da4558' : ink}
        />
      </g>
      {[-1, 1].map((i) => (
        <g
          key={i}
          transform={
            'translate(' +
            i * 76 +
            ' 91) rotate(' +
            i * (active ? -55 - 55 * beat - 14 * bounce : -13 - 34 * beat) +
            ')'
          }
        >
          <path d="M0 0V55" strokeWidth="42" />
          <path d="M0 0V55" strokeWidth="27" stroke={fill} />
          <circle cy="67" r="24" fill={light} />
        </g>
      ))}
    </g>
  )
}
export default function Shorts({
  film: f,
  frame: k,
  t,
  open,
  progress,
  reduced,
}: {
  film: number
  frame: number
  t: number
  open: number
  progress: number
  reduced: boolean
}) {
  const [top, bottom, light, ink, , , trim] = schemes[f - 2]
  const a = reduced ? 920 : t,
    beat = reduced ? 0 : Math.sin(Math.PI * Math.min(1, progress * 2)),
    right = k % 2
  const z = reduced ? 1 : 1 + [0, 0.19, 0.09, 0.27, 0.04, 0.12][k] + progress * 0.03
  const x = right ? 753 : 250,
    y = 255
  return (
    <svg className="cb-scene" viewBox="0 0 1000 560" role="img" aria-label={scripts[f].name}>
      <defs>
        <linearGradient id="cb-sky" x2="0" y2="1">
          <stop stopColor={top} />
          <stop offset="1" stopColor={bottom} />
        </linearGradient>
        <pattern id="cb-grain" width={f === 5 ? 4 : 7} height={f === 5 ? 4 : 7} patternUnits="userSpaceOnUse">
          <path d={f === 5 ? 'M0 0H4' : 'M0 1h2'} stroke="#fff" opacity=".18" />
        </pattern>
      </defs>
      <rect width="1000" height="560" fill="url(#cb-sky)" />
      <g transform={'translate(' + x * (1 - z) + ' ' + y * (1 - z) + ') scale(' + z + ')'}>
        <SetPiece film={f} t={a} frame={k} />
        {[0, 1].map((r) => (
          <Star key={r} f={f} r={r} t={a} active={r === right} open={r === right ? open : 0} beat={beat} />
        ))}
        <g
          transform={
            'translate(' +
            (500 + (k >= 3 ? Math.sin(a * 0.011) * beat * 64 : 0)) +
            ' ' +
            (403 - (k >= 3 ? beat * 160 : 12)) +
            ') rotate(' +
            (k >= 3 ? beat * (f === 3 ? 360 : 25) : 0) +
            ')'
          }
          stroke={ink}
          strokeWidth="7"
          fill={trim}
          strokeLinejoin="round"
        >
          {f === 2 ? (
            <>
              <rect x="-40" y="-96" width="80" height="48" rx="14" fill="none" />
              <rect x="-86" y="-65" width="172" height="105" rx="13" fill="#9a5746" />
              <path d="M-48 -64V40M48 -64V40" />
              <path d="M0 26Q-57 -10-16 -27L0 -18L15 -27Q60 -10 0 26" fill={trim} />
            </>
          ) : f === 3 ? (
            <>
              <path d="M-97 -24H98L64 32H-64Z" />
              <path d="M-94 -24Q0 -125 94 -24Z" fill={light} />
              <path d="M-48 -41L-24 -65M-7 -39L17 -65M32 -39L52 -56" stroke={trim} />
            </>
          ) : f === 4 ? (
            <>
              <circle cx="-57" cy="-17" r="41" fill="none" strokeWidth="17" />
              <path d="M33 17Q97 7 116 -69L84 -66L37 -28" />
              <ellipse rx="66" ry="53" />
              <path d="M-56 -38Q-15 -99 51 -38Z" fill={light} />
              <circle cy="-75" r="10" fill={light} />
            </>
          ) : (
            <>
              <rect x="-82" y="-33" width="164" height="68" fill="#692197" />
              <rect x="-57" y="-60" width="114" height="53" fill="#ff58b9" />
              <path d="M-38 -43H33" stroke="#fff" />
            </>
          )}
        </g>
        {k >= 4 &&
          seq(34).map((i) => (
            <path
              key={i}
              d="M-4 0L0 -12L4 0L11 5L0 8L-9 6Z"
              fill={i % 2 ? light : trim}
              transform={
                'translate(' +
                (500 + Math.cos(i * 9) * (32 + i * 10) * beat) +
                ' ' +
                (321 - (160 + i * 5) * beat + Math.sin(i * 19) * 137) +
                ') rotate(' +
                i * 79 +
                ')'
              }
            />
          ))}
      </g>
      <rect width="1000" height="560" fill="url(#cb-grain)" />
    </svg>
  )
}
