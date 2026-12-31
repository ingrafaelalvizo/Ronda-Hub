import { useEffect, useRef } from 'react'
import { multipliers, stepMs, rows, type Drop, type Player } from './rules'
import type { Sound } from '../common/audio'

const width = 832,
  height = 641,
  space = 61,
  pitch = 47,
  top = 109
const xAt = (row: number, j: number) => width / 2 + (j - 1 - row / 2) * space
const yAt = (row: number) => top + row * pitch
const shades = ['#ff4574', '#ff6461', '#ff913b', '#ffd254', '#63e2ce', '#42bef5', '#6e85ff']
const colors = ['#ffce56', '#66faff', '#ff72cb', '#a196ff', '#95ff6e', '#ffa47c']
function circle(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, c: string | CanvasGradient) {
  ctx.beginPath()
  ctx.arc(x, y, r, 0, Math.PI * 2)
  ctx.fillStyle = c
  ctx.fill()
}
function marble(ctx: CanvasRenderingContext2D, x: number, y: number, c: string, r: number) {
  const g = ctx.createRadialGradient(x - r * 0.38, y - r * 0.48, 0, x, y, r)
  g.addColorStop(0, 'white')
  g.addColorStop(0.4, c)
  g.addColorStop(0.87, c)
  g.addColorStop(1, '#ffffff')
  ctx.shadowColor = c
  ctx.shadowBlur = 17
  circle(ctx, x, y, r, g)
  ctx.shadowBlur = 0
}
function board(wild: boolean, lane: number) {
  const bg = document.createElement('canvas')
  bg.width = width * 2
  bg.height = height * 2
  const ctx = bg.getContext('2d')!
  ctx.scale(2, 2)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  for (const side of [-1, 1]) {
    ctx.save()
    ctx.translate(width / 2, 0)
    ctx.scale(side, 1)
    ctx.lineJoin = 'round'
    ctx.beginPath()
    ctx.moveTo(38, 71)
    ctx.lineTo(85, 71)
    ctx.lineTo(401, 560)
    ctx.lineTo(401, 585)
    for (const [size, color] of [
      [17, '#180e42'],
      [12, '#7038a5'],
      [7, '#f061cc'],
      [2, '#ffeaff'],
    ] as const) {
      ctx.strokeStyle = color
      ctx.lineWidth = size
      ctx.stroke()
    }
    for (let j = 0; j < 17; j++) {
      const y = 105 + 27 * j,
        x = 124 + 27 * j * 0.646
      circle(ctx, x, y, 6, '#562980')
      circle(ctx, x, y, 3.5, j % 2 ? '#ffbc56' : '#fc77cc')
    }
    ctx.restore()
  }
  for (let r = 0; r < rows; r++) {
    for (let j = 0; j < 3 + r; j++) {
      const x = xAt(r, j),
        y = yAt(r)
      circle(ctx, x, y + 3, 9, '#0e143d')
      circle(ctx, x, y, 8, '#7768e9')
      circle(ctx, x, y, 6, '#d5ebff')
      circle(ctx, x - 1, y - 2, 3, '#fff')
    }
  }
  for (let i = 0; i < 3; i++) {
    const x = xAt(0, i)
    const c = i === lane ? '#ffda6c' : '#7965cd'
    ctx.beginPath()
    ctx.roundRect(x - 25, 13, 50, 55, 14)
    ctx.fillStyle = '#100c35'
    ctx.fill()
    ctx.lineWidth = 3
    ctx.strokeStyle = c
    ctx.stroke()
    marble(ctx, x, 39, c, i === lane ? 14 : 8)
  }
  multipliers(wild).forEach((m, i) => {
    const x = xAt(rows, i),
      c = shades[Math.min(i, 12 - i)]
    ctx.fillStyle = c
    ctx.shadowColor = c
    ctx.shadowBlur = 10
    ctx.beginPath()
    ctx.roundRect(x - 28.5, 580, 57, 48, 10)
    ctx.fill()
    ctx.shadowBlur = 0
    ctx.fillStyle = '#ffffff60'
    ctx.fillRect(x - 23, 583, 46, 3)
    ctx.fillStyle = '#100a31'
    ctx.font = '800 20px "Outfit Variable", sans-serif'
    ctx.fillText(m + '×', x, 604)
  })
  return bg
}

