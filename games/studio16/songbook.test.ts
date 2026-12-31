import { expect, it } from 'vitest'
import { songs, fullSongs, genres, songMatches } from './songbook'
it('keeps distinct local arrangements playable within their declared length', () => {
  expect(songs.length).toBeGreaterThanOrEqual(60)
  expect(new Set(songs.map((s) => s.id)).size).toBe(songs.length)
  expect(new Set(songs.map((s) => JSON.stringify(s.notes.filter((n) => n[3] === 0)))).size).toBe(songs.length)
  for (const s of [...songs, ...fullSongs]) {
    const invalid = s.notes.findIndex(
      ([start, pitch, duration, part], i) =>
        !(
          start >= 0 &&
          (!i || start >= s.notes[i - 1][0]) &&
          pitch >= 0 &&
          pitch <= 127 &&
          duration > 0 &&
          start + duration <= s.beats + 0.001 &&
          part !== undefined &&
          [0, 1, 2, 3].includes(part)
        ),
    )
    expect(invalid, s.title + ' has an invalid note at index ' + invalid).toBe(-1)
    const last = s.notes.at(-1)![0]
    expect(s.notes.filter((n) => n[3] === 0).length).toBeGreaterThan(10)
    expect(s.notes.some((n) => n[3] === 1)).toBe(true)
    expect(last).toBeGreaterThan(s.beats - 4)
  }
})

it('filters the same genre catalog in short sets and full arrangements without changing votes', () => {
  for (const genre of ['Hip-hop', 'Indie', 'Pop']) {
    expect(genres).toContain(genre)
    const matches = songs.filter((s) => songMatches(s, genre, ''))
    expect(matches.length).toBeGreaterThanOrEqual(10)
    expect(fullSongs.filter((s) => songMatches(s, genre, '')).map((s) => s.id)).toEqual(
      matches.map((s) => s.id),
    )
  }
  const cipher = songs.find((song) => song.id === 'stairwell')
  for (const query of ['cipher', 'HIP HOP', 'hiphop', '92', 'boom bap'])
    expect(songMatches(cipher, 'Hip-hop', query)).toBe(true)
  expect(songMatches(cipher, 'Indie', '')).toBe(false)
  expect(songMatches(undefined, 'Pop', '')).toBe(false)
  expect(songMatches(undefined, '', 'jam')).toBe(true)
})
