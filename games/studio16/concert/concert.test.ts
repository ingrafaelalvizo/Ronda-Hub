import { it, expect, vi } from 'vitest'
import createStudio from '../server'
import manifest from '../manifest'
import { songs, fullSongs } from '../songbook'
import { arrange, difficulties, lanes, partFor, roles, timing } from './chart'
import { along } from './orbit'
import { type Show, freeKeys, levelsFor } from './show'

const players = roles.map((_, avatar) => ({
  name: 'Player ' + avatar,
  id: String(avatar),
  avatar,
  handle: '',
}))
function room(n = 2, arrangement = 'short') {
  let now = 2000
  const emit = vi.fn(),
    finish = vi.fn(),
    save = vi.fn(),
    load = vi.fn()
  const api = createStudio({
    matchId: 'm',
    ownerId: '0',
    players: () => players.slice(0, n),
    load,
    save,
    finish,
    options: { mode: 'concert', bars: 8, arrangement },
    emit,
    changed() {},
    now: () => now,
    ownsAudio: () => false,
    hasAudio: () => false,
  })
  players.slice(0, n).forEach(api.join)
  const state = () => api.view('0') as Show
  const at = (time: number) => {
    now = time
    api.tick?.(1 / 60)
  }
  const play = (song = 'elise') => {
    for (const m of state().players) api.action(m.id, { type: 'vote', song })
    api.action('0', { type: 'start' })
    return state()
  }
  return { api, state, at, play, emit, finish, save, load }
}

it('keeps existing loops playable and exposes exactly two session modes', () => {
  expect(manifest.validate({ bars: 4 })).toBe(true)
  expect(manifest.validate({ mode: 'concert', bars: 8 })).toBe(true)
  expect(manifest.validate({ mode: 'other', bars: 8 })).toBe(false)
  expect(manifest.settings[0].choices.map((c) => c.value)).toEqual(['free', 'concert'])
})

it('uses the full local score on the server when the longer concert is selected', () => {
  for (const song of fullSongs) {
    const { play } = room(2, 'score')
    const s = play(song.id)
    expect(s.full).toBe(true)
    expect(s.end - s.start).toBeCloseTo(arrange(song, 2).length)
    expect(song.beats).toBeGreaterThan(songs.find((x) => x.id === song.id)!.beats)
    const fullBand = arrange(song, 6)
    for (const [i, role] of roles.entries()) expect(partFor(fullBand, i, i).length, role).toBeGreaterThan(20)
  }
})
it('gives every instrument a playable part before and after a free solo in every score', () => {
  for (const song of songs)
    for (const turns of [1, 6]) {
      const chart = arrange(song, turns)
      expect(chart.soloLength).toBeGreaterThan(11000)
      expect(chart.soloLength).toBeLessThan(13000)
      roles.forEach((_, i) => {
        const turn = turns === 1 ? 0 : i
        const start = chart.breakAt + turn * chart.soloLength
        const cues = partFor(chart, i, turn)
        expect(cues.length).toBeGreaterThan(10)
        expect(cues[0].time).toBeLessThan(chart.breakAt / 2)
        expect(cues.at(-1)!.time).toBeGreaterThan(chart.length - 4500)
        expect(
          cues.every((c, j) => c.lane >= 0 && c.lane < 4 && (j === 0 || c.time - cues[j - 1].time >= 345)),
        ).toBe(true)
        expect(cues.some((c) => c.time >= start - 200 && c.time < start + chart.soloLength + 1250)).toBe(
          false,
        )
      })
    }
})

