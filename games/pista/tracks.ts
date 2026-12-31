// Authored circuits, written as a chain of joined pieces.
import { attach, compile, dress, entryOf, type Course, type Joint } from './course'
import { exitOf, kindAt, type Piece, type Theme, type TrackData } from './track'

const short: Record<string, string> = {
  S: 'short',
  L: 'long',
  H: 'hairpin',
  C: 'curve',
  W: 'sweeper',
  G: 'giant',
  B: 'banked',
  O: 'bowl',
  R: 'wall',
  Z: 'bend',
  U: 'hill',
  T: 'steep',
  Q: 'spiral',
  M: 'hump',
  V: 'waves',
  J: 'jump',
  K: 'leap',
  P: 'loop',
  X: 'boost',
  N: 'narrow',
  Y: 'split',
  I: 'cross',
  h: 'hammer',
  s: 'spinner',
  l: 'slider',
  b: 'bumper',
}
// "C" turns right or goes up, "C-" turns left or goes down, "C'" runs the piece backwards. Digits repeat and ":1" sets the surface.
export function extend(text: string, j: Joint): { pieces: Piece[]; end: Joint } {
  const pieces: Piece[] = []
  for (const word of text.trim().split(/\s+/)) {
    const m = /^(\d*)([A-Za-z])(-?)('?)(?::(\d))?$/.exec(word)
    if (!m) throw Error('Bad track word ' + word)
    for (let n = 0; n < Number(m[1] || 1); n++) {
      const p = attach(kindAt[short[m[2]]], m[3] ? 1 : 0, Number(m[5] || 0), j, !!m[4])
      pieces.push(p)
      j = m[4] ? entryOf(p) : exitOf(p)
    }
  }
  return { pieces, end: j }
}
export function chain(text: string, x: number, z: number, d: number, y = 0) {
  const start = attach(kindAt.start, 0, 0, { x, z, y, d }),
    { pieces, end } = extend(text, exitOf(start))
  return { pieces: [start, ...pieces], end }
}
type Stage = {
  id: string
  name: string
  theme: Theme
  note: string
  road: string
  at: [number, number, number]
  medals: [number, number, number, number] // lap seconds for the builder's, gold, silver and bronze medal
}
export const stages: Stage[] = [
  {
    id: 'pond',
    name: 'Duckpond Speedway',
    theme: 'meadow',
    note: 'Wide, fast and friendly',
    at: [9, 19, 0],
    medals: [34.5, 37.5, 41, 47],
    road: 'S X L S O S M L C 2S C- 2S W L S X 2S B 2S Z L L L C 2S S',
  },
  {
    id: 'canyon',
    name: 'Canyon Drop',
    theme: 'canyon',
    note: 'Climb, leap and dive',
    at: [17, 15, 0],
    medals: [39, 42, 46, 53],
    road: 'T C K C L C 2S U- L L L H-:1 L V:1 L C-:1 S J:1 C- L U- 2S S',
  },
  {
    id: 'harbour',
    name: 'Harbour Twist',
    theme: 'coast',
    note: 'A loop, a wall ride and two ways home',
    at: [10, 21, 0],
    medals: [37.5, 40.5, 44.5, 52],
    road: 'L P S R X Y T 2S C S C S Z C- L T- S X R J 2S C S S',
  },
  {
    id: 'maple',
    name: 'Maple Ridge Rally',
    theme: 'autumn',
    note: 'Dirt, hairpins and a big climb',
    at: [9, 18, 0],
    medals: [42, 46, 51, 59],
    road: '2S M:1 2S C:1 U:1 H:1 H-:1 V:1 Q:1 S J:1 L S C-:1 T-:1 M:1 C:1 W:1 L L L L C:1 L S S',
  },
  {
    id: 'frost',
    name: 'Frostbite Loop',
    theme: 'alpine',
    note: 'Ice corners reward calm hands',
    at: [10, 18, 0],
    medals: [46.5, 50, 55, 63],
    road: 'L P C:2 U N S H 2S S:2 H-:2 U- X S W 2S V L S C L S Z:2 L L C L S',
  },
  {
    id: 'pinball',
    name: 'Pinball Palace',
    theme: 'meadow',
    note: 'Everything here wants to hit you',
    at: [10, 19, 0],
    medals: [40, 45, 50, 60],
    road: 'S L h S C L L 2S b 2S B S X S l S C S s S C- S J S H S S h X W 2S S',
  },
]
export function dataOf(s: Stage): TrackData {
  const { pieces } = chain(s.road, ...s.at)
  return {
    v: 1,
    id: s.id,
    name: s.name,
    theme: s.theme,
    pieces,
    decor: dress(s.theme, pieces, s.id.length * 7 + s.at[0]),
  }
}
const cache = new Map<string, Course>()
export function stageCourse(id: string) {
  const s = stages.find((s) => s.id === id)
  if (!s) return
  if (!cache.has(id)) cache.set(id, compile(dataOf(s)))
  return cache.get(id)!
}
