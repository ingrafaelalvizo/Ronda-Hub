import type { GameOptions, Player, Score } from '../../packages/game-sdk'

import type { SoloGame } from '../../packages/contracts/hosting'
export { supportsSolo, soloGames, type SoloGame } from '../../packages/contracts/hosting'

export type SoloStart = {
  type: 'start'
  game: SoloGame
  player: Player
  options: GameOptions
  matchId: string
  save: unknown // the game's own document, such as a world
  progress?: unknown // this player's progress, the same one in every room
}
export type SoloRequest = SoloStart | { type: 'action'; data: unknown } | { type: 'leave' | 'received' }
export type SoloReply =
  | { type: 'view'; json: string }
  | { type: 'event'; data: unknown }
  | { type: 'save' | 'progress'; data: unknown }
  | { type: 'finish'; scores: Score[] }
  | { type: 'closed' | 'error' }
