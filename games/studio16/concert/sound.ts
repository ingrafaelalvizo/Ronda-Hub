import { MixGraph, loadBank, type Voice } from '../audio'
import { project } from '../shared'
import { arrange, type Chart } from './chart'
import { spotlight, type Show } from './show'
import type { Song } from '../songbook'

// The sixth channel uses the studio's sampler. Generate a tuned mallet strike at
// C4, then let the regular instrument engine transpose it for every bell key.
function bell(c: AudioContext) {
  const buffer = c.createBuffer(1, c.sampleRate * 3, c.sampleRate)
  const data = buffer.getChannelData(0)
  for (let i = 0; i < data.length; i++) {
    const t = i / c.sampleRate
    const angle = t * Math.PI * 2 * 261.626
    data[i] =
      0.56 * Math.sin(angle) * Math.exp(-2 * t) +
      0.28 * Math.sin(angle * 2.76) * Math.exp(-6 * t) +
      0.16 * Math.sin(angle * 4.1) * Math.exp(-10 * t)
  }
  return buffer
}

export class StageSound {
  private c = new AudioContext({ latencyHint: 'interactive' })
  private bank = new Map<string, AudioBuffer>()
  private graph = new MixGraph(this.c, this.bank)
  private stopLoading = new AbortController()
  private desk = project()
  private held = new Map<string, Map<number, Voice[]>>()
  private at = 0
  private cursor = 0
  private count = -4
  private sample?: Chart
  previewing = ''

  constructor() {
    this.bank.set('bell', bell(this.c))
    this.desk.tracks[5].clips.push({
      blob: 'bell',
      id: 'bell',
      author: '',
      offset: 0,
      at: 0,
      length: 3,
      fade: 0,
    })
    this.desk.tracks.forEach((track, i) => {
      track.pan = [0, -0.14, 0.26, 0.05, -0.35, 0.42][i] ?? 0
      track.reverb = i === 1 || i === 3 ? 0.03 : 0.14
    })
    this.graph.configure(this.desk)
    void loadBank(this.c, this.bank, () => {}, this.stopLoading.signal)
  }
  get locked() {
    return this.c.state !== 'running'
  }
  unlock() {
    if (this.locked) void this.c.resume().catch(() => {})
  }
  preview(song: Song) {
    this.graph.silence(true)
    this.cursor = 0
    this.at = 0
    if (this.previewing === song.id) {
      this.previewing = ''
      this.sample = undefined
      return
    }
    this.previewing = song.id
    this.sample = arrange(song, 0)
  }
  pulse(s: Show, chart: Chart | undefined, now: number, volume: number) {
    this.graph.output.gain.value = volume
    if (this.locked) return
    if (s.phase !== 'vote') {
      this.previewing = ''
      this.sample = undefined
    }
    const live = s.phase === 'playing'
    const score = live ? chart : this.sample
    if (!score) {
      if (this.at || (!live && this.held.size)) this.reset()
      return
    }
    if (!this.at || (live && this.at !== s.start)) {
      this.reset()
      this.at = live ? s.start : now
    }
    const t = now - this.at
    if (!live && t > 5600) {
      this.reset()
      this.sample = undefined
      this.previewing = ''
      return
    }
    const horizon = t + 125
    const schedule = (time: number) => this.c.currentTime + Math.max(0, time - t) / 1000
    // Use the audio clock for note timing. Polling only feeds a short lookahead.
    if (live)
      while (this.count < 0 && this.count * score.interval <= horizon) {
        const beat = this.count++ * score.interval
        if (beat > t - 100) this.graph.click(schedule(beat), beat === -score.interval * 4)
      }
    while (this.cursor < score.tones.length && score.tones[this.cursor].time <= horizon) {
      const tone = score.tones[this.cursor++]
      if (tone.time < t - 100) continue
      const solo = live ? spotlight(s, s.start + tone.time) : undefined
      const player = live ? s.players.find((p) => p.role === tone.role) : undefined
      if (solo && player?.id === solo.id) continue
      // Keep the original melody audible under the band. Human parts come
      // forward on hits, while unclaimed instruments retain the full backing.
      let level = tone.level
      if (player && tone.lane !== undefined) level *= tone.role === 0 ? 0.44 : 0.14
      if (!player && tone.role >= 4) level *= 0.3
      this.graph.play(this.desk, tone.role, tone.pitch, level, schedule(tone.time), tone.length / 1000)
    }
  }
  strike(role: number, pitch: number, ms: number, delay = 0) {
    this.graph.play(this.desk, role, pitch, 0.93, this.c.currentTime + Math.max(0, delay) / 1000, ms / 1000)
  }
  play(id: string, key: number, role: number, pitch: number, sustainMs = 0) {
    if (role === 3 && !sustainMs) {
      this.strike(role, pitch, 185)
      return
    }
    this.release(id, key)
    const keys = this.held.get(id) ?? new Map<number, Voice[]>()
    const voices: Voice[] = []
    // A held drum pad performs a roll. Schedule each stroke against the audio
    // clock so an early release can cancel the rest without any timers.
    const count = role === 3 ? Math.max(2, Math.round(sustainMs / 125)) : 1
    const now = this.c.currentTime
    for (let i = 0; i < count; i++) {
      const start = now + ((i / count) * sustainMs) / 1000
      const v = this.graph.play(
        this.desk,
        role,
        pitch,
        i ? 0.54 : 1,
        start,
        sustainMs ? sustainMs / 1000 : undefined,
      )
      if (v) voices.push(v)
    }
    keys.set(key, voices)
    this.held.set(id, keys)
  }
  release(id: string, key?: number) {
    const keys = this.held.get(id)
    if (!keys) return
    if (key === undefined) {
      for (const voices of keys.values()) for (const voice of voices) voice.off()
      this.held.delete(id)
    } else {
      for (const voice of keys.get(key) ?? []) voice.off()
      keys.delete(key)
    }
  }
  private reset() {
    this.graph.silence(true)
    this.held.clear()
    this.at = 0
    this.cursor = 0
    this.count = -4
  }
  dispose() {
    this.stopLoading.abort()
    this.reset()
    void this.c.close()
  }
}
