// Chamber format shared by the simulation, the renderer and the editor.
//
// A chamber is an ASCII map plus a legend. Fixed symbols are tiles. Any other symbol is a machine whose
// text in `legend` reads `kind key=value …`, for example `d: 'door if=a+b h=3'`. A machine takes its
// position from the map, so nobody has to count coordinates. A block of equal symbols sets the width and
// height of doors, plates, lifts, belts and fields. The bottom row is y = 0.
export const tile = {
  air: 0,
  dark: 1, // solid, rejects portals
  panel: 2, // solid, accepts portals
  glass: 3, // solid, light and portal shots pass
  thin: 4, // platform that only stops falling bodies
  acid: 5,
  spikes: 6,
  ladder: 7,
  bounce: 8,
  slick: 9,
  belt: 10,
  socket: 11, // housing of an emitter or sensor
} as const
export const symbols: Record<string, number> = {
  ' ': 0,
  '.': 0,
  '#': 1,
  '%': 2,
  G: 3,
  '=': 4,
  '~': 5,
  '^': 6,
  H: 7,
  O: 8,
  I: 9,
}
export const solidTile = [0, 1, 1, 1, 0, 0, 0, 0, 1, 1, 1, 1]
export const kinds = [
  'start',
  'exit',
  'check',
  'duck',
  'cube',
  'mirror',
  'hang',
  'plate',
  'lever',
  'timer',
  'door',
  'lift',
  'belt',
  'field',
  'fan',
  'laser',
  'sensor',
  'orb',
  'catcher',
  'crusher',
  'scrub',
  'sign',
  'base',
  'crown',
  'ball',
  'crew',
] as const
export type Kind = (typeof kinds)[number]
export const movable: Kind[] = ['cube', 'mirror', 'hang', 'ball']
export type Dir = 'up' | 'down' | 'left' | 'right'
export const vectors: Record<Dir, [number, number]> = {
  up: [0, 1],
  down: [0, -1],
  left: [-1, 0],
  right: [1, 0],
}
export type Part = {
  k: Kind
  x: number // lower-left cell
  y: number
  w?: number
  h?: number
  dx?: number // lift travel
  dy?: number
  s?: number // speed or strength
  t?: number // seconds
  n?: number // count, slot or weight
  d?: Dir
  to?: string // signal that this machine drives
  if?: string // condition, for example `a+!b` or `a|c`
  say?: string
}
export type Goals = { time: number; echoes: number; portals: number }
export type Source = {
  id: string
  name: string
  lead: string // one line on the title card
  map: string
  legend?: Record<string, string>
  goals?: Goals
  tools?: string // `p` portals, `e` echo. Both by default
  hue?: number // accent color
}
export type Chamber = {
  id: string
  name: string
  lead: string
  w: number
  h: number
  tiles: number[] // row major from the bottom
  parts: Part[]
  goals: Goals
  tools: string
  hue: number
}
const defaults: Partial<Record<Kind, Partial<Part>>> = {
  exit: { w: 2, h: 2 },
  plate: { w: 2, to: 'a', n: 1 },
  lever: { to: 'a' },
  timer: { to: 'a', t: 5 },
  door: { w: 1, h: 3 },
  lift: { w: 3, dx: 0, dy: 4, s: 3, t: 0.8 },
  belt: { w: 4, s: 3 },
  field: { w: 3, h: 4, d: 'up' },
  fan: { w: 2, h: 6, d: 'up', s: 9 },
  laser: { d: 'right' },
  sensor: { to: 'a' },
  orb: { d: 'right', t: 5, s: 7 },
  catcher: { to: 'a', t: 0 },
  crusher: { w: 2, h: 4, t: 3 },
  scrub: { w: 1, h: 3 },
  base: { w: 4, h: 3, n: 0 },
  crown: { w: 4, h: 3 },
  hang: { h: 3 },
}
export const fill = (p: Part): Part => ({ ...defaults[p.k], ...p })
const numeric = new Set(['w', 'h', 'dx', 'dy', 's', 't', 'n'])
export function parsePart(text: string, x: number, y: number): Part {
  const [head, say] = text.split('"'),
    [k, ...rest] = head.trim().split(/\s+/)
  const p: Record<string, unknown> = { k, x, y }
  if (say) p.say = say
  for (const word of rest) {
    const [key, value] = word.split('=')
    p[key] = numeric.has(key) ? Number(value) : value
  }
  return fill(p as Part)
}
const sized = new Set<Kind>([
  'exit',
  'plate',
  'door',
  'lift',
  'belt',
  'field',
  'fan',
  'crusher',
  'scrub',
  'base',
  'crown',
])
const builtin: Record<string, string> = {
  S: 'start',
  X: 'exit',
  '*': 'duck',
  '!': 'check',
  C: 'cube',
  M: 'mirror',
  '+': 'crew',
}
export function compile(s: Source): Chamber {
  const rows = s.map.replace(/^\n|\n\s*$/g, '').split('\n'),
    h = rows.length,
    w = Math.max(...rows.map((r) => r.length))
  const tiles = new Array<number>(w * h).fill(0),
    parts: Part[] = []
  const used = new Set<number>()
  rows.forEach((row, line) => {
    const y = h - 1 - line
    for (let x = 0; x < w; x++) {
      const c = row[x] ?? ' '
      if (used.has(line * w + x)) continue
      if (c in symbols) {
        tiles[y * w + x] = symbols[c]
        continue
      }
      const text = s.legend?.[c] ?? builtin[c]
      if (!text) throw Error(`${s.id}: unknown symbol ${c} at ${x},${y}`)
      const p = parsePart(text, x, y)
      if (sized.has(p.k)) {
        let wide = 1,
          tall = 1
        while (row[x + wide] === c) wide++
        while (rows[line + tall]?.slice(x, x + wide) === c.repeat(wide)) tall++
        for (let j = 0; j < tall; j++) for (let i = 0; i < wide; i++) used.add((line + j) * w + x + i)
        p.y -= tall - 1
        if (wide * tall > 1) {
          p.w = wide
          if (p.h !== undefined && p.k !== 'crusher') p.h = tall
        }
      }
      parts.push(p)
    }
  })
  const chamber: Chamber = {
    id: s.id,
    name: s.name,
    lead: s.lead,
    w,
    h,
    tiles,
    parts,
    goals: s.goals ?? { time: 60, echoes: 1, portals: 4 },
    tools: s.tools ?? 'pe',
    hue: s.hue ?? 0x46d9ff,
  }
  settle(chamber)
  return chamber
}
// Machines with a housing occupy solid cells.
export function settle(c: Chamber) {
  for (let i = 0; i < c.tiles.length; i++) if (c.tiles[i] > 9) c.tiles[i] = 0
  for (const p of c.parts) {
    const code =
      p.k === 'belt' ? tile.belt : ['laser', 'sensor', 'orb', 'catcher'].includes(p.k) ? tile.socket : 0
    if (code)
      for (let i = 0; i < (p.k === 'belt' ? p.w! : 1); i++)
        if (p.x + i < c.w) c.tiles[p.y * c.w + p.x + i] = code
  }
  return c
}
export const at = (c: Chamber, x: number, y: number) =>
  x < 0 || y < 0 || x >= c.w || y >= c.h ? tile.dark : c.tiles[y * c.w + x]
