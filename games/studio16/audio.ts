import {
  audible,
  clamp,
  loopSize,
  PPQ,
  position,
  tickRate,
  TRACKS,
  type Project,
  type Studio,
  type Clip,
} from './shared'

const drums = ['bass', 'snare', 'cymbal_closed', 'cymbal_open', 'tom_mid', 'tom_lo', 'splash', 'cowbell']
const names = ['piano', 'bass', 'guitar']
const ranges = names.map((_, i) =>
  Array.from({ length: 12 }, (_, j) => [48, 24, 36][i] + Math.floor(j / 3) * 12 + [0, 4, 7][j % 3]),
)
const drumKey = (pitch: number, velocity: number) => {
  const name = drums[pitch % 8]
  return [2, 3, 7].includes(pitch % 8) ? name : name + (velocity >= 0.62 ? '_hard' : '_soft')
}
const files = [
  ...ranges.flatMap((p, i) => p.map((n) => names[i] + n + '.mp3')),
  ...new Set([0, 1, 2, 3, 4, 5, 6, 7].flatMap((i) => [0.4, 0.8].map((v) => drumKey(i, v) + '.flac'))),
]
export async function loadBank(
  c: AudioContext,
  map: Map<string, AudioBuffer>,
  progress: (n: number) => void,
  signal: AbortSignal,
) {
  let next = 0,
    done = 0
  async function worker() {
    while (next < files.length && !signal.aborted) {
      const file = files[next++]
      try {
        const response = await fetch('/studio16/v1/' + file, { signal })
        if (!response.ok) continue
        const buf = await c.decodeAudioData(await response.arrayBuffer())
        if (signal.aborted) return
        let peak = 0,
          start = buf.length
        for (let k = 0; k < buf.numberOfChannels; k++) {
          const data = buf.getChannelData(k)
          for (let i = 0; i < data.length; i++) {
            const value = Math.abs(data[i])
            if (value > 0.002) start = Math.min(i, start)
            if (value > peak) peak = value
          }
        }
        const trim = clamp(start - 50, 0, Math.min(buf.length - 1, Math.floor(buf.sampleRate * 0.1)))
        const out = c.createBuffer(buf.numberOfChannels, buf.length - trim, buf.sampleRate)
        for (let k = 0; k < buf.numberOfChannels; k++) {
          const data = buf.getChannelData(k),
            dest = out.getChannelData(k)
          for (let i = 0; i < dest.length; i++) dest[i] = data[trim + i] / Math.max(0.01, peak)
        }
        map.set(file.split('.')[0], out)
        progress(++done / files.length)
      } catch {
        /* A missing bank falls back to the local synthesizer. */
      }
    }
  }
  await Promise.all(Array.from({ length: 6 }, worker))
  return done === files.length
}

