import type { Song } from '../songbook'
import { arcFor, type Arc } from './orbit'

export const roles = ['Piano', 'Bass', 'Guitar', 'Drums', 'Synth', 'Bells'] as const
export const colors = ['#ffbe66', '#6ce8b1', '#ff907c', '#ba9bff', '#68d4ff', '#ff95ca']
export const lanes = ['D', 'F', 'J', 'K']
export const strings = ['A', 'W', 'S', 'E', 'D', 'F', 'T', 'G', 'Y', 'H', 'U', 'J', 'K']
export const pads = ['A', 'S', 'D', 'F', 'G', 'H', 'J', 'K']
export const openKeys = (role: number) => (role === 3 ? pads : strings)
export const pitchFor = (role: number, key: number, octave = 0) =>
  [60, 36, 48, 0, 60, 72][role] + key + (role === 3 ? 0 : 12 * octave)
export const difficulties = ['Easy', 'Medium', 'Hard', 'Very hard'] as const
export type Difficulty = (typeof difficulties)[number]
// Leave room between judgement windows, including with a fast drum part.
export const timing = {
  Easy: { windowMs: 220, perfect: 105, leadMs: 2200, gap: 600 },
  Medium: { windowMs: 170, perfect: 78, leadMs: 1900, gap: 345 },
  'Very hard': { windowMs: 82, perfect: 40, leadMs: 1020, gap: 215 },
  Hard: { windowMs: 90, perfect: 45, leadMs: 1320, gap: 185 },
}
export const countIn = (bpm: number) => (4 * 60_000) / bpm
export type Tone = { time: number; length: number; pitch: number; role: number; level: number; lane?: number }
export type Cue = Tone & { lane: number; hold: number; arc?: Arc }
export type Chart = {
  tones: Tone[]
  cues: Cue[][]
  interval: number
  breakAt: number
  soloLength: number
  length: number
}

const fold = (pitch: number, start: number) => start + ((((pitch - start) % 12) + 12) % 12)

