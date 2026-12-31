import { catalog, type Part, type Reading } from './engine'

// One drawing is shared by the parts drawers, PCB and test fixture.
export const pigment: Record<string, string> = {
  Structure: '#a1bebe',
  Power: '#ffc36c',
  Controls: '#84e5c0',
  Logic: '#c4b2ff',
  Timing: '#99d4ff',
  Outputs: '#ff9786',
  Video: '#7ddbdd',
  Motion: '#ffb055',
  Frontier: '#ec9bee',
}
export function PartArt({
  kind,
  on = false,
  r,
  value = 0,
}: {
  kind: string
  on?: boolean
  r?: Reading
  value?: number
}) {
  const lit = r?.active ?? on
  const color = pigment[catalog[kind].group]
  const lamp = lit ? '#fff6ad' : '#9fb7b3'
  const angle = r?.scene?.angle ?? 0
  const metal = '#cedbd9',
    dark = '#1a2c31',
    edge = '#476269'
  function form() {
    switch (kind) {
      case 'block':
      case 'beam':
      case 'plate':
        return (
          <g fill="#6bb3a2">
            <path
              d={kind === 'block' ? 'M15 9H41V35H15Z' : kind === 'plate' ? 'M4 7H52V37H4Z' : 'M4 15H52V29H4Z'}
            />
            {[20, 28, 36].map((x) => (
              <circle key={x} cx={x} cy="22" r="2" fill={metal} />
            ))}
          </g>
        )
      case 'flywheel':
        return (
          <g>
            <circle cx="28" cy="22" r="19" fill={edge} />
            <circle cx="28" cy="22" r="14" fill={metal} />
            <path
              d="M28 9V35M15 22H41"
              stroke={dark}
              strokeWidth="4"
              transform={'rotate(' + angle + ' 28 22)'}
            />
          </g>
        )
      case 'battery':
        return (
          <>
            <path d="M11 13V7H20V13M36 13V7H45V13" fill={metal} />
            <rect x="6" y="13" width="44" height="26" rx="4" fill="#d08337" />
            <path fill={color} d="M6 14H50V33H6Z" />
            <path d="M5 11H51V16H5Z" fill={edge} />
            <path d="M12 24H20M16 20V28M36 24H44" />
            <path d="M29 18L23 26H28L26 33L33 23H29Z" fill={lit ? '#ffffbf' : edge} stroke="none" />
          </>
        )
      case 'resistor':
        return (
          <>
            <path d="M2 33V22H54V33" stroke={metal} strokeWidth="3" />
            <path d="M9 16Q11 12 18 15H38Q46 12 47 17V27Q45 32 38 29H18Q11 32 9 28Z" fill="#f2c788" />
            {['#e05842', '#684e32', '#e05842', '#ffa625'].map((c, i) => (
              <path key={i} d={'M' + (16 + 7 * i) + ' 15v14'} stroke={c} strokeWidth="4" />
            ))}
          </>
        )
      case 'capacitor':
        return (
          <>
            <path d="M21 30V43M35 30V43" strokeWidth="3" stroke={metal} />
            <rect x="14" y="8" width="28" height="26" rx="5" fill="#417ca2" />
            <path d="M35 8v25" stroke="#c9e7ea" strokeWidth="6" />
            <ellipse cx="28" cy="8" rx="14" ry="4" fill={metal} />
            <path d="M21 8H35M28 5V11M33 19H37M33 25H37" />
          </>
        )
      case 'switch':
      case 'button':
      case 'dial':
      case 'sensor':
        return (
          <>
            <path d="M8 17L14 11H42L48 17V35L43 39H13L8 35Z" fill="#577373" />
            <rect x="8" y="10" width="40" height="23" rx="5" fill={metal} />
            {kind === 'switch' ? (
              <>
                <rect x="13" y="15" width="30" height="13" rx="6" fill={on ? '#159e79' : '#293740'} />
                <circle cx={on ? 36 : 20} cy="21" r="8" fill="#fff6d6" />
              </>
            ) : kind === 'button' ? (
              <>
                <rect x="16" y={on ? 13 : 7} width="24" height={on ? 11 : 18} rx="6" fill="#ac3838" />
                <ellipse cx="28" cy={on ? 14 : 9} rx="12" ry="6" fill="#fc775a" />
              </>
            ) : kind === 'sensor' ? (
              <>
                <circle cx="28" cy="20" r="12" fill={lit ? '#aaffcf' : '#e6f2ec'} />
                <path
                  d="M18 17H38M18 23H38M23 10L20 19L24 30M33 10L36 19L32 30"
                  stroke="#79a8a9"
                  strokeWidth="1"
                />
              </>
            ) : (
              <g transform={'rotate(' + (value * 2.6 - 130) + ' 28 20)'}>
                <circle cx="28" cy="20" r="14" fill={edge} />
                <circle cx="28" cy="20" r="10" fill={dark} />
                <path d="M28 17V7" stroke={color} strokeWidth="3" />
              </g>
            )}
          </>
        )
      case 'led':
      case 'lamp':
      case 'siren':
        return (
          <>
            <rect x="13" y="28" width="30" height="11" rx="3" fill={edge} />
            <path d="M17 33H39M17 36H39" stroke={metal} />
            <path
              d="M15 29V18A13 13 0 1 1 41 18V29Z"
              fill={kind === 'siren' ? (lit ? '#ff513d' : '#ac4c45') : lamp}
            />
            <path d="M20 19Q20 12 25 11" stroke="#fff" strokeWidth="3" />
            {lit && <path d="M10 13L6 10M46 13L50 10M8 21H3M48 21H53" stroke={lamp} strokeWidth="3" />}
          </>
        )
      case 'monitor':
      case 'display':
      case 'voltmeter':
        return (
          <>
            <path d="M22 30V39H14H42H34V30" fill={edge} />
            <rect x="4" y="6" width="48" height="29" rx="4" fill={metal} />
            <rect x="8" y="10" width="40" height="20" rx="2" fill="#123337" />
            <path
              d={
                kind === 'display'
                  ? 'M13 18V15H19V25H13V18 M25 16V17M25 23V24M32 16H37V25H32M32 20H37'
                  : 'M11 21H19L22 13L28 26L32 18L36 21H44'
              }
              stroke={lit ? '#71ffc4' : '#649687'}
            />
          </>
        )
      case 'camera':
        return (
          <>
            <path d="M30 19L20 37H9V41H37V37H28L36 19Z" fill={edge} />
            <g transform="rotate(12 27 18)">
              <rect x="8" y="9" width="35" height="19" rx="4" fill={metal} />
              <path d="M5 6H51L46 13H9Z" fill="#f5edcc" />
              <rect x="36" y="13" width="11" height="14" rx="4" fill={dark} />
              <circle cx="42" cy="20" r="3.8" fill={lit ? '#99ead9' : '#70a6bf'} />
              <path d="M15 18V24M19 18V24" />
            </g>
          </>
        )
      case 'motor':
      case 'cooler':
      case 'core':
        return (
          <>
            <path d="M7 13L17 4H39L49 13V32L39 40H17L7 31Z" fill={kind === 'core' ? '#955eac' : edge} />
            <circle cx="28" cy="22" r="18" fill={dark} />
            <g transform={'rotate(' + angle + ' 28 22)'}>
              {[0, 60, 120, 180, 240, 300].map((v) => (
                <path
                  key={v}
                  transform={'rotate(' + v + ' 28 22)'}
                  d="M25 16L21 9Q25 4 33 8L30 16Z"
                  fill={lit ? color : '#aed1ca'}
                />
              ))}
            </g>
            <circle cx="28" cy="22" r="6.5" fill={lit ? '#fff8ae' : metal} />
          </>
        )
      case 'suit':
        return (
          <>
            <path d="M22 16L13 10L8 23L12 29L16 20M34 16L43 10L48 23L44 29L40 20" fill="#ffb73f" />
            <path d="M17 11H39L35 25L41 40H32L28 29L24 40H15L21 25Z" fill="#7a85a7" />
            <path d="M22 8L25 20H31L34 8V4H22Z" fill={lit ? '#74f7e1' : metal} />
            <path d="M24 26H32M19 33H24M32 33H37" />
          </>
        )
      case 'arm':
        return <path d="M12 38h29v-6H28L18 13l14-4 7 10-3 6 4 3 6-9L36 3 9 9l11 23h-8Z" fill={color} />
      case 'factory':
        return (
          <>
            <rect x="5" y="26" width="46" height="10" rx="5" fill={metal} />
            {[11, 22, 33, 44].map((x) => (
              <circle key={x} cx={x} cy="31" r="3" fill={dark} />
            ))}
            <path d="M10 25V14h11v11M27 25V9h15v16" fill={color} />
          </>
        )
      case 'sub':
        return (
          <>
            <path d="M5 31V12L14 21H23V11H31V20H40Q58 27 40 34H14L5 31Z" fill={color} />
            {[20, 29, 38].map((x) => (
              <circle key={x} cx={x} cy="27" r="3" fill={dark} />
            ))}
          </>
        )
      case 'rocket':
        return (
          <>
            <path d="M13 36L20 23Q20 10 28 4Q36 10 36 23L43 36L28 31Z" fill={color} />
            <circle cx="28" cy="18" r="4" fill={dark} />
            <path d="M28 32V40" stroke={color} strokeWidth="4" />
          </>
        )
      case 'drone':
        return (
          <>
            <path
              d="M3 11H23M33 11H53M13 11V20H43V11M21 26L14 34M35 26L42 34"
              stroke={color}
              strokeWidth="4"
            />
            <rect x="18" y="17" width="20" height="11" rx="4" fill={metal} />
          </>
        )
      case 'robot':
      case 'rover':
      case 'car':
      case 'flyer':
        return (
          <>
            <path d="M4 30V22L12 19L20 11H34L41 19L52 23V30Z" fill={color} />
            <path d="M16 19L22 13H32L37 19ZM28 13V19" fill="#95d2e0" />
            {[14, 42].map((x) => (
              <g key={x}>
                <circle cx={x} cy="30" r="7" fill={dark} />
                <circle cx={x} cy="30" r="3" fill={metal} />
                {kind === 'flyer' && <path d={'M' + (x - 4) + ' 39h8'} stroke="#6bf1fc" strokeWidth="3" />}
              </g>
            ))}
          </>
        )
      default:
        return (
          <>
            {Array.from({ length: 5 }, (_, i) => (
              <path key={i} d={'M' + (12 + 8 * i) + ' 6V38'} stroke={metal} strokeWidth="4" />
            ))}
            <rect x="6" y="9" width="44" height="26" rx="3" fill={dark} />
            <circle cx="10" cy="13" r="1.8" fill={color} stroke="none" />
            <text
              x="28"
              y="26"
              fill={lit ? '#86fbbf' : '#c4d0d1'}
              stroke="none"
              textAnchor="middle"
              fontSize="10"
              fontWeight="700"
            >
              {kind.toUpperCase().slice(0, 5)}
            </text>
          </>
        )
    }
  }
  return (
    <svg
      className="wb-art"
      aria-hidden
      viewBox="0 0 56 44"
      fill="none"
      stroke={dark}
      strokeLinejoin="round"
      strokeWidth="1.8"
    >
      {form()}
    </svg>
  )
}
