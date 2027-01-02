// Only include browser-safe simulations without shared projects, voice or hidden human opponents.
export const soloGames = [
  'galaxykeepers',
  'beyonders',
  'hospital',
  'mechanic',
  'vuelo',
  'ocean',
  'cavern',
  'fifth-line',
  'distrito',
  'aleta',
  'cielo',
  'mareas',
  'buddy',
] as const
export type SoloGame = (typeof soloGames)[number]
export function supportsSolo(game: string): game is SoloGame {
  return soloGames.some((id) => id === game)
}

// The host writes kind first. Avoid decoding every game payload just to coalesce views.
export const peerInput = (data: string) => data.startsWith('{"kind":"input"')
export function replaceableFrame(data: string) {
  return data.startsWith('{"kind":"view"') || data.startsWith('{"kind":"frame"')
}
