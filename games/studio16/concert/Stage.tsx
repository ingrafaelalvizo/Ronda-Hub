import { useEffect, useRef } from 'react'
import { sprites } from '../Room'
import { colors } from './chart'
import { spotlight, type Show } from './show'

export type Pulse = { role: number; pitch: number; until: number }
type Props = {
  show: Show
  now: number
  reduced: boolean
  interval: number
  notes: Pulse[]
  cheering: boolean
}

export default function Stage(props: Props) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const performers = useRef<HTMLCanvasElement>(null)
  const frame = useRef(-1)
  useEffect(() => {
    const c = canvas.current?.getContext('2d'),
      overlay = performers.current?.getContext('2d')
    if (!c || !overlay) return
    const { now, reduced, show: s, interval, notes, cheering } = props
    const time = Math.floor(now / 74)
    if (frame.current === time) return
    frame.current = time
    const t = reduced ? 0 : time * 0.074
    const phase = reduced ? 0 : Math.floor((now - s.start) / interval)
    const solo = spotlight(s, now)
    const soloist = s.players.find((m) => m.id === solo?.id)
    function box(x: number, y: number, w: number, h: number, color: string) {
      c!.fillStyle = color
      c!.fillRect(Math.round(x), Math.round(y), w, h)
    }
    const navy = '#170d2b',
      black = '#0d081e',
      iris = '#452363'
    const sky = c.createLinearGradient(0, 0, 0, 135)
    sky.addColorStop(0, black)
    sky.addColorStop(0.6, '#552865')
    sky.addColorStop(1, '#ef6285')
    c.fillStyle = sky
    c.fillRect(0, 0, 600, 192)
    for (let i = 0; i < 120; i++) box((i * 151) % 600, (i * i * 13) % 103, 1, 1, '#ffc28c99')
    // The distant skyline sits behind the stage rig.
    for (let j = 0; j < 2; j++)
      for (let i = 0; i < 38; i++) {
        const x = i * 17 - j * 6,
          top = 62 + ((i * i * 13 + i * j + 2 * i) % 39) + 23 * j
        box(x, top, 16, 139 - top, j ? navy : '#382357')
        if (i % 6 === 2) box(x + 5, top - 10, 1, 12, iris)
        for (let n = 0; n < 8; n++)
          if ((i + n * j) % 5 !== 1)
            box(x + 2 + 4 * (n % 3), top + 4 + 5 * Math.floor(n / 3), 2, 2, i % 2 ? '#ff946c8e' : '#c69bff5c')
      }
    box(0, 127, 600, 56, navy)
    for (let i = 0; i < 6; i++) box(0, 127 + i * i * 2, 600, 1, '#c775c922')
    for (let i = 0; i < 11; i++) {
      c.strokeStyle = '#96468742'
      c.beginPath()
      c.moveTo(i * 60, 128)
      c.lineTo(i * 100 - 200, 176)
      c.stroke()
    }
    for (const x of [47, 549]) {
      box(x - 3, 0, 11, 131, black)
      for (let i = 0; i < 14; i++) box(x - 2, 10 * i, 9, 3, iris)
      for (let i = 0; i < 125; i++) box(x - 2 + Math.abs(5 - (i % 10)), i, 2, 2, '#783e90')
    }
    box(0, 5, 600, 9, black)
    box(0, 7, 600, 2, iris)
    box(0, 169, 600, 6, '#c65893')
    box(0, 170, 600, 2, '#ffc398')
    box(0, 175, 600, 17, black)

    const xs = [90, 168, 234, 312, 408, 492]
    for (const [i, x] of xs.entries()) {
      const active = notes.some((n) => n.role === i)
      const spot = soloist?.role === i
      const hue = colors[i]
      const rig = x + (i < 3 ? -1 : 1) * (i === 2 || i === 3 ? 68 : 20)
      const target = x + (spot ? 0 : (soloist ? 80 : 27) * Math.sin(i + 1.3 * t))
      const beam = c.createLinearGradient(0, 19, 0, 158)
      beam.addColorStop(0, hue + (spot ? 'fa' : 'b4'))
      beam.addColorStop(1, hue + (spot ? '88' : active ? '77' : '18'))
      c.save()
      c.globalCompositeOperation = 'screen'
      c.fillStyle = beam
      c.beginPath()
      c.moveTo(rig - 6, 19)
      c.lineTo(rig + 6, 19)
      c.lineTo(target + 39, 156)
      c.lineTo(target - 39, 156)
      c.fill()
      c.fillStyle = hue + (spot ? 'ba' : '35')
      c.beginPath()
      c.ellipse(target, 155, 39, 5, 0, 0, Math.PI * 2)
      c.fill()
      c.restore()
      box(rig - 9, 11, 18, 10, black)
      box(rig - 7, 17, 14, 4, hue)
      if (active || spot) box(rig - 4, 18, 8, 3, '#fffaec')
      for (let b = 0; b < 9; b++) {
        const height = 3 + Math.floor(((active ? 26 : 6) * (1 + Math.sin(6 * t + 3 * b + i))) / 2)
        box(x - 25 + 6 * b, 125 - height, 4, height, hue + '4d')
      }
    }
    for (const x of [6, 557]) {
      box(x, 78, 37, 69, black)
      box(x + 3, 81, 31, 63, iris)
      for (let i = 0; i < 2; i++)
        for (const [j, r] of [14, 11, 7, 4].entries()) {
          c.fillStyle = [navy, black, '#35204f', cheering ? '#ec72ab' : '#715286'][j]
          c.beginPath()
          c.arc(x + 18, 97 + 31 * i, r, 0, Math.PI * 2)
          c.fill()
        }
    }
    box(213, 19, 174, 53, black)
    box(217, 23, 166, 45, '#db548e')
    box(219, 25, 162, 41, '#270f3d')
    for (let i = 0; i < 10; i++) box(221, 26 + 4 * i, 158, 1, '#501f55')
    c.textAlign = 'center'
    c.font = '900 24px monospace'
    c.fillStyle = '#ee6786'
    c.fillText('STUDIO 16', 300, 52)
    c.fillStyle = '#fff2bd'
    c.fillText('STUDIO 16', 300, 50)
    for (const x of [224, 357])
      for (let i = 0; i < 5; i++) box(x + 4 * i, 50 - ((7 * i) % 15), 2, 6 + ((7 * i) % 15), '#faae66')
    for (let i = 0; i < 17; i++) box(222 + 9.5 * i, 59, 6, 2, (i + phase) % 3 === 0 ? '#ffc284' : '#fc799c')
    sprites(
      overlay,
      {
        artists: s.players.map((m) => ({ track: m.role, avatar: m.avatar % 8, name: m.name })),
        track: -1,
        choose: () => {},
        notes: notes.map((n) => ({ track: n.role, pitch: n.pitch })),
        level: 0,
        saved: false,
      },
      phase % 2 ? 1 : -1,
    )
    c.drawImage(overlay.canvas, 0, -3)
    // Two rows of fans with glow sticks. A cheer raises the whole crowd.
    for (let j = 0; j < 2; j++)
      for (let i = 0; i < 46; i++) {
        const x = i * 14 - 10 * j,
          y = 174 + 10 * j + Math.floor(Math.sin(i * 19 + t * 6) * 3) - (cheering ? 5 : 0)
        const color = j ? black : '#331747'
        box(x, y, 10, 10, color)
        box(x + 2, y - 2, 6, 2, color)
        box(x - 3, y + 8, 16, 15, color)
        if (i % 4 === j || cheering) {
          const arm = cheering ? 13 : 7
          box(x + 9, y - arm + 4, 3, 10 + arm, color)
          box(x + 9, y - arm - 3, 2, 7, colors[(j + i) % 6])
        }
      }
  }, [props])
  return (
    <div className="lc-stage" aria-label="Live stage">
      <canvas ref={canvas} width={600} height={192} />
      <canvas hidden ref={performers} width={600} height={200} />
    </div>
  )
}