export function point(b: Drop, t: number) {
  const k = Math.min(rows, Math.floor(t)),
    f = t - k
  if (!k) return { x: xAt(0, b.path[0]), y: 39 + 52 * f * f }
  const x = xAt(k - 1, b.path[k - 1]),
    y = yAt(k - 1) - 18
  return {
    x: x + (xAt(k, b.path[k]) - x) * f,
    y: y + pitch * f - (k === rows ? 48 : 88) * f * (1 - f) + (k === rows ? 40 * f * f : 0),
  }
}
type Props = {
  players: Player[]
  me: Player
  wild: boolean
  lane: number
  choose: (n: number) => void
  now: () => number
  sound: Sound
  still: boolean
}
export default function Board(props: Props) {
  const ref = useRef<HTMLCanvasElement>(null)
  const latest = useRef(props)
  latest.current = props
  useEffect(() => {
    const canvas = ref.current!,
      ctx = canvas.getContext('2d')!
    canvas.width = width * 2
    canvas.height = height * 2
    ctx.scale(2, 2)
    let frame = 0,
      last = '',
      art: HTMLCanvasElement,
      dirty = true,
      seen = 0
    const hits = new Map<number, number>()
    function draw() {
      const { players, me, lane, wild, now, sound, still } = latest.current
      const time = now()
      const key = lane + '/' + wild
      if (last !== key) {
        art = board(wild, lane)
        last = key
        dirty = true
      }
      const moving =
        players.some((p) => p.active.length) || me.recent.some((b) => time - b.start < stepMs * 11 + 650)
      if (moving || dirty) {
        const firstActive = me.active[0]?.number ?? me.sent + 1
        for (const id of hits.keys()) if (id < firstActive) hits.delete(id)
        ctx.clearRect(0, 0, width, height)
        ctx.drawImage(art, 0, 0, width, height)
        for (const [seat, p] of players.entries()) {
          const local = p === me
          ctx.globalAlpha = local ? 1 : 0.42
          const hue = local ? colors[0] : colors[1 + (seat % (colors.length - 1))]
          for (const b of p.active) {
            const t = Math.min(rows + 1 - 0.001, (time - b.start) / stepMs)
            if (t < 0) continue
            const { x, y } = point(b, t)
            if (t >= 1) {
              const row = Math.floor(t) - 1,
                px = xAt(row, b.path[row]),
                py = yAt(row)
              if (local && hits.get(b.number) !== row) {
                hits.set(b.number, row)
                sound.play('tap', { gain: 0.6, rate: 1.32 + row * 0.11, pan: (x - width / 2) / 450 })
              }
              if (!still) circle(ctx, px, py, 8 + 11 * (1 - (t % 1)), hue + '66')
            }
            if (!still)
              for (let i = 1; i <= 6; i++) {
                if (t < i * 0.05) break
                const tail = point(b, t - i * 0.05)
                circle(ctx, tail.x, tail.y, 10 - i, hue + '44')
              }
            marble(ctx, x, y, hue, local ? 11 : 8)
          }
          ctx.globalAlpha = 1
        }
        for (const b of me.recent) {
          const age = time - b.start - stepMs * 11
          if (b.number > seen) {
            seen = b.number
            sound.play(Math.abs(b.slot - 6) >= 2 ? 'coin' : 'plop', { gain: 0.7 })
          }
          if (age < 0 || age >= 650) continue
          const x = xAt(rows, b.slot)
          ctx.strokeStyle = '#fff'
          ctx.lineWidth = 3
          ctx.beginPath()
          ctx.roundRect(x - 28, 580, 56, 48, 10)
          ctx.stroke()
          if (!still) {
            ctx.globalAlpha = 1 - age / 650
            for (let i = 0; i < 10; i++)
              circle(
                ctx,
                x + Math.cos(i * 5) * age * 0.12,
                580 - age * 0.21 + age * age * 0.00025 + Math.sin(i * 5) * age * 0.08,
                4,
                colors[i % 6],
              )
            ctx.globalAlpha = 1
          }
        }
        dirty = !!moving
      }
      frame = requestAnimationFrame(draw)
    }
    draw()
    return () => cancelAnimationFrame(frame)
  }, [])
  return (
    <canvas
      ref={ref}
      className="pl-board"
      aria-label="Plinko board. Tap a chute to aim."
      onClick={(e) => {
        const r = e.currentTarget.getBoundingClientRect(),
          x = ((e.clientX - r.left) * width) / r.width
        props.choose(x < width / 2 - space / 2 ? 0 : x > width / 2 + space / 2 ? 2 : 1)
      }}
    />
  )
}