it('charts DF JK for six independent parts without impossible releases or solo overlaps', () => {
  expect(lanes).toEqual(['D', 'F', 'J', 'K'])
  for (const song of songs) {
    const charts = difficulties.map((level) =>
      arrange(
        song,
        1,
        roles.map(() => level),
      ),
    )
    for (const role of roles.keys()) {
      const sizes = charts.map((chart, i) => {
        const level = difficulties[i]
        const cues = partFor(chart, role, 0)
        const { windowMs } = timing[level]
        const holds = cues.filter((cue) => cue.hold)
        expect(holds.length, song.title + ' ' + roles[role] + ' ' + level).toBeGreaterThan(0)
        for (const cue of holds) {
          const end = cue.time + cue.hold + windowMs
          expect(end < chart.breakAt || cue.time >= chart.breakAt + chart.soloLength).toBe(true)
          expect(
            cues.some(
              (n) => n.time > cue.time && n.time < end && (level !== 'Hard' || n.hold || n.lane === cue.lane),
            ),
          ).toBe(false)
        }
        expect(cues.every((n, j) => !j || n.time - cues[j - 1].time >= windowMs * 2)).toBe(true)
        return cues.length
      })
      expect(sizes[2], song.title + ' ' + roles[role]).toBeGreaterThan(sizes[0])
    }
  }
})

it('keeps every Orbit chart in bounds and gives one pointer time to leave a slide', () => {
  for (const song of songs) {
    const chart = arrange(
      song,
      6,
      roles.map(() => 'Very hard'),
    )
    for (const role of roles.keys()) {
      const cues = partFor(chart, role, role)
      const playable = cues.every((cue, i) => {
        if (!cue.arc) return false
        const next = cues[i + 1]
        if (next && cue.hold && next.time - cue.time - cue.hold < 234) return false
        return [cue.arc.start, cue.arc.control, cue.arc.end].every(
          ({ x, y }) => x >= 74 && x <= 926 && y >= 74 && y <= 386,
        )
      })
      expect(playable, song.title + ' · ' + roles[role]).toBe(true)
    }
  }
})

it('retains each musician’s difficulty across encores and locks it when the song starts', () => {
  const { api, play, state } = room(3)
  api.action('0', { type: 'difficulty', difficulty: 'Hard' })
  api.action('1', { type: 'difficulty', difficulty: 'Easy' })
  api.action('2', { type: 'difficulty', difficulty: 'Impossible' })
  const s = play('pulse')
  const chart = arrange(
    songs.find((song) => song.id === 'pulse')!,
    3,
    levelsFor(s),
  )
  s.players.forEach((m, i) => expect(m.total).toBe(partFor(chart, i, i).length))
  api.action('1', { type: 'difficulty', difficulty: 'Hard' })
  expect(state().players.map((m) => m.difficulty)).toEqual(['Hard', 'Easy', 'Medium'])
  api.action('0', { type: 'stop' })
  api.action('0', { type: 'encore' })
  expect(state().players.map((m) => m.difficulty)).toEqual(['Hard', 'Easy', 'Medium'])
})

it('awards holds once on a valid lift and breaks the streak on early or absent releases', () => {
  const { api, play, state, at } = room(1)
  const s = play()
  const holds = partFor(arrange(songs[0], 1), 0, 0).filter((c) => c.hold)
  const send = (index: number, type: string, offset: number) => {
    const cue = holds[index]
    const t = s.start + cue.time + offset
    at(t)
    api.action('0', { type, at: t, lane: cue.lane })
  }
  send(0, 'hit', 0)
  expect(state().players[0]).toMatchObject({ points: 0, hits: 0 })
  api.action('0', { type: 'release', lane: holds[0].lane, at: s.start + holds[0].time + holds[0].hold })
  send(0, 'release', holds[0].hold)
  send(0, 'release', holds[0].hold)
  expect(state().players[0]).toMatchObject({ holds: 1, hits: 1, points: 150, perfect: 1 })
  send(1, 'hit', 0)
  const misses = state().players[0].misses
  send(1, 'release', 100)
  expect(state().players[0]).toMatchObject({ holds: 1, misses: misses + 1, combo: 0, points: 150 })
  send(2, 'hit', 0)
  at(s.end)
  const m = state().players[0]
  expect(m.hits).toBe(1)
  expect(m.hits + m.misses).toBe(m.total)
})

