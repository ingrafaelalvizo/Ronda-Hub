// Paint atlas of one car: roof view in the upper half, right and left sides below, plain swatches in the corner.
import { paints, type Car } from './car'

export const atlas = 1024
export const swatch = { base: 8, second: 24, metal: 40 }
const css = (c: number) => '#' + c.toString(16).padStart(6, '0')
const tone = (c: number, f: number) => {
  const ch = [16, 8, 0]
    .map((s) => (c >> s) & 255)
    .map((v) => Math.round(f > 0 ? v + (255 - v) * f : v * (1 + f)))
  return `rgb(${ch.join()})`
}
type G = CanvasRenderingContext2D
// One painter draws the same motif on the roof and both sides. x runs from tail (0) to nose (1024), y across.
export function drawPaint(g: G, car: Car) {
  const base = paints[car.paint],
    second = paints[car.second],
    a = css(base),
    b = css(second)
  g.setTransform(1, 0, 0, 1, 0, 0)
  g.fillStyle = a
  g.fillRect(0, 0, atlas, atlas)
  let seed = 9 + car.decal
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const region = (roof: boolean, draw: () => void, mirror = false, y = 0, h = 512) => {
    g.save()
    g.beginPath()
    g.rect(0, y, atlas, h)
    g.clip()
    if (mirror) {
      g.translate(atlas, y)
      g.scale(-1, 1)
    } else g.translate(0, y)
    draw()
    g.restore()
  }
  const all = (roof: () => void, side: () => void) => {
    region(true, roof, true, 0, 512)
    region(false, side, false, 512, 256)
    region(false, side, true, 768, 256)
  }
  const star = (x: number, y: number, r: number, t = 0) => {
    g.beginPath()
    for (let i = 0; i < 10; i++)
      g.lineTo(
        x + Math.cos(t + (i * Math.PI) / 5) * r * (i % 2 ? 0.45 : 1),
        y + Math.sin(t + (i * Math.PI) / 5) * r * (i % 2 ? 0.45 : 1),
      )
    g.fill()
  }
  g.fillStyle = b
  const n = car.decal
  if (n === 1)
    all(
      () => {
        g.fillRect(0, 190, atlas, 46)
        g.fillRect(0, 276, atlas, 46)
        g.fillRect(0, 178, atlas, 5)
        g.fillRect(0, 329, atlas, 5)
      },
      () => g.fillRect(120, 196, 800, 14),
    )
  else if (n === 2)
    all(
      () => {
        g.beginPath()
        g.moveTo(1024, 0)
        g.lineTo(760, 0)
        g.lineTo(640, 512)
        g.lineTo(1024, 512)
        g.fill()
      },
      () => {
        g.beginPath()
        g.moveTo(1024, 60)
        g.lineTo(420, 150)
        g.lineTo(80, 230)
        g.lineTo(1024, 256)
        g.fill()
        g.fillStyle = tone(base, 0.55)
        g.beginPath()
        g.moveTo(1024, 40)
        g.lineTo(420, 128)
        g.lineTo(200, 170)
        g.lineTo(430, 138)
        g.lineTo(1024, 54)
        g.fill()
        g.fillStyle = b
      },
    )
  else if (n === 3) {
    const flames = (mid: number, half: number) => {
      for (const [c, k] of [
        [b, 1],
        [tone(second, 0.45), 0.72],
        ['#fff3c4', 0.42],
      ] as const) {
        g.fillStyle = c
        for (let i = 0; i < 7; i++) {
          const y = mid + (i / 6 - 0.5) * 2 * half,
            long = (300 + ((i * 97) % 5) * 60) * k
          g.beginPath()
          g.moveTo(1030, y - half / 3.4)
          g.bezierCurveTo(
            900,
            y - (half / 3) * k,
            1000 - long * 0.7,
            y + 14,
            1000 - long,
            y - 26 * (i % 2 ? 1 : -1),
          )
          g.bezierCurveTo(1000 - long * 0.6, y + 30 * k, 900, y + (half / 3) * k, 1030, y + half / 3.4)
          g.fill()
        }
      }
    }
    all(
      () => flames(256, 240),
      () => flames(140, 110),
    )
  } else if (n === 4)
    all(
      () => {
        for (let x = 0; x < 6; x++)
          for (let y = 0; y < 8; y++) if ((x + y) % 2) g.fillRect(40 + x * 64, y * 64, 64, 64)
      },
      () => {
        for (let x = 0; x < 26; x++)
          for (let y = 0; y < 3; y++) if ((x + y) % 2) g.fillRect(x * 40, 150 + y * 30, 40, 30)
      },
    )
  else if (n === 6)
    all(
      () => blobs(60, 512),
      () => blobs(46, 256),
    )
  else if (n === 7)
    all(
      () => stripes(512),
      () => stripes(256),
    )
  else if (n === 8)
    all(
      () => {
        for (let i = 0; i < 34; i++) star(rand() * 1024, rand() * 512, 14 + rand() * 30, rand() * 6)
      },
      () => {
        for (let i = 0; i < 20; i++) star(rand() * 1024, rand() * 250, 12 + rand() * 24, rand() * 6)
      },
    )
  else if (n === 9)
    all(
      () => {
        g.fillRect(0, 0, 1024, 120)
        g.fillRect(0, 392, 1024, 120)
      },
      () => {
        g.beginPath()
        g.moveTo(0, 256)
        g.lineTo(0, 120)
        g.quadraticCurveTo(520, 176, 1024, 96)
        g.lineTo(1024, 256)
        g.fill()
        g.fillStyle = b
      },
    )
  function blobs(count: number, h: number) {
    for (let i = 0; i < count; i++) {
      const x = rand() ** 1.5 * 760,
        y = rand() * h,
        r = 8 + rand() * 46 * (1 - x / 1000)
      g.beginPath()
      g.ellipse(x, y, r * (1 + rand()), r * 0.7, rand() - 0.5, 0, 7)
      g.fill()
    }
  }
  function stripes(h: number) {
    for (let i = 0; i < 16; i++) {
      const x = i * 68 + rand() * 20
      g.beginPath()
      g.moveTo(x, 0)
      g.quadraticCurveTo(x + 46 - rand() * 80, h * 0.5, x + 10, h)
      g.lineTo(x + 26 + rand() * 14, h)
      g.quadraticCurveTo(x + 70 - rand() * 60, h * 0.5, x + 34, 0)
      g.fill()
    }
  }
  if (n === 5 || n === 1 || n === 3) {
    // Number roundels on the doors and the roof.
    const badge = (x: number, y: number, r: number, turn: number) => {
      g.save()
      g.translate(x, y)
      g.rotate(turn)
      g.fillStyle = '#fbf6e9'
      g.beginPath()
      g.arc(0, 0, r, 0, 7)
      g.fill()
      g.lineWidth = r * 0.08
      g.strokeStyle = '#1b2130'
      g.stroke()
      g.fillStyle = '#1b2130'
      g.font = `900 ${r * 1.25}px 'Outfit Variable',sans-serif`
      g.textAlign = 'center'
      g.textBaseline = 'middle'
      g.fillText(String(car.number), 0, r * 0.07)
      g.restore()
    }
    badge(540, 256, n === 5 ? 118 : 84, -Math.PI / 2)
    badge(500, 512 + 138, n === 5 ? 78 : 60, 0)
    badge(524, 768 + 138, n === 5 ? 78 : 60, 0)
  }
  // Panel lines and a soft darker belly
  for (const y of [512, 768]) {
    const f = g.createLinearGradient(0, y + 150, 0, y + 256)
    f.addColorStop(0, '#0000')
    f.addColorStop(1, '#0a0d1666')
    g.fillStyle = f
    g.fillRect(0, y + 150, atlas, 106)
  }
  for (const [x, c] of [
    [swatch.base, a],
    [swatch.second, b],
    [swatch.metal, css(paints[car.metal])],
  ] as const) {
    g.fillStyle = c
    g.fillRect(x - 8, atlas - 16, 16, 16)
  }
}