function meter(ctx: BaseAudioContext) {
  const m = ctx.createAnalyser()
  m.fftSize = 1024
  return m
}
const samples = new Float32Array(1024)
export function peak(m?: AnalyserNode) {
  if (!m) return 0
  m.getFloatTimeDomainData(samples)
  let max = 0
  for (const x of samples) max = Math.max(max, Math.abs(x))
  return max
}
export type Voice = {
  index: number
  pitch: number
  scheduled: boolean
  start: number
  end: number
  off: (at?: number) => void
}
export class MixGraph {
  readonly channels
  readonly voices = new Set<Voice>()
  readonly output
  readonly master
  constructor(
    readonly c: BaseAudioContext,
    readonly bank: Map<string, AudioBuffer>,
  ) {
    const gain = (value = 1) => {
      const n = c.createGain()
      n.gain.value = value
      return n
    }
    const master = gain(0.7)
    this.master = meter(c)
    this.output = gain()
    master.connect(this.master).connect(this.output).connect(c.destination)
    const delay = c.createDelay(1)
    delay.delayTime.value = 0.255
    delay.connect(gain(0.28)).connect(delay)
    delay.connect(gain(0.6)).connect(master)
    const reverb = c.createConvolver()
    const impulse = c.createBuffer(2, Math.floor(c.sampleRate * 1.3), c.sampleRate)
    let seed = 31
    for (let channel = 0; channel < 2; channel++) {
      const s = impulse.getChannelData(channel)
      for (let i = 0; i < s.length; i++) {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
        s[i] = (seed / 2147483648 - 1) * (1 - i / s.length) ** 3
      }
    }
    reverb.buffer = impulse
    reverb.connect(master)
    this.channels = TRACKS.map(() => {
      const input = gain(),
        pan = c.createStereoPanner(),
        level = meter(c),
        echo = gain(0),
        room = gain(0)
      input.connect(pan).connect(level).connect(master)
      level.connect(echo).connect(delay)
      level.connect(room).connect(reverb)
      return { input, pan, level, echo, room }
    })
  }
  configure(p: Project, volume = 1, only?: number) {
    this.output.gain.value = volume
    p.tracks.forEach((t, i) => {
      const ch = this.channels[i]
      ch.input.gain.value = (only === undefined ? audible(p, t) : i === only) ? t.gain : 0
      ch.pan.pan.value = t.pan
      ch.echo.gain.value = t.delay
      ch.room.gain.value = t.reverb
    })
  }
  play(
    p: Project,
    index: number,
    pitch: number,
    velocity: number,
    start = this.c.currentTime,
    duration?: number,
    clip?: Clip,
  ): Voice | undefined {
    const { c, bank } = this
    const live = duration === undefined
    const drum = index === 3
    let sample: AudioBuffer | undefined,
      base = pitch
    if (clip) sample = bank.get(clip.blob)
    else if (index === 5) {
      sample = bank.get(p.tracks[5].clips[0]?.blob)
      base = 60
    } else if (drum) sample = bank.get(drumKey(pitch, velocity))
    else if (index < 3) {
      base = ranges[index].reduce((a, b) => (Math.abs(a - pitch) < Math.abs(b - pitch) ? a : b))
      sample = bank.get(names[index] + base)
    }
    if ((clip || index === 5) && !sample) return
    const gain = c.createGain()
    let node: AudioScheduledSourceNode
    const rate = 2 ** ((pitch - base) / 12)
    const offset = clip?.offset ?? (index === 5 ? p.tracks[5].clips[0]?.offset : 0) ?? 0
    if (sample) {
      if (offset >= sample.duration) return
      const src = c.createBufferSource()
      src.buffer = sample
      src.playbackRate.value = rate
      node = src
    } else {
      const osc = c.createOscillator()
      osc.type = index === 1 ? 'sine' : 'triangle'
      osc.frequency.value = drum ? 170 : 440 * 2 ** ((pitch - 69) / 12)
      if (drum) osc.frequency.exponentialRampToValueAtTime(42, start + 0.12)
      node = osc
    }
    node.connect(gain).connect(this.channels[index].input)
    const max = clip?.length ?? (drum ? (sample?.duration ?? 0.14) : (duration ?? 12))
    const fade = clip ? Math.min(max / 2, Math.max(0.003, clip.fade)) : 0.004
    const amplitude = clip ? 1 : (drum ? 0.76 : sample ? 0.47 : 0.28) * velocity
    gain.gain.setValueAtTime(0, start)
    gain.gain.linearRampToValueAtTime(amplitude, start + fade)
    if (sample) (node as AudioBufferSourceNode).start(start, offset)
    else node.start(start)
    const release = clip ? fade : drum ? 0.012 : 0.105
    const end = start + max + (clip ? 0 : release)
    gain.gain.setValueAtTime(amplitude, Math.max(start + fade, end - release))
    gain.gain.linearRampToValueAtTime(0, end)
    node.stop(end + 0.005)
    const voice: Voice = {
      index,
      pitch,
      start,
      end,
      scheduled: !live,
      off: (at = c.currentTime) => {
        const stop = Math.min(at + Math.min(0.105, release), end)
        if (stop >= voice.end) return
        voice.end = stop
        gain.gain.cancelScheduledValues(at)
        gain.gain.setValueAtTime(at < start ? 0 : amplitude, at)
        gain.gain.linearRampToValueAtTime(0, stop)
        try {
          node.stop(stop + 0.005)
        } catch {
          /* already stopped */
        }
      },
    }
    node.onended = () => {
      this.voices.delete(voice)
      gain.disconnect()
      node.disconnect()
    }
    if (c.state === 'running' && this.voices.size >= 64) this.voices.values().next().value?.off()
    this.voices.add(voice)
    return voice
  }
  click(when: number, down: boolean) {
    const osc = this.c.createOscillator(),
      g = this.c.createGain()
    osc.frequency.value = down ? 1390 : 860
    g.gain.setValueAtTime(0.23, when)
    g.gain.exponentialRampToValueAtTime(0.001, when + 0.04)
    osc.connect(g).connect(this.output)
    osc.start(when)
    osc.stop(when + 0.045)
  }
  silence(all = false) {
    for (const v of this.voices) if (all || v.scheduled) v.off()
  }
  // Iterate a half-open range of absolute ticks. A note on a boundary is scheduled exactly once.
  schedule(
    p: Project,
    from: number,
    to: number,
    audioAtFrom: number,
    loop: boolean,
    metronome: boolean,
    resume = false,
  ) {
    const size = loopSize(p),
      rate = tickRate(p)
    const time = (at: number) => Math.max(this.c.currentTime, audioAtFrom + (at - from) / rate)
    for (let at = Math.ceil(from / PPQ) * PPQ; at < to; at += PPQ)
      if ((metronome || at < 0) && (loop || at < size)) this.click(time(at), at % (PPQ * p.meter) === 0)
    for (let round = Math.max(0, Math.floor(from / size)); round * size < to && (loop || !round); round++) {
      const start = round * size
      p.tracks.forEach((t, i) => {
        for (const n of t.notes) {
          const at = start + n.at
          if (n.at < size && at >= from && at < to)
            this.play(p, i, n.pitch, n.velocity, time(at), n.duration / rate)
        }
        if (i < 6) return
        for (const clip of t.clips) {
          const at = start + clip.at
          const skip = Math.max(0, (from - at) / rate)
          if (clip.at < size && at < to && (at >= from || (resume && skip < clip.length))) {
            const length = Math.min(clip.length - skip, (size - clip.at) / rate - skip)
            if (length > 0.001)
              this.play(p, i, 60, 1, time(at), length, { ...clip, offset: clip.offset + skip, length })
          }
        }
      })
    }
  }
}

