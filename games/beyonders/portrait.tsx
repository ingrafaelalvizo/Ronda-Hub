// Small drawn faces for papers and captains. The same seed always gives the same face.
import { rng } from '../common/net'

const skins = ['#f0c9a4', '#d9a273', '#b97a4c', '#8a5632', '#5f3a24', '#8fb58a', '#7d9cc4', '#c48a8a'],
  hairs = ['#1d1713', '#4a2f1d', '#8a5a2c', '#c9a15a', '#a9a9ad', '#7a2a22', '#26384a'],
  cloth = ['#5a4a3a', '#3c4b5c', '#6a3a34', '#4a5a3e', '#58506a']
export function Portrait({ seed, small }: { seed: number; small?: boolean }) {
  const r = rng(Math.abs(Math.floor(seed)) + 11)
  for (let i = 0; i < 4; i++) r()
  const pick = <V,>(l: V[]) => l[Math.floor(r() * l.length)],
    skin = pick(skins),
    hair = pick(hairs),
    suit = pick(cloth),
    wide = 21 + r() * 6,
    tall = 27 + r() * 5,
    gap = 8 + r() * 3,
    brow = -3 + r() * 6,
    style = Math.floor(r() * 5),
    beard = r() < 0.35,
    scar = r() < 0.25,
    glass = r() < 0.18,
    nose = 4 + r() * 5,
    mouth = -3 + r() * 6
  return (
    <svg
      className={'by-portrait' + (small ? ' is-small' : '')}
      viewBox="0 0 100 110"
      role="img"
      aria-label="Portrait"
    >
      <rect width="100" height="110" fill="#1b2530" />
      <path d="M0 0h100v62H0z" fill="#253343" />
      <path d={`M8 110c2-22 20-28 42-28s40 6 42 28z`} fill={suit} />
      <path d="M36 84l14 14 14-14-4-6H40z" fill="#e6dfd0" opacity="0.85" />
      <path d="M42 70h16v16q-8 7-16 0z" fill={skin} />
      <path d="M42 76h16v4q-8 7-16 0z" fill="#000" opacity="0.16" />
      {style === 3 && (
        <path
          d={`M${50 - wide - 4} 46q0-40 ${wide + 4}-40t${wide + 4} 40v34h-9V46H${50 - wide + 5}v34h-9z`}
          fill={hair}
        />
      )}
      <ellipse cx="50" cy="49" rx={wide} ry={tall} fill={skin} />
      <ellipse cx={50 - wide} cy="52" rx="4" ry="6.5" fill={skin} />
      <ellipse cx={50 + wide} cy="52" rx="4" ry="6.5" fill={skin} />
      <path
        d={`M50 ${49 - tall}a${wide} ${tall} 0 0 1 0 ${tall * 2}q14-10 12-${tall}t-12-${tall}z`}
        fill="#000"
        opacity="0.1"
      />
      {beard && (
        <path
          d={`M${50 - wide + 1} 55q2 ${tall - 2} ${wide - 1} ${tall - 5}t${wide - 1}-${tall - 5}q-4 10-${wide - 1} 8t-${wide - 1}-8z`}
          fill={hair}
        />
      )}
      {[-1, 1].map((s) => (
        <g key={s}>
          <ellipse cx={50 + s * gap} cy="48" rx="4.4" ry="2.9" fill="#f7f4ee" />
          <circle cx={50 + s * gap} cy="48.2" r="2.3" fill="#1d2a30" />
          <path
            d={`M${50 + s * (gap - 5)} ${42 + (s * brow) / 5 + 1}L${50 + s * (gap + 6)} ${41 - Math.abs(brow) / 3}`}
            stroke={hair}
            strokeWidth="2.4"
            strokeLinecap="round"
          />
        </g>
      ))}
      <path
        d={`M50 49l-${nose * 0.6} 11q${nose * 0.6} 3 ${nose} 0`}
        fill="none"
        stroke="#000"
        strokeOpacity="0.28"
        strokeWidth="1.6"
      />
      <path
        d={`M42 67q8 ${mouth} 16 0`}
        fill="none"
        stroke="#6a2f2a"
        strokeWidth="2.3"
        strokeLinecap="round"
      />
      {style === 0 && (
        <path
          d={`M${50 - wide - 1} 46q-2-34 ${wide + 1}-35t${wide + 1} 35q-5-20-${wide + 1}-21t-${wide + 1} 21z`}
          fill={hair}
        />
      )}
      {style === 1 && (
        <path
          d={`M${50 - wide} 42q3-26 ${wide + 6}-28 ${wide - 6} 2 ${wide - 6} 22-12-10-22-9-9 4-${wide - 2} 15z`}
          fill={hair}
        />
      )}
      {style === 3 && (
        <path
          d={`M${50 - wide - 2} 44q2-32 ${wide + 2}-33t${wide + 2} 33q-10-18-${wide + 2}-18t-${wide + 2} 18z`}
          fill={hair}
        />
      )}
      {style === 4 && <path d="M46 8h8q5 10 2 20H44q-3-10 2-20z" fill={hair} />}
      {scar && <path d="M60 38l5 20" stroke="#a04a40" strokeWidth="1.8" />}
      {glass && (
        <g fill="none" stroke="#c9d6df" strokeWidth="1.8">
          <circle cx={50 - gap} cy="48" r="6.4" />
          <circle cx={50 + gap} cy="48" r="6.4" />
          <path d={`M${50 - gap + 6.4} 47h${gap * 2 - 12.8}`} />
        </g>
      )}
    </svg>
  )
}
