// Six quick locks. A seed rebuilds the same board on the screen and on the server.
import { Dice } from './dice'

export const kinds = ['twin', 'trail', 'orbit', 'echo', 'stack', 'spell'] as const
export type Kind = (typeof kinds)[number]
export const names: Record<Kind, string> = {
  twin: 'Click the two pictures that match',
  trail: 'Follow the arrows. Click where they end',
  orbit: 'Press Stop when the dot is in the green',
  echo: 'Watch the lights, then repeat them',
  stack: 'Click the numbers in order',
  spell: 'Type this word',
}
export type Puzzle = { seed: number; kind: Kind; started: number }
export type Answer = { picks: number[]; elapsed?: number }
export function puzzle(seed: number, last?: Kind): Puzzle {
  return { seed, kind: new Dice(seed).pick(kinds.filter((k) => k !== last)), started: 0 }
}
const limits: Record<Kind, number> = {
  orbit: 12_000,
  echo: 16_000,
  stack: 15_000,
  spell: 15_000,
  twin: 13_000,
  trail: 15_000,
}
export const duration = (p: Puzzle) => limits[p.kind]
export const lap = 2400
export const margin = 260
export const echoBeat = 560
export const echoDelay = 350
export const echoLength = 4
export const preview = echoDelay + echoBeat * echoLength

export type Task =
  | { kind: 'orbit'; center: number }
  | { kind: 'echo'; pattern: number[] }
  | { kind: 'stack'; tiles: number[] }
  | { kind: 'spell'; word: string; tiles: string[] }
  | { kind: 'twin'; icons: number[] }
  | { kind: 'trail'; start: number; steps: number[] }
// F, G and Q stay free because they are game keys.
const words = [
  'MOTH',
  'PIXEL',
  'COMET',
  'SOLAR',
  'RADIO',
  'PRISM',
  'SPARK',
  'LAMP',
  'STAR',
  'CLOUD',
  'PAWS',
  'MILK',
  'ROBOT',
  'CABLE',
  'MOUSE',
  'TUNA',
]
const cells = [0, 1, 2, 3, 4, 5, 6, 7, 8]
function trail(dice: Dice): Task {
  const walk = (path: number[]): number[] | undefined => {
    if (path.length === 5) return path
    const at = path[path.length - 1]
    for (const next of dice.shuffle(cells)) {
      const far = Math.abs((next % 3) - (at % 3)) + Math.abs(Math.floor(next / 3) - Math.floor(at / 3))
      if (far !== 1 || path.includes(next)) continue
      const found = walk([...path, next])
      if (found) return found
    }
  }
  // The middle and the corners can always reach four fresh squares.
  const start = dice.pick([0, 2, 4, 6, 8])
  const path = walk([start])!
  return { kind: 'trail', start, steps: path.slice(1).map((to, i) => to - path[i]) }
}
export function task(p: Puzzle): Task {
  const dice = new Dice(p.seed ^ 0x5a17)
  switch (p.kind) {
    case 'orbit':
      return { kind: 'orbit', center: dice.int(840, 1950) }
    case 'echo': {
      const pattern: number[] = []
      for (let i = 0; i < echoLength; i++)
        pattern.push(dice.pick([0, 1, 2, 3].filter((n) => n !== pattern.at(-1))))
      return { kind: 'echo', pattern }
    }
    case 'stack': {
      const tiles = dice.some(
        Array.from({ length: 90 }, (_, i) => i + 10),
        5,
      )
      if (tiles.every((n, i) => !i || n > tiles[i - 1])) tiles.reverse()
      return { kind: 'stack', tiles }
    }
    case 'spell': {
      const word = dice.pick(words),
        tiles = dice.shuffle([...word])
      if (tiles.join('') === word) tiles.reverse()
      return { kind: 'spell', word, tiles }
    }
    case 'twin': {
      const icons = dice.some([0, 1, 2, 3, 4, 5, 6, 7], 7)
      return { kind: 'twin', icons: dice.shuffle([...icons, icons[0]]) }
    }
    case 'trail':
      return trail(dice)
  }
}
export const inTarget = (center: number, elapsed: number) => Math.abs((elapsed % lap) - center) <= margin
export function validate(p: Puzzle, a: unknown, now: number): boolean {
  const age = now - p.started
  if (!(p.started > 0) || !Number.isFinite(age) || age < 0 || age > duration(p) + 400) return false
  if (!a || typeof a !== 'object') return false
  const { picks, elapsed } = a as Answer
  if (!Array.isArray(picks) || picks.length > 9) return false
  if (!picks.every((n) => Number.isSafeInteger(n) && n >= 0 && n <= 8)) return false
  const t = task(p)
  switch (t.kind) {
    case 'orbit':
      // Judge the moment of the press, allowing for the trip to the server.
      return (
        typeof elapsed === 'number' &&
        Number.isFinite(elapsed) &&
        age - elapsed >= -250 &&
        age - elapsed <= 700 &&
        inTarget(t.center, elapsed)
      )
    case 'echo':
      return (
        age >= preview - 300 && picks.length === t.pattern.length && picks.every((n, i) => n === t.pattern[i])
      )
    case 'stack':
      return (
        picks.length === t.tiles.length &&
        picks.every((n, i) => n < t.tiles.length && (!i || t.tiles[n] > t.tiles[picks[i - 1]]))
      )
    case 'spell':
      return (
        picks.length === t.word.length &&
        new Set(picks).size === picks.length &&
        picks.every((n, i) => t.tiles[n] === t.word[i])
      )
    case 'twin':
      return (
        picks.length === 2 &&
        picks[0] !== picks[1] &&
        picks[0] < t.icons.length &&
        t.icons[picks[0]] === t.icons[picks[1]]
      )
    case 'trail':
      return picks.length === 1 && picks[0] === t.steps.reduce((at, d) => at + d, t.start)
  }
}
// The right answer, for bots and tests. Bots still wait a human amount of time.
export function solve(p: Puzzle, elapsed = 1200): Answer {
  const t = task(p)
  switch (t.kind) {
    case 'orbit':
      return { picks: [], elapsed: Math.floor(elapsed / lap) * lap + t.center }
    case 'echo':
      return { picks: t.pattern }
    case 'stack':
      return { picks: t.tiles.map((_, i) => i).sort((a, b) => t.tiles[a] - t.tiles[b]) }
    case 'spell': {
      const left: (string | null)[] = [...t.tiles]
      return {
        picks: [...t.word].map((c) => {
          const i = left.indexOf(c)
          left[i] = null
          return i
        }),
      }
    }
    case 'twin':
      return {
        picks: t.icons.flatMap((icon, i) => (t.icons.indexOf(icon) !== t.icons.lastIndexOf(icon) ? [i] : [])),
      }
    case 'trail':
      return { picks: [t.steps.reduce((at, d) => at + d, t.start)] }
  }
}
