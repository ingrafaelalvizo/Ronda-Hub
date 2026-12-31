import { flood, paints, type Garden } from './model'
export function geometry(g: Garden) {
  const cell = Math.min(610 / g.w, 486 / g.h)
  return { cell, left: (900 - cell * g.w) / 2, top: (562.5 - cell * g.h) / 2 }
}
const seasons = [
  ['#2c6c5e', '#78ab58', '#b8d565', '#dceb77', '#3f864a', '#ffd457'],
  ['#24465c', '#579b89', '#81cfb0', '#b6d99a', '#257064', '#e49eff'],
  ['#914343', '#cc7444', '#e7a645', '#f3da78', '#a45245', '#ffc078'],
]
export function landscape(canvas: HTMLCanvasElement, g: Garden, time: number, hover: number) {
  const c = canvas.getContext('2d')!
  c.setTransform(canvas.width / 900, 0, 0, canvas.width / 900, 0, 0)
  const [deep, mid, grass, light, shade, glow] = seasons[g.level]
  const { cell, left, top } = geometry(g)
  const wet = flood(g)
  let seed = 85307
  const rand = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  const oval = (x: number, y: number, w: number, h: number, color: string, angle = 0) => {
    c.beginPath()
    c.ellipse(x, y, w, h, angle, 0, Math.PI * 2)
    c.fillStyle = color
    c.fill()
  }
  function rect(x: number, y: number, w: number, h: number, r: number, color: string) {
    c.fillStyle = color
    c.beginPath()
    c.roundRect(x, y, w, h, r)
    c.fill()
  }
  function flower(x: number, y: number, r: number, color: string) {
    oval(x + 1, y + 4, r, r * 0.88, '#16393344')
    for (let k = 0; k < 6; k++) {
      const a = (k * Math.PI) / 3 - 0.1
      oval(x + Math.sin(a) * r * 0.54, y + Math.cos(a) * r * 0.54, r * 0.49, r * 0.38, color, Math.PI / 2 - a)
      oval(x + Math.sin(a) * r * 0.73, y + Math.cos(a) * r * 0.73 - 1, r * 0.16, r * 0.11, '#ffffff57', a)
    }
    oval(x, y, r * 0.36, r * 0.36, '#bb5c34')
    oval(x, y - 2, r * 0.32, r * 0.32, '#fff39e')
  }
  c.fillStyle = deep
  c.fillRect(0, 0, 900, 563)
  for (let i = 0; i < 580; i++) {
    const x = rand() * 950 - 25,
      y = rand() * 610 - 25
    if (x > left + 20 && x < 900 - left - 20 && y > top && y < 563 - top) continue
    const r = 5 + rand() * 29
    oval(x, y + 7, r * 1.2, r, '#111e2e44')
    oval(x, y, r * 1.2, r, [mid, shade, deep][i % 3])
    for (let l = 0; l < 6; l++) {
      const a = l * 1.05
      oval(
        x + Math.sin(a) * r * 0.62,
        y + Math.cos(a) * r * 0.65,
        r * 0.52,
        r * 0.28,
        [light, grass, mid, shade][i % 4],
        1.57 - a,
      )
    }
  }
  // A brook curves around the greenhouse edge.
  for (const side of [-1, 1]) {
    c.save()
    if (side === 1) {
      c.translate(900, 564)
      c.rotate(Math.PI)
    }
    c.lineCap = 'round'
    for (const [width, color] of [
      [50, '#173932'],
      [43, '#239497'],
      [28, '#48cbd1'],
    ] as const) {
      c.beginPath()
      c.moveTo(-45, 42)
      c.bezierCurveTo(270, 92, -100, 405, 170, 576)
      c.strokeStyle = color
      c.lineWidth = width
      c.stroke()
    }
    for (let i = 0; i < 7; i++) {
      const x = 4 + i * 2,
        y = 342 + i * 14
      rect(x, y + 6, 95, 13, 4, '#723b38')
      rect(x, y, 95, 12, 4, i % 2 ? '#e7a066' : '#ffc77e')
      oval(x + 5, y + 5, 2, 2, '#723b38')
      oval(x + 90, y + 5, 2, 2, '#723b38')
    }
    for (let i = 0; i < 60; i++) {
      const x = rand() * 156,
        y = rand() * 562
      if (y > 316 && y < 469) continue
      if (i % 3) flower(x, y, rand() * 9 + 5, [glow, paints[0], paints[2], paints[5]][i % 4])
      else {
        oval(x, y, rand() * 13 + 4, 8, '#286b4c', 0.5)
        oval(x, y - 2, 10, 6, grass, -0.6)
      }
    }
    c.restore()
  }
  const width = g.w * cell,
    height = g.h * cell
  rect(left - 10, top - 7, width + 20, height + 26, 24, '#192d32aa')
  rect(left - 6, top - 6, width + 12, height + 20, 20, '#784133')
  rect(left - 6, top - 6, width + 12, height + 13, 20, '#e4aa65')
  rect(left, top, width, height + 2, 15, shade)
  for (let i = 0; i < g.tiles.length; i++) {
    const tile = g.tiles[i],
      x = left + (i % g.w) * cell,
      y = top + Math.floor(i / g.w) * cell
    c.save()
    c.translate(x + cell / 2, y + cell / 2)
    c.scale(cell / 100, cell / 100)
    const live = wet.has(i),
      plant = tile.target >= 0 || tile.pigment >= 0
    rect(-49, -49, 98, 98, 9, i === hover ? '#eff98d' : (i + Math.floor(i / g.w)) % 2 ? grass : light)
    for (let k = 0; k < 16; k++) {
      const px = rand() * 87 - 43,
        py = rand() * 88 - 44
      oval(px, py, rand() * 3 + 1, 1.4, k % 2 ? '#ffffff66' : '#5c812f52', k * 0.9)
    }
    for (const [size, color] of [
      [24, '#997247'],
      [20, live ? '#22849b' : '#c99660'],
      [14, live ? '#4ad0e1' : '#ddb378'],
    ] as const) {
      for (let d = 0; d < 4; d++) {
        if (!(tile.shape & (1 << d))) continue
        c.save()
        c.rotate((Math.PI * d) / 2)
        c.beginPath()
        c.moveTo(0, 0)
        c.lineTo(0, -48)
        c.lineWidth = size
        c.strokeStyle = color
        c.lineCap = 'round'
        c.stroke()
        if (live && size === 14) oval(-3, -((time * 0.022 + 14 * i) % 34) - 11, 1.4, 5, '#bcfaff')
        c.restore()
      }
    }
    if (i === g.source) {
      oval(0, 4, 32, 29, '#735545')
      oval(0, 0, 31, 28, '#eee0b8')
      oval(0, 0, 25, 22, '#1b829a')
      oval(0, 2, 23, 18, '#50d8e7')
      c.strokeStyle = '#cefff8'
      c.lineWidth = 2
      c.beginPath()
      c.ellipse(0, 4, 11 + 4 * Math.sin(time / 340), 6, 0, 0, Math.PI * 2)
      c.stroke()
      for (let k = 0; k < 4; k++)
        oval(k * 7 - 12, -9 - Math.abs(Math.sin(time / 480 + k)) * 17, 3, 5, '#e1fffe')
    } else if (plant) {
      oval(-12, 10, 14, 7, '#308d54', 0.47)
      oval(13, 10, 15, 7, '#219d67', -0.45)
      if (tile.pigment >= 0) flower(0, live ? -3 : 4, live ? 20 : 13, paints[tile.pigment])
      else {
        oval(0, 0, 12, 17, live ? '#2ca463' : '#60894a')
        oval(-3, -6, 7, 8, live ? '#f7ff89' : '#9fb660')
      }
      if (!g.free) {
        const color = paints[tile.target]
        oval(30, -29, 14, 14, '#503834')
        oval(30, -30, 13, 13, '#fff9df')
        oval(30, -30, 10, 10, color)
        c.fillStyle = '#372143'
        c.textAlign = 'center'
        c.font = 'bold 13px sans-serif'
        c.fillText(tile.pigment === tile.target && live ? '✓' : String(tile.target + 1), 30, -25)
      }
    }
    c.restore()
  }
  for (let i = 0; i < 6; i++) {
    const x = (i % 2 ? 830 : 64) + 42 * Math.sin(time * 0.0008 + i),
      y = 55 + i * 86 + 19 * Math.cos(time * 0.001 + i)
    const r = 3 + Math.abs(Math.sin(time * 0.006 + i)) * 6
    oval(x - r, y - 5, r, 11, glow, -0.6)
    oval(x + r, y - 5, r, 11, glow, 0.6)
    oval(x, y, 2, 7, '#28313b')
  }
}
