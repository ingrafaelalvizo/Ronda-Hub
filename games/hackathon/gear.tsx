// Chunky plastic cases and dark, recessed front panels on a 48 by 40 pixel canvas.
export function Gear({ kind }: { kind: string }) {
  return (
    <svg aria-hidden className="hk-gear" viewBox="0 0 48 40" shapeRendering="crispEdges">
      <ellipse cx="24" cy="36" rx="21" ry="3" fill="#06091d" opacity=".7" />
      {kind === 'pc' ? (
        <>
          <path fill="#10102d" d="M6 2H36V4H39V26H36V29H27V32H38V34H42V39H6V34H10V32H18V29H6V27H3V5H6Z" />
          <path fill="#806da6" d="M6 5H37V26H6ZM20 27H26V32H20Z" />
          <path fill="#e1d0fe" d="M7 4H33V25H5V6H7ZM11 33H36V35H40V37H8V35H11Z" />
          <path fill="#33305a" d="M8 7H31V22H8ZM12 34H33V35H12ZM15 36H34V37H15Z" />
          <path fill="#141c39" d="M10 9H30V20H10Z" />
          <path fill="#64f0cf" d="M12 10H14V12H16V14H14V16H12V14H14V12H12ZM18 16H25V18H18ZM26 23H30V25H26Z" />
          <path fill="#a791cf" d="M34 8H37V10H34ZM34 12H37V14H34ZM34 16H37V18H34Z" />
        </>
      ) : kind === 'server' ? (
        <>
          <path fill="#0b0c28" d="M9 7L16 1H39V34L33 39H9Z" />
          <path fill="#8784cb" d="M30 8L37 3V32L31 37H30Z" />
          <path fill="#e5deff" d="M11 8L17 3H37L31 8Z" />
          <path fill="#b7ace9" d="M11 8H32V37H11Z" />
          {[10, 19, 28].map((y) => (
            <g transform={'translate(13 ' + y + ')'} key={y}>
              <path fill="#222345" d="M0 0H17V7H0Z" />
              <path fill="#494578" d="M1 1H16V5H1Z" />
              <path fill="#ffbc75" d="M2 2H4V4H2Z" />
              <path className="hk-led" fill="#6afad4" d="M5 2H7V4H5Z" />
              <path fill="#131432" d="M9 2H15V4H9Z" />
            </g>
          ))}
        </>
      ) : (
        <>
          {kind === 'router' && (
            <>
              <path stroke="#161530" strokeWidth="6" d="M10 24V7M38 24V7" />
              <path stroke="#cfbbff" strokeWidth="3" d="M10 24V6M38 24V6" />
              <path fill="#64f0cf" d="M17 7H31V9H17ZM20 11H28V13H20ZM23 15H25V17H23Z" />
            </>
          )}
          <path fill="#101128" d="M2 24L8 17H40L46 24V34H43V37H5V34H2Z" />
          <path fill={kind === 'switch' ? '#9ee4fa' : '#ffc49c'} d="M4 25L10 19H38L44 25Z" />
          <path fill={kind === 'switch' ? '#627ac9' : '#e78170'} d="M4 25H44V33H4Z" />
          <path fill="#28224a" d="M6 26H42V32H6Z" />
          {[8, 14, 20, 26, 32, 38].map((x, i) => (
            <rect
              key={x}
              className={i % 2 ? 'hk-led' : ''}
              x={x}
              y="28"
              width={kind === 'switch' ? 3 : 2}
              height="2"
              fill={i === 2 ? '#ffe898' : '#61ebc5'}
            />
          ))}
          {kind === 'switch' && <path fill="#4662ac" d="M13 21H35V22H13ZM12 23H36V24H12Z" />}
        </>
      )}
    </svg>
  )
}
// One stolen thing, 12 by 14 pixels, used everywhere a file is counted.
export const FileIcon = ({ fake }: { fake?: boolean }) => (
  <svg aria-hidden className="hk-file" viewBox="0 0 12 14" shapeRendering="crispEdges">
    <path fill="#1a1233" d="M0 0H8V1H9V2H10V3H11V4H12V14H0Z" />
    <path fill={fake ? '#ffb0c4' : '#fff3c4'} d="M1 1H7V5H11V13H1Z" />
    <path fill={fake ? '#d9587c' : '#e8b54a'} d="M8 2H9V3H10V4H8Z" />
    <path fill={fake ? '#d9587c' : '#b98a2e'} d="M3 7H9V8H3ZM3 9H9V10H3ZM3 11H7V12H3Z" />
  </svg>
)