it('can complete a fast Hard drum chart with taps during rolls and no lost notes', () => {
  const { api, play, state, at } = room(1)
  api.action('0', { type: 'role', role: 3 })
  api.action('0', { type: 'difficulty', difficulty: 'Hard' })
  const s = play('pulse')
  const chart = arrange(
    songs.find((song) => song.id === s.song)!,
    1,
    levelsFor(s),
  )
  const cues = partFor(chart, 3, 0)
  const actions = cues
    .flatMap(({ lane, time, hold }) => [
      { type: 'hit', lane, at: s.start + time },
      ...(hold ? [{ type: 'release', lane, at: s.start + time + hold }] : []),
    ])
    .sort((a, b) => a.at - b.at)
  expect(cues.some((c, i) => c.hold && cues[i + 1]?.time < c.time + c.hold)).toBe(true)
  for (const input of actions) {
    at(input.at)
    api.action('0', input)
  }
  at(s.end)
  expect(state().players[0]).toMatchObject({ hits: cues.length, perfect: cues.length, misses: 0 })
})

it('requires consent to swap instruments, allows changes of vote, and resolves a tie with the host pick', () => {
  const { api, state } = room()
  api.action('1', { type: 'role', role: 0 })
  expect(state().players[1].role).toBe(1)
  api.action('0', { type: 'role', role: 1 })
  expect(state().players.map((m) => m.role)).toEqual([1, 0])
  api.action('0', { type: 'vote', song: 'jam' })
  api.action('0', { type: 'vote', song: 'rag' })
  api.action('1', { type: 'vote', song: 'elise' })
  api.action('1', { type: 'start' })
  expect(state().phase).toBe('vote')
  api.action('0', { type: 'start' })
  expect(state().song).toBe('rag')
})

it('judges one lane once within the window and rejects client scores and false timestamps', () => {
  const { api, at, play, state, emit } = room(1)
  const { start } = play()
  const [c, d] = partFor(arrange(songs[0], 1), 0, 0)
  const first = start + c.time
  at(first - 60)
  const hit = { type: 'hit', lane: c.lane, at: first - 60, points: 999999 }
  api.action('0', hit)
  api.action('0', hit)
  expect(state().players[0]).toMatchObject({ hits: 1, perfect: 1, points: 100 })
  expect(emit).toHaveBeenCalledWith(expect.objectContaining({ type: 'strike', pitch: c.pitch }))
  api.action('0', { ...hit, lane: d.lane, at: start + d.time })
  expect(state().players[0].hits).toBe(1)
  at(start + d.time)
  api.action('0', { ...hit, lane: (d.lane + 1) % 4, at: start + d.time })
  api.action('0', { ...hit, lane: d.lane, at: start + d.time })
  expect(state().players[0]).toMatchObject({ hits: 1, misses: 1, combo: 0 })
})

it('gives six musicians separate solos, then restores the ensemble and tallies the set', () => {
  const { api, at, play, state, finish, save, load } = room(6)
  const s = play()
  for (const slot of s.solos) {
    const t = slot.start + 100
    at(t)
    expect(s.players.filter((m) => freeKeys(s, m.id, t)).map((m) => m.id)).toEqual([slot.id])
    for (const m of s.players) api.action(m.id, { type: 'note', key: 1, at: t })
    api.action(slot.id, { type: 'off', key: 1 })
    expect(freeKeys(s, slot.id, slot.end)).toBe(false)
  }
  at(s.end)
  expect(state().phase).toBe('results')
  expect(state().players.every((m) => m.soloNotes === 1 && m.hits + m.misses === m.total)).toBe(true)
  api.action('0', { type: 'finish' })
  expect(finish.mock.calls[0][0]).toHaveLength(6)
  expect(save).not.toHaveBeenCalled()
  expect(load).not.toHaveBeenCalled()
})

it('keeps late solos on the beat, does not charge missed notes before joining, and handles an encore', () => {
  const { at, api, play, state } = room(1)
  const s = play()
  at(s.start + 4200)
  api.join(players[1])
  at(s.start + 7100)
  api.join(players[2])
  const live = state()
  expect(live.solos[0]).toEqual(s.solos[0])
  expect(live.solos[1].start).toBe(live.solos[0].end)
  at(live.end)
  expect(state().players.every((m) => m.total === m.misses)).toBe(true)
  api.action('0', { type: 'encore' })
  expect(state().phase).toBe('vote')
  expect(state().players.every((m) => !m.vote && !m.misses)).toBe(true)
})

