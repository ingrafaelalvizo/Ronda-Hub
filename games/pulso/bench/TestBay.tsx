import { useEffect, useRef } from 'react'
import type { BenchView } from './types'
import { catalog, type Part } from './engine'
import { PartArt } from './parts'
import { isMachine, kitKeys } from './field/machines'

function Drive({ x, height, fly, angle }: { x: number; height: number; fly: boolean; angle: number }) {
  const lift = Math.min(58, Math.log1p(Math.max(0, height)) * 13)
  return (
    <svg className="wb-rig" aria-hidden viewBox="0 0 256 113">
      <rect width="256" height="113" fill="#74c9cf" />
      <circle cx="198" cy="37" r="25" fill="#fff3a3" />
      <path d="M0 44L34 18L99 60L142 26L230 63L256 30V98H0Z" fill="#96a99c" />
      <path d="M0 41L34 18L55 32L39 27L29 31L26 26Z" fill="#fff3ce" />
      {Array.from({ length: 8 }, (_, i) => {
        const t = ((i * 51 + ((((-x * 0.5) % 408) + 408) % 408)) % 408) - 60
        return (
          <g transform={'translate(' + t + ' 0)'} key={i}>
            <path d={'M0 88V' + (46 + (i % 4) * 8) + 'H38V88Z'} fill={i % 2 ? '#547c86' : '#37636b'} />
            {[6, 16, 26].map((col) => (
              <rect key={col} x={col} y="73" width="5" height="7" fill="#ffd697" />
            ))}
          </g>
        )
      })}
      <rect y="83" width="256" height="30" fill="#314752" />
      <rect y="83" width="256" height="5" fill="#afbcaf" />
      <path
        d="M0 103H256"
        stroke="#f4d879"
        strokeWidth="3"
        strokeDasharray="24 36"
        strokeDashoffset={x * 9}
      />
      <ellipse cx="126" cy="95" rx={45 - lift / 3} ry="4" fill="#132735" opacity=".65" />
      <g transform={'translate(123 ' + (80 - lift) + ') rotate(' + Math.min(20, Math.max(-20, angle)) + ')'}>
        {fly &&
          height > 0 &&
          [-24, 24].map((v) => <path key={v} d={'M' + (v - 7) + ' 8l7 15l7 -15'} fill="#b4ffff" />)}
        <path
          d="M-42 6V-9L-26 -12L-16 -24H10L27 -11L43 -7L46 6Z"
          stroke="#152d42"
          strokeWidth="2.5"
          fill={fly ? '#b99af1' : '#fbaa44'}
        />
        <path d="M-20 -12L-13 -21H-6V-12ZM-3 -21H8L20 -12H-3Z" fill="#304a60" />
        <path d="M32 -5H43" stroke="#fffdbe" strokeWidth="4" />
        {[-25, 25].map((v) => (
          <g key={v}>
            <circle cx={v} cy="6" r="10" fill="#182937" />
            <circle cx={v} cy="6" r="5" fill={fly ? '#8bf6eb' : '#c3d0c4'} />
          </g>
        ))}
      </g>
    </svg>
  )
}
function Lift({ height }: { height: number }) {
  const y = 60 - Math.min(48, height * 26)
  return (
    <svg className="wb-rig" aria-hidden viewBox="0 0 256 113">
      <path d="M40 99H213M92 99V11H166V99" strokeWidth="5" stroke="#466063" fill="none" />
      {[106, 149].map((x) => (
        <g key={x}>
          <path
            d={'M' + x + ' 94l' + (x < 128 ? -14 : 14) + ' -24L' + x + ' ' + (y + 14)}
            stroke="#849795"
            strokeWidth="13"
            fill="none"
          />
          <circle cx={x + (x < 128 ? -14 : 14)} cy="70" r="8" fill="#e7924e" />
          <path d={'M' + x + ' 94v-' + (80 - y)} stroke="#a8f5d3" strokeWidth="5" />
        </g>
      ))}
      <g transform={'translate(0 ' + y + ')'}>
        <rect x="73" width="109" height="21" rx="3" fill="#fcad48" stroke="#1b3544" strokeWidth="2" />
        <path d="M78 4H177M78 16H177" stroke="#854c36" strokeWidth="2" strokeDasharray="8 4" />
      </g>
    </svg>
  )
}

export function TestBay({ s, part }: { s: BenchView; part?: Part }) {
  const lead = [
    'flyer',
    'suit',
    'car',
    ...kitKeys,
    'monitor',
    'display',
    'siren',
    'core',
    'motor',
    'lamp',
    'led',
  ]
    .map((k) => s.board.parts.find((p) => p.kind === k))
    .find(Boolean)
  const target = part && isMachine(part.kind) ? part : (lead ?? part ?? s.board.parts[0]),
    r = target && s.readings[target.id],
    f = r?.scene
  const scope = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const c = scope.current?.getContext('2d')
    if (!c || !part) return
    const values = s.readings[part.id]?.out
    if (!values || !values.length) return
    c.drawImage(c.canvas, -4, 0)
    c.clearRect(252, 0, 4, 36)
    c.fillStyle = '#8dffc8'
    c.fillRect(
      252,
      30 - Math.min(26, (Math.max(0, values[0]) * 26) / (values[0] > 1 ? Math.ceil(values[0] / 5) * 5 : 1)),
      4,
      2,
    )
  }, [s.readings, part?.id])
  if (!target) return null
  const mobile = target.kind === 'car' || target.kind === 'flyer'
  const cam = target.kind === 'monitor' && r?.active
  return (
    <div className="wb-bay">
      <div className="wb-view">
        {mobile ? (
          <Drive x={f?.x ?? 0} height={f?.height ?? 0} angle={f?.angle ?? 0} fly={target.kind === 'flyer'} />
        ) : target.kind === 'suit' ? (
          <Lift height={f?.height ?? 0} />
        ) : cam ? (
          <div className="wb-camera">
            <Drive x={target.value * 12 + (r?.out[0] ? s.elapsed * 3 : 0)} height={0} angle={0} fly={false} />
            <b>
              CAM {target.value} {r?.out[0] ? '• Motion' : ''}
            </b>
          </div>
        ) : target.kind === 'display' ? (
          <b className="wb-digit">{r?.label || '00:00:00'}</b>
        ) : (
          <PartArt {...target} r={r} />
        )}
      </div>
      <div className="wb-telemetry">
        <b>{catalog[target.kind].label}</b>
        <span>{r?.label ?? 'Idle'}</span>
      </div>
      {part && catalog[part.kind].outputs.length > 0 && (
        <canvas ref={scope} width={256} height={36} key={part.id} aria-label="First output trace" />
      )}
    </div>
  )
}