export class Scheduler {
  private generation = -1
  private cursor = 0
  private anchor = 0
  drift = 0
  constructor(readonly graph: MixGraph) {}
  update(s: Studio, now: number, metronome: boolean) {
    const c = this.graph.c
    if (c.state !== 'running') {
      this.generation = -1
      return
    }
    const rate = tickRate(s.project)
    const at = position(s, now)
    let reset = this.generation !== s.transport.generation
    if (reset) {
      this.graph.silence()
      this.generation = s.transport.generation
    }
    if (!s.transport.playing) return
    const anchor = c.currentTime - at / rate
    if (!reset && Math.abs(anchor - this.anchor) > 0.16) {
      this.graph.silence()
      reset = true
    }
    this.drift = reset ? 0 : Math.round((anchor - this.anchor) * 1000)
    this.anchor = reset ? anchor : this.anchor + clamp(anchor - this.anchor, -0.001, 0.001)
    if (reset || this.cursor < at - rate * 0.12) {
      this.cursor = s.transport.tick ? Math.max(at, s.transport.tick) : at
      reset = true
    }
    const end = at + rate * 0.14
    if (end <= this.cursor) return
    this.graph.schedule(
      s.project,
      this.cursor,
      end,
      this.anchor + this.cursor / rate,
      s.transport.loop,
      metronome,
      reset,
    )
    this.cursor = end
  }
}
export async function render(p: Project, bank: Map<string, AudioBuffer>, only?: number) {
  const seconds = loopSize(p) / tickRate(p) + 2.5
  const c = new OfflineAudioContext(2, Math.ceil(seconds * 44100), 44100)
  const graph = new MixGraph(c, bank)
  graph.configure(p, 1, only)
  graph.schedule(p, 0, loopSize(p), 0, false, false)
  return c.startRendering()
}