it('transposes live instruments for the band and rejects impossible octaves', () => {
  const { state, api, at, play, emit } = room(1)
  const t = play('jam').start + 500
  at(t)
  api.action('0', { type: 'note', key: 0, at: t, octave: 3 })
  api.action('0', { type: 'note', key: 0, at: t, octave: -1 })
  expect(state().players[0].notes).toBe(1)
  expect(emit).toHaveBeenCalledWith(expect.objectContaining({ type: 'note', pitch: 48 }))
})

it('allows an untimed jam after the voting grace period and hands control to the next host', () => {
  const { at, api, state } = room()
  api.action('1', { type: 'vote', song: 'jam' })
  api.action('0', { type: 'start' })
  expect(state().phase).toBe('vote')
  at(state().voteDeadline)
  api.action('0', { type: 'start' })
  at(900000)
  api.action('1', { type: 'note', key: 3, at: 900000 })
  expect(state().players[1].notes).toBe(1)
  expect(state().end).toBe(0)
  api.leave('0')
  api.action('1', { type: 'stop' })
  expect(state().phase).toBe('results')
})

it('judges Orbit aim and drag paths and returns to them after a solo', () => {
  const { api, play, at, state } = room(2)
  api.action('0', { type: 'difficulty', difficulty: 'Very hard' })
  const s = play('stairwell')
  const song = songs.find((song) => song.id === s.song)!
  const chart = arrange(song, 2, levelsFor(s))
  const cues = partFor(chart, 0, 0)
  expect(cues.every((cue) => !!cue.arc)).toBe(true)
  expect(partFor(chart, 1, 1).some((cue) => cue.arc)).toBe(false)
  const tap = (type: string, rel: number, lane: number, point?: unknown) => {
    at(s.start + rel)
    api.action('0', { type, lane, at: s.start + rel, point })
  }
  for (const cue of cues) {
    const { time, lane, hold, arc } = cue
    tap('hit', time, lane, arc!.start)
    if (hold) {
      for (const progress of [0.25, 0.5, 0.75])
        tap('trace', time + hold * progress, lane, along(arc!, progress))
      tap('release', time + hold, lane, arc!.end)
    }
  }
  const me = state().players[0]
  expect(me.holds).toBeGreaterThan(1)
  expect(me.hits).toBe(cues.length)
  expect(me.perfect).toBe(cues.length)
  expect(me.misses).toBe(0)
})

it('rejects blind key presses, wrong targets, skipped slides and early lifts in Orbit', () => {
  const { api, play, at, state } = room(1)
  api.action('0', { type: 'difficulty', difficulty: 'Very hard' })
  const s = play('stairwell')
  const song = songs.find((song) => song.id === s.song)!
  const cues = partFor(arrange(song, 1, levelsFor(s)), 0, 0)
  const me = () => state().players[0]
  let slides = 0
  for (const cue of cues) {
    const { time, lane, hold, arc } = cue
    const send = (type: string, elapsed: number, point?: unknown) => {
      const t = s.start + time + elapsed
      at(t)
      api.action('0', { type, lane, at: t, point })
    }
    if (!hold) {
      send('hit', 0, me().next % 2 === 1 ? { x: 0, y: 0 } : undefined)
    } else {
      send('hit', 0, arc!.start)
      if (slides > 0)
        for (const p of [0.25, 0.5, 0.7])
          send('trace', hold * p, slides === 1 ? { x: 0, y: 0 } : along(arc!, p))
      send('release', hold * (slides === 2 ? 0.75 : 1), slides === 3 ? { x: 0, y: 0 } : arc!.end)
      if (++slides === 4) break
    }
  }
  expect(slides).toBe(4)
  expect(me().hits).toBe(0)
  expect(me().misses).toBe(me().next)
})
