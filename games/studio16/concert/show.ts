import { songs } from '../songbook'
import { roles, type Difficulty } from './chart'

export type Musician = {
  id: string
  name: string
  avatar: number
  role: number
  difficulty: Difficulty
  holds: number
  wants?: number
  vote: string
  notes: number
  cheers: number
  total: number
  hits: number
  perfect: number
  misses: number
  next: number
  combo: number
  best: number
  soloNotes: number
  points: number
}

export type Solo = { id: string; start: number; end: number }
export type Show = {
  concert: true
  full?: boolean
  phase: 'vote' | 'playing' | 'results'
  owner: string
  players: Musician[]
  song: string
  title: string
  audience: number
  start: number
  end: number
  voteDeadline: number
  solos: Solo[]
}

export const jam = 'jam'
export const levelsFor = (s: Show) =>
  roles.map((_, role) => s.players.find((m) => m.role === role)?.difficulty ?? 'Medium')
export const choices = [jam, ...songs.map((s) => s.id)]
export const songName = (id: string) => songs.find((s) => s.id === id)?.title ?? 'Open jam'
export function tally(s: Show) {
  const counts = choices.map((id) => s.players.filter((m) => m.vote === id).length)
  const high = Math.max(...counts)
  const ids = choices.filter((_, i) => counts[i] === high)
  const preference = s.players.find((m) => m.id === s.owner)?.vote ?? ''
  const selected = high === 0 ? '' : ids.includes(preference) ? preference : ids[0]
  return { counts, selected, tied: !!high && ids.length > 1 }
}

export const spotlight = (s: Show, now: number) => s.solos.find((t) => t.start <= now && now < t.end)
export const freeKeys = (s: Show, id: string, now: number) =>
  s.phase === 'playing' &&
  now >= s.start &&
  (s.song === jam || spotlight(s, now)?.id === id || !s.solos.some((t) => t.id === id))

export const describe = (s: Show, m: Musician) =>
  roles[m.role] +
  ' · ' +
  (s.song === jam
    ? m.notes + ' notes'
    : m.difficulty + ' · ' + m.hits + '/' + m.total + ' hits · ' + m.soloNotes + ' solo notes')
