// Hanging cables between machines, as lists of whole pixels.
import { T } from './art'
import { K, def } from './parts'
import type { Plan } from './layout'

// Unpowered and powered tone per cable. The colour follows its source.
export const cableTones = [
  ['#8c4a3c', '#ff9a6b'],
  ['#2b6f6a', '#76f0c0'],
  ['#8a6a2c', '#ffe27a'],
  ['#5d4694', '#c9a2ff'],
  ['#2f5a94', '#8fd0ff'],
]
// Pixel where a cable meets part `c`. Port 0 and 1 are inputs, 2 is the output.
export function plug(plan: Plan, c: number, port: number): readonly [number, number] {
  const x = (c % plan.w) * T,
    y = Math.floor(c / plan.w) * T,
    k = plan.cells[c]?.k ?? 0
  if (port === 2) {
    if (k === K.scanner) return [x + 17, y - 12]
    if (k === K.packer) return [x + 18, y - 11]
    if (k === K.buffer) return [x + 16, y - 15]
    if (k === K.scale) return [x + 14, y + 13]
    if (k === K.button || k === K.lever) return [x + 14, y + 10]
    return [x + 17, y + 3]
  }
  if (def(k).ins.length > 1) return [x + (port ? 13 : 5), y + 4]
  if (k === K.stamper || k === K.painter || k === K.wrapper) return [x + 3, y - 8]
  if (k === K.packer) return [x + 2, y - 11]
  if (k === K.buffer) return [x + 3, y - 15]
  if (k === K.sorter) return [x + 1, y - 8]
  return [x + 10, y + (k === K.lamp ? 12 : k === K.pusher ? -5 : 4)]
}
export function wireUp(x0: number, y0: number, x1: number, y1: number) {
  const len = Math.hypot(x1 - x0, y1 - y0),
    sag = Math.min(20, 5 + len * 0.13),
    n = Math.ceil(len * 1.4) + 6,
    out: number[] = []
  let lx = NaN,
    ly = NaN
  for (let i = 0; i <= n; i++) {
    const f = i / n,
      x = Math.round(x0 + (x1 - x0) * f),
      y = Math.round(y0 + (y1 - y0) * f + Math.sin(f * Math.PI) * sag)
    if (x === lx && y === ly) continue
    out.push(x, y)
    lx = x
    ly = y
  }
  return Int16Array.from(out)
}
export type Cable = {
  from: number
  to: number
  port: number
  pts: Int16Array
  lit?: [image: HTMLCanvasElement, x: number, y: number]
}
export function hang(plan: Plan) {
  const list: Cable[] = []
  plan.cells.forEach((p, to) => {
    if (!p) return
    for (const port of [0, 1]) {
      const from = port ? p.b : p.a
      if (from < 0) continue
      list.push({ from, to, port, pts: wireUp(...plug(plan, from, 2), ...plug(plan, to, port)) })
    }
  })
  return list
}
// The powered look of one cable with its position, painted on first use.
export function glowing(w: Cable) {
  if (!w.lit) {
    let [x0, y0] = w.pts,
      [x1, y1] = w.pts
    for (let i = 0; i < w.pts.length; i += 2) {
      x0 = Math.min(x0, w.pts[i])
      x1 = Math.max(x1, w.pts[i])
      y0 = Math.min(y0, w.pts[i + 1])
      y1 = Math.max(y1, w.pts[i + 1])
    }
    const c = document.createElement('canvas')
    c.width = x1 - x0 + 1
    c.height = y1 - y0 + 1
    const g = c.getContext('2d')!
    g.fillStyle = cableTones[w.from % cableTones.length][1]
    for (let i = 0; i < w.pts.length; i += 2) g.fillRect(w.pts[i] - x0, w.pts[i + 1] - y0, 1, 1)
    w.lit = [c, x0, y0]
  }
  return w.lit
}
