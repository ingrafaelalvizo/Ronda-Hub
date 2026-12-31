// Friends on little webcams. Their faces show what is really happening to them.
import { useEffect, useRef } from 'react'
import { Px } from '../common/pixel'
export type Mood = 'idle' | 'work' | 'clash' | 'cheer' | 'slam' | 'scared' | 'grin' | 'smug' | 'stuck'
const faces = [
  ['#b6a3ff', '#232237', '#ffdc62'],
  ['#ffd187', '#ed763b', '#301a25'],
  ['#90d6ff', '#f4f5ff', '#19233e'],
  ['#ff9fba', '#622c56', '#ffd982'],
  ['#9adcca', '#16504e', '#e6ff86'],
  ['#e1ef7b', '#748f45', '#151c29'],
  ['#ffa888', '#ffe7c6', '#30262d'],
  ['#a7aaf9', '#4652cf', '#ffe6ee'],
]
const mix = (a: string, b: string, k: number) => {
  const p = (s: string, i: number) => parseInt(s.slice(1 + i * 2, 3 + i * 2), 16)
  return (
    '#' +
    [0, 1, 2]
      .map((i) =>
        Math.round(p(a, i) * (1 - k) + p(b, i) * k)
          .toString(16)
          .padStart(2, '0'),
      )
      .join('')
  )
}
// One frame of a person at a desk, 64 by 44 pixels.
export function drawFace(px: Px, avatar: number, mood: Mood, t: number, light: string, away = false) {
  const [bg, body, eye] = faces[avatar % 8],
    back = mix(bg, '#1a1233', 0.62),
    shade = mix(body, '#0c0818', 0.35),
    rim = mix(body, light, 0.55)
  const fast = mood === 'work' || mood === 'clash',
    beat = Math.floor(t * (mood === 'clash' ? 11 : 8))
  let y = 0,
    x = 0,
    lean = 0
  if (mood === 'idle') y = Math.round(Math.sin(t * 1.7 + avatar) * 0.6)
  if (fast) y = beat % 4 === 0 ? 1 : 0
  if (mood === 'clash') lean = 2
  if (mood === 'cheer') y = -Math.round(Math.abs(Math.sin(t * 9)) * 6)
  if (mood === 'slam') y = Math.round(Math.max(0, Math.sin(t * 12)) * 4) - 2
  if (mood === 'scared') x = beat % 2 ? 1 : -1
  if (mood === 'grin' || mood === 'smug') y = Math.round(Math.sin(t * 6))
  px.box(0, 0, 64, 44, back)
  // Shelf, poster and the glow of their own screen.
  px.box(4, 5, 13, 10, mix(back, '#ffffff', 0.08)).box(6, 7, 9, 6, mix(back, light, 0.35))
  px.box(46, 12, 16, 1, mix(back, '#000000', 0.4))
    .box(48, 7, 2, 5, mix(bg, '#000000', 0.3))
    .box(51, 6, 2, 6, light)
    .box(54, 8, 3, 4, mix(bg, '#ffffff', 0.2))
  px.dither(0, 26, 64, 18, mix(back, light, 0.4), 1)
  const cx = 32 + x,
    top = 11 + y + lean
  const ear = avatar % 3
  if (ear === 0)
    for (const s of [-1, 1])
      for (let i = 0; i < 6; i++)
        px.box(
          cx + s * 9 - (s > 0 ? 0 : 6 - i) + (s > 0 ? 0 : 0),
          top - 5 + i,
          6 - (5 - i),
          1,
          i > 2 ? body : rim,
        )
  if (ear === 1)
    for (const s of [-1, 1]) px.oval(cx + s * 9, top - 1, 4, 4, body).oval(cx + s * 9, top - 1, 2, 2, shade)
  if (ear === 2)
    for (const s of [-1, 1]) {
      const flop = mood === 'scared' || mood === 'stuck' ? 3 : 0
      px.box(cx + s * 6 - 2, top - 9 + flop, 5, 11 - flop, body).box(
        cx + s * 6 - 1,
        top - 7 + flop,
        2,
        7 - flop,
        mix(body, bg, 0.6),
      )
    }
  // Shoulders and head.
  px.oval(cx, 46 + y * 0.5, 19, 12, shade).oval(cx, 46 + y * 0.5, 17, 10, body)
  px.oval(cx, top + 10, 14, 12, body)
  px.box(cx - 13, top + 6, 1, 9, rim).box(cx + 13, top + 6, 1, 9, shade)
  px.oval(cx, top - 1, 6, 1, rim)
  if (avatar % 2 === 0) px.box(cx - 11, top + 14, 3, 2, bg).box(cx + 9, top + 14, 3, 2, bg)
  const ey = top + 8 + (fast ? 1 : 0),
    blink = !fast && Math.sin(t * 1.3 + avatar * 2) > 0.985
  const look = mood === 'idle' ? Math.round(Math.sin(t * 0.6 + avatar)) : 0
  for (const s of [-1, 1]) {
    const ex = cx + s * 6 - 1 + look
    if (away || blink) px.box(ex - 1, ey + 2, 4, 1, eye)
    else if (mood === 'grin' || mood === 'cheer')
      px.box(ex - 1, ey + 1, 1, 2, eye)
        .box(ex, ey, 2, 1, eye)
        .box(ex + 2, ey + 1, 1, 2, eye)
    else if (mood === 'slam' || mood === 'stuck')
      px.box(ex - 1, ey + (s > 0 ? 2 : 0), 2, 1, eye)
        .box(ex, ey + 1, 2, 1, eye)
        .box(ex + 1, ey + (s > 0 ? 0 : 2), 2, 1, eye)
    else if (mood === 'scared') px.oval(ex, ey + 1, 2, 3, '#ffffff').box(ex, ey + 1, 1, 2, '#1a1233')
    else if (mood === 'smug') px.box(ex - 1, ey + 1, 4, 2, eye).box(ex - 1, ey, 4, 1, shade)
    else px.box(ex, ey, 2, 4, eye)
    if (mood === 'clash' && !blink)
      px.line(ex - 1, ey - 3 + (s > 0 ? 1 : 0), ex + 2, ey - 3 + (s > 0 ? 0 : 1), shade)
  }
  const my = top + 15
  if (mood === 'cheer' || mood === 'grin')
    px.box(cx - 3, my, 7, 1, shade).box(cx - 2, my + 1, 5, mood === 'cheer' ? 3 : 1, '#ff6b81')
  else if (mood === 'slam') px.box(cx - 3, my, 7, 3, shade).box(cx - 2, my, 5, 1, '#ffffff')
  else if (mood === 'scared') px.oval(cx, my + 1, 1, 2, shade)
  else if (mood === 'stuck')
    px.box(cx - 3, my + (beat % 2), 2, 1, shade)
      .box(cx - 1, my + 1 - (beat % 2), 2, 1, shade)
      .box(cx + 1, my + (beat % 2), 2, 1, shade)
  else if (mood === 'smug') px.box(cx - 2, my + 1, 4, 1, shade).box(cx + 2, my, 2, 1, shade)
  else px.box(cx - 1, my, 3, 1, shade)
  // Hands: typing, raised or slamming.
  if (mood === 'cheer')
    for (const s of [-1, 1])
      px.oval(cx + s * 21, 14 + y + ((s * beat) % 2), 4, 4, body).box(cx + s * 20 - 1, 18 + y, 4, 16, shade)
  else {
    px.box(0, 38, 64, 6, mix('#4a2830', '#1a1233', 0.4)).box(0, 38, 64, 1, mix('#cb8b5c', light, 0.4))
    px.box(cx - 13, 38 + (mood === 'slam' && y > 0 ? 1 : 0), 27, 4, '#2a2346')
    for (let i = 0; i < 8; i++)
      px.box(cx - 12 + i * 3, 39, 2, 1, fast && (beat * 5 + i * 3) % 7 === 0 ? light : '#57487b')
    for (const s of [-1, 1]) {
      const up = fast ? ((beat + (s > 0 ? 1 : 0)) % 2) * 2 : mood === 'slam' ? (y > 0 ? 0 : 6) : 0
      px.oval(cx + s * (mood === 'slam' ? 16 : 8), 38 - up, 4, 3, body).oval(
        cx + s * (mood === 'slam' ? 16 : 8),
        37 - up,
        3,
        1,
        rim,
      )
    }
  }
  if (mood === 'stuck' || mood === 'scared' || mood === 'clash') {
    const f = (t * 1.4) % 1
    px.box(cx + 15, top + 4 + f * 14, 2, 3, '#a8e8ff')
    if (mood !== 'clash') px.box(cx - 17, top + 2 + ((f + 0.5) % 1) * 14, 2, 3, '#a8e8ff')
  }
}
export function Face({
  avatar,
  mood,
  color,
  away,
  className = '',
}: {
  avatar: number
  mood: () => Mood
  color: string
  away?: boolean
  className?: string
}) {
  const ref = useRef<HTMLCanvasElement>(null),
    latest = useRef({ avatar, mood, color, away })
  latest.current = { avatar, mood, color, away }
  useEffect(() => {
    const g = ref.current!.getContext('2d')!,
      px = new Px(g)
    let last = 0,
      id = requestAnimationFrame(function loop(now) {
        id = requestAnimationFrame(loop)
        if (now - last < 62) return
        last = now
        const l = latest.current
        drawFace(px, l.avatar, l.mood(), now / 1000, l.color, l.away)
      })
    return () => cancelAnimationFrame(id)
  }, [])
  return <canvas ref={ref} width={64} height={44} className={'hk-face ' + className} />
}
