import { colors } from './shared'

const skins = ['#f3c8a2', '#d99a6c', '#f0bf98', '#a9693f', '#f6d3b3', '#c98a5c', '#8a5433', '#f2c4a4']
const hair = ['#c4562e', '#e9e2d4', '#3b2a4a', '#4a3423', '#2d211d', '#8a8f98', '#e0b04a', '#7c3f28']
export type Mood = 'calm' | 'happy' | 'angry' | 'sly'
export const ink = (id: number) => '#' + colors[id].toString(16).padStart(6, '0')
// Hand-drawn ruler portraits. Each town keeps its own hair, beard and crown.
export function Face({ id, mood = 'calm', size = 44 }: { id: number; mood?: Mood; size?: number }) {
  const skin = skins[id],
    lock = hair[id],
    beard = id === 1 || id === 5 || id === 3,
    long = id === 0 || id === 2 || id === 4 || id === 7,
    line = '#3b2a20'
  const mouth = {
    calm: 'M25 44q5 3 10 0',
    happy: 'M23 42q7 9 14 0z',
    angry: 'M24 46q6-5 12 0',
    sly: 'M25 45q7 1 11-4',
  }[mood]
  const brow = { calm: [0, 0], happy: [-1, -1], angry: [4, -3], sly: [3, -2] }[mood]
  return (
    <svg className="rc-face" viewBox="0 0 60 60" width={size} height={size} aria-hidden="true">
      <circle cx="30" cy="30" r="29" fill={ink(id)} />
      <circle cx="30" cy="30" r="29" fill="#fff8e8" opacity=".32" />
      <clipPath id={'rcf' + id}>
        <circle cx="30" cy="30" r="27.5" />
      </clipPath>
      <g clipPath={`url(#rcf${id})`} stroke={line} strokeWidth="1.4" strokeLinejoin="round">
        {long && <path d="M14 30q-3 22 4 30h24q8-8 4-30z" fill={lock} />}
        <path d="M10 62q3-13 20-13t20 13z" fill={ink(id)} />
        <path d="M22 50q8 6 16 0l-2-6H24z" fill={skin} />
        <ellipse cx="30" cy="35" rx="13.5" ry="14.5" fill={skin} />
        {beard && <path d="M16.5 36q1 18 13.5 19q12.5-1 13.5-19q-4 7-13.5 5q-9.5 2-13.5-5z" fill={lock} />}
        <path
          d={
            id % 2
              ? 'M16 32q0-15 14-15t14 15q-4-8-14-8t-14 8z'
              : 'M16 33q-1-17 14-17t14 17q-2-7-10-9q-7 6-18 9z'
          }
          fill={lock}
        />
        <path d="M18 19l-2-12 7 5 7-8 7 8 7-5-2 12q-12-4-24 0z" fill="#f2c445" />
        <circle cx="30" cy="13" r="1.8" fill="#d8483b" />
        <g className="rc-eyes" fill={line} stroke="none">
          <circle cx="24.5" cy="35" r="1.9" />
          <circle cx="35.5" cy="35" r="1.9" />
        </g>
        <path
          d={`M21 ${30 + brow[1]}l7 ${brow[0]}M39 ${30 + brow[1]}l-7 ${brow[0]}`}
          strokeLinecap="round"
          strokeWidth="1.9"
        />
        <path d="M30 36l-1.5 3.500h3" fill="none" />
        <path d={mouth} fill={mood === 'happy' ? '#8a2f2a' : 'none'} strokeLinecap="round" />
      </g>
      <circle cx="30" cy="30" r="28.5" fill="none" stroke={line} strokeWidth="2" />
    </svg>
  )
}
