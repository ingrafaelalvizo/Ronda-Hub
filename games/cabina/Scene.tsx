const dark = '#231d35'
function face(speaking: boolean, level: number, blink: boolean, bird = false) {
  const open = speaking ? level * 23 : 0
  return (
    <g stroke={dark} strokeWidth={5}>
      {[-1, 1].map((s) => (
        <g key={s} transform={'translate(' + s * 40 + ' 0)'}>
          <ellipse cy={3} rx={16} ry={blink ? 1 : 21} fill="#fffceb" />
          {!blink && (
            <>
              <ellipse cx={7} cy={5} rx={9} ry={13} fill={dark} />
              <circle cx={6} cy={0} r="4" fill="white" stroke="none" />
            </>
          )}
          <ellipse cx={s * 20} cy={29} rx={17} ry={9} fill="#ff9078" stroke="none" />
          <path d={'M-10 -27 Q0 ' + (speaking ? -44 : -35) + ' 13 -28'} fill="none" strokeLinecap="round" />
        </g>
      ))}
      {bird ? (
        <path d={'M-4 14L86 23L-6 ' + (34 + open) + 'Q-17 25-4 14'} fill="#ff794f" />
      ) : (
        <>
          <path d="M-8 10Q0 4 9 10L2 16Z" fill={dark} />
          <path
            d={'M-19 26Q-3 35 19 26Q0 ' + (32 + open * 2) + ' -19 26'}
            fill={open ? '#de525e' : dark}
            strokeLinecap="round"
          />
        </>
      )}
    </g>
  )
}
function Actor({
  right,
  under,
  t,
  speaking,
  open,
}: {
  right: boolean
  under: boolean
  t: number
  speaking: boolean
  open: number
}) {
  const blink = (t + (right ? 200 : 0)) % 3200 < 100
  const bob =
    Math.sin(t * 0.003 + (right ? 1.1 : 0)) * (under ? 14 : 5) + (speaking ? Math.sin(t * 0.013) * 4 : 0)
  const x = right ? 737 : 255
  const hand = speaking ? Math.sin(t * 0.008) * 18 : 0
  const fur = right ? '#ffc74c' : under ? '#fb8071' : '#7f8ca8'
  return (
    <g
      transform={
        'translate(' +
        x +
        ' ' +
        (278 + bob) +
        ') scale(' +
        (right ? -1 : 1) +
        ' 1) rotate(' +
        (speaking ? -5 : 3) +
        ')'
      }
      stroke={dark}
      strokeWidth="7"
      strokeLinejoin="round"
    >
      <path d="M-83 180Q-96 82-41 53L49 46Q122 74 102 191Z" fill={right ? '#e84253' : '#47c6b0'} />
      <path d="M-25 97L-22 170M-2 100V180M20 100V179" stroke="#ffeaaa" strokeWidth="10" />
      <path d="M-94 51 Q1 83 88 52L97 83Q8 137-100 89Z" fill="#ffda6a" />
      {!under && !right && (
        <>
          <path d="M-112 -44Q-154 -162-34 -86M42 -76Q136 -140 106 -16" fill="#73869f" />
          <path d="M-110 -67L-111 -93L-77 -81M74 -78L102 -92L101 -59" stroke="none" fill="#ffb899" />
        </>
      )}
      {under && right && <path d="M-92 -39Q-176 -109-160 3Q-165 85-96 38Z" fill="#ff7b34" />}
      {under && !right ? (
        <path
          d="M-105 -8Q-98 -147 17 -118Q121 -110 111 6Q157 50 115 79Q90 90 77 65Q54 105 31 70Q0 112 -32 69Q-79 116-94 62Q-156 76-105 -8Z"
          fill={fur}
        />
      ) : (
        <ellipse rx="118" ry="95" fill={fur} />
      )}
      {!under && !right && (
        <>
          <path
            d="M-105 16Q-86 -51-33 -38L1 -18L37 -43Q95 -41 104 5L52 48L-25 43Z"
            fill="#33334a"
            stroke="none"
          />
          <path d="M-91 29Q-44 -1 0 15Q56 -12 96 27Q31 120-53 75Z" fill="#ffedce" stroke="none" />
        </>
      )}
      {right ? (
        <g transform="translate(-27 -85) rotate(-10)">
          <path d="M-63 13L-53 -27Q2 -46 56 -25L62 11Z" fill="#4fc6c5" />
          <path d="M-63 9H84Q103 25 67 27H-52Z" fill="#eb5650" />
          <circle cy="-12" r="11" fill="#fff5c5" strokeWidth="3" />
        </g>
      ) : (
        <g transform="translate(-5 -98) rotate(7)">
          <path d="M-69 22Q-78 -38 0 -49Q80 -44 77 23Z" fill="#ec5551" />
          <rect x="-83" y="2" width="175" height="32" rx="14" fill="#ff8552" />
          <circle cy="-54" r="18" fill="#fff1cc" />
        </g>
      )}
      <g transform="translate(15 0)">{face(speaking, open, blink, right && !under)}</g>
      <g transform={'translate(81 120) rotate(' + (hand - 25) + ')'}>
        <path d="M-25 15Q-35 -56-3 -68Q7 -101 17 -68Q42 -82 32 -46Q56 -13 26 21Z" fill={fur} />
      </g>
    </g>
  )
}
export default function Scene({
  film,
  frame,
  t,
  reduced,
  open,
  progress,
}: {
  film: number
  frame: number
  t: number
  reduced: boolean
  open: number
  progress: number
}) {
  const under = !!film,
    right = frame % 2 === 1
  const a = reduced ? 800 : t
  const zoom = reduced ? 1 : [1, 1.21, 1.12, 1.24, 1, 1.06][frame] + 0.045 * progress
  const beat = reduced ? 0 : Math.sin(progress * Math.PI)
  const focus = right ? 740 : 250
  return (
    <svg
      className="cb-scene"
      viewBox="0 0 1000 560"
      role="img"
      aria-label={under ? 'Two neighbors at the reef café' : 'Two mail carriers on a lunar ship'}
    >
      <defs>
        <linearGradient id="cb-sky" x2="0" y2="1">
          <stop stopColor={under ? '#43dbcc' : '#232353'} />
          <stop offset=".56" stopColor={under ? '#207eb0' : '#7146ae'} />
          <stop offset="1" stopColor={under ? '#164076' : '#ff9b7b'} />
        </linearGradient>
        <pattern id="cb-print" width="8" height="8" patternUnits="userSpaceOnUse">
          <circle cx="4" cy="4" r=".9" fill="#ffeedb" opacity=".3" />
        </pattern>
      </defs>
      <rect width="1000" height="560" fill="url(#cb-sky)" />
      <g transform={'translate(' + focus * (1 - zoom) + ' ' + 222 * (1 - zoom) + ') scale(' + zoom + ')'}>
        {under ? (
          <g>
            {[0, 1, 2, 3].map((i) => (
              <path key={i} d={'M' + 300 * i + ' -10 l-190 550h100l180 -550Z'} fill="#e4fff4" opacity=".14" />
            ))}
            {Array.from({ length: 13 }, (_, i) => (
              <g
                key={i}
                transform={
                  'translate(' + (((i * 151 + a * 0.045) % 1200) - 100) + ' ' + (100 + ((i * 47) % 293)) + ')'
                }
                fill="#17426b"
                opacity=".66"
              >
                <ellipse rx="27" ry="12" />
                <path d="M-21 0L-44 15V-15Z" />
                <circle cx={16} cy="0" r="3" fill="white" />
              </g>
            ))}
            {Array.from({ length: 36 }, (_, i) => (
              <circle
                key={i}
                cx={(i * 173) % 1000}
                cy={560 - ((i * 57 + a * 0.033) % 560)}
                r={(i % 12) + 4}
                stroke="white"
                fill="none"
                opacity=".4"
                strokeWidth="3"
              />
            ))}
          </g>
        ) : (
          <>
            {Array.from({ length: 100 }, (_, i) => (
              <circle
                key={i}
                cx={(i * 117 + a * 0.012) % 1000}
                cy={(i * i * 73) % 419}
                r={(i % 3) + 1}
                fill="#fff8d8"
              />
            ))}
            <g transform={'translate(503 ' + (179 + 6 * Math.sin(a * 0.001)) + ') rotate(-13)'}>
              <circle r="112" fill="#ffdca0" stroke="#fff2c7" strokeWidth="8" />
              <circle cx="-32" cy="-66" r="19" fill="#fab774" />
              <circle cx="32" cy="49" r="32" fill="#fab774" />
              <circle cx="66" cy="13" r="10" fill="#f29f6a" />
              <path
                d="M-100 -41C-266 -25-138 15-23 9S277 -39 104 -51"
                fill="none"
                stroke="#ffa5ba"
                strokeWidth="16"
              />
            </g>
          </>
        )}
        <path
          d="M-24 430L72 71L259 19H747L931 72L1030 436V-20H-20Z"
          fill="#974253"
          stroke={dark}
          strokeWidth="15"
        />
        <path d="M-6 423L90 94L277 40H732L912 95L1007 425" fill="none" stroke={dark} strokeWidth="22" />
        <path d="M-6 423L90 94L277 40H732L912 95L1007 425" fill="none" stroke="#f79964" strokeWidth="8" />
        <path d="M0 347L1000 368V560H0Z" fill={under ? '#195666' : '#313760'} />
        <Actor right={!right} under={under} t={a} speaking={false} open={0} />
        <Actor right={right} under={under} t={a} speaking={true} open={open} />
        <path d="M0 428H1000V585H0Z" fill="#512e45" stroke={dark} strokeWidth="9" />
        <path d="M0 446H1000" stroke="#f79763" strokeWidth="24" />
        <g
          transform={
            'translate(' +
            (503 + (right ? -1 : 1) * beat * 118) +
            ' ' +
            (415 + Math.sin(a * 0.007) * 4 - beat * (frame >= 4 ? 96 : 16)) +
            ') rotate(' +
            (frame > 3 ? Math.sin(a * 0.02) * 9 : 0) +
            ')'
          }
          stroke={dark}
          strokeWidth="6"
        >
          {frame === 5 && (
            <g transform={'translate(0 ' + (-98 - 70 * beat) + ')'}>
              {Array.from({ length: 24 }, (_, i) => (
                <rect
                  key={i}
                  x={Math.cos(i * 34) * beat * 310}
                  y={Math.sin(i * 34) * beat * 135}
                  width="10"
                  height="24"
                  fill={i % 2 ? '#fff8a5' : '#ff6499'}
                  stroke="none"
                />
              ))}
              {under ? (
                <path d="M-78 -43H73L86 -22L71 5H-78L-108 34V-66Z" fill="#ffd86a" />
              ) : (
                <>
                  <path d="M-60 0V-53H60V0Z" fill="#f896af" />
                  <path d="M-60 -47H60M0 -47V-90" stroke="#fff5cc" strokeWidth="15" />
                  <circle cy="-97" r="10" fill="#ffb942" />
                </>
              )}
            </g>
          )}
          {under ? (
            <>
              <circle cx="47" cy="-34" r="24" stroke="#f9dda8" fill="none" strokeWidth="10" />
              <path d="M-50 -60H50Q50 23 0 15Q-51 15-50 -60" fill="#fff5bf" />
              <path
                d="M-16 -76q-26 -17 0 -32T-18 -144M12 -74q-17 -16 0 -29T16 -138"
                stroke="#ffebcb"
                fill="none"
              />
            </>
          ) : (
            <>
              <rect x="-61" y="-87" width="122" height="108" rx="9" fill="#ffa657" />
              <path d="M-62 -44H58M-2 -88V19" stroke="#ec4949" strokeWidth="15" />
              <path
                d="M-4 -83Q-68 -129 -69 -102Q-75 -66 -4 -83Q72 -57 65 -104Q59 -126 -4 -83"
                fill="#ee4950"
              />
            </>
          )}
        </g>
      </g>
      <rect width="1000" height="560" fill="url(#cb-print)" opacity=".44" />
    </svg>
  )
}
