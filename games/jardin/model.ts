import type { Stroke } from '../arts/ink'
export const paints = ['#f54b6f', '#ffc12d', '#7c5cf0', '#ff7637', '#47b2e9', '#fff2e1']
export const flowers = ['Rosa', 'Amarillo', 'Violeta', 'Naranja', 'Azul', 'Marfil']
export const season = ['Prado del alba', 'Bosque de cristal', 'Huerto de otoño']
export type Tile = { shape: number; target: number; pigment: number }
export type Garden = {
  key: number
  level: number
  w: number
  h: number
  source: number
  free: boolean
  tiles: Tile[]
  hints: number
  strokes: { author: string; line: Stroke }[]
  steps: number
  done: boolean
  host: string
  final: boolean
}
export const rotate = (mask: number) => ((mask << 1) & 15) | (mask >>> 3)
export const next = (index: number, dir: number, w: number, h: number) => {
  const x = (index % w) + [0, 1, 0, -1][dir],
    y = Math.floor(index / w) + [-1, 0, 1, 0][dir]
  return x < 0 || x >= w || y < 0 || y >= h ? -1 : x + y * w
}
export function flood(g: Garden) {
  const wet = new Set([g.source])
  for (const i of wet) {
    for (let d = 0; d < 4; d++) {
      const j = next(i, d, g.w, g.h)
      if (j >= 0 && g.tiles[i].shape & (1 << d) && g.tiles[j].shape & (1 << ((d + 2) % 4))) wet.add(j)
    }
  }
  return wet
}
export function makeGarden(level: number, free: boolean, key: number, host: string, final: boolean) {
  let seed = key + 1
  function random(max: number) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return Math.floor((seed / 4294967296) * max)
  }
  const w = [4, 5, 6][level],
    h = [3, 4, 5][level],
    source = Math.floor(h / 2) * w + Math.floor(w / 2)
  const tiles: Tile[] = Array.from({ length: w * h }, () => ({ shape: 0, target: -1, pigment: -1 }))
  const stack = [source],
    seen = new Set(stack)
  while (stack.length) {
    const i = stack[random(stack.length)]
    const opts = [0, 1, 2, 3].filter((d) => {
      const j = next(i, d, w, h)
      return j >= 0 && !seen.has(j)
    })
    if (!opts.length) {
      stack.splice(stack.indexOf(i), 1)
      continue
    }
    const dir = opts[random(opts.length)],
      j = next(i, dir, w, h)
    tiles[i].shape |= 1 << dir
    tiles[j].shape |= 1 << ((dir + 2) % 4)
    stack.push(j)
    seen.add(j)
  }
  const solution = tiles.map((t) => t.shape)
  tiles.forEach((t, i) => {
    if (i === source) return
    if ([1, 2, 4, 8].includes(t.shape)) t.target = random(paints.length)
    if (!free && random(10) < 5 + level) for (let k = random(3) + 1; k > 0; k--) t.shape = rotate(t.shape)
  })
  const g: Garden = {
    level,
    w,
    h,
    key,
    source,
    free,
    tiles,
    host,
    final,
    hints: 0,
    strokes: [],
    steps: 0,
    done: false,
  }
  return { g, solution }
}
