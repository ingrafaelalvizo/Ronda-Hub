import type { GameOptions, Player, Score } from '../../packages/game-sdk'

// Only include browser-safe simulations without shared projects, voice or hidden human opponents.
export const soloGames = [
  'galaxykeepers',
  'hospital',
  'mechanic',
  'vuelo',
  'ocean',
  'fifth-line',
  'distrito',
  'aleta',
  'cielo',
  'mareas',
] as const
export type SoloGame = (typeof soloGames)[number]
export function supportsSolo(game: string): game is SoloGame {
  return soloGames.some((id) => id === game)
}

export type SoloStart = {
  type: 'start'
  game: SoloGame
  player: Player
  options: GameOptions
  matchId: string
  save: unknown
}
export type SoloRequest = SoloStart | { type: 'action'; data: unknown } | { type: 'leave' | 'received' }
export type SoloReply =
  | { type: 'view'; json: string }
  | { type: 'event'; data: unknown }
  | { type: 'save'; data: unknown }
  | { type: 'finish'; scores: Score[] }
  | { type: 'closed' | 'error' }
