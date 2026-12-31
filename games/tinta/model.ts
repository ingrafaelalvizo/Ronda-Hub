import type { Stroke as Simple } from '../arts/ink'
export const tools = [
  'Ink',
  'Pencil',
  'Marker',
  'Crayon',
  'Watercolour',
  'Spray',
  'Fill',
  'Line',
  'Box',
  'Oval',
  'Eraser',
] as const
export type Tool = (typeof tools)[number]
export type Stroke = Simple & { tool?: Tool; layer?: number; pressure?: number[]; mirror?: boolean }
export const modes = ['Relay', 'Speed sketch', 'Exquisite creature', 'Copycat']
export const awards = ['Biggest derail', 'Funniest', 'Best artist']
export type Page = {
  author: string
  text?: string
  strokes?: Stroke[]
  challenge?: number
  missed?: boolean
  score?: number
}
export type Story = { head: Page; tail: Page; pages: Page[] }
export type InkState = {
  mode: 'work' | 'show' | 'vote' | 'end'
  names: Record<string, string>
  start: number
  end: number
  ready: string[]
  host: string
  round: number
  total: number
  stickers: number[]
  points: Record<string, number>
  task?: {
    previous?: Page
    suggestion: string
    challenge?: number
    draft?: Page
    draw: boolean
    artist?: string
    hint?: string
    study?: Stroke[]
    feedback?: string
  }
  reveal?: { head: Page; pages: Page[]; chain: number; paused: number; elapsed: number }
  gallery?: Story[]
  mine?: Page[]
  choice?: number
  counts?: number[]
  winner?: number
  awards?: number[]
}
export function valid(s: unknown): s is Stroke {
  if (!s || typeof s !== 'object' || Array.isArray(s)) return false
  const a = s as Stroke
  return (
    typeof a.color === 'string' &&
    (a.color === 'erase' || /^#[a-fA-F0-9]{6}$/.test(a.color)) &&
    Number.isInteger(a.width) &&
    a.width >= 1 &&
    a.width <= 64 &&
    Array.isArray(a.points) &&
    a.points.length >= 2 &&
    a.points.length <= 960 &&
    a.points.length % 2 === 0 &&
    a.points.every((n) => Number.isInteger(n) && n >= 0 && n <= 1000) &&
    (a.layer === undefined || a.layer === 0 || a.layer === 1) &&
    (a.mirror === undefined || typeof a.mirror === 'boolean') &&
    (a.tool === undefined || tools.includes(a.tool)) &&
    (a.pressure === undefined ||
      (Array.isArray(a.pressure) &&
        a.pressure.length === a.points.length / 2 &&
        a.pressure.every((n) => Number.isInteger(n) && n >= 0 && n <= 15))) &&
    (a.tool !== 'Fill' || (a.points.length === 2 && !a.mirror)) &&
    Object.keys(a).every((k) =>
      ['color', 'width', 'points', 'layer', 'mirror', 'pressure', 'tool'].includes(k),
    )
  )
}
export const speedWords = [
  'cactus',
  'pizza',
  'cat',
  'snail',
  'moon',
  'rocket',
  'penguin',
  'banana',
  'whale',
  'ghost',
  'umbrella',
  'robot',
  'duck',
  'star',
  'octopus',
  'volcano',
  'train',
  'toothbrush',
  'sock',
  'guitar',
  'piano',
  'cake',
  'frog',
  'cow',
  'rabbit',
  'island',
  'turtle',
  'taco',
  'shark',
  'dog',
  'mountain',
]
export function studyCard(index: number): Stroke[] {
  const line = (...points: number[]): Stroke => ({ width: 19, color: '#252844', points })
  const red = (...points: number[]): Stroke => ({ width: 24, color: '#e85345', points })
  const blue = (...points: number[]): Stroke => ({ width: 21, color: '#3979df', points })
  return [
    [
      line(
        205,
        746,
        205,
        419,
        320,
        155,
        401,
        357,
        562,
        359,
        684,
        147,
        771,
        412,
        776,
        742,
        498,
        893,
        205,
        746,
      ),
      line(343, 506, 343, 536),
      line(628, 506, 628, 536),
      red(452, 615, 501, 688, 555, 615, 452, 615),
      line(381, 692, 455, 787, 504, 688, 570, 782, 645, 692),
      blue(93, 553, 311, 647),
      blue(672, 602, 886, 544),
    ],
    [
      red(265, 569, 746, 569, 659, 765, 382, 765, 265, 569),
      line(481, 169, 481, 548),
      blue(501, 185, 697, 510, 501, 510, 501, 185),
      blue(115, 811, 271, 722, 404, 894, 538, 746, 680, 886, 845, 775),
      red(234, 239, 244, 197, 283, 193, 330, 249, 305, 322, 246, 302, 234, 239),
    ],
    [
      line(193, 549, 397, 133, 637, 549, 193, 549),
      red(252, 579, 252, 836, 582, 836, 582, 573),
      blue(372, 821, 372, 657, 444, 657, 444, 821),
      line(715, 826, 715, 471),
      blue(711, 522, 573, 423, 677, 245, 766, 222, 861, 417, 711, 522),
    ],
    [
      blue(199, 453, 418, 125, 744, 420, 861, 811, 667, 662, 537, 844, 383, 658, 188, 808, 199, 453),
      line(366, 399, 367, 483),
      line(624, 399, 625, 483),
      red(413, 575, 506, 641, 579, 554),
    ],
  ][index % 4]
}
// Follow the same shapes and quadratic midpoint paths as the canvas on a small scoring grid.
function contour({ points: p, tool }: Stroke) {
  const [x, y] = p,
    u = p.at(-2)!,
    v = p.at(-1)!
  if (tool === 'Box') return [x, y, u, y, u, v, x, v, x, y]
  if (tool === 'Line') return [x, y, u, v]
  if (tool === 'Oval') {
    const path: number[] = []
    for (let i = 0; i <= 48; i++) {
      const angle = (i * Math.PI) / 24
      path.push((x + u + (u - x) * Math.cos(angle)) / 2, (y + v + (v - y) * Math.sin(angle)) / 2)
    }
    return path
  }
  const path = [x, y]
  for (let i = 2; i < p.length - 2; i += 2) {
    const x0 = path.at(-2)!,
      y0 = path.at(-1)!,
      x1 = p[i],
      y1 = p[i + 1],
      x2 = (x1 + p[i + 2]) / 2,
      y2 = (y1 + p[i + 3]) / 2
    const steps = Math.max(1, Math.ceil(Math.hypot(x0 - 2 * x1 + x2, y0 - 2 * y1 + y2) / 140))
    for (let k = 1; k <= steps; k++) {
      const t = k / steps,
        r = 1 - t
      path.push(r * r * x0 + 2 * r * t * x1 + t * t * x2, r * r * y0 + 2 * r * t * y1 + t * t * y2)
    }
  }
  path.push(u, v)
  return path
}
function fillCells(grid: Set<number>, start: number) {
  if (grid.has(start)) return
  const queue = [start]
  grid.add(start)
  for (let k = 0; k < queue.length; k++) {
    for (const delta of [-1, 1, 40, -40]) {
      const j = queue[k] + delta
      if (j < 0 || j >= 800 || j % 40 > 28 || grid.has(j)) continue
      grid.add(j)
      queue.push(j)
    }
  }
}
// Compare occupied cells, with one cell of tolerance for hand jitter.
export function similarity(a: Stroke[], b: Stroke[]) {
  function mask(strokes: Stroke[]) {
    const layers = [new Set<number>(), new Set<number>()]
    for (const s of strokes) {
      const grid = layers[s.layer ?? 0]
      if (s.tool === 'Fill') {
        fillCells(grid, Math.round(s.points[0] / 36) + 40 * Math.round(s.points[1] / 52))
        continue
      }
      const p = contour(s)
      for (let i = 0; i < p.length; i += 2) {
        const j = Math.max(0, i - 2),
          steps = Math.ceil(Math.hypot(p[i] - p[j], p[i + 1] - p[j + 1]) / 24) + 1
        for (let k = 0; k <= steps; k++) {
          const x = Math.round((p[j] + ((p[i] - p[j]) * k) / steps) / 36),
            y = Math.round((p[j + 1] + ((p[i + 1] - p[j + 1]) * k) / steps) / 52)
          for (const u of s.mirror ? [x, 28 - x] : [x]) {
            const at = y * 40 + u
            if (s.color === 'erase' || s.tool === 'Eraser') grid.delete(at)
            else grid.add(at)
          }
        }
      }
    }
    return new Set([...layers[0], ...layers[1]])
  }
  const x = mask(a),
    y = mask(b)
  function hit(from: Set<number>, to: Set<number>) {
    let n = 0
    for (const i of from) if ([0, 1, -1, 40, -40, 39, -39, 41, -41].some((d) => to.has(i + d))) n++
    return n / Math.max(1, from.size)
  }
  return Math.round(100 * hit(x, y) * hit(y, x))
}
