import { useEffect, useRef } from 'react'
import { COLORS, TRACKS } from './shared'
import './room.css'

type Props = {
  track: number
  choose: (index: number) => void
  artists: { name: string; avatar: number; track: number }[]
  notes: { track: number; pitch: number }[]
  level: number
  saved: boolean
}
const xs = [15, 28, 39, 52, 68, 82, 4.5, 94]
const ink = '#190f2c',
  plum = '#493058',
  gold = '#ffbc57',
  metal = '#937fa1',
  glint = '#ffe3aa'
export function sprites(c: CanvasRenderingContext2D, props: Props, beat: number) {
  function box(x: number, y: number, w: number, h: number, color: string) {
    c.fillStyle = color
    c.fillRect(Math.round(x), Math.round(y), w, h)
  }
  function oval(x: number, y: number, w: number, h: number, color: string) {
    for (let i = -h; i <= h; i++) {
      const r = Math.round(w * Math.sqrt(1 - (i * i) / (h * h)))
      box(x - r, y + i, 2 * r + 1, 1, color)
    }
  }
  function rod(x: number, y: number, x2: number, y2: number, a: string, t = 1) {
    const n = Math.max(Math.abs(x2 - x), Math.abs(y2 - y), 1)
    for (let j = 0; j <= n; j++) box(x + ((x2 - x) * j) / n, y + ((y2 - y) * j) / n, t, t, a)
  }
  function stand(x: number, y: number) {
    box(x - 1, y, 3, -y, ink)
    box(x, y, 1, -y, metal)
    for (const l of [-1, 1]) {
      rod(x, -4, x + l * 8, 0, ink, 2)
      rod(x, -4, x + l * 7, -1, metal)
    }
  }
  function person(index: number, f: number, pulse: boolean) {
    const cloth = ['#f49a35', '#8fcfdf', '#eb6856', '#f6cf73', '#73c992', '#c979de', '#517ee7', '#dc8caa'][
      index
    ]
    const skin = ['#ee9d65', '#bd724e', '#ffba84', '#ac5e43'][index % 4]
    const hair = ['#271635', '#6b353a', '#45203e', '#29182d'][index % 4]
    for (const x of [-9, 2]) {
      box(x, -19, 8, 19, ink)
      box(x + 1, -16, 4, 12, plum)
      box(x - 1, -3, 10, 4, ink)
      box(x, -2, 8, 2, glint)
    }
    c.save()
    c.translate(f, pulse ? 2 : 0)
    oval(0, -23, 13, 13, ink)
    box(-11, -27, 22, 12, cloth)
    oval(0, -28, 11, 6, cloth)
    box(-10, -18, 20, 3, '#a34246')
    for (const x of [-3, 2]) box(x, -30, 1, 8, glint)
    oval(0, -42, 13, 12, ink)
    oval(0, -42, 12, 11, hair)
    oval(1, -39, 9, 8, skin)
    for (const x of [-3, 5]) {
      box(x, -41, 2, 4, ink)
      box(x, -41, 1, 1, glint)
    }
    box(0, -35, 3, 1, '#7a3245')
    for (let j = 0; j < 5; j++) {
      const x = -10 + j * 4
      box(x, -49 - Math.abs((index + j) % 3), 5, 7 + ((j * 3 + index) % 5), hair)
      box(x, -50, 3, 1, '#8a415d')
    }
    rod(-12, -44, -9, -52, ink, 3)
    rod(8, -52, 11, -44, ink, 3)
    box(-8, -54, 17, 3, ink)
    box(-7, -54, 15, 1, glint)
    for (const x of [-14, 10]) {
      box(x, -44, 6, 10, ink)
      box(x + 1, -43, 4, 8, cloth)
      box(x + 1, -42, 1, 5, glint)
    }
    c.restore()
  }
  c.clearRect(0, 0, 600, 200)
  if (props.saved) {
    c.save()
    c.globalCompositeOperation = 'source-over'
    for (const x of [120, 354]) {
      const sun = c.createLinearGradient(0, 32, 0, 99)
      sun.addColorStop(0, '#ff96bb00')
      sun.addColorStop(1, '#ffdc7b88')
      c.fillStyle = sun
      c.fillRect(x, 32, 130, 72)
      for (let i = 0; i < 6; i++) box(x + 22 * i, 36, 1, 68, '#2c123589')
    }
    c.restore()
  }
  for (const [index, x] of xs.entries()) {
    const ys = index === 3 || index === 0 || index === 4 ? 164 : 155
    const notes = props.notes.filter((n) => n.track === index),
      active = notes.length > 0
    const people = props.artists.filter((a) => a.track === index)
    const tone = COLORS[index]
    c.save()
    c.translate(Math.round(x * 6), ys)
    oval(0, 1, index === 0 || index === 3 || index === 4 ? 38 : 27, 4, '#160b27aa')
    if (index === 0 || index === 4 || index === 5) {
      const k = index === 0 ? -1 : 1
      for (let i = 0; i < 35; i++) box(k * (18 + i), i < 12 ? -17 + i * 1.5 : Math.sin(i / 4) * 2, 2, 2, ink)
    }
    for (const [p, a] of people.entries()) {
      c.save()
      c.translate((p - (people.length - 1) / 2) * 19, 0)
      person(a.avatar, active ? beat : 0, active)
      c.restore()
    }
    if (index === 0 || index === 4 || index === 5) {
      const w = index === 0 ? 36 : index === 5 ? 23 : 31
      for (const k of [-1, 1]) {
        rod(-k * (w - 6), -19, k * (w - 6), 0, ink, 3)
        rod(-k * (w - 6), -18, k * (w - 6), 0, metal)
        box(k * (w - 7) - 5, 0, 12, 2, ink)
      }
      box(-w - 1, -28, w * 2 + 2, 15, ink)
      const wood = index === 0 ? '#af5135' : plum
      box(-w, -27, w * 2, 11, wood)
      box(-w, -27, w * 2, 1, tone)
      if (index === 5) {
        for (let j = 0; j < 12; j++)
          box(
            -20 + (j % 6) * 7,
            -25 + Math.floor(j / 6) * 5,
            6,
            4,
            notes.some((n) => n.pitch % 12 === j) ? '#fff' : COLORS[j % 5],
          )
      } else {
        box(-w + 3, -25, 2 * w - 6, 3, ink)
        for (let j = 0; j < 8; j++) box(-w + 6 + j * 3, -24, 2, 1, j % 2 ? gold : metal)
        box(w - 18, -25, 11, 3, tone)
        for (let j = 0; j < Math.floor((2 * w - 6) / 3); j++) {
          const key = -w + 3 + j * 3
          const down = notes.some((n) => n.pitch % 12 === [0, 2, 4, 5, 7, 9, 11][j % 7])
          box(key, -21 + (down ? 2 : 0), 3, 6, ink)
          box(key, -21 + (down ? 2 : 0), 2, 5, down ? tone : glint)
          if (![2, 6].includes(j % 7)) box(key + 2, -21, 2, 3, ink)
        }
      }
      for (const j of [-w, w - 2]) {
        box(j, -27, 2, 13, wood)
        box(j, -26, 1, 11, gold)
      }
    } else if (index === 1 || index === 2) {
      const d = active ? beat : 0
      if (!people.length) stand(1, -21)
      c.save()
      c.translate(-7, -15 + d)
      for (const [x, y, r] of [
        [0, 0, 11],
        [9, -7, 7],
        [1, -8, 6],
      ]) {
        oval(x, y, r, r, ink)
        oval(x, y, r - 1, r - 1, index === 1 ? '#268d88' : '#e6534a')
        oval(x, y, r - 3, r - 3, tone)
      }
      oval(3, -3, 5, 6, glint)
      box(-3, -5, 3, 7, ink)
      const end = index === 1 ? 33 : 30
      rod(5, -6, end, -29, ink, 5)
      rod(6, -5, end, -28, '#8f5845', 3)
      rod(2, -2, end + 3, -29, active ? '#fff' : glint)
      for (let i = 1; i <= 4; i++) box(end - 5 + i * 2, -25 - i * 2, 4, 3, gold)
      if (people.length) {
        oval(17, -13 + d, 3, 3, '#f8ac7b')
        oval(1, -4 - d, 3, 2, '#f8ac7b')
      }
      c.restore()
    } else if (index === 3) {
      for (const j of [-1, 1]) {
        const hit = notes.some((n) => n.pitch % 2 === (j + 1) / 2)
        stand(j * 27, -35)
        oval(j * 27, -33, 13, 3, ink)
        oval(j * 27, -34 + (hit ? 2 : 0), 13, 2, gold)
        oval(j * 27, -35, 7, 1, glint)
        if (people.length) rod(j * 7, -22, j * 20, hit ? -20 : -36, glint, 2)
        box(j * 16 - 11, -21, 22, 14, ink)
        box(j * 16 - 10, -20, 20, 10, '#ba4340')
        box(j * 16 - 8, -19, 3, 8, '#fe8a52')
        oval(j * 16, -21 + (hit ? 2 : 0), 10, 2, glint)
      }
      oval(0, -11, 14, 14, ink)
      oval(0, -11, 13, 13, metal)
      oval(0, -11, 11, 11, ink)
      oval(0, -11, active ? 6 : 5, active ? 6 : 5, plum)
      box(-2, -13, 5, 4, gold)
    } else {
      stand(0, -29)
      rod(0, -27, 9, -35, ink, 3)
      rod(0, -27, 10, -35, metal)
      oval(10, -36, 4, 7, ink)
      oval(10, -37, 3, 5, metal)
      for (const i of [-40, -38, -36, -34]) box(8, i, 5, 1, glint)
      box(8, -30, 5, 2, active ? tone : plum)
    }
    if (people.length && (index === 0 || index === 4 || index === 5))
      for (const j of [-1, 1]) oval(j * 10, -22 + (active ? beat + j : 0), 4, 2, '#f8ac7b')
    c.restore()
  }
  if (props.level > 0.02)
    for (const x of [270, 332]) {
      const r = Math.min(5, Math.round(props.level * 7))
      oval(x, 98, 3 + r, 3 + r, '#20112b')
      oval(x, 98, 2 + r, 2 + r, gold)
      oval(x, 98, 1 + r, 1 + r, ink)
    }
}

