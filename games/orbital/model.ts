export const cargo = ['Sol', 'Hielo', 'Brote', 'Plasma']
export const paint = ['#ffd16f', '#76dcff', '#83eba7', '#f692eb']
export const worlds = [
  { x: 103, y: 156, name: 'Miga', tone: '#a381fe', goods: 3 },
  { x: 277, y: 80, name: 'Brisa', tone: '#58d2de', goods: 1 },
  { x: 526, y: 85, name: 'Faro', tone: '#ff8c65', goods: 0 },
  { x: 724, y: 165, name: 'Oasis', tone: '#48dfaf', goods: 2 },
  { x: 720, y: 383, name: 'Nilo', tone: '#5592ef', goods: 1 },
  { x: 502, y: 438, name: 'Lirio', tone: '#f590eb', goods: 3 },
  { x: 247, y: 420, name: 'Ámbar', tone: '#fabc68', goods: 0 },
  { x: 79, y: 320, name: 'Delta', tone: '#71dd87', goods: 2 },
  { x: 400, y: 249, name: 'Olivo', tone: '#7bb7ee', goods: 1 },
]
export const paths = [
  [0, 1],
  [1, 2],
  [2, 3],
  [3, 4],
  [4, 5],
  [5, 6],
  [6, 7],
  [7, 0],
  [0, 8],
  [1, 8],
  [2, 8],
  [3, 8],
  [4, 8],
  [5, 8],
  [6, 8],
  [7, 8],
]
export const costs = paths.map(([a, b]) => [worlds[a].goods, worlds[b].goods])
export const bot = 'automata'
export type Fleet = { name: string; id: string; score: number; count: number; paths: number[] }
export type Deal = { id: number; from: string; to: string; give: number; want: number }
export type Table = {
  me: string
  fleets: Fleet[]
  turn: string
  round: number
  total: number
  serial: number
  until: number
  hand: number[]
  goal: number[]
  offer?: Deal
  negotiating: boolean
  traded: boolean
  log: string[]
  final: boolean
}
export function pathName(i: number) {
  return paths[i].map((k) => worlds[k].name).join(' – ')
}
export function payable(cards: number[], i: number) {
  const [a, b] = costs[i]
  const copy = cards.slice()
  if (!copy.includes(a)) return false
  copy.splice(copy.indexOf(a), 1)
  return copy.includes(b)
}
export function plan(mine: number[], route: number, goal: number[]) {
  const bonus = mine.some((i) => paths[i].some((x) => paths[route].includes(x)))
  const mission = goal.includes(route) && goal.every((i) => i === route || mine.includes(i))
  return { points: 3 + (bonus ? 1 : 0) + (mission ? 6 : 0), bonus, mission }
}
