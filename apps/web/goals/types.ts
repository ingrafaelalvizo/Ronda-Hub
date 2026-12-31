import type { GameOptions } from '../../../packages/game-sdk'

export interface GoalInput {
  state: any
  id: string
  options: GameOptions
  now: number
}
export interface Goal {
  win: string
  next: string
  controls: [string, string][]
  progress?: string
  urgent?: string
  medals: [string, string, boolean][]
}
export type GoalReader = (input: GoalInput) => Goal
