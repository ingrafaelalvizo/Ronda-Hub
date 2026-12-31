import elise from './songbook-data/elise'
import rag from './songbook-data/rag'
import minuet from './songbook-data/minuet'
import gym from './songbook-data/gym'
import turca from './songbook-data/turca'
import maple from './songbook-data/maple'
import { originals } from './songbook-data/originals'

export type Song = {
  id: string
  title: string
  composer: string
  genre: string
  bpm: number
  beats: number
  notes: readonly (readonly [beat: number, midi: number, durationInBeats: number, part?: number])[]
}
const classics: readonly Song[] = [
  {
    id: 'elise',
    title: 'Für Elise',
    composer: 'L. van Beethoven',
    genre: 'Classical',
    bpm: 80,
    beats: 36,
    notes: elise,
  },
  {
    id: 'rag',
    title: 'The Entertainer',
    composer: 'Scott Joplin',
    genre: 'Ragtime',
    bpm: 86,
    beats: 48,
    notes: rag,
  },
  {
    id: 'minuet',
    title: 'Menuet in G',
    composer: 'Christian Petzold',
    genre: 'Classical',
    bpm: 104,
    beats: 48,
    notes: minuet,
  },
  {
    id: 'gym',
    title: 'Gymnopédie No. 1',
    composer: 'Erik Satie',
    genre: 'Classical',
    bpm: 82,
    beats: 48,
    notes: gym,
  },
  {
    id: 'turca',
    title: 'Rondo alla turca',
    composer: 'W. A. Mozart',
    genre: 'Classical',
    bpm: 98,
    beats: 48,
    notes: turca,
  },
  {
    id: 'maple',
    title: 'Maple Leaf Rag',
    composer: 'Scott Joplin',
    genre: 'Ragtime',
    bpm: 92,
    beats: 48,
    notes: maple,
  },
]
const book = [...classics.flatMap((song, i) => [song, originals[i]]), ...originals.slice(classics.length)]

export const genres = [...new Set(book.map((song) => song.genre))].sort()
const normalize = (s: string) => s.toLowerCase().replace(/[\s-]+/g, '')
export function songMatches(song: Song | undefined, genre: string, query: string) {
  if (genre && song?.genre !== genre) return false
  const name = song ? [song.title, song.genre, song.composer, song.bpm].join(' ') : 'Open jam'
  return normalize(name).includes(normalize(query))
}

export const fullSongs: readonly Song[] = book.map((song) => ({
  ...song,
  beats: Math.ceil(Math.max(...song.notes.map(([b, , d]) => b + d)) - 0.001),
}))
export const songs: readonly Song[] = book.map((song) => ({
  ...song,
  notes: song.notes
    .filter(([t]) => t < song.beats)
    .map(([t, n, d, r]) => [t, n, Math.min(song.beats - t, d), r] as const),
}))
export const setList = (full?: boolean) => (full ? fullSongs : songs)
