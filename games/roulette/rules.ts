import type { Stack } from '../casino/score'
export const wheel = [
  0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 24, 16, 33, 1, 20, 14, 31, 9, 22,
  18, 29, 7, 28, 12, 35, 3, 26,
]
export const color = (n: number) => (n === 0 ? 'green' : wheel.indexOf(n) % 2 === 1 ? 'red' : 'black')
export const bets = new Map<string, { label: string; covers: number[]; pays: number }>()
function add(key: string, label: string, test: (n: number) => boolean) {
  const covers = wheel.filter(test)
  bets.set(key, { label, covers, pays: 36 / covers.length })
}
for (const n of wheel) add('n' + n, String(n), (x) => x === n)
for (let i = 0; i < 3; i++) {
  add('c' + i, 'Column ' + (i + 1), (n) => n > 0 && (n - 1) % 3 === i)
  add('d' + i, ['1st 12', '2nd 12', '3rd 12'][i], (n) => n > i * 12 && n <= i * 12 + 12)
}
add('low', '1–18', (n) => n > 0 && n <= 18)
add('even', 'Even', (n) => n > 0 && n % 2 === 0)
add('red', 'Red', (n) => color(n) === 'red')
add('black', 'Black', (n) => color(n) === 'black')
add('odd', 'Odd', (n) => n % 2 === 1)
add('high', '19–36', (n) => n >= 19)
export type ChipBet = { key: string; value: number }
export const wager = (chips: ChipBet[]) => chips.reduce((n, c) => n + c.value, 0)
export function payout(chips: ChipBet[], result: number) {
  return chips.reduce((n, c) => {
    const bet = bets.get(c.key)!
    return n + (bet.covers.includes(result) ? bet.pays * c.value : 0)
  }, 0)
}
export const spinTime = 6100
export type Player = Stack & {
  chips: ChipBet[]
  last: ChipBet[]
  locked: boolean
  net: number
  straight: boolean
  combo: boolean
}
export type Table = {
  players: Player[]
  round: number
  rounds: number
  phase: 'bet' | 'spin' | 'result'
  until: number
  result: number
  history: number[]
  over: boolean
  power: number
}
