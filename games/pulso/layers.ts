// Things painted once and reused: belts per animation frame, idle machines per floor row, sky and sun patches.
import type { Sheet } from '../common/pixel'
import { INK, MX, MY, T, belt, type Machine, machine, variant } from './art'
import { crate } from './crew'
import type { Desk } from './desk'
import type { tunnels } from './layout'
import { K } from './parts'
import { type Pane, type Tone, sky } from './room'

type G = CanvasRenderingContext2D
type Layer = { image: HTMLCanvasElement; g: G; key: number }
const layer = (w: number, h: number): Layer => {
  const image = document.createElement('canvas')
  image.width = w
  image.height = h
  return { image, g: image.getContext('2d')!, key: NaN }
}
const above = 32, // room for tall machines over their row
  below = 36
export const crateAt = (c: number, w: number) => ((c * 7 + Math.floor(c / w)) % 11 < 8 ? 0 : (c % 2) + 1)
export class Layers {
  looks: (Machine | undefined)[] = []
  private from: number[] = []
  private beds: Layer[] = []
  private strips: (Layer & { sheet: Sheet })[] = []
  private heaven?: Layer
  private patch = { key: '', image: undefined as HTMLCanvasElement | undefined, x: 0 }
  private version = 0
  constructor(private desk: Desk) {}
  room() {
    const { w, h } = this.desk.plan
    this.beds = Array.from({ length: 10 }, () => layer(w * T + 8, h * T + 28))
    this.strips = Array.from({ length: h }, () => {
      const l = layer(w * T + 40, above + below)
      return { ...l, sheet: { image: l.image, w: l.image.width, h: l.image.height, n: 1 } }
    })
    this.heaven = undefined
  }
  plan(pipes: ReturnType<typeof tunnels>) {
    const { cells } = this.desk.plan
    this.version++
    this.looks = cells.map(
      (p, c) =>
        p && machine(p.k, p.r, p.k === K.tunnel ? (pipes.entry.has(c) ? 1 : 0) : variant(p.k, p.v, p.m)),
    )
    this.from = cells.map((p, c) => (p?.k === K.belt ? this.desk.bend(c) : (p?.r ?? 0)))
  }
  belt(g: G, c: number, frame: number, x: number, y: number) {
    const s = belt(this.from[c], this.desk.plan.cells[c]!.r)
    g.drawImage(s.image, frame * T, 0, T, T + 4, x, y - 3, T, T + 4)
  }
  // Everything flat on the floor except docks and splitters, which move on their own.
  bed(g: G, frame: number) {
    const l = this.beds[frame]
    if (l.key !== this.version) {
      l.key = this.version
      const { cells, w } = this.desk.plan
      l.g.setTransform(1, 0, 0, 1, 4, 20)
      l.g.clearRect(-4, -20, l.image.width, l.image.height)
      cells.forEach((p, c) => {
        if (!p || p.k === K.block || p.k === K.dock || p.k === K.splitter) return
        const m = this.looks[c]!,
          x = (c % w) * T,
          y = Math.floor(c / w) * T
        if (m.belt) this.belt(l.g, c, frame, x, y)
        else {
          l.g.fillStyle = '#1a10244d'
          l.g.fillRect(x + 1, y + 12, 21, 6)
          l.g.fillRect(x + 3, y + 18, 17, 1)
        }
        if (m.under) l.g.drawImage(m.under.image, 0, 0, 24, 40, x - MX, y - MY, 24, 40)
      })
    }
    g.drawImage(l.image, -4, -20)
  }
  // Machines of one row in their current frames. `list` holds cell and frame in turns.
  row(y: number, list: readonly number[]): Sheet {
    const l = this.strips[y]
    let key = this.version
    for (const n of list) key = (Math.imul(key, 31) + n) | 0
    if (l.key !== key) {
      l.key = key
      const { cells, w } = this.desk.plan
      l.g.clearRect(0, 0, l.image.width, l.image.height)
      for (let i = 0; i < list.length; i += 2) {
        const c = list[i],
          block = cells[c]!.k === K.block,
          s = block ? crate() : this.looks[c]!.over!,
          x = (c % w) * T + 20
        if (block) l.g.drawImage(s.image, list[i + 1] * s.w, 0, s.w, s.h, x - 2, above - 13, s.w, s.h)
        else {
          const big = cells[c]!.k === K.pusher
          l.g.drawImage(
            s.image,
            list[i + 1] * s.w,
            0,
            s.w,
            s.h,
            x - (big ? 18 : MX),
            above - (big ? 30 : MY),
            s.w,
            s.h,
          )
        }
      }
    }
    return l.sheet
  }
  readonly rowX = -20
  readonly rowY = -above
  sky(g: G, panes: Pane[], tone: Tone, t: number, rain: number) {
    if (!panes.length) return
    const { y, h } = panes[0]
    this.heaven ??= layer(this.desk.plan.w * T, h)
    const now = Math.floor(t * (rain ? 20 : 10))
    if (this.heaven.key !== now) {
      this.heaven.key = now
      this.heaven.g.setTransform(1, 0, 0, 1, 0, -y)
      for (const p of panes) sky(this.heaven.g, p, tone, t, rain)
    }
    g.drawImage(this.heaven.image, 0, y)
  }
  // Light a window throws on the floor. It leans with the hour.
  sun(g: G, panes: Pane[], lean: number, color: string) {
    const by = Math.round(lean),
      key = by + color
    if (this.patch.key !== key) {
      const l = layer(60 + Math.ceil(Math.abs(by) * 1.3), 46)
      this.patch = { key, image: l.image, x: by < 0 ? Math.floor(by * 1.25) : 0 }
      l.g.fillStyle = color
      for (const half of [0, 20])
        for (let j = 0; j < 46; j += 2)
          if (j < 22 || j > 23)
            l.g.fillRect(Math.round(half + (by * j) / 46 + by * 0.25) - this.patch.x, j, 17, 2)
    }
    for (const p of panes) g.drawImage(this.patch.image!, p.x + this.patch.x, 8)
  }
}
const shades = new Map<number, HTMLCanvasElement>()
export function shade(w: number) {
  let s = shades.get(w)
  if (!s) {
    const l = layer(w * 2, 5)
    l.g.fillStyle = INK
    l.g.fillRect(0, 1, w * 2, 3)
    l.g.fillRect(1, 0, w * 2 - 2, 5)
    shades.set(w, (s = l.image))
  }
  return s
}