export default function Room(props: Props) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const current = useRef(props)
  current.current = props
  useEffect(() => {
    const ctx = canvas.current!.getContext('2d')!
    let last: Props | undefined,
      frame = 0
    function update() {
      const next = current.current
      if (last === next && !next.notes.length) return
      sprites(ctx, next, frame++ % 2 ? 1 : -1)
      last = next
    }
    update()
    const handle = setInterval(update, 80)
    return () => clearInterval(handle)
  }, [])
  return (
    <div className="loft" style={{ backgroundImage: 'url(/studio16/loft.webp)' }}>
      <canvas width={600} height={200} ref={canvas} aria-hidden="true" />
      {xs.map((x, i) => {
        const occupants = props.artists.filter((a) => a.track === i)
        return (
          <button
            type="button"
            key={i}
            className="station"
            style={{ left: x + '%', color: COLORS[i], width: (i === 0 || i === 3 || i === 4 ? 13 : 9) + '%' }}
            aria-label={'Station ' + TRACKS[i]}
            aria-pressed={props.track === i}
            onClick={() => props.choose(i)}
          >
            {!!occupants.length && (
              <span className="player-name">{occupants.map((a) => a.name).join(' + ')}</span>
            )}
            <span className="instrument">{TRACKS[i]}</span>
          </button>
        )
      })}
    </div>
  )
}
