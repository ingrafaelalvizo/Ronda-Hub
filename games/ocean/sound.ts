// Recorded sounds of the sea. Sources and licences are in apps/web/public/ocean/CREDITS.md.
import { clamp } from '../common/net'
import type { World } from '../common/stage'
import { kinds, lengthOf, type Kind } from './data'
import type { Full } from './scene'

// How many takes there are of each one-shot.
const takes = {
  swim: 4,
  splash: 3,
  big: 3,
  snap: 3,
  bubbles: 2,
  bone: 0,
  gulp: 0,
  shutter: 0,
  dolphin: 4,
  orca: 3,
  blow: 2,
  whale: 4,
  seal: 3,
  roar: 2,
  penguin: 3,
  gull: 3,
} as const
export type Clip = keyof typeof takes
// Loops hold half a second of overlap, so they can turn around clear of the padding in an mp3.
const loops = { under: 22, waves: 26, engine: 7, breath: 9 } as const
type Loop = keyof typeof loops
type At = { x: number; y?: number; z: number }
type Voice = { clip: Clip; gain: number; range: number; rate: [number, number]; every: [number, number] }
// Calls made under water and in the air. Small animals have higher voices.
const calls: Partial<Record<Kind, { wet?: Voice; dry?: Voice }>> = {
  whale: {
    wet: { clip: 'whale', gain: 0.75, range: 95, rate: [0.8, 1], every: [10, 22] },
  },
  orca: {
    wet: { clip: 'orca', gain: 0.55, range: 85, rate: [0.9, 1.1], every: [7, 16] },
  },
  dolphin: { wet: { clip: 'dolphin', gain: 0.42, range: 70, rate: [0.95, 1.12], every: [5, 12] } },
  seal: {
    wet: { clip: 'roar', gain: 0.6, range: 60, rate: [0.75, 0.95], every: [8, 18] },
    dry: { clip: 'seal', gain: 0.5, range: 60, rate: [0.68, 0.8], every: [8, 18] },
  },
  monkSeal: {
    wet: { clip: 'roar', gain: 0.4, range: 45, rate: [1, 1.2], every: [12, 24] },
    dry: { clip: 'seal', gain: 0.5, range: 60, rate: [0.9, 1.08], every: [7, 16] },
  },
  penguin: { dry: { clip: 'penguin', gain: 0.42, range: 60, rate: [0.94, 1.12], every: [3, 8] } },
  gull: { dry: { clip: 'gull', gain: 0.36, range: 85, rate: [0.95, 1.1], every: [5, 13] } },
  pelican: { dry: { clip: 'gull', gain: 0.34, range: 60, rate: [0.48, 0.56], every: [9, 22] } },
  bear: { dry: { clip: 'roar', gain: 0.7, range: 85, rate: [0.55, 0.7], every: [9, 24] } },
  crocodile: {
    wet: { clip: 'roar', gain: 0.5, range: 45, rate: [0.42, 0.5], every: [14, 30] },
    dry: { clip: 'roar', gain: 0.55, range: 60, rate: [0.4, 0.5], every: [12, 28] },
  },
  grouper: { wet: { clip: 'bone', gain: 0.3, range: 28, rate: [0.4, 0.5], every: [8, 20] } },
}
const between = ([a, b]: readonly [number, number]) => a + Math.random() * (b - a)
// Decoded files outlive one round. They are only bytes, so every audio context can play them.
const shelf = new Map<string, Promise<AudioBuffer | undefined>>()