// Conditions combine channels: `+` means and, `|` means or, `!` negates.
const cache = new Map<string, (on: Record<string, boolean>) => boolean>()
export const condition = /^!?[a-j]([+|]!?[a-j]){0,4}$/
export function test(rule: string | undefined, on: Record<string, boolean>) {
  if (!rule) return true
  let f = cache.get(rule)
  if (!f) {
    const any = rule
      .split('|')
      .map((all) =>
        all.split('+').map((w) => (w[0] === '!' ? [w[1], false] : [w, true]) as [string, boolean]),
      )
    f = (on) => any.some((all) => all.every(([key, want]) => !!on[key] === want))
    if (cache.size < 500) cache.set(rule, f)
  }
  return f(on)
}
// Rebuild a chamber from an untrusted document. Returns undefined when it cannot be made safe.
export const limits = { w: 60, h: 30, parts: 90, cubes: 16 }
export function sanitize(v: unknown): Chamber | undefined {
  if (!v || typeof v !== 'object') return
  const d = v as Record<string, unknown>
  const whole = (n: unknown, lo: number, hi: number) =>
    typeof n === 'number' && Number.isInteger(n) && n >= lo && n <= hi ? n : undefined
  const w = whole(d.w, 16, limits.w),
    h = whole(d.h, 10, limits.h)
  if (!w || !h || !Array.isArray(d.tiles) || d.tiles.length !== w * h) return
  const tiles = d.tiles.map((t) => whole(t, 0, 11) ?? 0)
  const parts: Part[] = []
  let cubes = 0
  if (Array.isArray(d.parts))
    for (const raw of d.parts.slice(0, limits.parts)) {
      const p = cleanPart(raw, w, h)
      if (!p) continue
      if (movable.includes(p.k) && ++cubes > limits.cubes) continue
      if (['start', 'exit', 'duck', 'crown'].includes(p.k) && parts.some((q) => q.k === p.k)) continue
      parts.push(p)
    }
  const word = (s: unknown, n: number, or: string) =>
    typeof s === 'string' && s.trim() ? s.replace(/[^\p{L}\p{N} .,!?'&:-]/gu, '').slice(0, n) : or
  return settle({
    id: 'custom',
    name: word(d.name, 28, 'Untitled chamber'),
    lead: 'Built in the sandbox',
    w,
    h,
    tiles,
    parts,
    goals: { time: 90, echoes: 2, portals: 6 },
    tools: 'pe',
    hue: whole(d.hue, 0, 0xffffff) ?? 0x46d9ff,
  })
}
const ranges: Record<string, [number, number]> = {
  w: [1, 20],
  h: [1, 16],
  dx: [-20, 20],
  dy: [-14, 14],
  s: [-14, 14],
  t: [0, 20],
  n: [0, 4],
}
export function cleanPart(v: unknown, w: number, h: number): Part | undefined {
  if (!v || typeof v !== 'object') return
  const d = v as Record<string, unknown>
  if (!kinds.includes(d.k as Kind)) return
  if (![d.x, d.y].every((n) => typeof n === 'number' && Number.isInteger(n))) return
  const p = { k: d.k as Kind, x: d.x as number, y: d.y as number } as Part
  if (p.x < 0 || p.y < 0 || p.x >= w || p.y >= h) return
  for (const key in ranges) {
    const n = d[key]
    if (typeof n !== 'number' || !Number.isFinite(n)) continue
    const value = Math.min(ranges[key][1], Math.max(ranges[key][0], n))
    ;(p as Record<string, unknown>)[key] = ['s', 't'].includes(key)
      ? Math.round(value * 10) / 10
      : Math.round(value)
  }
  if (typeof d.d === 'string' && d.d in vectors) p.d = d.d as Dir
  if (typeof d.to === 'string' && /^[a-j]$/.test(d.to)) p.to = d.to
  if (typeof d.if === 'string' && condition.test(d.if)) p.if = d.if
  if (typeof d.say === 'string') p.say = d.say.replace(/[^\p{L}\p{N} .,!?'&:-]/gu, '').slice(0, 60)
  const full = fill(p)
  if (full.w) full.w = Math.min(full.w, w - p.x)
  if (full.h) full.h = Math.min(full.h, h - p.y)
  if (full.k === 'crusher' || full.k === 'orb') full.t = Math.max(1.5, full.t ?? 3)
  if (full.k === 'lift') full.s = Math.max(0.5, Math.abs(full.s ?? 3))
  if (full.k === 'orb') full.s = Math.max(2, Math.abs(full.s ?? 7))
  return full
}