// The client schedules this score against the room clock. The server independently
// builds the same cues for judging, so no note positions need to stream at frame rate.
export function arrange(song: Song, turns: number, levels: readonly Difficulty[] = []): Chart {
  const beat = 60_000 / song.bpm
  const splitBeat = Math.floor(song.beats / 8) * 4 || song.beats / 2
  const breakAt = beat * splitBeat
  // Keep the groove locked to the original tempo. Round twelve seconds to whole beats.
  const soloBeats = Math.round(12000 / beat)
  const soloLength = soloBeats * beat
  const extra = turns * soloLength
  const length = song.beats * beat + extra + 650
  const tones: Tone[] = []
  const cues: Cue[][] = roles.map(() => [])
  const score = song.notes.slice().sort((a, b) => a[0] - b[0] || b[1] - a[1])
  const melody = score.filter((v) => !v[3])
  const low = score.filter((v) => v[3] === 1)
  const harmony = score.filter((v) => v[3] === 2)
  const drums = score.filter((v) => v[3] === 3)
  function at(notes: typeof score, b: number) {
    let active = notes[0]
    for (const n of notes) {
      if (n[0] > b + 0.001) break
      if (n[0] !== active[0]) active = n
    }
    return active?.[1] ?? 60
  }
  function put(time: number, role: number, pitch: number, duration: number, level: number) {
    const end = time < breakAt ? breakAt : song.beats * beat
    const length = Math.min(end - time, duration)
    if (length < 5) return
    tones.push({ time: time + (time >= breakAt ? extra : 0), role, pitch, length, level })
  }
  for (const [b, p, d, part = 0] of score) {
    put(b * beat, part, part === 3 ? p % 8 : p, d * beat * 0.94, [0.85, 0.69, 0.52, 0.45][part] ?? 0.5)
  }
  // Sparse arrangements retain their melody. Double chord roots and add percussion
  // in registers the melody leaves clear. No guessed key signature is needed.
  for (let i = 0; i < song.beats; i++) {
    const root = at(low.length ? low : melody, i)
    const melodyPitch = at(melody, i)
    const quarter = i * beat
    if (!low.length) put(quarter, 1, fold(root, 32), beat * 0.84, 0.59)
    if (!harmony.some((n) => Math.abs(n[0] - i - 0.5) < 1)) {
      put(quarter + beat * 0.5, 2, fold(at(melody, i + 0.5), 47), beat * 0.43, 0.42)
    }
    if (!drums.length) {
      put(quarter, 3, i % 2, 130, 0.45)
      put(quarter + beat * 0.5, 3, i % 4 === 3 ? 3 : 2, 110, 0.23)
    }
    put(quarter, 4, fold(melodyPitch, 56), beat * 0.68, 0.29)
    put(quarter + beat * 0.5, 5, fold(at(melody, i + 0.5), 70), beat * 0.37, 0.26)
  }
  // Each solo gets a quiet rhythm section. Other musicians still play support cues.
  const tonic = at(low.length ? low : melody, song.beats)
  for (let step = 0; step < turns * soloBeats; step++) {
    const time = breakAt + step * beat
    const pulse = step % 4 === 3 ? 7 : 0
    const root = fold(tonic, 33) + pulse
    for (const role of [0, 1, 2, 3, 4, 5]) {
      const offbeat = role === 2 || role === 5
      const pitch = role === 3 ? [0, 1, 2, 1][step % 4] : root + [24, 0, 12, 0, 12, 36][role]
      tones.push({
        time: time + (offbeat ? 0.5 : 0) * beat,
        role,
        pitch,
        length: beat * (role === 1 ? 0.8 : 0.41),
        level: role === 3 || role === 1 ? 0.38 : 0.13,
      })
    }
  }
  tones.sort(
    (a, b) => a.time - b.time || a.role - b.role || (a.role === 3 ? a.pitch - b.pitch : b.pitch - a.pitch),
  )
  for (const role of roles.keys()) {
    const level = levels[role] ?? 'Medium'
    const { gap, windowMs } = timing[level]
    const track = cues[role]
    const part = tones.filter((t) => t.role === role)
    const orbit = level === 'Very hard'
    let slot = 0
    let sustain: Cue | undefined
    let nextHold = 3 * beat
    function add(tone: Tone) {
      const last = track.at(-1)
      const offset = tone.time - breakAt
      const support = offset >= 0 && offset < extra
      if (support && offset % soloLength > soloLength - 225) return
      const spacing = support
        ? Math.max(gap, beat * 0.85)
        : level === 'Easy'
          ? Math.max(gap, beat * 1.5)
          : gap
      if (last && tone.time - last.time < spacing) return
      // Use the drum's real pad, otherwise translate relative pitch to four lanes.
      let lane = role === 3 ? tone.pitch % 4 : (track.length + role) % 4
      if (role !== 3 && last) {
        const dir = Math.sign(tone.pitch - last.pitch)
        if (dir === 0) lane = (last.lane + 1) % 4
        else if (last.lane + dir >= 0 && last.lane + dir < 4) lane = last.lane + dir
        else lane = dir > 0 ? 1 : 2
      }
      // On Hard the other hand keeps playing alongside a held note.
      if (
        sustain &&
        tone.time < sustain.time + sustain.hold + (orbit ? 235 : windowMs + 65) &&
        (level !== 'Hard' || lane === sustain.lane)
      )
        return
      const boundary = tone.time < breakAt ? breakAt : length - 650
      const long = tone.length >= beat * 1.3
      const hold =
        !support && tone.time >= nextHold && (long || tone.time >= nextHold + beat * 2)
          ? Math.min(beat * (long ? 2 : 1.5), boundary - tone.time - windowMs - 60)
          : 0
      tone.lane = lane
      const cue: Cue = { ...tone, lane, hold: hold >= 500 ? hold : 0 }
      if (orbit) {
        cue.arc = arcFor(slot, role, Math.round(song.bpm + part[0].pitch), tone.pitch)
        slot += cue.hold ? 2 : 1
      }
      if (cue.hold) {
        sustain = cue
        nextHold = tone.time + beat * (level === 'Easy' ? 10 : level === 'Medium' ? 7 : 5)
      }
      track.push(cue)
    }
    for (const [index, tone] of part.entries()) {
      add(tone)
      // Fill open beats in sparse hard parts with a playable offbeat echo.
      // Only the musician triggers these, so the backing track stays intact.
      if (
        (level === 'Hard' || orbit) &&
        (tone.time < breakAt || tone.time >= breakAt + extra) &&
        part[index + 1]?.time - tone.time >= beat * 0.99 &&
        !(tone.time < breakAt && tone.time + beat * 0.5 >= breakAt)
      ) {
        add({ ...tone, time: tone.time + beat * 0.5, length: beat * 0.35 })
      }
    }
  }
  return { tones, cues, interval: beat, breakAt, soloLength, length }
}

export function partFor(chart: Chart, role: number, turn: number) {
  if (turn < 0) return []
  const start = chart.breakAt + turn * chart.soloLength
  const end = start + chart.soloLength
  return chart.cues[role].filter((c) => c.time < start - 200 || c.time >= end + 1250)
}

export function closest(cues: Cue[], from: number, at: number, windowMs: number) {
  let next = -1
  for (let i = from; i < cues.length && cues[i].time <= at + windowMs; i++) {
    const dist = Math.abs(cues[i].time - at)
    if (dist <= windowMs && (next === -1 || dist < Math.abs(cues[next].time - at))) next = i
  }
  return next
}