export class OceanSound {
  private out?: GainNode
  private live = new Map<Loop, { gain: GainNode; tone: BiquadFilterNode; pan: StereoPannerNode; source: AudioBufferSourceNode }>()
  private ready = new Map<string, AudioBuffer>()
  private last = new Map<Clip, number>()
  private spoke = new Map<number, number>()
  private voices = 0
  private hush = 1
  private time = 0
  deep = false
  constructor(private w: World) {}
  private context() {
    const c = this.w.audio.ctx
    if (!c || c.state !== 'running') return
    if (!this.out || this.out.context !== c) {
      this.out = c.createGain()
      this.out.gain.value = 0
      const squash = c.createDynamicsCompressor()
      squash.threshold.value = -14
      squash.ratio.value = 5
      this.out.connect(squash).connect(c.destination)
      this.live.clear()
      for (const [clip, n] of Object.entries(takes))
        for (let i = n ? 1 : 0; i <= n; i++) this.fetch(c, clip + (i || ''))
      for (const id of Object.keys(loops)) this.fetch(c, id)
    }
    return c
  }
  private fetch(c: BaseAudioContext, file: string) {
    let job = shelf.get(file)
    if (!job) {
      job = fetch('/ocean/' + file + '.mp3')
        .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(Error(String(r.status)))))
        .then((b) => c.decodeAudioData(b))
        .catch(() => {
          shelf.delete(file) // the next round may try again
          return undefined
        })
      shelf.set(file, job)
    }
    void job.then((b) => b && this.ready.set(file, b))
  }
  get loaded() {
    return this.ready.has('under') && this.ready.has('waves')
  }
  // One recording, placed in the world. Returns false until it has been downloaded.
  play(clip: Clip, at?: At, o: { gain?: number; rate?: number; range?: number; gap?: number; tone?: number } = {}) {
    const c = this.context()
    if (!c || this.voices > 22) return false
    const n = takes[clip],
      b = this.ready.get(clip + (n ? 1 + Math.floor(Math.random() * n) : ''))
    if (!b) return false
    if (c.currentTime - (this.last.get(clip) ?? -9) < (o.gap ?? 0.05)) return true
    let near = 1,
      pan = 0,
      tone = o.tone ?? 18000
    if (at) {
      const eye = this.w.camera.position,
        dx = at.x - eye.x,
        dy = (at.y ?? 0) - eye.y,
        dz = at.z - eye.z,
        d = Math.hypot(dx, dy, dz),
        range = o.range ?? 60
      if (d > range) return true
      near = (1 - d / range) ** 1.6
      const right = this.w.camera.matrixWorld.elements
      pan = d > 1 ? clamp((dx * right[0] + dz * right[2]) / d, -0.8, 0.8) : 0
      // Water swallows the high notes with distance, and the surface most of them.
      if (this.deep) tone = Math.min(tone, 9000 * Math.exp(-d / 45) + 700)
      if (this.deep !== (at.y ?? 0) < 0.2) tone = Math.min(tone, 900)
    } else if (this.deep) tone = Math.min(tone, 9000)
    this.last.set(clip, c.currentTime)
    const s = c.createBufferSource(),
      g = c.createGain(),
      f = c.createBiquadFilter(),
      p = c.createStereoPanner()
    s.buffer = b
    s.playbackRate.value = (o.rate ?? 1) * (0.94 + Math.random() * 0.12)
    g.gain.value = (o.gain ?? 1) * near
    f.type = 'lowpass'
    f.frequency.value = tone
    p.pan.value = pan
    s.connect(f).connect(g).connect(p).connect(this.out!)
    this.voices++
    s.onended = () => {
      this.voices--
      p.disconnect()
    }
    s.start()
    return true
  }
  loop(id: Loop, gain: number, o: { rate?: number; tone?: number; pan?: number } = {}) {
    const c = this.context()
    if (!c) return
    let l = this.live.get(id)
    if (!l) {
      const b = this.ready.get(id)
      if (!b || gain < 0.002) return
      const source = c.createBufferSource(),
        g = c.createGain(),
        tone = c.createBiquadFilter(),
        pan = c.createStereoPanner()
      source.buffer = b
      source.loop = true
      source.loopStart = 0.2
      source.loopEnd = 0.2 + loops[id]
      g.gain.value = 0
      tone.type = 'lowpass'
      source.connect(tone).connect(g).connect(pan).connect(this.out!)
      source.start(0, 0.2 + Math.random() * loops[id] * 0.9)
      this.live.set(id, (l = { gain: g, tone, pan, source }))
    }
    const t = c.currentTime
    l.gain.gain.setTargetAtTime(gain, t, 0.12)
    l.tone.frequency.setTargetAtTime(o.tone ?? 16000, t, 0.12)
    l.source.playbackRate.setTargetAtTime(o.rate ?? 1, t, 0.15)
    l.pan.pan.setTargetAtTime(o.pan ?? 0, t, 0.12)
  }
  // Animals call from where they are, on the listener's side of the surface.
  update(v: Full, deep: boolean, dt: number) {
    const c = this.context()
    this.deep = deep
    this.time += dt
    if (!c || !this.out) return
    const level = this.w.props.paused ? 0 : this.w.props.volume * (v.me || v.grave ? 1 : 0.45)
    this.out.gain.setTargetAtTime(level, c.currentTime, 0.04)
    if (!level || (this.hush -= dt) > 0) return
    this.hush = 0.6
    const eye = this.w.camera.position,
      seen = new Set<number>()
    for (const q of v.a) {
      const kind = kinds[q.k],
        voice = calls[kind]?.[deep ? 'wet' : 'dry']
      if (!voice) continue
      if (deep !== q.y < 0) continue
      const d = Math.hypot(q.x - eye.x, q.y - eye.y, q.z - eye.z)
      if (d > voice.range) continue
      seen.add(q.n)
      const due = this.spoke.get(q.n) ?? this.time + Math.random() * voice.every[0]
      this.spoke.set(q.n, due)
      if (this.time < due) continue
      this.spoke.set(q.n, this.time + between(voice.every))
      const small = 1 + Math.max(0, 0.6 - q.g) * 0.5
      if (this.play(voice.clip, q, { gain: voice.gain, range: voice.range, rate: between(voice.rate) * small, gap: 1.2 })) {
        this.hush = 1.2
        break
      }
    }
    if (this.spoke.size > 80) for (const n of this.spoke.keys()) if (!seen.has(n)) this.spoke.delete(n)
  }
  close() {
    for (const l of this.live.values()) l.source.stop()
    this.live.clear()
    this.out?.disconnect()
  }
}
