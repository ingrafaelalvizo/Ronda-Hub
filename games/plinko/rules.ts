import type { Stack } from '../casino/score'
export const rows = 10
export const stepMs = 223
export const travel = (rows + 1) * stepMs
export const multipliers = (wild: boolean) =>
  wild
    ? [75, 25, 7, 2.5, 1, 0.4, 0.1, 0.4, 1, 2.5, 7, 25, 75]
    : [10, 6, 3, 1.6, 1.1, 0.8, 0.5, 0.8, 1.1, 1.6, 3, 6, 10]
export type Drop = {
  number: number
  stake: number
  path: number[]
  start: number
  slot: number
  wild: boolean
}
export const factor = (b: Drop) => multipliers(b.wild)[b.slot]
export const prize = (b: Drop) => Math.round(b.stake * factor(b))
export type Player = Stack & { sent: number; active: Drop[]; recent: Drop[]; best: number; ready: boolean }
export type Match = { players: Player[]; limit: number; until: number; over: boolean }
export const done = (s: Match, p: Player) => !p.active.length && (p.sent >= s.limit || p.bank < 10)
